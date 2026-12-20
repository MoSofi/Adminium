// SPDX-License-Identifier: MIT
/**
 * THE ENROL DOOR'S MEMBERSHIP WAY, on SQLite, Postgres and MySQL. A member
 * of a plan that opens every course enrols on any published one; a member of
 * a collection plan, on a course of the collection and on no other; a member
 * of a plan that gives credits is not let in this way. The enrolment names
 * the membership, and the gate opens on it only while that membership is
 * current: a member who stops paying loses the lessons at once, the
 * enrolment (and their progress) kept; one who joins again is tied to the
 * new membership by enrolling again. Nobody enrols by another's membership.
 */
import { validateManifest } from '@adminium/manifest';
import { membershipsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { school } from '../../../packages/manifest/test/courses-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.2' }));
// The memberships word installs here as it will once the release runs it.
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;
type Doc = Record<string, unknown>;

/** The ways into a course: an enrolment paid or free, or one by a membership while that membership is current. */
const heldCourses = {
  rows: [
    { table: 'enrolments', by: 'person_id', where: [{ column: 'state', in: ['active'] }, { column: 'way', in: ['paid', 'free'] }], match: { column: 'course_id', row: 'id' } },
    {
      table: 'enrolments',
      by: 'person_id',
      where: [
        { column: 'state', in: ['active'] },
        { column: 'membership_id', member: { table: 'memberships' } },
      ],
      match: { column: 'course_id', row: 'id' },
    },
  ],
};

function manifest(rows: Doc[] = heldCourses.rows): Doc {
  const doc = school({ lessons: { holds: { rows: rows.map((source) => ({ ...source, match: { column: 'course_id', row: 'course_id' } })) } } });
  doc['compatibility'] = { minAdminiumVersion: '0.4.2' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const table = (ref: string) => tables.find((one) => one['ref'] === ref)!;
  const columns = (ref: string) => table(ref)['columns'] as Doc[];
  columns('courses').push({ ref: 'state', type: 'enum', enum: ['draft', 'published'], default: 'published' });
  columns('enrolments').push({ ref: 'way', type: 'enum', enum: ['paid', 'free', 'membership'], default: 'paid' }, { ref: 'membership_id', type: 'fk', references: 'memberships', nullable: true });
  table('enrolments')['unique'] = [['person_id', 'course_id']];
  columns('membership_plans').push({ ref: 'covers', type: 'enum', enum: ['all', 'collection', 'credits'], default: 'all' });
  tables.push({ ref: 'plan_courses', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'plan_id', type: 'fk', references: 'membership_plans' }, { ref: 'course_id', type: 'fk', references: 'courses' }] });
  (doc['publicAccess'] as Doc[]).push(
    { table: 'courses', name: 'held', methods: ['GET'], select: ['id', 'title'], level: 'verified', holds: { rows } },
    {
      table: 'enrolments',
      methods: ['GET'],
      select: ['id', 'course_id', 'state', 'way', 'membership_id'],
      claimedBy: { table: 'customers', column: 'person_id' },
      level: 'verified',
      enrol: {
        target: { column: 'course_id', where: [{ column: 'state', in: ['published'] }] },
        values: { state: 'active' },
        at: 'starts_at',
        membership: {
          membership: { table: 'memberships', column: 'membership_id' },
          plan: { table: 'membership_plans', where: [{ column: 'covers', in: ['all', 'collection'] }] },
          everything: { column: 'covers', in: ['all'] },
          cover: { table: 'plan_courses', plan: 'plan_id', column: 'course_id' },
          values: { way: 'membership' },
        },
      },
    },
  );
  return doc;
}

describe.each(LEGS)("the enrol door's membership way — %s", (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let mia: string;
  let noah: string;
  let ola: string;
  let membersTable: string;
  const ids: Record<string, { id: string; version: number }> = {};

  const enrol = (session: string, course: number, body: Doc) => g.request('POST', `/enrol/enrolments_verified/${String(course)}`, { payload: body, session });
  const refused = async (session: string, course: number, body: Doc = { way: 'membership' }) => {
    const res = await enrol(session, course, body);
    const error = (res.json() as { error?: { code?: string; params?: { reason?: string } } }).error;
    return `${String(res.statusCode)} ${String(error?.params?.reason ?? error?.code ?? '')}`;
  };
  const titles = async (ref: string, session: string): Promise<string[] | number> => {
    const res = await g.request('GET', `/records/${ref}`, { session });
    // Holding nothing: the gate refuses the read outright.
    if (res.statusCode === 403 && (res.json() as { error?: { code?: string } }).error?.code === 'PUBLIC_NOT_HOLDING') return [];
    if (res.statusCode !== 200) return res.statusCode;
    return (res.json() as { data: { title: string }[] }).data.map((row) => row.title).sort();
  };
  /** A live membership of Adminium's own for a member row, paid through some days on (or past, with a negative count). */
  const member = async (customer: string, memberKey: string, plan: string, days: number) => {
    const started = await membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey: customer, memberKey, way: 'link', provider: null, mode: 'live', planKey: plan, priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot taken');
    const live = (await membershipsRepo(h.meta).move(started.membership.id, started.membership.version, { paidThrough: Date.now() + days * DAY }))!;
    ids[memberKey] = { id: live.id, version: live.version };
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
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia Kowalska', 'mia@example.com'), (2, 'Noah Berg', 'noah@example.com'), (3, 'Ola Nowak', 'ola@example.com')`);
    await h.rows(`insert into courses (id, title, state) values (1, 'Spanish', 'published'), (2, 'German', 'published'), (3, 'Draft', 'draft')`);
    await h.rows(`insert into lessons (id, course_id, title) values (1, 1, 'Hola'), (2, 2, 'Hallo'), (3, 3, 'Soon')`);
    const plan = (id: number, name: string, covers: string) => `(${String(id)}, '${name}', 30.00, 'month', 1, null, ${yes}, null, null, null, '${covers}')`;
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods, covers) values ${plan(7, 'All courses', 'all')}, ${plan(8, 'Languages of the south', 'collection')}, ${plan(9, 'Credits', 'credits')}`);
    // The collection opens Spanish only.
    await h.rows(`insert into plan_courses (id, plan_id, course_id) values (1, 8, 1), (2, 9, 2)`);
    await h.rows(`insert into memberships (id, customer_id, email, plan_id, status) values (1, 1, 'mia@example.com', 7, 'active'), (2, 2, 'noah@example.com', 8, 'active'), (3, 3, 'ola@example.com', 9, 'active'), (4, 1, 'mia@example.com', 7, 'active')`);
    await member('1', '1', '7', 20);
    await member('2', '2', '8', 20);
    await member('3', '3', '9', 20);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
    noah = await g.signIn('noah@example.com');
    ola = await g.signIn('ola@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  it.skipIf(!available)('opens any published course to a member of a plan that opens every one, naming the membership', async () => {
    expect(await titles('lessons_verified', mia)).toEqual([]);
    for (const course of [1, 2]) {
      const res = await enrol(mia, course, { way: 'membership' });
      expect(res.statusCode, res.body).toBe(201);
      expect((res.json() as { data: unknown }).data).toMatchObject({ way: 'membership', created: true, enrolment: { course_id: course, state: 'active', way: 'membership', membership_id: 1 } });
    }
    // Asked again: the enrolment there is answered, nothing written twice.
    const again = await enrol(mia, 1, { way: 'membership' });
    expect(again.statusCode).toBe(200);
    expect(await titles('lessons_verified', mia)).toEqual(['Hallo', 'Hola']);
    // A course the door does not open at all is not there.
    expect((await enrol(mia, 3, { way: 'membership' })).statusCode).toBe(404);
  });

  it.skipIf(!available)('opens a course of the collection to its member, and refuses one outside it', async () => {
    const res = await enrol(noah, 1, { way: 'membership' });
    expect(res.statusCode, res.body).toBe(201);
    expect(await refused(noah, 2)).toBe('409 plan');
    expect(await titles('lessons_verified', noah)).toEqual(['Hola']);
  });

  it.skipIf(!available)('never lets a member of a plan that gives credits in this way, even on a course its link table names', async () => {
    expect(await refused(ola, 2)).toBe('409 plan');
    expect(await titles('lessons_verified', ola)).toEqual([]);
  });

  it.skipIf(!available)("refuses a membership that is someone else's", async () => {
    expect(await refused(noah, 2, { way: 'membership', membership: '1' })).toBe('409 membership');
    expect(await refused(ola, 1, { way: 'membership', membership: '2' })).toBe('409 membership');
  });

  it.skipIf(!available)('shuts the lessons the moment the membership lapses, the enrolment kept; a new membership ties it again', async () => {
    const lapsed = ids['1']!;
    const unpaid = (await membershipsRepo(h.meta).move(lapsed.id, lapsed.version, { paidThrough: Date.now() - DAY }))!;
    expect(await titles('lessons_verified', mia)).toEqual([]);
    expect(await titles('courses_verified', mia)).toEqual([]);
    // The enrolments stay, with whatever was done on them.
    expect((await h.rows(`select course_id, state, way, membership_id from enrolments where person_id = 1 order by course_id`)).map((row) => [Number(row['course_id']), row['state'], row['way'], Number(row['membership_id'])])).toEqual([
      [1, 'active', 'membership', 1],
      [2, 'active', 'membership', 1],
    ]);
    expect(await refused(mia, 1)).toBe('409 membership');
    // Ended, then joins again: enrolling again ties the course to the new membership, and it opens once more.
    await membershipsRepo(h.meta).move(unpaid.id, unpaid.version, { status: 'ended' });
    await member('1', '4', '7', 20);
    const res = await enrol(mia, 1, { way: 'membership' });
    expect(res.statusCode, res.body).toBe(200);
    expect((res.json() as { data: { enrolment: Doc } }).data.enrolment).toMatchObject({ course_id: 1, way: 'membership', membership_id: 4 });
    expect(await titles('lessons_verified', mia)).toEqual(['Hola']);
  });

  it.skipIf(!available)('says an ended enrolment is not reopened by a membership', async () => {
    await h.rows(`update enrolments set state = 'ended' where person_id = 2 and course_id = 1`);
    expect(await refused(noah, 1)).toBe('409 exists');
  });
});
