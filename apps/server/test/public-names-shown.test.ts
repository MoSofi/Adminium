// SPDX-License-Identifier: MIT
/**
 * WHAT A CALLER NAMES IS A ROW THEY MAY SEE, in an app written for an Adminium that holds them to it, on SQLite,
 * Postgres and MySQL. A plain create, a change, a replace and a batch that name a post of a room the writer does not
 * hold, somebody else's voucher or a note no entry shows them are refused with the answer a row that does not exist
 * gets. What a row names already may stay. An entry of an app written before keeps what it takes today.
 */
import { NAMES_SHOWN_FLOOR, validateManifest } from '@adminium/manifest';
import { membershipsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.14' }));

const DAY = 86_400_000;
type Doc = Record<string, unknown>;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, ...more });
const fk = (ref: string, references: string, more: Doc = {}) => ({ ref, type: 'fk', references, ...more });
const COVER = { membership: { table: 'memberships', cover: { table: 'plan_spaces', plan: 'plan_id', column: 'space_id', row: 'space_id' } } };
const MINE = { table: 'customers', column: 'customer_id' };
const seat = { table: 'seats', by: 'customer_id', where: [{ column: 'role', in: ['in'] }], match: { column: 'post_id', row: 'post_id' } };
const host = { table: 'crew', by: 'customer_id', where: [{ column: 'role', in: ['host'] }] };
/** A gate that says which posts, for somebody with a seat, and lets a host in whatever the post. */
const replies = (...rows: Doc[]): Doc => mine('replies', { methods: ['POST'], writable: ['post_id', 'body'], holds: { rows } });
const mine = (table: string, more: Doc): Doc => ({ table, select: ['id'], level: 'verified', claimedBy: MINE, ...more });

function manifest(floor = NAMES_SHOWN_FLOOR, change?: (entries: Doc[]) => void): Doc {
  const doc = studio();
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = floor;
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push(
    { ref: 'spaces', columns: [pk, text('name', 80)] },
    { ref: 'plan_spaces', columns: [pk, fk('plan_id', 'membership_plans'), fk('space_id', 'spaces')] },
    { ref: 'posts', columns: [pk, fk('space_id', 'spaces'), text('title', 120)] },
    { ref: 'vouchers', columns: [pk, text('holder_email', 120, { rules: { normalize: 'email' } }), text('label', 80)] },
    { ref: 'notes', columns: [pk, text('body', 80)] },
    { ref: 'flags', columns: [pk, fk('customer_id', 'customers'), fk('post_id', 'posts', { nullable: true }), fk('voucher_id', 'vouchers', { nullable: true }), fk('note_id', 'notes', { nullable: true }), text('why', 80, { nullable: true })] },
    { ref: 'hidden_people', columns: [pk, fk('customer_id', 'customers'), fk('hidden_id', 'customers')] },
    { ref: 'crew', columns: [pk, fk('customer_id', 'customers'), text('role', 20)] },
    { ref: 'seats', columns: [pk, fk('customer_id', 'customers'), fk('post_id', 'posts'), text('role', 20)] },
    { ref: 'replies', columns: [pk, fk('customer_id', 'customers'), fk('post_id', 'posts'), text('body', 80)] },
    { ref: 'bills', columns: [pk, fk('customer_id', 'customers'), fk('voucher_id', 'vouchers'), text('retry', 64, { unique: true })] },
  );
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  const entries: Doc[] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    { table: 'posts', methods: ['GET'], select: ['id', 'title'], level: 'verified', holds: COVER },
    { table: 'vouchers', methods: ['GET'], select: ['id', 'label'], level: 'verified' },
    mine('flags', { methods: ['GET', 'POST', 'PATCH'], select: ['id', 'post_id', 'why'], writable: ['post_id', 'voucher_id', 'note_id', 'why'] }),
    mine('bills', { methods: ['POST'], writable: ['voucher_id', 'retry'], clientKey: 'retry' }),
  ];
  change?.(entries);
  doc['publicAccess'] = entries;
  return doc;
}

const warnings = (floor: string, change?: (entries: Doc[]) => void): string[] => {
  const out = validateManifest(manifest(floor, change));
  if (!out.ok) throw new Error(JSON.stringify(out.issues));
  return out.warnings.filter((one) => one.path.endsWith('.writable')).map((one) => one.message);
};
const flags = (entries: Doc[]) => entries.find((one) => one['table'] === 'flags')!;

describe('what the check says', () => {
  it('before the floor: a create or a change that names a row only holders see', () => {
    expect(warnings('0.4.11')).toEqual([expect.stringMatching(/^"flags\.post_id" names a row of "posts", which is open only to people who hold something.*before that, give the entry "clientKey"/)]);
    expect(warnings('0.4.11', (entries) => { flags(entries)['methods'] = ['PATCH']; })).toEqual([expect.stringMatching(/^"flags\.post_id" names a row of "posts".*caller names is checked$/)]);
    // A list of some of the rows leaves the others to be found by number.
    expect(warnings('0.4.11', (entries) => entries.push({ table: 'posts', name: 'open', methods: ['GET'], select: ['id'], filters: [{ column: 'title', op: 'eq', value: 'Welcome' }] }))).toHaveLength(1);
    expect(warnings('0.4.11', (entries) => entries.push({ table: 'posts', name: 'open', methods: ['GET'], select: ['id'] }))).toEqual([]);
  });

  it('of a gate only what it says itself: a way in that opens every row says nothing of the row named', () => {
    const of = (floor: string, ...rows: Doc[]) => warnings(floor, (entries) => { entries.push(replies(...rows)); }).filter((one) => one.startsWith('"replies.'));
    expect(of('0.4.11', seat)).toEqual([]);
    expect(of('0.4.11', host, seat)).toEqual([expect.stringMatching(/^"replies\.post_id" names a row of "posts"/)]);
    expect(of(NAMES_SHOWN_FLOOR, host, seat)).toEqual([]);
  });

  it('from it on: a row no entry of the key shows, and nothing of the rest', () => {
    expect(warnings(NAMES_SHOWN_FLOOR)).toEqual([expect.stringMatching(/^"flags\.note_id" names a row of "notes", and no entry of the same key reads that table/)]);
    // Somebody else, named in the table people sign in by.
    expect(warnings(NAMES_SHOWN_FLOOR, (entries) => { flags(entries)['writable'] = ['post_id']; entries.push(mine('hidden_people', { methods: ['POST'], writable: ['hidden_id'] })); })).toEqual([expect.stringContaining('shows each person their own row')]);
  });
});

describe.each(LEGS)('what a caller names is a row they may see — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let setShown: (on: boolean) => Promise<void>;
  /** Mia: the plan that covers both rooms. Noor: the first only. Ola: ended. */
  let mia: string;
  let noor: string;
  let ola: string;
  const yes = dialect === 'postgres' ? 'true' : '1';

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest(NAMES_SHOWN_FLOOR, (entries) => { entries.push(replies(host, seat)); }));
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    const membersTable = tables.find((one) => one.name === 'memberships')!.id;
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com'), (3, 'Ola', 'ola@example.com')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Basic', 10.00, 'month', 1, null, ${yes}, null, null, null), (8, 'Plus', 30.00, 'month', 1, null, ${yes}, null, null, null)`);
    await h.rows(`insert into spaces (id, name) values (1, 'Commons'), (2, 'Plus room')`);
    await h.rows(`insert into plan_spaces (id, plan_id, space_id) values (1, 7, 1), (2, 8, 1), (3, 8, 2)`);
    await h.rows(`insert into posts (id, space_id, title) values (1, 1, 'Welcome'), (2, 2, 'Merger'), (3, 1, 'Hello')`);
    await h.rows(`insert into vouchers (id, holder_email, label) values (1, 'noor@example.com', 'Hers'), (2, 'mia@example.com', 'Not hers')`);
    await h.rows(`insert into notes (id, body) values (1, 'For staff')`);
    const repo = membershipsRepo(h.meta);
    for (const [customerKey, planKey, ended] of [['1', '8', false], ['2', '7', false], ['3', '8', true]] as const) {
      const made = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey, way: 'link', provider: null, mode: 'live', planKey, priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
      if (!made.ok) throw new Error('slot taken');
      await repo.move(made.membership.id, made.membership.version, ended ? { status: 'ended', paidThrough: Date.now() - DAY } : { paidThrough: Date.now() + 20 * DAY });
    }
    const keyId = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!;
    const { scopeId } = await h.meta.db.selectFrom('adminium_public_keys').select('scopeId').where('id', '=', keyId).executeTakeFirstOrThrow();
    type Kept = { ref: string; actions: string[]; namesShown?: true; heldBy?: string };
    const edit = async (change: (resource: Kept) => void, ref = 'flags_verified') => {
      const row = await h.meta.db.selectFrom('adminium_public_scopes').select('document').where('id', '=', scopeId).executeTakeFirstOrThrow();
      const document = JSON.parse(row.document) as { resources: Kept[] };
      change(document.resources.find((one) => one.ref === ref)!);
      await h.meta.db.updateTable('adminium_public_scopes').set({ document: JSON.stringify(document) }).where('id', '=', scopeId).execute();
    };
    // A batch and a replace are doors made on an Adminium, never by a released app: opened here on what the key was given.
    await edit((resource) => resource.actions.push('batch', 'replace'));
    // Rows held by a proved address are an add-on's list: made one here the same way.
    await edit((resource) => { resource.heldBy = 'holder_email'; }, 'vouchers_verified');
    const serve = async () => {
      await shop?.close();
      shop = await servePublic(h, keyId);
      g = guest(shop, h);
    };
    setShown = async (on) => {
      await edit((resource) => {
        if (on) resource.namesShown = true;
        else delete resource.namesShown;
      });
      await serve();
    };
    await serve();
    [mia, noor, ola] = [await g.signIn('mia@example.com'), await g.signIn('noor@example.com'), await g.signIn('ola@example.com')];
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  const send = async (method: 'POST' | 'PATCH' | 'PUT', path: string, payload: Doc, session: string) => {
    const res = await g.request(method, path, { payload, session });
    return { status: res.statusCode, text: res.body };
  };
  const make = (values: Doc, session: string) => send('POST', '/records/flags_verified', { values }, session);
  const count = async (table = 'flags') => Number(((await h.rows(`select count(*) as n from ${table}`)) as { n: unknown }[])[0]!.n);
  const idOf = (answer: { status: number; text: string }): number => {
    expect(answer.status, answer.text).toBe(201);
    return (JSON.parse(answer.text) as { data: { id: number } }).data.id;
  };
  const row = async (id: number) => ((await h.rows(`select post_id, voucher_id, note_id, why from flags where id = ${String(id)}`)) as Row[])[0]!;
  type Row = Record<string, unknown>;

  it.skipIf(!available)('a plain create', async () => {
    const before = await count();
    const none = await make({ post_id: 999 }, noor);
    expect(none.status, none.text).toBe(400);
    expect(none.text).toContain('not-offered');
    expect(await make({ post_id: 2 }, noor), 'a post of a room Noor does not hold').toEqual(none);
    expect(await make({ post_id: 1 }, ola), 'an ended member holds none').toEqual(none);
    const voucher = await make({ voucher_id: 999 }, noor);
    expect(voucher.status, voucher.text).toBe(400);
    expect(await make({ voucher_id: 2 }, noor), "somebody else's voucher").toEqual(voucher);
    const note = await make({ note_id: 999 }, mia);
    expect(note.status, note.text).toBe(400);
    expect(await make({ note_id: 1 }, mia), 'a table no entry shows').toEqual(note);
    // What is no name of a row at all is refused, never handed on.
    for (const value of ['abc', '2abc', [2], { id: 2 }, 99_999_999_999_999]) expect((await make({ post_id: value }, noor)).status, JSON.stringify(value)).toBe(400);
    expect(await count()).toBe(before);
    idOf(await make({ post_id: 1, voucher_id: 1 }, noor));
    idOf(await make({ post_id: 2 }, mia));
    // Naming none is asked nothing.
    idOf(await make({ why: 'Nothing' }, ola));
  });

  it.skipIf(!available)('a create behind a gate: what the gate says, and for whom it opens in full, what they may see', async () => {
    const reply = (post: number, session: string) => send('POST', '/records/replies_verified', { values: { post_id: post, body: 'Hi' } }, session);
    await h.rows(`insert into seats (id, customer_id, post_id, role) values (1, 2, 1, 'in'), (2, 3, 2, 'in')`);
    expect((await reply(1, noor)).status).toBe(201);
    expect((await reply(2, noor)).status, 'no seat there').toBe(403);
    expect((await reply(2, ola)).status, 'the gate itself gives it').toBe(201);
    await h.rows(`insert into crew (id, customer_id, role) values (1, 2, 'host')`);
    expect((await reply(3, noor)).status).toBe(201);
    const none = await reply(999, noor);
    expect(none.status, none.text).toBe(400);
    expect(await reply(2, noor), 'a host names a post they may not see').toEqual(none);
    expect(await count('replies')).toBe(3);
  });

  it.skipIf(!available)('a change and a replace', async () => {
    const id = idOf(await make({ post_id: 1, why: 'First' }, noor));
    const path = `/records/flags_verified/${String(id)}`;
    const patch = (values: Doc, session = noor) => send('PATCH', path, { values }, session);
    const none = await patch({ post_id: 999, why: 'Second' });
    expect(none.status, none.text).toBe(400);
    expect(await patch({ post_id: 2, why: 'Second' })).toEqual(none);
    const replace = (post: number) => send('PUT', path, { values: { post_id: post, voucher_id: null, note_id: null, why: 'Second' } }, noor);
    const no = await replace(999);
    expect(no.status, no.text).toBe(400);
    expect(await replace(2)).toEqual(no);
    expect(await row(id)).toMatchObject({ post_id: 1, why: 'First' });
    // A row that is not theirs is told as one that is not there, whatever it names.
    const other = await patch({ post_id: 1 }, mia);
    expect(other.status).toBe(404);
    expect(await patch({ post_id: 999 }, mia)).toEqual(other);
    expect((await patch({ post_id: 3 })).status).toBeLessThan(300);
    expect(await row(id)).toMatchObject({ post_id: 3 });
    // What the row names already may stay, though its writer holds it no more.
    await h.rows(`update flags set post_id = 2 where id = ${String(id)}`);
    expect((await patch({ post_id: 2, why: 'Kept' })).status).toBeLessThan(300);
    expect((await replace(2)).status).toBeLessThan(300);
    expect(await row(id)).toMatchObject({ post_id: 2, why: 'Second' });
    expect((await patch({ post_id: null })).status).toBeLessThan(300);
  });

  it.skipIf(!available)('a batch, all or none', async () => {
    const id = idOf(await make({ post_id: 1 }, noor));
    const before = await count();
    const batch = (rows: Doc[]) => send('POST', '/records/flags_verified/batch', { rows }, noor);
    const none = await batch([{ post_id: 1 }, { post_id: 999 }]);
    expect(none.status, none.text).toBe(400);
    expect(await batch([{ post_id: 1 }, { post_id: 2 }])).toEqual(none);
    const moved = await batch([{ post_id: 1 }, { id, post_id: 999 }]);
    expect(moved.status, moved.text).toBe(400);
    expect(await batch([{ post_id: 1 }, { id, post_id: 2 }])).toEqual(moved);
    expect(await count()).toBe(before);
    expect((await batch([{ post_id: 1 }, { id, post_id: 3 }])).status).toBeLessThan(300);
    expect(await count()).toBe(before + 1);
    expect(await row(id)).toMatchObject({ post_id: 3 });
  });

  it.skipIf(!available)('a create with a retry key names only a voucher of the address its writer proved', async () => {
    const bill = (voucher: number, retry: string) => send('POST', '/records/bills_verified', { values: { voucher_id: voucher, retry: `${retry}-0123456789abcdef0123456789` } }, noor);
    const none = await bill(999, 'one');
    expect(none.status, none.text).toBeGreaterThanOrEqual(400);
    expect(await bill(2, 'two')).toEqual(none);
    expect(await count('bills')).toBe(0);
    expect((await bill(1, 'three')).status).toBe(201);
  });

  it.skipIf(!available)('an entry of an app written before takes what it took', async () => {
    await setShown(false);
    try {
      const id = idOf(await make({ post_id: 2 }, noor));
      expect((await send('PATCH', `/records/flags_verified/${String(id)}`, { values: { post_id: 1, note_id: 1 } }, noor)).status).toBeLessThan(300);
    } finally {
      await setShown(true);
    }
  });
});
