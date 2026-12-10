// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `POST /x/m`'s readers: each measure a bucket of a closed
 * list, a send read as JSON or as JSON text, fields it does not know left,
 * and an app's screens the names of its customer sides' routes; a click on a
 * site's or a landing page's marked button or link, under the page's own name
 * alone. The route itself is proven in `public-counted-read.test.ts`.
 */
import { describe, expect, it } from 'vitest';

import type { MetaDb } from '@adminium/meta';

import { createMeasure, customerScreensOf, measureValues, readSent } from '../src/routes/x-consent/measure.js';
import { landingClicks } from '../src/views/site-clicks.js';

describe('a page\'s measures', () => {
  it('puts each measure in its bucket, the edges in the upper one', () => {
    expect(measureValues({ width: 0, time: 0, scroll: 0 })).toEqual([
      ['width', '<480'],
      ['time', '<10s'],
      ['scroll', '0-24'],
    ]);
    expect(measureValues({ width: 480, time: 10_000, scroll: 25 })).toEqual([
      ['width', '480-767'],
      ['time', '10-30s'],
      ['scroll', '25-49'],
    ]);
    expect(measureValues({ width: 1440, time: 600_000, scroll: 100 })).toEqual([
      ['width', '1440+'],
      ['time', '10m+'],
      ['scroll', '100'],
    ]);
    expect(measureValues({ width: 1023 })).toEqual([['width', '768-1023']]);
    expect(measureValues({})).toEqual([]);
  });

  it('reads a send as JSON or as its text, leaves fields it does not know, and reads nothing else', () => {
    expect(readSent({ door: 'app:studio', screen: 'book', later: true })).toEqual({ door: 'app:studio', screen: 'book' });
    expect(readSent('{"door":"site:studio","scroll":40}')).toEqual({ door: 'site:studio', scroll: 40 });
    for (const bad of ['{', 'null', { door: 'App:Studio' }, { door: 'app:studio', scroll: 101 }, { door: 'app:studio', width: 1.5 }, { door: 'app:studio', screen: '' }, { door: 'app:studio', screen: 'x'.repeat(65) }]) {
      expect(readSent(bad)).toBeNull();
    }
  });

  it('names the screens of an app\'s customer sides, never its staff side\'s', () => {
    const manifest = {
      frontends: [
        { side: 'staff', routes: { desk: '/' } },
        { side: 'customer', routes: { book: '/', visits: '/visits' } },
        { side: 'customer' },
        null,
      ],
    };
    expect([...customerScreensOf(manifest)]).toEqual(['book', 'visits']);
    expect(customerScreensOf(null).size).toBe(0);
    expect(customerScreensOf({ frontends: 'none' }).size).toBe(0);
  });
});

describe('a click on a site\'s button or link', () => {
  const measured: { values: readonly (readonly [string, string])[]; measure: string | undefined; door: string }[] = [];
  const door = createMeasure({
    meta: {} as MetaDb,
    counter: { count: () => {}, measure: (input) => (measured.push({ values: input.values, measure: input.measure, door: input.door }), true) },
    choices: { key: Buffer.alloc(32), askOf: () => ({ headers: {}, country: null, choice: { groups: { measure: 'yes' } } }) as never, block: () => ({}) as never },
    snapshot: () => ({ decide: () => 'count' }) as never,
    now: () => 0,
    installs: async (key) => (key === 'bakery' ? { installId: 'inst-bakery', screens: new Set() } : null),
    clicks: async (key) => (key === 'bakery' ? new Map([['Order now', null], ['Our map', 'maps.example.com']]) : null),
  });
  const send = (body: unknown) => door({ body, ip: '10.0.0.1', headers: {}, protocol: 'https' } as never);

  it('is counted under the name the published page gives it, with the host an outside link leads to', async () => {
    measured.length = 0;
    expect(await send({ door: 'site:bakery', click: 'Order now' })).toBe(204);
    expect(await send({ door: 'site:bakery', click: 'Our map' })).toBe(204);
    expect(measured).toEqual([
      { values: [['click', 'Order now']], measure: 'clicks', door: 'site:bakery' },
      { values: [['click', 'Our map'], ['outlink', 'maps.example.com']], measure: 'clicks', door: 'site:bakery' },
    ]);
  });

  it('counts nothing under a name the page does not give, nor off a site', async () => {
    measured.length = 0;
    for (const body of [{ door: 'site:bakery', click: 'Anything I like' }, { door: 'site:elsewhere', click: 'Order now' }, { door: 'app:bakery', click: 'Order now' }, { door: 'site:bakery', click: 'x'.repeat(41) }]) {
      expect(await send(body)).toBe(204);
    }
    expect(measured).toEqual([]);
  });
});

describe('a click on a landing page\'s button or link', () => {
  const measured: { installId: string; kind: string; values: readonly (readonly [string, string])[]; measure: string | undefined; door: string }[] = [];
  const door = createMeasure({
    meta: {} as MetaDb,
    counter: { count: () => {}, measure: (input) => (measured.push({ installId: input.installId, kind: input.kind, values: input.values, measure: input.measure, door: input.door }), true) },
    choices: { key: Buffer.alloc(32), askOf: () => ({ headers: {}, country: null, choice: { groups: { measure: 'yes' } } }) as never, block: () => ({}) as never },
    snapshot: () => ({ decide: () => 'count' }) as never,
    now: () => 0,
    landingClicks: async (slug) => (slug === 'open-day' ? { installId: 'inst-pages', names: new Map([['Book a visit', null], ['Our map', 'maps.example.com']]) } : null),
  });
  const send = (body: unknown) => door({ body, ip: '10.0.0.1', headers: {}, protocol: 'https' } as never);

  it('is counted under the name the live page gives it, under the page\'s add-on install', async () => {
    measured.length = 0;
    expect(await send({ door: 'pages', page: 'open-day', click: 'Book a visit' })).toBe(204);
    expect(await send(JSON.stringify({ door: 'pages', page: 'open-day', click: 'Our map' }))).toBe(204);
    expect(measured).toEqual([
      { installId: 'inst-pages', kind: 'page', values: [['click', 'Book a visit']], measure: 'clicks', door: 'pages' },
      { installId: 'inst-pages', kind: 'page', values: [['click', 'Our map'], ['outlink', 'maps.example.com']], measure: 'clicks', door: 'pages' },
    ]);
  });

  it('counts nothing else at the pages door: another name, another page, no page, a width or a time', async () => {
    measured.length = 0;
    for (const body of [
      { door: 'pages', page: 'open-day', click: 'Anything I like' },
      { door: 'pages', page: 'elsewhere', click: 'Book a visit' },
      { door: 'pages', page: 'API', click: 'Book a visit' },
      { door: 'pages', click: 'Book a visit' },
      { door: 'pages', page: 'open-day', width: 800, time: 5000, scroll: 40 },
      { door: 'pages', page: 'x'.repeat(81), click: 'Book a visit' },
    ]) {
      expect(await send(body)).toBe(204);
    }
    expect(measured).toEqual([]);
  });

  it('counts nothing on a server that cannot read the landing pages', async () => {
    const without = createMeasure({
      meta: {} as MetaDb,
      counter: { count: () => {}, measure: () => (measured.push({ installId: '', kind: '', values: [], measure: undefined, door: '' }), true) },
      choices: { key: Buffer.alloc(32), askOf: () => ({ headers: {}, country: null, choice: { groups: { measure: 'yes' } } }) as never, block: () => ({}) as never },
      snapshot: () => ({ decide: () => 'count' }) as never,
      now: () => 0,
    });
    measured.length = 0;
    expect(await without({ body: { door: 'pages', page: 'open-day', click: 'Book a visit' }, ip: '10.0.0.1', headers: {}, protocol: 'https' } as never)).toBe(204);
    expect(measured).toEqual([]);
  });
});

describe('a landing page\'s counted names', () => {
  const doc = (measure: string | undefined) => ({ v: 2, pages: [{ id: 'page', sections: [{ id: 's', kind: 'section', children: [{ id: 'cta', kind: 'button', label: 'b', link: { kind: 'url', href: 'https://maps.example.com/x' }, ...(measure === undefined ? {} : { measure }) }] }] }] });

  it('are the live page\'s, with the host an outside link leads to; a page not live, or not in the site format, has none', async () => {
    const pages = landingClicks({
      find: async (slug: string) =>
        slug === 'open-day'
          ? ({ state: 'live', live: { installId: 'inst-pages', page: doc('Book a visit') } } as never)
          : slug === 'old'
            ? ({ state: 'live', live: { installId: 'inst-pages', page: { v: 1, title: 'Old', blocks: [] } } } as never)
            : ({ state: 'unavailable' } as never),
    });
    expect(await pages('open-day')).toEqual({ installId: 'inst-pages', names: new Map([['Book a visit', 'maps.example.com']]) });
    expect(await pages('old')).toBeNull();
    expect(await pages('gone')).toBeNull();
  });
});
