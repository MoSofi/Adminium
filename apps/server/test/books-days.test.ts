// SPDX-License-Identifier: MIT
/**
 * A business's days through the whole server: rows in the app's own tables,
 * the clock going round, and the entries that arrive in the books. The twelve
 * cases are the ones of `books-figures.test.ts`, here from the rows up, on
 * each database.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { both, openShop, type Shop } from './books-days.helpers.js';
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
      expect(open.map((send) => [send.state, send.code, send.total])).toEqual([['left-out', 'opening', 0]]);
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
  });
}
