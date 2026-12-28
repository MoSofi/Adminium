// SPDX-License-Identifier: MIT
/** The books when much goes wrong at once: rows that lack something, two people at one moment, servers that stop halfway, and what a person can close by hand. */
import { demoAccountingFile, type AccountingFileInput } from '@adminium/add-on-contracts';
import { booksRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { describe, expect, it, vi } from 'vitest';

import { createAppSources } from '../src/books/takings/app-sources.js';
import { createBooks } from '../src/books/wiring.js';
import { ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { BILLER, INVOICES_ADD_ON, openShop, paidOnline, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

type Sum = Record<string, number | [number, number]>;
const gross = (one: number | [number, number] | undefined): number => (one === undefined ? 0 : typeof one === 'number' ? one : one[0] + one[1]);
const openOf = (sum: Sum): number => Object.entries(sum).filter(([line]) => /^open(\.|$)/.test(line)).reduce((all, [, one]) => all + gross(one), 0);
const paid = (order_id: number, amount: string, paid_at: string, more: Record<string, unknown> = {}) => ({ order_id, method: 'cash', amount, took: amount, paid_at, ...more });
const proofOf = async (shop: Shop, from = '2026-03-01', to = '2026-03-31') => {
  const all = await shop.sources.proof!(shop.channel, { from, to });
  // What has no day is in no month: it stands beside them, and none of them is equal without a word about it.
  const undated = (await shop.sources.undated!(shop.channel)).flatMap((one) => one.rows.map((row) => `${row.label}:${row.why}`)).sort();
  const names = (list: 'differ' | 'waiting' | 'apart' | 'tried' | 'open') => all.flatMap((one) => one[list].map((row) => `${row.label}:${row.why}`)).sort();
  return { equal: all.every((one) => one.equal) && undated.length === 0, months: all.every((one) => one.equal), undated, seen: all.flatMap((one) => one.seen.map((row) => `${row.label}:${row.why}:${row.by}`)), differ: names('differ'), waiting: names('waiting'), apart: names('apart'), tried: names('tried'), open: names('open') };
};
const EQUAL = { equal: true, months: true, undated: [], seen: [], differ: [], waiting: [], apart: [], tried: [], open: [] };
const days = async (shop: Shop, from: string, count: number): Promise<void> => {
  for (let i = 0; i < count; i += 1) {
    const day = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    for (const hour of ['03:10', '12:00']) await shop.at(`${day}T${hour}:00Z`);
  }
};
const plain = (shop: Shop, ref: string): string => shop.s.t(ref).split('.').at(-1)!;
const raw = async (shop: Shop, statement: string) => shop.s.rows(statement);
const call = (shop: Shop, who: string, method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown) => shop.s.send(who, method, `/api/v1/books${path}`, body);
let signIns = 0;
/** Another person who may do all with the books. */
const person = async (shop: Shop, name: string, grants: readonly string[]): Promise<void> => {
  const hash = (await shop.s.meta.db.selectFrom('adminium_users').select('passwordHash').where('id', '=', shop.s.ids['owner']!).executeTakeFirstOrThrow()).passwordHash!;
  const user = await usersRepo(shop.s.meta).create({ email: `${name}@seller.test`, name, passwordHash: hash });
  const role = await rolesRepo(shop.s.meta).create({ slug: `r-${name}`, name } as never);
  if (grants.length > 0) {
    const res = await shop.s.send('owner', 'PUT', `/api/v1/roles/${role.id}/permissions`, { grants });
    expect(res.statusCode, res.body).toBeLessThan(300);
  }
  await rolesRepo(shop.s.meta).assignToUser(user.id, role.id);
  const res = await shop.s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.77.0.${String((signIns += 1) % 250)}`, payload: { email: `${name}@seller.test`, password: ADMIN_PASSWORD } });
  expect(res.statusCode, res.body).toBe(200);
  shop.s.cookie[name] = sessionCookie(res.headers['set-cookie']);
  shop.s.ids[name] = user.id;
};
/** Calls `on` at each pause the books make between two slices. What it gives back is waited for; a throw is a server that stops there. */
const heldBack: unknown[] = [];
const betweenSlices = (on: (nth: number) => Promise<void> | void): (() => void) => {
  const real = globalThis.setImmediate;
  let nth = 0;
  globalThis.setImmediate = ((run: (...some: unknown[]) => void, ...some: unknown[]) => {
    if (!/breathe|writeParts/.test(new Error('where').stack ?? '')) return real(run, ...some);
    nth += 1;
    const wait = on(nth);
    if (wait === undefined) return real(run, ...some);
    void wait.then(() => real(run, ...some), (error: unknown) => {
      heldBack.push(error);
      real(run, ...some);
    });
    return undefined;
  }) as never;
  return () => {
    globalThis.setImmediate = real;
  };
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`when much goes wrong at once, on ${dialect}`, () => {
    const using = (start: string, run: (shop: Shop) => Promise<void>, more: { byFile?: boolean; corrections?: 'self' | 'off'; gear?: 'self' | 'first' } = {}) => async () => {
      const shop = await openShop(dialect, start, undefined, more.byFile === true ? { byFile: true } : {});
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear(`days:${shop.place}`, more.gear ?? 'self');
        await shop.gear('corrections', more.corrections ?? 'self');
        await run(shop);
      } finally {
        await shop.close();
      }
    };
    const billing = (run: (shop: Shop, bill: (number: string, day: string | null, status?: string) => Promise<number>) => Promise<void>, byFile = false) => async () => {
      const shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()], ...(byFile ? { byFile: true } : {}) });
      try {
        const client = await shop.put('clients', { company: 'Zebrafink Quaste GmbH', address: 'Hollerbuschweg 77\n24999 Kappelsund', tax_number: 'DE999000111' });
        await shop.gear('invoices', 'self');
        await shop.gear('corrections', 'self');
        await run(shop, async (number, day, status = 'sent') => {
          const key = await shop.put('bills', { number, status: 'draft', issued_on: day, due_on: day, currency: 'EUR', client_id: client, net: '100.00', tax: '19.00', total: '119.00' });
          await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '19.00', tax_rate: '19' });
          if (status !== 'draft') await shop.set('bills', key, { status });
          return key;
        });
      } finally {
        await shop.close();
      }
    };
    const ticket = async (shop: Shop, number: string, at: string, more: Record<string, unknown> = {}, pay: Record<string, unknown> = {}) => {
      const key = await shop.put('tickets', { number, status: 'paid', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', books_rate: '19', closed_at: at, ...more });
      const payment = await shop.put('till_payments', paid(key, '11.90', at, pay));
      return { key, payment };
    };

    // ─── The one rule ──────────────────────────────────────────────────────

    it.each([3, 520])('a visit that lacks its day is named, also beside %i old ones that lack it and were paid before the first day', (old) =>
      using('2026-03-02', async (shop) => {
        const [visits, money] = [plain(shop, 'visits'), plain(shop, 'desk_payments')];
        // The column for the day is new: whatever was done before the update has none.
        await shop.put('visits', { number: 'OLD', status: 'done', total: '40.00', paid: '40.00' });
        for (let have = 1; have < old; have *= 2) await raw(shop, `insert into ${visits} (number, status, total, paid, due) select number, status, total, paid, due from ${visits} order by id limit ${String(Math.min(have, old - have))}`);
        const at = dialect === 'mysql' ? `'2026-02-10 10:00:00'` : `'2026-02-10T10:00:00.000Z'`;
        await raw(shop, `insert into ${money} (order_id, method, amount, took, tip, elsewhere, paid_at) select id, 'cash', 40, 40, 0, 0, ${at} from ${visits}`);
        await shop.put('visits', { number: 'NEW', status: 'done', total: '80.00', paid: '0.00' });
        await days(shop, '2026-03-03', 2);
        const proof = await proofOf(shop);
        expect({ equal: proof.equal, undated: proof.undated }).toEqual({ equal: false, undated: ['NEW:incomplete'] });
      })());

    it.each([3, 520])('a sent invoice without its day is named, also beside %i drafts that have none', (drafts) =>
      billing(async (shop, bill) => {
        await bill('DRAFT', null, 'draft');
        const bills = plain(shop, 'bills');
        for (let have = 1; have < drafts; have *= 2) await raw(shop, `insert into ${bills} (number, status, currency, client_id, net, tax, total, paid, balance) select number, status, currency, client_id, net, tax, total, paid, balance from ${bills} order by id limit ${String(Math.min(have, drafts - have))}`);
        await bill('A-1', null);
        await shop.at('2026-03-04T10:00:00Z');
        const proof = await proofOf(shop);
        expect({ equal: proof.equal, undated: proof.undated }).toEqual({ equal: false, undated: ['A-1:incomplete'] });
      })());

    it('money that came for an invoice that was never sent is in the books or named', billing(async (shop, bill) => {
      const key = await bill('A-1', '2026-03-02', 'draft');
      await shop.put('bill_payments', { document_id: key, amount: '119.00', method: 'cash', paid_on: '2026-03-03' });
      for (const at of ['2026-03-03T12:30:00Z', '2026-03-04T12:40:00Z']) await shop.at(at);
      expect({ sent: (await shop.sends()).filter((one) => one.state === 'sent').length, equal: (await proofOf(shop)).equal }).not.toEqual({ sent: 0, equal: true });
    }));

    it('a payment that names no order is named', using('2026-03-02', async (shop) => {
      await shop.put('till_payments', { method: 'cash', amount: '11.90', took: '11.90', paid_at: '2026-03-02T12:00:00.000Z' });
      await days(shop, '2026-03-03', 2);
      expect({ cash: (await shop.allBooked())['m.cash'], equal: (await proofOf(shop)).equal }).not.toEqual({ cash: undefined, equal: true });
    }));

    it('an old order that lacks its day and was never paid here does not make every month unequal for ever', using('2026-03-02', async (shop) => {
      await shop.put('visits', { number: 'OLD', status: 'done', total: '40.00', paid: '0.00' });
      for (const at of ['2026-03-03T12:00:00Z', '2026-05-04T12:00:00Z']) await shop.at(at);
      const [march, april] = [await proofOf(shop), await proofOf(shop, '2026-04-01', '2026-04-30')];
      // One place to say so is right; the same row in each month's list is not.
      expect([march, april].map((one) => [one.months, one.undated])).toEqual([[true, ['OLD:incomplete']], [true, ['OLD:incomplete']]]);
    }));

    it('the proof of one busy day is an answer of a bearable size when nobody has said yes yet', using('2026-03-02', async (shop) => {
      const [orders, money] = [plain(shop, 'tickets'), plain(shop, 'till_payments')];
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      for (let have = 1; have < 2048; have *= 2) {
        await raw(shop, `insert into ${orders} (id, number, status, net, tax, total, paid, books_rate, closed_at) select id + ${String(have)}, number, status, net, tax, total, paid, books_rate, closed_at from ${orders}`);
        await raw(shop, `insert into ${money} (order_id, method, amount, took, tip, elsewhere, paid_at) select order_id + ${String(have)}, method, amount, took, tip, elsewhere, paid_at from ${money}`);
      }
      await days(shop, '2026-03-03', 1);
      const res = await call(shop, 'owner', 'GET', `/company/${shop.channel.id}/proof?from=2026-03-01&to=2026-03-31`);
      expect(res.statusCode).toBe(200);
      const [app] = (res.json() as { apps: { waiting: unknown[]; whole: { waiting: { count: number; sums: unknown } } }[] }).apps;
      expect([app!.waiting.length, app!.whole.waiting]).toEqual([100, { count: 2048, sums: [{ currency: 'EUR', figures: { 'm.cash': 2048 * 1190, 'sales.1900': [2048 * 1000, 2048 * 190] } }] }]);
      expect(res.body.length).toBeLessThan(300_000);
    }, { gear: 'first' }));

    it('a refund without a day, of an order from before the first day, is booked or named', using('2026-03-02', async (shop) => {
      const { payment } = await ticket(shop, 'T1', '2026-02-20T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await shop.put('till_refunds', { payment_id: payment, method: 'cash', amount: '11.90', tax: '1.90' });
      for (let turn = 0; turn < 8; turn += 1) await shop.at(new Date(Date.parse('2026-03-03T13:00:00Z') + turn * 600_000).toISOString());
      await days(shop, '2026-03-04', 2);
      expect({ cash: (await shop.allBooked())['m.cash'], equal: (await proofOf(shop)).equal }).not.toEqual({ cash: undefined, equal: true });
    }));

    it('a drawer that is short and lacks its day is named', using('2026-03-02', async (shop) => {
      await shop.put('shifts', { over_short: '-5.50' });
      await days(shop, '2026-03-03', 2);
      expect({ cash: (await shop.allBooked())['m.cash'], equal: (await proofOf(shop)).equal }).not.toEqual({ cash: undefined, equal: true });
    }));

    it('a month whose file holds all of it has nothing left, also where a deposit of it became a sale in the next', using('2026-03-29', async (shop) => {
      const visit = await shop.put('visits', { number: 'V1', status: 'booked', total: '40.00', paid: '10.00' });
      await shop.put('desk_payments', paid(visit, '10.00', '2026-03-30T10:00:00.000Z'));
      await days(shop, '2026-03-31', 2);
      await shop.set('visits', visit, { status: 'done', done_at: '2026-04-01T14:00:00.000Z', paid: '40.00' });
      await shop.put('desk_payments', paid(visit, '30.00', '2026-04-01T14:00:00.000Z'));
      await days(shop, '2026-04-02', 1);
      const res = await call(shop, 'owner', 'POST', `/company/${shop.channel.id}/files`, { month: '2026-03' });
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as { left: number }).left, JSON.stringify(await proofOf(shop))).toBe(0);
      expect((await proofOf(shop)).waiting).toEqual([]);
    }, { byFile: true }));

    // ─── Next steps that end ───────────────────────────────────────────────

    /** A person has seen to every line that can be: of the month, or of those without a day. */
    const seenTo = async (shop: Shop, undated = false): Promise<unknown> => {
      const span = { from: '2026-03-01', to: '2026-03-31' };
      const rows = undated ? (await shop.sources.undated!(shop.channel)).flatMap((one) => one.rows) : (await shop.sources.proof!(shop.channel, span)).flatMap((one) => [...one.differ, ...one.apart, ...one.tried]);
      const res = await call(shop, 'owner', 'POST', `/company/${shop.channel.id}/seen`, { span: undated ? null : span, note: 'By hand', rows: rows.map(({ connectionId, tableName, rowKey, seen }) => ({ connectionId, tableName, rowKey, seen })) });
      expect(res.statusCode, res.body).toBe(200);
      return res.json();
    };
    it('a sale that was changed, and that a person put right in the books by hand as they are told to, leaves the list', using('2026-03-02', async (shop) => {
      const { key, payment } = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await shop.set('tickets', key, { net: '20.00', tax: '3.80', total: '23.80', paid: '23.80' });
      await shop.set('till_payments', payment, { amount: '23.80', took: '23.80' });
      await days(shop, '2026-03-04', 1);
      expect((await proofOf(shop)).differ).toContain('T1:corrections-off');
      expect(await seenTo(shop)).toEqual({ ok: true, kept: 1 });
      await days(shop, '2026-03-05', 1);
      expect(await proofOf(shop)).toEqual({ ...EQUAL, seen: ['T1:corrections-off:Owner'] });
    }, { corrections: 'off' }));

    it('an order that was only tried, and that somebody says was only a trial, leaves the list', using('2026-03-02', async (shop) => {
      const at = '2026-03-02T12:00:00.000Z';
      const order = await shop.put('orders', { number: 'TRY', status: 'paying', net: '100.00', tax: '19.00', total: '119.00', paid: '119.00', books_rate: '19' });
      await paidOnline(shop, { orders: 'orders', order, payments: 'shop_payments' }, { amount: '119.00', paid_at: at }, 'test');
      await shop.set('orders', order, { status: 'paid', paid_at: at });
      await days(shop, '2026-03-03', 1);
      expect((await proofOf(shop)).tried).toEqual(['TRY:test-payment']);
      expect(await seenTo(shop)).toEqual({ ok: true, kept: 1 });
      await days(shop, '2026-03-04', 1);
      expect(await proofOf(shop)).toEqual({ ...EQUAL, seen: ['TRY:test-payment:Owner'] });
    }));

    // ─── "This was a real sale" ────────────────────────────────────────────

    it.each(['2026-03-04T12:00:00Z', '2026-03-28T12:00:00Z'])('a sale said to be real by two people at once goes once, its money after it, and its refund after that (said on %s)', (said) =>
      using('2026-03-02', async (shop) => {
        await person(shop, 'second', ['system:books:read', 'system:books:manage']);
        const at = '2026-03-02T12:00:00.000Z';
        const order = await shop.put('orders', { number: 'O1', status: 'paying', net: '100.00', tax: '19.00', total: '119.00', paid: '119.00', books_rate: '19' });
        await paidOnline(shop, { orders: 'orders', order, payments: 'shop_payments' }, { amount: '119.00', paid_at: at }, 'test');
        await shop.set('orders', order, { status: 'paid', paid_at: at });
        await ticket(shop, 'T1', at);
        await days(shop, '2026-03-03', 1);
        await shop.at(said);
        const entry = (await shop.sends()).find((one) => one.code === 'test-payment')!;
        const both = await Promise.all([call(shop, 'owner', 'POST', `/entries/${entry.id}/real-sale`), call(shop, 'second', 'POST', `/entries/${entry.id}/real-sale`), shop.s.books.sends.tick()]);
        const third = await call(shop, 'owner', 'POST', `/entries/${entry.id}/real-sale`);
        expect([both.slice(0, 2).map((one) => (one as { statusCode: number }).statusCode).sort()[0], third.statusCode]).toEqual([200, 404]);
        const next = new Date(Date.parse(said) + 86_400_000).toISOString().slice(0, 10);
        for (let turn = 0; turn < 32; turn += 1) await shop.at(new Date(Date.parse(said) + turn * 600_000).toISOString());
        await days(shop, next, 1);
        const after = await shop.allBooked();
        expect(after).toEqual({ 'm.cash': 1190, open: [-11900, 0], 'sales.1900': [11000, 2090] });
        // The money comes, for real; and all of it goes back.
        const { row } = await paidOnline(shop, { orders: 'orders', order, payments: 'shop_payments' }, { amount: '119.00', paid_at: `${next}T13:00:00.000Z` });
        await days(shop, new Date(Date.parse(next) + 86_400_000).toISOString().slice(0, 10), 2);
        expect(await shop.allBooked()).toEqual({ 'm.cash': 1190, 'm.online:stripe': 11900, 'sales.1900': [11000, 2090] });
        await shop.put('shop_refunds', { payment_id: row, method: 'transfer', amount: '119.00', made_at: new Date(Date.now()).toISOString() });
        await shop.set('orders', order, { paid: '119.00' });
        await days(shop, new Date(Date.parse(next) + 3 * 86_400_000).toISOString().slice(0, 10), 2);
        const proof = await proofOf(shop, '2026-03-01', '2026-04-10');
        expect({ booked: await shop.allBooked(), proof }).toEqual({ booked: { 'm.cash': 1190, 'm.online:stripe': 11900, 'm.transfer': -11900, 'sales.1900': [1000, 190] }, proof: EQUAL });
      })());

    it('"this was a real sale" said before anything went holds when the first day is moved after it, or the move is refused', using('2026-03-02', async (shop) => {
      const at = '2026-03-04T12:00:00.000Z';
      const order = await shop.put('orders', { number: 'O1', status: 'paying', net: '100.00', tax: '19.00', total: '119.00', paid: '119.00', books_rate: '19' });
      await paidOnline(shop, { orders: 'orders', order, payments: 'shop_payments' }, { amount: '119.00', paid_at: at }, 'test');
      await shop.set('orders', order, { status: 'paid', paid_at: at });
      await days(shop, '2026-03-05', 1);
      const entry = (await shop.sends()).find((one) => one.code === 'test-payment')!;
      expect((await call(shop, 'owner', 'POST', `/entries/${entry.id}/real-sale`)).statusCode).toBe(200);
      const moved = await call(shop, 'owner', 'PUT', `/company/${shop.channel.id}/start-day`, { startDay: '2026-03-03' });
      expect([200, 409], moved.body).toContain(moved.statusCode);
      Object.assign(shop.channel, await (await import('@adminium/meta')).outsideSendsRepo(shop.s.meta).channel(shop.channel.id));
      await days(shop, '2026-03-06', 2);
      expect(await shop.booked((await shop.day('2026-03-04'))!)).toEqual({ open: [-11900, 0], 'sales.1900': [10000, 1900] });
    }, { gear: 'first' }));

    it('a month asked for while the books are on hold says so, not that it happens by itself', using('2026-03-02', async (shop) => {
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      // The server was off for three weeks: nothing goes on until a person says so.
      for (const at of ['2026-04-01T10:00:00Z', '2026-04-01T11:00:00Z', '2026-04-01T12:00:00Z']) await shop.at(at);
      const state = (await call(shop, 'owner', 'GET', '')).json() as { company: { hold: string | null } };
      expect(state.company.hold).toBe('away');
      const res = await call(shop, 'owner', 'POST', `/company/${shop.channel.id}/files`, { month: '2026-03' });
      expect([res.statusCode, (res.json() as { error: { details: { reason: string } } }).error.details.reason], res.body).toEqual([409, 'held']);
    }, { byFile: true }));

    // ─── Start days, gift cards, currency ──────────────────────────────────

    it('the first day of the books moved while the sender is at work: a deposit from before is open once, and closes', using('2026-03-02', async (shop) => {
      const visit = await shop.put('visits', { number: 'V1', status: 'booked', total: '40.00', paid: '10.00' });
      await shop.put('desk_payments', paid(visit, '10.00', '2026-03-03T10:00:00.000Z'));
      await ticket(shop, 'T1', '2026-03-03T12:00:00.000Z');
      await days(shop, '2026-03-05', 1);
      for (const startDay of ['2026-03-05', '2026-03-03', '2026-03-05']) {
        const [res] = await Promise.all([call(shop, 'owner', 'PUT', `/company/${shop.channel.id}/start-day`, { startDay }), shop.s.books.sends.tick(), shop.s.jobs()]);
        expect([200, 409], res.body).toContain(res.statusCode);
        if (res.statusCode === 409) expect((await call(shop, 'owner', 'PUT', `/company/${shop.channel.id}/start-day`, { startDay })).statusCode).toBe(200);
      }
      const rules = await booksRepo(shop.s.meta).rules(shop.channel.id);
      const res = await call(shop, 'owner', 'PUT', `/company/${shop.channel.id}/switches/days:${shop.place}`, { gear: 'self', sinceDay: '2026-03-05' });
      expect(res.statusCode, `${res.body} ${JSON.stringify(rules)}`).toBeLessThan(300);
      const live = (await (await import('@adminium/meta')).outsideSendsRepo(shop.s.meta).channel(shop.channel.id))!;
      Object.assign(shop.channel, live);
      await shop.set('visits', visit, { status: 'done', done_at: '2026-03-06T14:00:00.000Z', paid: '40.00' });
      await shop.put('desk_payments', paid(visit, '30.00', '2026-03-06T14:00:00.000Z'));
      await days(shop, '2026-03-07', 3);
      const start = (await shop.sends()).filter((one) => one.kind === 'opening');
      const booked = await shop.allBooked();
      expect({ starts: start.length, cash: booked['m.cash'], open: openOf(booked) + openOf(await shop.booked(start[0]!)), proof: await proofOf(shop) }).toEqual({ starts: 1, cash: 3000, open: 0, proof: EQUAL });
    }, { gear: 'first' }));

    it('cash handed out for a gift card payment stays in the books when the ticket is voided afterwards', using('2026-03-02', async (shop) => {
      const order = await shop.put('tickets', { number: 'T1', status: 'open', net: '25.21', tax: '4.79', total: '30.00', paid: '30.00', books_rate: '19' });
      const payment = await shop.put('till_payments', paid(order, '30.00', '2026-03-02T11:00:00.000Z', { method: 'gift_card' }));
      await days(shop, '2026-03-03', 1);
      await shop.put('till_refunds', { payment_id: payment, method: 'cash', amount: '10.00', tax: '1.60', made_at: '2026-03-03T13:00:00.000Z' });
      await days(shop, '2026-03-04', 1);
      expect((await shop.allBooked())['m.cash']).toBe(-1000);
      await shop.set('tickets', order, { status: 'void' });
      await days(shop, '2026-03-05', 3);
      const [booked, proof] = [await shop.allBooked(), await proofOf(shop)];
      expect(booked['m.cash'] === -1000 || !proof.equal, JSON.stringify({ booked, proof })).toBe(true);
    }));

    it('a database whose currency is put right after days went: what was open at the start is open once, and the proof does not say equal', using('2026-03-02', async (shop) => {
      const visit = await shop.put('visits', { number: 'V1', status: 'booked', total: '40.00', paid: '10.00' });
      await shop.put('desk_payments', paid(visit, '10.00', '2026-02-20T10:00:00.000Z'));
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      expect((await shop.day('2026-03-02'))!.state).toBe('sent');
      await shop.s.meta.db.updateTable('adminium_connections').set({ currency: 'USD' }).where('id', '=', shop.s.connectionId).execute();
      await days(shop, '2026-03-04', 1);
      const wrong = (await proofOf(shop)).equal;
      await shop.set('visits', visit, { status: 'done', done_at: '2026-03-04T14:00:00.000Z', paid: '40.00' });
      await shop.put('desk_payments', paid(visit, '30.00', '2026-03-04T14:00:00.000Z'));
      await days(shop, '2026-03-05', 3);
      const starts = (await shop.sends()).filter((one) => one.kind === 'opening');
      let open = openOf(await shop.allBooked());
      for (const one of starts) open += openOf(await shop.booked(one));
      expect({ equalWhileBooksHoldEuros: wrong, open, sent: (await shop.sends()).filter((one) => one.kind === 'takings').map((one) => [one.day, one.currency, one.state]) }).toMatchObject({ equalWhileBooksHoldEuros: false, open: 0 });
    }));

    // ─── Slices ────────────────────────────────────────────────────────────

    /** Three weeks of trade that nobody has collected yet. */
    const backlog = async (shop: Shop): Promise<void> => {
      for (let day = 2; day <= 22; day += 2) await ticket(shop, `T${String(day)}`, `2026-03-${String(day).padStart(2, '0')}T12:00:00.000Z`);
    };
    const settled = async (shop: Shop, from: string): Promise<void> => {
      for (let turn = 0; turn < 32; turn += 1) await shop.at(new Date(Date.parse(from) + turn * 600_000).toISOString());
      await days(shop, '2026-03-26', 2);
    };

    it.each([1, 4, 9, 15, 23, 34, 48, 66])('a server that stops at pause %i while it collects, and a till that saves meanwhile: each sale once', (cut) =>
      using('2026-03-02', async (shop) => {
        await backlog(shop);
        const late: Promise<unknown>[] = [];
        let cuts = 0;
        const end = betweenSlices((nth) => {
          if (nth !== cut) return;
          cuts += 1;
          // Typed in late, for a week that was looked through already; and one put right.
          late.push(ticket(shop, 'LATE', '2026-03-05T18:00:00.000Z'), shop.set('tickets', 1, { net: '20.00', tax: '3.80', total: '23.80', paid: '23.80' }).then(() => shop.set('till_payments', 1, { amount: '23.80', took: '23.80' })));
          throw new Error('the server stops here');
        });
        try {
          await shop.at('2026-03-24T06:00:00Z').catch(() => undefined);
        } finally {
          end();
        }
        await Promise.all(late);
        if (cuts === 0) await Promise.all([ticket(shop, 'LATE', '2026-03-05T18:00:00.000Z'), shop.set('tickets', 1, { net: '20.00', tax: '3.80', total: '23.80', paid: '23.80' }).then(() => shop.set('till_payments', 1, { amount: '23.80', took: '23.80' }))]);
        await settled(shop, '2026-03-24T07:00:00Z');
        expect({ booked: await shop.allBooked(), proof: await proofOf(shop) }).toEqual({ booked: { 'm.cash': 13 * 1190, 'sales.1900': [13_000, 2470] }, proof: EQUAL });
        expect(shop.s.books.demo!.documents('acme').reduce((sum, one) => sum + one.total, 0)).toBe(13 * 1190);
      })());

    it.each([2, 8, 20, 40])('two servers at the same days, the first held up at pause %i until the other has done them', (hold) =>
      using('2026-03-02', async (shop) => {
        await backlog(shop);
        const second = createBooks({ meta: shop.s.meta, accounts: {} as never, runtime: () => null, sources: createAppSources({ meta: shop.s.meta, manager: shop.s.manager }), tables: { table: async () => null } as never, nodeEnv: 'test', enqueue: async () => undefined, publicOrigin: async () => shop.channel.origin });
        vi.setSystemTime(Date.parse('2026-03-24T06:00:00Z'));
        let held = 0;
        let other = false;
        const end = betweenSlices((nth) => {
          if (other || nth !== hold) return;
          held += 1;
          other = true;
          return (async () => {
            // Its turn has run out long ago when it goes on.
            vi.setSystemTime(Date.parse('2026-03-24T07:00:00Z'));
            await shop.s.meta.db.updateTable('adminium_sessions').set({ lastSeenAt: Date.now(), expiresAt: Date.now() + 86_400_000 }).execute();
            await ticket(shop, 'LATE', '2026-03-05T18:00:00.000Z');
            await second.sends.runChannel(shop.channel.id);
          })();
        });
        try {
          await Promise.all([shop.s.books.sends.runChannel(shop.channel.id), second.sends.runChannel(shop.channel.id)]);
        } finally {
          end();
        }
        for (let turn = 0; turn < 13; turn += 1) {
          vi.setSystemTime(Date.parse('2026-03-24T08:00:00Z') + turn * 600_000);
          await Promise.all([shop.s.books.sends.runChannel(shop.channel.id), second.sends.runChannel(shop.channel.id)]);
        }
        expect([held, heldBack.splice(0).map(String)]).toEqual([1, []]);
        const all = (await shop.sends()).filter((one) => one.kind === 'takings');
        expect(new Set(all.map((one) => one.source)).size).toBe(all.length);
        const proof = await proofOf(shop);
        expect({ booked: await shop.allBooked(), differ: proof.differ, apart: proof.apart }).toEqual({ booked: { 'm.cash': 12 * 1190, 'sales.1900': [12_000, 2280] }, differ: [], apart: [] });
      }, { byFile: true })());

    // ─── A stop in the middle of a send ────────────────────────────────────

    it.each([true, false])('a server killed while a day is being created (it arrived: %s), and a sale of it changed before it is back: once, and right in the end', (landed) =>
      using('2026-03-02', async (shop) => {
        const { key, payment } = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
        await days(shop, '2026-03-03', 1);
        const day = (await shop.day('2026-03-02'))!;
        expect(day.state).toBe('sent');
        const books = shop.s.books.demo!;
        if (!landed) books.remove('acme', day.remoteId!);
        await shop.s.meta.db.updateTable('adminium_outside_sends').set({ state: 'putting', remoteId: null, remoteVersion: null, how: null, sentAt: null, lookedAt: null, putAt: Date.now(), puts: 1, claim: 'a server that is gone', claimUntil: Date.now() + 60_000 }).where('id', '=', day.id).execute();
        await shop.set('tickets', key, { net: '20.00', tax: '3.80', total: '23.80', paid: '23.80' });
        await shop.set('till_payments', payment, { amount: '23.80', took: '23.80' });
        for (let turn = 1; turn <= 12; turn += 1) await shop.at(new Date(Date.parse('2026-03-03T12:00:00Z') + turn * 1_200_000).toISOString());
        await days(shop, '2026-03-04', 3);
        const live = books.documents('acme').filter((one) => one.state === 'live');
        expect({ total: live.reduce((sum, one) => sum + one.total, 0), numbers: new Set(live.map((one) => one.number)).size === live.length, proof: await proofOf(shop) }, JSON.stringify((await shop.sends()).map((one) => [one.number, one.state, one.code]))).toEqual({ total: 2380, numbers: true, proof: EQUAL });
      })());

    // ─── Rights ────────────────────────────────────────────────────────────

    it('every door of the books, as each kind of person', using('2026-03-02', async (shop) => {
      const at = '2026-03-02T12:00:00.000Z';
      await ticket(shop, 'T1', at);
      await shop.at('2026-04-01T10:00:00Z');
      await shop.at('2026-04-01T10:20:00Z');
      const made = await call(shop, 'owner', 'POST', `/company/${shop.channel.id}/files`, { month: '2026-03' });
      expect(made.statusCode, made.body).toBe(200);
      const file = (made.json() as { files: string[] }).files[0]!;
      await person(shop, 'looker', ['system:books:read']);
      await person(shop, 'keeper', ['system:books:read', 'system:books:manage']);
      await person(shop, 'onlymanage', ['system:books:manage']);
      await person(shop, 'nobody', []);
      const id = shop.channel.id;
      const entry = (await shop.sends())[0]!.id;
      const reads = ['', `/company/${id}/entries?list=sent`, `/company/${id}/proof?from=2026-03-01&to=2026-03-31`, `/company/${id}/undated`, `/company/${id}/opening`, `/company/${id}/files`, `/files/${file}`, `/entries/${entry}`];
      const writes: ['POST' | 'PUT', string, unknown?][] = [
        ['POST', '/company', { addOn: 'demo-file', company: 'Practice books', startDay: '2026-03-02' }],
        ['POST', `/company/${id}/close`, {}], ['PUT', `/company/${id}/start-day`, { startDay: '2026-03-03' }], ['POST', `/company/${id}/pause`], ['POST', `/company/${id}/go-on`, { hold: 'paused' }],
        ['PUT', `/company/${id}/switches/corrections`, { gear: 'off' }], ['PUT', `/company/${id}/answers/day-ends`, { answer: '3', about: null }], ['PUT', `/company/${id}/lines`, { lines: [{ line: 'cash', account: null, taxCode: null }] }],
        ['POST', `/company/${id}/files`, { month: '2026-03' }], ['POST', `/files/${file}/handed`],
        ['POST', `/company/${id}/seen`, { rows: [{ connectionId: shop.s.connectionId, tableName: shop.s.t('tickets'), rowKey: '1', seen: '0'.repeat(64) }] }], ['POST', `/company/${id}/not-seen`, { ids: ['x'] }],
        ['POST', `/entries/${entry}/send`, { seen: '0'.repeat(64) }], ['POST', `/entries/${entry}/leave-out`, { reason: 'x' }], ['POST', `/entries/${entry}/without`, { rows: [{ connectionId: shop.s.connectionId, tableName: shop.s.t('tickets'), rowKey: '1' }], reason: 'x' }],
        ['POST', `/entries/${entry}/seen`, { seen: 'changed:0' }],
        ...['put-back', 'real-sale', 'collective-contact', 'same', 'look-again'].map((path): ['POST', string] => ['POST', `/entries/${entry}/${path}`]),
      ];
      // Whoever compares the month leaves what it came to on the start page: nothing else changes by looking.
      await call(shop, 'owner', 'GET', reads[2]!);
      const before = JSON.stringify([await shop.sends(), (await call(shop, 'owner', 'GET', '')).json()]);
      const wrong: string[] = [];
      const want = (who: string, what: string, got: number, should: number) => void (got === should || wrong.push(`${who} ${what}: ${String(got)}, not ${String(should)}`));
      for (const who of ['looker', 'nobody', 'onlymanage']) {
        const reader = who === 'looker';
        for (const path of reads) want(who, `GET ${path}`, (await call(shop, who, 'GET', path)).statusCode, reader ? 200 : 404);
        for (const [method, path, body] of writes) want(who, `${method} ${path}`, (await call(shop, who, method, path, body)).statusCode, reader ? 403 : 404);
      }
      for (const path of reads) want('no session', `GET ${path}`, (await shop.s.app.inject({ method: 'GET', url: `/api/v1/books${path}` })).statusCode, 401);
      for (const [method, path, body] of writes) want('no session', `${method} ${path}`, (await shop.s.app.inject({ method, url: `/api/v1/books${path}`, ...(body === undefined ? {} : { payload: body as never }) })).statusCode, 401);
      expect(JSON.stringify([await shop.sends(), (await call(shop, 'owner', 'GET', '')).json()])).toBe(before);
      want('keeper', 'handed', (await call(shop, 'keeper', 'POST', `/files/${file}/handed`)).statusCode, 200);
      // Every way there is, so none is left out of the lists above.
      const doors = Object.entries((JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../openapi.json', import.meta.url), 'utf8')) as { paths: Record<string, Record<string, unknown>> }).paths).filter(([path]) => /\/books(\/|$)/.test(path)).flatMap(([path, of]) => Object.keys(of).map((method) => `${method} ${path}`));
      expect({ wrong, doors: doors.length }).toEqual({ wrong: [], doors: reads.length + writes.length + 3 });
    }, { byFile: true }));

    // ─── Customers in a file ───────────────────────────────────────────────

    it('nothing of a customer reaches a format that named nothing, nor the file, by any kind of entry', billing(async (shop, bill) => {
      const handed: string[] = [];
      const inner = demoAccountingFile.build.bind(demoAccountingFile);
      const build = vi.spyOn(demoAccountingFile, 'build').mockImplementation((input: AccountingFileInput) => {
        handed.push(JSON.stringify(input));
        return inner(input);
      });
      try {
        const [one, two, three] = [await bill('A-1', '2026-03-03'), await bill('A-2', '2026-03-04'), await bill('A-3', '2026-03-05')];
        const payment = await shop.put('bill_payments', { document_id: one, amount: '119.00', method: 'cash', paid_on: '2026-03-06' });
        await shop.set('bill_payments', payment, { given_back: '19.00' });
        await shop.put('bill_credits', { document_id: two, number: 'C-1', issued_on: '2026-03-07', amount: '11.90' });
        await shop.put('bill_payments', { document_id: three, amount: '-5.00', method: 'cash', paid_on: '2026-03-06' });
        await shop.at('2026-03-08T10:00:00Z');
        await days(shop, '2026-03-09', 24);
        const res = await call(shop, 'owner', 'POST', `/company/${shop.channel.id}/files`, { month: '2026-03' });
        expect(res.statusCode, res.body).toBe(200);
        const bodies = await Promise.all((res.json() as { files: string[] }).files.map(async (file) => (await call(shop, 'owner', 'GET', `/files/${file}`)).body));
        const kinds = new Set(handed.flatMap((text) => (JSON.parse(text) as { documents: { kind: string }[] }).documents.map((document) => document.kind)));
        expect([...kinds].sort()).toEqual(['credit', 'invoice', 'payment', 'refund']);
        expect([...handed, ...bodies].filter((text) => /Zebrafink|Quaste|Hollerbusch|Kappelsund|24999|DE999000111/i.test(text))).toEqual([]);
      } finally {
        build.mockRestore();
      }
    }, true));
  });
}
