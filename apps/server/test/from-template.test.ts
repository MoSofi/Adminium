// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A ROW MADE FROM A TEMPLATE (`fromTemplate`), on SQLite, Postgres and MySQL:
 * a list created with its template link filled gets the template's tasks as
 * its own rows, in their order, in the same write, whichever door makes it: a
 * single create, a create with rows below it, an automation's step, a file
 * imported. Each task is written as any row of its table is (its copy rule
 * runs), and a task its table refuses takes the list back with it.
 *
 * Side by side, the same app without the word: the same create makes the
 * list and nothing else, and the install stores the same rules but the one.
 */
import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { FROM_TEMPLATE_MAX, LEAVE_MIN } from '@adminium/manifest';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const RULE = { column: 'template_id', tasks: 'template_tasks', children: 'tasks', copy: ['title', 'offset', 'kind'] };
const step = (key: string, action: Record<string, unknown>) => ({ version: 1, nodes: [{ id: 't', kind: 'trigger', title: key }, { id: 'a', kind: 'action', title: key, action }] });

function manifest(withWord: boolean): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'lists',
    name: 'Lists',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'Checklists.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'templates', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
        { ref: 'template_tasks', columns: [id, { ref: 'template_id', type: 'fk', references: 'templates' }, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'offset', type: 'int', default: 0 }, { ref: 'kind', type: 'text', maxLength: 20, nullable: true }, { ref: 'note', type: 'text', maxLength: 80, nullable: true }] },
        { ref: 'people', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
        {
          ref: 'lists',
          columns: [id, { ref: 'person_id', type: 'fk', references: 'people', nullable: true }, { ref: 'template_id', type: 'fk', references: 'templates', nullable: true }, { ref: 'start_on', type: 'date', nullable: true }],
          ...(withWord ? { fromTemplate: RULE } : {}),
        },
        {
          ref: 'tasks',
          columns: [
            id,
            { ref: 'list_id', type: 'fk', references: 'lists' },
            { ref: 'title', type: 'text', maxLength: 20 },
            { ref: 'offset', type: 'int', default: 0 },
            { ref: 'start_on', type: 'date', nullable: true, rules: { copy: { via: 'list_id', from: 'start_on', mode: 'always' } } },
            { ref: 'kind', type: 'enum', enum: ['do', 'read'], nullable: true },
            { ref: 'note', type: 'text', maxLength: 80, nullable: true },
          ],
        },
      ],
    },
    automations: [{ key: 'person-list', name: { 'en-US': 'A new person gets a list' }, enabled: true, trigger: { kind: 'record', event: 'created', table: 'people' }, graph: step('person-list', { kind: 'record.create', table: 'lists', values: { person_id: '{{record.id}}', template_id: '1' } }) }],
    pages: [{ ref: 'lists-tasks', template: 'page-crud', title: { key: 'p', fallback: 'Tasks' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'tasks' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const day = (value: unknown): string | null => (value === null || value === undefined ? null : value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10));

/** A company with its templates: the joining list, one with a task no list takes, and one too long to copy. */
async function world(dialect: Parameters<typeof wholeServer>[0], withWord: boolean): Promise<WholeServer & { real: (ref: string) => string }> {
  const s = await wholeServer(dialect, manifest(withWord));
  const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
  await s.rows(`INSERT INTO ${real('templates')} (id, name) VALUES (1, 'Joining'), (3, 'Too long a task'), (4, 'Too many')`);
  await s.rows(`INSERT INTO ${real('template_tasks')} (id, template_id, title, offset, note) VALUES (1, 1, 'Laptop', 0, 'not copied'), (2, 1, 'Badge', 1, NULL), (3, 1, 'Welcome lunch', 5, NULL), (10, 3, 'Fill in a form', 0, NULL)`.replaceAll('offset', dialect === 'mysql' ? '`offset`' : '"offset"'));
  // A kind no task takes: the task is refused, and the list with it.
  await s.rows(`UPDATE ${real('template_tasks')} SET kind = 'sign' WHERE id = 10`);
  await s.rows(`UPDATE ${real('template_tasks')} SET kind = 'do' WHERE id = 1`);
  const many = Array.from({ length: FROM_TEMPLATE_MAX + 1 }, (_, n) => `(${String(100 + n)}, 4, 'Step ${String(n)}', ${String(n)}, NULL)`);
  await s.rows(`INSERT INTO ${real('template_tasks')} (id, template_id, title, offset, note) VALUES ${many.join(', ')}`.replaceAll('offset', dialect === 'mysql' ? '`offset`' : '"offset"'));
  return { ...s, real };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a row made from a template [${dialect}]`, () => {
    let w: Awaited<ReturnType<typeof world>>;
    let plain: Awaited<ReturnType<typeof world>>;
    const offset = dialect === 'mysql' ? '`offset`' : '"offset"';
    const tasksOf = async (of: typeof w, list: unknown) =>
      (await of.rows(`SELECT title, ${offset} AS o, start_on, note FROM ${of.real('tasks')} WHERE list_id = ${String(list)} ORDER BY id`)).map((row) => [row['title'], Number(row['o']), day(row['start_on']), row['note'] ?? null]);
    const count = async (of: typeof w, ref: string) => Number((await of.rows(`SELECT COUNT(*) AS n FROM ${of.real(ref)}`))[0]!['n']);
    const madeId = (reply: { body: string }) => (JSON.parse(reply.body) as { data: { id: unknown } }).data.id;

    beforeAll(async () => {
      w = await world(dialect, true);
      plain = await world(dialect, false);
    }, 240_000);
    afterAll(async () => {
      await w?.close();
      await plain?.close();
    });

    it('gives a list made with a template that template\'s tasks, in order, each written as a task is', async () => {
      const reply = await w.make('owner', 'lists', { template_id: 1, start_on: '2026-12-01' });
      expect(reply.statusCode, reply.body).toBe(201);
      // The title and the offset are copied; the task's own copy rule fills its date; the template's note stays its own.
      expect(await tasksOf(w, madeId(reply))).toEqual([
        ['Laptop', 0, '2026-12-01', null],
        ['Badge', 1, '2026-12-01', null],
        ['Welcome lunch', 5, '2026-12-01', null],
      ]);
      expect((await w.rows(`SELECT kind FROM ${w.real('tasks')} WHERE list_id = ${String(madeId(reply))} ORDER BY id`)).map((row) => row['kind'] ?? null)).toEqual(['do', null, null]);
    });

    it('gives nothing to a list made with no template', async () => {
      const reply = await w.make('owner', 'lists', { start_on: '2026-12-01' });
      expect(reply.statusCode, reply.body).toBe(201);
      expect(await tasksOf(w, madeId(reply))).toEqual([]);
    });

    it('adds the template\'s tasks after the rows a create sends below the list', async () => {
      const view = await loadSnapshotView(w.meta, w.connectionId);
      const relation = view.model.relations.find((one) => one.through === null && one.from.tableId === w.t('tasks') && one.to.tableId === w.t('lists'))!;
      const reply = await w.send('owner', 'POST', `/api/v1/data/${w.connectionId}/${w.t('lists')}`, { values: { template_id: 1, start_on: '2026-12-07' }, children: { [relation.id]: [{ values: { title: 'Own task', offset: 9 } }] } });
      expect(reply.statusCode, reply.body).toBe(201);
      expect((await tasksOf(w, madeId(reply))).map((task) => task[0])).toEqual(['Own task', 'Laptop', 'Badge', 'Welcome lunch']);
    });

    it('takes the list back with a task its table refuses, and refuses a template too long to copy', async () => {
      const [lists, tasks] = [await count(w, 'lists'), await count(w, 'tasks')];
      expect(said(await w.make('owner', 'lists', { template_id: 3 }))).toBe('422 VALIDATION_FAILED');
      expect(said(await w.make('owner', 'lists', { template_id: 4 }))).toBe('422 VALIDATION_FAILED');
      expect([await count(w, 'lists'), await count(w, 'tasks')]).toEqual([lists, tasks]);
    });

    it('gives a list an automation makes the template\'s tasks', async () => {
      const person = await w.make('owner', 'people', { name: 'Noa' });
      expect(person.statusCode, person.body).toBe(201);
      await w.jobs();
      const lists = await w.rows(`SELECT id FROM ${w.real('lists')} WHERE person_id = ${String(madeId(person))}`);
      expect(lists).toHaveLength(1);
      expect((await tasksOf(w, lists[0]!['id'])).map((task) => task[0])).toEqual(['Laptop', 'Badge', 'Welcome lunch']);
    });

    it('gives a list a file brings in the template\'s tasks', async () => {
      const cookie = w.cookie['owner']!;
      const up = await w.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=lists.csv', headers: { cookie, 'content-type': 'text/csv' }, payload: 'id,template_id,start_on\n900,1,2026-12-14\n901,,2026-12-14\n' });
      expect(up.statusCode, up.body).toBeLessThan(300);
      const made = await w.app.inject({ method: 'POST', url: '/api/v1/imports', headers: { cookie }, payload: { fileId: (up.json() as { data: { fileId: string } }).data.fileId, connectionId: w.connectionId, table: w.t('lists'), mapping: { columns: [{ from: 'id', to: 'id' }, { from: 'template_id', to: 'template_id' }, { from: 'start_on', to: 'start_on' }] }, options: { mode: 'insert' } } });
      expect(made.statusCode, made.body).toBeLessThan(300);
      const importId = (made.json() as { data: { import: { id: string } } }).data.import.id;
      const run = await w.app.inject({ method: 'POST', url: `/api/v1/imports/${importId}/run`, headers: { cookie } });
      expect(run.statusCode, run.body).toBeLessThan(300);
      await w.jobs();
      expect(await tasksOf(w, 900)).toEqual([
        ['Laptop', 0, '2026-12-14', null],
        ['Badge', 1, '2026-12-14', null],
        ['Welcome lunch', 5, '2026-12-14', null],
      ]);
      expect(await tasksOf(w, 901)).toEqual([]);
    });

    it('side by side, without the word: the same create makes the list alone, and the install keeps the same rules but the one', async () => {
      const reply = await plain.make('owner', 'lists', { template_id: 1, start_on: '2026-12-01' });
      expect(reply.statusCode, reply.body).toBe(201);
      const list = (JSON.parse(reply.body) as { data: Record<string, unknown> }).data;
      expect(await tasksOf(plain, list['id'])).toEqual([]);
      expect([day(list['start_on']), Number(list['template_id'])]).toEqual(['2026-12-01', 1]);
      // The automation's list, made by the same step: no task either.
      const person = await plain.make('owner', 'people', { name: 'Noa' });
      expect(person.statusCode, person.body).toBe(201);
      await plain.jobs();
      expect(await count(plain, 'tasks')).toBe(0);
      const rules = async (of: typeof w) =>
        (await overridesRepo(of.meta).listForConnection(of.connectionId)).filter((row) => row.origin === 'app').map((row) => `${row.op} ${row.tableName.slice(row.tableName.lastIndexOf('.') + 1)} ${row.columnName ?? ''} ${JSON.stringify(row.value)}`).sort();
      const [withIt, without] = [await rules(w), await rules(plain)];
      expect(withIt.filter((line) => !line.startsWith('table.fromTemplate '))).toEqual(without);
      expect(withIt.filter((line) => line.startsWith('table.fromTemplate '))).toEqual([`table.fromTemplate lists_lists  ${JSON.stringify({ column: 'template_id', tasks: w.t('template_tasks'), children: w.t('tasks'), copy: ['title', 'offset', 'kind'] })}`]);
    });
  });
}
