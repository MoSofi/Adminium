// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO IS HR (S15x), on SQLite, Postgres and MySQL. The door, the card, the
 * verbs and the period runs read one definition: whoever holds the install's
 * `hr` role, only while that role holds a named grant to read the leave
 * word's period runs. The role edited down makes nobody HR, a wildcard grant
 * in its place never counts, and a Super Admin who does not hold the role is
 * not HR either.
 */
import { permissionsRepo, rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { roleSlugFor } from '../src/apps/manifest-roles.js';
import { LEGS, said } from './whole-server.helpers.js';
import { asking, leaveDoorWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`who is HR [${dialect}]`, () => {
    let w: LeaveWorld;
    let roleId = '';
    let runsRef = '';
    let anns = '';
    let hanas = '';
    const made = async (who: string, over: Record<string, unknown>) => {
      const reply = await w.ask(who, asking(over));
      expect(reply.statusCode, reply.body).toBe(201);
      return String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
    };
    const card = async (who: string, id: string) => {
      const reply = await w.get(who, `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${id}/card`);
      return reply.statusCode === 200 ? String((JSON.parse(reply.body) as { data: { as: string } }).data.as) : said(reply);
    };
    const preview = (who: string) => w.send(who, 'POST', `/api/v1/leave/${w.connectionId}/runs`, { kind: 'close', year: 2026 });

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect);
      roleId = (await rolesRepo(w.meta).findBySlug(roleSlugFor('people', 'hr')))!.id;
      runsRef = `${w.connectionId}/${w.t('period_runs')}`;
      anns = await made('ann', {});
      hanas = await made('hana', { employee_id: PERSON.hana, first_day: '2026-12-14', last_day: '2026-12-15' });
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('is HR while the role holds its named grant on the period runs', async () => {
      expect(await permissionsRepo(w.meta).isAllowed(roleId, 'table', runsRef, 'read')).toBe(true);
      expect(await card('hana', anns)).toBe('hr');
      const run = await preview('hana');
      expect(run.statusCode, run.body).toBe(201);
    });

    it('a Super Admin who does not hold the role is not HR: no card, no run', async () => {
      expect(await card('owner', anns)).toBe('404 NOT_FOUND');
      expect(said(await preview('owner'))).toBe('404 NOT_FOUND');
    });

    it('the role edited down makes nobody HR: a stranger to a colleague, a person on her own, and no run', async () => {
      expect(await permissionsRepo(w.meta).revoke(roleId, 'table', runsRef)).toBe(true);
      expect(await card('hana', anns)).toBe('404 NOT_FOUND');
      expect(await card('hana', hanas)).toBe('person');
      expect(said(await preview('hana'))).toBe('404 NOT_FOUND');
      // The manager still decides her own report's request.
      expect(await card('max', anns)).toBe('manager');
    });

    it('a wildcard grant in its place never counts', async () => {
      await permissionsRepo(w.meta).grant(roleId, 'table', `${w.connectionId}/*`, { read: true, create: false, update: false, delete: false, export: false, import: false });
      expect(await card('hana', anns)).toBe('404 NOT_FOUND');
      expect(said(await preview('hana'))).toBe('404 NOT_FOUND');
    });

    it('the named grant given back makes her HR again', async () => {
      await permissionsRepo(w.meta).revoke(roleId, 'table', `${w.connectionId}/*`);
      await permissionsRepo(w.meta).grant(roleId, 'table', runsRef, { read: true, create: false, update: false, delete: false, export: false, import: false });
      expect(await card('hana', anns)).toBe('hr');
      expect((await preview('hana')).statusCode).toBe(201);
    });
  });
}
