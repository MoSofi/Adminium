// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `decide()` over every part that can change its answer: a measure off, a place's own value, a place left
 * out, views off, the class's asking, a place's and a region's asking, an unknown country, the O1 floor, a known
 * customer, the visitor's own choice, "Don't measure my visits", and GPC/DNT read as it, honoured or not (not
 * honouring them stops at the strict regions' border).
 */
import { describe, expect, it } from 'vitest';

import { SIGNAL_IDS, freshTracking, trackingWith, type AnalyticsTracking, type ConsentMode, type SignalId } from '@adminium/meta';

import { knownOutsideStrict, sendsGpc, trackingSnapshot, type DecideRequest } from '../src/views/signals.js';

const T0 = 1_765_000_000_000;
const plain: DecideRequest = { headers: {} };
const gpc: DecideRequest = { headers: { 'sec-gpc': '1' } };

function everything(change?: (tracking: AnalyticsTracking) => void): ReturnType<typeof trackingSnapshot> {
  const tracking = trackingWith(SIGNAL_IDS, T0);
  change?.(tracking);
  return trackingSnapshot(tracking);
}

const lowered = (signal: SignalId, consent: ConsentMode) => (tracking: AnalyticsTracking) => {
  tracking.signals[signal] = { ...tracking.signals[signal], consent };
};

describe('decide', () => {
  it('skips a measure that is off, off at its place, at a place left out, or while views are off there', () => {
    const fresh = trackingSnapshot(freshTracking(T0));
    expect(fresh.decide('views', 'pages', plain)).toBe('count');
    expect(fresh.decide('referrer', 'pages', plain)).toBe('skip');
    const doors = everything((tracking) => {
      tracking.doors = { forms: { clicks: { on: false } }, 'site:marrow': { views: { on: false } } };
      tracking.leaveOut.doors = ['app:shop'];
    });
    expect(doors.decide('clicks', 'pages', { headers: {}, choice: { groups: { measure: 'yes' } } })).toBe('count');
    expect(doors.decide('clicks', 'forms', { headers: {}, choice: { groups: { measure: 'yes' } } })).toBe('skip');
    expect(doors.decide('views', 'app:shop', plain)).toBe('skip');
    expect(doors.decide('views', 'site:marrow', plain)).toBe('skip');
    expect(doors.decide('source', 'site:marrow', plain)).toBe('skip');
    expect(doors.offered('source', 'site:marrow')).toBe(false);
    // A place may turn on what the server leaves off.
    const onHere = trackingSnapshot({ ...freshTracking(T0), doors: { 'site:marrow': { referrer: { on: true } } } });
    expect(onHere.decide('referrer', 'site:marrow', plain)).toBe('ask');
    expect(onHere.decide('referrer', 'pages', plain)).toBe('skip');
    expect(onHere.onAnywhere('referrer')).toBe(true);
  });

  it('counts totals, and asks first for the full referring address, the script, remembering and a customer', () => {
    const all = everything();
    for (const id of ['views', 'visitors', 'source', 'campaign', 'country', 'device', 'language'] as const) expect(all.decide(id, 'pages', plain), id).toBe('count');
    for (const id of ['referrer', 'measure', 'clicks', 'appScreens', 'perVisitor', 'customer'] as const) expect(all.decide(id, 'pages', plain), id).toBe('ask');
    expect(all.decide('referrer', 'pages', { headers: {}, choice: { groups: { measure: 'yes' } } })).toBe('count');
  });

  it('keeps a visitor\'s own answer per group, and "Don\'t measure my visits" stops all but plain views', () => {
    const all = everything();
    const said = (groups: DecideRequest['choice']): DecideRequest => ({ headers: {}, choice: groups });
    expect(all.decide('clicks', 'pages', said({ groups: { measure: 'yes' } }))).toBe('count');
    expect(all.decide('perVisitor', 'pages', said({ groups: { measure: 'yes' } }))).toBe('ask');
    expect(all.decide('perVisitor', 'pages', said({ groups: { remember: 'yes' } }))).toBe('count');
    expect(all.decide('referrer', 'pages', said({ groups: { measure: 'no' } }))).toBe('skip');
    expect(all.decide('referrer', 'pages', said({ groups: { measure: 'yes' } }))).toBe('count');
    expect(all.decide('clicks', 'pages', said({ groups: { measure: 'no' } }))).toBe('skip');
    const optOut = said({ optOut: true, groups: { measure: 'yes' } });
    expect(all.decide('views', 'pages', optOut)).toBe('count');
    for (const id of SIGNAL_IDS.filter((one) => one !== 'views')) expect(all.decide(id, 'pages', optOut), id).toBe('skip');
  });

  it('reads GPC or DNT as "Don\'t measure my visits": every measure but plain views stops, unless its group said yes', () => {
    const all = everything();
    expect(all.decide('views', 'pages', gpc)).toBe('count');
    for (const id of SIGNAL_IDS.filter((one) => one !== 'views')) {
      expect(all.decide(id, 'pages', gpc), id).toBe('skip');
      expect(all.decide(id, 'pages', { headers: { dnt: '1' }, country: 'US' }), id).toBe('skip');
    }
    expect(all.decide('clicks', 'pages', { ...gpc, choice: { groups: { measure: 'yes' } } })).toBe('count');
    expect(all.decide('referrer', 'pages', { ...gpc, choice: { groups: { measure: 'yes' } } })).toBe('count');
    expect(all.decide('perVisitor', 'pages', { ...gpc, choice: { groups: { measure: 'yes' } } })).toBe('skip');
    expect(all.honoursGpc(gpc)).toBe(true);
    expect(all.honoursGpc(plain)).toBe(false);
    expect(sendsGpc({ 'sec-gpc': ['1'] })).toBe(true);
    expect(sendsGpc({ 'sec-gpc': '0', dnt: '0' })).toBe(false);
  });

  it('stops honouring GPC or DNT, a lowering, only for a visitor known to be outside the EU, EEA, UK and Switzerland', () => {
    const ignored = everything((tracking) => (tracking.leaveOut.honourGpc = false));
    expect(ignored.decide('source', 'pages', { ...gpc, country: 'US' })).toBe('count');
    expect(ignored.decide('clicks', 'pages', { ...gpc, country: 'US' })).toBe('ask');
    expect(ignored.honoursGpc({ ...gpc, country: 'US' })).toBe(false);
    for (const country of ['DE', 'NO', 'GB', 'CH', null, 'zz']) {
      expect(ignored.honoursGpc({ ...gpc, country }), String(country)).toBe(true);
      expect(ignored.decide('source', 'pages', { ...gpc, country }), String(country)).toBe('skip');
      expect(ignored.decide('views', 'pages', { ...gpc, country }), String(country)).toBe('count');
    }
    expect(knownOutsideStrict('US')).toBe(true);
    expect(knownOutsideStrict('IE')).toBe(false);
    expect(knownOutsideStrict(undefined)).toBe(false);
  });

  it('takes the first region rule that holds the country, and the strictest of all when the country is unknown', () => {
    const regions = everything((tracking) => {
      tracking.signals.source = { ...tracking.signals.source, consent: 'notice' };
      tracking.regions = [
        { name: 'California', countries: ['US'], consent: { source: 'yes' } },
        { name: 'Americas', countries: ['US', 'CA'], consent: { source: 'none' } },
      ];
    });
    expect(regions.decide('source', 'pages', { headers: {}, country: 'US' })).toBe('ask');
    expect(regions.decide('source', 'pages', { headers: {}, country: 'BR' })).toBe('count');
    expect(regions.decide('source', 'pages', { headers: {}, country: 'BR', choice: { optOut: true } })).toBe('skip');
    // Unknown: the strictest of the rules and the server's own.
    expect(regions.decide('source', 'pages', { headers: {}, country: null })).toBe('ask');
    expect(regions.decide('source', 'pages', { headers: {}, country: 'not-a-code' })).toBe('ask');
  });

  it('applies a lowered asking only outside the EU, EEA, UK and Switzerland (O1 B), and never to a known customer', () => {
    const low = everything((tracking) => {
      lowered('clicks', 'none')(tracking);
      lowered('perVisitor', 'notice')(tracking);
      lowered('customer', 'none')(tracking);
    });
    expect(low.decide('clicks', 'pages', { headers: {}, country: 'US' })).toBe('count');
    expect(low.decide('perVisitor', 'pages', { headers: {}, country: 'US' })).toBe('count');
    for (const country of ['DE', 'NO', 'GB', 'CH', null]) {
      expect(low.decide('clicks', 'pages', { headers: {}, country }), String(country)).toBe('ask');
      expect(low.decide('perVisitor', 'pages', { headers: {}, country }), String(country)).toBe('ask');
    }
    expect(low.decide('customer', 'pages', { headers: {}, country: 'US' })).toBe('ask');
    expect(low.decide('customer', 'pages', { headers: {}, country: 'US', choice: { groups: { link: 'yes' } } })).toBe('count');
    // A region rule's lowering stops at the same border.
    const byRegion = everything((tracking) => (tracking.regions = [{ name: 'Everyone', countries: ['FR', 'US'], consent: { clicks: 'none' } }]));
    expect(byRegion.decide('clicks', 'pages', { headers: {}, country: 'US' })).toBe('count');
    expect(byRegion.decide('clicks', 'pages', { headers: {}, country: 'FR' })).toBe('ask');
  });

  it('may ask more than the class does anywhere, views included', () => {
    const strict = everything((tracking) => (tracking.doors = { forms: { views: { consent: 'yes' } } }));
    expect(strict.decide('views', 'forms', plain)).toBe('ask');
    expect(strict.decide('views', 'pages', plain)).toBe('count');
  });

  it('is frozen: a change to the setting after the snapshot changes nothing', () => {
    const tracking = freshTracking(T0);
    const snapshot = trackingSnapshot(tracking);
    tracking.signals.views.on = false;
    expect(snapshot.decide('views', 'pages', plain)).toBe('count');
    expect(Object.isFrozen(snapshot.tracking.signals.views)).toBe(true);
    expect(snapshot.level).toBe('counts');
  });
});
