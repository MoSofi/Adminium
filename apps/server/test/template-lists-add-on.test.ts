// SPDX-License-Identifier: MIT
/**
 * TWO LISTS FROM ONE TEMPLATE THAT NAME AN ADD-ON'S ROWS: an order made from
 * a recipe takes the recipe's materials and steps, each naming a stock item.
 * While the add-on is there the links arrive with the rows, judged as a
 * person's own would be: one that names an item gone since makes no order.
 */
import { TEMPLATE_LISTS_FLOOR } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { WriteContext } from '../src/crud/write-context.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).TEMPLATE_LISTS_FLOOR }));

type Doc = Record<string, unknown>;
const IDENTITY = { manifestVersion: 1, publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT', description: { key: 'd', fallback: 'd' } };
const DESK: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: 'usr_ivy', label: 'Ivy' }, request: null };
const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string) => ({ ref, type: 'text', maxLength: 80, nullable: true });
const item = { ref: 'item_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'kit', table: 'items' } } };
const fk = (ref: string, references: string, more: Doc = {}) => ({ ref, type: 'fk', references, ...more });

const SHOP: Doc = {
  ...IDENTITY,
  kind: 'app',
  key: 'shop',
  name: 'Shop',
  version: '0.3.0',
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: TEMPLATE_LISTS_FLOOR },
  pages: [{ ref: 'shop-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'orders' } }],
  frontends: [{ side: 'staff', kind: 'none' }],
  addOns: { suggests: [{ key: 'kit', range: '>=1.0.0', reason: { 'en-US': 'Stock.' } }] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'recipes', columns: [id, text('name')] },
      { ref: 'recipe_materials', columns: [id, fk('recipe_id', 'recipes'), item] },
      { ref: 'recipe_steps', columns: [id, fk('recipe_id', 'recipes'), text('name'), item] },
      {
        ref: 'orders',
        columns: [id, text('name'), fk('recipe_id', 'recipes', { nullable: true })],
        fromTemplate: [
          { column: 'recipe_id', tasks: 'recipe_materials', children: 'order_materials', copy: ['item_id'] },
          { column: 'recipe_id', tasks: 'recipe_steps', children: 'order_steps', copy: ['name', 'item_id'] },
        ],
      },
      { ref: 'order_materials', columns: [id, fk('order_id', 'orders'), item] },
      { ref: 'order_steps', columns: [id, fk('order_id', 'orders'), text('name'), item] },
    ],
  },
};

const KIT: Doc = {
  ...IDENTITY,
  kind: 'add-on',
  key: 'kit',
  name: 'Kit',
  version: '1.0.0',
  categories: ['data'],
  compatibility: { minAdminiumVersion: '0.3.18' },
  addOn: { attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' } },
  requiredSchema: { prefixed: true, tables: [{ ref: 'items', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] }] },
  pages: [{ ref: 'kit-items', template: 'page-crud', title: { key: 't', fallback: 'Items' }, nav: { group: 'manage', icon: 'box', order: 1 }, bindings: { main: 'items' } }],
};

describe.each(LEGS)('lists from a template that name an add-on’s rows — %s', (dialect, available) => {
  let h: Harness;
  const order = async (values: Doc) => {
    const view = await loadSnapshotView(h.meta, h.connectionId, { lists: true });
    const { db, dialect: engine } = await h.manager.data(h.connectionId);
    const target = { connectionId: h.connectionId, view, table: view.table(view.model.tables.find((table) => table.name === 'shop_orders')!.id), db, dialect: engine, timezone: 'UTC' };
    return createWriteService(writeStores(h.meta)).create({ target, values, context: DESK, announce: async () => {} });
  };
  const items = async (table: string, made: unknown) => (await h.rows(`SELECT item_id FROM ${table} WHERE order_id = ${String(made)} ORDER BY id`)).map((row) => (row['item_id'] === null ? null : Number(row['item_id'])));

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(SHOP);
    const installed = await h.install('shop', '0.3.0');
    expect(installed.statusCode, installed.body).toBe(200);
    await h.stageAddOn(KIT, { bundled: true });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'kit', version: '1.0.0', attachTo: ['shop'] } });
    expect(added.statusCode, added.body).toBe(200);
    await h.rows(`INSERT INTO kit_items (id, name) VALUES (1, 'Oak'), (2, 'Glue')`);
    await h.rows(`INSERT INTO shop_recipes (id, name) VALUES (1, 'Table'), (2, 'Of an item gone since')`);
    await h.rows(`INSERT INTO shop_recipe_materials (id, recipe_id, item_id) VALUES (1, 1, 1), (2, 1, 2), (3, 2, 1)`);
    await h.rows(`INSERT INTO shop_recipe_steps (id, recipe_id, name, item_id) VALUES (1, 1, 'Glue it', 2), (2, 1, 'Wait', NULL), (3, 2, 'Use it', 99)`);
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  it.skipIf(!available)('the links arrive with the rows of both lists, and an empty one stays empty', async () => {
    const made = await order({ name: 'One', recipe_id: 1 });
    expect([await items('shop_order_materials', made['id']), await items('shop_order_steps', made['id'])]).toEqual([[1, 2], [2, null]]);
  });

  it.skipIf(!available)('a link to a row that is gone makes no order and no row of either list', async () => {
    const counted = async () => Promise.all(['shop_orders', 'shop_order_materials', 'shop_order_steps'].map(async (table) => Number((await h.rows(`SELECT COUNT(*) AS n FROM ${table}`))[0]!['n'])));
    const before = await counted();
    await expect(order({ name: 'Two', recipe_id: 2 })).rejects.toMatchObject({ statusCode: 422 });
    expect(await counted()).toEqual(before);
  });
});
