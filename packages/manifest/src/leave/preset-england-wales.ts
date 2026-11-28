// SPDX-License-Identifier: AGPL-3.0-only
/**
 * England and Wales: a starting point, to check with your adviser. Not for
 * irregular-hours workers.
 *
 * The policy's days a year (`days_per_year`, bank holidays included) are the
 * allowance: 33 when it names none, never below the 28 of 5.6 weeks
 * (`floors.ts`). Full time is that less the 8 bank holidays, with the public
 * holidays on top (25 days plus them by default). Part time is the whole
 * figure × the share ((25 + 8) × the share), with the public holidays on their
 * days taken from it. A change of terms keeps each term's own rule. Up to 5
 * days carry to 31 March. What it does not model is `ENGLAND_WALES_LIMITS`.
 */
import { daysBetween, daysInYear, yearEnd } from './civil.js';
import { shareOf, termsInYear, type EntitlementPerson, type LeavePreset, type LotPlan } from './entitlement.js';
import { statutoryFloorOf } from './floors.js';

/** The days a year, bank holidays included, when a policy names none. */
export const ENGLAND_WALES_DEFAULT_DAYS = 33;
/** The bank holidays a full timer has on top of the rest. */
const BANK_HOLIDAYS = 8;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const fraction = (share: number): string => `${String(share / gcd(share, 1000))}/${String(1000 / gcd(share, 1000))}`;

function lotsWith(days: number, person: EntitlementPerson, year: number): LotPlan[] {
  const rest = days - BANK_HOLIDAYS;
  return termsInYear(person, year).map((part) => {
    const within = part.share < 1000;
    const base = within ? days * part.share : rest * 1000;
    const amount = shareOf(base, { numerator: daysBetween(part.from, part.to) + 1, denominator: daysInYear(year) });
    return {
      kind: 'grant' as const,
      tier: null,
      usableFrom: part.from,
      expiresOn: yearEnd(year),
      amount,
      rule: within ? `England ${String(year)}: (${String(rest)} + ${String(BANK_HOLIDAYS)}) × ${fraction(part.share)}, public holidays within` : `England ${String(year)}: ${String(rest)} days plus public holidays`,
      ...(within ? { holidaysWithin: true as const } : {}),
    };
  });
}

/** What this preset does not do, for the setup screen and the adviser. */
export const ENGLAND_WALES_LIMITS: readonly string[] = [
  'Not for irregular-hours or part-year workers: their holiday builds up at 12.07% of the hours they work, which this preset does not count.',
  'Gives a joiner their days for the year at once, pro rata. The rule that a worker in their first year builds up a twelfth a month is left to the policy.',
  'Runs the leave year from January to December. A leave year that starts on another day (often 1 April) is not modelled.',
  'Carries up to 5 days to 31 March by itself. Days a person could not take because of sickness or family leave carry only when HR records a reason.',
  'Records sickness but works out no statutory sick pay.',
  'Time off in lieu has no rule in law: any TOIL is the policy\'s own.',
  'Works out no holiday pay: not the 52-week average for pay that varies, nor what is paid for untaken days on leaving. The leaver\'s statement gives the days.',
];

/** The preset with a policy's own days a year; a figure below the floor counts as the floor, and none as the default, marked for HR to confirm. */
export const englandWalesWith = (confirmed?: number | null): LeavePreset => {
  const days = confirmed === undefined || confirmed === null ? ENGLAND_WALES_DEFAULT_DAYS : Math.max(confirmed, statutoryFloorOf('england-wales')!.days);
  return {
    key: 'england-wales',
    defaults: confirmed === undefined || confirmed === null ? [{ field: 'days_per_year', value: ENGLAND_WALES_DEFAULT_DAYS, isDefault: true, legalFigure: false, confirmBy: 'hr' }] : [],
    minNoticeDays: 90,
    graceDays: 14,
    carry: { units: 5000, until: '03-31' },
    holdLimitMonths: null,
    holidaysWithin: (share) => share < 1000,
    lotsFor: (person, year) => lotsWith(days, person, year),
    limits: ENGLAND_WALES_LIMITS,
  };
};

/** On the default figure. */
export const englandWales: LeavePreset = englandWalesWith(null);
