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

test('kit 1.2: a token-only pattern and a softened box are kept', async ({}, info) => {
  const css = '.dots{background-image:radial-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--accent) 12%, var(--bg)), var(--bg));background-size:12px 12px;background-repeat:repeat;opacity:.8}';
  const { dropped, sheetText } = await filterInBrowser({ header: css }, context, browserOf(info));
  expect(dropped, JSON.stringify(dropped, null, 1)).toEqual([]);
  expect(sheetText).toContain('radial-gradient(');
  expect(sheetText).toContain('color-mix(');
  expect(sheetText).toMatch(/opacity: 0\.8/);
});

test('a container or media width in rem or em is kept, written in pixels', async ({}, info) => {
  const css = '@container shop (max-width: 40rem){.bar{padding-block:8px}}@container shop (min-width: 64em) and (max-width: 90rem){.bar{gap:12px}}@media (max-width: 48rem){.bar{gap:4px}}.bar{scroll-margin-block-start:64px}';
  const { dropped, sheetText } = await filterInBrowser({ header: css }, context, browserOf(info));
  expect(dropped, JSON.stringify(dropped, null, 1)).toEqual([]);
  expect(sheetText).toMatch(/@container shop \(max-width: 640px\)/);
  expect(sheetText).toMatch(/@container shop \(min-width: 1024px\) and \(max-width: 1440px\)/);
  expect(sheetText).toMatch(/@media \(max-width: 768px\)/);
  expect(sheetText).toContain('scroll-margin-block-start');
});

test('what a skin may not write is left out, each with what to write instead', async ({}, info) => {
  const css = '.a{box-shadow:0 0 0 3px var(--accent)}.b:visited{color:var(--fg)}.c:lang(ar){margin-inline-start:4px}.d{clip-path:circle(50%)}.e{background:linear-gradient(var(--accent),var(--bg));color:var(--fg)}';
  const { dropped } = await filterInBrowser({ header: css }, context, browserOf(info));
  const reasons = dropped.map((d) => d.reason).join('\n');
  expect(reasons).toContain('a focus ring is the kit\'s own');
  expect(reasons).toContain(':visited is never kept');
  expect(reasons).toContain('write logical properties');
  expect(reasons).toContain('clip-path is not kept');
  expect(reasons).toContain('a gradient goes in background-image');
});

for (const attack of HOSTILE_CSS) {
  test(`T08b: ${attack.name}`, async ({}, info) => {
    const { sheetText } = await filterInBrowser({ header: attack.css }, context, browserOf(info));
    const skinPart = sheetText.slice(sheetText.indexOf('@layer skin'));
    for (const text of attack.mustNotKeep) expect(skinPart, `kept "${text}"`).not.toContain(text);
  });
}
