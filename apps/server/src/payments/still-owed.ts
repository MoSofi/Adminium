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
 * payment service's own dashboard. What a lost dispute took is a refund row
 * too, and counts whenever it was. A refund from before was for something else: it only lowers what is
 * left. So was what staff gave while Adminium's own refund had it covered.
 *
 * Ticked off is what a person marked as paid another way. It is kept with the
 * payment (`owedGiven`), so it counts after its mark is gone. So is what the
 * payment service says it gave back and nobody heard of (`refundsSaid`).
 */
import { compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { paymentAttemptsRepo, refundsRepo, sumAmounts, type AttemptProblem, type MetaDb, type PaymentAttempt, type RefundRow } from '@adminium/meta';

/** What a payment is flagged with when its money is to go back, and nothing sends it by itself. */
export const REFUND_OWED = 'REFUND_OWED';

/** A refund that was made or is on its way. */
export const stands = (one: Pick<RefundRow, 'state'>): boolean => one.state !== 'failed' && one.state !== 'cancelled';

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

/** What a person ticked off with the mark that is on the payment now: its sum, less what was given back by then. */
function tickedNow(attempt: PaymentAttempt, refunds: readonly RefundRow[]): { amount: string; at: number } | null {
  const { problem, check, flaggedAt } = attempt;
  if (problem?.code !== REFUND_OWED || problem.waits === true || check === null || flaggedAt === null) return null;
  const by = refunds.filter((one) => stoodAt(one, check.at));
  const amount = problem.amount === undefined ? lessOf(attempt, attempt.takenAmount ?? '0', sumOf(by)) : lessOf(attempt, problem.amount, sumOf(by.filter((one) => one.createdAt >= flaggedAt)));
  return above(amount) ? { amount, at: check.at } : null;
}

/** What was given back since a moment otherwise than by a refund here; `since` null: at any time. */
export function givenOtherwise(attempt: PaymentAttempt, refunds: readonly RefundRow[], since: number | null = null, until: number | null = null): string {
  const now = tickedNow(attempt, refunds);
  return sumOf([...attempt.owedGiven, ...(now === null ? [] : [now])].filter((one) => (since === null || one.at >= since) && (until === null || one.at < until)));
}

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
}

export interface StillOwed {
  /** What is to go back now, no more than the payment has left. */
  amount: string;
  /** The same, whatever the payment has left: nothing where all of it was given. */
  left: string;
  /** Adminium's own refund of it, made or failed. */
  own: RefundRow | null;
}

/**
 * What of `due` is still to go back of a payment. Read under the payment's
 * hold where something is sent or marked by it. `asOf`: as it stood then.
 */
export async function owedOf(held: MetaDb, attempt: PaymentAttempt, due: DueBack, asOf: number | null = null): Promise<StillOwed> {
  const refunds = (await refundsRepo(held).forAttempt(attempt.id)).filter((one) => asOf === null || one.createdAt < asOf);
  const own = refunds.find((one) => one.idempotencyKey === due.key) ?? null;
  // Taken, and its amount not on record yet: nothing says less is left.
  const room = attempt.takenAmount === null ? null : asOf === null ? roomOf(attempt, refunds) : lessOf(attempt, attempt.takenAmount, sumAmounts([sumOf(refunds.filter(stands)), givenOtherwise(attempt, refunds, null, asOf)]));
  const { amount: whole, since } = due;
  if (whole === null) return { amount: room ?? '0', left: room ?? '0', own };
  /** What each refund gave of it, oldest first. */
  const gave: { row: RefundRow; amount: string }[] = [];
  /** What was open of it at a moment, by what stood then. */
  const openAt = (at: number): string => lessOf(attempt, whole, sumAmounts([sumOf(gave.filter((one) => stoodAt(one.row, at))), since === null ? '0' : givenOtherwise(attempt, refunds, since, at)]));
  for (const row of [...refunds].sort((a, b) => a.createdAt - b.createdAt)) {
    if (row === own || row.source === 'dispute' || due.parts?.includes(row.idempotencyKey) === true) gave.push({ row, amount: row.amount });
    else if (since === null || row.createdAt < since) continue;
    // Made by a person while Adminium's own stood: only what was open of it then, the rest was given on top.
    else gave.push({ row, amount: own !== null && own.createdAt < row.createdAt && stoodAt(own, row.createdAt) ? smaller(row.amount, openAt(row.createdAt)) : row.amount });
  }
  const left = lessOf(attempt, whole, sumAmounts([sumOf(gave.filter((one) => stands(one.row))), since === null ? '0' : givenOtherwise(attempt, refunds, since, asOf)]));
  return { amount: room === null ? left : smaller(left, room), left, own };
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

/** Marks a payment "Refund owed" anew, for a person who has not seen it. */
export async function markAnew(held: MetaDb, attempt: PaymentAttempt, problem: AttemptProblem, at: number): Promise<boolean> {
  await keepTicked(held, attempt);
  return paymentAttemptsRepo(held).flagRecorded(attempt.id, problem, at);
}

/**
 * Takes the mark "Refund owed" off a payment that owes nothing now. One that only waited for the bank goes without a
 * trace. One a person checked stays where a lost dispute gave the money back: they saw to it, and are not asked again
 * should the bank's money come back.
 */
export async function clearOwed(held: MetaDb, attempt: PaymentAttempt, at: number): Promise<void> {
  if (attempt.problem?.code !== REFUND_OWED || (attempt.check !== null && attempt.dispute?.outcome === 'lost')) return;
  const attempts = paymentAttemptsRepo(held);
  if (attempt.problem.waits === true) return void (await attempts.unflagWaiting(attempt.id, REFUND_OWED, at));
  await keepTicked(held, attempt);
  await attempts.flagRecorded(attempt.id, null, at, REFUND_OWED);
}

/** When the service first spoke of a refund of this sum nobody had heard of; null where it did not. */
export function saidAt(attempt: PaymentAttempt, amount: string): number | null {
  const said = attempt.owedGiven.filter((one) => one.how === 'service');
  return said.length === 0 || compareAmounts(sumOf(said), amount) === -1 ? null : Math.min(...said.map((one) => one.at));
}

/** A refund the service had spoken of was heard of itself: it counts as that from now on. */
export async function heardOf(held: MetaDb, attempt: PaymentAttempt, amount: string): Promise<void> {
  if (!attempt.owedGiven.some((one) => one.how === 'service')) return;
  let left = amount;
  const given = attempt.owedGiven.flatMap((one) => {
    if (one.how !== 'service') return [one];
    const rest = lessOf(attempt, one.amount, left);
    left = lessOf(attempt, left, one.amount);
    return above(rest) ? [{ ...one, amount: rest }] : [];
  });
  await paymentAttemptsRepo(held).setOwedGiven(attempt.id, given);
}

/** How long after money became owed it is sent by what is known here alone. Later (a server was stopped), the payment service is asked first what it gave back. */
export const AT_ONCE_MS = 10 * 60_000;

/** What the payment service says it gave back: nothing that was not known here, something that was not (written down now), or it cannot be told. */
export type RefundsSaid = 'known' | 'more' | 'unknown';
