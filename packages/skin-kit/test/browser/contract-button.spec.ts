// SPDX-License-Identifier: MIT
/**
 * The contract button in a real browser, pressed from the keyboard:
 *   - while a press is under way it keeps focus (a natively disabled button
 *     drops it to the page in Chromium), says it is busy, and takes no second
 *     press; when the press fails, focus is still on it;
 *   - while unavailable it stays in the tab order, is announced as
 *     unavailable with the app's reason as its description, and neither
 *     Enter nor Space presses it or sends its form;
 *   - its icon is no part of its name.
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
const CSS = readFileSync(join(DIST, 'contract.css'), 'utf8');

async function open(name: BrowserName): Promise<{ page: Page; close: () => Promise<void> }> {
  const browser = await LAUNCH[name].launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.route('http://kit.test/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><title>kit</title>${importMap()}<script src="/vendor/react.js"></script><style>${CSS}</style></head><body><div id="root"></div></body></html>` });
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

/**
 * A checkout: a field before the button, then the button in its form. A press
 * runs `window.__finish` later (true: done, false: failed); `window.__state`
 * counts presses and sent forms. `unavailable` starts it unavailable.
 */
async function drawCheckout(page: Page, unavailable: boolean): Promise<void> {
  await page.evaluate(async (startUnavailable) => {
    const React = (await import('react' as string)) as typeof import('react');
    const { createRoot } = (await import('react-dom/client' as string)) as typeof import('react-dom/client');
    const kit = (await import('/react.js' as string)) as typeof import('../../src/react.js');
    const h = React.createElement;
    const state = { presses: 0, sent: 0 };
    const w = window as unknown as { __state: typeof state; __finish?: (ok: boolean) => void; __available?: () => void };
    w.__state = state;
    function Checkout() {
      const [busy, setBusy] = React.useState(false);
      const [off, setOff] = React.useState(startUnavailable);
      w.__available = () => setOff(false);
      const press = () => {
        state.presses += 1;
        setBusy(true);
        w.__finish = () => setBusy(false);
      };
      return h(
        'form',
        { onSubmit: (event: { preventDefault: () => void }) => { event.preventDefault(); state.sent += 1; } },
        h('input', { id: 'name', 'aria-label': 'Name' }),
        h('p', { id: 'why' }, 'Add your artwork first.'),
        h(kit.ContractButton, { type: 'button', busy, unavailable: off, reasonId: 'why', onClick: press, id: 'pay', icon: h('span', null, '+') }, 'Order and pay'),
        h('button', { type: 'submit', id: 'after' }, 'Later'),
      );
    }
    createRoot(document.getElementById('root')!).render(h(Checkout));
    await new Promise((resolve) => setTimeout(resolve, 50));
  }, unavailable);
}

const state = (page: Page) => page.evaluate(() => (window as unknown as { __state: { presses: number; sent: number } }).__state);

test('keeps focus while a press is under way and after it fails, and takes no second press', async ({}, info) => {
  const { page, close } = await open(browserOf(info));
  try {
    await drawCheckout(page, false);
    const pay = page.locator('#pay');
    await expect(pay).toHaveAccessibleName('Order and pay');
    await page.focus('#name');
    await page.keyboard.press('Tab');
    await expect(pay).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(pay).toHaveAttribute('aria-busy', 'true');
    await expect(pay).toBeDisabled();
    await expect(pay).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await pay.click({ force: true });
    expect(await state(page)).toEqual({ presses: 1, sent: 0 });
    // The press fails: the button is pressable again, and focus never left it.
    await page.evaluate(() => (window as unknown as { __finish: (ok: boolean) => void }).__finish(false));
    await expect(pay).not.toHaveAttribute('aria-busy', 'true');
    await expect(pay).toBeFocused();
    await page.keyboard.press('Enter');
    expect(await state(page)).toEqual({ presses: 2, sent: 0 });
  } finally {
    await close();
  }
});

test('stays in the tab order while unavailable, says why, and presses nothing', async ({}, info) => {
  const { page, close } = await open(browserOf(info));
  try {
    await drawCheckout(page, true);
    const pay = page.locator('#pay');
    await page.focus('#name');
    await page.keyboard.press('Tab');
    await expect(pay).toBeFocused();
    await expect(pay).toBeDisabled();
    await expect(pay).toHaveAccessibleDescription('Add your artwork first.');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await pay.click({ force: true });
    expect(await state(page)).toEqual({ presses: 0, sent: 0 });
    await expect(pay).toBeFocused();
    // Tab goes on past it, as past any button.
    await page.keyboard.press('Tab');
    await expect(page.locator('#after')).toBeFocused();
    // Once available, the reason is no longer its description, and a press is taken.
    await page.evaluate(() => (window as unknown as { __available: () => void }).__available());
    await expect(pay).toBeEnabled();
    await expect(pay).toHaveAccessibleDescription('');
    await pay.focus();
    await page.keyboard.press('Enter');
    expect(await state(page)).toEqual({ presses: 1, sent: 0 });
  } finally {
    await close();
  }
});

test('an unavailable submit button sends no form, from the button or from Enter in a field', async ({}, info) => {
  const { page, close } = await open(browserOf(info));
  try {
    await page.evaluate(async () => {
      const React = (await import('react' as string)) as typeof import('react');
      const { createRoot } = (await import('react-dom/client' as string)) as typeof import('react-dom/client');
      const kit = (await import('/react.js' as string)) as typeof import('../../src/react.js');
      const h = React.createElement;
      const state = { presses: 0, sent: 0 };
      (window as unknown as { __state: typeof state }).__state = state;
      createRoot(document.getElementById('root')!).render(
        h(
          'form',
          { onSubmit: (event: { preventDefault: () => void }) => { event.preventDefault(); state.sent += 1; } },
          h('input', { id: 'name', 'aria-label': 'Name' }),
          h(kit.ContractButton, { unavailable: true, onClick: () => { state.presses += 1; }, id: 'pay' }, 'Order and pay'),
        ),
      );
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await page.focus('#name');
    await page.keyboard.press('Enter');
    await page.locator('#pay').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    expect(await state(page)).toEqual({ presses: 0, sent: 0 });
  } finally {
    await close();
  }
});
