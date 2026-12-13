// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHETHER THE PERSON WAS PROVED, stamped at ordering (`stamp.set.proved`), on
 * SQLite, Postgres and MySQL.
 *
 * An order's `customer_proved` says yes only when the customer its link
 * names is the person the save proved: a customer signed in by the link sent
 * to their address, ordering through an entry that claims the order for
 * them, or staff naming them. A guest's typed details, a rule and an API key
 * prove nobody; nor does a link to nobody. A review's `proved`
 * then reads the column, so an order's own link reviews only a proved one.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { ColumnStamp, TableRules } from '../src/crud/column-rules.js';
import { decideRow, type DecideContext } from '../src/crud/decide.js';
import type { WriteContext } from '../src/crud/write-service.js';
import { LEGS, installInvoicing, invoicingManifest, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.4' }));

const PROVED: ColumnStamp = { column: 'customer_proved', set: { proved: 'customer_id' }, on: 'create', logicalType: 'boolean' };

describe('what the stamp writes, writer by writer', () => {
  const base = (origin: WriteContext['origin'], actor: DecideContext['actor'], extra: Partial<DecideContext> = {}): DecideContext => ({
    db: null as never,
    dialect: 'postgres',
    table: { id: 'tbl_orders', columns: new Map() } as never,
    origin,
    actor,
    now: new Date('2026-12-13T10:00:00Z'),
    zone: 'Europe/London',
    ...extra,
  });
  const guestActor = { kind: 'public' as const, id: null, label: 'public:key' };
  const ivy = { kind: 'user' as const, id: 'usr_ivy', label: 'Ivy' };
  const proof = (link: unknown, table = 'tbl_orders', column = 'customer_id') => ({ proved: { table, column, link } });
  const decide = async (context: DecideContext, values: Record<string, unknown>) =>
    (await decideRow({ fills: [], checks: [], stamps: [PROVED] } as unknown as TableRules, 'create', values, null, context))['customer_proved'];

  it('says yes for the very customer the door proved, and for a customer staff name', async () => {
    expect(await decide(base('public', guestActor, proof(7)), { customer_id: 7 })).toBe(true);
    expect(await decide(base('public', guestActor, proof('7')), { customer_id: 7 })).toBe(true);
    expect(await decide(base('dashboard', ivy), { customer_id: 7 })).toBe(true);
  });

  it('says no for anyone else, and for a link to nobody', async () => {
    // A guest: no session, or a session that proved somebody else, on another table or by another column.
    expect(await decide(base('public', guestActor), { customer_id: 7 })).toBe(false);
    expect(await decide(base('public', guestActor, proof(8)), { customer_id: 7 })).toBe(false);
    expect(await decide(base('public', guestActor, proof(7, 'tbl_stays')), { customer_id: 7 })).toBe(false);
    expect(await decide(base('public', guestActor, proof(7, 'tbl_orders', 'payer_id')), { customer_id: 7 })).toBe(false);
    expect(await decide(base('public', guestActor, proof(null)), { customer_id: null })).toBe(false);
    // A rule and an API key prove nobody, whoever they run as. (An import fires no stamp: it keeps what its file says.)
    expect(await decide(base('automation', ivy), { customer_id: 7 })).toBe(false);
    expect(await decide(base('import', ivy), { customer_id: 7 })).toBeUndefined();
    expect(await decide(base('dashboard', { kind: 'api-key', id: 'key_1', label: 'Till' }), { customer_id: 7 })).toBe(false);
    // Staff naming nobody.
    expect(await decide(base('dashboard', ivy), { customer_id: null })).toBe(false);
    expect(await decide(base('dashboard', ivy), { customer_id: '' })).toBe(false);
  });

  it('keeps nothing a writer sends', async () => {
    expect(await decide(base('public', guestActor), { customer_id: 7, customer_proved: true })).toBe(false);
  });
});

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = false) => ({ ref, type: 'text', maxLength: 120, ...(nullable ? { nullable: true } : {}) });

function shop(): Record<string, unknown> {
  const m = invoicingManifest([
    { ref: 'customers', columns: [id, { ...text('email'), unique: true }, text('name')] },
    {
      ref: 'orders',
      columns: [
        id,
        { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true },
        text('note', true),
        { ref: 'customer_proved', type: 'bool', nullable: true, rules: { stamp: { set: { proved: 'customer_id' }, on: 'create' } } },
      ],
    },
  ]);
  return {
    ...m,
    compatibility: { minAdminiumVersion: '0.4.0-rc.4' },
    publicAccess: [
      { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
      { table: 'orders', methods: ['GET', 'POST'], level: 'verified', select: ['id', 'note', 'customer_proved'], writable: ['note'], claimedBy: { table: 'customers', column: 'customer_id' }, humanCheck: true },
    ],
  };
}

describe.each(LEGS)('an order says whether its customer was proved — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let g: ReturnType<typeof guest>;
  let ada = 0;
  const provedOf = async (orderId: unknown) => {
    const [row] = await h.rows(`SELECT customer_proved FROM ${h.real('orders')} WHERE id = ${String(orderId)}`);
    const value = row!['customer_proved'];
    return value === null ? null : value === true || value === 1 || value === '1' || value === 't';
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shop());
    await mailReady(h.meta);
    await h.rows(`INSERT INTO ${h.real('customers')} (email, name) VALUES ('ada@example.com', 'Ada'), ('ben@example.com', 'Ben')`);
    ada = Number((await h.rows(`SELECT id FROM ${h.real('customers')} WHERE email = 'ada@example.com'`))[0]!['id']);
    served = await servePublic(h, (h.reply['publicAccess'] as { keyId: string }).keyId);
    g = guest(served, h, 40_000);
  }, 240_000);
  afterAll(async () => {
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('a customer signed in by their link orders as a proved customer', async () => {
    const session = await g.signIn('ada@example.com');
    // The browser never says it: the column is no writable one.
    const said = await g.request('POST', `/records/${h.real('orders')}_verified`, { payload: { values: { note: 'Gift wrap', customer_proved: true } }, session, proof: 'write' });
    expect(said.statusCode, said.body).toBe(400);
    const made = await g.request('POST', `/records/${h.real('orders')}_verified`, { payload: { values: { note: 'Gift wrap' } }, session, proof: 'write' });
    expect(made.statusCode, made.body).toBe(201);
    const row = (made.json() as { data: { id: unknown } }).data;
    expect(await provedOf(row.id)).toBe(true);
    const [stored] = await h.rows(`SELECT customer_id FROM ${h.real('orders')} WHERE id = ${String(row.id)}`);
    expect(Number(stored!['customer_id'])).toBe(ada);
  });

  it.skipIf(!available)('staff naming a customer prove them; an order for nobody, or from a rule, is not proved', async () => {
    const desk = await writerFor(h);
    const named = await desk.create('orders', { customer_id: ada, note: 'By phone' });
    expect(await provedOf(named['id'])).toBe(true);
    const nobody = await desk.create('orders', { note: 'Walk-in' });
    expect(await provedOf(nobody['id'])).toBe(false);
    const rule: WriteContext = { origin: 'automation', hops: 1, actor: { kind: 'automation', id: 'rul_1', label: 'Copy orders' }, request: null };
    const ruled = await desk.create('orders', { customer_id: ada, note: 'Copied' }, rule);
    expect(await provedOf(ruled['id'])).toBe(false);
  });
});
