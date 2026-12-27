// SPDX-License-Identifier: MIT
/**
 * What waited for a person is looked at again as soon as they have seen to it:
 * an account, a question, or the settings of the add-on that writes the files.
 * And who said that the adviser looked at the accounts.
 */
import { ACCOUNTING_FILE_CONTRACT, ACCOUNTING_FILE_WRITER, demoAccountingFile, type AccountingFileWriter } from '@adminium/add-on-contracts';
import { booksRepo, outsideSendsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addOnManifest } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { BILLER, INVOICES_ADD_ON, openShop, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

const pairsOf = (some: readonly { account: string }[]) => some.map((one) => one.account);
/** A format as strict as a real one: accounts have so many digits, and none is written before the adviser has looked at it. */
const monthFile: AccountingFileWriter = {
  ...demoAccountingFile,
  key: 'month-file',
  agreed: ({ settings, matches }) => ({ setting: 'agreed_accounts', holds: pairsOf(matches.filter((one) => one.line.startsWith('biller:'))).every((one) => String(settings['agreed_accounts'] ?? '').split(' ').includes(one)) }),
  build(input) {
    const looked = String(input.settings['agreed_accounts'] ?? '').split(' ');
    if (!input.documents.flatMap((one) => pairsOf(one.lines)).every((one) => looked.includes(one))) throw new Error('nobody has looked at these');
    const wrong = input.documents.flatMap((one) => one.lines.filter((line) => line.account.length !== input.settings['digits']).slice(0, 1).map((line) => ({ document: one.key, code: 'account-length', ref: line.line ?? 'no name' })));
    const made = demoAccountingFile.build({ ...input, documents: input.documents.filter((one) => !wrong.some((no) => no.document === one.key)) });
    return { ...made, problems: [...made.problems, ...wrong], notes: [{ code: 'cents', ref: '0.01' }] };
  },
};
vi.mock('../src/add-ons/runtime.js', async (original) => {
  const real = await original<typeof import('../src/add-ons/runtime.js')>();
  const entry = () => ({ addOnKey: 'month-file', module: { [ACCOUNTING_FILE_WRITER]: monthFile } }) as never;
  return {
    ...real,
    providersFor: (...of: Parameters<typeof real.providersFor>) => (of[1] === ACCOUNTING_FILE_CONTRACT ? [...real.providersFor(...of), entry()] : real.providersFor(...of)),
    providerByKey: (...of: Parameters<typeof real.providerByKey>) => (of[1] === ACCOUNTING_FILE_CONTRACT && of[3] === 'month-file' ? entry() : real.providerByKey(...of)),
  };
});

const word = (key: string) => ({ key: `addon.month-file.${key}`, fallback: key });
const MONTH_FILE = () => addOnManifest('month-file', { settings: [{ key: 'company', type: 'string', label: word('company') }, { key: 'digits', type: 'number', label: word('digits') }, { key: 'agreed_accounts', type: 'string', label: word('agreed') }] });
const SOLD = 'biller:sales.1900';
const LOWER = 'biller:sales.700';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`what a person has seen to, on ${dialect}`, () => {
    let shop: Shop;
    let client: number;
    const call = (who: string, method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown) => shop.s.send(who, method, `/api/v1/books${path}`, body);
    const line = async (name: string, account: string | null, on = shop) => {
      const res = await on.s.send('owner', 'PUT', `/api/v1/books/company/${on.channel.id}/lines`, { lines: [{ line: name, account, taxCode: account === null ? null : name === LOWER ? '2' : '3' }] });
      expect(res.statusCode, res.body).toBe(200);
    };
    const settings = (values: Record<string, unknown>, who = 'owner') => shop.s.send(who, 'PUT', '/api/v1/add-ons/month-file/settings', { values });
    const company = async (who = 'owner') => ((await call(who, 'GET', '')).json() as { company: { counts: Record<string, number>; lookingAgain: number; agreed: { holds: boolean; by: string | null; at: number | null } | null } }).company;
    const bill = async (on: Shop, number: string, of: number, rate = '19', day = '2026-03-03'): Promise<void> => {
      const tax = rate === '19' ? '19.00' : '7.00';
      const key = await on.put('bills', { number, status: 'draft', issued_on: day, due_on: day, currency: 'EUR', client_id: of, net: '100.00', tax, total: rate === '19' ? '119.00' : '107.00' });
      await on.put('bill_lines', { document_id: key, net: '100.00', tax, tax_rate: rate });
      await on.set('bills', key, { status: 'sent' });
    };
    const states = async (on = shop) => Object.fromEntries((await on.sends()).map((one) => [one.number, one.code === null ? one.state : `${one.state}:${one.code}`]));
    /** The clock goes on by a few seconds, and nobody waits for the ten minutes' tick. */
    const soon = () => vi.setSystemTime(Date.now() + 5_000);
    const person = async (name: string, grants: readonly string[]): Promise<void> => {
      const { passwordHash } = await shop.s.meta.db.selectFrom('adminium_users').select('passwordHash').where('id', '=', shop.s.ids['owner']!).executeTakeFirstOrThrow();
      const user = await usersRepo(shop.s.meta).create({ email: `${name}@seller.test`, name, passwordHash: passwordHash! });
      const role = await rolesRepo(shop.s.meta).create({ slug: `r-${name}`, name } as never);
      expect((await shop.s.send('owner', 'PUT', `/api/v1/roles/${role.id}/permissions`, { grants })).statusCode).toBeLessThan(300);
      await rolesRepo(shop.s.meta).assignToUser(user.id, role.id);
      const res = await shop.s.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: `${name}@seller.test`, password: ADMIN_PASSWORD } });
      shop.s.cookie[name] = sessionCookie(res.headers['set-cookie']);
    };

    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON(), MONTH_FILE()], byFile: { addOn: 'month-file', company: 'North GmbH', settings: { company: 'North GmbH', digits: 4 } } });
      client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE123456789' });
      for (const one of [SOLD, LOWER, 'biller:reverse-charge']) await booksRepo(shop.s.meta).dropMatch(shop.channel.id, one);
      await shop.gear('invoices', 'self');
      for (let i = 0; i < 53; i += 1) await bill(shop, `A-${String(i)}`, client);
      await bill(shop, 'B-1', client, '7');
      await shop.at('2026-03-06T10:00:00Z');
    }, 400_000);
    afterAll(async () => {
      await shop?.close();
    });

    it('an account that is filled in lets go what waited for it, all of it, at once, and leaves the rest alone', async () => {
      expect((await company()).counts['needs-you']).toBe(54);
      expect((await company()).lookingAgain).toBe(0);
      const before = (await shop.sends()).find((one) => one.number === 'B-1')!;
      soon();
      await line(SOLD, '8400');
      expect((await company()).lookingAgain).toBe(53);
      soon();
      await shop.s.jobs();
      expect(await company()).toMatchObject({ counts: { 'needs-you': 1, 'on-its-way': 53, sent: 0 }, lookingAgain: 0 });
      expect((await shop.sends()).find((one) => one.number === 'B-1')).toEqual(before);
    });

    it('says whether the adviser looked at the accounts, who said so and when, to everybody who may see the books', async () => {
      await person('keeper', ['system:books:read', 'system:books:manage']);
      expect((await company('keeper')).agreed).toEqual({ holds: false, by: null, at: null });
      expect((await settings({ agreed_accounts: '8400' }, 'keeper')).statusCode).toBe(403);
      soon();
      const at = Date.now();
      expect((await settings({ agreed_accounts: '8400' })).statusCode).toBe(200);
      const said = (await company('keeper')).agreed!;
      expect(said).toMatchObject({ holds: true, at });
      expect(said.by).toBeTruthy();
      // Another setting, or the same said again, is no new word of anybody.
      soon();
      await settings({ digits: 5 });
      await settings({ agreed_accounts: '8400' });
      expect((await company('keeper')).agreed).toEqual(said);
      // Another account is one nobody has looked at.
      await line(LOWER, '8300');
      expect((await company('keeper')).agreed).toEqual({ holds: false, by: null, at: null });
      soon();
      await settings({ agreed_accounts: '8400 8300' });
      expect((await company('keeper')).agreed).toMatchObject({ holds: true, at: Date.now() });
      await shop.s.jobs();
      expect((await company()).counts['needs-you']).toBe(0);
    });

    it('an account of a line that is gone keeps nobody from saying that the adviser looked at them', async () => {
      const before = (await company()).agreed;
      expect(before).toMatchObject({ holds: true });
      await booksRepo(shop.s.meta).setMatch(shop.channel.id, { line: 'biller:sales.500', account: '4711', taxCode: null }, 'test', Date.now());
      soon();
      expect((await company()).agreed).toEqual(before);
      // An invoice at that rate, and it is there again: its account is one nobody has looked at.
      const key = await shop.put('bills', { number: 'D-1', status: 'draft', issued_on: '2026-03-04', due_on: '2026-03-04', currency: 'EUR', client_id: client, net: '100.00', tax: '5.00', total: '105.00' });
      await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '5.00', tax_rate: '5' });
      vi.setSystemTime(Date.now() + 61_000);
      expect((await company()).agreed).toEqual({ holds: false, by: null, at: null });
      const res = await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/lines`, { lines: [{ line: 'biller:sales.500', account: null, taxCode: null }] });
      expect(res.statusCode, res.body).toBe(200);
      expect((await company()).agreed).toEqual(before);
    });

    it('a file waits for its turn, and nothing is said to be done before the turn is free', async () => {
      const repo = outsideSendsRepo(shop.s.meta);
      const make = () => call('owner', 'POST', `/company/${shop.channel.id}/files`, { month: '2026-03', anyway: true });
      const { channel } = shop;
      // Whoever looked again is held up as it lets go: that is when its last entry is long done.
      soon();
      await shop.s.meta.db.updateTable('adminium_outside_sends').set({ state: 'needs-you', code: 'no-match', ref: SOLD, updatedAt: 1 }).where('number', '=', 'A-0').execute();
      const seen: number[] = [];
      const real = shop.s.books.sends.repo.releaseLease;
      shop.s.books.sends.repo.releaseLease = async (...of) => {
        seen.push(await repo.countSeenTo(channel.id, [{ code: 'no-match', since: Date.now() }]), (await company()).lookingAgain);
        await real(...of);
      };
      try {
        await shop.s.books.sends.runChannel(channel.id);
      } finally {
        shop.s.books.sends.repo.releaseLease = real;
      }
      expect(seen).toEqual([0, 1]);
      expect((await company()).lookingAgain).toBe(0);

      expect(await repo.takeLease(channel.id, 'another', Date.now(), Date.now() + 60_000)).toBe(true);
      const made = make();
      await new Promise((resolve) => setTimeout(resolve, 700));
      await repo.releaseLease(channel.id, 'another');
      const reason = ((await made).json() as { error?: { details: { reason: string } } }).error?.details.reason;
      expect(reason).not.toBe('busy');
    });

    it('what a file did not take goes on once its settings or its account are right, and not before', async () => {
      for (let day = 7; day <= 31; day += 1) await shop.at(`2026-03-${String(day).padStart(2, '0')}T10:00:00Z`);
      await shop.at('2026-04-01T10:00:00Z');
      const make = () => call('owner', 'POST', `/company/${shop.channel.id}/files`, { month: '2026-03', anyway: true });
      // Five digits are wanted now, and every account has four.
      expect((await make()).json()).toMatchObject({ error: { details: { reason: 'open-problems', count: 54 } } });
      const stuck = (await shop.sends()).filter((one) => one.code === 'not-in-file');
      expect(stuck.length).toBe(54);
      expect(stuck.map((one) => [one.part, one.ref])).toContainEqual(['account-length', LOWER]);
      // Saved, and still wrong: nothing moves, and nobody is told a second time.
      soon();
      await settings({ digits: 6 });
      await shop.s.jobs();
      expect((await shop.sends()).filter((one) => one.code === 'not-in-file').length).toBe(54);
      soon();
      await settings({ digits: 4 });
      await shop.s.jobs();
      expect((await company()).counts).toMatchObject({ 'needs-you': 0, 'on-its-way': 54, sent: 0 });

      soon();
      await line(LOWER, '830');
      await settings({ agreed_accounts: '8400 830' });
      await shop.s.jobs();
      await make();
      expect((await states())['B-1']).toBe('needs-you:not-in-file');
      // Another account, which nobody has looked at yet: no file can be made, but it is not what was refused.
      soon();
      await line(LOWER, '8301');
      await shop.s.jobs();
      expect((await states())['B-1']).toBe('approved');
      const { files } = (await call('keeper', 'GET', `/company/${shop.channel.id}/files`)).json() as { files: { notes: unknown }[] };
      expect(files[0]!.notes).toEqual([{ code: 'cents', ref: '0.01' }]);
    });

    it('an answer looks again at what did not add up', async () => {
      const [one] = await shop.sends();
      const stuck = () => shop.s.meta.db.updateTable('adminium_outside_sends').set({ state: 'needs-you', code: 'does-not-add-up', part: 'check', ref: 'order-total', how: null, remoteId: null, sentAt: null, updatedAt: Date.now() }).where('id', '=', one!.id).execute();
      await stuck();
      soon();
      await line(LOWER, '8302');
      await shop.s.jobs();
      expect((await states())[one!.number]).toBe('needs-you:does-not-add-up');
      soon();
      const store = booksRepo(shop.s.meta);
      await store.setAnswer(shop.channel.id, { question: 'old-invoices', answer: 'mine', about: null }, { id: 'test', name: 'Test' }, Date.now());
      soon();
      await shop.s.books.sends.nudge(shop.channel.id);
      await shop.s.jobs();
      expect((await states())[one!.number]).toBe('approved');
    });

    it('sends nothing that a switch holds back: off, waiting for a yes, or paused', async () => {
      // The clock is one for both shops, and this one begins anew.
      vi.setSystemTime(Date.parse('2026-03-02T06:00:00Z'));
      const other = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()] });
      try {
        const of = await other.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE123456789' });
        const store = booksRepo(other.s.meta);
        const match = async () => {
          soon();
          const res = await other.s.send('owner', 'PUT', `/api/v1/books/company/${other.channel.id}/lines`, { lines: [{ line: SOLD, account: 'acc-sales', taxCode: 'tax-19' }] });
          expect(res.statusCode, res.body).toBe(200);
          soon();
          await other.s.jobs();
        };
        await store.dropMatch(other.channel.id, SOLD);
        await other.gear('invoices', 'first');
        await bill(other, 'C-1', of);
        await other.at('2026-03-03T10:00:00Z');
        await other.at('2026-03-03T10:20:00Z');
        expect(await states(other)).toEqual({ 'C-1': 'needs-you:no-match' });
        const move = async (path: string, body?: unknown) => {
          soon();
          const res = await other.s.send('owner', 'POST', `/api/v1/books/company/${other.channel.id}/${path}`, body);
          expect(res.statusCode, res.body).toBeLessThan(300);
        };
        // Paused: it stays where it is until somebody goes on.
        await move('pause');
        await match();
        expect(await states(other)).toEqual({ 'C-1': 'needs-you:no-match' });
        expect(await other.s.books.sends.lookingAgain((await outsideSendsRepo(other.s.meta).channel(other.channel.id))!)).toBe(0);
        await other.gear('invoices', 'off');
        await move('go-on', { hold: 'paused' });
        await other.s.jobs();
        expect(await states(other)).toEqual({ 'C-1': 'needs-you:no-match' });
        // On again: it is right, and waits for a yes.
        soon();
        await other.gear('invoices', 'first');
        soon();
        await other.s.jobs();
        expect(await states(other)).toEqual({ 'C-1': 'prepared' });
        // An account the service does not know any more: another one goes at once, the same one is not tried for nothing.
        await store.setMatch(other.channel.id, { line: SOLD, account: 'acc-gone', taxCode: 'tax-19', rateBp: 1900 }, 'test', Date.now());
        soon();
        await other.gear('invoices', 'self');
        await other.at('2026-03-03T12:00:00Z');
        await other.at('2026-03-03T12:10:00Z');
        expect(await states(other)).toEqual({ 'C-1': 'needs-you:not-matched' });
        await match();
        expect(await states(other)).toEqual({ 'C-1': 'sent' });
      } finally {
        await other.close();
      }
    }, 240_000);
  });
}
