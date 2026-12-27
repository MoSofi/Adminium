// SPDX-License-Identifier: MIT
/**
 * The band of a row that another save changed between a write's read of it
 * and its turn: picked by the row as the write holds it. A line asked for 4
 * while another save made it a flyer is priced by the flyer's breaks, and an
 * item's size follows the weight it really has.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Row } from '../src/crud/mask.js';
import { bandShop, bandShopManifest } from './band-fixture.js';
import { LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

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
});
