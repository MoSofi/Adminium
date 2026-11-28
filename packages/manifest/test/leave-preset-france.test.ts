// SPDX-License-Identifier: AGPL-3.0-only
/**
 * France's preset: the worked cases. Product research, not legal advice.
 *
 * The figures, from the Code du travail (read on legifrance.gouv.fr and
 * code.travail.gouv.fr, 2026-11-28):
 *  - L3141-3: 2.5 working days a month worked for the same employer, counted
 *    Monday to Saturday (jours ouvrables), at most 30 a year. On a five-day
 *    week (jours ouvrés) that is 25, the unit of every preset's figure.
 *  - R3141-4: without an agreement, the reference year starts on 1 June
 *    (1 April where the firm must join a leave fund, as in building). L3141-10
 *    and L3141-11 let an agreement set another date.
 *  - L3141-7: a figure that is not a whole number of days is rounded up to the
 *    next whole day.
 *  - L3141-12: days can be taken from the day someone is hired, within the
 *    taking period the firm sets.
 *  - L3141-23: one extra day when 3 to 5 days of the main leave are taken
 *    outside 1 May to 31 October, two when 6 or more are (fractionnement).
 *    Not modelled.
 *  - L3141-5-1: sickness not caused by work earns 2 days a month counted
 *    Monday to Saturday, at most 24 a year. Not modelled: every month
 *    employed earns the full rate.
 *  - L3141-19-1: days a person could not take for sickness carry for 15 months
 *    from the notice they get on return. Not modelled.
 */
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const whole = (started: string, share = 1000, lastDay: string | null = null): core.EntitlementPerson => ({ started, lastDay, terms: [{ from: started, to: null, share }] });
const amounts = (lots: readonly core.LotPlan[]) => lots.map((lot) => lot.amount);
const stateLots = (year: number, lots: readonly core.LotPlan[]): core.StateLot[] =>
  lots.map((lot, index) => ({ id: `${String(year)}:${String(index)}`, kind: 'grant', year, from: lot.usableFrom, date: lot.expiresOn, state: 'open', amount: lot.amount, earn: lot.earn ?? null }));

describe('France: a full timer', () => {
  const lots = core.france.lotsFor(whole('2019-01-01'), 2026);

  it('holds the end of the reference year begun last June and the start of this one', () => {
    // June to December is 7 of 12 months: 25 × 7/12 = 14.583, rounded up once to 14.584.
    expect(lots).toMatchObject([
      { amount: 25000 - 14584, usableFrom: '2026-01-01', expiresOn: '2026-12-31', rule: 'France June 2025 to May 2026: 25 days a year, earned monthly', earn: { every: 'month', from: '2026-01-01', to: '2026-05-31' } },
      { amount: 14584, usableFrom: '2026-06-01', expiresOn: '2027-12-31', rule: 'France June 2026 to May 2027: 25 days a year, earned monthly', earn: { every: 'month', from: '2026-06-01', to: '2026-12-31' } },
    ]);
  });

  it('gives a whole reference year exactly 25, across the two calendar years', () => {
    const june2026 = core.france.lotsFor(whole('2019-01-01'), 2026)[1]!.amount + core.france.lotsFor(whole('2019-01-01'), 2027)[0]!.amount;
    expect(june2026).toBe(25000);
  });

  it('earns month by month: about 2.08 a month on five days (2.5 on six)', () => {
    const june = lots[1]!;
    expect(core.earnedBy(june, '2026-06-29')).toBe(0);
    expect(core.earnedBy(june, '2026-06-30')).toBe(2083);
    expect(core.earnedBy(june, '2026-12-31')).toBe(14584);
  });

  it('spends an autumn day from the older reference year first', () => {
    const state = core.leaveState({ today: '2026-10-15', lots: stateLots(2026, lots), days: [{ id: 'd', day: '2026-10-14', part: 'am', units: 1000, live: true, state: 'approved' }] });
    expect(state.lots.map((lot) => [lot.date, lot.used])).toEqual([
      ['2026-12-31', 1000],
      ['2027-12-31', 0],
    ]);
  });

  it('does not count public holidays in the allowance', () => {
    expect(core.france.holidaysWithin(1000)).toBe(false);
    expect(core.france.holidaysWithin(600)).toBe(false);
  });
});

describe('France: a part timer', () => {
  it('has five weeks of their own days: 25 × 3/5 = 15 a reference year', () => {
    const lots = core.france.lotsFor(whole('2019-01-01', 600), 2026);
    // 15 × 7/12 = 8.75 for June to December.
    expect(amounts(lots)).toEqual([15000 - 8750, 8750]);
  });

  it('rounds a reference year up to a whole day: 25 × 4/5 = 20, 25 × 7/10 = 17.5 to 18', () => {
    const june2025 = (share: number) => core.france.lotsFor(whole('2019-01-01', share), 2025)[1]!.amount + core.france.lotsFor(whole('2019-01-01', share), 2026)[0]!.amount;
    expect(june2025(800)).toBe(20000);
    expect(june2025(700)).toBe(18000);
  });
});

describe('France: a joiner', () => {
  it('joining on 1 September earns 9 of 12 months, 18.75 rounded up to 19', () => {
    const person = whole('2026-09-01');
    const first = core.france.lotsFor(person, 2026);
    // September to December: 25 × 4/12 = 8.334.
    expect(first).toMatchObject([{ amount: 8334, usableFrom: '2026-09-01', expiresOn: '2027-12-31' }]);
    const next = core.france.lotsFor(person, 2027);
    expect(amounts(next)).toEqual([19000 - 8334, 14584]);
  });

  it('joining in mid-month shares the reference year by calendar days', () => {
    const person = whole('2026-09-15');
    // 15 September 2026 to 31 May 2027 is 259 of the reference year's 365 days; to 31 December, 108.
    const head = Math.ceil((25000 * 108) / 365);
    expect(amounts(core.france.lotsFor(person, 2026))).toEqual([head]);
    // 25 × 259/365 = 17.74, rounded up to 18.
    expect(core.france.lotsFor(person, 2027)[0]!.amount).toBe(18000 - head);
  });

  it('has nothing before they join', () => {
    expect(core.france.lotsFor(whole('2027-02-01'), 2026)).toEqual([]);
  });
});

describe('France: a leaver', () => {
  it('leaving on 31 March earns 10 months of the reference year: 20.83, rounded up to 21', () => {
    const person = whole('2019-01-01', 1000, '2027-03-31');
    const lots = core.france.lotsFor(person, 2027);
    expect(lots).toMatchObject([{ amount: 21000 - 14584, usableFrom: '2027-01-01', earn: { from: '2027-01-01', to: '2027-03-31' } }]);
  });

  it('leaving on 31 October gets the whole of a short reference year in one lot: 25 × 5/12 = 10.42 to 11', () => {
    const lots = core.france.lotsFor(whole('2019-01-01', 1000, '2026-10-31'), 2026);
    expect(amounts(lots)).toEqual([25000 - 14584, 11000]);
  });
});

describe('France: a change of terms', () => {
  it('shares a move to part time on 1 January by whole months', () => {
    const person = { started: '2019-01-01', terms: [{ from: '2019-01-01', to: '2026-12-31', share: 1000 }, { from: '2027-01-01', to: null, share: 600 }] };
    // June to December at 25: 14.584; January to May at 15: 6.25; the year 20.834, rounded up to 21.
    expect(core.france.lotsFor(person, 2026)[1]!.amount).toBe(14584);
    expect(core.france.lotsFor(person, 2027)[0]!.amount).toBe(21000 - 14584);
  });
});

describe('France: what is left at 31 December', () => {
  it('carries all of it to 31 May, so a reference year\'s days can be taken for a year after it ends', () => {
    expect(core.france.carry).toEqual({ units: null, until: '05-31' });
    const lots: core.CloseLot[] = [
      { id: 'jun25', kind: 'grant', from: '2025-06-01', date: '2026-12-31', state: 'open', sourceYear: 2025, amount: 14584, left: 3000 },
      { id: 'jan26', kind: 'grant', from: '2026-01-01', date: '2026-12-31', state: 'open', sourceYear: 2026, amount: 10416, left: 2000 },
      { id: 'jun26', kind: 'grant', from: '2026-06-01', date: '2027-12-31', state: 'open', sourceYear: 2026, amount: 14584, left: 14584 },
    ];
    const line = core.closeLine({ year: 2026, today: '2027-01-10', lots, carry: core.france.carry, notice: () => null, minNoticeDays: core.france.minNoticeDays, awayBetween: () => false });
    // Only the reference year that ended on 31 May 2026 closes: both its lots, and nothing of the one still running.
    expect(line).toMatchObject({ stage: 'year-end', left: 5000, carry: 5000, until: '2027-05-31', lapse: 0 });
    expect(line.sources.map((one) => one.id).sort()).toEqual(['jan26', 'jun25']);
  });

  it('sets no hold limit: the 15 months after sickness run from a notice on return', () => {
    expect(core.france.holdLimitMonths).toBeNull();
  });
});

describe('France: the policy\'s own days, never below 25 on five days', () => {
  it('takes a higher figure and shares it the same way', () => {
    expect(amounts(core.franceWith(27).lotsFor(whole('2019-01-01'), 2026))).toEqual([27000 - Math.ceil((27000 * 7) / 12), Math.ceil((27000 * 7) / 12)]);
  });

  it('refuses fewer than 25, saying why; a stored lower figure counts as the floor', () => {
    expect(core.belowStatutoryFloor('france', 25)).toBeNull();
    expect(core.belowStatutoryFloor('france', 24)).toMatch(/^France gives 30 working days a year counted Monday to Saturday .*25 on five days a week/);
    expect(core.belowStatutoryFloor('france', 30)).toBeNull();
    expect(amounts(core.franceWith(20).lotsFor(whole('2019-01-01'), 2026))).toEqual(amounts(core.france.lotsFor(whole('2019-01-01'), 2026)));
  });

  it('marks 25 as a default for HR to confirm until a policy names a figure', () => {
    expect(core.france.defaults).toEqual([{ field: 'days_per_year', value: 25, isDefault: true, legalFigure: false, confirmBy: 'hr' }]);
    expect(core.franceWith(26).defaults).toEqual([]);
  });

  it('states what it does not model', () => {
    const limits = core.france.limits!.join('\n');
    expect(limits).toMatch(/jours ouvrés/);
    expect(limits).toMatch(/fractionnement/);
    expect(limits).toMatch(/sick/);
    expect(limits).toMatch(/15 months/);
  });
});
