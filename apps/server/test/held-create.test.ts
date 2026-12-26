// SPDX-License-Identifier: MIT
/**
 * A ROW ADDED FOR THE ADDRESS A SESSION PROVED, AND ROWS SEEN WITH A HELD ROW, on SQLite, Postgres and MySQL.
 *
 * A points add-on on two shops: one signs people in by a mailed link, one finds them by what they know and raises the
 * session with a mailed code. Whoever proved an address asks to join, and Adminium writes that address on the row; no
 * browser sends it, chooses it or reads it. Everybody else gets the answer of an entry that is not there. Their points
 * by the month hang on their own row, and are read through it and through nothing else.
 */
import { publicEndpointsRepo, publicKeysRepo, publicScopesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { compileScope } from '../src/public-api/scope.js';
import { wideningOf } from '../src/public-api/derive.js';
import { visibilityOf } from '../src/public-api/visible-with.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { shopManifest } from './fixtures/cards-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { guest, mailOf, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

type Doc = Record<string, unknown>;
const KIT = 'points-kit';
const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, ...more });
const email = { personal: true, normalize: 'email' };

const MEMBERS = { table: 'members', methods: ['GET'], level: 'verified', heldBy: { address: 'email', from: 'shown_from' }, select: ['id', 'balance'] };
const LOTS = { table: 'lots', methods: ['GET'], level: 'verified', visibleWith: { table: 'members', via: 'member_id' }, select: ['id', 'month', 'points'] };
const ASKS = { table: 'asks', methods: ['POST'], level: 'verified', heldBy: { address: 'email' }, writable: ['kind', 'lot_id', 'name'], writableValues: { kind: ['join', 'leave'] }, select: ['id', 'kind'], appColumn: 'app' };
const SWAPS = { table: 'swaps', methods: ['POST'], level: 'verified', heldBy: { address: 'email' }, writable: ['lot_id', 'client_key'], select: ['id', 'lot_id'], clientKey: 'client_key', perPerson: { day: 6 } };

function kit(version: string, entries: Doc[]): Doc {
  return {
    kind: 'add-on', manifestVersion: 1, key: KIT, name: 'Points kit', version,
    publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT',
    description: { key: 'points.description', fallback: 'Points.' }, categories: ['data'],
    compatibility: { minAdminiumVersion: '0.4.17' },
    addOn: { attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' }, hostApi: 1 },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'members', columns: [pk, text('email', 200, { nullable: true, rules: email }), { ref: 'balance', type: 'int', default: 0 }, { ref: 'shown_from', type: 'date', nullable: true }] },
        { ref: 'lots', columns: [pk, { ref: 'member_id', type: 'fk', references: 'members' }, text('month', 7), { ref: 'points', type: 'int', default: 0 }] },
        {
          ref: 'asks',
          columns: [pk, text('app', 60), text('email', 200, { rules: email }), { ref: 'kind', type: 'enum', enum: ['join', 'leave', 'merge'], default: 'join' }, { ref: 'lot_id', type: 'fk', references: 'lots', nullable: true }, text('name', 80, { nullable: true }), text('note', 80, { nullable: true })],
        },
        { ref: 'swaps', columns: [pk, text('email', 200, { rules: email }), { ref: 'lot_id', type: 'fk', references: 'lots' }, text('client_key', 64, { nullable: true, unique: true })] },
      ],
    },
    roles: [{ key: 'manager', name: 'Points manager', permissions: ['table:@members:read'] }],
    publicAccess: entries,
  };
}

/** A shop that signs its customers in by a mailed link, or with `finds`, by their code and mobile and then a mailed code. */
function shop(key: string, finds: boolean): Doc {
  const doc = shopManifest({ key, name: key, description: { key: `mft.${key}.desc`, fallback: 'A shop.' } });
  const schema = structuredClone(doc['requiredSchema']) as { tables: unknown[] };
  schema.tables.push({ ref: 'people', columns: [pk, text('code', 16, { nullable: true }), text('mobile', 32, { nullable: true }), text('email', 200, { nullable: true, rules: { normalize: 'email' } })] });
  const claim = finds ? { match: ['code', 'mobile'], verify: 'email-code', email: 'email' } : { verify: 'email-link', email: 'email' };
  return {
    ...doc,
    compatibility: { minAdminiumVersion: '0.3.71', engines: ['postgres', 'mysql', 'sqlite'] },
    pages: [{ ref: `${key}-home`, template: 'page-dashboard', title: { key: `mft.${key}.page.home`, fallback: 'Home' }, nav: { group: 'manifest:sample', icon: 'layout-dashboard', order: 1 } }],
    requiredSchema: schema,
    addOns: { suggests: [{ key: KIT, range: '*', reason: { 'en-US': 'Points.' } }] },
    publicAccess: [...(doc['publicAccess'] as unknown[]), { table: 'people', methods: ['GET'], select: ['id'], claim, ...(finds ? {} : { humanCheck: true }) }],
  };
}

const R = { members: 'points_kit_members_verified', lots: 'points_kit_lots_verified', asks: 'points_kit_asks_verified', swaps: 'points_kit_swaps_verified' };

describe('a scope written by hand', () => {
  const people = { ref: 'people', table: 'people', actions: ['read'], expose: ['id'], sensitive: false };
  const asks = (over: Doc = {}) => ({ ref: 'asks', table: 'asks', actions: ['create'], expose: ['id'], writable: ['kind'], level: 'verified', sessionOnly: true, heldBy: 'email', ...over });
  const members = (over: Doc = {}) => ({ ref: 'members', table: 'members', actions: ['read'], expose: ['id'], level: 'verified', sessionOnly: true, heldBy: 'email', ...over });
  const lots = (over: Doc = {}) => ({ ref: 'lots', table: 'lots', actions: ['read'], expose: ['id'], level: 'verified', visibleWith: { ref: 'members', localColumn: 'member_id', foreignColumn: 'id' }, ...over });
  const document = (...resources: Doc[]) => ({ version: 1, side: 'customer', timezone: 'Europe/Berlin', claim: { strategy: 'email-link', ref: 'people', match: ['email'], verify: 'email-link', email: 'email', humanCheck: true }, resources: [people, ...resources].map((one) => ({ where: [], ...one })) });
  const codes = (...resources: Doc[]): string[] => {
    try {
      compileScope(document(...resources), undefined, undefined, { derived: true });
      return [];
    } catch (error) {
      return (error as { issues: { code: string }[] }).issues.map((issue) => issue.code);
    }
  };

  it('is refused where it would let a browser near the address, or a write past the read below', () => {
    expect(codes(asks(), members(), lots())).toEqual([]);
    for (const over of [{ writable: ['kind', 'email'] }, { expose: ['id', 'email'] }, { defaults: { email: 'x' } }, { level: 'lookup' }, { actions: ['create', 'update'] }, { actions: ['update'] }, { sessionOnly: undefined }]) {
      expect(codes(asks(over)), JSON.stringify(over)).toContain('SCOPE_HELD_BY_CREATE');
    }
    expect(codes(members(), lots({ actions: ['read', 'create'], writable: ['member_id'] }))).toContain('SCOPE_VISIBLE_WITH_HELD_BY');
    expect(codes(members(), lots({ level: undefined }))).toContain('SCOPE_VISIBLE_WITH_HELD_BY');
    expect(codes(members(), lots(), { ...lots(), ref: 'parts', table: 'parts', visibleWith: { ref: 'lots', localColumn: 'lot_id', foreignColumn: 'id' } })).toContain('SCOPE_VISIBLE_WITH_HELD_BY');
  });

  it('is wider than what an owner allowed: a create beside a read, and an address no longer asked', () => {
    const before = document(members());
    expect(wideningOf(before, document(members(), asks()) as never)).toEqual([expect.objectContaining({ ref: 'asks', methods: ['create'] })]);
    expect(wideningOf(document(asks()), document(asks({ heldBy: undefined })) as never)).toEqual([expect.objectContaining({ ref: 'asks', rows: true })]);
  });

  it('is wider where a person may fill more, or a check, a set value or a door is not what it was', () => {
    const gained = (was: Doc, now: Doc) => wideningOf(document(asks(was)), document(asks({ defaults: {}, ...now })) as never);
    expect(gained({}, { writable: ['kind', 'note'] })).toEqual([{ ref: 'asks', methods: [], columns: [], rows: false, writes: ['note'] }]);
    const more = (kind: string) => [{ ref: 'asks', methods: [], columns: [], rows: false, changes: [expect.objectContaining({ kind })] }];
    const one = { requireSetting: [{ table: 's', column: 'open' }] };
    const cases: [Doc, Doc, string][] = [
      [{ humanCheck: true }, {}, 'robots'],
      [{ level: 'verified' }, { level: undefined }, 'signin'],
      [one, {}, 'closed'],
      [{ maxOpen: { column: 'kind', values: ['join'], n: 1 } }, { maxOpen: { column: 'kind', values: ['join'], n: 9 } }, 'limits'],
      [{ limits: { perValue: { columns: ['kind'], n: 1 } } }, {}, 'limits'],
      [{ defaults: { state: 'asked' } }, { defaults: { state: 'done' } }, 'given'],
      [{ defaults: { state: 'asked' } }, {}, 'given'],
      [{}, { defaults: { state: 'done' } }, 'given'],
      [{}, { newLink: { column: 'token', kind: 'k' } }, 'link'],
      [{}, { files: ['paper'] }, 'open'],
    ];
    for (const [was, now, kind] of cases) expect(gained(was, now), JSON.stringify([was, now])).toEqual(more(kind));
    // Held to more, or to the same: nothing to ask.
    for (const [was, now] of [[{}, one], [one, { requireSetting: [...one.requireSetting, { table: 's', column: 'shop' }] }], [{ writable: ['kind', 'note'] }, { defaults: { note: 'x' } }], [{ humanCheck: true }, { humanCheck: true }]] as [Doc, Doc][]) {
      expect(gained(was, now), JSON.stringify([was, now])).toEqual([]);
    }
  });

  it('reaches no row below a held one unless the proved address is asked first', () => {
    const resource = (ref: string, more: object) => ({ ref, table: ref, kind: 'records', level: 'verified', actions: new Set(['read']), claim: null, where: { fixed: null, relative: [] }, visibleWith: null, unlockBy: null, ...more });
    const reached = (more: object, child: object = {}) => {
      const parent = resource('members', { heldBy: 'email' });
      const below = resource('lots', { visibleWith: { ref: 'members', localColumn: 'member_id', foreignColumn: 'id' }, ...child });
      const scope = { byRef: new Map([['members', parent], ['lots', below]]), timezone: 'UTC' };
      return visibilityOf({ scope, resource: below, session: { level: 'verified', grant: {} }, view: { table: () => ({ columns: new Map() }) }, ...more } as never).reachable;
    };
    const addressed = { column: 'email', op: 'eq', value: 'ava@lumen.example' };
    expect(reached({ addressed })).toBe(true);
    expect(reached({})).toBe(false);
    expect(reached({ addressed: null })).toBe(false);
    expect(reached({ addressed, session: null })).toBe(false);
    expect(reached({ addressed, session: { level: 'lookup', grant: {} } })).toBe(false);
    expect(reached({ addressed }, { actions: new Set(['read', 'create']) })).toBe(false);
  });
});

describe.each(LEGS)('a row added for a proved address, and rows seen with a held one — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let finder: Served;
  let g: ReturnType<typeof guest>;
  let f: ReturnType<typeof guest>;
  let keyId = '';
  let ava = '';
  let ben = '';

  /** The refs a key holds, sorted. */
  const held = async (): Promise<string[]> => {
    const key = (await publicKeysRepo(h.meta).findById(keyId))!;
    const refs = new Map((await publicEndpointsRepo(h.meta).listByConnection(h.connectionId)).map((endpoint) => [endpoint.id, endpoint.ref]));
    const access = (typeof key.access === 'string' ? JSON.parse(key.access) : key.access) as Record<string, string[]>;
    return Object.keys(access).map((id) => refs.get(id) ?? id).filter((ref) => ref.startsWith('points_kit')).sort();
  };
  const rows = (table: string) => h.rows(`select * from points_kit_${table} order by id`);
  const add = (g: ReturnType<typeof guest>, ref: string, values: Doc, session?: string) => g.request('POST', `/records/${ref}`, { ...(session === undefined ? {} : { session }), payload: { values } });
  const read = (g: ReturnType<typeof guest>, path: string, session?: string) => g.request('GET', `/records/${path}`, session === undefined ? {} : { session });
  const data = (res: { json: () => unknown }) => (res.json() as { data: Doc[] }).data;

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(shop('shop', false));
    const first = await h.install('shop', '1.0.0', { publicAccess: true });
    expect(first.statusCode, first.body).toBe(200);
    keyId = first.json().publicAccess.keyId as string;
    await h.stageApp(shop('finder', true));
    const second = await h.install('finder', '1.0.0', { publicAccess: true });
    expect(second.statusCode, second.body).toBe(200);
    // What the add-on showed before: a member's own row, and nothing written.
    await h.stageAddOn(kit('1.0.0', [MEMBERS]));
    const attached = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: KIT, version: '1.0.0', attachTo: ['shop', 'finder'], publicAccess: true } });
    expect(attached.statusCode, attached.body).toBe(200);
    expect(await held()).toEqual([R.members]);
    // The next version adds a create and the rows below: nobody was asked, so no key gains a thing.
    await h.stageAddOn(kit('1.1.0', [MEMBERS, LOTS, ASKS, SWAPS]));
    const silent = await h.inject({ method: 'POST', url: `/add-ons/${KIT}/update`, payload: { to: '1.1.0' } });
    expect(silent.statusCode, silent.body).toBe(200);
    expect(await held()).toEqual([R.members]);
    // The owner says yes to it.
    await h.stageAddOn(kit('1.1.1', [MEMBERS, LOTS, ASKS, SWAPS]));
    const asked = await h.inject({ method: 'POST', url: `/add-ons/${KIT}/update`, payload: { to: '1.1.1', publicAccess: true } });
    expect(asked.statusCode, asked.body).toBe(200);
    expect(await held()).toEqual(Object.values(R).sort());

    await mailReady(h.meta);
    for (const app of ['shop', 'finder']) await h.rows(`insert into ${app}_people (id, code, mobile, email) values (1, 'AVA', '0151', 'ava@lumen.example'), (2, 'BEN', '0152', 'ben@lumen.example')`);
    await h.rows(`insert into points_kit_members (id, email, balance, shown_from) values (1, 'ava@lumen.example', 70, null), (2, 'ben@lumen.example', 40, null), (3, 'ava@lumen.example', 5, '2999-01-01')`);
    await h.rows(`insert into points_kit_lots (id, member_id, month, points) values (1, 1, '2026-11', 30), (2, 1, '2026-12', 40), (3, 2, '2026-12', 40), (4, 3, '2999-01', 5)`);
    served = await servePublic(h as never, keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    finder = await servePublic(h as never, second.json().publicAccess.keyId as string, { ADMINIUM_DATA_DIR: h.dataDir });
    g = guest(served, h as never);
    f = guest(finder, h as never, 3000);
    ava = await g.signIn('ava@lumen.example');
    ben = await g.signIn('ben@lumen.example');
  }, 600_000);
  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await finder?.close();
    await h?.close();
  });

  it.skipIf(!available)('carries the address the session proved and the app it came through, and answers neither', async () => {
    const made = await add(g, R.asks, { kind: 'join', name: 'Ava' }, ava);
    expect(made.statusCode, made.body).toBe(201);
    expect(Object.keys((made.json() as { data: Doc }).data).sort()).toEqual(['id', 'kind']);
    expect(made.body).not.toContain('lumen');
    expect(await rows('asks')).toEqual([expect.objectContaining({ email: 'ava@lumen.example', app: 'shop', kind: 'join', name: 'Ava' })]);
  });

  it.skipIf(!available)('takes no address from a browser, its own included', async () => {
    const before = (await rows('asks')).length + (await rows('swaps')).length;
    for (const typed of ['ben@lumen.example', 'ava@lumen.example', null]) {
      expect((await add(g, R.asks, { kind: 'join', email: typed }, ava)).statusCode).toBe(400);
      expect((await add(g, R.swaps, { lot_id: 1, email: typed }, ava)).statusCode).toBe(400);
    }
    // Nor the app, nor a kind that is the staff's.
    expect((await add(g, R.asks, { kind: 'join', app: 'finder' }, ava)).statusCode).toBe(400);
    expect((await add(g, R.asks, { kind: 'merge' }, ava)).statusCode).toBe(400);
    expect((await rows('asks')).length + (await rows('swaps')).length).toBe(before);
  });

  it.skipIf(!available)('is not there for somebody who proved nothing: no session, a session that only found them, one the server never made', async () => {
    const before = (await rows('asks')).length;
    const unknown = await add(g, 'points_kit_nothing', { kind: 'join' });
    const nobody = await add(g, R.asks, { kind: 'join' });
    expect([nobody.statusCode, nobody.json()]).toEqual([404, unknown.json()]);
    const found = await f.request('POST', '/claim', { payload: { match: { code: 'AVA', mobile: '0151' } } });
    expect(found.statusCode, found.body).toBe(200);
    const session = (found.json() as { data: { session: string } }).data.session;
    for (const [ref, values] of [[R.asks, { kind: 'join' }], [R.swaps, { lot_id: 1 }]] as const) {
      const only = await add(f, ref, values, session);
      expect([only.statusCode, only.json()], ref).toEqual([404, unknown.json()]);
    }
    expect((await read(f, R.lots, session)).statusCode).toBe(403);
    // The code mailed to them raises that session, and then the row carries that address and that shop.
    const asked = await f.request('POST', '/claim/code', { session, payload: { purpose: 'verify' } });
    expect(asked.statusCode, asked.body).toBeLessThan(300);
    const mail = (await mailOf(h.meta)).filter((one) => one.to === 'ava@lumen.example').at(-1)!;
    const code = /\b(\d{6})\b/.exec(mail.text)![1]!;
    const raised = await f.request('POST', '/claim/verify', { session, payload: { code } });
    expect(raised.statusCode, raised.body).toBe(200);
    const now = (raised.json() as { data?: { session?: string } }).data?.session ?? session;
    expect((await rows('asks')).length).toBe(before);
    expect((await add(f, R.asks, { kind: 'leave' }, now)).statusCode).toBe(201);
    expect((await rows('asks')).at(-1)).toMatchObject({ email: 'ava@lumen.example', app: 'finder', kind: 'leave' });
  });

  it.skipIf(!available)('changes, removes and lists nothing', async () => {
    const id = String((await rows('asks'))[0]!['id']);
    expect((await read(g, R.asks, ava)).statusCode).toBe(404);
    expect((await read(g, `${R.asks}/${id}`, ava)).statusCode).toBe(404);
    expect((await g.request('PATCH', `/records/${R.asks}/${id}`, { session: ava, payload: { values: { name: 'X' } } })).statusCode).toBe(404);
    expect((await g.request('DELETE', `/records/${R.asks}/${id}`, { session: ava })).statusCode).toBe(404);
    expect((await g.request('POST', `/records/${R.asks}/batch`, { session: ava, payload: { rows: [{ kind: 'join' }] } })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await rows('asks'))[0]).toMatchObject({ name: 'Ava' });
  });

  it.skipIf(!available)('shows a person the rows below their own row, and nobody else\'s', async () => {
    const mine = await read(g, R.lots, ava);
    expect(mine.statusCode, mine.body).toBe(200);
    // The row that waits for its day keeps what hangs on it back too.
    expect(data(mine).map((row) => Number(row['id'])).sort()).toEqual([1, 2]);
    expect(data(await read(g, R.lots, ben)).map((row) => Number(row['id']))).toEqual([3]);
    expect((await read(g, `${R.lots}/2`, ava)).statusCode).toBe(200);
    for (const other of ['3', '4']) expect((await read(g, `${R.lots}/${other}`, ava)).statusCode, other).toBe(404);
    expect((await read(g, R.lots)).statusCode).toBe(404);
    expect((await add(g, R.lots, { member_id: 1, month: '2027-01', points: 1000 }, ava)).statusCode).toBe(404);
  });

  it.skipIf(!available)('names only a row the person may see', async () => {
    expect((await add(g, R.asks, { kind: 'leave', lot_id: 1 }, ava)).statusCode).toBe(201);
    const before = [(await rows('asks')).length, (await rows('swaps')).length];
    const missing = await add(g, R.asks, { kind: 'leave', lot_id: 9999 }, ava);
    for (const lot of [3, 4]) {
      const theirs = await add(g, R.asks, { kind: 'leave', lot_id: lot }, ava);
      expect([theirs.statusCode, theirs.json()], String(lot)).toEqual([400, missing.json()]);
      expect((await add(g, R.swaps, { lot_id: lot }, ava)).statusCode, String(lot)).toBe(400);
    }
    expect([(await rows('asks')).length, (await rows('swaps')).length]).toEqual(before);
  });

  it.skipIf(!available)('answers a retry to the person who made the row, and tells nobody else of it', async () => {
    const client_key = 'b1f0c6d2-7f0e-4a51-9d3e-5a4c2f1e8b90';
    const made = await add(g, R.swaps, { lot_id: 1, client_key }, ava);
    expect(made.statusCode, made.body).toBe(201);
    const again = await add(g, R.swaps, { lot_id: 1, client_key }, ava);
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json()).toMatchObject({ replayed: true, data: (made.json() as { data: Doc }).data });
    const other = await add(g, R.swaps, { lot_id: 3, client_key }, ben);
    expect(other.statusCode, other.body).toBe(400);
    expect(other.body).not.toContain('"lot_id":1');
    expect(await rows('swaps')).toEqual([expect.objectContaining({ email: 'ava@lumen.example' })]);
  });

  it.skipIf(!available)('takes a double press once, and only so many a day', async () => {
    const client_key = 'c2a1d7e3-8a1f-4b62-8e4f-6b5d3a2f9ca1';
    const both = await Promise.all([1, 2].map(() => add(g, R.swaps, { lot_id: 3, client_key }, ben)));
    expect(both.map((one) => one.statusCode).filter((code) => code === 201)).toHaveLength(1);
    expect((await rows('swaps')).filter((row) => row['email'] === 'ben@lumen.example')).toHaveLength(1);
    let last = 0;
    for (let n = 0; n < 8 && last !== 409; n += 1) last = (await add(g, R.swaps, { lot_id: 3 }, ben)).statusCode;
    expect(last).toBe(409);
    expect((await rows('swaps')).filter((row) => row['email'] === 'ben@lumen.example').length).toBeLessThanOrEqual(6);
  });

  it.skipIf(!available)('proves nothing any more once the desk changes the address', async () => {
    await h.rows(`update shop_people set email = 'ben.new@lumen.example' where id = 2`);
    expect((await add(g, R.asks, { kind: 'join' }, ben)).statusCode).toBeGreaterThanOrEqual(400);
    expect((await rows('asks')).some((row) => String(row['email']).startsWith('ben'))).toBe(false);
  });

  it.skipIf(!available)('asks the owner before a new version lets people fill more, and goes on as it was until the answer', async () => {
    const wider = { ...ASKS, writable: [...ASKS.writable, 'note'] };
    const writable = async () => {
      const key = (await publicKeysRepo(h.meta).findById(keyId))!;
      const scope = (await publicScopesRepo(h.meta).findById(key.scopeId))!;
      const document = (typeof scope.document === 'string' ? JSON.parse(scope.document) : scope.document) as { resources: { ref: string; writable: string[] }[] };
      return document.resources.find((one) => one.ref === R.asks)!.writable;
    };
    await h.stageAddOn(kit('1.2.0', [MEMBERS, LOTS, wider, SWAPS]));
    const plan = await h.inject({ method: 'POST', url: `/add-ons/${KIT}/update/plan`, payload: { to: '1.2.0' } });
    expect(plan.json().publicWider).toEqual([expect.objectContaining({ ref: R.asks, owner: KIT, columns: [], methods: [], rows: false, writes: ['note'] })]);
    for (const payload of [{ to: '1.2.0' }, { to: '1.2.0', publicAccess: true }]) {
      const refused = await h.inject({ method: 'POST', url: `/add-ons/${KIT}/update`, payload });
      expect(refused.statusCode, refused.body).toBe(422);
      expect(refused.json().error).toMatchObject({ message: expect.stringContaining(`"${R.asks}" would let visitors write note`), details: { reason: 'PUBLIC_WIDER' } });
    }
    expect(await writable()).toEqual(ASKS.writable);
    expect((await add(g, R.asks, { kind: 'join', note: 'x' }, ava)).statusCode).toBeGreaterThanOrEqual(400);
    const allowed = await h.inject({ method: 'POST', url: `/add-ons/${KIT}/update`, payload: { to: '1.2.0', publicWider: true } });
    expect(allowed.statusCode, allowed.body).toBe(200);
    expect(await writable()).toEqual(wider.writable);
  });
});
