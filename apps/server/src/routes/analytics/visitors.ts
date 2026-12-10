// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `GET /api/v1/analytics/visitors` — what strangers saw, for the Analytics
 * place's Visitors tab (plan 89 V0): every install's counts at once.
 *
 *   ?from=YYYY-MM-DD&to=YYYY-MM-DD   (both included, at most 400 days, daily)
 *   [&installId=<adminium_manifests id>]  (one install only)
 *   [&kind=page|form-page|…]              (one kind only)
 *   [&top=1..50]                          (how many things each kind's top list holds; 10)
 *
 * Answers, over the installs and kinds the reader may see:
 *
 *  - `series`: each day's views per kind (a day with none has no point);
 *  - `totals`: each kind's views over the range;
 *  - `tops`: each kind's most seen things, most first;
 *  - `installs`: the installs named in `tops`, with their app's key (null
 *    for one removed since: its counts stay until their sweep);
 *  - `measures`: per measure, whether it is on anywhere and since when, so
 *    each section can say "counting since …" or "not counted";
 *  - `left`: the installs and kinds left out for this reader, and why;
 *  - `breakdowns`: where visitors came from (V3), per dimension (`source`,
 *    `utm_source`, `utm_medium`, `utm_campaign`): the views it was measured
 *    for and its most seen values, most first. A value seen fewer than
 *    {@link FACET_FEW} times over the range is never named (a campaign's
 *    words may name a person): it stays in the total alone. A kind whose
 *    things are rows gives its breakdowns only where none of its tables was
 *    left out for this reader.
 *  - `visitors`: about how many different visitors each day had (V4, N13),
 *    over the same installs and kinds as `breakdowns`: an estimate from a
 *    sketch (about 3 % off), and per day only (a day's salt hashes one person
 *    apart on two days, so no range figure is given).
 *  - `history`: the months the range touches, kept forever (V6), per month
 *    and kind: views and visitor-days, decided on for this reader as the
 *    days are. A period older than the days' keeping shows here alone.
 *
 * `/api/v1/views` (an add-on's own funnel read, one install's things by key)
 * is a different door and stays as it is (WD-6).
 *
 * ─── Who may ───────────────────────────────────────────────────────────────
 * Whoever holds `system:analytics:view`; staff only (a session or a staff
 * key). Counts of pages, forms and site pages are the grant's alone: they
 * are of the business's public things, never of a source row. A kind whose
 * things ARE rows of a source table (a counted public read, `row-view`)
 * also asks for that table's read, whole, as `/api/v1/views` does: a reader
 * held to some rows is not told the keys of the others ({@link kindRule}).
 */
import { FACET_DIMS, SIGNAL_IDS, manifestsRepo, settingsRepo, viewDaysRepo, viewFacetsRepo, viewMonthsRepo, viewVisitorsRepo, type MetaDb, type SignalId, type ViewInstallKind } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { ResolvedTable } from '../../crud/identifiers.js';
import { isRowLimited } from '../../crud/row-limit.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { ForbiddenError, ValidationFailedError } from '../../errors.js';
import { formsReach, type FormsReachFacts } from '../../forms/reach.js';
import { REACHABILITY_STATES } from '../../payments/reachability.js';
import { tagRoutes } from '../../security/route-audience.js';
import { VIEW_KINDS, type ViewKind } from '../../views/counter.js';
import { trackingSnapshot } from '../../views/signals.js';
import { nameThings, type ThingNameDeps } from '../../views/thing-names.js';

/**
 * The Analytics grant. Its catalog row, its role key (`analytics.view`) and
 * `PERMISSIONS.analyticsView` are G1's (plan 89); this route names it by its
 * spelling, which G1 fixes.
 */
export const ANALYTICS_VIEW_PERMISSION = 'system:analytics:view';

/** The longest range read a day at a time; the most things one kind's top list holds, and its default. */
export const ANALYTICS_DAYS_MAX = 400;
export const ANALYTICS_TOP_MAX = 50;
export const ANALYTICS_TOP_DEFAULT = 10;
/** A breakdown's value seen fewer times than this over the range is not named. */
export const FACET_FEW = 3;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** Why an install's kind (at one place) is left out of a reader's answer. */
export const LEFT_REASONS = ['no-read', 'row-limit', 'read-logged'] as const;
export type LeftReason = (typeof LEFT_REASONS)[number];

const visitorsQuery = z.object({
  from: z.string().regex(DAY),
  to: z.string().regex(DAY),
  installId: z.string().min(1).max(64).optional(),
  kind: z.enum(VIEW_KINDS).optional(),
  top: z.coerce.number().int().min(1).max(ANALYTICS_TOP_MAX).optional(),
});

export const analyticsVisitorsReply = z.object({
  data: z.object({
    /**
     * What each thing in `tops` is called (a page's title, a form's name, a counted row's own name as this reader reads
     * it), and each install's name, its site's name and the names its counted rows are shown under; null wherever no
     * name was found (`views/thing-names.ts`).
     */
    named: z.object({
      things: z.array(z.object({ kind: z.enum(VIEW_KINDS), installId: z.string(), thing: z.string(), place: z.string(), name: z.string().nullable() })),
      installs: z.array(z.object({ installId: z.string(), name: z.string().nullable(), site: z.string().nullable(), counted: z.array(z.object({ place: z.string(), label: z.string() })) })),
    }),
    /** Whether strangers can reach this server at all, as the forms door answers it (nothing is counted while they cannot); null where the server was not told how to check. */
    reach: z.enum(REACHABILITY_STATES).nullable(),
    from: z.string(),
    to: z.string(),
    /** When counting was last turned on from Off; null when it never was. */
    countingSince: z.number().nullable(),
    measures: z.array(z.object({ id: z.enum(SIGNAL_IDS), on: z.boolean(), since: z.number().nullable() })),
    totals: z.array(z.object({ kind: z.enum(VIEW_KINDS), views: z.number() })),
    series: z.array(z.object({ day: z.string(), kind: z.enum(VIEW_KINDS), views: z.number() })),
    /** `place` is the row's table for a look at a row (`row-view`), `''` for every other kind (a form's places are summed). */
    tops: z.array(z.object({ kind: z.enum(VIEW_KINDS), installId: z.string(), thing: z.string(), place: z.string(), views: z.number() })),
    installs: z.array(z.object({ installId: z.string(), key: z.string().nullable(), kind: z.enum(['app', 'add-on']).nullable() })),
    left: z.array(z.object({ installId: z.string(), kind: z.enum(VIEW_KINDS), place: z.string(), reason: z.enum(LEFT_REASONS) })),
    breakdowns: z.array(z.object({ dim: z.enum(FACET_DIMS), views: z.number(), values: z.array(z.object({ value: z.string(), views: z.number() })) })),
    /** About how many different visitors each day had (V4: an estimate, about 3 % off; none for a range: N13). */
    visitors: z.array(z.object({ day: z.string(), about: z.number() })),
    /**
     * The months the range touches, kept forever (V6): per month and kind, the views and the visitor-days (each day's
     * "about", summed: never people). A month shows once its days are rolled, three days after each day.
     */
    history: z.array(z.object({ month: z.string(), kind: z.enum(VIEW_KINDS), views: z.number(), visitorDays: z.number() })),
  }),
});
export type AnalyticsVisitorsReply = z.infer<typeof analyticsVisitorsReply>;

/**
 * What a kind asks of its reader beyond the grant: nothing (`grant`), or the
 * read of the source table its things are rows of, whole (`table`). A kind
 * this list does not know is never answered.
 */
export function kindRule(kind: ViewKind): 'grant' | 'table' {
  switch (kind) {
    case 'page':
    case 'form-page':
    case 'form-opened':
    case 'form-sent':
    case 'site-page':
    case 'app-screen':
      return 'grant';
    case 'row-view':
      return 'table';
  }
}

/**
 * Whether a reader may see one install's counts of a `table` kind at one
 * place (the counted rows' table id), or why not; absent, every such kind is
 * left out. The server's own is {@link readsCountedTable}.
 */
export type TableKindCheck = (request: FastifyRequest, one: { installId: string; kind: ViewKind; place: string }) => Promise<LeftReason | null>;

export interface AnalyticsVisitorsDeps {
  meta: MetaDb;
  /** Absent: the server's own ({@link readsCountedTable}). */
  tableKindCheck?: TableKindCheck | undefined;
  /** How each kind of thing is named; absent, only an app's screens are (by their own name). */
  names?: Omit<ThingNameDeps, 'meta'> | undefined;
  /** The facts the forms door's reach answer reads; absent, `reach` is null. */
  reach?: FormsReachFacts | undefined;
}

const KINDS: ReadonlySet<string> = new Set(VIEW_KINDS);

function dayNumber(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

/** Each install, kind and place once (a grant kind is read whole, with no place). */
function dedupe<T extends { installId: string; kind: string; place?: string }>(list: readonly T[]): T[] {
  return [...new Map(list.map((one) => [JSON.stringify([one.installId, one.kind, one.place ?? null]), one])).values()];
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading visitor counts never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading visitor counts never reads a credential');
  },
};

export function analyticsVisitorsRoutes(deps: AnalyticsVisitorsDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const days = viewDaysRepo(meta);
  return async (app) => {
    const tableKindCheck = deps.tableKindCheck ?? readsCountedTable(meta, app);
    tagRoutes(app, 'staff');
    app.get(
      '/analytics/visitors',
      { preHandler: [app.requireAuth], schema: { querystring: visitorsQuery, response: { 200: analyticsVisitorsReply } } },
      async (request): Promise<AnalyticsVisitorsReply> => {
        if (!(await request.can(ANALYTICS_VIEW_PERMISSION))) {
          throw new ForbiddenError('You may not see who visited.', 'FORBIDDEN', { permission: ANALYTICS_VIEW_PERMISSION });
        }
        const { from, to } = request.query;
        const span = (dayNumber(to) - dayNumber(from)) / DAY_MS;
        if (!Number.isFinite(span) || span < 0 || span >= ANALYTICS_DAYS_MAX) {
          throw new ValidationFailedError(`Ask for a range of 1 to ${String(ANALYTICS_DAYS_MAX)} days, from before to.`, { field: 'from' });
        }
        const top = request.query.top ?? ANALYTICS_TOP_DEFAULT;

        const { allowed, left, whole: facetsOf } = await visibleCounts(meta, request, tableKindCheck, { from, to, installId: request.query.installId, kind: request.query.kind });

        const series = (await days.series({ from, to, of: allowed })).filter((point): point is typeof point & { kind: ViewKind } => KINDS.has(point.kind));
        const totals = new Map<ViewKind, number>();
        for (const point of series) totals.set(point.kind, (totals.get(point.kind) ?? 0) + point.views);
        const tops: AnalyticsVisitorsReply['data']['tops'] = [];
        for (const kind of VIEW_KINDS) {
          for (const row of await days.tops({ from, to, kind, of: allowed, limit: top, byPlace: kindRule(kind) === 'table' })) tops.push({ kind, installId: row.installId, thing: row.thing, place: row.place, views: row.views });
        }

        // Where visitors came from: over the installs and kinds read whole (a kind of rows with a table left out gives none).
        const facets = viewFacetsRepo(meta);
        const breakdowns: AnalyticsVisitorsReply['data']['breakdowns'] = [];
        for (const { dim, views } of (await facets.totals({ from, to, of: facetsOf })).sort((a, b) => FACET_DIMS.indexOf(a.dim) - FACET_DIMS.indexOf(b.dim))) {
          breakdowns.push({ dim, views, values: (await facets.tops({ from, to, dim, of: facetsOf, limit: top, least: FACET_FEW })).map((row) => ({ value: row.value, views: row.views })) });
        }

        // A day's different visitors: over the same installs and kinds, each day's doors united (an estimate: "about").
        const visitors = await viewVisitorsRepo(meta).days({ from, to, of: facetsOf });

        // The months kept forever: their own installs and kinds, each decided on for this reader as the days are.
        const months = viewMonthsRepo(meta);
        const monthRange = { fromMonth: from.slice(0, 7), toMonth: to.slice(0, 7) };
        const monthsOf: { installId: string; kind: ViewKind; place?: string }[] = [];
        for (const one of await months.kindsIn(monthRange)) {
          if (!KINDS.has(one.kind) || (request.query.installId !== undefined && one.installId !== request.query.installId) || (request.query.kind !== undefined && one.kind !== request.query.kind)) continue;
          const kind = one.kind as ViewKind;
          if (kindRule(kind) === 'grant') monthsOf.push({ installId: one.installId, kind });
          else if ((await tableKindCheck(request, { installId: one.installId, kind, place: one.place })) === null) monthsOf.push({ installId: one.installId, kind, place: one.place });
        }
        const history = new Map<string, AnalyticsVisitorsReply['data']['history'][number]>();
        for (const point of await months.series({ ...monthRange, of: dedupe(monthsOf) })) {
          if (!KINDS.has(point.kind)) continue;
          const id = `${point.month}|${point.kind}`;
          const held = history.get(id);
          if (held !== undefined) {
            held.views += point.views;
            held.visitorDays += point.visitorDays;
          } else history.set(id, { month: point.month, kind: point.kind as ViewKind, views: point.views, visitorDays: point.visitorDays });
        }

        const manifests = manifestsRepo(meta, NO_SECRETS);
        const installs: AnalyticsVisitorsReply['data']['installs'] = [];
        for (const installId of new Set(tops.map((one) => one.installId))) {
          const found = await manifests.findById(installId);
          const kind = found?.row.kind;
          installs.push({ installId, key: found?.row.manifestKey ?? null, kind: kind === 'app' || kind === 'add-on' ? kind : null });
        }

        const named = await nameThings({ meta, ...deps.names }, request, tops);
        const reach = deps.reach === undefined ? null : (await formsReach(meta, deps.reach, request)).state;

        const settings = settingsRepo(meta);
        const [tracking, countingSince] = await Promise.all([settings.get('analytics.tracking'), settings.get('privacy.countingSince')]);
        const held = trackingSnapshot(tracking);
        const measures = SIGNAL_IDS.map((id: SignalId) => ({ id, on: held.onAnywhere(id), since: tracking.signals[id].since }));

        return {
          data: {
            named,
            reach,
            from,
            to,
            countingSince,
            measures,
            totals: VIEW_KINDS.filter((kind) => totals.has(kind)).map((kind) => ({ kind, views: totals.get(kind)! })),
            series,
            tops,
            installs,
            left,
            breakdowns,
            visitors,
            history: [...history.values()],
          },
        };
      },
    );
  };
}

/**
 * The installs and kinds with counts from `from` to `to` that a reader may
 * see, each decided on (a kind of rows table by table, its places), the ones
 * left out and why, and those read `whole` (no place of the kind left out):
 * what the Visitors tab and a visitor figure on a board (`widget-data/visitor-figures.ts`) both read.
 */
export async function visibleCounts(
  meta: MetaDb,
  request: FastifyRequest,
  tableKindCheck: TableKindCheck,
  opts: { from: string; to: string; installId?: string | undefined; kind?: ViewKind | undefined },
): Promise<{ allowed: (ViewInstallKind & { kind: ViewKind })[]; left: AnalyticsVisitorsReply['data']['left']; whole: { installId: string; kind: ViewKind }[] }> {
  const days = viewDaysRepo(meta);
  const { from, to } = opts;
  const asked = (await days.kindsIn({ from, to })).filter(
    (one): one is ViewInstallKind & { kind: ViewKind } => KINDS.has(one.kind) && (opts.installId === undefined || one.installId === opts.installId) && (opts.kind === undefined || one.kind === opts.kind),
  );
  const allowed: (ViewInstallKind & { kind: ViewKind })[] = [];
  const left: AnalyticsVisitorsReply['data']['left'] = [];
  for (const one of asked) {
    if (kindRule(one.kind) === 'grant') {
      allowed.push(one);
      continue;
    }
    // A kind whose things are rows: decided table by table (its places).
    for (const place of await days.placesIn({ from, to, installId: one.installId, kind: one.kind })) {
      const reason = await tableKindCheck(request, { installId: one.installId, kind: one.kind, place });
      if (reason === null) allowed.push({ ...one, place });
      else left.push({ installId: one.installId, kind: one.kind, place, reason });
    }
  }
  const whole = new Map<string, { installId: string; kind: ViewKind }>();
  for (const one of allowed) whole.set(JSON.stringify([one.installId, one.kind]), { installId: one.installId, kind: one.kind });
  for (const one of left) whole.delete(JSON.stringify([one.installId, one.kind]));
  return { allowed, left, whole: [...whole.values()] };
}

/**
 * The server's {@link TableKindCheck}: a look at one row (`row-view`) is
 * shown to whoever may read the counted rows' table whole, as
 * `/api/v1/views` shows a form's counts. The install's database, the table
 * by its id (the count's place), the reader's table read, no row limit on
 * it, and never a table whose every open is logged: a row's key is a value
 * of the row.
 */
export function readsCountedTable(meta: MetaDb, app: Pick<FastifyInstance, 'rbac'>): TableKindCheck {
  return async (request, one) => {
    const found = await manifestsRepo(meta, NO_SECRETS).findById(one.installId);
    const connectionId = found?.row.connectionId ?? null;
    if (connectionId === null) return 'no-read';
    const view = await loadSnapshotView(meta, connectionId, { forOthers: true }).catch(() => null);
    let table: ResolvedTable | null = null;
    try {
      table = view === null ? null : view.table(one.place);
    } catch {
      table = null;
    }
    if (view === null || table === null) return 'no-read';
    if (table.table.readLog !== undefined && table.table.readLog !== null) return 'read-logged';
    if (!(await request.can(`table:${connectionId}:${table.id}:read`))) return 'no-read';
    const set = await app.rbac.resolve(request);
    if (set.superAdmin === true) return null;
    const context = await rowLimitContextOf(meta, set, connectionId, view.model);
    return context !== null && isRowLimited(context, table.id, 'read') ? 'row-limit' : null;
  };
}
