// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Germany (BUrlG): a starting point, to check with your adviser.
 *
 * 20 statutory days and 8 extra at full time, each times the share, kept as
 * two lots. A joiner or leaver gets the rounding of BUrlG section 5 on the
 * statutory days; a change of terms inside a year is shared by `termFractions`.
 * Nothing carries without a reason, and a held lot goes to HR 15 months after
 * the leave year.
 */
import { addDays, addMonths, fullMonths, laterDay, earlierDay, yearEnd, yearStart, type CivilDay } from './civil.js';
import { shareOf, termFractions, termsInYear, type EntitlementPerson, type LeavePreset, type LotPlan } from './entitlement.js';
import { ceilDiv, floorDiv } from './units.js';

const STATUTORY = 20;
const EXTRA = 8;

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
export function germanEntitlement(start: CivilDay, end: CivilDay | null, year: number, share = 1000): { statutory: number; extra: number; months: number; full: boolean } {
  const first = yearStart(year);
  const last = yearEnd(year);
  const from = laterDay(start, first);
  const to = end === null ? last : earlierDay(end, last);
  const statutory = STATUTORY * share;
  const extra = EXTRA * share;
  const months = fullMonths(from, to);
  const joined = start >= first;
  const left = end !== null && end <= last;
  const full = left ? sixMonthsOn(start) <= addDays(end, 1) && end >= `${String(year)}-07-01` : joined ? start <= `${String(year)}-07-01` : true;
  return { statutory: full ? statutory : statutoryPartial(statutory, months), extra: months === 12 ? extra : ceilDiv(extra * months, 12), months, full };
}

function lotsFor(person: EntitlementPerson, year: number): LotPlan[] {
  const parts = termsInYear(person, year);
  const lot = (tier: 'statutory' | 'extra', from: CivilDay, amount: number): LotPlan => ({
    kind: 'grant',
    tier,
    usableFrom: from,
    expiresOn: yearEnd(year),
    amount,
    rule: `de-burlg ${String(year)}: ${tier === 'statutory' ? 'statutory' : 'extra days'}`,
  });
  if (parts.length === 1) {
    const figures = germanEntitlement(person.started, person.lastDay ?? null, year, parts[0]!.share);
    return [lot('statutory', parts[0]!.from, figures.statutory), lot('extra', parts[0]!.from, figures.extra)];
  }
  return termFractions(parts, year).flatMap((part) => [lot('statutory', part.from, shareOf(STATUTORY * part.share, part)), lot('extra', part.from, shareOf(EXTRA * part.share, part))]);
}

export const germany: LeavePreset = {
  key: 'germany',
  defaults: [],
  minNoticeDays: 90,
  graceDays: 14,
  carry: null,
  holdLimitMonths: 15,
  holidaysWithin: () => false,
  lotsFor,
};

/** The day a held lot of a leave year reaches its limit. */
export const holdLimitDay = (sourceYear: number, months: number): CivilDay => addMonths(yearEnd(sourceYear), months);
