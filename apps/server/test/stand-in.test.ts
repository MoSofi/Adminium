// SPDX-License-Identifier: MIT
/**
 * A STAND-IN (`belongs[].standIn`), as each role, on SQLite, Postgres and
 * MySQL: the front desk and the manager of a class's place put another teacher
 * of that place on it; a desk of another place does not, a teacher neither
 * gives a class away nor takes one — whatever role they hold elsewhere — and
 * nobody puts somebody there who does not teach there. The audit log keeps who
 * did it. Without the word, everything is as it was.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { dayPlus } from '../src/crud/moments.js';
import { venueClock, wallTimeToInstant } from '../src/crud/venue-time.js';
import { ANSWERS, DAY as ONE_DAY, studioWorld, type StudioWorld } from './special-world.helpers.js';
import { studio, type Studio } from './timetable-world.helpers.js';
import { LEGS, type Reply } from './whole-server.helpers.js';

// The release that first reads the word.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

const DAY = dayPlus(venueClock(new Date(), 'Europe/Berlin').day, 3);
const at = (time: string): string => wallTimeToInstant(`${DAY} ${time}`, 'Europe/Berlin')!.toISOString();
/** Teachers: 1 Anna and 2 Ole at North, 3 Tim at South; Ole has no account. */
const [ANNA, OLE, TIM] = [1, 2, 3];
const PEOPLE = {
  des: ['desk'], // the front desk of North
  cora: ['desk'], // …of South
  anna: ['teacher'], // teaches at North, and is nothing else
  tim: ['teacher', 'desk'], // teaches at South and at North, and sits at South's desk
};

const why = (reply: Reply): string => {
  if (reply.statusCode < 300) return 'ok';
  const error = (JSON.parse(reply.body) as { error: { code: string; details?: { reason?: string } } }).error;
  return `${String(reply.statusCode)} ${error.details?.reason ?? error.code}`;
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a stand-in on a class [${dialect}]`, () => {
    let s: Studio;
    let hour = 6;
    /** A class of its own hour, so none is in the way of another. */
    const lesson = async (teacher: number | null, room = 1): Promise<{ id: number }> => {
      hour += 1;
      const time = String(hour).padStart(2, '0');
      return { id: Number((await s.add('classes', { kind_id: 1, room_id: room, teacher_id: teacher, starts_at: at(`${time}:00`), ends_at: at(`${time}:50`), places: 5 }))['id']) };
    };
    const put = async (who: string, id: number, teacher: number | null, more: Record<string, unknown> = {}) => why(await s.change(who, 'classes', id, { teacher_id: teacher, ...more }));
    const teacherOf = async (id: number) => Number((await s.rows(`SELECT teacher_id FROM ${s.real('classes')} WHERE id = ${String(id)}`))[0]!['teacher_id']);

    beforeAll(async () => {
      s = await studio(dialect, undefined, PEOPLE);
      await s.add('place_staff', { place_id: 1, user_id: s.ids['des'] });
      for (const who of ['cora', 'tim']) await s.add('place_staff', { place_id: 2, user_id: s.ids[who] });
      for (const [teacher, who] of [[ANNA, 'anna'], [TIM, 'tim']] as const) await s.change('owner', 'teachers', teacher, { user_id: s.ids[who] });
      for (const [teacher_id, place_id] of [[ANNA, 1], [OLE, 1], [TIM, 2], [TIM, 1]] as const) await s.add('teacher_places', { teacher_id, place_id });
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('is put there by the front desk and the manager of the place, somebody with no account too, and the log keeps who did it', async () => {
      const one = await lesson(ANNA);
      expect(await put('des', one.id, OLE)).toBe('ok');
      expect(await teacherOf(one.id)).toBe(OLE);
      expect(await put('mia', one.id, TIM)).toBe('ok');
      expect(await put('mia', one.id, ANNA)).toBe('ok');
      const log = await s.meta.db.selectFrom('adminium_audit_log').select(['actorId', 'changes']).where('action', '=', 'record.update').where('entityTable', '=', s.t('classes')).orderBy('createdAt', 'desc').orderBy('id', 'desc').limit(3).execute();
      const kept = log.map((row) => [row.actorId, (typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes) as { before: Record<string, unknown>; after: Record<string, unknown> }] as const).map(([who, changes]) => [who, Number(changes.before['teacher_id']), Number(changes.after['teacher_id'])]);
      expect(kept).toEqual([[s.ids['mia'], TIM, ANNA], [s.ids['mia'], OLE, TIM], [s.ids['des'], ANNA, OLE]]);
      // A dry run says the same, and a class the desk makes may be somebody else's.
      const made = await s.make('des', 'classes', { kind_id: 1, room_id: 1, teacher_id: OLE, starts_at: at('05:00'), ends_at: at('05:50'), places: 1 });
      expect(why(made)).toBe('ok');
    });

    it('is nobody who does not teach at the place, where the class stands or where the save takes it', async () => {
      const south = await lesson(TIM, 3);
      expect(await put('cora', south.id, ANNA)).toBe('403 not-there');
      const north = await lesson(ANNA);
      expect(await put('des', north.id, 99)).toBe('403 not-there');
      // Taken to a room of the other place in the same save: judged there, where the desk is nobody.
      expect(await put('des', north.id, TIM, { room_id: 3 })).not.toBe('ok');
      expect(why(await s.make('des', 'classes', { kind_id: 1, room_id: 3, teacher_id: TIM, starts_at: at('04:00'), ends_at: at('04:50'), places: 1 }))).not.toBe('ok');
      expect(await teacherOf(north.id)).toBe(ANNA);
      expect(await teacherOf(south.id)).toBe(TIM);
    });

    it('is not put there by a desk of another place', async () => {
      const one = await lesson(ANNA);
      expect(await put('cora', one.id, OLE)).toMatch(/^40[34]/);
      expect(await teacherOf(one.id)).toBe(ANNA);
    });

    it('is never a teacher giving a class away or taking one, a teacher who sits at another place\'s desk neither', async () => {
      const annas = await lesson(ANNA);
      const oles = await lesson(OLE);
      expect(await put('anna', annas.id, OLE)).toBe('403 staff-column');
      expect(await put('anna', annas.id, null)).toBe('403 staff-column');
      expect(await put('anna', oles.id, ANNA)).toMatch(/^40[34]/);
      // Tim reaches his class at North as its teacher alone: his desk is South's.
      const tims = await lesson(TIM);
      expect(await put('tim', tims.id, OLE)).toBe('403 staff-column');
      expect(await put('tim', annas.id, TIM)).toMatch(/^40[34]/);
      // Listed at North with no role that puts a stand-in there: still a teacher.
      await s.add('place_staff', { place_id: 1, user_id: s.ids['anna'] });
      expect(await put('anna', oles.id, ANNA)).toBe('403 staff-column');
      expect(await put('anna', annas.id, OLE)).toBe('403 staff-column');
      expect([await teacherOf(annas.id), await teacherOf(oles.id), await teacherOf(tims.id)]).toEqual([ANNA, OLE, TIM]);
      // Everything else of their own class is still theirs to write.
      expect(why(await s.change('anna', 'classes', annas.id, { note: 'Bring a towel', teacher_id: ANNA }))).toBe('ok');
    });

    it('is not let in by a change of several classes at once', async () => {
      const one = await lesson(ANNA);
      const bulk = (who: string, teacher: number) => s.send(who, 'POST', `/api/v1/data/${s.connectionId}/${s.t('classes')}/bulk`, { action: 'update', ids: [String(one.id)], values: { teacher_id: teacher } });
      const passed = async (who: string) => {
        const reply = await bulk(who, OLE);
        return reply.statusCode < 300 && (JSON.parse(reply.body) as { results: { ok: boolean }[] }).results.some((row) => row.ok);
      };
      expect([await passed('cora'), await passed('anna')]).toEqual([false, false]);
      expect(await teacherOf(one.id)).toBe(ANNA);
    });
  });

  describe.skipIf(!available)(`the same class without the word [${dialect}]`, () => {
    let s: Studio;
    beforeAll(async () => {
      s = await studio(dialect, (tables) => delete ((tables['classes']!['belongs'] as Record<string, unknown>[])[1]!)['standIn'], { des: ['desk'] });
      await s.add('place_staff', { place_id: 1, user_id: s.ids['des'] });
      await s.change('owner', 'teachers', ANNA, { user_id: s.ids['mia'] });
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('takes another person from nobody who is limited to some rows', async () => {
      const made = await s.add('classes', { kind_id: 1, room_id: 1, teacher_id: ANNA, starts_at: at('08:00'), ends_at: at('08:50'), places: 5 });
      expect(why(await s.change('des', 'classes', made['id'], { teacher_id: OLE }))).toBe('403 staff-column');
      expect(why(await s.change('owner', 'classes', made['id'], { teacher_id: OLE }))).toBe('ok');
    });
  });

  /*
   * WHO READS HEALTH ANSWERS follows a class's instructor. So to put somebody
   * on a class is to open its members' answers to them, a manager who teaches
   * there putting themself on it too: allowed, and never without a line that
   * says who did it, beside the line of who read.
   */
  describe.skipIf(!available)(`a stand-in and the health answers of a class [${dialect}]`, () => {
    let w: StudioWorld;
    beforeAll(async () => {
      w = await studioWorld(dialect, {
        change: (manifest) => {
          const doc = manifest as { compatibility: Record<string, unknown>; requiredSchema: { tables: Record<string, unknown>[] }; roles: Record<string, unknown>[] };
          doc.compatibility['minAdminiumVersion'] = '0.4.9';
          const at = doc.requiredSchema.tables.findIndex((table) => table['ref'] === 'sessions');
          doc.requiredSchema.tables[at]!['belongs'] = [
            { through: { table: 'location_staff', link: 'location', on: 'location', user: 'user_id' } },
            { column: 'instructor_id', person: 'user_id', standIn: { roles: ['manager'], place: 'location', among: { table: 'instructor_places', link: 'instructor_id', place: 'location' } } },
          ];
          doc.requiredSchema.tables.splice(at, 0, { ref: 'instructor_places', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'instructor_id', type: 'fk', references: 'instructors' }, { ref: 'location', type: 'text', maxLength: 40 }] });
          doc.roles.find((role) => role['key'] === 'manager')!['limits'] = { sessions: { rows: { read: { reach: 'own' }, update: { reach: 'own' } } } };
          const instructor = doc.roles.find((role) => role['key'] === 'instructor') as { permissions: string[]; limits: Record<string, unknown> };
          instructor.permissions.push('table:@sessions:update');
          instructor.limits['sessions'] = { rows: { read: { reach: 'own' }, update: { reach: 'own' } } };
        },
      });
      // Anna and Max teach at Ottensen, Ivo elsewhere.
      await w.put('instructor_places', [{ id: 1, instructor_id: 1, location: 'Ottensen' }, { id: 2, instructor_id: 3, location: 'Ottensen' }, { id: 3, instructor_id: 2, location: 'Altona' }]);
      const soon = w.stamp(Date.now() + ONE_DAY / 24);
      await w.put('sessions', [{ id: 1, title: 'Class', location: 'Ottensen', instructor_id: 1, starts_at: soon }]);
      await w.put('bookings', [{ id: 1, session_id: 1, person_id: 1, state: 'booked', instructor_id: 1, starts_at: soon }]);
      const kept = await w.me('PUT', '/health', 'lena', ANSWERS);
      expect(kept.statusCode, kept.body).toBeLessThan(300);
    }, 240_000);
    afterAll(async () => {
      await w?.close();
    });

    const teach = (who: string, instructor: number) => w.as(who, 'PATCH', w.data('sessions', '/1'), { values: { instructor_id: instructor } });
    const opens = async (who: string) => (await w.as(who, 'GET', w.data('health_answers', `/${String((await w.rows('health_answers'))[0]!['id'])}`))).statusCode;

    it('opens to whoever is put there, and the log says who put them', async () => {
      expect([await opens('anna'), await opens('max'), await opens('ivo')]).toEqual([200, 404, 404]);
      // An instructor puts nobody there, themself neither; a manager nobody who does not teach at the place.
      expect((await teach('ivo', 2)).statusCode).toBeGreaterThanOrEqual(403);
      expect(why((await teach('anna', 3)) as Reply)).toBe('403 staff-column');
      expect(why((await teach('mia', 2)) as Reply)).toBe('403 not-there');
      expect([await opens('anna'), await opens('max'), await opens('ivo')]).toEqual([200, 404, 404]);
      // Max runs the place and teaches there: he may take the class, and is on record for it.
      expect(why((await teach('max', 3)) as Reply)).toBe('ok');
      expect([await opens('anna'), await opens('max')]).toEqual([404, 200]);
      const line = await w.h.meta.db.selectFrom('adminium_audit_log').select(['actorId', 'changes']).where('action', '=', 'record.update').where('entityTable', '=', w.id['sessions']!).orderBy('createdAt', 'desc').orderBy('id', 'desc').executeTakeFirstOrThrow();
      const changes = (typeof line.changes === 'string' ? JSON.parse(line.changes) : line.changes) as { before: Record<string, unknown>; after: Record<string, unknown> };
      expect([line.actorId, Number(changes.before['instructor_id']), Number(changes.after['instructor_id'])]).toEqual([w.staff['max']!.id, 1, 3]);
    });
  });
}
