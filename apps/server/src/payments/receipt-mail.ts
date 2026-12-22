// SPDX-License-Identifier: MIT
/**
 * WHETHER A RECEIPT GOES TO THE BUYER BY EMAIL: what the pay page's way back
 * says under "Thank you". Read from what was really queued, never guessed:
 *
 *   - Adminium's own receipt, queued once for a live payment (`emails.ts`);
 *   - the app's own mail about the paid record, where it is the one the buyer
 *     has: the app sends its receipts itself (`receipt: "app"`), or the
 *     payment is a test, for which Adminium never sends one.
 *
 * Both are queued as the payment is written down, a moment after the service
 * says it is paid. Until then the answer is null (not known yet) and the page
 * asks again: "no" there told a buyer to ask for a receipt already on its way.
 */
import { isTextKind, type OutboxProducer } from '@adminium/manifest';
import { payableProfilesRepo, type MetaDb, type PayableProfile, type PaymentAttempt } from '@adminium/meta';

import { instantOf } from '../crud/states.js';
import { isEmailConfigured } from '../email/send.js';
import type { LiveOutbox } from '../outbox/producers.js';
import { sourceOf } from '../outbox/timing.js';
import { receiptSentFor } from './emails.js';
import { pkOfRowKey, type PayableSources } from './payables.js';

/** How long after a payment is written down its mails may still be on their way into the queue. */
export const RECEIPT_SETTLES_MS = 5_000;

export interface ReceiptMailDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table' | 'shapeOf'>;
  /** The outboxes of the apps installed and switched on (`outbox/producers.ts`). */
  outboxes: () => Promise<LiveOutbox[]>;
  secret: string;
  now?: () => number;
}

export function createReceiptMail(deps: ReceiptMailDeps): (attempt: PaymentAttempt) => Promise<boolean | null> {
  const now = deps.now ?? Date.now;
  return async (attempt) => {
    if (await receiptSentFor(deps.meta, attempt)) return true;
    if (await appMailed(deps, attempt).catch(() => false)) return true;
    if (attempt.state === 'succeeded' || attempt.state === 'recording') return null;
    return attempt.state === 'recorded' && now() - (attempt.recordedAt ?? 0) < RECEIPT_SETTLES_MS ? null : false;
  };
}

/** Whether the app's own mail about this payment is queued or sent, where that mail is the buyer's receipt. */
async function appMailed(deps: ReceiptMailDeps, attempt: PaymentAttempt): Promise<boolean> {
  const { connectionId, tableName, rowKey } = attempt.payable;
  if (connectionId === null || tableName === null) return false;
  const profile = await payableProfilesRepo(deps.meta).byTable(connectionId, tableName);
  if (profile === null || profile.ownerApp === null) return false;
  if (attempt.mode !== 'test' && (profile.mapping?.receipt ?? profile.shape?.receipt) !== 'app') return false;
  const box = (await deps.outboxes()).find((one) => one.connectionId === connectionId && one.appKey === profile.ownerApp);
  if (box === undefined) return false;

  const payments = profile.mapping === null ? ((await deps.sources.shapeOf(connectionId, tableName))?.paymentsTable ?? null) : profile.mapping.payments.kind === 'table' ? profile.mapping.payments.table : null;
  const outbox = await deps.sources.table(connectionId, box.definition.table);
  if (outbox === null) return false;
  const cols = box.definition.columns;
  // The payment row this payment was written to (`row:<its table>:<its key>`); none while it is not, or kept by Adminium.
  const written = payments === null || attempt.recordedKey?.startsWith(`row:${payments}:`) !== true ? null : attempt.recordedKey.slice(`row:${payments}:`.length);
  for (const producer of box.definition.producers ?? []) {
    if (isTextKind(box.definition, producer.kind)) continue;
    const about = aboutPayment(producer, profile, payments);
    const key = about === 'record' ? rowKey : about === 'payment' ? written : null;
    if (about === null || key === null) continue;
    const named = await deps.sources.table(connectionId, about === 'record' ? tableName : payments!);
    const pk = named === null ? null : Object.values(pkOfRowKey(named.table, key) ?? {});
    if (pk === null || pk.length !== 1) continue;
    const rows = (await outbox.target.db
      .selectFrom(outbox.table.id as never)
      .select([cols.status, ...(cols.sentAt === undefined ? [] : [cols.sentAt])] as never)
      .where(cols.kind as never, '=', producer.kind as never)
      .where(producer.link as never, '=', pk[0] as never)
      .where(cols.status as never, 'in', ['queued', 'sent'] as never)
      .execute()) as Record<string, unknown>[];
    for (const row of rows) {
      // Waiting to go, and there is a mail server to take it; or gone since this payment began (one from before it is about something else).
      if (row[cols.status] === 'queued' ? await isEmailConfigured(deps.meta, deps.secret) : cols.sentAt !== undefined && (instantOf(row[cols.sentAt]) ?? 0) >= attempt.createdAt - 1_000) return true;
    }
  }
  return false;
}

/**
 * What a producer's message is about when a payment makes it: the paid record
 * (its move to paid, or its payment row), the payment row itself, or null for
 * a producer no payment sets off, and for a message to the business, one a
 * person sends off, or one that waits for a day.
 */
function aboutPayment(producer: OutboxProducer, profile: PayableProfile, payments: string | null): 'record' | 'payment' | null {
  if (producer.staff !== undefined || producer.hold === true || producer.due !== undefined || (producer.recipient !== undefined && 'setting' in producer.recipient)) return null;
  const { table, via } = sourceOf(producer);
  if ('onChange' in producer) {
    const status = profile.mapping?.status ?? null;
    if (status === null || via !== undefined || table !== profile.tableName || 'columns' in producer.onChange || producer.onChange.column !== status.column) return null;
    const to = producer.onChange.to;
    return (Array.isArray(to) ? to : [to]).some((value) => value === status.paid) ? 'record' : null;
  }
  if (!('onCreate' in producer) || payments === null || table !== payments) return null;
  if (via === undefined) return 'payment';
  return profile.mapping?.payments.kind === 'table' && via === profile.mapping.payments.link ? 'record' : null;
}
