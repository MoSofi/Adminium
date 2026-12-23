// SPDX-License-Identifier: MIT
/**
 * WHOSE A MEMBERSHIP IS, for whatever spends one: a booking, a gated read.
 *
 * Two people may stand on one membership. The MEMBER is who it is for: their
 * classes, their credits, their place. The PAYER is who the contract is with
 * and whose card it is: a child's guardian. Everybody else's membership is
 * one person's, both at once. What a membership gives is the member's; what
 * can be done to it (its card, its plan, its end) is the payer's.
 *
 * Read from the engine's own record, never from a column of the app's.
 */
import { membershipsRepo, type Membership, type MemberTableName, type MetaDb } from '@adminium/meta';

import { isCurrent, noticeIsOver } from './states.js';
import { beforeStart } from './terms.js';

/** The row key of the person it is for. */
export function memberOf(membership: Pick<Membership, 'customerKey'>): string {
  return membership.customerKey;
}

/** The row key of the person who pays: the member, unless somebody else does. */
export function payerOf(membership: Pick<Membership, 'customerKey'> & Partial<Pick<Membership, 'payerKey'>>): string {
  return membership.payerKey ?? membership.customerKey;
}

/** The memberships this person is the member of that are current now: never a scheduled or a paused one. A test one only while they rehearse. */
export async function heldNow(meta: MetaDb, input: { table: MemberTableName; personKey: string; rehearsing?: boolean; now: number }): Promise<Membership[]> {
  const held = await membershipsRepo(meta).forCustomer(input.table, input.personKey);
  return held.filter((one) => (one.mode === 'live' || input.rehearsing === true) && isCurrent(one, input.now));
}

/** The memberships this person is the member of that start on a later day (`startsAt`), the soonest first: never one cancelled to end before it begins. */
export async function scheduledFor(meta: MetaDb, input: { table: MemberTableName; personKey: string; rehearsing?: boolean; now: number }): Promise<(Membership & { startsAt: number })[]> {
  const held = await membershipsRepo(meta).forCustomer(input.table, input.personKey);
  return held
    .filter((one): one is Membership & { startsAt: number } => (one.mode === 'live' || input.rehearsing === true) && beforeStart(one, input.now) && (one.status === 'scheduled' || (one.status === 'cancelling' && one.endsOn !== null)))
    .sort((a, b) => a.startsAt - b.startsAt);
}

/**
 * Whether a membership that is current now still gives what it gives at a
 * later `moment` (a class next week), as far as is known now: not within a
 * booked pause, and not past the end of one that is ending. One that
 * renews is taken to renew.
 */
export function coversMoment(membership: Membership, now: number, moment: number): boolean {
  if (!isCurrent(membership, now)) return false;
  if (moment <= now) return true;
  if (membership.pauseFrom !== null && moment >= membership.pauseFrom && (membership.pauseUntil === null || moment < membership.pauseUntil)) return false;
  // Leaving by a notice before then.
  if (noticeIsOver(membership, moment)) return false;
  // A later end asked for on the cancel page: it renews until then.
  if (membership.endsOn !== null) return moment < membership.endsOn;
  if (membership.status === 'cancelling' || membership.cancelAtPeriodEnd || membership.status === 'paused') {
    const end = membership.paidThrough ?? membership.trialEndsAt;
    return end !== null && moment < end;
  }
  // A free trial without a card ends by itself.
  if (membership.status === 'trialing' && membership.way === 'trial') return membership.trialEndsAt !== null && moment < membership.trialEndsAt;
  return true;
}
