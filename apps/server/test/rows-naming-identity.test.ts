// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A COLUMN THAT SAYS WHO A ROW IS ABOUT IS NEVER HANDED OVER, on SQLite,
 * Postgres and MySQL.
 *
 * A leaver's leave days are theirs for good: given to whoever takes over
 * their work, they would become the taker's absences. So a way of `belongs`
 * marked `identity` is stored with the table, read back on the model, and
 * left alone by the count and the move, while a plain owner column beside it
 * still moves.
 */
import { LEAVE_MIN } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { handRowsOver, rowsNaming, tablesHandedOver } from '../src/crud/rows-naming.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const person = (ref: string) => ({ ref, type: 'text', maxLength: 36, nullable: true, rules: { staff: true } });
const grants = (table: string) => ['read', 'create', 'update'].map((action) => `table:@${table}:${action}`);

function naming(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'naming',
    name: 'Naming',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.naming.desc', fallback: 'Whose rows are whose.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'naming', label: { 'en-US': 'Naming' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        // The person's own absences: theirs whoever takes over.
        { ref: 'absences', belongs: [{ column: 'person_id', identity: true }], columns: [id, person('person_id')] },
        // Their open work: the taker's from now on.
        { ref: 'tasks', belongs: [{ column: 'owner_id' }], columns: [id, person('owner_id')] },
        // Both on one table: only the owner moves.
        { ref: 'reviews', belongs: [{ column: 'subject_id', identity: true }, { column: 'owner_id' }], columns: [id, person('subject_id'), person('owner_id')] },
        // The same column named twice: the mark wins.
        { ref: 'twice', belongs: [{ column: 'person_id' }, { column: 'person_id', identity: true }], columns: [id, person('person_id')] },
      ],
    },
    roles: [{ key: 'staff', name: 'Staff', permissions: [...grants('absences'), ...grants('tasks'), ...grants('reviews'), ...grants('twice'), 'page:@naming-tasks:view'] }],
    pages: [{ ref: 'naming-tasks', template: 'page-crud', title: { key: 't.tasks', fallback: 'Tasks' }, nav: { group: 'naming', icon: 'list', order: 1 }, bindings: { rows: 'tasks' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an identity column stays with its person [${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const who = (name: string): string => s.ids[name]!;
    const held = async (table: string, column: string): Promise<string[]> => (await s.rows(`SELECT ${column} AS who FROM ${real(table)} ORDER BY id`)).map((row) => String(row['who']));

    beforeAll(async () => {
      s = await wholeServer(dialect, naming(), { people: { ana: ['staff'], sam: ['staff'] } });
      const ana = who('ana');
      await s.rows(`INSERT INTO ${real('absences')} (id, person_id) VALUES (1, '${ana}'), (2, '${ana}')`);
      await s.rows(`INSERT INTO ${real('tasks')} (id, owner_id) VALUES (1, '${ana}')`);
      await s.rows(`INSERT INTO ${real('reviews')} (id, subject_id, owner_id) VALUES (1, '${ana}', '${ana}')`);
      await s.rows(`INSERT INTO ${real('twice')} (id, person_id) VALUES (1, '${ana}')`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('is stored and read back on the model', async () => {
      const view = await loadSnapshotView(s.meta, s.connectionId);
      expect(view.table(s.t('absences')).table?.belongs).toEqual([{ column: 'person_id', identity: true }]);
      expect(view.table(s.t('reviews')).table?.belongs).toEqual([{ column: 'subject_id', identity: true }, { column: 'owner_id' }]);
    });

    it('is not counted as the person\'s rows, and the taker need not read its table', async () => {
      const named = await rowsNaming(s.meta, s.manager, who('ana'));
      expect(named.named.map((one) => `${one.tableId.slice(one.tableId.lastIndexOf('.') + 1)}.${one.column}:${String(one.rows)}`).sort()).toEqual([`${real('reviews')}.owner_id:1`, `${real('tasks')}.owner_id:1`].sort());
      expect(named.total).toBe(2);
      expect((await tablesHandedOver(s.meta, s.manager, who('ana'))).map((one) => one.tableId).sort()).toEqual([s.t('reviews'), s.t('tasks')].sort());
    });

    it('is not moved, while the owner column beside it is', async () => {
      const moved = await handRowsOver(s.meta, s.manager, who('ana'), who('sam'));
      expect(moved.failed).toEqual([]);
      expect(moved.total).toBe(2);
      expect(await held('absences', 'person_id')).toEqual([who('ana'), who('ana')]);
      expect(await held('twice', 'person_id')).toEqual([who('ana')]);
      expect(await held('reviews', 'subject_id')).toEqual([who('ana')]);
      expect(await held('reviews', 'owner_id')).toEqual([who('sam')]);
      expect(await held('tasks', 'owner_id')).toEqual([who('sam')]);
    });
  });
}
