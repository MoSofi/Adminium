// SPDX-License-Identifier: AGPL-3.0-only
/**
 * viewMonthsRepo — adminium_view_months + adminium_view_rollup (0170): what
 * strangers saw, by month, kept forever (plan 89 V6, Q6 B; WD-5, FP-10, PL-5).
 *
 * {@link ViewMonthsRepo.rollDay} rolls ONE day into its month, in one
 * transaction that first moves the mark (`rolled_through`) from the day
 * before to this day and does nothing when the mark is not there any more:
 * two processes rolling at once roll each day once (the second waits on the
 * mark's row, then finds it moved). It adds, from that day's rows:
 *  - each thing's views (`adminium_view_days`), with the door it was seen at;
 *  - each door's "about" different visitors (`adminium_view_visitors`) to its
 *    visitor-days;
 *  - where visitors came from (`source`, `utm_*` of `adminium_view_facets`).
 * Rolling the month's last day closes it: each of its free-text values seen
 * fewer than {@link MONTH_FEW} times is folded into `(other)` (a campaign's
 * words may name a person; N12). Other breakdowns are not kept by month:
 * their day rows follow their measure's months.
 *
 * The daily rows are never read again for a month once rolled; they go with
 * their own sweep.
 */
import { sql, type Transaction } from 'kysely';

import type { MetaDb } from '../connect.js';
import type { MetaDB } from '../schema/tables.js';
import { readSketch, estimateSketch } from '../view-sketch.js';
import { FACET_OTHER, type FacetDim } from './view-facets.js';
import { affected } from './util.js';

/** The breakdowns kept by month, forever: where visitors came from. */
export const MONTH_DIMS: readonly FacetDim[] = ['source', 'utm_source', 'utm_medium', 'utm_campaign'];
/** A value seen fewer times than this in a closed month is folded into `(other)`. */
export const MONTH_FEW = 5;
/** The mark's name. */
export const ROLLUP_MONTHS = 'months';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const DAY_MS = 86_400_000;

/** The day after (or `n` days after) a `YYYY-MM-DD`. */
export function dayAfter(day: string, n = 1): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** One month's figures for one install and kind. */
export interface ViewMonthPoint {
  month: string;
  installId: string;
  kind: string;
  views: number;
  visitorDays: number;
}

/** An install and kind (and, for a kind of rows, the table) a read covers. */
export interface ViewMonthsOf {
  installId: string;
  kind: string;
  place?: string | undefined;
}

/** Where a thing of an install and kind is counted (its door), or `''` for an install removed since. */
export type DoorOfThing = (installId: string, kind: string) => Promise<string>;

type Trx = Transaction<MetaDB>;

interface MonthRow {
  installId: string;
  kind: string;
  thing: string;
  place: string;
  door: string;
  month: string;
  dim: string;
  value: string;
  views: number;
  visitorDays: number;
}

const KEY = ['installId', 'kind', 'thing', 'place', 'door', 'month', 'dim', 'value'] as const;

export function viewMonthsRepo(meta: MetaDb) {
  const { db } = meta;
  const table = 'adminium_view_months' as const;

  /** Adds rows (summing into a row already there), with the dialect's own upsert. */
  async function addRows(trx: Trx, rows: readonly MonthRow[]): Promise<void> {
    for (let at = 0; at < rows.length; at += 200) {
      const values = rows.slice(at, at + 200);
      const insert = trx.insertInto(table).values(values);
      if (meta.dialect === 'mysql') await insert.onDuplicateKeyUpdate({ views: sql`views + values(views)`, visitorDays: sql`visitor_days + values(visitor_days)` }).execute();
      else
        await insert
          .onConflict((conflict) =>
            conflict.columns([...KEY]).doUpdateSet((eb) => ({
              views: eb('adminium_view_months.views', '+', eb.ref('excluded.views')),
              visitorDays: eb('adminium_view_months.visitorDays', '+', eb.ref('excluded.visitorDays')),
            })),
          )
          .execute();
    }
  }

  /** A closed month: each free-text value seen fewer than {@link MONTH_FEW} times, folded into `(other)`. */
  async function closeMonth(trx: Trx, month: string): Promise<void> {
    const few = await trx
      .selectFrom(table)
      .selectAll()
      .where('month', '=', month)
      .where('dim', 'in', [...MONTH_DIMS])
      .where('value', '<>', FACET_OTHER)
      .where('views', '<', MONTH_FEW)
      .execute();
    if (few.length === 0) return;
    const other = new Map<string, MonthRow>();
    for (const row of few) {
      const id = JSON.stringify([row.installId, row.kind, row.door, row.dim]);
      const held = other.get(id);
      if (held !== undefined) held.views += Number(row.views);
      else other.set(id, { installId: row.installId, kind: row.kind, thing: '', place: '', door: row.door, month, dim: row.dim, value: FACET_OTHER, views: Number(row.views), visitorDays: 0 });
    }
    for (const row of few) {
      await trx
        .deleteFrom(table)
        .where('installId', '=', row.installId)
        .where('kind', '=', row.kind)
        .where('thing', '=', row.thing)
        .where('place', '=', row.place)
        .where('door', '=', row.door)
        .where('month', '=', month)
        .where('dim', '=', row.dim)
        .where('value', '=', row.value)
        .execute();
    }
    await addRows(trx, [...other.values()]);
  }

  return {
    /** The last day rolled, or null before the first roll. */
    async rolledThrough(): Promise<string | null> {
      return (await db.selectFrom('adminium_view_rollup').select('rolledThrough').where('name', '=', ROLLUP_MONTHS).executeTakeFirst())?.rolledThrough ?? null;
    },

    /** The earliest day any daily row holds, or null when there is none. */
    async firstDay(): Promise<string | null> {
      const firsts = await Promise.all([
        db.selectFrom('adminium_view_days').select((eb) => eb.fn.min('day').as('day')).executeTakeFirst(),
        db.selectFrom('adminium_view_facets').select((eb) => eb.fn.min('day').as('day')).executeTakeFirst(),
        db.selectFrom('adminium_view_visitors').select((eb) => eb.fn.min('day').as('day')).executeTakeFirst(),
      ]);
      const days = firsts.map((row) => row?.day).filter((day): day is string => typeof day === 'string' && DAY_RE.test(day));
      return days.length === 0 ? null : days.sort()[0]!;
    },

    /** Sets the mark where none is yet (the day before the first to roll). Answers the mark held after. */
    async startAt(dayBefore: string): Promise<string> {
      if (!DAY_RE.test(dayBefore)) throw new Error('A roll-up day is written YYYY-MM-DD.');
      const held = await this.rolledThrough();
      if (held !== null) return held;
      try {
        await db.insertInto('adminium_view_rollup').values({ name: ROLLUP_MONTHS, rolledThrough: dayBefore }).execute();
      } catch {
        // Another process set it first.
      }
      return (await this.rolledThrough()) ?? dayBefore;
    },

    /**
     * Rolls `day` into its month (see the header), the mark moved from the day before in the same transaction.
     * Answers false, having written nothing, when the mark was not on the day before (another process rolled it).
     */
    async rollDay(day: string, doorOf: DoorOfThing): Promise<boolean> {
      if (!DAY_RE.test(day)) throw new Error('A roll-up day is written YYYY-MM-DD.');
      const before = dayAfter(day, -1);
      const month = day.slice(0, 7);
      // What the day holds, read before the transaction (the doors may ask the manifests).
      const things = await db.selectFrom('adminium_view_days').select(['installId', 'kind', 'thing', 'place', 'views']).where('day', '=', day).execute();
      const sketches = await db.selectFrom('adminium_view_visitors').select(['installId', 'kind', 'door', 'sketch']).where('day', '=', day).execute();
      const facets = await db.selectFrom('adminium_view_facets').select(['installId', 'kind', 'door', 'dim', 'value', 'views']).where('day', '=', day).where('dim', 'in', [...MONTH_DIMS]).execute();
      const doors = new Map<string, string>();
      const rows: MonthRow[] = [];
      for (const one of things) {
        const id = JSON.stringify([one.installId, one.kind]);
        let door = doors.get(id);
        if (door === undefined) {
          door = await doorOf(one.installId, one.kind);
          doors.set(id, door);
        }
        rows.push({ installId: one.installId, kind: one.kind, thing: one.thing, place: one.place, door, month, dim: '', value: '', views: Number(one.views), visitorDays: 0 });
      }
      for (const one of sketches) {
        const sketch = readSketch(one.sketch);
        if (sketch === null) continue;
        rows.push({ installId: one.installId, kind: one.kind, thing: '', place: '', door: one.door, month, dim: '', value: '', views: 0, visitorDays: estimateSketch(sketch) });
      }
      for (const one of facets) rows.push({ installId: one.installId, kind: one.kind, thing: '', place: '', door: one.door, month, dim: one.dim, value: one.value, views: Number(one.views), visitorDays: 0 });
      return db.transaction().execute(async (trx) => {
        const moved = await trx.updateTable('adminium_view_rollup').set({ rolledThrough: day }).where('name', '=', ROLLUP_MONTHS).where('rolledThrough', '=', before).executeTakeFirst();
        if (affected(moved.numUpdatedRows) !== 1) return false;
        await addRows(trx, rows);
        if (dayAfter(day).slice(0, 7) !== month) await closeMonth(trx, month);
        return true;
      });
    },

    /** Each month's views and visitor-days from `fromMonth` to `toMonth`, per install and kind, over those named. */
    async series(opts: { fromMonth: string; toMonth: string; of: readonly ViewMonthsOf[] }): Promise<ViewMonthPoint[]> {
      if (opts.of.length === 0) return [];
      if (!MONTH_RE.test(opts.fromMonth) || !MONTH_RE.test(opts.toMonth)) throw new Error('A month is written YYYY-MM.');
      const rows = await db
        .selectFrom(table)
        .select((eb) => ['month', 'installId', 'kind', eb.fn.sum<number | string>('views').as('views'), eb.fn.sum<number | string>('visitorDays').as('visitorDays')])
        .where('month', '>=', opts.fromMonth)
        .where('month', '<=', opts.toMonth)
        .where('dim', '=', '')
        .where((eb) =>
          eb.or(opts.of.map((one) => eb.and([eb('installId', '=', one.installId), eb('kind', '=', one.kind), ...(one.place === undefined ? [] : [eb('place', '=', one.place)])]))),
        )
        .groupBy(['month', 'installId', 'kind'])
        .orderBy('month')
        .orderBy('installId')
        .orderBy('kind')
        .execute();
      return rows.map((row) => ({ month: row.month, installId: row.installId, kind: row.kind, views: Number(row.views), visitorDays: Number(row.visitorDays) }));
    },

    /** One month's values of one breakdown kept by month, most first, over the installs and kinds named. */
    async tops(opts: { month: string; dim: FacetDim; of: readonly ViewMonthsOf[]; limit: number }): Promise<{ value: string; views: number }[]> {
      if (opts.of.length === 0 || opts.limit < 1) return [];
      const rows = await db
        .selectFrom(table)
        .select((eb) => ['value', eb.fn.sum<number | string>('views').as('views')])
        .where('month', '=', opts.month)
        .where('dim', '=', opts.dim)
        .where((eb) => eb.or(opts.of.map((one) => eb.and([eb('installId', '=', one.installId), eb('kind', '=', one.kind)]))))
        .groupBy('value')
        .execute();
      return rows
        .map((row) => ({ value: row.value, views: Number(row.views) }))
        .sort((a, b) => b.views - a.views || (a.value < b.value ? -1 : 1))
        .slice(0, opts.limit);
    },

    /** The installs, kinds and places with months from `fromMonth` to `toMonth`. */
    async kindsIn(opts: { fromMonth: string; toMonth: string }): Promise<{ installId: string; kind: string; place: string }[]> {
      return db
        .selectFrom(table)
        .select(['installId', 'kind', 'place'])
        .distinct()
        .where('month', '>=', opts.fromMonth)
        .where('month', '<=', opts.toMonth)
        .where('thing', '<>', '')
        .orderBy('installId')
        .orderBy('kind')
        .orderBy('place')
        .execute();
    },

    /** "Delete this door's history": every month row of the door. Answers how many went. */
    async deleteDoor(door: string): Promise<number> {
      if (door === '') return 0;
      return affected((await db.deleteFrom(table).where('door', '=', door).executeTakeFirst()).numDeletedRows);
    },

    /** The orphan sweep: every month row of an install not among those named (removed since). Answers how many went. */
    async deleteInstallsBut(alive: readonly string[]): Promise<number> {
      const held = (await db.selectFrom(table).select('installId').distinct().execute()).map((row) => row.installId);
      const gone = held.filter((id) => !alive.includes(id));
      let n = 0;
      for (const installId of gone) n += affected((await db.deleteFrom(table).where('installId', '=', installId).executeTakeFirst()).numDeletedRows);
      return n;
    },
  };
}

export type ViewMonthsRepo = ReturnType<typeof viewMonthsRepo>;
