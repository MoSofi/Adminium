// SPDX-License-Identifier: MIT
/**
 * Money with a day from before the books began is never booked by itself. What
 * stood there at the start is written down; what is not the same since is
 * named, until somebody puts its day right or says that they saw to it. And
 * money of today goes as ever, whatever its number was before.
 */
import { createHash } from 'node:crypto';

import type { BooksSeen } from '@adminium/meta';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';

import { noLists, put } from '../src/books/takings/seen.js';
import { BILLER, INVOICES_ADD_ON, openShop, paidOnline, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

const MARCH = { from: '2026-03-01', to: '2026-03-31' };
const EQUAL = { equal: true, waiting: 0, differ: [] };
const isoDays = (from: string, count: number): string[] => Array.from({ length: count }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
const drop = async (shop: Shop, ref: string, key: number): Promise<string> => {
  const res = await shop.s.send('owner', 'DELETE', `/api/v1/data/${shop.s.connectionId}/${shop.s.t(ref)}/${String(key)}`);
  expect(res.statusCode, res.body).toBeLessThan(300);
  return String((res.json() as { undoToken?: string }).undoToken);
};
const undo = async (shop: Shop, token: string): Promise<void> => expect((await shop.s.send('owner', 'POST', `/api/v1/data/undo/${token}`, {})).statusCode).toBeLessThan(300);
const proofOf = async (shop: Shop, of?: 'invoices') => {
  const all = await shop.sources.proof!(shop.channel, MARCH);
  const proof = of === undefined ? all[0]! : all.find((one) => one.of === of)!;
  // The page says the same as the check, and opens whatever stands beside what.
  const page = (await pageOf(shop)).apps.find((one) => one.of === proof.of)!;
  expect([page.equal, page.differ.map((one) => one.seen).sort(), page.whole.differ.count]).toEqual([proof.equal, proof.differ.map((one) => one.seen).sort().slice(0, 100), proof.differ.length]);
  return { equal: proof.equal, waiting: proof.waiting.length, differ: proof.differ.map((one) => `${one.label} ${one.why} ${JSON.stringify(one.figures)}`).sort() };
};
interface Page {
  equal: boolean;
  apps: { of: string; equal: boolean; whole: { differ: { count: number; sums: { figures: Record<string, unknown> }[] } }; differ: { label: string; why: string; say: string; seen: string; connectionId: string; tableName: string; rowKey: string }[] }[];
}
const pageOf = async (shop: Shop): Promise<Page> => {
  const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=${MARCH.from}&to=${MARCH.to}`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as Page;
};
const seeTo = async (shop: Shop): Promise<void> => {
  const page = await pageOf(shop);
  expect(page.equal).toBe(false);
  const rows = page.apps.flatMap((app) => app.differ).map(({ connectionId, tableName, rowKey, seen }) => ({ connectionId, tableName, rowKey, seen }));
  const saw = await shop.s.send('owner', 'POST', `/api/v1/books/company/${shop.channel.id}/seen`, { span: MARCH, rows, note: 'It is there' });
  expect(saw.statusCode, saw.body).toBeLessThan(300);
};
/** Books that began before old payments were written down. */
const withoutList = async (shop: Shop): Promise<void> => {
  const { db } = shop.s.meta;
  await sql`delete from adminium_outside_parts where aspect = 'had'`.execute(db);
  await sql`delete from adminium_outside_sends where kind = 'listed'`.execute(db);
};

it('a line that was seen to while its sum was written as one number stays seen to, and shows the sum', () => {
  const said = { connectionId: 'c', tableName: 'payments', rowKey: '7', label: 'one', currency: 'EUR', why: 'before-start' as const };
  const row = { ...said, figures: { payment: [700, 0] as [number, number] }, entry: null, day: '2026-02-27', byHand: { owner: null, parts: [{ row: 'payment', key: '7', aspect: 'shop~order', figures: {} }] } };
  const old = createHash('sha256').update(JSON.stringify(['before-start', null, 'EUR', [['payment', 700]], [['payment', '7', 'shop~order', []]]])).digest('hex');
  const mark: BooksSeen = { ...said, id: 'm', nth: 0, place: 'shop', scope: 'month', owner: null, figures: { payment: 700 }, parts: null, seen: old, note: null, setBy: 'u', setName: 'Ben', setAt: 1 };
  const lists = noLists();
  put(lists, row, [mark]);
  expect([lists.differ, lists.seen.map((one) => one.figures)]).toEqual([[], [{ payment: [700, 0] }]]);
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an order's money from before the books, on ${dialect}`, () => {
    const OLD = '2026-02-27T10:00:00.000Z';
    const paid = (order_id: number, amount: string, paid_at = OLD, more: Record<string, unknown> = {}) => ({ order_id, method: 'cash', amount, took: amount, paid_at, ...more });
    const order = (number: string, more: Record<string, unknown> = {}) => ({ number, status: 'paying', net: '10.00', tax: '1.90', total: '11.90', paid: '0.00', books_rate: '19', ...more });
    const done = (number: string) => order(number, { status: 'shipped', paid: '11.90', paid_at: OLD });
    const visit = (number: string, more: Record<string, unknown> = {}) => ({ number, status: 'booked', total: '40.00', paid: '20.00', ...more });
    const using = (run: (shop: Shop) => Promise<void>) => async () => {
      const shop = await openShop(dialect, '2026-03-02');
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear('corrections', 'self');
        await run(shop);
      } finally {
        await shop.close();
      }
    };
    const days = async (shop: Shop, from: string, count: number): Promise<void> => {
      for (const day of isoDays(from, count)) for (const hour of ['03:10', '12:00']) await shop.at(`${day}T${hour}:00Z`);
    };
    const begin = async (shop: Shop): Promise<void> => {
      await shop.gear(`days:${shop.place}`, 'self');
      await shop.at('2026-03-02T10:00:00Z');
      await days(shop, '2026-03-03', 1);
      expect(await shop.allBooked()).toEqual({});
      expect(await proofOf(shop)).toEqual(EQUAL);
    };

    it('names a gift card taken at the counter with the day of its order, and books it once its day is right', using(async (shop) => {
      const counter = await shop.put('pickups', { number: 'counter', status: 'placed', net: '10.00', tax: '1.90', total: '11.90', paid: '0.00', tax_rate: '19' });
      await begin(shop);
      const card = await shop.put('kitchen_payments', paid(counter, '11.90', OLD, { method: 'gift_card' }));
      await shop.set('pickups', counter, { status: 'picked_up', paid: '11.90', picked_up_at: '2026-03-03T13:00:00.000Z' });
      await days(shop, '2026-03-04', 2);
      expect((await shop.allBooked())['m.cards']).toBeUndefined();
      const page = await pageOf(shop);
      expect(page.equal).toBe(false);
      const its = page.apps[0]!.differ.find((one) => one.why === 'before-start')!;
      expect([its.label, its.tableName, its.rowKey]).toEqual(['counter', shop.s.t('kitchen_payments'), String(card)]);
      expect(its.say).toContain('put in the day it came');
      expect((await proofOf(shop)).differ).toContain('counter before-start {"payment":[1190,0]}');

      await shop.set('kitchen_payments', card, { paid_at: '2026-03-03T13:00:00.000Z' });
      await days(shop, '2026-03-06', 2);
      const booked = await shop.allBooked();
      expect(booked['m.cards']).toBe(1190);
      expect(await proofOf(shop)).toEqual(EQUAL);
      await days(shop, '2026-03-08', 1);
      expect(await shop.allBooked()).toEqual(booked);
    }));

    it('goes as well once its day is right where somebody had seen to it', using(async (shop) => {
      const one = await shop.put('visits', visit('one', { paid: '0.00' }));
      await begin(shop);
      const its = await shop.put('desk_payments', paid(one, '7.00'));
      await days(shop, '2026-03-04', 1);
      expect(await proofOf(shop)).toEqual({ equal: false, waiting: 0, differ: ['one before-start {"payment":[700,0]}'] });
      await seeTo(shop);
      expect(await proofOf(shop)).toEqual(EQUAL);
      // Another sum is another line, and it is the whole sum that is asked about.
      await shop.set('desk_payments', its, { amount: '8.00', took: '8.00' });
      expect(await proofOf(shop)).toEqual({ equal: false, waiting: 0, differ: ['one before-start {"payment":[800,0]}'] });
      await shop.set('desk_payments', its, { paid_at: '2026-03-04T13:00:00.000Z' });
      await days(shop, '2026-03-05', 2);
      expect((await shop.allBooked())['m.cash']).toBe(800);
      expect(await proofOf(shop)).toEqual(EQUAL);
    }));

    for (const first of ['old', 'new'] as const) it(`names a deposit that is entered anew, the ${first} one first, until somebody has seen to it`, using(async (shop) => {
      const one = await shop.put('visits', visit('one'));
      const its = await shop.put('desk_payments', paid(one, '20.00'));
      await shop.put('desk_payments', paid(await shop.put('visits', visit('other')), '20.00'));
      await begin(shop);
      if (first === 'old') await drop(shop, 'desk_payments', its);
      await shop.put('desk_payments', paid(one, '20.00', OLD, { method: 'card' }));
      await days(shop, '2026-03-04', 1);
      if (first === 'new') await drop(shop, 'desk_payments', its);
      await days(shop, '2026-03-05', 1);
      expect(await shop.allBooked()).toEqual({});
      expect(await proofOf(shop)).toEqual({ equal: false, waiting: 0, differ: ['one before-start {"payment":[2000,0]}', 'one not-as-then {"payment":[2000,0]}'] });
      await seeTo(shop);
      expect(await proofOf(shop)).toEqual(EQUAL);
      // The rest of it goes by itself, as ever.
      await shop.put('desk_payments', paid(one, '20.00', '2026-03-06T10:00:00.000Z'));
      await days(shop, '2026-03-07', 1);
      expect(await shop.allBooked()).toMatchObject({ 'm.cash': 2000 });
      expect(await proofOf(shop)).toEqual(EQUAL);
    }));

    it('names an old payment that is deleted and typed in with the day of today, which is booked', using(async (shop) => {
      const one = await shop.put('visits', visit('one'));
      const its = await shop.put('desk_payments', paid(one, '20.00'));
      await shop.put('desk_payments', paid(await shop.put('visits', visit('other')), '20.00'));
      await begin(shop);
      await drop(shop, 'desk_payments', its);
      await shop.put('desk_payments', paid(one, '20.00', '2026-03-04T10:00:00.000Z'));
      await days(shop, '2026-03-05', 1);
      expect((await shop.allBooked())['m.cash']).toBe(2000);
      const proof = await proofOf(shop);
      expect([proof.equal, proof.differ]).toEqual([false, ['one not-as-then {"payment":[2000,0]}']]);
      expect((await pageOf(shop)).apps[0]!.differ[0]!.say).toContain('may have that money twice');
      await seeTo(shop);
      expect(await proofOf(shop)).toEqual(EQUAL);
    }));

    it('books money of today though its number was that of an old payment', using(async (shop) => {
      const [one, other] = [await shop.put('visits', visit('one')), await shop.put('visits', visit('other', { paid: '0.00' }))];
      const its = await shop.put('desk_payments', paid(one, '20.00'));
      await begin(shop);
      await drop(shop, 'desk_payments', its);
      const next = await shop.put('desk_payments', paid(other, '9.00', '2026-03-04T10:00:00.000Z'));
      if (dialect === 'sqlite') expect(next).toBe(its);
      await days(shop, '2026-03-05', 1);
      expect((await shop.allBooked())['m.cash']).toBe(900);
      expect(await proofOf(shop)).toEqual({ equal: false, waiting: 0, differ: ['one not-as-then {"payment":[2000,0]}'] });
      await seeTo(shop);
      // The same number again, of another order, with an old day: it is another line.
      await drop(shop, 'desk_payments', next);
      await shop.put('desk_payments', paid(other, '20.00'));
      await days(shop, '2026-03-06', 2);
      expect((await proofOf(shop)).differ).toEqual(['other before-start {"payment":[2000,0]}']);
    }));

    it('names what is split, moved to another order, or given another old day', using(async (shop) => {
      const [split, from, to, dated] = [await shop.put('visits', visit('split')), await shop.put('visits', { ...visit('from'), status: 'done', paid: '40.00', done_at: OLD }), await shop.put('visits', visit('to', { paid: '0.00' })), await shop.put('visits', visit('dated'))];
      const [its, moves, day] = [await shop.put('desk_payments', paid(split, '20.00')), await shop.put('desk_payments', paid(from, '40.00')), await shop.put('desk_payments', paid(dated, '20.00'))];
      await begin(shop);
      await shop.set('desk_payments', its, { amount: '12.00', took: '12.00' });
      await shop.put('desk_payments', paid(split, '8.00', OLD, { method: 'card' }));
      await shop.set('desk_payments', moves, { order_id: to });
      // Into the month before.
      await shop.set('desk_payments', day, { paid_at: '2026-01-15T10:00:00.000Z' });
      await days(shop, '2026-03-04', 2);
      expect(await shop.allBooked()).toEqual({});
      expect(await proofOf(shop)).toEqual({
        equal: false,
        waiting: 0,
        differ: ['dated before-start {"payment":[2000,0]}', 'dated not-as-then {"payment":[2000,0]}', 'from not-as-then {"payment":[4000,0]}', 'split before-start {"payment":[1200,0]}', 'split before-start {"payment":[800,0]}', 'split not-as-then {"payment":[2000,0]}', 'to before-start {"payment":[4000,0]}'],
      });
      await seeTo(shop);
      expect(await proofOf(shop)).toEqual(EQUAL);
    }));

    it('names money of settled orders: come late, or given back anew', using(async (shop) => {
      const [late, back] = [await shop.put('orders', done('late')), await shop.put('orders', done('back'))];
      const its = await shop.put('shop_payments', paid(back, '11.90'));
      await shop.put('shop_payments', paid(late, '11.90'));
      const given = await shop.put('shop_refunds', { payment_id: its, method: 'cash', amount: '5.00', made_at: OLD });
      await shop.put('shop_refunds', { payment_id: its, method: 'cash', amount: '1.00', made_at: OLD });
      await begin(shop);
      await shop.put('shop_payments', paid(late, '3.00', OLD, { method: 'transfer' }));
      await drop(shop, 'shop_refunds', given);
      await shop.put('shop_refunds', { payment_id: its, method: 'card', amount: '5.00', made_at: OLD });
      await days(shop, '2026-03-04', 2);
      expect(await shop.allBooked()).toEqual({});
      expect((await proofOf(shop)).differ).toEqual(['back before-start {"refund":[500,0]}', 'back not-as-then {"refund":[500,0]}', 'late before-start {"payment":[300,0]}']);
    }));

    it('names an order with a deposit that is sold since with an old day, and what was paid with it', using(async (shop) => {
      const whole = await shop.put('orders', order('whole', { paid: '5.00' }));
      await shop.put('shop_payments', paid(whole, '5.00'));
      await begin(shop);
      await shop.put('shop_payments', paid(whole, '6.90', OLD, { method: 'transfer' }));
      await shop.set('orders', whole, { status: 'paid', paid: '11.90', paid_at: OLD });
      await days(shop, '2026-03-04', 2);
      expect(await shop.allBooked()).toEqual({});
      expect((await proofOf(shop)).differ).toEqual(['whole before-start {"payment":[690,0]}', 'whole before-start {"sales.1900":[1000,190]}']);
      await seeTo(shop);
      expect(await proofOf(shop)).toEqual(EQUAL);
    }));

    it('names every one of eighty that are brought in later, and an order that is taken out and brought in again', using(async (shop) => {
      const keys: number[] = [];
      for (let i = 0; i < 80; i += 1) keys.push(await shop.put('orders', done(`n${String(i).padStart(2, '0')}`)));
      const gone = await shop.put('visits', visit('gone'));
      const its = await shop.put('desk_payments', paid(gone, '20.00'));
      await begin(shop);
      for (const key of keys) await shop.put('shop_payments', paid(key, '11.90', OLD, { method: 'transfer' }));
      await drop(shop, 'desk_payments', its);
      await drop(shop, 'visits', gone);
      await shop.put('desk_payments', paid(await shop.put('visits', visit('again')), '20.00'));
      await days(shop, '2026-03-04', 2);
      expect((await shop.sends()).filter((one) => one.kind === 'takings')).toEqual([]);
      const { differ } = await proofOf(shop);
      expect(differ.filter((one) => one.startsWith('n') && one.endsWith('before-start {"payment":[1190,0]}'))).toHaveLength(80);
      // SQLite gives both their old numbers again: the same money of the same order, and nothing to say.
      const [back, was] = [expect.stringMatching(/^again before-start/), expect.stringMatching(/not-as-then \{"payment":\[2000,0\]\}$/)];
      expect(differ.filter((one) => !one.startsWith('n'))).toEqual(dialect === 'sqlite' ? [] : expect.arrayContaining([back, was]));
    }), 120_000);

    it('says nothing of what is as it was: brought back, a test payment, another clock, another method', using(async (shop) => {
      const [one, two] = [await shop.put('visits', visit('one')), await shop.put('visits', visit('two'))];
      const its = await shop.put('desk_payments', paid(one, '20.00'));
      // The last hour of a month.
      const night = await shop.put('desk_payments', paid(two, '20.00', '2026-01-31T23:30:00.000Z'));
      await begin(shop);
      await undo(shop, await drop(shop, 'desk_payments', its));
      await shop.set('desk_payments', night, { method: 'card' });
      const tried = await shop.put('orders', order('tried'));
      await paidOnline(shop, { orders: 'orders', order: tried, payments: 'shop_payments' }, { amount: '11.90', took: '11.90', paid_at: OLD }, 'test');
      await days(shop, '2026-03-04', 1);
      expect(await proofOf(shop)).toMatchObject({ equal: true, differ: [] });
      await shop.s.meta.db.updateTable('adminium_connections').set({ timezone: 'Europe/Berlin' }).where('id', '=', shop.s.connectionId).execute();
      await days(shop, '2026-03-05', 1);
      expect((await proofOf(shop)).differ).toEqual([]);
      expect(await shop.allBooked()).toEqual({});
    }));

    it('writes the list down at the next look for books that began without one, and names what comes after', using(async (shop) => {
      const [one, before] = [await shop.put('visits', visit('one')), await shop.put('visits', visit('before', { paid: '0.00' }))];
      const its = await shop.put('desk_payments', paid(one, '20.00'));
      await begin(shop);
      await withoutList(shop);
      await shop.put('desk_payments', paid(before, '6.00'));
      await days(shop, '2026-03-04', 1);
      // Typed in before the list was: nobody can tell.
      expect(await proofOf(shop)).toEqual(EQUAL);
      await shop.put('desk_payments', paid(before, '7.00'));
      await shop.set('desk_payments', its, { amount: '21.00', took: '21.00' });
      await days(shop, '2026-03-05', 1);
      expect(await shop.allBooked()).toEqual({});
      expect((await proofOf(shop)).differ).toEqual(['before before-start {"payment":[700,0]}', 'one before-start {"payment":[2100,0]}', 'one not-as-then {"payment":[2000,0]}']);
    }));

    it('says nothing of an old sale whose money comes after the start, however old it is', using(async (shop) => {
      const [far, near] = [await shop.put('orders', order('far', { status: 'shipped', paid_at: '2024-12-10T10:00:00.000Z' })), await shop.put('orders', order('near', { status: 'shipped', paid_at: '2026-01-10T10:00:00.000Z' }))];
      await begin(shop);
      for (const one of [far, near]) {
        await shop.put('shop_payments', paid(one, '11.90', '2026-03-03T13:00:00.000Z'));
        await shop.set('orders', one, { paid: '11.90' });
      }
      await days(shop, '2026-03-04', 2);
      expect((await shop.allBooked())['m.cash']).toBe(2380);
      expect(await proofOf(shop)).toEqual(EQUAL);
    }));

    it('shows nobody the list among the entries', using(async (shop) => {
      await shop.put('desk_payments', paid(await shop.put('visits', visit('one')), '20.00'));
      await begin(shop);
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/entries`);
      expect(res.body).not.toContain('-LIST-');
      const list = await sql<{ state: string }>`select distinct state from adminium_outside_sends where kind = 'listed'`.execute(shop.s.meta.db);
      expect(list.rows.map((one) => one.state)).toEqual(['left-out']);
    }));
  });

  describe.skipIf(!available)(`an invoice's money from before the books, on ${dialect}`, () => {
    const OLD = '2026-02-20';
    const paid = (document_id: number, amount: string, more: Record<string, unknown> = {}) => ({ document_id, amount, method: 'cash', paid_on: OLD, ...more });
    interface Bills {
      bill(number: string, day?: string): Promise<number>;
      begin(): Promise<void>;
    }
    const days = async (shop: Shop, from: string, count: number): Promise<void> => {
      for (const day of isoDays(from, count)) for (const time of ['10:00', '10:20', '12:00', '12:20']) await shop.at(`${day}T${time}:00Z`);
    };
    const using = (run: (shop: Shop, bills: Bills) => Promise<void>) => async () => {
      const shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()] });
      try {
        const client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE1' });
        await run(shop, {
          async bill(number, day = OLD) {
            const key = await shop.put('bills', { number, status: 'draft', issued_on: day, due_on: day, currency: 'EUR', client_id: client, net: '100.00', tax: '19.00', total: '119.00' });
            await shop.put('bill_lines', { document_id: key, net: '100.00', tax: '19.00', tax_rate: '19' });
            await shop.set('bills', key, { status: 'sent' });
            if (day < '2026-03-02') shop.s.books.demo!.type('acme', { kind: 'invoice', number, day, currency: 'EUR', total: 11_900, tax: 1900, party: 'Nordlicht GmbH' });
            return key;
          },
          async begin() {
            await shop.gear('invoices', 'self');
            await shop.gear('corrections', 'self');
            await days(shop, '2026-03-02', 1);
            expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
            await shop.at('2026-03-04T09:00:00Z');
          },
        });
      } finally {
        await shop.close();
      }
    };
    const went = async (shop: Shop) => (await shop.sends()).filter((one) => ['payment', 'refund', 'credit'].includes(one.kind)).map((one) => [one.kind, one.day, one.total, one.state]);
    const named = async (shop: Shop, ...lines: string[]): Promise<void> => {
      await days(shop, '2026-03-04', 2);
      expect(await went(shop)).toEqual([]);
      expect(await proofOf(shop, 'invoices')).toEqual({ equal: false, waiting: 0, differ: lines });
    };

    it('names a payment typed in with an old day, and books it once its day is right, seen to or not', using(async (shop, { bill, begin }) => {
      const [one, two] = [await bill('R-1'), await bill('R-2')];
      await begin();
      const first = await shop.put('bill_payments', paid(one, '119.00'));
      const second = await shop.put('bill_payments', paid(two, '30.00'));
      await named(shop, 'R-1 before-start {"payment":[11900,0]}', 'R-2 before-start {"payment":[3000,0]}');
      await shop.set('bill_payments', first, { paid_on: '2026-03-04' });
      await days(shop, '2026-03-06', 1);
      expect(await went(shop)).toEqual([['payment', '2026-03-04', 11_900, 'sent']]);
      expect((await proofOf(shop, 'invoices')).differ).toEqual(['R-2 before-start {"payment":[3000,0]}']);
      await seeTo(shop);
      expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
      await shop.set('bill_payments', second, { paid_on: '2026-03-05' });
      await days(shop, '2026-03-07', 1);
      expect(await went(shop)).toHaveLength(2);
      expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
    }));

    for (const how of ['void', 'deleted'] as const) for (const first of ['old', 'new'] as const) it(`names a payment made ${how} and entered anew, the ${first} one first`, using(async (shop, { bill, begin }) => {
      const one = await bill('R-1');
      const its = await shop.put('bill_payments', paid(one, '50.00'));
      await shop.put('bill_payments', paid(await bill('R-2'), '50.00'));
      await begin();
      const out = async (): Promise<unknown> => (how === 'void' ? shop.set('bill_payments', its, { voided: true }) : drop(shop, 'bill_payments', its));
      if (first === 'old') await out();
      await shop.put('bill_payments', paid(one, '50.00', { method: 'bank-transfer' }));
      await days(shop, '2026-03-04', 1);
      if (first === 'new') await out();
      await named(shop, 'R-1 before-start {"payment":[5000,0]}', 'R-1 not-as-then {"payment":[5000,0]}');
      await seeTo(shop);
      expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
    }));

    it('books what is typed in with the day of today, and names the old one it may be', using(async (shop, { bill, begin }) => {
      const [one, two] = [await bill('R-1'), await bill('R-2')];
      const its = await shop.put('bill_payments', paid(one, '50.00'));
      const credit = await shop.put('bill_credits', { document_id: one, number: 'G-1', issued_on: OLD, amount: '19.00' });
      await begin();
      await drop(shop, 'bill_payments', its);
      await drop(shop, 'bill_credits', credit);
      // On SQLite both have the numbers of the old ones.
      const next = await shop.put('bill_payments', paid(two, '70.00', { paid_on: '2026-03-04' }));
      await shop.put('bill_credits', { document_id: two, number: 'G-2', issued_on: '2026-03-04', amount: '11.90' });
      if (dialect === 'sqlite') expect(next).toBe(its);
      const today = await bill('A-1', '2026-03-04');
      await shop.put('bill_payments', paid(today, '119.00', { paid_on: '2026-03-04' }));
      await days(shop, '2026-03-04', 2);
      expect((await went(shop)).map(String).sort()).toEqual(['credit,2026-03-04,1190,sent', 'payment,2026-03-04,11900,sent', 'payment,2026-03-04,7000,sent']);
      expect(await proofOf(shop, 'invoices')).toEqual({ equal: false, waiting: 0, differ: ['R-1 not-as-then {"credit":[1900,0]}', 'R-1 not-as-then {"payment":[5000,0]}'] });
      await seeTo(shop);
      expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
    }));

    it('names what is split, moved, or entered anew as a credit note, and what a paid invoice gets', using(async (shop, { bill, begin }) => {
      const [open, full, whole] = [await bill('R-1'), await bill('R-2'), await bill('R-3')];
      const [its, moves] = [await shop.put('bill_payments', paid(open, '50.00')), await shop.put('bill_payments', paid(full, '119.00'))];
      await shop.put('bill_payments', paid(whole, '119.00'));
      const credit = await shop.put('bill_credits', { document_id: open, number: 'G-1', issued_on: OLD, amount: '19.00' });
      await shop.put('bill_credits', { document_id: whole, number: 'G-9', issued_on: OLD, amount: '1.00' });
      await begin();
      await shop.set('bill_payments', its, { amount: '30.00' });
      await shop.set('bill_payments', moves, { document_id: open });
      await shop.put('bill_payments', paid(whole, '-19.00'));
      await drop(shop, 'bill_credits', credit);
      await shop.put('bill_credits', { document_id: open, number: 'G-2', issued_on: OLD, amount: '19.00' });
      await named(shop,
        'R-1 before-start {"credit":[1900,0]}', 'R-1 before-start {"payment":[11900,0]}', 'R-1 before-start {"payment":[3000,0]}', 'R-1 not-as-then {"credit":[1900,0]}', 'R-1 not-as-then {"payment":[5000,0]}',
        'R-2 not-as-then {"payment":[11900,0]}', 'R-3 before-start {"payment":[-1900,0]}');
    }));

    it('books an old payment that gets a day after the start, and names that it was there before', using(async (shop, { bill, begin }) => {
      const [one, two] = [await bill('R-1'), await bill('R-2')];
      const [back, moved] = [await shop.put('bill_payments', paid(one, '50.00')), await shop.put('bill_payments', paid(two, '40.00'))];
      await begin();
      await undo(shop, await drop(shop, 'bill_payments', back));
      expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
      await shop.set('bill_payments', moved, { paid_on: '2026-03-03' });
      await days(shop, '2026-03-04', 2);
      expect(await went(shop)).toEqual([['payment', '2026-03-03', 4000, 'sent']]);
      expect(await proofOf(shop, 'invoices')).toEqual({ equal: false, waiting: 0, differ: ['R-2 not-as-then {"payment":[4000,0]}'] });
    }));

    for (const seen of [false, true]) it(`names what was booked with a day of today and has its old day again${seen ? ', though the change was seen to' : ''}`, using(async (shop, { bill, begin }) => {
      const one = await bill('R-1');
      const its = await shop.put('bill_payments', paid(one, '50.00'));
      const less = await shop.put('bill_payments', paid(one, '-7.00'));
      const credit = await shop.put('bill_credits', { document_id: one, number: 'G-1', issued_on: OLD, amount: '19.00' });
      await begin();
      const dated = async (day: string): Promise<void> => {
        for (const key of [its, less]) await shop.set('bill_payments', key, { paid_on: day });
        await shop.set('bill_credits', credit, { issued_on: day });
      };
      await dated('2026-03-04');
      await days(shop, '2026-03-04', 2);
      const booked = [['credit', '2026-03-04', 1900, 'sent'], ['payment', '2026-03-04', 5000, 'sent'], ['refund', '2026-03-04', 700, 'sent']];
      expect((await went(shop)).sort()).toEqual(booked);
      expect((await proofOf(shop, 'invoices')).differ).toEqual(['R-1 not-as-then {"credit":[1900,0]}', 'R-1 not-as-then {"payment":[-700,0]}', 'R-1 not-as-then {"payment":[5000,0]}']);
      if (seen) await seeTo(shop);
      await dated(OLD);
      await days(shop, '2026-03-06', 8);
      expect((await went(shop)).sort()).toEqual(booked);
      const proof = await proofOf(shop, 'invoices');
      expect([proof.equal, proof.differ.map((line) => line.replace(/^\S+ /, '')).sort()]).toEqual([false, ['changed {"credit":[-1597,-303]}', 'changed {"payment":[-5000,0]}', 'changed {"refund":[-700,0]}']]);
      await seeTo(shop);
      expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
    }));

    it('names one that is deleted, typed in with the day of today, and then given its old day', using(async (shop, { bill, begin }) => {
      const one = await bill('R-1');
      const its = await shop.put('bill_payments', paid(one, '50.00'));
      await shop.put('bill_payments', paid(await bill('R-2'), '50.00'));
      await begin();
      await drop(shop, 'bill_payments', its);
      const next = await shop.put('bill_payments', paid(one, '50.00', { paid_on: '2026-03-04' }));
      await days(shop, '2026-03-04', 2);
      await shop.set('bill_payments', next, { paid_on: OLD });
      await days(shop, '2026-03-06', 2);
      expect(await went(shop)).toEqual([['payment', '2026-03-04', 5000, 'sent']]);
      const { equal, differ } = await proofOf(shop, 'invoices');
      expect([equal, differ.map((line) => line.replace(/^\S+ /, '')).sort()]).toEqual([false, ['changed {"payment":[-5000,0]}', 'not-as-then {"payment":[5000,0]}']]);
    }));

    it('opens the page with an old payment beside a booked one that is deleted, and beside one of a draft', using(async (shop, { bill, begin }) => {
      const [one, two, draft] = [await bill('R-1'), await bill('R-2'), await bill('R-3')];
      await begin();
      const its = await shop.put('bill_payments', paid(two, '40.00', { paid_on: '2026-03-04' }));
      await days(shop, '2026-03-04', 1);
      await shop.put('bill_payments', paid(one, '50.00'));
      await drop(shop, 'bill_payments', its);
      await shop.set('bills', draft, { status: 'draft' });
      await shop.put('bill_payments', paid(draft, '9.00', { paid_on: '2026-03-04' }));
      await days(shop, '2026-03-05', 1);
      expect((await proofOf(shop, 'invoices')).differ.map((line) => line.replace(/^\S+ /, '')).sort()).toEqual(['before-start {"payment":[5000,0]}', 'changed {"payment":[-4000,0]}', 'not-sent {"payment":900}']);
      expect((await pageOf(shop)).apps.find((app) => app.of === 'invoices')!.whole.differ.sums[0]!.figures).toEqual({ payment: [1900, 0] });
      await seeTo(shop);
      expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
    }));

    it('names an entry once more that was put right by hand and is right again as it went', using(async (shop, { bill, begin }) => {
      const one = await bill('R-1');
      await begin();
      const its = await shop.put('bill_payments', paid(one, '40.00', { paid_on: '2026-03-04' }));
      await days(shop, '2026-03-04', 1);
      const say = async (): Promise<string[]> => (await proofOf(shop, 'invoices')).differ.map((line) => line.replace(/^\S+ /, ''));
      const words = async (): Promise<string[]> => (await pageOf(shop)).apps.find((app) => app.of === 'invoices')!.differ.map((line) => line.say);
      for (const [wrong, right, left] of [[{ paid_on: OLD }, { paid_on: '2026-03-04' }, -4000], [{ amount: '60.00' }, { amount: '40.00' }, 2000], [{ voided: true }, { voided: false }, -4000]] as const) {
        await shop.set('bill_payments', its, wrong);
        expect(await say()).toEqual([`changed {"payment":[${String(left)},0]}`]);
        // Put right before anybody saw to it: nothing is left to say.
        await shop.set('bill_payments', its, right);
        expect(await say()).toEqual([]);
        await shop.set('bill_payments', its, wrong);
        await seeTo(shop);
        expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
        await shop.set('bill_payments', its, right);
        expect(await say()).toEqual(['by-hand {"payment":[4000,0]}']);
        expect(await words()).toEqual([expect.stringMatching(/^You put the books right by hand, .* It went with €40\.00 and is now €40\.00\./)]);
        await seeTo(shop);
        expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
        // And wrong in the same way as before: the books are right as they are, so it is named again.
        await shop.set('bill_payments', its, wrong);
        expect(await say()).toEqual([`changed {"payment":[${String(left)},0]}`]);
        await shop.set('bill_payments', its, right);
        expect(await say()).toEqual([]);
      }
      // Changed once more after somebody saw to it: its figure is counted from what went, so both sums are said.
      await shop.set('bill_payments', its, { amount: '60.00' });
      await seeTo(shop);
      await shop.set('bill_payments', its, { amount: '70.00' });
      expect(await say()).toEqual(['changed {"payment":[3000,0]}']);
      expect(await words()).toEqual([expect.stringContaining('It went with €40.00 and is now €70.00. Make sure that the books have €70.00')]);
      // Back at what went, though the books were seen to at another sum meanwhile: named once more, as above.
      await shop.set('bill_payments', its, { amount: '40.00' });
      expect(await say()).toEqual(['by-hand {"payment":[4000,0]}']);
      await seeTo(shop);
      // What is given back of it later goes by itself, as ever.
      await shop.set('bill_payments', its, { given_back: '5.00' });
      await days(shop, '2026-03-05', 1);
      expect((await went(shop)).filter(([kind]) => kind === 'refund')).toEqual([['refund', '2026-03-05', 500, 'sent']]);
      expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
    }));

    it('says nothing of what went before the books were begun anew with a later day', using(async (shop, { bill, begin }) => {
      const one = await bill('R-1');
      await begin();
      await shop.put('bill_payments', paid(one, '50.00', { paid_on: '2026-03-04' }));
      await days(shop, '2026-03-04', 1);
      const [sent] = (await shop.sends()).filter((send) => send.kind === 'payment');
      const later = { ...shop.channel, startDay: '2026-03-10' };
      expect([sent!.state, await shop.sources.changedHere!(later, sent!)]).toEqual(['sent', false]);
    }));

    it('is the owner’s where they book the old invoices alone', using(async (shop, { bill, begin }) => {
      const some = await bill('R-1');
      await shop.answer('old-invoices', 'mine');
      await begin();
      await shop.put('bill_payments', paid(some, '30.00'));
      // One of an invoice that is not old is not theirs.
      await shop.put('bill_payments', paid(await bill('A-1', '2026-03-04'), '20.00'));
      await named(shop, 'A-1 before-start {"payment":[2000,0]}');
    }));

    it('writes the list down at the next look for books that began without one, and names what comes after', using(async (shop, { bill, begin }) => {
      const one = await bill('R-1');
      const its = await shop.put('bill_payments', paid(one, '50.00'));
      await begin();
      await withoutList(shop);
      await shop.put('bill_payments', paid(one, '10.00'));
      await days(shop, '2026-03-04', 1);
      expect(await proofOf(shop, 'invoices')).toEqual(EQUAL);
      await drop(shop, 'bill_payments', its);
      await shop.put('bill_payments', paid(one, '69.00'));
      await named(shop, 'R-1 before-start {"payment":[6900,0]}', 'R-1 not-as-then {"payment":[5000,0]}');
    }));
  });
}
