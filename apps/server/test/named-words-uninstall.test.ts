// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE WORDS OUTLIVE THE APP. `table.access` and `table.readLog` are installed
 * as rules, and an uninstall that leaves the table behind keeps both:
 * otherwise removing the app would open the table to every wildcard role and
 * end its log. The app's other rules go with it.
 *
 * SQLite always; Postgres with TEST_POSTGRES_URL, MySQL with TEST_MYSQL_URL.
 */
import { WORD_FLOORS, validateManifest } from '@adminium/manifest';
import { overridesRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { ENGINES, installHarness, type Harness } from './app-install-harness.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };

const staffApp: Doc = {
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['table.readLog'] },
  requiredSchema: {
    tables: [
      { ref: 'people', access: 'named', label: { 'en-US': 'Person' }, columns: [id, { ref: 'name', type: 'text', maxLength: 40 }] },
      {
        ref: 'letters',
        access: 'named',
        readLog: { subject: 'person_id' },
        columns: [id, { ref: 'person_id', type: 'fk', references: 'people', nullable: false }, { ref: 'title', type: 'text', maxLength: 80 }],
      },
    ],
  },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read'] }],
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
    expect(letters?.access).toBe('named');
    expect(letters?.readLog).toEqual({ subject: 'person_id' });

    const marks = async () =>
      (await overridesRepo(h.meta).listForConnection(h.connectionId, { status: 'active' }))
        .filter((rule) => rule.op === 'table.access' || rule.op === 'table.readLog')
        .map((rule) => `${rule.op}:${rule.tableName}`)
        .sort();
    const before = await marks();
    expect(before).toHaveLength(3);

    const kept = await h.inject({ method: 'DELETE', url: '/apps/staffapp', payload: { dropTables: false } });
    expect(kept.statusCode, kept.body).toBe(200);
    expect(await marks()).toEqual(before);
    expect((await overridesRepo(h.meta).listForConnection(h.connectionId, { status: 'active' })).some((rule) => rule.op === 'table.label')).toBe(false);
  }, 240_000);
});
