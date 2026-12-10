// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHERE A STRANGER CAME FROM (plan 89 V3, N6 and N12): noted at the page, taken at the first counted read.
 *
 * A public page's HTML is what a visitor's browser opens from a link: its `Referer` names the site they came from,
 * and its address the campaign their link named (`utm_source`, `utm_medium`, `utm_campaign`). The count happens later,
 * at the page's data read, whose `Referer` is the page itself. So every public HTML answer calls
 * {@link Arrivals.note}, which holds what it read, briefly, and the counter's first counted read from the same browser
 * takes it ({@link Arrivals.take}) and counts it as the view's facets.
 *
 * ─── WHAT IS HELD ──────────────────────────────────────────────────────────
 * - Nothing unless `decide('source' | 'campaign' | 'referrer', door, …)` answers `count` at one of the page's places: the
 *   decision comes first, before the request is read. The counter decides again, per measure, at the count.
 * - Nothing for a HEAD, a prefetch or a known bot.
 * - The site: its host alone, lower case, `www.` dropped; a search engine or a social site by its one name
 *   (`google`, never `www.google.de`); the page's own host, or none, is `(direct)`; anything that is no web address
 *   is `(other)`. Never the address's path or query.
 * - A campaign's words: lower case, spaces made one, control characters dropped, at most {@link UTM_MAX} characters;
 *   one not given is `(none)`.
 * - Under a keyed hash of the network (an IPv4 address, an IPv6 /64), the host and the browser's name, with a key
 *   made at start: no address is kept, even here. At most {@link ARRIVALS_MAX} at once, each at most
 *   {@link ARRIVAL_MS}; the oldest are let go first, from the front, one step a note.
 */
import { createHmac, randomBytes } from 'node:crypto';

import type { DoorKey } from '@adminium/meta';

import { rateAddress } from '../public-api/limiter.js';
import { isStaffRequest } from './leave-out.js';
import { isKnownBot, isPrefetch } from './bots.js';
import type { DecideRequest, TrackingSnapshot } from './signals.js';

/** How long an arrival waits for its first counted read: thirty minutes. */
export const ARRIVAL_MS = 30 * 60_000;
/** The most arrivals held at once. */
export const ARRIVALS_MAX = 50_000;
/** The longest campaign word kept. */
export const UTM_MAX = 100;
/** The longest host kept. */
const HOST_MAX = 253;

export const DIRECT = '(direct)';
export const NONE = '(none)';
export const OTHER = '(other)';

/** What one visitor arrived from. */
export interface Arrival {
  /** The folded site they came from. */
  source: string;
  utm: { source: string; medium: string; campaign: string };
  /** The full referring address, scrubbed ({@link referrerOf}). */
  referrer: string;
}

/** The part of a request an arrival reads. */
export interface ArrivalRequest {
  method?: string | undefined;
  ip: string;
  url: string;
  headers: Readonly<Record<string, string | readonly string[] | undefined>>;
  host?: string | undefined;
  /** How it came in: the visitor's choice cookie is named for it. */
  protocol?: 'http' | 'https' | undefined;
}

/**
 * Search engines and social sites by one name: a host ending in one of these (or being it) is that name. Ordered so a
 * longer suffix comes first where two could match.
 */
const KNOWN_SITES: readonly (readonly [RegExp, string])[] = [
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)search\.yahoo\.[a-z.]+$|(^|\.)yahoo\.[a-z.]+$/, 'yahoo'],
  [/(^|\.)ecosia\.org$/, 'ecosia'],
  [/(^|\.)baidu\.com$/, 'baidu'],
  [/(^|\.)yandex\.[a-z.]+$/, 'yandex'],
  [/(^|\.)qwant\.com$/, 'qwant'],
  [/(^|\.)startpage\.com$/, 'startpage'],
  [/(^|\.)search\.brave\.com$/, 'brave'],
  [/(^|\.)facebook\.com$|^fb\.me$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/^t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, 'x'],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'linkedin'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'youtube'],
  [/(^|\.)pinterest\.[a-z.]+$|^pin\.it$/, 'pinterest'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)threads\.net$/, 'threads'],
  [/(^|\.)bsky\.app$/, 'bluesky'],
  [/(^|\.)mastodon\.social$/, 'mastodon'],
  [/(^|\.)whatsapp\.com$|^wa\.me$/, 'whatsapp'],
  [/(^|\.)t\.me$|(^|\.)telegram\.org$/, 'telegram'],
  [/(^|\.)news\.ycombinator\.com$/, 'hackernews'],
];

const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

function one(headers: ArrivalRequest['headers'], name: string): string {
  const raw = headers[name];
  return typeof raw === 'string' ? raw : Array.isArray(raw) ? String(raw[0] ?? '') : '';
}

/** A host as the folding compares it: lower case, no port, no trailing dot, `www.` dropped. */
function bareHost(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '').replace(/^www\./, '');
}

/** The site a `Referer` names, folded (see the header); `ownHost` is the page's own host. */
export function foldSource(referer: string, ownHost: string | undefined): string {
  const text = referer.trim();
  if (text === '') return DIRECT;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return OTHER;
  }
  if (url.protocol === 'android-app:') {
    // An app's own referrer (`android-app://com.google.android.gm`): its package, as a host.
    const app = url.host.toLowerCase();
    return app === '' || app.length > HOST_MAX || !HOSTNAME_RE.test(app) ? OTHER : app;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return OTHER;
  const host = bareHost(url.hostname);
  if (host === '') return DIRECT;
  if (ownHost !== undefined && host === bareHost(ownHost)) return DIRECT;
  for (const [pattern, name] of KNOWN_SITES) if (pattern.test(host)) return name;
  if (host.length > HOST_MAX || !HOSTNAME_RE.test(host)) return OTHER;
  return host;
}

/** A campaign's word, normalised (see the header); `(none)` when there is none. */
export function normaliseUtm(raw: string | undefined | null): string {
  if (typeof raw !== 'string') return NONE;
  // eslint-disable-next-line no-control-regex
  const text = raw.replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().toLowerCase();
  if (text === '') return NONE;
  return [...text].slice(0, UTM_MAX).join('').trimEnd();
}

/** Webmail: a referring address from one is its host alone (its path can name a person or a message). */
const WEBMAIL = /^(mail\.google\.com|outlook\.(live|office|office365)\.com|mail\.yahoo\.[a-z.]+|mail\.proton\.me|app\.fastmail\.com|mail\.aol\.com|mail\.zoho\.[a-z.]+|(web)?mail\.[a-z0-9.-]+)$/;

/** A path segment that may name a person or a record: an e-mail address, a long digit run, a UUID, a long token. */
const PERSONAL = /@|%40|\d{5,}|[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}|^[A-Za-z0-9_-]{24,}$/i;

/** The longest referring address kept. */
export const REFERRER_MAX = 255;

/**
 * The full referring address (S7, N12) of a page's `Referer`: the site's host and the first two path segments, lower
 * case, its query and fragment dropped; a segment that looks like an e-mail address, a long digit run, a UUID or a
 * long token is `*`. A search engine or a social site is its one name, webmail its host, never a path (their paths
 * name a person, a message or a search). The page's own host, or none, is `(direct)`.
 */
export function referrerOf(referer: string, ownHost: string | undefined): string {
  const source = foldSource(referer, ownHost);
  if (source === DIRECT || source === OTHER) return source;
  let url: URL;
  try {
    url = new URL(referer.trim());
  } catch {
    return OTHER;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return source;
  const host = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
  // A search engine or a social site: its one name; webmail: its host. Never a path for either.
  if (source !== host) return source;
  if (WEBMAIL.test(host)) return host;
  const segments = url.pathname
    .split('/')
    .filter((part) => part !== '')
    .slice(0, 2)
    // eslint-disable-next-line no-control-regex
    .map((part) => part.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').toLowerCase())
    .map((part) => (PERSONAL.test(part) ? '*' : part.slice(0, 60)));
  const text = segments.length === 0 ? host : `${host}/${segments.join('/')}`;
  return text.length > REFERRER_MAX ? text.slice(0, REFERRER_MAX) : text;
}

/** What a page's request says the visitor arrived from. */
export function arrivalOf(request: Pick<ArrivalRequest, 'url' | 'headers' | 'host'>): Arrival {
  const query = request.url.includes('?') ? new URLSearchParams(request.url.slice(request.url.indexOf('?') + 1)) : new URLSearchParams();
  return {
    source: foldSource(one(request.headers, 'referer'), request.host ?? one(request.headers, 'host')),
    referrer: referrerOf(one(request.headers, 'referer'), request.host ?? one(request.headers, 'host')),
    utm: { source: normaliseUtm(query.get('utm_source')), medium: normaliseUtm(query.get('utm_medium')), campaign: normaliseUtm(query.get('utm_campaign')) },
  };
}

export interface Arrivals {
  /** A public page was answered: hold where its visitor came from, when a place of the page measures it. */
  note(request: ArrivalRequest, doors: readonly DoorKey[]): void;
  /** The arrival of this request's browser, once: the next take finds none. */
  take(request: Pick<ArrivalRequest, 'ip' | 'headers' | 'host'>): Arrival | null;
  /** How many are held (a test seam). */
  size(): number;
}

export function createArrivals(deps: { snapshot: () => TrackingSnapshot; askOf?: ((request: ArrivalRequest) => DecideRequest) | undefined; now?: () => number }): Arrivals {
  const now = deps.now ?? Date.now;
  const key = randomBytes(32);
  const held = new Map<string, { at: number; arrival: Arrival }>();

  const labelOf = (request: Pick<ArrivalRequest, 'ip' | 'headers' | 'host'>): string =>
    createHmac('sha256', key)
      .update(JSON.stringify([rateAddress(request.ip), bareHost(request.host ?? one(request.headers, 'host')), one(request.headers, 'user-agent')]))
      .digest('base64url');

  return {
    note(request, doors) {
      try {
        if ((request.method ?? 'GET') !== 'GET' || doors.length === 0) return;
        // The decision first: nothing is read where no place of the page measures where visitors come from.
        const snap = deps.snapshot();
        // Left out (C5): an address range is checked before any lookup; staff and query parameters with it.
        if (snap.leaveOut.leaves(request) || (snap.leaveOut.staff && isStaffRequest(request))) return;
        // The visitor's own "no", Global Privacy Control, a region that asks: decided before anything is held (PL-11).
        const asked: DecideRequest = deps.askOf !== undefined ? deps.askOf(request) : { headers: request.headers, country: null, choice: {} };
        if (!doors.some((door) => (['source', 'campaign', 'referrer'] as const).some((measure) => snap.decide(measure, door, asked) === 'count'))) return;
        if (isKnownBot(request.headers['user-agent']) || isPrefetch(request.headers)) return;
        const at = now();
        const label = labelOf(request);
        held.delete(label);
        for (const [one, entry] of held) {
          if (held.size < ARRIVALS_MAX && at - entry.at < ARRIVAL_MS) break;
          held.delete(one);
        }
        held.set(label, { at, arrival: arrivalOf(request) });
      } catch {
        // Counting never stops a page.
      }
    },

    take(request) {
      const label = labelOf(request);
      const entry = held.get(label);
      if (entry === undefined) return null;
      held.delete(label);
      return now() - entry.at < ARRIVAL_MS ? entry.arrival : null;
    },

    size: () => held.size,
  };
}

/** What the server decorates itself with, so a page's sender notes its arrival without being handed the counter. */
export type NoteArrival = (request: ArrivalRequest, doors: readonly DoorKey[]) => void;

/**
 * A public page's HTML was answered with 200: note where its visitor came from, at these places. Does nothing on a
 * server that counts nothing (no `noteArrival` decoration: a test's bare app).
 */
export function noteArrivalOn(server: unknown, request: ArrivalRequest, doors: readonly DoorKey[]): void {
  const note = (server as { noteArrival?: unknown } | null)?.noteArrival;
  if (typeof note === 'function') (note as NoteArrival)(request, doors);
}
