// SPDX-License-Identifier: MIT
/**
 * SO MANY AN HOUR, SO MANY A DAY, FOR ONE SIGNED-IN PERSON (`perPerson`),
 * through the public door, on SQLite, Postgres and MySQL: a member's posts, the
 * comments under them, an order kept with a retry key, and a note anyone may
 * leave where only who is signed in is counted. Each way around the count has
 * its own test: a second sign-in, a second way to make the same rows, requests
 * sent together, a refused create used to spend another's count.
 */
import { validateManifest } from '@adminium/manifest';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.12' }));

type Doc = Record<string, unknown>;
const HOUR = 3_600_000;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, ...more });
const fk = (ref: string, references: string, more: Doc = {}) => ({ ref, type: 'fk', references, ...more });

function manifest(): Doc {
  const doc = studio();
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.12';
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push(
    { ref: 'posts', columns: [pk, fk('person_id', 'customers'), text('title', 40), { ref: 'kind', type: 'enum', enum: ['talk', 'news'], default: 'talk' }] },
    { ref: 'comments', columns: [pk, fk('post_id', 'posts'), text('body', 200)] },
    { ref: 'orders', columns: [pk, fk('customer_id', 'customers'), text('item', 40), { ref: 'state', type: 'enum', enum: ['open', 'paid'], default: 'open' }, text('client_key', 80, { nullable: true, unique: true })] },
    { ref: 'albums', columns: [pk, fk('person_id', 'customers'), text('name', 40)] },
    { ref: 'photos', columns: [pk, fk('album_id', 'albums'), text('caption', 40)] },
    { ref: 'notes', columns: [pk, fk('customer_id', 'customers', { nullable: true }), text('note', 200)] },
  );
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    { table: 'posts', methods: ['GET', 'POST'], select: ['id', 'title', 'kind'], writable: ['title', 'kind'], requires: ['title'], level: 'verified', claimedBy: { table: 'customers', column: 'person_id' }, perPerson: { hour: 2, day: 3 } },
    { table: 'comments', methods: ['GET', 'POST'], select: ['id', 'post_id', 'body'], writable: ['post_id', 'body'], requires: ['body'], level: 'verified', visibleWith: { table: 'posts', via: 'post_id' }, perPerson: { hour: 1 } },
    { table: 'orders', methods: ['GET', 'POST'], select: ['id', 'item', 'state'], writable: ['item', 'client_key'], requires: ['item'], defaults: { state: 'open' }, level: 'verified', claimedBy: { table: 'customers', column: 'customer_id' }, clientKey: 'client_key', dryRun: true, perPerson: { hour: 1 } },
    // The same posts made by another entry, and photos made below an album as well as one by one: neither says a number of its own.
    { table: 'posts', name: 'ask', methods: ['POST'], select: ['id', 'title'], writable: ['title'], requires: ['title'], level: 'verified', claimedBy: { table: 'customers', column: 'person_id' } },
    { table: 'albums', methods: ['GET', 'POST'], select: ['id', 'name'], writable: ['name'], requires: ['name'], level: 'verified', claimedBy: { table: 'customers', column: 'person_id' }, dryRun: true, children: { photos: { via: 'album_id', writable: ['caption'], select: ['id'], max: 5 } } },
    { table: 'photos', methods: ['GET', 'POST'], select: ['id', 'caption'], writable: ['album_id', 'caption'], requires: ['caption'], level: 'verified', visibleWith: { table: 'albums', via: 'album_id' }, perPerson: { hour: 3 } },
    { table: 'notes', methods: ['POST'], select: ['id', 'note'], writable: ['note'], requires: ['note'], level: 'verified', claimedBy: { table: 'customers', column: 'customer_id', optional: true }, humanCheck: true, anonymous: { perIpHour: 2 }, perPerson: { hour: 1 } },
  ];
  return doc;
}

describe.each(LEGS)('one person’s creates — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, manifest());
    await mailReady(h.meta);
    const people = ['mia', 'noor', 'ola', 'pia', 'raj', 'sam', 'tess', 'zoe', 'uma', 'vic'];
    for (const [i, name] of people.entries()) await h.rows(`insert into customers (id, name, email) values (${String(i + 1)}, '${name}', '${name}@example.com')`);
    const keyId = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!;
    // The other way to make posts takes several at once, as an entry made on this Adminium may.
    const { scopeId } = await h.meta.db.selectFrom('adminium_public_keys').select('scopeId').where('id', '=', keyId).executeTakeFirstOrThrow();
    const scope = await h.meta.db.selectFrom('adminium_public_scopes').select('document').where('id', '=', scopeId).executeTakeFirstOrThrow();
    const document = JSON.parse(scope.document) as { resources: { ref: string; actions: string[] }[] };
    document.resources.find((one) => one.ref === 'posts_verified_2')!.actions.push('batch');
    await h.meta.db.updateTable('adminium_public_scopes').set({ document: JSON.stringify(document) }).where('id', '=', scopeId).execute();
    shop = await servePublic(h, keyId);
    g = guest(shop, h);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  const make = async (ref: string, values: Doc, session?: string, more: { proof?: 'write'; address?: string } = {}) => {
    const res = await g.request('POST', `/records/${ref}`, { payload: { values }, ...(session === undefined ? {} : { session }), ...(more.proof === undefined ? {} : { proof: more.proof }), ...(more.address === undefined ? {} : { address: more.address }) });
    const body = res.json() as { data?: { id: number | string }; replayed?: boolean; error?: { code: string; params?: Doc } };
    return { status: res.statusCode, id: Number(body.data?.id), replayed: body.replayed, error: body.error, text: res.body };
  };
  const post = (session: string, title = 'Hello') => make('posts_verified', { title }, session);
  const over = (per: 'hour' | 'day') => ({ status: 409, error: { code: 'PUBLIC_LIMIT_REACHED', params: { per } } });
  /** Everything counted so far, made this much older. */
  const older = (by: number) => h.meta.db.updateTable('adminium_public_challenges').set((eb) => ({ createdAt: eb('createdAt', '-', by) })).where('purpose', '=', 'person-create').execute();

  it.skipIf(!available)('stops at the hour, then at the day, and starts again when they have passed', async () => {
    const mia = await g.signIn('mia@example.com');
    expect((await post(mia)).status).toBe(201);
    expect((await post(mia)).status).toBe(201);
    expect(await post(mia)).toMatchObject(over('hour'));
    await older(HOUR + 60_000);
    expect((await post(mia)).status).toBe(201);
    // Three today: the day is said, though the hour has room.
    expect(await post(mia)).toMatchObject(over('day'));
    await older(24 * HOUR);
    expect((await post(mia)).status).toBe(201);
  });

  it.skipIf(!available)('belongs to the person: a second sign-in shares it, another member has their own', async () => {
    const [one, two, other] = [await g.signIn('noor@example.com'), await g.signIn('noor@example.com'), await g.signIn('ola@example.com')];
    expect((await post(one)).status).toBe(201);
    expect((await post(two)).status).toBe(201);
    expect(await post(one)).toMatchObject(over('hour'));
    expect(await post(two)).toMatchObject(over('hour'));
    expect((await post(other)).status).toBe(201);
  });

  it.skipIf(!available)('requests sent together never pass it', async () => {
    const pia = await g.signIn('pia@example.com');
    const all = await Promise.all(Array.from({ length: 6 }, (_, i) => post(pia, `Together ${String(i)}`)));
    expect(all.filter((one) => one.status === 201).length).toBeLessThanOrEqual(2);
    expect(await h.rows(`select id from posts where person_id = 4`)).toHaveLength(all.filter((one) => one.status === 201).length);
  });

  it.skipIf(!available)('a refused create counts nothing', async () => {
    const raj = await g.signIn('raj@example.com');
    for (let i = 0; i < 3; i += 1) {
      expect((await make('posts_verified', { kind: 'talk' }, raj)).status).toBe(400);
      // Refused by the database, once the count was taken: given back. SQLite keeps no list of an enum's values.
      if (dialect !== 'sqlite') expect((await make('posts_verified', { title: 'Fine', kind: 'nothing-like-it' }, raj)).status).toBe(400);
    }
    expect((await post(raj)).status).toBe(201);
    expect((await post(raj)).status).toBe(201);
    expect(await post(raj)).toMatchObject(over('hour'));
  });

  it.skipIf(!available)('counts rows made under a parent, and another’s parent spends nothing', async () => {
    const [sam, tess] = [await g.signIn('sam@example.com'), await g.signIn('tess@example.com')];
    const mine = await post(sam);
    expect(mine.status, mine.text).toBe(201);
    // Not theirs to comment under: refused, and not counted.
    expect((await make('comments_verified', { post_id: mine.id, body: 'Hi' }, tess)).status).toBe(400);
    const own = await post(tess);
    expect((await make('comments_verified', { post_id: own.id, body: 'Hi' }, tess)).status).toBe(201);
    expect(await make('comments_verified', { post_id: own.id, body: 'Again' }, tess)).toMatchObject(over('hour'));
    expect((await make('comments_verified', { post_id: mine.id, body: 'Hi' }, sam)).status).toBe(201);
  });

  it.skipIf(!available)('a quote and a retry count nothing, on a create with a retry key', async () => {
    const mia = await g.signIn('mia@example.com');
    const key = 'order-one-of-the-day-0001';
    for (let i = 0; i < 3; i += 1) expect((await make('orders_verified/dry-run', { item: 'Lamp' }, mia)).status).toBe(200);
    expect((await make('orders_verified', {}, mia)).status).toBe(400);
    const made = await make('orders_verified', { item: 'Lamp', client_key: key }, mia);
    expect(made.status, made.text).toBe(201);
    expect(await make('orders_verified', { item: 'Lamp', client_key: key }, mia)).toMatchObject({ status: 200, replayed: true });
    expect(await make('orders_verified', { item: 'Desk', client_key: 'order-two-of-the-day-0002' }, mia)).toMatchObject(over('hour'));
  });

  it.skipIf(!available)('where a sign-in is optional, it counts who is signed in and the stranger’s caps count who is not', async () => {
    const ola = await g.signIn('ola@example.com');
    const address = '203.0.113.77';
    expect((await make('notes_verified', { note: 'Mine' }, ola, { address, proof: 'write' })).status).toBe(201);
    expect(await make('notes_verified', { note: 'Mine too' }, ola, { address, proof: 'write' })).toMatchObject(over('hour'));
    for (let i = 0; i < 2; i += 1) {
      const res = await make('notes_verified', { note: 'A stranger’s' }, undefined, { address, proof: 'write' });
      expect(res.status, res.text).toBe(201);
    }
    const stranger = await make('notes_verified', { note: 'A stranger’s' }, undefined, { address, proof: 'write' });
    expect(stranger).toMatchObject({ status: 409, error: { code: 'PUBLIC_LIMIT_REACHED' } });
    expect(stranger.error?.params).toBeUndefined();
  });

  it.skipIf(!available)('counts what another entry makes of the same table, and the rows below a create', async () => {
    const zoe = await g.signIn('zoe@example.com');
    const asked = await make('posts_verified_2', { title: 'By the other door' }, zoe);
    expect(asked.status, asked.text).toBe(201);
    expect((await post(zoe)).status).toBe(201);
    expect(await make('posts_verified_2', { title: 'Once more' }, zoe)).toMatchObject(over('hour'));
    expect(await post(zoe)).toMatchObject(over('hour'));
    const album = async (photos: number, dry = '') => {
      const res = await g.request('POST', `/records/albums_verified${dry}`, { payload: { values: { name: 'Summer' }, children: { photos: Array.from({ length: photos }, (_, n) => ({ values: { caption: `No. ${String(n)}` } })) } }, session: zoe });
      return { status: res.statusCode, id: Number((res.json() as { data?: { id: number } }).data?.id), text: res.body, error: (res.json() as { error?: Doc }).error };
    };
    // A quote makes none; more than the hour holds is refused whole.
    expect((await album(3, '/dry-run')).status).toBe(200);
    expect(await album(4)).toMatchObject(over('hour'));
    const kept = await album(2);
    expect(kept.status, kept.text).toBe(201);
    expect(await album(2)).toMatchObject(over('hour'));
    expect((await make('photos_verified', { album_id: kept.id, caption: 'The third' }, zoe)).status).toBe(201);
    expect(await make('photos_verified', { album_id: kept.id, caption: 'A fourth' }, zoe)).toMatchObject(over('hour'));
    // An album itself is not limited.
    expect((await album(0)).status).toBe(201);
    expect(await h.rows('select id from photos')).toHaveLength(3);
  });

  it.skipIf(!available)('counts each row of a batch, all or none', async () => {
    const vic = await g.signIn('vic@example.com');
    const several = async (rows: Doc[]) => {
      const res = await g.request('POST', '/records/posts_verified_2/batch', { payload: { rows }, session: vic });
      return { status: res.statusCode, error: (res.json() as { error?: Doc }).error, text: res.body };
    };
    expect(await several([{ title: 'a' }, { title: 'b' }, { title: 'c' }])).toMatchObject(over('hour'));
    // Refused by the database: the count goes back.
    if (dialect !== 'sqlite') expect((await several([{ title: 'a' }, { title: 'x'.repeat(400) }])).status).toBe(400);
    const both = await several([{ title: 'a' }, { title: 'b' }]);
    expect(both.status, both.text).toBeLessThan(300);
    expect(await post(vic)).toMatchObject(over('hour'));
    expect(await h.rows(`select id from posts where person_id = 10`)).toHaveLength(2);
  });

  it.skipIf(!available)('a row that stands is counted, whatever fails after it', async () => {
    const uma = await g.signIn('uma@example.com');
    // The log refuses the line of the create, once the row is written.
    await sql`create trigger no_line before insert on adminium_audit_log when new.action = 'public.record.create' begin select raise(abort, 'full'); end`.execute(h.meta.db);
    try {
      expect((await post(uma, 'One')).status).toBe(503);
      expect((await make('orders_verified', { item: 'Lamp', client_key: 'order-of-uma-0000000001' }, uma)).status).toBe(503);
    } finally {
      await sql`drop trigger no_line`.execute(h.meta.db);
    }
    expect(await h.rows(`select title from posts where person_id = 9`)).toHaveLength(1);
    expect(await h.rows(`select item from orders where customer_id = 9`)).toHaveLength(1);
    expect((await post(uma, 'Two')).status).toBe(201);
    expect(await post(uma, 'Three')).toMatchObject(over('hour'));
    expect(await make('orders_verified', { item: 'Desk', client_key: 'order-of-uma-0000000002' }, uma)).toMatchObject(over('hour'));
  });

  it.skipIf(!available)('keeps no name of who was counted', async () => {
    const marks = await h.meta.db.selectFrom('adminium_public_challenges').select(['subject', 'sessionId']).where('purpose', '=', 'person-create').execute();
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) expect(mark).toEqual({ subject: expect.stringMatching(/^person:[0-9a-f]{64}$/), sessionId: null });
  });
});
