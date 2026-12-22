// SPDX-License-Identifier: MIT
/**
 * A FAMILY'S DOORS, USED BY SOMEBODY WHO SHOULD NOT, on SQLite, Postgres and
 * MySQL, through the whole server.
 *
 * A guardian's session left open gives no child away, and every guardian hears
 * of a sign-in and can take it back. One person has a studio write to five
 * strangers a day, not to a thousand. What only families see is told at no
 * other door. Two presses are one child, and adding and ending has an end. A
 * list never tells whose an address is. And a teenager who deletes their
 * details leaves nobody paying for them.
 */
import { validateManifest } from '@adminium/manifest';
import { publicChallengesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS } from './invoicing-install.helpers.js';
import { addingFamily, bornYearsAgo, guardiansOf, identityOf, tablesOf } from './family-app.helpers.js';
import { familyManifest, openFamily, type Family } from './memberships-family.helpers.js';
import { mailOf } from './person-fixture.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.9' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
type Line = { id: string; state: string; person: { key: string }; loginAsked?: { to: string; until: string } };
const MINUTE = 60_000;

/** Classes with places, signed up to through an ordinary entry; and a child's class with a picture. */
function withClasses(doc: Doc): void {
  addingFamily(doc);
  identityOf(doc)['forget'] = { columns: ['name', 'email', 'born_on'] };
  const tables = tablesOf(doc);
  const classes = tables.find((one) => one.ref === 'classes')! as { columns: Doc[] };
  classes.columns.push({ ref: 'places', type: 'int', default: 10 });
  (classes.columns.find((one) => one['ref'] === 'kind')!['enum'] as string[]).push('private');
  tables.push({
    ref: 'signups',
    capacity: { kind: 'parent', via: 'class_id', size: { column: 'places' }, countWhere: { column: 'state', values: ['booked'] } },
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'customer_id', type: 'fk', references: 'customers' },
      { ref: 'class_id', type: 'fk', references: 'classes' },
      { ref: 'state', type: 'enum', enum: ['booked', 'cancelled'], default: 'booked' },
    ],
  } as never);
  tables.push({ ref: 'wishes', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'signup_id', type: 'fk', references: 'signups' }, { ref: 'class_id', type: 'fk', references: 'classes' }] } as never);
  (doc['publicAccess'] as Doc[]).push(
    { table: 'signups', name: 'free', methods: ['GET'], kind: 'availability', showLeft: { below: 100 } },
    { table: 'signups', methods: ['GET', 'POST'], select: ['id', 'class_id', 'state'], writable: ['class_id'], dryRun: true, claimedBy: { table: 'customers', column: 'customer_id' }, level: 'verified' },
    { table: 'wishes', methods: ['GET', 'POST'], select: ['id', 'class_id'], writable: ['signup_id', 'class_id'], visibleWith: { table: 'signups', via: 'signup_id' }, level: 'verified' },
  );
}

describe.each(LEGS)('a family’s doors, misused — %s', (dialect, available) => {
  let f: Family;
  const post = async (session: string | undefined, path: string, payload: Doc, method: 'POST' | 'DELETE' = 'POST') => {
    const res = await f.g.request(method, path, { ...(method === 'POST' ? { payload } : {}), ...(session === undefined ? {} : { session }) });
    const body = (res.body === '' ? {} : res.json()) as { data?: Doc; error?: { code: string; params?: { reason?: string } } };
    return { status: res.statusCode, data: body.data ?? {}, why: body.error === undefined ? null : (body.error.params?.reason ?? body.error.code), raw: res.body };
  };
  const following = async (session: string) => ((await f.g.request('GET', '/guardians', { session })).json() as { data: { following: Line[] } }).data.following;
  const count = async (text: string) => Number((await f.h.rows(text))[0]!['n']);
  const row = async (table: string, id: unknown) => (await f.h.rows(`select * from ${table} where id = ${String(id)}`))[0]!;
  /** A session of theirs opened eleven minutes ago. */
  const oldSession = async (address: string) => {
    const session = await f.g.signIn(address);
    const last = await f.h.meta.db.selectFrom('adminium_public_sessions').select('id').orderBy('createdAt', 'desc').limit(1).executeTakeFirstOrThrow();
    await f.h.meta.db.updateTable('adminium_public_sessions').set({ createdAt: Date.now() - 11 * MINUTE }).where('id', '=', last.id).execute();
    return session;
  };
  const mails = async (template: string) => (await mailOf(f.h.meta)).filter((one) => one.template === template);
  /** A grown person of the studio's, signed in. */
  const grown = async (name: string) => {
    const address = `${name.toLowerCase()}@example.com`;
    await f.h.rows(`insert into customers (name, email, born_on) values ('${name} Reed', '${address}', '1980-01-01')`);
    const id = Number((await f.h.rows(`select id from customers where email = '${address}'`))[0]!['id']);
    return { id, address, session: await f.g.signIn(address) };
  };

  beforeAll(async () => {
    if (!available) return;
    f = await openFamily(dialect, withClasses);
    await f.h.rows('insert into settings (id, adult_age, login_age) values (1, 18, 16)');
    await f.h.rows(`update customers set born_on = '1984-05-06' where id in (1, 5)`);
    await f.h.rows(`update customers set born_on = '${bornYearsAgo(16, 40)}' where id in (3, 4)`);
    await f.h.rows(`insert into classes (id, title, kind, places) values (1, 'Reformer', 'class', 10), (2, 'Kids Dance', 'kids', 10), (3, 'Private', 'private', 10)`);
    if (dialect === 'postgres') for (const table of ['customers', 'guardian_links', 'signups']) await f.h.rows(`select setval(pg_get_serial_sequence('${table}', 'id'), 1000)`);
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('an old session gives nothing away: a new code first for a sign-in, an invitation and a child', async () => {
    const old = await oldSession('gus@example.com');
    const before = await count('select count(*) as n from customers');
    for (const [path, payload] of [
      ['/guardians/children/3/login', { email: 'mallory@elsewhere.example' }],
      ['/guardians/invites', { as: 'guardian', for: '3', email: 'mallory@elsewhere.example' }],
      ['/guardians/invites', { as: 'child', email: 'mallory@elsewhere.example' }],
      ['/guardians/children', { name: 'Mallory Young', born: bornYearsAgo(5) }],
    ] as const) {
      expect(await post(old, path, payload), path).toMatchObject({ status: 403, why: 'PUBLIC_CODE_STEP_UP' });
    }
    expect(await mails('child-login')).toEqual([]);
    expect(await count('select count(*) as n from customers')).toBe(before);
  });

  it.skipIf(!available)('tells every guardian of a sign-in asked for, and any of them takes it back until it is used', async () => {
    // Eva follows Tim too.
    const eva = await grown('Eva');
    await f.h.rows(`insert into guardian_links (guardian_id, child_id, state, guardian_proved_at, office_confirmed_at) values (${String(eva.id)}, 3, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00')`);
    const gus = await f.g.signIn('gus@example.com');
    expect((await post(gus, '/guardians/children/3/login', { email: 'tim.new@example.com' })).status).toBe(202);
    const told = await mails('child-login-asked');
    expect(told.map((one) => one.to).sort()).toEqual(['eva@example.com', 'gus@example.com']);
    for (const one of told) {
      expect(one.text).toContain('Tim Berg');
      expect(one.text).toContain('t•••@e•••.com');
      expect(one.text + one.html).not.toContain('tim.new@');
      // No way in is handed to a guardian.
      expect(one.text + one.html).not.toMatch(/\/c#/);
    }
    const token = async () => /\/c#([A-Za-z0-9_-]{43})/.exec((await mails('child-login')).at(-1)!.text)![1]!;
    const first = await token();
    const line = (await following(eva.session)).find((one) => one.person.key === '3')!;
    expect(line.loginAsked).toMatchObject({ to: 't•••@e•••.com' });
    // Not by somebody who does not follow him; by Eva from an old session, for it gives nothing away.
    const sam = await f.g.signIn('sam@example.com');
    expect((await post(sam, '/guardians/children/3/login', {}, 'DELETE')).status).toBe(403);
    expect(await post(await oldSession(eva.address), '/guardians/children/3/login', {}, 'DELETE')).toMatchObject({ status: 200, data: { takenBack: true } });
    expect((await following(eva.session)).find((one) => one.person.key === '3')!.loginAsked).toBeUndefined();
    expect((await f.g.request('POST', '/claim/link/verify', { payload: { token: first } })).statusCode).toBe(410);
    expect((await row('customers', 3))['email']).toBeNull();
    // Asked again and used: now it is the office's.
    expect((await post(gus, '/guardians/children/3/login', { email: 'tim.new@example.com' })).status).toBe(202);
    expect((await f.g.request('POST', '/claim/link/verify', { payload: { token: await token() } })).statusCode).toBe(200);
    expect(await post(gus, '/guardians/children/3/login', {}, 'DELETE')).toMatchObject({ status: 409, why: 'has-login' });
    expect((await row('customers', 3))['email']).toBe('tim.new@example.com');
  });

  it.skipIf(!available)('an address on file is told apart by nothing: the same answer, the same mail to the guardians, the same line', async () => {
    const ann = await grown('Ann');
    const child = await post(ann.session, '/guardians/children', { name: 'Zoe Reed', born: bornYearsAgo(17) });
    const key = String(child.data['key']);
    const ask = async (email: string) => {
      const before = (await mails('child-login-asked')).length;
      const said = await post(ann.session, `/guardians/children/${key}/login`, { email });
      const line = (await following(ann.session)).find((one) => one.person.key === key)!;
      return [said.status, Object.keys(said.data), (await mails('child-login-asked')).length - before, line.loginAsked?.to];
    };
    const sent = (await mails('child-login')).length;
    expect(await ask('sam@example.com')).toEqual([202, ['sentTo'], 1, 's•••@e•••.com']);
    expect((await mails('child-login')).length).toBe(sent);
    expect(await ask('someone@example.com')).toEqual([202, ['sentTo'], 1, 's•••@e•••.com']);
    expect((await mails('child-login')).length).toBe(sent + 1);
  });

  it.skipIf(!available)('one person has five strangers written to a day, sign-ins and invitations together, ended ones counted', async () => {
    const max = await grown('Max');
    const child = await post(max.session, '/guardians/children', { name: 'Win Prize', born: bornYearsAgo(17) });
    const before = await count('select count(*) as n from customers');
    const asked = await Promise.all([
      ...Array.from({ length: 6 }, (_, i) => post(max.session, `/guardians/children/${String(child.data['key'])}/login`, { email: `victim${String(i)}@elsewhere.example` })),
      ...Array.from({ length: 6 }, (_, i) => post(max.session, '/guardians/invites', { as: 'child', email: `par${String(i)}@elsewhere.example` })),
    ]);
    expect(asked.filter((one) => one.status === 202)).toHaveLength(5);
    expect(asked.filter((one) => one.status === 409 && one.why === 'PUBLIC_LIMIT_REACHED')).toHaveLength(7);
    const made = await count('select count(*) as n from customers');
    expect(made - before).toBeLessThanOrEqual(5);
    for (const one of (await following(max.session)).filter((line) => line.state === 'invited')) expect((await post(max.session, `/guardians/${one.id}/end`, {})).status).toBe(200);
    // Ending them frees nothing, nor does a new session.
    expect((await post(max.session, '/guardians/invites', { as: 'child', email: 'again@elsewhere.example' })).status).toBe(409);
    expect((await post(await f.g.signIn(max.address), '/guardians/invites', { as: 'child', email: 'again@elsewhere.example' })).status).toBe(409);
    expect(await count('select count(*) as n from customers')).toBe(made);
  });

  it.skipIf(!available)('children’s classes are told to families at every door: the list, the places left, a sign-up', async () => {
    const lone = await grown('Lone');
    const left = async (session?: string) => {
      const res = await f.g.request('GET', '/availability/signups_availability', session === undefined ? {} : { session });
      expect(res.statusCode, res.body).toBe(200);
      return res.body;
    };
    const join = async (session: string, id: number) => await f.g.request('POST', '/records/signups_verified', { session, payload: { values: { class_id: id } } });
    expect((await f.g.request('GET', '/records/classes_verified', { session: lone.session })).statusCode).toBe(403);
    const open = await left();
    expect(await left(lone.session)).toBe(open);
    expect((await join(lone.session, 1)).statusCode).toBe(201);
    const refused = await join(lone.session, 2);
    // As one that no entry shows to anybody.
    const hidden = await join(lone.session, 3);
    expect([refused.statusCode, refused.body]).toEqual([hidden.statusCode, hidden.body]);
    expect(refused.statusCode).toBe(400);
    expect(await count(`select count(*) as n from signups where class_id = 2`)).toBe(0);
    // Nor named on a row under one of their own.
    const signup = Number((await f.h.rows(`select id from signups where customer_id = ${String(lone.id)}`))[0]!['id']);
    const wish = async (session: string, own: number, id: number) => (await f.g.request('POST', '/records/wishes_verified', { session, payload: { values: { signup_id: own, class_id: id } } })).statusCode;
    expect([await wish(lone.session, signup, 1), await wish(lone.session, signup, 2), await wish(lone.session, signup, 3)]).toEqual([201, 400, 400]);
    // A family sees and joins it.
    const gus = await f.g.signIn('gus@example.com');
    expect(await left(gus)).not.toBe(await left());
    const joined = await join(gus, 2);
    expect(joined.statusCode, joined.body).toBe(201);
    expect(await wish(gus, (joined.json() as { data: { id: number } }).data.id, 2)).toBe(201);
  });

  it.skipIf(!available)('five presses at once are one child, and no more are added than may be', async () => {
    const one = await grown('Twin');
    const same = await Promise.all(Array.from({ length: 5 }, () => post(one.session, '/guardians/children', { name: 'Same Reed', born: bornYearsAgo(5) })));
    expect(same.map((said) => said.status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(await count(`select count(*) as n from customers where name = 'Same Reed'`)).toBe(1);
    const more = await Promise.all(Array.from({ length: 6 }, (_, i) => post(one.session, '/guardians/children', { name: `Kid ${'abcdef'[i]!}`, born: bornYearsAgo(5) })));
    expect(more.filter((said) => said.status === 201)).toHaveLength(2);
    expect(await count(`select count(*) as n from guardian_links where guardian_id = ${String(one.id)}`)).toBe(3);
  });

  it.skipIf(!available)('adding and ending again and again has an end', async () => {
    const one = await grown('Loop');
    const said: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const made = await post(one.session, '/guardians/children', { name: `Loop ${'abcde'[i]!}`, born: bornYearsAgo(5) });
      said.push(made.status);
      if (made.status === 201) expect((await post(one.session, `/guardians/${String(made.data['link'])}/end`, {})).status).toBe(200);
    }
    expect(said).toEqual([201, 201, 201, 409, 409]);
  });

  it.skipIf(!available)('an address kept with capitals waits in the list like any other', async () => {
    await f.h.rows(`insert into customers (name, email, born_on) values ('Cap Case', 'Cap.Case@Example.com', '1980-01-01')`);
    const one = await grown('Lists');
    const lines = async () => (await following(one.session)).length;
    const steps: number[] = [];
    for (const email of ['sam@example.com', 'cap.case@example.com', 'nobody.yet@example.com']) {
      expect((await post(one.session, '/guardians/invites', { as: 'child', email })).status).toBe(202);
      steps.push(await lines());
    }
    expect(steps).toEqual([1, 2, 3]);
    // The person kept so, and nobody made beside them.
    expect(await count(`select count(*) as n from customers where lower(email) = 'cap.case@example.com'`)).toBe(1);
    expect(await count(`select count(*) as n from guardian_links where guardian_id = ${String(one.id)} and child_id in (select id from customers where name = 'Cap Case')`)).toBe(1);
  });

  it.skipIf(!available)('a teenager who deletes their details ends what a guardian pays for them, with the paid period', async () => {
    const key = await f.memberRow(4, 1);
    const paid = await f.member({ customerKey: '4', payerKey: '1', memberKey: key } as never);
    const theirs = await f.memberRow(1, null);
    const own = await f.member({ customerKey: '1', memberKey: theirs } as never);
    const ida = await f.g.signIn('ida@example.com');
    const gone = await f.g.request('DELETE', '/account', { session: ida });
    expect(gone.statusCode, gone.body).toBe(200);
    expect((await row('customers', 4))['email']).toBeNull();
    const after = (await f.repo().get(paid.id))!;
    expect(after).toMatchObject({ cancelAtPeriodEnd: true, status: 'cancelling', payerKey: '1' });
    expect(after.paidThrough).toBe(paid.paidThrough);
    // The guardian's own runs on.
    expect(await f.repo().get(own.id)).toMatchObject({ cancelAtPeriodEnd: false, status: 'active' });
  });
});

describe.runIf(LEGS[0]![1])('a link that works for a week', () => {
  it('and a count of thirty days outlast the daily clean-up, which takes what has run out', async () => {
    const f = await openFamily(LEGS[0]![0], withClasses);
    try {
      const repo = publicChallengesRepo(f.h.meta);
      const DAY = 86_400_000;
      const at = Date.now();
      const keyId = (f.h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!;
      const base = { keyId, ref: 'r', destinationHash: 'd', codeHash: 'c', sessionId: null, purpose: 'child-login', subject: 'child:x' };
      await repo.create({ ...base, expiresAt: at + 4 * DAY }, at - 3 * DAY);
      await repo.create({ ...base, subject: 'child:y', expiresAt: at - 2.5 * DAY }, at - 3 * DAY);
      await repo.purgeBefore(at - 2 * DAY);
      expect(await repo.openFor('child:x', 'child-login', at)).not.toBeNull();
      expect(await f.h.meta.db.selectFrom('adminium_public_challenges').select('id').where('subject', '=', 'child:y').execute()).toEqual([]);
      const month = { purpose: 'family-mail', windowMs: 30 * DAY, max: 2 };
      expect([await repo.chargeWindow('s', keyId, month, at), await repo.chargeWindow('s', keyId, month, at)]).toEqual([true, true]);
      await repo.purgeBefore(at - 2 * DAY);
      expect(await repo.chargeWindow('s', keyId, month, at)).toBe(false);
      await repo.refundWindow('s', month, at);
      expect(await repo.chargeWindow('s', keyId, month, at)).toBe(true);
      expect(await repo.chargeWindow('s', keyId, month, at + 30 * DAY)).toBe(true);
    } finally {
      await f.close();
    }
  }, 120_000);
  it('says so where a child of rows for families would be read past them', () => {
    const said = validateManifest(
      familyManifest((doc) => {
        withClasses(doc);
        void guardiansOf(doc);
        (doc['publicAccess'] as Doc[]).push({ table: 'signups', name: 'of-kids', methods: ['GET'], select: ['id'], visibleWith: { table: 'classes', via: 'class_id', entry: 'kids' }, level: 'verified' });
      }),
    );
    expect(said.ok ? '' : said.issues.map((one) => one.message).join('\n')).toContain('rows for families');
  });
});
