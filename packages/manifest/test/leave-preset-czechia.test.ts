// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Czechia's preset: the worked cases. Product research, not legal advice.
 *
 * The figures, from the Labour Code (zákoník práce, law no. 262/2006, as in
 * force on 1 November 2026, read on zakonyprolidi.cz on 2026-11-28):
 *  - Section 212: leave is at least 4 weeks a calendar year; 5 weeks for the
 *    employers of section 109(3) (the state and other public employers); a
 *    change of weekly hours in the year shares the leave between the periods.
 *  - Section 213: a whole 52 weeks worked is the whole leave; with at least 4
 *    weeks worked but not the whole year, a fifty-second of it for each week
 *    worked. More than 52 weeks adds a fifty-second a week (not modelled).
 *  - Section 216: leave is counted in hours and rounded up to a whole hour
 *    (here, to a thousandth of a day). Sickness and some other absences count
 *    as work for up to 20 weeks a year (not modelled: every week employed
 *    counts).
 *  - Section 218: leave not taken in its year, and on the employee's written
 *    request the part above 4 weeks, goes to the next calendar year, to be
 *    taken by its end; if the employer has not set the dates by 30 June, the
 *    employee may, with 14 days' notice. No day is named on which the right
 *    ends.
 */
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const whole = (started: string, share = 1000, lastDay: string | null = null): core.EntitlementPerson => ({ started, lastDay, terms: [{ from: started, to: null, share }] });
const amounts = (lots: readonly core.LotPlan[]) => lots.map((lot) => lot.amount);

describe('Czechia: a full timer', () => {
  it('is the whole figure for a whole year, usable from 1 January', () => {
    expect(core.czechia.lotsFor(whole('2019-01-01'), 2026)).toMatchObject([{ amount: 25000, usableFrom: '2026-01-01', expiresOn: '2026-12-31', rule: 'Czechia 2026: 25 days, 52 of 52 weeks' }]);
    expect(core.czechia.lotsFor(whole('2019-01-01'), 2026)[0]!.earn).toBeUndefined();
  });

  it('does not count public holidays in the leave', () => {
    expect(core.czechia.holidaysWithin(1000)).toBe(false);
  });
});

describe('Czechia: a part timer', () => {
  it('has the share of the figure: 25 × 3/5 = 15', () => {
    expect(core.czechia.lotsFor(whole('2019-01-01', 600), 2026)).toMatchObject([{ amount: 15000, rule: 'Czechia 2026: 25 days × 3/5, 52 of 52 weeks' }]);
  });

  it('shares a move to part time on 1 July by calendar days, across the whole 52 weeks', () => {
    const person = { started: '2019-01-01', terms: [{ from: '2019-01-01', to: '2026-06-30', share: 1000 }, { from: '2026-07-01', to: null, share: 600 }] };
    // 181 days at 25 and 184 at 15, of 365.
    expect(amounts(core.czechia.lotsFor(person, 2026))).toEqual([Math.ceil((25000 * 181) / 365), Math.ceil((15000 * 184) / 365)]);
  });
});

describe('Czechia: a joiner', () => {
  it('joining on 1 July has 26 whole weeks: 25 × 26/52 = 12.5', () => {
    expect(core.czechia.lotsFor(whole('2026-07-01'), 2026)).toMatchObject([{ amount: 12500, usableFrom: '2026-07-01', rule: 'Czechia 2026: 25 days, 26 of 52 weeks' }]);
  });

  it('joining on 1 December has 4 weeks, the least that earns: 25 × 4/52 = 1.923, rounded up', () => {
    expect(amounts(core.czechia.lotsFor(whole('2026-12-01'), 2026))).toEqual([Math.ceil((25000 * 4) / 52)]);
  });

  it('joining on 5 December has 3 weeks: no leave for the year', () => {
    expect(core.czechia.lotsFor(whole('2026-12-05'), 2026)).toEqual([]);
  });
});

describe('Czechia: a leaver', () => {
  it('leaving on 31 March has 12 whole weeks (90 days): 25 × 12/52 = 5.77, rounded up', () => {
    expect(amounts(core.czechia.lotsFor(whole('2019-01-01', 1000, '2026-03-31'), 2026))).toEqual([Math.ceil((25000 * 12) / 52)]);
  });

  it('leaving on 30 December is 52 weeks (364 days), the whole figure', () => {
    expect(amounts(core.czechia.lotsFor(whole('2019-01-01', 1000, '2026-12-30'), 2026))).toEqual([25000]);
  });
});

describe('Czechia: what is left at 31 December', () => {
  it('carries all of it to the end of the next year', () => {
    expect(core.czechia.carry).toEqual({ units: null, until: '12-31' });
    const lots: core.CloseLot[] = [{ id: 'y26', kind: 'grant', from: '2026-01-01', date: '2026-12-31', state: 'open', sourceYear: 2026, amount: 25000, left: 7000 }];
    const line = core.closeLine({ year: 2026, today: '2027-01-10', lots, carry: core.czechia.carry, notice: () => null, minNoticeDays: core.czechia.minNoticeDays, awayBetween: () => false });
    expect(line).toMatchObject({ stage: 'year-end', left: 7000, carry: 7000, until: '2027-12-31', lapse: 0 });
  });

  it('sets no hold limit', () => {
    expect(core.czechia.holdLimitMonths).toBeNull();
  });
});

describe('Czechia: the policy\'s own days, never below 20 (4 weeks on five days)', () => {
  it('takes 20, the private floor, and 25, the public employers\' five weeks', () => {
    expect(amounts(core.czechiaWith(20).lotsFor(whole('2019-01-01'), 2026))).toEqual([20000]);
    expect(amounts(core.czechiaWith(25).lotsFor(whole('2019-01-01'), 2026))).toEqual([25000]);
    expect(amounts(core.czechiaWith(20).lotsFor(whole('2026-07-01'), 2026))).toEqual([10000]);
  });

  it('refuses fewer than 20, saying why; a stored lower figure counts as the floor', () => {
    expect(core.belowStatutoryFloor('czechia', 20)).toBeNull();
    expect(core.belowStatutoryFloor('czechia', 19)).toMatch(/^Czechia gives at least 4 weeks of leave a year \(the Labour Code\), which is 20 days on five days a week\. Public employers give 5 weeks, 25 days\./);
    expect(amounts(core.czechiaWith(15).lotsFor(whole('2019-01-01'), 2026))).toEqual([20000]);
  });

  it('marks 25 as a default for HR to confirm until a policy names a figure', () => {
    expect(core.czechia.defaults).toEqual([{ field: 'days_per_year', value: 25, isDefault: true, legalFigure: false, confirmBy: 'hr' }]);
    expect(core.czechiaWith(20).defaults).toEqual([]);
  });

  it('states what it does not model', () => {
    const limits = core.czechia.limits!.join('\n');
    expect(limits).toMatch(/in hours/);
    expect(limits).toMatch(/irregular schedule/);
    expect(limits).toMatch(/20 weeks/);
    expect(limits).toMatch(/public employers/);
  });
});

describe('France, Denmark and Czechia each have a floor and state their limits', () => {
  it.each([
    ['france', core.france],
    ['denmark', core.denmark],
    ['czechia', core.czechia],
  ])('%s', (key, preset) => {
    expect(preset.key).toBe(key);
    expect(core.statutoryFloorOf(key)).not.toBeNull();
    expect(preset.limits!.length).toBeGreaterThan(0);
  });
});
