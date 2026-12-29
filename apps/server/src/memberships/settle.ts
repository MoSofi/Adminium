// SPDX-License-Identifier: MIT
/**
 * SETTLING A MEMBERSHIP: asking the payment service how it stands, and
 * writing that down. Queued by its events and by the sweep; one run per
 * membership at a time (the job's dedupe key), and safe to run again.
 *
 *   1. BIND. A membership is bound to its subscription only by its sign-up's
 *      ref, read back from the service: the sign-up must name this
 *      membership, in this mode. An expired sign-up ends the membership.
 *   2. CHECK. The subscription must still be the one the engine made: this
 *      membership's, in its currency and quantity, with no discount and no
 *      shape the engine never makes. Anything else is flagged for a person,
 *      and a membership whose binding is in doubt is not current.
 *   3. PERIODS. Every period the service reports becomes a period in meta and
 *      a row in the app's periods table, `due`. A paid one with money is a
 *      payment attempt (`channel: 'subscription'`) moved to succeeded, and the
 *      record job writes the app's payment row and moves the period row to
 *      paid, as for any payment. One that took another figure than the kept
 *      price is recorded as taken and flagged. One marked paid with no money
 *      is paid time, recorded nowhere, and flagged. A member the app no
 *      longer lets in is ended here before the first counts (`turned-away.ts`).
 *   4. MONEY. A charged period refunded in full (or its dispute lost) paid
 *      for nothing; one with an open dispute is flagged and still counts
 *      (`money.ts`). A plan of a fixed number of periods is told to end after
 *      the last one, where the service keeps no count of its own.
 *   5. MOVE. The status, read by date (`states.ts`), compare-and-set on the
 *      membership's version; then the app's member row is brought in step.
 *      Never into past due while a period's bank debit is still processing,
 *      and never into a pause booked for a later day before that day.
 *
 * A service that cannot be asked throws, so the job is tried again; the
 * events stay open until a run reads the service after them.
 */
import type { PaymentMode, SubscriptionPeriod, SubscriptionPeriods, SubscriptionState } from '@adminium/add-on-contracts';
import { isProviderError, sameAmount } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, type Membership, type MembershipPeriod, type MembershipPeriodState, type PayableRef } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { enqueueRecord } from '../payments/record.js';
import type { SubscriptionLookup } from '../payments/subscription-providers.js';
import { enqueueStray, MEMBERSHIPS_SETTLE_JOB } from './settle-job.js';
import { mirrorMember, mirrorNewPeriod, mirrorPeriodState, type MirrorDeps } from './mirror.js';
import { moneyStateOfAttempt } from './money.js';
import { declinedResume } from './pause-rows.js';
import { followMove, readMove } from './price-move.js';
import { servedOut, type Served } from './served.js';
import { isEnding, moveFor, readProviderState, takesLook, type LookReason } from './states.js';
import { amountPlus, entryOf, quantityTimes } from './plans.js';
import { endTurnedAway, tellTurnedAway, turnsAway } from './turned-away.js';

export interface SettleDeps extends MirrorDeps {
  subscriptionFor: (key: string, mode: PaymentMode) => Promise<SubscriptionLookup>;
  enqueue: (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number; runAt?: number }) => Promise<unknown>;
  now?: () => number;
  /** A paid charge of a membership withdrawn from: given back, or owed (`give-back.ts`). */
  withdrawnCharge?: (attemptId: string) => Promise<unknown>;
  /** An app's name as staff know it. */
  appName?: ((connectionId: string, appKey: string) => Promise<string>) | undefined;
}

export type SettleOutcome = { state: 'gone' | 'not-provider' | 'pending' | 'held' } | { state: 'settled'; status: Membership['status']; periods: number };

const PERIOD_PAGES_MAX = 20;

/** The payment service could not be asked: nothing moved, and the job tries again. */
export class ServiceAway extends Error {
  override name = 'ServiceAway';
}

function refOrThrow<T>(answer: T): Exclude<T, { ok: false }> {
  if (isProviderError(answer)) throw new ServiceAway(answer.providerMessage);
  return answer as Exclude<T, { ok: false }>;
}

/** The engine's state for a period the service reports; `due` stands for one not paid yet. */
function periodStateOf(period: SubscriptionPeriod): MembershipPeriodState {
  switch (period.state) {
    case 'paid':
      return 'paid';
    case 'failed':
      return 'failed';
    case 'void':
      return 'void';
    default:
      return 'due';
  }
}

/** The end of what the member paid for: the latest paid period (a fee pays for no time). */
export function paidThroughOf(periods: readonly Pick<MembershipPeriod, 'kind' | 'state' | 'endsAt'>[]): number | null {
  let through: number | null = null;
  for (const period of periods) {
    if (period.kind === 'fee') continue;
    if (period.state !== 'paid' && period.state !== 'disputed') continue;
    through = through === null ? period.endsAt : Math.max(through, period.endsAt);
  }
  return through;
}

/** What the subscription must still be; the first thing that is not, or null. */
export function lookAt(membership: Pick<Membership, 'id' | 'mode' | 'currency' | 'quantity' | 'priceRef' | 'priceAmount'>, state: SubscriptionState): LookReason | null {
  if (state.livemode !== (membership.mode === 'live')) return 'binding';
  if (state.membershipId !== null && state.membershipId !== membership.id) return 'binding';
  if (state.currency !== membership.currency || state.quantity !== membership.quantity) return 'binding';
  if (state.discounted) return 'discounted';
  if (state.foreign) return 'foreign';
  if (membership.priceRef !== null && state.priceRef !== membership.priceRef) return 'price';
  // The same price, charged at another amount from now on: a price a service lets the shop change for everyone on it (a PayPal plan's pricing).
  if (state.unitAmount !== null && !sameAmount(state.unitAmount, membership.priceAmount)) return 'price';
  return null;
}

/** The mapping its settings keep: read in `plans.ts`, named here for the callers that always found it here. */
export { entryOf };

/** One period of the service, written down: meta first (by its ref, once), then the app's row, then its payment. */
async function writePeriod(deps: SettleDeps, entry: MembershipEntry, membership: Membership, period: SubscriptionPeriod, at: number, planKey: string = membership.planKey): Promise<{ look: LookReason | null; paidNow?: boolean }> {
  const repo = membershipsRepo(deps.meta);
  const want = periodStateOf(period);
  let kept =
    (await repo.periodByRef(membership.id, period.periodRef)) ??
    (await repo.addPeriod({ membershipId: membership.id, kind: period.kind, attemptId: null, providerRef: period.periodRef, periodKey: null, amount: period.amount, currency: period.currency, startsAt: period.start, endsAt: period.end, state: 'due' }, at));
  // The app's row, once.
  if (kept.periodKey === null) {
    const key = await mirrorNewPeriod(deps, entry, membership, kept, planKey);
    await repo.movePeriod(kept.id, [kept.state], { periodKey: key }, at);
    kept = (await repo.period(kept.id))!;
  }
  let look: LookReason | null = null;
  if (want === 'paid' && kept.state === 'due') {
    if (period.chargeRef === null) {
      // Paid outside the service, or from a credit balance: paid time, no payment to record.
      await repo.movePeriod(kept.id, ['due'], { state: 'paid', amount: period.amount }, at);
      return { look: 'noMoney', paidNow: period.kind !== 'fee' };
    }
    // A joining fee rides on the first period: the price and the fee are what it was asked for.
    const asked = quantityTimes(membership.priceAmount, membership.quantity);
    if (period.kind === 'period' && !sameAmount(period.amount, period.joiningFee === null ? asked : amountPlus(asked, period.joiningFee))) look = 'amount';
    const attemptId = await paidAttempt(deps, entry.periods.table, membership, kept, period, at);
    await repo.movePeriod(kept.id, ['due'], { state: 'paid', amount: period.amount, attemptId, failureMessage: null }, at);
    await enqueueRecord(deps.enqueue, attemptId);
    return { look, paidNow: period.kind !== 'fee' };
  }
  if (want === 'void' && (kept.state === 'due' || kept.state === 'failed')) {
    await repo.movePeriod(kept.id, [kept.state], { state: 'void' }, at);
    await mirrorPeriodState(deps, entry, membership.connectionId, kept.periodKey!, 'void');
  } else if (want === 'failed' && kept.state === 'due') {
    // A failed charge stays due on the app's row: the service may try again, and a later success pays it.
    await repo.movePeriod(kept.id, ['due'], { state: 'failed', failureMessage: period.failureMessage === null ? null : period.failureMessage.slice(0, 300) }, at);
  } else if (want === 'paid' && (kept.state === 'failed' || kept.state === 'void')) {
    // Paid after all: a retry, or a bank debit confirmed once its membership had ended here. What was taken is written down.
    await repo.movePeriod(kept.id, [kept.state], { state: 'due' }, at);
    return await writePeriod(deps, entry, membership, period, at, planKey);
  }
  return { look };
}


/** The payment attempt a charged period is, made once (by the period's slot) and moved to succeeded. */
async function paidAttempt(deps: SettleDeps, periodsTable: string, membership: Membership, kept: MembershipPeriod, period: SubscriptionPeriod, at: number): Promise<string> {
  const attempts = paymentAttemptsRepo(deps.meta);
  const provider = membership.provider!;
  const found = await attempts.byProviderRef(provider, membership.mode, period.periodRef);
  if (found !== null && found.state !== 'creating') return found.id;
  const payable: PayableRef = { kind: 'profile', connectionId: membership.connectionId, tableName: periodsTable, rowKey: kept.periodKey! };
  let attempt =
    found ??
    (await attempts.create(
      { provider, mode: membership.mode, accountId: null, payable, payableLabel: `Membership ${period.kind}`, amount: period.amount, currency: period.currency, linkId: null, nonce: `mbp:${kept.id}`, createdBy: null, subscription: true },
      at,
    )) ??
    (await attempts.openFor(payable, membership.mode));
  if (attempt === null) throw new Error('No payment attempt could be held for the period.');
  if (attempt.state === 'creating') {
    await attempts.move(attempt.id, 'open', { providerRef: period.periodRef }, at);
    attempt = (await attempts.byId(attempt.id))!;
  }
  if (attempt.state === 'open') {
    await attempts.move(attempt.id, 'succeeded', { paymentRef: period.chargeRef, takenAmount: period.amount, takenCurrency: period.currency, paidWith: period.paidWith, settledAt: period.paidAt ?? at }, at);
  }
  return attempt.id;
}

/** Whether a plan of a fixed number of periods has been paid as often as it says, at a service that does not count them itself (`served.ts`). */
export async function lastPeriodPaid(deps: MirrorDeps, entry: MembershipEntry, membership: Membership, leaving?: boolean): Promise<Served> {
  const price = membership.priceId === null ? null : await membershipsRepo(deps.meta).price(membership.priceId);
  return price === null || price.cyclesEnforced ? 'no' : servedOut(deps, entry, membership, price.maxCycles, leaving);
}

/** Asks the service how one membership stands and writes it down. */
export async function settleMembership(deps: SettleDeps, membershipId: string): Promise<SettleOutcome> {
  const now = deps.now ?? (() => Date.now());
  const repo = membershipsRepo(deps.meta);
  const startedAt = now();
  let membership = await repo.get(membershipId);
  if (membership === null) return { state: 'gone' };
  const done = async <T>(outcome: T): Promise<T> => {
    await repo.eventsDoneFor(membershipId, startedAt, now());
    return outcome;
  };
  if (membership.way !== 'provider' || membership.provider === null) return await done({ state: 'not-provider' as const });
  const settings = await repo.settingsFor(membership);
  const entry = await entryOf(settings);
  if (entry === null || settings === null) {
    await flag(deps, membership, 'mapping', now());
    return await done({ state: 'held' as const });
  }
  const lookup = await deps.subscriptionFor(membership.provider, membership.mode);
  if (!lookup.ok) throw new ServiceAway(lookup.message);
  const service = lookup.provider;

  // 1. Bind, by the sign-up's ref only. Asked again whether its member may join: the service's page stayed open whatever the team decided since.
  let binding = membership.status === 'pending';
  if (membership.subscriptionRef === null) {
    if (membership.signupRef === null) return await done({ state: 'pending' as const });
    const signup = refOrThrow(await service.signupStatus(membership.signupRef));
    if (signup.livemode !== (membership.mode === 'live') || (signup.membershipId !== null && signup.membershipId !== membership.id)) {
      await flag(deps, membership, 'binding', now());
      return await done({ state: 'held' as const });
    }
    if (signup.status === 'open') return await done({ state: 'pending' as const });
    if (signup.status === 'expired') {
      // A join from a no-card trial that was never finished: the trial goes on as it was, to its own end.
      if (membership.status === 'trialing' && membership.trialEndsAt !== null && membership.trialEndsAt > now()) {
        const back = await moveWith(deps, membership, () => ({ way: 'trial', provider: null, signupRef: null, signupExpiresAt: null, trialWithCard: false }), now());
        if (back !== null) await mirrorMember(deps, entry, back);
        return await done({ state: 'settled' as const, status: 'trialing' as const, periods: 0 });
      }
      const ended = await moveWith(deps, membership, () => ({ status: 'ended' }), now());
      if (ended !== null) await mirrorMember(deps, entry, ended);
      return await done({ state: 'settled' as const, status: 'ended' as const, periods: 0 });
    }
    // A subscription another membership holds already is never bound twice.
    const other = await repo.bySubscription(membership.provider, membership.mode, signup.subscriptionRef!);
    if (other !== null && other.id !== membership.id) {
      await flag(deps, membership, 'binding', now());
      return await done({ state: 'held' as const });
    }
    // Paid on its page after it had ended here: there is nothing to bind, so it is stopped and paid back.
    if (membership.status === 'ended') {
      await enqueueStray(deps, membership.provider, membership.mode, { membershipId: membership.id, signupRef: membership.signupRef, subscriptionRef: signup.subscriptionRef });
      return await done({ state: 'settled' as const, status: 'ended' as const, periods: 0 });
    }
    const bound = await moveWith(deps, membership, () => ({ subscriptionRef: signup.subscriptionRef, customerRef: signup.customerRef ?? membership!.customerRef }), now());
    if (bound === null) throw new Error('The membership moved while it was being bound.');
    membership = bound;
    binding = true;
  }

  // 2. Check what the subscription still is.
  let state = refOrThrow(await service.status(membership.subscriptionRef!));
  let look = lookAt(membership, state);
  if (look === 'binding') {
    await flag(deps, membership, look, now());
    return await done({ state: 'held' as const });
  }
  // Never paid for, and its member is no longer let in: stopped at the service, and ended here with nothing opened. What it took is written down below, and goes back.
  if (await turnsAway(deps, entry, membership, now(), binding)) {
    if (state.status !== 'ended') {
      const cancelled = await service.cancel(membership.subscriptionRef!, { at: 'now' });
      if (isProviderError(cancelled) && cancelled.code !== 'SUBSCRIPTION_ENDED') throw new ServiceAway(cancelled.providerMessage);
      state = refOrThrow(await service.status(membership.subscriptionRef!));
    }
    membership = await endTurnedAway(deps, entry, membership, now());
  }
  // A plan change booked for the renewal: the service holds the next plan's price already, and the old plan is in force until a period of the new one is paid.
  const booked = look === 'price' && membership.nextPlanKey !== null ? await repo.priceByRef(membership.provider!, membership.mode, state.priceRef) : null;
  const next = booked !== null && booked.connectionId === membership.connectionId && booked.appKey === membership.appKey && booked.planKey === membership.nextPlanKey ? booked : null;
  if (next !== null) look = null;
  let nextPaid = false;
  // A moved price handed over ahead of its day: the old one is in force, and charged, until a period at the new one is paid (`price-move.ts`).
  const reading = next === null && (look === null || look === 'price') ? await readMove(deps.meta, membership, state) : null;
  if (reading !== null) look = null;
  const moving = reading?.price ?? null;
  const move = moving === null ? null : followMove(membership, moving);

  // 3. Its periods, oldest first.
  let cursor: string | null = null;
  let count = 0;
  let processing = false;
  for (let page = 0; page < PERIOD_PAGES_MAX; page++) {
    const answer: SubscriptionPeriods = refOrThrow(await service.periods(membership.subscriptionRef!, { since: null, cursor }));
    for (const period of answer.periods) {
      if (period.state === 'processing') processing = true;
      if (period.currency !== membership.currency) {
        look ??= 'binding';
        continue;
      }
      // A period of the next plan's amount, paid now: the change has taken.
      const asNext = next !== null && period.kind === 'period' && sameAmount(period.amount, quantityTimes(next.amount, membership.quantity));
      // A difference is the booked plan's, paid for the rest of a period of it; a period at the booked plan's amount is the change taking.
      const forPlan = asNext || (next !== null && period.kind === 'difference') ? next!.planKey : membership.planKey;
      const unit = asNext ? next.amount : moving !== null && move?.isNew(period) === true ? moving.amount : membership.priceAmount;
      const written = await writePeriod(deps, entry, { ...membership, priceAmount: unit }, period, now(), forPlan);
      move?.read(period, written.paidNow === true);
      if (asNext && written.paidNow === true) nextPaid = true;
      // An upgrade at once: its difference paid, the new plan is in force now.
      if (next !== null && period.kind === 'difference' && written.paidNow === true) nextPaid = true;
      look ??= written.look;
      count++;
    }
    if (!answer.more || answer.cursor === null) break;
    cursor = answer.cursor;
  }

  if (membership.withdrawal === 'refused') await tellTurnedAway(deps, membership, processing || (await repo.periodsOf(membership.id)).some((one) => one.attemptId !== null));

  // 4. What each charged period's money became since: given back in full, disputed, or paid again.
  for (const kept of await repo.periodsOf(membership.id)) {
    if (kept.attemptId === null || (kept.state !== 'paid' && kept.state !== 'refunded' && kept.state !== 'disputed')) continue;
    const money = await moneyStateOfAttempt(deps.meta, kept.attemptId);
    // Withdrawn from, or ended by staff with a refund: a charge confirmed since, one whose refund failed, or one disputed is looked at again.
    if ((membership.withdrawal !== null || membership.status === 'ended') && (money === 'paid' || money === 'disputed')) await deps.withdrawnCharge?.(kept.attemptId);
    if (money === null || money === kept.state) continue;
    // When the bank opened the dispute, as the payment half keeps it, for the panel.
    const opened = money === 'disputed' && kept.disputedAt === null ? ((await paymentAttemptsRepo(deps.meta).byId(kept.attemptId))?.dispute?.at ?? now()) : null;
    if (!(await repo.movePeriod(kept.id, [kept.state], { state: money, ...(opened === null ? {} : { disputedAt: opened }) }, now()))) continue;
    if (kept.periodKey === null) continue;
    if (money === 'disputed') await mirrorPeriodState(deps, entry, membership.connectionId, kept.periodKey, 'disputed', 'paid');
    else if (money === 'paid' && kept.state === 'disputed') await mirrorPeriodState(deps, entry, membership.connectionId, kept.periodKey, 'paid', 'disputed');
  }

  // A plan of a fixed number of periods, at a service that keeps no count of its own: the last one paid, it is told to stop there.
  if (state.status === 'active' && !state.cancelAtPeriodEnd && state.cancelAt === null && look !== 'price') {
    // Leaving its plan only where the service holds the next one's price: a change never approved leaves nothing.
    const last = await lastPeriodPaid(deps, entry, membership, next !== null);
    if (last === 'yes') state = refOrThrow(await service.cancel(membership.subscriptionRef!, { at: 'period_end' }));
    // Never ended early on a guess: a person counts. A reason it was marked for before stands.
    else if (last === 'unsure' && !membership.needsLook) look ??= 'periodCount';
  }

  // 5. The status, read by date, then the mirror.
  const written = await repo.periodsOf(membership.id);
  const paidThrough = paidThroughOf(written);
  const firstPaid = written.find((one) => one.kind === 'period' && (one.state === 'paid' || one.state === 'disputed'))?.startsAt ?? null;
  // A pause its card did not end, still paused at the service: behind here, and tried again (`pauses.ts`).
  const stayed = state.status === 'paused' ? await declinedResume(deps.meta, membership) : null;
  const moved = await moveWith(
    deps,
    membership,
    (current) => {
      let reading = readProviderState(state, paidThrough, now(), { startsAt: current.startsAt, trialEndsAt: current.status === 'trialing' || current.status === 'cancelling' ? current.trialEndsAt : null });
      // A bank debit still on its way may yet be paid: no past-due move while one is.
      if (reading.status === 'past_due' && processing && current.status !== 'past_due') reading = { ...reading, status: current.status };
      // A pause booked from paid-through: the service pauses at once, but the member keeps the days paid; the daily job moves it on the day.
      if (reading.status === 'paused' && stayed !== null && current.pauseFrom === null && (current.status === 'past_due' || current.status === 'lapsed')) reading = { ...reading, status: current.status };
      if (reading.status === 'paused' && current.pauseFrom !== null && current.pauseFrom > now()) reading = { ...reading, status: current.status };
      return {
        ...moveFor(current, reading, paidThrough, settings, now()),
        // A cancel taken back at the service itself: the day of its notice goes with it, or a later cancel would end on it.
        ...(current.noticeEnd !== null && isEnding(current) && current.endsOn === null && !isEnding({ status: reading.status, cancelAtPeriodEnd: reading.cancelAtPeriodEnd }) && reading.status !== 'ended' ? { noticeEnd: null } : {}),
        // The service charged the first period on another day than the one kept (a first charge moved in its dashboard, a rehearsal's): it starts when it was paid for.
        ...(current.startsAt !== null && firstPaid !== null && firstPaid < current.startsAt ? { startsAt: firstPaid } : {}),
        ...(nextPaid && next !== null && current.nextPlanKey === next.planKey ? { planKey: next.planKey, priceId: next.id, priceRef: next.priceRef, priceAmount: next.amount, nextPlanKey: null, priceMoveFrom: null } : {}),
        ...(move?.change(current) ?? {}),
        ...(look !== null && takesLook(current, look) ? { needsLook: true, needsLookReason: look } : {}),
      };
    },
    now(),
  );
  if (moved === null) return await done({ state: 'settled' as const, status: membership.status, periods: count });
  await mirrorMember(deps, entry, moved);
  return await done({ state: 'settled' as const, status: moved.status, periods: count });
}

/** A compare-and-set move, read again and tried again while another writer moved it first. Null for an ended one. */
async function moveWith(deps: SettleDeps, membership: Membership, change: (current: Membership) => Parameters<ReturnType<typeof membershipsRepo>['move']>[2], at: number): Promise<Membership | null> {
  const repo = membershipsRepo(deps.meta);
  let current: Membership | null = membership;
  for (let tries = 0; tries < 5 && current !== null; tries++) {
    if (current.status === 'ended') return current;
    const move = change(current);
    if (Object.keys(move).length === 0) return current;
    const moved = await repo.move(current.id, current.version, move, at);
    if (moved !== null) return moved;
    current = await repo.get(current.id);
  }
  return current;
}

async function flag(deps: SettleDeps, membership: Membership, reason: LookReason, at: number): Promise<void> {
  if (!takesLook(membership, reason)) return;
  await moveWith(deps, membership, () => ({ needsLook: true, needsLookReason: reason }), at);
}

const settlePayload = z.object({ membershipId: z.string().min(1) });

/** The settle job: one membership, asked of its service. A service that cannot be asked throws, so it is tried again. */
export function registerMembershipsSettleHandler(registry: JobRegistry, deps: SettleDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_SETTLE_JOB, settlePayload, async (payload) => await settleMembership(deps, payload.membershipId), { internal: true });
}
