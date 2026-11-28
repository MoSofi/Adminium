// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN ADDRESS THAT ALREADY HAS AN ACCOUNT. An active one is asked, and only its
 * own holder can say yes. A stopped one comes back only by a rehire naming the
 * row it last held, with nothing of how it used to sign in.
 */
import { calendarFeedsRepo, jobsRepo, LEAVE_FEED_TABLE, personLinksRepo, rolesRepo, usersRepo, type User } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PEOPLE_ACCESS_END_JOB } from '../src/people-accounts/end-access.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const url = '/api/v1/apps/hr/people/invite';
const confirmUrl = '/api/v1/me/person-link/confirm';
const NEW_PASSWORD = 'Correct-Horse-Battery-9!';
type Result = { row: string; outcome: string; reason?: string; userId?: string; emailSent?: boolean; slip?: { token: string } };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an address that already has an account [${dialect}]`, () => {
    let s: WholeServer;
    let hash: string;
    let next = 500;
    let calls = 0;
    let ended = 0;
    const ip = (): string => {
      calls += 1;
      return `10.74.${String(dialect.length)}.${String(calls % 250)}`;
    };
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const holderOf = async (key: string): Promise<unknown> => (await s.rows(`SELECT user_id AS who FROM ${real('employees')} WHERE id = ${key}`))[0]?.['who'] ?? null;

    async function row(email: string | null): Promise<string> {
      next += 1;
      await s.rows(`INSERT INTO ${real('employees')} (id, work_email) VALUES (${String(next)}, ${email === null ? 'NULL' : `'${email}'`})`);
      return String(next);
    }
    /** An account of its own, signed in, holding these roles and on no row. */
    async function account(roles: readonly string[] = []): Promise<{ user: User; cookie: string }> {
      next += 1;
      const user = await usersRepo(s.meta).create({ email: `a${String(next)}@example.test`, name: `A ${String(next)}`, passwordHash: hash });
      for (const role of roles) await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug(role))!.id);
      const login = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: ip(), payload: { email: user.email, password: ADMIN_PASSWORD } });
      expect(login.statusCode, login.body).toBe(200);
      return { user, cookie: sessionCookie(login.headers['set-cookie']) };
    }
    async function invite(line: Record<string, unknown>): Promise<Result> {
      const res = await s.send('hana', 'POST', url, { rows: [line] });
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { results: Result[] }).results[0]!;
    }
    const confirm = (cookie: string, token: string) => s.app.inject({ method: 'POST', url: confirmUrl, headers: { cookie }, payload: { token } });
    /** Asked with the mail's link read back from the queue. */
    async function ask(key: string, email: string): Promise<string> {
      await s.emails();
      const got = await invite({ row: key });
      expect(got).toMatchObject({ outcome: 'confirm-sent', emailSent: true });
      expect(got.slip).toBeUndefined();
      const mail = (await s.emails()).find((one) => one.to === email);
      const token = /confirm-person\/([A-Za-z0-9_-]+)/.exec(JSON.stringify(mail))?.[1];
      expect(token).toBeTruthy();
      return token!;
    }
    /** A leaver, as the leaving run leaves them, whose row was `key`. */
    async function leaver(): Promise<{ user: User; key: string }> {
      const { user } = await account(['hr-employee']);
      const key = await row(user.email);
      await s.rows(`UPDATE ${real('employees')} SET user_id = '${user.id}' WHERE id = ${key}`);
      const installId = (await rolesRepo(s.meta).findBySlug('hr-employee'))!.manifestId!;
      const opened = await personLinksRepo(s.meta).open({ installId, tableRef: s.t('employees'), rowKey: key, userId: user.id });
      expect(opened.ok).toBe(true);
      if (opened.ok) await personLinksRepo(s.meta).markLinked(opened.link.id);
      await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
      ended += 1;
      await jobsRepo(s.meta).enqueue({ kind: PEOPLE_ACCESS_END_JOB, payload: {}, dedupeKey: `${PEOPLE_ACCESS_END_JOB}:rehire${String(ended)}`, maxAttempts: 1 });
      await s.jobs();
      const after = (await usersRepo(s.meta).findById(user.id))!;
      expect(after).toMatchObject({ status: 'suspended', accessEndsAt: null });
      expect(await holderOf(key)).toBeNull();
      return { user: after, key };
    }

    beforeAll(async () => {
      hash = await adminPasswordHash();
      s = await wholeServer(dialect, peopleApp(), { smtp: true, people: { hana: ['hr'], eve: ['employee'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    describe('an active account is asked', () => {
      it('touches no password, and the row is not theirs until they say so', async () => {
        const { user } = await account();
        const key = await row(user.email);
        await ask(key, user.email);
        expect((await usersRepo(s.meta).findById(user.id))!.passwordHash).toBe(user.passwordHash);
        expect(await holderOf(key)).toBeNull();
        expect(await rolesRepo(s.meta).rolesForUser(user.id)).toEqual([]);
        const access = await s.get('hana', `/api/v1/apps/hr/people/access?rows=${key}`);
        expect((access.json() as { people: unknown[] }).people[0]).toMatchObject({ state: 'none', mayIssue: false, why: 'CONFIRM_PENDING' });
      });

      it.each([[['viewer']], [['super-admin']], [['hr-employee', 'viewer']], [['other']]])('an account holding %j is never mailed, and nothing is asked', async (roles) => {
        const other = roles.includes('other') ? await rolesRepo(s.meta).create({ slug: `other-${dialect}-${String(next)}`, name: 'Other', appKey: 'other', manifestId: null, screensOnly: true }) : null;
        const { user } = await account(roles.filter((one) => one !== 'other'));
        if (other !== null) await rolesRepo(s.meta).assignToUser(user.id, other.id);
        const key = await row(user.email);
        await s.emails();
        expect(await invite({ row: key })).toEqual({ row: key, outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
        expect(await s.mailOff(() => invite({ row: key, deliver: 'slip' }))).toEqual({ row: key, outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
        expect((await s.emails()).filter((one) => one.to === user.email)).toEqual([]);
        expect(await personLinksRepo(s.meta).findForRow({ installId: (await rolesRepo(s.meta).findBySlug('hr-employee'))!.manifestId!, tableRef: s.t('employees'), rowKey: key })).toBeNull();
      });

      it('whoever runs the server is never mailed', async () => {
        const owner = (await usersRepo(s.meta).findById(s.ids['owner']!))!;
        const key = await row(owner.email);
        await s.emails();
        expect(await invite({ row: key })).toMatchObject({ outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
        expect((await s.emails()).filter((one) => one.to === owner.email)).toEqual([]);
      });

      it('a link asked before the account gained a console role links nothing', async () => {
        const { user, cookie } = await account();
        const key = await row(user.email);
        const token = await ask(key, user.email);
        await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug('viewer'))!.id);
        expect((await confirm(cookie, token)).statusCode).toBe(410);
        expect(await holderOf(key)).toBeNull();
        expect((await rolesRepo(s.meta).rolesForUser(user.id)).map((one) => one.slug)).toEqual(['viewer']);
      });

      it('HR can do nothing to the account through a row it has only been asked about', async () => {
        const { user } = await account(['hr-employee']);
        const key = await row(user.email);
        await ask(key, user.email);
        for (const res of [await s.send('hana', 'POST', `/api/v1/apps/hr/people/${key}/suspend`), await s.send('hana', 'POST', `/api/v1/apps/hr/people/${key}/sign-in-link`, { deliver: 'slip' })]) {
          expect(said(res)).toBe('409 CONFLICT');
        }
        expect((await usersRepo(s.meta).findById(user.id))!.status).toBe('active');
      });

      it('only that account can confirm, and another\'s try does not spend the link', async () => {
        const { user, cookie } = await account();
        const stranger = await account();
        const key = await row(user.email);
        const token = await ask(key, user.email);
        expect((await confirm(stranger.cookie, token)).statusCode).toBe(410);
        expect((await s.app.inject({ method: 'POST', url: confirmUrl, payload: { token } })).statusCode).toBe(401);
        const yes = await confirm(cookie, token);
        expect(yes.statusCode, yes.body).toBe(200);
        expect(yes.json()).toEqual({ row: key });
        expect(await holderOf(key)).toBe(user.id);
        expect((await rolesRepo(s.meta).rolesForUser(user.id)).map((role) => role.slug)).toEqual(['hr-employee']);
        expect((await confirm(cookie, token)).statusCode).toBe(410);
      });

      it('a corrected address replaces the question, and the first link dies', async () => {
        const wrong = await account();
        const right = await account();
        const key = await row(wrong.user.email);
        const token = await ask(key, wrong.user.email);
        await s.rows(`UPDATE ${real('employees')} SET work_email = '${right.user.email}' WHERE id = ${key}`);
        const second = await ask(key, right.user.email);
        expect((await confirm(wrong.cookie, token)).statusCode).toBe(410);
        expect((await confirm(right.cookie, second)).statusCode).toBe(200);
        expect(await holderOf(key)).toBe(right.user.id);
      });

      it('an account already on another row of the table is refused', async () => {
        const { user, cookie } = await account();
        const first = await row(user.email);
        expect((await confirm(cookie, await ask(first, user.email))).statusCode).toBe(200);
        const second = await row(user.email);
        expect(await invite({ row: second })).toMatchObject({ outcome: 'refused', reason: 'ACCOUNT_HAS_ANOTHER' });
      });
    });

    describe('a stopped account comes back only as a rehire', () => {
      it('with no rehire named, the address is somebody else\'s', async () => {
        const { user } = await leaver();
        expect(await invite({ row: await row(user.email) })).toMatchObject({ outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
      });

      it('naming a row it never held changes nothing', async () => {
        const { user } = await leaver();
        const other = await leaver();
        expect(await invite({ row: await row(user.email), rehireOf: other.key })).toMatchObject({ outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
        expect((await usersRepo(s.meta).findById(user.id))!).toMatchObject({ status: 'suspended', passwordHash: user.passwordHash });
      });

      it('on a new row: nothing of the old sign-in survives, and the invitation opens it', async () => {
        const { user, key } = await leaver();
        await s.meta.db.updateTable('adminium_users').set({ totpSecretEncrypted: 'sealed', totpEnabled: 1 as never, recoveryCodes: '["x"]' as never }).where('id', '=', user.id).execute();
        // The leave feed they had before they left.
        const feed = { connectionId: s.connectionId, appKey: 'hr', tableName: LEAVE_FEED_TABLE, rowKey: user.id };
        await calendarFeedsRepo(s.meta).ensure(feed, Date.now());
        const back = await row(user.email);
        const got = await s.mailOff(() => invite({ row: back, rehireOf: key, deliver: 'slip' }));
        expect(got).toMatchObject({ outcome: 'invited', userId: user.id });
        const fresh = (await usersRepo(s.meta).findById(user.id))!;
        expect(fresh).toMatchObject({ status: 'invited', passwordHash: null, totpSecretEncrypted: null, totpEnabled: false, recoveryCodes: null, accessEndsAt: null, credentialIssuedBy: s.ids['hana'] });
        expect((await rolesRepo(s.meta).rolesForUser(user.id)).map((role) => role.slug)).toEqual(['hr-employee']);
        expect((await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: ip(), payload: { email: user.email, password: ADMIN_PASSWORD } })).statusCode).toBe(401);
        expect((await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: ip(), payload: { token: got.slip!.token, newPassword: NEW_PASSWORD } })).statusCode).toBe(200);
        expect(await holderOf(back)).toBe(user.id);
        expect(await calendarFeedsRepo(s.meta).nonceOf(feed)).toBeNull();
      });

      it('on the row they left', async () => {
        const { user, key } = await leaver();
        // While mail is on, a rehire to an address is mailed; a slip is refused and changes nothing.
        const refused = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [{ row: key, rehireOf: key, deliver: 'slip' }] });
        expect(refused.statusCode, refused.body).toBe(409);
        expect(refused.body).toMatch(/"HAS_MAILBOX"/);
        expect((await usersRepo(s.meta).findById(user.id))!).toMatchObject({ status: 'suspended', passwordHash: user.passwordHash });
        const got = await s.mailOff(() => invite({ row: key, rehireOf: key, deliver: 'slip' }));
        expect(got).toMatchObject({ outcome: 'invited', userId: user.id });
        expect((await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: ip(), payload: { token: got.slip!.token, newPassword: NEW_PASSWORD } })).statusCode).toBe(200);
        expect(await holderOf(key)).toBe(user.id);
      });

      it('never for an account holding a console role', async () => {
        const { user, key } = await leaver();
        await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug('viewer'))!.id);
        expect(await invite({ row: await row(user.email), rehireOf: key })).toMatchObject({ outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
        expect((await usersRepo(s.meta).findById(user.id))!).toMatchObject({ status: 'suspended', passwordHash: user.passwordHash });
      });
    });
  });
}
