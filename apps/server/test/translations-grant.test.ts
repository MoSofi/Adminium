// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `system:translations:manage`, on every meta engine: the Super Admin and the Admin hold it, no other built-in role
 * does, the roles screen lists it, a role that opens the dashboard may be given it, a screens-only role may not, and
 * an app never gives it. Filling words with AI has a key of its own, which the fill routes check: the Super Admin and
 * the Admin hold it, and the roles screen lists it under operations.
 */
import { BUILTIN_ROLES, GRANTABLE_SYSTEM_ACTION_KEYS, RESERVED_SYSTEM_ACTION_KEYS, rolesRepo } from '@adminium/meta';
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
  key: 'worded',
  name: 'Worded',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Worded.' },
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

describe('the translations grant', () => {
  it('is spelled as its siblings are', () => {
    expect(PERMISSIONS.translationsManage).toBe('system:translations:manage');
  });

  it('is seeded on the Super Admin and the Admin alone', () => {
    for (const role of BUILTIN_ROLES) {
      expect((role.systemActions ?? []).includes('translations.manage'), role.slug).toBe(role.slug === 'super-admin' || role.slug === 'admin');
    }
  });

  it('makes filling with AI grantable, and seeds it on the Super Admin and the Admin alone', () => {
    expect(PERMISSIONS.translationsAi).toBe('system:translations:ai');
    expect(RESERVED_SYSTEM_ACTION_KEYS).not.toContain('translations.ai');
    expect(GRANTABLE_SYSTEM_ACTION_KEYS).toContain('translations.ai');
    for (const role of BUILTIN_ROLES) {
      expect((role.systemActions ?? []).includes('translations.ai'), role.slug).toBe(role.slug === 'super-admin' || role.slug === 'admin');
    }
  });

  it('cannot come from an app', () => {
    const doc = app();
    (doc['roles'] as { permissions: string[] }[])[0]!.permissions.push('system:translations:manage');
    const parsed = validateManifest(doc, { allowLocalPublisher: true });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(JSON.stringify(roleIssues(parsed.manifest))).toContain('system:translations:manage');
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the translations grant [meta ${engine.name}]`, () => {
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
      expect(await actionsOf(s, 'owner')).toContain('translations.manage');
      expect(await actionsOf(s, 'ana')).not.toContain('translations.manage');
    });

    it('is on the roles screen, under workspace; filling with AI under operations', async () => {
      const res = await s.get('owner', '/api/v1/permissions/catalog');
      expect(said(res), res.body).toBe('ok');
      const system = (res.json() as { system: { key: string; label: string; category: string }[] }).system;
      expect(system.find((one) => one.key === 'system:translations:manage')).toEqual({ key: 'system:translations:manage', label: 'Edit, import and export translations', category: 'workspace' });
      expect(system.find((one) => one.key === 'system:translations:ai')).toEqual({ key: 'system:translations:ai', label: 'Fill translations with AI', category: 'operations' });
    });

    it('is given to a role that opens the dashboard, and reaches its people', async () => {
      const translator = await rolesRepo(s.meta).create({ slug: 'translator', name: 'Translator' });
      const res = await s.send('owner', 'PUT', `/api/v1/roles/${translator.id}/permissions`, { grants: ['system:translations:manage'] });
      expect(said(res), res.body).toBe('ok');
      await rolesRepo(s.meta).assignToUser(s.ids['ana']!, translator.id);
      expect(await actionsOf(s, 'ana')).toContain('translations.manage');
    });

    it('stays out of a screens-only role', async () => {
      const till = await rolesRepo(s.meta).create({ slug: 'till', name: 'Till', appKey: 'worded', screensOnly: true } as never);
      const res = await s.send('owner', 'PUT', `/api/v1/roles/${till.id}/permissions`, { grants: ['system:translations:manage'] });
      expect(res.statusCode, res.body).toBe(422);
      expect(res.body).toContain('TRANSLATIONS_NEED_STUDIO');
    });
  });
}
