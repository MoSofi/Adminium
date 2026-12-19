// SPDX-License-Identifier: AGPL-3.0-only
/**
 * TWO GUARDIAN RULES, through the public door and the write service, on
 * SQLite, Postgres and MySQL:
 *
 *  - a write an entry keeps for the guardian (`guardian.only`) is the linked
 *    guardian's alone: the student it is about reads it and never makes it
 *    (a minor never approves their own purchase);
 *  - a proof is of an address: when the address a person signs in with
 *    changes, the proofs made from the old one go — the guardian's side takes
 *    every proof of the link with it, the student's side their accept — and a
 *    link no longer proved leaves the active state, whoever wrote the change.
 */
import { manifestsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { createGuardianAddressWatch } from '../src/crud/guardian-address.js';
import { bothDoors, createGuardianLinkGuard } from '../src/crud/guardian-links.js';
import { createHoldsSourceDoor } from '../src/crud/holds-source-door.js';
import type { WriteContext } from '../src/crud/write-service.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.19' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const OFFICE: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'system', id: null, label: 'Office' }, request: null };
const PROVED = '2026-12-01 10:00:00';

function manifest(): Doc {
  const doc = schoolPeople();
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  // A minor's purchase waits for a guardian's yes: the guardian answers it, stamped as theirs, and the student only reads it.
  tables.push({
    ref: 'approvals',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'student_id', type: 'fk', references: 'customers' },
      { ref: 'guardian_id', type: 'fk', references: 'customers', nullable: true },
      { ref: 'state', type: 'enum', enum: ['waiting', 'approved', 'refused'], default: 'waiting' },
    ],
  });
  (doc['publicAccess'] as Doc[]).push({
    table: 'approvals',
    methods: ['GET', 'PATCH'],
    select: ['id', 'state', 'guardian_id'],
    writable: ['state'],
    writableValues: { state: ['approved', 'refused'] },
    claimedBy: { table: 'customers', column: 'student_id' },
    level: 'verified',
    guardian: { writes: ['PATCH'], stamp: 'guardian_id', only: true },
  });
  // A link the address of one of its people moved goes back to being an invitation.
  const identity = (doc['publicAccess'] as Doc[]).find((entry) => entry['guardians'] !== undefined)!;
  const guardians = identity['guardians'] as Doc;
  identity['guardians'] = { ...guardians, state: { ...(guardians['state'] as Doc), invited: 'invited' } };
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.19' };
  return doc;
}

describe.each(LEGS)('guardian writes and addresses — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let w: Awaited<ReturnType<typeof writerFor>>;
  const s: Record<string, string> = {};

  const as = (session: string, method: 'GET' | 'POST' | 'PATCH', url: string, student: string | null, payload?: Doc) =>
    shop.composed.app.inject({
      method,
      url: `/api/v1/public${url}`,
      remoteAddress: g.from(),
      headers: { ...shop.headers(session), ...(student === null ? {} : { 'x-adminium-public-for': student }) },
      ...(payload === undefined ? {} : { payload }),
    });
  const marks = async (session: string, student: string): Promise<string[] | string> => {
    const res = await as(session, 'GET', '/records/grades_verified', student);
    if (res.statusCode !== 200) return `${String(res.statusCode)} ${(res.json() as { error: { code: string } }).error.code}`;
    return (res.json() as { data: { subject: string }[] }).data.map((row) => row.subject).sort();
  };
  const move = (session: string, id: number, verb: 'prove' | 'accept') => as(session, 'POST', `/guardians/${String(id)}/${verb}`, null, {});
  const link = async (id: number) => {
    const row = (await h.rows(`select state, guardian_proved_at, student_accepted_at, office_confirmed_at from guardian_links where id = ${String(id)}`))[0]!;
    const has = (column: string) => row[column] !== null && row[column] !== undefined;
    return { state: row['state'], guardian: has('guardian_proved_at'), student: has('student_accepted_at'), office: has('office_confirmed_at') };
  };
  const approval = async (id: number) => {
    const row = (await h.rows(`select state, guardian_id from approvals where id = ${String(id)}`))[0]!;
    return { state: row['state'], guardian: row['guardian_id'] === null ? null : Number(row['guardian_id']) };
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    const manifests = manifestsRepo(h.meta, addOnCredentialCryptoFromSecret(TEST_SECRET));
    w = await writerFor(h, 'Europe/London', {
      holdsSourceDoor: bothDoors(createHoldsSourceDoor({ meta: h.meta, manifests }), createGuardianLinkGuard({ meta: h.meta, manifests })),
      addressProofs: createGuardianAddressWatch({ meta: h.meta, manifests }),
    });
    await mailReady(h.meta);
    const yes = dialect === 'postgres' ? 'true' : '1';
    const no = dialect === 'postgres' ? 'false' : '0';
    // Leo is a minor whom Carla follows (the office checked); Mia an adult whom Gus follows (she accepted).
    await h.rows(
      `insert into customers (id, name, email, minor) values (1, 'Mia', 'mia@example.com', ${no}), (2, 'Gus', 'gus@example.com', ${no}), (3, 'Leo', 'leo@example.com', ${yes}), (4, 'Carla', 'carla@example.com', ${no})`,
    );
    await h.rows(`insert into grades (id, person_id, subject, mark) values (1, 1, 'Maths', 'A'), (2, 3, 'Music', 'B')`);
    await h.rows(
      `insert into guardian_links (id, guardian_id, student_id, state, guardian_proved_at, student_accepted_at, office_confirmed_at) values ` +
        `(1, 4, 3, 'active', '${PROVED}', null, '${PROVED}'), (2, 2, 1, 'active', '${PROVED}', '${PROVED}', null)`,
    );
    await h.rows(`insert into approvals (id, student_id, guardian_id, state) values (1, 3, 4, 'waiting'), (2, 3, 4, 'waiting')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    s['leo'] = await g.signIn('leo@example.com');
    s['carla'] = await g.signIn('carla@example.com');
    s['mia'] = await g.signIn('mia@example.com');
    s['gus'] = await g.signIn('gus@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  describe('a write kept for the guardian', () => {
    it.skipIf(!available)('is never the student’s own: a minor reads their approval and cannot answer it', async () => {
      // Control: Leo reads the approval waiting on Carla.
      const listed = await as(s['leo']!, 'GET', '/records/approvals_verified', null);
      expect(listed.statusCode, listed.body).toBe(200);
      expect((listed.json() as { data: Doc[] }).data.map((row) => row['state'])).toEqual(['waiting', 'waiting']);
      const own = await as(s['leo']!, 'PATCH', '/records/approvals_verified/1', null, { values: { state: 'approved' } });
      expect(own.statusCode, own.body).toBe(404);
      expect(await approval(1)).toEqual({ state: 'waiting', guardian: 4 });
    });

    it.skipIf(!available)('is the linked guardian’s, stamped with their own key', async () => {
      // Another guardian pre-named on the row is never who answered: the stamp says who did.
      await h.rows(`update approvals set guardian_id = null where id = 2`);
      const answered = await as(s['carla']!, 'PATCH', '/records/approvals_verified/2', '3', { values: { state: 'approved' } });
      expect(answered.statusCode, answered.body).toBe(200);
      expect(await approval(2)).toEqual({ state: 'approved', guardian: 4 });
      // A guardian who follows nobody here answers nothing.
      expect((await as(s['gus']!, 'PATCH', '/records/approvals_verified/1', '3', { values: { state: 'approved' } })).statusCode).toBe(403);
    });

    it.skipIf(!available)('leaves a write the guardian shares with the student to both (an absence note)', async () => {
      const own = await as(s['mia']!, 'POST', '/records/absence_notes_verified', null, { values: { from_on: '2026-12-21', reason: 'family' } });
      expect(own.statusCode, own.body).toBe(201);
      const theirs = await as(s['gus']!, 'POST', '/records/absence_notes_verified', '1', { values: { from_on: '2026-12-22', reason: 'family' } });
      expect(theirs.statusCode, theirs.body).toBe(201);
    });
  });

  describe('an address a proof was made from', () => {
    it.skipIf(!available)('leaves a link alone when another column, or only the case of the address, changes', async () => {
      await w.update('customers', 4, { name: 'Carla S.' }, OFFICE);
      await w.update('customers', 4, { email: 'Carla@Example.com' }, OFFICE);
      expect(await link(1)).toEqual({ state: 'active', guardian: true, student: false, office: true });
      expect(await marks(s['carla']!, '3')).toEqual(['Music']);
    });

    it.skipIf(!available)('takes every proof of the link when the guardian’s address changes: the new mailbox reaches nothing until the office checks again', async () => {
      await w.update('customers', 4, { email: 'carla.new@example.com' }, OFFICE);
      expect(await link(1)).toEqual({ state: 'invited', guardian: false, student: false, office: false });
      s['carlaNew'] = await g.signIn('carla.new@example.com');
      expect(await marks(s['carlaNew']!, '3')).toBe('403 PUBLIC_NOT_GUARDIAN');
      // The new mailbox proving itself is not enough: the other side says yes again.
      const proved = await move(s['carlaNew']!, 1, 'prove');
      expect(proved.statusCode, proved.body).toBe(200);
      expect(await marks(s['carlaNew']!, '3')).toBe('403 PUBLIC_NOT_GUARDIAN');
      expect((await as(s['carlaNew']!, 'PATCH', '/records/approvals_verified/1', '3', { values: { state: 'approved' } })).statusCode).toBe(403);
      // The office checks again, outside the app, and the link reaches.
      await w.update('guardian_links', 1, { office_confirmed_at: '2026-12-18T10:00:00Z', state: 'active' }, OFFICE);
      expect(await marks(s['carlaNew']!, '3')).toEqual(['Music']);
    });

    it.skipIf(!available)('takes the student’s accept when the student’s address changes, until they accept again', async () => {
      expect(await marks(s['gus']!, '1')).toEqual(['Maths']);
      await w.update('customers', 1, { email: 'mia.new@example.com' }, OFFICE);
      expect(await link(2)).toEqual({ state: 'invited', guardian: true, student: false, office: false });
      expect(await marks(s['gus']!, '1')).toBe('403 PUBLIC_NOT_GUARDIAN');
      s['miaNew'] = await g.signIn('mia.new@example.com');
      const accepted = await move(s['miaNew']!, 2, 'accept');
      expect(accepted.statusCode, accepted.body).toBe(200);
      expect(await marks(s['gus']!, '1')).toEqual(['Maths']);
    });

    it.skipIf(!available)('holds a person’s file to it, and leaves an app’s own sample rows alone', async () => {
      await w.update('customers', 1, { email: 'mia.file@example.com' }, { ...OFFICE, origin: 'import', stamps: 'left-out' });
      expect(await link(2)).toEqual({ state: 'invited', guardian: true, student: false, office: false });
      await h.rows(`update guardian_links set state = 'active', student_accepted_at = '${PROVED}' where id = 2`);
      await w.update('customers', 1, { email: 'mia.sample@example.com' }, { ...OFFICE, origin: 'import' });
      expect(await link(2)).toEqual({ state: 'active', guardian: true, student: true, office: false });
    });

    it.skipIf(!available)('leaves an ended link ended', async () => {
      await h.rows(`update guardian_links set state = 'ended' where id = 2`);
      await w.update('customers', 2, { email: 'gus.new@example.com' }, OFFICE);
      expect(await link(2)).toEqual({ state: 'ended', guardian: true, student: true, office: false });
    });

    it.skipIf(!available)('is heard from the dashboard, through the server’s own writer', async () => {
      const desk = await usersRepo(h.meta).create({ email: `desk-${dialect}@school.dev`, name: 'Desk', passwordHash: await adminPasswordHash() });
      await rolesRepo(h.meta).assignToUser(desk.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
      const login = await shop.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: desk.email, password: ADMIN_PASSWORD } });
      expect(login.statusCode, login.body).toBe(200);
      const cookie = sessionCookie(login.headers['set-cookie']);
      expect(await link(1)).toEqual({ state: 'active', guardian: true, student: false, office: true });
      const url = `/api/v1/data/${h.connectionId}/${encodeURIComponent(w.targetOf('customers').table.id)}/4`;
      const saved = await shop.composed.app.inject({ method: 'PATCH', url, headers: { cookie }, payload: { values: { email: 'carla.desk@example.com' } } });
      expect(saved.statusCode, saved.body).toBe(200);
      expect(await link(1)).toEqual({ state: 'invited', guardian: false, student: false, office: false });
    });
  });
});
