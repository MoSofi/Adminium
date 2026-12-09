// SPDX-License-Identifier: MIT
/**
 * A live slot, drawn by the kit's renderer in a real browser, its required
 * host measured as the page changes:
 *   - a ground or words in newer colour syntax (`oklch()`, `lab()`,
 *     `color(srgb …)`, `color-mix()`) are read as the browser paints them:
 *     light words on a dark oklch ground keep the slot, near-white oklch
 *     words on white don't;
 *   - a theme switch whose colours pass through unreadable mid-transition,
 *     with a second change to `<html>` (a drawer's scroll lock) halfway, never
 *     drops the slot;
 *   - a drawer's overlay that covers the slot drops it, and closing the drawer
 *     brings it back;
 *   - a host that truly can't be read falls back, and stays fallen through a
 *     theme switch and back.
 * Built first: it loads `dist/`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect, firefox, test, webkit, type Page } from '@playwright/test';
import { importMap, REACT_MODULES, reactModule, reactScript, siteModule } from './react-page.js';

type BrowserName = 'chromium' | 'webkit' | 'firefox';
const browserOf = (info: { project: { metadata: Record<string, unknown> } }): BrowserName => (info.project.metadata['browser'] as BrowserName | undefined) ?? 'chromium';
const LAUNCH = { chromium, webkit, firefox } as const;
const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const VENDOR = new Map(Object.entries(REACT_MODULES).map(([name, path]) => [path, name as keyof typeof REACT_MODULES]));
const REACT = reactScript();

// The app's sheet: a footer ground and the basket's words on the theme's tokens.
const APP_CSS = `
:root { --ground: #ffffff; --words: #1d1a16; }
body { margin: 0; font: 16px system-ui, sans-serif; }
.sk-footer-wrap { padding: 16px; background-color: var(--ground); }
.kit-host { display: inline-block; }
.app-basket { color: var(--words); background: transparent; border: 1px solid currentColor; padding: 8px 16px; font: inherit; }
`;

async function open(name: BrowserName, css: string): Promise<{ page: Page; close: () => Promise<void> }> {
  const browser = await LAUNCH[name].launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.route('http://kit.test/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><title>kit</title>${importMap()}<script src="/vendor/react.js"></script><style>${APP_CSS}${css}</style></head><body><div id="root"></div></body></html>` });
    if (path === '/vendor/react.js') return route.fulfill({ contentType: 'text/javascript', body: REACT });
    const vendored = VENDOR.get(path);
    if (vendored !== undefined) return route.fulfill({ contentType: 'text/javascript', body: reactModule(vendored) });
    const site = siteModule(path);
    if (site !== null) return route.fulfill({ contentType: 'text/javascript', body: site });
    const file = join(DIST, path.replace(/^\//, ''));
    if (!file.startsWith(DIST)) return route.abort();
    try {
      return await route.fulfill({ contentType: 'text/javascript', body: readFileSync(file, 'utf8') });
    } catch {
      return await route.fulfill({ status: 404, body: '' });
    }
  });
  await page.goto('http://kit.test/');
  return { page, close: () => browser.close() };
}

/** Draw the footer slot: a skin's ground around the app's basket, the one host it needs. Notes in `window.__fell` whether the app's own footer was ever drawn. */
async function drawFooter(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const React = (await import('react' as string)) as typeof import('react');
    const { createRoot } = (await import('react-dom/client' as string)) as typeof import('react-dom/client');
    const kit = (await import('/react.js' as string)) as typeof import('../../src/react.js');
    const h = React.createElement;
    const contract = { app: 'demo-shop', version: '1.0', slots: { footer: { props: {}, hosts: ['basket'], requiredHosts: [['basket']] } }, hosts: { basket: {} }, screens: { rules: [], bare: [] }, rulesSlots: [], routes: [] };
    const skin = { kit: '1.0', of: { app: 'demo-shop', contract: '1.0' }, tokens: { light: {}, dark: {} }, slots: { footer: { t: 'stack', cls: 'wrap', c: [{ t: 'host', name: 'basket' }] } } };
    const runtime = {
      skin,
      contract,
      base: '/',
      language: 'en',
      screen: 'free',
      words: () => ({}),
      renderLink: ({ to, children }: { to: string; children: unknown }) => h('a', { href: to }, children as never),
      renderIcon: () => null,
      hosts: { basket: () => h('button', { className: 'app-basket', type: 'button' }, 'Basket') },
    } as unknown as import('../../src/react.js').SkinRuntime;
    const fell = { ever: false };
    (window as unknown as { __fell: typeof fell }).__fell = fell;
    const own = () => {
      fell.ever = true;
      return null;
    };
    const Own = () => (own(), h('p', { id: 'own' }, 'own footer'));
    createRoot(document.getElementById('root')!).render(h(kit.SkinProvider, { runtime, viewKey: 'home' }, h(kit.SkinSlot, { name: 'footer', props: {}, fallback: h(Own) })));
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
}

const slotDrawn = (page: Page) => page.evaluate(() => document.querySelector('[data-kit-slot="footer"]') !== null);
const everFell = (page: Page) => page.evaluate(() => (window as unknown as { __fell: { ever: boolean } }).__fell.ever);

for (const ground of ['oklch(0.2 0 0)', 'lab(15 0 0)', 'color(srgb 0.1 0.1 0.12)', 'color-mix(in oklch, black 85%, white)']) {
  test(`light words on a dark ground in ${ground.split('(')[0] ?? ground} keep the slot`, async ({}, info) => {
    const { page, close } = await open(browserOf(info), `:root { --ground: ${ground}; --words: oklch(0.97 0 0); }`);
    try {
      await drawFooter(page);
      expect(await slotDrawn(page)).toBe(true);
      expect(await everFell(page)).toBe(false);
      const read = await page.evaluate(async () => {
        const reads = (await import('/reads.js' as string)) as typeof import('../../src/reads.js');
        return reads.groundOf(document.querySelector('.sk-footer-wrap')!);
      });
      expect(read, 'the ground is read as dark, not taken as white').not.toBeNull();
      for (const channel of read!) expect(channel).toBeLessThan(60);
    } finally {
      await close();
    }
  });
}

for (const [ground, words] of [['#ffffff', 'oklch(0.97 0 0)'], ['oklch(0.2 0 0)', 'oklch(0.25 0 0)']] as const) {
  test(`words that can't be read (${words} on ${ground}) still drop the slot, through a theme switch and back`, async ({}, info) => {
    const { page, close } = await open(browserOf(info), `:root { --ground: ${ground}; --words: ${words}; } :root[data-theme="dark"] { --ground: oklch(0.15 0 0); --words: oklch(0.2 0 0); }`);
    try {
      await drawFooter(page);
      expect(await slotDrawn(page)).toBe(false);
      expect(await page.locator('#own').count()).toBe(1);
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await page.waitForTimeout(300);
      await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
      await page.waitForTimeout(300);
      expect(await slotDrawn(page)).toBe(false);
      expect(await page.locator('#own').count()).toBe(1);
    } finally {
      await close();
    }
  });
}

test('a theme switch that passes through unreadable mid-transition, with a scroll lock halfway, keeps the slot', async ({}, info) => {
  const { page, close } = await open(
    browserOf(info),
    `:root[data-theme="dark"] { --ground: oklch(0.2 0 0); --words: oklch(0.97 0 0); }
     .sk-footer-wrap { transition: background-color 600ms linear; }
     .app-basket { transition: color 600ms linear; }`,
  );
  try {
    await drawFooter(page);
    expect(await slotDrawn(page)).toBe(true);
    const halfway = await page.evaluate(async () => {
      const reads = (await import('/reads.js' as string)) as typeof import('../../src/reads.js');
      document.documentElement.setAttribute('data-theme', 'dark');
      await new Promise((resolve) => setTimeout(resolve, 300));
      // Halfway both colours are a middle grey: a reading now can't pass.
      const frame = document.querySelector('[data-kit-slot="footer"]')!;
      const reading = reads.hostReadable(frame.querySelector<HTMLElement>('[data-kit-host="basket"]')!, frame.getBoundingClientRect());
      // A drawer's scroll lock lands mid-transition.
      document.documentElement.style.overflow = 'hidden';
      return reading;
    });
    expect(halfway, 'the halfway reading is unreadable, so the check is exercised').toBe(false);
    await page.waitForTimeout(1200);
    expect(await slotDrawn(page)).toBe(true);
    expect(await everFell(page)).toBe(false);
  } finally {
    await close();
  }
});

test('a drawer’s overlay over the slot drops it, and closing the drawer brings it back', async ({}, info) => {
  const { page, close } = await open(browserOf(info), '.overlay { position: fixed; inset: 0; background: rgb(0 0 0 / 0.6); }');
  try {
    await drawFooter(page);
    expect(await slotDrawn(page)).toBe(true);
    await page.evaluate(() => {
      const overlay = document.createElement('div');
      overlay.className = 'overlay';
      document.body.append(overlay);
      document.documentElement.setAttribute('data-drawer', 'open');
    });
    await expect.poll(() => slotDrawn(page), { timeout: 3000 }).toBe(false);
    await page.evaluate(() => {
      document.querySelector('.overlay')!.remove();
      document.documentElement.removeAttribute('data-drawer');
    });
    await expect.poll(() => slotDrawn(page), { timeout: 3000 }).toBe(true);
    expect(await page.locator('#own').count()).toBe(0);
  } finally {
    await close();
  }
});
