// SPDX-License-Identifier: MIT
/**
 * `surfaces` plugin — serving an app's own frontends from Adminium itself.
 *
 * Each hosted surface is one static root mounted under
 * `/apps/<appKey>/<side>/`, alongside the dashboard rather than instead of it.
 * Discovery lives in `cli/surfaces-root.ts`; this module only serves what it is
 * handed, so an empty list is a clean no-op and the server boots unchanged.
 *
 * ─── Why the two sides are not symmetric ─────────────────────────────────────
 *
 * A STAFF surface is internal. Hosting it here is the whole point of the
 * exercise: at the same origin it can ride the operator's existing session
 * cookie and RBAC, so it needs no publishable key, no CORS allowance and no
 * second deployment. It is therefore gated on `requireAuth` — an anonymous
 * request never reaches the bundle, let alone the data.
 *
 * A CUSTOMER surface is public by definition. It stays on the public API with
 * a publishable key and the claim/session model, and is served here only as a
 * convenience — one origin instead of two.
 *
 * ─── The redirect, and why it is not a 401 ───────────────────────────────────
 *
 * `requireAuth` throws `UNAUTHENTICATED`, which the error handler renders as a
 * JSON envelope. That is right for `fetch` and wrong for a person typing the
 * URL: a browser would paint the raw envelope. A *document navigation* is
 * therefore redirected to the dashboard's own login page with `next` set, and
 * everything else still gets the envelope. The test asserts both, because
 * getting this backwards is invisible until someone opens the link.
 *
 * ─── Domain attachment ───────────────────────────────────────────────────────
 *
 * A mapping in `surfaces.domains` is `host → {appKey, side}`. On a request
 * whose `Host` matches one, this instance answers AS that surface: the path is
 * a real file under the surface's root or it SPA-falls-back to the surface's
 * `index.html` — except for the reserved set below, which keeps serving what
 * it always served. The proxy's only jobs are TLS and `Host` pass-through;
 * no rewrite, no second dist, no base change (the bundles reference their
 * assets by absolute `/apps/…` paths, which stay mounted host-agnostically).
 *
 * A host mapped to the ADD-ON PAGES (`surfaces.pageHosts`) has no surface
 * behind it: `/` goes to its home page, the pages and the doors they lead to
 * are served by their own routes ({@link pagesHostAllows}), and everything
 * else is refused as on a customer host.
 *
 * A spoofed `Host` header is NOT a threat model here: host-routing selects
 * which PUBLIC STATIC BUNDLE is served — never a principal, never a scope,
 * never data. A forged `Host` gets an attacker a bundle they could fetch
 * anyway at `/apps/<key>/<side>/`; the staff gate still runs on the session.
 */
import { statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

import fastifyStatic from '@fastify/static';
import fp from 'fastify-plugin';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { BUILTIN_LOCALE_IDS, type LocaleId } from '@adminium/i18n';
import { createServerI18n } from '@adminium/i18n/server';
import {
  CUSTOMER_KEY_PURPOSE,
  addOnSettingsRepo,
  appTablesRepo,
  connectionTenantConfig,
  inIdOrder,
  keyStaffBinding,
  publicKeysRepo,
  readJson,
  EVERY_INSTALL,
  readScopeVersion,
  rolesRepo,
  sessionsRepo,
  settingsRepo,
  snapshotsRepo,
  type DsnCrypto,
  type MetaDb,
  userPrefsRepo,
} from '@adminium/meta';

import { embedOfDocument, type Manifest } from '@adminium/manifest';

import { kitOf } from '../apps/kit.js';
import { sharedTablesOf } from '../apps/shared-tables.js';
import type { InstalledApps } from '../apps/installed.js';
import type { PackedFiles } from '../apps/packed-files.js';
import { settingValuesWithDefaults } from '../apps/settings-values.js';
import { auditAuth } from '../auth/audit.js';
import { clearSessionCookie } from '../auth/sessions.js';
import { resolveLabel, type HostedSurface, type SurfaceSide } from '../cli/surfaces-root.js';
import { AppError, AppUnavailableError, ForbiddenError, NotFoundError, errorEnvelope } from '../errors.js';
import { SHOP_PAGES_FOLDER, SHOP_PAGES_LIST, type ShopPages } from '../landing/shop-pages.js';
import { canonicalAddress, pageAddresses, pagesHostsByName } from '../landing/hosts.js';
import { storedPublicOrigin } from '../email/door-reach.js';
import { withPageHead } from '../surfaces/page-head.js';
import { listedWebsitesOf } from '../forms/websites.js';
import { MAPS_OFF } from '../geo/map-policy.js';
import { bcp47 } from '../i18n/bcp47.js';
import { instanceLanguages, type InstanceLanguage } from '../i18n/instance-languages.js';
import { KIT_WORDS_PART } from '../translations/locks.js';
import { KIT_LEGAL_SCOPE } from '@adminium/legal-kit';
import { labelEdits, packageScope, packageWords, roleNamesFor } from '../i18n/label-for.js';
import { loadAppParts, partsOfOwner } from '../rbac/app-parts.js';
import { heldRoles } from '../rbac/held-roles.js';
import { loadOverrideMap, recipientLocale } from '../i18n/server-i18n.js';
import { openPublishableKey, storedPageKey } from '../public-api/keys.js';
import { CSRF_FORM_FIELD, normalizeHost } from '../security/csrf.js';
import {
  addressForMount,
  appNameOf,
  appNameOverrideOf,
  availabilityOf,
  connectionForMount,
  type SurfaceSettings,
  createSurfaceSettings,
  domainMappingFor,
  pagesMappingFor,
  type SurfaceSettingsCache,
  NO_SURFACE_SETTINGS,
} from '../surfaces/settings.js';
import { installReachOf } from '../installs/reach.js';
import { rehearsalConfig } from '../payments/rehearsal-state.js';
import { installsOf } from '../installs/resolve.js';
import { renderMovedPage, renderNotFoundPage, renderUnavailablePage, type MovedPageInput } from '../surfaces/unavailable-page.js';
import { asksForFrame, createSurfaceFraming } from './surface-frame.js';
import { sendSurfaceIndex, type PageRewrite, type SurfaceAssistant } from './surface-index.js';
import { tagRoutes } from '../security/route-audience.js';
import { customerSurfaceForHost, customerSurfaceOf, primaryHostIn, showsPagesToAnyone, surfaceConfigEntry, surfaceIdForHost, type CustomerSurface } from '../surfaces/customer-surfaces.js';
import { devSkinPackage, withDevFolders, wornLookOf } from '../skins/dev-folder.js';
import { skinFrameOfCookies, type SkinDrafts, type SkinFrame } from '../skins/drafts.js';
import { withSkinFrameScript } from '../surfaces/preview-mark.js';
import { withPageErrors } from '../error-reports/page-script.js';
import type { SkinClaim } from '../skins/claim.js';
import { pickOf, type DemoChoices, type DemoLook, type DemoPlace } from '../demo/looks.js';
import { nodesOf, plainText } from '@adminium/site';

import { publishedSite, sitesEnabled } from '../sites/document.js';
import { servedContract, skinBlockOf, skinContentType, skinEntry, skinVerdict, sriOf, type SkinConfigEntry, type SkinFiles, type SkinVerdict } from '../skins/state.js';
import { editedSkinData, type EditedSkinData } from '../skins/words.js';
import { PREVIEW_COOKIE, type Held, type PackageReviews, type PreviewSession } from '../add-ons/package-review.js';
import { PACKAGE_PREVIEW_PATH } from '../operator/packages.js';
import { servedLegal } from '../legal/served.js';
import { X_PREFIX } from '../routes/x-door/prefix.js';
import { offlineOfInstall, offlineSides, offlineWorkerHook, type OfflineSideAt } from '../offline/sides.js';
import { mayKeep, offlinePagesOn } from '../offline/switch.js';
import { sitePages } from '../sites/serve.js';
import { noteArrivalOn } from '../views/arrival.js';
import { appDoor } from '../views/counter.js';

/** The folder a shop's own skin files are served under, beside its customer mount. */
export const SKIN_FOLDER = '_skin';

/** Where a side reads the words people changed for its app (`<mount>_words/<part>/<tag>.json`). */
export const WORDS_FOLDER = '_words';
/** The parts of an app's words a customer side is served; a staff side is served the staff parts. */
const CUSTOMER_WORD_PARTS = ['customer', 'shared'] as const;
const STAFF_WORD_PARTS = ['staff', 'shared', 'manifest'] as const;
/** The legal kit's words written here, served to both sides at `_words/legal/<tag>.json`. */
const LEGAL_WORDS_PART = 'legal';

/** Where the script-free "not available" page's Sign out posts. */
export const SURFACE_SIGN_OUT_PATH = '/surface-sign-out';

/** The registry default for `branding.appName`: a workspace that never named itself. */
export const DEFAULT_WORKSPACE_NAME = 'Adminium';

/**
 * The best of the built-in locales for an `Accept-Language` header: an exact
 * tag, then the same language in another region, in the reader's order of
 * preference. Null when none fits.
 */
export function negotiateLocale(header: string | undefined): LocaleId | null {
  const wanted = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return { tag: tag.trim().toLowerCase(), q: q === undefined ? 1 : Number(q.slice(2)) };
    })
    .filter((entry) => entry.tag !== '' && entry.tag !== '*' && Number.isFinite(entry.q) && entry.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of wanted) {
    const exact = BUILTIN_LOCALE_IDS.find((id) => bcp47(id).toLowerCase() === tag);
    if (exact !== undefined) return exact;
    const language = tag.split('-')[0];
    const near = BUILTIN_LOCALE_IDS.find((id) => bcp47(id).toLowerCase().split('-')[0] === language);
    if (near !== undefined) return near;
  }
  return null;
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Hosted app surfaces being served, in discovery order. Never null. */
    surfaces: readonly HostedSurface[];
    /**
     * The surface a URL belongs to, or null. Used by the not-found handler to
     * apply the right SPA fallback — a deep link into a surface must land on
     * that surface's `index.html`, not on the dashboard's.
     */
    surfaceForUrl: (url: string) => HostedSurface | null;
    /**
     * The surface a request's `Host` is mapped to, or null — null for every
     * request on an instance with no `surfaces.domains` entries, which is what
     * keeps unmapped hosts byte-identical to the pre-domain behaviour.
     */
    surfaceForHost: (request: FastifyRequest) => Promise<HostedSurface | null>;
    /** The staff side whose worker has this folder, when it opens without a signal (`offline/sides.ts`). */
    offlineSideAt: OfflineSideAt;
    /** Whether an app takes payments, and what this person may do with them: read by its staff config; decorated by compose. */
    appPaymentsState: (appKey: string, connectionId: string, request: FastifyRequest) => Promise<{ on: boolean; online: boolean; test: boolean; refund: boolean }>;
    /** The config document an app's customer side reads (its browser key, its tables' names), by the app's key. Throws `NotFoundError` with no live key. */
    customerSurfaceConfig: (appKey: string, request: FastifyRequest) => Promise<Record<string, unknown> | null>;
    /** The live Landing pages an app's customer side shows, per install (`landing/shop-pages.ts`); decorated by compose. */
    shopPages: ShopPages;
    /** A shop's own skin on one install of an app, with the server's verdict on it; null when none is attached and on. */
    /** The skin contract an app's served customer build speaks, or null. */
    servedSkinContractOf: (appKey: string) => Promise<import('@adminium/skin-kit').SkinContract | null>;
    /** What a public demo offers its visitors (`demo/looks.ts`); asked for on a demo alone. */
    demoChoices: DemoChoices;
    skinStateFor: (appKey: string, hostInstall: string | null) => Promise<{ pkg: { key: string; version: string; document: unknown }; verdict: SkinVerdict; held: Held | null; preview: boolean } | null>;
    /** Send a surface's page: the one door it leaves by (`surface-index.ts`). */
    sendSurfaceIndex: (request: FastifyRequest, reply: FastifyReply, surface: HostedSurface) => Promise<FastifyReply>;
    /**
     * Apply a surface's access rule. Resolves `true` when it has ANSWERED the
     * request (redirected or refused) and the caller must stop.
     *
     * Shared deliberately: the static route, the SPA fallback and the
     * mapped-host serve are three different code paths into the same bundle,
     * and a gate on only the first is no gate at all — `/apps/<key>/staff`
     * with no trailing slash matches no static route and lands straight in the
     * not-found handler; a mapped staff domain reaches the bundle through a
     * root-level hook instead.
     */
    surfaceGate: (
      surface: HostedSurface,
      request: FastifyRequest,
      reply: FastifyReply,
      /** The mount's instance slug (null for the bare mount): which install's switch and grant decide. */
      slug?: string | null,
    ) => Promise<boolean>;
    /**
     * Cached `surfaces.apps` / `surfaces.domains`, or null on a boot with no
     * meta store.
     *
     * Decorated here rather than created per consumer because three of them
     * need the SAME cache: Host routing reads it per request, `/bootstrap`
     * reads it per cold load, and the admin write path invalidates it. Three
     * caches would mean an operator's save taking effect in one place and not
     * the others.
     */
    surfaceSettings: SurfaceSettingsCache | null;
  }
}

/** Under a side's mount, in `adminium dev`: `{ build }`, a stamp that moves when the app was applied or rebuilt. */
export const DEV_BUILD_FILE = 'dev-build.json';
/** The one address that file is asked for at: a side of an app at its usual place. */
export const DEV_BUILD_ADDRESS = /^\/apps\/[^/]+\/(staff|customer)\/dev-build\.json$/;

export interface SurfacesPluginOptions {
  surfaces?: readonly HostedSurface[] | undefined;
  /**
   * Installed apps, re-read on install and uninstall. Absent ⇒ this
   * composition serves only what boot discovered.
   */
  installed?: InstalledApps | undefined;
  /** The sides' scripts, styles and words, packed (`apps/packed-files.ts`). Absent ⇒ every file is sent as it is. */
  packed?: PackedFiles | undefined;
  /**
   * `adminium dev` only: a stamp that changes whenever an app from the
   * project folder was applied or its screens were rebuilt, by app key. An
   * open screen asks for it and reloads when it moves. Absent everywhere
   * else, where the address answers like any other path of the app.
   */
  devBuild?: ((appKey: string) => string | null) | undefined;
  /** Absent ⇒ no placement settings; every surface stays where it is mounted. */
  metaDb?: MetaDb | undefined;
  /**
   * What the page's one door asks of the assistant before it sends its loader
   * with a staff side's page (`surface-index.ts`). Absent ⇒ no page ever
   * carries it.
   */
  assistant?: SurfaceAssistant | undefined;
  /**
   * Opens `token_encrypted` for the `surface-config.json` route. Absent ⇒
   * the route is not registered and a hosted customer surface can only be
   * configured by baked `VITE_` vars.
   */
  crypto?: DsnCrypto | undefined;
  /**
   * A shop's own skin packages' files (the add-on store). Absent ⇒ no
   * customer config carries a skin and no skin file is served.
   */
  skinFiles?: (SkinFiles & { readVerifiedFile(key: string, version: string, relativePath: string): Promise<{ bytes: Buffer; sha256: string }> }) | undefined;
  /** Skins not yet packed, held in memory for a preview to wear (`skins/drafts.ts`). */
  skinDrafts?: SkinDrafts | undefined;
  /** Whether a request came in on the Designer's preview name, where a skin session's frame wears its draft. */
  onSkinFrameHost?: ((request: FastifyRequest) => boolean) | undefined;
  /** A public demo: its visitors pick a skin for the customer pages (`demo/looks.ts`). */
  demo?: boolean | undefined;
  /**
   * The operator's check of uploaded packages: a held skin is left out of the
   * config and its files are a 404, except to a preview a one-use ticket
   * opened on the preview's address. Absent ⇒ nothing is held.
   */
  packageReviews?: PackageReviews | undefined;
  /** Whether a request came in on the preview's own address (`designer/live-preview.ts`). */
  onPreviewHost?: ((request: FastifyRequest) => boolean) | undefined;
  /**
   * `ADMINIUM_OPERATOR_ORIGIN`: the operator's own admin page, which may frame
   * a held skin's preview for the person checking it, and nothing else on the
   * preview's address. Absent ⇒ only the instance's own addresses frame it.
   */
  operatorOrigin?: string | null | undefined;
}

/** The value of one cookie of a request, read from its header. */
function cookieOf(request: FastifyRequest, name: string): string | null {
  const header = request.headers.cookie;
  if (typeof header !== 'string') return null;
  for (const part of header.split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

/**
 * The paths a MAPPED host still serves from the dashboard — what makes a
 * mapped staff domain sign-in-able at all: the gate's `302 /login?next=…`
 * lands on the dashboard's login screen ON that host, `POST
 * /api/v1/auth/login` sets the session cookie FOR that host (CSRF leg A
 * already derives its expectation from `Host`), and the redirect back to
 * `next` re-enters the gated surface with the cookie present.
 *
 * `/account/confirm-person` is here though the rest of `/account` is not: it
 * is a token screen, answered by somebody who may only ever open an app's
 * staff address.
 *
 * Deliberately NOT here: `/state`, the rest of `/account`, and every other
 * dashboard surface — an operator managing the workspace does that on the
 * admin host.
 * The set is uniform across mapped customer and staff hosts: carving it
 * per-side would make the two mapped kinds behave differently for no one's
 * benefit.
 */
export const RESERVED_AUTH_PATHS = ['/login', '/otp', '/forgot', '/reset', '/account/confirm-person'] as const;

/**
 * Should this path keep its normal (host-agnostic) meaning on a mapped host?
 *
 * `/api` and `/apps` were never surface-owned. `/assets` is the dashboard
 * BUILD's own directory — the reserved pages above are the dashboard SPA, and
 * its `index.html` loads `/assets/index-*.js`; without this the login page on
 * a mapped host would fetch its bundle and be handed the surface's
 * `index.html` as JavaScript. No surface ever references root `/assets/`
 * (surface builds use an absolute `/apps/<key>/<side>/` base), so the
 * pass-through shadows nothing.
 */
export function isHostReservedPath(path: string, side: SurfaceSide = 'staff'): boolean {
  if (path === '/api' || path.startsWith('/api/')) return true;
  if (path === '/apps' || path.startsWith('/apps/')) return true;
  // The pay page and its assets: served by their own routes on every host,
  // a customer one included (the pay address is preferably a customer domain).
  if (path === PAY_PREFIX || path.startsWith(`${PAY_PREFIX}/`)) return true;
  // The mail door, the same way: a mail's links may be written on a customer domain.
  if (path === MAIL_DOOR_PREFIX || path.startsWith(`${MAIL_DOOR_PREFIX}/`)) return true;
  // The pages a stranger sees (forms, their files and the loader), the same way: an app's own
  // surface never draws `/x/embed.js` or `/x/assets/…`, whichever host it is mapped to.
  if (path === X_PREFIX || path.startsWith(`${X_PREFIX}/`)) return true;
  // A CUSTOMER host serves no part of the dashboard: not its
  // sign-in pages, not its bundle, not its WebSocket. Those paths are refused
  // outright by the lockdown hook below rather than passed through.
  if (side === 'customer') return false;
  if (path === '/assets' || path.startsWith('/assets/')) return true;
  // The dashboard's WebSocket. Unreserved, the serve hook answered the
  // upgrade GET with the surface's index.html.
  if (path === '/ws' || path.startsWith('/ws/')) return true;
  for (const reserved of RESERVED_AUTH_PATHS) {
    if (path === reserved || path.startsWith(`${reserved}/`)) return true;
  }
  return false;
}

/** Dashboard paths a customer host refuses, whatever the method. */
const CUSTOMER_REFUSED_PATHS = [...RESERVED_AUTH_PATHS, '/assets', '/ws'] as const;

/** The anonymous public API — the one part of `/api` a customer host serves. */
const PUBLIC_API_PREFIX = '/api/v1/public/';

/** The pay page (`/pay/<token>`, its assets and its own API). Never `/p/`, which is the pages route. */
export const PAY_PREFIX = '/pay';

/** Where a payment service calls back. Public by nature: the provider signs what it sends. */
export const PAYMENT_WEBHOOK_PREFIX = '/api/v1/payments/webhook/';

/** The mail door (`/m/u/…` unsubscribe, `/m/l/…` click links): a mail's links may be written on a customer domain. */
export const MAIL_DOOR_PREFIX = '/m';

/** The stranger's pages' prefix (`/x`), from its own module so the doors' headers can read it without this one. */
export { X_PREFIX };

/** Where a mail service tells of bounces and spam reports. Public by nature: each service proves its call. */
export const MAIL_NOTICE_PREFIX = '/api/v1/email/notices/';

/** Where a provider hands over what a customer sent. Public by nature: each provider proves its call. */
export const INBOUND_PREFIX = '/api/v1/inbound/';

/** Where a provider sends a person back after a sign-in. Registered at the provider, so served on whichever host the public address is. */
export const OAUTH_CALLBACK = /^\/api\/v1\/add-ons\/[a-z][a-z0-9-]{1,79}\/oauth\/callback$/;

/**
 * What a CUSTOMER-mapped host may serve beyond its own root-served surface:
 * the public API, and that app's own customer mount
 * (`/apps/<key>/customer/…` or an instance's `/apps/<key>/<slug>/customer/…`),
 * which is where its bundle's absolute asset URLs point. Everything else under
 * `/api` or `/apps` is another app's or the admin panel's, and answers 404.
 */
export function customerHostAllows(path: string, appKey: string): boolean {
  if (path.startsWith(PUBLIC_API_PREFIX)) return true;
  if (path.startsWith(PAYMENT_WEBHOOK_PREFIX)) return true;
  if (path.startsWith(MAIL_NOTICE_PREFIX)) return true;
  if (path.startsWith(INBOUND_PREFIX)) return true;
  if (OAUTH_CALLBACK.test(path)) return true;
  if (path === PAY_PREFIX || path.startsWith(`${PAY_PREFIX}/`)) return true;
  // The mail door: the default below lets it through too; named here so a narrower default keeps it.
  if (path.startsWith(`${MAIL_DOOR_PREFIX}/`)) return true;
  // The pages a stranger sees: a form is often shared on the business's customer domain.
  if (path === X_PREFIX || path.startsWith(`${X_PREFIX}/`)) return true;
  // A shop's own skin, at the root of its own domain: the files are its, the route checks the rest.
  if (path.startsWith(`/${SKIN_FOLDER}/`)) return true;
  if (path === '/api' || path.startsWith('/api/')) return false;
  if (path === '/apps' || path.startsWith('/apps/')) {
    const own = parseSurfacePath(path);
    if (own !== null) return own.appKey === appKey && own.side === 'customer';
    const instance = parseInstancePath(path);
    return instance !== null && instance.appKey === appKey && instance.side === 'customer';
  }
  for (const refused of CUSTOMER_REFUSED_PATHS) {
    if (path === refused || path.startsWith(`${refused}/`)) return false;
  }
  return true;
}

/**
 * What a host mapped to the ADD-ON PAGES may serve: the pages a stranger sees
 * (`/x/…`, their API and their own files), and the doors they lead to, each
 * public by nature and served on every host: the mail door (`/m/…`), the pay
 * page (`/pay…`), and where a payment or a mail service calls back.
 * Everything else, every dashboard path, `/apps/…`, `/ws` and the rest of
 * `/api`, is refused as a customer host refuses it. `/` itself is sent to
 * the host's home page before this is asked.
 */
export function pagesHostAllows(path: string): boolean {
  if (path === X_PREFIX || path.startsWith(`${X_PREFIX}/`)) return true;
  if (path.startsWith(`${MAIL_DOOR_PREFIX}/`)) return true;
  if (path === PAY_PREFIX || path.startsWith(`${PAY_PREFIX}/`)) return true;
  if (path.startsWith(PAYMENT_WEBHOOK_PREFIX)) return true;
  if (path.startsWith(MAIL_NOTICE_PREFIX)) return true;
  if (path.startsWith(INBOUND_PREFIX)) return true;
  if (OAUTH_CALLBACK.test(path)) return true;
  return false;
}

/**
 * A request that would paint in a browser tab, as opposed to one issued by
 * `fetch`. `Sec-Fetch-Mode` is authoritative where it exists; the `Accept`
 * sniff is the fallback for the handful of agents that omit it.
 */
function isDocumentNavigation(request: FastifyRequest): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  const mode = request.headers['sec-fetch-mode'];
  if (typeof mode === 'string') return mode === 'navigate';
  const accept = request.headers.accept;
  return typeof accept === 'string' && accept.includes('text/html');
}

/** Row 15, "Address not found": the reader's language, else the workspace's. */
async function sendNotFoundPage(meta: MetaDb, request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const locale: LocaleId =
    negotiateLocale(request.headers['accept-language']) ?? ((await recipientLocale(meta, null)) as LocaleId);
  const i18n = await createServerI18n({ locale, overrides: await loadOverrideMap(meta, locale) });
  const html = renderNotFoundPage({
    lang: bcp47(locale),
    t: (key, fallback, args) => i18n.t(key, { defaultValue: fallback, ...args }),
  });
  await reply
    .code(404)
    .header('content-type', 'text/html; charset=utf-8')
    .header('cache-control', 'no-store')
    .header('x-robots-tag', 'noindex')
    .send(html);
}

/** The plain address of an app whose copy that had it is gone, in the reader's language: where the app is now. */
async function sendMovedPage(
  meta: MetaDb,
  surface: HostedSurface,
  copies: readonly { database: string; url: string }[],
  hidden: MovedPageInput['hidden'],
  settings: SurfaceSettings,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const user = request.user;
  const locale: LocaleId =
    surface.side === 'staff' && user !== null
      ? ((await recipientLocale(meta, user.id)) as LocaleId)
      : (negotiateLocale(request.headers['accept-language']) ?? ((await recipientLocale(meta, null)) as LocaleId));
  const i18n = await createServerI18n({ locale, overrides: await loadOverrideMap(meta, locale) });
  const workspace = await settingsRepo(meta).get('branding.appName');
  const ownLabel = surface.manifest === null ? '' : resolveLabel(surface.manifest.appLabels, locale, await labelEdits(meta, packageScope('app', surface.appKey), surface.appKey, locale, surface.side === 'customer' ? 'public' : 'staff'));
  const html = renderMovedPage({
    side: surface.side,
    appName: appNameOf(settings, surface.appKey, ownLabel === '' ? null : ownLabel),
    venueName: workspace === DEFAULT_WORKSPACE_NAME ? null : workspace,
    copies,
    ...(hidden === undefined ? {} : { hidden }),
    lang: bcp47(locale),
    t: (key, fallback, args) => i18n.t(key, { defaultValue: fallback, ...args }),
  });
  await reply.code(410).header('content-type', 'text/html; charset=utf-8').header('cache-control', 'no-store').header('x-robots-tag', 'noindex').send(html);
}

/**
 * The "not available" page, in the reader's language: a signed-in person's
 * own (their choice, else the workspace's — what their dashboard shows them);
 * a signed-out reader's browser's, else the workspace's.
 */
async function sendUnavailablePage(
  meta: MetaDb,
  surface: HostedSurface,
  reason: 'app-disabled' | 'side-off' | 'no-access' | 'parts-off',
  settings: SurfaceSettings,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const user = request.user;
  const session = request.session;
  const signedIn = surface.side === 'staff' && user !== null && session !== null;
  const locale: LocaleId = signedIn
    ? ((await recipientLocale(meta, user.id)) as LocaleId)
    : (negotiateLocale(request.headers['accept-language']) ??
      ((await recipientLocale(meta, null)) as LocaleId));
  const i18n = await createServerI18n({ locale, overrides: await loadOverrideMap(meta, locale) });
  const workspace = await settingsRepo(meta).get('branding.appName');
  const ownLabel = surface.manifest === null ? '' : resolveLabel(surface.manifest.appLabels, locale, await labelEdits(meta, packageScope('app', surface.appKey), surface.appKey, locale, surface.side === 'customer' ? 'public' : 'staff'));
  // Without the core plugin (a bare harness) there is no token to mint, and a form that would be refused is worse than none.
  const signOut = signedIn && request.server.hasDecorator('csrfTokenFor') ? { action: SURFACE_SIGN_OUT_PATH, field: CSRF_FORM_FIELD, token: request.server.csrfTokenFor(session.id) } : null;
  // Under `no-referrer`, every page's default, a browser posts a plain form with `Origin: null`, which counts as foreign.
  if (signOut !== null) void reply.header('referrer-policy', 'same-origin');
  const html = renderUnavailablePage({
    side: surface.side,
    reason,
    appName: appNameOf(settings, surface.appKey, ownLabel === '' ? null : ownLabel),
    venueName: workspace === DEFAULT_WORKSPACE_NAME ? null : workspace,
    user: signedIn ? { name: user.name, email: user.email } : null,
    signOut,
    lang: bcp47(locale),
    t: (key, fallback, args) => i18n.t(key, { defaultValue: fallback, ...args }),
  });
  await reply
    // Switched off is the app's state (503); no access is this person's (403).
    .code(reason === 'no-access' || reason === 'parts-off' ? 403 : 503)
    .header('cache-control', 'no-store')
    .header('x-robots-tag', 'noindex')
    .type('text/html; charset=utf-8')
    .send(html);
}

/** The path half of a request URL — a query string must not defeat matching. */
function pathOf(url: string): string {
  return url.split('?')[0] ?? url;
}

/**
 * `/apps/<appKey>/<slug>/<side>/<rest…>` → its parts, or null when the path is
 * not an instance mount.
 *
 * Returns null for the UNSLUGGED form (`/apps/<appKey>/<side>/…`) by refusing a
 * slug that names a side — that form is served by the registered routes below
 * and must keep being, so that no existing URL changes hands.
 */
export function parseInstancePath(
  path: string,
): { appKey: string; slug: string; side: SurfaceSide; rest: string } | null {
  const parts = path.split('/').filter((p) => p !== '');
  if (parts.length < 4 || parts[0] !== 'apps') return null;
  const [, appKey, slug, side, ...rest] = parts;
  if (appKey === undefined || slug === undefined || side === undefined) return null;
  if (slug === 'staff' || slug === 'customer') return null;
  if (side !== 'staff' && side !== 'customer') return null;
  return { appKey, slug, side, rest: rest.join('/') };
}

/**
 * `/apps/<appKey>/<side>/<rest…>` → its parts, or null.
 *
 * The mirror image of {@link parseInstancePath}: this is the app's OWN mount,
 * the form that parser deliberately refuses. Boot-discovered surfaces are
 * served here by registered routes; an INSTALLED app has no route to be
 * matched, so its mount is parsed out of the path by the hook below.
 */
export function parseSurfacePath(
  path: string,
): { appKey: string; side: SurfaceSide; rest: string } | null {
  const parts = path.split('/').filter((p) => p !== '');
  if (parts.length < 3 || parts[0] !== 'apps') return null;
  const [, appKey, side, ...rest] = parts;
  if (appKey === undefined || side === undefined) return null;
  if (side !== 'staff' && side !== 'customer') return null;
  return { appKey, side, rest: rest.join('/') };
}

/**
 * The relative file path a mapped-host request names under the surface root,
 * or null when it names none (junk encoding, traversal, no such file). The
 * containment check is belt-and-braces on top of `send()`'s own — `statSync`
 * runs before `sendFile`, and a check that trusts the later layer to catch
 * what this one passed is two half-checks.
 */
export function surfaceFileFor(root: string, path: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return null;
  }
  const rel = decoded.replace(/^\/+/, '');
  if (rel === '' || rel === 'index.html') return null;
  const absolute = resolve(join(root, rel));
  if (absolute !== root && !absolute.startsWith(root + sep)) return null;
  try {
    return statSync(absolute).isFile() ? rel : null;
  } catch {
    return null;
  }
}

/** The connection the bare install of an app records (the one owning `/apps/<key>/`), or null. */
async function installConnectionOf(meta: MetaDb, appKey: string): Promise<string | null> {
  const row = await meta.db
    .selectFrom('adminium_manifests')
    .select('connectionId')
    .where('manifestKey', '=', appKey)
    .where('instanceSlug', '=', '')
    .where('kind', '=', 'app')
    .executeTakeFirst();
  return row?.connectionId ?? null;
}

/** What an install's stored manifest lets a website frame, or null. */
async function embedOfInstall(meta: MetaDb, installId: string): Promise<ReturnType<typeof embedOfDocument>> {
  const row = await meta.db.selectFrom('adminium_manifests').select('manifest').where('id', '=', installId).executeTakeFirst();
  if (row === undefined) return null;
  try {
    return embedOfDocument(typeof row.manifest === 'string' ? JSON.parse(row.manifest) : row.manifest);
  } catch {
    return null;
  }
}

/**
 * The websites a framed screen may talk to, handed only to a read that says
 * `frame=1`, of an install that declares screens for a website: the frame's
 * handshake takes a hello from these origins alone.
 */
async function frameOriginsOf(meta: MetaDb, installId: string | null, request: FastifyRequest): Promise<{ frameOrigins?: readonly string[] }> {
  if (installId === null || !asksForFrame(request.url)) return {};
  if ((await embedOfInstall(meta, installId)) === null) return {};
  return { frameOrigins: await listedWebsitesOf(meta)() };
}

/**
 * WHERE AN APP IS NOW, for its plain address once the copy that had it is
 * gone: each copy still installed, by its database's name and its own
 * address. Null while a copy has the plain address (or none is installed):
 * the address is answered as it always was.
 */
async function copiesElsewhere(meta: MetaDb, appKey: string, side: string): Promise<{ id: string; database: string; url: string; slug: string }[] | null> {
  // key-wide: every copy of the app, to say where each one is (to whoever reaches it: see the gate).
  const rows = await meta.db
    .selectFrom('adminium_manifests')
    .leftJoin('adminium_connections', 'adminium_connections.id', 'adminium_manifests.scopeKey')
    .select(['adminium_manifests.id as id', 'adminium_manifests.instanceSlug as slug', 'adminium_connections.name as database'])
    .where('adminium_manifests.manifestKey', '=', appKey)
    .where('adminium_manifests.kind', '=', 'app')
    .execute();
  if (rows.length === 0 || rows.some((row) => row.slug === '')) return null;
  return rows
    .map((row) => ({ id: row.id, database: row.database ?? row.slug, slug: row.slug, url: `/apps/${appKey}/${row.slug}/${side}/` }))
    .sort((a, b) => a.database.localeCompare(b.database));
}

/**
 * The install a mount serves: the one its address names, which is the one
 * whose grant the staff gate asks for (`app:<address>:staff`). The bare mount
 * and an instance made before installs were per database are the bare
 * install's; a later install's slug is that install's. Never the install of
 * whatever database the mount was pointed at: the grant and the install agree.
 * Its id goes into the screens' config, and the screens send it back as
 * `X-Adminium-Install`.
 */
export async function installOfMount(meta: MetaDb, settings: SurfaceSettings, appKey: string, slug: string | null): Promise<{ id: string; slug: string } | null> {
  const address = addressForMount(settings, appKey, slug);
  const known = settings.installs?.[address];
  const query = meta.db.selectFrom('adminium_manifests').select(['id', 'instanceSlug as slug']);
  if (known !== undefined) return (await query.where('id', '=', known.id).executeTakeFirst()) ?? { id: known.id, slug: address === appKey ? '' : (slug ?? '') };
  const addressSlug = address === appKey ? '' : (slug ?? '');
  return (await query.where('manifestKey', '=', appKey).where('kind', '=', 'app').where('instanceSlug', '=', addressSlug).executeTakeFirst()) ?? null;
}

/**
 * Whether an install's app keeps anything open on every customer surface (its
 * legal pages, kept by Adminium under `legal` or as its own entries; "Cancel
 * a contract"): a surface switched off is then still served, so the app can
 * draw "closed" with those pages reachable.
 */
async function keepsPagesOpen(meta: MetaDb, settings: SurfaceSettings, appKey: string, slug: string | null): Promise<boolean> {
  const install = await installOfMount(meta, settings, appKey, slug);
  if (install === null) return false;
  const row = await meta.db.selectFrom('adminium_manifests').select('manifest').where('id', '=', install.id).executeTakeFirst();
  const document = row === undefined ? null : readJson<{ publicAccess?: unknown; legal?: unknown }>(row.manifest);
  // Legal texts kept by Adminium (`legal`) are open on every surface, so the page that shows them is served.
  if (document?.legal !== undefined && document.legal !== null) return true;
  const entries = Array.isArray(document?.publicAccess) ? (document.publicAccess as { everySurface?: unknown }[]) : [];
  return entries.some((entry) => entry?.everySurface === true);
}

export const surfacesPlugin = fp<SurfacesPluginOptions>(
  async (app, opts) => {
    // The add-on store's skin files, and a folder `adminium skin preview` wears (never on a real server: `skins/dev-folder.ts`).
    const skinFiles = opts.skinFiles === undefined ? undefined : withDevFolders(opts.skinDrafts === undefined ? opts.skinFiles : opts.skinDrafts.wrap(opts.skinFiles));
    const surfaces = opts.surfaces ?? [];
    const installed = opts.installed ?? null;

    /*
     * THE TWO SOURCES, AS ONE LIST.
     *
     * Boot-discovered surfaces come from a directory the operator points at and
     * cannot change while the process runs; installed surfaces come from a
     * store this server owns and change the moment an install finishes. Every
     * consumer downstream — the SPA fallback, Host routing, the staff gate,
     * `/bootstrap`'s nav, Studio's list — wants "every surface being served",
     * and a decorator that answered with only half of them would be the kind of
     * bug that shows up as one feature working and its neighbour not.
     *
     * A GETTER rather than an array, because `app.surfaces` is read after an
     * install has already changed the answer.
     *
     * BOOT WINS on a key collision: those surfaces own registered routes, which
     * an installed app's hook must not shadow. The install route refuses the
     * collision up front, so this ordering is the second line of that rule
     * rather than the statement of it.
     */
    const allSurfaces = (): readonly HostedSurface[] =>
      installed === null ? surfaces : [...surfaces, ...installed.current()];
    app.decorate('surfaces', { getter: allSurfaces });
    /** A file of a side's build: packed for whoever takes it so, else as it is. */
    const sendOwnFile = (request: FastifyRequest, reply: FastifyReply, root: string, file: string): FastifyReply =>
      opts.packed?.send(request, reply, root, file) === true ? reply : reply.sendFile(file, root);
    app.decorate(
      'surfaceSettings',
      opts.metaDb === undefined ? null : createSurfaceSettings({ meta: opts.metaDb }),
    );
    /*
     * Sign out from the script-free "not available" page: a plain form post,
     * so its token rides in the body (`config.csrf: 'form'` — both CSRF legs
     * still apply). Then to the sign-in page, which is where anyone on a shared
     * tablet wants to be next.
     */
    const meta = opts.metaDb;
    if (meta !== undefined) {
      app.post(
        SURFACE_SIGN_OUT_PATH,
        // A form target, not an API: nothing to describe in the OpenAPI document.
        { config: { csrf: 'form', audience: 'staff' }, schema: { hide: true } },
        async (request, reply) => {
          const { user, session } = request;
          if (user !== null && session !== null) {
            await sessionsRepo(meta).revoke(session.id);
            clearSessionCookie(reply, request);
            await auditAuth(meta, request, { action: 'logout', actorId: user.id, actorLabel: user.name });
          }
          return reply.redirect('/login', 303);
        },
      );
    }

    /*
     * THE WORKER OF A STAFF SIDE THAT OPENS WITHOUT A SIGNAL, and of the
     * add-ons' own pages (`offline/worker.ts`), ahead of every gate: a phone
     * nobody is signed in on must still be told to empty itself. The script
     * is the same for everybody and says nothing about anybody.
     */
    app.decorate('offlineSideAt', offlineSides({ meta: opts.metaDb, surfaces: allSurfaces, installOfMount }));
    app.addHook('onRequest', offlineWorkerHook(app, opts.metaDb, surfaceFileFor));

    app.decorate('surfaceForUrl', (url: string): HostedSurface | null => {
      const path = pathOf(url);
      for (const surface of allSurfaces()) {
        if (path === surface.prefix || path.startsWith(`${surface.prefix}/`)) return surface;
      }
      return null;
    });

    app.decorate(
      'surfaceForHost',
      async (request: FastifyRequest): Promise<HostedSurface | null> => {
        // Both short-circuits are the unmapped-host fast path: an instance with
        // no surfaces or no meta store never pays the (cached) settings read.
        const known = allSurfaces();
        if (known.length === 0) return null;
        const cache = app.surfaceSettings;
        if (cache === null) return null;
        const settings = await cache.read();
        const mapping = domainMappingFor(settings, request.host, normalizeHost);
        if (mapping === null) return null;
        // A mapping to a surface that is not discovered (deleted dist, renamed
        // app) is inert rather than an error — the host serves the dashboard,
        // exactly as it did before the mapping existed, and Studio shows the
        // dangling entry for the operator to fix.
        return (
          known.find(
            (surface) => surface.appKey === mapping.appKey && surface.side === mapping.side,
          ) ?? null
        );
      },
    );

    // The customer side's config document for an app, as its own mount gets it: what a phone side's preview reads too.
    app.decorate('customerSurfaceConfig', async (appKey: string, request: FastifyRequest) =>
      configFor((await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS, appKey, 'customer', null, request),
    );

    /*
     * A customer page asked with `?frame=1`: which websites may frame it, on
     * the one door every way to the page goes through (`surface-frame.ts`).
     */
    const framing = createSurfaceFraming({
      websites: opts.metaDb === undefined ? async () => [] : listedWebsitesOf(opts.metaDb),
      declaredPaths: async (request, surface) => {
        if (opts.metaDb === undefined) return null;
        const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
        const path = pathOf(request.url);
        const slug = path.startsWith('/apps/') ? (parseInstancePath(path)?.slug ?? null) : (domainMappingFor(settings, request.host, normalizeHost)?.instance ?? null);
        const install = await installOfMount(opts.metaDb, settings, surface.appKey, slug);
        return install === null ? null : ((await embedOfInstall(opts.metaDb, install.id))?.screens.map((screen) => screen.path) ?? null);
      },
    });
    app.addHook('onSend', framing.onSend);
    /*
     * AN IN-SITE PAGE'S OWN HEAD (from 0.3.91, `surfaces/page-head.ts`): for
     * an app whose served build's skin contract names `pages.prefix`, a path
     * under it that names a live Landing page of this mount's install, on a
     * surface that shows its pages to anyone. Anything else, or anything that
     * fails on the way, sends the file as it is.
     */
    const inSitePageHead = async (request: FastifyRequest, surface: HostedSurface): Promise<PageRewrite | null> => {
      if (surface.side !== 'customer' || opts.metaDb === undefined || !app.hasDecorator('shopPages') || app.surfaceSettings === null) return null;
      try {
        const pagesSpec = (await servedContract(surface.root))?.contract.pages;
        const prefix = pagesSpec?.prefix;
        if (prefix === undefined) return null;
        // On a server with sites, only an app whose contract takes its pages in the site format shows them, so only its head is drawn.
        if (sitesEnabled() && pagesSpec?.format !== 2) return null;
        const settings = await app.surfaceSettings.read();
        const path = pathOf(request.url);
        let slug: string | null;
        let rest: string;
        if (path.startsWith('/apps/')) {
          const instance = parseInstancePath(path);
          const own = instance === null ? parseSurfacePath(path) : null;
          const parsed = instance ?? own;
          if (parsed === null || parsed.appKey !== surface.appKey || parsed.side !== 'customer') return null;
          slug = instance?.slug ?? null;
          rest = parsed.rest;
        } else {
          const mapping = domainMappingFor(settings, request.host, normalizeHost);
          if (mapping === null || mapping.appKey !== surface.appKey || mapping.side !== 'customer') return null;
          slug = mapping.instance ?? null;
          rest = path.slice(1);
        }
        const under = prefix.slice(1);
        if (!rest.startsWith(under)) return null;
        let address: string;
        try {
          address = decodeURIComponent(rest.slice(under.length));
        } catch {
          return null;
        }
        if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(address)) return null;
        const installAddress = addressForMount(settings, surface.appKey, slug);
        if (!showsPagesToAnyone(customerSurfaceForHost(settings, installAddress, request.host, normalizeHost))) return null;
        const connectionId = connectionForMount(settings, surface.appKey, slug);
        if (slug !== null && connectionId === null) return null;
        const install = await installOfMount(opts.metaDb, settings, surface.appKey, slug);
        if (install === null) return null;
        const bound = connectionId ?? (slug === null ? await installConnectionOf(opts.metaDb, surface.appKey) : null);
        const page = await app.shopPages.head({ appKey: surface.appKey, installId: install.id, connectionId: bound }, address);
        if (page === null) return null;
        const canonical = page.door ? (canonicalAddress(pageAddresses(pagesHostsByName(settings.pages ?? {}), await storedPublicOrigin(opts.metaDb), address))?.url ?? null) : null;
        const siteName = appNameOverrideOf(settings, installAddress);
        return (html) => withPageHead(html, { title: page.title, description: page.description, canonical }, siteName);
      } catch (error) {
        request.log.warn({ err: error }, 'an in-site page head was not worked out; the page is sent as it is');
        return null;
      }
    };
    const sites = sitePages(app);
    app.decorate('sendSurfaceIndex', async (request: FastifyRequest, reply: FastifyReply, surface: HostedSurface) => {
      // A site's customer side: the engine draws its published site, under the strangers' pages' policy.
      if (surface.site === true) return sites.send(request, reply, surface);
      await framing.mark(request, reply, surface);
      const headed = await inSitePageHead(request, surface);
      // The Designer's framed skin preview: its helper first, before the shop's own code (`designer/skin/frame-script.ts`).
      const frame = surface.side === 'customer' ? skinFrameOf(request) : null;
      // Where a customer came from, for the app's first counted read; never a Designer's framed preview.
      if (surface.side === 'customer' && frame === null) noteArrivalOn(app, request, [appDoor(surface.appKey)]);
      // Its visitors' browsers may give their errors: the page goes out with the script for it (`error-reports/page-script.ts`).
      const givesErrors = surface.side === 'customer' && frame === null && app.errorReports?.state().visitors === true;
      const rewrite: PageRewrite | null = givesErrors ? (html) => withPageErrors(headed?.(html) ?? html, { app: surface.appKey }) : headed;
      if (frame === null || frame.appKey !== surface.appKey) return sendSurfaceIndex(request, reply, surface, opts.assistant, rewrite);
      return sendSurfaceIndex(request, reply, surface, opts.assistant, (html) => withSkinFrameScript(headed?.(html) ?? html, frame.parentOrigin));
    });

    app.decorate(
      'surfaceGate',
      async (
        surface: HostedSurface,
        request: FastifyRequest,
        reply: FastifyReply,
        slug: string | null = null,
      ): Promise<boolean> => {
        /*
         * THE INSTALL FIRST, then its switch and its grant. A later install's
         * mount answers as `<key>~<slug>`: disabling it, or a role holding
         * only the other install's grant, decides nothing here.
         */
        const address = slug === null || app.surfaceSettings === null ? surface.appKey : addressForMount(await app.surfaceSettings.read(), surface.appKey, slug);
        /*
         * A PLAIN ADDRESS WHOSE COPY IS GONE opens no other copy by itself: a
         * bookmark of the first copy would otherwise land, signed in, on
         * another business's screens. It says where the app is now.
         */
        if (slug === null && opts.metaDb !== undefined) {
          const elsewhere = await copiesElsewhere(opts.metaDb, surface.appKey, surface.side);
          if (elsewhere !== null) {
            /*
             * WHERE IT WENT, only to who may open it: nothing before sign-in,
             * and to someone signed in only the copies they reach. A
             * database's name is not for a stranger.
             */
            const signedIn = request.user !== null && request.session !== null;
            const shown: { database: string; url: string; slug: string }[] = [];
            if (signedIn) {
              const reaches = installReachOf(opts.metaDb, request);
              const installs = installsOf(opts.metaDb);
              for (const copy of elsewhere) {
                const install = await installs.findById(copy.id);
                if (install !== null && (await reaches(install))) shown.push({ database: copy.database, url: copy.url, slug: copy.slug });
              }
            }
            if (isDocumentNavigation(request)) {
              const hidden = shown.length > 0 ? undefined : signedIn ? { why: 'no-copy' as const } : { why: 'sign-in' as const, signInUrl: `/login?next=${encodeURIComponent(request.url)}` };
              await sendMovedPage(opts.metaDb, surface, shown, hidden, (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS, request, reply);
              return true;
            }
            if (shown.length === 0) {
              throw new AppError(410, 'APP_ADDRESS_RETIRED', signedIn ? 'This address moved to a copy this account can’t open.' : 'This address moved; sign in to see where.', { appKey: surface.appKey });
            }
            throw new AppError(410, 'APP_ADDRESS_RETIRED', `${surface.appKey} is no longer at this address: it is installed on ${shown.map((copy) => copy.database).join(', ')}.`, {
              appKey: surface.appKey,
              installs: shown,
            });
          }
        }
        /*
         * SWITCHED OFF comes first, for both sides and before sign-in: an app
         * the operator disabled, or a side they switched off, is not served to
         * anyone. A page load gets the script-free "not available" page; any
         * other request the coded 503.
         */
        const cache = app.surfaceSettings;
        if (cache !== null) {
          const settings = await cache.read();
          const availability = availabilityOf(settings, address, surface.side);
          if (availability !== 'ok') {
            if (isDocumentNavigation(request) && opts.metaDb !== undefined) {
              await sendUnavailablePage(opts.metaDb, surface, availability, settings, request, reply);
              return true;
            }
            throw new AppUnavailableError(surface.appKey, availability, surface.side);
          }
        }
        /*
         * A CUSTOMER SURFACE THAT IS CLOSED: its host names a surface the
         * install no longer has, or the owner switched it off and the app keeps
         * nothing open on every surface (no legal pages to show). A page load
         * gets the guest "isn't available" page; the app's own calls are
         * refused by the public API.
         */
        if (surface.side === 'customer' && cache !== null && opts.metaDb !== undefined && isDocumentNavigation(request)) {
          const settings = await cache.read();
          const id = surfaceIdForHost(settings, address, request.host, normalizeHost);
          const onSurface = id === null ? null : customerSurfaceOf(settings, address, id);
          if (onSurface === null || (!onSurface.open && !(await keepsPagesOpen(opts.metaDb, settings, surface.appKey, slug)))) {
            await sendUnavailablePage(opts.metaDb, surface, 'side-off', settings, request, reply);
            return true;
          }
        }
        if (surface.side !== 'staff') return false;
        if (request.user !== null && request.session !== null) {
          /*
           * Signed in is not enough: opening an app's staff screens is a
           * grant of its own (`app:<key>:staff`), which every role that could
           * open them before the grant existed was given.
           */
          if (typeof request.can === 'function' && !(await request.can(`app:${address}:staff`))) {
            // A page load gets the card that says so, with who is signed in
            // and a way to sign out; anything else the coded answer.
            if (isDocumentNavigation(request) && opts.metaDb !== undefined) {
              const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
              // Every role they hold is of a part that is switched off: said as that, not as "no role".
              await sendUnavailablePage(opts.metaDb, surface, request.rbacResolution?.partsOff === true ? 'parts-off' : 'no-access', settings, request, reply);
              return true;
            }
            throw new ForbiddenError('This account cannot open this app’s staff screens.', 'FORBIDDEN', {
              reason: 'NO_STAFF_ACCESS',
              appKey: surface.appKey,
            });
          }
          return false;
        }
        if (isDocumentNavigation(request)) {
          await reply.redirect(`/login?next=${encodeURIComponent(request.url)}`, 302);
          return true;
        }
        // Non-navigation: the coded envelope, same as any API route.
        await app.requireAuth(request, reply);
        return true;
      },
    );

    /*
     * The mapped-host serve, as a ROOT-LEVEL hook rather than a route: the
     * dashboard's static wildcard owns `/` and every real dashboard file, so
     * by the time the router has matched, a mapped host would already be
     * getting dashboard bytes. Running before dispatch is the only place the
     * Host decision can override that — and because the hook is registered
     * AFTER the auth plugin's, `request.user` is populated when the staff gate
     * reads it.
     *
     * GET/HEAD only: no other method serves static bytes on an unmapped host
     * either, so a POST to a mapped root falls through to normal routing and
     * gets the same 404 envelope it always got.
     */
    /**
     * THE WORDS PEOPLE CHANGED FOR THIS APP, one part in one language:
     * `<mount>_words/<part>/<tag>.json`, a flat map of the app's keys to what
     * was written here, the edit for this install over the one for every
     * install. Asked for only after the side's gate let the request in, at
     * whichever address the config was (`surface-config.json` names the
     * folder). A customer side reads only the parts a customer sees, and never
     * an AI draft nobody approved; a staff side reads the staff parts. Under
     * `?v=` naming the current version the answer is kept for good: the
     * config names a new version as soon as a word changes.
     */
    async function wordsReply(
      settings: SurfaceSettings,
      appKey: string,
      side: SurfaceSide,
      slug: string | null,
      rest: string,
      request: FastifyRequest,
      reply: FastifyReply,
    ): Promise<FastifyReply | null> {
      if (!rest.startsWith(WORDS_FOLDER + '/')) return null;
      const missing = () => reply.code(404).header('cache-control', 'no-store').send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id));
      const named = /^_words\/([a-z]{1,16})\/([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3})\.json$/.exec(rest);
      const parts: readonly string[] = side === 'customer' ? CUSTOMER_WORD_PARTS : STAFF_WORD_PARTS;
      if (named === null || !(parts.includes(named[1]!) || named[1] === LEGAL_WORDS_PART) || opts.metaDb === undefined) return missing();
      const scope = packageScope('app', appKey);
      let words: Record<string, string>;
      if (named[1] === LEGAL_WORDS_PART) {
        // The legal kit's words written in a language it does not ship: one set for every app and install.
        words = await packageWords(opts.metaDb, KIT_LEGAL_SCOPE, EVERY_INSTALL, named[2]!, [KIT_WORDS_PART], 'public');
      } else {
        const install = await installOfMount(opts.metaDb, settings, appKey, slug);
        const grant = install === null || install.slug === '' ? appKey : `${appKey}~${install.slug}`;
        words = await packageWords(opts.metaDb, scope, grant, named[2]!, [named[1]!], side === 'customer' ? 'public' : 'staff');
      }
      const asked = (request.query as { v?: unknown } | undefined)?.v;
      const current = typeof asked === 'string' && asked === String(await wordsVersion(opts.metaDb, scope));
      return reply
        .header('content-type', 'application/json; charset=utf-8')
        .header('x-content-type-options', 'nosniff')
        .header('cache-control', current ? `${side === 'customer' ? 'public' : 'private'}, max-age=31536000, immutable` : 'no-cache')
        .send(words);
    }

    /** This server's languages, named only when they differ from the shipped eight in their order: an app has those already. */
    async function languagesEntry(): Promise<{ languages?: InstanceLanguage[] }> {
      if (opts.metaDb === undefined) return {};
      const { languages, shipped } = await instanceLanguages(opts.metaDb);
      return shipped ? {} : { languages };
    }

    /**
     * The version of the words an app's sides read: its own changes and the
     * legal kit's words written here, which every app reads too. Either moving
     * moves it.
     */
    async function wordsVersion(metaDb: MetaDb, scope: string): Promise<number> {
      return (await readScopeVersion(metaDb.db, scope)) + (await readScopeVersion(metaDb.db, KIT_LEGAL_SCOPE));
    }

    /**
     * Where the config names the words: the mount the config was asked at,
     * either side. Not named while nobody has changed a word of the app's, nor
     * written one of the legal kit's (both versions still 0): the side then
     * asks for nothing.
     */
    async function wordsEntry(settings: SurfaceSettings, appKey: string, side: SurfaceSide, slug: string | null, request: FastifyRequest): Promise<{ translations?: { v: number; base: string } }> {
      if (opts.metaDb === undefined) return {};
      const v = await wordsVersion(opts.metaDb, packageScope('app', appKey));
      if (v === 0) return {};
      const mapped = domainMappingFor(settings, request.host, normalizeHost);
      const mount = mapped !== null && mapped.appKey === appKey && mapped.side === side ? '/' : slug === null ? `/apps/${appKey}/${side}/` : `/apps/${appKey}/${slug}/${side}/`;
      return { translations: { v, base: `${mount}${WORDS_FOLDER}/` } };
    }

    /**
     * The `surface-config.json` document for one mount, or null when this
     * server cannot answer (no meta store wired).
     *
     * ONE function for all three ways a mount is addressed — path, instance
     * path, and mapped host — because the answer must not depend on how the
     * caller arrived. Three copies of this is how a host ends up serving a
     * different database than the same instance's own URL.
     */
    async function configFor(
      settings: SurfaceSettings,
      appKey: string,
      side: SurfaceSide,
      slug: string | null,
      request: FastifyRequest,
    ): Promise<Record<string, unknown> | null> {
      const connectionId = connectionForMount(settings, appKey, slug);
      /*
       * WHAT THIS APP IS CALLED, served to the app itself.
       *
       * Every app ships its own name baked into its bundle, which made the one
       * thing an operator most wants to change the one thing they could not:
       * "Outline" sat in the sidebar of a real business's portal because that
       * is what the sample was called. The override travels here so the app's
       * OWN chrome agrees with the sidebar Adminium draws around it.
       *
       * Null when the operator has set nothing — the app then keeps the name it
       * was built with, which it already has and does not need to be told.
       * Sending the app's own label back to it would be a round trip to learn
       * something it knows, and would make an old bundle's name outrank its
       * new one after an upgrade.
       */
      // This mount's install: a later install's name and settings are its own.
      const address = addressForMount(settings, appKey, slug);
      const appName = appNameOverrideOf(settings, address);
      if (side === 'staff') {
        /*
         * The install's own connection when the operator never chose one. An
         * app installed from Studio records the database it was installed
         * into on its manifest row, but the staff config read only the surface
         * settings, so a fresh install's till booted with no connection and
         * asked the operator to pick the one it had just been installed into.
         */
        const fallback =
          connectionId === null && slug === null && opts.metaDb !== undefined
            ? await installConnectionOf(opts.metaDb, appKey)
            : null;
        const tables = await tablesOf(connectionId ?? fallback, appKey);
        const install = opts.metaDb === undefined ? null : await installOfMount(opts.metaDb, settings, appKey, slug);
        const values = await settingsOf(appKey, install?.id ?? null);
        /*
         * WHO IS SIGNED IN, and the token their writes carry: with these and
         * the tables above, the staff screens need neither the dashboard's
         * bootstrap nor its connections list — which a screens-only person may
         * not read, and which needs a permission a cashier does not hold.
         */
        const user = request.user;
        const session = request.session;
        /*
         * The language this person chose in Adminium, its direction, and their light or dark look (`system`,
         * `light` or `dark`, the server's when they chose none): the screens speak, and look, as the rest of
         * Adminium does to them, also when opened on their own and not inside the dashboard.
         */
        const prefs = user === null || opts.metaDb === undefined ? null : await userPrefsRepo(opts.metaDb).resolve(user.id);
        const signedIn =
          user === null || session === null
            ? {}
            : {
                user: { id: user.id, name: user.name, email: user.email },
                ...(prefs === null ? {} : { locale: bcp47(prefs.locale), dir: prefs.dir, theme: prefs.theme }),
                ...(request.server.hasDecorator('csrfTokenFor') ? { csrfToken: request.server.csrfTokenFor(session.id) } : {}),
                // A role of theirs needs a second factor they have not set up (plan 92 LA23): it grants nothing but these
                // screens until they do, so the screens send them to set one up (`/api/v1/auth/2fa/enroll`).
                ...(request.server.hasDecorator('rbac') && (await request.server.rbac.resolve(request)).secondFactorNeeded === true ? { secondFactorNeeded: true as const } : {}),
              };
        /*
         * THE VENUE'S CLOCK AND MONEY, which the screens used to learn from
         * the dashboard's connections list — a list a screens-only cashier may
         * not read. The same four facts that list carries, nothing more.
         */
        const bound = connectionId ?? fallback;
        const venue = bound === null || opts.metaDb === undefined ? null : await connectionTenantConfig(opts.metaDb, bound);
        const staffKeys = user === null || bound === null ? {} : await staffKeysFor(appKey, bound, user.id);
        const addOns = await addOnsOf(appKey, 'staff', bound, install?.id ?? null);
        // The add-ons' own tables, by their real names: what this person may do with each is said beside the app's.
        const addOnTables = Object.values(addOns ?? {}).flatMap((addOn) => Object.values((addOn as { tables?: Record<string, string> }).tables ?? {}));
        const access = user === null || bound === null ? null : await accessOf(request, appKey, bound, tables, user.id, addOnTables);
        const sharedTables = bound === null || tables === null || opts.metaDb === undefined ? null : await sharedTablesOf(opts.metaDb, bound, appKey, tables);
        /*
         * THE KIT'S PARTS AND THE MAP, for a screen that draws them itself:
         * the file to import for a part (the board, the map, the import, the
         * mention box), and whether maps are on and where they come from. The
         * same answer the dashboard's bootstrap gives, which these screens do
         * not read.
         */
        const kit = await kitOf(request.server.hasDecorator('spaRoot') ? request.server.spaRoot : null);
        const maps = request.server.hasDecorator('maps') ? await request.server.maps.read() : MAPS_OFF;
        const offline = install === null || opts.metaDb === undefined || !mayKeep(request) || !(await offlinePagesOn(opts.metaDb)) ? null : await offlineOfInstall(opts.metaDb, install.id);
        return {
          connectionId: bound,
          // Sent back on every call as `X-Adminium-Install`: the server then knows which copy of the app is asking.
          // `slug` is the copy's address part ('' for the first): on a mapped domain the path cannot say it, and the
          // screens need it to name what the server keeps per copy (a later copy's email templates, say).
          ...(install === null ? {} : { installId: install.id, slug: install.slug }),
          appName,
          ...(addOns === null ? {} : { addOns }),
          ...(sharedTables === null ? {} : { sharedTables }),
          ...(Object.keys(staffKeys).length === 0 ? {} : { publicKeys: staffKeys }),
          ...(access === null ? {} : { access }),
          ...(tables === null ? {} : { tables }),
          ...(values === null ? {} : { settings: values }),
          ...(await partsOf(appKey, install?.id ?? null)),
          ...(await wordsEntry(settings, appKey, 'staff', slug, request)),
          ...(await languagesEntry()),
          ...(venue === null
            ? {}
            : { timezone: venue.timezone, timezoneSource: venue.timezoneSource, currency: venue.currency }),
          serverTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          // The server's clock when this was answered: a device whose clock is off still asks for the venue's today.
          now: new Date().toISOString(),
          ...(kit === null ? {} : { kit }),
          // The pages of this side that open without a signal, for somebody whose sign-in may leave rows on this device.
          ...(offline === null ? {} : { offline }),
          maps: { enabled: maps.enabled, server: maps.server, routing: maps.routing },
          // Whether this app takes payments, and what this person may do with them: its staff screens show
          // "Copy pay link", the online columns and "Refund" only while these say so.
          ...(bound === null || !request.server.hasDecorator('appPaymentsState') ? {} : { payments: await request.server.appPaymentsState(appKey, bound, request) }),
          ...signedIn,
        };
      }
      const metaDb = opts.metaDb;
      const crypto = opts.crypto;
      if (metaDb === undefined || crypto === undefined) return null;
      /*
       * WHICH CUSTOMER SURFACE this config is for: the host's, else surface
       * one. A host whose surface is gone serves nothing at all — never
       * surface one's shop in its place.
       */
      const surfaceId = surfaceIdForHost(settings, address, request.host, normalizeHost);
      const surface = surfaceId === null ? null : customerSurfaceOf(settings, address, surfaceId);
      if (surface === null) throw new AppError(503, 'SURFACE_CLOSED', 'This shop is closed.', { appKey, ...(slug === null ? {} : { instance: slug }) });
      const keys = publicKeysRepo(metaDb);
      const owner = await installOfMount(metaDb, settings, appKey, slug);
      /*
       * THE INSTALL'S OWN KEY, NEVER ANOTHER'S. A bound instance narrows the
       * lookup to its own database; an install with none bound reads the keys
       * it made itself. Only an app with no install at all (a directory
       * surface) keeps the "newest key for this app" rule.
       */
      const ownKeys = owner === null ? null : (await keys.listManagedBy(appKey, owner.id)).filter((made) => made.purpose === CUSTOMER_KEY_PURPOSE && storedPageKey(made.kind));
      const now = Date.now();
      /*
       * An install that made no customer key of its own may still be served
       * one an operator bound to the app (no install named on it); never a
       * key another install made.
       */
      const operatorKey = async () => {
        const bound = await keys.newestLiveByApp(appKey, 'customer');
        return bound !== null && (owner === null || (bound.installId ?? null) === null || bound.installId === owner.id) ? bound : null;
      };
      const key =
        connectionId !== null
          ? await keys.newestLiveByAppAndConnection(appKey, 'customer', connectionId)
          : ownKeys !== null && ownKeys.length > 0
            ? (ownKeys.find((made) => made.revokedAt === null && (made.expiresAt === null || made.expiresAt > now)) ?? null)
            : await operatorKey();
      const shared = await sharedLinkKeysFor(appKey, connectionId);
      /*
       * AN APP WHOSE ONLY PUBLIC DOOR IS A SHARED LINK (a quote its customer
       * opens by the link in an e-mail) has no `customer` key: it serves
       * nothing to somebody who holds no link. Its customer side is still the
       * page behind that link and must load, so it is served the link's own
       * key as its key (the first by name where there are several). That key
       * opens one row to whoever holds a link, and nothing without one.
       */
      /*
       * Only an app that never had a customer key here is served a link's key
       * in its place: one whose customer key was revoked is CLOSED, never
       * opened through another key.
       */
      const hadCustomerKey = key !== null || (ownKeys ?? []).length > 0;
      const linkOnly = key === null && !hadCustomerKey ? Object.keys(shared).sort()[0] : undefined;
      if (key === null && hadCustomerKey) throw new AppError(503, 'SURFACE_CLOSED', 'This shop is closed.', { appKey, ...(slug === null ? {} : { instance: slug }) });
      if (key === null && linkOnly === undefined) {
        throw new NotFoundError('No live publishable key is bound to this surface.', {
          appKey,
          ...(slug === null ? {} : { instance: slug }),
        });
      }
      const tables = await tablesOf(
        connectionId ?? (slug === null ? await installConnectionOf(metaDb, appKey) : null),
        appKey,
      );
      const bound = connectionId ?? (slug === null ? await installConnectionOf(metaDb, appKey) : null);
      const install = await installOfMount(metaDb, settings, appKey, slug);
      const values = await settingsOf(appKey, install?.id ?? null);
      const addOns = await addOnsOf(appKey, 'customer', bound, install?.id ?? null);
      // The Designer's frame copying a built-in look: this frame alone draws the look bare, with no skin over it.
      const frameLook = await frameLookOf(request, appKey, address);
      const skin = frameLook !== null ? null : await skinOf(settings, appKey, install?.id ?? null, slug, request, surface);
      const legal = await servedLegal(metaDb, install?.id ?? null);
      // A built-in look `adminium skin new --from <look>` wears on its throwaway: the app draws it, with no skin over it.
      const look = frameLook ?? wornLookOf(appKey);
      // The shop's own pages, while a pages add-on serves this install: where to read them (`landing/shop-pages.ts`).
      const pagesBase = `${mountOf(settings, appKey, slug, request)}${SHOP_PAGES_FOLDER}/`;
      /*
       * Never on a surface that keeps a visitor out (members-only, switched
       * off; from 0.3.91): this document is fetched without the customer's
       * session, so a stranger would read the page list before the site hears
       * the gate. Its `_pages/` folder answers nothing either.
       */
      // On a server with sites, named only to an app that asks for pages in the site format (`?pages=2`).
      const asksSitePages = (request.query as { pages?: unknown } | undefined)?.pages === '2';
      const pages =
        install !== null &&
        (!sitesEnabled() || asksSitePages) &&
        showsPagesToAnyone(surface) &&
        request.server.hasDecorator('shopPages') &&
        (await request.server.shopPages.serving({ appKey, installId: install.id, connectionId: bound }))
          ? { base: pagesBase, list: `${pagesBase}${SHOP_PAGES_LIST}${asksSitePages && sitesEnabled() ? '?v=2' : ''}` }
          : null;
      return {
        baseUrl: '',
        // Which of the install's customer surfaces this is: its id names the app's own content and look for it.
        surface: surfaceConfigEntry(settings, address, surface),
        ...(install === null ? {} : { installId: install.id, slug: install.slug }),
        publishableKey: key === null ? shared[linkOnly as string]! : openPublishableKey(crypto, key.tokenEncrypted),
        appName,
        ...(addOns === null ? {} : { addOns }),
        ...(Object.keys(shared).length === 0 ? {} : { publicKeys: shared }),
        ...(tables === null ? {} : { tables }),
        ...(values === null ? {} : { settings: values }),
        ...(await partsOf(appKey, install?.id ?? null)),
        ...(await wordsEntry(settings, appKey, 'customer', slug, request)),
        ...(await languagesEntry()),
        ...(await rehearsalConfig(metaDb, request)),
        ...(await frameOriginsOf(metaDb, install?.id ?? null, request)),
        ...(skin === null ? {} : { skin }),
        ...(look === null ? {} : { look }),
        ...(pages === null ? {} : { pages }),
        // What this install takes of its legal texts (`legal/served.ts`): one build serving several installs sends a version only where this says so.
        ...(legal === null ? {} : { legal: legal.served }),
        now: new Date().toISOString(),
      };
    }

    /**
     * A SHOP'S OWN SKIN, for this install only: the one skin
     * package attached to it and switched on, when the served build's
     * contract fits it and its data passes the kit's checks (D3: worked out
     * now, nothing stored). Its files are served beside this mount, so a
     * partner's shop on its own domain reads them from that domain.
     */
    async function skinPackageOf(appKey: string, hostInstall: string | null, pick?: string | null): Promise<{ key: string; version: string; document: unknown; set?: 'server' } | null> {
      const metaDb = opts.metaDb;
      if (metaDb === undefined || hostInstall === null || pick === null) return null;
      /*
       * THE EVERY-INSTALL SWITCH: the server's admin chose one skin for every
       * install of this app. A read-time override: it is worn on each surface
       * that follows its install (no pick of its own), in place of whatever is
       * attached there; a surface that picked something keeps it, and nothing
       * stored changes, so switching it off brings each install's own back.
       */
      if (pick === undefined) {
        const chosen = (await settingsRepo(metaDb).get('skins.everyInstall'))[appKey];
        if (chosen !== undefined) {
          // The package's own manifest, from the store: one version of a package is every copy's document.
          let document: unknown = null;
          try {
            document = skinFiles === undefined ? null : (JSON.parse((await skinFiles.readFile(chosen.key, chosen.version, 'manifest.json')).toString('utf8')) as unknown);
          } catch {
            document = null;
          }
          if (document !== null && skinBlockOf(document) !== null) return { key: chosen.key, version: chosen.version, document, set: 'server' };
        }
      }
      // Ids sorted, rows fetched after: a sort carrying the manifests fails on MySQL (`inIdOrder`).
      const order = (
        await metaDb.db
          .selectFrom('adminium_manifest_attachments as a')
          .innerJoin('adminium_manifests as m', 'm.id', 'a.manifestId')
          .select('m.id')
          .where('a.attachedTo', '=', appKey)
          .where('a.hostInstall', '=', hostInstall)
          .where('a.disabledAt', 'is', null)
          .where('m.kind', '=', 'add-on')
          .where('m.status', '=', 'installed')
          .orderBy('a.createdAt', 'asc')
          .orderBy('m.manifestKey', 'asc')
          .execute()
      ).map((row) => row.id);
      const rows = order.length === 0 ? [] : inIdOrder(order, await metaDb.db.selectFrom('adminium_manifests').select(['id', 'manifestKey as key', 'version', 'manifest']).where('id', 'in', order).execute());
      const skins = rows.map((row) => ({ key: row.key, version: row.version, document: readJson<unknown>(row.manifest) })).filter((row) => skinBlockOf(row.document) !== null);
      /*
       * A surface that names a package wears it while it is attached to THIS
       * install and on; never another's in its place. One that names none
       * wears the install's: the shop's own choice ("Use on this shop",
       * `skins.installChoice`) while that package is attached and on here,
       * else the skin package attached first.
       */
      if (pick !== undefined) return skins.find((skin) => skin.key === pick) ?? null;
      const choice = (await settingsRepo(metaDb).get('skins.installChoice'))[hostInstall];
      return (choice === undefined ? undefined : skins.find((skin) => skin.key === choice)) ?? skins[0] ?? null;
    }

    /**
     * The preview a one-use ticket opened for a held skin of `appKey`: only on
     * the preview's own address, only with its cookie, only for that app's
     * customer side, and only while the operator is still checking the same
     * bytes. Null anywhere else, so a held skin is never served on the
     * install's own hosts.
     */
    async function skinPreviewOf(request: FastifyRequest | null, appKey: string): Promise<PreviewSession | null> {
      const reviews = opts.packageReviews;
      if (request === null || reviews === undefined || !reviews.on || opts.onPreviewHost?.(request) !== true) return null;
      const token = cookieOf(request, PREVIEW_COOKIE);
      if (token === null || token === '') return null;
      const session = await reviews.preview(token);
      return session !== null && session.appKey === appKey ? session : null;
    }

    /** The skin a staff preview of this address wears (a stored package, or a draft), or null. */
    /** The Designer's framed skin preview this request belongs to (on the preview's own address, by its cookie), or null. */
    function skinFrameOf(request: FastifyRequest): SkinFrame | null {
      if (opts.skinDrafts === undefined || opts.onSkinFrameHost?.(request) !== true) return null;
      return skinFrameOfCookies(opts.skinDrafts, request.headers.cookie);
    }

    /** The app's built-in looks, as the contract of the customer build served here lists them. */
    async function builtInLooks(appKey: string): Promise<readonly { id: string; name: string }[]> {
      const surface = allSurfaces().find((s) => s.appKey === appKey && s.side === 'customer');
      return surface === undefined ? [] : ((await servedContract(surface.root))?.contract.looks ?? []);
    }

    /** The skin packages installed here for this app, worn or not, by name: what a demo offers. */
    async function skinPackagesFor(appKey: string): Promise<{ key: string; version: string; name: string }[]> {
      if (opts.metaDb === undefined) return [];
      const rows = await opts.metaDb.db.selectFrom('adminium_manifests').select(['manifestKey as key', 'version', 'manifest']).where('kind', '=', 'add-on').where('status', '=', 'installed').execute();
      return rows
        .flatMap(({ key, version, manifest }) => {
          const document = readJson<{ name?: unknown }>(manifest);
          return skinBlockOf(document)?.of.app === appKey ? [{ key, version, name: typeof document.name === 'string' ? document.name : key }] : [];
        })
        .sort((a, b) => (a.name < b.name ? -1 : 1));
    }

    /** What a demo's visitor picked for this app's customer pages (`demo/looks.ts`), while this server offers it; else null. */
    async function demoPickOf(request: FastifyRequest, appKey: string): Promise<{ kind: 'look'; id: string } | { kind: 'skin'; claim: SkinClaim } | null> {
      const pick = opts.demo === true ? pickOf(request.headers.cookie) : null;
      if (pick === null || pick.appKey !== appKey) return null;
      if (pick.kind === 'look') return (await builtInLooks(appKey)).some((look) => look.id === pick.id) ? { kind: 'look', id: pick.id } : null;
      const pkg = (await skinPackagesFor(appKey)).find((one) => one.key === pick.id);
      return pkg === undefined ? null : { kind: 'skin', claim: { kind: 'pkg', key: pkg.key, version: pkg.version } };
    }

    /**
     * The built-in look the Designer's frame of this address wears while it copies it (`skins/drafts.ts`), or null.
     * Only that frame's own requests carry it, on the preview's address, and only a look the served contract lists.
     */
    async function frameLookOf(request: FastifyRequest, appKey: string, address: string): Promise<string | null> {
      const picked = await demoPickOf(request, appKey);
      if (picked !== null) return picked.kind === 'look' ? picked.id : null;
      const frame = skinFrameOf(request);
      const worn = frame?.look;
      if (frame === null || worn === undefined || frame.appKey !== appKey || frame.address !== address) return null;
      return (await builtInLooks(appKey)).some((look) => look.id === worn) ? worn : null;
    }

    async function claimedSkin(request: FastifyRequest, address: string, surfaceId: string): Promise<SkinClaim | null> {
      const picked = await demoPickOf(request, address.split('~')[0] as string);
      if (picked?.kind === 'skin') return picked.claim;
      // The Designer's frame of a skin session: the person's newest draft of this address, on every surface of it.
      const frame = skinFrameOf(request);
      if (frame !== null && frame.address === address) {
        const id = opts.skinDrafts?.latestOf(frame.sessionId, frame.address) ?? null;
        if (id !== null) return { kind: 'draft', id };
      }
      if (!app.hasDecorator('comingSoon')) return null;
      const claim = await app.comingSoon.previewSkinOf(request, address, surfaceId);
      // With the operator's review on, a draft is shown only on the preview's own address.
      if (claim?.kind === 'draft' && opts.packageReviews?.on === true && opts.onPreviewHost?.(request) !== true) return null;
      return claim;
    }

    async function skinStateFor(appKey: string, hostInstall: string | null, request: FastifyRequest | null = null, pick?: string | null, claim: SkinClaim | null = null) {
      const files = skinFiles;
      if (files === undefined) return null;
      // A built-in look worn for this run (`skins/dev-folder.ts`) is drawn bare: no skin, attached or claimed, over it.
      if (wornLookOf(appKey) !== null) return null;
      if (claim !== null) {
        // A staff preview wearing a skin in place of the address's own: a stored package, or a draft.
        let pkg: { key: string; version: string; document: unknown } | null = null;
        if (claim.kind === 'draft') pkg = opts.skinDrafts?.packageOf(claim.id, appKey) ?? null;
        else {
          try {
            pkg = { key: claim.key, version: claim.version, document: JSON.parse((await files.readFile(claim.key, claim.version, 'manifest.json')).toString('utf8')) as unknown };
          } catch {
            pkg = null;
          }
        }
        if (pkg !== null) {
          const surface = allSurfaces().find((s) => s.appKey === appKey && s.side === 'customer');
          const contract = surface === undefined ? null : await servedContract(surface.root);
          const verdict = await skinVerdict(files, pkg, appKey, contract);
          // A demo's pick is worn for hours, and its files keep under their pin as an attached skin's do.
          return verdict === null ? null : { pkg, verdict, held: null, preview: opts.demo !== true };
        }
      }
      // A folder `adminium skin preview` wears, read from disk: in place of anything attached, on its throwaway server only.
      const worn = devSkinPackage(appKey);
      if (worn !== null) {
        const surface = allSurfaces().find((s) => s.appKey === appKey && s.side === 'customer');
        const contract = surface === undefined ? null : await servedContract(surface.root);
        const verdict = await skinVerdict(files, worn, appKey, contract);
        return verdict === null ? null : { pkg: worn, verdict, held: null, preview: true };
      }
      const preview = await skinPreviewOf(request, appKey);
      let pkg = await skinPackageOf(appKey, hostInstall, pick);
      if (preview !== null) {
        // The held package in place of whatever is attached: what the shop would look like once it passes.
        try {
          pkg = { key: preview.key, version: preview.version, document: JSON.parse((await files.readFile(preview.key, preview.version, 'manifest.json')).toString('utf8')) as unknown };
        } catch {
          return null;
        }
      }
      if (pkg === null) return null;
      const surface = allSurfaces().find((s) => s.appKey === appKey && s.side === 'customer');
      const contract = surface === undefined ? null : await servedContract(surface.root);
      const verdict = await skinVerdict(files, pkg, appKey, contract);
      if (verdict === null) return null;
      const held = preview !== null ? null : ((await opts.packageReviews?.held('add-on', pkg.key, pkg.version)) ?? null);
      return { pkg, verdict, held, preview: preview !== null };
    }

    /** Where a customer config was asked for: a shop's own domain serves at `/`, a mount under `/apps/`. */
    function mountOf(settings: SurfaceSettings, appKey: string, slug: string | null, request: FastifyRequest): string {
      const mapped = domainMappingFor(settings, request.host, normalizeHost);
      return mapped !== null && mapped.appKey === appKey ? '/' : slug === null ? `/apps/${appKey}/customer/` : `/apps/${appKey}/${slug}/customer/`;
    }

    async function skinOf(settings: SurfaceSettings, appKey: string, hostInstall: string | null, slug: string | null, request: FastifyRequest, surface: CustomerSurface): Promise<SkinConfigEntry | null> {
      const claim = await claimedSkin(request, addressForMount(settings, appKey, slug), surface.id);
      const state = await skinStateFor(appKey, hostInstall, request, surface.skin, claim);
      // Held for the operator's check: the shop draws its own look until the check passes.
      if (state === null || !state.verdict.ok || state.held !== null) return null;
      const own = skinEntry(state.pkg, state.verdict, mountOf(settings, appKey, slug, request));
      // A skin somebody changed a word of: its data file is the one with their words in it.
      const edited = await editedSkinOf(settings, appKey, slug, state);
      const entry = edited === null ? own : { ...own, data: { path: edited.path, integrity: sriOf(edited.sha256) } };
      return (state.pkg as { set?: 'server' }).set === 'server' ? { ...entry, set: 'server' } : entry;
    }

    /** The skin's data with the words people changed for the install at this address, or null (`skins/words.ts`). */
    async function editedSkinOf(settings: SurfaceSettings, appKey: string, slug: string | null, state: { pkg: { key: string; version: string }; verdict: SkinVerdict }): Promise<EditedSkinData | null> {
      if (opts.metaDb === undefined || skinFiles === undefined) return null;
      const surface = allSurfaces().find((s) => s.appKey === appKey && s.side === 'customer');
      const contract = surface === undefined ? null : await servedContract(surface.root);
      if (contract === null) return null;
      const install = await installOfMount(opts.metaDb, settings, appKey, slug);
      const grant = install === null || install.slug === '' ? appKey : `${appKey}~${install.slug}`;
      return editedSkinData(opts.metaDb, skinFiles, state.pkg, state.verdict, contract.contract, grant);
    }
    app.decorate('skinStateFor', skinStateFor);
    app.decorate('demoChoices', {
      looks: async (appKey: string) => {
        const surface = allSurfaces().find((s) => s.appKey === appKey && s.side === 'customer');
        const contract = surface === undefined ? null : await servedContract(surface.root);
        const packages: DemoLook[] = [];
        for (const pkg of await skinPackagesFor(appKey)) {
          // Only one this build of the app can wear.
          const document = skinFiles === undefined ? null : await skinFiles.readFile(pkg.key, pkg.version, 'manifest.json').then((bytes) => JSON.parse(bytes.toString('utf8')) as unknown, () => null);
          const verdict = document === null || skinFiles === undefined ? null : await skinVerdict(skinFiles, { key: pkg.key, version: pkg.version, document }, appKey, contract);
          if (verdict?.ok === true) packages.push({ value: `skin.${pkg.key}`, name: pkg.name });
        }
        return [...(await builtInLooks(appKey)).map((look) => ({ value: `look.${look.id}`, name: look.name })), ...packages];
      },
      places: async () => {
        const out: DemoPlace[] = [];
        const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
        const names = opts.metaDb === undefined ? [] : await opts.metaDb.db.selectFrom('adminium_manifests').select(['manifestKey as key', 'manifest']).where('kind', '=', 'app').where('status', '=', 'installed').execute();
        for (const surface of allSurfaces()) {
          if (surface.side !== 'customer') continue;
          const row = names.find((one) => one.key === surface.appKey);
          const document = row === undefined ? {} : readJson<{ name?: unknown; description?: { fallback?: unknown } }>(row.manifest);
          const site = surface.site === true ? await publishedSite(dirname(surface.root)) : null;
          // A site nobody published is on line for nobody.
          if (surface.site === true && site === null) continue;
          const said = (key: string | undefined): string | null => {
            const word = site === null || key === undefined ? undefined : site.words[site.defaultLanguage]?.[key];
            return word === undefined ? null : plainText(word);
          };
          const home = site?.pages.find((page) => page.id === site.home);
          let spot: string | null = null;
          for (const { node, home: at } of site === null ? [] : nodesOf(site)) {
            if (spot === null && 'page' in at && at.page === site?.home && node.kind === 'picture' && typeof node.picture.src === 'string') spot = node.picture.src;
          }
          const staff = allSurfaces().find((one) => one.appKey === surface.appKey && one.side === 'staff');
          out.push({
            appKey: surface.appKey,
            name: said(site?.name) ?? (typeof document.name === 'string' ? document.name : surface.appKey),
            about: said(home?.description) ?? (site === null && typeof document.description?.fallback === 'string' ? document.description.fallback : null),
            href: `${surface.prefix}/`,
            host: primaryHostIn(settings.domains, surface.appKey) ?? null,
            picture: spot === null ? null : `/x/sites/api/${surface.appKey}/pictures/${spot}`,
            site: site !== null,
            staff: staff === undefined ? '/login' : `${staff.prefix}/`,
          });
        }
        return out.sort((a, b) => (a.name < b.name ? -1 : 1));
      },
    } satisfies DemoChoices);
    // The skin contract each app's served customer build speaks (or null): what a catalog skin's fit is judged by.
    app.decorate('servedSkinContractOf', async (appKey: string) => {
      const surface = allSurfaces().find((s) => s.appKey === appKey && s.side === 'customer');
      return surface === undefined ? null : ((await servedContract(surface.root))?.contract ?? null);
    });


    /**
     * THE PARTS OF THE APP, each on or off: a screen of a part is inside the
     * app's own bundle, so the app hides it. The server's own gate for what
     * such a screen reads is the roles, which lapse with the part.
     */
    async function partsOf(appKey: string, installId: string | null): Promise<{ modules?: Record<string, boolean> }> {
      if (opts.metaDb === undefined) return {};
      const all = await loadAppParts(opts.metaDb, [appKey]);
      // The mount's own install: a copy that is not there borrows no other copy's switches.
      const parts = partsOfOwner(all, appKey, { installId });
      if (parts === undefined || parts.modules === null) return {};
      return { modules: Object.fromEntries(parts.modules.defs.map((def) => [def.id, !parts.off.has(def.id)])) };
    }

    /**
     * WHAT THIS PERSON MAY DO with the app's own tables, and the app's roles
     * they hold — so the screens can leave out a button whose write the
     * server would refuse (a write-off, the practice's hours), and say whose
     * desk it is ("Clinic reception"). The grants are only read here: every
     * write is still checked by the data API, and a button shown by mistake
     * is refused there. A person's own grants are no secret to them.
     */
    async function accessOf(
      request: FastifyRequest,
      appKey: string,
      connectionId: string,
      tables: Record<string, string> | null,
      userId: string,
      /** Tables of the app's add-ons, by real name: listed under that name. */
      addOnTables: readonly string[] = [],
    ): Promise<{ tables: Record<string, ('read' | 'create' | 'update' | 'delete')[]>; roles: { slug: string; name: string }[] } | null> {
      const metaDb = opts.metaDb;
      if (metaDb === undefined || typeof request.can !== 'function') return null;
      const snapshot = await snapshotsRepo(metaDb).latest(connectionId);
      const model = snapshot?.schema as { tables?: { id?: string; name?: string }[] } | undefined;
      const ids = new Map((model?.tables ?? []).flatMap((t) => (typeof t.id === 'string' && typeof t.name === 'string' ? [[t.name, t.id] as const] : [])));
      const grants: Record<string, ('read' | 'create' | 'update' | 'delete')[]> = {};
      for (const [ref, name] of [...Object.entries(tables ?? {}), ...addOnTables.map((real) => [real, real] as const)]) {
        const id = ids.get(name);
        if (id === undefined) continue;
        const held: ('read' | 'create' | 'update' | 'delete')[] = [];
        for (const action of ['read', 'create', 'update', 'delete'] as const) {
          if (await request.can(`table:${connectionId}:${id}:${action}`)) held.push(action);
        }
        if (held.length > 0) grants[ref] = held;
      }
      // Each role under its name in the reader's language, while the owner has not renamed it.
      const locale = (await userPrefsRepo(metaDb).resolve(userId)).locale;
      const own = (await rolesRepo(metaDb).rolesForUser(userId)).filter((role) => role.appKey === appKey);
      const ownNames = await roleNamesFor(metaDb, own, locale);
      const roles = own.map((role) => ({ slug: role.slug, name: ownNames.get(role.id) ?? role.name }));
      return { tables: grants, roles };
    }

    /**
     * The app's staff-bound keys (a kiosk's) this person may use, by purpose:
     * only the ones bound to an app role they hold, of this app, on this
     * database. The key opens nothing without that same person's sign-in
     * alongside it (the public gate checks), so the token here is a handle,
     * not a credential on its own.
     */
    async function staffKeysFor(appKey: string, connectionId: string, userId: string): Promise<Record<string, string>> {
      const metaDb = opts.metaDb;
      const crypto = opts.crypto;
      if (metaDb === undefined || crypto === undefined) return {};
      // A role whose part of the app is off, or one waiting on a second factor the person has not set up, holds no kiosk key.
      const held = new Set((await heldRoles(metaDb, userId)).filter((role) => role.appKey === appKey).map((role) => role.slug));
      if (held.size === 0) return {};
      const keys = publicKeysRepo(metaDb);
      const out: Record<string, string> = {};
      for (const purpose of await keys.purposesByApp(appKey)) {
        if (purpose === CUSTOMER_KEY_PURPOSE) continue;
        const key = await keys.newestLiveByAppAndConnection(appKey, 'customer', connectionId, Date.now(), purpose);
        const binding = key === null ? null : keyStaffBinding(key);
        if (key === null || key.managedBy !== appKey || binding === null || binding.appKey !== appKey || !held.has(binding.roleSlug)) continue;
        out[purpose] = openPublishableKey(crypto, key.tokenEncrypted);
      }
      return out;
    }

    /**
     * The app's keys that open one row by a shared link (a handover page), by
     * purpose — for its public side, beside its own key. Such a key is bound
     * to no staff member and only reads; what it opens is the row whose
     * unguessable code the visitor brings in the link's fragment, so the key
     * is a handle, never the secret. A staff-bound key (a kiosk's) is never
     * here.
     */
    async function sharedLinkKeysFor(appKey: string, connectionId: string | null): Promise<Record<string, string>> {
      const metaDb = opts.metaDb;
      const crypto = opts.crypto;
      if (metaDb === undefined || crypto === undefined) return {};
      const keys = publicKeysRepo(metaDb);
      const out: Record<string, string> = {};
      for (const purpose of await keys.purposesByApp(appKey)) {
        if (purpose === CUSTOMER_KEY_PURPOSE) continue;
        const key =
          connectionId === null
            ? await keys.newestLiveByApp(appKey, 'customer', Date.now(), purpose)
            : await keys.newestLiveByAppAndConnection(appKey, 'customer', connectionId, Date.now(), purpose);
        if (key === null || key.managedBy !== appKey || keyStaffBinding(key) !== null || key.tokenEncrypted === null) continue;
        out[purpose] = openPublishableKey(crypto, key.tokenEncrypted);
      }
      return out;
    }

    /**
     * The app's own declared settings (a business type), with their defaults,
     * for both sides — the same values the settings page shows. Null for an
     * app that declares none, so its document is exactly what it always was.
     * A secret is never here: it is never stored in this table at all.
     */
    async function settingsOf(appKey: string, installId: string | null): Promise<Record<string, unknown> | null> {
      if (opts.metaDb === undefined || installId === null) return null;
      // One install's own settings: Kiln's business type is not Fernhill's.
      const row = await opts.metaDb.db
        .selectFrom('adminium_manifests')
        .select('manifest')
        .where('id', '=', installId)
        .where('manifestKey', '=', appKey)
        .where('kind', '=', 'app')
        .executeTakeFirst();
      if (row === undefined) return null;
      const declared = (readJson<Manifest | null>(row.manifest)?.settings ?? []).filter((s) => s.secret !== true);
      if (declared.length === 0) return null;
      return settingValuesWithDefaults(declared, await addOnSettingsRepo(opts.metaDb).valuesForInstall(installId));
    }

    /**
     * THE ADD-ONS THIS APP HAS, as its own screens need them: the ones attached
     * to it, switched on for it, and installed.
     *
     * The STAFF side gets each one's version and its `publicSettings` — the
     * settings its author marked for a browser (a letterhead, a tax label),
     * with their defaults — and never a `secret` one, even were a manifest to
     * list it (the validator already refuses that; this does not rely on it).
     *
     * The CUSTOMER side gets `{ present: true }` and nothing more. Its config
     * is PUBLIC — served with no sign-in, to anyone who asks — so a setting
     * there would be published: a studio's payment instructions scraped
     * beside its name is the raw material of a payment-diversion email. What a
     * signed-in client may read comes through a claimed read instead.
     *
     * Null when none is attached, so an app with no add-ons gets exactly the
     * document it always got.
     */
    async function addOnsOf(appKey: string, side: SurfaceSide, connectionId: string | null = null, hostInstall: string | null = null): Promise<Record<string, unknown> | null> {
      const metaDb = opts.metaDb;
      if (metaDb === undefined || hostInstall === null) return null;
      // Ids sorted, rows fetched after: a sort carrying the manifests fails on MySQL (`inIdOrder`).
      // The add-ons attached to THIS install of the app: another database's copy has its own.
      const order = (
        await metaDb.db
          .selectFrom('adminium_manifest_attachments as a')
          .innerJoin('adminium_manifests as m', 'm.id', 'a.manifestId')
          .select('m.id')
          .where('a.attachedTo', '=', appKey)
          .where('a.hostInstall', '=', hostInstall)
          .where('a.disabledAt', 'is', null)
          .where('m.kind', '=', 'add-on')
          .where('m.status', '=', 'installed')
          .orderBy('m.manifestKey', 'asc')
          .execute()
      ).map((row) => row.id);
      if (order.length === 0) return null;
      const rows = inIdOrder(
        order,
        await metaDb.db
          .selectFrom('adminium_manifests')
          .select(['id', 'manifestKey as key', 'version', 'manifest'])
          .where('id', 'in', order)
          .execute(),
      );
      if (rows.length === 0) return null;
      const out: Record<string, unknown> = {};
      for (const row of rows) {
        if (side === 'customer') {
          // Held for the operator's check: a visitor's page is not told of it, nor handed its keys.
          if ((await opts.packageReviews?.held('add-on', row.key, row.version)) != null) continue;
          const keys = await linkKeysOf(row.key, connectionId);
          out[row.key] = { present: true, ...(Object.keys(keys).length === 0 ? {} : { keys }) };
          continue;
        }
        const document = readJson<{
          settings?: Manifest['settings'];
          addOn?: { publicSettings?: string[] };
        } | null>(row.manifest);
        const declared = (document?.settings ?? []).filter((setting) => setting.secret !== true);
        const shown = new Set((document?.addOn?.publicSettings ?? []).filter((name) => declared.some((setting) => setting.key === name)));
        const values = settingValuesWithDefaults(declared, await addOnSettingsRepo(metaDb).valuesForInstall(row.id));
        // Its own tables as they are really named here, from its records: an app never builds a prefixed name itself.
        const tables = connectionId === null ? {} : await appTablesRepo(metaDb).realNames(connectionId, row.key);
        out[row.key] = {
          version: row.version,
          settings: Object.fromEntries(Object.entries(values).filter(([name]) => shown.has(name))),
          ...(Object.keys(tables).length === 0 ? {} : { tables }),
        };
      }
      return out;
    }

    /**
     * An add-on's own link key, by its purpose, for the app's public page: the
     * key that opens one row to whoever holds its link, and only reads. The
     * same kind of handle as the app's own publishable key — it opens nothing
     * without a row's link. Only a live key the add-on itself made, bound to
     * no staff, in this app's database.
     */
    async function linkKeysOf(addOnKey: string, connectionId: string | null): Promise<Record<string, string>> {
      const metaDb = opts.metaDb;
      const crypto = opts.crypto;
      if (metaDb === undefined || crypto === undefined || connectionId === null) return {};
      const keys = publicKeysRepo(metaDb);
      const at = Date.now();
      const here = new Set((await keys.listLiveDerived(connectionId, at)).map((key) => key.id));
      const out: Record<string, string> = {};
      for (const key of await keys.listManagedBy(addOnKey)) {
        if (key.revokedAt !== null || (key.expiresAt !== null && key.expiresAt <= at) || !here.has(key.id)) continue;
        if (!storedPageKey(key.kind) || key.purpose === CUSTOMER_KEY_PURPOSE || keyStaffBinding(key) !== null || key.tokenEncrypted === null) continue;
        out[key.purpose] = openPublishableKey(crypto, key.tokenEncrypted);
      }
      return out;
    }

    /**
     * Short name → real table, for an app whose tables Adminium named (a
     * prefix, or a rename). The app reads it at boot instead of the names it
     * was built with. Null when nothing is recorded, so an app installed
     * before the record gets exactly the document it always got.
     */
    async function tablesOf(connectionId: string | null, appKey: string): Promise<Record<string, string> | null> {
      if (connectionId === null || opts.metaDb === undefined) return null;
      const names = await appTablesRepo(opts.metaDb).realNames(connectionId, appKey);
      return Object.keys(names).length === 0 ? null : names;
    }


    /*
     * THE MAPPED-HOST LOCKDOWN, for every method and ahead of
     * the serve hook below.
     *
     * A customer's domain is the shop's own address. It used to serve the
     * admin sign-in pages and pass all of `/api/*`, so a customer could reach
     * the admin panel's login — and every admin route — on the shop's domain.
     * Now it serves the public API and that app's customer surface, and every
     * other path is a 404.
     *
     * A mapping to a surface this server does not serve (a deleted app, a
     * renamed one) used to fall back to the dashboard; it now answers 503, so
     * an operator's shop domain never shows the admin panel by accident.
     *
     * A mapped STAFF host keeps the dashboard's sign-in pages (that is how the
     * till signs in), and a bare `/login` there carries `next=/` so signing in
     * lands back on the till, not on a dashboard route painted over its URL.
     */
    app.addHook('onRequest', async (request, reply) => {
      const cache = app.surfaceSettings;
      if (cache === null) return;
      const known = allSurfaces();
      const settings = await cache.read();
      /*
       * A host mapped to the ADD-ON PAGES: `/` goes to its home page, the
       * pages and the doors they lead to are served by their own routes, and
       * everything else is refused as on a customer host. No app surface is
       * behind it, so nothing falls through to one, nor to the dashboard.
       */
      const pages = pagesMappingFor(settings, request.host, normalizeHost);
      if (pages !== null) {
        void reply.header('referrer-policy', 'no-referrer');
        const path = pathOf(request.url);
        if (path === '/' && (request.method === 'GET' || request.method === 'HEAD')) return reply.redirect(pages.home, 302);
        if (pagesHostAllows(path)) return;
        if (isDocumentNavigation(request) && !path.startsWith('/api/') && opts.metaDb !== undefined) {
          return sendNotFoundPage(opts.metaDb, request, reply);
        }
        throw new NotFoundError('Nothing is served at this address.');
      }
      const mapping = domainMappingFor(settings, request.host, normalizeHost);
      if (mapping === null) {
        // The address of an app that was uninstalled: its DNS still points here.
        const host = request.host === undefined ? '' : normalizeHost(request.host);
        const retired = Object.entries(settings.retired ?? {}).find(([mapped]) => normalizeHost(mapped) === host)?.[1];
        if (retired !== undefined) {
          throw new AppError(503, 'SURFACE_UNAVAILABLE', 'This address is set up for an app this server does not serve right now.', {
            appKey: retired.appKey,
            side: retired.side,
          });
        }
        return;
      }
      /*
       * NO REFERRER LEAVES A SURFACE. Its URLs can carry a person's own link
       * (a sign-in or a share token), and a click out of the page would hand
       * the whole address to whoever it links to. Set first, so a refusal
       * page carries it too.
       */
      void reply.header('referrer-policy', 'no-referrer');
      const surface = known.find((s) => s.appKey === mapping.appKey && s.side === mapping.side);
      const path = pathOf(request.url);
      if (surface === undefined) {
        throw new AppError(
          503,
          'SURFACE_UNAVAILABLE',
          'This address is set up for an app this server does not serve right now.',
          { appKey: mapping.appKey, side: mapping.side },
        );
      }
      if (mapping.side === 'customer') {
        if (!customerHostAllows(path, mapping.appKey)) {
          // A guest's browser gets the venue's plain page; an API call, the JSON envelope.
          if (isDocumentNavigation(request) && !path.startsWith('/api/') && opts.metaDb !== undefined) {
            return sendNotFoundPage(opts.metaDb, request, reply);
          }
          throw new NotFoundError('Nothing is served at this address.');
        }
        return;
      }
      if (path === '/login' && request.method === 'GET') {
        const query = new URLSearchParams(request.url.split('?')[1] ?? '');
        if (!query.has('next') && !query.has('returnTo')) {
          return reply.redirect('/login?next=%2F', 302);
        }
      }
    });

    /*
     * A HELD SKIN'S PREVIEW TICKET, spent: on the preview's own address only
     * (anywhere else it is no page), once. It sets the preview's cookie for
     * that app's customer side and sends the renderer on to its first page.
     * No session is read on that address but the preview user's, so whoever
     * opens it is a viewer with no role. Spent inside a frame (the operator's
     * admin page, another site), the cookie is made for that frame: a Lax one
     * is neither kept nor sent there, and `Partitioned` keeps it to frames
     * under that page.
     */
    app.addHook('onRequest', async (request, reply) => {
      if (request.method !== 'GET') return;
      const path = pathOf(request.url);
      if (!path.startsWith(`${PACKAGE_PREVIEW_PATH}/`)) return;
      const reviews = opts.packageReviews;
      const gone = () => reply.code(404).header('cache-control', 'no-store').send(errorEnvelope('NOT_FOUND', 'This preview link was used already, has expired, or is not one.', request.id));
      if (reviews === undefined || !reviews.on || opts.onPreviewHost?.(request) !== true) return gone();
      const ticket = path.slice(PACKAGE_PREVIEW_PATH.length + 1);
      if (!/^[A-Za-z0-9_-]{20,100}$/.test(ticket)) return gone();
      const opened = reviews.redeem(ticket);
      if (opened === null) return gone();
      const dest = request.headers['sec-fetch-dest'];
      const framed = dest === 'iframe' || dest === 'frame';
      // `None` needs `Secure`, which browsers allow on `localhost` over plain http too.
      const site = framed ? 'SameSite=None; Secure; Partitioned' : `SameSite=Lax${request.protocol === 'https' ? '; Secure' : ''}`;
      const maxAge = Math.max(1, Math.floor((opened.session.expiresAt - Date.now()) / 1000));
      return reply
        .code(303)
        .header('cache-control', 'no-store')
        .header('set-cookie', `${PREVIEW_COOKIE}=${opened.token}; Path=/apps/${opened.session.appKey}/; Max-Age=${String(maxAge)}; HttpOnly; ${site}`)
        .header('location', opened.session.path)
        .send();
    });

    /*
     * THE OPERATOR'S FRAME OF A HELD SKIN'S PREVIEW. The person who checks a
     * held package looks at it on the operator's own admin page
     * (`ADMINIUM_OPERATOR_ORIGIN`), another site from the preview's. So a page
     * of that app's customer side, asked on the preview's address with a
     * preview cookie that is still good, may also be framed by that one
     * origin. Nothing else there is: not the Designer's preview, not the staff
     * side, not a page asked without the cookie.
     */
    const operatorOrigin = opts.operatorOrigin ?? null;
    if (operatorOrigin !== null) {
      app.addHook('onSend', async (request, reply, payload) => {
        if (request.method !== 'GET' && request.method !== 'HEAD') return payload;
        const policy = reply.getHeader('content-security-policy');
        if (typeof policy !== 'string' || !/frame-ancestors [^;]*/.test(policy)) return payload;
        const customer = /^\/apps\/([a-z][a-z0-9-]{1,79})\/(?:([a-z0-9][a-z0-9-]{0,62})\/)?customer(?:\/|$)/.exec(pathOf(request.url));
        if (customer === null || customer[2] === 'staff' || customer[2] === 'customer') return payload;
        if ((await skinPreviewOf(request, customer[1]!)) === null) return payload;
        reply.header('content-security-policy', policy.replace(/frame-ancestors ([^;]*)/, (_all, list: string) => `frame-ancestors ${list.trim()} ${operatorOrigin}`));
        reply.removeHeader('x-frame-options');
        return payload;
      });
    }

    /*
     * A SHOP'S OWN SKIN FILES, before any page or SPA
     * fallback: `/apps/<key>/[<slug>/]customer/_skin/<pin>/<file>`, and
     * `/_skin/<pin>/<file>` on a host mapped to the shop. Anonymous (a shopper
     * has no session), and served only for the install the address belongs to,
     * while its skin is attached, switched on and passes the server's checks,
     * and only at the pin the config hands out. Typed by extension, never
     * sniffed, immutable under the pin; anything else is a 404.
     */
    app.addHook('onRequest', async (request, reply) => {
      if (request.method !== 'GET' && request.method !== 'HEAD') return;
      if (skinFiles === undefined) return;
      const path = pathOf(request.url);
      let appKey: string;
      let slug: string | null;
      let pin: string;
      let file: string;
      const mounted = /^\/apps\/([a-z][a-z0-9-]{1,79})\/(?:([a-z0-9][a-z0-9-]{0,62})\/)?customer\/_skin\/([0-9A-Za-z.+-]{1,96})\/(.{1,200})$/.exec(path);
      const rooted = mounted === null ? /^\/_skin\/([0-9A-Za-z.+-]{1,96})\/(.{1,200})$/.exec(path) : null;
      const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
      if (mounted !== null) {
        appKey = mounted[1]!;
        slug = mounted[2] ?? null;
        if (slug === 'staff' || slug === 'customer') return;
        pin = mounted[3]!;
        file = mounted[4]!;
      } else if (rooted !== null) {
        const mapping = domainMappingFor(settings, request.host, normalizeHost);
        // Only a shop's own domain has a skin folder at its root; anywhere else it is no page either.
        if (mapping === null || mapping.side !== 'customer') return reply.code(404).header('cache-control', 'no-store').send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id));
        appKey = mapping.appKey;
        slug = mapping.instance ?? null;
        pin = rooted[1]!;
        file = rooted[2]!;
      } else {
        // A skin folder address that doesn't parse (a `..`, an empty file) is a 404, never the shop's page.
        if (/^\/(?:apps\/[^/]+\/(?:[^/]+\/)?customer\/)?_skin(?:\/|$)/.test(path)) return reply.code(404).header('cache-control', 'no-store').send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id));
        return;
      }
      const missing = () => reply.code(404).header('cache-control', 'no-store').header('x-content-type-options', 'nosniff').send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id));
      const surface = allSurfaces().find((s) => s.appKey === appKey && s.side === 'customer');
      if (surface === undefined || opts.metaDb === undefined) return missing();
      if (slug !== null && connectionForMount(settings, appKey, slug) === null) return missing();
      if (await app.surfaceGate(surface, request, reply, slug)) return reply;
      const install = await installOfMount(opts.metaDb, settings, appKey, slug);
      // The skin of the surface this host serves: a file of another surface's package is no file here.
      const address = addressForMount(settings, appKey, slug);
      const surfaceId = surfaceIdForHost(settings, address, request.host, normalizeHost);
      const onSurface = surfaceId === null ? null : customerSurfaceOf(settings, address, surfaceId);
      if (onSurface === null) return missing();
      // A frame copying a built-in look wears no skin, so it is served no skin's files.
      if ((await frameLookOf(request, appKey, address)) !== null) return missing();
      const state = await skinStateFor(appKey, install?.id ?? null, request, onSurface.skin, await claimedSkin(request, address, onSurface.id));
      const type = skinContentType(file);
      if (state === null || !state.verdict.ok || state.held !== null || state.verdict.pin !== pin || type === null) return missing();
      if (state.verdict.files[file] === undefined) {
        // The data file with the words people changed, under the name the config gave it; nothing else of no package.
        const edited = /^skin\.[0-9]{1,12}\.json$/.test(file) ? await editedSkinOf(settings, appKey, slug, state) : null;
        if (edited === null || edited.path !== file) return missing();
        return reply
          .header('content-type', type)
          .header('x-content-type-options', 'nosniff')
          .header('cache-control', state.preview ? 'no-store' : 'public, max-age=31536000, immutable')
          .header('cross-origin-resource-policy', 'same-origin')
          .header('content-security-policy', "default-src 'none'; sandbox")
          .send(edited.bytes);
      }
      let bytes: Buffer;
      try {
        bytes = (await skinFiles.readVerifiedFile(state.pkg.key, state.pkg.version, file)).bytes;
      } catch {
        return missing();
      }
      return reply
        .header('content-type', type)
        .header('x-content-type-options', 'nosniff')
        // A preview's files are kept by nobody: the check may still refuse them.
        .header('cache-control', state.preview ? 'no-store' : 'public, max-age=31536000, immutable')
        .header('cross-origin-resource-policy', 'same-origin')
        .header('content-security-policy', "default-src 'none'; sandbox")
        .send(bytes);
    });

    /*
     * A SHOP'S OWN PAGES, before any page or SPA fallback:
     * `/apps/<key>/[<slug>/]customer/_pages/…`, and `/_pages/…` on a host
     * mapped to the shop (`landing/shop-pages.ts`). Anonymous, behind the
     * customer surface's own gate, and only for the install the address
     * belongs to; anything else is a 404.
     */
    app.addHook('onRequest', async (request, reply) => {
      if (request.method !== 'GET' && request.method !== 'HEAD') return;
      const path = pathOf(request.url);
      const mounted = /^\/apps\/([a-z][a-z0-9-]{1,79})\/(?:([a-z0-9][a-z0-9-]{0,62})\/)?customer\/_pages\/(.{1,200})$/.exec(path);
      const rooted = mounted === null ? /^\/_pages\/(.{1,200})$/.exec(path) : null;
      if (mounted === null && rooted === null) {
        if (/^\/(?:apps\/[^/]+\/(?:[^/]+\/)?customer\/)?_pages(?:\/|$)/.test(path)) return reply.code(404).header('cache-control', 'no-store').send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id));
        return;
      }
      const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
      let appKey: string;
      let slug: string | null;
      let rest: string;
      let base: string;
      if (mounted !== null) {
        appKey = mounted[1]!;
        slug = mounted[2] ?? null;
        if (slug === 'staff' || slug === 'customer') return;
        rest = mounted[3]!;
        base = `/apps/${appKey}/${slug === null ? '' : `${slug}/`}customer/${SHOP_PAGES_FOLDER}/`;
      } else {
        const mapping = domainMappingFor(settings, request.host, normalizeHost);
        // Only a shop's own domain has a pages folder at its root.
        if (mapping === null || mapping.side !== 'customer') return reply.code(404).header('cache-control', 'no-store').send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id));
        appKey = mapping.appKey;
        slug = mapping.instance ?? null;
        rest = rooted![1]!;
        base = `/${SHOP_PAGES_FOLDER}/`;
      }
      const missing = () => reply.code(404).header('cache-control', 'no-store').header('x-content-type-options', 'nosniff').send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id));
      const surface = allSurfaces().find((s) => s.appKey === appKey && s.side === 'customer');
      if (surface === undefined || opts.metaDb === undefined || !app.hasDecorator('shopPages')) return missing();
      const connectionId = connectionForMount(settings, appKey, slug);
      if (slug !== null && connectionId === null) return missing();
      if (await app.surfaceGate(surface, request, reply, slug)) return reply;
      /*
       * A SURFACE THAT KEEPS A VISITOR OUT answers its folder to nobody (from
       * 0.3.91): its config names no `pages`, and a read here carries no
       * customer session to judge (a picture never can), so the one same 404.
       */
      if (!showsPagesToAnyone(customerSurfaceForHost(settings, addressForMount(settings, appKey, slug), request.host, normalizeHost))) return missing();
      const install = await installOfMount(opts.metaDb, settings, appKey, slug);
      const bound = connectionId ?? (slug === null ? await installConnectionOf(opts.metaDb, appKey) : null);
      let named: string;
      try {
        named = decodeURIComponent(rest);
      } catch {
        return missing();
      }
      return app.shopPages.answer(request, reply, install === null ? null : { appKey, installId: install.id, connectionId: bound }, named, base);
    });

    app.addHook('onRequest', async (request, reply) => {
      if (request.method !== 'GET' && request.method !== 'HEAD') return;
      const path = pathOf(request.url);
      const hostSurface = await app.surfaceForHost(request);
      if (isHostReservedPath(path, hostSurface?.side ?? 'staff')) return;
      const surface = hostSurface;
      if (surface === null) return;
      // A host mapped to an instance answers as that instance's install.
      const hostMapping = domainMappingFor((await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS, request.host, normalizeHost);
      if (await app.surfaceGate(surface, request, reply, hostMapping?.instance ?? null)) return reply;
      /*
       * A mapped host serves the app at `/`, so its config lives at `/` too.
       * The app cannot work out which INSTANCE a host is for — it never sees
       * the mapping — so this is the only place that answer can come from.
       */
      if (path.startsWith(`/${WORDS_FOLDER}/`)) {
        const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
        const answered = await wordsReply(settings, surface.appKey, surface.side, domainMappingFor(settings, request.host, normalizeHost)?.instance ?? null, path.slice(1), request, reply);
        if (answered !== null) return answered;
      }
      if (path === '/surface-config.json') {
        const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
        const mapping = domainMappingFor(settings, request.host, normalizeHost);
        const doc = await configFor(
          settings,
          surface.appKey,
          surface.side,
          mapping?.instance ?? null,
          request,
        );
        if (doc !== null) {
          void reply.header('cache-control', 'no-store');
          return reply.send(doc);
        }
      }
      const file = surfaceFileFor(surface.root, path);
      if (file !== null) return sendOwnFile(request, reply, surface.root, file);
      return app.sendSurfaceIndex(request, reply, surface);
    });

    /*
     * EXTRA INSTANCES of an app, at `/apps/<appKey>/<slug>/<side>/…`.
     *
     * A HOOK, not registered routes, and for the same reason Host routing is a
     * hook: instances live in settings and an operator adds one in Studio. Routes
     * are fixed at boot, so registering them would make every new instance need a
     * restart — a setting that only takes effect after a deploy is one people
     * stop trusting.
     *
     * The slug sits BEFORE the side so it cannot collide with the app's own
     * routes; `staff` and `customer` are refused as slugs, which is what makes
     * this parse unambiguous rather than merely lucky.
     *
     * Assets are NOT re-served here. `index.html` references them absolutely
     * under the root mount (`/apps/<appKey>/<side>/assets/…`), which is already
     * served, so every instance shares one copy of the bundle — the whole point
     * of instances being a setting rather than a second build.
     */
    app.addHook('onRequest', async (request, reply) => {
      if (request.method !== 'GET' && request.method !== 'HEAD') return;
      const path = pathOf(request.url);
      const parsed = parseInstancePath(path);
      if (parsed === null) return;
      const surface = allSurfaces().find(
        (s) => s.appKey === parsed.appKey && s.side === parsed.side,
      );
      if (surface === undefined) return;

      const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
      const connectionId = connectionForMount(settings, parsed.appKey, parsed.slug);
      // An unknown slug is NOT this hook's request. Falling through leaves the
      // dashboard's own 404 to answer, which is what any other unknown path gets.
      if (connectionId === null) return;

      void reply.header('referrer-policy', 'no-referrer');
      if (await app.surfaceGate(surface, request, reply, parsed.slug)) return reply;

      const words = await wordsReply(settings, parsed.appKey, parsed.side, parsed.slug, parsed.rest, request, reply);
      if (words !== null) return words;
      if (parsed.rest === 'surface-config.json') {
        void reply.header('cache-control', 'no-store');
        const doc = await configFor(settings, parsed.appKey, parsed.side, parsed.slug, request);
        if (doc !== null) return reply.send(doc);
        return;
      }
      const file = surfaceFileFor(surface.root, `/${parsed.rest}`);
      if (file !== null) return sendOwnFile(request, reply, surface.root, file);
      return app.sendSurfaceIndex(request, reply, surface);
    });

    /*
     * INSTALLED APPS, at their own mount
     * `/apps/<appKey>/<side>/…`.
     *
     * A HOOK for the same reason the instance mount above is one, and here the
     * reason is sharper: routes are fixed at boot, and an install happens while
     * the server is running. Registered routes would make every install end in
     * "now restart your server", which is not an install.
     *
     * It runs AFTER the instance hook, so a slugged path has already been
     * claimed, and it yields to any boot-discovered surface holding the same
     * key — those own real routes, and a hook that answered first would shadow
     * them silently.
     *
     * Bytes are served with `sendFile` out of the pinned tree, not re-hashed
     * per request. The pin's job is the TOCTOU window between unpack and
     * install — `verifyTree` closes that before a single byte is parsed — and
     * re-hashing every asset on every request would put a full digest on the
     * hot path that the directory-backed source does not pay either. What is
     * served is what install verified.
     */
    if (installed !== null) {
      app.addHook('onRequest', async (request, reply) => {
        if (request.method !== 'GET' && request.method !== 'HEAD') return;
        const parsed = parseSurfacePath(pathOf(request.url));
        if (parsed === null) return;
        // A boot-discovered surface owns this mount: leave it to its routes.
        if (surfaces.some((s) => s.appKey === parsed.appKey && s.side === parsed.side)) return;
        const surface = installed
          .current()
          .find((s) => s.appKey === parsed.appKey && s.side === parsed.side);
        /*
         * INSTALLED, BUT NOTHING OF IT IS HERE. Falling through here
         * hands the request to the dashboard's SPA wildcard, which answers
         * `index.html` with **200** — so a wiped data volume looked exactly
         * like a working app that had navigated to its own 404, and the URL
         * appeared to succeed. `missing()` is the meta store's account of what
         * was installed, which is the only witness left once the files are
         * gone.
         *
         * 503, not 404: 404 says "no such app", and this app exists. The coded
         * envelope is deliberate and this hook invents no HTML fault page —
         * the server renders none anywhere else, and a page a person can read
         * belongs in the dashboard, where it can be localized. What is fixed
         * here is the lie in the status code.
         */
        if (surface === undefined) {
          if (installed.missing().some((ref) => ref.key === parsed.appKey)) {
            throw new AppError(
              503,
              'APP_FILES_MISSING',
              `The app "${parsed.appKey}" is installed but its files are not on this server, so it ` +
                'cannot be served. Install the same version again, or uninstall it.',
            );
          }
          // Not installed either: the dashboard's own 404 answers, exactly as
          // it does for any other unknown path.
          return;
        }

        void reply.header('referrer-policy', 'no-referrer');
        if (await app.surfaceGate(surface, request, reply)) return reply;

        // Under `adminium dev`: what an open screen polls to know it was rebuilt.
        if (parsed.rest === DEV_BUILD_FILE && opts.devBuild !== undefined) {
          void reply.header('cache-control', 'no-store');
          return reply.send({ build: opts.devBuild(parsed.appKey) });
        }

        if (parsed.rest.startsWith(`${WORDS_FOLDER}/`)) {
          const answered = await wordsReply((await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS, parsed.appKey, parsed.side, null, parsed.rest, request, reply);
          if (answered !== null) return answered;
        }
        if (parsed.rest === 'surface-config.json') {
          void reply.header('cache-control', 'no-store');
          const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
          const doc = await configFor(settings, parsed.appKey, parsed.side, null, request);
          if (doc !== null) return reply.send(doc);
          return;
        }

        const file = surfaceFileFor(surface.root, `/${parsed.rest}`);
        if (file !== null) return sendOwnFile(request, reply, surface.root, file);
        return app.sendSurfaceIndex(request, reply, surface);
      });
    }

    for (const surface of surfaces) {
      await app.register(async (scope) => {
        // A customer side is a public page; the staff side is the instance's own people's.
        tagRoutes(scope, surface.side === 'customer' ? 'public' : 'staff');
        scope.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
          void reply.header('referrer-policy', 'no-referrer');
          if (await app.surfaceGate(surface, request, reply)) return reply;
          if (opts.packed === undefined || (request.method !== 'GET' && request.method !== 'HEAD')) return;
          // Ahead of the static mount, for a file it would send: never what a route of its own answers.
          const file = surfaceFileFor(surface.root, pathOf(request.url).slice(surface.prefix.length));
          if (file === null || file === 'surface-config.json' || file.startsWith(`${WORDS_FOLDER}/`)) return;
          if (opts.packed.send(request, reply, surface.root, file)) return reply;
        });

        /*
         * Served-not-baked customer configuration. An EXACT route in the same
         * scope as the static mount: exact beats wildcard in the router, so it
         * shadows any `surface-config.json` a build might have left on disk.
         *
         * BOTH SIDES ARE SERVED, for opposite reasons. The customer document
         * carries a publishable key. The STAFF document carries no key — staff
         * reads through the operator's session by design — and exists to answer
         * the question that key was also silently answering: WHICH CONNECTION
         * this app reads. Unbound, a staff app infers "the only one serving",
         * which stops being true the moment an instance has two.
         *
         * The document is exactly as public as the bundle it configures: the
         * publishable key already ships inside a public JS file on every
         * standalone build (made it re-readable in Studio for that reason).
         * Serving it here is the same exposure with rotation made cheap —
         * rotate in Studio, reload the page, no rebuild — which is why the
         * reply is `no-store`.
         */
        const metaDb = opts.metaDb;
        const crypto = opts.crypto;
        /*
         * THROUGH `configFor`, like the other two mounts.
         *
         * This used to be a second implementation of the same document, and it
         * drifted the first time the document grew a field: the instance and
         * mapped-host paths served the app's name while this one — the plain
         * `/apps/<key>/<side>/` URL, the one almost every install actually uses
         * — did not. That is precisely the failure `configFor`'s own comment
         * describes, so there is now one builder and three callers.
         *
         * `null` from it means this server cannot answer (no meta store); the
         * missing-key case throws from inside, as it always did.
         */
        if (surface.side === 'staff' || (metaDb !== undefined && crypto !== undefined)) {
          scope.get(`${surface.prefix}/surface-config.json`, async (request, reply) => {
            const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
            const doc = await configFor(settings, surface.appKey, surface.side, null, request);
            if (doc === null) throw new NotFoundError('This surface has no configuration.', {
              appKey: surface.appKey,
            });
            void reply.header('cache-control', 'no-store');
            return doc;
          });
        }

        // The words people changed for the app, ahead of the static wildcard: one answer at every mount.
        if (opts.metaDb !== undefined) {
          scope.get(`${surface.prefix}/${WORDS_FOLDER}/*`, async (request, reply) => {
            const rest = pathOf(request.url).slice(surface.prefix.length + 1);
            const answered = await wordsReply((await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS, surface.appKey, surface.side, null, rest, request, reply);
            return answered ?? reply.code(404).header('cache-control', 'no-store').send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id));
          });
        }

        // The page itself, ahead of the static wildcard: it leaves by the one door like every other way to it.
        for (const path of [`${surface.prefix}/`, `${surface.prefix}/index.html`]) {
          scope.route({ method: ['GET', 'HEAD'], url: path, handler: (request, reply) => app.sendSurfaceIndex(request, reply, surface) });
        }

        await scope.register(fastifyStatic, {
          root: surface.root,
          prefix: `${surface.prefix}/`,
          // Only ONE registration may decorate `reply.sendFile`, and
          // plugins/static.ts owns it, dashboard or not. These serve through
          // the route handler instead.
          decorateReply: false,
          wildcard: true,
        });
      });

      app.log.info(
        { appKey: surface.appKey, side: surface.side, prefix: surface.prefix },
        'serving hosted app surface',
      );
    }
  },
  { name: 'adminium-surfaces', fastify: '5.x', dependencies: ['adminium-auth'] },
);
