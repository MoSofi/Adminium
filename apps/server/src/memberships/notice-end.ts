// SPDX-License-Identifier: MIT
/**
 * WHEN A MEMBER WHO GIVES NOTICE IS LET GO, AND WHAT THEY GET BACK. One place:
 * the member's own button, the cancel page, a letter staff record, the run
 * that ends it on the day and the money given back all read it here, so the
 * day and the sum a member is told are the day and the sum they get.
 *
 * A plan may say how many months' notice a member gives (`plans.noticeMonths`).
 * Once the first term is over (`minimumPeriods`, else one period), a cancel
 * ends the membership that long after it arrived, or with what is paid if that
 * is sooner. A plan that says nothing, or nothing that reads, ends with what is
 * paid, as every membership did before.
 *
 * Dates, not moments: a month after 31 January is the last day of February, on
 * the app's own clock, and the member has that day whole. The days given back
 * are counted from it to the period's last, so the hour somebody pressed the
 * button never changes the sum.
 *
 * What a membership's own `noticeEnd` says of it now is read in `states.ts`.
 */
import { addInterval } from '@adminium/add-on-contracts';
import type { Membership, MembershipPeriod } from '@adminium/meta';

import { localDate } from '../payments/record.js';
import { amountPlus, type MembershipPlan } from './plans.js';
import { cancelTakesAt, endOfDay, minimumTermEndsOn } from './terms.js';

const DAY_MS = 86_400_000;

type Told = Pick<Membership, 'paidThrough' | 'createdAt'> & Partial<Pick<Membership, 'startsAt' | 'termMovedBy' | 'pauseUntil'>>;
type Terms = Pick<MembershipPlan, 'minimumPeriods' | 'interval' | 'intervalCount'> & Partial<Pick<MembershipPlan, 'noticeMonths'>>;

export interface CancelEnds {
  /** The end of what is paid, or of the first term when that is later: what the payment service is told. */
  paid: number | null;
  /** The end before that, by the plan's notice; null when what is paid ends first, or the plan has none. */
  noticeEnd: number | null;
  /** When it ends: the sooner of the two. */
  endsAt: number | null;
}

/**
 * When a cancel that arrived at `receivedAt` ends the membership. `wished`: the
 * day the member asked for, when they named one (its last moment). `ran`: the
 * end of the paid period that ran when it arrived, where that is not the one
 * running now (a letter recorded after a renewal).
 */
export function cancelEnds(membership: Told, plan: Terms | null, input: { receivedAt: number; zone: string; wished?: number | null; ran?: number | null }): CancelEnds {
  const told = input.ran == null ? membership : { ...membership, paidThrough: input.ran };
  const paid = cancelTakesAt(told, plan);
  const none: CancelEnds = { paid, noticeEnd: null, endsAt: paid };
  // Nothing paid (a trial, one that has not begun): nothing to end early, and nothing to give back.
  if (plan === null || plan.noticeMonths == null || paid === null || told.paidThrough === null) return none;
  const arrived = Date.parse(`${localDate(input.receivedAt, input.zone)}T00:00:00Z`);
  const day = new Date(addInterval(arrived, 'month', plan.noticeMonths)).toISOString().slice(0, 10);
  const notice = endOfDay(day, input.zone);
  const first = minimumTermEndsOn(told, { ...plan, minimumPeriods: plan.minimumPeriods ?? 1 });
  if (notice === null || first === null) return none;
  const wished = input.wished ?? null;
  const end = Math.max(notice, first, wished ?? 0);
  // A day asked for past what is paid: it renews to reach it, and ends then. Else the sooner of the notice and what is paid.
  const early = end < paid || (wished !== null && wished > paid) ? end : paid;
  // Paid for further than that already (a renewal charged since a letter came, a pay link paid ahead): it ends before what is paid all the same.
  const through = Math.max(paid, membership.paidThrough ?? 0);
  if (through === paid && localDate(early, input.zone) === localDate(paid, input.zone)) return none;
  return { paid, noticeEnd: early, endsAt: early };
}

/** A date's number, counted in whole days. */
const dayNumber = (at: number, zone: string): number => Date.parse(`${localDate(at, zone)}T00:00:00Z`) / DAY_MS;

/** What of a paid period lies past the end of a notice, by the day and rounded down: all of one that had not begun. */
export function pastNotice(period: Pick<MembershipPeriod, 'kind' | 'amount' | 'startsAt' | 'endsAt'>, end: number, zone: string): string {
  const [units = '0', fraction = ''] = period.amount.split('.');
  const minor = BigInt(units + fraction);
  const last = dayNumber(period.endsAt, zone);
  const span = Math.max(1, last - dayNumber(period.startsAt, zone));
  const left = period.kind === 'period' || period.kind === 'difference' ? Math.min(span, Math.max(0, last - dayNumber(end, zone))) : 0;
  const text = ((minor * BigInt(left)) / BigInt(span)).toString().padStart(fraction.length + 1, '0');
  return fraction.length === 0 ? text : `${text.slice(0, -fraction.length)}.${text.slice(-fraction.length)}`;
}

/** What a notice ending then gives back of all that is paid; null for nothing. A charge in dispute is the bank's to decide. */
export function givesBack(periods: readonly Pick<MembershipPeriod, 'kind' | 'state' | 'amount' | 'startsAt' | 'endsAt'>[], end: number | null, zone: string): string | null {
  if (end === null) return null;
  let sum = '0';
  for (const period of periods) if (period.state === 'paid') sum = amountPlus(sum, pastNotice(period, end, zone));
  return /^0+(\.0+)?$/.test(sum) ? null : sum;
}
