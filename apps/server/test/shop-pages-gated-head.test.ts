// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SHOP'S OWN PAGES BEHIND A GATE, AND AN IN-SITE PAGE'S HEAD (from 0.3.91),
 * on the real server, on SQLite, Postgres and MySQL:
 *
 *  - EV15: a customer surface that keeps a visitor out (members-only,
 *    invited group, switched off) names no `pages` in its config, and its
 *    `_pages/` folder answers the one same 404 (a read there carries no
 *    customer session to judge); an open surface is unchanged.
 *  - EV12: for an app whose served build's skin contract names `pages.prefix`
 *    (`/p/`), a path under it naming a live page of the mount's install is
 *    sent the app's `index.html` with that page's title, description and
 *    canonical `/x/pages/<address>` address; a draft, an unknown page,
 *    another database's install, a gated surface, the app's other paths and
 *    a build without `pages.prefix` get the file as it is.
 */
import { connectionsRepo, manifestsRepo, publicKeysRepo, publicScopesRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { landingAddOn } from '../../../packages/manifest/test/landing-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { discoverSurfaces } from '../src/cli/surfaces-root.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { generatePublishableKey, sealPublishableKey } from '../src/public-api/keys.js';
import { forgetSkinVerdicts } from '../src/skins/state.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const IDENTITY = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const SHOP = 'shop.birchrow.example';
const MEMBERS = 'members.birchrow.example';
const TRADE = 'trade.birchrow.example';
const SHUT = 'shut.birchrow.example';
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const APP_DOCUMENT = { name: 'Shop', frontends: [{ side: 'staff', kind: 'spa', instances: true }, { side: 'customer', kind: 'spa', instances: true }] };
const MOUNT = '/apps/shop/customer/';
const BUILD_HEAD = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Birch &amp; Row</title><meta name="description" content="The shop."></head><body data-app="shop-customer"></body></html>';
/** The shop build's skin contract: kit 1.1, pages at `/p/`. */
const CONTRACT = {
  app: 'shop',
  contract: '1.1',
  kit: '1.1',
  container: 'shop',
  reservedFaces: ['Manrope'],
  routes: ['home', 'shop'],
  hosts: { basket: {} },
  slots: { header: { props: { brand: { kind: 'text' } }, hosts: ['basket'] } },
  screens: { rules: [], bare: [] },
  rulesSlots: ['header'],
  pages: { prefix: '/p/' },
};
const TITLE = 'Tom & Jerry\'s "story"';
const CANONICAL = `https://${SHOP}/x/pages/our-story`;

function doc(title: string, description = `${title}: come and see.`): Doc {
  return { v: 1, title, description, blocks: [{ id: 'h', kind: 'heading', text: title }] };
}

async function customerKey(meta: MetaDb, connectionId: string): Promise<void> {
  const crypto = dsnCryptoFromSecret(TEST_SECRET);
  const scope = await publicScopesRepo(meta).create({ connectionId, side: 'customer', name: `portal-${connectionId.slice(-4)}`, timezone: 'Europe/London', document: JSON.stringify({ version: 1 }) });
  const generated = generatePublishableKey();
  await publicKeysRepo(meta).create({ name: 'key', prefix: generated.prefix, tokenHash: generated.tokenHash, tokenEncrypted: sealPublishableKey(crypto, generated.token), scopeId: scope.id, side: 'customer', appKey: 'shop' });
}

describe.each(LEGS)('a shop\'s pages behind a gate, and an in-site page\'s head — %s', (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  let root: string;
  let customerRoot: string;
  let seq = 0;
  const SURFACES = [
    { id: 'members', name: 'Members', audience: 'signed-in' },
    { id: 'trade', name: 'Trade', audience: 'group' },
    { id: 'shut', name: 'Shut', off: true },
  ];

  const get = (url: string, host = 'localhost') => {
    seq += 1;
    return composed.app.inject({ method: 'GET', url, remoteAddress: `198.51.100.${String(seq % 250)}`, headers: { host, 'user-agent': CHROME, accept: 'text/html' } });
  };
  /** The page as the build has it: the site's title, its own description, no canonical. */
  const expectPlain = async (url: string, host = 'localhost') => {
    const res = await get(url, host);
    expect(res.statusCode, `${host}${url}: ${res.body}`).toBe(200);
    expect(res.body, `${host}${url}`).toBe(BUILD_HEAD);
  };
  const expectMissing = async (url: string, host = 'localhost') => {
    const res = await get(url, host);
    expect(res.statusCode, `${host}${url}: ${res.body}`).toBe(404);
    expect((res.json() as Doc).error.code, url).toBe('NOT_FOUND');
  };
  const setApps = (apps: Doc) => settingsRepo(h.meta).set('surfaces.apps', apps as never, { updatedBy: null });

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(landingAddOn(), { bundled: true });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'landing-pages', version: '1.0.0', attachTo: ['dashboard'] } });
    expect(added.statusCode, added.body).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'landing-pages', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('landing-pages', '1.0.0')).integrity });
    let table = '';
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) if (record.appKey === 'landing-pages' && record.ref === 'pages') table = record.tableName;
    const pagesInstall = (await h.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'landing-pages').executeTakeFirstOrThrow()).id;

    const repo = manifestsRepo(h.meta, IDENTITY);
    const shopInstall = (await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: h.connectionId, scopeKey: h.connectionId, document: APP_DOCUMENT })).row.id;
    const kilnDb = await connectionsRepo(h.meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Kiln', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/kiln', dataDsn: 'postgres://rw:s@db/kiln' });
    const kilnInstall = (await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: kilnDb.id, scopeKey: kilnDb.id, instanceSlug: 'kiln', document: APP_DOCUMENT })).row.id;
    await customerKey(h.meta, h.connectionId);
    await customerKey(h.meta, kilnDb.id);
    await repo.attach(pagesInstall, { key: 'shop', hostInstall: shopInstall });
    await repo.attach(pagesInstall, { key: 'shop', hostInstall: kilnInstall });

    const settings = settingsRepo(h.meta);
    await settings.set('system.publicOrigin', `https://${SHOP}`, { updatedBy: null });
    await settings.set('privacy.businessName', 'Birch Row Studio', { updatedBy: null });
    await settings.set('privacy.noticeUrl', 'https://birchrow.example/privacy', { updatedBy: null });
    await setApps({ shop: { customerSurfaces: SURFACES } });
    await settings.set(
      'surfaces.domains',
      {
        [SHOP]: { appKey: 'shop', side: 'customer' },
        [MEMBERS]: { appKey: 'shop', side: 'customer', surface: 'members' },
        [TRADE]: { appKey: 'shop', side: 'customer', surface: 'trade' },
        [SHUT]: { appKey: 'shop', side: 'customer', surface: 'shut' },
      },
      { updatedBy: null },
    );

    root = await mkdtemp(join(tmpdir(), 'shop-pages-gated-'));
    await mkdir(join(root, 'dist'), { recursive: true });
    await writeFile(join(root, 'dist', 'index.html'), '<!doctype html><html><body data-app="dashboard"></body></html>');
    await mkdir(join(root, 'surfaces', 'shop', 'staff'), { recursive: true });
    await writeFile(join(root, 'surfaces', 'shop', 'staff', 'index.html'), '<body data-app="shop-staff"></body>');
    customerRoot = join(root, 'surfaces', 'shop', 'customer');
    await mkdir(customerRoot, { recursive: true });
    await writeFile(join(customerRoot, 'index.html'), BUILD_HEAD);
    await writeFile(join(customerRoot, 'skin-contract.json'), JSON.stringify(CONTRACT));
    forgetSkinVerdicts();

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

    const { db } = await h.manager.data(h.connectionId);
    const row = (id: number, slug: string, state: string, published: Doc | null) =>
      db
        .insertInto(table)
        .values({ id, name: slug, slug, state, language: 'en-GB', draft: JSON.stringify(published ?? doc(slug)), published: published === null ? null : JSON.stringify(published), published_at: published === null ? null : '2026-11-20 09:00:00', updated_at: '2026-11-20 09:00:00' } as never)
        .execute();
    await row(1, 'our-story', 'live', doc(TITLE, '<b>Come</b> & see.'));
    await row(2, 'spring', 'draft', null);
    await row(3, 'visiting', 'live', doc('Visiting'));
    composed.app.landingDoor.onRecordEvent({ connectionId: h.connectionId, table: { id: 'any' } } as never);
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
    await rm(root, { recursive: true, force: true });
    forgetSkinVerdicts();
  });

  it.skipIf(!available)('EV15: names the pages in an open surface\'s config only, never in a members-only, invited or switched-off one', async () => {
    for (const [url, host] of [[`${MOUNT}surface-config.json`, 'localhost'], ['/surface-config.json', SHOP]] as const) {
      const open = await get(url, host);
      expect(open.statusCode, open.body).toBe(200);
      expect((open.json() as Doc).pages, host).toBeDefined();
    }
    // A switched-off surface's whole address answers "not available", its config too.
    for (const url of ['/surface-config.json', `${MOUNT}surface-config.json`]) expect((await get(url, SHUT)).statusCode).toBe(503);
    for (const host of [MEMBERS, TRADE]) {
      for (const url of ['/surface-config.json', `${MOUNT}surface-config.json`]) {
        const gated = await get(url, host);
        expect(gated.statusCode, `${host}${url}: ${gated.body}`).toBe(200);
        const body = gated.json() as Doc;
        expect(body.surface?.id, `${host}${url}`).toBe(host.split('.')[0]);
        expect(body, `${host}${url}`).not.toHaveProperty('pages');
      }
    }
  });

  it.skipIf(!available)('EV15: answers a gated surface\'s `_pages/` folder with the one same 404, and an open one\'s as before', async () => {
    const list = await get('/_pages/index.json', SHOP);
    expect(list.statusCode, list.body).toBe(200);
    expect((list.json() as Doc).pages.map((p: Doc) => p.address)).toEqual(['our-story', 'visiting']);
    expect((await get(`${MOUNT}_pages/our-story`)).statusCode).toBe(200);
    for (const host of [MEMBERS, TRADE]) {
      await expectMissing('/_pages/index.json', host);
      await expectMissing('/_pages/our-story', host);
      await expectMissing(`${MOUNT}_pages/index.json`, host);
      await expectMissing(`${MOUNT}_pages/our-story`, host);
    }
    for (const url of ['/_pages/index.json', `${MOUNT}_pages/our-story`]) expect((await get(url, SHUT)).statusCode).not.toBe(200);
  });

  it.skipIf(!available)('EV12: sends a live in-site page with its own title, description and canonical address, on the mount and on the shop\'s domain', async () => {
    for (const [url, host] of [[`${MOUNT}p/our-story`, 'localhost'], ['/p/our-story', SHOP]] as const) {
      const res = await get(url, host);
      expect(res.statusCode, `${host}${url}: ${res.body}`).toBe(200);
      expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toBe(
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tom &amp; Jerry&#39;s &quot;story&quot; — Birch &amp; Row</title>' +
          '<meta name="description" content="&lt;b&gt;Come&lt;/b&gt; &amp; see.">' +
          '<meta property="og:title" content="Tom &amp; Jerry&#39;s &quot;story&quot;">' +
          '<meta property="og:description" content="&lt;b&gt;Come&lt;/b&gt; &amp; see.">' +
          `<link rel="canonical" href="${CANONICAL}"><meta property="og:url" content="${CANONICAL}">` +
          '</head><body data-app="shop-customer"></body></html>',
      );
    }
    const visiting = await get(`${MOUNT}p/visiting`);
    expect(visiting.body).toContain('<title>Visiting — Birch &amp; Row</title><meta name="description" content="Visiting: come and see.">');
    expect(visiting.body).not.toContain('The shop.');
    expect(visiting.body).toContain(`<link rel="canonical" href="https://${SHOP}/x/pages/visiting">`);
    // A HEAD answers the same headers and no body.
    const head = await composed.app.inject({ method: 'HEAD', url: `${MOUNT}p/our-story`, headers: { host: 'localhost', 'user-agent': CHROME } });
    expect(head.statusCode).toBe(200);
    expect(head.headers['cache-control']).toBe('no-store');
    expect(head.body).toBe('');
  });

  it.skipIf(!available)('EV12: names the operator\'s name for the app as the site', async () => {
    await setApps({ shop: { name: 'Birch Row Shop', customerSurfaces: SURFACES } });
    composed.app.surfaceSettings?.invalidate();
    try {
      expect((await get(`${MOUNT}p/our-story`)).body).toContain('<title>Tom &amp; Jerry&#39;s &quot;story&quot; — Birch Row Shop</title>');
    } finally {
      await setApps({ shop: { customerSurfaces: SURFACES } });
      composed.app.surfaceSettings?.invalidate();
    }
  });

  it.skipIf(!available)('EV12: sends the file as it is for a draft, an unknown page, another database\'s install, a gated surface and the app\'s other paths', async () => {
    for (const url of [`${MOUNT}p/spring`, `${MOUNT}p/nobody`, `${MOUNT}p/Our-Story`, `${MOUNT}p/our-story/more`, `${MOUNT}pages/our-story`, `${MOUNT}orders`, '/apps/shop/kiln/customer/p/our-story']) await expectPlain(url);
    await expectPlain('/p/spring', SHOP);
    for (const host of [MEMBERS, TRADE]) {
      await expectPlain('/p/our-story', host);
      await expectPlain(`${MOUNT}p/our-story`, host);
    }
  });

  it.skipIf(!available)('EV12: changes nothing for a build whose contract names no `pages.prefix`', async () => {
    const { pages: _pages, ...without } = CONTRACT;
    await writeFile(join(customerRoot, 'skin-contract.json'), JSON.stringify({ ...without, contract: '1.0', kit: '1.0' }));
    forgetSkinVerdicts();
    try {
      await expectPlain(`${MOUNT}p/our-story`);
      await expectPlain('/p/our-story', SHOP);
    } finally {
      await writeFile(join(customerRoot, 'skin-contract.json'), JSON.stringify(CONTRACT));
      forgetSkinVerdicts();
    }
    expect((await get(`${MOUNT}p/our-story`)).body).toContain(`<link rel="canonical" href="${CANONICAL}">`);
  });
});
