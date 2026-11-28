// SPDX-License-Identifier: AGPL-3.0-only
/**
 * NOBODY WRITES WHICH ACCOUNT A ROW IS. Only a redeemed invitation sets a column
 * marked `identity`, as the system. A person's write to it is refused, an
 * owner's too, and a file's column for it is left out.
 */
import { LEAVE_MIN } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const grants = ['read', 'create', 'update', 'import'].map((action) => `table:@staff_rows:${action}`);

function app(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'idwrite',
    name: 'Identity',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.idwrite.desc', fallback: 'Who a row is.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'idwrite', label: { 'en-US': 'Identity' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'staff_rows',
          belongs: [{ column: 'user_id', identity: true }],
          columns: [id, { ref: 'user_id', type: 'text', maxLength: 36, nullable: true, unique: true, rules: { staff: true } }, { ref: 'note', type: 'text', maxLength: 80, nullable: true }],
        },
      ],
    },
    roles: [{ key: 'staff', name: 'Staff', permissions: [...grants, 'page:@idwrite-rows:view'] }],
    pages: [{ ref: 'idwrite-rows', template: 'page-crud', title: { key: 't.rows', fallback: 'Rows' }, nav: { group: 'idwrite', icon: 'list', order: 1 }, bindings: { rows: 'staff_rows' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the identity column [${dialect}]`, () => {
    let s: WholeServer;
    const real = (): string => s.t('staff_rows').slice(s.t('staff_rows').lastIndexOf('.') + 1);
    const heldBy = async (key: number): Promise<unknown> => (await s.rows(`SELECT user_id AS who FROM ${real()} WHERE id = ${String(key)}`))[0]?.['who'] ?? null;

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { ana: ['staff'], sam: ['staff'] } });
      await s.rows(`INSERT INTO ${real()} (id, user_id, note) VALUES (1, '${s.ids['ana']!}', 'hers'), (2, NULL, 'nobody')`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it.each(['sam', 'owner'])('%s cannot make a row with an account on it', async (who) => {
      const res = await s.make(who, 'staff_rows', { note: 'mine', user_id: s.ids[who] ?? 'usr_x' });
      expect(said(res), res.body).toBe('403 COLUMN_FORBIDDEN');
    });

    it.each(['sam', 'owner'])('%s cannot put an account on an empty row', async (who) => {
      expect(said(await s.change(who, 'staff_rows', 2, { user_id: s.ids['sam']! }))).toBe('403 COLUMN_FORBIDDEN');
      expect(await heldBy(2)).toBeNull();
    });

    it.each(['sam', 'owner'])('%s cannot move or empty the account of a row', async (who) => {
      expect(said(await s.change(who, 'staff_rows', 1, { user_id: s.ids['sam']! }))).toBe('403 COLUMN_FORBIDDEN');
      expect(said(await s.change(who, 'staff_rows', 1, { user_id: null }))).toBe('403 COLUMN_FORBIDDEN');
      expect(await heldBy(1)).toBe(s.ids['ana']);
    });

    it('a form that sends the row back as it stands still saves', async () => {
      expect(said(await s.change('owner', 'staff_rows', 1, { user_id: s.ids['ana']!, note: 'kept' }))).toBe('ok');
      expect(said(await s.change('owner', 'staff_rows', 2, { user_id: null, note: 'still nobody' }))).toBe('ok');
      expect(await heldBy(1)).toBe(s.ids['ana']);
    });

    it('a file cannot set it: the column is left out and the rest comes in', async () => {
      const cookie = s.cookie['owner']!;
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=rows.csv', headers: { cookie, 'content-type': 'text/csv' }, payload: `id,user_id,note\n50,${s.ids['sam']!},from a file\n` });
      expect(up.statusCode, up.body).toBeLessThan(300);
      const fileId = (up.json() as { data: { fileId: string } }).data.fileId;
      const made = await s.app.inject({
        method: 'POST',
        url: '/api/v1/imports',
        headers: { cookie },
        payload: { fileId, connectionId: s.connectionId, table: s.t('staff_rows'), mapping: { columns: [{ from: 'id', to: 'id' }, { from: 'user_id', to: 'user_id' }, { from: 'note', to: 'note' }] }, options: { mode: 'insert' } },
      });
      expect(made.statusCode, made.body).toBeLessThan(300);
      const importId = (made.json() as { data: { import: { id: string } } }).data.import.id;
      const run = await s.app.inject({ method: 'POST', url: `/api/v1/imports/${importId}/run`, headers: { cookie } });
      expect(run.statusCode, run.body).toBeLessThan(300);
      await s.jobs();
      const rows = await s.rows(`SELECT user_id AS who, note FROM ${real()} WHERE id = 50`);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.['who'] ?? null).toBeNull();
      expect(rows[0]?.['note']).toBe('from a file');
    });
  });
}
