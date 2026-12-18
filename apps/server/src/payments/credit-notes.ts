// SPDX-License-Identifier: AGPL-3.0-only
/**
 * CREDIT NOTES FOR REFUNDS ON AN INVOICE (plan 92, CR-INV-1).
 *
 * An invoice built on the Invoices add-on's `invoice@3` stays paid when money
 * goes back: its `paid` counts what was taken, so neither its balance nor its
 * pay link reopens. What went back is a credit note, a row of the shape's
 * `credits` part, numbered in its own series by the part's own rules.
 *
 * When a refund made online is followed into the invoice's payments row, this
 * writes one note per refund done, keyed by the refund (`refund:<id>` in the
 * part's unique `refund_ref`), so a retry, a sweep or two followers at once
 * write it once. A refund made at the provider is one too. A lost dispute
 * writes none: a chargeback is the bank's, not a document the business
 * issues. A refund undone after its note leaves the note standing (it is
 * locked from birth); the refund is flagged as it always was.
 *
 * A note never credits more than was paid: where staff already credited some
 * of the money another way (a note made by hand), the note says only what is
 * left, and none when nothing is. Only a live payment writes, as for every
 * other write to the shop's tables.
 */
import { compareAmounts, decimalToMinor, DEMO_PAYMENT_KEY, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { refundsRepo, type PaymentAttempt } from '@adminium/meta';

import { createWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import type { Row } from '../crud/mask.js';
import { exactAmount, pkOfRowKey, resolvePayable } from './payables.js';
import type { MoneyEventDeps } from './money-events.js';

/** Writes the notes a payment's refunds owe; answers how many were written. */
export async function writeCreditNotes(deps: MoneyEventDeps, attempt: PaymentAttempt): Promise<number> {
  if (deps.sources === undefined) return 0;
  if (attempt.mode !== 'live' || attempt.provider === DEMO_PAYMENT_KEY) return 0;
  const key = attempt.recordedKey;
  const ref = attempt.payable;
  if (attempt.state !== 'recorded' || key === null || !key.startsWith('row:') || ref.connectionId === null || ref.kind !== 'shape') return 0;
  const payable = await resolvePayable(deps.sources, ref, { mode: attempt.mode, taken: true });
  if (payable === null || payable.recordInto.kind !== 'table') return 0;
  const credits = payable.recordInto.credits;
  if (credits === null || credits === undefined) return 0;
  const connectionId = ref.connectionId;
  const paymentsTable = await deps.sources.table(connectionId, payable.recordInto.tableName);
  const found = await deps.sources.table(connectionId, credits.tableName);
  if (paymentsTable === null || found === null || paymentsTable.table.primaryKey.length !== 1) return 0;
  const rest = key.slice('row:'.length);
  const paymentKey = pkOfRowKey(paymentsTable.table, rest.slice(rest.indexOf(':') + 1));
  const paymentPk = paymentKey === null ? undefined : Object.values(paymentKey)[0];
  if (paymentPk === undefined) return 0;

  const currency = attempt.takenCurrency ?? attempt.currency;
  const scale = currencyScale(currency);
  const owed = (await refundsRepo(deps.meta).forAttempt(attempt.id)).filter(
    (refund) => refund.settledAt !== null && refund.source !== 'dispute' && refund.currency === currency,
  );
  if (owed.length === 0) return 0;
  const db = found.target.db;
  const have = new Set(
    (
      (await db
        .selectFrom(found.table.id)
        .select(db.dynamic.ref(credits.ref))
        .where(db.dynamic.ref(credits.ref), 'in', owed.map((refund) => `refund:${refund.id}`) as never)
        .execute()) as Row[]
    ).map((row) => String(row[credits.ref])),
  );
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const actor = { kind: 'system' as const, id: null, label: 'Refund' };
  let written = 0;
  for (const refund of owed) {
    const refundRef = `refund:${refund.id}`;
    if (have.has(refundRef)) continue;
    // What is still creditable on the invoice: what was paid less what its notes already credit.
    const invoice = await deps.sources.readRow(connectionId, ref.tableName ?? '', ref.rowKey);
    if (invoice === null) return written;
    const paid = exactAmount(invoice[credits.paid] ?? 0, scale) ?? '0';
    const credited = exactAmount(invoice[credits.credited] ?? 0, scale) ?? '0';
    const left = subtractAmounts(paid, credited, scale) ?? '0';
    const amount = compareAmounts(refund.amount, left) === 1 ? left : (exactAmount(refund.amount, scale) ?? refund.amount);
    if (compareAmounts(amount, '0') !== 1) {
      deps.log?.warn({ attempt: attempt.id, refund: refund.id }, 'a refund on an invoice already credited in full: no credit note written');
      continue;
    }
    const value = payable.recordInto.amountUnit === 'minor' ? decimalToMinor(amount, scale) : amount;
    if (value === null) continue;
    const values: Row = {
      [credits.link]: payable.recordInto.linkValue,
      [credits.payment]: paymentPk,
      [credits.ref]: refundRef,
      [credits.amount]: value,
      ...(refund.note === null || refund.note.trim() === '' ? {} : { [credits.reason]: refund.note.trim().slice(0, 300) }),
    };
    const prepared: Row = {};
    for (const [column, one] of Object.entries(values)) {
      const resolved = found.table.columns.get(column);
      if (resolved !== undefined) prepared[column] = normalizeWriteValue(resolved, one);
    }
    try {
      await writes.create({ target: found.target, values: prepared, context: { origin: 'payment', hops: 0, actor, request: null }, announce: async () => {} });
      written += 1;
    } catch (error) {
      // Written a moment ago by another follower (its unique key): that one stands.
      const again = await db.selectFrom(found.table.id).select(db.dynamic.ref(credits.ref)).where(db.dynamic.ref(credits.ref), '=', refundRef as never).executeTakeFirst();
      if (again === undefined) {
        deps.log?.warn({ attempt: attempt.id, refund: refund.id, err: error }, 'a credit note could not be written to the invoice');
        throw error;
      }
    }
  }
  return written;
}
