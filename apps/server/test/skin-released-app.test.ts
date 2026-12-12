// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The skin commands' released app: the marketplace's version, downloaded from
 * downloads.adminium.dev, kept only when its sha512 is the shelf's, cached;
 * the add-ons it requires fetched the same way.
 */
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { demoAddOns, readPackageFile, releasedApp, requiredAddOns, sha512Of } from '../src/project/skins/released-app.js';

const APP = Buffer.from('the maker package');
const ADDON = Buffer.from('the customiser package');
const base = (key: string) => ({ key, availability: 'installable', name: { en: key }, tagline: { en: key }, author: { name: 'Adminium' }, capabilities: [], art: {}, links: { page: '' }, lastUpdatedAt: '2026-12-06T00:00:00Z' });
const item = (kind: 'app' | 'add-on', key: string, integrity: string, requires: string[] = []) =>
  kind === 'app'
    ? { ...base(key), kind, release: { version: '0.2.14', integrity, categories: [], capabilities: [], publisher: 'adminium', sides: ['customer'], minAdminiumVersion: '0.3.0', addOns: { requires: requires.map((k) => ({ key: k })), suggests: [], features: [] } } }
    : { ...base(key), kind, categoryKey: null, release: { version: '0.2.14', integrity, categories: [], capabilities: [], connect: { kind: 'none' }, provides: [], attaches: [{ app: 'maker' }], network: { allow: [] }, minAdminiumVersion: '0.3.0' } };

let dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
  dirs = [];
});

function fakeFetch(files: Record<string, Buffer | object>): { fetch: typeof fetch; asked: string[] } {
  const asked: string[] = [];
  const fetchFn = (async (url: string) => {
    asked.push(String(url));
    const path = String(url).split('?')[0]!;
    const found = files[path];
    if (found === undefined) return new Response('', { status: 404 });
    return Buffer.isBuffer(found) ? new Response(new Uint8Array(found)) : new Response(JSON.stringify(found), { headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { fetch: fetchFn, asked };
}

describe('a released app for the skin commands', () => {
  it('downloads the offered version, checks it, keeps it, and the add-ons it needs', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'skin-cache-'));
    dirs.push(cacheDir);
    const shelf = { format: 'adminium-marketplace/1', generatedAt: '2026-12-06T00:00:00Z', items: [item('app', 'maker', sha512Of(APP), ['customiser'])] };
    const addOnShelf = { format: 'adminium-marketplace/1', generatedAt: '2026-12-06T00:00:00Z', items: [item('add-on', 'customiser', sha512Of(ADDON))] };
    const { fetch, asked } = fakeFetch({
      'https://adminium.dev/api/v1/marketplace/apps': shelf,
      'https://adminium.dev/api/v1/marketplace/add-ons': addOnShelf,
      'https://downloads.adminium.dev/apps/maker/maker-0.2.14.tgz': APP,
      'https://downloads.adminium.dev/add-ons/customiser/customiser-0.2.14.tgz': ADDON,
    });
    const app = await releasedApp('maker', null, { fetch, cacheDir });
    expect(app).toMatchObject({ key: 'maker', version: '0.2.14', requires: ['customiser'], from: 'https://downloads.adminium.dev/apps/maker/maker-0.2.14.tgz' });
    // From the cache the second time.
    expect((await releasedApp('maker', null, { fetch, cacheDir })).from).toBe(join(cacheDir, 'maker-0.2.14.tgz'));
    expect(asked.filter((u) => u.endsWith('.tgz'))).toHaveLength(1);
    await expect(releasedApp('maker', '0.2.13', { fetch, cacheDir })).rejects.toThrow('offers maker 0.2.14, not 0.2.13');
    await expect(releasedApp('nope', null, { fetch, cacheDir })).rejects.toThrow('No released app "nope"');

    const folder = join(cacheDir, 'need');
    await requiredAddOns(['customiser'], folder, { fetch, cacheDir });
    expect((await readdir(folder)).sort()).toEqual(['customiser-0.2.14.tgz', 'customiser-0.2.14.tgz.integrity']);
    expect((await readFile(join(folder, 'customiser-0.2.14.tgz.integrity'), 'utf8')).trim()).toBe(sha512Of(ADDON));
    await expect(requiredAddOns(['gone'], folder, { fetch, cacheDir })).rejects.toThrow('doesn\'t offer');

    // A demo also takes the add-ons the app suggests, those offered here; one not offered is left out, not refused.
    const demo = await demoAddOns({ ...app, requires: [], suggests: ['customiser', 'gone'] }, join(cacheDir, 'demo'), { fetch, cacheDir });
    expect((await readdir(demo!)).sort()).toEqual(['customiser-0.2.14.tgz', 'customiser-0.2.14.tgz.integrity']);
    expect(await demoAddOns({ ...app, requires: [], suggests: [] }, join(cacheDir, 'none'), { fetch, cacheDir })).toBeUndefined();
  });

  it('keeps nothing whose bytes are not the listed ones', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'skin-cache-'));
    dirs.push(cacheDir);
    const shelf = { format: 'adminium-marketplace/1', generatedAt: '2026-12-06T00:00:00Z', items: [item('app', 'maker', sha512Of(Buffer.from('other')))] };
    const { fetch } = fakeFetch({ 'https://adminium.dev/api/v1/marketplace/apps': shelf, 'https://downloads.adminium.dev/apps/maker/maker-0.2.14.tgz': APP });
    await expect(releasedApp('maker', null, { fetch, cacheDir })).rejects.toThrow('its sha512 differs');
    expect(await readdir(cacheDir)).toEqual([]);
  });

  it('takes a package file by its name', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skin-pkg-'));
    dirs.push(dir);
    await import('node:fs/promises').then((fs) => fs.writeFile(join(dir, 'ecommerce-shop-0.2.33.tgz'), APP));
    expect(readPackageFile(join(dir, 'ecommerce-shop-0.2.33.tgz'))).toMatchObject({ key: 'ecommerce-shop', version: '0.2.33', integrity: sha512Of(APP) });
    expect(() => readPackageFile(join(dir, 'x.tgz'))).toThrow('not named');
  });
});
