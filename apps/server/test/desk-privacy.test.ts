// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S CUSTOMER, FOUND, EXPORTED AND ERASED FROM ITS OWN SCREENS, on
 * SQLite, Postgres and MySQL. A screens-only desk admin whose role carries
 * `privacy:@:people` is told so by the desk's `me` and reaches the privacy
 * routes the screens ask; an agent is told no and never reaches them.
 */
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { customersWithPhone, DESK_PEOPLE } from './desk-customers.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const READS = ['table:@customers:read', 'table:@customers:read_pii', 'table:@customer_emails:read', 'table:@ticket_notes:read'];
const AGENT = { ...STAFF_ROLE, screensOnly: true, permissions: ['app:@:staff', ...STAFF_ROLE.permissions, ...READS] };
const DESK_ADMIN = { ...STAFF_ROLE, key: 'desk-admin', name: 'Desk admin', screensOnly: true, permissions: ['app:@:staff', ...STAFF_ROLE.permissions, ...READS, 'privacy:@:people'] };
for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's customer and the privacy routes [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const time = (ms: number): string => (dialect === 'mysql' ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : new Date(ms).toISOString());
    const url = (path: string): string => `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/${path}`;
    const data = <T = Record<string, unknown>>(reply: { body: string }): T => (JSON.parse(reply.body) as { data: T }).data;

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: customersWithPhone(), roles: [AGENT, DESK_ADMIN], extra: { people: DESK_PEOPLE } }), { people: { ana: ['agent'], nia: ['desk-admin'] } });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      const team = await insert('teams', { name: 'Kettles' });
      for (const name of ['ana', 'nia']) {
        const agent = await insert('agents', { user_id: s.ids[name], name, active: 1 });
        await insert('team_members', { team_id: String(team), agent_id: String(agent) });
      }
      await insert('customers', { name: 'Bram de Vries', email: 'bram@example.net', created_at: time(Date.now() - 90 * MIN) });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it("tells the desk's screens who holds the privacy action here", async () => {
      expect(data<{ rights: Record<string, boolean> }>(await s.get('nia', url('me'))).rights.privacy).toBe(true);
      expect(data<{ rights: Record<string, boolean> }>(await s.get('ana', url('me'))).rights.privacy).toBe(false);
    });

    it('opens the privacy routes the screens ask to that person alone, and no other privacy route', async () => {
      const preview = await s.send('nia', 'POST', '/api/v1/privacy/erase/preview', { address: 'bram@example.net' });
      expect(preview.statusCode, preview.body).toBe(200);
      expect(said(await s.get('nia', '/api/v1/privacy/exports'))).toBe('ok');
      expect(said(await s.send('ana', 'POST', '/api/v1/privacy/erase/preview', { address: 'bram@example.net' }))).toBe('403 APP_SCREENS_ONLY');
      // Looking an address up across the workspace stays the dashboard's.
      expect(said(await s.send('nia', 'POST', '/api/v1/privacy/find', { address: 'bram@example.net' }))).toBe('403 APP_SCREENS_ONLY');
      // A staff account's address is never theirs to look up.
      expect(said(await s.send('nia', 'POST', '/api/v1/privacy/erase/preview', { address: 'ana@helpdesk.test' }))).toBe('403 STAFF_ADDRESS');
    });
  });
}
