// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TEACHER LINKS THE QUIZ THEY JUST MADE (plan 92, LA34), on the real server
 * over a forms add-on and a school, each engine.
 *
 * A quiz of the forms add-on is reached only through an app's rows that link
 * it (a role's `host` reach, LA18). A quiz just made is linked by nothing, so
 * the teacher who made it in the Forms builder could not read it back, write
 * its key, or link it to their lesson. So: a quiz that NO row of the host
 * table links yet is reached, through that host reach, by the person who made
 * it (the forms table's `user-id` stamp on create), and by nobody else that way.
 *
 *  - the teacher makes a quiz, reads it, writes its key, and links it to an
 *    assignment of their own course;
 *  - a maker sent by the writer is not taken: the stamp names who wrote;
 *  - another teacher's unlinked quiz, or one nobody is named as making, is
 *    not there to them: not listed, not read, not keyed, not linked;
 *  - a plain grant (Forms' own roles, an API key) still reaches no quiz, even
 *    one it made;
 *  - once a row of the host links the quiz, the host alone decides: linked to
 *    another teacher's course, it is theirs and no longer its maker's;
 *  - nobody hands a teacher a quiz by writing its maker, or by turning a plain
 *    form they made into a quiz, or by a file that names them its maker.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { permissionsRepo, rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { quizFormsAddOn, schoolManifest } from '../../../packages/manifest/test/quiz-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { roleSlugFor } from '../src/apps/manifest-roles.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.18' }));

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const QUIZ = JSON.stringify({ v: 1, kind: 'quiz', languages: ['en-US'], defaultLanguage: 'en-US', title: { 'en-US': 'Quiz' }, questions: [{ id: 'qa', kind: 'short', label: { 'en-US': 'A?' } }], ending: { kind: 'words', words: { 'en-US': 'Done.' } } });
const FORM = QUIZ.replace('"quiz"', '"form"');
const KEY = { v: 1, questions: { qa: { kind: 'short', accepted: ['yes'] } } };

/** The fixture's school, its teacher allowed to make a form (Forms' builder does), held to the quizzes their courses link. */
function school(): Record<string, unknown> {
  const manifest = schoolManifest() as { roles: { key: string; tables: { table: string; actions: string[] }[] }[] };
  const teacher = manifest.roles.find((role) => role.key === 'teacher')!;
  teacher.tables.find((grant) => grant.table === 'forms')!.actions = ['read', 'create', 'update'];
  return manifest as unknown as Record<string, unknown>;
}

describe.each(LEGS)('a teacher links the quiz they just made (LA34) — %s', (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  const table: Record<string, string> = {};
  const id: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  let signIns = 0;

  const as = (who: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: unknown) =>
    composed.app.inject({ method, url, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const data = (ref: string, rest = '') => `/api/v1/data/${h.connectionId}/${table[ref]!}${rest}`;
  const keyRoute = (form: string) => `/api/v1/quiz-keys/${h.connectionId}/forms/${form}`;
  const keys = async (who: string, ref: string): Promise<string[]> => {
    const reply = await as(who, 'GET', `${data(ref)}?limit=100`);
    expect(reply.statusCode, reply.body).toBe(200);
    return ((reply.json() as Doc).data as Doc[]).map((row) => String(row['id'])).sort();
  };
  const stored = async (ref: string, key: string | number): Promise<Doc> => {
    const { db } = await h.manager.data(h.connectionId);
    return (await db.selectFrom(table[ref]!.split('.').pop()!).selectAll().where('id', '=', key as never).executeTakeFirstOrThrow()) as Doc;
  };
  let made = 0;
  /** A quiz made the way Forms' builder makes one: a create on the forms table. */
  const makeQuiz = async (who: string, extra: Doc = {}): Promise<{ status: number; key: string | null; body: string }> => {
    made += 1;
    const reply = await as(who, 'POST', data('forms'), { values: { title: `Quiz ${String(made)}`, slug: `quiz-${who}-${String(made)}`, kind: 'quiz', state: 'draft', definition: QUIZ, settings: '{}', ...extra } });
    const key = reply.statusCode < 300 ? String((reply.json() as Doc).data.id) : null;
    return { status: reply.statusCode, key, body: reply.body };
  };
  const link = (who: string, assignment: number, form: string) => as(who, 'PATCH', data('assignments', `/${String(assignment)}`), { values: { form_id: form } });

  async function person(key: string, opts: { grants?: string[]; superAdmin?: boolean; appRole?: string }): Promise<string> {
    const user = await usersRepo(h.meta).create({ email: `${key}@school.example`, name: key, passwordHash: await adminPasswordHash() });
    if (opts.superAdmin === true) await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    if (opts.appRole !== undefined) await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug(roleSlugFor('school', opts.appRole)))!.id);
    if (opts.grants !== undefined) {
      const role = await rolesRepo(h.meta).create({ slug: `maker-${key}`, name: `Maker ${key}` });
      for (const one of matrixRowsFromGrants(opts.grants).rows) await permissionsRepo(h.meta).grant(role.id, one.resourceKind, one.resourceRef, one.actions as never);
      await rolesRepo(h.meta).assignToUser(user.id, role.id);
    }
    signIns += 1;
    const res = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.8.0.${String(signIns)}`, payload: { email: `${key}@school.example`, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    cookies[key] = sessionCookie(res.headers['set-cookie']);
    return user.id;
  }

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(school());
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
    for (const ref of ['staff', 'courses', 'course_staff', 'assignments']) table[ref] = await named('school', ref);
    table['forms'] = await named('forms', 'forms');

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
    // Forms' own roles, a plain grant: every table, every row, and so no quiz (LA18).
    id['reader'] = await person('reader', { grants: [`table:${h.connectionId}:*:read`, `table:${h.connectionId}:*:create`, `table:${h.connectionId}:*:update`, `table:${h.connectionId}:*:import`] });

    const { db } = await h.manager.data(h.connectionId);
    const real = (ref: string) => table[ref]!.split('.').pop()!;
    const put = async (ref: string, rows: Doc[]) => {
      for (const row of rows) await db.insertInto(real(ref)).values(row as never).execute();
    };
    await put('staff', [{ id: 1, name: 'Tina', user_id: id['tina'] }, { id: 2, name: 'Tom', user_id: id['tom'] }]);
    await put('courses', [{ id: 1, title: 'French A1' }, { id: 2, title: 'German B1' }]);
    await put('course_staff', [{ id: 1, course_id: 1, staff_id: 1, grades: 1 }, { id: 2, course_id: 2, staff_id: 2, grades: 1 }]);
    const form = (key: string, kind: string, definition: string, by: string | null) => ({ id: key, title: key, slug: key, kind, state: 'draft', definition, settings: '{}', created_by_id: by });
    // Tom's quiz no assignment links yet; a quiz nobody is named as making; a plain form the reader made.
    await put('forms', [form('tq', 'quiz', QUIZ, id['tom']!), form('nq', 'quiz', QUIZ, null), form('rf', 'form', FORM, id['reader']!)]);
    const lesson = (key: number, course: number) => ({ id: key, course_id: course, title: `Lesson ${String(key)}`, kind: 'quiz', attempts: 1, reveal: 'after_close', form_id: null, locked: 0 });
    await put('assignments', [lesson(1, 1), lesson(2, 2), lesson(3, 1), lesson(4, 1)]);
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
  });

  it.skipIf(!available)('lets a teacher make a quiz, read it, write its key and link it to their own lesson', async () => {
    const quiz = await makeQuiz('tina');
    expect(quiz.status, quiz.body).toBeLessThan(300);
    expect((await stored('forms', quiz.key!))['created_by_id']).toBe(id['tina']);
    expect((await as('tina', 'GET', data('forms', `/${quiz.key!}`))).statusCode).toBe(200);
    expect(await keys('tina', 'forms')).toContain(quiz.key);
    const keyed = await as('tina', 'PUT', keyRoute(quiz.key!), { key: KEY });
    expect(keyed.statusCode, keyed.body).toBe(200);
    const linked = await link('tina', 1, quiz.key!);
    expect(linked.statusCode, linked.body).toBe(200);
    expect((await stored('assignments', 1))['form_id']).toBe(quiz.key);
    // Linked, it is hers through her course, as any quiz of her lessons.
    expect((await as('tina', 'GET', data('forms', `/${quiz.key!}`))).statusCode).toBe(200);
  });

  it.skipIf(!available)('names the writer as the maker, whatever maker the write sends', async () => {
    const quiz = await makeQuiz('tina', { created_by_id: id['tom'] });
    expect(quiz.status, quiz.body).toBeLessThan(300);
    expect((await stored('forms', quiz.key!))['created_by_id']).toBe(id['tina']);
    expect((await as('tom', 'GET', data('forms', `/${quiz.key!}`))).statusCode).toBe(404);
  });

  it.skipIf(!available)("keeps another teacher's unlinked quiz, and one nobody made, out of reach", async () => {
    for (const other of ['tq', 'nq']) {
      expect((await as('tina', 'GET', data('forms', `/${other}`))).statusCode).toBe(404);
      expect((await as('tina', 'GET', keyRoute(other))).statusCode).toBe(404);
      const refused = await link('tina', 3, other);
      expect(refused.statusCode, refused.body).toBe(422);
      expect(refused.body).toContain('not-found');
    }
    expect(await keys('tina', 'forms')).not.toContain('tq');
    expect(await keys('tina', 'forms')).not.toContain('nq');
    expect(await keys('tom', 'forms')).toContain('tq');
    expect((await stored('assignments', 3))['form_id']).toBeNull();
  });

  it.skipIf(!available)('reaches no quiz through a plain grant, even one it made', async () => {
    const quiz = await makeQuiz('reader');
    if (quiz.key !== null) {
      expect((await as('reader', 'GET', data('forms', `/${quiz.key}`))).statusCode).toBe(404);
      expect((await link('reader', 4, quiz.key)).statusCode).toBe(422);
    }
    expect(await keys('reader', 'forms')).toEqual(['rf']);
    expect((await stored('assignments', 4))['form_id']).toBeNull();
  });

  it.skipIf(!available)('lets the host decide once a lesson links the quiz: linked to another course, it is that course\'s', async () => {
    const quiz = await makeQuiz('tina');
    expect(quiz.status, quiz.body).toBeLessThan(300);
    const linked = await link('root', 2, quiz.key!);
    expect(linked.statusCode, linked.body).toBe(200);
    expect((await as('tina', 'GET', data('forms', `/${quiz.key!}`))).statusCode).toBe(404);
    expect((await as('tom', 'GET', data('forms', `/${quiz.key!}`))).statusCode).toBe(200);
    expect((await link('tina', 4, quiz.key!)).statusCode).toBe(422);
  });

  it.skipIf(!available)('hands nobody a quiz by writing its maker, or by turning a plain form into one', async () => {
    // Tina's own unlinked quiz, its maker rewritten to Tom's: still Tina's alone, never Tom's.
    const quiz = await makeQuiz('tina');
    const moved = await as('tina', 'PATCH', data('forms', `/${quiz.key!}`), { values: { created_by_id: id['tom'] } });
    expect(moved.statusCode, moved.body).toBeLessThan(500);
    expect((await stored('forms', quiz.key!))['created_by_id']).toBe(id['tina']);
    expect((await as('tom', 'GET', data('forms', `/${quiz.key!}`))).statusCode).toBe(404);
    // The reader's plain form, made a quiz and named Tina's: Tina did not make it.
    const turned = await as('reader', 'PATCH', data('forms', '/rf'), { values: { kind: 'quiz', created_by_id: id['tina'] } });
    expect(turned.statusCode, turned.body).toBeLessThan(500);
    expect((await stored('forms', 'rf'))['created_by_id']).toBe(id['reader']);
    expect((await as('tina', 'GET', data('forms', '/rf'))).statusCode).toBe(404);
    expect((await link('tina', 4, 'rf')).statusCode).toBe(422);
  });

  it.skipIf(!available)('refuses a file that names a form\'s maker: the maker is the server\'s to say', async () => {
    const csv = `Title,Slug,Kind,Definition,Settings,Maker\nBrought,brought-in,quiz,"${QUIZ.replaceAll('"', '""')}",{},${id['tina']!}\n`;
    const up = await composed.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=forms.csv', headers: { cookie: cookies['reader']!, 'content-type': 'text/csv' }, payload: csv });
    expect(up.statusCode, up.body).toBe(201);
    const columns = [['Title', 'title'], ['Slug', 'slug'], ['Kind', 'kind'], ['Definition', 'definition'], ['Settings', 'settings'], ['Maker', 'created_by_id']].map(([from, to]) => ({ from, to }));
    const made = await as('reader', 'POST', '/api/v1/imports', { fileId: (up.json() as Doc).data.fileId, connectionId: h.connectionId, table: table['forms'], mapping: { columns }, options: { mode: 'insert' } });
    expect(made.statusCode, made.body).toBe(201);
    const importId = String((made.json() as Doc).data.import.id);
    const preview = await as('reader', 'GET', `/api/v1/imports/${importId}/preview`);
    expect(((preview.json() as Doc).data.lines as Doc[]).map((line) => [line['status'], line['column']])).toEqual([['refused', 'created_by_id']]);
    await as('reader', 'POST', `/api/v1/imports/${importId}/run`);
    for (let round = 0; round < 10; round += 1) {
      await h.meta.db.updateTable('adminium_jobs').set({ runAt: 0 } as never).where('status', '=', 'pending' as never).execute();
      if ((await composed.jobs.worker.runOnce()) === 0) break;
    }
    const { db } = await h.manager.data(h.connectionId);
    const brought = (await db.selectFrom(table['forms']!.split('.').pop()!).selectAll().where('slug', '=', 'brought-in' as never).execute()) as Doc[];
    expect(brought.filter((row) => row['created_by_id'] === id['tina'])).toEqual([]);
  });
});
