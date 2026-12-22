// SPDX-License-Identifier: MIT
/**
 * A CHILD WHO TYPES THEIR ADDRESS ON THE SIGN-IN PAGE, while the sign-in their
 * guardian asked for still waits in the mailbox, on SQLite, Postgres and MySQL.
 *
 * The page makes a person for a new address before it asks for the link
 * (`identity`). For an address such a sign-in waits for, nobody is made, and
 * the invitation comes once more. The page is told the same, letter for
 * letter, as for an address on file and for one nobody has, and does no work
 * an address on file does not. And whoever reads the mailbox decides: an
 * address invited by somebody else is still its owner's.
 */
import Database from 'better-sqlite3';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { addingFamily, bornYearsAgo, tablesOf } from './family-app.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';
import { mailOf } from './person-fixture.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.7' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;

/** The page's own table: an address typed to sign in with, and whose it is. */
function withSignInPage(doc: Doc): void {
  addingFamily(doc);
  const email = tablesOf(doc).find((table) => table.ref === 'customers')!.columns.find((column) => column['ref'] === 'email')!;
  email['rules'] = { ...(email['rules'] as Doc | undefined), normalize: 'email' };
  tablesOf(doc).push({
    ref: 'sign_ups',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'email', type: 'text', maxLength: 254, rules: { normalize: 'email', validation: { format: 'email' } } },
      { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true },
    ],
  });
  (doc['publicAccess'] as Doc[]).push({
    table: 'sign_ups',
    methods: ['POST'],
    select: ['id'],
    writable: ['email'],
    requires: ['email'],
    claimedBy: { table: 'customers', column: 'customer_id', optional: true },
    level: 'verified',
    identity: { table: 'customers', email: 'email', link: 'customer_id' },
    humanCheck: true,
    anonymous: { perValue: { columns: ['email'], n: 20 }, perIpHour: 60, perKeyHour: 300 },
  });
}

describe.each(LEGS)('the sign-in page and an invitation that waits — %s', (dialect, available) => {
  let f: Family;
  let gus = '';
  let page = '';
  const count = async (address: string) => Number((await f.h.rows(`select count(*) as n from customers where email = '${address}'`))[0]!['n']);
  const row = async (id: number) => (await f.h.rows(`select * from customers where id = ${String(id)}`))[0]!;
  /** What the page does for an address typed: the row that finds or makes its person, then the link. */
  const typed = async (email: string) => {
    const made = await f.g.request('POST', `/records/${page}`, { payload: { values: { email } }, proof: 'write' });
    const asked = await f.g.request('POST', '/claim/link', { payload: { email }, proof: 'claim' });
    const said = [made.statusCode, made.body.replace(/"id":\d+/, '"id":0'), asked.statusCode, asked.body];
    await f.g.drain();
    return said;
  };
  const mailTo = async (address: string, template: string) => (await mailOf(f.h.meta)).filter((one) => one.to === address && one.template === template);
  const tokens = (mail: { text: string }) => [...mail.text.matchAll(/\/c#([A-Za-z0-9_-]{43})/g)].map((one) => one[1]!);
  const open = async (token: string) => {
    const res = await f.g.request('POST', '/claim/link/verify', { payload: { token } });
    return { status: res.statusCode, session: (res.json() as { data?: { session: string } }).data?.session };
  };
  const me = async (session: string) => ((await f.g.request('GET', '/records/customers_claimed', { session })).json() as { data: { email: string }[] }).data.map((one) => one.email);
  const invite = async (session: string, child: number, email: string) => (await f.g.request('POST', `/guardians/children/${String(child)}/login`, { session, payload: { email } })).statusCode;

  beforeAll(async () => {
    if (!available) return;
    f = await openFamily(dialect, withSignInPage);
    await f.h.rows('insert into settings (id, adult_age, login_age) values (1, 18, 16)');
    await f.h.rows(`update customers set born_on = '1984-05-06' where id in (1, 5)`);
    await f.h.rows(`update customers set born_on = '${bornYearsAgo(16, 40)}' where id in (2, 3, 4)`);
    if (dialect === 'postgres') for (const table of ['customers', 'guardian_links']) await f.h.rows(`select setval(pg_get_serial_sequence('${table}', 'id'), 1000)`);
    const refs = ((await f.g.request('GET', '/config')).json() as { data: { refs: Record<string, unknown> } }).data.refs;
    page = Object.keys(refs).find((ref) => ref.includes('sign_ups'))!;
    expect(page, JSON.stringify(Object.keys(refs))).toBeDefined();
    gus = await f.g.signIn('gus@example.com');
  }, 240_000);
  // Each case with its own day's counts.
  beforeEach(async () => {
    if (available) await f.h.meta.db.deleteFrom('adminium_public_challenges').where('purpose', 'in', ['family-mail', 'link']).execute();
  });
  afterAll(async () => {
    if (available) await f?.close();
  });

  it.skipIf(!available)('makes nobody for the address, sends the invitation again, and says word for word what it says for any other', async () => {
    expect(await invite(gus, 3, 'tim@example.com')).toBe(202);
    const first = tokens((await mailTo('tim@example.com', 'child-login')).at(-1)!)[0]!;
    const waiting = await typed('tim@example.com');
    expect(waiting[0]).toBe(201);
    expect(waiting).toEqual((await typed('sam@example.com')).map((one) => (typeof one === 'string' ? one.replace('s•••', 't•••') : one)));
    expect(waiting).toEqual((await typed('new.one@example.com')).map((one) => (typeof one === 'string' ? one.replace('n•••', 't•••') : one)));
    expect([await count('tim@example.com'), await count('new.one@example.com')]).toEqual([0, 1]);
    expect(await f.h.rows(`select customer_id from sign_ups where email = 'tim@example.com'`)).toEqual([{ customer_id: null }]);
    // No ordinary link went to him; the invitation did, naming who asked.
    expect(await mailTo('tim@example.com', 'sign-in-link')).toEqual([]);
    const [again, ...more] = await mailTo('tim@example.com', 'child-login-again');
    expect(more).toEqual([]);
    expect(again!.text).toContain('Gus Berg');
    const [accept, own] = tokens(again!);
    expect([accept, own].every((one) => one !== undefined && one !== first)).toBe(true);
    // A code typed is a stranger's code: wrong for both alike.
    const code = async (email: string) => {
      const res = await f.g.request('POST', '/claim/link/verify', { payload: { email, code: '000000' } });
      return [res.statusCode, res.body];
    };
    expect(await code('tim@example.com')).toEqual(await code('nobody.at.all@example.com').then(async () => { await typed('decoy@example.com'); return await code('decoy@example.com'); }));
    // Pressed: he is Tim, with everything that is Tim's; and the first mail, and the way to another account, lead to nobody else.
    const opened = await open(accept!);
    expect(opened.status).toBe(200);
    expect(await me(opened.session!)).toEqual(['tim@example.com']);
    expect((await row(3))['email']).toBe('tim@example.com');
    expect((await open(first)).status).toBe(410);
    expect(await count('tim@example.com')).toBe(1);
    // From now on an address like any on file.
    await typed('tim@example.com');
    expect(await mailTo('tim@example.com', 'sign-in-link')).toHaveLength(1);
    const later = await open(own!);
    expect([later.status, await me(later.session!), await count('tim@example.com')]).toEqual([200, ['tim@example.com'], 1]);
  });

  it.skipIf(!available)('an address is not kept from its owner by inviting it: they make an account of their own, and the invitation ends', async () => {
    const mia = 'mia.stranger@example.com';
    expect(await invite(gus, 2, mia)).toBe(202);
    await typed(mia);
    const [accept] = tokens((await mailTo(mia, 'child-login-again'))[0]!);
    // The way out is in every one of these mails, the first included: she needs nobody to have typed anything.
    const [, own] = tokens((await mailTo(mia, 'child-login')).at(-1)!);
    const peek = await f.g.request('POST', '/claim/link/peek', { payload: { token: own! } });
    expect(peek.json()).toEqual({ data: { firstName: '' } });
    const opened = await open(own!);
    expect(opened.status).toBe(200);
    expect(await me(opened.session!)).toEqual([mia]);
    expect(await count(mia)).toBe(1);
    // Hers, not the child's; every link of the invitation is dead, and the guardian sees nothing waiting.
    expect((await row(2))['email']).toBeNull();
    expect((await open(accept!)).status).toBe(410);
    expect((await open(tokens((await mailTo(mia, 'child-login')).at(-1)!)[0]!)).status).toBe(410);
    const lines = ((await f.g.request('GET', '/guardians', { session: gus })).json() as { data: { following: { person: { key: string }; loginAsked?: unknown }[] } }).data.following;
    expect(lines.find((one) => one.person.key === '2')!.loginAsked).toBeUndefined();
    // Invited once more, she signs in as ever.
    expect(await invite(gus, 2, mia)).toBe(202);
    await typed(mia);
    expect(await mailTo(mia, 'sign-in-link')).toHaveLength(1);
    expect(await mailTo(mia, 'child-login-again')).toHaveLength(1);
  });

  it.skipIf(!available)('counts towards the invitation’s own most: three in a quarter of an hour, the first one included, and it ends when that ends', async () => {
    const lea = 'lea@example.com';
    expect(await invite(gus, 2, lea)).toBe(202);
    const until = async () => Math.max(...(await f.h.meta.db.selectFrom('adminium_public_challenges').select('expiresAt').where('purpose', '=', 'child-login').where('consumedAt', 'is', null).execute()).map((one) => Number(one.expiresAt)));
    const end = await until();
    const said = [];
    for (let i = 0; i < 5; i += 1) said.push(await typed(lea));
    for (const one of said) expect(one).toEqual(said[0]);
    expect(await mailTo(lea, 'child-login-again')).toHaveLength(2);
    expect(await until()).toBe(end);
    expect(await count(lea)).toBe(0);
    // Taken back by the guardian: every copy of it, and the address is as free as any.
    expect((await f.g.request('DELETE', '/guardians/children/2/login', { session: gus })).statusCode).toBe(200);
    for (const mail of await mailTo(lea, 'child-login-again')) expect((await open(tokens(mail)[0]!)).status).toBe(410);
    await typed(lea);
    expect(await count(lea)).toBe(1);
  });

  it.skipIf(!available)('one that no longer holds keeps nobody waiting: the next asking makes a person as ever', async () => {
    const ned = 'ned@example.com';
    await f.h.rows(`insert into customers (name, email, born_on) values ('Ned Young', null, '${bornYearsAgo(17)}')`);
    const id = Number((await f.h.rows(`select id from customers where name = 'Ned Young'`))[0]!['id']);
    await f.h.rows(`insert into guardian_links (guardian_id, child_id, state, guardian_proved_at, office_confirmed_at) values (1, ${String(id)}, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00')`);
    expect(await invite(gus, id, ned)).toBe(202);
    await f.h.rows(`update guardian_links set state = 'ended' where child_id = ${String(id)}`);
    await typed(ned);
    expect(await mailTo(ned, 'child-login-again')).toEqual([]);
    await typed(ned);
    expect(await count(ned)).toBe(1);
    expect(await mailTo(ned, 'sign-in-link')).toHaveLength(1);
  });

  it.skipIf(!available)('a guardian invited by address is on file already: the page signs them in to it', async () => {
    const eva = 'eva@example.com';
    const invited = await f.g.request('POST', '/guardians/invites', { session: gus, payload: { as: 'guardian', for: '4', email: eva } });
    expect(invited.statusCode, invited.body).toBe(202);
    await typed(eva);
    expect(await count(eva)).toBe(1);
    const opened = await open(tokens((await mailTo(eva, 'sign-in-link'))[0]!)[0]!);
    const lines = ((await f.g.request('GET', '/guardians', { session: opened.session! })).json() as { data: { following: { state: string }[] } }).data.following;
    expect(lines).toMatchObject([{ state: 'invited' }]);
  });

  it.runIf(available && dialect === 'sqlite')('does for a waiting address exactly what it does for one on file: the same statements, in the same order', async () => {
    const kim = 'kim@example.com';
    await f.h.rows(`update customers set email = null where id = 2`);
    expect(await invite(gus, 2, kim)).toBe(202);
    const statements = async (email: string) => {
      const spy = vi.spyOn(Database.prototype, 'prepare');
      const res = await f.g.request('POST', `/records/${page}`, { payload: { values: { email } }, proof: 'write' });
      const said = spy.mock.calls.map(([text]) => String(text));
      spy.mockRestore();
      expect(res.statusCode, res.body).toBe(201);
      return said;
    };
    // What the server keeps for a moment it reads again now and then, by the clock: the shortest of five is the one with all of it kept.
    const shortest = async (email: string) => {
      const runs: string[][] = [];
      for (let i = 0; i < 5; i += 1) runs.push(await statements(email));
      return runs.sort((a, b) => a.length - b.length)[0]!;
    };
    const known = await shortest('sam@example.com');
    const waiting = await shortest(kim);
    expect(known.length).toBeGreaterThan(5);
    expect(waiting).toEqual(known);
    expect(waiting.some((text) => text.includes('adminium_public_challenges" as "note'))).toBe(true);
  });
});
