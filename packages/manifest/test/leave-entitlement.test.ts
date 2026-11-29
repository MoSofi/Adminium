// SPDX-License-Identifier: AGPL-3.0-only
/** What a person is granted: the worked cases of the sample's figures and the critique (F7, F8, LV15, LV16). */
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const whole = (started: string, share = 1000, lastDay: string | null = null): core.EntitlementPerson => ({ started, lastDay, terms: [{ from: started, to: null, share }] });
const tiers = (lots: readonly core.LotPlan[]) => lots.map((lot) => lot.amount);

describe('Germany', () => {
  it.each([
    ['joins 1 Jun', whole('2026-06-01'), 20000, 4667, 24667],
    ['joins 1 Sep', whole('2026-09-01'), 7000, 2667, 9667],
    ['joins 1 Aug', whole('2026-08-01'), 8334, 3334, 11668],
    ['leaves 31 Aug, long-serving', whole('2019-03-01', 1000, '2026-08-31'), 20000, 5334, 25334],
    ['leaves 31 Mar', whole('2019-03-01', 1000, '2026-03-31'), 5000, 2000, 7000],
  ])('%s', (_name, person, statutory, extra, total) => {
    const lots = core.germany.lotsFor(person, 2026);
    expect(tiers(lots)).toEqual([statutory, extra]);
    expect(core.totalOf(lots)).toBe(total);
    expect(lots.map((lot) => lot.tier)).toEqual(['statutory', 'extra']);
  });

  it('gives a part-timer the share: 28 × 3/5 = 16.8', () => {
    expect(tiers(core.germany.lotsFor(whole('2019-01-01', 600), 2026))).toEqual([12000, 4800]);
  });

  it('shares a change on the 1st by whole months: 14 + 8.4, never 28, never 16.8', () => {
    const person = { started: '2019-01-01', terms: [{ from: '2019-01-01', to: '2026-06-30', share: 1000 }, { from: '2026-07-01', to: null, share: 600 }] };
    expect(core.totalOf(core.germany.lotsFor(person, 2026))).toBe(22400);
  });

  it('shares a change in mid-month by calendar days, and loses no month', () => {
    const person = { started: '2019-01-01', terms: [{ from: '2019-01-01', to: '2026-07-14', share: 1000 }, { from: '2026-07-15', to: null, share: 600 }] };
    const lots = core.germany.lotsFor(person, 2026);
    expect(tiers(lots)).toEqual([10685, 4274, 5590, 2236]);
    expect(core.totalOf(lots)).toBe(22785);
  });

  it('holds a lot for 15 months after its year', () => {
    expect(core.germany.holdLimitMonths).toBe(15);
    expect(core.holdLimitDay(2026, 15)).toBe('2028-03-31');
  });
});

describe('England and Wales', () => {
  it('is 25 days with holidays on top at full time', () => {
    const [lot] = core.englandWales.lotsFor(whole('2019-01-01'), 2026);
    expect(lot).toMatchObject({ amount: 25000, rule: 'England 2026: 25 days plus public holidays' });
    expect(lot!.holidaysWithin).toBeUndefined();
  });

  it('is (25 + 8) × 3/5 = 19.8 part time, holidays within', () => {
    const [lot] = core.englandWales.lotsFor(whole('2019-01-01', 600), 2026);
    expect(lot).toMatchObject({ amount: 19800, holidaysWithin: true, rule: 'England 2026: (25 + 8) × 3/5, public holidays within' });
    expect(lot!.amount).toBeGreaterThanOrEqual(16800);
  });

  it('prorates a joiner by calendar days, rounded up once', () => {
    expect(core.englandWales.lotsFor(whole('2026-07-01'), 2026)[0]!.amount).toBe(Math.ceil((25000 * 184) / 365));
  });

  it('keeps each term\'s own rule across a move from full time to part time', () => {
    const person = { started: '2019-01-01', terms: [{ from: '2019-01-01', to: '2026-06-30', share: 1000 }, { from: '2026-07-01', to: null, share: 600 }] };
    const lots = core.englandWales.lotsFor(person, 2026);
    expect(lots.map((lot) => lot.holidaysWithin === true)).toEqual([false, true]);
    expect(lots.map((lot) => lot.amount)).toEqual([Math.ceil((25000 * 181) / 365), Math.ceil((19800 * 184) / 365)]);
  });

  it('carries up to 5 days to 31 March', () => {
    expect(core.englandWales.carry).toEqual({ units: 5000, until: '03-31' });
  });
});

describe('the US, earned as you go', () => {
  const lot = core.unitedStates(25).lotsFor(whole('2019-01-01'), 2026)[0]!;

  it('is one lot that never expires', () => {
    expect(lot).toMatchObject({ amount: 25000, expiresOn: null });
  });

  it('earns by whole months, rounded once, and the last period is the whole lot', () => {
    expect(core.earnedBy(lot, '2026-01-30')).toBe(0);
    expect(core.earnedBy(lot, '2026-01-31')).toBe(2083);
    expect(core.earnedBy(lot, '2026-06-30')).toBe(12500);
    expect(core.earnedBy(lot, '2026-11-30')).toBe(22916);
    expect(core.earnedBy(lot, '2026-12-31')).toBe(25000);
  });

  it('never loses a day to monthly rounding (2.08 × 12 = 24.96)', () => {
    const steps = ['01-31', '02-28', '03-31', '04-30', '05-31', '06-30', '07-31', '08-31', '09-30', '10-31', '11-30', '12-31'].map((day) => core.earnedBy(lot, `2026-${day}`));
    expect(steps.at(-1)).toBe(25000);
    for (let i = 1; i < steps.length; i += 1) expect(steps[i]!).toBeGreaterThan(steps[i - 1]!);
  });

  it('earns a joiner\'s part-year to its own last day', () => {
    const joined = core.unitedStates(12).lotsFor(whole('2026-07-15'), 2026)[0]!;
    expect(joined.amount).toBe(Math.ceil((12000 * 170) / 365));
    expect(core.earnedBy(joined, '2026-07-14')).toBe(0);
    expect(core.earnedBy(joined, '2026-12-31')).toBe(joined.amount);
  });

  it('marks its 15 days as a default for HR to confirm, not a legal figure, until HR sets a number', () => {
    expect(core.unitedStates().defaults).toEqual([{ field: 'days_per_year', value: 15, isDefault: true, legalFigure: false, confirmBy: 'hr' }]);
    expect(core.unitedStates(null).defaults).toHaveLength(1);
    expect(core.unitedStates(20).defaults).toEqual([]);
    expect(core.unitedStates().lotsFor(whole('2019-01-01'), 2026)[0]!.amount).toBe(15000);
    // Every country's figure is HR's to confirm until a policy names one.
    expect(core.englandWales.defaults).toEqual([{ field: 'days_per_year', value: 33, isDefault: true, legalFigure: false, confirmBy: 'hr' }]);
    expect(core.germany.defaults).toEqual([{ field: 'days_per_year', value: 28, isDefault: true, legalFigure: false, confirmBy: 'hr' }]);
    expect(core.englandWalesWith(30).defaults).toEqual([]);
    expect(core.germanyWith(30).defaults).toEqual([]);
  });

  it('treats a lot with no rule as earned in full', () => {
    expect(core.earnedBy({ amount: 5000 }, '2020-01-01')).toBe(5000);
  });
});

describe("a policy's own days a year, never below the statutory floor", () => {
  it('England and Wales: the figure counts the bank holidays, and full timers have the 8 on top of the rest', () => {
    // 28, the floor (5.6 weeks of five days): 20 days plus the bank holidays.
    expect(core.englandWalesWith(28).lotsFor(whole('2019-01-01'), 2026)).toMatchObject([{ amount: 20000, rule: 'England 2026: 20 days plus public holidays' }]);
    // A part-timer on three days of five: 28 × 3/5 = 16.8, the 5.6 weeks of three days, bank holidays within.
    expect(core.englandWalesWith(28).lotsFor(whole('2019-01-01', 600), 2026)).toMatchObject([{ amount: 16800, holidaysWithin: true, rule: 'England 2026: (20 + 8) × 3/5, public holidays within' }]);
    // 30 a year: 22 plus bank holidays; four days of five, 24.
    expect(core.englandWalesWith(30).lotsFor(whole('2019-01-01'), 2026)[0]!.amount).toBe(22000);
    expect(core.englandWalesWith(30).lotsFor(whole('2019-01-01', 800), 2026)[0]!.amount).toBe(24000);
    // A joiner on 1 July, by calendar days, rounded up once.
    expect(core.englandWalesWith(30).lotsFor(whole('2026-07-01'), 2026)[0]!.amount).toBe(Math.ceil((22000 * 184) / 365));
    // No figure: today's 25 plus bank holidays, and (25 + 8) × 3/5.
    expect(core.englandWalesWith(null).lotsFor(whole('2019-01-01'), 2026)[0]).toMatchObject({ amount: 25000, rule: 'England 2026: 25 days plus public holidays' });
    expect(core.englandWalesWith(33).lotsFor(whole('2019-01-01', 600), 2026)[0]).toMatchObject({ amount: 19800, rule: 'England 2026: (25 + 8) × 3/5, public holidays within' });
  });

  it('England and Wales: refuses fewer than 28, saying why; a stored lower figure counts as the floor', () => {
    expect(core.belowStatutoryFloor('england-wales', 28)).toBeNull();
    expect(core.belowStatutoryFloor('england-wales', 25)).toMatch(/^England and Wales give at least 5\.6 weeks a year: 28 days on five days a week, bank holidays included\. .*33/);
    expect(core.englandWalesWith(25).lotsFor(whole('2019-01-01'), 2026)[0]!.amount).toBe(20000);
    expect(core.englandWalesWith(25).lotsFor(whole('2019-01-01', 600), 2026)[0]!.amount).toBe(16800);
  });

  it('Germany: 20 statutory and the rest extra, two lots; at the floor, one', () => {
    expect(tiers(core.germanyWith(30).lotsFor(whole('2019-01-01'), 2026))).toEqual([20000, 10000]);
    expect(tiers(core.germanyWith(30).lotsFor(whole('2019-01-01', 600), 2026))).toEqual([12000, 6000]);
    // A joiner on 1 June: the statutory 20 whole (BUrlG section 5), the extra 7 of 12 months, rounded up.
    expect(tiers(core.germanyWith(30).lotsFor(whole('2026-06-01'), 2026))).toEqual([20000, Math.ceil((10000 * 7) / 12)]);
    // 20 a year, the floor: the statutory lot alone.
    const floor = core.germanyWith(20).lotsFor(whole('2019-01-01'), 2026);
    expect(floor.map((lot) => [lot.tier, lot.amount])).toEqual([['statutory', 20000]]);
    // A change of terms inside the year keeps the extra days' share too.
    const person = { started: '2019-01-01', terms: [{ from: '2019-01-01', to: '2026-06-30', share: 1000 }, { from: '2026-07-01', to: null, share: 600 }] };
    expect(core.totalOf(core.germanyWith(30).lotsFor(person, 2026))).toBe(15000 + 9000);
    // No figure: today's 20 and 8.
    expect(tiers(core.germanyWith(null).lotsFor(whole('2019-01-01'), 2026))).toEqual([20000, 8000]);
  });

  it('Germany: refuses fewer than 20 on five days (24 on six), saying why; a stored lower figure counts as the floor', () => {
    expect(core.belowStatutoryFloor('germany', 20)).toBeNull();
    expect(core.belowStatutoryFloor('germany', 18)).toMatch(/24 working days a year on a six-day week \(BUrlG\), which is 20 on five/);
    expect(tiers(core.germanyWith(18).lotsFor(whole('2019-01-01'), 2026))).toEqual([20000]);
  });

  it('the US has no floor; a blank or unknown preset has none either', () => {
    expect(core.statutoryFloorOf('us')).toBeNull();
    expect(core.belowStatutoryFloor('us', 1)).toBeNull();
    expect(core.belowStatutoryFloor(null, 1)).toBeNull();
    expect(core.belowStatutoryFloor('germany', null)).toBeNull();
  });
});
