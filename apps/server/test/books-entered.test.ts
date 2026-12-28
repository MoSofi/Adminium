// SPDX-License-Identifier: MIT
/**
 * An app in which not every payment is entered: its owner is asked, and what
 * was never entered is in no entry, but named. Beside it a refund that is
 * asked for on one day and goes on another.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { turned } from '../src/books/takings/standing.js';
import { openShop, SELLER, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_CARDS_FLOOR }));

type Table = { ref: string; columns: Record<string, unknown>[] };
/** Its visits are paid at the desk, or by an app beside it; and its refunds say when they went. */
const DESK = (): Record<string, unknown> => {
  const manifest = JSON.parse(JSON.stringify(SELLER())) as { compatibility: Record<string, unknown>; requiredSchema: { tables: Table[] }; books: { takings: { id: string; refunds: Record<string, unknown>; unentered?: string }[] } };
  manifest.compatibility['minAdminiumVersion'] = '0.4.23';
  manifest.requiredSchema.tables.find((one) => one.ref === 'desk_refunds')!.columns.push({ ref: 'refund_done_at', type: 'timestamptz', nullable: true });
  const visits = manifest.books.takings.find((one) => one.id === 'visits')!;
  visits.unentered = 'ask';
  visits.refunds['done'] = 'refund_done_at';
  return manifest as unknown as Record<string, unknown>;
};
type Row = { rowKey: string; label: string; figures: Record<string, unknown>; day: string | null };

it('keeps what was said in the morning when the answer changes twice in a day', () => {
  const once = turned(null, 'yes', '2026-03-07');
  expect(turned(once, 'no', '2026-03-07')).toBe('yes>2026-03-07');
  expect(turned(once, 'no', '2026-03-09')).toBe('yes>2026-03-07 no>2026-03-09');
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an app where not every payment is entered, on ${dialect}`, () => {
    let shop: Shop;
    const ids: Record<string, number> = {};
    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02', DESK());
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });
    const visit = async (number: string, total: string, done: string | null): Promise<number> => (ids[number] = await shop.put('visits', { number, status: done === null ? 'booked' : 'done', total, ...(done === null ? {} : { done_at: `${done}T12:00:00.000Z` }) }));
    const pay = (number: string, amount: string, day: string, more: Record<string, unknown> = {}): Promise<number> => shop.put('desk_payments', { order_id: ids[number], method: 'cash', amount, paid_at: `${day}T13:00:00.000Z`, ...more });
    const booked = async (day: string) => {
      const send = await shop.day(day);
      return send === undefined ? null : shop.booked(send);
    };
    const proof = async () => {
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=2026-03-01&to=2026-03-31`);
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { apps: { equal: boolean; differ: Row[]; open: Row[]; unentered: Row[]; whole: Record<string, unknown> }[] }).apps[0]!;
    };
    const rule = () => `/api/v1/books/company/${shop.channel.id}/switches/days:${shop.place}`;

    it('goes on only once the owner has said whether every payment is entered', async () => {
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      expect((await shop.s.send('owner', 'PUT', rule(), { gear: 'self' })).statusCode).toBe(409);
      expect((await shop.sources.questions(shop.channel)).find((one) => one.question === `unentered:${shop.place}`)).toMatchObject({ options: ['yes', 'no'], start: null, needed: { answer: null, rules: [`days:${shop.place}`] } });
      await shop.answer(`unentered:${shop.place}`, 'no');
      expect((await shop.s.send('owner', 'PUT', rule(), { gear: 'self' })).statusCode).toBe(200);
    });

    it('books a sale only as far as its money was entered, and names the rest', async () => {
      await visit('none', '119.00', '2026-03-02');
      await visit('half', '119.00', '2026-03-02');
      await pay('half', '59.50', '2026-03-02');
      await visit('whole', '119.00', '2026-03-02');
      await pay('whole', '119.00', '2026-03-02', { method: 'card' });
      await visit('more', '11.90', '2026-03-02');
      await pay('more', '15.00', '2026-03-02');
      await visit('later', '119.00', null);
      await pay('later', '23.80', '2026-03-02');
      await shop.at('2026-03-03T03:10:00Z');
      expect(await booked('2026-03-02')).toEqual({ memberships: [5000 + 10_000 + 1000, 950 + 1900 + 190], 'open.1900': [261 + 2000, 49 + 380], 'm.cash': 5950 + 1500 + 2380, 'm.card': 11_900 });
      const seen = await proof();
      expect(Object.fromEntries(seen.unentered.map((one) => [one.label, one.figures]))).toEqual({ none: { memberships: [10_000, 1900] }, half: { memberships: [5000, 950] } });
      expect([seen.equal, seen.differ, seen.open.map((one) => one.label).sort()]).toEqual([true, [], ['more']]);
    });

    it('says it beside the entry of that day', async () => {
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/entries/${(await shop.day('2026-03-02'))!.id}`);
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as { unentered: unknown[] }).unentered).toMatchObject([{ label: 'none', currency: 'EUR', decimals: 2, total: 11_900 }, { label: 'half', total: 5950 }]);
    });

    it('adds what is entered later on its own day, and takes back what is refunded', async () => {
      await shop.set('visits', ids['later']!, { status: 'done', done_at: '2026-03-03T12:00:00.000Z' });
      await shop.at('2026-03-04T03:10:00Z');
      expect(await booked('2026-03-03')).toEqual({ memberships: [2000, 380], 'open.1900': [-2000, -380] });
      await pay('later', '95.20', '2026-03-04');
      await pay('none', '119.00', '2026-03-04');
      const [paid] = await shop.s.rows(`select id from ${shop.s.t('desk_payments').split('.').at(-1)!} where order_id = ${String(ids['whole'])}`);
      await shop.put('desk_refunds', { payment_id: paid!['id'], method: 'card', amount: '59.50', made_at: '2026-03-04T15:00:00.000Z' });
      await shop.at('2026-03-05T03:10:00Z');
      expect(await booked('2026-03-04')).toEqual({ memberships: [8000 + 10_000 - 5000, 1520 + 1900 - 950], 'm.cash': 9520 + 11_900, 'm.card': -5950 });
      expect((await proof()).unentered.map((one) => one.label)).toEqual(['half']);
    });

    it('books a refund on the day it went, not on the one it was asked for', async () => {
      await visit('asked', '119.00', '2026-03-05');
      const paid = await pay('asked', '119.00', '2026-03-05', { method: 'online', provider: 'stripe' });
      const back = await shop.put('desk_refunds', { payment_id: paid, method: 'online', amount: '11.90', refund_state: 'asked', made_at: '2026-03-05T14:00:00.000Z' });
      await shop.at('2026-03-06T03:10:00Z');
      expect(await booked('2026-03-05')).toEqual({ memberships: [10_000, 1900], 'm.online:stripe': 11_900 });
      vi.setSystemTime(Date.parse('2026-03-06T10:00:00Z'));
      await shop.s.manager.data(shop.s.connectionId);
      const db = (await shop.s.manager.data(shop.s.connectionId)).db;
      const { sql } = await import('kysely');
      const at = dialect === 'mysql' ? '2026-03-06 10:00:00' : '2026-03-06T10:00:00.000Z';
      await sql`update ${sql.table(shop.s.t('desk_refunds'))} set refund_state = 'done', refund_done_at = ${at} where id = ${back}`.execute(db);
      await shop.at('2026-03-07T03:10:00Z');
      expect(await booked('2026-03-06')).toEqual({ memberships: [-1000, -190], 'm.online:stripe': -1190 });
      expect(await proof()).toMatchObject({ equal: true, differ: [] });
    });

    it('goes by another answer only from the day it was given', async () => {
      await shop.gear('corrections', 'self');
      vi.setSystemTime(Date.parse('2026-03-07T09:00:00Z'));
      await shop.answer(`unentered:${shop.place}`, 'yes');
      await visit('new', '119.00', '2026-03-07');
      await pay('new', '19.00', '2026-03-07');
      await shop.at('2026-03-07T15:00:00Z');
      await shop.at('2026-03-08T03:10:00Z');
      // The new one stands whole, with what is still owed on it; of the old ones nothing changes.
      expect(await booked('2026-03-07')).toEqual({ memberships: [10_000, 1900], open: [-10_000, 0], 'm.cash': 1900 });
      expect(await proof()).toMatchObject({ equal: true, unentered: [{ label: 'half' }] });
      await shop.at('2026-03-09T09:00:00Z');
      await shop.answer(`unentered:${shop.place}`, 'no');
      await visit('last', '119.00', '2026-03-09');
      await shop.at('2026-03-10T03:10:00Z');
      expect(await booked('2026-03-09')).toBeNull();
      expect(await proof()).toMatchObject({ equal: true, unentered: [{ label: 'half' }, { label: 'last' }] });
    });
  });
}
