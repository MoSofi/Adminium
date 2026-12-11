// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SHOP'S OWN SKIN PACKAGE: an add-on with a `skin` block,
 * attached to ONE install of an app, served to that install's shoppers only.
 *
 *  - The manifest rules: a skin attaches to the one app it skins, names no
 *    range, connects to nothing, runs nothing, keeps no tables.
 *  - The partner proof: one app on two databases, two different
 *    `local-…-skin` packages, each install's config hands out its own skin,
 *    each file route serves only its own files at its own pin, on the
 *    instance path and on a domain mapped to the instance.
 *  - The server leaves `skin` out, and the files 404, when the package is
 *    switched off, its contract doesn't fit the served build, or its data
 *    fails the kit's checks; Studio's state says why.
 *  - Files are typed by extension, never sniffed, immutable under the pin.
 *  - Attach refuses a second skin on one install, and a skin for a build that
 *    speaks no fitting contract.
 *
 * On every meta dialect the run has (the attachments are joined there).
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

import { connectionsRepo, localesRepo, manifestsRepo, publicKeysRepo, publicScopesRepo, settingsRepo, translationsRepo, type MetaDb } from '@adminium/meta';
import { validateManifest } from '@adminium/manifest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createAddOnStore, sha512Integrity } from '../src/add-ons/store.js';
import { buildServer } from '../src/app.js';
import { discoverSurfaces, type HostedSurface } from '../src/cli/surfaces-root.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { generatePublishableKey, sealPublishableKey } from '../src/public-api/keys.js';
import { wearFolderForThisRun, wearLookForThisRun } from '../src/skins/dev-folder.js';
import { forgetSkinVerdicts } from '../src/skins/state.js';
import { forgetEditedSkins } from '../src/skins/words.js';
import { packageTarball } from './app-bundle-helpers.js';
import { makeEnv } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const IDENTITY = { encrypt: (v: string) => v, decrypt: (v: string) => v };

/** The contract the shop's served build speaks: small, but every kind of check. */
const CONTRACT = {
  app: 'shop',
  contract: '1.0',
  kit: '1.0',
  container: 'shop',
  reservedFaces: ['Manrope', 'JetBrains Mono'],
  routes: ['home', 'shop', 'basket'],
  hosts: { basket: {}, search: {} },
  slots: {
    header: { props: { brand: { kind: 'object', props: { name: { kind: 'text' } } } }, hosts: ['basket', 'search'], requiredHosts: [['basket']] },
    announcement: { props: { text: { kind: 'text' } } },
  },
  screens: { rules: ['basket'], bare: ['checkout'] },
  rulesSlots: ['header', 'announcement'],
};

const COLORS = (fg: string) => ({
  '--bg': '#ffffff', '--surface': '#ffffff', '--surface-2': '#fafafa', '--surface-3': '#f4f4f4',
  '--border': '#dddddd', '--border-strong': '#bbbbbb', '--border-control': '#767676',
  '--fg': fg, '--fg-muted': '#444444', '--fg-subtle': '#555555',
  '--accent': '#1f4b36', '--accent-fg': '#ffffff', '--accent-2': '#d8c299', '--accent-2-fg': '#1a2a20',
  '--pos': '#1c6a43', '--warn': '#7a4a00', '--danger': '#b0281e', '--info': '#235a8c',
  '--shadow-color': 'rgba(0, 0, 0, .2)',
});

/** A skin package's files for `name`: data, one CSS file, one picture. */
function skinFiles(name: string, fg = '#111111', extra: Record<string, unknown> = {}): Record<string, string> {
  const skin = {
    ...extra,
    kit: '1.0',
    of: { app: 'shop', contract: '1.0' },
    name,
    tokens: { light: COLORS(fg), dark: COLORS(fg) },
    slots: {
      header: { t: 'stack', tag: 'header', cls: 'wrap', c: [{ t: 'text', text: '{brand.name}' }, { t: 'host', name: 'basket' }] },
      announcement: { t: 'row', c: [{ t: 'text', inline: true, text: `${name}: {text}` }] },
    },
    styles: { header: 'css/header.css' },
  };
  return {
    'skin.json': JSON.stringify(skin),
    'css/header.css': `.wrap{background-color:var(--bg);color:var(--fg)}`,
    'img/hero.webp': 'RIFF0000WEBPVP8 fake',
  };
}

function skinManifest(key: string, over: Record<string, unknown> = {}) {
  return {
    kind: 'add-on',
    manifestVersion: 1,
    key,
    name: key,
    version: '1.0.0',
    publisher: { id: 'local', name: 'A studio' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A shop’s own look.' },
    categories: ['skin'],
    compatibility: { minAdminiumVersion: '0.3.0' },
    addOn: {
      attaches: [{ app: 'shop' }],
      connect: { kind: 'none' },
      skin: { of: { app: 'shop', contract: '1.0' }, data: 'skin.json', assets: ['css/header.css', 'img/hero.webp'] },
    },
    ...over,
  };
}

describe('the skin block of an add-on manifest', () => {
  it('takes a skin package made here', () => {
    const r = validateManifest(skinManifest('local-fern-skin'));
    expect(r.ok, JSON.stringify(r)).toBe(true);
  });
  it('refuses a skin that attaches elsewhere, names a range, connects, runs or keeps tables', () => {
    const cases: Record<string, unknown>[] = [
      { addOn: { ...skinManifest('local-x').addOn, attaches: [{ app: 'maker' }] } },
      { addOn: { ...skinManifest('local-x').addOn, attaches: [{ app: 'shop', range: '>=0.2.0' }] } },
      { addOn: { ...skinManifest('local-x').addOn, connect: { kind: 'api-key' } } },
      { addOn: { ...skinManifest('local-x').addOn, slots: [{ slot: 'shell.overlay', client: 'dist/client.js' }] } },
      { addOn: { ...skinManifest('local-x').addOn, skin: { of: { app: 'shop', contract: '1.0' }, data: 'skin.json', assets: ['js/skin.js'] } } },
      { addOn: { ...skinManifest('local-x').addOn, skin: { of: { app: 'shop', contract: '1.0' }, data: 'skin.json', assets: ['img/logo.svg'] } } },
      { requiredSchema: { tables: [] } },
    ];
    for (const over of cases) expect(validateManifest(skinManifest('local-x', over)).ok, JSON.stringify(over)).toBe(false);
  });
  it('lets only a customer side speak a skin contract', () => {
    const app = (side: string) => ({
      kind: 'app', manifestVersion: 1, key: 'shop', name: 'Shop', version: '1.0.0', publisher: { id: 'adminium', name: 'Adminium' }, license: 'AGPL-3.0-only',
      description: { key: 'd', fallback: 'A shop.' }, categories: ['operations'], compatibility: { minAdminiumVersion: '0.3.49' },
      requiredSchema: { prefixed: true, tables: [{ ref: 'vans', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'plate', type: 'text', maxLength: 20 }] }] },
      pages: [{ ref: 'shop-vans', template: 'page-crud', title: { key: 'v', fallback: 'Vans' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'vans' } }],
      frontends: [{ side: side === 'customer' ? 'staff' : 'customer', kind: 'spa' }, { side, kind: 'spa', skin: { contract: '1.0' } }],
    });
    const ok = validateManifest(app('customer'));
    expect(ok.ok, JSON.stringify(ok)).toBe(true);
    expect(validateManifest(app('staff')).ok).toBe(false);
  });
});

let dist: string;
let surfacesDir: string;
let surfaces: HostedSurface[];

beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), 'adminium-dash-'));
  await writeFile(join(dist, 'index.html'), '<!doctype html><body data-app="dashboard"></body>', 'utf8');
  surfacesDir = await mkdtemp(join(tmpdir(), 'adminium-surfaces-'));
  for (const side of ['staff', 'customer']) {
    await mkdir(join(surfacesDir, 'shop', side), { recursive: true });
    await writeFile(join(surfacesDir, 'shop', side, 'index.html'), `<body data-app="shop-${side}"></body>`, 'utf8');
  }
  await writeFile(join(surfacesDir, 'shop', 'customer', 'skin-contract.json'), JSON.stringify(CONTRACT), 'utf8');
  surfaces = discoverSurfaces(surfacesDir);
});

afterAll(async () => {
  await rm(dist, { recursive: true, force: true });
  await rm(surfacesDir, { recursive: true, force: true });
});

const APP_DOCUMENT = { name: 'Shop', frontends: [{ side: 'staff', kind: 'spa', instances: true }, { side: 'customer', kind: 'spa', instances: true, skin: { contract: '1.0' } }] };

/** A live customer key for one database. */
async function customerKey(meta: MetaDb, connectionId: string): Promise<void> {
  const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
  const scope = await publicScopesRepo(meta).create({ connectionId, side: 'customer', name: `portal-${connectionId.slice(-4)}`, timezone: 'Europe/Berlin', document: JSON.stringify({ version: 1 }) });
  const generated = generatePublishableKey();
  await publicKeysRepo(meta).create({ name: 'key', prefix: generated.prefix, tokenHash: generated.tokenHash, tokenEncrypted: sealPublishableKey(crypto, generated.token), scopeId: scope.id, side: 'customer', appKey: 'shop' });
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a shop's own skin, per install [${engine.name}]`, () => {
    let handle: MetaHandle | null = null;
    let dataDir: string;
    let server: Awaited<ReturnType<typeof buildServer>> | null = null;
    afterEach(async () => {
      await server?.close();
      server = null;
      await handle?.destroy();
      handle = null;
      await rm(dataDir, { recursive: true, force: true });
      forgetSkinVerdicts();
      forgetEditedSkins();
    });

    /** The shop on two databases, Fernhill (bare) and Kiln (slug `kiln`), each with its own skin package. */
    async function twoShops(opts: { kilnFg?: string; mapKiln?: boolean; fernWords?: boolean } = {}) {
      handle = await engine.make();
      const meta = handle.meta;
      dataDir = await mkdtemp(join(tmpdir(), 'adminium-skin-data-'));
      const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
      const fern = await connectionsRepo(meta, crypto).create({ name: 'Fernhill', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/fern', dataDsn: 'postgres://rw:s@db/fern' });
      const kiln = await connectionsRepo(meta, crypto).create({ name: 'Kiln', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/kiln', dataDsn: 'postgres://rw:s@db/kiln' });
      const repo = manifestsRepo(meta, IDENTITY);
      const fernApp = await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: fern.id, scopeKey: fern.id, document: APP_DOCUMENT });
      const kilnApp = await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: kiln.id, scopeKey: kiln.id, instanceSlug: 'kiln', document: APP_DOCUMENT });
      await customerKey(meta, fern.id);
      await customerKey(meta, kiln.id);
      const store = createAddOnStore({ dataDir });
      const fernExtra = opts.fernWords === true ? { defaultLanguage: 'en', words: { en: { hello: 'Welcome', bye: 'Goodbye' }, de: { hello: 'Willkommen', bye: 'Tschüss' } } } : {};
      for (const [key, files] of [['local-fern-skin', skinFiles('Fern', undefined, fernExtra)], ['local-kiln-skin', skinFiles('Kiln', opts.kilnFg)]] as const) {
        const tarball = packageTarball({ 'manifest.json': JSON.stringify(skinManifest(key)), ...files });
        await store.stage({ key, version: '1.0.0', tarball, expectedIntegrity: sha512Integrity(tarball) });
      }
      const fernSkin = await repo.install({ manifestKey: 'local-fern-skin', version: '1.0.0', kind: 'add-on', source: 'upload', scopeKey: fern.id, connectionId: fern.id, document: skinManifest('local-fern-skin'), attachTo: [{ key: 'shop', hostInstall: fernApp.row.id }] });
      const kilnSkin = await repo.install({ manifestKey: 'local-kiln-skin', version: '1.0.0', kind: 'add-on', source: 'upload', scopeKey: kiln.id, connectionId: kiln.id, document: skinManifest('local-kiln-skin'), attachTo: [{ key: 'shop', hostInstall: kilnApp.row.id }] });
      if (opts.mapKiln === true) await settingsRepo(meta).set('surfaces.domains', { 'kiln.example.com': { appKey: 'shop', side: 'customer', instance: 'kiln' } });
      server = await buildServer({ env: makeEnv({ ADMINIUM_DATA_DIR: dataDir }), logger: false, metaDb: meta, staticRoot: dist, surfaces });
      server.surfaceSettings?.invalidate();
      return { meta, repo, fernApp, kilnApp, fernSkin, kilnSkin };
    }

    const config = async (url: string, host?: string) => {
      const res = await server!.inject({ method: 'GET', url, ...(host === undefined ? {} : { headers: { host } }) });
      expect(res.statusCode, res.body).toBe(200);
      return res.json() as { look?: string; skin?: { key: string; base: string; data: { path: string; integrity: string }; files: Record<string, string> } };
    };

    it('hands each install its own skin, and serves each only its own files', async () => {
      await twoShops();
      const fern = (await config('/apps/shop/customer/surface-config.json')).skin;
      const kiln = (await config('/apps/shop/kiln/customer/surface-config.json')).skin;
      expect(fern?.key).toBe('local-fern-skin');
      expect(kiln?.key).toBe('local-kiln-skin');
      // The skin's own name rides along, so an app's Skin pane needn't fetch skin.json for it.
      expect((fern as { name?: string } | undefined)?.name).toBe('Fern');
      expect((kiln as { name?: string } | undefined)?.name).toBe('Kiln');
      expect(fern?.base).toMatch(/^\/apps\/shop\/customer\/_skin\/1\.0\.0-[0-9a-f]{12}\/$/);
      expect(kiln?.base).toMatch(/^\/apps\/shop\/kiln\/customer\/_skin\/1\.0\.0-[0-9a-f]{12}\/$/);
      expect(fern?.files['css/header.css']).toMatch(/^sha256-/);
      expect(Object.keys(fern?.files ?? {})).not.toContain('skin.json');

      const fernData = await server!.inject({ method: 'GET', url: `${fern!.base}skin.json` });
      expect(fernData.statusCode).toBe(200);
      expect(fernData.json().name).toBe('Fern');
      // The integrity the config hands out is the bytes' own.
      expect(`sha256-${createHash('sha256').update(fernData.rawPayload).digest('base64')}`).toBe(fern!.data.integrity);
      expect(fernData.headers['content-type']).toBe('application/json; charset=utf-8');
      expect(fernData.headers['x-content-type-options']).toBe('nosniff');
      expect(fernData.headers['cache-control']).toBe('public, max-age=31536000, immutable');
      expect((await server!.inject({ method: 'GET', url: `${kiln!.base}skin.json` })).json().name).toBe('Kiln');
      expect((await server!.inject({ method: 'GET', url: `${fern!.base}css/header.css` })).headers['content-type']).toBe('text/css; charset=utf-8');

      // Another install's pin, another install's path, a file it doesn't declare, the manifest: nothing.
      const kilnPin = kiln!.base.split('/_skin/')[1]!;
      expect((await server!.inject({ method: 'GET', url: `/apps/shop/customer/_skin/${kilnPin}skin.json` })).statusCode).toBe(404);
      expect((await server!.inject({ method: 'GET', url: `${fern!.base}manifest.json` })).statusCode).toBe(404);
      expect((await server!.inject({ method: 'GET', url: `${fern!.base}../manifest.json` })).statusCode).toBe(404);
      expect((await server!.inject({ method: 'GET', url: '/apps/shop/customer/_skin/1.0.0-000000000000/skin.json' })).statusCode).toBe(404);
      expect((await server!.inject({ method: 'GET', url: '/apps/shop/nowhere/customer/_skin/x/skin.json' })).statusCode).toBe(404);
    });

    it("serves a skin with the words people changed for its install, checked, under a name of its own", async () => {
      const { meta } = await twoShops({ fernWords: true });
      expect((await config('/apps/shop/customer/surface-config.json')).skin?.data.path).toBe('skin.json');
      const scope = 'skin:local-fern-skin';
      await translationsRepo(meta).upsertMany([
        { scope, install: 'shop', locale: 'de_DE', namespace: 'customer', key: 'hello', value: 'Hallo!' },
        { scope, locale: 'fr_FR', namespace: 'customer', key: 'hello', value: 'Bienvenue' },
        // Not a word the skin has, too long for one, a draft nobody approved, another install's.
        { scope, locale: 'fr_FR', namespace: 'customer', key: 'nope', value: 'Non' },
        { scope, locale: 'fr_FR', namespace: 'customer', key: 'bye', value: 'x'.repeat(301) },
        { scope, locale: 'es_ES', namespace: 'customer', key: 'hello', value: 'Hola', origin: 'ai' },
        { scope, install: 'shop~kiln', locale: 'de_DE', namespace: 'customer', key: 'bye', value: 'Tschö' },
      ]);
      const fern = (await config('/apps/shop/customer/surface-config.json')).skin!;
      expect(fern.data.path).toMatch(/^skin\.[0-9]+\.json$/);
      const served = await server!.inject({ method: 'GET', url: `${fern.base}${fern.data.path}` });
      expect(served.statusCode).toBe(200);
      expect(`sha256-${createHash('sha256').update(served.rawPayload).digest('base64')}`).toBe(fern.data.integrity);
      expect(served.headers['cache-control']).toBe('public, max-age=31536000, immutable');
      // German goes to the skin's own `de`; French is added; the rest of the skin is as it was.
      const words = (served.json() as { words: Record<string, Record<string, string>> }).words;
      expect(words).toEqual({ en: { hello: 'Welcome', bye: 'Goodbye' }, de: { hello: 'Hallo!', bye: 'Tschüss' }, 'fr-FR': { hello: 'Bienvenue' } });
      expect((served.json() as { name: string }).name).toBe('Fern');
      // The original stays served at its own name; a version the config does not name is nothing.
      expect((await server!.inject({ method: 'GET', url: `${fern.base}skin.json` })).json().words.de.hello).toBe('Willkommen');
      expect((await server!.inject({ method: 'GET', url: `${fern.base}skin.999.json` })).statusCode).toBe(404);
      // Kiln's skin has no words of its own to change: its data file is its own.
      expect((await config('/apps/shop/kiln/customer/surface-config.json')).skin?.data.path).toBe('skin.json');
    });

    it("carries this server's languages: one made here, never one switched off", async () => {
      const { meta } = await twoShops({ fernWords: true });
      const scope = 'skin:local-fern-skin';
      await localesRepo(meta).upsertCustom('sw_KE', { english: 'Swahili', native: 'Kiswahili', dir: 'ltr', fontHint: 'latin', intlTag: 'sw', pluralCategories: ['one', 'other'] });
      await localesRepo(meta).upsertBuiltin('fr_FR', { enabled: false });
      await translationsRepo(meta).upsertMany([
        { scope, locale: 'sw_KE', namespace: 'customer', key: 'hello', value: 'Karibu' },
        { scope, locale: 'fr_FR', namespace: 'customer', key: 'hello', value: 'Bienvenue' },
      ]);
      const fern = (await config('/apps/shop/customer/surface-config.json')).skin!;
      const words = ((await server!.inject({ method: 'GET', url: `${fern.base}${fern.data.path}` })).json() as { words: Record<string, Record<string, string>> }).words;
      expect(Object.keys(words)).toEqual(['en', 'de', 'sw-KE']);
      expect(words['sw-KE']).toEqual({ hello: 'Karibu' });
    });

    it('wears a folder `adminium skin preview` registered, read again on every request, never cached', async () => {
      await twoShops();
      const folder = await mkdtemp(join(tmpdir(), 'adminium-skin-folder-'));
      for (const [path, text] of Object.entries(skinFiles('Folder'))) {
        await mkdir(join(folder, path, '..'), { recursive: true });
        await writeFile(join(folder, path), text);
      }
      await writeFile(join(folder, 'notes.md'), 'not a skin file');
      const unwear = wearFolderForThisRun('shop', folder, 'test');
      try {
        const worn = (await config('/apps/shop/kiln/customer/surface-config.json')).skin;
        expect(worn?.key).toBe('dev-folder-shop');
        expect(Object.keys(worn?.files ?? {}).sort()).toEqual(['css/header.css', 'img/hero.webp']);
        const data = await server!.inject({ method: 'GET', url: `${worn!.base}skin.json` });
        expect(data.json().name).toBe('Folder');
        expect(data.headers['cache-control']).toBe('no-store');
        // A save is a new pin: the old address is gone, the new one serves the new bytes.
        await writeFile(join(folder, 'skin.json'), JSON.stringify({ ...JSON.parse(skinFiles('Folder')['skin.json']!), name: 'Folder two' }));
        const after = (await config('/apps/shop/kiln/customer/surface-config.json')).skin;
        expect(after?.base).not.toBe(worn?.base);
        expect((await server!.inject({ method: 'GET', url: `${after!.base}skin.json` })).json().name).toBe('Folder two');
        expect((await server!.inject({ method: 'GET', url: `${worn!.base}skin.json` })).statusCode).toBe(404);
      } finally {
        unwear();
        await rm(folder, { recursive: true, force: true });
      }
      // Unworn, each install wears its own package again.
      expect((await config('/apps/shop/kiln/customer/surface-config.json')).skin?.key).toBe('local-kiln-skin');
      expect(() => wearFolderForThisRun('shop', '/x', 'production')).toThrow('never with NODE_ENV=production');
    });

    it('wears a built-in look `adminium skin new --from <look>` registered: `look` in the config, no skin, no skin files', async () => {
      await twoShops();
      const before = await config('/apps/shop/kiln/customer/surface-config.json');
      expect(before.look).toBeUndefined();
      const kilnBase = before.skin!.base;
      const unwear = wearLookForThisRun('shop', 'editorial', 'test');
      try {
        for (const url of ['/apps/shop/customer/surface-config.json', '/apps/shop/kiln/customer/surface-config.json']) {
          const worn = await config(url);
          expect(worn.look).toBe('editorial');
          expect(worn.skin).toBeUndefined();
        }
        // The attached package's files are no files while the look is worn.
        expect((await server!.inject({ method: 'GET', url: `${kilnBase}skin.json` })).statusCode).toBe(404);
      } finally {
        unwear();
      }
      const after = await config('/apps/shop/kiln/customer/surface-config.json');
      expect(after.look).toBeUndefined();
      expect(after.skin?.key).toBe('local-kiln-skin');
      expect(() => wearLookForThisRun('shop', 'editorial', 'production')).toThrow('never with NODE_ENV=production');
      expect(() => wearLookForThisRun('shop', 'editorial', ' Production ')).toThrow('A built-in look is worn on a preview server only');
    });

    it('serves a skin on a domain mapped to the instance, at the root', async () => {
      await twoShops({ mapKiln: true });
      const kiln = (await config('/surface-config.json', 'kiln.example.com')).skin;
      expect(kiln?.key).toBe('local-kiln-skin');
      expect(kiln?.base).toMatch(/^\/_skin\/1\.0\.0-[0-9a-f]{12}\/$/);
      const data = await server!.inject({ method: 'GET', url: `${kiln!.base}skin.json`, headers: { host: 'kiln.example.com' } });
      expect(data.statusCode).toBe(200);
      expect(data.json().name).toBe('Kiln');
      // The root path is the mapped shop's alone.
      expect((await server!.inject({ method: 'GET', url: `${kiln!.base}skin.json` })).statusCode).toBe(404);
    });

    it('leaves the skin out when it is switched off, and Studio says so', async () => {
      const { repo, fernSkin, fernApp } = await twoShops();
      await repo.setAttachmentEnabled(fernSkin.row.id, { key: 'shop', hostInstall: fernApp.row.id }, false);
      expect((await config('/apps/shop/customer/surface-config.json')).skin).toBeUndefined();
      expect((await config('/apps/shop/kiln/customer/surface-config.json')).skin?.key).toBe('local-kiln-skin');
    });

    it('wears the every-install switch on surfaces that follow their install, and says the server chose it', async () => {
      const { meta } = await twoShops();
      await settingsRepo(meta).set('skins.everyInstall', { shop: { key: 'local-fern-skin', version: '1.0.0' } });
      const fern = (await config('/apps/shop/customer/surface-config.json')).skin as { key: string; set?: string } | undefined;
      const kiln = (await config('/apps/shop/kiln/customer/surface-config.json')).skin as { key: string; base: string; set?: string } | undefined;
      expect([fern?.key, fern?.set]).toEqual(['local-fern-skin', 'server']);
      expect([kiln?.key, kiln?.set]).toEqual(['local-fern-skin', 'server']);
      // Its files are served on Kiln's own address too.
      expect((await server!.inject({ method: 'GET', url: `${kiln!.base}skin.json` })).json().name).toBe('Fern');
      // A surface with its own pick keeps it: Kiln's main surface picks the shop's own look.
      await settingsRepo(meta).set('surfaces.apps', { 'shop~kiln': { customerSurfaces: [{ id: 'main', skin: null }] } } as never);
      server!.surfaceSettings?.invalidate();
      expect((await config('/apps/shop/kiln/customer/surface-config.json')).skin).toBeUndefined();
      // Off: each install's own choice again; nothing stored per install was changed.
      await settingsRepo(meta).set('surfaces.apps', {} as never);
      await settingsRepo(meta).set('skins.everyInstall', {});
      server!.surfaceSettings?.invalidate();
      expect((await config('/apps/shop/kiln/customer/surface-config.json')).skin?.key).toBe('local-kiln-skin');
      expect((await config('/apps/shop/kiln/customer/surface-config.json')).skin).not.toHaveProperty('set');
    });

    it('leaves a skin out that fails the kit\'s checks, and says where and why', async () => {
      await twoShops({ kilnFg: '#eeeeee' });
      expect((await config('/apps/shop/customer/surface-config.json')).skin?.key).toBe('local-fern-skin');
      expect((await config('/apps/shop/kiln/customer/surface-config.json')).skin).toBeUndefined();
      const state = await server!.skinStateFor('shop', (await manifestsRepo(handle!.meta, IDENTITY).listByKey('shop')).find((one) => one.row.instanceSlug === 'kiln')!.row.id);
      expect(state?.verdict.ok).toBe(false);
      expect(state?.verdict.problems.some((p) => p.path.startsWith('skin.json › tokens') && p.message.includes('--fg on'))).toBe(true);
    });
  });
}

describe('a contract the served build no longer fits', () => {
  it('leaves the skin out the moment the build moves to another major', async () => {
    const meta = (await META_ENGINES[0]!.make()).meta;
    const dataDir = await mkdtemp(join(tmpdir(), 'adminium-skin-data-'));
    const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
    const conn = await connectionsRepo(meta, crypto).create({ name: 'Shop', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/a', dataDsn: 'postgres://rw:s@db/a' });
    const repo = manifestsRepo(meta, IDENTITY);
    const appRow = await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: conn.id, scopeKey: conn.id, document: APP_DOCUMENT });
    await customerKey(meta, conn.id);
    const tarball = packageTarball({ 'manifest.json': JSON.stringify(skinManifest('local-fern-skin')), ...skinFiles('Fern') });
    await createAddOnStore({ dataDir }).stage({ key: 'local-fern-skin', version: '1.0.0', tarball, expectedIntegrity: sha512Integrity(tarball) });
    await repo.install({ manifestKey: 'local-fern-skin', version: '1.0.0', kind: 'add-on', source: 'upload', scopeKey: conn.id, connectionId: conn.id, document: skinManifest('local-fern-skin'), attachTo: [{ key: 'shop', hostInstall: appRow.row.id }] });
    const server = await buildServer({ env: makeEnv({ ADMINIUM_DATA_DIR: dataDir }), logger: false, metaDb: meta, staticRoot: dist, surfaces });
    try {
      const read = async () => (await server.inject({ method: 'GET', url: '/apps/shop/customer/surface-config.json' })).json() as { skin?: unknown };
      expect((await read()).skin).toBeDefined();
      const contractFile = join(surfacesDir, 'shop', 'customer', 'skin-contract.json');
      await writeFile(contractFile, JSON.stringify({ ...CONTRACT, contract: '2.0' }), 'utf8');
      // A new mtime is a new contract: nothing stored decides it.
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect((await read()).skin).toBeUndefined();
      await writeFile(contractFile, JSON.stringify(CONTRACT), 'utf8');
    } finally {
      await server.close();
      await rm(dataDir, { recursive: true, force: true });
      forgetSkinVerdicts();
      forgetEditedSkins();
    }
  });
});

describe('attaching a skin package', () => {
  it('refuses a build that speaks no fitting contract', async () => {
    const { hostProblems } = await import('../src/add-ons/install.js');
    const manifest = validateManifest(skinManifest('local-fern-skin'));
    if (!manifest.ok || manifest.manifest.kind !== 'add-on') throw new Error('fixture');
    const host = (skinContract: string | null) => ({ key: 'shop', version: '1.0.0', tables: [], connectionId: null, skinContract });
    expect(hostProblems(manifest.manifest, [host('1.0')])).toEqual([]);
    expect(hostProblems(manifest.manifest, [host('1.3')])).toEqual([]);
    expect(hostProblems(manifest.manifest, [host('2.0')]).map((p) => p.code)).toEqual(['SKIN_CONTRACT']);
    expect(hostProblems(manifest.manifest, [host(null)])[0]?.message).toBe('shop 1.0.0 takes no skin: update the app first.');
    // The owner reads the app's own name and version, and what to do.
    expect(hostProblems(manifest.manifest, [{ ...host(null), version: '0.2.7', name: 'Event Ticketing' }])[0]?.message).toBe('Event Ticketing 0.2.7 takes no skin: update the app first.');
  });

  it("names an installed app by its manifest's own name, in US English where it is worded per language", async () => {
    const { hostOfApp } = await import('../src/add-ons/install.js');
    const row = (name: unknown) => ({ row: { manifestKey: 'events', version: '0.2.7', connectionId: 'c1' }, document: { name, frontends: [{ side: 'customer' }] } }) as never;
    expect(hostOfApp(row('Event Ticketing')).name).toBe('Event Ticketing');
    expect(hostOfApp(row({ 'de-DE': 'Tickets', 'en-US': 'Event Ticketing' })).name).toBe('Event Ticketing');
    expect(hostOfApp(row({ 'de-DE': 'Tickets' })).name).toBe('Tickets');
    expect([hostOfApp(row('  ')).name, hostOfApp(row({})).name, hostOfApp(row(undefined)).name]).toEqual([null, null, null]);
    expect(hostOfApp(row('Event Ticketing')).skinContract).toBeNull();
  });
});

describe('the skin file rule, written twice', () => {
  it('is the kit\'s own', async () => {
    const { SKIN_FILE_RE } = await import('@adminium/add-on-contracts');
    const { ASSET_PATH_RE } = await import('@adminium/skin-kit');
    expect(SKIN_FILE_RE.source).toBe(ASSET_PATH_RE.source);
  });
});
