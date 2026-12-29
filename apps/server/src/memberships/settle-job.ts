// SPDX-License-Identifier: MIT
/**
 * The jobs that look at a membership's money, and how they are queued: the one
 * that settles a membership from its service, the one that looks at a
 * subscription it is not bound to, and the one for a payment by pay link. Kept apart from the event intake: the settle and the money it records name
 * this job, and the intake reaches the settle through a second subscription.
 */
import type { EnqueueJobInput, PaymentAttempt } from '@adminium/meta';

export const MEMBERSHIPS_SETTLE_JOB = 'memberships.settle';
/** A service away for a while: the job keeps trying for about a day, then the sweep finds the event again. */
export const MEMBERSHIPS_SETTLE_MAX_ATTEMPTS = 12;

/** Queues the settle of one membership; several events of it settle as one run. */
export async function enqueueMembershipSettle(deps: { enqueue: (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown> }, membershipId: string): Promise<void> {
  await deps.enqueue({ kind: MEMBERSHIPS_SETTLE_JOB, payload: { membershipId }, dedupeKey: `${MEMBERSHIPS_SETTLE_JOB}:${membershipId}`, maxAttempts: MEMBERSHIPS_SETTLE_MAX_ATTEMPTS });
}

export const MEMBERSHIPS_STRAY_JOB = 'memberships.stray';
/** As the settle: about a day of tries while the service is away. */
export const STRAY_MAX_ATTEMPTS = 12;

/** Queues the look at a subscription a membership is not bound to (`stray.ts`), once for each. */
export async function enqueueStray(deps: Parameters<typeof enqueueMembershipSettle>[0], provider: string, mode: string, stray: { membershipId: string; signupRef: string; subscriptionRef: string | null }): Promise<void> {
  await deps.enqueue({ kind: MEMBERSHIPS_STRAY_JOB, payload: { ...stray }, dedupeKey: `${MEMBERSHIPS_STRAY_JOB}:${provider}:${mode}:${stray.signupRef}`, maxAttempts: STRAY_MAX_ATTEMPTS });
}

export const MEMBERSHIPS_PERIOD_PAID_JOB = 'memberships.period-paid';

/** Queued when a payment is recorded, and when the money of one given back by a withdrawal moves; a payment that is not a membership period's finds nothing. */
export function periodPaidJob(attempt: Pick<PaymentAttempt, 'id'>): EnqueueJobInput & { dedupeKey: string; maxAttempts: number } {
  return { kind: MEMBERSHIPS_PERIOD_PAID_JOB, payload: { attemptId: attempt.id }, dedupeKey: `memberships-period-paid:${attempt.id}`, maxAttempts: 8 };
}
