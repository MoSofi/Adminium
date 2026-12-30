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
 * its money back already". So what became of each charge is kept
 * (`membership-second:…`), and one that is refused is asked for again once a
 * day, for ten days after it was taken. A refund that was made is followed
 * until it has arrived: a bank can send it back days later. The membership says
 * so meanwhile (`secondWaits`). What is refused even then, or came back, is a
 * person's (`secondKept`), and never asked for by itself again.
 *
 * The next day's job is queued before the service is asked anything, and called
 * off when nothing is left to do: a service that is away for longer than one
 * job tries does not end the asking.
 *
 * A PERSON ENDS IT. Whoever checks the membership off (`checkSecondOff`) has
 * seen to the money, by a bank transfer perhaps: what was open then is not
 * asked for again, and the mark stays away. The check-off is kept itself
 * (`membership-checked:…`): a mark that is gone, or another one that came
 * since, says nothing about it. A refund that was on its way then is still
 * followed, and one that comes back is said again.
 *
 * NEVER WITHOUT A WORD. Money left for a person is said on the membership, also
 * on one that has ended. The payment managers hear daily of the live ones that
 * need a look; where the membership has ended, is marked for something else, or
 * is gone with its database connection, they are told here, once.
 *
 * A membership whose refs were emptied, because its person was erased, has no
 * second: its own old subscription would look like one. One that was known as a
 * second before the emptying is seen to all the same. One that was never bound
 * keeps its sign-up's ref until its page has lapsed (`privacy.ts`).
 *
 * Nothing is believed from the event: the sign-up and the subscription are
 * read from the service, and one that does not carry this membership's id is
 * left alone.
 */
import { createHash } from 'node:crypto';

import type { PaymentMode, RefundState, SubscriptionEvent, SubscriptionPeriod, SubscriptionProvider } from '@adminium/add-on-contracts';
import { compareAmounts, isProviderError } from '@adminium/add-on-contracts';
import { jobsRepo, membershipsRepo, paymentSettingsRepo, type Membership, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { providerName, tellPaymentManagers } from '../payments/notices.js';
import { enqueueMembershipSettle, enqueueStray, MEMBERSHIPS_STRAY_JOB, STRAY_MAX_ATTEMPTS } from './settle-job.js';
import type { SettleDeps } from './settle.js';
import { ServiceAway } from './settle.js';
import { SECOND_LOOKS, takesLook, type SecondLook } from './states.js';

export { MEMBERSHIPS_STRAY_JOB };
const PERIOD_PAGES_MAX = 20;
const DAY_MS = 86_400_000;
/** A refused refund is asked for again after this long: past the day for which a service repeats its answer to a key. */
const ASK_AGAIN_MS = 25 * 3_600_000;
/** From the charge on, or from when the second was found: GoCardless refunds from the 7th day. */
const ASKED_FOR_MS = 10 * DAY_MS;
/** A debit or a refund that has not arrived after this long is a person's to look for. */
const ARRIVES_MS = 30 * DAY_MS;

/**
 * What became of each charge of a second subscription: `waits`, to be refunded; `sent`, its refund is on its way; `back`,
 * refunded; `kept`, handed to a person; `seen`, a person has seen to it; `watched`, the same while its refund is still on
 * its way. `said`: the words last put on the membership, or `checked` once somebody checked them off. `checks`: how often
 * the membership had been checked off when they were put there.
 * `before`: a version that took every refusal for a refund had dealt with it.
 */
const moneySchema = z
  .object({
    since: z.number().int(),
    before: z.boolean(),
    said: z.enum([...SECOND_LOOKS, 'checked']).nullable(),
    checks: z.number().int().default(0),
    charges: z.record(z.string(), z.object({ state: z.enum(['waits', 'sent', 'back', 'kept', 'seen', 'watched']), refund: z.string().optional() }).strict()),
  })
  .strict();
type Money = z.infer<typeof moneySchema>;
type Charge = Money['charges'][string];
/** How often a membership was checked off, and when last. */
const checksSchema = z.object({ n: z.number().int(), at: z.number().int() }).strict();
const checksName = (id: string): string => `membership-checked:${id}`;
const nameOf = (provider: string, mode: string, ref: string): string => createHash('sha256').update(JSON.stringify([provider, mode, ref])).digest('hex').slice(0, 40);
const moneyName = (provider: string, mode: string, ref: string): string => `membership-second:${nameOf(provider, mode, ref)}`;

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

const isGone = (status: string): boolean => status === 'failed' || status === 'cancelled';

/** A charge given back whole: what became of it. Null: the service refuses it now. Throws when it cannot be asked. */
async function giveBack(service: SubscriptionProvider, ref: string, period: SubscriptionPeriod, chargeRef: string): Promise<Charge | null> {
  const refund = await service.refund({ paymentRef: chargeRef, amount: period.amount, currency: period.currency, reason: 'duplicate', idempotencyKey: `mst:${ref}:${period.periodRef}` });
  if (!isProviderError(refund)) return madeOf(refund);
  if (refund.retryable || refund.code === 'UNAVAILABLE') throw new ServiceAway(refund.providerMessage);
  // Given back already (by a person, or an earlier try)? Only a service that can say what went back in all tells.
  const said = await service.refundedOf?.(chargeRef);
  return said !== undefined && !isProviderError(said) && said.currency === period.currency && compareAmounts(said.amount, period.amount) !== -1 ? { state: 'back' } : null;
}

/** A refund that came back to the shop is a person's: the same request would only name it again. */
const madeOf = (refund: RefundState): Charge => (isGone(refund.status) ? { state: 'kept' } : refund.status === 'succeeded' ? { state: 'back' } : { state: 'sent', refund: refund.ref });

/** Where a refund on its way is now. Null: not known yet. */
async function refundArrived(service: SubscriptionProvider, refundRef: string): Promise<Charge | null> {
  const refund = await service.refundStatus(refundRef);
  if (!isProviderError(refund)) return madeOf(refund);
  if (refund.retryable || refund.code === 'UNAVAILABLE') throw new ServiceAway(refund.providerMessage);
  return null;
}

/** Whose subscription it was, as the managers are told of it. In the job too: a membership goes with its database connection. */
interface Whose {
  provider: string;
  mode: PaymentMode;
  app: string;
}

const whoseOf = async (deps: SettleDeps, one: Membership): Promise<Whose> => ({ provider: one.provider!, mode: one.mode, app: (await deps.appName?.(one.connectionId, one.appKey).catch(() => undefined)) ?? one.appKey });

/** The payment managers told of money left for a person, once for each time it is. */
async function tellLeft(deps: SettleDeps, whose: Whose, ref: string, checks: number, at: number): Promise<void> {
  if (whose.mode !== 'live') return;
  await tellPaymentManagers(
    { meta: deps.meta, now: () => at },
    {
      kind: 'payments.needs-look',
      about: `memberships-second:${nameOf(whose.provider, whose.mode, ref)}:${String(checks)}`,
      urgent: true,
      words: () => ({
        title: { key: 'memberships.title', fallback: 'Memberships need a look' },
        body: { key: 'memberships.secondLeft', fallback: '{app}: a second subscription was cancelled, and not all it took is known to be refunded. Look at {provider} for {subscription}, and give back what is missing.' },
        values: { app: whose.app, provider: providerName(whose.provider), subscription: ref },
      }),
    },
  );
}

/** The words on the membership, by what became of the money. One on it for another reason stays, unless money is left for a person. False: not said. */
async function markSecond(deps: SettleDeps, id: string, ref: string, reason: SecondLook, checks: number, at: number): Promise<boolean> {
  const repo = membershipsRepo(deps.meta);
  for (let tries = 0; tries < 5; tries += 1) {
    const current = await repo.get(id);
    if (current === null) return false;
    const stands = current.needsLook && current.needsLookReason === reason;
    const ours = current.needsLookReason === 'second' || current.needsLookReason === 'secondWaits';
    const hidden = !stands && current.needsLook && !ours && !(reason === 'secondKept' && takesLook(current, reason));
    if (hidden && reason !== 'secondKept') return false;
    if (!stands && !hidden && (await repo.setLook(id, current.version, reason, at)) === null) continue;
    // The payment managers hear daily of a membership that runs and needs a look; of any other, here.
    if (reason === 'secondKept' && (hidden || current.status === 'ended')) await tellLeft(deps, await whoseOf(deps, current), ref, checks, at);
    return true;
  }
  return false;
}

/** A person has seen to a second subscription's money: the mark goes, and that they did is kept in the same step, which ends the asking. False: no such mark. */
export async function checkSecondOff(meta: MetaDb, id: string, at: number): Promise<boolean> {
  for (let tries = 0; tries < 5; tries += 1) {
    const current = await membershipsRepo(meta).get(id);
    if (current === null || !current.needsLook || !(SECOND_LOOKS as readonly (string | null)[]).includes(current.needsLookReason)) return false;
    const done = await meta.db.transaction().execute(async (trx) => {
      const within = { ...meta, db: trx } as MetaDb;
      if ((await membershipsRepo(within).setLook(id, current.version, null, at)) === null) return false;
      const docs = paymentSettingsRepo(within);
      await docs.set(checksName(id), checksSchema, { n: ((await docs.get(checksName(id), checksSchema))?.n ?? 0) + 1, at }, at);
      return true;
    });
    if (done) return true;
  }
  throw new Error('The membership moved while it was checked off.');
}

/** Whether a person has checked it off since its words were said: what is open is theirs then, and none of it is asked for again. */
async function takeCheckOff(meta: MetaDb, id: string, money: Money): Promise<boolean> {
  if (money.said === null || money.said === 'checked') return false;
  const checks = (await paymentSettingsRepo(meta).get(checksName(id), checksSchema))?.n ?? 0;
  if (checks <= money.checks) return false;
  for (const charge of Object.values(money.charges)) {
    if (charge.state === 'sent') charge.state = 'watched';
    else if (charge.state === 'waits' || charge.state === 'kept') charge.state = 'seen';
  }
  money.said = 'checked';
  return true;
}

type StrayInput = { membershipId: string; signupRef: string; subscriptionRef: string | null; whose?: Whose | undefined };

/** Queues the next day's look, once a day for a subscription however many events come. Answers its key. */
async function askTomorrow(deps: SettleDeps, membership: Membership, input: StrayInput, at: number): Promise<string> {
  const runAt = at + ASK_AGAIN_MS;
  const dedupeKey = `${MEMBERSHIPS_STRAY_JOB}:again:${nameOf(membership.provider!, membership.mode, input.subscriptionRef ?? input.signupRef)}:${String(Math.floor(runAt / DAY_MS))}`;
  await deps.enqueue({ kind: MEMBERSHIPS_STRAY_JOB, payload: { ...input, whose: await whoseOf(deps, membership) }, dedupeKey, maxAttempts: STRAY_MAX_ATTEMPTS, runAt });
  return dedupeKey;
}

async function callOff(deps: SettleDeps, dedupeKey: string): Promise<void> {
  const jobs = jobsRepo(deps.meta);
  const job = await jobs.active(dedupeKey);
  if (job !== null) await jobs.cancel(job.id);
}

/** The membership is gone, with its database connection, while money of its second subscription was still to be given back: a person is told. */
async function leftBehind(deps: SettleDeps, input: StrayInput, at: number): Promise<void> {
  const { whose, subscriptionRef: ref } = input;
  if (whose === undefined || ref === null) return;
  const docs = paymentSettingsRepo(deps.meta);
  const name = moneyName(whose.provider, whose.mode, ref);
  const money = await docs.get(name, moneySchema);
  if (money === null) return;
  await takeCheckOff(deps.meta, input.membershipId, money);
  const open = Object.values(money.charges).filter((charge) => charge.state === 'waits' || charge.state === 'sent');
  if (open.length > 0) await tellLeft(deps, whose, ref, money.checks, at);
  for (const charge of open) charge.state = 'kept';
  await docs.set(name, moneySchema, money, at);
}

/** Stops a second subscription of a membership: cancelled now, every charge refunded in full as soon as the service does it, the membership flagged. */
export async function stopSecondSubscription(deps: SettleDeps, input: StrayInput): Promise<StrayOutcome> {
  const at = (deps.now ?? Date.now)();
  const membership = await membershipsRepo(deps.meta).get(input.membershipId);
  if (membership === null) await leftBehind(deps, input, at);
  if (membership === null || membership.provider === null) return 'gone';
  // Money of it was written down while the refs still told the two apart: only then is it a second.
  const known = input.subscriptionRef === null ? null : await paymentSettingsRepo(deps.meta).get(moneyName(membership.provider, membership.mode, input.subscriptionRef), moneySchema);
  if (refsEmptied(membership) && known === null) return 'gone';
  // Before anything is asked: a service that stays away until this job gives up must not end it for good.
  let next = await askTomorrow(deps, membership, input, at);
  const lookup = await deps.subscriptionFor(membership.provider, membership.mode);
  if (!lookup.ok) throw new ServiceAway(lookup.message);
  let ref = input.subscriptionRef;
  if (ref === null) {
    const signup = await lookup.provider.signupStatus(input.signupRef);
    if (isProviderError(signup) && signup.code !== 'NOT_FOUND') throw new ServiceAway(signup.providerMessage);
    const none = isProviderError(signup) || signup.membershipId !== membership.id || signup.status === 'expired';
    if (none || signup.status === 'open' || signup.subscriptionRef === null) {
      await callOff(deps, next);
      return none ? 'gone' : 'waiting';
    }
    ref = signup.subscriptionRef;
    // By the subscription from here on, as its other events name it.
    const known = await askTomorrow(deps, membership, { ...input, subscriptionRef: ref }, at);
    await callOff(deps, next);
    next = known;
  }
  if (known === null && membership.status !== 'ended' && membership.subscriptionRef === null) {
    const own = await ownOrSecond(deps, lookup.provider, membership, { signupRef: input.signupRef, subscriptionRef: ref });
    // Never stopped on a guess: thrown, so it is looked at again, tomorrow too.
    if (own === 'unsure') throw new Error('The sign-up of the membership is not finished, so whose this subscription is cannot be told yet.');
    if (own !== 'second') {
      await callOff(deps, next);
      await enqueueMembershipSettle(deps, membership.id);
      return 'bound';
    }
  }
  const outcome = await stopKnown(deps, lookup.provider, membership, ref, at);
  if (outcome !== 'not-refunded-yet') await callOff(deps, next);
  return outcome;
}

async function stopKnown(deps: SettleDeps, service: SubscriptionProvider, membership: Membership, ref: string, at: number): Promise<StrayOutcome> {
  if (ref === membership.subscriptionRef) return 'bound';
  const docs = paymentSettingsRepo(deps.meta);
  const name = moneyName(membership.provider!, membership.mode, ref);
  const kept = await docs.get(name, moneySchema);
  const state = await service.status(ref);
  const unknown = isProviderError(state);
  if (unknown && state.code !== 'NOT_FOUND') throw new ServiceAway(state.providerMessage);
  // Only a subscription made for this membership is ever touched.
  if (!unknown && (state.membershipId !== membership.id || state.livemode !== (membership.mode === 'live'))) return 'gone';
  if (unknown && kept === null) return 'gone';
  if (!unknown && state.status === 'pending') return 'waiting';
  const checks = await docs.get(checksName(membership.id), checksSchema);
  // Marked as refunded with nothing kept: dealt with before what became of the money was kept.
  const before = !unknown && state.status === 'ended' && membership.needsLook && membership.needsLookReason === 'second';
  const money: Money = kept ?? { since: at, before, said: before ? 'second' : null, checks: 0, charges: {} };
  const save = (): Promise<unknown> => docs.set(name, moneySchema, money, at);
  const checkedOff = async (): Promise<boolean> => {
    const taken = await takeCheckOff(deps.meta, membership.id, money);
    if (taken) await save();
    return taken;
  };
  await checkedOff();
  // Before the cancel: a server that stops right after it would find it ended, and take it for one dealt with.
  await save();
  if (unknown) {
    // Another account's key was saved, say: nobody asks for the money any more, and the words may not go on promising it.
    for (const charge of Object.values(money.charges)) if (isOpen(charge)) charge.state = 'kept';
  } else {
    if (state.status !== 'ended') {
      const cancelled = await service.cancel(ref, { at: 'now' });
      if (isProviderError(cancelled) && cancelled.code !== 'SUBSCRIPTION_ENDED') throw new ServiceAway(cancelled.providerMessage);
    }
    await giveAllBack(service, ref, money, { at, checkedAt: checks?.at ?? null, checkedOff, save });
    await checkedOff();
    // One the service does not list any more is a person's too, in the end.
    if (at >= money.since + ARRIVES_MS) for (const charge of Object.values(money.charges)) if (isOpen(charge)) charge.state = 'kept';
  }
  await save();
  const states = Object.values(money.charges).map((charge) => charge.state);
  const waits = states.includes('waits') || states.includes('sent');
  const reason: SecondLook = waits ? 'secondWaits' : states.includes('kept') ? 'secondKept' : 'second';
  const news = reason !== money.said && !(money.said === 'checked' && reason === 'second');
  const seenSoFar = (await docs.get(checksName(membership.id), checksSchema))?.n ?? 0;
  if (news && !(unknown && reason === 'second') && (await markSecond(deps, membership.id, ref, reason, seenSoFar, at))) {
    money.said = reason;
    money.checks = seenSoFar;
    await save();
  }
  if (unknown) return 'gone';
  return waits || states.includes('watched') ? 'not-refunded-yet' : 'stopped';
}

/** Whether the asking, or the following, of a charge goes on. */
const isOpen = (charge: Charge): boolean => charge.state === 'waits' || charge.state === 'sent' || charge.state === 'watched';

/** Each charge the subscription took: its refund asked for, or followed until it has arrived. */
async function giveAllBack(service: SubscriptionProvider, ref: string, money: Money, how: { at: number; checkedAt: number | null; checkedOff: () => Promise<boolean>; save: () => Promise<unknown> }): Promise<void> {
  const { at, checkedAt, checkedOff, save } = how;
  let cursor: string | null = null;
  for (let page = 0; page < PERIOD_PAGES_MAX; page++) {
    const listed = await service.periods(ref, { since: null, cursor });
    if (isProviderError(listed)) throw new ServiceAway(listed.providerMessage);
    for (const period of listed.periods) {
      const { chargeRef } = period;
      if (chargeRef === null) continue;
      const before = money.charges[chargeRef]?.state;
      if (period.state !== 'paid' && period.state !== 'processing' && before !== 'sent' && before !== 'watched') {
        // A debit that was on its way and failed: nothing was taken.
        if (before === 'waits') delete money.charges[chargeRef];
        continue;
      }
      // One from before a check-off may have been given back by hand: never asked for. Whoever checked these words off could see it; else a person is told.
      const older = checkedAt !== null && (period.paidAt ?? 0) <= checkedAt;
      const known = (money.charges[chargeRef] ??= { state: !older ? 'waits' : money.said === 'checked' ? 'seen' : 'kept' });
      // Read again right before money moves: somebody may have checked it off a moment ago.
      if (!isOpen(known) || (await checkedOff())) continue;
      const following = known.state !== 'waits';
      const arrived = following ? await refundArrived(service, known.refund!) : period.state === 'paid' ? await giveBack(service, ref, period, chargeRef) : null;
      const until = following || period.state !== 'paid' ? money.since + ARRIVES_MS : Math.max(money.before ? 0 : money.since, period.paidAt ?? 0) + ASKED_FOR_MS;
      if (arrived !== null && arrived.state !== 'sent') money.charges[chargeRef] = arrived;
      else if (at >= until) money.charges[chargeRef] = { state: 'kept' };
      else if (arrived !== null && !following) money.charges[chargeRef] = arrived;
      await save();
    }
    if (!listed.more || listed.cursor === null) break;
    cursor = listed.cursor;
  }
}

const strayPayload = z.object({ membershipId: z.string().min(1), signupRef: z.string().min(1), subscriptionRef: z.string().min(1).nullable(), whose: z.object({ provider: z.string(), mode: z.enum(['test', 'live']), app: z.string() }).optional() });

export function registerMembershipsStrayHandler(registry: JobRegistry, deps: SettleDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_STRAY_JOB, strayPayload, async (payload) => await stopSecondSubscription(deps, payload), { internal: true });
}
