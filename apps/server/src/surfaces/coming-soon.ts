// SPDX-License-Identifier: AGPL-3.0-only
/**
 * COMING SOON: a customer address its owner has not opened
 * yet. Each customer address (an install's customer side, or one of its
 * customer surfaces) is live, coming soon, or off; while coming soon, every
 * public door of it answers the engine's coming-soon page to a browser and a
 * 404 `SURFACE_COMING_SOON` envelope to anything else. The app's bundle is
 * not loaded: the page, and the legal notice and privacy texts it links
 * to, are drawn here from the legal-text store.
 *
 * ── WHICH DOORS ARE THE ADDRESS'S ──────────────────────────────────────────
 * Asked in the one `onRequest` hook of `trial/public-pages.ts`, after the
 * operator's hold and a trial's end (they win), and only while some address
 * is coming soon at all:
 *
 *  1. a host mapped to an install's customer side: everything it answers,
 *     `/x/…` included, but the doors that must keep working (below);
 *  2. `/apps/<key>/[<slug>/]customer/…` on any other host: that install, on
 *     the surface the host serves (surface one on an unmapped host);
 *  3. a pay page (`/pay/<token>`, `/pay/api/<token>…`): the install whose
 *     payable the link is for, on surface one, whatever host it is asked on.
 *     A checkout already begun (`/pay/api/back/…`) and the page's own files
 *     stay open.
 *
 * Never gated: the health checks, inbound payment webhooks, the mail door
 * (`/m/…`), mail-service notices, inbound mail, sign-in callbacks. An app,
 * side or surface switched off is left to what answers that today: off wins.
 * The public API asked from anywhere else (the staff host, another website)
 * only knows its address once its key resolves, so `routes/public` asks
 * {@link ComingSoonService.previewHolds} beside its audience check.
 *
 * ── THE STAFF PREVIEW ─────────────────────────────────────────────────────
 * A customer host serves no staff sign-in and no staff cookie
 * (`isHostReservedPath`), so the owner gets in with a one-use ticket from
 * Studio ("Preview the site", `POST …/customer-surfaces/:surface/preview`).
 * Spent at `<mount>/_preview/<ticket>` on the address's own host, it sets
 * `adminium_preview`: host-only, `HttpOnly`, `SameSite=Lax`, for that one
 * address and surface, at most four hours. Every request it rides on asks
 * again that the staff session it came from is live (sign-out ends it), that
 * its person is active and still holds `app:<address>:staff`. Nothing is
 * stored: ticket and cookie are signed with a key derived from the server's
 * secret. A ticket is spent once per process (kept until it would expire, two
 * minutes, as the held-skin preview's tickets are).
 *
 * Previewed pages carry a small bar: not live yet, orders placed are real
 * (they are allowed, and said). `<mount>/_preview/end` takes the cookie away.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { LocaleId } from '@adminium/i18n';
import { createServerI18n } from '@adminium/i18n/server';
import { parse as parseLegal } from '@adminium/legal-kit';
import { legalTextsRepo, MAIN_SURFACE, sessionsRepo, usersRepo, type LegalIdentity, type MetaDb } from '@adminium/meta';

import { sessionIdleMs } from '../auth/sessions.js';
import { deriveKey } from '../config/secrets.js';
import { errorEnvelope } from '../errors.js';
import { bcp47 } from '../i18n/bcp47.js';
import { loadOverrideMap, recipientLocale } from '../i18n/server-i18n.js';
import { installsOf } from '../installs/resolve.js';
import { identityOf, type IdentityDeps } from '../legal/identity.js';
import { legalInstallOf } from '../legal/store.js';
import type { OperatorHolds } from '../operator/holds.js';
import { installOfPayable } from '../payments/install-of.js';
import { linkForToken } from '../payments/links.js';
import {
  INBOUND_PREFIX,
  MAIL_DOOR_PREFIX,
  MAIL_NOTICE_PREFIX,
  negotiateLocale,
  OAUTH_CALLBACK,
  parseInstancePath,
  parseSurfacePath,
  PAY_PREFIX,
  PAYMENT_WEBHOOK_PREFIX,
} from '../plugins/surfaces.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import { normalizeHost } from '../security/csrf.js';
import { ANY_HOST_PATHS } from '../trial/operator-hosts.js';
import { addressOfInstall, anyComingSoon, customerSurfaceOf, surfaceIdForHost, type ComingSoon } from './customer-surfaces.js';
import { markPreviewing } from './preview-mark.js';
import { addressForMount, appNameOverrideOf, availabilityOf, connectionForMount, domainMappingFor, type SurfaceSettings } from './settings.js';
import { previewBarHtml, renderComingSoonLegal, renderComingSoonPage, type ComingSoonLink } from './unavailable-page.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** Coming-soon addresses and their staff preview (`surfaces/coming-soon.ts`). */
    comingSoon: ComingSoonService;
  }
}

/** The preview's cookie on a customer host. */
export const PREVIEW_COOKIE = 'adminium_preview';
/** How long a preview ticket may wait to be opened. */
export const PREVIEW_TICKET_MS = 2 * 60_000;
/** The longest a preview lasts; never past the staff session it came from. */
export const PREVIEW_MS = 4 * 60 * 60_000;
/** How long one cookie's checks are kept: the surface settings' own TTL. */
export const PREVIEW_CHECK_MS = 5_000;
/** The error code of every non-page answer of a coming-soon address. */
export const COMING_SOON_CODE = 'SURFACE_COMING_SOON';
/** The folder under an address's root its preview's doors live in. */
export const PREVIEW_FOLDER = '_preview';
/** The folder under an address's root the engine's legal pages live in. */
export const LEGAL_FOLDER = '_legal';
/** The legal pages a coming-soon address serves, by their path name. */
export const SOON_LEGAL_PAGES = { notice: 'legal_notice', privacy: 'privacy' } as const;

/** A customer address that is coming soon, as one request reaches it. */
export interface SoonTarget {
  appKey: string;
  /** `''` for the bare install. */
  slug: string;
  /** `<key>` or `<key>~<slug>`. */
  address: string;
  surfaceId: string;
  soon: ComingSoon;
  /** Where the address starts on this host: `/` on its own mapped host, else its mount (`/apps/<key>/…/customer/`). */
  root: string;
  /** The request's path under that root, without a leading slash; null for a door that has no root here (a pay page). */
  rest: string | null;
}

/** The path the router will read, without the query. */
function pathOf(url: string): string {
  return url.split('?')[0] ?? url;
}

function mountOf(appKey: string, slug: string): string {
  return `/apps/${appKey}/${slug === '' ? '' : `${slug}/`}customer/`;
}

/** Doors a coming-soon address never closes: services calling back, mail links, health checks. */
export function alwaysOpenWhileSoon(path: string): boolean {
  if (ANY_HOST_PATHS.has(path)) return true;
  if (path.startsWith(PAYMENT_WEBHOOK_PREFIX)) return true;
  if (path === MAIL_DOOR_PREFIX || path.startsWith(`${MAIL_DOOR_PREFIX}/`)) return true;
  if (path.startsWith(MAIL_NOTICE_PREFIX)) return true;
  if (path.startsWith(INBOUND_PREFIX)) return true;
  return OAUTH_CALLBACK.test(path);
}

/** Whether a path is a pay page's door at all. */
function isPayPath(path: string): boolean {
  return path === PAY_PREFIX || path.startsWith(`${PAY_PREFIX}/`);
}

/** The link token a pay page's path names, or null for a door of it that names none (its files, a checkout's return). */
export function payTokenOf(path: string): string | null {
  const parts = path.split('/').filter((part) => part !== '');
  if (parts[0] !== 'pay') return null;
  const token = parts[1] === 'api' ? parts[2] : parts[1];
  if (token === undefined || token === 'back' || token === 'assets' || token === 'api') return null;
  return token;
}

/**
 * The coming-soon address a request's host or path names (rules 1 and 2 of
 * the header), or null when it names none, or one that is not coming soon.
 */
export function soonTargetOf(settings: SurfaceSettings, host: string | undefined, path: string): SoonTarget | null {
  const mapping = domainMappingFor(settings, host, normalizeHost);
  // A host mapped to a staff side still serves customer mounts under `/apps/`: those are read below.
  if (mapping !== null && mapping.side === 'customer') {
    const appKey = mapping.appKey;
    const slug = mapping.instance ?? '';
    const address = addressForMount(settings, appKey, slug === '' ? null : slug);
    const surfaceId = surfaceIdForHost(settings, address, host, normalizeHost);
    if (surfaceId === null) return null;
    const surface = customerSurfaceOf(settings, address, surfaceId);
    if (surface?.soon === null || surface === null) return null;
    // Its own mount on its own host answers as the root does.
    const mounted = parseInstancePath(path) ?? parseSurfacePath(path);
    const rest = mounted !== null && mounted.appKey === appKey && mounted.side === 'customer' ? mounted.rest : path.replace(/^\/+/, '');
    return { appKey, slug, address, surfaceId, soon: surface.soon, root: '/', rest };
  }
  const instance = parseInstancePath(path);
  const own = instance === null ? parseSurfacePath(path) : null;
  const mounted = instance ?? own;
  if (mounted === null || mounted.side !== 'customer') return null;
  const slug = instance === null ? '' : instance.slug;
  // An instance nobody declared is no address: the request goes on to its usual 404.
  if (slug !== '' && connectionForMount(settings, mounted.appKey, slug) === null) return null;
  const address = addressForMount(settings, mounted.appKey, slug === '' ? null : slug);
  const surfaceId = surfaceIdForHost(settings, address, host, normalizeHost) ?? MAIN_SURFACE;
  const surface = customerSurfaceOf(settings, address, surfaceId);
  if (surface === null || surface.soon === null) return null;
  return { appKey: mounted.appKey, slug, address, surfaceId, soon: surface.soon, root: mountOf(mounted.appKey, slug), rest: mounted.rest };
}

/** A live (not coming soon) customer address a request names, for a skin's preview on it; null otherwise. */
export function liveTargetOf(settings: SurfaceSettings, host: string | undefined, path: string): Pick<SoonTarget, 'appKey' | 'slug' | 'address' | 'surfaceId' | 'root' | 'rest'> | null {
  const mapping = domainMappingFor(settings, host, normalizeHost);
  if (mapping !== null && mapping.side === 'customer') {
    const slug = mapping.instance ?? '';
    const address = addressForMount(settings, mapping.appKey, slug === '' ? null : slug);
    const surfaceId = surfaceIdForHost(settings, address, host, normalizeHost);
    if (surfaceId === null) return null;
    const surface = customerSurfaceOf(settings, address, surfaceId);
    if (surface === null || surface.soon !== null) return null;
    const mounted = parseInstancePath(path) ?? parseSurfacePath(path);
    const rest = mounted !== null && mounted.appKey === mapping.appKey && mounted.side === 'customer' ? mounted.rest : path.replace(/^\/+/, '');
    return { appKey: mapping.appKey, slug, address, surfaceId, root: '/', rest };
  }
  const instance = parseInstancePath(path);
  const mounted = instance ?? (instance === null ? parseSurfacePath(path) : null);
  if (mounted === null || mounted.side !== 'customer') return null;
  const slug = instance === null ? '' : instance.slug;
  if (slug !== '' && connectionForMount(settings, mounted.appKey, slug) === null) return null;
  const address = addressForMount(settings, mounted.appKey, slug === '' ? null : slug);
  const surfaceId = surfaceIdForHost(settings, address, host, normalizeHost) ?? MAIN_SURFACE;
  const surface = customerSurfaceOf(settings, address, surfaceId);
  if (surface === null || surface.soon !== null) return null;
  return { appKey: mounted.appKey, slug, address, surfaceId, root: mountOf(mounted.appKey, slug), rest: mounted.rest };
}

/* ───────────────────────────────────────────────── tickets and cookies */

/**
 * What a preview may wear in place of the address's own skin: a stored
 * package (`p`, `key@version`, read from the add-on store, so Studio's
 * "Preview on my shop" and an update's Preview need nothing kept), or a
 * draft (`d`, its id in the server's draft store: the Designer's skin).
 */
export type SkinClaim = { kind: 'pkg'; key: string; version: string } | { kind: 'draft'; id: string };

const SKIN_PKG_RE = /^([a-z][a-z0-9-]{1,79})@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const DRAFT_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** A skin claim as signed: `{ p: 'key@version' }` or `{ d: '<id>' }`. */
type SignedSkin = { p: string } | { d: string };

function skinOfSigned(sk: unknown): SkinClaim | null | undefined {
  if (sk === undefined) return undefined;
  if (typeof sk !== 'object' || sk === null) return null;
  const p = (sk as { p?: unknown }).p;
  const d = (sk as { d?: unknown }).d;
  if (typeof p === 'string' && d === undefined) {
    const m = SKIN_PKG_RE.exec(p);
    return m === null ? null : { kind: 'pkg', key: m[1] ?? '', version: m[2] ?? '' };
  }
  if (typeof d === 'string' && p === undefined) return DRAFT_ID_RE.test(d) ? { kind: 'draft', id: d } : null;
  return null;
}

function signedOfSkin(skin: SkinClaim): SignedSkin {
  return skin.kind === 'pkg' ? { p: `${skin.key}@${skin.version}` } : { d: skin.id };
}

interface PreviewClaims {
  /** `t` a ticket, `c` a cookie: one is never the other. */
  k: 't' | 'c';
  /** A skin worn in the preview, in place of the address's own. */
  sk?: SignedSkin;
  /** The staff session it came from. */
  s: string;
  u: string;
  a: string;
  v: string;
  /** The host it is for, normalized. */
  h: string;
  /** When it ends, ms. */
  e: number;
  n: string;
}

function b64url(bytes: Buffer | string): string {
  return Buffer.from(bytes).toString('base64url');
}

export function signClaims(key: Buffer, claims: PreviewClaims): string {
  const body = b64url(JSON.stringify(claims));
  return `${body}.${b64url(createHmac('sha256', key).update(body).digest())}`;
}

/** The claims of a token this server signed, or null for anything else (forged, cut, another server's). */
export function readClaims(key: Buffer, token: string): PreviewClaims | null {
  if (token.length > 2048) return null;
  const at = token.indexOf('.');
  if (at <= 0) return null;
  const body = token.slice(0, at);
  const given = Buffer.from(token.slice(at + 1), 'base64url');
  const want = createHmac('sha256', key).update(body).digest();
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<PreviewClaims>;
    const strings = [claims.s, claims.u, claims.a, claims.v, claims.h, claims.n];
    if ((claims.k !== 't' && claims.k !== 'c') || strings.some((one) => typeof one !== 'string') || typeof claims.e !== 'number') return null;
    if (skinOfSigned(claims.sk) === null) return null;
    return claims as PreviewClaims;
  } catch {
    return null;
  }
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

/** A browser opening a page, as opposed to a script, a stylesheet or a `fetch`. */
function wantsPage(request: FastifyRequest): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  const mode = request.headers['sec-fetch-mode'];
  if (typeof mode === 'string') return mode === 'navigate';
  const accept = request.headers.accept;
  return typeof accept === 'string' && accept.includes('text/html');
}

/* ──────────────────────────────────────────────────────────── service */

export interface ComingSoonDeps {
  meta: MetaDb | null;
  /** The server's secret: the preview's signing key is derived from it. */
  secret: string;
  /** The operator's holds: the workspace logo the page shows (as the hidden page does). */
  holds: OperatorHolds | null;
  now?: () => number;
}

export interface PreviewTicketInput {
  sessionId: string;
  userId: string;
  address: string;
  surfaceId: string;
  /** The host the ticket will be spent on. */
  host: string;
  /** A skin the preview wears. With one, a live address may be previewed too. */
  skin?: SkinClaim;
}

export interface ComingSoonService {
  /** Late wiring from compose: an install's own database, for the business's name in its settings. */
  attach(deps: Pick<IdentityDeps, 'dataFor'>): void;
  /** A one-use ticket for a staff preview of one address, spent on `host`. */
  issueTicket(input: PreviewTicketInput): { ticket: string; expiresAt: number };
  /** Whether the request carries a live preview of this address and surface, on its own host. */
  previewHolds(request: FastifyRequest, address: string, surfaceId: string): Promise<boolean>;
  /** The skin a live preview of this address and surface wears, or null. */
  previewSkinOf(request: FastifyRequest, address: string, surfaceId: string): Promise<SkinClaim | null>;
  /**
   * The gate, from the public pages' `onRequest` hook: answers the request
   * (and returns the reply) when it is for a coming-soon address and no
   * preview of it; otherwise null, and the request goes on.
   */
  gate(app: FastifyInstance, request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | null>;
}

export function createComingSoon(deps: ComingSoonDeps): ComingSoonService {
  const now = deps.now ?? Date.now;
  const meta = deps.meta;
  const key = deps.secret === '' ? null : deriveKey(deps.secret, 'adminium:coming-soon-preview:v1', 'adminium:coming-soon-preview');
  let dataFor: IdentityDeps['dataFor'];
  /** Tickets spent, by nonce, until they would have expired. */
  const spent = new Map<string, number>();
  /** One cookie's verdict, briefly. */
  const checked = new Map<string, { ok: boolean; until: number }>();

  /** The person and session a token speaks for are still who may preview this address. */
  async function stillAllowed(claims: PreviewClaims): Promise<boolean> {
    if (meta === null) return false;
    const at = now();
    const session = await sessionsRepo(meta).findById(claims.s);
    if (session === null || session.revokedAt !== null || session.userId !== claims.u) return false;
    if (at >= Number(session.expiresAt) || at >= Number(session.lastSeenAt) + sessionIdleMs(session)) return false;
    const user = await usersRepo(meta).findById(claims.u);
    if (user === null || user.status !== 'active') return false;
    const set = await resolvePermissionSet(meta, { kind: 'user', id: user.id, label: user.name });
    return permissionSetAllows(set, `app:${claims.a}:staff`);
  }

  async function cookieClaims(request: FastifyRequest): Promise<PreviewClaims | null> {
    if (key === null) return null;
    const token = cookieOf(request, PREVIEW_COOKIE);
    if (token === null || token === '') return null;
    const claims = readClaims(key, token);
    if (claims === null || claims.k !== 'c' || claims.e <= now()) return null;
    if (request.host === undefined || claims.h !== normalizeHost(request.host)) return null;
    const memo = checked.get(token);
    if (memo !== undefined && memo.until > now()) return memo.ok ? claims : null;
    const ok = await stillAllowed(claims).catch(() => false);
    if (checked.size > 1000) checked.clear();
    checked.set(token, { ok, until: now() + PREVIEW_CHECK_MS });
    return ok ? claims : null;
  }

  async function previewHolds(request: FastifyRequest, address: string, surfaceId: string): Promise<boolean> {
    const claims = await cookieClaims(request);
    return claims !== null && claims.a === address && claims.v === surfaceId;
  }

  async function previewSkinOf(request: FastifyRequest, address: string, surfaceId: string): Promise<SkinClaim | null> {
    const claims = await cookieClaims(request);
    if (claims === null || claims.a !== address || claims.v !== surfaceId) return null;
    return skinOfSigned(claims.sk) ?? null;
  }

  /** The reader's language: their browser's, else the workspace's. */
  async function readerI18n(request: FastifyRequest) {
    const locale = negotiateLocale(request.headers['accept-language']) ?? ((meta === null ? 'en_US' : await recipientLocale(meta, null)) as LocaleId);
    const i18n = await createServerI18n({ locale, ...(meta === null ? {} : { overrides: await loadOverrideMap(meta, locale) }) });
    return { locale, lang: bcp47(locale), t: (k: string, fallback: string, args?: Record<string, unknown>) => i18n.t(k, { defaultValue: fallback, ...args }) };
  }

  /** The install's business, its legal texts and what the page links to. */
  async function contentOf(settings: SurfaceSettings, target: SoonTarget) {
    const installId = settings.installs?.[target.address]?.id ?? null;
    const found = meta === null || installId === null ? null : await installsOf(meta).findById(installId).catch(() => null);
    const install = found === null ? null : legalInstallOf(found);
    const identity = install === null || meta === null ? null : await identityOf({ meta, dataFor }, install).catch(() => null);
    const source = install === null || meta === null ? null : await legalTextsRepo(meta).sourceOfInstall(install.id).catch(() => null);
    const latest = source === null || meta === null ? null : await legalTextsRepo(meta).latest(source.scope).catch(() => null);
    const texts = new Map((latest?.texts ?? []).filter((text) => text.body.trim() !== '').map((text) => [text.kind, text.body]));
    const name = identity?.identity.name?.trim() || appNameOverrideOf(settings, target.address) || install?.name || null;
    return { identity: identity?.identity ?? null, texts, name };
  }

  function legalLinks(texts: ReadonlyMap<string, string>, root: string, t: (k: string, f: string) => string): ComingSoonLink[] {
    const links: ComingSoonLink[] = [];
    if (texts.has(SOON_LEGAL_PAGES.notice)) links.push({ href: `${root}${LEGAL_FOLDER}/notice`, label: t('studio:surfacePages.comingSoon.legalNotice', 'Legal notice') });
    if (texts.has(SOON_LEGAL_PAGES.privacy)) links.push({ href: `${root}${LEGAL_FOLDER}/privacy`, label: t('studio:surfacePages.comingSoon.privacy', 'Privacy') });
    return links;
  }

  function identityLines(identity: LegalIdentity | null, t: (k: string, f: string, a?: Record<string, unknown>) => string): string[] {
    if (identity === null) return [];
    const lines: string[] = [];
    if (identity.name !== undefined) lines.push(identity.name);
    for (const line of (identity.address ?? '').split('\n')) if (line.trim() !== '') lines.push(line.trim());
    if (identity.representative !== undefined) lines.push(t('studio:surfacePages.comingSoon.representative', 'Represented by {name}', { name: identity.representative }));
    if (identity.email !== undefined) lines.push(t('studio:surfacePages.comingSoon.email', 'E-mail: {value}', { value: identity.email }));
    if (identity.phone !== undefined) lines.push(t('studio:surfacePages.comingSoon.phone', 'Phone: {value}', { value: identity.phone }));
    if (identity.vatId !== undefined) lines.push(t('studio:surfacePages.comingSoon.vatId', 'VAT ID: {value}', { value: identity.vatId }));
    if (identity.register !== undefined) lines.push(t('studio:surfacePages.comingSoon.register', 'Register: {value}', { value: identity.register }));
    return lines;
  }

  async function workspaceLogo(): Promise<string | null> {
    const logo = deps.holds === null ? null : await deps.holds.logo().catch(() => null);
    return logo === null ? null : `data:${logo.mime};base64,${logo.bytes.toString('base64')}`;
  }

  /** What a coming-soon address answers a request that has no preview of it. */
  async function answer(settings: SurfaceSettings, request: FastifyRequest, reply: FastifyReply, target: SoonTarget): Promise<FastifyReply> {
    void reply.header('cache-control', 'no-store').header('x-robots-tag', 'noindex').header('referrer-policy', 'no-referrer');
    const rest = target.rest ?? '';
    if (target.root === '/' && rest === 'robots.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
      return reply.code(200).type('text/plain; charset=utf-8').send(request.method === 'HEAD' ? '' : 'User-agent: *\nDisallow: /\n');
    }
    if (!wantsPage(request) || meta === null || pathOf(request.url).startsWith('/api/')) {
      return reply.code(404).send(errorEnvelope(COMING_SOON_CODE, 'This address is not open yet.', request.id));
    }
    const { lang, t } = await readerI18n(request);
    const content = await contentOf(settings, target);
    const root = target.rest === null ? null : target.root;
    const links = root === null ? [] : legalLinks(content.texts, root, t);
    const legal = /^_legal\/(notice|privacy)\/?$/.exec(rest);
    const which = legal === null ? null : (legal[1] as keyof typeof SOON_LEGAL_PAGES);
    // A text not published (yet) is no page of its own: the address's page answers, as for any other path.
    const body = which === null ? undefined : content.texts.get(SOON_LEGAL_PAGES[which]);
    let html: string;
    if (root !== null && which !== null && body !== undefined) {
      html = renderComingSoonLegal({
        heading: which === 'notice' ? t('studio:surfacePages.comingSoon.legalNotice', 'Legal notice') : t('studio:surfacePages.comingSoon.privacy', 'Privacy'),
        identity: which === 'notice' ? identityLines(content.identity, t) : [],
        blocks: parseLegal(body),
        back: root,
        links,
        lang,
        t,
      });
    } else {
      let opensOn: string | null = null;
      if (target.soon.opensOn !== null) {
        try {
          opensOn = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${target.soon.opensOn}T00:00:00Z`));
        } catch {
          opensOn = target.soon.opensOn;
        }
      }
      html = renderComingSoonPage({ businessName: content.name, logo: await workspaceLogo(), message: target.soon.message, opensOn, links, lang, t });
    }
    return reply.code(200).type('text/html; charset=utf-8').send(request.method === 'HEAD' ? '' : html);
  }

  /** Spends a ticket at `<root>_preview/<ticket>`: the cookie, then the address's root. */
  async function redeem(request: FastifyRequest, reply: FastifyReply, target: Pick<SoonTarget, 'address' | 'surfaceId' | 'root'>, ticket: string, live = false): Promise<FastifyReply | null> {
    if (key === null || request.method !== 'GET') return null;
    const claims = readClaims(key, ticket);
    // A live address is previewed only wearing a skin: a ticket without one opens nothing there.
    if (live && claims?.sk === undefined) return null;
    const at = now();
    for (const [nonce, until] of spent) if (until <= at) spent.delete(nonce);
    if (claims === null || claims.k !== 't' || claims.e <= at || spent.has(claims.n)) return null;
    // Spent before anything else is asked: a ticket opens one preview, however it ends.
    spent.set(claims.n, claims.e);
    if (claims.a !== target.address || claims.v !== target.surfaceId || request.host === undefined || claims.h !== normalizeHost(request.host)) return null;
    if (!(await stillAllowed(claims).catch(() => false))) return null;
    const session = meta === null ? null : await sessionsRepo(meta).findById(claims.s);
    const ends = Math.min(at + PREVIEW_MS, session === null ? at : Number(session.expiresAt));
    const cookie = signClaims(key, { ...claims, k: 'c', e: ends, n: randomBytes(12).toString('base64url') });
    const secure = request.protocol === 'https' ? '; Secure' : '';
    const maxAge = Math.max(1, Math.floor((ends - at) / 1000));
    return reply
      .code(303)
      .header('cache-control', 'no-store')
      .header('referrer-policy', 'no-referrer')
      .header('set-cookie', `${PREVIEW_COOKIE}=${cookie}; Path=/; Max-Age=${String(maxAge)}; HttpOnly; SameSite=Lax${secure}`)
      .header('location', target.root)
      .send();
  }

  return {
    attach(more) {
      dataFor = more.dataFor;
    },
    issueTicket(input) {
      if (key === null) throw new Error('a preview ticket needs the server secret');
      const expiresAt = now() + PREVIEW_TICKET_MS;
      const ticket = signClaims(key, { k: 't', s: input.sessionId, u: input.userId, a: input.address, v: input.surfaceId, h: normalizeHost(input.host), e: expiresAt, n: randomBytes(16).toString('base64url'), ...(input.skin === undefined ? {} : { sk: signedOfSkin(input.skin) }) });
      return { ticket, expiresAt };
    },
    previewHolds,
    previewSkinOf,
    async gate(app, request, reply) {
      const cache = app.hasDecorator('surfaceSettings') ? app.surfaceSettings : null;
      if (cache === null || cache === undefined) return null;
      const settings = await cache.read();
      const path = pathOf(request.url);
      // A live address is previewed only to try a skin on it: its preview door, and the bar on its pages.
      const live = liveTargetOf(settings, request.host, path);
      if (live !== null && availabilityOf(settings, live.address, 'customer') === 'ok') {
        const rest = live.rest ?? '';
        if (rest === `${PREVIEW_FOLDER}/end`) {
          return reply.code(303).header('cache-control', 'no-store').header('set-cookie', `${PREVIEW_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${request.protocol === 'https' ? '; Secure' : ''}`).header('location', live.root).send();
        }
        if (rest.startsWith(`${PREVIEW_FOLDER}/`)) {
          const spentHere = await redeem(request, reply, live, rest.slice(PREVIEW_FOLDER.length + 1), true);
          // A ticket that doesn't open is no preview: the address as anyone sees it.
          return spentHere ?? reply.code(303).header('cache-control', 'no-store').header('location', live.root).send();
        }
        if (wantsPage(request) && (await previewSkinOf(request, live.address, live.surfaceId)) !== null) {
          const { t } = await readerI18n(request);
          markPreviewing(request, previewBarHtml({ end: `${live.root}${PREVIEW_FOLDER}/end`, t }));
        }
        // Everything else of a live host goes on to the rules below (a pay page is its link's install's).
      }
      if (!anyComingSoon(settings)) return null;
      if (alwaysOpenWhileSoon(path)) return null;
      let target: SoonTarget | null = null;
      if (isPayPath(path)) {
        // Rule 3: a pay page is its link's install's, whatever host it is asked on.
        const token = payTokenOf(path);
        if (token === null || meta === null) return null;
        const link = await linkForToken(meta, token).catch(() => null);
        // A staff test payment's link is staff's own: it works on every install, open or not.
        if (link?.mode === 'test') return null;
        const installId = link === null ? null : await installOfPayable(meta, link.payable).catch(() => null);
        const address = installId === null ? null : addressOfInstall(settings, installId);
        const surface = address === null ? null : customerSurfaceOf(settings, address, MAIN_SURFACE);
        if (address === null || surface?.soon === null || surface === null) return null;
        const at = address.indexOf('~');
        target = { appKey: at === -1 ? address : address.slice(0, at), slug: at === -1 ? '' : address.slice(at + 1), address, surfaceId: MAIN_SURFACE, soon: surface.soon, root: '/', rest: null };
      } else {
        target = soonTargetOf(settings, request.host, path);
      }
      if (target === null) return null;
      // Switched off (the app, its customer side) is answered by what answers it today: off wins.
      if (availabilityOf(settings, target.address, 'customer') !== 'ok') return null;
      const rest = target.rest ?? '';
      if (target.rest !== null && rest.startsWith(`${PREVIEW_FOLDER}/`)) {
        const what = rest.slice(PREVIEW_FOLDER.length + 1);
        if (what === 'end') {
          return reply
            .code(303)
            .header('cache-control', 'no-store')
            .header('set-cookie', `${PREVIEW_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${request.protocol === 'https' ? '; Secure' : ''}`)
            .header('location', target.root)
            .send();
        }
        const spentHere = await redeem(request, reply, target, what);
        if (spentHere !== null) return spentHere;
        return answer(settings, request, reply, { ...target, rest: '' });
      }
      if (target.rest !== null && (rest === LEGAL_FOLDER || rest.startsWith(`${LEGAL_FOLDER}/`))) return answer(settings, request, reply, target);
      if (await previewHolds(request, target.address, target.surfaceId)) {
        // The bar goes on page loads only: the words are read once, never for a script or a picture.
        if (wantsPage(request)) {
          const { t } = await readerI18n(request);
          markPreviewing(request, previewBarHtml({ end: `${target.root}${PREVIEW_FOLDER}/end`, t }));
        }
        return null;
      }
      return answer(settings, request, reply, target);
    },
  };
}

/** For a server with no store and no secret: nothing is ever coming soon to it, and no ticket can be made. */
export const NO_COMING_SOON: ComingSoonService = {
  attach: () => undefined,
  issueTicket: () => {
    throw new Error('this server keeps no coming-soon addresses');
  },
  previewHolds: async () => false,
  previewSkinOf: async () => null,
  gate: async () => null,
};
