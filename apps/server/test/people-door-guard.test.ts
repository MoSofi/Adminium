// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO THE PEOPLE DOOR MAY TOUCH. The guard alone, then the `access` route on
 * SQLite, Postgres and MySQL: who gets in, and what it says of each kind of
 * account.
 */
import { apiKeysRepo, manifestsRepo, permissionsRepo, rolesRepo, type InstalledManifest, type Role, type User } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { assertDoorTarget, assertInvitable, peopleDoorOf, type PeopleDoor } from '../src/people-accounts/guard.js';
import { generateApiKey } from '../src/rbac/api-keys.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const install = { row: { id: 'man_1', manifestKey: 'hr', instanceSlug: '' }, document: { staffAccounts: { table: 'employees', identity: 'user_id' }, roles: [{ key: 'starter', invitedByApp: 'before-start' }, { key: 'employee', invitedByApp: 'from-start' }, { key: 'manager', followsFrom: { table: 'employees', column: 'x' } }, { key: 'hr' }] }, attachments: [] } as unknown as InstalledManifest;
const door = peopleDoorOf(install) as PeopleDoor;
const role = (slug: string, manifestId: string | null = 'man_1'): Role => ({ id: `role_${slug}`, slug, manifestId, appKey: manifestId === null ? null : 'hr', screensOnly: manifestId !== null }) as Role;
const person = (status: User['status'] = 'active'): User => ({ id: 'usr_t', status }) as User;
const verdict = (held: Role[], mode: 'link' | 'suspend', target = person(), actor: string | null = 'usr_hr'): string => {
  try {
    assertDoorTarget(actor, target, held, door, mode);
    return 'ok';
  } catch (error) {
    return (error as { details?: { reason?: string } }).details?.reason ?? 'threw';
  }
};
const NO = 'PEOPLE_ASK_ROLES_MANAGER';

describe('assertDoorTarget', () => {
  it('reads the door off the manifest', () => {
    expect(door.fromStart).toBe('hr-employee');
    expect(door.beforeStart).toBe('hr-starter');
    expect([...door.follows]).toEqual(['hr-manager']);
    expect(door.grantKey).toBe('hr');
  });

  it.each(['link', 'suspend'] as const)('%s: an ordinary starter or employee passes', (mode) => {
    expect(verdict([role('hr-employee')], mode)).toBe('ok');
    expect(verdict([role('hr-starter')], mode)).toBe('ok');
  });

  it('a manager may be suspended and never given a link', () => {
    expect(verdict([role('hr-employee'), role('hr-manager')], 'suspend')).toBe('ok');
    expect(verdict([role('hr-employee'), role('hr-manager')], 'link')).toBe(NO);
  });

  it.each(['link', 'suspend'] as const)('%s: refuses HR, a console role, another install and nobody-placed', (mode) => {
    expect(verdict([role('hr-employee'), role('hr-hr')], mode)).toBe(NO);
    expect(verdict([role('super-admin', null)], mode)).toBe(NO);
    expect(verdict([role('hr-employee'), role('viewer', null)], mode)).toBe(NO);
    expect(verdict([role('hr-employee', 'man_2')], mode)).toBe(NO);
    expect(verdict([], mode)).toBe(NO);
  });

  it.each(['link', 'suspend'] as const)('%s: refuses the caller, a sample person and no caller', (mode) => {
    expect(verdict([role('hr-employee')], mode, { ...person(), id: 'usr_hr' })).toBe(NO);
    expect(verdict([role('hr-employee')], mode, person('sample'))).toBe(NO);
    expect(verdict([role('hr-employee')], mode, person(), null)).toBe(NO);
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the people door's access route [${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const url = '/api/v1/apps/hr/people/access?rows=1,2,3,4,5,99';
    type Entry = { row: string; state: string; mayIssue: boolean; why?: string; linkLive: boolean };
    const people = (body: string): Record<string, Entry> => Object.fromEntries((JSON.parse(body) as { people: Entry[] }).people.map((one) => [one.row, one]));

    beforeAll(async () => {
      s = await wholeServer(dialect, peopleApp(), { people: { hana: ['hr'], olive: ['hr-own'], eve: ['employee'], cora: ['confidential'] } });
      const row = (key: number, who: string | null): string => `(${String(key)}, ${who === null ? 'NULL' : `'${s.ids[who]!}'`})`;
      await s.rows(`INSERT INTO ${real('employees')} (id, user_id) VALUES ${[row(1, 'eve'), row(2, 'cora'), row(3, 'hana'), row(4, null), row(5, 'olive')].join(', ')}`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('says where each account stands, and who HR may issue a link for', async () => {
      const res = await s.get('hana', url);
      expect(res.statusCode, res.body).toBe(200);
      const got = people(res.body);
      expect(Object.keys(got).sort()).toEqual(['1', '2', '3', '4', '5']);
      expect(got['1']).toMatchObject({ state: 'active', mayIssue: true, linkLive: false });
      expect(got['2']).toMatchObject({ state: 'active', mayIssue: false, why: NO });
      expect(got['3']).toMatchObject({ state: 'active', mayIssue: false, why: NO });
      expect(got['4']).toMatchObject({ state: 'none', mayIssue: false, why: 'NO_ACCOUNT' });
    });

    it('answers only for rows the caller reads', async () => {
      const res = await s.get('olive', url);
      expect(res.statusCode, res.body).toBe(200);
      expect(Object.keys(people(res.body))).toEqual(['5']);
    });

    it.each(['eve', 'cora'])('refuses %s, who holds no people grant', async (who) => {
      expect(said(await s.get(who, url))).toBe('403 FORBIDDEN');
    });

    it('refuses nobody signed in, and an API key', async () => {
      expect((await s.app.inject({ method: 'GET', url })).statusCode).toBe(401);
      const roleId = (await rolesRepo(s.meta).findBySlug('hr-hr'))!.id;
      const { key, prefix, tokenHash } = generateApiKey();
      await apiKeysRepo(s.meta).create({ name: 'door', prefix, tokenHash, roleId, createdBy: s.ids['owner'] ?? null });
      expect((await s.app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${key}` } })).statusCode).toBe(401);
    });

    it('assertInvitable holds what the owner added to the role since install', async () => {
      const employee = (await rolesRepo(s.meta).findBySlug('hr-employee'))!;
      const found = (await manifestsRepo(s.meta, { encrypt: (v) => v, decrypt: (v) => v }).list('app')).find((one) => one.row.manifestKey === 'hr')!;
      const real = peopleDoorOf(found)!;
      await expect(assertInvitable(s.meta, employee, real)).resolves.toBeUndefined();
      await permissionsRepo(s.meta).grant(employee.id, 'system', 'users.manage', { allowed: true });
      await expect(assertInvitable(s.meta, employee, real)).rejects.toMatchObject({ details: { reason: 'ROLE_NOT_INVITABLE' } });
      await permissionsRepo(s.meta).revoke(employee.id, 'system', 'users.manage');
      await expect(assertInvitable(s.meta, employee, real)).resolves.toBeUndefined();
    });
  });
}
