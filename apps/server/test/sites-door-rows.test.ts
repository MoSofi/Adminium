// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE'S ROWS (`GET /x/sites/api/<app>/rows/<entry>`), on SQLite, Postgres
 * and MySQL: an installed shop opens its products to its site through an
 * entry under the key `site`, and the door reads them through that entry as
 * the public API compiles it:
 *  - only the rows its filters reach (a hidden product never), only its
 *    columns, a page of its own length at most, in its order;
 *  - a visitor filters, searches and sorts only within the entry's lists,
 *    and anything else is one "refused" naming nothing;
 *  - an entry the app does not open, an unpublished site, and an app that is
 *    not a site all answer one "not available".
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SITE_KEY_FLOOR } from '@adminium/manifest';
import { connectionTenantConfig, settingsRepo, snapshotsRepo } from '@adminium/meta';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, describe, expect, it } from 'vitest';

import type { HostedSurface } from '../src/cli/surfaces-root.js';
import { createWriteService } from '../src/crud/write-service.js';
import type { LooseTableIdModel } from '../src/installs/table-id.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { createSwitches } from '../src/public-api/switches.js';
import { sitesDoorRoutes } from '../src/routes/sites-door/index.js';
import { sitesStudioRoutes } from '../src/routes/sites-studio/index.js';
import { useSites } from '../src/sites/document.js';
import { createSiteReadCache, SITE_READ_MS } from '../src/sites/read-cache.js';
import { createSiteScopes } from '../src/sites/scope.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { TEST_SECRET } from './cli-helpers.js';
import { shopManifest } from './fixtures/cards-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';

const scratch = mkdtempSync(join(tmpdir(), 'sites-door-rows-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const pk = { ref: 'id', type: 'int', role: 'pk' };

/** The shop, its products shown by its site: shown ones only, a short page by name. */
function shopWithSite(select: string[] = ['id', 'name', 'price', 'category']): Record<string, unknown> {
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
                { ref: 'category', type: 'enum', enum: ['bread', 'cake'], default: 'bread' },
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
        select,
        filters: [{ column: 'shown', op: 'eq', value: true }],
        orderable: ['name', 'price'],
        filterable: ['category'],
        searchable: ['name'],
        pagination: { defaultLimit: 2, maxLimit: 3, order: 'name.asc' },
      },
    ],
  };
}

const SITE = {
  v: 2,
  rev: 1,
  name: 'n',
  defaultLanguage: 'en',
  languages: ['en'],
  home: 'home',
  pages: [{ id: 'home', address: 'home', title: 't', description: 'd', sections: [{ id: 's', kind: 'section', children: [{ id: 'h', kind: 'text', as: 'heading', level: 1, text: 'n' }] }] }],
  theme: {
    colors: { light: { bg: '#ffffff', surface: '#f7f5f2', 'surface-2': '#efebe6', fg: '#1d1b18', 'fg-muted': '#5c5750', border: '#d9d3cb', accent: '#b3261e', 'accent-fg': '#ffffff', 'accent-2': '#1f4e3d', 'accent-2-fg': '#ffffff' } },
    fonts: { faces: [], heading: 'system-sans', body: 'system-sans' },
    radius: 'm',
    shadow: 'soft',
    density: 'm',
    scale: 'm',
  },
  words: { en: { n: 'Shop', t: 'Title', d: 'Description' } },
};

/** The shop's customer side as a site, published or not. */
function siteSide(name: string, published: boolean): HostedSurface {
  const dir = join(scratch, name);
  mkdirSync(join(dir, 'site', '.published'), { recursive: true });
  writeFileSync(join(dir, 'site', 'site.json'), JSON.stringify(SITE));
  if (published) writeFileSync(join(dir, 'site', '.published', 'site.json'), JSON.stringify(SITE));
  return { appKey: 'shop', side: 'customer', root: join(dir, 'site'), prefix: '/shop', manifest: null, site: true };
}

describe.each(LEGS)('a site\'s rows — %s', (dialect, available) => {
  let h: Harness;
  let door: FastifyInstance;
  afterEach(async () => {
    useSites(false);
    if (available) {
      await door.close();
      await h.close();
    }
  });

  let clock = 0;
  async function serve(surface: HostedSurface, cache = false): Promise<void> {
    const views = createPublicViews(h.meta);
    door = Fastify();
    door.setValidatorCompiler(validatorCompiler);
    door.setSerializerCompiler(serializerCompiler);
    for (const name of ['user', 'session', 'apiKey', 'apiKeyPrincipal', 'rbacResolution']) door.decorateRequest(name, null);
    await door.register(
      sitesDoorRoutes({
        meta: h.meta,
        surfaces: () => [surface],
        open: true,
        networkFeatures: true,
        desktop: false,
        trustProxy: false,
        scopes: createSiteScopes({
          meta: h.meta,
          modelOf: async (connectionId) => ((await snapshotsRepo(h.meta).latest(connectionId))?.schema as LooseTableIdModel | undefined) ?? null,
          viewFor: views.viewFor,
          tenantConfigOf: async (connectionId) => (await connectionTenantConfig(h.meta, connectionId)) ?? undefined,
        }),
        viewFor: views.viewFor,
        data: (connectionId) => h.manager.data(connectionId),
        switches: createSwitches(async (connectionId) => (await h.manager.data(connectionId)).db),
        surfaceSettings: async () => ({ apps: {}, domains: {}, statuses: { [surface.appKey]: 'installed' } }),
        previewHolds: async () => false,
        secret: TEST_SECRET,
        writes: createWriteService(),
        ...(cache ? { cache: createSiteReadCache({ now: () => clock }) } : {}),
      }),
    );
    await door.ready();
  }

  async function installed(select?: string[]): Promise<void> {
    h = await addOnHarness(dialect);
    await h.stageApp(shopWithSite(select));
    const done = await h.install('shop', '1.0.0');
    expect(done.statusCode, done.body).toBe(200);
    await settingsRepo(h.meta).set('system.publicOrigin', 'https://shop.example.com');
    const rows: [string, number, string, boolean][] = [
      ['Rye loaf', 4.5, 'bread', true],
      ['Apple cake', 12, 'cake', true],
      ['Brioche', 3.2, 'bread', true],
      ['Carrot cake', 11, 'cake', true],
      ['Staff lunch', 0, 'bread', false],
    ];
    for (const [name, price, category, shown] of rows) {
      const flag = dialect === 'postgres' ? String(shown) : shown ? '1' : '0';
      await h.rows(`INSERT INTO shop_products (name, price, category, shown) VALUES ('${name}', ${String(price)}, '${category}', ${flag})`);
    }
    useSites(true);
  }

  const get = (path: string) => door.inject({ method: 'GET', url: `/x/sites/api/shop/rows/${path}` });
  const names = (body: { rows: { name: string }[] }) => body.rows.map((row) => row.name);

  it.skipIf(!available)('reads the rows its entry reaches, its columns, its page and order', async () => {
    await installed();
    await serve(siteSide(`a-${dialect}`, true));
    const first = await get('products');
    expect(first.statusCode, first.body).toBe(200);
    const body = first.json();
    expect(names(body)).toEqual(['Apple cake', 'Brioche']);
    expect(Object.keys(body.rows[0]).sort()).toEqual(['category', 'id', 'name', 'price']);
    expect(body.next).not.toBeNull();
    // A page is the entry's at most, whatever is asked; the hidden product is never there.
    const all = (await get('products?limit=50')).json();
    expect(names(all)).toEqual(['Apple cake', 'Brioche', 'Carrot cake']);
    const rest = (await get(`products?limit=3&cursor=${encodeURIComponent(all.next)}`)).json();
    expect(names(rest)).toEqual(['Rye loaf']);
    // Within the entry's own lists.
    expect(names((await get(`products?where=${encodeURIComponent(JSON.stringify({ column: 'category', op: 'eq', value: 'cake' }))}`)).json())).toEqual(['Apple cake', 'Carrot cake']);
    expect(names((await get('products?order=price.desc&limit=3')).json())).toEqual(['Apple cake', 'Carrot cake', 'Rye loaf']);
    expect(names((await get('products?q=cake')).json())).toEqual(['Apple cake', 'Carrot cake']);
  });

  it.skipIf(!available)('pages an entry that keeps its key back by the door\'s own offsets, never the key', async () => {
    await installed(['name', 'price', 'category']);
    await serve(siteSide(`k-${dialect}`, true));
    const first = await get('products');
    expect(first.statusCode, first.body).toBe(200);
    const body = first.json();
    expect(names(body)).toEqual(['Apple cake', 'Brioche']);
    expect(Object.keys(body.rows[0]).sort()).toEqual(['category', 'name', 'price']);
    expect(body.next).toBe('o:2');
    const rest = (await get(`products?cursor=${encodeURIComponent(body.next)}`)).json();
    expect(names(rest)).toEqual(['Carrot cake', 'Rye loaf']);
    expect(rest.next).toBe('o:4');
    expect((await get('products?cursor=o:4')).json()).toMatchObject({ rows: [], next: null });
    // A cursor the door did not write is refused, as is one past the deepest page.
    expect((await get('products?cursor=bogus')).statusCode).toBe(400);
    expect((await get('products?cursor=o:999999')).statusCode).toBe(400);
  });

  it.skipIf(!available)('shows a row\'s picture only through a column its entry shows as one', async () => {
    await installed();
    await serve(siteSide(`pic-${dialect}`, true));
    // `name` is shown, but not as a picture; `nothing` is no column; a row of no entry is none.
    for (const url of ['products/1/name/file_01ARZ3NDEKTSV4RRFFQ69G5FAV', 'products/1/nothing/file_01ARZ3NDEKTSV4RRFFQ69G5FAV', 'staff/1/name/file_01ARZ3NDEKTSV4RRFFQ69G5FAV']) {
      const got = await door.inject({ method: 'GET', url: `/x/sites/api/shop/pictures/${url}` });
      expect(got.statusCode, url).toBe(404);
      expect(got.json(), url).toMatchObject({ state: 'unavailable' });
    }
  });

  it.skipIf(!available)('tells Studio what anyone can see of a site, and nothing of an app that is not one', async () => {
    await installed();
    const surface = siteSide(`studio-${dialect}`, true);
    const views = createPublicViews(h.meta);
    const studio = Fastify();
    studio.setValidatorCompiler(validatorCompiler);
    studio.setSerializerCompiler(serializerCompiler);
    studio.decorate('rbac', { require: () => async () => undefined } as never);
    const scopes = createSiteScopes({
      meta: h.meta,
      modelOf: async (connectionId) => ((await snapshotsRepo(h.meta).latest(connectionId))?.schema as LooseTableIdModel | undefined) ?? null,
      viewFor: views.viewFor,
      tenantConfigOf: async (connectionId) => (await connectionTenantConfig(h.meta, connectionId)) ?? undefined,
    });
    await studio.register(sitesStudioRoutes({ surfaces: () => [surface], scopes }), { prefix: '/api/v1' });
    try {
      const told = await studio.inject({ method: 'GET', url: '/api/v1/sites/shop' });
      expect(told.statusCode, told.body).toBe(200);
      expect(told.json()).toEqual({ published: true, rev: 1, anyone: [{ table: 'products', columns: ['id', 'name', 'price', 'category'] }], formsInto: [] });
      expect((await studio.inject({ method: 'GET', url: '/api/v1/sites/other' })).statusCode).toBe(404);
      // Never published: said so, with what it would open.
      rmSync(join(scratch, `studio-${dialect}`, 'site', '.published', 'site.json'));
      expect((await studio.inject({ method: 'GET', url: '/api/v1/sites/shop' })).json()).toMatchObject({ published: false, rev: null });
      // Sites off: no site app at all.
      useSites(false);
      expect((await studio.inject({ method: 'GET', url: '/api/v1/sites/shop' })).statusCode).toBe(404);
    } finally {
      await studio.close();
    }
  });

  it.skipIf(!available)('refuses a question outside the entry\'s lists, naming nothing', async () => {
    await installed();
    await serve(siteSide(`b-${dialect}`, true));
    for (const path of [
      `products?where=${encodeURIComponent(JSON.stringify({ column: 'shown', op: 'eq', value: false }))}`,
      `products?where=${encodeURIComponent(JSON.stringify({ column: 'price', op: 'gte', value: 0 }))}`,
      `products?where=${encodeURIComponent(JSON.stringify({ column: 'category', op: 'like', value: '%' }))}`,
      'products?where=nonsense',
      'products?order=shown.asc',
      'products?q=c',
      'products?offset=100000',
      'products?cursor=not-a-cursor',
      'products?offset=1&cursor=x',
    ]) {
      const answer = await get(path);
      expect(answer.statusCode, path).toBe(400);
      expect(answer.json(), path).toEqual({ state: 'refused' });
    }
  });

  it.skipIf(!available)('reads one row by its id, within the entry\'s filters', async () => {
    await installed();
    await serve(siteSide(`r-${dialect}`, true));
    const listed = (await get('products?limit=3')).json().rows as { id: number; name: string }[];
    const apple = listed.find((row) => row.name === 'Apple cake')!;
    const one = await door.inject({ method: 'GET', url: `/x/sites/api/shop/row/products/${String(apple.id)}` });
    expect(one.statusCode, one.body).toBe(200);
    expect(one.json()).toEqual({ state: 'live', row: apple });
    // The hidden product, an id that does not parse and one that is not there: one "not available".
    const hidden = Number((await h.rows("SELECT id FROM shop_products WHERE name = 'Staff lunch'"))[0]!['id']);
    for (const id of [String(hidden), 'abc', '999999']) {
      const answer = await door.inject({ method: 'GET', url: `/x/sites/api/shop/row/products/${id}` });
      expect(answer.statusCode, id).toBe(404);
      expect(answer.json(), id).toMatchObject({ state: 'unavailable' });
    }
  });

  it.skipIf(!available)('groups the rows by a column it shows, and draws a board by an enum\'s values', async () => {
    await installed();
    await serve(siteSide(`g-${dialect}`, true));
    const ask = (kind: string, query: string) => door.inject({ method: 'GET', url: `/x/sites/api/shop/${kind}/products?${query}` });
    const grouped = (body: { groups: { value: string | null; rows: { name: string }[] }[] }) => body.groups.map((group) => [group.value, group.rows.map((row) => row.name)]);
    // One page of the rows (the entry's longest, three), grouped: nothing beyond the rows shown.
    expect(grouped((await ask('groups', 'by=category')).json())).toEqual([
      ['bread', ['Brioche', 'Rye loaf']],
      ['cake', ['Apple cake']],
    ]);
    // A board keeps every stage, an empty one too, in the app's order.
    await h.rows("UPDATE shop_products SET category = 'bread' WHERE name LIKE '%cake'");
    expect(grouped((await ask('board', 'by=category')).json())).toEqual([
      ['bread', ['Apple cake', 'Brioche', 'Carrot cake']],
      ['cake', []],
    ]);
    expect(grouped((await ask('groups', `by=category&q=cake`)).json())).toEqual([['bread', ['Apple cake', 'Carrot cake']]]);
    // Within each group by a column the entry lets a visitor order by, as a price list asks.
    expect(grouped((await ask('groups', 'by=category&order=name.desc')).json())).toEqual([['bread', ['Rye loaf', 'Carrot cake', 'Brioche']]]);
    expect((await ask('groups', 'by=category&order=shown')).statusCode).toBe(400);
    expect((await ask('groups', 'by=category&order=name;drop')).statusCode).toBe(400);
    // Only by a column it shows; a board only by an enum.
    for (const [kind, query] of [['groups', 'by=shown'], ['board', 'by=name'], ['groups', `by=category&where=${encodeURIComponent(JSON.stringify({ column: 'shown', op: 'eq', value: false }))}`]] as const) {
      const answer = await ask(kind, query);
      expect(answer.statusCode, `${kind} ${query}`).toBe(400);
      expect(answer.json()).toEqual({ state: 'refused' });
    }
  });

  it.skipIf(!available)('keeps an answer for its time: a write made around every door is seen when it is up', async () => {
    await installed();
    clock = 0;
    await serve(siteSide(`k-${dialect}`, true), true);
    expect(names((await get('products')).json())).toEqual(['Apple cake', 'Brioche']);
    await h.rows("UPDATE shop_products SET name = 'Almond cake' WHERE name = 'Apple cake'");
    expect(names((await get('products')).json())).toEqual(['Apple cake', 'Brioche']);
    clock = SITE_READ_MS;
    expect(names((await get('products')).json())).toEqual(['Almond cake', 'Brioche']);
  });

  it.skipIf(!available)('says "not available" for an entry not opened to the site, an unpublished site and sites off', async () => {
    await installed();
    await serve(siteSide(`c-${dialect}`, true));
    expect((await get('hours')).statusCode).toBe(404);
    expect((await get('nowhere')).json()).toMatchObject({ state: 'unavailable' });
    useSites(false);
    expect((await get('products')).statusCode).toBe(404);
    await door.close();
    useSites(true);
    await serve(siteSide(`d-${dialect}`, false));
    expect((await get('products')).statusCode).toBe(404);
  });
});
