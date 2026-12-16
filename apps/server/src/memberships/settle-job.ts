// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The job that settles one membership from its service, and how it is queued.
 * Kept apart from the event intake: the settle and the money it records name
 * this job, and the intake reaches the settle through a second subscription.
 */
export const MEMBERSHIPS_SETTLE_JOB = 'memberships.settle';
/** A service away for a while: the job keeps trying for about a day, then the sweep finds the event again. */
export const MEMBERSHIPS_SETTLE_MAX_ATTEMPTS = 12;

/** Queues the settle of one membership; several events of it settle as one run. */
export async function enqueueMembershipSettle(deps: { enqueue: (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown> }, membershipId: string): Promise<void> {
  await deps.enqueue({ kind: MEMBERSHIPS_SETTLE_JOB, payload: { membershipId }, dedupeKey: `${MEMBERSHIPS_SETTLE_JOB}:${membershipId}`, maxAttempts: MEMBERSHIPS_SETTLE_MAX_ATTEMPTS });
}
