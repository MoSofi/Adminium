// SPDX-License-Identifier: MIT
/**
 * AN ITEM THAT HAS SEEN A THOUSAND BATCHES.
 *
 * A bakery makes a new batch of the same item every few hours, and nearly all
 * of them are sold out. A save reads so many rows of an add-on at most, so an
 * empty batch must not count: the till still sells, from the oldest that holds
 * something, and an emptied batch that is named again is found again and never
 * made twice.
 *
 * An update works out nothing for the rows already there, so the levels of the
 * earlier build (`ADMINIUM_ADD_ONS_REPO_OLD`) come over as if each still held
 * something; this build reads three times as many of them, so the item sells
 * from the update on, and a rule of the add-on's looks at each sold-out one
 * once, within a quarter of an hour, and takes them out of the way.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { automationRunsRepo, automationsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { walkRule } from '../../../src/automations/runner.js';
import { scanDueSchedules } from '../../../src/automations/schedule.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { builtAddOn, installBuilt, writing, type BuiltAddOn, type Installed, type Writing } from '../harness.js';
import { inDays, item, levelOf, movementsOf, n, notes, place, pointOf, receive } from './world.js';

const inventory = builtAddOn('inventory');
const OLD = process.env['ADMINIUM_ADD_ONS_REPO_OLD'];
const NEXT = '1.9.0';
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
  shop_tickets: { columns: 'product_id INT NOT NULL, qty INT NOT NULL, status VARCHAR(20) NULL, FOREIGN KEY (product_id) REFERENCES shop_products(id)', postings: [{ id: 'sold', into: into('use'), post: { on: { column: 'status', in: ['paid'] } }, reverse: { on: { column: 'status', in: ['void'] } }, map: { what: 'product_id', quantity: 'qty', kind: { value: 'sold' } } }] },
  shop_orders: { columns: 'product_id INT NOT NULL, qty INT NOT NULL, status VARCHAR(20) NULL, FOREIGN KEY (product_id) REFERENCES shop_products(id)', postings: [{ id: 'kept', into: into('hold'), reserve: { on: { column: 'status', in: ['open'] } }, post: { on: { column: 'status', in: ['paid'] } }, reverse: { on: { column: 'status', in: ['off'] } }, map: { what: 'product_id', quantity: 'qty' } }] },
};
const [ALL, EMPTY] = [1001, 990];
const code = (index: number): string => `B${String(index).padStart(4, '0')}`;

describe.each(LEGS)('an item with a thousand batches, nearly all sold out — %s', (dialect, available) => {
  const run = available && before !== null;
  let i: Installed;
  let w: Writing;
  let shop: number;
  let stall: number;
  let loaf: number;
  let early: unknown;
  let still: unknown;
  let looked: number[];
  const sell = (qty: number) => w.create('shop_tickets', { product_id: 1, qty, status: 'paid' });
  const holds = async (batch: string | null, at = shop) => n((await levelOf(w, loaf, at, batch))?.['qty'] ?? 0);

  /** The add-on's rules on the clock, so many minutes on, and what they start done: how many levels were looked at. */
  const walked = new Set<string>();
  const tidy = async (minutes: number): Promise<number> => {
    const { meta, manager, connectionId } = i.h;
    const rule = (await automationsRepo(meta).listManagedBy('inventory', connectionId)).find((one) => one.name.startsWith('Sold-out batches'))!;
    let job = 0;
    await scanDueSchedules({ meta, manager, enqueue: async () => ({ id: `job_${String(minutes)}_${String((job += 1))}` }), now: () => Date.now() + minutes * 60_000 } as never);
    const runs = (await automationRunsRepo(meta).listPending('schedule')).filter((run) => run.automationId === rule.id && !walked.has(run.id));
    for (const run of runs) {
      const outcome = await walkRule({ meta, manager, secret: 'x'.repeat(40), writes: w.writes } as never, { rule, runId: run.id, event: run.triggerEvent });
      if (outcome.kind !== 'finished' || outcome.status !== 'succeeded') throw new Error(JSON.stringify(outcome).slice(0, 900));
      walked.add(run.id);
    }
    return runs.length;
  };

  beforeAll(async () => {
    if (!run) return;
    i = await installBuilt(dialect, before, {}, HOSTS);
    const old = await writing(i);
    w = old;
    shop = await place(old, 'Shop');
    stall = await place(old, 'Market stall');
    loaf = await item(old, 'Rye loaf', { tracks_batches: true });
    await old.update('settings', n((await old.rowsOf('settings'))[0]?.['id']), { default_place_id: shop });
    await i.h.rows("INSERT INTO shop_products (name) VALUES ('Rye loaf')");
    await old.create('links', { source_table: old.storedName('shop_products'), source_row: '1', kind: 'item', item_id: loaf, qty: 1 });
    // The first batch comes in as any does and is sold out; the others are written as that one left them.
    await receive(old, { place_id: shop, kind: 'opening' }, [{ item_id: loaf, qty_typed: 4, unit_cost: 1, batch_code: code(1), expires_on: inDays(1) }]);
    await sell(4);
    const point = n((await pointOf(old, loaf, shop))['id']);
    const [batches, levels] = [i.real('batches'), i.real('levels')];
    for (let from = 2; from <= ALL; from += 100) {
      const some = Array.from({ length: Math.min(100, ALL - from + 1) }, (_unused, index) => from + index);
      await i.h.rows(`INSERT INTO ${batches} (item_id, code, unassigned, expires_on) VALUES ${some.map((index) => `(${String(loaf)}, '${code(index)}', false, '${inDays(index <= EMPTY ? 1 : index - EMPTY)}')`).join(', ')}`);
    }
    await i.h.rows(`INSERT INTO ${levels} (stock_point_id, batch_id, item_id, place_id, unassigned, batch_code, expires_on, item_name, place_name) SELECT ${String(point)}, id, item_id, ${String(shop)}, false, code, expires_on, 'Rye loaf', 'Shop' FROM ${batches} WHERE item_id = ${String(loaf)} AND code > '${code(1)}'`);
    early = await sell(1).catch((error: unknown) => error);
    const manifest = { ...inventory!.manifest, version: NEXT };
    await i.h.stageAddOn(manifest, { bundled: true, files: inventory!.files });
    const res = await i.h.inject({ method: 'POST', url: '/add-ons/inventory/update', payload: { roleTables: true } });
    if (res.statusCode !== 200) throw new Error(`the update answered ${String(res.statusCode)}: ${res.body.slice(0, 1500)}`);
    w = await writing({ ...i, addOn: { ...inventory!, version: NEXT, manifest } });
    still = await sell(1).catch((error: unknown) => error);
    looked = [await tidy(20), await tidy(40)];
  }, 600_000);
  afterAll(async () => {
    if (run) await i.h.close();
  });

  it.skipIf(!run)('the earlier build refuses the sale; it sells from the update on, and the empty ones are out of the way', async () => {
    expect(early).toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'too-large' } });
    if (still instanceof Error) throw still;
    expect(notes(still as Parameters<typeof notes>[0])).toContain('short');
    // The update worked them all out itself: the add-on's own look finds none left to do.
    expect(looked).toEqual([0, 0]);
    const levels = await w.rowsOf('levels', `item_id = ${String(loaf)} and unassigned = false`);
    expect(levels).toHaveLength(ALL);
    expect(levels.filter((level) => n(level['in_use']) === 1)).toEqual([]);
    const sold = await sell(1);
    expect(notes(sold)).toContain('short');
    // Sold twice, with nothing on the shelf.
    expect(await holds(null)).toBe(-2);
  }, 120_000);

  it.skipIf(!run)('goods come in on batches that were empty, and the till takes the oldest that holds some', async () => {
    const many = Array.from({ length: ALL - EMPTY }, (_unused, index) => ({ item_id: loaf, qty_typed: 2, unit_cost: 1, batch_code: code(EMPTY + 1 + index) }));
    await receive(w, { place_id: shop, kind: 'opening' }, many);
    // Named again, they are the batches that were there: none is made twice.
    expect(await w.rowsOf('levels', `item_id = ${String(loaf)} and place_id = ${String(shop)} and unassigned = false`)).toHaveLength(ALL);
    await sell(3);
    expect([await holds(code(EMPTY + 1)), await holds(code(EMPTY + 2)), await holds(code(EMPTY + 3))]).toEqual([0, 1, 2]);
    expect((await movementsOf(w, loaf)).slice(-2)).toEqual(['sold -2', 'sold -1']);
  }, 120_000);

  it.skipIf(!run)('an order holds and is paid; a paid one called off puts back what it took, on the batch it took it from', async () => {
    const order = n((await w.create('shop_orders', { product_id: 1, qty: 2, status: 'open' })).row['id']);
    await w.update('shop_orders', order, { status: 'paid' });
    expect([await holds(code(EMPTY + 2)), await holds(code(EMPTY + 3))]).toEqual([0, 1]);
    await w.update('shop_orders', order, { status: 'off' });
    expect([await holds(code(EMPTY + 2)), await holds(code(EMPTY + 3))]).toEqual([1, 2]);
  }, 120_000);

  it.skipIf(!run)('what a sale carries to another place goes onto the level its batch left there, empty or not', async () => {
    await i.h.rows("INSERT INTO shop_products (name) VALUES ('Tray for the stall')");
    await w.create('links', { source_table: w.storedName('shop_products'), source_row: '2', kind: 'item', item_id: loaf, qty: 1, action: 'move', place_id: shop, to_place_id: stall });
    const stood = async (at: number) => (await w.rowsOf('levels', `item_id = ${String(loaf)} and place_id = ${String(at)} and unassigned = false and qty > 0`)).map((level) => String(level['batch_code'])).sort()[0]!;
    const oldest = await stood(shop);
    const before = await holds(oldest);
    await w.create('shop_tickets', { product_id: 2, qty: 1, status: 'paid' });
    expect([await holds(oldest), await holds(oldest, stall)]).toEqual([before - 1, 1]);
    // Sold there, it is empty; carried there once more, it is the same level.
    const [batch] = await w.rowsOf('batches', `item_id = ${String(loaf)} and code = '${oldest}'`);
    await w.create('uses', { item_id: loaf, qty: 1, place_id: stall, batch_id: batch?.['id'], kind: 'used' });
    expect(await holds(oldest, stall)).toBe(0);
    await receive(w, { place_id: shop, kind: 'opening' }, [{ item_id: loaf, qty_typed: 3, unit_cost: 1, batch_code: oldest }]);
    await w.create('shop_tickets', { product_id: 2, qty: 1, status: 'paid' });
    expect(await holds(oldest, stall)).toBe(1);
    expect(await w.rowsOf('levels', `item_id = ${String(loaf)} and place_id = ${String(stall)} and batch_id = ${String(batch?.['id'])}`)).toHaveLength(1);
    await w.create('uses', { item_id: loaf, qty: 1, place_id: stall, batch_id: batch?.['id'], kind: 'used' });
  }, 120_000);

  it.skipIf(!run)('put back onto an empty batch by its name, sent to another place and back again: one level a batch and place', async () => {
    const [batch] = await w.rowsOf('batches', `item_id = ${String(loaf)} and code = '${code(5)}'`);
    await w.create('uses', { item_id: loaf, qty: 1, place_id: shop, batch_id: batch?.['id'], kind: 'put_back' });
    expect(await holds(code(5))).toBe(1);
    const carry = async (from: number, to: number) => {
      const transfer = n((await w.create('transfers', { from_place_id: from, to_place_id: to })).row['id']);
      const line = n((await w.create('transfer_lines', { transfer_id: transfer, item_id: loaf, qty: 1, batch_id: batch?.['id'] })).row['id']);
      await w.update('transfers', transfer, { status: 'posting' });
      await w.update('transfer_lines', line, { status: 'posted' });
    };
    await carry(shop, stall);
    expect([await holds(code(5)), await holds(code(5), stall)]).toEqual([0, 1]);
    await carry(stall, shop);
    await carry(shop, stall);
    expect([await holds(code(5)), await holds(code(5), stall)]).toEqual([0, 1]);
    expect(await w.rowsOf('levels', `batch_id = ${String(batch?.['id'])}`)).toHaveLength(2);
  }, 120_000);

  it.skipIf(!run)('a delivery sent back leaves its batch, and an item of no batches goes on as ever', async () => {
    const supplier = n((await w.create('suppliers', { name: 'Mill', lead_days: 1 })).row['id']);
    const got = await receive(w, { place_id: shop, supplier_id: supplier }, [{ item_id: loaf, qty_typed: 3, unit_cost: 1, batch_code: code(7) }]);
    expect(await holds(code(7))).toBe(3);
    await w.update('receipt_lines', got.lines[0], { status: 'sent_back' });
    expect(await holds(code(7))).toBe(0);
    const bag = await item(w, 'Paper bag');
    for (const qty of [5, 6]) await receive(w, { place_id: shop, kind: 'opening' }, [{ item_id: bag, qty_typed: qty, unit_cost: 1 }]);
    expect(n((await pointOf(w, bag, shop))['on_hand'])).toBe(11);
    expect(await w.rowsOf('batches', `item_id = ${String(bag)}`)).toHaveLength(1);
  }, 120_000);
});
