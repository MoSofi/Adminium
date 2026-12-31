// SPDX-License-Identifier: MIT
/**
 * originalDuesRepo — adminium_original_dues (0294): what an original that is
 * still to be made is made from, as it stood when its row was issued.
 *
 * A due is written inside the save that issues the row, before that save is
 * kept, so it begins as `writing`: only once the save is known to have been
 * kept is there an original to make. A server that stops in between leaves
 * one `writing`, and the row itself then says which it was.
 *
 * It holds a customer's data for one purpose and goes with it: once the
 * original is made, or its add-on says that the row has none, the due is
 * deleted.
 */
import type { Kysely, Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import type { RecordRef } from '../schema/json-payloads.js';
import type { AdminiumOriginalDuesTable, MetaDB } from '../schema/tables.js';
import { clampKey, entityKeyOf } from './documents.js';
import { affected, packJson, readJson } from './util.js';

/** `writing`: its save is not known to have been kept. `held`, `failed`: nothing was made, and it is asked for again now and then. */
export type OriginalDueState = 'writing' | 'waiting' | 'held' | 'failed';

export interface OriginalDue {
  id: string;
  key: string;
  profileId: string;
  kind: string;
  connectionId: string;
  entity: RecordRef;
  /** Which row it was, beside its key (`original_row` of a document). */
  entityRow: string | null;
  number: string;
  /** What the document says, or null: it could not be read, and `error` says why. */
  frozen: string | null;
  state: OriginalDueState;
  attempts: number;
  nextAt: number;
  error: string | null;
  createdAt: number;
}

export interface CreateOriginalDue {
  key: string;
  profileId: string;
  kind: string;
  connectionId: string;
  entity: RecordRef;
  entityRow: string | null;
  number: string;
  frozen: string | null;
  error?: string | null | undefined;
}

const hydrate = (row: Selectable<AdminiumOriginalDuesTable>): OriginalDue => ({
  id: row.id,
  key: row.dueKey,
  profileId: row.profileId,
  kind: row.kind,
  connectionId: row.connectionId,
  entity: readJson<RecordRef>(row.entity),
  entityRow: row.entityRow,
  number: row.number,
  frozen: row.frozen,
  state: row.state as OriginalDueState,
  attempts: Number(row.attempts),
  nextAt: Number(row.nextAt),
  error: row.error,
  createdAt: Number(row.createdAt),
});

export function originalDuesRepo(meta: Pick<MetaDb, 'db'>) {
  const db = meta.db as unknown as Kysely<MetaDB>;

  const ofRow = (connectionId: string, entity: { table: string; pk: Readonly<Record<string, unknown>> }) =>
    db.selectFrom('adminium_original_dues').selectAll().where('connectionId', '=', connectionId).where('entityTable', '=', clampKey(entity.table)).where('entityId', '=', entityKeyOf(entity.pk));

  return {
    /**
     * Written down inside the save that issues the row. One that is there
     * under its key was never made into anything, so what the row says now
     * takes its place.
     */
    async write(input: CreateOriginalDue, at: number): Promise<string> {
      await db.deleteFrom('adminium_original_dues').where('dueKey', '=', input.key).execute();
      const id = newId('odue');
      await db
        .insertInto('adminium_original_dues')
        .values({
          id,
          dueKey: input.key,
          profileId: input.profileId,
          kind: input.kind,
          connectionId: input.connectionId,
          entity: packJson(input.entity),
          entityTable: clampKey(input.entity.table),
          entityId: entityKeyOf(input.entity.pk),
          entityRow: input.entityRow,
          number: input.number,
          frozen: input.frozen,
          state: 'writing',
          attempts: 0,
          nextAt: at,
          error: input.error ?? null,
          createdAt: at,
        })
        .execute();
      return id;
    },

    async findById(id: string): Promise<OriginalDue | null> {
      const row = await db.selectFrom('adminium_original_dues').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : hydrate(row);
    },

    /** What is still owed of one row, of every kind, oldest first. */
    async ofRow(connectionId: string, entity: { table: string; pk: Readonly<Record<string, unknown>> }): Promise<OriginalDue[]> {
      return (await ofRow(connectionId, entity).orderBy('createdAt').orderBy('id').execute()).map(hydrate);
    },

    /** The saves that wrote these were kept; looked for from `nextAt` on, once their job had its chance. */
    async kept(ids: readonly string[], nextAt: number): Promise<void> {
      for (let from = 0; from < ids.length; from += 200) {
        await db.updateTable('adminium_original_dues').set({ state: 'waiting', nextAt }).where('id', 'in', ids.slice(from, from + 200)).where('state', '=', 'writing').execute();
      }
    },

    /** The row it is of says something else of itself now (another customer): it is the same row all the same. */
    async setRow(id: string, row: string | null): Promise<void> {
      await db.updateTable('adminium_original_dues').set({ entityRow: row }).where('id', '=', id).execute();
    },

    /** Whether anything is owed on a connection at all. */
    async any(connectionId: string): Promise<boolean> {
      return (await db.selectFrom('adminium_original_dues').select('id').where('connectionId', '=', connectionId).limit(1).executeTakeFirst()) !== undefined;
    },

    /** What is owed of rows of these tables, without what it is made from. */
    async ofTables(tables: readonly string[]): Promise<Pick<Selectable<AdminiumOriginalDuesTable>, 'id' | 'kind' | 'connectionId' | 'entity' | 'entityTable' | 'entityId' | 'number' | 'createdAt'>[]> {
      return await db.selectFrom('adminium_original_dues').select(['id', 'kind', 'connectionId', 'entity', 'entityTable', 'entityId', 'number', 'createdAt']).where('entityTable', 'in', tables).orderBy('id').execute();
    },

    async remove(ids: readonly string[]): Promise<void> {
      for (let from = 0; from < ids.length; from += 200) await db.deleteFrom('adminium_original_dues').where('id', 'in', ids.slice(from, from + 200)).execute();
    },

    /** What is to be looked at now, without what it is made from: that is read one at a time. */
    async next(at: number, limit: number): Promise<{ id: string; connectionId: string; state: OriginalDueState }[]> {
      const rows = await db.selectFrom('adminium_original_dues').select(['id', 'connectionId', 'state']).where('nextAt', '<=', at).orderBy('nextAt').orderBy('id').limit(limit).execute();
      return rows.map((row) => ({ ...row, state: row.state as OriginalDueState }));
    },

    /** It was tried and nothing was made: why, and when it is tried again. Only while it is owed. */
    async tried(id: string, input: { state: OriginalDueState; attempts: number; nextAt: number; error: string | null; frozen?: string }): Promise<boolean> {
      const rows = await db
        .updateTable('adminium_original_dues')
        .set({ state: input.state, attempts: input.attempts, nextAt: input.nextAt, error: input.error === null ? null : input.error.slice(0, 2000), ...(input.frozen === undefined ? {} : { frozen: input.frozen }) })
        .where('id', '=', id)
        .executeTakeFirst();
      return affected(rows.numUpdatedRows) > 0;
    },

    /** Rows that are gone (or were made again under the same key): nothing is owed of them. */
    async forgetRows(connectionId: string, table: string, pks: readonly Readonly<Record<string, unknown>>[]): Promise<void> {
      for (let from = 0; from < pks.length; from += 200) {
        await db
          .deleteFrom('adminium_original_dues')
          .where('connectionId', '=', connectionId)
          .where('entityTable', '=', clampKey(table))
          .where('entityId', 'in', pks.slice(from, from + 200).map(entityKeyOf))
          .execute();
      }
    },

    /** Tables that were deleted, or a whole connection. */
    async forgetTables(connectionId: string, tables: readonly string[] | 'all'): Promise<void> {
      if (tables !== 'all' && tables.length === 0) return;
      let query = db.deleteFrom('adminium_original_dues').where('connectionId', '=', connectionId);
      if (tables !== 'all') query = query.where('entityTable', 'in', tables.map(clampKey));
      await query.execute();
    },

    /** Owed since before `at`, and never made. */
    async forgetBefore(at: number): Promise<number> {
      return affected((await db.deleteFrom('adminium_original_dues').where('createdAt', '<', at).executeTakeFirst()).numDeletedRows);
    },
  };
}
