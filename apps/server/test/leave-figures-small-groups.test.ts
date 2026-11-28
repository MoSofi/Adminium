// SPDX-License-Identifier: AGPL-3.0-only
/**
 * NO TEAM OF FEWER THAN FIVE GETS A FIGURE, decided on the server. When
 * exactly one team is that small, the next smallest is held back too, or the
 * company's total less the others would give it away. Teams keep one order,
 * never sorted by their figures. The rule first, then on SQLite, Postgres and
 * MySQL through the widget door.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { smallGroupsDropped } from '../src/leave/figures.js';
import { leaveAppManifest, leaveDoorWorld, PERSON, TYPE, withHrReadPii, withTeamReportSwitch, type ExtraPerson, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

const team = (key: string, people: number, days = 1) => ({ key, label: key, people, days });

describe('dropping small groups', () => {
  it('holds back every team under five, and shows the rest in one order', () => {
    expect(smallGroupsDropped([team('30', 9, 4), team('10', 3), team('20', 2), team('40', 5, 7)])).toEqual({ shown: [team('30', 9, 4), team('40', 5, 7)], withheld: [{ key: '10', label: '10', people: 3 }, { key: '20', label: '20', people: 2 }] });
  });

  it('holds back the next smallest when one team alone is small, the first by key on a tie', () => {
    expect(smallGroupsDropped([team('10', 6), team('20', 4), team('30', 5)])).toMatchObject({ shown: [{ key: '10' }], withheld: [{ key: '20' }, { key: '30' }] });
    expect(smallGroupsDropped([team('30', 6), team('20', 3), team('10', 6)])).toMatchObject({ shown: [{ key: '30' }], withheld: [{ key: '10' }, { key: '20' }] });
  });

  it('shows nothing of a company of one small team, and everything of teams of five', () => {
    expect(smallGroupsDropped([team('10', 4)]).shown).toEqual([]);
    expect(smallGroupsDropped([team('10', 5), team('20', 5)]).withheld).toEqual([]);
  });
});

/** Six in the first team, four in the second, five in a third. */
const MORE: readonly ExtraPerson[] = [
  { id: 8, who: 'ola', manager: 1, position: 1 },
  { id: 9, who: 'pia', manager: 1, position: 1 },
  { id: 10, who: 'rui', manager: 1, position: 1 },
  ...['sam', 'tia', 'uma', 'vic', 'wen'].map((who, at) => ({ id: 11 + at, who, manager: null, position: 2 })),
];

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a team's figure [${dialect}]`, () => {
    let w: LeaveWorld;
    const source = () => {
      const id = w.t('leave_requests');
      return id.includes('.') ? { schema: id.split('.')[0]!, name: id.split('.')[1]! } : { name: id };
    };
    const byTeam = async (year: number) => {
      const reply = await w.send('hana', 'POST', '/api/v1/widget-data/query', { descriptor: { kind: 'leave-figures', connectionId: w.connectionId, source: source(), shape: 'categorical', leave: { figure: 'by-team', year } } });
      expect(reply.statusCode, reply.body).toBe(200);
      return { body: reply.body, ...(JSON.parse(reply.body) as { result: { items: { key: string; value: number; values: { people: number } }[]; total: number; withheld: { key: string; people: number }[] } }).result };
    };
    const taken = (person: number, who: string, day: string, units: number) =>
      w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(person)}', '${w.ids[who]!}', '${String(TYPE.annual)}', '${day}', 'am', ${String(units)}, 1, 'approved', 'leave')`);
    const moveTo = (ids: readonly number[], position: number) => w.rows(`UPDATE ${w.real('employees')} SET position_id = ${String(position)} WHERE id IN (${ids.join(', ')})`);

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, withTeamReportSwitch(withHrReadPii(leaveAppManifest())), MORE);
      // The figure by team is behind the absence-by-team switch: on here.
      await w.rows(`INSERT INTO ${w.real('settings')} (id, absence_by_team_on) VALUES (1, ${dialect === 'postgres' ? 'true' : '1'})`);
      await w.rows(`INSERT INTO ${w.real(refOf('positions'))} (id, department_id) VALUES (3, '30')`);
      await moveTo([11, 12, 13, 14, 15], 3);
      await taken(PERSON.ann, 'ann', '2026-02-02', 1500);
      await taken(PERSON.hana, 'hana', '2026-02-03', 1000);
      await taken(11, 'sam', '2026-02-04', 2750);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('shows the team of six and holds back the four and, with them, the five', async () => {
      const answer = await byTeam(2026);
      expect(answer.items).toEqual([{ key: '10', label: '10', value: 1.5, values: { people: 6 } }]);
      expect(answer.total).toBe(1.5);
      expect(answer.withheld).toEqual([{ key: '20', label: '20', people: 4 }, { key: '30', label: '30', people: 5 }]);
      // The held-back teams' days are nowhere in the answer.
      expect(answer.body).not.toContain('2.75');
      expect(answer.body).not.toContain('3.75');
    });

    it('holds back only the small teams when two are small', async () => {
      // Three of the third team move to the first: nine, four and two.
      await moveTo([11, 12, 13], 1);
      try {
        const answer = await byTeam(2025);
        expect(answer.items.map((one) => [one.key, one.values.people])).toEqual([['10', 9]]);
        expect(answer.withheld.map((one) => [one.key, one.people])).toEqual([['20', 4], ['30', 2]]);
      } finally {
        await moveTo([11, 12, 13], 3);
      }
    });

    it('holds back the next smallest of equal teams by key', async () => {
      // Cora moves to the third team: six, three and six.
      await moveTo([5], 3);
      try {
        const answer = await byTeam(2024);
        expect(answer.items.map((one) => one.key)).toEqual(['30']);
        expect(answer.withheld.map((one) => [one.key, one.people])).toEqual([['10', 6], ['20', 3]]);
      } finally {
        await moveTo([5], 2);
      }
    });
  });
}
