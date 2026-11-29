// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LINK TO ITS OWN TABLE MAY NOT PUT A ROW ABOVE ITSELF (`notLoop`), on every
 * door and for every writer: Ana manages Ben, so Ben cannot manage Ana. A chain
 * that is already broken, or absurdly long, is refused rather than walked for ever.
 */
import { LEAVE_MIN } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function app(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'loops',
    name: 'Loops',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.loops.desc', fallback: 'Chains.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'loops', label: { 'en-US': 'Loops' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'nodes',
          columns: [id, { ref: 'above_id', type: 'fk', references: 'nodes', nullable: true, rules: { changes: [{ notLoop: true }] } }, { ref: 'note', type: 'text', maxLength: 40, nullable: true }],
        },
      ],
    },
    roles: [{ key: 'staff', name: 'Staff', permissions: ['read', 'create', 'update', 'import'].map((action) => `table:@nodes:${action}`).concat('page:@loops-nodes:view') }],
    pages: [{ ref: 'loops-nodes', template: 'page-crud', title: { key: 't.nodes', fallback: 'Nodes' }, nav: { group: 'loops', icon: 'list', order: 1 }, bindings: { rows: 'nodes' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a link that may not loop [${dialect}]`, () => {
    let s: WholeServer;
    const real = (): string => s.t('nodes').slice(s.t('nodes').lastIndexOf('.') + 1);
    const above = async (key: number): Promise<unknown> => (await s.rows(`SELECT above_id AS up FROM ${real()} WHERE id = ${String(key)}`))[0]?.['up'] ?? null;
    const reason = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;
    const link = (key: number, to: number | null) => s.change('sam', 'nodes', key, { above_id: to });
    /** Rows `from`..`to`, each below the one before it. */
    async function chain(from: number, to: number): Promise<void> {
      const rows: string[] = [];
      for (let key = from; key <= to; key += 1) rows.push(`(${String(key)}, ${key === from ? 'NULL' : String(key - 1)})`);
      await s.rows(`INSERT INTO ${real()} (id, above_id) VALUES ${rows.join(', ')}`);
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { sam: ['staff'] } });
      await chain(1, 4);
      await s.rows(`INSERT INTO ${real()} (id, above_id) VALUES (10, NULL)`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('refuses a row put above itself', async () => {
      const res = await link(1, 1);
      expect(said(res), res.body).toBe('403 COLUMN_FORBIDDEN');
      expect(reason(res.body)).toBe('change-loop');
      expect(await above(1)).toBeNull();
    });

    it.each([[1, 2], [1, 4], [2, 4]])('refuses %i going below its own descendant %i', async (key, to) => {
      const before = await above(key);
      const res = await link(key, to);
      expect(reason(res.body)).toBe('change-loop');
      expect(await above(key)).toEqual(before);
    });

    it('takes a real move, and an emptied link', async () => {
      expect(said(await link(4, 10))).toBe('ok');
      expect(Number(await above(4))).toBe(10);
      expect(said(await link(4, null))).toBe('ok');
      expect(await above(4)).toBeNull();
      expect(said(await link(4, 3))).toBe('ok');
    });

    it('a write that does not change the link is not judged', async () => {
      expect(said(await s.change('sam', 'nodes', 3, { above_id: 2, note: 'kept' }))).toBe('ok');
    });

    it('a new row may hang under anybody, and never under itself', async () => {
      expect(said(await s.make('sam', 'nodes', { id: 20, above_id: 4 }))).toBe('ok');
      const self = await s.make('sam', 'nodes', { id: 21, above_id: 21 });
      expect(reason(self.body)).toBe('change-loop');
    });

    it('refuses to join a chain that already loops, and does not hang on it', async () => {
      await s.rows(`INSERT INTO ${real()} (id, above_id) VALUES (30, NULL), (31, 30)`);
      await s.rows(`UPDATE ${real()} SET above_id = 31 WHERE id = 30`);
      await s.rows(`INSERT INTO ${real()} (id, above_id) VALUES (32, NULL)`);
      expect(reason((await link(32, 31)).body)).toBe('change-loop');
      await s.rows(`UPDATE ${real()} SET above_id = NULL WHERE id = 30`);
    });

    it('refuses a chain past the limit rather than trusting it', async () => {
      await chain(100, 170);
      await s.rows(`INSERT INTO ${real()} (id, above_id) VALUES (200, NULL)`);
      expect(reason((await link(200, 170)).body)).toBe('change-loop');
      expect(said(await link(200, 120))).toBe('ok');
    });

    it('holds a file too', async () => {
      const cookie = s.cookie['owner']!;
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=nodes.csv', headers: { cookie, 'content-type': 'text/csv' }, payload: 'id,above_id\n90,90\n91,10\n' });
      expect(up.statusCode, up.body).toBeLessThan(300);
      const made = await s.app.inject({ method: 'POST', url: '/api/v1/imports', headers: { cookie }, payload: { fileId: (up.json() as { data: { fileId: string } }).data.fileId, connectionId: s.connectionId, table: s.t('nodes'), mapping: { columns: [{ from: 'id', to: 'id' }, { from: 'above_id', to: 'above_id' }] }, options: { mode: 'insert' } } });
      expect(made.statusCode, made.body).toBeLessThan(300);
      const importId = (made.json() as { data: { import: { id: string } } }).data.import.id;
      expect((await s.app.inject({ method: 'POST', url: `/api/v1/imports/${importId}/run`, headers: { cookie } })).statusCode).toBeLessThan(300);
      await s.jobs();
      expect(await s.rows(`SELECT id FROM ${real()} WHERE id = 90`)).toEqual([]);
      expect(Number(await above(91))).toBe(10);
    });
  });
}
