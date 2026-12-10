// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A figure crosses a line (`automations/figure-alerts.ts`).
 *
 * The trigger: every 15 minutes at most, a card's one number, never in an
 * app's manifest; a stored rule of a kind this build does not know is left
 * out of every list rather than taking the list down. The scanner: one check
 * claimed once (a second tick, or process, finds it moved on), at most two
 * checks of one database under way, each rule put off by a jitter of its own.
 * The check: read as the person who saved the rule, the rule run once when
 * the figure comes onto the side it watches and again only after it was back
 * on the other, at most ten times a day; paused at once when the saver loses
 * the read, and after three failed reads, the saver told. And the two meta
 * columns, the claim and the compare-and-set, on every meta engine.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { manifestTriggerSchema } from '@adminium/manifest';
import {
  automationRunsRepo,
  automationTriggerSchema,
  automationsRepo,
  jobsRepo,
  notificationsRepo,
  permissionsRepo,
  type Automation,
  type AutomationGraph,
  type AutomationTrigger,
  type EnqueueJobInput,
  type Job,
} from '@adminium/meta';

import {
  FIGURE_CHECK_KIND,
  FIGURE_PAUSED_KIND,
  figureJitterMs,
  isOwnAlert,
  nextFigureCheck,
  OWN_ALERTS_URL,
  registerFigureCheckHandler,
  scanDueFigures,
  sideOf,
} from '../src/automations/figure-alerts.js';
import type { AddOnInstalls } from '../src/apps/table-ref.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { automationsRoutes } from '../src/routes/automations/index.js';
import { asUser, buildDataTestApp, createConnectionViaApi, introspectViaApi, type DataTestContext } from './connections-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const NOTHING_INSTALLED: AddOnInstalls = { installed: () => null, tableOf: () => null, refOf: (_connectionId, tableId) => tableId, keys: () => [], tableOfRef: () => null, featureOn: () => false };
const GRAPH: AutomationGraph = { version: 1, nodes: [{ id: 'n1', kind: 'trigger', title: 'Trigger' }] };
const T0 = Date.UTC(2026, 11, 10, 9, 0, 0);
const MINUTE = 60_000;

const figure = (connectionId: string, patch: Partial<Extract<AutomationTrigger, { kind: 'figure' }>> = {}): AutomationTrigger => ({
  kind: 'figure',
  connectionId,
  descriptor: { source: { name: 'orders' }, shape: 'single-metric', aggregations: [{ fn: 'sum', column: 'amount', alias: 'total' }] },
  crosses: 'above',
  line: 150,
  schedule: { kind: 'interval', everyMinutes: '15' },
  ...patch,
});

describe('the figure trigger', () => {
  it('is checked every 15 minutes at most, and is no app’s', () => {
    expect(automationTriggerSchema.safeParse(figure('c')).success).toBe(true);
    expect(automationTriggerSchema.safeParse(figure('c', { schedule: { kind: 'interval', everyMinutes: '5' } })).success).toBe(false);
    expect(automationTriggerSchema.safeParse(figure('c', { schedule: { kind: 'daily', time: '09:00', timezone: 'Europe/Berlin' } })).success).toBe(true);
    expect(manifestTriggerSchema.safeParse({ ...figure('c'), connectionId: undefined }).success).toBe(false);
  });

  it('takes a side only off the line, and starts off the side it watches', () => {
    expect(sideOf(200, 150, 'above', '')).toBe('above');
    expect(sideOf(100, 150, 'above', 'above')).toBe('below');
    expect(sideOf(150, 150, 'above', 'above')).toBe('above');
    expect(sideOf(150, 150, 'above', '')).toBe('below');
    expect(sideOf(null, 150, 'below', '')).toBe('above');
  });

  it('puts each rule off by a jitter of its own, and never sooner than ten times its last check took', () => {
    const schedule = { kind: 'interval', everyMinutes: '15' } as const;
    const a = figureJitterMs('auto_a', schedule);
    expect(a).toBe(figureJitterMs('auto_a', schedule));
    expect(a).toBeLessThan((15 * MINUTE) / 4);
    expect(new Set(['auto_a', 'auto_b', 'auto_c', 'auto_d'].map((id) => figureJitterMs(id, schedule))).size).toBeGreaterThan(1);
    const rule = { id: 'auto_a', trigger: figure('c'), figureState: null } as unknown as Automation;
    expect(nextFigureCheck(rule, T0)).toBe(T0 + 15 * MINUTE + a);
    const slow = { ...rule, figureState: { durationMs: 3 * MINUTE } } as unknown as Automation;
    expect(nextFigureCheck(slow, T0)).toBe(T0 + 30 * MINUTE);
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a figure rule in the meta store [${engine.name}]`, () => {
    let handle: MetaHandle;
    beforeAll(async () => {
      handle = await engine.make();
    }, 120_000);
    afterAll(async () => handle?.destroy());

    it('is claimed once, flips its side by compare-and-set, and an unreadable rule is left out of the lists', async () => {
      const rules = automationsRepo(handle.meta);
      const rule = await rules.create({ connectionId: null, name: 'Big day', trigger: figure('conn_x'), graph: GRAPH, enabled: true, nextRunAt: T0 }, T0);
      expect(rule.figureSide).toBe('');
      expect((await rules.listDueFigures(T0)).map((one) => one.id)).toEqual([rule.id]);
      expect(await rules.listDue(T0)).toEqual([]);
      expect(await rules.claimFigureCheck(rule.id, T0, T0 + 15 * MINUTE)).toBe(true);
      expect(await rules.claimFigureCheck(rule.id, T0, T0 + 15 * MINUTE)).toBe(false);
      expect(await rules.listDueFigures(T0)).toEqual([]);

      const state = { value: 200, at: T0, durationMs: 12, failures: 0, error: null, day: '2026-12-10', fired: 1, paused: null };
      expect(await rules.recordFigure(rule.id, { state, side: { from: '', to: 'above' }, lastRunAt: T0 })).toBe(true);
      // The same crossing seen again by a slower check: the side is not '' any more, so it is told no.
      expect(await rules.recordFigure(rule.id, { state, side: { from: '', to: 'above' } })).toBe(false);
      const stored = await rules.findById(rule.id);
      expect(stored).toMatchObject({ figureSide: 'above', figureState: state, lastRunAt: T0 });
      expect(await rules.recordFigure(rule.id, { state: { ...state, paused: 'failures' }, pause: true })).toBe(true);
      expect((await rules.findById(rule.id))?.enabled).toBe(false);

      // A trigger a newer build wrote: every list goes on without it.
      await sql`update adminium_automations set ${sql.ref('trigger')} = ${JSON.stringify({ kind: 'weather', city: 'Berlin' })} where id = ${rule.id}`.execute(handle.meta.db);
      expect(await rules.list()).toEqual([]);
      expect(await rules.findById(rule.id)).toBeNull();
      await rules.resetFigure(rule.id);
    });
  });
}

describe('checking a figure', () => {
  let t: DataTestContext;
  let dir: string;
  let source: BetterSqlite3.Database;
  let connectionId: string;
  let now: number;
  let enqueued: EnqueueJobInput[];
  const registry = createJobRegistry();

  async function enqueue(input: EnqueueJobInput): Promise<Job> {
    enqueued.push(input);
    return jobsRepo(t.meta).enqueue(input, now);
  }
  const ctx = { jobId: 'job', kind: FIGURE_CHECK_KIND, attempt: 1, maxAttempts: 1, signal: new AbortController().signal, log: () => undefined, progress: () => undefined } as never;
  const check = (rule: Automation) => registry.get(FIGURE_CHECK_KIND)!.run({ automationId: rule.id, connectionId, due: now }, ctx) as Promise<Record<string, unknown>>;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'figure-alerts-'));
    const file = join(dir, 'shop.db');
    source = new BetterSqlite3(file);
    source.exec('create table orders (id integer primary key, amount integer not null, note text null)');
    source.exec('insert into orders (id, amount) values (1, 60), (2, 40)');
    t = await buildDataTestApp({
      now: () => now,
      extraRoutes: async (api, routes) => {
        await api.register(automationsRoutes({ meta: routes.meta, manager: routes.manager, secret: TEST_SECRET, enqueue, now: () => now, installs: async () => NOTHING_INSTALLED }) as never);
      },
    });
    connectionId = await createConnectionViaApi(t, `sqlite:${file}`, 'shop', 'sqlite');
    await introspectViaApi(t, connectionId);
    registerFigureCheckHandler(registry, { meta: t.meta, manager: t.manager, enqueue, now: () => now });
  }, 120_000);

  afterAll(async () => {
    await t?.app.close();
    source?.close();
    await rm(dir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    now = T0;
    enqueued = [];
    source.exec('delete from orders; insert into orders (id, amount) values (1, 60), (2, 40)');
    await t.grantTable(t.roles.viewer, connectionId, 'main.orders', { read: true });
  });

  afterEach(async () => {
    for (const rule of await automationsRepo(t.meta).list()) await automationsRepo(t.meta).remove(rule.id);
  });

  const make = (patch: Partial<Extract<AutomationTrigger, { kind: 'figure' }>> = {}, createdBy: string | null = t.users.viewer.id) =>
    automationsRepo(t.meta).create({ connectionId, name: 'Sales pass 150', trigger: figure(connectionId, patch), graph: GRAPH, enabled: true, nextRunAt: now, createdBy }, now);
  const runsOf = async (rule: Automation) => (await automationRunsRepo(t.meta).list({ since: 0 })).filter((run) => run.automationId === rule.id);

  it('runs the rule once when the figure comes over its line, and again only after it was back under', async () => {
    const rule = await make();
    expect(await check(rule)).toMatchObject({ checked: true, value: 100, side: 'below', ran: false });
    source.exec('insert into orders (id, amount) values (3, 100)');
    now += 15 * MINUTE;
    expect(await check(rule)).toMatchObject({ value: 200, side: 'above', ran: true });
    const runs = await runsOf(rule);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ origin: 'schedule', triggerEvent: { event: 'schedule.tick', record: null, snapshot: { figure: 200, line: 150, crosses: 'above' } } });
    expect(enqueued.filter((job) => job.kind === 'automation.run')).toHaveLength(1);
    // Still over: nothing.
    now += 15 * MINUTE;
    expect(await check(rule)).toMatchObject({ value: 200, ran: false });
    // Under, then over again: a second run.
    source.exec('delete from orders where id = 3');
    now += 15 * MINUTE;
    expect(await check(rule)).toMatchObject({ side: 'below', ran: false });
    source.exec('insert into orders (id, amount) values (4, 500)');
    now += 15 * MINUTE;
    expect(await check(rule)).toMatchObject({ value: 600, ran: true });
    expect(await runsOf(rule)).toHaveLength(2);
    expect((await automationsRepo(t.meta).findById(rule.id))?.figureState).toMatchObject({ value: 600, failures: 0, fired: 2, firedAt: now, day: '2026-12-10', paused: null });
    // A check that runs nothing keeps when it last ran.
    const ranAt = now;
    now += 15 * MINUTE;
    await check(rule);
    expect((await automationsRepo(t.meta).findById(rule.id))?.figureState).toMatchObject({ firedAt: ranAt });
  });

  it('runs at most ten times a day: a crossing past that moves the side and runs nothing', async () => {
    const rule = await make();
    await automationsRepo(t.meta).recordFigure(rule.id, { state: { value: 100, at: now, durationMs: 1, failures: 0, error: null, day: '2026-12-10', fired: 10, paused: null }, side: { from: '', to: 'below' } });
    source.exec('insert into orders (id, amount) values (3, 100)');
    expect(await check(rule)).toMatchObject({ side: 'above', ran: false });
    expect(await runsOf(rule)).toHaveLength(0);
    // The next day counts afresh.
    source.exec('delete from orders where id = 3');
    now += 24 * 60 * MINUTE;
    await check(rule);
    source.exec('insert into orders (id, amount) values (3, 100)');
    now += 15 * MINUTE;
    expect(await check(rule)).toMatchObject({ ran: true });
  });

  it('runs once when two checks see the same crossing', async () => {
    const rule = await make();
    source.exec('insert into orders (id, amount) values (3, 100)');
    const both = await Promise.all([check(rule), check(rule)]);
    expect(both.filter((one) => one['ran'] === true)).toHaveLength(1);
    expect(await runsOf(rule)).toHaveLength(1);
  });

  it('reads as the person who saved it: their read taken away pauses the rule at once, and they are told', async () => {
    const rule = await make();
    await t.grantTable(t.roles.viewer, connectionId, 'main.orders', { read: false });
    expect(await check(rule)).toMatchObject({ checked: false, paused: 'lost-read' });
    const stored = (await automationsRepo(t.meta).findById(rule.id))!;
    expect(stored.enabled).toBe(false);
    expect(stored.figureState).toMatchObject({ paused: 'lost-read' });
    const told = (await notificationsRepo(t.meta).listForUser(t.users.viewer.id)).filter((note) => note.kind === FIGURE_PAUSED_KIND);
    expect(told).toHaveLength(1);
    expect(told[0]?.title).toBe('Rule paused: Sales pass 150');
    // A rule made in Automations is opened there.
    expect(told[0]?.actionUrl).toBe('/automations');
    // Paused, it is not checked again.
    expect(await check(rule)).toMatchObject({ checked: false });
  });

  it('sends the saver of their own alert to their alerts list when it pauses', async () => {
    const viewer = t.users.viewer.id;
    const tell: AutomationGraph = {
      version: 1,
      nodes: [
        { id: 'trigger', kind: 'trigger', title: 'Sales pass 150' },
        { id: 'tell', kind: 'action', title: '', onError: false, action: { kind: 'notification', to: { users: [viewer] }, title: 'Sales pass 150', body: null } },
      ],
    };
    const rule = await automationsRepo(t.meta).create({ connectionId, name: 'Sales pass 150', trigger: figure(connectionId), graph: tell, enabled: true, nextRunAt: now, createdBy: viewer }, now);
    expect(isOwnAlert(rule, viewer)).toBe(true);
    expect(isOwnAlert(rule, t.users.admin.id)).toBe(false);
    await t.grantTable(t.roles.viewer, connectionId, 'main.orders', { read: false });
    expect(await check(rule)).toMatchObject({ paused: 'lost-read' });
    const told = (await notificationsRepo(t.meta).listForUser(viewer)).filter((note) => note.kind === FIGURE_PAUSED_KIND && note.entity?.['automationId'] === rule.id);
    expect(told.map((note) => note.actionUrl)).toEqual([OWN_ALERTS_URL]);
  });

  it('pauses after three failed reads in a row, not before', async () => {
    const rule = await make({ descriptor: { source: { name: 'orders' }, shape: 'single-metric', aggregations: [{ fn: 'sum', column: 'gone', alias: 'total' }] } });
    expect(await check(rule)).toMatchObject({ checked: false, failures: 1 });
    expect(await check(rule)).toMatchObject({ checked: false, failures: 2 });
    expect(await check(rule)).toMatchObject({ checked: false, paused: 'failures' });
    expect((await automationsRepo(t.meta).findById(rule.id))?.enabled).toBe(false);
  });

  it('pauses a rule nobody saved', async () => {
    const rule = await make({}, null);
    expect(await check(rule)).toMatchObject({ paused: 'no-saver' });
  });

  it('claims each due check once, at most two of a database at a time', async () => {
    const rules = [await make(), await make(), await make()];
    const first = await scanDueFigures({ meta: t.meta, enqueue, now: () => now });
    expect(first).toEqual({ due: 3, started: 2, waiting: 1 });
    const checks = enqueued.filter((job) => job.kind === FIGURE_CHECK_KIND);
    expect(checks).toHaveLength(2);
    expect(checks[0]?.payload).toMatchObject({ connectionId, due: T0 });
    // The two are still under way: the third waits, the claimed ones are not due any more.
    expect(await scanDueFigures({ meta: t.meta, enqueue, now: () => now })).toEqual({ due: 1, started: 0, waiting: 1 });
    for (const job of await jobsRepo(t.meta).activeOfKind(FIGURE_CHECK_KIND)) await jobsRepo(t.meta).cancel(job.id, now);
    expect(await scanDueFigures({ meta: t.meta, enqueue, now: () => now })).toEqual({ due: 1, started: 1, waiting: 0 });
    const next = (await automationsRepo(t.meta).findById(rules[0]!.id))!.nextRunAt!;
    expect(next).toBeGreaterThanOrEqual(T0 + 15 * MINUTE);
    expect(next).toBeLessThan(T0 + 15 * MINUTE + (15 * MINUTE) / 4);
  });

  it('is saved through the rules route with its first check, and refused when it is no single figure', async () => {
    await t.grantTable(t.roles.admin, connectionId, 'main.orders', { read: true });
    await permissionsRepo(t.meta).grant(t.roles.admin.id, 'system', 'automations.manage', { allowed: true });
    const save = (trigger: AutomationTrigger) =>
      t.app.inject({ method: 'POST', url: '/api/v1/automations', headers: asUser(t.users.admin), payload: { connectionId, name: 'Over 150', trigger, graph: GRAPH, enabled: true } });
    const made = await save(figure(connectionId));
    expect(made.statusCode, made.body).toBe(201);
    const stored = (await automationsRepo(t.meta).findById((made.json() as { id: string }).id))!;
    expect(stored.trigger.kind).toBe('figure');
    expect(stored.createdBy).toBe(t.users.admin.id);
    expect(stored.nextRunAt).toBe(T0 + 15 * MINUTE);
    expect((await save(figure(connectionId, { descriptor: { source: { name: 'orders' }, shape: 'categorical', groupBy: ['note'], aggregations: [{ fn: 'count', alias: 'n' }] } }))).statusCode).toBe(422);
    expect((await save(figure(connectionId, { descriptor: { source: { name: 'nowhere' }, shape: 'single-metric', aggregations: [{ fn: 'count', alias: 'n' }] } }))).statusCode).toBe(422);
    expect((await save({ ...figure(connectionId), schedule: { kind: 'interval', everyMinutes: '5' } } as AutomationTrigger)).statusCode).toBe(422);
  });
});
