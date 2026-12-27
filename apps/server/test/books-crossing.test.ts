// SPDX-License-Identifier: MIT
/**
 * Saves that cross, and the books in the middle of them. Several people save
 * the same order at once, while its day is being put together: each sale, each
 * payment, each refund and each sale that is undone stands in the books once.
 */
import { booksRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { openShop, paidOnline, type Shop } from './books-days.helpers.js';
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
  return { differ: proof!.differ, waiting: proof!.waiting, apart: proof!.apart, open: proof!.open, tried: proof!.tried };
};
const NOTHING = { differ: [], waiting: [], apart: [], open: [], tried: [] };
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

    it('keeps the sales of a till that somebody tries payments on, and books none of the tries', async () => {
      const before = await shop.allBooked();
      const at = '2026-03-09T12:00:00.000Z';
      await shop.at(at);
      const ticket = async (number: string) => shop.put('tickets', { number, status: 'open', net: '100.00', tax: '19.00', total: '119.00', books_rate: '19' });
      const [mixed, tried] = [await ticket('M1'), await ticket('M2')];
      const attempt = (order: number, amount: string, stopped = false) => paidOnline(shop, { orders: 'tickets', order, payments: 'till_payments', stopped }, { amount, took: amount, tip: '0', paid_at: at }, 'test');
      // Real money, a try and the close at once. The app's own sum has the try in it.
      const [{ row }] = await Promise.all([
        attempt(mixed, '5.00'),
        shop.put('till_payments', { order_id: mixed, method: 'cash', amount: '119.00', took: '119.00', paid_at: at }),
        shop.set('tickets', mixed, { status: 'paid', closed_at: at }),
        shop.s.books.sends.tick(),
      ]);
      await shop.set('tickets', mixed, { paid: '124.00' });
      // This one the till closed, and only a try stands for its money: it is left out, until somebody says it was a real sale.
      await attempt(tried, '119.00', true);
      await shop.set('tickets', tried, { status: 'paid', closed_at: at, paid: '119.00' });
      // Going back on a try is no money either.
      await shop.put('till_refunds', { payment_id: row, method: 'online', amount: '5.00', refund_state: 'done', made_at: at });
      expect(service.asked.splice(0).map((one) => one.amount)).toEqual(['5.00']);
      await Promise.all([shop.at('2026-03-10T03:10:00Z'), shop.set('tickets', mixed, { number: 'M1b' })]);
      await shop.at('2026-03-10T03:30:00Z');
      const day = (await shop.day('2026-03-09'))!;
      expect([day.state, day.code]).toEqual(['sent', null]);
      expect(await shop.booked(day)).toEqual({ 'sales.1900': [10_000, 1900], 'm.cash': 11_900 });
      const left = async () => (await shop.sends()).filter((one) => one.code === 'test-payment');
      expect((await left()).map((one) => [one.state, one.total])).toEqual([['left-out', 11_900]]);
      const proof = await proofOf(shop);
      expect([{ ...proof, tried: [] }, proof.tried.map((one) => [one.label, one.why, one.entry])]).toEqual([NOTHING, [['M2', 'test-payment', (await left())[0]!.id]]]);
      const after = await shop.allBooked();
      expect((after['m.cash'] as number) - (before['m.cash'] as number)).toBe(11_900);

      // One press, and it is a sale like any other, still to be paid. It says who pressed, and when.
      const press = (id: string) => shop.s.send('owner', 'POST', `/api/v1/books/entries/${id}/real-sale`);
      expect((await press(day.id)).json()).toMatchObject({ error: { details: { reason: 'no-test-payment' } } });
      expect((await press((await left())[0]!.id)).statusCode).toBe(200);
      await shop.at('2026-03-10T04:00:00Z');
      await shop.at('2026-03-11T03:30:00Z');
      expect(await left()).toEqual([]);
      const [real] = await shop.s.meta.db.selectFrom('adminium_books_real').selectAll().execute();
      expect([real!.place, real!.entry, Boolean(real!.setName), Number(real!.setAt) > 0]).toEqual([shop.place, 'tickets', true, true]);
      const then = await shop.allBooked();
      const grew = (line: string) => (then[line] as number[]).map((one, i) => one - ((after[line] as number[] | undefined)?.[i] ?? 0));
      expect([grew('sales.1900'), grew('open')]).toEqual([[10_000, 1900], [-11_900, 0]]);
      const [again] = [await proofOf(shop)];
      expect([again.tried, again.open.map((one) => one.label)]).toEqual([[], ['M2']]);
    });
  });

  describe.skipIf(!available)(`a trip cancelled by several at once, on ${dialect}`, () => {
    let shop: Shop;
    let n = 0;
    const refs = new Map<number, string>();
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
      const { ref } = await paidOnline(shop, { orders: 'trips', order: key, payments: 'trip_payments', link: 'trip_id', provider: false }, { amount: '119.00', paid_on: '2026-03-02' });
      refs.set(key, ref);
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

      expect(service.asked.splice(0).map((one) => [one.paymentRef, one.amount]).sort()).toEqual(keys.slice(0, 4).map((key) => [refs.get(key), '100.00']).sort());
      expect(await proofOf(shop)).toEqual(NOTHING);
      // One trip as it was, and four fees of 19.00 with the tax in them.
      expect(await shop.allBooked()).toEqual({ memberships: [10_000 + 4 * 1597, 1900 + 4 * 303], 'm.online:stripe': 59_500 - 40_000 });
      expect(await shop.booked((await shop.day('2026-03-03'))!)).toMatchObject({ 'm.online:stripe': -40_000 });
      expect(arrived(shop)).toBe(await sentTotal(shop));
    });

    it('names one that only a test payment made a sale, and books it once real money comes', async () => {
      const before = await shop.allBooked();
      const at = '2026-03-09T12:00:00.000Z';
      await shop.at(at);
      const held = async (number: string) => shop.put('trips', { number, status: 'held', total: '119.00', paid: '0.00', fee: '0.00' });
      const pay = (order: number, mode: 'live' | 'test') => paidOnline(shop, { orders: 'trips', order, payments: 'trip_payments', link: 'trip_id', provider: false }, { amount: '119.00', paid_on: new Date().toISOString().slice(0, 10) }, mode);
      const [tried, mixed] = [await held('Z-1'), await held('Z-2')];
      const book = (key: number) => shop.set('trips', key, { status: 'booked', sold_at: at });
      await Promise.all([pay(tried, 'test'), book(tried), shop.s.books.sends.tick()]);
      await Promise.all([pay(mixed, 'test'), pay(mixed, 'live'), book(mixed), shop.set('trips', mixed, { number: 'Z-2b' })]);
      await shop.at('2026-03-10T03:10:00Z');
      await shop.at('2026-03-10T03:30:00Z');
      const added = { memberships: [10_000, 1900], 'm.online:stripe': 11_900 };
      expect(await shop.booked((await shop.day('2026-03-09'))!)).toEqual(added);
      const leftOut = async () => (await shop.sends()).filter((one) => one.code === 'test-payment').map((one) => [one.state, one.number, one.day, one.total, one.tax]);
      expect(await leftOut()).toEqual([['left-out', 'Z-1', '2026-03-09', 11_900, 1900]]);
      const proof = await proofOf(shop);
      expect([{ ...proof, tried: [] }, proof.tried.map((one) => one.label)]).toEqual([NOTHING, ['Z-1']]);

      // The customer pays for it after all, while somebody saves it and the sender looks: a sale like any other, once.
      await shop.at('2026-03-10T12:00:00Z');
      await Promise.all([pay(tried, 'live'), shop.set('trips', tried, { number: 'Z-1b' }), shop.s.books.sends.tick(), shop.s.books.sends.tick()]);
      for (const time of ['10T12:20', '11T03:10', '11T03:30', '12T03:10']) await shop.at(`2026-03-${time}:00Z`);
      expect(await leftOut()).toEqual([]);
      expect(await proofOf(shop)).toEqual(NOTHING);
      const after = await shop.allBooked();
      const [was, is] = [before['memberships'] as [number, number], after['memberships'] as [number, number]];
      expect([is[0] - was[0], is[1] - was[1], (after['m.online:stripe'] as number) - (before['m.online:stripe'] as number)]).toEqual([20_000, 3800, 23_800]);
      expect(arrived(shop)).toBe(await sentTotal(shop));
      expect(service.asked).toEqual([]);
    });
  });
}
