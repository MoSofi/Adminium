// SPDX-License-Identifier: MIT
/**
 * WHO ORDERS CANNOT TAKE WHAT IS NOT THERE, by an order nobody can answer.
 *
 * A guest's order is judged by the add-on's code while they wait. One it
 * cannot judge (more lines than an answer may hold, more than it can work out
 * in its time) is refused, never kept to be worked out later; and it takes
 * the stock check away from nobody else.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LEGS } from '../../invoicing-install.helpers.js';
import { BUYER, DESK, builtAddOn, installBuilt, writing, type Writing } from '../harness.js';
import { item, levelOf, n, opening, place } from './world.js';

const inventory = builtAddOn('inventory');
const HOSTS = {
  shop_products: { columns: 'name VARCHAR(80) NOT NULL', postings: [] },
  shop_orders: { columns: "status VARCHAR(20) NOT NULL DEFAULT 'basket', stock_until TIMESTAMP NULL", postings: [] },
  shop_lines: {
    columns: 'order_id INT NOT NULL, product_id INT NOT NULL, qty INT NOT NULL, FOREIGN KEY (order_id) REFERENCES shop_orders(id), FOREIGN KEY (product_id) REFERENCES shop_products(id)',
    postings: [{ id: 'stock', into: { addOn: 'inventory', ledger: 'stock', action: 'hold' }, via: 'order_id', reserve: { on: { column: 'status', in: ['paying'] } }, post: { on: { column: 'status', in: ['packed'] } }, reverse: { on: { column: 'status', in: ['cancelled'] } }, map: { what: 'product_id', quantity: 'qty' } }],
  },
};
const DISHES = 40;
const ITEMS = 160;

describe.each(LEGS)('a guest and the stock — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let shelf: number;
  let tote: number;
  const product = async (name: string) => {
    await w.h.rows(`INSERT INTO shop_products (name) VALUES ('${name}')`);
    return n((await w.h.rows(`select id from shop_products where name = '${name}'`))[0]!['id']);
  };
  const p: Record<string, number> = {};
  const order = async (lines: number[], by = BUYER): Promise<string> => {
    const id = n((await w.create('shop_orders', { status: 'basket' })).row['id']);
    await w.h.rows(`INSERT INTO shop_lines (order_id, product_id, qty) VALUES ${lines.map((line) => `(${String(id)}, ${String(line)}, 1)`).join(', ')}`);
    try {
      const saved = await w.update('shop_orders', id, { status: 'paying' }, by);
      return `saved: ${saved.posted.map((one) => one.state).join()}`;
    } catch (error) {
      const said = error as { code?: string; details?: { reason?: string } };
      return `refused: ${String(said.code)} ${String(said.details?.reason)}`;
    }
  };

  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory, {}, HOSTS));
    shelf = await place(w, 'Shelf');
    tote = await item(w, 'Tote');
    await opening(w, shelf, [{ item_id: tote, qty_typed: 1, unit_cost: 3 }]);
    await w.create('uses', { item_id: tote, qty: 1, place_id: shelf });
    const link = async (row: number, more: Record<string, unknown>) => w.create('links', { source_table: w.storedName('shop_products'), source_row: String(row), qty: 1, ...more });
    p['tote'] = await product('tote');
    await link(p['tote'], { kind: 'item', item_id: tote });
    // A gift box of thirteen things, all sold out.
    const kit = async (name: string, items: number[]) => {
      const id = n((await w.create('kits', { name })).row['id']);
      for (const one of items) await w.create('kit_lines', { kit_id: id, item_id: one, qty: 1 });
      p[name] = await product(name);
      await link(p[name], { kind: 'kit', kit_id: id });
    };
    const things: number[] = [];
    for (let at = 0; at < 13; at += 1) things.push(await item(w, `Thing ${String(at)}`));
    await kit('box', things);
    // A menu: forty dishes of twenty ingredients, two deliveries of each on the shelf.
    const food: number[] = [];
    for (let at = 0; at < ITEMS; at += 1) food.push(await item(w, `Food ${String(at)}`, { tracks_batches: true }));
    for (const batch of ['A', 'B']) await opening(w, shelf, food.map((one) => ({ item_id: one, qty_typed: 500, unit_cost: 1, batch_code: `${batch}${String(one)}` })));
    for (let at = 0; at < DISHES; at += 1) await kit(`dish${String(at)}`, Array.from({ length: 20 }, (_, k) => food[(at * 7 + k) % ITEMS]!));
  }, 900_000);
  afterAll(async () => {
    if (run) await w.h.close();
  }, 60_000);

  it.skipIf(!run)('one sold-out box is refused; forty lines of it are not saved either, and are not sold to a guest because staff could', async () => {
    expect(await order([p['box']!])).toContain('out-of-stock');
    expect(await order(Array.from({ length: 40 }, () => p['box']!))).toMatch(/^refused/);
    expect(await w.rowsOf('postings', `state = 'unplanned'`)).toEqual([]);
  }, 120_000);

  it.skipIf(!run)('after three orders too large to be judged the sold-out tote is still sold out, for anybody', async () => {
    expect(await order([p['tote']!])).toContain('out-of-stock');
    for (let at = 0; at < 3; at += 1) expect(await order(Array.from({ length: DISHES }, (_, k) => p[`dish${String(k)}`]!))).toMatch(/^(refused: \w+ too-|refused: \w+ planner-failed|saved: planned)/);
    expect(await order([p['tote']!])).toContain('out-of-stock');
    // Staff are asked for as ever: nobody outside switched the stock off for them.
    const level = await levelOf(w, tote, shelf, null);
    const count = n((await w.create('counts', { place_id: shelf, scope: 'all' })).row['id']);
    const line = n((await w.create('count_lines', { count_id: count, level_id: level!['id'] })).row['id']);
    expect((await w.create('count_marks', { count_line_id: line, counted: 0 })).posted).toMatchObject([{ state: 'planned' }]);
    const strict = await item(w, 'Strict', { when_out: 'stop' });
    p['strict'] = await product('strict');
    await w.create('links', { source_table: w.storedName('shop_products'), source_row: String(p['strict']), qty: 1, kind: 'item', item_id: strict });
    expect(await order([p['strict']!], DESK)).toContain('out-of-stock');
  }, 240_000);
});
