// SPDX-License-Identifier: MIT
/**
 * PROOFS (`special.proof`): one file for one row of the app's — a doctor's
 * letter for a cancellation that waits for a decision — given by the person
 * that row names, kept while the row is open, gone the moment it is not.
 *
 * The row and its file are made and removed here alone. The person hands the
 * file in through their own session (`routes/public/proofs.ts`); the owner
 * opens it through the logged door; nobody lists it, copies it or finds it by
 * name (it is kept under one plain name, never the one the person's file had:
 * that often says what is wrong with them).
 *
 * GONE WITH THE DECISION. Every write of the row the file is for is heard as
 * it is announced ({@link ProofRows.onRecordEvent}); a row that is no longer
 * open lets its file go at once. What a stopped server never heard, the pass
 * at start and every hour finds: a proof whose row is closed, or is not there.
 */
import type { MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { TableSpecialRule } from '../connections/effective-schema.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { RecordWriteEvent } from '../crud/after-record-write.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { onSpecialRows, removeSpecialRows, specialRowsWhere, type SpecialFilesDeps } from './rows.js';

const DAY_MS = 86_400_000;
type Db = Kysely<SourceDatabase>;
export type ProofRule = NonNullable<TableSpecialRule['proof']>;

/** A table of proofs, with the table each is for. */
export interface ProofTable {
  connectionId: string;
  table: ResolvedTable;
  target: ResolvedTable;
  rule: ProofRule;
  subject: string;
}

/** The proof tables of a view. */
export function proofTablesOf(view: SnapshotView): ProofTable[] {
  const out: ProofTable[] = [];
  for (const one of view.model.tables) {
    const rule = one.special?.proof;
    if (rule === undefined) continue;
    const target = view.linkTable(rule.table);
    if (target === null || target.primaryKey.length !== 1) continue;
    out.push({ connectionId: view.connectionId, table: view.table(one.id), target, rule, subject: one.special!.subject });
  }
  return out;
}

/** Whether the row a proof is for takes and keeps one now. */
export const isOpen = (rule: ProofRule, row: Row | null | undefined): boolean => row !== null && row !== undefined && rule.open.in.includes(String(row[rule.open.column]));

/** Until when a file is taken for a row: so many days from when it was made; null when that is not kept. */
export function takenUntil(rule: ProofRule, row: Row): number | null {
  const from = readInstant(row[rule.from]);
  return from === null ? null : from.getTime() + rule.days * DAY_MS;
}

/** The key of the person who may give the file: the first of the rule's columns that names somebody. */
export function giverOf(rule: ProofRule, row: Row): string | null {
  for (const column of rule.person) {
    const value = row[column];
    if (value !== null && value !== undefined && value !== '') return String(value);
  }
  return null;
}

export interface ProofDeps extends SpecialFilesDeps {
  manager: Pick<ConnectionManager, 'data'>;
}

/** The row a proof is for, by its key. */
export async function proofTarget(db: Db, proof: ProofTable, key: string): Promise<Row | null> {
  const rows = (await onSpecialRows(proof.target, () => db.selectFrom(proof.target.id as never).selectAll().where(sql.ref(proof.target.primaryKey[0]!), '=', key as never).limit(1).execute())) as Row[];
  return rows[0] ?? null;
}

/** Takes away the file kept for one row, if there is one. */
export async function dropProof(deps: ProofDeps, proof: ProofTable, db: Db, key: unknown): Promise<number> {
  return removeSpecialRows(deps, { connectionId: proof.connectionId, table: proof.table, db }, await specialRowsWhere(db, proof.table, proof.rule.for, key));
}

export function createProofRows(deps: ProofDeps & { meta: MetaDb }) {
  /** Which tables have a proof hanging on them, per database: read again when the schema's rules move. */
  const known = new Map<string, { stamp: string; tables: Set<string> }>();
  async function heard(connectionId: string, tableId: string): Promise<boolean> {
    const marks = await deps.meta.db.selectFrom('adminium_schema_overrides').select(['id', 'value', 'updatedAt'] as never).where('connectionId', '=', connectionId).where('op', '=', 'table.special' as never).where('status', '=', 'active').execute();
    if (marks.length === 0) return false;
    const stamp = JSON.stringify(marks);
    let kept = known.get(connectionId);
    if (kept?.stamp !== stamp) {
      kept = { stamp, tables: new Set(proofTablesOf(await loadSnapshotView(deps.meta, connectionId)).map((proof) => proof.target.id)) };
      known.set(connectionId, kept);
    }
    return kept.tables.has(tableId);
  }

  return {
    /** A row was written: a proof kept for it goes when it is no longer open. Never throws. */
    async onRecordEvent(event: Pick<RecordWriteEvent, 'connectionId' | 'table' | 'action' | 'before' | 'after'>): Promise<void> {
      if (event.action === 'create') return;
      try {
        if (!(await heard(event.connectionId, event.table.id))) return;
        const { db } = await deps.manager.data(event.connectionId);
        for (const proof of proofTablesOf(await loadSnapshotView(deps.meta, event.connectionId))) {
          if (proof.target.id !== event.table.id) continue;
          const key = (event.after ?? event.before)?.[proof.target.primaryKey[0]!];
          if (key === null || key === undefined) continue;
          // As it stands now, not as this write left it: another may have landed since.
          if (isOpen(proof.rule, await proofTarget(db, proof, String(key)))) continue;
          await dropProof(deps, proof, db, key);
        }
      } catch (error) {
        deps.log?.warn({ err: { message: error instanceof Error ? error.name : 'error' }, table: event.table.id }, 'special: a proof could not be let go with its row; the next pass takes it');
      }
    },

    /** Every proof whose row is closed or gone, on every database. Answers how many went. */
    async sweep(): Promise<number> {
      const marks = await deps.meta.db.selectFrom('adminium_schema_overrides').select('connectionId').where('op', '=', 'table.special' as never).where('status', '=', 'active').execute();
      let gone = 0;
      for (const connectionId of new Set(marks.map((one) => one.connectionId))) {
        try {
          const proofs = proofTablesOf(await loadSnapshotView(deps.meta, connectionId));
          if (proofs.length === 0) continue;
          const { db } = await deps.manager.data(connectionId);
          for (const proof of proofs) {
            const rows = (await onSpecialRows(proof.table, () => db.selectFrom(proof.table.id as never).selectAll().limit(5000).execute())) as Row[];
            for (const row of rows) {
              if (isOpen(proof.rule, await proofTarget(db, proof, String(row[proof.rule.for])))) continue;
              gone += await removeSpecialRows(deps, { connectionId, table: proof.table, db }, [row]);
            }
          }
        } catch (error) {
          deps.log?.warn({ err: { message: error instanceof Error ? error.name : 'error' }, connectionId }, 'special: the proofs of a database could not be looked at; tried again within the hour');
        }
      }
      return gone;
    },
  };
}

export type ProofRows = ReturnType<typeof createProofRows>;
