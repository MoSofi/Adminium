// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S CUSTOMER LIST, on SQLite, Postgres and MySQL, through the desk
 * door: the most recent real contact first (a customer's or an agent's
 * message, never a system line), nobody spoken with yet last by name, an
 * erased customer never; found by name, by a second address or by phone; and
 * each line's open tickets counted as far as the reader reaches.
 */
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { customersWithPhone } from './desk-customers.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const READS = ['table:@customers:read', 'table:@customer_emails:read'];
/** An agent held to the Kettles team's tickets (the first team made, so its key is 1). */
const AGENT = { ...STAFF_ROLE, permissions: [...STAFF_ROLE.permissions, ...READS], limits: { tickets: { rows: { read: { reach: 'all', while: { column: 'team_id', in: ['1'] } } } } } };
/** A lead: every ticket, and the customers' personal columns and second addresses whole. */
const LEAD = { ...STAFF_ROLE, key: 'lead', name: 'Lead', permissions: [...STAFF_ROLE.permissions, ...READS, 'table:@customers:read_pii', 'table:@customer_emails:read_pii'] };
/** Somebody on the desk who may not read the customers table. */
const NO_CUSTOMERS = { ...STAFF_ROLE, key: 'outsider', name: 'Outsider' };
/** A reader of the customers, whole, who may not read their second addresses. */
const NO_EMAILS = { ...STAFF_ROLE, key: 'nomails', name: 'No second addresses', permissions: [...STAFF_ROLE.permissions, 'table:@customers:read', 'table:@customers:read_pii'] };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's customer list [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let kettles = 0;
    let lamps = 0;
    const ids: Record<string, number> = {};
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const time = (ms: number): string => (dialect === 'mysql' ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : new Date(ms).toISOString());
    const url = (path: string): string => `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/${path}`;
    type Line = { id: string; name: string | null; address: string | null; lastContactAt: string | null; open: number };
    const page = async (who: string, query = ''): Promise<{ total: number; lines: Line[] }> => {
      const reply = await s.get(who, url(`customers${query}`));
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { total: number; lines: Line[] } }).data;
    };
    const names = (lines: Line[]) => lines.map((line) => line.name);
    let serial = 0;
    async function ticket(customer: string, team: number, state: string, messages: { side: string; at: number }[], over: Record<string, unknown> = {}): Promise<number> {
      serial += 1;
      const id = await insert('tickets', { code: `C-${String(100 + serial)}`, subject: 'Kettle', state, priority: 'normal', team_id: String(team), customer_id: String(ids[customer]), thread_version: 1, epoch: 0, address_state: 'confirmed', created_at: time(Date.now() - 60 * MIN), ...over });
      for (const message of messages) await insert('ticket_messages', { ticket_id: String(id), side: message.side, body: 'Hello', source: 'email', created_at: time(message.at) });
      return id;
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: customersWithPhone(), roles: [AGENT, LEAD, NO_CUSTOMERS, NO_EMAILS] }), { people: { ana: ['agent'], lou: ['lead'], olly: ['outsider'], olly2: ['nomails'] } });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      kettles = await insert('teams', { name: 'Kettles' });
      expect(kettles).toBe(1);
      lamps = await insert('teams', { name: 'Lamps' });
      const ana = await insert('agents', { user_id: s.ids['ana'], name: 'Ana', active: 1 });
      await insert('team_members', { team_id: String(kettles), agent_id: String(ana) });
      const now = Date.now();
      ids['amira'] = await insert('customers', { name: 'Amira Haddad', email: 'amira@example.org', phone: '+44 20 7946 0018', created_at: time(now - 90 * MIN) });
      ids['bram'] = await insert('customers', { name: 'Bram de Vries', email: 'bram@example.net', created_at: time(now - 90 * MIN) });
      ids['carla'] = await insert('customers', { name: 'Carla Diaz', email: 'carla@example.com', created_at: time(now - 90 * MIN) });
      ids['dana'] = await insert('customers', { name: 'Erased person', email: null, erased_at: time(now - 10 * MIN), created_at: time(now - 90 * MIN) });
      ids['abel'] = await insert('customers', { name: 'Abel Quist', email: 'abel@example.org', created_at: time(now - 90 * MIN) });
      await insert('customer_emails', { customer_id: String(ids['bram']), address: 'b.devries@work.example', address_key: 'b.devries@work.example', state: 'confirmed' });
      // Amira: an agent's reply 20 minutes ago, and a system line since that is no contact; two open tickets, one the Lamps team's.
      await ticket('amira', kettles, 'waiting', [
        { side: 'customer', at: now - 40 * MIN },
        { side: 'agent', at: now - 20 * MIN },
        { side: 'system', at: now - 1 * MIN },
      ]);
      await ticket('amira', lamps, 'open', [{ side: 'customer', at: now - 30 * MIN }]);
      // Bram: wrote 5 minutes ago; one solved, one merged away (its messages moved, it counts for nothing).
      await ticket('bram', kettles, 'solved', [{ side: 'customer', at: now - 5 * MIN }]);
      await ticket('bram', kettles, 'open', [], { merged_into: '1' });
      // Carla: a ticket marked as spam, open but out of every count, and no message.
      await ticket('carla', kettles, 'new', [], { spam_at: time(now - 2 * MIN) });
      // Dana was erased: her ticket stays and she is listed nowhere.
      await ticket('dana', kettles, 'open', [{ side: 'customer', at: now - 3 * MIN }]);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('lists the most recent real contact first, nobody spoken with last by name, an erased customer never', async () => {
      const all = await page('lou');
      expect(names(all.lines)).toEqual(['Bram de Vries', 'Amira Haddad', 'Abel Quist', 'Carla Diaz']);
      expect(all.total).toBe(4);
      const amira = all.lines.find((line) => line.name === 'Amira Haddad')!;
      // The agent's reply, not the system line after it.
      expect(Date.parse(amira.lastContactAt!)).toBeLessThan(Date.now() - 15 * MIN);
      expect(amira.address).toBe('amira@example.org');
      expect(all.lines.find((line) => line.name === 'Abel Quist')!.lastContactAt).toBeNull();
      // Somebody who may not read the personal columns is not told the address.
      expect((await page('ana')).lines.find((line) => line.id === amira.id)!.address).not.toBe('amira@example.org');
    });

    it('counts the open tickets the reader reaches, never a merged one or one marked as spam', async () => {
      const open = (lines: Line[]) => Object.fromEntries(lines.map((line) => [line.name, line.open]));
      expect(open((await page('lou')).lines)).toEqual({ 'Bram de Vries': 0, 'Amira Haddad': 2, 'Abel Quist': 0, 'Carla Diaz': 0 });
      // The Lamps team's ticket is not Ana's to count.
      expect(open((await page('ana')).lines)['Amira Haddad']).toBe(1);
    });

    it('finds a customer by name, by an address beside the main one, or by phone', async () => {
      expect(names((await page('lou', '?q=haddad')).lines)).toEqual(['Amira Haddad']);
      expect(names((await page('lou', '?q=work.example')).lines)).toEqual(['Bram de Vries']);
      expect(names((await page('lou', `?q=${encodeURIComponent('7946 0018')}`)).lines)).toEqual(['Amira Haddad']);
      // A wildcard is a letter like any other.
      expect((await page('lou', '?q=%25')).total).toBe(0);
    });

    it('searches only what the reader sees whole: a masked address finds nobody, and a second address only for a reader of its table', async () => {
      // Ana sees the addresses masked: searching by them would tell what they hold.
      expect((await page('ana', '?q=amira%40example')).total).toBe(0);
      expect((await page('ana', '?q=work.example')).total).toBe(0);
      // Somebody who may not read the second addresses is never found anything by them, whole or not.
      expect((await page('olly2', '?q=work.example')).total).toBe(0);
      expect(names((await page('olly2', '?q=bram%40example')).lines)).toEqual(['Bram de Vries']);
    });

    it('pages, and keeps the whole count', async () => {
      const first = await page('lou', '?limit=2');
      const second = await page('lou', '?limit=2&offset=2');
      expect(first.total).toBe(4);
      expect([...names(first.lines), ...names(second.lines)]).toEqual(['Bram de Vries', 'Amira Haddad', 'Abel Quist', 'Carla Diaz']);
      expect(said(await s.get('lou', url('customers?limit=51')))).toBe('422 VALIDATION_FAILED');
    });

    it('is refused to somebody who may not read the customers table', async () => {
      expect(said(await s.get('olly', url('customers')))).toBe('403 FORBIDDEN');
    });

    it('takes the latest contact only from a ticket the reader reaches', async () => {
      const before = (await page('ana')).lines.find((line) => line.name === 'Amira Haddad')!;
      // A newer word from Amira on the Lamps team's ticket: the lead reads it, Ana does not reach it.
      await ticket('amira', lamps, 'open', [{ side: 'customer', at: Date.now() - MIN }]);
      const lead = (await page('lou')).lines.find((line) => line.name === 'Amira Haddad')!;
      expect(Date.parse(lead.lastContactAt!)).toBeGreaterThan(Date.parse(before.lastContactAt!));
      expect((await page('ana')).lines.find((line) => line.name === 'Amira Haddad')!.lastContactAt).toBe(before.lastContactAt);
    });
  });
}
