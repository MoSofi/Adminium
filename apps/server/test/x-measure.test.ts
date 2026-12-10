// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `POST /x/m`'s readers (plan 89 S4, S8): each measure a bucket of a closed
 * list, a send read as JSON or as JSON text, fields it does not know left,
 * and an app's screens the names of its customer sides' routes. The route
 * itself is proven in `public-counted-read.test.ts`.
 */
import { describe, expect, it } from 'vitest';

import { customerScreensOf, measureValues, readSent } from '../src/routes/x-consent/measure.js';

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
