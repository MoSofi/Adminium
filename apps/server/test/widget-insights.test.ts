// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Insights card fed (plan 89 D4): `adminium_insights` on every meta
 * engine; the nightly job reads only boards shown in 14 days whose sources
 * changed, as the board's saver, stops at its deadline, and removes a board
 * with no card; the card reads each chosen figure again as the person
 * looking, and leaves out the ones they may not read.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { queryDescriptorSchema } from '@adminium/engine/config';
import { insightsRepo, pagesRepo, permissionsRepo, type Page } from '@adminium/meta';

import { runInsights, insightsCron } from '../src/jobs/insights.js';
import { compileWidgetQuery } from '../src/widget-data/compiler.js';
import { boardFigures, changeTag, lineOf } from '../src/widget-data/insights.js';
import { asUser, buildDataTestApp, createConnectionViaApi, introspectViaApi, type DataTestContext } from './connections-helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 10, 2, 0, 0);

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a board's Insights lines in the meta store [${engine.name}]`, () => {
    let handle: MetaHandle;
    beforeAll(async () => {
      handle = await engine.make();
    }, 120_000);
    afterAll(async () => handle?.destroy());

    it('stamps a shown board at most hourly, lists the boards shown lately read-longest-ago first, and keeps a board’s lines whole', async () => {
      const repo = insightsRepo(handle.meta);
      expect(await repo.markViewed('page_a', T0)).toBe(true);
      expect(await repo.markViewed('page_a', T0 + HOUR / 2)).toBe(false);
      expect(await repo.markViewed('page_a', T0 + HOUR)).toBe(true);
      await repo.markViewed('page_b', T0);
      await repo.markViewed('page_old', T0 - 20 * DAY);
      await repo.replace('page_b', [], T0 - DAY);
      // a: never read (0), b: read a day ago; old: not shown in 14 days.
      expect((await repo.shownSince(T0 - 14 * DAY)).map((board) => board.boardId)).toEqual(['page_a', 'page_b']);

      await repo.replace('page_a', [
        { figureId: 'w_small', line: { score: 0.1, deltaPct: -0.1, value: 90, prior: 100 } },
        { figureId: 'w_big', line: { score: 2, deltaPct: 2, value: 30, prior: 10 } },
      ], T0);
      expect((await repo.linesOf('page_a')).map((line) => line.figureId)).toEqual(['w_big', 'w_small']);
      expect(await repo.board('page_a')).toEqual({ boardId: 'page_a', viewedAt: T0 + HOUR, computedAt: T0 });
      await repo.replace('page_a', [{ figureId: 'w_new', line: { score: 1, deltaPct: 1, value: 2, prior: 1 } }], T0 + DAY);
      expect((await repo.linesOf('page_a')).map((line) => line.figureId)).toEqual(['w_new']);
      // A board the job reads before any card stamped it still gets its own row.
      await repo.replace('page_c', [], T0);
      expect(await repo.board('page_c')).toMatchObject({ viewedAt: 0, computedAt: T0 });
      await repo.removeBoard('page_a');
      expect(await repo.board('page_a')).toBeNull();
      expect(await repo.linesOf('page_a')).toEqual([]);
    });
  });
}

describe('the Insights card’s pieces', () => {
  it('starts between 01:00 and 05:00, says a change with no words, and is never compiled', () => {
    expect(insightsCron(() => 0)).toBe('0 1 * * *');
    expect(insightsCron(() => 0.999999)).toBe('59 4 * * *');
    expect(insightsCron(() => 0.5)).toBe('0 3 * * *');
    expect(changeTag(0.4)).toBe('+40%');
    expect(changeTag(-1 / 3)).toBe('−33%');
    expect(lineOf({ shape: 'metric+delta', value: 30, prior: 10, deltaPct: 2 })).toEqual({ score: 2, deltaPct: 2, value: 30, prior: 10 });
    expect(lineOf({ shape: 'metric+delta', value: 30, prior: 0 })).toBeNull();
    expect(lineOf({ shape: 'single-metric', value: 30 })).toBeNull();
    const descriptor = queryDescriptorSchema.parse({ v: 2, kind: 'insights', connectionId: '', source: { name: '' }, shape: 'record-list', insights: { page: 'page_x' } });
    expect(() => compileWidgetQuery({ db: {} as never, view: {} as never, descriptor, canReadPii: true, dialect: 'sqlite' })).toThrow('answered from the board');
  });
});

const isoDay = (back: number): string => new Date(Date.now() - back * DAY).toISOString().slice(0, 10);

describe('the nightly Insights job and the card', () => {
  let t: DataTestContext;
  let dir: string;
  let source: BetterSqlite3.Database;
  let connectionId: string;
  let board: Page;

  const figure = (table: string, aggregation: Record<string, unknown>, column: string) => ({
    v: 2,
    connectionId,
    source: { name: table },
    shape: 'metric+delta',
    aggregations: [aggregation],
    window: { column, last: 30, unit: 'day', compareToPrior: true },
  });
  const item = (i: string, widget: string, config: Record<string, unknown>, y: number) => ({ i, widget, x: 0, y, w: 6, h: 4, config });
  const envelope = (items: unknown[]) => ({
    v: 1,
    kind: 'dashboard',
    id: 'page_insights_board',
    template: 'page-dashboard',
    title: { key: 'x', fallback: 'Sales' },
    source: { connectionId, table: null },
    nav: { visible: true },
    access: { minRole: 'viewer', permissions: [] },
    config: { layout: { version: 1, items } },
  });
  const insightsBinding = (page: string) => ({ v: 2, kind: 'insights', connectionId: '', source: { name: '' }, shape: 'record-list', insights: { page } });
  const show = async (user: DataTestContext['users']['admin'], page = board.id) =>
    t.app.inject({ method: 'POST', url: '/api/v1/widget-data/query', headers: asUser(user), payload: { descriptor: insightsBinding(page) } });
  const unchanged = { writtenSince: () => false as const };

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'insights-'));
    const file = join(dir, 'shop.db');
    source = new BetterSqlite3(file);
    source.exec('create table orders (id integer primary key, amount integer not null, placed_on text not null)');
    source.exec('create table visits (id integer primary key, seen_on text not null)');
    // This 30 days: 200 over 3 orders; the 30 before: 300 over 3. Visits: 4 against 1.
    const order = source.prepare('insert into orders (amount, placed_on) values (?, ?)');
    for (const [amount, back] of [[150, 2], [50, 3], [0, 4], [100, 40], [100, 41], [100, 42]] as const) order.run(amount, isoDay(back));
    const visit = source.prepare('insert into visits (seen_on) values (?)');
    for (const back of [1, 2, 3, 4, 45]) visit.run(isoDay(back));
    t = await buildDataTestApp({});
    connectionId = await createConnectionViaApi(t, `sqlite:${file}`, 'shop', 'sqlite');
    await introspectViaApi(t, connectionId);
    await t.grantTable(t.roles.admin, connectionId, 'main.orders', { read: true });
    await t.grantTable(t.roles.admin, connectionId, 'main.visits', { read: true });
    await t.grantTable(t.roles.viewer, connectionId, 'main.orders', { read: true });
    board = await pagesRepo(t.meta).create({
      connectionId,
      slug: 'sales',
      type: 'page-dashboard',
      title: 'Sales',
      createdBy: t.users.admin.id,
      config: envelope([
        item('w_insights', 'auto-insights', { title: 'Insights' }, 0),
        item('w_revenue', 'kpi-card', { title: 'Revenue', binding: figure('orders', { fn: 'sum', column: 'amount', alias: 'revenue' }, 'placed_on') }, 4),
        item('w_orders', 'kpi-card', { title: 'Orders', binding: figure('orders', { fn: 'count', alias: 'n' }, 'placed_on') }, 8),
        item('w_visits', 'kpi-card', { binding: figure('visits', { fn: 'count', alias: 'n' }, 'seen_on') }, 12),
        item('w_split', 'chart-donut', { title: 'Split', binding: { connectionId, source: { name: 'orders' }, shape: 'categorical', groupBy: ['amount'], aggregations: [{ fn: 'count', alias: 'n' }] } }, 16),
      ]),
    });
  }, 120_000);

  afterAll(async () => {
    await t?.app.close();
    source?.close();
    await rm(dir, { recursive: true, force: true });
  });

  it('knows a board’s figures that can say how far they moved', () => {
    expect(boardFigures(board.config).map((one) => [one.figureId, one.title])).toEqual([
      ['w_revenue', 'Revenue'],
      ['w_orders', 'Orders'],
      ['w_visits', 'visits'],
    ]);
  });

  it('reads nothing before a card was shown; a card shown is refused to someone who may not open the board, and empty before its first night', async () => {
    expect(await runInsights({ meta: t.meta, manager: t.manager, written: unchanged })).toMatchObject({ boards: 0, read: 0 });
    expect((await show(t.users.viewer)).statusCode).toBe(403);
    expect(await insightsRepo(t.meta).board(board.id)).toBeNull();
    await permissionsRepo(t.meta).grant(t.roles.viewer.id, 'page', board.id, { view: true, edit: false } as never);
    await permissionsRepo(t.meta).grant(t.roles.admin.id, 'page', board.id, { view: true, edit: false } as never);
    const first = await show(t.users.viewer);
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().result).toEqual({ shape: 'record-list', rows: [], columns: [], total: 0 });
    expect((await insightsRepo(t.meta).board(board.id))?.viewedAt).toBeGreaterThan(0);
  });

  it('reads a shown board at night and keeps the figures that moved, biggest first, out of the layout', async () => {
    const run = await runInsights({ meta: t.meta, manager: t.manager, written: unchanged });
    expect(run).toMatchObject({ boards: 1, read: 1, unchanged: 0, left: 0, failed: 0 });
    const lines = await insightsRepo(t.meta).linesOf(board.id);
    // Orders did not move (3 against 3): no line.
    expect(lines.map((line) => [line.figureId, line.line.value, line.line.prior])).toEqual([
      ['w_visits', 4, 1],
      ['w_revenue', 200, 300],
    ]);
    expect((await pagesRepo(t.meta).findById(board.id))?.revision).toBe(board.revision);
  });

  it('shows each line as the person looking reads it: a figure they may not read has none', async () => {
    const shown = await show(t.users.admin);
    expect(shown.statusCode, shown.body).toBe(200);
    const admin = shown.json().result as { rows: Record<string, unknown>[] };
    expect(admin.rows).toEqual([
      { id: 'w_visits', icon: 'trend-up', tone: 'pos', tag: '+300%', title: 'visits', score: 3 },
      { id: 'w_revenue', icon: 'trend-down', tone: 'danger', tag: '−33%', title: 'Revenue', score: 1 / 3 },
    ]);
    const viewer = (await show(t.users.viewer)).json().result as { rows: Record<string, unknown>[] };
    expect(viewer.rows.map((row) => row['id'])).toEqual(['w_revenue']);
  });

  it('reads a board again only when a source changed, or its read is a week old', async () => {
    expect(await runInsights({ meta: t.meta, manager: t.manager, written: unchanged })).toMatchObject({ read: 0, unchanged: 1 });
    expect(await runInsights({ meta: t.meta, manager: t.manager, written: { writtenSince: (_c, table) => table === 'main.visits' } })).toMatchObject({ read: 1, unchanged: 0 });
    // Since before this process started: it cannot say, so it reads.
    expect(await runInsights({ meta: t.meta, manager: t.manager, written: { writtenSince: () => null } })).toMatchObject({ read: 1 });
    expect(await runInsights({ meta: t.meta, manager: t.manager, written: unchanged, now: () => Date.now() + 8 * DAY })).toMatchObject({ read: 1 });
  });

  it('stops at its deadline, the board left for the next night with its lines as they were', async () => {
    const before = await insightsRepo(t.meta).board(board.id);
    let clock = Date.now() + 9 * DAY;
    const run = await runInsights({ meta: t.meta, manager: t.manager, written: unchanged, deadlineMs: 1, now: () => (clock += 1) });
    expect(run).toMatchObject({ boards: 1, read: 0, left: 1 });
    expect(await insightsRepo(t.meta).board(board.id)).toEqual(before);
    expect(await insightsRepo(t.meta).linesOf(board.id)).toHaveLength(2);
  });

  it('removes the lines of a board that lost its card, or is gone', async () => {
    const plain = await pagesRepo(t.meta).create({ connectionId, slug: 'plain', type: 'page-dashboard', title: 'Plain', config: envelope([]) });
    await insightsRepo(t.meta).markViewed(plain.id, Date.now());
    await insightsRepo(t.meta).markViewed('page_gone', Date.now());
    expect(await runInsights({ meta: t.meta, manager: t.manager, written: unchanged })).toMatchObject({ boards: 3, removed: 2 });
    expect(await insightsRepo(t.meta).board('page_gone')).toBeNull();
  });

  it('refuses an insights binding that names no board', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/api/v1/widget-data/query', headers: asUser(t.users.admin), payload: { descriptor: { ...insightsBinding(board.id), insights: {} } } });
    expect(res.statusCode).toBe(422);
  });
});
