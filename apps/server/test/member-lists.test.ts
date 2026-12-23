// SPDX-License-Identifier: MIT
/**
 * A MEMBER'S LISTS, through the public door, on SQLite, Postgres and MySQL.
 *
 * A signed-in person filters, searches, sorts and counts the lists they read:
 * the posts of the spaces their plan covers, their own orders, the lines of
 * those orders. "Does a row match" is a read of that row, so every question is
 * asked here as each kind of reader — a member of the higher plan, one of the
 * lower, one whose membership ended, somebody signed in who never had one, and
 * a stranger — and each path that could tell of a row or a column the reader
 * may not see has its own test: the filter, the operators, the order, the
 * search, the count, the page's cursor, the lines read through a parent.
 *
 * What a reader may not read answers as what does not exist does: the same
 * empty page, the same count of nothing.
 */
import { validateManifest } from '@adminium/manifest';
import { membershipsRepo, overridesRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.13' }));

const DAY = 86_400_000;

type Doc = Record<string, unknown>;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, ...more });
const fk = (ref: string, references: string, more: Doc = {}) => ({ ref, type: 'fk', references, ...more });

function manifest(): Doc {
  const doc = studio();
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.13';
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push(
    { ref: 'spaces', columns: [pk, text('name', 80)] },
    { ref: 'plan_spaces', columns: [pk, fk('plan_id', 'membership_plans'), fk('space_id', 'spaces')] },
    {
      ref: 'posts',
      columns: [
        pk,
        fk('space_id', 'spaces'),
        text('title', 120),
        text('body', 1000),
        { ref: 'kind', type: 'enum', enum: ['talk', 'question', 'news'], default: 'talk' },
        { ref: 'score', type: 'int', default: 0 },
        { ref: 'posted_at', type: 'timestamptz' },
        { ref: 'hidden', type: 'bool', default: false },
        // The desk's word about a post, which no entry shows.
        text('desk_note', 200, { nullable: true }),
      ],
      indexes: [['space_id', 'posted_at']],
    },
    { ref: 'orders', columns: [pk, fk('customer_id', 'customers'), text('reference', 40), { ref: 'status', type: 'enum', enum: ['open', 'paid'], default: 'open' }, { ref: 'placed_on', type: 'date' }] },
    { ref: 'order_lines', columns: [pk, fk('order_id', 'orders'), text('item', 80), { ref: 'qty', type: 'int', default: 1 }] },
  );
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    {
      table: 'posts',
      methods: ['GET'],
      select: ['id', 'space_id', 'title', 'body', 'kind', 'score', 'posted_at'],
      level: 'verified',
      filters: [{ column: 'hidden', op: 'eq', value: false }],
      holds: { membership: { table: 'memberships', cover: { table: 'plan_spaces', plan: 'plan_id', column: 'space_id', row: 'space_id' } } },
      filterable: ['space_id', { column: 'kind', ops: ['eq', 'in'] }, 'score', { column: 'posted_at', ops: ['gte', 'lt'] }],
      searchable: ['title', 'body'],
      orderable: ['score', 'posted_at'],
      count: true,
      pagination: { defaultLimit: 3, maxLimit: 50, order: 'posted_at.desc' },
    },
    {
      table: 'orders',
      methods: ['GET'],
      select: ['id', 'reference', 'status', 'placed_on'],
      level: 'verified',
      claimedBy: { table: 'customers', column: 'customer_id' },
      filterable: ['status', 'placed_on'],
      searchable: ['reference'],
      orderable: ['placed_on'],
      count: true,
    },
    {
      table: 'order_lines',
      methods: ['GET'],
      select: ['id', 'order_id', 'item', 'qty'],
      level: 'verified',
      visibleWith: { table: 'orders', via: 'order_id' },
      filterable: ['order_id', 'qty'],
      searchable: ['item'],
      orderable: ['qty'],
      count: true,
    },
  ];
  return doc;
}

const POSTS = '/records/posts_verified';
const ORDERS = '/records/orders_verified';
const LINES = '/records/order_lines_verified';

describe.each(LEGS)("a member's lists — %s", (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  /** Mia: the higher plan. Noor: the lower. Ola: ended. Pia: signed in, never a member. */
  let mia: string;
  let noor: string;
  let ola: string;
  let pia: string;
  let olas: { id: string; version: number };
  const yes = dialect === 'postgres' ? 'true' : '1';
  const no = dialect === 'postgres' ? 'false' : '0';
  const at = (iso: string) => (dialect === 'mysql' ? `'${iso.replace('T', ' ').replace('Z', '')}'` : `'${iso}'`);

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, manifest());
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    const membersTable = tables.find((one) => one.name === 'memberships')!.id;
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com'), (3, 'Ola', 'ola@example.com'), (4, 'Pia', 'pia@example.com')`);
    await h.rows(
      `insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Basic', 10.00, 'month', 1, null, ${yes}, null, null, null), (8, 'Plus', 30.00, 'month', 1, null, ${yes}, null, null, null)`,
    );
    await h.rows(`insert into spaces (id, name) values (1, 'Commons'), (2, 'Plus room')`);
    await h.rows(`insert into plan_spaces (id, plan_id, space_id) values (1, 7, 1), (2, 8, 1), (3, 8, 2)`);
    const posts: [number, number, string, string, string, number, string, string, string][] = [
      [1, 1, 'Welcome', 'Say hello here', 'news', 5, '2026-05-01T10:00:00Z', no, 'fine'],
      [2, 1, 'Which bread', 'Rye or wheat', 'question', 9, '2026-05-02T10:00:00Z', no, 'fine'],
      [3, 1, 'Old thread', 'About wheat', 'talk', 1, '2026-05-03T10:00:00Z', no, 'watch'],
      // Hidden by the desk: nobody reads it.
      [4, 1, 'Zebra scandal', 'Names somebody', 'talk', 50, '2026-05-04T10:00:00Z', yes, 'reported'],
      // The Plus room's: the higher plan's alone.
      [5, 2, 'Merger plans', 'Secret wheat deal', 'news', 40, '2026-05-05T10:00:00Z', no, 'fine'],
      [6, 2, 'Plus question', 'Anyone in Oslo', 'question', 7, '2026-05-06T10:00:00Z', no, 'fine'],
    ];
    for (const [id, space, title, body, kind, score, when, hidden, note] of posts) {
      await h.rows(`insert into posts (id, space_id, title, body, kind, score, posted_at, hidden, desk_note) values (${String(id)}, ${String(space)}, '${title}', '${body}', '${kind}', ${String(score)}, ${at(when)}, ${hidden}, '${note}')`);
    }
    await h.rows(`insert into orders (id, customer_id, reference, status, placed_on) values (1, 1, 'M-lamp', 'open', '2026-04-01'), (2, 1, 'M-desk', 'paid', '2026-04-02'), (3, 2, 'N-ring', 'paid', '2026-04-03')`);
    await h.rows(`insert into order_lines (id, order_id, item, qty) values (1, 1, 'Lamp', 1), (2, 1, 'Bulb', 4), (3, 2, 'Desk', 1), (4, 3, 'Engagement ring', 9)`);

    const repo = membershipsRepo(h.meta);
    const start = async (customerKey: string, planKey: string) => {
      const made = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey, way: 'link', provider: null, mode: 'live', planKey, priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
      if (!made.ok) throw new Error('slot taken');
      return (await repo.move(made.membership.id, made.membership.version, { paidThrough: Date.now() + 20 * DAY }))!;
    };
    await start('1', '8');
    await start('2', '7');
    olas = await start('3', '8');
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    // The order lines at 60 because somebody said so, as an app made on this Adminium may: the usual number, named.
    const { scopeId } = await h.meta.db.selectFrom('adminium_public_keys').select('scopeId').where('id', '=', keys['customer']!).executeTakeFirstOrThrow();
    const scope = await h.meta.db.selectFrom('adminium_public_scopes').select('document').where('id', '=', scopeId).executeTakeFirstOrThrow();
    const document = JSON.parse(scope.document) as { resources: { ref: string; rate?: { max: number; windowMs: number; usual?: true } }[] };
    const lines = document.resources.find((one) => one.ref === 'order_lines_verified')!;
    expect(lines.rate).toEqual({ max: 60, windowMs: 60_000, usual: true });
    delete lines.rate!.usual;
    await h.meta.db.updateTable('adminium_public_scopes').set({ document: JSON.stringify(document) }).where('id', '=', scopeId).execute();
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
    noor = await g.signIn('noor@example.com');
    ola = await g.signIn('ola@example.com');
    pia = await g.signIn('pia@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  const eq = (column: string, value: unknown) => JSON.stringify({ column, op: 'eq', value });
  const ask = async (path: string, query: Record<string, string>, session?: string) => {
    const res = await g.request('GET', `${path}?${new URLSearchParams(query).toString()}`, session === undefined ? {} : { session });
    const body = res.json() as { data?: { id: number | string }[]; count?: { rows: number; atLeast: boolean }; cursor?: { next: string | null }; error?: { code: string; params?: Record<string, unknown> } };
    return { status: res.statusCode, ids: (body.data ?? []).map((row) => Number(row.id)), count: body.count, body, text: res.body };
  };
  const refused = async (path: string, query: Record<string, string>, session: string, parameter: string) => {
    const out = await ask(path, query, session);
    expect(out.status, `${JSON.stringify(query)}: ${out.text}`).toBe(400);
    expect(out.body.error).toMatchObject({ code: 'PUBLIC_QUERY_REFUSED', params: { parameter } });
  };

  it.skipIf(!available)('a member filters, searches, sorts and counts what they read', async () => {
    expect(await ask(POSTS, { limit: '10' }, mia)).toMatchObject({ status: 200, ids: [6, 5, 3, 2, 1], count: { rows: 5, atLeast: false } });
    expect(await ask(POSTS, { where: eq('space_id', 2) }, mia)).toMatchObject({ ids: [6, 5], count: { rows: 2, atLeast: false } });
    expect((await ask(POSTS, { where: JSON.stringify({ and: [{ column: 'kind', op: 'in', value: ['news', 'question'] }, { column: 'score', op: 'gte', value: 7 }] }), order: 'score.asc' }, mia)).ids).toEqual([6, 2, 5]);
    expect((await ask(POSTS, { where: JSON.stringify({ column: 'posted_at', op: 'gte', value: '2026-05-03T00:00:00Z' }), order: 'posted_at.asc' }, mia)).ids).toEqual([3, 5, 6]);
    expect(await ask(POSTS, { q: 'WHEAT', order: 'score.desc' }, mia)).toMatchObject({ ids: [5, 2, 3], count: { rows: 3, atLeast: false } });
  });

  it.skipIf(!available)('pages by cursor in the order asked, and counts on the first page alone', async () => {
    const first = await ask(POSTS, { order: 'score.desc', cursor: '' }, mia);
    expect(first).toMatchObject({ ids: [5, 2, 6], count: { rows: 5, atLeast: false } });
    const second = await ask(POSTS, { order: 'score.desc', cursor: first.body.cursor!.next! }, mia);
    expect(second.ids).toEqual([1, 3]);
    expect(second.count).toBeUndefined();
  });

  it.skipIf(!available)('a lower plan’s filter finds nothing in a space it does not hold, as in one that does not exist', async () => {
    const shut = await ask(POSTS, { where: eq('space_id', 2) }, noor);
    const none = await ask(POSTS, { where: eq('space_id', 999) }, noor);
    expect(shut).toMatchObject({ status: 200, ids: [], count: { rows: 0, atLeast: false } });
    expect(shut.text).toBe(none.text);
    // Beside a space it holds, and by a value only the other space's rows have.
    expect((await ask(POSTS, { where: JSON.stringify({ column: 'space_id', op: 'in', value: [1, 2] }), limit: '10' }, noor)).ids).toEqual([3, 2, 1]);
    expect(await ask(POSTS, { where: JSON.stringify({ column: 'score', op: 'gte', value: 10 }) }, noor)).toMatchObject({ ids: [], count: { rows: 0, atLeast: false } });
  });

  it.skipIf(!available)('a lower plan’s search, order and count say nothing of the other space', async () => {
    expect(await ask(POSTS, { q: 'merger' }, noor)).toMatchObject({ status: 200, ids: [], count: { rows: 0, atLeast: false } });
    expect(await ask(POSTS, { q: 'wheat' }, noor)).toMatchObject({ ids: [3, 2], count: { rows: 2, atLeast: false } });
    expect((await ask(POSTS, { order: 'score.desc', limit: '10' }, noor)).ids).toEqual([2, 1, 3]);
    expect((await ask(POSTS, {}, noor)).count).toEqual({ rows: 3, atLeast: false });
  });

  it.skipIf(!available)('a hidden post is found by no filter, search, order or count', async () => {
    for (const session of [mia, noor]) {
      expect(await ask(POSTS, { q: 'zebra' }, session)).toMatchObject({ status: 200, ids: [], count: { rows: 0, atLeast: false } });
      expect(await ask(POSTS, { where: eq('score', 50) }, session)).toMatchObject({ ids: [], count: { rows: 0, atLeast: false } });
      expect((await ask(POSTS, { order: 'score.desc', limit: '10' }, session)).ids).not.toContain(4);
    }
    // Hidden now: gone from the next question, and back when shown again.
    await h.rows(`update posts set hidden = ${yes} where id = 2`);
    expect(await ask(POSTS, { q: 'bread' }, noor)).toMatchObject({ ids: [], count: { rows: 0, atLeast: false } });
    await h.rows(`update posts set hidden = ${no} where id = 2`);
    expect((await ask(POSTS, { q: 'bread' }, noor)).ids).toEqual([2]);
  });

  it.skipIf(!available)('a cursor written by hand reaches no row the reader may not read', async () => {
    const forged = (values: unknown[]) => Buffer.from(JSON.stringify({ k: values }), 'utf8').toString('base64url');
    // Just past the hidden post and the other space's, by score: only the reader's own rows follow.
    expect((await ask(POSTS, { order: 'score.desc', cursor: forged([1000, 0]), limit: '10' }, noor)).ids).toEqual([2, 1, 3]);
    expect((await ask(POSTS, { order: 'score.asc', cursor: forged([9, 2]), limit: '10' }, noor)).ids).toEqual([]);
  });

  it.skipIf(!available)('asks only of the columns the entry names, with the operators they take', async () => {
    // Not shown, shown but not named, the entry's own condition, the reader's link.
    for (const column of ['desk_note', 'title', 'hidden', 'id', 'nothing']) await refused(POSTS, { where: eq(column, 'x') }, mia, 'where');
    await refused(ORDERS, { where: eq('customer_id', 2) }, mia, 'where');
    await refused(POSTS, { order: 'desk_note.asc' }, mia, 'order');
    await refused(POSTS, { order: 'score.asc,title.asc' }, mia, 'order');
    await refused(POSTS, { where: JSON.stringify({ column: 'posted_at', op: 'eq', value: '2026-05-01T10:00:00Z' }) }, mia, 'where');
    for (const op of ['like', 'ilike', 'neq', 'is_null', 'not_null', 'between']) await refused(POSTS, { where: JSON.stringify({ column: 'kind', op, value: 'news' }) }, mia, 'where');
    await refused(POSTS, { where: JSON.stringify({ or: [{ column: 'space_id', op: 'eq', value: 1 }, { column: 'space_id', op: 'eq', value: 2 }] }) }, noor, 'where');
    await refused(POSTS, { q: 'w' }, mia, 'q');
    await refused(POSTS, { offset: '1001' }, mia, 'offset');
    await refused(POSTS, { via: eq('space_id', 1) }, mia, 'via');
    // A search looks in the named columns alone: the desk's note holds "reported" and "watch".
    expect((await ask(POSTS, { q: 'watch' }, mia)).ids).toEqual([]);
  });

  it.skipIf(!available)('a person’s own rows: never another’s by filter, search, order or count', async () => {
    expect(await ask(ORDERS, {}, mia)).toMatchObject({ ids: [1, 2], count: { rows: 2, atLeast: false } });
    expect(await ask(ORDERS, { where: eq('status', 'paid') }, mia)).toMatchObject({ ids: [2], count: { rows: 1, atLeast: false } });
    expect(await ask(ORDERS, { q: 'ring' }, mia)).toMatchObject({ ids: [], count: { rows: 0, atLeast: false } });
    expect(await ask(ORDERS, { where: eq('placed_on', '2026-04-03') }, mia)).toMatchObject({ ids: [], count: { rows: 0, atLeast: false } });
    expect((await ask(ORDERS, { order: 'placed_on.desc' }, mia)).ids).toEqual([2, 1]);
    expect(await ask(ORDERS, {}, pia)).toMatchObject({ ids: [], count: { rows: 0, atLeast: false } });
  });

  it.skipIf(!available)('rows read through a parent: counted, filtered and searched within the parent’s', async () => {
    expect(await ask(LINES, { order: 'qty.desc' }, mia)).toMatchObject({ status: 200, ids: [2, 1, 3], count: { rows: 3, atLeast: false } });
    expect(await ask(LINES, { where: eq('order_id', 1) }, mia)).toMatchObject({ ids: [1, 2], count: { rows: 2, atLeast: false } });
    // Another person's order, by its number, its line's words and its quantity.
    const theirs = await ask(LINES, { where: eq('order_id', 3) }, mia);
    expect(theirs).toMatchObject({ status: 200, ids: [], count: { rows: 0, atLeast: false } });
    expect(theirs.text).toBe((await ask(LINES, { where: eq('order_id', 999) }, mia)).text);
    expect(await ask(LINES, { q: 'engagement' }, mia)).toMatchObject({ ids: [], count: { rows: 0, atLeast: false } });
    expect(await ask(LINES, { where: JSON.stringify({ column: 'qty', op: 'gte', value: 5 }) }, mia)).toMatchObject({ ids: [], count: { rows: 0, atLeast: false } });
    expect((await ask(LINES, { q: 'engagement' }, noor)).ids).toEqual([4]);
  });

  it.skipIf(!available)('answers a stranger, somebody who never joined and an ended member alike, whatever they ask', async () => {
    const questions: Record<string, string>[] = [{}, { where: eq('space_id', 2) }, { q: 'merger' }, { order: 'score.desc' }, { where: eq('desk_note', 'x') }, { q: 'w' }];
    const repo = membershipsRepo(h.meta);
    expect((await ask(POSTS, { q: 'merger' }, ola)).ids).toEqual([5]);
    const ended = await repo.move(olas.id, olas.version, { status: 'ended' });
    expect(ended).not.toBeNull();
    for (const query of questions) {
      const stranger = await ask(POSTS, query);
      expect(stranger.status, stranger.text).toBe(404);
      for (const session of [ola, pia]) {
        const out = await ask(POSTS, query, session);
        // Refused before the question is read: a wrong one is answered no differently.
        expect(out.status, `${JSON.stringify(query)}: ${out.text}`).toBe(403);
        expect(out.body.error?.code).toBe('PUBLIC_NOT_HOLDING');
        expect(out.count).toBeUndefined();
      }
    }
    for (const path of [ORDERS, LINES]) expect((await ask(path, { q: 'ring' })).status).toBe(404);
  });

  it.skipIf(!available)('tells the page what may be asked of a person’s own rows, and does not advertise a list held to members', async () => {
    const res = await g.request('GET', '/config');
    const refs = (res.json() as { data: { refs: Record<string, Doc> } }).data.refs;
    expect(refs['orders_verified']).toMatchObject({ searchable: ['reference'], orderable: ['placed_on'], shopper: { count: true } });
    expect(refs['posts_verified']).toBeUndefined();
  });

  it.skipIf(!available)('counts searches on their own counter, thirty a minute, by the person', async () => {
    const search = () => ask(POSTS, { q: 'hello' }, noor);
    let last = 200;
    for (let n = 0; n < 31 && last === 200; n += 1) last = (await search()).status;
    expect(last).toBe(429);
    expect((await ask(POSTS, {}, noor)).status).toBe(200);
    // Another browser of hers is the same person; somebody else is not.
    expect((await ask(POSTS, { q: 'hello' }, await g.signIn('noor@example.com'))).status).toBe(429);
    expect((await ask(POSTS, { q: 'hello' }, mia)).status).toBe(200);
  });

  // Last: it shuts the list for everybody.
  it.skipIf(!available)('is read 120 times a minute by a person, counted for them alone, and 60 by a stranger', async () => {
    const [one, two] = [await g.signIn('mia@example.com'), await g.signIn('mia@example.com')];
    const statuses: number[] = [];
    for (let i = 0; i < 121; i += 1) statuses.push((await ask(ORDERS, { limit: '1' }, one)).status);
    expect(statuses.slice(0, 120).every((status) => status === 200)).toBe(true);
    expect(statuses[120]).toBe(429);
    // Another list, and another session, are as before.
    expect((await ask(LINES, { limit: '1' }, one)).status).toBe(200);
    expect((await ask(ORDERS, { limit: '1' }, two)).status).toBe(200);
    // An author who says 60 means 60.
    const said: number[] = [];
    for (let i = 0; i < 61; i += 1) said.push((await ask(LINES, { limit: '1' }, two)).status);
    expect([said[59], said[60]]).toEqual([200, 429]);
    const stranger: number[] = [];
    for (let i = 0; i < 61; i += 1) stranger.push((await g.request('GET', ORDERS, { address: '203.0.113.60' })).statusCode);
    expect([stranger[59], stranger[60]]).toEqual([404, 429]);
  });

  it.skipIf(!available)('a column marked personal after the install answers no question', async () => {
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    await overridesRepo(h.meta).create({ connectionId: h.connectionId, op: 'column.pii', tableName: tables.find((one) => one.name === 'posts')!.id, columnName: 'body', value: { masked: true }, origin: 'user' } as never);
    shop.composed.app.log.level = 'silent';
    const hit = await ask(POSTS, { q: 'rye' }, mia);
    const miss = await ask(POSTS, { q: 'no such words' }, mia);
    expect(hit.ids).toEqual([]);
    expect(hit.text).toBe(miss.text);
  });
});
