// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A table that records the legal texts an order was placed under
 * (`rules.legalVersion`) has a before hook every write runs through. What the
 * writer saw travels beside the values (the state a screen loaded, the
 * columns a form showed); the hook must not lose it on the way, on any
 * engine:
 *
 *  - the desk's undo (packed back to paid), which is made only by a change
 *    that names the state it takes the row back from, goes through;
 *  - a stale screen's move, naming a state the row has left, is refused, and
 *    the row stays where it is;
 *  - a change naming a plain column as it was seen is refused once that
 *    column holds another value (`ROW_CHANGED`), judged in the statement;
 *  - through the data routes: the records page's undo, naming the state its
 *    form loaded, is made; a stale one is refused.
 */
import { documentSequencesRepo, rolesRepo, usersRepo, type MetaDb } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ResolvedTable, SnapshotView } from '../src/crud/identifiers.js';
import type { Row } from '../src/crud/mask.js';
import { withSeenState } from '../src/crud/seen-state.js';
import { attachSeen } from '../src/crud/states.js';
import { NO_RECORD_HOOKS, createWriteService, type WriteContext } from '../src/crud/write-service.js';
import { withLegalVersions } from '../src/legal/order-version.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { LEGS, installInvoicing, invoicingManifest, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic } from './public-lane.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function manifest(): Record<string, unknown> {
  const tables = [
    { ref: 'settings', columns: [id, { ref: 'name', type: 'text', maxLength: 120, nullable: true }] },
    {
      ref: 'orders',
      columns: [
        id,
        { ref: 'email', type: 'text', maxLength: 254, nullable: true },
        { ref: 'note', type: 'text', maxLength: 120, nullable: true },
        { ref: 'status', type: 'enum', enum: ['placed', 'paid', 'packed', 'shipped'], default: 'placed' },
        { ref: 'legal_version', type: 'text', maxLength: 36, nullable: true, rules: { legalVersion: { acceptedAt: 'terms_accepted_at' } } },
        { ref: 'terms_accepted_at', type: 'timestamptz', nullable: true },
      ],
      states: {
        column: 'status',
        initial: 'placed',
        moves: {
          placed: ['paid'],
          paid: ['packed'],
          packed: ['shipped', { to: 'paid', undo: true }],
        },
      },
    },
  ];
  const base = invoicingManifest(tables);
  return {
    ...base,
    compatibility: { minAdminiumVersion: '0.3.86' },
    pages: [{ ref: 'studio-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`what the writer saw, through the legal-version hook, on ${dialect}`, () => {
    let h: InvoicingHarness;
    let meta: MetaDb;
    let view: SnapshotView;
    let writes: ReturnType<typeof createWriteService>;
    const desk: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: 'usr_desk', label: 'Desk' }, request: null };

    const table = (ref: string): ResolvedTable => view.table(view.model.tables.find((t) => t.name === h.real(ref))!.id);
    const target = async (ref: string) => {
      const { db, dialect: d } = await h.manager.data(h.connectionId);
      return { connectionId: h.connectionId, view, table: table(ref), db, dialect: d, timezone: 'Europe/London' };
    };
    const create = async (values: Row): Promise<Row> => writes.create({ target: await target('orders'), values, context: desk, announce: async () => {} });
    const update = async (rowId: unknown, values: Row): Promise<Row> => {
      const outcome = await writes.update({ target: await target('orders'), pk: { id: rowId }, values, context: desk, announce: async () => {} });
      return outcome.after!;
    };
    /** A move as a screen makes it, naming the state it saw. */
    const move = (rowId: unknown, to: string, saw: string) => update(rowId, withSeenState(table('orders'), { status: to }, saw));
    const refusal = (run: Promise<unknown>) =>
      run.then(
        () => 'ok',
        (error: { code?: string; details?: Record<string, unknown> }) => ({ code: error.code, details: error.details }),
      );
    const row = async (rowId: unknown) => (await h.rows(`SELECT * FROM ${h.real('orders')} WHERE id = ${String(rowId)}`))[0]!;
    const packed = async (email: string) => {
      const order = await create({ email });
      await move(order['id'], 'paid', 'placed');
      await move(order['id'], 'packed', 'paid');
      return order['id'];
    };

    beforeAll(async () => {
      h = await installInvoicing(dialect, manifest(), undefined, {}, { database: 'legal_seen' });
      meta = h.meta;
      view = (await createPublicViews(meta).viewFor(h.connectionId))!;
      // The hooks the server runs for such a table: the order-version judge around the project's (none here).
      writes = createWriteService({ sequences: documentSequencesRepo(meta), hooks: () => withLegalVersions(NO_RECORD_HOOKS, { meta }) });
    }, 180_000);

    afterAll(async () => {
      await h?.close();
    });

    it('takes a packed order back to paid when the change names the state it saw', async () => {
      const order = await packed('ada@shop.dev');
      const back = await move(order, 'paid', 'packed');
      expect(back['status']).toBe('paid');
      expect((await row(order))['status']).toBe('paid');
    });

    it("refuses a stale screen's move, naming a state the row has left", async () => {
      const order = await packed('ben@shop.dev');
      // A screen still showing the order paid: shipping it from there is refused, naming both.
      expect(await refusal(move(order, 'shipped', 'paid'))).toMatchObject({ code: 'STATE_MOVE_REFUSED', details: { from: 'packed', to: 'shipped', named: 'paid' } });
      // An undo that names nothing is refused as ever.
      expect(await refusal(update(order, { status: 'paid' }))).toMatchObject({ code: 'STATE_MOVE_REFUSED', details: { undo: true } });
      expect((await row(order))['status']).toBe('packed');
    });

    it('refuses a change judged on a column someone changed meanwhile', async () => {
      const order = await packed('cal@shop.dev');
      await update(order, { note: 'ring twice' });
      // A form that loaded the note before it changed: refused in the statement, nothing written.
      expect(await refusal(update(order, attachSeen({ email: 'cal@elsewhere.dev' }, { note: null })))).toMatchObject({ code: 'ROW_CHANGED' });
      expect(await row(order)).toMatchObject({ email: 'cal@shop.dev', note: 'ring twice' });
      // One that saw it as it is: made.
      expect((await update(order, attachSeen({ email: 'cal@elsewhere.dev' }, { note: 'ring twice' })))['email']).toBe('cal@elsewhere.dev');
    });

    it("through the data routes: the records page's undo is made, a stale one refused", async () => {
      const served = await servePublic(h, null);
      try {
        const clerk = await usersRepo(meta).create({ email: 'clerk@shop.dev', name: 'Clerk', passwordHash: await adminPasswordHash() });
        await rolesRepo(meta).assignToUser(clerk.id, (await rolesRepo(meta).findBySlug('super-admin'))!.id);
        const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'clerk@shop.dev', password: ADMIN_PASSWORD } });
        const cookie = sessionCookie(login.headers['set-cookie']);
        const url = (rowId: unknown) => `/api/v1/data/${h.connectionId}/${encodeURIComponent(table('orders').id)}/${String(rowId)}`;
        const patch = (rowId: unknown, payload: Record<string, unknown>) => served.composed.app.inject({ method: 'PATCH', url: url(rowId), headers: { cookie }, payload });

        const order = await packed('dee@shop.dev');
        const stale = await patch(order, { values: { status: 'shipped' }, from: 'paid' });
        expect(stale.statusCode, stale.body).toBe(409);
        expect(stale.json()).toMatchObject({ error: { code: 'STATE_MOVE_REFUSED', details: { from: 'packed', named: 'paid' } } });
        const undone = await patch(order, { values: { status: 'paid' }, from: 'packed' });
        expect(undone.statusCode, undone.body).toBe(200);
        expect((await row(order))['status']).toBe('paid');
      } finally {
        await served.close();
      }
    });
  });
}
