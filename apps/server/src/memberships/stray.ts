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
 * - Any other (bound to another subscription, or ended) never has two: the
 *   second is cancelled at once, every charge it took is refunded in full,
 *   and the membership is flagged for a person to look at.
 *
 * A membership whose refs were emptied, because its person was erased, has no
 * second: its own old subscription would look like one.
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
import type { SettleDeps } from './settle.js';
import { ServiceAway } from './settle.js';

export const MEMBERSHIPS_STRAY_JOB = 'memberships.stray';
/** As the settle: about a day of tries while the service is away. */
const STRAY_MAX_ATTEMPTS = 12;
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
const refsEmptied = (one: Membership): boolean => one.subscriptionRef === null && (one.forgottenAt !== null || (one.endedAt !== null && one.signupRef === null));

/**
 * A subscription of a membership that holds another ref. Answers the membership to keep the event for when it took
 * the sign-up up, or when its refs were emptied; `queued` when the second is to be stopped; `not-ours` for a page nobody finished.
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
  await deps.enqueue({
    kind: MEMBERSHIPS_STRAY_JOB,
    payload: { membershipId: membership.id, signupRef, subscriptionRef: event.subscriptionRef },
    dedupeKey: `${MEMBERSHIPS_STRAY_JOB}:${provider}:${mode}:${signupRef}`,
    maxAttempts: STRAY_MAX_ATTEMPTS,
  });
  return 'queued';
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
