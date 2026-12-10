// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A VERSION 1 LANDING PAGE ON A SERVER WITH SITES (the default since 0.3.96),
 * against a real server (`landingWorld.ts` with `sites: true`): the pages door
 * converts the page to the site format and the `/x/` bundle draws it with the
 * site renderer, in the look version 1 had (`site-look.css`):
 *
 *  - the page's words, one `h1`, one main landmark, no version 1 renderer;
 *  - the shell's column (960px less a `max(16px, 4cqi)` gutter each side),
 *    lined up under the header, at 1280 and 390, nothing wider than the window;
 *  - the house face, not the system's;
 *  - a feature's icon; questions with a rule above each and a chevron, no
 *    disclosure triangle;
 *  - axe (WCAG 2.2 AA and best practice), light and on a phone;
 *  - every call under `/x/`, and its policy refusing nothing (`xPolicy.ts`).
 *
 * With `E2E_SHOTS` set to a folder, the page is saved there at both widths.
 */
import { join } from 'node:path';

import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { SERVER, startLandingWorld, type LandingWorld } from './landingWorld.js';
import { watchXPolicy, type XPolicyWatch } from './xPolicy.js';

const SHOTS = process.env['E2E_SHOTS'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const fresh = { storageState: { cookies: [], origins: [] } };
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

let world: LandingWorld;
let watch: XPolicyWatch;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  world = await startLandingWorld({ sites: true });
});

test.afterAll(async () => {
  await world?.close();
});

test.beforeEach(({ page }) => {
  watch = watchXPolicy(page);
});

test.afterEach(() => {
  expect(watch.outside()).toEqual([]);
  expect(watch.refused()).toEqual([]);
});

async function open(page: Page, slug: string): Promise<void> {
  await page.goto(`${SERVER}/x/pages/${slug}`);
  await expect(page.locator('.site-root.xp-site')).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

test.describe('a version 1 page, converted, for a stranger', () => {
  for (const viewport of [DESKTOP, PHONE]) {
    test(`is drawn by the site renderer in version 1's look, at ${String(viewport.width)}`, async ({ browser }) => {
      const context = await browser.newContext({ ...fresh, viewport });
      const page = await context.newPage();
      watch = watchXPolicy(page);
      await open(page, 'acoustic-booths');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acoustic booths for open offices');
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.locator('.lp')).toHaveCount(0);
      await expect(page.getByRole('img', { name: 'Two grey acoustic booths in an open office' })).toBeVisible();
      await expect(page.locator('.site-icon svg')).toHaveCount(3);
      const drawn = await page.evaluate(() => {
        const root = document.querySelector('.site-root')!;
        const inner = root.querySelector('.site-main .site-section-inner')!.getBoundingClientRect();
        const box = root.getBoundingClientRect();
        const header = document.querySelector('.x-header-inner')!.firstElementChild!.getBoundingClientRect();
        const question = document.querySelector('.site-disclosure')!;
        const summary = question.querySelector('summary')!;
        return {
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          root: { left: box.left, width: box.width },
          inner: { left: inner.left, width: inner.width },
          header: header.left,
          face: getComputedStyle(document.querySelector('h1')!).fontFamily,
          rule: getComputedStyle(question).borderTopWidth,
          marker: getComputedStyle(summary).display,
          chevron: getComputedStyle(summary, '::after').content,
        };
      });
      expect(drawn.sideways, 'the page scrolls sideways').toBeLessThanOrEqual(0);
      // The column version 1 drew: 960px less its gutter on each side, centred.
      const gutter = Math.max(16, 0.04 * drawn.root.width);
      const column = Math.min(960, drawn.root.width);
      expect(Math.abs(drawn.inner.width - (column - 2 * gutter))).toBeLessThanOrEqual(2);
      expect(Math.abs(drawn.inner.left - (drawn.root.left + (drawn.root.width - column) / 2 + gutter))).toBeLessThanOrEqual(2);
      // Under the header's business mark, as version 1 was (never the site renderer's wider 72rem).
      expect(drawn.inner.left - drawn.header).toBeGreaterThanOrEqual(0);
      expect(drawn.inner.left - drawn.header).toBeLessThanOrEqual(24);
      expect(drawn.face).toContain('Manrope');
      // Questions: a rule above, a chevron after, no triangle.
      expect(drawn.rule).toBe('1px');
      expect(drawn.marker).toBe('flex');
      expect(drawn.chevron).toBe('""');
      // With `E2E_SHOTS` set to a folder, the page is saved there, beside the version 1 spec's boards.
      if (SHOTS !== undefined && SHOTS !== '') await page.screenshot({ path: join(SHOTS, `converted-${String(viewport.width)}.png`), fullPage: true });
      await context.close();
    });
  }

  test('passes axe: light at 1280, and a phone', async ({ browser }) => {
    const failures: string[] = [];
    for (const viewport of [DESKTOP, PHONE]) {
      const context = await browser.newContext({ ...fresh, viewport });
      const page = await context.newPage();
      watch = watchXPolicy(page);
      await open(page, 'acoustic-booths');
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(results.passes.length, 'axe examined nothing').toBeGreaterThan(0);
      for (const v of results.violations) failures.push(`${String(viewport.width)}: ${String(v.impact)}: ${v.id} — ${v.help}\n${v.nodes.slice(0, 3).map((n) => `    ${n.target.join(' ')}  ${n.html.slice(0, 160)}`).join('\n')}`);
      await context.close();
    }
    expect(failures, failures.join('\n\n')).toEqual([]);
  });
});
