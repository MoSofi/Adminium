// SPDX-License-Identifier: MIT
/**
 * WHETHER A PAYMENT ROW WAS TAKEN ONLINE.
 *
 * A payment is online when a connected payment service took it: an attempt
 * Adminium kept, recorded into this very row (`recordedKey` is `row:<its
 * table>:<its key>`), of this record, whose service named the charge (`paymentRef`, or
 * its checkout's `providerRef`). Never by what the row's reference column
 * holds: staff may type a bank transfer's reference there when they record a
 * payment at the desk (a membership period's), and such a payment stays one
 * given outside, refunded outside, whatever it says. A typed reference that
 * reads like an attempt's id names no attempt recorded into this row, so it
 * makes nothing online; and a payment a service took stays online whatever
 * its reference column says, because its attempt names the row.
 */
import { paymentAttemptsRepo, type MetaDb, type PayableRef, type PaymentAttempt } from '@adminium/meta';

/** How many of a record's attempts are read to find the one recorded into a row its reference does not name. */
const ATTEMPTS_READ = 500;

const sameRecord = (attempt: PaymentAttempt, ref: PayableRef): boolean =>
  attempt.payable.kind === ref.kind && attempt.payable.rowKey === ref.rowKey && attempt.payable.connectionId === ref.connectionId && attempt.payable.tableName === ref.tableName;

/**
 * The attempt a payment service took this payment row by, or null when no
 * service took it. `payable`: the record the row pays (null when it is not
 * known: only the attempt its reference names is then looked at, and it must
 * have been recorded into this row). `table` and `rowKey`: the payment row's
 * own table (its id) and key, as `rowKeyOf` spells it.
 * An attempt the reference names counts only when it was recorded into this
 * row on this connection: a typed reference that happens to be some
 * attempt's id is no service's word about this row.
 */
export async function onlineAttemptOf(meta: MetaDb, input: { connectionId: string; table: string; payable: PayableRef | null; rowKey: string; reference: unknown }): Promise<PaymentAttempt | null> {
  // How the recording names the row it wrote: its payments table and its key (`payments/record.ts`).
  const recordedKey = `row:${input.table}:${input.rowKey}`;
  const charged = (attempt: PaymentAttempt | null): attempt is PaymentAttempt =>
    attempt !== null && attempt.payable.connectionId === input.connectionId && (attempt.paymentRef !== null || attempt.providerRef !== null) && attempt.recordedKey === recordedKey;
  /*
   * The attempt the row's own reference names, its row written and the attempt not yet marked so (a recording that
   * stopped between the two): the record's own attempt, not yet recorded anywhere else.
   */
  const writing = (attempt: PaymentAttempt | null): attempt is PaymentAttempt =>
    attempt !== null &&
    attempt.recordedKey === null &&
    (attempt.state === 'succeeded' || attempt.state === 'recording') &&
    attempt.payable.connectionId === input.connectionId &&
    (attempt.paymentRef !== null || attempt.providerRef !== null) &&
    input.payable !== null &&
    sameRecord(attempt, input.payable);
  const attempts = paymentAttemptsRepo(meta);
  const reference = typeof input.reference === 'string' || typeof input.reference === 'number' ? String(input.reference).trim() : '';
  if (reference !== '') {
    // The attempt it names, when that was recorded into this row: whichever kind of record it paid (a member's period, an order).
    const named = await attempts.byId(reference);
    if (charged(named) || writing(named)) return named;
  }
  if (input.payable === null) return null;
  // One recorded into this row whatever its reference column says now: found among the record's own attempts.
  const payable = input.payable;
  return (await attempts.forPayable(payable, ATTEMPTS_READ)).find((attempt) => charged(attempt) && sameRecord(attempt, payable)) ?? null;
}

/**
 * Whether a payment row was taken online: a service's attempt recorded into it ({@link onlineAttemptOf}), or the
 * service it was taken by in the payable's `provider` column — which Adminium alone fills, and only for a payment a
 * service took (a desk payment, a bank transfer's included, is written with none).
 */
export async function takenOnline(meta: MetaDb, input: Parameters<typeof onlineAttemptOf>[1] & { provider?: unknown }): Promise<boolean> {
  if (typeof input.provider === 'string' && input.provider.trim() !== '') return true;
  return (await onlineAttemptOf(meta, input)) !== null;
}
