// SPDX-License-Identifier: MIT
/**
 * "DELETE MY DETAILS", WITH A CHOICE (`forget.choices`), over a whole server on
 * SQLite, Postgres and MySQL: people who post and comment, leaving with their
 * words or without them.
 *
 * What is proved: nothing is changed without an answer; each answer does what
 * it names, to the rows of the person who left and to nobody else's; a locked
 * row is taken back too; what the rows feed is right the moment the delete
 * answers (a post's comments, a space's posts, a card that follows its
 * admission); the pictures are deleted; a table that fails leaves everything as
 * it was; and somebody with thousands of rows is done all the same.
 */
import { filesRepo, manifestsRepo, membershipsRepo, newId, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { forgetChoicesApp } from '../../../packages/manifest/test/forget-choices-fixture.js';
import { AT_ONCE } from '../src/privacy/forget-choice.js';
import { LET_GO_AFTER_MS, LET_GO_JOB } from '../src/privacy/let-go.js';
import { NO_SECRETS } from '../src/privacy/sources.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.12' }));
/** `during`: run once, right after the delete stands; `stopped`: the server ends there, and lets go of nothing. The job is the real one. */
const seam = vi.hoisted(() => ({ during: null as (() => Promise<void>) | null, stopped: false }));
vi.mock('../src/privacy/let-go.js', async (original) => {
  const real = await original<typeof import('../src/privacy/let-go.js')>();
  return {
    ...real,
    letGoOf: async (...input: Parameters<typeof real.letGoOf>) => {
      const { during } = seam;
      seam.during = null;
      await during?.();
      if (!seam.stopped) await real.letGoOf(...input);
    },
  };
});

const AT = '2026-12-01 10:00:00';

describe.each(LEGS)('delete my details, with a choice — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  const files: Record<string, string> = {};
  const PEOPLE = ['mia', 'noor', 'ola', 'pia', 'wil', 'eve', 'ann', 'ben', 'cat'];
  const n = (value: unknown): number => Number(value);
  const yes = (value: unknown): boolean => value === true || value === 1 || value === '1';
  const one = async (sql: string) => (await h.rows(sql))[0]!;
  const leave = (session: string, payload?: Record<string, unknown>) => g.request('DELETE', '/account', { session, ...(payload === undefined ? {} : { payload }) });
  /** Every row of the four tables, as text: what "nothing was changed" is held against. */
  const all = async () => JSON.stringify([await h.rows('select * from customers order by id'), await h.rows('select * from posts order by id'), await h.rows('select * from comments order by id'), await h.rows('select * from admissions order by id')]);
  /** While `work` runs, a trigger refuses every update of a table: it stands for whatever a database may refuse. */
  const refusing = async (table: string, work: () => Promise<void>) => {
    const refuse = {
      sqlite: [`create trigger refuse before update on ${table} begin select raise(abort, 'no'); end`],
      postgres: [`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'no'; end $$`, `create trigger refuse before update on ${table} for each row execute function refuse()`],
      mysql: [`create trigger refuse before update on ${table} for each row signal sqlstate '45000' set message_text = 'no'`],
    }[dialect];
    for (const sql of refuse) await h.rows(sql);
    await work();
    await h.rows(dialect === 'postgres' ? `drop trigger refuse on ${table}` : 'drop trigger refuse');
    if (dialect === 'postgres') await h.rows('drop function refuse()');
  };
  /** The totals, worked out from the rows, against the ones kept. */
  const totalsHold = async () => {
    for (const post of await h.rows('select id, comment_count from posts where id < 1000')) {
      expect(n(post['comment_count']), `comments of post ${String(post['id'])}`).toBe(n((await one(`select count(*) as n from comments where post_id = ${String(post['id'])} and state = 'shown'`))['n']));
    }
    for (const space of await h.rows('select id, post_count from spaces')) {
      expect(n(space['post_count']), `posts of space ${String(space['id'])}`).toBe(n((await one(`select count(*) as n from posts where space_id = ${String(space['id'])} and state = 'shown'`))['n']));
    }
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, forgetChoicesApp());
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email, about) values ${PEOPLE.map((name, i) => `(${String(i + 1)}, '${name}', '${name}@example.com', 'Bakes')`).join(', ')}`);
    await h.rows(`insert into spaces (id, name, post_count) values (1, 'Commons', 4), (2, 'Plus room', 1)`);
    for (const [name, post] of [['mia', 1], ['noor', 2], ['taken', 3]] as const) {
      const id = newId('file');
      // One whose bytes cannot be removed (no key to find them by): in the bin, whose sweep tries again.
      const made = await filesRepo(h.meta).create({ id, ...(name === 'mia' ? { storageKey: 'no key at all' } : {}), filename: `${name}.png`, mime: 'image/png', sizeBytes: 5, sha256: '0'.repeat(64), kind: 'upload', attachedAt: Date.now(), entity: { connectionId: h.connectionId, table: 'posts', pk: { id: post }, label: String(post) } });
      files[name] = made.id;
    }
    // Mia: an open post, a hidden (locked) one and one naming a file that is another row's. Noor: a post with a picture.
    await h.rows(
      `insert into posts (id, space_id, author_id, title, body, picture, state, posted_at, comment_count) values
        (1, 1, 1, 'Bread', 'Wheat and water', '${files['mia']!}', 'shown', '${AT}', 3), (2, 1, 2, 'Soup', 'Leek', '${files['noor']!}', 'shown', '${AT}', 1),
        (3, 2, 3, 'Tea', null, '${files['taken']!}', 'shown', '${AT}', 0), (4, 1, 1, 'Rude', 'Very', '${files['taken']!}', 'hidden', '${AT}', 0),
        (5, 1, 3, 'Jam', 'Plum', null, 'shown', '${AT}', 0), (6, 1, 5, 'Salt', 'Sea', null, 'shown', '${AT}', 0)`,
    );
    await h.rows(`insert into comments (id, post_id, author_id, body, state) values (1, 1, 1, 'Mine', 'shown'), (2, 1, 2, 'Nice', 'shown'), (3, 1, 3, 'Good', 'shown'), (4, 2, 1, 'Try dill', 'shown'), (5, 2, 1, 'Spam', 'hidden')`);
    await h.rows(`insert into admissions (id, person_id, state) values (1, 1, 'active'), (2, 2, 'active'), (3, 3, 'paused')`);
    await h.rows(`insert into cards (id, admission_id, admission_state) values (1, 1, 'active'), (2, 2, 'active')`);
    shop = await servePublic(h, (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!);
    g = guest(shop, h);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  it.skipIf(!available)('the config lists the answers, and says nothing of the tables', async () => {
    const config = (await g.request('GET', '/config')).json() as { data?: { claim: Record<string, unknown> }; claim?: Record<string, unknown> };
    const claim = (config.data ?? config).claim as Record<string, unknown>;
    expect(claim['forgetChoices']).toEqual(['remove', 'keep']);
    expect(JSON.stringify(config)).not.toMatch(/taken_back|author_id|admissions/);
  });

  it.skipIf(!available)('changes nothing without an answer, or with one that is none', async () => {
    const before = await all();
    const session = await g.signIn('mia@example.com');
    for (const payload of [undefined, {}, { choice: 'all' }, { choice: 'constructor' }, { choice: '__proto__' }]) {
      const res = await leave(session, payload);
      expect(res.statusCode, res.body).toBe(400);
      expect((res.json() as { error: unknown }).error).toMatchObject({ code: 'PUBLIC_FORGET_CHOICE', params: { choices: ['remove', 'keep'] } });
    }
    expect((await leave(session, { choice: 'remove', posts: 'keep' })).statusCode).toBe(400);
    expect(await all()).toBe(before);
    // Nobody signed in chooses nothing.
    expect((await g.request('DELETE', '/account', { payload: { choice: 'remove' } })).statusCode).toBe(404);
  });

  it.skipIf(!available)('a table that fails leaves everything as it was, and the person signed in', async () => {
    const before = await all();
    const session = await g.signIn('mia@example.com');
    // Comments are written after posts.
    await refusing('comments', async () => {
      const res = await leave(session, { choice: 'remove' });
      expect(res.statusCode, res.body).toBeGreaterThanOrEqual(400);
    });
    expect(await all()).toBe(before);
    expect(await filesRepo(h.meta).findById(files['mia']!)).toMatchObject({ deletedAt: null });
    // Still signed in, and still herself.
    expect((await g.request('GET', '/records/customers_claimed', { session })).statusCode).toBe(200);
  });

  it.skipIf(!available)('"remove" takes the words and the pictures, of a locked row too, and leaves the totals right', async () => {
    const others = async () => JSON.stringify([await h.rows('select id, title, body, picture, state, author_id from posts where author_id <> 1 order by id'), await h.rows('select * from comments where author_id <> 1 order by id'), await h.rows('select * from customers where id <> 1 order by id'), await h.rows('select * from admissions where id <> 1 order by id')]);
    const before = await others();
    const session = await g.signIn('mia@example.com');
    const res = await leave(session, { choice: 'remove' });
    expect(res.statusCode, res.body).toBe(200);
    for (const post of await h.rows('select * from posts where author_id = 1')) expect(post).toMatchObject({ title: '', body: null, picture: null, state: 'taken_back' });
    expect(await h.rows('select body, state from comments where author_id = 1 order by id')).toEqual([1, 4, 5].map(() => ({ body: '', state: 'taken_back' })));
    const her = await one('select * from customers where id = 1');
    expect(her).toMatchObject({ name: null, email: null, about: null });
    expect(yes(her['listed'])).toBe(false);
    expect(her['forgotten_at']).not.toBeNull();
    // Her admission left with her, and the card that follows it.
    expect(await one('select state from admissions where id = 1')).toEqual({ state: 'left' });
    expect(await one('select admission_state from cards where id = 1')).toEqual({ admission_state: 'left' });
    expect(await one('select admission_state from cards where id = 2')).toEqual({ admission_state: 'active' });
    await totalsHold();
    expect(n((await one('select comment_count from posts where id = 1'))['comment_count'])).toBe(2);
    expect(await others()).toBe(before);
    // Her picture is out of reach; the one that is another row's, which her post only named, stays.
    expect((await filesRepo(h.meta).findById(files['mia']!))!.deletedAt).not.toBeNull();
    expect(await filesRepo(h.meta).findById(files['taken']!)).toMatchObject({ deletedAt: null });
    expect(await filesRepo(h.meta).findById(files['noor']!)).toMatchObject({ deletedAt: null });
    // The session is over: a second delete has nobody to delete.
    expect((await leave(session, { choice: 'remove' })).statusCode).toBe(404);
  });

  it.skipIf(!available)('"keep" leaves the words, and nothing that says whose they were', async () => {
    const res = await leave(await g.signIn('noor@example.com'), { choice: 'keep' });
    expect(res.statusCode, res.body).toBe(200);
    expect(await one('select title, body, picture, state, author_id from posts where id = 2')).toEqual({ title: 'Soup', body: 'Leek', picture: null, state: 'shown', author_id: null });
    expect(await one('select body, state from comments where id = 2')).toEqual({ body: 'Nice', state: 'shown' });
    expect(await one('select state from admissions where id = 2')).toEqual({ state: 'left' });
    expect(await filesRepo(h.meta).findById(files['noor']!)).toBeNull();
    await totalsHold();
  });

  it.skipIf(!available)('somebody with nothing here leaves all the same', async () => {
    expect((await leave(await g.signIn('pia@example.com'), { choice: 'remove' })).statusCode).toBe(200);
  });

  it.skipIf(!available)('somebody with thousands of comments is done, totals and all', async () => {
    const rows = AT_ONCE + 700;
    for (let from = 0; from < rows; from += 400) {
      await h.rows(`insert into comments (id, post_id, author_id, body) values ${Array.from({ length: Math.min(400, rows - from) }, (_, i) => `(${String(10_000 + from + i)}, ${String(2 + ((from + i) % 2) * 3)}, 5, 'Hm')`).join(', ')}`);
    }
    await h.rows(`update posts set comment_count = (select count(*) from comments where post_id = posts.id and state = 'shown')`);
    const picture = (await filesRepo(h.meta).create({ filename: 'wil.png', mime: 'image/png', sizeBytes: 5, sha256: '0'.repeat(64), kind: 'upload', attachedAt: Date.now(), entity: { connectionId: h.connectionId, table: 'posts', pk: { id: 6 }, label: '6' } })).id;
    await h.rows(`update posts set picture = '${picture}' where id = 6`);
    const session = await g.signIn('wil@example.com');
    // His own row refuses, after the first parts were written: he is still there, and what those parts let go of is gone all the same.
    await refusing('customers', async () => {
      expect((await leave(session, { choice: 'remove' })).statusCode).toBeGreaterThanOrEqual(400);
    });
    expect(await one('select name from customers where id = 5')).toEqual({ name: 'wil' });
    expect(await one('select body, picture from posts where id = 6')).toEqual({ body: null, picture: null });
    expect(await filesRepo(h.meta).findById(picture)).toBeNull();
    // Asked again, it goes on from there.
    const res = await leave(session, { choice: 'remove' });
    expect(res.statusCode, res.body).toBe(200);
    expect(n((await one(`select count(*) as n from comments where author_id = 5 and (body <> '' or state <> 'taken_back')`))['n'])).toBe(0);
    expect(await one('select name, email from customers where id = 5')).toEqual({ name: null, email: null });
    await totalsHold();
  }, 120_000);

  /** A picture of a post, attached to it. */
  const pictureOf = async (post: number) => (await filesRepo(h.meta).create({ filename: `${String(post)}.png`, mime: 'image/png', sizeBytes: 5, sha256: '0'.repeat(64), kind: 'upload', attachedAt: Date.now(), entity: { connectionId: h.connectionId, table: 'posts', pk: { id: post }, label: String(post) } })).id;
  /** The jobs a delete wrote down, as the worker runs them once they are due. */
  const later = async () => {
    const jobs = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', LET_GO_JOB).where('status', '=', 'pending').execute();
    const handler = shop.composed.jobs.registry.get(LET_GO_JOB)!;
    for (const job of jobs) {
      expect(Number(job.runAt) - Number(job.createdAt)).toBeGreaterThanOrEqual(LET_GO_AFTER_MS - 1_000);
      await handler.handler(handler.schema.parse(typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as never, {} as never);
    }
    await h.meta.db.deleteFrom('adminium_jobs').where('kind', '=', LET_GO_JOB).execute();
    return jobs.length;
  };

  it.skipIf(!available)('a second browser of theirs is signed out the moment the delete stands, and what it still wrote goes too', async () => {
    const [here, there] = [await g.signIn('ann@example.com'), await g.signIn('ann@example.com')];
    const picture = await pictureOf(21);
    await h.rows(`insert into posts (id, space_id, author_id, title, state, posted_at) values (20, 1, 7, 'Before', 'shown', '${AT}')`);
    let asked = 0;
    seam.during = async () => {
      asked = (await g.request('GET', '/records/customers_claimed', { session: there })).statusCode;
      // Written by a request that was let in before the delete stood.
      await h.rows(`insert into posts (id, space_id, author_id, title, picture, state, posted_at) values (21, 1, 7, 'Late', '${picture}', 'shown', '${AT}')`);
    };
    const res = await leave(here, { choice: 'remove' });
    expect(res.statusCode, res.body).toBe(200);
    expect(asked).toBeGreaterThanOrEqual(400);
    expect(await h.rows('select title, picture, state from posts where author_id = 7 order by id')).toEqual([20, 21].map(() => ({ title: '', picture: null, state: 'taken_back' })));
    expect(await filesRepo(h.meta).findById(picture)).toBeNull();
    await h.rows(`update spaces set post_count = (select count(*) from posts where space_id = spaces.id and state = 'shown')`);
    await later();
  });

  it.skipIf(!available)('lets go of the files later, when the server stopped right after the delete stood', async () => {
    await later();
    const picture = await pictureOf(30);
    await h.rows(`insert into posts (id, space_id, author_id, title, picture, state, posted_at) values (30, 1, 8, 'Cake', '${picture}', 'shown', '${AT}')`);
    seam.stopped = true;
    expect((await leave(await g.signIn('ben@example.com'), { choice: 'remove' })).statusCode).toBe(200);
    seam.stopped = false;
    expect(await one('select picture from posts where id = 30')).toEqual({ picture: null });
    expect(await filesRepo(h.meta).findById(picture)).toMatchObject({ deletedAt: null });
    expect(await later()).toBeGreaterThan(0);
    expect(await filesRepo(h.meta).findById(picture)).toBeNull();
  });

  it.skipIf(!available)('lets go of nothing later, when the delete was refused', async () => {
    const picture = await pictureOf(40);
    await h.rows(`insert into posts (id, space_id, author_id, title, picture, state, posted_at) values (40, 1, 9, 'Pie', '${picture}', 'shown', '${AT}')`);
    const session = await g.signIn('cat@example.com');
    await refusing('customers', async () => {
      expect((await leave(session, { choice: 'remove' })).statusCode).toBeGreaterThanOrEqual(400);
    });
    expect(await later()).toBeGreaterThan(0);
    expect(await filesRepo(h.meta).findById(picture)).toMatchObject({ deletedAt: null });
    expect(await one('select title, picture from posts where id = 40')).toEqual({ title: 'Pie', picture });
  });

  it.skipIf(!available)('is refused, with nothing changed, on a table the law has come to keep', async () => {
    // The app's file as installed now says the law keeps the comments: the choice made before that changes none.
    const entry = (await manifestsRepo(h.meta, NO_SECRETS).list('app')).find((row) => row.row.manifestKey === 'studio')!;
    const document = structuredClone(entry.document) as { requiredSchema: { tables: Record<string, unknown>[] } };
    document.requiredSchema.tables.find((table) => table['ref'] === 'comments')!['keep'] = { law: 'tax' };
    await h.meta.db.updateTable('adminium_manifests').set({ manifest: JSON.stringify(document) } as never).where('id', '=', entry.row.id).execute();
    // Somebody else pays for her membership: a delete that is refused does not end it.
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    const held = await membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable: tables.find((table) => table.name === 'memberships')!.id, customerKey: '6', payerKey: '3', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!held.ok) throw new Error('slot taken');
    const before = await all();
    const res = await leave(await g.signIn('eve@example.com'), { choice: 'remove' });
    expect(res.statusCode, res.body).toBe(409);
    expect((res.json() as { error: { code: string } }).error.code).toBe('PUBLIC_WRITE_REFUSED');
    expect(await all()).toBe(before);
    expect(await membershipsRepo(h.meta).get(held.membership.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
  });
});
