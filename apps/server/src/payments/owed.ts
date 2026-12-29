// SPDX-License-Identifier: MIT
/**
 * "REFUND OWED": money Adminium meant to give back by itself, and could not.
 *
 * One mark on the payment and one notice to the payment managers, whatever the
 * refund was for: a membership withdrawn from or ended by staff
 * (`memberships/give-back.ts`), the fee of a pause that never began, a purchase
 * withdrawn from (`withdrawals.ts`), or a booking or an order cancelled
 * (`refund-moves.ts`). The mark carries the sum, the day it is due where the law
 * names one, and the payment service's own reason.
 *
 * ─── WHILE THE PAYMENT IS DISPUTED ─────────────────────────────────────────
 *
 * The bank has the money until it has decided, and may give it to the customer:
 * paid another way meanwhile, they would have it twice. So nobody is told to.
 * What is owed then is marked as waiting (`AttemptProblem.waits`), and the
 * managers are told once that it is owed, that the payment is disputed, and the
 * two ways out. Won, it is asked of the payment service by itself: what waits is
 * kept on the payment as the job that asks for it (`AttemptWait`), found again
 * by the payment watch should the news of the end be lost. Lost, what the bank
 * gave back counts, and only a rest is asked for. What waited is kept even then:
 * a dispute lost may still be won.
 *
 * What the service refused before is not asked for again by itself, dispute or
 * not: a person gives that money back, there or another way, and is told again
 * once the bank has decided. For money the memberships do not know of by
 * themselves (a cancelled order, a pause fee), the job that works it out again
 * is kept with the payment too (`Owes.again`): a lost dispute settles what was
 * owed, and one that is won after all makes it owed again.
 */
import { compareAmounts, DEMO_PAYMENT_KEY, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { paymentAttemptsRepo, refundsRepo, sumAmounts, type AttemptProblem, type AttemptWait, type MetaDb, type PaymentAttempt, type RefundRow } from '@adminium/meta';

import { byHandWords, noticeDay, noticeMoney, owedAbout, owedDisputedWords, owedTold, owedWords, providerName, tellPaymentManagers, type NoticeWords, type OwedMark } from './notices.js';
import { exactAmount } from './payables.js';
import { refundOverLimit, type RefundLimit } from './refund-limit.js';
import { asAttemptWriter, SUM_CHANGED, type RefundDeps } from './refunds.js';
import { clearOwed, handMessage, markAnew, neverAnswered, onlyByHand, owedLeft, REFUND_OWED, refundableOf, smaller, stands } from './still-owed.js';

export { REFUND_OWED, smaller } from './still-owed.js';

const DAY_MS = 86_400_000;

export type MarkDeps = Pick<RefundDeps, 'meta' | 'notices'> & Partial<Pick<RefundDeps, 'sources' | 'writes' | 'log'>> & { now?: (() => number) | undefined };

/** A payment marked "Refund owed" that nobody has checked. */
export const openMark = (attempt: PaymentAttempt) => (attempt.problem?.code === REFUND_OWED && attempt.check === null ? attempt.problem : null);

/** A payment marked since a moment, checked or paid back meanwhile or not: a person's to see to. One that only waits for the bank is not. */
export const markedSince = (attempt: PaymentAttempt, since: number): boolean => attempt.flaggedAt !== null && attempt.flaggedAt >= since && attempt.problem?.waits !== true && !onlyByHand(attempt.problem);

/** Marked for a person: not one that only waits for the bank, or only says what was not paid online. */
export const isMarked = (attempt: PaymentAttempt): boolean => attempt.problem?.code === REFUND_OWED && attempt.problem.waits !== true && !onlyByHand(attempt.problem);

export const saidReason = (reason: string | null) => (reason === null ? {} : { reason });

/** What the payment service said as it refused a refund. Adminium's own sentences are not its words: a dispute's row, or a sum that changed. */
export const serviceSaid = (refund: Pick<RefundRow, 'source' | 'state' | 'failureMessage' | 'failedAs'> | null): string | null =>
  refund === null || refund.source === 'dispute' || refund.failureMessage === SUM_CHANGED || neverAnswered(refund) ? null : refund.failureMessage;

/** A sum in the places its currency is written in. */
export const written = (attempt: PaymentAttempt, sum: string): string => exactAmount(sum, currencyScale(attempt.takenCurrency ?? attempt.currency)) ?? sum;

// ─── The bank's word ────────────────────────────────────────────────────────

/** How long a payment service sends an event again that nobody took. */
const EVENT_AGAIN_MS = 3 * DAY_MS;
/** How long a decided dispute is looked at again: whoever was told of it, and whatever stopped in between. */
export const DISPUTE_DECIDED_MS = 60 * DAY_MS;
/** A dispute open for so long may have ended with nobody told: a person looks at the payment service. */
export const DISPUTE_LONG_MS = 120 * DAY_MS;
/** How long before the day it is due the managers hear once more of money a dispute holds back. */
export const DUE_SOON_MS = 3 * DAY_MS;

/**
 * Whether the bank has the last word on a payment now: a dispute is open, or
 * one that was not won has ended and what the bank gave back is still to be
 * written down (`disputeEvent`), three days at most. Asked for before, the
 * money would go back twice.
 */
export async function bankDecides(meta: MetaDb, attempt: PaymentAttempt, at: number): Promise<boolean> {
  const dispute = attempt.dispute;
  if (dispute === null) return false;
  if (dispute.state === 'open') return true;
  if (dispute.closedAt === null || dispute.outcome === 'won' || at - dispute.closedAt >= EVENT_AGAIN_MS) return false;
  // Written down, and refunds made meanwhile were all of it.
  if (attempt.disputeTook?.dispute === dispute.at) return false;
  return !(await refundsRepo(meta).forAttempt(attempt.id)).some((one) => one.source === 'dispute' && one.createdAt >= dispute.at);
}

type Enqueue = NonNullable<RefundDeps['enqueue']>;

/** Queues what waited for the bank, once it has decided. Each job finds for itself what is still owed; one with nothing left to give, or marked for a person, is not queued. */
export async function askAfterDispute(deps: { meta: MetaDb; enqueue?: Enqueue | undefined; now?: (() => number) | undefined }, attempt: PaymentAttempt): Promise<number> {
  if (deps.enqueue === undefined || attempt.owedWaits.length === 0 || refundableOf(attempt) === '0' || isMarked(attempt) || (await bankDecides(deps.meta, attempt, (deps.now ?? Date.now)()))) return 0;
  for (const wait of attempt.owedWaits) await deps.enqueue({ kind: wait.kind, payload: wait.payload, dedupeKey: `${wait.kind}:${attempt.id}`, maxAttempts: 20 });
  return attempt.owedWaits.length;
}

/** What waited was asked for, or is owed no more: it waits no more, and a mark that only said so goes. */
export async function waitedFor(deps: MarkDeps, attemptId: string, kind: string): Promise<void> {
  const seen = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  if (seen === null || !seen.owedWaits.some((one) => one.kind === kind)) return;
  await asAttemptWriter(deps.meta, attemptId, async (held, attempt) => endWait(held, attempt, kind, (deps.now ?? Date.now)()));
}

async function endWait(held: MetaDb, attempt: PaymentAttempt, kind: string, at: number): Promise<void> {
  const left = attempt.owedWaits.filter((one) => one.kind !== kind);
  if (left.length < attempt.owedWaits.length) await paymentAttemptsRepo(held).setOwedWaits(attempt.id, left);
  if (left.length === 0 && attempt.problem?.waits === true) await clearOwed(held, attempt, at);
}

// ─── Marking ────────────────────────────────────────────────────────────────

/** Keeps a job with the payment, to be queued once the bank has decided a dispute on it: one of a kind. */
export async function keepWait(held: MetaDb, attempt: PaymentAttempt, wait: AttemptWait): Promise<void> {
  await paymentAttemptsRepo(held).setOwedWaits(attempt.id, [...attempt.owedWaits.filter((one) => one.kind !== wait.kind), wait]);
}

/** Whether a lost dispute took the money of a payment: what is owed on it then is owed once it is won after all. */
export const bankHasIt = (attempt: PaymentAttempt): boolean => attempt.state === 'recorded' && attempt.dispute?.outcome === 'lost' && attempt.takenAmount !== null;

/** What is owed on a payment, worked out while it is held; null for nothing. */
export interface Owes {
  /** Marked for this already: it is neither marked nor told again. */
  marked: (attempt: PaymentAttempt) => boolean;
  /** Marked for a person already, for another sum than is owed now: the mark is put right, and told again. */
  raises?: true | undefined;
  /** What is still to go back (`owedOf`). */
  amount: (held: MetaDb, attempt: PaymentAttempt) => Promise<string | null>;
  message: (attempt: PaymentAttempt, amount: string) => string;
  reason: (held: MetaDb, attempt: PaymentAttempt) => Promise<string | null>;
  /** The moment it is due by law, where there is one. */
  due?: number | undefined;
  /** The job that asks for it by itself. What waited for the bank under it is this same money: made over, not added to. */
  job?: string | undefined;
  /** What that job is queued with once the bank has decided a dispute; without it, a person gives it then. */
  after?: Record<string, unknown> | undefined;
  /** What that job is queued with where a dispute was lost and is won after all, for money that is a person's to give: it marks and tells it again. */
  again?: Record<string, unknown> | undefined;
  /** A person looks whether it is owed at all (`AttemptProblem.look`). */
  look?: true | undefined;
  /** The app's own limit, where whoever asked has met it already (its refund row was refused). */
  limit?: RefundLimit | null | undefined;
  /** How it is told where no dispute is open, for one with words of its own. */
  words?: OwedWording | undefined;
}

/** In a mark's sentence, before what the payment was marked for earlier. */
export const OWED_BEFORE = 'Owed before: ';

/** Whether a mark for a person is for one debt, so its sum may be lowered to what is left of that. */
export const standsAlone = (mark: AttemptProblem | null): boolean => mark !== null && mark.waits !== true && !mark.message.includes(OWED_BEFORE);

/** The words of what is owed, by its sum in the reader's language. */
export type OwedWording = (locale: string, attempt: PaymentAttempt, amount: string, reason: string | null) => NoticeWords;

/** Whether the app's own limit keeps what is owed from being sent whole: read before the mark is written, for it asks the app's database. */
async function limitOn(deps: MarkDeps, attemptId: string, owes: Owes): Promise<RefundLimit | null> {
  if (owes.limit != null) return owes.limit;
  const { sources } = deps;
  const attempt = sources === undefined ? null : await paymentAttemptsRepo(deps.meta).byId(attemptId);
  // While the bank has the money nothing is sent, whatever the app allows.
  if (sources === undefined || attempt === null || attempt.dispute?.state === 'open') return null;
  const amount = await owes.amount(deps.meta, attempt);
  if (amount === null || compareAmounts(amount, '0') !== 1) return null;
  return refundOverLimit({ ...deps, sources }, attempt, amount, attempt.refundCommitted);
}

/**
 * Marks one payment "Refund owed" for a person, and tells the payment
 * managers. One marked before for something else keeps that: the new sum is
 * added to it, and both are said. While the bank decides a dispute, the mark
 * waits for it with the job that asks afterwards.
 */
export async function markOwed(deps: MarkDeps, attemptId: string, owes: Owes): Promise<'marked' | 'waits' | 'nothing'> {
  const limit = await limitOn(deps, attemptId, owes);
  // Kept back by the app's own limit, the payment service never refused it: the figures say why, not a sentence of Adminium's as if it were the service's.
  const whyNotSent = async (held: MetaDb, attempt: PaymentAttempt) => (limit === null ? saidReason(await owes.reason(held, attempt)) : { limit });
  const marked = await asAttemptWriter(deps.meta, attemptId, async (held, attempt): Promise<'marked' | 'waits' | 'raised' | 'same' | null> => {
    const holds = refundableOf(attempt);
    const { job, after, again } = owes;
    if (holds === '0' || owes.marked(attempt)) return null;
    const amount = await owes.amount(held, attempt);
    const at = (deps.now ?? Date.now)();
    if (amount === null || compareAmounts(amount, '0') !== 1) {
      if (owes.raises === true && standsAlone(openMark(attempt))) await clearOwed(held, attempt, at);
      else if (job !== undefined && attempt.problem?.waits === true) await endWait(held, attempt, job, at);
      return null;
    }
    const attempts = paymentAttemptsRepo(held);
    const open = owes.raises === true ? openMark(attempt) : null;
    if (open !== null && open.waits !== true) {
      const now = compareAmounts(amount, (await owedLeft(held, attempt)) ?? '0');
      // For less only where the mark is for this alone.
      if (now === 0 || (now === -1 && !standsAlone(open))) return 'same';
      // A mark's sum is counted from the day it was set: what was given back since is a part of it.
      const since = (await refundsRepo(held).forAttempt(attempt.id)).filter((one) => stands(one) && one.createdAt >= attempt.flaggedAt!).map((one) => one.amount);
      // Why it was not sent is said as it stands now: the app's limit, or the service's words, never both.
      const { limit: _was, reason, ...stood } = open;
      const why = await whyNotSent(held, attempt);
      // Its figures too are read from the day it was set: what went back since is taken off again where they are shown.
      const back = sumAmounts(['0', ...since]);
      const shown = limit === null ? why : { limit: { paid: limit.paid, gone: written(attempt, subtractAmounts(limit.gone, back, currencyScale(attempt.takenCurrency ?? attempt.currency)) ?? '0'), fits: written(attempt, sumAmounts([limit.fits, back])) } };
      const raised = { ...stood, ...(limit !== null || reason === undefined ? {} : { reason }), message: owes.message(attempt, amount), amount: written(attempt, sumAmounts([amount, ...since])), ...shown };
      return (await attempts.flagRecorded(attempt.id, raised, at, undefined, attempt.flaggedAt!)) ? 'raised' : null;
    }
    const waits = job !== undefined && after !== undefined && (await bankDecides(held, attempt, at));
    const mine = attempt.owedWaits.find((one) => one.kind === job);
    const earlier = openMark(attempt);
    if (waits && mine !== undefined && earlier?.waits === true && compareAmounts(mine.amount, amount) === 0) return 'waits';
    const before = earlier === null ? null : earlier.amount === undefined ? holds : earlier.waits === true && mine !== undefined ? (subtractAmounts(earlier.amount, mine.amount, currencyScale(attempt.takenCurrency ?? attempt.currency)) ?? '0') : earlier.amount;
    const other = before !== null && compareAmounts(before, '0') === 1 ? earlier : null;
    const all = smaller(other === null ? amount : written(attempt, sumAmounts([before!, amount])), holds);
    const why = await whyNotSent(held, attempt);
    const message = owes.message(attempt, amount);
    if (waits || mine !== undefined || (job !== undefined && again !== undefined)) await attempts.setOwedWaits(attempt.id, [...attempt.owedWaits.filter((one) => one !== mine), ...(waits ? [{ kind: job!, payload: after!, amount }] : again !== undefined ? [{ kind: job!, payload: again, amount }] : [])]);
    const due = Math.min(owes.due ?? Infinity, other?.due ?? Infinity);
    const flagged = await markAnew(
      held,
      attempt,
      {
        code: REFUND_OWED,
        message: other === null ? message : `${message} ${OWED_BEFORE}${other.message}`,
        amount: all,
        ...why,
        ...(Number.isFinite(due) ? { due } : {}),
        ...(owes.look === true && other === null ? { look: true as const } : {}),
        // Beside money a person is to give, the whole is a person's to see to.
        ...(waits && (other === null || other.waits === true) ? { waits: true as const } : {}),
      },
      at,
    );
    return flagged ? (waits ? 'waits' : 'marked') : null;
  });
  if (marked === null) return 'nothing';
  await tellOwed(deps, attemptId, { ...(marked === 'raised' ? { corrected: true } : {}), words: owes.words });
  return marked === 'raised' ? 'marked' : marked === 'same' ? 'nothing' : marked;
}

/**
 * Marks a payment "Refund owed" for money of its record that was not paid
 * online, beside what the payment itself may owe, and tells the payment
 * managers once. `first`: done in the same step, and nothing is marked where it says no.
 */
export async function markByHand(deps: MarkDeps, attemptId: string, sum: string, first?: (held: MetaDb) => Promise<boolean>): Promise<void> {
  const marked = await asAttemptWriter(deps.meta, attemptId, async (held, attempt) => {
    if (first !== undefined && !(await first(held))) return null;
    const at = (deps.now ?? Date.now)();
    const open = openMark(attempt);
    if (open === null) return (await markAnew(held, attempt, { code: REFUND_OWED, message: handMessage(attempt, sum), amount: '0', byHand: sum }, at)) ? 'new' : null;
    if (open.byHand === sum) return null;
    return (await paymentAttemptsRepo(held).flagRecorded(attempt.id, { ...open, byHand: sum }, at, undefined, attempt.flaggedAt!)) ? 'more' : null;
  });
  if (marked !== null) await tellOwed(deps, attemptId, marked === 'more' ? { corrected: true } : {});
}

// ─── Telling ────────────────────────────────────────────────────────────────

/** How long the managers may still be told of a mark: "told once" is not kept for ever, and an old mark is no news. */
const TELL_WITHIN_MS = 30 * DAY_MS;

/** Where a dispute on a marked payment stands, as far as it changes what a person is to do; '' for none, or one over before it was marked. */
export function owedState(attempt: Pick<PaymentAttempt, 'dispute' | 'flaggedAt'>): string {
  const { dispute, flaggedAt } = attempt;
  if (dispute === null) return '';
  if (dispute.state === 'open') return `open:${String(dispute.at)}`;
  return dispute.closedAt !== null && flaggedAt !== null && flaggedAt < dispute.closedAt ? `closed:${String(dispute.closedAt)}` : '';
}

/** A marked payment as it is told now, and since when that is so; null where there is nothing to tell. */
function owedNow(attempt: PaymentAttempt): (OwedMark & { since: number }) | null {
  const mark = openMark(attempt);
  if (mark === null || attempt.flaggedAt === null) return null;
  const { dispute } = attempt;
  // Decided, and about to be asked for by itself.
  if (mark.waits === true && dispute?.state !== 'open') return null;
  const state = owedState(attempt);
  const since = state === '' ? attempt.flaggedAt : Math.max(attempt.flaggedAt, dispute!.state === 'open' ? dispute!.at : dispute!.closedAt!);
  return { attemptId: attempt.id, at: attempt.flaggedAt, amount: mark.amount, state, since };
}

/**
 * The payment managers are told of a marked payment as it is now, once: the
 * sum, and what to do. Told again where the sum is another, where a dispute was
 * opened on it or decided since, or where more is left of it than the last
 * notice said: a refund that was on its way then has failed. `words`: for one with words of its own
 * where no dispute is open. `corrected`: its sum has just been put right.
 */
export async function tellOwed(deps: MarkDeps, attemptId: string, how: { words?: OwedWording | undefined; corrected?: boolean } = {}): Promise<number> {
  const found = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  // Looked at by a person, who was told another sum than it is now: that is news.
  const attempt = found !== null && how.corrected === true ? { ...found, check: null } : found;
  if (attempt === null || (attempt.provider === DEMO_PAYMENT_KEY && how.words === undefined)) return 0;
  const now = owedNow(attempt);
  if (now === null) return 0;
  const at = (deps.now ?? Date.now)();
  // Just decided, and what the bank gave back is about to be written down: what is left is told then.
  if (attempt.dispute?.state === 'closed' && (await bankDecides(deps.meta, attempt, at))) return 0;
  const online = await owedLeft(deps.meta, attempt);
  const { byHand } = attempt.problem ?? {};
  // Money that was not paid online is nothing the bank decides on.
  const open = attempt.dispute?.state === 'open' && online !== null;
  const left = open || byHand === undefined ? online : sumAmounts([online ?? '0', byHand]);
  if (left === null) return 0;
  const last = await owedTold(deps.meta, now);
  const anew = how.corrected === true || (last.told && last.left !== null && compareAmounts(left, last.left) === 1);
  if (!anew && (last.told || at - now.since > TELL_WITHIN_MS)) return 0;
  const mark: OwedMark = { ...now, at: anew ? at : now.at, left };
  const reason = attempt.problem?.reason ?? null;
  return tellPaymentManagers(deps.notices ?? { meta: deps.meta, ...(deps.now === undefined ? {} : { now: deps.now }) }, {
    kind: 'payments.needs-look',
    about: `${owedAbout(attempt.id)}:${String(mark.at)}:${mark.amount ?? ''}:${mark.state ?? ''}${byHand === undefined ? '' : `:${byHand}`}`,
    mark: { attemptId: mark.attemptId, at: mark.at, amount: mark.amount, state: mark.state, left },
    urgent: attempt.mode === 'live',
    actionUrl: '/studio/payments?tab=activity',
    words: (locale) => (open ? owedDisputedWords(attempt, left, locale, attempt.problem?.waits === true) : online === null && attempt.mode === 'live' ? byHandWords(attempt.payableLabel, left, attempt.takenCurrency ?? attempt.currency, locale) : (attempt.problem?.unanswered === true ? plainWords : (how.words ?? plainWords))(locale, attempt, left, reason)),
  }).catch(() => 0);
}

const plainWords: OwedWording = (locale, attempt, amount, reason) => owedWords(attempt, amount, locale, reason);

/**
 * What time says of money a dispute holds back: a few days before it is due by
 * law, and once a dispute has been open for so long that its end may have been
 * missed.
 */
export async function tellOwedInTime(deps: MarkDeps, attempt: PaymentAttempt): Promise<number> {
  const mark = openMark(attempt);
  const { dispute } = attempt;
  if (mark === null || dispute?.state !== 'open' || attempt.mode !== 'live' || attempt.provider === DEMO_PAYMENT_KEY || attempt.flaggedAt === null) return 0;
  const at = (deps.now ?? Date.now)();
  const left = await owedLeft(deps.meta, attempt);
  if (left === null) return 0;
  const say = (about: string, words: (values: (locale: string) => Record<string, string>, locale: string) => NoticeWords) =>
    tellPaymentManagers(deps.notices ?? { meta: deps.meta, ...(deps.now === undefined ? {} : { now: deps.now }) }, {
      kind: 'payments.needs-look',
      about: `${owedAbout(attempt.id)}:${about}`,
      urgent: true,
      actionUrl: '/studio/payments?tab=activity',
      words: (locale) => words((one) => ({ amount: noticeMoney(left, attempt.takenCurrency ?? attempt.currency, one), label: attempt.payableLabel, provider: providerName(attempt.provider) }), locale),
    }).catch(() => 0);
  let told = 0;
  const { due } = mark;
  // Told of it within those days for the first time, that was the reminder.
  if (due !== undefined && at >= due - DUE_SOON_MS && at < due + TELL_WITHIN_MS && Math.max(attempt.flaggedAt, dispute.at) < due - DUE_SOON_MS) {
    told += await say(`due:${String(due)}`, (values, locale) => ({
      title: { key: 'look.owedDueTitle', fallback: 'A refund is due soon' },
      body: { key: 'look.owedDue', fallback: '{amount} for {label} is to be given back by {date}, and the payment is still disputed. Do not pay it another way: answer the dispute, or accept it at {provider}, and the bank gives the money back.' },
      values: { ...values(locale), date: noticeDay(due, locale) },
    }));
  }
  if (at - dispute.at >= DISPUTE_LONG_MS) {
    told += await say(`long:${String(dispute.at)}`, (values, locale) => ({
      title: { key: 'look.owedLongTitle', fallback: 'A dispute is still open' },
      body: { key: 'look.owedLong', fallback: '{amount} is still owed back for {label}, and its dispute has been open for {days} days. Look at {provider} how it stands. If it was won, give the refund there. If it was lost, the bank gave the money back, and nothing more is owed.' },
      values: { ...values(locale), days: String(Math.floor((at - dispute.at) / DAY_MS)) },
    }));
  }
  return told;
}

/** The money of a payment moved: what waited for its dispute is asked for once that is decided, and the managers hear where owed money stands now. */
export async function disputeMoved(deps: MarkDeps & { enqueue?: Enqueue | undefined }, attemptId: string): Promise<void> {
  const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  if (attempt === null || attempt.dispute === null) return;
  // Not queued now, it is by the payment watch.
  await askAfterDispute(deps, attempt).catch(() => 0);
  await tellOwed(deps, attempt.id);
}
