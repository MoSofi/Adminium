// SPDX-License-Identifier: MIT
/**
 * Rows a site writes in one batch, and the total they feed (what an order
 * costs): both are saved, or neither is. The database itself is made to stop
 * the write between the two. On SQLite, Postgres and MySQL, through an app
 * installed by the real installer.
 */
import { settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { gigs, refusing } from './gigs.helpers.js';
import { LEGS, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

const ORIGIN = 'https://shop.example.com';

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a public batch and the totals it feeds, on ${dialect}`, () => {
    let s: WholeServer;
    let token = '';
    const owed = async (): Promise<number[]> => (await s.rows('SELECT owed FROM gig_shows ORDER BY id')).map((row) => Number(row['owed']));
    const tickets = async (): Promise<number[][]> => (await s.rows('SELECT show_id, places, due FROM gig_tickets ORDER BY places, show_id')).map((row) => ['show_id', 'places', 'due'].map((column) => Number(row[column])));
    const batch = (rows: Record<string, unknown>[]): Promise<Reply> =>
      s.app.inject({ method: 'POST', url: '/api/v1/public/records/basket/batch', headers: { authorization: `Bearer ${token}`, origin: ORIGIN }, payload: { rows } });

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
      const saved = await s.send('owner', 'PUT', `/api/v1/public-endpoints/${s.connectionId}/basket`, { definition: JSON.stringify(definition) });
      expect(saved.statusCode, saved.body).toBe(200);
      const key = await s.send('owner', 'POST', '/api/v1/public-keys', { name: 'Site', connectionId: s.connectionId, access: [{ ref: 'basket', methods: ['GET', 'POST', 'PATCH', 'BATCH'] }] });
      expect(key.statusCode, key.body).toBe(201);
      token = (key.json() as { token: string }).token;
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(async () => {
      await s.rows('DELETE FROM gig_tickets');
      await s.rows('DELETE FROM gig_shows');
      await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (1, 'Early', 10, 10), (2, 'Late', 10, 10)`);
      await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (11, 1, 1, 10, 10), (21, 2, 1, 10, 10)');
    });

    const rows = [{ show_id: 1, places: 2 }, { show_id: 2, places: 3 }, { id: 11, places: 4 }];

    it('writes new and changed rows with their totals', async () => {
      const res = await batch(rows);
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json()).toEqual({ data: { count: 3, created: 2, updated: 1 } });
      expect(await tickets()).toEqual([[2, 1, 10], [1, 2, 20], [2, 3, 30], [1, 4, 40]]);
      expect(await owed()).toEqual([60, 40]);
    });

    it('keeps none of them when a total cannot be saved', async () => {
      const res = await refusing(s, { table: 'gig_shows', when: 'NEW.id = 2' }, () => batch(rows));
      expect(res.statusCode, res.body).toBe(400);
      expect((res.json() as { error: { code: string } }).error.code).toBe('PUBLIC_WRITE_REFUSED');
      expect(await tickets()).toEqual([[1, 1, 10], [2, 1, 10]]);
      expect(await owed()).toEqual([10, 10]);
    });

    it('ends with every total right when several come at once', async () => {
      const answers = await Promise.all([batch(rows), batch([{ show_id: 2, places: 1 }, { show_id: 1, places: 1 }]), batch([{ id: 21, places: 5 }])]);
      // One that lost its turn is told to come again, and wrote nothing.
      for (const res of answers) expect([200, 409, 429, 503], res.body).toContain(res.statusCode);
      const held = await tickets();
      expect(await owed()).toEqual([1, 2].map((show) => held.filter((row) => row[0] === show).reduce((sum, row) => sum + row[2]!, 0)));
    });
  });
}
