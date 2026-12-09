// SPDX-License-Identifier: MIT
/**
 * THE CSS FILTER IN A REAL BROWSER, driven from Node through Playwright: a
 * package's sheets read the way a shopper's browser reads them.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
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
/** Playwright, by name (the caller's: a peer the kit never installs), with its version; null when there is none. */
async function playwrightOf(): Promise<{ playwright: typeof import('@playwright/test'); version: string } | null> {
  const require = createRequire(import.meta.url);
  for (const name of PLAYWRIGHT_NAMES) {
    try {
      const playwright = (await import(name)) as typeof import('@playwright/test');
      let version = '';
      try {
        version = String((require(`${name}/package.json`) as { version?: unknown }).version ?? '');
      } catch {
        // its version unread: the install line names none
      }
      return { playwright, version };
    } catch {
      // the next name
    }
  }
  return null;
}

const BROWSER_WORDS: Readonly<Record<BrowserName, string>> = { chromium: 'Chromium', webkit: 'WebKit', firefox: 'Firefox' };

/**
 * Why a browser can't read CSS here, in words that say exactly what to
 * install (the build folder Playwright looks for, and its version); null
 * when it can.
 */
export async function browserMissing(browserName: BrowserName): Promise<string | null> {
  const found = await playwrightOf();
  if (found === null) return 'Reading CSS in a browser needs Playwright: install it beside Adminium (npm install --no-save @playwright/test), then its browsers (npx playwright install chromium webkit).';
  let path = '';
  try {
    path = found.playwright[browserName].executablePath();
  } catch {
    path = '';
  }
  if (path !== '' && existsSync(path)) return null;
  const build = /((?:chromium|chromium_headless_shell|webkit|firefox)-\d+)/.exec(path)?.[1];
  const at = found.version === '' ? '' : `@${found.version}`;
  return `${BROWSER_WORDS[browserName]} is not installed for Playwright${found.version === '' ? '' : ` ${found.version}`}${build === undefined ? '' : ` (it looks for ${build})`}: run  npx playwright${at} install ${browserName}`;
}

/** The browsers among `names` that can read CSS here now. */
export async function browsersAvailable(names: readonly BrowserName[]): Promise<BrowserName[]> {
  const out: BrowserName[] = [];
  for (const name of names) if ((await browserMissing(name)) === null) out.push(name);
  return out;
}

export async function filterInBrowser(slots: Readonly<Record<string, string>>, context: { container: string; appColors?: readonly string[] }, browserName: BrowserName = 'chromium'): Promise<{ kept: Record<string, KeptRule[]>; dropped: Dropped[]; sheetText: string }> {
  const found = await playwrightOf();
  const missing = await browserMissing(browserName);
  if (found === null || missing !== null) throw new Error(missing ?? 'Reading CSS in a browser needs Playwright.');
  const browser = await found.playwright[browserName].launch();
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

