// SPDX-License-Identifier: MIT
/**
 * The view counter (`views/counter.ts`) and its bot list (`views/bots.ts`):
 * known bots, link previews, monitors, headless browsers and scripts count
 * nothing, nor does a prefetch, while today's browsers count; a second view
 * from the same address (an IPv6 /64) within thirty minutes counts once, and
 * again after; Off counts nothing, and a level switched off elsewhere writes
 * nothing at the next flush; a sent form counts every answer; a key the table
 * cannot hold is dropped; the repeat check is bounded; a flush writes one row
 * per (thing, kind, place, day) in the business's zone, never a zero, and two
 * flushes add, on all three engines; a failing store never reaches the door;
 * a visitor's visits wait only at "Per visitor", never in a frame; a browser
 * that objected (its own choice, GPC, DNT) has its plain views counted and
 * nothing else kept, its address never marked; and a site's page its script
 * told of counts only after a yes to measuring, or outside the strict
 * countries.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { manifestsRepo, settingsRepo, trackingWith, viewDaysRepo, viewFacetsRepo, viewSaltsRepo, viewVisitorsRepo, visitorsRepo, type SignalId, type VisitInput } from '@adminium/meta';

import { createArrivals } from '../src/views/arrival.js';
import { BOT_MARKERS, isKnownBot, isPrefetch } from '../src/views/bots.js';
import { createViewCounter, DEDUPE_MAX, DEDUPE_MS, dayIn, LEVEL_FRESH_MS, trackingOfLevel, type CountInput } from '../src/views/counter.js';
import type { TrackingLevel } from '../src/views/level.js';
import { trackingSnapshot } from '../src/views/signals.js';
import { newVisitor, visitorCookieName, visitorKey, type Newcomer } from '../src/views/visitor.js';
import { createCounting } from '../src/views/wiring.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const FIREFOX = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:132.0) Gecko/20100101 Firefox/132.0';
const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
const SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36';
const FACEBOOK_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.40.97;FBBV/620000000]';
const DUCKDUCKGO_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15';

const BOTS: Record<string, string> = {
  googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  bingbot: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  linkedin: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
  twitter: 'Twitterbot/1.0',
  discord: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
  telegram: 'TelegramBot (like TwitterBot)',
  whatsapp: 'WhatsApp/2.23.20.0 A',
  teams: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36 SkypeUriPreview Preview/0.5',
  outlookSafeLinks: 'Mozilla/5.0 (compatible; MSOffice 16) BingPreview/1.0b',
  apple: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
  headless: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
  lighthouse: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
  uptimeRobot: 'Mozilla/5.0+(compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)',
  pingdom: 'Pingdom.com_bot_version_1.4_(http://www.pingdom.com/)',
  ahrefs: 'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
  curl: 'curl/8.7.1',
  wget: 'Wget/1.21.4',
  python: 'python-requests/2.32.3',
  go: 'Go-http-client/2.0',
  node: 'node-fetch/1.0 (+https://github.com/bitinn/node-fetch)',
  gpt: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
  claude: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
};

const T0 = Date.UTC(2026, 10, 18, 10, 0, 0);
const INSTALL = 'mf_forms_1';

/** A request from `ip`; `userAgent` null sends none. */
function req(ip: string, userAgent: string | null = CHROME, extra: Record<string, string> = {}): CountInput['request'] {
  return { ip, headers: { ...(userAgent === null ? {} : { 'user-agent': userAgent }), ...extra } };
}

describe('the bot list', () => {
  it('leaves out every named bot, preview, monitor, headless browser and script, and an empty user agent', () => {
    for (const [name, agent] of Object.entries(BOTS)) expect([name, isKnownBot(agent)]).toEqual([name, true]);
    expect(isKnownBot(undefined)).toBe(true);
    expect(isKnownBot('   ')).toBe(true);
  });

  it('keeps today\'s browsers, and the apps people read in', () => {
    for (const agent of [CHROME, SAFARI_IPHONE, FIREFOX, EDGE, SAMSUNG, FACEBOOK_APP, DUCKDUCKGO_APP]) expect([agent, isKnownBot(agent)]).toEqual([agent, false]);
    // No marker is one of the words every browser carries.
    for (const marker of BOT_MARKERS) expect([marker, ['mozilla', 'applewebkit', 'chrome/', 'safari', 'gecko', 'mobile', 'version', 'like'].includes(marker)]).toEqual([marker, false]);
  });

  it('knows a prefetch and a prerender by each header that says so', () => {
    expect(isPrefetch({ 'sec-purpose': 'prefetch' })).toBe(true);
    expect(isPrefetch({ 'sec-purpose': 'prefetch;prerender' })).toBe(true);
    expect(isPrefetch({ purpose: 'prefetch' })).toBe(true);
    expect(isPrefetch({ 'x-moz': 'prefetch' })).toBe(true);
    expect(isPrefetch({})).toBe(false);
  });
});

describe('the view counter', () => {
  let at: number;
  let written: { installId: string; kind: string; thing: string; place: string; day: string; views: number }[];
  let level: TrackingLevel;
  let visits: VisitInput[];

  let newcomers: Newcomer[];
  let dropped: number;

  function counter(opts: { add?: (count: (typeof written)[number]) => Promise<void>; zone?: string; visitor?: string | null; errors?: unknown[] } = {}) {
    return createViewCounter({
      add: opts.add ?? (async (count) => void written.push(count)),
      addVisits: async (list, coming) => {
        visits.push(...list);
        newcomers.push(...coming);
        return list.length;
      },
      dropVisitors: async () => {
        dropped += 1;
      },
      zoneOf: async () => opts.zone ?? 'UTC',
      readLevel: async () => level,
      visitorOf: () => (opts.visitor == null ? null : { id: opts.visitor, saidYesAt: T0, wordingVersion: 'w-0' }),
      now: () => at,
      onError: (error) => opts.errors?.push(error),
    });
  }

  beforeEach(() => {
    at = T0;
    written = [];
    level = 'counts';
    visits = [];
    newcomers = [];
    dropped = 0;
  });

  it('counts a browser\'s view, and never a bot\'s, a preview\'s or a prefetch', async () => {
    const views = counter();
    for (const agent of Object.values(BOTS)) views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('203.0.113.9', agent) });
    views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('203.0.113.10', null) });
    views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('203.0.113.11', CHROME, { 'sec-purpose': 'prefetch;prerender' }) });
    views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('203.0.113.12', CHROME, { purpose: 'prefetch' }) });
    views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('203.0.113.13', SAFARI_IPHONE) });
    await views.flush();
    expect(written).toEqual([{ installId: INSTALL, kind: 'form-page', thing: '41', place: '', day: '2026-11-18', views: 1 }]);
  });

  it('counts a second view from the same /64 within thirty minutes once, and again after; another thing or kind apart', async () => {
    const views = counter();
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('2001:db8:1:2::1') });
    at = T0 + 60_000;
    // The same /64, another address in it.
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('2001:db8:1:2:ffff::9') });
    // Another /64, another thing, another kind: each counted.
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('2001:db8:1:3::1') });
    views.count({ installId: INSTALL, kind: 'page', thing: '8', request: req('2001:db8:1:2::1') });
    views.count({ installId: INSTALL, kind: 'form-opened', thing: '7', request: req('2001:db8:1:2::1') });
    // An IPv4 address as itself, and as a dual-stack socket reports it.
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('198.51.100.7') });
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('::ffff:198.51.100.7') });
    at = T0 + DEDUPE_MS - 1;
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('2001:db8:1:2::1') });
    at = T0 + DEDUPE_MS;
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('2001:db8:1:2::1') });
    await views.flush();
    const total = (kind: string, thing: string) => written.filter((one) => one.kind === kind && one.thing === thing).reduce((sum, one) => sum + one.views, 0);
    expect(total('page', '7')).toBe(4);
    expect(total('page', '8')).toBe(1);
    expect(total('form-opened', '7')).toBe(1);
  });

  it('keeps the repeat check to its bound, the oldest let go first', async () => {
    const views = counter();
    for (let n = 0; n < DEDUPE_MAX + 10; n += 1) views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req(`10.${String((n >> 16) & 255)}.${String((n >> 8) & 255)}.${String(n & 255)}`) });
    // The first address was let go, so it counts again; the last is still held.
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('10.0.0.0') });
    const last = DEDUPE_MAX + 9;
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req(`10.${String((last >> 16) & 255)}.${String((last >> 8) & 255)}.${String(last & 255)}`) });
    await views.flush();
    expect(written.reduce((sum, one) => sum + one.views, 0)).toBe(DEDUPE_MAX + 11);
  });

  it('counts the same form block on two pages from one address twice: the place is in the repeat check', async () => {
    const views = counter();
    views.count({ installId: INSTALL, kind: 'form-opened', thing: '41', place: '7', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'form-opened', thing: '41', place: '8', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'form-opened', thing: '41', place: '7', request: req('198.51.100.1') });
    await views.flush();
    expect(written.map((one) => [one.place, one.views])).toEqual([
      ['7', 1],
      ['8', 1],
    ]);
  });

  it('lets go of marks from the front at its bound: one step a view, never a walk of the whole map', async () => {
    const views = counter();
    const address = (n: number) => `10.${String((n >> 16) & 255)}.${String((n >> 8) & 255)}.${String(n & 255)}`;
    for (let n = 0; n < DEDUPE_MAX; n += 1) views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req(address(n)) });
    // Every map step taken from here on is counted.
    const original = Map.prototype[Symbol.iterator];
    let steps = 0;
    Map.prototype[Symbol.iterator] = function counted(this: Map<unknown, unknown>) {
      const inner = original.call(this);
      return {
        next: () => {
          steps += 1;
          return inner.next();
        },
        [Symbol.iterator]() {
          return this;
        },
      } as never;
    };
    try {
      for (let n = DEDUPE_MAX; n < DEDUPE_MAX + 200; n += 1) views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req(address(n)) });
    } finally {
      Map.prototype[Symbol.iterator] = original;
    }
    // Two hundred new addresses at the bound: a few steps each, where a walk would take fifty thousand.
    expect(steps).toBeLessThan(200 * 4);
    // The oldest were let go (they count again), the newest are held.
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req(address(0)) });
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req(address(DEDUPE_MAX + 199)) });
    // Marks past their time go from the front first, whatever the bound.
    at = T0 + DEDUPE_MS;
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req(address(DEDUPE_MAX + 100)) });
    await views.flush();
    expect(written.reduce((sum, one) => sum + one.views, 0)).toBe(DEDUPE_MAX + 200 + 1 + 1);
  });

  it('asks the settings again for the level a few seconds after it last did, never waiting a view on it', async () => {
    let reads = 0;
    const views = createViewCounter({ add: async (count) => void written.push(count), zoneOf: async () => 'UTC', readLevel: async () => ((reads += 1), level), now: () => at });
    await views.refresh();
    expect(reads).toBe(1);
    // Switched off elsewhere: within the few seconds, the level held stands.
    level = 'off';
    at = T0 + LEVEL_FRESH_MS - 1;
    await expect(views.levelNow()).resolves.toBe('counts');
    expect(reads).toBe(1);
    // Past them, the next view asks again in the background, and the one after counts nothing.
    at = T0 + LEVEL_FRESH_MS + 1;
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('198.51.100.1') });
    // Asked by the view itself, before anything else asks.
    expect(reads).toBe(2);
    await views.levelNow();
    expect(reads).toBe(2);
    expect(views.level()).toBe('off');
    views.count({ installId: INSTALL, kind: 'page', thing: '8', request: req('198.51.100.2') });
    expect(views.pending().counts).toBe(1);
  });

  it('never lets a slow read put back a setting changed since it began', async () => {
    const reads: ((level: TrackingLevel) => void)[] = [];
    const views = createViewCounter({ add: async (count) => void written.push(count), zoneOf: async () => 'UTC', readLevel: () => new Promise((resolve) => reads.push(resolve)), now: () => at });
    // Asked while counting was off, and answered only after it was switched on here.
    const late = views.refresh();
    views.setLevel('counts');
    reads[0]!('off');
    await expect(late).resolves.toBe('counts');
    expect(views.level()).toBe('counts');
    // Two reads that end the other way round: the one begun last is the one that stands.
    const first = views.refresh();
    const second = views.refresh();
    reads[2]!('visitor');
    await expect(second).resolves.toBe('visitor');
    reads[1]!('off');
    await expect(first).resolves.toBe('visitor');
    expect(views.level()).toBe('visitor');
    // The other way: switched off here, a late read never counts anybody again.
    const third = views.refresh();
    views.setTracking(trackingOfLevel('off'));
    reads[3]!('visitor');
    await third;
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('198.51.100.1') });
    expect(views.pending().counts).toBe(0);
  });

  it('deletes every visitor once more at the first flush after this process sees the level go down from Per visitor', async () => {
    level = 'visitor';
    const views = counter();
    await views.refresh();
    await views.flush();
    expect(dropped).toBe(0);
    // Another process went down to Counts only: this one sees it at its flush, and deletes once more, once.
    level = 'counts';
    await views.flush();
    expect(dropped).toBe(1);
    await views.flush();
    expect(dropped).toBe(1);
    // Going down here, by the Privacy page's save: the next flush deletes once more too.
    level = 'visitor';
    await views.refresh();
    views.setLevel('off');
    level = 'off';
    await views.flush();
    expect(dropped).toBe(2);
  });

  it('counts nothing while Off, and writes nothing once switched off elsewhere', async () => {
    level = 'off';
    const views = counter();
    await views.refresh();
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'form-sent', thing: '7', request: req('198.51.100.1') });
    expect(views.pending().counts).toBe(0);
    // Counting here, then another process switches it off before the flush.
    level = 'counts';
    await views.refresh();
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('198.51.100.2') });
    level = 'off';
    await views.flush();
    expect(written).toEqual([]);
    expect(views.level()).toBe('off');
  });

  it('counts every sent answer, from one address and from a script alike, and drops what the table cannot hold', async () => {
    const views = counter();
    views.count({ installId: INSTALL, kind: 'form-sent', thing: '41', place: '7', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'form-sent', thing: '41', place: '7', request: req('198.51.100.1', 'curl/8.7.1') });
    views.count({ installId: undefined, kind: 'form-sent', thing: '41', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'form-sent', thing: '', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'form-sent', thing: 't'.repeat(65), request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'form-sent', thing: '41', place: 'p'.repeat(65), request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'chat-opened' as never, thing: '41', request: req('198.51.100.1') });
    await views.flush();
    expect(written).toEqual([{ installId: INSTALL, kind: 'form-sent', thing: '41', place: '7', day: '2026-11-18', views: 2 }]);
  });

  it('writes each count on the business\'s day, one row per day, and never a zero', async () => {
    // 23:50 UTC is already the 19th in Auckland and still the 18th in Los Angeles.
    at = Date.UTC(2026, 10, 18, 23, 50, 0);
    const auckland = counter({ zone: 'Pacific/Auckland' });
    auckland.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('198.51.100.1') });
    auckland.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('198.51.100.2') });
    await auckland.flush();
    expect(written).toEqual([{ installId: INSTALL, kind: 'page', thing: '7', place: '', day: '2026-11-19', views: 2 }]);
    // Nothing counted: nothing written.
    await auckland.flush();
    expect(written).toHaveLength(1);
    expect(dayIn('America/Los_Angeles', at)).toBe('2026-11-18');
    expect(dayIn('Asia/Kathmandu', Date.UTC(2026, 10, 18, 18, 15, 0))).toBe('2026-11-19');
    expect(dayIn('No/Such_Zone', at)).toBe('2026-11-18');
  });

  it('never lets a failing store reach the door, and drops that minute', async () => {
    const errors: unknown[] = [];
    const views = counter({ add: async () => Promise.reject(new Error('the store is down')), errors });
    views.count({ installId: INSTALL, kind: 'page', thing: '7', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'page', thing: '8', request: req('198.51.100.1') });
    await expect(views.flush()).resolves.toBeUndefined();
    expect(errors).toHaveLength(1);
    expect(views.pending()).toEqual({ counts: 0, visits: 0, facets: 0, visitors: 0, activity: 0 });
    // A request with nothing a counter can read still never throws into the door.
    expect(() => views.count({ installId: INSTALL, kind: 'page', thing: '7', request: { ip: undefined as never, headers: {} } })).not.toThrow();
  });

  it('keeps a visitor\'s visit only at Per visitor, only with their cookie, and never in a frame', async () => {
    level = 'visitor';
    const views = counter({ visitor: 'v'.repeat(64) });
    await views.refresh();
    views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'form-page', thing: '42', framed: true, request: req('198.51.100.1') });
    // A repeat within the window is no view, and no visit.
    views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('198.51.100.1') });
    await views.flush();
    expect(visits).toEqual([{ visitorId: 'v'.repeat(64), installId: INSTALL, kind: 'form-page', thing: '41', at: T0 }]);
    // The "yes" it carries waits to become a visitor: with keyed labels of its networks, never the address.
    expect(newcomers).toEqual([{ proof: { id: 'v'.repeat(64), saidYesAt: T0, wordingVersion: 'w-0' }, host: '', at: T0, networks: { address: expect.any(String), wide: null } }]);
    expect(JSON.stringify(newcomers)).not.toContain('198.51.100');
    // At Counts only nothing of a visitor waits, cookie or not.
    level = 'counts';
    await views.refresh();
    views.count({ installId: INSTALL, kind: 'form-page', thing: '43', request: req('198.51.100.1') });
    expect(views.pending().visits).toBe(0);
    // No cookie: no visit.
    level = 'visitor';
    const anonymous = counter();
    await anonymous.refresh();
    anonymous.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('198.51.100.1') });
    expect(anonymous.pending()).toEqual({ counts: 1, visits: 0, facets: 0, visitors: 0, activity: 0 });
  });

  it('keeps the visits of a site\'s pages and an app\'s customer side, and drops a door\'s once it stops remembering visitors', async () => {
    let tracking = trackingWith(['views', 'perVisitor', 'appScreens'], T0);
    const asked: boolean[][] = [];
    const views = createViewCounter({
      add: async (count) => void written.push(count),
      addVisits: async (list) => {
        visits.push(...list);
        return list.length;
      },
      dropOwnDoorVisits: async (offered) => void asked.push([offered('app:shop'), offered('site:bakery')]),
      zoneOf: async () => 'UTC',
      readTracking: async () => tracking,
      visitorOf: () => ({ id: 'v'.repeat(64), saidYesAt: T0, wordingVersion: 'w-0' }),
      now: () => at,
    });
    await views.refresh();
    views.count({ installId: INSTALL, kind: 'app-screen', thing: 'book', door: 'app:shop', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'row-view', thing: '7', place: 'products', door: 'app:shop', request: req('198.51.100.1') });
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'menu', door: 'site:bakery', request: req('198.51.100.1') });
    // A page in a frame keeps no visit.
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'about', door: 'site:bakery', framed: true, request: req('198.51.100.1') });
    await views.flush();
    expect(visits.map((one) => [one.kind, one.thing])).toEqual([
      ['app-screen', 'book'],
      ['row-view', '7'],
      ['site-page', 'menu'],
    ]);
    // Sites' and apps' doors are checked after the setting is first taken, then only when it changes.
    expect(asked).toEqual([[true, true]]);
    await views.flush();
    expect(asked).toEqual([[true, true]]);
    tracking = { ...tracking, doors: { 'app:shop': { perVisitor: { on: false } } } };
    at += LEVEL_FRESH_MS;
    await views.flush();
    tracking = { ...tracking, doors: { 'site:bakery': { perVisitor: { on: false } } } };
    at += LEVEL_FRESH_MS;
    await views.flush();
    expect(asked).toEqual([
      [true, true],
      [false, true],
      [true, false],
    ]);
    // Remembering off at the site: a page seen there now counts and keeps no visit.
    visits = [];
    written = [];
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'menu', door: 'site:bakery', request: req('198.51.100.9') });
    await views.flush();
    expect(written.map((one) => [one.kind, one.thing, one.views])).toEqual([['site-page', 'menu', 1]]);
    expect(visits).toEqual([]);
    // Remembering off everywhere: every visitor goes another way, and the doors are not asked again.
    tracking = trackingWith(['views'], T0);
    at += LEVEL_FRESH_MS;
    await views.flush();
    expect(asked).toHaveLength(3);
  });

  it('counts a site\'s page at the site\'s own door, never with no door, and not where that site is off', async () => {
    level = 'visitor';
    const views = counter({ visitor: 'v'.repeat(64) });
    await views.refresh();
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'menu', door: 'site:bakery', request: req('198.51.100.1') });
    // No door named: a site's page says none of its own, so nothing.
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'home', request: req('198.51.100.2') });
    // Views off at one site alone.
    const tracking = trackingWith(['views', 'perVisitor'], T0);
    views.setTracking({ ...tracking, doors: { 'site:closed': { views: { on: false } } } });
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'menu', door: 'site:closed', request: req('198.51.100.3') });
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'about', door: 'site:bakery', request: req('198.51.100.3') });
    expect(views.pending()).toEqual({ counts: 2, visits: 2, facets: 0, visitors: 0, activity: 0 });
    await views.flush();
    expect(written.map((one) => [one.kind, one.thing])).toEqual([
      ['site-page', 'menu'],
      ['site-page', 'about'],
    ]);
    // Each counted page is kept on the visitor whose cookie came with it; the uncounted ones are not.
    expect(visits.map((one) => [one.kind, one.thing])).toEqual([
      ['site-page', 'menu'],
      ['site-page', 'about'],
    ]);
  });

  it('counts each plain view of a browser that objected, never marking its address; a reload of another counts once', async () => {
    const views = createViewCounter({
      add: async (count) => void written.push(count),
      zoneOf: async () => 'UTC',
      readTracking: async () => trackingWith(['views', 'visitors', 'country'], T0),
      askOf: (request) => ({ headers: request.headers, country: 'FR', choice: request.ip === '198.51.100.1' ? { optOut: true } : {} }),
      now: () => at,
    });
    await views.refresh();
    for (let n = 0; n < 3; n += 1) {
      // "Don't measure my visits", Global Privacy Control, Do Not Track: three reloads, three views.
      views.count({ installId: INSTALL, kind: 'page', thing: 'home', request: req('198.51.100.1') });
      views.count({ installId: INSTALL, kind: 'page', thing: 'home', request: req('198.51.100.2', CHROME, { 'sec-gpc': '1' }) });
      views.count({ installId: INSTALL, kind: 'page', thing: 'home', request: req('198.51.100.3', CHROME, { dnt: '1' }) });
      views.count({ installId: INSTALL, kind: 'page', thing: 'home', request: req('198.51.100.4') });
    }
    await views.flush();
    // Nine views of the three that objected, one of the browser that reloaded.
    expect(written).toEqual([{ installId: INSTALL, kind: 'page', thing: 'home', place: '', day: '2026-11-18', views: 10 }]);
  });

  it('keeps a site\'s page its script told of on the visitor only where it counts', async () => {
    let measure: 'yes' | undefined = undefined;
    const views = createViewCounter({
      add: async (count) => void written.push(count),
      addVisits: async (list) => {
        visits.push(...list);
        return list.length;
      },
      zoneOf: async () => 'UTC',
      readTracking: async () => trackingWith(['views', 'perVisitor'], T0),
      // As the signed choice reads it: the visitor cookie is a "yes" to being remembered.
      askOf: (request, proof) => ({ headers: request.headers, country: 'FR', choice: { groups: { ...(measure === undefined ? {} : { measure }), ...(proof === null ? {} : { remember: 'yes' as const }) } } }),
      visitorOf: () => ({ id: 'v'.repeat(64), saidYesAt: T0, wordingVersion: 'w-0' }),
      now: () => at,
    });
    await views.refresh();
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'unasked', door: 'site:bakery', request: req('198.51.100.1'), beacon: true });
    measure = 'yes';
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'asked', door: 'site:bakery', request: req('198.51.100.2'), beacon: true });
    await views.flush();
    expect(written.map((one) => one.thing)).toEqual(['asked']);
    expect(visits.map((one) => [one.kind, one.thing])).toEqual([['site-page', 'asked']]);
  });

  it('counts a site\'s page its script told of only after a yes to measuring, or outside the strict countries', async () => {
    let country: string | null = 'FR';
    let measure: 'yes' | 'no' | undefined;
    const views = createViewCounter({
      add: async (count) => void written.push(count),
      zoneOf: async () => 'UTC',
      readTracking: async () => trackingWith(['views'], T0),
      askOf: (request) => ({ headers: request.headers, country, choice: measure === undefined ? {} : { groups: { measure } } }),
      now: () => at,
    });
    await views.refresh();
    const seen = (ip: string, thing: string) => views.count({ installId: INSTALL, kind: 'site-page', thing, door: 'site:bakery', request: req(ip), beacon: true });
    seen('198.51.100.1', 'fr');
    country = null;
    seen('198.51.100.2', 'unknown');
    measure = 'no';
    country = 'US';
    seen('198.51.100.3', 'us-no');
    measure = 'yes';
    country = 'DE';
    seen('198.51.100.4', 'de-yes');
    measure = undefined;
    country = 'US';
    seen('198.51.100.5', 'us');
    // The page load itself is no beacon: counted wherever views count.
    country = 'FR';
    views.count({ installId: INSTALL, kind: 'site-page', thing: 'fr-load', door: 'site:bakery', request: req('198.51.100.6') });
    await views.flush();
    expect(written.map((one) => one.thing).sort()).toEqual(['de-yes', 'fr-load', 'us', 'us-no']);
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the view counter's flush [${engine.name}]`, () => {
    let handle: MetaHandle;
    beforeEach(async () => {
      handle = await engine.make();
    });
    afterEach(async () => {
      await handle.destroy();
    });

    it('writes one row per thing, kind, place and day, and two flushes add', async () => {
      let at = T0;
      const repo = viewDaysRepo(handle.meta);
      const views = createViewCounter({ add: (count) => repo.add(count), zoneOf: async () => 'Europe/London', readLevel: async () => 'counts', now: () => at });
      for (let n = 0; n < 5; n += 1) views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req(`198.51.100.${String(n)}`) });
      views.count({ installId: INSTALL, kind: 'form-opened', thing: '41', place: '7', request: req('198.51.100.1') });
      // A quarter later, the same day: one row still.
      at = T0 + 20 * 60_000;
      views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('198.51.100.9') });
      await views.flush();
      views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('198.51.100.10') });
      await views.flush();
      expect(await repo.read({ installId: INSTALL, kind: 'form-page', things: ['41'], from: '2026-11-18', to: '2026-11-18' })).toEqual([{ installId: INSTALL, kind: 'form-page', thing: '41', place: '', day: '2026-11-18', views: 7 }]);
      expect(await repo.read({ installId: INSTALL, kind: 'form-opened', things: ['41'], from: '2026-11-18', to: '2026-11-18' })).toEqual([{ installId: INSTALL, kind: 'form-opened', thing: '41', place: '7', day: '2026-11-18', views: 1 }]);
      const rows = await handle.meta.db.selectFrom('adminium_view_days').select('views').execute();
      expect(rows.every((row) => Number(row.views) > 0)).toBe(true);
    });

    it('counts a day\'s different visitors under the day\'s salt, keeps none of them, and lets an ended day\'s salt go', async () => {
      let at = T0;
      const salts = viewSaltsRepo(handle.meta);
      const sketches = viewVisitorsRepo(handle.meta);
      const make = (on: readonly SignalId[]) =>
        createViewCounter({
          add: (count) => viewDaysRepo(handle.meta).add(count),
          visitors: { saltOf: (id, day) => salts.saltOf(id, day), merge: (key, sketch) => sketches.merge(key, sketch), forget: (id, today) => salts.forget(id, today) },
          zoneOf: async () => 'UTC',
          readTracking: async () => trackingWith(on, T0),
          now: () => at,
        });
      const views = make(['views', 'visitors']);
      await views.refresh();
      // 30 networks; each sees three pages, one of them twice (counted once in 30 minutes); a form sent is no visitor.
      for (let n = 0; n < 30; n += 1) {
        for (const thing of ['home', 'menu', 'home', 'about']) views.count({ installId: INSTALL, kind: 'page', thing, request: req(`198.51.100.${String(n)}`) });
        views.count({ installId: INSTALL, kind: 'form-sent', thing: 'f', request: req(`203.0.113.${String(n)}`) });
      }
      // The same network in another browser is another visitor.
      views.count({ installId: INSTALL, kind: 'page', thing: 'contact', request: req('198.51.100.0', FIREFOX) });
      expect(views.pending().visitors).toBe(91);
      await views.flush();
      expect(views.pending().visitors).toBe(0);
      const [day] = await sketches.days({ from: '2026-11-18', to: '2026-11-18', of: [{ installId: INSTALL, kind: 'page' }, { installId: INSTALL, kind: 'form-sent' }] });
      expect(day!.day).toBe('2026-11-18');
      // An estimate (each run's salt is new): within a few.
      expect(Math.abs(day!.about - 31)).toBeLessThanOrEqual(3);
      // Nothing of a visitor is kept: the registers alone.
      const stored = JSON.stringify(await handle.meta.db.selectFrom('adminium_view_visitors').selectAll().execute());
      expect(stored).not.toMatch(/198\.51|Mozilla|Firefox/);
      expect(await salts.held()).toEqual([{ installId: INSTALL, day: '2026-11-18' }]);
      // The next day: yesterday's salt goes with the first flush, today's is made.
      at = T0 + 86_400_000;
      views.count({ installId: INSTALL, kind: 'page', thing: 'home', request: req('198.51.100.0') });
      await views.flush();
      expect(await salts.held()).toEqual([{ installId: INSTALL, day: '2026-11-19' }]);
      // Visitors not counted: no mark, no salt, no sketch.
      const plain = make(['views']);
      await plain.refresh();
      plain.count({ installId: 'mf_other', kind: 'page', thing: 'home', request: req('198.51.100.77') });
      expect(plain.pending().visitors).toBe(0);
      await plain.flush();
      expect((await salts.held()).map((one) => one.installId)).toEqual([INSTALL]);
    });

    it('keeps nothing of a browser that sends GPC or DNT but its plain view: no day\'s visitor, no breakdown, no arrival', async () => {
      const facets = viewFacetsRepo(handle.meta);
      const salts = viewSaltsRepo(handle.meta);
      const sketches = viewVisitorsRepo(handle.meta);
      const tracking = trackingWith(['views', 'visitors', 'source', 'campaign', 'country', 'device', 'language'], T0);
      const snapshot = trackingSnapshot(tracking);
      const askOf = (request: { headers: CountInput['request']['headers'] }) => ({ headers: request.headers, country: 'US', choice: {} });
      const arrivals = createArrivals({ snapshot: () => snapshot, askOf, now: () => T0 });
      const views = createViewCounter({
        add: (count) => viewDaysRepo(handle.meta).add(count),
        addFacets: (counts) => facets.add(counts),
        visitors: { saltOf: (id, day) => salts.saltOf(id, day), merge: (key, sketch) => sketches.merge(key, sketch), forget: (id, today) => salts.forget(id, today) },
        takeArrival: (request) => arrivals.take(request),
        zoneOf: async () => 'UTC',
        readTracking: async () => tracking,
        askOf,
        now: () => T0,
      });
      await views.refresh();
      const page = (ip: string, extra: Record<string, string>) => ({ ...req(ip, CHROME, extra), host: 'shop.example', url: '/?utm_source=news' });
      for (const [ip, extra] of [
        ['198.51.100.1', { 'sec-gpc': '1' }],
        ['198.51.100.2', { dnt: '1' }],
      ] as const) {
        arrivals.note({ ...page(ip, { ...extra, referer: 'https://blog.example/post' }), method: 'GET' }, ['pages']);
        views.count({ installId: INSTALL, kind: 'page', thing: 'home', request: page(ip, extra) });
        expect(arrivals.take(page(ip, extra))).toBeNull();
      }
      await views.flush();
      expect(await viewDaysRepo(handle.meta).read({ installId: INSTALL, kind: 'page', things: ['home'], from: '2026-11-18', to: '2026-11-18' })).toMatchObject([{ views: 2 }]);
      expect(await handle.meta.db.selectFrom('adminium_view_facets').selectAll().execute()).toEqual([]);
      expect(await handle.meta.db.selectFrom('adminium_view_visitors').selectAll().execute()).toEqual([]);
      expect(await salts.held()).toEqual([]);
      // The same view without the signal keeps each of them.
      arrivals.note({ ...page('198.51.100.3', { referer: 'https://blog.example/post' }), method: 'GET' }, ['pages']);
      views.count({ installId: INSTALL, kind: 'page', thing: 'home', request: page('198.51.100.3', {}) });
      await views.flush();
      const dims = (await handle.meta.db.selectFrom('adminium_view_facets').select('dim').execute()).map((row) => row.dim).sort();
      expect(dims).toEqual(['browser', 'country', 'device', 'language', 'os', 'source', 'utm_campaign', 'utm_medium', 'utm_source']);
      expect(await handle.meta.db.selectFrom('adminium_view_visitors').selectAll().execute()).toHaveLength(1);
    });

    it('writes a visitor\'s visits in the same flush, and drops those of a visitor gone since', async () => {
      const visitors = visitorsRepo(handle.meta);
      await visitors.create({ id: 'a'.repeat(64), host: 'crm.meridian.example', saidYesAt: T0, wordingVersion: 'w1' });
      let who = 'a'.repeat(64);
      const views = createViewCounter({
        add: (count) => viewDaysRepo(handle.meta).add(count),
        addVisits: (list) => visitors.addVisits(list),
        zoneOf: async () => 'UTC',
        readLevel: async () => 'visitor',
        visitorOf: () => ({ id: who, saidYesAt: T0, wordingVersion: 'w1' }),
        now: () => T0,
      });
      await views.refresh();
      views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('198.51.100.1') });
      who = 'b'.repeat(64);
      views.count({ installId: INSTALL, kind: 'form-page', thing: '41', request: req('198.51.100.2') });
      await views.flush();
      expect((await visitors.visitsOf(['a'.repeat(64), 'b'.repeat(64)], 10)).count).toBe(1);
    });

    it('keeps a site\'s pages on a visitor who said yes, only with their cookie, and lets them go with the visitor or the door', async () => {
      const secret = 'a-test-secret-of-enough-length-for-the-keys-0123456789';
      let now = T0;
      const settings = settingsRepo(handle.meta);
      await settings.set('privacy.businessName', 'Marrow Lane Ltd');
      await settings.set('privacy.noticeUrl', 'https://marrow.example/privacy');
      const remembering = trackingWith(['views', 'perVisitor'], T0 - 60_000);
      await settings.set('analytics.tracking', remembering);
      const site = await manifestsRepo(handle.meta, { encrypt: (value) => value, decrypt: (value) => value }).install({ manifestKey: 'bakery', version: '1.0.0', kind: 'app', source: 'file', document: { key: 'bakery' } });
      const counting = await createCounting({ meta: handle.meta, secret, log: { warn: () => undefined, info: () => undefined }, now: () => now });
      const visitors = visitorsRepo(handle.meta);
      // The cookie a yes to being remembered made (`POST /x/choice`).
      const yes = newVisitor(visitorKey(secret), { at: T0 - 1_000, wordingVersion: `w-${'0'.repeat(24)}` });
      const cookie = `${visitorCookieName({ protocol: 'https' })}=${yes.value}`;
      const page = (thing: string, ip: string, withCookie: string | null = cookie) =>
        counting.counter.count({ installId: site.row.id, kind: 'site-page', thing, door: 'site:bakery', request: { ip, protocol: 'https', host: 'marrow.example', headers: { 'user-agent': CHROME, ...(withCookie === null ? {} : { cookie: withCookie }) } } });

      page('home', '198.51.100.1');
      page('menu', '198.51.100.1');
      // Without the cookie: counted, kept on nobody.
      page('about', '198.51.100.2', null);
      await counting.counter.flush();
      expect((await visitors.find(yes.proof.id))?.host).toBe('marrow.example');
      const kept = await visitors.visitsOf([yes.proof.id], 10);
      expect(kept.visits.map((one) => [one.kind, one.thing])).toEqual([
        ['site-page', 'home'],
        ['site-page', 'menu'],
      ]);
      expect(await visitors.counts()).toEqual({ visitors: 1, visits: 2 });

      // "Delete my history": the visitor goes with every page they saw.
      expect(await visitors.forget(yes.proof.id)).toEqual({ visitors: 1, visits: 2 });

      // Another visitor's yes, then remembering turned off at the site alone: what was kept there goes at the next flush.
      now += 10 * 60_000;
      const again = newVisitor(visitorKey(secret), { at: now - 1_000, wordingVersion: `w-${'0'.repeat(24)}` });
      page('contact', '198.51.100.4', `${visitorCookieName({ protocol: 'https' })}=${again.value}`);
      await counting.counter.flush();
      expect((await visitors.counts()).visits).toBe(1);
      await settings.set('analytics.tracking', { ...remembering, doors: { 'site:bakery': { perVisitor: { on: false } } } });
      now += 60_000;
      await counting.counter.flush();
      expect((await visitors.counts()).visits).toBe(0);
      // And a page seen there now keeps nothing.
      page('menu', '198.51.100.3');
      await counting.counter.flush();
      expect((await visitors.counts()).visits).toBe(0);
    });
  });
}
