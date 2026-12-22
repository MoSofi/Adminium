// SPDX-License-Identifier: MIT
/**
 * A PASS READ AT THE DOOR (`lookUp`), on SQLite, Postgres and MySQL, each step
 * as whoever takes it: the person given their code, a tablet signed in for one
 * place, a desk, and somebody who should get nothing.
 *
 * A studio of two places. Its tablets are staff members whose role reaches no
 * table; what they show and let in is held to the place they are listed at.
 */
import { validateManifest } from '@adminium/manifest';
import { auditRepo, publicKeysRepo, rolesRepo, sessionsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { openPublishableKey } from '../src/public-api/keys.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { addingFamily, bornYearsAgo, tablesOf } from './family-app.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { familyManifest, openFamily, type Family } from './memberships-family.helpers.js';
import { ORIGIN } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.9' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const pk: Doc = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, over: Doc = {}): Doc => ({ ref, type: 'text', maxLength: 120, nullable: true, ...over });
const fk = (ref: string, references: string, nullable = false): Doc => ({ ref, type: 'fk', references, ...(nullable ? { nullable } : {}) });
const at = (ref: string, over: Doc = {}): Doc => ({ ref, type: 'timestamptz', nullable: true, ...over });
const viaPlace = [{ through: { table: 'place_staff', link: 'place_id', on: 'place_id', user: 'user_id' } }];

const LOOK_UP: Doc = {
  table: 'bookings',
  code: 'pass_code',
  person: { column: 'customer_id', name: 'name', email: 'email' },
  starts: 'starts_at',
  ends: 'ends_at',
  opens: { minutes: 60, setting: { table: 'settings', column: 'pass_minutes' } },
  place: { column: 'place_id', name: 'name' },
  state: { column: 'state', good: ['booked'], in: 'attended', at: 'came_at' },
  show: ['title', 'spot'],
  signed: { table: 'signatures', person: 'customer_id', of: 'rules_id', where: [{ column: 'state', in: ['current'] }] },
  screen: { key: 'kiosk', show: ['title', 'spot'], set: { came_by: 'kiosk' }, address: true, signs: { name: 'typed_name', set: { where_signed: 'kiosk' } } },
};

function studioWithDoors(doc: Doc): void {
  addingFamily(doc);
  const tables = tablesOf(doc);
  tables.find((one) => one.ref === 'settings')!.columns.push({ ref: 'pass_minutes', type: 'int', nullable: true });
  const add = (ref: string, columns: Doc[], over: Doc = {}) => tables.push({ ref, columns: [pk, ...columns], ...over } as never);
  add('places', [text('name'), text('address')], { belongs: [{ through: { table: 'place_staff', link: 'place_id', user: 'user_id' } }] });
  add('place_staff', [fk('place_id', 'places'), { ref: 'user_id', type: 'text', maxLength: 64, rules: { staff: true } }], { belongs: [{ column: 'user_id' }], indexes: [['place_id'], ['user_id']] });
  add('house_rules', [text('body'), { ref: 'state', type: 'enum', enum: ['draft', 'current', 'old'], default: 'draft' }]);
  add('signatures', [fk('customer_id', 'customers'), fk('rules_id', 'house_rules'), text('typed_name'), { ref: 'where_signed', type: 'enum', enum: ['online', 'kiosk'], default: 'online' }], { unique: [['customer_id', 'rules_id']] });
  add(
    'bookings',
    [
      fk('customer_id', 'customers'),
      fk('place_id', 'places'),
      text('title'),
      text('spot', { maxLength: 10 }),
      at('starts_at'),
      at('ends_at'),
      { ref: 'state', type: 'enum', enum: ['held', 'booked', 'attended', 'no_show', 'cancelled'], default: 'booked' },
      at('came_at', { rules: { stamp: { set: 'now', on: { column: 'state', values: ['attended'] } } } }),
      text('let_in_by', { rules: { stamp: { set: 'user-name', on: { column: 'state', values: ['attended'] } } } }),
      { ref: 'came_by', type: 'enum', enum: ['desk', 'kiosk'], nullable: true },
      { ref: 'pass_code', type: 'text', maxLength: 20, nullable: true, unique: true, rules: { code: { length: 16, hiddenFromStaff: true }, secret: true } },
    ],
    {
      belongs: viaPlace,
      indexes: [['place_id'], ['customer_id']],
      states: { column: 'state', initial: 'booked', moves: { held: [{ to: 'booked' }], booked: [{ to: 'attended' }, { to: 'cancelled' }], attended: [], no_show: [], cancelled: [] }, strict: { show: ['came_at'] } },
    },
  );
  doc['roles'] = [
    ...((doc['roles'] as Doc[] | undefined) ?? []),
    { key: 'kiosk', name: 'Tablet', screensOnly: true, permissions: ['app:@:staff'] },
    { key: 'desk', name: 'Desk', permissions: ['app:@:staff', 'table:@bookings:read', 'table:@bookings:update', 'table:@customers:read', 'table:@places:read'], limits: { bookings: { rows: { read: { reach: 'own' }, update: { reach: 'own' } } } } },
  ];
  doc['publicKeys'] = { ...((doc['publicKeys'] as Doc | undefined) ?? {}), kiosk: { requiresStaff: { role: 'kiosk' } } };
  (doc['publicAccess'] as Doc[]).push({ table: 'places', key: 'kiosk', methods: ['GET'], select: ['id', 'name'], ofStaff: true }, { table: 'bookings', name: 'mine', methods: ['GET'], select: ['id', 'title', 'starts_at'], claimedBy: { table: 'customers', column: 'customer_id' }, level: 'verified' });
  doc['lookUp'] = structuredClone(LOOK_UP);
}

describe('the word', () => {
  const issues = (edit: (lookUp: Doc, doc: Doc) => void) => {
    const said = validateManifest(
      familyManifest((one) => {
        studioWithDoors(one);
        edit(one['lookUp'] as Doc, one);
      }),
    );
    return said.ok ? '' : said.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
  };
  const bookings = (doc: Doc) => tablesOf(doc).find((one) => one.ref === 'bookings')! as { columns: Doc[]; belongs?: unknown };
  const code = (doc: Doc) => bookings(doc).columns.find((one) => one['ref'] === 'pass_code')!;
  it('is whole as written here, and says what is missing', () => {
    expect(issues(() => undefined)).toBe('');
    expect(issues((_l, doc) => (code(doc)['rules'] = { code: { length: 8, hiddenFromStaff: true }, secret: true }))).toContain('of 16 characters or more, that staff never see');
    expect(issues((_l, doc) => (code(doc)['rules'] = { code: { length: 16, hiddenFromStaff: true } }))).toContain('that staff never see and no answer carries');
    expect(issues((l) => (l['person'] = { column: 'place_id' }))).toContain('it is not where people sign in');
    expect(issues((l) => ((l['state'] as Doc)['good'] = ['booked', 'attended']))).toContain('comes in once');
    expect(issues((l) => (l['show'] = ['pass_code']))).toContain('no answer shows it');
    expect(issues((l) => ((l['screen'] as Doc)['key'] = 'customer'))).toContain('is not a key a staff member signs in');
    expect(issues((l) => ((l['screen'] as Doc)['set'] = { state: 'attended' }))).toContain("is Adminium's to write here");
    expect(issues((l) => delete l['signed'])).toContain('what is agreed to is said by `signed`');
    expect(issues((_l, doc) => (doc['publicAccess'] as Doc[]).push({ table: 'bookings', name: 'by-pass', methods: ['GET'], select: ['id'], unlockBy: { column: 'pass_code' } }))).toMatch(/it unlocks no rows|unlockBy/);
    const last = (doc: Doc) => (doc['publicAccess'] as Doc[]).find((one) => one['ofStaff'] === true)!;
    expect(issues((_l, doc) => delete last(doc)['key'])).toContain('only a screen a staff member signs in is held to their rows');
    expect(issues((_l, doc) => (last(doc)['methods'] = ['GET', 'PATCH']))).toContain("an entry held to a staff member's rows only reads");
  });
});

describe.each(LEGS)('passes — %s', (dialect, available) => {
  let f: Family;
  let kioskToken = '';
  const cookies: Record<'ottensen' | 'second' | 'winterhude' | 'desk' | 'nobody', string> = {} as never;
  const ids: Record<string, string> = {};
  const s: Record<'gus' | 'ida' | 'sam', string> = {} as never;
  const app = () => f.shop.composed.app;
  const host = new URL(ORIGIN).host;
  const same = { host, origin: ORIGIN, 'sec-fetch-site': 'same-origin' };
  let ip = 0;
  const from = () => `10.77.${String(Math.floor(ip / 200))}.${String((ip++ % 200) + 1)}`;

  type Said = { status: number; code: string | undefined; data: Doc; raw: string };
  const csrf: Record<string, string | undefined> = {};
  const screen = async (cookie: string, payload: Doc, over: Record<string, string> = {}): Promise<Said> => {
    const res = await app().inject({ method: 'POST', url: '/api/v1/public/passes/enter', remoteAddress: from(), headers: { authorization: `Bearer ${kioskToken}`, ...same, cookie, ...(csrf[cookie] === undefined ? {} : { 'x-adminium-csrf': csrf[cookie]! }), ...over }, payload });
    const body = res.json() as { data?: Doc; error?: { code: string } };
    return { status: res.statusCode, code: body.error?.code, data: body.data ?? {}, raw: res.body };
  };
  const desk = async (cookie: string, value: string): Promise<Said> => {
    const res = await app().inject({ method: 'POST', url: '/api/v1/apps/studio/look-up', remoteAddress: from(), headers: { cookie }, payload: { value } });
    const body = res.json() as { data?: Doc; error?: { code: string } };
    return { status: res.statusCode, code: body.error?.code, data: body.data ?? {}, raw: res.body };
  };
  const pass = async (session: string | undefined, id: number, child?: string) => {
    const res = await f.g.request('GET', `/passes/${String(id)}${child === undefined ? '' : `?for=${child}`}`, session === undefined ? {} : { session });
    return { status: res.statusCode, data: ((res.json() as { data?: Doc }).data ?? {}) as { code: string | null; why: string | null; place: string | null; from: string | null } };
  };
  const row = async (id: number) => (await f.h.rows(`select * from bookings where id = ${String(id)}`))[0]!;
  const stamp = (minutes: number) => {
    const when = Date.now() + minutes * 60_000;
    // A column with no zone keeps the server's own wall clock.
    return dialect === 'mysql' ? `'${new Date(when - new Date(when).getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', ' ')}'` : `'${new Date(when).toISOString()}'`;
  };
  const CODES = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const codeOf = (id: number) => Array.from({ length: 16 }, (_, i) => CODES[(id * 7 + i * 5 + Math.floor(id / 3) * i) % 32]).join('');
  /** A booking from `start` minutes from now, an hour long. */
  const book = async (id: number, customer: number, place: number, start: number, state = 'booked') => {
    await f.h.rows(`insert into bookings (id, customer_id, place_id, title, spot, starts_at, ends_at, state, pass_code) values (${String(id)}, ${String(customer)}, ${String(place)}, 'Reformer', 'R7', ${stamp(start)}, ${stamp(start + 60)}, '${state}', '${codeOf(id)}')`);
    return codeOf(id);
  };
  const sign = (customer: number) => f.h.rows(`insert into signatures (customer_id, rules_id, typed_name, where_signed) values (${String(customer)}, 2, 'x', 'online')`);

  beforeAll(async () => {
    if (!available) return;
    f = await openFamily(dialect, studioWithDoors);
    const keys = (f.h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    kioskToken = openPublishableKey(dsnCryptoFromSecret(TEST_SECRET), (await publicKeysRepo(f.h.meta).findById(keys['kiosk']!))!.tokenEncrypted!);
    await f.h.rows('insert into settings (id, adult_age, login_age) values (1, 18, 16)');
    await f.h.rows(`update customers set born_on = '1984-05-06' where id in (1, 5)`);
    await f.h.rows(`update customers set born_on = '${bornYearsAgo(8, 40)}' where id in (2, 3)`);
    await f.h.rows(`insert into places (id, name, address) values (1, 'Ottensen', 'A 1'), (2, 'Winterhude', 'B 2')`);
    await f.h.rows(`insert into house_rules (id, body, state) values (1, 'Old', 'old'), (2, 'Socks', 'current'), (3, 'Next', 'draft')`);
    const users = usersRepo(f.h.meta);
    const roles = rolesRepo(f.h.meta);
    const signIn = async (who: keyof typeof cookies, name: string, role: string | null, place: number | null) => {
      const user = await users.create({ email: `${who}@studio.dev`, name, passwordHash: await adminPasswordHash() });
      ids[who] = user.id;
      if (role !== null) await roles.assignToUser(user.id, (await roles.findBySlug(role))!.id);
      if (place !== null) await f.h.rows(`insert into place_staff (place_id, user_id) values (${String(place)}, '${user.id}')`);
      const res = await app().inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: from(), payload: { email: user.email, password: ADMIN_PASSWORD } });
      expect(res.statusCode, res.body).toBe(200);
      const cookie = sessionCookie(res.headers['set-cookie']);
      cookies[who] = cookie;
      csrf[cookie] = (app() as unknown as { csrfTokenFor(session: string): string }).csrfTokenFor((await sessionsRepo(f.h.meta).listForUser(user.id))[0]!.id);
    };
    await signIn('ottensen', 'Tablet Ottensen', 'studio-kiosk', 1);
    await signIn('second', 'Second Tablet Ottensen', 'studio-kiosk', 1);
    await signIn('winterhude', 'Tablet Winterhude', 'studio-kiosk', 2);
    await signIn('desk', 'Mia Desk', 'studio-desk', 1);
    await signIn('nobody', 'Ned', null, null);
    if (dialect === 'postgres') for (const table of ['signatures', 'place_staff']) await f.h.rows(`select setval(pg_get_serial_sequence('${table}', 'id'), 100)`);
    s.gus = await f.g.signIn('gus@example.com');
    s.ida = await f.g.signIn('ida@example.com');
    s.sam = await f.g.signIn('sam@example.com');
    await sign(1);
    await sign(2);
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('gives a person the code of their own row, and a guardian a child’s; nobody else’s', async () => {
    const code = await book(1, 1, 1, 180);
    expect(await pass(s.gus, 1)).toMatchObject({ status: 200, data: { code, why: null, place: 'Ottensen' } });
    await book(2, 2, 1, 180);
    expect(await pass(s.gus, 2, '2')).toMatchObject({ status: 200, data: { code: codeOf(2) } });
    // Not without naming the child, not a child they do not follow, not signed in as somebody else, not signed out.
    expect((await pass(s.gus, 2)).status).toBe(404);
    expect((await pass(s.sam, 2, '2')).status).toBe(403);
    expect((await pass(s.sam, 1)).status).toBe(404);
    expect((await pass(undefined, 1)).status).toBe(404);
    expect((await pass(s.gus, 999)).status).toBe(404);
    // Called off, used or over: no code, and which it is.
    await book(3, 1, 1, 180, 'cancelled');
    await book(4, 1, 1, 0, 'attended');
    await book(5, 1, 1, -300);
    expect([(await pass(s.gus, 3)).data, (await pass(s.gus, 4)).data, (await pass(s.gus, 5)).data]).toMatchObject([{ code: null, why: 'none' }, { code: null, why: 'in' }, { code: null, why: 'over' }]);
    // No list of theirs carries it either.
    const listed = await f.g.request('GET', '/records/bookings_verified', { session: s.gus });
    expect(listed.statusCode, listed.body).toBe(200);
    expect(listed.body).not.toContain(code);
  });

  it.skipIf(!available)('lets a good pass in once: a first name, and what the app shows; the second reader is told', async () => {
    const code = await book(10, 1, 1, 30);
    const first = await screen(cookies.ottensen, { value: code });
    expect(first, first.raw).toMatchObject({ status: 200, data: { ok: true, first: 'Gus', place: 'Ottensen', record: { title: 'Reformer', spot: 'R7' } } });
    expect(first.raw).not.toMatch(/Berg|gus@|"key"|"id"/);
    expect(first.raw).not.toContain(code);
    const now = await row(10);
    expect([now['state'], now['came_by'], now['let_in_by']]).toEqual(['attended', 'kiosk', 'Tablet Ottensen']);
    expect(now['came_at']).not.toBeNull();
    // The same pass, or a photo of it a friend holds: in already, and whose it is stays unsaid.
    const again = await screen(cookies.ottensen, { value: code.toLowerCase() });
    expect(again.data).toMatchObject({ ok: false, why: 'in', place: null });
    expect(again.raw).not.toMatch(/Gus|Berg/);
    // The move is in the audit log as the tablet's; the refusals are not.
    const log = await auditRepo(f.h.meta).list({ limit: 200 } as never);
    const lines = JSON.stringify(log);
    expect(lines).toContain('Tablet Ottensen');
    expect(lines).not.toContain(code);
  });

  it.skipIf(!available)('of two readers at once, one lets in', async () => {
    const code = await book(11, 1, 1, 30);
    const both = await Promise.all([1, 2, 3].map(() => screen(cookies.ottensen, { value: code })));
    expect(both.filter((one) => one.data['ok'] === true)).toHaveLength(1);
    expect(both.filter((one) => one.data['why'] === 'in')).toHaveLength(2);
  });

  it.skipIf(!available)('says why not: another place, too early, over, called off, no such code', async () => {
    const there = await book(20, 1, 2, 30);
    expect((await screen(cookies.ottensen, { value: there })).data).toEqual({ ok: false, why: 'elsewhere', at: null, place: 'Winterhude', sign: null });
    expect((await row(20))['state']).toBe('booked');
    expect((await screen(cookies.winterhude, { value: there })).data).toMatchObject({ ok: true, place: 'Winterhude' });
    const early = await book(21, 1, 1, 90);
    const said = (await screen(cookies.ottensen, { value: early })).data;
    expect(said).toMatchObject({ ok: false, why: 'early' });
    expect(Math.abs(Date.parse(String(said['at'])) - Date.now() - 30 * 60_000)).toBeLessThan(60_000);
    expect((await screen(cookies.ottensen, { value: await book(22, 1, 1, -90) })).data).toMatchObject({ why: 'over' });
    expect((await screen(cookies.ottensen, { value: await book(23, 1, 1, 30, 'cancelled') })).data).toMatchObject({ why: 'none' });
    expect((await screen(cookies.ottensen, { value: await book(24, 1, 1, 30, 'held') })).data).toMatchObject({ why: 'none' });
    expect((await screen(cookies.ottensen, { value: codeOf(9999) })).data).toMatchObject({ why: 'unknown', place: null });
  });

  it.skipIf(!available)('opens as long before the start as the setting says', async () => {
    const code = await book(25, 1, 1, 90);
    await f.h.rows('update settings set pass_minutes = 120 where id = 1');
    expect((await screen(cookies.ottensen, { value: code })).data).toMatchObject({ ok: true });
    await f.h.rows('update settings set pass_minutes = null where id = 1');
  });

  it.skipIf(!available)('a list of keys, or pieces of a code, walked through the tablet opens nothing', async () => {
    const code = await book(30, 1, 1, 30);
    for (const value of ['30', '1', '2', '3', '0030', code.slice(0, 15), `${code}0`, "' or 1=1 --", '%', '________________']) {
      expect((await screen(cookies.ottensen, { value })).data, value).toMatchObject({ ok: false, why: 'unknown' });
    }
    // No key of a row is taken, and none is given.
    expect((await screen(cookies.ottensen, { value: 'x', key: '30' })).status).toBe(400);
    expect((await row(30))['state']).toBe('booked');
    // The tablet is given nobody's code either.
    const asked = await app().inject({ method: 'GET', url: '/api/v1/public/passes/30', remoteAddress: from(), headers: { authorization: `Bearer ${kioskToken}`, ...same, cookie: cookies.ottensen } });
    expect(asked.statusCode).toBe(404);
  });

  it.skipIf(!available)('works beside a staff sign-in that still holds, and by no other key', async () => {
    const code = await book(31, 1, 1, 30);
    const { ottensen } = cookies;
    for (const [who, cookie, over] of [['nobody', '', {}], ['another sign-in', cookies.nobody, {}], ['the desk', cookies.desk, {}], ['another site', ottensen, { 'sec-fetch-site': 'cross-site' }]] as const) {
      expect(await screen(cookie, { value: code }, over), who).toMatchObject({ status: 403, code: 'PUBLIC_STAFF_REQUIRED' });
    }
    // The app's own key opens no door, signed in or not.
    expect((await f.g.request('POST', '/passes/enter', { payload: { value: code }, session: s.gus })).statusCode).toBe(404);
    // Listed nowhere any more: a tablet of no place.
    await f.h.rows(`delete from place_staff where user_id = '${ids['winterhude']!}'`);
    expect((await screen(cookies.winterhude, { value: await book(32, 1, 2, 30) })).data).toMatchObject({ ok: false, why: 'elsewhere' });
    // Its role taken away: no tablet at all.
    await rolesRepo(f.h.meta).removeFromUser(ids['winterhude']!, (await rolesRepo(f.h.meta).findBySlug('studio-kiosk'))!.id);
    expect(await screen(cookies.winterhude, { value: code })).toMatchObject({ status: 403, code: 'PUBLIC_STAFF_REQUIRED' });
    expect((await row(31))['state']).toBe('booked');
  });

  it.skipIf(!available)('shows a tablet its own place and no other', async () => {
    const read = async (cookie: string, path = '') => app().inject({ method: 'GET', url: `/api/v1/public/records/places${path}`, remoteAddress: from(), headers: { authorization: `Bearer ${kioskToken}`, ...same, cookie } });
    const listed = await read(cookies.ottensen);
    expect(listed.statusCode, listed.body).toBe(200);
    expect(listed.headers['cache-control']).toBe('no-store');
    expect((listed.json() as { data: Doc[] }).data.map((one) => one['name'])).toEqual(['Ottensen']);
    expect((await read(cookies.ottensen, '/1')).statusCode).toBe(200);
    expect((await read(cookies.ottensen, '/2')).statusCode).toBe(404);
  });

  it.skipIf(!available)('asks for the rules once, and takes a typed name for the text that was shown', async () => {
    const code = await book(40, 5, 1, 30);
    const asked = await screen(cookies.second, { value: code });
    expect(asked.data).toEqual({ ok: false, why: 'rules', at: null, place: null, sign: { text: '2' } });
    expect((await row(40))['state']).toBe('booked');
    // Another text than the one in force, or no name: nothing is kept.
    expect((await screen(cookies.second, { value: code, sign: { name: 'Sam Holt', text: '1' } })).data).toMatchObject({ why: 'rules', sign: { text: '2' } });
    expect((await screen(cookies.second, { value: code, sign: { name: 'www.example.com', text: '2' } })).status).toBe(400);
    expect(await f.h.rows('select * from signatures where customer_id = 5')).toEqual([]);
    expect((await screen(cookies.second, { value: code, sign: { name: 'Sam Holt', text: '2' } })).data).toMatchObject({ ok: true, first: 'Sam' });
    expect(await f.h.rows('select typed_name, where_signed, rules_id from signatures where customer_id = 5')).toMatchObject([{ typed_name: 'Sam Holt', where_signed: 'kiosk' }]);
    expect((await screen(cookies.second, { value: await book(41, 5, 1, 30) })).data).toMatchObject({ ok: true });
    // Nor does somebody whose age nobody knows: a child the desk added with no birth date.
    await f.h.rows(`insert into customers (id, name, email, born_on) values (70, 'Nina Oak', null, null)`);
    const unknown = await book(43, 70, 1, 30);
    expect((await screen(cookies.second, { value: unknown })).data).toEqual({ ok: false, why: 'rules', at: null, place: null, sign: null });
    expect((await screen(cookies.second, { value: unknown, sign: { name: 'Nina Oak', text: '2' } })).data).toMatchObject({ ok: false, why: 'rules', sign: null });
    expect(await f.h.rows('select * from signatures where customer_id = 70')).toEqual([]);
    // A child agrees to nothing on a tablet: the desk.
    const child = await book(42, 3, 1, 30);
    expect((await screen(cookies.second, { value: child, sign: { name: 'Tim Berg', text: '2' } })).data).toEqual({ ok: false, why: 'rules', at: null, place: null, sign: null });
    expect(await f.h.rows('select * from signatures where customer_id = 3')).toEqual([]);
  });

  it.skipIf(!available)('a typed address lets in, and every miss is one answer', async () => {
    await f.h.rows(`update bookings set state = 'cancelled' where state = 'booked'`);
    const none = { ok: false, why: 'none', at: null, place: null, sign: null };
    // Nobody of that address; somebody booked elsewhere, too early, or not at all.
    expect((await screen(cookies.second, { value: 'stranger@example.com' })).data).toEqual(none);
    await book(50, 1, 2, 30);
    await book(51, 1, 1, 200);
    expect((await screen(cookies.second, { value: 'gus@example.com' })).data).toEqual(none);
    await book(52, 1, 1, 20);
    expect((await screen(cookies.second, { value: ' GUS@example.com ' })).data).toMatchObject({ ok: true, first: 'Gus' });
    expect((await row(52))['state']).toBe('attended');
    expect((await screen(cookies.second, { value: 'gus@example.com' })).data).toEqual(none);
  });

  it.skipIf(!available)('the desk is told whose it is and why not, by its own rights, and never the code', async () => {
    const code = await book(60, 1, 1, 30);
    const good = await desk(cookies.desk, code);
    expect(good, good.raw).toMatchObject({ status: 200, data: { ok: true, key: '60', person: { key: '1', name: 'Gus Berg' }, place: 'Ottensen', signed: true, record: { title: 'Reformer', spot: 'R7' } } });
    expect(good.raw).not.toContain(code);
    // It lets nobody in: that is the desk's own change of the row.
    expect((await row(60))['state']).toBe('booked');
    // Another place's: where, and nothing else of it.
    expect((await desk(cookies.desk, await book(61, 1, 2, 30))).data).toEqual({ ok: false, why: 'elsewhere', at: null, place: 'Winterhude', row: null });
    expect((await desk(cookies.desk, await book(62, 3, 1, 30))).data).toMatchObject({ ok: false, why: 'rules', row: { key: '62', signed: false, person: { name: 'Tim Berg' } } });
    expect((await desk(cookies.desk, codeOf(9998))).data).toMatchObject({ why: 'unknown', row: null });
    expect((await desk(cookies.desk, 'gus@example.com')).data).toMatchObject({ ok: true, key: '60' });
    // An address says nothing of a place they do not reach: somebody booked there, and somebody not booked at all, are one answer. Their code, in hand, still says where.
    await f.h.rows(`insert into customers (id, name, email, born_on) values (71, 'Pat Holt', 'pat@example.com', '1990-01-01')`);
    const elsewhere = await book(63, 71, 2, 30);
    const none = { ok: false, why: 'none', at: null, place: null, row: null };
    expect((await desk(cookies.desk, 'pat@example.com')).data).toEqual(none);
    expect((await desk(cookies.desk, 'nobody@example.com')).data).toEqual(none);
    expect((await desk(cookies.desk, elsewhere)).data).toMatchObject({ why: 'elsewhere', place: 'Winterhude' });
    // Booked here as well: this one is told.
    await sign(71);
    await book(64, 71, 1, 40);
    expect((await desk(cookies.desk, 'pat@example.com')).data).toMatchObject({ ok: true, key: '64' });
    // A role that does not read the bookings, a tablet's among them, and nobody signed in.
    expect((await desk(cookies.ottensen, code)).status).toBe(403);
    expect((await desk(cookies.nobody, code)).status).toBe(403);
    expect((await desk('', code)).status).toBe(401);
  });
});
