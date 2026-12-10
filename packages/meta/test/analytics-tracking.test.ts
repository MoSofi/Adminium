// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `analytics.tracking`: the measures and presets, the setting's schema and caps, a newer server's value
 * read as Off, and the one write at boot on every engine: a fresh install starts on Counts, an updated one counts
 * exactly what it counted before, and nothing is written twice.
 */
import { describe, expect, it } from 'vitest';

import {
  PERSON_MONTHS_MAX,
  PRESET_SIGNALS,
  SIGNAL_IDS,
  SIGNALS,
  TRACKING_MONTHS,
  TRACKING_OFF,
  analyticsTrackingSchema,
  clampPersonMonths,
  freshTracking,
  monthsOffered,
  oldLevelOf,
  presetOf,
  seedSystemSettings,
  settingsRepo,
  trackingFromOldLevel,
  trackingWith,
  type AnalyticsTracking,
} from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_765_000_000_000;
const onOf = (tracking: AnalyticsTracking): string[] => SIGNAL_IDS.filter((id) => tracking.signals[id].on);

describe('the measures', () => {
  it('start asking as their class does, and only totals belong to no group', () => {
    expect(SIGNAL_IDS.filter((id) => SIGNALS[id].consent === 'none')).toEqual(['views', 'visitors', 'source', 'campaign', 'country', 'device', 'language']);
    // The full referring address asks first, as the rest of its banner group does.
    expect(SIGNALS.referrer).toMatchObject({ class: 'sensitive', consent: 'yes', months: 6, group: 'measure' });
    expect(SIGNALS.perVisitor).toMatchObject({ class: 'device-id', consent: 'yes', months: 6, group: 'remember' });
    expect(SIGNALS.customer).toMatchObject({ class: 'known-person', consent: 'yes', group: 'link' });
    expect(SIGNAL_IDS.filter((id) => SIGNALS[id].group === null)).toEqual(SIGNAL_IDS.filter((id) => SIGNALS[id].class === 'totals'));
  });

  it('name each preset by its measures, and any other set custom', () => {
    for (const [preset, ids] of Object.entries(PRESET_SIGNALS)) expect(presetOf(trackingWith(ids, T0).signals)).toBe(preset);
    expect(presetOf(trackingWith(['views', 'perVisitor'], T0).signals)).toBe('perVisitor');
    expect(presetOf(trackingWith(['views', 'visitors', 'perVisitor'], T0).signals)).toBe('custom');
    expect(freshTracking(T0).preset).toBe('counts');
    expect(onOf(freshTracking(T0))).toEqual(['views', 'visitors', 'source', 'campaign', 'country', 'device', 'language']);
    expect(freshTracking(T0).signals.views.since).toBe(T0);
  });
});

describe('an updated server', () => {
  const old = { viewCountsMonths: 24, visitsMonths: 3, countingSince: T0 - 1_000, visitorSince: T0 - 500 };

  it('counts exactly what it counted before', () => {
    expect(onOf(trackingFromOldLevel({ ...old, level: 'off' }))).toEqual([]);
    const counts = trackingFromOldLevel({ ...old, level: 'counts' });
    expect(onOf(counts)).toEqual(['views']);
    expect(counts.preset).toBe('countsAsBefore');
    expect(counts.signals.views).toEqual({ on: true, consent: 'none', months: 24, since: T0 - 1_000 });
    const visitor = trackingFromOldLevel({ ...old, level: 'visitor' });
    expect(onOf(visitor)).toEqual(['views', 'perVisitor']);
    expect(visitor.signals.perVisitor).toEqual({ on: true, consent: 'yes', months: 3, since: T0 - 500 });
    expect(visitor.preset).toBe('perVisitor');
    expect(oldLevelOf(visitor)).toBe('visitor');
    expect(oldLevelOf(counts)).toBe('counts');
    expect(oldLevelOf(TRACKING_OFF)).toBe('off');
  });

  it('keeps months the keeping table no longer offers at their measure\'s own', () => {
    expect(trackingFromOldLevel({ ...old, level: 'counts', viewCountsMonths: 7, visitsMonths: 9 }).signals.views.months).toBe(13);
  });

  it('holds a visitor\'s pages kept longer than 13 months to 13', () => {
    const visitor = trackingFromOldLevel({ ...old, level: 'visitor', viewCountsMonths: 36, visitsMonths: 36 });
    expect(visitor.signals.perVisitor.months).toBe(13);
    expect(visitor.signals.views.months).toBe(36);
  });
});

describe('a person-level measure\'s keeping', () => {
  it('is offered up to 13 months, and clamped to it wherever a setting is written', () => {
    expect(PERSON_MONTHS_MAX).toBe(13);
    expect(monthsOffered('perVisitor')).toEqual([3, 6, 12, 13]);
    expect(monthsOffered('customer')).toEqual([3, 6, 12, 13]);
    expect(monthsOffered('views')).toEqual([...TRACKING_MONTHS]);
    const long = trackingWith(['views', 'perVisitor', 'customer'], T0);
    long.signals.perVisitor.months = 24;
    long.signals.customer.months = 36;
    long.signals.views.months = 36;
    const held = clampPersonMonths(long);
    expect([held.signals.perVisitor.months, held.signals.customer.months, held.signals.views.months]).toEqual([13, 13, 36]);
    // The value given is not changed in place.
    expect(long.signals.perVisitor.months).toBe(24);
    expect(clampPersonMonths(held)).toEqual(held);
  });
});

describe('the setting', () => {
  it('reads a version 1 value as it is, and refuses one that breaks its shape or caps', () => {
    const fresh = freshTracking(T0);
    expect(analyticsTrackingSchema.parse(fresh)).toEqual(fresh);
    const bad = (change: (value: AnalyticsTracking) => void): boolean => {
      const value = structuredClone(fresh);
      change(value);
      return analyticsTrackingSchema.safeParse(value).success;
    };
    expect(bad((value) => (value.signals.views.months = 7 as never))).toBe(false);
    expect(bad((value) => (value.signals.views.consent = 'maybe' as never))).toBe(false);
    expect(bad((value) => delete (value.signals as Partial<AnalyticsTracking['signals']>).customer)).toBe(false);
    expect(bad((value) => ((value.signals as Record<string, unknown>)['fingerprint'] = value.signals.views))).toBe(false);
    expect(bad((value) => (value.doors = { 'site:marrow-lane': { clicks: { on: true } }, pages: { views: { consent: 'notice' } } }))).toBe(true);
    expect(bad((value) => (value.doors = { 'shop:x': {} } as never))).toBe(false);
    expect(bad((value) => (value.doors = Object.fromEntries(Array.from({ length: 201 }, (_, n) => [`site:a${String(n)}`, {}]))))).toBe(false);
    expect(bad((value) => (value.regions = [{ name: 'EU', countries: ['DE', 'FR'], consent: { referrer: 'yes' } }]))).toBe(true);
    expect(bad((value) => (value.regions = [{ name: 'EU', countries: ['de'], consent: {} }]))).toBe(false);
    expect(bad((value) => (value.regions = Array.from({ length: 9 }, () => ({ name: 'R', countries: ['US'], consent: {} }))))).toBe(false);
    expect(bad((value) => (value.leaveOut.ranges = Array.from({ length: 51 }, () => '10.0.0.0/8')))).toBe(false);
    expect(bad((value) => (value.leaveOut.queryParams = Array.from({ length: 21 }, (_, n) => `p${String(n)}`)))).toBe(false);
  });

  it('reads a newer server\'s value as Off rather than failing every count', () => {
    expect(analyticsTrackingSchema.parse({ v: 2, anything: ['new'] })).toEqual(TRACKING_OFF);
    expect(analyticsTrackingSchema.safeParse({ v: 1 }).success).toBe(false);
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`written once at boot [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('is Off until written, and a fresh install starts on Counts', async () => {
      const settings = settingsRepo(meta());
      expect(await settings.get('analytics.tracking')).toEqual(TRACKING_OFF);
      await seedSystemSettings(meta(), T0);
      const tracking = await settings.get('analytics.tracking');
      expect(tracking.preset).toBe('counts');
      expect(tracking.signals.visitors).toEqual({ on: true, consent: 'none', months: 13, since: T0 });
      // The old level reads the same as it always did on a fresh install.
      expect(await settings.get('privacy.tracking')).toBe('counts');
    });

    for (const [level, on] of [
      ['off', []],
      ['counts', ['views']],
      ['visitor', ['views', 'perVisitor']],
    ] as const) {
      it(`gives a server updated at "${level}" what it counted before, once`, async () => {
        const settings = settingsRepo(meta());
        // A server from before: bootstrapped, its level chosen at T0 - 5 s, counting since T0 - 9 s, keeping changed.
        await settings.set('system.bootstrappedAt', T0 - 86_400_000, { at: T0 - 86_400_000 });
        await settings.set('privacy.tracking', level, { at: T0 - 5_000 });
        await settings.set('privacy.countingSince', T0 - 9_000, { at: T0 - 9_000 });
        await settings.set('privacy.visitsMonths', 12, { at: T0 - 9_000 });
        await seedSystemSettings(meta(), T0);
        const tracking = await settings.get('analytics.tracking');
        expect(onOf(tracking)).toEqual(on);
        expect(tracking.signals.perVisitor.months).toBe(12);
        expect(tracking.signals.views.since).toBe(level === 'off' ? null : T0 - 9_000);
        expect(tracking.signals.perVisitor.since).toBe(level === 'visitor' ? T0 - 5_000 : null);
        // Written once: a later boot leaves what the admin chose since.
        await settings.set('analytics.tracking', TRACKING_OFF, { at: T0 + 1 });
        await seedSystemSettings(meta(), T0 + 2);
        expect(await settings.get('analytics.tracking')).toEqual(TRACKING_OFF);
      });
    }

    it('round-trips a setting at every cap, byte for byte', async () => {
      const settings = settingsRepo(meta());
      const full = freshTracking(T0);
      full.doors = Object.fromEntries(Array.from({ length: 200 }, (_, n) => [`app:${'a'.repeat(70)}${String(n).padStart(3, '0')}`, Object.fromEntries(SIGNAL_IDS.map((id) => [id, { on: true, consent: 'yes' }]))]));
      full.regions = Array.from({ length: 8 }, (_, n) => ({ name: `${'R'.repeat(58)}${String(n).padStart(2, '0')}`, countries: Array.from({ length: 60 }, () => 'DE'), consent: Object.fromEntries(SIGNAL_IDS.map((id) => [id, 'notice'])) }));
      full.leaveOut = { ranges: Array.from({ length: 50 }, () => '2001:db8::/32'), staff: true, doors: Object.keys(full.doors) as never, queryParams: Array.from({ length: 20 }, (_, n) => `q${String(n)}`), honourGpc: false };
      await settings.set('analytics.tracking', full, { at: T0 });
      expect(await settings.get('analytics.tracking')).toEqual(full);
    });
  });
}
