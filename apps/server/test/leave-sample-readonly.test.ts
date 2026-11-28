// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SAMPLE PERSON IS READ-ONLY, on SQLite, Postgres and MySQL. Every verb of
 * the leave door answers `LEAVE_SAMPLE_PERSON` for them, whoever asks, and
 * changes nothing. And the sample comes out whole: after it is removed, every
 * table of the app holds only the rows it held before.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { jobsRepo } from '@adminium/meta';

import { leaveDailyJob } from '../src/leave/daily.js';
import { leaveAppManifest, leaveWorld, LEAVE_NOW, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS, said, type Reply } from './whole-server.helpers.js';

const SAM = 50;
const person = { '@person': 'pat' };
const owned = { employee_id: SAM, person_user_id: person, leave_type_id: TYPE.annual };
const request = (id: number, status: string, day: string, over: Record<string, unknown> = {}) => ({ id, ...owned, first_day: day, last_day: day, first_part: 'full', last_part: 'full', status, step: 1, units: 1000, ...over });
const SAMPLE = {
  format: 'adminium.sample/1',
  app: 'people',
  tables: [
    { ref: 'employees', rows: [{ id: SAM, user_id: person, position_id: 1, location_id: 1, listed: true }] },
    { ref: 'employment', rows: [{ id: SAM, employee_id: SAM, start_date: '2020-01-01', status: 'active' }] },
    { ref: 'employment_terms', rows: [{ id: SAM, employee_id: SAM, valid_from: '2020-01-01', pattern_id: 1, share: 1000 }] },
    {
      ref: 'leave_requests',
      rows: [
        request(501, 'pending', '2026-12-01'),
        request(502, 'approved', '2026-11-16', { last_day: '2026-11-20', units: 5000 }),
        request(503, 'approved', '2026-12-03', { proposal_first_day: '2026-12-04', proposal_last_day: '2026-12-04', proposal_first_part: 'full', proposal_last_part: 'full' }),
        request(504, 'reported', '2026-11-13', { leave_type_id: TYPE.sick }),
      ],
    },
    {
      ref: 'leave_days',
      rows: [
        { id: 901, request_id: '501', ...owned, day: '2026-12-01', part: 'am', units: 500, live: 1, state: 'pending', kind: 'leave' },
        { id: 902, request_id: '502', ...owned, day: '2026-11-16', part: 'am', units: 500, state: 'displaced', kind: 'leave' },
        // Ids as the file's numbers, into text columns: the fill writes them as a save would ("50", never SQLite's "50.0").
        { id: 903, request_id: '502', ...owned, day: '2026-11-18', part: 'am', units: 500, live: 1, state: 'approved', kind: 'leave' },
      ],
    },
    { ref: 'notices', rows: [{ id: 801, employee_id: SAM, person_user_id: person, kind: 'asked', reason: 'yours', post_key: 'sample-notice-1' }] },
    { ref: 'expiry_notices', rows: [{ id: 701, ...owned, source_year: 2026, kind: 'yearly', generation: 1, at_risk: 1000, text: 'You have a day left.', post_key: 'sample-expiry-1', sent_at: '2026-09-01T08:30:00.000Z' }] },
  ],
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a sample person [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    let before: Record<string, number>;
    const refs = (leaveAppManifest()['requiredSchema'] as { tables: { ref: string }[] }).tables.map((table) => table.ref);
    const counts = async () => Object.fromEntries(await Promise.all(refs.map(async (ref) => [ref, Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real(ref)}`))[0]!['n'])] as const)));
    const image = async () =>
      JSON.stringify([
        await w.rows(`SELECT id, status, step, units, first_day, last_day, proposal_first_day FROM ${w.real('leave_requests')} ORDER BY id`),
        await w.rows(`SELECT id, state, live, returned_at FROM ${w.real('leave_days')} ORDER BY id`),
        await w.rows(`SELECT id, read_at FROM ${w.real('notices')} ORDER BY id`),
        await w.rows(`SELECT id, seen_at, outbox_id FROM ${w.real('expiry_notices')} ORDER BY id`),
        await counts(),
      ]);
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const kept = (rest: string) => `/api/v1/leave/${w.connectionId}${rest}`;
    const post = (who: string, url: string, body?: Record<string, unknown>): Promise<Reply> => w.send(who, 'POST', url, body);

    /** Every verb, as somebody who could otherwise do it. */
    const VERBS: [string, string, () => Promise<Reply>][] = [
      ['cancel', 'hana', () => post('hana', door('/501/cancel'), { seen: { status: 'pending' } })],
      ['withdraw', 'hana', () => post('hana', door('/502/withdraw'), { reason: 'Trying it', seen: { status: 'approved' } })],
      ['change/ask', 'hana', () => post('hana', door('/502/change/ask'), { first_day: '2026-11-23', last_day: '2026-11-24', seen: { status: 'approved' } })],
      ['decide', 'hana', () => post('hana', door('/501/decide'), { to: 'approved', note: 'Trying it', seen: { status: 'pending', updated_at: new Date(LEAVE_NOW).toISOString() } })],
      ['change/decide', 'hana', () => post('hana', door('/503/change/decide'), { to: 'approved', note: 'Trying it', seen: { status: 'approved' } })],
      ['back-early/ask', 'hana', () => post('hana', door('/502/back-early/ask'), { last_day: '2026-11-17', seen: { status: 'approved' } })],
      ['back-early/confirm', 'hana', () => post('hana', door('/503/back-early/confirm'), { last_day: '2026-12-03', note: 'Trying it', seen: { status: 'approved' } })],
      ['sick', 'hana', () => post('hana', door('/sick'), { employee_id: SAM, first_day: '2026-11-17', client_key: 'leave-sample-sick-key-000001' })],
      ['sick/extend', 'hana', () => post('hana', door('/504/sick/extend'), { day: '2026-11-16', seen: { status: 'reported' } })],
      ['sick/end', 'hana', () => post('hana', door('/504/sick/end'), { day: '2026-11-13', seen: { status: 'reported' } })],
      ['sick/confirm-return', 'hana', () => post('hana', door('/504/sick/confirm-return'), { day_ids: [902] })],
      ['record-past', 'hana', () => post('hana', door('/record-past'), { employee_id: SAM, type: TYPE.annual, first_day: '2026-11-02', last_day: '2026-11-02', reason: 'Trying it' })],
      ['covers', 'hana', async () => post('hana', kept('/covers'), { for_user_id: String((await w.rows(`SELECT user_id FROM ${w.real('employees')} WHERE id = ${String(SAM)}`))[0]!['user_id']), cover_user_id: w.ids['hana'], from_day: '2026-11-23', to_day: '2026-11-24' })],
      ['notices/read', 'hana', () => post('hana', kept('/notices/801/read'))],
      ['expiry/seen', 'hana', () => post('hana', kept('/expiry/701/seen'))],
      ['expiry/send', 'hana', () => post('hana', kept('/expiry/701/send'))],
      ['a plain create', 'ann', () => w.ask('ann', { employee_id: SAM, leave_type_id: TYPE.annual, first_day: '2026-12-15', last_day: '2026-12-15' })],
    ];

    beforeAll(async () => {
      const manifest = { ...leaveAppManifest(), sampleData: { file: 'seeds/people.json', people: [{ key: 'pat', name: 'Pat Sample', role: 'staff' }] } };
      w = await leaveWorld(dialect, manifest, { 'seeds/people.json': JSON.stringify(SAMPLE) }, undefined, [], () => now);
      before = await counts();
      const queued = await w.send('owner', 'POST', '/api/v1/apps/people/sample-data', {});
      expect(said(queued), queued.body).toBe('ok');
      await w.jobs();
      expect(Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real('leave_requests')}`))[0]!['n'])).toBe(4);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it.each(VERBS.map(([name, who], index) => [name, who, index] as const))('refuses %s (as %s), and changes nothing', async (_name, _who, index) => {
      const held = await image();
      const reply = await VERBS[index]![2]();
      expect(said(reply), reply.body).toBe('409 LEAVE_SAMPLE_PERSON');
      expect(await image()).toBe(held);
    });

    it('never puts their requests in a queue or the badge, and shows them in team and calendar marked as sample', async () => {
      const queue = JSON.parse((await w.get('hana', door('/queue'))).body) as { data: { id: string }[]; badge: string };
      // HR would decide both of the sample's waiting requests (501, and the change on 503): neither is here.
      expect(queue.data).toEqual([]);
      expect(queue.badge).toBe('0');
      // The card still opens for HR: the sample is there to be looked at.
      expect((await w.get('hana', door('/501/card'))).statusCode).toBe(200);
      const teamReply = await w.get('hana', door('/team?from=2026-11-16&to=2026-11-20'));
      const team = JSON.parse(teamReply.body) as { data: { person: string; sample?: true }[] };
      expect(team.data.find((line) => line.person === String(SAM))).toMatchObject({ sample: true });
      expect(team.data.filter((line) => line.person !== String(SAM)).every((line) => line.sample === undefined)).toBe(true);
      const away = JSON.parse((await w.get('ann', door('/away?from=2026-11-16&to=2026-11-20'))).body) as { data: { rows: { person: string; sample?: true; days: { day: string }[] }[] } };
      expect(away.data.rows.find((row) => row.person === String(SAM))).toMatchObject({ sample: true, days: [{ day: '2026-11-18' }] });
    });

    it('stores a whole number from the file into a text column as a save would, so a leave read finds the row', async () => {
      const ids = await w.rows(`SELECT id, employee_id, leave_type_id FROM ${w.real('leave_days')} ORDER BY id`);
      expect(ids.map((row) => [String(row['employee_id']), String(row['leave_type_id'])])).toEqual(ids.map(() => [String(SAM), String(TYPE.annual)]));
      expect(String((await w.rows(`SELECT employee_id FROM ${w.real('notices')} WHERE id = 801`))[0]!['employee_id'])).toBe(String(SAM));
      const away = JSON.parse((await w.get('hana', door('/away?from=2026-11-18&to=2026-11-18'))).body) as { data: { rows: { person: string; days: { day: string }[] }[] } };
      expect(away.data.rows.find((row) => row.person === String(SAM))?.days.map((day) => day.day)).toEqual(['2026-11-18']);
    });

    it('says so on a quote, as data', async () => {
      const reply = await w.send('ann', 'POST', `/api/v1/data/${w.connectionId}/${w.t('leave_requests')}/dry-run`, { values: { employee_id: SAM, leave_type_id: TYPE.annual, first_day: '2026-12-15', last_day: '2026-12-15' } });
      expect(reply.statusCode, reply.body).toBe(200);
      expect((JSON.parse(reply.body) as { leave: { refusal: { code: string } } }).leave.refusal.code).toBe('LEAVE_SAMPLE_PERSON');
    });

    it('leaves a real person\'s verbs alone beside it', async () => {
      const reply = await w.ask('ann', { employee_id: PERSON.ann, leave_type_id: TYPE.annual, first_day: '2026-12-21', last_day: '2026-12-21' });
      expect(reply.statusCode, reply.body).toBe(201);
      const row = (JSON.parse(reply.body) as { data: { id: unknown; updated_at: string } }).data;
      const cancelled = await post('ann', door(`/${String(row.id)}/cancel`), { seen: { status: 'pending', updated_at: new Date(LEAVE_NOW).toISOString() } });
      expect(said(cancelled), cancelled.body).toBe('ok');
      for (const ref of ['leave_day_lots', 'leave_entries', 'notices', 'request_events']) await w.rows(`DELETE FROM ${w.real(ref)} WHERE person_user_id = '${w.ids['ann']!}' OR person_user_id = '${w.ids['max']!}'`);
      await w.rows(`DELETE FROM ${w.real('leave_days')} WHERE employee_id = '${String(PERSON.ann)}'`);
      await w.rows(`DELETE FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.ann)}'`);
      await w.rows(`DELETE FROM ${w.real('leave_balances')} WHERE employee_id = '${String(PERSON.ann)}'`);
      await w.rows(`DELETE FROM ${w.real('leave_requests')} WHERE id = ${String(row.id)}`);
    });

    it('says on every run\'s preview how many sample people it left out', async () => {
      for (const body of [{ kind: 'recount', year: 2026, input: { reason: 'Check' } }, { kind: 'close', year: 2026 }, { kind: 'leaver', scope: { employee_id: String(SAM) }, input: { last_day: '2026-12-31' } }, { kind: 'closure', year: 2026 }, { kind: 'opening', input: { go_live: '2026-12-01', balances: [{ employee_id: String(SAM), left: 1000 }] } }]) {
        const reply = await post('hana', kept('/runs'), body);
        expect(reply.statusCode, reply.body).toBe(201);
        const data = (JSON.parse(reply.body) as { data: { sampleSkipped: number; lines: { employee_id: string }[] } }).data;
        expect(data.sampleSkipped, body.kind).toBe(1);
        expect(data.lines.map((line) => line.employee_id)).not.toContain(String(SAM));
      }
      await w.rows(`DELETE FROM ${w.real('period_run_lines')}`);
      await w.rows(`DELETE FROM ${w.real('period_runs')}`);
    });

    it("is left out of the morning job: nothing is written for them, and nobody is told of their requests", async () => {
      const held = await image();
      const told = async () => (await w.rows(`SELECT kind FROM ${w.real('notices')} WHERE employee_id = '${String(SAM)}' OR post_key LIKE '%:${String(SAM)}:%' OR request_id IN ('501', '502', '503', '504')`)).length;
      const was = await told();
      // Wednesday 18 November, 06:10 in Sheffield: their report of the 13th would ask whether they are still off, and 501 has waited.
      now = Date.UTC(2026, 10, 18, 6, 10);
      try {
        await jobsRepo(w.meta).enqueue(leaveDailyJob(w.connectionId, now));
        await w.jobs();
      } finally {
        now = LEAVE_NOW;
      }
      expect(await told()).toBe(was);
      expect(await w.rows(`SELECT id FROM ${w.real('expiry_notices')} WHERE employee_id = '${String(SAM)}' AND id <> 701`)).toEqual([]);
      // What the morning wrote for the real people goes, so the sample comes out whole below.
      await w.rows(`DELETE FROM ${w.real('expiry_notices')} WHERE id <> 701`);
      expect(await image()).toBe(held);
    });

    it('comes out whole: every table holds only what it held before', async () => {
      const removed = await w.send('owner', 'POST', '/api/v1/apps/people/sample-data/remove', { keepChanged: false });
      expect(said(removed), removed.body).toBe('ok');
      expect(await counts()).toEqual(before);
    });
  });
}
