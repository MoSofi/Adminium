// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S FIGURES, on SQLite, Postgres and MySQL: Reports and the Support
 * Overview's cards are worked out by one function over the same rows. The
 * cards are whole or refused; Reports ask for the desk's reports right, split
 * by team only where a team has three active people, say when the desk is so
 * small its figures describe individuals, and list each person's open
 * tickets, in name order, only while the desk's per-person switch is on.
 */
import { deskCore } from '@adminium/manifest';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, deskTables, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { saveRound, stampTicket, type DeskClockPlace, type DeskClockRow } from '../src/desk/clocks.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const DAY = 86_400_000;
const NOW = Date.now();
const LEAD = { ...STAFF_ROLE, key: 'lead', name: 'Lead', permissions: [...STAFF_ROLE.permissions, 'desk:@:reports'] };
const at = (ms: number): string => new Date(ms).toISOString().replace('T', ' ').replace('Z', '');

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's figures [${dialect}]`, () => {
    let s: WholeServer;
    let place: DeskClockPlace;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const tickets = () => encodeURIComponent(s.t('tickets'));
    const card = (who: string, desk: Record<string, unknown>, shape: string) => {
      const table = s.t('tickets');
      return s.send(who, 'POST', '/api/v1/widget-data/query', { descriptor: { connectionId: s.connectionId, kind: 'desk-figures', source: { schema: table.slice(0, table.lastIndexOf('.')), name: real('tickets') }, shape, desk } });
    };
    const body = (reply: { body: string }) => JSON.parse(reply.body) as { result: Record<string, unknown>; error?: { code: string } };
    const always = deskCore.workingCalendar({ zone: 'UTC', week: {}, closed: [] });
    const round = (ticket: number, name: DeskClockRow['name'], state: deskCore.DeskClockRound, team = '1'): DeskClockRow => ({ id: null, ticket: String(ticket), team, topic: null, name, round: 1, startedAt: state.runningSince ?? NOW - DAY, calendarVersion: null, state });
    const finished = (target: number, used: number, ago: number, basis: 'business' | 'calendar' = 'business'): deskCore.DeskClockRound => ({ basis, target, used, runningSince: null, missAt: used > target ? NOW - ago - MIN : null, stoppedAt: deskCore.onMinute(NOW - ago), outcome: used > target ? 'missed' : 'met' });

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: deskTables(), roles: [STAFF_ROLE, LEAD] }), { people: { lena: ['agent'], omar: ['lead'] } });
      await s.rows(`INSERT INTO ${real('desk_settings')} (id, per_person) VALUES (1, 0)`);
      await s.rows(`INSERT INTO ${real('teams')} (id, name) VALUES (1, 'Care'), (2, 'Tech')`);
      for (const [id, name, active] of [[1, 'Lena', 1], [2, 'Ana', 1], [3, 'Bo', 1], [4, 'Cy', 1], [5, 'Dee', 0]] as const) {
        await s.rows(`INSERT INTO ${real('agents')} (id, user_id, name, active) VALUES (${id}, ${id === 1 ? `'${s.ids['lena']!}'` : 'NULL'}, '${name}', ${active})`);
      }
      // Care has three active people; Tech one, and one who left.
      for (const [id, team, agent] of [[1, 1, 1], [2, 1, 2], [3, 1, 3], [4, 2, 4], [5, 2, 5]] as const) await s.rows(`INSERT INTO ${real('team_members')} (id, team_id, agent_id) VALUES ('${id}', '${team}', '${agent}')`);
      for (const [id, kind] of [[1, 'billing'], [2, 'setup']] as const) await s.rows(`INSERT INTO ${real('topics')} (id, kind) VALUES (${id}, '${kind}')`);
      const rows: [number, string, string, string | null, string, number][] = [
        // id, state, team, assignee, topic, made days ago
        [1, 'solved', '1', '1', '1', 2],
        [2, 'open', '1', '2', '1', 3],
        [3, 'open', '1', null, '2', 1],
        [4, 'open', '2', '4', '2', 4],
        [5, 'open', '1', '1', '2', 20],
      ];
      for (const [id, state, team, assignee, topic, ago] of rows) {
        await s.rows(`INSERT INTO ${real('tickets')} (id, code, subject, state, team_id, assignee_id, topic_id, priority_rank, created_at) VALUES (${id}, 'T-${id}', 'Ticket ${id}', '${state}', '${team}', ${assignee === null ? 'NULL' : `'${assignee}'`}, '${topic}', 2, '${at(NOW - ago * DAY)}')`);
      }
      // A ticket merged into another, and a guest's waiting to be confirmed: in no figure.
      await s.rows(`INSERT INTO ${real('tickets')} (id, code, state, team_id, topic_id, merged_into, created_at) VALUES (6, 'T-6', 'open', '1', '1', '2', '${at(NOW - DAY)}')`);
      await s.rows(`INSERT INTO ${real('tickets')} (id, code, state, team_id, topic_id, unconfirmed_until, created_at) VALUES (7, 'T-7', 'new', '1', '1', '${at(NOW + DAY)}', '${at(NOW - DAY)}')`);
      const view = await loadSnapshotView(s.meta, s.connectionId);
      const { db, dialect: engine } = await s.manager.data(s.connectionId);
      place = { view, rule: view.table(s.t('tickets')).table!.desk!, db, dialect: engine };
      const put = async (row: DeskClockRow) => {
        await saveRound(place, row);
        await stampTicket(place, row.ticket, always);
      };
      await put(round(1, 'first', finished(60, 30, 2 * DAY - 30 * MIN)));
      await put(round(1, 'resolution', finished(480, 200, DAY)));
      await put(round(2, 'first', finished(60, 90, 2 * DAY)));
      await put(round(4, 'first', finished(60, 20, 3 * DAY), '2'));
      await put(round(6, 'first', finished(60, 10, DAY)));
      await put(round(7, 'first', finished(60, 10, DAY)));
      // At risk now: a reply due soon, and a data-protection request inside its last week.
      await put(round(3, 'first', deskCore.startRound('calendar', 60, NOW - 50 * MIN)));
      await put(round(2, 'resolution', deskCore.startRound('calendar', 30 * 24 * 60, NOW - 27 * DAY), '1'));
      await s.rows(`INSERT INTO ${real('ticket_ratings')} (id, ticket_id, score, answered_at) VALUES (1, '1', 'good', '${at(NOW - DAY)}')`);
      await s.rows(`INSERT INTO ${real('held_mail')} (id, reason, subject, received_at) VALUES (1, 'unknown_sender', 'Hello', '${at(NOW - MIN)}')`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('answers the cards to a holder of the reports right who reaches every ticket', async () => {
      const tiles = await card('omar', { figure: 'tiles' }, 'record');
      expect(tiles.statusCode, tiles.body).toBe(200);
      const row = body(tiles).result['row'];
      // Made in seven days: 1–4. Solved: one resolution round. First replies 30 and 90 minutes: the lower median. Met 3 of 4.
      expect(row).toEqual({ open: 4, atRisk: 2, missed: 0, created: 4, solved: 1, firstReplyMedian: 30, targetsMet: 75, rating: null });
      expect(JSON.stringify(body(tiles).result['columns'])).toContain('First reply, median minutes');
      const one = await card('owner', { figure: 'tiles', metric: 'created', days: 30 }, 'single-metric');
      expect(body(one).result['value']).toBe(5);
      const weeks = body(await card('omar', { figure: 'weeks' }, 'multi-timeseries')).result['series'] as { key: string; points: { v: number }[] }[];
      expect(weeks.map((one) => one.points.length)).toEqual([8, 8]);
      expect(weeks.find((one) => one.key === 'created')!.points.reduce((sum, point) => sum + point.v, 0)).toBe(5);
      const topics = body(await card('omar', { figure: 'topics' }, 'categorical')).result['items'] as { key: string; value: number }[];
      expect(topics.map((one) => [one.key, one.value])).toEqual([['1', 2], ['2', 2]]);
    });

    it('lists what needs the desk: the soonest at-risk tickets, data-protection requests at risk, held mail', async () => {
      const reply = await card('omar', { figure: 'needs-you' }, 'record-list');
      expect(reply.statusCode, reply.body).toBe(200);
      const rows = body(reply).result['rows'] as { kind: string; code?: string; count?: number }[];
      expect(rows.map((one) => one.kind)).toEqual(['at-risk', 'privacy', 'held']);
      expect(rows[0]!.code).toBe('T-3');
      expect(rows[1]!.code).toBe('T-2');
      expect(rows[2]!.count).toBe(1);
    });

    it('refuses the cards to anybody without the reports right, never in part', async () => {
      const reply = await card('lena', { figure: 'tiles' }, 'record');
      expect(reply.statusCode, reply.body).toBe(403);
      expect(body(reply).error?.code).toBe('TEAM_FIGURE_WHOLE_ONLY');
      const wrong = await card('omar', { figure: 'weeks' }, 'record');
      expect(wrong.statusCode).toBe(422);
    });

    it('reports the period, by team where a team is big enough, and with no person while the switch is off', async () => {
      const refused = await s.get('lena', `/api/v1/desk/${s.connectionId}/${tickets()}/reports`);
      expect(refused.statusCode, refused.body).toBe(403);
      const reply = await s.get('omar', `/api/v1/desk/${s.connectionId}/${tickets()}/reports`);
      expect(reply.statusCode, reply.body).toBe(200);
      const data = (JSON.parse(reply.body) as { data: Record<string, unknown> }).data as {
        figures: { created: number; solved: number; targetsMet: { met: number; of: number } };
        byTeam: { name: string; created: number }[];
        teamsWithheld: number;
        describesIndividuals: boolean;
        workload: unknown;
        weeks: unknown[];
      };
      expect(data.figures.created).toBe(5);
      expect(data.figures.targetsMet).toMatchObject({ met: 3, of: 4 });
      expect(data.byTeam.map((one) => [one.name, one.created])).toEqual([['Care', 4]]);
      expect(data.teamsWithheld).toBe(1);
      expect(data.describesIndividuals).toBe(false);
      expect(data.workload).toBeNull();
      expect(data.weeks).toHaveLength(8);
      const bad = await s.get('omar', `/api/v1/desk/${s.connectionId}/${tickets()}/reports?from=${encodeURIComponent(new Date(NOW - 400 * DAY).toISOString())}`);
      expect(bad.statusCode).toBe(422);
    });

    it("lists each person's open tickets, in name order, while the switch is on", async () => {
      await s.rows(`UPDATE ${real('desk_settings')} SET per_person = 1`);
      try {
        const reply = await s.get('omar', `/api/v1/desk/${s.connectionId}/${tickets()}/reports`);
        const data = (JSON.parse(reply.body) as { data: { workload: { name: string; open: number }[] } }).data;
        expect(data.workload.map((one) => [one.name, one.open])).toEqual([['Ana', 1], ['Cy', 1], ['Lena', 1]]);
      } finally {
        await s.rows(`UPDATE ${real('desk_settings')} SET per_person = 0`);
      }
    });

    it('lists the confirmed requests nobody has started, once they are ten minutes in', async () => {
      // An instant each engine reads as one, near the ten-minute line: zoned text, or on MySQL's DATETIME the server
      // process's own wall clock, as the engine keeps one there.
      const pad = (n: number): string => String(n).padStart(2, '0');
      const wall = (d: Date): string => `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      const instant = (ms: number): string => (dialect === 'mysql' ? wall(new Date(ms)) : new Date(ms).toISOString());
      // Through the app's own connection, whose MySQL session is in UTC.
      const { db } = await s.manager.data(s.connectionId);
      const ticket = (id: number, extra: string, minutes: number, assignee: string | null = null, state = 'new') =>
        sql.raw(`INSERT INTO ${real('tickets')} (id, code, state, team_id, assignee_id, address_state, created_at${extra === '' ? '' : ', merged_into'}) VALUES (${id}, 'T-${id}', '${state}', '1', ${assignee === null ? 'NULL' : `'${assignee}'`}, 'confirmed', '${instant(Date.now() - minutes * MIN)}'${extra === '' ? '' : `, '${extra}'`})`).execute(db);
      await ticket(8, '', 30);
      await ticket(9, '', 5);
      await ticket(10, '', 30, '1');
      await ticket(11, '', 30);
      await ticket(12, '', 30, null, 'solved');
      await ticket(13, '2', 30);
      // One with a clock has started.
      await saveRound(place, round(11, 'first', deskCore.startRound('calendar', 60, NOW - 30 * MIN)));
      const reply = await card('omar', { figure: 'needs-you' }, 'record-list');
      const result = body(reply).result;
      const rows = result['rows'] as { kind: string; count?: number }[];
      expect(rows.at(-1)).toEqual({ kind: 'unstarted', count: 1 });
      expect(JSON.stringify(result['columns'])).toContain('Confirmed, not started');
    });
  });
}
