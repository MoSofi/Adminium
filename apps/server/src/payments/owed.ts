// SPDX-License-Identifier: MIT
/**
 * "REFUND OWED": money Adminium meant to give back by itself, and could not.
 *
 * One mark on the payment and one notice to the payment managers, whatever the
 * refund was for: a purchase withdrawn from (`withdrawals.ts`), or a booking
 * or an order cancelled (`refund-moves.ts`). The mark carries the sum and the
 * payment service's own reason. Nothing is asked of the service again by
 * itself: a person gives the money back, there or another way.
 */
import { compareAmounts, DEMO_PAYMENT_KEY } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { paymentAttemptsRepo, sumAmounts, type MetaDb, type PaymentAttempt } from '@adminium/meta';

import { owedAbout, owedWords, tellPaymentManagers } from './notices.js';
import { exactAmount } from './payables.js';
import { asAttemptWriter, refundableOf, type RefundDeps } from './refunds.js';

/** What a payment is flagged with when its money is to go back, and nothing sends it by itself. */
export const REFUND_OWED = 'REFUND_OWED';

export type MarkDeps = Pick<RefundDeps, 'meta' | 'notices'> & { now?: (() => number) | undefined };

/** A payment marked "Refund owed" that nobody has checked. */
export const openMark = (attempt: PaymentAttempt) => (attempt.problem?.code === REFUND_OWED && attempt.check === null ? attempt.problem : null);

/** A payment marked since a moment, checked or paid back meanwhile or not. */
export const markedSince = (attempt: PaymentAttempt, since: number): boolean => attempt.flaggedAt !== null && attempt.flaggedAt >= since;

export const saidReason = (reason: string | null) => (reason === null ? {} : { reason });

/** A sum in the places its currency is written in. */
export const written = (attempt: PaymentAttempt, sum: string): string => exactAmount(sum, currencyScale(attempt.takenCurrency ?? attempt.currency)) ?? sum;

export const smaller = (a: string, b: string): string => (compareAmounts(a, b) === 1 ? b : a);

/** What is owed on a payment, worked out while it is held; null for nothing. */
export interface Owes {
  /** Marked for this already: it is neither marked nor told again. */
  marked: (attempt: PaymentAttempt) => boolean;
  amount: (held: MetaDb, attempt: PaymentAttempt) => Promise<string | null>;
  message: (attempt: PaymentAttempt, amount: string) => string;
  reason: (held: MetaDb, attempt: PaymentAttempt) => Promise<string | null>;
}

/**
 * Marks one payment "Refund owed" for a person, and tells the payment
 * managers. One marked before for something else keeps that: the new sum is
 * added to it, and both are said.
 */
export async function markOwed(deps: MarkDeps, attemptId: string, owes: Owes): Promise<void> {
  const marked = await asAttemptWriter(deps.meta, attemptId, async (held, attempt) => {
    const holds = refundableOf(attempt);
    if (holds === '0' || owes.marked(attempt)) return null;
    const amount = await owes.amount(held, attempt);
    if (amount === null) return null;
    const earlier = openMark(attempt);
    const message = owes.message(attempt, amount);
    const sum = earlier === null ? amount : earlier.amount === undefined ? holds : written(attempt, sumAmounts([earlier.amount, amount]));
    const at = (deps.now ?? Date.now)();
    const all = smaller(sum, holds);
    const reason = await owes.reason(held, attempt);
    const flagged = await paymentAttemptsRepo(held).flagRecorded(attempt.id, { code: REFUND_OWED, message: earlier === null ? message : `${message} Owed before: ${earlier.message}`, amount: all, ...saidReason(reason) }, at);
    return flagged ? { attempt, amount: all, at, reason } : null;
  });
  if (marked !== null) await tellOwed(deps, marked);
}

/** The payment managers are told of the sum, once a mark. */
export async function tellOwed(deps: MarkDeps, owes: { attempt: PaymentAttempt; amount: string; at: number; reason: string | null }): Promise<void> {
  const { attempt, amount } = owes;
  if (attempt.provider === DEMO_PAYMENT_KEY) return;
  await tellPaymentManagers(deps.notices ?? { meta: deps.meta }, {
    kind: 'payments.needs-look',
    about: `${owedAbout(attempt.id)}:${String(owes.at)}`,
    mark: { attemptId: attempt.id, at: owes.at },
    urgent: attempt.mode === 'live',
    actionUrl: '/studio/payments?tab=activity',
    words: (locale) => owedWords(attempt, amount, locale, owes.reason),
  }).catch(() => 0);
}
