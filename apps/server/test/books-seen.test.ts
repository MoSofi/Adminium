// SPDX-License-Identifier: MIT
/**
 * What a person sees to by hand: it leaves the lists without a word being
 * hidden, never goes to the books a second time, comes back when its figures
 * change, and can be taken back.
 */
import { outsideSendsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';

import type { ProvedRow } from '../src/books/sources.js';
import { BILLER, INVOICES_ADD_ON, openShop, paidOnline, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

const MARCH = { from: '2026-03-01', to: '2026-03-31' };
const paid = (order_id: number | null, amount: string, paid_at: string | null, more: Record<string, unknown> = {}) => ({ order_id, method: 'cash', amount, took: amount, paid_at, ...more });
const days = async (shop: Shop, from: string, count: number): Promise<void> => {
  for (let i = 0; i < count; i += 1) {
    const day = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    for (const hour of ['03:10', '12:00']) await shop.at(`${day}T${hour}:00Z`);
  }
};
const call = (shop: Shop, method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown) => shop.s.send('owner', method, `/api/v1/books/company/${shop.channel.id}${path}`, body);
type Answer = { equal: boolean; say: string; undated: { count: number; seen: number; more: boolean }; apps: Record<'differ' | 'waiting' | 'apart' | 'tried' | 'open' | 'seen' | 'real', (ProvedRow & { id: string; by: string; note: string | null; say: string })[]>[] };
const proof = async (shop: Shop): Promise<Answer> => {
  const res = await call(shop, 'GET', '/proof?from=2026-03-01&to=2026-03-31');
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as Answer;
};
const LISTS = ['differ', 'waiting', 'apart', 'tried'] as const;
/** What stands in the lists, by name and reason. */
const listed = async (shop: Shop): Promise<string[]> => (await proof(shop)).apps.flatMap((app) => LISTS.flatMap((list) => app[list].map((one) => `${one.label}:${one.why}`))).sort();
const seenOf = async (shop: Shop): Promise<string[]> => (await proof(shop)).apps.flatMap((app) => app.seen.map((one) => `${one.label}:${one.why}`)).sort();
const undated = async (shop: Shop) => {
  const res = await call(shop, 'GET', '/undated');
  expect(res.statusCode, res.body).toBe(200);
  const { apps } = res.json() as { apps: Record<'rows' | 'seen' | 'real', (ProvedRow & { id: string })[]>[] };
  return { rows: apps.flatMap((one) => one.rows), seen: apps.flatMap((one) => one.seen), real: apps.flatMap((one) => one.real) };
};
const wish = (rows: readonly ProvedRow[]) => rows.map(({ connectionId, tableName, rowKey, seen }) => ({ connectionId, tableName, rowKey, seen }));
const rowsOf = async (shop: Shop): Promise<ProvedRow[]> => (await proof(shop)).apps.flatMap((app) => LISTS.flatMap((list) => app[list]));
const press = async (shop: Shop, rows: readonly ProvedRow[], span: typeof MARCH | null = MARCH) => call(shop, 'POST', '/seen', { span, rows: wish(rows), note: 'By hand' });
const see = async (shop: Shop, span: typeof MARCH | null = MARCH): Promise<void> => {
  const res = await press(shop, span === null ? (await undated(shop)).rows : await rowsOf(shop), span);
  expect(res.statusCode, res.body).toBe(200);
};
const takeBack = async (shop: Shop, ids: readonly string[]) => call(shop, 'POST', '/not-seen', { ids });
const why = (res: { json(): unknown }): string => (res.json() as { error: { details: { reason: string } } }).error.details.reason;
const remove = async (shop: Shop, ref: string, id: number) => sql`delete from ${sql.table(shop.s.t(ref))} where id = ${id}`.execute((await shop.s.manager.data(shop.s.connectionId)).db);

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`seen to by hand, on ${dialect}`, () => {
    const using = (run: (shop: Shop) => Promise<void>, more: { byFile?: boolean; corrections?: 'self' | 'off'; start?: string } = {}) => async () => {
      const shop = await openShop(dialect, more.start ?? '2026-03-02', undefined, more.byFile === true ? { byFile: true } : {});
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear(`days:${shop.place}`, 'self');
        await shop.gear('corrections', more.corrections ?? 'self');
        await run(shop);
      } finally {
        await shop.close();
      }
    };
    const ticket = async (shop: Shop, number: string, at: string | null, more: Record<string, unknown> = {}) => {
      const key = await shop.put('tickets', { number, status: 'paid', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', books_rate: '19', closed_at: at, ...more });
      return { key, payment: await shop.put('till_payments', paid(key, '11.90', at)) };
    };
    const raise = async (shop: Shop, { key, payment }: { key: number; payment: number }, net: string, tax: string, total: string) => {
      await shop.set('tickets', key, { net, tax, total, paid: total });
      await shop.set('till_payments', payment, { amount: total, took: total });
    };
    const tried = async (shop: Shop, number = 'TRY', at = '2026-03-02T12:00:00.000Z') => {
      const order = await shop.put('orders', { number, status: 'paying', net: '100.00', tax: '19.00', total: '119.00', paid: '119.00', books_rate: '19' });
      await paidOnline(shop, { orders: 'orders', order, payments: 'shop_payments' }, { amount: '119.00', paid_at: at }, 'test');
      await shop.set('orders', order, { status: 'paid', paid_at: at });
      return order;
    };

    it('a change that was entered by hand never goes by itself, also once corrections are on; only what changes after it does', using(async (shop) => {
      const one = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await raise(shop, one, '20.00', '3.80', '23.80');
      await days(shop, '2026-03-04', 1);
      expect(await listed(shop)).toEqual(['T1:corrections-off']);
      const day = (await shop.day('2026-03-02'))!;
      await outsideSendsRepo(shop.s.meta).looked(day.id, 'app', Date.now());
      await see(shop);
      expect((await shop.sends()).find((send) => send.id === day.id)!.drift).toBeNull();
      const after = await proof(shop);
      expect({ equal: after.equal, say: after.say }).toEqual({ equal: true, say: 'Equal. One line of it was seen to by hand.' });
      expect(after.apps[0]!.seen).toMatchObject([{ label: 'T1', by: 'Owner', note: 'By hand', why: 'corrections-off', figures: { 'm.cash': 1190, 'sales.1900': [1000, 190] } }]);

      await shop.gear('corrections', 'self');
      await days(shop, '2026-03-05', 2);
      expect([await shop.allBooked(), await listed(shop)]).toEqual([{ 'm.cash': 1190, 'sales.1900': [1000, 190] }, []]);
      await raise(shop, one, '25.00', '4.75', '29.75');
      await days(shop, '2026-03-07', 2);
      expect([await shop.allBooked(), await listed(shop), (await proof(shop)).equal]).toEqual([{ 'm.cash': 1785, 'sales.1900': [1500, 285] }, [], true]);
    }, { corrections: 'off' }));

    it('another figure is another line: it stands there again, and the yes to the old one is refused', using(async (shop) => {
      const one = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await raise(shop, one, '20.00', '3.80', '23.80');
      const before = await rowsOf(shop);
      await raise(shop, one, '30.00', '5.70', '35.70');
      const refused = await press(shop, before);
      expect([refused.statusCode, why(refused), await seenOf(shop)]).toEqual([409, 'changed', []]);
      const both = await Promise.all([press(shop, await rowsOf(shop)), press(shop, await rowsOf(shop))]);
      expect(both.map((res) => res.statusCode)).toEqual([200, 200]);
      expect([await listed(shop), await seenOf(shop)]).toEqual([[], ['T1:corrections-off']]);
      await raise(shop, one, '10.00', '1.90', '11.90');
      expect((await rowsOf(shop)).map((row) => row.figures)).toEqual([{ 'm.cash': -2380, 'sales.1900': [-2000, -380] }]);
      await see(shop);
      expect([await listed(shop), await seenOf(shop)]).toEqual([[], ['T1:corrections-off', 'T1:corrections-off']]);
      // Back to a figure it had before: the third time is as good as the first.
      await raise(shop, one, '30.00', '5.70', '35.70');
      await see(shop);
      expect([await listed(shop), (await seenOf(shop)).length]).toEqual([[], 3]);
    }, { corrections: 'off' }));

    it('taken back, it stands there again, and goes by itself where it can', using(async (shop) => {
      const one = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await raise(shop, one, '20.00', '3.80', '23.80');
      await see(shop);
      const { id } = (await proof(shop)).apps[0]!.seen[0]!;
      expect((await takeBack(shop, [id])).statusCode).toBe(200);
      expect([await listed(shop), await seenOf(shop)]).toEqual([['T1:corrections-off'], []]);
      expect(why(await takeBack(shop, [id]))).toBe('changed');
      await shop.gear('corrections', 'self');
      await days(shop, '2026-03-04', 2);
      expect([await shop.allBooked(), await listed(shop)]).toEqual([{ 'm.cash': 2380, 'sales.1900': [2000, 380] }, []]);
    }, { corrections: 'off' }));

    it('nobody sees to what goes by itself or waits for a yes', using(async (shop) => {
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await shop.at('2026-03-02T13:00:00Z');
      expect(await listed(shop)).toEqual(['T1:day-not-over']);
      const res = await press(shop, await rowsOf(shop));
      expect([res.statusCode, why(res)]).toEqual([409, 'goes-by-itself']);
    }));

    it('a sale that is gone is closed for good', using(async (shop) => {
      const gone = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await ticket(shop, 'T2', '2026-03-02T13:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await remove(shop, 'till_payments', gone.payment);
      await remove(shop, 'tickets', gone.key);
      expect((await listed(shop)).map((one) => one.split(':')[1])).toEqual(['row-gone']);
      const day = (await shop.day('2026-03-02'))!;
      expect(await shop.sources.changedHere!(shop.channel, day)).toBe(true);
      await see(shop);
      expect([await listed(shop), (await proof(shop)).equal, await shop.sources.changedHere!(shop.channel, day)]).toEqual([[], true, false]);
      await days(shop, '2026-03-04', 2);
      expect([await listed(shop), await shop.allBooked()]).toEqual([[], { 'm.cash': 2380, 'sales.1900': [2000, 380] }]);
    }));

    it('what lacks its day is named once beside the months; seen to, it does not go when the day is entered later', using(async (shop) => {
      const visit = await shop.put('visits', { number: 'V1', status: 'done', total: '40.00', paid: '40.00' });
      const payment = await shop.put('desk_payments', paid(visit, '40.00', null));
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      const before = await proof(shop);
      expect([before.equal, await listed(shop), before.undated, before.say]).toEqual([false, [], { count: 1, seen: 0, more: false }, 'Equal: the books hold everything that the app says. One line has no date. It stands beside the months.']);
      expect((await undated(shop)).rows).toMatchObject([{ label: 'V1', why: 'incomplete', day: null, figures: { 'm.cash': 4000, memberships: [3361, 639] } }]);
      await see(shop, null);
      const seen = await proof(shop);
      expect([seen.equal, seen.undated, seen.say]).toEqual([true, { count: 0, seen: 1, more: false }, 'Equal. One line of it was seen to by hand.']);
      await shop.set('visits', visit, { done_at: '2026-03-04T10:00:00.000Z' });
      await shop.set('desk_payments', payment, { paid_at: '2026-03-04T10:00:00.000Z' });
      await days(shop, '2026-03-05', 2);
      expect([await shop.allBooked(), await listed(shop)]).toEqual([{ 'm.cash': 1190, 'sales.1900': [1000, 190] }, []]);
      const { id } = (await undated(shop)).seen[0]!;
      expect((await takeBack(shop, [id])).statusCode).toBe(200);
      for (let turn = 0; turn < 8; turn += 1) await shop.at(new Date(Date.parse('2026-03-06T13:00:00Z') + turn * 600_000).toISOString());
      await days(shop, '2026-03-07', 1);
      expect([(await shop.allBooked())['m.cash'], await listed(shop), (await undated(shop)).rows]).toEqual([5190, [], []]);
    }));

    it('more without a day than one list holds: the newest are named, it says that there are more, and it is never equal', using(async (shop) => {
      const { db } = await shop.s.manager.data(shop.s.connectionId);
      const visits = sql.table(shop.s.t('visits'));
      const more = async (rows: number, total: string): Promise<void> => {
        await sql`insert into ${visits} (number, status, total, paid, due) values ('X', 'done', ${total}, 0, 0)`.execute(db);
        for (let have = 1; have < rows; have *= 2) await sql`insert into ${visits} (number, status, total, paid, due) select number, status, total, paid, due from ${visits} order by id desc limit ${sql.lit(Math.min(have, rows - have))}`.execute(db);
      };
      await shop.put('visits', { number: 'FIRST', status: 'done', total: '80.00', paid: '0.00' });
      // Newer ones that come to nothing fill the first look, and hide none behind them.
      await more(520, '0');
      expect((await undated(shop)).rows.map((one) => one.label)).toEqual(['FIRST']);
      await more(520, '1');
      const answer = await proof(shop);
      expect([answer.equal, answer.undated, answer.say]).toEqual([false, { count: 500, seen: 0, more: true }, 'Equal: the books hold everything that the app says. More than 500 lines have no date. The newest of them stand beside the months.']);
      expect((await undated(shop)).rows.length).toBe(100);
    }));

    it('a payment that names no order: named in its month; seen to, and linked later, it counts as entered', using(async (shop) => {
      const loose = await shop.put('till_payments', paid(null, '11.90', '2026-03-02T12:00:00.000Z'));
      const lost = await shop.put('till_payments', paid(null, '5.00', null));
      await days(shop, '2026-03-03', 1);
      expect([await listed(shop), (await undated(shop)).rows.map((one) => [one.rowKey, one.why, one.figures])]).toEqual([[`${String(loose)}:no-order`], [[String(lost), 'no-order', { 'm.cash': 500 }]]]);
      await see(shop);
      await see(shop, null);
      expect([await listed(shop), await seenOf(shop), (await undated(shop)).rows]).toEqual([[], [`${String(loose)}:no-order`], []]);
      const key = await shop.put('tickets', { number: 'T1', status: 'paid', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', books_rate: '19', closed_at: '2026-03-03T14:00:00.000Z' });
      await shop.set('till_payments', loose, { order_id: key });
      await days(shop, '2026-03-04', 2);
      const booked = await shop.allBooked();
      expect([booked['m.cash'], booked['sales.1900'], (await listed(shop)).filter((one) => !one.startsWith('T1'))]).toEqual([undefined, [1000, 190], []]);
    }));

    it('a drawer without its day is named, and closed by hand', using(async (shop) => {
      const shift = await shop.put('shifts', { over_short: '-5.50' });
      await days(shop, '2026-03-03', 1);
      expect((await undated(shop)).rows).toMatchObject([{ rowKey: String(shift), why: 'incomplete', figures: { 'm.cash': -550 } }]);
      await see(shop, null);
      await shop.set('shifts', shift, { ended_at: '2026-03-03T22:00:00.000Z' });
      await days(shop, '2026-03-04', 2);
      expect([(await shop.allBooked())['m.cash'], await listed(shop), (await undated(shop)).rows]).toEqual([undefined, [], []]);
    }));

    it('what somebody left out is no longer missing once it is seen to, also beside the file', using(async (shop) => {
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await ticket(shop, 'T2', '2026-03-03T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      const day = (await shop.day('2026-03-02'))!;
      expect((await shop.s.send('owner', 'POST', `/api/v1/books/entries/${day.id}/leave-out`, { reason: 'Booked by hand' })).statusCode).toBe(200);
      await days(shop, '2026-03-04', 28);
      await shop.at('2026-04-01T10:00:00Z');
      const make = async () => (await call(shop, 'POST', '/files', { month: '2026-03' })).json() as { left: number; undated: number };
      const { left } = await make();
      expect([await listed(shop), left]).toEqual([['T1:left-out'], 1]);
      await see(shop);
      expect([await listed(shop), await make()]).toMatchObject([[], { left: 0, undated: 0 }]);
    }, { byFile: true }));

    it('a file holds its month when what was changed since goes with a day of the next', using(async (shop) => {
      const one = await ticket(shop, 'T1', '2026-03-30T12:00:00.000Z');
      await days(shop, '2026-03-31', 2);
      const made = (await call(shop, 'POST', '/files', { month: '2026-03' })).json() as { files: string[]; left: number };
      expect([made.files.length, made.left]).toEqual([1, 0]);
      expect((await shop.s.send('owner', 'POST', `/api/v1/books/files/${made.files[0]!}/handed`)).statusCode).toBe(200);
      await raise(shop, one, '20.00', '3.80', '23.80');
      expect(await listed(shop)).toEqual(['T1:next-day']);
      const again = await call(shop, 'POST', '/files', { month: '2026-03' });
      expect([why(again), (again.json() as { error: { details: { left: number } } }).error.details.left]).toEqual(['nothing-to-write', 0]);
    }, { byFile: true, start: '2026-03-29' }));

    it('days in another currency than the rows have now are named, and closed by hand', using(async (shop) => {
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await shop.s.meta.db.updateTable('adminium_connections').set({ currency: 'USD' }).where('id', '=', shop.s.connectionId).execute();
      expect(await listed(shop)).toEqual(['T1:other-currency']);
      await see(shop);
      expect([await listed(shop), await seenOf(shop)]).toEqual([[], ['T1:other-currency']]);
    }));

    // ─── "This was a real sale" ────────────────────────────────────────────

    const real = async (shop: Shop): Promise<void> => {
      const entry = (await shop.sends()).find((one) => one.code === 'test-payment')!;
      expect((await shop.s.send('owner', 'POST', `/api/v1/books/entries/${entry.id}/real-sale`)).statusCode).toBe(200);
    };
    it.each(['self', 'off'] as const)('"a real sale" can be taken back: before its day went it never goes, and after it the correction takes it out (corrections: %s)', (corrections) =>
      using(async (shop) => {
        await tried(shop);
        await days(shop, '2026-03-03', 1);
        await real(shop);
        const said = (await proof(shop)).apps[0]!.real;
        expect(said).toMatchObject([{ label: 'TRY', by: 'Owner', why: 'real-sale', figures: { 'sales.1900': [10_000, 1900] } }]);
        // At once: nothing had gone.
        expect((await takeBack(shop, [said[0]!.id])).statusCode).toBe(200);
        for (let turn = 0; turn < 8; turn += 1) await shop.at(new Date(Date.parse('2026-03-03T13:00:00Z') + turn * 600_000).toISOString());
        expect([await shop.allBooked(), await listed(shop)]).toEqual([{}, ['TRY:test-payment']]);
        // Said again, and gone.
        await real(shop);
        for (let turn = 0; turn < 8; turn += 1) await shop.at(new Date(Date.parse('2026-03-03T16:00:00Z') + turn * 600_000).toISOString());
        await days(shop, '2026-03-04', 1);
        expect(await shop.allBooked()).toEqual({ open: [-11_900, 0], 'sales.1900': [10_000, 1900] });
        expect((await takeBack(shop, [(await proof(shop)).apps[0]!.real[0]!.id])).statusCode).toBe(200);
        await days(shop, '2026-03-05', 2);
        if (corrections === 'self') {
          expect([await shop.allBooked(), await listed(shop)]).toEqual([{}, ['TRY:test-payment']]);
          // Whoever changes their mind once more can say so.
          await real(shop);
          await days(shop, '2026-03-07', 2);
          expect([await shop.allBooked(), await listed(shop)]).toEqual([{ open: [-11_900, 0], 'sales.1900': [10_000, 1900] }, []]);
          return;
        }
        expect(await listed(shop)).toEqual(['TRY:corrections-off', 'TRY:test-payment']);
        await see(shop);
        expect([await listed(shop), (await proof(shop)).equal]).toEqual([[], true]);
      }, { corrections })());

    it('only a try, seen to: real money for it later makes it a sale all the same', using(async (shop) => {
      const order = await tried(shop);
      await days(shop, '2026-03-03', 1);
      await see(shop);
      await paidOnline(shop, { orders: 'orders', order, payments: 'shop_payments' }, { amount: '119.00', paid_at: '2026-03-03T14:00:00.000Z' });
      await days(shop, '2026-03-04', 2);
      expect([await shop.allBooked(), await listed(shop)]).toEqual([{ 'm.online:stripe': 11_900, 'sales.1900': [10_000, 1900] }, []]);
    }));

    // ─── What was given back another way ───────────────────────────────────

    it.each([['cash', -1000], ['gift_card', undefined]] as const)('a ticket on a gift card, partly given back as %s and then voided', (method, cash) =>
      using(async (shop) => {
        const order = await shop.put('tickets', { number: 'T1', status: 'open', net: '25.21', tax: '4.79', total: '30.00', paid: '30.00', books_rate: '19' });
        const payment = await shop.put('till_payments', paid(order, '30.00', '2026-03-02T11:00:00.000Z', { method: 'gift_card' }));
        await days(shop, '2026-03-03', 1);
        await shop.put('till_refunds', { payment_id: payment, method, amount: '10.00', tax: '1.60', made_at: '2026-03-03T13:00:00.000Z' });
        await days(shop, '2026-03-04', 1);
        await shop.set('tickets', order, { status: 'void' });
        await days(shop, '2026-03-05', 3);
        const booked = await shop.allBooked();
        expect([booked['m.cash'], booked['m.cards'], (await proof(shop)).apps[0]!.open.map((one) => one.figures)]).toEqual([cash, undefined, cash === undefined ? [] : [{ open: [-1000, 0] }]]);
      })());

    // ─── Invoices ──────────────────────────────────────────────────────────

    const billing = (run: (shop: Shop, bill: (number: string, day: string | null, status?: string) => Promise<number>) => Promise<void>) => async () => {
      const shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()] });
      try {
        const client = await shop.put('clients', { company: 'Zebrafink GmbH', address: 'Hollerbuschweg 77' });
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

    it('money for an invoice that was never sent goes once the invoice is sent, or never once it is seen to', billing(async (shop, bill) => {
      const [one, two] = [await bill('A-1', '2026-03-02', 'draft'), await bill('A-2', '2026-03-02', 'draft')];
      for (const key of [one, two]) await shop.put('bill_payments', { document_id: key, amount: '119.00', method: 'cash', paid_on: '2026-03-03' });
      await days(shop, '2026-03-04', 1);
      expect(await listed(shop)).toEqual(['A-1:not-sent', 'A-2:not-sent']);
      expect((await press(shop, (await rowsOf(shop)).filter((row) => row.label === 'A-1'))).statusCode).toBe(200);
      await shop.set('bills', one, { status: 'sent' });
      await shop.set('bills', two, { status: 'sent' });
      await days(shop, '2026-03-05', 2);
      const sent = (await shop.sends()).filter((send) => send.state === 'sent').map((send) => `${send.kind} ${String(send.total)}`).sort();
      expect([sent, await listed(shop), await seenOf(shop)]).toEqual([['invoice 11900', 'invoice 11900', 'payment 11900'], [], ['A-1:not-sent']]);
    }));

    it('an invoice without its day that was entered by hand does not go when the day comes, and is named when it is changed', billing(async (shop, bill) => {
      const key = await bill('A-1', null);
      await days(shop, '2026-03-03', 1);
      await see(shop, null);
      await shop.set('bills', key, { issued_on: '2026-03-03', due_on: '2026-03-03' });
      await days(shop, '2026-03-04', 2);
      expect([(await shop.sends()).length, await listed(shop), await seenOf(shop)]).toEqual([0, [], ['A-1:incomplete']]);
      await sql`update ${sql.table(shop.s.t('bills'))} set net = 200, tax = 38, total = 238 where id = ${key}`.execute((await shop.s.manager.data(shop.s.connectionId)).db);
      await sql`update ${sql.table(shop.s.t('bill_lines'))} set net = 200, tax = 38 where document_id = ${key}`.execute((await shop.s.manager.data(shop.s.connectionId)).db);
      expect(await listed(shop)).toEqual(['A-1:by-hand']);
      await see(shop);
      expect([await listed(shop), (await shop.sends()).length]).toEqual([[], 0]);
    }));

    it('an invoice that was changed after it went: closed by hand, back with the next change', billing(async (shop, bill) => {
      const key = await bill('A-1', '2026-03-02');
      await days(shop, '2026-03-03', 1);
      const change = async (net: number, tax: number) => {
        const { db } = await shop.s.manager.data(shop.s.connectionId);
        await sql`update ${sql.table(shop.s.t('bills'))} set net = ${net}, tax = ${tax}, total = ${net + tax} where id = ${key}`.execute(db);
        await sql`update ${sql.table(shop.s.t('bill_lines'))} set net = ${net}, tax = ${tax} where document_id = ${key}`.execute(db);
      };
      await change(200, 38);
      expect((await rowsOf(shop)).map((row) => [row.why, row.figures])).toEqual([['changed', { invoice: [10_000, 1900] }]]);
      await see(shop);
      expect([await listed(shop), await seenOf(shop)]).toEqual([[], ['A-1:changed']]);
      await change(300, 57);
      expect((await rowsOf(shop)).map((row) => row.figures)).toEqual([{ invoice: [20_000, 3800] }]);
    }));
  });
}
