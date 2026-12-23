// SPDX-License-Identifier: MIT
/**
 * A PERIOD'S MONEY, after it was paid. A period's charge is a payment attempt
 * like any other, so its refunds and disputes are the payment half's: their
 * rows, holds, notices and the record's refund all happen there. What a
 * membership reads of them is one thing, its period's state:
 *
 *   - refunded: what was taken is all given back, by a refund (asked here or
 *     made at the service) or by a lost dispute, which the payment half
 *     records as a refund. That period paid for nothing: paid-through no
 *     longer counts it. A partial refund (a goodwill gesture) changes nothing.
 *   - disputed: a dispute is open. It only flags the period; the member keeps
 *     the time while the dispute may still be won.
 *   - paid: otherwise, again (a won dispute, a refund that failed).
 *
 * Whenever the payment half moves such an attempt's money it queues the
 * membership's settle, which reads this and writes the period down. A charge
 * paid by link is not settled: only an ended membership's is looked at again.
 */
import { compareAmounts } from '@adminium/add-on-contracts';
import { membershipsRepo, paymentAttemptsRepo, refundsRepo, sumAmounts, type MembershipPeriodState, type MetaDb, type PaymentAttempt, type RefundRow } from '@adminium/meta';

import { enqueueMembershipSettle, periodPaidJob } from './settle-job.js';

/** The state a paid period's money puts it in. */
export function moneyStateOf(attempt: Pick<PaymentAttempt, 'takenAmount' | 'takenCurrency' | 'currency' | 'dispute'>, refunds: readonly Pick<RefundRow, 'state' | 'amount' | 'currency'>[]): Extract<MembershipPeriodState, 'paid' | 'refunded' | 'disputed'> {
  const currency = attempt.takenCurrency ?? attempt.currency;
  const back = sumAmounts(refunds.filter((row) => row.state === 'succeeded' && row.currency === currency).map((row) => row.amount));
  if (attempt.takenAmount !== null && compareAmounts(back, attempt.takenAmount) !== -1) return 'refunded';
  if (attempt.dispute?.state === 'open') return 'disputed';
  return 'paid';
}

/** The money of a paid period's attempt, read now. */
export async function moneyStateOfAttempt(meta: MetaDb, attemptId: string): Promise<Extract<MembershipPeriodState, 'paid' | 'refunded' | 'disputed'> | null> {
  const attempt = await paymentAttemptsRepo(meta).byId(attemptId);
  if (attempt === null) return null;
  return moneyStateOf(attempt, await refundsRepo(meta).forAttempt(attemptId));
}

/**
 * Told by the payment half that an attempt's money moved (a refund done or
 * failed, a dispute opened or closed): a membership period's queues its
 * membership's settle. A pay link's has no service to settle from: once its
 * membership ended with money to give back, the charge itself is looked at
 * again (`give-back.ts`). Any other attempt is none of this.
 *
 * Always a job, never a call: a give-back holds its charge's turn while it asks
 * the service, and what the service answers is told here. Looking again from
 * here would wait for itself.
 */
export async function periodMoneyMoved(deps: { meta: MetaDb } & Parameters<typeof enqueueMembershipSettle>[0], attempt: Pick<PaymentAttempt, 'id' | 'subscription'>): Promise<void> {
  const repo = membershipsRepo(deps.meta);
  const period = await repo.periodByAttempt(attempt.id);
  if (period === null) return;
  // Paid by link, nothing settles it: what an ended membership was to be given back is looked at as when the charge was recorded.
  if (!attempt.subscription) {
    if ((await repo.get(period.membershipId))?.status === 'ended') await deps.enqueue?.(periodPaidJob(attempt));
    return;
  }
  await enqueueMembershipSettle(deps, period.membershipId);
}
