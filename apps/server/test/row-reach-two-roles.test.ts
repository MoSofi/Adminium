// SPDX-License-Identifier: AGPL-3.0-only
/**
 * TWO ROLES OF ONE APP, on SQLite, Postgres and MySQL. A person gets, for
 * each action on a table, the widest row reach any of their roles gives: one
 * role's narrower reach never cuts another's.
 *
 * The released pattern: a "staff" role reads and changes its own tasks, and an
 * "office" role reads every task and makes them for anybody. Pat holds both.
 * Before, Pat's create was judged by the staff role's update reach (her own
 * rows), so she could make a task only for herself. Now the office role, which
 * may make tasks and is held to no rows, decides it: she makes one for Bob.
 * Her change of Bob's task is still the staff role's alone (office changes
 * nothing), so it stays refused. Cleo's one role makes tasks and reaches her
 * own: she still makes one only for herself.
 */
import { LEAVE_MIN } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const en = (text: string) => ({ 'en-US': text });
const own = { rows: { read: { reach: 'own' }, update: { reach: 'own' } } };

function tasks(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'office',
    name: 'Office',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.office.desc', fallback: 'Office.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'office', label: en('Office'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'tasks',
          belongs: [{ column: 'owner_id' }],
          columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'title', type: 'text', maxLength: 120 }, { ref: 'owner_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } }],
        },
        // A person's own row, and receipts that name it: the account is copied from it, as a read receipt's is.
        {
          ref: 'people',
          belongs: [{ column: 'user_id', identity: true }],
          columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 120 }, { ref: 'user_id', type: 'text', maxLength: 36, nullable: true, unique: true, rules: { staff: true } }],
        },
        {
          ref: 'receipts',
          belongs: [{ column: 'person_user_id', identity: true }],
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'person_id', type: 'fk', references: 'people' },
            { ref: 'person_user_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true, copy: { via: 'person_id', from: 'user_id', mode: 'always', follow: true } } },
            { ref: 'state', type: 'enum', enum: ['unread', 'read'], default: 'unread' },
          ],
        },
      ],
    },
    roles: [
      { key: 'staff', name: 'Staff', permissions: ['table:@tasks:read', 'table:@tasks:update', 'table:@people:read', 'table:@receipts:read', 'table:@receipts:update', 'page:@office-tasks:view'], limits: { tasks: own, people: { rows: { read: { reach: 'own' } } }, receipts: own } },
      { key: 'office', name: 'Office', permissions: ['table:@tasks:read', 'table:@tasks:create', 'table:@people:read', 'table:@receipts:read', 'table:@receipts:create', 'page:@office-tasks:view'] },
      { key: 'clerk', name: 'Clerk', permissions: ['table:@tasks:read', 'table:@tasks:create', 'table:@tasks:update', 'page:@office-tasks:view'], limits: { tasks: own } },
    ],
    pages: [{ ref: 'office-tasks', template: 'page-crud', title: { key: 't.tasks', fallback: 'Tasks' }, nav: { group: 'office', icon: 'list', order: 1 }, bindings: { rows: 'tasks' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`two roles of one app [${dialect}]`, () => {
    let s: WholeServer;

    beforeAll(async () => {
      s = await wholeServer(dialect, tasks(), { people: { pat: ['staff', 'office'], bob: ['staff'], cleo: ['clerk'], olga: ['office'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it("makes a task for somebody else with the role that may make it for anybody, whatever the other role's reach", async () => {
      const made = await s.make('pat', 'tasks', { title: 'For Bob', owner_id: s.ids['bob'] });
      expect(said(made), made.body).toBe('ok');
      expect(await s.rows(`SELECT owner_id FROM ${s.t('tasks').slice(s.t('tasks').lastIndexOf('.') + 1)} WHERE title = 'For Bob'`)).toEqual([{ owner_id: s.ids['bob'] }]);
    });

    it('still changes only her own tasks: the role that changes tasks reaches her own', async () => {
      const made = await s.make('olga', 'tasks', { title: 'Bob again', owner_id: s.ids['bob'] });
      expect(said(made), made.body).toBe('ok');
      const id = (JSON.parse(made.body) as { data: { id: unknown } }).data.id;
      expect(said(await s.change('pat', 'tasks', id, { title: 'Moved' }))).toMatch(/^40[34]/);
      expect(said(await s.change('bob', 'tasks', id, { title: 'Mine' }))).toBe('ok');
    });

    it('makes a receipt for a colleague, its account copied from their row, with the role that may make one for anybody', async () => {
      const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
      await s.rows(`INSERT INTO ${real('people')} (id, name, user_id) VALUES (1, 'Pat', '${s.ids['pat']!}'), (2, 'Bob', '${s.ids['bob']!}')`);
      const made = await s.make('pat', 'receipts', { person_id: 2 });
      expect(said(made), made.body).toBe('ok');
      expect(await s.rows(`SELECT person_user_id FROM ${real('receipts')}`)).toEqual([{ person_user_id: s.ids['bob'] }]);
      // Bob reads his own and marks it read; Pat, whose role that changes receipts reaches her own, cannot.
      const id = (JSON.parse(made.body) as { data: { id: unknown } }).data.id;
      expect(said(await s.change('pat', 'receipts', id, { state: 'read' }))).toMatch(/^40[34]/);
      expect(said(await s.change('bob', 'receipts', id, { state: 'read' }))).toBe('ok');
    });

    it('holds a person whose one role makes tasks and reaches their own to their own', async () => {
      expect(said(await s.make('cleo', 'tasks', { title: 'For Bob, by Cleo', owner_id: s.ids['bob'] }))).toBe('403 COLUMN_FORBIDDEN');
      expect(said(await s.make('cleo', 'tasks', { title: 'Mine', owner_id: s.ids['cleo'] }))).toBe('ok');
    });
  });
}

// The roles and their grants are read from the meta store: the same answer on each.
for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`two roles of one app, meta on ${engine.name}`, () => {
    let handle: MetaHandle;
    let s: WholeServer;

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', tasks(), { people: { pat: ['staff', 'office'], bob: ['staff'], cleo: ['clerk'] }, meta: handle.meta });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('makes a task for Bob as Pat, and still not as Cleo', async () => {
      expect(said(await s.make('pat', 'tasks', { title: 'For Bob', owner_id: s.ids['bob'] }))).toBe('ok');
      expect(said(await s.make('cleo', 'tasks', { title: 'For Bob, by Cleo', owner_id: s.ids['bob'] }))).toBe('403 COLUMN_FORBIDDEN');
    });
  });
}
