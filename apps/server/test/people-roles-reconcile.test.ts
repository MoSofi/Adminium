// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ROLES THAT FOLLOW THE DATA. Manager is whoever the column names, and nobody
 * else, however they got it. Starter moves to Employee on the first day and
 * keeps a slip; gaining Manager kills one.
 */
import { auditRepo, connectionTenantConfig, manifestsRepo, passwordResetsRepo, rolesRepo, signInKey, usersRepo, type InstalledManifest, type User } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createAccountRoleWatch, reconcileAccountRoles, type ReconcileDeps } from '../src/people-accounts/reconcile.js';
import { dayIn } from '../src/people-accounts/service.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { adminPasswordHash } from './auth-helpers.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const DAY = 86_400_000;
const reasonOf = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`roles that follow the data [${dialect}]`, () => {
    let s: WholeServer;
    let hash: string;
    let install: InstalledManifest;
    let next = 700;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const deps = (over: Partial<ReconcileDeps> = {}): ReconcileDeps => ({ meta: s.meta, manager: s.manager, viewFor: (id) => factsViewFor(s.meta, id), log: { warn: () => undefined }, ...over });
    const slugs = async (id: string): Promise<string[]> => (await rolesRepo(s.meta).rolesForUser(id)).map((role) => role.slug).sort();
    const roleId = async (slug: string): Promise<string> => (await rolesRepo(s.meta).findBySlug(slug))!.id;

    async function person(role = 'hr-employee', status: User['status'] = 'active', mailbox = true): Promise<{ key: string; user: User }> {
      next += 1;
      const key = String(next);
      const user = await usersRepo(s.meta).create({ email: mailbox ? `r${key}@example.test` : signInKey(`r${key}`), name: `R ${key}`, passwordHash: hash, status });
      await rolesRepo(s.meta).assignToUser(user.id, await roleId(role));
      await s.rows(`INSERT INTO ${real('employees')} (id, user_id, work_email) VALUES (${key}, '${user.id}', ${mailbox ? `'${user.email}'` : 'NULL'})`);
      return { key, user };
    }
    const setManager = async (report: string, boss: string | null): Promise<void> => {
      const res = await s.change('owner', 'employees', Number(report), { manager_id: boss === null ? null : Number(boss) });
      expect(res.statusCode, res.body).toBe(200);
    };

    beforeAll(async () => {
      hash = await adminPasswordHash();
      s = await wholeServer(dialect, peopleApp(), { people: { hana: ['hr'] } });
      install = (await manifestsRepo(s.meta, { encrypt: (v) => v, decrypt: (v) => v }).list('app')).find((one) => one.row.manifestKey === 'hr')!;
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('naming someone a manager gives them the role, and taking the last report away ends it', async () => {
      const boss = await person();
      const first = await person();
      const second = await person();
      await setManager(first.key, boss.key);
      expect(await slugs(boss.user.id)).toEqual(['hr-employee', 'hr-manager']);
      await setManager(second.key, boss.key);
      await setManager(first.key, null);
      expect(await slugs(boss.user.id)).toEqual(['hr-employee', 'hr-manager']);
      await setManager(second.key, null);
      expect(await slugs(boss.user.id)).toEqual(['hr-employee']);
    });

    it('moving a report gives the new manager the role and takes it from the old one', async () => {
      const a = await person();
      const b = await person();
      const report = await person();
      await setManager(report.key, a.key);
      await setManager(report.key, b.key);
      expect(await slugs(a.user.id)).toEqual(['hr-employee']);
      expect(await slugs(b.user.id)).toEqual(['hr-employee', 'hr-manager']);
      await setManager(report.key, null);
    });

    it('counts only rows its `while` holds for', async () => {
      const boss = await person();
      const report = await person();
      await setManager(report.key, boss.key);
      expect((await s.change('owner', 'employees', Number(report.key), { listed: false })).statusCode).toBe(200);
      expect(await slugs(boss.user.id)).toEqual(['hr-employee']);
      expect((await s.change('owner', 'employees', Number(report.key), { listed: true })).statusCode).toBe(200);
      expect(await slugs(boss.user.id)).toEqual(['hr-employee', 'hr-manager']);
      await setManager(report.key, null);
    });

    it('a Manager put there by hand is removed: nobody holds it unless the column says so', async () => {
      const { user } = await person();
      await rolesRepo(s.meta).assignToUser(user.id, await roleId('hr-manager'));
      const tally = await reconcileAccountRoles(deps(), install);
      expect(tally.removed).toBeGreaterThanOrEqual(1);
      expect(await slugs(user.id)).toEqual(['hr-employee']);
    });

    it('is safe to repeat, and writes one audit entry per change', async () => {
      const boss = await person();
      const report = await person();
      await s.rows(`UPDATE ${real('employees')} SET manager_user_id = '${boss.user.id}' WHERE id = ${report.key}`);
      expect((await reconcileAccountRoles(deps(), install, [boss.user.id])).added).toBe(1);
      expect(await reconcileAccountRoles(deps(), install, [boss.user.id])).toEqual({ added: 0, removed: 0, moved: 0 });
      const entries = (await auditRepo(s.meta).list({ limit: 200 })).filter((one) => one.action === 'user.role.follow' && JSON.stringify(one.changes).includes(boss.user.id));
      expect(entries).toHaveLength(1);
      await s.rows(`UPDATE ${real('employees')} SET manager_user_id = NULL WHERE id = ${report.key}`);
      await reconcileAccountRoles(deps(), install, [boss.user.id]);
    });

    it('gives it to nobody stopped', async () => {
      const boss = await person();
      const report = await person();
      await usersRepo(s.meta).updateStatus(boss.user.id, 'suspended');
      await s.rows(`UPDATE ${real('employees')} SET manager_user_id = '${boss.user.id}' WHERE id = ${report.key}`);
      await reconcileAccountRoles(deps(), install, [boss.user.id]);
      expect(await slugs(boss.user.id)).toEqual(['hr-employee']);
      await s.rows(`UPDATE ${real('employees')} SET manager_user_id = NULL WHERE id = ${report.key}`);
    });

    it('a live slip dies when its holder becomes a manager', async () => {
      // A printed slip is only for somebody with no mailbox.
      const boss = await person('hr-employee', 'active', false);
      const report = await person();
      const issued = await s.send('hana', 'POST', `/api/v1/apps/hr/people/${boss.key}/sign-in-link`, { deliver: 'slip' });
      const token = (issued.json() as { slip: { token: string } }).slip.token;
      await setManager(report.key, boss.key);
      expect(await passwordResetsRepo(s.meta).heldFor([boss.user.id])).toEqual([]);
      expect((await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: '10.75.0.1', payload: { token, newPassword: 'Correct-Horse-Battery-9!' } })).statusCode).toBe(401);
      await setManager(report.key, null);
    });

    describe('a starter on their first day', () => {
      // A person with no location counts days in the company's zone, which an install sets to the server's own:
      // count them the same way, or the case fails for the hours after midnight anywhere east or west of UTC.
      let zone = 'UTC';
      beforeAll(async () => {
        zone = (await connectionTenantConfig(s.meta, s.connectionId))?.timezone ?? 'UTC';
      });
      const today = (): string => dayIn(Date.now(), zone);
      const inDays = (days: number): string => dayIn(Date.now() + days * DAY, zone);

      async function invitedStarter(start: string): Promise<{ key: string; userId: string; token: string }> {
        next += 1;
        const key = String(next);
        await s.rows(`INSERT INTO ${real('employees')} (id, work_email) VALUES (${key}, 's${key}@example.test')`);
        await s.rows(`INSERT INTO ${real('employment')} (id, employee_id, start_date) VALUES (${key}, ${key}, '${start}')`);
        const res = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [{ row: key, deliver: 'slip' }] });
        const got = (res.json() as { results: { userId: string; slip: { token: string } }[] }).results[0]!;
        expect(await slugs(got.userId)).toEqual(['hr-starter']);
        return { key, userId: got.userId, token: got.slip.token };
      }

      it('stays a Starter before the day, moves on it, and the slip still works', async () => {
        const noa = await invitedStarter(inDays(3));
        await s.rows(`UPDATE ${real('employees')} SET user_id = '${noa.userId}' WHERE id = ${noa.key}`);
        expect((await reconcileAccountRoles(deps(), install, [noa.userId])).moved).toBe(0);
        expect(await slugs(noa.userId)).toEqual(['hr-starter']);
        const tally = await reconcileAccountRoles(deps(), install, [noa.userId], { at: Date.now() + 3 * DAY + 60_000 });
        expect(tally.moved).toBe(1);
        expect(await slugs(noa.userId)).toEqual(['hr-employee']);
        const kept = await s.meta.db.selectFrom('adminium_user_roles').select('grantedBy').where('userId', '=', noa.userId).executeTakeFirstOrThrow();
        expect(kept.grantedBy).toBe(s.ids['hana']);
        expect((await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: '10.75.0.2', payload: { token: noa.token, newPassword: 'Correct-Horse-Battery-9!' } })).statusCode).toBe(200);
      });

      it('moves today when today is the day', async () => {
        const noa = await invitedStarter(inDays(1));
        await s.rows(`UPDATE ${real('employees')} SET user_id = '${noa.userId}' WHERE id = ${noa.key}`);
        await s.rows(`UPDATE ${real('employment')} SET start_date = '${today()}' WHERE id = ${noa.key}`);
        expect((await reconcileAccountRoles(deps(), install, [noa.userId])).moved).toBe(1);
      });
    });

    describe('by hand', () => {
      it('is refused on every door that gives or takes a role', async () => {
        const { user } = await person();
        const manager = await roleId('hr-manager');
        const employee = await roleId('hr-employee');
        const tries = [
          await s.send('owner', 'POST', `/api/v1/users/${user.id}/roles`, { roleId: manager }),
          await s.send('owner', 'PUT', `/api/v1/users/${user.id}/roles`, { roleIds: [employee, manager] }),
          await s.send('owner', 'POST', '/api/v1/users', { email: `hand${String(next)}@example.test`, name: 'Hand', roleIds: [manager] }),
        ];
        for (const res of tries) {
          expect(said(res), res.body).toBe('409 CONFLICT');
          expect(reasonOf(res.body)).toBe('ROLE_FOLLOWS_DATA');
        }
        expect(await slugs(user.id)).toEqual(['hr-employee']);
      });

      it('cannot be taken away by hand either', async () => {
        const boss = await person();
        const report = await person();
        await setManager(report.key, boss.key);
        const manager = await roleId('hr-manager');
        const employee = await roleId('hr-employee');
        for (const res of [await s.send('owner', 'DELETE', `/api/v1/users/${boss.user.id}/roles/${manager}`), await s.send('owner', 'PUT', `/api/v1/users/${boss.user.id}/roles`, { roleIds: [employee] })]) {
          expect(reasonOf(res.body)).toBe('ROLE_FOLLOWS_DATA');
        }
        expect(await slugs(boss.user.id)).toEqual(['hr-employee', 'hr-manager']);
        await setManager(report.key, null);
      });

      it('another role moved beside it still saves', async () => {
        const boss = await person();
        const report = await person();
        await setManager(report.key, boss.key);
        const res = await s.send('owner', 'PUT', `/api/v1/users/${boss.user.id}/roles`, { roleIds: [await roleId('hr-employee'), await roleId('hr-manager'), await roleId('hr-confidential')] });
        expect(res.statusCode, res.body).toBe(200);
        await setManager(report.key, null);
      });
    });

    it('a failure never reaches the save, and takes nobody\'s role', async () => {
      const boss = await person();
      const report = await person();
      await setManager(report.key, boss.key);
      const broken = createAccountRoleWatch(deps({ viewFor: () => Promise.reject(new Error('the source is down')) }));
      await expect(broken.watches(s.connectionId, s.t('employees'))).resolves.toBe(false);
      await expect(broken.written({ action: 'update', target: { connectionId: s.connectionId, table: { id: s.t('employees') } } as never, context: {} as never, record: {}, before: {} })).resolves.toBeUndefined();
      expect(await reconcileAccountRoles(deps({ viewFor: () => Promise.resolve(null) }), install)).toEqual({ added: 0, removed: 0, moved: 0 });
      expect(await slugs(boss.user.id)).toEqual(['hr-employee', 'hr-manager']);
      await setManager(report.key, null);
    });
  });
}
