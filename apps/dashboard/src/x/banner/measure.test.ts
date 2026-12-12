// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The measuring script: one send when the page is left, with the window's width, the time looked at and the deepest
 * scroll; the marked buttons and links clicked, by name, the first with the measures and each other in its own send;
 * nothing more until the page is shown again from the back-forward cache; nothing stored. On a landing page each click
 * goes with the page's address.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startMeasuring, stopMeasuringForTests } from './measure.js';

let clock = 0;
let beacons: [string, unknown][];
const SIZES = { sizes: true, clicks: false };
const sent = () => beacons.map(([, body]) => body);

function scrollTo(y: number): void {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
  window.dispatchEvent(new Event('scroll'));
}

function leave(): void {
  window.dispatchEvent(new Event('pagehide'));
}

beforeEach(() => {
  clock = 1_000;
  beacons = [];
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: (url: string, body: string) => {
      beacons.push([url, JSON.parse(body)]);
      return true;
    },
  });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280.4 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 2800 });
  scrollTo(0);
  document.body.replaceChildren();
});

afterEach(() => {
  stopMeasuringForTests();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  document.body.replaceChildren();
});

/** An element built through the DOM, never from a string of markup. */
function el(tag: string, attrs: Record<string, string>, ...children: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

describe('the measuring script', () => {
  it('sends the width, the time and the deepest scroll once, by beacon, when the page is left', () => {
    startMeasuring('site:marrow-lane', SIZES, () => clock);
    scrollTo(1000);
    scrollTo(400);
    clock = 46_000;
    leave();
    leave();
    expect(beacons).toEqual([['/x/m', { door: 'site:marrow-lane', width: 1280, time: 45_000, scroll: 50 }]]);
    expect(window.localStorage.length).toBe(0);
    expect(document.cookie).toBe('');
  });

  it('starts once however often it is asked, and measures again when the page comes back from the cache', () => {
    startMeasuring('site:marrow-lane', SIZES, () => clock);
    startMeasuring('site:marrow-lane', SIZES, () => clock);
    clock = 2_000;
    leave();
    window.dispatchEvent(new Event('pageshow'));
    leave();
    expect(beacons).toHaveLength(1);
    const back = new Event('pageshow');
    Object.defineProperty(back, 'persisted', { value: true });
    window.dispatchEvent(back);
    scrollTo(2000);
    clock = 5_000;
    leave();
    expect(sent()).toEqual([
      { door: 'site:marrow-lane', width: 1280, time: 1_000, scroll: 0 },
      { door: 'site:marrow-lane', width: 1280, time: 3_000, scroll: 100 },
    ]);
  });

  it('a page that cannot scroll was read to its end; a page left open for days is sent as a day', () => {
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 600 });
    startMeasuring('site:marrow-lane', SIZES, () => clock);
    clock = 3 * 86_400_000;
    leave();
    expect(sent()).toEqual([{ door: 'site:marrow-lane', width: 1280, time: 86_400_000, scroll: 100 }]);
  });

  it('sends a marked button or link clicked by its name, the first with the measures, each other in its own send', () => {
    document.body.replaceChildren(
      el('a', { href: '#a', 'data-measure': 'book' }, el('span', { id: 'inside' }, 'Book a table')),
      el('span', { class: 'site-measure', 'data-measure': 'menu' }, el('button', { id: 'menu' }, 'Menu')),
      el('button', { id: 'plain' }, 'Plain'),
      el('a', { id: 'long', 'data-measure': 'x'.repeat(41) }, 'Long'),
    );
    startMeasuring('site:marrow-lane', { sizes: true, clicks: true }, () => clock);
    document.getElementById('inside')!.click();
    document.getElementById('menu')!.click();
    document.getElementById('plain')!.click();
    document.getElementById('long')!.click();
    clock = 3_000;
    leave();
    expect(sent()).toEqual([
      { door: 'site:marrow-lane', width: 1280, time: 2_000, scroll: 0, click: 'book' },
      { door: 'site:marrow-lane', click: 'menu' },
    ]);
  });

  it('on a landing page, sends each click with the page\'s address', () => {
    document.body.replaceChildren(el('a', { id: 'book', 'data-measure': 'Book a visit' }, 'Book a visit'), el('a', { id: 'map', 'data-measure': 'Our map' }, 'Our map'));
    startMeasuring('pages', { sizes: false, clicks: true }, () => clock, 'open-day');
    document.getElementById('book')!.click();
    document.getElementById('map')!.click();
    leave();
    expect(sent()).toEqual([
      { door: 'pages', page: 'open-day', click: 'Book a visit' },
      { door: 'pages', page: 'open-day', click: 'Our map' },
    ]);
  });

  it('with clicks alone: nothing is sent without a click, a click alone with no measures; at most twenty a page', () => {
    document.body.replaceChildren(el('button', { 'data-measure': 'call', id: 'call' }, 'Call us'));
    startMeasuring('site:marrow-lane', { sizes: false, clicks: true }, () => clock);
    scrollTo(2000);
    leave();
    expect(beacons).toEqual([]);
    stopMeasuringForTests();
    startMeasuring('site:marrow-lane', { sizes: false, clicks: true }, () => clock);
    for (let i = 0; i < 25; i += 1) document.getElementById('call')!.click();
    leave();
    expect(sent()).toHaveLength(20);
    expect(sent()[0]).toEqual({ door: 'site:marrow-lane', click: 'call' });
  });

  it('measures nothing when asked to measure nothing; without a beacon, a fetch kept alive', () => {
    startMeasuring('site:marrow-lane', { sizes: false, clicks: false }, () => clock);
    leave();
    expect(beacons).toEqual([]);
    Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: () => false });
    startMeasuring('site:marrow-lane', SIZES, () => clock);
    leave();
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect([url, init?.method, init?.keepalive, JSON.parse(String(init?.body))]).toEqual(['/x/m', 'POST', true, { door: 'site:marrow-lane', width: 1280, time: 0, scroll: 0 }]);
  });
});
