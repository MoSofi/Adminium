// SPDX-License-Identifier: AGPL-3.0-only
/**
 * mediaPositionsRepo — where a signed-in person stopped in a film (wave
 * 0217). Saved a few at once (`PUT /public/media/positions`): each place is
 * changed where it is kept, else made; two saves of one place at once end
 * with one row (the unique index refuses the second insert, which then
 * changes the row the first made). A place is never moved back in time: a
 * late batch older than what is kept changes nothing.
 */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';

/** One place in one film. */
export interface MediaPlace {
  ref: string;
  rowId: string;
  column: string;
}

export interface MediaPosition extends MediaPlace {
  seconds: number;
  durationSeconds: number | null;
  updatedAt: number;
}

/** The most rows one read lists. */
export const MEDIA_POSITIONS_READ_MAX = 100;

export function mediaPositionsRepo(meta: MetaDb) {
  const { db } = meta;

  const change = async (keyId: string, person: string, place: MediaPosition): Promise<boolean> => {
    const res = await db
      .updateTable('adminium_media_positions')
      .set({ seconds: place.seconds, durationSeconds: place.durationSeconds, updatedAt: place.updatedAt })
      .where('keyId', '=', keyId)
      .where('person', '=', person)
      .where('ref', '=', place.ref)
      .where('rowId', '=', place.rowId)
      .where('columnRef', '=', place.column)
      .where('updatedAt', '<=', place.updatedAt)
      .executeTakeFirst();
    if (Number(res.numUpdatedRows) > 0) return true;
    // No row changed: none there yet, or a newer one is (left as it is).
    const held = await db
      .selectFrom('adminium_media_positions')
      .select('id')
      .where('keyId', '=', keyId)
      .where('person', '=', person)
      .where('ref', '=', place.ref)
      .where('rowId', '=', place.rowId)
      .where('columnRef', '=', place.column)
      .executeTakeFirst();
    return held !== undefined;
  };

  return {
    /** Keep each place's second, made where none is kept yet. */
    async save(keyId: string, person: string, places: readonly MediaPosition[]): Promise<void> {
      for (const place of places) {
        if (await change(keyId, person, place)) continue;
        try {
          await db
            .insertInto('adminium_media_positions')
            .values({ id: newId('mpo'), keyId, person, ref: place.ref, rowId: place.rowId, columnRef: place.column, seconds: place.seconds, durationSeconds: place.durationSeconds, updatedAt: place.updatedAt })
            .execute();
        } catch (error) {
          // Another save made the row a moment ago: change it instead.
          if (!(await change(keyId, person, place))) throw error;
        }
      }
    },

    /** The places kept for one person on one entry, of these rows. */
    async list(keyId: string, person: string, ref: string, rowIds: readonly string[]): Promise<MediaPosition[]> {
      if (rowIds.length === 0) return [];
      const rows = await db
        .selectFrom('adminium_media_positions')
        .selectAll()
        .where('keyId', '=', keyId)
        .where('person', '=', person)
        .where('ref', '=', ref)
        .where('rowId', 'in', [...rowIds].slice(0, MEDIA_POSITIONS_READ_MAX))
        .orderBy('updatedAt', 'desc')
        .limit(MEDIA_POSITIONS_READ_MAX * 8)
        .execute();
      return rows.map((row) => ({
        ref: row.ref,
        rowId: row.rowId,
        column: row.columnRef,
        seconds: Number(row.seconds),
        durationSeconds: row.durationSeconds === null ? null : Number(row.durationSeconds),
        updatedAt: Number(row.updatedAt),
      }));
    },

    /** Every place kept through a key: removed with it. */
    async removeForKey(keyId: string): Promise<number> {
      const res = await db.deleteFrom('adminium_media_positions').where('keyId', '=', keyId).executeTakeFirst();
      return Number(res.numDeletedRows);
    },
  };
}
