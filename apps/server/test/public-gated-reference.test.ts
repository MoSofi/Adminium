// SPDX-License-Identifier: MIT
/**
 * A NEW ROW THAT NAMES A ROW ONLY HOLDERS SEE, through the public door, on
 * SQLite, Postgres and MySQL. Posts are open to the plans that cover their
 * space. A question under a person's own thread may name a post, and so may
 * the lines of a list they save: a post they do not hold is refused with the
 * answer one that does not exist gets, for one row, for a batch, for the rows
 * below a create and for a quote of it.
 */
import { validateManifest } from '@adminium/manifest';
import { membershipsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

/** How often the server worked out what somebody holds. */
const holding = vi.hoisted(() => ({ asked: 0 }));
vi.mock('../src/public-api/holds.js', async (original) => {
  const real = await original<typeof import('../src/public-api/holds.js')>();
  return {
    ...real,
    holdingOf: (...input: Parameters<typeof real.holdingOf>) => {
      holding.asked += 1;
      return real.holdingOf(...input);
    },
  };
});

const DAY = 86_400_000;
type Doc = Record<string, unknown>;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, ...more });
const fk = (ref: string, references: string, more: Doc = {}) => ({ ref, type: 'fk', references, ...more });
const COVER = { membership: { table: 'memberships', cover: { table: 'plan_spaces', plan: 'plan_id', column: 'space_id', row: 'space_id' } } };
const MINE = { table: 'customers', column: 'customer_id' };

function manifest(change?: (doc: Doc) => void): Doc {
  const doc = studio();
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.10';
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push(
    { ref: 'spaces', columns: [pk, text('name', 80)] },
    { ref: 'plan_spaces', columns: [pk, fk('plan_id', 'membership_plans'), fk('space_id', 'spaces')] },
    { ref: 'posts', columns: [pk, fk('space_id', 'spaces'), text('title', 120)] },
    { ref: 'threads', columns: [pk, fk('customer_id', 'customers'), text('title', 80)] },
    { ref: 'questions', columns: [pk, fk('thread_id', 'threads'), fk('post_id', 'posts', { nullable: true }), text('body', 200)] },
    { ref: 'saved_lists', columns: [pk, fk('customer_id', 'customers'), text('name', 80)] },
    { ref: 'saved_posts', columns: [pk, fk('list_id', 'saved_lists'), fk('post_id', 'posts')] },
    { ref: 'flags', columns: [pk, fk('customer_id', 'customers'), fk('post_id', 'posts'), text('retry', 64, { nullable: true, unique: true })] },
  );
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    { table: 'posts', methods: ['GET'], select: ['id', 'title'], level: 'verified', holds: COVER },
    { table: 'threads', methods: ['GET'], select: ['id', 'title'], level: 'verified', claimedBy: MINE },
    { table: 'questions', methods: ['GET', 'POST'], select: ['id', 'post_id', 'body'], writable: ['thread_id', 'post_id', 'body'], requires: ['body'], level: 'verified', visibleWith: { table: 'threads', via: 'thread_id' } },
    { table: 'saved_lists', methods: ['GET', 'POST'], select: ['id', 'name'], writable: ['name'], requires: ['name'], level: 'verified', claimedBy: MINE, dryRun: true, children: { saved_posts: { via: 'list_id', writable: ['post_id'], select: ['id'], max: 5 } } },
    { table: 'flags', name: 'plain', methods: ['POST'], select: ['id'], writable: ['post_id'], level: 'verified', claimedBy: MINE },
  ];
  change?.(doc);
  return doc;
}

const warned = (entry: Doc, change?: (doc: Doc) => void): string[] => {
  const out = validateManifest(manifest((doc) => {
    (doc['publicAccess'] as Doc[]).pop();
    (doc['publicAccess'] as Doc[]).push({ table: 'flags', methods: ['POST'], select: ['id'], writable: ['post_id'], level: 'verified', claimedBy: MINE, ...entry });
    change?.(doc);
  }));
  if (!out.ok) throw new Error(JSON.stringify(out.issues));
  return out.warnings.map((one) => one.message).filter((one) => one.includes('open only to people who hold something'));
};

describe('what the check warns of', () => {
  it('a plain create that names a row only holders see, and none that has it checked', () => {
    expect(warned({})).toEqual([expect.stringContaining('"flags.post_id" names a row of "posts"')]);
    // Checked: by its retry key's way, or held through the row itself.
    expect(warned({ clientKey: 'retry', writable: ['post_id', 'retry'] })).toEqual([]);
    expect(warned({ holds: { via: { column: 'post_id', table: 'posts' } } })).toEqual([]);
    // The same rows listed to anyone tell nobody anything.
    expect(warned({}, (doc) => (doc['publicAccess'] as Doc[]).push({ table: 'posts', name: 'open', methods: ['GET'], select: ['id'] }))).toEqual([]);
  });
});

describe.each(LEGS)('a new row names only a row its writer holds — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  /** Mia: the plan that covers both rooms. Noor: the first only. Ola: ended. */
  let mia: string;
  let noor: string;
  let ola: string;
  const yes = dialect === 'postgres' ? 'true' : '1';

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    const membersTable = tables.find((one) => one.name === 'memberships')!.id;
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com'), (3, 'Ola', 'ola@example.com')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Basic', 10.00, 'month', 1, null, ${yes}, null, null, null), (8, 'Plus', 30.00, 'month', 1, null, ${yes}, null, null, null)`);
    await h.rows(`insert into spaces (id, name) values (1, 'Commons'), (2, 'Plus room')`);
    await h.rows(`insert into plan_spaces (id, plan_id, space_id) values (1, 7, 1), (2, 8, 1), (3, 8, 2)`);
    await h.rows(`insert into posts (id, space_id, title) values (1, 1, 'Welcome'), (2, 2, 'Merger')`);
    await h.rows(`insert into threads (id, customer_id, title) values (1, 1, 'Mia'), (2, 2, 'Noor'), (3, 3, 'Ola')`);
    const repo = membershipsRepo(h.meta);
    for (const [customerKey, planKey, ended] of [['1', '8', false], ['2', '7', false], ['3', '8', true]] as const) {
      const made = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey, way: 'link', provider: null, mode: 'live', planKey, priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
      if (!made.ok) throw new Error('slot taken');
      await repo.move(made.membership.id, made.membership.version, ended ? { status: 'ended', paidThrough: Date.now() - DAY } : { paidThrough: Date.now() + 20 * DAY });
    }
    const keyId = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!;
    // A batch door is made on an Adminium, never by a released app: opened here on what the key was given.
    const { scopeId } = await h.meta.db.selectFrom('adminium_public_keys').select('scopeId').where('id', '=', keyId).executeTakeFirstOrThrow();
    const scope = await h.meta.db.selectFrom('adminium_public_scopes').select('document').where('id', '=', scopeId).executeTakeFirstOrThrow();
    const document = JSON.parse(scope.document) as { resources: { ref: string; actions: string[] }[] };
    document.resources.find((one) => one.ref === 'questions_verified')!.actions.push('batch');
    await h.meta.db.updateTable('adminium_public_scopes').set({ document: JSON.stringify(document) }).where('id', '=', scopeId).execute();
    shop = await servePublic(h, keyId);
    g = guest(shop, h);
    [mia, noor, ola] = [await g.signIn('mia@example.com'), await g.signIn('noor@example.com'), await g.signIn('ola@example.com')];
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  const send = async (path: string, payload: Doc, session: string) => {
    const res = await g.request('POST', path, { payload, session });
    return { status: res.statusCode, text: res.body };
  };
  const count = async (table: string) => Number(((await h.rows(`select count(*) as n from ${table}`)) as { n: unknown }[])[0]!.n);

  it.skipIf(!available)('one row under a parent', async () => {
    const ask = (thread: number, post: number | undefined, session: string) => send('/records/questions_verified', { values: { thread_id: thread, ...(post === undefined ? {} : { post_id: post }), body: 'Why?' } }, session);
    const none = await ask(2, 999, noor);
    expect(none.status, none.text).toBe(400);
    expect(await ask(2, 2, noor), 'a post of a room Noor does not hold').toEqual(none);
    expect(await ask(3, 1, ola), 'an ended member holds none').toEqual(none);
    expect(await count('questions')).toBe(0);
    expect((await ask(2, 1, noor)).status).toBe(201);
    expect((await ask(1, 2, mia)).status).toBe(201);
    // Naming none is asked nothing.
    expect((await ask(3, undefined, ola)).status).toBe(201);
  });

  it.skipIf(!available)('what somebody holds is worked out only where a create is checked', async () => {
    holding.asked = 0;
    const plain = await send('/records/flags_verified', { values: { post_id: 1 } }, noor);
    expect(plain.status, plain.text).toBe(201);
    expect(holding.asked).toBe(0);
    expect((await send('/records/questions_verified', { values: { thread_id: 2, post_id: 1, body: 'Why?' } }, noor)).status).toBe(201);
    expect(holding.asked).toBe(1);
  });

  it.skipIf(!available)('the rows of a batch, all or none', async () => {
    const before = await count('questions');
    const ask = (post: number, session: string) => send('/records/questions_verified/batch', { rows: [{ thread_id: 2, post_id: 1, body: 'One' }, { thread_id: 2, post_id: post, body: 'Two' }] }, session);
    const none = await ask(999, noor);
    expect(none.status, none.text).toBe(400);
    expect(await ask(2, noor)).toEqual(none);
    expect(await count('questions')).toBe(before);
    expect((await ask(1, noor)).status).toBeLessThan(300);
    expect(await count('questions')).toBe(before + 2);
  });

  it.skipIf(!available)('the rows below a create, and a quote of it', async () => {
    const save = (post: number, session: string, dryRun = false) => send(`/records/saved_lists_verified${dryRun ? '/dry-run' : ''}`, { values: { name: 'Later' }, children: { saved_posts: [{ values: { post_id: post } }] } }, session);
    for (const dry of [true, false]) {
      const none = await save(999, noor, dry);
      expect(none.status, none.text).toBeGreaterThanOrEqual(400);
      expect(none.status).toBeLessThan(500);
      expect(await save(2, noor, dry)).toEqual(none);
      expect(await save(1, ola, dry)).toEqual(none);
      expect(await count('saved_lists')).toBe(0);
    }
    for (const [post, session] of [[1, noor], [2, mia]] as const) {
      const kept = await save(post, session);
      expect(kept.status, kept.text).toBe(201);
    }
  });
});
