// SPDX-License-Identifier: MIT
/**
 * Money that has moved is written down, whatever an app's own rules say of
 * it; and money that would go past an app's limit is not sent in the first
 * place. An app counts what was given back by hand, Adminium's own count of
 * the payment does not know of it: so the app's limit is asked before a
 * refund is sent, and where a refund was made all the same (at the payment
 * service, by a dispute, a moment before somebody gave money back by hand)
 * it is recorded and shown to a person.
 *
 * Through the real refund path, on every database, with the payment service
 * alone standing in.
 */
import { paymentAttemptsRepo, refundsRepo, type PaymentAttempt } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createWriteService, type WriteContext } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { askAppRefund } from '../src/payments/app-refunds.js';
import { markOwed } from '../src/payments/owed.js';
import { createPayableSources } from '../src/payments/payables.js';
import { giveAutoRefund } from '../src/payments/refund-moves.js';
import { disputeEvent, followRecord, pickUpRefunds, refundEvent, registerPaymentsRefundHandler, requestRefund, settleRefund, type RefundDeps } from '../src/payments/refunds.js';
import { owedLeft, refundableOf } from '../src/payments/still-owed.js';
import { attemptFlag, refundFlag } from '../src/routes/payments/activity.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.25' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string, rules?: Doc) => ({ ref, type: 'decimal', scale: 2, ...(rules === undefined ? { default: 0 } : { nullable: true, rules }) });

/**
 * `total`: the limit is a total on the order, and money given back by hand is
 * a payment row of its own. `row`: it stands on the payment's row, which
 * counts the app's refund rows. `free`: an app that has no limit at all.
 * `ruled`: no limit, but a rule on who may change the refunded column, and
 * when. `ticket`: a till, whose payments change only while their ticket is
 * open. `two`: as `total`, with a second limit that counts points. `due`: the
 * limit is on what is due, which an order paid too much is below already.
 * `dated`: the limit counts Adminium's dated rows about the payment, each of
 * which moves the payment on. `stamped`: it counts the app's refund rows once
 * Adminium says they are done.
 */
type Kind = 'total' | 'row' | 'free' | 'ruled' | 'ticket' | 'two' | 'due' | 'dated' | 'stamped';
const ROWS: ReadonlySet<Kind> = new Set(['row', 'ticket', 'stamped']);
const TOTAL: ReadonlySet<Kind> = new Set(['total', 'two']);

function shop(kind: Kind): Doc {
  const status = { ref: 'status', type: 'enum', enum: ['open', 'placed'], default: 'open' };
  const orders: Doc[] = [id, { ref: 'number', type: 'text', maxLength: 40, nullable: true }, money('total'), money('balance'), status, money('taken_left', { rollup: { from: 'order_payments', via: 'order_id', sum: 'kept', where: { column: 'kind', eq: 'taken' } } })];
  const pays: Doc[] = [id, { ref: 'order_id', type: 'fk', references: 'orders' }, { ref: 'kind', type: 'enum', enum: ['taken', 'given_back'], default: 'taken' }, money('amount'), { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, { ref: 'paid_on', type: 'date', nullable: true }];
  if (ROWS.has(kind)) {
    if (kind === 'stamped') pays.push(money('by_hand'), { ref: 'may_return', type: 'decimal', scale: 2, nullable: true }, money('sent_back', { rollup: { from: 'order_refunds', via: 'payment_id', sum: 'amount', where: { column: 'refund_state', eq: 'done' }, balance: { column: 'may_return', of: 'amount', minus: ['by_hand'] }, cap: true } }));
    const capped = kind === 'row' ? { balance: { column: 'may_return', of: 'amount', minus: ['refunded_elsewhere'] }, cap: true } : {};
    pays.push(money('refunded_elsewhere'), money('returned', { rollup: { from: 'order_refunds', via: 'payment_id', sum: 'amount', ...capped } }), money('kept', { formula: { sub: ['amount', { add: [{ coalesce: ['refunded_elsewhere', 0] }, { coalesce: ['returned', 0] }] }] } }));
    if (kind !== 'stamped') pays.push({ ref: 'may_return', type: 'decimal', scale: 2, nullable: true });
  } else {
    if (kind === 'two') {
      orders.push(money('points'), money('points_back', { rollup: { from: 'order_payments', via: 'order_id', sum: 'worth', balance: { column: 'points_left', of: 'points' }, cap: true } }), { ref: 'points_left', type: 'decimal', scale: 2, nullable: true });
      pays.push(money('worth', { formula: { mul: ['refunded', 10] } }));
    }
    if (kind === 'due') orders.push(money('paid', { rollup: { from: 'order_payments', via: 'order_id', sum: 'kept', balance: { column: 'due', of: 'total' }, cap: true } }), { ref: 'due', type: 'decimal', scale: 2, nullable: true });
    if (kind === 'dated') pays.push(money('by_hand'), { ref: 'stage', type: 'enum', enum: ['taken', 'settled', 'back'], default: 'taken' }, money('went_back', { rollup: { from: 'money_events', via: 'payment_id', sum: 'amount', where: { column: 'kind', eq: 'refund' }, balance: { column: 'may_return', of: 'amount', minus: ['by_hand'] }, cap: true } }), { ref: 'may_return', type: 'decimal', scale: 2, nullable: true });
    if (TOTAL.has(kind)) orders.push(money('given_back', { rollup: { from: 'order_payments', via: 'order_id', sum: 'amount', where: { column: 'kind', eq: 'given_back' }, balance: { column: 'may_give', of: 'taken_left' }, cap: true } }), { ref: 'may_give', type: 'decimal', scale: 2, nullable: true });
    pays.push(kind === 'ruled' ? { ref: 'refunded', type: 'decimal', scale: 2, nullable: true, rules: { changes: [{ while: { column: 'method', in: ['cash'] } }] } } : money('refunded'), money('kept', { formula: { sub: ['amount', { coalesce: ['refunded', 0] }] } }));
  }
  const order: Doc = { ref: 'orders', columns: orders };
  if (kind === 'ticket') order['states'] = { column: 'status', initial: 'open', moves: { open: ['placed'] }, lock: { when: ['placed'], except: [] }, children: { order_payments: { via: 'order_id', parentIn: ['open'] } } };
  const payments: Doc = { ref: 'order_payments', columns: pays };
  if (kind === 'dated') payments['states'] = { column: 'stage', initial: 'taken', moves: { taken: ['settled', 'back'] }, children: { money_events: { via: 'payment_id', moveOnCreate: 'back' } } };
  const tables: Doc[] = [order, payments];
  if (kind === 'dated') tables.push({ ref: 'money_events', columns: [id, { ref: 'payment_id', type: 'fk', references: 'order_payments' }, { ref: 'ref', type: 'text', maxLength: 120, unique: true }, { ref: 'kind', type: 'enum', enum: ['refund', 'refund_undone', 'dispute_opened', 'dispute_won', 'dispute_lost'] }, money('amount'), { ref: 'at', type: 'timestamptz' }] });
  if (ROWS.has(kind)) tables.push({ ref: 'order_refunds', columns: [id, { ref: 'payment_id', type: 'fk', references: 'order_payments' }, money('amount'), { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'provider_ref', type: 'text', maxLength: 255, nullable: true }, { ref: 'refund_state', type: 'text', maxLength: 16, ...(kind === 'stamped' ? { default: 'none' } : { nullable: true }) }] });
  const m = invoicingManifest(tables);
  m['key'] = 'shop';
  m['compatibility'] = { minAdminiumVersion: '0.4.17' };
  (m['pages'] as { bindings: Record<string, string> }[])[0]!.bindings = { rows: 'orders' };
  m['payments'] = {
    payables: [
      {
        table: 'orders',
        label: 'number',
        amount: { column: 'total' },
        currency: { fixed: 'EUR' },
        due: { column: 'balance' },
        payments: { kind: 'table', table: 'order_payments', link: 'order_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', ...(ROWS.has(kind) ? { refundedElsewhere: 'refunded_elsewhere' } : { refunded: 'refunded' }), ...(kind === 'dated' ? { events: { table: 'money_events', payment: 'payment_id', ref: 'ref', kind: 'kind', amount: 'amount', at: 'at' } } : {}) },
        refunds: ROWS.has(kind)
          ? { model: 'rows', table: 'order_refunds', payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'provider_ref', state: 'refund_state', auto: { values: { method: 'online' } } }
          : { model: 'column' },
      },
    ],
  };
  return m;
}

const CASES = LEGS.flatMap(([dialect, available]) => (['total', 'row', 'free', 'ruled', 'ticket', 'two', 'due', 'dated', 'stamped'] as const).map((kind) => [dialect, kind, available] as const));

describe.each(CASES)('a refund and the app’s own rules — %s, %s', (dialect, kind, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  const asked: { amount: string }[] = [];
  const queued: Record<string, unknown>[] = [];
  const at: Record<string, { status: string; amount: string; paymentRef: string }> = {};
  let answer: 'succeeded' | 'pending' = 'succeeded';
  let job: (payload: never) => Promise<unknown>;
  let n = 0;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shop(kind));
    w = await writerFor(h);
    const provider = {
      refund: async (input: { paymentRef: string; amount: string; currency: string; idempotencyKey: string }) => {
        asked.push({ amount: input.amount });
        const ref = `re_${input.paymentRef}_${String(asked.length)}_${String(n)}`;
        at[ref] = { status: answer, amount: input.amount, paymentRef: input.paymentRef };
        return { ok: true as const, ref, paymentRef: input.paymentRef, status: answer, amount: input.amount, currency: input.currency, failureMessage: null };
      },
      refundStatus: async (ref: string) => ({ ok: true as const, ref, paymentRef: at[ref]!.paymentRef, status: at[ref]!.status, amount: at[ref]!.amount, currency: 'EUR', failureMessage: null }),
    };
    deps = {
      meta: h.meta,
      sources: createPayableSources({ meta: h.meta, manager: h.manager }),
      providerFor: async () => ({ ok: true, provider }) as never,
      enqueue: async (input) => void queued.push(input.payload),
      log: { warn: () => undefined } as never,
    };
    registerPaymentsRefundHandler({ registerJobHandler: (_kind: string, _schema: unknown, run: (payload: never) => Promise<unknown>) => void (job = run) } as never, deps);
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  const engine: WriteContext = { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: 'Online payment' }, request: null };
  async function paid(amount = '50.00'): Promise<{ order: number; attempt: PaymentAttempt }> {
    n += 1;
    asked.length = queued.length = 0;
    const order = 100 + n;
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('orders').table.id, rowKey: String(order) }, payableLabel: `C-${String(order)}`, amount, currency: 'EUR', linkId: null, nonce: `over-${dialect}-${kind}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${String(n)}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: amount, takenCurrency: 'EUR', paymentRef: `pi_${String(n)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${w.targetOf('order_payments').table.id}:${String(order)}`, recordedAt: Date.now() });
    await w.create('orders', { id: order, number: `C-${String(order)}`, total: amount, status: 'open' });
    await w.create('order_payments', { id: order, order_id: order, amount, method: 'online', payment_ref: made.id }, engine);
    if (kind === 'ticket') await w.create('order_payments', { id: 7000 + order, order_id: order, amount: '5.00', method: 'cash' });
    await w.update('orders', order, { status: 'placed' });
    return { order, attempt: (await attempts.byId(made.id))! };
  }
  /** Money given back by hand, as a person writes it down. */
  const byHand = (order: number, amount: string, key = 5000 + order) =>
    kind === 'row' ? w.create('order_refunds', { id: key, payment_id: order, amount, method: 'cash' }) : w.create('order_payments', { id: key, order_id: order, kind: 'given_back', amount, method: 'cash' });
  const column = ROWS.has(kind) ? 'refunded_elsewhere' : 'refunded';
  const refunded = async (order: number): Promise<number> => Number((await h.rows(`select ${column} as gone from ${h.real('order_payments')} where id = ${String(order)}`))[0]!['gone'] ?? 0);
  const may = async (order: number): Promise<number> => Number((kind === 'row' ? await h.rows(`select may_return as may from ${h.real('order_payments')} where id = ${String(order)}`) : await h.rows(`select may_give as may from ${h.real('orders')} where id = ${String(order)}`))[0]!['may']);
  const ask = (attempt: PaymentAttempt, amount: string, what: string) => requestRefund(deps, { attemptId: attempt.id, amount, reason: 'requested_by_customer', note: null, key: `${what}-${dialect}-${kind}-${String(n)}`.padEnd(20, 'x'), requestedBy: 'usr_1' });
  const now = async (attempt: PaymentAttempt) => (await paymentAttemptsRepo(h.meta).byId(attempt.id))!;
  const flag = async (attempt: PaymentAttempt) => {
    const it = await now(attempt);
    return attemptFlag(it, Date.now(), await owedLeft(h.meta, it));
  };
  const refunds = async (attempt: PaymentAttempt) => (await refundsRepo(h.meta).forAttempt(attempt.id)).map((one) => ({ state: one.state, amount: Number(one.amount), problem: one.problemCode, applied: one.appliedAt !== null, flag: refundFlag(one)?.reason ?? null }));
  /** A refund somebody makes in the payment service's own dashboard, heard by its event. */
  const said = async (attempt: PaymentAttempt) => (await refunds(attempt)).map((one) => [one.state, one.problem]);
  const atService = async (order: number, attempt: PaymentAttempt, amount: string, over: Partial<RefundDeps> = {}) => {
    const ref = `re_there_${String(order)}_${String(Object.keys(at).length)}`;
    at[ref] = { status: 'succeeded', amount, paymentRef: attempt.paymentRef! };
    return refundEvent({ ...deps, ...over }, { provider: 'fakepay', mode: 'live', refundRef: ref });
  };
  const only = (...kinds: Kind[]) => it.skipIf(!available || !kinds.includes(kind));

  only('total')('is not sent where nothing is left, and says how much was paid and went back', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '50.00');
    expect(await ask(attempt, '50.00', 'all')).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT', limit: { paid: '50.00', gone: '50.00', fits: '0.00' } } });
    expect(asked).toEqual([]);
    expect(await refunds(attempt)).toEqual([]);
    expect(Number(refundableOf(await now(attempt)))).toBe(50);
    expect([await refunded(order), await may(order)]).toEqual([0, 0]);
  });

  only('total')('says what still fits, sends no smaller sum by itself, and sends it when asked', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '20.00');
    expect(await ask(attempt, '50.00', 'whole')).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT', limit: { paid: '50.00', gone: '20.00', fits: '30.00' } } });
    expect(asked).toEqual([]);
    expect(await ask(attempt, '30.00', 'rest')).toMatchObject({ ok: true });
    expect(asked).toHaveLength(1);
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 30, problem: null, applied: true, flag: null }]);
    expect([await refunded(order), await may(order)]).toEqual([30, 0]);
  });

  only('total')('counts a refund of the same moment: two together never go past the limit', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '20.00');
    const both = await Promise.all([ask(attempt, '20.00', 'one'), ask(attempt, '20.00', 'two')]);
    expect(both.filter((one) => one.ok)).toHaveLength(1);
    expect(both.find((one) => !one.ok)).toMatchObject({ refusal: { code: 'OVER_LIMIT', limit: { paid: '50.00', gone: '40.00', fits: '10.00' } } });
    expect(asked).toHaveLength(1);
    expect(await may(order)).toBe(10);
  });

  only('total', 'row')('by itself, is kept back and put before a person, with the figures', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '20.00');
    expect(await giveAutoRefund(deps, attempt.id)).toBe('refused');
    expect(asked).toEqual([]);
    expect(await flag(attempt)).toMatchObject({ code: 'refund-owed', limit: { paid: '50.00', gone: '20.00', fits: '30.00' } });
    expect(await flag(attempt)).not.toHaveProperty('said');
    expect(Number(((await flag(attempt)) as { owed?: string }).owed)).toBe(50);
    if (kind === 'row') return expect(await h.rows(`select id from ${h.real('order_refunds')} where payment_id = ${String(order)}`)).toHaveLength(1);
    // What still fits is sent by a person: the rest is said as it stands then.
    expect(await ask(attempt, '30.00', 'rest')).toMatchObject({ ok: true });
    expect(await flag(attempt)).toMatchObject({ code: 'refund-owed', limit: { paid: '50.00', gone: '50.00', fits: '0.00' } });
    expect(Number(((await flag(attempt)) as { owed?: string }).owed)).toBe(20);
    return undefined;
  });

  only('total')('a refund owed that grows says its figures as they stand, with what went back since', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '20.00');
    const owes = (sum: string) => ({ marked: () => false, raises: true as const, amount: async () => sum, reason: async () => null, message: () => 'owed' });
    expect(await markOwed(deps, attempt.id, owes('40.00'))).toBe('marked');
    expect(await flag(attempt)).toMatchObject({ code: 'refund-owed', owed: '40.00', limit: { paid: '50.00', gone: '20.00', fits: '30.00' } });
    expect(await ask(attempt, '30.00', 'rest')).toMatchObject({ ok: true });
    expect(await flag(attempt)).toMatchObject({ code: 'refund-owed', owed: '10.00', limit: { paid: '50.00', gone: '50.00', fits: '0.00' } });
    await markOwed(deps, attempt.id, owes('20.00'));
    expect(await flag(attempt)).toMatchObject({ code: 'refund-owed', owed: '20.00', limit: { paid: '50.00', gone: '50.00', fits: '0.00' } });
  });

  only('total', 'row')('made at the payment service, is written past the limit and shown to a person', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '50.00');
    await atService(order, attempt, '50.00');
    expect([await refunded(order), await may(order)]).toEqual([50, -50]);
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 50, problem: 'OVER_LIMIT', applied: true, flag: 'OVER_LIMIT' }]);
    // Said once: nothing is left to try again.
    expect(await pickUpRefunds(deps)).toBe(0);
  });

  only('total', 'row')('a mark that a refund is owed goes once the money has gone, even past the limit', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '50.00');
    expect(await giveAutoRefund(deps, attempt.id)).toBe('refused');
    expect(await flag(attempt)).toMatchObject({ code: 'refund-owed', limit: { fits: '0.00' } });
    await atService(order, attempt, '50.00');
    expect(await flag(attempt)).toBeNull();
    expect(await refunded(order)).toBe(50);
  });

  only('total')('on its way while somebody gives it back by hand, is written when it is done, and unflagged when it fails after all', async () => {
    const { order, attempt } = await paid();
    answer = 'pending';
    const made = await ask(attempt, '50.00', 'later');
    answer = 'succeeded';
    if (!made.ok) throw new Error('refused');
    await byHand(order, '50.00');
    at[made.refund.providerRefundId!]!.status = 'succeeded';
    await job({ provider: 'fakepay', mode: 'live', refundRef: made.refund.providerRefundId } as never);
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 50, problem: 'OVER_LIMIT', applied: true, flag: 'OVER_LIMIT' }]);
    expect(await may(order)).toBe(-50);
    at[made.refund.providerRefundId!]!.status = 'failed';
    await settleRefund(deps, made.refund.id);
    expect((await refunds(attempt))[0]).toMatchObject({ state: 'failed', problem: null });
    expect([await refunded(order), await may(order)]).toEqual([0, 0]);
    expect(asked).toHaveLength(1);
  });

  only('total', 'row')('taken by the bank after a lost dispute, is written past the limit', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '30.00');
    await disputeEvent(deps, attempt, { type: 'charge.dispute.closed', occurredAt: Date.now(), dispute: { status: 'lost', amount: '50.00', currency: 'EUR' } as never });
    expect([await refunded(order), await may(order)]).toEqual([50, -30]);
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 50, problem: 'OVER_LIMIT', applied: true, flag: 'OVER_LIMIT' }]);
  });

  only('total', 'row')('left unwritten by an earlier version, is written once by the sweep, and shown', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '50.00');
    // As it stood: the app's limit refused the record, every time.
    const refusing = { ...w.writes, update: () => Promise.reject(new Error('That is more than the balance.')) } as NonNullable<RefundDeps['writes']>;
    await atService(order, attempt, '50.00', { writes: refusing });
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 50, problem: 'NOT_WRITTEN', applied: false, flag: 'NOT_WRITTEN' }]);
    queued.length = 0;
    expect(await pickUpRefunds(deps)).toBe(1);
    await job(queued[0] as never);
    expect(await refunded(order)).toBe(50);
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 50, problem: 'OVER_LIMIT', applied: true, flag: 'OVER_LIMIT' }]);
    expect(await pickUpRefunds(deps)).toBe(0);
    expect(asked).toEqual([]);
  });

  only('total')('is sent, and written, where the limit cannot be asked', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '50.00');
    const real = createWriteService(writeStores(h.meta));
    let first = true;
    const stumbling = {
      ...real,
      update: (input: Parameters<typeof real.update>[0]) => {
        if (!first) return real.update(input);
        first = false;
        return Promise.reject(new Error('the database was away'));
      },
    } as NonNullable<RefundDeps['writes']>;
    const sent = await requestRefund({ ...deps, writes: stumbling }, { attemptId: attempt.id, amount: '50.00', reason: 'requested_by_customer', note: null, key: `away-${dialect}`.padEnd(20, 'x'), requestedBy: 'usr_1' });
    expect(sent).toMatchObject({ ok: true });
    expect(asked).toHaveLength(1);
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 50, problem: 'OVER_LIMIT', applied: true, flag: 'OVER_LIMIT' }]);
  });

  only('free', 'ruled')('of an app without a limit goes as it always did', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '50.00');
    expect(await ask(attempt, '20.00', 'part')).toMatchObject({ ok: true });
    expect(await ask(attempt, '30.00', 'rest')).toMatchObject({ ok: true });
    expect(asked).toHaveLength(2);
    expect(await refunded(order)).toBe(50);
    expect((await refunds(attempt)).map((one) => [one.problem, one.applied])).toEqual([
      [null, true],
      [null, true],
    ]);
  });

  only('ticket')('is written on a payment whose ticket is closed, and nobody else may', async () => {
    const { order, attempt } = await paid();
    await atService(order, attempt, '20.00');
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 20, problem: null, applied: true, flag: null }]);
    expect(await refunded(order)).toBe(20);
    expect(Number((await h.rows(`select taken_left from ${h.real('orders')} where id = ${String(order)}`))[0]!['taken_left'])).toBe(35);
    await disputeEvent(deps, await now(attempt), { type: 'charge.dispute.closed', occurredAt: Date.now(), dispute: { status: 'lost', amount: '30.00', currency: 'EUR' } as never });
    expect(await refunded(order)).toBe(50);
    await expect(w.update('order_payments', order, { refunded_elsewhere: '1.00' }, engine)).rejects.toMatchObject({ code: 'RECORD_LOCKED' });
    // A payment taken by hand on that ticket: locked for a person, who gets no way past it by saying that money moved.
    await expect(w.update('order_payments', 7000 + order, { amount: '1.00' })).rejects.toMatchObject({ code: 'RECORD_LOCKED' });
    await expect(w.update('order_payments', 7000 + order, { amount: '1.00' }, { ...w.desk, moneyMoved: { passed: [] } })).rejects.toMatchObject({ code: 'RECORD_LOCKED' });
  });

  only('row', 'ticket')('a cent past what was paid, beside a refund of the app’s own, is written whole and shown to a person', async () => {
    const { order, attempt } = await paid('13.86');
    const row = { id: 8000 + order, payment_id: order, amount: '4.12', method: 'online' };
    await w.create('order_refunds', row, engine);
    expect(await askAppRefund(deps, { connectionId: h.connectionId, table: w.targetOf('order_refunds').table.id, rowKey: String(row.id) })).toBe('asked');
    await atService(order, attempt, '9.75');
    // The app is told every cent that no refund row of its own says.
    expect(await refunded(order)).toBe(9.75);
    expect((await refunds(attempt)).map((one) => [one.amount, one.problem, one.applied])).toEqual([
      [4.12, null, true],
      [9.75, 'MORE_THAN_PAID', true],
    ]);
    expect(await pickUpRefunds(deps)).toBe(0);
  });

  only('free')('past what was paid, a payment’s own total says what was paid, and a person is shown the rest', async () => {
    const { order, attempt } = await paid('13.86');
    expect(await ask(attempt, '4.12', 'part')).toMatchObject({ ok: true });
    await atService(order, attempt, '9.75');
    expect(await refunded(order)).toBe(13.86);
    expect((await refunds(attempt)).map((one) => [one.amount, one.problem, one.applied])).toEqual([
      [4.12, null, true],
      [9.75, 'MORE_THAN_PAID', true],
    ]);
  });

  only('ticket')('asked by a refund row of the app, is stamped on it though the ticket is closed', async () => {
    const { order, attempt } = await paid();
    expect(await giveAutoRefund(deps, attempt.id)).toBe('refunded');
    expect((await h.rows(`select refund_state, amount from ${h.real('order_refunds')} where payment_id = ${String(order)}`)).map((row) => [row['refund_state'], Number(row['amount'])])).toEqual([['done', 50]]);
    expect(await refunded(order)).toBe(0);
    expect(asked).toHaveLength(1);
  });

  only('total', 'row')('that fails after it was flagged, on a server that stops before it says so, is taken off the record by the sweep', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '50.00');
    await atService(order, attempt, '50.00');
    const refund = (await refundsRepo(h.meta).forAttempt(attempt.id))[0]!;
    expect(refund.problemCode).toBe('OVER_LIMIT');
    // As the service's word is kept, and nothing after it.
    await refundsRepo(h.meta).move(refund.id, 'failed', { failureMessage: null });
    queued.length = 0;
    expect(await pickUpRefunds(deps)).toBe(1);
    await job(queued[0] as never);
    expect([await refunded(order), await may(order)]).toEqual([0, 0]);
    expect(await said(attempt)).toEqual([['failed', null]]);
    expect(await pickUpRefunds(deps)).toBe(0);
  });

  only('total')('a server that stops between the record and its mark has said already that a person is to look', async () => {
    const { order, attempt } = await paid();
    await byHand(order, '50.00');
    const real = createWriteService(writeStores(h.meta));
    const stops = {
      ...real,
      update: async (input: Parameters<typeof real.update>[0]) => {
        await real.update(input);
        throw new Error('the server stopped');
      },
    } as NonNullable<RefundDeps['writes']>;
    await atService(order, attempt, '50.00', { writes: stops });
    expect(await refunded(order)).toBe(50);
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 50, problem: 'OVER_LIMIT', applied: false, flag: 'OVER_LIMIT' }]);
    queued.length = 0;
    expect(await pickUpRefunds(deps)).toBe(1);
    await job(queued[0] as never);
    expect(await refunds(attempt)).toEqual([{ state: 'succeeded', amount: 50, problem: 'OVER_LIMIT', applied: true, flag: 'OVER_LIMIT' }]);
    expect(await pickUpRefunds(deps)).toBe(0);
  });

  only('two')('is not sent where no money is left, whatever a limit that counts something else says', async () => {
    const { order, attempt } = await paid();
    await w.update('orders', order, { points: '100.00' });
    await byHand(order, '50.00');
    expect(await ask(attempt, '50.00', 'all')).toMatchObject({ ok: false, refusal: { code: 'OVER_LIMIT', limit: { paid: '50.00', gone: '50.00', fits: '0.00' } } });
    expect(asked).toEqual([]);
  });

  only('two')('past only a limit that counts something else, is sent and written as ever, and shown', async () => {
    const { order, attempt } = await paid();
    await w.update('orders', order, { points: '100.00' });
    expect(await ask(attempt, '50.00', 'all')).toMatchObject({ ok: true });
    expect(asked).toHaveLength(1);
    expect(await refunded(order)).toBe(50);
    expect(await said(attempt)).toEqual([['succeeded', 'OVER_LIMIT']]);
  });

  only('due')('that brings an order paid too much nearer to what is due is no fault', async () => {
    const { order, attempt } = await paid();
    // The order was made smaller since: 30.00 too much is paid.
    await h.rows(`update ${h.real('orders')} set total = 20, due = -30 where id = ${String(order)}`);
    await atService(order, attempt, '10.00');
    expect(await refunded(order)).toBe(10);
    expect(Number((await h.rows(`select due from ${h.real('orders')} where id = ${String(order)}`))[0]!['due'])).toBe(-20);
    expect(await said(attempt)).toEqual([['succeeded', null]]);
  });

  only('dated')('told by a dated row, moves the payment on only as the app allows, and is told all the same', async () => {
    const events = async (order: number) => (await h.rows(`select kind, amount from ${h.real('money_events')} where payment_id = ${String(order)} order by id`)).map((row) => [row['kind'], Number(row['amount'])]);
    const stage = async (order: number) => (await h.rows(`select stage from ${h.real('order_payments')} where id = ${String(order)}`))[0]!['stage'];
    const first = await paid();
    await atService(first.order, first.attempt, '20.00');
    expect([await stage(first.order), await events(first.order)]).toEqual(['back', [['refund', 20]]]);
    // Settled has no way to `back`: the row is written, the payment stays where it is.
    const second = await paid();
    await w.update('order_payments', second.order, { stage: 'settled' }, engine);
    const warn = vi.fn();
    await atService(second.order, second.attempt, '20.00', { log: { warn } as never });
    expect(warn.mock.calls.map(([about]) => (about as { refused: string[] }).refused)).toEqual([[expect.stringMatching(/^STATE_MOVE_REFUSED: /)]]);
    expect([await stage(second.order), await events(second.order), await refunded(second.order)]).toEqual(['settled', [['refund', 20]], 20]);
    expect(await refunds(second.attempt)).toEqual([{ state: 'succeeded', amount: 20, problem: null, applied: true, flag: null }]);
  });

  only('dated', 'stamped')('past a limit that hears of it only afterwards, is sent and written as ever, and shown to a person', async () => {
    const { order, attempt } = await paid();
    await w.update('order_payments', order, { by_hand: '20.00' }, engine);
    if (kind === 'dated') await atService(order, attempt, '50.00');
    else expect(await giveAutoRefund(deps, attempt.id)).toBe('refunded');
    expect(Number((await h.rows(`select may_return from ${h.real('order_payments')} where id = ${String(order)}`))[0]!['may_return'])).toBe(-20);
    expect(await said(attempt)).toEqual([['succeeded', 'OVER_LIMIT']]);
    // Followed again, it still says so.
    await followRecord(deps, attempt.id);
    expect(await said(attempt)).toEqual([['succeeded', 'OVER_LIMIT']]);
    const refund = (await refundsRepo(h.meta).forAttempt(attempt.id))[0]!;
    at[refund.providerRefundId!]!.status = 'failed';
    await settleRefund(deps, refund.id);
    expect(await said(attempt)).toEqual([['failed', null]]);
  });

  only('ruled')('is written past a rule on who may change it; a person is held to the rule', async () => {
    const { order, attempt } = await paid();
    await atService(order, attempt, '50.00');
    expect(await refunded(order)).toBe(50);
    await w.create('order_payments', { id: 7000 + order, order_id: order, amount: '5.00', method: 'online' });
    await expect(w.update('order_payments', 7000 + order, { refunded: '1.00' })).rejects.toMatchObject({ code: 'COLUMN_FORBIDDEN' });
    await expect(w.update('order_payments', 7000 + order, { refunded: '1.00' }, { ...w.desk, moneyMoved: { passed: [] } })).rejects.toMatchObject({ code: 'COLUMN_FORBIDDEN' });
  });

  only('total', 'row')('a person’s own refund stays within the limit', async () => {
    const { order } = await paid();
    await byHand(order, '50.00');
    await expect(byHand(order, '1.00', 9000 + order)).rejects.toMatchObject({ code: 'BALANCE_EXCEEDED' });
    const moved: WriteContext = { ...w.desk, moneyMoved: { passed: [] } };
    await expect(kind === 'row' ? w.create('order_refunds', { id: 9000 + order, payment_id: order, amount: '1.00', method: 'cash' }, moved) : w.create('order_payments', { id: 9000 + order, order_id: order, kind: 'given_back', amount: '1.00', method: 'cash' }, moved)).rejects.toMatchObject({ code: 'BALANCE_EXCEEDED' });
  });
});
