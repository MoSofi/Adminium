// SPDX-License-Identifier: AGPL-3.0-only
/**
 * viewFacetsRepo — adminium_view_facets (0165): what strangers' counted views
 * were, per door and day, by one dimension at a time: where they
 * came from (`source`) and what their link's campaign said (`utm_source`,
 * `utm_medium`, `utm_campaign`).
 *
 * Written only by the server's counter, once a minute: {@link ViewFacetsRepo.add}
 * ADDS, in chunks of {@link FACET_CHUNK} rows, each one statement with the
 * dialect's own upsert (`ON CONFLICT … DO UPDATE` on Postgres and SQLite,
 * `ON DUPLICATE KEY UPDATE` on MySQL), so two processes flushing into one day
 * sum. A dimension of free text keeps at most its cap of values per install,
 * kind, door and day ({@link FACET_VALUES_MAX}); a new value past it is added
 * to `(other)`. The cap is asked of the table before each write, so two
 * processes writing the same new day at once may each pass it by a few.
 *
 * Read by the analytics read, summed over the installs and kinds it may show;
 * swept daily, one dimension's months at a time.
 */
import { sql } from 'kysely';

import type { MetaDb } from '../connect.js';
import { VIEW_DAY_WIDTH, VIEW_INSTALL_WIDTH, VIEW_KIND_WIDTH } from '../migrations/0096_view_days.js';
import { FACET_DIM_WIDTH, FACET_DOOR_WIDTH, FACET_VALUE_WIDTH } from '../migrations/0165_view_facets.js';
import { affected } from './util.js';

export { FACET_DIM_WIDTH, FACET_DOOR_WIDTH, FACET_VALUE_WIDTH };

/**
 * The dimensions, by the measure that writes them: where visitors came from and their campaign, the country
 *, the device type, browser and system, the language, the full referring address, and what a
 * page's script measured: its screen's width, the time on the page and how far it was scrolled, each a bucket.
 */
export const FACET_DIMS = ['source', 'utm_source', 'utm_medium', 'utm_campaign', 'country', 'device', 'browser', 'os', 'language', 'referrer', 'width', 'time', 'scroll', 'click', 'outlink'] as const;
export type FacetDim = (typeof FACET_DIMS)[number];
// `click` and `outlink` are what was clicked: the name a page's own document gives a button or link it counts, and
// the host an outside link leads to. Never what the browser sent: only what the document says.

/** The measures of `analytics.tracking` that write a dimension. */
export type FacetMeasure = 'source' | 'campaign' | 'country' | 'device' | 'language' | 'referrer' | 'measure' | 'clicks';

/** Which measure of `analytics.tracking` writes and keeps each dimension. */
export const FACET_MEASURE: Readonly<Record<FacetDim, FacetMeasure>> = {
  source: 'source',
  utm_source: 'campaign',
  utm_medium: 'campaign',
  utm_campaign: 'campaign',
  country: 'country',
  device: 'device',
  browser: 'device',
  os: 'device',
  language: 'language',
  referrer: 'referrer',
  width: 'measure',
  time: 'measure',
  scroll: 'measure',
  click: 'clicks',
  outlink: 'clicks',
};

/**
 * The most values one install, kind, door, day and dimension keeps; the rest are `(other)`. Free text (a host, a
 * campaign's words, a referring address) has a cap that matters; a closed list's cap is above its length.
 */
export const FACET_VALUES_MAX: Readonly<Record<FacetDim, number>> = {
  source: 500,
  utm_source: 200,
  utm_medium: 200,
  utm_campaign: 200,
  country: 300,
  device: 10,
  browser: 10,
  os: 10,
  language: 200,
  referrer: 500,
  width: 10,
  time: 10,
  scroll: 10,
  click: 200,
  outlink: 200,
};

/** What a value past its cap is added to. */
export const FACET_OTHER = '(other)';

/** Rows per statement. */
export const FACET_CHUNK = 200;

/** One (install, kind, door, day, dimension, value) and the views to add to it. */
export interface ViewFacetCount {
  installId: string;
  kind: string;
  door: string;
  day: string;
  dim: FacetDim;
  value: string;
  views: number;
}

/** One value's views over a range, summed. */
export interface ViewFacetTop {
  dim: FacetDim;
  value: string;
  views: number;
}

/** An install and a kind the analytics read may show. */
export interface ViewFacetOf {
  installId: string;
  kind: string;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DIMS: ReadonlySet<string> = new Set(FACET_DIMS);

/** Refuses what the table cannot hold. */
export function checkViewFacet(count: ViewFacetCount): void {
  if (count.installId.length === 0 || count.installId.length > VIEW_INSTALL_WIDTH) throw new Error('A view facet\'s install id is empty or longer than its column.');
  if (count.kind.length === 0 || count.kind.length > VIEW_KIND_WIDTH) throw new Error('A view facet\'s kind is empty or longer than its column.');
  if (count.door.length === 0 || count.door.length > FACET_DOOR_WIDTH) throw new Error('A view facet\'s door is empty or longer than its column.');
  if (count.day.length !== VIEW_DAY_WIDTH || !DAY_RE.test(count.day)) throw new Error('A view facet\'s day is written YYYY-MM-DD.');
  if (!DIMS.has(count.dim) || count.dim.length > FACET_DIM_WIDTH) throw new Error('A view facet\'s dimension is not one of the table\'s.');
  if (count.value.length === 0 || count.value.length > FACET_VALUE_WIDTH) throw new Error('A view facet\'s value is empty or longer than its column.');
  if (!Number.isSafeInteger(count.views) || count.views < 1) throw new Error('A view facet adds a whole number of 1 or more; a zero is never written.');
}

const groupOf = (one: Pick<ViewFacetCount, 'installId' | 'kind' | 'door' | 'day' | 'dim'>): string => JSON.stringify([one.installId, one.kind, one.door, one.day, one.dim]);
const keyOf = (one: Omit<ViewFacetCount, 'views'>): string => JSON.stringify([one.installId, one.kind, one.door, one.day, one.dim, one.value]);

export function viewFacetsRepo(meta: MetaDb) {
  const { db } = meta;
  const table = 'adminium_view_facets' as const;

  /** Sums rows of one key, so no statement names a key twice (Postgres refuses to touch a row twice in one). */
  const summed = (counts: readonly ViewFacetCount[]): ViewFacetCount[] => {
    const out = new Map<string, ViewFacetCount>();
    for (const one of counts) {
      const held = out.get(keyOf(one));
      if (held !== undefined) held.views += one.views;
      else out.set(keyOf(one), { ...one });
    }
    return [...out.values()];
  };

  /** One group's new values past its cap, folded into `(other)`: the most seen keep their own rows. */
  const capped = async (group: ViewFacetCount[]): Promise<ViewFacetCount[]> => {
    const first = group[0]!;
    const most = FACET_VALUES_MAX[first.dim];
    const scope = db
      .selectFrom(table)
      .where('installId', '=', first.installId)
      .where('kind', '=', first.kind)
      .where('door', '=', first.door)
      .where('day', '=', first.day)
      .where('dim', '=', first.dim);
    const asked = group.map((one) => one.value).filter((value) => value !== FACET_OTHER);
    const known = new Set(asked.length === 0 ? [] : (await scope.select('value').where('value', 'in', asked).execute()).map((row) => row.value));
    const fresh = group.filter((one) => one.value !== FACET_OTHER && !known.has(one.value));
    if (fresh.length === 0) return group;
    const kept = Number((await scope.select((eb) => eb.fn.countAll<number | string>().as('n')).where('value', '<>', FACET_OTHER).executeTakeFirstOrThrow()).n);
    const room = Math.max(0, most - kept);
    if (fresh.length <= room) return group;
    const ranked = [...fresh].sort((a, b) => b.views - a.views || (a.value < b.value ? -1 : 1));
    const folded = new Set(ranked.slice(room));
    const out = group.filter((one) => !folded.has(one));
    const other = [...folded].reduce((sum, one) => sum + one.views, 0);
    const held = out.find((one) => one.value === FACET_OTHER);
    if (held !== undefined) held.views += other;
    else out.push({ ...first, value: FACET_OTHER, views: other });
    return out;
  };

  return {
    /** ADD these views (see the header). Answers how many rows were written to. */
    async add(counts: readonly ViewFacetCount[]): Promise<number> {
      for (const one of counts) checkViewFacet(one);
      const groups = new Map<string, ViewFacetCount[]>();
      for (const one of summed(counts)) {
        const list = groups.get(groupOf(one));
        if (list === undefined) groups.set(groupOf(one), [one]);
        else list.push(one);
      }
      const rows: ViewFacetCount[] = [];
      for (const group of groups.values()) rows.push(...(await capped(group)));
      for (let at = 0; at < rows.length; at += FACET_CHUNK) {
        const values = rows.slice(at, at + FACET_CHUNK);
        const insert = db.insertInto(table).values(values);
        if (meta.dialect === 'mysql') await insert.onDuplicateKeyUpdate({ views: sql`views + values(views)` }).execute();
        else await insert.onConflict((conflict) => conflict.columns(['installId', 'kind', 'door', 'day', 'dim', 'value']).doUpdateSet((eb) => ({ views: eb('adminium_view_facets.views', '+', eb.ref('excluded.views')) }))).execute();
      }
      return rows.length;
    },

    /** The views each dimension was measured for, from `from` to `to`, over the installs and kinds named (none named: none read). */
    async totals(opts: { from: string; to: string; of: readonly ViewFacetOf[] }): Promise<{ dim: FacetDim; views: number }[]> {
      if (opts.of.length === 0) return [];
      const rows = await db
        .selectFrom(table)
        .select((eb) => ['dim', eb.fn.sum<number | string>('views').as('views')])
        .where('day', '>=', opts.from)
        .where('day', '<=', opts.to)
        .where((eb) => eb.or(opts.of.map((one) => eb.and([eb('installId', '=', one.installId), eb('kind', '=', one.kind)]))))
        .groupBy('dim')
        .orderBy('dim')
        .execute();
      return rows.map((row) => ({ dim: row.dim as FacetDim, views: Number(row.views) }));
    },

    /**
     * One dimension's most seen values from `from` to `to`, most first (a tie by value), over the installs and kinds
     * named; a value seen fewer than `least` times is not named.
     */
    async tops(opts: { from: string; to: string; dim: FacetDim; of: readonly ViewFacetOf[]; limit: number; least?: number | undefined }): Promise<ViewFacetTop[]> {
      if (opts.of.length === 0 || opts.limit < 1) return [];
      const sum = sql<number | string>`sum(views)`;
      const rows = await db
        .selectFrom(table)
        .select((eb) => ['value', eb.fn.sum<number | string>('views').as('views')])
        .where('day', '>=', opts.from)
        .where('day', '<=', opts.to)
        .where('dim', '=', opts.dim)
        .where((eb) => eb.or(opts.of.map((one) => eb.and([eb('installId', '=', one.installId), eb('kind', '=', one.kind)]))))
        .groupBy('value')
        .having(sum, '>=', opts.least ?? 1)
        .orderBy(sum, 'desc')
        .orderBy('value')
        .limit(opts.limit)
        .execute();
      return rows.map((row) => ({ dim: opts.dim, value: row.value, views: Number(row.views) }));
    },

    /**
     * Some values of one dimension of one install and kind, day by day from `from` to `to` (each door of the kind
     * summed): a value's days with views, in day and value order. A landing pages add-on's funnel reads its clicks so.
     */
    async days(opts: { installId: string; kind: string; dim: FacetDim; values: readonly string[]; from: string; to: string }): Promise<{ day: string; value: string; views: number }[]> {
      if (opts.values.length === 0) return [];
      const rows = await db
        .selectFrom(table)
        .select((eb) => ['day', 'value', eb.fn.sum<number | string>('views').as('views')])
        .where('installId', '=', opts.installId)
        .where('kind', '=', opts.kind)
        .where('dim', '=', opts.dim)
        .where('value', 'in', [...opts.values])
        .where('day', '>=', opts.from)
        .where('day', '<=', opts.to)
        .groupBy(['day', 'value'])
        .orderBy('day')
        .orderBy('value')
        .execute();
      // A sum comes back as text on Postgres and MySQL.
      return rows.map((row) => ({ day: row.day, value: row.value, views: Number(row.views) }));
    },

    /** The daily sweep: these dimensions' days before `day` (`YYYY-MM-DD`). Answers how many rows went. */
    async purgeBefore(dims: readonly FacetDim[], day: string): Promise<number> {
      if (!DAY_RE.test(day)) throw new Error('A view facet\'s day is written YYYY-MM-DD.');
      if (dims.length === 0) return 0;
      const res = await db.deleteFrom(table).where('dim', 'in', [...dims]).where('day', '<', day).executeTakeFirst();
      return affected(res.numDeletedRows);
    },
  };
}

export type ViewFacetsRepo = ReturnType<typeof viewFacetsRepo>;
