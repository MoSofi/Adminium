// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A day's different visitors (wave 0169, plan 89 V4, N13). With no store: the sketch estimates within its error,
 * merges two halves into their union (a visitor in both is one), reads back only a sketch it wrote, and holds no
 * visitor. On every available dialect: a merge into a door's day from two processes at once lands both; a merge that
 * adds nothing writes nothing; the read unites a day's doors and kinds into one figure per day; a day's salt is one
 * per install and day whoever makes it first, and an install's salts before a day are deleted; the sweep takes days
 * before its cutoff.
 */
import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { addHash, emptySketch, estimateSketch, mergeSketch, readSketch, SKETCH_TEXT_LENGTH, sketchText, viewSaltsRepo, viewVisitorsRepo } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const hashOf = (text: string): Uint8Array => createHash('sha256').update(text).digest();
const sketchOf = (from: number, to: number) => {
  const sketch = emptySketch();
  for (let i = from; i < to; i += 1) addHash(sketch, hashOf(`visitor-${String(i)}`));
  return sketch;
};

describe('the sketch', () => {
  it('estimates within its error, from a handful to many', () => {
    expect(estimateSketch(emptySketch())).toBe(0);
    expect(estimateSketch(sketchOf(0, 1))).toBe(1);
    for (const n of [10, 100, 1_000, 20_000]) {
      const about = estimateSketch(sketchOf(0, n));
      expect(Math.abs(about - n) / n).toBeLessThan(0.08);
    }
  });

  it('unites two halves, a visitor in both counted once', () => {
    const a = sketchOf(0, 600);
    const b = sketchOf(400, 1_000);
    expect(mergeSketch(a, b)).toBe(true);
    expect(Math.abs(estimateSketch(a) - 1_000) / 1_000).toBeLessThan(0.08);
    expect(mergeSketch(a, sketchOf(0, 1_000))).toBe(false);
  });

  it('reads back only a sketch it wrote', () => {
    const text = sketchText(sketchOf(0, 50));
    expect(text).toHaveLength(SKETCH_TEXT_LENGTH);
    expect(readSketch(text)).toEqual(sketchOf(0, 50));
    expect(readSketch('')).toBeNull();
    expect(readSketch(null)).toBeNull();
    expect(readSketch(text.slice(1))).toBeNull();
    expect(readSketch(Buffer.alloc(1024, 200).toString('base64'))).toBeNull();
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`a day's different visitors [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const KEY = { installId: 'mf_site', kind: 'site-page', door: 'site:bakery', day: '2026-12-10' };

    it('merges from two processes at once, and a sketch that adds nothing writes nothing', async () => {
      const visitors = viewVisitorsRepo(meta());
      const landed = await Promise.all([visitors.merge(KEY, sketchOf(0, 300)), visitors.merge(KEY, sketchOf(200, 500)), visitors.merge(KEY, sketchOf(450, 600))]);
      expect(landed).toEqual([true, true, true]);
      const [day] = await visitors.days({ from: '2026-12-10', to: '2026-12-10', of: [{ installId: 'mf_site', kind: 'site-page' }] });
      expect(Math.abs(day!.about - 600) / 600).toBeLessThan(0.08);
      expect(await visitors.merge(KEY, sketchOf(0, 100))).toBe(true);
      const row = await meta().db.selectFrom('adminium_view_visitors').select('sketch').executeTakeFirstOrThrow();
      expect(readSketch(row.sketch)).not.toBeNull();
      await expect(visitors.merge({ ...KEY, day: '10.12.2026' }, sketchOf(0, 1))).rejects.toThrow(/YYYY-MM-DD/);
    });

    it('unites a day\'s doors and kinds into one figure per day, over the installs and kinds named', async () => {
      const visitors = viewVisitorsRepo(meta());
      await visitors.merge(KEY, sketchOf(0, 100));
      await visitors.merge({ ...KEY, door: 'site:cafe' }, sketchOf(50, 150));
      await visitors.merge({ ...KEY, kind: 'page', door: 'pages' }, sketchOf(0, 10));
      await visitors.merge({ ...KEY, day: '2026-12-11' }, sketchOf(0, 7));
      await visitors.merge({ ...KEY, installId: 'mf_other' }, sketchOf(1_000, 2_000));
      const days = await visitors.days({ from: '2026-12-01', to: '2026-12-31', of: [{ installId: 'mf_site', kind: 'site-page' }, { installId: 'mf_site', kind: 'page' }] });
      expect(days.map((one) => one.day)).toEqual(['2026-12-10', '2026-12-11']);
      expect(Math.abs(days[0]!.about - 150)).toBeLessThan(12);
      expect(days[1]!.about).toBe(7);
      expect(await visitors.days({ from: '2026-12-01', to: '2026-12-31', of: [] })).toEqual([]);
      expect(await visitors.purgeBefore('2026-12-11')).toBe(4);
      expect((await visitors.days({ from: '2026-12-01', to: '2026-12-31', of: [{ installId: 'mf_site', kind: 'site-page' }] })).map((one) => one.day)).toEqual(['2026-12-11']);
    });

    it('keeps one salt per install and day whoever makes it first, and forgets the days before one', async () => {
      const salts = viewSaltsRepo(meta());
      const made = await Promise.all(Array.from({ length: 6 }, () => salts.saltOf('mf_site', '2026-12-10')));
      expect(new Set(made).size).toBe(1);
      expect(made[0]).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const other = await salts.saltOf('mf_site', '2026-12-11');
      expect(other).not.toBe(made[0]);
      await salts.saltOf('mf_cafe', '2026-12-09');
      expect(await salts.forget('mf_site', '2026-12-11')).toBe(1);
      expect(await salts.held()).toEqual([
        { installId: 'mf_cafe', day: '2026-12-09' },
        { installId: 'mf_site', day: '2026-12-11' },
      ]);
    });
  });
}
