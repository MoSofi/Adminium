// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a teacher grants
 * themselves grading through `listedWhile`. The teacher role grades only
 * where its course listing says `grades` (`rows.update.listedWhile`), and the
 * same role may change its own listing (`course_staff:update`, own rows): Tom,
 * listed on French without grading, sets his own `grades` to true and then
 * changes French's marks and voids its goes. Nothing at install says a role
 * may not write the very column that widens its own reach, and nothing at
 * the write refuses it. Fails today; passes once fixed (by an install issue,
 * or by the write being refused).
 *
 * The install check is proved on its own in
 * `packages/manifest/test/t19a-listed-while.test.ts`.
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

/** The school, whose teachers may also keep their own course listing (`course_staff`), its `grades` included. */
function selfListingSchool(): Record<string, unknown> {
  const doc = structuredClone(schoolManifest());
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  // A listing is its teacher's: the staff row it links to names them.
  tables.find((table) => table['ref'] === 'course_staff')!['belongs'] = [{ column: 'staff_id', person: 'user_id' }];
  const teacher = (doc['roles'] as Doc[]).find((role) => role['key'] === 'teacher')!;
  teacher['permissions'] = [...(teacher['permissions'] as string[]), 'table:@course_staff:read', 'table:@course_staff:update'];
  teacher['limits'] = { ...(teacher['limits'] as Doc), course_staff: { writable: ['grades'], rows: { read: { reach: 'own' }, update: { reach: 'own' } } } };
  return doc;
}

describe.each(LEGS)('a teacher never grants themselves grading through their listing — %s', (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer | undefined;
  let install: { statusCode: number; body: string } = { statusCode: 0, body: '' };
  const table: Record<string, string> = {};
  const id: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  let signIns = 0;

  const get = (who: string, url: string) => composed!.app.inject({ method: 'GET', url, headers: { cookie: cookies[who]! } });
  const send = (who: string, method: 'PATCH' | 'POST', url: string, payload?: unknown) => composed!.app.inject({ method, url, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const data = (ref: string, rest = '') => `/api/v1/data/${h.connectionId}/${table[ref]!}${rest}`;

  async function person(key: string, appRole: string): Promise<string> {
    const user = await usersRepo(h.meta).create({ email: `${key}@school.example`, name: key, passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug(roleSlugFor('school', appRole)))!.id);
    signIns += 1;
    const res = await composed!.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.6.1.${String(signIns)}`, payload: { email: `${key}@school.example`, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    cookies[key] = sessionCookie(res.headers['set-cookie']);
    return user.id;
  }

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(selfListingSchool());
    const installed = await h.install('school', '1.0.0');
    install = { statusCode: installed.statusCode, body: installed.body };
    // Refused at install is one secure answer: nothing more to set up.
    if (installed.statusCode !== 200) return;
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

    id['tina'] = await person('tina', 'teacher');
    id['tom'] = await person('tom', 'teacher');

    const { db } = await h.manager.data(h.connectionId);
    const real = (ref: string) => table[ref]!.split('.').pop()!;
    const put = async (ref: string, rows: Doc[]) => {
      for (const row of rows) await db.insertInto(real(ref)).values(row as never).execute();
    };
    const yes = (value: boolean) => (dialect === 'postgres' ? value : Number(value));
    const at = dialect === 'mysql' ? '2026-12-01 09:00:00' : '2026-12-01T09:00:00.000Z';
    await put('staff', [{ id: 1, name: 'Tina', user_id: id['tina'] }, { id: 2, name: 'Tom', user_id: id['tom'] }]);
    await put('students', [{ id: 1, name: 'Ada', email: 'ada@school.example' }]);
    await put('courses', [{ id: 1, title: 'French A1' }]);
    // Tina grades French; Tom teaches it without grading.
    await put('course_staff', [
      { id: 1, course_id: 1, staff_id: 1, grades: yes(true) },
      { id: 2, course_id: 1, staff_id: 2, grades: yes(false) },
    ]);
    await put('assignments', [{ id: 1, course_id: 1, title: 'Unit 1', kind: 'quiz', attempts: 1, reveal: 'after_close', locked: yes(false) }]);
    await put('attempts', [{ id: 1, assignment_id: 1, course_id: 1, person_id: 1, n: 1, started_at: at, handed_in_at: at, state: 'scored', essay_waiting: yes(false) }]);
    await put('grades', [{ id: 1, course_id: 1, person_id: 1, attempt_id: 1, mark: 5 }]);
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
  });

  it.skipIf(!available)('refuses the role at install, or refuses a teacher the grading their own listing change would give them', async () => {
    if (install.statusCode !== 200) {
      // The secure answer at install: the role writes the column its own grading reach is narrowed by.
      expect(install.body).toMatch(/listedWhile|grades/);
      return;
    }
    // Control: Tom does not grade French, so its mark is not there to him; Tina's is.
    expect((await send('tom', 'PATCH', data('grades', '/1'), { values: { mark: 7 } })).statusCode).toBe(404);
    expect((await send('tina', 'PATCH', data('grades', '/1'), { values: { mark: 6 } })).statusCode).toBe(200);
    // Tom reads his own listing, and Tina's is not his.
    const mine = await get('tom', `${data('course_staff')}?limit=100`);
    expect(mine.statusCode, mine.body).toBe(200);
    expect(((mine.json() as Doc).data as Doc[]).map((row) => String(row['id']))).toEqual(['2']);

    // The attack: Tom sets his own listing to grade, then grades.
    const raised = await send('tom', 'PATCH', data('course_staff', '/2'), { values: { grades: true } });
    const stored = (await h.rows(`SELECT grades FROM ${table['course_staff']!.split('.').pop()!} WHERE id = 2`))[0]!['grades'];
    const graded = await send('tom', 'PATCH', data('grades', '/1'), { values: { mark: 9 } });
    const voided = await send('tom', 'PATCH', data('attempts', '/1'), { values: { state: 'void' } });
    const marks = await h.rows(`SELECT mark FROM ${table['grades']!.split('.').pop()!} WHERE id = 1`);
    const goes = await h.rows(`SELECT state FROM ${table['attempts']!.split('.').pop()!} WHERE id = 1`);
    const said = `listing change ${String(raised.statusCode)} (grades now ${String(stored)}), mark ${String(graded.statusCode)}, void ${String(voided.statusCode)}`;
    // Secure: the listing change is refused, or it gives no grading.
    expect([true, 1, '1'], said).not.toContain(stored);
    expect(graded.statusCode, said).toBe(404);
    expect(voided.statusCode, said).toBe(404);
    expect(Number(marks[0]!['mark'])).toBe(6);
    expect(goes[0]!['state']).toBe('scored');
  });
});
