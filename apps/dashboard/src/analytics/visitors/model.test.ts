// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { isFew, sourceKindOf, visitorsModel } from './model.js';
import { daysOf, periodRanges } from './period.js';
import { sampleVisitors } from './samples.js';
import type { VisitorsData } from './visitorsApi.js';

const NOW = new Date(2026, 11, 10, 15, 0, 0);

describe('the days a period covers', () => {
  it('reads each period the place can choose, and what it is held against', () => {
    expect(periodRanges('today', 'prior', NOW)).toEqual({ range: { from: '2026-12-10', to: '2026-12-10', days: 1 }, against: { from: '2026-12-09', to: '2026-12-09', days: 1 } });
    expect(periodRanges('7d', 'prior', NOW)).toEqual({ range: { from: '2026-12-04', to: '2026-12-10', days: 7 }, against: { from: '2026-11-27', to: '2026-12-03', days: 7 } });
    expect(periodRanges('30d', 'none', NOW)).toEqual({ range: { from: '2026-11-11', to: '2026-12-10', days: 30 }, against: null });
    // This month so far, against the same days of the month before.
    expect(periodRanges('month', 'prior', NOW)).toEqual({ range: { from: '2026-12-01', to: '2026-12-10', days: 10 }, against: { from: '2026-11-01', to: '2026-11-10', days: 10 } });
    expect(periodRanges('last-month', 'prior', NOW)).toEqual({ range: { from: '2026-11-01', to: '2026-11-30', days: 30 }, against: { from: '2026-10-01', to: '2026-10-31', days: 31 } });
    expect(periodRanges('2026-12-01..2026-12-05', 'year', NOW)).toEqual({ range: { from: '2026-12-01', to: '2026-12-05', days: 5 }, against: { from: '2025-12-01', to: '2025-12-05', days: 5 } });
  });

  it('reads a range it cannot use as the last 30 days', () => {
    const thirty = periodRanges('30d', 'none', NOW).range;
    for (const period of ['2026-12-05..2026-12-01', '2026-12-01..2026-12-31', '2026-02-30..2026-03-02', '2024-01-01..2026-12-01', 'week', '']) {
      expect(periodRanges(period, 'none', NOW).range).toEqual(thirty);
    }
  });

  it('holds 29 February against the 28th a year back', () => {
    expect(periodRanges('2028-02-29..2028-02-29', 'year', new Date(2028, 2, 5)).against).toEqual({ from: '2027-02-28', to: '2027-02-28', days: 1 });
  });

  it('lists every day of a range', () => {
    expect(daysOf({ from: '2026-02-27', to: '2026-03-02' })).toEqual(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);
    expect(daysOf({ from: 'nope', to: '2026-03-02' })).toEqual([]);
  });
});

describe('what the Visitors tab shows', () => {
  const range = { from: '2026-12-04', to: '2026-12-10' };

  it('adds up the tiles and holds each against the period before', () => {
    const { current, prior } = sampleVisitors();
    const model = visitorsModel({ data: current, prior, range });
    const tile = (id: string) => model.tiles.find((one) => one.id === id)!;
    // Views are what strangers opened: a form opened in a page or sent is not one.
    expect(tile('views')).toMatchObject({ value: 1100, prior: 1000, change: { kind: 'ratio', ratio: 0.1 }, about: false });
    expect(tile('visitors')).toMatchObject({ value: 700, prior: 640, about: true });
    expect(tile('formsSent')).toMatchObject({ value: 40, prior: 50, change: { kind: 'ratio', ratio: -0.2 }, spark: null });
    expect(tile('counted')).toMatchObject({ value: 200 });
    expect(model.countedLabel).toBe('Products');
    expect(model.days).toHaveLength(7);
    expect(model.viewsByDay.reduce((a, b) => a + b, 0)).toBe(1100);
  });

  it('names each thing, says where it is, and marks one missing before as new only when that list was whole', () => {
    const { current, prior } = sampleVisitors();
    const model = visitorsModel({ data: current, prior, range });
    expect(model.pages.map((row) => [row.name, row.where, row.change])).toEqual([
      ['Spring offer', { kind: 'landing' }, { kind: 'ratio', ratio: 0.25 }],
      ['Menu', { kind: 'site', site: 'Marrow Lane' }, { kind: 'new' }],
    ]);
    expect(model.pages[0]!.share).toBe(1);
    // The list before was cut at the most asked for: what is missing from it may have been there.
    const full: VisitorsData = { ...prior, tops: [...prior.tops, ...Array.from({ length: 50 }, (_, i) => ({ kind: 'site-page' as const, installId: 'site', thing: `p${String(i)}`, place: '', views: 1 }))] };
    expect(visitorsModel({ data: current, prior: full, range }).pages[1]!.change).toBeNull();
    // A thing the server could not name reads as itself.
    expect(model.products.map((row) => row.name)).toEqual(['Rye loaf', '42']);
    expect(model.forms).toEqual([{ key: JSON.stringify(['forms', 'f1']), name: 'Contact', opened: 120, sent: 40, openedShare: 1, sentShare: 40 / 120 }]);
  });

  it('draws no change without days to hold against', () => {
    const { current } = sampleVisitors();
    const model = visitorsModel({ data: current, prior: null, range });
    expect(model.tiles.every((tile) => tile.change === null && tile.prior === null)).toBe(true);
    expect(model.pages.every((row) => row.change === null)).toBe(true);
  });

  it('shows a breakdown only while its measure is on, and says since when it was turned on', () => {
    const { current, prior } = sampleVisitors();
    const model = visitorsModel({ data: current, prior, range });
    expect(model.breakdowns.map((one) => [one.id, one.since])).toEqual([
      ['country', null],
      ['device', null],
      ['language', '2026-12-06'],
      ['browser', null],
      ['os', null],
    ]);
    expect(model.breakdowns.find((one) => one.id === 'device')!.rows[0]!.where).toEqual({ kind: 'share', ratio: 0.6 });
    expect(model.breakdowns.find((one) => one.id === 'country')!.rows.at(-1)!.where).toEqual({ kind: 'unknownCountry' });
    // Sources turned on inside the period: counted from then, and never compared.
    expect(model.sourcesSince).toBeNull();
    const late = { ...current, measures: current.measures.map((one) => (one.id === 'source' ? { ...one, since: Date.UTC(2026, 11, 8) } : one)) };
    const lateModel = visitorsModel({ data: late, prior, range });
    expect(lateModel.sourcesSince).toBe('2026-12-08');
    expect(lateModel.sources.every((row) => row.change === null)).toBe(true);
    // Turned off: gone, whatever was counted.
    const off = { ...current, measures: current.measures.map((one) => (one.id === 'country' ? { ...one, on: false } : one)) };
    expect(visitorsModel({ data: off, prior, range }).breakdowns.map((one) => one.id)).not.toContain('country');
  });

  it('lists the clicks under the names the pages gave them, and the sites counted links lead to, while clicks are counted', () => {
    const { current, prior } = sampleVisitors();
    const clicked: VisitorsData = {
      ...current,
      measures: current.measures.map((one) => (one.id === 'clicks' ? { ...one, on: true, since: Date.UTC(2026, 9, 1) } : one)),
      breakdowns: [...current.breakdowns, { dim: 'click', views: 40, values: [{ value: 'Order now', views: 30 }, { value: 'Our map', views: 10 }] }, { dim: 'outlink', views: 10, values: [{ value: 'maps.example.com', views: 10 }] }],
    };
    const model = visitorsModel({ data: clicked, prior, range });
    expect(model.breakdowns.filter((one) => one.measure === 'clicks').map((one) => [one.id, one.rows.map((row) => row.name)])).toEqual([
      ['clicks', ['Order now', 'Our map']],
      ['outlinks', ['maps.example.com']],
    ]);
    expect(visitorsModel({ data: { ...clicked, measures: current.measures }, prior, range }).breakdowns.some((one) => one.measure === 'clicks')).toBe(false);
  });

  it('lists each utm_ tag on its own, and says what kind of place a source is', () => {
    const { current, prior } = sampleVisitors();
    const model = visitorsModel({ data: current, prior, range });
    expect(model.campaigns).toEqual([
      { tag: 'utm_campaign', value: 'spring', views: 90 },
      { tag: 'utm_source', value: 'newsletter', views: 90 },
      { tag: 'utm_medium', value: 'email', views: 2 },
    ]);
    expect(model.sources.map((row) => [row.name, row.where])).toEqual([
      ['(direct)', null],
      ['google', { kind: 'sourceKind', sourceKind: 'search' }],
      ['instagram.com', { kind: 'sourceKind', sourceKind: 'social' }],
    ]);
    expect(sourceKindOf('www.duckduckgo.com')).toBe('search');
    expect(sourceKindOf('example.org')).toBeNull();
  });

  it('says how counted rows get there when no app marks any', () => {
    const { current, prior } = sampleVisitors();
    const none: VisitorsData = { ...current, tops: current.tops.filter((one) => one.kind !== 'row-view'), totals: current.totals.filter((one) => one.kind !== 'row-view'), named: { ...current.named, installs: [] } };
    const model = visitorsModel({ data: none, prior, range });
    expect(model.countedLabel).toBeNull();
    expect(model.tiles.map((tile) => tile.id)).toEqual(['views', 'visitors', 'formsSent']);
  });

  it('reads under 3 as few', () => {
    expect([0, 1, 2, 3].map(isFew)).toEqual([false, true, true, false]);
  });
});
