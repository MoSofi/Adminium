// SPDX-License-Identifier: MIT
/**
 * Saves that cross, and the books in the middle of them. Several people save
 * the same order at once, while its day is being put together: each sale, each
 * payment, each refund and each sale that is undone stands in the books once.
 */
import { booksRepo, paymentAttemptsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { openShop, type Shop } from './books-days.helpers.js';
import { trips, type Doc } from './trips.helpers.js';
import { LEGS } from './whole-server.helpers.js';

// The word needs the version that brings it, which this tree may not be yet.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

/** What happens once, before the next save of one row: its request has read it by then. */
const alone = vi.hoisted(() => ({ run: null as (() => Promise<unknown>) | null }));
vi.mock('../src/crud/write-service.js', async (original) => {
  const real = await original<typeof import('../src/crud/write-service.js')>();
  return {
    ...real,
    createWriteService: (...args: Parameters<typeof real.createWriteService>) => {
      const service = real.createWriteService(...args);
      const update = service.update.bind(service);
      service.update = async (input) => {
        const run = alone.run;
        alone.run = null;
        await run?.();
        return update(input);
      };
      return service;
    },
  };
});

/** The payment service the server asks: it gives back what it is asked to, and keeps count. */
const service = vi.hoisted(() => ({ asked: [] as { amount: string; paymentRef: string }[] }));
vi.mock('../src/payments/providers.js', async (original) => ({
  ...(await original<typeof import('../src/payments/providers.js')>()),
  paymentProviderFor: async () => ({
    ok: true,
    key: 'stripe',
    mode: 'live',
    redirectHosts: [],
    provider: {
      refund: async (input: { amount: string; paymentRef: string; currency: string }) => {
        service.asked.push({ amount: input.amount, paymentRef: input.paymentRef });
        return { ok: true, ref: `re_${String(service.asked.length)}`, paymentRef: input.paymentRef, status: 'succeeded', amount: input.amount, currency: input.currency, failureMessage: null };
      },
    },
  }),
}));

const proofOf = async (shop: Shop) => {
  const [proof] = await shop.sources.proof!(shop.channel, { from: '2026-03-01', to: '2026-03-31' });
  return { differ: proof!.differ, waiting: proof!.waiting, apart: proof!.apart, open: proof!.open };
};
const NOTHING = { differ: [], waiting: [], apart: [], open: [] };
/** What the books themselves hold: every entry once, each with both sides alike. */
const arrived = (shop: Shop) => {
  const held = shop.s.books.demo!.documents('acme');
  expect(new Set(held.map((one) => one.number)).size).toBe(held.length);
  return held.reduce((sum, one) => sum + one.total, 0);
};
const sentTotal = async (shop: Shop) => (await shop.sends()).filter((one) => one.kind === 'takings' && one.state === 'sent').reduce((sum, one) => sum + one.total, 0);

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`tickets saved by several at once, on ${dialect}`, () => {
    let shop: Shop;
    beforeAll(async () => {
      shop = await openShop(dialect, '2026-03-02');
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      await shop.gear(`days:${shop.place}`, 'self');
      await shop.gear('corrections', 'self');
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });

    it('books each sale, each payment and each undone sale once, whatever crossed', async () => {
      const COUNT = 10;
      const keys: number[] = [];
      const paid: number[] = [];
      for (let i = 0; i < COUNT; i += 1) keys.push(await shop.put('tickets', { number: `T${String(i)}`, status: 'open', net: '100.00', tax: '19.00', total: '119.00', paid: '0.00', books_rate: '19' }));
      // Two payments and the close of one ticket at the same moment, with the sender looking.
      for (const key of keys) {
        const [cash] = await Promise.all([
          shop.put('till_payments', { order_id: key, method: 'cash', amount: '19.00', took: '19.00', paid_at: '2026-03-02T12:00:00.000Z' }),
          shop.put('till_payments', { order_id: key, method: 'card', amount: '100.00', took: '100.00', paid_at: '2026-03-02T12:00:00.000Z' }),
          shop.set('tickets', key, { status: 'paid', paid: '119.00', closed_at: '2026-03-02T12:00:00.000Z' }),
          shop.set('tickets', key, { number: `N${String(key)}` }),
          shop.s.books.sends.tick(),
        ]);
        paid.push(cash);
      }
      /** Undone at the till: the ticket is void and its money goes back, while somebody else saves it too. */
      const undo = (i: number, at: string) => [
        shop.set('tickets', keys[i]!, { status: 'void' }),
        shop.put('till_refunds', { payment_id: paid[i], method: 'cash', amount: '119.00', tax: '19.00', made_at: at }),
        shop.set('tickets', keys[i]!, { number: `U${String(i)}` }),
      ];
      // Monday goes, at the very moment in which three of its sales are undone.
      vi.setSystemTime(Date.parse('2026-03-03T03:10:00Z'));
      await Promise.all([shop.s.books.sends.tick(), shop.s.books.sends.tick(), ...undo(0, '2026-03-03T03:10:00.000Z'), ...undo(1, '2026-03-03T03:10:00.000Z'), ...undo(2, '2026-03-03T03:10:00.000Z')]);
      await shop.at('2026-03-03T03:30:00Z');
      expect((await shop.day('2026-03-02'))!.state).toBe('sent');
      // And two more on Tuesday; a third by two people, both with the same word.
      await Promise.all([...undo(3, '2026-03-03T12:00:00.000Z'), ...undo(4, '2026-03-03T12:00:00.000Z'), shop.s.books.sends.tick()]);
      await Promise.all([...undo(5, '2026-03-03T12:00:00.000Z'), shop.set('tickets', keys[5]!, { status: 'void' })]);
      for (const day of ['04', '05', '06', '07']) for (const hour of ['03:10', '12:00']) await shop.at(`2026-03-${day}T${hour}:00Z`);

      const left = COUNT - 6;
      expect(await proofOf(shop)).toEqual(NOTHING);
      expect(await shop.allBooked()).toEqual({ 'sales.1900': [left * 10_000, left * 1900], 'm.cash': COUNT * 1900 - 6 * 11_900, 'm.card': COUNT * 10_000 });
      expect(arrived(shop)).toBe(await sentTotal(shop));
      // Nothing more comes of it.
      const before = (await shop.sends()).length;
      await shop.at('2026-03-08T12:00:00Z');
      expect((await shop.sends()).length).toBe(before);
    });
  });

  describe.skipIf(!available)(`a trip cancelled by several at once, on ${dialect}`, () => {
    let shop: Shop;
    let n = 0;
    beforeAll(async () => {
      const app = trips('rows');
      app['compatibility'] = { minAdminiumVersion: (await import('@adminium/manifest')).BOOKS_FLOOR };
      const tables = (app['requiredSchema'] as { tables: { ref: string; columns: Doc[] }[] }).tables;
      const moment = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });
      tables.find((one) => one.ref === 'trips')!.columns.push(moment('sold_at'));
      tables.find((one) => one.ref === 'trip_refunds')!.columns.push(moment('made_at'));
      app['books'] = {
        takings: [{ id: 'trips', table: 'trips', number: 'number', sold: { when: { column: 'status', in: ['booked'] }, at: 'sold_at' }, kept: ['cancelled'], none: ['held'], total: 'total', parts: [{ as: 'memberships', amount: 'total', tax: 'inside' }], refunds: { at: 'made_at' } }],
      };
      shop = await openShop(dialect, '2026-03-02', app, { key: 'trips' });
      await booksRepo(shop.s.meta).setMatch(shop.channel.id, { line: 'trips:memberships', account: 'acc-sales', taxCode: 'tax-20', rateBp: 1900 }, 'test', Date.now());
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      await shop.gear(`days:${shop.place}`, 'self');
      await shop.gear('corrections', 'self');
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });
    /** A trip of 119.00, sold and paid online; 19.00 of it are kept if it is cancelled. */
    const trip = async (): Promise<number> => {
      n += 1;
      const key = await shop.put('trips', { number: `R-${String(n)}`, status: 'booked', total: '119.00', paid: '119.00', fee: '19.00', sold_at: '2026-03-02T12:00:00.000Z' });
      const payment = await shop.put('trip_payments', { trip_id: key, amount: '119.00', method: 'online', paid_on: '2026-03-02' });
      const attempts = paymentAttemptsRepo(shop.s.meta);
      const made = (await attempts.create({ provider: 'stripe', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: shop.s.connectionId, tableName: shop.s.t('trips'), rowKey: String(key) }, payableLabel: `R-${String(n)}`, amount: '119.00', currency: 'EUR', linkId: null, nonce: `books-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
      // Only Adminium names a payment taken online: written here as it would.
      await sql`update ${sql.table(shop.s.t('trip_payments'))} set payment_ref = ${made.id} where id = ${payment}`.execute((await shop.s.manager.data(shop.s.connectionId)).db);
      await attempts.move(made.id, 'open', { providerRef: `cs_${made.id}` });
      await attempts.move(made.id, 'succeeded', { takenAmount: '119.00', takenCurrency: 'EUR', paymentRef: `pi_${String(key)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
      await attempts.move(made.id, 'recording', {});
      await attempts.move(made.id, 'recorded', { recordedKey: `row:${shop.s.t('trip_payments')}:${String(payment)}`, recordedAt: Date.now() });
      return key;
    };

    it('gives the money back once and books it once, with the fee that is kept', async () => {
      const keys = [await trip(), await trip(), await trip(), await trip(), await trip()];
      await shop.at('2026-03-03T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-02'))!)).toEqual({ memberships: [50_000, 9500], 'm.online:stripe': 59_500 });

      vi.setSystemTime(Date.parse('2026-03-03T10:00:00Z'));
      const cancel = (key: number) => shop.set('trips', key, { status: 'cancelled' });
      const rename = (key: number) => shop.set('trips', key, { number: `X-${String(key)}` });
      // Read while booked, cancelled by somebody else before this save is made: by one who cancels too, and by one who does not.
      alone.run = () => cancel(keys[0]!);
      await cancel(keys[0]!);
      alone.run = () => cancel(keys[1]!);
      await rename(keys[1]!);
      // And all at the same moment, with the sender looking.
      await Promise.all([cancel(keys[2]!), cancel(keys[2]!), rename(keys[2]!), shop.s.books.sends.tick()]);
      await Promise.all([rename(keys[3]!), cancel(keys[3]!), shop.s.jobs(), shop.s.books.sends.tick()]);
      expect(alone.run).toBeNull();
      // What follows a save is asked for after its answer.
      await new Promise((resolve) => setTimeout(resolve, 500));
      await Promise.all([shop.s.jobs(), shop.s.books.sends.tick()]);
      await shop.at('2026-03-03T10:20:00Z');
      for (const day of ['04', '05', '06']) for (const hour of ['03:10', '12:00']) await shop.at(`2026-03-${day}T${hour}:00Z`);

      expect(service.asked.splice(0).map((one) => [one.paymentRef, one.amount]).sort()).toEqual(keys.slice(0, 4).map((key) => [`pi_${String(key)}`, '100.00']).sort());
      expect(await proofOf(shop)).toEqual(NOTHING);
      // One trip as it was, and four fees of 19.00 with the tax in them.
      expect(await shop.allBooked()).toEqual({ memberships: [10_000 + 4 * 1597, 1900 + 4 * 303], 'm.online:stripe': 59_500 - 40_000 });
      expect(await shop.booked((await shop.day('2026-03-03'))!)).toMatchObject({ 'm.online:stripe': -40_000 });
      expect(arrived(shop)).toBe(await sentTotal(shop));
    });
  });
}
