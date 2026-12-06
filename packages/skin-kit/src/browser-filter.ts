// SPDX-License-Identifier: MIT
/**
 * THE CSS FILTER IN A REAL BROWSER, driven from Node through Playwright: a
 * package's sheets read the way a shopper's browser reads them.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Dropped, KeptRule } from './css.js';

/** The path of the built browser module, beside this file. */
function distDir(): string {
  return dirname(fileURLToPath(import.meta.url));
}

/** Where Playwright may be found, in order. */
const PLAYWRIGHT_NAMES: readonly string[] = ['@playwright/test', 'playwright'];

export type BrowserName = 'chromium' | 'webkit' | 'firefox';

/**
 * Filter CSS in a real browser and hand back what was kept and dropped, per
 * slot. Needs `@playwright/test` (or `playwright`) and the browser installed.
 */
export async function filterInBrowser(slots: Readonly<Record<string, string>>, context: { container: string; appColors?: readonly string[] }, browserName: BrowserName = 'chromium'): Promise<{ kept: Record<string, KeptRule[]>; dropped: Dropped[]; sheetText: string }> {
  // By name: Playwright is the caller's (a peer the kit never installs), loaded only when a check asks for a browser.
  let playwright: typeof import('@playwright/test') | null = null;
  for (const name of PLAYWRIGHT_NAMES) {
    try {
      playwright = (await import(name)) as typeof import('@playwright/test');
      break;
    } catch {
      // the next name
    }
  }
  if (playwright === null) throw new Error('Reading CSS in a browser needs Playwright (@playwright/test or playwright).');
  const browser = await playwright[browserName].launch();
  try {
    const page = await browser.newPage();
    const root = distDir();
    await page.route('http://kit.test/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>kit</title>' });
      const file = join(root, path.replace(/^\//, ''));
      if (!file.startsWith(root)) return route.abort();
      try {
        return route.fulfill({ contentType: 'text/javascript', body: readFileSync(file, 'utf8') });
      } catch {
        return route.fulfill({ status: 404, body: '' });
      }
    });
    await page.goto('http://kit.test/');
    return await page.evaluate(
      async ({ slots: input, ctx }) => {
        // The kit's own filter, served to this page by the route above (a browser import, not Node's).
        const filterModule = '/css.js';
        const css = (await import(filterModule)) as typeof import('./css.js');
        const kept: Record<string, KeptRule[]> = {};
        const dropped: Dropped[] = [];
        for (const [slot, text] of Object.entries(input)) {
          const result = css.filterSlotCss(slot, text, ctx);
          kept[slot] = result.rules;
          dropped.push(...result.dropped);
        }
        const built = css.buildSheet(Object.values(kept).flat());
        dropped.push(...built.dropped);
        const sheetText = Array.from(built.sheet.cssRules).map((r) => r.cssText).join('\n');
        return { kept, dropped, sheetText };
      },
      { slots, ctx: { container: context.container, appColors: [...(context.appColors ?? [])] } },
    );
  } finally {
    await browser.close();
  }
}

