// SPDX-License-Identifier: MIT
/**
 * A business's days through the whole server: rows in the app's own tables,
 * the clock going round, and the entries that arrive in the books. The twelve
 * cases are the ones of `books-figures.test.ts`, here from the rows up, on
 * each database.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { both, openShop, paidOnline, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

// The word needs the version that brings it, which this tree may not be yet.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

const cash = (order_id: number, amount: string, paid_at: string, more: Record<string, unknown> = {}) => ({ order_id, method: 'cash', amount, took: amount, paid_at, ...more });

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an app's days in the books, on ${dialect}`, () => {
    let shop: Shop;
    const days = async () => (await shop.sends()).filter((one) => one.kind === 'takings').map((one) => [one.source.split('~').slice(1).join('~'), one.state, one.code, one.total]);
    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02');
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });
    /** A ticket sold and paid in full. */
    const ticket = async (values: Record<string, unknown>) => shop.put('tickets', { status: 'paid', books_rate: '19', closed_at: '2026-03-02T12:00:00.000Z', ...values });

    it('2: sends no day until the owner has said that everything has one rate', async () => {
      const rule = `days:${shop.place}`;
      const res = await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/switches/${rule}`, { gear: 'self' });
      expect(res.statusCode, res.body).toBe(409);
      await shop.answer(`one-rate:${shop.place}`, 'no');
      expect((await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/switches/${rule}`, { gear: 'self' })).statusCode).toBe(409);
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      await shop.gear(rule, 'self');
    });

    it('Monday: a till, a gift card, a deposit, an order still open and a drawer that is short', async () => {
      const one = await ticket({ number: 'T1', net: '260.50', tax: '49.50', total: '310.00', paid: '310.00' });
      await shop.put('till_payments', cash(one, '310.00', '2026-03-02T12:00:00.000Z'));
      const two = await ticket({ number: 'T2', net: '504.20', tax: '95.80', total: '600.00', paid: '600.00', tip: '40.00' });
      await shop.put('till_payments', cash(two, '640.00', '2026-03-02T12:30:00.000Z', { method: 'card', took: '600.00', tip: '40.00' }));
      const three = await ticket({ number: 'T3', net: '35.30', tax: '6.70', total: '42.00', paid: '42.00' });
      await shop.put('till_payments', cash(three, '42.00', '2026-03-02T13:00:00.000Z', { method: 'gift_card' }));
      const four = await ticket({ number: 'T4', cards_sold: '50.00', total: '50.00', paid: '50.00' });
      await shop.put('till_payments', cash(four, '50.00', '2026-03-02T13:10:00.000Z', { method: 'card' }));
      await shop.put('shifts', { over_short: '-5.50', ended_at: '2026-03-02T22:00:00.000Z' });
      // Paid at 23:58, closed at 00:03.
      const late = await ticket({ number: 'T5', net: '16.81', tax: '3.19', total: '20.00', paid: '20.00', closed_at: '2026-03-03T00:03:00.000Z' });
      await shop.put('till_payments', cash(late, '20.00', '2026-03-02T23:58:00.000Z', { method: 'card' }));
      // The day is not over: nothing is written yet, also not in the first hours of the night.
      await shop.at('2026-03-02T23:59:00Z');
      await shop.at('2026-03-03T02:50:00Z');
      expect(await days()).toEqual([]);
      const open = (await shop.sends()).filter((send) => send.kind === 'opening');
      expect(open.map((send) => [send.state, send.code, send.total])).toEqual([['left-out', 'nothing-open', 0]]);
      await shop.at('2026-03-03T03:10:00Z');
      expect(await days()).toEqual([['2026-03-02~EUR', 'sent', null, 105650]]);
      expect(await shop.booked((await shop.day('2026-03-02'))!)).toEqual({ 'sales.1900': [80000, 15200], tips: [4000, 0], cards: [5000, 0], 'open.1900': [1681, 319], over: [-550, 0], 'm.cash': 30450, 'm.card': 71000, 'm.cards': 4200 });
      expect(shop.s.books.demo!.documents('acme').map((held) => [held.day, held.total, held.tax])).toEqual([['2026-03-02', 105650, 15519]]);
    });

    it('sends nothing twice', async () => {
      await shop.at('2026-03-03T03:30:00Z');
      await shop.at('2026-03-03T04:30:00Z');
      expect(await days()).toHaveLength(1);
      expect(both(await shop.document('2026-03-03'))).toEqual({ sales: { 'seller:sales.1900': [1681, 319], 'open.1900': [-1681, -319] }, money: {}, both: 0 });
    });

    it('Tuesday: the order from last night closes, a gift card is used, coffee comes back and its card does not', async () => {
      const sold = await ticket({ number: 'T6', net: '10.00', tax: '1.90', cards_sold: '50.00', total: '61.90', paid: '61.90', closed_at: '2026-03-03T09:00:00.000Z' });
      const paid = await shop.put('till_payments', cash(sold, '61.90', '2026-03-03T09:00:00.000Z'));
      await shop.put('till_refunds', { payment_id: paid, method: 'cash', amount: '11.90', tax: '1.90', made_at: '2026-03-03T10:00:00.000Z' });
      const used = await ticket({ number: 'T7', net: '50.00', tax: '9.50', total: '59.50', paid: '59.50', closed_at: '2026-03-03T11:00:00.000Z' });
      await shop.put('till_payments', cash(used, '50.00', '2026-03-03T11:00:00.000Z', { method: 'gift_card' }));
      await shop.put('till_payments', cash(used, '9.50', '2026-03-03T11:00:00.000Z'));
      // 8c: tax on top, delivery without; and the goods come back the day after.
      const order = await shop.put('orders', { number: 'S1', status: 'shipped', net: '100.00', tax: '8.25', delivery: '10.00', total: '118.25', paid: '118.25', books_rate: '8.25', state_code: 'TX', paid_at: '2026-03-03T15:00:00.000Z' });
      const online = await shop.put('shop_payments', cash(order, '118.25', '2026-03-03T15:00:00.000Z', { method: 'online', provider: 'stripe' }));
      // 11: paid online and picked up, with nothing left to pay at the door; and another where there was.
      const meal = await shop.put('pickups', { number: 'K1', status: 'picked_up', net: '25.21', tax: '4.79', total: '30.00', paid: '30.00', tax_rate: '19', picked_up_at: '2026-03-03T18:00:00.000Z' });
      const mealPaid = await shop.put('kitchen_payments', cash(meal, '30.00', '2026-03-03T17:00:00.000Z', { method: 'online', provider: 'stripe' }));
      await shop.put('pickups', { number: 'K2', status: 'picked_up', net: '8.40', tax: '1.60', total: '10.00', paid: '0.00', rest_taken: '10.00', rest_paid_by: 'card', tax_rate: '19', picked_up_at: '2026-03-03T18:30:00.000Z' });
      // 12: a month of 40.00, tax inside.
      const month = await shop.put('visits', { number: 'M1', status: 'done', total: '40.00', paid: '40.00', done_at: '2026-03-03T19:00:00.000Z' });
      const monthPaid = await shop.put('desk_payments', cash(month, '40.00', '2026-03-03T19:00:00.000Z', { method: 'online', provider: 'stripe' }));
      await shop.at('2026-03-04T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-03'))!)).toEqual({
        'sales.1900': [1681 + 5000 + 2521 + 840, 319 + 950 + 479 + 160],
        cards: [5000, 0],
        'open.1900': [-1681, -319],
        'sales.825.tx': [10000, 825],
        delivery: [1000, 0],
        memberships: [3361, 639],
        'm.cash': 6190 - 1190 + 950,
        'm.cards': 5000,
        'm.card': 1000,
        'm.online:stripe': 11825 + 3000 + 4000,
      });

      const back = await shop.put('shop_returns', { goods_back: '108.25', delivery_back: '0' });
      await shop.put('shop_refunds', { payment_id: online, back_id: back, method: 'online', amount: '108.25', refund_state: 'done', made_at: '2026-03-04T09:00:00.000Z' });
      await shop.set('orders', order, { paid: '10.00' });
      await shop.put('kitchen_refunds', { payment_id: mealPaid, method: 'online', amount: '10.00', refund_state: 'done', made_at: '2026-03-04T10:00:00.000Z' });
      await shop.set('pickups', meal, { paid: '20.00' });
      await shop.put('desk_refunds', { payment_id: monthPaid, method: 'online', amount: '40.00', refund_state: 'done', made_at: '2026-03-04T11:00:00.000Z' });
      // One that is only asked for has not gone.
      const asked = await ticket({ number: 'T8', net: '84.03', tax: '15.97', total: '100.00', paid: '100.00', closed_at: '2026-03-04T12:00:00.000Z' });
      const askedPaid = await shop.put('till_payments', cash(asked, '100.00', '2026-03-04T12:00:00.000Z', { method: 'online', provider: 'stripe' }));
      await shop.put('till_refunds', { payment_id: askedPaid, method: 'online', amount: '50.00', tax: '7.98', refund_state: 'asked', made_at: '2026-03-04T12:30:00.000Z' });
      await shop.at('2026-03-05T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-04'))!)).toEqual({
        'sales.825.tx': [-10000, -825],
        'sales.1900': [8403 - 840, 1597 - 160],
        memberships: [-3361, -639],
        'm.online:stripe': 10000 - 10825 - 1000 - 4000,
      });
      expect((await days()).every(([, state]) => state === 'sent')).toBe(true);
    });

    it('4 and 6: a deposit taxed as it comes, and an order paid by gift card that is cancelled', async () => {
      const visit = await shop.put('orders', { number: 'S2', status: 'paying', net: '42.02', tax: '7.98', total: '50.00', paid: '20.00', books_rate: '19' });
      await shop.put('shop_payments', cash(visit, '20.00', '2026-03-05T10:00:00.000Z', { method: 'online' }));
      const gone = await shop.put('orders', { number: 'S3', status: 'paying', net: '25.21', tax: '4.79', total: '30.00', paid: '30.00', books_rate: '19' });
      await shop.put('shop_payments', cash(gone, '30.00', '2026-03-05T11:00:00.000Z', { method: 'gift_card' }));
      await shop.at('2026-03-06T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-05'))!)).toEqual({ 'open.1900': [1681 + 2521, 319 + 479], 'm.online': 2000, 'm.cards': 3000 });

      // Nothing of a cancelled order has a day: it goes on the one it is seen, and only as a correction.
      await shop.set('orders', gone, { status: 'cancelled' });
      await shop.gear('corrections', 'self');
      await shop.set('orders', visit, { status: 'paid', paid: '50.00', paid_at: '2026-03-06T14:00:00.000Z' });
      await shop.put('shop_payments', cash(visit, '30.00', '2026-03-06T14:00:00.000Z'));
      await shop.at('2026-03-06T15:00:00Z');
      await shop.at('2026-03-07T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-06'))!)).toEqual({ 'sales.1900': [4202, 798], 'open.1900': [-1681 - 2521, -319 - 479], 'm.cash': 3000, 'm.cards': -3000 });
    });

    it('5: a tip that grows a day later, and a ticket typed in late for a day that went', async () => {
      const meal = await ticket({ number: 'T9', net: '38.66', tax: '7.34', total: '46.00', paid: '46.00', tip: '4.00', closed_at: '2026-03-07T20:00:00.000Z' });
      const paid = await shop.put('till_payments', cash(meal, '50.00', '2026-03-07T20:00:00.000Z', { method: 'card', took: '46.00', tip: '4.00' }));
      await shop.at('2026-03-08T03:10:00Z');
      await shop.set('tickets', meal, { tip: '6.00' });
      await shop.set('till_payments', paid, { amount: '52.00', tip: '6.00' });
      const late = await ticket({ number: 'T10', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', closed_at: '2026-03-07T21:00:00.000Z' });
      await shop.put('till_payments', cash(late, '11.90', '2026-03-07T21:00:00.000Z'));
      await shop.at('2026-03-08T12:00:00Z');
      expect(await shop.booked((await shop.day('2026-03-07'))!)).toEqual({ 'sales.1900': [3866, 734], tips: [400, 0], 'm.card': 5000 });
      expect(await shop.booked((await shop.day('2026-03-07', 2))!)).toEqual({ 'sales.1900': [1000, 190], 'm.cash': 1190 });
      await shop.at('2026-03-09T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-08'))!)).toEqual({ tips: [200, 0], 'm.card': 200 });
    });

    it('takes an order that does not add up out of its day, and sends it once it does', async () => {
      const fine = await ticket({ number: 'T11', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', closed_at: '2026-03-09T12:00:00.000Z' });
      await shop.put('till_payments', cash(fine, '11.90', '2026-03-09T12:00:00.000Z'));
      const wrong = await ticket({ number: 'T12', net: '20.00', tax: '3.80', total: '25.00', paid: '25.00', closed_at: '2026-03-09T13:00:00.000Z' });
      const paid = await shop.put('till_payments', cash(wrong, '25.00', '2026-03-09T13:00:00.000Z'));
      await shop.at('2026-03-10T03:10:00Z');
      const day = (await shop.day('2026-03-09'))!;
      expect([day.state, day.code, day.ref]).toEqual(['needs-you', 'does-not-add-up', 'order-total']);
      const entry = await shop.s.books.desk.entry(day.id);
      const blamed = (entry as { now: { rows: { tableName: string; rowKey: string; label: string }[] } | null }).now ?? (entry as never as { rightNow: { rows: { tableName: string; rowKey: string; label: string }[] } }).rightNow;
      expect(blamed!.rows.map((row) => row.label)).toEqual(['T12']);
      const [row] = blamed!.rows;
      // Its payment is the same order: both go out together, once.
      const rows = [row!, { ...row!, tableName: shop.s.t('till_payments'), rowKey: String(paid) }].map(({ tableName, rowKey }) => ({ connectionId: shop.s.connectionId, tableName, rowKey }));
      expect(await shop.s.books.sends.without(day.id, rows, 'the total is wrong', shop.s.ids['owner']!)).toBe('done');
      await shop.at('2026-03-10T04:20:00Z');
      expect((await shop.day('2026-03-09'))!.state).toBe('sent');
      expect(await shop.booked((await shop.day('2026-03-09'))!)).toEqual({ 'sales.1900': [1000, 190], 'm.cash': 1190 });
      const alone = (await shop.sends()).find((send) => send.source.includes('~tickets~'))!;
      expect([alone.state, alone.reason, alone.total]).toEqual(['left-out', 'the total is wrong', 2500]);
      // Put right: nothing of it goes on any day by itself.
      await shop.set('tickets', wrong, { total: '23.80', paid: '23.80' });
      await shop.set('till_payments', paid, { amount: '23.80', took: '23.80' });
      await shop.at('2026-03-10T12:00:00Z');
      await shop.at('2026-03-11T03:10:00Z');
      expect(await shop.day('2026-03-10')).toBeUndefined();
    });

    it('proves itself: every order is in the books as its rows say today, and what is not is named', async () => {
      const [proof] = await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' });
      expect({ differ: proof!.differ.map((one) => one.label), apart: proof!.apart.map((one) => [one.label, one.figures]), open: proof!.open }).toEqual({ differ: [], apart: [['T12', { 'sales.1900': [2000, 380], 'm.cash': 2380 }]], open: [] });
      expect(proof!.orders).toBe(18);

      // One figure of an order changes while corrections are off: named here, and its entry shown as changed.
      await shop.gear('corrections', 'off');
      const [first] = await shop.s.rows(`select id from ${shop.s.t('tickets').split('.').at(-1)!} where number = 'T1'`);
      await shop.set('tickets', Number(first!['id']), { net: '250.50', total: '300.00' });
      const [again] = await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' });
      expect(again!.differ.map((one) => [one.label, one.figures])).toEqual([['T1', { 'sales.1900': [-1000, 0] }]]);
      const page = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=2026-03-01&to=2026-03-31`);
      const { apps } = page.json() as { apps: { equal: boolean; differ: ({ say: string } & Record<string, unknown>)[] }[] };
      expect([apps[0]!.equal, apps[0]!.differ.map(({ say: _say, ...one }) => one)], page.body).toEqual([false, JSON.parse(JSON.stringify(again!.differ.map(({ byHand: _byHand, ...one }) => one)))]);
      expect(apps[0]!.differ[0]!.say).toBe('It was changed after it went, and corrections are switched off. Switch them on. Or put it right in the books by hand, and then say here that you have seen to it.');
      expect((await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=2025-01-01&to=2026-03-31`)).statusCode).toBe(422);
      expect(await shop.sources.changedHere!(shop.channel, (await shop.day('2026-03-02'))!)).toBe(true);
      expect(await shop.sources.changedHere!(shop.channel, (await shop.day('2026-03-09'))!)).toBe(false);
    });
  });
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the start, and what is no trade at all, on ${dialect}`, () => {
    let shop: Shop;
    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02');
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });

    it('writes down what was open on the evening before, and counts from there', async () => {
      // Money here, sale to come; sold and still to be paid; and one that was over and done with.
      const deposit = await shop.put('orders', { number: 'O1', status: 'paying', net: '42.02', tax: '7.98', total: '50.00', paid: '20.00', books_rate: '19' });
      await shop.put('shop_payments', cash(deposit, '20.00', '2026-02-27T10:00:00.000Z'));
      const owed = await shop.put('orders', { number: 'O2', status: 'shipped', net: '100.00', tax: '19.00', total: '119.00', paid: '0.00', books_rate: '19', paid_at: '2026-02-26T10:00:00.000Z' });
      const done = await shop.put('orders', { number: 'O3', status: 'shipped', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', books_rate: '19', paid_at: '2026-02-26T10:00:00.000Z' });
      const donePaid = await shop.put('shop_payments', cash(done, '11.90', '2026-02-26T10:00:00.000Z'));
      // Sent, and only a try stands for its money: whoever tries things out goes on to the end, so it is no sale.
      const tried = await shop.put('orders', { number: 'O4', status: 'shipped', net: '20.00', tax: '3.80', total: '23.80', paid: '23.80', books_rate: '19', paid_at: '2026-02-26T10:00:00.000Z' });
      await paidOnline(shop, { orders: 'orders', order: tried, payments: 'shop_payments' }, { amount: '23.80', paid_at: '2026-02-26T10:00:00.000Z' }, 'test');
      // An old one nobody came for: it was income long before the books began.
      const lost = await shop.put('visits', { number: 'V1', status: 'no_show', total: '40.00', paid: '10.00' });
      await shop.put('desk_payments', cash(lost, '10.00', '2026-02-20T10:00:00.000Z'));
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      await shop.gear(`days:${shop.place}`, 'self');
      await shop.gear('corrections', 'self');
      await shop.at('2026-03-02T10:00:00Z');
      const [opening] = (await shop.sends()).filter((one) => one.kind === 'opening');
      expect([opening!.state, opening!.day, opening!.total]).toEqual(['left-out', '2026-03-01', 2000 - 11900]);
      expect(await shop.booked(opening!)).toEqual({ 'open.1900': [1681, 319], open: [-11900, 0] });

      await shop.set('orders', deposit, { status: 'paid', paid: '50.00', paid_at: '2026-03-02T12:00:00.000Z' });
      await shop.put('shop_payments', cash(deposit, '30.00', '2026-03-02T12:00:00.000Z'));
      await shop.put('shop_payments', cash(owed, '119.00', '2026-03-02T13:00:00.000Z', { method: 'transfer' }));
      await shop.set('orders', owed, { paid: '119.00' });
      await shop.put('shop_refunds', { payment_id: donePaid, method: 'cash', amount: '11.90', made_at: '2026-03-02T14:00:00.000Z' });
      await shop.set('orders', done, { paid: '0.00' });
      await shop.at('2026-03-03T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-02'))!)).toEqual({ 'sales.1900': [4202 - 1000, 798 - 190], 'open.1900': [-1681, -319], open: [11900, 0], 'm.cash': 3000 - 1190, 'm.transfer': 11900 });
      expect((await shop.day('2026-03-02'))!.state).toBe('sent');
    });

    it('books a deposit kept after a no-show as income, on the day it is seen', async () => {
      const visit = await shop.put('visits', { number: 'V2', status: 'booked', total: '40.00', paid: '10.00' });
      await shop.put('desk_payments', cash(visit, '10.00', '2026-03-03T10:00:00.000Z'));
      await shop.at('2026-03-04T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-03'))!)).toEqual({ 'open.1900': [840, 160], 'm.cash': 1000 });
      await shop.set('visits', visit, { status: 'no_show' });
      const [between] = await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' });
      expect([between!.differ, between!.waiting.map((one) => [one.label, one.figures])]).toEqual([[], [['V2', { memberships: [840, 160] }]]]);
      await shop.at('2026-03-04T12:00:00Z');
      await shop.at('2026-03-05T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-04'))!)).toEqual({ 'open.1900': [-840, -160], memberships: [840, 160] });
    });

    it('keeps a sale that somebody tries a payment on afterwards, and books nothing of the try', async () => {
      const visit = await shop.put('visits', { number: 'V3', status: 'done', total: '40.00', paid: '40.00', done_at: '2026-03-04T10:00:00.000Z' });
      await shop.put('desk_payments', cash(visit, '40.00', '2026-03-04T10:00:00.000Z'));
      await shop.at('2026-03-05T03:20:00Z');
      const went = (await shop.sends()).find((one) => one.kind === 'takings' && one.source.includes('2026-03-04') && one.state === 'sent' && one.total === 4000)!;
      const before = [(await shop.sends()).length, await shop.allBooked()];
      await paidOnline(shop, { orders: 'visits', order: visit, payments: 'desk_payments' }, { amount: '1.00', paid_at: '2026-03-04T11:00:00.000Z' }, 'test');
      for (const time of ['2026-03-05T03:40:00Z', '2026-03-05T04:00:00Z']) await shop.at(time);
      const [proof] = await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' });
      expect([proof!.differ, proof!.waiting, proof!.tried]).toEqual([[], [], []]);
      expect(await shop.sources.changedHere!(shop.channel, went)).toBe(false);
      expect([(await shop.sends()).length, await shop.allBooked()]).toEqual(before);
      // And what is given back of it later is booked like any other.
      const paid = (await shop.s.rows(`select id from ${shop.s.t('desk_payments').split('.').at(-1)!} where order_id = ${String(visit)} and method = 'cash'`))[0]!;
      await shop.put('desk_refunds', { payment_id: Number(paid['id']), method: 'cash', amount: '10.00', made_at: '2026-03-05T09:00:00.000Z' });
      expect((await shop.document('2026-03-05')).money).toEqual([{ line: 'cash', amount: -1000 }]);
      await shop.s.rows(`delete from ${shop.s.t('desk_refunds').split('.').at(-1)!}`).catch(() => undefined);
    });

    it('holds the days once a second rate turns up within a week, and goes on with the owner\'s word', async () => {
      const two = await shop.put('tickets', { number: 'X1', status: 'paid', net: '10.00', tax: '0.70', total: '10.70', paid: '10.70', books_rate: '7', closed_at: '2026-03-05T12:00:00.000Z' });
      await shop.put('till_payments', cash(two, '10.70', '2026-03-05T12:00:00.000Z'));
      const one = await shop.put('tickets', { number: 'X2', status: 'paid', net: '10.00', tax: '1.90', total: '11.90', paid: '11.90', books_rate: '19', closed_at: '2026-03-05T12:10:00.000Z' });
      await shop.put('till_payments', cash(one, '11.90', '2026-03-05T12:10:00.000Z'));
      await shop.at('2026-03-06T03:10:00Z');
      expect(await shop.day('2026-03-05')).toBeUndefined();
      expect((await shop.sources.questions(shop.channel))[0]).toMatchObject({ about: '700+1900' });
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      await shop.at('2026-03-06T03:30:00Z');
      // The new rate has no account yet: the day waits for one and says for which line.
      expect(await shop.day('2026-03-05')).toMatchObject({ state: 'needs-you', code: 'no-match', ref: 'seller:sales.700' });
      // A way that only an order's own row names, for what was due as it went out, is there to be matched too.
      await shop.put('pickups', { number: 'K1', status: 'picked_up', net: '8.40', tax: '1.60', total: '10.00', paid: '0.00', rest_taken: '10.00', rest_paid_by: 'meal-card', tax_rate: '19', picked_up_at: '2026-02-27T18:30:00.000Z' });
      expect((await shop.sources.lines(shop.channel)).map((line) => line.line)).toEqual(expect.arrayContaining(['seller:sales.700', 'meal-card']));
      // A week later only one rate is left: nobody is asked again.
      expect((await shop.sources.questions(shop.channel))[0]).toMatchObject({ about: '700+1900' });
    });
  });
}
