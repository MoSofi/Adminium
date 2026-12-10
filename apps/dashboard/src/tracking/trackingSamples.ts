// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Sample answers of the tracking routes, as the comp draws them (Marrow Lane: Sam turned on four measures on 3 Dec
 * and the script on 4 Dec; screen, time and scroll tells visitors outside the strict countries). Used by the stories
 * and the tests only; sample data, never a default.
 */
import { EU_EEA, MEASURE_IDS, MEASURE_KIND, type AnalyticsTracking, type MeasureId, type MeasureSetting, type TrackingState } from './trackingApi.js';

const DAY = 86_400_000;
/** 4 Dec 2026, noon UTC: the comp's "today". */
export const SAMPLE_NOW = Date.UTC(2026, 11, 4, 12);

function setting(id: MeasureId, on: boolean, since: number | null): MeasureSetting {
  const kind = MEASURE_KIND[id];
  // Totals are counted without asking; everything else, the full referring address too, asks first.
  const consent = kind === 'totals' ? 'none' : 'yes';
  const months = kind === 'totals' ? 13 : 6;
  return { on, consent, months, since };
}

/** The setting with exactly `on` turned on, since the given day. */
export function sampleTracking(on: readonly MeasureId[], since: number | null = SAMPLE_NOW - 270 * DAY): AnalyticsTracking {
  const signals = Object.fromEntries(MEASURE_IDS.map((id) => [id, setting(id, on.includes(id), on.includes(id) ? since : null)])) as Record<MeasureId, MeasureSetting>;
  return { v: 1, preset: 'custom', signals, doors: {}, regions: [], leaveOut: { ranges: [], staff: true, doors: [], queryParams: ['gclid', 'fbclid', 'msclkid', 'mc_eid'], honourGpc: true } };
}

/** An updated server that counted views and remembered visitors: Per visitor, nothing new turned on. */
export function sampleUpdated(): TrackingState {
  const tracking = sampleTracking(['views', 'perVisitor']);
  tracking.preset = 'perVisitor';
  return stateOf(tracking);
}

/** Frame 2: Custom, the script lowered outside the strict countries by Sam on 4 Dec. */
export function sampleCustom(): TrackingState {
  const tracking = sampleTracking(['views', 'visitors', 'source', 'campaign', 'country', 'perVisitor', 'measure']);
  for (const id of ['visitors', 'source', 'campaign', 'country'] as const) tracking.signals[id].since = SAMPLE_NOW - DAY;
  tracking.signals.measure = { ...tracking.signals.measure, since: SAMPLE_NOW, consent: 'notice' };
  tracking.regions = [
    { name: 'EU and EEA', countries: [...EU_EEA], consent: {} },
    { name: 'UK and Switzerland', countries: ['GB', 'CH'], consent: { measure: 'yes' } },
  ];
  tracking.doors = { 'site:marrow-lane': { clicks: { on: true } } };
  const state = stateOf(tracking);
  state.lowerings = [
    {
      key: 'measure|server|notice',
      sentence: 'Outside the EU, the EEA, the UK and Switzerland, count screen, time and scroll after telling visitors, who can say no. I am the controller and this is my decision.',
      signal: 'measure',
      door: null,
      region: null,
      to: 'notice',
      changed: { by: 'Sam Whitlow', at: SAMPLE_NOW },
    },
  ];
  state.changed = { by: 'Sam Whitlow', at: SAMPLE_NOW };
  return state;
}

export function stateOf(tracking: AnalyticsTracking, more: Partial<TrackingState> = {}): TrackingState {
  return {
    tracking,
    lowerings: [],
    changed: null,
    places: [
      { door: 'pages', kind: 'pages', name: '' },
      { door: 'forms', kind: 'forms', name: '' },
      { door: 'site:marrow-lane', kind: 'site', name: 'Marrow Lane' },
      { door: 'app:shop', kind: 'app', name: 'Shop' },
    ],
    noticeReady: true,
    editable: true,
    countryTable: { state: 'ready', month: '2026-11' },
    ...more,
  };
}
