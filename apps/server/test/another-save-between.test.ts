// SPDX-License-Identifier: MIT
/**
 * A write of several statements reads its rows, works out what they come to,
 * and writes them a moment later. Another save of the same row in between
 * must not leave an amount worked out from what the row held before: a
 * ticket at 10 is changed to 4 places while its show's price goes to 30, and
 * it owes 120, never 40.
 *
 * The other save is put exactly in between, so nothing here is left to
 * chance. Twice over: made and finished between the read and the write's
 * transaction (SQLite, Postgres and MySQL); and begun before, and finished
 * only once the write is seen waiting for the row (Postgres and MySQL, which
 * let two writers run at once).
 */
import { parseDatabaseModel } from '@adminium/engine';
import { settingsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { gigs } from './gigs.helpers.js';
import { LEGS, said, wholeServer, type Dialect, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

/** What happens once, just before the next write of several rows begins its transaction: its rows are read by then. */
const between = vi.hoisted(() => ({ run: null as (() => Promise<unknown>) | null }));
vi.mock('../src/crud/write-service.js', async (original) => {
  const real = await original<typeof import('../src/crud/write-service.js')>();
  return {
    ...real,
    createWriteService: (...args: Parameters<typeof real.createWriteService>) => {
      const service = real.createWriteService(...args);
      const inBatch = service.inBatch.bind(service);
      service.inBatch = async (target, batch) => {
        const run = between.run;
        between.run = null;
        await run?.();
        return inBatch(target, batch);
      };
      return service;
    },
  };
});

type Row = Record<string, unknown>;
const ORIGIN = 'https://shop.example.com';

/** A connection of its own to the server's database, with a transaction open on it. */
async function otherWriter(s: WholeServer): Promise<{ run: (statement: string) => Promise<void>; waited: () => Promise<void>; commit: () => Promise<void>; close: () => Promise<void> }> {
  const dataDsn = (await s.manager.connections.getDsns(s.connectionId))!.dataDsn!;
  /** Until somebody waits for a row this one holds. */
  const until = async (waiting: () => Promise<number>): Promise<void> => {
    for (let tries = 0; tries < 400; tries += 1) {
      if ((await waiting()) > 0) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('nobody came to wait for the row');
  };
  if (s.dialect === 'postgres') {
    const { Client } = await import('pg');
    const client = new Client({ connectionString: dataDsn });
    await client.connect();
    const { pid } = (await client.query('SELECT pg_backend_pid() AS pid')).rows[0] as { pid: number };
    await client.query('BEGIN');
    return {
      run: async (statement) => void (await client.query(statement)),
      waited: () => until(async () => (await s.rows(`SELECT pid FROM pg_stat_activity WHERE ${String(pid)} = ANY(pg_blocking_pids(pid))`)).length),
      commit: async () => void (await client.query('COMMIT')),
      close: () => client.end(),
    };
  }
  const mysql = await import('mysql2/promise');
  const client = await mysql.createConnection(dataDsn);
  await client.query('START TRANSACTION');
  return {
    run: async (statement) => void (await client.query(statement)),
    waited: () => until(async () => (await s.rows(`SELECT w.REQUESTING_ENGINE_TRANSACTION_ID AS id FROM performance_schema.data_lock_waits w JOIN performance_schema.threads t ON t.THREAD_ID = w.BLOCKING_THREAD_ID WHERE t.PROCESSLIST_ID = ${String(client.threadId)}`)).length),
    commit: async () => void (await client.query('COMMIT')),
    close: () => client.end(),
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`another save of a row between its read and its write, on ${dialect as Dialect}`, () => {
    let s: WholeServer;
    let token = '';
    let relation = '';
    const show = async (): Promise<unknown[]> => (await s.rows('SELECT price, owed FROM gig_shows WHERE id = 1')).flatMap((row) => [Number(row['price']), Number(row['owed'])]);
    const ticket = async (id = 12): Promise<unknown[]> => (await s.rows(`SELECT places, price, due FROM gig_tickets WHERE id = ${String(id)}`)).flatMap((row) => ['places', 'price', 'due'].map((column) => Number(row[column])));
    const bulk = (body: Row) => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('tickets')}/bulk`, body);
    const dearer = async (): Promise<void> => {
      expect(said(await s.change('owner', 'shows', 1, { price: 30 }))).toBe('ok');
    };
    const batch = (rows: Row[]): Promise<Reply> =>
      s.app.inject({ method: 'POST', url: '/api/v1/public/records/basket/batch', headers: { authorization: `Bearer ${token}`, origin: ORIGIN }, payload: { rows } });
    const broughtIn = async (csv: string): Promise<Row> => {
      const uploaded = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=lines.csv', headers: { cookie: s.cookie['owner']!, 'content-type': 'text/csv' }, payload: csv });
      const columns = csv.split('\n')[0]!.split(',').map((name) => ({ from: name, to: name }));
      const made = await s.send('owner', 'POST', '/api/v1/imports', { fileId: (uploaded.json() as { data: { fileId: string } }).data.fileId, connectionId: s.connectionId, table: s.t('tickets'), mapping: { columns }, options: { skipInvalid: true, mode: 'upsert', matchColumn: 'id' } });
      const { id } = (made.json() as { data: { import: { id: string } } }).data.import;
      expect((await s.send('owner', 'POST', `/api/v1/imports/${id}/run`, {})).statusCode).toBe(202);
      await s.jobs();
      return ((await s.get('owner', `/api/v1/imports/${id}`)).json() as { data: { stats: Row } }).data.stats;
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, gigs(), { env: { ADMINIUM_PUBLIC_API_ORIGINS: ORIGIN } });
      await settingsRepo(s.meta).set('publicApi.enabled', true, { updatedBy: null });
      const definition = {
        path: '/basket',
        source: s.t('tickets'),
        methods: ['GET', 'POST', 'PATCH', 'BATCH'],
        select: ['id', 'show_id', 'places', 'due'],
        pagination: { default_limit: 20, max_limit: 200, order: 'id.desc' },
        auth: { role: 'anon' },
        rate_limit: { requests: 10000, window: '1m' },
        response: { shape: 'object', envelope: 'data' },
        writable: ['show_id', 'places'],
      };
      expect(said(await s.send('owner', 'PUT', `/api/v1/public-endpoints/${s.connectionId}/basket`, { definition: JSON.stringify(definition) }))).toBe('ok');
      const key = await s.send('owner', 'POST', '/api/v1/public-keys', { name: 'Site', connectionId: s.connectionId, access: [{ ref: 'basket', methods: ['GET', 'POST', 'PATCH', 'BATCH'] }] });
      token = (key.json() as { token: string }).token;
      const model = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema);
      relation = model.relations.find((one) => one.from.tableId === s.t('tickets') && one.to.tableId === s.t('shows'))!.id;
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(async () => {
      between.run = null;
      await s.rows('DELETE FROM gig_tickets');
      await s.rows('DELETE FROM gig_shows');
      await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (1, 'Early', 10, 30), (2, 'Late', 10, 0)`);
      await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (11, 1, 1, 10, 10), (12, 1, 2, 10, 20)');
    });

    it('a bulk edit works the amount out from the row as it is by then', async () => {
      between.run = dearer;
      const res = await bulk({ action: 'update', ids: [12], values: { places: 4 } });
      expect(res.statusCode, res.body).toBe(200);
      expect(await ticket()).toEqual([4, 30, 120]);
      expect(await show()).toEqual([30, 150]);
    });

    it('a bulk move to another show leaves the show the row stood in by then', async () => {
      await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (3, 'Matinee', 50, 0)`);
      between.run = async () => expect(said(await s.change('owner', 'tickets', 12, { show_id: 3, places: 3 }))).toBe('ok');
      const res = await bulk({ action: 'update', ids: [12], values: { show_id: 2 } });
      expect(res.statusCode, res.body).toBe(200);
      expect(await ticket()).toEqual([3, 10, 30]);
      expect((await s.rows('SELECT owed FROM gig_shows ORDER BY id')).map((row) => Number(row['owed'] ?? 0))).toEqual([10, 30, 0]);
    });

    it('a line of a file works the amount out from the row as it is by then', async () => {
      between.run = dearer;
      expect(await broughtIn('id,places\n12,4\n')).toMatchObject({ updated: 1, skipped: 0 });
      expect(await ticket()).toEqual([4, 30, 120]);
      expect(await show()).toEqual([30, 150]);
    });

    it('a site’s batch works the amount out from the row as it is by then', async () => {
      between.run = dearer;
      const res = await batch([{ id: 12, places: 4 }]);
      expect(res.statusCode, res.body).toBe(200);
      expect(await ticket()).toEqual([4, 30, 120]);
      expect(await show()).toEqual([30, 150]);
    });

    describe.skipIf(dialect === 'sqlite')('while the other save is still open', () => {
      /** The show's new price and its tickets' amounts, as a save of the show writes them, not committed until `send` waits for them. */
      const whileOpen = async (statements: readonly string[], send: () => Promise<Reply>): Promise<Reply> => {
        const other = await otherWriter(s);
        try {
          for (const statement of statements) await other.run(statement);
          const sent = send();
          await other.waited();
          await other.commit();
          return await sent;
        } finally {
          await other.close();
        }
      };
      const ticketDearer = ['UPDATE gig_tickets SET price = 30, due = 60 WHERE id = 12'];

      it('a bulk edit works the amount out from the row as the other save left it', async () => {
        const res = await whileOpen(ticketDearer, () => bulk({ action: 'update', ids: [11, 12], values: { places: 4 } }));
        expect(res.statusCode, res.body).toBe(200);
        expect([await ticket(11), await ticket()]).toEqual([[4, 10, 40], [4, 30, 120]]);
        expect(await show()).toEqual([10, 160]);
      });

      it('a show saved with its tickets works each amount out from the ticket as the other save left it', async () => {
        const res = await whileOpen(ticketDearer, () =>
          s.send('owner', 'PATCH', `/api/v1/data/${s.connectionId}/${s.t('shows')}/1`, { values: { name: 'Early show' }, children: { [relation]: [{ key: { id: 11 }, values: { places: 1 } }, { key: { id: 12 }, values: { places: 4 } }] } }),
        );
        expect(res.statusCode, res.body).toBe(200);
        expect(await ticket()).toEqual([4, 30, 120]);
        expect(await show()).toEqual([10, 130]);
      });

      it('an undo is refused when the other save changed the row it takes back', async () => {
        const edited = await bulk({ action: 'update', ids: [12], values: { places: 4 } });
        const { undoToken } = edited.json() as { undoToken: string };
        const res = await whileOpen(['UPDATE gig_tickets SET places = 7, due = 70 WHERE id = 12'], () => s.send('owner', 'POST', `/api/v1/data/undo/${undoToken}`));
        expect(said(res)).toBe('409 CONFLICT');
        expect(await ticket()).toEqual([7, 10, 70]);
      });
    });
  });
}
