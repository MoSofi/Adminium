// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Germany (BUrlG): a starting point, to check with your adviser.
 *
 * 20 statutory days and the rest of the policy's days a year (`days_per_year`,
 * 28 when it names none, never below 20: `floors.ts`) as extra, at full time,
 * each times the share, kept as two lots (one when there is nothing extra). A joiner or leaver gets the rounding of BUrlG section 5 on the
 * statutory days; a change of terms inside a year is shared by `termFractions`.
 * Nothing carries without a reason, and a held lot goes to HR 15 months after
 * the leave year. What it does not model is `GERMANY_LIMITS`.
 */
import { addDays, addMonths, fullMonths, laterDay, earlierDay, yearEnd, yearStart, type CivilDay } from './civil.js';
import { shareOf, termFractions, termsInYear, type EntitlementPerson, type LeavePreset, type LotPlan } from './entitlement.js';
import { statutoryFloorOf } from './floors.js';
import { ceilDiv, floorDiv } from './units.js';

const STATUTORY = 20;
/** The days a year when a policy names none: 20 statutory and 8 extra. */
export const GERMANY_DEFAULT_DAYS = 28;

/** BUrlG section 5: a part of a day of at least a half rounds up to a whole day; anything less stays as it is, in thousandths. */
function statutoryPartial(base: number, months: number): number {
  const whole = floorDiv(base * months, 12_000);
  const rest = base * months - whole * 12_000;
  return rest * 2 >= 12_000 ? (whole + 1) * 1000 : ceilDiv(base * months, 12);
}

/** Six months on, kept inside the month's first 28 days, as the waiting period is counted. */
function sixMonthsOn(start: CivilDay): CivilDay {
  const clipped = `${start.slice(0, 8)}${String(Math.min(Number(start.slice(8)), 28)).padStart(2, '0')}`;
  return addMonths(clipped, 6);
}

/** One term's year, for a person who joined or left in it or neither. */
export function germanEntitlement(start: CivilDay, end: CivilDay | null, year: number, share = 1000, days = GERMANY_DEFAULT_DAYS): { statutory: number; extra: number; months: number; full: boolean } {
  const first = yearStart(year);
  const last = yearEnd(year);
  const from = laterDay(start, first);
  const to = end === null ? last : earlierDay(end, last);
  const statutory = STATUTORY * share;
  const extra = (days - STATUTORY) * share;
  const months = fullMonths(from, to);
  const joined = start >= first;
  const left = end !== null && end <= last;
  const full = left ? sixMonthsOn(start) <= addDays(end, 1) && end >= `${String(year)}-07-01` : joined ? start <= `${String(year)}-07-01` : true;
  return { statutory: full ? statutory : statutoryPartial(statutory, months), extra: months === 12 ? extra : ceilDiv(extra * months, 12), months, full };
}

function lotsWith(days: number, person: EntitlementPerson, year: number): LotPlan[] {
  const parts = termsInYear(person, year);
  const extraDays = days - STATUTORY;
  const lot = (tier: 'statutory' | 'extra', from: CivilDay, amount: number): LotPlan => ({
    kind: 'grant',
    tier,
    usableFrom: from,
    expiresOn: yearEnd(year),
    amount,
    rule: `de-burlg ${String(year)}: ${tier === 'statutory' ? 'statutory' : 'extra days'}`,
  });
  // A policy at the statutory floor has no extra days: no empty lot for them.
  const lots = (statutory: LotPlan, extra: LotPlan): LotPlan[] => (extraDays > 0 ? [statutory, extra] : [statutory]);
  if (parts.length === 1) {
    const figures = germanEntitlement(person.started, person.lastDay ?? null, year, parts[0]!.share, days);
    return lots(lot('statutory', parts[0]!.from, figures.statutory), lot('extra', parts[0]!.from, figures.extra));
  }
  return termFractions(parts, year).flatMap((part) => lots(lot('statutory', part.from, shareOf(STATUTORY * part.share, part)), lot('extra', part.from, shareOf(extraDays * part.share, part))));
}

/** What this preset does not do, for the setup screen and the adviser. */
export const GERMANY_LIMITS: readonly string[] = [
  'Counts in five-day weeks: 20 statutory days. Somebody who works six days a week is owed 24 by law, which this preset does not work out.',
  'Does not hold back a joiner\'s days for the six-month waiting period (Wartezeit): they can be taken from the first day.',
  'Adds no days that other laws or agreements give: 5 more for a severely disabled person (SGB IX section 208), more for young people (JArbSchG), or a collective agreement\'s (Tarifvertrag). Set them in the policy.',
  'Treats the extra days like the statutory ones: they lapse only after a notice and are held through sickness. A contract may set other terms for them.',
  'Carries nothing by itself. Days carried to 31 March for urgent business or personal reasons (BUrlG section 7) need a reason HR records.',
  'Takes each place\'s public holidays, which differ by state, from the holiday add-on: it keeps no calendar of its own.',
  'Works out no holiday pay (the 13-week average), no holiday bonus (Urlaubsgeld), and no payment for untaken days on leaving (Urlaubsabgeltung). The leaver\'s statement gives the days.',
];

/** The preset with a policy's own days a year; a figure below the floor counts as the floor, and none as the default, marked for HR to confirm. */
export const germanyWith = (confirmed?: number | null): LeavePreset => {
  const days = confirmed === undefined || confirmed === null ? GERMANY_DEFAULT_DAYS : Math.max(confirmed, statutoryFloorOf('germany')!.days);
  return {
    key: 'germany',
    defaults: confirmed === undefined || confirmed === null ? [{ field: 'days_per_year', value: GERMANY_DEFAULT_DAYS, isDefault: true, legalFigure: false, confirmBy: 'hr' }] : [],
    minNoticeDays: 90,
    graceDays: 14,
    carry: null,
    holdLimitMonths: 15,
    holidaysWithin: () => false,
    lotsFor: (person, year) => lotsWith(days, person, year),
    limits: GERMANY_LIMITS,
  };
};

/** On the default figure. */
export const germany: LeavePreset = germanyWith(null);

/** The day a held lot of a leave year reaches its limit. */
export const holdLimitDay = (sourceYear: number, months: number): CivilDay => addMonths(yearEnd(sourceYear), months);
