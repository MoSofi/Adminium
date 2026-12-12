// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TABLE THAT IS DROPPED TAKES ITS GRANTS ALONG. A table's id is its schema
 * and name, so a grant left on a dropped one would open the table a later
 * install (or anybody) makes under that name, for a role nobody gave it to.
 * A table that is kept keeps them: it is still the owner's, and so is what
 * they gave on it.
 */
import { permissionsRepo, rolesRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { resolveForRoles } from '../src/rbac/resolver.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, unknown>;

const till = (): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'till',
  name: 'Till',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'A till.' },
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: '0.3.76' },
  requiredSchema: {
    prefixed: true,
    tables: [{ ref: 'sales', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'total', type: 'decimal', scale: 'currency', nullable: true }] }],
  },
  pages: [{ ref: 'till-sales', template: 'page-crud', title: { key: 't', fallback: 'Sales' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'sales' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  roles: [{ key: 'cashier', name: 'Cashier', permissions: ['app:@:staff', 'table:@sales:read'] }],
});

describe.each(LEGS)('grants on a table that is dropped — %s', (dialect, available) => {
  let h: Harness | null = null;
  afterEach(async () => {
    await h?.close();
    h = null;
  });

  /** The till installed, and a role of the server's own given its table. */
  const given = async (harness: Harness) => {
    await harness.stageApp(till());
    const installed = await harness.install('till', '1.0.0');
    expect(installed.statusCode, installed.body).toBe(200);
    const table = (await loadSnapshotView(harness.meta, harness.connectionId)).model.tables.find((one) => one.name === 'till_sales')!.id;
    const grant = `table:${harness.connectionId}:${table}:read`;
    const auditor = await rolesRepo(harness.meta).create({ slug: 'auditor', name: 'Auditor' });
    for (const row of matrixRowsFromGrants([grant]).rows) await permissionsRepo(harness.meta).grant(auditor.id, row.resourceKind, row.resourceRef, row.actions as never);
    const held = async () => [...(await resolveForRoles(harness.meta, [(await rolesRepo(harness.meta).findBySlug('auditor'))!])).grants];
    expect(await held()).toContain(grant);
    return { grant, held };
  };

  it.skipIf(!available)('an uninstall that drops the table takes every role’s grant on it, and a reinstall opens it for none of them', async () => {
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    const { grant, held } = await given(h);
    const removed = await h.inject({ method: 'DELETE', url: '/apps/till', payload: { dropTables: true, confirmKey: 'till' } });
    expect(removed.statusCode, removed.body).toBe(200);
    expect(await held()).not.toContain(grant);
    // The same name, made again: the same id, and still nobody's but its own role's.
    await h.stageApp(till());
    const again = await h.install('till', '1.0.0');
    expect(again.statusCode, again.body).toBe(200);
    expect(await held()).not.toContain(grant);
  });

  it.skipIf(!available)('an uninstall that keeps the table keeps what the owner gave on it', async () => {
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    const { grant, held } = await given(h);
    const removed = await h.inject({ method: 'DELETE', url: '/apps/till', payload: { dropTables: false } });
    expect(removed.statusCode, removed.body).toBe(200);
    expect(await held()).toContain(grant);
  });
});
