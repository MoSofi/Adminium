// SPDX-License-Identifier: MIT
/**
 * SOLD WHILE INVENTORY CANNOT BE ASKED: WHAT IT KEEPS, AND WHAT IT NEVER DID.
 *
 * A shop counts some of what it sells. A thing on none of Inventory's lists
 * takes no stock when it is sold, whether Inventory is asked or not, so its
 * sale goes through as if Inventory were not there. A thing it does count is
 * not sold past it in silence: the sale waits for its answer where the item
 * may go short, and is refused where it may not.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { normalizeWriteValue } from '../../../src/crud/write-values.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { BUYER, DESK, builtAddOn, installBuilt, writing, type Writing } from '../harness.js';
import { item, movementsOf, opening, place } from './world.js';

const inventory = builtAddOn('inventory');
const SALE = {
  id: 'stock',
  into: { addOn: 'inventory', ledger: 'stock', action: 'hold' },
  map: { what: 'product_id', quantity: 'qty' },
  reserve: { on: { create: true } },
  post: { on: { column: 'status', in: ['packed'] } },
  reverse: { on: { column: 'status', in: ['cancelled'] } },
};

describe.each(LEGS)('sold while the stock could not be asked, counted or not — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  const products: Record<string, number> = {};
  const items: Record<string, number> = {};
  const receipts = async (id: unknown) => (await w.rowsOf('postings', `source_row = '${String(id)}' and posting = 'stock' order by id`)).map((row) => `${String(row['phase'])} ${String(row['state'])}`);
  const sell = async (product: string, context = DESK, away = true): Promise<number> => {
    const at = w.target('sales');
    const values = { product_id: products[product], qty: 2, status: 'placed' };
    const { writes } = away ? w.answering(null) : w;
    const row = await writes.create({ target: at, values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, normalizeWriteValue(at.table.columns.get(name)!, value)])), context, announce: async () => undefined });
    return Number((row as Record<string, unknown>)['id']);
  };
  const move = (id: number, status: string) => w.answering(null).writes.update({ target: w.target('sales'), pk: { id }, values: { status }, context: DESK, announce: async () => undefined });

  beforeAll(async () => {
    if (!run) return;
    w = await writing(
      await installBuilt(dialect, inventory, {}, {
        products: { columns: 'name VARCHAR(40) NULL', postings: [] },
        sales: { columns: 'product_id INT NULL REFERENCES products(id), qty INT NULL, status VARCHAR(20) NULL', postings: [SALE] },
      }),
    );
    const shelf = await place(w, 'Shelf');
    for (const [name, whenOut] of [['mug', 'allow'], ['clock', 'stop'], ['voucher', null]] as const) {
      await w.h.rows(`INSERT INTO products (name) VALUES ('${name}')`);
      products[name] = Number((await w.h.rows(`SELECT id FROM products WHERE name = '${name}'`))[0]!['id']);
      if (whenOut === null) continue;
      items[name] = await item(w, name, { when_out: whenOut });
      await opening(w, shelf, [{ item_id: items[name], qty_typed: 10, unit_cost: 1 }]);
      await w.create('links', { source_table: w.storedName('products'), source_row: String(products[name]), kind: 'item', item_id: items[name], qty: 1, per: 'unit', action: 'use' });
    }
  }, 240_000);
  afterAll(async () => {
    if (run) await w.h.close();
  });

  it.skipIf(!run)('a thing Inventory keeps nothing for is sold, packed and cancelled, by the desk and by a guest, and leaves nothing behind', async () => {
    // As it is with Inventory there.
    expect(await receipts(await sell('voucher', DESK, false))).toEqual([]);
    for (const context of [DESK, BUYER]) {
      const id = await sell('voucher', context);
      await move(id, 'packed');
      await move(id, 'cancelled');
      expect(await receipts(id)).toEqual([]);
    }
  });

  it.skipIf(!run)('a thing it counts is never sold past it in silence', async () => {
    const id = await sell('mug');
    expect(await receipts(id)).toEqual(['reserve unplanned']);
    await expect(sell('clock')).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'add-on-unavailable' } });
    expect(await movementsOf(w, items['clock']!)).toHaveLength(1);
  });
});
