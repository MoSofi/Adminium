// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's page through the whole server: the headers it is sent with, live,
 * unpublished and while its address is coming soon, on the dashboard's own
 * host (under the app's mount) and on a host mapped to its customer side.
 *
 *  - live: the strangers' bundle told which site and where its addresses
 *    start, under the `/x/` policy alone (scripts, styles and fonts from
 *    `/x/assets/` on the host asked), same-origin opener, no referrer, not
 *    sniffed, never kept, never indexed;
 *  - unpublished: the same page and headers, 404 (the bundle says "not
 *    available");
 *  - coming soon: the engine's own page, no script and nothing of the site,
 *    never kept or indexed; the site door answers nothing either.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { composeServer } from '../src/compose.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { xContentPolicy } from '../src/routes/x-door/headers.js';
import { useSites } from '../src/sites/document.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { installInvoicing, type InvoicingHarness } from './invoicing-install.helpers.js';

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
  words: { en: { n: 'Studio', t: 'Title', d: 'Description' } },
};

const PAGE = { accept: 'text/html', 'sec-fetch-mode': 'navigate' };

describe('a site\'s page through the whole server', () => {
  let h: InvoicingHarness;
  let app: Awaited<ReturnType<typeof composeServer>>['app'];
  let close: () => Promise<void>;
  const statics = mkdtempSync(join(tmpdir(), 'sites-page-headers-'));
  let siteDir = '';

  const page = (url: string, host: string) => app.inject({ method: 'GET', url, headers: { host, ...PAGE } });

  beforeAll(async () => {
    h = await installInvoicing('sqlite');
    // The app's folder holds a site, published: its customer side is the site.
    siteDir = join(h.dataDir, 'apps', 'studio', '0.2.0', 'site');
    mkdirSync(join(siteDir, '.published'), { recursive: true });
    writeFileSync(join(siteDir, 'site.json'), JSON.stringify(DOC));
    writeFileSync(join(siteDir, '.published', 'site.json'), JSON.stringify(DOC));
    // The dashboard's build: its own page and the strangers' bundle.
    mkdirSync(join(statics, 'x'), { recursive: true });
    writeFileSync(join(statics, 'index.html'), '<!doctype html><html><head><title>Adminium</title></head><body data-dashboard></body></html>');
    writeFileSync(join(statics, 'x', 'index.html'), '<!doctype html><html><head><title>x</title></head><body data-x></body></html>');
    const settings = settingsRepo(h.meta);
    await settings.set('system.publicOrigin', 'https://shop.example');
    await settings.set('surfaces.domains', { 'shop.example': { appKey: 'studio', side: 'customer' } });
    const runService = createRunService({ meta: h.meta });
    const composed = await composeServer({
      env: makeEnv({ HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET, ADMINIUM_DATA_DIR: h.dataDir, ADMINIUM_EXPERIMENTAL_SITES: 'on' }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: createApplyService({ meta: h.meta, runService }),
      allowed: null,
      logger: false,
      telemetry: false,
      staticRoot: statics,
    });
    await composed.app.ready();
    await composed.addOnsLoaded;
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();
    app = composed.app;
    close = async () => {
      await composed.app.close();
    };
  }, 120_000);

  afterAll(async () => {
    await close();
    await h.close();
    useSites(false);
    rmSync(statics, { recursive: true, force: true });
  });

  /** The `/x/` headers, for the host the page was asked on. */
  function strangers(res: { headers: Record<string, unknown> }, host: string): void {
    expect(res.headers['content-security-policy']).toBe(xContentPolicy(`http://${host}`, [], { siteFonts: true }));
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(String(res.headers['x-robots-tag'])).toContain('noindex');
  }

  it('sends a live site\'s page under the /x/ policy alone, on the mount and on a mapped host', async () => {
    const mount = await page('/apps/studio/customer/', 'localhost');
    expect(mount.statusCode, mount.body).toBe(200);
    expect(mount.body).toContain('data-x');
    expect(mount.body).toContain('<meta name="adminium-site" content="studio"><meta name="adminium-site-base" content="/apps/studio/customer">');
    strangers(mount, 'localhost');
    const mapped = await page('/our-menu', 'shop.example');
    expect(mapped.statusCode, mapped.body).toBe(200);
    expect(mapped.body).toContain('<meta name="adminium-site-base" content="">');
    strangers(mapped, 'shop.example');
    // The dashboard's own page keeps its own policy.
    const dashboard = await page('/', 'localhost');
    expect(dashboard.body).toContain('data-dashboard');
    expect(dashboard.headers['content-security-policy']).not.toBe(xContentPolicy('http://localhost'));
  });

  it('answers 404 with the same headers while nothing is published', async () => {
    rmSync(join(siteDir, '.published', 'site.json'));
    try {
      for (const [url, host] of [
        ['/apps/studio/customer/', 'localhost'],
        ['/', 'shop.example'],
      ] as const) {
        const res = await page(url, host);
        expect(res.statusCode, `${host}${url}`).toBe(404);
        expect(res.body).toContain('adminium-site');
        strangers(res, host);
      }
    } finally {
      writeFileSync(join(siteDir, '.published', 'site.json'), JSON.stringify(DOC));
    }
  });

  it('answers the engine\'s coming-soon page while its address is coming soon, and the door says nothing', async () => {
    await settingsRepo(h.meta).set('surfaces.comingSoon', { studio: { main: { message: 'Opening in spring.' } } });
    app.surfaceSettings?.invalidate();
    try {
      for (const [url, host] of [
        ['/apps/studio/customer/', 'localhost'],
        ['/', 'shop.example'],
      ] as const) {
        const res = await page(url, host);
        expect(res.statusCode, `${host}${url}`).toBe(200);
        expect(res.body).toContain('Opening in spring.');
        expect(res.body).not.toContain('adminium-site');
        expect(res.body).not.toMatch(/<script/i);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(String(res.headers['x-robots-tag'])).toContain('noindex');
      }
      for (const host of ['localhost', 'shop.example']) {
        const door = await app.inject({ method: 'GET', url: '/x/sites/api/studio/site', headers: { host, accept: 'application/json' } });
        expect(door.statusCode, host).toBe(404);
        expect(door.body).not.toContain('"document"');
      }
    } finally {
      await settingsRepo(h.meta).set('surfaces.comingSoon', {});
      app.surfaceSettings?.invalidate();
    }
  });
});
