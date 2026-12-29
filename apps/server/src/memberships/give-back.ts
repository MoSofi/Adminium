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
 * key of its own and no day (`giveBackAtEnd`). It is written down on the period
 * before the end (`endRefund`), so a server stopped in between gives it later.
 * A withdrawal wins over it: what was given since the end is a part of what the
 * withdrawal gives back, and once the withdrawal is on record nothing more is
 * given for the end. It may come days later, while the withdrawal period runs.
 *
 * Asked by one key a period: run again, by a late webhook or a second try, it
 * gives nothing twice. What is still to go back is worked out in one place for
 * every payment (`payments/still-owed.ts`): what is due, less every refund made
 * since the end, less what a person ticked off as paid another way, less what
 * the bank took. A refund from before the end was for something else, and only
 * lowers what the charge still holds.
 *
 * Once a payment is marked "Refund owed" for a person, the service is never
 * asked by itself for that money again: a person may have paid it back another
 * way, or have done so without a word here. Only the sum of the mark is kept
 * right. One they ticked off is settled: what a withdrawal after it adds is
 * asked for.
 *
 * Asked at once, or not by itself. Where the money became owed a while ago and
 * nothing here says what came of it (a server was stopped right after the end),
 * somebody may have given it back meanwhile. So the payment service is asked
 * first what it gave back of that charge (`heard`). Where it cannot say, and for
 * a withdrawal from before this was kept, a person is told the sum instead.
 *
 * While the bank decides a dispute on the charge, nothing is asked and nobody
 * is to pay it another way: it is marked as waiting, and the managers are told
 * so once (`payments/owed.ts`). Decided, it is asked for by itself; what the bank
 * gave back counts. The hourly run looks again, whoever was told.
 */
import { compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale, type MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, refundsRepo, sumAmounts, type Membership, type MembershipPause, type MembershipPeriod, type MembershipWithdrawal, type MetaDb, type PaymentAttempt } from '@adminium/meta';
import { z } from 'zod';

import { VisitorMap } from '../demo/per-visitor.js';
import type { JobRegistry } from '../jobs/registry.js';
import type { NotificationPublisher } from '../notifications/notify.js';
import { noticeMoney, tellPaymentManagers, testOwedWords } from '../payments/notices.js';
import { IN_FLIGHT_STATES } from '../payments/in-flight.js';
import { bankDecides, bankHasIt, isMarked, keepWait, markOwed, openMark, serviceSaid, standsAlone, tellOwed, waitedFor, type OwedWording } from '../payments/owed.js';
import { asAttemptWriter, inTurn, refundsKnown, SUM_CHANGED, type StillToGive } from '../payments/refunds.js';
import { AT_ONCE_MS, clearOwed, markAnew, owedOf, REFUND_OWED, stands, stillUnanswered, type DueBack, type RefundsSaid } from '../payments/still-owed.js';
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
  /** `still`: whether the amount is still the one to give, asked again where it is held. */
  refund: (attemptId: string, amount: string, key: string, still?: StillToGive) => Promise<boolean>;
  /** What the payment service says it gave back of a payment, asked before money is sent back by itself (`refundsSaid`). Without it, nobody can say. */
  heard?: ((attemptId: string) => Promise<RefundsSaid>) | undefined;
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

/** Whether a period's charge was paid and not given back in full: one the bank has a dispute on too. */
export const wasPaid = (period: Pick<MembershipPeriod, 'state'>): boolean => period.state === 'paid' || period.state === 'disputed';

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

/**
 * The sum a withdrawal, a notice or a refusal gives back of a period, by the day the membership ended. Withdrawn from
 * after that end, never less than what staff gave back, or owed, as they ended it.
 */
export function withdrawalOwes(membership: Withdrawn, period: Pick<MembershipPeriod, 'kind' | 'amount' | 'startsAt' | 'endsAt' | 'endRefund'>, recorded: boolean, zone: string): string | null {
  const at = (membership.withdrawal === 'notice' ? membership.noticeEnd : null) ?? membership.endedAt ?? membership.updatedAt;
  const sum = owedBack(membership, period, at, recorded, zone);
  if (!withdrewLater(membership) || period.endRefund === null || isNothing(period.endRefund)) return sum;
  return sum === null || compareAmounts(period.endRefund, sum) === 1 ? period.endRefund : sum;
}

/** One key a period: the withdrawal's own refund and a later one of the same charge are the same refund. */
export const giveBackKey = (membership: { withdrawal: MembershipWithdrawal }, period: Pick<MembershipPeriod, 'id'>): string => `${KEYS[membership.withdrawal]}:${period.id}`.padEnd(20, 'x');
/** One key a period: what staff gave back of it when they ended the membership. */
export const endedKey = (period: Pick<MembershipPeriod, 'id'>): string => `mbn:${period.id}`.padEnd(20, 'x');
/** The same, for the period of a withdrawal's key. */
const endedOf = (key: string): string => key.replace(/^mb[a-z]:/, 'mbn:');
const KEYS: Readonly<Record<MembershipWithdrawal, string>> = { contract: 'mbw', renewal: 'mbc', notice: 'mbe', refused: 'mbf' };

/** Why the money of such a key goes back, as the refund keeps it. */
export const giveBackNote = (key: string): string => (key.startsWith(`${KEYS.notice}:`) ? 'Ended by notice: what was paid for after the end.' : key.startsWith(`${KEYS.refused}:`) ? 'Paid by somebody who is no longer let in.' : 'Withdrawn within the legal period.');

/** A sum in the places its currency is written in: `sumAmounts` leaves out the zeros at the end. */
const written = (amounts: readonly string[], currency: string): string => subtractAmounts(sumAmounts(amounts), '0', currencyScale(currency)) ?? sumAmounts(amounts);

/** The mark a withdrawal of `since` left on its payment, with its sum; null for none, or one set for something else. */
const markOf = (attempt: PaymentAttempt, since: number | null): { amount: string; at: number; waits: boolean } | null =>
  attempt.problem?.code === REFUND_OWED && attempt.problem.amount !== undefined && attempt.flaggedAt !== null && since !== null && attempt.flaggedAt >= since ? { amount: attempt.problem.amount, at: attempt.flaggedAt, waits: attempt.problem.waits === true } : null;

/** Since when refunds of a period's charge count towards what its end owes: the end, or before it the moment staff's refund was written down. */
const owedSince = (endedAt: number | null, period: Pick<MembershipPeriod, 'endRefundAt'> | null): number | null => (period?.endRefundAt == null ? endedAt : Math.min(endedAt ?? period.endRefundAt, period.endRefundAt));

/** The sum due under a period's key since its membership ended; what staff gave as they ended it is a part of it. */
const dueOf = (key: string, amount: string, since: number | null): DueBack => ({ amount, since, key, parts: [endedOf(key)] });

/**
 * What of `owed` a charge is still to give back under `key` (`owedOf`): what a member is told, and what the service is
 * asked. `given`: it was given already, `amount` then what came back.
 *
 * `asks`: the service may be asked for it. Not once it refused, nor where it
 * named money it gave back that nobody heard of, nor once the payment was marked owed for a person,
 * since `marks` (the withdrawal, where that came after the end: a mark from before it was for the end). One they have
 * not seen to yet counts whenever it was set.
 *
 * `asOf`: as it stood then, by the refunds made before it.
 */
export async function stillOwed(meta: MetaDb, attempt: PaymentAttempt, key: string, owed: string, since: number | null, asOf: number | null = null, marks: number | null = since): Promise<{ given: boolean; amount: string; asks: boolean }> {
  const { amount, left, own, unsure } = await owedOf(meta, attempt, dueOf(key, owed, since), asOf);
  const some = compareAmounts(amount, '0') === 1;
  if (own !== null && stands(own) && !some) return { given: true, amount: own.amount, asks: false };
  if (compareAmounts(left, '0') !== 1) return { given: true, amount: owed, asks: false };
  const theirs = (isMarked(attempt) && attempt.check === null) || (attempt.flaggedAt !== null && marks !== null && attempt.flaggedAt >= marks && (attempt.problem === null || isMarked(attempt)));
  return { given: false, amount, asks: own === null && !theirs && !unsure };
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
    sum = amountPlus(sum, attempt === null ? owed : (await stillOwed(meta, attempt, giveBackKey({ withdrawal: 'notice' }, period), owed, owedSince(null, period), asOf)).amount);
  }
  return isNothing(sum) ? null : sum;
}

/** `refused`: the service was asked and gave nothing back; `reason` then what it said, if anything. `bank`: the sum that waits for the bank to decide a dispute; `amount` is nothing then. */
export type GivenBack = { outcome: 'asked' | 'covered' | 'owed' | 'waiting'; amount: string; refused: boolean; reason: string | null; bank?: string };

/** Whether the money is owed as things stand: marked so, or refused and marked once the charge is on record. */
export const isOwed = (back: GivenBack): boolean => back.outcome === 'owed' || (back.outcome === 'waiting' && back.refused && !isNothing(back.amount));

/** Why a sum is marked: the service gave nothing back, the bank decides a dispute first, or it was not asked for by itself. */
type MarkedFor = 'refused' | 'disputed' | 'unsent';

const UNSENT = 'It was not asked of the payment service by itself, for some of it may have been given back already. Look there first, then refund what is missing.';

/** What a sum is given back for: the key it is asked by, and the words where it is owed. */
interface GiveBackFor {
  key: string;
  /** The day it is due by, where the law names one. */
  due: number | null;
  /** Given by staff as they ended it: nothing, once the member's withdrawal is on record. */
  staff: boolean;
  /** When it was decided, in the call that decided it. Not in a later look: a server may have been stopped in between. */
  decided?: number | undefined;
  /** Withdrawn from before the moment of a withdrawal was kept: nothing says what came of it, so it is a person's. */
  old?: boolean | undefined;
  /** The mark's sentence, for the record. */
  mark: (sum: string, why: MarkedFor) => string;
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

/** Whether the member withdrew after the membership had ended. */
export const withdrewLater = (membership: Pick<Membership, 'endedAt' | 'withdrawnAt'>): boolean => membership.withdrawnAt !== null && membership.endedAt !== null && membership.withdrawnAt > membership.endedAt;

/** The day the money is due by: counted from the withdrawal, where that came after the end. */
const dueBy = (membership: Pick<Membership, 'endedAt' | 'withdrawnAt'>, at: number): number => (membership.withdrawnAt ?? membership.endedAt ?? at) + REFUND_DUE_DAYS * DAY_MS;

const forWithdrawal = (membership: Withdrawn, period: Pick<MembershipPeriod, 'id'>, at: number, decided?: number): GiveBackFor => {
  const due = dueBy(membership, at);
  const { why, body } = OWED[membership.withdrawal];
  return {
    key: giveBackKey(membership, period),
    due,
    staff: false,
    decided,
    old: (membership.withdrawal === 'contract' || membership.withdrawal === 'renewal') && membership.withdrawnAt === null,
    mark: (sum, marked) => {
      const owes = `${sum} is owed to them until ${new Date(due).toISOString().slice(0, 10)}`;
      if (marked === 'disputed') return `${why}: ${owes}. The payment is disputed, and the bank decides first.`;
      return marked === 'unsent' ? `${why}: ${owes}. ${UNSENT}` : `${why}, and the payment service gave nothing back: ${owes}. Refund it another way.`;
    },
    body,
  };
};

const forEnd = (period: Pick<MembershipPeriod, 'id'>, decided?: number): GiveBackFor => ({
  key: endedKey(period),
  due: null,
  staff: true,
  decided,
  mark: (sum, marked) =>
    marked === 'unsent'
      ? `The membership was ended with a refund: ${sum} is owed to the member. ${UNSENT}`
      : marked === 'disputed'
      ? `The membership was ended with a refund: ${sum} is owed to the member. The payment is disputed, and the bank decides first.`
      : `The membership was ended with a refund, and the payment service gave nothing back: ${sum} is owed to the member. Refund it again later, or another way.`,
  body: { key: 'memberships.refundOwedEnded', fallback: 'A membership of {app} was ended with a refund, and the payment service did not give {amount} back. Refund it again later in Payments, or pay it another way.' },
});

const turns = new VisitorMap<string, Promise<unknown>>();

/**
 * Asks one charge back, or marks it owed. `amount`: the sum it came to. `waiting`: not on record yet, or disputed;
 * told here again once it is, or once the dispute is decided (`periodMoneyMoved`). One look at a charge at a time.
 * `decided`: now, where this call wrote the member's withdrawal down.
 */
export function giveBack(deps: GiveBackDeps, membership: Withdrawn, period: Pick<MembershipPeriod, 'id'>, attempt: Pick<PaymentAttempt, 'id'>, owed: string, decided?: number): Promise<GivenBack> {
  return inTurn(turns, attempt.id, () => giveBackNow(deps, membership, period, attempt.id, owed, forWithdrawal(membership, period, (deps.now ?? Date.now)(), decided)));
}

/** What staff give back of a charge as they end its membership, asked or marked owed as a withdrawal's money is. `decided`: now, where this call decided it. */
export function giveBackAtEnd(deps: GiveBackDeps, membership: Membership, period: Pick<MembershipPeriod, 'id'>, attempt: Pick<PaymentAttempt, 'id'>, amount: string, decided?: number): Promise<GivenBack> {
  return inTurn(turns, attempt.id, () => giveBackNow(deps, membership, period, attempt.id, amount, forEnd(period, decided)));
}

/** Whether what somebody decided is sent without asking the service only by the call that decided it: an end by staff, and a member's own withdrawal. */
const byItsCall = (membership: Pick<Membership, 'withdrawal'>, what: GiveBackFor): boolean => what.staff || membership.withdrawal === 'contract' || membership.withdrawal === 'renewal';

/**
 * How what is owed stands with the payment service unable to say what it gave back. `now`: only just owed, or it waited
 * for the bank and somebody was told so; it is sent by what is known here. Counted from the call that decided it, or
 * from what came after: the charge on record, a dispute decided, another refund of it that failed. `soon`: decided a
 * moment ago by another call. That one is sending it, or the server was stopped before it did and somebody may have
 * given it back at the service since: left to the hourly run. `late`: a person looks.
 */
async function howOwed(held: MetaDb, membership: Pick<Membership, 'endedAt' | 'withdrawnAt' | 'withdrawal'>, attempt: PaymentAttempt, what: GiveBackFor, since: number | null, at: number): Promise<'now' | 'soon' | 'late'> {
  if (attempt.problem?.code === REFUND_OWED && attempt.problem.waits === true) return 'now';
  if (attempt.state !== 'recorded') return 'now';
  const owed = (what.staff ? since : (membership.withdrawnAt ?? membership.endedAt)) ?? at;
  const { dispute } = attempt;
  const said = dispute?.state === 'closed' && dispute.outcome !== null ? (dispute.closedAt ?? 0) : 0;
  const failed = (await refundsRepo(held).forAttempt(attempt.id)).filter((one) => !stands(one) && one.failureMessage !== SUM_CHANGED).map((one) => one.updatedAt);
  const byCall = byItsCall(membership, what);
  // What came before it was decided says nothing of it.
  const after = [...failed, attempt.recordedAt ?? 0, said].filter((one) => !byCall || one >= owed);
  if (at - Math.max(what.decided ?? 0, ...after, byCall ? 0 : owed) <= AT_ONCE_MS) return 'now';
  return at - owed <= AT_ONCE_MS ? 'soon' : 'late';
}

/** What one look at a charge says: where its money stands, the sum to ask the service for, or that the service has to say first what it gave back. `tell`: the mark is news, or its sum was put right. */
type Look = (GivenBack & { tell: false | 'marked' | 'corrected' }) | { ask: string } | { hear: true };

async function giveBackNow(deps: GiveBackDeps, membership: Membership, period: Pick<MembershipPeriod, 'id'>, attemptId: string, owed: string, what: GiveBackFor): Promise<GivenBack> {
  const { key } = what;
  const since = owedSince(membership.endedAt, await membershipsRepo(deps.meta).period(period.id));
  /** Marks from here on are this money's: a withdrawal after the end does not go by those the end left. */
  const marks = !what.staff && withdrewLater(membership) ? membership.withdrawnAt : since;
  /** Staff's own refund, and the member withdrew meanwhile: that decides what goes back. */
  const overtaken = async (held: MetaDb): Promise<boolean> => what.staff && ((await membershipsRepo(held).get(membership.id))?.withdrawal ?? null) !== null;
  let refused: string | null = null;
  let heard: RefundsSaid | null = null;
  for (;;) {
    // Of this look: a mark is set after what the service said, never dated before it.
    const at = (deps.now ?? Date.now)();
    // Looked at and marked while nobody else writes a refund of it, here or in another process.
    const look = await asAttemptWriter(deps.meta, attemptId, async (held, attempt): Promise<Look> => {
      const currency = attempt.takenCurrency ?? attempt.currency;
      const own = await refundsRepo(held).byKey(key);
      const failed = own !== null && !stands(own);
      const reason = failed ? serviceSaid(own) : null;
      const says = (outcome: GivenBack['outcome'], amount: string, tell: false | 'marked' | 'corrected' = false, bank?: string): Look => ({ outcome, amount, tell, refused: failed || refused !== null, reason, ...(bank === undefined ? {} : { bank }) });
      if (await overtaken(held)) return says('covered', '0');
      const { given, amount, asks } = await stillOwed(held, attempt, key, owed, since, null, marks);
      const mark = markOf(attempt, since);
      if (given || isNothing(amount)) {
        if (mark !== null && attempt.check === null) await clearOwed(held, attempt, at);
        return says('covered', amount);
      }
      /** Marks what is owed, or puts the mark right. One left by the end the member withdrew after, one a person ticked off, and one a person is to see to after it only waited are made anew. */
      const marked = async (waits: boolean): Promise<false | 'marked' | 'corrected'> => {
        const why: MarkedFor = attempt.dispute?.state === 'open' || waits ? 'disputed' : failed || refused !== null ? 'refused' : 'unsent';
        const problem = { code: REFUND_OWED, message: what.mark(`${amount} ${currency}`, why), amount, ...(reason === null ? {} : { reason }), ...(what.due === null ? {} : { due: what.due }), ...(waits ? { waits: true as const } : {}), ...stillUnanswered(attempt) };
        // Marked before for something else: that stands.
        if (attempt.problem?.code === REFUND_OWED && mark === null && attempt.check === null) return false;
        if (mark === null || attempt.check !== null || mark.at < marks! || (mark.waits && !waits)) return (await markAnew(held, attempt, problem, at)) ? 'marked' : false;
        // The sum of a mark is counted from the day it was set: what staff gave back since is a part of it.
        const total = written([amount, ...(await refundsRepo(held).forAttempt(attemptId)).filter((one) => one.idempotencyKey !== key && stands(one) && one.createdAt >= mark.at).map((one) => one.amount)], currency);
        const corrected = compareAmounts(total, mark.amount) !== 0;
        if (corrected || attempt.problem!.message !== problem.message || (reason !== null && attempt.problem!.reason !== reason)) await paymentAttemptsRepo(held).flagRecorded(attemptId, { ...problem, amount: total }, at, undefined, mark.at);
        return corrected ? 'corrected' : 'marked';
      };
      // The bank has the money until it has decided: neither the service nor a person gives it back before.
      if (await bankDecides(held, attempt, at)) {
        const open = attempt.dispute?.state === 'open';
        // Just decided, and what the bank gave back is about to be written down: the hourly run looks again.
        const tell = attempt.state !== 'recorded' || (!open && mark === null) ? false : await marked(asks);
        return says('waiting', '0', open ? tell : false, amount);
      }
      if (asks && (refused === null || compareAmounts(amount, refused) !== 0)) {
        // Somebody may have given it back at the payment service: that says so first. Where it cannot, only what became owed just now is asked for.
        if (heard === null) return { hear: true };
        if (heard === 'known' && what.old !== true) return { ask: amount };
        const how = await howOwed(held, membership, attempt, what, since, at);
        // One that can say and does not answer now is asked again by the hourly run.
        if (how === 'now' && heard === 'silent') return says('waiting', amount);
        if (how === 'now') return { ask: amount };
        if (how === 'soon') return says('waiting', amount);
      }
      // Taken, and not on record yet: refused only for that, and asked again once it is.
      if (attempt.state !== 'recorded') return says('waiting', amount);
      return says('owed', amount, await marked(false));
    });
    if (look === null) return { outcome: 'covered', amount: '0', refused: false, reason: null };
    if ('hear' in look) {
      heard = (await deps.heard?.(attemptId).catch(() => 'unknown' as const)) ?? 'unknown';
      // It gave back what nobody knew of: that counts now, and it is asked once more.
      if (heard === 'more') heard = null;
      continue;
    }
    if ('ask' in look) {
      // Another refund of the charge may land between this look and the hold: the sum is worked out once more there, and looked at again where it is another.
      const still: StillToGive = async (held, attempt, amount) => {
        if (await overtaken(held)) return false;
        const now = await stillOwed(held, attempt, key, owed, since, null, marks);
        return !now.given && now.asks && compareAmounts(now.amount, amount) === 0;
      };
      const asked = await deps.refund(attemptId, look.ask, key, still).catch(() => false);
      // Asked, and refused by the service at once or later, stands as a failed refund. One that stands is the refund, whoever asked it first.
      const made = await refundsRepo(deps.meta).byKey(key);
      if (made === null ? asked : stands(made)) {
        // A mark that waited for the bank has nothing to wait for any more.
        await asAttemptWriter(deps.meta, attemptId, async (held, attempt) => (attempt.problem?.waits === true && attempt.owedWaits.length === 0 ? await clearOwed(held, attempt, at) : undefined));
        return { outcome: 'asked', amount: made?.amount ?? look.ask, refused: false, reason: null };
      }
      refused = look.ask;
      continue;
    }
    const { tell, ...said } = look;
    if (tell !== false) {
      const app = await appNamed(deps, membership);
      await tellOwed(marking(deps, at), attemptId, { corrected: tell === 'corrected', words: owedWording(app, said.refused ? what : { body: what.due === null ? UNSENT_BODY : UNSENT_BY_BODY, due: what.due }) });
    }
    return said;
  }
}

/** What the managers are told of money that was not asked of the service by itself. */
const UNSENT_BY_BODY = { key: 'memberships.owedUnsentBy', fallback: '{amount} is owed back to a member of {app} by {date}. Adminium did not send it by itself, for some of it may have been given back already. Look at the payment service first, then refund what is missing, or pay it another way.' };
const UNSENT_BODY = { key: 'memberships.owedUnsent', fallback: '{amount} is owed back to a member of {app}. Adminium did not send it by itself, for some of it may have been given back already. Look at the payment service first, then refund what is missing, or pay it another way.' };

/** What marks and tells of owed money here, in the words of `payments/owed.ts`. */
const marking = (deps: Pick<GiveBackDeps, 'meta' | 'hub'>, at: number) => ({ meta: deps.meta, now: () => at, notices: { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) } });

const appNamed = async (deps: Pick<GiveBackDeps, 'appName'>, membership: Pick<Membership, 'connectionId' | 'appKey'>): Promise<string> =>
  deps.appName === undefined ? membership.appKey : await deps.appName(membership.connectionId, membership.appKey).catch(() => membership.appKey);

/** The payment managers are told the sum, why, and the day it is due. */
const owedWording =
  (app: string, what: { body: { key: string; fallback: string }; due?: number | null }): OwedWording =>
  (locale, attempt, amount, reason) => {
    const sum = noticeMoney(amount, attempt.takenCurrency ?? attempt.currency, locale);
    if (attempt.mode !== 'live') return testOwedWords(app, sum, reason);
    return {
      title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' },
      body: what.body,
      values: { app, amount: sum, ...(what.due == null ? {} : { date: dayText(what.due, locale, 'UTC') }) },
      said: reason,
    };
  };

/** What was paid by hand and goes back, for the time after a notice or by a withdrawal: no service to ask, so the payment managers give it back by hand. */
export async function tellByHand(deps: GiveBackDeps, membership: Withdrawn, period: Pick<MembershipPeriod, 'id'>, amount: string): Promise<void> {
  const at = (deps.now ?? Date.now)();
  const app = await appNamed(deps, membership);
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
              body:
                membership.withdrawal === 'notice'
                  ? { key: 'memberships.noticeByHand', fallback: 'A membership of {app} ended by notice. {amount} was paid by hand for the time after it: give it back the same way, by {date}.' }
                  : { key: 'memberships.withdrewByHand', fallback: 'A member of {app} withdrew. {amount} of what they paid by hand goes back: give it back the same way, by {date}, less what you gave back already.' },
              values: { app, amount: noticeMoney(amount, membership.currency, locale), date: dayText(dueBy(membership, at), locale, 'UTC') },
            },
    },
  );
}

/** What a notice gave back: the sum on its way (or handed back by hand), what the service did not give, and what waits for the bank to decide a dispute. */
export interface NoticeGivenBack {
  refunded: string | null;
  bank: string | null;
  owed: { amount: string; reason: string | null } | null;
}

/**
 * What is paid for after the end of a notice, given back, once: the sum the
 * member gets by itself. The mark that it was seen to is made last, so a server
 * stopped in between does it again (`daily.ts`), and no period twice: one key
 * a refund, and one notice a period paid by hand.
 */
export async function giveNoticeBack(deps: GiveBackDeps, membership: Membership): Promise<NoticeGivenBack> {
  if (membership.status !== 'ended' || membership.withdrawal !== 'notice' || membership.noticeEnd === null) return { refunded: null, bank: null, owed: null };
  const gone: Withdrawn = { ...membership, withdrawal: 'notice' };
  const repo = membershipsRepo(deps.meta);
  const zone = await appZone(deps.meta, membership.connectionId);
  let back = '0';
  let owed = '0';
  let bank = '0';
  let reason: string | null = null;
  for (const period of await repo.periodsOf(membership.id)) {
    if (!wasPaid(period)) continue;
    const amount = owedBack(gone, period, membership.noticeEnd, false, zone);
    if (amount === null) continue;
    const attempt = period.attemptId === null ? null : await paymentAttemptsRepo(deps.meta).byId(period.attemptId);
    if (attempt === null) await tellByHand(deps, gone, period, amount);
    const done = attempt === null ? null : await giveBack(deps, gone, period, attempt, amount);
    if (done !== null && isOwed(done)) {
      owed = amountPlus(owed, done.amount);
      reason ??= done.reason;
    } else if (done?.bank !== undefined) bank = amountPlus(bank, done.bank);
    else back = amountPlus(back, done === null ? amount : done.amount);
  }
  await repo.takeNotice(membership.id, 'notice-refund', membership.noticeEnd, (deps.now ?? Date.now)());
  return { refunded: isNothing(back) ? null : back, bank: isNothing(bank) ? null : bank, owed: isNothing(owed) ? null : { amount: owed, reason } };
}

/** A member told what their notice gives back, now: what refunds made later change is told from here on (`notice-told.ts`). */
export async function markNoticeTold(meta: MetaDb, membershipId: string, end: number, at: number): Promise<void> {
  const repo = membershipsRepo(meta);
  if (await repo.takeNotice(membershipId, 'notice-told', end, at)) return;
  const was = await repo.noticeAt(membershipId, 'notice-told', end);
  // The same day named again, after a cancel taken back.
  if (was !== null && was < at) await repo.noticeAgain(membershipId, 'notice-told', end, was, at);
}

export type PauseFeeDeps = Pick<GiveBackDeps, 'meta' | 'now' | 'appName' | 'hub' | 'heard'> & { refund?: GiveBackDeps['refund'] | undefined };

/** Asks for the fee of a pause again, once the bank has decided a dispute on it. */
export const MEMBERSHIPS_PAUSE_FEE_JOB = 'memberships.pause-fee-back';

const pauseFeePayload = z
  .object({ attemptId: z.string().min(1).max(64), pauseId: z.string().min(1).max(64), fee: z.string().min(1).max(40), currency: z.string().length(3), connectionId: z.string().min(1).max(64), appKey: z.string().min(1).max(120), mode: z.enum(['test', 'live']), since: z.number().int().optional(), person: z.literal(true).optional() })
  .strict();

export function registerPauseFeeJob(registry: JobRegistry, deps: PauseFeeDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_PAUSE_FEE_JOB, pauseFeePayload, async ({ attemptId, pauseId, fee, currency, since, person, ...membership }) => ({ outcome: await givePauseFeeBack(deps, membership, { id: pauseId, fee, currency }, attemptId, { since, person }) }), { internal: true });
}

/** Whether somebody saw to the fee of a dropped pause: asked back, marked owed, or found given. */
export async function pauseFeeSeenTo(meta: MetaDb, attemptId: string): Promise<boolean> {
  const attempt = await paymentAttemptsRepo(meta).byId(attemptId);
  return attempt === null || isMarked(attempt) || attempt.owedWaits.some((one) => one.kind === MEMBERSHIPS_PAUSE_FEE_JOB) || (await refundsRepo(meta).byKey(pauseFeeKey(attemptId))) !== null;
}

/** One key a payment: a fee paid twice is given back twice. */
const pauseFeeKey = (attemptId: string): string => `mbu:${attemptId}`.padEnd(20, 'x');

/**
 * The fee of a pause that never began, given back. Where the service refuses,
 * or nobody can ask it, it is owed as a withdrawal's money is: marked on its
 * payment, and told to the payment managers. While its payment is disputed it
 * waits for the bank (`waits`); one the bank took with a lost dispute is owed
 * again if that is won after all. A fee taken by hand (`attemptId` null) has no
 * payment to refund: they are told to give it back by hand. `since`: when it
 * became owed, now where left out. `person`: marked for a person before, so it
 * is not asked for by itself.
 */
export async function givePauseFeeBack(deps: PauseFeeDeps, membership: Pick<Membership, 'connectionId' | 'appKey' | 'mode'>, pause: Pick<MembershipPause, 'id' | 'fee' | 'currency'>, attemptId: string | null, how: { since?: number | undefined; person?: true | undefined } = {}): Promise<'nothing' | 'asked' | 'owed' | 'waits'> {
  const { fee } = pause;
  if (fee === null || isNothing(fee)) return 'nothing';
  let at = (deps.now ?? Date.now)();
  const attempt = attemptId === null ? null : await paymentAttemptsRepo(deps.meta).byId(attemptId);
  const app = await appNamed(deps, membership);
  if (attempt === null) {
    await tellPaymentManagers(marking(deps, at).notices, {
      kind: 'payments.needs-look',
      about: `memberships-pause-fee-owed:${pause.id}`,
      urgent: membership.mode === 'live',
      words: (locale) => {
        const amount = noticeMoney(fee, pause.currency, locale);
        if (membership.mode !== 'live') return testOwedWords(app, amount);
        return { title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' }, body: { key: 'memberships.pauseFeeByHand', fallback: 'A pause at {app} was taken back before it began. Its fee of {amount} was taken by hand: give it back the same way.' }, values: { app, amount } };
      },
    }).catch(() => 0);
    return 'owed';
  }
  const key = pauseFeeKey(attempt.id);
  const { connectionId, appKey } = membership;
  const before = await refundsRepo(deps.meta).byKey(key);
  const since = Math.min(how.since ?? at, before?.createdAt ?? at);
  const due: DueBack = { amount: fee, since, key };
  const job = { attemptId: attempt.id, pauseId: pause.id, fee, currency: pause.currency, connectionId, appKey, mode: membership.mode, since };
  const waiting = before === null && how.person !== true && (await bankDecides(deps.meta, attempt, at));
  /** Not asked for by itself: late, for a server was stopped, and the payment service cannot say whether somebody gave it back there meanwhile. */
  let unsure = before === null && how.person === true;
  if (!waiting && before === null && how.person !== true) {
    let silent = false;
    const known = await refundsKnown(async () => {
      const said = (await deps.heard?.(attempt.id)) ?? 'unknown';
      silent = said === 'silent';
      return said;
    });
    // One that can say and does not answer now: not sent on a guess, whenever it became owed.
    unsure = !known && (silent || (attempt.problem?.waits !== true && at - since > AT_ONCE_MS));
    // A mark is set after what the service said, never dated before it.
    at = (deps.now ?? Date.now)();
  }
  const { amount, unsure: named } = await owedOf(deps.meta, (await paymentAttemptsRepo(deps.meta).byId(attempt.id)) ?? attempt, due);
  // The service named money it gave back that nobody heard of: the fee may be in it.
  unsure ||= before === null && named;
  /** Nothing is left to ask for. Should a refund fail later, or the bank give back what it took, it is a person's. */
  const settled = async (person: boolean): Promise<void> => {
    await waitedFor(marking(deps, at), attempt.id, MEMBERSHIPS_PAUSE_FEE_JOB);
    await asAttemptWriter(deps.meta, attempt.id, async (held, now) => {
      if (standsAlone(openMark(now)) && isNothing((await owedOf(held, now, due)).amount)) await clearOwed(held, now, at);
      await keepWait(held, now, { kind: MEMBERSHIPS_PAUSE_FEE_JOB, payload: { ...job, ...(person ? { person: true } : {}) }, amount: fee });
    });
  };
  // Given back already, by a person or by the bank: that may still have to give it back.
  if (before === null && attempt.takenAmount !== null && isNothing(amount)) {
    await settled(how.person === true || !bankHasIt(attempt));
    return 'nothing';
  }
  if (!waiting && !unsure && before === null && how.person !== true && deps.refund !== undefined) {
    const still: StillToGive = async (held, now, sum) => compareAmounts((await owedOf(held, now, due)).amount, sum) === 0;
    const asked = await deps.refund(attempt.id, amount, key, still).catch(() => false);
    const made = await refundsRepo(deps.meta).byKey(key);
    if (made === null ? asked : stands(made)) {
      await settled(true);
      return 'asked';
    }
  } else if (before !== null && stands(before) && isNothing(amount)) {
    await settled(true);
    return 'asked';
  }
  const marked = await markOwed(marking(deps, at), attempt.id, {
    marked: () => false,
    raises: true,
    amount: async (held, now) => (await owedOf(held, now, due)).amount,
    message: (now, amount) => {
      const sum = `${amount} ${now.takenCurrency ?? now.currency}`;
      if (unsure) return `A pause was taken back before it began: its fee of ${sum} is owed to the member. ${UNSENT}`;
      return waiting ? `A pause was taken back before it began: its fee of ${sum} goes back once the dispute on its payment is decided.` : `A pause was taken back before it began, and the payment service did not give its fee of ${sum} back. Refund it another way.`;
    },
    reason: async (held) => {
      const own = await refundsRepo(held).byKey(key);
      return own === null || stands(own) ? null : serviceSaid(own);
    },
    words: owedWording(app, unsure ? { body: UNSENT_BODY } : { body: { key: 'memberships.pauseFeeOwed', fallback: 'A pause at {app} was taken back before it began, and the payment service did not give its fee of {amount} back. Pay it another way, by bank transfer for one.' } }),
    job: MEMBERSHIPS_PAUSE_FEE_JOB,
    again: { ...job, person: true },
    ...(waiting && deps.refund !== undefined ? { after: job } : {}),
  });
  return marked === 'waits' ? 'waits' : 'owed';
}

/**
 * Whether the money of an ended membership's charge was never seen to: neither asked of the service nor marked, so the
 * server was stopped, or a write failed, right after the end.
 */
export async function neverSeenTo(meta: MetaDb, membership: Pick<Membership, 'withdrawal' | 'endedAt' | 'withdrawnAt'>, period: Pick<MembershipPeriod, 'id' | 'attemptId'>): Promise<boolean> {
  const attempt = period.attemptId === null ? null : await paymentAttemptsRepo(meta).byId(period.attemptId);
  // A mark from before the member withdrew says nothing of the withdrawal.
  if (attempt === null || (attempt.problem?.code === REFUND_OWED && !(withdrewLater(membership) && (attempt.flaggedAt ?? 0) < membership.withdrawnAt!))) return false;
  const key = membership.withdrawal === null ? endedKey(period) : giveBackKey({ withdrawal: membership.withdrawal }, period);
  return (await refundsRepo(meta).byKey(key)) === null;
}

/** What a withdrawal from a pay-link membership gives back of a period paid at the desk is told to the managers, once a period: a server stopped right after the withdrawal had told nobody. */
export async function deskMoneyTold(deps: GiveBackDeps, membership: Membership, period: MembershipPeriod): Promise<void> {
  if (!isWithdrawn(membership) || membership.withdrawal === 'notice' || membership.way !== 'link' || period.attemptId !== null || !wasPaid(period)) return;
  const entry = await entryOf(await membershipsRepo(deps.meta).settingsFor(membership));
  const amount = entry === null ? null : withdrawalOwes(membership, period, await recordedOnly(deps, entry, membership), await appZone(deps.meta, membership.connectionId));
  if (amount !== null) await tellByHand(deps, membership, period, amount);
}

/** Whether what a member's plan sells is recorded content only. */
const recordedOnly = async (deps: GiveBackDeps, entry: MembershipEntry, membership: Membership): Promise<boolean> => entry.plans.content != null && (await readPlan(deps, entry, membership, membership.planKey))?.recorded === true;

/** Whether anything was ever paid for a membership, or is on its way: only then is there something to withdraw from once it has ended. Reads only. */
export async function everPaid(meta: MetaDb, periodsTable: string, membership: Pick<Membership, 'id' | 'connectionId'>): Promise<boolean> {
  for (const period of await membershipsRepo(meta).periodsOf(membership.id)) {
    if (period.kind === 'trial') continue;
    if (period.attemptId !== null || period.providerRef !== null || wasPaid(period)) return true;
    if (period.periodKey === null) continue;
    const attempts = await paymentAttemptsRepo(meta).forPayable({ kind: 'profile', connectionId: membership.connectionId, tableName: periodsTable, rowKey: period.periodKey });
    if (attempts.some((one) => one.state === 'recorded' || IN_FLIGHT_STATES.includes(one.state))) return true;
  }
  return false;
}

/**
 * A pay link's charge not on its period: `period` as paid, where the money came in after the membership had ended and
 * nobody was to be given it back then; `coming` while a bank debit of it is on its way.
 */
export async function lateLinkCharge(deps: GiveBackDeps, entry: MembershipEntry, membership: Pick<Membership, 'connectionId'>, period: MembershipPeriod): Promise<{ period: MembershipPeriod; coming: boolean }> {
  if (period.attemptId !== null || period.periodKey === null || (period.state !== 'due' && period.state !== 'void')) return { period, coming: false };
  const { connectionId } = membership;
  const attempts = await paymentAttemptsRepo(deps.meta).forPayable({ kind: 'profile', connectionId, tableName: entry.periods.table, rowKey: period.periodKey });
  const taken = attempts.find((one) => one.state === 'recorded');
  if (taken === undefined) return { period, coming: attempts.some((one) => IN_FLIGHT_STATES.includes(one.state)) };
  const repo = membershipsRepo(deps.meta);
  if (await repo.movePeriod(period.id, ['due', 'void'], { state: 'paid', attemptId: taken.id }, (deps.now ?? Date.now)())) await mirrorPeriodState(deps, entry, connectionId, period.periodKey, 'paid');
  return { period: (await repo.period(period.id)) ?? period, coming: false };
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
      // Ended by staff with a refund: given now where the end was cut short, where the bank decided a dispute, or where it was refused or failed since.
      const asked = await refundsRepo(deps.meta).byKey(endedKey(period));
      const amount = period.endRefund ?? (asked !== null && asked.attemptId === attempt.id && !stands(asked) ? asked.amount : null);
      if (amount === null || isNothing(amount)) continue;
      return (await giveBackAtEnd(deps, membership, period, attempt, amount)).outcome;
    }
    const entry: MembershipEntry | null = await entryOf(await repo.settingsFor(membership));
    if (entry === null || entry.periods.table !== attempt.payable.tableName) continue;
    if (period.attemptId === null && (await repo.movePeriod(period.id, ['due', 'void'], { state: 'paid', attemptId: attempt.id }, (deps.now ?? Date.now)())) && period.periodKey !== null) {
      await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'paid');
    }
    const amount = withdrawalOwes(membership, period, await recordedOnly(deps, entry, membership), await appZone(deps.meta, membership.connectionId));
    return amount === null ? 'nothing' : (await giveBack(deps, membership, period, attempt, amount)).outcome;
  }
  return 'not-ours';
}
