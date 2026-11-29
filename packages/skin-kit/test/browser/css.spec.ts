// SPDX-License-Identifier: MIT
import { expect, test } from '@playwright/test';
// Built first: the filter runs in the browser from dist/.
import { filterInBrowser, HOSTILE_CSS, type BrowserName } from '../../dist/testing.js';
import { FERNLIGHT, FERNLIGHT_CSS } from '../fixtures/fernlight.js';

const browserOf = (info: { project: { metadata: Record<string, unknown> } }): BrowserName => (info.project.metadata['browser'] as BrowserName | undefined) ?? 'chromium';
const context = { container: 'shop', appColors: ['--accent-soft', '--accent-hover'] };

test('Fernlight keeps every rule it writes', async ({}, info) => {
  const slots = Object.fromEntries(Object.entries(FERNLIGHT.styles).map(([slot, file]) => [slot, FERNLIGHT_CSS[file] ?? '']));
  const { dropped, sheetText } = await filterInBrowser(slots, context, browserOf(info));
  expect(dropped, JSON.stringify(dropped, null, 1)).toEqual([]);
  // Contained, layered, and rewritten into its slots.
  expect(sheetText).toContain('@layer kit-guard, skin;');
  expect(sheetText).toContain('[data-kit-slot="header"] .sk-header-bar');
  expect(sheetText).toContain('contain: paint !important');
  expect(sheetText).toMatch(/@container shop \(max-width: 899px\)/);
  expect(sheetText).toContain('var(--border-strong)');
});

for (const attack of HOSTILE_CSS) {
  test(`T08b: ${attack.name}`, async ({}, info) => {
    const { sheetText } = await filterInBrowser({ header: attack.css }, context, browserOf(info));
    const skinPart = sheetText.slice(sheetText.indexOf('@layer skin'));
    for (const text of attack.mustNotKeep) expect(skinPart, `kept "${text}"`).not.toContain(text);
  });
}
