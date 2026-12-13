// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S QUEUE, NARROWED AND READ, on SQLite, Postgres and MySQL: a page
 * narrowed by inbox, team, assignee, priority, topic or tag while the tabs
 * keep their whole counts; a solved or closed ticket found under its own
 * state; the clock that decides each line, read at the queue's now; a line's
 * first words cut short; a chat's ticket nobody asked to confirm sorted above
 * the paused ones; and who a person is on the desk (`/me`).
 */
import { deskCore } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, deskTables, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { saveRound, stampTicket, type DeskClockPlace, type DeskClockRow } from '../src/desk/clocks.js';
import { DESK_SNIPPET_CHARS } from '../src/desk/queue.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const NOW = Date.now();
// A reader who works no ticket of their own and holds no desk right beyond reading.
const READER = { ...STAFF_ROLE, key: 'reader', name: 'Reader', permissions: STAFF_ROLE.permissions.filter((permission) => !permission.startsWith('desk:')) };

interface Line {
  band: string;
  clock: { name: string; basis: string; band: string; target: number; left: number; dueAt: string | null; noHours: boolean } | null;
  row: { code: string; body?: string | null };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's queue, narrowed and read [${dialect}]`, () => {
    let s: WholeServer;
    let place: DeskClockPlace;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const desk = () => `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}`;
    const queue = async (who: string, query = '') => {
      const reply = await s.get(who, `${desk()}/queue${query}`);
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { lines: Line[]; counts: Record<string, number> } }).data;
    };
    const codes = async (query: string) => (await queue('lena', query)).lines.map((line) => line.row.code);
    const always = deskCore.workingCalendar({ zone: 'UTC', week: {}, closed: [] });
    const PRIVACY = 8 * 24 * 60;
    const put = async (ticket: number, state: deskCore.DeskClockRound, name: DeskClockRow['name'] = 'first') => {
      await saveRound(place, { id: null, ticket: String(ticket), team: '1', topic: null, name, round: 1, startedAt: state.runningSince ?? NOW, calendarVersion: null, state });
      await stampTicket(place, String(ticket), always);
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: deskTables(), roles: [STAFF_ROLE, READER] }), { people: { lena: ['agent'], rosa: ['reader'] } });
      await s.rows(`INSERT INTO ${real('hours')} (id, time_zone, version) VALUES (1, 'UTC', 1)`);
      await s.rows(`INSERT INTO ${real('teams')} (id, name, hours_id) VALUES (1, 'Care', '1')`);
      await s.rows(`INSERT INTO ${real('teams')} (id, name, hours_id) VALUES (2, 'Tech', '1')`);
      await s.rows(`INSERT INTO ${real('agents')} (id, user_id, name, active) VALUES (1, '${s.ids['lena']!}', 'Lena', 1)`);
      await s.rows(`INSERT INTO ${real('team_members')} (id, team_id, agent_id) VALUES ('1', '1', '1')`);
      await s.rows(`INSERT INTO ${real('team_members')} (id, team_id, agent_id) VALUES ('2', '2', '1')`);
      await s.rows(`INSERT INTO ${real('tags')} (id, name) VALUES (1, 'warranty')`);
      const long = 'x'.repeat(DESK_SNIPPET_CHARS + 40);
      const tickets: [number, string, string | null, string, string, string, string, string | null, string][] = [
        // id, state, assignee, team, inbox, priority, topic, address state, source
        [1, 'open', '1', '1', '1', 'urgent', '1', 'confirmed', 'email'],
        [2, 'open', null, '1', '2', 'normal', '2', 'confirmed', 'email'],
        [3, 'new', null, '2', '1', 'urgent', '2', 'confirmed', 'web'],
        [4, 'waiting', '1', '2', '1', 'low', '1', 'confirmed', 'email'],
        [5, 'solved', '1', '1', '1', 'normal', '1', 'confirmed', 'email'],
        [6, 'closed', null, '1', '1', 'normal', '1', 'confirmed', 'email'],
        [7, 'new', null, '1', '1', 'normal', '1', 'unverified', 'chat'],
      ];
      for (const [id, state, assignee, team, inbox, priority, topic, address, source] of tickets) {
        const q = (value: string | null) => (value === null ? 'NULL' : `'${value}'`);
        const created = new Date(NOW - (100 - id) * MIN).toISOString().replace('T', ' ').replace('Z', '');
        await s.rows(
          `INSERT INTO ${real('tickets')} (id, code, subject, body, state, team_id, assignee_id, inbox_id, priority, priority_rank, topic_id, address_state, source, created_at) VALUES (${id}, 'T-${id}', 'Ticket ${id}', '${id === 1 ? long : 'Short'}', '${state}', '${team}', ${q(assignee)}, '${inbox}', '${priority}', 2, '${topic}', ${q(address)}, '${source}', '${created}')`,
        );
      }
      await s.rows(`INSERT INTO ${real('ticket_tags')} (id, ticket_id, tag_id) VALUES ('1', '2', '1')`);
      const view = await loadSnapshotView(s.meta, s.connectionId);
      const { db, dialect: engine } = await s.manager.data(s.connectionId);
      place = { view, rule: view.table(s.t('tickets')).table!.desk!, db, dialect: engine };
      // T-1 gone past its target, T-2 at risk, T-3 running, T-4 paused; T-7 (a chat's ticket) has no clock.
      await put(1, deskCore.startRound('calendar', PRIVACY, NOW - 9 * DAY));
      await put(2, deskCore.startRound('calendar', PRIVACY, NOW - 2 * DAY));
      await put(3, deskCore.startRound('calendar', PRIVACY, NOW - 10 * MIN));
      await put(3, deskCore.startRound('calendar', 2 * PRIVACY, NOW - 10 * MIN), 'resolution');
      await put(4, deskCore.pauseRound(always, deskCore.startRound('calendar', PRIVACY, NOW - 20 * MIN), NOW - 5 * MIN));
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('sorts a chat\'s ticket nobody asked to confirm above the paused ones', async () => {
      expect(await codes('')).toEqual(['T-1', 'T-2', 'T-3', 'T-7', 'T-4']);
    });

    it('narrows the page by each filter, and keeps every tab\'s whole count', async () => {
      const narrowed = await queue('lena', '?priority=urgent');
      expect(narrowed.lines.map((line) => line.row.code)).toEqual(['T-1', 'T-3']);
      expect(narrowed.counts.all).toBe(5);
      expect(await codes('?team=2')).toEqual(['T-3', 'T-4']);
      expect(await codes('?inbox=2')).toEqual(['T-2']);
      expect(await codes('?topic=2')).toEqual(['T-2', 'T-3']);
      expect(await codes('?assignee=none')).toEqual(['T-2', 'T-3', 'T-7']);
      expect(await codes('?assignee=1')).toEqual(['T-1', 'T-4']);
      expect(await codes('?tag=1')).toEqual(['T-2']);
      expect(await codes('?team=1&priority=urgent')).toEqual(['T-1']);
      expect(await codes('?view=mine&priority=low')).toEqual(['T-4']);
      expect(await codes('?state=new')).toEqual(['T-3', 'T-7']);
      expect(await codes('?view=unassigned&state=open')).toEqual(['T-2']);
      // A done state as a filter on an open view finds nothing: it is read as its own view.
      expect(await codes('?state=solved')).toEqual([]);
      // A product filter on a desk whose tickets keep no product narrows nothing.
      expect(await codes('?product=1')).toEqual(['T-1', 'T-2', 'T-3', 'T-7', 'T-4']);
      const refused = await s.get('lena', `${desk()}/queue?priority=whenever`);
      expect(refused.statusCode, refused.body).toBe(422);
    });

    it('finds a solved or closed ticket under its own state, and in no other view', async () => {
      expect(await codes('?view=solved')).toEqual(['T-5']);
      expect(await codes('?view=closed')).toEqual(['T-6']);
      expect(await codes('?view=all')).not.toContain('T-5');
    });

    it('reads the clock that decides each line, and cuts a line\'s first words short', async () => {
      const { lines } = await queue('lena');
      const by = new Map(lines.map((line) => [line.row.code, line]));
      expect(by.get('T-1')!.clock).toMatchObject({ name: 'first', basis: 'calendar', band: 'missed', target: PRIVACY });
      expect(by.get('T-1')!.clock!.left).toBeLessThan(0);
      expect(by.get('T-2')!.clock).toMatchObject({ band: 'at_risk' });
      // Of two running rounds, the one with the least time left decides.
      expect(by.get('T-3')!.clock).toMatchObject({ name: 'first', band: 'ok' });
      expect(by.get('T-3')!.clock!.dueAt).not.toBeNull();
      expect(by.get('T-4')!.clock).toMatchObject({ band: 'paused', dueAt: null });
      expect(by.get('T-7')!.clock).toBeNull();
      const body = by.get('T-1')!.row.body!;
      expect(body.length).toBe(DESK_SNIPPET_CHARS + 1);
      expect(body.endsWith('…')).toBe(true);
      expect(by.get('T-2')!.row.body).toBe('Short');
    });

    it('says who a person is on the desk: their agent row, teams and rights', async () => {
      const me = await s.get('lena', `${desk()}/me`);
      expect(me.statusCode, me.body).toBe(200);
      const lena = (JSON.parse(me.body) as { data: { agent: { id: string; name: string; active: boolean } | null; teams: string[]; rights: Record<string, boolean> } }).data;
      expect(lena.agent).toEqual({ id: '1', name: 'Lena', active: true });
      expect([...lena.teams].sort()).toEqual(['1', '2']);
      expect(lena.rights).toEqual({ assign: true, merge: false, release: false, macros: false, reports: false, settings: false, privacy: false });
      const other = await s.get('rosa', `${desk()}/me`);
      expect(other.statusCode, other.body).toBe(200);
      expect(JSON.parse(other.body).data).toEqual({ agent: null, teams: [], rights: { assign: false, merge: false, release: false, macros: false, reports: false, settings: false, privacy: false } });
      const none = await s.get('lena', `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('hours'))}/me`);
      expect(none.statusCode, none.body).toBe(404);
    });
  });
}
