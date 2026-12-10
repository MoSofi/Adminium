// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Visitor figures on a board (`kind: 'visitor-figures'`), through
 * the widget-data batch a board loads with, on every meta engine: views over
 * the page's period held against the one before, views a day with the days
 * nobody came at 0, the most seen pages, where visitors came from (a value
 * seen fewer than three times unnamed), and the four tiles as one card. Only
 * a holder of `system:analytics:view` is answered; a look at rows of a table
 * the reader may not read stays out of every figure; the compiler refuses
 * the kind as it refuses the other non-table kinds.
 */
import { createHash } from 'node:crypto';

import { addHash, emptySketch, manifestsRepo, viewDaysRepo, viewFacetsRepo, viewVisitorsRepo } from '@adminium/meta';
import { queryDescriptorSchema } from '@adminium/engine/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { compileWidgetQuery } from '../src/widget-data/compiler.js';
import { visitorFiguresOf } from '../src/widget-data/visitor-figures.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'visited',
  name: 'Visited',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Visited.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.0' },
  requiredSchema: { prefixed: true, tables: [{ ref: 'notes', keyField: 'title', columns: [id, { ref: 'title', type: 'text', maxLength: 80, nullable: true }] }] },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@notes:read', 'page:@notes:view'] }],
  pages: [{ ref: 'notes', template: 'page-crud', title: { key: 't', fallback: 'Notes' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

/** `n` days before today, on UTC's calendar (the board's connection has no zone of its own). */
const daysAgo = (n: number): string => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

const NOT_A_ROW = 'w'.repeat(64);

describe('a visitor figure’s binding', () => {
  const descriptor = (visitors: unknown, extra: Record<string, unknown> = {}) =>
    queryDescriptorSchema.parse({ v: 2, kind: 'visitor-figures', connectionId: '', source: { name: 'visitors' }, shape: 'single-metric', visitors, ...extra });

  it('is read in `visitors`, and refused by name when it cannot be', () => {
    expect(visitorFiguresOf(descriptor({ figure: 'views' })).figure).toBe('views');
    const refused = (visitors: unknown, extra: Record<string, unknown> = {}, words = '') => expect(() => visitorFiguresOf(descriptor(visitors, extra))).toThrow(words);
    refused({ figure: 'views' }, { v: undefined }, '`v: 2`');
    refused(undefined, {}, 'says which figure');
    refused({ figure: 'views', kinds: ['clicks'] }, {}, 'not a kind of view');
    refused({ figure: 'views', thing: 'home' }, {}, 'one install');
    refused({ figure: 'tops' }, { shape: 'categorical' }, 'of one kind');
    refused({ figure: 'breakdown' }, { shape: 'categorical' }, 'names its dimension');
    refused({ figure: 'breakdown', dim: 'planet' }, { shape: 'categorical' }, 'not a breakdown');
    refused({ figure: 'series' }, {}, 'answered as timeseries');
    refused({ figure: 'views', extra: 1 }, {}, 'not readable');
    refused({ figure: 'views' }, { filters: [{ column: 'x', op: 'eq', value: 1 }] }, 'not in `filters`');
  });

  it('is never compiled into a query against a source', () => {
    expect(() => compileWidgetQuery({ db: {} as never, view: {} as never, descriptor: descriptor({ figure: 'views' }), canReadPii: true, dialect: 'sqlite' })).toThrow('answered from the visitor counts');
    expect(() =>
      compileWidgetQuery({ db: {} as never, view: {} as never, descriptor: queryDescriptorSchema.parse({ connectionId: 'c', source: { name: 't' }, shape: 'single-metric', aggregations: [{ fn: 'count', alias: 'n' }], visitors: { figure: 'views' } }), canReadPii: true, dialect: 'sqlite' }),
    ).toThrow('answered from the visitor counts');
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`visitor figures on a board [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    let installId: string;

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', app(), { meta: handle.meta, people: { ana: ['clerk'] } });
      installId = (await manifestsRepo(handle.meta, { encrypt: () => '', decrypt: () => '' }).listByKey('visited'))[0]!.row.id;
      const days = viewDaysRepo(handle.meta);
      for (const [kind, thing, place, day, views] of [
        // This week: 7 days ending today.
        ['page', 'home', '', daysAgo(0), 5],
        ['page', 'home', '', daysAgo(2), 3],
        ['page', 'about', '', daysAgo(2), 4],
        ['site-page', 'start', '', daysAgo(6), 2],
        ['form-sent', 'signup', '', daysAgo(1), 1],
        ['form-opened', 'signup', 'home', daysAgo(1), 6],
        // The week before.
        ['page', 'home', '', daysAgo(7), 7],
        ['page', 'home', '', daysAgo(13), 1],
        // Long ago: in no period asked below.
        ['page', 'home', '', daysAgo(60), 100],
      ] as const) {
        await days.add({ installId, kind, thing, place, day, views });
      }
      await days.add({ installId, kind: 'row-view', thing: '5', place: s.t('notes'), day: daysAgo(1), views: 3 });
      // A look at rows of something that is no table this reader reads: in no figure.
      await days.add({ installId, kind: 'row-view', thing: '5', place: NOT_A_ROW, day: daysAgo(1), views: 50 });
      await viewFacetsRepo(handle.meta).add([
        { installId, kind: 'page', door: 'pages', day: daysAgo(0), dim: 'source', value: 'google', views: 5 },
        { installId, kind: 'page', door: 'pages', day: daysAgo(2), dim: 'source', value: '(direct)', views: 4 },
        { installId, kind: 'page', door: 'pages', day: daysAgo(2), dim: 'source', value: 'rare.example', views: 2 },
      ]);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    const ask = async (who: string, visitors: Record<string, unknown>, shape: string, params: Record<string, unknown> = { period: '7d', compare: 'prior' }) => {
      const res = await s.send(who, 'POST', '/api/v1/widget-data/batch', {
        requests: [{ instanceId: 'card', descriptor: { v: 2, kind: 'visitor-figures', connectionId: s.connectionId, source: { name: 'visitors' }, shape, visitors } }],
        params,
      });
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { results: Record<string, { ok: boolean; result?: Record<string, unknown>; error?: { code: string } }> }).results['card']!;
    };

    it('counts the page views of the page’s period, held against the period before', async () => {
      const views = await ask('owner', { figure: 'views', param: 'period', compareParam: 'compare' }, 'metric+delta');
      // Pages and site pages: 5 + 3 + 4 + 2 this week, 7 + 1 the week before.
      expect(views).toMatchObject({ ok: true, result: { shape: 'metric+delta', value: 14, prior: 8, deltaPct: 0.75 } });
      // Its own fixed period when the page has none, and no comparison.
      expect(await ask('owner', { figure: 'views', period: '30d' }, 'single-metric', {})).toMatchObject({ ok: true, result: { shape: 'single-metric', value: 22 } });
      // One thing of one kind.
      expect(await ask('owner', { figure: 'views', kinds: ['page'], installId, thing: 'home', param: 'period' }, 'single-metric')).toMatchObject({ result: { value: 8 } });
      // A year back has nothing.
      expect(await ask('owner', { figure: 'views', param: 'period', compare: 'year' }, 'metric+delta')).toMatchObject({ result: { value: 14, prior: 0, compareWith: 'year' } });
    });

    it('draws the views a day, a day nobody came at 0', async () => {
      const series = await ask('owner', { figure: 'series', param: 'period' }, 'timeseries');
      const points = (series.result as { points: { t: string; v: number }[] }).points;
      expect(points.map((point) => point.t.slice(0, 10))).toEqual([6, 5, 4, 3, 2, 1, 0].map(daysAgo));
      expect(points.map((point) => point.v)).toEqual([2, 0, 0, 0, 7, 0, 5]);
      expect(series.result).not.toHaveProperty('compare');
    });

    it('lists the most seen pages, and where visitors came from', async () => {
      const tops = await ask('owner', { figure: 'tops', kinds: ['page'], param: 'period' }, 'categorical');
      expect(tops.result).toEqual({
        shape: 'categorical',
        items: [
          { key: `${installId}/home`, label: 'home', value: 8 },
          { key: `${installId}/about`, label: 'about', value: 4 },
        ],
        total: 12,
      });
      const sources = await ask('owner', { figure: 'breakdown', dim: 'source', param: 'period' }, 'categorical');
      expect(sources.result).toEqual({ shape: 'categorical', items: [{ key: 'google', label: 'google', value: 5 }, { key: '(direct)', label: '(direct)', value: 4 }], total: 11 });
    });

    it('answers the four tiles as one card, looks at rows only of a table the reader reads', async () => {
      const tiles = await ask('owner', { figure: 'tiles', param: 'period' }, 'record');
      // No day estimated yet: no visitors figure, never a zero. Nothing compared. A look at rows left out is said.
      expect(tiles.result).toMatchObject({ shape: 'record', row: { views: 14, visitors: null, formsSent: 1, productViews: 3, viewsBefore: null, visitorsBefore: null, leftOut: 1 } });
      expect((tiles.result as { columns: { name: string }[] }).columns.map((column) => column.name)).toEqual([
        'views',
        'visitors',
        'formsSent',
        'productViews',
        'viewsBefore',
        'visitorsBefore',
        'formsSentBefore',
        'productViewsBefore',
        'leftOut',
      ]);
    });

    it('sums each day’s different visitors on the tiles, and holds the four against the period before', async () => {
      const sketch = (from: number, to: number) => {
        const one = emptySketch();
        for (let i = from; i < to; i += 1) addHash(one, createHash('sha256').update(String(i)).digest());
        return one;
      };
      const visitors = viewVisitorsRepo(handle.meta);
      await visitors.merge({ installId, kind: 'page', door: 'pages', day: daysAgo(0) }, sketch(0, 3));
      // The same two people on another day count again that day.
      await visitors.merge({ installId, kind: 'page', door: 'pages', day: daysAgo(2) }, sketch(0, 2));
      const tiles = await ask('owner', { figure: 'tiles', param: 'period', compareParam: 'compare' }, 'record');
      expect(tiles.result).toMatchObject({
        row: { views: 14, visitors: 5, formsSent: 1, productViews: 3, viewsBefore: 8, visitorsBefore: null, formsSentBefore: 0, productViewsBefore: 0 },
      });
    });

    it('answers nobody without the grant, and refuses a period it cannot read', async () => {
      expect(await ask('ana', { figure: 'views', param: 'period' }, 'single-metric')).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
      expect(await ask('owner', { figure: 'views', param: 'period' }, 'single-metric', { period: '6d' })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask('owner', { figure: 'views', kinds: ['clicks'] }, 'single-metric', {})).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
    });
  });
}
