// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Q17: what the engine logs about somebody who only uses an app's screens.
 * Their sign-in events are marked as they are written and go after 30 days,
 * whatever the setting says; their entries carry no address or browser; and
 * the request log leaves out where a signed-in caller came from.
 */
import { holdsRepo, rolesRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { serializeRequest } from '../src/app.js';
import { SESSION_COOKIE } from '../src/auth/sessions.js';
import { RETENTION_GC_SCHEDULE_NAME } from '../src/compose.js';
import { ENGINES, world, type World } from './row-limit-world.js';

const DAY = 86_400_000;

describe('the request log', () => {
  const request = (headers: Record<string, string>) => ({ method: 'GET', url: '/x', headers, host: 'h', ip: '203.0.113.9', socket: { remotePort: 5 }, server: {} }) as never;
  it('leaves out where a signed-in caller came from', () => {
    expect(serializeRequest(request({ cookie: `other=1; ${SESSION_COOKIE}=abc` }))).not.toHaveProperty('remoteAddress');
    expect(serializeRequest(request({ authorization: 'Bearer adm_sk_x' }))).not.toHaveProperty('remoteAddress');
  });
  it('keeps it for a sign-in and an anonymous request', () => {
    expect(serializeRequest(request({}))).toHaveProperty('remoteAddress', '203.0.113.9');
    expect(serializeRequest(request({ cookie: 'other=1' }))).toHaveProperty('remoteAddress', '203.0.113.9');
  });
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`sign-in events of a screens-only person [${dialect}]`, () => {
    let w: World;
    const authRows = (actorId: string | null) => {
      const query = w.meta.db.selectFrom('adminium_audit_log').select(['id', 'action', 'shortKeep', 'ip', 'userAgent']).where('category', '=', 'auth');
      return (actorId === null ? query.where('actorId', 'is', null) : query.where('actorId', '=', actorId)).execute();
    };
    const age = (ids: string[], days: number) => w.meta.db.updateTable('adminium_audit_log').set({ createdAt: Date.now() - days * DAY }).where('id', 'in', ids).execute();

    beforeAll(async () => {
      w = await world(dialect);
      await settingsRepo(w.meta).set('retention.auditLogDays', 3650, { updatedBy: null });
      const role = await rolesRepo(w.meta).create({ slug: 'till', name: 'Till', appKey: 'pos', screensOnly: true } as never);
      await rolesRepo(w.meta).assignToUser(w.people.dana, role.id);
      await w.give('omar', 'viewer');
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('marks a screens-only sign-in, and not a console one', async () => {
      await w.signIn('dana');
      await w.signIn('omar');
      expect((await authRows(w.people.dana)).some((row) => Boolean(row.shortKeep))).toBe(true);
      expect((await authRows(w.people.omar)).some((row) => Boolean(row.shortKeep))).toBe(false);
    });

    it('marks a failed sign-in for a name nobody has', async () => {
      await w.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'nobody@firm.test', password: 'wrong-password-1' } });
      const failed = (await authRows(null)).filter((row) => row.action === 'login_failed');
      expect(failed.length).toBeGreaterThan(0);
      expect(failed.every((row) => Boolean(row.shortKeep))).toBe(true);
    });

    it('sweeps them after 30 days whatever the setting says, and keeps a console person\'s', async () => {
      const dana = (await authRows(w.people.dana)).map((row) => row.id);
      const omar = (await authRows(w.people.omar)).map((row) => row.id);
      await age([...dana, ...omar], 40);
      await w.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await authRows(w.people.dana)).toEqual([]);
      expect((await authRows(w.people.omar)).length).toBe(omar.length);
    });

    it('keeps them while their person is on hold', async () => {
      await w.signIn('dana');
      await w.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'dana@firm.test', password: 'wrong-password-1' } });
      const rows = await authRows(w.people.dana);
      expect(rows.length).toBeGreaterThan(0);
      await age(rows.map((row) => row.id), 40);
      const hold = await holdsRepo(w.meta).place({ connectionId: w.connectionId, appKey: 'none', personTable: w.id('deals'), personKey: '1', userId: w.people.dana, reason: 'A claim', placedBy: w.owner.id });
      await w.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect((await authRows(w.people.dana)).length).toBe(rows.length);
      await holdsRepo(w.meta).lift(hold.id, w.owner.id);
      await w.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await authRows(w.people.dana)).toEqual([]);
    });

    it('writes no address or browser on what a screens-only person does', async () => {
      const asked = (id: string, label: string, screensOnly: readonly string[] | null) =>
        ({ id: `req_${label}`, ip: '203.0.113.9', headers: { 'user-agent': 'Phone/1.0' }, user: { id, name: label }, rbacResolution: { superAdmin: false, grants: new Set(), roleIds: [], screensOnly } }) as never;
      await w.app.rbac.audit(asked(w.people.dana, 'till', ['pos']), { category: 'data', action: 'record.update' });
      await w.app.rbac.audit(asked(w.people.omar, 'console', null), { category: 'data', action: 'record.update' });
      const of = async (actorId: string) => w.meta.db.selectFrom('adminium_audit_log').select(['ip', 'userAgent']).where('actorId', '=', actorId).where('category', '=', 'data').executeTakeFirstOrThrow();
      expect(await of(w.people.dana)).toEqual({ ip: null, userAgent: null });
      expect(await of(w.people.omar)).toEqual({ ip: '203.0.113.9', userAgent: 'Phone/1.0' });
    });
  });
}
