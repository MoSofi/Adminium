// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE INVOICES ADD-ON'S `invoice@3`, KEPT BY ADMINIUM ON EVERY ENGINE
 * (plan 92, CR-INV-1 and CR-INV-2).
 *
 * The shape is read from the add-ons checkout as it is, and an app's tables
 * are spelled out from it (the add-on's settings read from the app's own
 * settings row, the one change). Then Adminium keeps its rules: a line's tax
 * at its own rate, an exemption, the invoice's tax as the lines' sum, none
 * under reverse charge (which asks for the buyer's VAT number); a paid invoice
 * that stays paid when a credit note is issued, notes numbered in their own
 * series, locked from birth and never deleted, never past what was paid, and
 * a payment a note names held as it was.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from '../../invoicing-install.helpers.js';
import { ADD_ONS_REPO } from '../harness.js';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a manifest read freely

/** The Invoices manifest of the checkout, or null when there is none. */
function invoicesManifest(): Json | null {
  if (ADD_ONS_REPO === undefined || ADD_ONS_REPO === '') return null;
  const file = join(ADD_ONS_REPO, 'packages', 'invoices', 'manifest.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Json) : null;
}

const manifest = invoicesManifest();
const shape = (name: string, version: number): Json | undefined => (manifest?.['addOn']?.['shapes'] as Json[] | undefined)?.find((one) => one['name'] === name && one['version'] === version);
const v3 = shape('invoice', 3);

const TABLES: Record<string, string> = { document: 'invoices', lines: 'invoice_lines', payments: 'payments', credits: 'credit_notes', 'quote@1/document': 'quotes' };

/** A shape's part as an app spells it: its tables by the app's names, the add-on's settings from the app's settings row. */
function spelled(part: Json, names: Record<string, string>): Json {
  const text = JSON.stringify(part).replace(/\{"addOn":"invoices","setting":"([a-z_]+)"\}/g, '{"table":"settings","column":"$1"}');
  const out = JSON.parse(text) as Json;
  for (const column of out['columns'] as Json[]) {
    if (typeof column['references'] === 'string') column['references'] = names[column['references']] ?? column['references'];
    const rollup = column['rules']?.['rollup'];
    if (rollup !== undefined) rollup['from'] = names[rollup['from']] ?? rollup['from'];
  }
  const states = out['states'];
  if (states?.['children'] !== undefined) states['children'] = Object.fromEntries(Object.entries(states['children'] as Json).map(([ref, rule]) => [names[ref] ?? ref, rule]));
  for (const moves of Object.values((states?.['moves'] ?? {}) as Record<string, (string | Json)[]>)) {
    for (const move of moves) {
      if (typeof move === 'string') continue;
      const requires = move['requires'] as Json | undefined;
      const kids = requires?.['children'];
      if (requires !== undefined && kids !== undefined) requires['children'] = Object.fromEntries(Object.entries(kids as Json).map(([ref, n]) => [names[ref] ?? ref, n]));
    }
  }
  return out;
}

function tables(): Json[] {
  const settings: Json[] = [{ ref: 'id', type: 'int', role: 'pk' }];
  for (const setting of (manifest?.['settings'] ?? []) as Json[]) {
    const key = setting['key'] as string;
    if (!/^(prefix_|number_start_|default_tax_rate|default_terms|tax_name|default_ladder)/.test(key)) continue;
    if (setting['type'] === 'number') settings.push({ ref: key, type: key === 'default_tax_rate' ? 'decimal' : 'int', ...(key === 'default_tax_rate' ? { scale: 3 } : {}), nullable: true, default: setting['default'] });
    else settings.push({ ref: key, type: 'text', maxLength: 40, nullable: true, ...(setting['default'] === '' ? {} : { default: setting['default'] }) });
  }
  const quote = shape('quote', 1)!;
  const quoteNames = { document: 'quotes', lines: 'quote_lines', 'invoice@1/document': 'invoices' };
  return [
    { ref: 'settings', columns: settings },
    { ref: 'invoices', ...spelled(v3!['parts']['document'], TABLES) },
    { ref: 'invoice_lines', ...spelled(v3!['parts']['lines'], TABLES) },
    { ref: 'payments', ...spelled(v3!['parts']['payments'], TABLES) },
    { ref: 'credit_notes', ...spelled(v3!['parts']['credits'], TABLES) },
    { ref: 'quotes', ...spelled(quote['parts']['document'], quoteNames) },
    { ref: 'quote_lines', ...spelled(quote['parts']['lines'], quoteNames) },
  ];
}

const refused = async (run: Promise<unknown>): Promise<string> => {
  try {
    await run;
  } catch (error) {
    return `${String((error as Error).message ?? error)} ${JSON.stringify((error as { details?: unknown }).details ?? {})}`;
  }
  throw new Error('the save went through');
};

describe.each(LEGS)('invoice@3 kept by Adminium — %s', (dialect, available) => {
  const run = available && v3 !== undefined;
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  const row = async (ref: string, id: unknown) => (await h.rows(`select * from ${h.real(ref)} where id = ${String(id)}`))[0]!;
  const n = (value: unknown) => Number(value).toFixed(2);

  beforeAll(async () => {
    if (!run) return;
    h = await installInvoicing(dialect, invoicingManifest(tables()));
    await h.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' } as never).where('id', '=', h.connectionId).execute();
    w = await writerFor(h);
    await w.create('settings', { default_tax_rate: '23' });
  }, 240_000);
  afterAll(async () => {
    if (run) await h.close();
  });

  it.skipIf(!run)('taxes each line at its own rate, leaves an exempt line out, and sums the invoice’s tax from the lines', async () => {
    const invoice = await w.create('invoices', {});
    expect(n((await row('invoices', invoice['id']))['tax_rate'])).toBe('23.00');
    await w.create('invoice_lines', { document_id: invoice['id'], position: 1, description: 'Course fee', qty: 1, rate: '360.00' });
    await w.create('invoice_lines', { document_id: invoice['id'], position: 2, description: 'Printed workbook', qty: 1, rate: '15.00', tax_rate: '6' });
    await w.create('invoice_lines', { document_id: invoice['id'], position: 3, description: 'Exam fee', qty: 1, rate: '40.00', exempt_reason: 'Art. 9(1)(e) CIVA' });
    const lines = await h.rows(`select tax_rate, tax from ${h.real('invoice_lines')} where document_id = ${String(invoice['id'])} order by position`);
    expect(lines.map((line) => [n(line['tax_rate']), n(line['tax'])])).toEqual([
      ['23.00', '82.80'],
      ['6.00', '0.90'],
      ['23.00', '0.00'],
    ]);
    const after = await row('invoices', invoice['id']);
    expect([n(after['subtotal']), n(after['lines_tax']), n(after['tax']), n(after['total'])]).toEqual(['415.00', '83.70', '83.70', '498.70']);
  });

  it.skipIf(!run)('charges no tax under reverse charge, and asks for the buyer’s VAT number', async () => {
    const invoice = await w.create('invoices', {});
    await w.create('invoice_lines', { document_id: invoice['id'], position: 1, description: 'Work English seats', qty: 8, rate: '150.00' });
    expect(await refused(w.update('invoices', invoice['id'], { tax_note: 'reverse-charge' }))).toMatch(/buyer_tax_id|required/i);
    await w.update('invoices', invoice['id'], { tax_note: 'reverse-charge', buyer_tax_id: 'ESB00000000', tax_note_text: 'Art. 196 Directive 2006/112/EC' });
    const after = await row('invoices', invoice['id']);
    expect([n(after['subtotal']), n(after['lines_tax']), n(after['tax']), n(after['total'])]).toEqual(['1200.00', '276.00', '0.00', '1200.00']);
  });

  it.skipIf(!run)('keeps a paid invoice paid when a credit note is issued, numbered in its own series', async () => {
    const invoice = await w.create('invoices', { tax_rate: '0' });
    await w.create('invoice_lines', { document_id: invoice['id'], position: 1, description: 'Teen B1 · Term 1', qty: 1, rate: '360.00', tax_rate: '0' });
    await w.update('invoices', invoice['id'], { status: 'sent' });
    const payment = await w.create('payments', { document_id: invoice['id'], amount: '360.00', method: 'bank-transfer', paid_on: '2026-09-18' });
    expect(n((await row('invoices', invoice['id']))['balance'])).toBe('0.00');
    // The money went back by bank: the payment row says what was refunded, and paid does not move.
    await w.update('payments', payment['id'], { refunded_amount: '120.00' });
    const note = await w.create('credit_notes', { document_id: invoice['id'], amount: '120.00', reason: 'Moved to the evening group', payment_id: payment['id'] });
    const made = await row('credit_notes', note['id']);
    expect(made['number']).toBe('CN-0001');
    expect(made['invoice_number']).toBe((await row('invoices', invoice['id']))['number']);
    expect(made['currency']).toBe('EUR');
    expect(String(made['issued_on']).length).toBeGreaterThan(0);
    const after = await row('invoices', invoice['id']);
    expect([n(after['paid']), n(after['balance']), n(after['refunded']), n(after['credited']), n(after['creditable'])]).toEqual(['360.00', '0.00', '120.00', '120.00', '240.00']);
    const second = await w.create('credit_notes', { document_id: invoice['id'], amount: '40.00', reason: 'A missed lesson' });
    expect((await row('credit_notes', second['id']))['number']).toBe('CN-0002');
  });

  it.skipIf(!run)('never credits past what was paid, never changes or deletes a note, and holds the payment a note names', async () => {
    const [invoice] = await h.rows(`select * from ${h.real('invoices')} where credited is not null`);
    const [note] = await h.rows(`select * from ${h.real('credit_notes')} where payment_id is not null`);
    await refused(w.create('credit_notes', { document_id: invoice!['id'], amount: '200.01', reason: 'Too much' }));
    await refused(w.update('credit_notes', note!['id'], { amount: '1.00' }));
    await refused(w.writes.delete({ target: w.targetOf('credit_notes'), pk: { id: note!['id'] }, context: w.desk, announce: async () => {} }));
    await refused(w.update('payments', note!['payment_id'], { voided: true }));
    expect(n((await row('credit_notes', note!['id']))['amount'])).toBe('120.00');
  });

  it.skipIf(!run)('takes no credit note on an invoice that was never sent', async () => {
    const draft = await w.create('invoices', {});
    await refused(w.create('credit_notes', { document_id: draft['id'], amount: '1.00' }));
  });
});
