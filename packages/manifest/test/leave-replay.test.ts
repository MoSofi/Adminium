// SPDX-License-Identifier: AGPL-3.0-only
/** The replay in judge mode: worked cases where one figure per year goes wrong, then random histories. */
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

describe('what nobody may refuse (absorb)', () => {
  const lots = () => [lot('a', '2026-01-01', '2026-12-31', 1000)];

  it('puts the shortfall on an overdraft lot of the day\'s year, and refuses nothing', () => {
    const out = core.replayLeave({ mode: 'absorb', lots: lots(), days: [day('2026-12-21'), day('2026-12-22')] });
    expect(out.ok).toBe(true);
    expect(out.overdraft).toEqual([{ year: 2026, lotId: 'overdraft:2026', units: 1000 }]);
    expect(out.charges.map((one) => one.lotId)).toEqual(['a', 'overdraft:2026']);
  });

  it('uses the year\'s overdraft lot when it has one, and never spends it as an ordinary lot', () => {
    const withLot = [...lots(), lot('od', '2026-01-01', '2026-12-31', 5000, { overdraft: true, year: 2026 })];
    const out = core.replayLeave({ mode: 'absorb', lots: withLot, days: [day('2026-12-21'), day('2026-12-22')] });
    expect(out.overdraft).toEqual([{ year: 2026, lotId: 'od', units: 1000 }]);
    expect(core.replayLeave({ lots: withLot, days: [day('2026-12-21'), day('2026-12-22')] })).toMatchObject({ ok: false, shortBy: 1000 });
  });

  it('keeps a year\'s shortfall in that year', () => {
    const out = core.replayLeave({ mode: 'absorb', lots: [], days: [day('2026-12-21'), day('2027-01-04')] });
    expect(out.overdraft.map((one) => [one.year, one.units])).toEqual([[2026, 1000], [2027, 1000]]);
  });

  it('drops as soon as a day is cancelled', () => {
    const days = [day('2026-12-21'), day('2026-12-22')];
    expect(core.replayLeave({ mode: 'absorb', lots: lots(), days: days.slice(0, 1) }).overdraft).toEqual([]);
  });

  it('does not refuse somebody\'s new request for a shortfall that was already there', () => {
    const recorded = day('2026-03-02');
    const asked = day('2027-02-01');
    const both = [lot('y27', '2027-01-01', '2027-12-31', 1000)];
    const out = core.replayLeave({ lots: both, days: [recorded, asked], fresh: new Set([asked.id]) });
    expect(out).toMatchObject({ ok: true, shortBy: 0 });
    expect(out.overdraft).toEqual([{ year: 2026, lotId: 'overdraft:2026', units: 1000 }]);
  });

  it('refuses only what a new request adds to it', () => {
    const recorded = day('2026-03-02');
    const asked = day('2026-03-03');
    expect(core.replayLeave({ lots: [], days: [recorded, asked], fresh: new Set([asked.id]) })).toMatchObject({ ok: false, shortBy: 1000 });
  });
});

describe('a sealed lot', () => {
  const sealed = (over: Partial<Lot> = {}) => lot('s', '2026-01-01', '2026-03-31', 3000, { state: 'sealed', ...over });

  it('takes back what lapsed for a past day recorded late', () => {
    const out = core.replayLeave({ lots: [sealed({ lapsed: 3000 }), lot('y', '2026-01-01', '2026-12-31', 28000)], days: [day('2026-03-10')], mode: 'absorb' });
    expect(out.charges[0]!.lotId).toBe('s');
    expect(out.corrections).toEqual([{ lotId: 's', units: 1000, postKey: 'lapse-fix:s:0' }]);
    expect(out.restores).toEqual([]);
    expect(leftOf(out, 's')).toBe(0);
    expect(leftOf(out, 'y')).toBe(28000);
  });

  it('hands back days cancelled after its date, once', () => {
    const out = core.replayLeave({ lots: [sealed({ lapsed: 1000 })], days: [day('2026-03-10')], mode: 'absorb' });
    expect(out.corrections).toEqual([]);
    expect(out.restores).toEqual([{ lotId: 's', units: 1000, postKey: 'restore:s:0' }]);
    expect(leftOf(out, 's')).toBe(0);
    // Posted, the next replay finds nothing more to do.
    const again = core.replayLeave({ lots: [sealed({ lapsed: 1000, restored: 1000, restores: 1 })], days: [day('2026-03-10')], mode: 'absorb' });
    expect(again.restores).toEqual([]);
    expect(again.corrections).toEqual([]);
  });

  it('numbers a second restore after the first', () => {
    const out = core.replayLeave({ lots: [sealed({ lapsed: 1000, restored: 1000, restores: 1 })], days: [], mode: 'absorb' });
    expect(out.restores).toEqual([{ lotId: 's', units: 1000, postKey: 'restore:s:1' }]);
  });
});

describe('writing only what differs', () => {
  it('adds, changes and removes by day and lot', () => {
    const stored = [{ id: 'c1', dayId: '1', lotId: 'a', units: 500 }, { id: 'c2', dayId: '2', lotId: 'a', units: 500 }, { id: 'c3', dayId: '3', lotId: 'a', units: 500 }];
    const next = [{ dayId: '1', lotId: 'a', units: 500 }, { dayId: '2', lotId: 'a', units: 300 }, { dayId: '2', lotId: 'b', units: 200 }];
    expect(core.diffCharges(stored, next)).toEqual({ add: [{ dayId: '2', lotId: 'b', units: 200 }], change: [{ id: 'c2', units: 300 }], remove: ['c3'] });
    expect(core.diffCharges(stored, stored)).toEqual({ add: [], change: [], remove: [] });
  });
});

/** Apply what a replay asks to post, as the save would: a correction lowers the lapse, a restore moves units to a new lot. */
function posted(lots: readonly Lot[], out: core.ReplayResult, on: string): Lot[] {
  const next = lots.map((one) => ({ ...one }));
  for (const post of out.corrections) {
    const one = next.find((candidate) => candidate.id === post.lotId)!;
    one.lapsed = (one.lapsed ?? 0) - post.units;
    one.corrections = (one.corrections ?? 0) + 1;
  }
  for (const post of out.restores) {
    const one = next.find((candidate) => candidate.id === post.lotId)!;
    one.restored = (one.restored ?? 0) + post.units;
    one.restores = (one.restores ?? 0) + 1;
    next.push(lot(post.postKey, on, core.addDays(on, 90), post.units));
  }
  return next;
}
const balance = (lots: readonly Lot[], days: readonly Day[]) => {
  const out = core.replayLeave({ mode: 'absorb', lots, days });
  return out.lots.reduce((sum, one) => sum + one.left, 0) + out.restores.reduce((sum, one) => sum + one.units, 0);
};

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

  it('a past day gives the same balance recorded after the lapse as before it', () => {
    let exercised = 0;
    for (let seed = 1; seed <= 4000; seed += 1) {
      const pick = random(seed);
      const carry = (1 + pick(6)) * 500;
      const known = Array.from({ length: pick(3) }, (_, i) => day(`2026-02-${String(10 + i)}`, { units: 500 }));
      const late = Array.from({ length: 1 + pick(4) }, (_, i) => day(`2026-03-${String(10 + i)}`, { units: 500 }));
      const open: Lot[] = [lot('carry', '2026-01-01', '2026-03-31', carry), lot('grant', '2026-01-01', '2026-12-31', 28000)];
      // Every day known when the lot lapsed.
      const all = [...known, ...late];
      const usedThen = core.replayLeave({ lots: open, days: all }).lots.find((one) => one.id === 'carry')!.used;
      const inTime: Lot[] = [{ ...open[0]!, state: 'sealed', lapsed: carry - usedThen }, open[1]!];
      // The late days recorded after it lapsed on what was known.
      const usedBefore = core.replayLeave({ lots: open, days: known }).lots.find((one) => one.id === 'carry')!.used;
      const lateLots: Lot[] = [{ ...open[0]!, state: 'sealed', lapsed: carry - usedBefore }, open[1]!];
      const replayed = core.replayLeave({ mode: 'absorb', lots: lateLots, days: all });
      if (replayed.corrections.length > 0) exercised += 1;
      expect(balance(posted(lateLots, replayed, '2026-04-05'), all), `seed ${String(seed)}`).toBe(balance(inTime, all));
    }
    expect(exercised).toBeGreaterThan(1000);
  });

  it('a cancel after expiry posts exactly one restored lot, and a second replay posts nothing', () => {
    let exercised = 0;
    for (let seed = 1; seed <= 4000; seed += 1) {
      const pick = random(seed);
      const carry = (2 + pick(5)) * 500;
      const days = Array.from({ length: 2 + pick(3) }, (_, i) => day(`2026-03-${String(10 + i)}`, { units: 500 }));
      const open: Lot[] = [lot('carry', '2026-01-01', '2026-03-31', carry), lot('grant', '2026-01-01', '2026-12-31', 28000)];
      const usedThen = core.replayLeave({ lots: open, days }).lots.find((one) => one.id === 'carry')!.used;
      const sealedLots: Lot[] = [{ ...open[0]!, state: 'sealed', lapsed: carry - usedThen }, open[1]!];
      const left = days.slice(1);
      const first = core.replayLeave({ mode: 'absorb', lots: sealedLots, days: left });
      const usedNow = first.lots.find((one) => one.id === 'carry')!.used;
      if (usedNow < usedThen) {
        exercised += 1;
        expect(first.restores, `seed ${String(seed)}`).toEqual([{ lotId: 'carry', units: usedThen - usedNow, postKey: 'restore:carry:0' }]);
      }
      const next = posted(sealedLots, first, '2026-04-05');
      const second = core.replayLeave({ mode: 'absorb', lots: next, days: left });
      expect(second.restores, `seed ${String(seed)}`).toEqual([]);
      expect(second.corrections, `seed ${String(seed)}`).toEqual([]);
      expect(core.replayLeave({ mode: 'absorb', lots: next, days: left }), `seed ${String(seed)}`).toEqual(second);
    }
    expect(exercised).toBeGreaterThan(1000);
  });
});
