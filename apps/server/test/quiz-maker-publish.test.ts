// SPDX-License-Identifier: MIT
/**
 * A TEACHER PUBLISHES AND KEYS THE QUIZ THEY MADE, on the real server over a
 * forms add-on and a school, each engine.
 *
 * A quiz of the forms add-on is reached only through an app's rows that link
 * it, by a role's `host` reach, for each action on its own: Forms' own roles
 * (a plain update) reach no quiz. So a teacher who also holds Forms' manager
 * role, and whose app role reaches the quizzes of their courses for READING
 * alone, reads and makes a quiz but changes none: every update of it matches
 * no row and answers as one that is not there. Given the update through the
 * host too, the quiz's maker publishes and keys it — linked or not yet — and
 * another teacher still cannot.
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
const KEY = { v: 1, questions: { qa: { kind: 'short', accepted: ['yes'] } } };

/**
 * The fixture's school: its teacher makes, reads and updates the quizzes their courses link (and the one they just
 * made); an assistant is given them for reading alone, as an app that grants Forms' table read only does.
 */
function school(): Record<string, unknown> {
  const manifest = schoolManifest() as { roles: Doc[] };
  const teacher = manifest.roles.find((role) => role['key'] === 'teacher')!;
  (teacher['tables'] as Doc[]).find((grant) => grant['table'] === 'forms')!['actions'] = ['read', 'create', 'update'];
  const assistant = structuredClone(teacher);
  assistant['key'] = 'assistant';
  assistant['name'] = 'Assistant';
  const forms = (assistant['tables'] as Doc[]).find((grant) => grant['table'] === 'forms')!;
  forms['actions'] = ['read', 'create'];
  forms['limit'] = { rows: { read: forms['limit'].rows.read } };
  manifest.roles.push(assistant);
  return manifest as unknown as Record<string, unknown>;
}

describe.each(LEGS)('a teacher publishes and keys the quiz they made — %s', (dialect, available) => {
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
    // Each also holds what Forms' own manager role gives: every row of its forms table, for every action — no quiz among them.
    const manager = [`table:${h.connectionId}:${table['forms']!}:read`, `table:${h.connectionId}:${table['forms']!}:create`, `table:${h.connectionId}:${table['forms']!}:update`];
    id['tina'] = await person('tina', { appRole: 'teacher', grants: manager });
    id['tom'] = await person('tom', { appRole: 'teacher', grants: manager });
    id['lina'] = await person('lina', { appRole: 'assistant', grants: manager });

    const { db } = await h.manager.data(h.connectionId);
    const real = (ref: string) => table[ref]!.split('.').pop()!;
    const put = async (ref: string, rows: Doc[]) => {
      for (const row of rows) await db.insertInto(real(ref)).values(row as never).execute();
    };
    await put('staff', [{ id: 1, name: 'Tina', user_id: id['tina'] }, { id: 2, name: 'Tom', user_id: id['tom'] }, { id: 3, name: 'Lina', user_id: id['lina'] }]);
    await put('courses', [{ id: 1, title: 'French A1' }, { id: 2, title: 'German B1' }]);
    await put('course_staff', [{ id: 1, course_id: 1, staff_id: 1, grades: 1 }, { id: 2, course_id: 2, staff_id: 2, grades: 1 }, { id: 3, course_id: 1, staff_id: 3, grades: 1 }]);
    const form = (key: string, kind: string, definition: string, by: string | null) => ({ id: key, title: key, slug: key, kind, state: 'draft', definition, settings: '{}', created_by_id: by });
    // Tom's quiz no assignment links yet; a quiz nobody is named as making; a plain form the reader made.
    await put('forms', [form('tq', 'quiz', QUIZ, id['tom']!)]);
    const lesson = (key: number, course: number) => ({ id: key, course_id: course, title: `Lesson ${String(key)}`, kind: 'quiz', attempts: 1, reveal: 'after_close', form_id: null, locked: 0 });
    await put('assignments', [lesson(1, 1), lesson(2, 2), lesson(3, 1), lesson(4, 1)]);
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
  });

  /** Publishing, as Forms' builder writes it: the questions frozen into the version answered, and the move to live. */
  const publish = (who: string, form: string) => as(who, 'PATCH', data('forms', `/${form}`), { values: { state: 'live', published: JSON.stringify({ definition: JSON.parse(QUIZ), settings: {} }), published_at: new Date().toISOString() } });

  it.skipIf(!available)('lets the quiz’s maker publish and key it before any lesson links it, and again once their own lesson does', async () => {
    const quiz = await makeQuiz('tina');
    expect(quiz.status, quiz.body).toBeLessThan(300);
    const keyed = await as('tina', 'PUT', keyRoute(quiz.key!), { key: KEY });
    expect(keyed.statusCode, keyed.body).toBe(200);
    const published = await publish('tina', quiz.key!);
    expect(published.statusCode, published.body).toBe(200);
    expect((await stored('forms', quiz.key!))['state']).toBe('live');
    const linked = await link('tina', 1, quiz.key!);
    expect(linked.statusCode, linked.body).toBe(200);
    const renamed = await as('tina', 'PATCH', data('forms', `/${quiz.key!}`), { values: { title: 'French A1 quiz' } });
    expect(renamed.statusCode, renamed.body).toBe(200);
  });

  it.skipIf(!available)('lets another teacher neither publish nor key it, nor the maker one of theirs', async () => {
    const quiz = await makeQuiz('tina');
    expect(quiz.status, quiz.body).toBeLessThan(300);
    expect((await publish('tom', quiz.key!)).statusCode).toBe(404);
    expect((await as('tom', 'PUT', keyRoute(quiz.key!), { key: KEY })).statusCode).toBe(404);
    expect((await stored('forms', quiz.key!))['state']).toBe('draft');
    expect((await publish('tina', 'tq')).statusCode).toBe(404);
    expect((await stored('forms', 'tq'))['state']).toBe('draft');
  });

  it.skipIf(!available)('changes no quiz for a person whose app reaches quizzes for reading alone, whatever Forms role they hold', async () => {
    const quiz = await makeQuiz('lina');
    expect(quiz.status, quiz.body).toBeLessThan(300);
    expect((await as('lina', 'GET', data('forms', `/${quiz.key!}`))).statusCode).toBe(200);
    // Forms' own update reaches no quiz, and the app's reach is the read's: the row is not there to change.
    expect((await publish('lina', quiz.key!)).statusCode).toBe(404);
    expect((await as('lina', 'PUT', keyRoute(quiz.key!), { key: KEY })).statusCode).toBe(404);
    expect((await stored('forms', quiz.key!))['state']).toBe('draft');
  });
});
