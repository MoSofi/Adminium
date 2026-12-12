// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Where strangers came from, per door and day (wave 0165), on every available dialect: a store from
 * before the wave upgrades with nothing in it, and a run stopped between its steps is finished by the next; an add
 * adds (two flushes and many callers at once sum into one row), writes more than one chunk, never writes a zero, and
 * keeps each install, kind, door, day, dimension and value apart; a dimension keeps at most its cap of values per
 * install, kind, door and day, the rest added to `(other)`, the most seen first; the reads sum over the installs and
 * kinds named and name no value seen fewer times than asked; the sweep takes one dimension's days before its cutoff;
 * and every bounded column takes its full width, in letters of more than one byte too, and refuses one more.
 */
import type { KyselyPlugin, RootOperationNode } from 'kysely';
import { describe, expect, it } from 'vitest';

import {
  ALL_MIGRATIONS,
  applyMigrations,
  FACET_CHUNK,
  FACET_DIM_WIDTH,
  FACET_DOOR_WIDTH,
  FACET_OTHER,
  FACET_VALUE_WIDTH,
  FACET_VALUES_MAX,
  VIEW_INSTALL_WIDTH,
  VIEW_KIND_WIDTH,
  viewFacetsRepo,
  type ViewFacetCount,
} from '../src/index.js';
import type { MetaMigration } from '../src/migrations/index.js';
import { indexExists } from '../src/migrations/probe.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const ROW: ViewFacetCount = { installId: 'mf_site', kind: 'site-page', door: 'site:bakery', day: '2026-12-10', dim: 'source', value: 'google', views: 1 };
const ALL = { from: '2000-01-01', to: '2099-12-31' };

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`where visitors came from [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const rows = async () => (await meta().db.selectFrom('adminium_view_facets').selectAll().orderBy('dim').orderBy('value').execute()).map((row) => ({ ...row, views: Number(row.views) }));

    it('adds into one row, from two flushes and from many callers at once, and never writes a zero', async () => {
      const facets = viewFacetsRepo(meta());
      await facets.add([{ ...ROW, views: 3 }, { ...ROW, views: 4 }]);
      await facets.add([{ ...ROW, views: 2 }]);
      await Promise.all(Array.from({ length: 10 }, () => facets.add([{ ...ROW, views: 1 }])));
      expect(await rows()).toEqual([{ ...ROW, views: 19 }]);
      await expect(facets.add([{ ...ROW, views: 0 }])).rejects.toThrow(/zero is never written/);
      await expect(facets.add([{ ...ROW, views: 1.5 }])).rejects.toThrow(/zero is never written/);
      await expect(facets.add([{ ...ROW, dim: 'city' as never }])).rejects.toThrow(/dimension/);
      await expect(facets.add([{ ...ROW, value: '' }])).rejects.toThrow(/value/);
      expect(await facets.add([])).toBe(0);
    });

    it('keeps every key apart, and writes past one chunk in one add', async () => {
      const facets = viewFacetsRepo(meta());
      const apart: ViewFacetCount[] = [
        ROW,
        { ...ROW, installId: 'mf_other' },
        { ...ROW, kind: 'row-view' },
        { ...ROW, door: 'site:cafe' },
        { ...ROW, day: '2026-12-09' },
        { ...ROW, dim: 'utm_source' },
        { ...ROW, value: 'bing' },
      ];
      await facets.add(apart);
      expect((await rows()).length).toBe(apart.length);
      await meta().db.deleteFrom('adminium_view_facets').execute();
      // Two and a half chunks of distinct hosts, under the cap, each once, and the first again.
      const many = Array.from({ length: FACET_CHUNK * 2 + 100 }, (_, i) => ({ ...ROW, value: `h${String(i)}.example` }));
      expect(await facets.add([...many, many[0]!])).toBe(many.length);
      expect((await rows()).length).toBe(many.length);
      expect((await rows()).find((row) => row.value === 'h0.example')!.views).toBe(2);
    });

    it('keeps at most its cap of values a day, the most seen first, and adds the rest to "(other)"', async () => {
      const facets = viewFacetsRepo(meta());
      const cap = FACET_VALUES_MAX.utm_campaign;
      const base = { ...ROW, dim: 'utm_campaign' as const };
      await facets.add(Array.from({ length: cap - 2 }, (_, i) => ({ ...base, value: `c${String(i)}` })));
      // Two places left; five new ones come: the two most seen keep their rows, the other three go to "(other)".
      await facets.add([
        { ...base, value: 'small-1', views: 1 },
        { ...base, value: 'big', views: 9 },
        { ...base, value: 'small-2', views: 2 },
        { ...base, value: 'middle', views: 5 },
        { ...base, value: 'small-3', views: 3 },
        // One already kept is added to as before.
        { ...base, value: 'c0', views: 4 },
      ]);
      const kept = await rows();
      expect(kept.filter((row) => row.value !== FACET_OTHER).length).toBe(cap);
      expect(kept.find((row) => row.value === 'big')!.views).toBe(9);
      expect(kept.find((row) => row.value === 'middle')!.views).toBe(5);
      expect(kept.find((row) => row.value === FACET_OTHER)!.views).toBe(6);
      expect(kept.find((row) => row.value === 'c0')!.views).toBe(5);
      // Full: a new value goes to "(other)" at once; another day, door or dimension has its own room.
      await facets.add([{ ...base, value: 'late' }, { ...base, day: '2026-12-11', value: 'late' }, { ...base, door: 'site:cafe', value: 'late' }, { ...base, dim: 'utm_medium', value: 'late' }]);
      const after = await rows();
      expect(after.find((row) => row.value === FACET_OTHER && row.day === ROW.day && row.door === ROW.door && row.dim === 'utm_campaign')!.views).toBe(7);
      expect(after.filter((row) => row.value === 'late').length).toBe(3);
    });

    it('reads totals and the most seen values over the installs and kinds named, naming none seen too few times', async () => {
      const facets = viewFacetsRepo(meta());
      await facets.add([
        { ...ROW, value: 'google', views: 5 },
        { ...ROW, installId: 'mf_other', value: 'google', views: 2 },
        { ...ROW, value: '(direct)', views: 4 },
        { ...ROW, value: 'rare.example', views: 2 },
        { ...ROW, day: '2026-12-01', value: 'bing', views: 3 },
        { ...ROW, kind: 'row-view', value: 'bing', views: 50 },
        { ...ROW, dim: 'utm_source', value: 'newsletter', views: 3 },
      ]);
      const of = [{ installId: ROW.installId, kind: ROW.kind }, { installId: 'mf_other', kind: ROW.kind }];
      expect(await facets.totals({ ...ALL, of })).toEqual([
        { dim: 'source', views: 16 },
        { dim: 'utm_source', views: 3 },
      ]);
      expect(await facets.tops({ ...ALL, dim: 'source', of, limit: 10, least: 3 })).toEqual([
        { dim: 'source', value: 'google', views: 7 },
        { dim: 'source', value: '(direct)', views: 4 },
        { dim: 'source', value: 'bing', views: 3 },
      ]);
      expect(await facets.tops({ from: '2026-12-05', to: '2026-12-31', dim: 'source', of, limit: 1 })).toEqual([{ dim: 'source', value: 'google', views: 7 }]);
      expect(await facets.tops({ ...ALL, dim: 'source', of: [{ installId: 'mf_other', kind: ROW.kind }], limit: 10 })).toEqual([{ dim: 'source', value: 'google', views: 2 }]);
      expect(await facets.totals({ ...ALL, of: [] })).toEqual([]);
      expect(await facets.tops({ ...ALL, dim: 'source', of: [], limit: 10 })).toEqual([]);
    });

    it('reads some values of one install, kind and dimension day by day, every door summed', async () => {
      const facets = viewFacetsRepo(meta());
      const click = { ...ROW, dim: 'click' as const, value: 'Book a visit' };
      await facets.add([
        { ...click, views: 2 },
        { ...click, door: 'site:cafe', views: 3 },
        { ...click, day: '2026-12-08', views: 1 },
        { ...click, value: 'Call us', views: 4 },
        { ...click, value: 'Not asked', views: 9 },
        { ...click, installId: 'mf_other', views: 7 },
        { ...click, kind: 'page', views: 7 },
        { ...click, dim: 'outlink', views: 7 },
        { ...click, day: '2026-11-30', views: 7 },
      ]);
      const days = await facets.days({ installId: ROW.installId, kind: ROW.kind, dim: 'click', values: ['Book a visit', 'Call us', 'Never clicked'], from: '2026-12-01', to: '2026-12-31' });
      expect(days).toEqual([
        { day: '2026-12-08', value: 'Book a visit', views: 1 },
        { day: '2026-12-10', value: 'Book a visit', views: 5 },
        { day: '2026-12-10', value: 'Call us', views: 4 },
      ]);
      expect(await facets.days({ installId: ROW.installId, kind: ROW.kind, dim: 'click', values: [], ...ALL })).toEqual([]);
    });

    it('sweeps one dimension\'s days before its cutoff and leaves the rest', async () => {
      const facets = viewFacetsRepo(meta());
      await facets.add([{ ...ROW, day: '2025-01-01' }, { ...ROW, day: '2026-01-01' }, { ...ROW, dim: 'utm_source', day: '2025-01-01' }]);
      expect(await facets.purgeBefore(['source'], '2026-01-01')).toBe(1);
      expect(await facets.purgeBefore([], '2099-01-01')).toBe(0);
      expect((await rows()).map((row) => [row.dim, row.day])).toEqual([
        ['source', '2026-01-01'],
        ['utm_source', '2025-01-01'],
      ]);
      await expect(facets.purgeBefore(['source'], '2026-1-1')).rejects.toThrow(/YYYY-MM-DD/);
    });

    it('takes the full width of every bounded column, in letters of more than one byte too, and refuses one more', async () => {
      const facets = viewFacetsRepo(meta());
      const wide: ViewFacetCount = {
        installId: 'i'.repeat(VIEW_INSTALL_WIDTH),
        kind: 'k'.repeat(VIEW_KIND_WIDTH),
        door: `site:${'d'.repeat(FACET_DOOR_WIDTH - 5)}`,
        day: '2026-12-31',
        dim: 'utm_campaign',
        value: 'ü'.repeat(FACET_VALUE_WIDTH),
        views: Number.MAX_SAFE_INTEGER,
      };
      expect(FACET_DIM_WIDTH).toBeGreaterThanOrEqual('utm_campaign'.length);
      await facets.add([wide]);
      expect(await rows()).toEqual([wide]);
      await expect(facets.add([{ ...wide, installId: `${wide.installId}i` }])).rejects.toThrow(/install id/);
      await expect(facets.add([{ ...wide, kind: `${wide.kind}k` }])).rejects.toThrow(/kind/);
      await expect(facets.add([{ ...wide, door: `${wide.door}d` }])).rejects.toThrow(/door/);
      await expect(facets.add([{ ...wide, value: `${wide.value}ü` }])).rejects.toThrow(/value/);
    });
  });

  describe.skipIf(!dialect.available)(`0165_view_facets upgrade [${dialect.name}]`, () => {
    it('a store from before the wave upgrades with nothing in it; a run stopped between its steps is finished by the next', async () => {
      const before = ALL_MIGRATIONS.filter((m) => m.name < '0165_view_facets');
      const own = ALL_MIGRATIONS.find((m) => m.name === '0165_view_facets')!;
      const t = await dialect.make();
      try {
        await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: before });
        expect((await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS })).applied[0]).toBe('0165_view_facets');
        expect(await viewFacetsRepo(t.meta).totals({ ...ALL, of: [{ installId: ROW.installId, kind: ROW.kind }] })).toEqual([]);
        expect(await indexExists(t.meta.db as never, t.meta.dialect, 'adminium_view_facets', 'ix_adminium_view_facets_dim_day')).toBe(true);
      } finally {
        await t.destroy();
      }
      // The table, then its index: a stop after the first step.
      const s = await dialect.make();
      try {
        await applyMigrations(s.meta.db, { dialect: s.meta.dialect, migrations: before });
        await expect(applyMigrations(s.meta.db, { dialect: s.meta.dialect, migrations: [...before, stoppedAt(own, 1)] })).rejects.toThrow('stopped before step 2');
        expect((await applyMigrations(s.meta.db, { dialect: s.meta.dialect, migrations: ALL_MIGRATIONS })).applied[0]).toBe('0165_view_facets');
        expect(await indexExists(s.meta.db as never, s.meta.dialect, 'adminium_view_facets', 'ix_adminium_view_facets_dim_day')).toBe(true);
        await viewFacetsRepo(s.meta).add([ROW]);
      } finally {
        await s.destroy();
      }
    }, 600_000);
  });
}

/** A statement that changes the schema: what a stop can fall between. */
function isStep(node: RootOperationNode): boolean {
  if (node.kind === 'RawNode') return !node.sqlFragments.join('').trimStart().toLowerCase().startsWith('select');
  return ['AlterTableNode', 'CreateIndexNode', 'DropIndexNode', 'CreateTableNode', 'DropTableNode'].includes(node.kind);
}

/** The wave, stopped before its step `at + 1` (the database went away). */
function stoppedAt(wave: MetaMigration, at: number): MetaMigration {
  let steps = 0;
  const plugin: KyselyPlugin = {
    transformQuery({ node }) {
      if (isStep(node)) {
        steps += 1;
        if (steps > at) throw new Error(`stopped before step ${String(steps)}`);
      }
      return node;
    },
    transformResult: async ({ result }) => result,
  };
  return { name: wave.name, up: (db, c) => wave.up(db.withPlugin(plugin), c) };
}
