// SPDX-License-Identifier: MIT
/**
 * "Copy this skin": a page wearing a built-in look (tokens scoped to
 * `:root[data-look]`, light and dark, faces served beside their OFL texts)
 * read into the start of a data skin. Built first: it loads `dist/`.
 */
import { chromium, expect, firefox, test, webkit } from '@playwright/test';
import { readBuiltInSkin, type BrowserName } from '../../dist/testing.js';
import { validateSkin } from '../../dist/validate.js';
import { SHOP_CONTRACT } from '../fixtures/shop-contract.js';
import { fakeWoff2, OFL_TEXT } from '../fixtures/woff2.js';

const browserOf = (info: { project: { metadata: Record<string, unknown> } }): BrowserName => (info.project.metadata['browser'] as BrowserName | undefined) ?? 'chromium';
const LAUNCH = { chromium, webkit, firefox } as const;

const LIGHT = `--bg:#f2ecdf;--surface:#fbf8f1;--surface-2:#f6f1e6;--surface-3:#e9e0cd;--border:#ddd3c0;--border-strong:#c8baa1;--border-control:#7a705c;--fg:#16211b;--fg-muted:#424d45;--fg-subtle:#56605a;--accent:color-mix(in srgb, #1f4b36 100%, white);--accent-fg:#fbf8f1;--accent-2:#d8c299;--accent-2-fg:#1a2a20;--pos:#1c6a43;--warn:#8a5a00;--danger:#a3291f;--info:#1f5577;--shadow-color:rgba(22, 33, 27, .10);--radius-card:4px;--radius-control:6px;--font-heading:'Bricolage Grotesque', system-ui, sans-serif;--font-text:'Manrope', system-ui, sans-serif;--font-display:'Nowhere Sans', serif;`;
const DARK = `--bg:#101612;--surface:#161e19;--surface-2:#1b241e;--surface-3:#222d26;--border:#2c382f;--border-strong:#3a483e;--border-control:#7f8c83;--fg:#eef2ec;--fg-muted:#bcc6bf;--fg-subtle:#a3aea6;--accent:#8fc9a6;--accent-fg:#0d1510;--accent-2:#4a3f2a;--accent-2-fg:#f2ead8;--pos:#7fd1a0;--warn:#e5b45c;--danger:#f08a80;--info:#86bde0;--shadow-color:rgba(0, 0, 0, .5);`;

const PAGE = `<!doctype html><html data-look="poster" data-theme="light"><head><title>shop</title><style>
:root[data-look="poster"]{${LIGHT}}
:root[data-look="poster"][data-theme="dark"]{${DARK}}
@font-face{font-family:"Bricolage Grotesque";src:url(/apps/shop/customer/fonts/poster/bricolage-latin-wght-normal.woff2) format("woff2");font-weight:200 800;unicode-range:U+0000-00FF, U+0131}
@font-face{font-family:"Manrope";src:url(/apps/shop/customer/fonts/manrope.woff2) format("woff2")}
</style></head><body><p>Shop</p></body></html>`;

test('a built-in look becomes the start of a data skin, with what it lost named', async ({}, info) => {
  const browser = await LAUNCH[browserOf(info)].launch();
  try {
    const page = await browser.newPage();
    await page.route('http://shop.test/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('bricolage-latin-wght-normal.woff2')) return route.fulfill({ contentType: 'font/woff2', body: Buffer.from(fakeWoff2({ family: 'Bricolage Grotesque' })) });
      if (path.endsWith('/poster/OFL-BricolageGrotesque.txt')) return route.fulfill({ contentType: 'text/plain', body: OFL_TEXT });
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: PAGE });
      return route.fulfill({ status: 404, body: '' });
    });
    await page.goto('http://shop.test/');
    const copy = await readBuiltInSkin(page, { contract: SHOP_CONTRACT, from: 'Poster', fromAuthor: 'the Demo Shop authors' });

    expect(copy.skin.name).toBe('Poster copy');
    expect(copy.skin.tokens.light['--accent']).toBe('#1f4b36');
    expect(copy.skin.tokens.dark['--bg']).toBe('#101612');
    expect(copy.skin.tokens.light['--radius-card']).toBe('4px');
    expect(copy.skin.tokens.dark['--radius-card']).toBeUndefined();
    // Each browser writes the range its own way (U+0-FF, U+0000-00FF).
    expect(copy.skin.faces).toEqual([{ family: 'Bricolage Grotesque', file: 'fonts/bricolage-latin-wght-normal.woff2', weight: '200 800', unicodeRange: expect.stringMatching(/^U\+0+-0*FF, U\+0*131$/) }]);
    expect([...copy.files.keys()].sort()).toEqual(['AUTHORS.txt', 'SOURCES.txt', 'fonts/OFL-BricolageGrotesque.txt', 'fonts/bricolage-latin-wght-normal.woff2']);
    expect(new TextDecoder().decode(copy.files.get('AUTHORS.txt'))).toContain('Based on "Poster" by the Demo Shop authors');
    // Manrope is the app's own face: never copied. "Nowhere Sans" isn't served.
    expect(copy.losses.join('\n')).toContain('"nowhere sans" is named but served from nowhere');
    expect(copy.losses.join('\n')).toContain("drawings of the page");
    expect(copy.losses).toContain('Light --font-display named "nowhere sans", which the copy doesn\'t carry: the stack goes on without it.');
    expect(copy.skin.tokens.light['--font-display']).toBe('serif');
    expect(copy.skin.tokens.light['--font-text']).toBe("'Manrope', system-ui, sans-serif");
    expect(copy.skin.tokens.light['--font-heading']).toBe("'Bricolage Grotesque', system-ui, sans-serif");
    // Where the face came from is the author's to name: the page served it from a throwaway address.
    expect(copy.losses.filter((l) => l.startsWith('Still to fix'))).toEqual(['Still to fix: SOURCES.txt: give each of the 1 font file(s) its upstream https address (each line there says which); the catalog compares the files with them.']);
    // The page's own theme is put back.
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('light');

    expect(validateSkin(copy.skin, SHOP_CONTRACT, { files: [...copy.files.keys()] }).problems).toEqual([]);
  } finally {
    await browser.close();
  }
});
