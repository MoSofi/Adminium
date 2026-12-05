// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN INSTALL'S OWN LANDING PAGES, FOR ITS STAFF (`GET /apps/:key/landing-pages`,
 * 0.3.91), on the real server, on SQLite, Postgres and MySQL.
 *
 *  - Whoever may open the install's staff screens reads every page of each
 *    landing pages add-on attached to it, every state, by key, name,
 *    address, state, language and times; never its content.
 *  - Where the dashboard opens each (`/add-ons/<address>/<ref>/page/<key>`)
 *    is answered only to a reader who could open it: the pages table read,
 *    the page's own permission, and the dashboard (not screens-only).
 *  - Without the install's own staff grant: 403. Another database's install
 *    is not this one's, and lists no add-on attached elsewhere.
 */
import { connectionsRepo, manifestsRepo, permissionsRepo, rolesRepo, usersRepo, type MetaDb } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { landingAddOn } from '../../../packages/manifest/test/landing-fixture.js';
import { discoverSurfaces } from '../src/cli/surfaces-root.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const IDENTITY = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const APP_DOCUMENT = { name: 'Shop', frontends: [{ side: 'staff', kind: 'spa', instances: true }] };
const ROUTE = '/api/v1/apps/shop/landing-pages';

/** The landing pages add-on, with its editor as a dashboard page keyed as the add-on. */
function pagesAddOn(): Record<string, unknown> {
  const manifest = landingAddOn() as { addOn: Record<string, unknown> } & Record<string, unknown>;
  return {
    ...manifest,
    addOn: { ...manifest.addOn, hostApi: 1, pages: [{ ref: 'landing-pages', title: { key: 'landing.nav', fallback: 'Landing pages' }, icon: 'file', client: 'dist/pages.js', nav: { group: 'library', order: 23 } }] },
  };
}

describe.each(LEGS)('an install\'s own landing pages, for its staff — %s', (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  let root: string;
  let pagesTable = '';
  let pagesId = '';
  let shopInstall = '';
  let kilnInstall = '';
  const cookies: Record<string, string> = {};
  let seq = 0;

  /** As a side asks: naming its own copy, the bare one unless told otherwise (two copies and none named is 409). */
  const get = (who: string, url = ROUTE, headers: Record<string, string> = { 'x-adminium-install': shopInstall }) =>
    composed.app.inject({ method: 'GET', url, headers: { host: 'localhost', cookie: cookies[who]!, ...headers } });

  /** A person holding these grants, by one role of their own, signed in. */
  async function person(who: string, grants: readonly string[], role: { appKey?: string; manifestId?: string; screensOnly?: boolean } = {}): Promise<void> {
    const meta: MetaDb = h.meta;
    const user = await usersRepo(meta).create({ email: `${who}@birchrow.example`, name: who, passwordHash: await adminPasswordHash() });
    const made = await rolesRepo(meta).create({ slug: `lp-${who}`, name: who, ...role });
    for (const one of matrixRowsFromGrants([...grants]).rows) await permissionsRepo(meta).grant(made.id, one.resourceKind, one.resourceRef, one.actions as never);
    await rolesRepo(meta).assignToUser(user.id, made.id);
    seq += 1;
    const login = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.9.1.${String(seq)}`, payload: { email: `${who}@birchrow.example`, password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    cookies[who] = sessionCookie(login.headers['set-cookie']);
  }

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(pagesAddOn(), { bundled: true, files: { 'dist/pages.js': 'export default function Pages() { return null; }' } });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'landing-pages', version: '1.0.0', attachTo: ['dashboard'] } });
    expect(added.statusCode, added.body).toBe(200);
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) if (record.appKey === 'landing-pages' && record.ref === 'pages') pagesTable = record.tableName;
    const landingInstall = (await h.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'landing-pages').executeTakeFirstOrThrow()).id;

    // The shop on this database (the bare install), and a second copy on another database, at `kiln`; the add-on is attached to both.
    const repo = manifestsRepo(h.meta, IDENTITY);
    shopInstall = (await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: h.connectionId, scopeKey: h.connectionId, document: APP_DOCUMENT })).row.id;
    const kilnDb = await connectionsRepo(h.meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Kiln', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/kiln', dataDsn: 'postgres://rw:s@db/kiln' });
    kilnInstall = (await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: kilnDb.id, scopeKey: kilnDb.id, instanceSlug: 'kiln', document: APP_DOCUMENT })).row.id;
    await repo.attach(landingInstall, { key: 'shop', hostInstall: shopInstall });
    await repo.attach(landingInstall, { key: 'shop', hostInstall: kilnInstall });

    root = await mkdtemp(join(tmpdir(), 'landing-install-pages-'));
    await mkdir(join(root, 'dist'), { recursive: true });
    await writeFile(join(root, 'dist', 'index.html'), '<!doctype html><html><body data-app="dashboard"></body></html>');
    await mkdir(join(root, 'surfaces', 'shop', 'staff'), { recursive: true });
    await writeFile(join(root, 'surfaces', 'shop', 'staff', 'index.html'), '<body data-app="shop-staff"></body>');
    const runService = createRunService({ meta: h.meta });
    composed = await composeServer({
      env: makeEnv({ ADMINIUM_DATA_DIR: h.dataDir, HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: createApplyService({ meta: h.meta, runService }),
      allowed: null,
      staticRoot: join(root, 'dist'),
      surfaces: discoverSurfaces(join(root, 'surfaces')),
      logger: false,
      telemetry: false,
    });
    await composed.app.ready();
    await composed.addOnsLoaded;
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();

    // Three pages, one in each state.
    const { db } = await h.manager.data(h.connectionId);
    const page = (title: string) => JSON.stringify({ v: 1, title, description: `${title}.`, blocks: [{ id: 'h', kind: 'heading', text: title }] });
    for (const [id, name, slug, state, published] of [
      [1, 'Our story', 'our-story', 'live', page('Our story')],
      [2, 'Spring', 'spring', 'draft', null],
      [3, 'Old offer', 'old-offer', 'off', page('Old offer')],
    ] as const) {
      await db
        .insertInto(pagesTable)
        .values({ id, name, slug, state, language: 'en-GB', draft: page(name), published, published_at: published === null ? null : '2026-11-20 09:00:00', updated_at: '2026-11-21 10:30:00' } as never)
        .execute();
    }
    pagesId = (await createPublicViews(h.meta).viewFor(h.connectionId))!.table(pagesTable).id;

    await person('manager', ['app:shop:staff', `table:${h.connectionId}:${pagesId}:read`, `table:${h.connectionId}:${pagesId}:update`, 'page:landing-pages:view']);
    await person('clerk', ['app:shop:staff']);
    await person('stranger', [`table:${h.connectionId}:${pagesId}:read`]);
    await person('till', ['app:shop:staff', `table:${h.connectionId}:${pagesId}:read`, 'page:landing-pages:view'], { appKey: 'shop', manifestId: shopInstall, screensOnly: true });
    await person('kiln', ['app:shop~kiln:staff']);
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
    await rm(root, { recursive: true, force: true });
  });

  it.skipIf(!available)('lists every page of the install, every state, with the editor on each for who can open it', async () => {
    const res = await get('manager');
    expect(res.statusCode, res.body).toBe(200);
    const data = (res.json() as Doc).data;
    expect(data.installId).toBe(shopInstall);
    expect(data.addOns).toEqual([{ key: 'landing-pages', address: 'landing-pages', name: 'Landing pages', href: '/add-ons/landing-pages/landing-pages' }]);
    expect(data.pages.map((one: Doc) => [one.key, one.title, one.address, one.state, one.language, one.href])).toEqual([
      ['1', 'Our story', 'our-story', 'live', 'en-GB', '/add-ons/landing-pages/landing-pages/page/1'],
      ['2', 'Spring', 'spring', 'draft', 'en-GB', '/add-ons/landing-pages/landing-pages/page/2'],
      ['3', 'Old offer', 'old-offer', 'off', 'en-GB', '/add-ons/landing-pages/landing-pages/page/3'],
    ]);
    for (const one of data.pages as Doc[]) {
      expect(one.addOn).toBe('landing-pages');
      expect(typeof one.updatedAt).toBe('number');
      // Never the page itself.
      expect(Object.keys(one).sort()).toEqual(['addOn', 'address', 'href', 'key', 'language', 'publishedAt', 'state', 'title', 'updatedAt']);
    }
    expect(data.pages[0].publishedAt).toEqual(expect.any(Number));
    expect(data.pages[1].publishedAt).toBeNull();
  });

  it.skipIf(!available)('names no link into the dashboard to a reader who cannot open it there', async () => {
    // The staff screens alone: every page, no link (no read of the pages, no page permission).
    const clerk = (await get('clerk')).json() as Doc;
    expect(clerk.data.pages.map((one: Doc) => one.state)).toEqual(['live', 'draft', 'off']);
    expect(clerk.data.pages.every((one: Doc) => one.href === null)).toBe(true);
    expect(clerk.data.addOns[0].href).toBeNull();
    // Screens-only: their app's route is open to them, the dashboard is not.
    const till = await get('till');
    expect(till.statusCode, till.body).toBe(200);
    expect((till.json() as Doc).data.pages).toHaveLength(3);
    expect((till.json() as Doc).data.pages.every((one: Doc) => one.href === null)).toBe(true);
  });

  it.skipIf(!available)('refuses whoever may not open the install’s staff screens, and keeps each install to its own database', async () => {
    const stranger = await get('stranger');
    expect(stranger.statusCode, stranger.body).toBe(403);
    expect((stranger.json() as Doc).error.details.reason).toBe('NO_STAFF_ACCESS');
    // The bare install's grant opens no other copy, and the other copy's no bare one.
    expect((await get('clerk', ROUTE, { 'x-adminium-install': kilnInstall })).statusCode).toBe(403);
    expect((await get('kiln', ROUTE, { 'x-adminium-install': shopInstall })).statusCode).toBe(403);
    // Kiln's copy: the add-on attached to it is on another database, so it lists nothing.
    const kiln = await get('kiln', ROUTE, { 'x-adminium-install': kilnInstall });
    expect(kiln.statusCode, kiln.body).toBe(200);
    expect((kiln.json() as Doc).data).toEqual({ installId: kilnInstall, addOns: [], pages: [] });
    // By its address too; and with nothing naming a copy, which one is asked.
    expect((await get('kiln', '/api/v1/apps/shop~kiln/landing-pages', {})).json()).toEqual({ data: { installId: kilnInstall, addOns: [], pages: [] } });
    expect((await get('manager', ROUTE, {})).statusCode).toBe(409);
    expect((await get('stranger', ROUTE, {})).statusCode).toBe(403);
  });
});
