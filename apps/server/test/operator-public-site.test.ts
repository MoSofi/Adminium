// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A published site as the operator's scan reads it: its published copy only,
 * never its folder (which holds the working copy too), with its hosts, its
 * words, its pages, where its links lead, the pictures it shows and its forms.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { HostedSurface } from '../src/cli/surfaces-root.js';
import { buildPublicContent, publicSiteOf } from '../src/operator/public-content.js';
import { useSites } from '../src/sites/document.js';

const THEME = {
  colors: { light: { bg: '#ffffff', surface: '#f7f5f2', 'surface-2': '#efebe6', fg: '#1d1b18', 'fg-muted': '#5c5750', border: '#d9d3cb', accent: '#b3261e', 'accent-fg': '#ffffff', 'accent-2': '#1f4e3d', 'accent-2-fg': '#ffffff' } },
  fonts: { faces: [], heading: 'system-sans', body: 'system-sans' },
  radius: 'm',
  shadow: 'soft',
  density: 'm',
  scale: 'm',
};

function doc(heading: string, rev: number): unknown {
  return {
    v: 2,
    rev,
    name: 'n',
    defaultLanguage: 'en',
    languages: ['en'],
    home: 'home',
    pages: [{ id: 'home', address: 'home', title: 't', description: 'd', sections: [{ id: 's', kind: 'section', children: [{ id: 'h', kind: 'text', as: 'heading', level: 1, text: 'h' }] }] }],
    theme: THEME,
    words: { en: { n: 'Studio', t: 'Title', d: 'Description', h: heading } },
  };
}

describe('a published site in the operator scan', () => {
  let root: string;
  let surfaces: HostedSurface[];

  beforeEach(() => {
    useSites(true);
    root = mkdtempSync(join(tmpdir(), 'operator-site-'));
    // A site app: the working copy says something the published copy does not.
    const studio = join(root, 'studio');
    mkdirSync(join(studio, 'site', '.published'), { recursive: true });
    mkdirSync(join(studio, 'customer'), { recursive: true });
    writeFileSync(join(studio, 'site', 'site.json'), JSON.stringify(doc('Draft not yet out', 2)));
    writeFileSync(join(studio, 'site', '.published', 'site.json'), JSON.stringify(doc('Open every day', 1)));
    writeFileSync(join(studio, 'customer', 'index.html'), '<!doctype html><title>x</title>');
    // A plain app's customer side, read as it always was.
    mkdirSync(join(root, 'shop', 'customer'), { recursive: true });
    writeFileSync(join(root, 'shop', 'customer', 'index.html'), '<!doctype html><p>Fresh bread</p>');
    surfaces = [
      { appKey: 'studio', side: 'customer', root: join(studio, 'customer'), prefix: '/apps/studio/customer', manifest: null, site: true },
      { appKey: 'shop', side: 'customer', root: join(root, 'shop', 'customer'), prefix: '/apps/shop/customer', manifest: null },
    ];
  });

  afterEach(() => {
    useSites(false);
    rmSync(root, { recursive: true, force: true });
  });

  it('lists the site from its published copy, with its hosts, and never as a side', async () => {
    const content = await buildPublicContent({ surfaces: () => surfaces, forms: null, siteHosts: async (appKey) => (appKey === 'studio' ? ['www.studio.example', 'studio.example'] : []), now: () => 7 });
    expect(content.sides.map((side) => side.appKey)).toEqual(['shop']);
    expect(content.sites).toEqual([
      {
        appKey: 'studio',
        mount: '/apps/studio/customer/',
        hosts: ['studio.example', 'www.studio.example'],
        rev: 1,
        words: { en: { n: 'Studio', t: 'Title', d: 'Description', h: 'Open every day' } },
        pages: [{ id: 'home', address: 'home' }],
        links: [],
        pictures: [],
        forms: [],
      },
    ]);
    expect(JSON.stringify(content)).not.toContain('Draft not yet out');
  });

  it('lists nothing for a site never published, and a failing host lookup is no hosts', async () => {
    rmSync(join(root, 'studio', 'site', '.published', 'site.json'));
    expect(await publicSiteOf(surfaces[0]!, [])).toBeNull();
    writeFileSync(join(root, 'studio', 'site', '.published', 'site.json'), JSON.stringify(doc('Back again', 3)));
    const content = await buildPublicContent({ surfaces: () => surfaces, forms: null, siteHosts: () => Promise.reject(new Error('settings unreadable')) });
    expect(content.sites.map((site) => [site.appKey, site.rev, site.hosts])).toEqual([['studio', 3, []]]);
  });
});
