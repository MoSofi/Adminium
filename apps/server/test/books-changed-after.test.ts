// SPDX-License-Identifier: MIT
/**
 * One ticket paid and given back in several ways, against sums worked out from
 * the rows alone; and a line that somebody saw to by hand and that changes
 * afterwards: it is in the books or in a list, never in neither.
 */
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';

import type { ProvedRow } from '../src/books/sources.js';
import { openShop, type Shop } from './books-days.helpers.js';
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
const remove = async (shop: Shop, ref: string, id: number) => sql`delete from ${sql.table(shop.s.t(ref))} where id = ${id}`.execute((await shop.s.manager.data(shop.s.connectionId)).db);

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`mixed ways of paying, and what changes after it was seen to, on ${dialect}`, () => {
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
    type Move = ['refund', of: 'gift' | 'cash' | 'card', by: string, amount: number] | ['void'];
    type Money = Record<string, number>;
    const euros = (cents: number): string => (cents / 100).toFixed(2);
    /** What the books must hold: each way's money as it lies there, the sale as far as it was kept. Worked out here from the rows alone. */
    const truth = (parts: Money, moves: readonly Move[], total: number, sold: boolean) => {
      const undone = moves.some((move) => move[0] === 'void');
      const money: Money = {};
      const add = (way: string, amount: number) => void (money[way] = (money[way] ?? 0) + amount);
      const wayOf = (method: string) => (method === 'gift_card' ? 'cards' : method);
      let [kept, back] = [0, 0];
      for (const [of, amount] of Object.entries(parts)) {
        if (undone && of === 'gift') continue;
        add(of === 'gift' ? 'cards' : of, amount);
        kept += amount;
      }
      for (const move of moves) {
        if (move[0] === 'void' || (undone && move[1] === 'gift' && move[2] === 'gift_card')) continue;
        add(wayOf(move[2]), -move[3]);
        back += move[3];
      }
      const sale = undone ? Math.max(0, kept - back) : sold ? Math.max(0, total - back) : 0;
      const sum = Object.values(money).reduce((all, one) => all + one, 0);
      return { money: Object.fromEntries(Object.entries(money).filter(([, one]) => one !== 0).sort()), sale, open: sum - sale };
    };
    const inBooks = async (shop: Shop) => {
      const all = (await shop.allBooked()) as Record<string, number | [number, number]>;
      const gross = (line: RegExp) => Object.entries(all).reduce((sum, [key, one]) => (line.test(key) && typeof one !== 'number' ? sum + one[0] + one[1] : sum), 0);
      return { money: Object.fromEntries(Object.entries(all).filter(([key]) => key.startsWith('m.')).map(([key, one]) => [key.slice(2), one as number]).sort()), sale: gross(/^sales/), open: gross(/^open/) };
    };
    const MIXED: [string, boolean, (Move | 'night')[]][] = [
      ['each way once, then void', true, [['refund', 'gift', 'cash', 500], ['refund', 'card', 'card', 500], 'night', ['void']]],
      ['both ways off the gift card, void, then all the rest back', true, [['refund', 'gift', 'gift_card', 500], ['refund', 'gift', 'cash', 500], 'night', ['void'], 'night', ['refund', 'cash', 'cash', 1000], 'night', ['refund', 'card', 'card', 2000]]],
      ['void first, then back in every way', true, [['void'], ['refund', 'gift', 'cash', 500], 'night', ['refund', 'gift', 'gift_card', 1500], ['refund', 'cash', 'gift_card', 400], ['refund', 'card', 'cash', 700]]],
      ['more handed out than was kept', true, [['refund', 'gift', 'cash', 2000], 'night', ['refund', 'cash', 'cash', 1000], ['refund', 'card', 'cash', 2000], 'night', ['void']]],
      ['on the day itself', true, [['refund', 'gift', 'cash', 300], ['void'], ['refund', 'gift', 'cash', 200]]],
      ['never closed: back, then void', false, [['refund', 'gift', 'cash', 500], ['refund', 'cash', 'gift_card', 200], 'night', ['void'], 'night', ['refund', 'gift', 'cash', 100]]],
    ];
    it.each(MIXED)('gift card, cash and card on one ticket: %s', (_name, sold, steps) =>
      using(async (shop) => {
        const parts = { gift: 2000, cash: 1000, card: 2000 };
        const order = await shop.put('tickets', { number: 'T1', status: sold ? 'paid' : 'open', net: '42.02', tax: '7.98', total: '50.00', paid: '50.00', books_rate: '19', ...(sold ? { closed_at: '2026-03-02T11:00:00.000Z' } : {}) });
        const keys: Record<string, number> = {};
        for (const [of, amount] of Object.entries(parts)) keys[of] = await shop.put('till_payments', paid(order, euros(amount), '2026-03-02T11:00:00.000Z', { method: of === 'gift' ? 'gift_card' : of }));
        // The same ticket, with the first steps on its own day or a day later.
        const sameDay = _name === 'on the day itself';
        let day = sameDay ? 2 : 3;
        if (!sameDay) await days(shop, '2026-03-03', 1);
        const done: Move[] = [];
        for (const step of [...steps, 'night' as const]) {
          if (step === 'night') {
            day += 1;
            await days(shop, `2026-03-${String(day).padStart(2, '0')}`, 1);
            // A day more: what has no day of its own is taken in on the day it is seen, which goes the next.
            day += 1;
            await days(shop, `2026-03-${String(day).padStart(2, '0')}`, 1);
            expect({ after: done.length, ...(await inBooks(shop)) }).toEqual({ after: done.length, ...truth(parts, done, 5000, sold) });
            continue;
          }
          if (step[0] === 'void') await shop.set('tickets', order, { status: 'void' });
          else await shop.put('till_refunds', { payment_id: keys[step[1]]!, method: step[2], amount: euros(step[3]), tax: euros(Math.round((step[3] * 19) / 119)), made_at: `2026-03-${String(day).padStart(2, '0')}T13:00:0${String(done.length)}.000Z` });
          done.push(step);
        }
        const last = await proof(shop);
        const { open } = truth(parts, done, 5000, sold);
        expect({ lists: await listed(shop), open: last.apps[0]!.open.map((one) => one.figures) }).toEqual({ lists: [], open: open === 0 ? [] : [{ open: [open, 0] }] });
      })());

    // ─── "Seen to it" ──────────────────────────────────────────────────────

    /** The books, and what somebody said they had entered by hand. */
    const cashOf = async (shop: Shop): Promise<number> => {
      const hand = (await proof(shop)).apps.flatMap((app) => app.seen).reduce((sum, one) => sum + Number((one.figures as Record<string, number>)['m.cash'] ?? 0), 0);
      return Number((await shop.allBooked())['m.cash'] ?? 0) + hand;
    };
    const CHANGES: [string, number, (shop: Shop, of: { key: number; payment: number }) => Promise<unknown>][] = [
      ['more money', 3570, (shop, of) => raise(shop, of, '30.00', '5.70', '35.70')],
      ['back to what went', 1190, (shop, of) => raise(shop, of, '10.00', '1.90', '11.90')],
      ['given back in part', 2080, (shop, of) => shop.put('till_refunds', { payment_id: of.payment, method: 'cash', amount: '3.00', tax: '0.48', made_at: '2026-03-04T13:00:00.000Z' })],
      ['voided and given back', 0, async (shop, of) => {
        await shop.put('till_refunds', { payment_id: of.payment, method: 'cash', amount: '23.80', tax: '3.80', made_at: '2026-03-04T13:00:00.000Z' });
        await shop.set('tickets', of.key, { status: 'void' });
      }],
      ['another way', 0, (shop, of) => shop.set('till_payments', of.payment, { method: 'card' })],
      ['its payment deleted', 0, async (shop, of) => {
        await remove(shop, 'till_payments', of.payment);
        await shop.set('tickets', of.key, { paid: '0.00' });
      }],
      ['its payment put on another ticket', 2380, async (shop, of) => {
        const other = await shop.put('tickets', { number: 'T2', status: 'paid', net: '20.00', tax: '3.80', total: '23.80', paid: '23.80', books_rate: '19', closed_at: '2026-03-04T12:00:00.000Z' });
        await shop.set('till_payments', of.payment, { order_id: other });
        await shop.set('tickets', of.key, { status: 'void', paid: '0.00' });
      }],
    ];
    it.each(CHANGES)('a money line seen to, and then %s: it is named, and corrections bring exactly the rest', (_name, cash, change) =>
      using(async (shop) => {
        const one = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
        await days(shop, '2026-03-03', 1);
        await raise(shop, one, '20.00', '3.80', '23.80');
        await days(shop, '2026-03-04', 1);
        await see(shop);
        expect([await listed(shop), await cashOf(shop)]).toEqual([[], 2380]);
        await change(shop, one);
        const named = await proof(shop);
        // Something with a day of its own goes by itself: it waits, which is named too.
        expect(named.equal).toBe(false);
        await shop.gear('corrections', 'self');
        await days(shop, '2026-03-05', 3);
        expect([await listed(shop), await cashOf(shop)]).toEqual([[], cash]);
      }, { corrections: 'off' })());

    it.each([['2026-02-10T10:00:00.000Z', 0], ['2026-03-02T10:00:00.000Z', 0]] as const)('an undated order seen to, whose day is entered afterwards (%s): nothing of it goes', (at, sends) =>
      using(async (shop) => {
        const visit = await shop.put('visits', { number: 'OLD', status: 'done', total: '80.00', paid: '80.00' });
        await days(shop, '2026-03-03', 1);
        expect((await undated(shop)).rows.map((row) => row.why)).toEqual(['incomplete']);
        await see(shop, null);
        await shop.set('visits', visit, { done_at: at });
        await days(shop, '2026-03-04', 3);
        const out = (await shop.sends()).filter((one) => one.kind === 'takings').length;
        expect({ out, booked: await shop.allBooked(), listed: await listed(shop), rows: (await undated(shop)).rows.length }).toEqual({ out: sends, booked: {}, listed: [], rows: 0 });
      })());

    /** Everything that says something is not in the books, wherever it says so. */
    const said = async (shop: Shop): Promise<string[]> => [...(await listed(shop)), ...(await undated(shop)).rows.map((row) => `undated ${row.label}:${row.why}`)];
    const UNDATED: [string, (shop: Shop) => Promise<(value: string) => Promise<unknown>>][] = [
      ['the sum of a sale', async (shop) => {
        const visit = await shop.put('visits', { number: 'OLD', status: 'done', total: '80.00', paid: '80.00' });
        return (value) => shop.set('visits', visit, { total: value });
      }],
      ['the money for it', async (shop) => {
        const visit = await shop.put('visits', { number: 'OLD', status: 'done', total: '80.00', paid: '80.00' });
        const money = await shop.put('desk_payments', paid(visit, '80.00', null));
        return (value) => shop.set('desk_payments', money, { amount: value, took: value });
      }],
      ['a drawer', async (shop) => {
        const shift = await shop.put('shifts', { over_short: '-80.00' });
        return (value) => shop.set('shifts', shift, { over_short: `-${value}` });
      }],
    ];
    it.each(UNDATED)('seen to without a day, and then another figure: %s is named again', (_name, make) =>
      using(async (shop) => {
        const change = await make(shop);
        await days(shop, '2026-03-03', 1);
        expect((await said(shop)).length).toBe(1);
        await see(shop, null);
        expect(await said(shop)).toEqual([]);
        await change('95.00');
        const at = [(await said(shop)).length];
        await days(shop, '2026-03-04', 3);
        at.push((await said(shop)).length);
        // In the books, or in a list: one of the two.
        expect({ named: at, booked: await shop.allBooked() }).toEqual({ named: [1, 1], booked: {} });
      })());

    it('a payment that names no order, seen to, and then another figure: it is named again', using(async (shop) => {
      const money = await shop.put('till_payments', paid(null, '80.00', '2026-03-02T12:00:00.000Z'));
      await days(shop, '2026-03-03', 1);
      await see(shop);
      expect(await listed(shop)).toEqual([]);
      await shop.set('till_payments', money, { amount: '95.00', took: '95.00' });
      expect((await listed(shop)).length).toBe(1);
    }));

    it('an undated order seen to, a figure changed, and then its day: only what is new goes', using(async (shop) => {
      const visit = await shop.put('visits', { number: 'OLD', status: 'done', total: '80.00', paid: '80.00' });
      await days(shop, '2026-03-03', 1);
      await see(shop, null);
      await shop.set('visits', visit, { total: '95.00', done_at: '2026-03-03T10:00:00.000Z' });
      await days(shop, '2026-03-04', 3);
      const all = (await shop.allBooked()) as Record<string, [number, number]>;
      expect([(all['memberships'] ?? [0, 0]).reduce((sum, one) => sum + one, 0), await listed(shop)]).toEqual([1500, []]);
    }));

    it.each([['is no sale any more', false], ['is deleted', true]] as const)('an undated order seen to that %s: it is named until somebody sees to that too', (_name, gone) =>
      using(async (shop) => {
        const visit = await shop.put('visits', { number: 'OLD', status: 'done', total: '80.00', paid: '0.00' });
        await days(shop, '2026-03-03', 1);
        await see(shop, null);
        expect(await said(shop)).toEqual([]);
        if (gone) await remove(shop, 'visits', visit);
        else await shop.set('visits', visit, { status: 'booked' });
        const { rows } = await undated(shop);
        expect(rows.map((row) => [row.why, Object.values(row.figures).flat().reduce((sum, one) => sum + one, 0)])).toEqual([['by-hand', -8000]]);
        expect((await proof(shop)).equal).toBe(false);
        await see(shop, null);
        await days(shop, '2026-03-04', 2);
        expect([await said(shop), await shop.allBooked()]).toEqual([[], {}]);
      })());

    it.each([['a drawer', 'shifts'], ['a payment without an order', 'till_payments']] as const)('%s seen to, then deleted: it is named until somebody sees to that too', (_name, ref) =>
      using(async (shop) => {
        const key = await shop.put(ref, ref === 'shifts' ? { over_short: '-80.00' } : paid(null, '80.00', null));
        await days(shop, '2026-03-03', 1);
        await see(shop, null);
        expect(await said(shop)).toEqual([]);
        await remove(shop, ref, key);
        expect((await undated(shop)).rows.map((row) => row.why)).toEqual(['by-hand']);
        await see(shop, null);
        expect(await said(shop)).toEqual([]);
      })());

    it('a payment without an order, seen to twice with two figures, then put on its order: it counts once', using(async (shop) => {
      const money = await shop.put('till_payments', paid(null, '80.00', '2026-03-02T12:00:00.000Z'));
      await days(shop, '2026-03-03', 1);
      await see(shop);
      await shop.set('till_payments', money, { amount: '95.00', took: '95.00' });
      expect((await rowsOf(shop)).map((row) => [row.why, row.figures])).toEqual([['by-hand', { 'm.cash': 1500 }]]);
      await see(shop);
      const order = await shop.put('tickets', { number: 'T1', status: 'paid', net: '79.83', tax: '15.17', total: '95.00', paid: '95.00', books_rate: '19', closed_at: '2026-03-03T13:00:00.000Z' });
      await shop.set('till_payments', money, { order_id: order });
      await days(shop, '2026-03-04', 2);
      expect([(await shop.allBooked())['m.cash'], await said(shop), await cashOf(shop)]).toEqual([undefined, [], 9500]);
    }));
  });
}
