// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Cohorts over rows (plan 89 D1, `widget-data/cohorts.ts`) on every engine:
 * customers by the month (or week) they joined, and the share of each seen
 * back in orders in each month after: the same matrix on SQLite, PostgreSQL
 * and MySQL, from a timestamp column and a date column, with periods that
 * have not come yet left empty, an order before its customer's month not
 * counted, and a customer outside the window left out. Refused where the
 * link is no link, the return table is not the reader's, or the binding is
 * an older version's; on SQLite refused above the heavy figures' rows (N5).
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { Kysely, sql, SqliteDialect } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { parseDatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { queryDescriptorSchema } from '@adminium/engine/config';

import { periodDays, periodsBetween } from '../src/widget-data/cohorts.js';
import { compileWidgetQuery } from '../src/widget-data/compiler.js';
import { capSqliteFigure } from '../src/widget-data/time-limit.js';
import { asUser, buildDataTestApp, createConnectionViaApi, introspectViaApi, type DataTestContext } from './connections-helpers.js';
import { freshSourceDatabase, SOURCE_LEGS } from './source-databases.js';

describe('periods on the venue’s calendar', () => {
  it('lists the current period and those before it, and counts how far apart two are', () => {
    const now = new Date(Date.UTC(2026, 0, 14, 12));
    expect(periodDays('month', 3, now, 'UTC')).toEqual(['2025-11-01', '2025-12-01', '2026-01-01']);
    // 14 January 2026 is a Wednesday: its week began on Monday the 12th.
    expect(periodDays('week', 2, now, 'UTC')).toEqual(['2026-01-05', '2026-01-12']);
    // 23:00 UTC on 31 January is already noon on 1 February in Auckland.
    expect(periodDays('month', 1, new Date(Date.UTC(2026, 0, 31, 23)), 'Pacific/Auckland')).toEqual(['2026-02-01']);
    expect(periodsBetween('month', '2025-11-01', '2026-01-01')).toBe(2);
    expect(periodsBetween('month', '2026-01-01', '2025-12-01')).toBe(-1);
    expect(periodsBetween('week', '2025-12-29', '2026-01-12')).toBe(2);
  });

  it('is never compiled into a plain query', () => {
    const descriptor = (extra: Record<string, unknown>) => queryDescriptorSchema.parse({ v: 2, connectionId: 'c', source: { name: 't' }, shape: 'matrix', ...extra });
    const compile = (extra: Record<string, unknown>) => () => compileWidgetQuery({ db: {} as never, view: {} as never, descriptor: descriptor(extra), canReadPii: true, dialect: 'sqlite' });
    expect(compile({ kind: 'cohort', cohort: { first: 'a' } })).toThrow('read by its own two statements');
    expect(compile({ cohort: { first: 'a' } })).toThrow('read by its own two statements');
  });

  it('refuses a heavy figure on SQLite above its rows, and counts no further than it needs', async () => {
    const db = new Kysely<Record<string, never>>({ dialect: new SqliteDialect({ database: new BetterSqlite3(':memory:') }) });
    await sql`create table a (id integer primary key)`.execute(db);
    await sql`create table b (id integer primary key)`.execute(db);
    await sql`insert into a (id) values (1), (2), (3)`.execute(db);
    await sql`insert into b (id) values (1), (2)`.execute(db);
    await expect(capSqliteFigure(db, ['a', 'b'], 5)).resolves.toBeUndefined();
    await expect(capSqliteFigure(db, ['a', 'b'], 4)).rejects.toMatchObject({ statusCode: 422, code: 'FIGURE_NEEDS_BIGGER_DATABASE', message: 'This figure needs a bigger database.' });
    await expect(capSqliteFigure(db, ['a', 'a', 'a'], 3)).resolves.toBeUndefined();
    await db.destroy();
  });
});

/** The first day of the UTC month `back` months before this one, at `hour`, as a wall clock. */
function monthDay(back: number, day: number, hour = 12): string {
  const now = new Date();
  const at = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, day, hour));
  return at.toISOString().slice(0, 19).replace('T', ' ');
}

for (const [dialect, available] of SOURCE_LEGS) {
  describe.skipIf(!available)(`cohorts on ${dialect}`, () => {
    let t: DataTestContext;
    let dir: string;
    let drop: () => Promise<void> = async () => undefined;
    let connectionId: string;

    beforeAll(async () => {
      dir = await mkdtemp(join(tmpdir(), 'cohorts-'));
      const fresh = await freshSourceDatabase(dialect, dir, 'adminium_cohorts');
      drop = fresh.drop;
      t = await buildDataTestApp();
      connectionId = await createConnectionViaApi(t, fresh.dsn, 'shop', dialect);
      const { db } = await t.manager.data(connectionId);
      const stamp = dialect === 'mysql' ? 'datetime' : 'timestamp';
      await sql.raw(`create table customers (id integer primary key, name varchar(40) not null, joined_at ${stamp} null)`).execute(db);
      await sql.raw('create table orders (id integer primary key, customer_id integer null, placed_on date not null, foreign key (customer_id) references customers (id))').execute(db);
      await sql.raw('create table secret_orders (id integer primary key, customer_id integer null, placed_on date not null, foreign key (customer_id) references customers (id))').execute(db);
      await sql.raw('create table notes (id integer primary key, mood integer null, written_on date not null)').execute(db);
      // Two joined two months ago, one last month, one this month (on the 1st), one long before the window, one never.
      const customers: [number, string | null][] = [
        [1, monthDay(2, 3)],
        [2, monthDay(2, 20)],
        [3, monthDay(1, 9)],
        [4, monthDay(0, 1)],
        [5, monthDay(7, 5)],
        [6, null],
      ];
      for (const [id, joined] of customers) await sql`insert into customers (id, name, joined_at) values (${id}, ${`c${String(id)}`}, ${joined})`.execute(db);
      const orders: [number, number | null, string][] = [
        [1, 1, monthDay(2, 4)], // c1, its own month: M0
        [2, 1, monthDay(1, 2)], // c1, M1
        [3, 1, monthDay(0, 1)], // c1, M2
        [4, 1, monthDay(0, 1)], // c1 again in M2: one customer, counted once
        [5, 2, monthDay(0, 1)], // c2, M2
        [6, 3, monthDay(1, 28)], // c3, its own month: M0
        [7, 3, monthDay(2, 5)], // c3 before it joined: not a return
        [8, 5, monthDay(0, 1)], // c5 joined before the window: not in any cohort
        [9, null, monthDay(0, 1)], // nobody's
      ];
      for (const [id, customer, placed] of orders) await sql`insert into orders (id, customer_id, placed_on) values (${id}, ${customer}, ${placed.slice(0, 10)})`.execute(db);
      await introspectViaApi(t, connectionId);
      const snapshot = (await snapshotsRepo(t.meta).latest(connectionId))!;
      for (const table of parseDatabaseModel(snapshot.schema).tables) {
        if (!table.id.endsWith('secret_orders')) await t.grantTable(t.roles.viewer, connectionId, table.id, { read: true });
      }
    }, 120_000);

    afterAll(async () => {
      await t?.app.close();
      await drop();
      await rm(dir, { recursive: true, force: true });
    });

    const ask = async (cohort: Record<string, unknown>, extra: Record<string, unknown> = {}) => {
      const reply = await t.app.inject({
        method: 'POST',
        url: '/api/v1/widget-data/batch',
        headers: asUser(t.users.viewer),
        payload: { requests: [{ instanceId: 'card', descriptor: { v: 2, kind: 'cohort', connectionId, source: { name: 'customers' }, shape: 'matrix', cohort, ...extra } }] },
      });
      expect(reply.statusCode).toBe(200);
      return (reply.json() as { results: Record<string, { ok: boolean; result?: Record<string, unknown>; error?: { code: string; message: string; statusCode: number } }> }).results['card']!;
    };
    const months = (back: number) => monthDay(back, 1).slice(0, 10);
    const orders = { table: 'orders', link: 'customer_id', date: 'placed_on' };

    it('reads who came back, month by month, the same on every engine', async () => {
      const answer = await ask({ first: 'joined_at', returns: orders, periods: 3 });
      expect(answer, JSON.stringify(answer)).toMatchObject({ ok: true });
      expect(answer.result).toEqual({
        shape: 'matrix',
        rowKeys: [months(2), months(1), months(0)],
        colKeys: ['M0', 'M1', 'M2'],
        cells: [
          [50, 50, 100],
          [100, 0, null],
          [0, null, null],
        ],
        rowSizes: [2, 1, 1],
      });
    });

    it('counts instead of sharing, and reads weeks', async () => {
      const counted = await ask({ first: 'joined_at', returns: orders, periods: 3, value: 'count' });
      expect((counted.result as { cells: unknown }).cells).toEqual([
        [1, 1, 2],
        [1, 0, null],
        [0, null, null],
      ]);
      const weeks = await ask({ first: 'joined_at', returns: orders, unit: 'week', periods: 12 });
      expect(weeks, JSON.stringify(weeks)).toMatchObject({ ok: true });
      const result = weeks.result as { rowKeys: string[]; colKeys: string[]; cells: (number | null)[][]; rowSizes: number[] };
      expect(result.colKeys[11]).toBe('W11');
      expect(result.rowKeys.every((day) => new Date(`${day}T00:00:00Z`).getUTCDay() === 1)).toBe(true);
      expect(result.cells[11]!.slice(1).every((cell) => cell === null)).toBe(true);
      // c4 joined on this month's 1st: in a week of the window (unless that was over 12 weeks ago, never).
      expect(result.rowSizes.reduce((sum, size) => sum + size, 0)).toBeGreaterThanOrEqual(1);
    });

    it('refuses a link that is no link, a return table not the reader’s, and an older binding', async () => {
      const unlinked = await ask({ first: 'joined_at', returns: { table: 'notes', link: 'mood', date: 'written_on' } });
      expect(unlinked).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(unlinked.error?.message).toContain('does not link to');
      const secret = await ask({ first: 'joined_at', returns: { table: 'secret_orders', link: 'customer_id', date: 'placed_on' } });
      expect(secret).toMatchObject({ ok: false, error: { code: 'TABLE_FORBIDDEN', statusCode: 403 } });
      const notADate = await ask({ first: 'name', returns: orders });
      expect(notADate).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask({ first: 'joined_at', returns: orders, periods: 13 })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask({ first: 'joined_at', returns: orders }, { v: 1 })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask({ first: 'joined_at', returns: orders }, { shape: 'categorical' })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
    });

    it.runIf(dialect === 'sqlite')('refuses the figure on SQLite above 200,000 rows', async () => {
      const { db } = await t.manager.data(connectionId);
      await sql.raw('create table big_orders (id integer primary key, customer_id integer null, placed_on date not null, foreign key (customer_id) references customers (id))').execute(db);
      await sql.raw(`with recursive n(i) as (select 1 union all select i + 1 from n where i < 200000) insert into big_orders (id, customer_id, placed_on) select i, 1, '2001-01-01' from n`).execute(db);
      await introspectViaApi(t, connectionId);
      const snapshot = (await snapshotsRepo(t.meta).latest(connectionId))!;
      const big = parseDatabaseModel(snapshot.schema).tables.find((table) => table.id.endsWith('big_orders'))!;
      await t.grantTable(t.roles.viewer, connectionId, big.id, { read: true });
      const answer = await ask({ first: 'joined_at', returns: { table: 'big_orders', link: 'customer_id', date: 'placed_on' } });
      expect(answer).toMatchObject({ ok: false, error: { code: 'FIGURE_NEEDS_BIGGER_DATABASE', message: 'This figure needs a bigger database.', statusCode: 422 } });
    }, 60_000);
  });
}
