// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Monthly totals kept forever (wave 0170, plan 89 V6) on every available dialect: a day rolls into its month with the
 * mark moved from the day before in the same transaction, so two processes rolling at once roll it once and a day out
 * of turn rolls nothing; a thing's views keep their door, a door's visitor-days sum each day's "about", where visitors
 * came from is kept by month; the month's last day closes it, folding each value seen fewer than five times into
 * `(other)`; the read sums by month over the installs, kinds and tables named; a door's history and a removed
 * install's months are deleted.
 */
import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { addHash, dayAfter, emptySketch, viewDaysRepo, viewFacetsRepo, viewMonthsRepo, viewVisitorsRepo } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const sketchOf = (from: number, to: number) => {
  const sketch = emptySketch();
  for (let i = from; i < to; i += 1) addHash(sketch, createHash('sha256').update(String(i)).digest());
  return sketch;
};
const doorOf = async (installId: string, kind: string) => (kind === 'page' ? 'pages' : kind === 'row-view' ? `app:${installId}` : '');

describe('dayAfter', () => {
  it('steps over months and years', () => {
    expect(dayAfter('2026-11-30')).toBe('2026-12-01');
    expect(dayAfter('2026-12-31')).toBe('2027-01-01');
    expect(dayAfter('2026-03-01', -1)).toBe('2026-02-28');
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`monthly totals [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    async function seed(): Promise<void> {
      const days = viewDaysRepo(meta());
      await days.add({ installId: 'mf_a', kind: 'page', thing: 'home', place: '', day: '2026-11-29', views: 4 });
      await days.add({ installId: 'mf_a', kind: 'page', thing: 'home', place: '', day: '2026-11-30', views: 6 });
      await days.add({ installId: 'mf_a', kind: 'row-view', thing: '7', place: 'tbl_products', day: '2026-11-30', views: 2 });
      await days.add({ installId: 'mf_a', kind: 'page', thing: 'home', place: '', day: '2026-12-01', views: 1 });
      await viewVisitorsRepo(meta()).merge({ installId: 'mf_a', kind: 'page', door: 'pages', day: '2026-11-29' }, sketchOf(0, 3));
      await viewVisitorsRepo(meta()).merge({ installId: 'mf_a', kind: 'page', door: 'pages', day: '2026-11-30' }, sketchOf(0, 5));
      await viewFacetsRepo(meta()).add([
        { installId: 'mf_a', kind: 'page', door: 'pages', day: '2026-11-29', dim: 'source', value: 'google', views: 3 },
        { installId: 'mf_a', kind: 'page', door: 'pages', day: '2026-11-30', dim: 'source', value: 'google', views: 3 },
        { installId: 'mf_a', kind: 'page', door: 'pages', day: '2026-11-30', dim: 'utm_campaign', value: 'ana-smith-winter', views: 2 },
        { installId: 'mf_a', kind: 'page', door: 'pages', day: '2026-11-30', dim: 'source', value: '(other)', views: 1 },
        // Not kept by month: its day rows follow their measure.
        { installId: 'mf_a', kind: 'page', door: 'pages', day: '2026-11-30', dim: 'country', value: 'DE', views: 9 },
      ]);
    }

    it('rolls each day once, in turn, with the mark, and closes a month at its last day', async () => {
      await seed();
      const months = viewMonthsRepo(meta());
      expect(await months.rolledThrough()).toBeNull();
      expect(await months.firstDay()).toBe('2026-11-29');
      expect(await months.startAt('2026-11-28')).toBe('2026-11-28');
      expect(await months.startAt('2020-01-01')).toBe('2026-11-28');
      // Out of turn: nothing.
      expect(await months.rollDay('2026-11-30', doorOf)).toBe(false);
      // Two processes at once: one rolls it.
      expect((await Promise.all([months.rollDay('2026-11-29', doorOf), months.rollDay('2026-11-29', doorOf)])).filter(Boolean)).toHaveLength(1);
      expect(await months.rolledThrough()).toBe('2026-11-29');
      expect(await months.series({ fromMonth: '2026-11', toMonth: '2026-11', of: [{ installId: 'mf_a', kind: 'page' }] })).toEqual([{ month: '2026-11', installId: 'mf_a', kind: 'page', views: 4, visitorDays: 3 }]);
      // Before the month closes, a value seen fewer than five times is still its own.
      expect(await months.tops({ month: '2026-11', dim: 'source', of: [{ installId: 'mf_a', kind: 'page' }], limit: 5 })).toEqual([{ value: 'google', views: 3 }]);
      expect(await months.rollDay('2026-11-30', doorOf)).toBe(true);
      expect(await months.series({ fromMonth: '2026-11', toMonth: '2026-12', of: [{ installId: 'mf_a', kind: 'page' }, { installId: 'mf_a', kind: 'row-view', place: 'tbl_products' }] })).toEqual([
        { month: '2026-11', installId: 'mf_a', kind: 'page', views: 10, visitorDays: 8 },
        { month: '2026-11', installId: 'mf_a', kind: 'row-view', views: 2, visitorDays: 0 },
      ]);
      expect(await months.series({ fromMonth: '2026-11', toMonth: '2026-11', of: [{ installId: 'mf_a', kind: 'row-view', place: 'tbl_other' }] })).toEqual([]);
      // Closed: google (6) stays; the campaign seen twice and the earlier (other) are one (other).
      expect(await months.tops({ month: '2026-11', dim: 'source', of: [{ installId: 'mf_a', kind: 'page' }], limit: 5 })).toEqual([
        { value: 'google', views: 6 },
        { value: '(other)', views: 1 },
      ]);
      expect(await months.tops({ month: '2026-11', dim: 'utm_campaign', of: [{ installId: 'mf_a', kind: 'page' }], limit: 5 })).toEqual([{ value: '(other)', views: 2 }]);
      expect(await months.tops({ month: '2026-11', dim: 'country', of: [{ installId: 'mf_a', kind: 'page' }], limit: 5 })).toEqual([]);
      expect(await months.kindsIn({ fromMonth: '2026-11', toMonth: '2026-11' })).toEqual([
        { installId: 'mf_a', kind: 'page', place: '' },
        { installId: 'mf_a', kind: 'row-view', place: 'tbl_products' },
      ]);
      // Every key column holds a value: '' for none.
      const rows = await meta().db.selectFrom('adminium_view_months').selectAll().execute();
      expect(rows.find((row) => row.kind === 'row-view')).toMatchObject({ door: 'app:mf_a', place: 'tbl_products', dim: '', value: '' });
      await expect(months.rollDay('30.11.2026', doorOf)).rejects.toThrow(/YYYY-MM-DD/);
    });

    it('deletes a door\'s history, and the months of an install removed since', async () => {
      await seed();
      const months = viewMonthsRepo(meta());
      await months.startAt('2026-11-28');
      for (const day of ['2026-11-29', '2026-11-30', '2026-12-01']) expect(await months.rollDay(day, doorOf)).toBe(true);
      expect(await months.deleteDoor('app:mf_a')).toBe(1);
      expect(await months.deleteDoor('')).toBe(0);
      expect(await months.deleteInstallsBut(['mf_a'])).toBe(0);
      const left = await meta().db.selectFrom('adminium_view_months').select('installId').execute();
      expect(left.length).toBeGreaterThan(0);
      expect(await months.deleteInstallsBut([])).toBe(left.length);
      expect(await months.rolledThrough()).toBe('2026-12-01');
    });
  });
}
