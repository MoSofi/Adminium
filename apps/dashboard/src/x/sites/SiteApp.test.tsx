// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's page as a visitor sees it, against a pretend site door: the route
 * read from the two metas the server writes, the page by its address (the
 * home page at the root and at its own address, the "not found" page for any
 * other), links between pages under the site's base, the language asked for
 * among the complete ones, and "not available" for a site that is not there,
 * as for an address no page answers on a site with no "not found" page.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@adminium/i18n/react';
import type { SiteDocument } from '@adminium/site';

import { routeOf } from '../route.js';
import { initXWords, languageOfTag } from '../words.js';
import { addressOf, pageAt, pagePath, siteHeadOf } from './address.js';
import { SiteApp } from './SiteApp.js';

const BUSINESS = { name: 'Meridian', legalName: null, email: 'hello@meridian.example', privacyNotice: null, hasLogo: false };

/** The site without one of its keys. */
function without(key: 'home' | 'notFound'): SiteDocument {
  const { [key]: _gone, ...rest } = SITE;
  return rest as SiteDocument;
}

const heading = (id: string, text: string, level = 1) => ({ id, kind: 'text', as: 'heading', level, text });

const SITE = {
  v: 2,
  rev: 4,
  name: 'name',
  defaultLanguage: 'en',
  languages: ['en', 'de'],
  home: 'home',
  notFound: 'lost',
  pages: [
    { id: 'home', address: 'home', title: 'home.title', description: 'home.description', sections: [{ id: 's1', kind: 'section', children: [heading('h1', 'home.heading'), { id: 'go', kind: 'link', label: 'menu.link', link: { kind: 'page', page: 'menu' } }] }] },
    { id: 'menu', address: 'our-menu', title: 'menu.title', description: 'menu.description', sections: [{ id: 's2', kind: 'section', children: [heading('h2', 'menu.heading')] }] },
    { id: 'lost', address: 'not-found', title: 'lost.title', description: 'lost.description', sections: [{ id: 's3', kind: 'section', children: [heading('h3', 'lost.heading')] }] },
  ],
  words: {
    en: { name: 'Bakery', 'home.title': 'Welcome', 'home.description': 'Fresh bread', 'home.heading': 'Fresh bread every morning', 'menu.link': 'See the menu', 'menu.title': 'Menu', 'menu.description': 'What we bake', 'menu.heading': 'Our menu', 'lost.title': 'Lost', 'lost.description': 'Nothing here', 'lost.heading': 'Nothing here' },
    de: { name: 'Bäckerei', 'home.title': 'Willkommen', 'home.description': 'Frisches Brot', 'home.heading': 'Jeden Morgen frisches Brot', 'menu.link': 'Zur Karte', 'menu.title': 'Karte', 'menu.description': 'Was wir backen', 'menu.heading': 'Unsere Karte', 'lost.title': 'Verlaufen', 'lost.description': 'Hier ist nichts', 'lost.heading': 'Hier ist nichts' },
  },
} as unknown as SiteDocument;

let reply: { status: number; body: unknown } = { status: 200, body: { state: 'live', document: SITE } };
/** The addresses each read named as the page it shows (`?at=`), in order. */
let asked: (string | null)[] = [];

function stubFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname !== '/x/sites/api/bakery/site') return new Response('{}', { status: 500 });
      asked.push(url.searchParams.get('at'));
      return new Response(JSON.stringify(reply.body), { status: reply.status });
    }),
  );
}

/** The head the server writes for a site: its two metas, as plain elements. */
function setSiteHead(metas: Record<string, string>): void {
  document.head.replaceChildren(
    ...Object.entries(metas).map(([name, content]) => {
      const meta = document.createElement('meta');
      meta.name = name;
      meta.content = content;
      return meta;
    }),
  );
}

/** The page at this path, with the head the server writes for the bakery's site at `/shop`. */
async function show(path: string, search = '', base = '/shop'): Promise<void> {
  setSiteHead({ 'adminium-site': 'bakery', 'adminium-site-base': base });
  const route = routeOf(path, search, document.querySelector('meta[name="adminium-site"]') !== null);
  if (route.kind !== 'site') throw new Error(`${path} is not a site page`);
  stubFetch();
  const i18n = await initXWords(languageOfTag('en-US').id);
  await act(async () => {
    render(
      <I18nProvider i18n={i18n}>
        <SiteApp route={route} />
      </I18nProvider>,
    );
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.head.replaceChildren();
  reply = { status: 200, body: { state: 'live', document: SITE } };
  asked = [];
});

describe('a site\'s page counted', () => {
  it('names the address it shows in its one read, and tells the door of a page shown again from the back-forward cache', async () => {
    const beacons: [string, unknown][] = [];
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: (url: string, body: unknown) => beacons.push([url, body]) > 0 });
    await show('/shop/our-menu');
    expect(asked).toEqual(['our-menu']);
    // A page shown again from the cache reads nothing: one beacon, with the page's id.
    await act(async () => {
      const again = new Event('pageshow') as PageTransitionEvent;
      Object.defineProperty(again, 'persisted', { value: true });
      window.dispatchEvent(again);
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
    });
    expect(beacons).toEqual([['/x/sites/api/bakery/seen', JSON.stringify({ page: 'menu' })]]);
  });
});

describe('a site\'s route', () => {
  it('is a site\'s when the page carries its meta; the two metas say which site and where it starts', () => {
    expect(routeOf('/shop/our-menu', '?lang=de', true)).toEqual({ kind: 'site', path: '/shop/our-menu', frame: false, lang: 'de' });
    expect(routeOf('/x/forms/visit', '')).toMatchObject({ kind: 'form' });
    setSiteHead({ 'adminium-site': 'bakery', 'adminium-site-base': '/shop' });
    const head = siteHeadOf(document)!;
    expect(head).toEqual({ app: 'bakery', base: '/shop' });
    expect(addressOf(head, '/shop')).toBe('');
    expect(addressOf(head, '/shop/our-menu/')).toBe('our-menu');
    expect(addressOf(head, '/shop/caf%C3%A9')).toBe('café');
    expect(addressOf(head, '/shop/%E0%A4%A')).toBeNull();
    expect(addressOf(head, '/shopping')).toBeNull();
    // A mapped host's site starts at the root.
    expect(addressOf({ app: 'bakery', base: '' }, '/our-menu')).toBe('our-menu');
    expect(addressOf({ app: 'bakery', base: '' }, '/')).toBe('');
    setSiteHead({ 'adminium-site': 'Bakery!', 'adminium-site-base': '/shop' });
    expect(siteHeadOf(document)).toBeNull();
    setSiteHead({ 'adminium-site': 'bakery', 'adminium-site-base': '//evil.example' });
    expect(siteHeadOf(document)).toBeNull();
    setSiteHead({ 'adminium-site': 'bakery' });
    expect(siteHeadOf(document)).toBeNull();
  });

  it('finds a page by its address, and a page\'s path under the base', () => {
    expect(pageAt(SITE, '')).toBe('home');
    expect(pageAt(SITE, 'home')).toBe('home');
    expect(pageAt(SITE, 'our-menu')).toBe('menu');
    expect(pageAt(SITE, 'nowhere')).toBe('lost');
    expect(pageAt(without('notFound'), 'nowhere')).toBeNull();
    expect(pageAt(without('home'), '')).toBe('home');
    expect(pagePath(SITE, '/shop', 'home')).toBe('/shop');
    expect(pagePath(SITE, '', 'home')).toBe('/');
    expect(pagePath(SITE, '/shop', 'menu')).toBe('/shop/our-menu');
    expect(pagePath(SITE, '', 'menu')).toBe('/our-menu');
    expect(pagePath(SITE, '/shop', 'gone')).toBeNull();
  });
});

describe('a site\'s page', () => {
  it('draws the home page at the site\'s root, its links under the base, its title in the head', async () => {
    await show('/shop');
    expect(await screen.findByRole('heading', { level: 1, name: 'Fresh bread every morning' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See the menu' }).getAttribute('href')).toBe('/shop/our-menu');
    expect(document.title).toBe('Welcome');
    expect(document.documentElement.lang).toBe('en');
  });

  it('draws a page by its address, in the language asked for', async () => {
    await show('/shop/our-menu', '?lang=de');
    expect(await screen.findByRole('heading', { level: 1, name: 'Unsere Karte' })).toBeTruthy();
    expect(document.title).toBe('Karte');
    expect(document.documentElement.lang).toBe('de');
  });

  it('draws the "not found" page for an address no page has', async () => {
    await show('/shop/nowhere');
    expect(await screen.findByRole('heading', { level: 1, name: 'Nothing here' })).toBeTruthy();
  });

  it('says "not available" for a site that is not there, and for an address nothing answers', async () => {
    reply = { status: 404, body: { state: 'unavailable', business: BUSINESS, accent: 'teal' } };
    await show('/shop');
    expect(await screen.findByRole('heading', { level: 1, name: 'This page isn’t available.' })).toBeTruthy();
    cleanup();
    reply = { status: 200, body: { state: 'live', document: without('notFound') } };
    await show('/shop/nowhere');
    expect(await screen.findByRole('heading', { level: 1, name: 'This page isn’t available.' })).toBeTruthy();
    // A page whose head names no site asks nothing.
    cleanup();
    await show('/shop', '', '//evil.example');
    expect(await screen.findByRole('heading', { level: 1, name: 'This page isn’t available.' })).toBeTruthy();
    expect(vi.mocked(fetch).mock.calls.length).toBe(0);
  });

  it('draws the visitor\'s dark colours while their device asks for dark, where the theme has them', async () => {
    const light = { bg: '#ffffff', surface: '#f7f5f2', 'surface-2': '#efebe6', fg: '#1d1b18', 'fg-muted': '#5c5750', border: '#d9d3cb', accent: '#b3261e', 'accent-fg': '#ffffff', 'accent-2': '#1f4e3d', 'accent-2-fg': '#ffffff' };
    const dark = { ...light, bg: '#161412', fg: '#f4f1ec', 'fg-muted': '#bdb6ad', surface: '#201d1a', 'surface-2': '#2a2622', border: '#4a443d' };
    const theme = { colors: { light }, fonts: { faces: [], heading: 'system-sans', body: 'system-sans' }, radius: 'm', shadow: 'soft', density: 'm', scale: 'm' };
    const asks: string[] = [];
    vi.stubGlobal('matchMedia', (query: string) => {
      asks.push(query);
      return { matches: query === '(prefers-color-scheme: dark)', addEventListener: () => undefined, removeEventListener: () => undefined };
    });
    reply = { status: 200, body: { state: 'live', document: { ...SITE, theme } } };
    await show('/shop');
    // A theme of light colours alone stays light.
    expect(document.querySelector('[data-scheme]')?.getAttribute('data-scheme')).toBe('light');
    cleanup();
    reply = { status: 200, body: { state: 'live', document: { ...SITE, theme: { ...theme, colors: { light, dark } } } } };
    await show('/shop');
    expect(asks).toContain('(prefers-color-scheme: dark)');
    expect(document.querySelector('[data-scheme]')?.getAttribute('data-scheme')).toBe('dark');
  });

  it('says a site that cannot be reached could not be, with "Try again"', async () => {
    reply = { status: 500, body: {} };
    await show('/shop');
    expect(await screen.findByRole('heading', { level: 1, name: 'This page could not be reached.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
