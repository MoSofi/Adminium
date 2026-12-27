// SPDX-License-Identifier: MIT
/**
 * The band of a row that another save changed between a write's read of it
 * and its turn: picked by the row as the write holds it. A line asked for 4
 * while another save made it a flyer is priced by the flyer's breaks, and an
 * item's size follows the weight it really has.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Row } from '../src/crud/mask.js';
import { bandShop, bandShopManifest } from './band-fixture.js';
import { LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));
const user = { origin: 'dashboard' as const, hops: 0, actor: { kind: 'user' as const, id: null, label: 'Desk' }, request: null };

/** The shop, and a size that has a fee and a price copied through the size where nobody typed one. */
function shop(): Record<string, unknown> {
  const app = bandShopManifest();
  const tables = (app['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] }).tables;
  tables.find((one) => one.ref === 'sizes')!.columns.push({ ref: 'fee', type: 'decimal', scale: 2, nullable: true });
  tables
    .find((one) => one.ref === 'crate_items')!
    .columns.push(
      { ref: 'fee', type: 'decimal', scale: 2, nullable: true, rules: { copy: { via: 'size_id', from: 'fee', mode: 'default' } } },
      { ref: 'charge', type: 'decimal', scale: 2, nullable: true, rules: { formula: { mul: [{ coalesce: ['fee', 0] }, 'count'] } } },
    );
  return app;
}

describe.each(LEGS)('a band, when another save of the row came in between — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  beforeAll(async () => {
    if (!available) return;
    h = await bandShop(dialect, shop());
    w = await writerFor(h);
    await h.rows(`UPDATE ${h.real('sizes')} SET fee = id * 10`);
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  const stored = async (ref: string, key: unknown): Promise<Row> => (await h.rows(`select * from ${h.real(ref)} where id = ${String(key)}`))[0]!;
  /** A change made by a request that read the row before `meanwhile`: one save, or a write of several rows. */
  const crossed = async (how: 'one' | 'bulk', ref: string, key: unknown, values: Row, meanwhile: Row): Promise<Row> => {
    const target = w.targetOf(ref);
    const pk = { id: key };
    const before = (await target.db.selectFrom(target.table.id as never).selectAll().where('id' as never, '=', key as never).executeTakeFirst()) as Row;
    const other = async () => void (await w.writes.update({ target, pk, values: meanwhile, before, context: user, announce: async () => undefined }));
    if (how === 'one') {
      await other();
      await w.writes.update({ target, pk, values, before, context: user, announce: async () => undefined });
    } else {
      const [row] = await w.writes.beforeEach('update', target, user, [{ values, record: before, match: pk }]);
      expect(row!.issues).toBeNull();
      await other();
      const { updateRows } = await import('../src/crud/write-service.js');
      await w.writes.inBatch(target, {
        rows: [{ pk, values: row!.values }],
        context: user,
        run: async (db) => {
          const turn = await w.writes.heldRow({ ...target, db }, { action: 'update', pk, values: row!.values, context: user });
          await updateRows(db, target.dialect, target.table, turn.values, pk);
        },
        written: () => [],
      });
    }
    return stored(ref, key);
  };
  const item = async (each: number, count: number, more: Row = {}): Promise<unknown> => {
    const crate = await w.create('crates', { label: 'Desk' });
    return (await w.create('crate_items', { crate_id: crate['id'], kg_each: each, count, ...more }))['id'];
  };
  const sized = (row: Row) => [num(row['weight']), num(row['size_id']), row['size'], num(row['fee']), num(row['charge'])];

  it.skipIf(!available).each(['one', 'bulk'] as const)('%s: a worked-out number that moved meanwhile picks the band it ends in, with what is copied through it', async (how) => {
    // 1 kg twice, and 3 kg each meanwhile: 6 kg is an M, where 1 kg each would have been an S.
    expect(sized(await crossed(how, 'crate_items', await item(1, 1), { count: 2 }, { kg_each: 3 }))).toEqual([6, 2, 'M', 20, 40]);
    // Seen as an M by the request, an S again by then.
    expect(sized(await crossed(how, 'crate_items', await item(3, 1), { count: 2 }, { kg_each: 1 }))).toEqual([2, 1, 'S', 10, 20]);
    // And the other way round: moved to an M meanwhile, back to an S by this change.
    expect(sized(await crossed(how, 'crate_items', await item(1, 2), { count: 1 }, { kg_each: 4 }))).toEqual([4, 1, 'S', 10, 10]);
  });

  it.skipIf(!available).each(['one', 'bulk'] as const)('%s: a fee typed with the change stays as typed', async (how) => {
    const row = await crossed(how, 'crate_items', await item(1, 1), { count: 2, fee: 7 }, { kg_each: 3 });
    expect([num(row['size_id']), row['size'], num(row['fee']), num(row['charge'])]).toEqual([2, 'M', 7, 14]);
  });

  it.skipIf(!available).each(['one', 'bulk'] as const)('%s: a typed number in another product’s bands by then', async (how) => {
    const order = await w.create('orders', { email: 'mia@example.com' });
    const line = (await w.create('lines', { order_id: order['id'], product_id: 1, qty: 1 }))['id'];
    // 25 coasters is their 12-row; it is a flyer by then, and 25 flyers are the flyer's 25-row.
    const row = await crossed(how, 'lines', line, { qty: 25 }, { product_id: 4 });
    expect([num(row['break_id']), num(row['multiplier']), num(row['unit_price']), num(row['line_total'])]).toEqual([6, 0.8, 0.5, 10]);
    // The number moved meanwhile, and this change moves it to the other product.
    const other = (await w.create('lines', { order_id: order['id'], product_id: 1, qty: 1 }))['id'];
    const moved = await crossed(how, 'lines', other, { product_id: 4 }, { qty: 250 });
    expect([num(moved['break_id']), num(moved['multiplier']), num(moved['line_total'])]).toEqual([7, 0.6, 75]);
  });

  const plain = async (ref: string, key: unknown, values: Row, mode?: 'dry'): Promise<Row> => {
    const target = w.targetOf(ref);
    const before = await stored(ref, key);
    const out = await w.writes.update({ target, pk: { id: key }, values, before, context: user, ...(mode === undefined ? {} : { mode }), announce: async () => undefined } as never);
    return mode === undefined ? stored(ref, key) : ((out as { after: Row }).after);
  };
  const line = async (values: Row): Promise<unknown> => {
    const order = await w.create('orders', { email: 'mia@example.com' });
    return (await w.create('lines', { order_id: order['id'], product_id: 1, qty: 1, ...values }))['id'];
  };
  const priced = (row: Row) => [num(row['qty']), num(row['break_id']), num(row['multiplier']), num(row['line_total'])];

  it.skipIf(!available).each(['one', 'bulk'] as const)('%s: a list price changed since stays out of a line that stays in its band, whatever was in between', async (how) => {
    const key = await line({ qty: 4 });
    const was = priced(await stored('lines', key));
    const [row] = await h.rows(`select id, multiplier from ${h.real('breaks')} where product_id = 1 and min_qty = 4`);
    await h.rows(`UPDATE ${h.real('breaks')} SET multiplier = 0.1 WHERE id = ${String(row!['id'])}`);
    const now = priced(await crossed(how, 'lines', key, { qty: 5 }, { qty: 6 }));
    await h.rows(`UPDATE ${h.real('breaks')} SET multiplier = ${String(row!['multiplier'])} WHERE id = ${String(row!['id'])}`);
    expect([now[1], now[2]]).toEqual([was[1], was[2]]);
  });

  it.skipIf(!available).each(['one', 'bulk'] as const)('%s: a fee somebody set in between, in the same band, stays', async (how) => {
    const row = await crossed(how, 'crate_items', await item(1, 1), { count: 2 }, { fee: 7 });
    expect([num(row['size_id']), num(row['fee']), num(row['charge'])]).toEqual([1, 7, 14]);
  });

  it.skipIf(!available).each(['one', 'bulk'] as const)('%s: a price typed with a number that stays in its band by then is kept', async (how) => {
    // Seen in the band of 4, so 1 is a move; brought back to that of 1 meanwhile: the price typed beside it stands.
    const key = await line({ qty: 4 });
    const row = priced(await crossed(how, 'lines', key, { qty: 2, multiplier: 0.9 }, { qty: 1 }));
    expect([row[0], row[2]]).toEqual([2, 0.9]);
    // …and the amount follows it: 2 of the first product at its price, times 0.9.
    const again = await stored('lines', key);
    expect(num(again['line_total'])).toBeCloseTo(2 * num(again['unit_price'])! * 0.9, 2);
  });

  it.skipIf(!available)('a quote of a change says what the change then comes to', async () => {
    const key = await line({ qty: 4 });
    const quoted = priced(await plain('lines', key, { qty: 9 }, 'dry'));
    expect(priced(await stored('lines', key))[0]).toBe(4);
    expect(priced(await plain('lines', key, { qty: 9 }))).toEqual(quoted);
    const box = await item(1, 1, { fee: 7 });
    const said = sized(await plain('crate_items', box, { count: 5 }, 'dry'));
    expect(sized(await plain('crate_items', box, { count: 5 }))).toEqual(said);
  });

  it.skipIf(!available)('a multiplier typed with a quantity that stays in its band is kept, as one typed alone is', async () => {
    const [together, alone] = [await line({ qty: 4 }), await line({ qty: 4 })];
    expect(priced(await plain('lines', alone, { multiplier: 0.5 }))).toEqual([4, 2, 0.5, 8]);
    expect(priced(await plain('lines', alone, { qty: 5 }))).toEqual([5, 2, 0.5, 10]);
    expect(priced(await plain('lines', together, { qty: 5, multiplier: 0.5 }))).toEqual([5, 2, 0.5, 10]);
  });
});

/** The same through the staff's own route, on a whole server. */
describe.each(LEGS)('a price typed by staff beside its number — %s', (dialect, available) => {
  let s: WholeServer;
  beforeAll(async () => {
    if (!available) return;
    s = await wholeServer(dialect, shop());
  }, 180_000);
  afterAll(async () => {
    if (available) await s.close();
  });
  it.skipIf(!available).each(['a change', 'one by one'])('%s: the quantity and the multiplier typed in one save: the multiplier is kept', async (door) => {
    const id = async (ref: string, values: Row) => ((await s.make('owner', ref, values)).json() as { data: Row }).data['id'];
    const product = await id('products', { name: 'Coaster', price: 4 });
    for (const [min_qty, multiplier] of [[1, 1], [4, 0.9]]) await id('breaks', { product_id: product, min_qty, multiplier });
    const key = await id('lines', { order_id: await id('orders', { email: 'mia@example.com' }), product_id: product, qty: 4 });
    const url = `/api/v1/data/${s.connectionId}/${s.t('lines')}`;
    const values = { qty: 5, multiplier: 0.5 };
    const res = door === 'a change' ? await s.change('owner', 'lines', key, values) : await s.send('owner', 'POST', `${url}/one-by-one`, { ids: [key], values });
    expect(res.statusCode, res.body).toBe(200);
    const row = ((await s.get('owner', `${url}/${String(key)}`)).json() as { data: Row }).data;
    expect([num(row['qty']), num(row['multiplier']), num(row['line_total'])]).toEqual([5, 0.5, 10]);
  });
});
