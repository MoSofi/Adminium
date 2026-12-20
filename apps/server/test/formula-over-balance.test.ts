// SPDX-License-Identifier: MIT
/**
 * A FORMULA OVER A BALANCE MOVES WITH IT, on every engine. An invoice keeps
 * what its payments add up to (`paid`) and the balance beside it
 * (`balance = total − paid`), and a formula reads the balance: open while it
 * is not 0. A payment that settles the invoice moves the balance to 0, and
 * the formula with it; one taken away opens it again; a total changed by
 * hand moves the balance and the formula too. A formula over the total itself
 * was always worked out again — the one over the balance stayed as it was.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function books(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'books',
    name: 'Books',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Invoices and their payments' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.1' },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'invoices',
          columns: [
            id,
            { ref: 'total', type: 'decimal', scale: 2, default: 0 },
            { ref: 'paid', type: 'decimal', scale: 2, default: 0, rules: { rollup: { from: 'payments', via: 'invoice_id', sum: 'amount', balance: { column: 'balance', of: 'total' } } } },
            { ref: 'balance', type: 'decimal', scale: 2, nullable: true },
            { ref: 'open', type: 'int', default: 0, rules: { formula: { if: [{ neq: ['balance', 0] }, 1, 0] } } },
            // Over the open flag: a formula two steps from the balance moves too.
            { ref: 'chase', type: 'int', default: 0, rules: { formula: { mul: ['open', 2] } } },
          ],
        },
        {
          ref: 'payments',
          columns: [id, { ref: 'invoice_id', type: 'fk', references: 'invoices' }, { ref: 'amount', type: 'decimal', scale: 2 }],
        },
      ],
    },
    pages: [{ ref: 'overview', template: 'page-dashboard', title: { key: 't', fallback: 'Overview' }, nav: { group: 'books', icon: 'home', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
  };
}

describe.each(LEGS)('a formula over a balance moves with it — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  const read = async (invoice: unknown) => {
    const [row] = await h.rows(`SELECT paid, balance, open, chase FROM ${h.real('invoices')} WHERE id = ${String(invoice)}`);
    return [row!['paid'], row!['balance'], row!['open'], row!['chase']].map((value) => Number(value));
  };
  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, books());
    w = await writerFor(h, 'UTC');
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  it.runIf(available)('closes an invoice its payments settle, and opens it again when one is taken back to nothing', async () => {
    const invoice = await w.create('invoices', { total: '10.00' });
    await w.create('payments', { invoice_id: invoice['id'], amount: '4.00' });
    expect(await read(invoice['id'])).toEqual([4, 6, 1, 2]);
    const last = await w.create('payments', { invoice_id: invoice['id'], amount: '6.00' });
    expect(await read(invoice['id'])).toEqual([10, 0, 0, 0]);
    await w.update('payments', last['id'], { amount: '0.00' });
    expect(await read(invoice['id'])).toEqual([4, 6, 1, 2]);
  });

  it.runIf(available)('moves with a payment changed, and with a total changed by hand', async () => {
    const invoice = await w.create('invoices', { total: '10.00' });
    const payment = await w.create('payments', { invoice_id: invoice['id'], amount: '5.00' });
    await w.update('payments', payment['id'], { amount: '10.00' });
    expect(await read(invoice['id'])).toEqual([10, 0, 0, 0]);
    await w.update('invoices', invoice['id'], { total: '12.00' });
    expect(await read(invoice['id'])).toEqual([10, 2, 1, 2]);
    await w.update('invoices', invoice['id'], { total: '10.00' });
    expect(await read(invoice['id'])).toEqual([10, 0, 0, 0]);
  });
});
