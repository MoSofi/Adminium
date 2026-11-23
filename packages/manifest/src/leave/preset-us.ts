// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The United States: a starting point, to check with your adviser. No federal
 * minimum exists, so the days a year are the policy's own: 15 is a default
 * for HR to confirm, and is marked as one until they do. Earned month by month
 * on one lot, rounded once. No accrual caps and no forfeiture: a lot never
 * expires.
 */
import { daysBetween, daysInYear, type CivilDay } from './civil.js';
import { shareOf, termsInYear, type EntitlementPerson, type LeavePreset, type LotPlan } from './entitlement.js';

/** The starting figure when a policy names none. */
export const US_DEFAULT_DAYS = 15;

function lotsWith(daysPerYear: number, person: EntitlementPerson, year: number): LotPlan[] {
  return termsInYear(person, year).map((part: { from: CivilDay; to: CivilDay; share: number }) => ({
    kind: 'grant' as const,
    tier: null,
    usableFrom: part.from,
    expiresOn: null,
    amount: shareOf(daysPerYear * part.share, { numerator: daysBetween(part.from, part.to) + 1, denominator: daysInYear(year) }),
    rule: `US ${String(year)}: ${String(daysPerYear)} days a year, earned monthly`,
    earn: { every: 'month' as const, from: part.from, to: part.to },
  }));
}

/** The preset with a policy's own number of days. With none, it runs on the default and says so. */
export const unitedStates = (confirmed?: number | null): LeavePreset => {
  const daysPerYear = confirmed ?? US_DEFAULT_DAYS;
  return {
    key: 'us',
    defaults: confirmed === undefined || confirmed === null ? [{ field: 'days_per_year', value: US_DEFAULT_DAYS, isDefault: true, legalFigure: false, confirmBy: 'hr' }] : [],
    minNoticeDays: 0,
    graceDays: 0,
    carry: { units: null, until: '12-31' },
    holdLimitMonths: null,
    holidaysWithin: () => false,
    lotsFor: (person, year) => lotsWith(daysPerYear, person, year),
  };
};
