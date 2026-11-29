// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Czechia (the Labour Code, zákoník práce): a starting point, to check with
 * your adviser. Not for shifts of unequal length or irregular schedules.
 *
 * The policy's days a year (25 when it names none, never below 20, four weeks
 * on five days: `floors.ts`) × the share, on the calendar year. A whole year
 * employed is the whole figure; a part year is a fifty-second of it for each
 * whole week employed, and nothing under four weeks. A change of terms shares
 * those weeks by calendar days. Everything left carries to the end of the
 * next year. What it does not model is in `CZECHIA_LIMITS`.
 */
import { daysBetween, daysInYear, yearEnd } from './civil.js';
import { termsInYear, type EntitlementPerson, type LeavePreset, type LotPlan } from './entitlement.js';
import { statutoryFloorOf } from './floors.js';
import { ceilDiv } from './units.js';

/** The days a year when a policy names none: five weeks, which most employers give and public employers must. */
export const CZECHIA_DEFAULT_DAYS = 25;
/** The weeks of a full year. */
const YEAR_WEEKS = 52;
/** The fewest weeks a part year must hold for any leave at all. */
const LEAST_WEEKS = 4;

/** What this preset does not do, for the setup screen and the adviser. */
export const CZECHIA_LIMITS: readonly string[] = [
  'Counts in days on a regular week. The Labour Code counts leave in hours, so for shifts of unequal length or an irregular schedule the preset is not right.',
  'Counts every week employed as worked. Weeks the Labour Code does not count (unpaid leave, an unexcused absence, sickness or other absence beyond 20 weeks) still earn leave here, and weeks worked beyond 52 add nothing.',
  'Does not hold public employers to their 5 weeks (25 days) or teachers to their 8: set the figure.',
  'Rounds up to a thousandth of a day, not to the next whole hour.',
  'Carries everything left to the end of the next year. The Labour Code names no day the right ends: check with your adviser before letting carried days lapse.',
];

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const fraction = (share: number): string => `${String(share / gcd(share, 1000))}/${String(1000 / gcd(share, 1000))}`;

function lotsWith(days: number, person: EntitlementPerson, year: number): LotPlan[] {
  const parts = termsInYear(person, year);
  const employed = parts.reduce((sum, part) => sum + daysBetween(part.from, part.to) + 1, 0);
  const weeks = employed === daysInYear(year) ? YEAR_WEEKS : Math.min(YEAR_WEEKS, Math.floor(employed / 7));
  if (weeks < LEAST_WEEKS) return [];
  return parts.map((part) => {
    const span = daysBetween(part.from, part.to) + 1;
    const share = part.share < 1000 ? ` × ${fraction(part.share)}` : '';
    return {
      kind: 'grant' as const,
      tier: null,
      usableFrom: part.from,
      expiresOn: yearEnd(year),
      amount: ceilDiv(days * part.share * weeks * span, YEAR_WEEKS * employed),
      rule: `Czechia ${String(year)}: ${String(days)} days${share}, ${String(weeks)} of 52 weeks`,
    };
  });
}

/** The preset with a policy's own days a year; a figure below the floor counts as the floor, and none as the default, marked for HR to confirm. */
export const czechiaWith = (confirmed?: number | null): LeavePreset => {
  const days = confirmed === undefined || confirmed === null ? CZECHIA_DEFAULT_DAYS : Math.max(confirmed, statutoryFloorOf('czechia')!.days);
  return {
    key: 'czechia',
    defaults: confirmed === undefined || confirmed === null ? [{ field: 'days_per_year', value: CZECHIA_DEFAULT_DAYS, isDefault: true, legalFigure: false, confirmBy: 'hr' }] : [],
    minNoticeDays: 90,
    graceDays: 14,
    carry: { units: null, until: '12-31' },
    holdLimitMonths: null,
    holidaysWithin: () => false,
    lotsFor: (person, year) => lotsWith(days, person, year),
    limits: CZECHIA_LIMITS,
  };
};

/** On the default figure. */
export const czechia: LeavePreset = czechiaWith(null);
