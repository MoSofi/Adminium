// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHERE A STRANGER CAME FROM (plan 89 V3, `views/arrival.ts` and the counter's facets): a referring site folded to its
 * host or its one name, the page's own host and none read as `(direct)`, a campaign's words normalised and cut; an
 * arrival held only where `decide` counts source or campaign at one of the page's places, never for a HEAD, a prefetch
 * or a bot, under the network, host and browser, for thirty minutes, at most 50,000; taken once by the first counted
 * view of the same browser, which adds one value per dimension of each measure that counts, written at the flush by
 * the business's day; a view whose values would pass the pending cap dropped whole.
 */
import { trackingWith, type ViewFacetCount } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import { ARRIVAL_MS, ARRIVALS_MAX, arrivalOf, createArrivals, foldSource, normaliseUtm, noteArrivalOn, UTM_MAX } from '../src/views/arrival.js';
import { createViewCounter, FACETS_MAX, type CountedRequest } from '../src/views/counter.js';
import { trackingSnapshot } from '../src/views/signals.js';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const T0 = Date.UTC(2026, 11, 10, 22, 50, 0);
const INSTALL = 'mf_site';

const page = (over: { ip?: string; url?: string; referer?: string; agent?: string; host?: string; method?: string; headers?: Record<string, string> } = {}) => ({
  method: over.method ?? 'GET',
  ip: over.ip ?? '203.0.113.5',
  url: over.url ?? '/',
  host: over.host ?? 'bakery.example',
  headers: { 'user-agent': over.agent ?? CHROME, host: over.host ?? 'bakery.example', ...(over.referer === undefined ? {} : { referer: over.referer }), ...over.headers },
});

describe('folding where a visitor came from', () => {
  it('names a search engine or a social site by one name, any other site by its bare host, and its own host as direct', () => {
    const cases: [string, string][] = [
      ['https://www.google.de/search?q=bread', 'google'],
      ['https://news.google.com/', 'google'],
      ['https://www.bing.com/search?q=x', 'bing'],
      ['https://duckduckgo.com/', 'duckduckgo'],
      ['https://l.facebook.com/l.php?u=x', 'facebook'],
      ['https://m.facebook.com/', 'facebook'],
      ['https://t.co/abc', 'x'],
      ['https://x.com/someone/status/1', 'x'],
      ['https://lnkd.in/x', 'linkedin'],
      ['https://www.reddit.com/r/bread/', 'reddit'],
      ['https://youtu.be/x', 'youtube'],
      ['https://WWW.Example.org:8443/path?q=secret', 'example.org'],
      ['https://blog.example.org./post', 'blog.example.org'],
      ['android-app://com.google.android.gm/', 'com.google.android.gm'],
      ['https://bakery.example/menu', '(direct)'],
      ['https://www.bakery.example/', '(direct)'],
      ['', '(direct)'],
      ['not a url', '(other)'],
      ['file:///etc/passwd', '(other)'],
      ['https://xn--bcher-kva.example/', 'xn--bcher-kva.example'],
    ];
    for (const [referer, folded] of cases) expect(foldSource(referer, 'bakery.example:443'), referer).toBe(folded);
    // A path, a query and a person's address never reach the value.
    expect(foldSource('https://mail.example.com/u/0/#inbox/ana@example.com', undefined)).toBe('mail.example.com');
  });

  it('normalises a campaign\'s words and cuts them, none being "(none)"', () => {
    expect(normaliseUtm('  Spring  SALE\t2026 ')).toBe('spring sale 2026');
    expect(normaliseUtm('a\u0000b\u0007c')).toBe('abc');
    expect(normaliseUtm('   ')).toBe('(none)');
    expect(normaliseUtm(null)).toBe('(none)');
    expect(normaliseUtm('ü'.repeat(UTM_MAX + 20))).toBe('ü'.repeat(UTM_MAX));
    expect(arrivalOf(page({ url: '/menu?utm_source=News%20Letter&utm_campaign=Winter&x=1', referer: 'https://www.google.com/' }))).toEqual({
      source: 'google',
      utm: { source: 'news letter', medium: '(none)', campaign: 'winter' },
      referrer: 'google',
    });
  });
});

describe('holding an arrival', () => {
  const snapshotOf = (on: Parameters<typeof trackingWith>[0]) => {
    const snap = trackingSnapshot(trackingWith(on, T0));
    return () => snap;
  };

  it('holds nothing where no place of the page measures source or campaign; holds it where one does', () => {
    const now = T0;
    const none = createArrivals({ snapshot: snapshotOf(['views']), now: () => now });
    none.note(page({ referer: 'https://www.google.com/' }), ['site:bakery']);
    expect(none.size()).toBe(0);
    const some = createArrivals({ snapshot: snapshotOf(['views', 'campaign']), now: () => now });
    some.note(page({ referer: 'https://www.google.com/' }), ['site:bakery']);
    expect(some.size()).toBe(1);
    // A place left out of the counting: nothing.
    const base = trackingWith(['views', 'source'], T0);
    const left = { ...base, leaveOut: { ...base.leaveOut, doors: ['site:bakery' as const] } };
    const leftOut = createArrivals({ snapshot: () => trackingSnapshot(left), now: () => now });
    leftOut.note(page(), ['site:bakery']);
    expect(leftOut.size()).toBe(0);
    leftOut.note(page(), ['site:bakery', 'pages']);
    expect(leftOut.size()).toBe(1);
  });

  it('holds nothing for a HEAD, a prefetch, a bot or no place', () => {
    const arrivals = createArrivals({ snapshot: snapshotOf(['views', 'source']), now: () => T0 });
    arrivals.note(page({ method: 'HEAD' }), ['pages']);
    arrivals.note(page({ headers: { 'sec-purpose': 'prefetch' } }), ['pages']);
    arrivals.note(page({ agent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' }), ['pages']);
    arrivals.note(page({ agent: '' }), ['pages']);
    arrivals.note(page(), []);
    expect(arrivals.size()).toBe(0);
  });

  it('is taken once, by the same network, host and browser, within thirty minutes', () => {
    let now = T0;
    const arrivals = createArrivals({ snapshot: snapshotOf(['views', 'source']), now: () => now });
    arrivals.note(page({ ip: '2001:db8:1:2::5', referer: 'https://www.bing.com/' }), ['pages']);
    // Another host, another browser: not theirs.
    expect(arrivals.take(page({ ip: '2001:db8:1:2::5', host: 'other.example' }))).toBeNull();
    expect(arrivals.take(page({ ip: '2001:db8:1:2::5', agent: `${CHROME} Edg/131` }))).toBeNull();
    // The same /64: theirs, once.
    expect(arrivals.take(page({ ip: '2001:db8:1:2::99' }))?.source).toBe('bing');
    expect(arrivals.take(page({ ip: '2001:db8:1:2::99' }))).toBeNull();
    // Past thirty minutes: gone.
    arrivals.note(page({ referer: 'https://www.bing.com/' }), ['pages']);
    now += ARRIVAL_MS;
    expect(arrivals.take(page())).toBeNull();
    // A later page of the same browser replaces what was held.
    arrivals.note(page({ referer: 'https://www.bing.com/' }), ['pages']);
    arrivals.note(page({ referer: 'https://duckduckgo.com/' }), ['pages']);
    expect(arrivals.size()).toBe(1);
    expect(arrivals.take(page())?.source).toBe('duckduckgo');
  });

  it('holds at most its bound, letting the oldest go first', () => {
    let now = T0;
    const arrivals = createArrivals({ snapshot: snapshotOf(['views', 'source']), now: () => now });
    for (let i = 0; i < ARRIVALS_MAX + 10; i += 1) {
      now += 1;
      arrivals.note(page({ ip: `10.${String((i >> 16) & 255)}.${String((i >> 8) & 255)}.${String(i & 255)}` }), ['pages']);
    }
    expect(arrivals.size()).toBe(ARRIVALS_MAX);
    expect(arrivals.take(page({ ip: '10.0.0.0' }))).toBeNull();
    expect(arrivals.take(page({ ip: '10.0.0.10' }))).not.toBeNull();
  });

  it('is noted through the server\'s decoration, and not on a server that counts nothing', () => {
    const noted: unknown[] = [];
    noteArrivalOn({ noteArrival: (request: unknown, doors: unknown) => noted.push([request, doors]) }, page(), ['pages']);
    noteArrivalOn({}, page(), ['pages']);
    noteArrivalOn(null, page(), ['pages']);
    expect(noted).toHaveLength(1);
  });
});

describe('the counter\'s facets', () => {
  function rig(on: Parameters<typeof trackingWith>[0], zone = 'UTC') {
    let now = T0;
    const written: ViewFacetCount[][] = [];
    const tracking = trackingWith(on, T0);
    const arrivals = createArrivals({ snapshot: () => trackingSnapshot(tracking), now: () => now });
    const errors: unknown[] = [];
    const counter = createViewCounter({
      add: async () => {},
      addFacets: async (rows) => {
        written.push([...rows]);
      },
      takeArrival: (request: CountedRequest) => arrivals.take(request),
      zoneOf: async () => zone,
      readTracking: async () => tracking,
      now: () => now,
      onError: (error) => errors.push(error),
    });
    const read = (over: Parameters<typeof page>[0] = {}) => {
      const request = page(over);
      return { ...request, protocol: 'https' as const };
    };
    return { counter, arrivals, written, errors, read, tick: (ms: number) => (now += ms) };
  }

  it('adds one value per dimension of each measure that counts, by the business\'s day, at the first counted view', async () => {
    const { counter, arrivals, written, read } = rig(['views', 'source', 'campaign'], 'Pacific/Auckland');
    await counter.refresh();
    arrivals.note(page({ url: '/?utm_source=Mail&utm_campaign=Xmas', referer: 'https://www.google.com/' }), ['site:bakery']);
    counter.count({ installId: INSTALL, kind: 'site-page', thing: 'home', door: 'site:bakery', request: read() });
    // The next view of the same browser finds nothing held: counted, with no facets.
    counter.count({ installId: INSTALL, kind: 'site-page', thing: 'menu', door: 'site:bakery', request: read() });
    expect(counter.pending()).toEqual({ counts: 2, visits: 0, facets: 4, visitors: 0, activity: 0 });
    await counter.flush();
    // 22:50 UTC on 10 December is 11 December in Auckland.
    const base = { installId: INSTALL, kind: 'site-page', door: 'site:bakery', day: '2026-12-11', views: 1 };
    expect(written.flat()).toEqual([
      { ...base, dim: 'source', value: 'google' },
      { ...base, dim: 'utm_source', value: 'mail' },
      { ...base, dim: 'utm_medium', value: '(none)' },
      { ...base, dim: 'utm_campaign', value: 'xmas' },
    ]);
  });

  it('writes only the measures that count, never for a send, a repeat or a bot', async () => {
    const { counter, arrivals, written, read } = rig(['views', 'source']);
    await counter.refresh();
    arrivals.note(page({ url: '/?utm_source=mail', referer: 'https://t.co/x' }), ['forms']);
    counter.count({ installId: INSTALL, kind: 'form-sent', thing: 'f1', request: read() });
    expect(counter.pending().facets).toBe(0);
    counter.count({ installId: INSTALL, kind: 'form-page', thing: 'f1', request: read() });
    arrivals.note(page({ referer: 'https://t.co/x' }), ['forms']);
    // A repeat within thirty minutes is not counted, and takes nothing.
    counter.count({ installId: INSTALL, kind: 'form-page', thing: 'f1', request: read() });
    expect(arrivals.size()).toBe(1);
    await counter.flush();
    expect(written.flat()).toEqual([{ installId: INSTALL, kind: 'form-page', door: 'forms', day: '2026-12-10', dim: 'source', value: 'x', views: 1 }]);
  });

  it('drops a view\'s values whole past the pending cap, and says so once', async () => {
    const { counter, arrivals, written, errors, read } = rig(['views', 'source']);
    await counter.refresh();
    const ipOf = (i: number) => `10.${String((i >> 16) & 255)}.${String((i >> 8) & 255)}.${String(i & 255)}`;
    for (let i = 0; i < FACETS_MAX + 2; i += 1) {
      arrivals.note(page({ ip: ipOf(i), referer: `https://h${String(i)}.example/` }), ['pages']);
      counter.count({ installId: INSTALL, kind: 'page', thing: `p${String(i % 1000)}`, request: read({ ip: ipOf(i) }) });
    }
    expect(counter.pending().facets).toBe(FACETS_MAX);
    expect(errors.filter((error) => String(error).includes('breakdowns are full'))).toHaveLength(1);
    await counter.flush();
    expect(written.flat()).toHaveLength(FACETS_MAX);
    expect(counter.pending().facets).toBe(0);
  }, 60_000);
});
