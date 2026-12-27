// SPDX-License-Identifier: MIT
/**
 * The days of the books at their edges: what was open before the first day,
 * what is changed, moved, deleted or dated anew after a day went, another
 * first day, and a proof that says "equal" only when nothing is missing.
 */
import { booksRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';

import { openShop, paidOnline, SELLER, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

type Sum = Record<string, number | [number, number]>;
const paid = (order_id: number, amount: string, paid_at: string, more: Record<string, unknown> = {}) => ({ order_id, method: 'cash', amount, took: amount, paid_at, ...more });
const gross = (one: number | [number, number] | undefined): number => (one === undefined ? 0 : typeof one === 'number' ? one : one[0] + one[1]);
/** What stands on "open orders", the start sums and every day together. */
const openOf = (sum: Sum): number => Object.entries(sum).filter(([line]) => /^open(\.|$)/.test(line)).reduce((all, [, one]) => all + gross(one), 0);
const opening = async (shop: Shop): Promise<Sum> => {
  const one = (await shop.sends()).find((send) => send.kind === 'opening');
  return one === undefined ? {} : shop.booked(one);
};
const proofOf = async (shop: Shop, from = '2026-03-01', to = '2026-03-31') => {
  const [proof] = await shop.sources.proof!(shop.channel, { from, to });
  const names = (some: readonly { label: string }[]) => some.map((one) => one.label);
  return { differ: names(proof!.differ), waiting: names(proof!.waiting), apart: names(proof!.apart), open: names(proof!.open) };
};
const named = (proof: Awaited<ReturnType<typeof proofOf>>): string[] => [...proof.differ, ...proof.waiting, ...proof.apart, ...proof.open];
/** Whether any entry that went is shown as changed when it is looked at. */
const shownChanged = async (shop: Shop): Promise<boolean> => {
  for (const send of await shop.sends()) if (send.kind === 'takings' && send.state === 'sent' && (await shop.sources.changedHere!(shop.channel, send))) return true;
  return false;
};
const remove = async (shop: Shop, ref: string, id: number) => sql`delete from ${sql.table(shop.s.t(ref))} where id = ${id}`.execute((await shop.s.manager.data(shop.s.connectionId)).db);
const days = async (shop: Shop, from: string, count: number): Promise<void> => {
  for (let i = 0; i < count; i += 1) {
    const day = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    for (const hour of ['03:10', '12:00']) await shop.at(`${day}T${hour}:00Z`);
  }
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the edges of the days, on ${dialect}`, () => {
    /** A shop with days on. */
    const using = (start: string, run: (shop: Shop) => Promise<void>, corrections: 'self' | 'off' = 'self', on = true) => async () => {
      const shop = await openShop(dialect, start);
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        if (on) await shop.gear(`days:${shop.place}`, 'self');
        await shop.gear('corrections', corrections);
        await run(shop);
      } finally {
        await shop.close();
      }
    };
    const ticket = async (shop: Shop, number: string, at: string, more: Record<string, unknown> = {}, pay: Record<string, unknown> = {}) => {
      const key = await shop.put('tickets', { number, status: 'paid', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', books_rate: '19', closed_at: at, ...more });
      const payment = await shop.put('till_payments', paid(key, '11.90', at, pay));
      return { key, payment };
    };

    it('start sums: a deposit from before the start, whose visit was cancelled after it, was open on that evening', using('2026-03-02', async (shop) => {
      // The books are connected on the 5th, from the 2nd on. The deposit came in February; the visit was given up on the 3rd, and paid back.
      const visit = await shop.put('visits', { number: 'V1', status: 'cancelled', total: '40.00', paid: '10.00' });
      const payment = await shop.put('desk_payments', paid(visit, '10.00', '2026-02-20T10:00:00.000Z'));
      await shop.put('desk_refunds', { payment_id: payment, method: 'cash', amount: '10.00', made_at: '2026-03-03T10:00:00.000Z' });
      await days(shop, '2026-03-05', 3);
      const [start, booked] = [await opening(shop), await shop.allBooked()];
      expect({ money: booked['m.cash'], open: openOf(start) + openOf(booked) }).toEqual({ money: -1000, open: 0 });
    }));

    it('a refund kept as a figure, given after the start for an order from before it, is booked or at least named', using('2026-03-02', async (shop) => {
      const order = await shop.put('orders', { number: 'S1', status: 'shipped', net: '42.02', tax: '7.98', total: '50.00', paid: '50.00', books_rate: '19', paid_at: '2026-02-26T10:00:00.000Z' });
      const payment = await shop.put('shop_payments', paid(order, '50.00', '2026-02-26T10:00:00.000Z'));
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await shop.set('shop_payments', payment, { elsewhere: '50.00' });
      await shop.set('orders', order, { paid: '0.00' });
      await days(shop, '2026-03-04', 3);
      const booked = await shop.allBooked();
      expect({ cash: booked['m.cash'], named: named(await proofOf(shop, '2026-02-01', '2026-03-31')) }).not.toEqual({ cash: 1190, named: [] });
    }));

    it('a drawer counted anew after its day went is shown while corrections are off', using('2026-03-02', async (shop) => {
      const shift = await shop.put('shifts', { over_short: '-5.50', ended_at: '2026-03-02T22:00:00.000Z' });
      await days(shop, '2026-03-03', 1);
      expect((await shop.allBooked())['m.cash']).toBe(-550);
      await shop.set('shifts', shift, { over_short: '-105.50' });
      await days(shop, '2026-03-04', 2);
      expect({ booked: (await shop.allBooked())['m.cash'], shown: await shownChanged(shop) }).toEqual({ booked: -550, shown: true });
    }, 'off'));

    it('a drawer taken away after its day went is taken back or shown', using('2026-03-02', async (shop) => {
      const shift = await shop.put('shifts', { over_short: '-5.50', ended_at: '2026-03-02T22:00:00.000Z' });
      await days(shop, '2026-03-03', 1);
      await remove(shop, 'shifts', shift);
      await days(shop, '2026-03-04', 2);
      expect((await shop.allBooked())['m.cash'] === undefined || (await shownChanged(shop))).toBe(true);
    }));

    it('the proof names a sale that is in the books and in no row any more', using('2026-03-02', async (shop) => {
      const { key, payment } = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await ticket(shop, 'T2', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await remove(shop, 'till_payments', payment);
      await remove(shop, 'tickets', key);
      await days(shop, '2026-03-04', 2);
      const booked = await shop.allBooked();
      expect(await shownChanged(shop)).toBe(true);
      expect({ cash: booked['m.cash'], named: named(await proofOf(shop)).length > 0 }).not.toEqual({ cash: 2380, named: false });
    }));

    it('the proof names an order whose payment was taken away after its day went', using('2026-03-02', async (shop) => {
      const { payment } = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      await remove(shop, 'till_payments', payment);
      await days(shop, '2026-03-04', 2);
      expect({ cash: (await shop.allBooked())['m.cash'], named: named(await proofOf(shop)) }).not.toEqual({ cash: 1190, named: [] });
    }));

    it('a start half a year back: every day since then goes', using('2026-01-02', async (shop) => {
      await ticket(shop, 'OLD', '2026-01-15T12:00:00.000Z');
      await ticket(shop, 'NEW', '2026-06-28T12:00:00.000Z');
      for (let turn = 0; turn < 30; turn += 1) await shop.at(new Date(Date.parse('2026-06-30T06:00:00Z') + turn * 600_000).toISOString());
      expect((await shop.day('2026-06-28'))?.state).toBe('sent');
      expect((await shop.day('2026-01-15'))?.state).toBe('sent');
    }));

    it('a sale changed a hundred days after it went is corrected, or shown', using('2026-03-02', async (shop) => {
      const { key, payment } = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      vi.setSystemTime(Date.parse('2026-06-10T06:00:00Z'));
      await shop.at('2026-06-10T06:00:00Z');
      await shop.set('tickets', key, { net: '100.00', tax: '19.00', total: '119.00', paid: '119.00' });
      await shop.set('till_payments', payment, { amount: '119.00', took: '119.00' });
      for (let turn = 0; turn < 30; turn += 1) await shop.at(new Date(Date.parse('2026-06-10T07:00:00Z') + turn * 600_000).toISOString());
      await days(shop, '2026-06-11', 2);
      expect({ cash: (await shop.allBooked())['m.cash'], shown: await shownChanged(shop) }).not.toEqual({ cash: 1190, shown: false });
    }));

    it('a sale changed long after it went is shown by the nightly look, once the books are not asked about it any more', using('2026-03-02', async (shop) => {
      const { key, payment } = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      const drift = async () => (await shop.day('2026-03-02'))!.drift;
      const goOn = async (day: string) => {
        for (const at of ['06:00', '06:20', '06:40']) await shop.at(`${day}T${at}:00Z`);
      };
      await goOn('2026-09-10');
      await shop.s.books.sends.runLook(shop.channel.id);
      expect(await drift()).toBeNull();
      // Nobody is signed in any more by then: straight in the database.
      const { db } = await shop.s.manager.data(shop.s.connectionId);
      await sql`update ${sql.table(shop.s.t('tickets'))} set net = 100, tax = 19, total = 119, paid = 119 where id = ${key}`.execute(db);
      await sql`update ${sql.table(shop.s.t('till_payments'))} set amount = 119, took = 119 where id = ${payment}`.execute(db);
      await goOn('2026-09-18');
      await shop.s.books.sends.runLook(shop.channel.id);
      expect(await drift()).toBe('app');
    }, 'off'));

    it('an order taken out of its day, put right with another date and put back, reaches the books', using('2026-03-02', async (shop) => {
      await ticket(shop, 'T1', '2026-03-09T12:00:00.000Z');
      const { key, payment } = await ticket(shop, 'T2', '2026-03-09T13:00:00.000Z', { total: '25.00' });
      await days(shop, '2026-03-10', 1);
      const day = (await shop.day('2026-03-09'))!;
      expect(day.state).toBe('needs-you');
      // Whoever opens it reads which order it is about, and what to do.
      const read = (await shop.s.send('owner', 'GET', `/api/v1/books/entries/${day.id}`)).json() as { entry: { say: string }; now: { ref: string; say: string } };
      expect([read.now.ref, read.now.say, read.entry.say]).toEqual(['order-total', 'T2: the parts of the order do not add up to its total. Put it right in the app, or take the order out of the day.', 'One or more orders: the parts of the order do not add up to its total. Put it right in the app, or take the order out of the day.']);
      expect(await shop.s.books.sends.without(day.id, [{ connectionId: shop.s.connectionId, tableName: shop.s.t('tickets'), rowKey: String(key) }], 'typed wrong', shop.s.ids['owner']!)).toBe('done');
      await days(shop, '2026-03-11', 1);
      // It was really sold a day later.
      await shop.set('tickets', key, { total: '11.90', closed_at: '2026-03-10T13:00:00.000Z' });
      await shop.set('till_payments', payment, { paid_at: '2026-03-10T13:00:00.000Z' });
      const alone = (await shop.sends()).find((send) => send.source.includes('~tickets~'))!;
      await shop.s.books.desk.putBack(alone.id, { id: shop.s.ids['owner']!, name: 'Owner' });
      await days(shop, '2026-03-12', 3);
      expect({ cash: (await shop.allBooked())['m.cash'], proof: await proofOf(shop) }).toEqual({ cash: 2380, proof: { differ: [], waiting: [], apart: [], open: [] } });
    }));

    const since = async (shop: Shop, gear: string, sinceDay?: string) => {
      const res = await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/switches/days:${shop.place}`, { gear, ...(sinceDay === undefined ? {} : { sinceDay }) });
      return res.statusCode;
    };
    const visitFrom = async (shop: Shop, at: string) => {
      const visit = await shop.put('visits', { number: 'V1', status: 'booked', total: '50.00', paid: '20.00' });
      await shop.put('desk_payments', paid(visit, '20.00', at));
      return visit;
    };
    const visitDone = async (shop: Shop, visit: number, at: string) => {
      await shop.set('visits', visit, { status: 'done', paid: '50.00', done_at: at });
      await shop.put('desk_payments', paid(visit, '30.00', at));
    };

    it('days switched on again from a later day: what was open then is written down anew', using('2026-03-02', async (shop) => {
      await days(shop, '2026-03-03', 1);
      await since(shop, 'off');
      const visit = await visitFrom(shop, '2026-03-05T10:00:00.000Z');
      vi.setSystemTime(Date.parse('2026-03-10T06:00:00Z'));
      await shop.at('2026-03-10T06:00:00Z');
      expect(await since(shop, 'self', '2026-03-10')).toBe(200);
      await days(shop, '2026-03-11', 1);
      await visitDone(shop, visit, '2026-03-12T10:00:00.000Z');
      await days(shop, '2026-03-13', 2);
      expect(openOf(await opening(shop)) + openOf(await shop.allBooked())).toBe(0);
    }));

    it('days switched on from an earlier day than before: a deposit is not open twice', using('2026-03-02', async (shop) => {
      const visit = await visitFrom(shop, '2026-03-05T10:00:00.000Z');
      vi.setSystemTime(Date.parse('2026-03-10T06:00:00Z'));
      await shop.at('2026-03-10T06:00:00Z');
      expect(await since(shop, 'self', '2026-03-10')).toBe(200);
      await days(shop, '2026-03-11', 1);
      expect(openOf(await opening(shop))).toBe(2000);
      expect(await since(shop, 'self', '2026-03-02')).toBe(200);
      await days(shop, '2026-03-12', 1);
      await visitDone(shop, visit, '2026-03-12T14:00:00.000Z');
      await days(shop, '2026-03-13', 2);
      expect(openOf(await opening(shop)) + openOf(await shop.allBooked())).toBe(0);
    }, 'self', false));

    it('another first day is refused once a day went: nothing is changed, and it says so', using('2026-03-02', async (shop) => {
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      const rules = () => booksRepo(shop.s.meta).rules(shop.channel.id);
      const before = await rules();
      const res = await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/switches/days:${shop.place}`, { gear: 'self', sinceDay: '2026-03-20' });
      const { error } = res.json() as { error: { message: string; details: { reason: string } } };
      expect([res.statusCode, error.details.reason, error.message]).toEqual([409, 'went-already', expect.stringContaining('March 2, 2026')]);
      expect(await rules()).toEqual(before);
      expect((await shop.allBooked())['m.cash']).toBe(1190);
    }));

    it('a gift card given back in part by a refund, and the rest by the cancellation: given back once', using('2026-03-02', async (shop) => {
      const order = await shop.put('orders', { number: 'S1', status: 'paying', net: '25.21', tax: '4.79', total: '30.00', paid: '30.00', books_rate: '19' });
      const payment = await shop.put('shop_payments', paid(order, '30.00', '2026-03-02T11:00:00.000Z', { method: 'gift_card' }));
      await days(shop, '2026-03-03', 1);
      await shop.put('shop_refunds', { payment_id: payment, method: 'gift_card', amount: '10.00', made_at: '2026-03-03T13:00:00.000Z' });
      await shop.set('orders', order, { paid: '20.00' });
      await days(shop, '2026-03-04', 1);
      expect((await shop.allBooked())['m.cards']).toBe(2000);
      // The whole card is as it was: 10.00 by the refund, 20.00 by this.
      await shop.set('orders', order, { status: 'cancelled' });
      await days(shop, '2026-03-05', 3);
      const [booked, proof] = [await shop.allBooked(), await proofOf(shop)];
      expect({ booked, proof: named(proof) }).toEqual({ booked: {}, proof: [] });
    }));

    it('a ticket with a tip that is undone and paid back whole leaves nothing, or is named', using('2026-03-02', async (shop) => {
      const { payment } = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z', { status: 'void', tip: '4.00' }, { method: 'card', amount: '15.90', took: '11.90', tip: '4.00' });
      await shop.put('till_refunds', { payment_id: payment, method: 'card', amount: '15.90', tax: '1.90', made_at: '2026-03-02T13:00:00.000Z' });
      await days(shop, '2026-03-03', 3);
      const [booked, proof] = [await shop.allBooked(), await proofOf(shop)];
      expect(Object.keys(booked).length === 0 || named(proof).length > 0, JSON.stringify({ booked, proof })).toBe(true);
    }));

    it('when a gift card is taxed cannot be said anew once one is in the books', using('2026-03-02', async (shop) => {
      await booksRepo(shop.s.meta).setMatch(shop.channel.id, { line: 'cards', account: 'acc-cards', taxCode: 'tax-20', rateBp: 1900 }, 'test', Date.now());
      const sold = await shop.put('tickets', { number: 'T1', status: 'paid', cards_sold: '50.00', total: '50.00', paid: '50.00', books_rate: '19', closed_at: '2026-03-02T12:00:00.000Z' });
      await shop.put('till_payments', paid(sold, '50.00', '2026-03-02T12:00:00.000Z'));
      await days(shop, '2026-03-03', 1);
      expect(await shop.allBooked()).toEqual({ cards: [5000, 0], 'm.cash': 5000 });
      const res = await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/answers/cards-tax`, { answer: 'sold', about: null });
      expect([res.statusCode, (res.json() as { error: { details: { reason: string } } }).error.details.reason]).toEqual([409, 'cards-went']);
      // The answer that is there stands, and saying it again is no change.
      expect((await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/answers/cards-tax`, { answer: 'used', about: null })).statusCode).toBe(200);
    }));

    it('two rates in the days that are caught up are asked about', using('2026-03-02', async (shop) => {
      await shop.put('tickets', { number: 'A', status: 'paid', net: '10.00', tax: '0.70', total: '10.70', paid: '0', books_rate: '7', closed_at: '2026-03-05T12:00:00.000Z' });
      await ticket(shop, 'B', '2026-03-05T12:00:00.000Z');
      await ticket(shop, 'C', '2026-03-28T12:00:00.000Z');
      await shop.at('2026-03-30T06:00:00Z');
      expect((await shop.sources.questions(shop.channel))[0]).toMatchObject({ about: '700+1900' });
    }));

    it('the proof does not call a sale of today, which is not due yet, a difference', using('2026-03-02', async (shop) => {
      await shop.at('2026-03-02T08:00:00Z');
      await ticket(shop, 'T1', '2026-03-02T09:00:00.000Z');
      await shop.at('2026-03-02T12:00:00Z');
      expect((await proofOf(shop)).differ).toEqual([]);
    }));

    it('the proof does not say that all is equal while a day waits for its yes, or was left out', using('2026-03-02', async (shop) => {
      await shop.gear(`days:${shop.place}`, 'first');
      await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      await days(shop, '2026-03-03', 1);
      const day = (await shop.day('2026-03-02'))!;
      expect(day.state).toBe('prepared');
      const waits = named(await proofOf(shop));
      await shop.s.books.desk.leaveOut(day.id, 'by hand', { id: shop.s.ids['owner']!, name: 'Owner' });
      expect({ waits, leftOut: named(await proofOf(shop)), inTheBooks: shop.s.books.demo!.documents('acme').length }).toEqual({ waits: ['T1'], leftOut: ['T1'], inTheBooks: 0 });
    }));

    it('a payment moved to another order after its day went leaves both orders right, or named', using('2026-03-02', async (shop) => {
      const one = await ticket(shop, 'T1', '2026-03-02T12:00:00.000Z');
      const two = await shop.put('tickets', { number: 'T2', status: 'paid', net: '10.00', tax: '1.90', total: '11.90', paid: '0.00', books_rate: '19', closed_at: '2026-03-02T12:00:00.000Z' });
      await days(shop, '2026-03-03', 1);
      await shop.set('till_payments', one.payment, { order_id: two });
      await shop.set('tickets', one.key, { paid: '0.00' });
      await shop.set('tickets', two, { paid: '11.90' });
      await days(shop, '2026-03-04', 3);
      // T1 is owed for now, and T2 is paid.
      expect((await proofOf(shop)).open).toEqual(['T1']);
    }));

    it('a checkout tried out with a test card and then sent on, to see how it goes, is no sale in the books', async () => {
      const app = SELLER() as { payments: { payables: Record<string, unknown>[] } } & Record<string, unknown>;
      app.payments.payables[1]!['status'] = { column: 'status', from: ['paying'], paid: 'paid' };
      const shop = await openShop(dialect, '2026-03-02', app);
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear(`days:${shop.place}`, 'self');
        const at = '2026-03-02T12:00:00.000Z';
        const tried = async (number: string) => {
          const order = await shop.put('orders', { number, status: 'paying', net: '100.00', tax: '19.00', total: '119.00', paid: '119.00', books_rate: '19' });
          await paidOnline(shop, { orders: 'orders', order, payments: 'shop_payments' }, { amount: '119.00', paid_at: at }, 'test');
          await shop.set('orders', order, { status: 'paid', paid_at: at });
          return order;
        };
        await tried('TRY-1');
        const sent = await tried('TRY-2');
        await shop.set('orders', sent, { status: 'shipped' });
        await days(shop, '2026-03-03', 2);
        const day = await shop.day('2026-03-02');
        const [proof] = await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' });
        expect({ state: day?.state, booked: day === undefined ? {} : await shop.booked(day), tried: proof!.tried.map((one) => one.label) }).toEqual({ state: undefined, booked: {}, tried: ['TRY-1', 'TRY-2'] });
        // Real money at the door makes it a sale by itself: nobody has to press anything. The app's own sum was put right by hand.
        await shop.put('shop_payments', paid(sent, '119.00', '2026-03-05T10:00:00.000Z'));
        await days(shop, '2026-03-06', 1);
        expect(await shop.allBooked()).toEqual({ 'sales.1900': [10_000, 1900], 'm.cash': 11_900 });
        const [then] = await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' });
        expect([then!.equal, then!.tried.map((one) => one.label), then!.differ, then!.waiting, then!.open]).toEqual([false, ['TRY-1'], [], [], []]);
      } finally {
        await shop.close();
      }
    });

    it('money taken at the door makes a sale of an order that a payment was tried on, and the try stays owed', using('2026-03-02', async (shop) => {
      const at = '2026-03-02T12:00:00.000Z';
      const order = await shop.put('pickups', { number: 'P1', status: 'placed', net: '100.00', tax: '19.00', total: '119.00', paid: '50.00', tax_rate: '19' });
      await paidOnline(shop, { orders: 'pickups', order, payments: 'kitchen_payments' }, { amount: '50.00', paid_at: at }, 'test');
      await shop.set('pickups', order, { status: 'picked_up', picked_up_at: at, rest_taken: '69.00', rest_paid_by: 'cash' });
      await days(shop, '2026-03-03', 2);
      const booked = await shop.allBooked();
      expect([booked['sales.1900'], booked['m.cash'], openOf(booked)]).toEqual([[10_000, 1900], 6900, -5000]);
      const [proof] = await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' });
      expect([proof!.equal, proof!.tried, proof!.open.map((one) => one.label)]).toEqual([true, [], ['P1']]);
    }));

    it('a sale or a payment without a date is named until somebody enters it, and then goes once', using('2026-03-02', async (shop) => {
      const sale = await ticket(shop, 'N1', '2026-03-03T10:00:00.000Z', { closed_at: null }, { paid_at: null });
      await ticket(shop, 'N2', '2026-03-03T10:00:00.000Z');
      // One from before the start that lacks the day of its money is the owner's own matter.
      await ticket(shop, 'OLD', '2026-02-10T10:00:00.000Z', {}, { paid_at: null });
      await days(shop, '2026-03-04', 2);
      expect((await shop.allBooked())['m.cash']).toBe(1190);
      const [proof] = await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' });
      expect([proof!.differ, proof!.waiting]).toEqual([[], []]);
      const [undated] = await shop.sources.undated!(shop.channel);
      expect(undated!.rows.map((one) => [one.label, one.why, one.figures])).toEqual([['N1', 'incomplete', { 'sales.1900': [1000, 190], 'm.cash': 1190 }]]);
      await shop.set('tickets', sale.key, { closed_at: '2026-03-04T10:00:00.000Z' });
      await shop.set('till_payments', sale.payment, { paid_at: '2026-03-04T10:00:00.000Z' });
      await days(shop, '2026-03-06', 2);
      expect((await shop.allBooked())['m.cash']).toBe(2380);
      expect([named(await proofOf(shop)), (await shop.sources.undated!(shop.channel))[0]!.rows]).toEqual([[], []]);
    }));

    it('summer time, a day that ends at two, and a place that moves: every sale once', using('2026-03-26', async (shop) => {
      const zone = (timezone: string) => shop.s.meta.db.updateTable('adminium_connections').set({ timezone }).where('id', '=', shop.s.connectionId).execute();
      await zone('Europe/Berlin');
      await shop.answer('day-ends', '2');
      let n = 0;
      const sell = async (from: string, count: number) => {
        for (let i = 0; i < count; i += 1) await ticket(shop, `T${String((n += 1))}`, new Date(Date.parse(from) + i * 1_800_000).toISOString());
      };
      await sell('2026-03-28T22:00:00Z', 10);
      await days(shop, '2026-03-29', 3);
      expect((await shop.allBooked())['m.cash']).toBe(n * 1190);
      await sell('2026-03-31T20:00:00Z', 6);
      await zone('America/New_York');
      await sell('2026-04-01T03:00:00Z', 8);
      await days(shop, '2026-04-01', 4);
      expect((await shop.allBooked())['m.cash']).toBe(n * 1190);
      expect((await shop.sends()).filter((one) => one.kind === 'takings').every((one) => one.state === 'sent')).toBe(true);
      expect(named(await proofOf(shop, '2026-03-20', '2026-04-10'))).toEqual([]);
    }));
  });
}
