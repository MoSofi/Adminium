// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's pictures and faces through its door (SEC-5, SEC-8):
 *
 *  - a picture only when the published copy names its spot, read from the
 *    spot's file inside `assets/pictures/`, cleaned (its text chunk gone),
 *    with the picture's own headers; a spot only the working copy names, an
 *    Unsplash spot, a path, a file outside the folder: one "not available";
 *  - a face only when the published theme lists its family, weight and style,
 *    a woff2 by its bytes; anything else, the same "not available";
 *  - a site's page policy adds the fonts path to `font-src`, and nothing else.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { firstRun, settingsRepo } from '@adminium/meta';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { HostedSurface } from '../src/cli/surfaces-root.js';
import { createWriteService } from '../src/crud/write-service.js';
import { openMetaStore, type MetaStoreHandle } from '../src/meta/store.js';
import { publicSiteOf } from '../src/operator/public-content.js';
import { sitesDoorRoutes } from '../src/routes/sites-door/index.js';
import { xContentPolicy } from '../src/routes/x-door/headers.js';
import { useSites } from '../src/sites/document.js';
import { fontFileOf } from '../src/sites/pictures.js';
import { TEST_SECRET } from './cli-helpers.js';
import { png } from './picture-images.js';

const scratch = mkdtempSync(join(tmpdir(), 'sites-door-media-'));
let handle: MetaStoreHandle;

const THEME = {
  colors: { light: { bg: '#ffffff', surface: '#f7f5f2', 'surface-2': '#efebe6', fg: '#1d1b18', 'fg-muted': '#5c5750', border: '#d9d3cb', accent: '#b3261e', 'accent-fg': '#ffffff', 'accent-2': '#1f4e3d', 'accent-2-fg': '#ffffff' } },
  fonts: { faces: [{ family: 'Playfair Display', weights: [400, 700] }], heading: 'Playfair Display', body: 'system-sans' },
  radius: 'm',
  shadow: 'soft',
  density: 'm',
  scale: 'm',
};

function doc(pictures: string[]): unknown {
  return {
    v: 2,
    rev: 1,
    name: 'n',
    defaultLanguage: 'en',
    languages: ['en'],
    home: 'home',
    pages: [
      {
        id: 'home',
        address: 'home',
        title: 't',
        description: 'd',
        sections: [{ id: 's', kind: 'section', children: pictures.map((src, i) => ({ id: `p${String(i)}`, kind: 'picture', picture: { src, alt: 'a' } })) }],
      },
    ],
    theme: THEME,
    words: { en: { n: 'Name', t: 'Title', d: 'Description', a: 'A loaf' } },
  };
}

const WOFF2 = Buffer.concat([Buffer.from('wOF2', 'latin1'), Buffer.alloc(60, 1)]);
const PICTURE = png({ text: 'secret camera notes' });

let dir: string;
let surface: HostedSurface;

beforeAll(async () => {
  handle = await openMetaStore({ metaUrl: undefined, dataDir: join(scratch, 'data'), secret: TEST_SECRET });
  await firstRun(handle.meta);
  await settingsRepo(handle.meta).set('system.publicOrigin', 'https://bakery.example.com');
  dir = join(scratch, 'bakery');
  mkdirSync(join(dir, 'site', '.published'), { recursive: true });
  mkdirSync(join(dir, 'site', 'fonts'), { recursive: true });
  mkdirSync(join(dir, 'assets', 'pictures'), { recursive: true });
  // The working copy names a spot the published copy does not.
  writeFileSync(join(dir, 'site', 'site.json'), JSON.stringify(doc(['hero', 'draft-only'])));
  writeFileSync(join(dir, 'site', '.published', 'site.json'), JSON.stringify(doc(['hero', 'outside', 'remote', 'linked'])));
  writeFileSync(join(dir, 'assets', 'pictures', 'hero.png'), PICTURE.bytes);
  writeFileSync(join(dir, 'assets', 'pictures', 'draft.png'), PICTURE.bytes);
  writeFileSync(join(scratch, 'elsewhere.png'), PICTURE.bytes);
  symlinkSync(join(scratch, 'elsewhere.png'), join(dir, 'assets', 'pictures', 'linked.png'));
  writeFileSync(
    join(dir, 'assets', 'pictures', 'spots.json'),
    JSON.stringify({
      hero: { label: 'Hero', shape: 'wide', file: 'hero.png', alt: 'A loaf' },
      'draft-only': { label: 'Draft', shape: 'wide', file: 'draft.png' },
      outside: { label: 'Out', shape: 'wide', file: '../elsewhere.png' },
      remote: { label: 'Remote', shape: 'wide', file: 'https://images.unsplash.com/photo-1?w=800' },
      linked: { label: 'Linked', shape: 'wide', file: 'linked.png' },
    }),
  );
  writeFileSync(join(dir, 'site', 'fonts', fontFileOf('Playfair Display', 400, false)), WOFF2);
  writeFileSync(join(dir, 'site', 'fonts', fontFileOf('Playfair Display', 700, false)), Buffer.from('not a font at all'));
  writeFileSync(join(dir, 'site', 'fonts', 'lora-400.woff2'), WOFF2);
  surface = { appKey: 'bakery', side: 'customer', root: join(dir, 'site'), prefix: '/bakery', manifest: null, site: true };
});
afterAll(async () => {
  await handle.close();
  rmSync(scratch, { recursive: true, force: true });
});
afterEach(() => useSites(false));

async function door() {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  for (const name of ['user', 'session', 'apiKey', 'apiKeyPrincipal', 'rbacResolution']) app.decorateRequest(name, null);
  await app.register(
    sitesDoorRoutes({
      meta: handle.meta,
      surfaces: () => [surface],
      open: true,
      networkFeatures: true,
      desktop: false,
      trustProxy: false,
      scopes: { scopeFor: async () => null },
      viewFor: async () => null,
      data: async () => Promise.reject(new Error('no data here')),
      switches: { isOn: async () => true },
      surfaceSettings: async () => ({ apps: {}, domains: {}, statuses: { bakery: 'installed' } }),
      previewHolds: async () => false,
      secret: TEST_SECRET,
      writes: createWriteService(),
    }),
  );
  await app.ready();
  return app;
}

describe('a site\'s pictures and faces', () => {
  it('serves a published spot\'s picture, cleaned, with its own headers; 304 when the browser has it', async () => {
    useSites(true);
    const app = await door();
    const got = await app.inject({ method: 'GET', url: '/x/sites/api/bakery/pictures/hero' });
    expect(got.statusCode, got.body).toBe(200);
    expect(got.headers['content-type']).toBe('image/png');
    expect(got.rawPayload.equals(PICTURE.clean)).toBe(true);
    expect(got.rawPayload.toString('latin1')).not.toContain('secret camera notes');
    // Its own policy and cache time: not the page's.
    expect(got.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
    expect(got.headers['cache-control']).toContain('max-age=300');
    const again = await app.inject({ method: 'GET', url: '/x/sites/api/bakery/pictures/hero', headers: { 'if-none-match': String(got.headers.etag) } });
    expect(again.statusCode).toBe(304);
    await app.close();
  });

  it('answers one "not available" for any picture the published copy does not show from here', async () => {
    useSites(true);
    const app = await door();
    for (const spot of ['draft-only', 'outside', 'remote', 'linked', 'nobody', '..%2Fsite']) {
      const got = await app.inject({ method: 'GET', url: `/x/sites/api/bakery/pictures/${spot}` });
      expect([400, 404], spot).toContain(got.statusCode);
      if (got.statusCode === 404) expect(got.json(), spot).toMatchObject({ state: 'unavailable' });
    }
    useSites(false);
    expect((await app.inject({ method: 'GET', url: '/x/sites/api/bakery/pictures/hero' })).statusCode).toBe(404);
    await app.close();
  });

  it('serves a listed face as woff2, and nothing else', async () => {
    useSites(true);
    const app = await door();
    const got = await app.inject({ method: 'GET', url: `/x/sites/fonts/bakery/${fontFileOf('Playfair Display', 400, false)}` });
    expect(got.statusCode, got.body).toBe(200);
    expect(got.headers['content-type']).toBe('font/woff2');
    expect(got.rawPayload.equals(WOFF2)).toBe(true);
    // Listed but not a woff2 by its bytes; not listed; a style not listed; not a face's name.
    for (const file of [fontFileOf('Playfair Display', 700, false), 'lora-400.woff2', fontFileOf('Playfair Display', 400, true), 'site.json', '..%2F.published%2Fsite.json']) {
      const refused = await app.inject({ method: 'GET', url: `/x/sites/fonts/bakery/${file}` });
      expect(refused.statusCode, file).toBe(404);
    }
    await app.close();
  });

  it('the page policy names the fonts path; the operator scan hashes each picture it serves', async () => {
    expect(xContentPolicy('https://a.example', [], { siteFonts: true })).toContain('font-src https://a.example/x/assets/ https://a.example/x/sites/fonts/;');
    expect(xContentPolicy('https://a.example')).toContain('font-src https://a.example/x/assets/;');
    useSites(true);
    const site = await publicSiteOf(surface, []);
    const hero = site?.pictures.find((one) => one.src === 'hero');
    expect(hero?.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(site?.pictures.find((one) => one.src === 'remote')?.sha256).toBeNull();
    expect(site?.pictures.find((one) => one.src === 'linked')?.sha256).toBeNull();
  });
});
