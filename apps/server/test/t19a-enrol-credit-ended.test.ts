// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): the enrol door's credit
 * way skips the "exists" refusal the free way makes. It writes a
 * `course_unlocks` row first and only then finds the enrolment already
 * there, answering `200 created: false`. The gate's `course_unlocks` source
 * then opens the course again: a learner the school removed (`state: ended`)
 * re-enters by spending a credit, and a learner already on the course
 * (an active paid enrolment) loses a credit for nothing. Fails today; passes
 * once fixed.
 *
 * The manifest is `learning-next.test.ts`'s (LA35/LA36), unchanged but for a
 * plan of five credits, so the month's allowance never decides an answer.
 */
import { validateManifest } from '@adminium/manifest';
import { membershipsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { school } from '../../../packages/manifest/test/courses-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.19' }));
// The memberships word installs here as it will once the release runs it.
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;
type Doc = Record<string, unknown>;

/** A moment as every engine reads it written: UTC, no zone. */
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');

/** The ways into a course, on the course row itself: an active enrolment, a credit while its membership is current. */
const heldCourses = {
  rows: [
    // The fixed shape (F8): a credit's enrolment is left out, or the install refuses the enrol door.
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

/** `learning-next.test.ts`'s school, without the posts it does not need here. */
function manifest(): Doc {
  const doc = school({ lessons: { holds: { rows: heldCourses.rows.map((source) => ({ ...source, match: { column: 'course_id', row: 'course_id' } })) } } });
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.19' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const table = (ref: string) => tables.find((one) => one['ref'] === ref)!;
  const columns = (ref: string) => table(ref)['columns'] as Doc[];
  columns('courses').push({ ref: 'state', type: 'enum', enum: ['draft', 'published'], default: 'published' }, { ref: 'free_signup', type: 'bool', default: false }, { ref: 'credit_able', type: 'bool', default: false });
  columns('enrolments').push({ ref: 'way', type: 'enum', enum: ['paid', 'free', 'credit'], default: 'paid' });
  table('enrolments')['unique'] = [['person_id', 'course_id']];
  columns('course_unlocks').push({ ref: 'period', type: 'text', maxLength: 7 });
  columns('membership_plans').push({ ref: 'credits', type: 'int', nullable: true });
  const mine = { claimedBy: { table: 'customers', column: 'person_id' }, level: 'verified' };
  (doc['publicAccess'] as Doc[]).push(
    { table: 'courses', name: 'catalogue', methods: ['GET'], select: ['id', 'title'], filters: [{ column: 'state', op: 'eq', value: 'published' }] },
    { table: 'courses', name: 'held', methods: ['GET'], select: ['id', 'title'], level: 'verified', holds: heldCourses },
    {
      table: 'enrolments',
      methods: ['GET'],
      select: ['id', 'course_id', 'state', 'way'],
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

describe.each(LEGS)('the enrol door\'s credit way refuses an enrolment already there — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let mia: string;
  let membersTable: string;

  const enrol = (session: string, course: number, body: Doc) => g.request('POST', `/enrol/enrolments_verified/${String(course)}`, { payload: body, session });
  const error = (res: { json: () => unknown }) => (res.json() as { error?: { code: string; params?: { reason?: string } } }).error;
  const titles = async (ref: string, session: string): Promise<string[] | number> => {
    const res = await g.request('GET', `/records/${ref}`, { session });
    if (res.statusCode !== 200) return res.statusCode;
    return (res.json() as { data: { title: string }[] }).data.map((row) => row.title).sort();
  };
  const unlocks = async (course: number) => h.rows(`select id from course_unlocks where person_id = 1 and course_id = ${String(course)}`);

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
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia Kowalska', 'mia@example.com')`);
    await h.rows(
      `insert into courses (id, title, state, free_signup, credit_able) values
        (1, 'Spanish', 'published', ${no}, ${no}), (5, 'German', 'published', ${no}, ${yes}), (6, 'Italian', 'published', ${no}, ${yes}), (7, 'Dutch', 'published', ${no}, ${yes})`,
    );
    await h.rows(`insert into lessons (id, course_id, title) values (1, 1, 'Hola'), (4, 5, 'Hallo'), (5, 6, 'Ciao'), (6, 7, 'Hoi')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods, credits) values (7, 'Credits', 30.00, 'month', 1, null, ${yes}, null, null, null, 5)`);
    await h.rows(`insert into memberships (id, customer_id, email, plan_id, status) values (1, 1, 'mia@example.com', 7, 'active')`);
    // Keyed past what the door's own writes take. Spanish: paid and on. German: the school ended it. Italian: paid and on.
    await h.rows(
      `insert into enrolments (id, person_id, course_id, class_id, state, starts_at, ends_at, way) values
        (100, 1, 1, null, 'active', '${when(-DAY)}', null, 'paid'), (101, 1, 5, null, 'ended', '${when(-10 * DAY)}', null, 'paid'), (102, 1, 6, null, 'active', '${when(-DAY)}', null, 'paid')`,
    );
    const started = await membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey: '1', memberKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot taken');
    await membershipsRepo(h.meta).move(started.membership.id, started.membership.version, { paidThrough: Date.now() + 20 * DAY });
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  it.skipIf(!available)('enrols by a credit on a course the learner was never on (control)', async () => {
    expect(await titles('lessons_verified', mia)).toEqual(['Ciao', 'Hola']);
    const made = await enrol(mia, 7, { way: 'credit' });
    expect(made.statusCode, made.body).toBe(201);
    expect(await unlocks(7)).toHaveLength(1);
    expect(await titles('lessons_verified', mia)).toEqual(['Ciao', 'Hoi', 'Hola']);
  });

  it.skipIf(!available)('refuses a credit on a course the school ended for the learner, spends none, and keeps the course shut', async () => {
    const asked = await enrol(mia, 5, { way: 'credit' });
    const spent = await unlocks(5);
    const lessons = await titles('lessons_verified', mia);
    const held = await titles('courses_verified', mia);
    const said = `reply ${String(asked.statusCode)} ${asked.body}; unlocks ${String(spent.length)}; lessons ${JSON.stringify(lessons)}; held ${JSON.stringify(held)}`;
    expect(asked.statusCode, said).toBe(409);
    expect(error(asked), said).toMatchObject({ code: 'PUBLIC_ENROL_REFUSED', params: { reason: 'exists' } });
    expect(spent, said).toHaveLength(0);
    expect(lessons, said).not.toContain('Hallo');
    expect(held, said).not.toContain('German');
    // The ended enrolment stays as the school left it.
    expect((await h.rows(`select state from enrolments where id = 101`))[0]!['state']).toBe('ended');
  });

  it.skipIf(!available)('spends no credit on a course the learner is already on', async () => {
    const asked = await enrol(mia, 6, { way: 'credit' });
    const spent = await unlocks(6);
    expect([200, 409], asked.body).toContain(asked.statusCode);
    expect(spent, `reply ${String(asked.statusCode)} ${asked.body}: a credit spent on a course already held`).toHaveLength(0);
  });
});
