// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT IS COUNTED: the measures a server may keep about the strangers who open its public pages, and the one setting
 * (`analytics.tracking`) that says, per measure, whether it is on, whether a visitor is asked first, and for how long
 * it is kept; per public place ("door") where that differs; per region; and what is left out.
 *
 * The registry here is data only: which measures there are, their class, the asking and keeping a class starts with,
 * and the presets. Whether one view counts is `apps/server/src/views/signals.ts` (`decide`).
 *
 * ─── HOW AN UPDATED SERVER STARTS ──────────────────────────────────────────
 * A server updated from before this setting counts exactly what it counted before ({@link trackingFromOldLevel}): Off
 * stays Off, "Counts only" counts views alone, "Per visitor" counts views and remembers a visitor who said yes. The new
 * measures stay off until the admin turns them on. A fresh install starts on the full Counts preset. Both are written
 * once, at boot, by `seedSystemSettings`; the setting's unset default is Off.
 *
 * ─── A NEWER SETTING ───────────────────────────────────────────────────────
 * A value written by a newer server (`v` above 1) reads as Off rather than failing every count: a server put back to
 * an older version counts nothing until the admin chooses again.
 */
import { createHash } from 'node:crypto';
import { isIP } from 'node:net';

import { z } from 'zod';

/** Every measure, in the order Tracking lists them. The UI never says "signal". */
export const SIGNAL_IDS = [
  'views',
  'visitors',
  'source',
  'campaign',
  'country',
  'device',
  'language',
  'referrer',
  'measure',
  'clicks',
  'appScreens',
  'perVisitor',
  'customer',
] as const;
export type SignalId = (typeof SIGNAL_IDS)[number];

/**
 * What kind of measure it is, which sets how it starts asking and how low its asking may go:
 * - `totals`: added into numbers per day, nothing read from or left on the device;
 * - `sensitive`: still totals, but says something about where the visitor was before (the full referring address);
 * - `script`: needs a small script in the page, which reads the device;
 * - `device-id`: leaves an id on the device and remembers the visitor between visits;
 * - `known-person`: ties what a signed-in customer looked at to their account.
 */
export const SIGNAL_CLASSES = ['totals', 'sensitive', 'script', 'device-id', 'known-person'] as const;
export type SignalClass = (typeof SIGNAL_CLASSES)[number];

/** How a visitor is asked: not at all (`none`), told and allowed to say no (`notice`), or asked first (`yes`). */
export const CONSENT_MODES = ['none', 'notice', 'yes'] as const;
export type ConsentMode = (typeof CONSENT_MODES)[number];

/** The months a measure may be kept, as the keeping table offers them. */
export const TRACKING_MONTHS = [3, 6, 12, 13, 24, 36] as const;
export type TrackingMonths = (typeof TRACKING_MONTHS)[number];

/**
 * The longest a person-level measure (`perVisitor`, a browsing history tied to a cookie; `customer`, one tied to an
 * account) may be kept: 13 months, the ceiling the French regulator sets for audience cookies. A longer value is
 * clamped to it wherever a setting is written or carried over ({@link clampPersonMonths}).
 */
export const PERSON_MONTHS_MAX = 13;

/** The months offered for a measure: every keeping, up to {@link PERSON_MONTHS_MAX} for a person-level one. */
export function monthsOffered(id: SignalId): readonly TrackingMonths[] {
  return SIGNALS[id].class === 'device-id' || SIGNALS[id].class === 'known-person' ? TRACKING_MONTHS.filter((months) => months <= PERSON_MONTHS_MAX) : TRACKING_MONTHS;
}

/** The group a visitor answers for a measure on the banner; totals belong to none (the footer's opt-out covers them). */
export const CHOICE_GROUPS = ['measure', 'remember', 'link'] as const;
export type ChoiceGroup = (typeof CHOICE_GROUPS)[number];

export interface SignalDef {
  id: SignalId;
  class: SignalClass;
  /** The asking the measure starts with: its class's. Below it is a lowering, which needs the typed sentence. */
  consent: ConsentMode;
  months: TrackingMonths;
  /** The banner group a visitor answers for it, if any. */
  group: ChoiceGroup | null;
}

/**
 * The asking each class starts with. The full referring address (`sensitive`) asks first: it answers with the
 * `measure` group, whose banner says nothing in it is on before a "yes", so it may not count before one in the strict
 * regions. "Tells them and lets them say no" exists only as a lowering, outside them.
 */
const CLASS_CONSENT: Readonly<Record<SignalClass, ConsentMode>> = {
  totals: 'none',
  sensitive: 'yes',
  script: 'yes',
  'device-id': 'yes',
  'known-person': 'yes',
};

const def = (id: SignalId, cls: SignalClass, months: TrackingMonths, group: ChoiceGroup | null): SignalDef => ({ id, class: cls, consent: CLASS_CONSENT[cls], months, group });

/** The measures. */
export const SIGNALS: Readonly<Record<SignalId, SignalDef>> = {
  views: def('views', 'totals', 13, null),
  visitors: def('visitors', 'totals', 13, null),
  source: def('source', 'totals', 13, null),
  campaign: def('campaign', 'totals', 13, null),
  country: def('country', 'totals', 13, null),
  device: def('device', 'totals', 13, null),
  language: def('language', 'totals', 13, null),
  referrer: def('referrer', 'sensitive', 6, 'measure'),
  measure: def('measure', 'script', 13, 'measure'),
  clicks: def('clicks', 'script', 13, 'measure'),
  appScreens: def('appScreens', 'script', 13, 'measure'),
  perVisitor: def('perVisitor', 'device-id', 6, 'remember'),
  customer: def('customer', 'known-person', 6, 'link'),
};

/** The totals measures, which the full Counts preset turns on. */
export const TOTALS_SIGNALS: readonly SignalId[] = SIGNAL_IDS.filter((id) => SIGNALS[id].class === 'totals');

/** `none` < `notice` < `yes`: how strict an asking is. */
export function consentRank(mode: ConsentMode): number {
  return CONSENT_MODES.indexOf(mode);
}

/** The stricter of two askings. */
export function stricter(a: ConsentMode, b: ConsentMode): ConsentMode {
  return consentRank(a) >= consentRank(b) ? a : b;
}

/**
 * Where a lowered asking never applies (O1 B): the EU, the EEA, the United Kingdom and Switzerland, as ISO 3166-1
 * alpha-2 codes. A visitor whose country is unknown counts as inside.
 */
export const STRICT_COUNTRIES: readonly string[] = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', // the EU
  'IS', 'LI', 'NO', // the rest of the EEA
  'GB', 'CH',
];

// ─── the setting ──────────────────────────────────────────────────────────

export const TRACKING_PRESETS = ['off', 'countsAsBefore', 'counts', 'perVisitor', 'everything', 'custom'] as const;
export type TrackingPreset = (typeof TRACKING_PRESETS)[number];

/** A public place a stranger reaches: landing pages, forms, one app's site, one app's customer side. */
export type DoorKey = 'pages' | 'forms' | `site:${string}` | `app:${string}`;
export const DOOR_KEY_RE = /^(?:pages|forms|(?:site|app):[a-z][a-z0-9-]{1,79})$/;

/** The caps on the setting, so one value can never grow without bound. */
/** A query parameter's name as Leave out takes it. */
export const QUERY_PARAM_RE = /^[A-Za-z0-9_.\-[\]]{1,64}$/;

/** An IPv4 or IPv6 address, or a CIDR range of one (`203.0.113.0/24`, `2001:db8::/32`). */
export function isRangeText(text: string): boolean {
  const slash = text.indexOf('/');
  const address = slash === -1 ? text : text.slice(0, slash);
  const version = isIP(address);
  if (version === 0) return false;
  if (slash === -1) return true;
  const prefix = text.slice(slash + 1);
  return /^\d{1,3}$/.test(prefix) && Number(prefix) <= (version === 4 ? 32 : 128);
}

export const TRACKING_CAPS = { doors: 200, regions: 8, regionName: 60, countries: 60, ranges: 50, queryParams: 20 } as const;

export interface SignalSetting {
  on: boolean;
  consent: ConsentMode;
  months: TrackingMonths;
  /** When the measure was last turned on (epoch ms), or null when it never was. */
  since: number | null;
}

export interface DoorSignalSetting {
  on?: boolean | undefined;
  consent?: ConsentMode | undefined;
}

export interface RegionRule {
  name: string;
  /** ISO 3166-1 alpha-2 codes, upper case. */
  countries: string[];
  consent: Partial<Record<SignalId, ConsentMode>>;
}

export interface TrackingLeaveOut {
  /** Address ranges in CIDR notation. */
  ranges: string[];
  /** Signed-in staff. */
  staff: boolean;
  doors: DoorKey[];
  /** Query parameters dropped before anything is kept. */
  queryParams: string[];
  /** Global Privacy Control and Do Not Track read as a "no" for every measure that asks. */
  honourGpc: boolean;
}

export interface AnalyticsTracking {
  v: 1;
  preset: TrackingPreset;
  signals: Record<SignalId, SignalSetting>;
  doors: Partial<Record<DoorKey, Partial<Record<SignalId, DoorSignalSetting>>>>;
  regions: RegionRule[];
  leaveOut: TrackingLeaveOut;
}

const consentSchema = z.enum(CONSENT_MODES);
const monthsSchema = z.union([z.literal(3), z.literal(6), z.literal(12), z.literal(13), z.literal(24), z.literal(36)]);
const doorKeySchema = z.string().regex(DOOR_KEY_RE, 'a place is "pages", "forms", "site:<app>" or "app:<app>"') as z.ZodType<DoorKey>;
const signalSettingSchema = z.object({ on: z.boolean(), consent: consentSchema, months: monthsSchema, since: z.number().int().nonnegative().nullable() }).strict();
const signalsSchema = z.object(Object.fromEntries(SIGNAL_IDS.map((id) => [id, signalSettingSchema])) as Record<SignalId, typeof signalSettingSchema>).strict();
const doorSignalSchema = z.object({ on: z.boolean().optional(), consent: consentSchema.optional() }).strict();
const doorSignalsSchema = z.partialRecord(z.enum(SIGNAL_IDS), doorSignalSchema);
const countryCodeSchema = z.string().regex(/^[A-Z]{2}$/, 'a country is its two-letter code');

const trackingV1Schema = z
  .object({
    v: z.literal(1),
    preset: z.enum(TRACKING_PRESETS),
    signals: signalsSchema,
    doors: z.record(doorKeySchema, doorSignalsSchema).refine((doors) => Object.keys(doors).length <= TRACKING_CAPS.doors, `at most ${String(TRACKING_CAPS.doors)} places`),
    regions: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(TRACKING_CAPS.regionName),
            countries: z.array(countryCodeSchema).min(1).max(TRACKING_CAPS.countries),
            consent: z.partialRecord(z.enum(SIGNAL_IDS), consentSchema),
          })
          .strict(),
      )
      .max(TRACKING_CAPS.regions),
    leaveOut: z
      .object({
        ranges: z.array(z.string().min(1).max(64).refine(isRangeText, 'An address or a range, as 203.0.113.0/24 or 2001:db8::/32.')).max(TRACKING_CAPS.ranges),
        staff: z.boolean(),
        doors: z.array(doorKeySchema).max(TRACKING_CAPS.doors),
        queryParams: z.array(z.string().min(1).max(64).regex(QUERY_PARAM_RE, 'A query parameter\'s name: letters, digits, _ . - [ ].')).max(TRACKING_CAPS.queryParams),
        honourGpc: z.boolean(),
      })
      .strict(),
  })
  .strict();

/** Every measure off, kept as its class starts it. */
function allOff(): Record<SignalId, SignalSetting> {
  return Object.fromEntries(SIGNAL_IDS.map((id) => [id, { on: false, consent: SIGNALS[id].consent, months: SIGNALS[id].months, since: null }])) as Record<SignalId, SignalSetting>;
}

const EMPTY_LEAVE_OUT: TrackingLeaveOut = { ranges: [], staff: false, doors: [], queryParams: [], honourGpc: true };

/** The measures each preset turns on; `custom` is any other set. */
export const PRESET_SIGNALS: Readonly<Record<Exclude<TrackingPreset, 'custom'>, readonly SignalId[]>> = {
  off: [],
  countsAsBefore: ['views'],
  counts: TOTALS_SIGNALS,
  // What the old "Per visitor" level counted, so an updated server reads as the preset it chose.
  perVisitor: ['views', 'perVisitor'],
  everything: SIGNAL_IDS,
};

/** The preset a set of measures is, by the measures alone; `custom` when none matches. */
export function presetOf(signals: Readonly<Record<SignalId, Pick<SignalSetting, 'on'>>>): TrackingPreset {
  const on = SIGNAL_IDS.filter((id) => signals[id].on);
  for (const [preset, ids] of Object.entries(PRESET_SIGNALS)) {
    if (ids.length === on.length && ids.every((id) => signals[id].on)) return preset as TrackingPreset;
  }
  return 'custom';
}

/** A whole setting with the measures `on` turned on since `at` and every other part as it starts. */
export function trackingWith(on: readonly SignalId[], at: number | null): AnalyticsTracking {
  const signals = allOff();
  for (const id of on) signals[id] = { ...signals[id], on: true, since: at };
  return { v: 1, preset: presetOf(signals), signals, doors: {}, regions: [], leaveOut: { ...EMPTY_LEAVE_OUT } };
}

/** A setting with each person-level measure's months held to what is offered for it (see {@link PERSON_MONTHS_MAX}). */
export function clampPersonMonths(tracking: AnalyticsTracking): AnalyticsTracking {
  const out = structuredClone(tracking);
  for (const id of SIGNAL_IDS) {
    const offered = monthsOffered(id);
    const months = out.signals[id].months;
    if (!offered.includes(months)) out.signals[id] = { ...out.signals[id], months: offered[offered.length - 1]! };
  }
  return out;
}

/** Nothing counted: the setting's unset default. */
export const TRACKING_OFF: AnalyticsTracking = trackingWith([], null);

/** What a fresh install starts with: the full Counts preset. */
export function freshTracking(at: number): AnalyticsTracking {
  return trackingWith(PRESET_SIGNALS.counts, at);
}

/** The old counting level, as `privacy.tracking` held it. */
export type OldTrackingLevel = 'off' | 'counts' | 'visitor';

/**
 * What an updated server starts with: what it counted before and nothing more. The old keeping months carry
 * over; "since" is when counting last started, and for "Per visitor" when that level was last chosen.
 */
export function trackingFromOldLevel(old: {
  level: OldTrackingLevel;
  viewCountsMonths: number;
  visitsMonths: number;
  countingSince: number | null;
  visitorSince: number | null;
}): AnalyticsTracking {
  const months = (value: number, fallback: TrackingMonths): TrackingMonths => ((TRACKING_MONTHS as readonly number[]).includes(value) ? (value as TrackingMonths) : fallback);
  const tracking = trackingWith(old.level === 'off' ? [] : old.level === 'counts' ? ['views'] : ['views', 'perVisitor'], null);
  tracking.signals.views = { ...tracking.signals.views, months: months(old.viewCountsMonths, 13), since: old.level === 'off' ? null : old.countingSince };
  tracking.signals.perVisitor = { ...tracking.signals.perVisitor, months: months(old.visitsMonths, 6), since: old.level === 'visitor' ? old.visitorSince : null };
  // A visitor's pages kept longer than a person-level measure may be: held to its ceiling.
  return clampPersonMonths(tracking);
}

/**
 * The setting's schema: a version 1 value, or a newer server's value read as Off (see the header). The newer branch
 * comes second, so a malformed version 1 value still fails as it should.
 */
export const analyticsTrackingSchema: z.ZodType<AnalyticsTracking> = z.union([
  trackingV1Schema,
  z
    .object({ v: z.number().int().min(2) })
    .loose()
    .transform((): AnalyticsTracking => structuredClone(TRACKING_OFF)),
]) as unknown as z.ZodType<AnalyticsTracking>;

/** The old level a setting reads as, for what still asks it (`privacy.tracking`, the mirror). */
export function oldLevelOf(tracking: AnalyticsTracking): OldTrackingLevel {
  const anywhere = (id: SignalId): boolean => tracking.signals[id].on || Object.values(tracking.doors).some((door) => door?.[id]?.on === true);
  if (anywhere('perVisitor')) return 'visitor';
  return SIGNAL_IDS.some(anywhere) ? 'counts' : 'off';
}

// ─── the banner's groups and their words ─────────────────────────

/**
 * The engine's own revision of each group's words: raised when the words the engine shows for a group change, so
 * every visitor is asked that group again (and only that group). The privacy-notice words join it there.
 */
export const GROUP_WORDING_REVISION: Readonly<Record<ChoiceGroup, number>> = { measure: 1, remember: 1, link: 1 };

/** The measures a visitor answers for with a group. */
export function groupSignals(group: ChoiceGroup): SignalId[] {
  return SIGNAL_IDS.filter((id) => SIGNALS[id].group === group);
}

/** Whether a measure is on at the server or at any place. */
function onAnywhere(tracking: AnalyticsTracking, id: SignalId): boolean {
  return tracking.signals[id].on || Object.values(tracking.doors).some((door) => door?.[id]?.on === true);
}

/**
 * A group's wording version: what a visitor's answer to the group is kept with. It covers the group's words
 * (the engine's revision) and which of its measures are on anywhere: turning one of them on asks the group again;
 * changing a keeping time, an asking, or another group asks nobody again.
 */
export function groupVersion(tracking: AnalyticsTracking, group: ChoiceGroup, wording = ''): string {
  const on = groupSignals(group).filter((id) => onAnywhere(tracking, id));
  // `wording`: the version of the group's words as shown (`@adminium/legal-kit` `visitWordingDigest`).
  return `g-${createHash('sha256').update(JSON.stringify([group, GROUP_WORDING_REVISION[group], on, wording])).digest('hex').slice(0, 24)}`;
}

/** What the ledger keeps with a group's version: the setting's part it covered. */
export function groupSnapshot(tracking: AnalyticsTracking, group: ChoiceGroup): Record<string, unknown> {
  const ids = groupSignals(group);
  const doors: Record<string, unknown> = {};
  for (const [door, values] of Object.entries(tracking.doors)) {
    const mine = Object.fromEntries(ids.filter((id) => values?.[id] !== undefined).map((id) => [id, values![id]]));
    if (Object.keys(mine).length > 0) doors[door] = mine;
  }
  return {
    revision: GROUP_WORDING_REVISION[group],
    signals: Object.fromEntries(ids.map((id) => [id, { on: tracking.signals[id].on, consent: tracking.signals[id].consent, months: tracking.signals[id].months }])),
    doors,
    regions: tracking.regions
      .map((rule) => ({ name: rule.name, countries: rule.countries, consent: Object.fromEntries(ids.filter((id) => rule.consent[id] !== undefined).map((id) => [id, rule.consent[id]])) }))
      .filter((rule) => Object.keys(rule.consent).length > 0),
  };
}

// ─── lowering an asking ────────────────────────────────────

/**
 * One asking set below where its measure's class starts it, or Global Privacy Control no longer honoured: what the
 * admin confirms with a typed sentence, one sentence each. `door` and `region` are null for the server's own value.
 */
export type Lowering =
  | { kind: 'consent'; signal: SignalId; door: DoorKey | null; region: string | null; to: ConsentMode }
  | { kind: 'gpc' };

/** A lowering's stable key: what a sentence is sent under. */
export function loweringKey(lowering: Lowering): string {
  if (lowering.kind === 'gpc') return 'gpc';
  const where = lowering.door !== null ? `door:${lowering.door}` : lowering.region !== null ? `region:${lowering.region}` : 'server';
  return `${lowering.signal}|${where}|${lowering.to}`;
}

/** Every lowering a setting holds, the server's first, then each place's, then each region's. */
export function loweringsOf(tracking: AnalyticsTracking): Lowering[] {
  const out: Lowering[] = [];
  const below = (id: SignalId, mode: ConsentMode | undefined): mode is ConsentMode => mode !== undefined && consentRank(mode) < consentRank(SIGNALS[id].consent);
  for (const id of SIGNAL_IDS) if (below(id, tracking.signals[id].consent)) out.push({ kind: 'consent', signal: id, door: null, region: null, to: tracking.signals[id].consent });
  for (const [door, values] of Object.entries(tracking.doors) as [DoorKey, Partial<Record<SignalId, DoorSignalSetting>> | undefined][]) {
    for (const id of SIGNAL_IDS) {
      const mode = values?.[id]?.consent;
      if (below(id, mode)) out.push({ kind: 'consent', signal: id, door, region: null, to: mode });
    }
  }
  for (const rule of tracking.regions) {
    for (const id of SIGNAL_IDS) {
      const mode = rule.consent[id];
      if (below(id, mode)) out.push({ kind: 'consent', signal: id, door: null, region: rule.name, to: mode });
    }
  }
  if (!tracking.leaveOut.honourGpc) out.push({ kind: 'gpc' });
  return out;
}

/** The languages a lowering's sentence is written in: the dashboard's eight. */
export const SENTENCE_LOCALES = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
export type SentenceLocale = (typeof SENTENCE_LOCALES)[number];

/** A language tag as a sentence's language: the same tag, else the same language, else English. */
export function sentenceLocaleOf(tag: string | null | undefined): SentenceLocale {
  const asked = (tag ?? '').replace('_', '-').toLowerCase();
  const exact = SENTENCE_LOCALES.find((one) => one.toLowerCase() === asked);
  if (exact !== undefined) return exact;
  if (asked === 'zh-hant' || asked === 'zh-hk' || asked === 'zh-mo') return 'zh-TW';
  const language = asked.split('-')[0];
  return SENTENCE_LOCALES.find((one) => one.split('-')[0]!.toLowerCase() === language) ?? 'en-US';
}

/**
 * The words of the sentences in one language. `consent` and `gpc` are the whole sentence, with `{outside}` (where
 * every lowering stops), `{measure}`, `{where}` (empty for the server's own value), `{mode}` and `{decides}` (who
 * decides). A place is `{place}` in `onPlace`; a region's name is `{name}` in `inRegion`.
 */
interface SentenceWords {
  consent: string;
  gpc: string;
  outside: string;
  decides: string;
  /** The plain words of each measure, as what is counted (never "signal"). */
  measures: Readonly<Record<SignalId, string>>;
  /** How a lowered measure is counted. */
  modes: Readonly<Record<ConsentMode, string>>;
  onPlace: string;
  inRegion: string;
  pages: string;
  forms: string;
  site: string;
  app: string;
}

/**
 * The sentence in each language: the legal review's English template, each translation saying the same — where it
 * applies, what is counted and how, and that the admin is the controller and decides — and never that anyone accepts
 * a liability.
 */
const SENTENCE_WORDS: Readonly<Record<SentenceLocale, SentenceWords>> = {
  'en-US': {
    consent: '{outside}, count {measure}{where} {mode}. {decides}',
    gpc: '{outside}, stop reading Global Privacy Control and Do Not Track as a no. {decides}',
    outside: 'Outside the EU, the EEA, the UK and Switzerland',
    decides: 'I am the controller and this is my decision.',
    measures: {
      views: 'page views',
      visitors: 'daily visitors',
      source: 'where visitors came from',
      campaign: 'campaigns',
      country: 'countries',
      device: 'devices, browsers and systems',
      language: 'languages',
      referrer: 'the full referring address',
      measure: 'screen size, time on page and scrolling',
      clicks: 'clicks',
      appScreens: 'app screens',
      perVisitor: 'the pages each visitor saw, remembered between visits',
      customer: "a signed-in customer's activity",
    },
    modes: { none: 'without asking first', notice: 'after telling visitors, who can say no', yes: 'after asking first' },
    onPlace: ' on {place}',
    inRegion: ' in the region "{name}"',
    pages: 'landing pages',
    forms: 'forms',
    site: 'your site {name}',
    app: 'the customer side of {name}',
  },
  'de-DE': {
    consent: '{outside} {measure}{where} {mode} zählen. {decides}',
    gpc: '{outside} Global Privacy Control und Do Not Track nicht mehr als Nein lesen. {decides}',
    outside: 'Außerhalb der EU, des EWR, des Vereinigten Königreichs und der Schweiz',
    decides: 'Ich bin der Verantwortliche und dies ist meine Entscheidung.',
    measures: {
      views: 'Seitenaufrufe',
      visitors: 'tägliche Besucher',
      source: 'die Herkunft der Besucher',
      campaign: 'Kampagnen',
      country: 'Länder',
      device: 'Geräte, Browser und Systeme',
      language: 'Sprachen',
      referrer: 'die vollständige verweisende Adresse',
      measure: 'Bildschirmgröße, Zeit auf der Seite und Scrollen',
      clicks: 'Klicks',
      appScreens: 'App-Ansichten',
      perVisitor: 'die Seiten, die jeder Besucher gesehen hat, über Besuche hinweg gemerkt,',
      customer: 'die Aktivität eines angemeldeten Kunden',
    },
    modes: { none: 'ohne vorher zu fragen', notice: 'nach einem Hinweis an die Besucher, die Nein sagen können,', yes: 'nach vorheriger Frage' },
    onPlace: ' auf {place}',
    inRegion: ' in der Region „{name}“',
    pages: 'Landingpages',
    forms: 'Formularen',
    site: 'Ihrer Website {name}',
    app: 'der Kundenseite von {name}',
  },
  'fr-FR': {
    consent: '{outside}, compter {measure}{where} {mode}. {decides}',
    gpc: '{outside}, ne plus lire Global Privacy Control et Do Not Track comme un non. {decides}',
    outside: 'Hors de l’UE, de l’EEE, du Royaume-Uni et de la Suisse',
    decides: 'Je suis le responsable du traitement et c’est ma décision.',
    measures: {
      views: 'les pages vues',
      visitors: 'les visiteurs par jour',
      source: 'la provenance des visiteurs',
      campaign: 'les campagnes',
      country: 'les pays',
      device: 'les appareils, navigateurs et systèmes',
      language: 'les langues',
      referrer: 'l’adresse de provenance complète',
      measure: 'la taille d’écran, le temps passé sur la page et le défilement',
      clicks: 'les clics',
      appScreens: 'les écrans d’app',
      perVisitor: 'les pages vues par chaque visiteur, gardées d’une visite à l’autre,',
      customer: 'l’activité d’un client connecté',
    },
    modes: { none: 'sans demander d’abord', notice: 'après avoir informé les visiteurs, qui peuvent refuser', yes: 'après avoir demandé d’abord' },
    onPlace: ' sur {place}',
    inRegion: ' dans la région « {name} »',
    pages: 'les pages d’atterrissage',
    forms: 'les formulaires',
    site: 'votre site {name}',
    app: 'le côté client de {name}',
  },
  'da-DK': {
    consent: '{outside}: tæl {measure}{where} {mode}. {decides}',
    gpc: '{outside}: stop med at læse Global Privacy Control og Do Not Track som et nej. {decides}',
    outside: 'Uden for EU, EØS, Storbritannien og Schweiz',
    decides: 'Jeg er den dataansvarlige, og det er min beslutning.',
    measures: {
      views: 'sidevisninger',
      visitors: 'daglige besøgende',
      source: 'hvor besøgende kom fra',
      campaign: 'kampagner',
      country: 'lande',
      device: 'enheder, browsere og systemer',
      language: 'sprog',
      referrer: 'den fulde henvisende adresse',
      measure: 'skærmstørrelse, tid på siden og rulning',
      clicks: 'klik',
      appScreens: 'app-skærme',
      perVisitor: 'de sider, hver besøgende så, husket mellem besøg,',
      customer: 'en logget ind kundes aktivitet',
    },
    modes: { none: 'uden at spørge først', notice: 'efter at have fortalt besøgende det, så de kan sige nej', yes: 'efter at have spurgt først' },
    onPlace: ' på {place}',
    inRegion: ' i regionen „{name}“',
    pages: 'landingssider',
    forms: 'formularer',
    site: 'dit websted {name}',
    app: 'kundesiden for {name}',
  },
  'cs-CZ': {
    consent: '{outside} počítat {measure}{where} {mode}. {decides}',
    gpc: '{outside} přestat číst Global Privacy Control a Do Not Track jako ne. {decides}',
    outside: 'Mimo EU, EHP, Spojené království a Švýcarsko',
    decides: 'Jsem správce a je to moje rozhodnutí.',
    measures: {
      views: 'zobrazení stránek',
      visitors: 'denní návštěvníky',
      source: 'odkud návštěvníci přišli,',
      campaign: 'kampaně',
      country: 'země',
      device: 'zařízení, prohlížeče a systémy',
      language: 'jazyky',
      referrer: 'celou odkazující adresu',
      measure: 'velikost obrazovky, čas na stránce a posouvání',
      clicks: 'kliknutí',
      appScreens: 'obrazovky aplikací',
      perVisitor: 'stránky, které každý návštěvník viděl, zapamatované mezi návštěvami,',
      customer: 'aktivitu přihlášeného zákazníka',
    },
    modes: { none: 'bez předchozího dotazu', notice: 'po informování návštěvníků, kteří mohou odmítnout', yes: 'po předchozím dotazu' },
    onPlace: ' na {place}',
    inRegion: ' v regionu „{name}“',
    pages: 'vstupních stránkách',
    forms: 'formulářích',
    site: 'vašem webu {name}',
    app: 'zákaznické části aplikace {name}',
  },
  'ar-EG': {
    consent: '{outside}، احسب {measure}{where} {mode}. {decides}',
    gpc: '{outside}، توقف عن قراءة Global Privacy Control وDo Not Track على أنها رفض. {decides}',
    outside: 'خارج الاتحاد الأوروبي والمنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا',
    decides: 'أنا المتحكم في البيانات وهذا قراري.',
    measures: {
      views: 'مشاهدات الصفحات',
      visitors: 'الزوار اليوميين',
      source: 'من أين جاء الزوار',
      campaign: 'الحملات',
      country: 'البلدان',
      device: 'الأجهزة والمتصفحات والأنظمة',
      language: 'اللغات',
      referrer: 'عنوان الإحالة الكامل',
      measure: 'حجم الشاشة والوقت على الصفحة والتمرير',
      clicks: 'النقرات',
      appScreens: 'شاشات التطبيقات',
      perVisitor: 'الصفحات التي رآها كل زائر، محفوظة بين الزيارات،',
      customer: 'نشاط العميل المسجّل الدخول',
    },
    modes: { none: 'دون السؤال أولًا', notice: 'بعد إخبار الزوار، الذين يمكنهم الرفض', yes: 'بعد السؤال أولًا' },
    onPlace: ' في {place}',
    inRegion: ' في المنطقة «{name}»',
    pages: 'الصفحات المقصودة',
    forms: 'النماذج',
    site: 'موقعك {name}',
    app: 'جانب العملاء في {name}',
  },
  'zh-CN': {
    consent: '{outside}，{mode}统计{where}{measure}。{decides}',
    gpc: '{outside}，不再把 Global Privacy Control 和 Do Not Track 视为拒绝。{decides}',
    outside: '在欧盟、欧洲经济区、英国和瑞士以外',
    decides: '我是数据控制者，这是我的决定。',
    measures: {
      views: '页面浏览量',
      visitors: '每日访客',
      source: '访客来源',
      campaign: '活动',
      country: '国家/地区',
      device: '设备、浏览器和系统',
      language: '语言',
      referrer: '完整来源地址',
      measure: '屏幕尺寸、页面停留时长和滚动',
      clicks: '点击',
      appScreens: '应用界面',
      perVisitor: '每位访客看过的页面（跨访问保留）',
      customer: '已登录客户的活动',
    },
    modes: { none: '不先征求同意就', notice: '在告知访客（可拒绝）后', yes: '在先征求同意后' },
    onPlace: '{place}上的',
    inRegion: '区域“{name}”中的',
    pages: '落地页',
    forms: '表单',
    site: '你的网站 {name}',
    app: '{name} 的客户端',
  },
  'zh-TW': {
    consent: '{outside}，{mode}統計{where}{measure}。{decides}',
    gpc: '{outside}，不再把 Global Privacy Control 和 Do Not Track 視為拒絕。{decides}',
    outside: '在歐盟、歐洲經濟區、英國和瑞士以外',
    decides: '我是資料控制者，這是我的決定。',
    measures: {
      views: '頁面瀏覽量',
      visitors: '每日訪客',
      source: '訪客來源',
      campaign: '活動',
      country: '國家/地區',
      device: '裝置、瀏覽器和系統',
      language: '語言',
      referrer: '完整來源地址',
      measure: '螢幕尺寸、頁面停留時長和捲動',
      clicks: '點擊',
      appScreens: '應用程式畫面',
      perVisitor: '每位訪客看過的頁面（跨造訪保留）',
      customer: '已登入客戶的活動',
    },
    modes: { none: '不先徵求同意就', notice: '在告知訪客（可拒絕）後', yes: '在先徵求同意後' },
    onPlace: '{place}上的',
    inRegion: '區域「{name}」中的',
    pages: '到達網頁',
    forms: '表單',
    site: '你的網站 {name}',
    app: '{name} 的客戶端',
  },
};

/** `{key}` filled from `values`. */
function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}

/**
 * A place in plain words, as Tracking names it: "landing pages", "forms", "your site Marrow Lane", "the customer side
 * of Shop". `name` is the app's own name for a site or a customer side; without one, its key alone (never `site:`).
 */
export function placeWords(door: DoorKey, name?: string | null, locale?: string | null): string {
  const words = SENTENCE_WORDS[sentenceLocaleOf(locale ?? 'en-US')];
  if (door === 'pages') return words.pages;
  if (door === 'forms') return words.forms;
  const app = name !== undefined && name !== null && name.trim() !== '' ? name.replace(/\s+/g, ' ').trim() : door.slice(door.indexOf(':') + 1);
  return fill(door.startsWith('site:') ? words.site : words.app, { name: app }).trim();
}

/**
 * The sentence an admin types to confirm one lowering, in the first person: where it applies, what is counted and
 * how, and who decides (never that anyone accepts a liability), in one of the eight languages (`locale`, English
 * when absent or unknown). `nameOf` gives an app's own name for a site's or a customer side's place; the place is
 * never named by its key's prefix.
 */
export function loweringSentence(lowering: Lowering, nameOf: (door: DoorKey) => string | null = () => null, locale?: string | null): string {
  const words = SENTENCE_WORDS[sentenceLocaleOf(locale ?? 'en-US')];
  if (lowering.kind === 'gpc') return fill(words.gpc, { outside: words.outside, decides: words.decides });
  const where =
    lowering.door !== null
      ? fill(words.onPlace, { place: placeWords(lowering.door, nameOf(lowering.door), locale) })
      : lowering.region !== null
        ? fill(words.inRegion, { name: lowering.region })
        : '';
  return (
    fill(words.consent, { outside: words.outside, measure: words.measures[lowering.signal], where, mode: words.modes[lowering.to], decides: words.decides })
      // A space between a Latin name and the Chinese after it, as Chinese is written beside Latin words.
      .replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, '$1 $2')
      .replace(/ {2,}/g, ' ')
  );
}

/**
 * A sentence as it is compared: case, spaces (and any space beside a Chinese character or a quote), the kind of
 * quote marks, the Arabic and Chinese comma and full stop, and a last full stop aside.
 */
export function sentenceForComparing(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’‚‛`´]/g, "'")
    .replace(/[“”„‟«»「」『』]/g, '"')
    .replace(/[،，]/g, ',')
    .replace(/。/g, '.')
    .replace(/\s+/g, ' ')
    .replace(/ ?" ?/g, '"')
    .replace(/ ?([\u3000-\u9fff\uff00-\uffef]) ?/g, '$1')
    .trim()
    .replace(/\.$/, '');
}

/** Whether a typed sentence matches the one sent in `locale` (English when absent). */
export function sentenceMatches(typed: string, lowering: Lowering, nameOf?: (door: DoorKey) => string | null, locale?: string | null): boolean {
  return sentenceForComparing(typed) === sentenceForComparing(loweringSentence(lowering, nameOf, locale));
}
