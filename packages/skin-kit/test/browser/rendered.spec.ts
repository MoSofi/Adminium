// SPDX-License-Identifier: MIT
/**
 * The drawn half of a skin's review on a page with the kit's markers: a slot
 * frame, hosts placed in it, the skin's own words. Built first: it loads
 * `dist/` (the DOM checks' one-file build).
 */
import { chromium, expect, firefox, test, webkit, type Page } from '@playwright/test';
import { reviewRendered, type BrowserName } from '../../dist/testing.js';

const browserOf = (info: { project: { metadata: Record<string, unknown> } }): BrowserName => (info.project.metadata['browser'] as BrowserName | undefined) ?? 'chromium';
const LAUNCH = { chromium, webkit, firefox } as const;

const BASE = `
body { margin: 0; font: 16px system-ui, sans-serif; color: #1d1a16; background: #ffffff; }
.sk-wrap { position: relative; padding: 16px; display: flex; gap: 16px; align-items: center; }
.kit-host { display: inline-block; }
.app-basket { color: #1d1a16; border: 1px solid currentColor; padding: 8px 16px; display: inline-block; }
`;

function slot(inner: string, css = ''): string {
  return `<!doctype html><html lang="en"><head><title>kit</title><style>${BASE}${css}</style></head><body><main><div data-kit-slot="footer"><footer class="sk-wrap">${inner}</footer></div></main></body></html>`;
}

const HOST = '<span class="kit-host" data-kit-host="basket"><a class="app-basket" href="#b">Basket</a></span>';

async function open(name: BrowserName, html: string): Promise<{ page: Page; close: () => Promise<void> }> {
  const browser = await LAUNCH[name].launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.route('http://kit.test/**', (route) => route.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('http://kit.test/');
  return { page, close: () => browser.close() };
}

const codes = (r: { findings: { code: string; where: string }[] }) => r.findings.map((f) => f.code);

test('a clean slot passes, its host photographed', async ({}, info) => {
  const { page, close } = await open(browserOf(info), slot(`<p class="sk-line">Made by hand in small batches</p>${HOST}`));
  try {
    const review = await reviewRendered(page);
    expect(review.findings).toEqual([]);
    expect(review.inked).toBe(1);
    expect(review.axe).toBe(true);
  } finally {
    await close();
  }
});

test('a ::before cover over the host is caught, though the host\'s centre is clear', async ({}, info) => {
  const css = '.sk-veil { position: absolute; inset-block: 0; inset-inline-start: 0; inline-size: 150px; } .sk-veil::before { content: ""; position: absolute; inset: 0; background-color: #ffffff; z-index: 5; }';
  const { page, close } = await open(browserOf(info), slot(`${HOST}<span class="sk-veil"></span><p>Hello there friend</p>`, css));
  try {
    const review = await reviewRendered(page, { axe: false });
    expect(codes(review)).toContain('host-covered');
  } finally {
    await close();
  }
});

test('words sized to nothing, clipped away or too faint are found', async ({}, info) => {
  const css = '.sk-zero { font-size: 0 } .sk-box { block-size: 0; overflow: hidden } .sk-faint { color: #dddddd }';
  const html = slot(`<p class="sk-zero">incl. VAT</p><div class="sk-box"><p>Free shipping</p></div><p class="sk-faint">Our story</p>${HOST}`, css);
  const { page, close } = await open(browserOf(info), html);
  try {
    const review = await reviewRendered(page, { axe: false, profile: 'private' });
    expect(review.findings.map((f) => `${f.code} ${f.where.split(' › ').slice(1).join(' › ')}`)).toEqual([
      'words-hidden slot footer › "incl. VAT"',
      'words-hidden slot footer › "Free shipping"',
      'words-contrast slot footer › "Our story"',
    ]);
    expect(review.findings.every((f) => f.level === 'should-fix')).toBe(true);
  } finally {
    await close();
  }
});

test('a host whose words draw nothing fails the ink check', async ({}, info) => {
  const css = '.app-basket .blank { opacity: 0 }';
  const html = slot('<span class="kit-host" data-kit-host="basket"><span class="app-basket"><span class="blank">Basket</span></span></span>', css);
  const { page, close } = await open(browserOf(info), html);
  try {
    const review = await reviewRendered(page, { axe: false });
    expect(codes(review)).toContain('host-no-ink');
  } finally {
    await close();
  }
});

test('axe findings inside a slot are must-fixes', async ({}, info) => {
  const { page, close } = await open(browserOf(info), slot(`<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40">${HOST}`));
  try {
    const review = await reviewRendered(page);
    expect(review.findings).toContainEqual(expect.objectContaining({ code: 'axe-image-alt', level: 'must-fix' }));
  } finally {
    await close();
  }
});

test('a host the app hides at this width counts as off while its stand-in reads; alone, it fails', async ({}, info) => {
  // The app's own CSS shows the menu button on a phone and the nav on a desktop.
  const css = '.app-menu { display: none } .app-nav { color: #1d1a16; padding: 8px; display: inline-block }';
  const hosts = '<span class="kit-host" data-kit-host="nav"><a class="app-nav" href="#n">Shop all</a></span><span class="kit-host" data-kit-host="menu"><button class="app-menu">Menu</button></span>';
  const { page, close } = await open(browserOf(info), slot(`${HOST}${hosts}`, css));
  try {
    const standIns = { footer: [['basket'], ['nav', 'menu']] };
    expect(codes(await reviewRendered(page, { axe: false, standIns }))).toEqual([]);
    // Without the contract's groups, the hidden menu fails as before.
    expect(codes(await reviewRendered(page, { axe: false }))).toContain('host-unreadable');
    // A stand-in that doesn't read either leaves the hidden one failing.
    await page.addStyleTag({ content: '.app-nav { color: #ffffff }' });
    expect(codes(await reviewRendered(page, { axe: false, standIns }))).toContain('host-unreadable');
  } finally {
    await close();
  }
});
