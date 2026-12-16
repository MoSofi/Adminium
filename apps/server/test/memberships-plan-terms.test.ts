// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A PLAN'S TERMS ASK OF THE ENGINE BEYOND BILLING: a yearly renewal is
 * told a month ahead at least, whatever lead the admin chose; and a minimum
 * term that binds a member for longer than two years is warned of, read from
 * the plan rows as they stand (an inactive plan sells nothing, so is not).
 */
import { describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import type { MembershipEntry } from '@adminium/manifest';
import { isYearly, longTermPlans, minimumTermMonths, periodOf, renewalNoticeDays, YEARLY_NOTICE_DAYS } from '../src/memberships/plans.js';

const mapping = entry() as unknown as MembershipEntry;
const plan = (id: string, name: string, period: string, count: number, minimum: number | null, active = true) => ({ key: id, row: { id, name, price: '10.00', period, period_count: count, active, minimum_periods: minimum } });

describe('a renewal told ahead', () => {
  it('a month at least before a yearly plan renews, the admin’s lead otherwise', () => {
    expect(YEARLY_NOTICE_DAYS).toBe(30);
    expect(renewalNoticeDays(7, { interval: 'year', intervalCount: 1 })).toBe(30);
    expect(renewalNoticeDays(7, { interval: 'month', intervalCount: 12 })).toBe(30);
    expect(renewalNoticeDays(45, { interval: 'year', intervalCount: 1 })).toBe(45);
    expect(renewalNoticeDays(7, { interval: 'month', intervalCount: 1 })).toBe(7);
    expect(renewalNoticeDays(7, null)).toBe(7);
    expect(isYearly({ interval: 'month', intervalCount: 6 })).toBe(false);
  });
  it('reads a plan row’s period as the engine bills it', () => {
    expect(periodOf(mapping, plan('1', 'Year', 'Year', 1, null).row)).toEqual({ interval: 'year', intervalCount: 1 });
    expect(periodOf(mapping, plan('2', 'Odd', 'fortnight', 1, null).row)).toBeNull();
  });
});

describe('a minimum term longer than two years', () => {
  it('is counted in months', () => {
    expect(minimumTermMonths({ interval: 'month', intervalCount: 1, minimumPeriods: 24 })).toBe(24);
    expect(minimumTermMonths({ interval: 'year', intervalCount: 1, minimumPeriods: 3 })).toBe(36);
    expect(minimumTermMonths({ interval: 'week', intervalCount: 1, minimumPeriods: 105 })!).toBeGreaterThan(24);
    expect(minimumTermMonths({ interval: 'month', intervalCount: 1, minimumPeriods: null })).toBeNull();
  });
  it('is warned of for an active plan only, at more than 24 months', () => {
    const rows = [plan('1', 'Two years', 'month', 1, 24), plan('2', 'Three years', 'year', 1, 3), plan('3', 'Old', 'month', 1, 36, false), plan('4', 'Open', 'month', 1, null), plan('5', 'Quarterly', 'month', 3, 9)];
    expect(longTermPlans(mapping, rows)).toEqual([
      { key: '2', name: 'Three years', months: 36 },
      { key: '5', name: 'Quarterly', months: 27 },
    ]);
  });
});
