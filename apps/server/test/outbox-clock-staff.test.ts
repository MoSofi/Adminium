// SPDX-License-Identifier: MIT
/**
 * PLAN 92'S MAIL ASKS on SQLite, Postgres and MySQL, through the outbox's own
 * producers and their minute scan:
 *
 *  - LA41: a reminder before a class tells each member still in it, each their
 *    own, once however often the scan runs; a weekly message (Monday 08:00 on
 *    the venue's clock) about each active guardian link goes to its guardian,
 *    once a week, never for an invited link; a daily one too;
 *  - LA42: a message to staff reaches a course's teachers through its staff
 *    links, at their own sign-in addresses, never a suspended one; with no
 *    link, every staff row the conditions keep (the office);
 *  - LA43: an invitation past its end is proved and confirmed by nobody; an
 *    active link keeps reaching.
 */
import { WEEK_DAYS } from '@adminium/manifest';
import { documentSequencesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople, withClassMail } from '../../../packages/manifest/test/school-people-fixture.js';
import { checkGuardianLink, invitationExpired } from '../src/crud/guardian-links.js';
import { createWriteService } from '../src/crud/write-service.js';
import { clockMoment } from '../src/outbox/clock-moment.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { loseRaceAt } from './lose-race.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.19' }));
// Two rows told a look, so that a producer by the clock has to go on where it stopped.
vi.mock('@adminium/manifest', async (original) => ({ ...(await original<typeof import('@adminium/manifest')>()), EVERY_ROWS_MOST: 2 }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const HOUR = 3_600_000;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}) });

/** The school's mail with the clock's producers and the staff's. */
function manifest(): Doc {
  const doc = withClassMail(schoolPeople());
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.19' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const table = (ref: string) => tables.find((one) => one['ref'] === ref)!;
  (table('classes')['columns'] as Doc[]).push({ ref: 'remind_hours', type: 'int', nullable: true });
  tables.push(
    { ref: 'staff', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'user_id', type: 'text', maxLength: 64, nullable: true, rules: { staff: true } }, { ref: 'kind', type: 'enum', enum: ['teacher', 'office'], default: 'teacher' }] },
    { ref: 'course_staff', columns: [pk, fk('course_id', 'courses'), fk('staff_id', 'staff')] },
  );
  const messages = table('messages');
  const columns = messages['columns'] as Doc[];
  (columns.find((one) => one['ref'] === 'kind')!)['enum'] = ['class-change', 'class-change-guardian', 'class-tomorrow', 'guardian-week', 'questions-daily', 'change-office'];
  columns.push(fk('session_id', 'sessions', true), fk('link_id', 'guardian_links', true), fk('course_id', 'courses', true), { ref: 'due_at', type: 'timestamptz', nullable: true });
  const outbox = doc['outbox'] as Doc;
  outbox['columns'] = { ...(outbox['columns'] as Doc), due: 'due_at' };
  outbox['links'] = { ...(outbox['links'] as Doc), session: 'session_id', link: 'link_id', course: 'course_id' };
  outbox['classes'] = { ...(outbox['classes'] as Doc), 'class-tomorrow': 'service', 'guardian-week': 'service', 'questions-daily': 'service', 'change-office': 'service' };
  outbox['kinds'] = { ...(outbox['kinds'] as Doc), 'class-tomorrow': 'studio-class-tomorrow', 'guardian-week': 'studio-guardian-week', 'questions-daily': 'studio-questions', 'change-office': 'studio-change-office' };
  const members = { table: 'class_members', from: 'class_id', to: 'person_id', where: [{ column: 'left_on', empty: true }] };
  const teachers = { from: 'id', through: [{ table: 'course_staff', from: 'course_id', to: 'staff_id' }], user: { table: 'staff', column: 'user_id' } };
  (outbox['producers'] as Doc[]).push(
    // LA41: each member, the class's own hours before the session.
    { kind: 'class-tomorrow', link: 'session_id', before: { table: 'sessions', at: 'starts_at', lead: { via: 'class_id', table: 'classes', column: 'remind_hours', max: 48 } }, each: { from: 'class_id', through: [members] } },
    // LA41: Monday 08:00, the guardian of each active link.
    {
      kind: 'guardian-week',
      link: 'link_id',
      every: { table: 'guardian_links', day: 'monday', at: '08:00', where: { column: 'state', eq: 'active' } },
      each: { from: 'id', through: [{ table: 'guardian_links', from: 'id', to: 'guardian_id' }] },
    },
    // LA42: every morning, each course's teachers.
    { kind: 'questions-daily', link: 'course_id', every: { table: 'courses', at: '08:00' }, staff: teachers },
    // LA42: a timetable change told to the office (every staff row of that kind).
    { kind: 'change-office', link: 'change_id', onCreate: { table: 'timetable_changes' }, staff: { user: { table: 'staff', column: 'user_id', where: [{ column: 'kind', in: ['office'] }] } } },
  );
  const template = (key: string, subject: string) => ({ key, name: subject, locales: { 'en-US': { subject, blocks: [{ block: 'email.text', data: { text: subject } }] } } });
  (doc['emailTemplates'] as Doc[]).push(template('studio-class-tomorrow', 'Class tomorrow'), template('studio-guardian-week', 'Your week'), template('studio-questions', 'Questions waiting'), template('studio-change-office', 'A class changed'));
  // LA43: an invitation that ends.
  (table('guardian_links')['columns'] as Doc[]).push({ ref: 'expires_at', type: 'timestamptz', nullable: true });
  const identity = (doc['publicAccess'] as Doc[]).find((entry) => entry['guardians'] !== undefined)!;
  identity['guardians'] = { ...(identity['guardians'] as Doc), expires: 'expires_at' };
  return doc;
}

/** A moment as every engine reads it written: UTC, no zone. */
const when = (ms: number): string => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

describe('the moment of a message by the clock', () => {
  it('is today\'s at the time once it has come, else yesterday\'s; with a day, that day\'s of this week or the last', () => {
    // Wednesday 2026-12-16, 10:00 UTC.
    const wednesday = Date.UTC(2026, 11, 16, 10, 0);
    expect(new Date(clockMoment(undefined, '08:00', 'UTC', wednesday)!).toISOString()).toBe('2026-12-16T08:00:00.000Z');
    expect(new Date(clockMoment(undefined, '11:00', 'UTC', wednesday)!).toISOString()).toBe('2026-12-15T11:00:00.000Z');
    expect(new Date(clockMoment('monday', '08:00', 'UTC', wednesday)!).toISOString()).toBe('2026-12-14T08:00:00.000Z');
    expect(new Date(clockMoment('wednesday', '11:00', 'UTC', wednesday)!).toISOString()).toBe('2026-12-09T11:00:00.000Z');
    // On the venue's clock: 08:00 in Lisbon in winter is 08:00 UTC; in New York it is 13:00 UTC.
    expect(new Date(clockMoment('monday', '08:00', 'America/New_York', wednesday)!).toISOString()).toBe('2026-12-14T13:00:00.000Z');
    expect(WEEK_DAYS).toHaveLength(7);
  });

  it('ends an invitation at its end, and never an active link', () => {
    const spec = { state: { column: 'state', active: 'active' }, expires: 'expires_at' };
    const now = Date.UTC(2026, 11, 16, 10, 0);
    expect(invitationExpired(spec, { state: 'invited', expires_at: new Date(now - 1000) }, now)).toBe(true);
    expect(invitationExpired(spec, { state: 'invited', expires_at: '2020-01-01 00:00:00' }, now)).toBe(true);
    expect(invitationExpired(spec, { state: 'invited', expires_at: new Date(now + 1000) }, now)).toBe(false);
    expect(invitationExpired(spec, { state: 'active', expires_at: '2026-01-01 00:00:00' }, now)).toBe(false);
    expect(invitationExpired(spec, { state: 'invited', expires_at: null }, now)).toBe(false);
    expect(invitationExpired({ state: spec.state }, { state: 'invited', expires_at: '2026-01-01 00:00:00' }, now)).toBe(false);
    const guardians = { table: 'links', guardian: 'g', student: 's', state: { column: 'state', active: 'active', ended: 'ended' }, proofs: { guardian: 'gp', student: 'sp', office: 'op' }, expires: 'expires_at' };
    const office = { origin: 'dashboard', hops: 0, actor: null, request: null } as never;
    expect(() => checkGuardianLink(guardians as never, 'links', office, { op: '2026-12-16 10:00:00' }, { state: 'invited', expires_at: '2020-01-01 00:00:00' })).toThrow(/invitation has ended/);
    expect(() => checkGuardianLink(guardians as never, 'links', office, { op: '2026-12-16 10:00:00' }, { state: 'invited', expires_at: '2999-01-01 00:00:00' })).not.toThrow();
  });
});

describe.each(LEGS)('plan 92\'s mail asks — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let producers: ReturnType<typeof createOutboxProducers>;
  let views: ReturnType<typeof createPublicViews>;
  let dana = '';
  let eve = '';
  let rui = '';
  const tableOf = async (ref: string) => {
    const view = (await views.viewFor(h.connectionId))!;
    const real = h.real(ref);
    return view.table((view.model.tables.find((one) => one.name === real) ?? view.model.tables.find((one) => one.name === ref)!).id);
  };
  const told = async (kind: string) =>
    (await h.rows(`select customer_id, to_address, session_id, link_id, course_id from messages where kind = '${kind}' order by to_address, id`)).map((row) =>
      [row['customer_id'], row['to_address'], row['session_id'] ?? row['link_id'] ?? row['course_id']].map((value) => (value === null || value === undefined ? '-' : String(value))).join(' '),
    );

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    views = createPublicViews(h.meta);
    producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: createWriteService({ sequences: documentSequencesRepo(h.meta) }) });
    const user = async (email: string, name: string, status?: 'suspended') => (await usersRepo(h.meta).create({ email, name, ...(status === undefined ? {} : { status }) })).id;
    dana = await user(`dana-${dialect}@school.test`, 'Dana');
    eve = await user(`eve-${dialect}@school.test`, 'Eve', 'suspended');
    rui = await user(`rui-${dialect}@school.test`, 'Rui');
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com'), (3, 'Leo', 'leo@example.com'), (4, 'Gus', 'gus@example.com'), (5, 'Ida', 'ida@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish'), (2, 'French')`);
    await h.rows(`insert into classes (id, course_id, name, remind_hours) values (1, 1, 'Tuesday', 24), (2, 2, 'Thursday', null)`);
    await h.rows(`insert into class_members (id, class_id, person_id, left_on) values (1, 1, 1, null), (2, 1, 2, null), (3, 1, 3, '2026-11-01')`);
    await h.rows(`insert into staff (id, name, user_id, kind) values (1, 'Dana', '${dana}', 'teacher'), (2, 'Eve', '${eve}', 'teacher'), (3, 'Rui', '${rui}', 'office'), (4, 'Nobody', null, 'teacher')`);
    await h.rows(`insert into course_staff (id, course_id, staff_id) values (1, 1, 1), (2, 1, 2), (3, 1, 4), (4, 2, 1)`);
    await h.rows(
      `insert into guardian_links (id, guardian_id, student_id, state, guardian_proved_at, student_accepted_at, ended_at, expires_at) values
        (1, 4, 1, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00', null, null),
        (2, 5, 2, 'invited', null, null, null, '2020-01-01 00:00:00')`,
    );
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)('reminds each member still in the class before it starts, once (LA41)', async () => {
    const start = Date.now() + 20 * HOUR;
    await h.rows(`insert into sessions (id, class_id, title, starts_at, ends_at) values (1, 1, 'Unit 4', '${when(start)}', '${when(start + HOUR)}'), (2, 2, 'Unit 1', '${when(start)}', '${when(start + HOUR)}')`);
    await producers.scan(Date.now());
    await producers.scan(Date.now());
    // Mia and Noor, each their own; Leo left; Thursday's class names no hours (no reminder).
    expect(await told('class-tomorrow')).toEqual(['1 mia@example.com 1', '2 noor@example.com 1']);
  });

  it.skipIf(!available)('tells each active link\'s guardian once a week, Monday 08:00, and each course\'s teachers every morning (LA41, LA42)', async () => {
    const monday = clockMoment('monday', '08:00', 'UTC', Date.now())!;
    await producers.scan(monday + 5 * 60_000);
    await producers.scan(monday + 6 * 60_000);
    // Gus follows Mia: one message; Ida's link is only invited.
    expect(await told('guardian-week')).toEqual(['4 gus@example.com 1']);
    // A day and more after the moment, nothing late is sent.
    await h.rows(`delete from messages where kind = 'guardian-week'`);
    const fresh = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: createWriteService({ sequences: documentSequencesRepo(h.meta) }) });
    await fresh.scan(monday + 25 * HOUR);
    expect(await told('guardian-week')).toEqual([]);
    // Every morning: Dana teaches both courses, Eve is suspended, the fourth staff row names nobody who signs in.
    // (The scans above ran the daily one for their own mornings: start from none, with a scan that has run nothing.)
    await h.rows(`delete from messages where kind = 'questions-daily'`);
    const morning = clockMoment(undefined, '08:00', 'UTC', Date.now())!;
    const daily = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: createWriteService({ sequences: documentSequencesRepo(h.meta) }) });
    await daily.scan(morning + 60_000);
    await daily.scan(morning + 2 * 60_000);
    expect(await told('questions-daily')).toEqual([`- dana-${dialect}@school.test 1`, `- dana-${dialect}@school.test 2`]);
  });

  it.skipIf(!available)('tells every row a message by the clock is about, however many others the table holds and however few go at a time', async () => {
    const monday = clockMoment('monday', '08:00', 'UTC', Date.now())!;
    await h.rows(`delete from messages where kind = 'guardian-week'`);
    // More rows than one look tells, none of them meeting `where`, before the ones that do.
    const invited = Array.from({ length: 1200 }, (_, i) => `(${String(1000 + i)}, 5, 2, 'invited')`);
    for (let i = 0; i < invited.length; i += 400) await h.rows(`insert into guardian_links (id, guardian_id, student_id, state) values ${invited.slice(i, i + 400).join(', ')}`);
    await h.rows(`insert into guardian_links (id, guardian_id, student_id, state, guardian_proved_at, student_accepted_at) values ${[9001, 9002, 9003, 9004].map((id) => `(${String(id)}, 4, 3, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00')`).join(', ')}`);
    const fresh = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: createWriteService({ sequences: documentSequencesRepo(h.meta) }) });
    const counts: number[] = [];
    for (let minute = 1; minute <= 4; minute += 1) {
      await fresh.scan(monday + minute * 60_000);
      counts.push((await told('guardian-week')).length);
    }
    expect(counts).toEqual([2, 4, 5, 5]);
    await h.rows('delete from messages where link_id >= 1000');
    await h.rows('delete from guardian_links where id >= 1000');
  });

  it.skipIf(!available)('tells the office of a change, every staff row of that kind at its own address (LA42)', async () => {
    await h.rows(`insert into timetable_changes (id, class_id, note) values (1, 1, 'Room 4')`);
    const table = await tableOf('timetable_changes');
    const after = (await h.rows(`select * from timetable_changes where id = 1`))[0]!;
    const event = { connectionId: h.connectionId, table, action: 'create', entity: { connectionId: h.connectionId, table: table.id, pk: { id: 1 }, label: '' }, before: null, after } as never;
    await producers.onRecordEvent(event);
    await producers.onRecordEvent(event);
    expect(await told('change-office')).toEqual([`- rui-${dialect}@school.test -`]);
  });

  it.skipIf(!available)('waits once for an outbox that is held, and hands everybody else to the job', async () => {
    const user = await usersRepo(h.meta).create({ email: `pia-${dialect}@school.test`, name: 'Pia' });
    await h.rows(`insert into staff (id, name, user_id, kind) values (5, 'Pia', '${user.id}', 'office')`);
    await h.rows(`insert into timetable_changes (id, class_id, note) values (2, 1, 'Room 5')`);
    const table = await tableOf('timetable_changes');
    const after = (await h.rows(`select * from timetable_changes where id = 2`))[0]!;
    const asked: { kind: string; person?: unknown; staff?: string }[] = [];
    const held = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: createWriteService({ sequences: documentSequencesRepo(h.meta) }), askAgain: async (payload) => void asked.push(payload as never) });
    let tries = 0;
    const restore = loseRaceAt(dialect, { test: (sql: string) => /^insert into \S*messages/i.test(sql) && (tries += 1) > 0 } as never, 'race', 0, true);
    await held.onRecordEvent({ connectionId: h.connectionId, table, action: 'create', entity: { connectionId: h.connectionId, table: table.id, pk: { id: 2 }, label: '' }, before: null, after } as never);
    restore();
    expect(tries).toBe(1);
    // The class's two members, the guardian of one, and both of the office: each asked for once.
    expect(asked.filter((one) => one.kind === 'change-office').map((one) => one.staff).sort()).toEqual([rui, user.id].sort());
    expect(new Set(asked.map((one) => JSON.stringify([one.kind, one.person ?? null, one.staff ?? null]))).size).toBe(asked.length);
    const before = (await h.rows('select id from messages')).length;
    for (const payload of asked) expect(await held.queueAgain(payload as never)).toBe(true);
    expect((await h.rows('select id from messages')).length).toBe(before + asked.length);
    expect(asked.length).toBeGreaterThan(3);
  });
});
