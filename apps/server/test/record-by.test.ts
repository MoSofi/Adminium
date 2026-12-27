// SPDX-License-Identifier: MIT
/**
 * WHO RECORDS A PAYMENT BY HAND (`payments.payables[].recordBy`), on SQLite,
 * Postgres and MySQL, asked as each role itself at every door.
 *
 * A shop whose packers may change an order (they move it along) and whose
 * clerks may write the payments table, but whose payments are the manager's
 * to record: the Payment panel, a new row, a changed or deleted one, many at
 * once, a parent saved with its lines and an API key are refused to the
 * others, before anything is written. A payable that says nothing leaves it
 * to them, as before.
 */
import { apiKeysRepo, appTablesRepo, payableProfilesRepo, rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.20' }));

import { generateApiKey } from '../src/rbac/api-keys.js';
import { createWriteService, type WriteContext, type WriteTarget } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, nullable: true });
const rows = (table: string, ...actions: string[]) => actions.map((action) => `table:@${table}:${action}`);

function till(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'till',
    name: 'Till',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.till.desc', fallback: 'Till.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.4.20', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'till', label: { 'en-US': 'Till' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'sales', columns: [id, money('total'), money('balance'), { ref: 'status', type: 'enum', enum: ['open', 'paid'], default: 'open' }] },
        {
          ref: 'sale_payments',
          columns: [
            id,
            { ref: 'sale_id', type: 'fk', references: 'sales', nullable: true },
            money('amount'),
            { ref: 'paid_on', type: 'date', nullable: true },
            { ref: 'method', type: 'enum', enum: ['cash', 'card', 'online'], default: 'cash' },
            { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true },
            { ref: 'shelf', type: 'text', maxLength: 40, nullable: true },
          ],
        },
      ],
    },
    roles: [
      { key: 'manager', name: 'Manager', permissions: ['app:@:staff', 'payments:@:refund', ...rows('sales', 'read', 'update', 'create'), ...rows('sale_payments', 'read', 'create', 'update', 'delete'), 'page:@till-sales:view'] },
      { key: 'clerk', name: 'Clerk', permissions: ['app:@:staff', ...rows('sales', 'read', 'update', 'create'), ...rows('sale_payments', 'read', 'create', 'update', 'delete'), 'page:@till-sales:view'] },
      { key: 'packer', name: 'Packer', permissions: ['app:@:staff', ...rows('sales', 'read', 'update'), 'page:@till-sales:view'] },
    ],
    pages: [{ ref: 'till-sales', template: 'page-crud', title: { key: 't.sales', fallback: 'Sales' }, nav: { group: 'till', icon: 'list', order: 1 }, bindings: { rows: 'sales' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
    payments: {
      payables: [
        {
          table: 'sales',
          amount: { column: 'total' },
          currency: { fixed: 'EUR' },
          due: { column: 'balance' },
          payments: { kind: 'table', table: 'sale_payments', link: 'sale_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref' },
          recordBy: { roles: ['manager'] },
        },
      ],
    },
  };
}

const REFUSED = '403 PAYMENT_RECORD_NOT_ALLOWED';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`who records a payment by hand [${dialect}]`, () => {
    let s: WholeServer;
    let key = 100;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const count = async (): Promise<number> => Number(Object.values((await s.rows(`SELECT COUNT(*) AS n FROM ${real('sale_payments')}`))[0]!)[0]);
    const data = (path: string): string => `/api/v1/data/${s.connectionId}/${s.t('sale_payments')}${path}`;
    const panel = async (who: string): Promise<{ mayRecord: boolean }> => (await s.send(who, 'POST', '/api/v1/payments/panel', { connectionId: s.connectionId, table: s.t('sales'), recordId: '1' })).json().data;
    const record = async (who: string) =>
      s.send(who, 'POST', '/api/v1/payments/record-payment', { connectionId: s.connectionId, table: s.t('sales'), recordId: '1', amount: '1.00', way: 'cash', paidOn: new Date().toISOString().slice(0, 10), note: null, approvalCode: null, last4: null, key: `record-by-${dialect}-${who}-${String((key += 1))}` });
    const make = (who: string, values: Record<string, unknown> = {}) => s.make(who, 'sale_payments', { id: (key += 1), sale_id: 1, amount: '1.00', method: 'cash', ...values });
    /** The payable as another version of the app would leave it. */
    const says = async (recordBy: unknown): Promise<void> => {
      const repo = payableProfilesRepo(s.meta);
      const [profile] = await repo.list(s.connectionId);
      const { recordBy: _was, ...mapping } = profile!.mapping!;
      await repo.update(profile!.id, { enabled: true, mapping: { ...mapping, ...(recordBy === undefined ? {} : { recordBy }) } as never });
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, till(), { people: { mia: ['manager'], cleo: ['clerk'], pax: ['packer'] } });
      const [profile] = await payableProfilesRepo(s.meta).list(s.connectionId);
      expect(profile!.mapping).toMatchObject({ recordBy: { roles: ['manager'] } });
      await payableProfilesRepo(s.meta).update(profile!.id, { enabled: true });
      await s.rows(`INSERT INTO ${real('sales')} (id, total, balance, status) VALUES (1, 400.00, 400.00, 'open')`);
      await s.rows(`INSERT INTO ${real('sale_payments')} (sale_id, amount, method) VALUES (1, 10.00, 'cash')`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('the Payment panel offers it to the named role and the Super Admin, and refuses the others before anything is written', async () => {
      for (const who of ['mia', 'owner']) expect((await panel(who)).mayRecord, who).toBe(true);
      for (const who of ['cleo', 'pax']) expect((await panel(who)).mayRecord, who).toBe(false);
      const before = await count();
      for (const who of ['cleo', 'pax']) expect(said(await record(who)), who).toBe(REFUSED);
      expect(await count()).toBe(before);
      expect(said(await record('mia'))).toBe('ok');
      expect(await count()).toBe(before + 1);
    });

    it('a clerk who may write the table makes, changes and deletes none, one at a time or many at once', async () => {
      const before = await count();
      expect(said(await make('cleo'))).toBe(REFUSED);
      for (const values of [{ amount: '99.00' }, { method: 'card' }, { sale_id: null }]) expect(said(await s.change('cleo', 'sale_payments', 1, values)), JSON.stringify(values)).toBe(REFUSED);
      expect(said(await s.send('cleo', 'DELETE', data('/1')))).toBe(REFUSED);
      for (const body of [
        { action: 'update', ids: ['1'], values: { amount: '99.00' } },
        { action: 'delete', ids: ['1'] },
      ]) {
        await s.send('cleo', 'POST', data('/bulk'), body);
      }
      expect(await count()).toBe(before);
      expect(Number((await s.rows(`SELECT amount FROM ${real('sale_payments')} WHERE id = 1`))[0]!['amount'])).toBe(10);
      // What is no part of the payment stays the clerk's, and so does a row that pays no sale until it names one.
      expect(said(await s.change('cleo', 'sale_payments', 1, { shelf: 'B2' }))).toBe('ok');
      expect(said(await make('cleo', { id: 90, sale_id: null }))).toBe('ok');
      expect(said(await s.change('cleo', 'sale_payments', 90, { sale_id: 1 }))).toBe(REFUSED);
      expect(said(await s.send('cleo', 'DELETE', data('/90')))).toBe('ok');
      // The manager's are the manager's.
      expect(said(await make('mia', { id: 91 }))).toBe('ok');
      expect(said(await s.change('mia', 'sale_payments', 91, { amount: '2.00' }))).toBe('ok');
      expect(said(await s.send('mia', 'DELETE', data('/91')))).toBe('ok');
    });

    it('an API key is judged by the role it carries', async () => {
      const withKey = async (role: string) => {
        const made = generateApiKey();
        await apiKeysRepo(s.meta).create({ name: role, prefix: made.prefix, tokenHash: made.tokenHash, roleId: (await rolesRepo(s.meta).findBySlug(`till-${role}`))!.id, createdBy: s.ids['owner']! });
        return s.app.inject({ method: 'POST', url: data(''), headers: { authorization: `Bearer ${made.key}` }, payload: { values: { id: (key += 1), sale_id: 1, amount: '1.00', method: 'cash' } } });
      };
      expect(said(await withKey('clerk'))).toBe(REFUSED);
      expect(said(await withKey('manager'))).toBe('ok');
    });

    it('somebody outside records none; a rule and the payment itself are not asked', async () => {
      const view = (await createPublicViews(s.meta).viewFor(s.connectionId))!;
      const handle = await s.manager.data(s.connectionId);
      const target: WriteTarget = { connectionId: s.connectionId, view, table: view.table(s.t('sale_payments')), db: handle.db, dialect: handle.dialect, timezone: 'UTC' };
      const writes = createWriteService(writeStores(s.meta));
      const by = (context: Partial<WriteContext>) =>
        writes.create({ target, values: { id: (key += 1), sale_id: 1, amount: '1.00', method: 'cash' }, context: { origin: 'dashboard', hops: 0, actor: null, request: null, ...context } as WriteContext, announce: async () => {} }).then(
          () => 'ok',
          (error: { code?: string }) => error.code,
        );
      expect(await by({ origin: 'public', actor: { kind: 'public', id: 'pk_1', label: 'Shop' } as never })).toBe('PAYMENT_RECORD_NOT_ALLOWED');
      expect(await by({ actor: { kind: 'user', id: 'usr_nobody', label: 'Nobody' } })).toBe('PAYMENT_RECORD_NOT_ALLOWED');
      expect(await by({ origin: 'automation', actor: { kind: 'automation', id: 'rule', label: 'Rule' } as never })).toBe('ok');
      expect(await by({ origin: 'payment' })).toBe('ok');
    });

    it('the refund right, and no word at all', async () => {
      await says({ right: 'refund' });
      expect((await panel('mia')).mayRecord).toBe(true);
      expect((await panel('cleo')).mayRecord).toBe(false);
      expect(said(await make('cleo'))).toBe(REFUSED);
      expect(said(await make('mia'))).toBe('ok');
      expect(said(await make('owner'))).toBe('ok');
      await says(undefined);
      for (const who of ['mia', 'cleo', 'pax']) expect((await panel(who)).mayRecord, who).toBe(true);
      expect(said(await make('cleo'))).toBe('ok');
      expect(said(await record('pax'))).toBe('ok');
      await says({ roles: ['manager'] });
    });

    it("an invoice's payments part follows the word on the invoice's own table", async () => {
      const [profile] = await payableProfilesRepo(s.meta).list(s.connectionId);
      await payableProfilesRepo(s.meta).update(profile!.id, { enabled: true, mapping: { kind: 'shape', recordBy: { roles: ['manager'] } } as never });
      for (const [ref, part] of [['sales', 'document'], ['sale_payments', 'payments']] as const) {
        const own = (await appTablesRepo(s.meta).byTable(s.connectionId, real(ref)))[0]!;
        await s.meta.db.updateTable('adminium_app_tables').set({ builtOn: `invoices/invoice@2#${part}` } as never).where('id', '=', own.id).execute();
      }
      expect(said(await make('cleo'))).toBe(REFUSED);
      expect(said(await s.change('cleo', 'sale_payments', 1, { amount: '3.00' }))).toBe(REFUSED);
      expect(said(await s.send('cleo', 'DELETE', data('/1')))).toBe(REFUSED);
      expect(said(await make('mia'))).toBe('ok');
    });
  });
}
