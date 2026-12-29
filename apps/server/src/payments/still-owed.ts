// SPDX-License-Identifier: MIT
/**
 * WHAT IS STILL OWED BACK OF A PAYMENT, worked out in one place.
 *
 *   owed = due - given - on its way - ticked off - taken by the bank
 *
 * and never more than is left of what was paid. Whatever the money goes back
 * for (a withdrawal, a notice, an end by staff, a purchase withdrawn from, a
 * cancelled order, a pause fee), it says what is due (`DueBack`) and asks here
 * for the rest: under the payment's hold right before each sending, and as it
 * marks or tells.
 *
 * Given and on its way are the refunds of the payment made since it became
 * due, whoever made them: Adminium, staff in Payments, or somebody in the
 * payment service's own dashboard, also while Adminium's own is on its way.
 * What a lost dispute took is a refund row too, and counts whenever it was. A
 * refund from before was for something else: it only lowers what is left.
 *
 * Ticked off is what a person marked as paid another way. It is kept with the
 * payment (`owedGiven`), so it counts after its mark is gone.
 *
 * What the payment service says it gave back and nobody heard of
 * (`refundsSaid`) is kept there too. It lowers what is left of the payment, but
 * nothing says when it was given or what for: a sum it could be a part of is
 * not sent by itself, and a person looks (`unsure`).
 */
import { addAmounts, compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { jobsRepo, paymentAttemptsRepo, REFUND_NOT_SENT, refundsRepo, sumAmounts, type AttemptProblem, type GivenOtherwise, type MetaDb, type PaymentAttempt, type RefundRow } from '@adminium/meta';

/** What a payment is flagged with when its money is to go back, and nothing sends it by itself. */
export const REFUND_OWED = 'REFUND_OWED';

/** A refund that was made or is on its way. */
export const stands = (one: Pick<RefundRow, 'state'>): boolean => one.state !== 'failed' && one.state !== 'cancelled';

/** What was kept with such a refund before it had a word of its own (`failedAs`). Only read, never written: a row may still say it. */
const NO_ANSWER_BEFORE = 'The payment service never answered, so this refund may have been made. Look there first.';

/**
 * A refund left to a person because nothing says whether it was made. Known by its word (`failedAs`), never by what a
 * screen says; one with a word this version does not know is left to a person too.
 */
export const neverAnswered = (one: Pick<RefundRow, 'state' | 'failedAs' | 'failureMessage'>): boolean => one.state === 'failed' && (one.failedAs !== null || one.failureMessage === NO_ANSWER_BEFORE);

/** One of those that never went out: the service could not be asked. */
export const neverSent = (one: Pick<RefundRow, 'state' | 'failedAs'>): boolean => one.state === 'failed' && one.failedAs === REFUND_NOT_SENT;

/** Whether a payment has such a refund: nothing more of it is sent by itself, for some of it may have gone back. */
export const hasUnanswered = async (meta: MetaDb, attemptId: string): Promise<boolean> => (await refundsRepo(meta).forAttempt(attemptId)).some(neverAnswered);

export const smaller = (a: string, b: string): string => (compareAmounts(a, b) === 1 ? b : a);

const above = (amount: string): boolean => compareAmounts(amount, '0') === 1;

const sumOf = (rows: readonly { amount: string }[]): string => sumAmounts(rows.map((one) => one.amount));

const scaleOf = (attempt: Pick<PaymentAttempt, 'takenCurrency' | 'currency'>): number => currencyScale(attempt.takenCurrency ?? attempt.currency);

/** `from` less `what`, never below nothing, in the places its currency is written in. */
const lessOf = (attempt: Pick<PaymentAttempt, 'takenCurrency' | 'currency'>, from: string, what: string): string => {
  const left = subtractAmounts(from, what, scaleOf(attempt));
  return left === null || !above(left) ? '0' : left;
};

/** What may still be refunded of an attempt: taken less what refunds hold. */
export function refundableOf(attempt: Pick<PaymentAttempt, 'takenAmount' | 'takenCurrency' | 'currency' | 'refundCommitted'> & { reader?: PaymentAttempt['reader'] | undefined }): string {
  if (attempt.takenAmount === null) return '0';
  // A card reader payment gives back what was asked: its tip was the staff's.
  return lessOf(attempt, attempt.reader?.asked ?? attempt.takenAmount, attempt.refundCommitted);
}

/** Whether a refund stood at a moment: made by then, and not failed before it. */
const stoodAt = (row: RefundRow, at: number): boolean => row.createdAt <= at && (stands(row) || row.updatedAt > at);

/** What a person ticked off with the mark that is on the payment now: what it showed them then. Null once that is kept with the payment. */
function tickedNow(attempt: PaymentAttempt, refunds: readonly RefundRow[]): { amount: string; at: number } | null {
  const { problem, check, flaggedAt, owedGiven } = attempt;
  if (problem?.code !== REFUND_OWED || problem.waits === true || check === null || flaggedAt === null) return null;
  if (owedGiven.some((one) => one.how === 'checked' && one.at === check.at)) return null;
  const by = refunds.filter((one) => stoodAt(one, check.at));
  const room = lessOf(attempt, attempt.reader?.asked ?? attempt.takenAmount ?? '0', sumAmounts([sumOf(by), sumOf(owedGiven.filter((one) => one.at <= check.at))]));
  const said = problem.amount === undefined ? room : lessOf(attempt, problem.amount, sumOf(by.filter((one) => one.createdAt >= flaggedAt)));
  const amount = attempt.takenAmount === null ? said : smaller(said, room);
  return above(amount) ? { amount, at: check.at } : null;
}

/** What was given back otherwise than by a refund here: since a moment, before one, ticked off or named by the service alone. */
export function givenOtherwise(attempt: PaymentAttempt, refunds: readonly RefundRow[], of: { since?: number | null; until?: number | null; how?: GivenOtherwise['how'] } = {}): string {
  const now = tickedNow(attempt, refunds);
  const { since = null, until = null, how } = of;
  return sumOf([...attempt.owedGiven, ...(now === null ? [] : [{ ...now, how: 'checked' as const }])].filter((one) => (how === undefined || one.how === how) && (since === null || one.at >= since) && (until === null || one.at < until)));
}

/** The moment a refund was made. One heard of from the service was made when that says, give or take its clock; else when it was heard of. */
const madeAt = (row: RefundRow): number => (row.source === 'provider' && row.occurredAt !== null ? Math.min(row.createdAt, row.occurredAt + AT_ONCE_MS) : row.createdAt);

/** The most that may still go back of a payment, whatever for: what refunds left of it, less what was given back otherwise. */
export const roomOf = (attempt: PaymentAttempt, refunds: readonly RefundRow[]): string => lessOf(attempt, refundableOf(attempt), givenOtherwise(attempt, refunds));

/** What is due back of a payment, all of it. */
export interface DueBack {
  /** The sum; null for everything the payment holds. */
  amount: string | null;
  /** Since when. Null while it is not due yet: then only what has the key counts towards it. */
  since: number | null;
  /** The key Adminium's own refund of it has. */
  key: string;
  /** Keys of refunds that are a part of it whenever they were made. */
  parts?: readonly string[];
  /**
   * For a sum the app worked out: the keys of every refund that stood at `since`, each a part of it. What was heard of
   * later was on nobody's books then, whenever it was made.
   */
  earlier?: readonly string[] | undefined;
}

export interface StillOwed {
  /** What is to go back now, no more than the payment has left. */
  amount: string;
  /** The same, whatever the payment has left: nothing where all of it was given. */
  left: string;
  /** Adminium's own refund of it, made or failed. */
  own: RefundRow | null;
  /** The service named money it gave back that nobody heard of: `amount` may have been given in it. */
  unsure: boolean;
}

/**
 * What of `due` is still to go back of a payment. Read under the payment's
 * hold where something is sent or marked by it. `asOf`: as it stood then.
 */
export async function owedOf(held: MetaDb, attempt: PaymentAttempt, due: DueBack, asOf: number | null = null): Promise<StillOwed> {
  const refunds = (await refundsRepo(held).forAttempt(attempt.id)).filter((one) => asOf === null || one.createdAt < asOf);
  const own = refunds.find((one) => one.idempotencyKey === due.key) ?? null;
  // Taken, and its amount not on record yet: nothing says less is left.
  const room = attempt.takenAmount === null ? null : asOf === null ? roomOf(attempt, refunds) : lessOf(attempt, attempt.takenAmount, sumAmounts([sumOf(refunds.filter(stands)), givenOtherwise(attempt, refunds, { until: asOf })]));
  const { amount: whole, since, earlier } = due;
  if (whole === null) return { amount: room ?? '0', left: room ?? '0', own, unsure: false };
  const before = (row: RefundRow): boolean => (earlier === undefined ? row.source === 'dispute' || due.parts?.includes(row.idempotencyKey) === true : earlier.includes(row.idempotencyKey));
  const gave = refunds.filter((row) => stands(row) && (row === own || before(row) || (since !== null && (earlier === undefined ? madeAt(row) : row.createdAt) >= since)));
  const left = lessOf(attempt, whole, sumAmounts([sumOf(gave), since === null ? '0' : givenOtherwise(attempt, refunds, { since, until: asOf, how: 'checked' })]));
  const amount = room === null ? left : smaller(left, room);
  return { amount, left, own, unsure: since !== null && above(amount) && above(givenOtherwise(attempt, refunds, { since: earlier === undefined ? since : null, until: asOf, how: 'service' })) };
}

/**
 * How much of a payment marked "Refund owed" is still to give back: less what
 * was given back since it was marked, asked and on its way included. Null
 * where nothing is owed any more: paid, or looked at by a person.
 */
export async function owedLeft(meta: MetaDb, attempt: PaymentAttempt): Promise<string | null> {
  if (attempt.problem?.code !== REFUND_OWED || attempt.check !== null || attempt.flaggedAt === null) return null;
  const refunds = await refundsRepo(meta).forAttempt(attempt.id);
  const room = roomOf(attempt, refunds);
  const { amount } = attempt.problem;
  const owed = amount === undefined ? room : smaller(lessOf(attempt, amount, sumOf(refunds.filter((one) => stands(one) && one.createdAt >= attempt.flaggedAt!))), room);
  return above(owed) ? owed : null;
}

/** What a person ticked off is kept with the payment, before the mark they ticked goes. */
async function keepTicked(held: MetaDb, attempt: PaymentAttempt): Promise<void> {
  const ticked = tickedNow(attempt, attempt.check === null ? [] : await refundsRepo(held).forAttempt(attempt.id));
  if (ticked !== null) await paymentAttemptsRepo(held).setOwedGiven(attempt.id, [...attempt.owedGiven, { ...ticked, how: 'checked' }]);
}

/** What a mark nobody saw to says is owed beside the payment itself: money that was not paid online. */
const handOf = (attempt: PaymentAttempt): string | undefined => (attempt.problem?.code === REFUND_OWED && attempt.check === null ? attempt.problem.byHand : undefined);

/** A mark only for money that was not paid online: the payment itself owes nothing. */
export const onlyByHand = (mark: AttemptProblem | null): boolean => mark?.byHand !== undefined && mark.amount !== undefined && !above(mark.amount);

/** The sentence kept with a mark for money that was not paid online. */
export const handMessage = (attempt: PaymentAttempt, sum: string): string => `${sum} ${attempt.takenCurrency ?? attempt.currency} of ${attempt.payableLabel} is owed back and was not paid online. Someone who may refund gives it back by hand.`;

/** Marks a payment "Refund owed" anew, for a person who has not seen it. What was marked beside it, not paid online, is still owed. */
export async function markAnew(held: MetaDb, attempt: PaymentAttempt, problem: AttemptProblem, at: number): Promise<boolean> {
  const byHand = problem.byHand ?? handOf(attempt);
  await keepTicked(held, attempt);
  return paymentAttemptsRepo(held).flagRecorded(attempt.id, { ...problem, ...(problem.unanswered === undefined ? stillUnanswered(attempt) : {}), ...(byHand === undefined ? {} : { byHand }) }, at);
}

/** What a mark nobody saw to says of a refund without an answer: a person still looks at the service first, whatever else is owed. */
export const stillUnanswered = (attempt: PaymentAttempt): { unanswered?: true; unsent?: true } =>
  attempt.problem?.code === REFUND_OWED && attempt.check === null && attempt.problem.unanswered === true ? { unanswered: true, ...(attempt.problem.unsent === true ? { unsent: true as const } : {}) } : {};

/**
 * Marks a payment for a refund that has just been given up without an answer:
 * a person looks at the payment service first. One marked already keeps what
 * it says is owed. A refund asked since then was a part of that. `unsent`:
 * nothing of it went out; said only where that holds for all that is marked.
 */
export async function markUnanswered(held: MetaDb, attempt: PaymentAttempt, refund: Pick<RefundRow, 'amount' | 'createdAt'>, unsent: boolean, at: number): Promise<boolean> {
  const left = await owedLeft(held, attempt);
  const room = roomOf(attempt, await refundsRepo(held).forAttempt(attempt.id));
  const both = left === null ? refund.amount : refund.createdAt >= attempt.flaggedAt! ? (compareAmounts(left, refund.amount) === 1 ? left : refund.amount) : (addAmounts(left, refund.amount, scaleOf(attempt)) ?? room);
  const amount = smaller(both, room);
  if (!above(amount)) return false;
  const due = left === null ? undefined : attempt.problem?.due;
  const before = stillUnanswered(attempt);
  const nothing = unsent && (before.unanswered === undefined || before.unsent === true);
  const what = `The refund of ${amount} ${attempt.takenCurrency ?? attempt.currency} for ${attempt.payableLabel}`;
  const message = nothing ? `${what} was not sent yet: the payment service could not be asked. Check there that nobody gave it back by hand, then send it.` : `${what} was asked of the payment service, and no answer came. It may have been made: look there first.`;
  return markAnew(held, attempt, { code: REFUND_OWED, message, amount, unanswered: true, ...(nothing ? { unsent: true as const } : {}), ...(due === undefined ? {} : { due }) }, at);
}

/**
 * Takes the mark "Refund owed" off a payment that owes nothing now. One that only waited for the bank goes without a
 * trace. One a person checked stays where a lost dispute gave the money back: they saw to it, and are not asked again
 * should the bank's money come back. What it says beside it of money not paid online stays.
 */
export async function clearOwed(held: MetaDb, attempt: PaymentAttempt, at: number): Promise<void> {
  if (attempt.problem?.code !== REFUND_OWED || (attempt.check !== null && attempt.dispute?.outcome === 'lost')) return;
  const attempts = paymentAttemptsRepo(held);
  const byHand = handOf(attempt);
  if (byHand !== undefined) {
    // What was not paid online is owed until a person says otherwise.
    if (!onlyByHand(attempt.problem)) await attempts.flagRecorded(attempt.id, { code: REFUND_OWED, message: handMessage(attempt, byHand), amount: '0', byHand }, at, undefined, attempt.flaggedAt ?? at);
    return;
  }
  if (attempt.problem.waits === true) return void (await attempts.unflagWaiting(attempt.id, REFUND_OWED, at));
  await keepTicked(held, attempt);
  await attempts.flagRecorded(attempt.id, null, at, REFUND_OWED);
}

/** What the service had named before a refund of its own was heard of, that this one may be. `made`: when it was, where the service says. */
const named = (attempt: PaymentAttempt, made: number | null): GivenOtherwise[] => attempt.owedGiven.filter((one) => one.how === 'service' && (made === null || made <= one.at + AT_ONCE_MS));

/** When the service first spoke of a refund of this sum nobody had heard of; null where it did not. */
export function saidAt(attempt: PaymentAttempt, amount: string, made: number | null): number | null {
  const said = named(attempt, made);
  return said.length === 0 || compareAmounts(sumOf(said), amount) === -1 ? null : Math.min(...said.map((one) => one.at));
}

/** Takes a sum off what the service had named; `of`: the refund that was heard of itself. What was ticked off meanwhile is kept as it was shown. */
async function takeOff(held: MetaDb, attempt: PaymentAttempt, from: readonly GivenOtherwise[], amount: string, of: string | null): Promise<void> {
  const ticked = tickedNow(attempt, attempt.check === null ? [] : (await refundsRepo(held).forAttempt(attempt.id)).filter((one) => one.id !== of));
  let left = amount;
  const given = attempt.owedGiven.flatMap((one) => {
    if (!from.includes(one)) return [one];
    const rest = lessOf(attempt, one.amount, left);
    left = lessOf(attempt, left, one.amount);
    return above(rest) ? [{ ...one, amount: rest }] : [];
  });
  await paymentAttemptsRepo(held).setOwedGiven(attempt.id, ticked === null ? given : [...given, { ...ticked, how: 'checked' }]);
}

/** A refund the service had spoken of was heard of itself: it counts as that from now on, and what is owed is looked at again. */
export async function heardOf(held: MetaDb, attempt: PaymentAttempt, refund: Pick<RefundRow, 'id' | 'amount'>, made: number | null): Promise<void> {
  const said = named(attempt, made);
  if (said.length === 0) return;
  await takeOff(held, attempt, said, refund.amount, refund.id);
  await lookAgain(held, attempt.id);
}

/** The service names less than it did: a refund it had spoken of failed. `more` too much is on record of it, and is owed again where it had counted. */
export async function namedLess(held: MetaDb, attempt: PaymentAttempt, more: string): Promise<void> {
  const said = attempt.owedGiven.filter((one) => one.how === 'service');
  if (said.length === 0) return;
  await takeOff(held, attempt, said, more, null);
  await lookAgain(held, attempt.id, { less: true });
}

// ─── Looked at again ────────────────────────────────────────────────────────

/** Looks once more at what is owed on a payment, and on the others of the same record (`withdrawals.ts`). */
export const PAYMENTS_OWED_AGAIN_JOB = 'payments.owed-again';

/** Queues that look, on the store the news is written on. `less`: less was given back than was thought. `ask`: the service is asked first. */
export async function lookAgain(held: MetaDb, attemptId: string, how: { less?: true; ask?: true } = {}): Promise<void> {
  await jobsRepo(held).enqueue({ kind: PAYMENTS_OWED_AGAIN_JOB, payload: { attemptId, ...how }, maxAttempts: 20 });
}

/** Money went back on one payment of a record: what is marked owed on its others may be less now. */
export async function othersLookedAt(held: MetaDb, attempt: PaymentAttempt): Promise<void> {
  if (attempt.payable.connectionId === null) return;
  const others = await paymentAttemptsRepo(held).forPayable(attempt.payable, 50);
  if (others.some((one) => one.id !== attempt.id && one.problem?.code === REFUND_OWED && one.check === null)) await lookAgain(held, attempt.id);
}

/** How long after money became owed it is sent by what is known here alone. Later (a server was stopped), the payment service is asked first what it gave back. */
export const AT_ONCE_MS = 10 * 60_000;

/** What the payment service says it gave back: nothing that was not known here, something that was not (written down now), it cannot be told, or it can and did not answer in time. */
export type RefundsSaid = 'known' | 'more' | 'unknown' | 'silent';
