// SPDX-License-Identifier: MIT
/**
 * WHEN A MEMBERSHIP STARTS, AND HOW LONG ITS MINIMUM TERM RUNS. One place:
 * the cancel, the letter staff record, the UK notices and the renewal checks
 * all read it here.
 *
 * Two moments are never the same thing. `createdAt` is when the contract was
 * made: the 14 days to withdraw are counted from it, and which law reaches
 * it. `startsAt` is when what was bought begins, where that is later: a member
 * who did not ask to start inside the withdrawal period starts on the day
 * after it, and the minimum term and every renewal are counted from there.
 * Neither is a trial's end, which has a column and mails of its own.
 */
import { addInterval } from '@adminium/add-on-contracts';
import type { Membership } from '@adminium/meta';

import { wallTimeToInstant } from '../crud/venue-time.js';
import { localDate } from '../payments/record.js';
import type { MembershipPlan } from './plans.js';

/** The legal withdrawal period, from the day the membership was made. */
export const WITHDRAWAL_DAYS = 14;

const DAY_MS = 86_400_000;

/** When what was bought begins: the start kept, else when it was made. */
export function termStart(membership: Pick<Membership, 'createdAt'> & Partial<Pick<Membership, 'startsAt'>>): number {
  return membership.startsAt ?? membership.createdAt;
}

/** Whether a membership is made and has not begun: nothing charged, nothing it gives. */
export function beforeStart(membership: Partial<Pick<Membership, 'startsAt'>>, now: number): boolean {
  return membership.startsAt != null && membership.startsAt > now;
}

/** The end of the minimum term, or null for a plan with none. */
export function minimumTermEnd(membership: Pick<Membership, 'createdAt'> & Partial<Pick<Membership, 'startsAt'>>, plan: Pick<MembershipPlan, 'minimumPeriods' | 'interval' | 'intervalCount'> | null): number | null {
  if (plan?.minimumPeriods == null) return null;
  return addInterval(termStart(membership), plan.interval, plan.intervalCount * plan.minimumPeriods);
}

/** Until when a member may withdraw from the contract itself: the 14 days, and as long as it has not begun. */
export function withdrawUntil(membership: Pick<Membership, 'createdAt'> & Partial<Pick<Membership, 'startsAt'>>): number {
  return Math.max(membership.createdAt + WITHDRAWAL_DAYS * DAY_MS, membership.startsAt ?? 0);
}

/**
 * The start of a membership made at `at` by someone who did not ask to start
 * at once: the fifteenth day after the day it was made, on the business's
 * calendar. One in the morning there, and never before midnight UTC of the
 * same date: months are counted in UTC, here and at the services, so each
 * renewal then stays on that day of the month in every zone, in summer and in
 * winter.
 */
export function startAfterWithdrawal(at: number, zone: string): number {
  const date = new Date(Date.parse(`${localDate(at, zone)}T00:00:00Z`) + (WITHDRAWAL_DAYS + 1) * DAY_MS).toISOString().slice(0, 10);
  const utc = Date.parse(`${date}T00:00:00Z`);
  return Math.max(utc, wallTimeToInstant(`${date} 01:00`, zone)?.getTime() ?? utc);
}
