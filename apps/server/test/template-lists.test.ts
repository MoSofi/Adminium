// SPDX-License-Identifier: MIT
/**
 * A ROW MADE FROM A TEMPLATE WITH SEVERAL LISTS (`fromTemplate` as a list), on
 * SQLite, Postgres and MySQL through the real installer: a trip made from a
 * plan gets its days, its parts and its rooms in one save, whichever door
 * makes it; every kind of column arrives as it is in the plan; one row its
 * table refuses takes the whole trip back; and an app with one list, or none,
 * keeps what it had.
 */
import { FROM_TEMPLATE_MAX, FROM_TEMPLATE_TOTAL_MAX } from '@adminium/manifest';
import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LISTS, plainDays, plainParts, plainRooms, TITLE, travel, tripsApp, type Travel } from './template-lists.helpers.js';
import { LEGS, said } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).TEMPLATE_LISTS_FLOOR }));

type Reply = { statusCode: number; body: string };
const madeId = (reply: Reply) => (JSON.parse(reply.body) as { data: { id: number } }).data.id;
const day = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (!(value instanceof Date)) return String(value).slice(0, 10);
  return `${String(value.getFullYear())}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
};
const json = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : (value ?? null));
const yes = (value: unknown): boolean | null => (value === null || value === undefined ? null : value === true || Number(value) === 1);
const num = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
const moment = (value: unknown): string | null => (value === null || value === undefined ? null : (value instanceof Date ? value : new Date(/[Z+]/.test(String(value)) ? String(value) : `${String(value).replace(' ', 'T')}Z`)).toISOString());

/** A day of the plan is the same day on the trip, wherever the server stands: read as this server's midnight, it must not become the day before. */
const FULL = { day: 2, position: 3, kind: 'walk', title: 'Harbour', cost: 1234.56, hours: 2.75, on_day: '2027-05-01', starts: '09:30', checked_at: '2026-12-01T10:15:00Z', guide_id: 1 };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a row made with several lists [${dialect}]`, () => {
    let w: Travel;
    const of = async (ref: string, trip: number, columns = '*') => w.rows(`SELECT ${columns} FROM ${w.real(ref)} WHERE trip_id = ${String(trip)} ORDER BY id`);
    const sizes = async (trip: number) => [(await of('trip_days', trip)).length, (await of('trip_parts', trip)).length, (await of('trip_rooms', trip)).length];
    const whole = async () => Promise.all(['trips', 'trip_days', 'trip_parts', 'trip_rooms'].map((ref) => w.count(ref)));

    beforeAll(async () => {
      w = await travel(dialect, tripsApp());
      await w.put('guides', [{ name: 'Ana' }]);
      await w.put('plans', ['Coast', 'Refused', 'Just fits', 'One too many together', 'One too many days', 'Rooms alone'].map((name) => ({ name })));
      await w.put('plan_days', [{ plan_id: 1, day: 1, title: TITLE, free: true }, { plan_id: 1, day: 2, title: ['a', { b: null }], free: false }, { plan_id: 1, day: 3, title: null, free: null }]);
      await w.put('plan_parts', [{ plan_id: 1, ...FULL }, { plan_id: 1, ...Object.fromEntries(Object.keys(FULL).map((key) => [key, null])), day: 3, position: 0, title: 'Nothing else is said' }]);
      await w.put('plan_rooms', [{ plan_id: 1, title: 'Double', price: 80.5, units: 2 }]);
      // The last row of the third list of plan 2 is one no trip takes.
      await w.put('plan_days', plainDays(2, 2));
      await w.put('plan_parts', plainParts(2, 2));
      await w.put('plan_rooms', [...plainRooms(2, 1), { ...plainRooms(2, 1)[0]!, units: 99 }]);
      const rest = FROM_TEMPLATE_TOTAL_MAX - FROM_TEMPLATE_MAX;
      await w.put('plan_days', [...plainDays(3, FROM_TEMPLATE_MAX), ...plainDays(4, FROM_TEMPLATE_MAX), ...plainDays(5, FROM_TEMPLATE_MAX + 1)]);
      await w.put('plan_parts', [...plainParts(3, rest - 10), ...plainParts(4, rest - 10)]);
      await w.put('plan_rooms', [...plainRooms(3, 10), ...plainRooms(4, 11), ...plainRooms(6, 2)]);
    }, 240_000);
    afterAll(async () => {
      await w?.close();
    });

    it('gives it every list, each kind of column as the plan has it, and what is empty stays empty', async () => {
      const reply = await w.make('owner', 'trips', { name: 'May', plan_id: 1, rooms_plan_id: 1 });
      expect(reply.statusCode, reply.body).toBe(201);
      const trip = madeId(reply);
      expect((await of('trip_days', trip)).map((row) => [num(row['day']), json(row['title']), yes(row['free'])])).toEqual([
        [1, TITLE, true],
        [2, ['a', { b: null }], false],
        [3, null, null],
      ]);
      const parts = (await of('trip_parts', trip)).map((row) => ({ day: num(row['day']), position: num(row['position']), kind: row['kind'] ?? null, title: row['title'], cost: num(row['cost']), hours: num(row['hours']), on_day: day(row['on_day']), starts: row['starts'] === null ? null : String(row['starts']).slice(0, 5), checked_at: moment(row['checked_at']), guide_id: num(row['guide_id']) }));
      expect(parts).toEqual([
        { ...FULL, checked_at: '2026-12-01T10:15:00.000Z' },
        { ...Object.fromEntries(Object.keys(FULL).map((key) => [key, null])), day: 3, position: 0, title: 'Nothing else is said' },
      ]);
      expect((await of('trip_rooms', trip)).map((row) => [row['title'], num(row['price']), num(row['units'])])).toEqual([['Double', 80.5, 2]]);
      // An empty JSON is the database's own empty, not a text that says so.
      expect(Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real('trip_days')} WHERE trip_id = ${String(trip)} AND title IS NULL`))[0]!['n'])).toBe(1);
    });

    it('goes by each list’s own link: an empty one gives nothing of that list', async () => {
      expect(await sizes(madeId(await w.make('owner', 'trips', { name: 'No rooms', plan_id: 1 })))).toEqual([3, 2, 0]);
      expect(await sizes(madeId(await w.make('owner', 'trips', { name: 'Rooms alone', rooms_plan_id: 6 })))).toEqual([0, 0, 2]);
      expect(await sizes(madeId(await w.make('owner', 'trips', { name: 'Of two plans', plan_id: 1, rooms_plan_id: 6 })))).toEqual([3, 2, 2]);
      expect(await sizes(madeId(await w.make('owner', 'trips', { name: 'By hand' })))).toEqual([0, 0, 0]);
    });

    it('rows the save brings itself stay, and the plan’s come after them', async () => {
      const { model } = (await w.get('owner', `/api/v1/connections/${w.connectionId}/schema`)).json() as { model: { relations: { id: string; through: unknown; from: { tableId: string }; to: { tableId: string } }[] } };
      const own = (ref: string) => model.relations.find((one) => one.through === null && one.from.tableId === w.t(ref) && one.to.tableId === w.t('trips'))!.id;
      const reply = await w.send('owner', 'POST', `/api/v1/data/${w.connectionId}/${w.t('trips')}`, { values: { name: 'With its own', plan_id: 1, rooms_plan_id: 1 }, children: { [own('trip_days')]: [{ values: { day: 9 } }], [own('trip_rooms')]: [{ values: { title: 'Tent' } }] } });
      expect(reply.statusCode, reply.body).toBe(201);
      const trip = madeId(reply);
      expect([(await of('trip_days', trip)).map((row) => num(row['day'])), (await of('trip_parts', trip)).length, (await of('trip_rooms', trip)).map((row) => row['title'])]).toEqual([[9, 1, 2, 3], 2, ['Tent', 'Double']]);
    });

    it('writes nothing at all when a row of one list is refused, or a list, or all together, is too long', async () => {
      const before = await whole();
      expect(said(await w.make('owner', 'trips', { name: 'Refused', plan_id: 2, rooms_plan_id: 2 }))).toBe('422 VALIDATION_FAILED');
      const days = await w.make('owner', 'trips', { name: 'Too many days', plan_id: 5 });
      expect([said(days), days.body.includes('100')]).toEqual(['422 VALIDATION_FAILED', true]);
      const together = await w.make('owner', 'trips', { name: 'Too many together', plan_id: 4, rooms_plan_id: 4 });
      expect([said(together), together.body.includes('200')]).toEqual(['422 VALIDATION_FAILED', true]);
      expect(await whole()).toEqual(before);
      // The very most fits.
      expect(await sizes(madeId(await w.make('owner', 'trips', { name: 'Just fits', plan_id: 3, rooms_plan_id: 3 })))).toEqual([100, 90, 10]);
    });

    it('two saves at once from one plan are two whole trips', async () => {
      const made = await Promise.all(['One', 'Two', 'Three'].map((name) => w.make('owner', 'trips', { name, plan_id: 1, rooms_plan_id: 1 })));
      expect(made.map((reply) => reply.statusCode)).toEqual([201, 201, 201]);
      for (const reply of made) expect(await sizes(madeId(reply))).toEqual([3, 2, 1]);
    });

    it('a rule that makes one gives the lists too, and a refusal is said in words in the rule’s runs', async () => {
      const order = await w.make('owner', 'orders', { name: 'Noa', plan: 1 });
      expect(order.statusCode, order.body).toBe(201);
      await w.jobs();
      const [trip] = await w.rows(`SELECT id FROM ${w.real('trips')} WHERE name = 'Noa'`);
      expect(await sizes(Number(trip!['id']))).toEqual([3, 2, 0]);

      const before = await whole();
      expect((await w.make('owner', 'orders', { name: 'Too long', plan: 5 })).statusCode).toBe(201);
      await w.jobs({ all: true });
      expect(await whole()).toEqual(before);
      const runs = await w.meta.db.selectFrom('adminium_automation_runs').select(['status', 'error']).where('status', '=', 'failed').execute();
      expect(runs.map((run) => run.error)).toEqual([expect.stringContaining('100 rows at most')]);
    });

    it('a file that brings trips in gives each its lists', async () => {
      const cookie = w.cookie['owner']!;
      const up = await w.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=trips.csv', headers: { cookie, 'content-type': 'text/csv' }, payload: 'name,plan_id,rooms_plan_id\nFrom a file,1,6\nPlain,,\n' });
      expect(up.statusCode, up.body).toBeLessThan(300);
      const made = await w.app.inject({ method: 'POST', url: '/api/v1/imports', headers: { cookie }, payload: { fileId: (up.json() as { data: { fileId: string } }).data.fileId, connectionId: w.connectionId, table: w.t('trips'), mapping: { columns: ['name', 'plan_id', 'rooms_plan_id'].map((name) => ({ from: name, to: name })) }, options: { mode: 'insert' } } });
      expect(made.statusCode, made.body).toBeLessThan(300);
      const run = await w.app.inject({ method: 'POST', url: `/api/v1/imports/${(made.json() as { data: { import: { id: string } } }).data.import.id}/run`, headers: { cookie } });
      expect(run.statusCode, run.body).toBeLessThan(300);
      await w.jobs();
      const trips = await w.rows(`SELECT id, name FROM ${w.real('trips')} WHERE name IN ('From a file', 'Plain') ORDER BY name`);
      expect(await Promise.all(trips.map((trip) => sizes(Number(trip['id']))))).toEqual([[3, 2, 2], [0, 0, 0]]);
    });
  });

  describe.skipIf(!available)(`one list, or none, beside it [${dialect}]`, () => {
    it('is stored as it always was, and gives what it always gave', async () => {
      const stored = async (of: Travel) => (await overridesRepo(of.meta).listForConnection(of.connectionId)).filter((row) => row.op === 'table.fromTemplate').map((row) => row.value);
      const ids = (of: Travel, list: (typeof LISTS)[number]) => ({ column: list.column, tasks: of.t(list.tasks), children: of.t(list.children), copy: list.copy });
      for (const lists of ['none', 'first', 'all'] as const) {
        const w = await travel(dialect, tripsApp({ lists }));
        try {
          await w.put('plans', [{ name: 'Coast' }]);
          await w.put('plan_days', plainDays(1, 2));
          await w.put('plan_parts', plainParts(1, 3));
          expect(await stored(w)).toEqual(lists === 'none' ? [] : lists === 'first' ? [ids(w, LISTS[0]!)] : [{ lists: LISTS.map((list) => ids(w, list)) }]);
          expect((await w.make('owner', 'trips', { name: 'May', plan_id: 1 })).statusCode).toBe(201);
          expect([await w.count('trip_days'), await w.count('trip_parts')]).toEqual(lists === 'none' ? [0, 0] : lists === 'first' ? [2, 0] : [2, 3]);
        } finally {
          await w.close();
        }
      }
    }, 240_000);
  });
}
