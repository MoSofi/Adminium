// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A JOINER'S CHECKLIST ON THE HR APP'S OWN MANIFEST, THROUGH EVERY DOOR THAT
 * MAKES A PERSON.
 *
 * `fixtures/hr-joining-app.json` is copied from the HR app's built
 * `manifest.json` (its tables for people and checklists as shipped, its rule
 * `joining-checklist`, its `staffAccounts`, `personImport` and its Starter,
 * Employee and HR roles cut to those tables). The rule sits on `employment`,
 * fires only for a `joining` one, and makes a `checklists` row whose own
 * `fromTemplate` copies the template Settings names.
 *
 * HR's one save of a person with their employment below them makes that list,
 * as a dashboard write does: the run waits out the save's undo window (60 s)
 * before it starts, as the rule of an employment made on its own does. A
 * check that looks for the list sooner than that finds nothing yet; the
 * people file's rows (no undo) run at once.
 *
 * Doors: HR's `/data` create of the employment alone, HR's tree create, the
 * people file, and the invite whose link completes (no second list). On every
 * SOURCE engine, the meta store SQLite.
 */
import { readFileSync } from 'node:fs';

import { LEAVE_MIN } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { UNDO_TTL_MS } from '../src/crud/undo.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

type Doc = Record<string, unknown>;
const pieces = (): Doc => JSON.parse(readFileSync(new URL('./fixtures/hr-joining-app.json', import.meta.url), 'utf8')) as Doc;

function hrApp(): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'hr',
    name: 'People',
    version: '0.2.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.hr.desc', fallback: 'People.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN, engines: ['sqlite', 'postgres', 'mysql'] },
    navGroups: [{ key: 'people', label: { 'en-US': 'People' }, order: 1 }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
    ...pieces(),
  };
}

const base = '/api/v1/apps/hr/people/import';
const PASSWORD = 'Correct-Horse-Battery-9!';
const COPIED = ['group_name', 'title', 'position', 'offset_days', 'visible_offset_days'] as const;
const day = (value: unknown): string | null => (value === null || value === undefined ? null : value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10));

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a joiner's checklist on the HR app's manifest (source ${dialect}, meta sqlite)`, () => {
    let s: WholeServer;
    let template: string;
    let ruleId: string;
    let employmentRelation: string;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const dataUrl = (ref: string): string => `/api/v1/data/${s.connectionId}/${s.t(ref)}`;
    const keyOf = (res: Reply): string => String((res.json() as { data: { id: unknown } }).data.id);
    const made = async (who: string, ref: string, values: Doc): Promise<string> => {
      const res = await s.make(who, ref, values);
      expect(said(res), res.body).toBe('ok');
      return keyOf(res);
    };
    const listsOf = async (employee: string) => s.rows(`SELECT id, kind, anchor_date, template_id, person_user_id FROM ${real('checklists')} WHERE employee_id = ${employee}`);
    const tasksOf = async (list: unknown) => s.rows(`SELECT ${COPIED.join(', ')}, due_on, list_kind FROM ${real('checklist_tasks')} WHERE checklist_id = ${String(list)} ORDER BY id`);
    const runs = async () => s.meta.db.selectFrom('adminium_automation_runs').select(['id', 'origin', 'status', 'error', 'wakeAt', 'jobId']).where('automationId', '=', ruleId).orderBy('startedAt').execute();
    /** The person's one list, from the template, dated their first day, its tasks the template's. */
    async function expectList(employee: string, start: string): Promise<Record<string, unknown>> {
      const lists = await listsOf(employee);
      expect(lists).toHaveLength(1);
      const [list] = lists as [Record<string, unknown>];
      expect([list['kind'], day(list['anchor_date']), String(list['template_id'])]).toEqual(['joining', start, template]);
      const tasks = await tasksOf(list['id']);
      expect(tasks.map((task) => COPIED.map((column) => Number.isNaN(Number(task[column])) ? task[column] : Number(task[column])))).toEqual([
        ['Before day one', 'Order a laptop', 1, -5, -5],
        ['First day', 'Meet the team', 2, 0, 0],
      ]);
      expect(tasks.map((task) => [day(task['due_on']), task['list_kind']])).toEqual([
        [new Date(Date.parse(`${start}T00:00:00Z`) - 5 * 86_400_000).toISOString().slice(0, 10), 'joining'],
        [start, 'joining'],
      ]);
      return list;
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, hrApp(), { people: { hana: ['hr'] } });
      ruleId = (await s.meta.db.selectFrom('adminium_automations').select('id').where('templateKey', '=', 'joining-checklist').executeTakeFirstOrThrow()).id;
      // The joining template HR keeps, and Settings naming it (the app seeds the one settings row).
      template = await made('hana', 'checklist_templates', { name: 'Joining', kind: 'joining' });
      await made('hana', 'template_tasks', { template_id: template, group_name: 'Before day one', title: 'Order a laptop', position: 1, offset_days: -5, visible_offset_days: -5 });
      await made('hana', 'template_tasks', { template_id: template, group_name: 'First day', title: 'Meet the team', position: 2, offset_days: 0, visible_offset_days: 0 });
      const [settings] = await s.rows(`SELECT id FROM ${real('settings')}`);
      expect(said(await s.send('hana', 'PATCH', `${dataUrl('settings')}/${String(settings!['id'])}`, { values: { joining_template_id: template } }))).toBe('ok');
      const team = await made('owner', 'departments', { name: 'Kitchen' });
      await made('owner', 'positions', { name: 'Cook', department_id: team });
      await made('owner', 'locations', { name: 'Sheffield', country: 'GB', time_zone: 'Europe/London' });
      await made('owner', 'work_patterns', { name: 'Full time' });
      const schema = (await s.get('owner', `/api/v1/connections/${s.connectionId}/schema`)).json() as { model: { relations: { id: string; through: unknown; from: { tableId: string }; to: { tableId: string } }[] } };
      employmentRelation = schema.model.relations.find((r) => r.through === null && r.from.tableId === s.t('employment') && r.to.tableId === s.t('employees'))!.id;
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    }, 60_000);

    it('an employment HR makes on its own on /data: its list once the undo window is out', async () => {
      const sue = await made('hana', 'employees', { name: 'Sue' });
      await made('hana', 'employment', { employee_id: sue, start_date: '2026-12-07' });
      await s.jobs();
      await expectList(sue, '2026-12-07');
      expect((await runs()).map((run) => [run.origin, run.status])).toEqual([['dashboard', 'succeeded']]);
    });

    it("HR's one save of a person, their employment below them: the rule's run waits out the undo window, then makes the list from the template", async () => {
      const before = Date.now();
      const res = await s.send('hana', 'POST', dataUrl('employees'), {
        values: { name: 'Tia Tree', listed: true },
        children: { [employmentRelation]: [{ values: { start_date: '2026-12-14', status: 'joining' } }] },
      });
      expect(said(res), res.body).toBe('ok');
      const tia = keyOf(res);
      // Claimed by the save, and waiting out its undo: nothing yet at 45 s, as a check that looks that soon sees.
      const waiting = (await runs()).at(-1)!;
      expect([waiting.origin, waiting.status]).toEqual(['dashboard', 'pending']);
      expect(Number(waiting.wakeAt)).toBeGreaterThanOrEqual(before + UNDO_TTL_MS);
      const job = await s.meta.db.selectFrom('adminium_jobs').select(['runAt', 'status']).where('id', '=', waiting.jobId!).executeTakeFirstOrThrow();
      expect([job.status, Number(job.runAt) - before >= 45_000]).toEqual(['pending', true]);
      expect(await listsOf(tia)).toEqual([]);
      await s.jobs();
      await expectList(tia, '2026-12-14');
      expect((await runs()).at(-1)!.status).toBe('succeeded');
      // Someone who already works here is made `active`: no list.
      const old = await s.send('hana', 'POST', dataUrl('employees'), { values: { name: 'Ola Old' }, children: { [employmentRelation]: [{ values: { start_date: '2020-01-06', status: 'active' } }] } });
      expect(said(old), old.body).toBe('ok');
      await s.jobs();
      expect(await listsOf(keyOf(old))).toEqual([]);
    });

    it("a joiner brought in from HR's people file: their list at once", async () => {
      const csv = ['Name,E-mail,Staff ref,Team,Position,Place,Started,Pattern', 'Ivy Import,ivy@hr.test,IVY-1,Kitchen,Cook,Sheffield,2026-12-21,Full time', ''].join('\n');
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=people.csv', headers: { cookie: s.cookie['hana']!, 'content-type': 'text/csv' }, payload: csv });
      expect(up.statusCode, up.body).toBe(201);
      const mapping = { Name: 'employees.name', 'E-mail': 'employees.work_email', 'Staff ref': 'employees.staff_ref', Team: 'positions.department_id', Position: 'employees.position_id', Place: 'employees.location_id', Started: 'employment.start_date', Pattern: 'employment_terms.pattern_id' };
      const opened = await s.send('hana', 'POST', base, { fileId: (up.json() as { data: { fileId: string } }).data.fileId, mapping });
      expect(opened.statusCode, opened.body).toBe(201);
      const importId = (opened.json() as { id: string }).id;
      expect((await s.send('hana', 'POST', `${base}/${importId}/run`)).statusCode).toBe(202);
      await s.jobs();
      expect((await s.meta.db.selectFrom('adminium_imports').select('status').where('id', '=', importId).executeTakeFirstOrThrow()).status).toBe('succeeded');
      const ivy = String((await s.rows(`SELECT id FROM ${real('employees')} WHERE staff_ref = 'IVY-1'`))[0]!['id']);
      await expectList(ivy, '2026-12-21');
      expect((await runs()).at(-1)!.origin).toBe('bulk');
    });

    it("the invite of the tree's joiner: their link completes, the list becomes theirs, and no second one is made", async () => {
      const tia = String((await s.rows(`SELECT id FROM ${real('employees')} WHERE name = 'Tia Tree'`))[0]!['id']);
      expect(said(await s.send('hana', 'PATCH', `${dataUrl('employees')}/${tia}`, { values: { work_email: 'tia@hr.test' } }))).toBe('ok');
      const invited = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [{ row: tia, deliver: 'slip' }] });
      expect(invited.statusCode, invited.body).toBe(200);
      const result = (invited.json() as { results: { outcome: string; userId: string; slip: { token: string } }[] }).results[0]!;
      expect(result.outcome).toBe('invited');
      const redeemed = await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: `10.73.${String(dialect.length)}.1`, payload: { token: result.slip.token, newPassword: PASSWORD } });
      expect(redeemed.statusCode, redeemed.body).toBe(200);
      const runsBefore = (await runs()).length;
      await s.jobs({ all: true });
      const list = await expectList(tia, '2026-12-14');
      expect(list['person_user_id']).toBe(result.userId);
      expect((await runs()).length).toBe(runsBefore);
    });
  });
}
