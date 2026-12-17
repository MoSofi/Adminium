// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TEACHER GRADES ONLY WHERE THEIR LISTING SAYS SO (plan 92, LA5), on the
 * real server over a school, each engine.
 *
 * A course lists its teachers (`course_staff`), each with whether they grade.
 * The teacher role reads every go and mark of the courses it is listed on, and
 * changes a mark, adds one, or moves a go only where its listing grades
 * (`rows.update: { reach: "own", listedWhile: … }`):
 *
 *  - Tom teaches French without grading, and grades German: he reads both
 *    courses' marks, changes and adds German's only;
 *  - Tina grades French: she changes its marks;
 *  - Tom's listing turned to grading lets him; turned back, not;
 *  - one he may not change answers as not there.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { quizFormsAddOn, schoolManifest } from '../../../packages/manifest/test/quiz-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { roleSlugFor } from '../src/apps/manifest-roles.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

// The quiz word's floor: this server is the release that brings it.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

describe.each(LEGS)("who grades a course (LA5) — %s", (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  const table: Record<string, string> = {};
  const id: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  let signIns = 0;

  const get = (who: string, url: string) => composed.app.inject({ method: 'GET', url, headers: { cookie: cookies[who]! } });
  const send = (who: string, method: 'PATCH' | 'POST', url: string, payload?: unknown) => composed.app.inject({ method, url, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const data = (ref: string, rest = '') => `/api/v1/data/${h.connectionId}/${table[ref]!}${rest}`;
  const keys = async (who: string, ref: string): Promise<string[]> => {
    const reply = await get(who, `${data(ref)}?limit=100`);
    expect(reply.statusCode, reply.body).toBe(200);
    return ((reply.json() as Doc).data as Doc[]).map((row) => String(row['id'])).sort();
  };

  async function person(key: string, opts: { superAdmin?: boolean; appRole?: string }): Promise<string> {
    const user = await usersRepo(h.meta).create({ email: `${key}@school.example`, name: key, passwordHash: await adminPasswordHash() });
    if (opts.superAdmin === true) await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    if (opts.appRole !== undefined) await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug(roleSlugFor('school', opts.appRole)))!.id);
    signIns += 1;
    const res = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.6.0.${String(signIns)}`, payload: { email: `${key}@school.example`, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    cookies[key] = sessionCookie(res.headers['set-cookie']);
    return user.id;
  }

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(schoolManifest());
    const installed = await h.install('school', '1.0.0');
    expect(installed.statusCode, installed.body).toBe(200);
    await h.stageAddOn(quizFormsAddOn(), { bundled: true });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'forms', version: '1.0.0', attachTo: ['school'] } });
    expect(added.statusCode, added.body).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'forms', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('forms', '1.0.0')).integrity });
    const model = parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema);
    const named = async (app: string, ref: string) => {
      const real = (await h.meta.db.selectFrom('adminium_app_tables').select(['tableName']).where('appKey', '=', app).where('ref', '=', ref).executeTakeFirstOrThrow()).tableName;
      return model.tables.find((one) => one.name === real.split('.').pop())!.id;
    };
    for (const ref of ['staff', 'students', 'courses', 'course_staff', 'assignments', 'attempts', 'grades']) table[ref] = await named('school', ref);

    const runService = createRunService({ meta: h.meta });
    composed = await composeServer({
      env: makeEnv({ ADMINIUM_DATA_DIR: h.dataDir, HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: createApplyService({ meta: h.meta, runService }),
      allowed: null,
      logger: false,
      telemetry: false,
    });
    await composed.app.ready();
    await composed.addOnsLoaded;
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();

    id['root'] = await person('root', { superAdmin: true });
    id['tina'] = await person('tina', { appRole: 'teacher' });
    id['tom'] = await person('tom', { appRole: 'teacher' });

    const { db } = await h.manager.data(h.connectionId);
    const real = (ref: string) => table[ref]!.split('.').pop()!;
    const put = async (ref: string, rows: Doc[]) => {
      for (const row of rows) await db.insertInto(real(ref)).values(row as never).execute();
    };
    const yes = (value: boolean) => (dialect === 'postgres' ? value : Number(value));
    const at = dialect === 'mysql' ? '2026-12-01 09:00:00' : '2026-12-01T09:00:00.000Z';
    await put('staff', [{ id: 1, name: 'Tina', user_id: id['tina'] }, { id: 2, name: 'Tom', user_id: id['tom'] }]);
    await put('students', [{ id: 1, name: 'Ada', email: 'ada@school.example' }]);
    await put('courses', [{ id: 1, title: 'French A1' }, { id: 2, title: 'German B1' }]);
    await put('course_staff', [
      { id: 1, course_id: 1, staff_id: 1, grades: yes(true) },
      { id: 2, course_id: 1, staff_id: 2, grades: yes(false) },
      { id: 3, course_id: 2, staff_id: 2, grades: yes(true) },
    ]);
    await put('assignments', [1, 2].map((course) => ({ id: course, course_id: course, title: 'Unit 1', kind: 'quiz', attempts: 1, reveal: 'after_close', locked: yes(false) })));
    await put('attempts', [1, 2].map((course) => ({ id: course, assignment_id: course, course_id: course, person_id: 1, n: 1, started_at: at, handed_in_at: at, state: 'scored', essay_waiting: yes(false) })));
    await put('grades', [1, 2].map((course) => ({ id: course, course_id: course, person_id: 1, attempt_id: course, mark: 5 })));
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
  });

  const mark = async (who: string, grade: number, value: number) => (await send(who, 'PATCH', data('grades', `/${String(grade)}`), { values: { mark: value } })).statusCode;
  const listing = async (row: number, grades: boolean) => {
    const { db } = await h.manager.data(h.connectionId);
    await db.updateTable(table['course_staff']!.split('.').pop()!).set({ grades: dialect === 'postgres' ? grades : Number(grades) } as never).where('id' as never, '=', row as never).execute();
  };

  it.skipIf(!available)('reads the marks of every course a teacher is listed on, grading or not', async () => {
    expect(await keys('tom', 'grades')).toEqual(['1', '2']);
    expect(await keys('tina', 'grades')).toEqual(['1']);
    expect(await keys('tom', 'attempts')).toEqual(['1', '2']);
  });

  it.skipIf(!available)("changes a mark only where the teacher's listing grades, and one they may not answers as not there", async () => {
    expect(await mark('tom', 2, 7)).toBe(200);
    expect(await mark('tom', 1, 7)).toBe(404);
    expect(await mark('tina', 1, 6)).toBe(200);
    expect(await mark('tina', 2, 6)).toBe(404);
    const marks = await db();
    expect(marks).toEqual({ 1: 6, 2: 7 });
  });

  it.skipIf(!available)('moves a go only where the listing grades', async () => {
    expect((await send('tom', 'PATCH', data('attempts', '/1'), { values: { state: 'void' } })).statusCode).toBe(404);
    const voided = await send('tom', 'PATCH', data('attempts', '/2'), { values: { state: 'void' } });
    expect(voided.statusCode, voided.body).toBe(200);
  });

  it.skipIf(!available)('adds a mark only under a course the teacher grades', async () => {
    const refused = await send('tom', 'POST', data('grades'), { values: { id: 51, course_id: 1, person_id: 1, mark: 3 } });
    expect(refused.statusCode, refused.body).toBe(403);
    const made = await send('tom', 'POST', data('grades'), { values: { id: 50, course_id: 2, person_id: 1, mark: 3 } });
    expect(made.statusCode, made.body).toBe(201);
  });

  it.skipIf(!available)('follows the listing as it changes', async () => {
    await listing(2, true);
    expect(await mark('tom', 1, 8)).toBe(200);
    await listing(2, false);
    expect(await mark('tom', 1, 9)).toBe(404);
    expect((await db())[1]).toBe(8);
  });

  /** Each mark by its row. */
  async function db(): Promise<Record<number, number>> {
    const rows = await h.rows(`SELECT id, mark FROM ${table['grades']!.split('.').pop()!} WHERE id IN (1, 2) ORDER BY id`);
    return Object.fromEntries(rows.map((row) => [Number(row['id']), Number(row['mark'])]));
  }
});
