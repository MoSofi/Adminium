// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE WEEKLY TEAM NOTE, on SQLite, Postgres and MySQL. On a manager's own
 * Friday at 06:xx they are told once who of their direct reports is away next
 * week, Monday to Sunday: each by name with their days, every one "Away" with
 * no type, whatever it is (a sickness, parental leave, a holiday). A request
 * still waiting is not shown; a manager with nobody away is told nothing; a
 * sample person is in no note and a sample manager gets none. Run again, or on
 * a clock put back, it writes nothing more.
 *
 * The company is the door's: Max manages Ann and Bob and reports to Cora; Nia
 * leads Ned; Hana is HR. Sheffield (Europe/London) is UTC in November, so
 * Friday 20 November 06:10 UTC is Sheffield's Friday morning, and next week is
 * 23 to 29 November. Max moves to Kiritimati (UTC+14) to cross the day line.
 */
import { jobsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { createLeaveDoor } from '../src/leave/door.js';
import { enqueueLeaveWeekly, LEAVE_WEEKLY_JOB, LEAVE_WEEKLY_SCHEDULE, leaveWeeklyJob, runLeaveWeekly } from '../src/leave/weekly.js';
import { runsOf, weeklyWordsFor } from '../src/leave/weekly-words.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { clearLeave, LEAVE_NOW, leaveDoorWorld, leavePeopleDoorManifest, PERSON, TYPE, withWeeklyMail, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

/** A moment in November 2026, when Sheffield's clock is UTC. */
const nov = (day: number, hour: number, minute = 10): number => Date.UTC(2026, 10, day, hour, minute);
const NED = 7;
const NIA = 6;

describe('the weekly note\'s words', () => {
  it('joins whole days in a row, and keeps a half day and a gap apart', () => {
    const whole = ['am', 'pm'] as const;
    expect(runsOf([{ day: '2026-11-25', parts: whole }, { day: '2026-11-23', parts: whole }, { day: '2026-11-24', parts: whole }, { day: '2026-11-27', parts: ['am'] }])).toEqual([
      { first: '2026-11-23', last: '2026-11-25', part: null },
      { first: '2026-11-27', last: '2026-11-27', part: 'am' },
    ]);
    // Friday and Monday are not a run: the weekend between them is a gap.
    expect(runsOf([{ day: '2026-11-27', parts: whole }, { day: '2026-11-30', parts: whole }]).map((run) => run.first)).toEqual(['2026-11-27', '2026-11-30']);
    expect(runsOf([{ day: '2026-11-23', parts: ['pm'] }, { day: '2026-11-24', parts: whole }]).map((run) => run.part)).toEqual(['pm', null]);
  });

  it('says it in the manager\'s language, with no type', async () => {
    const lines = [{ name: 'Ann', days: [{ day: '2026-11-23', parts: ['am', 'pm'] as const }, { day: '2026-11-24', parts: ['am', 'pm'] as const }] }, { name: 'Bob', days: [{ day: '2026-11-26', parts: ['am', 'pm'] as const }, { day: '2026-11-27', parts: ['am'] as const }] }];
    const english = (await weeklyWordsFor('en_US')).note({ from: '2026-11-23', to: '2026-11-29', lines });
    expect(english).toBe(
      'Away next week · Mon, Nov 23 to Sun, Nov 29, 2026\n\nAnn: Mon, Nov 23 to Tue, Nov 24\nBob: Thu, Nov 26 and Fri, Nov 27 (morning)\n\nYou get this note once a week because people in your team report to you. It says who is away, never why.',
    );
    const german = await weeklyWordsFor('de_DE');
    expect(german.language).toBe('de-DE');
    expect(german.note({ from: '2026-11-23', to: '2026-11-29', lines })).toContain('Bob: Do., 26. Nov. und Fr., 27. Nov. (vormittags)');
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the weekly team note [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const notices = async () =>
      (await w.rows(`SELECT kind, employee_id, request_id, reason, post_key, outbox_id FROM ${w.real('notices')} WHERE kind = 'weekly' ORDER BY id`)).map((row) => ({
        to: String(row['employee_id']),
        request: row['request_id'] === null ? null : String(row['request_id']),
        reason: String(row['reason']),
        key: String(row['post_key']),
        mailed: row['outbox_id'] !== null,
      }));
    const mail = async () => (await w.rows(`SELECT kind, body_override, employee_id, to_address FROM ${w.real('outbox_messages')} WHERE kind = 'leave-weekly' ORDER BY id`)).map((row) => ({ to: String(row['employee_id']), address: row['to_address'] === null ? null : String(row['to_address']), body: String(row['body_override']) }));
    /** The schedule's job for this connection at this moment, run as the worker runs it. */
    const weekly = async (at: number): Promise<void> => {
      now = at;
      await jobsRepo(w.meta).enqueue(leaveWeeklyJob(w.connectionId, at));
      await w.jobs();
      const failed = await w.meta.db.selectFrom('adminium_jobs').select(['status', 'lastError']).where('kind', '=', LEAVE_WEEKLY_JOB).where('status', '!=', 'succeeded').execute();
      expect(failed).toEqual([]);
    };
    const who: Record<number, string> = { [PERSON.max]: 'max', [PERSON.ann]: 'ann', [PERSON.bob]: 'bob', [PERSON.hana]: 'hana', 5: 'cora', [NIA]: 'nia', [NED]: 'ned' };
    let request = 9000;
    /** One booked day of somebody's, as the leave rows keep it: both halves unless one is named. */
    const away = async (person: number, type: number, day: string, state = 'approved', parts: readonly string[] = ['am', 'pm']): Promise<void> => {
      request += 1;
      for (const part of parts) {
        await w.rows(`INSERT INTO ${w.real('leave_days')} (request_id, employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(request)}', '${String(person)}', '${w.ids[who[person]!]!}', '${String(type)}', '${day}', '${part}', 500, 1, '${state}', 'leave')`);
      }
    };

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, withWeeklyMail(leavePeopleDoorManifest()), [], () => now);
      await w.rows(`UPDATE ${w.real('employees')} SET work_email = 'max@foundry.test' WHERE id = ${String(PERSON.max)}`);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      now = LEAVE_NOW;
      await w.rows(`DELETE FROM ${w.real('outbox_messages')}`);
      await clearLeave(w);
      await w.rows(`UPDATE ${w.real('employees')} SET location_id = 1, manager_since = '2020-01-01'`);
    });

    it('is on the schedule, and queued only on the two UTC days a Friday morning can fall on', async () => {
      expect(w.scheduler.names()).toContain(LEAVE_WEEKLY_SCHEDULE);
      const queued: unknown[] = [];
      const deps = { connectionIds: async () => [w.connectionId], viewFor: (id: string) => factsViewFor(w.meta, id), log: { warn: () => undefined } };
      expect(await enqueueLeaveWeekly(deps, async (input) => queued.push(input), nov(18, 16))).toBe(0);
      expect(await enqueueLeaveWeekly(deps, async (input) => queued.push(input), nov(19, 16))).toBe(1);
      expect(await enqueueLeaveWeekly(deps, async (input) => queued.push(input), nov(20, 18))).toBe(1);
      expect(await enqueueLeaveWeekly(deps, async (input) => queued.push(input), nov(21, 6))).toBe(0);
      expect(queued).toEqual([leaveWeeklyJob(w.connectionId, nov(19, 16)), leaveWeeklyJob(w.connectionId, nov(20, 18))]);
    });

    it('tells a manager on their Friday who is away next week, each "Away" with no type, and only once', async () => {
      // Ann: annual leave Monday to Wednesday, and Friday still waiting. Bob: a sick report on Thursday, parental leave on Friday morning.
      for (const day of ['2026-11-23', '2026-11-24', '2026-11-25']) await away(PERSON.ann, TYPE.annual, day);
      await away(PERSON.ann, TYPE.annual, '2026-11-27', 'pending');
      await away(PERSON.bob, TYPE.sick, '2026-11-26', 'reported');
      await away(PERSON.bob, TYPE.parental, '2026-11-27', 'approved', ['am']);
      // This week's days and the week after's are not next week's.
      await away(PERSON.ann, TYPE.annual, '2026-11-20');
      await away(PERSON.bob, TYPE.annual, '2026-11-30');
      // Ned is away too: Nia is told of him.
      await away(NED, TYPE.annual, '2026-11-24');

      // Thursday's morning and Friday's seven o'clock are nobody's note.
      await weekly(nov(19, 6));
      await weekly(nov(20, 7));
      expect(await notices()).toEqual([]);

      await weekly(nov(20, 6));
      expect(await notices()).toEqual([
        { to: String(PERSON.max), request: null, reason: 'manager', key: `weekly:week-2026-11-23:-:${String(PERSON.max)}:manager`, mailed: true },
        { to: String(NIA), request: null, reason: 'manager', key: `weekly:week-2026-11-23:-:${String(NIA)}:manager`, mailed: expect.any(Boolean) },
      ]);
      // Cora leads Max, who is not away: nothing for her. Nia has no address: her note is kept, and her mail goes nowhere.
      const [sent, nowhere] = await mail();
      expect([sent!.to, sent!.address]).toEqual([String(PERSON.max), 'max@foundry.test']);
      expect([nowhere!.to, nowhere!.address, nowhere!.body.split('\n\n')[1]]).toEqual([String(NIA), null, 'Ned: Tue, Nov 24']);
      expect(sent!.body).toBe(
        'Away next week · Mon, Nov 23 to Sun, Nov 29, 2026\n\nAnn: Mon, Nov 23 to Wed, Nov 25\nBob: Thu, Nov 26 and Fri, Nov 27 (morning)\n\nYou get this note once a week because people in your team report to you. It says who is away, never why.',
      );
      for (const word of ['sick', 'parental', 'annual', 'Sick', 'Parental']) expect(sent!.body).not.toContain(word);

      // Again in the same hour, and on a clock put back: nothing more.
      await weekly(nov(20, 6, 40));
      await weekly(nov(20, 6));
      expect(await notices()).toHaveLength(2);
      expect(await mail()).toHaveLength(2);
    });

    it('tells a manager of a discreet day from before they managed the person, as "Away" like the rest', async () => {
      await w.rows(`UPDATE ${w.real('employees')} SET manager_since = '2026-12-01' WHERE id = ${String(PERSON.bob)}`);
      await away(PERSON.bob, TYPE.sick, '2026-11-24', 'reported');
      await weekly(nov(20, 6));
      const [sent] = await mail();
      expect(sent!.body.split('\n\n')[1]).toBe('Bob: Tue, Nov 24');
    });

    it('tells nobody whose team is all in next week', async () => {
      await away(PERSON.ann, TYPE.annual, '2026-11-26', 'pending');
      await away(PERSON.hana, TYPE.annual, '2026-11-26');
      await weekly(nov(20, 6));
      expect(await notices()).toEqual([]);
    });

    it('counts the Friday where the manager is: Thursday afternoon in UTC is Friday morning in Kiritimati', async () => {
      await w.rows(`INSERT INTO ${w.real(refOf('locations'))} (id, time_zone, policy_group_id) VALUES (2, 'Pacific/Kiritimati', '1')`).catch(() => undefined);
      await w.rows(`UPDATE ${w.real('employees')} SET location_id = 2 WHERE id = ${String(PERSON.max)}`);
      await away(PERSON.ann, TYPE.annual, '2026-11-23');
      await away(NED, TYPE.annual, '2026-11-23');
      // 16:10 UTC on Thursday 19 is 06:10 on Friday 20 in Kiritimati: Max's note, for 23 to 29 November. Sheffield is still on Thursday.
      await weekly(nov(19, 16));
      expect((await notices()).map((one) => [one.to, one.key])).toEqual([[String(PERSON.max), `weekly:week-2026-11-23:-:${String(PERSON.max)}:manager`]]);
      // Sheffield's Friday morning is Friday evening in Kiritimati: only Nia's note now.
      await weekly(nov(20, 6));
      expect((await notices()).map((one) => one.to)).toEqual([String(PERSON.max), String(NIA)]);
      expect((await mail())[0]!.body.split('\n\n')[1]).toBe('Ann: Mon, Nov 23');
    });

    it('leaves a sample person out of every note, gives a sample manager none, and stops nobody when one fails', async () => {
      await away(PERSON.ann, TYPE.annual, '2026-11-23');
      await away(PERSON.bob, TYPE.annual, '2026-11-24');
      await away(NED, TYPE.annual, '2026-11-25');
      await away(PERSON.max, TYPE.annual, '2026-11-26');
      now = nov(20, 6);
      const view = (await factsViewFor(w.meta, w.connectionId))!;
      // Bob and Ned stand for sample people here.
      const sample = new Set([String(PERSON.bob), String(NED)]);
      const door = createLeaveDoor({ accounts: async () => ({ active: new Set(), hr: new Set() }), isSamplePerson: async (_db, _connection, _people, id) => sample.has(id), now: () => now });
      const reached: string[] = [];
      const tally = await runLeaveWeekly(
        {
          runtime: {
            clock: () => now,
            // Cora stands for a sample manager.
            isSample: async (_target, _rule, id) => id === '5',
            door: { ...door, weekly: async (target, rule, id) => (reached.push(id), id === String(NIA) ? Promise.reject(new Error('one bad row')) : door.weekly(target, rule, id)) },
          },
          viewFor: async () => view,
          data: (id) => w.manager.data(id) as never,
          connectionIds: async () => [w.connectionId],
          log: { warn: () => undefined },
        },
        w.connectionId,
      );
      expect(reached.sort()).toEqual([String(PERSON.max), String(NIA)]);
      expect(tally).toEqual({ managers: 2, notices: 1, sampleSkipped: 1, failed: 1 });
      const lines = await w.rows(`SELECT employee_id FROM ${w.real('notices')} WHERE kind = 'weekly'`);
      expect(lines.map((row) => String(row['employee_id']))).toEqual([String(PERSON.max)]);
      // Written by this door, with no mail: the line holds Ann alone.
      expect(await mail()).toEqual([]);
    });
  });
}
