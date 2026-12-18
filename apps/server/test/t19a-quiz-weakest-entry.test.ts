// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): the quiz door reads its
 * host row through whichever entry of the host table the caller names, so
 * the weakest gate on that table wins. A course's assignments read through a
 * `holds` entry (only a learner enrolled on the course) and through an open
 * catalogue entry: a verified student not enrolled on the course starts,
 * reads and hands in its quiz through the catalogue. Fails today; passes once
 * fixed.
 *
 * Design note (workplan/92-t09/0-slices.md): "`:ref/:id` is the HOST row read
 * as the session reads it (whatever gates the entry …)" and "A student of
 * another course is the host entry's own gate (T07's holds), not the quiz
 * door's". The door trusts the entry it is given; nothing makes that entry
 * the gated one when the table has more than one.
 */
import { quizKeySchema, type FormDefinitionInput, type QuizKeyInput } from '@adminium/add-on-contracts/forms';
import { publicSessionsRepo, quizStoreRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { quizFormsAddOn, schoolManifest } from '../../../packages/manifest/test/quiz-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { hashPublishableKey } from '../src/public-api/keys.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { published } from './forms-door.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

// The quiz word's floor: this server is the release that brings it.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const en = (value: string) => ({ 'en-US': value });
const QUIZ: FormDefinitionInput = {
  v: 1,
  kind: 'quiz',
  languages: ['en-US'],
  defaultLanguage: 'en-US',
  title: en('Unit 3'),
  questions: [
    { id: 'qcap', kind: 'one', label: en('Capital?'), choices: [{ id: 'paris', label: en('paris') }, { id: 'lyon', label: en('lyon') }] },
    { id: 'qgo', kind: 'short', label: en('Past of go?') },
  ],
  ending: { kind: 'words', words: en('Handed in.') },
};
const KEY: QuizKeyInput = { v: 1, questions: { qcap: { kind: 'one', right: 'paris' }, qgo: { kind: 'short', accepted: ['went'], points: 2 } }, pass: 50 };

/** The school, with enrolments: a course's assignments read by its enrolled learners (holds), and as an open catalogue. */
function manifest(): Record<string, unknown> {
  const doc = structuredClone(schoolManifest());
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  tables.push({
    ref: 'enrolments',
    unique: [['person_id', 'course_id']],
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'person_id', type: 'fk', references: 'students' },
      { ref: 'course_id', type: 'fk', references: 'courses' },
      { ref: 'state', type: 'enum', enum: ['active', 'ended'], default: 'active' },
    ],
  });
  const entries = doc['publicAccess'] as Doc[];
  const select = ['id', 'course_id', 'title', 'kind', 'opens_at', 'due_at', 'attempts', 'minutes', 'reveal'];
  const at = entries.findIndex((entry) => entry['table'] === 'assignments');
  entries.splice(
    at,
    1,
    // The gated read: a learner enrolled on the assignment's course, while the enrolment is active.
    { table: 'assignments', methods: ['GET'], select, level: 'verified', holds: { rows: [{ table: 'enrolments', by: 'person_id', where: [{ column: 'state', in: ['active'] }], match: { column: 'course_id', row: 'course_id' } }] } },
    // The catalogue: titles and dates anyone reads, to choose a course by.
    { table: 'assignments', methods: ['GET'], select: ['id', 'course_id', 'title', 'due_at'] },
  );
  return doc;
}

describe.each(LEGS)('the quiz door reads its host through the gated entry, never the weakest — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let attemptsTable = '';
  let gatedRef = '';
  let openRef = '';
  const sessions: Record<string, string> = {};
  let at = 0;
  const fresh = () => {
    at += 1;
    return `10.9.${String(Math.floor(at / 200))}.${String(at % 200)}`;
  };
  const url = (ref: string, assignment: number, rest = '') => `/api/v1/public/records/${ref}/${String(assignment)}/quiz${rest}`;
  const call = (method: 'GET' | 'POST' | 'PUT', path: string, who: string | null, payload?: unknown) =>
    served.composed.app.inject({ method, url: path, remoteAddress: fresh(), headers: served.headers(who === null ? undefined : sessions[who]), ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const attemptRows = async (assignment: number, person: number) => h.rows(`SELECT * FROM ${attemptsTable} WHERE assignment_id = ${String(assignment)} AND person_id = ${String(person)}`);

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(manifest());
    const installed = await h.install('school', '1.0.0', { publicAccess: true });
    expect(installed.statusCode, installed.body).toBe(200);
    const keyId = (installed.json() as { publicAccess: { keyId: string } }).publicAccess.keyId;
    await h.stageAddOn(quizFormsAddOn(), { bundled: true });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'forms', version: '1.0.0', attachTo: ['school'] } });
    expect(added.statusCode, added.body).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'forms', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('forms', '1.0.0')).integrity });
    const named = async (app: string, ref: string) => (await h.meta.db.selectFrom('adminium_app_tables').select(['tableName']).where('appKey', '=', app).where('ref', '=', ref).executeTakeFirstOrThrow()).tableName.split('.').pop()!;
    attemptsTable = await named('school', 'attempts');
    const assignmentsTable = await named('school', 'assignments');
    // The two endpoints the install made of the two assignments entries: `<table>_verified` (holds) and `<table>` (open).
    gatedRef = `${assignmentsTable}_verified`;
    openRef = assignmentsTable;

    const { db } = await h.manager.data(h.connectionId);
    const put = async (ref: string, app: string, rows: Doc[]) => {
      const table = await named(app, ref);
      for (const row of rows) await db.insertInto(table).values(row as never).execute();
    };
    await put('forms', 'forms', [{ id: 'f1', title: 'f1', slug: 'f1', kind: 'quiz', state: 'live', definition: JSON.stringify(QUIZ), settings: '{}', published: published(QUIZ, {}) }]);
    await quizStoreRepo(h.meta).writeKey({ connectionId: h.connectionId, addOn: 'forms', formKey: 'f1', key: JSON.stringify(quizKeySchema.parse(KEY)), hash: 'a'.repeat(64), sample: false, updatedBy: null });
    await put('students', 'school', [{ id: 1, name: 'Ada', email: 'ada@school.example' }, { id: 2, name: 'Ben', email: 'ben@school.example' }]);
    await put('courses', 'school', [{ id: 1, title: 'French A1' }, { id: 2, title: 'German A1' }]);
    // Ada is enrolled on French; Ben on German only.
    await put('enrolments', 'school', [{ id: 1, person_id: 1, course_id: 1, state: 'active' }, { id: 2, person_id: 2, course_id: 2, state: 'active' }]);
    const no = dialect === 'postgres' ? false : 0;
    await put('assignments', 'school', [
      { id: 1, course_id: 1, title: 'French quiz', kind: 'quiz', attempts: 1, minutes: 20, reveal: 'after_hand_in', form_id: 'f1', locked: no },
      { id: 2, course_id: 2, title: 'German quiz', kind: 'quiz', attempts: 1, minutes: 20, reveal: 'after_hand_in', form_id: 'f1', locked: no },
    ]);

    served = await servePublic(h as never, keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    for (const [who, email] of [['ada', 'ada@school.example'], ['ben', 'ben@school.example']] as const) {
      const claimed = await served.composed.app.inject({ method: 'POST', url: '/api/v1/public/claim', remoteAddress: fresh(), headers: served.headers(), payload: { match: { email } } });
      expect(claimed.statusCode, claimed.body).toBe(200);
      sessions[who] = (claimed.json() as Doc).data.session;
      const row = await publicSessionsRepo(h.meta).findValid(hashPublishableKey(sessions[who]!));
      await publicSessionsRepo(h.meta).raise(row!.id, 'verified', Date.now() + 30 * 60_000);
    }
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('opens the quiz to an enrolled learner through the gated entry, and to nobody else there (control)', async () => {
    // Both endpoints exist, as named: the catalogue reads course 1's assignment to anyone.
    const catalogue = await call('GET', `/api/v1/public/records/${openRef}/1`, null);
    expect(catalogue.statusCode, catalogue.body).toBe(200);
    const started = await call('POST', url(gatedRef, 1, '/attempts'), 'ada');
    expect(started.statusCode, started.body).toBe(201);
    // Ben is not enrolled on French: the gated entry does not show him its assignment, nor its quiz.
    const state = await call('GET', url(gatedRef, 1), 'ben');
    expect([403, 404], state.body).toContain(state.statusCode);
    const refused = await call('POST', url(gatedRef, 1, '/attempts'), 'ben');
    expect([403, 404], refused.body).toContain(refused.statusCode);
    expect(await attemptRows(1, 2)).toHaveLength(0);
    // His own course's quiz is his.
    expect((await call('GET', url(gatedRef, 2), 'ben')).statusCode).toBe(200);
  });

  it.skipIf(!available)("refuses a learner not enrolled on the course the quiz through the host table's open entry", async () => {
    const state = await call('GET', url(openRef, 1), 'ben');
    const started = await call('POST', url(openRef, 1, '/attempts'), 'ben');
    const questions = await call('GET', url(openRef, 1, '/attempts/1'), 'ben');
    const handed = await call('POST', url(openRef, 1, '/attempts/1/hand-in'), 'ben', { answers: { qcap: 'paris', qgo: 'went' } });
    const goes = await attemptRows(1, 2);
    const said = `through the catalogue: rules ${String(state.statusCode)}, start ${String(started.statusCode)}, questions ${String(questions.statusCode)}, hand-in ${String(handed.statusCode)} ${handed.body}; goes kept ${String(goes.length)}`;
    expect(state.statusCode, said).toBe(404);
    expect(started.statusCode, said).toBe(404);
    expect(questions.statusCode, said).toBe(404);
    expect(handed.statusCode, said).toBe(404);
    expect(goes, said).toHaveLength(0);
  });
});
