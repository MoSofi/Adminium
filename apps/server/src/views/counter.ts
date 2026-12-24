// SPDX-License-Identifier: MIT
/**
 * THE VIEW COUNTER: how many times strangers saw a landing page or a form,
 * per day, and (at "Per visitor", after a "yes") which pages one visitor saw.
 *
 * A door calls {@link ViewCounter.count} at the data read of a live thing:
 * the pages door for a landing page (`page`), the forms door for a form on
 * its own page or in a frame (`form-page`), for a form block that came near
 * the screen on a landing page (`form-opened`, with the page's key as its
 * place) and, after an answer's write stood, `form-sent`. `count` returns at
 * once, never throws and never waits on the store: no failure of counting
 * ever reaches a door, and nothing about counting can turn a page off.
 *
 * ─── WHAT IS LEFT OUT ──────────────────────────────────────────────────────
 * - everything while the level (`privacy.tracking`) is `off`;
 * - a view by a known bot, crawler, link preview, monitor, headless browser
 *   or script, or a prefetch (`bots.ts`). A link scanner that fetches only
 *   the HTML never reaches a data read at all;
 * - a repeat view within {@link DEDUPE_MS} from the same network address (an
 *   IPv4 address, an IPv6 /64) of the same thing, kind and place. Held in
 *   memory only, under a hash with a key made at start, so no address is
 *   kept even there; at most {@link DEDUPE_MAX} entries, the oldest let go
 *   first, from the front (a mark seen again moves to the back), so a full
 *   map costs one step a view, never a walk. A browser that objected ("Don't
 *   measure my visits", or Global Privacy Control or Do Not Track read as
 *   that) is never marked: its plain view is counted with nothing of its
 *   address used, and a reload may count twice;
 * - a page change a site's own script told of (a page shown again from the
 *   back-forward cache, `beacon`), unless the visitor said "yes" to the
 *   `measure` group or is known to be outside the EU, the EEA, the UK and
 *   Switzerland: a request whose only purpose is counting, sent by the
 *   page's script, is held to the script's asking;
 * - a key the table cannot hold (an empty or too-long thing or place).
 *
 * A sent form (`form-sent`) is an event, not a view: every answer kept is
 * counted, whoever sent it (the answer door has already refused traps,
 * failed checks and refusals); only the level stops it.
 *
 * ─── HOW IT IS WRITTEN ─────────────────────────────────────────────────────
 * Counts are added up in memory by install, kind, thing, place and quarter
 * hour (UTC), and {@link ViewCounter.flush} (every minute, and on shutdown)
 * turns each quarter into the business's day (the thing's database's time
 * zone, else UTC; every zone is a whole number of quarters from UTC) and adds
 * each day's sum to its row with the meta store's portable add. A flush
 * never writes a zero and never retries: the counts are swapped out before
 * the writes, a failure is logged once and that minute dropped (a stuck
 * store would otherwise grow the map without bound). The level is read again
 * at each flush, so a server switched to Off writes nothing after it, in
 * every process, and at most {@link LEVEL_FRESH_MS} after a view asks for it
 * ({@link ViewCounter.levelNow}). At most {@link PENDING_MAX} keys wait for
 * one flush.
 *
 * At "Per visitor" a counted view (never a send) of a visitor who said yes
 * (their cookie is present, and not in a frame) also waits as a visit, written in the same
 * flush, many in one insert; a "yes" whose visitor row is not written yet
 * becomes one then (`views/visitor.ts` `admit`, capped per network), and a
 * visit whose visitor is gone by then is dropped by the store.
 *
 * Going down from "Per visitor" deletes every visitor at once
 * (`tracking.ts`); each process, at its next flush after it sees the level
 * go down, deletes them all once more ({@link ViewCounterDeps.dropVisitors}):
 * a process that wrote a visitor in the moment between the change and its
 * own reading of it leaves nothing behind. Remembering visitors turned off at
 * one place alone deletes that place's visits the same way, twice
 * ({@link ViewCounterDeps.dropDoorVisits}).
 *
 * ─── WHAT IS COUNTED ───────────────────────────────────────────────────────
 * The setting is `analytics.tracking`, held as one frozen snapshot per read
 * (`signals.ts`); "the level" is what it reads as (Off, Counts only, Per
 * visitor) for what still asks a level. Every count asks `decide('views', …)`
 * at its place (a landing page and a form block on it: `pages`; a form on its
 * own page or in a frame, and a sent form: `forms`), and every visit
 * `decide('perVisitor', …)` with the visitor's cookie as their "yes".
 *
 * ─── WHERE VISITORS CAME FROM ──────────────────────────────────────────────
 * A counted view (never a send) where `decide('source' | 'campaign', …)`
 * answers `count` takes its browser's arrival, noted at the page's HTML
 * (`arrival.ts`), and adds one value per dimension of each measure that
 * counts: `source`; `utm_source`, `utm_medium`, `utm_campaign`. They wait by
 * install, kind, door, dimension, value and quarter hour, at most
 * {@link FACETS_MAX}; a view whose values would pass it is dropped whole, so a
 * dimension's values always sum to the views it was measured for. They are
 * written in the same flush ({@link ViewCounterDeps.addFacets}).
 *
 * The full referring address comes with the arrival too, where `referrer` counts. Every counted view (not only
 * the first) adds its country (`(unknown)` when it is not known), its device type, browser and system and its
 * language, each where its measure counts, from closed lists (`facets.ts`).
 *
 * ─── A DAY'S DIFFERENT VISITORS ────────────────────────────────────────────
 * Where `decide('visitors', …)` counts, a counted view (never a send) waits
 * with its browser's network and user agent until the next flush (at most
 * {@link VISITOR_MARKS_MAX}, in memory only). The flush hashes each under its
 * install's salt of the business's day (`adminium_view_salts`, shared by every
 * process, deleted once that day has ended: {@link ViewCounterDeps.visitors}),
 * adds the hash to the door's sketch of the day and merges it into the stored
 * one. Nothing of the visitor outlives the flush: neither address, agent nor
 * hash, only the registers.
 *
 * ─── A SIGNED-IN CUSTOMER'S ACTIVITY ───────────────────────────────────────
 * A kept look at a row (`row-view`) by a customer signed in on the app's
 * customer side, where `decide('customer', …)` counts (their "yes" to the
 * `link` group; never below it), waits with its entry and a way to find the
 * customer's own row; the flush finds that row and writes the look
 * ({@link ViewCounterDeps.addActivity}).
 */
import { createHash, createHmac, randomBytes } from 'node:crypto';

import { addHash, emptySketch, trackingWith, type CustomerActivityInput, type Sketch, type AnalyticsTracking, type DoorKey, type FacetDim, type ViewFacetCount, type VisitInput } from '@adminium/meta';

import { ipv6Network, rateAddress } from '../public-api/limiter.js';
import type { Arrival } from './arrival.js';
import { isPrefetch, isKnownBot } from './bots.js';
import { browserOf, deviceOf, languageOf, systemOf } from './facets.js';
import { isStaffRequest } from './leave-out.js';
import { TRACKING_LEVELS, type TrackingLevel } from './level.js';
import { knownOutsideStrict, trackingSnapshot, type DecideRequest, type TrackingSnapshot } from './signals.js';
import type { Newcomer, VisitorProof } from './visitor.js';

/**
 * What is counted: a landing page, a form on its own page or in a frame, a form block opened on a page, a form sent,
 * a site's page (at the site's door, `site:<app>`, which the sites door names), and a look at one row of
 * an app's entry marked `counted` (`row-view`: at the app's door, `app:<app>`, with the row's table as its place),
 * and a screen of an app's customer side its page said it showed (`app-screen`, by the screen's name, at the app's door).
 */
export const VIEW_KINDS = ['page', 'form-page', 'form-opened', 'form-sent', 'site-page', 'row-view', 'app-screen'] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];

/** A repeat view of one thing from one address within this time is not counted again: thirty minutes. */
export const DEDUPE_MS = 30 * 60_000;
/** The most addresses the repeat check holds: the oldest are let go past it. */
export const DEDUPE_MAX = 50_000;
/** The most counts that wait for one flush; past it, new keys wait for the next minute. */
export const PENDING_MAX = 20_000;
/** The most visits that wait for one flush. */
export const VISITS_MAX = 20_000;
/** The most facet values that wait for one flush; a view whose values would pass it is dropped whole. */
export const FACETS_MAX = 40_000;
/** The most views whose visitor waits for one flush; past it a view is still counted, its visitor not. */
export const VISITOR_MARKS_MAX = 20_000;
/** The most signed-in customers' looks that wait for one flush. */
export const ACTIVITY_PENDING_MAX = 5_000;
/** How long the level held in memory is trusted before a view asks the settings again. */
export const LEVEL_FRESH_MS = 5_000;
/** The longest thing and place a count keeps (the table's widths). */
const THING_MAX = 64;
const INSTALL_MAX = 64;

/**
 * The kinds counted at a site's or an app's own door (`site:<key>`, `app:<key>`): a site's pages, an app's customer
 * side's screens and counted rows. Each keeps a visit on a visitor who said yes to being remembered, as a page's and a
 * form's views do.
 */
export const OWN_DOOR_KINDS: readonly ViewKind[] = ['site-page', 'row-view', 'app-screen'];

/**
 * The public place a kind is counted at (the doors): a form block opened on a landing page is the page's. A
 * site's page is at its site's own door, which only the count names (`site:<app>`): null here.
 */
export function doorOfKind(kind: ViewKind): DoorKey | null {
  if (kind === 'site-page' || kind === 'row-view' || kind === 'app-screen') return null;
  return kind === 'page' || kind === 'form-opened' ? 'pages' : 'forms';
}

/** The kinds counted at a place: whose visits go when remembering visitors is turned off there (a site keeps none yet). */
export function kindsOfDoor(door: DoorKey): ViewKind[] {
  return VIEW_KINDS.filter((kind) => doorOfKind(kind) === door);
}

/** A site's own door, by its app's key: what a site's page is counted at. */
export function siteDoor(appKey: string): DoorKey {
  return `site:${appKey}`;
}

/** An app's customer side's door, by its app's key: what a look at a counted row is counted at. */
export function appDoor(appKey: string): DoorKey {
  return `app:${appKey}`;
}

/** What an old level counts, as a setting (a counter given a level rather than the setting: tests, and `setLevel`). */
export function trackingOfLevel(level: TrackingLevel): AnalyticsTracking {
  return trackingWith(level === 'off' ? [] : level === 'counts' ? ['views'] : ['views', 'perVisitor'], null);
}

/** A quarter of an hour: every time zone's offset from UTC is a whole number of them. */
const QUARTER_MS = 15 * 60_000;

/** The part of a request the counter reads. */
export interface CountedRequest {
  ip: string;
  headers: Readonly<Record<string, string | readonly string[] | undefined>>;
  /** How it came in, as the server sees it: the visitor's cookie is named for it. */
  protocol?: 'http' | 'https' | undefined;
  /** The host it came on: a visitor's row keeps it. */
  host?: string | undefined;
  /** The address asked for, path and query: a query parameter left out is read from it. */
  url?: string | undefined;
}

/** One count, as a door asks for it. */
export interface CountInput {
  /** The add-on install that holds the thing (its `adminium_manifests` id); nothing is counted without one. */
  installId: string | undefined;
  kind: ViewKind;
  /** The counted row's key, as text: a live page's, a live form's. */
  thing: string;
  /** The page key a form sat on; none (or `''`) on its own page or in a frame. */
  place?: string | undefined;
  /** The stranger's request. */
  request: CountedRequest;
  /** Drawn in a frame on another website: counted, but never a visitor's (no cookie is read). */
  framed?: boolean | undefined;
  /**
   * The public place it is counted at, when the kind alone does not say (a site's page: `site:<app>`); a kind
   * that says its own place keeps it. A count with no place is not counted.
   */
  door?: DoorKey | undefined;
  /**
   * A customer signed in on the app's customer side: the entry read, and their own row, found only when the
   * look is kept (at the flush, never before the decision).
   */
  customer?: { entry: string; claimed: () => Promise<{ table: string; row: string } | null> } | undefined;
  /** Told by the page's own script, not read by a page load (a site's page shown again from the back-forward cache). */
  beacon?: boolean | undefined;
}

/** What a page's script measured of one visit: each value a bucket, at the thing's kind and door. */
export interface MeasureInput {
  installId: string;
  kind: ViewKind;
  door: DoorKey;
  request: CountedRequest;
  /** One value per dimension, each already a bucket of a closed list, or a name the page's own document gives. */
  values: readonly (readonly [FacetDim, string])[];
  /** The measure that must count for these to be kept: what a page's script measured, unless they are clicks. */
  measure?: 'measure' | 'clicks' | undefined;
}

export interface ViewCounter {
  /** Count one view (see the header). Never throws, never waits. */
  count(input: CountInput): void;
  /**
   * Keep what a page's script measured (`POST /x/m`), where the `measure` measure counts: added to the
   * breakdowns, never to a view. Answers whether it was kept. Never throws, never waits.
   */
  measure(input: MeasureInput): boolean;
  /** Write what was counted so far. Safe to call concurrently. */
  flush(): Promise<void>;
  /** The level as this process holds it. */
  level(): TrackingLevel;
  /** The level changed here (the Privacy page's save): used at once. */
  setLevel(level: TrackingLevel): void;
  /** What is counted, as this process holds it. */
  snapshot(): TrackingSnapshot;
  /** What is counted changed here (Tracking's save): used at once. */
  setTracking(tracking: AnalyticsTracking): void;
  /** Read the level again from the settings. */
  refresh(): Promise<TrackingLevel>;
  /** The level, read again from the settings when what is held is older than {@link LEVEL_FRESH_MS}. */
  levelNow(): Promise<TrackingLevel>;
  /** Counts, visits, facet values and visitor marks waiting for the next flush (a test seam). */
  pending(): { counts: number; visits: number; facets: number; visitors: number; activity: number };
}

export interface ViewCounterDeps {
  /** Adds one day's views to its row (`viewDaysRepo.add`). */
  add: (count: { installId: string; kind: string; thing: string; place: string; day: string; views: number }) => Promise<void>;
  /**
   * Writes visits, dropping those of visitors no longer there
   * (`visitorsRepo.addVisits`), after the rows of the "yes"es whose first
   * counted view these are (`newcomers`, `views/visitor.ts` `admit`).
   */
  addVisits?: ((visits: readonly VisitInput[], newcomers: readonly Newcomer[]) => Promise<number>) | undefined;
  /** Deletes every visitor and visit: the second pass after the level went down from "Per visitor". */
  dropVisitors?: (() => Promise<unknown>) | undefined;
  /** Deletes one place's visits: the second pass after remembering visitors was turned off there alone. */
  dropDoorVisits?: ((door: DoorKey) => Promise<unknown>) | undefined;
  /**
   * Deletes the visits kept at sites' and apps' doors where remembering visitors is no longer offered (`offered`
   * says, per door): after any change of the setting while it is on somewhere, since such a door follows the server's
   * switch unless it has its own.
   */
  dropOwnDoorVisits?: ((offered: (door: DoorKey) => boolean) => Promise<unknown>) | undefined;
  /** Adds views by dimension (`viewFacetsRepo.add`): where visitors came from. */
  addFacets?: ((counts: readonly ViewFacetCount[]) => Promise<unknown>) | undefined;
  /**
   * A day's different visitors: the install's salt of a day, made when there is none (`viewSaltsRepo.saltOf`);
   * a door's sketch of a day merged into the stored one (`viewVisitorsRepo.merge`); and an install's salts of the
   * days before one deleted (`viewSaltsRepo.forget`), asked once a day per install, when its day has turned.
   */
  visitors?:
    | {
        saltOf: (installId: string, day: string) => Promise<string>;
        merge: (key: { installId: string; kind: string; door: string; day: string }, sketch: Sketch) => Promise<unknown>;
        forget: (installId: string, today: string) => Promise<unknown>;
      }
    | undefined;
  /** Adds a signed-in customer's looks (`customerActivityRepo.add`). */
  addActivity?: ((rows: readonly CustomerActivityInput[]) => Promise<unknown>) | undefined;
  /** Deletes one customer's looks at an install: they said no to `link` (withdrawing deletes what it kept). */
  forgetActivity?: ((key: { installId: string; claimedTable: string; claimedRow: string }) => Promise<unknown>) | undefined;
  /** The arrival noted at this request's browser's page, taken once (`arrival.ts`). */
  takeArrival?: ((request: CountedRequest) => Arrival | null) | undefined;
  /** The business's time zone for an install's things: its database's zone, else UTC. */
  zoneOf: (installId: string) => Promise<string>;
  /** What is counted, read from the settings (`analytics.tracking`). */
  readTracking?: (() => Promise<AnalyticsTracking>) | undefined;
  /** The old level, read from the settings: used when {@link readTracking} is not given. */
  readLevel?: (() => Promise<TrackingLevel>) | undefined;
  /**
   * What every decision of a count reads (`choice.ts` `Choices.askOf`): the headers, the visitor's country and what
   * they said, with the visitor cookie's proof (null where it is not read). Without it: no country, no choice.
   */
  askOf?: ((request: CountedRequest, proof: VisitorProof | null) => DecideRequest) | undefined;
  /** Whether the privacy notice is set: without it every measure but plain views is held off. Absent: set. */
  readNoticeReady?: (() => Promise<boolean>) | undefined;
  /** What the request's visitor cookie proves, or null. Read only at "Per visitor", never in a frame. */
  visitorOf?: ((request: CountedRequest) => VisitorProof | null) | undefined;
  now?: () => number;
  onError?: (error: unknown) => void;
}

/** A signed-in customer's look, until the flush finds their row. */
interface PendingActivity {
  /** A look to keep, or (withdrawn) the customer's looks at the install to delete. */
  forget?: true;
  installId: string;
  entry: string;
  thing: string;
  at: number;
  claimed: () => Promise<{ table: string; row: string } | null>;
}

/** A counted view's visitor, until the flush hashes it under the day's salt. */
interface VisitorMark {
  installId: string;
  kind: ViewKind;
  door: DoorKey;
  quarter: number;
  /** The browser's network (`rateAddress`) and user agent: never written. */
  who: string;
}

/** The 8-byte hash a sketch takes of one visitor of one install's day. */
export function visitorHash(salt: string, installId: string, who: string): Uint8Array {
  return createHash('sha256').update(salt).update('\u0000').update(installId).update('\u0000').update(who).digest();
}

interface PendingFacet {
  installId: string;
  kind: ViewKind;
  door: DoorKey;
  dim: FacetDim;
  value: string;
  quarter: number;
  views: number;
}

/** The dimensions of an arrival each measure writes. */
function facetsOf(arrival: Arrival, source: boolean, campaign: boolean, referrer: boolean): [FacetDim, string][] {
  const out: [FacetDim, string][] = [];
  if (source) out.push(['source', arrival.source]);
  if (campaign) out.push(['utm_source', arrival.utm.source], ['utm_medium', arrival.utm.medium], ['utm_campaign', arrival.utm.campaign]);
  if (referrer) out.push(['referrer', arrival.referrer]);
  return out;
}

/** A visitor whose country is not known, as the country breakdown names them. */
export const UNKNOWN_COUNTRY = '(unknown)';

interface Pending {
  installId: string;
  kind: ViewKind;
  thing: string;
  place: string;
  quarter: number;
  views: number;
}

/** The day a moment falls on in a time zone, `YYYY-MM-DD`; UTC for a zone this runtime does not know. */
export function dayIn(zone: string, at: number): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
}

const KINDS: ReadonlySet<string> = new Set(VIEW_KINDS);

export function createViewCounter(deps: ViewCounterDeps): ViewCounter {
  const now = deps.now ?? Date.now;
  const report = (error: unknown): void => {
    try {
      deps.onError?.(error);
    } catch {
      // A logger that throws is no reason to count less.
    }
  };
  // The repeat check's hashes are keyed by bytes made at start: no address is kept, even in memory.
  const dedupeKey = randomBytes(32);
  let held: TrackingSnapshot = trackingSnapshot(trackingOfLevel('counts'));
  if (deps.readTracking === undefined && deps.readLevel === undefined) throw new Error('A view counter needs readTracking or readLevel.');
  /** When the level was last read from the settings, and the read under way. */
  let readAt = Number.NEGATIVE_INFINITY;
  let reading: Promise<TrackingLevel> | null = null;
  /**
   * Every reading of the setting, and every save here, has a number, given when it begins: one that ends after a
   * newer one was taken holds an older setting, and is let go. Without it a slow read put back what a save had changed.
   */
  let asked = 0;
  let taken = 0;
  /** Set when this process saw the level go down from "Per visitor": its next flush deletes every visitor once more. */
  let wentDown = false;
  /** Whether the privacy notice was set at the last read (a save here keeps what was read). */
  let noticeHeld = true;
  /** Places where remembering visitors went off alone: their visits go once more at the next flush. */
  let doorsDown = new Set<DoorKey>();
  /** The setting last taken, and whether sites' and apps' doors are to be checked at the next flush (it changed). */
  let settingTaken = '';
  let ownDoorsToCheck = false;
  let counts = new Map<string, Pending>();
  let visits: VisitInput[] = [];
  let newcomers = new Map<string, Newcomer>();
  let facets = new Map<string, PendingFacet>();
  let facetsFull = false;
  let marks: VisitorMark[] = [];
  let activity: PendingActivity[] = [];
  let marksFull = false;
  /** Per install, the day its old salts were last let go of. */
  const forgotten = new Map<string, string>();
  const seen = new Map<string, number>();
  let full = false;

  const label = (text: string): string => createHmac('sha256', dedupeKey).update(text).digest('base64url');

  /**
   * Whether this view was counted from the same address within the window;
   * marks it otherwise. The map is kept in the order marks were set (a mark
   * set again moves to the back), so what has run its time, and past the
   * bound the oldest, is always at the front: let go from there, one step a
   * view.
   */
  function repeated(input: CountInput, at: number): boolean {
    const address = rateAddress(input.request.ip);
    const key = label(JSON.stringify([address, input.kind, input.installId, input.thing, input.place ?? '']));
    const last = seen.get(key);
    if (last !== undefined && at - last < DEDUPE_MS) return true;
    seen.delete(key);
    for (const [one, when] of seen) {
      if (seen.size < DEDUPE_MAX && at - when < DEDUPE_MS) break;
      seen.delete(one);
    }
    seen.set(key, at);
    return false;
  }

  function countOne(input: CountInput): void {
    const snap = held;
    if (snap.level === 'off') return;
    const { installId, kind, thing } = input;
    const place = input.place ?? '';
    if (installId === undefined || installId === '' || installId.length > INSTALL_MAX) return;
    if (!KINDS.has(kind) || thing === '' || thing.length > THING_MAX || place.length > THING_MAX) return;
    const door = doorOfKind(kind) ?? input.door;
    if (door === undefined) return;
    // Left out, before any lookup: an address range, a query parameter, signed-in staff.
    if (snap.leaveOut.leaves(input.request) || (snap.leaveOut.staff && isStaffRequest(input.request))) return;
    // The visitor's cookie is their "yes" to being remembered, read only where remembering is on and never in a frame.
    // A page's and a form's views keep a visit, and a site's pages and an app's customer side's (its screens, its
    // counted rows): each asks with the banner. A site's page told by its script (`beacon`) only where it counts.
    const remembers = kind !== 'form-sent' && (doorOfKind(kind) !== null || OWN_DOOR_KINDS.includes(kind)) && input.framed !== true && deps.visitorOf !== undefined && snap.offered('perVisitor', door);
    const proof = remembers ? deps.visitorOf!(input.request) : null;
    // What the visitor said and where they are: the signed choice, their country, the visitor cookie as a "yes".
    const asked: DecideRequest =
      deps.askOf !== undefined ? deps.askOf(input.request, proof) : { headers: input.request.headers, country: null, choice: proof === null ? {} : { groups: { remember: 'yes' } } };
    if (snap.decide('views', door, asked) !== 'count') return;
    // A count only the page's script sent: as the script's own measures are asked (see the header).
    if (input.beacon === true && asked.choice?.groups?.measure !== 'yes' && !knownOutsideStrict(asked.country)) return;
    const at = now();
    if (kind !== 'form-sent') {
      if (isKnownBot(input.request.headers['user-agent']) || isPrefetch(input.request.headers)) return;
      // A browser that objected is never marked by its address: its view counts, nothing more is made of it.
      const objected = asked.choice?.optOut === true || snap.honoursGpc(asked);
      if (!objected && repeated(input, at)) return;
    }
    const quarter = Math.floor(at / QUARTER_MS) * QUARTER_MS;
    const id = JSON.stringify([installId, kind, thing, place, quarter]);
    const pending = counts.get(id);
    let kept = true;
    if (pending !== undefined) pending.views += 1;
    else if (counts.size < PENDING_MAX) counts.set(id, { installId, kind, thing, place, quarter, views: 1 });
    else {
      kept = false;
      if (!full) {
        full = true;
        report(new Error('The view counter is full until its next write: new counts this minute are dropped.'));
      }
    }
    if (kept && kind !== 'form-sent' && deps.addFacets !== undefined) {
      const dims: [FacetDim, string][] = [];
      // Where the visitor came from: the first counted view of their browser takes what its page noted.
      if (deps.takeArrival !== undefined) {
        const source = snap.decide('source', door, asked) === 'count';
        const campaign = snap.decide('campaign', door, asked) === 'count';
        const referrer = snap.decide('referrer', door, asked) === 'count';
        const arrival = source || campaign || referrer ? deps.takeArrival(input.request) : null;
        if (arrival !== null) dims.push(...facetsOf(arrival, source, campaign, referrer));
      }
      // What every counted view says of its browser: one value per dimension of each measure that counts.
      if (snap.decide('country', door, asked) === 'count') dims.push(['country', asked.country ?? UNKNOWN_COUNTRY]);
      if (snap.decide('device', door, asked) === 'count') {
        const headers = input.request.headers;
        dims.push(['device', deviceOf(headers)], ['browser', browserOf(headers)], ['os', systemOf(headers)]);
      }
      if (snap.decide('language', door, asked) === 'count') dims.push(['language', languageOf(input.request.headers)]);
      if (dims.length > 0) {
        const ids = dims.map(([dim, value]) => ({ id: JSON.stringify([installId, kind, door, dim, value, quarter]), dim, value }));
        const fresh = ids.filter((one) => !facets.has(one.id)).length;
        if (facets.size + fresh <= FACETS_MAX) {
          for (const one of ids) {
            const held = facets.get(one.id);
            if (held !== undefined) held.views += 1;
            else facets.set(one.id, { installId, kind, door, dim: one.dim, value: one.value, quarter, views: 1 });
          }
        } else if (!facetsFull) {
          facetsFull = true;
          report(new Error('The view counter\'s breakdowns are full until its next write: new ones this minute are dropped.'));
        }
      }
    }
    // A day's different visitors: the browser's network and agent wait for the flush's salt, then go.
    if (kept && kind !== 'form-sent' && deps.visitors !== undefined && snap.decide('visitors', door, asked) === 'count') {
      if (marks.length < VISITOR_MARKS_MAX) {
        const agent = input.request.headers['user-agent'];
        marks.push({ installId, kind, door, quarter, who: `${rateAddress(input.request.ip)}|${typeof agent === 'string' ? agent.slice(0, 512) : ''}` });
      } else if (!marksFull) {
        marksFull = true;
        report(new Error('The view counter\'s visitors are full until its next write: new visitors this minute are not counted.'));
      }
    }
    // A signed-in customer's look: only a kept look at a row, only where they said yes (never below a yes, O1 B).
    if (kept && kind === 'row-view' && input.customer !== undefined && deps.addActivity !== undefined && activity.length < ACTIVITY_PENDING_MAX && snap.decide('customer', door, asked) === 'count') {
      activity.push({ installId, entry: input.customer.entry, thing, at, claimed: input.customer.claimed });
    } else if (input.customer !== undefined && deps.forgetActivity !== undefined && asked.choice?.groups?.link === 'no' && activity.length < ACTIVITY_PENDING_MAX) {
      // They said no to linking (or took their yes back): what was kept of them at this install goes at the flush.
      activity.push({ forget: true, installId, entry: input.customer.entry, thing, at, claimed: input.customer.claimed });
    }
    // A visitor's visit: a view (never a send, which the answer's own join records), only at "Per visitor",
    // only on the install's own pages, only with their cookie.
    if (proof !== null && visits.length < VISITS_MAX && snap.decide('perVisitor', door, asked) === 'count') {
      visits.push({ visitorId: proof.id, installId, kind, thing, at });
      // The first view of a "yes" may make its visitor row at the flush: kept with keyed labels of its networks, never the address.
      if (!newcomers.has(proof.id)) {
        const wide = ipv6Network(input.request.ip, 48);
        newcomers.set(proof.id, { proof, host: input.request.host ?? '', at, networks: { address: label(`a|${rateAddress(input.request.ip)}`), wide: wide === null ? null : label(`w|${wide}`) } });
      }
    }
  }

  /** Hashes each mark under its install's salt of the day, into one sketch per door and day, and merges those. */
  async function flushVisitors(batch: readonly VisitorMark[], zones: Map<string, string>): Promise<void> {
    const visitors = deps.visitors!;
    const zoneFor = async (installId: string): Promise<string> => {
      let zone = zones.get(installId);
      if (zone === undefined) {
        zone = await deps.zoneOf(installId).catch(() => 'UTC');
        zones.set(installId, zone);
      }
      return zone;
    };
    const salts = new Map<string, string>();
    const sketches = new Map<string, { key: { installId: string; kind: string; door: string; day: string }; sketch: Sketch }>();
    for (const mark of batch) {
      const day = dayIn(await zoneFor(mark.installId), mark.quarter);
      const saltId = `${mark.installId}|${day}`;
      let salt = salts.get(saltId);
      if (salt === undefined) {
        salt = await visitors.saltOf(mark.installId, day);
        salts.set(saltId, salt);
      }
      const id = JSON.stringify([mark.installId, mark.kind, mark.door, day]);
      let held = sketches.get(id);
      if (held === undefined) {
        held = { key: { installId: mark.installId, kind: mark.kind, door: mark.door, day }, sketch: emptySketch() };
        sketches.set(id, held);
      }
      addHash(held.sketch, visitorHash(salt, mark.installId, mark.who));
    }
    for (const one of sketches.values()) await visitors.merge(one.key, one.sketch);
    // A salt goes as soon as its day has ended in the install's zone: asked once a day per install.
    for (const installId of new Set(batch.map((mark) => mark.installId))) {
      const today = dayIn(await zoneFor(installId), now());
      if (forgotten.get(installId) === today) continue;
      await visitors.forget(installId, today);
      forgotten.set(installId, today);
    }
  }

  /** Takes a setting read, unless a newer one was taken already; remembering visitors turned off (everywhere, or at a place) is remembered for the next flush. */
  function take(number: number, tracking: AnalyticsTracking, noticeReady = noticeHeld): TrackingLevel {
    if (number < taken) return held.level;
    taken = number;
    readAt = now();
    noticeHeld = noticeReady;
    const next = trackingSnapshot(tracking, { noticeReady });
    if (held.onAnywhere('perVisitor') && !next.onAnywhere('perVisitor')) wentDown = true;
    else if (next.onAnywhere('perVisitor')) {
      for (const door of ['pages', 'forms'] as const) if (held.offered('perVisitor', door) && !next.offered('perVisitor', door)) doorsDown.add(door);
    }
    const setting = JSON.stringify(tracking);
    if (setting !== settingTaken) {
      settingTaken = setting;
      if (next.onAnywhere('perVisitor')) ownDoorsToCheck = true;
    }
    held = next;
    return held.level;
  }

  async function refresh(): Promise<TrackingLevel> {
    const number = (asked += 1);
    // One await either way, so a view that asked is answered as soon as before.
    const tracking = deps.readTracking !== undefined ? await deps.readTracking() : trackingOfLevel(await deps.readLevel!());
    const noticeReady = deps.readNoticeReady === undefined ? true : await deps.readNoticeReady().catch(() => false);
    return take(number, tracking, noticeReady);
  }

  /** Read the level again when what is held is stale; one read at a time. */
  function refreshStale(): Promise<TrackingLevel> {
    if (now() - readAt < LEVEL_FRESH_MS) return Promise.resolve(held.level);
    if (reading === null) {
      // A read that fails is not tried again by every view: the next one waits its turn.
      readAt = now();
      reading = refresh().finally(() => {
        reading = null;
      });
    }
    return reading;
  }

  function measureOne(input: MeasureInput): boolean {
    const snap = held;
    if (snap.level === 'off' || deps.addFacets === undefined || input.values.length === 0) return false;
    if (input.installId === '' || input.installId.length > INSTALL_MAX || !KINDS.has(input.kind)) return false;
    if (snap.leaveOut.leaves(input.request) || (snap.leaveOut.staff && isStaffRequest(input.request))) return false;
    if (isKnownBot(input.request.headers['user-agent']) || isPrefetch(input.request.headers)) return false;
    const asked: DecideRequest = deps.askOf !== undefined ? deps.askOf(input.request, null) : { headers: input.request.headers, country: null, choice: {} };
    if (snap.decide('views', input.door, asked) !== 'count' || snap.decide(input.measure ?? 'measure', input.door, asked) !== 'count') return false;
    const quarter = Math.floor(now() / QUARTER_MS) * QUARTER_MS;
    const ids = input.values.map(([dim, value]) => ({ id: JSON.stringify([input.installId, input.kind, input.door, dim, value, quarter]), dim, value }));
    const fresh = ids.filter((one) => !facets.has(one.id)).length;
    if (facets.size + fresh > FACETS_MAX) {
      if (!facetsFull) {
        facetsFull = true;
        report(new Error('The view counter\'s breakdowns are full until its next write: new ones this minute are dropped.'));
      }
      return false;
    }
    for (const one of ids) {
      const kept = facets.get(one.id);
      if (kept !== undefined) kept.views += 1;
      else facets.set(one.id, { installId: input.installId, kind: input.kind, door: input.door, dim: one.dim, value: one.value, quarter, views: 1 });
    }
    return true;
  }

  return {
    measure(input) {
      try {
        refreshStale().catch(report);
        return measureOne(input);
      } catch (error) {
        report(error);
        return false;
      }
    },

    count(input) {
      try {
        // A view asks the settings again when the level held is stale: in the background, never waited on.
        refreshStale().catch(report);
        countOne(input);
      } catch (error) {
        report(error);
      }
    },

    async flush() {
      const batch = counts;
      const visitBatch = visits;
      const newBatch = [...newcomers.values()];
      const facetBatch = facets;
      facets = new Map();
      facetsFull = false;
      const markBatch = marks;
      marks = [];
      const activityBatch = activity;
      activity = [];
      marksFull = false;
      counts = new Map();
      visits = [];
      newcomers = new Map();
      full = false;
      try {
        // Switched off elsewhere since these were counted: nothing is written.
        const level = await refresh().catch(() => held.level);
        if (wentDown && level !== 'visitor' && deps.dropVisitors !== undefined) {
          // The second pass: whatever any process wrote between the change and its reading of it.
          wentDown = false;
          await deps.dropVisitors();
        }
        if (doorsDown.size > 0 && deps.dropDoorVisits !== undefined) {
          const doors = [...doorsDown].filter((door) => !held.offered('perVisitor', door));
          doorsDown = new Set();
          for (const door of doors) await deps.dropDoorVisits(door);
        }
        if (ownDoorsToCheck && deps.dropOwnDoorVisits !== undefined) {
          ownDoorsToCheck = false;
          await deps.dropOwnDoorVisits((door) => held.offered('perVisitor', door));
        }
        if (level === 'off' || batch.size === 0) return;
        const zones = new Map<string, string>();
        const days = new Map<string, { installId: string; kind: string; thing: string; place: string; day: string; views: number }>();
        for (const one of batch.values()) {
          let zone = zones.get(one.installId);
          if (zone === undefined) {
            zone = await deps.zoneOf(one.installId).catch(() => 'UTC');
            zones.set(one.installId, zone);
          }
          const day = dayIn(zone, one.quarter);
          const id = JSON.stringify([one.installId, one.kind, one.thing, one.place, day]);
          const sum = days.get(id);
          if (sum !== undefined) sum.views += one.views;
          else days.set(id, { installId: one.installId, kind: one.kind, thing: one.thing, place: one.place, day, views: one.views });
        }
        let failed = false;
        for (const day of days.values()) {
          if (day.views < 1) continue;
          try {
            await deps.add(day);
          } catch (error) {
            if (!failed) report(error);
            failed = true;
          }
        }
        if (facetBatch.size > 0 && deps.addFacets !== undefined) {
          const rows = new Map<string, ViewFacetCount>();
          for (const one of facetBatch.values()) {
            const day = dayIn(zones.get(one.installId) ?? (await deps.zoneOf(one.installId).catch(() => 'UTC')), one.quarter);
            const id = JSON.stringify([one.installId, one.kind, one.door, day, one.dim, one.value]);
            const sum = rows.get(id);
            if (sum !== undefined) sum.views += one.views;
            else rows.set(id, { installId: one.installId, kind: one.kind, door: one.door, day, dim: one.dim, value: one.value, views: one.views });
          }
          try {
            await deps.addFacets([...rows.values()]);
          } catch (error) {
            if (!failed) report(error);
            failed = true;
          }
        }
        if (markBatch.length > 0 && deps.visitors !== undefined) {
          try {
            await flushVisitors(markBatch, zones);
          } catch (error) {
            if (!failed) report(error);
            failed = true;
          }
        }
        if (activityBatch.length > 0 && deps.addActivity !== undefined) {
          try {
            const rows: CustomerActivityInput[] = [];
            const forgotten = new Set<string>();
            for (const one of activityBatch) {
              const claimed = await one.claimed().catch(() => null);
              if (claimed === null) continue;
              if (one.forget === true) {
                const id = JSON.stringify([one.installId, claimed.table, claimed.row]);
                if (!forgotten.has(id)) await deps.forgetActivity?.({ installId: one.installId, claimedTable: claimed.table, claimedRow: claimed.row });
                forgotten.add(id);
              } else rows.push({ installId: one.installId, entry: one.entry, claimedTable: claimed.table, claimedRow: claimed.row, thing: one.thing, at: one.at });
            }
            if (rows.length > 0) await deps.addActivity(rows);
          } catch (error) {
            if (!failed) report(error);
            failed = true;
          }
        }
        if (level === 'visitor' && visitBatch.length > 0 && deps.addVisits !== undefined) await deps.addVisits(visitBatch, newBatch);
      } catch (error) {
        report(error);
      }
    },

    level: () => held.level,
    setLevel(level) {
      if (!(TRACKING_LEVELS as readonly string[]).includes(level)) return;
      take((asked += 1), trackingOfLevel(level));
    },
    snapshot: () => held,
    setTracking(tracking) {
      take((asked += 1), tracking);
    },
    refresh,
    levelNow: refreshStale,
    pending: () => ({ counts: counts.size, visits: visits.length, facets: facets.size, visitors: marks.length, activity: activity.length }),
  };
}
