// SPDX-License-Identifier: MIT
/**
 * Gift cards that an add-on sells on a page of its own: the entry of its day,
 * what was left on the cards at the start, and what is left on them each month
 * against what the books owe. A till spends the same cards beside it.
 */
import { BOOKS_CARDS_FLOOR, BOOKS_EARLY_FLOOR } from '@adminium/manifest';
import { snapshotsRepo } from '@adminium/meta';
import { parseDatabaseModel } from '@adminium/engine';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createAddOnStore, sha512Integrity } from '../src/add-ons/store.js';
import { placeOfApp } from '../src/books/takings/places.js';
import { addOnManifest } from './app-add-ons.helpers.js';
import { packageTarball } from './app-bundle-helpers.js';
import { openShop, type Shop } from './books-days.helpers.js';
import { LEGS, type Dialect } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_EARLY_FLOOR }));

const WAYS = ['app', 'cash', 'card', 'other', 'corrected', 'ended', 'brought'];
const WORD = {
  cards: {
    table: 'card_ledger',
    amount: 'amount',
    at: 'at',
    source: 'source_table',
    way: { column: 'books_way', money: ['cash', 'card', 'other'], other: ['corrected', 'ended'], elsewhere: ['app', 'brought'] },
    balances: { table: 'gift_cards', amount: 'balance' },
  },
};
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });
/** `said`: whether this version of it says anything to the books. `brought`: and which rows only brought value over. */
const COUNTER = (key: string, said: boolean, brought = false) =>
  addOnManifest(key, {
    name: 'Counter',
    categories: ['marketing'],
    compatibility: { minAdminiumVersion: brought ? BOOKS_EARLY_FLOOR : BOOKS_CARDS_FLOOR, requires: [] },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'gift_cards', columns: [id, { ref: 'code', type: 'text', maxLength: 40, nullable: true }, money('balance')] },
        {
          ref: 'card_ledger',
          columns: [id, { ref: 'card_id', type: 'fk', references: 'gift_cards' }, money('amount'), { ref: 'source_table', type: 'text', maxLength: 96, default: '', rules: { tableRef: true } }, ...(said ? [{ ref: 'books_way', type: 'enum', enum: WAYS, nullable: true }] : []), { ref: 'at', type: 'timestamptz', nullable: true }],
        },
      ],
    },
    ...(said ? { books: brought ? { cards: { ...WORD.cards, way: { ...WORD.cards.way, elsewhere: ['app'], brought: ['brought'] } } } : WORD } : {}),
  });

interface Counter {
  place: string;
  /** Its row, written as the add-on writes it: the card's balance with it, unless told not to. */
  move(card: number, amount: number, at: string, way: string | null, from?: string): Promise<number>;
  card(balance?: number): Promise<number>;
  db(): Promise<Awaited<ReturnType<Shop['s']['manager']['data']>>['db']>;
  ledger: string;
  cards: string;
}

async function install(shop: Shop, key: string, said: boolean, brought = false): Promise<Counter> {
  const { s } = shop;
  const manifest = COUNTER(key, said, brought);
  const tarball = packageTarball({ 'manifest.json': JSON.stringify(manifest), 'dist/client.js': 'export const register = () => {};', 'package.json': JSON.stringify({ name: `@adminiumjs/add-on-${key}` }) });
  await createAddOnStore({ dataDir: s.dataDir }).stage({ key, version: '1.0.0', tarball, expectedIntegrity: sha512Integrity(tarball) });
  const made = await s.send('owner', 'POST', '/api/v1/add-ons', { key, version: '1.0.0', attachTo: ['seller'], connectionId: s.connectionId });
  expect(made.statusCode, made.body).toBe(200);
  const model = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema);
  const named = (ref: string): string => model.tables.find((table) => table.name.endsWith(ref))!.id;
  const [cards, ledger] = [named('gift_cards'), named('card_ledger')];
  const db = async () => (await s.manager.data(s.connectionId)).db;
  const last = async (table: string): Promise<number> => Number((await sql<{ id: number }>`select max(id) as id from ${sql.table(table)}`.execute(await db())).rows[0]!.id);
  // As a database of this kind keeps a moment.
  const moment = (at: string) => (s.dialect === 'mysql' ? at.replace('T', ' ').replace('Z', '') : at);
  return {
    place: placeOfApp(key, s.connectionId),
    ledger,
    cards,
    db,
    async card(balance = 0) {
      await sql`insert into ${sql.table(cards)} (code, balance) values ('C', ${balance})`.execute(await db());
      return last(cards);
    },
    async move(card, amount, at, way, from = `${key}:gift_cards`) {
      await sql`insert into ${sql.table(ledger)} (card_id, amount, source_table, at) values (${card}, ${amount}, ${from}, ${moment(at)})`.execute(await db());
      const row = await last(ledger);
      if (way !== null) await sql`update ${sql.table(ledger)} set books_way = ${way} where id = ${row}`.execute(await db());
      await sql`update ${sql.table(cards)} set balance = balance + ${amount} where id = ${card}`.execute(await db());
      return row;
    },
  };
}

interface Proved {
  place: string;
  equal: boolean;
  differ: { rowKey: string; why: string; label: string; seen: string }[];
  seen: { why: string }[];
  cards: { start: number; startWritten: number | null; brought: number; left: number; byHand: number; notSent: number; differs: number; say: string; apps: { app: string; on: boolean; cards: number; booked: number; waiting: number; byHand: number; differs: number }[] } | null;
}
const MARCH = { from: '2026-03-01', to: '2026-03-31' };
const proofOf = async (shop: Shop): Promise<Proved[]> => {
  const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=${MARCH.from}&to=${MARCH.to}`);
  expect(res.statusCode, res.body).toBe(200);
  return (res.json() as { apps: Proved[] }).apps;
};
const notSent = async (shop: Shop): Promise<{ app: string; count: number; sums: unknown[]; say: string }[]> => {
  const res = await shop.s.send('owner', 'GET', '/api/v1/books');
  expect(res.statusCode, res.body).toBe(200);
  return (res.json() as { company: { cardsNotSent: { app: string; count: number; sums: unknown[]; say: string }[] } }).company.cardsNotSent;
};
/** Everything in the entries of one place, line by line. */
const bookedOf = async (shop: Shop, place: string, day: string) => {
  const send = (await shop.sends()).find((one) => one.kind === 'takings' && one.source === `${place}~${day}~EUR`);
  return send === undefined ? null : shop.booked(send);
};

const open = async (dialect: Dialect, key = 'counter', said = true, brought = false): Promise<{ shop: Shop; counter: Counter }> => {
  const shop = await openShop(dialect, '2026-03-02');
  return { shop, counter: await install(shop, key, said, brought) };
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`gift cards an add-on sells itself, on ${dialect}`, () => {
    let shop: Shop;
    let counter: Counter;
    let big: number;
    let unknown: number;
    const mineNow = async (): Promise<Proved> => (await proofOf(shop)).find((some) => some.place === counter.place)!;
    beforeAll(async () => {
      ({ shop, counter } = await open(dialect));
    }, 240_000);
    afterAll(async () => {
      await shop?.close();
    });

    it('says which cards are not sent while its switch is off', async () => {
      // Sold before the first day, and 10.00 of it used since.
      const old = await counter.card();
      await counter.move(old, 30, '2026-02-20T10:00:00.000Z', 'card');
      big = await counter.card();
      await counter.move(big, 100, '2026-03-02T10:00:00.000Z', 'cash');
      await counter.move(old, -10, '2026-03-02T12:00:00.000Z', 'app', 'seller:tickets');
      expect(await notSent(shop)).toEqual([]);
      await shop.answer(`one-rate:${shop.place}`, 'yes');
      await shop.gear(`days:${shop.place}`, 'self');
      vi.setSystemTime(Date.parse('2026-03-02T15:00:00Z'));
      expect(await notSent(shop)).toMatchObject([{ app: 'Counter', count: 1, sums: [{ currency: 'EUR', decimals: 2, total: 10_000 }], say: 'Cards sold in Counter are not sent: 1 in March 2026, €100.00. Enter them in the books by hand.' }]);
    });

    it('writes down what was left at the start, and one entry a day', async () => {
      await shop.gear(`days:${counter.place}`, 'self');
      expect(await notSent(shop)).toEqual([]);
      // 10.00 off the old card, at the till.
      const used = await shop.put('tickets', { number: 'T0', status: 'paid', books_rate: '19', net: '8.40', tax: '1.60', total: '10.00', paid: '10.00', closed_at: '2026-03-02T12:00:00.000Z' });
      await shop.put('till_payments', { order_id: used, method: 'gift_card', amount: '10.00', took: '10.00', paid_at: '2026-03-02T12:00:00.000Z' });
      const other = await counter.card();
      await counter.move(other, 50, '2026-03-02T16:00:00.000Z', 'card');
      await shop.at('2026-03-03T03:10:00Z');
      expect(await bookedOf(shop, counter.place, '2026-03-02')).toEqual({ cards: [15_000, 0], 'm.cash': 10_000, 'm.card': 5000 });
      const start = (await shop.sends()).filter((one) => one.kind === 'opening' && one.source.startsWith(counter.place));
      expect(start.map((one) => one.total)).toEqual([3000]);
    });

    it('3c: a card sold there and used at the till leaves nothing owed', async () => {
      const ticket = await shop.put('tickets', { number: 'T1', status: 'paid', books_rate: '19', net: '84.03', tax: '15.97', total: '100.00', paid: '100.00', closed_at: '2026-03-03T12:00:00.000Z' });
      await shop.put('till_payments', { order_id: ticket, method: 'gift_card', amount: '100.00', took: '100.00', paid_at: '2026-03-03T12:00:00.000Z' });
      await counter.move(big, -100, '2026-03-03T12:00:00.000Z', 'app', 'seller:tickets');
      await shop.at('2026-03-04T03:10:00Z');
      expect(await shop.booked((await shop.day('2026-03-03'))!)).toEqual({ 'sales.1900': [8403, 1597], 'm.cards': 10_000 });
      expect(await bookedOf(shop, counter.place, '2026-03-03')).toBeNull();
      const [mine] = (await proofOf(shop)).filter((one) => one.place === counter.place);
      expect(mine).toMatchObject({ equal: true, cards: { start: 3000, startWritten: 3000, left: 7000, differs: 0, say: 'The gift cards agree: the books owe as much on them as is left.' } });
      expect(mine!.cards!.apps.map((one) => [one.app, one.cards, one.booked])).toEqual([['Counter', 15_000, 15_000], ['Seller', -11_000, -11_000]]);
      expect((await proofOf(shop)).find((one) => one.place === shop.place)!.cards).toBeNull();
    });

    it('books what was put right or ended against one line of its own, and names what nobody can tell', async () => {
      const one = await counter.card();
      await counter.move(one, 20, '2026-03-04T09:00:00.000Z', 'cash');
      await counter.move(one, 5, '2026-03-04T09:30:00.000Z', 'corrected');
      await counter.move(one, -25, '2026-03-04T10:00:00.000Z', 'ended');
      unknown = await counter.move(await counter.card(), 40, '2026-03-04T11:00:00.000Z', null);
      // An app's own row of a version that says no way yet: never booked here.
      await counter.move(big, 1, '2026-03-04T11:00:00.000Z', null, 'seller:tickets');
      await counter.move(big, -1, '2026-03-04T11:00:00.000Z', null, 'seller:tickets');
      await shop.at('2026-03-05T03:10:00Z');
      // A line nobody has given an account yet stops the day, and nothing is lost by it.
      const held = (await shop.sends()).find((some) => some.source === `${counter.place}~2026-03-04~EUR`)!;
      expect([held.state, held.code]).toEqual(['needs-you', 'no-match']);
      expect(await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/lines`, { lines: [{ line: 'cards-other', account: 'acc-sales', taxCode: null }] })).toMatchObject({ statusCode: 200 });
      await shop.at('2026-03-05T04:10:00Z');
      await shop.at('2026-03-05T05:30:00Z');
      expect((await shop.sends()).find((some) => some.id === held.id)!.state).toBe('sent');
      expect(await bookedOf(shop, counter.place, '2026-03-04')).toEqual({ 'cards-other': [2000, 0], 'm.cash': 2000 });
      const lines = (await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/lines`)).json() as { lines: { line: string; group: string; words: unknown }[] };
      expect(lines.lines.find((some) => some.line === 'cards-other')).toMatchObject({ group: 'sales', taxed: false });

      const mine = (await proofOf(shop)).find((some) => some.place === counter.place)!;
      expect(mine.equal).toBe(false);
      expect(mine.differ.map((row) => [row.rowKey, row.why])).toEqual([[String(unknown), 'no-way']]);
      expect(mine.cards).toMatchObject({ differs: 4000, say: 'The gift cards and the books do not agree yet: €40.00 differs, in Counter. Compare the history of the cards with the entries of these days.' });
    });

    it('counts it as entered once somebody has seen to it, also when its way is filled in later', async () => {
      const mine = (await proofOf(shop)).find((some) => some.place === counter.place)!;
      const { rowKey, seen } = mine.differ[0]!;
      const res = await shop.s.send('owner', 'POST', `/api/v1/books/company/${shop.channel.id}/seen`, { span: MARCH, rows: [{ connectionId: shop.s.connectionId, tableName: counter.ledger, rowKey, seen }] });
      expect(res.statusCode, res.body).toBe(200);
      const now = (await proofOf(shop)).find((some) => some.place === counter.place)!; 
      expect(now).toMatchObject({ equal: true, cards: { differs: 0 } });
      await sql`update ${sql.table(counter.ledger)} set books_way = 'cash' where id = ${unknown}`.execute(await counter.db());
      await shop.gear('corrections', 'self');
      await shop.at('2026-03-06T03:10:00Z');
      expect((await proofOf(shop)).find((some) => some.place === counter.place)).toMatchObject({ equal: true, cards: { differs: 0 } });
      expect((await bookedOf(shop, counter.place, '2026-03-05'))).toBeNull();
    });

    it('shows a card used in an app that booked nothing for it, until somebody has seen to it', async () => {
      await counter.move(big, 60, '2026-03-06T09:00:00.000Z', 'card');
      await counter.move(big, -15, '2026-03-06T10:00:00.000Z', 'app', 'seller:tickets');
      await shop.at('2026-03-07T03:10:00Z');
      const mine = (await proofOf(shop)).find((some) => some.place === counter.place)!;
      expect(mine).toMatchObject({ equal: false, differ: [{ rowKey: '@cards', why: 'cards-differ', label: 'Counter' }], cards: { differs: -1500, say: expect.stringContaining('€15.00 differs, in Seller') } });
      expect(mine.cards!.apps.map((some) => [some.app, some.differs])).toEqual([['Counter', 0], ['Seller', -1500]]);
      const [row] = mine.differ;
      const see = () => shop.s.send('owner', 'POST', `/api/v1/books/company/${shop.channel.id}/seen`, { span: MARCH, rows: [{ connectionId: shop.s.connectionId, tableName: counter.cards, rowKey: '@cards', seen: row!.seen }] });
      const res = await see();
      expect(res.statusCode, res.body).toBe(200);
      expect(await mineNow()).toMatchObject({ equal: true, differ: [], cards: { differs: 0, byHand: -1500 }, seen: [{ why: 'no-way' }, { why: 'cards-differ' }] });
      // The same once more is another matter.
      await counter.move(big, -15, '2026-03-06T11:00:00.000Z', 'app', 'seller:tickets');
      expect(await mineNow()).toMatchObject({ equal: false, differ: [{ why: 'cards-differ' }], cards: { differs: -1500 } });
      await counter.move(big, 15, '2026-03-06T11:00:00.000Z', 'app', 'seller:tickets');
      expect(await mineNow()).toMatchObject({ equal: true });
    });

    it('takes a card that was brought over with its value for what the books hold already', async () => {
      await counter.move(await counter.card(), 70, '2026-03-06T12:00:00.000Z', 'brought');
      expect(await mineNow()).toMatchObject({ equal: true, cards: { brought: 7000, differs: 0 } });
    });

    it('sees that what was there at the start is another sum by now', async () => {
      await counter.move(big, 9, '2026-02-10T12:00:00.000Z', 'cash');
      expect(await mineNow()).toMatchObject({ equal: false, differ: [{ why: 'cards-differ' }], cards: { start: 3900, startWritten: 3000, differs: 900, say: expect.stringContaining('€9.00 differs, in Counter') } });
      await counter.move(big, -9, '2026-02-10T12:00:00.000Z', 'cash');
      expect(await mineNow()).toMatchObject({ equal: true });
    });

    it('takes a figure that was changed after its day back into the next one', async () => {
      const row = await counter.move(big, 25, '2026-03-07T09:00:00.000Z', 'cash');
      await shop.at('2026-03-08T03:10:00Z');
      expect(await bookedOf(shop, counter.place, '2026-03-07')).toEqual({ cards: [2500, 0], 'm.cash': 2500 });
      await sql`update ${sql.table(counter.ledger)} set books_way = 'card' where id = ${row}`.execute(await counter.db());
      await shop.at('2026-03-08T15:00:00Z');
      await shop.at('2026-03-09T03:10:00Z');
      expect(await bookedOf(shop, counter.place, '2026-03-08')).toEqual({ 'm.card': 2500, 'm.cash': -2500 });
    });

    it('counts a row it did itself as its own, also when the row names the app the card came from', async () => {
      const before = (await mineNow()).cards!.apps;
      const one = await counter.card();
      await counter.move(one, 20, '2026-03-09T09:00:00.000Z', 'cash');
      await counter.move(one, -20, '2026-03-09T10:00:00.000Z', 'ended', 'seller:tickets');
      await shop.at('2026-03-10T03:10:00Z');
      expect(await bookedOf(shop, counter.place, '2026-03-09')).toEqual({ 'cards-other': [2000, 0], 'm.cash': 2000 });
      const now = await mineNow();
      expect(now).toMatchObject({ equal: true, cards: { differs: 0 } });
      expect(now.cards!.apps).toEqual(before);
    });
  });

  describe.skipIf(!available)(`gift cards beside an app whose days do not go, on ${dialect}`, () => {
    it('says what that app did with them, and holds it against nobody', async () => {
      const { shop, counter } = await open(dialect);
      try {
        const card = await counter.card();
        await counter.move(card, 100, '2026-03-02T10:00:00.000Z', 'cash');
        await counter.move(card, -40, '2026-03-02T11:00:00.000Z', 'app', 'seller:tickets');
        await shop.gear(`days:${counter.place}`, 'self');
        await shop.at('2026-03-03T03:10:00Z');
        expect((await proofOf(shop))[0]).toMatchObject({ equal: true, differ: [], cards: { left: 6000, differs: 0, notSent: -4000, say: 'The gift cards agree with what was sent. But Seller sold or used cards while its days were not sent: €40.00 that you enter in the books by hand.' } });
        // Switched on from the 4th: what it did before stays said, and what it does from then on is held against its days.
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        const on = await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/switches/days:${shop.place}`, { gear: 'self', sinceDay: '2026-03-04' });
        expect(on.statusCode, on.body).toBe(200);
        const ticket = await shop.put('tickets', { number: 'L1', status: 'paid', books_rate: '19', net: '8.40', tax: '1.60', total: '10.00', paid: '10.00', closed_at: '2026-03-04T12:00:00.000Z' });
        await shop.put('till_payments', { order_id: ticket, method: 'gift_card', amount: '10.00', took: '10.00', paid_at: '2026-03-04T12:00:00.000Z' });
        await counter.move(card, -10, '2026-03-04T12:00:00.000Z', 'app', 'seller:tickets');
        await shop.at('2026-03-05T03:10:00Z');
        expect((await proofOf(shop)).find((one) => one.place === counter.place)).toMatchObject({ equal: true, cards: { day: '2026-03-04', left: 5000, differs: 0, notSent: -4000 } });
        await counter.move(card, -5, '2026-03-04T13:00:00.000Z', 'app', 'seller:tickets');
        expect((await proofOf(shop)).find((one) => one.place === counter.place)).toMatchObject({ equal: false, cards: { differs: -500, notSent: -4000 } });
      } finally {
        await shop.close();
      }
    }, 240_000);
  });

  describe.skipIf(!available)(`gift cards taxed when they are sold, on ${dialect}`, () => {
    it('carries the tax on the start and on both sides of what is no money', async () => {
      const { shop, counter } = await open(dialect);
      try {
        const old = await counter.card();
        await counter.move(old, 119, '2026-02-20T10:00:00.000Z', 'card');
        await shop.answer('cards-tax', 'sold');
        expect((await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/lines`, { lines: [{ line: 'cards', account: 'acc-cards', taxCode: 'tax-20' }, { line: 'cards-other', account: 'acc-sales', taxCode: 'tax-20' }] })).statusCode).toBe(200);
        await counter.move(old, 11.9, '2026-03-02T10:00:00.000Z', 'cash');
        await counter.move(old, -130.9, '2026-03-02T11:00:00.000Z', 'ended');
        await shop.gear(`days:${counter.place}`, 'self');
        await shop.at('2026-03-03T03:10:00Z');
        const booked = await bookedOf(shop, counter.place, '2026-03-02');
        const rate = (await shop.s.books.demo!.documents('acme'))[0];
        expect(rate).toBeDefined();
        const [net, tax] = booked!['cards'] as [number, number];
        expect(net + tax).toBe(-11_900);
        expect(tax).toBeLessThan(0);
        expect((await proofOf(shop)).find((one) => one.place === counter.place)).toMatchObject({ equal: true, cards: { start: 11_900, startWritten: 11_900, left: 0, differs: 0 } });
      } finally {
        await shop.close();
      }
    }, 240_000);
  });

  describe.skipIf(!available)(`what differs on gift cards, once and in its month, on ${dialect}`, () => {
    const using = async (corrections: 'self' | 'off', run: (shop: Shop, counter: Counter) => Promise<void>): Promise<void> => {
      const { shop, counter } = await open(dialect);
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        for (const place of [shop.place, counter.place]) await shop.gear(`days:${place}`, 'self');
        await shop.gear('corrections', corrections);
        await run(shop, counter);
      } finally {
        await shop.close();
      }
    };
    type Line = { connectionId: string; tableName: string; rowKey: string; why: string; seen: string };
    type App = Proved & { waiting: Line[] };
    const spans = { march: MARCH, april: { from: '2026-04-01', to: '2026-04-30' } };
    const month = async (shop: Shop, of: keyof typeof spans = 'march'): Promise<App[]> => {
      const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=${spans[of].from}&to=${spans[of].to}`);
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { apps: App[] }).apps;
    };
    const mine = async (shop: Shop, counter: Counter, of?: keyof typeof spans) => {
      const { equal, differ, cards } = (await month(shop, of)).find((one) => one.place === counter.place)!;
      return { equal, differ: differ.map((one) => one.why), differs: cards!.differs };
    };
    const seeAll = async (shop: Shop, of: keyof typeof spans = 'march'): Promise<void> => {
      const rows = (await month(shop, of)).flatMap((one) => one.differ as unknown as Line[]).map(({ connectionId, tableName, rowKey, seen }) => ({ connectionId, tableName, rowKey, seen }));
      const res = await shop.s.send('owner', 'POST', `/api/v1/books/company/${shop.channel.id}/seen`, { span: spans[of], rows });
      expect(res.statusCode, res.body).toBe(200);
    };
    const right = { equal: true, differ: [], differs: 0 };
    const ticket = async (shop: Shop, counter: Counter, card: number): Promise<number> => {
      const made = await shop.put('tickets', { number: 'T1', status: 'paid', books_rate: '19', net: '8.40', tax: '1.60', total: '10.00', paid: '10.00', closed_at: '2026-03-02T12:00:00.000Z' });
      await shop.put('till_payments', { order_id: made, method: 'gift_card', amount: '10.00', took: '10.00', paid_at: '2026-03-02T12:00:00.000Z' });
      await counter.move(card, -10, '2026-03-02T12:00:00.000Z', 'app', 'seller:tickets');
      return made;
    };

    it('says nothing against March for what came up in April, seen to or not', () =>
      using('self', async (shop, counter) => {
        const card = await counter.card();
        await counter.move(card, 100, '2026-03-02T10:00:00.000Z', 'cash');
        for (let day = Date.parse('2026-03-03'); day <= Date.parse('2026-04-04'); day += 86_400_000) await shop.at(`${new Date(day).toISOString().slice(0, 10)}T03:10:00Z`);
        await counter.move(card, 40, '2026-04-03T10:00:00.000Z', null);
        await counter.move(card, -15, '2026-04-04T10:00:00.000Z', 'app', 'seller:tickets');
        await shop.at('2026-04-05T03:10:00Z');
        await shop.at('2026-04-05T12:00:00Z');
        expect([await mine(shop, counter), await mine(shop, counter, 'april')]).toEqual([right, { equal: false, differ: ['no-way', 'cards-differ'], differs: 2500 }]);
        await seeAll(shop, 'april');
        expect([await mine(shop, counter), await mine(shop, counter, 'april')]).toEqual([right, right]);
        await counter.move(card, -7, '2026-04-04T11:00:00.000Z', 'app', 'seller:tickets');
        expect([await mine(shop, counter), await mine(shop, counter, 'april')]).toEqual([right, { equal: false, differ: ['cards-differ'], differs: -700 }]);
        await seeAll(shop, 'april');
        // March has its own list of what was seen to: nothing.
        expect((await month(shop)).find((one) => one.place === counter.place)!.seen).toEqual([]);
        expect([await mine(shop, counter), await mine(shop, counter, 'april')]).toEqual([right, right]);
      }), 240_000);

    it('takes what the till names from both months in which the card moved', () =>
      using('off', async (shop, counter) => {
        const card = await counter.card();
        await counter.move(card, 50, '2026-03-02T09:00:00.000Z', 'cash');
        const paid = await ticket(shop, counter, card);
        for (let day = Date.parse('2026-03-03'); day <= Date.parse('2026-03-31'); day += 86_400_000) await shop.at(`${new Date(day).toISOString().slice(0, 10)}T03:10:00Z`);
        await counter.move(card, 6, '2026-03-31T12:00:00.000Z', 'app', 'seller:tickets');
        for (const day of ['01', '02']) await shop.at(`2026-04-${day}T03:10:00Z`);
        await shop.set('tickets', paid, { status: 'void' });
        await counter.move(card, 4, '2026-04-02T12:00:00.000Z', 'app', 'seller:tickets');
        await counter.move(card, -7, '2026-04-03T12:00:00.000Z', 'app', 'seller:tickets');
        for (const day of ['03', '04', '05']) await shop.at(`2026-04-${day}T03:10:00Z`);
        expect([await mine(shop, counter), await mine(shop, counter, 'april')]).toEqual([right, { equal: false, differ: ['cards-differ'], differs: -700 }]);
      }), 240_000);

    it('takes value brought over later, with its old days and the till as its source, for what the books hold already', async () => {
      const { shop, counter } = await open(dialect, 'counter', true, true);
      try {
        // One was there at the start, and used up by then; another holds something.
        const gone = await counter.card();
        await counter.move(gone, 20, '2026-01-05T10:00:00.000Z', 'brought', 'seller:till_payments');
        await counter.move(gone, -20, '2026-02-05T10:00:00.000Z', 'app', 'seller:tickets');
        for (const place of [shop.place, counter.place]) {
          if (place === shop.place) await shop.answer(`one-rate:${place}`, 'yes');
          await shop.gear(`days:${place}`, 'self');
        }
        await counter.move(await counter.card(), 30, '2026-03-02T10:00:00.000Z', 'cash');
        await shop.at('2026-03-03T03:10:00Z');
        const cardsNow = async () => (await month(shop)).find((one) => one.place === counter.place)!.cards;
        expect([await mine(shop, counter), await cardsNow()]).toEqual([right, expect.objectContaining({ start: 0, brought: 0, left: 3000 })]);
        const old = await counter.card();
        await counter.move(old, 80, '2026-01-10T10:00:00.000Z', 'brought', 'seller:till_payments');
        await counter.move(old, -30, '2026-02-10T10:00:00.000Z', 'brought', 'seller:till_payments');
        await counter.move(old, -5, '2026-03-03T10:00:00.000Z', 'brought', 'seller:till_payments');
        await shop.at('2026-03-04T03:10:00Z');
        expect([await mine(shop, counter), await cardsNow()]).toEqual([right, expect.objectContaining({ start: 0, startWritten: 0, brought: 4500, left: 7500 })]);
        // What was not brought over still differs.
        await counter.move(old, 9, '2026-02-11T10:00:00.000Z', 'cash');
        expect(await mine(shop, counter)).toEqual({ equal: false, differ: ['cards-differ'], differs: 900 });
      } finally {
        await shop.close();
      }
    }, 240_000);

    it('says that the cards are not compared while the days of an app were not looked through', async () => {
      const { shop, counter } = await open(dialect);
      try {
        const whole = async () => (await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=${MARCH.from}&to=${MARCH.to}`)).json() as { say: string; apps: { place: string; cards: unknown; cardsWait: string[] }[] };
        const mineOf = (found: Awaited<ReturnType<typeof whole>>) => found.apps.find((one) => one.place === counter.place)!;
        await shop.gear(`days:${counter.place}`, 'self');
        await counter.move(await counter.card(), 30, '2026-03-02T10:00:00.000Z', 'cash');
        await shop.at('2026-03-04T03:10:00Z');
        const before = await whole();
        expect(before.say).not.toContain('not compared yet');
        expect(mineOf(before)).toMatchObject({ cards: { differs: 0 }, cardsWait: [] });
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear(`days:${shop.place}`, 'self');
        const during = await whole();
        const seller = during.apps.find((one) => one.place === shop.place) as unknown as { app: string };
        expect(mineOf(during)).toMatchObject({ cards: null, cardsWait: [seller.app] });
        expect(during.say).toContain(`The gift cards are not compared yet: the days of ${seller.app} have not been looked through.`);
        await shop.at('2026-03-05T03:10:00Z');
        await shop.at('2026-03-05T04:10:00Z');
        const after = await whole();
        expect(after.say).not.toContain('not compared yet');
        expect(mineOf(after)).toMatchObject({ cards: { differs: 0 }, cardsWait: [] });
      } finally {
        await shop.close();
      }
    }, 240_000);

    it('is right again once somebody has seen to a row that is gone', () =>
      using('self', async (shop, counter) => {
        const card = await counter.card();
        const row = await counter.move(card, 50, '2026-03-02T10:00:00.000Z', 'cash');
        await shop.at('2026-03-03T03:10:00Z');
        await sql`delete from ${sql.table(counter.ledger)} where id = ${row}`.execute(await counter.db());
        await sql`update ${sql.table(counter.cards)} set balance = 0 where id = ${card}`.execute(await counter.db());
        await shop.at('2026-03-04T03:10:00Z');
        expect(await mine(shop, counter)).toEqual({ equal: false, differ: ['row-gone'], differs: -5000 });
        await seeAll(shop);
        expect(await mine(shop, counter)).toEqual(right);
      }), 240_000);

    it.each(['self', 'off'] as const)('leaves to the till what the till names itself: a ticket paid with a card and voided later (corrections %s)', (corrections) =>
      using(corrections, async (shop, counter) => {
        const card = await counter.card();
        await counter.move(card, 50, '2026-03-02T09:00:00.000Z', 'other');
        const paid = await ticket(shop, counter, card);
        await shop.at('2026-03-03T03:10:00Z');
        // Paid another way is money that came, and no loss.
        expect((await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/lines`, { lines: [{ line: 'other', account: 'acc-cash', taxCode: null }] })).statusCode).toBe(200);
        await shop.at('2026-03-03T04:10:00Z');
        await shop.at('2026-03-03T05:30:00Z');
        expect(await bookedOf(shop, counter.place, '2026-03-02')).toEqual({ cards: [5000, 0], 'm.other': 5000 });
        await shop.at('2026-03-06T03:10:00Z');
        await shop.set('tickets', paid, { status: 'void' });
        await counter.move(card, 10, '2026-03-05T12:00:00.000Z', 'app', 'seller:tickets');
        await shop.at('2026-03-06T12:00:00Z');
        const till = async () => (await month(shop)).find((one) => one.place === shop.place)!;
        const now = await till();
        expect([...now.differ, ...now.waiting].map((one) => one.why)).toEqual([corrections === 'off' ? 'corrections-off' : 'next-day']);
        expect(await mine(shop, counter)).toEqual(right);
        if (corrections === 'off') await seeAll(shop);
        await shop.at('2026-03-07T03:10:00Z');
        await shop.at('2026-03-07T12:00:00Z');
        await shop.at('2026-03-08T03:10:00Z');
        expect([(await till()).equal, await mine(shop, counter)]).toEqual([true, right]);
      }), 240_000);
  });

  describe.skipIf(!available)(`gift cards of a version that says nothing to the books, on ${dialect}`, () => {
    it('are said of the month before too, which is closed only now', async () => {
      const { shop, counter } = await open(dialect, 'offers', false);
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear(`days:${shop.place}`, 'self');
        const card = await counter.card();
        // Before the first day of the books: theirs who kept them before.
        await counter.move(card, 90, '2026-03-01T10:00:00.000Z', null);
        await counter.move(card, 50, '2026-03-30T10:00:00.000Z', null);
        for (let day = Date.parse('2026-03-03'); day <= Date.parse('2026-04-01'); day += 86_400_000) await shop.at(`${new Date(day).toISOString().slice(0, 10)}T12:00:00Z`);
        const march = 'Cards sold in Counter are not sent: 1 in March 2026, €50.00. Enter them in the books by hand.';
        expect((await notSent(shop)).map((one) => one.say)).toEqual([march]);
        await counter.move(card, 20, '2026-04-01T11:00:00.000Z', null);
        expect((await notSent(shop)).map((one) => one.say)).toEqual([march, 'Cards sold in Counter are not sent: 1 in April 2026, €20.00. Enter them in the books by hand.']);
        await shop.at('2026-05-01T12:00:00Z');
        expect((await notSent(shop)).map((one) => one.count)).toEqual([1]);
      } finally {
        await shop.close();
      }
    }, 240_000);

    it('are named with their count and sum, and cannot be switched on', async () => {
      const { shop, counter } = await open(dialect, 'offers', false);
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear(`days:${shop.place}`, 'self');
        const card = await counter.card();
        for (const amount of [50, 50, 50]) await counter.move(card, amount, '2026-03-02T05:00:00.000Z', null);
        await counter.move(card, -20, '2026-03-02T05:30:00.000Z', null, 'seller:tickets');
        await counter.move(card, 7, '2026-03-02T05:30:00.000Z', null, 'seller:tickets');
        expect(await notSent(shop)).toMatchObject([{ count: 3, sums: [{ total: 15_000 }], say: 'Cards sold in Counter are not sent: 3 in March 2026, €150.00. Enter them in the books by hand.' }]);
        expect((await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/switches/days:${counter.place}`, { gear: 'self' })).statusCode).toBeGreaterThanOrEqual(400);
      } finally {
        await shop.close();
      }
    }, 240_000);
  });
}
