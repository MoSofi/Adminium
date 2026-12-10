// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHETHER ONE MEASURE COUNTS FOR ONE REQUEST: {@link decide}, over the setting `analytics.tracking` (the registry and
 * its presets are `@adminium/meta`'s `analytics-tracking.ts`).
 *
 * `decide(signal, door, request)` answers `count`, `ask` (the measure asks first and this visitor has not answered)
 * or `skip`. In order:
 *
 * 1. **Off or left out.** A measure off at this place (the place's own value, else the server's), a place left out, or
 *    any measure but views while views are off here: `skip`.
 * 2. **The asking that applies.** The place's asking, else the server's; then the first region rule whose countries
 *    hold the visitor's country. A visitor whose country is unknown gets the strictest asking of every rule and the
 *    place's own.
 * 3. **The floor (O1 B).** An asking below its class's (a lowering, made with the typed sentence) applies only to a
 *    visitor known to be outside the EU, the EEA, the UK and Switzerland; inside, or unknown, the class's asking holds.
 *    A known customer's activity is never counted without a "yes".
 * 4. **The visitor.** Their own choice first: "Don't measure my visits" stops every measure but plain views. Then
 *    Global Privacy Control or Do Not Track, read as that same objection (Art. 21(5) GDPR): every measure but plain
 *    views stops, unless the visitor said "yes" to that measure's group themselves. Not honouring them (a lowering)
 *    takes effect only for a visitor known to be outside the strict regions, as every lowering does. Then the asking:
 *    `none` counts; `notice` counts unless the visitor said no; `yes` counts only after a "yes", and asks while there is
 *    no answer.
 *
 * The counter takes one frozen {@link TrackingSnapshot} per refresh (at most every 5 s), so every view of one request
 * is decided against the same setting.
 */
import {
  SIGNAL_IDS,
  SIGNALS,
  STRICT_COUNTRIES,
  consentRank,
  oldLevelOf,
  stricter,
  type AnalyticsTracking,
  type ChoiceGroup,
  type ConsentMode,
  type DoorKey,
  type SignalId,
} from '@adminium/meta';

import { leaveOutOf, type LeaveOut } from './leave-out.js';
import type { TrackingLevel } from './level.js';

export type Decision = 'count' | 'ask' | 'skip';

/** What one visitor said, as far as this server can read it. */
export interface VisitorChoice {
  /** Their answer per banner group; absent when they never answered. */
  groups?: Partial<Record<ChoiceGroup, 'yes' | 'no'>> | undefined;
  /** "Don't measure my visits": every measure but plain views stops for this browser. */
  optOut?: boolean | undefined;
}

/** The part of a request a decision reads. */
export interface DecideRequest {
  headers: Readonly<Record<string, string | readonly string[] | undefined>>;
  /** The visitor's country (ISO 3166-1 alpha-2), or null/undefined when it is not known. */
  country?: string | null | undefined;
  choice?: VisitorChoice | undefined;
}

/** One setting, frozen: what every decision of a refresh reads. */
export interface TrackingSnapshot {
  readonly tracking: Readonly<AnalyticsTracking>;
  /** The old level it reads as (what the visitor door's gates and the mirror still ask). */
  readonly level: TrackingLevel;
  decide(signal: SignalId, door: DoorKey, request: DecideRequest): Decision;
  /** The asking that holds for this visitor's region at a place, the floor (O1 B) applied: before what they said. */
  askingOf(signal: SignalId, door: DoorKey, request: Pick<DecideRequest, 'country'>): ConsentMode;
  /** The banner group a measure is answered with, if any. */
  groupOf(signal: SignalId): ChoiceGroup | null;
  /** Whether a measure is on at a place and the place is not left out: what offering it there asks, before any visitor. */
  offered(signal: SignalId, door: DoorKey): boolean;
  /** Whether a measure is on anywhere: at the server or at any place. */
  onAnywhere(signal: SignalId): boolean;
  /** Whether this request's Global Privacy Control or Do Not Track is read as its objection (see step 4). */
  honoursGpc(request: Pick<DecideRequest, 'headers' | 'country'>): boolean;
  /** What is left out whatever is on: address ranges, query parameters, signed-in staff. */
  readonly leaveOut: LeaveOut;
}

const STRICT: ReadonlySet<string> = new Set(STRICT_COUNTRIES);

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value as Record<string, unknown>)) deepFreeze(inner);
  }
  return value;
}

/** A country code as a decision reads it: two upper-case letters, else unknown (null). */
function countryCode(country: string | null | undefined): string | null {
  return typeof country === 'string' && /^[A-Z]{2}$/.test(country) ? country : null;
}

/** Whether a visitor is known to be outside the EU, the EEA, the UK and Switzerland: unknown counts as inside. */
export function knownOutsideStrict(country: string | null | undefined): boolean {
  const code = countryCode(country);
  return code !== null && !STRICT.has(code);
}

/** A request's Global Privacy Control or Do Not Track. */
export function sendsGpc(headers: DecideRequest['headers']): boolean {
  const one = (name: string): string | undefined => {
    const raw = headers[name];
    return typeof raw === 'string' ? raw.trim() : Array.isArray(raw) ? String(raw[0]).trim() : undefined;
  };
  return one('sec-gpc') === '1' || one('dnt') === '1';
}

/**
 * The snapshot of one setting (see the header). `noticeReady` false (the privacy notice not set) holds every measure
 * but plain views off: a visitor must be able to read what is counted before anything about them is.
 */
export function trackingSnapshot(tracking: AnalyticsTracking, opts: { noticeReady?: boolean } = {}): TrackingSnapshot {
  const held = deepFreeze(structuredClone(tracking));
  const noticeReady = opts.noticeReady !== false;
  const leftOut: ReadonlySet<string> = new Set(held.leaveOut.doors);

  const on = (signal: SignalId, door: DoorKey): boolean => held.doors[door]?.[signal]?.on ?? held.signals[signal].on;

  const offered = (signal: SignalId, door: DoorKey): boolean => {
    if (leftOut.has(door) || !on(signal, door)) return false;
    return signal === 'views' || (noticeReady && on('views', door));
  };

  /** The asking for a visitor, before the floor: the place's, then the region's (unknown: the strictest of all). */
  const askingFor = (signal: SignalId, door: DoorKey, country: string | null): ConsentMode => {
    const base = held.doors[door]?.[signal]?.consent ?? held.signals[signal].consent;
    if (country === null) {
      return held.regions.reduce<ConsentMode>((strictest, rule) => (rule.consent[signal] === undefined ? strictest : stricter(strictest, rule.consent[signal])), base);
    }
    const rule = held.regions.find((one) => one.countries.includes(country));
    return rule?.consent[signal] ?? base;
  };

  const askingOf = (signal: SignalId, door: DoorKey, request: Pick<DecideRequest, 'country'>): ConsentMode => {
    const country = countryCode(request.country);
    const def = SIGNALS[signal];
    const asking = askingFor(signal, door, country);
    // The floor (O1 B): a lowering stops at the border of the strict countries, and unknown is inside.
    return consentRank(asking) < consentRank(def.consent) && (country === null || STRICT.has(country) || def.class === 'known-person') ? def.consent : asking;
  };

  // Not honouring GPC is a lowering: like every lowering, it stops at the border of the strict countries.
  const honoursGpc = (request: Pick<DecideRequest, 'headers' | 'country'>): boolean => sendsGpc(request.headers) && (held.leaveOut.honourGpc || !knownOutsideStrict(request.country));

  const decide = (signal: SignalId, door: DoorKey, request: DecideRequest): Decision => {
    if (!offered(signal, door)) return 'skip';
    const def = SIGNALS[signal];
    const asking = askingOf(signal, door, request);
    const choice = request.choice ?? {};
    if (choice.optOut === true && signal !== 'views') return 'skip';
    const said = def.group === null ? undefined : choice.groups?.[def.group];
    // GPC or DNT is "Don't measure my visits", unless the visitor said yes to this measure's group themselves.
    if (signal !== 'views' && said !== 'yes' && honoursGpc(request)) return 'skip';
    if (asking === 'none' || said === 'yes') return 'count';
    if (said === 'no') return 'skip';
    return asking === 'notice' ? 'count' : 'ask';
  };

  const onAnywhere = (signal: SignalId): boolean => held.signals[signal].on || Object.values(held.doors).some((door) => door?.[signal]?.on === true);

  return { tracking: held, level: oldLevelOf(held), decide, askingOf, groupOf: (signal) => SIGNALS[signal].group, offered, onAnywhere, honoursGpc, leaveOut: leaveOutOf(held) };
}

/** Every measure that is on somewhere: what the counter's second pass compares. */
export function measuresOn(snapshot: TrackingSnapshot): SignalId[] {
  return SIGNAL_IDS.filter((id) => snapshot.onAnywhere(id));
}
