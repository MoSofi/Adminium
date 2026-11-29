// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TABLE'S CREATE RULES HEAR EVERY ROW MADE IN IT, WHICHEVER DOOR WRITES IT.
 *
 * A rule on `employment` (the joining checklist, as the HR app ships it) ran
 * for an employment made on its own and for none made below the person on
 * HR's one-save form, nor for one a file of people brought in: the desk's
 * tree told the rules of its record alone, and the people import told none.
 * Now:
 *
 *  - a row made below the record on the desk runs its table's create rule,
 *    a dashboard write's, so it waits out the undo window and an undo of the
 *    save drops it;
 *  - every row the people import makes (the person, each part) runs its
 *    table's create rules;
 *  - an order with its lines and no rule on either table writes what it
 *    always wrote: no run, no job, the one audit row of the order;
 *  - a row both the save and the watch poller hear runs its rule once;
 *  - a row added below a record by a change of it runs its rule too.
 *
 * On every SOURCE engine with a SQLite meta store (`LEGS`), and on the
 * Postgres and MySQL META engines with a SQLite source (`META_ENGINES`): the
 * runs are claimed in the meta store, and the claim is what keeps it to one.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { jobsRepo, type MetaDb } from '@adminium/meta';

import { pollWatchedTables } from '../src/automations/watch.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { peopleImportApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type Dialect, type Reply, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const base = '/api/v1/apps/hr/people/import';

/** A rule that makes one row when a row of `table` is made. */
function makes(key: string, table: string, step: { table: string; values: Record<string, string> }, watch = false): Record<string, unknown> {
  return {
    key,
    name: en(key),
    enabled: true,
    trigger: { kind: 'record', event: 'created', table, ...(watch ? { watch: true } : {}) },
    graph: {
      version: 1,
      nodes: [
        { id: 't', kind: 'trigger', title: 'When' },
        { id: 'make', kind: 'action', title: 'make', action: { kind: 'record.create', table: step.table, values: step.values } },
      ],
    },
  };
}

/** The people app with a joining checklist made by a rule on `employment`, a mark for each new person, a watched card table, and an order with lines that no rule hears. */
function app(): Record<string, unknown> {
  const manifest = peopleImportApp();
  const schema = manifest['requiredSchema'] as { tables: unknown[] };
  schema.tables.push(
    { ref: 'checklists', columns: [id, { ref: 'employee_id', type: 'fk', references: 'employees' }, { ref: 'kind', type: 'text', maxLength: 20 }] },
    { ref: 'marks', columns: [id, { ref: 'name', type: 'text', maxLength: 120 }, { ref: 'about', type: 'int', nullable: true }] },
    { ref: 'cards', columns: [id, { ref: 'employee_id', type: 'fk', references: 'employees' }, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'created_at', type: 'timestamptz', nullable: true }] },
    { ref: 'orders', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }] },
    { ref: 'order_lines', columns: [id, { ref: 'order_id', type: 'fk', references: 'orders' }, { ref: 'item', type: 'text', maxLength: 80 }, { ref: 'qty', type: 'int' }] },
  );
  manifest['automations'] = [
    makes('joining', 'employment', { table: 'checklists', values: { employee_id: '{{record.employee_id}}', kind: 'joining' } }),
    makes('welcome', 'employees', { table: 'marks', values: { name: 'welcome', about: '{{record.id}}' } }),
    makes('carded', 'cards', { table: 'marks', values: { name: 'card {{record.title}}' } }, true),
  ];
  return manifest;
}

const json = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : value);

function cases(stand: () => Promise<{ s: WholeServer; done: () => Promise<void> }>, label: string): void {
  describe(`a table's create rules on every door (${label})`, () => {
    let s: WholeServer;
    let done: () => Promise<void>;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const dataUrl = (ref: string): string => `/api/v1/data/${s.connectionId}/${s.t(ref)}`;
    const ruleId = async (key: string): Promise<string> => (await s.meta.db.selectFrom('adminium_automations').select('id').where('templateKey', '=', key).executeTakeFirstOrThrow()).id;
    const runsOf = async (key: string) => s.meta.db.selectFrom('adminium_automation_runs').select(['origin', 'status', 'error', 'triggerEvent']).where('automationId', '=', await ruleId(key)).orderBy('startedAt').execute();
    const checklistsOf = async (employee: unknown): Promise<string[]> => (await s.rows(`SELECT kind FROM ${real('checklists')} WHERE employee_id = ${String(employee)}`)).map((row) => String(row['kind']));
    const marks = async (): Promise<string[]> => (await s.rows(`SELECT name FROM ${real('marks')} ORDER BY id`)).map((row) => String(row['name']));
    const welcomed = async (employee: unknown): Promise<number> => (await s.rows(`SELECT id FROM ${real('marks')} WHERE name = 'welcome' AND about = ${String(employee)}`)).length;
    const keyOf = (res: Reply): unknown => (res.json() as { data: { id: unknown } }).data.id;
    const poll = (meta: MetaDb) => pollWatchedTables({ meta, manager: s.manager, enqueue: (input) => jobsRepo(meta).enqueue(input) });

    beforeAll(async () => {
      ({ s, done } = await stand());
      // The watched rule's first tick only marks where it starts.
      await poll(s.meta);
    }, 240_000);
    afterAll(async () => {
      await done?.();
    }, 60_000);

    it('an employment made below the person on the desk runs the joining rule, once, as a dashboard write', async () => {
      const res = await s.send('owner', 'POST', dataUrl('employees'), { values: { full_name: 'Tia', work_email: 'tia@x.test' }, children: { employment: [{ values: { start_date: '2026-12-07' } }] } });
      expect(said(res), res.body).toBe('ok');
      const tia = keyOf(res);
      await s.jobs();
      expect(await checklistsOf(tia)).toEqual(['joining']);
      expect(await welcomed(tia)).toBe(1);
      const runs = await runsOf('joining');
      expect(runs.map((run) => [run.origin, run.status])).toEqual([['dashboard', 'succeeded']]);
      expect((json(runs[0]!.triggerEvent) as { record: { table: string } }).record.table).toBe(s.t('employment'));
      // The employment made on its own runs it as it always did: one more list, for that person.
      const solo = await s.make('owner', 'employees', { full_name: 'Uma', work_email: 'uma@x.test' });
      expect(said(await s.make('owner', 'employment', { employee_id: keyOf(solo), start_date: '2026-12-08' }))).toBe('ok');
      await s.jobs();
      expect(await checklistsOf(keyOf(solo))).toEqual(['joining']);
      expect((await runsOf('joining')).length).toBe(2);
    });

    it('the save undone inside its window: the run waiting for the row below is dropped with it', async () => {
      const res = await s.send('owner', 'POST', dataUrl('employees'), { values: { full_name: 'Vic', work_email: 'vic@x.test' }, children: { employment: [{ values: { start_date: '2026-12-09' } }] } });
      expect(said(res), res.body).toBe('ok');
      const token = (res.json() as { undoToken: string | null }).undoToken;
      expect(token).not.toBeNull();
      const undone = await s.send('owner', 'POST', `/api/v1/data/undo/${token!}`);
      expect(said(undone), undone.body).toBe('ok');
      await s.jobs();
      expect(await s.rows(`SELECT id FROM ${real('employment')} WHERE start_date = '2026-12-09'`)).toEqual([]);
      expect(await checklistsOf(keyOf(res))).toEqual([]);
      expect(await welcomed(keyOf(res))).toBe(0);
      const last = (await runsOf('joining')).at(-1)!;
      expect([last.status, last.error]).toEqual(['skipped', 'undone']);
      // The next person made is given the same keys on SQLite (no AUTOINCREMENT): the undone rows' claims went with them, so their rules run.
      const next = await s.send('owner', 'POST', dataUrl('employees'), { values: { full_name: 'Val', work_email: 'val@x.test' }, children: { employment: [{ values: { start_date: '2026-12-10' } }] } });
      expect(said(next), next.body).toBe('ok');
      if (s.dialect === 'sqlite') expect(keyOf(next)).toBe(keyOf(res));
      await s.jobs();
      expect(await checklistsOf(keyOf(next))).toEqual(['joining']);
      expect(await welcomed(keyOf(next))).toBe(1);
    });

    it('a person brought in from a file runs the rules of each row the import makes', async () => {
      const csv = ['staff number,email,name,start', 'P1,ivy@x.test,Ivy,2026-12-14', ''].join('\n');
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=people.csv', headers: { cookie: s.cookie['hana']!, 'content-type': 'text/csv' }, payload: csv });
      expect(up.statusCode, up.body).toBe(201);
      const opened = await s.send('hana', 'POST', base, { fileId: (up.json() as { data: { fileId: string } }).data.fileId, mapping: { 'staff number': 'employees.staff_ref', email: 'employees.work_email', name: 'employees.full_name', start: 'employment.start_date' } });
      expect(opened.statusCode, opened.body).toBe(201);
      const importId = (opened.json() as { id: string }).id;
      const ran = await s.send('hana', 'POST', `${base}/${importId}/run`);
      expect(ran.statusCode, ran.body).toBe(202);
      await s.jobs();
      expect((await s.meta.db.selectFrom('adminium_imports').select('status').where('id', '=', importId).executeTakeFirstOrThrow()).status).toBe('succeeded');
      const ivy = (await s.rows(`SELECT id FROM ${real('employees')} WHERE staff_ref = 'P1'`))[0]!['id'];
      expect(await checklistsOf(ivy)).toEqual(['joining']);
      expect(await welcomed(ivy)).toBe(1);
      const runs = (await runsOf('joining')).filter((run) => run.origin === 'bulk');
      expect(runs.map((run) => run.status)).toEqual(['succeeded']);
    });

    it('an order with its lines and no rule on either table: no run, no job, the one audit row of the order', async () => {
      const count = async (table: 'adminium_automation_runs' | 'adminium_jobs'): Promise<number> => Number((await s.meta.db.selectFrom(table).select((eb) => eb.fn.countAll().as('n')).executeTakeFirstOrThrow()).n);
      const runsBefore = await count('adminium_automation_runs');
      const jobsBefore = await count('adminium_jobs');
      const auditBefore = (await s.meta.db.selectFrom('adminium_audit_log').select('id').execute()).map((row) => row.id);
      const res = await s.send('owner', 'POST', dataUrl('orders'), { values: { title: 'Order 1' }, children: { order_lines: [{ values: { item: 'Mug', qty: 2 } }, { values: { item: 'Tea', qty: 1 } }] } });
      expect(said(res), res.body).toBe('ok');
      expect(await count('adminium_automation_runs')).toBe(runsBefore);
      expect(await count('adminium_jobs')).toBe(jobsBefore);
      const added = await s.meta.db.selectFrom('adminium_audit_log').select(['action', 'entity']).where('id', 'not in', auditBefore).execute();
      expect(added.map((row) => [row.action, (json(row.entity) as { table: string }).table])).toEqual([['record.create', s.t('orders')]]);
      expect((await s.rows(`SELECT item, qty FROM ${real('order_lines')} ORDER BY id`)).map((row) => [row['item'], Number(row['qty'])])).toEqual([['Mug', 2], ['Tea', 1]]);
    });

    it('a row below the record that the watch poller reads too: its rule runs once', async () => {
      const res = await s.send('owner', 'POST', dataUrl('employees'), { values: { full_name: 'Wes', work_email: 'wes@x.test' }, children: { cards: [{ values: { title: 'Badge', created_at: '2030-01-01T10:00:00Z' } }] } });
      expect(said(res), res.body).toBe('ok');
      // The poller reads the card: already claimed by the save, it starts nothing.
      expect(await poll(s.meta)).toMatchObject({ runsStarted: 0 });
      await s.jobs();
      expect(await poll(s.meta)).toMatchObject({ runsStarted: 0 });
      expect((await marks()).filter((name) => name.startsWith('card '))).toEqual(['card Badge']);
      expect((await runsOf('carded')).map((run) => [run.origin, run.status])).toEqual([['dashboard', 'succeeded']]);
    });

    it('a row added below a record by a change of it runs its rule too', async () => {
      const wes = (await s.rows(`SELECT id FROM ${real('employees')} WHERE work_email = 'wes@x.test'`))[0]!['id'];
      const res = await s.send('owner', 'PATCH', `${dataUrl('employees')}/${String(wes)}`, { values: { full_name: 'Wes Hale' }, children: { cards: [{ values: { title: 'Lanyard', created_at: '2030-01-02T10:00:00Z' } }] } });
      expect(said(res), res.body).toBe('ok');
      await s.jobs();
      expect((await marks()).filter((name) => name.startsWith('card '))).toEqual(['card Badge', 'card Lanyard']);
      expect((await runsOf('carded')).map((run) => run.origin)).toEqual(['dashboard', 'dashboard']);
      expect(await poll(s.meta)).toMatchObject({ runsStarted: 0 });
    });
  });
}

const standOn = (dialect: Dialect, meta?: MetaHandle) => async () => {
  const s = await wholeServer(dialect, app(), { ...(meta === undefined ? {} : { meta: meta.meta }), people: { hana: ['hr-import'] } });
  return { s, done: async () => { await s.close(); await meta?.destroy(); } };
};

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`source ${dialect}`, () => cases(standOn(dialect), `source ${dialect}, meta sqlite`));
}

for (const engine of META_ENGINES) {
  // The SQLite meta store is every source leg's.
  if (engine.name === 'sqlite') continue;
  describe.skipIf(!engine.available)(`meta ${engine.name}`, () => {
    cases(async () => standOn('sqlite', await engine.make())(), `meta ${engine.name}, source sqlite`);
  });
}
