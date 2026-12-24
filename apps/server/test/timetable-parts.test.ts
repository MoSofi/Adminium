// SPDX-License-Identifier: MIT
/**
 * A ROW THAT TAKES TIME AND IS MADE FROM A TEMPLATE, on SQLite, Postgres and MySQL: a class with a teacher and a room,
 * whose template gives it its parts. The weekly timetable makes it, and so do the desk, a create with a retry key and a
 * file; each is judged under the day's lock like any class, and one refused leaves neither a class nor a part.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { dayPlus, weekdayOf } from '../src/crud/moments.js';
import { venueClock, wallTimeToInstant } from '../src/crud/venue-time.js';
import { studio, type Studio } from './timetable-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.16' }));

const ZONE = 'Europe/Berlin';
const D = dayPlus(venueClock(new Date(), ZONE).day, 2);
const DAYS = [0, 7, 14].map((n) => dayPlus(D, n));
const wall = (day: string, time: string): string => wallTimeToInstant(`${day} ${time}`, ZONE)!.toISOString();
const id = { ref: 'id', type: 'int', role: 'pk' };
const PARTS = ['Check the mats', 'Take the names', 'Lock up'];

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a class made from a template [${dialect}]`, () => {
    let s: Studio;
    let far = 20;
    const partsOf = async (one: unknown) => (await s.rows(`SELECT title FROM ${s.real('class_parts')} WHERE class_id = ${String(one)} ORDER BY id`)).map((row) => String(row['title']));
    const counted = async () => Promise.all(['classes', 'class_parts'].map(async (ref) => Number((await s.rows(`SELECT count(*) AS n FROM ${s.real(ref)}`))[0]!['n'])));
    const slot = (values: Record<string, unknown> = {}) => s.add('slots', { kind_id: 1, room_id: 1, teacher_id: 1, template_id: 1, weekday: weekdayOf(D), starts: '18:00', minutes: 50, places: 10, ...values });
    /** A class by hand, on a day of its own unless one is named. */
    const values = (more: Record<string, unknown> = {}) => {
      const day = dayPlus(D, (far += 1));
      return { kind_id: 1, room_id: 1, teacher_id: 1, template_id: 1, starts_at: wall(day, '09:00'), ends_at: wall(day, '10:00'), places: 5, ...more };
    };
    const post = (body: Record<string, unknown>) => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('classes')}`, body);

    beforeAll(async () => {
      s = await studio(dialect, (tables, add) => {
        const link = { ref: 'template_id', type: 'fk', references: 'part_templates', nullable: true };
        add({ ref: 'part_templates', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }] });
        add({ ref: 'template_parts', columns: [id, { ref: 'template_id', type: 'fk', references: 'part_templates' }, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'kind', type: 'text', maxLength: 10, nullable: true }] });
        add({ ref: 'class_parts', columns: [id, { ref: 'class_id', type: 'fk', references: 'classes' }, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'kind', type: 'enum', enum: ['do', 'read'], nullable: true }] });
        (tables['slots']!['columns'] as unknown[]).push(link);
        const classes = tables['classes']!;
        (classes['columns'] as unknown[]).push(link, { ref: 'retry_key', type: 'text', maxLength: 64, nullable: true, unique: true, rules: { retryKey: true } });
        classes['fromTemplate'] = { column: 'template_id', tasks: 'template_parts', children: 'class_parts', copy: ['title', 'kind'] };
        const timetable = classes['timetable'] as { carries: { byHand: string; columns: unknown[]; kept?: boolean }[] };
        classes['timetable'] = { ...timetable, carries: timetable.carries.map((group) => (group.byHand === 'kind_by_hand' ? { ...group, columns: [...group.columns, { column: 'template_id', from: 'template_id' }] } : group)) };
      });
      await s.add('part_templates', { name: 'Open and close' });
      for (const title of PARTS) await s.add('template_parts', { template_id: 1, title });
      await s.add('part_templates', { name: 'Refused' });
      await s.add('template_parts', { template_id: 2, title: 'Of a kind no part takes', kind: 'dance' });
      await s.add('part_templates', { name: 'Empty' });
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('the timetable makes each class with its teacher, its room and its parts, once', async () => {
      const one = await slot();
      await s.jobs();
      const made = await s.classes(one['id']);
      expect(await s.refusals(one['id'])).toEqual([]);
      expect(made.map((row) => [row.day, row.teacher, row.room])).toEqual(DAYS.map((day) => [day, 1, 1]));
      for (const row of made) expect(await partsOf(row.id)).toEqual(PARTS);
      const before = await counted();
      await s.jobs();
      expect(await counted()).toEqual(before);
    });

    it('one whose teacher or room is taken is not made, says which, and leaves no part', async () => {
      const before = await counted();
      const teacher = await slot({ starts: '18:30', room_id: 2 });
      const room = await slot({ starts: '18:30', teacher_id: 2 });
      await s.jobs();
      for (const [of, reason] of [[teacher, 'teacher'], [room, 'room']] as const) {
        expect(await s.classes(of['id'])).toEqual([]);
        expect((await s.refusals(of['id'])).map((one) => [one.day, one.reason])).toEqual(DAYS.map((day) => [day, reason]));
      }
      expect(await counted()).toEqual(before);
    });

    it('a part its table refuses takes the class back, and the teacher stays free', async () => {
      const before = await counted();
      const mine = values({ template_id: 2 });
      expect((await post({ values: mine })).statusCode).toBe(422);
      expect(await counted()).toEqual(before);
      expect((await post({ values: { ...mine, template_id: 1 } })).statusCode).toBe(201);
    });

    it('the desk makes one, alone or with a retry key, with a template of no parts too', async () => {
      const alone = await post({ values: values() });
      expect(alone.statusCode, alone.body).toBe(201);
      expect(await partsOf((alone.json() as { data: { id: number } }).data.id)).toEqual(PARTS);
      const empty = await post({ values: values({ template_id: 3 }) });
      expect(empty.statusCode, empty.body).toBe(201);
      const keyed = { values: values(), clientKey: `parts-${dialect}-0123456789abcdef` };
      const first = await post(keyed);
      expect(first.statusCode, first.body).toBe(201);
      const again = await post(keyed);
      expect(again.statusCode, again.body).toBeLessThan(300);
      const key = (first.json() as { data: { id: number } }).data.id;
      expect((again.json() as { data: { id: number } }).data.id).toBe(key);
      expect(await partsOf(key)).toEqual(PARTS);
    });

    it('two at once for one teacher: one is made, with its parts, and the other is refused', async () => {
      const before = await counted();
      const mine = values();
      const replies = await Promise.all([post({ values: mine }), post({ values: { ...mine, room_id: 2 } })]);
      expect(replies.map((one) => one.statusCode).sort(), replies.map((one) => one.body).join('\n')).toEqual([201, 409]);
      expect(await counted()).toEqual([before[0]! + 1, before[1]! + PARTS.length]);
    });

    it('a file brings one in with its parts', async () => {
      const cookie = s.cookie['owner']!;
      const { starts_at, ends_at } = values();
      const columns = ['id', 'kind_id', 'room_id', 'teacher_id', 'template_id', 'starts_at', 'ends_at', 'places'];
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=classes.csv', headers: { cookie, 'content-type': 'text/csv' }, payload: `${columns.join(',')}\n900,1,1,1,1,${starts_at},${ends_at},5\n` });
      expect(up.statusCode, up.body).toBeLessThan(300);
      const made = await s.app.inject({ method: 'POST', url: '/api/v1/imports', headers: { cookie }, payload: { fileId: (up.json() as { data: { fileId: string } }).data.fileId, connectionId: s.connectionId, table: s.t('classes'), mapping: { columns: columns.map((one) => ({ from: one, to: one })) }, options: { mode: 'insert' } } });
      expect(made.statusCode, made.body).toBeLessThan(300);
      const run = await s.app.inject({ method: 'POST', url: `/api/v1/imports/${(made.json() as { data: { import: { id: string } } }).data.import.id}/run`, headers: { cookie } });
      expect(run.statusCode, run.body).toBeLessThan(300);
      await s.jobs();
      expect(await partsOf(900)).toEqual(PARTS);
    });
  });
}
