// SPDX-License-Identifier: MIT
/**
 * Two short answers for a membership's staff, on SQLite, Postgres and MySQL,
 * as the people who ask. How many cancellations for a serious reason wait: a
 * number for the roles the app names, among the members they reach, and not a
 * word more. And every price that waits for a yes, with its answer, by plan
 * and a page at a time, for whoever manages payments. And one member, seen and
 * paused by a front desk that opens only the app's screens.
 */
import { validateManifest } from '@adminium/manifest';
import { rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { familyManifest, openFamily, type Family } from './memberships-family.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.9' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const requestsOf = (doc: Doc) => (doc['memberships'] as Doc[])[0]!['requests'] as Doc;

/** Members belong to whoever looks after them; a manager and a trainer reach their own, and the manager is told the number. */
function withRoles(doc: Doc): void {
  const members = (doc['requiredSchema'] as { tables: { ref: string; columns: Doc[]; belongs?: unknown }[] }).tables.find((one) => one.ref === 'memberships')!;
  members.columns.push({ ref: 'looked_after_by', type: 'text', maxLength: 64, nullable: true, rules: { staff: true } });
  members.belongs = [{ column: 'looked_after_by' }];
  const role = (key: string) => ({ key, name: key, permissions: ['app:@:staff', 'table:@memberships:read'], limits: { memberships: { rows: { read: { reach: 'own' } } } } });
  doc['roles'] = [...((doc['roles'] as Doc[] | undefined) ?? []), role('manager'), role('trainer'), { ...role('desk'), screensOnly: true, permissions: [...role('desk').permissions, 'memberships:@:manage'] }];
  requestsOf(doc)['counted'] = ['manager'];
  doc['compatibility'] = { minAdminiumVersion: '0.4.9' };
}

describe('the word', () => {
  it('names the app\u2019s own roles, each once', () => {
    const issues = (counted: string[]) => {
      const said = validateManifest(familyManifest((doc) => { withRoles(doc); requestsOf(doc)['counted'] = counted; }));
      return said.ok ? '' : said.issues.map((one) => one.message).join('\n');
    };
    expect(issues(['manager', 'trainer'])).toBe('');
    expect(issues(['owner'])).toContain('"owner" is not one of the app\'s roles');
    expect(issues(['manager', 'manager'])).toContain('each role is named once');
  });
});

describe.each(LEGS)('told to the staff \u2014 %s', (dialect, available) => {
  let f: Family;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const members: { id: string; key: string }[] = [];
  let ip = 0;
  const get = async (who: string, url: string) => {
    const res = await f.shop.composed.app.inject({ method: 'GET', url: `/api/v1/payments/memberships${url}`, remoteAddress: `10.78.0.${String((ip += 1))}`, headers: { cookie: cookies[who]! } });
    return { status: res.statusCode, raw: res.body, data: ((res.json() as { data?: unknown }).data ?? {}) as Doc };
  };

  beforeAll(async () => {
    if (!available) return;
    f = await openFamily(dialect, withRoles);
    const users = usersRepo(f.h.meta);
    const roles = rolesRepo(f.h.meta);
    for (const [who, slug] of [['owner', 'super-admin'], ['manager', 'studio-manager'], ['other', 'studio-manager'], ['trainer', 'studio-trainer'], ['desk', 'studio-desk']] as const) {
      const user = await users.create({ email: `${who}@studio.dev`, name: who, passwordHash: await adminPasswordHash() });
      ids[who] = user.id;
      await roles.assignToUser(user.id, (await roles.findBySlug(slug))!.id);
      const res = await f.shop.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.79.0.${String((ip += 1))}`, payload: { email: user.email, password: ADMIN_PASSWORD } });
      expect(res.statusCode, res.body).toBe(200);
      cookies[who] = sessionCookie(res.headers['set-cookie']);
    }
    await f.h.rows("insert into customers (id, name, email) values (6, 'Ada Lind', 'ada@example.com')");
    // Three members the manager looks after, one the trainer does, one the front desk, one nobody does.
    for (const [customer, after] of [[1, 'manager'], [2, 'manager'], [3, 'manager'], [4, 'trainer'], [5, null], [6, 'desk']] as const) {
      const key = await f.memberRow(customer, null);
      if (after !== null) await f.h.rows(`update memberships set looked_after_by = '${ids[after]!}' where id = ${key}`);
      const made = await f.member({ customerKey: String(customer), memberKey: key } as never);
      members.push({ id: made.id, key });
    }
    const name = f.name();
    for (const one of [members[0]!, members[1]!, members[3]!, members[4]!]) await f.repo().addCancelRequest({ ...name, membershipId: one.id, source: 'page', reason: 'kept shut', address: null, locale: 'en', receivedAt: Date.now(), wishedOn: null, fallbackAt: null } as never);
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('tells a named role the number, of the members it reaches, and nothing else', async () => {
    const said = await get('manager', '/requests/count?app=studio');
    expect(said, said.raw).toMatchObject({ status: 200, data: { waiting: 2 } });
    expect(JSON.parse(said.raw)).toEqual({ data: { waiting: 2 } });
    // The same role, with nobody to look after.
    expect((await get('other', '/requests/count?app=studio')).data).toEqual({ waiting: 0 });
    // Whoever manages payments: all of them.
    expect((await get('owner', '/requests/count?app=studio')).data).toEqual({ waiting: 4 });
    // A role the app does not name, though a member of its own has asked; and the list stays the owner's.
    expect((await get('trainer', '/requests/count?app=studio')).status).toBe(403);
    expect((await get('manager', '/requests/count?app=other')).status).toBe(404);
    expect((await get('manager', '')).status).toBe(403);
  });

  it.skipIf(!available)('lets a front desk that opens only the app\u2019s screens see to a member it reaches, and to no other', async () => {
    const act = async (id: string, action: string, more: Doc = {}) => {
      const res = await f.shop.composed.app.inject({ method: 'POST', url: '/api/v1/payments/memberships/action', remoteAddress: `10.78.1.${String((ip += 1))}`, headers: { cookie: cookies['desk']! }, payload: { id, action, ...more } });
      return { status: res.statusCode, raw: res.body };
    };
    const theirs = members[5]!;
    const seen = await get('desk', `/member?id=${theirs.id}`);
    expect(seen.status, seen.raw).toBe(200);
    expect(seen.data['membership']).toMatchObject({ id: theirs.id });
    expect(seen.data['actions']).toContain('pause');
    expect(seen.data['actions']).not.toContain('cancel-now');
    const paused = await act(theirs.id, 'pause');
    expect(paused.status, paused.raw).toBe(200);
    // A payment manager's action, another's member, and the lists.
    expect((await act(theirs.id, 'cancel-now', { refund: null })).status).toBe(403);
    expect((await act(members[3]!.id, 'pause')).status).toBe(404);
    expect((await get('desk', `/member?id=${members[3]!.id}`)).status).toBe(404);
    for (const list of ['', '/members?settingsId=x', '/requests?settingsId=x', '/requests/count?app=studio']) {
      const refused = await get('desk', list);
      expect([refused.status, (JSON.parse(refused.raw) as { error: { code: string } }).error.code], list).toEqual([403, 'APP_SCREENS_ONLY']);
    }
  });

  it.skipIf(!available)('lists what was offered on a plan and what each said, a page at a time', async () => {
    const repo = f.repo();
    const at = Date.now() - 86_400_000;
    const offer = (i: number, amount: string, when: number) => repo.offerPrice({ membershipId: members[i]!.id, amount, previous: '30.00', currency: 'EUR', movesFrom: when + 40 * 86_400_000, offeredBy: ids['owner']! } as never, when);
    const yes = await offer(0, '33.00', at);
    await repo.acceptOffer(yes.id, at + 1000);
    await offer(1, '33.00', at);
    await offer(2, '32.00', at - 5000);
    // Offered again: the newest alone. Taken back: none.
    await offer(2, '34.00', at + 2000);
    await offer(3, '33.00', at);
    await repo.closeOffers(members[3]!.id);
    // Said yes once, and offered another since: the open one.
    const old = await offer(4, '31.00', at - 9000);
    await repo.acceptOffer(old.id, at - 8000);
    await offer(4, '35.00', at + 3000);
    const settings = (await repo.settingsOfApp(f.h.connectionId, 'studio'))[0]!;
    const base = `/price-offers?settingsId=${settings.id}&plan=7`;
    const all = await get('owner', base);
    expect(all.status, all.raw).toBe(200);
    const lines = all.data['offers'] as { memberKey: string; amount: string; acceptedAt: string | null }[];
    expect(lines.map((one) => [one.memberKey, one.amount, one.acceptedAt !== null]).slice(0, 2)).toEqual([[members[4]!.key, '35.00', false], [members[2]!.key, '34.00', false]]);
    expect(lines.slice(2).map((one) => [one.memberKey, one.acceptedAt !== null]).sort()).toEqual([[members[0]!.key, true], [members[1]!.key, false]].sort());
    expect(all.data['next']).toBeNull();
    // A page of one after another: each once, and the last says so.
    const seen: string[] = [];
    let after: string | null = '';
    while (after !== null && seen.length < 9) {
      const page = await get('owner', `${base}&limit=1${after === '' ? '' : `&after=${after}`}`);
      seen.push(...(page.data['offers'] as { memberKey: string }[]).map((one) => one.memberKey));
      after = page.data['next'] as string | null;
    }
    expect(seen).toEqual(lines.map((one) => one.memberKey));
    expect((await get('owner', `/price-offers?settingsId=${settings.id}&plan=8`)).data['offers']).toEqual([]);
    expect((await get('manager', base)).status).toBe(403);
  });
});
