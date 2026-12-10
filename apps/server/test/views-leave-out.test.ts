// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Leave out (plan 89 C5), with no store: an address or CIDR range of either family is read as typed and an IPv4
 * address mapped into IPv6 as itself; a query parameter is matched by name in the address asked for or in the page's
 * (the Referer), case aside; a request a stranger's door marked before letting go of its session reads as staff, and
 * so does one still holding it; the setting refuses a range or a name it cannot read; and the counter and the
 * arrivals leave such a view out before any lookup: the country is never asked.
 */
import { describe, expect, it } from 'vitest';

import { analyticsTrackingSchema, trackingWith, type AnalyticsTracking } from '@adminium/meta';

import { createArrivals } from '../src/views/arrival.js';
import { createViewCounter, type CountedRequest } from '../src/views/counter.js';
import { isStaffRequest, leaveOutOf, markStaff, parseRange } from '../src/views/leave-out.js';
import { trackingSnapshot } from '../src/views/signals.js';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const leaving = (leaveOut: Partial<AnalyticsTracking['leaveOut']>, on: Parameters<typeof trackingWith>[0] = ['views']): AnalyticsTracking => {
  const tracking = trackingWith(on, 1);
  return { ...tracking, leaveOut: { ...tracking.leaveOut, ...leaveOut } };
};

describe('leave out', () => {
  it('reads an address or a range of either family, and nothing else', () => {
    expect(parseRange('203.0.113.0/24')).toEqual({ address: '203.0.113.0', prefix: 24, family: 'ipv4' });
    expect(parseRange('2001:db8::/32')).toEqual({ address: '2001:db8::', prefix: 32, family: 'ipv6' });
    expect(parseRange(' 198.51.100.7 ')).toEqual({ address: '198.51.100.7', prefix: 32, family: 'ipv4' });
    for (const bad of ['203.0.113.0/33', '2001:db8::/129', 'example.com', '10.0.0.0/x', '10.0.0/8', '']) expect([bad, parseRange(bad)]).toEqual([bad, null]);
  });

  it('leaves out an address in a range, mapped or not, and a query parameter by name in the address or the page\'s', () => {
    const out = leaveOutOf(leaving({ ranges: ['203.0.113.0/24', '198.51.100.7', '2001:db8::/32'], queryParams: ['Internal', 'utm_test'] }));
    const at = (ip: string, url = '/x', referer?: string) => out.leaves({ ip, url, headers: referer === undefined ? {} : { referer } });
    expect([at('203.0.113.200'), at('::ffff:203.0.113.9'), at('198.51.100.7'), at('2001:db8:1::1')]).toEqual([true, true, true, true]);
    expect([at('203.0.114.1'), at('198.51.100.8'), at('2001:db9::1'), at('not an address')]).toEqual([false, false, false, false]);
    expect([at('192.0.2.1', '/x?internal'), at('192.0.2.1', '/x?a=1&INTERNAL=0'), at('192.0.2.1', '/x?utm%5Ftest=1')]).toEqual([true, true, true]);
    expect(at('192.0.2.1', '/x', 'https://shop.example/menu?internal=1#top')).toBe(true);
    expect([at('192.0.2.1', '/x?internals=1'), at('192.0.2.1', '/x#internal'), at('192.0.2.1', '/internal')]).toEqual([false, false, false]);
    expect(leaveOutOf(leaving({})).leaves({ ip: '203.0.113.1', headers: {} })).toBe(false);
    expect(leaveOutOf(leaving({ staff: true })).staff).toBe(true);
  });

  it('knows staff by the stranger door\'s mark, or by a session still held', () => {
    const marked = {};
    expect(isStaffRequest(marked)).toBe(false);
    markStaff(marked);
    expect(isStaffRequest(marked)).toBe(true);
    expect(isStaffRequest({ user: { id: 'u' }, session: { id: 's' } })).toBe(true);
    expect(isStaffRequest({ user: null, session: null })).toBe(false);
  });

  it('refuses a range or a parameter name the setting cannot read', () => {
    expect(analyticsTrackingSchema.safeParse(leaving({ ranges: ['203.0.113.0/24', '2001:db8::/48'], queryParams: ['internal', 'a[b].c-d_e'] })).success).toBe(true);
    expect(analyticsTrackingSchema.safeParse(leaving({ ranges: ['203.0.113.0/40'] })).success).toBe(false);
    expect(analyticsTrackingSchema.safeParse(leaving({ ranges: ['office'] })).success).toBe(false);
    expect(analyticsTrackingSchema.safeParse(leaving({ ranges: Array.from({ length: 51 }, (_, i) => `10.0.${String(i)}.0/24`) })).success).toBe(false);
    expect(analyticsTrackingSchema.safeParse(leaving({ queryParams: ['a b'] })).success).toBe(false);
    expect(analyticsTrackingSchema.safeParse(leaving({ queryParams: Array.from({ length: 21 }, (_, i) => `p${String(i)}`) })).success).toBe(false);
  });

  it('leaves the view out at the counter and the arrivals before the country is asked', async () => {
    const tracking = leaving({ ranges: ['203.0.113.0/24'], staff: true, queryParams: ['internal'] }, ['views', 'source', 'country']);
    let asked = 0;
    const written: unknown[] = [];
    const counter = createViewCounter({
      add: async (count) => void written.push(count),
      zoneOf: async () => 'UTC',
      readTracking: async () => tracking,
      askOf: (request) => ((asked += 1), { headers: request.headers, country: 'DE', choice: {} }),
    });
    await counter.refresh();
    const req = (ip: string, more: Partial<CountedRequest> = {}): CountedRequest => ({ ip, headers: { 'user-agent': CHROME }, ...more });
    counter.count({ installId: 'mf_1', kind: 'page', thing: 'home', request: req('203.0.113.4') });
    counter.count({ installId: 'mf_1', kind: 'page', thing: 'home', request: req('192.0.2.1', { url: '/x/pages/home?internal' }) });
    const staff = req('192.0.2.2');
    markStaff(staff);
    counter.count({ installId: 'mf_1', kind: 'page', thing: 'home', request: staff });
    expect(asked).toBe(0);
    expect(counter.pending().counts).toBe(0);
    counter.count({ installId: 'mf_1', kind: 'page', thing: 'home', request: req('192.0.2.3') });
    expect([asked, counter.pending().counts]).toEqual([1, 1]);

    let arrivalsAsked = 0;
    const arrivals = createArrivals({ snapshot: () => trackingSnapshot(tracking), askOf: (request) => ((arrivalsAsked += 1), { headers: request.headers, country: null, choice: {} }) });
    arrivals.note({ ip: '203.0.113.9', url: '/', headers: { 'user-agent': CHROME, referer: 'https://www.google.com/' } }, ['pages']);
    arrivals.note({ ip: '192.0.2.9', url: '/?internal=yes', headers: { 'user-agent': CHROME, referer: 'https://www.google.com/' } }, ['pages']);
    expect([arrivalsAsked, arrivals.size()]).toEqual([0, 0]);
    arrivals.note({ ip: '192.0.2.10', url: '/', headers: { 'user-agent': CHROME, referer: 'https://www.google.com/' } }, ['pages']);
    expect(arrivals.size()).toBe(1);
  });
});
