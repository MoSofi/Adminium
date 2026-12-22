// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S ANSWER, WRITTEN ONTO THE ROW THAT ASKED.
 *
 * The two rows are joined by the receipt: the add-on's row carries the one of
 * the call that made it, and the receipt names the app's row, its line and
 * the rule. Of the rows made for them, the one of the newest round counts (an
 * add-on may go on changing the row of an earlier one).
 *
 * What is written is what the add-on's row says NOW, never what it said when
 * the work was queued: late work, or the same twice, does no harm. Two runs
 * at once may cross, and the slower one would leave the older answer; so each
 * looks again once it has written, and writes again when the row moved
 * meanwhile. An answer the row holds already is not written.
 *
 * It is a save of its own, after the add-on's: the add-on's row stands
 * whatever becomes of it, and no save ever holds rows of both (a delivery
 * holding stock would otherwise wait for a job that waits for that stock).
 */
import { connectionTenantConfig, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import type { FastifyInstance } from 'fastify';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { afterRecordWrite, lettingGoFiles } from '../crud/after-record-write.js';
import type { ResolvedColumn, ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { scalarOf } from '../crud/ledger-reads.js';
import { receiptsOfLine, receiptsOfSource, type Receipt } from '../crud/ledger-receipts.js';
import type { Row } from '../crud/mask.js';
import { readDay, readInstant } from '../crud/moments.js';
import { fetchByPk, pkLabel } from '../crud/records.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import type { RecordWriteService } from '../crud/write-service.js';
import type { WriteActor } from '../crud/write-context.js';
import { tellPostings } from '../ledgers/announce.js';
import type { LedgerRuntime } from '../ledgers/registry.js';
import { sameStored } from '../memberships/gate.js';
import { announceEffects } from '../states/effects.js';
import type { Hearing } from './heard.js';

/** The newest receipts of a row that are looked through for the add-on's row: a row handed over again more often than this has long left them behind. */
const RECEIPTS_LOOKED_AT = 200;
/** How often one run writes again because the add-on's row moved while it wrote. */
const AGAIN = 5;

export const ANSWER_ACTOR = { kind: 'system', id: null, label: 'Answered by an add-on' } as const satisfies WriteActor;

export interface AnswerDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  ledgers: LedgerRuntime;
  writes: RecordWriteService;
  app?: FastifyInstance | undefined;
}

/** The app's row an answer is for: the row's own key, and the row it is a line of when the rule posts lines. */
export interface Asked {
  connectionId: string;
  view: SnapshotView;
  hearing: Hearing;
  receipt: Pick<Receipt, 'sourceTable' | 'sourceRow' | 'sourceLine' | 'lineTable'>;
  hops: number;
}

export type AnswerOutcome = 'written' | 'same' | 'none' | 'gone';

/** A stored value as it is told: the same whatever engine keeps it. */
function toldValue(column: ResolvedColumn | undefined, type: 'json' | 'decimal' | 'boolean' | 'date' | undefined, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  const logical = type ?? column?.logicalType;
  if (logical === 'date') return readDay(value);
  if (logical === 'timestamp' || logical === 'timestamptz') return readInstant(value)?.toISOString() ?? null;
  return scalarOf(type === undefined ? column : { logicalType: type }, value);
}

/** Whether the hearing column holds this answer already, as its own type keeps it. */
export function holdsAnswer(column: Pick<ResolvedColumn, 'logicalType'>, answer: unknown, held: unknown, scale?: number | null): boolean {
  if (answer === null || held === null || held === undefined) return (answer ?? null) === (held ?? null);
  switch (column.logicalType) {
    case 'text':
    case 'varchar':
    case 'enum':
    case 'time':
      return String(answer) === String(held);
    case 'date':
      return readDay(answer) === readDay(held);
    case 'timestamp':
    case 'timestamptz': {
      // To the second: an engine may keep no more.
      const [a, b] = [readInstant(answer), readInstant(held)];
      return a !== null && b !== null && Math.floor(a.getTime() / 1000) === Math.floor(b.getTime() / 1000);
    }
    case 'decimal':
      // At the places the column keeps: an answer with more of them is written once, not at every look.
      return typeof scale === 'number' && Number.isFinite(Number(answer)) && Number.isFinite(Number(held)) ? Number(answer).toFixed(scale) === Number(held).toFixed(scale) : sameStored(answer, held);
    default:
      return sameStored(answer, held);
  }
}

/** The add-on's row that answers for the app's row: of the newest round that has one, the last made. Null when none is there any more. */
async function tellingRow(db: Kysely<SourceDatabase>, asked: Asked): Promise<Row | null> {
  const { hearing, receipt } = asked;
  const { ledger, posting, told, tells } = hearing;
  const all = receipt.lineTable === '' ? await receiptsOfSource(db, ledger, { table: receipt.sourceTable, row: receipt.sourceRow }) : await receiptsOfLine(db, ledger, { table: receipt.lineTable, row: receipt.sourceLine });
  const mine = all.filter((one) => one.posting === posting.id && one.ledger === ledger.id && one.lineTable === receipt.lineTable).slice(-RECEIPTS_LOOKED_AT);
  if (mine.length === 0) return null;
  const rounds = new Map(mine.map((one) => [String(one.id), one.round]));
  let query = db.selectFrom(told.id as never).selectAll().where(sql.ref('receipt_id'), 'in', mine.map((one) => one.id) as never);
  if (tells.only !== undefined) query = query.where(sql.ref(tells.only.column), tells.only.set ? 'is not' : 'is', null);
  for (const column of told.primaryKey) query = query.orderBy(sql.ref(column));
  let best: Row | null = null;
  let at = -1;
  for (const row of (await query.execute()) as Row[]) {
    const round = rounds.get(String(row['receipt_id'])) ?? 0;
    if (round >= at) [best, at] = [row, round];
  }
  return best;
}

/** The row's key from the text a receipt keeps it as. */
export const keyIn = (table: ResolvedTable, stored: string): Row => {
  const parts = table.primaryKey.length === 1 ? [stored] : stored.split('/');
  return Object.fromEntries(table.primaryKey.map((name, index) => [name, normalizeWriteValue(table.columns.get(name)!, parts[index] ?? '')]));
};

/** What of the add-on's row the app's row does not say yet, as it would be written; empty when they agree. */
export function unsaid(hearing: Hearing, telling: Row, before: Row): Row {
  const { table, told, ledger, pairs } = hearing;
  const types = ledger.typesOf(told.id);
  const values: Row = {};
  for (const [column, from] of pairs) {
    const answer = toldValue(told.columns.get(from), types.get(from), telling[from]);
    const at = table.columns.get(column)!;
    if (!holdsAnswer(at, answer, before[column], table.table?.columns.find((one) => one.name === column)?.numericScale)) values[column] = normalizeWriteValue(at, answer);
  }
  return values;
}

/** Whether a row still waits for its answer: read as the write reads it, with nothing written. */
export async function owesAnswer(deps: Pick<AnswerDeps, 'manager'>, asked: Asked, before: Row): Promise<boolean> {
  const telling = await tellingRow((await deps.manager.data(asked.connectionId)).db, asked);
  return telling !== null && Object.keys(unsaid(asked.hearing, telling, before)).length > 0;
}

/** Writes what the add-on's row says onto the app's row. Throws what the save throws: a refusal, or a database that is away. */
export async function writeAnswer(deps: AnswerDeps, asked: Asked): Promise<AnswerOutcome> {
  const { connectionId, view, hearing, hops } = asked;
  const { table } = hearing;
  if (hearing.pairs.length === 0) return 'none';
  const { db, dialect } = await deps.manager.data(connectionId);
  const pk = keyIn(table, asked.receipt.lineTable === '' ? asked.receipt.sourceRow : asked.receipt.sourceLine);
  const timezone = (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC';
  let outcome: AnswerOutcome = 'same';
  for (let turn = 0; turn < AGAIN; turn += 1) {
    const telling = await tellingRow(db, asked);
    // The add-on's row was removed: what was heard last stands.
    if (telling === null) return outcome === 'written' ? outcome : 'none';
    const before = (await fetchByPk(db, table, pk)) ?? null;
    if (before === null) return 'gone';
    const values = unsaid(hearing, telling, before);
    if (Object.keys(values).length === 0) return outcome;
    const actor = ANSWER_ACTOR;
    await deps.writes.update({
      target: { connectionId, view, table, db, dialect, timezone },
      pk,
      values,
      before,
      context: { origin: 'answer', hops, actor, request: null },
      skipIfNone: true,
      announce: async (saved) => {
        if (deps.app === undefined || saved.after === null) return;
        await afterRecordWrite(deps.app, {
          request: null,
          actor,
          meta: deps.meta,
          connectionId,
          table,
          action: 'update',
          entity: { connectionId, table: table.id, pk, label: pkLabel(table, pk) },
          before: saved.before,
          after: saved.after,
          origin: 'automation',
          hops,
          ...lettingGoFiles(deps.app),
        });
        await announceEffects(deps.app, { connectionId, view, effects: saved.effects, origin: 'automation', actor, hops, meta: deps.meta });
        await tellPostings(deps.app, { connectionId, view, postings: saved.postings, origin: 'automation', actor, hops });
      },
    });
    outcome = 'written';
  }
  return outcome;
}
