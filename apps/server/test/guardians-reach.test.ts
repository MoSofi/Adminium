// SPDX-License-Identifier: MIT
/**
 * GUARDIAN REACH, through the public door, on SQLite, Postgres and
 * MySQL. A guardian reads a linked student's own rows, read-only, only while
 * the link is active with both proofs: the guardian's mailbox (their own
 * verified session says so) and the adult student's accept, or the office's
 * check made outside the app. An invited link, a link proved on one side, an
 * ended link and a student nobody linked all reach nothing; a guardian writes
 * for a student only where an entry stamps the guardian's own key; no writer
 * but Adminium's doors makes up a proof; and a column Adminium takes for
 * personal comes back empty to them, beside the rest of the row.
 */
import { manifestsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { bothDoors, createGuardianLinkGuard } from '../src/crud/guardian-links.js';
import { createHoldsSourceDoor } from '../src/crud/holds-source-door.js';
import type { WriteContext } from '../src/crud/write-service.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.19' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const STAFF: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'system', id: null, label: 'Office' }, request: null };

function manifest(): Doc {
  const doc = schoolPeople();
  // A second key a person opens by their own row's link: such a session is nobody's guardian.
  const customers = (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === 'customers')!;
  (customers['columns'] as Doc[]).push({ ref: 'link_token', type: 'text', maxLength: 32, nullable: true, rules: { code: { length: 16 } } });
  doc['publicKeys'] = { card: {} };
  (doc['publicAccess'] as Doc[]).push({ table: 'customers', methods: ['GET'], select: ['name'], claim: { by: 'token', column: 'link_token' }, key: 'card' });
  // An invitation that ends (plan 92 LA43).
  const links = (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === 'guardian_links')!;
  (links['columns'] as Doc[]).push({ ref: 'expires_at', type: 'timestamptz', nullable: true });
  const identity = (doc['publicAccess'] as Doc[]).find((entry) => entry['guardians'] !== undefined)!;
  identity['guardians'] = { ...(identity['guardians'] as Doc), expires: 'expires_at' };
  // What is personal on a row the student reads: the student's alone.
  const grades = (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === 'grades')!;
  (grades['columns'] as Doc[]).push({ ref: 'home_phone', type: 'text', maxLength: 40, nullable: true });
  const read = (doc['publicAccess'] as Doc[]).find((entry) => entry['table'] === 'grades')!;
  Object.assign(read, { select: ['id', 'home_phone', 'subject', 'mark'] });
  // Its rows chosen by that column: the same rows for both, whoever sees it.
  (doc['publicAccess'] as Doc[]).push({ ...read, name: 'called', filters: [{ column: 'home_phone', op: 'neq', value: 'none' }] });
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.19' };
  return doc;
}

describe.each(LEGS)('guardian reach — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let card: Served;
  let g: ReturnType<typeof guest>;
  let w: Awaited<ReturnType<typeof writerFor>>;
  const s: Record<'gus' | 'mia' | 'lea' | 'sam', string> = {} as never;

  /** A request with the guardian's header. */
  const as = (session: string, method: 'GET' | 'POST' | 'PATCH', url: string, student: string | null, payload?: Doc) =>
    shop.composed.app.inject({
      method,
      url: `/api/v1/public${url}`,
      remoteAddress: g.from(),
      headers: { ...shop.headers(session), ...(student === null ? {} : { 'x-adminium-public-for': student }) },
      ...(payload === undefined ? {} : { payload }),
    });
  const marks = async (session: string, student: string | null): Promise<string[] | string> => {
    const res = await as(session, 'GET', '/records/grades_verified', student);
    if (res.statusCode !== 200) return `${String(res.statusCode)} ${(res.json() as { error: { code: string } }).error.code}`;
    return (res.json() as { data: { subject: string }[] }).data.map((row) => row.subject).sort();
  };
  const links = async (session: string) => (await as(session, 'GET', '/guardians', null)).json() as { data: { following: Doc[]; followedBy: Doc[] } };
  const move = (session: string, id: number, verb: 'prove' | 'accept' | 'end') => as(session, 'POST', `/guardians/${String(id)}/${verb}`, null, {});
  const linkRow = async (id: number) => (await h.rows(`select * from guardian_links where id = ${String(id)}`))[0]!;
  const refused = (made: Promise<unknown>) => expect(made).rejects.toMatchObject({ statusCode: 403, details: { reason: 'GUARDIAN_LINK_PROOF' } });

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    const manifests = manifestsRepo(h.meta, addOnCredentialCryptoFromSecret(TEST_SECRET));
    w = await writerFor(h, 'Europe/London', { holdsSourceDoor: bothDoors(createHoldsSourceDoor({ meta: h.meta, manifests }), createGuardianLinkGuard({ meta: h.meta, manifests })) });
    await mailReady(h.meta);
    const yes = dialect === 'postgres' ? 'true' : '1';
    const no = dialect === 'postgres' ? 'false' : '0';
    await h.rows(
      `insert into customers (id, name, email, minor) values (1, 'Mia', 'mia@example.com', ${no}), (2, 'Gus', 'gus@example.com', ${no}), (3, 'Lea', 'lea@example.com', ${yes}), (4, 'Sam', 'sam@example.com', ${no})`,
    );
    await h.rows(`insert into grades (id, person_id, subject, mark) values (1, 1, 'Maths', 'A'), (2, 1, 'Art', 'B'), (3, 3, 'Music', 'A'), (4, 2, 'Own', 'C')`);
    await h.rows(`insert into guardian_links (id, guardian_id, student_id, state) values (1, 2, 1, 'invited'), (2, 2, 3, 'invited'), (3, 4, 1, 'invited')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    card = await servePublic(h, keys['card']!);
    g = guest(shop, h);
    s.gus = await g.signIn('gus@example.com');
    s.mia = await g.signIn('mia@example.com');
    s.lea = await g.signIn('lea@example.com');
    s.sam = await g.signIn('sam@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await card.close();
    await h.close();
  });

  it.skipIf(!available)('reaches nothing through an invited link, nor one proved on the guardian’s side alone', async () => {
    expect(await marks(s.gus, '1')).toBe('403 PUBLIC_NOT_GUARDIAN');
    // Without the header the guardian reads their own rows, never anyone else's.
    expect(await marks(s.gus, null)).toEqual(['Own']);
    const proved = await move(s.gus, 1, 'prove');
    expect(proved.statusCode, proved.body).toBe(200);
    expect(proved.json()).toMatchObject({ data: { state: 'invited', guardianProved: true, studentAccepted: false, reaches: false, person: { key: '1', name: 'Mia' } } });
    expect(await marks(s.gus, '1')).toBe('403 PUBLIC_NOT_GUARDIAN');
    // A guardian never proves for the student, nor the student for the guardian.
    expect((await move(s.gus, 1, 'accept')).statusCode).toBe(404);
    expect((await move(s.mia, 1, 'prove')).statusCode).toBe(404);
    // Nor anybody for a link that is not theirs.
    expect((await move(s.sam, 1, 'prove')).statusCode).toBe(404);
  });

  it.skipIf(!available)('reaches an adult student once they accept, read-only, theirs alone', async () => {
    const seen = await links(s.mia);
    expect(seen.data.followedBy.map((link) => link['person'])).toEqual([{ key: '2', name: 'Gus' }, { key: '4', name: 'Sam' }]);
    const accepted = await move(s.mia, 1, 'accept');
    expect(accepted.statusCode, accepted.body).toBe(200);
    expect(accepted.json()).toMatchObject({ data: { state: 'active', reaches: true } });
    expect(await marks(s.gus, '1')).toEqual(['Art', 'Maths']);
    expect((await links(s.gus)).data.following.find((link) => link['id'] === '1')).toMatchObject({ reaches: true, person: { key: '1' } });
    // Sam's link to Mia is still invited: Sam reaches nothing of hers.
    expect(await marks(s.sam, '1')).toBe('403 PUBLIC_NOT_GUARDIAN');
    // A student nobody linked, the guardian themselves, a key that is no key: the same refusal.
    for (const student of ['4', '2', '999', '1 or 1=1', 'x'.repeat(300)]) expect(await marks(s.gus, student), student).toBe('403 PUBLIC_NOT_GUARDIAN');
    // An entry a guardian may not read through answers as if it were not there, even for a linked student.
    expect((await as(s.gus, 'GET', '/records/lessons_verified', '1')).statusCode).toBe(404);
    // Read-only: no change through the door a guardian reads.
    expect((await as(s.gus, 'PATCH', '/records/grades_verified/1', '1', { values: { mark: 'A+' } })).statusCode).toBe(404);
  });

  it.skipIf(!available)('answers a personal column empty to the guardian, and the rest of the row as it is', async () => {
    await h.rows(`update grades set home_phone = '+44 20 7946 0001' where id = 1`);
    await h.rows(`update grades set home_phone = 'none' where id = 2`);
    type Rows = { data: Doc[] };
    const maths = { id: 1, subject: 'Maths', mark: 'A' };
    const own = (await as(s.mia, 'GET', '/records/grades_verified', null)).json() as Rows;
    expect(own.data).toContainEqual({ ...maths, home_phone: '+44 20 7946 0001' });
    const list = await as(s.gus, 'GET', '/records/grades_verified', '1');
    expect(list.statusCode, list.body).toBe(200);
    expect((list.json() as Rows).data).toContainEqual({ ...maths, home_phone: null });
    expect(list.body).not.toContain('7946');
    // In the order the entry shows them, as the student's own.
    expect(Object.keys((list.json() as Rows).data[0]!)).toEqual(['id', 'home_phone', 'subject', 'mark']);
    const row = await as(s.gus, 'GET', '/records/grades_verified/1', '1');
    expect(row.statusCode, row.body).toBe(200);
    expect(row.json()).toEqual({ data: { ...maths, home_phone: null } });
    // Nor told by asking.
    expect((await as(s.gus, 'GET', `/records/grades_verified?where=${encodeURIComponent(JSON.stringify({ column: 'home_phone', op: 'eq', value: 'none' }))}`, '1')).statusCode).toBe(400);
    expect((await as(s.gus, 'GET', '/records/grades_verified?order=home_phone', '1')).statusCode).toBe(400);
    // An entry that chooses its rows by it shows the guardian the rows it shows the student.
    for (const [session, student] of [[s.mia, null], [s.gus, '1']] as const) {
      const called = await as(session, 'GET', '/records/grades_verified_2', student);
      expect(called.statusCode, called.body).toBe(200);
      expect((called.json() as Rows).data.map((one) => one['subject'])).toEqual(['Maths']);
    }
  });

  it.skipIf(!available)('writes for a linked student only where the entry stamps the guardian, and for nobody else', async () => {
    const made = await as(s.gus, 'POST', '/records/absence_notes_verified', '1', { values: { from_on: '2026-12-21', reason: 'family' } });
    expect(made.statusCode, made.body).toBe(201);
    const stored = (await h.rows(`select person_id, guardian_id from absence_notes`)).map((row) => [Number(row['person_id']), Number(row['guardian_id'])]);
    expect(stored).toEqual([[1, 2]]);
    // The browser never names the guardian, nor writes for a student it does not follow.
    expect((await as(s.gus, 'POST', '/records/absence_notes_verified', '1', { values: { from_on: '2026-12-22', guardian_id: 4 } })).statusCode).toBe(400);
    expect((await as(s.gus, 'POST', '/records/absence_notes_verified', '4', { values: { from_on: '2026-12-22' } })).statusCode).toBe(403);
    expect((await as(s.sam, 'POST', '/records/absence_notes_verified', '1', { values: { from_on: '2026-12-22' } })).statusCode).toBe(403);
    // The student reads the note the guardian sent; the guardian's own list (no header) holds nothing of Mia's.
    const mine = await as(s.mia, 'GET', '/records/absence_notes_verified', null);
    expect((mine.json() as { data: Doc[] }).data).toHaveLength(1);
    expect(((await as(s.gus, 'GET', '/records/absence_notes_verified', null)).json() as { data: Doc[] }).data).toHaveLength(0);
  });

  it.skipIf(!available)('makes a minor’s link active only by the office, after the guardian proved', async () => {
    expect((await move(s.lea, 2, 'accept')).statusCode).toBe(403);
    // The office cannot confirm a link whose guardian has not proved their mailbox.
    await refused(w.update('guardian_links', 2, { office_confirmed_at: '2026-12-17T10:00:00Z', state: 'active' }, STAFF));
    expect((await move(s.gus, 2, 'prove')).json()).toMatchObject({ data: { state: 'invited', guardianProved: true } });
    expect(await marks(s.gus, '3')).toBe('403 PUBLIC_NOT_GUARDIAN');
    await w.update('guardian_links', 2, { office_confirmed_at: '2026-12-17T10:00:00Z', state: 'active' }, STAFF);
    expect(await marks(s.gus, '3')).toEqual(['Music']);
    // A minor ends a link through the office, not alone.
    expect((await move(s.lea, 2, 'end')).statusCode).toBe(403);
  });

  it.skipIf(!available)('lets no writer but Adminium’s doors make up a proof', async () => {
    // Staff, a person's file and a rule all refused the guardian's and the student's proofs; the office's is a person's act on the staff side.
    await refused(w.update('guardian_links', 3, { guardian_proved_at: '2026-12-17T10:00:00Z' }, STAFF));
    await refused(w.update('guardian_links', 3, { student_accepted_at: '2026-12-17T10:00:00Z' }, { ...STAFF, origin: 'bulk' }));
    await refused(w.update('guardian_links', 3, { office_confirmed_at: '2026-12-17T10:00:00Z' }, { ...STAFF, origin: 'import', stamps: 'left-out' }));
    await refused(w.update('guardian_links', 3, { office_confirmed_at: '2026-12-17T10:00:00Z' }, { ...STAFF, origin: 'automation', hops: 1 }));
    await refused(w.create('guardian_links', { id: 10, guardian_id: 4, student_id: 3, state: 'active', guardian_proved_at: '2026-12-17T10:00:00Z', office_confirmed_at: '2026-12-17T10:00:00Z' }, STAFF));
    // A move to active with one proof alone is refused too, whoever asks.
    await refused(w.update('guardian_links', 3, { state: 'active' }, STAFF));
    expect((await linkRow(3))['state']).toBe('invited');
    // An app's own sample rows carry history: not asked.
    await w.create('guardian_links', { id: 11, guardian_id: 4, student_id: 3, state: 'ended', guardian_proved_at: '2026-12-01T10:00:00Z' }, { ...STAFF, origin: 'import' });
  });

  it.skipIf(!available)('takes no proof past an invitation\'s end, from the guardian or the office, and says when it ends', async () => {
    await h.rows(`update guardian_links set expires_at = '2020-01-01 00:00:00' where id = 3`);
    const late = await move(s.sam, 3, 'prove');
    expect(late.statusCode, late.body).toBe(409);
    expect((late.json() as { error: { code: string } }).error.code).toBe('PUBLIC_GUARDIAN_INVITATION_ENDED');
    await expect(w.update('guardian_links', 3, { office_confirmed_at: '2026-12-17T10:00:00Z' }, STAFF)).rejects.toMatchObject({ statusCode: 403, details: { reason: 'GUARDIAN_INVITATION_ENDED' } });
    // A zone-less moment is read on the server's clock: the answer is that instant, whatever the clock's zone.
    const listed = (await links(s.sam)).data.following[0] as { invitationEnded: boolean; invitationEndsAt: string };
    expect(listed.invitationEnded).toBe(true);
    expect(new Date(listed.invitationEndsAt).getTime()).toBe(new Date('2020-01-01T00:00:00').getTime());
    // Invited again with a new end: the guardian proves.
    await h.rows(`update guardian_links set expires_at = '2999-01-01 00:00:00' where id = 3`);
    const proved = await move(s.sam, 3, 'prove');
    expect(proved.statusCode, proved.body).toBe(200);
    expect(proved.json()).toMatchObject({ data: { guardianProved: true, invitationEnded: false } });
  });

  it.skipIf(!available)('ends at once from either side, and reaches nothing after', async () => {
    const ended = await move(s.mia, 1, 'end');
    expect(ended.statusCode, ended.body).toBe(200);
    expect(ended.json()).toMatchObject({ data: { state: 'ended', ended: true, reaches: false } });
    const row = await linkRow(1);
    expect(row['ended_by']).toBe('student');
    expect(row['ended_at']).not.toBeNull();
    expect(await marks(s.gus, '1')).toBe('403 PUBLIC_NOT_GUARDIAN');
    // Ended stays ended: no proof brings it back, from either side.
    expect((await move(s.gus, 1, 'prove')).statusCode).toBe(409);
    expect((await move(s.mia, 1, 'accept')).statusCode).toBe(409);
    // A guardian may stop following.
    expect((await move(s.gus, 2, 'end')).json()).toMatchObject({ data: { state: 'ended' } });
    expect((await linkRow(2))['ended_by']).toBe('guardian');
    expect(await marks(s.gus, '3')).toBe('403 PUBLIC_NOT_GUARDIAN');
  });

  it.skipIf(!available)('is nobody’s guardian through a row’s own link', async () => {
    await h.rows(`update guardian_links set state = 'active', ended_at = null, ended_by = null where id = 1`);
    expect(await marks(s.gus, '1')).toEqual(['Art', 'Maths']);
    const token = 'MXAQWNPXNK234567';
    await h.rows(`update customers set link_token = '${token}' where id = 2`);
    const opened = await card.composed.app.inject({ method: 'POST', url: '/api/v1/public/claim/token', remoteAddress: g.from(), headers: card.headers(), payload: { token } });
    expect(opened.statusCode, opened.body).toBe(200);
    const session = (opened.json() as { data: { session: string } }).data.session;
    const read = await card.composed.app.inject({ method: 'GET', url: '/api/v1/public/records/customers_claimed', remoteAddress: g.from(), headers: { ...card.headers(session), 'x-adminium-public-for': '1' } });
    expect(read.statusCode).toBe(404);
  });
});
