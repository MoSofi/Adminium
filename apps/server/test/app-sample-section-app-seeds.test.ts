// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ROWS AN APP SHIPS FOR AN ADD-ON MAY NAME THE APP'S OWN STARTING ROWS.
 *
 * An app's sample names a row its install seeded by the row's `@label`
 * (`{"@ref": "late"}`), found again in its table. The file of rows it ships
 * for an add-on may name them too: a row of an own table only that file fills
 * (a product the Customiser's rows point at) filed under a category the app's
 * `seeds` wrote. Before, such a row was left out without a word, since the
 * file only knew its own labels, the app's sample's and the add-on's seeds.
 * A starting row the operator deleted since is not there to name: the row
 * that names it is left out, and the rest still go in.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { createSampleDataService, findSampleApp } from '../src/apps/sample-data.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { stockKitManifest } from './fixtures/stock-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';

let h: Harness | null = null;
afterEach(async () => {
  await h?.close();
  h = null;
});

const pk = { ref: 'id', type: 'int', role: 'pk' };

/** A shop whose install seeds two shelves, and whose rows for the kit file its own boxes under them. */
function shop() {
  const manifest = {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.3.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'd' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.28' },
    pages: [{ ref: 'shelves', template: 'page-crud', title: { key: 't', fallback: 'Shelves' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'shelves' } }],
    frontends: [{ side: 'staff', kind: 'none' }],
    addOns: { suggests: [{ key: 'stock-kit', range: '>=1.0.0', reason: { 'en-US': 'Keeps the stock.' } }] },
    requiredSchema: {
      tables: [
        { ref: 'shelves', keyField: 'name', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'slug', type: 'text', maxLength: 40, unique: true }] },
        {
          ref: 'boxes',
          columns: [
            pk,
            { ref: 'name', type: 'text', maxLength: 80 },
            { ref: 'shelf_id', type: 'fk', references: 'shelves', nullable: true },
            // What makes it a table of this file: a link into the kit's items.
            { ref: 'item_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'stock-kit', table: 'items' } } },
          ],
        },
      ],
    },
    seeds: [
      {
        table: 'shelves',
        rows: [
          { '@label': 'shelf-top', name: { '@t': { 'en-US': 'Top', 'de-DE': 'Oben' } }, slug: 'top' },
          { '@label': 'shelf-low', name: { '@t': { 'en-US': 'Low', 'de-DE': 'Unten' } }, slug: 'low' },
        ],
      },
    ],
    sampleData: { file: 'seeds/shop.sample.json', addOns: { 'stock-kit': { file: 'seeds/shop.stock-kit.sample.json' } } },
  };
  const section = {
    tables: [
      { ref: 'items', rows: [{ name: 'Sugar', opening: '6.00' }] },
      {
        ref: 'boxes',
        own: true,
        rows: [
          { name: 'Sugar box', shelf_id: { '@ref': 'shelf-top' } },
          { name: 'Salt box', shelf_id: { '@ref': 'shelf-low' } },
        ],
      },
    ],
  };
  const files = {
    'seeds/shop.sample.json': JSON.stringify({ format: 'adminium.sample/1', app: 'shop', tables: [{ ref: 'shelves', rows: [{ name: 'Side', slug: 'side' }] }] }),
    'seeds/shop.stock-kit.sample.json': JSON.stringify({ format: 'adminium.sample/1', app: 'shop', addOn: 'stock-kit', ...section }),
  };
  return { manifest, files };
}

const OPTS = { locale: 'en-US', userId: null, userLabel: 'test' };

describe.each(LEGS)("an app's rows for an add-on name the app's own starting rows — %s", (dialect, available) => {
  async function world(): Promise<Harness> {
    const harness = await addOnHarness(dialect, { unbuiltWords: {} });
    const made = shop();
    await harness.stageAddOn(stockKitManifest(), { bundled: true });
    await harness.stageApp(made.manifest, made.files);
    const installed = await harness.install('shop', '0.3.0', { addOns: [{ key: 'stock-kit', version: '1.0.0' }] });
    expect(installed.statusCode, installed.body).toBe(200);
    return harness;
  }
  const boxes = async (harness: Harness) =>
    (await harness.rows('SELECT b.name AS box, s.slug AS shelf FROM boxes b LEFT JOIN shelves s ON s.id = b.shelf_id ORDER BY b.id')).map((row) => [row['box'], row['shelf']]);

  it.runIf(available)('files each own row under the starting row it names', async () => {
    h = await world();
    const added = await createSampleDataService(h.sampleData).add((await findSampleApp(h.meta, 'shop'))!, OPTS);
    expect(added.counts).toEqual({ shelves: 1, 'stock-kit:items': 1, boxes: 2 });
    expect(await boxes(h)).toEqual([
      ['Sugar box', 'top'],
      ['Salt box', 'low'],
    ]);
  });

  it.runIf(available)('leaves out the row that names a starting row the operator deleted, and adds the rest', async () => {
    h = await world();
    await h.rows("DELETE FROM shelves WHERE slug = 'low'");
    const added = await createSampleDataService(h.sampleData).add((await findSampleApp(h.meta, 'shop'))!, OPTS);
    expect(added.counts).toEqual({ shelves: 1, 'stock-kit:items': 1, boxes: 1 });
    expect(await boxes(h)).toEqual([['Sugar box', 'top']]);
  });
});
