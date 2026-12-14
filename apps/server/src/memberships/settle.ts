// SPDX-License-Identifier: AGPL-3.0-only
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
 *      is paid time, recorded nowhere, and flagged.
 *   4. MOVE. The status, read by date (`states.ts`), compare-and-set on the
 *      membership's version; then the app's member row is brought in step.
 *
 * A service that cannot be asked throws, so the job is tried again; the
 * events stay open until a run reads the service after them.
 */
import type { PaymentMode, SubscriptionPeriod, SubscriptionPeriods, SubscriptionState } from '@adminium/add-on-contracts';
import { isProviderError, sameAmount } from '@adminium/add-on-contracts';
import { membershipEntrySchema, type MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, type Membership, type MembershipPeriod, type MembershipPeriodState, type MembershipSettings, type PayableRef } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { enqueueRecord } from '../payments/record.js';
import type { SubscriptionLookup } from '../payments/subscription-providers.js';
import { MEMBERSHIPS_SETTLE_JOB } from './events.js';
import { mirrorMember, mirrorNewPeriod, mirrorPeriodState, type MirrorDeps } from './mirror.js';
import { moveFor, readProviderState, type LookReason } from './states.js';

export interface SettleDeps extends MirrorDeps {
  subscriptionFor: (key: string, mode: PaymentMode) => Promise<SubscriptionLookup>;
  enqueue: (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown>;
  now?: () => number;
}

export type SettleOutcome = { state: 'gone' | 'not-provider' | 'pending' | 'held' } | { state: 'settled'; status: Membership['status']; periods: number };

const PERIOD_PAGES_MAX = 20;

class ServiceAway extends Error {}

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
export function lookAt(membership: Pick<Membership, 'id' | 'mode' | 'currency' | 'quantity' | 'priceRef'>, state: SubscriptionState): LookReason | null {
  if (state.livemode !== (membership.mode === 'live')) return 'binding';
  if (state.membershipId !== null && state.membershipId !== membership.id) return 'binding';
  if (state.currency !== membership.currency || state.quantity !== membership.quantity) return 'binding';
  if (state.discounted) return 'discounted';
  if (state.foreign) return 'foreign';
  if (membership.priceRef !== null && state.priceRef !== membership.priceRef) return 'price';
  return null;
}

async function entryOf(settings: MembershipSettings | null): Promise<MembershipEntry | null> {
  if (settings === null) return null;
  const parsed = membershipEntrySchema.safeParse(settings.mapping);
  return parsed.success ? parsed.data : null;
}

/** One period of the service, written down: meta first (by its ref, once), then the app's row, then its payment. */
async function writePeriod(deps: SettleDeps, entry: MembershipEntry, membership: Membership, period: SubscriptionPeriod, at: number): Promise<{ look: LookReason | null }> {
  const repo = membershipsRepo(deps.meta);
  const want = periodStateOf(period);
  let kept =
    (await repo.periodByRef(membership.id, period.periodRef)) ??
    (await repo.addPeriod({ membershipId: membership.id, kind: period.kind, attemptId: null, providerRef: period.periodRef, periodKey: null, amount: period.amount, currency: period.currency, startsAt: period.start, endsAt: period.end, state: 'due' }, at));
  // The app's row, once.
  if (kept.periodKey === null) {
    const key = await mirrorNewPeriod(deps, entry, membership, kept);
    await repo.movePeriod(kept.id, [kept.state], { periodKey: key }, at);
    kept = (await repo.period(kept.id))!;
  }
  let look: LookReason | null = null;
  if (want === 'paid' && kept.state === 'due') {
    if (period.chargeRef === null) {
      // Paid outside the service, or from a credit balance: paid time, no payment to record.
      await repo.movePeriod(kept.id, ['due'], { state: 'paid', amount: period.amount }, at);
      return { look: 'noMoney' };
    }
    if (period.kind === 'period' && !sameAmount(period.amount, multiplied(membership.priceAmount, membership.quantity))) look = 'amount';
    const attemptId = await paidAttempt(deps, entry.periods.table, membership, kept, period, at);
    await repo.movePeriod(kept.id, ['due'], { state: 'paid', amount: period.amount, attemptId }, at);
    await enqueueRecord(deps.enqueue, attemptId);
    return { look };
  }
  if (want === 'void' && (kept.state === 'due' || kept.state === 'failed')) {
    await repo.movePeriod(kept.id, [kept.state], { state: 'void' }, at);
    await mirrorPeriodState(deps, entry, membership.connectionId, kept.periodKey!, 'void');
  } else if (want === 'failed' && kept.state === 'due') {
    // A failed charge stays due on the app's row: the service may try again, and a later success pays it.
    await repo.movePeriod(kept.id, ['due'], { state: 'failed' }, at);
  } else if (want === 'paid' && kept.state === 'failed') {
    await repo.movePeriod(kept.id, ['failed'], { state: 'due' }, at);
    return await writePeriod(deps, entry, membership, period, at);
  }
  return { look };
}

function multiplied(amount: string, quantity: number): string {
  if (quantity === 1) return amount;
  const [whole = '0', fraction = ''] = amount.split('.');
  const scale = fraction.length;
  const minor = BigInt(whole + fraction) * BigInt(quantity);
  const text = minor.toString().padStart(scale + 1, '0');
  return scale === 0 ? text : `${text.slice(0, -scale)}.${text.slice(-scale)}`;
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

  // 1. Bind, by the sign-up's ref only.
  if (membership.subscriptionRef === null) {
    if (membership.signupRef === null) return await done({ state: 'pending' as const });
    const signup = refOrThrow(await service.signupStatus(membership.signupRef));
    if (signup.livemode !== (membership.mode === 'live') || (signup.membershipId !== null && signup.membershipId !== membership.id)) {
      await flag(deps, membership, 'binding', now());
      return await done({ state: 'held' as const });
    }
    if (signup.status === 'open') return await done({ state: 'pending' as const });
    if (signup.status === 'expired') {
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
    const bound = await moveWith(deps, membership, () => ({ subscriptionRef: signup.subscriptionRef, customerRef: signup.customerRef ?? membership!.customerRef }), now());
    if (bound === null) throw new Error('The membership moved while it was being bound.');
    membership = bound;
  }

  // 2. Check what the subscription still is.
  const state = refOrThrow(await service.status(membership.subscriptionRef!));
  let look = lookAt(membership, state);
  if (look === 'binding') {
    await flag(deps, membership, look, now());
    return await done({ state: 'held' as const });
  }

  // 3. Its periods, oldest first.
  let cursor: string | null = null;
  let count = 0;
  for (let page = 0; page < PERIOD_PAGES_MAX; page++) {
    const answer: SubscriptionPeriods = refOrThrow(await service.periods(membership.subscriptionRef!, { since: null, cursor }));
    for (const period of answer.periods) {
      if (period.currency !== membership.currency) {
        look ??= 'binding';
        continue;
      }
      const written = await writePeriod(deps, entry, membership, period, now());
      look ??= written.look;
      count++;
    }
    if (!answer.more || answer.cursor === null) break;
    cursor = answer.cursor;
  }

  // 4. The status, read by date, then the mirror.
  const paidThrough = paidThroughOf(await repo.periodsOf(membership.id));
  const moved = await moveWith(
    deps,
    membership,
    (current) => {
      const reading = readProviderState(state, paidThrough, now());
      return {
        ...moveFor(current, reading, paidThrough, settings, now()),
        ...(look !== null && (!current.needsLook || current.needsLookReason !== look) ? { needsLook: true, needsLookReason: look } : {}),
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
  if (membership.needsLook && membership.needsLookReason === reason) return;
  await moveWith(deps, membership, () => ({ needsLook: true, needsLookReason: reason }), at);
}

const settlePayload = z.object({ membershipId: z.string().min(1) });

/** The settle job: one membership, asked of its service. A service that cannot be asked throws, so it is tried again. */
export function registerMembershipsSettleHandler(registry: JobRegistry, deps: SettleDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_SETTLE_JOB, settlePayload, async (payload) => await settleMembership(deps, payload.membershipId), { internal: true });
}
