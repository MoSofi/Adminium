// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE FIGURES, on SQLite, Postgres and MySQL: the Overview's figures
 * through the widget door, worked out on the server for the whole company and
 * answered whole or refused.
 *
 * The company is the door's (Max manages Ann and Bob and reports to Cora; Nia
 * leads Ned; Hana is HR), on Tuesday 17 November 2026. Max is off sick today.
 * Ann has spent days in March and November and is booked for the 24th and 7
 * December, which she has asked to move; Bob waits on two requests and his
 * last day is the 27th; Nia, who reports to nobody, waits at HR; Ned starts on
 * Monday, in no team yet. Bob's public holidays charged to his allowance are
 * spent leave, and nobody's absence. The absence-by-team switch is on, as the
 * figure by team needs it.
 */
import { userPrefsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { asking, leaveAppManifest, leaveDoorWorld, PERSON, TYPE, withHrReadPii, withTeamReportSwitch, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS, said } from './whole-server.helpers.js';

const NIA = 6;
const NED = 7;

/** Every label an answer carries, wherever it sits: a series', a bar's, a team's, a column's, and a choice's words. */
function labelsIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(labelsIn);
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => {
    if (key === 'label') return [String(inner)];
    if (key === 'enumLabels') return Object.values(inner as Record<string, string>);
    return labelsIn(inner);
  });
}
/** A key as code writes it: `wouldLapse`, `at-hr`, `last_day`. */
const KEY = /^[a-z]+(?:[A-Z][a-z0-9]*|[-_][a-z0-9]+)+$/;
const WORDED = [['record', { figure: 'tiles' }], ['multi-timeseries', { figure: 'weeks' }], ['categorical', { figure: 'by-team' }], ['categorical', { figure: 'closing' }], ['record-list', { figure: 'needs-you' }]] as const;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the leave figures [${dialect}]`, () => {
    let w: LeaveWorld;
    let changeId = '';
    const source = () => {
      const id = w.t('leave_requests');
      return id.includes('.') ? { schema: id.split('.')[0]!, name: id.split('.')[1]! } : { name: id };
    };
    const figure = (who: string, shape: string, leave: Record<string, unknown>) => w.send(who, 'POST', '/api/v1/widget-data/query', { descriptor: { kind: 'leave-figures', connectionId: w.connectionId, source: source(), shape, leave } });
    const result = <T>(reply: { body: string }) => (JSON.parse(reply.body) as { result: T; cached: boolean }).result;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    /** A request asked through the door, then approved as a decision would leave it. */
    const asked = async (who: string, person: number, first: string, last = first, approve = false): Promise<{ id: string; updated_at: string }> => {
      const reply = await w.ask(who, asking({ employee_id: person, first_day: first, last_day: last }));
      expect(reply.statusCode, reply.body).toBe(201);
      const row = (JSON.parse(reply.body) as { data: { id: unknown; updated_at: unknown } }).data;
      const id = String(row.id);
      if (approve) {
        await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved' WHERE id = ${id}`);
        await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${id}'`);
        await w.rows(`INSERT INTO ${w.real('request_events')} (request_id, kind, by_user_id, as_role, from_state, to_state) VALUES ('${id}', 'approved', '${w.ids['max']!}', 'manager', 'pending', 'approved')`);
      }
      return { id, updated_at: String(row.updated_at) };
    };
    /** A day already spent, with no request of its own: brought over, or a public holiday charged to the allowance. */
    const spent = (person: number, who: string, day: string, units: number, kind: 'leave' | 'holiday') =>
      w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(person)}', '${w.ids[who]!}', '${String(TYPE.annual)}', '${day}', 'am', ${String(units)}, 1, 'approved', '${kind}')`);

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, withTeamReportSwitch(withHrReadPii(leaveAppManifest())));
      await w.rows(`INSERT INTO ${w.real('settings')} (id, absence_by_team_on) VALUES (1, ${dialect === 'postgres' ? 'true' : '1'})`);
      await asked('ann', PERSON.ann, '2026-11-24', '2026-11-24', true);
      await asked('ann', PERSON.ann, '2026-11-25');
      const december = await asked('ann', PERSON.ann, '2026-12-07', '2026-12-07', true);
      changeId = december.id;
      await asked('bob', PERSON.bob, '2026-11-26');
      await asked('bob', PERSON.bob, '2026-12-08');
      await asked('nia', NIA, '2026-12-10');
      const change = await w.send('ann', 'POST', door(`/${changeId}/change/ask`), { first_day: '2026-12-14', last_day: '2026-12-14', seen: { status: 'approved', updated_at: december.updated_at } });
      expect(said(change), change.body).toBe('ok');
      const sick = await w.send('max', 'POST', door('/sick'), { first_day: '2026-11-17', client_key: 'leave-figures-sick-key-000001' });
      expect(sick.statusCode, sick.body).toBe(201);
      await spent(PERSON.ann, 'ann', '2026-03-02', 1000, 'leave');
      await spent(PERSON.ann, 'ann', '2026-11-16', 500, 'leave');
      await spent(PERSON.bob, 'bob', '2026-05-04', 1000, 'holiday');
      await spent(PERSON.bob, 'bob', '2026-11-17', 1000, 'holiday');
      // Seven December takes one person from the first team: two ask, and requests close at the month's end.
      await w.rows(`INSERT INTO ${w.real(refOf('limits'))} (id, department_id, first_day, last_day, places, requests_close_on) VALUES (1, '10', '2026-12-07', '2026-12-09', 1, '2026-11-30')`);
      await w.rows(`UPDATE ${w.real(refOf('employment'))} SET start_date = '2026-11-23' WHERE employee_id = ${String(NED)}`);
      await w.rows(`UPDATE ${w.real('employees')} SET position_id = NULL WHERE id = ${String(NED)}`);
      await w.rows(`UPDATE ${w.real('employees')} SET left_on = '2026-11-27' WHERE id = ${String(PERSON.bob)}`);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('counts the tiles: people, away today, what waits and where, and the year\'s annual leave in days', async () => {
      const reply = await figure('hana', 'record', { figure: 'tiles' });
      expect(reply.statusCode, reply.body).toBe(200);
      expect(result<{ row: unknown; asOf: string; year: number }>(reply)).toMatchObject({
        asOf: '2026-11-17',
        year: 2026,
        // Max's sickness counts as away, by no name and no type; Bob's public holiday today is no absence.
        row: { people: 7, active: 5, joining: 1, leaving: 1, awayToday: 1, waiting: 5, waitingManager: 3, waitingHr: 1, waitingChange: 1, taken: 3.5, booked: 2, pending: 4 },
      });
      const one = await figure('hana', 'single-metric', { figure: 'tiles', metric: 'taken' });
      expect(result<{ value: number }>(one).value).toBe(3.5);
      expect(result<{ value: number }>(await figure('hana', 'single-metric', { figure: 'away-today' })).value).toBe(1);
    });

    it('counts the six weeks from next Monday, a person once a week, approved over waiting, and no public holiday', async () => {
      const reply = await figure('hana', 'multi-timeseries', { figure: 'weeks' });
      expect(reply.statusCode, reply.body).toBe(200);
      const { series } = result<{ series: { key: string; points: { t: string; v: number }[] }[] }>(reply);
      const weeks = ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'];
      expect(series.map((one) => one.key)).toEqual(['approved', 'waiting']);
      expect(series[0]!.points).toEqual(weeks.map((t, at) => ({ t, v: [1, 0, 1, 0, 0, 0][at] })));
      // Ann waits on the 25th as well, but is away that week already; the change to the 14th holds no day.
      expect(series[1]!.points).toEqual(weeks.map((t, at) => ({ t, v: [1, 0, 2, 0, 0, 0][at] })));
    });

    it('adds up annual leave taken by month, so far, with the public holidays charged to it', async () => {
      const reply = await figure('hana', 'timeseries', { figure: 'months' });
      expect(reply.statusCode, reply.body).toBe(200);
      const answer = result<{ points: { t: string; v: number }[]; total: number; current: string }>(reply);
      expect(answer.points.map((one) => one.v)).toEqual([0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1.5]);
      expect(answer.points[0]!.t).toBe('2026-01-01');
      expect([answer.total, answer.current]).toEqual([3.5, '2026-11-01']);
      // A year that is over reads all twelve.
      expect(result<{ points: unknown[] }>(await figure('hana', 'timeseries', { figure: 'months', year: 2025 })).points).toHaveLength(12);
    });

    it('gives no team of fewer than five people a figure', async () => {
      const reply = await figure('hana', 'categorical', { figure: 'by-team' });
      expect(reply.statusCode, reply.body).toBe(200);
      expect(result(reply)).toMatchObject({ items: [], total: 0, withheld: [{ key: '', label: 'No team', people: 1 }, { key: '10', label: '10', people: 3 }, { key: '20', label: '20', people: 3 }] });
    });

    it('answers no team while the absence-by-team switch is off, in the report\'s words, and the other figures as before', async () => {
      const first = await figure('hana', 'categorical', { figure: 'by-team' });
      expect(first.statusCode, first.body).toBe(200);
      expect((JSON.parse((await figure('hana', 'categorical', { figure: 'by-team' })).body) as { cached: boolean }).cached).toBe(true);
      // Switched off through the engine, as Settings saves it: the kept answer goes with it.
      await w.rows(`DELETE FROM ${w.real('settings')}`);
      const made = await w.make('owner', 'settings', { id: 1, absence_by_team_on: false });
      expect(made.statusCode, made.body).toBe(201);
      try {
        const off = await figure('hana', 'categorical', { figure: 'by-team' });
        expect(said(off)).toBe('403 LEAVE_TEAM_REPORT_OFF');
        expect((JSON.parse(off.body) as { error: { message: string } }).error.message).toBe('The absence by team report is switched off. It can be switched on in Settings.');
        expect(off.body).not.toMatch(/withheld|items|"10"|"20"/);
        expect(said(await figure('hana', 'categorical', { figure: 'closing' }))).toBe('ok');
        expect(said(await figure('hana', 'record', { figure: 'tiles' }))).toBe('ok');
        // No row at all is off too.
        await w.rows(`DELETE FROM ${w.real('settings')}`);
        expect(said(await figure('hana', 'categorical', { figure: 'by-team' }))).toBe('403 LEAVE_TEAM_REPORT_OFF');
      } finally {
        await w.rows(`DELETE FROM ${w.real('settings')}`);
        await w.rows(`INSERT INTO ${w.real('settings')} (id, absence_by_team_on) VALUES (1, ${dialect === 'postgres' ? 'true' : '1'})`);
      }
      expect(said(await figure('hana', 'categorical', { figure: 'by-team' }))).toBe('ok');
    });

    it('works out the year close in its four groups and writes no run', async () => {
      const runs = async () => Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real('period_runs')}`))[0]!['n']);
      const before = await runs();
      const reply = await figure('hana', 'categorical', { figure: 'closing' });
      expect(reply.statusCode, reply.body).toBe(200);
      const answer = result<{ items: { key: string; value: number }[]; year: number; failed: number }>(reply);
      expect(answer.items.map((one) => one.key)).toEqual(['carries', 'wouldLapse', 'noNotice', 'away']);
      expect([answer.year, answer.failed]).toEqual([2026, 0]);
      expect(await runs()).toBe(before);
    });

    it('lists what needs HR: a request at HR, days more people ask for than there are places, a first and a last day', async () => {
      const reply = await figure('hana', 'record-list', { figure: 'needs-you' });
      expect(reply.statusCode, reply.body).toBe(200);
      const answer = result<{ rows: Record<string, unknown>[]; badge: number; total: number }>(reply);
      const kinds = answer.rows.filter((row) => row['kind'] !== 'notices');
      expect(kinds).toEqual([
        { kind: 'at-hr', request: expect.any(String), employee: String(NIA), name: 'Nia', days: 1, step: 1, change: false, sample: false },
        { kind: 'contested', limit: '1', department: { key: '10', label: '10' }, first_day: '2026-12-07', last_day: '2026-12-09', places: 1, asking: 2, closes_on: '2026-11-30' },
        { kind: 'last-day', employee: String(PERSON.bob), name: 'Bob', day: '2026-11-27', sample: false },
        { kind: 'starts', employee: String(NED), name: 'Ned', day: '2026-11-23', sample: false },
      ]);
      expect(answer.badge).toBe(answer.total);
    });

    it('labels every series, bar, team, tile and line in words, never by its key', async () => {
      const weeks = result<{ series: { key: string; label: string }[] }>(await figure('hana', 'multi-timeseries', { figure: 'weeks' }));
      expect(weeks.series.map((one) => [one.key, one.label])).toEqual([['approved', 'Approved'], ['waiting', 'Waiting']]);
      const closing = result<{ items: { label: string }[] }>(await figure('hana', 'categorical', { figure: 'closing' }));
      expect(closing.items.map((one) => one.label)).toEqual(['Carry over', 'Would lapse', 'Can’t lapse (no notice)', 'Can’t lapse (away)']);
      const tiles = result<{ columns: { name: string; label: string }[] }>(await figure('hana', 'record', { figure: 'tiles' }));
      expect(Object.fromEntries(tiles.columns.map((one) => [one.name, one.label]))).toMatchObject({ awayToday: 'Away today', waitingManager: 'At a manager', waitingHr: 'At HR', taken: 'Taken, days' });
      const needs = result<{ columns: { name: string; label: string; enumLabels: Record<string, string> }[] }>(await figure('hana', 'record-list', { figure: 'needs-you' }));
      expect(needs.columns).toEqual([expect.objectContaining({ name: 'kind', label: 'What', enumLabels: { contested: 'Contested days', 'at-hr': 'Waiting at HR', notices: 'Year-end notices', starts: 'Starts', 'last-day': 'Last day', confidential: 'Confidential documents falling due' } })]);
      for (const [shape, leave] of WORDED) {
        const labels = labelsIn(result(await figure('hana', shape, leave)));
        expect(labels.length, leave.figure).toBeGreaterThan(0);
        for (const label of labels) expect(label, `${leave.figure}: ${label}`).not.toMatch(KEY);
        expect(labels, leave.figure).not.toContain('');
      }
    });

    it('words them in the reader\'s language', async () => {
      await userPrefsRepo(w.meta).set(w.ids['hana']!, { locale: 'de_DE' });
      try {
        const weeks = result<{ series: { label: string }[] }>(await figure('hana', 'multi-timeseries', { figure: 'weeks' }));
        expect(weeks.series.map((one) => one.label)).toEqual(['Genehmigt', 'Wartet']);
        const closing = result<{ items: { label: string }[] }>(await figure('hana', 'categorical', { figure: 'closing' }));
        expect(closing.items.map((one) => one.label)).toEqual(['Wird übertragen', 'Würde verfallen', 'Kann nicht verfallen (kein Hinweis)', 'Kann nicht verfallen (abwesend)']);
        const teams = result<{ withheld: { key: string; label: string }[] }>(await figure('hana', 'categorical', { figure: 'by-team' }));
        expect(teams.withheld[0]).toMatchObject({ key: '', label: 'Kein Team' });
        const tiles = result<{ columns: { name: string; label: string }[] }>(await figure('hana', 'record', { figure: 'tiles' }));
        expect(tiles.columns.find((one) => one.name === 'awayToday')?.label).toBe('Heute abwesend');
        const needs = result<{ columns: { label: string; enumLabels: Record<string, string> }[] }>(await figure('hana', 'record-list', { figure: 'needs-you' }));
        expect(needs.columns[0]).toMatchObject({ label: 'Was', enumLabels: { 'at-hr': 'Wartet bei der Personalabteilung', 'last-day': 'Letzter Tag' } });
        for (const [shape, leave] of WORDED) {
          for (const label of labelsIn(result(await figure('hana', shape, leave)))) expect(label, `${leave.figure}: ${label}`).not.toMatch(KEY);
        }
      } finally {
        await userPrefsRepo(w.meta).set(w.ids['hana']!, { locale: null });
      }
    });

    it('counts a table\'s rows falling due, as a bare number, for a holder of its read', async () => {
      const reply = await figure('hana', 'record-list', { figure: 'needs-you', confidential: { table: w.t('leave_requests'), column: 'first_day', days: 30 } });
      expect(reply.statusCode, reply.body).toBe(200);
      // The 24th, the 25th, the 26th, 7, 8 and 10 December, and the sick report from today.
      expect(result<{ rows: Record<string, unknown>[] }>(reply).rows.at(-1)).toEqual({ kind: 'confidential', count: 7, within: 30 });
    });

    it('never names a leave type, nor a sickness', async () => {
      for (const [shape, leave] of [['record', { figure: 'tiles' }], ['multi-timeseries', { figure: 'weeks' }], ['record-list', { figure: 'needs-you' }], ['categorical', { figure: 'by-team' }]] as const) {
        const reply = await figure('hana', shape, leave);
        expect(reply.body).not.toMatch(/sick|parental|leave_type|typeId|"type"/i);
      }
    });

    it('refuses anybody a row limit holds, whole, and keeps Get started to HR', async () => {
      for (const who of ['ann', 'max']) {
        const reply = await figure(who, 'record', { figure: 'tiles' });
        expect(said(reply), reply.body).toBe('403 TEAM_FIGURE_WHOLE_ONLY');
        expect(reply.body).not.toContain('3.5');
      }
      expect(said(await figure('ann', 'record', { figure: 'setup' }))).toBe('403 TEAM_FIGURE_WHOLE_ONLY');
      const hr = await figure('hana', 'record', { figure: 'setup' });
      expect(hr.statusCode, hr.body).toBe(200);
      expect(result<{ row: { people: number } }>(hr).row.people).toBe(7);
    });

    it('refuses a shape or a word a figure does not take', async () => {
      expect(said(await figure('hana', 'categorical', { figure: 'weeks' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await figure('hana', 'single-metric', { figure: 'tiles' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await figure('hana', 'record', { figure: 'tiles', confidential: { table: 'x', column: 'y' } }))).toBe('422 VALIDATION_FAILED');
      const grouped = await w.send('hana', 'POST', '/api/v1/widget-data/query', { descriptor: { kind: 'leave-figures', connectionId: w.connectionId, source: source(), shape: 'record', leave: { figure: 'tiles' }, groupBy: ['status'] } });
      expect(said(grouped)).toBe('422 VALIDATION_FAILED');
      const plain = await w.send('hana', 'POST', '/api/v1/widget-data/query', { descriptor: { connectionId: w.connectionId, source: source(), shape: 'single-metric', aggregations: [{ fn: 'count', alias: 'n' }], leave: { figure: 'tiles' } } });
      expect(said(plain)).toBe('422 VALIDATION_FAILED');
    });

    it('works the set out once, and again after a leave write', async () => {
      const first = await figure('hana', 'record', { figure: 'tiles' });
      const again = await figure('hana', 'record', { figure: 'tiles' });
      expect((JSON.parse(again.body) as { cached: boolean }).cached).toBe(true);
      expect(result(again)).toEqual(result(first));
      await asked('ann', PERSON.ann, '2026-12-21');
      const after = await figure('hana', 'record', { figure: 'tiles' });
      expect((JSON.parse(after.body) as { cached: boolean }).cached).toBe(false);
      expect(result<{ row: { pending: number } }>(after).row.pending).toBe(5);
    });
  });
}
