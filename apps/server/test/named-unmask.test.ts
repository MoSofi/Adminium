// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A named table's personal columns: shown by its own `read_pii` and nothing
 * else. `system:connections:manage`, which shows every other table's, shows
 * none of these. Super Admin passes. On the whole server, on every engine.
 */
import { overridesRepo, permissionsRepo, rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { UNMASK_PERMISSION, unmaskAllows } from '../src/crud/mask.js';
import { emptyPermissionSet, type PermissionSet } from '../src/rbac/resolver.js';
import { ENGINES, world, type PersonName, type World } from './row-limit-world.js';

describe('unmaskAllows', () => {
  const named = new Set(['c1:public.letters', 'c1:letters']);
  const own = 'table:c1:public.letters:read_pii';
  const set = (grants: string[], over: Partial<PermissionSet> = {}): PermissionSet => ({ ...emptyPermissionSet(), grants: new Set(grants), named, ...over });

  it('takes only the table\'s own grant on a named table', () => {
    expect(unmaskAllows(set([own]), 'c1', 'public.letters')).toBe(true);
    expect(unmaskAllows(set([UNMASK_PERMISSION]), 'c1', 'public.letters')).toBe(false);
    expect(unmaskAllows(set(['table:*:*:read_pii']), 'c1', 'public.letters')).toBe(false);
  });

  it('keeps today\'s rule everywhere else, and for Super Admin', () => {
    expect(unmaskAllows(set([UNMASK_PERMISSION]), 'c1', 'orders')).toBe(true);
    expect(unmaskAllows(set(['table:c1:orders:read_pii']), 'c1', 'orders')).toBe(true);
    expect(unmaskAllows(set([]), 'c1', 'orders')).toBe(false);
    expect(unmaskAllows(set([], { superAdmin: true }), 'c1', 'public.letters')).toBe(true);
  });
});

const READ = { read: true, create: false, update: false, delete: false, export: false, import: false };

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`a named table's personal column [${dialect}]`, () => {
    let w: World;
    const first = async (who: PersonName | 'owner', table: 'deals' | 'quotes'): Promise<Record<string, unknown>> => {
      const cookie = who === 'owner' ? w.owner.cookie : (await w.signIn(who)).cookie;
      const res = await w.app.inject({ method: 'GET', url: `/api/v1/data/${w.connectionId}/${encodeURIComponent(w.id(table))}?order=id.asc&limit=1`, headers: { cookie } });
      expect(res.statusCode, res.body).toBe(200);
      return (JSON.parse(res.body) as { data: Record<string, unknown>[] }).data[0]!;
    };

    beforeAll(async () => {
      w = await world(dialect);
      const overrides = overridesRepo(w.meta);
      await overrides.create({ connectionId: w.connectionId, op: 'table.access', tableName: w.id('deals'), value: { access: 'named' }, origin: 'user' });
      await overrides.create({ connectionId: w.connectionId, op: 'column.pii', tableName: w.id('deals'), columnName: 'state', value: { masked: true }, origin: 'user' } as never);
      await overrides.create({ connectionId: w.connectionId, op: 'column.pii', tableName: w.id('quotes'), columnName: 'deal_id', value: { masked: true }, origin: 'user' } as never);
      await w.role('reader', { deals: { actions: ['read'] } });
      const clear = await rolesRepo(w.meta).create({ slug: 'clear', name: 'Clear' });
      await permissionsRepo(w.meta).grant(clear.id, 'table', `${w.connectionId}/${w.id('deals')}`, { ...READ, read_pii: true } as never);
      await w.give('dana', 'reader');
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('stays masked for a reader who runs the server', async () => {
      await w.give('dana', 'admin');
      const row = await first('dana', 'deals');
      expect(row['state']).toBeNull();
      expect(JSON.stringify(row['_masked'])).toContain('state');
      // The same person, on a table that is not named: as an Admin always has.
      expect((await first('dana', 'quotes'))['deal_id']).not.toBeNull();
      await w.take('dana', 'admin');
    });

    it('shows to the table\'s own grant, and to Super Admin', async () => {
      await w.give('dana', 'clear');
      expect((await first('dana', 'deals'))['state']).not.toBeNull();
      await w.take('dana', 'clear');
      expect((await first('owner', 'deals'))['state']).not.toBeNull();
    });
  });
}
