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

export type BrowserName = 'chromium' | 'webkit' | 'firefox';

/**
 * Filter CSS in a real browser and hand back what was kept and dropped, per
 * slot. Needs `@playwright/test` (or `playwright`) and the browser installed.
 */
export async function filterInBrowser(slots: Readonly<Record<string, string>>, context: { container: string; appColors?: readonly string[] }, browserName: BrowserName = 'chromium'): Promise<{ kept: Record<string, KeptRule[]>; dropped: Dropped[]; sheetText: string }> {
  const playwright = (await import('@playwright/test').catch(() => import('playwright' as string))) as typeof import('@playwright/test');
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
        const css = (await import('/css.js' as string)) as typeof import('./css.js');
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

