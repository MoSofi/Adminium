// SPDX-License-Identifier: MIT
/**
 * A SECOND SUBSCRIPTION FOR ONE MEMBERSHIP, AND WHAT IS DONE WITH IT.
 *
 * The engine binds a membership to the one subscription its sign-up made.
 * Some services can make a second without anyone meaning to: PayPal answers
 * every create with a new subscription, and one that nobody has approved
 * cannot be ended, so a page the member opened earlier can still be approved
 * after the engine asked for another. Its events name the membership only by
 * the id it carries (the client reference), not by a ref the engine holds.
 *
 * - A membership still waiting for its first sign-up takes the one the member
 *   finished: its sign-up ref is moved to it, and the settle binds it as usual.
 * - One that runs and is bound to no subscription yet (a member joining from a
 *   trial) is asked about its own sign-up first: a service's news of a new
 *   subscription, or of its first payment, may name no sign-up and come before
 *   it is bound. Its own is bound; while the service cannot say whose it is,
 *   nothing is stopped and it is looked at again.
 * - Any other (bound to another subscription, or ended) never has two: the
 *   second is cancelled at once, every charge it took is refunded in full,
 *   and the membership is flagged for a person to look at.
 *
 * A membership whose refs were emptied, because its person was erased, has no
 * second: its own old subscription would look like one. One that was never
 * bound keeps its sign-up's ref until its page has lapsed (`privacy.ts`).
 *
 * Nothing is believed from the event: the sign-up and the subscription are
 * read from the service, and one that does not carry this membership's id is
 * left alone.
 */
import type { PaymentMode, SubscriptionEvent, SubscriptionProvider } from '@adminium/add-on-contracts';
import { isProviderError } from '@adminium/add-on-contracts';
import { membershipsRepo, type Membership, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { enqueueMembershipSettle, enqueueStray, MEMBERSHIPS_STRAY_JOB } from './settle-job.js';
import type { SettleDeps } from './settle.js';
import { ServiceAway } from './settle.js';

export { MEMBERSHIPS_STRAY_JOB };
const PERIOD_PAGES_MAX = 20;

/** The membership an event names by the id it carries, when no ref the engine holds names one. */
export async function namedMembership(meta: MetaDb, provider: string, mode: PaymentMode, event: Pick<SubscriptionEvent, 'membershipId' | 'subscriptionRef' | 'signupRef'>): Promise<Membership | null> {
  if (event.membershipId === null || (event.subscriptionRef === null && event.signupRef === null)) return null;
  const membership = await membershipsRepo(meta).get(event.membershipId);
  if (membership === null || membership.way !== 'provider' || membership.provider !== provider || membership.mode !== mode) return null;
  return membership;
}

/**
 * Whether a membership's refs were emptied, as erasing its person does once it has ended (`privacy.ts`). Nothing here
 * tells its own subscription from a second one any more: none of them is ever cancelled or refunded for being one.
 */
const refsEmptied = (one: Membership): boolean => one.subscriptionRef === null && one.signupRef === null;

/**
 * Whose a subscription is, for a membership that runs and is bound to none:
 * the membership when it is its own (its sign-up made it, or the member
 * finished this other page and not the one kept, which is then its sign-up);
 * `second` when its own sign-up made another; `unsure` while neither can be
 * told. Throws when the service cannot be asked.
 */
async function ownOrSecond(deps: { meta: MetaDb; now?: () => number }, service: SubscriptionProvider, membership: Membership, of: { signupRef: string | null; subscriptionRef: string | null }): Promise<Membership | 'second' | 'unsure'> {
  const ask = async (signupRef: string | null) => {
    if (signupRef === null) return null;
    const signup = await service.signupStatus(signupRef);
    if (!isProviderError(signup)) return signup;
    if (signup.code === 'NOT_FOUND') return null;
    throw new ServiceAway(signup.providerMessage);
  };
  const live = membership.mode === 'live';
  const own = await ask(membership.signupRef);
  // A sign-up that is not this membership's: the settle reads the same, and marks it for a person.
  if (own !== null && (own.livemode !== live || (own.membershipId !== null && own.membershipId !== membership.id))) return membership;
  if (own?.status === 'completed') return of.signupRef === membership.signupRef || of.subscriptionRef === own.subscriptionRef ? membership : 'second';
  const other = await ask(of.signupRef);
  if (other === null || other.status !== 'completed' || other.membershipId !== membership.id || other.livemode !== live) return 'unsure';
  const moved = await membershipsRepo(deps.meta).move(membership.id, membership.version, { signupRef: other.signupRef, signupExpiresAt: null }, (deps.now ?? Date.now)());
  if (moved === null) throw new Error('The membership moved while a sign-up was taken up.');
  return moved;
}

/**
 * A subscription of a membership that holds another ref. Answers the membership to keep the event for when it took
 * the sign-up up, when it is bound to none yet, or when its refs were emptied; `queued` when the second is to be stopped; `not-ours` for a page nobody finished.
 * Throws when the service cannot be asked, so the delivery is tried again.
 */
export async function takeUpSecond(
  deps: { meta: MetaDb; enqueue: SettleDeps['enqueue']; now?: () => number },
  service: SubscriptionProvider,
  provider: string,
  mode: PaymentMode,
  event: Pick<SubscriptionEvent, 'subscriptionRef' | 'signupRef'>,
  membership: Membership,
): Promise<Membership | 'queued' | 'not-ours'> {
  const repo = membershipsRepo(deps.meta);
  const signupRef = event.signupRef ?? event.subscriptionRef!;
  if (membership.status === 'pending' && membership.subscriptionRef === null) {
    const signup = await service.signupStatus(signupRef);
    if (isProviderError(signup)) {
      if (signup.code === 'NOT_FOUND') return 'not-ours';
      throw new ServiceAway(signup.providerMessage);
    }
    if (signup.status !== 'completed' || signup.membershipId !== membership.id) return 'not-ours';
    // The member finished this page: it is the membership's sign-up now.
    const moved = await repo.move(membership.id, membership.version, { signupRef, signupExpiresAt: null }, (deps.now ?? Date.now)());
    if (moved === null) throw new Error('The membership moved while a sign-up was taken up.');
    return moved;
  }
  // Kept as any late event of an ended membership: the watch says that the service still sends news of it.
  if (refsEmptied(membership)) return membership;
  const unbound = membership.status !== 'ended' && membership.subscriptionRef === null;
  if (unbound) {
    const own = await ownOrSecond(deps, service, membership, event);
    if (own !== 'second' && own !== 'unsure') return own;
  }
  await enqueueStray(deps, provider, mode, { membershipId: membership.id, signupRef, subscriptionRef: event.subscriptionRef });
  // Its own is still to be bound: the event is kept, and the settle asks for it.
  return unbound ? membership : 'queued';
}

export type StrayOutcome = 'gone' | 'bound' | 'waiting' | 'stopped';

/** Stops a second subscription of a membership: cancelled now, every charge refunded in full, the membership flagged. */
export async function stopSecondSubscription(deps: SettleDeps, input: { membershipId: string; signupRef: string; subscriptionRef: string | null }): Promise<StrayOutcome> {
  const repo = membershipsRepo(deps.meta);
  const membership = await repo.get(input.membershipId);
  if (membership === null || membership.provider === null || refsEmptied(membership)) return 'gone';
  const lookup = await deps.subscriptionFor(membership.provider, membership.mode);
  if (!lookup.ok) throw new ServiceAway(lookup.message);
  const service = lookup.provider;
  let ref = input.subscriptionRef;
  if (ref === null) {
    const signup = await service.signupStatus(input.signupRef);
    if (isProviderError(signup)) {
      if (signup.code === 'NOT_FOUND') return 'gone';
      throw new ServiceAway(signup.providerMessage);
    }
    if (signup.membershipId !== membership.id || signup.status === 'expired') return 'gone';
    if (signup.status === 'open' || signup.subscriptionRef === null) return 'waiting';
    ref = signup.subscriptionRef;
  }
  if (ref === membership.subscriptionRef) return 'bound';
  if (membership.status !== 'ended' && membership.subscriptionRef === null) {
    const own = await ownOrSecond(deps, service, membership, { signupRef: input.signupRef, subscriptionRef: ref });
    // Never stopped on a guess: thrown, so it is looked at again.
    if (own === 'unsure') throw new Error('The sign-up of the membership is not finished, so whose this subscription is cannot be told yet.');
    if (own !== 'second') {
      await enqueueMembershipSettle(deps, membership.id);
      return 'bound';
    }
  }
  const state = await service.status(ref);
  if (isProviderError(state)) {
    if (state.code === 'NOT_FOUND') return 'gone';
    throw new ServiceAway(state.providerMessage);
  }
  // Only a subscription made for this membership is ever touched.
  if (state.membershipId !== membership.id || state.livemode !== (membership.mode === 'live')) return 'gone';
  if (state.status === 'pending') return 'waiting';
  if (state.status !== 'ended') {
    const cancelled = await service.cancel(ref, { at: 'now' });
    if (isProviderError(cancelled) && cancelled.code !== 'SUBSCRIPTION_ENDED') throw new ServiceAway(cancelled.providerMessage);
  }
  let cursor: string | null = null;
  for (let page = 0; page < PERIOD_PAGES_MAX; page++) {
    const listed = await service.periods(ref, { since: null, cursor });
    if (isProviderError(listed)) throw new ServiceAway(listed.providerMessage);
    for (const period of listed.periods) {
      if (period.state !== 'paid' || period.chargeRef === null) continue;
      const refund = await service.refund({ paymentRef: period.chargeRef, amount: period.amount, currency: period.currency, reason: 'duplicate', idempotencyKey: `mst:${ref}:${period.periodRef}` });
      // Refunded already (by a person, or an earlier try): nothing more to give back.
      if (isProviderError(refund) && refund.code !== 'REFUND_REFUSED') throw new ServiceAway(refund.providerMessage);
    }
    if (!listed.more || listed.cursor === null) break;
    cursor = listed.cursor;
  }
  const current = await repo.get(membership.id);
  if (current !== null && !current.needsLook) await repo.move(current.id, current.version, { needsLook: true, needsLookReason: 'second' }, (deps.now ?? Date.now)());
  return 'stopped';
}

const strayPayload = z.object({ membershipId: z.string().min(1), signupRef: z.string().min(1), subscriptionRef: z.string().min(1).nullable() });

export function registerMembershipsStrayHandler(registry: JobRegistry, deps: SettleDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_STRAY_JOB, strayPayload, async (payload) => await stopSecondSubscription(deps, payload), { internal: true });
}
