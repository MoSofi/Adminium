// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `system:analytics:view`, on every meta engine: the Super Admin holds it, no other built-in role does, the roles
 * screen lists it, a role that opens the dashboard may be given it, a screens-only role may not, and an app never
 * gives it.
 */
import { BUILTIN_ROLES, rolesRepo } from '@adminium/meta';
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { roleIssues } from '../src/apps/manifest-roles.js';
import { PERMISSIONS } from '../src/rbac/permissions.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'counted',
  name: 'Counted',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Counted.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.0' },
  requiredSchema: { prefixed: true, tables: [{ ref: 'notes', keyField: 'title', columns: [id, { ref: 'title', type: 'text', maxLength: 80, nullable: true }] }] },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@notes:read', 'page:@notes:view'] }],
  pages: [{ ref: 'notes', template: 'page-crud', title: { key: 't', fallback: 'Notes' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const actionsOf = async (s: WholeServer, who: string): Promise<string[]> => {
  const res = await s.get(who, '/api/v1/bootstrap');
  expect(said(res), res.body).toBe('ok');
  return (res.json() as { data: { systemActions: string[] } }).data.systemActions;
};

describe('the analytics grant', () => {
  it('is spelled as its siblings are', () => {
    expect(PERMISSIONS.analyticsView).toBe('system:analytics:view');
  });

  it('is seeded on the Super Admin alone', () => {
    for (const role of BUILTIN_ROLES) {
      expect((role.systemActions ?? []).includes('analytics.view'), role.slug).toBe(role.slug === 'super-admin');
    }
  });

  it('cannot come from an app', () => {
    const doc = app();
    (doc['roles'] as { permissions: string[] }[])[0]!.permissions.push('system:analytics:view');
    const parsed = validateManifest(doc, { allowLocalPublisher: true });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(JSON.stringify(roleIssues(parsed.manifest))).toContain('system:analytics:view');
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the analytics grant [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', app(), { meta: handle.meta, people: { ana: [] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('is held by the Super Admin and by nobody else unasked', async () => {
      expect(await actionsOf(s, 'owner')).toContain('analytics.view');
      expect(await actionsOf(s, 'ana')).not.toContain('analytics.view');
    });

    it('is on the roles screen, under data', async () => {
      const res = await s.get('owner', '/api/v1/permissions/catalog');
      expect(said(res), res.body).toBe('ok');
      const row = (res.json() as { system: { key: string; label: string; category: string }[] }).system.find((one) => one.key === 'system:analytics:view');
      expect(row).toEqual({ key: 'system:analytics:view', label: 'See visitors and what is counted', category: 'data' });
    });

    it('is given to a role that opens the dashboard, and reaches its people', async () => {
      const marketer = await rolesRepo(s.meta).create({ slug: 'marketer', name: 'Marketer' });
      const res = await s.send('owner', 'PUT', `/api/v1/roles/${marketer.id}/permissions`, { grants: ['system:analytics:view'] });
      expect(said(res), res.body).toBe('ok');
      await rolesRepo(s.meta).assignToUser(s.ids['ana']!, marketer.id);
      expect(await actionsOf(s, 'ana')).toContain('analytics.view');
    });

    it('stays out of a screens-only role', async () => {
      const till = await rolesRepo(s.meta).create({ slug: 'till', name: 'Till', appKey: 'counted', screensOnly: true } as never);
      const res = await s.send('owner', 'PUT', `/api/v1/roles/${till.id}/permissions`, { grants: ['system:analytics:view'] });
      expect(res.statusCode, res.body).toBe(422);
      expect(res.body).toContain('ANALYTICS_NEEDS_DASHBOARD');
    });
  });
}
