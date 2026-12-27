// SPDX-License-Identifier: MIT
/**
 * THE SITE DOOR (`routes/sites-door/index.ts`): a site's published copy is
 * read at `/x/sites/api/<app>/site` only while sites are on, the operator
 * keeps their doors open, the outside can reach the server and the app is an
 * installed, published site app; every other case answers one same "not
 * available". The answer carries the `/x/` policy, and a signed-in person's
 * session is let go.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { firstRun, settingsRepo } from '@adminium/meta';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { HostedSurface } from '../src/cli/surfaces-root.js';
import { createWriteService } from '../src/crud/write-service.js';
import { openMetaStore, type MetaStoreHandle } from '../src/meta/store.js';
import { sitesDoorRoutes, type SitesDoorDeps } from '../src/routes/sites-door/index.js';
import type { SurfaceSettings } from '../src/surfaces/settings.js';
import { useSites } from '../src/sites/document.js';
import { TEST_SECRET } from './cli-helpers.js';

const scratch = mkdtempSync(join(tmpdir(), 'sites-door-'));
let handle: MetaStoreHandle;

const DOC = {
  v: 2,
  rev: 3,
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
  words: { en: { n: 'Name', t: 'Title', d: 'Description' } },
};

/** An installed app folder; published when asked. */
function siteApp(key: string, published: boolean): HostedSurface {
  const dir = join(scratch, key);
  mkdirSync(join(dir, 'site', '.published'), { recursive: true });
  // The working copy runs ahead of the published one.
  writeFileSync(join(dir, 'site', 'site.json'), JSON.stringify({ ...DOC, rev: 4 }));
  if (published) writeFileSync(join(dir, 'site', '.published', 'site.json'), JSON.stringify(DOC));
  return { appKey: key, side: 'customer', root: join(dir, 'site'), prefix: `/${key}`, manifest: null, site: true } as HostedSurface;
}

const SURFACES = [siteApp('bakery', true), siteApp('draft-only', false), { ...siteApp('staff-side', true), side: 'staff' } as HostedSurface];

/** Every fixture app installed, each customer side on and live. */
const INSTALLED: SurfaceSettings = { apps: {}, domains: {}, statuses: { bakery: 'installed', 'draft-only': 'installed', 'staff-side': 'installed' } };

async function door(over: Partial<SitesDoorDeps> = {}, rights: readonly string[] = [], key = false) {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest('user', null);
  app.decorateRequest('session', null);
  app.decorateRequest('apiKey', null);
  app.decorateRequest('apiKeyPrincipal', null);
  app.decorateRequest('rbacResolution', null);
  app.decorateRequest('can', null as never);
  app.addHook('onRequest', async (request) => {
    request.user = { id: 'usr_owner' } as never;
    request.session = { id: 'ses_owner', userId: 'usr_owner' } as never;
    if (key) request.apiKey = { id: 'key_1' } as never;
    // What the person holds, read when the door asks (a stranger, let go, holds nothing it asks for).
    request.can = (async (right: string) => request.user !== null && rights.includes(right)) as never;
  });
  let seen: unknown = 'unset';
  app.addHook('onResponse', async (request) => {
    seen = request.user;
  });
  await app.register(sitesDoorRoutes({ meta: handle.meta, surfaces: () => SURFACES, open: true, networkFeatures: true, desktop: false, trustProxy: false, scopes: { scopeFor: async () => null }, viewFor: async () => null, data: async () => Promise.reject(new Error('no data here')), switches: { isOn: async () => true }, surfaceSettings: async () => INSTALLED, previewHolds: async () => false, secret: TEST_SECRET, writes: createWriteService(), ...over }));
  await app.ready();
  return { app, seen: () => seen };
}

beforeAll(async () => {
  handle = await openMetaStore({ metaUrl: undefined, dataDir: join(scratch, 'data'), secret: TEST_SECRET });
  await firstRun(handle.meta);
  await settingsRepo(handle.meta).set('system.publicOrigin', 'https://bakery.example.com');
});
afterAll(async () => {
  await handle.close();
  rmSync(scratch, { recursive: true, force: true });
});
afterEach(() => useSites(false));

describe('the site door', () => {
  it('reads a published site app\'s copy, under the /x/ policy, as nobody', async () => {
    useSites(true);
    const { app, seen } = await door();
    const answer = await app.inject({ method: 'GET', url: '/x/sites/api/bakery/site' });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({ state: 'live', document: { v: 2, rev: 3, home: 'home' } });
    expect(answer.headers['content-security-policy']).toContain('script-src http://localhost:80/x/assets/;');
    expect(seen()).toBeNull();
    await app.close();
  });

  it('answers one same "not available" for every other case', async () => {
    const cases: [string, Partial<SitesDoorDeps>, boolean, string][] = [
      ['sites off', {}, false, 'bakery'],
      ['doors closed', { open: false }, true, 'bakery'],
      ['network off', { networkFeatures: false }, true, 'bakery'],
      ['desktop', { desktop: true }, true, 'bakery'],
      ['unpublished', {}, true, 'draft-only'],
      ['a staff side', {}, true, 'staff-side'],
      ['unknown app', {}, true, 'nowhere'],
    ];
    const bodies = new Set<string>();
    for (const [, over, on, key] of cases) {
      useSites(on);
      const { app } = await door(over);
      const answer = await app.inject({ method: 'GET', url: `/x/sites/api/${key}/site` });
      expect(answer.statusCode).toBe(404);
      expect(answer.json()).toMatchObject({ state: 'unavailable' });
      bodies.add(answer.body);
      await app.close();
    }
    expect(bodies.size).toBe(1);
  });

  it('answers its maker on this computer though strangers can\'t reach the server, and nobody else', async () => {
    useSites(true);
    const ask = async (over: Partial<SitesDoorDeps>) => {
      const { app } = await door({ networkFeatures: false, ...over });
      const answer = await app.inject({ method: 'GET', url: '/x/sites/api/bakery/site' });
      await app.close();
      return answer.statusCode;
    };
    expect(await ask({ thisComputer: () => true })).toBe(200);
    expect(await ask({ thisComputer: () => false })).toBe(404);
    // The operator's switch, and a side switched off, still close it.
    expect(await ask({ thisComputer: () => true, open: false })).toBe(404);
    expect(await ask({ thisComputer: () => true, surfaceSettings: async () => ({ ...INSTALLED, statuses: {} }) })).toBe(404);
  });

  it('answers only while the side and the surface this host serves are open, and a mapped host only for its own install', async () => {
    useSites(true);
    const ask = async (settings: SurfaceSettings, host?: string, preview = false) => {
      const { app } = await door({ surfaceSettings: async () => settings, previewHolds: async (_request, address, surface) => preview && address === 'bakery' && surface === 'main' });
      const answer = await app.inject({ method: 'GET', url: '/x/sites/api/bakery/site', ...(host === undefined ? {} : { headers: { host } }) });
      await app.close();
      return answer.statusCode;
    };
    const bakery = (more: Partial<SurfaceSettings['apps'][string]>): SurfaceSettings => ({ ...INSTALLED, apps: { bakery: more } });
    expect(await ask(INSTALLED)).toBe(200);
    // Not installed, or installing; the customer side switched off; surface one switched off, or open to members only.
    expect(await ask({ ...INSTALLED, statuses: {} })).toBe(404);
    expect(await ask({ ...INSTALLED, statuses: { bakery: 'installing' } })).toBe(404);
    expect(await ask(bakery({ off: ['customer'] }))).toBe(404);
    expect(await ask(bakery({ customerSurfaces: [{ id: 'main', off: true }] }))).toBe(404);
    expect(await ask(bakery({ customerSurfaces: [{ id: 'main', audience: 'signed-in' }] }))).toBe(404);
    // Coming soon: closed to strangers, open to the owner's preview.
    const soon: SurfaceSettings = { ...INSTALLED, comingSoon: { bakery: { main: { message: 'Soon' } } } };
    expect(await ask(soon)).toBe(404);
    expect(await ask(soon, undefined, true)).toBe(200);
    // A host mapped to the bakery's customer side answers; one mapped to its second surface reads that surface.
    const mapped: SurfaceSettings = {
      ...INSTALLED,
      apps: { bakery: { customerSurfaces: [{ id: 'main' }, { id: 'trade', name: 'Trade', audience: 'group' }] } },
      domains: {
        'shop.example.com': { appKey: 'bakery', side: 'customer' },
        'trade.example.com': { appKey: 'bakery', side: 'customer', surface: 'trade' },
        'gone.example.com': { appKey: 'bakery', side: 'customer', surface: 'gone' },
        'staff.example.com': { appKey: 'bakery', side: 'staff' },
        'other.example.com': { appKey: 'draft-only', side: 'customer' },
      },
      pages: { 'pages.example.com': { home: 'home' } },
    };
    expect(await ask(mapped, 'shop.example.com')).toBe(200);
    expect(await ask(mapped, 'SHOP.example.com:80')).toBe(200);
    expect(await ask(mapped, 'trade.example.com')).toBe(404);
    expect(await ask(mapped, 'gone.example.com')).toBe(404);
    // A host mapped to anything else answers for no other install.
    expect(await ask(mapped, 'staff.example.com')).toBe(404);
    expect(await ask(mapped, 'other.example.com')).toBe(404);
    expect(await ask(mapped, 'pages.example.com')).toBe(404);
    // An unmapped host serves surface one.
    expect(await ask(mapped, 'admin.example.com')).toBe(200);
  });

  it('previews the working copy to a signed-in person who may edit sites, and reads rows as nobody even then', async () => {
    useSites(true);
    const editor = await door({}, ['system:designer:use']);
    const preview = await editor.app.inject({ method: 'GET', url: '/x/sites/api/bakery/site?preview=1' });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({ state: 'preview', document: { rev: 4 } });
    expect(preview.headers['cache-control']).toBe('no-store');
    // Unpublished, and closed to strangers: a preview still draws it.
    const closed = await door({ open: false, surfaceSettings: async () => ({ ...INSTALLED, statuses: {} }) }, ['system:designer:use']);
    expect((await closed.app.inject({ method: 'GET', url: '/x/sites/api/draft-only/site?preview=1' })).json()).toMatchObject({ state: 'preview', document: { rev: 4 } });
    // A row read asking for a preview still runs as nobody.
    await editor.app.inject({ method: 'GET', url: '/x/sites/api/bakery/rows/products?preview=1' });
    expect(editor.seen()).toBeNull();
    // The live copy is what it was.
    expect((await editor.app.inject({ method: 'GET', url: '/x/sites/api/bakery/site' })).json()).toMatchObject({ state: 'live', document: { rev: 3 } });
    await Promise.all([editor.app.close(), closed.app.close()]);
    // No right, a key, another word than 1, sites off, a staff side: not available.
    const refusals: [Partial<SitesDoorDeps>, string[], boolean, boolean, string][] = [
      [{}, [], false, true, '/x/sites/api/bakery/site?preview=1'],
      [{}, ['system:designer:use'], true, true, '/x/sites/api/bakery/site?preview=1'],
      [{}, ['system:designer:use'], false, false, '/x/sites/api/bakery/site?preview=1'],
      [{}, ['system:designer:use'], false, true, '/x/sites/api/staff-side/site?preview=1'],
    ];
    for (const [over, rights, key, on, url] of refusals) {
      useSites(on);
      const { app } = await door(over, rights, key);
      const answer = await app.inject({ method: 'GET', url });
      expect(answer.statusCode).toBe(404);
      expect(answer.json()).toMatchObject({ state: 'unavailable' });
      await app.close();
    }
    useSites(true);
    const { app } = await door({}, ['system:designer:use']);
    expect((await app.inject({ method: 'GET', url: '/x/sites/api/bakery/site?preview=yes' })).statusCode).toBe(400);
    await app.close();
  });

  it('holds each site to its own ceiling a minute, whatever address asks', async () => {
    useSites(true);
    let now = 0;
    const { app } = await door({ readsAMinute: 2, now: () => now });
    const ask = (key: string) => app.inject({ method: 'GET', url: `/x/sites/api/${key}/rows/products` });
    // Two reads (here "not available": the bakery opens no rows), then busy for the rest of the minute.
    expect((await ask('bakery')).statusCode).toBe(404);
    expect((await ask('bakery')).statusCode).toBe(404);
    const busy = await ask('bakery');
    expect(busy.statusCode).toBe(429);
    expect(busy.json()).toEqual({ state: 'busy' });
    // Another site has a ceiling of its own; the next minute starts again.
    expect((await ask('draft-only')).statusCode).toBe(404);
    now = 60_000;
    expect((await ask('bakery')).statusCode).toBe(404);
    await app.close();
  });

  it('refuses an app key out of shape, and a stranger behind an untrusted proxy', async () => {
    useSites(true);
    const { app } = await door();
    expect((await app.inject({ method: 'GET', url: '/x/sites/api/Bad_Key/site' })).statusCode).toBe(400);
    const proxied = await app.inject({ method: 'GET', url: '/x/sites/api/bakery/site', headers: { 'x-forwarded-for': '203.0.113.9' } });
    expect(proxied.statusCode).toBe(404);
    await app.close();
  });
});
