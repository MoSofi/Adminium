// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE QUIZ DOOR (plan 92, LA4), on the real server over a school and a forms
 * add-on, each engine: a student's goes at a quiz through their own
 * signed-in session, and the attacker's list.
 *
 *  - one open go: a second start answers the first; two starts at once make
 *    one row;
 *  - the tries are counted at start;
 *  - the questions go out without their key; the result shows the right
 *    answers only by the reveal rule;
 *  - saves stop at the end; a hand-in is taken up to 30 s past it, never
 *    later; a go left open is handed in with what was saved, at the next read;
 *  - a hand-in twice is once;
 *  - a quiz not open, closed, with no key, or longer than the session: refused;
 *  - a stranger, a session that only found the person, no session, someone
 *    else's go by its number: the one 404 (or "confirm the code first");
 *  - the answers kept by the forms add-on, scored; the copy's hash kept.
 */
import { quizKeySchema, type FormDefinitionInput, type QuizKeyInput } from '@adminium/add-on-contracts/forms';
import { parseDatabaseModel } from '@adminium/engine';
import { publicSessionsRepo, quizStoreRepo, rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { quizFormsAddOn, schoolManifest } from '../../../packages/manifest/test/quiz-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { roleSlugFor } from '../src/apps/manifest-roles.js';
import { hashPublishableKey } from '../src/public-api/keys.js';
import { hashOf } from '../src/quizzes/keys.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { published } from './forms-door.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

// The quiz word's floor: this server is the release that brings it.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const en = (value: string) => ({ 'en-US': value });
const choices = (...ids: string[]) => ids.map((id) => ({ id, label: en(id) }));
const quiz = (essay: boolean): FormDefinitionInput => ({
  v: 1,
  kind: 'quiz',
  languages: ['en-US'],
  defaultLanguage: 'en-US',
  title: en('Unit 3'),
  questions: [
    { id: 'qcap', kind: 'one', label: en('Capital?'), choices: choices('paris', 'lyon') },
    { id: 'qgo', kind: 'short', label: en('Past of go?') },
    ...(essay ? [{ id: 'qwhy', kind: 'long' as const, label: en('Why?') }] : []),
  ],
  ending: { kind: 'words', words: en('Handed in.') },
});
const KEY: QuizKeyInput = { v: 1, questions: { qcap: { kind: 'one', right: 'paris' }, qgo: { kind: 'short', accepted: ['went'], points: 2 } }, pass: 50 };
const ESSAY_KEY: QuizKeyInput = { ...KEY, questions: { ...KEY.questions, qwhy: { kind: 'long', points: 4 } } };
const FORM: FormDefinitionInput = { v: 1, kind: 'form', languages: ['en-US'], defaultLanguage: 'en-US', title: en('Ask'), questions: [{ id: 'qa', kind: 'short', label: en('A?') }], ending: { kind: 'words', words: en('Done.') } };

describe.each(LEGS)('the quiz door — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let attemptsTable = '';
  let answersTable = '';
  let attemptsTableId = '';
  const sessions: Record<string, string> = {};
  let at = 0;
  const fresh = () => {
    at += 1;
    return `10.8.${String(Math.floor(at / 200))}.${String(at % 200)}`;
  };

  const url = (assignment: number, rest = '') => `/api/v1/public/records/school_assignments/${String(assignment)}/quiz${rest}`;
  const call = (method: 'GET' | 'POST' | 'PUT', path: string, who: string | null, payload?: unknown) =>
    served.composed.app.inject({ method, url: path, remoteAddress: fresh(), headers: served.headers(who === null ? undefined : sessions[who]), ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const code = (reply: { body: string }) => (JSON.parse(reply.body) as Doc).error?.code as string | undefined;
  const reason = (reply: { body: string }) => (JSON.parse(reply.body) as Doc).error?.params?.reason as string | undefined;
  const refused = (reply: { statusCode: number; body: string }, why: string) => {
    expect(reply.statusCode, reply.body).toBe(409);
    expect(code(reply)).toBe('PUBLIC_QUIZ_REFUSED');
    expect(reason(reply)).toBe(why);
  };
  /** A moment as each engine's driver takes it: SQLite binds no Date; MySQL's driver spells one on this server's clock, as Adminium does. */
  const stamp = (ms: number): unknown => (dialect === 'sqlite' ? new Date(ms).toISOString() : new Date(ms));
  const attemptRows = async (assignment: number, person: number) =>
    h.rows(`SELECT * FROM ${attemptsTable} WHERE assignment_id = ${String(assignment)} AND person_id = ${String(person)} ORDER BY n`);
  /** Moves a go's end, through the data connection. */
  const endsIn = async (assignment: number, person: number, n: number, ms: number) => {
    const { db } = await h.manager.data(h.connectionId);
    await db
      .updateTable(attemptsTable)
      .set({ ends_at: stamp(Date.now() + ms) } as never)
      .where('assignment_id' as never, '=', assignment as never)
      .where('person_id' as never, '=', person as never)
      .where('n' as never, '=', n as never)
      .execute();
  };

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(schoolManifest());
    const installed = await h.install('school', '1.0.0', { publicAccess: true });
    expect(installed.statusCode, installed.body).toBe(200);
    const keyId = (installed.json() as { publicAccess: { keyId: string } }).publicAccess.keyId;
    await h.stageAddOn(quizFormsAddOn(), { bundled: true });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'forms', version: '1.0.0', attachTo: ['school'] } });
    expect(added.statusCode, added.body).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'forms', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('forms', '1.0.0')).integrity });
    // The feature that needs the forms add-on is on once it is attached; asked of the model, as installed.
    const model = parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema);
    const named = async (app: string, ref: string) => (await h.meta.db.selectFrom('adminium_app_tables').select(['tableName']).where('appKey', '=', app).where('ref', '=', ref).executeTakeFirstOrThrow()).tableName.split('.').pop()!;
    attemptsTable = await named('school', 'attempts');
    answersTable = await named('forms', 'answers');
    attemptsTableId = model.tables.find((one) => one.name === attemptsTable)!.id;

    const { db } = await h.manager.data(h.connectionId);
    const put = async (ref: string, app: string, rows: Doc[]) => {
      const table = await named(app, ref);
      for (const row of rows) await db.insertInto(table).values(row as never).execute();
    };
    const form = (key: string, kind: string, definition: FormDefinitionInput) => ({ id: key, title: key, slug: key, kind, state: 'live', definition: JSON.stringify(definition), settings: '{}', published: published(definition, {}) });
    await put('forms', 'forms', [form('f1', 'quiz', quiz(false)), form('f2', 'quiz', quiz(true)), form('f3', 'quiz', quiz(false)), form('f4', 'form', FORM)]);
    const store = quizStoreRepo(h.meta);
    await store.writeKey({ connectionId: h.connectionId, addOn: 'forms', formKey: 'f1', key: JSON.stringify(quizKeySchema.parse(KEY)), hash: 'a'.repeat(64), sample: false, updatedBy: null });
    await store.writeKey({ connectionId: h.connectionId, addOn: 'forms', formKey: 'f2', key: JSON.stringify(quizKeySchema.parse(ESSAY_KEY)), hash: 'b'.repeat(64), sample: false, updatedBy: null });

    await put('students', 'school', [{ id: 1, name: 'Ada', email: 'ada@school.example' }, { id: 2, name: 'Ben', email: 'ben@school.example' }, { id: 3, name: 'Cal', email: 'cal@school.example' }]);
    await put('courses', 'school', [{ id: 1, title: 'French A1' }]);
    const day = 86_400_000;
    const assignment = (id: number, form: string, extra: Doc = {}) => ({ id, course_id: 1, title: `Unit ${String(id)}`, kind: 'quiz', attempts: 1, minutes: 20, reveal: 'after_close', form_id: form, locked: 0, ...extra });
    await put('assignments', 'school', [
      assignment(1, 'f1', { attempts: 2, reveal: 'after_hand_in' }),
      assignment(2, 'f2', { minutes: null, due_at: stamp(Date.now() + day) }),
      assignment(3, 'f3'),
      assignment(4, 'f1', { opens_at: stamp(Date.now() + day) }),
      assignment(5, 'f1', { due_at: stamp(Date.now() - day) }),
      assignment(6, 'f1', { minutes: 120 }),
      assignment(7, 'f1'),
      assignment(8, 'f1'),
    ]);

    served = await servePublic(h as never, keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    for (const [who, email, verified] of [['ada', 'ada@school.example', true], ['ben', 'ben@school.example', true], ['cal', 'cal@school.example', false]] as const) {
      const claimed = await served.composed.app.inject({ method: 'POST', url: '/api/v1/public/claim', remoteAddress: fresh(), headers: served.headers(), payload: { match: { email } } });
      expect(claimed.statusCode, claimed.body).toBe(200);
      sessions[who] = (claimed.json() as Doc).data.session;
      // The code confirmed: a session that proved the mailbox, for half an hour.
      if (verified) {
        const row = await publicSessionsRepo(h.meta).findValid(hashPublishableKey(sessions[who]!));
        await publicSessionsRepo(h.meta).raise(row!.id, 'verified', Date.now() + 30 * 60_000);
      }
    }
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('tells the rules and whether one may start, to the person signed in, and to nobody else', async () => {
    const state = await call('GET', url(1), 'ada');
    expect(state.statusCode, state.body).toBe(200);
    expect((state.json() as Doc).data).toMatchObject({ attempts: 2, used: 0, minutes: 20, reveal: 'after_hand_in', goes: [], open: null, start: true, why: null });
    const unproved = await call('GET', url(1), 'cal');
    expect(unproved.statusCode, unproved.body).toBe(403);
    expect(code(unproved)).toBe('PUBLIC_CLAIM_LEVEL');
    expect((await call('GET', url(1), null)).statusCode).toBe(404);
    expect((await call('GET', url(99), 'ada')).statusCode).toBe(404);
    expect((await call('POST', url(1, '/attempts'), null)).statusCode).toBe(404);
  });

  it.skipIf(!available)('starts one go, answers it again while open, and asks its questions without their key', async () => {
    const started = await call('POST', url(1, '/attempts'), 'ada');
    expect(started.statusCode, started.body).toBe(201);
    const attempt = (started.json() as Doc).data.attempt;
    expect(attempt).toMatchObject({ n: 1, state: 'open', handedInAt: null });
    const minutes = (Date.parse(attempt.endsAt) - Date.parse(attempt.startedAt)) / 60_000;
    expect(minutes).toBeCloseTo(20, 0);
    const again = await call('POST', url(1, '/attempts'), 'ada');
    expect(again.statusCode, again.body).toBe(200);
    expect((again.json() as Doc).data.attempt.n).toBe(1);
    expect(await attemptRows(1, 1)).toHaveLength(1);

    const read = await call('GET', url(1, '/attempts/1'), 'ada');
    expect(read.statusCode, read.body).toBe(200);
    expect((read.json() as Doc).data.questions.map((q: Doc) => q.id)).toEqual(['qcap', 'qgo']);
    expect(read.body).not.toContain('went');
    expect(read.body).not.toContain('"right"');
    // The copy is kept apart, its hash on the row; the host is locked.
    const row = (await attemptRows(1, 1))[0]!;
    const draw = await quizStoreRepo(h.meta).drawOf({ connectionId: h.connectionId, app: 'school', attemptTable: (await h.meta.db.selectFrom('adminium_quiz_draws').select('attemptTable').executeTakeFirstOrThrow()).attemptTable, attemptKey: String(row['id']) });
    expect(draw?.copyHash).toBe(row['copy_hash']);
    expect(hashOf(draw!.copy)).toBe(row['copy_hash']);
    expect(JSON.stringify(row)).not.toContain('went');
  });

  it.skipIf(!available)("saves answers by their shape only, and refuses another's go by its number", async () => {
    const saved = await call('PUT', url(1, '/attempts/1/answers'), 'ada', { answers: { qcap: 'paris', qgo: 'Went' } });
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.body).not.toContain('went');
    const odd = await call('PUT', url(1, '/attempts/1/answers'), 'ada', { answers: { qcap: 'rome' } });
    expect(odd.statusCode, odd.body).toBe(400);
    expect((await call('GET', url(1, '/attempts/1'), 'ben')).statusCode).toBe(404);
    expect((await call('PUT', url(1, '/attempts/1/answers'), 'ben', { answers: { qcap: 'lyon' } })).statusCode).toBe(404);
    expect((await call('GET', url(1, '/attempts/2'), 'ada')).statusCode).toBe(404);
  });

  it.skipIf(!available)('hands in once, scores it, keeps the answers with the forms add-on, and shows the right ones by the reveal rule', async () => {
    const handed = await call('POST', url(1, '/attempts/1/hand-in'), 'ada', {});
    expect(handed.statusCode, handed.body).toBe(200);
    const result = (handed.json() as Doc).data;
    expect(result).toMatchObject({ attempt: { n: 1, state: 'scored' }, score: 3, scoreOf: 3, passed: true, waiting: false, revealed: true });
    expect(result.questions).toEqual([
      { id: 'qcap', answer: 'paris', worth: 1, got: 1, right: 'paris' },
      { id: 'qgo', answer: 'Went', worth: 2, got: 2, right: ['went'] },
    ]);
    const again = await call('POST', url(1, '/attempts/1/hand-in'), 'ada', { answers: { qcap: 'lyon' } });
    expect(again.statusCode, again.body).toBe(200);
    expect((again.json() as Doc).data.score).toBe(3);
    refused(await call('PUT', url(1, '/attempts/1/answers'), 'ada', { answers: { qcap: 'lyon' } }), 'not-open-attempt');
    const row = (await attemptRows(1, 1))[0]!;
    expect(row['state']).toBe('scored');
    expect(Number(row['score'])).toBe(3);
    const kept = await h.rows(`SELECT * FROM ${answersTable} WHERE id = '${String(row['response_id'])}'`);
    expect(kept).toHaveLength(1);
    expect(kept[0]!['form_id']).toBe('f1');
    expect(Number(kept[0]!['score_of'])).toBe(3);
    // How the go went, on the forms add-on's row (CR-FORMS-2): which go, passed, and no essay waits.
    expect(Number(kept[0]!['attempt'])).toBe(1);
    expect([true, 1, '1']).toContain(kept[0]!['passed']);
    expect([false, 0, '0']).toContain(kept[0]!['essay_waiting']);
  });

  it.skipIf(!available)('counts the tries at start, and closes a go left open with what was saved', async () => {
    const second = await call('POST', url(1, '/attempts'), 'ada');
    expect(second.statusCode, second.body).toBe(201);
    expect((second.json() as Doc).data.attempt.n).toBe(2);
    expect((await call('PUT', url(1, '/attempts/2/answers'), 'ada', { answers: { qcap: 'lyon', qgo: 'goed' } })).statusCode).toBe(200);
    // The clock ran out a minute ago, past the grace: the next read hands it in.
    await endsIn(1, 1, 2, -60_000);
    const state = (await call('GET', url(1), 'ada')).json() as Doc;
    expect(state.data.goes.map((go: Doc) => go.state)).toEqual(['scored', 'scored']);
    expect(state.data).toMatchObject({ used: 2, start: false, why: 'no-tries' });
    expect(Number((await attemptRows(1, 1))[1]!['score'])).toBe(0);
    refused(await call('POST', url(1, '/attempts'), 'ada'), 'no-tries');
  });

  it.skipIf(!available)('refuses a save past the end, takes a hand-in within the grace, and none after it', async () => {
    expect((await call('POST', url(7, '/attempts'), 'ben')).statusCode).toBe(201);
    expect((await call('PUT', url(7, '/attempts/1/answers'), 'ben', { answers: { qcap: 'paris' } })).statusCode).toBe(200);
    await endsIn(7, 2, 1, -5_000);
    refused(await call('PUT', url(7, '/attempts/1/answers'), 'ben', { answers: { qcap: 'lyon' } }), 'time-up');
    await endsIn(7, 2, 1, -45_000);
    refused(await call('POST', url(7, '/attempts/1/hand-in'), 'ben', { answers: { qcap: 'lyon', qgo: 'went' } }), 'time-up');
    // Closed with what was saved before the end, never what came late.
    const row = (await attemptRows(7, 2))[0]!;
    expect(row['state']).toBe('scored');
    expect(Number(row['score'])).toBe(1);
    // Within the grace, it is taken.
    expect((await call('POST', url(8, '/attempts'), 'ada')).statusCode).toBe(201);
    await endsIn(8, 1, 1, -10_000);
    const late = await call('POST', url(8, '/attempts/1/hand-in'), 'ada', { answers: { qcap: 'paris', qgo: 'went' } });
    expect(late.statusCode, late.body).toBe(200);
    // after_close, and it is not closed: no answers shown yet, the score is.
    expect((late.json() as Doc).data).toMatchObject({ score: 3, revealed: false, questions: null });
    expect(late.body).not.toContain('went');
  });

  it.skipIf(!available)('makes one go of two starts at once', async () => {
    const [one, two] = await Promise.all([call('POST', url(8, '/attempts'), 'ben'), call('POST', url(8, '/attempts'), 'ben')]);
    expect([one.statusCode, two.statusCode].sort()).toEqual([200, 201]);
    expect((one.json() as Doc).data.attempt.n).toBe(1);
    expect((two.json() as Doc).data.attempt.n).toBe(1);
    expect(await attemptRows(8, 2)).toHaveLength(1);
  });

  it.skipIf(!available)('leaves a long answer waiting for a mark, and shows no score or answers until then', async () => {
    expect((await call('POST', url(2, '/attempts'), 'ada')).statusCode).toBe(201);
    const handed = await call('POST', url(2, '/attempts/1/hand-in'), 'ada', { answers: { qcap: 'paris', qgo: 'went', qwhy: 'Because.' } });
    expect(handed.statusCode, handed.body).toBe(200);
    expect((handed.json() as Doc).data).toMatchObject({ attempt: { state: 'handed_in' }, score: null, passed: null, waiting: true, revealed: false, questions: null });
    const row = (await attemptRows(2, 1))[0]!;
    expect(row['state']).toBe('handed_in');
    expect([true, 1, '1']).toContain(row['essay_waiting']);
  });

  it.skipIf(!available)('reads a go again in a new session, on the clock it started with', async () => {
    const before = (await attemptRows(2, 1))[0]!;
    const claimed = await served.composed.app.inject({ method: 'POST', url: '/api/v1/public/claim', remoteAddress: fresh(), headers: served.headers(), payload: { match: { email: 'ada@school.example' } } });
    sessions['ada2'] = (claimed.json() as Doc).data.session;
    const row = await publicSessionsRepo(h.meta).findValid(hashPublishableKey(sessions['ada2']!));
    await publicSessionsRepo(h.meta).raise(row!.id, 'verified', Date.now() + 30 * 60_000);
    const read = await call('GET', url(2, '/attempts/1'), 'ada2');
    expect(read.statusCode, read.body).toBe(200);
    expect(String((await attemptRows(2, 1))[0]!['ends_at'])).toBe(String(before['ends_at']));
  });

  it.skipIf(!available)('is graded by a teacher whose listing grades the course, and by nobody else (LA5)', async () => {
    const cookies: Record<string, string> = {};
    const { db } = await h.manager.data(h.connectionId);
    const named = async (ref: string) => (await h.meta.db.selectFrom('adminium_app_tables').select(['tableName']).where('appKey', '=', 'school').where('ref', '=', ref).executeTakeFirstOrThrow()).tableName.split('.').pop()!;
    let n = 0;
    for (const [key, grades] of [['tina', true], ['tom', false]] as const) {
      const user = await usersRepo(h.meta).create({ email: `${key}@staff.example`, name: key, passwordHash: await adminPasswordHash() });
      await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug(roleSlugFor('school', 'teacher')))!.id);
      n += 1;
      await db.insertInto(await named('staff')).values({ id: n, name: key, user_id: user.id } as never).execute();
      await db.insertInto(await named('course_staff')).values({ id: n, course_id: 1, staff_id: n, grades: dialect === 'postgres' ? grades : Number(grades) } as never).execute();
      const signed = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: fresh(), payload: { email: `${key}@staff.example`, password: ADMIN_PASSWORD } });
      expect(signed.statusCode, signed.body).toBe(200);
      cookies[key] = sessionCookie(signed.headers['set-cookie']);
    }
    const go = (await attemptRows(2, 1))[0]!;
    // Before a person grades it, the forms add-on's row says an essay waits and no pass yet.
    const waiting = (await h.rows(`SELECT attempt, passed, essay_waiting FROM ${answersTable} WHERE id = '${String(go['response_id'])}'`))[0]!;
    expect(Number(waiting['attempt'])).toBe(1);
    expect(waiting['passed']).toBeNull();
    expect([true, 1, '1']).toContain(waiting['essay_waiting']);
    const goUrl = `/api/v1/quiz-attempts/${h.connectionId}/${encodeURIComponent(attemptsTableId)}/${String(go['id'])}`;
    const staff = (who: string, method: 'GET' | 'PUT', path: string, payload?: unknown) =>
      served.composed.app.inject({ method, url: path, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });

    // Tom teaches the course and does not grade it: the go is not there to him.
    expect((await staff('tom', 'GET', goUrl)).statusCode).toBe(404);
    expect((await staff('tom', 'PUT', `${goUrl}/grades`, { points: { qwhy: 4 } })).statusCode).toBe(404);
    const marking = await staff('tina', 'GET', goUrl);
    expect(marking.statusCode, marking.body).toBe(200);
    const seen = (marking.json() as Doc).data;
    expect(seen).toMatchObject({ attempt: { state: 'handed_in' }, waiting: ['qwhy'] });
    expect(seen.questions.find((one: Doc) => one.question.id === 'qwhy')).toMatchObject({ answer: 'Because.', worth: 4, got: null, byHand: true, right: null });
    expect(seen.questions.find((one: Doc) => one.question.id === 'qcap')).toMatchObject({ answer: 'paris', got: 1, byHand: false, right: 'paris' });

    // Points only for a question a person grades, from 0 to its worth.
    expect((await staff('tina', 'PUT', `${goUrl}/grades`, { points: { qcap: 0 } })).statusCode).toBe(422);
    expect((await staff('tina', 'PUT', `${goUrl}/grades`, { points: { qwhy: 5 } })).statusCode).toBe(422);
    const graded = await staff('tina', 'PUT', `${goUrl}/grades`, { points: { qwhy: 3 } });
    expect(graded.statusCode, graded.body).toBe(200);
    expect((graded.json() as Doc).data).toMatchObject({ attempt: { state: 'graded' }, score: 6, scoreOf: 7, passed: true, waiting: [] });
    const row = (await attemptRows(2, 1))[0]!;
    expect(row['state']).toBe('graded');
    expect(Number(row['score'])).toBe(6);
    expect([false, 0, '0']).toContain(row['essay_waiting']);
    // The forms add-on's answers row takes the score too.
    const kept = (await h.rows(`SELECT score, passed, essay_waiting FROM ${answersTable} WHERE id = '${String(row['response_id'])}'`))[0]!;
    expect(Number(kept['score'])).toBe(6);
    expect([true, 1, '1']).toContain(kept['passed']);
    expect([false, 0, '0']).toContain(kept['essay_waiting']);
    // The student sees the score now; the answers wait for the close, by the reveal rule.
    const result = await call('GET', url(2, '/attempts/1/result'), 'ada');
    expect((result.json() as Doc).data).toMatchObject({ score: 6, scoreOf: 7, passed: true, waiting: false, revealed: false, questions: null });
    // A grade given again moves the score, and the go stays graded.
    const again = await staff('tina', 'PUT', `${goUrl}/grades`, { points: { qwhy: 4 } });
    expect((again.json() as Doc).data).toMatchObject({ attempt: { state: 'graded' }, score: 7 });
    // Only a go handed in is graded.
    const open = await call('POST', url(7, '/attempts'), 'ada');
    expect(open.statusCode, open.body).toBe(201);
    const openGo = (await attemptRows(7, 1))[0]!;
    const notYet = await staff('tina', 'PUT', goUrl.replace(/\/[^/]+$/, `/${String(openGo['id'])}`) + '/grades', { points: { qwhy: 1 } });
    expect(notYet.statusCode, notYet.body).toBe(409);
    expect(code(notYet)).toBe('QUIZ_NOT_GRADABLE');
  });

  it.skipIf(!available)('refuses a quiz not open yet, closed, with no key, or longer than the session lasts', async () => {
    refused(await call('POST', url(4, '/attempts'), 'ada'), 'not-open');
    refused(await call('POST', url(5, '/attempts'), 'ada'), 'closed');
    refused(await call('POST', url(3, '/attempts'), 'ada'), 'unavailable');
    refused(await call('POST', url(6, '/attempts'), 'ada'), 'sign-in-again');
    expect(((await call('GET', url(3), 'ada')).json() as Doc).data).toMatchObject({ start: false, why: 'unavailable' });
  });

  it.skipIf(!available)("shows no score, copy hash or kept answers through the attempts table's own entry", async () => {
    const read = await call('GET', '/api/v1/public/records/school_attempts_verified', 'ada');
    expect(read.statusCode, read.body).toBe(200);
    expect((read.json() as Doc).data.length).toBeGreaterThan(0);
    for (const word of ['"score"', '"score_of"', 'copy_hash', '"passed"', '"answers"', 'went']) expect(read.body).not.toContain(word);
  });
});
