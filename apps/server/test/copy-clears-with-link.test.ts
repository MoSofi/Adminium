// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `clearsWithLink`: an update that empties a copy's link empties the copy. It
 * is a word a manifest asks for. Two columns beside each other, the same in all
 * but that word, show that a copy without it keeps its value as it always has.
 */
import { LEAVE_MIN } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const copied = (ref: string, extra: Record<string, unknown>) => ({ ref, type: 'text', maxLength: 40, nullable: true, rules: { copy: { via: 'parent_id', from: 'name', mode: 'always', follow: true, ...extra } } });

function app(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'clears',
    name: 'Clears',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.clears.desc', fallback: 'Copies.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'clears', label: { 'en-US': 'Clears' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'parents', columns: [id, { ref: 'name', type: 'text', maxLength: 40, nullable: true }] },
        { ref: 'kids', columns: [id, { ref: 'parent_id', type: 'fk', references: 'parents', nullable: true }, copied('emptied', { clearsWithLink: true }), copied('kept', {})] },
      ],
    },
    roles: [{ key: 'staff', name: 'Staff', permissions: ['table:@parents:read', 'table:@kids:read', 'table:@kids:update', 'table:@kids:create', 'page:@clears-kids:view'] }],
    pages: [{ ref: 'clears-kids', template: 'page-crud', title: { key: 't.kids', fallback: 'Kids' }, nav: { group: 'clears', icon: 'list', order: 1 }, bindings: { rows: 'kids' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a copy whose link is emptied [${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const kid = async (key: number) => (await s.rows(`SELECT parent_id AS parent, emptied, kept FROM ${real('kids')} WHERE id = ${String(key)}`))[0]!;

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { sam: ['staff'] } });
      await s.rows(`INSERT INTO ${real('parents')} (id, name) VALUES (1, 'Ada'), (2, 'Bea')`);
      await s.rows(`INSERT INTO ${real('kids')} (id, parent_id, emptied, kept) VALUES (1, 1, 'Ada', 'Ada'), (2, 1, 'Ada', 'Ada'), (3, 1, 'Ada', 'Ada')`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('empties the column that asked, and leaves the one that did not exactly as it was', async () => {
      const res = await s.change('sam', 'kids', 1, { parent_id: null });
      expect(res.statusCode, res.body).toBe(200);
      const row = await kid(1);
      expect(row['parent'] ?? null).toBeNull();
      expect(row['emptied'] ?? null).toBeNull();
      expect(row['kept']).toBe('Ada');
    });

    it('a new link fills both again', async () => {
      expect((await s.change('sam', 'kids', 1, { parent_id: 2 })).statusCode).toBe(200);
      expect(await kid(1)).toMatchObject({ emptied: 'Bea', kept: 'Bea' });
    });

    it('a change that does not touch the link leaves both', async () => {
      expect((await s.change('sam', 'kids', 2, { parent_id: 1 })).statusCode).toBe(200);
      expect(await kid(2)).toMatchObject({ emptied: 'Ada', kept: 'Ada' });
    });

    it('a row made with no link is not touched by the word', async () => {
      const made = await s.make('sam', 'kids', { id: 9 });
      expect(made.statusCode, made.body).toBeLessThan(300);
      const row = await kid(9);
      expect(row['emptied'] ?? null).toBeNull();
      expect(row['kept'] ?? null).toBeNull();
    });

    it('follows its parent while linked', async () => {
      await s.rows(`UPDATE ${real('parents')} SET name = 'Ada' WHERE id = 1`);
      expect((await s.change('sam', 'kids', 3, { parent_id: null })).statusCode).toBe(200);
      expect(await kid(3)).toMatchObject({ kept: 'Ada' });
    });
  });
}
