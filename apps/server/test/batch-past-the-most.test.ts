// SPDX-License-Identifier: MIT
/**
 * A bulk edit more rows follow together than move in one save is refused with
 * a sentence that says how many, and changes nothing: saved in two steps, a
 * stop between them would leave followers behind that nobody puts right. The
 * most is lowered here to three rows. On SQLite, Postgres
 * and MySQL.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { gigs } from './gigs.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));
vi.mock('../src/crud/follow.js', async (original) => ({ ...(await original<typeof import('../src/crud/follow.js')>()), FOLLOW_BATCH_MAX: 3 }));

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a bulk edit past the most that moves in one save, on ${dialect}`, () => {
    let s: WholeServer;
    const shows = async (): Promise<unknown[][]> => (await s.rows('SELECT id, price, owed FROM gig_shows ORDER BY id')).map((row) => [Number(row['id']), Number(row['price']), Number(row['owed'])]);
    const due = async (): Promise<number[]> => (await s.rows('SELECT due FROM gig_tickets ORDER BY id')).map((row) => Number(row['due']));
    const reprice = (ids: number[], price: number) => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('shows')}/bulk`, { action: 'update', ids, values: { price } });

    beforeAll(async () => {
      s = await wholeServer(dialect, gigs(), {});
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(async () => {
      await s.rows('DELETE FROM gig_tickets');
      await s.rows('DELETE FROM gig_shows');
      await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (1, 'Two', 10, 30), (2, 'Two more', 10, 40), (3, 'One', 10, 10)`);
      await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (11, 1, 1, 10, 10), (12, 1, 2, 10, 20), (21, 2, 1, 10, 10), (22, 2, 3, 10, 30), (31, 3, 1, 10, 10)');
    });

    it('is refused before anything is written, says how many, and goes through in smaller parts', async () => {
      const res = await reprice([1, 2, 3], 20);
      expect(said(res), res.body).toBe('409 FOLLOW_TOO_MANY');
      const { message, details } = (res.json() as { error: { message: string; details: unknown } }).error;
      expect(message).toBe(`5 rows of ${s.t('tickets').split('.').at(-1)!} follow the 3 rows changed here, and one save moves 3 at most, so nothing was changed. Change fewer rows at once.`);
      expect(details).toMatchObject({ count: 5, max: 3 });
      expect(await shows()).toEqual([[1, 10, 30], [2, 10, 40], [3, 10, 10]]);
      expect(said(await reprice([1, 3], 20))).toBe('ok');
      expect(said(await reprice([2], 20))).toBe('ok');
      expect(await shows()).toEqual([[1, 20, 60], [2, 20, 80], [3, 20, 20]]);
      expect(await due()).toEqual([20, 40, 20, 60, 20]);
    });

    it('counts only rows whose followed column is sent: a new name for all of them goes through', async () => {
      const res = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('shows')}/bulk`, { action: 'update', ids: [1, 2, 3], values: { name: 'Renamed' } });
      expect(said(res), res.body).toBe('ok');
    });
  });
}
