// SPDX-License-Identifier: MIT
/**
 * A show moves to another day: its tickets take the new door time, and the
 * evening before it, which is worked out from that time, moves with it — so a
 * reminder goes out before the new day, not the old. On SQLite, Postgres and
 * MySQL, through an app installed by the real installer.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { fileColumnsOf } from '../src/files/named-uploads.js';
import { gigs } from './gigs.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the evening before a show that moves, on ${dialect}`, () => {
    let s: WholeServer;
    const at = (value: unknown): string | null => (value === null ? null : new Date(String(value)).toISOString());
    const times = async (key: number): Promise<(string | null)[]> => {
      const row = ((await s.get('owner', `/api/v1/data/${s.connectionId}/${s.t('tickets')}/${String(key)}`)).json() as { data: Record<string, unknown> }).data;
      return [at(row['doors_at']), at(row['eve_at'])];
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, gigs(), {});
      await s.rows(`INSERT INTO gig_shows (id, name, price) VALUES (1, 'Moves', 10), (2, 'Stays', 10)`);
      await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (11, 1, 1, 10, 10), (12, 1, 2, 10, 20), (21, 2, 1, 10, 10)');
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('moves on every ticket with the show, and stays on another show’s', async () => {
      expect(said(await s.change('owner', 'shows', 1, { doors_at: '2027-05-10T18:00:00.000Z' }))).toBe('ok');
      for (const key of [11, 12]) expect(await times(key)).toEqual(['2027-05-10T18:00:00.000Z', '2027-05-09T18:00:00.000Z']);
      expect(said(await s.change('owner', 'shows', 1, { doors_at: '2027-06-20T17:00:00.000Z' }))).toBe('ok');
      for (const key of [11, 12]) expect(await times(key)).toEqual(['2027-06-20T17:00:00.000Z', '2027-06-19T17:00:00.000Z']);
      expect(await times(21)).toEqual([null, null]);
    });

    it('moves on a bulk edit too, and a ticket sold afterwards says the same', async () => {
      const res = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('shows')}/bulk`, { action: 'update', ids: [1, 2], values: { doors_at: '2027-07-04T19:00:00.000Z' } });
      expect(res.statusCode, res.body).toBe(200);
      expect(said(await s.make('owner', 'tickets', { id: 13, show_id: 1 }))).toBe('ok');
      for (const key of [11, 12, 13, 21]) expect(await times(key), String(key)).toEqual(['2027-07-04T19:00:00.000Z', '2027-07-03T19:00:00.000Z']);
    });

    it('ends on the show’s own evening when the show moves while a ticket is sold', async () => {
      const answers = await Promise.all([s.change('owner', 'shows', 1, { doors_at: '2027-08-02T18:00:00.000Z' }), s.make('owner', 'tickets', { id: 14, show_id: 1 })]);
      expect(answers.map(said)).toEqual(['ok', 'ok']);
      for (const key of [11, 14]) expect(await times(key)).toEqual(['2027-08-02T18:00:00.000Z', '2027-08-01T18:00:00.000Z']);
    });

    it('is worked out anew for a line of a file read before the show moved', async () => {
      const { view } = (await fileColumnsOf({ meta: s.meta, blocks: { forTable: async () => ({ byColumn: new Map() }) } } as never, s.connectionId))!;
      const table = view.table(s.t('tickets'));
      const { db } = await s.manager.data(s.connectionId);
      const writes = createWriteService(writeStores(s.meta));
      const read = { id: 15, show_id: 1, places: 1, doors_at: '2027-01-02T18:00:00.000Z', eve_at: '2027-01-01T18:00:00.000Z' };
      const row = await writes.followed({ connectionId: s.connectionId, view, table, db, dialect }, db, read);
      expect([at(row.doors_at), at(row.eve_at)]).toEqual(await times(11));
    });
  });
}
