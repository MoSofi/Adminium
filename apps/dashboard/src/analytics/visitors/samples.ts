// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A week of made-up visits, as the analytics read answers them, and the week
 * before: for the tab's tests and its stories. A bakery's site, its landing
 * page, its contact form and its shop's products.
 */
import type { VisitorsData } from './visitorsApi.js';

const DAYS = ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'];
const BEFORE = ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];

const ON = ['views', 'visitors', 'source', 'campaign', 'country', 'device', 'language'] as const;
const OFF = ['referrer', 'measure', 'clicks', 'appScreens', 'perVisitor', 'customer'] as const;

function measures(): VisitorsData['measures'] {
  return [
    ...ON.map((id) => ({ id, on: true, since: id === 'language' ? Date.UTC(2026, 11, 6) : Date.UTC(2026, 9, 1) })),
    ...OFF.map((id) => ({ id, on: false, since: null })),
  ];
}

function perDay(days: readonly string[], kind: VisitorsData['series'][number]['kind'], values: readonly number[]): VisitorsData['series'] {
  return days.map((day, i) => ({ day, kind, views: values[i] ?? 0 })).filter((one) => one.views > 0);
}

const INSTALLS: VisitorsData['installs'] = [
  { installId: 'landing', key: 'pages', kind: 'add-on' },
  { installId: 'site', key: 'marrow-lane', kind: 'app' },
  { installId: 'shop', key: 'bakery-shop', kind: 'app' },
  { installId: 'forms', key: null, kind: null },
];

const NAMED_INSTALLS: VisitorsData['named']['installs'] = [
  { installId: 'landing', name: 'Landing pages', site: null, counted: [] },
  { installId: 'site', name: 'Marrow Lane', site: 'Marrow Lane', counted: [] },
  { installId: 'shop', name: 'Bakery shop', site: null, counted: [{ place: 'products', label: 'Products' }] },
  { installId: 'forms', name: null, site: null, counted: [] },
];

export function sampleVisitors(): { current: VisitorsData; prior: VisitorsData } {
  const current: VisitorsData = {
    from: DAYS[0]!,
    to: DAYS[6]!,
    countingSince: Date.UTC(2026, 9, 1),
    measures: measures(),
    totals: [
      { kind: 'page', views: 500 },
      { kind: 'site-page', views: 300 },
      { kind: 'form-page', views: 50 },
      { kind: 'app-screen', views: 50 },
      { kind: 'row-view', views: 200 },
      { kind: 'form-opened', views: 70 },
      { kind: 'form-sent', views: 40 },
    ],
    series: [
      ...perDay(DAYS, 'page', [60, 70, 80, 70, 80, 70, 70]),
      ...perDay(DAYS, 'site-page', [40, 40, 40, 40, 40, 50, 50]),
      ...perDay(DAYS, 'form-page', [50]),
      ...perDay(DAYS, 'app-screen', [0, 50]),
      ...perDay(DAYS, 'row-view', [20, 30, 30, 30, 30, 30, 30]),
      ...perDay(DAYS, 'form-sent', [5, 5, 5, 5, 5, 5, 10]),
    ],
    tops: [
      { kind: 'page', installId: 'landing', thing: 'spring', place: '', views: 500 },
      { kind: 'site-page', installId: 'site', thing: 'menu', place: '', views: 300 },
      { kind: 'row-view', installId: 'shop', thing: '5', place: 'products', views: 150 },
      { kind: 'row-view', installId: 'shop', thing: '42', place: 'products', views: 50 },
      { kind: 'form-opened', installId: 'forms', thing: 'f1', place: '', views: 70 },
      { kind: 'form-page', installId: 'forms', thing: 'f1', place: '', views: 50 },
      { kind: 'form-sent', installId: 'forms', thing: 'f1', place: '', views: 40 },
    ],
    installs: INSTALLS,
    left: [],
    breakdowns: [
      { dim: 'source', views: 1100, values: [{ value: '(direct)', views: 500 }, { value: 'google', views: 400 }, { value: 'instagram.com', views: 200 }] },
      { dim: 'utm_source', views: 90, values: [{ value: 'newsletter', views: 90 }] },
      { dim: 'utm_medium', views: 2, values: [{ value: 'email', views: 2 }] },
      { dim: 'utm_campaign', views: 90, values: [{ value: 'spring', views: 90 }] },
      { dim: 'country', views: 1100, values: [{ value: 'DE', views: 600 }, { value: 'AT', views: 300 }, { value: '(unknown)', views: 200 }] },
      { dim: 'device', views: 1100, values: [{ value: 'mobile', views: 660 }, { value: 'desktop', views: 390 }, { value: 'tablet', views: 50 }] },
      { dim: 'browser', views: 1100, values: [{ value: 'Chrome', views: 600 }, { value: 'Safari', views: 500 }] },
      { dim: 'os', views: 1100, values: [{ value: 'Android', views: 500 }, { value: 'iOS', views: 300 }, { value: 'Windows', views: 300 }] },
      { dim: 'language', views: 900, values: [{ value: 'de', views: 700 }, { value: 'en', views: 200 }] },
    ],
    visitors: DAYS.map((day) => ({ day, about: 100 })),
    history: [],
    named: {
      things: [
        { kind: 'page', installId: 'landing', thing: 'spring', place: '', name: 'Spring offer' },
        { kind: 'site-page', installId: 'site', thing: 'menu', place: '', name: 'Menu' },
        { kind: 'row-view', installId: 'shop', thing: '5', place: 'products', name: 'Rye loaf' },
        { kind: 'row-view', installId: 'shop', thing: '42', place: 'products', name: null },
        { kind: 'form-opened', installId: 'forms', thing: 'f1', place: '', name: 'Contact' },
        { kind: 'form-page', installId: 'forms', thing: 'f1', place: '', name: 'Contact' },
        { kind: 'form-sent', installId: 'forms', thing: 'f1', place: '', name: 'Contact' },
      ],
      installs: NAMED_INSTALLS,
    },
    reach: 'reachable',
  };
  const prior: VisitorsData = {
    ...current,
    from: BEFORE[0]!,
    to: BEFORE[6]!,
    totals: [
      { kind: 'page', views: 400 },
      { kind: 'site-page', views: 300 },
      { kind: 'form-page', views: 50 },
      { kind: 'app-screen', views: 50 },
      { kind: 'row-view', views: 200 },
      { kind: 'form-sent', views: 50 },
    ],
    series: perDay(BEFORE, 'page', [50, 60, 60, 60, 60, 60, 50]),
    tops: [
      { kind: 'page', installId: 'landing', thing: 'spring', place: '', views: 400 },
      { kind: 'row-view', installId: 'shop', thing: '5', place: 'products', views: 120 },
    ],
    breakdowns: [{ dim: 'source', views: 1000, values: [{ value: '(direct)', views: 450 }, { value: 'google', views: 420 }] }],
    visitors: BEFORE.map((day, i) => ({ day, about: i === 0 ? 100 : 90 })),
  };
  return { current, prior };
}
