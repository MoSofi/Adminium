// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ONE END-OF-ACCESS RULE. From the moment an account's date passes it reads as
 * suspended at every door, before the leaving run has been and after it. The
 * run then takes what reading cannot, picks up where a failed run stopped, and
 * never locks out a console account.
 */
import { apiKeysRepo, jobsRepo, manifestsRepo, personLinksRepo, rolesRepo, sessionsRepo, usersRepo, type User } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { PEOPLE_ACCESS_END_JOB, runAccessEnd, type EndAccessDeps } from '../src/people-accounts/end-access.js';
import { peopleDoorOf } from '../src/people-accounts/guard.js';
import { personTableOf, setAccessEnd } from '../src/people-accounts/service.js';
import { generateApiKey } from '../src/rbac/api-keys.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const HOUR = 3_600_000;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`when an account's date passes [${dialect}]`, () => {
    let s: WholeServer;
    let hash: string;
    let made = 0;

    /** A signed-in employee with an API key of their own. */
    async function employee(): Promise<{ user: User; cookie: string; key: string }> {
      made += 1;
      const email = `leaver${String(made)}@hr.test`;
      const user = await usersRepo(s.meta).create({ email, name: `Leaver ${String(made)}`, passwordHash: hash });
      await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug('hr-employee'))!.id);
      const login = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.88.${String(dialect.length)}.${String(made)}`, payload: { email, password: ADMIN_PASSWORD } });
      expect(login.statusCode, login.body).toBe(200);
      const { key, prefix, tokenHash } = generateApiKey();
      await apiKeysRepo(s.meta).create({ name: `key ${String(made)}`, prefix, tokenHash, roleId: (await rolesRepo(s.meta).findBySlug('hr-employee'))!.id, createdBy: user.id });
      return { user, cookie: sessionCookie(login.headers['set-cookie']), key };
    }
    const signIn = (email: string) => s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.89.${String(dialect.length)}.${String(made)}`, payload: { email, password: ADMIN_PASSWORD } });
    const me = (cookie: string) => s.app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } });
    const byKey = (key: string) => s.app.inject({ method: 'GET', url: `/api/v1/data/${s.connectionId}/${s.t('employees')}`, headers: { authorization: `Bearer ${key}` } });
    const deps = (over: Partial<EndAccessDeps> = {}): EndAccessDeps => ({ meta: s.meta, closeConnections: () => undefined, endPersonLinks: () => Promise.resolve(), log: { warn: () => undefined }, ...over });

    beforeAll(async () => {
      hash = await adminPasswordHash();
      s = await wholeServer(dialect, peopleApp(), { people: { hana: ['hr'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('holds until the moment, then reads as suspended, with nothing having run', async () => {
      const { user } = await employee();
      const at = Date.now() + HOUR;
      await usersRepo(s.meta).setAccessEnd(user.id, at);
      expect((await usersRepo(s.meta).findById(user.id))!.status).toBe('active');
      vi.spyOn(Date, 'now').mockReturnValue(at - 1);
      expect((await usersRepo(s.meta).findById(user.id))!.status).toBe('active');
      vi.spyOn(Date, 'now').mockReturnValue(at);
      expect((await usersRepo(s.meta).findById(user.id))!.status).toBe('suspended');
      expect((await usersRepo(s.meta).findByEmail(user.email))!.status).toBe('suspended');
    });

    it('lists agree with the row: a leaver is off "active" and on "suspended", and off a picker', async () => {
      const { user } = await employee();
      await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
      const ids = async (status: User['status']) => (await usersRepo(s.meta).list({ status, limit: 500 })).map((one) => one.id);
      expect(await ids('active')).not.toContain(user.id);
      expect(await ids('suspended')).toContain(user.id);
      const named = await usersRepo(s.meta).named({ statuses: ['active'], q: user.name, limit: 10 });
      expect(named.map((one) => one.id)).not.toContain(user.id);
    });

    it('closes the session, the API key, sign-in and forgot, before the run has been', async () => {
      const { user, cookie, key } = await employee();
      expect((await me(cookie)).statusCode).toBe(200);
      expect((await byKey(key)).statusCode).toBe(200);
      await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
      expect((await me(cookie)).statusCode).toBe(401);
      expect((await byKey(key)).statusCode).toBe(401);
      expect((await signIn(user.email)).statusCode).toBe(401);
      const forgot = await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/forgot', remoteAddress: `10.90.${String(dialect.length)}.${String(made)}`, payload: { email: user.email } });
      expect(forgot.statusCode).toBe(200);
      const links = await s.meta.db.selectFrom('adminium_password_resets').select('id').where('userId', '=', user.id).execute();
      expect(links).toEqual([]);
    });

    it('stays closed after the run, which takes keys, roles, sessions and the link', async () => {
      const { user, cookie, key } = await employee();
      const link = await personLinksRepo(s.meta).open({ installId: (await rolesRepo(s.meta).findBySlug('hr-employee'))!.manifestId!, tableRef: 'leaving', rowKey: user.id, userId: user.id });
      expect(link.ok).toBe(true);
      await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
      await jobsRepo(s.meta).enqueue({ kind: PEOPLE_ACCESS_END_JOB, payload: {}, dedupeKey: `${PEOPLE_ACCESS_END_JOB}:test${String(made)}`, maxAttempts: 1 });
      await s.jobs();
      const after = (await usersRepo(s.meta).findById(user.id))!;
      expect(after).toMatchObject({ status: 'suspended', accessEndsAt: null });
      expect(await rolesRepo(s.meta).rolesForUser(user.id)).toEqual([]);
      expect(await apiKeysRepo(s.meta).unrevokedBy(user.id)).toEqual([]);
      expect(await personLinksRepo(s.meta).liveForUser(user.id)).toEqual([]);
      expect(await sessionsRepo(s.meta).listForUser(user.id)).toEqual([]);
      expect((await me(cookie)).statusCode).toBe(401);
      expect((await byKey(key)).statusCode).toBe(401);
      expect((await signIn(user.email)).statusCode).toBe(401);
    });

    it('a run that failed part way keeps the date, and the next one finishes', async () => {
      const { user } = await employee();
      await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
      const failed = await runAccessEnd(deps({ endPersonLinks: () => Promise.reject(new Error('the source is down')) }));
      expect(failed.failed).toBeGreaterThanOrEqual(1);
      expect((await usersRepo(s.meta).findById(user.id))!.accessEndsAt).not.toBeNull();
      const again = await runAccessEnd(deps());
      expect(again.failed).toBe(0);
      expect((await usersRepo(s.meta).findById(user.id))!.accessEndsAt).toBeNull();
    });

    it('one person failing never stops the others', async () => {
      const first = await employee();
      const second = await employee();
      for (const one of [first, second]) await usersRepo(s.meta).setAccessEnd(one.user.id, Date.now() - 1);
      const tally = await runAccessEnd(deps({ endPersonLinks: (user) => (user.id === first.user.id ? Promise.reject(new Error('this one')) : Promise.resolve()) }));
      expect(tally).toMatchObject({ failed: 1 });
      expect((await usersRepo(s.meta).findById(first.user.id))!.accessEndsAt).not.toBeNull();
      expect((await usersRepo(s.meta).findById(second.user.id))!.accessEndsAt).toBeNull();
      await runAccessEnd(deps());
    });

    it('reinstating a date-ended account works, and the date is gone', async () => {
      const { user } = await employee();
      await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
      expect(said(await s.send('owner', 'PATCH', `/api/v1/users/${user.id}`, { status: 'active' }))).toBe('ok');
      expect((await usersRepo(s.meta).findById(user.id))!).toMatchObject({ status: 'active', accessEndsAt: null });
      expect((await signIn(user.email)).statusCode).toBe(200);
    });

    it.each(['POST', 'PUT'] as const)('a console role given by %s clears the date', async (method) => {
      const { user } = await employee();
      await usersRepo(s.meta).setAccessEnd(user.id, Date.now() + HOUR);
      const viewer = (await rolesRepo(s.meta).findBySlug('viewer'))!;
      const employeeRole = (await rolesRepo(s.meta).findBySlug('hr-employee'))!;
      const res = method === 'POST'
        ? await s.send('owner', 'POST', `/api/v1/users/${user.id}/roles`, { roleId: viewer.id })
        : await s.send('owner', 'PUT', `/api/v1/users/${user.id}/roles`, { roleIds: [employeeRole.id, viewer.id] });
      expect(res.statusCode, res.body).toBe(200);
      expect((await usersRepo(s.meta).findById(user.id))!.accessEndsAt).toBeNull();
    });

    it('an app role given by hand leaves the date alone', async () => {
      const { user } = await employee();
      const at = Date.now() + HOUR;
      await usersRepo(s.meta).setAccessEnd(user.id, at);
      const res = await s.send('owner', 'POST', `/api/v1/users/${user.id}/roles`, { roleId: (await rolesRepo(s.meta).findBySlug('hr-confidential'))!.id });
      expect(res.statusCode, res.body).toBe(200);
      expect((await usersRepo(s.meta).findById(user.id))!.accessEndsAt).toBe(at);
    });

    describe('setting it from a person\'s row', () => {
      const place = async () => {
        const install = (await manifestsRepo(s.meta, { encrypt: (v) => v, decrypt: (v) => v }).list('app')).find((one) => one.row.manifestKey === 'hr')!;
        const door = peopleDoorOf(install)!;
        const peopleDeps = { meta: s.meta, manager: s.manager, viewFor: (id: string) => factsViewFor(s.meta, id) };
        return { peopleDeps, door, person: (await personTableOf(peopleDeps, door))! };
      };
      const rowFor = async (userId: string | null, zone?: string): Promise<string> => {
        made += 1;
        const key = String(5000 + made);
        let location = 'NULL';
        if (zone !== undefined) {
          location = key;
          await s.rows(`INSERT INTO ${s.t('locations').slice(s.t('locations').lastIndexOf('.') + 1)} (id, time_zone) VALUES (${key}, '${zone}')`);
        }
        await s.rows(`INSERT INTO ${s.t('employees').slice(s.t('employees').lastIndexOf('.') + 1)} (id, user_id, location_id) VALUES (${key}, ${userId === null ? 'NULL' : `'${userId}'`}, ${location})`);
        return key;
      };

      it('ends at the end of their last day where they are', async () => {
        const { user } = await employee();
        const rowKey = await rowFor(user.id, 'America/New_York');
        const { peopleDeps, door, person } = await place();
        const set = await setAccessEnd(peopleDeps, { door, person, actorId: s.ids['hana']!, rowKey, lastDay: '2031-07-01' });
        expect(set).toEqual({ userId: user.id, accessEndsAt: Date.UTC(2031, 6, 2, 4) });
        expect((await usersRepo(s.meta).findById(user.id))!.accessEndsAt).toBe(Date.UTC(2031, 6, 2, 4));
        await setAccessEnd(peopleDeps, { door, person, actorId: s.ids['hana']!, rowKey, lastDay: null });
        expect((await usersRepo(s.meta).findById(user.id))!.accessEndsAt).toBeNull();
      });

      it.each(['super-admin', 'viewer'])('refuses an account holding %s, so a date never locks out the owner', async (slug) => {
        const { user } = await employee();
        await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug(slug))!.id);
        const rowKey = await rowFor(user.id);
        const { peopleDeps, door, person } = await place();
        await expect(setAccessEnd(peopleDeps, { door, person, actorId: s.ids['hana']!, rowKey, lastDay: '2031-07-01' })).rejects.toMatchObject({ details: { reason: 'NOT_THIS_APPS_ACCOUNT' } });
        expect((await usersRepo(s.meta).findById(user.id))!.accessEndsAt).toBeNull();
      });

      it('refuses the person setting it on themselves', async () => {
        const { user } = await employee();
        const rowKey = await rowFor(user.id);
        const { peopleDeps, door, person } = await place();
        await expect(setAccessEnd(peopleDeps, { door, person, actorId: user.id, rowKey, lastDay: '2031-07-01' })).rejects.toMatchObject({ details: { reason: 'OWN_ACCOUNT' } });
      });

      it('a row with no account has nothing to end, and a date that is none is refused', async () => {
        const { peopleDeps, door, person } = await place();
        expect(await setAccessEnd(peopleDeps, { door, person, actorId: null, rowKey: await rowFor(null), lastDay: '2031-07-01' })).toEqual({ userId: null, accessEndsAt: null });
        const { user } = await employee();
        await expect(setAccessEnd(peopleDeps, { door, person, actorId: null, rowKey: await rowFor(user.id), lastDay: 'soon' })).rejects.toMatchObject({ details: { reason: 'NOT_A_DAY' } });
      });
    });

    it('a date found on a console account is emptied, and nothing of theirs is stopped', async () => {
      const { user, cookie } = await employee();
      await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug('viewer'))!.id);
      await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
      const tally = await runAccessEnd(deps());
      expect(tally.kept).toBeGreaterThanOrEqual(1);
      expect((await usersRepo(s.meta).findById(user.id))!).toMatchObject({ status: 'active', accessEndsAt: null });
      expect((await rolesRepo(s.meta).rolesForUser(user.id)).map((role) => role.slug)).toContain('viewer');
      expect((await me(cookie)).statusCode).toBe(200);
    });
  });
}
