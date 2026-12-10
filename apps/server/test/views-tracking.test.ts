// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The counting level and its keeping (`views/tracking.ts`), on all three
 * engines: counting starts on boot when it never has, and again each time it
 * goes up from Off; Per visitor is refused while the privacy notice is not
 * set; going down from Per visitor deletes every visitor and visit, and to
 * Off keeps the counts; the daily sweep takes view days and visits past
 * their months (a visitor's pages at 13 months at most), and visitors with
 * nothing left; the wording ledger keeps every word of each group's version.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LOCALES, VISIT_GROUPS, visitGroupWords, visitWordingDigest } from '@adminium/legal-kit';
import { TRACKING_OFF, addHash, emptySketch, settingsRepo, trackingWith, viewDaysRepo, viewLedgerRepo, viewSaltsRepo, viewVisitorsRepo, visitorsRepo } from '@adminium/meta';

import { changeCounting, changeKeeping, monthsBefore, PerVisitorNeedsNotice, startCounting, sweepCounting, writeTracking } from '../src/views/tracking.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const NOW = Date.UTC(2026, 10, 18, 12, 0, 0);

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the counting level and its keeping [${engine.name}]`, () => {
    let handle: MetaHandle;
    beforeEach(async () => {
      handle = await engine.make();
    });
    afterEach(async () => {
      await handle.destroy();
    });

    it('starts counting on boot once, and again only when going up from Off', async () => {
      const settings = settingsRepo(handle.meta);
      await startCounting(handle.meta, NOW);
      expect(await settings.get('privacy.countingSince')).toBe(NOW);
      await startCounting(handle.meta, NOW + 1);
      expect(await settings.get('privacy.countingSince')).toBe(NOW);
      expect(await changeCounting(handle.meta, { level: 'off' }, { by: null, at: NOW + 2 })).toEqual({ before: 'counts', after: 'off', deleted: null, countingSince: null });
      expect(await settings.get('privacy.countingSince')).toBe(NOW);
      expect((await changeCounting(handle.meta, { level: 'counts' }, { by: null, at: NOW + 3 })).countingSince).toBe(NOW + 3);
      expect(await settings.get('privacy.countingSince')).toBe(NOW + 3);
      // Off from the start: nothing has started.
      await settings.set('privacy.countingSince', null);
      await settings.set('analytics.tracking', TRACKING_OFF);
      await startCounting(handle.meta, NOW + 4);
      expect(await settings.get('privacy.countingSince')).toBeNull();
    });

    it('refuses Per visitor while the notice is not set, and going down deletes every visitor and visit', async () => {
      await expect(changeCounting(handle.meta, { level: 'visitor' }, { by: null, at: NOW })).rejects.toBeInstanceOf(PerVisitorNeedsNotice);
      expect(await settingsRepo(handle.meta).get('privacy.tracking')).toBe('counts');
      await settingsRepo(handle.meta).set('privacy.businessName', 'Meridian Workplace Ltd');
      await settingsRepo(handle.meta).set('privacy.noticeUrl', 'https://www.meridian.example/privacy');
      expect((await changeCounting(handle.meta, { level: 'visitor', banner: { 'de-DE': { yes: 'Gern' } } }, { by: null, at: NOW })).after).toBe('visitor');
      expect(await settingsRepo(handle.meta).get('privacy.banner')).toEqual({ 'de-DE': { yes: 'Gern' } });
      const visitors = visitorsRepo(handle.meta);
      await visitors.create({ id: 'a'.repeat(64), host: 'h', saidYesAt: NOW, wordingVersion: 'w' });
      await visitors.addVisits([{ visitorId: 'a'.repeat(64), installId: 'mf', kind: 'page', thing: '7', at: NOW }]);
      await viewDaysRepo(handle.meta).add({ installId: 'mf', kind: 'page', thing: '7', place: '', day: '2026-11-18', views: 3 });
      const down = await changeCounting(handle.meta, { level: 'off' }, { by: null, at: NOW + 1 });
      expect(down.deleted).toEqual({ visitors: 1, visits: 1 });
      expect(await visitors.counts()).toEqual({ visitors: 0, visits: 0 });
      // The counts stay until their sweep.
      expect(await viewDaysRepo(handle.meta).read({ installId: 'mf', kind: 'page', things: ['7'], from: '2026-11-18', to: '2026-11-18' })).toHaveLength(1);
    });

    it('sweeps view days and visits past their months, and visitors with nothing left', async () => {
      const days = viewDaysRepo(handle.meta);
      expect(monthsBefore(NOW, 13)).toBe('2025-10-18');
      await days.add({ installId: 'mf', kind: 'page', thing: '7', place: '', day: '2025-10-17', views: 1 });
      await days.add({ installId: 'mf', kind: 'page', thing: '7', place: '', day: '2025-10-18', views: 1 });
      const visitors = visitorsRepo(handle.meta);
      await visitors.create({ id: 'a'.repeat(64), host: 'h', saidYesAt: Date.UTC(2026, 3, 1), wordingVersion: 'w' });
      await visitors.create({ id: 'b'.repeat(64), host: 'h', saidYesAt: Date.UTC(2026, 3, 1), wordingVersion: 'w' });
      await visitors.addVisits([
        { visitorId: 'a'.repeat(64), installId: 'mf', kind: 'page', thing: '7', at: Date.UTC(2026, 4, 17) },
        { visitorId: 'b'.repeat(64), installId: 'mf', kind: 'page', thing: '7', at: Date.UTC(2026, 4, 17) },
        { visitorId: 'b'.repeat(64), installId: 'mf', kind: 'page', thing: '7', at: Date.UTC(2026, 4, 19) },
      ]);
      expect(await sweepCounting(handle.meta, NOW)).toEqual({ viewDays: 1, viewFacets: 0, visits: 2, visitors: 1, visitorDays: 0, salts: 0, monthsOrphaned: 0, activity: 0 });
      expect(await visitors.find('b'.repeat(64))).not.toBeNull();
      // Kept for longer: nothing more goes.
      await changeKeeping(handle.meta, { views: 36 }, { by: null, at: NOW });
      expect(await sweepCounting(handle.meta, NOW)).toEqual({ viewDays: 0, viewFacets: 0, visits: 0, visitors: 0, visitorDays: 0, salts: 0, monthsOrphaned: 0, activity: 0 });
    });

    it('sweeps a day\'s visitors past their months, and every salt of a day ended in its install\'s zone', async () => {
      const sketches = viewVisitorsRepo(handle.meta);
      const one = emptySketch();
      addHash(one, new Uint8Array(8).fill(7));
      await sketches.merge({ installId: 'mf', kind: 'page', door: 'pages', day: '2025-10-17' }, one);
      await sketches.merge({ installId: 'mf', kind: 'page', door: 'pages', day: '2025-10-18' }, one);
      const salts = viewSaltsRepo(handle.meta);
      const today = new Date(NOW).toISOString().slice(0, 10);
      const yesterday = new Date(NOW - 86_400_000).toISOString().slice(0, 10);
      for (const installId of ['mf', 'east', 'west']) {
        await salts.saltOf(installId, yesterday);
        await salts.saltOf(installId, today);
      }
      // At noon UTC: far east (UTC+14) the next day has begun, so today's salt goes too; at UTC−11 it is already today.
      const zoneOf = async (installId: string) => (installId === 'east' ? 'Pacific/Kiritimati' : installId === 'west' ? 'Pacific/Pago_Pago' : 'UTC');
      expect(await sweepCounting(handle.meta, NOW, zoneOf)).toMatchObject({ visitorDays: 1, salts: 4 });
      expect(await salts.held()).toEqual([
        { installId: 'mf', day: today },
        { installId: 'west', day: today },
      ]);
      const left = await sketches.days({ from: '2025-01-01', to: '2026-12-31', of: [{ installId: 'mf', kind: 'page' }] });
      expect(left).toEqual([{ day: '2025-10-18', about: 1 }]);
    });

    it('sweeps a visitor\'s pages at 13 months, even when the setting still says longer from before the ceiling', async () => {
      const long = trackingWith(['views', 'perVisitor'], NOW);
      long.signals.perVisitor.months = 36;
      // Written as an older server wrote it, past the one writer's ceiling.
      await settingsRepo(handle.meta).set('analytics.tracking', long, { at: NOW });
      const visitors = visitorsRepo(handle.meta);
      await visitors.create({ id: 'c'.repeat(64), host: 'h', saidYesAt: Date.UTC(2024, 0, 1), wordingVersion: 'w' });
      await visitors.addVisits([
        { visitorId: 'c'.repeat(64), installId: 'mf', kind: 'page', thing: '7', at: Date.UTC(2025, 9, 17) },
        { visitorId: 'c'.repeat(64), installId: 'mf', kind: 'page', thing: '7', at: Date.UTC(2025, 9, 19) },
      ]);
      expect(await sweepCounting(handle.meta, NOW)).toMatchObject({ visits: 1 });
      // Through the one writer it is held to 13 months.
      expect((await writeTracking(handle.meta, long, { by: null, at: NOW })).after.signals.perVisitor.months).toBe(13);
    });

    it('keeps every word each group showed, in every language, with its version in the ledger; never the owner\'s own banner words', async () => {
      const tracking = trackingWith(['views', 'referrer', 'perVisitor'], NOW);
      await writeTracking(handle.meta, tracking, { by: null, at: NOW });
      const open = (await viewLedgerRepo(handle.meta).versions()).filter((one) => one.toAt === null);
      expect(open.map((one) => one.group).sort()).toEqual(['link', 'measure', 'remember']);
      for (const row of open) {
        const group = row.group as (typeof VISIT_GROUPS)[number];
        expect(row.snapshot).toMatchObject({ wording: visitWordingDigest(group), words: visitGroupWords(group) });
        expect(Object.keys((row.snapshot as { words: object }).words)).toEqual([...LOCALES]);
      }
      // The older banner's words, set by the owner, never move a group's version: the group banner shows the kit's alone.
      const remember = open.find((one) => one.group === 'remember')!.version;
      await settingsRepo(handle.meta).set('privacy.banner', { 'en-US': { title: 'Our own words', text: 'Remember me?', yes: 'Yes', no: 'No' } }, { at: NOW + 1 });
      await writeTracking(handle.meta, tracking, { by: null, at: NOW + 2 });
      expect((await viewLedgerRepo(handle.meta).versions()).filter((one) => one.toAt === null).find((one) => one.group === 'remember')!.version).toBe(remember);
      expect(JSON.stringify(await viewLedgerRepo(handle.meta).versions())).not.toContain('Our own words');
    });
  });
}
