// SPDX-License-Identifier: MIT
import { expect, test } from '@playwright/test';
// Built first: the filter runs in the browser from dist/.
import { reviewSkin, type BrowserName } from '../../dist/testing.js';
import { FERNLIGHT, FERNLIGHT_CSS } from '../fixtures/fernlight.js';
import { SHOP_CONTRACT } from '../fixtures/shop-contract.js';

const browserOf = (info: { project: { metadata: Record<string, unknown> } }): BrowserName => (info.project.metadata['browser'] as BrowserName | undefined) ?? 'chromium';
const enc = (s: string) => new TextEncoder().encode(s);

function pkg(extra: string) {
  const files = new Map<string, Uint8Array>();
  for (const [file, css] of Object.entries(FERNLIGHT_CSS)) files.set(file, enc(file === 'css/footer.css' ? css + extra : css));
  for (const f of ['fonts/bricolage.woff2', 'fonts/dm-sans.woff2', 'fonts/OFL.txt', 'img/studio.webp']) files.set(f, enc('x'));
  return { skin: FERNLIGHT, files };
}

test('reviewSkin reads every sheet in the browser: a drop is a must-fix in the catalog, advice for a shop', async ({}, info) => {
  const browser = browserOf(info);
  const clean = await reviewSkin(SHOP_CONTRACT, pkg(''), { profile: 'private', browsers: [browser] });
  expect(clean.cssCheckedIn).toEqual([browser]);
  expect(clean.findings.filter((f) => f.code === 'css-dropped')).toEqual([]);

  const hostile = pkg('\n.x{position:fixed;inset:0}');
  const shop = await reviewSkin(SHOP_CONTRACT, hostile, { profile: 'private', browsers: [browser] });
  const dropped = shop.findings.filter((f) => f.code === 'css-dropped');
  expect(dropped.length).toBeGreaterThan(0);
  expect(dropped.every((f) => f.level === 'should-fix' && f.where.startsWith('css/footer.css'))).toBe(true);
  const catalog = await reviewSkin(SHOP_CONTRACT, hostile, { profile: 'catalog', browsers: [browser] });
  expect(catalog.findings.filter((f) => f.code === 'css-dropped').every((f) => f.level === 'must-fix')).toBe(true);
});
