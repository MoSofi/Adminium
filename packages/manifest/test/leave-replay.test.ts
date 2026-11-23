// SPDX-License-Identifier: AGPL-3.0-only
/** The replay in judge mode: the worked cases of the critique's LV §1, then random histories. */
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

type Lot = core.ReplayLot;
type Day = core.ReplayDay;

const lot = (id: string, from: string, date: string | null, amount: number, over: Partial<Lot> = {}): Lot => ({ id, from, date, amount, state: 'open', ...over });
let nextDay = 0;
const day = (on: string, over: Partial<Day> = {}): Day => ({ id: String((nextDay += 1)), day: on, part: 'am', units: 1000, live: true, ...over });
const usedOf = (result: core.ReplayResult, id: string) => result.lots.find((one) => one.id === id)!.used;
const leftOf = (result: core.ReplayResult, id: string) => result.lots.find((one) => one.id === id)!.left;

describe('which lot a day takes', () => {
  it('takes the earliest date first, statutory before extra', () => {
    const lots = [lot('grant', '2026-01-01', '2026-12-31', 5000, { tier: 'extra' }), lot('stat', '2026-01-01', '2026-12-31', 1000, { tier: 'statutory' }), lot('carry', '2026-01-01', '2026-03-31', 1000)];
    const out = core.replayLeave({ lots, days: [day('2026-02-02'), day('2026-02-03'), day('2026-02-04')] });
    expect(out.charges.map((one) => one.lotId)).toEqual(['carry', 'stat', 'grant']);
  });

  it('skips a lot not yet usable, and one past its date', () => {
    const lots = [lot('old', '2026-01-01', '2026-03-31', 3000), lot('next', '2027-01-01', '2027-12-31', 3000), lot('now', '2026-01-01', '2026-12-31', 3000)];
    const out = core.replayLeave({ lots, days: [day('2026-06-01')] });
    expect(out.charges).toMatchObject([{ lotId: 'now', units: 1000 }]);
  });

  it('puts a lot with no date last', () => {
    const out = core.replayLeave({ lots: [lot('forever', '2026-01-01', null, 1000), lot('dated', '2026-01-01', '2026-12-31', 1000)], days: [day('2026-02-02')] });
    expect(out.charges[0]!.lotId).toBe('dated');
  });

  it('lets one row draw on two lots, so no part of a day is stranded', () => {
    const lots = [lot('a', '2026-01-01', '2026-03-31', 1800), lot('b', '2026-01-01', '2026-12-31', 5000)];
    const halves = ['2026-02-02', '2026-02-03'].flatMap((on) => [day(on, { part: 'am', units: 500 }), day(on, { part: 'pm', units: 500 })]);
    const out = core.replayLeave({ lots, days: halves });
    expect(usedOf(out, 'a')).toBe(1800);
    expect(usedOf(out, 'b')).toBe(200);
    expect(out.charges.filter((one) => one.dayId === halves[3]!.id).map((one) => [one.lotId, one.units])).toEqual([['a', 300], ['b', 200]]);
  });

  it('spends a held lot first and past its date (Maya: 3 days of 2026, booked in February)', () => {
    const lots = [lot('held', '2026-01-01', '2026-12-31', 3000, { state: 'held' }), lot('y27', '2027-01-01', '2027-12-31', 28000)];
    const out = core.replayLeave({ lots, days: [day('2027-02-15'), day('2027-02-16'), day('2027-02-17')] });
    expect(usedOf(out, 'held')).toBe(3000);
    expect(usedOf(out, 'y27')).toBe(0);
  });

  it('lets a sealed lot serve days up to its date, and none after', () => {
    const lots = [lot('sealed', '2026-01-01', '2026-03-31', 3000, { state: 'sealed', lapsed: 2000 }), lot('y26', '2026-01-01', '2026-12-31', 28000)];
    const out = core.replayLeave({ lots, days: [day('2026-03-10'), day('2026-04-10')] });
    expect(out.charges.map((one) => one.lotId)).toEqual(['sealed', 'y26']);
  });

  it('takes nothing from what was carried out or restored', () => {
    const out = core.replayLeave({ lots: [lot('a', '2026-01-01', '2026-12-31', 5000, { carriedOut: 3000, restored: 1000 })], days: [day('2026-02-02'), day('2026-02-03')] });
    expect(out).toMatchObject({ ok: false, shortBy: 1000 });
    expect(leftOf(out, 'a')).toBe(0);
  });

  it('holds an earned lot to what is earned by the day', () => {
    const earn = { every: 'month' as const, from: '2026-01-01', to: '2026-12-31' };
    const lots = [lot('us', '2026-01-01', null, 12000, { earn })];
    expect(core.replayLeave({ lots, days: [day('2026-01-15')] })).toMatchObject({ ok: false, shortBy: 1000 });
    expect(core.replayLeave({ lots, days: [day('2026-02-02')] }).ok).toBe(true);
    // An earlier day leaves a later one short: the forward check.
    expect(core.replayLeave({ lots, days: [day('2026-02-02'), day('2026-02-03')] })).toMatchObject({ ok: false, shortBy: 1000 });
    expect(core.replayLeave({ lots, days: [day('2026-02-02'), day('2026-03-02')] }).ok).toBe(true);
  });
});

describe('which rows charge', () => {
  it('a live row, and a displaced one until HR hands it back', () => {
    expect(core.isCharged({ live: true })).toBe(true);
    expect(core.isCharged({ live: false, state: 'displaced', returnedAt: null })).toBe(true);
    expect(core.isCharged({ live: false, state: 'displaced', returnedAt: '2026-11-20T09:00:00Z' })).toBe(false);
    expect(core.isCharged({ live: false, state: 'cancelled' })).toBe(false);
  });

  it('a displaced day keeps its charge, and returns when confirmed', () => {
    const lots = [lot('a', '2026-01-01', '2026-12-31', 2000)];
    const held = day('2026-05-04', { live: false, state: 'displaced', returnedAt: null });
    expect(usedOf(core.replayLeave({ lots, days: [held] }), 'a')).toBe(1000);
    expect(usedOf(core.replayLeave({ lots, days: [{ ...held, returnedAt: '2026-05-10T10:00:00Z' }] }), 'a')).toBe(0);
  });
});

describe('judging a request', () => {
  it('says by how much it is short', () => {
    const out = core.replayLeave({ lots: [lot('a', '2026-01-01', '2026-12-31', 1500)], days: [day('2026-02-02'), day('2026-02-03')] });
    expect(out).toMatchObject({ ok: false, shortBy: 500 });
    expect(usedOf(out, 'a')).toBe(1500);
  });
});

/** A small seeded generator, so a failure can be run again. */
function random(seed: number) {
  let state = seed >>> 0;
  return (below: number): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) % below);
  };
}

function history(seed: number): { lots: Lot[]; days: Day[]; pick: (below: number) => number } {
  const pick = random(seed);
  const lots: Lot[] = [lot('carry', '2026-01-01', '2026-03-31', pick(6) * 500), lot('stat', '2026-01-01', '2026-12-31', 20000, { tier: 'statutory' }), lot('extra', '2026-01-01', '2026-12-31', pick(9) * 1000, { tier: 'extra' }), lot('y27', '2027-01-01', '2027-12-31', 10000)];
  if (pick(3) === 0) lots.push(lot('held', '2025-01-01', '2025-12-31', pick(4) * 1000, { state: 'held' }));
  const seen = new Set<string>();
  const days: Day[] = [];
  for (let i = 0, n = 1 + pick(30); i < n; i += 1) {
    const on = core.addDays('2026-01-01', pick(540));
    const part = pick(2) === 0 ? 'am' : 'pm';
    if (seen.has(on + part)) continue;
    seen.add(on + part);
    days.push({ id: String(i + 1), day: on, part, units: 500, live: true });
  }
  return { lots, days, pick };
}

describe('4,000 random histories', () => {
  it('replay twice gives the same answer, whatever order the days and lots come in', () => {
    for (let seed = 1; seed <= 4000; seed += 1) {
      const { lots, days, pick } = history(seed);
      const first = core.replayLeave({ lots, days });
      const shuffled = [...days];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = pick(i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
      }
      expect(core.replayLeave({ lots: [...lots].reverse(), days: shuffled }), `seed ${String(seed)}`).toEqual(first);
    }
  });

  it('never charges more than a lot holds, nor a day more than it takes', () => {
    for (let seed = 1; seed <= 4000; seed += 1) {
      const { lots, days } = history(seed);
      const out = core.replayLeave({ lots, days });
      for (const one of out.lots) expect(one.left, `seed ${String(seed)} lot ${one.id}`).toBeGreaterThanOrEqual(0);
      const charged = out.charges.reduce((sum, one) => sum + one.units, 0);
      expect(charged + out.shortBy).toBe(days.reduce((sum, one) => sum + one.units, 0));
    }
  });
});
