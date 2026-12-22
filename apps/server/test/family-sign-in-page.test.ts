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
import { publicChallengesRepo } from '@adminium/meta';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { addingFamily, bornYearsAgo, tablesOf } from './family-app.helpers.js';
import { childLoginsFor, sendChildLogin, sendChildLoginAgain, takeBackChildLogin } from '../src/public-api/child-login.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { LEGS } from './invoicing-install.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';
import { mailOf } from './person-fixture.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.9' }));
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

  const following = async (session: string) => ((await f.g.request('GET', '/guardians', { session })).json() as { data: { following: { state: string; person: { key: string; name?: string }; loginAsked?: unknown }[] } }).data.following;
  const line = async (session: string, child: number) => (await following(session)).find((one) => one.person.key === String(child));
  const asked = async (session: string, body: Doc) => (await f.g.request('POST', '/guardians/invites', { session, payload: body })).statusCode;
  /** Somebody of age nobody here knows, signed in, with a child of sixteen they made up. */
  const stranger = async (address: string, name: string, child: string) => {
    await f.h.rows(`insert into customers (name, email, born_on) values ('${name}', '${address}', '1980-01-01')`);
    const session = await f.g.signIn(address);
    const made = await f.g.request('POST', '/guardians/children', { session, payload: { name: child, born: bornYearsAgo(16, 40) } });
    expect(made.statusCode, made.body).toBe(201);
    return { session, child: Number((made.json() as { data: { key: string } }).data.key) };
  };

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
    // Hers, not the child's; every link of the invitation is dead. Whoever asked is not told so: it goes on waiting, as for an address on file.
    expect((await row(2))['email']).toBeNull();
    expect((await open(accept!)).status).toBe(410);
    expect((await open(tokens((await mailTo(mia, 'child-login')).at(-1)!)[0]!)).status).toBe(410);
    expect((await line(gus, 2))!.loginAsked).toMatchObject({ to: 'm•••@e•••.com' });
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

  it.skipIf(!available)('sends every invitation that waits, each with the child it is for: a stranger’s cannot stand in for the father’s', async () => {
    const teen = 'pia@example.com';
    await f.h.rows(`insert into customers (name, email, born_on) values ('Pia Berg', null, '${bornYearsAgo(16, 40)}')`);
    const pia = Number((await f.h.rows(`select id from customers where name = 'Pia Berg'`))[0]!['id']);
    await f.h.rows(`insert into guardian_links (guardian_id, child_id, state, guardian_proved_at, office_confirmed_at) values (1, ${String(pia)}, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00')`);
    expect(await invite(gus, pia, teen)).toBe(202);
    expect((await mailTo(teen, 'child-login')).at(-1)!.text).toContain('Gus Berg would like Pia Berg to have their own sign-in.');
    // After him, under his name.
    const other = await stranger('mallory@elsewhere.example', 'Gus Berg', 'Made Up');
    expect(await invite(other.session, other.child, teen)).toBe(202);
    await typed(teen);
    const mails = await mailTo(teen, 'child-login-again');
    expect(mails).toHaveLength(1);
    const { text, html } = mails[0]!;
    expect(text).toContain('More than one person asked');
    const [his, theirs] = [text.indexOf('Gus Berg would like Pia Berg'), text.indexOf('Gus Berg would like Made Up')];
    expect(his).toBeGreaterThan(0);
    expect(theirs).toBeGreaterThan(his);
    // The name is anybody's to take, the address is not.
    expect(text.slice(his, theirs)).toContain('g•••@e•••.com');
    expect(text.slice(theirs)).toContain('m•••@e•••.example');
    const [yes, no, own] = tokens(mails[0]!);
    expect([yes, no, own].every((one) => one !== undefined && html.includes(one))).toBe(true);
    const opened = await open(yes!);
    expect(await me(opened.session!)).toEqual([teen]);
    expect((await row(pia))['email']).toBe(teen);
    expect((await open(no!)).status).toBe(410);
    expect((await row(other.child))['email']).toBeNull();
    // And the stranger is told nothing of it.
    expect((await line(other.session, other.child))!.loginAsked).toBeDefined();
  });

  it.skipIf(!available)('only its owner ends what waits for an address: a stranger who invites it makes nobody, and sees what they see for any other', async () => {
    const teen = 'noa@example.com';
    await f.h.rows(`insert into customers (name, email, born_on) values ('Noa Berg', null, '${bornYearsAgo(16, 40)}')`);
    const noa = Number((await f.h.rows(`select id from customers where name = 'Noa Berg'`))[0]!['id']);
    await f.h.rows(`insert into guardian_links (guardian_id, child_id, state, guardian_proved_at, office_confirmed_at) values (1, ${String(noa)}, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00')`);
    expect(await invite(gus, noa, teen)).toBe(202);
    const other = await stranger('trudy@elsewhere.example', 'Trudy Reed', 'Trudy Young');
    const seen: number[] = [];
    for (const email of [teen, teen, 'free.one@example.com', 'free.one@example.com', 'sam@example.com']) {
      expect(await asked(other.session, { as: 'child', email })).toBe(202);
      seen.push((await following(other.session)).filter((one) => one.state === 'invited').length);
    }
    expect(seen).toEqual([1, 1, 2, 2, 3]);
    const waiting = (await following(other.session)).filter((one) => one.state === 'invited').map((one) => ({ ...one, person: Object.keys(one.person), id: null, at: null }));
    expect(new Set(waiting.map((one) => JSON.stringify(Object.keys(one)))).size).toBe(1);
    expect(await count(teen)).toBe(0);
    // Asked to follow a child of theirs, too.
    await f.h.meta.db.deleteFrom('adminium_public_challenges').where('purpose', '=', 'family-mail').execute();
    expect(await asked(other.session, { as: 'guardian', for: String(other.child), email: teen })).toBe(202);
    expect(await count(teen)).toBe(0);
    const opened = await open(tokens((await mailTo(teen, 'child-login')).at(-1)!)[0]!);
    expect(opened.status).toBe(200);
    expect((await row(noa))['email']).toBe(teen);
  });

  it.skipIf(!available)('an address used here before is sent nothing, and the guardians’ mail says what then, the same for every address', async () => {
    const early = 'una@example.com';
    await typed(early);
    expect(await count(early)).toBe(1);
    expect(await invite(gus, 2, early)).toBe(202);
    expect(await mailTo(early, 'child-login')).toEqual([]);
    const told = (await mailTo('gus@example.com', 'child-login-asked')).at(-1)!;
    expect(told.text).toContain('No email has come to that address? It may have been used here before.');
    expect(await invite(gus, 2, 'uma@example.com')).toBe(202);
    expect(await mailTo('uma@example.com', 'child-login')).toHaveLength(1);
    expect((await mailTo('gus@example.com', 'child-login-asked')).at(-1)!.text).toBe(told.text);
  });

  it.skipIf(!available)('taken back while it is being sent again: taken back wins', async () => {
    const deps = { meta: f.h.meta, manager: {} as never, crypto: dsnCryptoFromSecret('a secret long enough for the sealing of it'), addressSecret: Buffer.alloc(32, 7) };
    const challenges = publicChallengesRepo(f.h.meta);
    const keyId = (await f.h.meta.db.selectFrom('adminium_public_keys').select('id').limit(1).executeTakeFirstOrThrow()).id;
    const at = { connectionId: 'c', tableId: 't' };
    const shared = { ...at, keyId, appKey: null, ref: 'r', base: 'https://studio.example', surface: 'main', locale: 'en_US' };
    const left: number[] = [];
    for (let i = 0; i < 24; i += 1) {
      const login = { child: `child-${String(i)}`, address: `race${String(i)}@example.com`, guardian: '1' };
      const now = Date.now();
      await sendChildLogin(deps, { ...shared, login, by: 'Gus', child: 'Tim', now, silent: false });
      const [challenge] = await childLoginsFor(deps, at, login.address, now);
      const again = () => sendChildLoginAgain(deps, { ...shared, address: login.address, waiting: [{ challenge: challenge!, login, by: 'Gus', from: null, child: 'Tim' }], now });
      const back = async (wait: number) => {
        await new Promise((resolve) => setTimeout(resolve, wait));
        await takeBackChildLogin(f.h.meta, { ...at, child: login.child }, Date.now());
      };
      // First the plain case: taken back between the reading and the sending.
      if (i === 0) {
        await back(0);
        expect(await again()).toBe('held');
        expect(await mailTo(login.address, 'child-login-again')).toEqual([]);
      } else await Promise.all([again(), back(i % 8)]);
      left.push((await childLoginsFor(deps, at, login.address, Date.now())).length);
      expect(await challenges.openFor((await f.h.meta.db.selectFrom('adminium_public_challenges').select('subject').where('id', '=', challenge!.id).executeTakeFirstOrThrow()).subject!, 'child-login')).toBeNull();
    }
    expect(left).toEqual(left.map(() => 0));
  });

  it.skipIf(!available)('one mailbox under many names has one share of mail to others', async () => {
    const said: number[] = [];
    for (const n of [1, 2, 3]) {
      const other = await stranger(`eve+${String(n)}@elsewhere.example`, `Eve ${'ABC'[n - 1]!}`, `Eve Young ${'ABC'[n - 1]!}`);
      for (let i = 0; i < 3; i += 1) said.push(await invite(other.session, other.child, `target${String(n)}${String(i)}@elsewhere.example`));
    }
    expect(said).toEqual([202, 202, 202, 202, 202, 409, 409, 409, 409]);
    // Counted as one, kept as typed.
    expect(await count('eve+2@elsewhere.example')).toBe(1);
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
