// SPDX-License-Identifier: MIT
/**
 * A show with thousands of tickets changes its door time: every ticket takes
 * it, with what is worked out from it, in the one save — or none does. On
 * SQLite, Postgres and MySQL, through an app installed by the real installer.
 *
 *  - More rows than are written at a time follow, each once; the total they
 *    add up to is right; rows of another show stay.
 *  - The moment counted from the copied time (the evening before the doors)
 *    moves with it, so a reminder goes out before the new day, not the old.
 *  - A save that fails after its rows were written leaves none of them moved.
 *  - Two changes at once end with every ticket on the show's own time.
 *  - Whoever watches the tickets is told once that they moved, and a refusal
 *    tells how many there are only to somebody who reads them.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { FOLLOW_CHUNK, FOLLOW_EACH_MAX } from '../src/crud/follow.js';
import { gigs } from './gigs.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

const MANY = FOLLOW_CHUNK * 2 + 1;

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`thousands of rows that follow one, on ${dialect}`, () => {
    let s: WholeServer;
    const ticket = async (key: number): Promise<Record<string, unknown>> => {
      const res = await s.send('owner', 'GET', `/api/v1/data/${s.connectionId}/${s.t('tickets')}/${String(key)}`);
      return (res.json() as { data: Record<string, unknown> }).data;
    };
    const at = (value: unknown): string => new Date(String(value)).toISOString();
    const spread = async (column: string): Promise<number[]> =>
      (await s.rows(`SELECT COUNT(*) AS n FROM gig_tickets WHERE show_id = 1 GROUP BY ${column} ORDER BY n`)).map((row) => Number(row['n']));

    beforeAll(async () => {
      s = await wholeServer(dialect, { ...gigs(), roles: [{ key: 'desk', name: 'Desk', permissions: ['table:@shows:read', 'table:@shows:update'] }] }, { people: { desk: ['desk'] } });
      await s.rows(`INSERT INTO gig_shows (id, name, price) VALUES (1, 'Full house', 10), (2, 'Another', 10)`);
      await s.rows(`INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES ${Array.from({ length: MANY }, (_one, i) => `(${String(i + 1)}, 1, ${String((i % 3) + 1)}, 10, ${String(10 * ((i % 3) + 1))})`).join(', ')}`);
      await s.rows(`INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (9001, 2, 1, 10, 10)`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('brings every one into step in the one save, with the evening before it, and leaves another show’s alone', async () => {
      expect(said(await s.change('owner', 'shows', 1, { doors_at: '2027-05-10T18:00:00.000Z' }))).toBe('ok');
      expect(await spread('doors_at')).toEqual([MANY]);
      expect(await spread('eve_at')).toEqual([MANY]);
      for (const key of [1, FOLLOW_CHUNK, FOLLOW_CHUNK + 1, MANY]) {
        const row = await ticket(key);
        expect([at(row['doors_at']), at(row['eve_at'])]).toEqual(['2027-05-10T18:00:00.000Z', '2027-05-09T18:00:00.000Z']);
      }
      // Moved to another day: the evening before moves too.
      expect(said(await s.change('owner', 'shows', 1, { doors_at: '2027-06-20T17:00:00.000Z' }))).toBe('ok');
      expect(at((await ticket(MANY))['eve_at'])).toBe('2027-06-19T17:00:00.000Z');
      const other = await ticket(9001);
      expect([other['doors_at'], other['eve_at']]).toEqual([null, null]);
      // And the same as a ticket sold afterwards says.
      const sold = await s.make('owner', 'tickets', { id: 9002, show_id: 1 });
      expect(said(sold)).toBe('ok');
      expect(at((await ticket(9002))['eve_at'])).toBe('2027-06-19T17:00:00.000Z');
      await s.rows('DELETE FROM gig_tickets WHERE id = 9002');
    });

    it('says once that the tickets moved, whichever way the show was changed', async () => {
      const { realtime } = s.app as unknown as { realtime: { subscribe(channel: string, sink: (event: { type: string; data: unknown }) => void): () => void } };
      const heard: unknown[] = [];
      const stop = realtime.subscribe(`widget-data:${s.connectionId}:${s.t('tickets')}`, (event) => heard.push([event.type, (event.data as { pk: unknown }).pk]));
      const told = [['record.update', null]];
      const later = async (run: () => Promise<{ statusCode: number; body: string }>) => {
        heard.length = 0;
        const res = await run();
        expect(res.statusCode, res.body).toBe(200);
        return heard.slice();
      };
      let token: string | undefined;
      expect(await later(async () => {
        const res = await s.change('owner', 'shows', 1, { doors_at: '2027-06-21T17:00:00.000Z' });
        token = (res.json() as { undoToken?: string }).undoToken;
        return res;
      })).toEqual(told);
      expect(await later(() => s.send('owner', 'POST', `/api/v1/data/undo/${String(token)}`, {}))).toEqual(told);
      expect(await later(() => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('shows')}/bulk`, { action: 'update', ids: [1, 2], values: { doors_at: '2027-06-20T17:00:00.000Z' } }))).toHaveLength(1);
      // A change nothing follows: nobody hears of the tickets.
      expect(await later(() => s.change('owner', 'shows', 1, { name: 'Full house again' }))).toEqual([]);
      stop();
    });

    it('works out what each owes, and the show’s total', async () => {
      expect(said(await s.change('owner', 'shows', 1, { price: 12.5 }))).toBe('ok');
      const rows = await s.rows('SELECT places, due FROM gig_tickets WHERE show_id = 1');
      expect(rows.filter((row) => Number(row['due']) !== 12.5 * Number(row['places']))).toEqual([]);
      const places = rows.reduce((sum, row) => sum + Number(row['places']), 0);
      expect(Number((await s.rows('SELECT owed FROM gig_shows WHERE id = 1'))[0]!['owed'])).toBe(12.5 * places);
    });

    it('refuses a change that more than so many would each take a value of their own from, and keeps nothing of it', async () => {
      const OWN = FOLLOW_EACH_MAX + 1;
      await s.rows(`INSERT INTO gig_shows (id, name, price) VALUES (3, 'Numbered', 10)`);
      for (let from = 0; from < OWN; from += 1000)
        await s.rows(`INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES ${Array.from({ length: Math.min(1000, OWN - from) }, (_one, i) => `(${String(20_000 + from + i)}, 3, ${String(from + i + 1)}, 10, ${String(10 * (from + i + 1))})`).join(', ')}`);
      const refused = await s.change('owner', 'shows', 3, { price: 12.5 });
      expect(said(refused), refused.body).toBe('409 FOLLOW_TOO_MANY');
      expect(Number((await s.rows('SELECT price FROM gig_shows WHERE id = 3'))[0]!['price'])).toBe(10);
      expect(Number((await s.rows('SELECT COUNT(*) AS n FROM gig_tickets WHERE show_id = 3 AND price <> 10'))[0]!['n'])).toBe(0);
      // To somebody who does not read the tickets: that it is too much, not of what, nor how much.
      const blind = await s.change('desk', 'shows', 3, { price: 12.5 });
      expect(said(blind), blind.body).toBe('409 FOLLOW_TOO_MANY');
      expect(blind.body).not.toMatch(/tickets|10,?000|"max"|"count"/i);
      expect(refused.body).toMatch(/tickets/);
      // Over two shows changed at once it is one save too.
      await s.rows(`INSERT INTO gig_shows (id, name, price) VALUES (4, 'Half', 10)`);
      await s.rows(`UPDATE gig_tickets SET show_id = 4 WHERE show_id = 3 AND id < ${String(20_000 + OWN / 2)}`);
      const both = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('shows')}/bulk`, { action: 'update', ids: [3, 4], values: { price: 12.5 } });
      expect(said(both), both.body).toBe('409 FOLLOW_TOO_MANY');
      expect((both.json() as { error: { message: string } }).error.message).toContain('Change fewer rows at once.');
      expect(Number((await s.rows('SELECT COUNT(*) AS n FROM gig_shows WHERE id IN (3, 4) AND price = 10'))[0]!['n'])).toBe(2);
      expect(Number((await s.rows('SELECT COUNT(*) AS n FROM gig_tickets WHERE show_id IN (3, 4) AND price <> 10'))[0]!['n'])).toBe(0);
      await s.rows('UPDATE gig_tickets SET show_id = 3 WHERE show_id = 4');
      // The same rows, all taking one value: no limit is near.
      expect(said(await s.change('owner', 'shows', 3, { doors_at: '2027-05-10T18:00:00.000Z' }))).toBe('ok');
      // One fewer, and the price goes through too.
      await s.rows('DELETE FROM gig_tickets WHERE id = 20000');
      expect(said(await s.change('owner', 'shows', 3, { price: 12.5 }))).toBe('ok');
      await s.rows('DELETE FROM gig_tickets WHERE show_id = 3');
    }, 120_000);

    it('leaves every one as it was when the last of them cannot be written', async () => {
      const before = await s.rows('SELECT id, doors_at FROM gig_tickets WHERE show_id = 1 ORDER BY id');
      const refuse = {
        sqlite: [`CREATE TRIGGER no_last BEFORE UPDATE ON gig_tickets WHEN NEW.id = ${String(MANY)} BEGIN SELECT RAISE(ABORT, 'stopped'); END`, 'DROP TRIGGER no_last'],
        postgres: [
          `CREATE FUNCTION no_last() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = ${String(MANY)} THEN RAISE EXCEPTION 'stopped'; END IF; RETURN NEW; END $$; CREATE TRIGGER no_last BEFORE UPDATE ON gig_tickets FOR EACH ROW EXECUTE FUNCTION no_last()`,
          'DROP TRIGGER no_last ON gig_tickets',
        ],
        mysql: [`CREATE TRIGGER no_last BEFORE UPDATE ON gig_tickets FOR EACH ROW IF NEW.id = ${String(MANY)} THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'stopped'; END IF`, 'DROP TRIGGER no_last'],
      }[dialect as 'sqlite' | 'postgres' | 'mysql'];
      await s.rows(refuse[0]!);
      expect(said(await s.change('owner', 'shows', 1, { doors_at: '2027-09-01T18:00:00.000Z' }))).not.toBe('ok');
      await s.rows(refuse[1]!);
      expect(await s.rows('SELECT id, doors_at FROM gig_tickets WHERE show_id = 1 ORDER BY id')).toEqual(before);
      expect(at(((await s.send('owner', 'GET', `/api/v1/data/${s.connectionId}/${s.t('shows')}/1`)).json() as { data: Record<string, unknown> }).data['doors_at'])).toBe('2027-06-20T17:00:00.000Z');
    });

    it('ends two changes at once, and a ticket sold meanwhile, on the show’s own time', async () => {
      const [first, second, sold] = await Promise.all([
        s.change('owner', 'shows', 1, { doors_at: '2027-07-01T18:00:00.000Z' }),
        s.change('owner', 'shows', 1, { doors_at: '2027-08-01T18:00:00.000Z' }),
        s.make('owner', 'tickets', { id: 9003, show_id: 1 }),
      ]);
      expect([said(first), said(second), said(sold)]).toEqual(['ok', 'ok', 'ok']);
      expect(await spread('doors_at')).toEqual([MANY + 1]);
      expect(await spread('eve_at')).toEqual([MANY + 1]);
      const show = ((await s.send('owner', 'GET', `/api/v1/data/${s.connectionId}/${s.t('shows')}/1`)).json() as { data: Record<string, unknown> }).data;
      expect((await ticket(9003))['doors_at']).toEqual(show['doors_at']);
    });
  });
}
