// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S ROW MOVED: THE ROW THAT ASKED FOR IT IS TOLD, BY A JOB.
 *
 * Heard at every announced write of a table an action tells of, whoever made
 * it: the ledger's own answer, a person on the add-on's page, a timed move, a
 * figure the add-on announces. A told column that moved queues one job for
 * the receipt the row carries (`answers.write`), and the job writes what the
 * row says by then (`write.ts`). The queue is the store's, so what waits
 * outlives a restart.
 *
 * A job already waiting for the same receipt is enough: it has not read yet.
 * One that is RUNNING may have read before this change, so the change gets a
 * job of its own.
 *
 * What no event tells is found by looking (`answers.check`): once when the
 * server starts, once a day, and whenever a rule that hears or the add-on
 * that answers it changed: an add-on that came back, or an update that tells
 * more than the last version did.
 *
 * AN ANSWER THE ROW REFUSES (a rule of the app's own) is tried again twice,
 * then left: the add-on's row stands, the refusal goes to the audit log with
 * its reason, and the owner gets one notice a day for each rule.
 *
 * A chain (told, so the row posts, so the add-on's row moves, so it is told)
 * ends where a chain of rules does.
 */
import type { Tells } from '@adminium/manifest';
import type { EnqueueJobInput, Job } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import { MAX_AUTOMATION_HOPS } from '../automations/matcher.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { RecordWriteEvent } from '../crud/after-record-write.js';
import { isUniqueViolation } from '../crud/decided-columns.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { receiptOf, type Receipt } from '../crud/ledger-receipts.js';
import type { Row } from '../crud/mask.js';
import { AppError, isConnectionWideError } from '../errors.js';
import { isWriteConflict } from '../crud/db-errors.js';
import type { JobRegistry } from '../jobs/registry.js';
import type { NotificationPublisher } from '../notifications/notify.js';
import { hearingOf, hearingsIn, isTold, type Hearing } from './heard.js';
import { tellAnswerRefused } from './notice.js';
import { answeredBy, keyIn, owesAnswer, unsaid, writeAnswer, type AnswerDeps, type AnswerOutcome } from './write.js';

export const ANSWER_JOB = 'answers.write';
export const ANSWERS_CHECK_JOB = 'answers.check';

/** Tries before a refusal is the owner's to read, and before a database that is away waits for the next look. */
const REFUSED_AFTER = 3;
const ATTEMPTS = 8;
/** The rows of an add-on's table one step of a look reads. */
const STEP = 500;

const TRANSIENT = new Set(['WRITE_CONFLICT', 'CAPACITY_BUSY', 'NUMBER_BUSY', 'BOOKING_BUSY']);

export interface AnswersDeps extends AnswerDeps {
  manager: Pick<ConnectionManager, 'data' | 'connections'>;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  enqueue: (input: EnqueueJobInput) => Promise<Job>;
  hub?: NotificationPublisher | undefined;
  now?: (() => number) | undefined;
  warn: (fields: Record<string, unknown>, message: string) => void;
}

const answerPayload = z.object({ connectionId: z.string().min(1).max(64), receipts: z.string().min(1).max(256), receipt: z.string().min(1).max(64), hops: z.number().int().min(0).max(100) }).strict();
type AnswerPayload = z.infer<typeof answerPayload>;
const checkPayload = z.object({ connectionId: z.string().min(1).max(64) }).strict();

/** Queues an answer, unless one that has not read yet waits already. */
async function ask(deps: Pick<AnswersDeps, 'enqueue'>, payload: AnswerPayload): Promise<void> {
  const input = { kind: ANSWER_JOB, payload, maxAttempts: ATTEMPTS };
  try {
    const job = await deps.enqueue({ ...input, dedupeKey: `${ANSWER_JOB}:${payload.connectionId}:${payload.receipts}:${payload.receipt}` });
    if (job.status === 'running') await deps.enqueue(input);
  } catch (error) {
    // Queued by somebody else between the look and the write: that job is newer than this change.
    if (!isUniqueViolation(error)) throw error;
  }
}

const moved = (before: Row, after: Row, columns: readonly string[]): boolean => columns.some((column) => String(before[column] ?? '') !== String(after[column] ?? ''));

/** Hears every announced write of a table that tells. Never throws. */
export function createAnswerWatch(deps: AnswersDeps) {
  return {
    /** Whether a table's rows are told to somebody: a ledger's own writes of it are then events. */
    async watches(connectionId: string, tableId: string): Promise<boolean> {
      const view = await deps.viewFor(connectionId);
      return view !== null && isTold(deps.ledgers, view, tableId);
    },
    async onRecordEvent(event: RecordWriteEvent): Promise<void> {
      if (!event.table.columns.has('receipt_id')) return;
      try {
        const view = await deps.viewFor(event.connectionId);
        if (view === null) return;
        const hearings = hearingsIn(deps.ledgers, view).filter((one) => one.told.id === event.table.id);
        if (hearings.length === 0) return;
        const row = event.after ?? event.before;
        const receipt = row?.['receipt_id'];
        if (row === null || receipt === null || receipt === undefined) return;
        const read = [...new Set(hearings.flatMap((one) => [...one.pairs.map(([, from]) => from), ...(one.tells.only === undefined ? [] : [one.tells.only.column])]))];
        if (event.action === 'update' && event.before !== null && event.after !== null && !moved(event.before, event.after, read)) return;
        const hops = (event.hops ?? 0) + 1;
        if (hops > MAX_AUTOMATION_HOPS) {
          deps.warn({ connectionId: event.connectionId, table: event.table.id, hops }, 'answers: an add-on and an app answered each other too often in a row, so Adminium stopped a possible loop');
          return;
        }
        for (const receipts of new Set(hearings.map((one) => one.ledger.receipts.id))) await ask(deps, { connectionId: event.connectionId, receipts, receipt: String(receipt), hops });
      } catch (error) {
        deps.warn({ err: error, table: event.table.id }, 'answers: a move could not be heard; the next look finds it');
      }
    },
  };
}

/** The rule and the row a receipt names, as they are here now; null when either is gone, or the rule hears nothing any more. */
function hearingFor(deps: AnswersDeps, view: SnapshotView, receipts: string, receipt: Receipt): Hearing | null {
  const id = deps.ledgers.tableOfRef?.(view.connectionId, receipt.lineTable === '' ? receipt.sourceTable : receipt.lineTable) ?? null;
  if (id === null) return null;
  let table: ResolvedTable;
  try {
    table = view.table(id);
  } catch {
    return null;
  }
  const posting = table.table?.postings?.find((one) => one.id === receipt.posting);
  const hearing = posting === undefined ? null : hearingOf(deps.ledgers, view, table, posting);
  return hearing === null || hearing.ledger.receipts.id !== receipts || hearing.ledger.id !== receipt.ledger ? null : hearing;
}

/** One answer. Throws while it cannot be written and may be yet; a refusal that stays is told, and ends here. */
export async function answer(deps: AnswersDeps, payload: AnswerPayload, attempt: number): Promise<AnswerOutcome | 'refused'> {
  await deps.ledgers.refresh?.();
  const view = await deps.viewFor(payload.connectionId);
  if (view === null) return 'gone';
  let receipts: ResolvedTable;
  try {
    receipts = view.table(payload.receipts);
  } catch {
    return 'gone';
  }
  const { db } = await deps.manager.data(payload.connectionId);
  const row = (await db.selectFrom(receipts.id as never).selectAll().where(sql.ref(receipts.primaryKey[0] ?? 'id'), '=', payload.receipt as never).executeTakeFirst()) as Row | undefined;
  if (row === undefined) return 'gone';
  const receipt = receiptOf(row);
  const hearing = hearingFor(deps, view, receipts.id, receipt);
  if (hearing === null) return 'gone';
  try {
    return await writeAnswer(deps, { connectionId: payload.connectionId, view, hearing, receipt, hops: payload.hops });
  } catch (error) {
    if (!refusedForGood(error) || attempt < REFUSED_AFTER) throw error;
    await tellRefused(deps, view, hearing, receipt, error as Error);
    return 'refused';
  }
}

/** Whether the save was refused by a rule or by the database's own, not by a database that is away or a row somebody holds. */
function refusedForGood(error: unknown): boolean {
  if (isConnectionWideError(error) || isWriteConflict(error)) return false;
  return !(error instanceof AppError) || (error.statusCode < 500 && !TRANSIENT.has(error.code));
}

async function tellRefused(deps: AnswersDeps, view: SnapshotView, hearing: Hearing, receipt: Receipt, error: Error): Promise<void> {
  const { table, posting, ledger, told } = hearing;
  const row = receipt.lineTable === '' ? receipt.sourceRow : receipt.sourceLine;
  const code = error instanceof AppError ? error.code : String((error as { code?: unknown }).code ?? 'failed');
  deps.warn({ connectionId: view.connectionId, table: table.id, row, posting: posting.id, code }, 'answers: a row refused what an add-on answered');
  await deps.ledgers.refused?.({ connectionId: view.connectionId, table: table.id, reason: 'answer-refused', cause: code, detail: `row ${row}`, ledger: ledger.id, posting: posting.id, ledgerTable: told.id, actor: answeredBy(deps.ledgers, view.connectionId, ledger.addOn) }).catch((failed: unknown) => deps.warn({ err: failed }, 'answers: a refusal could not be recorded'));
  // A refusal of Adminium's own is a sentence for a person; a database's is not.
  await tellAnswerRefused(deps, { connectionId: view.connectionId, view, table, posting: posting.id, addOn: ledger.addOn, addOnName: deps.ledgers.manifestOf(view.connectionId, ledger.addOn)?.name ?? ledger.addOn, row, pk: keyIn(table, row), reason: error instanceof AppError ? error.message : null }, (deps.now ?? Date.now)());
}

/**
 * Looks through every row that tells, and answers for those whose row does
 * not say the same: what no event told. Read in steps by key; of a table with
 * nothing to do, only the rows and the receipts they carry are read.
 */
export async function checkAnswers(deps: AnswersDeps, connectionId: string, signal?: AbortSignal): Promise<{ looked: number; asked: number }> {
  const count = { looked: 0, asked: 0 };
  await deps.ledgers.refresh?.();
  const view = await deps.viewFor(connectionId);
  if (view === null) return count;
  const hearings = hearingsIn(deps.ledgers, view);
  for (const one of hearings) if (one.missing.length > 0) deps.warn({ connectionId, table: one.table.id, posting: one.posting.id, addOn: one.ledger.addOn, version: one.ledger.version, columns: one.missing }, 'answers: the installed add-on does not tell these columns as they are heard, so they stay as they are');
  if (hearings.length === 0) return count;
  const { db } = await deps.manager.data(connectionId);
  const currency = (await deps.settings?.currency(connectionId)) ?? null;
  for (const hearing of hearings) {
    const { table, told, posting, ledger } = hearing;
    const ref = deps.ledgers.refOf(connectionId, table.id);
    const lines = posting.via !== undefined;
    const own = table.primaryKey[0]!;
    for await (const rows of stepsOf(db, told, hearing.tells.only)) {
      if (signal?.aborted === true) return count;
      const found = await rowsIn(db, ledger.receipts, ledger.receipts.primaryKey[0]!, rows.map((row) => row['receipt_id']));
      const receipts = new Map(found.map((row) => [String(row[ledger.receipts.primaryKey[0]!]), receiptOf(row)]));
      const theirs = rows.flatMap((telling) => {
        const receipt = receipts.get(String(telling['receipt_id']));
        const mine = receipt !== undefined && receipt.posting === posting.id && receipt.ledger === ledger.id && (lines ? receipt.lineTable : receipt.sourceTable) === ref && (lines || receipt.lineTable === '');
        return mine ? [{ telling, receipt, key: lines ? receipt.sourceLine : receipt.sourceRow }] : [];
      });
      if (theirs.length === 0) continue;
      count.looked += theirs.length;
      const asking = new Map((await rowsIn(db, table, own, theirs.map((one) => keyIn(table, one.key)[own]))).map((row) => [table.primaryKey.map((name) => String(row[name])).join('/'), row]));
      for (const { telling, receipt, key } of theirs) {
        const before = asking.get(key);
        // One that keeps no receipt waits for no answer.
        if (before === undefined || before[hearing.receipt] === null) continue;
        // Most rows agree, and that is all that is read of them; one of an earlier round is asked about before it is queued.
        if (Object.keys(unsaid(hearing, telling, before, currency)).length === 0) continue;
        if (!(await owesAnswer(deps, { connectionId, view, hearing, receipt, hops: 0 }, before, currency))) continue;
        await ask(deps, { connectionId, receipts: ledger.receipts.id, receipt: String(receipt.id), hops: 1 });
        count.asked += 1;
      }
    }
  }
  return count;
}

const rowsIn = async (db: Kysely<SourceDatabase>, table: ResolvedTable, column: string, values: readonly unknown[]): Promise<Row[]> =>
  values.length === 0 ? [] : ((await db.selectFrom(table.id as never).selectAll().where(sql.ref(column), 'in', [...new Set(values)] as never).execute()) as Row[]);

/** A table's rows that carry a receipt and are told, so many at a time, in the order of their key. */
async function* stepsOf(db: Kysely<SourceDatabase>, table: ResolvedTable, only: Tells['only']): AsyncGenerator<Row[]> {
  const key = table.primaryKey[0]!;
  let after: unknown;
  for (;;) {
    let query = db.selectFrom(table.id as never).selectAll().where(sql.ref('receipt_id'), 'is not', null);
    if (only !== undefined) query = query.where(sql.ref(only.column), only.set ? 'is not' : 'is', null);
    if (after !== undefined) query = query.where(sql.ref(key), '>', after as never);
    const rows = (await query.orderBy(sql.ref(key)).limit(STEP).execute()) as Row[];
    if (rows.length > 0) yield rows;
    if (rows.length < STEP) return;
    after = rows.at(-1)![key];
  }
}

/**
 * Asks for a look of every database whose rules hear something, when one is
 * due: the first time this server sees it, on a new day, and when what is
 * heard changed: a rule, the add-on's version, an add-on that came or left.
 */
export function createAnswerChecks(deps: AnswersDeps) {
  const seen = new Map<string, string>();
  return async (): Promise<number> => {
    let asked = 0;
    await deps.ledgers.refresh?.();
    for (const connection of await deps.manager.connections.list()) {
      if (connection.disabled) continue;
      const view = await deps.viewFor(connection.id).catch(() => null);
      const hearings = view === null ? [] : hearingsIn(deps.ledgers, view);
      const heard = hearings.map((one) => [one.table.id, one.posting.id, one.pairs, one.ledger.addOn, one.ledger.version, one.tells]);
      const now = JSON.stringify([new Date((deps.now ?? Date.now)()).toISOString().slice(0, 10), heard]);
      if (seen.get(connection.id) === now) continue;
      if (hearings.length > 0) {
        await deps.enqueue({ kind: ANSWERS_CHECK_JOB, payload: { connectionId: connection.id }, dedupeKey: `${ANSWERS_CHECK_JOB}:${connection.id}`, maxAttempts: 3 });
        asked += 1;
      }
      seen.set(connection.id, now);
    }
    return asked;
  };
}

export function registerAnswerHandlers(registry: JobRegistry, deps: AnswersDeps): void {
  registry.registerJobHandler(ANSWER_JOB, answerPayload, async (payload, ctx) => ({ outcome: await answer(deps, payload, ctx.attempt) }), { internal: true });
  registry.registerJobHandler(ANSWERS_CHECK_JOB, checkPayload, async (payload, ctx) => checkAnswers(deps, payload.connectionId, ctx.signal), { internal: true });
}
