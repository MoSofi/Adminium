// SPDX-License-Identifier: MIT
/**
 * A write of several rows — a bulk edit, a bulk delete, a file brought in —
 * and what its rows move elsewhere: the rows that follow them and the totals
 * they feed go in with them, or none of it does. On SQLite, Postgres and
 * MySQL, through an app installed by the real installer; the database itself
 * is made to stop the write between the rows and what they move.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { gigs, refusing } from './gigs.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

type Row = Record<string, unknown>;

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a write of several rows and what they move, on ${dialect}`, () => {
    let s: WholeServer;
    const shows = async (): Promise<unknown[][]> => (await s.rows('SELECT id, price, owed FROM gig_shows ORDER BY id')).map((row) => [Number(row['id']), Number(row['price']), Number(row['owed'])]);
    const tickets = async (): Promise<unknown[][]> => (await s.rows('SELECT id, show_id, places, price, due FROM gig_tickets ORDER BY id')).map((row) => ['id', 'show_id', 'places', 'price', 'due'].map((column) => Number(row[column])));
    const bulk = (ref: string, body: Row) => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t(ref)}/bulk`, body);

    /** A CSV brought in, a line that cannot go in left out: how it ended. */
    const broughtIn = async (ref: string, csv: string, options: Row = {}): Promise<{ status: string; stats: Row }> => {
      const headers = { cookie: s.cookie['owner']! };
      const uploaded = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=lines.csv', headers: { ...headers, 'content-type': 'text/csv' }, payload: csv });
      expect(uploaded.statusCode, uploaded.body).toBe(201);
      const columns = csv.split('\n')[0]!.split(',').map((name) => ({ from: name, to: name }));
      const made = await s.send('owner', 'POST', '/api/v1/imports', { fileId: (uploaded.json() as { data: { fileId: string } }).data.fileId, connectionId: s.connectionId, table: s.t(ref), mapping: { columns }, options: { skipInvalid: true, ...options } });
      expect(made.statusCode, made.body).toBe(201);
      const { id } = (made.json() as { data: { import: { id: string } } }).data.import;
      expect((await s.send('owner', 'POST', `/api/v1/imports/${id}/run`, {})).statusCode).toBe(202);
      await s.jobs();
      return ((await s.get('owner', `/api/v1/imports/${id}`)).json() as { data: { status: string; stats: Row } }).data;
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, gigs(), {});
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(async () => {
      await s.rows('DELETE FROM gig_tickets');
      await s.rows('DELETE FROM gig_shows');
      await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (1, 'Early', 10, 30), (2, 'Late', 10, 40)`);
      await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (11, 1, 1, 10, 10), (12, 1, 2, 10, 20), (21, 2, 1, 10, 10), (22, 2, 3, 10, 30)');
    });

    it('a bulk edit moves the rows, their followers and the totals, and says which row it did not find', async () => {
      const res = await bulk('shows', { action: 'update', ids: [1, 999, 2], values: { price: 20 } });
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as { results: { id: unknown; ok: boolean }[] }).results.map((one) => one.ok)).toEqual([true, false, true]);
      expect(await shows()).toEqual([[1, 20, 60], [2, 20, 80]]);
      expect((await tickets()).map((row) => row[4])).toEqual([20, 40, 20, 60]);
    });

    it('a bulk edit stopped between its rows and their followers changes nothing', async () => {
      const [before, held] = [await shows(), await tickets()];
      const res = await refusing(s, { table: 'gig_tickets', when: 'NEW.id = 22' }, () => bulk('shows', { action: 'update', ids: [1, 2], values: { price: 20 } }));
      expect(said(res)).not.toBe('ok');
      expect([await shows(), await tickets()]).toEqual([before, held]);
    });

    it('a bulk edit one of whose rows the database refuses changes nothing', async () => {
      const [before, held] = [await shows(), await tickets()];
      const res = await refusing(s, { table: 'gig_shows', when: 'NEW.id = 2' }, () => bulk('shows', { action: 'update', ids: [1, 2], values: { price: 20 } }));
      expect(said(res)).not.toBe('ok');
      expect([await shows(), await tickets()]).toEqual([before, held]);
    });

    it('a bulk edit or delete stopped before the totals it moves changes nothing', async () => {
      const [before, held] = [await shows(), await tickets()];
      const edited = await refusing(s, { table: 'gig_shows', when: 'NEW.id = 2' }, () => bulk('tickets', { action: 'update', ids: [11, 21], values: { places: 5 } }));
      const removed = await refusing(s, { table: 'gig_shows', when: 'NEW.id = 2' }, () => bulk('tickets', { action: 'delete', ids: [11, 21] }));
      expect([said(edited), said(removed)]).not.toContain('ok');
      expect([await shows(), await tickets()]).toEqual([before, held]);
      // Nothing in the way: both go through, totals and all.
      expect(said(await bulk('tickets', { action: 'update', ids: [11, 21], values: { places: 5 } }))).toBe('ok');
      expect(await shows()).toEqual([[1, 10, 70], [2, 10, 80]]);
      expect(said(await bulk('tickets', { action: 'delete', ids: [11, 21] }))).toBe('ok');
      expect(await shows()).toEqual([[1, 10, 20], [2, 10, 30]]);
    });

    it('a file’s new rows go in with the totals they feed, and a line whose total cannot move is left out', async () => {
      const csv = 'id,show_id,places\n31,1,1\n32,2,1\n33,1,2\n';
      const ended = await refusing(s, { table: 'gig_shows', when: 'NEW.id = 2' }, () => broughtIn('tickets', csv));
      expect([ended.status, ended.stats['inserted'], ended.stats['skipped']]).toEqual(['succeeded', 2, 1]);
      expect(await shows()).toEqual([[1, 10, 60], [2, 10, 40]]);
      expect((await tickets()).map((row) => row[0])).toEqual([11, 12, 21, 22, 31, 33]);
    });

    it('a file that changes rows moves their followers with each line, and a line stopped in between is left as it was', async () => {
      const csv = 'id,price\n1,20\n2,20\n';
      const ended = await refusing(s, { table: 'gig_tickets', when: 'NEW.id = 22' }, () => broughtIn('shows', csv, { mode: 'upsert', matchColumn: 'id' }));
      expect([ended.status, ended.stats['updated'], ended.stats['skipped']]).toEqual(['succeeded', 1, 1]);
      expect(await shows()).toEqual([[1, 20, 60], [2, 10, 40]]);
      expect((await tickets()).map((row) => row[4])).toEqual([20, 40, 10, 30]);
    });

    it('bulk edits and single changes at once end with every total right', async () => {
      const all = await Promise.all([
        bulk('tickets', { action: 'update', ids: [11, 21], values: { places: 2 } }),
        bulk('tickets', { action: 'update', ids: [22, 12], values: { places: 4 } }),
        bulk('shows', { action: 'update', ids: [2, 1], values: { price: 30 } }),
        s.make('owner', 'tickets', { id: 41, show_id: 1 }),
      ]);
      // Two writers crossing may have one told to try again; what is kept is right either way.
      for (const res of all) expect([200, 201, 409]).toContain(res.statusCode);
      const sold = await tickets();
      for (const [show, price, owed] of await shows()) {
        const own = sold.filter((row) => row[1] === show);
        expect(own.map((row) => [row[3], row[4]])).toEqual(own.map((row) => [price, Number(price) * Number(row[2])]));
        expect(owed).toBe(own.reduce((sum, row) => sum + Number(row[4]), 0));
      }
    });
  });
}
