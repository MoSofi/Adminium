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
 * REFUNDED IS SAID ONLY WHERE IT WAS. A service may refuse a refund today and
 * take it next week: GoCardless makes none in the first 7 days after a debit,
 * nor while the shop's balance there is too low, and a debit still on its way
 * cannot be given back at all. No add-on's refusal tells that from "it has
 * its money back already". So what the service confirmed is kept, charge by
 * charge (`membership-second:…`), and the rest is asked for again once a day,
 * for ten days after the charge. The membership says so meanwhile
 * (`secondWaits`). What is refused even then is a person's (`secondKept`), and
 * never asked for by itself again: they may have given it back another way.
 *
 * A membership whose refs were emptied, because its person was erased, has no
 * second: its own old subscription would look like one. One that was never
 * bound keeps its sign-up's ref until its page has lapsed (`privacy.ts`).
 *
 * Nothing is believed from the event: the sign-up and the subscription are
 * read from the service, and one that does not carry this membership's id is
 * left alone.
 */
import { createHash } from 'node:crypto';

import type { PaymentMode, SubscriptionEvent, SubscriptionPeriod, SubscriptionProvider } from '@adminium/add-on-contracts';
import { compareAmounts, isProviderError } from '@adminium/add-on-contracts';
import { membershipsRepo, paymentSettingsRepo, type Membership, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { tellPaymentManagers } from '../payments/notices.js';
import { enqueueMembershipSettle, enqueueStray, MEMBERSHIPS_STRAY_JOB, STRAY_MAX_ATTEMPTS } from './settle-job.js';
import type { SettleDeps } from './settle.js';
import { ServiceAway } from './settle.js';
import { takesLook, type LookReason } from './states.js';

export { MEMBERSHIPS_STRAY_JOB };
const PERIOD_PAGES_MAX = 20;
const DAY_MS = 86_400_000;
/** A refused refund is asked for again after this long: past the day for which a service repeats its answer to a key. */
const ASK_AGAIN_MS = 25 * 3_600_000;
/** From the charge on, or from when the second was found: GoCardless refunds from the 7th day. */
const ASKED_FOR_MS = 10 * DAY_MS;
/** A debit that has not arrived after this long is a person's to look for. */
const DEBIT_ARRIVES_MS = 30 * DAY_MS;

/** What became of each charge of a second subscription: `back`, the service said it is refunded; `kept`, handed to a person. */
const moneySchema = z.object({ since: z.number().int(), back: z.array(z.string()), kept: z.array(z.string()) }).strict();
type Money = z.infer<typeof moneySchema>;
const nameOf = (provider: string, mode: string, ref: string): string => createHash('sha256').update(JSON.stringify([provider, mode, ref])).digest('hex').slice(0, 40);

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

export type StrayOutcome = 'gone' | 'bound' | 'waiting' | 'stopped' | 'not-refunded-yet';

/** One charge given back whole. False: the service refuses it now. Throws when it cannot be asked. */
async function givenBack(service: SubscriptionProvider, ref: string, period: SubscriptionPeriod, chargeRef: string): Promise<boolean> {
  const refund = await service.refund({ paymentRef: chargeRef, amount: period.amount, currency: period.currency, reason: 'duplicate', idempotencyKey: `mst:${ref}:${period.periodRef}` });
  if (!isProviderError(refund)) return refund.status !== 'failed' && refund.status !== 'cancelled';
  if (refund.retryable || refund.code === 'UNAVAILABLE') throw new ServiceAway(refund.providerMessage);
  // Given back already (by a person, or an earlier try)? Only a service that can say what went back in all tells.
  const said = await service.refundedOf?.(chargeRef);
  return said !== undefined && !isProviderError(said) && said.currency === period.currency && compareAmounts(said.amount, period.amount) !== -1;
}

/** The words on the membership, by what became of the money. One on it for another reason stays, unless money is left for a person. */
async function markSecond(deps: SettleDeps, id: string, reason: Extract<LookReason, 'second' | 'secondWaits' | 'secondKept'>, at: number): Promise<void> {
  const repo = membershipsRepo(deps.meta);
  for (let tries = 0; tries < 5; tries += 1) {
    const current = await repo.get(id);
    if (current === null) return;
    const ours = current.needsLookReason === 'second' || current.needsLookReason === 'secondWaits';
    if (current.needsLook && !(ours && current.needsLookReason !== reason) && !(reason === 'secondKept' && takesLook(current, reason))) return;
    if ((await repo.move(id, current.version, { needsLook: true, needsLookReason: reason }, at)) === null) continue;
    // The payment managers hear daily of a membership that runs and needs a look; of one that has ended, here.
    if (reason === 'secondKept' && current.status === 'ended' && current.mode === 'live') {
      const app = (await deps.appName?.(current.connectionId, current.appKey).catch(() => undefined)) ?? current.appKey;
      await tellPaymentManagers(
        { meta: deps.meta, now: () => at },
        { kind: 'payments.needs-look', about: `memberships-second:${id}`, urgent: true, words: () => ({ title: { key: 'memberships.title', fallback: 'Memberships need a look' }, body: { key: 'memberships.looks', fallback: 'Memberships of {app} that need a look: {n}.' }, values: { n: '1', app } }) },
      );
    }
    return;
  }
}

/** Stops a second subscription of a membership: cancelled now, every charge refunded in full as soon as the service does it, the membership flagged. */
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
  const at = (deps.now ?? Date.now)();
  const docs = paymentSettingsRepo(deps.meta);
  const name = nameOf(membership.provider, membership.mode, ref);
  const money: Money = (await docs.get(`membership-second:${name}`, moneySchema)) ?? { since: at, back: [], kept: [] };
  const keep = async (list: 'back' | 'kept', chargeRef: string): Promise<void> => {
    money[list].push(chargeRef);
    await docs.set(`membership-second:${name}`, moneySchema, money, at);
  };
  await docs.set(`membership-second:${name}`, moneySchema, money, at);
  let waits = false;
  let cursor: string | null = null;
  for (let page = 0; page < PERIOD_PAGES_MAX; page++) {
    const listed = await service.periods(ref, { since: null, cursor });
    if (isProviderError(listed)) throw new ServiceAway(listed.providerMessage);
    for (const period of listed.periods) {
      const { chargeRef } = period;
      if (chargeRef === null || (period.state !== 'paid' && period.state !== 'processing') || money.back.includes(chargeRef) || money.kept.includes(chargeRef)) continue;
      const arrived = period.state === 'paid';
      if (arrived && (await givenBack(service, ref, period, chargeRef))) await keep('back', chargeRef);
      else if (at < (arrived ? Math.max(money.since, period.paidAt ?? 0) + ASKED_FOR_MS : money.since + DEBIT_ARRIVES_MS)) waits = true;
      else await keep('kept', chargeRef);
    }
    if (!listed.more || listed.cursor === null) break;
    cursor = listed.cursor;
  }
  await markSecond(deps, membership.id, waits ? 'secondWaits' : money.kept.length > 0 ? 'secondKept' : 'second', at);
  if (!waits) return 'stopped';
  const runAt = at + ASK_AGAIN_MS;
  await deps.enqueue({
    kind: MEMBERSHIPS_STRAY_JOB,
    payload: { membershipId: membership.id, signupRef: input.signupRef, subscriptionRef: ref },
    // Once a day, however many events come meanwhile.
    dedupeKey: `${MEMBERSHIPS_STRAY_JOB}:again:${name}:${String(Math.floor(runAt / DAY_MS))}`,
    maxAttempts: STRAY_MAX_ATTEMPTS,
    runAt,
  });
  return 'not-refunded-yet';
}

const strayPayload = z.object({ membershipId: z.string().min(1), signupRef: z.string().min(1), subscriptionRef: z.string().min(1).nullable() });

export function registerMembershipsStrayHandler(registry: JobRegistry, deps: SettleDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_STRAY_JOB, strayPayload, async (payload) => await stopSecondSubscription(deps, payload), { internal: true });
}
