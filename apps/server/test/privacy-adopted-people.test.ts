// SPDX-License-Identifier: MIT
/**
 * AN APP OVER THE OWNER'S OWN TABLE, on SQLite, Postgres and MySQL: customers
 * with a full name and nothing else, or marked deleted by the owner's own
 * program. Nobody was ever removed by Adminium, so the one-time work on
 * people removed earlier takes no name, and lists the rows for a person.
 */
import { settingsRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { createWorkedOutAgain } from '../src/privacy/worked-out-again.js';
import { ENGINES, installHarness, type Harness } from './app-install-harness.js';

const app = (): Record<string, unknown> => ({
  kind: 'app', manifestVersion: 1, key: 'studio', name: 'Studio', version: '1.0.0', publisher: { id: 'local', name: 'Made here' }, license: 'MIT', description: { key: 'd', fallback: 'A studio.' }, categories: ['operations'], compatibility: { minAdminiumVersion: '0.3.49' },
  requiredSchema: { tables: [{ ref: 'clients', keyField: 'full_name', columns: [
    { ref: 'id', type: 'int', role: 'pk' },
    { ref: 'first_name', type: 'text', maxLength: 80, nullable: true },
    { ref: 'last_name', type: 'text', maxLength: 80, nullable: true },
    { ref: 'full_name', type: 'text', maxLength: 160, nullable: true, rules: { formula: { join: ['first_name', ' ', 'last_name'] } } },
    { ref: 'email', type: 'text', maxLength: 160, nullable: true },
    { ref: 'deleted_at', type: 'timestamptz', nullable: true },
  ] }] },
  people: [{ table: 'clients', kind: 'people', email: 'email', name: 'full_name', firstName: { column: 'first_name' } }],
  publicAccess: [{ table: 'clients', methods: ['GET'], select: ['first_name', 'last_name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true, forget: { columns: ['email', 'first_name', 'last_name'], stamp: 'deleted_at' } }],
  pages: [{ ref: 'studio-clients', template: 'page-crud', title: { key: 't', fallback: 'Clients' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'clients' } }],
  frontends: [{ side: 'staff', kind: 'spa' }],
});
let open: Harness | null = null;
afterEach(async () => {
  await open?.close();
  open = null;
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`the owner's own table, on ${dialect}`, () => {
    it('keeps the name of a customer with only a full name, and of one their own program marked deleted', async () => {
      const h = (open = await installHarness(dialect));
      const at = dialect === 'postgres' ? 'TIMESTAMPTZ' : 'DATETIME';
      await h.rows(`CREATE TABLE clients (id INTEGER PRIMARY KEY, full_name VARCHAR(160), email VARCHAR(160), deleted_at ${at})`);
      await h.rows(`INSERT INTO clients (id, full_name, email, deleted_at) VALUES (1, 'Acme Ltd', NULL, NULL), (2, 'Ben Other', 'ben@other.example', NULL), (3, 'Old Smithy', NULL, '2026-01-05 10:00:00')`);
      const { manager, introspect } = h as unknown as { manager: Parameters<typeof createWorkedOutAgain>[0]['manager']; introspect?: () => Promise<unknown> };
      await introspect?.();
      await h.stage(app());
      const installed = await h.inject({ method: 'POST', url: '/apps/install', payload: { key: 'studio', version: '1.0.0', connectionId: h.connectionId, choices: { clients: { action: 'reuse' } } } });
      expect(installed.statusCode, installed.body.slice(0, 800)).toBe(200);
      const names = () => h.rows('SELECT id, full_name FROM clients ORDER BY id');
      const before = await names();
      await createWorkedOutAgain({ meta: h.meta, manager }).settle();
      expect(await names()).toEqual(before);
      const state = await settingsRepo(h.meta).get('privacy.workedOutAgain');
      expect([state!.left, state!.maybe!.map((one) => one.key).sort()]).toEqual([[], ['1', '3']]);
    }, 120_000);
  });
}
