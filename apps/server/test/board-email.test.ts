// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The board email: a scheduled report of `kind: 'board'`.
 *
 * The two columns on every meta engine; saved through the reports route with
 * 08:00 on Mondays in the business's zone when no schedule is given, refused
 * for a page that is no board, for people not of this server, for cards not
 * on the board; a run mails each recipient their OWN figures, in their
 * language, names the ones they may not read in one line, skips (and tells
 * the sender of) one who may not open the board, and fails with the existing
 * notice when nobody can be sent it; the preview says per person what they
 * will see, the figures only in the asker's own row; an app save leaves it out.
 * The email's period: on every source engine, a card that follows the
 * board's period is read over the 7 or 30 days before the send (against the
 * span before), a card with its own window keeps it.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  notificationsRepo,
  pagesRepo,
  permissionsRepo,
  scheduledReportsRepo,
  settingsRepo,
  snapshotsRepo,
  userPrefsRepo,
  type Page,
} from '@adminium/meta';
import { parseDatabaseModel } from '@adminium/engine';

import { decryptSecret, encryptSecret } from '../src/config/secrets.js';
import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { emailSecretKey } from '../src/email/config.js';
import { emailEnvelopeKey } from '../src/email/send.js';
import {
  BOARD_EMAIL_READS_MAX,
  assertBoardEmailSize,
  boardEmailFigures,
  boardForRecipient,
  emailPeriodDays,
  figureLine,
  figureOverPeriod,
  periodLine,
} from '../src/jobs/board-email.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { REPORT_FAILED_KIND, REPORT_READY_KIND, REPORT_RUN_KIND, registerReportRunHandler } from '../src/jobs/report-run.js';
import { businessZone } from '../src/notifications/notify.js';
import { scheduledReportsRoutes } from '../src/routes/scheduled-reports/index.js';
import { asUser, buildDataTestApp, createConnectionViaApi, introspectViaApi, type DataTestContext } from './connections-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { freshSourceDatabase, SOURCE_LEGS } from './source-databases.js';

const DAY = 86_400_000;

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a board email in the meta store [${engine.name}]`, () => {
    let handle: MetaHandle;
    beforeAll(async () => {
      handle = await engine.make();
    }, 120_000);
    afterAll(async () => handle?.destroy());

    it('keeps its kind and options; a report made before reads as a table report', async () => {
      const reports = scheduledReportsRepo(handle.meta);
      const pageT = await pagesRepo(handle.meta).create({ slug: 'snap', type: 'page-crud', title: 'Snap', config: {} });
      const pageB = await pagesRepo(handle.meta).create({ slug: 'board', type: 'page-dashboard', title: 'Board', config: {} });
      const schedule = { frequency: 'weekly' as const, dayOfWeek: 1, time: '08:00', timezone: 'Europe/Berlin' };
      const table = await reports.create({ pageId: pageT.id, name: 'Snapshot', schedule, recipients: [], format: 'pdf', nextRunAt: null });
      expect(table).toMatchObject({ kind: 'table', boardOptions: null });
      const board = await reports.create({ pageId: pageB.id, name: 'Weekly', schedule, recipients: ['usr_a'], format: 'pdf', kind: 'board', boardOptions: { figures: ['w1', 'w2'] }, nextRunAt: 1 });
      expect(await reports.findById(board.id)).toMatchObject({ kind: 'board', boardOptions: { figures: ['w1', 'w2'] }, recipients: ['usr_a'] });
      expect(await reports.update(board.id, { boardOptions: { period: '30-days-before' } })).toMatchObject({ boardOptions: { period: '30-days-before' } });
      expect((await reports.findById(board.id))?.boardOptions).toEqual({ period: '30-days-before' });
      expect(await reports.update(board.id, { boardOptions: null })).toMatchObject({ boardOptions: null });
      expect((await reports.findById(table.id))?.kind).toBe('table');
    });
  });
}

describe('the board email', () => {
  let t: DataTestContext;
  let dir: string;
  let source: BetterSqlite3.Database;
  let connectionId: string;
  let board: Page;
  let crud: Page;
  const registry = createJobRegistry();

  const isoDay = (back: number): string => new Date(Date.now() - back * DAY).toISOString().slice(0, 10);
  const figure = (table: string, shape: string, aggregation: Record<string, unknown>, window?: Record<string, unknown>) => ({
    v: 2,
    connectionId,
    source: { name: table },
    shape,
    aggregations: [aggregation],
    ...(window === undefined ? {} : { window }),
  });
  const item = (i: string, widget: string, config: Record<string, unknown>, y: number) => ({ i, widget, x: 0, y, w: 6, h: 4, config });
  const envelope = (kind: string, items: unknown[]) => ({
    v: 1,
    kind,
    id: 'page_board_mail',
    template: kind === 'dashboard' ? 'page-dashboard' : 'page-crud',
    title: { key: 'x', fallback: 'Sales' },
    source: { connectionId, table: kind === 'dashboard' ? null : 'main.orders' },
    nav: { visible: true },
    access: { minRole: 'viewer', permissions: [] },
    config: kind === 'dashboard' ? { layout: { version: 1, items } } : {},
  });
  const save = (payload: Record<string, unknown>, user = t.users.admin) => t.app.inject({ method: 'POST', url: '/api/v1/scheduled-reports', headers: asUser(user), payload });
  const mails = async () =>
    (await t.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'email.send').orderBy('createdAt').orderBy('id').execute()).map((job) => {
      const payload = (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { envelope: string };
      return JSON.parse(decryptSecret(payload.envelope, emailEnvelopeKey(TEST_SECRET))) as { to: string; subject: string; text: string };
    });
  const ctx = { jobId: 'job', kind: REPORT_RUN_KIND, attempt: 1, maxAttempts: 1, signal: new AbortController().signal, log: () => undefined, progress: () => undefined } as never;
  const run = (reportId: string) => registry.get(REPORT_RUN_KIND)!.run({ reportId }, ctx);

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'board-email-'));
    const file = join(dir, 'shop.db');
    source = new BetterSqlite3(file);
    source.exec('create table orders (id integer primary key, amount integer not null, placed_on text not null)');
    source.exec('create table visits (id integer primary key, seen_on text not null)');
    const order = source.prepare('insert into orders (amount, placed_on) values (?, ?)');
    for (const [amount, back] of [[1200, 2], [300, 3]] as const) order.run(amount, isoDay(back));
    const visit = source.prepare('insert into visits (seen_on) values (?)');
    for (const back of [1, 2, 3, 4, 45]) visit.run(isoDay(back));
    t = await buildDataTestApp({
      extraRoutes: async (api, routes) => {
        await api.register(scheduledReportsRoutes({ meta: routes.meta, manager: routes.manager }) as never);
      },
    });
    connectionId = await createConnectionViaApi(t, `sqlite:${file}`, 'shop', 'sqlite');
    await introspectViaApi(t, connectionId);
    for (const table of ['main.orders', 'main.visits']) await t.grantTable(t.roles.admin, connectionId, table, { read: true });
    await t.grantTable(t.roles.viewer, connectionId, 'main.orders', { read: true });
    await permissionsRepo(t.meta).grant(t.roles.admin.id, 'system', 'reports.manage', { allowed: true });
    board = await pagesRepo(t.meta).create({
      connectionId,
      slug: 'sales',
      type: 'page-dashboard',
      title: 'Sales',
      createdBy: t.users.admin.id,
      config: envelope('dashboard', [
        item('w_revenue', 'kpi-card', { title: 'Revenue', binding: figure('orders', 'single-metric', { fn: 'sum', column: 'amount', alias: 'revenue' }) }, 0),
        item('w_visits', 'kpi-card', { binding: figure('visits', 'metric+delta', { fn: 'count', alias: 'n' }, { column: 'seen_on', last: 30, unit: 'day', compareToPrior: true }) }, 4),
        item('w_split', 'chart-donut', { title: 'Split', binding: { connectionId, source: { name: 'orders' }, shape: 'categorical', groupBy: ['amount'], aggregations: [{ fn: 'count', alias: 'n' }] } }, 8),
      ]),
    });
    crud = await pagesRepo(t.meta).create({ connectionId, slug: 'orders', type: 'page-crud', title: 'Orders', config: envelope('crud', []) });
    for (const role of [t.roles.admin, t.roles.viewer]) await permissionsRepo(t.meta).grant(role.id, 'page', board.id, { view: true, edit: false } as never);
    await settingsRepo(t.meta).set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('hunter2', emailSecretKey(TEST_SECRET)), from: 'Shop <no-reply@shop.example>', secure: false } as never);
    await userPrefsRepo(t.meta).set(t.users.viewer.id, { locale: 'de_DE' } as never);
    await seedBuiltinEmailTemplates(t.meta);
    registerReportRunHandler(registry, { meta: t.meta, registry, manager: t.manager, secret: TEST_SECRET });
  }, 120_000);

  afterAll(async () => {
    await t?.app.close();
    source?.close();
    await rm(dir, { recursive: true, force: true });
  });

  it('carries the board’s number cards, and caps a run’s reads', () => {
    expect(boardEmailFigures(board.config, null).map((one) => [one.id, one.title])).toEqual([['w_revenue', 'Revenue'], ['w_visits', 'visits']]);
    expect(boardEmailFigures(board.config, { figures: ['w_visits'] }).map((one) => one.id)).toEqual(['w_visits']);
    expect(() => assertBoardEmailSize(50, 4)).not.toThrow();
    expect(() => assertBoardEmailSize(51, 1)).toThrow();
    expect(() => assertBoardEmailSize(20, 11)).toThrow(`at most ${String(BOARD_EMAIL_READS_MAX)}`);
    expect(figureLine({ id: 'a', title: 'Revenue', value: 1500.5, deltaPct: -0.25, follows: false }, 'de_DE')).toBe('Revenue: 1.500,5 (−25%)');
    expect(figureLine({ id: 'a', title: 'Revenue', value: null, deltaPct: null, follows: false }, 'en_US')).toBe('Revenue: –');
  });

  it('reads the email’s days on the database’s clock, and gives them only to a card that follows the board’s period', () => {
    // Monday 7 December 2026, 08:00 in Berlin.
    const at = new Date(Date.UTC(2026, 11, 7, 7));
    expect(emailPeriodDays('7-days-before', at, 'Europe/Berlin')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(emailPeriodDays('30-days-before', at, 'Europe/Berlin')).toEqual({ from: '2026-11-07', to: '2026-12-06' });
    expect(emailPeriodDays('month-before', at, 'Europe/Berlin')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    // 23:30 UTC on 6 December is already the 7th in Auckland.
    expect(emailPeriodDays('7-days-before', new Date(Date.UTC(2026, 11, 6, 23, 30)), 'Pacific/Auckland')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(emailPeriodDays('month-before', new Date(Date.UTC(2027, 0, 4, 9)), 'UTC')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    const days = { from: '2026-11-30', to: '2026-12-06' };
    const follows = { connectionId: 'c', source: { name: 'orders' }, shape: 'metric+delta', aggregations: [{ fn: 'count', alias: 'n' }], window: { column: 'placed_on', last: 30, unit: 'day', param: 'period', compareParam: 'compare' } } as never;
    // Held against the span before, as the board's "compare with" holds it.
    expect(figureOverPeriod(follows, days)).toMatchObject({ follows: true, params: { period: '2026-11-30..2026-12-06', compare: 'prior' }, descriptor: { v: 2 } });
    const own = { connectionId: 'c', source: { name: 'orders' }, shape: 'metric+delta', aggregations: [{ fn: 'count', alias: 'n' }], window: { column: 'placed_on', last: 12, unit: 'month' } } as never;
    expect(figureOverPeriod(own, days)).toEqual({ descriptor: own, params: undefined, follows: false });
    // Spaces aside (each runtime's Intl picks its own around the dash).
    const plain = (text: string): string => text.replace(/\s+/gu, ' ');
    expect(plain(periodLine(days, 'en_US'))).toBe('Nov 30 – Dec 6, 2026');
    expect(plain(periodLine(days, 'de_DE'))).toBe('30. Nov. – 6. Dez. 2026');
  });

  it('is saved for 08:00 on Mondays in the business’s zone, and refused for what it cannot carry', async () => {
    const made = await save({ pageId: board.id, name: 'Weekly sales', kind: 'board', recipients: [t.users.admin.id, t.users.viewer.id, t.users.editor.id, t.users.viewer.id] });
    expect(made.statusCode, made.body).toBe(201);
    const data = made.json().data as Record<string, unknown>;
    expect(data).toMatchObject({ kind: 'board', boardOptions: null, recipients: [t.users.admin.id, t.users.viewer.id, t.users.editor.id] });
    expect(data['schedule']).toEqual({ frequency: 'weekly', dayOfWeek: 1, time: '08:00', timezone: await businessZone(t.meta) });
    expect(typeof data['nextRunAt']).toBe('number');
    // Another day and time, picked without a zone, keep the business's zone.
    const friday = await save({ pageId: board.id, name: 'Friday sales', kind: 'board', recipients: [t.users.admin.id], schedule: { frequency: 'weekly', dayOfWeek: 5, time: '17:30', timezone: '' } });
    expect(friday.statusCode, friday.body).toBe(201);
    expect((friday.json().data as Record<string, unknown>)['schedule']).toEqual({ frequency: 'weekly', dayOfWeek: 5, time: '17:30', timezone: await businessZone(t.meta) });

    expect((await save({ pageId: crud.id, name: 'x', kind: 'board', recipients: [t.users.admin.id] })).statusCode).toBe(422);
    expect((await save({ pageId: board.id, name: 'x', kind: 'board', recipients: ['usr_nobody'] })).statusCode).toBe(422);
    expect((await save({ pageId: board.id, name: 'x', kind: 'board', recipients: [] })).statusCode).toBe(422);
    expect((await save({ pageId: board.id, name: 'x', kind: 'board', recipients: [t.users.admin.id], boardOptions: { figures: ['w_split'] } })).statusCode).toBe(422);
    // A table report still needs its schedule.
    expect((await save({ pageId: crud.id, name: 'x', recipients: [] })).statusCode).toBe(422);
  });

  it('mails each person their own figures in their language, names the ones left out, and tells the sender who was skipped', async () => {
    const report = (await scheduledReportsRepo(t.meta).list()).find((one) => one.name === 'Weekly sales')!;
    await run(report.id);
    const sent = await mails();
    expect(sent.map((mail) => mail.to).sort()).toEqual([t.users.admin.email, t.users.viewer.email].sort());
    const admin = sent.find((mail) => mail.to === t.users.admin.email)!;
    expect(admin.subject).toBe('Sales: the figures');
    expect(admin.text).toContain('Revenue: 1,500');
    expect(admin.text).toContain('visits: 4 (+300%)');
    expect(admin.text).not.toContain('Not shown to you');
    const viewer = sent.find((mail) => mail.to === t.users.viewer.email)!;
    expect(viewer.subject).toBe('Sales: die Zahlen');
    expect(viewer.text).toContain('Revenue: 1.500');
    expect(viewer.text).toContain('Für Sie nicht sichtbar: visits.');
    expect(viewer.text).not.toContain('visits: 4');
    const told = (await notificationsRepo(t.meta).listForUser(t.users.admin.id)).filter((note) => note.kind === REPORT_READY_KIND);
    expect(told[0]?.title).toBe('Board email sent: Weekly sales');
    expect(told[0]?.body).toContain('Sent to 2. Skipped:');
    expect(told[0]?.body).toContain('may not open the board');
    expect((await scheduledReportsRepo(t.meta).findById(report.id))?.lastRunAt).not.toBeNull();
  });

  it('fails with the existing notice when nobody can be sent it', async () => {
    const made = await save({ pageId: board.id, name: 'Nobody', kind: 'board', recipients: [t.users.editor.id] });
    expect(made.statusCode).toBe(201);
    await run((made.json().data as { id: string }).id);
    const failed = (await notificationsRepo(t.meta).listForUser(t.users.admin.id)).filter((note) => note.kind === REPORT_FAILED_KIND);
    expect(failed[0]?.title).toBe('Report failed: Nobody');
    expect(failed[0]?.body).toContain('Nobody could be sent this board email');
  });

  it('previews per person what they will see; the figures only in the asker’s own row', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/scheduled-reports/board-preview',
      headers: asUser(t.users.admin),
      payload: { pageId: board.id, recipients: [t.users.admin.id, t.users.viewer.id, t.users.editor.id] },
    });
    expect(res.statusCode, res.body).toBe(200);
    const data = res.json().data as { figures: unknown[]; days: unknown; recipients: Record<string, unknown>[] };
    expect(data.figures).toEqual([{ id: 'w_revenue', title: 'Revenue' }, { id: 'w_visits', title: 'visits' }]);
    // The 7 days before today, unless the email says other.
    const today = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    expect(data.days).toEqual({ from: new Date(today - 7 * DAY).toISOString().slice(0, 10), to: new Date(today - DAY).toISOString().slice(0, 10) });
    expect(data.recipients).toEqual([
      { userId: t.users.admin.id, name: t.users.admin.name, state: 'all', shown: ['w_revenue', 'w_visits'], leftOut: [], values: { w_revenue: { value: 1500, deltaPct: null }, w_visits: { value: 4, deltaPct: 3 } } },
      { userId: t.users.viewer.id, name: t.users.viewer.name, state: 'some', shown: ['w_revenue'], leftOut: ['w_visits'] },
      { userId: t.users.editor.id, name: t.users.editor.name, state: 'no-board', shown: [], leftOut: [] },
    ]);
    // Without the reports grant: refused.
    const viewer = await t.app.inject({ method: 'POST', url: '/api/v1/scheduled-reports/board-preview', headers: asUser(t.users.viewer), payload: { pageId: board.id, recipients: [t.users.viewer.id] } });
    expect(viewer.statusCode).toBe(403);
  });
});

/** The day `back` days before today (UTC), as a date column keeps it. */
const dayBack = (back: number): string => new Date(Date.now() - back * DAY).toISOString().slice(0, 10);

for (const [dialect, available] of SOURCE_LEGS) {
  describe.skipIf(!available)(`a board email's period on ${dialect}`, () => {
    let t: DataTestContext;
    let dir: string;
    let drop: () => Promise<void> = async () => undefined;
    let connectionId: string;
    let board: Page;

    beforeAll(async () => {
      dir = await mkdtemp(join(tmpdir(), 'board-email-period-'));
      const fresh = await freshSourceDatabase(dialect, dir, 'adminium_board_email');
      drop = fresh.drop;
      t = await buildDataTestApp();
      connectionId = await createConnectionViaApi(t, fresh.dsn, 'shop', dialect);
      const { db } = await t.manager.data(connectionId);
      await sql.raw('create table orders (id integer primary key, amount integer not null, placed_on date not null)').execute(db);
      // Today's order is in no period before today; 1–7 days back is the week before, 8–14 its span before; 31–60 days
      // back is the span before the 30 days.
      const orders: [number, number][] = [
        [0, 1],
        [1, 10],
        [3, 20],
        [6, 40],
        [10, 100],
        [20, 200],
        [40, 400],
      ];
      let id = 0;
      for (const [back, amount] of orders) {
        id += 1;
        await sql`insert into orders (id, amount, placed_on) values (${id}, ${amount}, ${dayBack(back)})`.execute(db);
      }
      await introspectViaApi(t, connectionId);
      const snapshot = (await snapshotsRepo(t.meta).latest(connectionId))!;
      for (const table of parseDatabaseModel(snapshot.schema).tables) await t.grantTable(t.roles.admin, connectionId, table.id, { read: true });
      const sum = { fn: 'sum', column: 'amount', alias: 'revenue' };
      board = await pagesRepo(t.meta).create({
        connectionId,
        slug: 'sales',
        type: 'page-dashboard',
        title: 'Sales',
        createdBy: t.users.admin.id,
        config: {
          v: 1,
          kind: 'dashboard',
          id: 'page_sales',
          template: 'page-dashboard',
          title: { key: 'x', fallback: 'Sales' },
          source: { connectionId, table: null },
          nav: { visible: true },
          access: { minRole: 'viewer', permissions: [] },
          config: {
            layout: {
              version: 1,
              items: [
                // Follows the board's period control (30 days on the board itself).
                { i: 'w_follows', widget: 'kpi-card', x: 0, y: 0, w: 6, h: 4, config: { title: 'Revenue', binding: { v: 2, connectionId, source: { name: 'orders' }, shape: 'metric+delta', aggregations: [sum], window: { column: 'placed_on', last: 30, unit: 'day', param: 'period', compareParam: 'compare' } } } },
                // A window of its own: the last 90 days, whatever the board's period.
                { i: 'w_own', widget: 'kpi-card', x: 6, y: 0, w: 6, h: 4, config: { title: 'Revenue, 90 days', binding: { v: 2, connectionId, source: { name: 'orders' }, shape: 'single-metric', aggregations: [sum], window: { column: 'placed_on', last: 90, unit: 'day' } } } },
              ],
            },
          },
        },
      });
      await permissionsRepo(t.meta).grant(t.roles.admin.id, 'page', board.id, { view: true, edit: false } as never);
    }, 120_000);

    afterAll(async () => {
      await t?.app.close();
      await drop();
      await rm(dir, { recursive: true, force: true });
    });

    const read = (period: '7-days-before' | '30-days-before') => boardForRecipient(t.meta, t.manager, board, boardEmailFigures(board.config, null), t.users.admin.id, new Date(), period);

    it('reads a card that follows the board over the 7 days before, against the 7 before those', async () => {
      const mine = await read('7-days-before');
      expect(mine.leftOut).toEqual([]);
      expect(mine.period).toEqual({ from: dayBack(7), to: dayBack(1) });
      const follows = mine.figures.find((one) => one.id === 'w_follows');
      expect(follows).toMatchObject({ value: 70, follows: true });
      expect(follows?.deltaPct).toBeCloseTo(-0.3, 6);
      // Its own 90 days: every order but today's at least (a rolling window's end on a date column is where the
      // engines part ways, which is not this test's), whatever the email's period.
      const own = mine.figures.find((one) => one.id === 'w_own');
      expect(own).toMatchObject({ follows: false });
      expect([770, 771]).toContain(own?.value);
    });

    it('reads it over the 30 days before when the email says so', async () => {
      const mine = await read('30-days-before');
      expect(mine.period).toEqual({ from: dayBack(30), to: dayBack(1) });
      const follows = mine.figures.find((one) => one.id === 'w_follows');
      expect(follows).toMatchObject({ value: 370, follows: true });
      expect(follows?.deltaPct).toBeCloseTo(-0.075, 6);
      expect([770, 771]).toContain(mine.figures.find((one) => one.id === 'w_own')?.value);
    });
  });
}
