// SPDX-License-Identifier: MIT
/**
 * The drawn half of a skin's review, on the preview server: each customer page
 * opened in Chromium, phone and desktop, light and dark; the kit's rendered
 * review run on each (`reviewRendered`), and a shot of each kept when asked.
 *
 * Playwright is not one of Adminium's own dependencies: an author who wants
 * the drawn review installs it (`npm i -D playwright && npx playwright install
 * chromium`), and the catalog's review CI has it.
 *
 * It also opens the customer side wearing one of the app's built-in looks
 * ({@link openPageWearing}), for `adminium skin new <app> --from <look>` to
 * read its colours and faces.
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { reviewRendered, type HostStandIns, type ReadPage, type ReviewFinding, type ReviewPage } from '@adminium/skin-kit/testing';

import type { ReleasedApp } from './released-app.js';

export interface LookPageOptions {
  app: ReleasedApp;
  /** The look's id, one of the contract's `looks`. */
  look: string;
  /** It is the app's own look (the first the contract lists), which a page may wear unmarked. */
  own?: boolean;
  /** A folder of add-on packages the app needs. */
  addOnsDir?: string;
  onStep?: (text: string) => void;
}

/** Opens a released app's customer home wearing a built-in look (`look-page.ts`); the CLI's tests stand in for it. */
export type OpenLookPage = (opts: LookPageOptions) => Promise<{ page: ReadPage; close: () => Promise<void> }>;

export interface SkinPagesOptions {
  customerUrl: string;
  /** The hosts that stand in for each other (the contract's `requiredHosts`), for the review. */
  standIns?: HostStandIns;
  /** Paths under the customer side ('' is its home). */
  paths: readonly string[];
  review: boolean;
  shots: string | null;
}

export interface SkinPagesResult {
  findings: ReviewFinding[];
  shots: { name: string; png: Buffer }[];
}

const VIEWS = [
  { name: 'desktop', viewport: { width: 1280, height: 900 } },
  { name: 'phone', viewport: { width: 390, height: 844 } },
] as const;

interface Browserish {
  newContext(options: { viewport: { width: number; height: number }; colorScheme: 'light' | 'dark'; deviceScaleFactor?: number; bypassCSP?: boolean }): Promise<{
    newPage(): Promise<ReviewPage & { goto(url: string, o?: { waitUntil?: string; timeout?: number }): Promise<unknown>; waitForSelector(s: string, o?: { timeout?: number }): Promise<unknown>; waitForLoadState(state: 'networkidle', o?: { timeout?: number }): Promise<unknown>; screenshot(o: { fullPage?: boolean }): Promise<Buffer>; evaluate(script: string): Promise<unknown> }>;
    close(): Promise<void>;
  }>;
  close(): Promise<void>;
}

async function chromium(): Promise<{ launch(o?: { args?: string[] }): Promise<Browserish> }> {
  // Adminium's own install first, then the folder the command runs in (an author's project holds it there).
  const fromCwd = createRequire(join(process.cwd(), 'package.json'));
  for (const name of ['playwright', '@playwright/test']) {
    for (const load of [() => import(name), () => import(pathToFileURL(fromCwd.resolve(name)).href)]) {
      try {
        type Mod = { chromium?: { launch(o?: { args?: string[] }): Promise<Browserish> } };
        const mod = (await load()) as Mod & { default?: Mod };
        const found = mod.chromium ?? mod.default?.chromium;
        if (found !== undefined) return found;
      } catch {
        // try the next
      }
    }
  }
  throw new Error('The drawn review needs Playwright: npm i -D playwright && npx playwright install chromium');
}

const slug = (path: string): string => (path === '' ? 'home' : path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60));

/**
 * Open a page and wait until it loads, then for its network to go quiet, for a while at most: a shop that
 * keeps a live connection open (its updates) never goes quiet, and is drawn all the same.
 */
async function openQuietly(page: { goto(url: string, o?: { waitUntil?: string; timeout?: number }): Promise<unknown>; waitForLoadState(state: 'networkidle', o?: { timeout?: number }): Promise<unknown> }, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'load', timeout: 45_000 });
  await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
}

/** Down the page and back up: a picture further down loads only once it comes near, and is an empty frame in a shot until then. */
const WALK_DOWN = `(async () => {
  for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) {
    scrollTo({ top: y, behavior: 'instant' });
    await new Promise((done) => setTimeout(done, 120));
  }
  scrollTo({ top: 0, behavior: 'instant' });
  await Promise.race([Promise.all([...document.images].map((img) => img.decode().catch(() => undefined))), new Promise((done) => setTimeout(done, 5000))]);
})()`;

/** Open each page wearing the skin, review it and shoot it. */
export async function runSkinPages(opts: SkinPagesOptions): Promise<SkinPagesResult> {
  // No address but the loopback is reached: a skin's CSS can't call out, and neither can the review.
  const browser = await (await chromium()).launch({ args: ['--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>;127.0.0.1;localhost'] });
  const findings: ReviewFinding[] = [];
  const shots: SkinPagesResult['shots'] = [];
  try {
    for (const view of VIEWS) {
      for (const scheme of ['light', 'dark'] as const) {
        // The review's own scripts go in beside the shop's: its CSP is the shop's, not the reviewer's.
        const context = await browser.newContext({ viewport: view.viewport, colorScheme: scheme, bypassCSP: true });
        try {
          const page = await context.newPage();
          for (const path of opts.paths) {
            await openQuietly(page, `${opts.customerUrl}${path}`);
            try {
              await page.waitForSelector('html[data-kit-skin]', { timeout: 10_000 });
            } catch {
              findings.push({ level: 'must-fix', code: 'skin-not-worn', where: `${opts.customerUrl}${path}`, words: 'the page drew its own look: the server refused the skin (run adminium skin check)' });
              continue;
            }
            if (opts.review && view.name === 'desktop') {
              const reviewed = await reviewRendered(page, { profile: 'catalog', axe: scheme === 'light', ...(opts.standIns === undefined ? {} : { standIns: opts.standIns }) });
              for (const f of reviewed.findings) findings.push({ ...f, where: `${scheme} › ${f.where}` });
            }
            if (opts.shots !== null) {
              await page.evaluate(WALK_DOWN);
              shots.push({ name: `${slug(path)}-${view.name}-${scheme}.png`, png: await page.screenshot({ fullPage: true }) });
            }
          }
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  return { findings, shots };
}

/**
 * The customer side's home in Chromium (desktop, light), once the app says it
 * wears the built-in look `look` (`data-look`, or `data-skin`, on `<html>`).
 * Throws when it never does: a release that doesn't read `look` from its
 * config draws its default look, and a copy of that is not what was asked for.
 */
export async function openPageWearing(customerUrl: string, look: string, opts: { own?: boolean } = {}): Promise<{ page: ReadPage; close: () => Promise<void> }> {
  const browser = await (await chromium()).launch({ args: ['--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>;127.0.0.1;localhost'] });
  try {
    const context = await browser.newContext({ viewport: VIEWS[0].viewport, colorScheme: 'light', bypassCSP: true });
    const page = await context.newPage();
    await openQuietly(page, customerUrl);
    try {
      await page.waitForSelector(`html[data-look="${look}"], html[data-skin="${look}"]`, { timeout: 10_000 });
    } catch {
      // The app's own look (the first it lists) may leave the page unmarked: no other look is worn then.
      const unmarked = opts.own === true && (await page.evaluate(() => !document.documentElement.hasAttribute('data-look') && !document.documentElement.hasAttribute('data-skin'), undefined));
      if (unmarked) return { page, close: () => browser.close() };
      throw new Error(`The shop never said it wears "${look}" (data-look on <html>): this release may not take a look from its config yet. Nothing was written.`);
    }
    return { page, close: () => browser.close() };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
