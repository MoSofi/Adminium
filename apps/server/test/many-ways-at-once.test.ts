// SPDX-License-Identifier: MIT
/**
 * Saves of the same rows and the same record at the same moment, by every way
 * there is: whoever is last, each row's amount is its places times its price,
 * and each record's total is what its rows add up to.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { settingsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { gigs } from './gigs.helpers.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

type Row = Record<string, unknown>;
const ORIGIN = 'https://shop.example.com';

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`many ways to save at once, on ${dialect}`, () => {
    let s: WholeServer;
    let token = '';
    let relation = '';
    const bulk = (body: Row) => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('tickets')}/bulk`, body);
    const batch = (rows: Row[]): Promise<Reply> =>
      s.app.inject({ method: 'POST', url: '/api/v1/public/records/basket/batch', headers: { authorization: `Bearer ${token}`, origin: ORIGIN }, payload: { rows } });
    beforeAll(async () => {
      s = await wholeServer(dialect, gigs(), { env: { ADMINIUM_PUBLIC_API_ORIGINS: ORIGIN, ADMINIUM_RATE_LIMIT_SCALE: '1000' } });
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
      await s.rows('DELETE FROM gig_tickets');
      await s.rows('DELETE FROM gig_shows');
      await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (1, 'Early', 10, 30), (2, 'Late', 10, 0)`);
      await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (11, 1, 1, 10, 10), (12, 1, 2, 10, 20)');
    });

    const IDS = Array.from({ length: 6 }, (_, n) => 20 + n);
    const reset = async (): Promise<void> => {
      await s.rows('DELETE FROM gig_tickets');
      await s.rows('DELETE FROM gig_shows');
      await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (1, 'Early', 10, 30), (2, 'Late', 10, 30)`);
      await s.rows(`INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES ${IDS.map((id) => `(${String(id)}, ${String(1 + (id % 2))}, 1, 10, 10)`).join(', ')}`);
    };
    const formOf = (show: number, rows: { id: number; places: number }[], name: string | null) =>
      s.send('owner', 'PATCH', `/api/v1/data/${s.connectionId}/${s.t('shows')}/${String(show)}`, { values: name === null ? {} : { name }, children: { [relation]: rows.map((row) => ({ key: { id: row.id }, values: { places: row.places } })) } });
    /** Each way: made ready first, then run beside another. */
    const WAYS: Record<string, (round: number) => Promise<() => Promise<Reply>>> = {
      'bulk up': async (round) => () => bulk({ action: 'update', ids: IDS, values: { places: 2 + (round % 3) } }),
      'bulk down': async (round) => () => bulk({ action: 'update', ids: [...IDS].reverse(), values: { places: 5 + (round % 3) } }),
      'bulk move': async (round) => () => bulk({ action: 'update', ids: IDS.slice(1, 5), values: { show_id: 1 + (round % 2) } }),
      'bulk delete': async () => () => bulk({ action: 'delete', ids: [21, 22] }),
      'show price': async (round) => () => s.change('owner', 'shows', 1, { price: 20 + round }),
      ticket: async (round) => () => s.change('owner', 'tickets', 22, { places: 9 + (round % 3) }),
      undo: async () => {
        const edited = await bulk({ action: 'update', ids: IDS, values: { places: 3 } });
        const { undoToken } = edited.json() as { undoToken: string };
        return () => s.send('owner', 'POST', `/api/v1/data/undo/${undoToken}`);
      },
      site: async (round) => () => batch([...IDS].reverse().map((id) => ({ id, places: 12 + (round % 3) }))),
      form: async (round) => () => formOf(1, [20, 22, 24].map((id) => ({ id, places: 15 + (round % 3) })), `Show ${String(round)}`),
      'form, rows alone': async (round) => () => formOf(1, [24, 22, 20].map((id) => ({ id, places: 15 + (round % 3) })), null),
      'form that removes': async (round) => () => formOf(1, [{ id: 22, places: 18 + (round % 3) }], `Show ${String(round)}`),
    };
    WAYS['bulk shows'] = async (round) => () => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('shows')}/bulk`, { action: 'update', ids: [1, 2], values: { name: `Night ${String(round)}` } });
    const names = Object.keys(WAYS);
    // A form with each of the others: its record's total is added up once more after its save, as the other may write it.
    const pairs = names.filter((one) => one.startsWith('form')).flatMap((one) => names.filter((two) => !two.startsWith('form') || two >= one).map((two) => [one, two] as const));
    it.each(pairs)('%s beside %s: every amount right', async (one, two) => {
      const tally: Record<string, number> = {};
      const wrong: unknown[] = [];
      for (let round = 0; round < 4; round += 1) {
        await reset();
        const runs = [[one, await WAYS[one]!(round)], [two, await WAYS[two]!(round + 1)]] as const;
        await Promise.all(runs.map(async ([way, run], nth) => {
          if (nth === round % 2) await new Promise((resolve) => setTimeout(resolve, (round % 6) * 3));
          const answer = said(await run());
          tally[`${way}: ${answer}`] = (tally[`${way}: ${answer}`] ?? 0) + 1;
        }));
        for (const row of await s.rows('SELECT t.id, t.places, t.price, t.due, t.show_id, s.price AS now FROM gig_tickets t JOIN gig_shows s ON s.id = t.show_id')) if (Number(row['due']) !== Number(row['places']) * Number(row['price']) || Number(row['price']) !== Number(row['now'])) wrong.push({ round, ...row });
        for (const row of await s.rows('SELECT s.id, s.owed, (SELECT COALESCE(SUM(t.due), 0) FROM gig_tickets t WHERE t.show_id = s.id) AS adds FROM gig_shows s')) if (Number(row['owed'] ?? 0) !== Number(row['adds'])) wrong.push({ round, ...row });
      }
      expect(wrong).toEqual([]);
      expect(Object.keys(tally).filter((answer) => / 5\d\d/.test(answer))).toEqual([]);
    }, 120_000);


    it('six writers at once: every amount right', async () => {
      const tally: Record<string, number> = {};
      const wrong: unknown[] = [];
      const together = ['bulk up', 'bulk down', 'show price', 'ticket', 'undo', 'form'];
      for (let round = 0; round < 12; round += 1) {
        await reset();
        const told: string[] = [];
        const runs: (readonly [string, () => Promise<Reply>])[] = [];
        for (const way of together) runs.push([way, await WAYS[way]!(round)]);
        await Promise.all(runs.map(async ([way, run], nth) => {
          await new Promise((resolve) => setTimeout(resolve, ((round * 7 + nth * 5) % 11) * 2));
          const answer = said(await run());
          told.push(`${way}: ${answer}`);
          tally[`${way}: ${answer}`] = (tally[`${way}: ${answer}`] ?? 0) + 1;
        }));
        for (const row of await s.rows('SELECT t.id, t.places, t.price, t.due, t.show_id, s.price AS now FROM gig_tickets t JOIN gig_shows s ON s.id = t.show_id')) if (Number(row['due']) !== Number(row['places']) * Number(row['price']) || Number(row['price']) !== Number(row['now'])) wrong.push({ round, ...row, told });
        for (const row of await s.rows('SELECT s.id, s.owed, (SELECT COALESCE(SUM(t.due), 0) FROM gig_tickets t WHERE t.show_id = s.id) AS adds FROM gig_shows s')) if (Number(row['owed'] ?? 0) !== Number(row['adds'])) wrong.push({ round, ...row, told });
      }
      expect(wrong).toEqual([]);
    }, 240_000);
  });
}
