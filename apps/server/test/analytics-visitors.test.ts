// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `GET /api/v1/analytics/visitors` (plan 89 V0), on every meta engine, with keys as wide as their columns: the
 * Super Admin reads every install's series, totals and top things; nobody without the grant reads anything; a
 * range is at most 400 days; one install and one kind narrow it; a removed install's counts still show, with no key.
 */
import { createHash } from 'node:crypto';

import { addHash, emptySketch, manifestsRepo, viewDaysRepo, viewFacetsRepo, viewVisitorsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ANALYTICS_DAYS_MAX, ANALYTICS_VIEW_PERMISSION, kindRule, type AnalyticsVisitorsReply } from '../src/routes/analytics/visitors.js';
import { VIEW_KINDS } from '../src/views/counter.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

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

/** As wide as the columns hold: the install id, the thing and the place are 64 characters each. */
const GONE = 'g'.repeat(64);
const WIDE = 'w'.repeat(64);

const read = async (s: WholeServer, who: string, query: string): Promise<AnalyticsVisitorsReply['data']> => {
  const res = await s.get(who, `/api/v1/analytics/visitors?${query}`);
  expect(said(res), res.body).toBe('ok');
  return (res.json() as AnalyticsVisitorsReply).data;
};

describe('the analytics read', () => {
  it('names the grant as G1 spells it', () => {
    expect(ANALYTICS_VIEW_PERMISSION).toBe('system:analytics:view');
  });

  it('knows a rule for every kind counted', () => {
    for (const kind of VIEW_KINDS) expect(['grant', 'table']).toContain(kindRule(kind));
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`GET /api/v1/analytics/visitors [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    let installId: string;

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', app(), { meta: handle.meta, people: { ana: ['clerk'] } });
      installId = (await manifestsRepo(handle.meta, { encrypt: () => '', decrypt: () => '' }).listByKey('visited'))[0]!.row.id;
      const days = viewDaysRepo(handle.meta);
      for (const [kind, thing, place, day, views] of [
        ['page', 'home', '', '2026-11-01', 5],
        ['page', 'home', '', '2026-11-02', 3],
        ['page', 'about', '', '2026-11-02', 4],
        ['page', WIDE, '', '2026-11-03', 1],
        ['form-opened', 'signup', WIDE, '2026-11-02', 2],
        ['form-opened', 'signup', 'home', '2026-11-02', 6],
        ['form-sent', 'signup', '', '2026-11-03', 1],
        // Outside the range asked about below.
        ['page', 'home', '', '2026-10-31', 100],
      ] as const) {
        await days.add({ installId, kind, thing, place, day, views });
      }
      // An install removed since: its counts stay until their sweep.
      await days.add({ installId: GONE, kind: 'page', thing: WIDE, place: WIDE, day: '2026-11-02', views: 9 });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('answers the Super Admin every install, summed per day, kind and thing', async () => {
      const data = await read(s, 'owner', 'from=2026-11-01&to=2026-11-03');
      expect(data.series).toEqual([
        { day: '2026-11-01', kind: 'page', views: 5 },
        { day: '2026-11-02', kind: 'form-opened', views: 8 },
        { day: '2026-11-02', kind: 'page', views: 16 },
        { day: '2026-11-03', kind: 'form-sent', views: 1 },
        { day: '2026-11-03', kind: 'page', views: 1 },
      ]);
      expect(data.totals).toEqual([
        { kind: 'page', views: 22 },
        { kind: 'form-opened', views: 8 },
        { kind: 'form-sent', views: 1 },
      ]);
      expect(data.tops.filter((one) => one.kind === 'page')).toEqual([
        { kind: 'page', installId: GONE, thing: WIDE, place: '', views: 9 },
        { kind: 'page', installId, thing: 'home', place: '', views: 8 },
        { kind: 'page', installId, thing: 'about', place: '', views: 4 },
        { kind: 'page', installId, thing: WIDE, place: '', views: 1 },
      ]);
      // A form's places are summed into the form.
      expect(data.tops.filter((one) => one.kind === 'form-opened')).toEqual([{ kind: 'form-opened', installId, thing: 'signup', place: '', views: 8 }]);
      expect(data.installs).toEqual(expect.arrayContaining([{ installId, key: 'visited', kind: 'app' }, { installId: GONE, key: null, kind: null }]));
      expect(data.left).toEqual([]);
      // No live page or form by these keys: nothing is named, and the install by its manifest's name.
      expect(data.named.things.filter((one) => one.installId === installId && one.kind === 'page').map((one) => one.name)).toEqual([null, null, null]);
      expect(data.named.installs).toEqual(expect.arrayContaining([{ installId, name: 'Visited', site: null, counted: [] }, { installId: GONE, name: null, site: null, counted: [] }]));
      // A server with no public address: strangers cannot reach it, so nothing is counted.
      expect(data.reach).not.toBe('reachable');
      expect(data.reach).not.toBeNull();
      expect(data.measures.map((one) => one.id)).toContain('views');
      expect(data.measures).toHaveLength(13);
    });

    it('narrows to one install, one kind and a shorter top list', async () => {
      const one = await read(s, 'owner', `from=2026-11-01&to=2026-11-03&installId=${installId}&kind=page&top=2`);
      expect(one.totals).toEqual([{ kind: 'page', views: 13 }]);
      expect(one.tops).toEqual([
        { kind: 'page', installId, thing: 'home', place: '', views: 8 },
        { kind: 'page', installId, thing: 'about', place: '', views: 4 },
      ]);
      expect(one.installs).toEqual([{ installId, key: 'visited', kind: 'app' }]);
    });

    it('answers looks at rows of a table the reader reads, kept apart by table, and leaves out a place that is no table', async () => {
      const days = viewDaysRepo(handle.meta);
      const notes = s.t('notes');
      await days.add({ installId, kind: 'row-view', thing: '5', place: notes, day: '2026-12-01', views: 3 });
      await days.add({ installId, kind: 'row-view', thing: WIDE, place: notes, day: '2026-12-02', views: 2 });
      await days.add({ installId, kind: 'row-view', thing: '5', place: WIDE, day: '2026-12-01', views: 7 });
      const data = await read(s, 'owner', 'from=2026-12-01&to=2026-12-02&kind=row-view');
      expect(data.tops).toEqual([
        { kind: 'row-view', installId, thing: '5', place: notes, views: 3 },
        { kind: 'row-view', installId, thing: WIDE, place: notes, views: 2 },
      ]);
      expect(data.totals).toEqual([{ kind: 'row-view', views: 5 }]);
      expect(data.left).toEqual([{ installId, kind: 'row-view', place: WIDE, reason: 'no-read' }]);
      // A looked-at row is named by its own label column; a key with no row names nothing.
      await s.rows(`INSERT INTO ${notes.split('.').map((part) => `"${part}"`).join('.')} (id, title) VALUES (5, 'Rye loaf')`);
      const named = await read(s, 'owner', 'from=2026-12-01&to=2026-12-02&kind=row-view');
      expect(named.named.things).toEqual([
        { kind: 'row-view', installId, thing: '5', place: notes, name: 'Rye loaf' },
        { kind: 'row-view', installId, thing: WIDE, place: notes, name: null },
      ]);
      expect(named.named.installs).toEqual([{ installId, name: 'Visited', site: null, counted: [] }]);
      // Where visitors came from to rows of a kind with a table left out is not told.
      await viewFacetsRepo(handle.meta).add([{ installId, kind: 'row-view', door: 'app:visited', day: '2026-12-01', dim: 'source', value: 'google', views: 4 }]);
      expect((await read(s, 'owner', 'from=2026-12-01&to=2026-12-02&kind=row-view')).breakdowns).toEqual([]);
    });

    it('breaks the views down by where visitors came from, naming no value seen fewer than three times', async () => {
      const wideHost = `${'h'.repeat(59)}.example`;
      await viewFacetsRepo(handle.meta).add([
        { installId, kind: 'page', door: 'pages', day: '2026-11-01', dim: 'source', value: 'google', views: 5 },
        { installId, kind: 'page', door: 'pages', day: '2026-11-02', dim: 'source', value: '(direct)', views: 3 },
        { installId, kind: 'form-opened', door: 'pages', day: '2026-11-02', dim: 'source', value: 'google', views: 1 },
        { installId, kind: 'page', door: 'pages', day: '2026-11-02', dim: 'source', value: wideHost, views: 2 },
        { installId: GONE, kind: 'page', door: 'pages', day: '2026-11-02', dim: 'utm_campaign', value: 'ana-smith-winter', views: 1 },
        { installId, kind: 'page', door: 'pages', day: '2026-10-31', dim: 'source', value: 'bing', views: 50 },
      ]);
      const data = await read(s, 'owner', 'from=2026-11-01&to=2026-11-03');
      expect(data.breakdowns).toEqual([
        { dim: 'source', views: 11, values: [{ value: 'google', views: 6 }, { value: '(direct)', views: 3 }] },
        { dim: 'utm_campaign', views: 1, values: [] },
      ]);
      expect((await read(s, 'owner', `from=2026-11-01&to=2026-11-03&kind=form-opened`)).breakdowns).toEqual([{ dim: 'source', views: 1, values: [] }]);
      expect((await read(s, 'owner', `from=2026-11-01&to=2026-11-03&top=1`)).breakdowns[0]!.values).toEqual([{ value: 'google', views: 6 }]);
    });

    it('says about how many different visitors each day had, over the kinds read whole (V4)', async () => {
      const sketch = (from: number, to: number) => {
        const one = emptySketch();
        for (let i = from; i < to; i += 1) addHash(one, createHash('sha256').update(String(i)).digest());
        return one;
      };
      const visitors = viewVisitorsRepo(handle.meta);
      await visitors.merge({ installId, kind: 'page', door: 'pages', day: '2026-11-01' }, sketch(0, 40));
      await visitors.merge({ installId, kind: 'form-opened', door: 'pages', day: '2026-11-01' }, sketch(30, 50));
      await visitors.merge({ installId, kind: 'page', door: 'pages', day: '2026-11-02' }, sketch(0, 3));
      await visitors.merge({ installId, kind: 'row-view', door: 'app:visited', day: '2026-11-02' }, sketch(100, 200));
      const data = await read(s, 'owner', 'from=2026-11-01&to=2026-11-03&kind=page');
      // An estimate: about 3 % off.
      expect(data.visitors.map((one) => one.day)).toEqual(['2026-11-01', '2026-11-02']);
      expect(Math.abs(data.visitors[0]!.about - 40)).toBeLessThanOrEqual(2);
      expect(data.visitors[1]!.about).toBe(3);
      // Both kinds read: a day's page and form visitors united, one who saw both counted once.
      const all = await read(s, 'owner', 'from=2026-11-01&to=2026-11-03');
      expect(all.visitors[0]!.day).toBe('2026-11-01');
      expect(Math.abs(all.visitors[0]!.about - 50)).toBeLessThanOrEqual(2);
    });

    it('shows the months kept forever, for a period older than the days (V6)', async () => {
      await handle.meta.db
        .insertInto('adminium_view_months')
        .values([
          { installId, kind: 'page', thing: 'home', place: '', door: 'pages', month: '2024-03', dim: '', value: '', views: 30, visitorDays: 0 },
          { installId, kind: 'page', thing: 'about', place: '', door: 'pages', month: '2024-03', dim: '', value: '', views: 5, visitorDays: 0 },
          { installId, kind: 'page', thing: '', place: '', door: 'pages', month: '2024-03', dim: '', value: '', views: 0, visitorDays: 21 },
          { installId, kind: 'page', thing: '', place: '', door: 'pages', month: '2024-03', dim: 'source', value: 'google', views: 12, visitorDays: 0 },
          { installId, kind: 'page', thing: 'home', place: '', door: 'pages', month: '2024-05', dim: '', value: '', views: 1, visitorDays: 0 },
        ])
        .execute();
      const data = await read(s, 'owner', 'from=2024-03-10&to=2024-04-30');
      expect(data.series).toEqual([]);
      expect(data.history).toEqual([{ month: '2024-03', kind: 'page', views: 35, visitorDays: 21 }]);
      expect((await read(s, 'owner', 'from=2024-03-01&to=2024-05-31&kind=form-opened')).history).toEqual([]);
    });

    it('answers nothing for a range with no counts', async () => {
      const none = await read(s, 'owner', 'from=2025-01-01&to=2025-01-31');
      expect(none.series).toEqual([]);
      expect(none.tops).toEqual([]);
      expect(none.totals).toEqual([]);
      expect(none.breakdowns).toEqual([]);
      expect(none.visitors).toEqual([]);
      expect(none.history).toEqual([]);
    });

    it('refuses whoever does not hold the grant, and a stranger', async () => {
      expect(said(await s.get('ana', '/api/v1/analytics/visitors?from=2026-11-01&to=2026-11-03'))).toBe('403 FORBIDDEN');
      const stranger = await s.app.inject({ method: 'GET', url: '/api/v1/analytics/visitors?from=2026-11-01&to=2026-11-03' });
      expect(stranger.statusCode).toBe(401);
    });

    it('reads at most 400 days, from before to', async () => {
      const longest = await s.get('owner', '/api/v1/analytics/visitors?from=2025-10-05&to=2026-11-08');
      expect(said(longest), longest.body).toBe('ok');
      const tooLong = await s.get('owner', '/api/v1/analytics/visitors?from=2025-10-04&to=2026-11-08');
      expect(tooLong.statusCode).toBe(422);
      expect(tooLong.body).toContain(String(ANALYTICS_DAYS_MAX));
      expect((await s.get('owner', '/api/v1/analytics/visitors?from=2026-11-03&to=2026-11-01')).statusCode).toBe(422);
      expect((await s.get('owner', '/api/v1/analytics/visitors?from=2026-11&to=2026-11-01')).statusCode).toBe(422);
      expect((await s.get('owner', '/api/v1/analytics/visitors?from=2026-11-01&to=2026-11-03&top=51')).statusCode).toBe(422);
    });
  });
}
