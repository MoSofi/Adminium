// SPDX-License-Identifier: MIT
/**
 * A record is saved with its rows while another save moves one of them to
 * another record, or takes it away: the form neither changes nor deletes it
 * there. It is refused whole, to be loaded again.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { gigs } from './gigs.helpers.js';
import { LEGS, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

type Row = Record<string, unknown>;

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
  describe.skipIf(!reachable || dialect === 'sqlite')(`a line moved to another record while a form is saved, on ${dialect}`, () => {
    let s: WholeServer;
    let relation = '';
    beforeAll(async () => {
      s = await wholeServer(dialect, gigs(), {});
      const model = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema);
      relation = model.relations.find((one) => one.from.tableId === s.t('tickets') && one.to.tableId === s.t('shows'))!.id;
    }, 180_000);
    afterAll(async () => s?.close());
    beforeEach(async () => {
      await s.rows('DELETE FROM gig_tickets');
      await s.rows('DELETE FROM gig_shows');
      await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (1, 'Early', 10, 30), (2, 'Late', 10, 0)`);
      await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (11, 1, 1, 10, 10), (12, 1, 2, 10, 20)');
    });
    /** Ticket 12 goes to show 2, as a save of it writes it: both shows held, both totals right. */
    const MOVED = ['SELECT id FROM gig_shows ORDER BY id FOR UPDATE', 'UPDATE gig_tickets SET show_id = 2 WHERE id = 12', 'UPDATE gig_shows SET owed = 10 WHERE id = 1', 'UPDATE gig_shows SET owed = 20 WHERE id = 2'];
    const FIRST: Row = { key: { id: 11 }, values: { places: 1 } };
    const refusalOf = (reply: Reply): unknown[] => [reply.statusCode, (reply.json() as { error?: { code?: string } }).error?.code];
    const whileOther = async (statements: string[], children: Row[]): Promise<Reply> => {
      const other = await otherWriter(s);
      try {
        for (const statement of statements) await other.run(statement);
        const sent = s.send('owner', 'PATCH', `/api/v1/data/${s.connectionId}/${s.t('shows')}/1`, { values: {}, children: { [relation]: children } });
        await other.waited();
        await other.commit();
        return await sent;
      } finally {
        await other.close();
      }
    };
    const stands = async (id = 12): Promise<unknown> => (await s.rows(`SELECT show_id, places FROM gig_tickets WHERE id = ${String(id)}`)).map((row) => [Number(row['show_id']), Number(row['places'])]);

    const total = async (id: number): Promise<number> => Number((await s.rows(`SELECT owed FROM gig_shows WHERE id = ${String(id)}`))[0]?.['owed']);

    it('a line the form no longer lists, moved meanwhile, is not deleted there', async () => {
      expect([refusalOf(await whileOther(MOVED, [FIRST])), await stands(), await total(2)]).toEqual([[409, 'ROW_CHANGED'], [[2, 2]], 20]);
    });

    it('a line the form changes, moved meanwhile, is not changed there, nor is anything else of the form saved', async () => {
      const refused = await whileOther(MOVED, [{ key: { id: 11 }, values: { places: 5 } }, { key: { id: 12 }, values: { places: 9 } }]);
      expect([refusalOf(refused), await stands(), await stands(11), await total(1)]).toEqual([[409, 'ROW_CHANGED'], [[2, 2]], [[1, 1]], 10]);
    });

    it('a line taken away meanwhile: refused where the form changes it, and nothing to the form that no longer lists it', async () => {
      const REMOVED = ['SELECT id FROM gig_shows WHERE id = 1 FOR UPDATE', 'DELETE FROM gig_tickets WHERE id = 12', 'UPDATE gig_shows SET owed = 10 WHERE id = 1'];
      expect(refusalOf(await whileOther(REMOVED, [FIRST, { key: { id: 12 }, values: { places: 9 } }]))).toEqual([409, 'ROW_CHANGED']);
      await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (12, 1, 2, 10, 20)');
      const res = await whileOther(REMOVED, [FIRST]);
      expect([res.statusCode, await stands(), await total(1)], res.body).toEqual([200, [], 10]);
    });
  });
}
