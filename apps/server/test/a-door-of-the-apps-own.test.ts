// SPDX-License-Identifier: MIT
/**
 * A SCHOOL'S OPEN DOOR, built from words an app already has, on SQLite,
 * Postgres and MySQL, each step as the person themself through the public API.
 *
 *  - Somebody makes an account with an address. Until the first visit that the
 *    emailed link opened says so, the row counts as waiting, and a record
 *    class of the app removes it a week later; nobody else's row goes.
 *  - Who buys is an adult: a yes/no the app keeps about its people holds the
 *    purchase itself (`linkable`), so a call past the page is refused too.
 *  - An offer everybody sees is sold from its first day to its last
 *    (`notBefore`, `notAfter` on the moment of the sale). One listed only
 *    between two moments is bought only while the list shows it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { sweepRecordClasses } from '../src/retention/record-classes.js';
import { tablesOf } from './family-app.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';
import type { Doc } from '../../../packages/manifest/test/memberships-fixture.js';
import { longInstalled, weekIsOver } from './record-classes.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.33' }));

const DAY = 86_400_000;
const id: Doc = { ref: 'id', type: 'int', role: 'pk' };
const moment = (ref: string, rules?: Doc): Doc => ({ ref, type: 'timestamptz', nullable: true, ...(rules === undefined ? {} : { rules }) });

function school(doc: Doc): void {
  doc['compatibility'] = { minAdminiumVersion: '0.4.33' };
  const tables = tablesOf(doc);
  const customers = tables.find((one) => one.ref === 'customers')!;
  customers.columns.find((one) => one['ref'] === 'email')!['rules'] = { validation: { format: 'email' }, normalize: 'email' };
  customers.columns.push(
    { ref: 'standing', type: 'enum', enum: ['here', 'left'], default: 'here' },
    { ref: 'came_by', type: 'text', maxLength: 8, nullable: true },
    // Filled for somebody who made the account themself, and emptied by their own first visit.
    moment('waiting_since', { stamp: { set: 'now', on: { column: 'came_by', values: ['self'] } } }),
  );
  (customers as unknown as Doc)['states'] = { column: 'standing', initial: 'here', moves: { here: ['left'], left: ['here'] }, children: { visits: { via: 'customer_id', clearOnCreate: ['waiting_since'] } } };
  tables.push(
    { ref: 'sign_ups', columns: [id, { ref: 'created_at', type: 'timestamptz', role: 'created_at', default: 'now' }, { ref: 'email', type: 'text', maxLength: 254, rules: { validation: { format: 'email' }, normalize: 'email' } }, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'came_by', type: 'text', maxLength: 8 }, { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true }] },
    { ref: 'visits', columns: [id, { ref: 'customer_id', type: 'fk', references: 'customers' }, { ref: 'language', type: 'text', maxLength: 16, nullable: true }, { ref: 'at', type: 'timestamptz', role: 'created_at', default: 'now' }] },
    { ref: 'offers', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'price', type: 'decimal', scale: 2, default: 20 }, moment('on_sale_from'), moment('on_sale_until')] },
    { ref: 'extras', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }, moment('on_sale_from'), moment('on_sale_until')] },
    {
      ref: 'purchases',
      columns: [
        id,
        { ref: 'buyer_id', type: 'fk', references: 'customers', rules: { linkable: { where: [{ column: 'minor', eq: false }] } } },
        { ref: 'offer_id', type: 'fk', references: 'offers' },
        { ref: 'extra_id', type: 'fk', references: 'extras', nullable: true },
        moment('bought_at', { stamp: { set: 'now', on: 'create', strict: true }, notBefore: { column: 'on_sale_from', via: 'offer_id' }, notAfter: { column: 'on_sale_until', via: 'offer_id' } }),
      ],
    },
  );
  (doc['publicAccess'] as Doc[]).push(
    { table: 'sign_ups', methods: ['POST'], select: ['id'], writable: ['email', 'name', 'came_by'], writableValues: { came_by: ['self'] }, requires: ['email', 'name', 'came_by'], claimedBy: { table: 'customers', column: 'customer_id', optional: true }, level: 'verified', identity: { table: 'customers', email: 'email', link: 'customer_id', fill: { name: 'name', came_by: 'came_by' } }, humanCheck: true, anonymous: { perValue: { columns: ['email'], n: 5 }, perIpHour: 20, perKeyHour: 300 } },
    { table: 'visits', methods: ['POST'], select: ['id'], writable: ['language'], claimedBy: { table: 'customers', column: 'customer_id' }, level: 'verified' },
    { table: 'offers', methods: ['GET'], select: ['id', 'title', 'price', 'on_sale_from', 'on_sale_until'] },
    { table: 'extras', methods: ['GET'], select: ['id', 'title'], filters: [{ column: 'on_sale_from', op: 'not-after-now', orEmpty: true }, { column: 'on_sale_until', op: 'not-before-now', orEmpty: true }] },
    { table: 'purchases', methods: ['POST'], select: ['id'], writable: ['offer_id', 'extra_id'], claimedBy: { table: 'customers', column: 'buyer_id' }, level: 'verified' },
  );
  doc['recordClasses'] = [
    { key: 'never-came', label: { 'en-US': 'Accounts nobody opened' }, tables: ['customers'], person: { customers: 'id' }, keep: { n: 7, unit: 'days', from: ['waiting_since'] }, then: 'delete' },
  ];
}

describe('the app', () => {
  it('is one its author may write', async () => {
    const { validateManifest } = await import('@adminium/manifest');
    const { familyManifest } = await import('./memberships-family.helpers.js');
    const read = validateManifest(familyManifest(school));
    expect(read.ok ? [] : read.issues).toEqual([]);
  });
});

describe.each(LEGS)('an open door and a shop behind it — %s', (dialect, available) => {
  let f: Family;
  const nobody = { users: new Set<string>(), rows: new Set<string>(), subjects: new Set<string>() };
  const sweep = async (days: number) => {
    const at = Date.now() + days * DAY;
    const once = async () => (await sweepRecordClasses({ meta: f.h.meta, crypto: addOnCredentialCryptoFromSecret(TEST_SECRET), manager: f.h.manager }, at, nobody))[`${f.h.connectionId}/studio/never-came`]!;
    const first = await once();
    await weekIsOver(f.h.meta, at);
    const then = await once();
    return { count: first.count + then.count, failed: first.failed || then.failed };
  };
  const signUp = (email: string, name: string) => f.g.request('POST', '/records/sign_ups_verified', { proof: 'write', payload: { values: { email, name, came_by: 'self' } } });
  const person = async (email: string) => (await f.h.rows(`select id, came_by, waiting_since from customers where email = '${email}'`))[0];
  const buy = async (session: string, offer: number, extra?: number) => {
    const res = await f.g.request('POST', '/records/purchases_verified', { session, payload: { values: { offer_id: offer, ...(extra === undefined ? {} : { extra_id: extra }) } } });
    return res.statusCode === 201 ? 'sold' : `${String(res.statusCode)} ${(res.json() as { error: { code: string } }).error.code}`;
  };
  const sold = async () => Number((await f.h.rows('select count(*) as n from purchases'))[0]!['n']);

  beforeAll(async () => {
    if (!available) return;
    f = await openFamily(dialect, school);
    // The people were put in with keys of their own: Postgres counts on after them.
    if (dialect === 'postgres') await f.h.rows(`select setval(pg_get_serial_sequence('customers', 'id'), 100)`);
    await longInstalled(f.h.meta);
    // As Adminium writes a moment on each engine: SQLite and MySQL keep the server's own clock.
    const at = (days: number) => {
      const time = new Date(Date.now() + days * DAY);
      return `'${dialect === 'postgres' ? time.toISOString() : new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', ' ')}'`;
    };
    await f.h.rows(`insert into offers (id, title, on_sale_from, on_sale_until) values (1, 'Open end', null, null), (2, 'Now', ${at(-3)}, ${at(3)}), (3, 'Soon', ${at(3)}, null), (4, 'Over', ${at(-9)}, ${at(-3)}), (5, 'Today alone', ${at(0)}, ${at(0)})`);
    const near = 1 / 24;
    await f.h.rows(`insert into extras (id, title, on_sale_from, on_sale_until) values (1, 'Open end', null, null), (2, 'Now', ${at(-near)}, ${at(near)}), (3, 'In an hour', ${at(near)}, null), (4, 'An hour ago', null, ${at(-near)})`);
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('an account nobody opened goes after a week, and one that was opened stays', async () => {
    for (const [email, name] of [['ada@example.com', 'Ada'], ['ben@example.com', 'Ben'], ['gus@example.com', 'Not Gus']] as const) expect((await signUp(email, name)).statusCode).toBe(201);
    expect(await person('ada@example.com')).toMatchObject({ came_by: 'self', waiting_since: expect.anything() });
    // Somebody the office had added is found, not made: nothing of theirs moves.
    expect(await person('gus@example.com')).toMatchObject({ id: 1, came_by: null, waiting_since: null });

    const ada = await f.g.signIn('ada@example.com');
    // Only a session the mailbox opened says so.
    expect((await f.g.request('POST', '/records/visits_verified', { payload: { values: { language: 'en-US' } } })).statusCode).toBe(404);
    expect((await person('ada@example.com'))!['waiting_since']).not.toBeNull();
    const said = await f.g.request('POST', '/records/visits_verified', { session: ada, payload: { values: { language: 'en-US' } } });
    expect(said.statusCode, said.body).toBe(201);
    expect((await person('ada@example.com'))!['waiting_since']).toBeNull();

    expect(await sweep(6)).toEqual({ count: 0, failed: false });
    expect(await person('ben@example.com')).toBeDefined();
    expect(await sweep(9)).toEqual({ count: 1, failed: false });
    expect(await person('ben@example.com')).toBeUndefined();
    expect(await person('ada@example.com')).toBeDefined();
    // Nobody else went, and the slip that named them names nobody.
    expect((await f.h.rows('select id from customers where id <= 5')).length).toBe(5);
    expect((await f.h.rows(`select customer_id from sign_ups where email = 'ben@example.com'`))[0]).toEqual({ customer_id: null });
  });

  it.skipIf(!available)('a minor told by a yes/no buys nothing, page or no page', async () => {
    const before = await sold();
    expect(await buy(await f.g.signIn('ida@example.com'), 1)).toBe('400 PUBLIC_WRITE_REFUSED');
    expect(await sold()).toBe(before);
    expect(await buy(await f.g.signIn('sam@example.com'), 1)).toBe('sold');
    expect(await sold()).toBe(before + 1);
  });

  it.skipIf(!available)('an offer is sold from its first day to its last, and on no other', async () => {
    const sam = await f.g.signIn('sam@example.com');
    const before = await sold();
    for (const [offer, answer] of [[2, 'sold'], [5, 'sold'], [3, '400 PUBLIC_WRITE_REFUSED'], [4, '400 PUBLIC_WRITE_REFUSED']] as const) expect(await buy(sam, offer), String(offer)).toBe(answer);
    for (const [extra, answer] of [[1, 'sold'], [2, 'sold'], [3, '400 PUBLIC_WRITE_REFUSED'], [4, '400 PUBLIC_WRITE_REFUSED']] as const) expect(await buy(sam, 1, extra), `extra ${String(extra)}`).toBe(answer);
    expect(await sold()).toBe(before + 4);
  });
});
