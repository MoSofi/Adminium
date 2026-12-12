// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE VISITOR BANNER'S ANSWERS — "Yes" and "Cookie choice" on a stranger's
 * own page (`views/visitor.ts`).
 *
 *   POST   /x/consent/visit    "Yes": a signed cookie carrying the yes (its visitor row comes with the first counted view)
 *   DELETE /x/consent/visit    withdraw ("Cookie choice", then "No"): the row and its visits go, the cookie is cleared
 *   GET    /x/choice?door=…     what this browser said and what it is asked at a place (`public-client`, the banner);
 *                               with `&language=`, the banner's words in that language and the privacy notice too
 *   POST   /x/choice            the banner's answers per group, and "Don't measure my visits"
 *
 * `/x/choice` keeps the answers in the signed `adm_choice` cookie (`views/choice.ts`) and counts each answer in the
 * wording ledger by the version of the group's words it was given to: never a row per visitor. A "yes" to
 * being remembered also makes the visitor cookie, under the same rules as `POST /x/consent/visit` but on one more
 * kind of host: for an app's or a site's door, a host one of that app's customer surfaces answers; a "no" to it
 * deletes the visitor and their visits and clears that cookie, as withdrawing does.
 *
 * "No" is never sent here: it is kept in the visitor's browser alone.
 *
 * ─── THE RULES IT KEEPS ────────────────────────────────────────────────────
 * - Same origin only: a browser's own page on this host asks (its `Origin`
 *   is this host, and `Sec-Fetch-Site`, where sent, says `same-origin`);
 *   another site's page, a form post from elsewhere, a known bot or script
 *   (`views/bots.ts`) or a prefetch is refused, and nothing is set. This is
 *   policy, not a boundary: a script can say what a browser says.
 * - So a "yes" writes nothing durable: it is a signed cookie alone
 *   (`views/visitor.ts`), and the visitor's row is written only with the
 *   first counted view of the install's own page that carries it, within an
 *   hour, capped per network address a day. A script that says yes a
 *   million times leaves a million cookies with itself and nothing here.
 * - Counted by network: the bucket by the IPv4 address or the IPv6 /64
 *   ({@link CONSENT_PER_ADDRESS_MINUTE}), and in this process by the /56 at
 *   three times and the /48 at ten times that, as the chat's caps count.
 * - A "yes" is taken only at "Per visitor" (the level read again within the
 *   last few seconds), only while the outside can reach the server (the
 *   forms door's own answer), only on the install's own addresses (its
 *   public address, a mapped pages host). Anything else is answered 404
 *   `not-asked`, and nothing is set.
 * - A stranger's door: a signed-in person's session is not read here
 *   (`../x-door/stranger.ts`), and the staff CSRF token is not asked for (the
 *   origin check above is this route's own), so "Yes" works for the owner
 *   trying their own page on the staff host.
 * - The cookie is never set in a frame on another site: it is `SameSite=Lax`,
 *   which a browser neither sends nor sets in a frame on another site, and
 *   the banner is drawn only on the install's own pages.
 * - A withdrawal works at every level: a visitor may always take a "yes"
 *   back, and the cookie goes whatever the server still holds.
 * - What a kept "yes" holds: the keyed hash of the cookie's value, the host,
 *   the moment and the banner's wording version. Never the address, the
 *   browser or the value itself.
 */
import { VISIT_WORDING_AWAITS_LEGAL_READ, visitBannerWords } from '@adminium/legal-kit';
import { bcp47 } from '../../i18n/bcp47.js';
import { kitWordsWritten } from '../../translations/locks.js';
import { CHOICE_GROUPS, DOOR_KEY_RE, isHttpsPageUrl, viewLedgerRepo, visitorsRepo, type DoorKey, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import { formsReach, type FormsReachFacts } from '../../forms/reach.js';
import { privacyNoticeOf } from '../../privacy/business.js';
import { ipv6Network, rateAddress } from '../../public-api/limiter.js';
import { hostOf, normalizeHost } from '../../security/csrf.js';
import { tagRoutes } from '../../security/route-audience.js';
import { isKnownBot, isPrefetch } from '../../views/bots.js';
import { appendCookie, choiceBlockOf, setChoiceCookie, storedChoiceOf, versionsOf, visitorChoiceOf, type Choices, type StoredChoice } from '../../views/choice.js';
import type { TrackingLevel } from '../../views/level.js';
import type { TrackingSnapshot } from '../../views/signals.js';
import { appSurfaceHost, bannerLocaleOf, bannerWords, clearVisitorCookie, newVisitor, ownPagesHost, pendingYes, setVisitorCookie, setVisitorCookieValue, visitorProofOf, visitorSince } from '../../views/visitor.js';
import type { ViewCounter } from '../../views/counter.js';
import { xDoorHeaders } from '../x-door/headers.js';
import { createMeasure, MEASURE_BODY_MAX, type MeasureDeps } from './measure.js';
import { strangerDoor } from '../x-door/stranger.js';

export interface XConsentDeps extends FormsReachFacts {
  meta: MetaDb;
  /** The visitor key (`views/visitor.ts` `visitorKey`). */
  key: Buffer;
  /** The level, read again at most a few seconds ago (`ViewCounter.levelNow`). */
  levelNow: () => Promise<TrackingLevel>;
  /** What is counted, as the counter holds it (`ViewCounter.snapshot`); without it `/x/choice` is not served. */
  snapshot?: (() => TrackingSnapshot) | undefined;
  /** What a visitor said and where they are (`views/choice.ts`). */
  choices?: Choices | undefined;
  /** The counter a page's screens and measures go to (`POST /x/m`); without it `/x/m` is not served. */
  counter?: Pick<ViewCounter, 'count' | 'measure'> | undefined;
  now?: () => number;
  /** The buttons and links an app's published site counts the clicks of (`POST /x/m`'s `click`). */
  clicks?: MeasureDeps['clicks'];
  /** A live landing page's counted buttons and links (`POST /x/m`'s `click` at the pages door). */
  landingClicks?: MeasureDeps['landingClicks'];
}

/** "Yes" and "Cookie choice" one network address (an IPv4 address, an IPv6 /64) may send in a minute: the bucket's. */
export const CONSENT_PER_ADDRESS_MINUTE = 30;
/** ...one IPv6 /56: three times that. */
export const CONSENT_PER_56_MINUTE = 3 * CONSENT_PER_ADDRESS_MINUTE;
/** ...one IPv6 /48: ten times that. */
export const CONSENT_PER_48_MINUTE = 10 * CONSENT_PER_ADDRESS_MINUTE;
/** The most networks the wider caps hold in a minute: past it the minute starts over. */
const NETWORKS_MAX = 50_000;

const yesBody = z.object({ language: z.string().max(20).optional() }).strict();

const doorQuery = z.object({ door: z.string().regex(DOOR_KEY_RE).max(96), language: z.string().max(20).optional() }).strict();
const answerEnum = z.enum(['yes', 'no']);
const choiceBody = z
  .object({
    door: z.string().regex(DOOR_KEY_RE).max(96),
    groups: z.object({ measure: answerEnum.optional(), remember: answerEnum.optional(), link: answerEnum.optional() }).strict().optional(),
    optOut: z.boolean().optional(),
    language: z.string().max(20).optional(),
  })
  .strict();

/**
 * Whether a request is a browser's own page on this host asking. The host is
 * compared alone, as the staff origin check compares it (`security/csrf.ts`):
 * behind a proxy that ends TLS and is not trusted (no `ADMINIUM_TRUST_PROXY`),
 * the request reads as `http` while the visitor's page is `https`. Where the
 * browser sends `Sec-Fetch-Site`, it still tells a page on another scheme,
 * port or site apart.
 */
export function sameOriginOf(request: Pick<FastifyRequest, 'headers' | 'host'>): boolean {
  const origin = request.headers.origin;
  if (typeof origin !== 'string') return false;
  const originHost = hostOf(origin);
  if (originHost === null || originHost !== normalizeHost(request.host)) return false;
  const site = request.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin') return false;
  // A known bot or script, or a prefetch, never answers the banner.
  return !isKnownBot(request.headers['user-agent']) && !isPrefetch(request.headers);
}

/** The /56 and /48 caps of one process: a minute from each network's first answer. */
function widerCaps(now: () => number): (ip: string) => boolean {
  const seen = new Map<string, { since: number; count: number }>();
  return (ip) => {
    const at = now();
    if (seen.size > NETWORKS_MAX) {
      for (const [network, one] of seen) if (at - one.since >= 60_000) seen.delete(network);
      if (seen.size > NETWORKS_MAX) seen.clear();
    }
    const nets: { network: string; max: number; held: { since: number; count: number } }[] = [];
    for (const [bits, max] of [[56, CONSENT_PER_56_MINUTE], [48, CONSENT_PER_48_MINUTE]] as const) {
      const network = ipv6Network(ip, bits);
      if (network === null) continue;
      const kept = seen.get(network);
      nets.push({ network, max, held: kept === undefined || at - kept.since >= 60_000 ? { since: at, count: 0 } : kept });
    }
    if (nets.some((one) => one.held.count >= one.max)) return false;
    for (const one of nets) seen.set(one.network, { since: one.held.since, count: one.held.count + 1 });
    return true;
  };
}

export function xConsentRoutes(deps: XConsentDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const visitors = visitorsRepo(meta);
  const wider = widerCaps(now);
  const config = {
    rateLimitBucket: 'x-consent' as const,
    // Counted by network: an IPv6 address rotated within its /64 is one counter.
    rateLimitSubject: async (request: FastifyRequest) => `net:${rateAddress(request.ip)}`,
    // The origin check is this route's own; a signed-in person's session is not read here.
    csrf: 'origin' as const,
    audit: auditExempt('a stranger answering the visitor banner: the visitor row is the record; a stranger is not an actor the audit log names'),
  };

  return async (app) => {
    tagRoutes(app, 'public');
    strangerDoor(app);
    // Never framed, never cached, no referrer: the `/x/` doors' own last word.
    xDoorHeaders(app, { framed: () => false, websites: async () => [], previewing: () => false });

    app.post('/x/consent/visit', { config, schema: { hide: true, body: yesBody } }, async (request, reply) => {
      if (!sameOriginOf(request)) return reply.status(403).send({ state: 'refused' });
      if (!wider(request.ip)) return reply.status(429).send({ state: 'too-many' });
      if ((await deps.levelNow()) !== 'visitor' || (await formsReach(meta, deps, request)).state !== 'reachable' || !(await ownPagesHost(meta, request))) {
        return reply.status(404).send({ state: 'not-asked' });
      }
      // A browser that said yes already keeps its visitor (kept, or still waiting for its first view).
      const already = visitorProofOf(deps.key, request);
      if (already !== null) {
        if ((await visitors.find(already.id)) !== null) return { state: 'yes' };
        const since = await visitorSince(meta);
        if (since !== null && already.saidYesAt >= since && pendingYes(already, now())) return { state: 'yes' };
      }
      const banner = await bannerWords(meta, bannerLocaleOf(request.body.language));
      // Nothing is written here: the cookie carries the "yes" until a counted view makes its row.
      const made = newVisitor(deps.key, { at: now(), wordingVersion: banner.version });
      setVisitorCookie(request, reply, made.value);
      return { state: 'yes' };
    });

    // ── /x/choice ─────────────────────────────────────────────
    const choices = deps.choices;
    const snapshot = deps.snapshot;
    if (choices !== undefined && snapshot !== undefined) {
      const ledger = viewLedgerRepo(meta);
      const blockOf = (request: FastifyRequest, door: DoorKey) => choices.block({ ip: request.ip, headers: request.headers, protocol: request.protocol }, door);

      // A read: no origin asked (a page's script on this host reads it; another site's cannot read the answer).
      app.get('/x/choice', { config: { rateLimitBucket: 'x-consent' as const }, schema: { hide: true, querystring: doorQuery } }, async (request) => {
        // What is counted, read again when what is held is a few seconds old.
        await deps.levelNow().catch(() => undefined);
        const block = blockOf(request, request.query.door as DoorKey);
        const stored = storedChoiceOf(deps.key, request);
        // An answer this browser holds (the choice cookie, or the visitor cookie of a yes to being remembered): where
        // one is held, "Visit counting" is shown at every place of the host, so a yes can be taken back anywhere.
        const held = stored !== null || visitorProofOf(deps.key, request) !== null;
        const since: Partial<Record<(typeof CHOICE_GROUPS)[number], number>> = {};
        for (const group of CHOICE_GROUPS) if (block.said[group] === 'yes' && stored?.groups[group] !== undefined) since[group] = stored.groups[group]!.at;
        const language = request.query.language;
        // The words only for a banner that draws them, and none while they wait for a legal read: nothing shows them.
        let words = {};
        if (language !== undefined && !VISIT_WORDING_AWAITS_LEGAL_READ) {
          const { noticeUrl } = await privacyNoticeOf(meta);
          // A language the kit ships reads its own words; another, the English with what a person wrote there.
          const tag = bcp47(language);
          words = { words: visitBannerWords(tag, await kitWordsWritten(meta, tag)), privacyNotice: noticeUrl !== null && isHttpsPageUrl(noticeUrl) ? noticeUrl : null };
        }
        return { state: 'ok', ...block, held, since, awaitingLegalRead: VISIT_WORDING_AWAITS_LEGAL_READ, ...words };
      });

      // Where a yes to being remembered makes the visitor cookie: the install's own pages, or a host one of the app's
      // customer surfaces answers when the door is that app's or its site's (its own customer side asks there).
      const rememberedHere = async (request: FastifyRequest, door: DoorKey): Promise<boolean> =>
        (await ownPagesHost(meta, request)) || appSurfaceHost(await request.server.surfaceSettings?.read(), door, request.host);

      app.post('/x/choice', { config, schema: { hide: true, body: choiceBody } }, async (request, reply) => {
        if (!sameOriginOf(request)) return reply.status(403).send({ state: 'refused' });
        if (!wider(request.ip)) return reply.status(429).send({ state: 'too-many' });
        const door = request.body.door as DoorKey;
        await deps.levelNow().catch(() => undefined);
        const snap = snapshot();
        const versions = versionsOf(snap);
        const held = storedChoiceOf(deps.key, request) ?? { groups: {}, optOut: false };
        const next: StoredChoice = { groups: { ...held.groups }, optOut: request.body.optOut ?? held.optOut };
        const at = now();
        const day = new Date(at).toISOString().slice(0, 10);
        for (const group of CHOICE_GROUPS) {
          const said = request.body.groups?.[group];
          if (said === undefined) continue;
          const before = held.groups[group];
          next.groups[group] = { said, at, version: versions[group] };
          // One answer counted per change of mind: the same answer to the same words again counts nothing.
          if (before === undefined || before.said !== said || before.version !== versions[group]) {
            await ledger.answer(group, versions[group], day, said).catch((error: unknown) => request.log.warn({ err: error }, 'a banner answer could not be counted in the ledger'));
          }
        }
        setChoiceCookie(request, reply, deps.key, next);
        const remember = request.body.groups?.remember;
        if (remember === 'no') {
          // Being remembered withdrawn: the visitor and their visits go, as "Cookie choice" then "No" does.
          const proof = visitorProofOf(deps.key, request);
          if (proof !== null) await visitors.forget(proof.id);
          clearVisitorCookie(request, reply);
        } else if (remember === 'yes' && snap.offered('perVisitor', door) && (await formsReach(meta, deps, request)).state === 'reachable' && (await rememberedHere(request, door))) {
          const already = visitorProofOf(deps.key, request);
          if (already === null || (await visitors.find(already.id)) === null) {
            const banner = await bannerWords(meta, bannerLocaleOf(request.body.language));
            const made = newVisitor(deps.key, { at, wordingVersion: banner.version });
            appendCookie(reply, setVisitorCookieValue(request, made.value));
          }
        }
        // What the page is told now: decided on the answers just given.
        const asked = choices.askOf({ ip: request.ip, headers: request.headers, protocol: request.protocol }, null);
        return { state: 'ok', ...choiceBlockOf(snap, door, { ...asked, choice: visitorChoiceOf(next, versions, null) }) };
      });

      // ── /x/m: what a page showed and measured, after a "yes" ──
      if (deps.counter !== undefined) {
        const measure = createMeasure({ meta, counter: deps.counter, choices, snapshot, now, clicks: deps.clicks, landingClicks: deps.landingClicks });
        const measureConfig = { ...config, rateLimitBucket: 'x-measure' as const, audit: auditExempt('a stranger\'s page saying what it showed: counted, never a record of anyone') };
        app.post('/x/m', { config: measureConfig, bodyLimit: MEASURE_BODY_MAX, schema: { hide: true } }, async (request, reply) => {
          if (!sameOriginOf(request)) return reply.status(403).send({ state: 'refused' });
          await deps.levelNow().catch(() => undefined);
          const answer = await measure(request);
          return answer === 403 ? reply.status(403).send({ state: 'refused' }) : reply.status(204).send();
        });
      }
    }

    app.delete('/x/consent/visit', { config, schema: { hide: true } }, async (request, reply) => {
      if (!sameOriginOf(request)) return reply.status(403).send({ state: 'refused' });
      const proof = visitorProofOf(deps.key, request);
      if (proof !== null) await visitors.forget(proof.id);
      clearVisitorCookie(request, reply);
      return { state: 'withdrawn' };
    });
  };
}
