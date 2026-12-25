// SPDX-License-Identifier: MIT
/**
 * THE WORDS OUTLIVE THE APP. `table.access`, `table.history` and
 * `table.readLog` are installed as rules, and an uninstall that leaves the
 * table behind keeps them: otherwise removing the app would open the table to
 * every wildcard role, show its history to every reader, and end its log. The app's other rules go with it.
 *
 * SQLite always; Postgres with TEST_POSTGRES_URL, MySQL with TEST_MYSQL_URL.
 */
import { ROW_HISTORY_FLOOR, validateManifest } from '@adminium/manifest';
import { overridesRepo, permissionsRepo, rolesRepo } from '@adminium/meta';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { ENGINES, installHarness, type Harness } from './app-install-harness.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };

const staffApp: Doc = {
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: ROW_HISTORY_FLOOR },
  requiredSchema: {
    tables: [
      { ref: 'people', access: 'named', history: 'named', label: { 'en-US': 'Person' }, columns: [id, { ref: 'name', type: 'text', maxLength: 40 }] },
      {
        ref: 'letters',
        access: 'named',
        readLog: { subject: 'person_id' },
        columns: [id, { ref: 'person_id', type: 'fk', references: 'people', nullable: false }, { ref: 'title', type: 'text', maxLength: 80 }],
      },
    ],
  },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'table:@people:history'] }],
  pages: [{ ref: 'people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'none' }],
};

let harness: Harness | null = null;
afterEach(async () => {
  await harness?.close();
  harness = null;
});

describe.each(ENGINES)('the named words on %s', (dialect, available) => {
  it.skipIf(!available)('reach the effective model and stay when the app leaves its tables', async () => {
    const read = validateManifest(staffApp, { allowLocalPublisher: true });
    expect(read.ok, JSON.stringify(read)).toBe(true);
    harness = await installHarness(dialect, { superAdmin: true });
    const h = harness;
    const installed = await h.install(staffApp);
    expect(installed.statusCode, installed.body).toBe(200);

    const view = await loadSnapshotView(h.meta, h.connectionId);
    const letters = view.table('letters').table;
    expect([view.table('people').table.history, letters?.history]).toEqual(['named', undefined]);
    const clerk = await rolesRepo(h.meta).findBySlug('staffapp-clerk');
    const given = (await permissionsRepo(h.meta).listForRole(clerk!.id)).find((row) => row.resourceRef.endsWith('people'));
    expect(given?.actions).toMatchObject({ read: true, history: true });
    expect(letters?.access).toBe('named');
    expect(letters?.readLog).toEqual({ subject: 'person_id' });

    const marks = async () =>
      (await overridesRepo(h.meta).listForConnection(h.connectionId, { status: 'active' }))
        .filter((rule) => rule.op === 'table.access' || rule.op === 'table.history' || rule.op === 'table.readLog')
        .map((rule) => `${rule.op}:${rule.tableName}`)
        .sort();
    const before = await marks();
    expect(before).toHaveLength(4);

    const kept = await h.inject({ method: 'DELETE', url: '/apps/staffapp', payload: { dropTables: false } });
    expect(kept.statusCode, kept.body).toBe(200);
    expect(await marks()).toEqual(before);
    expect((await overridesRepo(h.meta).listForConnection(h.connectionId, { status: 'active' })).some((rule) => rule.op === 'table.label')).toBe(false);
  }, 240_000);
});
