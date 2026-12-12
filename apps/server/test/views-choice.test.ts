// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a visitor said (`views/choice.ts`), with no store: the signed `adm_choice` cookie round-trips and
 * a value this server did not make (changed by a byte, signed under another key, too long, of another shape) says
 * nothing; a "yes" to words since changed is no answer while a "no" stays; the visitor cookie is a "yes" to being
 * remembered unless the visitor said "no" to it; the country is read only with a trusted proxy and is never a header;
 * the block a page is told lists the groups to ask, the sheet's groups, the footer and its notice line, and each
 * measure's decision; decisions follow this order (the visitor's own answer, then GPC/DNT, then the asking) and
 * O1 B's floor (a lowering only outside the strict countries, unknown counts as inside, a customer never below
 * "yes"); and every measure but plain views is held off while the privacy notice is not set.
 */
import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { groupVersion, trackingWith, type AnalyticsTracking } from '@adminium/meta';

import {
  CHOICE_COOKIE,
  CHOICE_COOKIE_PLAIN,
  choiceBlockOf,
  choiceValue,
  createChoices,
  groupVersions,
  readChoiceValue,
  storedChoiceOf,
  visitorChoiceOf,
  type StoredChoice,
} from '../src/views/choice.js';
import { setCountryTableForTests } from '../src/views/geo.js';
import { decodeCountryTable, encodeCountryTable } from '../src/views/geo-table.js';
import { trackingSnapshot } from '../src/views/signals.js';
import { newVisitor, visitorKey } from '../src/views/visitor.js';

const KEY = visitorKey('a-test-secret-of-enough-length-for-the-key-0001');
const OTHER = visitorKey('another-secret-of-enough-length-for-the-key-002');
const AT = Date.UTC(2026, 11, 10, 12, 0, 0);

function setting(on: Parameters<typeof trackingWith>[0], change?: (tracking: AnalyticsTracking) => void): AnalyticsTracking {
  const tracking = trackingWith(on, AT);
  change?.(tracking);
  return tracking;
}

describe('the choice cookie', () => {
  const choice: StoredChoice = { groups: { measure: { said: 'yes', at: AT, version: `g-${'a'.repeat(24)}` }, remember: { said: 'no', at: AT, version: `g-${'b'.repeat(24)}` } }, optOut: true };

  it('round-trips what was said, to the second, and holds no id', () => {
    const value = choiceValue(KEY, choice);
    expect(readChoiceValue(KEY, value)).toEqual(choice);
    // Two browsers that said the same at the same second hold the same value: nothing in it names one.
    expect(choiceValue(KEY, choice)).toBe(value);
    expect(value.length).toBeLessThan(300);
  });

  it('says nothing for a value this server did not make', () => {
    const value = choiceValue(KEY, choice);
    expect(readChoiceValue(OTHER, value)).toBeNull();
    const [body, mac] = value.split('.') as [string, string];
    const changed = Buffer.from(body, 'base64url').toString('utf8').replace('"n"', '"y"');
    expect(readChoiceValue(KEY, `${Buffer.from(changed).toString('base64url')}.${mac}`)).toBeNull();
    expect(readChoiceValue(KEY, `${body}.${mac.slice(0, -2)}`)).toBeNull();
    // The same MAC bits spelt otherwise (a last character's unread bits set) is not the MAC.
    const last = 'AQgw'.indexOf(mac.slice(-1)) === -1 ? mac.slice(-1) : String.fromCharCode(mac.charCodeAt(mac.length - 1) + 1);
    expect(Buffer.from(`${mac.slice(0, -1)}${last}`, 'base64url')).toEqual(Buffer.from(mac, 'base64url'));
    expect(readChoiceValue(KEY, `${body}.${mac.slice(0, -1)}${last}`)).toBeNull();
    expect(readChoiceValue(KEY, 'x'.repeat(700))).toBeNull();
    expect(readChoiceValue(KEY, 'no-dot-here')).toBeNull();
    // Signed, but of another shape.
    const odd = Buffer.from(JSON.stringify({ v: 1, g: { measure: ['y', 1, 'nope'] } })).toString('base64url');
    const signed = `${odd}.${createHmac('sha256', KEY).update('adm_choice1').update(odd).digest().subarray(0, 16).toString('base64url')}`;
    expect(readChoiceValue(KEY, signed)).toBeNull();
  });

  it('is read under its name for the address: __Host- on https, plain on http', () => {
    const value = choiceValue(KEY, choice);
    expect(storedChoiceOf(KEY, { headers: { cookie: `a=1; ${CHOICE_COOKIE}=${value}` }, protocol: 'https' })).toEqual(choice);
    expect(storedChoiceOf(KEY, { headers: { cookie: `${CHOICE_COOKIE_PLAIN}=${value}` }, protocol: 'https' })).toBeNull();
    expect(storedChoiceOf(KEY, { headers: { cookie: `${CHOICE_COOKIE_PLAIN}=${value}` }, protocol: 'http' })).toEqual(choice);
  });
});

describe('what a visitor said, as decisions read it', () => {
  const tracking = setting(['views', 'referrer', 'measure', 'perVisitor']);
  const versions = groupVersions(tracking);

  it('voids a yes to words since changed, keeps a no whatever the words', () => {
    const stored: StoredChoice = {
      groups: { measure: { said: 'yes', at: AT, version: versions.measure }, remember: { said: 'no', at: AT, version: 'g-000000000000000000000000' }, link: { said: 'yes', at: AT, version: 'g-000000000000000000000000' } },
      optOut: false,
    };
    expect(visitorChoiceOf(stored, versions, null)).toEqual({ groups: { measure: 'yes', remember: 'no' }, optOut: false });
    // Turning on another measure of the group asks it again; changing a keeping time does not.
    const more = setting(['views', 'referrer', 'measure', 'clicks', 'perVisitor']);
    expect(groupVersion(more, 'measure')).not.toBe(versions.measure);
    expect(groupVersions(more).remember).toBe(versions.remember);
    const kept = setting(['views', 'referrer', 'measure', 'perVisitor'], (one) => (one.signals.measure.months = 3));
    expect(groupVersions(kept)).toEqual(versions);
  });

  it('reads the visitor cookie as a yes to being remembered, unless they said no to it', () => {
    const proof = newVisitor(KEY, { at: AT, wordingVersion: `w-${'c'.repeat(24)}` }).proof;
    expect(visitorChoiceOf(null, versions, proof).groups).toEqual({ remember: 'yes' });
    expect(visitorChoiceOf({ groups: { remember: { said: 'no', at: AT, version: versions.remember } }, optOut: false }, versions, proof).groups).toEqual({ remember: 'no' });
  });
});

describe('the country a decision reads', () => {
  it('reads the table for a public address, and is unknown for a private one or a forwarded header no proxy is trusted for', () => {
    const snap = trackingSnapshot(setting(['views']));
    const read = decodeCountryTable(encodeCountryTable([{ first: '8.8.8.0', last: '8.8.8.255', country: 'US' }, { first: '5.1.0.0', last: '5.1.255.255', country: 'DE' }], '2026-11'));
    if (!('table' in read)) throw new Error('the test table did not read');
    setCountryTableForTests({ state: 'ready', table: read.table, path: '-' });
    try {
      const plain = createChoices({ key: KEY, snapshot: () => snap, trustProxy: false });
      expect(plain.askOf({ ip: '8.8.8.8', headers: {} }).country).toBe('US');
      expect(plain.askOf({ ip: '5.1.2.3', headers: {} }).country).toBe('DE');
      expect(plain.askOf({ ip: '192.168.1.4', headers: {} }).country).toBeNull();
      expect(plain.askOf({ ip: '8.8.8.8', headers: { 'x-forwarded-for': '5.1.2.3' } }).country).toBeNull();
      // A country header is never read.
      expect(plain.askOf({ ip: '192.168.1.4', headers: { 'cf-ipcountry': 'US' } }).country).toBeNull();
      const trusted = createChoices({ key: KEY, snapshot: () => snap, trustProxy: true });
      expect(trusted.askOf({ ip: '8.8.8.8', headers: { 'x-forwarded-for': '8.8.8.8' } }).country).toBe('US');
    } finally {
      setCountryTableForTests(null);
    }
  });
});

describe('the block a page is told, and the decisions in it', () => {
  const ask = { headers: {}, country: null, choice: {} };

  it('asks the groups whose measures ask first, lists those that tell, and shows the footer beyond plain views', () => {
    const snap = trackingSnapshot(setting(['views', 'visitors', 'referrer', 'measure', 'perVisitor']));
    const block = choiceBlockOf(snap, 'pages', ask);
    expect(block.ask.sort()).toEqual(['measure', 'remember']);
    expect(block.groups.sort()).toEqual(['measure', 'remember']);
    expect(block.footer).toBe(true);
    // The full referring address asks first, with the rest of its group: nothing tells.
    expect(block.notice).toBe(false);
    expect(block.decisions).toEqual({ views: 'count', visitors: 'count', referrer: 'ask', measure: 'ask', perVisitor: 'ask' });
    // A measure set to tell (stricter than its class): the footer's line.
    const telling = trackingSnapshot(setting(['views', 'visitors'], (one) => (one.signals.visitors.consent = 'notice')));
    expect(choiceBlockOf(telling, 'pages', ask)).toMatchObject({ notice: true, decisions: { visitors: 'count' } });
    // Views alone: no footer, nothing asked.
    expect(choiceBlockOf(trackingSnapshot(setting(['views'])), 'pages', ask)).toMatchObject({ ask: [], groups: [], footer: false, notice: false, decisions: { views: 'count' } });
  });

  it('follows the visitor first, then GPC, then the asking', () => {
    const snap = trackingSnapshot(setting(['views', 'visitors', 'referrer', 'measure']));
    const gpc = { 'sec-gpc': '1' };
    // GPC: "Don't measure my visits", every measure but plain views, totals included.
    expect(choiceBlockOf(snap, 'pages', { headers: gpc, country: null, choice: {} })).toMatchObject({ gpc: true, decisions: { views: 'count', visitors: 'skip', referrer: 'skip', measure: 'skip' } });
    // An explicit yes overrides GPC; DNT reads as GPC does.
    expect(snap.decide('measure', 'pages', { headers: { dnt: '1' }, country: null, choice: { groups: { measure: 'yes' } } })).toBe('count');
    // "Don't measure my visits" stops everything but plain views, a yes included.
    expect(choiceBlockOf(snap, 'pages', { headers: {}, country: null, choice: { groups: { measure: 'yes' }, optOut: true } }).decisions).toEqual({ views: 'count', visitors: 'skip', referrer: 'skip', measure: 'skip' });
    // GPC not honoured, a lowering: outside the strict countries the asking holds; inside, or unknown, GPC still stops all.
    const loose = trackingSnapshot(setting(['views', 'visitors', 'referrer', 'measure'], (one) => (one.leaveOut.honourGpc = false)));
    expect(choiceBlockOf(loose, 'pages', { headers: gpc, country: 'US', choice: {} })).toMatchObject({ gpc: false, decisions: { views: 'count', visitors: 'count', referrer: 'ask', measure: 'ask' } });
    for (const country of ['FR', null]) {
      expect(choiceBlockOf(loose, 'pages', { headers: gpc, country, choice: {} })).toMatchObject({ gpc: true, decisions: { views: 'count', visitors: 'skip', referrer: 'skip', measure: 'skip' } });
    }
  });

  it('applies a lowering only outside the strict countries, unknown inside, never to a customer (O1 B)', () => {
    const lowered = trackingSnapshot(
      setting(['views', 'measure', 'customer'], (one) => {
        one.signals.measure.consent = 'none';
        one.signals.customer.consent = 'none';
      }),
    );
    expect(lowered.decide('measure', 'pages', { headers: {}, country: 'US', choice: {} })).toBe('count');
    expect(lowered.decide('measure', 'pages', { headers: {}, country: 'DE', choice: {} })).toBe('ask');
    expect(lowered.decide('measure', 'pages', { headers: {}, country: 'CH', choice: {} })).toBe('ask');
    expect(lowered.decide('measure', 'pages', { headers: {}, country: null, choice: {} })).toBe('ask');
    expect(lowered.decide('customer', 'app:shop', { headers: {}, country: 'US', choice: {} })).toBe('ask');
    expect(lowered.askingOf('measure', 'pages', { country: 'US' })).toBe('none');
    expect(lowered.askingOf('measure', 'pages', { country: 'FR' })).toBe('yes');
    // A region rule that asks for more holds in its countries; unknown takes the strictest of every rule.
    const ruled = trackingSnapshot(setting(['views', 'visitors'], (one) => (one.regions = [{ name: 'California', countries: ['US'], consent: { visitors: 'yes' } }])));
    expect(ruled.decide('visitors', 'pages', { headers: {}, country: 'US', choice: {} })).toBe('ask');
    expect(ruled.decide('visitors', 'pages', { headers: {}, country: 'BR', choice: {} })).toBe('count');
    expect(ruled.decide('visitors', 'pages', { headers: {}, country: null, choice: {} })).toBe('ask');
  });

  it('holds every measure but plain views off while the privacy notice is not set', () => {
    const tracking = setting(['views', 'visitors', 'source', 'perVisitor']);
    const unready = trackingSnapshot(tracking, { noticeReady: false });
    expect(unready.offered('views', 'pages')).toBe(true);
    expect(unready.offered('visitors', 'pages')).toBe(false);
    expect(unready.offered('perVisitor', 'pages')).toBe(false);
    expect(choiceBlockOf(unready, 'pages', ask)).toMatchObject({ footer: false, decisions: { views: 'count' } });
    expect(trackingSnapshot(tracking).offered('visitors', 'pages')).toBe(true);
  });
});
