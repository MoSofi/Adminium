// SPDX-License-Identifier: MIT
/**
 * Invoices one by one, from an app that builds them on an add-on's shape: the
 * invoice and who it is for, each payment on its own invoice, what was given
 * back, credit notes, one voided after it went, and those from before the
 * books were connected.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { AppDocument } from '../src/books/sources.js';
import { BILLER, INVOICES_ADD_ON, openShop, paidOnline, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

// The word needs the version that brings it, which this tree may not be yet.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an app's invoices in the books, on ${dialect}`, () => {
    let shop: Shop;
    let client: number;
    const went = async () => (await shop.sends()).map((one) => [one.kind, one.number, one.day, one.total, one.state, one.code]).sort((a, b) => String(a).localeCompare(String(b)));
    const of = async (kind: string, number?: string) => (await shop.sends()).filter((one) => one.kind === kind && (number === undefined || one.number === number));
    const document = async (kind: string, source: string): Promise<AppDocument> => {
      const answer = await shop.sources.document(shop.channel, { kind, source, asDay: null, id: (await shop.sends()).find((one) => one.kind === kind && one.source === source)?.id ?? null }, new Map());
      if (!answer.ok) throw new Error(JSON.stringify(answer));
      return answer.document;
    };
    const bill = async (number: string, issued_on: string, lines: [net: string, tax: string, rate: string, more?: Record<string, unknown>][], more: Record<string, unknown> = {}): Promise<number> => {
      const sum = (i: 0 | 1) => lines.reduce((all, one) => all + Number(one[i]), 0);
      const key = await shop.put('bills', { number, status: 'draft', issued_on, due_on: issued_on, currency: 'EUR', client_id: client, net: sum(0).toFixed(2), tax: sum(1).toFixed(2), total: (sum(0) + sum(1)).toFixed(2), ...more });
      for (const [net, tax, tax_rate, line] of lines) await shop.put('bill_lines', { document_id: key, net, tax, tax_rate, ...line });
      await shop.set('bills', key, { status: 'sent' });
      return key;
    };

    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()] });
      client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1\n20457 Hamburg', tax_number: 'DE123456789' });
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });

    it('offers one switch for invoices, and every line to match before it is needed', async () => {
      await bill('R-1', '2026-02-20', [['100.00', '19.00', '19']]);
      const paid = await bill('R-2', '2026-02-21', [['50.00', '9.50', '19']]);
      await shop.put('bill_payments', { document_id: paid, amount: '59.50', method: 'cash', paid_on: '2026-02-22' });
      expect((await shop.sources.rules(shop.channel)).map((one) => one.rule)).toEqual(['invoices', 'corrections']);
      expect((await shop.sources.questions(shop.channel)).map((one) => [one.question, one.start])).toEqual([['old-invoices', 'look']]);
      expect((await shop.sources.lines(shop.channel)).map((one) => one.line)).toEqual(['biller:exempt', 'biller:reverse-charge', 'biller:sales.1900', 'cash', 'rounding']);
      await shop.gear('invoices', 'self');
    });

    it('7: a deposit of 357.00 and a final invoice of 833.00, each paid on its own', async () => {
      const deposit = await bill('A-1', '2026-03-02', [['300.00', '57.00', '19']]);
      await shop.put('bill_payments', { document_id: deposit, amount: '357.00', method: 'bank-transfer', paid_on: '2026-03-02' });
      const last = await bill('A-2', '2026-03-02', [['700.00', '133.00', '19']]);
      await shop.put('bill_payments', { document_id: last, amount: '833.00', method: 'cash', paid_on: '2026-03-02' });
      await shop.at('2026-03-02T10:00:00Z');
      await shop.at('2026-03-02T10:20:00Z');
      expect((await of('invoice')).map((one) => [one.number, one.total, one.tax, one.state])).toEqual(expect.arrayContaining([['A-1', 35700, 5700, 'sent'], ['A-2', 83300, 13300, 'sent']]));
      const [first, second] = [await of('payment'), await of('invoice')];
      expect(first.map((one) => [one.total, one.state, second.find((base) => base.id === one.needsId)?.number]).sort()).toEqual([[35700, 'sent', 'A-1'], [83300, 'sent', 'A-2']]);
      expect(first.reduce((sum, one) => sum + one.total, 0)).toBe(119000);
      const [held] = (await shop.sends()).filter((one) => one.number === 'A-1');
      expect((await document('invoice', held!.source)).party).toEqual({ name: 'Nordlicht GmbH', email: null, taxNumber: 'DE123456789', address: ['Hafenstr. 1', '20457 Hamburg'], country: null });
    });

    it('looks for an invoice from before the start by its number, and makes none', async () => {
      // R-1 was still open, and is not in the books: a person says what became of it. R-2 was paid: nobody asks for it.
      const [old] = await of('invoice', 'R-1');
      expect([old!.state, old!.remoteId]).toEqual(['needs-you', null]);
      expect(await of('invoice', 'R-2')).toEqual([]);
      expect(shop.s.books.demo!.documents('acme').some((held) => held.number === 'R-1')).toBe(false);
      await shop.answer('old-invoices', 'mine');
    });

    it('splits two rates and a line without tax, and says it when lines and total differ', async () => {
      const two = await bill('A-3', '2026-03-03', [['100.00', '19.00', '19'], ['50.00', '3.50', '7']]);
      const [abroad] = [await bill('A-4', '2026-03-03', [['80.00', '0.00', '0', { exempt_reason: 'reverse-charge' }]], { tax_note: 'reverse-charge' })];
      const wrong = await bill('A-5', '2026-03-03', [['10.00', '1.90', '19']], { net: '20.00', total: '21.90' });
      expect((await document('invoice', `${shop.place}~${String(two)}`)).lines.map((one) => [one.line, one.net, one.tax])).toEqual([['biller:sales.1900', 10000, 1900], ['biller:sales.700', 5000, 350]]);
      expect((await document('invoice', `${shop.place}~${String(abroad)}`)).lines.map((one) => [one.line, one.net, one.tax])).toEqual([['biller:reverse-charge', 8000, 0]]);
      expect(await shop.sources.document(shop.channel, { kind: 'invoice', source: `${shop.place}~${String(wrong)}`, asDay: null, id: null }, new Map())).toMatchObject({ ok: false, why: 'failed', check: 'invoice-lines', rows: [{ label: 'A-5' }] });
    });

    it('takes a credit note apart as its invoice is, the last one with all that is left; money given back follows its payment', async () => {
      const key = await bill('A-6', '2026-03-03', [['33.33', '6.33', '19'], ['10.00', '0.70', '7']]);
      const paid = await shop.put('bill_payments', { document_id: key, amount: '50.36', method: 'cash', paid_on: '2026-03-03' });
      const parts = [];
      for (const [i, amount] of ['20.00', '20.00', '10.36'].entries()) parts.push(await shop.put('bill_credits', { document_id: key, number: `G-${String(i + 1)}`, issued_on: '2026-03-03', amount }));
      const lines = new Map<string, [number, number]>();
      for (const one of parts) {
        const credit = await document('credit', `${shop.place}~${String(one)}`);
        expect(credit.net + credit.tax).toBe(credit.total);
        for (const { line, net, tax } of credit.lines) lines.set(line, [(lines.get(line)?.[0] ?? 0) + net, (lines.get(line)?.[1] ?? 0) + tax]);
      }
      expect(Object.fromEntries(lines)).toEqual({ 'biller:sales.1900': [3333, 633], 'biller:sales.700': [1000, 70] });
      await shop.set('bill_payments', paid, { given_back: '10.00' });
      await shop.at('2026-03-03T10:00:00Z');
      await shop.at('2026-03-03T10:20:00Z');
      await shop.at('2026-03-03T10:40:00Z');
      await shop.set('bill_payments', paid, { given_back: '25.00' });
      await shop.at('2026-03-03T12:00:00Z');
      await shop.at('2026-03-03T12:20:00Z');
      expect((await of('refund')).map((one) => [one.total, one.state])).toEqual([[1000, 'sent'], [1500, 'sent']]);
      expect((await of('credit')).map((one) => [one.number, one.total, one.state])).toEqual([['G-1', 2000, 'sent'], ['G-2', 2000, 'sent'], ['G-3', 1036, 'sent']]);
    });

    it('sends an invoice that somebody only tried a payment on, without the try', async () => {
      const key = await bill('A-T', '2026-03-03', [['100.00', '19.00', '19']]);
      const paid = (await of('payment')).length;
      await paidOnline(shop, { orders: 'bills', order: key, payments: 'bill_payments', link: 'document_id' }, { amount: '119.00', paid_on: '2026-03-03' }, 'test');
      await shop.at('2026-03-03T12:30:00Z');
      await shop.at('2026-03-03T12:40:00Z');
      expect((await of('invoice', 'A-T')).map((one) => [one.total, one.state])).toEqual([[11900, 'sent']]);
      // The try is written down with its reason, and never goes.
      expect((await of('payment')).slice(paid).length + paid).toBe(paid + 1);
      expect((await of('payment')).filter((one) => one.code === 'test-payment').map((one) => [one.total, one.state])).toEqual([[11900, 'left-out']]);
    });

    it('answers an invoice voided after it went with a credit of the whole, once corrections are on', async () => {
      const key = await bill('A-7', '2026-03-03', [['100.00', '19.00', '19']]);
      const never = await bill('A-8', '2026-03-03', [['1.00', '0.19', '19']]);
      await shop.set('bills', never, { status: 'void' });
      await shop.at('2026-03-03T13:00:00Z');
      await shop.set('bills', key, { status: 'void' });
      await shop.at('2026-03-04T09:00:00Z');
      const [sent] = await of('invoice', 'A-7');
      expect(await shop.sources.changedHere!(shop.channel, sent!)).toBe(true);
      expect(await of('invoice', 'A-8')).toEqual([]);
      await shop.gear('corrections', 'self');
      await shop.at('2026-03-04T09:20:00Z');
      await shop.at('2026-03-04T09:40:00Z');
      const voided = (await of('credit')).find((one) => one.source.includes('~void~'));
      expect([voided!.day, voided!.total, voided!.tax, voided!.state, voided!.correctsId]).toEqual(['2026-03-04', 11900, 1900, 'sent', sent!.id]);
      expect(await shop.sources.changedHere!(shop.channel, sent!)).toBe(false);
      expect((await went()).filter(([, , , , state]) => state !== 'sent').map((one) => [one[1], one[5]])).toEqual([['A-5', 'does-not-add-up'], ['R-1', expect.any(String)], [expect.any(String), 'test-payment']]);
    });

    it('books a rate of 0 % by law as a sale at 0 %, said for the whole invoice or for one line, and its credit note too', async () => {
      const free = { exempt_reason: 'exempt' };
      const solar = await bill('Z-1', '2026-03-03', [['1000.00', '0.00', '0']], { tax_note: 'solar-zero-rate' });
      const mixed = await bill('Z-2', '2026-03-03', [['500.00', '0.00', '0', { exempt_reason: 'solar-zero-rate' }], ['40.00', '0.00', '0', free], ['100.00', '19.00', '19']]);
      const exempt = await bill('Z-3', '2026-03-03', [['60.00', '0.00', '0']], { tax_note: 'exempt' });
      const credit = await shop.put('bill_credits', { document_id: solar, number: 'GZ-1', issued_on: '2026-03-03', amount: '250.00' });
      const lines = async (kind: string, key: number) => (await document(kind, `${shop.place}~${String(key)}`)).lines.map((one) => [one.line, one.text, one.net, one.tax]);
      expect(await lines('invoice', solar)).toEqual([['biller:sales.0', 'Biller: sales 0%', 100000, 0]]);
      expect(await lines('invoice', mixed)).toEqual([['biller:exempt', 'Biller: exempt', 4000, 0], ['biller:sales.0', 'Biller: sales 0%', 50000, 0], ['biller:sales.1900', 'Biller: sales 19%', 10000, 1900]]);
      expect(await lines('invoice', exempt)).toEqual([['biller:exempt', 'Biller: exempt', 6000, 0]]);
      expect(await lines('credit', credit)).toEqual([['biller:sales.0', 'Biller: sales 0%', 25000, 0]]);
      // The line can be matched, at its rate, apart from what is exempt.
      expect((await shop.sources.lines(shop.channel)).filter((one) => one.rateBp === 0).map((one) => [one.line, one.words.key])).toEqual(expect.arrayContaining([['biller:sales.0', 'sales'], ['biller:exempt', 'exempt'], ['biller:reverse-charge', 'reverse-charge']]));
    });
  });
}

describe.skipIf(!LEGS[0]![1])('an app that says nobody its invoices are for', () => {
  it('has no switch, and none of its lines is on the matching page', async () => {
    const shop = await openShop('sqlite', '2026-03-02', { ...BILLER(), documents: undefined }, { key: 'biller', addOns: [INVOICES_ADD_ON()] });
    try {
      const client = await shop.put('clients', { company: 'Nordlicht GmbH' });
      const key = await shop.put('bills', { number: 'R-1', status: 'draft', issued_on: '2026-03-02', due_on: '2026-03-02', currency: 'EUR', client_id: client, net: '100.00', tax: '19.00', total: '119.00' });
      await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '19.00', tax_rate: '19' });
      await shop.put('bill_payments', { document_id: key, amount: '119.00', method: 'cash', paid_on: '2026-03-02' });
      expect(await shop.sources.rules(shop.channel)).toEqual([]);
      expect(await shop.sources.lines(shop.channel)).toEqual([]);
      // Beside another app's invoices, whose switch is on: this one's are nobody's to send.
      const found = [];
      for await (const one of shop.sources.collect(shop.channel, new Set(['invoices', 'corrections']), async (_kind, sources) => [...sources], new Map())) found.push(one);
      expect(found).toEqual([]);
    } finally {
      await shop.close();
    }
  }, 240_000);
});
