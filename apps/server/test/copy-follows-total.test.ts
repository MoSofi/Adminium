// SPDX-License-Identifier: MIT
/**
 * A COPY THAT FOLLOWS A TOTAL, on SQLite, Postgres and MySQL, through an app
 * installed by the real installer: a course counts its lessons, and every
 * enrolment of it keeps that count, with what is worked out from it.
 *
 *  - A lesson added, moved, deleted, hidden: by a person whose role sees no
 *    enrolment, many at once, and from a file. The copies are in step in the
 *    same save, or nothing of it is kept.
 *  - A figure that moved under an enrolment is heard by the app's rules, as
 *    one its own total moves is; from a file nobody hears it.
 *  - Two saves at once end with every copy on the course's own count.
 *  - Thousands follow in one save, up to a limit, past which nothing moves.
 *  - An update that brings the copy fills the rows already there, and no rule
 *    takes that for something that happened.
 */
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { FOLLOW_CHUNK, FOLLOW_MAX } from '../src/crud/follow.js';
import { packageTarball } from './app-bundle-helpers.js';
import { refusing } from './gigs.helpers.js';
import { school } from './school-follow.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.34' }));

type Row = Record<string, unknown>;
const n = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

it('is an app Adminium takes', () => {
  const read = validateManifest(school());
  expect(read.ok ? [] : read.issues).toEqual([]);
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`copies that follow a total, on ${dialect}`, () => {
    let s: WholeServer;
    const enrolments = async (): Promise<(number | null)[][]> => (await s.rows('SELECT id, lessons_of, hours_of, lessons_done, complete FROM sch_enrolments ORDER BY id')).map((row) => ['id', 'lessons_of', 'hours_of', 'lessons_done', 'complete'].map((column) => n(row[column])));
    const of = async (): Promise<(number | null)[]> => (await enrolments()).map((row) => row[1]!);
    const stamped = async (): Promise<number[]> => (await s.rows('SELECT id FROM sch_enrolments WHERE completed_at IS NOT NULL ORDER BY id')).map((row) => Number(row['id']));
    const certificates = async (): Promise<number[]> => (await s.rows('SELECT enrolment_id FROM sch_certificates ORDER BY enrolment_id')).map((row) => Number(row['enrolment_id']));
    const url = (ref: string, rest = ''): string => `/api/v1/data/${s.connectionId}/${s.t(ref)}${rest}`;
    const bulk = (ref: string, body: Row) => s.send('owner', 'POST', url(ref, '/bulk'), body);
    const remove = (who: string, ref: string, key: number) => s.send(who, 'DELETE', url(ref, `/${String(key)}`));
    /** A CSV brought in: how it ended. */
    const broughtIn = async (ref: string, csv: string, options: Row = {}): Promise<Row> => {
      const uploaded = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=lines.csv', headers: { cookie: s.cookie['owner']!, 'content-type': 'text/csv' }, payload: csv });
      expect(uploaded.statusCode, uploaded.body).toBe(201);
      const columns = csv.split('\n')[0]!.split(',').map((name) => ({ from: name, to: name }));
      const made = await s.send('owner', 'POST', '/api/v1/imports', { fileId: (uploaded.json() as { data: { fileId: string } }).data.fileId, connectionId: s.connectionId, table: s.t(ref), mapping: { columns }, options: { skipInvalid: true, ...options } });
      expect(made.statusCode, made.body).toBe(201);
      const { id } = (made.json() as { data: { import: { id: string } } }).data.import;
      expect((await s.send('owner', 'POST', `/api/v1/imports/${id}/run`, {})).statusCode).toBe(202);
      await s.jobs();
      return ((await s.get('owner', `/api/v1/imports/${id}`)).json() as { data: { stats: Row } }).data.stats;
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, school(), { people: { tom: ['teacher'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    /** Two courses of two lessons and of one; Ada has done both of hers, Ben one of two, Cleo none of the other course's. */
    beforeEach(async () => {
      for (const table of ['fees', 'certificates', 'progress', 'enrolments', 'purchases', 'lessons', 'courses']) await s.rows(`DELETE FROM sch_${table}`);
      await s.rows(`INSERT INTO sch_courses (id, title, lessons, minutes, hours) VALUES (1, 'Knots', 2, 20, 20), (2, 'Ropes', 1, 10, 10)`);
      await s.rows(`INSERT INTO sch_lessons (id, course_id, title, minutes, live) VALUES (11, 1, 'Bowline', 10, 1), (12, 1, 'Reef', 10, 1), (21, 2, 'Hemp', 10, 1)`);
      await s.rows(`INSERT INTO sch_enrolments (id, course_id, name, lessons_of, hours_of, lessons_done, complete, completed_at) VALUES (1, 1, 'Ada', 2, 20, 2, 1, '2026-12-01 10:00:00'), (2, 1, 'Ben', 2, 20, 1, 0, NULL), (3, 2, 'Cleo', 1, 10, 0, 0, NULL)`);
      await s.rows('INSERT INTO sch_progress (id, enrolment_id, lesson_id) VALUES (1, 1, 11), (2, 1, 12), (3, 2, 11)');
    });

    it('a lesson added, changed, moved and deleted moves them, for somebody who may not see an enrolment', async () => {
      const added = await s.make('tom', 'lessons', { id: 13, course_id: 1, minutes: 5 });
      expect(said(added), added.body).toBe('ok');
      // Three of them now: Ada, who had done both, is no longer through.
      expect(await enrolments()).toEqual([[1, 3, 25, 2, 0], [2, 3, 25, 1, 0], [3, 1, 10, 0, 0]]);
      expect(said(await s.change('tom', 'lessons', 13, { minutes: 15 }))).toBe('ok');
      expect((await enrolments()).map((row) => row[2])).toEqual([35, 35, 10]);
      // To the other course, and hidden there.
      expect(said(await s.change('tom', 'lessons', 13, { course_id: 2 }))).toBe('ok');
      expect(await enrolments()).toEqual([[1, 2, 20, 2, 1], [2, 2, 20, 1, 0], [3, 2, 25, 0, 0]]);
      expect(said(await s.change('tom', 'lessons', 13, { live: 0 }))).toBe('ok');
      expect(await of()).toEqual([2, 2, 1]);
      expect(said(await remove('tom', 'lessons', 13))).toBe('ok');
      expect(await enrolments()).toEqual([[1, 2, 20, 2, 1], [2, 2, 20, 1, 0], [3, 1, 10, 0, 0]]);
      // The last lesson of a course: none to do, and nobody is through because of it.
      expect(said(await remove('tom', 'lessons', 21))).toBe('ok');
      expect((await enrolments())[2]!.slice(1, 2)).toEqual([0]);
      expect((await enrolments())[2]![4]).toBe(0);
    });

    it('an enrolment made or moved takes the count as it is, and the totals above it stay its own', async () => {
      await s.rows(`INSERT INTO sch_purchases (id, name, seats) VALUES (5, 'Dee', 0)`);
      expect(said(await s.make('owner', 'enrolments', { id: 4, course_id: 1, purchase_id: 5, name: 'Dee' }))).toBe('ok');
      expect((await enrolments())[3]!.slice(0, 3)).toEqual([4, 2, 20]);
      expect(said(await s.change('owner', 'enrolments', 4, { course_id: 2 }))).toBe('ok');
      expect((await enrolments())[3]!.slice(0, 3)).toEqual([4, 1, 10]);
      expect(said(await s.make('tom', 'lessons', { course_id: 2 }))).toBe('ok');
      expect((await enrolments())[3]!.slice(0, 3)).toEqual([4, 2, 20]);
      expect(n((await s.rows('SELECT seats FROM sch_purchases WHERE id = 5'))[0]!['seats'])).toBe(1);
    });

    it('the rules hear a figure the copy moved, once, with its stamp; taken back by an undo, nobody does', async () => {
      // The lesson Ben has not done goes: he is through.
      await s.rows('DELETE FROM sch_progress WHERE id = 2');
      await s.rows('UPDATE sch_enrolments SET lessons_done = 1, complete = 0, completed_at = NULL WHERE id = 1');
      const gone = await remove('tom', 'lessons', 12);
      expect(said(gone), gone.body).toBe('ok');
      expect((await enrolments()).map((row) => row[4])).toEqual([1, 1, 0]);
      expect(await stamped()).toEqual([1, 2]);
      await s.jobs();
      expect(await certificates()).toEqual([1, 2]);
      // Two more at once: neither is through any more, and back again without them. Each has the one certificate.
      expect(said(await bulk('lessons', { action: 'update', ids: [21], values: { course_id: 1 } }))).toBe('ok');
      expect((await enrolments()).map((row) => [row[1], row[4]])).toEqual([[2, 0], [2, 0], [0, 0]]);
      const back = await bulk('lessons', { action: 'update', ids: [21], values: { course_id: 2 } });
      expect(said(back), back.body).toBe('ok');
      expect((await enrolments()).map((row) => [row[1], row[4]])).toEqual([[1, 1], [1, 1], [1, 0]]);
      await s.jobs();
      expect(await certificates()).toEqual([1, 2]);
      // Heard from many changed at once as from one: Cleo’s one lesson is hidden after she did it, with another put beside it.
      await s.rows('INSERT INTO sch_progress (id, enrolment_id, lesson_id) VALUES (9, 3, 21)');
      await s.rows(`INSERT INTO sch_lessons (id, course_id, minutes, live) VALUES (22, 2, 0, 1)`);
      await s.rows('UPDATE sch_courses SET lessons = 2 WHERE id = 2');
      await s.rows('UPDATE sch_enrolments SET lessons_of = 2, lessons_done = 1 WHERE id = 3');
      expect(said(await bulk('lessons', { action: 'update', ids: [22], values: { live: 0 } }))).toBe('ok');
      expect((await enrolments())[2]!.slice(1)).toEqual([1, 10, 1, 1]);
      await s.jobs();
      expect(await certificates()).toEqual([1, 2, 3]);
      expect(await stamped()).toEqual([1, 2, 3]);
    });

    it('an undo of a lesson’s change brings them back into step, and starts nothing', async () => {
      const hidden = await s.change('owner', 'lessons', 12, { live: 0 });
      expect(said(hidden), hidden.body).toBe('ok');
      expect((await enrolments()).map((row) => [row[1], row[4]])).toEqual([[1, 1], [1, 1], [1, 0]]);
      const undone = await s.send('owner', 'POST', `/api/v1/data/undo/${String((hidden.json() as { undoToken?: string }).undoToken)}`, {});
      expect(said(undone), undone.body).toBe('ok');
      expect((await enrolments()).map((row) => [row[1], row[4]])).toEqual([[2, 1], [2, 0], [1, 0]]);
    });

    it('many lessons at once, and a file of them, move each once; no rule hears a file', async () => {
      expect(said(await bulk('lessons', { action: 'update', ids: [11, 12, 21], values: { live: 0 } }))).toBe('ok');
      expect(await of()).toEqual([0, 0, 0]);
      expect(said(await bulk('lessons', { action: 'update', ids: [11, 12, 21], values: { live: 1 } }))).toBe('ok');
      expect(await of()).toEqual([2, 2, 1]);
      await s.jobs();
      const before = await certificates();
      const stats = await broughtIn('lessons', 'id,course_id,minutes\n31,1,1\n32,2,2\n33,1,3\n');
      expect(stats['inserted']).toBe(3);
      expect(await enrolments()).toEqual([[1, 4, 24, 2, 0], [2, 4, 24, 1, 0], [3, 2, 12, 0, 0]]);
      // A file that hides all but one: both are through, and no certificate comes of it.
      const hides = await broughtIn('lessons', 'id,live\n12,0\n31,0\n33,0\n', { mode: 'upsert', matchColumn: 'id' });
      expect(hides['updated']).toBe(3);
      expect((await enrolments()).map((row) => [row[1], row[4]])).toEqual([[1, 1], [1, 1], [2, 0]]);
      await s.jobs();
      expect(await certificates()).toEqual(before);
      expect(said(await bulk('lessons', { action: 'delete', ids: [31, 32, 33] }))).toBe('ok');
      expect(await of()).toEqual([1, 1, 1]);
    });

    it('a course made with its lessons and its first enrolment in one save is in step', async () => {
      const made = await s.send('owner', 'POST', url('courses'), { values: { id: 7, title: 'Splices' }, children: { enrolments: [{ values: { id: 70, name: 'Eve' } }], lessons: [{ values: { id: 71, minutes: 7 } }, { values: { id: 72, minutes: 8 } }] } });
      expect(said(made), made.body).toBe('ok');
      expect((await enrolments()).filter((row) => row[0] === 70)).toEqual([[70, 2, 15, 0, 0]]);
      // With none: a course of no lessons, not one nobody counted.
      expect(said(await s.send('owner', 'POST', url('courses'), { values: { id: 8, title: 'Nets' }, children: { enrolments: [{ values: { id: 80, name: 'Flo' } }] } }))).toBe('ok');
      expect((await enrolments()).filter((row) => row[0] === 80)).toEqual([[80, 0, 0, 0, 0]]);
    });

    it('a count that lagged behind its rows, put right by another save under the course, takes them along', async () => {
      // A lesson written past Adminium: the course counts it at the next save that adds its totals up again.
      await s.rows(`INSERT INTO sch_lessons (id, course_id, minutes, live) VALUES (61, 1, 10, 1)`);
      expect(said(await s.make('owner', 'fees', { course_id: 1, amount: 5 }))).toBe('ok');
      expect(n((await s.rows('SELECT lessons FROM sch_courses WHERE id = 1'))[0]!['lessons'])).toBe(3);
      expect(await enrolments()).toEqual([[1, 3, 30, 2, 0], [2, 3, 30, 1, 0], [3, 1, 10, 0, 0]]);
    });

    it('a lesson whose followers cannot all be written is not kept', async () => {
      const before = await enrolments();
      const res = await refusing(s, { table: 'sch_enrolments', when: 'NEW.id = 2' }, () => s.make('tom', 'lessons', { id: 14, course_id: 1 }));
      expect(said(res)).not.toBe('ok');
      expect(await enrolments()).toEqual(before);
      expect(n((await s.rows('SELECT lessons FROM sch_courses WHERE id = 1'))[0]!['lessons'])).toBe(2);
      expect(await s.rows('SELECT id FROM sch_lessons WHERE id = 14')).toEqual([]);
    });

    it('saves at once end with every copy on its course’s own count', async () => {
      const tries = await Promise.all([
        ...Array.from({ length: 4 }, (_one, i) => s.make('tom', 'lessons', { id: 40 + i, course_id: 1 + (i % 2) })),
        ...Array.from({ length: 4 }, (_one, i) => s.make('owner', 'enrolments', { id: 40 + i, course_id: 1 + (i % 2), name: `New ${String(i)}` })),
        s.make('owner', 'progress', { id: 40, enrolment_id: 2, lesson_id: 12 }),
        remove('tom', 'lessons', 21),
        bulk('lessons', { action: 'update', ids: [12, 11], values: { minutes: 30 } }),
      ]);
      // One of two that cross may be told to try again; what is kept is right either way.
      for (const res of tries) expect(['ok', '409 WRITE_CONFLICT'], res.body).toContain(said(res));
      const apart = await s.rows(
        'SELECT e.id FROM sch_enrolments e JOIN sch_courses c ON c.id = e.course_id WHERE e.lessons_of <> c.lessons OR e.hours_of <> c.hours OR e.lessons_of IS NULL OR c.lessons <> (SELECT COUNT(*) FROM sch_lessons l WHERE l.course_id = c.id AND l.live = 1)',
      );
      expect(apart).toEqual([]);
      const wrong = await s.rows('SELECT id FROM sch_enrolments WHERE complete <> CASE WHEN lessons_of > 0 AND COALESCE(lessons_done, 0) >= lessons_of THEN 1 ELSE 0 END');
      expect(wrong).toEqual([]);
    });

    it('thousands follow in the one save, and more than one save moves are refused with nothing changed', async () => {
      const fill = async (from: number, count: number): Promise<void> => {
        for (let at = 0; at < count; at += 1000)
          await s.rows(`INSERT INTO sch_enrolments (id, course_id, name, lessons_of, hours_of, lessons_done, complete) VALUES ${Array.from({ length: Math.min(1000, count - at) }, (_one, i) => `(${String(from + at + i)}, 2, 'N', 1, 10, 0, 0)`).join(', ')}`);
      };
      const MANY = FOLLOW_CHUNK * 2 + 1;
      await fill(1000, MANY);
      expect(said(await s.make('tom', 'lessons', { id: 51, course_id: 2 }))).toBe('ok');
      const spread = async (): Promise<number[][]> => (await s.rows('SELECT lessons_of, COUNT(*) AS n FROM sch_enrolments WHERE course_id = 2 GROUP BY lessons_of')).map((row) => [Number(row['lessons_of']), Number(row['n'])]);
      expect(await spread()).toEqual([[2, MANY + 1]]);
      await s.rows('UPDATE sch_enrolments SET lessons_of = 2 WHERE course_id = 2');
      await fill(100_000, FOLLOW_MAX - MANY);
      await s.rows('UPDATE sch_enrolments SET lessons_of = 2 WHERE course_id = 2');
      const refused = await s.make('owner', 'lessons', { id: 52, course_id: 2 });
      expect(said(refused), refused.body).toBe('409 FOLLOW_TOO_MANY');
      expect(await spread()).toEqual([[2, FOLLOW_MAX + 1]]);
      expect(await s.rows('SELECT id FROM sch_lessons WHERE id = 52')).toEqual([]);
      // To somebody who sees no enrolment: that it is too much, not of what, nor how much.
      const blind = await s.make('tom', 'lessons', { id: 52, course_id: 2 });
      expect(said(blind), blind.body).toBe('409 FOLLOW_TOO_MANY');
      expect(blind.body).not.toMatch(/enrolments|50,?000|"max"|"count"/i);
    }, 240_000);
  });

  describe.skipIf(!reachable)(`an update that brings a copy of a total, on ${dialect}`, () => {
    let s: WholeServer;
    beforeAll(async () => {
      s = await wholeServer(dialect, school({ version: '0.1.0', before: true, floor: '0.4.0' }));
      await s.rows(`INSERT INTO sch_courses (id, title, lessons, minutes, hours) VALUES (1, 'Knots', 1, 10, 10)`);
      await s.rows(`INSERT INTO sch_lessons (id, course_id, minutes, live) VALUES (11, 1, 10, 1)`);
      await s.rows(`INSERT INTO sch_enrolments (id, course_id, name, lessons_done) VALUES (1, 1, 'Ada', 1), (2, 1, 'Ben', 0)`);
      await s.rows('INSERT INTO sch_progress (id, enrolment_id, lesson_id) VALUES (1, 1, 11)');
      if (dialect === 'postgres') await s.rows(`SELECT setval(pg_get_serial_sequence('sch_lessons', 'id'), 50)`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('fills the rows already there without a rule taking it for news, and follows from then on', async () => {
      const tarball = packageTarball({ 'manifest.json': JSON.stringify(school({ version: '0.1.1' })), 'staff/index.html': '<!doctype html><html><body></body></html>' });
      const staged = await s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
      expect(staged.statusCode, staged.body).toBe(200);
      const updated = await s.send('owner', 'POST', '/api/v1/apps/sch/update', {});
      expect(updated.statusCode, updated.body).toBe(200);
      const rows = async () => (await s.rows('SELECT lessons_of, hours_of, complete, completed_at FROM sch_enrolments ORDER BY id')).map((row) => [n(row['lessons_of']), n(row['hours_of']), n(row['complete']), row['completed_at']]);
      expect(await rows()).toEqual([[1, 10, 1, null], [1, 10, 0, null]]);
      await s.jobs();
      expect(await s.rows('SELECT id FROM sch_certificates')).toEqual([]);
      const added = await s.make('owner', 'lessons', { course_id: 1 });
      expect(said(added), added.body).toBe('ok');
      expect((await rows()).map((row) => row.slice(0, 3))).toEqual([[2, 20, 0], [2, 20, 0]]);
    }, 180_000);
  });
}
