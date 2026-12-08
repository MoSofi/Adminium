// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's page on its app's customer side: a site app is one whose folder
 * holds `site/`, and only on a server that has sites; its page is the
 * strangers' bundle told which site it draws, under the `/x/` policy alone
 * (no picture host, no map server added), 404 until the site is published.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import Fastify from 'fastify';
import { afterAll, afterEach, describe, expect, it } from 'vitest';

import { surfacesOfInstalled } from '../src/apps/installed.js';
import { isSiteApp, publishedSite, useSites } from '../src/sites/document.js';
import { siteBaseOf, sitePages } from '../src/sites/serve.js';
import { xContentPolicy } from '../src/routes/x-door/headers.js';

const scratch = mkdtempSync(join(tmpdir(), 'sites-serve-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
afterEach(() => useSites(false));

const DOC = {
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
  words: { en: { n: 'Name', t: 'Title', d: 'Description' } },
};

/** An app folder at `<scratch>/<name>`, with a working copy and, when asked, a published one. */
function appDir(name: string, published: unknown = null): string {
  const dir = join(scratch, name);
  mkdirSync(join(dir, 'site', '.published'), { recursive: true });
  writeFileSync(join(dir, 'site', 'site.json'), JSON.stringify(DOC));
  if (published !== null) writeFileSync(join(dir, 'site', '.published', 'site.json'), typeof published === 'string' ? published : JSON.stringify(published));
  return dir;
}

describe('a site app', () => {
  it('is one only where sites are on, and only its published copy is read', async () => {
    const dir = appDir('one', DOC);
    expect(isSiteApp(dir)).toBe(false);
    expect(await publishedSite(dir)).toBeNull();
    useSites(true);
    expect(isSiteApp(dir)).toBe(true);
    expect((await publishedSite(dir))?.rev).toBe(1);
    expect(await publishedSite(appDir('two'))).toBeNull();
    expect(await publishedSite(appDir('three', '{not json'))).toBeNull();
    expect(await publishedSite(appDir('four', { ...DOC, v: 3 }))).toBeNull();
    expect(isSiteApp(join(scratch, 'none'))).toBe(false);
  });

  it('has a customer side with no folder of its own', () => {
    const dir = appDir('five', DOC);
    const files = { dirFor: () => dir };
    expect(surfacesOfInstalled(files, { key: 'five', version: '1.0.0' })).toEqual([]);
    useSites(true);
    expect(surfacesOfInstalled(files, { key: 'five', version: '1.0.0' })).toEqual([
      { appKey: 'five', side: 'customer', root: join(dir, 'site'), prefix: '/apps/five/customer', manifest: null, site: true },
    ]);
    // A built customer side wins over the site folder.
    mkdirSync(join(dir, 'customer'));
    writeFileSync(join(dir, 'customer', 'index.html'), '<!doctype html>');
    expect(surfacesOfInstalled(files, { key: 'five', version: '1.0.0' })[0]?.site).toBeUndefined();
  });
});

describe('a site page', () => {
  it('knows where its addresses start', () => {
    const surface = { appKey: 'shop', prefix: '/apps/shop/customer' };
    expect(siteBaseOf('/apps/shop/customer', surface)).toBe('/apps/shop/customer');
    expect(siteBaseOf('/apps/shop/customer/menu', surface)).toBe('/apps/shop/customer');
    expect(siteBaseOf('/apps/shop/north/customer/menu', surface)).toBe('/apps/shop/north/customer');
    expect(siteBaseOf('/menu', surface)).toBe('');
    expect(siteBaseOf('/apps/shopping/customer', surface)).toBe('');
  });

  async function serve(dir: string, spa: string | null) {
    const app = Fastify();
    app.decorate('spaRoot', spa);
    // What the server's own hooks do to a dashboard page: they must not reach a site's.
    app.addHook('onSend', async (_request, reply, payload) => {
      reply.header('content-security-policy', "img-src 'self' https://tiles.example");
      return payload;
    });
    await app.register(async (scope) => {
      const sites = sitePages(scope);
      const surface = { appKey: 'shop', side: 'customer' as const, root: join(dir, 'site'), prefix: '/apps/shop/customer', manifest: null, site: true as const };
      scope.get('/apps/shop/customer/*', (request, reply) => sites.send(request, reply, surface));
      scope.get('/*', (request, reply) => sites.send(request, reply, surface));
    });
    return app;
  }

  it('sends the bundle told which site, under the /x/ policy, 404 until published', async () => {
    useSites(true);
    const spa = join(scratch, 'spa');
    mkdirSync(join(spa, 'x'), { recursive: true });
    writeFileSync(join(spa, 'x', 'index.html'), '<!doctype html><html><head><title>x</title></head><body></body></html>');
    const app = await serve(appDir('six', DOC), spa);
    const page = await app.inject({ method: 'GET', url: '/apps/shop/customer/menu?x=1', headers: { host: 'shop.example' } });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('<meta name="adminium-site" content="shop"><meta name="adminium-site-base" content="/apps/shop/customer"></head>');
    expect(page.headers['content-security-policy']).toBe(xContentPolicy('http://shop.example', [], { siteFonts: true }));
    expect(page.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(page.headers['referrer-policy']).toBe('no-referrer');
    expect(page.headers['x-robots-tag']).toBe('noindex');
    expect(page.headers['cache-control']).toBe('no-store');
    const mapped = await app.inject({ method: 'GET', url: '/', headers: { host: 'shop.example' } });
    expect(mapped.body).toContain('<meta name="adminium-site-base" content="">');
    await app.close();

    const unpublished = await serve(appDir('seven'), spa);
    expect((await unpublished.inject({ method: 'GET', url: '/apps/shop/customer/' })).statusCode).toBe(404);
    await unpublished.close();

    const unbuilt = await serve(appDir('eight', DOC), null);
    const answer = await unbuilt.inject({ method: 'GET', url: '/apps/shop/customer/' });
    expect(answer.statusCode).toBe(503);
    expect(answer.headers['content-security-policy']).toContain("default-src 'none'");
    await unbuilt.close();
  });
});
