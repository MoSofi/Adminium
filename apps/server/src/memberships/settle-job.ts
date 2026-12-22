// SPDX-License-Identifier: MIT
/**
 * The job that settles one membership from its service, and how it is queued.
 * Kept apart from the event intake: the settle and the money it records name
 * this job, and the intake reaches the settle through a second subscription.
 * Beside it, the job a recorded period's payment queues.
 */
import type { PaymentAttempt } from '@adminium/meta';

export const MEMBERSHIPS_SETTLE_JOB = 'memberships.settle';
/** A service away for a while: the job keeps trying for about a day, then the sweep finds the event again. */
export const MEMBERSHIPS_SETTLE_MAX_ATTEMPTS = 12;

/** Queues the settle of one membership; several events of it settle as one run. */
export async function enqueueMembershipSettle(deps: { enqueue: (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown> }, membershipId: string): Promise<void> {
  await deps.enqueue({ kind: MEMBERSHIPS_SETTLE_JOB, payload: { membershipId }, dedupeKey: `${MEMBERSHIPS_SETTLE_JOB}:${membershipId}`, maxAttempts: MEMBERSHIPS_SETTLE_MAX_ATTEMPTS });
}

export const MEMBERSHIPS_PERIOD_PAID_JOB = 'memberships.period-paid';

/** Queued when a payment is recorded; a payment that is not a membership period's finds nothing. */
export function periodPaidJob(attempt: Pick<PaymentAttempt, 'id'>) {
  return { kind: MEMBERSHIPS_PERIOD_PAID_JOB, payload: { attemptId: attempt.id }, dedupeKey: `memberships-period-paid:${attempt.id}`, maxAttempts: 8 };
}
