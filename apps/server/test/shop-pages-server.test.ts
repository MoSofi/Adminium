// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SHOP'S OWN PAGES ON THE REAL SERVER: a landing pages add-on attached to
 * one install of a shop, on SQLite, Postgres and MySQL, read through the
 * shop's customer mount (`landing/shop-pages.ts`).
 *
 *  - The shop's config names the folder only while a pages add-on serves
 *    this install; the list says each live page's address, title and
 *    language; a page answers exactly the kit's served page document (the
 *    kit takes it as it is), its Form blocks and the buttons to them left
 *    out, a link to another page by that page's address here, each picture at
 *    its address under the shop's own folder (served as the pages door serves
 *    them), and counts one view.
 *  - A draft, a page switched off, an unknown or reserved address, a copy
 *    that no longer parses or carries a mark, another add-on's page (attached
 *    elsewhere, or never vouched for), an attachment switched off, another
 *    database's install, an unset privacy notice: one same 404.
 *  - On a domain mapped to the shop, at the root; a write drops what is kept.
 */
import { connectionsRepo, manifestsRepo, permissionsRepo, publicKeysRepo, publicScopesRepo, rolesRepo, settingsRepo, usersRepo, viewDaysRepo, type MetaDb } from '@adminium/meta';
import { parseSite } from '@adminium/site';
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { landingAddOn } from '../../../packages/manifest/test/landing-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { discoverSurfaces } from '../src/cli/surfaces-root.js';
import { useSites } from '../src/sites/document.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { PAGE_CACHE_MS } from '../src/landing/catalog.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { generatePublishableKey, sealPublishableKey } from '../src/public-api/keys.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { VIEW_COUNTS_FLUSH_NAME } from '../src/views/wiring.js';
import { pageProblems } from '@adminium/skin-kit';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { png } from './picture-images.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const IDENTITY = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const SHOP = 'shop.birchrow.example';
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const APP_DOCUMENT = { name: 'Shop', frontends: [{ side: 'staff', kind: 'spa', instances: true }, { side: 'customer', kind: 'spa', instances: true }] };
const MOUNT = '/apps/shop/customer/';
const BASE = `${MOUNT}_pages/`;

/** A clean page document. */
function doc(title: string, blocks: Doc[] = [{ id: 'h', kind: 'heading', text: title }], more: Doc = {}): Doc {
  return { v: 1, title, description: `${title}: come and see.`, blocks, ...more };
}

/** A live customer key for one database (the shop's config needs one). */
async function customerKey(meta: MetaDb, connectionId: string): Promise<void> {
  const crypto = dsnCryptoFromSecret(TEST_SECRET);
  const scope = await publicScopesRepo(meta).create({ connectionId, side: 'customer', name: `portal-${connectionId.slice(-4)}`, timezone: 'Europe/London', document: JSON.stringify({ version: 1 }) });
  const generated = generatePublishableKey();
  await publicKeysRepo(meta).create({ name: 'key', prefix: generated.prefix, tokenHash: generated.tokenHash, tokenEncrypted: sealPublishableKey(crypto, generated.token), scopeId: scope.id, side: 'customer', appKey: 'shop' });
}

describe.each(LEGS)('a shop\'s own pages on the real server — %s', (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  let root: string;
  const tables: Record<string, string> = {};
  const installs: Record<string, string> = {};
  const files: Record<string, string> = {};
  let shopInstall = '';
  let pagesId = '';
  let cookie = '';
  let seq = 0;

  /** A shopper's request, each from an address of its own. */
  const get = (url: string, headers: Record<string, string> = {}) => {
    seq += 1;
    return composed.app.inject({ method: 'GET', url, remoteAddress: `198.51.100.${String(seq % 250)}`, headers: { host: 'localhost', 'user-agent': CHROME, ...headers } });
  };
  /** A page row written straight into an add-on's pages table. */
  const row = async (addOn: string, id: number, slug: string, state: string, published: Doc | string | null, language = 'en-GB') => {
    const { db } = await h.manager.data(h.connectionId);
    const value = published === null ? null : typeof published === 'string' ? published : JSON.stringify(published);
    await db.insertInto(tables[addOn]!).values({ id, name: slug, slug, state, language, draft: value ?? JSON.stringify(doc(slug)), published: value, published_at: published === null ? null : '2026-11-20 09:00:00', updated_at: '2026-11-20 09:00:00' } as never).execute();
  };
  const setRow = async (addOn: string, id: number, values: Doc) => {
    const { db } = await h.manager.data(h.connectionId);
    await db.updateTable(tables[addOn]!).set(values as never).where('id' as never, '=', id as never).execute();
  };
  const viewsOf = async (key: number): Promise<number> => {
    await composed.jobs.scheduler.trigger(VIEW_COUNTS_FLUSH_NAME);
    return (await viewDaysRepo(h.meta).read({ installId: installs['landing-pages']!, kind: 'page', things: [String(key)], from: '2000-01-01', to: '2099-12-31' })).reduce((sum, one) => sum + one.views, 0);
  };
  /** What a write through the data routes raises: the pages read again. */
  const touched = () => composed.app.landingDoor.onRecordEvent({ connectionId: h.connectionId, table: { id: pagesId } } as never);
  /** Every miss answers the same. */
  const expectMissing = async (url: string, headers: Record<string, string> = {}) => {
    const res = await get(url, headers);
    expect(res.statusCode, `${url}: ${res.body}`).toBe(404);
    expect(res.headers['cache-control'], url).toBe('no-store');
    expect((res.json() as Doc).error.code, url).toBe('NOT_FOUND');
  };

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(landingAddOn(), { bundled: true });
    await h.stageAddOn({ ...landingAddOn(), key: 'hand-pages', name: 'Hand pages' }, { bundled: true });
    await h.stageAddOn({ ...landingAddOn(), key: 'more-pages', name: 'More pages' }, { bundled: true });
    for (const key of ['landing-pages', 'hand-pages', 'more-pages']) {
      const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key, version: '1.0.0', attachTo: ['dashboard'] } });
      expect(added.statusCode, added.body).toBe(200);
    }
    // hand-pages is never vouched for: uploaded by hand.
    for (const key of ['landing-pages', 'more-pages']) await recordDeciderTrust(h.meta, { key, version: '1.0.0', integrity: (await h.addOnStore.verifyTree(key, '1.0.0')).integrity });
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) if (record.ref === 'pages') tables[record.appKey] = record.tableName;
    for (const one of await h.meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey']).where('kind', '=', 'add-on').execute()) installs[one.manifestKey] = one.id;

    // The shop, on this database (the bare install), and a second install on another database, at `kiln`.
    const repo = manifestsRepo(h.meta, IDENTITY);
    shopInstall = (await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: h.connectionId, scopeKey: h.connectionId, document: APP_DOCUMENT })).row.id;
    const kilnDb = await connectionsRepo(h.meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Kiln', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/kiln', dataDsn: 'postgres://rw:s@db/kiln' });
    const kilnInstall = (await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: kilnDb.id, scopeKey: kilnDb.id, instanceSlug: 'kiln', document: APP_DOCUMENT })).row.id;
    await customerKey(h.meta, h.connectionId);
    await customerKey(h.meta, kilnDb.id);
    // landing-pages and hand-pages serve the shop here; landing-pages is also attached to Kiln's shop (another database); more-pages to no shop.
    await repo.attach(installs['landing-pages']!, { key: 'shop', hostInstall: shopInstall });
    await repo.attach(installs['hand-pages']!, { key: 'shop', hostInstall: shopInstall });
    await repo.attach(installs['landing-pages']!, { key: 'shop', hostInstall: kilnInstall });

    const settings = settingsRepo(h.meta);
    await settings.set('system.publicOrigin', `https://${SHOP}`, { updatedBy: null });
    await settings.set('privacy.businessName', 'Birch Row Studio', { updatedBy: null });
    await settings.set('privacy.noticeUrl', 'https://birchrow.example/privacy', { updatedBy: null });
    await settings.set('surfaces.domains', { [SHOP]: { appKey: 'shop', side: 'customer' } }, { updatedBy: null });

    root = await mkdtemp(join(tmpdir(), 'shop-pages-'));
    await mkdir(join(root, 'dist'), { recursive: true });
    await writeFile(join(root, 'dist', 'index.html'), '<!doctype html><html><body data-app="dashboard"></body></html>');
    for (const side of ['staff', 'customer']) {
      await mkdir(join(root, 'surfaces', 'shop', side), { recursive: true });
      await writeFile(join(root, 'surfaces', 'shop', side, 'index.html'), `<body data-app="shop-${side}"></body>`);
    }

    const runService = createRunService({ meta: h.meta });
    composed = await composeServer({
      // Version 1 pages, as a server with sites switched off reads them (the site format's own tests turn them on).
      env: makeEnv({ ADMINIUM_DATA_DIR: h.dataDir, HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET, ADMINIUM_EXPERIMENTAL_SITES: 'off' }),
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
    composed.app.surfaceSettings?.invalidate();

    // The pages: live, drafts, off, broken, marked, reserved; and the other add-ons' own.
    await row('landing-pages', 1, 'our-story', 'live', doc('Our story'));
    await row('landing-pages', 2, 'visiting', 'live', doc('Visiting', undefined), 'cy-GB');
    await row('landing-pages', 3, 'spring', 'draft', null);
    await row('landing-pages', 4, 'old-offer', 'off', doc('Old offer'));
    await row('landing-pages', 5, 'broken', 'live', JSON.stringify({ v: 1, title: 'Broken' }));
    await row('landing-pages', 6, 'marked', 'live', doc('Marked', [{ id: 'h', kind: 'heading', text: 'Mine', milo: true }]));
    await row('landing-pages', 7, 'login', 'live', doc('Sign in'));
    await row('landing-pages', 8, 'yawm', 'live', doc('يوم مفتوح'), 'ar-EG');
    await row('more-pages', 1, 'secret', 'live', doc('Not this shop\'s'));
    await row('hand-pages', 1, 'hand', 'live', doc('Uploaded by hand'));

    // The pictures, kept by the staff route as each page's own copies.
    pagesId = (await createPublicViews(h.meta).viewFor(h.connectionId))!.table(tables['landing-pages']!).id;
    const user = await usersRepo(h.meta).create({ email: 'pat@birchrow.example', name: 'Pat', passwordHash: await adminPasswordHash() });
    const role = await rolesRepo(h.meta).create({ slug: 'pages-pat', name: 'Pages Pat' });
    for (const one of matrixRowsFromGrants(['read', 'create', 'update'].map((action) => `table:${h.connectionId}:${pagesId}:${action}`)).rows) await permissionsRepo(h.meta).grant(role.id, one.resourceKind, one.resourceRef, one.actions as never);
    await rolesRepo(h.meta).assignToUser(user.id, role.id);
    const login = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.9.0.1', payload: { email: 'pat@birchrow.example', password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    cookie = sessionCookie(login.headers['set-cookie']);
    for (const [name, page] of [['nook', 1], ['sign', 1], ['visit', 2]] as const) {
      const kept = await composed.app.inject({ method: 'POST', url: `/api/v1/landing/landing-pages/pictures?page=${String(page)}&filename=photo.png`, headers: { host: 'localhost', cookie, 'content-type': 'image/png' }, payload: png({ exif: true }).bytes });
      expect(kept.statusCode, kept.body).toBe(201);
      files[name] = (kept.json() as Doc).data.id;
    }
    await setRow('landing-pages', 1, {
      published: JSON.stringify(
        doc(
          'Our story',
          [
            { id: 'hero', kind: 'hero', heading: 'Our story', text: 'A laser and a kiln.', picture: { file: files['nook'], alt: 'A book nook' }, button: { label: 'Ask us', link: { kind: 'form' } } },
            { id: 'words', kind: 'text', text: '<script>alert(1)</script>\n\nNell had a kiln.' },
            { id: 'sign', kind: 'picture', picture: { file: files['sign'], alt: 'A slate sign' } },
            // Another page's own picture, named here: never served for this page.
            { id: 'theirs', kind: 'picture', picture: { file: files['visit'], alt: 'Theirs' } },
            { id: 'ask', kind: 'form', form: 'frm_ask', addOn: 'forms' },
            { id: 'to-form', kind: 'button', label: 'Ask', link: { kind: 'form' } },
            { id: 'next', kind: 'button', label: 'Visiting', link: { kind: 'page', key: '2' } },
            { id: 'later', kind: 'button', label: 'Spring', link: { kind: 'page', key: '3' } },
            { id: 'out', kind: 'button', label: 'Our kiln maker', link: { kind: 'url', href: 'https://kilns.example/about' } },
          ],
          { picture: { file: files['nook'], decorative: true } },
        ),
      ),
    });
    await setRow('landing-pages', 2, { published: JSON.stringify(doc('Visiting', [{ id: 'v', kind: 'picture', picture: { file: files['visit'], alt: 'The yard' } }])) });
    // A write past the data routes: what is kept is dropped as a write would.
    touched();
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
    await rm(root, { recursive: true, force: true });
  });

  it.skipIf(!available)('names the folder in the shop\'s config while a pages add-on serves this install, and lists its live pages', async () => {
    const config = await get(`${MOUNT}surface-config.json`);
    expect(config.statusCode, config.body).toBe(200);
    expect((config.json() as Doc).pages).toEqual({ base: BASE, list: `${BASE}index.json` });
    // Kiln's shop is on another database: the add-on attached to it serves nothing there.
    expect((await get('/apps/shop/kiln/customer/surface-config.json')).json()).not.toHaveProperty('pages');

    const list = await get(`${BASE}index.json`);
    expect(list.statusCode, list.body).toBe(200);
    expect(list.headers['cache-control']).toBe('no-store');
    expect(list.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(list.headers['x-content-type-options']).toBe('nosniff');
    // Never a draft, an off page, a broken or marked copy, a reserved address, nor another add-on's page.
    expect((list.json() as Doc).pages).toEqual([
      { address: 'our-story', title: 'Our story', language: 'en-GB' },
      { address: 'visiting', title: 'Visiting', language: 'cy-GB' },
      { address: 'yawm', title: 'يوم مفتوح', language: 'ar-EG' },
    ]);
    expect((await get('/apps/shop/kiln/customer/_pages/index.json')).json()).toEqual({ pages: [] });
  });

  it.skipIf(!available)('answers a page as the kit\'s served page, ready for PageView: no form, pictures at their addresses here, links by address; and counts one view', async () => {
    const before = await viewsOf(1);
    const res = await get(`${BASE}our-story`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = res.json() as Doc;
    const at = (file: string) => `${BASE}our-story/pictures/${file}`;
    // Exactly the kit's shape, and nothing else.
    expect(Object.keys(body).sort()).toEqual(['blocks', 'description', 'language', 'picture', 'title', 'v']);
    expect(pageProblems(body, { kind: 'served' })).toEqual([]);
    expect(body).toMatchObject({ v: 1, title: 'Our story', description: 'Our story: come and see.', language: 'en-GB' });
    expect(body.picture).toEqual({ file: at(files['nook']!), decorative: true });
    // The Form block, the button to it, the Hero's button to it and the button to a page that isn't live are left out.
    expect(body.blocks.map((b: Doc) => b.id)).toEqual(['hero', 'words', 'sign', 'theirs', 'next', 'out']);
    expect(body.blocks[0]).toEqual({ id: 'hero', kind: 'hero', heading: 'Our story', text: 'A laser and a kiln.', picture: { file: at(files['nook']!), alt: 'A book nook' } });
    expect(body.blocks[1].text).toBe('<script>alert(1)</script>\n\nNell had a kiln.');
    expect(body.blocks[2].picture).toEqual({ file: at(files['sign']!), alt: 'A slate sign' });
    expect(body.blocks[3].picture.file).toBe(at(files['visit']!));
    expect(body.blocks[4]).toEqual({ id: 'next', kind: 'button', label: 'Visiting', link: { kind: 'page', key: 'visiting' } });
    expect(body.blocks[5].link).toEqual({ kind: 'url', href: 'https://kilns.example/about' });
    expect(JSON.stringify(body)).not.toContain('frm_ask');
    expect(await viewsOf(1)).toBe(before + 1);
    // Its language says its direction to the kit: Arabic is drawn right to left.
    expect((await get(`${BASE}yawm`)).json()).toMatchObject({ v: 1, language: 'ar-EG' });
  });

  it.skipIf(!available)('serves a picture as the pages door does: only the page\'s own copy that its document names', async () => {
    const res = await get(`${BASE}our-story/pictures/${files['nook']!}`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
    expect(res.headers['cache-control']).toMatch(/^public, max-age=\d+, must-revalidate$/);
    const etag = res.headers['etag'] as string;
    expect(etag).toMatch(/^"p2-[0-9a-f]{64}"$/);
    expect((await get(`${BASE}our-story/pictures/${files['nook']!}`, { 'if-none-match': etag })).statusCode).toBe(304);
    // Another page's copy named here, a page that doesn't name it, an id nobody has: nothing.
    await expectMissing(`${BASE}our-story/pictures/${files['visit']!}`);
    await expectMissing(`${BASE}visiting/pictures/${files['nook']!}`);
    await expectMissing(`${BASE}our-story/pictures/file_nothing`);
    await expectMissing(`/apps/shop/kiln/customer/_pages/visiting/pictures/${files['visit']!}`);
    expect((await get(`${BASE}visiting/pictures/${files['visit']!}`)).statusCode).toBe(200);
  });

  it.skipIf(!available)('answers one same 404 for everything it doesn\'t show', async () => {
    for (const address of ['spring', 'old-offer', 'broken', 'marked', 'login', 'nobody', 'secret', 'hand', 'Our-Story', 'a%2Fb', 'index', 'our-story/extra']) await expectMissing(`${BASE}${address}`);
    // Another database's install, a mount with no install, the staff side, a malformed folder.
    await expectMissing('/apps/shop/kiln/customer/_pages/our-story');
    await expectMissing('/apps/shop/nowhere/customer/_pages/our-story');
    await expectMissing('/apps/nothing/customer/_pages/our-story');
    await expectMissing(`${MOUNT}_pages`);
    // A root folder answers only on the shop's own domain.
    await expectMissing('/_pages/our-story');
  });

  it.skipIf(!available)('on a server with sites: serves the site format only to a side that asks, and Studio names one that did not', async () => {
    // The switch is read once at start on a real server: the pages kept are read again as it moves here.
    useSites(true);
    touched();
    onTestFinished(() => {
      useSites(false);
      touched();
    });
    // A side that doesn't ask: no pages in its config, and the one same 404 for the list and each page.
    expect((await get(`${MOUNT}surface-config.json`)).json()).not.toHaveProperty('pages');
    await expectMissing(`${BASE}index.json`);
    await expectMissing(`${BASE}our-story`);
    // Its pictures answer as before: a page it already has names them.
    expect((await get(`${BASE}our-story/pictures/${files['nook']!}`)).statusCode).toBe(200);

    expect((await get(`${MOUNT}surface-config.json?pages=2`)).json()).toMatchObject({ pages: { base: BASE, list: `${BASE}index.json?v=2` } });
    expect(((await get(`${BASE}index.json?v=2`)).json() as Doc).pages.map((one: Doc) => one.address)).toEqual(['our-story', 'visiting', 'yawm']);
    const res = await get(`${BASE}our-story?v=2`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = res.json() as Doc;
    expect(body).toMatchObject({ v: 2, defaultLanguage: 'en-GB' });
    expect(parseSite(body, { profile: 'served', mode: 'write' }).ok).toBe(true);
    const text = JSON.stringify(body);
    // Pictures at their addresses here, the link to another page by its address, no form and no mark.
    expect(text).toContain(`${BASE}our-story/pictures/${files['nook']!}`);
    expect(text).not.toContain('frm_ask');
    expect(text).not.toContain('"ai"');
    await expectMissing(`${BASE}broken?v=2`);
    await expectMissing(`${BASE}marked?v=2`);

    // Studio: the Pages add-on still writes version 1, and the shop read the old way.
    const boss = await usersRepo(h.meta).create({ email: 'boss@birchrow.example', name: 'Boss', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(boss.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.9.0.2', payload: { email: 'boss@birchrow.example', password: ADMIN_PASSWORD } });
    const notes = await composed.app.inject({ method: 'GET', url: '/api/v1/landing/page-format', headers: { host: 'localhost', cookie: sessionCookie(login.headers['set-cookie']) } });
    expect(notes.statusCode, notes.body).toBe(200);
    const data = (notes.json() as Doc).data;
    expect(data.addOns.map((one: Doc) => one.key)).toContain('landing-pages');
    expect(data.apps.find((one: Doc) => one.installId === shopInstall)).toMatchObject({ key: 'shop', copy: false });
    // Not for someone who may not manage what is installed.
    expect((await composed.app.inject({ method: 'GET', url: '/api/v1/landing/page-format', headers: { host: 'localhost', cookie } })).statusCode).toBe(403);
    useSites(false);
    expect((await composed.app.inject({ method: 'GET', url: '/api/v1/landing/page-format', headers: { host: 'localhost', cookie: sessionCookie(login.headers['set-cookie']) } })).statusCode).toBe(404);
  });

  it.skipIf(!available)('answers on a domain mapped to the shop, at the root', async () => {
    const config = await get('/surface-config.json', { host: SHOP });
    expect(config.statusCode, config.body).toBe(200);
    expect((config.json() as Doc).pages).toEqual({ base: '/_pages/', list: '/_pages/index.json' });
    const page = await get('/_pages/our-story', { host: SHOP });
    expect(page.statusCode, page.body).toBe(200);
    expect((page.json() as Doc).blocks[2].picture.file).toBe(`/_pages/our-story/pictures/${files['sign']!}`);
    expect((await get(`/_pages/our-story/pictures/${files['sign']!}`, { host: SHOP })).statusCode).toBe(200);
  });

  it.skipIf(!available)('drops a page at once when it is switched off, and its attachment when that is', async () => {
    await setRow('landing-pages', 2, { state: 'off' });
    // Past the data routes the server learns it by the record event the routes raise; else within a few seconds.
    touched();
    await expectMissing(`${BASE}visiting`);
    // The button to it goes with it.
    expect(((await get(`${BASE}our-story`)).json() as Doc).blocks.map((b: Doc) => b.id)).not.toContain('next');
    await setRow('landing-pages', 2, { state: 'live' });
    touched();
    expect((await get(`${BASE}visiting`)).statusCode).toBe(200);

    const repo = manifestsRepo(h.meta, IDENTITY);
    await repo.setAttachmentEnabled(installs['landing-pages']!, { key: 'shop', hostInstall: shopInstall }, false);
    await new Promise((resolve) => setTimeout(resolve, PAGE_CACHE_MS + 50));
    await expectMissing(`${BASE}our-story`);
    expect((await get(`${MOUNT}surface-config.json`)).json()).not.toHaveProperty('pages');
    await repo.setAttachmentEnabled(installs['landing-pages']!, { key: 'shop', hostInstall: shopInstall }, true);
    await new Promise((resolve) => setTimeout(resolve, PAGE_CACHE_MS + 50));
    expect((await get(`${BASE}our-story`)).statusCode).toBe(200);
  }, 30_000);

  it.skipIf(!available)('shows nothing while the privacy notice is unset', async () => {
    await settingsRepo(h.meta).set('privacy.noticeUrl', null as never, { updatedBy: null });
    touched();
    try {
      await expectMissing(`${BASE}our-story`);
      expect((await get(`${BASE}index.json`)).json()).toEqual({ pages: [] });
    } finally {
      await settingsRepo(h.meta).set('privacy.noticeUrl', 'https://birchrow.example/privacy', { updatedBy: null });
      touched();
    }
  });
});
