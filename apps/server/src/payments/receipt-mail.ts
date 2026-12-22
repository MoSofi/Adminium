// SPDX-License-Identifier: MIT
/**
 * ONE RECEIPT PER PAYMENT: whose mail it is, Adminium's or the app's, and
 * whether one goes at all.
 *
 * ─── WHO SENDS IT ──────────────────────────────────────────────────────────
 *
 * An app may say it mails its own receipts (`receipt: "app"`). That word alone
 * proves no mail: the app's may be for some orders only, have nobody to go to,
 * be switched off, or be refused on its way out. So Adminium leaves its own
 * out for a payment the app's outbox really holds a mail about, and looks
 * again once that mail had time to go: gone, the buyer has it; skipped or
 * failed, Adminium's goes after all. A buyer never gets two, and never none
 * because one side counted on the other.
 *
 * ─── WHAT THE PAY PAGE SAYS ────────────────────────────────────────────────
 *
 * The way back says under "Thank you" whether a receipt goes by email, read
 * from what was really queued, never guessed: Adminium's own, or the app's
 * where it is the one the buyer has (the app sends its receipts itself, or the
 * payment is a test, for which Adminium never sends one). Both are queued as
 * the payment is written down, a moment after the service says it is paid.
 * Until then the answer is null (not known yet) and the page asks again: "no"
 * there told a buyer to ask for a receipt already on its way.
 */
import { isTextKind, type OutboxProducer } from '@adminium/manifest';
import { emailTemplatesRepo, payableProfilesRepo, paymentAttemptsRepo, type EnqueueJobInput, type MetaDb, type PayableProfile, type PaymentAttempt } from '@adminium/meta';
import { z } from 'zod';

import { instantOf } from '../crud/states.js';
import { isEmailConfigured, type EmailLogger } from '../email/send.js';
import type { JobRegistry } from '../jobs/registry.js';
import type { LiveOutbox } from '../outbox/producers.js';
import { sourceOf } from '../outbox/timing.js';
import { receiptSentFor } from './emails.js';
import { pkOfRowKey, type PayableSources } from './payables.js';

/** How long after a payment is written down its mails may still be on their way into the queue. */
export const RECEIPT_SETTLES_MS = 5_000;

/** The job that looks whether the app's receipt went, and sends Adminium's when it did not. */
export const PAYMENTS_RECEIPT_JOB = 'payments.receipt';
/** How long the app's mail has to go before the first look, and between two looks at one still waiting. */
export const RECEIPT_LOOK_AFTER_MS = 60_000;
export const RECEIPT_LOOK_AGAIN_MS = 5 * 60_000;
/** The longest a mail of the app's is waited for (its quiet hours, say), and a move to paid that would queue one. */
export const RECEIPT_WAIT_MS = 86_400_000;
export const RECEIPT_MOVE_WAIT_MS = 15 * 60_000;

export interface ReceiptMailDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table' | 'shapeOf' | 'readRow'>;
  /** The outboxes of the apps installed and switched on (`outbox/producers.ts`). */
  outboxes: () => Promise<LiveOutbox[]>;
  secret: string;
  /** Whether a later job moves the paid row (a membership's period): the app's mail about the move comes after the recording. */
  movedLater?: ((attempt: PaymentAttempt) => Promise<boolean>) | undefined;
  now?: () => number;
}

/** Where the app's own mail about a payment stands: gone, waiting to go, waiting for the row's move to paid, or none. */
type AppMail = 'sent' | 'queued' | 'coming' | 'none';

export function createReceiptMail(deps: ReceiptMailDeps): (attempt: PaymentAttempt) => Promise<boolean | null> {
  const now = deps.now ?? Date.now;
  return async (attempt) => {
    if (await receiptSentFor(deps.meta, attempt)) return true;
    const app = await appMail(deps, attempt).catch(() => 'none' as const);
    // Waiting to go counts only while there is a mail server to take it.
    if (app === 'sent' || (app === 'queued' && (await isEmailConfigured(deps.meta, deps.secret)))) return true;
    if (app === 'coming' || attempt.state === 'succeeded' || attempt.state === 'recording') return null;
    return attempt.state === 'recorded' && now() - (attempt.recordedAt ?? 0) < RECEIPT_SETTLES_MS ? null : false;
  };
}

export interface ReceiptSenderDeps extends ReceiptMailDeps {
  /** Queues Adminium's own receipt, once per payment (`emails.ts`). */
  receipt: (attempt: PaymentAttempt) => Promise<unknown>;
  enqueue: (input: EnqueueJobInput) => Promise<unknown>;
  log?: EmailLogger | undefined;
}

/**
 * Sends the receipt of a payment just recorded: Adminium's at once, unless the
 * app mails its own about it; then a later look. `look` is that job's.
 */
export function createReceiptSender(deps: ReceiptSenderDeps): { recorded: (attempt: PaymentAttempt) => Promise<void>; look: (attemptId: string) => Promise<'app' | 'waiting' | 'adminium' | 'gone'> } {
  const now = deps.now ?? Date.now;
  const lookLater = (attempt: PaymentAttempt, after: number) =>
    // Named by its moment: a look that queues the next one still holds its own name while it runs.
    deps.enqueue({ kind: PAYMENTS_RECEIPT_JOB, payload: { attemptId: attempt.id }, runAt: now() + after, dedupeKey: `payment-receipt-look:${attempt.id}:${String(now() + after)}`, maxAttempts: 8 });
  return {
    recorded: async (attempt) => {
      // Unread (its database is away), the app's mail is looked for later, not doubled now.
      const app = await appMail(deps, attempt).catch((error: unknown) => {
        deps.log?.warn({ err: error, attempt: attempt.id }, "the app's own receipt could not be looked for; looked for again shortly");
        return 'queued' as const;
      });
      if (app === 'sent') return;
      if (app === 'none') return void (await deps.receipt(attempt));
      await lookLater(attempt, RECEIPT_LOOK_AFTER_MS);
    },
    look: async (attemptId) => {
      const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
      if (attempt === null || attempt.state !== 'recorded') return 'gone';
      const app = await appMail(deps, attempt);
      if (app === 'sent') return 'app';
      const waited = now() - (attempt.recordedAt ?? 0);
      if ((app === 'queued' && waited < RECEIPT_WAIT_MS) || (app === 'coming' && waited < RECEIPT_MOVE_WAIT_MS)) {
        await lookLater(attempt, RECEIPT_LOOK_AGAIN_MS);
        return 'waiting';
      }
      await deps.receipt(attempt);
      return 'adminium';
    },
  };
}

const lookSchema = z.object({ attemptId: z.string().min(1).max(64) }).strict();

export function registerReceiptLookJob(registry: JobRegistry, look: (attemptId: string) => Promise<string>): void {
  registry.registerJobHandler(PAYMENTS_RECEIPT_JOB, lookSchema, async (payload) => ({ receipt: await look(payload.attemptId) }), { internal: true });
}

/** Where the app's own mail about this payment stands, where that mail is the buyer's receipt. */
async function appMail(deps: ReceiptMailDeps, attempt: PaymentAttempt): Promise<AppMail> {
  const { connectionId, tableName, rowKey } = attempt.payable;
  if (connectionId === null || tableName === null) return 'none';
  const profile = await payableProfilesRepo(deps.meta).byTable(connectionId, tableName);
  if (profile === null || profile.ownerApp === null) return 'none';
  if (attempt.mode !== 'test' && (profile.mapping?.receipt ?? profile.shape?.receipt) !== 'app') return 'none';
  const box = (await deps.outboxes()).find((one) => one.connectionId === connectionId && one.appKey === profile.ownerApp);
  if (box === undefined) return 'none';

  const payments = profile.mapping === null ? ((await deps.sources.shapeOf(connectionId, tableName))?.paymentsTable ?? null) : profile.mapping.payments.kind === 'table' ? profile.mapping.payments.table : null;
  const outbox = await deps.sources.table(connectionId, box.definition.table);
  if (outbox === null) return 'none';
  const cols = box.definition.columns;
  // The payment row this payment was written to (`row:<its table>:<its key>`); none while it is not, or kept by Adminium.
  const written = payments === null || attempt.recordedKey?.startsWith(`row:${payments}:`) !== true ? null : attempt.recordedKey.slice(`row:${payments}:`.length);
  let waiting = false;
  let onMove = false;
  for (const producer of box.definition.producers ?? []) {
    if (isTextKind(box.definition, producer.kind)) continue;
    const about = aboutPayment(producer, profile, payments);
    const key = about === 'record' ? rowKey : about === 'payment' ? written : null;
    if (about === null || key === null || (await switchedOff(deps.meta, box.definition.kinds[producer.kind]))) continue;
    if ('onChange' in producer) onMove = true;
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
      if (row[cols.status] === 'queued') waiting = true;
      // Gone since this payment began: one from before it is about something else.
      else if (cols.sentAt !== undefined && (instantOf(row[cols.sentAt]) ?? 0) >= attempt.createdAt - 1_000) return 'sent';
    }
  }
  if (waiting) return 'queued';
  return onMove && (await moveIsToCome(deps, attempt, profile)) ? 'coming' : 'none';
}

/** Whether every copy of an email is switched off, in all its languages: a row that names it goes nowhere. */
async function switchedOff(meta: MetaDb, templateKey: string | undefined): Promise<boolean> {
  if (templateKey === undefined) return true;
  return !(await emailTemplatesRepo(meta).siblings(templateKey)).some((copy) => copy.enabled && copy.archivedAt === null);
}

/** Whether the paid row still stands where a later job moves it to paid from. */
async function moveIsToCome(deps: ReceiptMailDeps, attempt: PaymentAttempt, profile: PayableProfile): Promise<boolean> {
  const status = profile.mapping?.status ?? null;
  if (status === null || attempt.state !== 'recorded' || (await deps.movedLater?.(attempt)) !== true) return false;
  const row = await deps.sources.readRow(attempt.payable.connectionId!, attempt.payable.tableName!, attempt.payable.rowKey);
  return row !== null && (status.from ?? []).some((state) => state === row[status.column]);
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
