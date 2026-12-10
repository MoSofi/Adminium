// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE'S PAGES COUNTED (`routes/sites-door/index.ts`): the live document's read counts the page its
 * `?at=` address shows, as kind `site-page` at the site's own door; a preview, a HEAD, an address no page has and a
 * closed site count nothing. `POST …/seen` counts a page by its id from the site's own page alone, answers an id the
 * published document has not with 204 and nothing counted, weighs at most 2 KiB, and is never kept; it is marked as the
 * script's word, which the counter holds to a yes to measuring, or a visitor outside the strict countries.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { firstRun, settingsRepo } from '@adminium/meta';
import type { SiteDocument } from '@adminium/site';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { HostedSurface } from '../src/cli/surfaces-root.js';
import { createWriteService } from '../src/crud/write-service.js';
import { openMetaStore, type MetaStoreHandle } from '../src/meta/store.js';
import { SEEN_BODY_LIMIT, sitePageAt, sitesDoorRoutes, type SitesDoorDeps } from '../src/routes/sites-door/index.js';
import type { SurfaceSettings } from '../src/surfaces/settings.js';
import { useSites } from '../src/sites/document.js';
import type { CountInput, ViewCounter } from '../src/views/counter.js';
import { TEST_SECRET } from './cli-helpers.js';

const scratch = mkdtempSync(join(tmpdir(), 'sites-door-counted-'));
let handle: MetaStoreHandle;

const section = (id: string, children: unknown[] = []) => ({ id, kind: 'section', children: [{ id: `${id}-h`, kind: 'text', as: 'heading', level: 1, text: 'n' }, ...children] });

const DOC = {
  v: 2,
  rev: 3,
  name: 'n',
  defaultLanguage: 'en',
  languages: ['en'],
  home: 'home',
  pages: [
    { id: 'home', address: 'home', title: 't', description: 'd', sections: [section('s1')] },
    { id: 'menu', address: 'menu', title: 't', description: 'd', sections: [section('s2')] },
    { id: 'dish', address: 'dish', title: 't', description: 'd', sections: [section('s3', [{ id: 'r', kind: 'row', entry: 'dishes', children: [] }])] },
    { id: 'gone', address: 'oops', title: 't', description: 'd', sections: [section('s4')] },
  ],
  notFound: 'gone',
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

function siteApp(key: string): HostedSurface {
  const dir = join(scratch, key);
  mkdirSync(join(dir, 'site', '.published'), { recursive: true });
  writeFileSync(join(dir, 'site', 'site.json'), JSON.stringify({ ...DOC, rev: 4 }));
  writeFileSync(join(dir, 'site', '.published', 'site.json'), JSON.stringify(DOC));
  return { appKey: key, side: 'customer', root: join(dir, 'site'), prefix: `/${key}`, manifest: null, site: true } as HostedSurface;
}

const SURFACES = [siteApp('bakery')];
const INSTALLED: SurfaceSettings = { apps: {}, domains: {}, statuses: { bakery: 'installed' } };
const INSTALL = 'm'.repeat(64);

/** A counter that keeps what it was asked to count. */
function counting(): { views: ViewCounter; counted: CountInput[] } {
  const counted: CountInput[] = [];
  return { counted, views: { count: (input: CountInput) => counted.push(input) } as unknown as ViewCounter };
}

async function door(views: ViewCounter, over: Partial<SitesDoorDeps> = {}, rights: readonly string[] = []) {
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
    request.can = (async (right: string) => request.user !== null && rights.includes(right)) as never;
  });
  await app.register(
    sitesDoorRoutes({
      meta: handle.meta,
      surfaces: () => SURFACES,
      open: true,
      networkFeatures: true,
      desktop: false,
      trustProxy: false,
      scopes: { scopeFor: async (key: string) => (key === 'bakery' ? ({ installId: INSTALL, appKey: key, settings: [], currency: null } as never) : null) },
      viewFor: async () => null,
      data: async () => Promise.reject(new Error('no data here')),
      switches: { isOn: async () => true },
      surfaceSettings: async () => INSTALLED,
      previewHolds: async () => false,
      secret: TEST_SECRET,
      writes: createWriteService(),
      views,
      ...over,
    }),
  );
  await app.ready();
  return app;
}

/** What the site's own page sends: its origin, as a browser marks a same-origin fetch. */
const OWN = { host: 'localhost', origin: 'http://localhost', 'sec-fetch-site': 'same-origin', 'content-type': 'text/plain;charset=UTF-8' };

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

describe('the page an address shows', () => {
  const doc = DOC as unknown as SiteDocument;
  it('is the home page at the root, a page at its own address, a row\'s page with an id after it', () => {
    expect(sitePageAt(doc, '')).toBe('home');
    expect(sitePageAt(doc, '/')).toBe('home');
    expect(sitePageAt(doc, 'home')).toBe('home');
    expect(sitePageAt(doc, 'menu/')).toBe('menu');
    expect(sitePageAt(doc, 'dish/42')).toBe('dish');
  });
  it('is nothing for an address no page has, never the "not found" page', () => {
    expect(sitePageAt(doc, 'nowhere')).toBeNull();
    expect(sitePageAt(doc, 'menu/42')).toBeNull();
    expect(sitePageAt(doc, 'dish/')).toBe('dish');
    expect(sitePageAt(doc, 'x'.repeat(500))).toBeNull();
  });
});

describe('the site door counts', () => {
  it('the page a live read shows, at the site\'s own door', async () => {
    useSites(true);
    const { views, counted } = counting();
    const app = await door(views);
    const answer = await app.inject({ method: 'GET', url: '/x/sites/api/bakery/site?at=dish%2F7' });
    expect(answer.statusCode).toBe(200);
    expect(counted).toHaveLength(1);
    expect(counted[0]).toMatchObject({ installId: INSTALL, kind: 'site-page', thing: 'dish', door: 'site:bakery' });
    // The page load itself: counted wherever views count, never held back as a script's word.
    expect(counted[0]!.beacon).not.toBe(true);
    await app.close();
  });

  it('nothing for a read with no address, an address no page has, a HEAD, a preview or a closed site', async () => {
    useSites(true);
    const { views, counted } = counting();
    const app = await door(views, {}, ['system:designer:use']);
    expect((await app.inject({ method: 'GET', url: '/x/sites/api/bakery/site' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/x/sites/api/bakery/site?at=nowhere' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'HEAD', url: '/x/sites/api/bakery/site?at=menu' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/x/sites/api/bakery/site?preview=1&at=menu' })).statusCode).toBe(200);
    await app.close();
    const closed = await door(views, { open: false });
    expect((await closed.inject({ method: 'GET', url: '/x/sites/api/bakery/site?at=menu' })).statusCode).toBe(404);
    await closed.close();
    expect(counted).toEqual([]);
  });

  it('a page shown again, by its id, from the site\'s own page alone', async () => {
    useSites(true);
    const { views, counted } = counting();
    const app = await door(views);
    const seen = await app.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: OWN, payload: JSON.stringify({ page: 'menu' }) });
    expect(seen.statusCode).toBe(204);
    expect(seen.headers['cache-control']).toBe('no-store');
    // As JSON too.
    expect((await app.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: { ...OWN, 'content-type': 'application/json' }, payload: { page: 'home' } })).statusCode).toBe(204);
    expect(counted.map((one) => [one.kind, one.thing, one.door])).toEqual([
      ['site-page', 'menu', 'site:bakery'],
      ['site-page', 'home', 'site:bakery'],
    ]);
    // Told by the page's own script: the counter counts it only after a yes to measuring, or outside the strict countries.
    expect(counted.every((one) => one.beacon === true)).toBe(true);
    await app.close();
  });

  it('nothing for an id the published document has not, answered as any other', async () => {
    useSites(true);
    const { views, counted } = counting();
    const app = await door(views);
    const unknown = await app.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: OWN, payload: JSON.stringify({ page: 'made-up' }) });
    expect(unknown.statusCode).toBe(204);
    expect(unknown.body).toBe('');
    expect(counted).toEqual([]);
    await app.close();
  });

  it('nothing from another site, a script with no origin, a closed site, a shape it does not take, or more than 2 KiB', async () => {
    useSites(true);
    const { views, counted } = counting();
    const app = await door(views);
    const body = JSON.stringify({ page: 'menu' });
    expect((await app.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: { ...OWN, 'sec-fetch-site': 'cross-site' }, payload: body })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: { ...OWN, origin: 'https://elsewhere.example' }, payload: body })).statusCode).toBe(403);
    const { 'sec-fetch-site': _site, ...noFetchSite } = OWN;
    expect((await app.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: noFetchSite, payload: body })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: OWN, payload: 'not json' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: OWN, payload: JSON.stringify({ page: 'm'.repeat(65) }) })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: OWN, payload: JSON.stringify({ page: 'menu', pad: 'x'.repeat(SEEN_BODY_LIMIT) }) })).statusCode).toBe(413);
    await app.close();
    const closed = await door(views, { open: false });
    expect((await closed.inject({ method: 'POST', url: '/x/sites/api/bakery/seen', headers: OWN, payload: body })).statusCode).toBe(404);
    await closed.close();
    expect(counted).toEqual([]);
  });
});
