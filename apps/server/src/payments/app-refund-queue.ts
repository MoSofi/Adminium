// SPDX-License-Identifier: MIT
/**
 * The job that asks the money back for one of an app's refund rows, and
 * stamps the row (`app-refunds.ts`). Apart from it, so the refund's own moves
 * (`refunds.ts`) can queue a new stamp without reaching back into it.
 */
import { appRefundKeyOf, payableProfilesRepo, type AppRefundRow, type MetaDb, type PayableRef, type PaymentAttempt, type RefundRowState } from '@adminium/meta';

/**
 * Whether a payment's refunds are the app's own rows to write (the rows
 * model): then a refund is made in the app, where its refund row is written,
 * never asked from Adminium beside it. Its app, and the staff screen it
 * is made on.
 */
export async function refundsKeptInApp(meta: MetaDb, payable: PayableRef): Promise<{ app: string | null; openIn: string | null } | null> {
  if (payable.kind !== 'profile' || payable.connectionId === null || payable.tableName === null) return null;
  const profile = await payableProfilesRepo(meta).byTable(payable.connectionId, payable.tableName);
  const refunds = profile?.mapping?.refunds;
  return refunds?.model === 'rows' ? { app: profile!.ownerApp, openIn: refunds.openIn ?? null } : null;
}

/**
 * The same of one payment: null where the app has no row of it to refund. One it refused was taken and never written
 * down, and a test payment of a real record is kept by Adminium alone: only Adminium's own refund gives those back.
 * One still being written down is the app's in a moment.
 */
export async function refundedInApp(meta: MetaDb, attempt: Pick<PaymentAttempt, 'payable' | 'state' | 'recordedKey'>): Promise<{ app: string | null; openIn: string | null } | null> {
  if (attempt.state === 'record_refused' || (attempt.state === 'recorded' && attempt.recordedKey?.startsWith('row:') !== true)) return null;
  return refundsKeptInApp(meta, attempt.payable);
}

export const PAYMENTS_APP_REFUND_JOB = 'payments.app-refund';
export const PAYMENTS_APP_REFUND_MAX_ATTEMPTS = 20;

type Enqueue = (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown>;

/**
 * Queues the job for one refund row; once per row while it is queued or runs.
 * `stands`: the state its refund moved to. A job of its own, for the one that
 * runs may have read how it stood before. `left`: the row was left behind
 * by it, which is put right only as long as no person has changed the row.
 */
export async function enqueueAppRefund(deps: { enqueue?: Enqueue | undefined }, row: AppRefundRow, stands?: RefundRowState, left?: true): Promise<void> {
  await deps.enqueue?.({
    kind: PAYMENTS_APP_REFUND_JOB,
    payload: { connectionId: row.connectionId, table: row.table, rowKey: row.rowKey, ...(left === true ? { left } : {}) },
    dedupeKey: `${PAYMENTS_APP_REFUND_JOB}:${appRefundKeyOf(row)}${stands === undefined ? '' : `:${stands}`}${left === true ? ':left' : ''}`,
    maxAttempts: PAYMENTS_APP_REFUND_MAX_ATTEMPTS,
  });
}

/**
 * Whether this person may refund this payment: the install's refund right, or
 * the app's own (`payments:<app>:refund`, D20) for a payment of one of that
 * app's payables. Never with an API key.
 */
export async function mayRefundPayment(
  meta: MetaDb,
  request: { apiKeyPrincipal?: unknown; can: (permission: string) => Promise<boolean> },
  payable: PayableRef,
): Promise<boolean> {
  if (request.apiKeyPrincipal != null) return false;
  if (await request.can('system:payments:refund')) return true;
  if (payable.kind !== 'profile' || payable.connectionId === null || payable.tableName === null) return false;
  const owner = (await payableProfilesRepo(meta).byTable(payable.connectionId, payable.tableName))?.ownerApp ?? null;
  return owner !== null && (await request.can(`payments:${owner}:refund`));
}
