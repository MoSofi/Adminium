// SPDX-License-Identifier: MIT
/**
 * `core` plugin: cookie support (signed with ADMINIUM_SECRET), the same-origin
 * CORS default — no CORS headers are emitted unless ADMINIUM_CORS_ORIGINS opts
 * specific origins in — plus the -item-5 security headers (@fastify/helmet)
 * and the rate limiter (@fastify/rate-limit). Request-id, redaction, and the
 * error envelope live in `app.ts` because they attach at instance creation.
 *
 * ─── Rate limiting ────────────────────────────────────────────────────────────
 *
 * The limiter is registered `global: false` and attached per route by an
 * `onRoute` hook added HERE, before @fastify/rate-limit registers its own, so
 * this table stays the single owner of the limits ("Limits are constants in
 * `apps/server/src/plugins/core.ts` (`RATE_BUCKETS`)").
 *
 * A route lands in a bucket one of two ways:
 *
 *  1. It DECLARES one — `config.rateLimitBucket`, the marker the
 *     credential-facing routes already carry (routes/auth, routes/setup,
 *     routes/auth/desktop-session, routes/search). A declaration always wins.
 *  2. {@link AUTO_BUCKETS} matches its method + url, and everything else under
 *     `/api/` falls back to the general `api` bucket.
 *
 * Rule 2 exists because the buckets asks for beyond the auth doors —
 * widget-data, exports/imports, LLM, file bytes, and the general default —
 * span eleven route groups that are CONDITIONALLY registered (LLM needs a
 * provider, imports need storage, desktop needs `ADMINIUM_RUNTIME=desktop`).
 * The declaration gate only fires for routes registered in THAT boot, so a
 * marker typo in a feature nobody enabled locally is invisible until a
 * customer enables it. A url table in this file is checked on every boot of
 * every shape, and keeps the limits readable as one list.
 *
 * `global: false` stays: turning it on would bucket the `@fastify/static`
 * wildcard and every SPA asset, so the general default is applied by the same
 * `onRoute` hook, gated on `route.url.startsWith('/api/')`.
 *
 * TWO ROUTES ARE EXEMPT ON PURPOSE — `GET /api/v1/events` (SSE) and `GET /ws`.
 * The limiter is an `onRequest` hook, so it fires on the UPGRADE, not on
 * traffic: a network flap or a laptop wake reconnects every open tab at once
 * and would 429 a client out of realtime entirely, for the whole window, for
 * doing nothing wrong.
 *
 * Buckets are FIXED-WINDOW counters in one shared in-memory map ("the
 * in-memory store — single-process: droplet, self-host, and Electron all run
 * one instance"). The store is shared across ROUTES, not just requests, and
 * keys are `<bucket>:<subject>`: `/auth/login`, `/auth/2fa/verify`,
 * `/setup/super-admin` and `/auth/desktop-session` all draw down the same five
 * tries per minute per address — per-route counters would hand an attacker one
 * budget per door.
 *
 * The SUBJECT is per bucket (`keyBy`). The auth doors key by ip and must keep
 * doing so: they are unauthenticated by nature, and per-ip keying is what
 * guarantees a LAN peer hammering `/auth/desktop-session` can never lock the
 * loopback exchange out. Everything else keys by PRINCIPAL — api key, else
 * session user, else ip — because those routes are authenticated and one
 * shared office NAT should not be one budget.
 *
 * THE IP FALLBACK IS A REAL BEHAVIOUR CHANGE and worth stating: `GET /branding`,
 * `GET /branding/logo`, pre-login `/auth/*` and `/setup/*` are deliberately
 * public, so every signed-out visitor behind one NAT now shares one `api`
 * budget for the sign-in screen. 300/min is picked with that in mind: a cold
 * sign-in page costs a handful of requests, so 300 leaves room for a large
 * office to sign in simultaneously while still bounding an anonymous flood.
 *
 * NOT DONE, deliberately: the `adminium_settings.security` override mentions.
 * There is no `security.*` settings namespace — `PUT /settings/security` is a
 * route name whose fields map to `auth.*` — so an override would mean inventing
 * new registry keys, and `corePlugin` composes before any meta store exists and
 * has no meta handle to read them with. The buckets are the value; making them
 * editable is a separate wave with a settings surface behind it.
 *
 * A limit hit throws the SAME `RateLimitedError` handlers would throw, so the
 * 429 rides the one envelope (`details: { bucket, limit, resetAt }`) and the
 * plugin's own `retry-after` / `x-ratelimit-*` headers survive on the reply
 * the global error handler sends.
 *
 * ─── CSRF ─────────────────────────────────────────────────────────────────────
 *
 * The verifier is a `preValidation` hook installed here; the decision itself
 * lives in `security/csrf.ts`, which is where the reasoning is written down.
 *
 * `preValidation` and NOT `onRequest`: this plugin registers FIRST (app.ts),
 * before `authPlugin`, so at `onRequest` time `request.user`, `request.session`
 * and `request.apiKey` are all still null — an `onRequest` hook here would see
 * every request as anonymous and check nothing. Instance-level `preValidation`
 * runs after every `onRequest` hook and before the route's own, which is
 * exactly the window the check needs. Registering here (rather than in a
 * later plugin) is also what makes it universal: Fastify 5 snapshots the
 * parent's hook arrays with `.slice()` when a child scope is created, so a
 * hook added after `buildServer`'s scopes exist would never be seen by them.
 *
 * ─── Security headers ─────────────────────────────────────────────────────────
 *
 * CSP is `default-src 'self'` with exactly one script allowance: sha256 hashes
 * of the inline scripts in the SERVED dashboard `index.html` — in practice the
 * theme pre-hydration flash guard, hashed from the build at boot so the
 * allowance tracks the artifact rather than a constant that can drift. No
 * `upgrade-insecure-requests` and no HSTS unless `ADMINIUM_TRUST_PROXY`
 * (behind Caddy/TLS): the desktop shell LAN share serve plain `http://`
 * loopback/LAN origins by design, and either directive would quietly break
 * them. `connect-src` adds `ws://<host> wss://<host>` derived from each
 * request's Host header, because CSP's `'self'` does not reliably cover
 * same-host WebSocket upgrades (`/ws`) across engines — but bare `ws:`/`wss:`
 * scheme sources would allow a socket to ANY origin, which defeats the
 * exfiltration boundary `'self'` sets.
 */
import { scrubUrlForLog } from '../log-scrub.js';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import { join, resolve } from 'node:path';

import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyRateLimit from '@fastify/rate-limit';
import type { FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';

import type { Env } from '../config/env.js';
import { rateLimitScale } from '../config/rate-limit-scale.js';
import { createMapPolicy, MAPS_OFF, withMapServer } from '../geo/map-policy.js';
import { createPictureHosts } from '../config/picture-hosts.js';
import { ForbiddenError, RateLimitedError } from '../errors.js';
import {
  allowedOriginHosts,
  checkCsrf,
  csrfSigningKey,
  issueCsrfToken,
  type CsrfDeps,
} from '../security/csrf.js';
import { classroomFloodMax } from '../public-api/limiter.js';

declare module 'fastify' {
  interface FastifyContextConfig {
    /**
     * What one request is counted by instead of the bucket's `keyBy`, when the
     * route can say so (null: by `keyBy`). Only for a subject the server made
     * itself and can check (the mail door: a link whose signature checks out),
     * so the store stays bounded: never a value a caller can make up at will.
     */
    rateLimitSubject?: ((request: FastifyRequest) => Promise<string | null>) | undefined;
    /**
     * When the route's counter runs. By default on arrival, before the body is
     * read; a `rateLimitSubject` that reads the body asks for `preHandler`.
     */
    rateLimitHook?: 'preHandler' | undefined;
  }
  interface FastifyInstance {
    /** The most seats a live browser key names as a classroom at this address, or null (the public routes decorate it). */
    classroomSeatsAt: (ip: string) => number | null;
  }
}

/** One bucket: a fixed window of `max` requests per `timeWindowMs`. */
export interface RateBucket {
  max: number;
  timeWindowMs: number;
  /**
   * What the counter is keyed on. `ip` for the unauthenticated doors (see the
   * module header — this is load-bearing for loopback); `principal` = api key
   * → session user → ip, in that order.
   */
  keyBy: 'ip' | 'principal';
}

/**
 * The bucket table. Keys are the `config.rateLimitBucket` markers routes
 * declare; a route declaring a bucket that is not in this table fails AT BOOT
 * (the onRoute hook throws), so the two spellings cannot drift apart
 * silently.
 *
 * - `auth-login` — `/auth/login`, `/auth/2fa/verify`, `/setup/super-admin`,
 *  `/auth/desktop-session` (5/min, row 1).
 * - `auth-password-forgot` — `/auth/password/forgot` (3/hour, row 2).
 * - `auth-password-reset` — `/auth/password/reset`: the token CONSUME side.
 *  Not in the table by name, but single-use + 30-min-TTL reset tokens are
 *  only as strong as the guess rate this cap sets.
 * - `auth-second-factor` — `/auth/2fa/enroll` and `/auth/2fa/disable` (5/min):
 *  both check the password of a signed-in person, so whoever holds a stolen
 *  session could otherwise try passwords there at the general `api` rate.
 * - `search` — `GET /search` (60/min, row 5): each request fans out parallel
 *  ILIKE queries over up to 20 tables, the cheapest DoS lever of the
 *  unbucketed routes.
 * - `import-preview` — `GET /imports/:id/preview` (30/min): each page judges
 *  up to 2,000 lines of a file against its table. Its own bucket: a wizard
 *  paging through a preview spends none of the search box's budget (which
 *  place typing shares), and the other way round.
 *
 * - `api` — the row-1 general default, 300/min, applied to every other `/api/`
 *  route that does not match a narrower rule. Read the ip-fallback paragraph in
 *  the module header before changing the number.
 * - `widget-data` — `POST /widget-data/{query,batch}` (120/min): a dashboard
 *  paints many widgets at once, so this sits well above the general
 *  per-minute feel while still bounding a scripted fan-out.
 * - `data-io` — export/import CREATION (10/hour): `POST /exports` and `POST
 *  /imports`. Each one leads to a job that reads or writes a whole table. `run`
 *  is deliberately not charged — see {@link AUTO_BUCKETS}.
 * - `llm` — the provider-calling LLM routes (20/hour). Per principal, so it is
 *  20 assists per person per hour, not per install. `apply`/`undo`/`diff` are
 *  NOT in it: they replay a run that was already paid for.
 * - `file-bytes` — the row (30/hour). There is no `files` route group, so the
 *  budget lands on the surfaces that actually move file bytes: `POST
 *  /branding/logo`, `POST /imports/upload`, `GET /imports/:id/error-report`,
 *  `GET /exports/:id/download`, `POST /add-ons/upload`, and `POST
 *  /apps/upload-workspace` (a workspace file, up to 128 MB).
 * - `app-shell` — the SPA's COLD-START payload (900/min): the six routes a
 *  browser must GET to render the shell at all, before the user has asked for
 *  anything — nine requests, since the i18n bundle is fetched per namespace. Not
 *  a row; see the deviation note below for why it had to exist.
 *
 * DELIBERATE DEVIATIONS (documented here so the table can't drift
 * silently):
 *  - The auth buckets key per-IP, not the spec'd "IP + email": per-IP keying
 *    is what guarantees a LAN flood can never lock the loopback
 *    `/auth/desktop-session` exchange out (tested in rate-limit.test.ts). A
 *    per-account counter for distributed credential sprays is a possible
 *    additive follow-up, not a replacement.
 *  - A route in a narrow bucket does NOT also draw down `api`. Keys embed the
 *    bucket name, so the budgets are independent by construction; making them
 *    nest would mean two `incr` calls per request and a much less predictable
 *    429. The narrow limits are all well under 300/min anyway.
 * - `app-shell` is an EXTRA bucket the plan does not list. Row 1 reads as a budget
 *  for what a USER DOES, but the general bucket as built also charges what the
 *  APP COSTS TO BOOT, and those are different sizes. Every cold document load
 *  spends nine `/api/` GETs before the user has asked for anything:
 *  `/bootstrap`, `/branding`, `/system/info`, `/i18n/manifest`, three
 *  `/i18n/bundle/:locale/:namespace` namespaces and `/me/notifications`. At
 *  300/min that leaves one principal ~30 page loads a minute, floor to ceiling
 *  — which the e2e suite (41 `page.goto`s, 428 requests in its worst 60s
 *  window) blows straight through, and which a tab-heavy admin or anyone
 *  holding reload can reach as well. The consequence is out of proportion to
 *  the cause: a 429 on `/bootstrap` or on a bundle does not degrade a feature,
 *  it replaces the entire app with the rate-limited state page.
 *
 *    So the line this bucket draws is: `app-shell` is what the browser must
 *    fetch to render the shell AT ALL, `api` is what the user's actions cost.
 *    The moved routes are fetched once per DOCUMENT, never per interaction,
 *    are cheap (settings reads, build-time bundles, one meta-store round trip)
 *    and are conditional-GET cacheable, so most hits are 304 revalidations
 *    doing no work at all. They are the API-side half of the payload
 *    `/assets/*` is — and that half is unlimited (`global: false`), so bucketing
 *    these at all is already stricter than their static twin.
 *
 *    900/min is nine requests × 100 cold loads a minute: sized so a client
 *    reloading every 600ms for a solid minute — faster than a human, about
 *    what a headless test runner does — still works, while a scripted flood is
 *    still bounded to 15/s of cached reads per principal. It is deliberately
 *    NOT a licence for chattiness: adding a tenth per-load request to the
 *    shell should move this number, not hide inside it.
 * - The `adminium_settings.security` override mentions is not built — see the
 *  module header for why (there is no `security.*` namespace to read).
 */
export const RATE_BUCKETS = {
  'auth-login': { max: 5, timeWindowMs: 60_000, keyBy: 'ip' },
  // `/auth/login` alone: a ceiling per address, so a room of 48 can sign in on one network. Each name on that
  // address has five tries of its own (`routes/auth/index.ts`), so spraying passwords across names stays bounded here.
  'auth-login-ip': { max: 60, timeWindowMs: 60_000, keyBy: 'ip' },
  'auth-password-forgot': { max: 3, timeWindowMs: 3_600_000, keyBy: 'ip' },
  'auth-password-reset': { max: 5, timeWindowMs: 60_000, keyBy: 'ip' },
  // Setting up or turning off a second factor checks the password: a stolen session must not guess it faster here.
  'auth-second-factor': { max: 5, timeWindowMs: 60_000, keyBy: 'ip' },
  search: { max: 60, timeWindowMs: 60_000, keyBy: 'principal' },
  'import-preview': { max: 30, timeWindowMs: 60_000, keyBy: 'principal' },
  api: { max: 300, timeWindowMs: 60_000, keyBy: 'principal' },
  'app-shell': { max: 900, timeWindowMs: 60_000, keyBy: 'principal' },
  'widget-data': { max: 120, timeWindowMs: 60_000, keyBy: 'principal' },
  'data-io': { max: 10, timeWindowMs: 3_600_000, keyBy: 'principal' },
  llm: { max: 20, timeWindowMs: 3_600_000, keyBy: 'principal' },
  /*
   * Opening a conversation with the assistant and asking it something. Each
   * question is a job that calls a paid model several times, so it does not
   * share `api`'s 300 a minute with the grid. Thirty a minute is far more
   * than a person types; what bounds the COST is the daily allowance.
   */
  assistant: { max: 30, timeWindowMs: 60_000, keyBy: 'principal' },
  /*
   * Adminium Designer: a building session is many small calls (turns, stops,
   * answers, the catch-up read after every reconnect). Its own bucket,
   * declared on every Designer route, so no address pattern can take it away
   * and the shared `api` budget is left to the rest of the dashboard.
   */
  designer: { max: 600, timeWindowMs: 60_000, keyBy: 'principal' },
  /*
   * An add-on's look-up: one typed code across its code tables. A desk scans
   * one after another, and it is also the door codes would be guessed
   * through — a budget of its own, far under the shared `api` one.
   */
  'look-up': { max: 60, timeWindowMs: 60_000, keyBy: 'principal' },
  /*
   * The lead door (`routes/leads`): each search, look-up or people search is
   * a call to an outside service on the owner's account, and each add or
   * fill writes rows. A budget per person of its own, far under `api`; what
   * bounds the cost is each source's own window and daily cap.
   */
  'lead-door': { max: 60, timeWindowMs: 60_000, keyBy: 'principal' },
  /*
   * A price tried on a saved order, and a discount code made or compared before
   * it is saved: every call reads an add-on's tables, and a try runs its code.
   */
  'price-try': { max: 60, timeWindowMs: 60_000, keyBy: 'principal' },
  /*
   * The towns of a batch of addresses (up to 200 a call, each a walk of the
   * place list), and the way between stops (which, with routing switched on,
   * may be one question to the routing server): each far under `api`.
   */
  'geo-match': { max: 30, timeWindowMs: 60_000, keyBy: 'principal' },
  'geo-route': { max: 30, timeWindowMs: 60_000, keyBy: 'principal' },
  'codes-make': { max: 30, timeWindowMs: 60_000, keyBy: 'principal' },
  /*
   * Files attached to a Designer message: up to 10 MB each, so their own, tighter budget.
   * The limiter runs before the body is read; the route's own guard runs after.
   */
  // (A tall picture is sent with its parts: up to nine files for one.)
  'designer-files': { max: 360, timeWindowMs: 3_600_000, keyBy: 'principal' },
  /*
   * Making pictures with AI: each one is charged to a key's account. Its own small budget on top of the
   * day's allowance, so a page that loops cannot spend that allowance in a minute.
   */
  'designer-make': { max: 10, timeWindowMs: 60_000, keyBy: 'principal' },
  /*
   * A run of an Adminium Studio preset (`routes/ai-studio`): each one spends the account's AI credits
   * on adminium.app, which refuses past them. Its own small budget, so a page that loops is stopped here.
   */
  studio: { max: 20, timeWindowMs: 60_000, keyBy: 'principal' },
  /*
   * An add-on page's own-key words and pictures (`routes/ai-make`): each spends the person's daily AI
   * allowance (tokens, or the day's pictures) on this install's own key. Its own small budget too.
   */
  'ai-make': { max: 20, timeWindowMs: 60_000, keyBy: 'principal' },
  'file-bytes': { max: 30, timeWindowMs: 3_600_000, keyBy: 'principal' },
  /*
   * `POST /files` only.
   *
   * Deliberately NOT `file-bytes`, whose 30/hour is right for the surfaces it
   * covers — one logo, one CSV, one add-on tarball, one export download — and
   * wrong for the one this feature adds. Attaching photos to a record is a
   * batch: a person selecting twelve images from a phone would spend the whole
   * `file-bytes` hour on two records, original 30/hour figure predates the
   * batch flow it would refuse.
   *
   * 240/hour keyed by principal is four uploads a minute sustained, which is
   * generous for a human and still four hundred times tighter than the general
   * `api` bucket the route would otherwise fall into. The size cap
   * (`files.maxBytes`, default 200 MiB) is the other half of the bound, and the
   * spool aborts before the bytes are committed anywhere.
   */
  upload: { max: 240, timeWindowMs: 3_600_000, keyBy: 'principal' },
  /*
   * A BACKSTOP, not the real limit.
   *
   * The public namespace runs its own counters — per session, then per key,
   * then per IP — because `principalKey` below cannot see a publishable key:
   * its own comment forbids reading a decoration that `plugins/rbac.ts`
   * registers later, and an `adm_pub_` token never becomes an rbac principal at
   * all. A `keyBy: 'public'` branch here would silently fall through to
   * `ip:`, which behind the shipped Caddy is ONE bucket for every anonymous
   * caller on earth.
   *
   * This entry exists so the boot-time bucket check accepts the marker, and it
   * is deliberately looser than any per-route limit the public plugin applies.
   */
  public: { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  /**
   * Pictures anyone may see (`/public/pictures`): a menu page shows many, and
   * a restaurant's Wi-Fi puts many diners behind one address. The public
   * plugin counts them again per /64 and per key; this is the backstop.
   */
  'public-picture': { max: 1200, timeWindowMs: 60_000, keyBy: 'ip' },
  /**
   * A film played by a signed media link (`/public/media/:token`): a player
   * asks for its pieces a few times a second while it fills its buffer. The
   * public plugin counts them again per /64, a classroom by its seats; this
   * is the backstop, raised for a classroom's address as `public` is.
   */
  'public-media': { max: 2400, timeWindowMs: 60_000, keyBy: 'ip' },
  // The pay page: whoever holds a pay link, by network address. Reading the
  // page is cheap; starting a checkout is capped harder here and again per
  // link and per install in meta (`routes/pay`), where every process counts.
  'pay-page': { max: 120, timeWindowMs: 60_000, keyBy: 'ip' },
  'pay-checkout': { max: 20, timeWindowMs: 60_000, keyBy: 'ip' },
  // A payment service calling back: few addresses, many events at once (a
  // retry storm after an outage). Generous; the signature is the real gate.
  'payment-webhook': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  // A carrier calling back about parcels. The token in the address is the real gate.
  'shipping-webhook': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  // A calendar service calling back. An unknown channel costs one read, and a genuine notice only asks for a read.
  'calendar-hook': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  // The connect door: whoever holds a connect link, by network address. A person presses it a few times at most.
  'connect-door': { max: 60, timeWindowMs: 60_000, keyBy: 'ip' },
  // The status door (`/x/status`): the page by network address, where many customers share a phone network's; the
  // read by the link when it is a genuine one (the route's `rateLimitSubject`), by network address when it is not.
  'status-door': { max: 300, timeWindowMs: 60_000, keyBy: 'ip' },
  'status-read': { max: 60, timeWindowMs: 60_000, keyBy: 'ip' },
  // What the holder of a link does on its page: an answer or a question, a picture, going to pay. Counted as the read is.
  'status-answer': { max: 10, timeWindowMs: 600_000, keyBy: 'ip' },
  'status-file': { max: 120, timeWindowMs: 60_000, keyBy: 'ip' },
  'status-pay': { max: 10, timeWindowMs: 3_600_000, keyBy: 'ip' },
  // The PIN door (`/x/pin`): the page and pairing by network address, everything else by the tablet when it is a
  // connected one (the route's `rateLimitSubject`). A shift's change is sixty people at one tablet, two calls each.
  'pin-door': { max: 120, timeWindowMs: 60_000, keyBy: 'ip' },
  'pin-pair': { max: 10, timeWindowMs: 600_000, keyBy: 'ip' },
  'pin-read': { max: 60, timeWindowMs: 60_000, keyBy: 'ip' },
  'pin-press': { max: 40, timeWindowMs: 60_000, keyBy: 'ip' },
  'pin-queue': { max: 30, timeWindowMs: 60_000, keyBy: 'ip' },
  // "Check my setup": each press is a call to a provider's token endpoint with the install's secret.
  'connect-check': { max: 10, timeWindowMs: 60_000, keyBy: 'principal' },
  // The mail door (`/m/`): whoever holds a mail's link, by network address.
  // Generous on purpose; the signed link is the gate, and a press twice
  // changes nothing. Many readers share one address: the one-click comes from
  // the mail provider's servers for all its users at once, and behind a
  // reverse proxy with `ADMINIUM_TRUST_PROXY` off every stranger IS the
  // proxy's address (the door stays open then: `email/door-reach.ts`). So
  // the unsubscribe page and its posts have a budget of their own, which a
  // campaign's burst of clicks cannot spend, and each is far above what a
  // send makes: unsubscribes are a fraction of a percent of the mail sent,
  // 600 a minute is 36,000 an hour. And those two are counted per LINK for a
  // link whose signature checks out (the route's `rateLimitSubject`): one
  // flooder behind the shared address cannot spend everybody's budget. Only
  // a genuine link gets a counter of its own (the links this install made, a
  // bounded set); a made-up or changed token is counted by network address,
  // so a flood of them neither grows the store without bound nor escapes
  // the limit.
  'mail-door-page': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  'mail-door-unsubscribe': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  'mail-door-act': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  // The forms door (`/x/`): whoever opens a form, by network address. A page
  // load is about ten requests (the page, its files, the form, the check),
  // and a busy office or a phone network puts many visitors behind one
  // address. Generous; each form's own caps on what is sent are the gate.
  'forms-door': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  // A person's private calendar feed (`/x/cal/`): a genuine link is counted by a digest of itself (calendar services
  // fetch from a few shared addresses), anything else by network address.
  'calendar-feed': { max: 60, timeWindowMs: 60_000, keyBy: 'ip' },
  // An app's people door: HR inviting, stopping and issuing links, by who is asking.
  'people-door': { max: 60, timeWindowMs: 60_000, keyBy: 'principal' },
  // The pages door (`/x/pages/`): whoever opens a landing page, by network
  // address. A page load is its HTML, its files, its data and its pictures;
  // a campaign link puts many visitors behind one phone network's address.
  // Generous, as the forms door's, and a bucket of its own so a page's
  // traffic never spends the budget a form's sender needs.
  'pages-door': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  // The site door (`/x/sites/api/`): a site's pages read their rows, by network address, in a bucket of
  // its own so a site's traffic never spends a landing page's or a form's. Each site is also held to a
  // ceiling of its own across every address (`routes/sites-door/`).
  'sites-door': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  // A site page's "seen" (`/x/sites/api/<app>/seen`): one small write a page shown again, by network,
  // in a bucket of its own so counting never spends what a site's reads need.
  'sites-seen': { max: 60, timeWindowMs: 60_000, keyBy: 'ip' },
  // A mail service's notices: a few addresses, bursts after a send. The service's own proof is the gate.
  'mail-notice': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  // A provider calling back with texts and delivery reports: a few addresses, bursts after a send. Its signature is the gate.
  // A request with the genuine path token is counted by its account (the route's `rateLimitSubject`), apart from junk.
  'inbound-door': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  // A person's data, by address: each search reads every people table whole,
  // and each download writes a file of it. A person answering access requests
  // looks up a few addresses an hour; these stop a script walking a list.
  'privacy-find': { max: 120, timeWindowMs: 3_600_000, keyBy: 'principal' },
  // A desk's trusted door (`routes/desk/intake.ts`): requests another service opens with its key, by that key. Each
  // key is also held to a day's number, and each signed-in person's mailbox to a few a day (`desk/trusted.ts`).
  'desk-intake': { max: 120, timeWindowMs: 3_600_000, keyBy: 'principal' },
  'privacy-export': { max: 30, timeWindowMs: 3_600_000, keyBy: 'principal' },
  // Erasing a person: rare, deliberate, and it walks every people table and the audit log.
  'privacy-erase': { max: 30, timeWindowMs: 3_600_000, keyBy: 'principal' },
  // The marketing mail settings: "Check again" asks DNS (up to nine names a
  // sender), "Make a key" makes an RSA key. A person setting up a sender
  // checks a few times an hour; these stop a script hammering DNS or the CPU.
  'mail-dns': { max: 240, timeWindowMs: 3_600_000, keyBy: 'principal' },
  'mail-settings': { max: 120, timeWindowMs: 3_600_000, keyBy: 'principal' },
  // "Connect Supabase": each return calls the operator once and may dial a database. A person connects a project
  // or two; 60 an hour per person stops a script spending the operator's codes or this server's connections.
  'connect-handoff': { max: 60, timeWindowMs: 3_600_000, keyBy: 'principal' },
  // The live chat's door (`/x/chat/`), by network address, apart from the
  // forms door's so a chat's polling never spends what a form's visitors need.
  // Sized for 30 visitors chatting behind one address (an office, a phone
  // network). Polls: every 4 s while waiting for a reply is 15 a minute, so
  // 30 x 15 = 450, plus each window's config (30) and room for a reload or
  // two: 600. Writes: a conversation sends at most 20 messages a minute (its
  // own cap, `chat/caps.ts`), so 30 x 20 = 600, plus a challenge and a start
  // each (60): 660. Each conversation's own caps are the real gate.
  'chat-poll': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
  'chat-write': { max: 660, timeWindowMs: 60_000, keyBy: 'ip' },
  // The visitor banner's "Yes" and "Cookie choice" (`/x/consent/visit`), by
  // network address. A visitor answers once, maybe changes their mind; 30 a
  // minute leaves room for an office behind one address and stops a script
  // making visitors.
  'x-consent': { max: 30, timeWindowMs: 60_000, keyBy: 'ip' },
  // What a page said it showed, and what its script measured (`POST /x/m`), by network address: a
  // screen change each, and one measure per page left. 120 a minute leaves room for an office clicking through an
  // app; the signed "yes" is the real gate.
  'x-measure': { max: 120, timeWindowMs: 60_000, keyBy: 'ip' },
  // An error the dashboard had in somebody's browser (`POST /error-reports/browser`), by that person; and one a customer
  // page had (`POST /x/errors`), by network address. A page gives five at most.
  'browser-errors': { max: 20, timeWindowMs: 60_000, keyBy: 'principal' },
  'page-errors': { max: 30, timeWindowMs: 60_000, keyBy: 'ip' },
  // The Object page (`/m/o/`): a found person's link, by network address. Its own budget, so a campaign's burst of
  // unsubscribes never spends it; the signed link is the gate, and a press twice changes nothing.
  'object-page': { max: 600, timeWindowMs: 60_000, keyBy: 'ip' },
} as const satisfies Readonly<Record<string, RateBucket>>;

/**
 * The marker vocabulary. Tightened from `string` so a typo in a route's
 * `config.rateLimitBucket` is a TYPECHECK failure rather than a boot failure
 * only the deployments that enable that feature ever see.
 */
export type RateLimitBucket = keyof typeof RATE_BUCKETS;

/**
 * Method + url rules for routes that do not declare a marker (see the module
 * header for why these live here and not on the routes). First match wins, so
 * the narrow patterns come before the ones they would otherwise shadow. Urls
 * are matched as Fastify registered them — with the `/api/v1` prefix and with
 * `:param` placeholders intact — anchored at the end so a prefix change or a
 * future `/v2` cannot silently drop a route out of its bucket.
 */
const AUTO_BUCKETS: readonly {
  methods: readonly string[];
  pattern: RegExp;
  bucket: RateLimitBucket;
}[] = [
  { methods: ['POST'], pattern: /\/widget-data\/(?:query|batch)$/, bucket: 'widget-data' },
  // The cold-start payload — see the `app-shell` deviation note above. GET
  // only, and anchored: `POST /branding/logo` must keep falling through to
  // `file-bytes` below, and `/branding` must not swallow it.
  {
    methods: ['GET'],
    pattern:
      /\/(?:bootstrap|branding|system\/info|i18n\/manifest|i18n\/bundle\/:locale\/:namespace|me\/notifications)$/,
    bucket: 'app-shell',
  },
  /*
   * `add-ons/upload` is the THIRD byte-moving POST and was in none of these.
   *
   * [Added 2026-08-31.] It carries a 32 MB `bodyLimit` — the largest in the
   * server — and body parsing happens BEFORE `preValidation` and `preHandler`,
   * so the route's own `manifests.manage` guard and the CSRF check both run
   * after the bytes are already in the heap. The rate limiter is an
   * `onRequest` hook and is therefore the only bound that applies before them;
   * falling through to the general `api` bucket gave the biggest upload in the
   * server the loosest budget in it, at 300/min keyed by IP for an anonymous
   * caller. The `file-bytes` docblock above enumerates "the surfaces that
   * actually move file bytes" at 30/hour; this is one of them.
   */
  {
    methods: ['POST'],
    pattern: /\/(?:branding\/logo|imports\/upload|add-ons\/upload|apps\/upload-workspace)$/,
    bucket: 'file-bytes',
  },
  {
    methods: ['GET'],
    pattern: /\/(?:imports\/:id\/error-report|exports\/:id\/download)$/,
    bucket: 'file-bytes',
  },
  // Anchored on `/files` exactly, so `/files/:id/attach` and the rest of the
  // group fall through to `api` — they move no bytes.
  { methods: ['POST'], pattern: /\/files$/, bucket: 'upload' },
  // Serving is a byte surface like the export download beside it: 30/hour is
  // the wrong shape for a GRID of thumbnails, so it is not `file-bytes`
  // either — the general `api` bucket (300/min) is what a page of 50 rows with
  // an image column needs, and the content route's own grant check is the
  // real bound on who may ask.
  { methods: ['GET'], pattern: /\/files\/:id\/content$/, bucket: 'api' },
  // A page of an import's preview judges up to 2,000 lines of its file against
  // the table each time it is asked: real work per request, and a wizard asks
  // for a few pages, not hundreds. A budget of its own, so it and the search
  // box never spend each other's.
  { methods: ['GET'], pattern: /\/imports\/:id\/preview$/, bucket: 'import-preview' },
  // The CREATE side only. `POST /imports/:id/run` is not double-charged: it
  // can only fire on an import this bucket already paid for, and only while
  // that import is `ready` (the route 409s otherwise), so charging it too
  // would halve the documented 10/hour rather than enforce it.
  { methods: ['POST'], pattern: /\/(?:exports|imports)$/, bucket: 'data-io' },
  {
    methods: ['POST'],
    pattern: /\/(?:llm\/config\/test|llm\/config\/assistant-test|llm\/runs|llm\/runs\/:id\/execute)$/,
    bucket: 'llm',
  },
  { methods: ['GET'], pattern: /\/llm\/models$/, bucket: 'llm' },
];

/**
 * The long-lived streams. `/ws` is matched exactly — it hangs off the ROOT
 * app, not `/api/v1`, so a prefix-scoped list would miss it. SSE is matched by
 * suffix because `registerJobsAndRealtime` takes a configurable api prefix.
 *
 * TRAP: a future route whose url ends in `/events` would be swept in here and
 * silently lose its limit. There is exactly one such route today; add a new
 * one and this pattern needs to become an exact list.
 */
const STREAM_ROUTES = /^\/ws$|\/events$/;

/** The first-run wizard's page (`/setup`, and anything under it) or one of its API calls. */
export function isSetupPath(url: string): boolean {
  const path = (url.split(/[?#]/)[0] ?? url).toLowerCase();
  return path === '/setup' || path.startsWith('/setup/') || path === '/api/v1/setup' || path.startsWith('/api/v1/setup/');
}

/**
 * The bucket a route lands in when it declares none. `undefined` = unlimited:
 * everything outside `/api/` (SPA assets, the static wildcard) and the two
 * long-lived streams.
 */
function autoBucket(method: string | string[], url: string): RateLimitBucket | undefined {
  if (STREAM_ROUTES.test(url)) return undefined;
  if (!url.startsWith('/api/')) return undefined;
  const methods = Array.isArray(method) ? method : [method];
  for (const rule of AUTO_BUCKETS) {
    if (methods.some((m) => rule.methods.includes(m)) && rule.pattern.test(url)) return rule.bucket;
  }
  return 'api';
}

/**
 * Who the counter belongs to. The decorations are all populated by the time a
 * route-level limiter hook runs: `authPlugin`'s resolver is an INSTANCE
 * `onRequest` hook, and instance hooks run before route-level ones.
 *
 * Deliberately not `request.apiKeyPrincipal` — that decoration comes from
 * `plugins/rbac.ts`, which registers after `buildServer`'s scopes are
 * snapshotted and is therefore absent on several bucketed routes.
 */
function principalKey(request: FastifyRequest): string {
  const apiKeyId = request.apiKey?.id;
  if (apiKeyId !== undefined) return `key:${apiKeyId}`;
  const userId = request.user?.id;
  // A demo's visitors all sign in as the same person, each in a copy of their own.
  if (userId !== undefined) return request.demoVisitor == null ? `user:${userId}` : `user:${userId}@${request.demoVisitor.id}`;
  return `ip:${request.ip}`;
}

interface BucketHit {
  current: number;
  resetAt: number;
}

/** Expired-entry sweep trigger — keeps the map bounded under key churn. */
const SWEEP_SIZE = 5_000;

/**
 * The in-memory store, as a @fastify/rate-limit custom-store class whose
 * instances (the per-route `child()`ren the plugin creates) all share ONE
 * `Map` captured per server instance. Sharing is the point — see the module
 * header — and is safe because keys embed the bucket name, so two buckets
 * can never collide even though they share the map. Fixed-window: the first
 * hit opens a window of the route's `timeWindow`, and the counter resets when
 * it lapses (`incr` receives the window per call, per the store contract).
 */
function createBucketStoreClass() {
  const hits = new Map<string, BucketHit>();
  return class BucketStore {
    incr(
      key: string,
      callback: (error: Error | null, result?: { current: number; ttl: number }) => void,
      timeWindow: number,
    ): void {
      const now = Date.now();
      if (hits.size >= SWEEP_SIZE) {
        for (const [staleKey, hit] of hits) {
          if (hit.resetAt <= now) hits.delete(staleKey);
        }
      }
      let hit = hits.get(key);
      if (hit === undefined || hit.resetAt <= now) {
        hit = { current: 0, resetAt: now + timeWindow };
        hits.set(key, hit);
      }
      hit.current += 1;
      callback(null, { current: hit.current, ttl: hit.resetAt - now });
    }

    child(): BucketStore {
      return new BucketStore();
    }
  };
}

/** Matches inline `<script>` blocks (no `src=`) in the dashboard index.html. */
const INLINE_SCRIPT_PATTERN = /<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi;

/**
 * CSP `'sha256-…'` allowances for the inline scripts the served SPA actually
 * carries. Read from the same `index.html` the static plugin will serve, so a
 * rebuilt pre-hydration script never turns into a white screen behind a stale
 * hash. Absent or unreadable build ⇒ no allowances (API-only boot).
 */
async function inlineScriptHashes(staticRoot: string | undefined): Promise<string[]> {
  if (staticRoot === undefined || staticRoot === '') return [];
  let html: string;
  try {
    html = await readFile(join(resolve(staticRoot), 'index.html'), 'utf8');
  } catch {
    return [];
  }
  const hashes: string[] = [];
  for (const match of html.matchAll(INLINE_SCRIPT_PATTERN)) {
    const body = match[1] ?? '';
    if (body.trim() === '') continue;
    // CSP hashes cover the EXACT bytes between the tags — no trimming.
    hashes.push(`'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`);
  }
  return hashes;
}

export interface CorePluginOptions {
  env: Env;
  /**
   * The dashboard build directory `app.ts` hands the static plugin — read here
   * (never served) to compute the CSP inline-script hash allowance.
   */
  staticRoot?: string | undefined;
}

export const corePlugin = fp<CorePluginOptions>(
  async (app, { env, staticRoot }) => {
    await app.register(fastifyCookie, {
      secret: env.ADMINIUM_SECRET,
      hook: 'onRequest',
    });

    const origins = env.ADMINIUM_CORS_ORIGINS;
    if (origins !== undefined && origins.length > 0) {
      await app.register(fastifyCors, {
        origin: [...origins],
        credentials: true,
      });
    }

    // Helmet's hook is global, so API replies, static assets and the SPA
    // fallback all carry the same headers.
    await app.register(fastifyHelmet, {
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          'default-src': ["'self'"],
          'base-uri': ["'self'"],
          'object-src': ["'none'"],
          /*
           * SAME-ORIGIN framing is permitted; everything else is
           * not.
           *
           * This was `'none'`, and `'none'` would have made the internal
           * placement impossible: the dashboard blends a hosted staff surface
           * by framing `/apps/<key>/staff/` — Adminium's OWN bundle, at
           * Adminium's OWN origin — inside `/a/<key>/…`. The frame would have
           * rendered blank with a console line and no server-side symptom.
           *
           * What the narrowing from `'none'` to `'self'` actually costs: an
           * attacker who can already run script at this origin. Clickjacking a
           * page from a page that is already same-origin buys nothing that
           * direct DOM access does not already buy, and cross-origin framing —
           * the entire clickjacking threat — stays refused. This is the reason
           * the amendment is scoped to this ONE directive: `script-src` is
           * where a loosening would matter and it is untouched.
           */
          'frame-ancestors': ["'self'"],
          'form-action': ["'self'"],
          'script-src': ["'self'", ...(await inlineScriptHashes(staticRoot))],
          // Runtime style injection (chart/table libraries set style attrs).
          'style-src': ["'self'", "'unsafe-inline'"],
          // The operator's own image hosts, appended and never replacing the
          // built-ins: hosted app surfaces render picture URLs from the
          // operator's tables (a menu, a product list), and this one header is
          // what a surface at /apps/* is served under. Named hosts only — see
          // ADMINIUM_CSP_IMG_HOSTS in config/env.ts for why never a scheme.
          // No map host here: the map server is added per reply, further
          // down, and only while maps are on.
          'img-src': ["'self'", 'data:', 'blob:', ...(env.ADMINIUM_CSP_IMG_HOSTS ?? [])],
          'font-src': ["'self'", 'data:'],
          // Same-HOST WebSocket only. Bare `ws:`/`wss:` scheme sources would
          // authorize a socket to ANY origin — an XSS foothold could
          // exfiltrate through `new WebSocket('wss://attacker/…')` — so the
          // allowance is derived per request from the Host header the page
          // itself was served on (loopback, LAN ip, or proxied domain alike).
          // And `blob:`: a page's own in-memory bytes read back with fetch, as a 3D viewer on an app's customer side reads the
          // pictures packed inside a model it loaded (three.js's loaders fetch the blob URLs they make). A blob URL is only
          // ever made by this origin's own page, so it reaches no other host.
          'connect-src': [
            "'self'",
            'blob:',
            (req: IncomingMessage) => {
              const host = req.headers.host;
              return host === undefined || host === ''
                ? "'self'"
                : `ws://${host} wss://${host}`;
            },
          ],
          'worker-src': ["'self'", 'blob:'],
          'manifest-src': ["'self'"],
        },
      },
      // The legacy half of the directive above, and it MUST agree: a browser
      // that honours `X-Frame-Options: DENY` ignores `frame-ancestors`
      // entirely, so leaving this at `deny` would block the same-origin frame
      // in exactly the browsers that read the older header first.
      frameguard: { action: 'sameorigin' },
      // HSTS only behind TLS; on the desktop shell's loopback and
      // the LAN origins it would pin browsers to an https that isn't there.
      ...(env.ADMINIUM_TRUST_PROXY ? {} : { hsts: false }),
    });

    /*
     * A picture site allowed while the server runs (Adminium Designer, after
     * a person's yes) counts from the next reply: the header above was made
     * once, so the hosts added since are appended here. Only to a policy that
     * shows this server's own pictures: a route with a policy of its own (a
     * sandboxed document) gains nothing.
     */
    const pictureHosts = createPictureHosts(env.ADMINIUM_CSP_IMG_HOSTS ?? []);
    app.decorate('pictureHosts', pictureHosts);
    app.addHook('onSend', async (_request, reply, payload) => {
      const added = pictureHosts.added();
      if (added.length === 0) return payload;
      const policy = reply.getHeader('content-security-policy');
      if (typeof policy === 'string') reply.header('content-security-policy', policy.replace(/img-src 'self'[^;]*/, (found) => `${found} ${added.join(' ')}`));
      return payload;
    });

    /*
     * The map server, the same way and for the same reason: whether maps are
     * on is a setting somebody can change while the server runs. While they
     * are on, its origin is in `connect-src` and `img-src`; while they are
     * off (the environment, the desktop app, or the setting), the policy
     * names no outside host at all. A setting that cannot be read is an off.
     */
    const maps = createMapPolicy(env);
    app.decorate('maps', maps);
    app.addHook('onSend', async (_request, reply, payload) => {
      const policy = reply.getHeader('content-security-policy');
      // A policy that shows no picture draws no map: a page's worker, a sandboxed document.
      if (typeof policy !== 'string' || !policy.includes('img-src')) return payload;
      const state = await maps.read().catch(() => MAPS_OFF);
      if (state.server !== null) reply.header('content-security-policy', withMapServer(policy, state.server));
      return payload;
    });

    /*
     * The first-run wizard's pages and calls never say where they came from.
     * A welcome link can carry the one-time setup token (`#setup-token=…`,
     * `setup/token.ts`), and a page that links out must not hand its address
     * to another site. Helmet's default already says `no-referrer` on every
     * reply; this pins it for setup, last in line, so a later change to that
     * default cannot loosen it here.
     */
    app.addHook('onSend', async (request, reply, payload) => {
      if (isSetupPath(request.url)) reply.header('referrer-policy', 'no-referrer');
      return payload;
    });

    // A test server may widen every budget (`ADMINIUM_RATE_LIMIT_SCALE`); said once, loudly, so it is never a surprise.
    const { scale, ignored } = rateLimitScale(env);
    if (scale > 1) app.log.warn({ scale }, `request limits are multiplied by ${String(scale)}: for test servers only`);
    if (ignored) app.log.warn('ADMINIUM_RATE_LIMIT_SCALE is ignored: NODE_ENV is production, so request limits stay as they are');

    // Bucket assignment. Added BEFORE @fastify/rate-limit registers so its
    // own onRoute hook (which reads `config.rateLimit`) runs after this one.
    app.addHook('onRoute', (route) => {
      const declared = route.config?.rateLimitBucket;
      const bucket = declared ?? autoBucket(route.method, route.url);
      if (bucket === undefined) return;
      // The declared spelling is still validated at boot: `RateLimitBucket`
      // stops the typo at compile time, but a route registered from JS or
      // through a cast would otherwise get silently no limit at all.
      const spec = (RATE_BUCKETS as Readonly<Record<string, RateBucket | undefined>>)[bucket];
      if (spec === undefined) {
        const methods = Array.isArray(route.method) ? route.method.join(',') : route.method;
        throw new Error(
          `route ${methods} ${route.url} declares unknown rate-limit bucket "${bucket}" — add it to RATE_BUCKETS (plugins/core.ts)`,
        );
      }
      // A route may count some requests by a subject of its own (the mail door: a genuine link); the rest by the bucket's rule.
      const subjectOf = route.config?.rateLimitSubject;
      const byRule = (request: FastifyRequest) => (spec.keyBy === 'ip' ? request.ip : principalKey(request));
      // The public backstop of an address a browser key names as a classroom goes by its seats, as the public
      // flood guard does (`public-api/classrooms.ts`); the public routes say which addresses those are.
      const classroomMax =
        bucket === 'public' || bucket === 'public-media'
          ? (request: FastifyRequest) => {
              const seatsAt = request.server.hasDecorator('classroomSeatsAt') ? request.server.classroomSeatsAt : undefined;
              return classroomFloodMax(spec.max, seatsAt === undefined ? null : seatsAt(request.ip)) * scale;
            }
          : null;
      route.config = {
        ...route.config,
        rateLimit: {
          max: classroomMax ?? spec.max * scale,
          timeWindow: spec.timeWindowMs,
          ...(route.config?.rateLimitHook === undefined ? {} : { hook: route.config.rateLimitHook }),
          keyGenerator:
            subjectOf === undefined
              ? (request: FastifyRequest) => `${bucket}:${byRule(request)}`
              : async (request: FastifyRequest) => {
                  const own = await subjectOf(request).catch(() => null);
                  return own === null ? `${bucket}:${byRule(request)}` : `${bucket}:own:${own}`;
                },
        },
      };
    });

    // `preValidation`, not `onRequest` — see the module header.
    const csrf: CsrfDeps = {
      key: csrfSigningKey(env.ADMINIUM_SECRET),
      allowedOrigins: allowedOriginHosts(origins),
    };
    app.decorate('csrfOrigins', csrf.allowedOrigins);
    app.decorate('csrfTokenFor', (sessionId: string) => issueCsrfToken(csrf.key, sessionId));
    app.addHook('preValidation', async (request) => {
      const failure = checkCsrf(request, csrf);
      if (failure === null) return;
      // The reason is logged, never returned: telling a caller WHICH leg it
      // failed is a free oracle for probing the check.
      request.log.warn(
        { csrf: failure, method: request.method, url: scrubUrlForLog(request.url) },
        'csrf check refused a mutation',
      );
      throw new ForbiddenError(
        'This request could not be verified as coming from Adminium. Reload the page and try again.',
        'CSRF_FAILED',
      );
    });

    await app.register(fastifyRateLimit, {
      global: false,
      store: createBucketStoreClass(),
      // Thrown by the plugin, serialized by the global error handler; the
      // plugin has already set `retry-after` + `x-ratelimit-*` on the reply.
      errorResponseBuilder: (request, context) =>
        new RateLimitedError(`Too many requests. Try again in ${context.after}.`, {
          bucket: request.routeOptions.config?.rateLimitBucket ?? 'unknown',
          limit: context.max,
          resetAt: new Date(Date.now() + context.ttl).toISOString(),
        }),
    });
  },
  { name: 'adminium-core', fastify: '5.x' },
);
