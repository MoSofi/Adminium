// SPDX-License-Identifier: MIT
/**
 * A RECORD WITH MANY RELATED TABLES: its row of tabs scrolls by itself, and the
 * page is never wider than the window. On a phone, on a desk with more tabs
 * than fit, and right to left; a tab reached by keyboard comes into view.
 */
import { expect, test, type Page } from '@playwright/test';

import { recordPage } from './helpers.js';

const row = (page: Page) => recordPage(page).getByRole('tablist').first();

async function open(page: Page, viewport: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(viewport);
  await page.goto('/p/employees/r/5');
  await expect(row(page)).toBeVisible();
  // Every tab is there: Activity is the last.
  await expect(row(page).getByRole('tab').last()).toHaveText(/Activity/);
}

/** What is wider than its place: the page itself, or a box around the row of tabs. */
const tooWide = (page: Page): Promise<string[]> =>
  row(page).evaluate((list) => {
    const wide: string[] = [];
    for (let at = list.parentElement; at !== null; at = at.parentElement) {
      if (at.scrollWidth > at.clientWidth + 1) wide.push(`${at.tagName.toLowerCase()}.${at.className}: ${String(at.scrollWidth)} in ${String(at.clientWidth)}`);
    }
    return wide;
  });

const scrolls = (page: Page): Promise<boolean> => row(page).evaluate((list) => list.scrollWidth > list.clientWidth + 1);

/** Whether a tab lies inside the row, in full. */
const inView = (page: Page, which: 'first' | 'last'): Promise<boolean> =>
  row(page).evaluate((list, at) => {
    const box = list.getBoundingClientRect();
    const tab = (at === 'first' ? list.firstElementChild! : list.lastElementChild!).getBoundingClientRect();
    return tab.left >= box.left - 1 && tab.right <= box.right + 1;
  }, which);

test('on a phone the row of tabs scrolls, the page does not, and the keyboard reaches every tab', async ({ page }) => {
  await open(page, { width: 320, height: 720 });
  // The sample's record has few related tables, and how wide their names are is the font's to say: here they do not fit.
  await page.addStyleTag({ content: '[role="tab"] { min-width: 160px; }' });
  expect(await scrolls(page)).toBe(true);
  expect(await tooWide(page)).toEqual([]);

  expect(await inView(page, 'last')).toBe(false);
  await row(page).getByRole('tab').first().focus();
  await page.keyboard.press('End');
  await expect(row(page).getByRole('tab').last()).toBeFocused();
  await expect.poll(() => inView(page, 'last')).toBe(true);
  await page.keyboard.press('Home');
  await expect.poll(() => inView(page, 'first')).toBe(true);
  expect(await tooWide(page)).toEqual([]);
});

test('on a desk with more tabs than fit, left to right and right to left', async ({ page }) => {
  await open(page, { width: 1280, height: 800 });
  // The sample database has no table this many others point at, so the tabs it has are repeated.
  await row(page).evaluate((list) => {
    const tabs = [...list.children];
    for (let n = 0; n < 6; n += 1) list.append(...tabs.map((tab) => tab.cloneNode(true)));
  });
  for (const dir of ['ltr', 'rtl'] as const) {
    await page.evaluate((way) => document.documentElement.setAttribute('dir', way), dir);
    expect(await scrolls(page), dir).toBe(true);
    expect(await tooWide(page), dir).toEqual([]);
    // The row begins at its first tab, whichever way it runs.
    expect(await inView(page, 'first'), dir).toBe(true);
  }
});
