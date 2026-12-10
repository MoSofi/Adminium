// SPDX-License-Identifier: MIT
/**
 * A page drawn by the kit's PageView (the site format's renderer since kit
 * 1.3, a version 1 page converted first), with its stylesheet, in real browsers:
 * at phone width and wide, left to right and right to left, it scrolls no
 * way but down, holds one `h1`, and carries no script, no handler, no inline
 * style and no address that isn't the app's. A version 1 page keeps kit 1.2's
 * look: its hero the tinted panel, its questions a list of cards. Built
 * first: it loads `dist/`.
 */
import { readFileSync } from 'node:fs';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium, expect, firefox, test, webkit } from '@playwright/test';
import { PageView, type SkinLinkProps } from '../../dist/react.js';
import { SERVED_PICTURES, SERVED_STORY } from '../fixtures/our-story.js';

type BrowserName = 'chromium' | 'webkit' | 'firefox';
const browserOf = (info: { project: { metadata: Record<string, unknown> } }): BrowserName => (info.project.metadata['browser'] as BrowserName | undefined) ?? 'chromium';
const LAUNCH = { chromium, webkit, firefox } as const;

const CSS = readFileSync(new URL('../../dist/page.css', import.meta.url), 'utf8');
const TOKENS = `:root{--bg:#f6f2ea;--surface:#ffffff;--surface-3:#efe8dc;--border:#ddd3c4;--fg:#1d1a16;--fg-muted:#4f483f;--accent:#1f4b36;--accent-fg:#ffffff;--radius-card:14px;--radius-control:10px;--font-text:system-ui,sans-serif;--font-heading:Georgia,serif}body{margin:0;padding:0 16px;background:var(--bg)}`;

function html(dir: 'ltr' | 'rtl', long = false): string {
  const page = JSON.parse(JSON.stringify(SERVED_STORY)) as { language: string; blocks: Record<string, unknown>[] };
  page.language = dir === 'rtl' ? 'ar' : 'en';
  // A word with no break in it: it wraps inside the page, never pushes it sideways.
  if (long) page.blocks[1] = { id: 'started', kind: 'heading', text: 'Handmadeslatehousesignsandmugs'.repeat(3) };
  const markup = renderToStaticMarkup(
    createElement(PageView, {
      page,
      kind: 'served',
      // As the shop's `_pages/` read answers it: its language and direction from the page, pictures at their addresses.
      renderLink: (props: SkinLinkProps): ReactNode => createElement('a', { href: props.external ? props.to : `/${props.to}`, className: props.className }, props.children),
      fallback: createElement('p', null, 'not available'),
    }),
  );
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>${TOKENS}</style><style>${CSS}</style></head><body><main>${markup}</main></body></html>`;
}

for (const dir of ['ltr', 'rtl'] as const) {
  for (const width of [390, 1280]) {
    test(`a page at ${String(width)} px, ${dir}`, async ({}, info) => {
      const browser = await LAUNCH[browserOf(info)].launch();
      try {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        // Nothing the page names reaches the network.
        await page.route('**/*', (route) => route.abort());
        await page.setContent(html(dir, true), { waitUntil: 'load' });
        const drawn = await page.evaluate(() => {
          const article = document.querySelector('article.kit-page')!;
          const all = [...article.querySelectorAll('*')];
          return {
            sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            h1: [...document.querySelectorAll('h1')].map((h) => h.textContent),
            scripts: document.querySelectorAll('article script').length,
            handlers: all.filter((el) => [...el.attributes].some((a) => a.name.startsWith('on'))).length,
            styles: all.filter((el) => el.hasAttribute('style')).length,
            hrefs: [...article.querySelectorAll('a')].map((a) => a.getAttribute('href')),
            pictures: [...article.querySelectorAll('img')].map((img) => img.getAttribute('src')),
            text: getComputedStyle(article.querySelector('.site-paragraph')!).color,
            heading: getComputedStyle(article.querySelector('h1')!).fontFamily,
            button: getComputedStyle(article.querySelector('.kit-page-button')!).backgroundColor,
            columns: new Set([...article.querySelectorAll('h2')].filter((h) => h.textContent === 'Ada' || h.textContent === 'Nell').map((one) => Math.round(one.getBoundingClientRect().top))).size,
            dir: getComputedStyle(article).direction,
          };
        });
        expect(drawn.sideways, 'the page scrolls sideways').toBeLessThanOrEqual(0);
        expect(drawn.h1).toEqual(['Our story']);
        expect(drawn.scripts + drawn.handlers + drawn.styles).toBe(0);
        expect(drawn.hrefs).toEqual(['/page:the-pieces', 'https://kilns.example/about']);
        expect(drawn.pictures).toEqual(SERVED_PICTURES);
        // The page wears the app's tokens: its text colour, its face, the accent on the button.
        expect(drawn.text).toBe('rgb(29, 26, 22)');
        expect(drawn.heading).toContain('Georgia');
        expect(drawn.button).toBe('rgb(31, 75, 54)');
        // Two columns side by side when wide (one row), one under the other on a phone (two rows).
        expect(drawn.columns).toBe(width === 390 ? 2 : 1);
        expect(drawn.dir).toBe(dir);
      } finally {
        await browser.close();
      }
    });
  }
}

test('a version 1 page keeps kit 1.2\'s look: the hero a tinted panel, the questions a list of cards', async ({}, info) => {
  const browser = await LAUNCH[browserOf(info)].launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.route('**/*', (route) => route.abort());
    await page.setContent(html('ltr'), { waitUntil: 'load' });
    const drawn = await page.evaluate(() => {
      const hero = document.querySelector('h1')!.closest('section')!;
      const heroStyle = getComputedStyle(hero);
      const asked = [...document.querySelectorAll('details')];
      const [first, second] = asked.map((one) => one.getBoundingClientRect());
      const summary = getComputedStyle(asked[0]!.querySelector('summary')!);
      return {
        hero: { background: heroStyle.backgroundColor, radius: heroStyle.borderTopLeftRadius, height: Math.round(hero.getBoundingClientRect().height) },
        questions: asked.length,
        card: { background: getComputedStyle(asked[0]!).backgroundColor, border: getComputedStyle(asked[0]!).borderTopWidth, top: getComputedStyle(asked[0]!).borderTopLeftRadius, bottom: getComputedStyle(asked[1]!).borderBottomLeftRadius, joined: Math.round(second!.top - first!.bottom) },
        summary: { display: summary.display, weight: summary.fontWeight },
      };
    });
    // The hero: the app's --surface-3, its card radius, at least kit 1.2's height.
    expect(drawn.hero.background).toBe('rgb(239, 232, 220)');
    expect(drawn.hero.radius).toBe('14px');
    expect(drawn.hero.height).toBeGreaterThanOrEqual(220);
    // The questions: one list, white cards sharing a 1px rule, rounded at its two ends only.
    expect(drawn.questions).toBe(2);
    expect(drawn.card).toEqual({ background: 'rgb(255, 255, 255)', border: '1px', top: '14px', bottom: '14px', joined: -1 });
    expect(drawn.summary).toEqual({ display: 'flex', weight: '800' });
  } finally {
    await browser.close();
  }
});
