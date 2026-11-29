// SPDX-License-Identifier: AGPL-3.0-only
/**
 * HR INVITES FROM A ROW, AND PICKS NOTHING. The server chooses the role from the
 * person's start date, an account is made whole or not at all, and the token is
 * in the reply only when HR really is the one holding it.
 */
import { emailTemplatesRepo, passwordResetsRepo, personLinksRepo, permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { dayIn, endOfDayIn, slipExpiry, workingDayAfter } from '../src/people-accounts/service.js';
import { sessionCookie } from './auth-helpers.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const DAY = 86_400_000;
const url = '/api/v1/apps/hr/people/invite';
type Result = { row: string; outcome: string; reason?: string; suggestion?: string; userId?: string; emailSent?: boolean; slip?: { token: string; expiresAt: number } };

describe('when a slip stops working', () => {
  it('counts working days, Monday to Friday', () => {
    expect(workingDayAfter('2026-11-23', 3)).toBe('2026-11-26'); // Monday to Thursday
    expect(workingDayAfter('2026-11-26', 3)).toBe('2026-12-01'); // over a weekend
    expect(workingDayAfter('2026-11-28', 1)).toBe('2026-11-30'); // from a Saturday
  });

  it('ends at the end of that day where the person is', () => {
    expect(endOfDayIn('2026-11-26', 'UTC')).toBe(Date.UTC(2026, 10, 27));
    expect(endOfDayIn('2026-11-26', 'Europe/Berlin')).toBe(Date.UTC(2026, 10, 26, 23));
    expect(endOfDayIn('2026-07-01', 'America/New_York')).toBe(Date.UTC(2026, 6, 2, 4));
  });

  it('runs to the third working day after the start, and never past 14 days', () => {
    const now = Date.UTC(2026, 10, 23, 9);
    expect(slipExpiry(now, '2026-11-25', 'UTC')).toBe(endOfDayIn('2026-11-30', 'UTC')); // Wednesday, so Thursday, Friday, Monday
    expect(slipExpiry(now, '2027-03-01', 'UTC')).toBe(now + 14 * DAY);
    // A start already past counts from today, or the slip would be dead when printed.
    expect(slipExpiry(now, '2026-01-05', 'UTC')).toBe(endOfDayIn('2026-11-26', 'UTC'));
    expect(slipExpiry(now, null, 'UTC')).toBe(endOfDayIn('2026-11-26', 'UTC'));
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`inviting from a row [${dialect}]`, () => {
    let s: WholeServer;
    let next = 100;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const day = (offset: number): string => dayIn(Date.now() + offset * DAY, 'UTC');

    /** A person's row, with a start date when given. */
    async function row(values: { email?: string; start?: string; name?: string } = {}): Promise<string> {
      next += 1;
      const key = next;
      await s.rows(`INSERT INTO ${real('employees')} (id, full_name, work_email) VALUES (${String(key)}, ${values.name === undefined ? 'NULL' : `'${values.name}'`}, ${values.email === undefined ? 'NULL' : `'${values.email}'`})`);
      if (values.start !== undefined) await s.rows(`INSERT INTO ${real('employment')} (id, employee_id, start_date) VALUES (${String(key)}, ${String(key)}, '${values.start}')`);
      return String(key);
    }
    async function invite(who: string, line: Record<string, unknown>): Promise<Result> {
      const res = await s.send(who, 'POST', url, { rows: [line] });
      expect(res.statusCode, res.body).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      return (res.json() as { results: Result[] }).results[0]!;
    }
    const heldRoles = async (id: string): Promise<string[]> => (await rolesRepo(s.meta).rolesForUser(id)).map((role) => role.slug);

    beforeAll(async () => {
      s = await wholeServer(dialect, peopleApp(), { smtp: true, people: { hana: ['hr'], olive: ['hr-own'], eve: ['employee'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('someone who has started gets Employee; the mail carries the link, and HR never sees it', async () => {
      const key = await row({ email: 'New.Person@Example.test', start: day(-3), name: 'New Person' });
      const got = await invite('hana', { row: key });
      expect(got).toMatchObject({ outcome: 'invited', emailSent: true });
      expect(got.slip).toBeUndefined();
      const user = (await usersRepo(s.meta).findById(got.userId!))!;
      expect(user).toMatchObject({ email: 'new.person@example.test', name: 'New Person', status: 'invited', credentialIssuedBy: null });
      expect(await heldRoles(user.id)).toEqual(['hr-employee']);
      const link = await personLinksRepo(s.meta).liveForUser(user.id);
      expect(link).toHaveLength(1);
      expect(link[0]).toMatchObject({ rowKey: key, linkedAt: null, createdBy: s.ids['hana'] });
      expect((await s.emails()).map((one) => one.to)).toContain('new.person@example.test');
    });

    it('someone who starts later gets Starter, whatever the engine does with a date', async () => {
      const tomorrow = await invite('hana', { row: await row({ email: 'soon@example.test', start: day(2) }) });
      expect(await heldRoles(tomorrow.userId!)).toEqual(['hr-starter']);
      const today = await invite('hana', { row: await row({ email: 'today@example.test', start: day(-1) }) });
      expect(await heldRoles(today.userId!)).toEqual(['hr-employee']);
    });

    it('a slip for somebody with an address, while mail is on: 409 HAS_MAILBOX, and no line of the request is made', async () => {
      await s.emails();
      const links = async () => (await s.meta.db.selectFrom('adminium_person_links').select('id').execute()).length;
      const before = await links();
      const other = await row({ email: 'other@example.test', start: day(-1) });
      const slipped = await row({ email: 'Has.Mailbox@example.test', start: day(1) });
      const res = await s.send('hana', 'POST', url, { rows: [{ row: other }, { row: slipped, deliver: 'slip' }] });
      expect(said(res)).toBe('409 CONFLICT');
      expect((res.json() as { error: { details?: { reason?: string } } }).error.details?.reason).toBe('HAS_MAILBOX');
      expect(res.body).not.toMatch(/"token"/);
      for (const email of ['other@example.test', 'has.mailbox@example.test']) expect(await usersRepo(s.meta).findByEmail(email)).toBeNull();
      expect(await links()).toBe(before);
      expect(await s.emails()).toEqual([]);
      // The same request by mail goes.
      const mailed = await invite('hana', { row: slipped });
      expect(mailed).toMatchObject({ outcome: 'invited', emailSent: true });
      expect(mailed.slip).toBeUndefined();
    });

    it('while mail is on and the invitation cannot be mailed, HR is never handed the link', async () => {
      const templates = emailTemplatesRepo(s.meta);
      const rows = await templates.siblings('user-invite');
      for (const one of rows) await templates.patch(one.id, { enabled: false });
      try {
        const got = await invite('hana', { row: await row({ email: 'unmailed@example.test', start: day(1) }) });
        expect(got).toMatchObject({ outcome: 'invited', emailSent: false });
        expect(got.slip).toBeUndefined();
        expect((await usersRepo(s.meta).findById(got.userId!))!.credentialIssuedBy).toBeNull();
      } finally {
        for (const one of rows) await templates.patch(one.id, { enabled: one.enabled });
      }
    });

    it('while mail is off (MAIL_OFF) a slip is allowed: the token is in the reply, stamped, and the person is told on first use', async () => {
      const key = await row({ email: 'slip@example.test', start: day(1) });
      const got = await s.mailOff(() => invite('hana', { row: key, deliver: 'slip' }));
      expect(got).toMatchObject({ outcome: 'invited', emailSent: false });
      expect(got.slip?.token).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
      expect((got.slip as unknown as { short: string }).short).toBe(`${got.slip!.token.slice(0, 5)}-${got.slip!.token.slice(5)}`);
      expect(got.slip!.expiresAt).toBeLessThanOrEqual(Date.now() + 14 * DAY);
      const user = (await usersRepo(s.meta).findById(got.userId!))!;
      expect(user.credentialIssuedBy).toBe(s.ids['hana']);
      expect(user.credentialIssuedAt).not.toBeNull();
      const redeemed = await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: '10.77.0.1', payload: { token: got.slip!.token, newPassword: 'Correct-Horse-Battery-9!' } });
      expect(redeemed.statusCode, redeemed.body).toBe(200);
      expect((await usersRepo(s.meta).findById(user.id))!.status).toBe('active');
      // On first use they see that HR issued it.
      const login = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.77.0.2', payload: { email: 'slip@example.test', password: 'Correct-Horse-Battery-9!' } });
      const me = await s.app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie: sessionCookie(login.headers['set-cookie']) } });
      expect((me.json() as { data: { signInIssued: unknown } }).data.signInIssued).toEqual({ at: user.credentialIssuedAt });
    });

    it('while mail is off, an invitation asked by mail is a slip too', async () => {
      const got = await s.mailOff(async () => invite('hana', { row: await row({ email: 'mail.off@example.test', start: day(1) }) }));
      expect(got).toMatchObject({ outcome: 'invited', emailSent: false });
      expect(got.slip?.token).toBeTruthy();
      expect((await usersRepo(s.meta).findById(got.userId!))!.credentialIssuedBy).toBe(s.ids['hana']);
    });

    it('a person with no mailbox gets a sign-in name, a slip, and no mail', async () => {
      await s.emails();
      const got = await invite('hana', { row: await row({ name: 'Noa Hughes' }), signInName: 'Noa.Hughes' });
      expect(got).toMatchObject({ outcome: 'invited', emailSent: false });
      expect(got.slip?.token).toBeTruthy();
      expect((await usersRepo(s.meta).findById(got.userId!))!.email).toBe('noa.hughes@no-mailbox.invalid');
      expect(await s.emails()).toEqual([]);
    });

    it('a sign-in name already taken is refused with a free one', async () => {
      const got = await invite('hana', { row: await row(), signInName: 'noa.hughes' });
      expect(got).toMatchObject({ outcome: 'refused', reason: 'SIGN_IN_NAME_TAKEN', suggestion: 'noa.hughes2' });
    });

    it.each(['x@no-mailbox.invalid', 'a b', '-x'])('refuses %s as a sign-in name', async (name) => {
      expect(await invite('hana', { row: await row(), signInName: name })).toMatchObject({ outcome: 'refused', reason: 'SIGN_IN_NAME_INVALID' });
    });

    it('refuses the reserved domain in the row\'s address, and no address at all', async () => {
      expect(await invite('hana', { row: await row({ email: 'sneaky@no-mailbox.invalid' }) })).toMatchObject({ reason: 'ADDRESS_NOT_USABLE' });
      expect(await invite('hana', { row: await row() })).toMatchObject({ reason: 'NO_ADDRESS' });
    });

    it('takes no role, whatever the body says', async () => {
      const key = await row({ email: 'role@example.test' });
      for (const body of [{ rows: [{ row: key, role: 'hr' }] }, { rows: [{ row: key, roleId: 'x' }] }, { rows: [{ row: key }], roleIds: ['x'] }]) {
        expect(said(await s.send('hana', 'POST', url, body))).toBe('422 VALIDATION_FAILED');
      }
      expect(await usersRepo(s.meta).findByEmail('role@example.test')).toBeNull();
    });

    it('a row the caller does not read is not there, and one with an account is refused', async () => {
      expect(await invite('olive', { row: await row({ email: 'outside@example.test' }) })).toMatchObject({ outcome: 'refused', reason: 'ROW_NOT_FOUND' });
      expect(await usersRepo(s.meta).findByEmail('outside@example.test')).toBeNull();
      const key = await row({ email: 'twice@example.test' });
      expect((await invite('hana', { row: key })).outcome).toBe('invited');
      expect(await invite('hana', { row: key })).toMatchObject({ outcome: 'refused', reason: 'HAS_ACCOUNT' });
    });

    it('an address on an account still waiting for its own invitation is refused', async () => {
      const held = await usersRepo(s.meta).create({ email: 'waiting@example.test', name: 'Waiting', passwordHash: null, status: 'invited' });
      expect(await invite('hana', { row: await row({ email: held.email }) })).toMatchObject({ outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
    });

    it('a role the owner widened is not handed out, and nothing is left behind', async () => {
      const employee = (await rolesRepo(s.meta).findBySlug('hr-employee'))!;
      await permissionsRepo(s.meta).grant(employee.id, 'system', 'users.manage', { allowed: true });
      try {
        expect(await invite('hana', { row: await row({ email: 'widened@example.test', start: day(-1) }) })).toMatchObject({ outcome: 'refused', reason: 'ROLE_NOT_INVITABLE' });
        expect(await usersRepo(s.meta).findByEmail('widened@example.test')).toBeNull();
      } finally {
        await permissionsRepo(s.meta).revoke(employee.id, 'system', 'users.manage');
      }
    });

    it('refuses somebody without the grant, and one line never stops the others', async () => {
      expect(said(await s.send('eve', 'POST', url, { rows: [{ row: '1' }] }))).toBe('403 FORBIDDEN');
      const good = await row({ email: 'after-bad@example.test' });
      const res = await s.send('hana', 'POST', url, { rows: [{ row: '999999' }, { row: good }] });
      expect((res.json() as { results: Result[] }).results.map((one) => one.outcome)).toEqual(['refused', 'invited']);
    });

    it.runIf(dialect === 'sqlite')('with no mail set up, the token comes back so a person can still be let in', async () => {
      const bare = await wholeServer('sqlite', peopleApp(), { people: { hana: ['hr'] } });
      try {
        await bare.rows(`INSERT INTO ${bare.t('employees').slice(bare.t('employees').lastIndexOf('.') + 1)} (id, work_email) VALUES (7, 'nomail@example.test')`);
        const res = await bare.send('hana', 'POST', url, { rows: [{ row: '7' }] });
        const got = (res.json() as { results: Result[] }).results[0]!;
        expect(got).toMatchObject({ outcome: 'invited', emailSent: false });
        expect(got.slip?.token).toBeTruthy();
        expect((await usersRepo(bare.meta).findById(got.userId!))!.credentialIssuedBy).toBe(bare.ids['hana']);
        expect(await passwordResetsRepo(bare.meta).heldFor([got.userId!])).toHaveLength(1);
      } finally {
        await bare.close();
      }
    }, 120_000);
  });
}
