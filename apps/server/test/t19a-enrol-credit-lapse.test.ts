// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a credit enrolment the
 * enrol door writes `{ state: 'active', way: 'credit' }` keeps the course
 * open after the credit lapses. The gate reads two sources: an active
 * enrolment, and a credit while its membership is current. The door writes
 * both rows for a credit, and the enrolments source does not leave out
 * `way: credit`, so once the membership lapses the enrolment alone still
 * opens every lesson, for good. Nothing at install refuses that shape (the
 * manifest check: `packages/manifest/test/t19a-enrol-credit-holds.test.ts`).
 * Fails today; passes once fixed.
 *
 * The manifest is `learning-next.test.ts`'s (LA35/LA36).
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
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.18' };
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

describe.each(LEGS)('a credit enrolment shuts with its membership — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let mia: string;
  let membersTable: string;

  const enrol = (session: string, course: number, body: Doc) => g.request('POST', `/enrol/enrolments_verified/${String(course)}`, { payload: body, session });
  const titles = async (ref: string, session: string): Promise<string[] | number> => {
    const res = await g.request('GET', `/records/${ref}`, { session });
    if (res.statusCode !== 200) return res.statusCode;
    return (res.json() as { data: { title: string }[] }).data.map((row) => row.title).sort();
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
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia Kowalska', 'mia@example.com')`);
    await h.rows(`insert into courses (id, title, state, free_signup, credit_able) values (1, 'Spanish', 'published', ${no}, ${no}), (5, 'German', 'published', ${no}, ${yes})`);
    await h.rows(`insert into lessons (id, course_id, title) values (1, 1, 'Hola'), (4, 5, 'Hallo')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods, credits) values (7, 'Credits', 30.00, 'month', 1, null, ${yes}, null, null, null, 1)`);
    await h.rows(`insert into memberships (id, customer_id, email, plan_id, status) values (1, 1, 'mia@example.com', 7, 'active')`);
    // A paid course the learner keeps whatever her membership does.
    await h.rows(`insert into enrolments (id, person_id, course_id, class_id, state, starts_at, ends_at, way) values (100, 1, 1, null, 'active', '${when(-DAY)}', null, 'paid')`);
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

  it.skipIf(!available)('shuts a course opened by a credit once the membership it came from lapses', async () => {
    const started = await membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey: '1', memberKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot taken');
    const live = (await membershipsRepo(h.meta).move(started.membership.id, started.membership.version, { paidThrough: Date.now() + 20 * DAY }))!;
    const spent = await enrol(mia, 5, { way: 'credit' });
    expect(spent.statusCode, spent.body).toBe(201);
    expect((spent.json() as { data: unknown }).data).toMatchObject({ way: 'credit', created: true, enrolment: { course_id: 5, state: 'active', way: 'credit' } });
    // Control: while the membership is current, the credit opens German.
    expect(await titles('lessons_verified', mia)).toEqual(['Hallo', 'Hola']);
    expect(await titles('courses_verified', mia)).toEqual(['German', 'Spanish']);

    // The membership lapses: the credit opens nothing (`holds-courses.test.ts` proves the unlock source alone shuts).
    await membershipsRepo(h.meta).move(live.id, live.version, { paidThrough: Date.now() - DAY });
    const lessons = await titles('lessons_verified', mia);
    const held = await titles('courses_verified', mia);
    const row = (await h.rows(`select state, way from enrolments where person_id = 1 and course_id = 5`))[0]!;
    const said = `lessons ${JSON.stringify(lessons)}; held ${JSON.stringify(held)}; the credit's enrolment ${JSON.stringify(row)}`;
    expect(lessons, said).toEqual(['Hola']);
    expect(held, said).toEqual(['Spanish']);
  });
});
