// SPDX-License-Identifier: MIT
/**
 * An order with more than one tax rate: each rate a line of its own, what came
 * back taken from the rate it was sold at, and nothing asked that the app says
 * itself. A till says it on the refund's own row, a shop on the row it links to.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { booksRepo } from '@adminium/meta';

import { both, openShop, SEVERAL, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_RATES_FLOOR }));

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an order with more than one tax rate, on ${dialect}`, () => {
    let shop: Shop;
    beforeAll(async () => {
      const manifest = SEVERAL() as { books: { takings: { id: string; refunds: Record<string, unknown> }[] } } & Record<string, unknown>;
      // This till gives a gift card's money back too. One that never does (`only` its sales) has its day held instead: books-figures.
      manifest.books.takings.find((one) => one.id === 'tickets')!.refunds['only'] = ['sales', 'cards'];
      shop = await openShop(dialect, '2026-03-02', manifest);
      for (const [line, bp] of [['seller:sales.1900', 1900], ['seller:sales.700', 700], ['open.700', 700]] as const) await booksRepo(shop.s.meta).setMatch(shop.channel.id, { line, account: line.startsWith('open') ? 'acc-cards' : 'acc-sales', taxCode: 'tax-20', rateBp: bp }, 'test', Date.now());
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });
    const on = (day: number, time = '12:00') => `2026-03-0${String(day)}T${time}:00.000Z`;
    const booked = async (day: number) => {
      const send = await shop.day(`2026-03-0${String(day)}`);
      return send === undefined ? null : shop.booked(send);
    };
    let ticket = 0;
    let paid = 0;

    it('asks nothing about rates, and its days can be switched on', async () => {
      const asked = (await shop.sources.questions(shop.channel)).map((one) => one.question);
      expect(asked).toContain('day-ends');
      expect(asked).not.toContain(`one-rate:${shop.place}`);
      await shop.gear(`days:${shop.place}`, 'self');
      await shop.gear('corrections', 'self');
    });

    it('books food and drink of one ticket at their own rates, and nothing for a rate without sales', async () => {
      // 20.00 + 1.40 at 7 %, 10.00 + 1.90 at 19 %, a gift card of 50.00; the third rate is empty.
      ticket = await shop.put('tickets', { number: 'T1', status: 'paid', closed_at: on(2), net: '10.00', tax: '1.90', books_rate: '19', net_2: '20.00', tax_2: '1.40', rate_2: '7', cards_sold: '50.00', total: '83.30', paid: '83.30' });
      paid = await shop.put('till_payments', { order_id: ticket, method: 'cash', amount: '83.30', took: '83.30', paid_at: on(2) });
      const other = await shop.put('tickets', { number: 'T2', status: 'paid', closed_at: on(2), net: '5.00', tax: '0.95', books_rate: '19', net_2: '0', tax_2: '0', rate_2: '7', total: '5.95', paid: '5.95' });
      await shop.put('till_payments', { order_id: other, method: 'card', amount: '5.95', took: '5.95', paid_at: on(2) });
      await shop.at('2026-03-03T03:10:00Z');
      expect(await booked(2)).toEqual({ 'sales.1900': [1500, 285], 'sales.700': [2000, 140], cards: [5000, 0], 'm.cash': 8330, 'm.card': 595 });
      expect((await shop.day('2026-03-02'))!.state).toBe('sent');
      // One line for each rate is all that whoever keeps the books sees of it.
      expect((await shop.sources.lines(shop.channel)).map((one) => one.line).filter((line) => line.includes(':sales'))).toEqual(['seller:sales.1900', 'seller:sales.700']);
    });

    it('takes a drink that came back from its own rate, then the rest of the ticket', async () => {
      await shop.put('till_refunds', { payment_id: paid, method: 'cash', amount: '5.95', net_1: '5.00', tax_1: '0.95', net_2: '0', tax_2: '0', made_at: on(3) });
      await shop.at('2026-03-04T03:10:00Z');
      expect(await booked(3)).toEqual({ 'sales.1900': [-500, -95], 'm.cash': -595 });
      await shop.put('till_refunds', { payment_id: paid, method: 'cash', amount: '27.35', net_1: '5.00', tax_1: '0.95', net_2: '20.00', tax_2: '1.40', made_at: on(4) });
      await shop.at('2026-03-05T03:10:00Z');
      expect(await booked(4)).toEqual({ 'sales.1900': [-500, -95], 'sales.700': [-2000, -140], 'm.cash': -2735 });
    });

    it('reads what came back of each rate from the row a refund links to', async () => {
      // Sold in Texas: a place stands beside each rate, and the delivery has none.
      const order = await shop.put('orders', { number: 'O1', status: 'paid', paid_at: on(5), net: '100.00', tax: '8.25', books_rate: '8.25', net_2: '40.00', tax_2: '0.80', rate_2: '2', state_code: 'TX', delivery: '10.00', total: '159.05', paid: '159.05' });
      const card = await shop.put('shop_payments', { order_id: order, method: 'card', amount: '159.05', paid_at: on(5) });
      expect(both(await shop.document('2026-03-05'))).toEqual({ sales: { 'seller:sales.825.tx': [10000, 825], 'seller:sales.200.tx': [4000, 80], 'seller:delivery': [1000, 0] }, money: { card: 15905 }, both: 15905 });
      await booksRepo(shop.s.meta).setMatch(shop.channel.id, { line: 'seller:sales.200.tx', account: 'acc-sales', taxCode: 'tax-20', rateBp: 200 }, 'test', Date.now());
      await shop.at('2026-03-06T03:10:00Z');
      const back = await shop.put('shop_returns', { goods_back: '0', books_back: '20.40', delivery_back: '0' });
      await shop.put('shop_refunds', { payment_id: card, back_id: back, method: 'card', amount: '20.40', made_at: on(6) });
      await shop.set('orders', order, { paid: '138.65' });
      await shop.at('2026-03-07T03:10:00Z');
      expect(await booked(6)).toEqual({ 'sales.200.tx': [-2000, -40], 'm.card': -2040 });
    });

    it('holds a ticket whose rates do not come to its total, and lets the day go once they do', async () => {
      const wrong = await shop.put('tickets', { number: 'T9', status: 'paid', closed_at: on(7), net: '10.00', tax: '1.90', books_rate: '19', net_2: '10.00', tax_2: '0.50', rate_2: '7', total: '22.60', paid: '22.60' });
      await shop.put('till_payments', { order_id: wrong, method: 'cash', amount: '22.60', took: '22.60', paid_at: on(7) });
      await shop.at('2026-03-08T03:10:00Z');
      const held = (await shop.day('2026-03-07'))!;
      expect([held.state, held.code, held.ref]).toEqual(['needs-you', 'does-not-add-up', 'order-total']);
      await shop.set('tickets', wrong, { tax_2: '0.70' });
      await shop.at('2026-03-08T05:30:00Z');
      expect((await shop.day('2026-03-07'))!.state).toBe('sent');
      expect(await booked(7)).toEqual({ 'sales.1900': [1000, 190], 'sales.700': [1000, 70], 'm.cash': 2260 });
    });

    it('holds a refund that hands out more than it says came back, and lets the day go once it does not', async () => {
      const order = await shop.put('tickets', { number: 'T10', status: 'paid', closed_at: on(8), net: '10.00', tax: '1.90', books_rate: '19', net_2: '10.00', tax_2: '0.70', rate_2: '7', total: '22.60', paid: '22.60' });
      const cash = await shop.put('till_payments', { order_id: order, method: 'cash', amount: '22.60', took: '22.60', paid_at: on(8) });
      await shop.at('2026-03-09T03:10:00Z');
      expect((await shop.day('2026-03-08'))!.state).toBe('sent');
      const back = await shop.put('till_refunds', { payment_id: cash, method: 'cash', amount: '8.95', net_1: '5.00', tax_1: '0.95', net_2: '0', tax_2: '0', made_at: on(9) });
      await shop.at('2026-03-10T03:10:00Z');
      const held = (await shop.day('2026-03-09'))!;
      expect([held.state, held.code, held.ref]).toEqual(['needs-you', 'does-not-add-up', 'refund-total']);
      await shop.set('till_refunds', back, { net_2: '2.80', tax_2: '0.20' });
      await shop.at('2026-03-10T05:30:00Z');
      expect((await shop.day('2026-03-09'))!.state).toBe('sent');
      expect(await booked(9)).toEqual({ 'sales.1900': [-500, -95], 'sales.700': [-280, -20], 'm.cash': -895 });
    });

    it('lets a refund go whose rest is of a part it has no sum for, or was rounded to a coin, and says the first with the entry', async () => {
      const order = await shop.put('tickets', { number: 'T8', status: 'paid', closed_at: '2026-03-11T12:00:00.000Z', net: '20.00', tax: '3.80', books_rate: '19', net_2: '20.00', tax_2: '1.40', rate_2: '7', cards_sold: '50.00', total: '95.20', paid: '95.20' });
      const cash = await shop.put('till_payments', { order_id: order, method: 'cash', amount: '95.20', took: '95.20', paid_at: '2026-03-11T12:00:00.000Z' });
      const first = { payment_id: cash, method: 'cash', net_1: '10.00', tax_1: '1.90', net_2: '0', tax_2: '0', made_at: '2026-03-12T09:00:00.000Z' };
      await shop.put('till_refunds', { ...first, amount: '61.90' });
      await shop.put('till_refunds', { ...first, net_1: '9.98', amount: '11.90', made_at: '2026-03-12T10:00:00.000Z' });
      await shop.at('2026-03-13T03:10:00Z');
      const send = (await shop.day('2026-03-12'))!;
      expect(send.state).toBe('sent');
      expect(await shop.booked(send)).toMatchObject({ cards: [-5000, 0] });
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/entries/${send.id}`);
      expect((res.json() as { refundsOff: unknown[] }).refundsOff).toEqual([expect.objectContaining({ label: 'T8', currency: 'EUR', decimals: 2, total: 5000, say: expect.stringMatching(/^T8: .*50\.00/) })]);
      expect(res.body).not.toContain('"why":"unnamed"');
    });

    it('agrees with the app over the month', async () => {
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=2026-03-01&to=2026-03-31`);
      expect(res.statusCode, res.body).toBe(200);
      const { equal, differ, open } = (res.json() as { apps: { equal: boolean; differ: unknown[]; open: unknown[] }[] }).apps[0]!;
      expect({ equal, differ, open }).toEqual({ equal: true, differ: [], open: [] });
    });
  });
}
