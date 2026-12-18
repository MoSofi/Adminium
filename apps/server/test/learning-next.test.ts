// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PLAN 92'S NEXT ASKS through the public door, on SQLite, Postgres and MySQL,
 * each write made as the learner who makes it and each refusal met as the
 * one who may not:
 *
 *  - LA35: a course's own rows held through the course. The catalogue
 *    anyone reads and the courses a person holds are two entries of the same
 *    table, named; the outline names the catalogue as its parent and is read
 *    with no sign-in. A course's posts are held through the held courses, and
 *    a report through the post: two steps.
 *  - LA36: the enrol door. Free on a free course; by a credit of the
 *    learner's own current membership, within the month's credits; never on a
 *    draft, a paid course, someone else's or a lapsed membership, a test one
 *    outside a rehearsal; an enrolment already there answered, never written
 *    again. The gate opens the course after.
 *  - LA38: a learner's progress names their enrolment, matched by Adminium by
 *    person and course, and the enrolment counts it; a browser never names it.
 *  - LA39: a post shows its author's short name, a copy of the person's
 *    worked-out "first name and initial", and nothing more of them.
 */
import { validateManifest } from '@adminium/manifest';
import { membershipsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { school } from '../../../packages/manifest/test/courses-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.18' }));
// The memberships word installs here as it will once the release runs it.
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;
type Doc = Record<string, unknown>;

/** A moment as every engine reads it written: UTC, no zone. */
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');

const pk = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}) });

/** The ways into a course, on the course row itself: an active enrolment, a credit while its membership is current. */
const heldCourses = {
  rows: [
    // A credit's enrolment is left out: the credit row opens the course, while its membership is current.
    { table: 'enrolments', by: 'person_id', where: [{ column: 'state', in: ['active'] }, { column: 'way', in: ['paid', 'free'] }], match: { column: 'course_id', row: 'id' } },
    {
      table: 'course_unlocks',
      by: 'person_id',
      where: [
        { column: 'recalled_at', empty: true },
        { column: 'membership_id', member: { table: 'memberships' } },
      ],
      match: { column: 'course_id', row: 'id' },
    },
  ],
};

function manifest(): Doc {
  const doc = school({
    // The same two ways into the lessons, so the enrol door's rows are what opens them.
    lessons: { holds: { rows: heldCourses.rows.map((source) => ({ ...source, match: { column: 'course_id', row: 'course_id' } })) } },
    progress: { select: ['id', 'lesson_id', 'seconds', 'completed_at', 'enrolment_id'] },
  });
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.18' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const table = (ref: string) => tables.find((one) => one['ref'] === ref)!;
  const columns = (ref: string) => table(ref)['columns'] as Doc[];
  columns('customers').push({ ref: 'short_name', type: 'text', maxLength: 80, nullable: true, rules: { formula: { shortName: 'name' } } });
  columns('courses').push({ ref: 'state', type: 'enum', enum: ['draft', 'published'], default: 'published' }, { ref: 'free_signup', type: 'bool', default: false }, { ref: 'credit_able', type: 'bool', default: false });
  columns('enrolments').push({ ref: 'way', type: 'enum', enum: ['paid', 'free', 'credit'], default: 'paid' }, { ref: 'lessons_done', type: 'int', default: 0, rules: { rollup: { from: 'progress', via: 'enrolment_id', count: true } } });
  table('enrolments')['unique'] = [['person_id', 'course_id']];
  columns('course_unlocks').push({ ref: 'period', type: 'text', maxLength: 7 });
  columns('membership_plans').push({ ref: 'credits', type: 'int', nullable: true });
  columns('progress').push(
    { ref: 'course_id', type: 'fk', references: 'courses', rules: { copy: { via: 'lesson_id', from: 'course_id' } } },
    { ref: 'enrolment_id', type: 'fk', references: 'enrolments', nullable: true, rules: { linkBy: { table: 'enrolments', on: [{ column: 'person_id', equals: 'person_id' }, { column: 'course_id', equals: 'course_id' }] } } },
  );
  tables.push(
    { ref: 'modules', columns: [pk, fk('course_id', 'courses'), { ref: 'title', type: 'text', maxLength: 120 }] },
    {
      ref: 'posts',
      columns: [
        pk,
        fk('course_id', 'courses'),
        fk('person_id', 'customers'),
        { ref: 'body', type: 'text', maxLength: 1000 },
        // The author's short name, kept in step with the person's (LA39): their full name never leaves their row.
        { ref: 'author_name', type: 'text', maxLength: 80, nullable: true, rules: { copy: { via: 'person_id', from: 'short_name', mode: 'always', follow: true } } },
      ],
    },
    { ref: 'reports', columns: [pk, fk('post_id', 'posts'), fk('person_id', 'customers'), { ref: 'reason', type: 'text', maxLength: 200 }] },
  );
  const mine = { claimedBy: { table: 'customers', column: 'person_id' }, level: 'verified' };
  (doc['publicAccess'] as Doc[]).push(
    { table: 'courses', name: 'catalogue', methods: ['GET'], select: ['id', 'title'], filters: [{ column: 'state', op: 'eq', value: 'published' }] },
    { table: 'courses', name: 'held', methods: ['GET'], select: ['id', 'title'], level: 'verified', holds: heldCourses },
    { table: 'modules', methods: ['GET'], select: ['id', 'course_id', 'title'], visibleWith: { table: 'courses', via: 'course_id', entry: 'catalogue' } },
    // A held course's posts, anyone's; a learner's own question or reply; a report on a post of a held course.
    { table: 'posts', methods: ['GET'], select: ['id', 'course_id', 'body', 'author_name'], level: 'verified', holds: { via: { column: 'course_id', table: 'courses', entry: 'held' } } },
    { table: 'posts', methods: ['POST'], select: ['id', 'course_id', 'body', 'author_name'], writable: ['course_id', 'body'], ...mine, holds: { via: { column: 'course_id', table: 'courses', entry: 'held' } } },
    { table: 'reports', methods: ['POST'], select: ['id', 'post_id'], writable: ['post_id', 'reason'], ...mine, holds: { via: { column: 'post_id', table: 'posts' } } },
    {
      table: 'enrolments',
      methods: ['GET'],
      select: ['id', 'course_id', 'state', 'way', 'lessons_done'],
      ...mine,
      enrol: {
        target: { column: 'course_id', where: [{ column: 'state', in: ['published'] }] },
        values: { state: 'active' },
        at: 'starts_at',
        free: { where: [{ column: 'free_signup', in: [true] }], values: { way: 'free' } },
        credit: {
          where: [{ column: 'credit_able', in: [true] }],
          membership: { table: 'memberships' },
          plan: { table: 'membership_plans', credits: 'credits' },
          unlocks: { table: 'course_unlocks', by: 'person_id', target: 'course_id', membership: 'membership_id', period: 'period', where: [{ column: 'recalled_at', empty: true }] },
          values: { way: 'credit' },
        },
      },
    },
  );
  return doc;
}

describe.each(LEGS)('plan 92\'s next asks — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let mia: string;
  let noor: string;
  let membersTable: string;

  const enrol = (session: string, course: number, body: Doc) => g.request('POST', `/enrol/enrolments_verified/${String(course)}`, { payload: body, session });
  const reason = (res: { json: () => unknown }) => (res.json() as { error: { code: string; params?: { reason?: string } } }).error;
  const lessons = async (session: string): Promise<string[] | number> => {
    const res = await g.request('GET', '/records/lessons_verified', { session });
    if (res.statusCode !== 200) return res.statusCode;
    return (res.json() as { data: { title: string }[] }).data.map((row) => row.title).sort();
  };
  const current = async (customerKey: string, memberKey: string, mode: 'live' | 'test' = 'live') => {
    const started = await membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey, memberKey, way: 'link', provider: null, mode, planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot taken');
    return (await membershipsRepo(h.meta).move(started.membership.id, started.membership.version, { paidThrough: Date.now() + 20 * DAY }))!;
  };

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, manifest());
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    membersTable = tables.find((one) => one.name === 'memberships')!.id;
    await mailReady(h.meta);
    const yes = dialect === 'postgres' ? 'true' : '1';
    const no = dialect === 'postgres' ? 'false' : '0';
    // Written straight into the table, the short name is set by hand as the formula would work it out (`link-fill.test.ts` proves the formula).
    await h.rows(`insert into customers (id, name, short_name, email) values (1, 'Mia Kowalska', 'Mia K.', 'mia@example.com'), (2, 'Noor', 'Noor', 'noor@example.com')`);
    await h.rows(
      `insert into courses (id, title, state, free_signup, credit_able) values
        (1, 'Spanish', 'published', ${no}, ${no}), (2, 'French', 'published', ${no}, ${no}), (3, 'Taster', 'published', ${yes}, ${no}),
        (4, 'Draft', 'draft', ${yes}, ${yes}), (5, 'German', 'published', ${no}, ${yes}), (6, 'Italian', 'published', ${no}, ${yes})`,
    );
    await h.rows(`insert into modules (id, course_id, title) values (1, 1, 'Basics'), (2, 4, 'Unseen')`);
    await h.rows(`insert into lessons (id, course_id, title) values (1, 1, 'Hola'), (2, 2, 'Bonjour'), (3, 3, 'Taste'), (4, 5, 'Hallo'), (5, 6, 'Ciao')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods, credits) values (7, 'Credits', 30.00, 'month', 1, null, ${yes}, null, null, null, 1)`);
    await h.rows(`insert into memberships (id, customer_id, email, plan_id, status) values (1, 1, 'mia@example.com', 7, 'active'), (2, 2, 'noor@example.com', 7, 'active'), (3, 1, 'mia@example.com', 7, 'active')`);
    // Keyed past what the door's own writes take, so Postgres's sequence never meets it.
    await h.rows(`insert into enrolments (id, person_id, course_id, class_id, state, starts_at, ends_at) values (100, 1, 1, null, 'active', '${when(-DAY)}', null)`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
    noor = await g.signIn('noor@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  it.skipIf(!available)('reads the outline through the named catalogue with no sign-in, beside the courses a person holds (LA35)', async () => {
    const outline = await g.request('GET', '/records/modules');
    expect(outline.statusCode, outline.body).toBe(200);
    // A draft course's outline stays out: the catalogue's own filter.
    expect((outline.json() as { data: { title: string }[] }).data.map((row) => row.title)).toEqual(['Basics']);
    const held = await g.request('GET', '/records/courses_verified', { session: mia });
    expect(held.statusCode, held.body).toBe(200);
    expect((held.json() as { data: { title: string }[] }).data.map((row) => row.title)).toEqual(['Spanish']);
    expect((await g.request('GET', '/records/courses_verified', { session: noor })).statusCode).toBe(403);
  });

  it.skipIf(!available)('holds a course\'s posts through the course and a report through the post: two steps (LA35, LA39)', async () => {
    const asked = await g.request('POST', '/records/posts_verified_2', { payload: { values: { course_id: 1, body: 'Is "vosotros" used in Mexico?' } }, session: mia });
    expect(asked.statusCode, asked.body).toBe(201);
    const post = (asked.json() as { data: { id: number; author_name: string } }).data;
    // The author is shown by first name and initial, copied by Adminium from the person's own row.
    expect(post.author_name).toBe('Mia K.');
    // Another course's discussion, and a learner who holds no course: refused alike.
    for (const [session, course] of [[mia, 2], [noor, 1]] as const) {
      const refused = await g.request('POST', '/records/posts_verified_2', { payload: { values: { course_id: course, body: 'hi' } }, session });
      expect(refused.statusCode, refused.body).toBe(403);
      expect(reason(refused).code).toBe('PUBLIC_NOT_HOLDING');
    }
    await h.rows(`insert into posts (id, course_id, person_id, body, author_name) values (90, 2, 2, 'Bonjour à tous', 'Noor')`);
    const read = await g.request('GET', '/records/posts_verified', { session: mia });
    expect((read.json() as { data: { body: string }[] }).data.map((row) => row.body)).toEqual(['Is "vosotros" used in Mexico?']);
    // A report on a post of a held course, two steps from the gate; on a post of another course, refused.
    const reported = await g.request('POST', '/records/reports_verified', { payload: { values: { post_id: post.id, reason: 'spam' } }, session: mia });
    expect(reported.statusCode, reported.body).toBe(201);
    const elsewhere = await g.request('POST', '/records/reports_verified', { payload: { values: { post_id: 90, reason: 'spam' } }, session: mia });
    expect(elsewhere.statusCode, elsewhere.body).toBe(403);
    expect((await g.request('POST', '/records/reports_verified', { payload: { values: { post_id: post.id, reason: 'spam' } }, session: noor })).statusCode).toBe(403);
  });

  it.skipIf(!available)('links a learner\'s progress to their enrolment, which counts it; a browser never names it (LA38)', async () => {
    const saved = await g.request('POST', '/records/progress_verified', { payload: { values: { lesson_id: 1, seconds: 30 } }, session: mia });
    expect(saved.statusCode, saved.body).toBe(201);
    expect(Number((saved.json() as { data: { enrolment_id: unknown } }).data.enrolment_id)).toBe(100);
    const [enrolment] = await h.rows(`select lessons_done from enrolments where id = 100`);
    expect(Number(enrolment!['lessons_done'])).toBe(1);
  });

  it.skipIf(!available)('enrols free on a free course, once, and the gate opens it (LA36)', async () => {
    expect(await lessons(noor)).toBe(403);
    const made = await enrol(noor, 3, { way: 'free' });
    expect(made.statusCode, made.body).toBe(201);
    expect((made.json() as { data: unknown }).data).toMatchObject({ way: 'free', created: true, enrolment: { course_id: 3, state: 'active', way: 'free' } });
    expect(await lessons(noor)).toEqual(['Taste']);
    const again = await enrol(noor, 3, { way: 'free' });
    expect(again.statusCode, again.body).toBe(200);
    expect((again.json() as { data: { created: boolean } }).data.created).toBe(false);
    expect(await h.rows(`select id from enrolments where person_id = 2 and course_id = 3`)).toHaveLength(1);
    // A paid course is not open free; a draft is not there; a credit course is not free either.
    expect(reason(await enrol(noor, 2, { way: 'free' }))).toMatchObject({ code: 'PUBLIC_ENROL_REFUSED', params: { reason: 'way' } });
    expect((await enrol(noor, 4, { way: 'free' })).statusCode).toBe(404);
    // An enrolment the school ended is not reopened by the learner.
    await h.rows(`update enrolments set state = 'ended' where person_id = 2 and course_id = 3`);
    expect(reason(await enrol(noor, 3, { way: 'free' }))).toMatchObject({ code: 'PUBLIC_ENROL_REFUSED', params: { reason: 'exists' } });
    // Nobody signed in enrols nobody.
    expect((await g.request('POST', '/enrol/enrolments_verified/3', { payload: { way: 'free' } })).statusCode).toBeGreaterThanOrEqual(400);
  });

  it.skipIf(!available)('enrols by a credit of the learner\'s own current membership, within the month\'s credits (LA36)', async () => {
    // No membership of Adminium's own: the app's row alone gives nothing.
    expect(reason(await enrol(mia, 5, { way: 'credit' }))).toMatchObject({ params: { reason: 'membership' } });
    // A test membership counts only while its person rehearses.
    const test = await current('1', '3', 'test');
    expect(reason(await enrol(mia, 5, { way: 'credit' }))).toMatchObject({ params: { reason: 'membership' } });
    // Ended: one membership of the member table at a time.
    await membershipsRepo(h.meta).move(test.id, test.version, { status: 'ended' });
    const live = await current('1', '1');
    // Not a credit course: refused for the way.
    expect(reason(await enrol(mia, 2, { way: 'credit' }))).toMatchObject({ params: { reason: 'way' } });
    // Someone else's membership named: none of the learner's own.
    expect(reason(await enrol(mia, 5, { way: 'credit', membership: '2' }))).toMatchObject({ params: { reason: 'membership' } });
    const spent = await enrol(mia, 5, { way: 'credit' });
    expect(spent.statusCode, spent.body).toBe(201);
    expect((spent.json() as { data: unknown }).data).toMatchObject({ way: 'credit', created: true, enrolment: { course_id: 5, way: 'credit' } });
    const unlocks = await h.rows(`select person_id, course_id, membership_id, period from course_unlocks where person_id = 1`);
    expect(unlocks).toHaveLength(1);
    expect(String(unlocks[0]!['period'])).toBe(new Date().toISOString().slice(0, 7));
    expect(await lessons(mia)).toEqual(['Hallo', 'Hola']);
    // The same course again: answered, no second credit spent.
    expect((await enrol(mia, 5, { way: 'credit' })).statusCode).toBe(200);
    expect(await h.rows(`select id from course_unlocks where person_id = 1`)).toHaveLength(1);
    // One credit a month: the next course is refused.
    expect(reason(await enrol(mia, 6, { way: 'credit' }))).toMatchObject({ params: { reason: 'credits' } });
    // A credit taken back gives it back.
    await h.rows(`update course_unlocks set recalled_at = '${when(0)}' where person_id = 1`);
    await h.rows(`delete from enrolments where person_id = 1 and course_id = 5`);
    const next = await enrol(mia, 6, { way: 'credit' });
    expect(next.statusCode, next.body).toBe(201);
    // The membership lapses: the credit opens nothing, and none is spent.
    await membershipsRepo(h.meta).move(live.id, live.version, { paidThrough: Date.now() - DAY });
    expect(reason(await enrol(mia, 5, { way: 'credit' }))).toMatchObject({ params: { reason: 'membership' } });
  });

  it.skipIf(!available)('spends one credit when two asks race for the last one (LA36)', async () => {
    await current('2', '2');
    const [first, second] = await Promise.all([enrol(noor, 5, { way: 'credit' }), enrol(noor, 6, { way: 'credit' })]);
    const codes = [first.statusCode, second.statusCode].sort();
    expect(codes, `${first.body} ${second.body}`).toEqual([201, 409]);
    expect(await h.rows(`select id from course_unlocks where person_id = 2 and recalled_at is null`)).toHaveLength(1);
  });
});
