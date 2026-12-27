// SPDX-License-Identifier: MIT
/**
 * Studio on a small phone, 360 pixels wide: the page of the installed apps and
 * its update window, and the page of the document mappings.
 *
 * An app is put on the server as an operator would upload it, installed, and
 * a newer version of it uploaded, so the page has a row with an update and the
 * update window has a check to show. Nothing may be wider than the screen:
 * not the page, and not a control standing past its edge, which a page that
 * hides what sticks out would cut off without a scroll bar to say so.
 */
import { expect, test, type Browser, type Page } from '@playwright/test';

import { bundleOf } from './appBundle.js';
import { storageStatePath } from './constants.js';
import { seededConnectionId, signIn } from './helpers.js';
import { textIn } from './localeText.js';

test.describe.configure({ mode: 'serial' });

const APP = 'e2e-phone';
const NAME = 'E2E Phone Bookings and Repairs';
const WIDTH = 360;
const tx = textIn('en-US');

const manifest = (version: string, more: string[] = []) => ({
  kind: 'app',
  manifestVersion: 1,
  key: APP,
  name: NAME,
  version,
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'mft.e2e-phone.desc', fallback: 'A repair desk with a long name.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.18' },
  requiredSchema: {
    prefixed: true,
    tables: ['jobs', ...more].map((ref) => ({ ref, columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'body', type: 'text', maxLength: 120, nullable: true }] })),
  },
  pages: [{ ref: 'e2e-phone-jobs', template: 'page-crud', title: { key: 'mft.e2e-phone.jobs', fallback: 'Jobs' }, nav: { group: 'library', icon: 'list', order: 14 }, bindings: { rows: 'jobs' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
});

async function upload(page: Page, version: string, more: string[] = []): Promise<void> {
  const bundle = bundleOf({
    'package.json': JSON.stringify({ name: `@adminium-apps/${APP}`, version }),
    'manifest.json': JSON.stringify(manifest(version, more)),
    'staff/index.html': '<!doctype html><html><body data-app="e2e-phone-staff"></body></html>',
  });
  const reply = await page.request.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, { headers: { 'content-type': 'application/octet-stream' }, data: bundle.buffer });
  expect(reply.ok(), await reply.text()).toBe(true);
}

const remove = (page: Page) => page.request.delete(`/api/v1/apps/${APP}`, { data: { dropTables: true, confirmKey: APP } }).catch(() => undefined);

/** A page as a phone shows it: one wider than the screen is zoomed out, and what is fixed to the screen is then as wide as the page. */
async function phone(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ storageState: storageStatePath(), viewport: { width: WIDTH, height: 740 }, isMobile: true, hasTouch: true });
  return context.newPage();
}

/** What stands past either edge of the screen, by its words; what scrolls inside a frame of its own is reached by scrolling it. */
const pastTheEdge = (page: Page, within = 'body'): Promise<string[]> =>
  page.evaluate(
    ({ width, within: root }) => {
      const out: string[] = [];
      const scrolls = (el: Element): boolean => {
        for (let at: Element | null = el.parentElement; at !== null && at !== document.body; at = at.parentElement) if (['auto', 'scroll'].includes(getComputedStyle(at).overflowX) && at.scrollWidth > at.clientWidth) return at.getBoundingClientRect().right <= width + 1;
        return false;
      };
      for (const el of document.querySelectorAll(`${root} *`)) {
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        // Drawn for a screen reader, or not at all.
        if (box.width <= 1 || box.height <= 1 || style.visibility === 'hidden' || el.closest('[aria-hidden="true"], svg, [inert]') !== null) continue;
        if ((box.right > width + 1 || box.left < -1) && box.left < 4 * width && !scrolls(el)) out.push(`${el.tagName.toLowerCase()} ${String(Math.round(box.left))}..${String(Math.round(box.right))} "${(el.textContent ?? '').trim().slice(0, 40)}"`);
      }
      return out;
    },
    { width: WIDTH, within },
  );

test.describe('Studio on a phone', () => {
  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    await signIn(page);
    // A run that stopped part way leaves nothing to trip on.
    await remove(page);
    await upload(page, '1.0.0');
    const connectionId = await seededConnectionId(page);
    const made = await page.request.post('/api/v1/apps/install', { data: { key: APP, version: '1.0.0', connectionId } });
    expect(made.ok(), await made.text()).toBe(true);
    await upload(page, '1.1.0', ['parts', 'visits']);
    await page.close();
  });

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage();
    await signIn(page);
    await remove(page);
    await page.close();
  });

  test('the installed apps and their update window stay inside the screen', async ({ browser }) => {
    const page = await phone(browser);
    await page.goto('/studio/apps');
    const row = page.getByTestId('installed-app-row').filter({ hasText: NAME });
    await expect(row).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect.soft(await pastTheEdge(page)).toEqual([]);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(WIDTH);

    await row.getByRole('button', { name: /^Update/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('parts', { exact: false }).first()).toBeVisible();
    expect.soft(await pastTheEdge(page, '[role="dialog"]')).toEqual([]);
    const box = (await dialog.boundingBox())!;
    expect.soft(box.x).toBeGreaterThanOrEqual(0);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(WIDTH);
    // Its buttons are on the screen, not under its lower edge.
    for (const button of await dialog.getByRole('button').all()) {
      if (!(await button.isVisible())) continue;
      const at = (await button.boundingBox())!;
      expect.soft(at.x + at.width, (await button.textContent()) ?? '').toBeLessThanOrEqual(WIDTH);
    }
    await expect.soft(dialog.getByRole('button').last()).toBeInViewport({ ratio: 1 });
    await page.context().close();
  });

  test('the document mappings page has its own name and a margin', async ({ browser }) => {
    const page = await phone(browser);
    await page.goto('/studio/documents');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(tx('studio:documents.title'));
    const words = page.getByRole('main').locator('[data-tone], p, ul').first();
    await expect(words).toBeVisible();
    const box = (await words.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(12);
    expect(box.x + box.width).toBeLessThanOrEqual(WIDTH - 12);
    expect(await pastTheEdge(page)).toEqual([]);
    await page.context().close();
  });
});
