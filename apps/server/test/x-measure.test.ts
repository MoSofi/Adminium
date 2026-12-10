// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `POST /x/m`'s readers (plan 89 S4, S8): each measure a bucket of a closed
 * list, a send read as JSON or as JSON text, fields it does not know left,
 * and an app's screens the names of its customer sides' routes. The route
 * itself is proven in `public-counted-read.test.ts`.
 */
import { describe, expect, it } from 'vitest';

import type { MetaDb } from '@adminium/meta';

import { createMeasure, customerScreensOf, measureValues, readSent } from '../src/routes/x-consent/measure.js';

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
