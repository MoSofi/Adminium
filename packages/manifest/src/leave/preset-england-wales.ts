// SPDX-License-Identifier: AGPL-3.0-only
/**
 * England and Wales: a starting point, to check with your adviser. Not for
 * irregular-hours workers.
 *
 * Full time is 25 days with public holidays on top. Part time is (25 + 8) ×
 * the share, with the public holidays on their days taken from it. A change of
 * terms keeps each term's own rule. Up to 5 days carry to 31 March.
 */
import { daysBetween, daysInYear, yearEnd } from './civil.js';
import { shareOf, termsInYear, type EntitlementPerson, type LeavePreset, type LotPlan } from './entitlement.js';

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const fraction = (share: number): string => `${String(share / gcd(share, 1000))}/${String(1000 / gcd(share, 1000))}`;

function lotsFor(person: EntitlementPerson, year: number): LotPlan[] {
  return termsInYear(person, year).map((part) => {
    const within = part.share < 1000;
    const base = within ? 33 * part.share : 25_000;
    const amount = shareOf(base, { numerator: daysBetween(part.from, part.to) + 1, denominator: daysInYear(year) });
    return {
      kind: 'grant' as const,
      tier: null,
      usableFrom: part.from,
      expiresOn: yearEnd(year),
      amount,
      rule: within ? `England ${String(year)}: (25 + 8) × ${fraction(part.share)}, public holidays within` : `England ${String(year)}: 25 days plus public holidays`,
      ...(within ? { holidaysWithin: true as const } : {}),
    };
  });
}

export const englandWales: LeavePreset = {
  key: 'england-wales',
  defaults: [],
  minNoticeDays: 90,
  graceDays: 14,
  carry: { units: 5000, until: '03-31' },
  holdLimitMonths: null,
  holidaysWithin: (share) => share < 1000,
  lotsFor,
};
