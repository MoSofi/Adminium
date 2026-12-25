// SPDX-License-Identifier: MIT
/**
 * sharedRowsRepo — adminium_shared_rows (0288): which rows of an app, beside
 * the one that made it, are on a row of an add-on. Written after a posting
 * changed a row another source had made; read by the nightly deletion.
 */
import { createHash } from 'node:crypto';

import type { MetaDb } from '../connect.js';
import { affected, isDuplicateKeyError } from './util.js';

/** A row by its table (the snapshot id) and its key, as `pkLabel` writes it. */
export interface SharedRowRef {
  connectionId: string;
  table: string;
  key: string;
}
export interface SharedSource {
  table: string;
  key: string;
  /** When it was last handed over into the row. */
  at: number;
}

const digest = (...parts: readonly string[]): string => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const rowId = (row: SharedRowRef): string => digest(row.connectionId, row.table, row.key);
const AT_ONCE = 200;

export function sharedRowsRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    /** Writes down that `source` is on `row` too; said again, only the time moves. */
    async add(row: SharedRowRef, source: { table: string; key: string }, at: number): Promise<void> {
      const id = digest(row.connectionId, row.table, row.key, source.table, source.key);
      const again = async (): Promise<number> => affected((await db.updateTable('adminium_shared_rows').set({ handedAt: at }).where('id', '=', id).executeTakeFirst()).numUpdatedRows);
      if ((await again()) > 0) return;
      try {
        await db.insertInto('adminium_shared_rows').values({ id, rowId: rowId(row), sourceTable: source.table, sourceKey: source.key, handedAt: at }).execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        await again();
      }
    },

    /** The other sources of each of these rows of one table; a row with none is not in it. */
    async of(connectionId: string, table: string, keys: readonly string[]): Promise<Map<string, SharedSource[]>> {
      const out = new Map<string, SharedSource[]>();
      const byId = new Map(keys.map((key) => [rowId({ connectionId, table, key }), key]));
      const ids = [...byId.keys()];
      for (let from = 0; from < ids.length; from += AT_ONCE) {
        const rows = await db.selectFrom('adminium_shared_rows').selectAll().where('rowId', 'in', ids.slice(from, from + AT_ONCE)).orderBy('id').execute();
        for (const row of rows) {
          const key = byId.get(row.rowId)!;
          out.set(key, [...(out.get(key) ?? []), { table: row.sourceTable, key: row.sourceKey, at: Number(row.handedAt) }]);
        }
      }
      return out;
    },

    /** Rows that were let go of: nobody asks for them again. */
    async forget(connectionId: string, table: string, keys: readonly string[]): Promise<void> {
      const ids = [...new Set(keys)].map((key) => rowId({ connectionId, table, key }));
      for (let from = 0; from < ids.length; from += AT_ONCE) await db.deleteFrom('adminium_shared_rows').where('rowId', 'in', ids.slice(from, from + AT_ONCE)).execute();
    },
  };
}

export type SharedRowsRepo = ReturnType<typeof sharedRowsRepo>;
