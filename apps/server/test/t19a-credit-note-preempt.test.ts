// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): staff can pre-empt the
 * engine's credit note for an online refund (T12b). The write guard
 * (`crud/payment-rows.ts`) covers an invoice shape's `#payments` part only;
 * the `#credits` part's `refund_ref` and `payment_id` are plain writable
 * columns, while `writeCreditNotes` (`payments/credit-notes.ts`) skips a
 * refund whose `refund:<id>` is already there. So a staff member who may make
 * credit notes writes one naming a refund before it settles, and the
 * invoice's note for that refund is theirs (their amount, their reason); the
 * engine writes none. Fails today; passes once fixed.
 *
 * Built like the invoice@3 case of `payments-refunds.test.ts` (T12b): the
 * staff write goes through the write service as the dashboard writes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { PaymentProvider, RefundInput, RefundState } from '@adminium/add-on-contracts';
import { paymentAttemptsRepo, type PayableRef } from '@adminium/meta';

import { createPayableSources, type PayableSources } from '../src/payments/payables.js';
import { recordAttempt } from '../src/payments/record.js';
import { requestRefund, settleRefund, type RefundDeps } from '../src/payments/refunds.js';
import { installInvoicing, invoicingManifest, invoicingTables, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

const PROVIDER = 'payments-fake';

function tables(): Record<string, unknown>[] {
  const all = invoicingTables();
  // An invoice on the Invoices shape's third version (CR-INV-1): paid counts what was taken, and refunds are credit notes.
  all.push({
    ref: 'shape3_invoices',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'number', type: 'text', maxLength: 24, nullable: true },
      { ref: 'status', type: 'enum', enum: ['draft', 'sent', 'void'], default: 'draft' },
      { ref: 'currency', type: 'text', maxLength: 3, nullable: true },
      { ref: 'total', type: 'decimal', scale: 2, nullable: true },
      { ref: 'paid', type: 'decimal', scale: 2, nullable: true, rules: { rollup: { from: 'shape3_payments', via: 'document_id', sum: 'amount', where: { column: 'voided', eq: false }, balance: { column: 'balance', of: 'total' }, cap: true } } },
      { ref: 'balance', type: 'decimal', scale: 2, nullable: true },
      { ref: 'credited', type: 'decimal', scale: 2, nullable: true, rules: { rollup: { from: 'shape3_credits', via: 'document_id', sum: 'amount', balance: { column: 'creditable', of: 'paid' }, cap: true } } },
      { ref: 'creditable', type: 'decimal', scale: 2, nullable: true },
    ],
  });
  all.push({
    ref: 'shape3_payments',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'document_id', type: 'fk', references: 'shape3_invoices' },
      { ref: 'amount', type: 'decimal', scale: 2 },
      { ref: 'currency', type: 'text', maxLength: 3, nullable: true },
      { ref: 'paid_on', type: 'date', nullable: true },
      { ref: 'method', type: 'text', maxLength: 40, nullable: true },
      { ref: 'method_note', type: 'text', maxLength: 120, nullable: true },
      { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true },
      { ref: 'refunded_amount', type: 'decimal', scale: 2, default: 0 },
      { ref: 'voided', type: 'bool', default: false },
    ],
  });
  all.push({
    ref: 'shape3_credits',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'document_id', type: 'fk', references: 'shape3_invoices' },
      { ref: 'amount', type: 'decimal', scale: 2 },
      { ref: 'reason', type: 'text', maxLength: 300, nullable: true },
      { ref: 'payment_id', type: 'fk', references: 'shape3_payments', nullable: true },
      { ref: 'refund_ref', type: 'text', maxLength: 80, nullable: true, unique: true },
    ],
  });
  return all;
}

/** A stand-in provider: refunds settle as `next` says; `move` settles one on its side. */
function fakeProvider() {
  const byKey = new Map<string, RefundState>();
  const byRef = new Map<string, RefundState>();
  let next: RefundState['status'] = 'succeeded';
  let count = 0;
  const provider = {
    key: PROVIDER,
    mode: 'live',
    async refund(input: RefundInput) {
      const known = byKey.get(input.idempotencyKey);
      if (known !== undefined) return known;
      count += 1;
      const state: RefundState = { ok: true, ref: `re_${String(count)}`, paymentRef: input.paymentRef, status: next, amount: input.amount, currency: input.currency, failureMessage: null };
      byKey.set(input.idempotencyKey, state);
      byRef.set(state.ref, state);
      return state;
    },
    async refundStatus(ref: string) {
      return byRef.get(ref) ?? ({ ok: false, code: 'NOT_FOUND', providerMessage: 'No such refund.', retryable: false } as const);
    },
  } as unknown as PaymentProvider;
  return {
    provider,
    setNext: (status: RefundState['status']) => (next = status),
    move: (ref: string, status: RefundState['status']) => {
      byRef.set(ref, { ...byRef.get(ref)!, status });
    },
  };
}

describe.each(LEGS)('a credit note for an online refund — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let sources: PayableSources;
  let deps: RefundDeps;
  let fake: ReturnType<typeof fakeProvider>;
  let n = 0;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, invoicingManifest(tables()));
    await h.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' } as never).where('id', '=', h.connectionId).execute();
    w = await writerFor(h);
    for (const [ref, part] of [['shape3_invoices', 'document'], ['shape3_payments', 'payments'], ['shape3_credits', 'credits']] as const) {
      await h.meta.db.updateTable('adminium_app_tables').set({ builtOn: `invoices/invoice@3#${part}` } as never).where('connectionId', '=', h.connectionId).where('ref', '=', ref).execute();
    }
    sources = createPayableSources({ meta: h.meta, manager: h.manager });
    fake = fakeProvider();
    deps = { meta: h.meta, sources, providerFor: async () => ({ ok: true, key: PROVIDER, mode: 'live', provider: fake.provider, redirectHosts: [] }) };
  }, 180_000);

  afterAll(async () => {
    if (available) await h.close();
  });

  const key = () => {
    n += 1;
    return `rk-${dialect}-${String(n).padStart(4, '0')}-abcdefgh`;
  };

  /** A live payment the provider took, written down by the record job. */
  async function paid(ref: PayableRef, label: string, amount: string): Promise<string> {
    const attempts = paymentAttemptsRepo(h.meta);
    n += 1;
    const attempt = (await attempts.create({ provider: PROVIDER, mode: 'live', accountId: 'acct', payable: ref, payableLabel: label, amount, currency: 'EUR', linkId: null, nonce: `nonce-${dialect}-${String(n)}`, createdBy: null }))!;
    await attempts.move(attempt.id, 'open', { providerRef: `cs_${dialect}_${String(n)}` });
    await attempts.move(attempt.id, 'succeeded', { takenAmount: amount, takenCurrency: 'EUR', paymentRef: `pi_${dialect}_${String(n)}`, paidWith: { method: 'card', label: 'Visa ••4242', delayed: false } });
    expect(await recordAttempt({ meta: h.meta, sources }, attempt.id)).toMatchObject({ state: 'recorded' });
    return attempt.id;
  }

  it.runIf(available)("refuses a staff member's credit note naming an online refund, and the engine's own note stands once it settles", async () => {
    const invoice = await w.create('shape3_invoices', { number: 'SINV-P', currency: 'EUR', total: '100.00' });
    await w.update('shape3_invoices', invoice['id'], { status: 'sent' });
    const ref: PayableRef = { kind: 'shape', connectionId: h.connectionId, tableName: w.targetOf('shape3_invoices').table.id, rowKey: String(invoice['id']) };
    const attemptId = await paid(ref, 'SINV-P', '100.00');
    const paymentId = (await h.rows(`select id from ${h.real('shape3_payments')} where payment_ref = '${attemptId}'`))[0]!['id'];

    // A refund asked for, still pending at the provider: no note yet.
    fake.setNext('pending');
    const asked = await requestRefund(deps, { attemptId, amount: '35.00', reason: 'other', note: 'Moved to the evening group', key: key(), requestedBy: null });
    fake.setNext('succeeded');
    expect(asked).toMatchObject({ ok: true, refund: { state: 'pending' } });
    const refund = (asked as { refund: { id: string; providerRefundId: string } }).refund;
    const refundRef = `refund:${refund.id}`;
    expect(await h.rows(`select id from ${h.real('shape3_credits')} where refund_ref = '${refundRef}'`)).toEqual([]);

    // Control: a note made by hand, naming no refund, is staff's to make.
    await expect(w.create('shape3_credits', { document_id: invoice['id'], amount: '5.00', reason: 'Paid back by bank' })).resolves.toBeDefined();

    // The pre-emption: a staff member writes the refund's note first, with their own amount and reason.
    let staffWrite: unknown = null;
    try {
      await w.create('shape3_credits', { document_id: invoice['id'], amount: '1.00', reason: 'Goodwill', payment_id: paymentId, refund_ref: refundRef });
    } catch (error) {
      staffWrite = error;
    }

    // The refund settles at the provider; the engine follows it.
    fake.move(refund.providerRefundId, 'succeeded');
    expect(await settleRefund(deps, refund.id)).toMatchObject({ state: 'succeeded' });
    const notes = await h.rows(`select amount, reason from ${h.real('shape3_credits')} where refund_ref = '${refundRef}'`);
    expect(
      notes.map((row) => [Number(row['amount']), row['reason']]),
      "the invoice's credit note for the refund is the staff member's, not the engine's",
    ).toEqual([[35, 'Moved to the evening group']]);
    expect(staffWrite, 'a staff write of refund_ref (the engine’s column) was accepted').not.toBeNull();
  });
});
