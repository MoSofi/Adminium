// SPDX-License-Identifier: MIT
/**
 * A PAYMENT TAKEN BUT NOT WRITTEN DOWN, recorded by a person's press.
 *
 * A payment was refused for its currency where the app's own had been changed
 * since it was asked for (a membership goes on being charged in the one it
 * was sold in). The record is read in the payment's own currency now, so it
 * can be written down as any other. Staff press it, one payment at a time:
 * money already given back, or looked after by hand, is never written twice.
 *
 * The press only claims it (`recordAgain`, a compare-and-set that holds the
 * record's open slot); the writing is the record job's own, with its check of
 * what is due and its unique reference. So two presses write one payment, and
 * one whose server stopped is finished by the pickup.
 */
import { paymentAttemptsRepo, type PaymentAttempt } from '@adminium/meta';
import { compareAmounts } from '@adminium/add-on-contracts';

import { resolvePayable, type ResolvedPayable } from './payables.js';
import { recordAttempt, type RecordDeps, type RecordOutcome } from './record.js';

/** The refusal a payment may be recorded after: the currency of its app was changed. */
export const RECORD_AGAIN_AFTER = 'CURRENCY_DIFFERS';

/** Whether staff are offered to record this payment: refused for its currency, taken in the one it was asked in, whole, and nobody has looked after it. */
export function recordableAgain(attempt: PaymentAttempt): boolean {
  return (
    attempt.state === 'record_refused' &&
    attempt.problem?.code === RECORD_AGAIN_AFTER &&
    attempt.takenAmount !== null &&
    attempt.takenCurrency === attempt.currency &&
    attempt.check === null &&
    attempt.dispute?.state !== 'open' &&
    compareAmounts(attempt.refundCommitted, '0') === 0
  );
}

export type RecordAgain =
  /** Somebody recorded it already, or it is none to record. */
  | { state: 'not-open' }
  /** The record it was for bears another name now: deleted, and its key given to another one, or renamed. */
  | { state: 'other-record' }
  /** Another payment of the same record is on its way. */
  | { state: 'busy' }
  /** The app's database could not be read: nothing was claimed, and it may be pressed again. */
  | { state: 'away' }
  /** Claimed, and the database could not be written just now: it is tried again by itself. */
  | { state: 'waits' }
  | { state: 'done'; outcome: RecordOutcome };

/**
 * Whether the record a payment was for is another one by now: SQLite gives a deleted row's key out again, and money is
 * never written to whoever has it. A service's charge bears no name of its record, so the engine's own period says it.
 */
async function otherRecord(deps: RecordDeps, attempt: PaymentAttempt, payable: ResolvedPayable): Promise<boolean> {
  const { connectionId, tableName, rowKey } = attempt.payable;
  const kept = attempt.payable.kind !== 'profile' || connectionId === null || tableName === null ? null : ((await deps.sources.membershipRecord?.(connectionId, tableName, rowKey)) ?? null);
  if (attempt.subscription === true) return kept === null || kept.attemptId !== attempt.id;
  return payable.label !== attempt.payableLabel || (kept !== null && kept.createdAt > attempt.createdAt);
}

export async function recordAgain(deps: RecordDeps, attemptId: string): Promise<RecordAgain> {
  const at = (deps.now ?? Date.now)();
  const attempts = paymentAttemptsRepo(deps.meta);
  const attempt = await attempts.byId(attemptId);
  if (attempt === null || !recordableAgain(attempt)) return { state: 'not-open' };
  try {
    const payable = await resolvePayable(deps.sources, attempt.payable, { mode: attempt.mode, askedIn: attempt.currency });
    if (payable !== null && (await otherRecord(deps, attempt, payable))) return { state: 'other-record' };
  } catch (error) {
    deps.log?.warn({ attempt: attempt.id, err: error }, 'the record of a payment staff asked to record could not be read');
    return { state: 'away' };
  }
  const claimed = await attempts.recordAgain(attempt.id, RECORD_AGAIN_AFTER, at);
  if (claimed !== 'claimed') return { state: claimed };
  try {
    return { state: 'done', outcome: await recordAttempt(deps, attempt.id) };
  } catch (error) {
    deps.log?.warn({ attempt: attempt.id, err: error }, 'a payment staff asked to record could not be written yet, tried again');
    return { state: 'waits' };
  }
}
