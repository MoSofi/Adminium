// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Tracking's arithmetic, kept apart from its drawing so it can be tested alone: the summary strip's figures, the
 * Custom card's difference, the update card's rule, and the typed sentence's comparison (the server checks again).
 */
import {
  MEASURE_IDS,
  PRESET_MEASURES,
  presetOf,
  type AnalyticsTracking,
  type Asking,
  type LoweringView,
  type MeasureId,
  type Preset,
  type TrackingState,
} from '../../../tracking/trackingApi.js';

export const TRACKING_PARTS = ['presets', 'what', 'places', 'asking', 'leave', 'keeping', 'notice'] as const;
export type TrackingPart = (typeof TRACKING_PARTS)[number];

export function partOf(value: unknown): TrackingPart {
  return TRACKING_PARTS.includes(value as TrackingPart) ? (value as TrackingPart) : 'presets';
}

export interface Summary {
  preset: Preset;
  measures: number;
  asksFirst: number;
  keptUpTo: number;
  regions: number;
  ownPlaces: number;
}

/**
 * The strip: always what is saved, never the draft. A measure asks first where it asks first anywhere: its asking is
 * "Asks first", or it is lowered (a lowering stops at the strict countries, which are still asked first).
 */
export function summaryOf(tracking: AnalyticsTracking, lowerings: readonly Pick<LoweringView, 'signal'>[] = []): Summary {
  const on = MEASURE_IDS.filter((id) => tracking.signals[id].on);
  const lowered = new Set(lowerings.map((one) => one.signal));
  return {
    preset: presetOf(tracking.signals),
    measures: on.length,
    asksFirst: on.filter((id) => tracking.signals[id].consent === 'yes' || lowered.has(id)).length,
    keptUpTo: on.reduce((most, id) => Math.max(most, tracking.signals[id].months), 0),
    regions: tracking.regions.length,
    ownPlaces: Object.values(tracking.doors).filter((door) => door !== undefined && Object.keys(door).length > 0).length,
  };
}

/** The measures that are new since the old three levels, all "just counts": the update card names them. */
export const NEW_TOTALS: readonly MeasureId[] = ['visitors', 'source', 'campaign', 'country', 'device', 'language'];

/** An updated server that has not yet turned any new measure on: none of them was ever on. */
export function newMeasuresWaiting(tracking: AnalyticsTracking): boolean {
  return NEW_TOTALS.every((id) => !tracking.signals[id].on && tracking.signals[id].since === null);
}

/** The largest preset whose measures are all on, and what is on beyond it: the Custom card's words. */
export function customDiff(tracking: AnalyticsTracking): { base: Exclude<Preset, 'custom'>; plus: MeasureId[] } {
  let base: Exclude<Preset, 'custom'> = 'off';
  for (const [preset, ids] of Object.entries(PRESET_MEASURES) as [Exclude<Preset, 'custom'>, readonly MeasureId[]][]) {
    if (ids.every((id) => tracking.signals[id].on) && ids.length >= PRESET_MEASURES[base].length) base = preset;
  }
  const held = new Set(PRESET_MEASURES[base]);
  return { base, plus: MEASURE_IDS.filter((id) => tracking.signals[id].on && !held.has(id)) };
}

/** The asking a lowering replaces: at its place, its region, or the server. */
export function askingBefore(tracking: AnalyticsTracking, lowering: LoweringView): Asking | null {
  if (lowering.signal === null) return null;
  const server = tracking.signals[lowering.signal].consent;
  if (lowering.door !== null) return tracking.doors[lowering.door]?.[lowering.signal]?.consent ?? server;
  if (lowering.region !== null) return tracking.regions.find((rule) => rule.name === lowering.region)?.consent[lowering.signal] ?? server;
  return server;
}

/**
 * As the server compares, in any of the eight languages: case, spaces (and any space beside a Chinese character or a
 * quote), the kind of quote marks, the Arabic and Chinese comma and full stop, and a last full stop aside.
 */
export function sentenceMatches(typed: string, sentence: string): boolean {
  const norm = (text: string): string =>
    text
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
  return norm(typed) === norm(sentence);
}

/** Whether two settings differ (the draft against what is saved). */
export function differs(a: AnalyticsTracking, b: AnalyticsTracking): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

/** What each part of the tab is handed: the saved state, the draft and its saving. */
export interface PartProps {
  state: TrackingState;
  draft: AnalyticsTracking;
  setDraft: (next: AnalyticsTracking) => void;
  dirty: boolean;
  busy: boolean;
  save: (next?: AnalyticsTracking) => void;
  cancel: () => void;
  go: (part: TrackingPart) => void;
}
