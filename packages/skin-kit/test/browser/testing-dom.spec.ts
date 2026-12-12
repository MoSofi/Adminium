// SPDX-License-Identifier: MIT
/**
 * The kit's DOM checks as one browser file (`testing/dom.iife.js`), added to a
 * page the way an app with no DOM library of its own adds it, and called in
 * the page. Built first: it loads `dist/`.
 */
import { fileURLToPath } from 'node:url';
import { chromium, expect, firefox, test, webkit } from '@playwright/test';

type BrowserName = 'chromium' | 'webkit' | 'firefox';
const LAUNCH = { chromium, webkit, firefox } as const;
const IIFE = fileURLToPath(new URL('../../dist/testing-dom.iife.js', import.meta.url));

declare const AdminiumSkinKitDom: {
  contractButtonProblems(root: ParentNode): string[];
  sameFace(a: string, b: string): boolean;
};

test('runs the contract button check and compares faces inside the page', async ({}, info) => {
  const browser = await LAUNCH[(info.project.metadata['browser'] as BrowserName | undefined) ?? 'chromium'].launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<style>:root { --app-font-text: "Inter", system-ui } p { font-family: var(--app-font-text) }</style>
      <main><p>Words</p><button class="kit-contract" data-kit-contract>Order and pay</button>
      <div data-kit-slot="footer"><button class="kit-contract sk-footer-btn" data-kit-contract>Order and pay</button></div></main>`);
    await page.addScriptTag({ path: IIFE });
    const problems = await page.evaluate(() => AdminiumSkinKitDom.contractButtonProblems(document.body));
    expect(problems).toEqual(['"Order and pay": a contract button is drawn inside a slot', '"Order and pay": a contract button carries a skin class']);
    const same = await page.evaluate(() => AdminiumSkinKitDom.sameFace(getComputedStyle(document.querySelector('p')!).fontFamily, getComputedStyle(document.documentElement).getPropertyValue('--app-font-text')));
    expect(same).toBe(true);
  } finally {
    await browser.close();
  }
});
