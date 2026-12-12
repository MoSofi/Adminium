// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a counted view says about its browser, with no store: the device type, browser
 * and system from the user agent and the default client hints, each from its closed list; the language's base tag
 * from a closed list; the full referring address with its host and first two segments, a personal-looking segment
 * blanked, search, social and webmail kept as host alone; and the counter writing one value per dimension of each
 * measure that counts, every view, `(unknown)` for a country not known, nothing for a measure that is off.
 */
import { describe, expect, it } from 'vitest';

import { trackingWith, type ViewFacetCount } from '@adminium/meta';

import { arrivalOf, createArrivals, referrerOf } from '../src/views/arrival.js';
import { createViewCounter, UNKNOWN_COUNTRY, type CountedRequest } from '../src/views/counter.js';
import { BROWSERS, DEVICES, SYSTEMS, browserOf, deviceOf, languageOf, systemOf } from '../src/views/facets.js';
import { trackingSnapshot } from '../src/views/signals.js';

const CHROME_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const SAFARI_IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const FIREFOX_LINUX = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';
const EDGE_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
const SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36';
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CHROMEBOOK = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const of = (ua: string, more: Record<string, string> = {}) => ({ 'user-agent': ua, ...more });

describe('device, browser and system', () => {
  it('reads each from its closed list', () => {
    expect([deviceOf(of(CHROME_WIN)), browserOf(of(CHROME_WIN)), systemOf(of(CHROME_WIN))]).toEqual(['desktop', 'chrome', 'windows']);
    expect([deviceOf(of(SAFARI_IPHONE)), browserOf(of(SAFARI_IPHONE)), systemOf(of(SAFARI_IPHONE))]).toEqual(['mobile', 'safari', 'ios']);
    expect([deviceOf(of(SAFARI_IPAD)), systemOf(of(SAFARI_IPAD))]).toEqual(['tablet', 'ios']);
    expect([deviceOf(of(FIREFOX_LINUX)), browserOf(of(FIREFOX_LINUX)), systemOf(of(FIREFOX_LINUX))]).toEqual(['desktop', 'firefox', 'linux']);
    expect([browserOf(of(EDGE_MAC)), systemOf(of(EDGE_MAC))]).toEqual(['edge', 'macos']);
    expect([deviceOf(of(SAMSUNG)), browserOf(of(SAMSUNG)), systemOf(of(SAMSUNG))]).toEqual(['mobile', 'samsung', 'android']);
    expect(deviceOf(of(ANDROID_TABLET))).toBe('tablet');
    expect(systemOf(of(CHROMEBOOK))).toBe('chromeos');
    expect([deviceOf({}), browserOf({}), systemOf({})]).toEqual(['other', 'other', 'other']);
    expect([browserOf(of('curl/8.0')), systemOf(of('curl/8.0'))]).toEqual(['other', 'other']);
  });

  it('reads the default client hints first, never a version', () => {
    const hints = { 'sec-ch-ua': '"Microsoft Edge";v="131", "Chromium";v="131", "Not_A Brand";v="24"', 'sec-ch-ua-mobile': '?0', 'sec-ch-ua-platform': '"Windows"' };
    expect([deviceOf(of(CHROME_WIN, hints)), browserOf(of(CHROME_WIN, hints)), systemOf(of(CHROME_WIN, hints))]).toEqual(['desktop', 'edge', 'windows']);
    expect(systemOf(of(CHROME_WIN, { 'sec-ch-ua-platform': '"Chrome OS"' }))).toBe('chromeos');
    expect(systemOf(of(CHROME_WIN, { 'sec-ch-ua-platform': '"Fuchsia"' }))).toBe('other');
    expect(deviceOf(of(CHROME_WIN, { 'sec-ch-ua-mobile': '?1' }))).toBe('mobile');
    for (const ua of [CHROME_WIN, SAFARI_IPHONE, SAMSUNG, 'x'.repeat(5000)]) {
      expect(DEVICES).toContain(deviceOf(of(ua)));
      expect(BROWSERS).toContain(browserOf(of(ua)));
      expect(SYSTEMS).toContain(systemOf(of(ua)));
    }
  });
});

describe('language', () => {
  it('keeps the first tag\'s base language from the closed list', () => {
    expect(languageOf({ 'accept-language': 'de-CH,de;q=0.9,en;q=0.8' })).toBe('de');
    expect(languageOf({ 'accept-language': 'ZH-tw' })).toBe('zh');
    expect(languageOf({ 'accept-language': 'en' })).toBe('en');
    expect(languageOf({ 'accept-language': '*' })).toBe('(none)');
    expect(languageOf({ 'accept-language': 'xx-YY' })).toBe('(none)');
    expect(languageOf({ 'accept-language': 'Robert@example' })).toBe('(none)');
    expect(languageOf({})).toBe('(none)');
  });
});

describe('the full referring address', () => {
  it('keeps the host and the first two segments, blanks what may name a person, and drops query and fragment', () => {
    expect(referrerOf('https://www.Blog.example/posts/2026/winter-mugs?ref=x#top', 'shop.example')).toBe('blog.example/posts/2026');
    expect(referrerOf('https://blog.example/', 'shop.example')).toBe('blog.example');
    expect(referrerOf('https://forum.example/users/alice@mail.example/threads', 'shop.example')).toBe('forum.example/users/*');
    expect(referrerOf('https://crm.example/contacts/1234567', 'shop.example')).toBe('crm.example/contacts/*');
    expect(referrerOf('https://app.example/0d9f3b1e-2a4c-4f6b-9b7e-1c2d3e4f5a6b/edit', 'shop.example')).toBe('app.example/*/edit');
    expect(referrerOf('https://reset.example/token/AbCdEfGhIjKlMnOpQrStUvWxYz012345', 'shop.example')).toBe('reset.example/token/*');
  });

  it('keeps search, social and webmail as their host alone, and the page\'s own host as direct', () => {
    expect(referrerOf('https://www.google.de/search?q=my+name', 'shop.example')).toBe('google');
    expect(referrerOf('https://www.facebook.com/alice.smith/posts/1', 'shop.example')).toBe('facebook');
    expect(referrerOf('https://mail.google.com/mail/u/0/#inbox/FMfcgz', 'shop.example')).toBe('google');
    expect(referrerOf('https://outlook.live.com/mail/0/inbox/id/AQMk', 'shop.example')).toBe('outlook.live.com');
    expect(referrerOf('https://webmail.provider.example/?_task=mail&_uid=12', 'shop.example')).toBe('webmail.provider.example');
    expect(referrerOf('https://shop.example/basket', 'shop.example')).toBe('(direct)');
    expect(referrerOf('', 'shop.example')).toBe('(direct)');
    expect(referrerOf('not a url', 'shop.example')).toBe('(other)');
    expect(referrerOf(`https://long.example/${'a'.repeat(300)}/${'b'.repeat(300)}`, undefined).length).toBeLessThanOrEqual(255);
  });

  it('comes with the arrival', () => {
    expect(arrivalOf({ url: '/', headers: { referer: 'https://blog.example/a/b/c' }, host: 'shop.example' }).referrer).toBe('blog.example/a/b');
  });
});

describe('the counter writes each breakdown that counts', () => {
  const request = (ip: string, more: Record<string, string> = {}): CountedRequest => ({ ip, headers: { 'user-agent': SAFARI_IPHONE, 'accept-language': 'fr-FR', ...more } });

  it('one value per dimension, every counted view; a country not known as (unknown); nothing for a measure off', async () => {
    const written: ViewFacetCount[] = [];
    const tracking = trackingWith(['views', 'country', 'device', 'language', 'referrer'], 1);
    const snapshot = () => trackingSnapshot(tracking);
    // The full referring address asks first: this browser said yes to measuring the site.
    const arrivals = createArrivals({ snapshot, askOf: (one) => ({ headers: one.headers, country: 'FR', choice: { groups: { measure: 'yes' } } }) });
    const counter = createViewCounter({
      add: async () => {},
      addFacets: async (counts) => void written.push(...counts),
      takeArrival: (one) => arrivals.take(one),
      zoneOf: async () => 'UTC',
      readTracking: async () => tracking,
      askOf: (one) => ({ headers: one.headers, country: one.ip === '203.0.113.9' ? null : 'FR', choice: { groups: { measure: 'yes' } } }),
    });
    await counter.refresh();
    arrivals.note({ ip: '198.51.100.1', url: '/', headers: { ...request('198.51.100.1').headers, referer: 'https://blog.example/mugs/best' }, host: 'shop.example' }, ['pages']);
    counter.count({ installId: 'mf_1', kind: 'page', thing: 'home', request: { ...request('198.51.100.1'), host: 'shop.example' } });
    counter.count({ installId: 'mf_1', kind: 'page', thing: 'about', request: { ...request('198.51.100.1'), host: 'shop.example' } });
    counter.count({ installId: 'mf_1', kind: 'page', thing: 'home', request: request('203.0.113.9', { 'user-agent': CHROME_WIN, 'accept-language': 'de' }) });
    counter.count({ installId: 'mf_1', kind: 'form-sent', thing: 'f', request: request('203.0.113.10') });
    await counter.flush();
    const sum = new Map<string, number>();
    for (const one of written) sum.set(`${one.dim}=${one.value}`, (sum.get(`${one.dim}=${one.value}`) ?? 0) + one.views);
    expect(Object.fromEntries([...sum].sort())).toEqual({
      'browser=chrome': 1,
      'browser=safari': 2,
      [`country=${UNKNOWN_COUNTRY}`]: 1,
      'country=FR': 2,
      'device=desktop': 1,
      'device=mobile': 2,
      'language=de': 1,
      'language=fr': 2,
      'os=ios': 2,
      'os=windows': 1,
      'referrer=blog.example/mugs/best': 1,
    });
    expect(written.every((one) => one.door === 'pages')).toBe(true);
  });
});
