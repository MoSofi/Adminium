// SPDX-License-Identifier: MIT
/**
 * WHAT A WITHDRAWAL, OR AN END BY NOTICE, GIVES BACK, whenever the money
 * arrives.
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
 * A membership ended by its member's notice (`notice-end.ts`) owes the days paid
 * for after that end the same way: counted from the day of the notice, however
 * late the run or the money came. What was paid by hand has no service to ask:
 * the payment managers are told to give it back by hand.
 *
 * Asked by one key a period, and never while refunds that stand cover the sum:
 * run again, by a late webhook or a second try, it gives nothing twice.
 */
import { compareAmounts } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, refundsRepo, sumAmounts, type Membership, type MembershipPause, type MembershipPeriod, type MembershipWithdrawal, type PaymentAttempt } from '@adminium/meta';

import type { NotificationPublisher } from '../notifications/notify.js';
import { noticeMoney, tellPaymentManagers } from '../payments/notices.js';
import { REFUND_OWED } from '../payments/refund-moves.js';
import { readPlan } from './link.js';
import { mirrorPeriodState, type MirrorDeps } from './mirror.js';
import { dayText } from './moments.js';
import { pastNotice } from './notice-end.js';
import { amountPlus, entryOf } from './plans.js';
import { appZone } from './terms.js';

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

type Withdrawn = Membership & { withdrawal: MembershipWithdrawal };

/**
 * The sum owed back of a period of a membership withdrawn from at `at`, or ended by a notice then; null for nothing.
 * `recorded`: its plan sells recorded content only. `zone`: the app's clock, by which a notice's days are counted.
 */
export function owedBack(membership: Pick<Membership, 'earlyStart'> & { withdrawal: MembershipWithdrawal }, period: Pick<MembershipPeriod, 'kind' | 'amount' | 'startsAt' | 'endsAt'>, at: number, recorded: boolean, zone = 'UTC'): string | null {
  if (period.kind === 'trial') return null;
  if (membership.withdrawal === 'notice') {
    const amount = pastNotice(period, at, zone);
    return isNothing(amount) ? null : amount;
  }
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
export const giveBackKey = (membership: { withdrawal: MembershipWithdrawal }, period: Pick<MembershipPeriod, 'id'>): string => `${KEYS[membership.withdrawal]}:${period.id}`.padEnd(20, 'x');
const KEYS: Readonly<Record<MembershipWithdrawal, string>> = { contract: 'mbw', renewal: 'mbc', notice: 'mbe' };

/** Why the money of such a key goes back, as the refund keeps it. */
export const giveBackNote = (key: string): string => (key.startsWith(`${KEYS.notice}:`) ? 'Ended by notice: what was paid for after the end.' : 'Withdrawn within the legal period.');

/** Asks one charge back, or marks it owed. `waiting`: not on record yet; the record tells it here again. */
export async function giveBack(deps: GiveBackDeps, membership: Withdrawn, period: Pick<MembershipPeriod, 'id'>, attempt: PaymentAttempt, amount: string): Promise<'asked' | 'covered' | 'owed' | 'waiting'> {
  const standing = async () => sumAmounts((await refundsRepo(deps.meta).forAttempt(attempt.id)).filter((one) => one.state !== 'failed' && one.state !== 'cancelled').map((one) => one.amount));
  if (compareAmounts(await standing(), amount) !== -1) return 'covered';
  const key = giveBackKey(membership, period);
  const asked = await deps.refund(attempt.id, amount, key).catch(() => false);
  // Asked, and refused by the service at once or later, stands as a failed refund.
  const made = await refundsRepo(deps.meta).byKey(key);
  if (asked && made?.state !== 'failed' && made?.state !== 'cancelled') return 'asked';
  // Taken, and not on record yet: refused only for that, and asked again once it is.
  if (attempt.state !== 'recorded') return 'waiting';
  const at = (deps.now ?? Date.now)();
  const currency = attempt.takenCurrency ?? attempt.currency;
  const due = (membership.endedAt ?? at) + REFUND_DUE_DAYS * DAY_MS;
  const notice = membership.withdrawal === 'notice';
  await markOwed(deps, attempt, `${notice ? 'The membership ended by notice' : 'The member withdrew'}, and the payment service gave nothing back: ${amount} ${currency} is owed to them until ${new Date(due).toISOString().slice(0, 10)}. Refund it another way.`, amount, at);
  const app = deps.appName === undefined ? membership.appKey : await deps.appName(membership.connectionId, membership.appKey).catch(() => membership.appKey);
  await tellPaymentManagers(
    { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
    {
      kind: 'payments.needs-look',
      about: `memberships-refund-owed:${period.id}`,
      urgent: true,
      words: (locale) => ({
        title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' },
        body: notice
          ? { key: 'memberships.noticeOwed', fallback: 'A membership of {app} ended by notice, and the payment service did not give {amount} back for the time after it. Pay it another way, by bank transfer for one, by {date}.' }
          : { key: 'memberships.refundOwed', fallback: 'A member of {app} withdrew, and the payment service did not give {amount} back. Pay it another way, by bank transfer for one, by {date}.' },
        values: { app, amount: noticeMoney(amount, currency, locale), date: dayText(due, locale, 'UTC') },
      }),
    },
  ).catch(() => 0);
  return 'owed';
}

/** Marks a payment "Refund owed" in Payments › Activity, once. */
const markOwed = async (deps: Pick<GiveBackDeps, 'meta'>, attempt: PaymentAttempt, message: string, amount: string, at: number): Promise<void> => {
  if (attempt.problem?.code !== REFUND_OWED) await paymentAttemptsRepo(deps.meta).flagRecorded(attempt.id, { code: REFUND_OWED, message, amount }, at);
};

/** What was paid by hand for the time after a notice: no service to ask, so the payment managers give it back by hand. */
async function tellByHand(deps: GiveBackDeps, membership: Membership, period: Pick<MembershipPeriod, 'id'>, amount: string): Promise<void> {
  const at = (deps.now ?? Date.now)();
  const app = deps.appName === undefined ? membership.appKey : await deps.appName(membership.connectionId, membership.appKey).catch(() => membership.appKey);
  await tellPaymentManagers(
    { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
    {
      kind: 'payments.needs-look',
      about: `memberships-refund-owed:${period.id}`,
      urgent: true,
      words: (locale) => ({
        title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' },
        body: { key: 'memberships.noticeByHand', fallback: 'A membership of {app} ended by notice. {amount} was paid by hand for the time after it: give it back the same way, by {date}.' },
        values: { app, amount: noticeMoney(amount, membership.currency, locale), date: dayText((membership.endedAt ?? at) + REFUND_DUE_DAYS * DAY_MS, locale, 'UTC') },
      }),
    },
  );
}

/**
 * What is paid for after the end of a notice, given back, once: the sum the
 * member gets by itself. The mark that it was seen to is made last, so a server
 * stopped in between does it again (`daily.ts`), and no period twice: one key
 * a refund, and one notice a period paid by hand.
 */
export async function giveNoticeBack(deps: GiveBackDeps, membership: Membership): Promise<string | null> {
  if (membership.status !== 'ended' || membership.withdrawal !== 'notice' || membership.noticeEnd === null) return null;
  const gone: Withdrawn = { ...membership, withdrawal: 'notice' };
  const repo = membershipsRepo(deps.meta);
  const zone = await appZone(deps.meta, membership.connectionId);
  let back = '0';
  for (const period of await repo.periodsOf(membership.id)) {
    if (period.state !== 'paid') continue;
    const amount = owedBack(gone, period, membership.noticeEnd, false, zone);
    if (amount === null) continue;
    const attempt = period.attemptId === null ? null : await paymentAttemptsRepo(deps.meta).byId(period.attemptId);
    if (attempt === null) await tellByHand(deps, gone, period, amount);
    else await giveBack(deps, gone, period, attempt, amount);
    back = amountPlus(back, amount);
  }
  await repo.takeNotice(membership.id, 'notice-refund', membership.noticeEnd, (deps.now ?? Date.now)());
  return isNothing(back) ? null : back;
}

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

const isWithdrawn = (membership: Membership): membership is Withdrawn => membership.status === 'ended' && membership.withdrawal !== null;

/**
 * A charge now on record: one of a membership withdrawn from is given back, and
 * one of a membership ended by notice for the days after it.
 * A pay link's period, voided by the withdrawal while its bank debit was on its
 * way, is paid after all, and given back the same.
 */
export async function withdrawnChargePaid(deps: GiveBackDeps, attemptId: string): Promise<'not-ours' | 'nothing' | Awaited<ReturnType<typeof giveBack>>> {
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
    const at = (membership.withdrawal === 'notice' ? membership.noticeEnd : null) ?? membership.endedAt ?? membership.updatedAt;
    const amount = owedBack(membership, period, at, recorded, await appZone(deps.meta, membership.connectionId));
    return amount === null ? 'nothing' : giveBack(deps, membership, period, attempt, amount);
  }
  return 'not-ours';
}
