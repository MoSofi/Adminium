// SPDX-License-Identifier: AGPL-3.0-only
/** `leaveState`: the one read. It writes nothing, opens no year, and works "taken" out from the date. */
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const lot = (id: string, year: number, amount: number, over: Partial<core.StateLot> = {}): core.StateLot => ({ id, kind: 'grant', year, from: `${String(year)}-01-01`, date: `${String(year)}-12-31`, state: 'open', amount, ...over });
const row = (id: string, day: string, over: Partial<core.ReplayDay> = {}): core.ReplayDay => ({ id, day, part: 'am', units: 500, live: true, state: 'approved', ...over });
const year = (state: core.LeaveStanding, which: number) => state.years.find((one) => one.year === which)!;

describe('leaveState', () => {
  it('works taken, booked and waiting out from the day', () => {
    const state = core.leaveState({
      today: '2026-11-17',
      lots: [lot('a', 2026, 10000)],
      days: [row('1', '2026-11-16'), row('2', '2026-11-17', { part: 'am' }), row('3', '2026-11-17', { part: 'pm' }), row('4', '2026-11-18'), row('5', '2026-11-19', { state: 'pending' })],
    });
    expect(year(state, 2026)).toMatchObject({ granted: 10000, taken: 1000, booked: 1000, pending: 500, left: 7500, opened: true });
  });

  it('moves a day from booked to taken as the date passes, with nothing written', () => {
    const input = { lots: [lot('a', 2026, 10000)], days: [row('1', '2026-11-18')] };
    expect(year(core.leaveState({ ...input, today: '2026-11-17' }), 2026)).toMatchObject({ taken: 0, booked: 500 });
    expect(year(core.leaveState({ ...input, today: '2026-11-19' }), 2026)).toMatchObject({ taken: 500, booked: 0 });
  });

  it('reads a sample person as of the sample\'s day, for ever', () => {
    const state = core.leaveState({ today: '2029-02-01', sampleAsOf: '2026-11-17', lots: [lot('a', 2026, 10000)], days: [row('1', '2026-11-18')] });
    expect(state.asOf).toBe('2026-11-17');
    expect(year(state, 2026)).toMatchObject({ taken: 0, booked: 500 });
    expect(state.years.map((one) => one.year)).toEqual([2026]);
  });

  it('works an unopened year out as virtual lots, and says it is not open', () => {
    const openYear = (which: number) => [lot(`virtual:${String(which)}`, which, 28000)];
    const state = core.leaveState({ today: '2026-11-17', lots: [lot('a', 2026, 1000)], days: [row('1', '2027-02-01')], openYear });
    expect(year(state, 2027)).toMatchObject({ opened: false, granted: 28000, booked: 500, left: 27500 });
    expect(state.lots.find((one) => one.id === 'virtual:2027')).toMatchObject({ virtual: true, used: 500 });
    expect(year(state, 2026).opened).toBe(true);
  });

  it('answers for a year no day falls in yet, when asked', () => {
    const openYear = (which: number) => [lot(`virtual:${String(which)}`, which, 28000)];
    const state = core.leaveState({ today: '2026-11-17', lots: [lot('a', 2026, 1000)], days: [], openYear, alsoYears: [2027] });
    expect(year(state, 2027)).toMatchObject({ opened: false, granted: 28000, left: 28000 });
  });

  it('does not open a year that already has lots', () => {
    let asked = 0;
    core.leaveState({ today: '2026-11-17', lots: [lot('a', 2026, 1000)], days: [row('1', '2026-11-18')], openYear: () => ((asked += 1), []) });
    expect(asked).toBe(0);
  });

  it('leaves what it is given as it was', () => {
    const lots = [lot('a', 2026, 1000, { state: 'sealed', date: '2026-03-31', lapsed: 500 })];
    const days = [row('1', '2026-03-02')];
    const before = JSON.stringify({ lots, days });
    core.leaveState({ today: '2026-11-17', lots, days, draft: { days: [{ day: '2026-11-18', part: 'am', units: 500 }] } });
    expect(JSON.stringify({ lots, days })).toBe(before);
  });

  it('answers a draft: whether it fits, by how much not, and the balance after', () => {
    const base = { today: '2026-11-17', lots: [lot('a', 2026, 1000)], days: [row('1', '2026-11-18')] };
    const fits = core.leaveState({ ...base, draft: { days: [{ day: '2026-11-19', part: 'am', units: 500 }] } });
    expect(fits).toMatchObject({ fits: true, shortBy: 0 });
    expect(year(fits, 2026)).toMatchObject({ pending: 500, booked: 500, left: 0 });
    expect(core.leaveState({ ...base, draft: { days: [{ day: '2026-11-19', part: 'am', units: 1000 }] } })).toMatchObject({ fits: false, shortBy: 500 });
  });

  it('judges a change of dates without counting the days it replaces', () => {
    const base = { today: '2026-11-17', lots: [lot('a', 2026, 500)], days: [row('1', '2026-11-18')] };
    expect(core.leaveState({ ...base, draft: { days: [{ day: '2026-11-19', part: 'am', units: 500 }] } }).fits).toBe(false);
    expect(core.leaveState({ ...base, draft: { days: [{ day: '2026-11-19', part: 'am', units: 500 }], replaces: ['1'] } }).fits).toBe(true);
  });

  it('never refuses a plain read, and shows a shortfall as an overdraft for HR', () => {
    const state = core.leaveState({ today: '2026-11-17', lots: [lot('a', 2026, 500)], days: [row('1', '2026-11-16'), row('2', '2026-11-16', { part: 'pm' })] });
    expect(state.fits).toBe(true);
    expect(year(state, 2026)).toMatchObject({ overdraft: 500, taken: 1000, left: -500 });
  });

  it('counts days handed back after their date as the person\'s again', () => {
    const state = core.leaveState({ today: '2026-11-17', lots: [lot('s', 2026, 2000, { state: 'sealed', date: '2026-03-31', lapsed: 1000 })], days: [] });
    expect(year(state, 2026)).toMatchObject({ lapsed: 1000, restored: 1000, left: 1000 });
  });

  it('shows less lapsed when a late day takes it back', () => {
    const state = core.leaveState({ today: '2026-11-17', lots: [lot('s', 2026, 2000, { state: 'sealed', date: '2026-03-31', lapsed: 2000 })], days: [row('1', '2026-03-02', { units: 1000 })] });
    expect(year(state, 2026)).toMatchObject({ lapsed: 1000, taken: 1000, left: 0 });
  });
});
