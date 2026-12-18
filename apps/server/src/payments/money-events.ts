// SPDX-License-Identifier: AGPL-3.0-only
/**
 * DATED MONEY EVENTS (plan 92 LA21).
 *
 * A payment's money moves after it was taken: a refund (asked in Adminium,
 * by the app, by the member, or made in the service's own dashboard) and a
 * dispute (opened, then won or lost). Adminium keeps each of these in meta,
 * and writes the app's payment row a running total. A ledger needs more: a
 * line dated when the money moved, so a March refund never rewrites
 * January's statement, and one it can hear as it happens.
 *
 * An app that names a table for them (`payments.events` on a payable whose
 * payments are its own) gets one row per event, about the payment row:
 *
 *   refund          a refund done (its amount, when the service made it, by whom)
 *   refund_undone   a refund done and then failed: the money is the shop's again
 *   dispute_opened  the customer's bank opened a dispute (its amount)
 *   dispute_won     closed for the shop
 *   dispute_lost    closed for the customer: the money went back
 *
 * A lost dispute's money is its own event, never a refund too. Each event is
 * written ONCE, by an engine key in `ref` (a unique column), however often
 * the record follows: the rows are worked out from what meta holds each time,
 * so a retry, a sweep or two followers at once write nothing twice. The rows
 * are written by Adminium as a payment, and told to the app's outbox, rules
 * and postings as every write is (an add-on's ledger hears them there). No
 * one else may make, change or delete one (`crud/payment-rows.ts`). A test or
 * demo payment stays in Adminium, as its payment row does.
 */
import { DEMO_PAYMENT_KEY, decimalToMinor } from '@adminium/add-on-contracts';
import { currencyScale, type MoneyEventKind } from '@adminium/manifest';
import { refundsRepo, type MoneyEventsMapping, type PaymentAttempt, type RefundRow } from '@adminium/meta';

import { afterRecordWrite } from '../crud/after-record-write.js';
import { pkLabel } from '../crud/records.js';
import { createWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import type { Row } from '../crud/mask.js';
import { tellPostings } from '../ledgers/announce.js';
import { pkOfRowKey, resolvePayable } from './payables.js';
import type { RecordDeps } from './record-deps.js';

/** One event as it is written. */
export interface MoneyEvent {
  ref: string;
  kind: MoneyEventKind;
  /** In major units ("12.50"), in the payment's currency. */
  amount: string;
  currency: string;
  /** When the money moved (epoch ms). */
  at: number;
  source: string | null;
}

export type MoneyEventDeps = Pick<RecordDeps, 'meta'> & { sources?: RecordDeps['sources'] | undefined; writes?: RecordDeps['writes'] | undefined; app?: RecordDeps['app'] | undefined; log?: RecordDeps['log'] | undefined };

/**
 * The events a payment's money has had, from what meta holds: each refund
 * done (and undone) in the payment's currency but a lost dispute's, and the
 * dispute it stands under, if any. `disputed` is what a dispute event said
 * was disputed, when one just did.
 */
export function moneyEventsOf(attempt: PaymentAttempt, refunds: readonly RefundRow[], disputed: { amount: string | null; currency: string | null } | null = null): MoneyEvent[] {
  const currency = attempt.takenCurrency ?? attempt.currency;
  const taken = attempt.takenAmount ?? attempt.amount;
  const out: MoneyEvent[] = [];
  for (const refund of refunds) {
    if (refund.source === 'dispute' || refund.currency !== currency) continue;
    // Done: it reached `succeeded` once (settled), whatever it is now.
    if (refund.settledAt === null) continue;
    out.push({ ref: `refund:${refund.id}`, kind: 'refund', amount: refund.amount, currency, at: refund.occurredAt ?? refund.settledAt, source: refund.source });
    if (refund.state === 'failed') out.push({ ref: `refund-undone:${refund.id}`, kind: 'refund_undone', amount: refund.amount, currency, at: refund.undoneAt ?? refund.updatedAt, source: refund.source });
  }
  const dispute = attempt.dispute;
  if (dispute !== null) {
    const base = `${attempt.id}:${String(dispute.at)}`;
    // What the customer's bank took back: the lost dispute's own row, else what the event said, else what was taken.
    const lostRow = refunds.find((refund) => refund.source === 'dispute' && refund.idempotencyKey === `dispute:${base}`.slice(0, 80));
    const said = disputed !== null && disputed.amount !== null && (disputed.currency === null || disputed.currency === currency) ? disputed.amount : null;
    const amount = lostRow?.amount ?? said ?? taken;
    out.push({ ref: `dispute-opened:${base}`, kind: 'dispute_opened', amount: said ?? amount, currency, at: dispute.at, source: null });
    if (dispute.state === 'closed' && dispute.outcome !== null) {
      const closedAt = dispute.closedAt ?? dispute.at;
      out.push({ ref: `dispute-${dispute.outcome}:${base}`, kind: dispute.outcome === 'lost' ? 'dispute_lost' : 'dispute_won', amount, currency, at: closedAt, source: null });
    }
  }
  return out;
}

/**
 * Write the events of one payment the app has no row for yet. Only a live
 * payment recorded in a payments table of the app's own whose payable names
 * an events table; anything else writes nothing. The number written.
 */
export async function writeMoneyEvents(deps: MoneyEventDeps, attempt: PaymentAttempt, disputed: { amount: string | null; currency: string | null } | null = null): Promise<number> {
  if (deps.sources === undefined) return 0;
  if (attempt.mode !== 'live' || attempt.provider === DEMO_PAYMENT_KEY) return 0;
  const key = attempt.recordedKey;
  if (attempt.state !== 'recorded' || key === null || !key.startsWith('row:') || attempt.payable.connectionId === null) return 0;
  const payable = await resolvePayable(deps.sources, attempt.payable, { mode: attempt.mode, taken: true });
  if (payable === null || payable.recordInto.kind !== 'table') return 0;
  const into = payable.recordInto;
  const events: MoneyEventsMapping | null | undefined = into.events;
  if (events === null || events === undefined) return 0;
  const connectionId = attempt.payable.connectionId;
  const paymentsTable = await deps.sources.table(connectionId, into.tableName);
  const found = await deps.sources.table(connectionId, events.table);
  if (paymentsTable === null || found === null) return 0;
  const rest = key.slice('row:'.length);
  const paymentKey = pkOfRowKey(paymentsTable.table, rest.slice(rest.indexOf(':') + 1));
  const paymentPk = paymentKey === null ? undefined : Object.values(paymentKey)[0];
  if (paymentPk === undefined || paymentsTable.table.primaryKey.length !== 1) return 0;

  const wanted = moneyEventsOf(attempt, await refundsRepo(deps.meta).forAttempt(attempt.id), disputed);
  if (wanted.length === 0) return 0;
  const db = found.target.db;
  const have = new Set(
    (
      (await db
        .selectFrom(found.table.id)
        .select(db.dynamic.ref(events.ref))
        .where(db.dynamic.ref(events.ref), 'in', wanted.map((event) => event.ref) as never)
        .execute()) as Row[]
    ).map((row) => String(row[events.ref])),
  );
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const actor = { kind: 'system' as const, id: null, label: 'Payment' };
  const scale = currencyScale(attempt.takenCurrency ?? attempt.currency);
  let written = 0;
  for (const event of wanted) {
    if (have.has(event.ref)) continue;
    const amount = into.amountUnit === 'minor' ? decimalToMinor(event.amount, scale) : event.amount;
    if (amount === null) continue;
    const values: Row = {
      [events.payment]: paymentPk,
      [events.ref]: event.ref,
      [events.kind]: event.kind,
      [events.amount]: amount,
      [events.at]: new Date(event.at).toISOString(),
      ...(events.currency === undefined ? {} : { [events.currency]: event.currency }),
      ...(events.source === undefined || event.source === null ? {} : { [events.source]: event.source }),
    };
    const prepared: Row = {};
    for (const [column, value] of Object.entries(values)) {
      const resolved = found.table.columns.get(column);
      if (resolved !== undefined) prepared[column] = normalizeWriteValue(resolved, value);
    }
    try {
      await writes.create({
        target: found.target,
        values: prepared,
        context: { origin: 'payment', hops: 0, actor, request: null },
        announce: async (created, _values, postings) => {
          if (deps.app === undefined) return;
          const pk = Object.fromEntries(found.table.primaryKey.map((column) => [column, created[column]]));
          await afterRecordWrite(deps.app, {
            request: null,
            actor,
            meta: deps.meta,
            connectionId,
            table: found.table,
            action: 'create',
            entity: { connectionId, table: found.table.id, pk, label: pkLabel(found.table, pk) },
            before: null,
            after: created,
            origin: 'payment',
          });
          // What the event handed an add-on's ledger (an earnings line given back), told as every door tells it.
          await tellPostings(deps.app, { connectionId, view: found.target.view, postings, origin: 'payment', request: null, actor });
        },
      });
      written += 1;
    } catch (error) {
      // Written a moment ago by another follower (its unique key): that one stands.
      const again = await db.selectFrom(found.table.id).select(db.dynamic.ref(events.ref)).where(db.dynamic.ref(events.ref), '=', event.ref as never).executeTakeFirst();
      if (again === undefined) {
        deps.log?.warn({ attempt: attempt.id, event: event.kind, err: error }, 'a money event could not be written to the app');
        throw error;
      }
    }
  }
  return written;
}
