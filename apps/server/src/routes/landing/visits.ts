// SPDX-License-Identifier: AGPL-3.0-only
/**
 * VISITS AS A FUNNEL'S STEPS, for a landing pages add-on's staff: the one
 * reader through which such an add-on sees what the engine counts beyond its
 * own pages and the forms on them (`@adminium/add-on-contracts/landing`,
 * `visits.ts`, holds the contract).
 *
 *   GET /landing/:addOn/visits/steps     what may be a step, as far as this person may see it
 *   GET /landing/:addOn/visits           ?kind=site-page|row-view|click
 *                                        [&installId=<an app's install>]   (a click on the add-on's own
 *                                                                           pages names none)
 *                                        [&things=<id>,<id>…]              (at most 50; a row-view may name
 *                                                                           none: every row of its table;
 *                                                                           click names, which may hold a
 *                                                                           comma, one a line)
 *                                        [&place=<table id>]               (a row-view's table)
 *                                        &from=YYYY-MM-DD&to=YYYY-MM-DD    (at most 400 days)
 *
 * What is read is what the view ledger keeps, per day and summed over every
 * visitor: a site's page views (`site-page`), looks at a counted entry's rows
 * (`row-view`), clicks on a marked button or link (`click`: the `click`
 * breakdown, under the name the page gives it). Never a visitor, a visit or a
 * customer's own history. Each answer says whether its measure counts now at
 * the place the things are counted at (what Tracking decides before any
 * visitor), so a funnel can say a step is not counted.
 *
 * ─── Who may ───────────────────────────────────────────────────────────────
 *  - the add-on: only one whose manifest asks for {@link VISIT_STEPS_FLOOR} or
 *    later; any other is answered 404, as an engine without these reads would;
 *  - every read: who may read the add-on's funnels (its install named as every
 *    landing route names it, `landing/install-of.ts`);
 *  - an app's site pages and clicks: also the Analytics grant, as the Visitors
 *    tab asks;
 *  - an app's counted rows: also the read of their table, whole and never
 *    logged, as the Visitors tab asks (`readsCountedTable`): a row's key is a
 *    value of the row;
 *  - the add-on's own pages' clicks: also the read of its pages table, whole,
 *    as `/api/v1/views` asks for a page's views.
 * A step this person may not see is left out of the steps read, and refused
 * (403) by the counts read.
 */
import { VISIT_DAYS_MAX, VISIT_ROWS_OFFERED, VISIT_STEPS_FLOOR, VISIT_STEP_KINDS, VISIT_THINGS_MAX, type VisitStepCounts, type VisitSteps } from '@adminium/add-on-contracts/landing';
import { compareSemver, type AddOnManifest } from '@adminium/manifest';
import { manifestsRepo, settingsRepo, viewDaysRepo, viewFacetsRepo, type DoorKey, type MetaDb, type SignalId } from '@adminium/meta';
import { clicksOf, pageHead, wordText, type SiteDocument } from '@adminium/site';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import type { AddOnInstalls } from '../../apps/table-ref.js';
import { requestReadsWhole } from '../../crud/row-reach-request.js';
import { ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import type { LandingCatalog } from '../../landing/catalog.js';
import { isSitePage } from '../../landing/format.js';
import { landingInstallOf } from '../../landing/install-of.js';
import { landingAddOnOn, type LandingAddOn } from '../../landing/installed.js';
import { privacyNoticeReady } from '../../privacy/business.js';
import { appDoor, siteDoor } from '../../views/counter.js';
import { trackingSnapshot, type TrackingSnapshot } from '../../views/signals.js';
import { nameThings, type ThingNameDeps } from '../../views/thing-names.js';
import { ANALYTICS_VIEW_PERMISSION, readsCountedTable, type TableKindCheck } from '../analytics/visitors.js';

export interface LandingVisitsDeps {
  meta: MetaDb;
  installs: () => Promise<AddOnInstalls>;
  /** The add-on's live pages, as strangers are served them: the names their buttons and links are counted under. */
  catalog: Pick<LandingCatalog, 'forStaff' | 'livePagesOf' | 'liveOf'>;
  /** The apps with a site on their customer side, by key. */
  siteApps: () => readonly string[];
  /** How each kind of thing is named (an app's published site among them); absent, nothing is. */
  names?: Omit<ThingNameDeps, 'meta'> | undefined;
  /** Absent: the server's own (`readsCountedTable`). */
  tableKindCheck?: TableKindCheck | undefined;
  now?: () => number;
}

/** The most live pages of the add-on read for their counted buttons and links. */
const OWN_PAGES_MAX = 200;
/** How far back the steps read looks for counted rows, and for the most seen of them. */
const ENTRIES_DAYS = VISIT_DAYS_MAX - 1;
const ROWS_DAYS = 90;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const tags = ['landing'];
const params = z.object({ addOn: z.string().min(1).max(80) });
const stepsQuery = z.object({ connectionId: z.string().max(64).optional() });
const countsQuery = z.object({
  connectionId: z.string().max(64).optional(),
  kind: z.enum(VISIT_STEP_KINDS),
  installId: z.string().min(1).max(64).optional(),
  things: z.string().max(VISIT_THINGS_MAX * 65).optional(),
  place: z.string().min(1).max(64).optional(),
  from: z.string().regex(DAY),
  to: z.string().regex(DAY),
});

export const landingVisitStepsReply = z.object({
  data: z.object({
    sites: z.array(
      z.object({
        installId: z.string(),
        app: z.string(),
        name: z.string(),
        counting: z.object({ pages: z.boolean(), clicks: z.boolean() }),
        pages: z.array(z.object({ id: z.string(), title: z.string() })),
        clicks: z.array(z.string()),
      }),
    ),
    entries: z.array(
      z.object({
        installId: z.string(),
        app: z.string(),
        place: z.string(),
        label: z.string(),
        counting: z.boolean(),
        rows: z.array(z.object({ key: z.string(), name: z.string().nullable() })),
      }),
    ),
    own: z.object({ counting: z.boolean(), clicks: z.array(z.string()) }),
  }),
}) satisfies z.ZodType<{ data: VisitSteps }>;

export const landingVisitCountsReply = z.object({
  data: z.object({
    counting: z.boolean(),
    since: z.number().nullable(),
    things: z.array(z.object({ thing: z.string(), days: z.array(z.object({ day: z.string(), views: z.number() })) })),
  }),
}) satisfies z.ZodType<{ data: VisitStepCounts }>;

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading visit counts never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading visit counts never reads a credential');
  },
};

/** Whether an add-on's manifest asks for an engine that answers these reads. */
export function readsVisitSteps(manifest: Pick<AddOnManifest, 'compatibility'>): boolean {
  const floor = manifest.compatibility?.minAdminiumVersion;
  if (typeof floor !== 'string') return false;
  try {
    return compareSemver(floor, VISIT_STEPS_FLOOR) >= 0;
  } catch {
    return false;
  }
}

function dayNumber(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function dayOf(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

/** Each counted name of a site document, in the order its pages hold them. */
const clickNames = (document: SiteDocument): string[] => [...clicksOf(document).keys()];

export function landingVisitsRoutes(deps: LandingVisitsDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const manifests = manifestsRepo(meta, NO_SECRETS);

  /** The add-on the request names, with its funnels and pages tables, answering these reads; 404 for anything else. */
  async function landingOf(request: FastifyRequest, key: string): Promise<LandingAddOn & { installId: string; pages: string; funnels: string }> {
    const found = await landingInstallOf(meta, request, key);
    const connectionId = found?.row.connectionId ?? null;
    const landing = found === null || connectionId === null ? null : landingAddOnOn(await deps.installs(), connectionId, key);
    if (found === null || landing === null || landing.pages === null || landing.funnels === null) throw new NotFoundError('This add-on has no landing pages here.', { addOn: key });
    if (!readsVisitSteps(landing.manifest)) throw new NotFoundError('This add-on reads no visits here: it asks for an older Adminium.', { addOn: key, reason: 'floor' });
    if (!(await request.can(`table:${landing.connectionId}:${landing.funnels}:read`))) {
      throw new ForbiddenError('Only someone who may read these funnels reads this.', 'TABLE_FORBIDDEN', { reason: 'landing-funnels-read' });
    }
    return { ...landing, installId: found.row.id, pages: landing.pages, funnels: landing.funnels };
  }

  /** Whether this person may read every page of the add-on: its pages' clicks are counted under the add-on's install. */
  const readsOwnPages = async (request: FastifyRequest, landing: { connectionId: string; pages: string }): Promise<boolean> =>
    (await request.can(`table:${landing.connectionId}:${landing.pages}:read`)) && (await requestReadsWhole(meta, request, landing.connectionId, landing.pages));

  /** What Tracking decides before any visitor, now. */
  async function snapshotNow(): Promise<TrackingSnapshot> {
    const [tracking, noticeReady] = await Promise.all([settingsRepo(meta).get('analytics.tracking'), privacyNoticeReady(meta)]);
    return trackingSnapshot(tracking, { noticeReady });
  }

  /** An app's one install by its key, as the counting door finds it; null when it has none or several. */
  async function appInstallOf(appKey: string): Promise<{ installId: string; connectionId: string | null } | null> {
    const found = (await manifests.listByKey(appKey)).filter((one) => one.row.kind === 'app');
    return found.length === 1 ? { installId: found[0]!.row.id, connectionId: found[0]!.row.connectionId } : null;
  }

  /** The app an install is of; null when it is no app's. */
  async function appOf(installId: string): Promise<string | null> {
    const found = await manifests.findById(installId).catch(() => null);
    return found === null || found.row.kind !== 'app' ? null : found.row.manifestKey;
  }

  async function ownClicks(landing: LandingAddOn & { installId: string }): Promise<string[]> {
    const staff = await deps.catalog.forStaff(landing.key, landing.installId);
    if (staff === null) return [];
    const names = new Set<string>();
    for (const one of (await deps.catalog.livePagesOf(staff)).slice(0, OWN_PAGES_MAX)) {
      const live = await deps.catalog.liveOf(staff, one.slug).catch(() => null);
      if (live !== null && isSitePage(live.page)) for (const name of clickNames(live.page)) names.add(name);
    }
    return [...names];
  }

  return async (app) => {
    const tableKindCheck = deps.tableKindCheck ?? readsCountedTable(meta, app);

    app.get(
      '/landing/:addOn/visits/steps',
      {
        preHandler: [app.requireAuth],
        config: { audit: auditExempt('read-only: what visits a funnel may take as steps') },
        schema: {
          tags,
          summary: 'What visits a funnel may take as steps',
          description:
            'Each app\'s site with its pages and the names its counted buttons and links are counted under, each app\'s counted entries (product views) with their most seen rows, and the names the add-on\'s own live pages count clicks under; each with whether it is counted now. Only what this person may see: a site\'s pages and clicks with the Analytics grant, an entry\'s rows with that grant and the read of their table, the add-on\'s own clicks with the read of its pages. For someone who may read the add-on\'s funnels, of an add-on that asks for Adminium 0.3.98 or later.',
          params,
          querystring: stepsQuery,
          response: { 200: landingVisitStepsReply },
        },
      },
      async (request) => {
        const landing = await landingOf(request, request.params.addOn);
        const snap = await snapshotNow();
        const own = (await readsOwnPages(request, landing)) ? await ownClicks(landing) : [];
        const sites: VisitSteps['sites'] = [];
        const entries: VisitSteps['entries'] = [];
        if (await request.can(ANALYTICS_VIEW_PERMISSION)) {
          for (const appKey of [...new Set(deps.siteApps())].sort()) {
            const install = await appInstallOf(appKey);
            const document = install === null || deps.names?.siteOf === undefined ? null : await deps.names.siteOf(appKey).catch(() => null);
            if (install === null || document === null) continue;
            const door = siteDoor(appKey);
            sites.push({
              installId: install.installId,
              app: appKey,
              name: wordText(document, document.name, document.defaultLanguage),
              counting: { pages: snap.offered('views', door), clicks: snap.offered('clicks', door) },
              pages: document.pages.map((page) => ({ id: page.id, title: pageHead(document, page, document.defaultLanguage).title })),
              clicks: clickNames(document),
            });
          }
          // A counted entry is offered once a look at one of its rows was counted: its table is the count's place.
          const days = viewDaysRepo(meta);
          const to = dayOf(now());
          const from = dayOf(now() - ENTRIES_DAYS * DAY_MS);
          for (const one of await days.kindsIn({ from, to })) {
            if (one.kind !== 'row-view') continue;
            const appKey = await appOf(one.installId);
            if (appKey === null) continue;
            for (const place of await days.placesIn({ from, to, installId: one.installId, kind: 'row-view' })) {
              if ((await tableKindCheck(request, { installId: one.installId, kind: 'row-view', place })) !== null) continue;
              const top = await days.tops({ from: dayOf(now() - ROWS_DAYS * DAY_MS), to, kind: 'row-view', of: [{ installId: one.installId, kind: 'row-view', place }], limit: VISIT_ROWS_OFFERED, byPlace: true });
              const named = await nameThings({ meta, ...deps.names }, request, [{ kind: 'row-view', installId: one.installId, thing: '', place }, ...top.map((row) => ({ kind: 'row-view' as const, installId: one.installId, thing: row.thing, place }))]);
              const label = named.installs.find((install) => install.installId === one.installId)?.counted.find((entry) => entry.place === place)?.label ?? place;
              entries.push({
                installId: one.installId,
                app: appKey,
                place,
                label,
                counting: snap.offered('views', appDoor(appKey)),
                rows: top.map((row) => ({ key: row.thing, name: named.things.find((thing) => thing.thing === row.thing && thing.place === place)?.name ?? null })),
              });
            }
          }
        }
        return { data: { sites, entries, own: { counting: snap.offered('clicks', 'pages'), clicks: own } } };
      },
    );

    app.get(
      '/landing/:addOn/visits',
      {
        preHandler: [app.requireAuth],
        config: { audit: auditExempt('read-only: visit counts per day, summed over every visitor') },
        schema: {
          tags,
          summary: 'Visit counts a funnel step reads',
          description:
            'One kind\'s counts per day, each thing\'s days that had views, summed over every visitor: a site\'s pages (`site-page`, by page id, under the app\'s install), looks at a counted entry\'s rows (`row-view`, by row key at its table; no key reads every row of the table together), or clicks on a marked button or link (`click`, by the name the page gives it, one a line, on an app\'s site or, with no install named, on the add-on\'s own pages). Says whether the measure is counted now. For someone who may read the add-on\'s funnels and what the things are (as the steps read says), of an add-on that asks for Adminium 0.3.98 or later.',
          params,
          querystring: countsQuery,
          response: { 200: landingVisitCountsReply },
        },
      },
      async (request) => {
        const { kind, from, to, place } = request.query;
        // A click's name is one line and may hold a comma: click names come one a line.
        const things = [...new Set((request.query.things ?? '').split(kind === 'click' ? '\n' : ',').map((one) => one.trim()).filter((one) => one !== ''))];
        if (things.length > VISIT_THINGS_MAX || things.some((one) => one.length > 64)) throw new ValidationFailedError(`Name at most ${String(VISIT_THINGS_MAX)} things, each at most 64 characters.`, { field: 'things' });
        if (things.length === 0 && kind !== 'row-view') throw new ValidationFailedError('Name the things the counts are of.', { field: 'things' });
        const span = (dayNumber(to) - dayNumber(from)) / DAY_MS;
        if (!Number.isFinite(span) || span < 0 || span >= VISIT_DAYS_MAX) throw new ValidationFailedError(`Ask for a range of 1 to ${String(VISIT_DAYS_MAX)} days, from before to.`, { field: 'from' });
        if (kind === 'row-view' && place === undefined) throw new ValidationFailedError('Name the table the rows are of.', { field: 'place' });

        const landing = await landingOf(request, request.params.addOn);
        const notHere = () => new NotFoundError('There are no such counts here.', { installId: request.query.installId ?? null });
        const refused = () => new ForbiddenError('You may not read what these counts are of.', 'FORBIDDEN', { kind });

        // Where the things are counted: the add-on's own pages (a click, no install named), else one app's install.
        let installId: string;
        let countedKind: string;
        let door: DoorKey;
        if (kind === 'click' && request.query.installId === undefined) {
          if (!(await readsOwnPages(request, landing))) throw refused();
          installId = landing.installId;
          countedKind = 'page';
          door = 'pages';
        } else {
          if (request.query.installId === undefined) throw new ValidationFailedError('Name the app\'s install the counts are under.', { field: 'installId' });
          const appKey = await appOf(request.query.installId);
          if (appKey === null) throw notHere();
          if (!(await request.can(ANALYTICS_VIEW_PERMISSION))) throw refused();
          installId = request.query.installId;
          if (kind === 'row-view') {
            if ((await tableKindCheck(request, { installId, kind: 'row-view', place: place! })) !== null) throw refused();
            countedKind = 'row-view';
            door = appDoor(appKey);
          } else {
            countedKind = 'site-page';
            door = siteDoor(appKey);
          }
        }

        const measure: SignalId = kind === 'click' ? 'clicks' : 'views';
        const snap = await snapshotNow();
        const counting = snap.offered(measure, door);
        const since = snap.tracking.signals[measure].since;

        let read: { thing: string; day: string; views: number }[];
        if (kind === 'click') {
          read = (await viewFacetsRepo(meta).days({ installId, kind: countedKind, dim: 'click', values: things, from, to })).map((row) => ({ thing: row.value, day: row.day, views: row.views }));
        } else if (things.length === 0) {
          read = (await viewDaysRepo(meta).series({ from, to, of: [{ installId, kind: countedKind, place: place! }] })).map((row) => ({ thing: '', day: row.day, views: row.views }));
        } else {
          read = await viewDaysRepo(meta).read({ installId, kind: countedKind, things, from, to, ...(place === undefined ? {} : { place }) });
        }
        const asked = things.length === 0 ? [''] : things;
        return {
          data: {
            counting,
            since,
            things: asked.map((thing) => {
              // A day of one thing at several places (none here but a form's) is one day.
              const byDay = new Map<string, number>();
              for (const row of read) if (row.thing === thing) byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.views);
              return { thing, days: [...byDay].map(([day, views]) => ({ day, views })) };
            }),
          },
        };
      },
    );
  };
}
