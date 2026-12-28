// SPDX-License-Identifier: MIT
/**
 * Books that are read in by hand: a month goes into files, one for each group
 * of documents, that stay as they were made. Until somebody says that the
 * adviser has one it is made again; after that, what is new goes into the next.
 */
import { ACCOUNTING_FILE_CONTRACT, ACCOUNTING_FILE_VERSION, ACCOUNTING_FILE_WRITER, demoAccountingFile } from '@adminium/add-on-contracts';
import { addOnSettingsRepo, manifestsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { AddOnRuntimeState } from '../src/add-ons/runtime.js';
import { createBooksFiles } from '../src/books/file.js';
import { NO_SECRETS } from '../src/privacy/sources.js';
import { BILLER, INVOICES_ADD_ON, openShop, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

// The word needs the version that brings it, which this tree may not be yet.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

interface FileOut {
  id: string;
  name: string;
  kinds: string[];
  part: number;
  lines: number;
  handedAt: number | null;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a month of the books as files, on ${dialect}`, () => {
    let shop: Shop;
    let client: number;
    const call = (method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown) => shop.s.send('owner', method, `/api/v1/books${path}`, body);
    const files = async () => ((await call('GET', `/company/${shop.channel.id}/files`)).json() as { files: FileOut[] }).files;
    const make = async (more: Record<string, unknown> = {}) => call('POST', `/company/${shop.channel.id}/files`, { month: '2026-03', ...more });
    const text = async (id: string) => (await call('GET', `/files/${id}`)).body.split('\r\n').slice(2, -1);
    const states = async () => Object.fromEntries((await shop.sends()).map((one) => [one.number, one.state]));
    const bill = async (number: string, issued_on: string, net: string, tax: string, more: Record<string, unknown> = {}): Promise<number> => {
      const total = (Number(net) + Number(tax)).toFixed(2);
      const key = await shop.put('bills', { number, status: 'draft', issued_on, due_on: issued_on, currency: 'EUR', client_id: client, net, tax, total, ...more });
      await shop.put('bill_lines', { document_id: key, net, tax, tax_rate: '19' });
      await shop.set('bills', key, { status: 'sent' });
      return key;
    };

    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()], byFile: true });
      client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE123456789' });
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });

    it('needs no sign-in, says whose books they are, and matches to an account that is typed', async () => {
      const state = (await call('GET', '')).json() as { files: { key: string; company: { id: string } }[]; company: { byFile: boolean; accountId: string | null; hold: string | null } };
      expect(state.files.map((one) => [one.key, one.company.id])).toEqual([['demo-file', 'Practice books']]);
      expect(state.company).toMatchObject({ byFile: true, accountId: null, hold: null });
      const lines = (accounts: [string, string, string | null][]) => call('PUT', `/company/${shop.channel.id}/lines`, { lines: accounts.map(([line, account, taxCode]) => ({ line, account, taxCode })) });
      await bill('R-0', '2026-02-20', '1.00', '0.19');
      expect((await lines([['biller:sales.1900', '8401', '3']])).statusCode).toBe(200);
      expect((await lines([['biller:sales.1900', '84 01;x', '3']])).statusCode).toBe(422);
      // An older invoice cannot be looked for in a file: those are the owner's own.
      expect((await shop.sources.questions(shop.channel)).map((one) => [one.question, one.options, one.start])).toEqual([['old-invoices', ['mine'], 'mine']]);
      await shop.gear('invoices', 'self');
    });

    it('writes nothing by itself, and one month once it is over: invoices first, then what was paid', async () => {
      const first = await bill('A-1', '2026-03-03', '100.00', '19.00');
      await shop.put('bill_payments', { document_id: first, amount: '119.00', method: 'cash', paid_on: '2026-03-04' });
      await bill('A-2', '2026-03-05', '50.00', '9.50');
      await shop.at('2026-03-06T10:00:00Z');
      await shop.at('2026-03-06T10:20:00Z');
      expect(Object.values(await states())).not.toContain('sent');
      expect((await make()).json()).toMatchObject({ error: { details: { reason: 'month-not-over' } } });

      for (let day = 7; day <= 31; day += 1) await shop.at(`2026-03-${String(day).padStart(2, '0')}T10:00:00Z`);
      await shop.at('2026-04-01T10:00:00Z');
      const made = await make();
      expect(made.statusCode, made.body).toBe(200);
      expect((made.json() as { left: number }).left).toBe(0);
      const [pays, bills] = await files();
      expect([bills!.kinds, bills!.lines, bills!.part, pays!.kinds, pays!.lines]).toEqual([['invoice', 'credit'], 2, 1, ['payment', 'refund'], 1]);
      expect(await text(bills!.id)).toEqual(['2026-03-03;invoice;A-1;;8401;3;100.00;19.00;119.00', '2026-03-05;invoice;A-2;;8401;3;50.00;9.50;59.50']);
      // A file knows no ids: a payment names the number of its invoice.
      expect((await text(pays!.id))[0]).toMatch(/^2026-03-04;payment;[A-Z0-9-]+;A-1;acc-cash;;;;119\.00$/);
      // The proof: which file, and on which line it begins.
      const [sent] = (await shop.sends()).filter((one) => one.number === 'A-2');
      expect([sent!.state, sent!.how, sent!.remoteId]).toEqual(['sent', 'file', `${bills!.id}:4`]);
    });

    it('gives the same bytes however often, and makes it again until the adviser has it', async () => {
      const [, before] = await files();
      expect((await call('GET', `/files/${before!.id}`)).body).toBe((await call('GET', `/files/${before!.id}`)).body);
      const [second] = await shop.s.rows(`select id from ${shop.s.t('bills').split('.').at(-1)!} where number = 'A-2'`);
      await shop.set('bills', Number(second!['id']), { net: '60.00', tax: '11.40', total: '71.40' });
      const [line] = await shop.s.rows(`select id from ${shop.s.t('bill_lines').split('.').at(-1)!} where document_id = ${String(second!['id'])}`);
      await shop.set('bill_lines', Number(line!['id']), { net: '60.00', tax: '11.40' });
      const made = await make();
      expect(made.json(), made.body).toMatchObject({ left: 0 });
      const all = await files();
      expect(all.length).toBe(2);
      expect(all.map((one) => one.part)).toEqual([1, 1]);
      expect((await call('GET', `/files/${before!.id}`)).statusCode).toBe(404);
      expect((await text(all[1]!.id))[1]).toBe('2026-03-05;invoice;A-2;;8401;3;60.00;11.40;71.40');
    });

    it('leaves one alone that was given away, and puts what came later into the next', async () => {
      for (const one of await files()) expect((await call('POST', `/files/${one.id}/handed`)).statusCode).toBe(200);
      const before = await files();
      expect((await call('POST', `/files/${before[0]!.id}/handed`)).json()).toMatchObject({ error: { details: { reason: 'handed-already' } } });
      expect((await make()).json()).toMatchObject({ error: { details: { reason: 'nothing-to-write' } } });
      await bill('A-3', '2026-03-31', '10.00', '1.90');
      await bill('A-4', '2026-03-31', '10.00', '1.90', { currency: 'USD' });
      await shop.at('2026-04-01T12:00:00Z');
      expect((await make()).json()).toMatchObject({ left: 1 });
      const [next, ...rest] = await files();
      expect(rest).toEqual(before);
      expect([next!.part, next!.kinds, next!.name]).toEqual([2, ['invoice', 'credit'], 'practice_2026-03_invoice_2.csv']);
      expect(await text(next!.id)).toEqual(['2026-03-31;invoice;A-3;;8401;3;10.00;1.90;11.90']);
      // What a file cannot take is named, and waits for a person.
      expect((await shop.sends()).filter((one) => one.number === 'A-4').map((one) => [one.state, one.code, one.part, one.ref])).toEqual([['needs-you', 'not-in-file', 'currency', 'USD']]);
      expect((await make()).json()).toMatchObject({ error: { details: { reason: 'open-problems', count: 1 } } });
      expect((await make({ anyway: true })).statusCode).toBe(200);
    });

    it('says when an entry that was given away is not right any more', async () => {
      const [first] = (await shop.sends()).filter((one) => one.number === 'A-1');
      await shop.set('bills', Number(first!.source.split('~')[1]), { status: 'void' });
      await shop.at('2026-04-02T12:00:00Z');
      await shop.s.books.sends.runLook(shop.channel.id);
      expect((await shop.sends()).filter((one) => one.drift !== null).map((one) => [one.number, one.drift])).toEqual([['A-1', 'app']]);
    });

    it('finds the books by name when the add-on is there once for each database', async () => {
      const { meta } = shop.s;
      const repo = manifestsRepo(meta, NO_SECRETS);
      const install = async (at: string, company: string) => {
        const { row } = await repo.install({ manifestKey: 'month-file', version: '1.0.0', kind: 'add-on', source: 'file', document: { name: 'Month file' }, scopeKey: at, instanceSlug: at });
        await addOnSettingsRepo(meta).patch({ manifestId: row.id, addOnKey: 'month-file' }, { company }, [{ key: 'company' }]);
        return row.id;
      };
      const [north, south] = [await install('north', 'North GmbH'), await install('south', 'South GmbH')];
      const entry = { addOnKey: 'month-file', module: { [ACCOUNTING_FILE_WRITER]: demoAccountingFile } };
      const state = { providers: new Map([[`${ACCOUNTING_FILE_CONTRACT}@${ACCOUNTING_FILE_VERSION}`, [entry]]]) } as unknown as AddOnRuntimeState;
      const writers = createBooksFiles({ meta, runtime: () => state, practice: false });
      const idOf = async (company: string) => {
        const found = await writers.writerFor('month-file', company);
        return found === null || found === 'switched-off' ? found : found.manifestId;
      };

      expect((await writers.all()).map((one) => one.about.company?.name).sort()).toEqual(['North GmbH', 'South GmbH']);
      expect([await idOf('North GmbH'), await idOf('South GmbH')]).toEqual([north, south]);

      // Switched off, it writes nothing, and the other one never writes in its place.
      await repo.setStatus(south, 'disabled');
      const line = { ...shop.channel, remoteKey: 'file.month-file:South GmbH', manifestId: south } as unknown as Parameters<typeof writers.write>[0];
      expect(await writers.of(line)).toBe('switched-off');
      expect(await writers.write(line, { from: '2026-03-01', to: '2026-03-31', madeAt: 0, part: 1, sends: [] } as unknown as Parameters<typeof writers.write>[1])).toBeNull();
      expect(await idOf('North GmbH')).toBe(north);
      await repo.setStatus(north, 'disabled');
      expect(await idOf('North GmbH')).toBe('switched-off');
    });
  });

  describe.skipIf(!available)(`the end of a month where the business is, on ${dialect}`, () => {
    it.each([
      ['America/New_York', '2026-04-01T03:30:00Z', '2026-04-01T12:00:00Z'],
      ['Pacific/Auckland', '2026-03-31T10:30:00Z', '2026-03-31T18:00:00Z'],
    ])('%s', async (zone, before, after) => {
      const shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()], byFile: true });
      try {
        await shop.s.meta.db.updateTable('adminium_connections').set({ timezone: zone }).where('id', '=', shop.s.connectionId).execute();
        await shop.gear('invoices', 'self');
        const make = async () => (await shop.s.send('owner', 'POST', `/api/v1/books/company/${shop.channel.id}/files`, { month: '2026-03' })).json() as { error?: { details: { reason: string } } };
        await shop.at(before);
        expect((await make()).error?.details.reason).toBe('month-not-over');
        await shop.at(after);
        // Over, and nothing was sold in it.
        expect((await make()).error?.details.reason).toBe('nothing-to-write');
      } finally {
        await shop.close();
      }
    }, 240_000);
  });
}
