// SPDX-License-Identifier: MIT
/**
 * THE SITE DOOR (`/x/sites/api/<app>/…`): what a site's page reads, and
 * nothing it writes:
 *
 *   GET /x/sites/api/<app>/site                the published copy, as Publish wrote it, with the
 *                                              settings it reads and the install's currency
 *   GET /x/sites/api/<app>/site?preview=1      the working copy, to a signed-in person who may edit sites
 *   GET /x/sites/api/<app>/rows/<entry>        the rows a `site` entry reaches, a page at a time
 *       ?where= &q= &order= &limit= &offset= &cursor=   asked only within the entry's own lists
 *   GET /x/sites/api/<app>/groups/<entry>?by= &order=   the same, grouped by a column (`board`: by an enum's stages)
 *   POST /x/sites/api/<app>/seen                        a page shown again with no read (from the browser's back-forward cache)
 *   GET  /x/sites/api/<app>/forms/<element>             what a form's fields offer: each choice's values
 *   GET  /x/sites/api/<app>/forms/<element>/challenge   the human check, bound to the install and the form
 *   POST /x/sites/api/<app>/forms/<element>             a visitor's form: one new row through the app's `forms` entry
 *
 * The rows are read through the entry compiled as the public API compiles
 * it (`sites/scope.ts`) and with the public list's own reader (`runList`):
 * its mandatory filters on the install's clock, its columns and nothing
 * else, no personal column unmasked. A setting it names must be on.
 *
 * It answers only while all of these hold, and otherwise says "not
 * available", one body whatever the reason:
 * - this server has sites (`ADMINIUM_EXPERIMENTAL_SITES`) and the operator
 *   has not closed their doors (`ADMINIUM_SITES`);
 * - the app is an installed site app, and its site is published;
 * - its customer side is installed and on, and the surface this host serves
 *   is switched on, open to anyone and not Coming soon (but to its owner's
 *   preview), as the public API and the pages door ask;
 * - a host mapped to anything (another app, a staff side, the add-on pages)
 *   answers only for the install it is mapped to;
 * - the outside can reach this server (the forms door's own rule), or, under
 *   `adminium design`, this very computer asks: "Show it at this computer's
 *   address" opens the site to its maker before anyone else can come.
 *
 * A SITE'S FORM writes as the forms door writes an answer that becomes a
 * row: the human check bound to the install and the form's element, spent
 * once; the origin check (`csrf: 'origin'`); a filled trap answered as sent
 * with nothing written; only the columns the form's fields name, within the
 * entry's `writable` and values, then its defaults and `requires`; and the
 * one stranger's create (`createPublicRow`) with the entry's plain-text rule
 * and its limits, counted with every form of the app (`forms:<app>`). It is
 * opened by the site being published (no forms add-on holds it), only while
 * the privacy notice is set, and only through an entry fit for a site
 * (`sites/scope.ts` `siteFormUnfit`). A reply address is taken only as one
 * plain address (`siteFormAddress`), a phone number only as one number
 * (`siteFormPhone`), and nothing here mails or texts either. A site form
 * draws no agreement box, so nothing is written to the consent log.
 *
 * A SITE'S PAGE IS COUNTED (kind `site-page`, at the site's own
 * door `site:<app>`) at the live document's read, the one call a page load
 * makes: `?at=` names the address after the site's base, and only an address
 * one of the published pages answers (its own, the home page's root, a row's
 * page with the row's id after it) is counted, as that page's id. A HEAD, a
 * preview, a read that is not answered with the live document, an address no
 * page has: nothing. A page the browser shows again from its back-forward
 * cache makes no read; it sends `seen` with the page's id (a beacon, the
 * page's own origin only, its own bucket, at most 2 KiB), counted the same
 * way where the visitor said yes to the `measure` group or is known to be
 * outside the EU, the EEA, the UK and Switzerland (a request made only to
 * count, by the page's script, is asked as the script is), and an id the
 * published document has not is answered 204 with nothing written. The counter decides the rest (`views/counter.ts`): what
 * the setting counts at this site, bots, prefetches, a repeat within 30
 * minutes. What is counted is a read a browser made, not proof of a person.
 *
 * A stranger's door: a signed-in person's session or key is let go, and the
 * `/x/` headers are the last word on every answer. A preview keeps the
 * session for the working copy alone; the rows a preview shows are read as
 * every visitor reads them, never as the person previewing.
 */
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';

import { bookingForm, findNode, nodesOf, settingsNamed, type FormElement, type SiteDocument } from '@adminium/site';

import { SHOPPER_OFFSET_MOST, SHOPPER_SEARCH_MIN } from '@adminium/manifest';

import type { Dialect } from '@adminium/engine';
import { addOnSettingsRepo, formMarksRepo, publicProofsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { settingValuesWithDefaults } from '../../apps/settings-values.js';
import { auditExempt } from '../../audit/coverage.js';
import type { HostedSurface } from '../../cli/surfaces-root.js';
import type { FileStore } from '../../files/store.js';
import type { RecordWriteService, WriteTarget } from '../../crud/write-service.js';
import { privacyNoticeReady } from '../../privacy/business.js';
import { capKey } from '../../public-api/anonymous-caps.js';
import { createPublicRow } from '../../public-api/create-row.js';
import { checkProof, issueChallenge, PROOF_DIFFICULTY, proofKey } from '../../public-api/proof.js';
import { prepareValues } from '../../public-api/values.js';
import { collectFilterColumns, parseWhereParam, type RecordFilter } from '../../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { wallTimesAsInstants } from '../../crud/instants.js';
import { gives, leftOutChoices } from '../../crud/left-out.js';
import { runList, type ListParams } from '../../crud/list.js';
import { parseRecordId } from '../../crud/records.js';
import type { Row } from '../../crud/mask.js';
import { combinePredicates } from '../../public-api/claim.js';
import { ValidationFailedError } from '../../errors.js';
import { mandatoryAt } from '../../public-api/relative-filters.js';
import type { CompiledResource } from '../../public-api/scope.js';
import { shopperAsks } from '../../public-api/shopper.js';
import type { Switches } from '../../public-api/switches.js';
import type { SiteReadCache } from '../../sites/read-cache.js';
import { siteFormAddress, siteFormPhone, type SiteScopes } from '../../sites/scope.js';
import { strangerBusiness } from '../../forms/view.js';
import { formsReach } from '../../forms/reach.js';
import { tagRoutes } from '../../security/route-audience.js';
import { publishedSite, sitesEnabled, workingSite } from '../../sites/document.js';
import { customerSurfaceOf, addressOfMapping, showsPagesToAnyone, surfaceIdForHost } from '../../surfaces/customer-surfaces.js';
import { domainMappingFor, pagesMappingFor, type SurfaceSettings } from '../../surfaces/settings.js';
import { normalizeHost } from '../../security/csrf.js';
import { framedPageOf, xDoorHeaders } from '../x-door/headers.js';
import { X_PREFIX } from '../x-door/prefix.js';
import { letGo, strangerDoor } from '../x-door/stranger.js';
import { registerSiteMedia } from './media.js';
import { sameOriginOf } from '../x-consent/index.js';
import { rateAddress } from '../../public-api/limiter.js';
import { siteDoor, type ViewCounter } from '../../views/counter.js';
import type { Choices } from '../../views/choice.js';

export interface SitesDoorDeps {
  meta: MetaDb;
  /** The surfaces served now: a site app's customer side among them. */
  surfaces: () => readonly HostedSurface[];
  /** `ADMINIUM_SITES`: the operator's switch for every site's door. */
  open: boolean;
  networkFeatures: boolean;
  desktop: boolean;
  trustProxy: boolean;
  /** What each installed site app's site may read. */
  scopes: SiteScopes;
  /** A database's tables as the public API resolves them. */
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  /** A database to read from; throws when its connection is switched off. */
  data: (connectionId: string) => Promise<{ db: Parameters<typeof runList>[0]['db']; dialect: Dialect }>;
  /** The settings an entry may need on. */
  switches: Pick<Switches, 'isOn'>;
  /** Where each install answers: its sides, surfaces, hosts and Coming soon. */
  surfaceSettings: () => Promise<SurfaceSettings>;
  /** Whether this request is the owner's preview of an address that is Coming soon (`surfaces/coming-soon.ts`). */
  previewHolds: (request: FastifyRequest, address: string, surface: string) => Promise<boolean>;
  /** Under `adminium design`: whether this very computer asks (`designer/design-mode.ts` `askedOnThisComputer`). Absent anywhere else. */
  thisComputer?: ((request: FastifyRequest) => boolean) | undefined;
  now?: () => number;
  /** What the door keeps of its answers; absent, nothing is kept. */
  cache?: SiteReadCache | undefined;
  /** Tests: a lower ceiling than {@link SITE_READS_A_MINUTE}. */
  readsAMinute?: number;
  /** Where files are kept: a row's picture is read from it; absent, no row shows one. */
  storage?: FileStore | undefined;
  /** The server's secret: a form's human check and its limits are keyed under it. */
  secret: string;
  /** The writes a site's form makes, as every stranger's row is made. */
  writes: RecordWriteService;
  /** A site's pages are counted (`views/counter.ts`); absent, nothing is counted. */
  views?: ViewCounter | undefined;
  /** What a visitor said and what they are asked at the site: sent with the document's read as `choice`. */
  choices?: Pick<Choices, 'block'> | undefined;
}

/** The most a `seen` beacon may weigh. */
export const SEEN_BODY_LIMIT = 2048;

/** What a `seen` beacon says: the id of the page shown. Sent as text (a beacon's string) or as JSON. */
const seenBody = z.object({ page: z.string().min(1).max(64) });

/** A row's page: whether a page draws one row, by the id at the end of its address. */
function holdsRow(document: SiteDocument, page: string): boolean {
  for (const place of nodesOf(document)) if ('page' in place.home && place.home.page === page && place.node.kind === 'row') return true;
  return false;
}

/**
 * The id of the published page an address after the site's base shows, or null: the home page at the root, a page
 * at its own address, a row's page with the row's id after it. The "not found" page is never one: an address no
 * page has is not a page seen. The site's own drawing reads addresses the same way (`D/x/sites/address.ts`).
 */
export function sitePageAt(document: SiteDocument, address: string): string | null {
  const trimmed = address.replace(/^\/+|\/+$/g, '');
  if (trimmed === '') return document.home ?? document.pages[0]?.id ?? null;
  const exact = document.pages.find((page) => page.address === trimmed);
  if (exact !== undefined) return exact.id;
  const cut = trimmed.lastIndexOf('/');
  if (cut <= 0 || cut === trimmed.length - 1) return null;
  return document.pages.find((page) => page.address === trimmed.slice(0, cut) && holdsRow(document, page.id))?.id ?? null;
}

/**
 * The most reads one site answers in a minute, whoever asks: past it the
 * site says it is busy for the rest of the minute. Each address is held
 * apart by the `sites-door` bucket; this holds a crowd of addresses, so one
 * site's visitors never take the whole server.
 */
export const SITE_READS_A_MINUTE = 6_000;

/** The reads each site answered this minute, in this process. */
function siteReads(now: () => number, most: number) {
  const counted = new Map<string, { minute: number; n: number }>();
  return (appKey: string): boolean => {
    const minute = Math.floor(now() / 60_000);
    const seen = counted.get(appKey);
    if (seen === undefined || seen.minute !== minute) {
      counted.set(appKey, { minute, n: 1 });
      return true;
    }
    seen.n += 1;
    return seen.n <= most;
  };
}

/**
 * Whether an install's customer side answers a stranger on this host: the
 * install is installed with its customer side on; a mapped host is mapped to
 * this very side; the surface the host serves is on, open to anyone
 * and live. Coming soon is told apart, as only the owner's preview opens it.
 */
export function siteSideOn(settings: SurfaceSettings, address: string, host: string | undefined): { state: 'off' } | { state: 'on' | 'soon'; surface: string } {
  if (settings.statuses[address] !== 'installed' || (settings.apps[address]?.off ?? []).includes('customer')) return { state: 'off' };
  if (pagesMappingFor(settings, host, normalizeHost) !== null) return { state: 'off' };
  const mapping = domainMappingFor(settings, host, normalizeHost);
  if (mapping !== null && (mapping.side !== 'customer' || addressOfMapping(settings, mapping) !== address)) return { state: 'off' };
  const id = surfaceIdForHost(settings, address, host, normalizeHost);
  const surface = id === null ? null : customerSurfaceOf(settings, address, id);
  if (surface === null || !showsPagesToAnyone(surface)) return { state: 'off' };
  return { state: surface.soon === null ? 'on' : 'soon', surface: surface.id };
}

/** What a site's form element sends: the values of its fields, and the trap a person never fills. */
const formBody = z.object({
  values: z.record(z.string().max(64), z.union([z.string().max(10_000), z.number(), z.boolean(), z.null()])).refine((values) => Object.keys(values).length <= 40),
  website: z.string().max(500).optional(),
});

/** The most a site form's send may weigh. */
const FORM_BODY_LIMIT = 64 * 1024;

/** The key a site form's human check is bound to: the install and the form's element. */
export function siteFormKeyId(installId: string, element: string): string {
  return `site:${installId}:${element}`;
}

/** The key a spent proof is kept under (`adminium_public_proofs.key_id` holds 36): the form's key, hashed. */
const spentKeyOf = (keyId: string): string => `sit${createHash('sha256').update(keyId).digest('hex').slice(0, 33)}`;

/**
 * A form of a site, by its element: a form that writes through an app's `forms` entry (a Landing page's add-on form is
 * not one), or a booking request, read as the form the renderer draws.
 */
function siteFormIn(document: SiteDocument, element: string): Extract<FormElement, { entry: string }> | null {
  const node = findNode(document, element)?.node;
  if (node?.kind === 'part' && node.part === 'booking-request') return bookingForm(node);
  return node !== undefined && node.kind === 'form' && 'entry' in node ? node : null;
}

/** The entry refused the row: the columns it names, never why. */
class SiteFormRefused extends Error {
  constructor(readonly columns: readonly string[]) {
    super('That form was refused.');
  }
}

/** A visitor's list question the entry does not take: said without naming why. */
const REFUSED = { state: 'refused' } as const;

const rowsQuery = z.object({
  where: z.string().max(2000).optional(),
  q: z.string().max(200).optional(),
  order: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  cursor: z.string().max(500).optional(),
});

/** The site door's routes, under `/x/sites/api/`. */
export const SITES_API = `${X_PREFIX}/sites/api`;

/** The right that edits a site, and so may preview its working copy: the Designer's. */
export const SITE_PREVIEW_RIGHT = 'system:designer:use';

export function sitesDoorRoutes(deps: SitesDoorDeps): FastifyPluginAsyncZod {
  /** The folder of the installed site app this key names, or null. */
  function siteAppDir(app: string): string | null {
    const surface = deps.surfaces().find((one) => one.site === true && one.side === 'customer' && one.appKey === app);
    return surface === undefined ? null : dirname(surface.root);
  }

  return async (app) => {
    tagRoutes(app, 'public');
    strangerDoor(app);
    // Only the document keeps a preview's session: rows are read as a stranger's, `?preview=1` or not.
    app.addHook('onRequest', async (request) => {
      if (request.routeOptions.url !== `${SITES_API}/:app/site`) letGo(request);
    });
    /** The requests answered with a working copy: framed by this host alone, never kept. */
    const previewing = new WeakSet<FastifyRequest>();
    /** The answers that are a picture or a face: they keep their own policy and cache time. */
    const files = new WeakSet<FastifyRequest>();
    xDoorHeaders(app, { framed: framedPageOf([]), websites: async () => [], previewing: (request) => previewing.has(request), ownHeaders: (request) => files.has(request) });

    async function unavailable(reply: FastifyReply): Promise<FastifyReply> {
      return reply.status(404).send({ state: 'unavailable', ...(await strangerBusiness(deps.meta)) });
    }

    const counted = siteReads(deps.now ?? Date.now, deps.readsAMinute ?? SITE_READS_A_MINUTE);

    /** Whether this app's site answers this request at all. */
    async function open(request: FastifyRequest, appKey: string): Promise<boolean> {
      if (!sitesEnabled() || !deps.open) return false;
      // The bare install's address: a site app answers at its own key.
      const side = siteSideOn(await deps.surfaceSettings(), appKey, request.host);
      if (side.state === 'off' || (side.state === 'soon' && !(await deps.previewHolds(request, appKey, side.surface).catch(() => false)))) return false;
      return deps.thisComputer?.(request) === true || (await formsReach(deps.meta, deps, request)).state === 'reachable';
    }

    app.get(
      `${SITES_API}/:app/site`,
      {
        config: { rateLimitBucket: 'sites-door' },
        schema: { hide: true, params: z.object({ app: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/) }), querystring: z.object({ preview: z.literal('1').optional(), at: z.string().max(512).optional() }) },
      },
      async (request, reply) => {
        if (request.query.preview !== undefined) {
          // A preview: the working copy, published or not, live or not, to a signed-in person who may edit sites (never a key).
          const dir = sitesEnabled() ? siteAppDir(request.params.app) : null;
          const signedIn = request.user !== null && request.user !== undefined && request.session !== null && request.session !== undefined;
          const keyless = request.apiKey === null || request.apiKey === undefined;
          const allowed = dir !== null && signedIn && keyless && (await request.can(SITE_PREVIEW_RIGHT).catch(() => false));
          const document = allowed ? await workingSite(dir) : null;
          if (document === null) return unavailable(reply);
          previewing.add(request);
          return reply.header('cache-control', 'no-store').send({ state: 'preview', document, ...(await shownWith(request.params.app, document)) });
        }
        if (!(await open(request, request.params.app))) return unavailable(reply);
        const dir = siteAppDir(request.params.app);
        const document = dir === null ? null : await publishedSite(dir);
        if (document === null) return unavailable(reply);
        const shown = await shownWith(request.params.app, document);
        // The page this load shows is counted: a GET answered with the live document, at an address a page has.
        if (request.method === 'GET' && request.query.at !== undefined) await countPage(request, request.params.app, sitePageAt(document, request.query.at));
        // What this visitor is asked at the site, decided for them: the answer is `no-store`.
        const choice = deps.choices === undefined ? {} : { choice: deps.choices.block(request, siteDoor(request.params.app)) };
        return reply.header('cache-control', 'no-store').send({ state: 'live', document, ...shown, ...choice });
      },
    );

    /**
     * One view of a site's page, by its id, at the site's own door; nothing for no page, or with no counter. `beacon`:
     * told by the page's script (`seen`), which the counter holds to the script's asking.
     */
    async function countPage(request: FastifyRequest, appKey: string, page: string | null, beacon = false): Promise<void> {
      if (page === null || deps.views === undefined) return;
      const scope = await deps.scopes.scopeFor(appKey).catch(() => null);
      if (scope === null) return;
      deps.views.count({ installId: scope.installId, kind: 'site-page', thing: page, door: siteDoor(appKey), request, ...(beacon ? { beacon: true } : {}) });
    }

    app.post(
      `${SITES_API}/:app/seen`,
      {
        bodyLimit: SEEN_BODY_LIMIT,
        config: {
          rateLimitBucket: 'sites-seen',
          // Counted by network: an IPv6 address rotated within its /64 is one counter.
          rateLimitSubject: async (request: FastifyRequest) => `net:${rateAddress(request.ip)}`,
          csrf: 'origin',
          audit: auditExempt('a stranger\'s page shown again: a count is the record; a stranger is not an actor the audit log names'),
        },
        schema: { hide: true, params: z.object({ app: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/) }) },
      },
      async (request, reply) => {
        reply.header('cache-control', 'no-store');
        // The site's own page alone: never another site's page, a frame elsewhere, or a script that names no origin.
        if (request.headers['sec-fetch-site'] !== 'same-origin' || !sameOriginOf(request)) return reply.status(403).send({ state: 'refused' });
        const appKey = request.params.app;
        if (!(await open(request, appKey))) return unavailable(reply);
        if (!counted(appKey)) return reply.status(429).header('retry-after', '60').send({ state: 'busy' });
        let raw: unknown = request.body;
        if (typeof raw === 'string') {
          try {
            raw = JSON.parse(raw);
          } catch {
            raw = null;
          }
        }
        const parsed = seenBody.safeParse(raw);
        if (!parsed.success) return reply.status(400).send({ state: 'refused' });
        const dir = siteAppDir(appKey);
        const document = dir === null ? null : await publishedSite(dir);
        if (document === null) return unavailable(reply);
        // An id the published document has not: answered as any other, and nothing is written.
        const page = document.pages.some((one) => one.id === parsed.data.page) ? parsed.data.page : null;
        await countPage(request, appKey, page, true);
        return reply.status(204).send();
      },
    );

    /**
     * What a page shows beside its document: the app's settings the document
     * reads (its parts' and its links' — `settingsNamed`), each as text, and
     * nothing else of them; and the currency the install's money is in. A
     * secret setting is never one: the scope holds none.
     */
    async function shownWith(appKey: string, document: SiteDocument): Promise<{ settings: Record<string, string>; currency: string | null }> {
      const scope = await deps.scopes.scopeFor(appKey).catch(() => null);
      if (scope === null) return { settings: {}, currency: null };
      const named = new Set(settingsNamed(document));
      const declared = scope.settings.filter((setting) => named.has(setting.key));
      const values = declared.length === 0 ? {} : settingValuesWithDefaults(declared, await addOnSettingsRepo(deps.meta).valuesForInstall(scope.installId));
      const settings: Record<string, string> = {};
      for (const [key, value] of Object.entries(values)) if (typeof value === 'string' || typeof value === 'number') settings[key] = String(value);
      return { settings, currency: scope.currency };
    }

    /** The entry's table and what it shows, for a published site's own app; a reply when it answers nothing. */
    async function entryOf(request: FastifyRequest, reply: FastifyReply, appKey: string, entry: string) {
      if (!(await open(request, appKey))) return unavailable(reply);
      if (!counted(appKey)) return reply.status(429).header('retry-after', '60').send({ state: 'busy' });
      // Only a published site's own app reads: an app with no published site has no door.
      const dir = siteAppDir(appKey);
      if (dir === null || (await publishedSite(dir)) === null) return unavailable(reply);
      const scope = await deps.scopes.scopeFor(appKey).catch(() => null);
      const opened = scope?.tables.get(entry);
      if (scope === null || scope === undefined || opened === undefined) return unavailable(reply);
      const view = await deps.viewFor(scope.connectionId);
      let table: ResolvedTable | undefined;
      try {
        table = view?.table(opened.tableId);
      } catch {
        table = undefined;
      }
      if (view === null || table === undefined) return unavailable(reply);
      for (const setting of opened.resource.requireSetting) {
        if (!(await deps.switches.isOn(scope.connectionId, setting.table, setting.column, setting.in))) return unavailable(reply);
      }
      let handle;
      try {
        handle = await deps.data(scope.connectionId);
      } catch {
        return unavailable(reply);
      }
      return { scope, resource: opened.resource, enums: opened.enums, view, table, handle };
    }
    type Opened = Exclude<Awaited<ReturnType<typeof entryOf>>, FastifyReply>;

    /** A visitor's question within the entry's own lists, or null for one it does not take. */
    function asked(resource: CompiledResource, q: z.infer<typeof rowsQuery>): { where?: string; q?: string } | null {
      const shopper = resource.shopper ?? null;
      const out: { where?: string; q?: string } = {};
      if (q.where !== undefined) {
        let parsed: RecordFilter;
        try {
          parsed = parseWhereParam(q.where);
        } catch {
          return null;
        }
        if (collectFilterColumns(parsed).some((column) => !resource.filterable.has(column)) || (shopper !== null && !shopperAsks(parsed, shopper.ops))) return null;
        out.where = q.where;
      }
      if (q.q !== undefined && q.q.length > 0) {
        if (resource.searchable.length === 0 || [...q.q.trim()].length < SHOPPER_SEARCH_MIN) return null;
        out.q = q.q;
      }
      return out;
    }

    /** The rows read through the entry, with one more mandatory condition when asked; null when the reader refuses the question. */
    async function read(found: Opened, params: ListParams, more: RecordFilter | null = null): Promise<{ rows: Row[]; next: string | null } | null> {
      const key = JSON.stringify([found.scope.appKey, found.table.id, params, more]);
      const kept = deps.cache?.get(key, found.scope.connectionId, found.table.id) as { rows: Row[]; next: string | null } | undefined;
      if (kept !== undefined) return kept;
      const answer = await readNow(found, params, more);
      if (answer !== null) deps.cache?.keep(key, found.scope.connectionId, found.table.id, answer);
      return answer;
    }

    async function readNow(found: Opened, params: ListParams, more: RecordFilter | null): Promise<{ rows: Row[]; next: string | null } | null> {
      const { resource, view, table, handle, scope } = found;
      const fixed = mandatoryAt(resource.where, table, scope.timezone);
      const mandatory = combinePredicates(fixed, more) ?? more;
      try {
        const result = await runList({
          db: handle.db,
          view,
          table,
          params: { ...params, count: 'none' },
          // A stranger never reads a masked column: the entry's columns are the boundary, masking the second line.
          canReadPii: false,
          dialect: handle.dialect,
          ...(mandatory === null ? {} : { mandatory }),
          exposeColumns: resource.expose,
          searchColumns: resource.searchable,
        });
        return { rows: result.data.map((row) => wallTimesAsInstants(row, table.columns, handle.dialect)), next: result.cursor?.next ?? null };
      } catch (error) {
        // A cursor the server did not write, a page it cannot page by: refused, as any other question outside the lists.
        if (error instanceof ValidationFailedError) return null;
        throw error;
      }
    }

    const entryParams = z.object({ app: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/), entry: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/) });

    app.get(
      `${SITES_API}/:app/rows/:entry`,
      { config: { rateLimitBucket: 'sites-door' }, schema: { hide: true, params: entryParams, querystring: rowsQuery } },
      async (request, reply) => {
        const found = await entryOf(request, reply, request.params.app, request.params.entry);
        if ('statusCode' in found) return found;
        const q = request.query;
        const { resource } = found;
        const question = asked(resource, q);
        if (question === null) return reply.status(400).send(REFUSED);
        if (q.order !== undefined) {
          const named = q.order.split(',').map((part) => (part.split('.')[0] ?? '').trim());
          if (named.some((column) => column === '' || !resource.orderable.has(column))) return reply.status(400).send(REFUSED);
        }
        if ((q.offset !== undefined && q.offset > SHOPPER_OFFSET_MOST) || (q.offset !== undefined && q.cursor !== undefined)) return reply.status(400).send(REFUSED);
        const order = q.order ?? resource.defaultOrder ?? undefined;
        const limit = Math.min(q.limit ?? resource.defaultLimit, resource.limit);
        /*
         * A cursor carries the sort columns and the key, so it pages only an entry
         * that shows them all. An entry that keeps its key back pages by offset,
         * its next page an `o:<n>` the door wrote, never the key.
         */
        const keyed = keysetShown(resource.expose, found.table.primaryKey, order);
        let from: number | undefined = q.offset;
        if (!keyed && q.cursor !== undefined && q.cursor !== '') {
          const at = /^o:(\d{1,6})$/.exec(q.cursor);
          if (at === null) return reply.status(400).send(REFUSED);
          from = Number(at[1]);
          if (from > SHOPPER_OFFSET_MOST) return reply.status(400).send(REFUSED);
        }
        const page = await read(found, {
          ...question,
          ...(order === undefined ? {} : { order }),
          limit,
          // Paged by cursor (the first page an empty one) unless an offset is asked or the key is kept back.
          ...(keyed && from === undefined ? { cursor: q.cursor ?? '' } : { offset: from ?? 0 }),
        });
        if (page === null) return reply.status(400).send(REFUSED);
        const next = keyed ? page.next : page.rows.length === limit && (from ?? 0) + limit <= SHOPPER_OFFSET_MOST ? `o:${(from ?? 0) + limit}` : null;
        return reply.send({ state: 'live', rows: page.rows, next });
      },
    );

    /*
     * ONE ROW, by the id at the end of a page's address: the list with the key
     * as one more mandatory condition and a page of one, as the public API's
     * one-row read is built on its list. A row outside the entry's filters, an
     * id that does not parse and no such row are one "not available".
     */
    app.get(
      `${SITES_API}/:app/row/:entry/:id`,
      { config: { rateLimitBucket: 'sites-door' }, schema: { hide: true, params: entryParams.extend({ id: z.string().min(1).max(200) }) } },
      async (request, reply) => {
        const found = await entryOf(request, reply, request.params.app, request.params.entry);
        if ('statusCode' in found) return found;
        let pk: Row;
        try {
          pk = parseRecordId(found.table, request.params.id);
        } catch {
          return unavailable(reply);
        }
        // A number key asked by words is no row: never sent to a database that would refuse it.
        const numbers = found.table.primaryKey.filter((column) => ['integer', 'bigint'].includes(found.table.columns.get(column)?.logicalType ?? ''));
        if (numbers.some((column) => typeof pk[column] !== 'number' || !Number.isSafeInteger(pk[column]))) return unavailable(reply);
        const byKey = Object.entries(pk).map(([column, value]) => ({ column, op: 'eq', value }) as RecordFilter);
        const page = await read(found, { limit: 1 }, byKey.length === 1 ? (byKey[0] as RecordFilter) : { and: byKey });
        const row = page?.rows[0];
        if (row === undefined) return unavailable(reply);
        return reply.send({ state: 'live', row });
      },
    );

    /*
     * ROWS GROUPED, or IN COLUMNS (a board, read-only): by one column the
     * entry shows, over one page of the rows its filters reach (the entry's
     * own longest), within each group in the entry's order, or by one column
     * it lets a visitor order by (`order`: a price list's own order). Nothing
     * is counted beyond the rows shown. A board's columns are its enum's
     * values in their own order, the empty ones too; groups are the values
     * found, in the enum's own order when the column is one (a menu's
     * sections as the app lists them), else in the column's.
     */
    const groupedQuery = rowsQuery
      .pick({ where: true, q: true })
      .extend({ by: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/), order: z.string().regex(/^[a-z][a-z0-9_]{0,63}(\.(asc|desc))?$/).optional() });
    for (const kind of ['groups', 'board'] as const) {
      app.get(
        `${SITES_API}/:app/${kind}/:entry`,
        { config: { rateLimitBucket: 'sites-door' }, schema: { hide: true, params: entryParams, querystring: groupedQuery } },
        async (request, reply) => {
          const found = await entryOf(request, reply, request.params.app, request.params.entry);
          if ('statusCode' in found) return found;
          const { resource, enums } = found;
          const by = request.query.by;
          const values = enums.get(by) ?? null;
          if (!resource.expose.includes(by) || (kind === 'board' && values === null)) return reply.status(400).send(REFUSED);
          const question = asked(resource, request.query);
          if (question === null) return reply.status(400).send(REFUSED);
          const within = request.query.order;
          if (within !== undefined && !resource.orderable.has(within.split('.')[0]!)) return reply.status(400).send(REFUSED);
          const then = within ?? resource.defaultOrder;
          const order = [`${by}.asc`, ...(then === null ? [] : [then])].join(',');
          const page = await read(found, { ...question, order, limit: resource.limit });
          if (page === null) return reply.status(400).send(REFUSED);
          const grouped = new Map<string, Row[]>();
          // An enum's values in the app's own order: every one on a board, the ones found in groups.
          for (const value of values ?? []) grouped.set(value, []);
          for (const row of page.rows) {
            const key = row[by] === null || row[by] === undefined ? '' : String(row[by]);
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key)!.push(row);
          }
          const drawn = [...grouped].filter(([, rows]) => kind === 'board' || rows.length > 0);
          return reply.send({ state: 'live', by, groups: drawn.map(([value, rows]) => ({ value: value === '' ? null : value, rows })) });
        },
      );
    }

    const proofSecret = proofKey(deps.secret);
    const capSecret = capKey(deps.secret);
    const proofs = publicProofsRepo(deps.meta);
    const marks = formMarksRepo(deps.meta);

    /** A published site's form element and the table it writes, while all of it is open; null otherwise. */
    async function formOf(appKey: string, element: string) {
      const dir = siteAppDir(appKey);
      const document = dir === null ? null : await publishedSite(dir);
      const form = document === null ? null : siteFormIn(document, element);
      if (form === null) return null;
      const scope = await deps.scopes.scopeFor(appKey).catch(() => null);
      const opened = scope?.forms.get(form.entry);
      if (scope === null || scope === undefined || opened === undefined) return null;
      // The business's privacy notice, or the install's own shown one: no form is taken before it is set.
      if (!(await privacyNoticeReady(deps.meta, scope.installId).catch(() => false))) return null;
      // Only the columns the entry lets a stranger write: a form naming another never writes.
      if (form.fields.some((field) => !opened.resource.writable.has(field.column))) return null;
      for (const setting of opened.resource.requireSetting) {
        if (!(await deps.switches.isOn(scope.connectionId, setting.table, setting.column, setting.in))) return null;
      }
      return { scope, form, opened };
    }

    const elementParams = z.object({ app: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/), element: z.string().min(1).max(64) });

    app.get(`${SITES_API}/:app/forms/:element`, { config: { rateLimitBucket: 'sites-door' }, schema: { hide: true, params: elementParams } }, async (request, reply) => {
      if (!(await open(request, request.params.app))) return unavailable(reply);
      const found = await formOf(request.params.app, request.params.element);
      if (found === null) return unavailable(reply);
      // The values each choice field may take, and nothing else of the entry.
      const choices: Record<string, readonly (string | number | boolean)[]> = {};
      for (const field of found.form.fields) {
        const listed = found.opened.choices.get(field.column);
        if (field.kind === 'choice' && listed !== undefined) choices[field.column] = listed;
      }
      return { state: 'live', choices };
    });

    app.get(`${SITES_API}/:app/forms/:element/challenge`, { config: { rateLimitBucket: 'sites-door' }, schema: { hide: true, params: elementParams } }, async (request, reply) => {
      if (!(await open(request, request.params.app))) return unavailable(reply);
      const found = await formOf(request.params.app, request.params.element);
      // An unknown form still gets a challenge: the send must not tell which forms exist.
      return issueChallenge(proofSecret, found === null ? 'site:none' : siteFormKeyId(found.scope.installId, found.form.id), 'form', (deps.now ?? Date.now)());
    });

    app.post(
      `${SITES_API}/:app/forms/:element`,
      {
        bodyLimit: FORM_BODY_LIMIT,
        config: {
          rateLimitBucket: 'sites-door',
          csrf: 'origin',
          audit: auditExempt('a stranger sending a site form: the row it makes is the record; a stranger is not an actor the audit log names'),
        },
        schema: { hide: true, params: elementParams },
      },
      async (request, reply) => {
        const at = (deps.now ?? Date.now)();
        const appKey = request.params.app;
        if (!(await open(request, appKey))) return unavailable(reply);
        if (!counted(appKey)) return reply.status(429).header('retry-after', '60').send({ state: 'busy' });
        const found = await formOf(appKey, request.params.element);
        if (found === null) return unavailable(reply);
        const { scope, form, opened } = found;

        // The human check, bound to this install and this form, spent once.
        const keyId = siteFormKeyId(scope.installId, form.id);
        const proved = checkProof(proofSecret, request.headers['x-adminium-proof'], { keyId, purpose: 'form', now: at, difficulty: PROOF_DIFFICULTY });
        if (!proved.ok || !(await proofs.spend({ id: proved.spendId, keyId: spentKeyOf(keyId), purpose: 'form', expiresAt: proved.expiresAt }, at))) {
          return reply.status(403).send({ state: 'proof' });
        }
        const parsed = formBody.safeParse(request.body);
        if (!parsed.success) return reply.status(400).send({ state: 'refused', errors: { '*': 'shape' } });
        // The trap: answered as sent, and nothing written.
        if (typeof parsed.data.website === 'string' && parsed.data.website.trim() !== '') return { state: 'sent' };

        // Only the form's own fields, each required one filled.
        const raw: Record<string, unknown> = {};
        const errors: Record<string, string> = {};
        const fields = new Map(form.fields.map((field) => [field.column, field]));
        for (const [column, value] of Object.entries(parsed.data.values)) {
          if (!fields.has(column)) return reply.status(400).send({ state: 'refused', errors: { '*': 'shape' } });
          if (value !== null && !(typeof value === 'string' && value.trim() === '')) raw[column] = value;
        }
        for (const field of form.fields) if (field.required === true && raw[field.column] === undefined) errors[field.column] = 'required';
        // A reply address: one plain address and nothing else, kept as the consent log keeps one. Nothing mails it.
        for (const column of opened.emails) {
          if (raw[column] === undefined) continue;
          const address = siteFormAddress(raw[column]);
          if (address === null) errors[column] = 'email';
          else raw[column] = address;
        }
        // A way to call back: one number and nothing else. Nothing texts it.
        for (const column of opened.phones) {
          if (raw[column] === undefined) continue;
          const number = siteFormPhone(raw[column]);
          if (number === null) errors[column] = 'phone';
          else raw[column] = number;
        }
        if (Object.keys(errors).length > 0) return reply.status(400).send({ state: 'refused', errors });

        const view = await deps.viewFor(scope.connectionId);
        let table: ResolvedTable | undefined;
        try {
          table = view?.table(opened.tableId);
        } catch {
          table = undefined;
        }
        let handle;
        try {
          handle = await deps.data(scope.connectionId);
        } catch {
          handle = null;
        }
        if (view === null || table === undefined || handle === null) return unavailable(reply);
        // The entry's own rules: only its writable columns and values, then its defaults over whatever was sent.
        const values = prepareValues(opened.resource, raw, null, 'create', handle.dialect, table.columns);
        if (values === null) return reply.status(400).send({ state: 'refused', errors: { '*': 'shape' } });
        const missing =
          (opened.resource.requires ?? []).find((column) => values[column] === null || values[column] === undefined || (typeof values[column] === 'string' && (values[column] as string).trim() === '')) ??
          // …nor may a field whose values the entry limits be left to a default that is none of them. (A column the form has no field for is not the visitor's doing: a form made before goes on.)
          leftOutChoices(opened.resource.writableValues, table, gives(values)).find((left) => fields.has(left.column))?.column;
        if (missing !== undefined) return reply.status(400).send({ state: 'refused', errors: { [fields.has(missing) ? missing : '*']: 'required' } });

        const target: WriteTarget = { connectionId: scope.connectionId, view, table, db: handle.db, dialect: handle.dialect };
        const refusal = (columns: readonly string[]) => {
          const named = columns.filter((column) => fields.has(column));
          return { state: 'refused', errors: named.length === 0 ? { '*': 'shape' } : Object.fromEntries(named.map((column) => [column, 'text'])) };
        };
        try {
          const made = await createPublicRow({
            app: request.server,
            writes: deps.writes,
            challenges: marks,
            capKey: capSecret,
            target,
            values,
            context: { origin: 'public', hops: 0, actor: { kind: 'public', id: null, label: 'Site form' }, request, claimed: null, provedAddress: null },
            caps: opened.resource.anonymous,
            // The app's limits, counted for every form that writes through its entry: a site's and a forms add-on's alike.
            charge: { keyId: `forms:${appKey}`, ref: opened.resource.ref, ip: request.ip },
            mapError: (error) => {
              const named = error instanceof ValidationFailedError ? (error.details as { fields?: Record<string, unknown> } | undefined)?.fields : undefined;
              throw new SiteFormRefused(named === undefined ? [] : Object.keys(named));
            },
            now: at,
          });
          if (!made.ok && made.why === 'plain-text') return reply.status(400).send(refusal([made.column]));
          if (!made.ok) return reply.status(429).send({ state: 'too-many' });
          return { state: 'sent' };
        } catch (error) {
          if (error instanceof SiteFormRefused) return reply.status(400).send(refusal(error.columns));
          throw error;
        }
      },
    );

    // Its pictures and fonts: only what the published copy names, or a row's picture through its entry (`media.ts`).
    registerSiteMedia(app, { meta: deps.meta, storage: deps.storage, api: SITES_API, open, siteAppDir, unavailable, entryOf, files });
  };
}

/** Whether a cursor would show nothing the entry keeps back: every column it sorts by, and the key, are shown. */
export function keysetShown(shown: readonly string[], key: readonly string[], order: string | undefined): boolean {
  const sorted = (order ?? '').split(',').map((part) => (part.split('.')[0] ?? '').trim()).filter((name) => name !== '');
  return [...sorted, ...key].every((column) => shown.includes(column));
}
