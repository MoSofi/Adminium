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
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { FOLLOW_CHUNK } from '../src/crud/follow.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const follows = (from: string) => ({ rules: { copy: { via: 'show_id', from, mode: 'always', follow: true } } });
const MANY = FOLLOW_CHUNK * 2 + 1;

function gigs(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'gig',
    name: 'Gig',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.gig.desc', fallback: 'Gigs.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.4.10', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'gigs', label: en('Gigs'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'shows',
          columns: [
            id,
            { ref: 'name', type: 'text', maxLength: 80 },
            { ref: 'doors_at', type: 'timestamptz', nullable: true },
            { ref: 'price', type: 'decimal', nullable: true, rules: { validation: { max: 900 } } },
            { ref: 'owed', type: 'decimal', nullable: true, rules: { rollup: { from: 'tickets', via: 'show_id', sum: 'due' } } },
          ],
        },
        {
          ref: 'tickets',
          columns: [
            id,
            { ref: 'show_id', type: 'fk', references: 'shows' },
            { ref: 'places', type: 'int', default: 1 },
            { ref: 'note', type: 'text', maxLength: 40, nullable: true },
            { ref: 'doors_at', type: 'timestamptz', nullable: true, ...follows('doors_at') },
            { ref: 'eve_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: { moment: { column: 'doors_at', minus: { days: 1 } } }, on: { columns: ['doors_at'] } } } },
            { ref: 'price', type: 'decimal', nullable: true, ...follows('price') },
            { ref: 'due', type: 'decimal', nullable: true, rules: { formula: { mul: ['price', 'places'] } } },
          ],
        },
      ],
    },
    roles: [],
    pages: [{ ref: 'gig-shows', template: 'page-crud', title: { key: 't.shows', fallback: 'Shows' }, nav: { group: 'gigs', icon: 'list', order: 1 }, bindings: { rows: 'shows' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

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
      s = await wholeServer(dialect, gigs(), {});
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

    it('works out what each owes, and the show’s total', async () => {
      expect(said(await s.change('owner', 'shows', 1, { price: 12.5 }))).toBe('ok');
      const rows = await s.rows('SELECT places, due FROM gig_tickets WHERE show_id = 1');
      expect(rows.filter((row) => Number(row['due']) !== 12.5 * Number(row['places']))).toEqual([]);
      const places = rows.reduce((sum, row) => sum + Number(row['places']), 0);
      expect(Number((await s.rows('SELECT owed FROM gig_shows WHERE id = 1'))[0]!['owed'])).toBe(12.5 * places);
    });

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
