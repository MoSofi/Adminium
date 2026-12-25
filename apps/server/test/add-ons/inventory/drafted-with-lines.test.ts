// SPDX-License-Identifier: MIT
/**
 * AN ORDER TO A SUPPLIER MADE TOGETHER WITH ITS LINES.
 *
 * Inventory's rule "send when drafted" waits for how many lines an order has.
 * An order saved with its lines in one go tells that figure once, with every
 * line in; one made without a line tells nobody.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { SettledMove } from '../../../src/crud/settled-moves.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { builtAddOn, DESK, installBuilt, writing, type Writing } from '../harness.js';
import { item, n, place } from './world.js';

const inventory = builtAddOn('inventory');

describe.each(LEGS)('an order made with its lines — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let order: Record<string, unknown>;
  let items: number[];
  let told: SettledMove[] = [];
  const counts = () => told.filter((move) => move.table.name === w.real('purchase_orders')).map((move) => [n(move.was['line_count']), move.changed, move.made]);

  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory), { settled: async ({ moves }) => void told.push(...moves) });
    items = [await item(w, 'Canvas tote, natural'), await item(w, 'T-shirt, blue, M')];
    order = { supplier_id: n((await w.create('suppliers', { name: 'Northgate Wholesale' })).row['id']), place_id: await place(w, 'Shop floor') };
  }, 240_000);
  afterAll(async () => {
    if (run) await w.h.close();
  });

  const save = (lines: Record<string, unknown>[]) =>
    w.writes.createTree({
      root: { name: 'order', target: w.target('purchase_orders'), values: order, at: [], children: lines.map((values, i) => ({ name: 'lines', target: w.target('po_lines'), values, via: { column: 'po_id', parentKey: 'id' }, at: ['lines', i], children: [] })) },
      context: { ...DESK },
      mode: 'save',
      announce: async () => undefined,
      mapError: (error) => {
        throw error;
      },
    });

  it.skipIf(!run)('is told once, with every line counted; without a line, not at all', async () => {
    told = [];
    const made = await save(items.map((id) => ({ item_id: id, packs: 2, pack_size: 10, price: 31 })));
    expect(n(made.root['line_count'])).toBe(2);
    expect(counts()).toEqual([[0, ['line_count'], true]]);
    told = [];
    await save([]);
    expect(counts()).toEqual([]);
  });
});
