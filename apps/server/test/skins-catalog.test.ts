// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The skins catalog on this server: the site's `adminium-skins/1` list read
 * item by item (a skin this server can't read is skipped and counted; a field
 * it doesn't know is no reason to refuse), kept beside the add-on catalogue,
 * fetched only behind the catalogue's two switches, and the one place a skin
 * key's download integrity comes from: never the add-on catalogue, and no
 * other key from it. A withdrawn skin is refused with its reason.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, settingsRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { AddOnCatalogError, CATALOG_ENABLED_SETTING, createCatalogClient } from '../src/add-ons/catalog.js';
import { createAddOnStore } from '../src/add-ons/store.js';
import { downloadableFromCache } from '../src/jobs/add-on-acquire.js';
import { isSkinKey, parseSkinsDocument, readSkinsCache, skinsUrl, writeSkinsCache } from '../src/skins/catalog.js';

const INTEGRITY = `sha512-${'A'.repeat(86)}==`;
const skin = (key: string, over: Record<string, unknown> = {}) => ({
  key, status: 'published', name: { en: 'Glaze' }, tagline: { en: 'Soft and bright' }, overview: {},
  app: { key: 'maker', contract: '1.1', range: '>=0.2.14' }, appearance: 'light',
  author: { name: 'Adminium', page: 'https://adminium.dev/authors/adminium/' }, publisher: 'adminium', license: 'MIT',
  fonts: [{ family: 'Fraunces', license: 'OFL-1.1' }], languages: ['en', 'de'],
  art: { shots: [{ src: 'https://adminium.dev/s/a.png', thumb: 'https://adminium.dev/s/a-t.png', label: { en: 'Home' } }] },
  links: { page: 'https://adminium.dev/marketplace/skin-maker-glaze/' }, version: '1.0.0', firstReleasedAt: null, lastUpdatedAt: '2026-12-06T00:00:00Z',
  release: { version: '1.0.0', integrity: INTEGRITY, minAdminiumVersion: '0.3.93', categories: ['skin'], capabilities: [], connect: { kind: 'none' }, provides: [], attaches: [{ app: 'maker' }], network: { allow: [] }, publisher: 'adminium' },
  file: { url: 'https://downloads.adminium.dev/add-ons/skin-maker-glaze/skin-maker-glaze-1.0.0.tgz', size: 120_000, publishedAt: null },
  somethingNew: { the: 'site may add fields' },
  ...over,
});
const DOC = {
  format: 'adminium-skins/1',
  generatedAt: '2026-12-06T00:00:00Z',
  skins: [skin('skin-maker-glaze'), skin('skin-maker-bad', { publisher: 'someone-else' }), skin('skin-maker-soon', { release: null }), { key: 42 }],
  withdrawn: [{ key: 'skin-maker-old', app: 'maker', at: '2026-12-01T00:00:00Z', reason: 'It copied a real shop' }],
};

let dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
  dirs = [];
});

describe('the skins list', () => {
  it('reads each skin on its own, keeping what this server knows', () => {
    const parsed = parseSkinsDocument(DOC, 1000)!;
    expect(parsed.skins.map((s) => s.key)).toEqual(['skin-maker-glaze']);
    expect(parsed.skins[0]).toMatchObject({ version: '1.0.0', integrity: INTEGRITY, minAdminiumVersion: '0.3.93', languages: ['en', 'de'], app: { key: 'maker', contract: '1.1' }, size: 120_000 });
    expect(parsed.skins[0]).not.toHaveProperty('somethingNew');
    expect(parsed.skipped.map((s) => s.key)).toEqual(['skin-maker-bad', null]);
    expect(parsed.withdrawn).toEqual([DOC.withdrawn[0]]);
    expect(parseSkinsDocument({ ...DOC, format: 'adminium-marketplace/1' }, 1)).toBeNull();
    expect(parseSkinsDocument({ ...DOC, skins: [skin('glaze')] }, 1)?.skins).toEqual([]);
  });

  it('asks for the apps and this server\'s version', () => {
    expect(skinsUrl(['maker', 'ecommerce-shop', 'maker'], '0.3.93')).toBe('https://adminium.dev/api/v1/marketplace/skins?app=ecommerce-shop%2Cmaker&adminium=0.3.93');
    expect(isSkinKey('skin-maker-glaze')).toBe(true);
    expect(isSkinKey('invoices')).toBe(false);
  });

  it('is the one place a skin key\'s release comes from, and refuses a withdrawn one', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'skins-cache-'));
    dirs.push(dataDir);
    const store = createAddOnStore({ dataDir });
    const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await expect(downloadableFromCache({ meta, store }, 'skin-maker-glaze', '1.0.0')).rejects.toThrow('no skins list has been fetched yet');
    await writeSkinsCache(store, parseSkinsDocument(DOC, 1000)!);
    expect((await readSkinsCache(store))?.fetchedAt).toBe(1000);
    expect(await downloadableFromCache({ meta, store }, 'skin-maker-glaze', '1.0.0')).toMatchObject({ integrity: INTEGRITY });
    await expect(downloadableFromCache({ meta, store }, 'skin-maker-glaze', '9.9.9')).rejects.toThrow('does not offer');
    await expect(downloadableFromCache({ meta, store }, 'skin-maker-old', '1.0.0')).rejects.toThrow('withdrawn from the catalog: It copied a real shop');
    // Any other key goes to the add-on catalogue, which knows nothing here: never to the skins list.
    await expect(downloadableFromCache({ meta, store }, 'glaze', '1.0.0')).rejects.toBeInstanceOf(AddOnCatalogError);
  });

  it('is fetched only behind both switches, from the skins address alone', async () => {
    const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    const asked: string[] = [];
    const fetchImpl = (async (url: string) => {
      asked.push(String(url));
      return new Response(JSON.stringify(DOC), { headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const off = createCatalogClient({ meta, networkFeatures: false, fetchImpl });
    await expect(off.fetchSkins!(['maker'])).rejects.toMatchObject({ reason: 'NETWORK_FEATURES_OFF' });
    await settingsRepo(meta).set(CATALOG_ENABLED_SETTING, false, { updatedBy: null, at: Date.now() });
    const on = createCatalogClient({ meta, networkFeatures: true, fetchImpl });
    await expect(on.fetchSkins!(['maker'])).rejects.toMatchObject({ reason: 'CATALOG_DISABLED' });
    expect(asked).toEqual([]);
    await settingsRepo(meta).set(CATALOG_ENABLED_SETTING, true, { updatedBy: null, at: Date.now() });
    const got = await on.fetchSkins!(['maker']);
    expect(got.skins.map((s) => s.key)).toEqual(['skin-maker-glaze']);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^https:\/\/adminium\.dev\/api\/v1\/marketplace\/skins\?app=maker&adminium=/);
  });
});
