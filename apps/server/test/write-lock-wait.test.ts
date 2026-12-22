// SPDX-License-Identifier: MIT
/**
 * A WRITE THAT WAITS FOR ANOTHER WRITER IS TOLD TO TRY AGAIN, on a real lock.
 *
 * On Postgres a statement on the source has 15 seconds, waiting included, so a
 * row held longer ended the write as a statement cut off: a 500. The wait now
 * has its own, shorter limit, and a write cut off all the same (Postgres's
 * budget, a limit an operator set on MySQL) answers as a lost race does: 409
 * `WRITE_CONFLICT`, `retry: true`, nothing written, and the same write goes
 * through once the row is free.
 *
 * A slow read is no clash and keeps its own answer. The shorter wait is the
 * data sessions' own: a table change sets its two limits for itself, and a
 * connection goes back to the pool as it came.
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { runIntrospection } from '../src/connections/introspect.js';
import { sessionRails } from '../src/schema-ddl/compile.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.28' }));

const id = { ref: 'id', type: 'int', role: 'pk' };

function till(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'till',
    name: 'Till',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Sales.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.28', engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'sales',
          columns: [
            id,
            { ref: 'title', type: 'text', maxLength: 80 },
            { ref: 'total', type: 'money', nullable: true },
            { ref: 'paid', type: 'money', nullable: true, rules: { rollup: { from: 'payments', via: 'sale_id', sum: 'amount', balance: { column: 'due', of: 'total' } } } },
            { ref: 'due', type: 'money', nullable: true },
          ],
        },
        { ref: 'payments', columns: [id, { ref: 'sale_id', type: 'fk', references: 'sales' }, { ref: 'amount', type: 'money', nullable: true }] },
      ],
    },
    pages: [{ ref: 'overview', template: 'page-dashboard', title: { key: 't', fallback: 'Overview' }, nav: { group: 'crm', icon: 'home', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const errorOf = (res: Reply): { code?: string; message?: string; details?: { retry?: boolean } } => (res.json() as { error?: Record<string, never> }).error ?? {};

/** Another writer: a connection of its own that holds the sale until it is let go. */
async function holdSale(s: WholeServer): Promise<() => Promise<void>> {
  const named = await s.rows(`select ${s.dialect === 'postgres' ? 'current_database()' : 'database()'} as name`);
  const dsn = new URL((s.dialect === 'postgres' ? process.env.TEST_POSTGRES_URL : process.env.TEST_MYSQL_URL) as string);
  dsn.pathname = `/${String(named[0]!['name'])}`;
  const statement = 'select * from till_sales where id = 1 for update';
  if (s.dialect === 'postgres') {
    const { Client } = await import('pg');
    const other = new Client({ connectionString: dsn.toString() });
    await other.connect();
    await other.query('begin');
    await other.query(statement);
    return async () => {
      await other.query('rollback');
      await other.end();
    };
  }
  const mysql = await import('mysql2/promise');
  const other = await mysql.createConnection(dsn.toString());
  await other.query('start transaction');
  await other.query(statement);
  return async () => {
    await other.query('rollback');
    await other.end();
  };
}

for (const [dialect, reachable] of LEGS.filter(([name]) => name !== 'sqlite')) {
  describe.skipIf(!reachable)(`a write that waits for another writer [${dialect}]`, () => {
    let s: WholeServer;
    const url = (ref: string): string => `/api/v1/data/${s.connectionId}/${s.t(ref)}`;
    const payments = async () => Number((await s.rows('select count(*) as n from till_payments'))[0]!['n']);
    const pay = () => s.make('owner', 'payments', { sale_id: 1, amount: '5.00' });
    const payWithTheSale = () => s.send('owner', 'PATCH', `${url('sales')}/1`, { values: { title: 'Paid' }, children: { payments: [{ values: { amount: '5.00' } }] } });

    beforeAll(async () => {
      s = await wholeServer(dialect, till());
      await s.rows(`insert into till_sales (id, title, total, paid, due) values (1, 'Lamp', 100, 0, 100)`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    const triedAgain = async (): Promise<void> => {
      // The sale first: a save of it names every payment it keeps.
      const again = [await payWithTheSale(), await pay()];
      expect(again.map(said), again.map((res) => res.body).join('\n')).toEqual(['ok', 'ok']);
      expect(await payments()).toBe(2);
      expect(Number((await s.rows('select due from till_sales where id = 1'))[0]!['due'])).toBe(90);
    };

    if (dialect === 'postgres') {
      it('ends the wait before the statement is cut off, says so, and writes nothing', async () => {
        const free = await holdSale(s);
        try {
          const started = Date.now();
          const alone = await pay();
          expect(Date.now() - started).toBeLessThan(14_500);
          expect(errorOf(alone).message).toBe('Someone else changed this at the same moment. Try again.');
          // Several at once wait in line, one wait after another: the last may be cut off for its time, and is told the same.
          for (const res of [alone, ...(await Promise.all([pay(), payWithTheSale(), s.change('owner', 'sales', 1, { title: 'Lamps' })]))]) {
            expect(said(res), res.body).toBe('409 WRITE_CONFLICT');
            expect(errorOf(res).details?.retry).toBe(true);
          }
        } finally {
          await free();
        }
        expect(await payments()).toBe(0);
        await triedAgain();
      }, 60_000);

      it('says the same of a write cut off for its time, and never of a slow read', async () => {
        const { db } = await s.manager.data(s.connectionId);
        await sql`create function till_slowly() returns trigger language plpgsql as $$ begin perform pg_sleep(20); return new; end $$`.execute(db);
        await sql`create trigger slowly before insert on till_sales for each row when (new.title = 'Slow') execute function till_slowly()`.execute(db);
        await sql`create view slow_sales as select id, title from till_sales where (select 1 from pg_sleep(20)) = 1`.execute(db);
        await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
        const [written, read] = await Promise.all([s.make('owner', 'sales', { title: 'Slow' }), s.get('owner', `/api/v1/data/${s.connectionId}/public.slow_sales`)]);
        expect(said(written), written.body).toBe('409 WRITE_CONFLICT');
        expect(errorOf(written)).toMatchObject({ message: 'The database was too busy, so nothing was saved. Try again in a moment.', details: { retry: true } });
        // As before: a read that took too long is not a clash with somebody.
        expect(read.statusCode, read.body).toBeGreaterThanOrEqual(500);
        expect(errorOf(read).code).not.toBe('WRITE_CONFLICT');
      }, 60_000);

      it('keeps the shorter wait to itself: a table change has its own limits, and the connection comes back as it was', async () => {
        const { db } = await s.manager.data(s.connectionId);
        const limits = async (on: typeof db) => (await sql<{ wait: string; budget: string }>`select current_setting('lock_timeout') as wait, current_setting('statement_timeout') as budget`.execute(on)).rows[0];
        const session = { wait: '10s', budget: '15s' };
        await db.connection().execute(async (one) => {
          expect(await limits(one)).toEqual(session);
          await one.transaction().execute(async (trx) => {
            for (const query of sessionRails('postgres', trx as never)) await trx.executeQuery(query);
            expect(await limits(trx)).toEqual({ wait: '5s', budget: '5min' });
          });
          expect(await limits(one)).toEqual(session);
        });
        // Every connection the writes above went over.
        const held = await Promise.all(Array.from({ length: 5 }, () => db.connection().execute(async (one) => {
          await sql`select pg_sleep(0.2)`.execute(one);
          return limits(one);
        })));
        expect(held).toEqual(Array.from({ length: 5 }, () => session));
      }, 60_000);
    } else {
      it('says so when the server cuts the wait off, and writes nothing', async () => {
        const { db } = await s.manager.data(s.connectionId);
        /** The limit an operator may set on the server, on every connection of the pool. */
        const limit = async (ms: number): Promise<void> => {
          await Promise.all(Array.from({ length: 10 }, () => db.connection().execute(async (one) => {
            await sql.raw(`set session max_execution_time = ${String(ms)}`).execute(one);
            await sql`do sleep(0.3)`.execute(one);
          })));
        };
        await limit(1_500);
        const free = await holdSale(s);
        const late = setTimeout(() => void free(), 6_000);
        try {
          // MySQL limits reads alone: here the read that takes the sale's row before its balance moves.
          const res = await pay();
          expect(said(res), res.body).toBe('409 WRITE_CONFLICT');
          expect(errorOf(res).details?.retry).toBe(true);
        } finally {
          clearTimeout(late);
          await free().catch(() => undefined);
          await limit(0);
        }
        expect(await payments()).toBe(0);
        await triedAgain();
      }, 60_000);
    }
  });
}
