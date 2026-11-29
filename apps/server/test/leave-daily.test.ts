// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE MORNING, on SQLite, Postgres and MySQL. The job does each person's
 * morning when their location's clock reads 06:xx, and writes only what time
 * passing calls for: the next person up told once the manager's wait has run
 * out (`waited`), a cover told on their first day (`covering`), a sick report
 * whose last day has gone by asking its person (`still-off`, on a day they
 * work), a leaver told what they are owed on their last day (`days-owed`), and
 * the yearly notice once its time has come. Run again the same day, or on a
 * clock put back, it writes nothing more. One person failing stops nobody.
 *
 * The company is the door's: Max manages Ann and Bob and reports to Cora; Nia
 * leads Ned and may cover; Hana is HR. Sheffield (Europe/London) is UTC in
 * November and an hour ahead in July. Bob moves to Kiritimati (UTC+14) to
 * cross a day line.
 */
import { jobsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { hourInZone, LEAVE_DAILY_JOB, LEAVE_DAILY_SCHEDULE, leaveDailyJob, runLeaveDaily } from '../src/leave/daily.js';
import { createLeaveDoor } from '../src/leave/door.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { asking, clearLeave, LEAVE_NOW, leaveDoorWorld, leavePeopleDoorManifest, PERSON, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

/** A moment in November 2026, when Sheffield's clock is UTC. */
const nov = (day: number, hour: number, minute = 10): number => Date.UTC(2026, 10, day, hour, minute);

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the leave morning [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const kept = (rest: string) => `/api/v1/leave/${w.connectionId}${rest}`;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const notices = async (kind?: string) =>
      (await w.rows(`SELECT kind, employee_id, request_id, reason, post_key FROM ${w.real('notices')}${kind === undefined ? '' : ` WHERE kind = '${kind}'`} ORDER BY id`)).map((row) => ({
        kind: String(row['kind']),
        to: String(row['employee_id']),
        request: row['request_id'] === null ? null : String(row['request_id']),
        reason: String(row['reason']),
        key: String(row['post_key']),
      }));
    const count = async (ref: string) => Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real(ref)}`))[0]!['n']);
    /** The schedule's job for this connection at this moment, run as the worker runs it. */
    const morning = async (at: number): Promise<void> => {
      now = at;
      await jobsRepo(w.meta).enqueue(leaveDailyJob(w.connectionId, at));
      await w.jobs();
      const failed = await w.meta.db.selectFrom('adminium_jobs').select(['status', 'lastError']).where('kind', '=', LEAVE_DAILY_JOB).where('status', '!=', 'succeeded').execute();
      expect(failed).toEqual([]);
    };
    const idOf = (reply: { body: string }) => String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, leavePeopleDoorManifest(), [], () => now);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });
    const clear = async (): Promise<void> => {
      // The mail written for notices points at them: it goes first.
      await w.rows(`DELETE FROM ${w.real('outbox_messages')}`);
      await clearLeave(w);
    };
    beforeEach(async () => {
      now = LEAVE_NOW;
      await clear();
      await w.rows(`UPDATE ${w.real('employees')} SET left_on = NULL`);
    });

    it('is on the schedule, every hour', () => {
      expect(w.scheduler.names()).toContain(LEAVE_DAILY_SCHEDULE);
    });

    it("tells the next person up once the manager's wait has run out, once, whatever the clock does after", async () => {
      const asked = await w.ask('ann', asking());
      expect(asked.statusCode, asked.body).toBe(201);
      const id = idOf(asked);
      expect(await notices()).toEqual([expect.objectContaining({ kind: 'asked', to: String(PERSON.max), reason: 'manager' })]);
      // Wednesday: one of Max's two working days has passed.
      await morning(nov(18, 6));
      expect(await notices('waited')).toEqual([]);
      // Thursday: both. Cora, Max's manager, may decide it too.
      await morning(nov(19, 6));
      expect(await notices('waited')).toEqual([{ kind: 'waited', to: '5', request: id, reason: 'next-up', key: `waited:${id}:1:5:next-up` }]);
      const all = await count('notices');
      await morning(nov(19, 6, 40));
      await morning(nov(18, 6));
      await morning(nov(19, 6));
      expect(await count('notices')).toBe(all);
    });

    /** Approved leave of `who`, signed by Max as the door would have it, asked at the world's own moment. */
    const approved = async (who: 'ann' | 'bob', first: string, last: string) => {
      const reply = await w.ask(who, asking({ employee_id: PERSON[who], first_day: first, last_day: last }));
      expect(reply.statusCode, reply.body).toBe(201);
      const row = (JSON.parse(reply.body) as { data: { id: unknown; updated_at: unknown } }).data;
      const id = String(row.id);
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved' WHERE id = ${id}`);
      await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${id}'`);
      await w.rows(`INSERT INTO ${w.real('request_events')} (request_id, kind, by_user_id, as_role, from_state, to_state) VALUES ('${id}', 'approved', '${w.ids['max']!}', 'manager', 'pending', 'approved')`);
      return { id, seen: { status: 'approved', updated_at: String(row.updated_at) } };
    };
    const verb = (who: string, id: string, name: string, body: Record<string, unknown>) => w.send(who, 'POST', door(`/${id}/${name}`), body);

    it("counts a change's wait from when the change was asked, not from the first ask", async () => {
      const { id, seen } = await approved('ann', '2026-12-07', '2026-12-08');
      // Thursday 19 November, two days after the leave was first asked for.
      now = nov(19, 10);
      const asked = await verb('ann', id, 'change/ask', { first_day: '2026-12-09', last_day: '2026-12-10', seen });
      expect(asked.statusCode, asked.body).toBe(200);
      // Friday: one of Max's two working days since the change.
      await morning(nov(20, 6));
      expect(await notices('waited')).toEqual([]);
      // Monday: both.
      await morning(nov(23, 6));
      expect((await notices('waited')).map((one) => [one.request, one.to, one.reason])).toEqual([[id, '5', 'next-up']]);
    });

    it('counts a request to give up approved leave from its own ask too', async () => {
      const { id, seen } = await approved('ann', '2026-12-14', '2026-12-14');
      now = nov(19, 10);
      const asked = await verb('ann', id, 'change/ask', { cancel: true, seen });
      expect(asked.statusCode, asked.body).toBe(200);
      await morning(nov(20, 6));
      expect(await notices('waited')).toEqual([]);
      await morning(nov(23, 6));
      expect((await notices('waited')).map((one) => one.request)).toEqual([id]);
    });

    it("counts a change's day where the person is: asked on Wednesday in UTC, Thursday in Kiritimati", async () => {
      await w.rows(`INSERT INTO ${w.real(refOf('locations'))} (id, time_zone, policy_group_id) VALUES (2, 'Pacific/Kiritimati', '1')`);
      await w.rows(`INSERT INTO ${w.real(refOf('years'))} (id, location_id, year, confirmed_at) VALUES (3, '2', 2026, '2026-01-01 00:00:00'), (4, '2', 2027, '2026-01-01 00:00:00')`);
      await w.rows(`UPDATE ${w.real('employees')} SET location_id = 2 WHERE id = ${String(PERSON.bob)}`);
      try {
        const { id, seen } = await approved('bob', '2026-12-07', '2026-12-07');
        // 12:00 UTC on Wednesday 18 is 02:00 on Thursday 19 in Kiritimati: the change's wait counts from Thursday.
        now = Date.UTC(2026, 10, 18, 12, 0);
        const asked = await verb('bob', id, 'change/ask', { first_day: '2026-12-08', last_day: '2026-12-08', seen });
        expect(asked.statusCode, asked.body).toBe(200);
        // Bob's mornings are 06:10 in Kiritimati; Max counts his own working days in Sheffield.
        // Saturday 21 there (Max's Friday 20): from a Wednesday this would be two days, from Thursday it is one.
        expect(hourInZone(Date.UTC(2026, 10, 20, 16, 10), 'Pacific/Kiritimati')).toBe(6);
        await morning(Date.UTC(2026, 10, 20, 16, 10));
        // Monday 23 there (Max's Sunday 22): still one.
        await morning(Date.UTC(2026, 10, 22, 16, 10));
        expect(await notices('waited')).toEqual([]);
        // Tuesday 24 there (Max's Monday 23): two.
        await morning(Date.UTC(2026, 10, 23, 16, 10));
        expect((await notices('waited')).map((one) => one.request)).toEqual([id]);
      } finally {
        await clear();
        await w.rows(`UPDATE ${w.real('employees')} SET location_id = 1 WHERE id = ${String(PERSON.bob)}`);
        await w.rows(`DELETE FROM ${w.real(refOf('years'))} WHERE location_id = '2'`);
        await w.rows(`DELETE FROM ${w.real(refOf('locations'))} WHERE id = 2`);
      }
    });

    it('does nobody\'s morning outside 06:xx where they are', async () => {
      const reported = await w.send('ann', 'POST', door('/sick'), { first_day: '2026-11-17', client_key: 'leave-daily-sick-key-000001' });
      expect(reported.statusCode, reported.body).toBe(201);
      await morning(nov(18, 5, 59));
      await morning(nov(18, 7, 0));
      expect(await notices('still-off')).toEqual([]);
      await morning(nov(18, 6, 0));
      const id = idOf(reported);
      expect(await notices('still-off')).toEqual([{ kind: 'still-off', to: String(PERSON.ann), request: id, reason: 'yours', key: `still-off:${id}@2026-11-17:-:${String(PERSON.ann)}:yours` }]);
      await morning(nov(18, 6, 30));
      expect(await notices('still-off')).toHaveLength(1);
    });

    it('asks again after each last day, and never on a day they do not work', async () => {
      const reported = await w.send('ann', 'POST', door('/sick'), { first_day: '2026-11-17', client_key: 'leave-daily-sick-key-000002' });
      expect(reported.statusCode, reported.body).toBe(201);
      const id = idOf(reported);
      await w.rows(`UPDATE ${w.real('leave_requests')} SET last_day = '2026-11-20' WHERE id = ${id}`);
      // Saturday and Sunday are not Ann's days.
      await morning(Date.UTC(2026, 10, 21, 6, 10));
      await morning(Date.UTC(2026, 10, 22, 6, 10));
      expect(await notices('still-off')).toEqual([]);
      await morning(Date.UTC(2026, 10, 23, 6, 10));
      expect((await notices('still-off')).map((one) => one.key)).toEqual([`still-off:${id}@2026-11-20:-:${String(PERSON.ann)}:yours`]);
    });

    it('counts the day and the hour where the person is: Kiritimati is a day ahead of UTC', async () => {
      await w.rows(`INSERT INTO ${w.real(refOf('locations'))} (id, time_zone, policy_group_id) VALUES (2, 'Pacific/Kiritimati', '1')`);
      await w.rows(`INSERT INTO ${w.real(refOf('years'))} (id, location_id, year, confirmed_at) VALUES (3, '2', 2026, '2026-01-01 00:00:00'), (4, '2', 2027, '2026-01-01 00:00:00')`);
      await w.rows(`UPDATE ${w.real('employees')} SET location_id = 2 WHERE id = ${String(PERSON.bob)}`);
      try {
        // Wednesday 18 November, 10:00 in Kiritimati.
        now = Date.UTC(2026, 10, 17, 20, 0);
        const reported = await w.send('bob', 'POST', door('/sick'), { first_day: '2026-11-18', client_key: 'leave-daily-sick-key-000003' });
        expect(reported.statusCode, reported.body).toBe(201);
        const id = idOf(reported);
        // 05:10 on Thursday there: not yet.
        await morning(Date.UTC(2026, 10, 18, 15, 10));
        expect(await notices('still-off')).toEqual([]);
        // 06:10 on Thursday there, while UTC still reads Wednesday 18, the report's last day.
        expect(hourInZone(Date.UTC(2026, 10, 18, 16, 10), 'Pacific/Kiritimati')).toBe(6);
        await morning(Date.UTC(2026, 10, 18, 16, 10));
        expect((await notices('still-off')).map((one) => one.key)).toEqual([`still-off:${id}@2026-11-18:-:${String(PERSON.bob)}:yours`]);
      } finally {
        await clear();
        await w.rows(`UPDATE ${w.real('employees')} SET location_id = 1 WHERE id = ${String(PERSON.bob)}`);
        await w.rows(`DELETE FROM ${w.real(refOf('years'))} WHERE location_id = '2'`);
        await w.rows(`DELETE FROM ${w.real(refOf('locations'))} WHERE id = 2`);
      }
    });

    it('tells a cover on their first day, once; and at once when the cover starts today', async () => {
      const set = await w.send('max', 'POST', kept('/covers'), { for_user_id: w.ids['max'], cover_user_id: w.ids['nia'], from_day: '2026-11-19', to_day: '2026-11-20' });
      expect(set.statusCode, set.body).toBe(201);
      const cover = idOf(set);
      await morning(nov(18, 6));
      expect(await notices('covering')).toEqual([]);
      await morning(nov(19, 6));
      await morning(nov(19, 6, 50));
      expect(await notices('covering')).toEqual([{ kind: 'covering', to: '6', request: null, reason: 'cover', key: `covering:cover-${cover}:-:6:cover` }]);
      now = LEAVE_NOW;
      const today = await w.send('max', 'POST', kept('/covers'), { for_user_id: w.ids['max'], cover_user_id: w.ids['hana'], from_day: '2026-11-17', to_day: '2026-11-17' });
      expect(today.statusCode, today.body).toBe(201);
      expect((await notices('covering')).map((one) => one.to)).toEqual(['6', String(PERSON.hana)]);
    });

    it("tells a leaver what they are owed on their last day, once, and a quiet leaving nothing", async () => {
      const runs = (rest = '') => kept(`/runs${rest}`);
      const leave = async (employee: number, input: Record<string, unknown>): Promise<string> => {
        const preview = await w.send('hana', 'POST', runs(), { kind: 'leaver', scope: { employee_id: String(employee) }, input: { last_day: '2026-11-19', ...input } });
        expect(preview.statusCode, preview.body).toBe(201);
        const data = (JSON.parse(preview.body) as { data: { run: { id: string }; lines: { id: string }[] } }).data;
        const applied = await w.send('hana', 'POST', runs(`/${data.run.id}/apply`), {});
        expect((JSON.parse(applied.body) as { data: { applied: string[] } }).data.applied, applied.body).toHaveLength(1);
        return data.lines[0]!.id;
      };
      const bob = await leave(PERSON.bob, { announced: true });
      await leave(PERSON.ann, { quiet: true });
      await morning(nov(18, 6));
      expect(await notices('days-owed')).toEqual([]);
      await morning(nov(19, 6));
      await morning(nov(19, 6, 30));
      expect(await notices('days-owed')).toEqual([{ kind: 'days-owed', to: String(PERSON.bob), request: null, reason: 'yours', key: `days-owed:leaving-${bob}:-:${String(PERSON.bob)}:yours` }]);
      // Their access ended with the day, which has passed on the real clock: given back for the cases after this one.
      for (const who of ['bob', 'ann']) await usersRepo(w.meta).setAccessEnd(w.ids[who]!, null, Date.now());
    });

    it('sends the yearly notice once its time has come, and not before', async () => {
      // 1 July, 06:10 in Sheffield (05:10 UTC): the notice is months off.
      await morning(Date.UTC(2026, 6, 1, 5, 10));
      expect(await count('expiry_notices')).toBe(0);
      // 19 November: everyone with annual days left this year is told, an opened year or not.
      await morning(nov(19, 6));
      const written = await w.rows(`SELECT employee_id, kind, source_year, generation FROM ${w.real('expiry_notices')} ORDER BY employee_id`);
      expect(written.map((row) => [String(row['employee_id']), row['kind'], Number(row['source_year']), Number(row['generation'])])).toEqual(['1', '2', '3', '4', '5', '6', '7'].map((id) => [id, 'yearly', 2026, 1]));
      await morning(nov(19, 6, 20));
      expect(await count('expiry_notices')).toBe(7);
    });

    it('stops nobody when one person fails, and counts who it did and did not reach', async () => {
      now = nov(19, 6);
      const view = (await factsViewFor(w.meta, w.connectionId))!;
      const real = createLeaveDoor({ accounts: async () => ({ active: new Set(), hr: new Set() }), isSamplePerson: async () => false, now: () => now });
      const reached: string[] = [];
      const tally = await runLeaveDaily(
        {
          runtime: {
            clock: () => now,
            isSample: async (_target, _rule, id) => id === String(PERSON.hana),
            door: { ...real, daily: async (_target, _rule, id) => (reached.push(id), id === String(PERSON.ann) ? Promise.reject(new Error('one bad row')) : 1) },
            periods: undefined,
          },
          viewFor: async () => view,
          data: (id) => w.manager.data(id) as never,
          connectionIds: async () => [w.connectionId],
          log: { warn: () => undefined },
        },
        w.connectionId,
      );
      // Everyone but Hana, who stands for a sample person here, in the order the people were read; Ann's failure stopped nobody after her.
      expect(reached.sort()).toEqual(['1', '2', '3', '5', '6', '7']);
      expect(tally).toMatchObject({ people: 6, notices: 5, sampleSkipped: 1, failed: 1 });
      // At 05:59 it is nobody's morning.
      now = nov(19, 5, 59);
      reached.length = 0;
      const none = await runLeaveDaily({ runtime: { clock: () => now, isSample: async () => false, door: { ...real, daily: async (_t, _r, id) => (reached.push(id), 0) }, periods: undefined }, viewFor: async () => view, data: (id) => w.manager.data(id) as never, connectionIds: async () => [w.connectionId], log: { warn: () => undefined } }, w.connectionId);
      expect([none.people, reached]).toEqual([0, []]);
    });
  });
}
