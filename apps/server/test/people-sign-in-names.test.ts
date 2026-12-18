// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SIGNING IN WITH A NAME. Noa has no mailbox: she signs in as `noa.hughes`, no
 * mail is ever queued to her, forgot says what it always says and mints
 * nothing, and nobody can claim the reserved domain by typing it.
 */
import { auditRepo, passwordResetsRepo, usersRepo, type User } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { USER_INVITE_TEMPLATE_KEY, enqueueEmail } from '../src/email/send.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const [dialect, available] = LEGS[0]!;

describe.skipIf(!available)(`signing in with a name [${dialect}]`, () => {
  let s: WholeServer;
  let noa: User;
  let calls = 0;
  const ip = (): string => {
    calls += 1;
    return `10.76.0.${String(calls % 250)}`;
  };
  const login = (email: string, password = ADMIN_PASSWORD) => s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: ip(), payload: { email, password } });
  const forgot = (email: string) => s.app.inject({ method: 'POST', url: '/api/v1/auth/password/forgot', remoteAddress: ip(), payload: { email } });
  const options = async (): Promise<unknown> => (await s.app.inject({ method: 'GET', url: '/api/v1/auth/sign-in-options' })).json();

  beforeAll(async () => {
    s = await wholeServer(dialect, peopleApp(), { smtp: true, people: { eve: ['employee'] } });
    expect(await options()).toEqual({ names: false, codes: true });
    noa = await usersRepo(s.meta).create({ email: 'noa.hughes@no-mailbox.invalid', name: 'Noa Hughes', passwordHash: await adminPasswordHash() });
  }, 180_000);
  afterAll(async () => {
    await s?.close();
  });

  it('the form is told once anybody here signs in with a name, with nobody signed in', async () => {
    expect(await options()).toEqual({ names: true, codes: true });
  });

  it.each(['noa.hughes', 'Noa.Hughes', '  noa.hughes '])('signs in as %j', async (typed) => {
    const res = await login(typed);
    expect(res.statusCode, res.body).toBe(200);
    expect((res.json() as { data: { user: { id: string; signInName: string } } }).data.user).toMatchObject({ id: noa.id, signInName: 'noa.hughes' });
  });

  it('an address still signs in, and has no sign-in name', async () => {
    const res = await login('eve@hr.test');
    expect(res.statusCode, res.body).toBe(200);
    expect((res.json() as { data: { user: { signInName: unknown } } }).data.user.signInName).toBeNull();
  });

  it('a wrong password is refused the same as a name nobody has', async () => {
    const wrong = await login('noa.hughes', 'not-her-password');
    const nobody = await login('nobody.here', 'not-her-password');
    expect(wrong.statusCode).toBe(401);
    expect(nobody.statusCode).toBe(401);
    expect(wrong.json()).toMatchObject({ error: { code: (nobody.json() as { error: { code: string } }).error.code } });
  });

  it('never writes what was typed for somebody it does not know', async () => {
    const typed = 'my-actual-Passw0rd';
    expect((await login(typed)).statusCode).toBe(401);
    const entries = (await auditRepo(s.meta).list({ limit: 50 })).filter((one) => one.action === 'login_failed' || String(one.action).endsWith('login_failed'));
    expect(entries.length).toBeGreaterThan(0);
    expect(JSON.stringify(entries)).not.toContain(typed);
    expect(JSON.stringify(entries).toLowerCase()).not.toContain(typed.toLowerCase());
    expect(entries.some((one) => /^unknown:[0-9a-f]{16}$/.test(one.actorLabel ?? ''))).toBe(true);
  });

  it('forgot answers as always and mints nothing for somebody with no mailbox', async () => {
    await s.emails();
    for (const typed of ['noa.hughes', 'noa.hughes@no-mailbox.invalid']) {
      const res = await forgot(typed);
      expect(res.statusCode).toBe(200);
    }
    expect(await s.meta.db.selectFrom('adminium_password_resets').select('id').where('userId', '=', noa.id).execute()).toEqual([]);
    expect(await s.emails()).toEqual([]);
  });

  it('forgot still works for an address', async () => {
    await forgot('eve@hr.test');
    expect((await s.emails()).map((one) => one.to)).toContain('eve@hr.test');
    await passwordResetsRepo(s.meta).retireFor([s.ids['eve']!]);
  });

  it.each(['noa.hughes@no-mailbox.invalid', 'NOA.HUGHES@NO-MAILBOX.INVALID', ' x@no-mailbox.invalid '])('no mail is ever queued to %j', async (to) => {
    const queued = await enqueueEmail({ meta: s.meta, secret: 'a'.repeat(64) }, { to, templateKey: USER_INVITE_TEMPLATE_KEY, account: true, locale: 'en-US', vars: { appName: 'A', name: 'N', email: to, inviterName: 'I', activationUrl: 'https://example.test/x' }, counts: { expiresInDays: 7 } });
    expect(queued).toBeNull();
  });

  it('nobody claims the reserved domain by typing it', async () => {
    expect(said(await s.send('owner', 'POST', '/api/v1/users', { email: 'claimed@no-mailbox.invalid', name: 'Claimed' }))).toBe('422 VALIDATION_FAILED');
    expect(said(await s.send('owner', 'PATCH', `/api/v1/users/${s.ids['eve']!}`, { email: 'claimed@no-mailbox.invalid' }))).toBe('422 VALIDATION_FAILED');
    expect(said(await s.send('eve', 'PATCH', '/api/v1/me', { email: 'Claimed@No-Mailbox.Invalid', password: ADMIN_PASSWORD }))).toBe('422 VALIDATION_FAILED');
    expect(await usersRepo(s.meta).findByEmail('claimed@no-mailbox.invalid')).toBeNull();
  });

  it('a person with a sign-in name can still be renamed', async () => {
    expect(said(await s.send('owner', 'PATCH', `/api/v1/users/${noa.id}`, { email: 'noa.hughes@no-mailbox.invalid', name: 'Noa H.' }))).toBe('ok');
  });

  it('their authenticator is labelled with the name, not the reserved address', async () => {
    const signedIn = await login('noa.hughes');
    const cookie = sessionCookie(signedIn.headers['set-cookie']);
    const res = await s.app.inject({ method: 'POST', url: '/api/v1/auth/2fa/enroll', headers: { cookie }, payload: { password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    const url = decodeURIComponent((res.json() as { data: { otpauthUrl: string } }).data.otpauthUrl);
    expect(url).toContain('noa.hughes');
    expect(url).not.toContain('no-mailbox');
  });
});
