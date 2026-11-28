// SPDX-License-Identifier: AGPL-3.0-only
/**
 * HR STOPS AN ORDINARY PERSON, OR GIVES THEM A NEW WAY IN, AND NOBODY ELSE. A
 * link for an active person ends what is open and is marked as handed; forgot
 * cannot kill it, and it dies when the person gains a role or its issuer stops.
 * A printed slip is only for somebody with no mailbox; whoever spends one, the
 * person is told on their next sign-in until they dismiss it.
 */
import { apiKeysRepo, auditRepo, passwordResetsRepo, rolesRepo, sessionsRepo, settingsRepo, signInKey, usersRepo, type User } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { generateApiKey } from '../src/rbac/api-keys.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const NEW_PASSWORD = 'Correct-Horse-Battery-9!';
const NO = 'PEOPLE_ASK_ROLES_MANAGER';
type Link = { emailSent: boolean; slip?: { token: string; expiresAt: number } };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`suspending and issuing a link [${dialect}]`, () => {
    let s: WholeServer;
    let hash: string;
    let next = 300;
    let calls = 0;
    const ip = (): string => {
      calls += 1;
      return `10.73.${String(dialect.length)}.${String(calls % 250)}`;
    };
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);

    /** An account holding these roles, with a row naming it: by default one with no mailbox, who signs in with a name. */
    async function person(roles: readonly string[], mailbox = false): Promise<{ key: string; user: User; cookie: string }> {
      next += 1;
      const key = String(next);
      const user = await usersRepo(s.meta).create({ email: mailbox ? `p${key}@example.test` : signInKey(`p${key}.${dialect}`), name: `P ${key}`, passwordHash: hash });
      for (const role of roles) await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug(role))!.id);
      await s.rows(`INSERT INTO ${real('employees')} (id, user_id, work_email) VALUES (${key}, '${user.id}', ${mailbox ? `'${user.email}'` : 'NULL'})`);
      const login = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: ip(), payload: { email: user.email, password: ADMIN_PASSWORD } });
      expect(login.statusCode, login.body).toBe(200);
      return { key, user, cookie: sessionCookie(login.headers['set-cookie']) };
    }
    const suspend = (who: string, key: string) => s.send(who, 'POST', `/api/v1/apps/hr/people/${key}/suspend`);
    const issue = (who: string, key: string, deliver: 'mail' | 'slip' = 'slip') => s.send(who, 'POST', `/api/v1/apps/hr/people/${key}/sign-in-link`, { deliver });
    const redeem = (token: string) => s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: ip(), payload: { token, newPassword: NEW_PASSWORD } });
    const reasonOf = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;
    const slipOf = async (who: string, key: string): Promise<string> => {
      const res = await issue(who, key);
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as Link).slip!.token;
    };

    beforeAll(async () => {
      hash = await adminPasswordHash();
      s = await wholeServer(dialect, peopleApp(), { smtp: true, people: { hana: ['hr'], olive: ['hr-own'], eve: ['employee'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('HR suspends an employee: session and keys stop, and asking again changes nothing', async () => {
      const { key, user, cookie } = await person(['hr-employee']);
      const made = generateApiKey();
      await apiKeysRepo(s.meta).create({ name: 'theirs', prefix: made.prefix, tokenHash: made.tokenHash, roleId: (await rolesRepo(s.meta).findBySlug('hr-employee'))!.id, createdBy: user.id });
      const res = await suspend('hana', key);
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json()).toEqual({ state: 'suspended' });
      expect((await usersRepo(s.meta).findById(user.id))!.status).toBe('suspended');
      expect((await s.app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } })).statusCode).toBe(401);
      expect(await apiKeysRepo(s.meta).unrevokedBy(user.id)).toEqual([]);
      expect((await suspend('hana', key)).json()).toEqual({ state: 'suspended' });
    });

    it.each([[['hr-hr']], [['hr-confidential']], [['hr-employee', 'hr-confidential']], [['viewer']], [['super-admin']]])('HR can neither stop nor issue a link for %j', async (roles) => {
      const { key, user } = await person(roles);
      for (const res of [await suspend('hana', key), await issue('hana', key)]) {
        expect(said(res), res.body).toBe('403 FORBIDDEN');
        expect(reasonOf(res.body)).toBe(NO);
      }
      expect((await usersRepo(s.meta).findById(user.id))!.status).toBe('active');
      expect(await passwordResetsRepo(s.meta).heldFor([user.id])).toEqual([]);
    });

    it('HR cannot act on their own row', async () => {
      next += 1;
      await s.rows(`INSERT INTO ${real('employees')} (id, user_id) VALUES (${String(next)}, '${s.ids['hana']!}')`);
      expect(reasonOf((await suspend('hana', String(next))).body)).toBe(NO);
      expect(reasonOf((await issue('hana', String(next))).body)).toBe(NO);
    });

    it('a row outside the caller\'s reach is not there, and one with no account says so', async () => {
      const { key } = await person(['hr-employee']);
      expect(said(await suspend('olive', key))).toBe('404 NOT_FOUND');
      expect(said(await issue('olive', key))).toBe('404 NOT_FOUND');
      next += 1;
      await s.rows(`INSERT INTO ${real('employees')} (id) VALUES (${String(next)})`);
      expect(reasonOf((await suspend('hana', String(next))).body)).toBe('NO_ACCOUNT');
    });

    it('somebody without the grant is refused', async () => {
      const { key } = await person(['hr-employee']);
      expect(said(await suspend('eve', key))).toBe('403 FORBIDDEN');
      expect(said(await issue('eve', key))).toBe('403 FORBIDDEN');
    });

    it('a slip for an active person ends what is open, is marked as handed, and opens the account', async () => {
      const { key, user, cookie } = await person(['hr-employee']);
      const token = await slipOf('hana', key);
      expect(await sessionsRepo(s.meta).listForUser(user.id)).toEqual([]);
      expect((await s.app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } })).statusCode).toBe(401);
      const stamped = (await usersRepo(s.meta).findById(user.id))!;
      expect(stamped.credentialIssuedBy).toBe(s.ids['hana']);
      expect(stamped.credentialIssuedAt).not.toBeNull();
      expect((await passwordResetsRepo(s.meta).heldFor([user.id])).map((one) => one.kind)).toEqual(['issued']);
      expect((await redeem(token)).statusCode).toBe(200);
      expect((await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: ip(), payload: { email: user.email, password: NEW_PASSWORD } })).statusCode).toBe(200);
    });

    it('by mail, HR never sees the token, and the account is still marked', async () => {
      const { key, user } = await person(['hr-employee'], true);
      await s.emails();
      const res = await issue('hana', key, 'mail');
      expect(res.json()).toEqual({ emailSent: true });
      expect((await s.emails()).map((one) => one.to)).toContain(user.email);
      expect((await usersRepo(s.meta).findById(user.id))!.credentialIssuedBy).toBe(s.ids['hana']);
    });

    it('a new link retires the one before it', async () => {
      const { key } = await person(['hr-employee']);
      const first = await slipOf('hana', key);
      const second = await slipOf('hana', key);
      expect((await redeem(first)).statusCode).toBe(401);
      expect((await redeem(second)).statusCode).toBe(200);
    });

    it('anyone posting the address to forgot cannot kill a printed slip', async () => {
      const { key, user } = await person(['hr-employee']);
      const token = await slipOf('hana', key);
      const forgot = await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/forgot', remoteAddress: ip(), payload: { email: user.email } });
      expect(forgot.statusCode).toBe(200);
      expect((await redeem(token)).statusCode).toBe(200);
    });

    it('a slip stops working when the person is given another role by hand', async () => {
      const { key, user } = await person(['hr-employee']);
      const token = await slipOf('hana', key);
      const confidential = (await rolesRepo(s.meta).findBySlug('hr-confidential'))!;
      expect((await s.send('owner', 'POST', `/api/v1/users/${user.id}/roles`, { roleId: confidential.id })).statusCode).toBe(200);
      expect((await redeem(token)).statusCode).toBe(401);
    });

    it('a slip stops working when whoever issued it is stopped', async () => {
      const issuer = await person(['hr-hr']);
      s.cookie['issuer'] = issuer.cookie;
      const { key } = await person(['hr-employee']);
      const token = await slipOf('issuer', key);
      expect((await s.send('owner', 'PATCH', `/api/v1/users/${issuer.user.id}`, { status: 'suspended' })).statusCode).toBe(200);
      expect((await redeem(token)).statusCode).toBe(401);
    });

    it('a slip for a suspended person does nothing, and none can be issued', async () => {
      const { key } = await person(['hr-employee']);
      const token = await slipOf('hana', key);
      expect((await suspend('hana', key)).statusCode).toBe(200);
      expect((await redeem(token)).statusCode).toBe(401);
      expect(reasonOf((await issue('hana', key)).body)).toBe('ACCOUNT_STOPPED');
    });

    it('an invited person gets a fresh invitation, and the old one dies', async () => {
      next += 1;
      const key = String(next);
      await s.rows(`INSERT INTO ${real('employees')} (id) VALUES (${key})`);
      const invited = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [{ row: key, signInName: `fresh${key}.${dialect}` }] });
      const first = (invited.json() as { results: { slip: { token: string } }[] }).results[0]!.slip.token;
      const second = await slipOf('hana', key);
      expect((await redeem(first)).statusCode).toBe(401);
      expect((await redeem(second)).statusCode).toBe(200);
    });

    it('somebody with a mailbox gets the link by mail only: a slip is refused, and nothing changes', async () => {
      const { key, user, cookie } = await person(['hr-employee'], true);
      const res = await issue('hana', key, 'slip');
      expect(said(res), res.body).toBe('409 CONFLICT');
      expect(reasonOf(res.body)).toBe('HAS_MAILBOX');
      expect(res.body).not.toMatch(/"token"/);
      expect((await s.app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } })).statusCode).toBe(200);
      expect(await passwordResetsRepo(s.meta).heldFor([user.id])).toEqual([]);
      expect((await usersRepo(s.meta).findById(user.id))!.credentialIssuedAt).toBeNull();
    });

    it('somebody with a mailbox, while no mail can go: refused, and nothing changes', async () => {
      const { key, user, cookie } = await person(['hr-employee'], true);
      const smtp = await settingsRepo(s.meta).get('email.smtp');
      await s.meta.db.deleteFrom('adminium_settings').where('key', '=', 'email.smtp').execute();
      try {
        const res = await issue('hana', key, 'mail');
        expect(reasonOf(res.body), res.body).toBe('MAIL_OFF');
      } finally {
        await settingsRepo(s.meta).set('email.smtp', smtp as never, { updatedBy: null });
      }
      expect((await s.app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } })).statusCode).toBe(200);
      expect(await passwordResetsRepo(s.meta).heldFor([user.id])).toEqual([]);
    });

    it('whoever spends a slip, the person is told on their next sign-in until they dismiss it, and the log says so', async () => {
      const { key, user } = await person(['hr-employee']);
      const token = await slipOf('hana', key);
      const issuedAt = (await usersRepo(s.meta).findById(user.id))!.credentialIssuedAt!;
      expect((await redeem(token)).statusCode).toBe(200);
      const login = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: ip(), payload: { email: user.email, password: NEW_PASSWORD } });
      const cookie = sessionCookie(login.headers['set-cookie']);
      const me = async () => (await s.app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } })).json() as { data: { signInIssued: unknown } };
      expect((await me()).data.signInIssued).toEqual({ at: issuedAt });
      // Their own notifications keep it, in their words.
      const listed = (await s.app.inject({ method: 'GET', url: '/api/v1/me/notifications', headers: { cookie } })).json() as { data: { items?: { kind: string; title: string; readAt: number | null }[] } };
      const items = listed.data.items ?? [];
      expect(items.filter((one) => one.kind === 'account.signin-issued')).toEqual([expect.objectContaining({ title: expect.stringMatching(/^HR issued a sign-in for you on /), readAt: null })]);
      // The log: who it was issued by, on the redemption beside the issue.
      const entries = await auditRepo(s.meta).list({ actorId: user.id, limit: 50 });
      expect(entries.find((one) => one.action === 'password_reset')?.changes).toEqual({ after: { issuedBy: s.ids['hana'], issuedAt } });
      // Dismissed by the person, once; signing in again says nothing more.
      s.cookie[`told${key}`] = cookie;
      const dismissed = await s.send(`told${key}`, 'POST', '/api/v1/me/sign-in-issued/dismiss');
      expect(dismissed.statusCode, dismissed.body).toBe(200);
      expect((await me()).data.signInIssued).toBeNull();
      expect((await auditRepo(s.meta).list({ actorId: user.id, limit: 50 })).map((one) => one.action)).toContain('signin_issued_dismissed');
    });

    it('a link mailed to them tells them too; their own forgot-password link never does', async () => {
      const { key, user } = await person(['hr-employee'], true);
      await s.emails();
      expect((await issue('hana', key, 'mail')).json()).toEqual({ emailSent: true });
      const mailed = (await s.emails()).find((one) => one.to === user.email);
      const token = /reset\/([A-Za-z0-9_-]+)/.exec(JSON.stringify(mailed))![1]!;
      expect((await redeem(token)).statusCode).toBe(200);
      const signIn = async (password: string) => sessionCookie((await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: ip(), payload: { email: user.email, password } })).headers['set-cookie']);
      const issuedOf = async (cookie: string) => ((await s.app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } })).json() as { data: { signInIssued: { at: number } | null } }).data.signInIssued;
      const cookie = await signIn(NEW_PASSWORD);
      expect(await issuedOf(cookie)).toEqual({ at: (await usersRepo(s.meta).findById(user.id))!.credentialIssuedAt });
      s.cookie[`mailed${key}`] = cookie;
      expect(said(await s.send(`mailed${key}`, 'POST', '/api/v1/me/sign-in-issued/dismiss'))).toBe('ok');

      await s.emails();
      await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/forgot', remoteAddress: ip(), payload: { email: user.email } });
      const own = /reset\/([A-Za-z0-9_-]+)/.exec(JSON.stringify((await s.emails()).find((one) => one.to === user.email)))![1]!;
      const again = await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: ip(), payload: { token: own, newPassword: `${NEW_PASSWORD}x` } });
      expect(again.statusCode, again.body).toBe(200);
      expect(await issuedOf(await signIn(`${NEW_PASSWORD}x`))).toBeNull();
    });

    it('takes nothing but how to deliver it', async () => {
      const { key } = await person(['hr-employee']);
      expect(said(await s.send('hana', 'POST', `/api/v1/apps/hr/people/${key}/sign-in-link`, { deliver: 'slip', role: 'hr' }))).toBe('422 VALIDATION_FAILED');
    });
  });
}
