// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN UPDATE'S DERIVED-COLUMNS FILL THAT LOSES A LOCK RACE IS RUN AGAIN.
 *
 * An update beside a live app fills the columns it adds that Adminium works
 * out in one transaction of the source database, while the app's own writes
 * go on. Postgres gave that transaction up once ("deadlock detected"), and
 * the update stopped at its derived-columns stage: safe, but the person had
 * to press Update again. The fill is rolled back whole and lands the same
 * result however often it runs, so a lost race now runs it again.
 *
 *  1. Through the real installer, on each engine: the fill's first write to
 *     the lines is given up as that engine gives one up, and the update still
 *     answers 200 with every line filled.
 *  2. On Postgres, a real deadlock: a live writer holds row 2 and reaches for
 *     row 1 while the fill holds row 1 and waits on row 2. Postgres gives the
 *     fill up (40P01); the retry waits for the writer and finishes.
 */
import { randomBytes } from 'node:crypto';

import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { isWriteConflict, retryLockRace } from '../src/crud/db-errors.js';
import { packageTarball } from './app-bundle-helpers.js';
import { loseRaceAt } from './lose-race.helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.28' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string, rules?: Record<string, unknown>) => ({ ref, type: 'money', nullable: true, ...(rules === undefined ? {} : { rules }) });

function shop(version: '0.1.0' | '0.1.1'): Record<string, unknown> {
  const next = version === '0.1.1';
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.shop.desc', fallback: 'A shop.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.28', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'sales', label: { 'en-US': 'Sales' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'deals',
          columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, ...(next ? [money('lines_total', { rollup: { from: 'lines', via: 'deal_id', sum: 'amount' } })] : [])],
        },
        {
          ref: 'lines',
          columns: [id, { ref: 'deal_id', type: 'fk', references: 'deals' }, { ref: 'qty', type: 'int', default: 1 }, money('price'), ...(next ? [money('amount', { formula: { mul: ['qty', 'price'] } })] : [])],
        },
      ],
    },
    pages: [{ ref: 'shop-deals', template: 'page-crud', title: { key: 't.deals', fallback: 'Deals' }, nav: { group: 'sales', icon: 'list', order: 1 }, bindings: { rows: 'deals' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const n = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`an update's derived-columns fill that loses a lock race is run again, on ${dialect}`, () => {
    let s: WholeServer;
    let updated: { statusCode: number; body: string };

    beforeAll(async () => {
      s = await wholeServer(dialect, shop('0.1.0'), { people: {} });
      await s.rows(`INSERT INTO shop_deals (id, name) VALUES (1, 'Atrium'), (2, 'Belvedere')`);
      await s.rows(`INSERT INTO shop_lines (id, deal_id, qty, price) VALUES (1, 1, 2, 10), (2, 1, 1, 5.5), (3, 2, 3, 4)`);
      const tarball = packageTarball({ 'manifest.json': JSON.stringify(shop('0.1.1')), 'staff/index.html': '<!doctype html><html><body></body></html>' });
      const staged = await s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
      expect(staged.statusCode, staged.body).toBe(200);
      // The fill's first write of a line is given up, once, as this engine gives one up.
      const restore = loseRaceAt(dialect, /^\s*update\s+\S*shop_lines\b/i);
      try {
        updated = await s.send('owner', 'POST', '/api/v1/apps/shop/update', {});
      } finally {
        restore();
      }
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('finishes the update instead of stopping at the derived columns', () => {
      expect(updated.statusCode, updated.body).toBe(200);
    });

    it('fills every row as one run would: the line amounts and the deal totals over them', async () => {
      const lines = await s.rows('SELECT id, amount FROM shop_lines ORDER BY id');
      expect(lines.map((row) => [Number(row['id']), n(row['amount'])])).toEqual([
        [1, 20],
        [2, 5.5],
        [3, 12],
      ]);
      const deals = await s.rows('SELECT id, lines_total FROM shop_deals ORDER BY id');
      expect(deals.map((row) => [Number(row['id']), n(row['lines_total'])])).toEqual([
        [1, 25.5],
        [2, 12],
      ]);
    });
  });
}

const POSTGRES_URL = process.env.TEST_POSTGRES_URL || undefined;

describe.skipIf(POSTGRES_URL === undefined)('a real Postgres deadlock between the fill and a live write', () => {
  const table = `ev17_${randomBytes(4).toString('hex')}`;
  let pool: pg.Pool;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: POSTGRES_URL, max: 4 });
    await pool.query(`CREATE TABLE ${table} (id int PRIMARY KEY, filled int, live int)`);
    await pool.query(`INSERT INTO ${table} (id) VALUES (1), (2)`);
  });
  afterAll(async () => {
    await pool?.query(`DROP TABLE IF EXISTS ${table}`).catch(() => undefined);
    await pool?.end();
  });

  /** Until a backend other than these waits on a lock: the fill is parked on row 2. */
  async function waitingOnLock(pids: readonly number[]): Promise<void> {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const { rows } = await pool.query<{ pid: number }>(`SELECT pid FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query ILIKE $1`, [`%${table}%`]);
      if (rows.some((row) => !pids.includes(row.pid))) return;
      if (Date.now() > deadline) throw new Error('the fill never waited on the live write');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  it('is given up by Postgres (40P01), run again, and finishes after the live write', async () => {
    const live = await pool.connect();
    const errors: unknown[] = [];
    let runs = 0;
    try {
      const livePid = (await live.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;
      // The live write: holds row 2 first. Its own deadlock check waits longer, so Postgres gives the fill up, not it.
      await live.query('BEGIN');
      await live.query(`SET LOCAL deadlock_timeout = '10s'`);
      await live.query(`UPDATE ${table} SET live = 1 WHERE id = 2`);

      const filled = retryLockRace(
        async () => {
          runs += 1;
          const fill = await pool.connect();
          try {
            await fill.query('BEGIN');
            await fill.query(`UPDATE ${table} SET filled = ${String(runs)} WHERE id = 1`);
            await fill.query(`UPDATE ${table} SET filled = ${String(runs)} WHERE id = 2`);
            await fill.query('COMMIT');
          } catch (error) {
            await fill.query('ROLLBACK').catch(() => undefined);
            throw error;
          } finally {
            fill.release();
          }
          return runs;
        },
        { pauseMs: 50, onRetry: (_attempt, error) => errors.push(error) },
      );

      // The fill holds row 1 and waits on row 2; the live write now reaches for row 1: a cycle.
      await waitingOnLock([livePid]);
      const reached = live.query(`UPDATE ${table} SET live = 1 WHERE id = 1`);
      // Postgres gives the fill up; the live write gets row 1 and commits; the fill's second run waits for it, then goes.
      await reached;
      await live.query('COMMIT');

      expect(await filled).toBe(2);
    } finally {
      await live.query('ROLLBACK').catch(() => undefined);
      live.release();
    }
    expect(errors).toHaveLength(1);
    expect((errors[0] as { code?: string }).code).toBe('40P01');
    expect(isWriteConflict(errors[0])).toBe(true);
    const { rows } = await pool.query<{ id: number; filled: number; live: number }>(`SELECT id, filled, live FROM ${table} ORDER BY id`);
    expect(rows).toEqual([
      { id: 1, filled: 2, live: 1 },
      { id: 2, filled: 2, live: 1 },
    ]);
  }, 30_000);
});

describe('retryLockRace', () => {
  const lost = () => Object.assign(new Error('deadlock detected'), { code: '40P01' });
  const sleep = () => Promise.resolve();

  it('runs again only after a lost lock race, and stops after the last try', async () => {
    let runs = 0;
    await expect(
      retryLockRace(
        async () => {
          runs += 1;
          throw lost();
        },
        { tries: 3, sleep },
      ),
    ).rejects.toMatchObject({ code: '40P01' });
    expect(runs).toBe(3);
  });

  it('throws anything else at once', async () => {
    let runs = 0;
    await expect(
      retryLockRace(
        async () => {
          runs += 1;
          throw Object.assign(new Error('duplicate key'), { code: '23505' });
        },
        { sleep },
      ),
    ).rejects.toMatchObject({ code: '23505' });
    expect(runs).toBe(1);
  });

  it('answers what the run that went through answers', async () => {
    let runs = 0;
    const out = await retryLockRace(
      async () => {
        runs += 1;
        if (runs === 1) throw lost();
        return 'done';
      },
      { sleep },
    );
    expect(out).toBe('done');
    expect(runs).toBe(2);
  });
});
