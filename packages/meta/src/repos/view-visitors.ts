// SPDX-License-Identifier: AGPL-3.0-only
/**
 * viewVisitorsRepo — adminium_view_visitors (0169): a door's different
 * visitors of one day, as a HyperLogLog sketch (plan 89 V4, N13).
 *
 * {@link ViewVisitorsRepo.merge} merges a sketch into the day's row by the
 * larger of each register, with a compare-and-set on the stored text (read,
 * merge, write where the text is still what was read; a few tries): two
 * processes flushing at once both land, and a sketch that adds nothing writes
 * nothing. Not for use inside a transaction (a duplicate key aborts a Postgres
 * one). {@link ViewVisitorsRepo.days} answers about how many different visitors
 * each day had over the installs and kinds named: the union over their doors.
 */
import type { MetaDb } from '../connect.js';
import { emptySketch, estimateSketch, mergeSketch, readSketch, sketchText, type Sketch } from '../view-sketch.js';
import { affected, isDuplicateKeyError } from './util.js';

/** One door's day. */
export interface ViewVisitorsKey {
  installId: string;
  kind: string;
  door: string;
  day: string;
}

/** An install and a kind whose visitors a read sums. */
export interface ViewVisitorsOf {
  installId: string;
  kind: string;
}

/** About how many different visitors one day had. */
export interface ViewVisitorsDay {
  day: string;
  about: number;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TRIES = 5;

export function viewVisitorsRepo(meta: MetaDb) {
  const { db } = meta;
  const table = 'adminium_view_visitors' as const;
  const scope = (key: ViewVisitorsKey) =>
    db.selectFrom(table).select('sketch').where('installId', '=', key.installId).where('kind', '=', key.kind).where('door', '=', key.door).where('day', '=', key.day);

  return {
    /** Merge a sketch into a door's day (see the header). Answers whether it landed. */
    async merge(key: ViewVisitorsKey, sketch: Sketch): Promise<boolean> {
      if (!DAY_RE.test(key.day)) throw new Error('A visitors day is written YYYY-MM-DD.');
      for (let attempt = 0; attempt < TRIES; attempt += 1) {
        const row = await scope(key).executeTakeFirst();
        if (row === undefined) {
          try {
            await db.insertInto(table).values({ ...key, sketch: sketchText(sketch) }).execute();
            return true;
          } catch (error) {
            if (!isDuplicateKeyError(error)) throw error;
            continue;
          }
        }
        const held = readSketch(row.sketch) ?? emptySketch();
        if (!mergeSketch(held, sketch)) return true;
        const res = await db
          .updateTable(table)
          .set({ sketch: sketchText(held) })
          .where('installId', '=', key.installId)
          .where('kind', '=', key.kind)
          .where('door', '=', key.door)
          .where('day', '=', key.day)
          .where('sketch', '=', row.sketch)
          .executeTakeFirst();
        if (affected(res.numUpdatedRows) === 1) return true;
      }
      return false;
    },

    /** About how many different visitors each day from `from` to `to` had, over the installs and kinds named (none: none). */
    async days(opts: { from: string; to: string; of: readonly ViewVisitorsOf[] }): Promise<ViewVisitorsDay[]> {
      if (opts.of.length === 0) return [];
      const rows = await db
        .selectFrom(table)
        .select(['day', 'sketch'])
        .where('day', '>=', opts.from)
        .where('day', '<=', opts.to)
        .where((eb) => eb.or(opts.of.map((one) => eb.and([eb('installId', '=', one.installId), eb('kind', '=', one.kind)]))))
        .orderBy('day')
        .execute();
      const byDay = new Map<string, Sketch>();
      for (const row of rows) {
        const sketch = readSketch(row.sketch);
        if (sketch === null) continue;
        const held = byDay.get(row.day);
        if (held === undefined) byDay.set(row.day, sketch);
        else mergeSketch(held, sketch);
      }
      return [...byDay].map(([day, sketch]) => ({ day, about: estimateSketch(sketch) }));
    },

    /** The daily sweep: days before `day`. Answers how many rows went. */
    async purgeBefore(day: string): Promise<number> {
      if (!DAY_RE.test(day)) throw new Error('A visitors day is written YYYY-MM-DD.');
      const res = await db.deleteFrom(table).where('day', '<', day).executeTakeFirst();
      return affected(res.numDeletedRows);
    },
  };
}

export type ViewVisitorsRepo = ReturnType<typeof viewVisitorsRepo>;
