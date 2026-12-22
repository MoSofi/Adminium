// SPDX-License-Identifier: MIT
/**
 * A time limit per figure: a statement past `analytics.queryMs`
 * is stopped on PostgreSQL (`SET LOCAL statement_timeout` in a read-only
 * transaction) and on MySQL (a held connection's session limit, put back
 * before it returns to the pool), and the card reads "This figure took too
 * long". The point that matters most: no limit is left on a pooled
 * connection for the next reader, after a stop, after an ordinary failure,
 * and after a figure that ran in time. SQLite has no limit and runs as before.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Kysely, sql, type Dialect as KyselyDialect } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseDatabaseModel } from '@adminium/engine';
import { settingsRepo, snapshotsRepo } from '@adminium/meta';

import { FigureTooSlowError, isStatementTimeout, withFigureLimit } from '../src/widget-data/time-limit.js';
import { asUser, buildDataTestApp, createConnectionViaApi, introspectViaApi, type DataTestContext } from './connections-helpers.js';
import { freshSourceDatabase, SOURCE_LEGS, type SourceDialect } from './source-databases.js';

describe('what counts as a figure stopped by its limit', () => {
  it('knows each engine’s word for it, through a wrapped cause', () => {
    expect(isStatementTimeout({ code: '57014' })).toBe(true);
    expect(isStatementTimeout({ errno: 3024 })).toBe(true);
    expect(isStatementTimeout({ errno: 1317 })).toBe(true);
    expect(isStatementTimeout({ errno: 1969 })).toBe(true);
    expect(isStatementTimeout(new Error('outer', { cause: { code: 'ER_QUERY_TIMEOUT' } }))).toBe(true);
    expect(isStatementTimeout({ code: '42P01' })).toBe(false);
    expect(isStatementTimeout(new Error('boom'))).toBe(false);
    expect(isStatementTimeout(null)).toBe(false);
  });
});

/** The statement limit a connection carries now, as the engine names it. */
async function limitOn(db: Kysely<Record<string, never>>, dialect: SourceDialect): Promise<string> {
  if (dialect === 'postgres') return String((await sql<{ v: string }>`select current_setting('statement_timeout') as v`.execute(db)).rows[0]?.v);
  try {
    return String((await sql<{ v: unknown }>`select @@session.max_execution_time as v`.execute(db)).rows[0]?.v);
  } catch {
    return String((await sql<{ v: unknown }>`select @@session.max_statement_time as v`.execute(db)).rows[0]?.v);
  }
}

for (const [dialect, available] of SOURCE_LEGS.filter(([name]) => name !== 'sqlite')) {
  describe.skipIf(!available)(`the time limit on ${dialect}, one pooled connection`, () => {
    let dir: string;
    let drop: () => Promise<void> = async () => undefined;
    let db: Kysely<Record<string, never>>;
    let t: DataTestContext;
    let before: string;
    let dsn = '';

    beforeAll(async () => {
      dir = await mkdtemp(join(tmpdir(), 'time-limit-'));
      const fresh = await freshSourceDatabase(dialect, dir, 'adminium_limit');
      ({ drop, dsn } = fresh);
      t = await buildDataTestApp();
      // A pool of ONE connection: whatever a figure leaves on it, the next statement sees.
      const engine = await t.manager.provider(dialect).createQueryEngine({ role: 'data', dsn, poolMax: 1 });
      db = new Kysely<Record<string, never>>({ dialect: engine.dialect as KyselyDialect });
      await sql`create table t (x integer not null)`.execute(db);
      await sql`insert into t (x) values (1)`.execute(db);
      before = await limitOn(db, dialect);
    }, 120_000);

    afterAll(async () => {
      await db?.destroy();
      await t?.app.close();
      await drop();
      await rm(dir, { recursive: true, force: true });
    });

    /** Two seconds of work, as each engine sleeps inside a query (a bare `SELECT SLEEP()` is not stopped with an error on MySQL). */
    const slow = () =>
      dialect === 'postgres'
        ? db.selectFrom('t' as never).select(sql<number>`x`.as('x')).where(sql<number>`(select 1 from pg_sleep(2))`, '=', 1)
        : db.selectFrom('t' as never).select(sql<number>`x`.as('x')).where(sql<number>`sleep(2)`, '=', 0);

    it('stops a figure past its limit, says so, and leaves no limit behind', async () => {
      const started = Date.now();
      const error = await withFigureLimit(db, 500, (run) => run(slow())).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(FigureTooSlowError);
      expect((error as FigureTooSlowError).code).toBe('FIGURE_TOO_SLOW');
      expect((error as FigureTooSlowError).message).toBe('This figure took too long.');
      expect(Date.now() - started).toBeLessThan(1_800);
      expect(await limitOn(db, dialect)).toBe(before);
    }, 30_000);

    it('answers a figure in time, its statements under the limit, and leaves none behind', async () => {
      const { inside, read } = await withFigureLimit(db, 5_000, async (run) => {
        const setting = async (): Promise<string> => {
          if (dialect === 'postgres') return String((await run(db.selectNoFrom(sql<string>`current_setting('statement_timeout')`.as('v'))))[0]?.v);
          try {
            return String((await run(db.selectNoFrom(sql<number>`@@session.max_execution_time`.as('v'))))[0]?.v);
          } catch {
            // MariaDB's own name, in seconds.
            return String(Number((await run(db.selectNoFrom(sql<number>`@@session.max_statement_time`.as('v'))))[0]?.v) * 1000);
          }
        };
        return { inside: await setting(), read: await run(db.selectFrom('t' as never).select(sql<number>`x`.as('x'))) };
      });
      expect(read.map((row) => Number(row.x))).toEqual([1]);
      expect(inside).toBe(dialect === 'postgres' ? '5s' : '5000');
      expect(inside).not.toBe(before);
      expect(await limitOn(db, dialect)).toBe(before);
    }, 30_000);

    it('puts the limit back after an ordinary failure too', async () => {
      const error = await withFigureLimit(db, 5_000, (run) => run(db.selectFrom('no_such_table' as never).select(sql<number>`1`.as('x')))).catch((caught: unknown) => caught);
      expect(error).not.toBeInstanceOf(FigureTooSlowError);
      expect(error).toBeInstanceOf(Error);
      expect(await limitOn(db, dialect)).toBe(before);
    }, 30_000);

    if (dialect === 'postgres') {
      it("takes too long when it waits for a table being changed, in the session's own wait for a lock", async () => {
        const other = await t.manager.provider(dialect).createQueryEngine({ role: 'data', dsn, poolMax: 1 });
        const owner = new Kysely<Record<string, never>>({ dialect: other.dialect as KyselyDialect });
        try {
          await sql`set lock_timeout = '300ms'`.execute(db);
          await owner.transaction().execute(async (trx) => {
            await sql`lock table t in access exclusive mode`.execute(trx);
            const started = Date.now();
            const error = await withFigureLimit(db, 10_000, (run) => run(db.selectFrom('t' as never).select(sql<number>`x`.as('x')))).catch((caught: unknown) => caught);
            expect(error).toBeInstanceOf(FigureTooSlowError);
            // The wait somebody set is the one that counts, not the figure's limit.
            expect(Date.now() - started).toBeLessThan(5_000);
          });
          expect(String((await sql<{ v: string }>`select current_setting('lock_timeout') as v`.execute(db)).rows[0]?.v)).toBe('300ms');
        } finally {
          await sql`reset lock_timeout`.execute(db);
          await owner.destroy();
        }
      }, 30_000);

      it('reads in a transaction that writes nothing', async () => {
        const refused = await withFigureLimit(db, 5_000, (run) => run(db.insertInto('t' as never).values({ x: 2 } as never))).catch((caught: unknown) => caught);
        expect(isStatementTimeout(refused)).toBe(false);
        expect((refused as { code?: string }).code).toBe('25006');
        expect(await limitOn(db, dialect)).toBe(before);
      }, 30_000);
    }
  });
}

for (const [dialect, available] of SOURCE_LEGS) {
  describe.skipIf(!available)(`a card past its limit on ${dialect}`, () => {
    let t: DataTestContext;
    let dir: string;
    let drop: () => Promise<void> = async () => undefined;
    let connectionId: string;

    beforeAll(async () => {
      dir = await mkdtemp(join(tmpdir(), 'time-limit-route-'));
      const fresh = await freshSourceDatabase(dialect, dir, 'adminium_limit_route');
      drop = fresh.drop;
      t = await buildDataTestApp();
      connectionId = await createConnectionViaApi(t, fresh.dsn, 'cafe', dialect);
      const { db } = await t.manager.data(connectionId);
      await sql`create table sales (id integer primary key, amount integer not null)`.execute(db);
      await sql`insert into sales (id, amount) values (1, 5)`.execute(db);
      // A view that takes five seconds to read, past the shortest limit there is (2 s).
      if (dialect === 'postgres') await sql`create view slow_sales as select id, amount from sales where (select 1 from pg_sleep(5)) = 1`.execute(db);
      if (dialect === 'mysql') await sql`create view slow_sales as select id, amount from sales where sleep(5) = 0`.execute(db);
      await introspectViaApi(t, connectionId);
      const snapshot = (await snapshotsRepo(t.meta).latest(connectionId))!;
      for (const table of parseDatabaseModel(snapshot.schema).tables) await t.grantTable(t.roles.viewer, connectionId, table.id, { read: true });
      await settingsRepo(t.meta).set('analytics.queryMs', 2_000);
    }, 120_000);

    afterAll(async () => {
      await t?.app.close();
      await drop();
      await rm(dir, { recursive: true, force: true });
    });

    const count = (name: string) => ({ connectionId, source: { name }, shape: 'single-metric', aggregations: [{ fn: 'count', alias: 'n' }] });

    it('answers the quick card and says the slow one took too long', async () => {
      const started = Date.now();
      const reply = await t.app.inject({
        method: 'POST',
        url: '/api/v1/widget-data/batch',
        headers: asUser(t.users.viewer),
        payload: { requests: [{ instanceId: 'quick', descriptor: count('sales') }, ...(dialect === 'sqlite' ? [] : [{ instanceId: 'slow', descriptor: count('slow_sales') }])] },
      });
      expect(reply.statusCode).toBe(200);
      const { results } = reply.json() as { results: Record<string, { ok: boolean; result?: { value?: unknown }; error?: { code: string; message: string; statusCode: number } }> };
      expect(results['quick'], JSON.stringify(results)).toMatchObject({ ok: true });
      expect(Number(results['quick']?.result?.value)).toBe(1);
      if (dialect !== 'sqlite') {
        expect(results['slow']).toMatchObject({ ok: false, error: { code: 'FIGURE_TOO_SLOW', message: 'This figure took too long.', statusCode: 503 } });
        expect(Date.now() - started).toBeLessThan(4_500);
        // Nothing was kept for it: asked again, it is stopped again rather than answered from the cache.
        const again = await t.app.inject({ method: 'POST', url: '/api/v1/widget-data/query', headers: asUser(t.users.viewer), payload: { descriptor: count('slow_sales') } });
        expect(again.statusCode).toBe(503);
        expect((again.json() as { error: { code: string } }).error.code).toBe('FIGURE_TOO_SLOW');
      }
    }, 60_000);
  });
}
