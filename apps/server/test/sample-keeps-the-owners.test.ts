// SPDX-License-Identifier: MIT
/**
 * WHAT AN OWNER TYPES WHILE THEY REHEARSE IS THEIRS, on the whole server and
 * each engine: a studio set up by hand, partly while the rehearsal of its
 * payments is on, loses nothing of it when the sample data is removed. What
 * goes is the rehearsal's own: an order a test payment was taken on, its
 * lines and that payment. A record typed in those hours that nothing shows
 * to be a rehearsal's is named by the removal and stays; and so are the rows
 * an earlier version had entered as sample data.
 */
import { appTablesRepo, paymentAttemptsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: true });
const text = (ref: string) => ({ ref, type: 'text', maxLength: 80, nullable: true });

const MANIFEST = {
  kind: 'app',
  manifestVersion: 1,
  key: 'studio',
  name: 'Studio',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'A studio.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.6' },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'settings', keyField: 'name', columns: [id, text('name')] },
      { ref: 'locations', keyField: 'name', columns: [id, text('name')] },
      { ref: 'prices', keyField: 'name', columns: [id, text('name'), fk('location_id', 'locations'), { ref: 'amount', type: 'money', default: 0 }] },
      { ref: 'members', keyField: 'name', columns: [id, text('name'), text('email'), fk('location_id', 'locations')] },
      {
        ref: 'orders',
        keyField: 'number',
        columns: [
          id,
          text('number'),
          text('email'),
          fk('member_id', 'members'),
          fk('address_id', 'addresses'),
          { ref: 'total', type: 'money', default: 0 },
          { ref: 'paid', type: 'money', nullable: true, rules: { rollup: { from: 'order_payments', via: 'order_id', sum: 'amount', balance: { column: 'balance', of: 'total' } } } },
          { ref: 'balance', type: 'money', nullable: true },
          { ref: 'status', type: 'enum', enum: ['paying', 'placed'], default: 'paying' },
        ],
      },
      { ref: 'team', keyField: 'name', columns: [id, text('name'), fk('member_id', 'members')] },
      { ref: 'posts', keyField: 'name', columns: [id, text('name'), fk('member_id', 'members'), fk('team_id', 'team'), fk('answers_id', 'posts')] },
      { ref: 'addresses', keyField: 'name', columns: [id, text('name'), fk('member_id', 'members')] },
      { ref: 'order_lines', keyField: 'name', columns: [id, fk('order_id', 'orders'), fk('price_id', 'prices'), text('name')] },
      {
        ref: 'order_payments',
        columns: [
          id,
          fk('order_id', 'orders'),
          { ref: 'amount', type: 'money', default: 0 },
          { ref: 'paid_on', type: 'date', nullable: true },
          { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' },
          { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true },
        ],
      },
    ],
  },
  people: [{ table: 'members', kind: 'people', email: 'email', name: 'name' }],
  sampleData: { file: 'seeds/studio.sample.json' },
  payments: {
    payables: [
      {
        table: 'orders',
        label: 'number',
        amount: { column: 'total' },
        currency: { fixed: 'EUR' },
        due: { column: 'balance' },
        payments: { kind: 'table', table: 'order_payments', link: 'order_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref' },
        status: { column: 'status', paid: 'placed', from: ['paying'] },
        customerEmail: 'email',
        payableWhen: [{ column: 'status', eq: 'paying' }],
        returnTo: '/orders',
        receipt: 'app',
      },
    ],
  },
  pages: [{ ref: 'studio-orders', template: 'page-crud', title: { key: 'p', fallback: 'Orders' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
};

const BUNDLE = {
  format: 'adminium.sample/1',
  app: 'studio',
  tables: [
    { ref: 'locations', rows: [{ '@label': 'north', name: 'Sample north' }, { '@label': 'south', name: 'Sample south' }] },
    { ref: 'members', rows: [{ '@label': 'mia', name: 'Sample Mia', email: 'mia@example.com', location_id: { '@ref': 'north' } }] },
  ],
};

interface Plan {
  kept: { title: string | null }[];
  changed: { title: string | null; ref: string }[];
  tried: { title: string; ref: string }[];
}

describe.each(LEGS)('what an owner types while they rehearse — %s', (dialect, available) => {
  let s: WholeServer | undefined;
  afterEach(async () => {
    await s?.close();
    s = undefined;
  });
  const real = (ref: string) => s!.t(ref).slice(s!.t(ref).lastIndexOf('.') + 1);
  const all = (ref: string) => s!.rows(`SELECT * FROM ${real(ref)} ORDER BY id`);
  const names = async (ref: string, column = 'name') => (await all(ref)).map((row) => row[column]);
  const made = async (ref: string, values: Record<string, unknown>): Promise<number> => {
    const reply = await s!.make('owner', ref, values);
    expect(said(reply), reply.body).toBe('ok');
    return Number((reply.json() as { data: { id: unknown } }).data.id);
  };
  const changed = async (ref: string, key: unknown, values: Record<string, unknown>) => expect(said(await s!.change('owner', ref, key as number, values))).toBe('ok');
  const rehearse = async (on: boolean) => expect(said(await s!.send('owner', 'PUT', '/api/v1/payments/rehearsal', { on }))).toBe('ok');
  const plan = async () => (await s!.send('owner', 'POST', '/api/v1/apps/studio/sample-data/remove-plan')).json() as Plan;
  const remove = async (keepChanged = true) => {
    const reply = await s!.send('owner', 'POST', '/api/v1/apps/studio/sample-data/remove', { keepChanged });
    expect(reply.statusCode, reply.body).toBe(200);
  };
  const open = async () => {
    s = await wholeServer(dialect, MANIFEST, { files: { 'seeds/studio.sample.json': JSON.stringify(BUNDLE) } });
    expect((await s.send('owner', 'POST', '/api/v1/apps/studio/sample-data')).statusCode).toBeLessThan(300);
    await s.jobs();
    expect(await names('locations')).toEqual(['Sample north', 'Sample south']);
  };
  /** A test payment for an order, taken and written down as the pay page's would be. */
  const paidInTest = async (order: number, amount: string) => {
    const attempts = paymentAttemptsRepo(s!.meta);
    const payable = { kind: 'profile' as const, connectionId: s!.connectionId, tableName: s!.t('orders'), rowKey: String(order) };
    const attempt = (await attempts.create({ provider: 'demo', mode: 'test', accountId: 'demo', payable, payableLabel: 'R', amount, currency: 'EUR', linkId: null, nonce: `nonce-${dialect}-${String(order)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(attempt.id, 'open', { providerRef: `demo_${String(order)}` });
    await attempts.move(attempt.id, 'succeeded', { takenAmount: amount, takenCurrency: 'EUR', paymentRef: `demo_pi_${String(order)}`, paidWith: { method: 'card', label: 'Demo', delayed: false } });
    return attempt;
  };

  it.runIf(available)('stays when the sample goes, and what the rehearsal made goes', async () => {
    await open();
    // Set up by hand before anybody rehearses.
    const harbour = await made('locations', { name: 'Harbour' });
    const single = await made('prices', { name: 'Single class', location_id: harbour, amount: '15.00' });
    const ruth = await made('members', { name: 'Ruth', email: 'ruth@okafor-studio.de', location_id: harbour });

    await rehearse(true);
    // The rest of it while the rehearsal is on, the settings among it.
    const settings = await made('settings', { name: 'Our studio' });
    const loft = await made('locations', { name: 'Loft' });
    const pack = await made('prices', { name: 'Ten classes', location_id: loft, amount: '120.00' });
    await made('members', { name: 'Omar', email: 'omar@okafor-studio.de', location_id: loft });
    await changed('settings', settings, { name: 'Our studio, renamed' });
    await changed('locations', harbour, { name: 'Harbour hall' });
    await changed('members', ruth, { name: 'Ruth Okafor' });
    const south = (await all('locations')).find((row) => row['name'] === 'Sample south')!['id'];
    await changed('locations', south, { name: 'South, now ours' });
    // A sale at the counter, paid in cash: a real one, for all anybody can tell.
    const sale = await made('orders', { number: 'S-1', member_id: ruth, total: '15.00', balance: '15.00' });
    await made('order_lines', { order_id: sale, price_id: single, name: 'Single' });
    await made('order_payments', { order_id: sale, amount: '15.00', method: 'cash' });
    // …and one paid with a test payment: the rehearsal's.
    const tried = await made('orders', { number: 'R-1', member_id: ruth, email: 'ruth@okafor-studio.de', total: '120.00', balance: '120.00' });
    await made('order_lines', { order_id: tried, price_id: pack, name: 'Ten, tried' });
    await paidInTest(tried, '120.00');
    await s!.jobs();
    await rehearse(false);

    const listed = await plan();
    const said_ = [...listed.kept, ...listed.changed].map((row) => row.title);
    expect(said_).toContain('S-1');
    expect(said_).toContain('South, now ours');
    expect(said_).not.toContain('R-1');
    // What goes of the trying out is said by name.
    expect(listed.tried.map((row) => row.title).sort()).toEqual(['R-1', 'Ten, tried']);
    // The owner's own rows are no sample data at all, so the removal has nothing to say of them.
    for (const one of ['Our studio, renamed', 'Loft', 'Ten classes', 'Omar', 'Harbour hall']) expect(said_).not.toContain(one);

    await remove();
    expect(await names('settings')).toEqual(['Our studio, renamed']);
    expect((await names('locations')).sort()).toEqual(['Harbour hall', 'Loft', 'South, now ours']);
    expect((await names('prices')).sort()).toEqual(['Single class', 'Ten classes']);
    expect((await names('members')).sort()).toEqual(['Omar', 'Ruth Okafor']);
    expect(await names('orders', 'number')).toEqual(['S-1']);
    expect(await names('order_lines')).toEqual(['Single']);
    expect((await all('order_payments')).map((row) => [row['order_id'], Number(row['amount']), row['method']])).toEqual([[sale, 15, 'cash']]);
  }, 180_000);

  it.runIf(available)('stays as well where an earlier version had entered it as sample data', async () => {
    await open();
    await rehearse(true);
    const settings = await made('settings', { name: 'Our studio' });
    const loft = await made('locations', { name: 'Loft' });
    const order = await made('orders', { number: 'R-2', total: '9.00', balance: '9.00' });
    await paidInTest(order, '9.00');
    // One a customer screen made, one the log no longer tells of, and one a person typed and never paid.
    const [door, lost] = [await made('orders', { number: 'R-3', total: '9.00', balance: '9.00' }), await made('orders', { number: 'R-4', total: '9.00', balance: '9.00' })];
    await made('orders', { number: 'R-5', total: '9.00', balance: '9.00' });
    const logged = (key: number) => s!.meta.db.updateTable('adminium_audit_log').where('entityTable', '=', s!.t('orders')).where('entityId', '=', String(key));
    await logged(door).set({ actorKind: 'api-key', action: 'public.record.create' }).execute();
    await logged(lost).set({ entityId: 'gone' }).execute();
    await rehearse(false);
    // As it was kept before: every row typed was on the list, and noted without a word on who wrote it.
    const ledger = (await appTablesRepo(s!.meta).forConnection(s!.connectionId)).find((record) => record.role === 'sample-ledger')!.tableName;
    const { db } = await s!.manager.data(s!.connectionId);
    const { noteRehearsalRow } = await import('../src/payments/rehearsal-state.js');
    const { listRuleMadeRow } = await import('../src/apps/sample-ledger.js');
    const { loadSnapshotView } = await import('../src/data-io/snapshot-view.js');
    const view = await loadSnapshotView(s!.meta, s!.connectionId);
    for (const [ref, key] of [['settings', settings], ['locations', loft]] as const) {
      await listRuleMadeRow(s!.meta, { connectionId: s!.connectionId, db: db as never, dialect, table: view.table(s!.t(ref)) }, { id: key }, [{ ledger, owner: 'studio' }], Date.now());
      await noteRehearsalRow(s!.meta, s!.connectionId, s!.t(ref), { id: key }, s!.ids['owner']!);
    }
    await s!.meta.db.updateTable('adminium_payment_settings').set({ value: JSON.stringify({ userId: s!.ids['owner'], at: Date.now() }) as never }).where('name', 'like', 'rehearsal-row:%').execute();
    expect((await sql<{ n: number }>`SELECT COUNT(*) AS n FROM ${sql.table(ledger)} WHERE label IS NULL`.execute(db as never)).rows.map((row) => Number(row.n))).toEqual([6]);

    expect((await plan()).changed.map((row) => row.title).sort()).toEqual(['Loft', 'Our studio', 'R-4', 'R-5']);
    await remove();
    expect(await names('settings')).toEqual(['Our studio']);
    expect(await names('locations')).toEqual(['Loft']);
    expect(await names('orders', 'number')).toEqual(['R-4', 'R-5']);
  }, 180_000);

  it.runIf(available)('stays where it only names the person who tried the checkout, and what a real account wrote stays too', async () => {
    await open();
    const real = await made('members', { name: 'Nina, a member', email: 'nina@okafor-studio.de' });
    await rehearse(true);
    const { stampRehearsalRow } = await import('../src/payments/rehearsal.js');
    const { loadSnapshotView } = await import('../src/data-io/snapshot-view.js');
    const ledger = (await appTablesRepo(s!.meta).forConnection(s!.connectionId)).find((record) => record.role === 'sample-ledger')!.tableName;
    const { db } = await s!.manager.data(s!.connectionId);
    const view = await loadSnapshotView(s!.meta, s!.connectionId);
    /** A row a customer screen made for the person rehearsing: listed, noted and logged as the public door does. */
    const atTheDoor = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      await rehearse(false);
      const key = await made(ref, values);
      await rehearse(true);
      await stampRehearsalRow({ meta: s!.meta, ledgerFor: async () => ledger }, { connectionId: s!.connectionId, db: db as never, dialect, table: view.table(s!.t(ref)) }, { id: key }, 'studio', Date.now(), s!.ids['owner']!);
      await s!.meta.db.updateTable('adminium_audit_log').set({ actorKind: 'api-key', action: 'public.record.create' }).where('entityTable', '=', s!.t(ref)).where('entityId', '=', String(key)).execute();
      return key;
    };
    // The owner joins as a customer would and pays in test mode…
    const me = await atTheDoor('members', { name: 'Ada, trying', email: 'ada@okafor-studio.de' });
    const home = await atTheDoor('addresses', { name: 'Mill lane 4', member_id: me });
    await paidInTest(await atTheDoor('orders', { number: 'T-1', member_id: me, address_id: home, total: '9.00', balance: '9.00' }), '9.00');
    const hello = await atTheDoor('posts', { name: 'Trying to write', member_id: me });
    // …then goes on setting up: their own entry in the team, and the welcome.
    const host = await made('team', { name: 'Ada', member_id: me });
    await made('posts', { name: 'Welcome', team_id: host });
    // Somebody with a real account wrote in the same browser: one thing by itself, one in the trial's own post, and one order.
    await atTheDoor('posts', { name: 'My first week', member_id: real });
    await atTheDoor('posts', { name: 'An answer', member_id: real, answers_id: hello });
    // …which the person trying it out answered: that names the real account's post, and takes it nowhere.
    const theirs = await atTheDoor('posts', { name: 'A question', member_id: real });
    await atTheDoor('posts', { name: 'Trying to answer', member_id: me, answers_id: theirs });
    const depot = await atTheDoor('addresses', { name: 'Depot 9', member_id: real });
    await atTheDoor('orders', { number: 'T-2', member_id: real, address_id: depot, total: '9.00', balance: '9.00' });
    await s!.jobs();
    await rehearse(false);

    const listed = await plan();
    expect(listed.changed.map((row) => row.title).sort()).toEqual(['A question', 'Ada', 'My first week', 'Welcome']);
    // The team's entry keeps the person it names, so they are not said to go.
    expect(listed.tried.map((row) => row.title).sort()).toEqual(['An answer', 'Depot 9', 'Mill lane 4', 'T-1', 'T-2', 'Trying to answer', 'Trying to write']);
    await remove();
    expect(await names('team')).toEqual(['Ada']);
    expect((await names('posts')).sort()).toEqual(['A question', 'My first week', 'Welcome']);
    expect((await names('members')).sort()).toEqual(['Ada, trying', 'Nina, a member']);
    expect(await names('orders', 'number')).toEqual([]);
    expect(await names('addresses')).toEqual([]);
  }, 180_000);
});
