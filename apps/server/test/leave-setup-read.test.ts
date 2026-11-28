// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GET STARTED'S CHECKS, on SQLite, Postgres and MySQL: before anyone signs in,
 * who has no manager, no work pattern, no place, or no way to sign in (no
 * account and no address to invite them at), each place's confirmed years,
 * and each policy group's rules. HR's alone, by the route and by the widget
 * door's `setup` figure, which answer the same.
 *
 * The company is the door's, with its people door: invitations go to
 * `work_email`. Ned has no account and no address; Nia has an address only;
 * Bob's work pattern was taken away and Ann's place; a second policy group, on
 * the US preset, has no rules; neither group's default days are confirmed.
 * Each group says what its preset does not model, in the reader's language.
 */
import { leaveCore } from '@adminium/manifest';
import { userPrefsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { leaveDoorWorld, leavePeopleDoorManifest, PERSON, withHrReadPii, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS, said } from './whole-server.helpers.js';

const [CORA, NIA, NED] = [5, 6, 7];

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`Get started's checks [${dialect}]`, () => {
    let w: LeaveWorld;
    const route = () => `/api/v1/leave/${w.connectionId}/setup`;

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, withHrReadPii(leavePeopleDoorManifest()));
      await w.rows(`UPDATE ${w.real('employees')} SET user_id = NULL, work_email = NULL WHERE id = ${String(NED)}`);
      await w.rows(`UPDATE ${w.real('employees')} SET user_id = NULL, work_email = 'nia@foundry.test' WHERE id = ${String(NIA)}`);
      await w.rows(`DELETE FROM ${w.real(refOf('terms'))} WHERE employee_id = ${String(PERSON.bob)}`);
      await w.rows(`UPDATE ${w.real('employees')} SET location_id = NULL WHERE id = ${String(PERSON.ann)}`);
      await w.rows(`INSERT INTO ${w.real(refOf('groups'))} (id, preset) VALUES (2, 'us')`);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('names who each step is missing, and counts them', async () => {
      const reply = await w.get('hana', route());
      expect(reply.statusCode, reply.body).toBe(200);
      const data = (JSON.parse(reply.body) as { data: Record<string, unknown> }).data;
      expect(data).toMatchObject({
        asOf: '2026-11-17',
        people: 7,
        sample: 0,
        gaps: {
          noManager: { count: 3, people: [{ id: String(PERSON.hana), name: 'Hana' }, { id: String(CORA), name: 'Cora' }, { id: String(NIA), name: 'Nia' }] },
          noPattern: { count: 1, people: [{ id: String(PERSON.bob), name: 'Bob' }] },
          noLocation: { count: 1, people: [{ id: String(PERSON.ann), name: 'Ann' }] },
          // Nia has no account yet, but an address to invite her at.
          noSignIn: { count: 1, people: [{ id: String(NED), name: 'Ned' }] },
        },
        places: [{ id: '1', zone: 'Europe/London', policyGroup: '1', years: [{ year: 2026, confirmed: true }, { year: 2027, confirmed: true }] }],
        policyGroups: [
          // No policy names its days a year: every country's default is HR's to confirm.
          { id: '1', preset: 'england-wales', policies: 1, defaultUnconfirmed: true },
          { id: '2', preset: 'us', policies: 0, defaultUnconfirmed: true },
        ],
        patterns: 1,
        types: 5,
        linked: 5,
      });
    });

    it('is HR\'s alone: to anybody else there is no leave here', async () => {
      for (const who of ['ann', 'max', 'cora']) expect(said(await w.get(who, route()))).toBe('404 NOT_FOUND');
    });

    it('answers the same through the widget door\'s setup figure', async () => {
      const id = w.t('leave_requests');
      const source = id.includes('.') ? { schema: id.split('.')[0]!, name: id.split('.')[1]! } : { name: id };
      const reply = await w.send('hana', 'POST', '/api/v1/widget-data/query', { descriptor: { kind: 'leave-figures', connectionId: w.connectionId, source, shape: 'record', leave: { figure: 'setup' } } });
      expect(reply.statusCode, reply.body).toBe(200);
      const direct = (JSON.parse((await w.get('hana', route())).body) as { data: unknown }).data;
      expect((JSON.parse(reply.body) as { result: { row: unknown } }).result.row).toEqual(direct);
    });

    it('says what each group\'s preset does not model, in the reader\'s language', async () => {
      const groups = async () => (JSON.parse((await w.get('hana', route())).body) as { data: { policyGroups: { id: string; preset: string; limits: string[] }[] } }).data.policyGroups;
      // England and Wales and the US say it as the preset states it.
      expect(await groups()).toMatchObject([{ id: '1', preset: 'england-wales', limits: [...leaveCore.ENGLAND_WALES_LIMITS] }, { id: '2', preset: 'us', limits: [...leaveCore.US_LIMITS] }]);
      await w.rows(`UPDATE ${w.real(refOf('groups'))} SET preset = 'germany' WHERE id = 2`);
      try {
        expect((await groups()).find((one) => one.id === '2')!.limits).toEqual([...leaveCore.GERMANY_LIMITS]);
        await userPrefsRepo(w.meta).set(w.ids['hana']!, { locale: 'de_DE' });
        const german = await groups();
        expect(german.map((one) => one.limits.length)).toEqual([leaveCore.ENGLAND_WALES_LIMITS.length, leaveCore.GERMANY_LIMITS.length]);
        expect(german[1]!.limits[0]).toBe('Zählt in Fünftagewochen: 20 gesetzliche Tage. Wer sechs Tage die Woche arbeitet, hat gesetzlich Anspruch auf 24, was diese Vorlage nicht berechnet.');
        expect(german[0]!.limits[4]).toBe('Erfasst Krankheit, berechnet aber kein gesetzliches Krankengeld (Statutory Sick Pay).');
        // The widget door's figure is read in the same language.
        const id = w.t('leave_requests');
        const source = id.includes('.') ? { schema: id.split('.')[0]!, name: id.split('.')[1]! } : { name: id };
        const reply = await w.send('hana', 'POST', '/api/v1/widget-data/query', { descriptor: { kind: 'leave-figures', connectionId: w.connectionId, source, shape: 'record', leave: { figure: 'setup' } } });
        expect((JSON.parse(reply.body) as { result: { row: { policyGroups: { limits: string[] }[] } } }).result.row.policyGroups.map((one) => one.limits)).toEqual(german.map((one) => one.limits));
        // A preset this engine does not know states nothing.
        await w.rows(`UPDATE ${w.real(refOf('groups'))} SET preset = 'atlantis' WHERE id = 2`);
        expect((await groups()).find((one) => one.id === '2')!.limits).toEqual([]);
        // France says it all, as the preset states it.
        await w.rows(`UPDATE ${w.real(refOf('groups'))} SET preset = 'france' WHERE id = 2`);
        const france = (await groups()).find((one) => one.id === '2')!.limits;
        expect(france).toHaveLength(leaveCore.FRANCE_LIMITS.length);
        expect(france[0]).toBe('Zählt in Arbeitstagen einer Fünftagewoche (jours ouvrés): 25 im Jahr, nicht 30 von Montag bis Samstag gezählt.');
      } finally {
        await userPrefsRepo(w.meta).set(w.ids['hana']!, { locale: null });
        await w.rows(`UPDATE ${w.real(refOf('groups'))} SET preset = 'us' WHERE id = 2`);
      }
    });
  });
}
