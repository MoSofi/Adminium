// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A COLUMN AN APP NO LONGER DECLARES, TURNED INTO LINKS BY THE UPDATE THAT
 * RETIRES IT (`requiredSchema.tables[].retired`), through the real installer
 * and the whole server, on SQLite, Postgres and MySQL.
 *
 * 0.1.0 files each product under a closed list (`category`: coasters, signs,
 * mugs, lamps), a required column with no default. 0.1.1 has a table of categories
 * of the shop's own and a link to it, and retires `category`:
 *
 *  - the old column is made optional, so a product saved without it is taken;
 *  - the categories table, new and empty, gets the declared rows, named in
 *    the updating person's language;
 *  - each product is linked to the category its old value names; one whose
 *    value names none of the declared rows ("lamps") is left unlinked, and
 *    the update goes on;
 *  - a copy read through the new link is worked out from the links made.
 *
 * 0.1.2 still declares it: its update writes and links nothing again. The step
 * run twice (an update finished again) writes no row twice and moves no link,
 * and a fresh install of 0.1.1 gets no category from it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Manifest } from '@adminium/manifest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { addedRetirements, retireColumns } from '../src/apps/retired-columns.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { packageTarball } from './app-bundle-helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.82' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
type Version = '0.1.0' | '0.1.1' | '0.1.2';

const ROWS = [
  { slug: 'coasters', name: { '@t': { 'en-US': 'Coasters', 'de-DE': 'Untersetzer' } }, position: 1 },
  { slug: 'signs', name: { '@t': { 'en-US': 'Signs', 'de-DE': 'Schilder' } }, position: 2 },
  { slug: 'mugs', name: { '@t': { 'en-US': 'Mugs', 'de-DE': 'Becher' } }, position: 3 },
];

function app(version: Version): Record<string, unknown> {
  const retired = version !== '0.1.0';
  const products = retired
    ? {
        ref: 'products',
        columns: [
          id,
          { ref: 'name', type: 'text', maxLength: 80 },
          { ref: 'category_id', type: 'fk', references: 'categories', nullable: true },
          // Worked out through the new link: filled by the update from the links it made.
          { ref: 'category_name', type: 'text', maxLength: 80, nullable: true, rules: { copy: { via: 'category_id', from: 'name', mode: 'always' } } },
        ],
        retired: [{ column: 'category', link: { to: 'category_id', by: 'slug', rows: ROWS } }],
      }
    : { ref: 'products', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'category', type: 'enum', enum: ['coasters', 'signs', 'mugs', 'lamps'] }] };
  const categories = { ref: 'categories', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'slug', type: 'text', maxLength: 64, unique: true }, { ref: 'position', type: 'int', nullable: true }] };
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version,
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'A shop.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.43', engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: { prefixed: true, tables: retired ? [categories, products] : [products] },
    pages: [{ ref: 'shop-products', template: 'page-crud', title: { key: 't', fallback: 'Products' }, nav: { group: 'shop', icon: 'list', order: 1 }, bindings: { rows: 'products' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`an update turns a retired column into links [${dialect}]`, () => {
    let s: WholeServer;
    const dataUrl = (ref: string): string => `/api/v1/data/${s.connectionId}/${s.t(ref)}`;
    const update = async (version: Version) => {
      const tarball = packageTarball({ 'manifest.json': JSON.stringify(app(version)), 'staff/index.html': '<!doctype html><html><body></body></html>' });
      const staged = await s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
      expect(staged.statusCode, staged.body).toBe(200);
      const updated = await s.send('owner', 'POST', '/api/v1/apps/shop/update', {});
      expect(updated.statusCode, updated.body).toBe(200);
    };
    const categories = async (): Promise<(Record<string, unknown> & { id: number; position: number })[]> =>
      (await s.rows('select id, slug, name, position from shop_categories order by position')).map((row) => ({ ...row, id: Number(row['id']), position: Number(row['position']) }));
    const links = async () => {
      const bySlug = new Map((await categories()).map((row) => [row.id, row['slug']]));
      const rows = await s.rows('select id, category_id, category_name from shop_products order by id');
      return Object.fromEntries(rows.map((row) => [Number(row['id']), row['category_id'] === null ? null : [bySlug.get(Number(row['category_id'])), row['category_name']]]));
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app('0.1.0'));
      // The owner reads German: the rows the update writes are named in it.
      const prefs = await s.send('owner', 'PATCH', '/api/v1/me/prefs', { locale: 'de_DE' });
      expect(prefs.statusCode, prefs.body).toBeLessThan(300);
      // Made on 0.1.0; one value ("lamps") the new rows do not name.
      const made = await s.send('owner', 'POST', dataUrl('products'), { values: { name: 'Walnut coasters', category: 'coasters' } });
      expect(made.statusCode, made.body).toBeLessThan(300);
      // Keys past the counter's next few, so a later save never meets them.
      // The old column requires a value before the update.
      await expect(s.rows("insert into shop_products (id, name) values (11, 'No craft')")).rejects.toThrow();
      await s.rows("insert into shop_products (id, name, category) values (12, 'House sign', 'signs'), (13, 'Hand mug', 'mugs'), (14, 'Brass lamp', 'lamps'), (15, 'Slate sign', 'signs')");
      await update('0.1.1');
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('writes the declared rows into the new, empty table, named in the updating person\'s language', async () => {
      expect((await categories()).map((row) => [row['slug'], row['name'], row.position])).toEqual([
        ['coasters', 'Untersetzer', 1],
        ['signs', 'Schilder', 2],
        ['mugs', 'Becher', 3],
      ]);
    });

    it('links every product its old value names, leaves the unknown one unlinked, and works out the copy through the link', async () => {
      expect(await links()).toEqual({ 1: ['coasters', 'Untersetzer'], 12: ['signs', 'Schilder'], 13: ['mugs', 'Becher'], 14: null, 15: ['signs', 'Schilder'] });
    });

    it('makes the old column optional: a product saved without it is taken', async () => {
      const made = await s.send('owner', 'POST', dataUrl('products'), { values: { name: 'Oak tray' } });
      expect(made.statusCode, made.body).toBeLessThan(300);
      // The old values stay as they were.
      expect((await s.rows('select category from shop_products where id = 12'))[0]?.['category']).toBe('signs');
    });

    it('an update that still declares it writes and links nothing again', async () => {
      await s.rows('update shop_products set category_id = null where id = 15');
      await s.rows("update shop_categories set name = 'Schilder und Tafeln' where slug = 'signs'");
      await update('0.1.2');
      expect((await categories()).length).toBe(3);
      expect((await links())[15]).toBeNull();
    });

    it('run twice, writes no row twice and moves no link set by hand', async () => {
      const steps = addedRetirements(app('0.1.0'), app('0.1.1') as unknown as Manifest);
      expect(steps.map((step) => [step.table, step.retired.column, step.linked])).toEqual([['products', 'category', 'categories']]);
      // A later version whose entry for the same column says something else does not run it again.
      const changed = JSON.parse(JSON.stringify(app('0.1.2'))) as { requiredSchema: { tables: { ref: string; retired?: { link: { rows: unknown[] } }[] }[] } };
      changed.requiredSchema.tables.find((table) => table.ref === 'products')!.retired![0]!.link.rows.splice(2);
      expect(addedRetirements(app('0.1.1'), changed as unknown as Manifest)).toEqual([]);
      const { db, dialect: engine } = await s.manager.data(s.connectionId);
      const coasters = (await categories())[0]!.id;
      await s.rows(`update shop_products set category_id = ${String(coasters)} where id = 12`);
      const view = await loadSnapshotView(s.meta, s.connectionId, { lists: true });
      let writes = 0;
      const run = () =>
        retireColumns({
          steps,
          view,
          db,
          dialect: engine,
          names: { products: 'shop_products', categories: 'shop_categories' },
          relax: () => Promise.resolve(false),
          writeRows: () => {
            writes += 1;
            return Promise.resolve(0);
          },
        });
      const first = await run();
      // Product 15 (unlinked by hand above) is linked again; product 12, moved by hand, keeps its link; the lamp stays out.
      expect([first.linked, first.unmatched]).toEqual([1, 1]);
      const second = await run();
      expect([second.linked, second.unmatched]).toEqual([0, 1]);
      expect(writes).toBe(2);
      const bySlug = new Map((await categories()).map((row) => [row.id, row['slug']]));
      const rows = await s.rows('select id, category_id from shop_products where id in (12, 15) order by id');
      expect(rows.map((row) => bySlug.get(Number(row['category_id'])))).toEqual(['coasters', 'signs']);
    });
  });

  describe.skipIf(!reachable)(`a fresh install of a version that retires a column [${dialect}]`, () => {
    let s: WholeServer;
    beforeAll(async () => {
      s = await wholeServer(dialect, app('0.1.1'));
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('gets no rows from the step, and has no old column', async () => {
      expect(await s.rows('select id from shop_categories')).toEqual([]);
      const made = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('products')}`, { values: { name: 'Oak tray' } });
      expect(made.statusCode, made.body).toBeLessThan(300);
      expect((await s.rows("select category_id from shop_products where name = 'Oak tray'"))[0]?.['category_id']).toBeNull();
    });
  });
}
