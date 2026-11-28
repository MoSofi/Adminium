// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Denmark's preset: the worked cases. Product research, not legal advice.
 *
 * The figures, from the Holiday Act (Ferieloven, law no. 60 of 30 January
 * 2018, for holiday earned from 1 September 2020) as the Danish employers'
 * and unions' guides explain it (read 2026-11-28):
 *  - 2.08 days of holiday are earned for each month employed, 25 a holiday
 *    year. The holiday year runs 1 September to 31 August.
 *  - Concurrent holiday: days can be taken as they are earned, and a holiday
 *    year's days to the 31 December after it ends (the holiday period,
 *    sixteen months).
 *  - The fifth week (the days above four weeks) moves to the next holiday
 *    period only by a written agreement made by 31 December. Without one, the
 *    first four weeks' holiday pay goes to the Labour Market Holiday Fund and
 *    the fifth week is paid out. Not modelled: no pay is worked out.
 *  - A holiday hindrance (sickness, parental leave) moves up to four weeks to
 *    the next holiday period. Not modelled: HR records it as a reason.
 */
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const whole = (started: string, share = 1000, lastDay: string | null = null): core.EntitlementPerson => ({ started, lastDay, terms: [{ from: started, to: null, share }] });
const amounts = (lots: readonly core.LotPlan[]) => lots.map((lot) => lot.amount);
const stateLots = (year: number, lots: readonly core.LotPlan[]): core.StateLot[] =>
  lots.map((lot, index) => ({ id: `${String(year)}:${String(index)}`, kind: 'grant', year, from: lot.usableFrom, date: lot.expiresOn, state: 'open', amount: lot.amount, earn: lot.earn ?? null }));
/** September to December, 4 of 12 months: 25 × 4/12 = 8.333, rounded up once. */
const AUTUMN = 8334;

describe('Denmark: a full timer', () => {
  const lots = core.denmark.lotsFor(whole('2019-01-01'), 2026);

  it('holds the end of the holiday year begun last September and the start of this one', () => {
    expect(lots).toMatchObject([
      { amount: 25000 - AUTUMN, usableFrom: '2026-01-01', expiresOn: '2026-12-31', rule: 'Denmark September 2025 to August 2026: 25 days a year, earned monthly', earn: { every: 'month', from: '2026-01-01', to: '2026-08-31' } },
      { amount: AUTUMN, usableFrom: '2026-09-01', expiresOn: '2027-12-31', rule: 'Denmark September 2026 to August 2027: 25 days a year, earned monthly', earn: { every: 'month', from: '2026-09-01', to: '2026-12-31' } },
    ]);
  });

  it('gives a whole holiday year exactly 25, never 2.08 × 12 = 24.96', () => {
    expect(core.denmark.lotsFor(whole('2019-01-01'), 2025)[1]!.amount + lots[0]!.amount).toBe(25000);
  });

  it('earns 2.08 at the end of each month, usable from then', () => {
    const autumn = lots[1]!;
    expect(core.earnedBy(autumn, '2026-09-29')).toBe(0);
    expect(core.earnedBy(autumn, '2026-09-30')).toBe(2083);
    expect(core.earnedBy(autumn, '2026-12-31')).toBe(AUTUMN);
    expect(core.earnedBy(lots[0]!, '2026-01-31')).toBe(2083);
  });

  it('lets an October day come from two holiday years, the older first, then the newer once the older is spent', () => {
    const days = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `d${String(index)}`, day: core.addDays('2026-10-01', index), part: 'am' as const, units: 1000, live: true, state: 'approved' as const }));
    const two = core.leaveState({ today: '2026-10-31', lots: stateLots(2026, [{ ...lots[0]!, amount: 1000 }, lots[1]!]), days: days(2) });
    expect(two.lots.map((lot) => lot.used)).toEqual([1000, 1000]);
  });

  it('does not count public holidays in the allowance', () => {
    expect(core.denmark.holidaysWithin(1000)).toBe(false);
  });
});

describe('Denmark: a part timer', () => {
  it('has five weeks of their own days: 25 × 3/5 = 15 a holiday year', () => {
    expect(amounts(core.denmark.lotsFor(whole('2019-01-01', 600), 2026))).toEqual([15000 - 5000, 5000]);
  });
});

describe('Denmark: a joiner', () => {
  it('joining on 1 February earns February to August of the holiday year: 25 × 7/12 = 14.584', () => {
    expect(amounts(core.denmark.lotsFor(whole('2026-02-01'), 2026))).toEqual([14584, AUTUMN]);
    expect(core.denmark.lotsFor(whole('2026-02-01'), 2026)[0]).toMatchObject({ usableFrom: '2026-02-01', earn: { from: '2026-02-01', to: '2026-08-31' } });
  });

  it('joining in mid-month shares the holiday year by calendar days', () => {
    const person = whole('2026-10-15');
    // 15 October 2026 to 31 December is 78 of the holiday year's 365 days; to 31 August 2027, 321.
    const autumn = Math.ceil((25000 * 78) / 365);
    expect(amounts(core.denmark.lotsFor(person, 2026))).toEqual([autumn]);
    expect(core.denmark.lotsFor(person, 2027)[0]!.amount).toBe(Math.ceil((25000 * 321) / 365) - autumn);
  });
});

describe('Denmark: a leaver', () => {
  it('leaving on 31 May earns September to May, 9 months: 18.75', () => {
    const lots = core.denmark.lotsFor(whole('2019-01-01', 1000, '2026-05-31'), 2026);
    expect(lots).toMatchObject([{ amount: 18750 - AUTUMN, earn: { from: '2026-01-01', to: '2026-05-31' } }]);
  });

  it('leaving on 30 November gets the whole of a short holiday year in one lot: 25 × 3/12 = 6.25', () => {
    expect(amounts(core.denmark.lotsFor(whole('2019-01-01', 1000, '2026-11-30'), 2026))).toEqual([25000 - AUTUMN, 6250]);
  });
});

describe('Denmark: what is left at 31 December', () => {
  const closing: core.CloseLot[] = [
    { id: 'sep25', kind: 'grant', from: '2025-09-01', date: '2026-12-31', state: 'open', sourceYear: 2025, amount: AUTUMN, left: 1000 },
    { id: 'jan26', kind: 'grant', from: '2026-01-01', date: '2026-12-31', state: 'open', sourceYear: 2026, amount: 25000 - AUTUMN, left: 2000 },
    { id: 'sep26', kind: 'grant', from: '2026-09-01', date: '2027-12-31', state: 'open', sourceYear: 2026, amount: AUTUMN, left: AUTUMN },
  ];
  const notice: core.GateNotice = { id: 'n1', sentOn: '2026-09-01', atRisk: 3000, carryUnits: 0, carryUntil: null, proved: true };
  const close = (reason: { until: string } | null) => core.closeLine({ year: 2026, today: '2027-01-10', lots: closing, carry: core.denmark.carry, reason, notice: () => notice, minNoticeDays: core.denmark.minNoticeDays, awayBetween: () => false });

  it('carries nothing by itself: after a timely notice, the holiday year that ended in August lapses, and the running one stays', () => {
    expect(core.denmark.carry).toBeNull();
    const line = close(null);
    expect(line).toMatchObject({ stage: 'year-end', left: 3000, carry: 0, lapse: 3000 });
    expect(line.sources.map((one) => one.id).sort()).toEqual(['jan26', 'sep25']);
  });

  it('carries the fifth week by agreement as a reason HR records', () => {
    expect(close({ until: '2027-12-31' })).toMatchObject({ carry: 3000, until: '2027-12-31', lapse: 0 });
  });
});

describe('Denmark: the policy\'s own days, never below 25', () => {
  it('takes a higher figure (a sixth week by agreement) on the same rules', () => {
    expect(amounts(core.denmarkWith(30).lotsFor(whole('2019-01-01'), 2026))).toEqual([20000, 10000]);
  });

  it('refuses fewer than 25, saying why; a stored lower figure counts as the floor', () => {
    expect(core.belowStatutoryFloor('denmark', 25)).toBeNull();
    expect(core.belowStatutoryFloor('denmark', 20)).toMatch(/^Denmark gives 25 days of holiday a year, 2\.08 for each month employed/);
    expect(amounts(core.denmarkWith(20).lotsFor(whole('2019-01-01'), 2026))).toEqual(amounts(core.denmark.lotsFor(whole('2019-01-01'), 2026)));
  });

  it('marks 25 as a default for HR to confirm until a policy names a figure', () => {
    expect(core.denmark.defaults).toEqual([{ field: 'days_per_year', value: 25, isDefault: true, legalFigure: false, confirmBy: 'hr' }]);
    expect(core.denmarkWith(25).defaults).toEqual([]);
  });

  it('states what it does not model', () => {
    const limits = core.denmark.limits!.join('\n');
    expect(limits).toMatch(/fifth week/);
    expect(limits).toMatch(/written agreement by 31 December/);
    expect(limits).toMatch(/holiday hindrance/);
    expect(limits).toMatch(/Holiday Fund/);
  });
});
