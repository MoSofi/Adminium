// SPDX-License-Identifier: MIT
/** The refund rows that say what a customer's bank took with a lost dispute, and how they are known. */
import type { PaymentAttempt, RefundRow } from '@adminium/meta';

/** The key of the refund row a lost dispute makes: one per dispute, by when it started. */
export function disputeKeyOf(attempt: { id: string; dispute: NonNullable<PaymentAttempt['dispute']> }): string {
  return `dispute:${attempt.id}:${String(attempt.dispute.at)}`.slice(0, 80);
}

/** The keys of what a lost dispute took besides its own row: one for each refund that was to be a part of it and failed. */
export const moreKeyOf = (dispute: number, refundId: string): string => `dispute+${String(dispute)}:${refundId}`.slice(0, 80);

/** Whether a refund row is money the bank took with this dispute: its own row, or one of what it took besides. */
export function isOfDispute(refund: Pick<RefundRow, 'source' | 'idempotencyKey'>, attempt: { id: string; dispute: NonNullable<PaymentAttempt['dispute']> }): boolean {
  return refund.source === 'dispute' && (refund.idempotencyKey === disputeKeyOf(attempt) || refund.idempotencyKey.startsWith(moreKeyOf(attempt.dispute.at, '')));
}
