// SPDX-License-Identifier: MIT
/**
 * Money given back before the sale, in an app where it is owed again: only
 * money, and the sale is the order's total. Beside it an app that does not
 * say so, where the sale is what was kept.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { openShop, SELLER, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_EARLY_FLOOR }));

type Table = { ref: string; columns: Record<string, unknown>[] };
const EARLY = (): Record<string, unknown> => {
  const manifest = JSON.parse(JSON.stringify(SELLER())) as { compatibility: Record<string, unknown>; requiredSchema: { tables: Table[] }; books: { takings: { id: string; sold: { at: string }; refunds: Record<string, unknown> }[] } };
  manifest.compatibility['minAdminiumVersion'] = '0.4.24';
  manifest.requiredSchema.tables.find((one) => one.ref === 'kitchen_refunds')!.columns.push({ ref: 'refund_done_at', type: 'timestamptz', nullable: true });
  const entry = (id: string) => manifest.books.takings.find((one) => one.id === id)!;
  Object.assign(entry('pickups').refunds, { beforeSale: 'money', done: 'refund_done_at' });
  entry('orders').refunds['beforeSale'] = 'money';
  entry('orders').sold.at = 'paid';
  return manifest as unknown as Record<string, unknown>;
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`money given back before the sale, on ${dialect}`, () => {
    let shop: Shop;
    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02', EARLY());
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });
    const on = (day: number, time = '12:00') => `2026-03-0${String(day)}T${time}:00.000Z`;
    const booked = async (day: number) => {
      const send = await shop.day(`2026-03-0${String(day)}`);
      return send === undefined ? null : shop.booked(send);
    };
    const proof = async () => {
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=2026-03-01&to=2026-03-31`);
      expect(res.statusCode, res.body).toBe(200);
      const { equal, differ, open } = (res.json() as { apps: { equal: boolean; differ: unknown[]; open: { label: string }[] }[] }).apps[0]!;
      return { equal, differ, open: open.map((one) => one.label) };
    };

    it('books a pickup, a transfer in two parts and a visit, each in its own way', async () => {
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      await shop.gear(`days:${shop.place}`, 'self');
      await shop.gear('corrections', 'self');
      // Online Ordering's: 32.40, of it 10.00 paid, 4.00 back, 26.40 at pickup.
      const meal = await shop.put('pickups', { number: 'meal', total: '32.40', net: '27.23', tax: '5.17', tax_rate: '19', paid: '10.00' });
      const card = await shop.put('kitchen_payments', { order_id: meal, method: 'card', amount: '10.00', paid_at: on(2, '10:00') });
      // The same day it is picked up on, and hours before.
      const same = await shop.put('pickups', { number: 'same', total: '11.90', net: '10.00', tax: '1.90', tax_rate: '19', paid: '11.90', status: 'picked_up', picked_up_at: on(2, '18:00') });
      const paid = await shop.put('kitchen_payments', { order_id: same, method: 'cash', amount: '13.90', paid_at: on(2, '09:00') });
      await shop.put('kitchen_refunds', { payment_id: paid, method: 'cash', amount: '2.00', made_at: on(2, '17:00') });
      // The shop's: 29.00, of it 10.00 paid, 4.00 back, 23.00 paid.
      const order = await shop.put('orders', { number: 'order', status: 'paying', total: '29.00', net: '24.37', tax: '4.63', books_rate: '19', paid: '10.00' });
      const part = await shop.put('shop_payments', { order_id: order, method: 'transfer', amount: '10.00', paid_at: on(2, '10:00') });
      // A visit of an app that doesn't say the word: what is kept is the sale.
      const visit = await shop.put('visits', { number: 'visit', total: '30.00' });
      const deposit = await shop.put('desk_payments', { order_id: visit, method: 'card', amount: '30.00', paid_at: on(2, '10:00') });
      await shop.at('2026-03-03T03:10:00Z');
      expect(await booked(2)).toEqual({ 'sales.1900': [1000, 190], 'open.1900': [4201, 799], 'm.card': 4000, 'm.cash': 1190, 'm.transfer': 1000 });

      await shop.put('kitchen_refunds', { payment_id: card, method: 'card', amount: '4.00', made_at: on(3) });
      await shop.set('pickups', meal, { paid: '6.00' });
      await shop.put('shop_refunds', { payment_id: part, method: 'transfer', amount: '4.00', made_at: on(3) });
      await shop.set('orders', order, { paid: '6.00' });
      await shop.put('desk_refunds', { payment_id: deposit, method: 'card', amount: '5.00', made_at: on(3) });
      await shop.at('2026-03-04T03:10:00Z');
      expect(await booked(3)).toEqual({ 'open.1900': [-1092, -208], 'm.card': -900, 'm.transfer': -400 });

      await shop.put('kitchen_payments', { order_id: meal, method: 'cash', amount: '26.40', paid_at: on(4) });
      await shop.set('pickups', meal, { paid: '32.40', status: 'picked_up', picked_up_at: on(4) });
      await shop.put('shop_payments', { order_id: order, method: 'transfer', amount: '23.00', paid_at: on(4) });
      await shop.set('orders', order, { paid: '29.00', status: 'paid' });
      await shop.set('visits', visit, { status: 'done', done_at: on(4) });
      await shop.at('2026-03-05T03:10:00Z');
      expect(await booked(4)).toEqual({ 'sales.1900': [2723 + 2437, 517 + 463], memberships: [2101, 399], 'open.1900': [-3109, -591], 'm.cash': 2640, 'm.transfer': 2300 });
      expect(await proof()).toEqual({ equal: true, differ: [], open: [] });
    });

    it('goes by when a refund was made where its money went after the sale; one made after it takes its part', async () => {
      const meal = await shop.put('pickups', { number: 'later', total: '11.90', net: '10.00', tax: '1.90', tax_rate: '19', paid: '11.90', status: 'picked_up', picked_up_at: on(5, '13:00') });
      const card = await shop.put('kitchen_payments', { order_id: meal, method: 'card', amount: '11.90', paid_at: on(5, '09:00') });
      await shop.put('kitchen_payments', { order_id: meal, method: 'cash', amount: '4.00', paid_at: on(5, '13:00') });
      await shop.put('kitchen_refunds', { payment_id: card, method: 'card', amount: '4.00', made_at: on(5, '10:00'), refund_done_at: on(6, '10:00'), refund_state: 'done' });
      await shop.at('2026-03-06T03:10:00Z');
      expect(await booked(5)).toEqual({ 'sales.1900': [1000, 190], 'open.1900': [336, 64], 'm.card': 1190, 'm.cash': 400 });
      await shop.at('2026-03-07T03:10:00Z');
      expect(await booked(6)).toEqual({ 'open.1900': [-336, -64], 'm.card': -400 });
      await shop.put('kitchen_refunds', { payment_id: card, method: 'card', amount: '1.19', made_at: on(7, '10:00') });
      await shop.set('pickups', meal, { paid: '10.71' });
      await shop.at('2026-03-08T03:10:00Z');
      expect(await booked(7)).toEqual({ 'sales.1900': [-100, -19], 'm.card': -119 });
      expect(await proof()).toEqual({ equal: true, differ: [], open: [] });
    });
  });
}
