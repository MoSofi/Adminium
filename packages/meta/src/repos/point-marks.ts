// SPDX-License-Identifier: MIT
/**
 * pointMarksRepo — adminium_point_marks (0245): the points of an install a
 * business had checked, one row per point and rev. Which points there are,
 * and at which rev, is the install's manifest's to say; a mark of a point or
 * a rev it no longer names stays, and is read again when it is back.
 */
import type { MetaDb } from '../connect.js';
import { POINT_CHECKED_BY_WIDTH, POINT_KEY_WIDTH } from '../migrations/0245_point_marks.js';
import { isDuplicateKeyError } from './util.js';

export { POINT_CHECKED_BY_WIDTH, POINT_KEY_WIDTH };

export interface PointMark {
  manifestId: string;
  point: string;
  rev: number;
  /** Who looked at it, as typed. */
  checkedBy: string;
  /** The day they did, `YYYY-MM-DD`. */
  checkedOn: string;
  note: string | null;
  markedAt: number;
  /** The account that said so; null once it is gone. */
  markedBy: string | null;
}

export function pointMarksRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    /** Every mark of these installs, the highest rev of a point first. */
    async ofInstalls(manifestIds: readonly string[]): Promise<PointMark[]> {
      if (manifestIds.length === 0) return [];
      const rows = await db.selectFrom('adminium_point_marks').selectAll().where('manifestId', 'in', manifestIds).orderBy('point').orderBy('rev', 'desc').execute();
      return rows.map((row) => ({ ...row, rev: Number(row.rev), markedAt: Number(row.markedAt) }));
    },

    /** Marks a point at a rev; marked again, the newer words stand. */
    async put(mark: PointMark): Promise<void> {
      const said = { checkedBy: mark.checkedBy, checkedOn: mark.checkedOn, note: mark.note, markedAt: mark.markedAt, markedBy: mark.markedBy };
      const again = () => db.updateTable('adminium_point_marks').set(said).where('manifestId', '=', mark.manifestId).where('point', '=', mark.point).where('rev', '=', mark.rev).executeTakeFirst();
      const held = await db.selectFrom('adminium_point_marks').select('rev').where('manifestId', '=', mark.manifestId).where('point', '=', mark.point).where('rev', '=', mark.rev).executeTakeFirst();
      if (held !== undefined) {
        await again();
        return;
      }
      try {
        await db.insertInto('adminium_point_marks').values({ manifestId: mark.manifestId, point: mark.point, rev: mark.rev, ...said }).execute();
      } catch (error) {
        // Two people marked it at once.
        if (!isDuplicateKeyError(error)) throw error;
        await again();
      }
    },

    /** Takes the mark at this rev away; false when there was none. */
    async remove(manifestId: string, point: string, rev: number): Promise<boolean> {
      const res = await db.deleteFrom('adminium_point_marks').where('manifestId', '=', manifestId).where('point', '=', point).where('rev', '=', rev).executeTakeFirst();
      return Number(res.numDeletedRows) > 0;
    },
  };
}
export type PointMarksRepo = ReturnType<typeof pointMarksRepo>;
