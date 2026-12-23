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
 * "Refund owed" in Payments › Activity, with the service's own reason, and the
 * payment managers are told the sum and the day it is due (14 days after the
 * withdrawal), to pay it another way.
 *
 * A membership ended by its member's notice (`notice-end.ts`) owes the days paid
 * for after that end the same way: counted from the day of the notice, however
 * late the run or the money came. What was paid by hand has no service to ask:
 * the payment managers are told to give it back by hand.
 *
 * Somebody the app no longer lets in who paid all the same
 * (`turned-away.ts`) is owed all of it.
 *
 * What staff give back when they end a membership goes the same way, with a
 * key of its own and no day (`giveBackAtEnd`).
 *
 * Asked by one key a period: run again, by a late webhook or a second try, it
 * gives nothing twice. What staff gave back of the charge for another reason is
 * not that money and is not counted against it, but a charge gives back no more
 * than it still holds: the sum told and the sum asked are both `stillOwed`.
 *
 * Once a payment is marked "Refund owed", the service is never asked by itself
 * again, checked or not: staff were told to pay it another way, and may have
 * done so without a word here. Only the sum of the mark is kept right.
 *
 * While a dispute on the charge is open, nothing is asked, marked or told: won,
 * the service is asked; lost, what the bank gave back counts. A refusal is read
 * as that only from the dispute on record: any other refusal is marked. Lost,
 * and the bank's return not written down yet, is waited for, three days at
 * most: it may be this very money. The hourly run looks again at both. What
 * staff give back as they end a membership is written down nowhere but in its
 * refund: with none made, nobody would look again, so it is marked at once.
 */
import { compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale, type MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, refundsRepo, sumAmounts, type Membership, type MembershipPause, type MembershipPeriod, type MembershipWithdrawal, type MetaDb, type PaymentAttempt, type RefundRow } from '@adminium/meta';

import type { NotificationPublisher } from '../notifications/notify.js';
import { noticeMoney, tellPaymentManagers, testOwedWords } from '../payments/notices.js';
import { REFUND_OWED } from '../payments/refund-moves.js';
import { asAttemptWriter, inTurn, refundableOf, SUM_CHANGED, type StillToGive } from '../payments/refunds.js';
import { readPlan } from './link.js';
import { mirrorPeriodState, type MirrorDeps } from './mirror.js';
import { dayText } from './moments.js';
import { pastNotice } from './notice-end.js';
import { amountPlus, entryOf } from './plans.js';
import { appZone } from './terms.js';

const DAY_MS = 86_400_000;
/** How long the business has to give the money back. */
export const REFUND_DUE_DAYS = 14;
/** How long an open dispute is waited for. One nobody told the end of by then is a person's to look at: what is owed is marked. */
export const DISPUTE_WAIT_MS = 120 * DAY_MS;

export type GiveBackDeps = MirrorDeps & {
  now?: () => number;
  /** `still`: whether the amount is still the one to give, asked again where it is held. */
  refund: (attemptId: string, amount: string, key: string, still?: StillToGive) => Promise<boolean>;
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
  // Never let in: nothing was given for it.
  if (membership.withdrawal === 'refused') return isNothing(period.amount) ? null : period.amount;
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
const KEYS: Readonly<Record<MembershipWithdrawal, string>> = { contract: 'mbw', renewal: 'mbc', notice: 'mbe', refused: 'mbf' };

/** Why the money of such a key goes back, as the refund keeps it. */
export const giveBackNote = (key: string): string => (key.startsWith(`${KEYS.notice}:`) ? 'Ended by notice: what was paid for after the end.' : key.startsWith(`${KEYS.refused}:`) ? 'Paid by somebody who is no longer let in.' : 'Withdrawn within the legal period.');

const stands = (one: Pick<RefundRow, 'state'>): boolean => one.state !== 'failed' && one.state !== 'cancelled';

const smaller = (a: string, b: string): string => (compareAmounts(a, b) === 1 ? b : a);

/** A sum in the places its currency is written in: `sumAmounts` leaves out the zeros at the end. */
const written = (amounts: readonly string[], currency: string): string => subtractAmounts(sumAmounts(amounts), '0', currencyScale(currency)) ?? sumAmounts(amounts);

/** Whether a charge was not on record yet, or disputed, at `at`: the service could not be asked for it then. A dispute opened since kept it from being asked where it never was. */
const outOfReach = (attempt: PaymentAttempt, at: number, asked: boolean): boolean =>
  attempt.recordedAt === null || attempt.recordedAt > at || (attempt.dispute !== null && (!asked || attempt.dispute.at <= at) && (attempt.dispute.closedAt === null || attempt.dispute.closedAt > at));

/** The mark a withdrawal of `since` left on its payment, with its sum; null for none, or one set for something else. */
const markOf = (attempt: PaymentAttempt, since: number | null): { amount: string; at: number } | null =>
  attempt.problem?.code === REFUND_OWED && attempt.problem.amount !== undefined && attempt.flaggedAt !== null && since !== null && attempt.flaggedAt >= since ? { amount: attempt.problem.amount, at: attempt.flaggedAt } : null;

/**
 * What of `owed` a charge is still to give back under `key`: what a member is told, and what the service is asked.
 *
 * `given`: it was given already, `amount` then what came back. A refund of the charge counts as that money when it
 * is the one under the key; when staff made it after the payment was marked owed, or after the refund under the key
 * failed; and for a charge out of reach at the end (`since`), when staff made it after that end. Any other was for
 * something else: it only lowers what the charge still holds. Where one of those fails later, what the refund under
 * the key could not ask for then is still owed.
 *
 * `asks`: the service may be asked for it. Not once it refused, nor once the payment was marked owed.
 *
 * `asOf`: as it stood then, by the refunds made before it.
 */
export async function stillOwed(meta: MetaDb, attempt: PaymentAttempt, key: string, owed: string, since: number | null, asOf: number | null = null): Promise<{ given: boolean; amount: string; asks: boolean }> {
  const refunds = (await refundsRepo(meta).forAttempt(attempt.id)).filter((one) => asOf === null || one.createdAt < asOf);
  const scale = currencyScale(attempt.takenCurrency ?? attempt.currency);
  const own = refunds.find((one) => one.idempotencyKey === key) ?? null;
  // A row of the app's own refused because the sum had changed held nothing, so it frees nothing.
  const others = refunds.filter((one) => one !== own && one.failureMessage !== SUM_CHANGED);
  const less = (from: string, what: string): string => subtractAmounts(from, what, scale) ?? '0';
  const flagged = attempt.flaggedAt !== null && since !== null && attempt.flaggedAt >= since ? attempt.flaggedAt : null;
  let left = owed;
  let from: number | null;
  if (own !== null && stands(own)) {
    const freed = others.filter((one) => !stands(one) && one.createdAt <= own.createdAt && one.updatedAt >= own.createdAt);
    left = freed.length === 0 ? '0' : smaller(less(owed, own.amount), written(freed.map((one) => one.amount), attempt.takenCurrency ?? attempt.currency));
    from = freed.length === 0 ? null : Math.min(...freed.map((one) => one.updatedAt));
  } else if (since !== null && outOfReach(attempt, since, own !== null)) from = since;
  else from = own === null ? flagged : Math.min(own.updatedAt, flagged ?? own.updatedAt);
  const back = from === null ? [] : others.filter((one) => one.createdAt >= from);
  left = less(left, sumAmounts(back.filter(stands).map((one) => one.amount)));
  // Taken, and its amount not on record yet: nothing says less is left.
  const holds = attempt.takenAmount === null ? left : asOf === null ? refundableOf(attempt) : less(attempt.takenAmount, sumAmounts(refunds.filter(stands).map((one) => one.amount)));
  const amount = smaller(left, holds);
  if (own !== null && stands(own) && !(compareAmounts(amount, '0') === 1)) return { given: true, amount: own.amount, asks: false };
  if (compareAmounts(left, '0') !== 1) return { given: true, amount: owed, asks: false };
  // Marked, or marked until staff gave something back towards it.
  const marked = attempt.problem?.code === REFUND_OWED || (flagged !== null && others.some((one) => one.createdAt >= flagged));
  return { given: false, amount, asks: own === null && !marked };
}

/**
 * What a notice ending at `end` gives back of all that is paid, null for nothing: told beforehand, and given on the day
 * by {@link giveNoticeBack}. A charge in dispute is the bank's to decide; what was paid by hand goes back by hand, whole.
 * `asOf`: as it stood then.
 */
export async function noticeSum(meta: MetaDb, periods: readonly MembershipPeriod[], end: number | null, zone: string, asOf: number | null = null): Promise<string | null> {
  if (end === null) return null;
  let sum = '0';
  for (const period of periods) {
    if (period.state !== 'paid') continue;
    const owed = pastNotice(period, end, zone);
    if (isNothing(owed)) continue;
    const attempt = period.attemptId === null ? null : await paymentAttemptsRepo(meta).byId(period.attemptId);
    sum = amountPlus(sum, attempt === null ? owed : (await stillOwed(meta, attempt, giveBackKey({ withdrawal: 'notice' }, period), owed, null, asOf)).amount);
  }
  return isNothing(sum) ? null : sum;
}

/** `refused`: the service was asked and gave nothing back; `reason` then what it said, if anything. */
export type GivenBack = { outcome: 'asked' | 'covered' | 'owed' | 'waiting'; amount: string; refused: boolean; reason: string | null };

/** Whether the money is owed as things stand: marked so, or refused and marked once the charge is on record. */
export const isOwed = (back: GivenBack): boolean => back.outcome === 'owed' || (back.outcome === 'waiting' && back.refused && !isNothing(back.amount));

/** What a sum is given back for: the key it is asked by, and the words where it is owed. */
interface GiveBackFor {
  key: string;
  /** The day it is due by, where the law names one. */
  due: number | null;
  /** Looked at again by itself, also where no refund was made of it: it can wait for a dispute. */
  waits: boolean;
  /** The mark's sentence, for the record. */
  mark: (sum: string) => string;
  body: { key: string; fallback: string };
}

const WITHDREW = {
  why: 'The member withdrew',
  body: { key: 'memberships.refundOwed', fallback: 'A member of {app} withdrew, and the payment service did not give {amount} back. Pay it another way, by bank transfer for one, by {date}.' },
};
/** What the payment and its managers are told of money the service did not give back, by why it is owed. */
const OWED: Readonly<Record<MembershipWithdrawal, { why: string; body: { key: string; fallback: string } }>> = {
  contract: WITHDREW,
  renewal: WITHDREW,
  notice: {
    why: 'The membership ended by notice',
    body: { key: 'memberships.noticeOwed', fallback: 'A membership of {app} ended by notice, and the payment service did not give {amount} back for the time after it. Pay it another way, by bank transfer for one, by {date}.' },
  },
  refused: {
    why: 'Paid by somebody who is no longer let in',
    body: { key: 'memberships.refusedOwed', fallback: 'Somebody {app} no longer lets in paid for a membership, and the payment service did not give {amount} back. Pay it another way, by bank transfer for one, by {date}.' },
  },
};

const forWithdrawal = (membership: Withdrawn, period: Pick<MembershipPeriod, 'id'>, at: number): GiveBackFor => {
  const due = (membership.endedAt ?? at) + REFUND_DUE_DAYS * DAY_MS;
  const { why, body } = OWED[membership.withdrawal];
  return {
    key: giveBackKey(membership, period),
    due,
    waits: true,
    mark: (sum) => `${why}, and the payment service gave nothing back: ${sum} is owed to them until ${new Date(due).toISOString().slice(0, 10)}. Refund it another way.`,
    body,
  };
};

/** One key a period: what staff gave back of it when they ended the membership. */
const endedKey = (period: Pick<MembershipPeriod, 'id'>): string => `mbn:${period.id}`.padEnd(20, 'x');

const forEnd = (period: Pick<MembershipPeriod, 'id'>): GiveBackFor => ({
  key: endedKey(period),
  due: null,
  waits: false,
  mark: (sum) => `The membership was ended with a refund, and the payment service gave nothing back: ${sum} is owed to the member. Refund it again later, or another way.`,
  body: { key: 'memberships.refundOwedEnded', fallback: 'A membership of {app} was ended with a refund, and the payment service did not give {amount} back. Refund it again later in Payments, or pay it another way.' },
});

/** How long a payment service sends an event again that nobody took. */
const EVENT_AGAIN_MS = 3 * DAY_MS;

/** Whether what the bank gave back of a dispute not won is still to be written down (`disputeEvent`): asked for before, it would go back twice. */
async function bankMayStillSay(meta: MetaDb, attempt: PaymentAttempt, at: number): Promise<boolean> {
  const dispute = attempt.dispute;
  if (dispute === null || dispute.closedAt === null || dispute.outcome === 'won' || at - dispute.closedAt >= EVENT_AGAIN_MS) return false;
  return !(await refundsRepo(meta).forAttempt(attempt.id)).some((one) => one.source === 'dispute' && one.createdAt >= dispute.at);
}

/** How long the managers may still be told of a mark: "told once" is not kept for ever, and an old mark is no news. */
const TELL_WITHIN_MS = 30 * DAY_MS;

const turns = new Map<string, Promise<unknown>>();

/**
 * Asks one charge back, or marks it owed. `amount`: the sum it came to. `waiting`: not on record yet, or disputed;
 * told here again once it is, or once the dispute is decided (`periodMoneyMoved`). One look at a charge at a time.
 */
export function giveBack(deps: GiveBackDeps, membership: Withdrawn, period: Pick<MembershipPeriod, 'id'>, attempt: Pick<PaymentAttempt, 'id'>, owed: string): Promise<GivenBack> {
  return inTurn(turns, attempt.id, () => giveBackNow(deps, membership, period, attempt.id, owed, forWithdrawal(membership, period, (deps.now ?? Date.now)())));
}

/** What staff give back of a charge as they end its membership, asked or marked owed as a withdrawal's money is. */
export function giveBackAtEnd(deps: GiveBackDeps, membership: Membership, period: Pick<MembershipPeriod, 'id'>, attempt: Pick<PaymentAttempt, 'id'>, amount: string): Promise<GivenBack> {
  return inTurn(turns, attempt.id, () => giveBackNow(deps, membership, period, attempt.id, amount, forEnd(period)));
}

async function giveBackNow(deps: GiveBackDeps, membership: Membership, period: Pick<MembershipPeriod, 'id'>, attemptId: string, owed: string, what: GiveBackFor): Promise<GivenBack> {
  const { key } = what;
  const since = membership.endedAt;
  const at = (deps.now ?? Date.now)();
  let refused: string | null = null;
  for (;;) {
    // Looked at and marked while nobody else writes a refund of it, here or in another process.
    const look = await asAttemptWriter(deps.meta, attemptId, async (held, attempt): Promise<(GivenBack & { mode: Membership['mode']; currency: string; corrected: boolean; markedAt: number; quiet: boolean }) | { ask: string }> => {
      const currency = attempt.takenCurrency ?? attempt.currency;
      const own = await refundsRepo(held).byKey(key);
      const failed = own !== null && !stands(own);
      const reason = failed ? own.failureMessage : null;
      const says = (outcome: GivenBack['outcome'], amount: string, corrected = false, markedAt = at, quiet = false) => ({ outcome, amount, mode: attempt.mode, currency, corrected, markedAt, quiet, refused: failed || refused !== null, reason });
      // The bank holds it while a dispute is open: given back neither by the service nor by hand until it is decided.
      const again = what.waits || own !== null;
      if (again && attempt.dispute?.state === 'open' && at - attempt.dispute.at < DISPUTE_WAIT_MS) return says('waiting', '0');
      const attempts = paymentAttemptsRepo(held);
      const { given, amount, asks } = await stillOwed(held, attempt, key, owed, since);
      const mark = markOf(attempt, since);
      if (given || isNothing(amount)) {
        if (mark !== null) await attempts.flagRecorded(attemptId, null, at, REFUND_OWED);
        return says('covered', amount);
      }
      // Decided, and what the bank gave back is not written down yet: it may be this very money. The hourly run looks again.
      if (again && mark === null && (await bankMayStillSay(held, attempt, at))) return says('waiting', '0');
      if (asks && (refused === null || compareAmounts(amount, refused) !== 0)) return { ask: amount };
      // Taken, and not on record yet: refused only for that, and asked again once it is.
      if (attempt.state !== 'recorded') return says('waiting', amount);
      const message = what.mark(`${amount} ${currency}`);
      const why = reason === null ? {} : { reason };
      if (attempt.problem?.code !== REFUND_OWED) await attempts.flagRecorded(attemptId, { code: REFUND_OWED, message, amount, ...why }, at);
      else if (mark !== null) {
        // The sum of a mark is counted from the day it was set: what staff gave back since is a part of it.
        const total = written([amount, ...(await refundsRepo(held).forAttempt(attemptId)).filter((one) => one.idempotencyKey !== key && stands(one) && one.createdAt >= mark.at).map((one) => one.amount)], currency);
        const corrected = compareAmounts(total, mark.amount) !== 0;
        if (corrected || attempt.problem.message !== message || (reason !== null && attempt.problem.reason !== reason)) await attempts.flagRecorded(attemptId, { code: REFUND_OWED, message, amount: total, ...why }, at, undefined, mark.at);
        // Checked by a person, or told long ago: only another sum is news.
        return says('owed', amount, corrected, corrected ? at : mark.at, !corrected && (attempt.check !== null || at - mark.at > TELL_WITHIN_MS));
      }
      return says('owed', amount);
    });
    if (look === null) return { outcome: 'covered', amount: '0', refused: false, reason: null };
    if ('ask' in look) {
      // Another refund of the charge may land between this look and the hold: the sum is worked out once more there, and looked at again where it is another.
      const still: StillToGive = async (held, attempt, amount) => {
        const now = await stillOwed(held, attempt, key, owed, since);
        return !now.given && now.asks && compareAmounts(now.amount, amount) === 0;
      };
      const asked = await deps.refund(attemptId, look.ask, key, still).catch(() => false);
      // Asked, and refused by the service at once or later, stands as a failed refund. One that stands is the refund, whoever asked it first.
      const made = await refundsRepo(deps.meta).byKey(key);
      if (made === null ? asked : stands(made)) return { outcome: 'asked', amount: made?.amount ?? look.ask, refused: false, reason: null };
      refused = look.ask;
      continue;
    }
    if (look.outcome === 'owed' && !look.quiet) await tellOwed(deps, membership, period, { ...look, attemptId }, what, at);
    return { outcome: look.outcome, amount: look.amount, refused: look.refused, reason: look.reason };
  }
}

/** The payment managers are told the sum, why, and the day it is due, once; again when the sum turns out to be another. */
async function tellOwed(deps: GiveBackDeps, membership: Membership, period: Pick<MembershipPeriod, 'id'>, owes: { attemptId: string; amount: string; mode: Membership['mode']; currency: string; corrected: boolean; markedAt: number; reason: string | null }, what: Pick<GiveBackFor, 'body' | 'due'>, at: number): Promise<void> {
  const app = deps.appName === undefined ? membership.appKey : await deps.appName(membership.connectionId, membership.appKey).catch(() => membership.appKey);
  await tellPaymentManagers(
    { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
    {
      kind: 'payments.needs-look',
      about: `memberships-refund-owed:${period.id}${owes.corrected ? `:${owes.amount}` : ''}`,
      mark: { attemptId: owes.attemptId, at: owes.markedAt },
      urgent: owes.mode === 'live',
      words: (locale) =>
        owes.mode !== 'live'
          ? testOwedWords(app, noticeMoney(owes.amount, owes.currency, locale), owes.reason)
          : {
              title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' },
              body: what.body,
              values: { app, amount: noticeMoney(owes.amount, owes.currency, locale), ...(what.due === null ? {} : { date: dayText(what.due, locale, 'UTC') }) },
              said: owes.reason,
            },
    },
  ).catch(() => 0);
}

/** Marks a payment "Refund owed" in Payments › Activity, once. */
const markOwed = async (deps: Pick<GiveBackDeps, 'meta'>, attempt: PaymentAttempt, message: string, amount: string, at: number, reason: string | null): Promise<void> => {
  if (attempt.problem?.code !== REFUND_OWED) await paymentAttemptsRepo(deps.meta).flagRecorded(attempt.id, { code: REFUND_OWED, message, amount, ...(reason === null ? {} : { reason }) }, at);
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
      urgent: membership.mode === 'live',
      words: (locale) =>
        membership.mode !== 'live'
          ? testOwedWords(app, noticeMoney(amount, membership.currency, locale))
          : {
              title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' },
              body: { key: 'memberships.noticeByHand', fallback: 'A membership of {app} ended by notice. {amount} was paid by hand for the time after it: give it back the same way, by {date}.' },
              values: { app, amount: noticeMoney(amount, membership.currency, locale), date: dayText((membership.endedAt ?? at) + REFUND_DUE_DAYS * DAY_MS, locale, 'UTC') },
            },
    },
  );
}

/** What a notice gave back: the sum on its way (or handed back by hand), and what the service did not give. */
export interface NoticeGivenBack {
  refunded: string | null;
  owed: { amount: string; reason: string | null } | null;
}

/**
 * What is paid for after the end of a notice, given back, once: the sum the
 * member gets by itself. The mark that it was seen to is made last, so a server
 * stopped in between does it again (`daily.ts`), and no period twice: one key
 * a refund, and one notice a period paid by hand.
 */
export async function giveNoticeBack(deps: GiveBackDeps, membership: Membership): Promise<NoticeGivenBack> {
  if (membership.status !== 'ended' || membership.withdrawal !== 'notice' || membership.noticeEnd === null) return { refunded: null, owed: null };
  const gone: Withdrawn = { ...membership, withdrawal: 'notice' };
  const repo = membershipsRepo(deps.meta);
  const zone = await appZone(deps.meta, membership.connectionId);
  let back = '0';
  let owed = '0';
  let reason: string | null = null;
  for (const period of await repo.periodsOf(membership.id)) {
    if (period.state !== 'paid') continue;
    const amount = owedBack(gone, period, membership.noticeEnd, false, zone);
    if (amount === null) continue;
    const attempt = period.attemptId === null ? null : await paymentAttemptsRepo(deps.meta).byId(period.attemptId);
    if (attempt === null) await tellByHand(deps, gone, period, amount);
    const done = attempt === null ? null : await giveBack(deps, gone, period, attempt, amount);
    if (done !== null && isOwed(done)) {
      owed = amountPlus(owed, done.amount);
      reason ??= done.reason;
    } else back = amountPlus(back, done === null ? amount : done.amount);
  }
  await repo.takeNotice(membership.id, 'notice-refund', membership.noticeEnd, (deps.now ?? Date.now)());
  return { refunded: isNothing(back) ? null : back, owed: isNothing(owed) ? null : { amount: owed, reason } };
}

/** A member told what their notice gives back, now: what refunds made later change is told from here on (`notice-told.ts`). */
export async function markNoticeTold(meta: MetaDb, membershipId: string, end: number, at: number): Promise<void> {
  const repo = membershipsRepo(meta);
  if (await repo.takeNotice(membershipId, 'notice-told', end, at)) return;
  const was = await repo.noticeAt(membershipId, 'notice-told', end);
  // The same day named again, after a cancel taken back.
  if (was !== null && was < at) await repo.noticeAgain(membershipId, 'notice-told', end, was, at);
}

export type PauseFeeDeps = Pick<GiveBackDeps, 'meta' | 'now' | 'appName' | 'hub'> & { refund?: GiveBackDeps['refund'] | undefined };

/**
 * The fee of a pause that never began, given back. Where the service refuses,
 * or nobody can ask it, it is owed as a withdrawal's money is: marked on its
 * payment, and told to the payment managers. A fee taken by hand (`attemptId`
 * null) has no payment to refund: they are told to give it back by hand.
 */
export async function givePauseFeeBack(deps: PauseFeeDeps, membership: Pick<Membership, 'connectionId' | 'appKey' | 'mode'>, pause: Pick<MembershipPause, 'id' | 'fee' | 'currency'>, attemptId: string | null): Promise<'nothing' | 'asked' | 'owed'> {
  if (pause.fee === null || isNothing(pause.fee)) return 'nothing';
  const attempt = attemptId === null ? null : await paymentAttemptsRepo(deps.meta).byId(attemptId);
  // One key a payment: a fee paid twice is given back twice.
  const key = `mbu:${attempt?.id ?? pause.id}`.padEnd(20, 'x');
  let reason: string | null = null;
  if (attempt !== null && deps.refund !== undefined) {
    const asked = await deps.refund(attempt.id, pause.fee, key).catch(() => false);
    const made = await refundsRepo(deps.meta).byKey(key);
    if (asked && made?.state !== 'failed' && made?.state !== 'cancelled') return 'asked';
    reason = made?.failureMessage ?? null;
  }
  const at = (deps.now ?? Date.now)();
  const currency = attempt?.takenCurrency ?? attempt?.currency ?? pause.currency;
  const mode = attempt?.mode ?? membership.mode;
  const amount = pause.fee;
  const message = `A pause was taken back before it began, and the payment service did not give its fee of ${amount} ${currency} back. Refund it another way.`;
  if (attempt !== null) await markOwed(deps, attempt, message, amount, at, reason);
  const app = deps.appName === undefined ? membership.appKey : await deps.appName(membership.connectionId, membership.appKey).catch(() => membership.appKey);
  await tellPaymentManagers(
    { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
    {
      kind: 'payments.needs-look',
      about: `memberships-pause-fee-owed:${attempt?.id ?? pause.id}`,
      // Marked by a run before this one: since then.
      mark: attempt === null ? undefined : { attemptId: attempt.id, at: attempt.problem?.message === message ? (attempt.flaggedAt ?? at) : at },
      urgent: mode === 'live',
      words: (locale) =>
        mode !== 'live'
          ? testOwedWords(app, noticeMoney(amount, currency, locale), reason)
          : {
              title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' },
              body:
                attempt === null
                  ? { key: 'memberships.pauseFeeByHand', fallback: 'A pause at {app} was taken back before it began. Its fee of {amount} was taken by hand: give it back the same way.' }
                  : { key: 'memberships.pauseFeeOwed', fallback: 'A pause at {app} was taken back before it began, and the payment service did not give its fee of {amount} back. Pay it another way, by bank transfer for one.' },
              values: { app, amount: noticeMoney(amount, currency, locale) },
              said: reason,
            },
    },
  ).catch(() => 0);
  return 'owed';
}

const isWithdrawn = (membership: Membership): membership is Withdrawn => membership.status === 'ended' && membership.withdrawal !== null;

/**
 * A charge now on record: one of a membership withdrawn from is given back,
 * one of a membership ended by notice for the days after it, and what staff
 * gave back as they ended one is owed if that refund failed.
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
    if (membership === null || membership.connectionId !== attempt.payable.connectionId) continue;
    if (!isWithdrawn(membership)) {
      if (membership.status !== 'ended') continue;
      // Ended by staff with a refund: one that failed since is owed, one refused before the charge was on record is marked now.
      const asked = await refundsRepo(deps.meta).byKey(endedKey(period));
      if (asked === null || asked.attemptId !== attempt.id || stands(asked)) continue;
      return (await giveBackAtEnd(deps, membership, period, attempt, asked.amount)).outcome;
    }
    const entry: MembershipEntry | null = await entryOf(await repo.settingsFor(membership));
    if (entry === null || entry.periods.table !== attempt.payable.tableName) continue;
    if (period.attemptId === null && (await repo.movePeriod(period.id, ['due', 'void'], { state: 'paid', attemptId: attempt.id }, (deps.now ?? Date.now)())) && period.periodKey !== null) {
      await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'paid');
    }
    const recorded = entry.plans.content != null && (await readPlan(deps, entry, membership, membership.planKey))?.recorded === true;
    const at = (membership.withdrawal === 'notice' ? membership.noticeEnd : null) ?? membership.endedAt ?? membership.updatedAt;
    const amount = owedBack(membership, period, at, recorded, await appZone(deps.meta, membership.connectionId));
    return amount === null ? 'nothing' : (await giveBack(deps, membership, period, attempt, amount)).outcome;
  }
  return 'not-ours';
}
