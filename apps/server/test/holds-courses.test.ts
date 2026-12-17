// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE HOLDS GATE FOR COURSES, through the public door, on
 * SQLite, Postgres and MySQL. A learner reads a course's lessons by any way
 * in — an enrolment while active and not past its end, a credit while the
 * membership it came from is current, an accepted application to a
 * programme between its dates, a class's own releases — and only the
 * lessons that have opened (released, dripped from the enrolment's start,
 * the earlier lesson complete). Their progress is held through the lesson
 * it names: made, changed and read only for a lesson they hold, and a
 * change never moves it to another lesson.
 */
import { validateManifest } from '@adminium/manifest';
import { membershipsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { lessonsHolds, school } from '../../../packages/manifest/test/courses-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));
// The memberships word installs here as it will once the release runs it.
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;
type Doc = Record<string, unknown>;

/** A moment as every engine reads it written: UTC, no zone. */
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');
const day = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 10);

function manifest(): Doc {
  // The membership "all courses" source would open every lesson: left out here, so each other way is seen on its own.
  const { membership: _all, ...holds } = lessonsHolds();
  const doc = school({ lessons: { holds } });
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.16' };
  // A second key a person opens by their own row's link: such a session is no person, and holds nothing.
  const customers = (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === 'customers')!;
  (customers['columns'] as Doc[]).push({ ref: 'link_token', type: 'text', maxLength: 32, nullable: true, rules: { code: { length: 16 } } });
  doc['publicKeys'] = { card: {} };
  (doc['publicAccess'] as Doc[]).push(
    { table: 'customers', methods: ['GET'], select: ['name'], claim: { by: 'token', column: 'link_token' }, key: 'card' },
    { table: 'lessons', methods: ['GET'], select: ['id', 'title'], holds, key: 'card' },
  );
  return doc;
}

describe.each(LEGS)('the holds gate for courses — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let card: Served;
  let g: ReturnType<typeof guest>;
  let mia: string;
  let membersTable: string;

  const titles = async (): Promise<string[] | number> => {
    const res = await g.request('GET', '/records/lessons_verified', { session: mia });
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
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish'), (2, 'French'), (3, 'German'), (4, 'Italian'), (5, 'Portuguese')`);
    await h.rows(
      `insert into lessons (id, course_id, title, opens_at, drip_days) values
        (1, 1, 'Hola', null, null), (2, 1, 'Week two', null, 7), (3, 1, 'Not yet', '${when(DAY)}', null), (4, 1, 'After Hola', null, null),
        (5, 2, 'Bonjour', null, null), (6, 3, 'Hallo', null, null), (7, 4, 'Ciao', null, null), (8, 4, 'Ciao again', null, null), (9, 5, 'Ola', null, null)`,
    );
    await h.rows(`insert into lesson_prerequisites (id, lesson_id, needs_lesson_id) values (1, 4, 1)`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'All', 30.00, 'month', 1, null, ${yes}, null, null, null)`);
    await h.rows(`insert into memberships (id, customer_id, email, plan_id, status) values (1, 1, 'mia@example.com', 7, 'active')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    card = await servePublic(h, keys['card']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await card.close();
    await h.close();
  });

  it.skipIf(!available)('opens an enrolled course’s lessons as they open: released, dripped, in order', async () => {
    expect(await titles()).toBe(403);
    await h.rows(`insert into enrolments (id, person_id, course_id, class_id, state, starts_at, ends_at) values (1, 1, 1, null, 'active', '${when(-3 * DAY)}', null), (2, 2, 2, null, 'active', '${when(-DAY)}', null)`);
    // Hola only: "Week two" drips at day 7, "Not yet" opens tomorrow, "After Hola" needs Hola done. Noor's French is hers.
    expect(await titles()).toEqual(['Hola']);
    await h.rows(`update enrolments set starts_at = '${when(-8 * DAY)}' where id = 1`);
    expect(await titles()).toEqual(['Hola', 'Week two']);
  });

  it.skipIf(!available)('keeps progress to lessons held, never moved to another, and opens the next once one is complete', async () => {
    const made = await g.request('POST', '/records/progress_verified', { payload: { values: { lesson_id: 1, seconds: 30 } }, session: mia });
    expect(made.statusCode, made.body).toBe(201);
    const id = (made.json() as { data: { id: number } }).data.id;
    // A lesson of a course not held, one not yet open, and one whose earlier lesson is not done: refused alike.
    for (const lesson of [5, 3, 4]) {
      const refused = await g.request('POST', '/records/progress_verified', { payload: { values: { lesson_id: lesson, seconds: 1 } }, session: mia });
      expect(refused.statusCode, `${String(lesson)}: ${refused.body}`).toBe(403);
      expect(refused.json()).toMatchObject({ error: { code: 'PUBLIC_NOT_HOLDING' } });
    }
    const kept = await g.request('PATCH', `/records/progress_verified/${String(id)}`, { payload: { values: { seconds: 90 } }, session: mia });
    expect(kept.statusCode, kept.body).toBe(200);
    const moved = await g.request('PATCH', `/records/progress_verified/${String(id)}`, { payload: { values: { lesson_id: 2 } }, session: mia });
    expect(moved.statusCode, moved.body).toBe(400);
    // Adminium marks Hola complete: "After Hola" opens.
    await h.rows(`update progress set completed_at = '${when(0)}' where id = ${String(id)}`);
    expect(await titles()).toEqual(['After Hola', 'Hola', 'Week two']);
    // The enrolment ends: the lessons shut, and so does the progress on them, to read and to change.
    await h.rows(`update enrolments set state = 'ended' where id = 1`);
    expect(await titles()).toBe(403);
    expect((await g.request('PATCH', `/records/progress_verified/${String(id)}`, { payload: { values: { seconds: 120 } }, session: mia })).statusCode).toBe(403);
    expect((await g.request('GET', '/records/progress_verified', { session: mia })).statusCode).toBe(403);
    // Ended by its date instead: an end in the past shuts as well.
    await h.rows(`update enrolments set state = 'active', ends_at = '${when(-DAY)}' where id = 1`);
    expect(await titles()).toBe(403);
    await h.rows(`update enrolments set ends_at = '${when(30 * DAY)}' where id = 1`);
    expect(await titles()).toEqual(['After Hola', 'Hola', 'Week two']);
    await h.rows(`delete from enrolments where id = 1`);
  });

  it.skipIf(!available)('opens a programme’s courses between its dates', async () => {
    await h.rows(`insert into programmes (id, title, starts_on, ends_on) values (1, 'German year', '${day(-10 * DAY)}', null), (2, 'Later', '${day(5 * DAY)}', null)`);
    await h.rows(`insert into programme_courses (id, programme_id, course_id) values (1, 1, 3), (2, 2, 2)`);
    await h.rows(`insert into applications (id, person_id, programme_id, state) values (1, 1, 1, 'sent'), (2, 1, 2, 'accepted')`);
    // Sent, not accepted; and the accepted one has not started.
    expect(await titles()).toBe(403);
    await h.rows(`update applications set state = 'accepted' where id = 1`);
    expect(await titles()).toEqual(['Hallo']);
    await h.rows(`update programmes set ends_on = '${day(-DAY)}' where id = 1`);
    expect(await titles()).toBe(403);
    await h.rows(`delete from applications`);
  });

  it.skipIf(!available)('opens a class’s lessons on the class’s own release', async () => {
    await h.rows(`insert into classes (id, course_id, name) values (1, 4, 'Tuesday')`);
    await h.rows(`insert into class_members (id, class_id, person_id, left_on) values (1, 1, 1, null)`);
    await h.rows(`insert into class_releases (id, class_id, lesson_id, opens_at) values (1, 1, 7, '${when(-DAY)}'), (2, 1, 8, '${when(DAY)}')`);
    expect(await titles()).toEqual(['Ciao']);
    await h.rows(`update class_members set left_on = '${day(-DAY)}' where id = 1`);
    expect(await titles()).toBe(403);
  });

  it.skipIf(!available)('opens a credit’s course only while the membership it came from is current', async () => {
    await h.rows(`insert into course_unlocks (id, person_id, course_id, membership_id, recalled_at) values (1, 1, 5, 1, null)`);
    // The membership row is there, but Adminium's own record has no current membership for it.
    expect(await titles()).toBe(403);
    const live = await membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey: '1', memberKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!live.ok) throw new Error('slot taken');
    const paid = await membershipsRepo(h.meta).move(live.membership.id, live.membership.version, { paidThrough: Date.now() + 20 * DAY });
    expect((await membershipsRepo(h.meta).get(live.membership.id))?.firstAccessAt).toBeNull();
    expect(await titles()).toEqual(['Ola']);
    // A read that returned what the membership opened is its first access (LA27), stamped once.
    const first = (await membershipsRepo(h.meta).get(live.membership.id))?.firstAccessAt;
    expect(first).toEqual(expect.any(Number));
    expect(await titles()).toEqual(['Ola']);
    expect((await membershipsRepo(h.meta).get(live.membership.id))?.firstAccessAt).toBe(first);
    // Recalled: shut at once.
    await h.rows(`update course_unlocks set recalled_at = '${when(0)}' where id = 1`);
    expect(await titles()).toBe(403);
    await h.rows(`update course_unlocks set recalled_at = null where id = 1`);
    // A credit naming somebody else's current membership opens nothing: Noor's, spent by Mia.
    const hers = await membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey: '2', memberKey: '2', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!hers.ok) throw new Error('slot taken');
    await membershipsRepo(h.meta).move(hers.membership.id, hers.membership.version, { paidThrough: Date.now() + 20 * DAY });
    await h.rows(`insert into memberships (id, customer_id, email, plan_id, status) values (2, 2, 'noor@example.com', 7, 'active')`);
    await h.rows(`update course_unlocks set membership_id = 2 where id = 1`);
    expect(await titles()).toBe(403);
    // Noor's membership opened nothing for Mia: never stamped by Mia's reads.
    expect((await membershipsRepo(h.meta).get(hers.membership.id))?.firstAccessAt).toBeNull();
    await h.rows(`update course_unlocks set membership_id = 1 where id = 1`);
    // The membership lapses: the credit opens nothing.
    await membershipsRepo(h.meta).move(paid!.id, paid!.version, { paidThrough: Date.now() - DAY });
    expect(await titles()).toBe(403);
  });

  it.skipIf(!available)('holds nothing for a session opened by a row’s own link', async () => {
    await h.rows(`insert into enrolments (id, person_id, course_id, class_id, state, starts_at, ends_at) values (9, 1, 2, null, 'active', '${when(-DAY)}', null)`);
    expect(await titles()).toEqual(['Bonjour']);
    const token = 'MXAQWNPXNK234567';
    await h.rows(`update customers set link_token = '${token}' where id = 1`);
    const opened = await card.composed.app.inject({ method: 'POST', url: '/api/v1/public/claim/token', remoteAddress: g.from(), headers: card.headers(), payload: { token } });
    expect(opened.statusCode, opened.body).toBe(200);
    const session = (opened.json() as { data: { session: string } }).data.session;
    const read = await card.get('/records/lessons_claimed', session);
    expect(read.statusCode, read.body).toBe(403);
    expect(read.json()).toMatchObject({ error: { code: 'PUBLIC_NOT_HOLDING' } });
    await h.rows(`delete from enrolments where id = 9`);
  });
});
