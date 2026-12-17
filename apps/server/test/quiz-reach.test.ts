// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TEACHER SEES THEIR OWN COURSES' QUIZZES, AND NOBODY ELSE ANY (plan 92,
 * LA18), on the real server over a forms add-on and a school, each engine.
 *
 * A forms add-on's rows are install-wide: every app shares them. A quiz
 * among them, and every answer to one, is reached only through an app's rows
 * that link to it (a role's `host` reach) or by the Super Admin:
 *
 *  - a teacher reaches the quizzes the assignments of their own courses link
 *    to, and their answers; another course's, an unlinked one, and the plain
 *    forms of the install, not;
 *  - a person with a plain read of every table (Forms' own reader, say)
 *    reaches every plain form and answer, and no quiz, and no answer to one;
 *  - the Super Admin reaches every row;
 *  - one quiz out of reach answers as not there, to a read, a change and the
 *    key route alike.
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

// The quiz word's floor: this server is the release that brings it.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const QUIZ = JSON.stringify({ v: 1, kind: 'quiz', languages: ['en-US'], defaultLanguage: 'en-US', title: { 'en-US': 'Quiz' }, questions: [{ id: 'qa', kind: 'short', label: { 'en-US': 'A?' } }], ending: { kind: 'words', words: { 'en-US': 'Done.' } } });
const FORM = QUIZ.replace('"quiz"', '"form"');

describe.each(LEGS)("who reaches a quiz of the forms add-on (LA18) — %s", (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  const table: Record<string, string> = {};
  const id: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  let signIns = 0;

  const get = (who: string, url: string) => composed.app.inject({ method: 'GET', url, headers: { cookie: cookies[who]! } });
  const send = (who: string, method: 'PATCH' | 'DELETE', url: string, payload?: unknown) => composed.app.inject({ method, url, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const data = (ref: string, rest = '') => `/api/v1/data/${h.connectionId}/${table[ref]!}${rest}`;
  const keys = async (who: string, ref: string): Promise<string[]> => {
    const reply = await get(who, `${data(ref)}?limit=100`);
    expect(reply.statusCode, reply.body).toBe(200);
    return ((reply.json() as Doc).data as Doc[]).map((row) => String(row['id'])).sort();
  };

  async function person(key: string, opts: { grants?: string[]; superAdmin?: boolean; appRole?: string }): Promise<string> {
    const user = await usersRepo(h.meta).create({ email: `${key}@school.example`, name: key, passwordHash: await adminPasswordHash() });
    if (opts.superAdmin === true) await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    if (opts.appRole !== undefined) await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug(roleSlugFor('school', opts.appRole)))!.id);
    if (opts.grants !== undefined) {
      const role = await rolesRepo(h.meta).create({ slug: `reach-${key}`, name: `Reach ${key}` });
      for (const one of matrixRowsFromGrants(opts.grants).rows) await permissionsRepo(h.meta).grant(role.id, one.resourceKind, one.resourceRef, one.actions as never);
      await rolesRepo(h.meta).assignToUser(user.id, role.id);
    }
    signIns += 1;
    const res = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.7.0.${String(signIns)}`, payload: { email: `${key}@school.example`, password: ADMIN_PASSWORD } });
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
    for (const ref of ['staff', 'courses', 'course_staff', 'assignments']) table[ref] = await named('school', ref);
    table['forms'] = await named('forms', 'forms');
    table['answers'] = await named('forms', 'answers');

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
    id['reader'] = await person('reader', { grants: [`table:${h.connectionId}:*:read`, `table:${h.connectionId}:*:update`] });

    const { db } = await h.manager.data(h.connectionId);
    const real = (ref: string) => table[ref]!.split('.').pop()!;
    const put = async (ref: string, rows: Doc[]) => {
      for (const row of rows) await db.insertInto(real(ref)).values(row as never).execute();
    };
    await put('staff', [{ id: 1, name: 'Tina', user_id: id['tina'] }, { id: 2, name: 'Tom', user_id: id['tom'] }]);
    await put('courses', [{ id: 1, title: 'French A1' }, { id: 2, title: 'German B1' }]);
    await put('course_staff', [{ id: 1, course_id: 1, staff_id: 1, grades: 1 }, { id: 2, course_id: 2, staff_id: 2, grades: 1 }]);
    const form = (key: string, kind: string, definition: string) => ({ id: key, title: key, slug: key, kind, state: 'live', definition, settings: '{}' });
    await put('forms', [form('f1', 'quiz', QUIZ), form('f2', 'quiz', QUIZ), form('f3', 'form', FORM), form('f4', 'quiz', QUIZ)]);
    await put('assignments', [{ id: 1, course_id: 1, title: 'Unit 1', kind: 'quiz', attempts: 1, reveal: 'after_close', form_id: 'f1', locked: 0 }, { id: 2, course_id: 2, title: 'Unit 1', kind: 'quiz', attempts: 1, reveal: 'after_close', form_id: 'f2', locked: 0 }]);
    const answer = (key: string, formKey: string) => ({ id: key, form_id: formKey, submitted_at: dialect === 'mysql' ? '2026-12-01 09:00:00' : '2026-12-01T09:00:00.000Z', language: 'en-US', values: '{}', confirm: 'none' });
    await put('answers', [answer('a1', 'f1'), answer('a2', 'f2'), answer('a3', 'f3'), answer('a4', 'f4')]);
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
  });

  it.skipIf(!available)("reaches a teacher's own courses' quizzes, and their answers, and nothing else of the add-on", async () => {
    expect(await keys('tina', 'forms')).toEqual(['f1']);
    expect(await keys('tom', 'forms')).toEqual(['f2']);
    expect(await keys('tina', 'answers')).toEqual(['a1']);
    expect(await keys('tom', 'answers')).toEqual(['a2']);
  });

  it.skipIf(!available)('reaches no quiz, and no answer to one, through a plain grant', async () => {
    expect(await keys('reader', 'forms')).toEqual(['f3']);
    expect(await keys('reader', 'answers')).toEqual(['a3']);
  });

  it.skipIf(!available)('reaches every row for the Super Admin', async () => {
    expect(await keys('root', 'forms')).toEqual(['f1', 'f2', 'f3', 'f4']);
    expect(await keys('root', 'answers')).toEqual(['a1', 'a2', 'a3', 'a4']);
  });

  it.skipIf(!available)('answers a quiz out of reach as not there: a read, a change, the key route', async () => {
    expect((await get('tina', data('forms', '/f1'))).statusCode).toBe(200);
    expect((await get('tina', data('forms', '/f2'))).statusCode).toBe(404);
    expect((await get('reader', data('forms', '/f1'))).statusCode).toBe(404);
    expect((await get('reader', data('answers', '/a1'))).statusCode).toBe(404);
    const changed = await send('reader', 'PATCH', data('forms', '/f1'), { values: { title: 'Mine now' } });
    expect(changed.statusCode, changed.body).toBe(404);
    expect((await send('tina', 'PATCH', data('forms', '/f2'), { values: { title: 'Mine now' } })).statusCode).toBe(404);
    const own = await send('tina', 'PATCH', data('forms', '/f1'), { values: { title: 'Unit 1 check' } });
    expect(own.statusCode, own.body).toBe(200);
    expect((await get('tina', `/api/v1/quiz-keys/${h.connectionId}/forms/f1`)).statusCode).toBe(200);
    expect((await get('tina', `/api/v1/quiz-keys/${h.connectionId}/forms/f2`)).statusCode).toBe(404);
    expect((await get('reader', `/api/v1/quiz-keys/${h.connectionId}/forms/f1`)).statusCode).toBe(404);
  });

  it.skipIf(!available)("follows the link as it changes: an assignment moved to another course takes its quiz with it", async () => {
    const { db } = await h.manager.data(h.connectionId);
    await db.updateTable(table['assignments']!.split('.').pop()!).set({ course_id: 2 } as never).where('id', '=', 1 as never).execute();
    expect(await keys('tina', 'forms')).toEqual([]);
    expect(await keys('tom', 'forms')).toEqual(['f1', 'f2']);
    await db.updateTable(table['assignments']!.split('.').pop()!).set({ course_id: 1 } as never).where('id', '=', 1 as never).execute();
  });
});
