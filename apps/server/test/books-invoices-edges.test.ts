// SPDX-License-Identifier: MIT
/** Invoices and the month's file at their edges: what is changed after it went, and what a file does not hold. */
import { demoAccountingFile, type AccountingFileCustomer, type AccountingFileInput } from '@adminium/add-on-contracts';
import { outsideSendsRepo } from '@adminium/meta';
import { describe, expect, it, vi } from 'vitest';

import { BILLER, INVOICES_ADD_ON, openShop, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

describe('the practice file', () => {
  const build = (number: string) => {
    const document = { key: 'k', kind: 'invoice', number, day: '2026-03-02', due: null, currency: 'EUR', decimals: 2, customer: null, on: null, lines: [{ text: 'x', account: '8401', taxCode: '3', net: 100, tax: 19 }], money: [], net: 100, tax: 19, total: 119 };
    const file = demoAccountingFile.build({ settings: {}, from: '2026-03-01', to: '2026-03-31', madeAt: '2026-04-01T00:00:00.000Z', part: 1, documents: [document] } as never as AccountingFileInput);
    return new TextDecoder().decode((file as { bytes: Uint8Array }).bytes).split('\r\n').slice(2, -1);
  };
  it('holds no cell that a table program would run', () => {
    expect(build('=HYPERLINK("http://x","y")')[0]!.split(';')[2]).not.toMatch(/^"?[=+@-]/);
  });
  it('keeps one invoice on one line, whatever its number holds', () => {
    expect(build('A-1\r\n2026-03-02;invoice;A-2;;8401;3;1.00;0.19;1.19')).toHaveLength(1);
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the edges of invoices and files, on ${dialect}`, () => {
    const using = (byFile: boolean, run: (shop: Shop, bill: (number: string, day: string) => Promise<number>) => Promise<void>) => async () => {
      const shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()], ...(byFile ? { byFile: true } : {}) });
      try {
        const client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE1' });
        await shop.gear('invoices', 'self');
        await shop.gear('corrections', 'self');
        await run(shop, async (number, day) => {
          const key = await shop.put('bills', { number, status: 'draft', issued_on: day, due_on: day, currency: 'EUR', client_id: client, net: '100.00', tax: '19.00', total: '119.00' });
          await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '19.00', tax_rate: '19' });
          await shop.set('bills', key, { status: 'sent' });
          return key;
        });
      } finally {
        await shop.close();
      }
    };
    const changed = async (shop: Shop): Promise<string[]> => {
      const out: string[] = [];
      for (const send of await shop.sends()) if (send.state === 'sent' && (await shop.sources.changedHere!(shop.channel, send))) out.push(send.kind);
      return out;
    };
    /** What the books hold of invoices and credit notes. */
    const held = async (shop: Shop) => (await shop.sends()).filter((one) => one.state === 'sent').reduce((sum, one) => sum + (one.kind === 'invoice' ? one.total : one.kind === 'credit' ? -one.total : 0), 0);

    it('a credit note changed after it went is shown', using(false, async (shop, bill) => {
      const key = await bill('A-1', '2026-03-02');
      const note = await shop.put('bill_credits', { document_id: key, number: 'C-1', issued_on: '2026-03-03', amount: '11.90' });
      for (const at of ['2026-03-03T10:00:00Z', '2026-03-03T11:00:00Z']) await shop.at(at);
      expect(await held(shop)).toBe(11900 - 1190);
      await shop.set('bill_credits', note, { amount: '119.00' });
      for (const at of ['2026-03-04T10:00:00Z', '2026-03-05T11:00:00Z']) await shop.at(at);
      expect({ held: await held(shop), shown: await changed(shop) }).not.toEqual({ held: 11900 - 1190, shown: [] });
    }));

    it('an invoice voided and brought back by Undo is in the books again, or shown', using(false, async (shop, bill) => {
      const key = await bill('A-1', '2026-03-02');
      for (const at of ['2026-03-03T10:00:00Z', '2026-03-03T11:00:00Z']) await shop.at(at);
      await shop.set('bills', key, { status: 'void' });
      for (const at of ['2026-03-04T10:00:00Z', '2026-03-04T11:00:00Z']) await shop.at(at);
      expect(await held(shop)).toBe(0);
      await shop.set('bills', key, { status: 'sent' });
      for (const at of ['2026-03-05T10:00:00Z', '2026-03-06T11:00:00Z']) await shop.at(at);
      expect({ held: await held(shop), shown: await changed(shop) }).not.toEqual({ held: 0, shown: [] });
    }));

    it('a payment written with a minus is booked or said to be left out', using(false, async (shop, bill) => {
      const key = await bill('A-1', '2026-03-02');
      await shop.put('bill_payments', { document_id: key, amount: '119.00', method: 'cash', paid_on: '2026-03-03' });
      await shop.put('bill_payments', { document_id: key, amount: '-119.00', method: 'cash', paid_on: '2026-03-03' });
      for (const at of ['2026-03-04T10:00:00Z', '2026-03-04T11:00:00Z', '2026-03-05T11:00:00Z']) await shop.at(at);
      expect((await shop.sends()).filter((one) => ['payment', 'refund'].includes(one.kind)).length).toBe(2);
    }));

    it('an invoice, a payment or a credit note without a date is named until somebody enters it', using(false, async (shop, bill) => {
      const [dated, undated] = [await bill('A-1', '2026-03-02'), await bill('A-2', '2026-03-02')];
      await shop.set('bills', undated, { issued_on: null });
      const payment = await shop.put('bill_payments', { document_id: dated, amount: '50.00', method: 'cash', paid_on: null });
      const note = await shop.put('bill_credits', { document_id: dated, number: 'C-1', issued_on: null, amount: '11.90' });
      for (const at of ['2026-03-04T10:00:00Z', '2026-03-04T11:10:00Z']) await shop.at(at);
      const proof = async () => (await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' })).find((one) => one.of === 'invoices')!;
      const undatedRows = async () => (await shop.sources.undated!(shop.channel)).flatMap((one) => one.rows);
      expect((await undatedRows()).map((one) => [one.label, one.why, one.figures])).toEqual([['A-2', 'incomplete', { invoice: 11_900 }], ['A-1', 'incomplete', { payment: 5000 }], ['A-1', 'incomplete', { credit: 1190 }]]);
      await shop.set('bills', undated, { issued_on: '2026-03-03' });
      await shop.set('bill_payments', payment, { paid_on: '2026-03-03' });
      await shop.set('bill_credits', note, { issued_on: '2026-03-03' });
      for (const at of ['2026-03-05T10:00:00Z', '2026-03-05T11:10:00Z', '2026-03-05T12:20:00Z']) await shop.at(at);
      expect(await proof()).toMatchObject({ equal: true, differ: [], waiting: [] });
      expect(await undatedRows()).toEqual([]);
    }));

    const make = (shop: Shop) => shop.s.send('owner', 'POST', `/api/v1/books/company/${shop.channel.id}/files`, { month: '2026-03' });

    it('a file made after another making was killed says what is missing from it', using(true, async (shop, bill) => {
      await bill('A-1', '2026-03-03');
      await bill('A-2', '2026-03-05');
      await shop.at('2026-04-01T10:00:00Z');
      await shop.at('2026-04-01T10:20:00Z');
      const waits = (await shop.sends()).filter((one) => one.state === 'approved');
      expect(waits.length).toBe(2);
      // The server stopped in the middle of the first making: this one was claimed for the file.
      expect(await outsideSendsRepo(shop.s.meta).claimForFile(waits[0]!.id, 'a sender that is gone', Date.now(), Date.now() + 30 * 60_000)).not.toBeNull();
      vi.setSystemTime(Date.parse('2026-04-01T10:26:00Z'));
      const made = await make(shop);
      expect(made.statusCode, made.body).toBe(200);
      expect((made.json() as { left: number }).left, made.body).toBe(1);
    }));

    it('a file that cannot be made anew leaves the one that is there', using(true, async (shop, bill) => {
      await bill('A-1', '2026-03-03');
      await shop.at('2026-04-01T10:00:00Z');
      await shop.at('2026-04-01T10:20:00Z');
      expect((await make(shop)).statusCode).toBe(200);
      const all = async () => (await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/files`)).json() as unknown;
      const [before, sent] = [await all(), await shop.sends()];
      const broken = vi.spyOn(demoAccountingFile, 'build').mockImplementationOnce(() => {
        throw new Error('broken');
      });
      const res = await make(shop);
      expect([broken.mock.calls.length, res.statusCode, (res.json() as { error: { details: { reason: string } } }).error.details.reason]).toEqual([1, 409, 'no-file-made']);
      broken.mockRestore();
      expect(await all()).toEqual(before);
      expect((await shop.sends()).map((one) => [one.state, one.remoteId])).toEqual(sent.map((one) => [one.state, one.remoteId]));
      expect((await make(shop)).statusCode).toBe(200);
    }));

    it('a file is told of a customer only what its format names and the owner agreed to', using(true, async (shop, bill) => {
      const about = demoAccountingFile.about.bind(demoAccountingFile);
      const wants = vi.spyOn(demoAccountingFile, 'about').mockImplementation((settings) => ({ ...about(settings), customer: ['name', 'taxNumber'] }));
      const handed: (AccountingFileCustomer | null)[] = [];
      const inner = demoAccountingFile.build.bind(demoAccountingFile);
      const build = vi.spyOn(demoAccountingFile, 'build').mockImplementation((input) => {
        handed.push(...input.documents.map((one) => one.customer));
        return inner(input);
      });
      try {
        const open = (more: Record<string, unknown>) => shop.s.send('owner', 'POST', '/api/v1/books/company', { addOn: 'demo-file', company: 'Practice books', startDay: '2026-03-02', ...more });
        const refused = (await open({})).json() as { error: { message: string; details: unknown } };
        expect([refused.error.details, refused.error.message]).toEqual([{ reason: 'customer-fields', customer: ['name', 'taxNumber'] }, expect.stringContaining('name and tax number')]);
        const state = (await shop.s.send('owner', 'GET', '/api/v1/books')).json() as { files: { customer: string[] }[]; company: { customer: string[] } };
        expect([state.files[0]!.customer, state.company.customer]).toEqual([['name', 'taxNumber'], []]);

        await bill('A-1', '2026-03-03');
        await shop.at('2026-04-01T10:00:00Z');
        await shop.at('2026-04-01T10:20:00Z');
        await make(shop);
        // The format wants it now, and nobody agreed to it when these books were opened.
        expect(handed.splice(0)).toEqual([null]);
        // Somebody sees the list and says yes to it: the same books go on, and the file has these two.
        expect((await open({ customer: ['taxNumber', 'name'] })).json()).toMatchObject({ id: shop.channel.id });
        await make(shop);
        expect(handed.splice(0)).toEqual([{ name: 'Nordlicht GmbH', taxNumber: 'DE1' }]);
        // One field more later on: it goes nowhere until they are asked again.
        wants.mockImplementation((settings) => ({ ...about(settings), customer: ['name', 'taxNumber', 'address'] }));
        await make(shop);
        expect(handed).toEqual([{ name: 'Nordlicht GmbH', taxNumber: 'DE1' }]);
      } finally {
        wants.mockRestore();
        build.mockRestore();
      }
    }));
  });

  describe.skipIf(!available)(`a month's last day in its file, on ${dialect}`, () => {
    it('is in the file, or the month is not over yet', async () => {
      const shop = await openShop(dialect, '2026-03-30', undefined, { byFile: true });
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear(`days:${shop.place}`, 'self');
        for (const at of ['2026-03-30T12:00:00.000Z', '2026-03-31T20:00:00.000Z']) {
          const key = await shop.put('tickets', { number: at.slice(8, 10), status: 'paid', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', books_rate: '19', closed_at: at });
          await shop.put('till_payments', { order_id: key, method: 'cash', amount: '11.90', took: '11.90', paid_at: at });
        }
        await shop.at('2026-03-31T10:00:00Z');
        await shop.at('2026-04-01T00:30:00Z');
        const res = await shop.s.send('owner', 'POST', `/api/v1/books/company/${shop.channel.id}/files`, { month: '2026-03' });
        // At half past midnight nobody has looked at the 31st yet.
        const { error } = res.json() as { error: { message: string; details: unknown } };
        expect([res.statusCode, error.details, error.message]).toEqual([409, { reason: 'month-not-over', month: '2026-03', apps: [expect.any(String)] }, expect.stringContaining('The end of March 2026 has not been collected yet')]);
        await shop.at('2026-04-01T03:30:00Z');
        const then = await shop.s.send('owner', 'POST', `/api/v1/books/company/${shop.channel.id}/files`, { month: '2026-03' });
        const { files, left } = then.json() as { files: string[]; left: number };
        const text = (await shop.s.send('owner', 'GET', `/api/v1/books/files/${files[0]!}`)).body;
        expect([text.includes('2026-03-31'), left], `${then.body}\n${text}`).toEqual([true, 0]);
      } finally {
        await shop.close();
      }
    });
  });
}
