// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PAYMENT SERVICE'S EVENT ABOUT A MEMBERSHIP, RECEIVED.
 *
 * The webhook is one address per service and mode; the payment half reads
 * it first (`payments/webhook.ts`). An event about money no attempt holds is
 * then offered here, before the payment half keeps or drops it: the
 * service's recurring half reads it (`readEvent`, which checks the signature
 * itself) and, when it names a membership the engine made — by its
 * subscription, or by its sign-up while it has none yet — the event is kept
 * once in `adminium_membership_events` and that membership's settle job is
 * queued. An event names no status to trust: the settle asks the service.
 *
 * An event about a subscription the engine never made (the shop's other
 * software, another install) is not claimed, and the payment half drops it.
 * One about a kept subscription is never dropped, ended or not: the settle
 * reads it and flags anything it does not expect. One about a second
 * subscription a membership's own sign-up made (it carries the membership's
 * id, and no ref the engine holds) is taken up or stopped (`stray.ts`).
 *
 * A card declined on a live sign-up's page, or on its first charge, counts
 * toward the card-testing breakers by the address the sign-up started from,
 * as a declined checkout does; a sign-up declined five times is ended at the
 * service, and the settle ends its membership.
 */
import type { PaymentMode, SubscriptionEvent, SubscriptionProvider, WebhookDelivery } from '@adminium/add-on-contracts';
import { isProviderError } from '@adminium/add-on-contracts';
import { membershipsRepo, type Membership, type MetaDb } from '@adminium/meta';

import type { SubscriptionLookup } from '../payments/subscription-providers.js';
import { namedMembership, takeUpSecond } from './stray.js';

export const MEMBERSHIPS_SETTLE_JOB = 'memberships.settle';
/** A service away for a while: the job keeps trying for about a day, then the sweep finds the event again. */
export const MEMBERSHIPS_SETTLE_MAX_ATTEMPTS = 12;

export interface MembershipEventDeps {
  meta: MetaDb;
  subscriptionFor: (key: string, mode: PaymentMode) => Promise<SubscriptionLookup>;
  enqueue: (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown>;
  /** A card declined on a sign-up started from this hashed address: counted toward the card-testing breakers. */
  onDecline?: (startAddress: string) => Promise<void>;
  now?: () => number;
}

/** Declines on one sign-up before it is ended: as many as lock a pay link. */
export const SIGNUP_DECLINES_TO_END = 5;

/** What the receiver does next: answer at once, answer 5xx so the service tries again, or let the payment half decide. */
export type MembershipClaim = 'claimed' | 'retry' | 'not-ours';

/** The membership an event is about, as the engine made it: by its subscription, else by an open sign-up's ref. */
export async function membershipOfEvent(meta: MetaDb, provider: string, mode: PaymentMode, event: Pick<SubscriptionEvent, 'subscriptionRef' | 'signupRef'>): Promise<Membership | null> {
  const repo = membershipsRepo(meta);
  if (event.subscriptionRef !== null) {
    const bound = await repo.bySubscription(provider, mode, event.subscriptionRef);
    if (bound !== null) return bound;
  }
  if (event.signupRef !== null) return await repo.bySignup(provider, mode, event.signupRef);
  return null;
}

/** Queues the settle of one membership; several events of it settle as one run. */
export async function enqueueMembershipSettle(deps: Pick<MembershipEventDeps, 'enqueue'>, membershipId: string): Promise<void> {
  await deps.enqueue({ kind: MEMBERSHIPS_SETTLE_JOB, payload: { membershipId }, dedupeKey: `${MEMBERSHIPS_SETTLE_JOB}:${membershipId}`, maxAttempts: MEMBERSHIPS_SETTLE_MAX_ATTEMPTS });
}

/** Offers one verified delivery to the memberships. Never throws for something the service sent. */
export async function claimMembershipEvent(deps: MembershipEventDeps, input: { provider: string; mode: PaymentMode; delivery: WebhookDelivery }): Promise<MembershipClaim> {
  const lookup = await deps.subscriptionFor(input.provider, input.mode);
  // A service that takes no recurring payments here: nothing of it is a membership's.
  if (!lookup.ok) return 'not-ours';
  let event: SubscriptionEvent | Awaited<ReturnType<typeof lookup.provider.readEvent>>;
  try {
    event = await lookup.provider.readEvent(input.delivery);
  } catch {
    return 'not-ours';
  }
  if (isProviderError(event)) return 'not-ours';
  // A test event read with a live secret, or the reverse, is not believed.
  if (event.livemode !== (input.mode === 'live')) return 'not-ours';
  let membership: Membership | null;
  try {
    membership = await membershipOfEvent(deps.meta, input.provider, input.mode, event);
    if (membership === null) {
      const second = await secondOf(deps, lookup.provider, input.provider, input.mode, event);
      if (second === 'queued') return 'claimed';
      membership = second;
    }
  } catch {
    return 'retry';
  }
  if (membership === null) return 'not-ours';
  try {
    await keepFor(deps, input.provider, input.mode, event, membership);
  } catch {
    return 'retry';
  }
  return 'claimed';
}

/** A decline on a live sign-up, heard once: counted by its address, and the sign-up ended at the service at the fifth. */
async function declined(deps: MembershipEventDeps, provider: string, mode: PaymentMode, membership: Membership): Promise<void> {
  if (membership.mode !== 'live' || membership.status !== 'pending') return;
  if (membership.startAddress !== null && deps.onDecline !== undefined) await deps.onDecline(membership.startAddress).catch(() => undefined);
  const count = await membershipsRepo(deps.meta).noteDecline(membership.id, (deps.now ?? Date.now)());
  if (count < SIGNUP_DECLINES_TO_END || membership.signupRef === null) return;
  const lookup = await deps.subscriptionFor(provider, mode);
  // The settle (queued with the event) reads the sign-up ended and ends the membership; a service away is asked again by the sweep.
  if (lookup.ok) await lookup.provider.endSignup(membership.signupRef).catch(() => undefined);
}

/** Keeps an event of a membership (once) and queues its settle. A duplicate is the same event again: queued once more, which costs nothing. */
async function keepFor(deps: MembershipEventDeps, provider: string, mode: PaymentMode, event: SubscriptionEvent, membership: Membership): Promise<boolean> {
  const kept = await membershipsRepo(deps.meta).keepEvent(
    {
      provider,
      mode,
      eventId: event.eventId,
      type: event.type,
      membershipId: membership.id,
      // Its identity only: the status is read from the service.
      body: { kind: event.kind, signupRef: event.signupRef, subscriptionRef: event.subscriptionRef, periodRef: event.periodRef, chargeRef: event.chargeRef, refundRef: event.refundRef, occurredAt: event.occurredAt, ...(event.dispute === undefined ? {} : { dispute: event.dispute }) },
    },
    (deps.now ?? Date.now)(),
  );
  if (kept !== null && event.declined) await declined(deps, provider, mode, membership);
  await enqueueMembershipSettle(deps, membership.id);
  return kept !== null;
}

/** A second subscription of a membership, named by the id it carries: the membership when it took it up, else queued or null. */
async function secondOf(deps: MembershipEventDeps, service: SubscriptionProvider, provider: string, mode: PaymentMode, event: SubscriptionEvent): Promise<Membership | 'queued' | null> {
  const named = await namedMembership(deps.meta, provider, mode, event);
  if (named === null) return null;
  const taken = await takeUpSecond(deps, service, provider, mode, event, named);
  return taken === 'not-ours' ? null : taken;
}

/** An event the sweep read from the service's list: kept and its settle queued when it is a membership's. */
export async function keepMembershipEvent(deps: MembershipEventDeps, provider: string, mode: PaymentMode, event: SubscriptionEvent): Promise<'kept' | 'again' | 'not-ours'> {
  let membership = await membershipOfEvent(deps.meta, provider, mode, event);
  if (membership === null) {
    const lookup = await deps.subscriptionFor(provider, mode);
    if (!lookup.ok) return 'not-ours';
    const second = await secondOf(deps, lookup.provider, provider, mode, event);
    if (second === 'queued') return 'kept';
    membership = second;
  }
  if (membership === null) return 'not-ours';
  return (await keepFor(deps, provider, mode, event, membership)) ? 'kept' : 'again';
}
