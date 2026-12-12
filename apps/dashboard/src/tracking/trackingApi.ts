// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What is counted, as the dashboard reads and changes it: the setting `analytics.tracking`
 * (`GET`/`PUT /api/v1/analytics/tracking`) and the suggested privacy-notice paragraph
 * (`GET /api/v1/analytics/notice`, `POST …/notice/copied`).
 *
 * The measures, their kinds and the presets mirror `packages/meta/src/schema/analytics-tracking.ts`
 * (copied-mirror convention: change both together). The meta package itself is not imported: it is the
 * server's, with Node's crypto in it.
 *
 * Where each measure's asking starts is the server's (it moves with the legal reading): the screen learns what is
 * lowered from the reply's `lowerings`, never from a copy here. The server decides: a lowered asking is confirmed by a typed sentence the server checks (it answers 422
 * `TRACKING_SENTENCE_NEEDED` with each sentence it needs), a measure beyond plain views needs the privacy
 * notice (409 `TRACKING_NEEDS_NOTICE`), a signed-in customer's activity is never lowered.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../app/api.js';
import { getI18nInstance } from '../i18n/t.js';

/** Every measure, in the order Tracking lists them. The screen never says "signal". */
export const MEASURE_IDS = ['views', 'visitors', 'source', 'campaign', 'country', 'device', 'language', 'referrer', 'measure', 'clicks', 'appScreens', 'perVisitor', 'customer'] as const;
export type MeasureId = (typeof MEASURE_IDS)[number];

export const ASKINGS = ['none', 'notice', 'yes'] as const;
/** Not at all, told and allowed to say no, or asked first. */
export type Asking = (typeof ASKINGS)[number];

export const KEEPING_MONTHS = [3, 6, 12, 13, 24, 36] as const;
export type KeepingMonths = (typeof KEEPING_MONTHS)[number];

/** The longest a measure that knows a person (a browser remembered, a signed-in customer) may be kept: the server's cap. */
export const PERSON_MONTHS_MAX = 13;

/** The keepings offered for a measure, as the server takes them: a person's measures stop at 13 months. */
export function monthsOffered(id: MeasureId): readonly KeepingMonths[] {
  return MEASURE_KIND[id] === 'device-id' || MEASURE_KIND[id] === 'known-person' ? KEEPING_MONTHS.filter((months) => months <= PERSON_MONTHS_MAX) : KEEPING_MONTHS;
}

type MeasureKind = 'totals' | 'sensitive' | 'script' | 'device-id' | 'known-person';

/** Each measure's kind, which sets the asking it starts with and how low it may go. */
export const MEASURE_KIND: Readonly<Record<MeasureId, MeasureKind>> = {
  views: 'totals',
  visitors: 'totals',
  source: 'totals',
  campaign: 'totals',
  country: 'totals',
  device: 'totals',
  language: 'totals',
  referrer: 'sensitive',
  measure: 'script',
  clicks: 'script',
  appScreens: 'script',
  perVisitor: 'device-id',
  customer: 'known-person',
};

/** Measures that load the small script in a visitor's browser. */
export function needsScript(id: MeasureId): boolean {
  return MEASURE_KIND[id] === 'script';
}

/** The screen's six groups, each a plain word for what the measure means to a visitor. */
export const MEASURE_GROUPS = [
  { key: 'visits', measures: ['views', 'visitors'] },
  { key: 'from', measures: ['source', 'campaign', 'referrer'] },
  { key: 'devices', measures: ['country', 'device', 'language'] },
  { key: 'script', measures: ['measure', 'clicks', 'appScreens'] },
  { key: 'remember', measures: ['perVisitor'] },
  { key: 'customer', measures: ['customer'] },
] as const satisfies readonly { key: string; measures: readonly MeasureId[] }[];
export type MeasureGroupKey = (typeof MEASURE_GROUPS)[number]['key'];

/** The EU's 27 and the EEA's three: the picker's "EU/EEA" group. */
export const EU_EEA: readonly string[] = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO',
];

/** The countries where a lowered asking never applies: the EU, the EEA, the UK and Switzerland. */
export const STRICT_COUNTRIES: readonly string[] = [...EU_EEA, 'GB', 'CH'];

export interface MeasureSetting {
  on: boolean;
  consent: Asking;
  months: KeepingMonths;
  /** When it was last turned on (epoch ms); null when never. */
  since: number | null;
}

export type DoorKey = 'pages' | 'forms' | `site:${string}` | `app:${string}`;

export interface DoorMeasureSetting {
  on?: boolean | undefined;
  consent?: Asking | undefined;
}

export interface RegionRule {
  name: string;
  countries: string[];
  consent: Partial<Record<MeasureId, Asking>>;
}

export interface TrackingLeaveOut {
  ranges: string[];
  staff: boolean;
  doors: DoorKey[];
  queryParams: string[];
  honourGpc: boolean;
}

export const PRESETS = ['off', 'countsAsBefore', 'counts', 'perVisitor', 'everything', 'custom'] as const;
export type Preset = (typeof PRESETS)[number];

export interface AnalyticsTracking {
  v: 1;
  preset: Preset;
  signals: Record<MeasureId, MeasureSetting>;
  doors: Partial<Record<DoorKey, Partial<Record<MeasureId, DoorMeasureSetting>>>>;
  regions: RegionRule[];
  leaveOut: TrackingLeaveOut;
}

/** The setting's caps, as the server holds them. */
export const TRACKING_CAPS = { doors: 200, regions: 8, regionName: 60, countries: 60, ranges: 50, queryParams: 20 } as const;

const TOTALS: readonly MeasureId[] = MEASURE_IDS.filter((id) => MEASURE_KIND[id] === 'totals');

/** The measures each preset turns on; Custom is any other set. */
export const PRESET_MEASURES: Readonly<Record<Exclude<Preset, 'custom'>, readonly MeasureId[]>> = {
  off: [],
  countsAsBefore: ['views'],
  counts: TOTALS,
  perVisitor: ['views', 'perVisitor'],
  everything: MEASURE_IDS,
};

/** The preset a set of switches is; Custom when none matches. */
export function presetOf(signals: Readonly<Record<MeasureId, Pick<MeasureSetting, 'on'>>>): Preset {
  const on = MEASURE_IDS.filter((id) => signals[id].on);
  for (const [preset, ids] of Object.entries(PRESET_MEASURES)) {
    if (ids.length === on.length && ids.every((id) => signals[id].on)) return preset as Preset;
  }
  return 'custom';
}

/** The setting with a preset's switches, every other part kept; a measure turned on now is "since" now. */
export function withPreset(tracking: AnalyticsTracking, preset: Exclude<Preset, 'custom'>, now: number): AnalyticsTracking {
  const on = new Set<MeasureId>(PRESET_MEASURES[preset]);
  const signals = Object.fromEntries(
    MEASURE_IDS.map((id) => {
      const held = tracking.signals[id];
      const next = on.has(id);
      return [id, { ...held, on: next, since: next && !held.on ? now : held.since }];
    }),
  ) as Record<MeasureId, MeasureSetting>;
  return { ...tracking, preset, signals };
}

/** Whether a measure is on at the server or at any place. */
export function onAnywhere(tracking: AnalyticsTracking, id: MeasureId): boolean {
  return tracking.signals[id].on || Object.values(tracking.doors).some((door) => door?.[id]?.on === true);
}

/** The places where a measure is on of their own while the server has it off. */
export function placesOnOwn(tracking: AnalyticsTracking, id: MeasureId): DoorKey[] {
  return (Object.entries(tracking.doors) as [DoorKey, Partial<Record<MeasureId, DoorMeasureSetting>> | undefined][]).filter(([, values]) => values?.[id]?.on === true).map(([door]) => door);
}

/** Who made a change and when, from the audit log. */
export interface ChangeRecord {
  by: string;
  at: number;
}

export interface LoweringView {
  key: string;
  /** The sentence to type, as the server checks it. */
  sentence: string;
  signal: MeasureId | null;
  door: DoorKey | null;
  region: string | null;
  to: Asking | null;
  changed: ChangeRecord | null;
}

export interface TrackingPlace {
  door: DoorKey;
  kind: 'pages' | 'forms' | 'site' | 'app';
  /** The app's name for a site or a customer side; '' for landing pages and forms. */
  name: string;
}

export interface TrackingState {
  tracking: AnalyticsTracking;
  lowerings: LoweringView[];
  changed: ChangeRecord | null;
  places: TrackingPlace[];
  noticeReady: boolean;
  /** False for a reader who holds the analytics grant alone: What is counted without controls. */
  editable: boolean;
  countryTable: { state: 'ready' | 'missing' | 'unreadable'; month: string | null };
  /**
   * The business's country and whether it is in the EU, the EEA, the UK or Switzerland: then `warning` is what is
   * shown beside every lowering and in the sentence dialog, as sent, in `locale`. Read defensively: a server without
   * it shows no warning.
   */
  business?: { country: string | null; inStrictRegion: boolean; warning: string | null } | undefined;
  /** The language the warning is written in. */
  locale?: string | undefined;
}

/** The warning shown beside every lowering, as the server wrote it; null when there is none. */
export function loweringWarning(state: Pick<TrackingState, 'business'>): string | null {
  const warning = state.business?.warning;
  return typeof warning === 'string' && warning.trim() !== '' ? warning : null;
}

/** The language the server writes the warning in: the screen's own. */
function uiLocale(): string {
  return getI18nInstance()?.language ?? 'en-US';
}

export const TRACKING_QUERY_KEY = ['analytics', 'tracking'] as const;

export function trackingQuery() {
  return queryOptions({
    queryKey: TRACKING_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: TrackingState }>(`/api/v1/analytics/tracking?locale=${encodeURIComponent(uiLocale())}`)).data,
  });
}

/** The whole setting, with a typed sentence per new lowering by its key. */
export async function putTracking(tracking: AnalyticsTracking, sentences?: Record<string, string>): Promise<TrackingState> {
  return (await api.put<{ data: TrackingState }>('/api/v1/analytics/tracking', { tracking, ...(sentences === undefined ? {} : { sentences }), locale: uiLocale() })).data;
}

export interface NoticeState {
  awaitingLegalRead: boolean;
  locale: string;
  ready: boolean;
  /** The paragraph in the legal texts' small Markdown; null while no business is named. */
  paragraph: string | null;
  version: string | null;
  copied: { version: string; at: number; by: string | null; byName: string | null } | null;
  outOfDate: boolean;
}

export const NOTICE_QUERY_KEY = ['analytics', 'notice'] as const;

export function noticeQuery(locale: string) {
  return queryOptions({
    queryKey: [...NOTICE_QUERY_KEY, locale],
    queryFn: async () => (await api.get<{ data: NoticeState }>(`/api/v1/analytics/notice?locale=${encodeURIComponent(locale)}`)).data,
  });
}

/** Records that the paragraph of `version` was copied; refused (409) once it changed. */
export async function noticeCopied(version: string, locale: string): Promise<NoticeState> {
  return (await api.post<{ data: NoticeState }>('/api/v1/analytics/notice/copied', { version, locale })).data;
}

/** The reader's own address (as a range of one) and country, as a visitor's are read; null when not known. */
export interface TrackingYou {
  address: string | null;
  country: string | null;
}

export function trackingYouQuery() {
  return queryOptions({
    queryKey: ['analytics', 'tracking', 'you'] as const,
    queryFn: async () => (await api.get<{ data: TrackingYou }>('/api/v1/analytics/tracking/you')).data,
    staleTime: 5 * 60_000,
  });
}
