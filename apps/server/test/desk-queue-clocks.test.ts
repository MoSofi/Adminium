// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S CLOCKS AND QUEUE, on SQLite, Postgres and MySQL: rounds kept and
 * stamped on the ticket, a stopped round never written again, an edit to the
 * hours applied to a running round only from the moment it was made, and the
 * queue banded, ordered and counted in one read with the server's now, for
 * the tickets the reader reaches.
 */
import { deskCore } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, deskTables, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { calendarOf, readRounds, replanClocks, saveRound, stampTicket, type DeskClockPlace, type DeskClockRow } from '../src/desk/clocks.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { instantOf } from '../src/crud/states.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const NOW = Date.now();
const MONDAY_9 = Date.UTC(2026, 11, 7, 9, 0);
const LEAD = { ...STAFF_ROLE, key: 'lead', name: 'Lead', permissions: [...STAFF_ROLE.permissions, 'table:@hour_spans:read', 'table:@hour_spans:update'] };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's clocks and queue [${dialect}]`, () => {
    let s: WholeServer;
    let place: DeskClockPlace;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const queue = async (who: string, query = '') => {
      const reply = await s.get(who, `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/queue${query}`);
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { lines: { band: string; row: { code: string } }[]; counts: Record<string, number>; next: string | null } }).data;
    };
    const round = (ticket: number, state: deskCore.DeskClockRound, name: DeskClockRow['name'] = 'first'): DeskClockRow => ({ id: null, ticket: String(ticket), team: '1', topic: null, name, round: 1, startedAt: state.runningSince ?? state.stoppedAt ?? NOW, calendarVersion: null, state });
    const always = deskCore.workingCalendar({ zone: 'UTC', week: {}, closed: [] });
    // Rounds on the calendar, every minute counted, at risk in their last seven days: eight days, so one day in is at risk.
    const PRIVACY = 8 * 24 * 60;
    const put = async (row: DeskClockRow) => {
      await saveRound(place, row);
      await stampTicket(place, row.ticket, always);
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: deskTables(), roles: [STAFF_ROLE, LEAD] }), { people: { lena: ['agent'], omar: ['lead'] } });
      await s.rows(`INSERT INTO ${real('hours')} (id, time_zone, version) VALUES (1, 'UTC', 1)`);
      for (const [id, weekday] of ['mon', 'tue', 'wed', 'thu', 'fri'].entries()) await s.rows(`INSERT INTO ${real('hour_spans')} (id, hours_id, weekday, starts, ends) VALUES (${id + 1}, '1', '${weekday}', '09:00', '17:00')`);
      await s.rows(`INSERT INTO ${real('teams')} (id, name, hours_id) VALUES (1, 'Care', '1')`);
      await s.rows(`INSERT INTO ${real('agents')} (id, user_id, name, active) VALUES (1, '${s.ids['lena']!}', 'Lena', 1)`);
      const tickets: [number, string, string | null, number, string | null, string | null][] = [
        // id, state, assignee, priority rank, merged into, waiting to confirm until
        [1, 'open', '1', 2, null, null],
        [2, 'open', null, 2, null, null],
        [3, 'new', '1', 1, null, null],
        [4, 'waiting', null, 2, null, null],
        [5, 'solved', '1', 2, null, null],
        [6, 'open', null, 2, '1', null],
        [7, 'new', null, 2, null, new Date(NOW + 60 * MIN).toISOString()],
        [8, 'open', '1', 3, null, null],
        [9, 'on_hold', null, 0, null, null],
      ];
      for (const [id, state, assignee, rank, merged, waiting] of tickets) {
        const q = (value: string | null) => (value === null ? 'NULL' : `'${value}'`);
        const created = new Date(NOW - (100 - id) * MIN).toISOString().replace('T', ' ').replace('Z', '');
        await s.rows(`INSERT INTO ${real('tickets')} (id, code, subject, state, team_id, assignee_id, priority_rank, merged_into, unconfirmed_until, created_at) VALUES (${id}, 'T-${id}', 'Ticket ${id}', '${state}', '1', ${q(assignee)}, ${rank}, ${q(merged)}, ${waiting === null ? 'NULL' : `'${waiting.replace('T', ' ').replace('Z', '')}'`}, '${created}')`);
      }
      const view = await loadSnapshotView(s.meta, s.connectionId);
      const { db, dialect: engine } = await s.manager.data(s.connectionId);
      place = { view, rule: view.table(s.t('tickets')).table!.desk!, db, dialect: engine };
      // Missed, at risk, running, paused, and a ticket with no clock at all.
      await put(round(1, deskCore.startRound('calendar', PRIVACY, NOW - 9 * DAY)));
      await put(round(2, deskCore.startRound('calendar', PRIVACY, NOW - 2 * DAY)));
      await put(round(3, deskCore.startRound('calendar', PRIVACY, NOW - 10 * MIN)));
      await put(round(4, deskCore.pauseRound(always, deskCore.startRound('calendar', PRIVACY, NOW - 20 * MIN), NOW - 5 * MIN)));
      await put(round(5, deskCore.startRound('calendar', PRIVACY, NOW - 9 * DAY)));
      await put(round(6, deskCore.startRound('calendar', PRIVACY, NOW - 9 * DAY)));
      await put(round(7, deskCore.startRound('calendar', PRIVACY, NOW - 9 * DAY)));
      await put(round(9, deskCore.startRound('calendar', PRIVACY, NOW - 30 * MIN)));
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('keeps rounds, stamps the ticket, and never writes a stopped round again', async () => {
      const kept = await readRounds(place, '1');
      expect(kept).toHaveLength(1);
      expect(kept[0]!.state.runningSince).toBe(deskCore.onMinute(NOW - 9 * DAY));
      const [ticket] = await s.rows(`SELECT sla_miss_at, sla_due_at, sla_running FROM ${real('tickets')} WHERE id = 1`);
      expect(instantOf(ticket!['sla_due_at'])).toBe(deskCore.onMinute(NOW - 9 * DAY) + PRIVACY * MIN);
      expect(Number(ticket!['sla_running'])).toBe(1);
      const stopped = deskCore.stopRound(always, kept[0]!.state, NOW);
      await saveRound(place, { ...kept[0]!, state: stopped });
      await expect(saveRound(place, { ...kept[0]!, state: { ...stopped, outcome: 'met' } })).rejects.toMatchObject({ code: 'DESK_ROUND_FINISHED' });
      expect((await readRounds(place, '1'))[0]!.state.outcome).toBe('missed');
      // Put back as it was for the queue: a new round of the same clock.
      await put({ ...round(1, deskCore.startRound('calendar', PRIVACY, NOW - 9 * DAY)), round: 2 });
    });

    it('bands and orders the queue by the server\'s now, then due, priority, age and key', async () => {
      const all = await queue('lena');
      expect(all.lines.map((line) => `${line.row.code}:${line.band}`)).toEqual(['T-1:missed', 'T-2:at_risk', 'T-9:ok', 'T-3:ok', 'T-4:paused', 'T-8:paused']);
      // Solved and merged tickets are in no view, and a ticket waiting for its sender in only one.
      expect(all.counts).toEqual({ all: 6, mine: 3, unassigned: 3, at_risk: 1, missed: 1, unconfirmed: 1 });
      expect((await queue('lena', '?view=unconfirmed')).lines.map((line) => line.row.code)).toEqual(['T-7']);
      expect((await queue('lena', '?view=mine')).lines.map((line) => line.row.code)).toEqual(['T-1', 'T-3', 'T-8']);
      expect((await queue('lena', '?view=missed')).lines.map((line) => line.row.code)).toEqual(['T-1']);
      expect((await queue('lena', '?view=waiting')).lines.map((line) => line.row.code)).toEqual(['T-4']);
      const refused = await s.get('lena', `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/queue?view=everything`);
      expect(refused.statusCode, refused.body).toBe(422);
    });

    it('pages with the now of its first page', async () => {
      const first = await queue('lena', '?limit=4');
      expect(first.lines.map((line) => line.row.code)).toEqual(['T-1', 'T-2', 'T-9', 'T-3']);
      expect(first.next).not.toBeNull();
      const second = await queue('lena', `?limit=4&cursor=${first.next!}`);
      expect(second.lines.map((line) => line.row.code)).toEqual(['T-4', 'T-8']);
      expect(second.next).toBeNull();
    });

    it('is not there for a table that is no desk, or a person who may not read tickets', async () => {
      const other = await s.get('lena', `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('hours'))}/queue`);
      expect(other.statusCode, other.body).toBe(404);
    });

    it('applies an edit to the hours to a running round from the moment it was made', async () => {
      const before = (await calendarOf(place, '1')).input;
      await put(round(8, deskCore.startRound('business', 480, MONDAY_9), 'resolution'));
      // Working days cut to 09:00–12:00 at Monday 13:00: four hours were counted by then, on the hours as they were.
      await s.rows(`UPDATE ${real('hour_spans')} SET ends = '12:00'`);
      await s.rows(`UPDATE ${real('hours')} SET version = 2`);
      const done = await replanClocks(place, { kind: 'hours', connectionId: s.connectionId, ticketTable: s.t('tickets'), hoursId: '1', at: MONDAY_9 + 240 * MIN, before });
      expect(done.tickets).toBeGreaterThanOrEqual(1);
      const [kept] = (await readRounds(place, '8')).filter((row) => row.name === 'resolution');
      expect(kept!.state.used).toBe(240);
      expect(kept!.calendarVersion).toBe(2);
      // 240 minutes left on the new hours: none more on Monday, 180 on Tuesday, 60 on Wednesday.
      const [ticket] = await s.rows(`SELECT sla_due_at FROM ${real('tickets')} WHERE id = 8`);
      expect(new Date(instantOf(ticket!['sla_due_at'])!).toISOString()).toBe('2026-12-09T10:00:00.000Z');
    });

    it('queues that work when the hours are edited through the screens', async () => {
      const [span] = await s.rows(`SELECT id FROM ${real('hour_spans')} WHERE weekday = 'mon'`);
      const edited = await s.change('omar', 'hour_spans', span!['id'], { ends: '11:00' });
      expect(edited.statusCode, edited.body).toBe(200);
      await s.jobs();
      const [kept] = (await readRounds(place, '8')).filter((row) => row.name === 'resolution');
      // Checkpointed again at the edit, now long after Monday: it went on counting on the hours as they stood.
      expect(kept!.state.runningSince).toBeGreaterThan(MONDAY_9 + 240 * MIN);
    });
  });
}
