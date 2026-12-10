// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Monthly totals kept forever, as the server runs them (plan 89 V6), on every meta engine: the daily roll takes each
 * day once it is three days behind, oldest first, from the first day held, and two processes rolling at once roll
 * each day once; a thing keeps its door; "Delete this door's history" takes the door's months, days, breakdowns and
 * visitors and nothing of another door; the sweep deletes the months of an install removed since.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { addHash, emptySketch, viewDaysRepo, viewFacetsRepo, viewMonthsRepo, viewVisitorsRepo } from '@adminium/meta';

import { deleteDoorHistory, ROLL_AFTER_DAYS, rollMonths } from '../src/views/months.js';
import { sweepCounting } from '../src/views/tracking.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const NOW = Date.UTC(2026, 11, 4, 9, 0, 0);
const doorOf = async (_installId: string, kind: string) => (kind === 'site-page' ? 'site:bakery' : 'pages');

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`monthly totals, rolled and deleted [${engine.name}]`, () => {
    let handle: MetaHandle;
    beforeEach(async () => {
      handle = await engine.make();
      const days = viewDaysRepo(handle.meta);
      for (const day of ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']) {
        await days.add({ installId: 'mf_a', kind: 'page', thing: 'home', place: '', day, views: 2 });
        await days.add({ installId: 'mf_a', kind: 'site-page', thing: 'p1', place: '', day, views: 1 });
      }
      const one = emptySketch();
      addHash(one, new Uint8Array(8).fill(3));
      await viewVisitorsRepo(handle.meta).merge({ installId: 'mf_a', kind: 'site-page', door: 'site:bakery', day: '2026-11-30' }, one);
      await viewFacetsRepo(handle.meta).add([{ installId: 'mf_a', kind: 'site-page', door: 'site:bakery', day: '2026-11-30', dim: 'source', value: 'google', views: 7 }]);
    });
    afterEach(async () => {
      await handle.destroy();
    });

    it('rolls each day three days behind, once, even from two processes at once', async () => {
      expect(ROLL_AFTER_DAYS).toBe(3);
      expect(await rollMonths(handle.meta, Date.UTC(2026, 10, 30), doorOf)).toEqual({ days: 0, through: null });
      const both = await Promise.all([rollMonths(handle.meta, NOW, doorOf), rollMonths(handle.meta, NOW, doorOf)]);
      // 2026-12-04 less three days: through 2026-12-01; four days, each rolled by one of the two.
      expect(both.reduce((sum, one) => sum + one.days, 0)).toBe(4);
      expect(await viewMonthsRepo(handle.meta).rolledThrough()).toBe('2026-12-01');
      const series = await viewMonthsRepo(handle.meta).series({ fromMonth: '2026-11', toMonth: '2026-12', of: [{ installId: 'mf_a', kind: 'page' }, { installId: 'mf_a', kind: 'site-page' }] });
      expect(series).toEqual([
        { month: '2026-11', installId: 'mf_a', kind: 'page', views: 6, visitorDays: 0 },
        { month: '2026-11', installId: 'mf_a', kind: 'site-page', views: 3, visitorDays: 1 },
        { month: '2026-12', installId: 'mf_a', kind: 'page', views: 2, visitorDays: 0 },
        { month: '2026-12', installId: 'mf_a', kind: 'site-page', views: 1, visitorDays: 0 },
      ]);
      // The next day: one more.
      expect(await rollMonths(handle.meta, NOW + 86_400_000, doorOf)).toEqual({ days: 1, through: '2026-12-02' });
      expect(await rollMonths(handle.meta, NOW + 86_400_000, doorOf)).toEqual({ days: 0, through: '2026-12-02' });
    });

    it('deletes one door\'s history whole, and a removed install\'s months with the sweep', async () => {
      await rollMonths(handle.meta, NOW, doorOf);
      expect(await deleteDoorHistory(handle.meta, 'site:bakery')).toEqual({ months: 4, days: 0, breakdowns: 1, visitors: 1 });
      // The pages door's months stay; nothing rolls back in.
      const left = await handle.meta.db.selectFrom('adminium_view_months').select(['door']).distinct().execute();
      expect(left.map((row) => row.door)).toEqual(['pages']);
      expect(await deleteDoorHistory(handle.meta, 'pages')).toMatchObject({ months: 2, days: 5 });
      expect(await handle.meta.db.selectFrom('adminium_view_days').select('kind').distinct().execute()).toEqual([{ kind: 'site-page' }]);
      // mf_a is no install of this store: its months go with the sweep.
      await rollMonths(handle.meta, NOW + 86_400_000, doorOf);
      expect((await sweepCounting(handle.meta, NOW + 86_400_000)).monthsOrphaned).toBeGreaterThan(0);
      expect(await handle.meta.db.selectFrom('adminium_view_months').selectAll().execute()).toEqual([]);
    });
  });
}
