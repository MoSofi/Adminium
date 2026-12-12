// SPDX-License-Identifier: AGPL-3.0-only
/**
 * rowSurfacesRepo — adminium_row_surfaces (0158): the customer surface a row
 * was made through, read when the mail about it builds its links.
 */
import type { MetaDb } from '../connect.js';
import { isDuplicateKeyError } from './util.js';

export interface RowRef {
  connectionId: string;
  tableRef: string;
  rowKey: string;
}

export function rowSurfacesRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    /** Record a row's surface; a row recorded already keeps its first. */
    async stamp(row: RowRef, surface: string, at: number = Date.now()): Promise<void> {
      try {
        await db.insertInto('adminium_row_surfaces').values({ ...row, surface, createdAt: at }).execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
    },

    /** The surface a row was made through, or null for surface one. */
    async surfaceOf(row: RowRef): Promise<string | null> {
      const found = await db
        .selectFrom('adminium_row_surfaces')
        .select('surface')
        .where('connectionId', '=', row.connectionId)
        .where('tableRef', '=', row.tableRef)
        .where('rowKey', '=', row.rowKey)
        .executeTakeFirst();
      return found?.surface ?? null;
    },
  };
}

export type RowSurfacesRepo = ReturnType<typeof rowSurfacesRepo>;
