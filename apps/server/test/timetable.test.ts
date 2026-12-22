// SPDX-License-Identifier: MIT
/**
 * CLASSES MADE FROM A WEEKLY TIMETABLE (`table.timetable`), on SQLite,
 * Postgres and MySQL: made so many weeks ahead on the venue's clock, moved
 * with their slot through the ordinary guards, left alone where somebody
 * changed them, never deleted while somebody is in them, never brought back
 * once cancelled; a class that cannot be made is written down and tried again;
 * the moments booking opens and closes are worked out on every class.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { dayPlus, weekdayOf } from '../src/crud/moments.js';
import { venueClock, wallTimeToInstant } from '../src/crud/venue-time.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { keepInStep, runTimetables, type TimetableDeps } from '../src/timetable/run.js';
import { studio, type Studio } from './timetable-world.helpers.js';
import { LEGS, said } from './whole-server.helpers.js';

// The release that first reads the word.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

const ZONE = 'Europe/Berlin';
const today = venueClock(new Date(), ZONE).day;
/** A day the tests' slots stand for: two days from now, so every week ahead has one to come. */
const D = dayPlus(today, 2);
const wall = (day: string, time: string): string => wallTimeToInstant(`${day} ${time}`, ZONE)!.toISOString();
const hours = (iso: string, n: number): string => new Date(Date.parse(iso) + n * 3_600_000).toISOString();
const DAYS = [0, 7, 14].map((n) => dayPlus(D, n));

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a weekly timetable [${dialect}]`, () => {
    let s: Studio;
    let deps: TimetableDeps;
    const slot = (values: Record<string, unknown> = {}, who?: string) => s.add('slots', { kind_id: 1, room_id: 1, teacher_id: 1, weekday: weekdayOf(D), starts: '18:00', minutes: 50, places: 10, ...values }, who);
    const change = async (ref: string, key: unknown, values: Record<string, unknown>, who = 'owner') => {
      const reply = await s.change(who, ref, key, values);
      expect(reply.statusCode, reply.body).toBe(200);
      await s.jobs();
    };
    const starts = async (of: unknown) => (await s.classes(of)).map((one) => [one.day, one.start, one.state]);
    const planned = (days: readonly string[], time: string) => days.map((day) => [day, wall(day, time), 'planned']);
    const book = async (classId: number, who: string): Promise<number> => Number((await s.add('bookings', { class_id: classId, who, state: 'booked' }))['id']);
    const preview = async (who: string, ref: 'slots' | 'closures', key: unknown, values: Record<string, unknown>) => {
      const reply = await s.send(who, 'POST', `/api/v1/data/${s.connectionId}/${s.t(ref)}/${key === null ? '' : `${String(key)}/`}dry-run`, { values });
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { timetable?: { rows: { id: number | null; what: string; day: string | null; start: string; held: number; because?: string; resource?: string; byHand?: string[]; from?: { start: string } }[]; counts: Record<string, number>; elsewhere: number } }).timetable!;
    };

    beforeAll(async () => {
      s = await studio(dialect);
      deps = { meta: s.meta, manager: s.manager, writes: createWriteService(writeStores(s.meta)), viewFor: createPublicViews(s.meta).viewFor };
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('makes one class a week, three weeks ahead, with its rules worked out; a second run does nothing', async () => {
      const one = await slot({ kind_id: 2, room_id: 2, teacher_id: 3 });
      await s.jobs();
      const made = await s.classes(one['id']);
      expect(made.map((row) => row.day)).toEqual(DAYS);
      const first = made[0]!;
      const start = wall(D, '18:00');
      expect(first).toMatchObject({ start, end: hours(start, 50 / 60), state: 'planned', room: 2, teacher: 3, usual: 3, places: 10, online: 8, kind: 2, title: 'Barre', listOn: true, booked: 0 });
      expect(first).toMatchObject({ opens: wall(dayPlus(D, -14), '18:00'), members: hours(wall(dayPlus(D, -14), '18:00'), -24), cancel: hours(start, -12), list: hours(start, -2) });
      expect(await runTimetables(deps, s.connectionId)).toEqual({ made: 0, changed: 0, removed: 0, refused: 0, again: false });
      expect(await s.classes(one['id'])).toEqual(made);
      await change('slots', one['id'], { active: false });
      expect(await s.classes(one['id'])).toEqual([]);
    });

    it('moves its classes with the slot, booked ones too, and leaves what was changed by hand', async () => {
      const one = await slot();
      await s.jobs();
      const [a, b, c] = (await s.classes(one['id'])) as [never, never, never] as { id: number }[];
      const booking = await book(a!.id, 'Lena');
      // By hand: another room for the second, a stand-in for the third (which is no change of its time).
      await change('classes', b!.id, { room_id: 2 });
      await change('classes', c!.id, { teacher_id: 2 });
      const seen = await preview('mia', 'slots', one['id'], { starts: '18:30', room_id: 1, teacher_id: 3, places: 12 });
      expect(seen.counts).toMatchObject({ made: 0, moved: 3, removed: 0, refused: 0, held: 1 });
      expect(seen.rows[0]).toMatchObject({ id: a!.id, what: 'moved', start: wall(D, '18:30'), held: 1, from: { start: wall(D, '18:00') } });
      expect(seen.rows[1]!.byHand).toEqual(['room_by_hand']);
      expect(await starts(one['id'])).toEqual(planned(DAYS, '18:00'));

      await change('slots', one['id'], { starts: '18:30', teacher_id: 3, places: 12 });
      expect(await starts(one['id'])).toEqual(planned(DAYS, '18:30'));
      const after = await s.classes(one['id']);
      expect(after.map((row) => [row.room, row.teacher, row.usual, row.places])).toEqual([[1, 3, 3, 12], [2, 3, 3, 12], [1, 2, 3, 12]]);
      const followed = (await s.rows(`SELECT * FROM ${s.real('bookings')} WHERE id = ${String(booking)}`))[0]!;
      expect(new Date(followed['starts_at'] as string).toISOString()).toBe(wall(D, '18:30'));
      expect(new Date(followed['cancel_until'] as string).toISOString()).toBe(after[0]!.cancel);

      // The mark cleared: the slot has the room back.
      await change('classes', b!.id, { room_by_hand: false });
      expect((await s.classes(one['id']))[1]!.room).toBe(1);
      // A time changed by hand stays; the rest of the row still follows.
      await change('classes', b!.id, { starts_at: wall(DAYS[1]!, '20:00'), ends_at: wall(DAYS[1]!, '21:00') });
      await change('slots', one['id'], { starts: '17:00', places: 9 });
      const again = await s.classes(one['id']);
      expect(again.map((row) => [row.start, row.places])).toEqual([[wall(DAYS[0]!, '17:00'), 9], [wall(DAYS[1]!, '20:00'), 9], [wall(DAYS[2]!, '17:00'), 9]]);
      await change('bookings', booking, { state: 'cancelled' });
      await change('slots', one['id'], { active: false });
      // Nobody is in them: they go, bar the one a taken-back booking still names, which is cancelled.
      expect((await s.classes(one['id'])).map((row) => [row.id, row.state])).toEqual([[a!.id, 'cancelled']]);
    });

    it('writes down a class it cannot move or make, keeps the rest, and tries again when the way is free', async () => {
      const mine = await s.add('classes', { kind_id: 1, room_id: 2, teacher_id: 1, starts_at: wall(DAYS[1]!, '09:00'), ends_at: wall(DAYS[1]!, '10:00'), places: 1 });
      const one = await slot({ starts: '07:00' });
      await s.jobs();
      expect(await starts(one['id'])).toEqual(planned(DAYS, '07:00'));
      const seen = await preview('mia', 'slots', one['id'], { starts: '09:30' });
      expect(seen.counts).toMatchObject({ moved: 2, refused: 1 });
      expect(seen.rows.find((row) => row.what === 'refused')).toMatchObject({ day: DAYS[1], resource: 'teacher_id' });

      await change('slots', one['id'], { starts: '09:30', places: 8 });
      const rows = await s.classes(one['id']);
      expect(rows.map((row) => [row.day, row.start, row.places])).toEqual([[DAYS[0], wall(DAYS[0]!, '09:30'), 8], [DAYS[1], wall(DAYS[1]!, '07:00'), 8], [DAYS[2], wall(DAYS[2]!, '09:30'), 8]]);
      expect(await s.refusals(one['id'])).toEqual([{ day: DAYS[1], reason: 'teacher', detail: 'Reformer · 09:00–10:00', seen: false }]);
      // A new slot in a taken room: not made that week, and said why.
      const other = await slot({ starts: '09:00', room_id: 2, teacher_id: 2 });
      await s.jobs();
      expect((await s.classes(other['id'])).map((row) => row.day)).toEqual([DAYS[0], DAYS[2]]);
      expect(await s.refusals(other['id'])).toEqual([{ day: DAYS[1], reason: 'room', detail: 'Reformer · 09:00–10:00', seen: false }]);
      // The class in the way is cancelled: both are put right, and the notes go.
      await change('classes', mine['id'], { state: 'cancelled' });
      expect((await s.classes(one['id'])).map((row) => row.start)).toEqual(DAYS.map((day) => wall(day, '09:30')));
      expect((await s.classes(other['id'])).map((row) => row.day)).toEqual(DAYS);
      expect([...(await s.refusals(one['id'])), ...(await s.refusals(other['id']))]).toEqual([]);
      await change('slots', one['id'], { active: false });
      await change('slots', other['id'], { active: false });
    });

    it('moves empty classes to a new weekday, keeps one somebody is in, and gives no week a second class', async () => {
      const one = await slot({ starts: '11:00' });
      await s.jobs();
      const rows = await s.classes(one['id']);
      const booking = await book(rows[1]!.id, 'Tim');
      const next = weekdayOf(D) === 'sun' ? -1 : 1;
      const seen = await preview('owner', 'slots', one['id'], { weekday: weekdayOf(dayPlus(D, next)) });
      expect(seen.rows.find((row) => row.id === rows[1]!.id)).toMatchObject({ what: 'kept', because: 'held', held: 1 });
      await change('slots', one['id'], { weekday: weekdayOf(dayPlus(D, next)) });
      const moved = await s.classes(one['id']);
      const want = [dayPlus(DAYS[0]!, next), DAYS[1]!, dayPlus(DAYS[2]!, next)];
      expect(moved.filter((row) => row.day! <= want[2]!).map((row) => [row.id, row.day, row.start])).toEqual(want.map((day, n) => [rows[n]!.id, day, wall(day, '11:00')]));
      // The person takes the booking back: the class follows the slot at last.
      await change('bookings', booking, { state: 'cancelled' });
      expect((await s.classes(one['id']))[1]).toMatchObject({ id: rows[1]!.id, day: dayPlus(DAYS[1]!, next) });
      await change('slots', one['id'], { active: false });
    });

    it('takes a kept class away as its last person leaves, and asks for nothing while somebody is in it', async () => {
      const one = await slot({ starts: '20:00' });
      await s.jobs();
      const rows = await s.classes(one['id']);
      const [first, second] = [await book(rows[1]!.id, 'Eva'), await book(rows[1]!.id, 'Finn')];
      await change('slots', one['id'], { active: false });
      expect((await s.classes(one['id'])).map((row) => row.id)).toEqual([rows[1]!.id]);
      const queued = async () => (await s.meta.db.selectFrom('adminium_jobs').select('id').where('kind', '=', 'app.timetable').where('status', '=', 'pending').execute()).length;
      expect((await s.change('owner', 'bookings', first, { state: 'cancelled' })).statusCode).toBe(200);
      expect(await queued()).toBe(0);
      expect((await s.change('owner', 'bookings', second, { state: 'cancelled' })).statusCode).toBe(200);
      expect(await queued()).toBe(1);
      await s.jobs();
      expect((await s.classes(one['id'])).map((row) => [row.id, row.state])).toEqual([[rows[1]!.id, 'cancelled']]);
    });

    it('never brings a cancelled class back, under its own day or another', async () => {
      const one = await slot({ starts: '12:00' });
      await s.jobs();
      const rows = await s.classes(one['id']);
      await change('classes', rows[1]!.id, { state: 'cancelled' });
      await change('slots', one['id'], { starts: '12:15' });
      const next = weekdayOf(D) === 'sun' ? -1 : 1;
      await change('slots', one['id'], { weekday: weekdayOf(dayPlus(D, next)) });
      const week = (await s.classes(one['id'])).filter((row) => row.day! >= dayPlus(DAYS[1]!, -1) && row.day! <= dayPlus(DAYS[1]!, 1));
      expect(week.map((row) => [row.id, row.day, row.start, row.state])).toEqual([[rows[1]!.id, DAYS[1], wall(DAYS[1]!, '12:00'), 'cancelled']]);
      // Off and on again: the empty ones come back, the cancelled one does not.
      await change('slots', one['id'], { active: false });
      await change('slots', one['id'], { active: true, weekday: weekdayOf(D) });
      expect((await s.classes(one['id'])).map((row) => [row.day, row.state])).toEqual([[DAYS[0], 'planned'], [DAYS[1], 'cancelled'], [DAYS[2], 'planned']]);
      await change('slots', one['id'], { active: false });
    });

    it('makes none on a closed day, takes empty ones away, keeps one somebody is in, and makes them again when it opens', async () => {
      const north = await slot({ starts: '13:00' });
      const south = await slot({ starts: '13:00', room_id: 3, teacher_id: 2 });
      await s.jobs();
      const rows = await s.classes(north['id']);
      await book(rows[2]!.id, 'Ada');
      const byHand = await s.add('classes', { kind_id: 1, room_id: 2, teacher_id: 3, starts_at: wall(DAYS[1]!, '15:00'), ends_at: wall(DAYS[1]!, '16:00'), places: 1 });
      const values = { place_id: 1, from_on: DAYS[1], to_on: DAYS[2], reason: 'Paint' };
      const seen = await preview('mia', 'closures', null, values);
      expect(seen.rows.map((row) => [row.id, row.what, row.because ?? null, row.held])).toEqual([[rows[1]!.id, 'removed', null, 0], [byHand['id'], 'kept', 'made-by-hand', 0], [rows[2]!.id, 'kept', 'held', 1]]);
      const closure = await s.add('closures', values, 'mia');
      await s.jobs();
      expect((await s.classes(north['id'])).map((row) => row.day)).toEqual([DAYS[0], DAYS[2]]);
      expect((await s.classes(south['id'])).map((row) => row.day)).toEqual(DAYS);
      // Everywhere now: the other place closes too.
      await change('closures', closure['id'], { place_id: null });
      expect((await s.classes(south['id'])).map((row) => row.day)).toEqual([DAYS[0]]);
      await change('closures', closure['id'], { active: false });
      expect((await s.classes(north['id'])).map((row) => row.day)).toEqual(DAYS);
      expect((await s.classes(south['id'])).map((row) => row.day)).toEqual(DAYS);
      for (const one of [north, south]) await change('slots', one['id'], { active: false });
      await change('classes', byHand['id'], { state: 'cancelled' });
      await change('classes', rows[2]!.id, { state: 'cancelled' });
    });

    it('works the rules out from the nearest level, again when one changes, and never earlier for whoever is in', async () => {
      const one = await slot({ starts: '14:00' });
      await s.jobs();
      const rows = await s.classes(one['id']);
      const booking = await book(rows[2]!.id, 'Ben');
      await change('places', 1, { cancel_hours: 24 });
      let now = await s.classes(one['id']);
      expect(now.map((row) => row.cancel)).toEqual([hours(rows[0]!.start, -24), hours(rows[1]!.start, -24), hours(rows[2]!.start, -12)]);
      // The kind of class is nearer than the place; a later moment reaches everybody.
      await change('kinds', 1, { cancel_hours: 6, list_hours: 1, list_on: false });
      now = await s.classes(one['id']);
      expect(now.map((row) => row.cancel)).toEqual(rows.map((row) => hours(row.start, -6)));
      expect(now.map((row) => [row.list, row.listOn])).toEqual(rows.map((row) => [hours(row.start, -1), false]));
      const told = (await s.rows(`SELECT cancel_until FROM ${s.real('bookings')} WHERE id = ${String(booking)}`))[0]!;
      expect(new Date(told['cancel_until'] as string).toISOString()).toBe(now[2]!.cancel);
      // A week let go at one moment: Sunday noon before the week of the class; members a day earlier.
      await change('settings', 1, { opening: 'weekly', release_day: 'sun', release_time: '12:00', fee: 8 });
      now = await s.classes(one['id']);
      const sunday = (day: string) => dayPlus(day, -(((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) + 1));
      expect(now.map((row) => [row.opens, row.members, row.fee])).toEqual(rows.map((row) => [wall(sunday(row.day!), '12:00'), hours(wall(sunday(row.day!), '12:00'), -24), 8]));
      // Days of its own win over the week.
      await change('kinds', 1, { open_days: 5 });
      expect((await s.classes(one['id'])).map((row) => row.opens)).toEqual(rows.map((row) => wall(dayPlus(row.day!, -5), '14:00')));
      // A class made by hand has them at once, and what is typed there is not taken.
      const private_ = await s.add('classes', { kind_id: 2, room_id: 2, teacher_id: 2, starts_at: wall(DAYS[0]!, '15:00'), ends_at: wall(DAYS[0]!, '16:00'), places: 6, cancel_until: wall(DAYS[0]!, '15:00'), opens_at: wall(today, '00:00') });
      const row = (await s.classes(null)).find((c) => c.id === Number(private_['id']))!;
      expect(row).toMatchObject({ cancel: hours(row.start, -24), online: 4, opens: wall(sunday(DAYS[0]!), '12:00') });
      await change('settings', 1, { opening: 'rolling' });
      await change('kinds', 1, { cancel_hours: null, list_hours: null, open_days: null, list_on: true });
      await change('places', 1, { cancel_hours: null });
      await change('bookings', booking, { state: 'cancelled' });
      await change('classes', private_['id'], { state: 'cancelled' });
      await change('slots', one['id'], { active: false });
    });

    it('keeps a moved class free to cancel until it starts when its cut-off would be over', async () => {
      const one = await slot({ starts: '16:00' });
      await s.jobs();
      const first = (await s.classes(one['id']))[0]!;
      await book(first.id, 'Cem');
      await change('kinds', 1, { cancel_hours: 160 });
      expect((await s.classes(one['id']))[0]!.cancel).toBe(hours(first.start, -12));
      await change('slots', one['id'], { starts: '15:00' });
      const now = await s.classes(one['id']);
      expect(now[0]!.cancel).toBe(wall(D, '15:00'));
      expect(now[1]!.cancel).toBe(hours(wall(DAYS[1]!, '15:00'), -160));
      await change('kinds', 1, { cancel_hours: null });
      await change('classes', first.id, { state: 'cancelled' });
      await change('slots', one['id'], { active: false });
    });

    it('carries a pay rule given later, and its new figures, to the classes to come', async () => {
      const one = await slot({ starts: '19:00', teacher_id: 2 });
      await s.jobs();
      expect((await s.classes(one['id'])).map((row) => row.pay)).toEqual([null, null, null]);
      const rule = await s.add('pay_rules', { name: 'Flat', base: 35 });
      await change('teachers', 2, { pay_rule_id: rule['id'] });
      expect((await s.classes(one['id'])).map((row) => row.pay)).toEqual([35, 35, 35]);
      const rows = await s.classes(one['id']);
      await change('classes', rows[0]!.id, { state: 'taught' });
      await change('pay_rules', rule['id'], { base: 40 });
      expect((await s.classes(one['id'])).map((row) => row.pay)).toEqual([35, 40, 40]);
      await change('teachers', 2, { pay_rule_id: null });
      expect((await s.classes(one['id'])).map((row) => row.pay)).toEqual([35, null, null]);
      await change('slots', one['id'], { active: false });
    });

    it('leaves the classes before the day a change holds from', async () => {
      const one = await slot({ starts: '08:00' });
      await s.jobs();
      await change('slots', one['id'], { starts: '08:30', changes_from: DAYS[1] });
      expect((await s.classes(one['id'])).map((row) => row.start)).toEqual([wall(DAYS[0]!, '08:00'), wall(DAYS[1]!, '08:30'), wall(DAYS[2]!, '08:30')]);
      await change('slots', one['id'], { active: false, changes_from: null });
      expect(await s.classes(one['id'])).toEqual([]);
    });

    it('holds a manager to their own place, in the save and in what is shown before it', async () => {
      const south = await slot({ starts: '10:00', room_id: 3, teacher_id: 2 });
      const north = await slot({ starts: '10:00' }, 'mia');
      await s.jobs();
      expect(said(await s.change('mia', 'slots', south['id'], { starts: '10:30' }))).not.toBe('ok');
      expect(said(await s.send('mia', 'POST', `/api/v1/data/${s.connectionId}/${s.t('slots')}/${String(south['id'])}/dry-run`, { values: { starts: '10:30' } }))).not.toBe('ok');
      // Her own slot, taken to a room of the other place.
      expect(said(await s.change('mia', 'slots', north['id'], { room_id: 3 }))).not.toBe('ok');
      await s.jobs();
      expect((await s.classes(north['id'])).every((row) => row.room === 1)).toBe(true);
      expect((await s.classes(south['id'])).every((row) => row.start.endsWith(wall(D, '10:00').slice(16)))).toBe(true);
      // A day closed everywhere shows her her own place's classes, and that there are others.
      const seen = await preview('mia', 'closures', null, { from_on: DAYS[0], to_on: DAYS[0], reason: 'Holiday' });
      expect(seen.rows.map((row) => row.what)).toEqual(['removed']);
      expect(seen.elsewhere).toBe(1);
      // What is in the way at the other place is not told by name.
      await change('slots', north['id'], { teacher_id: 2 });
      expect((await s.refusals(north['id'])).map((row) => [row.reason, row.detail])).toEqual(DAYS.map(() => ['teacher', null]));
      for (const one of [north, south]) await change('slots', one['id'], { active: false });
      expect(await s.refusals(north['id'])).toEqual([]);
    });

    it('lets what a person does between the look and the write stand', async () => {
      const one = await slot({ starts: '05:00' });
      await s.jobs();
      const [a, b] = (await s.classes(one['id'])).map((row) => ({ id: row.id })) as [{ id: number }, { id: number }];
      const plain = deps.writes;
      const once = new Set<string>();
      const between = async (key: number, act: () => Promise<unknown>) => {
        if (once.has(String(key))) return;
        once.add(String(key));
        await act();
      };
      const writes = Object.assign(Object.create(plain) as typeof plain, {
        // Somebody books the class the slot's end is about to take away.
        delete: async (input: Parameters<typeof plain.delete>[0]) => {
          if (Number(input.pk['id']) === a.id) await between(a.id, () => book(a.id, 'Quick'));
          return plain.delete(input);
        },
        // Somebody moves the class the slot is about to move.
        update: async (input: Parameters<typeof plain.update>[0]) => {
          if (Number(input.pk['id']) === b.id) await between(b.id, () => s.change('owner', 'classes', b.id, { starts_at: wall(DAYS[1]!, '04:00') }));
          return plain.update(input);
        },
      });
      expect(said(await s.change('owner', 'slots', one['id'], { starts: '05:30' }))).toBe('ok');
      expect((await runTimetables({ ...deps, writes }, s.connectionId)).again).toBe(true);
      expect((await s.classes(one['id'])).map((row) => row.start)).toEqual([wall(DAYS[0]!, '05:30'), wall(DAYS[1]!, '04:00'), wall(DAYS[2]!, '05:30')]);
      expect(said(await s.change('owner', 'slots', one['id'], { active: false }))).toBe('ok');
      expect((await runTimetables({ ...deps, writes }, s.connectionId)).again).toBe(true);
      expect((await s.classes(one['id'])).map((row) => [row.id, row.booked, row.state])).toEqual([[a.id, 1, 'planned']]);
      await s.jobs();
      await change('classes', a.id, { state: 'cancelled' });
    });

    it('makes each class once when two servers run at the same time, and ends as the last save says', async () => {
      const one = await slot({ starts: '06:00' });
      const other: TimetableDeps = { ...deps, writes: createWriteService(writeStores(s.meta)) };
      const settled = await Promise.allSettled([keepInStep(deps, s.connectionId), keepInStep(other, s.connectionId), s.change('owner', 'slots', one['id'], { starts: '06:20' }), keepInStep(deps, s.connectionId)]);
      expect(settled.filter((r) => r.status === 'rejected')).toEqual([]);
      await s.jobs();
      expect(await starts(one['id'])).toEqual(planned(DAYS, '06:20'));
      expect(await s.refusals(one['id'])).toEqual([]);
      await change('slots', one['id'], { active: false });
      expect(await s.classes(one['id'])).toEqual([]);
    });
  });

  describe.skipIf(!available)(`a timetable across a clock change [${dialect}]`, () => {
    let s: Studio;
    let deps: TimetableDeps;
    beforeAll(async () => {
      s = await studio(dialect);
      deps = { meta: s.meta, manager: s.manager, writes: createWriteService(writeStores(s.meta)), viewFor: createPublicViews(s.meta).viewFor };
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('keeps six in the evening six in the evening, and gives a time that is skipped or doubled one class', async () => {
      const evening = await s.add('slots', { kind_id: 1, room_id: 1, teacher_id: 1, weekday: 'sun', starts: '18:00', minutes: 50, places: 10 });
      const night = await s.add('slots', { kind_id: 1, room_id: 2, teacher_id: 2, weekday: 'sun', starts: '02:30', minutes: 90, places: 10 });
      const late = await s.add('slots', { kind_id: 1, room_id: 3, teacher_id: 3, weekday: 'sat', starts: '23:30', minutes: 50, places: 10 });
      await runTimetables(deps, s.connectionId, new Date('2027-03-18T09:00:00Z'));
      const spring = ['2027-03-21', '2027-03-28', '2027-04-04'];
      expect((await s.classes(evening['id'])).map((row) => [row.day, row.start])).toEqual([[spring[0], '2027-03-21T17:00:00.000Z'], [spring[1], '2027-03-28T16:00:00.000Z'], [spring[2], '2027-04-04T16:00:00.000Z']]);
      // 28 March has no half past two: the hour after, for its whole length.
      expect((await s.classes(night['id'])).map((row) => [row.day, row.start, row.end])[1]).toEqual(['2027-03-28', '2027-03-28T01:30:00.000Z', '2027-03-28T03:00:00.000Z']);
      // Over midnight it stands for the day it starts on.
      expect((await s.classes(late['id']))[0]).toMatchObject({ day: '2027-03-20', start: '2027-03-20T22:30:00.000Z', end: '2027-03-20T23:20:00.000Z' });
      expect((await s.classes(evening['id']))[2]!.opens).toBe('2027-03-21T17:00:00.000Z');
      expect(await runTimetables(deps, s.connectionId, new Date('2027-03-18T10:00:00Z'))).toMatchObject({ made: 0, changed: 0, removed: 0 });
      // 31 October passes half past two twice: the first.
      expect(await runTimetables(deps, s.connectionId, new Date('2027-10-20T09:00:00Z'))).toMatchObject({ refused: 0, again: false });
      const autumn = (await s.classes(night['id'])).filter((row) => row.day === '2027-10-31');
      expect(autumn.map((row) => [row.start, row.end])).toEqual([['2027-10-31T00:30:00.000Z', '2027-10-31T02:00:00.000Z']]);
    });
  });
}
