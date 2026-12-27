// SPDX-License-Identifier: MIT
/**
 * A CHILD WITH NO ADDRESS ON THE PRIVACY PAGE, through the whole server on
 * SQLite, Postgres and MySQL: found under their guardian's address, and
 * downloaded and erased by themself: a line of the one list, with a tick of its own.
 *
 * What must hold: nobody is reached who is not a child of the person named;
 * the guardian and the other children keep every word; nothing of the child
 * is left where a person reads it; the membership somebody else pays for ends
 * with what was paid; and nobody acts for a child who is gone.
 */
import { rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { addingFamily, bornYearsAgo, identityOf } from './family-app.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.9' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
type Line = { id: string; by: string; name: string | null; link?: string };

describe.each(LEGS)('a child on the Privacy page — %s', (dialect, available) => {
  let f: Family;
  let cookie = '';
  let other = '';
  let ip = 0;
  const post = async (path: string, payload: Doc, as = cookie) => {
    const res = await f.shop.composed.app.inject({ method: 'POST', url: `/api/v1/privacy${path}`, remoteAddress: `10.81.${String(Math.floor(ip / 200))}.${String((ip++ % 200) + 1)}`, headers: { cookie: as }, payload });
    const body = res.json() as { data?: Doc; error?: { code: string; details?: { reason?: string } } };
    return { status: res.statusCode, raw: res.body, data: body.data ?? {}, why: body.error?.details?.reason ?? body.error?.code ?? null };
  };
  const peopleOf = async (address: string) => (await post('/find', { address })).data['people'] as Line[];
  const childrenOf = async (address: string) => (await peopleOf(address)).filter((one) => one.by === 'child');
  const row = async (table: string, id: unknown) => (await f.h.rows(`select * from ${table} where id = ${String(id)}`))[0]!;
  let membership = '';
  /** The memberships table by the name people read, never the one the database keeps. */
  let label = '';
  const tableLabel = (): string => label;

  beforeAll(async () => {
    if (!available) return;
    f = await openFamily(dialect, (doc) => {
      addingFamily(doc);
      identityOf(doc)['forget'] = { columns: ['name', 'email', 'born_on'] };
      doc['people'] = [{ table: 'customers', kind: 'people', name: 'name', email: 'email' }];
      // Notes kept while somebody is a member: what the page asks for "still runs".
      const { tables } = doc['requiredSchema'] as { tables: Doc[] };
      (tables.find((one) => one['ref'] === 'memberships')!['columns'] as Doc[]).push({ ref: 'ended_at', type: 'timestamptz', nullable: true });
      tables.push({ ref: 'member_notes', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'customer_id', type: 'fk', references: 'customers' }, { ref: 'made_at', type: 'timestamptz' }] });
      doc['recordClasses'] = [{ key: 'notes', label: { 'en-US': 'Notes' }, tables: ['member_notes'], person: { member_notes: 'customer_id' }, keep: { n: 30, unit: 'days', from: ['made_at'], while: [{ table: 'memberships', person: 'customer_id', open: { column: 'status', in: ['pending', 'scheduled', 'trial', 'active', 'past_due', 'paused', 'ending'] }, ended: 'ended_at' }] }, then: 'delete' }];
    });
    await f.h.rows('insert into settings (id, adult_age, login_age) values (1, 18, 16)');
    await f.h.rows(`update customers set born_on = '${bornYearsAgo(8, 40)}' where id in (2, 3)`);
    const users = usersRepo(f.h.meta);
    const signIn = async (email: string, owner: boolean) => {
      const user = await users.create({ email, name: 'Owner', passwordHash: await adminPasswordHash() });
      if (owner) await rolesRepo(f.h.meta).assignToUser(user.id, (await rolesRepo(f.h.meta).findBySlug('super-admin'))!.id);
      const res = await f.shop.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.82.0.${String((ip += 1))}`, payload: { email, password: ADMIN_PASSWORD } });
      return sessionCookie(res.headers['set-cookie']);
    };
    cookie = await signIn('owner@studio.dev', true);
    other = await signIn('nobody@studio.dev', false);
    const key = await f.memberRow(2, 1);
    const model = (await snapshotsRepo(f.h.meta).latest(f.h.connectionId))!.schema as unknown as string | { tables: { name: string; label?: string }[] };
    const { tables } = (typeof model === 'string' ? JSON.parse(model) : model) as { tables: { name: string; label?: string }[] };
    const members = tables.find((one) => one.name.endsWith('memberships'))!;
    label = members.label ?? members.name;
    membership = (await f.member({ customerKey: '2', memberKey: key, payerKey: '1' } as never)).id;
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('lists a guardian’s children who have no address, and nobody else’s', async () => {
    const mine = await childrenOf('gus@example.com');
    // Ida has an address of her own: she is found by it.
    expect(mine.map((one) => [one.name, one.link])).toEqual([['Lea Berg', 'active'], ['Tim Berg', 'active']]);
    // Only invited: shown as not confirmed.
    expect((await childrenOf('sam@example.com')).map((one) => [one.name, one.link])).toEqual([['Lea Berg', 'waiting']]);
    expect(await childrenOf('ida@example.com')).toEqual([]);
    expect(await childrenOf('stranger@example.com')).toEqual([]);
  });

  it.skipIf(!available)('lists them though the guardian gave no name', async () => {
    await f.h.rows('update customers set name = null where id = 1');
    expect((await childrenOf('gus@example.com')).map((one) => one.name)).toEqual(['Lea Berg', 'Tim Berg']);
    await f.h.rows(`update customers set name = 'Gus Berg' where id = 1`);
  });

  it.skipIf(!available)('reaches a child of that person and no other row', async () => {
    const [lea] = await childrenOf('gus@example.com');
    const people = [lea!.id];
    // Ticked on another person's list, or with an id nobody has: nobody is taken.
    for (const [address, ids] of [['ida@example.com', people], ['gus@example.com', ['0'.repeat(lea!.id.length)]]] as const) {
      for (const [path, more] of [['/erase/preview', {}], ['/exports', {}], ['/erase', { confirm: 'Lea Berg' }]] as const) expect(await post(path, { address, people: ids, ...more }), `${address} ${path}`).toMatchObject({ status: 409, why: 'people-changed' });
    }
    expect((await post('/erase/preview', { address: 'gus@example.com', people }, other)).status).toBe(403);
    // The guardian's address, or a sister's name, confirms nothing.
    for (const confirm of ['gus@example.com', 'Tim Berg']) expect(await post('/erase', { address: 'gus@example.com', people, confirm })).toMatchObject({ status: 409, why: 'confirm-mismatch' });
    expect((await row('customers', 2))['name']).toBe('Lea Berg');
  });

  it.skipIf(!available)('downloads the child’s own data alone', async () => {
    const [lea] = await childrenOf('gus@example.com');
    const asked = await post('/exports', { address: 'gus@example.com', people: [lea!.id] });
    expect(asked.status, asked.raw).toBe(202);
    const job = await f.h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'privacy.export').where('status', '=', 'pending').executeTakeFirstOrThrow();
    // What waits in the queue names the row, and no person.
    expect(JSON.stringify(job.payload)).not.toMatch(/Lea|gus@/);
    const handler = f.shop.composed.jobs.registry.get('privacy.export')!;
    expect(await handler.run(handler.schema.parse(typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload), {} as never)).toMatchObject({ state: 'ready' });
    const file = await f.shop.composed.app.inject({ method: 'GET', url: `/api/v1/privacy/exports/${String(asked.data['id'])}/download`, remoteAddress: '10.83.0.1', headers: { cookie } });
    expect(file.statusCode).toBe(200);
    const text = Object.values(unzipSync(new Uint8Array(file.rawPayload))).map((one) => strFromU8(one)).join('\n');
    expect(text).toContain('Lea Berg');
    expect(text).not.toMatch(/Tim Berg|Sam Holt/);
  });

  it.skipIf(!available)('erases the child, says what stays, and ends the links to them', async () => {
    const [lea] = await childrenOf('gus@example.com');
    const body = { address: 'gus@example.com', people: [lea!.id] };
    const preview = await post('/erase/preview', body);
    expect(preview.status, preview.raw).toBe(200);
    expect(preview.data['found']).toBe(true);
    expect((preview.data['goes'] as Doc[]).find((one) => one['kind'] === 'people')).toMatchObject({ count: 1 });
    expect((preview.data['stays'] as Doc[]).find((one) => one['kind'] === 'memberships')).toMatchObject({ reason: 'live-membership', count: 1, app: expect.any(String), label: tableLabel(), holds: 'payer' });
    // The erasure ends it, so it is not said to run on.
    expect(preview.data['running']).toEqual([]);
    // Nothing written by asking.
    expect((await row('customers', 2))['name']).toBe('Lea Berg');

    const gus = await f.g.signIn('gus@example.com');
    const done = await post('/erase', { ...body, confirm: '  lea  BERG ' });
    expect(done.status, done.raw).toBe(200);
    expect(done.data['counts']).toMatchObject({ 'guardian-links': 2 });
    const child = await row('customers', 2);
    expect(child['name']).not.toBe('Lea Berg');
    expect(child['born_on']).toBeNull();
    // The guardian, and the other children, as they were.
    expect([(await row('customers', 1))['name'], (await row('customers', 1))['email'], (await row('customers', 3))['name'], (await row('customers', 4))['name']]).toEqual(['Gus Berg', 'gus@example.com', 'Tim Berg', 'Ida Berg']);
    expect((await f.h.rows('select state from guardian_links where child_id = 2')).map((one) => one['state'])).toEqual(['ended', 'ended']);
    expect((await row('guardian_links', 2))['state']).toBe('active');
    // It ends with what was paid, and nobody acts for them any more.
    expect(await f.repo().get(membership)).toMatchObject({ cancelAtPeriodEnd: true, cancelledBy: 'member' });
    expect((await f.g.request('GET', '/age?for=2', { session: gus })).statusCode).toBe(403);
    // Not a name of theirs in the log, nor in the download made a moment ago.
    const log = JSON.stringify(await f.h.meta.db.selectFrom('adminium_audit_log').selectAll().execute());
    expect(log).not.toContain('Lea Berg');
    expect((await f.h.meta.db.selectFrom('adminium_privacy_exports').selectAll().execute()).length).toBe(0);
    // Run again: the same row, and nothing left to change.
    const again = (await childrenOf('gus@example.com')).find((one) => one.link === 'ended')!;
    expect((await post('/erase', { ...body, people: [again.id], confirm: again.name ?? 'gus@example.com' })).status).toBe(200);
  });

  it.skipIf(!available)('empties the own row of somebody who pays for themself at once, and leaves the address on the membership until it ends', async () => {
    const key = await f.memberRow(4, null);
    await f.h.rows(`update memberships set email = 'ida@example.com' where id = ${key}`);
    const own = await f.member({ customerKey: '4', memberKey: key, payerKey: null } as never);
    const preview = await post('/erase/preview', { address: 'ida@example.com' });
    expect((preview.data['stays'] as Doc[]).filter((one) => one['kind'] === 'memberships')).toMatchObject([{ count: 1, label, holds: 'address' }]);
    const done = await post('/erase', { address: 'ida@example.com', confirm: 'ida@example.com' });
    expect(done.status, done.raw).toBe(200);
    expect((done.data['kept'] as Doc[]).filter((one) => one['kind'] === 'memberships')).toMatchObject([{ count: 1, label, holds: 'address' }]);
    expect(await row('customers', 4)).toMatchObject({ email: null });
    expect((await row('customers', 4))['name']).not.toBe('Ida Berg');
    expect((await row('memberships', key))['email']).toBe('ida@example.com');
    expect(await f.repo().get(own.id)).toMatchObject({ cancelAtPeriodEnd: true });
  });
});
