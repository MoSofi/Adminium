// SPDX-License-Identifier: MIT
/** Invoices and the month's file at their edges: what is changed after it went, and what a file does not hold. */
import { demoAccountingFile, type AccountingFileCustomer, type AccountingFileInput } from '@adminium/add-on-contracts';
import { outsideSendsRepo, settingsRepo } from '@adminium/meta';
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

    it('an invoice taken out of tax as a whole goes without any, whatever rate its lines still say', using(false, async (shop) => {
      const client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE1' });
      const bill = async (number: string, doc: Record<string, unknown>, line: Record<string, unknown>) => {
        const key = await shop.put('bills', { number, status: 'draft', issued_on: '2026-03-02', due_on: '2026-03-02', currency: 'EUR', client_id: client, net: '100.00', tax: '0.00', total: '100.00', ...doc });
        await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '19.00', tax_rate: '19', ...line });
        await shop.set('bills', key, { status: 'sent' });
      };
      await bill('A-1', { tax_note: 'reverse-charge' }, {});
      await bill('A-2', {}, { tax: '0.00', exempt_reason: 'Reverse charge, § 13b' });
      for (const at of ['2026-03-03T10:00:00Z', '2026-03-03T11:00:00Z']) await shop.at(at);
      const sent = await shop.sends();
      expect(sent.map((one) => [one.number, one.total, one.tax, one.state])).toEqual([['A-1', 10_000, 0, 'sent'], ['A-2', 10_000, 0, 'sent']]);
      const lines = [];
      for (const one of sent) {
        const answer = await shop.sources.document(shop.channel, { kind: one.kind, source: one.source, asDay: null, id: one.id }, new Map());
        lines.push(answer.ok ? answer.document.lines.map((line) => line.line) : answer);
      }
      expect(lines).toEqual([['biller:reverse-charge'], ['biller:reverse-charge']]);
    }));

    it('an invoice whose tax is worked out by rate has the tax of each rate that stands on it', async () => {
      const shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON(true)] });
      try {
        const client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE1' });
        await shop.gear('invoices', 'self');
        // Three of 33.33 at 19 % come to 19.00 and three of 3.50 at 7 % to 0.74: added up by line, 18.99 and 0.75.
        const key = await shop.put('bills', { number: 'A-1', status: 'draft', issued_on: '2026-03-02', due_on: '2026-03-02', currency: 'EUR', client_id: client, tax_by: 'rate', net: '110.49', tax: '19.74', total: '130.23' });
        for (const [net, tax, tax_rate] of [['33.33', '6.33', '19'], ['3.50', '0.25', '7']]) for (let n = 0; n < 3; n += 1) await shop.put('bill_lines', { document_id: key, net, tax, tax_rate });
        await shop.set('bills', key, { status: 'sent' });
        for (const at of ['2026-03-03T10:00:00Z', '2026-03-03T11:00:00Z']) await shop.at(at);
        const [sent] = await shop.sends();
        expect(sent).toMatchObject({ state: 'sent', tax: 1974 });
        const answer = await shop.sources.document(shop.channel, { kind: 'invoice', source: sent!.source, asDay: null, id: sent!.id }, new Map());
        expect(answer.ok && answer.document.lines.map((one) => [one.line, one.net, one.tax])).toEqual([['biller:sales.1900', 9999, 1900], ['biller:sales.700', 1050, 74]]);
      } finally {
        await shop.close();
      }
    });

    it('a credit note that says its rate is taken from what was sold at that rate', async () => {
      const shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON(true)] });
      try {
        const client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE1' });
        for (const gear of ['invoices', 'corrections']) await shop.gear(gear, 'self');
        const key = await shop.put('bills', { number: 'A-1', status: 'draft', issued_on: '2026-03-02', due_on: '2026-03-02', currency: 'EUR', client_id: client, net: '200.00', tax: '26.00', total: '226.00' });
        await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '19.00', tax_rate: '19' });
        await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '7.00', tax_rate: '7' });
        await shop.set('bills', key, { status: 'sent' });
        // Ten and its 7 %; then one that says no rate, a tenth of the 215.30 left.
        await shop.put('bill_credits', { document_id: key, number: 'C-1', issued_on: '2026-03-03', amount: '10.70', tax_rate: '7' });
        await shop.put('bill_credits', { document_id: key, number: 'C-2', issued_on: '2026-03-04', amount: '21.53' });
        for (const at of ['2026-03-05T10:00:00Z', '2026-03-05T11:00:00Z', '2026-03-05T12:00:00Z']) await shop.at(at);
        const credits = (await shop.sends()).filter((one) => one.kind === 'credit').map((one) => [one.number, one.total, one.tax, one.state]);
        expect(credits).toEqual([['C-1', 1070, 70, 'sent'], ['C-2', 2153, 190 + 63, 'sent']]);
      } finally {
        await shop.close();
      }
    });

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

    it('a customer removed while something of theirs waits: a person decides, what went stays, and the removal is never held up', async () => {
      // The app says where its customers are, and one of them must have a name.
      const manifest = BILLER() as { requiredSchema: { tables: { ref: string; columns: Record<string, unknown>[] }[] }; people?: unknown };
      const clients = manifest.requiredSchema.tables.find((one) => one.ref === 'clients')!;
      clients.columns = clients.columns.map((one) => (one['ref'] === 'company' ? { ref: 'company', type: 'text', maxLength: 120 } : one));
      clients.columns.push({ ref: 'email', type: 'text', maxLength: 120, nullable: true });
      manifest.people = [{ table: 'clients', kind: 'people', email: 'email', name: 'company', copies: [] }];
      const shop = await openShop(dialect, '2026-03-02', manifest, { key: 'biller', addOns: [INVOICES_ADD_ON()] });
      try {
        await shop.gear('invoices', 'self');
        await shop.gear('corrections', 'self');
        const person = (name: string) => shop.put('clients', { company: name, email: `${name.split(' ')[0]!.toLowerCase()}@example.com`, address: 'Hafenstr. 1', tax_number: 'DE1' });
        const bill = async (number: string, client_id: number, day = '2026-03-03') => {
          const key = await shop.put('bills', { number, status: 'draft', issued_on: day, due_on: day, currency: 'EUR', client_id, net: '100.00', tax: '19.00', total: '119.00' });
          await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '19.00', tax_rate: '19' });
          await shop.set('bills', key, { status: 'sent' });
          return key;
        };
        const erase = async (name: string) => {
          const address = `${name}@example.com`;
          const done = await shop.s.send('owner', 'POST', '/api/v1/privacy/erase', { address, confirm: address });
          expect(done.statusCode, done.body).toBe(200);
        };
        const of = async (kind: string, number: string) => (await shop.sends()).find((one) => one.kind === kind && one.number === number)!;
        const stands = async (kind: string, number: string) => {
          const { state, code, part, ref } = await of(kind, number);
          return [state, code, part, ref];
        };
        const now = async (id: string) => (await shop.s.send('owner', 'GET', `/api/v1/books/entries/${id}`)).json() as { collective?: true; now: { ok: boolean; ref: string; say: string; seen: string; document: { party: string } } };
        const collective = async (id: string) => (await shop.s.send('owner', 'POST', `/api/v1/books/entries/${id}/collective-contact`)).statusCode;
        const there = (number: string) => shop.s.books.demo!.documents('acme').find((one) => one.number === number);

        const [ada, ben, cleo] = [await person('Ada Lund'), await person('Ben Okafor'), await person('Cleo Marsh')];
        const first = await bill('N-1', ada);
        await shop.at('2026-03-03T10:00:00Z');
        await shop.at('2026-03-03T10:20:00Z');
        expect(there('N-1')).toMatchObject({ party: 'Ada Lund' });
        const sent = await of('invoice', 'N-1');

        // Of Ada a credit note, a payment and an invoice wait; of Ben an invoice that a person has to say yes to.
        await shop.gear('invoices', 'first');
        await bill('N-2', ada);
        await bill('N-3', ben);
        await bill('N-4', cleo);
        await shop.put('bill_credits', { document_id: first, number: 'C-1', issued_on: '2026-03-03', amount: '19.00' });
        await shop.put('bill_payments', { document_id: first, amount: '100.00', method: 'cash', paid_on: '2026-03-03' });
        await shop.at('2026-03-03T11:00:00Z');
        const yes = await of('invoice', 'N-3');
        expect(yes.state).toBe('prepared');
        expect((await shop.s.send('owner', 'POST', `/api/v1/books/entries/${yes.id}/send`, { seen: (await now(yes.id)).now.seen })).statusCode).toBe(200);
        // One that can still be named takes no such word.
        expect(await now((await of('invoice', 'N-4')).id)).not.toHaveProperty('collective');
        expect(await collective((await of('invoice', 'N-4')).id)).toBe(409);
        await erase('ada');
        await erase('ben');
        expect((await shop.s.rows(`SELECT company, email FROM ${shop.s.t('clients')} WHERE id = ${String(ada)}`))[0]).toEqual({ company: 'Erased person', email: null });

        await shop.gear('invoices', 'self');
        await shop.at('2026-03-03T12:20:00Z');
        await shop.at('2026-03-03T12:40:00Z');
        const waits = (ref: string) => ['needs-you', 'does-not-add-up', 'check', ref];
        expect(await stands('invoice', 'N-2')).toEqual(waits('customer-removed'));
        expect(await stands('invoice', 'N-3')).toEqual(waits('customer-removed'));
        expect(await stands('credit', 'C-1')).toEqual(waits('credit-customer-removed'));
        expect((await shop.sends()).filter((one) => one.kind === 'payment').map((one) => [one.total, one.state])).toEqual([[10_000, 'sent']]);
        expect((await of('invoice', 'N-4')).state).toBe('sent');
        // Nobody is told a name that is none, and what went stays as it went.
        expect(shop.s.books.demo!.documents('acme').some((one) => one.party === 'Erased person')).toBe(false);
        expect(await of('invoice', 'N-1')).toMatchObject({ state: 'sent', remoteId: sent.remoteId, driftAt: null });
        expect(there('N-1')).toMatchObject({ party: 'Ada Lund', state: 'live' });
        const asked = await now((await of('invoice', 'N-2')).id);
        expect(asked.collective).toBe(true);
        expect(asked.now).toMatchObject({ ok: false, ref: 'customer-removed', say: expect.stringMatching(/^N-2: the customer was removed/) });

        // In another language of the install the name an earlier removal left still counts.
        await settingsRepo(shop.s.meta).set('locale.default', 'de_DE');
        // The two ways out: to the contact all such share, or by hand.
        expect(await collective((await of('invoice', 'N-2')).id)).toBe(200);
        expect(await collective((await of('credit', 'C-1')).id)).toBe(200);
        expect((await shop.s.send('owner', 'POST', `/api/v1/books/entries/${(await of('invoice', 'N-3')).id}/leave-out`, { reason: 'Entered by hand' })).statusCode).toBe(200);
        await shop.at('2026-03-03T13:00:00Z');
        await shop.at('2026-03-03T13:20:00Z');
        expect([(await of('invoice', 'N-2')).state, (await of('credit', 'C-1')).state, (await of('invoice', 'N-3')).state]).toEqual(['sent', 'sent', 'left-out']);
        expect(there('N-2')!.party).toBe('Diverse Kunden');
        expect(there('N-3')).toBeUndefined();
        for (const [kind, number] of [['invoice', 'N-2'], ['invoice', 'N-3']] as const) expect(await now((await of(kind, number)).id)).not.toHaveProperty('collective');
        // Said once it is done, and a word for one says nothing for the next.
        expect(await collective((await of('invoice', 'N-2')).id)).toBe(409);
        await bill('N-5', ada);
        // One that names nobody at all has the same two ways, and what takes back an invoice that went waits as its credit notes do.
        const nobody = await shop.put('bills', { number: 'N-6', status: 'draft', issued_on: '2026-03-03', due_on: '2026-03-03', currency: 'EUR', net: '100.00', tax: '19.00', total: '119.00' });
        await shop.put('bill_lines', { document_id: nobody, net: '100.00', tax: '19.00', tax_rate: '19' });
        await shop.set('bills', nobody, { status: 'sent' });
        await shop.set('bills', first, { status: 'void' });
        await shop.at('2026-03-03T14:30:00Z');
        await shop.at('2026-03-03T14:50:00Z');
        expect(await stands('invoice', 'N-5')).toEqual(waits('customer-removed'));
        expect(await stands('invoice', 'N-6')).toEqual(waits('party'));
        const back = async () => (await shop.sends()).find((one) => one.source.includes('~void~'))!;
        expect(await back()).toMatchObject({ state: 'needs-you', ref: 'credit-customer-removed', total: 10_000 });
        expect(await collective((await of('invoice', 'N-6')).id)).toBe(200);
        expect(await collective((await back()).id)).toBe(200);
        await shop.at('2026-03-03T15:10:00Z');
        await shop.at('2026-03-03T15:30:00Z');
        expect([(await of('invoice', 'N-6')).state, (await back()).state]).toEqual(['sent', 'sent']);
      } finally {
        await shop.close();
      }
    });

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
