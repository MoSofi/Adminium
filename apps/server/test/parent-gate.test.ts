// SPDX-License-Identifier: MIT
/**
 * ROWS SEEN ONLY WITH A PARENT OPEN TO HOLDERS (`visibleWith.holds`), through
 * the public door, on SQLite, Postgres and MySQL: comments under the posts of
 * the spaces a plan covers. Asked as a member of the higher plan, one of the
 * lower, one whose membership ended, somebody signed in who never had one, and
 * a stranger; and by every path that could tell of a comment whose post its
 * reader may not see: the list, the count, a filter by the post, a search, a
 * cursor, one row, a change, a create under it, an answer to it.
 */
import { validateManifest } from '@adminium/manifest';
import { membershipsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { visibilityOf } from '../src/public-api/visible-with.js';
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
/** The spaces themselves: what a comment names must be a row its writer can read. */
const SPACES = { membership: { table: 'memberships', cover: { table: 'plan_spaces', plan: 'plan_id', column: 'space_id', row: 'id' } } };
const UNDER = { table: 'posts', via: 'post_id', entry: 'feed', holds: true };

function manifest(): Doc {
  const doc = studio();
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.14';
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push(
    { ref: 'spaces', columns: [pk, text('name', 80)] },
    { ref: 'plan_spaces', columns: [pk, fk('plan_id', 'membership_plans'), fk('space_id', 'spaces')] },
    { ref: 'posts', columns: [pk, fk('space_id', 'spaces'), text('title', 120), { ref: 'hidden', type: 'bool', default: false }] },
    { ref: 'comments', columns: [pk, fk('post_id', 'posts'), fk('space_id', 'spaces'), fk('answers_id', 'comments', { nullable: true }), text('body', 200), { ref: 'score', type: 'int', default: 0 }] },
    // Gated by the post alone: it has no holds of its own.
    { ref: 'marks', columns: [pk, fk('post_id', 'posts'), { ref: 'kind', type: 'enum', enum: ['like', 'thanks'], default: 'like' }] },
  );
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    { table: 'spaces', methods: ['GET'], select: ['id', 'name'], level: 'verified', holds: SPACES },
    { table: 'posts', name: 'feed', methods: ['GET'], select: ['id', 'space_id', 'title'], level: 'verified', filters: [{ column: 'hidden', op: 'eq', value: false }], holds: COVER },
    {
      table: 'comments',
      name: 'talk',
      methods: ['GET'],
      select: ['id', 'post_id', 'space_id', 'body', 'score'],
      level: 'verified',
      holds: COVER,
      visibleWith: UNDER,
      filterable: ['post_id'],
      searchable: ['body'],
      orderable: ['score'],
      count: true,
      pagination: { defaultLimit: 2, maxLimit: 50, order: 'score.desc' },
    },
    { table: 'comments', name: 'say', methods: ['POST'], select: ['id'], writable: ['post_id', 'space_id', 'answers_id', 'body'], requires: ['body'], level: 'verified', holds: COVER, visibleWith: UNDER },
    { table: 'marks', name: 'marks', methods: ['GET', 'POST', 'PATCH'], select: ['id', 'post_id', 'kind'], writable: ['post_id', 'kind'], level: 'verified', visibleWith: UNDER },
  ];
  return doc;
}

const said = (change: (doc: Doc) => void): string => {
  const doc = manifest();
  change(doc);
  const out = validateManifest(doc);
  return out.ok ? '' : out.issues.map((one) => one.message).join('\n');
};
const entry = (doc: Doc, name: string) => (doc['publicAccess'] as Doc[]).find((one) => one['name'] === name)!;

describe('what the check says', () => {
  it('takes a child of a list open to holders, with the word', () => {
    expect(said(() => undefined)).toBe('');
  });
  it('names the word where a parent has only holds and the child does not ask it', () => {
    expect(said((doc) => (entry(doc, 'talk')['visibleWith'] = { table: 'posts', via: 'post_id', entry: 'feed' }))).toContain('say "holds": true in visibleWith');
  });
  it('refuses a parent with no gate, a second step, and a lower level', () => {
    expect(said((doc) => {
      delete entry(doc, 'feed')['holds'];
      Object.assign(entry(doc, 'feed'), { claimedBy: { table: 'customers', column: 'space_id' } });
    })).toContain('so there is nothing to ask');
    expect(said((doc) => (doc['publicAccess'] as Doc[]).push({ table: 'comments', name: 'deep', methods: ['GET'], select: ['id'], level: 'verified', visibleWith: { table: 'comments', via: 'answers_id', entry: 'talk' } }))).toContain('one step from it');
    expect(said((doc) => (entry(doc, 'marks')['level'] = 'lookup'))).toContain('are read at level "verified"');
  });
  it('refuses a parent that asks more than holding: an address on the row, or a code', () => {
    expect(said((doc) => (entry(doc, 'feed')['heldBy'] = { address: 'title' }))).toContain('asks more than holding (heldBy)');
    expect(said((doc) => (entry(doc, 'feed')['unlockBy'] = { header: true, column: 'title', self: true, length: 12 }))).toContain('asks more than holding (unlockBy)');
  });
  it('reaches nothing through such a parent, however it came to be there', () => {
    const resource = (ref: string, more: object) => ({ ref, table: ref, kind: 'records', level: 'verified', actions: new Set(['read']), claim: null, where: { fixed: null, relative: [] }, visibleWith: null, unlockBy: null, holds: { rows: [] }, ...more });
    const reached = (more: object) => {
      const parent = resource('posts', more);
      const child = resource('comments', { holds: undefined, visibleWith: { ref: 'posts', localColumn: 'post_id', parentColumn: 'id', holds: true } });
      const scope = { byRef: new Map([['posts', parent], ['comments', child]]), timezone: 'UTC' };
      const view = { table: () => ({ columns: new Map() }) };
      return visibilityOf({ scope, resource: child, session: { level: 'verified', grant: {} }, view, held: { kind: 'full' } } as never).reachable;
    };
    expect(reached({})).toBe(true);
    expect(reached({ heldBy: 'recipient' })).toBe(false);
    expect(reached({ unlockBy: { column: 'code' } })).toBe(false);
  });
});

describe.each(LEGS)('comments seen only with their post — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  const refs = { talk: 'comments_verified', say: 'comments_verified_2', marks: 'marks_verified' };
  /** Mia: the higher plan. Noor: the lower. Ola: ended. Pia: never a member. */
  let mia: string;
  let noor: string;
  let ola: string;
  let pia: string;
  const yes = dialect === 'postgres' ? 'true' : '1';
  const no = dialect === 'postgres' ? 'false' : '0';

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    const membersTable = tables.find((one) => one.name === 'memberships')!.id;
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com'), (3, 'Ola', 'ola@example.com'), (4, 'Pia', 'pia@example.com')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Basic', 10.00, 'month', 1, null, ${yes}, null, null, null), (8, 'Plus', 30.00, 'month', 1, null, ${yes}, null, null, null)`);
    await h.rows(`insert into spaces (id, name) values (1, 'Commons'), (2, 'Plus room')`);
    await h.rows(`insert into plan_spaces (id, plan_id, space_id) values (1, 7, 1), (2, 8, 1), (3, 8, 2)`);
    // 1: open to both. 2: hidden by the desk. 3: the Plus room's.
    await h.rows(`insert into posts (id, space_id, title, hidden) values (1, 1, 'Welcome', ${no}), (2, 1, 'Scandal', ${yes}), (3, 2, 'Merger', ${no})`);
    await h.rows(
      `insert into comments (id, post_id, space_id, body, score) values (1, 1, 1, 'Hello wheat', 1), (2, 1, 1, 'Second', 2), (3, 1, 1, 'Third', 3), (4, 2, 1, 'About the wheat scandal', 9), (5, 3, 2, 'Secret wheat', 8), (6, 3, 1, 'Wheat in the wrong space', 7)`,
    );
    await h.rows(`insert into marks (id, post_id, kind) values (1, 1, 'like'), (2, 2, 'like'), (3, 3, 'like')`);
    // Rows given their numbers by hand leave Postgres counting from one.
    if (dialect === 'postgres') for (const table of ['comments', 'marks']) await h.rows(`select setval(pg_get_serial_sequence('${table}', 'id'), (select max(id) from ${table}))`);
    const repo = membershipsRepo(h.meta);
    const start = async (customerKey: string, planKey: string) => {
      const made = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey, way: 'link', provider: null, mode: 'live', planKey, priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
      if (!made.ok) throw new Error('slot taken');
      return (await repo.move(made.membership.id, made.membership.version, { paidThrough: Date.now() + 20 * DAY }))!;
    };
    await start('1', '8');
    await start('2', '7');
    const olas = await start('3', '8');
    await repo.move(olas.id, olas.version, { status: 'ended', paidThrough: Date.now() - DAY });
    shop = await servePublic(h, (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!);
    g = guest(shop, h);
    [mia, noor, ola, pia] = [await g.signIn('mia@example.com'), await g.signIn('noor@example.com'), await g.signIn('ola@example.com'), await g.signIn('pia@example.com')];
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  const ask = async (ref: string, query: Record<string, string>, session?: string) => {
    const res = await g.request('GET', `/records/${ref}?${new URLSearchParams(query).toString()}`, session === undefined ? {} : { session });
    const body = res.json() as { data?: { id: number | string }[]; count?: { rows: number }; cursor?: { next: string | null }; error?: { code: string } };
    return { status: res.statusCode, ids: (body.data ?? []).map((row) => Number(row.id)), count: body.count?.rows, next: body.cursor?.next ?? null, code: body.error?.code };
  };
  const one = async (ref: string, id: number, session: string) => (await g.request('GET', `/records/${ref}/${String(id)}`, { session })).statusCode;
  const of = (post: number) => JSON.stringify({ column: 'post_id', op: 'eq', value: post });
  const say = async (values: Doc, session: string) => {
    const res = await g.request('POST', `/records/${refs.say}`, { payload: { values }, session });
    return { status: res.statusCode, text: res.body };
  };

  it.skipIf(!available)('a list and its count hold only comments whose post the reader sees', async () => {
    expect(await ask(refs.talk, { limit: '50' }, mia)).toMatchObject({ status: 200, ids: [5, 6, 3, 2, 1], count: 5 });
    // Comment 6 says the Commons, and its post is in the Plus room: the post decides.
    expect(await ask(refs.talk, { limit: '50' }, noor)).toMatchObject({ status: 200, ids: [3, 2, 1], count: 3 });
  });

  it.skipIf(!available)('a filter by a hidden or a shut post answers as one by a post that does not exist', async () => {
    const nothing = await ask(refs.talk, { where: of(999) }, noor);
    expect(nothing).toMatchObject({ status: 200, ids: [], count: 0 });
    expect(await ask(refs.talk, { where: of(2) }, noor)).toEqual(nothing);
    expect(await ask(refs.talk, { where: of(3) }, noor)).toEqual(nothing);
    expect(await ask(refs.talk, { where: of(3) }, mia)).toMatchObject({ ids: [5, 6], count: 2 });
  });

  it.skipIf(!available)('a search, an order and a cursor say nothing of the others', async () => {
    expect(await ask(refs.talk, { q: 'wheat', limit: '50' }, noor)).toMatchObject({ ids: [1], count: 1 });
    expect(await ask(refs.talk, { q: 'scandal', limit: '50' }, mia)).toMatchObject({ ids: [], count: 0 });
    const first = await ask(refs.talk, { order: 'score.desc', cursor: '' }, noor);
    expect(first).toMatchObject({ ids: [3, 2], count: 3 });
    expect(await ask(refs.talk, { order: 'score.desc', cursor: first.next! }, noor)).toMatchObject({ ids: [1], next: null });
  });

  it.skipIf(!available)('one row by its key is judged the same', async () => {
    expect([await one(refs.talk, 1, noor), await one(refs.talk, 4, noor), await one(refs.talk, 5, noor), await one(refs.talk, 6, noor), await one(refs.talk, 999, noor)]).toEqual([200, 404, 404, 404, 404]);
    expect([await one(refs.talk, 4, mia), await one(refs.talk, 5, mia)]).toEqual([404, 200]);
  });

  it.skipIf(!available)('holds where the parent’s gate is the only one, for a read and a change', async () => {
    expect(await ask(refs.marks, {}, mia)).toMatchObject({ status: 200, ids: expect.arrayContaining([1, 3]) });
    expect((await ask(refs.marks, {}, noor)).ids).toEqual([1]);
    const change = async (id: number, session: string) => (await g.request('PATCH', `/records/${refs.marks}/${String(id)}`, { payload: { values: { kind: 'thanks' } }, session })).statusCode;
    expect([await change(1, noor), await change(2, noor), await change(3, noor)]).toEqual([200, 404, 404]);
    expect(await change(1, ola)).toBe(403);
    expect((await h.rows(`select kind from marks order by id`)).map((row) => (row as { kind: string }).kind)).toEqual(['thanks', 'like', 'like']);
  });

  it.skipIf(!available)('nobody writes under a post they may not see, and the refusal does not say why', async () => {
    const unknown = await say({ post_id: 999, space_id: 1, body: 'Hi' }, noor);
    expect(unknown.status).toBe(400);
    expect(await say({ post_id: 2, space_id: 1, body: 'Hi' }, noor)).toEqual(unknown);
    expect(await say({ post_id: 3, space_id: 1, body: 'Hi' }, noor)).toEqual(unknown);
    expect((await say({ post_id: 1, space_id: 1, body: 'Hi' }, noor)).status).toBe(201);
    expect((await say({ post_id: 3, space_id: 2, body: 'Hi' }, mia)).status).toBe(201);
  });

  it.skipIf(!available)('an answer names only a comment the person can read', async () => {
    const unknown = await say({ post_id: 1, space_id: 1, answers_id: 999, body: 'Yes' }, noor);
    expect(unknown.status).toBe(400);
    expect(await say({ post_id: 1, space_id: 1, answers_id: 4, body: 'Yes' }, noor)).toEqual(unknown);
    expect(await say({ post_id: 1, space_id: 1, answers_id: 5, body: 'Yes' }, noor)).toEqual(unknown);
    expect((await say({ post_id: 1, space_id: 1, answers_id: 1, body: 'Yes' }, noor)).status).toBe(201);
  });

  it.skipIf(!available)('an ended member, somebody who never joined and a stranger read and write nothing', async () => {
    for (const session of [ola, pia]) {
      for (const ref of [refs.talk, refs.marks]) expect(await ask(ref, {}, session)).toMatchObject({ status: 403, code: 'PUBLIC_NOT_HOLDING', ids: [] });
      expect(await one(refs.marks, 1, session)).toBe(403);
      expect((await say({ post_id: 1, space_id: 1, body: 'Hi' }, session)).status).toBe(403);
    }
    for (const ref of [refs.talk, refs.marks]) expect(await ask(ref, {})).toMatchObject({ status: 404, ids: [] });
  });

  it.skipIf(!available)('a post hidden now takes its comments with it at once', async () => {
    await h.rows(`update posts set hidden = ${yes} where id = 1`);
    expect(await ask(refs.talk, { where: of(1) }, noor)).toMatchObject({ ids: [], count: 0 });
    expect(await one(refs.talk, 1, mia)).toBe(404);
    await h.rows(`update posts set hidden = ${no} where id = 1`);
    expect(await one(refs.talk, 1, mia)).toBe(200);
  });

  // Last: it changes what the key was given.
  it.skipIf(!available)('a scope whose parent asks an address too answers nobody', async () => {
    const keyId = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!;
    const { scopeId } = await h.meta.db.selectFrom('adminium_public_keys').select('scopeId').where('id', '=', keyId).executeTakeFirstOrThrow();
    const stored = await h.meta.db.selectFrom('adminium_public_scopes').select('document').where('id', '=', scopeId).executeTakeFirstOrThrow();
    const document = JSON.parse(stored.document) as { resources: { ref: string; heldBy?: string }[] };
    document.resources.find((one) => one.ref === 'posts_verified')!.heldBy = 'title';
    await h.meta.db.updateTable('adminium_public_scopes').set({ document: JSON.stringify(document) }).where('id', '=', scopeId).execute();
    // A server started since: it reads the key afresh.
    const again = await servePublic(h, keyId);
    try {
      const res = await guest(again, h).request('GET', `/records/${refs.talk}`, { session: mia });
      expect(res.statusCode, res.body).toBeGreaterThanOrEqual(400);
      expect(res.body).not.toContain('wheat');
    } finally {
      await again.close();
    }
  });
});
