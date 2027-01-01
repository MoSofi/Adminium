// SPDX-License-Identifier: MIT
/**
 * REFUNDS AN APP KEEPS AS ROWS OF ITS OWN, on SQLite, Postgres and MySQL.
 *
 * A cashier who may write the refund table but not refund cannot make a row
 * that sends money back; someone who may refund can, and the engine sends the
 * money back for that row, once, with the amount it read once, and stamps the
 * row with the provider's reference and where the refund stands. A refund
 * that cannot be sent (cash taken by hand) is stamped "not sent" and kept for
 * a person; the sweep finds a row nothing queued; nobody else may stamp.
 * Adminium refuses a refund of its own beside those rows, but for a payment
 * the app has no row of: one it refused, or a test payment of a real order.
 *
 * And an automatic refund the service does not give, under both models: it is
 * said to be refunded only once the service took it, else it is owed, with the
 * service's reason, told once.
 */
import { providerError, type ProviderError, type RefundState } from '@adminium/add-on-contracts';
import { notificationSchedulesRepo, notificationsRepo, payableProfilesRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, usersRepo, type PaymentAttempt } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { WriteContext } from '../src/crud/write-context.js';
import { askAppRefund, pickUpAppRefunds } from '../src/payments/app-refunds.js';
import { askAfterDispute } from '../src/payments/owed.js';
import { createRefundMoveWatch, giveAutoRefund, membershipRefund, REFUND_OWED, registerAutoRefundHandler } from '../src/payments/refund-moves.js';
import { createPayableSources } from '../src/payments/payables.js';
import { recordAgain } from '../src/payments/record-again.js';
import { mayRefundPayment, refundedInApp, refundsKeptInApp } from '../src/payments/app-refund-queue.js';
import { disputeEvent, followRecord, requestRefund, settleRefund, type RefundDeps } from '../src/payments/refunds.js';
import { runPaymentWatch } from '../src/payments/watch.js';
import { heardRefundFailed, registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.60' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });

function counter(): Doc {
  const m = invoicingManifest([
    { ref: 'orders', columns: [id, { ref: 'number', type: 'text', maxLength: 40, nullable: true }, money('total'), money('balance'), { ref: 'status', type: 'enum', enum: ['paying', 'placed', 'cancelled'], default: 'placed' }] },
    {
      ref: 'order_payments',
      columns: [id, { ref: 'order_id', type: 'fk', references: 'orders' }, money('amount'), { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, { ref: 'paid_on', type: 'date', nullable: true }, money('refunded_elsewhere')],
    },
    {
      ref: 'order_refunds',
      columns: [id, { ref: 'payment_id', type: 'fk', references: 'order_payments' }, money('amount'), { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'provider_ref', type: 'text', maxLength: 255, nullable: true }, { ref: 'refund_state', type: 'text', maxLength: 16, nullable: true }],
    },
  ]);
  m['key'] = 'counter';
  m['compatibility'] = { minAdminiumVersion: '0.3.60' };
  (m['pages'] as { bindings: Record<string, string> }[])[0]!.bindings = { rows: 'orders' };
  m['payments'] = {
    payables: [
      {
        table: 'orders',
        label: 'number',
        amount: { column: 'total' },
        currency: { fixed: 'EUR' },
        due: { column: 'balance' },
        payments: { kind: 'table', table: 'order_payments', link: 'order_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', refundedElsewhere: 'refunded_elsewhere' },
        refunds: { model: 'rows', table: 'order_refunds', payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'provider_ref', state: 'refund_state' },
      },
    ],
  };
  return m;
}

/** A person's write, who may or may not refund. */
const asPerson = (refunds: boolean): WriteContext => ({
  origin: 'dashboard',
  hops: 0,
  actor: { kind: 'user', id: 'usr_cara', label: 'Cara' },
  request: { can: async (permission: string) => refunds && permission === 'system:payments:refund' } as unknown as FastifyRequest,
});

describe.each(LEGS)('refunds an app keeps as rows of its own — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  let asked: { paymentRef: string; amount: string; idempotencyKey: string }[];
  let attempt: PaymentAttempt;
  const refundsTable = () => w.targetOf('order_refunds').table.id;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, counter());
    w = await writerFor(h);
    asked = [];
    const provider = {
      refund: async (input: { paymentRef: string; amount: string; currency: string; idempotencyKey: string }) => {
        asked.push({ paymentRef: input.paymentRef, amount: input.amount, idempotencyKey: input.idempotencyKey });
        return { ok: true as const, ref: `re_${String(asked.length)}`, paymentRef: input.paymentRef, status: 'succeeded' as const, amount: input.amount, currency: input.currency, failureMessage: null };
      },
    };
    deps = { meta: h.meta, sources: createPayableSources({ meta: h.meta, manager: h.manager }), providerFor: async () => ({ ok: true, provider } as never), enqueue: async () => undefined };
    // A payment taken online, and its row in the app's payments table.
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('orders').table.id, rowKey: '1' }, payableLabel: 'C-1', amount: '20.00', currency: 'EUR', linkId: null, nonce: `nonce-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: 'cs_1' });
    await attempts.move(made.id, 'succeeded', { takenAmount: '20.00', takenCurrency: 'EUR', paymentRef: 'pi_1', paidWith: { method: 'card', label: 'Visa', delayed: false } });
    attempt = (await attempts.byId(made.id))!;
    await h.rows(`insert into ${h.real('orders')} (id, number, total, balance, status) values (1, 'C-1', 20.00, 0.00, 'placed')`);
    await h.rows(`insert into ${h.real('order_payments')} (id, order_id, amount, method, payment_ref) values (1, 1, 20.00, 'online', '${made.id}'), (2, 1, 5.00, 'cash', null)`);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)('never lets someone who may not refund make a row that sends money back; cash is theirs as before', async () => {
    await expect(w.create('order_refunds', { id: 1, payment_id: 1, amount: '5.00', method: 'online' }, asPerson(false))).rejects.toMatchObject({ code: 'PAYMENT_REFUND_NOT_ALLOWED' });
    // Nor turn a cash refund into one.
    await w.create('order_refunds', { id: 2, payment_id: 2, amount: '2.00', method: 'cash' }, asPerson(false));
    await expect(w.update('order_refunds', 2, { method: 'online' }, asPerson(false))).rejects.toMatchObject({ code: 'PAYMENT_REFUND_NOT_ALLOWED' });
    // Nobody but Adminium stamps a refund.
    await expect(w.create('order_refunds', { id: 3, payment_id: 1, amount: '1.00', method: 'cash', refund_state: 'done' }, asPerson(true))).rejects.toMatchObject({ code: 'TABLE_FORBIDDEN' });
  });

  it.skipIf(!available)('sends the money back for the row once, with the amount read once, and stamps the row', async () => {
    await w.create('order_refunds', { id: 10, payment_id: 1, amount: '7.50', method: 'online' }, asPerson(true));
    const row = { connectionId: h.connectionId, table: refundsTable(), rowKey: '10' };
    expect(await askAppRefund(deps, row, 'usr_cara')).toBe('asked');
    expect(asked).toEqual([{ paymentRef: 'pi_1', amount: '7.50', idempotencyKey: expect.stringMatching(/^app:/) }]);
    const [stamped] = await h.rows(`select provider_ref, refund_state from ${h.real('order_refunds')} where id = 10`);
    expect(stamped).toMatchObject({ provider_ref: 're_1', refund_state: 'done' });
    expect(await refundsRepo(h.meta).forAppRow(row)).toMatchObject({ source: 'app', state: 'succeeded', amount: '7.50', requestedBy: 'usr_cara' });
    // Asked again (a retry, the sweep, a second worker): nothing new is sent; a changed amount is never sent again.
    await h.rows(`update ${h.real('order_refunds')} set amount = 9.00 where id = 10`);
    expect(await askAppRefund(deps, row)).toBe('stamped');
    expect(asked).toHaveLength(1);
    expect((await paymentAttemptsRepo(h.meta).byId(attempt.id))!.refundCommitted).toBe('7.50');
  });

  it.skipIf(!available)('stamps a row it cannot send "not sent", and keeps it for a person', async () => {
    // A refund row naming the payment taken by hand, written as the app's own seed would be.
    await h.rows(`insert into ${h.real('order_refunds')} (id, payment_id, amount, method) values (20, 2, 1.00, 'online')`);
    const row = { connectionId: h.connectionId, table: refundsTable(), rowKey: '20' };
    expect(await askAppRefund(deps, row)).toBe('not-sent');
    const [stamped] = await h.rows(`select refund_state from ${h.real('order_refunds')} where id = 20`);
    expect(stamped).toMatchObject({ refund_state: 'not-sent' });
    expect(await refundsRepo(h.meta).forAppRow(row)).toMatchObject({ state: 'failed', failureMessage: expect.stringContaining('not taken online') });
  });

  it.skipIf(!available)("refuses a refund asked from Adminium beside the app's own rows: it is made in the app", async () => {
    const answer = await requestRefund(deps, { attemptId: attempt.id, amount: '1.00', reason: 'requested_by_customer', note: null, key: `rk-in-app-${dialect}`.padEnd(20, 'x'), requestedBy: 'usr_mara' });
    expect(answer).toMatchObject({ ok: false, refusal: { code: 'IN_APP' } });
    expect(await refundsKeptInApp(h.meta, attempt.payable)).toEqual({ app: 'counter', openIn: null });
  });

  it.skipIf(!available)('gives back from Adminium a payment the app has no row of: refused, or a test one, once', async () => {
    const attempts = paymentAttemptsRepo(h.meta);
    const taken = async (name: string, mode: 'live' | 'test') => {
      const made = (await attempts.create({ provider: 'fakepay', mode, accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('orders').table.id, rowKey: '1' }, payableLabel: 'C-1', amount: '20.00', currency: 'EUR', linkId: null, nonce: `${name}-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
      await attempts.move(made.id, 'open', { providerRef: `cs_${name}` });
      await attempts.move(made.id, 'succeeded', { takenAmount: '20.00', takenCurrency: 'EUR', paymentRef: `pi_${name}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
      await attempts.move(made.id, 'recording', {});
      return made.id;
    };
    // The first payment still holds the order's open slot: it is through first.
    await h.meta.db.updateTable('adminium_payment_attempts').set({ openKey: null }).where('id', '=', attempt.id).execute();
    const lost = await taken('lost', 'live');
    // While it is being written down it is the app's in a moment.
    expect(await refundedInApp(h.meta, (await attempts.byId(lost))!)).toEqual({ app: 'counter', openIn: null });
    await attempts.move(lost, 'record_refused', { problem: { code: 'ALREADY_PAID', message: 'Nothing is due on this record.' } });
    const test = await taken('test', 'test');
    await attempts.move(test, 'recorded', { recordedKey: 'kept:pay_1', recordedAt: Date.now() });
    for (const [key, name] of [[lost, 'lost'], [test, 'test']] as const) {
      const ask = () => requestRefund(deps, { attemptId: key, amount: '20.00', reason: 'other', note: null, key: `${name}-${dialect}-abcdefghijkl`, requestedBy: 'usr_cara' });
      expect(await ask()).toMatchObject({ ok: true });
      await ask();
      expect(asked.filter((one) => one.paymentRef === `pi_${name}`).map((one) => one.amount)).toEqual(['20.00']);
    }
    // Nothing of it went to the app's own refund rows.
    expect(await h.rows(`select id from ${h.real('order_refunds')} where provider_ref in ('re_${String(asked.length - 1)}', 're_${String(asked.length)}')`)).toEqual([]);
  });

  it.skipIf(!available)('a refund asked from Adminium while the payment is written down in its app is made in the app, not twice', async () => {
    const attempts = paymentAttemptsRepo(h.meta);
    await h.rows(`insert into ${h.real('orders')} (id, number, total, balance, status) values (7, 'C-7', 20.00, 20.00, 'placed')`);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('orders').table.id, rowKey: '7' }, payableLabel: 'C-7', amount: '20.00', currency: 'EUR', linkId: null, nonce: `race-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: 'cs_race' });
    await attempts.move(made.id, 'succeeded', { takenAmount: '20.00', takenCurrency: 'EUR', paymentRef: 'pi_race', paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'record_refused', { problem: { code: 'CURRENCY_DIFFERS', message: 'x' } });
    const profile = (await payableProfilesRepo(h.meta).list(h.connectionId)).find((one) => one.tableName === w.targetOf('orders').table.id)!;
    await payableProfilesRepo(h.meta).update(profile.id, { enabled: true });
    // The rows above were written with their keys, so the counter of Postgres stands behind them.
    if (dialect === 'postgres') await h.rows(`select setval(pg_get_serial_sequence('${h.real('order_payments')}', 'id'), 9000)`);
    // "Record it" is pressed after the refund was let through, and before it is held.
    let pressed: unknown = null;
    const racing: RefundDeps = { ...deps, providerFor: async (...args) => { pressed ??= await recordAgain(deps, made.id); return deps.providerFor(...args); } };
    const answer = await requestRefund(racing, { attemptId: made.id, amount: '20.00', reason: 'other', note: null, key: `race-${dialect}-abcdefghijkl`, requestedBy: 'usr_cara' });
    await payableProfilesRepo(h.meta).update(profile.id, { enabled: false });
    expect(pressed).toMatchObject({ state: 'done', outcome: { state: 'recorded' } });
    expect(answer).toMatchObject({ ok: false, refusal: { code: 'IN_APP' } });
    expect(asked.filter((one) => one.paymentRef === 'pi_race')).toEqual([]);
    expect(Number((await attempts.byId(made.id))!.refundCommitted)).toBe(0);
  });

  it.skipIf(!available)('takes money given back with no row of the app\'s (made at the provider) into its own column, never the app\'s own rows', async () => {
    const attempts = paymentAttemptsRepo(h.meta);
    await attempts.move(attempt.id, 'recording', {});
    await attempts.move(attempt.id, 'recorded', { recordedKey: `row:${w.targetOf('order_payments').table.id}:1`, recordedAt: Date.now() });
    await refundsRepo(h.meta).create({ attemptId: attempt.id, paymentId: null, provider: 'fakepay', mode: 'live', paymentRef: 'pi_1', amount: '3.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: `prov-${dialect}`.padEnd(20, 'x'), source: 'provider', requestedBy: null, state: 'succeeded', providerRefundId: 're_dash' });
    expect(await followRecord(deps, attempt.id)).toBe('written');
    const [payment] = await h.rows(`select refunded_elsewhere from ${h.real('order_payments')} where id = 1`);
    // 3.00 from the dashboard; the 7.50 the app's own row says is the app's to count.
    expect(Number(payment!['refunded_elsewhere'])).toBe(3);
  });

  it.skipIf(!available)("lets the app's own refund right refund the app's payments, and no other", async () => {
    const holding = (...held: string[]) => ({ apiKeyPrincipal: null, can: async (permission: string) => held.includes(permission) });
    expect(await mayRefundPayment(h.meta, holding('payments:counter:refund'), attempt.payable)).toBe(true);
    expect(await mayRefundPayment(h.meta, holding('payments:other:refund'), attempt.payable)).toBe(false);
    expect(await mayRefundPayment(h.meta, holding('system:payments:refund'), attempt.payable)).toBe(true);
    // An invoice of the Invoices page is no app's: only the install's right refunds it.
    expect(await mayRefundPayment(h.meta, holding('payments:counter:refund'), { kind: 'document', connectionId: null, tableName: null, rowKey: 'idoc_1' })).toBe(false);
    expect(await mayRefundPayment(h.meta, { apiKeyPrincipal: { id: 'k' }, can: async () => true }, attempt.payable)).toBe(false);
  });

  it.skipIf(!available)('the sweep finds an online refund row nothing queued', async () => {
    await h.rows(`insert into ${h.real('order_refunds')} (id, payment_id, amount, method) values (30, 1, 1.00, 'online'), (31, 2, 1.00, 'cash')`);
    const queued: string[] = [];
    expect(await pickUpAppRefunds({ ...deps, enqueue: async (input) => void queued.push(String(input.payload['rowKey'])) })).toBe(1);
    expect(queued).toEqual(['30']);
  });
});

/** The counter with free cancellations: placed → cancelled refunds by itself, behind the app's own switch. */
function cancelling(): Doc {
  const m = counter();
  const tables = (m['requiredSchema'] as { tables: Doc[] }).tables;
  tables.push({ ref: 'settings', columns: [id, { ref: 'auto_refund', type: 'bool', default: true }] });
  const orders = tables.find((one) => one['ref'] === 'orders')!;
  (orders['columns'] as Doc[]).splice(4, 1, { ref: 'status', type: 'enum', enum: ['paying', 'placed', 'ready', 'cancelled'], default: 'placed' });
  const payable = ((m['payments'] as Doc)['payables'] as Doc[])[0]!;
  payable['status'] = { column: 'status', paid: 'placed', from: ['paying'] };
  (payable['refunds'] as Doc)['auto'] = { values: { method: 'online' } };
  payable['refundOn'] = { moves: [{ from: ['placed'], to: 'cancelled', by: ['customer', 'system', 'refund-right'] }], switch: { table: 'settings', column: 'auto_refund' } };
  return m;
}

describe.each(LEGS)('refunds that start by themselves after a move — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  let queued: string[];
  let n = 0;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, cancelling());
    w = await writerFor(h);
    queued = [];
    const provider = {
      refund: async (input: { paymentRef: string; amount: string; currency: string }) => ({ ok: true as const, ref: `re_auto_${input.paymentRef}`, paymentRef: input.paymentRef, status: 'succeeded' as const, amount: input.amount, currency: input.currency, failureMessage: null }),
    };
    deps = {
      meta: h.meta,
      sources: createPayableSources({ meta: h.meta, manager: h.manager }),
      providerFor: async () => ({ ok: true, provider } as never),
      enqueue: async (input) => void queued.push(String(input.payload['attemptId'])),
    };
    await h.rows(`insert into ${h.real('settings')} (id, auto_refund) values (1, ${dialect === 'postgres' ? 'true' : '1'})`);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  /** An order paid online, recorded into the app's payments table. */
  async function paidOrder(): Promise<{ orderId: number; attempt: PaymentAttempt }> {
    n += 1;
    const orderId = 100 + n;
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('orders').table.id, rowKey: String(orderId) }, payableLabel: `C-${String(orderId)}`, amount: '12.00', currency: 'EUR', linkId: null, nonce: `auto-${dialect}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${String(n)}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '12.00', takenCurrency: 'EUR', paymentRef: `pi_auto_${String(n)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${w.targetOf('order_payments').table.id}:${String(orderId)}`, recordedAt: Date.now() });
    await h.rows(`insert into ${h.real('orders')} (id, number, total, balance, status) values (${String(orderId)}, 'C-${String(orderId)}', 12.00, 0.00, 'placed')`);
    await h.rows(`insert into ${h.real('order_payments')} (id, order_id, amount, method, payment_ref) values (${String(orderId)}, ${String(orderId)}, 12.00, 'online', '${made.id}')`);
    return { orderId, attempt: (await attempts.byId(made.id))! };
  }

  /** The order's move, as the event the write announces says it, by whoever made it. */
  const moved = (orderId: number, from: string, to: string, by: { origin: 'public' | 'dashboard' | 'automation'; refunds?: boolean; system?: boolean }) =>
    ({
      connectionId: h.connectionId,
      table: w.targetOf('orders').table,
      action: 'update',
      entity: { connectionId: h.connectionId, table: w.targetOf('orders').table.id, pk: { id: orderId }, label: String(orderId) },
      before: { id: orderId, status: from },
      after: { id: orderId, status: to },
      origin: by.origin,
      ...(by.origin === 'dashboard' ? { request: { user: { id: 'usr_kim' }, can: async (permission: string) => by.refunds === true && permission === 'system:payments:refund' } } : {}),
      ...(by.system === true ? { request: null, actor: { kind: 'system', id: null, label: 'Timed move' } } : {}),
    }) as never;

  it.skipIf(!available)("refunds the customer's own free cancellation by itself: the app's refund row, written once, its money sent", async () => {
    const watch = createRefundMoveWatch({ ...deps, setting: (connectionId, table, column) => deps.sources.setting!(connectionId, table, column) });
    const { orderId, attempt } = await paidOrder();
    await watch.onRecordEvent(moved(orderId, 'placed', 'cancelled', { origin: 'public' }));
    expect(queued).toEqual([attempt.id]);
    expect(await giveAutoRefund(deps, attempt.id)).toBe('refunded');
    const rows = await h.rows(`select payment_id, amount, method, provider_ref, refund_state from ${h.real('order_refunds')} where payment_id = ${String(orderId)}`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ method: 'online', provider_ref: `re_auto_pi_auto_${String(n)}`, refund_state: 'done' });
    expect(Number(rows[0]!['amount'])).toBe(12);
    expect((await refundsRepo(h.meta).forAttempt(attempt.id)).map((one) => [one.source, one.amount, one.state])).toEqual([['auto', '12.00', 'succeeded']]);
    // Once per payment: run again, nothing more.
    expect(await giveAutoRefund(deps, attempt.id)).toBe('nothing');
    expect(await h.rows(`select id from ${h.real('order_refunds')} where payment_id = ${String(orderId)}`)).toHaveLength(1);
  });

  it.skipIf(!available)("a membership's refund in an app that keeps refunds as rows writes the app's row, once, for the amount asked", async () => {
    const { orderId, attempt } = await paidOrder();
    const ask = () => membershipRefund(deps, { attemptId: attempt.id, amount: '4.50', key: 'mbw:period-1xxxxxxxx', note: 'Withdrawn within the legal period.', requestedBy: null, byMember: true });
    expect(await ask()).toBe(true);
    const rows = await h.rows(`select amount, method, refund_state from ${h.real('order_refunds')} where payment_id = ${String(orderId)}`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ method: 'online', refund_state: 'done' });
    expect(Number(rows[0]!['amount'])).toBe(4.5);
    expect((await refundsRepo(h.meta).forAttempt(attempt.id)).map((one) => [one.amount, one.state])).toEqual([['4.50', 'succeeded']]);
    // Asked again under the same key: the same row, nothing more sent.
    await ask();
    expect(await h.rows(`select id from ${h.real('order_refunds')} where payment_id = ${String(orderId)}`)).toHaveLength(1);
    expect(await refundsRepo(h.meta).forAttempt(attempt.id)).toHaveLength(1);
  });

  it.skipIf(!available)("a refund whose sum changed before it was held sends nothing: the app's row says so, and the right sum gets a row of its own", async () => {
    const { orderId, attempt } = await paidOrder();
    const ask = (amount: string, still: boolean) => membershipRefund(deps, { attemptId: attempt.id, amount, key: `withdraw:${attempt.id}`, note: 'Withdrawn within the legal period.', requestedBy: null, byMember: true, still: async () => still });
    expect(await ask('4.50', false)).toBe(false);
    expect((await paymentAttemptsRepo(h.meta).byId(attempt.id))!.refundCommitted ?? '0').toBe('0');
    expect(await ask('3.00', true)).toBe(true);
    const rows = await h.rows(`select amount, refund_state from ${h.real('order_refunds')} where payment_id = ${String(orderId)} order by id`);
    expect(rows.map((row) => [Number(row['amount']), row['refund_state']])).toEqual([[4.5, 'not-sent'], [3, 'done']]);
    expect(Number((await paymentAttemptsRepo(h.meta).byId(attempt.id))!.refundCommitted)).toBe(3);
  });

  it.skipIf(!available)('a timed move refunds by itself too; a move the app does not name never does', async () => {
    const watch = createRefundMoveWatch({ ...deps, setting: (connectionId, table, column) => deps.sources.setting!(connectionId, table, column) });
    queued.length = 0;
    const lapsed = await paidOrder();
    await watch.onRecordEvent(moved(lapsed.orderId, 'placed', 'cancelled', { origin: 'automation', system: true }));
    expect(queued).toEqual([lapsed.attempt.id]);
    const ready = await paidOrder();
    await watch.onRecordEvent(moved(ready.orderId, 'ready', 'cancelled', { origin: 'public' }));
    expect(queued).toEqual([lapsed.attempt.id]);
    expect((await paymentAttemptsRepo(h.meta).byId(ready.attempt.id))!.problem).toBeNull();
  });

  it.skipIf(!available)("leaves 'Refund owed' when staff without the refund right cancel, or the app's switch is off", async () => {
    const watch = createRefundMoveWatch({ ...deps, setting: (connectionId, table, column) => deps.sources.setting!(connectionId, table, column) });
    queued.length = 0;
    const kitchen = await paidOrder();
    await watch.onRecordEvent(moved(kitchen.orderId, 'placed', 'cancelled', { origin: 'dashboard', refunds: false }));
    expect(queued).toEqual([]);
    expect((await paymentAttemptsRepo(h.meta).byId(kitchen.attempt.id))!.problem).toMatchObject({ code: REFUND_OWED });
    // A manager who may refund: refunded.
    const manager = await paidOrder();
    await watch.onRecordEvent(moved(manager.orderId, 'placed', 'cancelled', { origin: 'dashboard', refunds: true }));
    expect(queued).toEqual([manager.attempt.id]);
    // The switch off: the customer's own cancel is owed, not refunded.
    await h.rows(`update ${h.real('settings')} set auto_refund = ${dialect === 'postgres' ? 'false' : '0'} where id = 1`);
    const off = await paidOrder();
    await watch.onRecordEvent(moved(off.orderId, 'placed', 'cancelled', { origin: 'public' }));
    expect(queued).toEqual([manager.attempt.id]);
    expect((await paymentAttemptsRepo(h.meta).byId(off.attempt.id))!.problem).toMatchObject({ code: REFUND_OWED });
    // Refunded in full by a person (in the app), the payment owes nothing more.
    await refundsRepo(h.meta).create({ attemptId: kitchen.attempt.id, paymentId: null, provider: 'fakepay', mode: 'live', paymentRef: kitchen.attempt.paymentRef!, amount: '12.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: `owed-${dialect}`.padEnd(20, 'x'), source: 'app', requestedBy: 'usr_mara', state: 'succeeded', providerRefundId: `re_owed_${dialect}`, appRow: { connectionId: h.connectionId, table: 'x', rowKey: '1' } });
    await followRecord(deps, kitchen.attempt.id);
    expect((await paymentAttemptsRepo(h.meta).byId(kitchen.attempt.id))!.problem).toBeNull();
    await h.rows(`update ${h.real('settings')} set auto_refund = ${dialect === 'postgres' ? 'true' : '1'} where id = 1`);
  });
});

/** The column model: no refund rows; Adminium's own refund, its total written onto the payment row. */
function columnModel(): Doc {
  const m = cancelling();
  const tables = (m['requiredSchema'] as { tables: Doc[] }).tables;
  ((tables.find((one) => one['ref'] === 'order_payments')!)['columns'] as Doc[]).push(money('refunded'));
  const payable = ((m['payments'] as Doc)['payables'] as Doc[])[0]!;
  payable['refunds'] = { model: 'column' };
  (payable['payments'] as Doc)['refunded'] = 'refunded';
  delete (payable['payments'] as Doc)['refundedElsewhere'];
  return m;
}

describe.each(LEGS)('a free cancellation refunded under the column model — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  const queued: string[] = [];

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, columnModel());
    w = await writerFor(h);
    const provider = {
      refund: async (input: { paymentRef: string; amount: string; currency: string }) => ({ ok: true as const, ref: `re_col_${input.paymentRef}`, paymentRef: input.paymentRef, status: 'succeeded' as const, amount: input.amount, currency: input.currency, failureMessage: null }),
    };
    deps = { meta: h.meta, sources: createPayableSources({ meta: h.meta, manager: h.manager }), providerFor: async () => ({ ok: true, provider } as never), enqueue: async (input) => void queued.push(String(input.payload['attemptId'])) };
    await h.rows(`insert into ${h.real('settings')} (id, auto_refund) values (1, ${dialect === 'postgres' ? 'true' : '1'})`);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)("gives the money back by Adminium's own refund and writes it onto the payment row", async () => {
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('orders').table.id, rowKey: '7' }, payableLabel: 'C-7', amount: '15.00', currency: 'EUR', linkId: null, nonce: `col-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: 'cs_col' });
    await attempts.move(made.id, 'succeeded', { takenAmount: '15.00', takenCurrency: 'EUR', paymentRef: 'pi_col', paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${w.targetOf('order_payments').table.id}:7`, recordedAt: Date.now() });
    await h.rows(`insert into ${h.real('orders')} (id, number, total, balance, status) values (7, 'C-7', 15.00, 0.00, 'placed')`);
    await h.rows(`insert into ${h.real('order_payments')} (id, order_id, amount, method, payment_ref) values (7, 7, 15.00, 'online', '${made.id}')`);
    const watch = createRefundMoveWatch({ ...deps, setting: (connectionId, table, column) => deps.sources.setting!(connectionId, table, column) });
    await watch.onRecordEvent({
      connectionId: h.connectionId,
      table: w.targetOf('orders').table,
      action: 'update',
      entity: { connectionId: h.connectionId, table: w.targetOf('orders').table.id, pk: { id: 7 }, label: '7' },
      before: { id: 7, status: 'placed' },
      after: { id: 7, status: 'cancelled' },
      origin: 'public',
    } as never);
    expect(queued).toEqual([made.id]);
    expect(await giveAutoRefund(deps, made.id)).toBe('refunded');
    expect((await refundsRepo(h.meta).forAttempt(made.id)).map((one) => [one.source, one.amount, one.state, one.appRow])).toEqual([['auto', '15.00', 'succeeded', null]]);
    await followRecord(deps, made.id);
    const [payment] = await h.rows(`select refunded from ${h.real('order_payments')} where id = 7`);
    expect(Number(payment!['refunded'])).toBe(15);
    expect(await giveAutoRefund(deps, made.id)).toBe('nothing');
  });
});

const MODELS = LEGS.flatMap(([dialect, available]) => ([['rows', cancelling], ['column', columnModel]] as const).map(([model, manifest]) => [dialect, model, available, manifest] as const));

describe.each(MODELS)('an automatic refund the service does not give — %s, the %s model', (dialect, model, available, manifest) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let manager: string;
  let deps: RefundDeps;
  let asks: string[];
  let given: (input: { paymentRef: string; amount: string; currency: string }) => RefundState | ProviderError;
  let stands: () => RefundState | ProviderError;
  let n = 0;

  const state = (status: RefundState['status'], failureMessage: string | null = null) => (input: { paymentRef: string; amount: string; currency: string }) =>
    ({ ok: true, ref: `re_${input.paymentRef}`, paymentRef: input.paymentRef, status, amount: input.amount, currency: input.currency, failureMessage }) as RefundState;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    w = await writerFor(h);
    const person = await usersRepo(h.meta).create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
    await rolesRepo(h.meta).assignToUser(person.id, ((await rolesRepo(h.meta).findBySlug('super-admin')) ?? (await rolesRepo(h.meta).create({ slug: 'super-admin', name: 'Super admin' }))).id);
    manager = person.id;
    asks = [];
    const provider = { refund: async (input: { paymentRef: string; amount: string; currency: string }) => (asks.push(input.paymentRef), given(input)), refundStatus: async () => stands() };
    deps = {
      meta: h.meta,
      sources: createPayableSources({ meta: h.meta, manager: h.manager }),
      providerFor: async () => ({ ok: true, provider }) as never,
      enqueue: async () => undefined,
      notices: { meta: h.meta },
      onMoneyMoved: async (attempt, failing) => (failing === undefined ? undefined : heardRefundFailed(attempt, failing)),
    };
    await h.rows(`insert into ${h.real('settings')} (id, auto_refund) values (1, ${dialect === 'postgres' ? 'true' : '1'})`);
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  /** A cancelled order of 12.00, paid online. */
  async function cancelled(mode: 'live' | 'test' = 'live'): Promise<string> {
    n += 1;
    const order = 500 + n;
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode, accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('orders').table.id, rowKey: String(order) }, payableLabel: `D-${String(order)}`, amount: '12.00', currency: 'EUR', linkId: null, nonce: `owed-${model}-${dialect}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_owed_${String(n)}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '12.00', takenCurrency: 'EUR', paymentRef: `pi_owed_${String(n)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${w.targetOf('order_payments').table.id}:${String(order)}`, recordedAt: Date.now() });
    await h.rows(`insert into ${h.real('orders')} (id, number, total, balance, status) values (${String(order)}, 'D-${String(order)}', 12.00, 0.00, 'cancelled')`);
    await h.rows(`insert into ${h.real('order_payments')} (id, order_id, amount, method, payment_ref) values (${String(order)}, ${String(order)}, 12.00, 'online', '${made.id}')`);
    return made.id;
  }
  const byId = async (id: string) => (await paymentAttemptsRepo(h.meta).byId(id))!;
  const only = async (id: string) => {
    const all = await refundsRepo(h.meta).forAttempt(id);
    expect(all).toHaveLength(1);
    return all[0]!;
  };
  /** What the payment managers were told of a payment, oldest first; a failed refund's notice names the card, so every one of those counts. */
  const told = async (id: string) => {
    const label = (await byId(id)).payableLabel;
    const all = (await notificationsRepo(h.meta).listForUser(manager, { limit: 500 })).filter((one) => String(one.kind).startsWith('payments.') && one.kind !== 'payments.landed');
    return all.filter((one) => one.kind === 'payments.refund-failed' || String(one.body).includes(label)).reverse();
  };
  const titles = async (id: string) => (await told(id)).map((one) => one.title).sort();
  /** The looks queued for a refund that failed, run as the worker runs them. */
  const looks = async (id: string) => {
    const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
    registerWithdrawalHandlers({ registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never, deps as never);
    const jobs = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'payments.withdraw-refund-failed').execute();
    const mine = jobs.map((one) => (typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload) as { attemptId: string }).filter((one) => one.attemptId === id);
    for (const payload of mine) await handlers['payments.withdraw-refund-failed']!(payload, { attempt: 1, maxAttempts: 20 });
    return mine.length;
  };
  const watched = () => runPaymentWatch({ meta: h.meta, sources: deps.sources, serviceKeys: async () => [] });
  const stamp = async (id: string) => (model === 'rows' ? (await h.rows(`select r.refund_state from ${h.real('order_refunds')} r join ${h.real('order_payments')} p on p.id = r.payment_id where p.payment_ref = '${id}'`)).map((row) => row['refund_state']) : null);

  it.skipIf(!available)('refused at once: owed with the reason, told once, and never as refunded', async () => {
    const id = await cancelled();
    given = () => providerError('REFUND_REFUSED', 'Not before Monday.');
    expect(await giveAutoRefund(deps, id)).toBe('refused');
    expect((await byId(id)).problem).toMatchObject({ code: REFUND_OWED, amount: '12.00', reason: 'Not before Monday.', message: expect.stringContaining('was not made') });
    expect(attemptFlag(await byId(id))).toMatchObject({ code: 'refund-owed', owed: '12.00', said: 'Not before Monday.' });
    expect(await titles(id)).toEqual(['A refund is owed']);
    expect((await told(id))[0]!.body).toContain('Not before Monday.');
    // The look at the failure, the job again and the hourly watch: nothing asked again, nothing said again.
    expect(await looks(id)).toBe(1);
    expect(await giveAutoRefund(deps, id)).toBe('nothing');
    await watched();
    expect(await titles(id)).toEqual(['A refund is owed']);
    expect(asks.filter((ref) => ref === `pi_owed_${String(n)}`)).toHaveLength(1);
    if (model === 'rows') expect(await stamp(id)).toEqual(['not-sent']);
  });

  it.skipIf(!available)('of a test payment: told as a test, refused or taken, and never as money owed', async () => {
    const refused = await cancelled('test');
    given = () => providerError('REFUND_REFUSED', 'Not before Monday.');
    // Quiet hours all week, and a listener for how each notice goes out.
    const day = { from: '00:00', to: '23:59' };
    await notificationSchedulesRepo(h.meta).set(manager, { timezone: 'UTC', quiet: { 0: day, 1: day, 2: day, 3: day, 4: day, 5: day, 6: day }, digestDay: null, digestTime: null });
    const loud: string[] = [];
    const hub = { publish: (_channel: string, _event: string, data: unknown) => void ((data as { silent?: boolean }).silent === true ? undefined : loud.push((data as { notification: { title: string } }).notification.title)) };
    const at = Date.UTC(2027, 0, 5, 12);
    const quiet = { ...deps, now: () => at, notices: { meta: h.meta, hub: hub as never, now: () => at } };
    expect(await giveAutoRefund(quiet, refused)).toBe('refused');
    const real = await cancelled();
    await giveAutoRefund(quiet, real);
    await notificationSchedulesRepo(h.meta).set(manager, { timezone: null, quiet: null, digestDay: null, digestTime: null });
    // Money owed is told at any hour; a try-out waits.
    expect(loud).toEqual(['A refund is owed']);
    // Marked as any other, on its row in Activity, which says Test.
    expect(attemptFlag(await byId(refused))).toMatchObject({ code: 'refund-owed', owed: '12.00' });
    const notes = await told(refused);
    expect(notes.map((one) => one.title)).toEqual(['A test payment needs a look']);
    expect(notes[0]!.body).toContain('no money is owed');
    expect(notes[0]!.body).toContain('Not before Monday.');
    expect(notes[0]!.body).not.toMatch(/is owed back|pay it another way/i);
    await looks(refused);
    await watched();
    expect(await told(refused)).toHaveLength(1);

    const taken = await cancelled('test');
    given = state('succeeded');
    expect(await giveAutoRefund(deps, taken)).toBe('refunded');
    expect(await titles(taken)).toEqual(['Test payment refunded automatically']);
  });

  it.skipIf(!available)('not answered yet: nothing is said until the service takes it, then once', async () => {
    const id = await cancelled();
    given = () => providerError('UNAVAILABLE', 'Timed out.', true);
    expect(await giveAutoRefund(deps, id)).toBe('asked');
    expect([await titles(id), (await byId(id)).problem]).toEqual([[], null]);
    given = state('succeeded');
    await settleRefund(deps, (await only(id)).id);
    expect((await only(id)).state).toBe('succeeded');
    expect(await titles(id)).toEqual(['Refunded automatically']);
    expect(await giveAutoRefund(deps, id)).toBe('nothing');
    expect(await titles(id)).toEqual(['Refunded automatically']);
  });

  it.skipIf(!available)('not answered, and refused when asked again: owed, never said to be refunded', async () => {
    const id = await cancelled();
    given = () => providerError('UNAVAILABLE', 'Timed out.', true);
    await giveAutoRefund(deps, id);
    given = () => providerError('REFUND_REFUSED', 'The balance is too low.');
    await settleRefund(deps, (await only(id)).id);
    expect(await looks(id)).toBe(1);
    expect((await byId(id)).problem).toMatchObject({ code: REFUND_OWED, amount: '12.00', reason: 'The balance is too low.' });
    expect(await titles(id)).toEqual(['A refund is owed']);
  });

  it.skipIf(!available)('taken, and failed days later: owed then, and the app’s row is not asked for a second time', async () => {
    const id = await cancelled();
    given = state('pending');
    expect(await giveAutoRefund(deps, id)).toBe('refunded');
    expect(await titles(id)).toEqual(['Refunded automatically']);
    const { appRow, paymentRef } = await only(id);
    stands = () => state('failed', 'The card was closed.')({ paymentRef, amount: '12.00', currency: 'EUR' });
    await settleRefund(deps, (await only(id)).id);
    // The job that stamps the app's row again, as it is queued.
    if (model === 'rows') expect(await askAppRefund(deps, appRow!)).toBe('stamped');
    await looks(id);
    await looks(id);
    await only(id);
    expect((await byId(id)).problem).toMatchObject({ code: REFUND_OWED, amount: '12.00', reason: 'The card was closed.' });
    expect(await titles(id)).toEqual(['A refund is owed', 'Refunded automatically']);
  });

  it.skipIf(!available)('disputed when it is due: waits for the bank, told once, and is sent by itself once that is won', async () => {
    const id = await cancelled();
    given = state('succeeded');
    const asked: { kind: string; payload: unknown; dedupeKey?: string | null }[] = [];
    const enqueue = async (job: never) => void asked.push(job);
    const dispute = async (status: 'open' | 'won') => disputeEvent(deps as never, await byId(id), { type: status === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: Date.now(), dispute: { status, amount: '12.00', currency: 'EUR' } } as never);
    await dispute('open');
    expect(await giveAutoRefund(deps, id)).toBe('waits');
    expect(await giveAutoRefund(deps, id)).toBe('waits');
    expect(await byId(id)).toMatchObject({ problem: { code: REFUND_OWED, amount: '12.00', waits: true }, owedWaits: [{ kind: 'payments.auto-refund', amount: '12.00', payload: { attemptId: id } }] });
    // A person looked at the dispute: that is no look at what is owed.
    await paymentAttemptsRepo(h.meta).check(id, null, 'Answered at the service.');
    expect(await byId(id)).toMatchObject({ check: null, disputeCheck: { note: 'Answered at the service.' } });
    expect(await askAfterDispute({ meta: h.meta, enqueue } as never, await byId(id))).toBe(0);
    expect(await titles(id)).toEqual(['A refund is owed', 'Dispute opened']);
    await dispute('won');
    expect(await askAfterDispute({ meta: h.meta, enqueue } as never, await byId(id))).toBe(1);
    expect(asked).toMatchObject([{ kind: 'payments.auto-refund', dedupeKey: `payments.auto-refund:${id}` }]);
    let run: ((payload: unknown, ctx: unknown) => Promise<unknown>) | null = null;
    registerAutoRefundHandler({ registerJobHandler: (_kind: string, _schema: unknown, fn: never) => (run = fn) } as never, deps as never);
    expect(await run!(asked[0]!.payload, { attempt: 1, maxAttempts: 20 })).toEqual({ outcome: 'refunded' });
    const now = await byId(id);
    // Given; should it fail later, or the bank take it back, it is a person's.
    expect([now.problem, now.owedWaits.map((one) => one.payload), Number(now.refundCommitted)]).toEqual([null, [{ attemptId: id, person: true }], 12]);
  });

  it.skipIf(!available || model !== 'rows')('cannot be asked for: the last try of its job leaves it owed', async () => {
    const id = await cancelled();
    let run: ((payload: unknown, ctx: unknown) => Promise<unknown>) | null = null;
    const away = { ...deps, sources: { ...deps.sources, table: async () => Promise.reject(new Error('The database is away.')) } };
    registerAutoRefundHandler({ registerJobHandler: (_kind: string, _schema: unknown, fn: never) => (run = fn) } as never, away as never);
    await expect(run!({ attemptId: id }, { attempt: 1, maxAttempts: 20 })).rejects.toThrow('away');
    expect([await titles(id), (await byId(id)).problem]).toEqual([[], null]);
    await expect(run!({ attemptId: id }, { attempt: 20, maxAttempts: 20 })).rejects.toThrow('away');
    expect([await titles(id), (await byId(id)).problem]).toMatchObject([['A refund is owed'], { code: REFUND_OWED, amount: '12.00' }]);
  });

  it.skipIf(!available || model !== 'rows')('a refund the engine asked for under a key of its own is asked once, also when its row is stamped again', async () => {
    const id = await cancelled();
    given = state('pending');
    expect(await membershipRefund(deps, { attemptId: id, amount: '4.00', key: `mbw:stamped-${dialect}`, note: 'Withdrawn within the legal period.', requestedBy: null, byMember: true })).toBe(true);
    const { appRow, paymentRef } = await only(id);
    stands = () => state('succeeded')({ paymentRef, amount: '4.00', currency: 'EUR' });
    await settleRefund(deps, (await only(id)).id);
    expect(await askAppRefund(deps, appRow!)).toBe('stamped');
    expect((await only(id)).amount).toBe('4.00');
    expect(await stamp(id)).toEqual(['done']);
  });
});
