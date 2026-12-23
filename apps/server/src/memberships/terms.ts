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
import { connectionTenantConfig, type Membership, type MetaDb } from '@adminium/meta';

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

type TermOf = Pick<Membership, 'createdAt'> & Partial<Pick<Membership, 'startsAt' | 'termMovedBy' | 'paidThrough' | 'pauseUntil'>>;

/** The end of the minimum term, the days its pauses added to it included; null for a plan with none. */
export function minimumTermEnd(membership: TermOf, plan: Pick<MembershipPlan, 'minimumPeriods' | 'interval' | 'intervalCount'> | null): number | null {
  if (plan?.minimumPeriods == null) return null;
  return addInterval(termStart(membership), plan.interval, plan.intervalCount * plan.minimumPeriods) + (membership.termMovedBy ?? 0);
}

/** Months are not all as long: a moved term's end this near a period's end is that period's end. */
const SAME_END_MS = 4 * DAY_MS;

/**
 * The day the minimum term is over as the member is billed: once a pause has
 * moved it, the end of the period it falls in, so nobody pays for a period
 * they are let go in the middle of. The same as {@link minimumTermEnd} for a
 * term no pause moved.
 */
export function minimumTermEndsOn(membership: TermOf, plan: Pick<MembershipPlan, 'minimumPeriods' | 'interval' | 'intervalCount'> | null): number | null {
  const end = minimumTermEnd(membership, plan);
  if (end === null || (membership.termMovedBy ?? 0) === 0) return end;
  // Periods run from the end of what is paid, or from the day a pause ends.
  let at = Math.max(membership.pauseUntil ?? 0, membership.paidThrough ?? 0);
  // Over already, before what is paid ends: nothing left to line up.
  if (at === 0 || at >= end) return end;
  for (let step = 0; at < end - Math.min(SAME_END_MS, lengthOf(plan!) / 4) && step < 2000; step += 1) at = addInterval(at, plan!.interval, plan!.intervalCount);
  return at;
}

const lengthOf = (plan: Pick<MembershipPlan, 'interval' | 'intervalCount'>): number => addInterval(0, plan.interval, plan.intervalCount);

/** Until when a member may withdraw from the contract itself: the 14 days, and as long as it has not begun. */
export function withdrawUntil(membership: Pick<Membership, 'createdAt'> & Partial<Pick<Membership, 'startsAt'>>): number {
  return Math.max(membership.createdAt + WITHDRAWAL_DAYS * DAY_MS, membership.startsAt ?? 0);
}

/**
 * Whether its end leaves the right to withdraw: running, or ended by its business, by itself or by the member's own
 * cancel. Not one withdrawn from; nor one whose member was turned away, or ended by a notice (a month at least), which
 * gave back what was left.
 */
export const endLeavesWithdrawal = (membership: Pick<Membership, 'status' | 'withdrawal'>): boolean => membership.status !== 'ended' || membership.withdrawal === null;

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

/** The moment a cancel takes effect: the paid period's end (the start, of one not begun), or the minimum term's when later. */
export function cancelTakesAt(membership: Pick<Membership, 'paidThrough' | 'createdAt'> & Partial<Pick<Membership, 'startsAt' | 'termMovedBy' | 'pauseUntil'>>, plan: Pick<MembershipPlan, 'minimumPeriods' | 'interval' | 'intervalCount'> | null): number | null {
  // One that has not begun and binds nobody ends on the day it would have: nothing was charged.
  const through = membership.paidThrough ?? membership.startsAt ?? null;
  const minimumEnd = minimumTermEndsOn(membership, plan);
  if (minimumEnd === null) return through;
  return through === null ? minimumEnd : Math.max(through, minimumEnd);
}

/** The last moment of a day on the app's clock: the end a member asks for when they name a day. */
export function endOfDay(day: string, zone: string): number | null {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const utc = Date.UTC(y, m - 1, d + 1);
  if (Number.isNaN(utc)) return null;
  // The zone's offset at that moment, read back from its own clock: midnight there, less a millisecond.
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(utc));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? '0');
    const seen = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return utc - (seen - utc) - 1;
  } catch {
    return utc - 1;
  }
}

/** The app's own clock: its connection's time zone, UTC when it has none. */
export async function appZone(meta: MetaDb, connectionId: string): Promise<string> {
  return (await connectionTenantConfig(meta, connectionId).catch(() => null))?.timezone ?? 'UTC';
}
