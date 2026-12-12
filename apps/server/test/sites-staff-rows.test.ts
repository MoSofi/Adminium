// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE ENTRY'S ROWS AS ITS EDITOR SEES THEM (`sites/staff-rows.ts`, what the
 * canvas reads through `GET /designer/sessions/:id/site/rows`), on SQLite,
 * Postgres and MySQL:
 *  - only the rows the entry's filters reach, only its columns, in its order,
 *    named by their key;
 *  - a page of 50 at most, whatever is asked, and never the entry's own visitor
 *    page length (an editor sees past it);
 *  - an app that is not installed, or an entry it does not open, is "unapplied".
 *
 * The route's own answers (404, 409, the shape) are in `operator-ai.test.ts`.
 */
import { SITE_KEY_FLOOR } from '@adminium/manifest';
import { connectionTenantConfig, snapshotsRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import type { LooseTableIdModel } from '../src/installs/table-id.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { createSiteScopes } from '../src/sites/scope.js';
import { createSiteStaffRows, SITE_STAFF_ROWS_MOST } from '../src/sites/staff-rows.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { shopManifest } from './fixtures/cards-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';

const pk = { ref: 'id', type: 'int', role: 'pk' };

/** The shop, its products shown by its site: shown ones only, by name, two to a visitor's page. */
function shopWithSite(): Record<string, unknown> {
  const base = shopManifest();
  const schema = base['requiredSchema'] as { prefixed: true; tables: { ref: string }[] };
  return {
    ...base,
    compatibility: { minAdminiumVersion: SITE_KEY_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: {
      ...schema,
      tables: schema.tables.map((table) =>
        table.ref === 'products'
          ? {
              ref: 'products',
              columns: [
                pk,
                { ref: 'name', type: 'text', maxLength: 80, rules: { personal: false } },
                { ref: 'price', type: 'decimal', scale: 2, default: 0 },
                { ref: 'note', type: 'text', maxLength: 80, nullable: true, rules: { personal: false } },
                { ref: 'shown', type: 'bool', default: true },
              ],
            }
          : table,
      ),
    },
    publicAccess: [
      {
        table: 'products',
        key: 'site',
        methods: ['GET'],
        select: ['name', 'price'],
        filters: [{ column: 'shown', op: 'eq', value: true }],
        orderable: ['name', 'price'],
        pagination: { defaultLimit: 2, maxLimit: 3, order: 'name.asc' },
      },
    ],
  };
}

describe.each(LEGS)('a site entry’s rows, as its editor sees them — %s', (dialect, available) => {
  let h: Harness;
  afterEach(async () => {
    if (available) await h.close();
  });

  function reader() {
    const views = createPublicViews(h.meta);
    return createSiteStaffRows({
      scopes: createSiteScopes({
        meta: h.meta,
        modelOf: async (connectionId) => ((await snapshotsRepo(h.meta).latest(connectionId))?.schema as LooseTableIdModel | undefined) ?? null,
        viewFor: views.viewFor,
        tenantConfigOf: async (connectionId) => (await connectionTenantConfig(h.meta, connectionId)) ?? undefined,
      }),
      viewFor: views.viewFor,
      data: (connectionId) => h.manager.data(connectionId),
    });
  }

  it.skipIf(!available)('reads only what the entry shows: its rows, its columns, its order, each named by its key', async () => {
    h = await addOnHarness(dialect);
    await h.stageApp(shopWithSite());
    const done = await h.install('shop', '1.0.0');
    expect(done.statusCode, done.body).toBe(200);
    const rows: [string, number, boolean][] = [
      ['Rye loaf', 4.5, true],
      ['Apple cake', 12, true],
      ['Brioche', 3.2, true],
      ['Staff lunch', 0, false],
    ];
    for (const [name, price, shown] of rows) {
      const flag = dialect === 'postgres' ? String(shown) : shown ? '1' : '0';
      await h.rows(`INSERT INTO shop_products (name, price, note, shown) VALUES ('${name}', ${String(price)}, 'kept back', ${flag})`);
    }
    const staff = reader();

    const read = await staff.rowsOf('shop', 'products', 10);
    expect(read.state).toBe('rows');
    if (read.state !== 'rows') return;
    // Past the visitor's page of two (an editor sees more), never the hidden row, in the entry's order.
    expect(read.rows.map((row) => row.values['name'])).toEqual(['Apple cake', 'Brioche', 'Rye loaf']);
    // Its columns only: not the key it is named by, not a column the entry does not select.
    for (const row of read.rows) {
      expect(Object.keys(row.values).sort()).toEqual(['name', 'price']);
      expect(row.id).toMatch(/^\d+$/);
    }
    expect(new Set(read.rows.map((row) => row.id)).size).toBe(3);

    const one = await staff.rowsOf('shop', 'products', 1);
    expect(one.state === 'rows' ? one.rows.map((row) => row.values['name']) : null).toEqual(['Apple cake']);
    // A page is 50 at most, whatever is asked.
    for (let n = 0; n < SITE_STAFF_ROWS_MOST + 5; n += 1) await h.rows(`INSERT INTO shop_products (name, price, shown) VALUES ('Bun ${String(n).padStart(2, '0')}', 1, ${dialect === 'postgres' ? 'true' : '1'})`);
    const many = await staff.rowsOf('shop', 'products', 500);
    expect(many.state === 'rows' ? many.rows.length : null).toBe(SITE_STAFF_ROWS_MOST);
  });

  it.skipIf(!available)('is "unapplied" for an app not installed here, and for a table its site does not open', async () => {
    h = await addOnHarness(dialect);
    const staff = reader();
    expect(await staff.rowsOf('shop', 'products', 10)).toEqual({ state: 'unapplied' });
    await h.stageApp(shopWithSite());
    expect((await h.install('shop', '1.0.0')).statusCode).toBe(200);
    expect(await staff.rowsOf('shop', 'hours', 10)).toEqual({ state: 'unapplied' });
  });
});
