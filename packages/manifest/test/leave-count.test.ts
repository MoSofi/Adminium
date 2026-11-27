// SPDX-License-Identifier: AGPL-3.0-only
/** Units, calendar days, and how many days a request takes. */
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const week = (...days: core.Weekday[]) => Object.fromEntries(days.map((day) => [day, 480]));
const FIVE: core.WorkPattern = { weeks: [week('mon', 'tue', 'wed', 'thu', 'fri')] };
const facts = (over: Partial<core.CountFacts> = {}): core.CountFacts => ({
  terms: [{ from: '2020-01-01', to: null, pattern: 'five' }],
  patterns: { five: FIVE, mtw: { weeks: [week('mon', 'tue', 'wed')] }, sat: { weeks: [week('sat')] } },
  holidays: { '2026-12-25': { kind: 'holiday', name: 'Christmas Day' }, '2026-12-24': { kind: 'company', name: 'Closed' } },
  confirmedYears: new Set([2026]),
  ...over,
});

describe('units', () => {
  it('rounds each way on purpose, also below zero', () => {
    expect([core.floorDiv(7, 2), core.ceilDiv(7, 2), core.floorDiv(-7, 2), core.ceilDiv(-7, 2), core.ceilDiv(8, 2)]).toEqual([3, 4, -4, -3, 4]);
  });
  it('splits a day so the halves add up', () => {
    expect(core.halves(1000)).toEqual({ am: 500, pm: 500 });
    expect(core.halves(445)).toEqual({ am: 223, pm: 222 });
  });
});

describe('civil days', () => {
  it('knows a real day', () => {
    expect(core.isCivilDay('2028-02-29')).toBe(true);
    for (const bad of ['2026-02-29', '2026-13-01', '26-01-01', '2026-1-1', 20260101, null]) expect(core.isCivilDay(bad), String(bad)).toBe(false);
  });
  it('adds across months, years and a leap day', () => {
    expect(core.addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(core.addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(core.daysBetween('2026-01-01', '2026-12-31')).toBe(364);
    expect(core.daysInYear(2028)).toBe(366);
    expect(core.addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(core.addMonths('2026-11-15', 3)).toBe('2027-02-15');
  });
  it('reads a weekday, and is not moved by the machine\'s zone', () => {
    expect(core.weekdayOf('2026-11-17')).toBe('tue');
    expect(core.weekdayOf('2026-03-29')).toBe('sun');
  });
  it('counts whole months', () => {
    expect(core.fullMonths('2026-01-01', '2026-12-31')).toBe(12);
    expect(core.fullMonths('2026-09-01', '2026-12-31')).toBe(4);
    expect(core.fullMonths('2026-07-15', '2026-12-31')).toBe(5);
  });
  it('says which day it is in a zone', () => {
    const late = Date.UTC(2026, 10, 17, 23, 30);
    expect(core.dayInZone(late, 'Europe/London')).toBe('2026-11-17');
    expect(core.dayInZone(late, 'Europe/Berlin')).toBe('2026-11-18');
    expect(core.dayInZone(late, 'America/New_York')).toBe('2026-11-17');
  });
});

describe('the day count', () => {
  it('counts one half of a day as it stands today, and nothing on a day off', () => {
    expect([core.partUnits(facts(), '2026-11-16', 'am'), core.partUnits(facts(), '2026-11-16', 'pm')]).toEqual([500, 500]);
    expect(core.partUnits(facts(), '2026-11-21', 'am')).toBe(0);
    expect(core.partUnits(facts(), '2026-12-25', 'pm')).toBe(0);
    expect(core.partUnits(facts(), '2026-12-24', 'am')).toBe(0);
    expect(core.partUnits(facts({ terms: [{ from: '2020-01-01', to: null, pattern: 'mtw' }] }), '2026-11-20', 'am')).toBe(0);
    expect([core.partUnits(facts({ basis: 'minutes' }), '2026-11-16', 'am'), core.partUnits(facts({ basis: 'minutes' }), '2026-11-16', 'pm')]).toEqual([240, 240]);
  });

  it('counts a week, and says why the weekend is not in it', () => {
    const out = core.countDays(facts(), '2026-11-16', '2026-11-22');
    expect(out.units).toBe(5000);
    expect(out.skipped.map((one) => one.why)).toEqual(['weekend', 'weekend']);
  });

  it('takes the location\'s days off out, by name', () => {
    const out = core.countDays(facts(), '2026-12-23', '2026-12-28');
    expect(out.days.map((one) => one.day)).toEqual(['2026-12-23', '2026-12-28']);
    expect(out.skipped.filter((one) => one.why === 'company' || one.why === 'holiday').map((one) => one.name)).toEqual(['Closed', 'Christmas Day']);
  });

  it('counts the pattern in force on each day', () => {
    const terms = [{ from: '2020-01-01', to: '2026-06-30', pattern: 'five' }, { from: '2026-07-01', to: null, pattern: 'mtw' }];
    // Mon 29 Jun to Fri 3 Jul: Mon and Tue of the old five, then Wed 1 Jul of the new three; Thu and Fri are not worked.
    const out = core.countDays(facts({ terms }), '2026-06-29', '2026-07-03');
    expect(out.days.map((one) => one.day)).toEqual(['2026-06-29', '2026-06-30', '2026-07-01']);
    expect(out.skipped.map((one) => one.why)).toEqual(['not-working', 'not-working']);
  });

  it('has nothing to book on a day not worked', () => {
    const out = core.countDays(facts({ terms: [{ from: '2020-01-01', to: null, pattern: 'mtw' }] }), '2026-11-20', '2026-11-20');
    expect(out).toMatchObject({ units: 0, days: [], skipped: [{ why: 'not-working' }] });
  });

  it('counts a Saturday for somebody who works it', () => {
    expect(core.countDays(facts({ terms: [{ from: '2020-01-01', to: null, pattern: 'sat' }] }), '2026-11-21', '2026-11-21').units).toBe(1000);
  });

  it('alternates weeks from the pattern\'s own first week', () => {
    const patterns = { fortnight: { weeks: [week('mon'), week('tue')], anchor: '2026-11-02' } };
    const terms = [{ from: '2020-01-01', to: null, pattern: 'fortnight' }];
    expect(core.countDays(facts({ terms, patterns }), '2026-11-02', '2026-11-15').days.map((one) => one.day)).toEqual(['2026-11-02', '2026-11-10']);
    expect(core.countDays(facts({ terms, patterns }), '2026-10-26', '2026-10-27').days.map((one) => one.day)).toEqual(['2026-10-27']);
  });

  it('takes half days on the first and last day', () => {
    const halves = (first: core.PartChoice, last: core.PartChoice, to = '2026-11-18') => core.countDays(facts(), '2026-11-16', to, first, last);
    expect(halves('pm', 'full').units).toBe(2500);
    expect(halves('full', 'am').units).toBe(2500);
    expect(halves('pm', 'am').units).toBe(2000);
    expect(halves('am', 'full', '2026-11-16').days[0]!.parts).toEqual([{ part: 'am', units: 500 }]);
    expect(halves('full', 'pm', '2026-11-16').days[0]!.parts).toEqual([{ part: 'pm', units: 500 }]);
  });

  it('counts minutes on an hours policy, and the halves add up to the day', () => {
    const patterns = { odd: { weeks: [{ mon: 445 }] } };
    const out = core.countDays(facts({ terms: [{ from: '2020-01-01', to: null, pattern: 'odd' }], patterns, basis: 'minutes' }), '2026-11-16', '2026-11-16');
    expect(out.days[0]!.parts).toEqual([{ part: 'am', units: 223 }, { part: 'pm', units: 222 }]);
    expect(out.units).toBe(445);
  });

  it('refuses a year nobody has confirmed, and counts nothing of it', () => {
    expect(core.countDays(facts(), '2026-12-30', '2027-01-04')).toEqual({ units: 0, days: [], skipped: [], unconfirmed: 2027 });
  });

  it('counts no day before the person works here', () => {
    const out = core.countDays(facts({ terms: [{ from: '2026-11-18', to: null, pattern: 'five' }] }), '2026-11-17', '2026-11-18');
    expect(out.units).toBe(1000);
    expect(out.skipped).toEqual([{ day: '2026-11-17', why: 'not-employed' }]);
  });
});
