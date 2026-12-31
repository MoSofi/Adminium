// SPDX-License-Identifier: MIT
/**
 * AN INSTALL FROM BEFORE SET-ASIDE STOCK, UPDATED WHERE IT STANDS.
 *
 * A shop's holds are open, an order is on its way and an item is low when the
 * update comes. Every figure reads as it did, the open holds end as they
 * would have, a count half typed is posted with what it knew, and a job can
 * set stock aside from then on.
 *
 * Needs the earlier build beside the present one: `ADMINIUM_ADD_ONS_REPO_OLD`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS } from '../../invoicing-install.helpers.js';
import { builtAddOn, installBuilt, writing, type BuiltAddOn, type Installed, type Writing } from '../harness.js';
import { item, levelOf, movementsOf, n, opening, place, pointOf, receive } from './world.js';

const inventory = builtAddOn('inventory');
const OLD = process.env['ADMINIUM_ADD_ONS_REPO_OLD'];
const NEXT = '1.9.0';

/** The earlier build, read as `builtAddOn` reads the present one. */
function earlier(): BuiltAddOn | null {
  if (OLD === undefined || inventory === null || !existsSync(join(OLD, 'packages/inventory/manifest.json'))) return null;
  const root = join(OLD, 'packages/inventory');
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')) as Record<string, unknown>;
  return { key: 'inventory', version: String(manifest['version']), manifest, files: Object.fromEntries(Object.keys(inventory.files).map((path) => [path, existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : ''])) };
}
const before = earlier();
const into = (action: string) => ({ addOn: 'inventory', ledger: 'stock', action });
const HOSTS = {
  shop_products: { columns: 'name VARCHAR(80) NOT NULL', postings: [] },
  shop_orders: { columns: 'product_id INT NOT NULL, qty INT NOT NULL, status VARCHAR(20) NULL, FOREIGN KEY (product_id) REFERENCES shop_products(id)', postings: [{ id: 'stock-1', into: into('hold'), reserve: { on: { column: 'status', in: ['open'] } }, post: { on: { column: 'status', in: ['paid'] } }, reverse: { on: { column: 'status', in: ['off'] } }, map: { what: 'product_id', quantity: 'qty' } }] },
};
const FIGURES = ['on_hand', 'reserved', 'available', 'on_order', 'low', 'to_reorder', 'state', 'value'];

describe.each(LEGS)('Inventory updated with holds open — %s', (dialect, available) => {
  const run = available && before !== null;
  let i: Installed;
  let w: Writing;
  let tote: number;
  let back: number;
  let orders: number[];
  let po: number;
  let line: number;
  let mugs: number;
  let tea: number;
  let sheet: { count: number; line: number };
  const points = async (from: Writing) => (await from.rowsOf('stock_points', '1 = 1 order by id')).map((row) => FIGURES.map((name) => n(row[name])));
  let cancelled: number;
  let cups: number;
  let stood: number[][];

  beforeAll(async () => {
    if (!run) return;
    i = await installBuilt(dialect, before, {}, HOSTS);
    const old = await writing(i);
    back = await place(old, 'Back room');
    tote = await item(old, 'Tote');
    await old.update('settings', n((await old.rowsOf('settings'))[0]?.['id']), { default_place_id: back });
    await opening(old, back, [{ item_id: tote, qty_typed: 10, unit_cost: 2 }]);
    await old.update('stock_points', (await pointOf(old, tote, back))['id'], { reorder_level: 7, reorder_qty: 5 });
    await i.h.rows("INSERT INTO shop_products (name) VALUES ('Tote')");
    await old.create('links', { source_table: old.storedName('shop_products'), source_row: '1', kind: 'item', item_id: tote, qty: 1 });
    orders = [];
    for (const qty of [1, 2, 1]) orders.push(n((await old.create('shop_orders', { product_id: 1, qty, status: 'open' })).row['id']));
    const supplier = n((await old.create('suppliers', { name: 'Northgate', lead_days: 3 })).row['id']);
    po = n((await old.create('purchase_orders', { supplier_id: supplier, place_id: back })).row['id']);
    line = n((await old.create('po_lines', { po_id: po, item_id: tote, packs: 5, pack_size: 1, price: 2 })).row['id']);
    await old.update('purchase_orders', po, { status: 'sent', sent_how: 'none' });
    mugs = await item(old, 'Mug');
    await opening(old, back, [{ item_id: mugs, qty_typed: 9, unit_cost: 1 }]);
    tea = await item(old, 'Tea', { tracks_batches: true });
    await opening(old, back, [{ item_id: tea, qty_typed: 4, unit_cost: 1, batch_code: 'T1' }, { item_id: tea, qty_typed: 6, unit_cost: 1, batch_code: 'T2' }]);
    const count = n((await old.create('counts', { place_id: back, scope: 'all' })).row['id']);
    const counted = n((await old.create('count_lines', { count_id: count, level_id: (await levelOf(old, mugs, back, null))?.['id'] })).row['id']);
    await old.create('count_marks', { count_line_id: counted, counted: 7 });
    sheet = { count, line: counted };
    // The same shelf was counted once before, and that count cancelled: its line stands there still, counted.
    const dropped = n((await old.create('counts', { place_id: back, scope: 'all' })).row['id']);
    cancelled = n((await old.create('count_lines', { count_id: dropped, level_id: (await levelOf(old, mugs, back, null))?.['id'] })).row['id']);
    await old.create('count_marks', { count_line_id: cancelled, counted: 8 });
    await old.update('counts', dropped, { status: 'cancelled' });
    cups = await item(old, 'Cup');
    await opening(old, back, [{ item_id: cups, qty_typed: 9, unit_cost: 1 }]);
    await old.update('stock_points', (await pointOf(old, cups, back))['id'], { reorder_level: 5, reorder_qty: 5 });
    stood = await points(old);
    const manifest = { ...inventory!.manifest, version: NEXT };
    await i.h.stageAddOn(manifest, { bundled: true, files: inventory!.files });
    const res = await i.h.inject({ method: 'POST', url: '/add-ons/inventory/update', payload: { roleTables: true } });
    if (res.statusCode !== 200) throw new Error(`the update answered ${String(res.statusCode)}: ${res.body.slice(0, 1500)}`);
    w = await writing({ ...i, addOn: { ...inventory!, version: NEXT, manifest } });
  }, 400_000);
  afterAll(async () => {
    if (run) await i.h.close();
  });

  it.skipIf(!run)('every figure reads as it did, and nothing is set aside or waited for', async () => {
    expect(await points(w)).toEqual(stood);
    expect(stood[0]?.slice(0, 4)).toEqual([10, 4, 6, 5]);
    const at = await pointOf(w, tote, back);
    expect(['set_aside', 'waiting', 'coming', 'to_order', 'not_covered'].map((name) => n(at[name] ?? 0))).toEqual([0, 0, 0, 0, 0]);
  });

  it.skipIf(!run || !JSON.stringify(inventory?.manifest).includes('"places_held"'))('what lies here from before the update stays its owner\'s', async () => {
    // The answer hung on nothing a new version works out, before an update filled those for the rows already there.
    await expect(w.update('items', mugs, { source: 'theirs' })).rejects.toThrow();
    expect((await w.one('items', mugs))['source']).toBe('bought');
  });

  it.skipIf(!run || !JSON.stringify(inventory?.manifest).includes('"spot_moves"'))('what lies here from before the update is put on a shelf and taken back, and its figures stay', async () => {
    await w.update('places', back, { shelves: true });
    const shelf = n((await w.create('spots', { place_id: back, code: 'A-01' })).row['id']);
    const put = (item_id: number, qty: number, more: Record<string, unknown> = {}) => w.create('spot_moves', { item_id, qty, place_id: back, to_place_id: back, from_spot_id: null, to_spot_id: shelf, ...more });
    const lies = async (of: number) => (await w.rowsOf('levels', `item_id = ${String(of)} and place_id = ${String(back)}`)).filter((row) => n(row['qty']) !== 0).map((row) => `${String(row['spot_code'] ?? '·')} ${String(row['batch_code'] ?? '')} ${String(n(row['qty']))}`.replace(/ +/g, ' ')).sort();
    const figures = async (of: number) => { const at = await pointOf(w, of, back); return FIGURES.map((name) => n(at[name])); };
    const [cupsWere, teaWas] = [await figures(cups), await figures(tea)];
    await put(cups, 4);
    const [second] = await w.rowsOf('batches', `item_id = ${String(tea)} and code = 'T2'`);
    await put(tea, 6, { batch_id: second?.['id'] });
    // An old row lies as a new one does, and moving it on a shelf changes none of its figures.
    expect((await lies(cups)).map((line) => line.replace(/ -(?= )/, ''))).toEqual(['A-01 4', '· 5']);
    expect(await lies(tea)).toEqual(['A-01 T2 6', '· T1 4']);
    expect([await figures(cups), await figures(tea)]).toEqual([cupsWere, teaWas]);
    // Back again, so that what follows finds the shop as it was.
    const home = (item_id: number, qty: number, more: Record<string, unknown> = {}) => w.create('spot_moves', { item_id, qty, place_id: back, to_place_id: back, from_spot_id: shelf, to_spot_id: null, ...more });
    await home(cups, 4);
    await home(tea, 6, { batch_id: second?.['id'] });
    expect([await figures(cups), await figures(tea)]).toEqual([cupsWere, teaWas]);
    await w.update('places', back, { shelves: false });
  });

  it.skipIf(!run)('an item from before the update still says that it is time to order', async () => {
    expect(n((await pointOf(w, cups, back))['to_reorder'])).toBe(0);
    await w.create('uses', { item_id: cups, qty: 5, place_id: back });
    const at = await pointOf(w, cups, back);
    expect([n(at['on_hand']), n(at['low']), n(at['to_reorder'])]).toEqual([4, 1, 1]);
  });

  it.skipIf(!run)('what is added up at every sale has an index, in a shop that was there before', async () => {
    const columns = async (ref: string): Promise<string[]> => {
      const name = i.real(ref);
      const bare = name.replace(/["`]/g, '').split('.').at(-1)!;
      if (dialect === 'sqlite') {
        const out: string[] = [];
        for (const one of await i.h.rows(`PRAGMA index_list("${bare}")`)) out.push((await i.h.rows(`PRAGMA index_info("${String(one['name'])}")`)).map((column) => String(column['name'])).join(','));
        return out;
      }
      if (dialect === 'postgres') return (await i.h.rows(`SELECT indexdef AS def FROM pg_indexes WHERE tablename = '${bare}'`)).map((one) => /\(([^)]*)\)/.exec(String(one['def']))![1]!.replace(/["\s]/g, ''));
      return (await i.h.rows(`SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) AS def FROM information_schema.statistics WHERE table_schema = database() AND table_name = '${bare}' GROUP BY index_name`)).map((one) => String(one['def'] ?? one['DEF']));
    };
    expect(await columns('reservations')).toEqual(expect.arrayContaining(['stock_point_id,state', 'level_id,state', 'item_id,state']));
    expect(await columns('movements')).toContain('level_id,out_qty');
  });

  it.skipIf(!run)('an open hold is taken when it is paid, and let go when it is off', async () => {
    await w.update('shop_orders', orders[0], { status: 'paid' });
    await w.update('shop_orders', orders[1], { status: 'off' });
    expect((await w.rowsOf('reservations', '1 = 1 order by id')).map((row) => row['state'])).toEqual(['fulfilled', 'released', 'held']);
    const at = await pointOf(w, tote, back);
    expect([n(at['on_hand']), n(at['reserved']), n(at['available'])]).toEqual([9, 1, 8]);
  });

  it.skipIf(!run)('a count typed before the update is posted after it', async () => {
    await w.update('counts', sheet.count, { status: 'posting' });
    await w.update('count_lines', sheet.line, { status: 'posted' });
    expect(n((await pointOf(w, mugs, back))['on_hand'])).toBe(7);
    // A count cancelled before the update stands in nobody's way, and stays as it was.
    expect([n((await w.one('count_lines', cancelled))['qty_when_counted']), n((await w.one('count_lines', sheet.line))['difference'])]).toEqual([9, -2]);
  });

  it.skipIf(!run)('the order on its way arrives, and what an earlier version received is still undone', async () => {
    const got = await receive(w, { po_id: po, place_id: back }, [{ po_line_id: line, item_id: tote, packs: 2, pack_size: 1 }]);
    await w.update('receipts', got.receipt, { status: 'reversing' });
    await w.update('receipt_lines', got.lines[0], { status: 'reversed' });
    // The opening receipt was posted before the update: its lines carry no serving of their own to give back.
    const [first] = await w.rowsOf('receipts', "kind = 'opening'");
    const [opened] = await w.rowsOf('receipt_lines', `receipt_id = ${String(first?.['id'])}`);
    await w.update('receipts', first?.['id'], { status: 'reversing' });
    await w.update('receipt_lines', opened?.['id'], { status: 'reversed' });
    const at = await pointOf(w, tote, back);
    expect([n(at['on_hand']), n(at['on_order'])]).toEqual([-1, 5]);
    expect((await movementsOf(w, tote)).at(-1)).toBe('opening -10');
    expect(w.refused).toEqual([]);
  });

  it.skipIf(!run || !JSON.stringify(inventory?.manifest).includes('"batch_marks"'))('a batch from before the update is good to use, and can be stopped, let go and taken from', async () => {
    const figures = async () => { const at = await pointOf(w, tea, back); return ['on_hand', 'blocked', 'available'].map((name) => n(at[name])); };
    expect(await figures()).toEqual([10, 0, 10]);
    const [batch] = await w.rowsOf('batches', `item_id = ${String(tea)} and code = 'T1'`);
    expect([batch?.['state'], (await w.one('items', tea))['source'], (await pointOf(w, tea, back))['source']]).toEqual(['clear', 'bought', 'bought']);
    await w.create('batch_marks', { batch_id: batch?.['id'], state: 'blocked' });
    expect(await figures()).toEqual([10, 4, 6]);
    await w.create('uses', { item_id: tea, qty: 5, place_id: back });
    expect(n((await levelOf(w, tea, back, 'T1'))?.['qty'])).toBe(4);
    await w.create('batch_marks', { batch_id: batch?.['id'], state: 'clear' });
    expect(await figures()).toEqual([5, 0, 5]);
  });
});
