// SPDX-License-Identifier: MIT
/**
 * WHAT A WITHDRAWAL GIVES BACK, whenever the money arrives.
 *
 * A bank debit is confirmed days after it was asked for. A member who withdrew
 * meanwhile was given back what was paid by then, and the debit still at the
 * bank came in later: the money of a contract that no longer stands. So the
 * sum is worked out here once, by the day of the withdrawal, for a charge paid
 * before it and for one paid after, and asked of the payment service as soon
 * as the charge is on record.
 *
 * Where the service refuses, or its refund fails later, the payment is marked
 * "Refund owed" in Payments › Activity and the payment managers are told the
 * sum and the day it is due (14 days after the withdrawal), to pay it another
 * way.
 *
 * Asked by one key a period: run again, by a late webhook or a second try, it
 * gives nothing twice. What staff gave back of the charge for another reason is
 * not that money and is not counted against it, but a charge gives back no more
 * than it still holds: the sum told and the sum asked are both `stillOwed`.
 */
import { compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale, type MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, refundsRepo, sumAmounts, type Membership, type MembershipPause, type MembershipPeriod, type MetaDb, type PaymentAttempt, type RefundRow } from '@adminium/meta';

import type { NotificationPublisher } from '../notifications/notify.js';
import { noticeMoney, tellPaymentManagers } from '../payments/notices.js';
import { REFUND_OWED } from '../payments/refund-moves.js';
import { refundableOf } from '../payments/refunds.js';
import { readPlan } from './link.js';
import { mirrorPeriodState, type MirrorDeps } from './mirror.js';
import { dayText } from './moments.js';
import { entryOf } from './plans.js';

const DAY_MS = 86_400_000;
/** How long the business has to give the money back. */
export const REFUND_DUE_DAYS = 14;

export type GiveBackDeps = MirrorDeps & {
  now?: () => number;
  refund: (attemptId: string, amount: string, key: string) => Promise<boolean>;
  /** An app's name as staff know it. */
  appName?: ((connectionId: string, appKey: string) => Promise<string>) | undefined;
  hub?: NotificationPublisher | undefined;
};

/**
 * What a withdrawal gives back of a period's charge: all of it when the
 * member did not ask to start before the withdrawal period ended, else the
 * unused part, pro rata to the day, in the amount's own decimals.
 */
export function withdrawalRefund(period: { amount: string; startsAt: number; endsAt: number }, earlyStart: boolean, now: number): string {
  if (!earlyStart) return period.amount;
  const [whole = '0', fraction = ''] = period.amount.split('.');
  const minor = BigInt(whole + fraction);
  const span = BigInt(Math.max(1, Math.ceil((period.endsAt - period.startsAt) / DAY_MS)));
  const left = BigInt(Math.max(0, Math.min(Number(span), Math.floor((period.endsAt - now) / DAY_MS))));
  const back = (minor * left) / span;
  const text = back.toString().padStart(fraction.length + 1, '0');
  return fraction.length === 0 ? text : `${text.slice(0, -fraction.length)}.${text.slice(-fraction.length)}`;
}

const isNothing = (amount: string): boolean => /^0+(\.0+)?$/.test(amount);

/** The sum owed back of a period of a membership withdrawn from at `at`; null for nothing. `recorded`: its plan sells recorded content only. */
export function owedBack(membership: Pick<Membership, 'earlyStart'> & { withdrawal: 'contract' | 'renewal' }, period: Pick<MembershipPeriod, 'kind' | 'amount' | 'startsAt' | 'endsAt'>, at: number, recorded: boolean): string | null {
  if (period.kind === 'trial') return null;
  // A renewal withdrawn from gives back that renewal, by the day; what came before it stands.
  if (membership.withdrawal === 'renewal') {
    const amount = period.endsAt <= at || period.kind === 'fee' ? '0' : withdrawalRefund(period, true, at);
    return isNothing(amount) ? null : amount;
  }
  // A joining fee pays for no time, and recorded content never opened was never had: all of it.
  const amount = period.kind === 'fee' || recorded ? period.amount : withdrawalRefund(period, membership.earlyStart, at);
  return isNothing(amount) ? null : amount;
}

/** One key a period: the withdrawal's own refund and a later one of the same charge are the same refund. */
export const giveBackKey = (membership: { withdrawal: 'contract' | 'renewal' }, period: Pick<MembershipPeriod, 'id'>): string => `${membership.withdrawal === 'renewal' ? 'mbc' : 'mbw'}:${period.id}`.padEnd(20, 'x');

const stands = (one: Pick<RefundRow, 'state'>): boolean => one.state !== 'failed' && one.state !== 'cancelled';

/**
 * What of `owed` a charge is still to give back under `key`: what a member is told, and what the service is asked.
 *
 * `given`: it was given already. The refund under the key says so by itself. Where the service refused it and the
 * payment was marked owed after the membership ended (`since`), the refunds staff made from then on are that money.
 * Any other refund of the charge was for something else: it only lowers what the charge still holds.
 */
export async function stillOwed(meta: MetaDb, attempt: PaymentAttempt, key: string, owed: string, since: number | null): Promise<{ given: boolean; amount: string }> {
  const refunds = await refundsRepo(meta).forAttempt(attempt.id);
  const own = refunds.find((one) => one.idempotencyKey === key);
  if (own !== undefined && stands(own)) return { given: true, amount: own.amount };
  const marked = own?.createdAt ?? (attempt.flaggedAt !== null && since !== null && attempt.flaggedAt >= since ? attempt.flaggedAt : null);
  const scale = currencyScale(attempt.takenCurrency ?? attempt.currency);
  const after = marked === null ? '0' : sumAmounts(refunds.filter((one) => one !== own && stands(one) && one.createdAt >= marked).map((one) => one.amount));
  if (compareAmounts(after, owed) !== -1) return { given: true, amount: owed };
  const left = isNothing(after) ? owed : (subtractAmounts(owed, after, scale) ?? owed);
  // Taken, and its amount not on record yet: nothing says less is left.
  if (attempt.takenAmount === null) return { given: false, amount: left };
  const holds = refundableOf(attempt);
  return { given: false, amount: compareAmounts(left, holds) === 1 ? holds : left };
}

/** Asks one charge back, or marks it owed. `amount`: the sum it came to. `waiting`: not on record yet; the record tells it here again. */
export async function giveBack(deps: GiveBackDeps, membership: Membership & { withdrawal: 'contract' | 'renewal' }, period: Pick<MembershipPeriod, 'id'>, attempt: PaymentAttempt, owed: string): Promise<{ outcome: 'asked' | 'covered' | 'owed' | 'waiting'; amount: string }> {
  const key = giveBackKey(membership, period);
  const { given, amount } = await stillOwed(deps.meta, attempt, key, owed, membership.endedAt);
  if (given || isNothing(amount)) return { outcome: 'covered', amount };
  const asked = await deps.refund(attempt.id, amount, key).catch(() => false);
  // Asked, and refused by the service at once or later, stands as a failed refund.
  const made = await refundsRepo(deps.meta).byKey(key);
  if (asked && made?.state !== 'failed' && made?.state !== 'cancelled') return { outcome: 'asked', amount };
  // Taken, and not on record yet: refused only for that, and asked again once it is.
  if (attempt.state !== 'recorded') return { outcome: 'waiting', amount };
  const at = (deps.now ?? Date.now)();
  const currency = attempt.takenCurrency ?? attempt.currency;
  const due = (membership.endedAt ?? at) + REFUND_DUE_DAYS * DAY_MS;
  await markOwed(deps, attempt, `The member withdrew, and the payment service gave nothing back: ${amount} ${currency} is owed to them until ${new Date(due).toISOString().slice(0, 10)}. Refund it another way.`, amount, at);
  const app = deps.appName === undefined ? membership.appKey : await deps.appName(membership.connectionId, membership.appKey).catch(() => membership.appKey);
  await tellPaymentManagers(
    { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
    {
      kind: 'payments.needs-look',
      about: `memberships-refund-owed:${period.id}`,
      urgent: true,
      words: (locale) => ({
        title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' },
        body: { key: 'memberships.refundOwed', fallback: 'A member of {app} withdrew, and the payment service did not give {amount} back. Pay it another way, by bank transfer for one, by {date}.' },
        values: { app, amount: noticeMoney(amount, currency, locale), date: dayText(due, locale, 'UTC') },
      }),
    },
  ).catch(() => 0);
  return { outcome: 'owed', amount };
}

/** Marks a payment "Refund owed" in Payments › Activity, once. */
const markOwed = async (deps: Pick<GiveBackDeps, 'meta'>, attempt: PaymentAttempt, message: string, amount: string, at: number): Promise<void> => {
  if (attempt.problem?.code !== REFUND_OWED) await paymentAttemptsRepo(deps.meta).flagRecorded(attempt.id, { code: REFUND_OWED, message, amount }, at);
};

export type PauseFeeDeps = Pick<GiveBackDeps, 'meta' | 'now' | 'appName' | 'hub'> & { refund?: GiveBackDeps['refund'] | undefined };

/**
 * The fee of a pause that never began, given back. Where the service refuses,
 * or nobody can ask it, it is owed as a withdrawal's money is: marked on its
 * payment, and told to the payment managers. A fee taken by hand (`attemptId`
 * null) has no payment to refund: they are told to give it back by hand.
 */
export async function givePauseFeeBack(deps: PauseFeeDeps, membership: Pick<Membership, 'connectionId' | 'appKey'>, pause: Pick<MembershipPause, 'id' | 'fee' | 'currency'>, attemptId: string | null): Promise<'nothing' | 'asked' | 'owed'> {
  if (pause.fee === null || isNothing(pause.fee)) return 'nothing';
  const attempt = attemptId === null ? null : await paymentAttemptsRepo(deps.meta).byId(attemptId);
  // One key a payment: a fee paid twice is given back twice.
  const key = `mbu:${attempt?.id ?? pause.id}`.padEnd(20, 'x');
  if (attempt !== null && deps.refund !== undefined) {
    const asked = await deps.refund(attempt.id, pause.fee, key).catch(() => false);
    const made = await refundsRepo(deps.meta).byKey(key);
    if (asked && made?.state !== 'failed' && made?.state !== 'cancelled') return 'asked';
  }
  const at = (deps.now ?? Date.now)();
  const currency = attempt?.takenCurrency ?? attempt?.currency ?? pause.currency;
  const amount = pause.fee;
  if (attempt !== null) await markOwed(deps, attempt, `A pause was taken back before it began, and the payment service did not give its fee of ${amount} ${currency} back. Refund it another way.`, amount, at);
  const app = deps.appName === undefined ? membership.appKey : await deps.appName(membership.connectionId, membership.appKey).catch(() => membership.appKey);
  await tellPaymentManagers(
    { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
    {
      kind: 'payments.needs-look',
      about: `memberships-pause-fee-owed:${attempt?.id ?? pause.id}`,
      urgent: true,
      words: (locale) => ({
        title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' },
        body:
          attempt === null
            ? { key: 'memberships.pauseFeeByHand', fallback: 'A pause at {app} was taken back before it began. Its fee of {amount} was taken by hand: give it back the same way.' }
            : { key: 'memberships.pauseFeeOwed', fallback: 'A pause at {app} was taken back before it began, and the payment service did not give its fee of {amount} back. Pay it another way, by bank transfer for one.' },
        values: { app, amount: noticeMoney(amount, currency, locale) },
      }),
    },
  ).catch(() => 0);
  return 'owed';
}

const isWithdrawn = (membership: Membership): membership is Membership & { withdrawal: 'contract' | 'renewal' } => membership.status === 'ended' && membership.withdrawal !== null;

/**
 * A charge now on record: one of a membership withdrawn from is given back.
 * A pay link's period, voided by the withdrawal while its bank debit was on its
 * way, is paid after all, and given back the same.
 */
export async function withdrawnChargePaid(deps: GiveBackDeps, attemptId: string): Promise<'not-ours' | 'nothing' | Awaited<ReturnType<typeof giveBack>>['outcome']> {
  const repo = membershipsRepo(deps.meta);
  const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  if (attempt === null || attempt.payable.kind !== 'profile' || attempt.payable.connectionId === null) return 'not-ours';
  const own = await repo.periodByAttempt(attempt.id);
  for (const period of own === null ? await repo.periodsByKey(attempt.payable.rowKey) : [own]) {
    const membership = await repo.get(period.membershipId);
    if (membership === null || membership.connectionId !== attempt.payable.connectionId || !isWithdrawn(membership)) continue;
    const entry: MembershipEntry | null = await entryOf(await repo.settingsFor(membership));
    if (entry === null || entry.periods.table !== attempt.payable.tableName) continue;
    if (period.attemptId === null && (await repo.movePeriod(period.id, ['due', 'void'], { state: 'paid', attemptId: attempt.id }, (deps.now ?? Date.now)())) && period.periodKey !== null) {
      await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'paid');
    }
    const recorded = entry.plans.content != null && (await readPlan(deps, entry, membership, membership.planKey))?.recorded === true;
    const amount = owedBack(membership, period, membership.endedAt ?? membership.updatedAt, recorded);
    return amount === null ? 'nothing' : (await giveBack(deps, membership, period, attempt, amount)).outcome;
  }
  return 'not-ours';
}
