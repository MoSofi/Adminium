// SPDX-License-Identifier: AGPL-3.0-only
/**
 * One source, one writer (plan 89 N11): `writeTracking` is the only code that sets `analytics.tracking` and its
 * mirror, the mirror's level row moves only when the level it reads as moves, a measure turned on is dated, and turning
 * remembering visitors off deletes their rows (everywhere, or one place's visits) at once and once more at each
 * process's next flush. On every engine.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TRACKING_OFF, customerActivityRepo, settingsRepo, trackingWith, visitorsRepo, type AnalyticsTracking } from '@adminium/meta';

import { createViewCounter, kindsOfDoor } from '../src/views/counter.js';
import { signalChanged, startCounting, withLevel, writeTracking } from '../src/views/tracking.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const T0 = 1_765_000_000_000;
const SRC = join(import.meta.dirname, '../src');
const INSTALL = 'mf_pages';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : path.endsWith('.ts') ? [path] : [];
  });
}

describe('the one writer', () => {
  it('is the only code that sets what is counted or its mirror', () => {
    const setting = /\.set\(\s*['"](analytics\.tracking|privacy\.tracking|privacy\.viewCountsMonths|privacy\.visitsMonths)['"]/;
    const writers = sources(SRC)
      .filter((path) => setting.test(readFileSync(path, 'utf8')))
      .map((path) => relative(SRC, path));
    expect(writers).toEqual(['views/tracking.ts']);
  });

  it('places each kind at its door', () => {
    expect(kindsOfDoor('pages')).toEqual(['page', 'form-opened']);
    expect(kindsOfDoor('forms')).toEqual(['form-page', 'form-sent']);
  });
});

const request = (ip: string) => ({ ip, headers: { 'user-agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/131.0 Safari/537.36' }, protocol: 'https' as const, host: 'pages.example' });

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`writeTracking [${engine.name}]`, () => {
    let handle: MetaHandle;
    beforeEach(async () => {
      handle = await engine.make();
    });
    afterEach(async () => {
      await handle.destroy();
    });

    const levelRowAt = async (): Promise<number | null> => {
      const row = await handle.meta.db.selectFrom('adminium_settings').select('updatedAt').where('key', '=', 'privacy.tracking').executeTakeFirst();
      return row === undefined ? null : Number(row.updatedAt);
    };

    it('dates a measure turned on, names the preset, and moves the level row only when the level moves', async () => {
      const settings = settingsRepo(handle.meta);
      const fresh = await settings.get('analytics.tracking');
      expect(fresh.preset).toBe('counts');
      // Another total turned on: the level still reads Counts, so its row is not touched.
      const more = structuredClone(fresh);
      more.signals.referrer = { ...more.signals.referrer, on: true };
      const first = await writeTracking(handle.meta, more, { by: null, at: T0 });
      expect(first.after.signals.referrer.since).toBe(T0);
      expect(first.after.signals.views.since).toBe(fresh.signals.views.since);
      expect(first.after.preset).toBe('custom');
      expect(await levelRowAt()).toBeNull();
      // Per visitor: the level moves, and its row with it.
      await writeTracking(handle.meta, withLevel(first.after, 'visitor'), { by: null, at: T0 + 1 });
      expect(await settings.get('privacy.tracking')).toBe('visitor');
      expect(await levelRowAt()).toBe(T0 + 1);
      // The keeping is mirrored.
      const kept = structuredClone(await settings.get('analytics.tracking'));
      kept.signals.views.months = 36;
      kept.signals.perVisitor.months = 3;
      await writeTracking(handle.meta, kept, { by: null, at: T0 + 2 });
      expect([await settings.get('privacy.viewCountsMonths'), await settings.get('privacy.visitsMonths')]).toEqual([36, 3]);
      expect(await levelRowAt()).toBe(T0 + 1);
      // Off, then back up: counting starts again now.
      await writeTracking(handle.meta, TRACKING_OFF, { by: null, at: T0 + 3 });
      const up = await writeTracking(handle.meta, withLevel(await settings.get('analytics.tracking'), 'counts'), { by: null, at: T0 + 4 });
      expect(up.countingSince).toBe(T0 + 4);
      expect(up.after.preset).toBe('countsAsBefore');
      expect(await settings.get('privacy.countingSince')).toBe(T0 + 4);
    });

    it('starts counting on boot from what is counted, not from the old level', async () => {
      const settings = settingsRepo(handle.meta);
      await settings.set('privacy.countingSince', null);
      await writeTracking(handle.meta, TRACKING_OFF, { by: null, at: T0 });
      await settings.set('privacy.countingSince', null);
      await startCounting(handle.meta, T0 + 1);
      expect(await settings.get('privacy.countingSince')).toBeNull();
    });

    it('deletes every visitor when remembering goes off everywhere, and one place\'s visits when it goes off there', async () => {
      const visitors = visitorsRepo(handle.meta);
      const remembering: AnalyticsTracking = trackingWith(['views', 'perVisitor'], T0);
      await writeTracking(handle.meta, remembering, { by: null, at: T0 });
      await visitors.create({ id: 'a'.repeat(64), host: 'h', saidYesAt: T0, wordingVersion: 'w' });
      await visitors.addVisits([
        { visitorId: 'a'.repeat(64), installId: INSTALL, kind: 'page', thing: '7', at: T0 },
        { visitorId: 'a'.repeat(64), installId: INSTALL, kind: 'form-opened', thing: '9', at: T0 },
        { visitorId: 'a'.repeat(64), installId: 'mf_forms', kind: 'form-page', thing: '41', at: T0 },
      ]);
      const pagesOff = structuredClone(remembering);
      pagesOff.doors = { pages: { perVisitor: { on: false } } };
      const one = await writeTracking(handle.meta, pagesOff, { by: null, at: T0 + 1 });
      expect(one.deleted).toBeNull();
      expect(await visitors.counts()).toEqual({ visitors: 1, visits: 1 });
      const everywhere = await writeTracking(handle.meta, withLevel(pagesOff, 'counts'), { by: null, at: T0 + 2 });
      expect(everywhere.deleted).toEqual({ visitors: 1, visits: 1 });
      expect(await signalChanged(handle.meta, pagesOff, pagesOff)).toBeNull();
    });

    it('deletes every customer\'s looks when their activity goes off everywhere (C6)', async () => {
      const activity = customerActivityRepo(handle.meta);
      const on = trackingWith(['views', 'customer'], T0);
      await writeTracking(handle.meta, on, { by: null, at: T0 });
      await activity.add([{ installId: INSTALL, entry: 'products', claimedTable: 't_customers', claimedRow: '7', thing: '1', at: T0 }]);
      await writeTracking(handle.meta, trackingWith(['views', 'customer', 'source'], T0), { by: null, at: T0 + 1 });
      expect(await activity.list({ claimedTable: 't_customers', claimedRow: '7' })).toHaveLength(1);
      await writeTracking(handle.meta, trackingWith(['views'], T0), { by: null, at: T0 + 2 });
      expect(await activity.list({ claimedTable: 't_customers', claimedRow: '7' })).toEqual([]);
    });

    it('counts what the setting says, and each process deletes a place\'s visits once more at its next flush', async () => {
      const settings = settingsRepo(handle.meta);
      const visitors = visitorsRepo(handle.meta);
      await writeTracking(handle.meta, trackingWith(['views', 'perVisitor'], T0), { by: null, at: T0 });
      await visitors.create({ id: 'b'.repeat(64), host: 'h', saidYesAt: T0, wordingVersion: 'w' });
      const views = createViewCounter({
        add: async () => undefined,
        addVisits: (list) => visitors.addVisits(list),
        dropDoorVisits: (door) => visitors.deleteVisitsOfKinds(kindsOfDoor(door)),
        zoneOf: async () => 'UTC',
        readTracking: () => settings.get('analytics.tracking'),
        visitorOf: () => ({ id: 'b'.repeat(64), saidYesAt: T0, wordingVersion: 'w' }),
        now: () => T0,
      });
      await views.refresh();
      expect(views.level()).toBe('visitor');
      views.count({ installId: INSTALL, kind: 'page', thing: '7', request: request('198.51.100.1') });
      await views.flush();
      expect(await visitors.counts()).toEqual({ visitors: 1, visits: 1 });
      // Another process turns remembering off on landing pages; a visit this one held lands after its delete.
      const pagesOff = structuredClone(await settings.get('analytics.tracking'));
      pagesOff.doors = { pages: { perVisitor: { on: false } } };
      await writeTracking(handle.meta, pagesOff, { by: null, at: T0 + 1 });
      await visitors.addVisits([{ visitorId: 'b'.repeat(64), installId: INSTALL, kind: 'page', thing: '8', at: T0 + 1 }]);
      await views.flush();
      expect(await visitors.counts()).toEqual({ visitors: 1, visits: 0 });
      // Now none is kept there, while forms still remember.
      views.count({ installId: INSTALL, kind: 'page', thing: '9', request: request('198.51.100.2') });
      views.count({ installId: 'mf_forms', kind: 'form-page', thing: '41', request: request('198.51.100.3') });
      await views.flush();
      expect((await visitors.visitsOf(['b'.repeat(64)], 10)).visits.map((visit) => visit.kind)).toEqual(['form-page']);
    });
  });
}
