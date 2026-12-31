// SPDX-License-Identifier: MIT
/**
 * An order that says its own tax rate: nobody is asked whether all have one,
 * one that says none is booked at the rate its line is matched with, and one
 * with a tax and no rate stops its day. Beside it, visits whose deposit went
 * back in part before the visit, by a payment row that is money given back.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { booksRepo } from '@adminium/meta';

import { openShop, SELLER, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_OWN_RATE_FLOOR }));

type Column = Record<string, unknown>;
interface Doc {
  compatibility: Record<string, unknown>;
  requiredSchema: { tables: { ref: string; columns: Column[] }[] };
  books: { takings: ({ id: string } & Record<string, unknown>)[]; drawers?: unknown };
}
const only = (id: string, change: (doc: Doc, entry: Record<string, unknown>) => void): Record<string, unknown> => {
  const doc = JSON.parse(JSON.stringify(SELLER())) as Doc;
  doc.compatibility['minAdminiumVersion'] = '0.4.33';
  doc.books.takings = doc.books.takings.filter((one) => one.id === id);
  change(doc, doc.books.takings[0]!);
  return doc as unknown as Record<string, unknown>;
};
const columns = (doc: Doc, table: string): Column[] => doc.requiredSchema.tables.find((one) => one.ref === table)!.columns;

const OWN = (own: boolean) =>
  only('pickups', (doc, entry) => {
    const rate = columns(doc, 'pickups').find((one) => one['ref'] === 'tax_rate')!;
    delete rate['default'];
    rate['nullable'] = true;
    if (own) entry['ownRate'] = true;
  });
const GIVEN_BACK = () =>
  only('visits', (doc, entry) => {
    columns(doc, 'desk_payments').push({ ref: 'kind', type: 'enum', enum: ['payment', 'refund'], default: 'payment' });
    entry['money'] = { minus: { column: 'kind', in: ['refund'] } };
  });

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an order that says its own tax rate, on ${dialect}`, () => {
    let shop: Shop;
    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02', OWN(true));
      for (const [line, bp] of [['seller:sales', 1900], ['seller:sales.700', 700]] as const) await booksRepo(shop.s.meta).setMatch(shop.channel.id, { line, account: 'acc-sales', taxCode: 'tax-20', rateBp: bp }, 'test', Date.now());
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });
    const sell = async (day: string, number: string, sums: { total: string; net: string; tax: string; tax_rate: string | null }): Promise<number> => {
      const order = await shop.put('pickups', { number, status: 'picked_up', picked_up_at: `${day}T12:00:00.000Z`, paid: sums.total, ...sums });
      await shop.put('kitchen_payments', { order_id: order, method: 'cash', amount: sums.total, paid_at: `${day}T12:00:00.000Z` });
      return order;
    };
    const lines = async () => (await shop.sources.lines(shop.channel)).filter((one) => one.line.includes(':sales')).map((one) => [one.line, one.taxed, one.rateBp]).sort();

    it('asks nothing about rates, whatever rates its orders have', async () => {
      expect((await shop.sources.questions(shop.channel)).map((one) => one.question)).not.toContain(`one-rate:${shop.place}`);
      await shop.gear(`days:${shop.place}`, 'self');
      await shop.gear('corrections', 'self');
      await sell('2026-03-02', 'A1', { total: '11.90', net: '10.00', tax: '1.90', tax_rate: '19' });
      await sell('2026-03-02', 'A2', { total: '21.40', net: '20.00', tax: '1.40', tax_rate: '7' });
      expect(await lines()).toEqual([['seller:sales.1900', true, 1900], ['seller:sales.700', true, 700]]);
      expect((await shop.sources.questions(shop.channel)).map((one) => one.question)).not.toContain(`one-rate:${shop.place}`);
    });

    it('books one that says none at the rate its line is matched with, and names that line once there is one', async () => {
      await sell('2026-03-02', 'A3', { total: '11.90', net: '11.90', tax: '0', tax_rate: null });
      expect(await lines()).toEqual([['seller:sales', true, null], ['seller:sales.1900', true, 1900], ['seller:sales.700', true, 700]]);
      await shop.at('2026-03-03T03:10:00Z');
      const send = (await shop.day('2026-03-02'))!;
      expect([send.state, send.code]).toEqual(['sent', null]);
      expect(await shop.booked(send)).toEqual({ sales: [1000, 190], 'sales.1900': [1000, 190], 'sales.700': [2000, 140], 'm.cash': 4520 });
    });

    it('holds a day with a tax and no rate beside it, names the order, and goes on once it says one', async () => {
      const wrong = await sell('2026-03-03', 'A4', { total: '11.90', net: '10.00', tax: '1.90', tax_rate: null });
      await shop.at('2026-03-04T03:10:00Z');
      const held = (await shop.day('2026-03-03'))!;
      expect([held.state, held.ref]).toEqual(['needs-you', 'order-rate']);
      await shop.set('pickups', wrong, { tax_rate: '19' });
      await shop.at('2026-03-04T05:30:00Z');
      expect((await shop.day('2026-03-03'))!.state).toBe('sent');
      expect(await shop.booked((await shop.day('2026-03-03'))!)).toEqual({ 'sales.1900': [1000, 190], 'm.cash': 1190 });
    });
  });

  describe.skipIf(!available)(`an order whose rate is not said to be its own, on ${dialect}`, () => {
    let shop: Shop;
    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02', OWN(false));
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });
    it('is asked about, and an empty rate is none, as before', async () => {
      expect((await shop.sources.questions(shop.channel)).map((one) => one.question)).toContain(`one-rate:${shop.place}`);
      await shop.put('pickups', { number: 'B1', status: 'picked_up', picked_up_at: '2026-03-02T12:00:00.000Z', total: '10.00', net: '10.00', tax: '0', tax_rate: null, paid: '10.00' });
      expect((await shop.sources.lines(shop.channel)).map((one) => one.line).filter((line) => line.includes(':sales'))).toEqual(['seller:sales.0']);
    });
  });

  // 2 March: a deposit of 50.00. 3 March: 20.00 of it handed back. 5 March: the visit, settled as it stands.
  describe.skipIf(!available).each([
    ['corrections on, books that saw the deposit', 'self', '2026-03-02'],
    ['corrections off, books that saw the deposit', 'off', '2026-03-02'],
    ['corrections on, books begun after the money went back', 'self', '2026-03-04'],
    ['corrections off, books begun after the money went back', 'off', '2026-03-04'],
  ] as const)(`money given back between a deposit and its visit, on ${dialect}: %s`, (_, corrections, start) => {
    let shop: Shop;
    beforeAll(async () => {
      shop = await openShop(dialect, start, GIVEN_BACK());
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });
    it('takes its part of the sale on the day of the visit', async () => {
      const visit = await shop.put('visits', { number: 'V1', status: 'booked', total: '50.00' });
      await shop.put('desk_payments', { order_id: visit, method: 'cash', kind: 'payment', amount: '50.00', paid_at: '2026-03-02T12:00:00.000Z' });
      await shop.put('desk_payments', { order_id: visit, method: 'cash', kind: 'refund', amount: '20.00', paid_at: '2026-03-03T12:00:00.000Z' });
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      await shop.gear(`days:${shop.place}`, 'self');
      await shop.gear('corrections', corrections);
      await shop.at('2026-03-03T03:10:00Z'.replace('2026-03-03', start === '2026-03-02' ? '2026-03-03' : '2026-03-05'));
      if (start === '2026-03-02') await shop.at('2026-03-04T03:10:00Z');
      await shop.set('visits', visit, { status: 'done', done_at: '2026-03-05T12:00:00.000Z' });
      await shop.at('2026-03-06T03:10:00Z');
      const send = (await shop.day('2026-03-05'))!;
      expect([send.state, send.code]).toEqual(['sent', null]);
      expect((await shop.booked(send))['memberships']).toEqual([2521, 479]);
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=2026-03-01&to=2026-03-31`);
      expect(res.statusCode, res.body).toBe(200);
      const { differ, open } = (res.json() as { apps: { differ: unknown[]; open: unknown[] }[] }).apps[0]!;
      expect({ differ, open }).toEqual({ differ: [], open: [] });
    });
  });
}
