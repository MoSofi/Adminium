// SPDX-License-Identifier: MIT
/**
 * AN APP'S SAMPLE QUIZ KEYS (plan 92, CF22), on the real server over a school
 * and a forms add-on, each engine.
 *
 *  - the school's rows for the forms add-on hold a quiz; its key comes in a
 *    file of its own and is kept, marked sample, in the engine's store: no
 *    table, no door and no row holds it;
 *  - a key that does not fit its quiz is left out, and that quiz has no key;
 *  - the sample key serves the sample's own assignment, and no live exam: an
 *    assignment staff made on the sample quiz reads "unavailable" until the
 *    key is written again;
 *  - "Remove sample data" takes the sample keys with their forms; a key staff
 *    wrote is theirs, and stays.
 */
import { quizKeySchema, type FormDefinitionInput, type QuizKeyInput } from '@adminium/add-on-contracts/forms';
import { publicSessionsRepo, quizStoreRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { quizFormsAddOn, schoolManifest } from '../../../packages/manifest/test/quiz-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { createSampleDataService, findSampleApp } from '../src/apps/sample-data.js';
import { hashPublishableKey } from '../src/public-api/keys.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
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
  title: en('Unit 1'),
  questions: [{ id: 'qgo', kind: 'short', label: en('Past of go?') }],
  ending: { kind: 'words', words: en('Handed in.') },
};
const KEY: QuizKeyInput = { v: 1, questions: { qgo: { kind: 'short', accepted: ['wentsample'], points: 2 } }, pass: 50 };
/** A key for a question the quiz does not ask. */
const WRONG: QuizKeyInput = { v: 1, questions: { qnone: { kind: 'short', accepted: ['nope'] } } };

const OPTS = { locale: 'en-US', userId: null, userLabel: 'test' };

function school() {
  const manifest = schoolManifest({
    sampleData: { file: 'seeds/school.sample.json', addOns: { forms: { file: 'seeds/school.forms.sample.json', quizKeys: 'seeds/school.quiz-keys.json' } } },
  });
  const form = (label: string, slug: string) => ({ '@label': label, title: slug, slug, kind: 'quiz', state: 'live', definition: QUIZ, settings: {}, published: { definition: QUIZ, settings: {} } });
  const assignment = (label: string, form: string) => ({ '@label': label, course_id: { '@ref': 'course' }, title: label, kind: 'quiz', attempts: 3, minutes: 20, reveal: 'after_hand_in', form_id: { '@ref': form } });
  const files = {
    'seeds/school.sample.json': JSON.stringify({
      format: 'adminium.sample/1',
      app: 'school',
      tables: [
        { ref: 'students', rows: [{ '@label': 'ada', name: 'Ada', email: 'ada@sample.example' }] },
        { ref: 'courses', rows: [{ '@label': 'course', title: 'French A1' }] },
      ],
    }),
    'seeds/school.forms.sample.json': JSON.stringify({
      format: 'adminium.sample/1',
      app: 'school',
      addOn: 'forms',
      tables: [
        { ref: 'forms', rows: [form('quiz-1', 'unit-1'), form('quiz-2', 'unit-2')] },
        { ref: 'assignments', own: true, rows: [assignment('sample-1', 'quiz-1'), assignment('sample-2', 'quiz-2')] },
        // A go somebody of the sample began and never handed in: its time ran out long ago.
        { ref: 'attempts', own: true, rows: [{ assignment_id: { '@ref': 'sample-2' }, course_id: { '@ref': 'course' }, person_id: { '@ref': 'ada' }, n: 1, started_at: '2026-01-05T10:00:00.000Z', ends_at: '2026-01-05T10:20:00.000Z', state: 'open' }] },
      ],
    }),
    'seeds/school.quiz-keys.json': JSON.stringify({ format: 'adminium.quiz-keys/1', keys: { 'quiz-1': KEY, 'quiz-2': WRONG } }),
  };
  return { manifest, files };
}

describe.each(LEGS)('sample quiz keys — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let session = '';
  let formsTable = '';
  let assignmentsTable = '';
  const form: Record<string, string> = {};
  const assignment: Record<string, number> = {};
  let at = 0;
  const fresh = () => {
    at += 1;
    return `10.7.${String(Math.floor(at / 200))}.${String(at % 200)}`;
  };
  const state = async (id: number) => {
    const reply = await served.composed.app.inject({ method: 'GET', url: `/api/v1/public/records/school_assignments/${String(id)}/quiz`, remoteAddress: fresh(), headers: served.headers(session) });
    expect(reply.statusCode, reply.body).toBe(200);
    return (reply.json() as Doc).data as Doc;
  };
  const named = async (app: string, ref: string) => (await h.meta.db.selectFrom('adminium_app_tables').select(['tableName']).where('appKey', '=', app).where('ref', '=', ref).executeTakeFirstOrThrow()).tableName.split('.').pop()!;

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    const made = school();
    await h.stageApp(made.manifest, made.files);
    const installed = await h.install('school', '1.0.0', { publicAccess: true });
    expect(installed.statusCode, installed.body).toBe(200);
    const keyId = (installed.json() as { publicAccess: { keyId: string } }).publicAccess.keyId;
    await h.stageAddOn(quizFormsAddOn(), { bundled: true });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'forms', version: '1.0.0', attachTo: ['school'] } });
    expect(added.statusCode, added.body).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'forms', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('forms', '1.0.0')).integrity });

    const loaded = await createSampleDataService(h.sampleData).add((await findSampleApp(h.meta, 'school'))!, OPTS);
    expect(loaded.counts).toMatchObject({ students: 1, courses: 1, 'forms:forms': 2, assignments: 2 });
    formsTable = await named('forms', 'forms');
    assignmentsTable = await named('school', 'assignments');
    for (const row of await h.rows(`SELECT id, slug FROM ${formsTable}`)) form[String(row['slug'])] = String(row['id']);
    for (const row of await h.rows(`SELECT id, title FROM ${assignmentsTable}`)) assignment[String(row['title'])] = Number(row['id']);

    served = await servePublic(h as never, keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    const claimed = await served.composed.app.inject({ method: 'POST', url: '/api/v1/public/claim', remoteAddress: fresh(), headers: served.headers(), payload: { match: { email: 'ada@sample.example' } } });
    expect(claimed.statusCode, claimed.body).toBe(200);
    session = (claimed.json() as Doc).data.session;
    const row = await publicSessionsRepo(h.meta).findValid(hashPublishableKey(session));
    await publicSessionsRepo(h.meta).raise(row!.id, 'verified', Date.now() + 30 * 60_000);
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('keeps the key in the store, marked sample, and nowhere a table holds it', async () => {
    const kept = await quizStoreRepo(h.meta).keyOf({ connectionId: h.connectionId, addOn: 'forms', formKey: form['unit-1']! });
    expect(kept).toMatchObject({ sample: true, updatedBy: null });
    expect(JSON.parse(kept!.key)).toEqual(quizKeySchema.parse(KEY));
    // The accepted answer is in no row of any table.
    for (const table of [formsTable, assignmentsTable]) expect(JSON.stringify(await h.rows(`SELECT * FROM ${table}`))).not.toContain('wentsample');
    // A key that does not fit its quiz is left out.
    expect(await quizStoreRepo(h.meta).keyOf({ connectionId: h.connectionId, addOn: 'forms', formKey: form['unit-2']! })).toBeNull();
    expect((await state(assignment['sample-2']!)).why).toBe('unavailable');
  });

  it.skipIf(!available)('serves the sample assignment, and no live exam until the key is written again', async () => {
    expect(await state(assignment['sample-1']!)).toMatchObject({ start: true, why: null });
    // Staff set a real exam on the sample quiz.
    const { db } = await h.manager.data(h.connectionId);
    const course = (await h.rows(`SELECT course_id FROM ${assignmentsTable} WHERE id = ${String(assignment['sample-1'])}`))[0]!['course_id'];
    await db.insertInto(assignmentsTable).values({ id: 900, course_id: course, title: 'Live', kind: 'quiz', attempts: 1, minutes: 20, reveal: 'after_close', form_id: form['unit-1'], locked: dialect === 'sqlite' ? 0 : false } as never).execute();
    expect((await state(900)).why).toBe('unavailable');
    const started = await served.composed.app.inject({ method: 'POST', url: '/api/v1/public/records/school_assignments/900/quiz/attempts', remoteAddress: fresh(), headers: served.headers(session) });
    expect(started.statusCode, started.body).toBe(409);
    // The key written again (the key route writes it as staff's: `sample: false`) serves the live exam.
    const text = JSON.stringify(quizKeySchema.parse(KEY));
    await quizStoreRepo(h.meta).writeKey({ connectionId: h.connectionId, addOn: 'forms', formKey: form['unit-1']!, key: text, hash: 'c'.repeat(64), sample: false, updatedBy: null });
    expect(await state(900)).toMatchObject({ start: true, why: null });
    await db.deleteFrom(assignmentsTable).where('id' as never, '=', 900 as never).execute();
  });

  it.skipIf(!available)('leaves the answers the clock handed in to the sample: nobody wrote them', async () => {
    await state(assignment['sample-2']!);
    expect(await h.rows(`SELECT state FROM ${await named('school', 'attempts')}`)).toEqual([{ state: 'scored' }]);
    expect(await h.rows(`SELECT id FROM ${await named('forms', 'answers')}`)).toHaveLength(1);
    const plan = await createSampleDataService(h.sampleData).removePreview((await findSampleApp(h.meta, 'school'))!);
    expect({ kept: plan.kept, changed: plan.changed }).toEqual({ kept: [], changed: [] });
  });

  it.skipIf(!available)('takes the sample keys with their forms, and leaves a key staff wrote', async () => {
    const store = quizStoreRepo(h.meta);
    // Unit 2 gets a sample key after all (as a load would have kept one), unit 1 keeps the one staff wrote.
    await store.writeKey({ connectionId: h.connectionId, addOn: 'forms', formKey: form['unit-2']!, key: JSON.stringify(quizKeySchema.parse(KEY)), hash: 'd'.repeat(64), sample: true, updatedBy: null });
    const removed = await createSampleDataService(h.sampleData).remove((await findSampleApp(h.meta, 'school'))!, { ...OPTS, keepChanged: false });
    expect(removed.byTable).toMatchObject({ 'forms:forms': 2 });
    expect(await store.keyOf({ connectionId: h.connectionId, addOn: 'forms', formKey: form['unit-2']! })).toBeNull();
    expect(await store.keyOf({ connectionId: h.connectionId, addOn: 'forms', formKey: form['unit-1']! })).toMatchObject({ sample: false });
  });
});
