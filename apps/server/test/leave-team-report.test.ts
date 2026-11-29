// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ABSENCE-BY-TEAM REPORT, on SQLite, Postgres and MySQL. HR reads annual
 * leave taken over a period by team, in a fixed order, and only while the
 * install has the report switched on (`absence_by_team_on`, the setting the
 * leave word names). A team of fewer than five people gets no figure, and
 * when it alone is that small the next smallest holds its figure back too, so
 * the others cannot give it away. A discreet type is never counted,
 * whatever its code; nor sickness, a day still waiting or a day still ahead.
 *
 * The company is the door's, with five more: team 10 is Max, Ann, Bob, Pia,
 * Quin and Uma (6); team 20 is Hana, Cora, Nia, Ned and Rae (5); Sol and Tia
 * are team 30 (2). Today is Tuesday 17 November 2026.
 */
import { userPrefsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { absenceByTeamOn } from '../src/leave/figures.js';
import { clearLeave, LEAVE_NOW, leaveDoorWorld, leavePeopleDoorManifest, PERSON, TYPE, withTeamReportSwitch, type ExtraPerson, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS, said } from './whole-server.helpers.js';

const MORE: readonly ExtraPerson[] = [
  { id: 8, who: 'pia', manager: 1, position: 1 },
  { id: 9, who: 'quin', manager: 1, position: 1 },
  { id: 10, who: 'uma', manager: 1, position: 1 },
  { id: 11, who: 'rae', manager: 6, position: 2 },
  // Moved to team 30 once its position is there.
  { id: 12, who: 'sol', manager: 6, position: 2 },
  { id: 13, who: 'tia', manager: 6, position: 2 },
];
const SOL = 12;
const TIA = 13;

type Report = { asOf: string; from: string; to: string; teams: { key: string; label: string; people: number; days: number }[]; withheld: { key: string; label: string; people: number }[] };

describe('the absence-by-team switch, with no setting named', () => {
  it('is off, and reads nothing', async () => {
    const view = { table: () => { throw new Error('read'); } };
    expect(await absenceByTeamOn({ db: null as never, view: view as never }, { version: 1, tables: {} as never })).toBe(false);
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the absence-by-team report [${dialect}]`, () => {
    let w: LeaveWorld;
    const route = (query = '') => `/api/v1/leave/${w.connectionId}/absence-by-team${query}`;
    const report = async (query = '', who = 'hana'): Promise<Report> => {
      const reply = await w.get(who, route(query));
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: Report }).data;
    };
    const names: Record<number, string> = { [PERSON.max]: 'max', [PERSON.ann]: 'ann', [PERSON.bob]: 'bob', [PERSON.hana]: 'hana', 8: 'pia', [SOL]: 'sol' };
    let request = 7000;
    /** One day of somebody's, as the leave rows keep it: both halves unless one is named. */
    const day = async (person: number, on: string, type: number = TYPE.annual, state = 'approved', parts: readonly string[] = ['am', 'pm']): Promise<void> => {
      request += 1;
      for (const part of parts) {
        await w.rows(`INSERT INTO ${w.real('leave_days')} (request_id, employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(request)}', '${String(person)}', '${w.ids[names[person]!]!}', '${String(type)}', '${on}', '${part}', 500, 1, '${state}', 'leave')`);
      }
    };
    const switchOn = (on: boolean) => w.rows(`UPDATE ${w.real('settings')} SET absence_by_team_on = ${on ? (dialect === 'postgres' ? 'true' : '1') : dialect === 'postgres' ? 'false' : '0'}`);

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, withTeamReportSwitch(leavePeopleDoorManifest()), MORE, () => LEAVE_NOW);
      await w.rows(`INSERT INTO ${w.real(refOf('positions'))} (id, department_id) VALUES (3, '30')`);
      await w.rows(`INSERT INTO ${w.real('settings')} (id) VALUES (1)`);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
      await switchOn(true);
      await w.rows(`UPDATE ${w.real('employees')} SET position_id = 3 WHERE id IN (${String(SOL)}, ${String(TIA)})`);
      await w.rows(`UPDATE ${w.real(refOf('types'))} SET visibility = 'as booked' WHERE id = ${String(TYPE.annual)}`);
    });

    it('keeps the switch as the installed app named it, by the settings table\'s real id', async () => {
      const view = await loadSnapshotView(w.meta, w.connectionId);
      expect(view.table(w.t('leave_requests')).table?.leave?.absenceByTeam).toEqual({ table: w.t('settings'), column: 'absence_by_team_on' });
    });

    it('counts annual leave taken by team, never a day waiting, still ahead, of sickness or out of the period', async () => {
      // Team 10: Ann two days and one in October, Bob one, Max a morning. Not counted: Ann's waiting day, her booked December, Bob's sick day.
      for (const on of ['2026-11-02', '2026-11-03']) await day(PERSON.ann, on);
      await day(PERSON.ann, '2026-10-05');
      await day(PERSON.bob, '2026-11-04');
      await day(PERSON.max, '2026-11-05', TYPE.annual, 'approved', ['am']);
      await day(PERSON.ann, '2026-11-06', TYPE.annual, 'pending');
      await day(PERSON.ann, '2026-12-07');
      await day(PERSON.bob, '2026-11-09', TYPE.sick, 'reported');
      // Team 20: Hana one day. Team 30: Sol one day.
      await day(PERSON.hana, '2026-11-02');
      await day(SOL, '2026-11-03');
      // Sol and Tia join team 10: every team is five or more.
      await w.rows(`UPDATE ${w.real('employees')} SET position_id = 1 WHERE id IN (${String(SOL)}, ${String(TIA)})`);
      expect(await report()).toEqual({
        asOf: '2026-11-17',
        from: '2026-01-01',
        to: '2026-11-17',
        teams: [
          { key: '10', label: '10', people: 8, days: 5.5 },
          { key: '20', label: '20', people: 5, days: 1 },
        ],
        withheld: [],
      });
      // November alone.
      expect((await report('?from=2026-11-01&to=2026-11-30')).teams.map((one) => [one.key, one.days])).toEqual([['10', 4.5], ['20', 1]]);
    });

    it('drops a team under five on the server, and the next smallest with it when it alone is small', async () => {
      await day(PERSON.ann, '2026-11-02');
      await day(PERSON.hana, '2026-11-02');
      await day(SOL, '2026-11-03');
      const answer = await report();
      // Team 30 has two people; team 20, the next smallest, would give it away by the total: neither has a figure.
      expect(answer.teams).toEqual([{ key: '10', label: '10', people: 6, days: 1 }]);
      expect(answer.withheld).toEqual([{ key: '20', label: '20', people: 5 }, { key: '30', label: '30', people: 2 }]);
      expect(JSON.stringify(answer.withheld)).not.toContain('days');
      // With two small teams, each holds back its own, and the team of five is shown. A team in none is named in HR's language.
      await w.rows(`UPDATE ${w.real('employees')} SET position_id = NULL WHERE id = ${String(TIA)}`);
      await w.rows(`UPDATE ${w.real('employees')} SET position_id = 2 WHERE id = ${String(SOL)}`);
      await w.rows(`UPDATE ${w.real('employees')} SET position_id = 3 WHERE id IN (8, 9)`);
      await userPrefsRepo(w.meta).set(w.ids['hana']!, { locale: 'de_DE' });
      try {
        const two = await report();
        expect(two.teams).toEqual([{ key: '20', label: '20', people: 6, days: 2 }]);
        expect(two.withheld).toEqual([{ key: '', label: 'Kein Team', people: 1 }, { key: '10', label: '10', people: 4 }, { key: '30', label: '30', people: 2 }]);
      } finally {
        await userPrefsRepo(w.meta).set(w.ids['hana']!, { locale: null });
        await w.rows(`UPDATE ${w.real('employees')} SET position_id = 1 WHERE id IN (8, 9)`);
      }
    });

    it('never counts a discreet type, whatever its code', async () => {
      await day(PERSON.ann, '2026-11-02');
      await w.rows(`UPDATE ${w.real('employees')} SET position_id = 1 WHERE id IN (${String(SOL)}, ${String(TIA)})`);
      await w.rows(`UPDATE ${w.real(refOf('types'))} SET visibility = 'discreet' WHERE id = ${String(TYPE.annual)}`);
      expect((await report()).teams.map((one) => [one.key, one.days])).toEqual([['10', 0], ['20', 0]]);
    });

    it('is HR\'s alone, only while it is switched on, and over a year at most', async () => {
      expect(said(await w.get('max', route()))).toBe('404 NOT_FOUND');
      await switchOn(false);
      expect(said(await w.get('hana', route()))).toBe('403 LEAVE_TEAM_REPORT_OFF');
      // No settings row at all: off.
      await w.rows(`DELETE FROM ${w.real('settings')}`);
      try {
        expect(said(await w.get('hana', route()))).toBe('403 LEAVE_TEAM_REPORT_OFF');
      } finally {
        await w.rows(`INSERT INTO ${w.real('settings')} (id) VALUES (1)`);
      }
      await switchOn(true);
      expect(said(await w.get('hana', route('?from=2026-11-30&to=2026-11-01')))).toMatch(/^4\d\d /);
      expect(said(await w.get('hana', route('?from=2025-11-01&to=2026-11-01')))).toBe('ok');
      expect(said(await w.get('hana', route('?from=2025-11-01&to=2026-11-02')))).toMatch(/^4\d\d /);
      expect(said(await w.get('hana', route('?from=2026-02-30')))).toMatch(/^4\d\d /);
    });
  });
}
