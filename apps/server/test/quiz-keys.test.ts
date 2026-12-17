// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A QUIZ'S KEY AND WHAT AN ATTEMPT HOLDS (plan 92, LA4), on the real server
 * over a forms add-on, its tables on each engine.
 *
 * The key route: read and written by a person who may change the form row
 * (the Super Admin, or a reach through the app's rows: `quiz-reach.test.ts`),
 * never by one who only reads forms, nor by a plain grant on the forms table,
 * which reaches no quiz at all (LA18); checked against the quiz's draft; refused for a form
 * that is no quiz; kept in the meta store and never in the add-on's tables;
 * the audit log keeps its hash, never the key.
 *
 * Once an attempt was drawn from a quiz: its key, its published copy, its
 * kind and its row are held, through every data route, for the Super Admin
 * too; its draft and its state stay the builder's; another quiz is not held.
 */
import { permissionsRepo, quizStoreRepo, rolesRepo, usersRepo } from '@adminium/meta';
import type { FormDefinitionInput } from '@adminium/add-on-contracts/forms';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { formsAddOn } from '../../../packages/manifest/test/forms-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { published } from './forms-door.helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const pk = { ref: 'id', type: 'int', role: 'pk' };
const en = (value: string) => ({ 'en-US': value });

function school(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'A small school.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.40', engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: { prefixed: true, tables: [{ ref: 'courses', columns: [pk, { ref: 'title', type: 'text', maxLength: 80 }] }] },
    pages: [{ ref: 'school-courses', template: 'page-crud', title: { key: 't', fallback: 'Courses' }, nav: { group: 'school', icon: 'home', order: 1 }, bindings: { rows: 'courses' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const QUIZ: FormDefinitionInput = {
  v: 1,
  kind: 'quiz',
  languages: ['en-US'],
  defaultLanguage: 'en-US',
  title: en('Unit 3 check'),
  questions: [
    { id: 'qcap', kind: 'one', required: true, label: en('The capital of France?'), choices: [{ id: 'paris', label: en('Paris') }, { id: 'lyon', label: en('Lyon') }] },
    { id: 'qword', kind: 'short', label: en('Past of "go"?') },
  ],
  ending: { kind: 'words', words: en('Handed in.') },
};
const ASK: FormDefinitionInput = { ...QUIZ, kind: 'form', title: en('Ask'), questions: [{ id: 'qname', kind: 'short', required: true, label: en('Your name') }] };
const KEY = { v: 1, questions: { qcap: { kind: 'one', right: 'paris' }, qword: { kind: 'short', accepted: ['went'], points: 2 } }, pass: 60 };

describe.each(LEGS)("a quiz's key, and what an attempt holds — %s", (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  let formsTable = '';
  const cookies: Record<string, string> = {};
  let signIns = 0;

  const as = (who: string, method: 'GET' | 'PUT' | 'PATCH' | 'DELETE' | 'POST', url: string, payload?: unknown) =>
    composed.app.inject({ method, url, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const keyUrl = (form: number | string) => `/api/v1/quiz-keys/${h.connectionId}/forms/${String(form)}`;
  const row = (id: number) => `/api/v1/data/${h.connectionId}/${formsTable}/${String(id)}`;
  const code = (reply: { body: string }): unknown => (JSON.parse(reply.body) as Doc).error?.code;
  const held = (reply: { statusCode: number; body: string }) => {
    expect(reply.statusCode, reply.body).toBe(409);
    expect(code(reply), reply.body).toBe('QUIZ_HAS_ATTEMPTS');
  };

  async function person(key: string, grants: string[], superAdmin = false): Promise<void> {
    const user = await usersRepo(h.meta).create({ email: `${key}@school.example`, name: key, passwordHash: await adminPasswordHash() });
    const role = superAdmin ? (await rolesRepo(h.meta).findBySlug('super-admin'))! : await rolesRepo(h.meta).create({ slug: `quiz-${key}`, name: `Quiz ${key}` });
    for (const one of matrixRowsFromGrants(grants).rows) await permissionsRepo(h.meta).grant(role.id, one.resourceKind, one.resourceRef, one.actions as never);
    await rolesRepo(h.meta).assignToUser(user.id, role.id);
    signIns += 1;
    const res = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.9.0.${String(signIns)}`, payload: { email: `${key}@school.example`, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    cookies[key] = sessionCookie(res.headers['set-cookie']);
  }

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(school());
    expect((await h.install('school', '1.0.0')).statusCode).toBe(200);
    await h.stageAddOn(formsAddOn(), { bundled: true });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'forms', version: '1.0.0', attachTo: ['school'] } });
    expect(added.statusCode, added.body).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'forms', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('forms', '1.0.0')).integrity });
    formsTable = (await h.meta.db.selectFrom('adminium_app_tables').select(['tableName']).where('appKey', '=', 'forms').where('ref', '=', 'forms').executeTakeFirstOrThrow()).tableName;
    const { db } = await h.manager.data(h.connectionId);
    const insert = async (id: number, slug: string, kind: string, definition: FormDefinitionInput) =>
      db.insertInto(formsTable).values({ id: String(id), title: slug, slug, kind, state: 'live', definition: JSON.stringify(definition), settings: '{}', published: published(definition, {}) } as never).execute();
    await insert(1, 'unit-quiz', 'quiz', QUIZ);
    await insert(2, 'other-quiz', 'quiz', QUIZ);
    await insert(3, 'ask', 'form', ASK);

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

    await person('root', [], true);
    await person('reader', [`table:${h.connectionId}:*:read`]);
    await person('editor', [`table:${h.connectionId}:*:read`, `table:${h.connectionId}:*:update`, `table:${h.connectionId}:*:delete`]);
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
  });

  it.skipIf(!available)('answers a quiz with no key to the Super Admin; a plain grant reaches no quiz to change', async () => {
    const read = await as('root', 'GET', keyUrl(1));
    expect(read.statusCode, read.body).toBe(200);
    expect((read.json() as Doc).data).toEqual({ key: null, sample: false, attempts: 0, issues: [] });
    expect((await as('editor', 'GET', keyUrl(1))).statusCode).toBe(404);
    expect((await as('editor', 'PUT', keyUrl(1), { key: KEY })).statusCode).toBe(404);
  });

  it.skipIf(!available)('answers as if there were no quiz to one who only reads forms, and to a wrong add-on, form or database', async () => {
    expect((await as('reader', 'GET', keyUrl(1))).statusCode).toBe(404);
    expect((await as('reader', 'PUT', keyUrl(1), { key: KEY })).statusCode).toBe(404);
    expect((await as('root', 'GET', `/api/v1/quiz-keys/${h.connectionId}/nothing/1`)).statusCode).toBe(404);
    expect((await as('root', 'GET', keyUrl(99))).statusCode).toBe(404);
    expect((await as('root', 'GET', keyUrl('x1'))).statusCode).toBe(404);
    expect((await as('root', 'GET', `/api/v1/quiz-keys/nowhere/forms/1`)).statusCode).toBe(404);
    expect((await composed.app.inject({ method: 'GET', url: keyUrl(1) })).statusCode).toBe(401);
  });

  it.skipIf(!available)("refuses a key that does not fit the quiz's questions, and a key for a form", async () => {
    const wrong = await as('root', 'PUT', keyUrl(1), { key: { ...KEY, questions: { qcap: { kind: 'one', right: 'rome' } } } });
    expect(wrong.statusCode, wrong.body).toBe(422);
    expect(JSON.stringify((wrong.json() as Doc).error.details.issues)).toContain('key-choice');
    expect(JSON.stringify((wrong.json() as Doc).error.details.issues)).toContain('key-missing');
    const shapeless = await as('root', 'PUT', keyUrl(1), { key: { v: 2 } });
    expect(shapeless.statusCode, shapeless.body).toBe(422);
    const form = await as('root', 'PUT', keyUrl(3), { key: KEY });
    expect(form.statusCode, form.body).toBe(422);
    expect(JSON.stringify((form.json() as Doc).error.details.issues)).toContain('key-not-quiz');
  });

  it.skipIf(!available)('keeps a fitting key apart from the add-on, and logs its hash, never the key', async () => {
    const written = await as('root', 'PUT', keyUrl(1), { key: KEY });
    expect(written.statusCode, written.body).toBe(200);
    const read = await as('root', 'GET', keyUrl(1));
    expect((read.json() as Doc).data.key).toMatchObject({ v: 1, pass: 60, questions: { qcap: { kind: 'one', right: 'paris', points: 1 }, qword: { accepted: ['went'], points: 2 } } });
    const kept = await quizStoreRepo(h.meta).keyOf({ connectionId: h.connectionId, addOn: 'forms', formKey: '1' });
    expect(kept?.sample).toBe(false);
    // Nothing of the key in the add-on's own row.
    const stored = JSON.stringify(await h.rows(`SELECT * FROM ${formsTable} WHERE id = '1'`));
    expect(stored).not.toContain('went');
    const logged = JSON.stringify(await h.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', 'in', ['quiz.key.read', 'quiz.key.written']).execute());
    expect(logged).toContain(kept!.hash);
    expect(logged).not.toContain('went');
    expect(logged).not.toContain('paris');
  });

  it.skipIf(!available)('holds the key, the published copy, the kind and the row once an attempt was drawn; the draft and the state stay the builder\'s', async () => {
    await quizStoreRepo(h.meta).keepDraw({ connectionId: h.connectionId, app: 'school', attemptTable: 'attempts', attemptKey: '1', addOn: 'forms', formKey: '1', copy: '{}', copyHash: 'a'.repeat(64) });
    expect(((await as('root', 'GET', keyUrl(1))).json() as Doc).data.attempts).toBe(1);
    held(await as('root', 'PUT', keyUrl(1), { key: KEY }));
    held(await as('root', 'PATCH', row(1), { values: { published: published({ ...QUIZ, title: en('Changed') }, {}) } }));
    held(await as('root', 'PATCH', row(1), { values: { kind: 'form' } }));
    held(await as('root', 'DELETE', row(1)));
    held(await as('root', 'DELETE', `${row(1)}?confirm=true`));
    // A plain grant reaches no quiz: not there to it, held or not.
    expect((await as('editor', 'PATCH', row(1), { values: { kind: 'form' } })).statusCode).toBe(404);
    expect((await as('editor', 'DELETE', `${row(1)}?confirm=true`)).statusCode).toBe(404);
    held(await as('root', 'POST', `/api/v1/data/${h.connectionId}/${formsTable}/bulk`, { action: 'delete', ids: [1] }));
    held(await as('root', 'POST', `/api/v1/data/${h.connectionId}/${formsTable}/bulk`, { action: 'update', ids: [1], values: { kind: 'survey' } }));
    // The builder's draft and the form's state are not what an attempt was drawn from.
    const draft = await as('root', 'PATCH', row(1), { values: { definition: JSON.stringify({ ...QUIZ, title: en('Next term') }) } });
    expect(draft.statusCode, draft.body).toBe(200);
    const closed = await as('root', 'PATCH', row(1), { values: { state: 'closed' } });
    expect(closed.statusCode, closed.body).toBe(200);
    const rows = await h.rows(`SELECT kind, published FROM ${formsTable} WHERE id = '1'`);
    expect(rows[0]!['kind']).toBe('quiz');
    expect(JSON.stringify(rows[0]!['published'])).toContain('Unit 3 check');
    // Another quiz, with no attempt, is not held.
    const other = await as('root', 'PATCH', row(2), { values: { published: published({ ...QUIZ, title: en('Changed') }, {}) } });
    expect(other.statusCode, other.body).toBe(200);
    expect((await as('root', 'PUT', keyUrl(2), { key: KEY })).statusCode).toBe(200);
    expect((await as('editor', 'DELETE', row(3))).statusCode).toBeLessThan(300);
  });
});
