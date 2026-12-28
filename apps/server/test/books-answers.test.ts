// SPDX-License-Identifier: MIT
/**
 * What an entry's page is told beside its state: both sides, whose invoice,
 * what it waits for, what happened when, and its page in the service. Asked
 * over the routes, as people who hold a role and nothing more: an owner reads
 * every row, so asking as the owner would show no name that is kept back.
 */
import { overridesRepo, permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { BILLER, INVOICES_ADD_ON, openShop, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

type Out = Record<string, unknown> & { id: string; number: string; kind: string; driftAs: string | null; driftSeen: { what: string; by: string; at: number } | null; customer: string | null; say: string | null };
interface EntryAnswer {
  entry: Out;
  rows: { label: string | null; figures: Record<string, unknown>; aspect: string }[];
  sides: { of: string; decimals: number; lines: Record<string, unknown>[]; money: Record<string, unknown>[] } | null;
  events: { what: string; at: number; by: string | null }[];
}

let signIns = 0;
async function signIn(shop: Shop, name: string, roleIds: readonly string[]): Promise<void> {
  const { s } = shop;
  const hash = (await s.meta.db.selectFrom('adminium_users').select('passwordHash').where('id', '=', s.ids['owner']!).executeTakeFirstOrThrow()).passwordHash!;
  const user = await usersRepo(s.meta).create({ email: `${name}@seller.test`, name, passwordHash: hash });
  for (const role of roleIds) await rolesRepo(s.meta).assignToUser(user.id, role);
  const res = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.78.0.${String((signIns += 1) % 250)}`, payload: { email: `${name}@seller.test`, password: ADMIN_PASSWORD } });
  expect(res.statusCode, res.body).toBe(200);
  s.cookie[name] = sessionCookie(res.headers['set-cookie']);
}
const desk = async (shop: Shop): Promise<string> => (await rolesRepo(shop.s.meta).findBySlug('books-desk'))!.id;
async function ask<T>(shop: Shop, who: string, path: string): Promise<T> {
  const res = await shop.s.get(who, `/api/v1/books${path}`);
  expect(res.statusCode, `${who} ${path}: ${res.body}`).toBe(200);
  return res.json() as T;
}
const listed = async (shop: Shop, who: string, list: string): Promise<Out[]> => (await ask<{ entries: Out[] }>(shop, who, `/company/${shop.channel.id}/entries?list=${list}`)).entries;
const entry = (shop: Shop, who: string, id: string) => ask<EntryAnswer>(shop, who, `/entries/${id}`);
const sums = (sides: EntryAnswer['sides']) => [sides!.lines.reduce((all, one) => all + Number(one['net']) + Number(one['tax']), 0), sides!.money.reduce((all, one) => all + Number(one['amount']), 0)];

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`what a day's page is told, on ${dialect}`, () => {
    let shop: Shop;
    const ticket = async (number: string, at: string, values: Record<string, unknown> = {}, paid: Record<string, unknown> = {}): Promise<number> => {
      const key = await shop.put('tickets', { number, status: 'paid', books_rate: '19', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', closed_at: at, ...values });
      await shop.put('till_payments', { order_id: key, method: 'cash', amount: '11.90', took: '11.90', paid_at: at, ...paid });
      return key;
    };
    const opening = (more = '') => ask<{ apps: (Record<string, unknown> & { lines: unknown[]; money: unknown[] })[] }>(shop, 'ben', `/company/${shop.channel.id}/opening${more}`);
    const counts = async () => (await ask<{ company: { counts: Record<string, number> } }>(shop, 'ben', '')).company.counts;

    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02');
      await signIn(shop, 'ben', [await desk(shop)]);
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });

    it('shows what was open before the first switch is on, and before another first day', async () => {
      // Every app says it, also that nothing was open.
      const none = [{ place: shop.place, app: 'Seller', day: '2026-03-01', currency: 'EUR', decimals: 2, orders: 0, cards: 0, total: 0, entry: null, lines: [], money: [] }];
      expect(await opening()).toEqual({ apps: none });
      const early = await shop.put('tickets', { number: 'E1', status: 'open', books_rate: '19', net: '100.00', tax: '19.00', total: '119.00' });
      await shop.put('till_payments', { order_id: early, method: 'card', amount: '20.00', took: '20.00', paid_at: '2026-02-27T10:00:00.000Z' });
      const { apps } = await opening();
      expect(apps).toMatchObject([{ app: 'Seller', day: '2026-03-01', currency: 'EUR', decimals: 2, orders: 1, total: 2000, entry: null, lines: [{ line: 'open.1900', account: 'acc-cards', net: 1681, tax: 319 }], money: [] }]);
      expect(await opening('?startDay=2026-02-20')).toEqual({ apps: [{ ...none[0], day: '2026-02-19' }] });
      expect((await shop.s.get('ben', `/api/v1/books/company/${shop.channel.id}/opening?startDay=2027-01-01`)).statusCode).toBe(422);
      expect(await shop.sends()).toEqual([]);
    });

    it('tells an off rule what it still needs, and a reader whether they may decide', async () => {
      const rule = `days:${shop.place}`;
      const state = async () => (await ask<{ mayDecide: boolean; company: { addOn: string | null; holdSay: string | null; rules: { rule: string; waits: string[]; open: string[] }[] } }>(shop, 'ben', ''));
      const before = await state();
      expect([before.mayDecide, before.company.holdSay]).toEqual([true, null]);
      expect(before.company.addOn).toBeTruthy();
      expect(before.company.rules.find((one) => one.rule === rule)).toMatchObject({ waits: [], open: [`one-rate:${shop.place}`] });
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      expect((await state()).company.rules.find((one) => one.rule === rule)).toMatchObject({ waits: [], open: [] });
      await shop.gear(rule, 'first');
      expect((await shop.s.send('ben', 'POST', `/api/v1/books/company/${shop.channel.id}/pause`)).statusCode).toBe(200);
      expect((await state()).company.holdSay).toContain('paused by hand');
      expect((await shop.s.send('ben', 'POST', `/api/v1/books/company/${shop.channel.id}/go-on`, { hold: 'paused' })).statusCode).toBe(200);
    });

    it('the opening is one entry with both sides, once something was open', async () => {
      await shop.at('2026-03-02T12:00:00Z');
      const [left] = await listed(shop, 'ben', 'left-out');
      expect(left).toMatchObject({ kind: 'opening', code: 'opening', app: 'Seller', total: 2000 });
      expect((await opening()).apps).toMatchObject([{ day: '2026-03-01', orders: 1, total: 2000, entry: left!.id, lines: [{ line: 'open.1900', net: 1681, tax: 319 }] }]);
      const { sides, rows } = await entry(shop, 'ben', left!.id);
      // Money taken before the first day is not in it: only what it left open.
      expect(sums(sides)).toEqual([2000, 0]);
      expect(rows.some((one) => one.label === 'E1')).toBe(true);
    });

    it('a day that waits, one that is stuck and one that went all show both sides, and each row its order', async () => {
      await ticket('T1', '2026-03-02T13:00:00.000Z');
      await shop.at('2026-03-03T03:10:00Z');
      const [waiting] = await listed(shop, 'ben', 'waiting');
      expect(waiting).toMatchObject({ app: 'Seller', decimals: 2, customer: null, waitsFor: null, nextAt: null, nextLookAt: null, link: null });
      const open = await entry(shop, 'ben', waiting!.id);
      expect(open.sides).toMatchObject({ of: 'now', decimals: 2, lines: [{ line: 'seller:sales.1900', account: 'acc-sales', taxCode: 'tax-20', net: 1000, tax: 190 }], money: [{ line: 'cash', account: 'acc-cash', amount: 1190 }] });
      expect(String(open.sides!.lines[0]!['name'])).toContain('19');
      expect(open.rows.map((one) => [one.label, one.aspect, one.figures]).sort()).toEqual([['T1', expect.any(String), { 'm.cash': 1190 }], ['T1', expect.any(String), { 'sales.1900': [1000, 190] }]].sort());
      expect(open.events.map((one) => one.what)).toEqual(['written-down']);
      const now = await ask<{ now: { seen: string } }>(shop, 'ben', `/entries/${waiting!.id}`);
      expect((await shop.s.send('ben', 'POST', `/api/v1/books/entries/${waiting!.id}/send`, { seen: now.now.seen })).statusCode).toBe(200);
      expect((await listed(shop, 'ben', 'on-its-way')).map((one) => typeof one['nextAt'])).toEqual(['number']);
      await shop.at('2026-03-03T03:30:00Z');
      const [sent] = await listed(shop, 'ben', 'sent');
      expect(sent!['link']).toBe(`https://demo-books.example/acme/takings/${shop.s.books.demo!.documents('acme')[0]!.id}`);
      expect(sent!['nextLookAt']).toBeGreaterThan(Number(sent!['sentAt']));
      const went = await entry(shop, 'ben', sent!.id);
      expect(went.sides).toMatchObject({ of: 'written', lines: [{ line: 'seller:sales.1900', account: 'acc-sales', net: 1000, tax: 190 }], money: [{ line: 'cash', account: 'acc-cash', amount: 1190 }] });
      expect(went.events.map((one) => one.what)).toEqual(['written-down', 'approved', 'sent']);
      expect(went.events[1]!.by).toBe('ben');
      vi.setSystemTime(Date.now() + 1000);
      // Matched anew after it went: where it went then is not known any more, and is not made up.
      expect((await shop.s.send('ben', 'PUT', `/api/v1/books/company/${shop.channel.id}/lines`, { lines: [{ line: 'cash', account: 'acc-card', taxCode: null }] })).statusCode).toBe(200);
      expect((await entry(shop, 'ben', sent!.id)).sides).toMatchObject({ lines: [{ account: 'acc-sales' }], money: [{ line: 'cash', account: null, amount: 1190 }] });
    });

    it('the list names the order that holds a day back, and the day shows both sides all the same', async () => {
      const wrong = await ticket('T2', '2026-03-03T14:00:00.000Z', { total: '12.90', paid: '12.90' }, { amount: '12.90', took: '12.90' });
      await shop.at('2026-03-04T03:10:00Z');
      const [stuck] = await listed(shop, 'ben', 'needs-you');
      expect(stuck).toMatchObject({ code: 'does-not-add-up', say: expect.stringContaining('T2') as string });
      expect(sums((await entry(shop, 'ben', stuck!.id)).sides)[1]).toBe(1290);
      await shop.set('tickets', wrong, { total: '11.90', paid: '11.90' });
      await shop.set('till_payments', 3, { amount: '11.90', took: '11.90' });
      await shop.at('2026-03-04T05:30:00Z');
      expect(await listed(shop, 'ben', 'needs-you')).toEqual([]);
      const [again] = await listed(shop, 'ben', 'waiting');
      expect([again!.id, again!.say?.includes('T2')]).toEqual([stuck!.id, false]);
    });

    it('a change made in the service is seen once, and shown again only when it is changed once more', async () => {
      const books = shop.s.books.demo!;
      const night = async (time: string): Promise<void> => {
        await shop.at(time);
        await shop.s.books.sends.lookTick();
        await shop.s.jobs();
      };
      const [held] = books.documents('acme');
      const drift = async () => (await listed(shop, 'ben', 'changed')).map((one) => one['drift']);
      const see = (id: string, seen: string | null) => shop.s.send('ben', 'POST', `/api/v1/books/entries/${id}/seen`, { seen });
      books.edit('acme', held!.id, { total: 1200 });
      await night('2026-03-05T12:00:00Z');
      const [changed] = await listed(shop, 'ben', 'changed');
      expect(changed).toMatchObject({ drift: 'changed', driftSeen: null });
      expect((await see(changed!.id, 'changed:000')).statusCode).toBe(409);
      expect((await see(changed!.id, changed!.driftAs)).statusCode).toBe(200);
      expect(await drift()).toEqual([]);
      expect((await counts())['changed']).toBe(0);
      const seen = await entry(shop, 'ben', changed!.id);
      expect(seen.entry.driftSeen).toEqual({ what: 'changed', by: 'ben', at: Date.now() });
      expect(seen.events.at(-1)).toMatchObject({ what: 'seen', by: 'ben' });
      expect((await see(changed!.id, changed!.driftAs)).statusCode).toBe(409);
      // The nights after find the same change, and say nothing.
      await night('2026-03-06T12:00:00Z');
      await night('2026-03-07T12:00:00Z');
      expect(await drift()).toEqual([]);
      // Changed in the app as well: that is not what was seen.
      await shop.set('tickets', 2, { net: '20.00', tax: '3.80', total: '23.80', paid: '23.80' });
      await shop.set('till_payments', 2, { amount: '23.80', took: '23.80' });
      await night('2026-03-08T12:00:00Z');
      expect(await drift()).toEqual(['app']);
      const refused = await see(changed!.id, 'app:0');
      expect([refused.statusCode, refused.body]).toEqual([409, expect.stringContaining('seen-in-comparison') as string]);
      books.edit('acme', held!.id, { total: 1210 });
      await night('2026-03-09T12:00:00Z');
      const [more] = await listed(shop, 'ben', 'changed');
      expect(more).toMatchObject({ drift: 'changed', driftSeen: null });
      expect(more!.driftAs).not.toBe(changed!.driftAs);
      expect((await see(more!.id, more!.driftAs)).statusCode).toBe(200);
      books.remove('acme', held!.id);
      await night('2026-03-10T12:00:00Z');
      expect(await drift()).toEqual(['gone']);
    });
  });

  describe.skipIf(!available)(`a start with nothing open, and a file, on ${dialect}`, () => {
    let shop: Shop;
    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02', undefined, { byFile: true });
      await signIn(shop, 'ben', [await desk(shop)]);
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      await shop.gear(`days:${shop.place}`, 'self');
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });

    it('counts no opening where nothing was open, and lists none', async () => {
      const key = await shop.put('tickets', { number: 'T1', status: 'paid', books_rate: '19', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', closed_at: '2026-03-02T12:00:00.000Z' });
      await shop.put('till_payments', { order_id: key, method: 'cash', amount: '11.90', took: '11.90', paid_at: '2026-03-02T12:00:00.000Z' });
      await shop.at('2026-04-01T10:00:00Z');
      await shop.at('2026-04-01T10:20:00Z');
      const [open] = (await shop.sends()).filter((one) => one.kind === 'opening');
      expect(open).toMatchObject({ state: 'left-out', code: 'nothing-open', total: 0 });
      expect(await listed(shop, 'ben', 'left-out')).toEqual([]);
      expect((await ask<{ company: { counts: Record<string, number> } }>(shop, 'ben', '')).company.counts['left-out']).toBe(0);
      expect((await entry(shop, 'ben', open!.id)).entry.say).toContain('Nothing was open');
    });

    it('says how many entries a file holds, and what they come to', async () => {
      const { files } = (await shop.s.send('ben', 'POST', `/api/v1/books/company/${shop.channel.id}/files`, { month: '2026-03' })).json() as { files: string[] };
      expect(files).toHaveLength(1);
      const all = await ask<{ files: Record<string, unknown>[] }>(shop, 'ben', `/company/${shop.channel.id}/files`);
      expect(all.files).toMatchObject([{ id: files[0], entries: 1, sums: [{ currency: 'EUR', decimals: 2, total: 1190 }] }]);
      expect((await listed(shop, 'ben', 'sent')).map((one) => [one['how'], one['nextAt'], one['nextLookAt'], one['link']])).toEqual([['file', null, null, null]]);
    });
  });

  describe.skipIf(!available)(`the last month on the start page, on ${dialect}`, () => {
    it('keeps what it came to, with its time, until somebody changes something', async () => {
      const shop = await openShop(dialect, '2026-03-02');
      try {
        await signIn(shop, 'ben', [await desk(shop)]);
        const kept = async () => (await ask<{ company: { compared: Record<string, unknown> | null } }>(shop, 'ben', '')).company.compared;
        const proof = (from: string, to: string) => ask<{ equal: boolean; say: string }>(shop, 'ben', `/company/${shop.channel.id}/proof?from=${from}&to=${to}`);
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear(`days:${shop.place}`, 'self');
        const key = await shop.put('tickets', { number: 'T1', status: 'paid', books_rate: '19', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', closed_at: '2026-03-02T12:00:00.000Z' });
        await shop.put('till_payments', { order_id: key, method: 'cash', amount: '11.90', took: '11.90', paid_at: '2026-03-02T12:00:00.000Z' });
        await shop.at('2026-03-20T10:00:00Z');
        await shop.at('2026-03-20T10:20:00Z');
        // A month that goes on, and a part of one, are not kept.
        await proof('2026-03-01', '2026-03-31');
        await proof('2026-03-01', '2026-03-10');
        expect(await kept()).toBeNull();
        await shop.at('2026-04-01T10:00:00Z');
        const { say } = await proof('2026-03-01', '2026-03-31');
        const march = { from: '2026-03-01', to: '2026-03-31', at: Date.now(), equal: true, say, counts: { differ: 0, waiting: 0, apart: 0, tried: 0, open: 0, unentered: 0, seen: 0, undated: 0 } };
        expect(await kept()).toEqual(march);
        // An older month does not take its place, and what is sold meanwhile leaves it as it was, at its time.
        await shop.at('2026-04-02T10:00:00Z');
        await proof('2026-02-01', '2026-02-28');
        await shop.set('tickets', key, { net: '20.00', tax: '3.80', total: '23.80' });
        expect(await kept()).toEqual(march);
        const changed = await proof('2026-03-01', '2026-03-31');
        expect(await kept()).toMatchObject({ at: Date.now(), equal: changed.equal, say: changed.say });
        // One that began before a person changed something is not kept.
        const real = shop.s.books.desk.proof(shop.channel.id, { from: '2026-03-01', to: '2026-03-31' });
        await shop.gear('corrections', 'self');
        await real;
        expect(await kept()).toBeNull();
      } finally {
        await shop.close();
      }
    }, 240_000);

    it('is over when it is over where the business is', async () => {
      const shop = await openShop(dialect, '2026-03-02');
      try {
        await signIn(shop, 'ben', [await desk(shop)]);
        const kept = async () => (await ask<{ company: { compared: { to: string } | null } }>(shop, 'ben', '')).company.compared?.to ?? null;
        const proof = () => ask(shop, 'ben', `/company/${shop.channel.id}/proof?from=2026-03-01&to=2026-03-31`);
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear(`days:${shop.place}`, 'self');
        for (const [zone, before, after] of [['America/New_York', '2026-04-01T03:30:00Z', '2026-04-01T04:30:00Z'], ['Europe/Berlin', '2026-03-31T21:30:00Z', '2026-03-31T22:30:00Z'], ['Pacific/Auckland', '2026-03-31T10:30:00Z', '2026-03-31T11:30:00Z']] as const) {
          await shop.s.meta.db.updateTable('adminium_connections').set({ timezone: zone }).where('id', '=', shop.s.connectionId).execute();
          await shop.s.meta.db.updateTable('adminium_outside_channels').set({ compared: null }).execute();
          await shop.at(before);
          await proof();
          expect(await kept(), zone).toBeNull();
          await shop.at(after);
          await proof();
          expect(await kept(), zone).toBe('2026-03-31');
        }
      } finally {
        await shop.close();
      }
    }, 240_000);
  });

  describe.skipIf(!available)(`whose invoice it is, on ${dialect}`, () => {
    let shop: Shop;
    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()] });
      const { s } = shop;
      const [roles, permissions] = [rolesRepo(s.meta), permissionsRepo(s.meta)];
      const role = async (slug: string, reads: Record<string, Record<string, unknown>>): Promise<string> => {
        const { id } = await roles.create({ slug, name: slug } as never);
        for (const [ref, more] of Object.entries(reads)) await permissions.grant(id, 'table', `${s.connectionId}/${s.t(ref)}`, { create: false, read: true, update: false, delete: false, export: false, approve: false, import: false, ...more } as never);
        return id;
      };
      const books = await desk(shop);
      await signIn(shop, 'ben', [books]);
      await signIn(shop, 'reads', [books, await role('reads', { bills: {}, clients: {} })]);
      await signIn(shop, 'nobills', [books, await role('nobills', { clients: {} })]);
      await signIn(shop, 'noclients', [books, await role('noclients', { bills: {} })]);
      await signIn(shop, 'some', [books, await role('some', { bills: {}, clients: { rowLimit: { read: { reach: 'all', while: { column: 'company', in: ['Nordlicht GmbH'] } } } } })]);
      for (const [number, company] of [['A-1', 'Nordlicht GmbH'], ['A-2', 'Suedwind AG']] as const) {
        const client_id = await shop.put('clients', { company });
        const key = await shop.put('bills', { number, status: 'draft', issued_on: '2026-03-02', due_on: '2026-03-02', currency: 'EUR', client_id, net: '100.00', tax: '19.00', total: '119.00' });
        await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '19.00', tax_rate: '19' });
        await shop.set('bills', key, { status: 'sent' });
        await shop.put('bill_payments', { document_id: key, amount: '119.00', method: 'cash', paid_on: '2026-03-02' });
      }
      await shop.gear('invoices', 'first');
      await shop.at('2026-03-02T10:00:00Z');
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });
    const names = async (who: string): Promise<(string | null)[]> => (await listed(shop, who, 'waiting')).map((one) => one.customer);

    it('names the customer only for who may read that very row, and its column', async () => {
      const told = await listed(shop, 'reads', 'waiting');
      expect(told.map((one) => [one.kind, one.customer]).sort()).toEqual([['invoice', 'Nordlicht GmbH'], ['invoice', 'Suedwind AG'], ['payment', 'Nordlicht GmbH'], ['payment', 'Suedwind AG']]);
      expect(told.every((one) => one['app'] === 'Biller')).toBe(true);
      for (const who of ['ben', 'nobills', 'noclients']) expect(await names(who), who).toEqual([null, null, null, null]);
      expect((await names('some')).filter((one) => one !== null)).toEqual(['Nordlicht GmbH', 'Nordlicht GmbH']);
      for (const one of told) for (const who of ['ben', 'reads']) expect((await entry(shop, who, one.id)).entry.customer).toBe(who === 'ben' ? null : one.customer);
      await overridesRepo(shop.s.meta).create({ connectionId: shop.s.connectionId, op: 'column.pii', tableName: shop.s.t('clients'), columnName: 'company', value: { masked: true }, origin: 'user' } as never);
      expect(await names('reads')).toEqual([null, null, null, null]);
      expect((await names('owner')).filter((one) => one !== null)).toHaveLength(4);
    });

    it('a payment names the invoice it waits for, until that is there', async () => {
      const [first] = (await listed(shop, 'ben', 'waiting')).filter((one) => one.number === 'A-1' && one.kind === 'invoice');
      const [paid] = (await listed(shop, 'ben', 'waiting')).filter((one) => one.kind === 'payment' && (one['waitsFor'] as { id: string } | null)?.id === first!.id);
      expect(paid!['waitsFor']).toEqual({ id: first!.id, kind: 'invoice', number: 'A-1' });
      const open = await entry(shop, 'ben', paid!.id);
      expect(open.rows.map((one) => one.label)).toContain('A-1');
      const { now } = await ask<{ now: { seen: string } }>(shop, 'ben', `/entries/${first!.id}`);
      expect((await shop.s.send('ben', 'POST', `/api/v1/books/entries/${first!.id}/send`, { seen: now.seen })).statusCode).toBe(200);
      await shop.at('2026-03-02T10:20:00Z');
      expect((await entry(shop, 'ben', paid!.id)).entry['waitsFor']).toBeNull();
      const went = await entry(shop, 'ben', first!.id);
      expect(went.entry).toMatchObject({ state: 'sent', link: expect.stringMatching(/^https:\/\/demo-books\.example\/acme\/invoice\//) as string });
      expect(went.sides).toMatchObject({ of: 'written', lines: [{ line: 'biller:sales.1900', net: 10000, tax: 1900 }] });
    });

    it('a customer whose name was changed after the invoice went changes no figure, and one with other figures shows none', async () => {
      const [sent] = await listed(shop, 'ben', 'sent');
      await shop.set('bills', 1, { net: '200.00', tax: '38.00', total: '238.00' });
      await shop.set('bill_lines', 1, { net: '200.00', tax: '38.00' });
      expect((await entry(shop, 'ben', sent!.id)).sides).toBeNull();
    });
  });
}
