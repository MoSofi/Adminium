// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LEARNER'S FILES ON A HAND-IN, on SQLite, Postgres and MySQL, through the
 * whole server. A signed-in learner uploads files for their work on an
 * assignment of a course they hold (`uploads` on their own submissions entry,
 * held through the assignment), names them in the hand-in, and reads them
 * back one by one (`files` on a list column, `?file=<id>`). The kind, the size and how many a hand-in takes are the
 * column's rule. Another learner can neither name nor read them. The course's
 * teacher opens them on the record; a teacher of another course does not
 * reach the row, nor its files.
 */
import { validateManifest } from '@adminium/manifest';
import { filesRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { school } from '../../../packages/manifest/test/courses-fixture.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.20' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const KB = 1024;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references });
const pdf = (size: number) => Buffer.concat([Buffer.from('%PDF-1.7\n', 'latin1'), Buffer.alloc(Math.max(0, size - 9), 0x20)]);
const SCRIPT = Buffer.from('#!/bin/sh\necho hi\n', 'latin1');

function manifest(): Doc {
  const doc = school({
    more: [
      {
        table: 'assignments',
        methods: ['GET'],
        select: ['id', 'course_id', 'title'],
        level: 'verified',
        holds: { rows: [{ table: 'enrolments', by: 'person_id', where: [{ column: 'state', in: ['active'] }], match: { column: 'course_id', row: 'course_id' } }] },
      },
      {
        table: 'submissions',
        methods: ['GET', 'POST', 'PATCH'],
        select: ['id', 'assignment_id', 'state', 'files'],
        writable: ['assignment_id', 'state', 'files'],
        writableValues: { state: ['draft', 'handed_in'] },
        uploads: ['files'],
        files: ['files'],
        claimedBy: { table: 'customers', column: 'person_id' },
        level: 'verified',
        holds: { via: { column: 'assignment_id', table: 'assignments' } },
      },
    ],
  });
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.20' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  tables.find((table) => table['ref'] === 'courses')!['belongs'] = [{ through: { table: 'course_staff', link: 'course_id', user: 'staff_id', person: 'user_id' } }];
  tables.push(
    { ref: 'staff', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'user_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } }] },
    { ref: 'course_staff', columns: [pk, fk('course_id', 'courses'), fk('staff_id', 'staff')] },
    { ref: 'assignments', columns: [pk, fk('course_id', 'courses'), { ref: 'title', type: 'text', maxLength: 120 }], belongs: [{ via: 'course_id' }] },
    {
      ref: 'submissions',
      columns: [
        pk,
        fk('person_id', 'customers'),
        fk('assignment_id', 'assignments'),
        { ref: 'state', type: 'enum', enum: ['draft', 'handed_in'], default: 'draft' },
        // Up to three files a hand-in, each a PDF or a picture of 64 KB at most.
        { ref: 'files', type: 'json', nullable: true, rules: { file: { accept: ['pdf', 'png', 'jpeg'], maxBytes: 64 * KB, maxCount: 3, upload: { kinds: ['pdf', 'png', 'jpg'], maxBytes: 64 * KB, maxCount: 3 } } } },
      ],
      belongs: [{ via: 'assignment_id' }],
    },
  );
  doc['roles'] = [
    {
      key: 'teacher',
      name: 'Teacher',
      permissions: ['table:@submissions:read', 'table:@assignments:read', 'page:@studio-members:view'],
      limits: { submissions: { rows: { read: { reach: 'own' } } }, assignments: { rows: { read: { reach: 'own' } } } },
    },
  ];
  return doc;
}

describe.each(LEGS)('a learner’s files on a hand-in — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  const s: Record<string, string> = {};
  const staff: Record<string, string> = {};
  let hand = 0;
  let files: string[] = [];

  const upload = (session: string, body: Buffer, name = 'work.pdf', type = 'application/pdf') =>
    shop.composed.app.inject({
      method: 'POST',
      url: `/api/v1/public/uploads?${new URLSearchParams({ ref: 'submissions_verified', column: 'files', name }).toString()}`,
      remoteAddress: `10.3.0.${String(Object.keys(s).length + files.length + 2)}`,
      headers: shop.headers(session, { 'content-type': type }),
      payload: body,
    });
  const uploaded = async (session: string, body: Buffer) => {
    const res = await upload(session, body);
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: { id: string } }).data.id;
  };
  const reason = (res: { json: () => unknown }) => (res.json() as { error: { params?: { reason?: string } } }).error.params?.reason;
  const signedIn = async (name: string, staffId: number) => {
    const user = await usersRepo(h.meta).create({ email: `${name}@school.dev`, name, passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('studio-teacher'))!.id);
    await h.rows(`insert into staff (id, name, user_id) values (${String(staffId)}, '${name}', '${user.id}')`);
    const login = await shop.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: user.email, password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    return sessionCookie(login.headers['set-cookie']);
  };

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, manifest());
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Leo', 'leo@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish'), (2, 'Maths')`);
    await h.rows(`insert into enrolments (id, person_id, course_id, class_id, state, starts_at, ends_at) values (1, 1, 1, null, 'active', '2026-01-01 00:00:00', null), (2, 2, 1, null, 'active', '2026-01-01 00:00:00', null)`);
    await h.rows(`insert into assignments (id, course_id, title) values (1, 1, 'Essay'), (2, 2, 'Proofs')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    s['mia'] = await g.signIn('mia@example.com');
    s['leo'] = await g.signIn('leo@example.com');
    staff['daniel'] = await signedIn('daniel', 1);
    staff['olga'] = await signedIn('olga', 2);
    await h.rows(`insert into course_staff (id, course_id, staff_id) values (1, 1, 1), (2, 2, 2)`);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('takes the learner’s files into their hand-in on an assignment they hold, and reads them back', async () => {
    files = [await uploaded(s['mia']!, pdf(2 * KB)), await uploaded(s['mia']!, pdf(3 * KB))];
    const made = await g.request('POST', '/records/submissions_verified', { payload: { values: { assignment_id: 1, state: 'draft', files } }, session: s['mia']! });
    expect(made.statusCode, made.body).toBe(201);
    hand = (made.json() as { data: { id: number } }).data.id;
    // A third, added to the draft, then handed in.
    const third = await uploaded(s['mia']!, pdf(KB));
    const stored = (await h.rows(`select files from submissions where id = ${String(hand)}`))[0]!['files'];
    const held = (typeof stored === 'string' ? JSON.parse(stored) : stored) as string[];
    expect(held).toHaveLength(2);
    const handed = await g.request('PATCH', `/records/submissions_verified/${String(hand)}`, { payload: { values: { state: 'handed_in', files: [...held, third] } }, session: s['mia']! });
    expect(handed.statusCode, handed.body).toBe(200);
    files = (handed.json() as { data: { files: string[] } }).data.files;
    expect(files).toHaveLength(3);
    for (const file of files) expect(await filesRepo(h.meta).findById(file)).toMatchObject({ kind: 'upload', entityId: String(hand) });
    const own = await g.request('GET', `/files/submissions_verified/${String(hand)}/files?file=${files[0]!}`, { session: s['mia']! });
    expect(own.statusCode, own.body).toBe(200);
  });

  it.skipIf(!available)('holds the learner to the column’s kinds, size and count, and to an assignment of a course they hold', async () => {
    const script = await upload(s['mia']!, SCRIPT, 'run.pdf');
    expect(script.statusCode).toBe(415);
    expect(reason(script)).toBe('kind');
    const big = await upload(s['mia']!, pdf(65 * KB));
    expect(big.statusCode).toBe(413);
    const four = [await uploaded(s['mia']!, pdf(KB)), await uploaded(s['mia']!, pdf(KB)), await uploaded(s['mia']!, pdf(KB)), await uploaded(s['mia']!, pdf(KB))];
    const many = await g.request('POST', '/records/submissions_verified', { payload: { values: { assignment_id: 1, state: 'draft', files: four } }, session: s['mia']! });
    expect(many.statusCode).toBe(400);
    expect(reason(many)).toBe('too-many-files');
    // An assignment of a course Mia does not hold: no hand-in at all.
    const other = await g.request('POST', '/records/submissions_verified', { payload: { values: { assignment_id: 2, state: 'draft', files: four.slice(0, 1) } }, session: s['mia']! });
    expect(other.statusCode).toBeGreaterThanOrEqual(400);
  });

  it.skipIf(!available)('lets another learner neither name the files nor read them', async () => {
    const leos = await uploaded(s['leo']!, pdf(KB));
    const named = await g.request('POST', '/records/submissions_verified', { payload: { values: { assignment_id: 1, state: 'draft', files: [files[0]!] } }, session: s['leo']! });
    // Refused as any file not here is, the column and the reason said: nothing of whose it is.
    expect(named.statusCode).toBe(400);
    expect((named.json() as { error: { params?: Doc } }).error.params).toMatchObject({ column: 'files', reason: 'file-not-here' });
    expect((await h.rows('select id from submissions where person_id = 2')).length).toBe(0);
    const own = await g.request('POST', '/records/submissions_verified', { payload: { values: { assignment_id: 1, state: 'draft', files: [leos] } }, session: s['leo']! });
    expect(own.statusCode, own.body).toBe(201);
    expect((await g.request('GET', `/files/submissions_verified/${String(hand)}/files?file=${files[0]!}`, { session: s['leo']! })).statusCode).toBe(404);
  });

  it.skipIf(!available)('opens the files to the course’s teacher on the record, and to no teacher of another course', async () => {
    const daniel = await shop.composed.app.inject({ method: 'GET', url: `/api/v1/files/${files[0]!}/content`, headers: { cookie: staff['daniel']! } });
    expect(daniel.statusCode, daniel.body).toBe(200);
    expect(daniel.rawPayload.subarray(0, 8).toString('latin1')).toBe('%PDF-1.7');
    const olga = await shop.composed.app.inject({ method: 'GET', url: `/api/v1/files/${files[0]!}/content`, headers: { cookie: staff['olga']! } });
    expect(olga.statusCode).toBeGreaterThanOrEqual(403);
  });
});
