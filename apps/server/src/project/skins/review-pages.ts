// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The drawn half of a skin's review, on the preview server: each customer page
 * opened in Chromium, phone and desktop, light and dark; the kit's rendered
 * review run on each (`reviewRendered`), and a shot of each kept when asked.
 *
 * Playwright is not one of Adminium's own dependencies: an author who wants
 * the drawn review installs it (`npm i -D playwright && npx playwright install
 * chromium`), and the catalog's review CI has it.
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { reviewRendered, type ReviewFinding, type ReviewPage } from '@adminium/skin-kit/testing';

export interface SkinPagesOptions {
  customerUrl: string;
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
    newPage(): Promise<ReviewPage & { goto(url: string, o?: { waitUntil?: string; timeout?: number }): Promise<unknown>; waitForSelector(s: string, o?: { timeout?: number }): Promise<unknown>; screenshot(o: { fullPage?: boolean }): Promise<Buffer> }>;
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
            await page.goto(`${opts.customerUrl}${path}`, { waitUntil: 'networkidle', timeout: 45_000 });
            try {
              await page.waitForSelector('html[data-kit-skin]', { timeout: 10_000 });
            } catch {
              findings.push({ level: 'must-fix', code: 'skin-not-worn', where: `${opts.customerUrl}${path}`, words: 'the page drew its own look: the server refused the skin (run adminium skin check)' });
              continue;
            }
            if (opts.review && view.name === 'desktop') {
              const reviewed = await reviewRendered(page, { profile: 'catalog', axe: scheme === 'light' });
              for (const f of reviewed.findings) findings.push({ ...f, where: `${scheme} › ${f.where}` });
            }
            if (opts.shots !== null) shots.push({ name: `${slug(path)}-${view.name}-${scheme}.png`, png: await page.screenshot({ fullPage: true }) });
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
