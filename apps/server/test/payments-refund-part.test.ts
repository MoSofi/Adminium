// SPDX-License-Identifier: MIT
/**
 * A MOVE THAT GIVES BACK A PART (`refundOn.amount`), under both refund models and on three databases: the sum is what
 * the app's own formula says on the row the move left. Nothing says nothing; never more than was paid; the newest
 * online payment first; what was given back since counts; what was not paid online is a person's, marked with its sum.
 */
import { providerError, type ProviderError, type RefundState } from '@adminium/add-on-contracts';
import { notificationsRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Row } from '../src/crud/mask.js';
import { createPayableSources } from '../src/payments/payables.js';
import { createRefundMoveWatch, REFUND_OWED, registerAutoRefundHandler } from '../src/payments/refund-moves.js';
import { disputeEvent, requestRefund, settleRefund, type RefundDeps } from '../src/payments/refunds.js';
import { heardRefundFailed, registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { disputeMoved, tellOwed } from '../src/payments/owed.js';
import { owedLeft } from '../src/payments/still-owed.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string, rules?: Doc) => ({ ref, type: 'decimal', scale: 2, default: 0, ...(rules === undefined ? {} : { rules }) });

/** Trips: cancelled, a trip gives back what was paid less its fee, and never less than nothing. */
function trips(model: 'rows' | 'column'): Doc {
  const m = invoicingManifest([
    { ref: 'trips', columns: [id, { ref: 'number', type: 'text', maxLength: 40, nullable: true }, money('total'), money('balance'), money('paid'), money('fee'), { ref: 'status', type: 'enum', enum: ['held', 'booked', 'cancelled'], default: 'booked' }, money('to_return', { formula: { if: [{ eq: ['status', 'cancelled'] }, { max: [0, { sub: ['paid', 'fee'] }] }, 0] } })] },
    {
      ref: 'trip_payments',
      columns: [id, { ref: 'trip_id', type: 'fk', references: 'trips' }, money('amount'), { ref: 'method', type: 'enum', enum: ['transfer', 'online'], default: 'transfer' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, { ref: 'paid_on', type: 'date', nullable: true }, { ref: 'voided', type: 'bool', default: false }, money('refunded')],
    },
    ...(model === 'rows'
      ? [{ ref: 'trip_refunds', columns: [id, { ref: 'payment_id', type: 'fk', references: 'trip_payments' }, money('amount'), { ref: 'method', type: 'enum', enum: ['transfer', 'online'], default: 'transfer' }, { ref: 'provider_ref', type: 'text', maxLength: 255, nullable: true }, { ref: 'refund_state', type: 'text', maxLength: 16, nullable: true }] }]
      : []),
  ]);
  m['key'] = 'trips';
  m['compatibility'] = { minAdminiumVersion: '0.4.16' };
  (m['pages'] as { bindings: Record<string, string> }[])[0]!.bindings = { rows: 'trips' };
  m['payments'] = {
    payables: [
      {
        table: 'trips',
        label: 'number',
        amount: { column: 'total' },
        currency: { fixed: 'EUR' },
        due: { column: 'balance' },
        status: { column: 'status', paid: 'booked', from: ['held'] },
        payments: { kind: 'table', table: 'trip_payments', link: 'trip_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', voided: 'voided', ...(model === 'rows' ? { refundedElsewhere: 'refunded' } : { refunded: 'refunded' }) },
        refunds: model === 'rows' ? { model, table: 'trip_refunds', payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'provider_ref', state: 'refund_state', auto: { values: { method: 'online' } } } : { model },
        refundOn: { moves: [{ from: ['booked'], to: 'cancelled', by: ['customer', 'refund-right'] }], amount: { column: 'to_return' } },
      },
    ],
  };
  return m;
}

const CASES = LEGS.flatMap(([dialect, available]) => (['rows', 'column'] as const).map((model) => [dialect, model, available] as const));

describe.each(CASES)('a move that gives back a part — %s, the %s model', (dialect, model, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  let manager: string;
  let sent: { paymentRef: string; amount: string }[];
  let given: (input: { paymentRef: string; amount: string; currency: string }) => RefundState | ProviderError;
  let later: (ref: string) => RefundState | ProviderError;
  const queued: { kind: string; payload: Doc }[] = [];
  const seen = new Set<string>();
  let n = 0;

  const state = (status: RefundState['status'], failureMessage: string | null = null) => (input: { paymentRef: string; amount: string; currency: string }) =>
    ({ ok: true, ref: `re_${String(sent.length)}_${input.paymentRef}`, paymentRef: input.paymentRef, status, amount: input.amount, currency: input.currency, failureMessage }) as RefundState;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, trips(model));
    w = await writerFor(h);
    const person = await usersRepo(h.meta).create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
    await rolesRepo(h.meta).assignToUser(person.id, ((await rolesRepo(h.meta).findBySlug('super-admin')) ?? (await rolesRepo(h.meta).create({ slug: 'super-admin', name: 'Super admin' }))).id);
    manager = person.id;
    sent = [];
    given = state('succeeded');
    const provider = { refund: async (input: { paymentRef: string; amount: string; currency: string }) => (sent.push({ paymentRef: input.paymentRef, amount: input.amount }), given(input)), refundStatus: async (ref: string) => later(ref) };
    deps = {
      meta: h.meta,
      sources: createPayableSources({ meta: h.meta, manager: h.manager }),
      providerFor: async () => ({ ok: true, provider }) as never,
      enqueue: async (job) => void queued.push(job as never),
      notices: { meta: h.meta },
      onMoneyMoved: async (attempt, failing) => (failing === undefined ? undefined : heardRefundFailed(attempt, failing)),
    };
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  const byId = async (one: string) => (await paymentAttemptsRepo(h.meta).byId(one))!;
  /** A trip, paid online by these sums, the oldest first, and by others outside. */
  const trip = async (online: readonly string[], fee: string, outside: readonly string[] = [], currency = 'EUR'): Promise<{ trip: number; ids: string[] }> => {
    n += 1;
    const [key, attempts, ids] = [700 + n, paymentAttemptsRepo(h.meta), [] as string[]];
    const all = [...online, ...outside].reduce((sum, one) => sum + Number(one), 0);
    await h.rows(`insert into ${h.real('trips')} (id, number, total, balance, paid, fee, status, to_return) values (${String(key)}, 'T-${String(key)}', ${String(all)}, 0, ${String(all)}, ${fee}, 'booked', 0)`);
    for (const [nth, amount] of online.entries()) {
      const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('trips').table.id, rowKey: String(key) }, payableLabel: `T-${String(key)}`, amount, currency, linkId: null, nonce: `part-${model}-${dialect}-${String(n)}-${String(nth)}`.padEnd(22, 'x'), createdBy: null }))!;
      await attempts.move(made.id, 'open', { providerRef: `cs_${made.id}` });
      await attempts.move(made.id, 'succeeded', { takenAmount: amount, takenCurrency: currency, paymentRef: `pi_${String(n)}_${String(nth)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
      await attempts.move(made.id, 'recording', {});
      await attempts.move(made.id, 'recorded', { recordedKey: `row:${w.targetOf('trip_payments').table.id}:${String(key * 10 + nth)}`, recordedAt: Date.now() });
      await h.meta.db.updateTable('adminium_payment_attempts').set({ createdAt: Date.now() - 100_000 + nth * 1000 } as never).where('id', '=', made.id).execute();
      await h.rows(`insert into ${h.real('trip_payments')} (id, trip_id, amount, method, payment_ref) values (${String(key * 10 + nth)}, ${String(key)}, ${amount}, 'online', '${made.id}')`);
      ids.push(made.id);
    }
    for (const [nth, amount] of outside.entries()) await h.rows(`insert into ${h.real('trip_payments')} (id, trip_id, amount, method) values (${String(key * 10 + 5 + nth)}, ${String(key)}, ${amount}, 'transfer')`);
    return { trip: key, ids };
  };
  /** The trip is cancelled, by a real save: what the watch reads is the row as that save left it. */
  const cancel = async (key: number, by: 'customer' | 'staff' = 'customer'): Promise<Row> => {
    const failed: unknown[] = [];
    const watch = createRefundMoveWatch({ ...deps, warn: (fields) => void failed.push(fields['err']) });
    let after: Row = {};
    await w.writes.update({
      target: w.targetOf('trips'),
      pk: { id: key },
      values: { status: 'cancelled' },
      context: w.desk,
      announce: async (outcome) => {
        after = outcome.after as Row;
        const request = by === 'staff' ? { user: { id: 'usr_kim' }, can: async () => false } : null;
        await watch.onRecordEvent({ connectionId: h.connectionId, table: w.targetOf('trips').table, action: 'update', before: { ...after, status: 'booked', to_return: 0 }, after, origin: by === 'staff' ? 'dashboard' : 'public', request: request as unknown as FastifyRequest } as never);
      },
    });
    expect(failed).toEqual([]);
    return after;
  };
  /** Every job queued, run as the worker runs them, until none is left. */
  const jobs = async () => {
    const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
    const registry = { registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never;
    registerWithdrawalHandlers(registry, deps as never);
    registerAutoRefundHandler(registry, deps);
    for (let turn = 0; turn < 30; turn += 1) {
      const kept = (await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', 'in', Object.keys(handlers)).execute()).filter((one) => !seen.has(one.id));
      for (const one of kept) seen.add(one.id);
      const now = [...queued.splice(0), ...kept.map((one) => ({ kind: one.kind, payload: (typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload) as Doc }))];
      if (now.length === 0) return;
      for (const one of now) await handlers[one.kind]?.(one.payload, { attempt: 1, maxAttempts: 20 });
    }
    expect.fail('the jobs never end');
  };
  const refunds = async (one: string) => (await refundsRepo(h.meta).forAttempt(one)).map((row) => `${row.source} ${row.amount} ${row.state}`);
  const told = async (key: number) => (await notificationsRepo(h.meta).listForUser(manager, { limit: 500 })).filter((one) => String(one.kind).startsWith('payments.') && new RegExp(`T-${String(key)}\\b`).test(String(one.body))).map((one) => `${String(one.title)}: ${String(one.body)}`);

  it.skipIf(!available)('gives back what the formula says on the row the move left, once, and owes nothing more', async () => {
    given = state('succeeded');
    const { trip: key, ids } = await trip(['200.00'], '160.00');
    expect(Number((await cancel(key))['to_return'])).toBe(40);
    // Changed by hand before the job ran: the sum is the move's.
    await h.rows(`update ${h.real('trips')} set to_return = 200 where id = ${String(key)}`);
    await jobs();
    expect(await refunds(ids[0]!)).toEqual(['auto 40.00 succeeded']);
    expect((await byId(ids[0]!)).problem).toBeNull();
    if (model === 'rows') expect((await h.rows(`select amount, refund_state from ${h.real('trip_refunds')} where payment_id = ${String(key * 10)}`)).map((row) => [Number(row['amount']), row['refund_state']])).toEqual([[40, 'done']]);
    // The job once more, as after a restart: nothing more is sent.
    queued.push({ kind: 'payments.auto-refund', payload: { attemptId: ids[0]!, since: Date.now(), owed: { amount: '40.00', since: Date.now() - 60_000 } } });
    await jobs();
    expect(await refunds(ids[0]!)).toEqual(['auto 40.00 succeeded']);
    expect((await byId(ids[0]!)).problem).toBeNull();
  });

  it.skipIf(!available)('nothing in the column gives nothing back, and nothing is owed, whoever cancels', async () => {
    for (const by of ['customer', 'staff'] as const) {
      const { trip: key, ids } = await trip(['127.00'], '127.00');
      await cancel(key, by);
      expect(queued).toEqual([]);
      expect([await refunds(ids[0]!), (await byId(ids[0]!)).problem, await told(key)]).toEqual([[], null, []]);
    }
  });

  it.skipIf(!available)('a column that is gone from the row is not nothing: the payment is marked for a person', async () => {
    const { trip: key, ids } = await trip(['90.00'], '50.00');
    const { to_return: _gone, ...after } = { ...(await h.rows(`select * from ${h.real('trips')} where id = ${String(key)}`))[0]!, status: 'cancelled' } as Row;
    await createRefundMoveWatch(deps).onRecordEvent({ connectionId: h.connectionId, table: w.targetOf('trips').table, action: 'update', before: { ...after, status: 'booked' }, after, origin: 'public', request: null } as never);
    await jobs();
    expect(await refunds(ids[0]!)).toEqual([]);
    expect((await byId(ids[0]!)).problem).toMatchObject({ code: 'REFUND_OWED' });
  });

  it.skipIf(!available)('takes the newest payment first, then the one before it', async () => {
    const { trip: key, ids } = await trip(['100.00', '30.00'], '80.00');
    await cancel(key);
    await jobs();
    expect(await Promise.all(ids.map(refunds))).toEqual([['auto 20.00 succeeded'], ['auto 30.00 succeeded']]);
    expect([(await byId(ids[0]!)).problem, (await byId(ids[1]!)).problem]).toEqual([null, null]);
  });

  it.skipIf(!available)('never gives more than is left of what was paid', async () => {
    const { trip: key, ids } = await trip(['50.00'], '0');
    // Twenty went back before the trip was cancelled: thirty are left, whatever the column says.
    await refundsRepo(h.meta).create({ attemptId: ids[0]!, paymentId: null, provider: 'fakepay', mode: 'live', paymentRef: (await byId(ids[0]!)).paymentRef!, amount: '20.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: `early-${ids[0]!}`, source: 'provider', requestedBy: null, state: 'succeeded', providerRefundId: `re_early_${ids[0]!}` });
    await h.meta.db.updateTable('adminium_refunds').set({ createdAt: Date.now() - 50_000 } as never).where('attemptId', '=', ids[0]!).execute();
    expect(await paymentAttemptsRepo(h.meta).commitRefund(ids[0]!, (await byId(ids[0]!)).refundCommitted, '20.00')).toBe(true);
    await h.rows(`update ${h.real('trips')} set paid = 90 where id = ${String(key)}`);
    await cancel(key);
    await jobs();
    expect((await refunds(ids[0]!)).sort()).toEqual(['auto 30.00 succeeded', 'provider 20.00 succeeded']);
    // The rest was never paid: it is nobody's.
    expect([(await byId(ids[0]!)).problem, (await told(key)).filter((one) => one.startsWith('A refund is owed'))]).toEqual([null, []]);
  });

  it.skipIf(!available)('writes the sum as its currency is written', async () => {
    const { trip: key, ids } = await trip(['5000'], '3749.50', [], 'JPY');
    await cancel(key);
    await jobs();
    expect(sent.at(-1)).toMatchObject({ amount: '1251' });
    expect((await refunds(ids[0]!))).toHaveLength(1);
  });

  it.skipIf(!available)('refused by the service: its part alone is owed and told, and what staff give back since lowers it', async () => {
    given = () => providerError('REFUND_REFUSED', 'Not before Monday.');
    const { trip: key, ids } = await trip(['127.00'], '63.50');
    await cancel(key);
    await jobs();
    given = state('succeeded');
    expect(attemptFlag(await byId(ids[0]!))).toMatchObject({ code: 'refund-owed', owed: '63.50', said: 'Not before Monday.' });
    expect(await told(key)).toEqual([expect.stringMatching(/^A refund is owed: .*63\.50/)]);
    await jobs();
    expect(await refunds(ids[0]!)).toEqual(['auto 63.50 failed']);
    if (model === 'rows') return;
    expect(await requestRefund(deps, { attemptId: ids[0]!, amount: '63.50', reason: 'requested_by_customer', note: null, key: `staff-${ids[0]!}`, requestedBy: manager })).toMatchObject({ ok: true });
    await jobs();
    expect((await byId(ids[0]!)).problem).toBeNull();
  });

  it.skipIf(!available)('taken, and failed days later: that part is owed again, and nothing is sent a second time', async () => {
    given = state('pending');
    const { trip: key, ids } = await trip(['100.00', '30.00'], '80.00');
    await cancel(key);
    await jobs();
    given = state('succeeded');
    const [row] = await refundsRepo(h.meta).forAttempt(ids[1]!);
    later = (ref) => ({ ok: true, ref, paymentRef: row!.paymentRef, status: 'failed', amount: '30.00', currency: 'EUR', failureMessage: 'The card was closed.' }) as RefundState;
    const before = sent.length;
    await settleRefund(deps, row!.id);
    await jobs();
    expect(sent).toHaveLength(before);
    expect((await byId(ids[1]!)).problem).toMatchObject({ code: REFUND_OWED, amount: '30.00' });
    expect((await byId(ids[0]!)).problem).toBeNull();
    expect((await told(key)).filter((one) => one.startsWith('A refund is owed'))).toHaveLength(1);
  });

  it.skipIf(!available)('cancelled by somebody who may not refund: the sum is owed on its payments, and nothing is asked for', async () => {
    const { trip: key, ids } = await trip(['100.00', '30.00'], '80.00');
    await cancel(key, 'staff');
    expect(queued).toEqual([]);
    expect([(await byId(ids[0]!)).problem, (await byId(ids[1]!)).problem]).toEqual([expect.objectContaining({ code: REFUND_OWED, amount: '20.00' }), expect.objectContaining({ code: REFUND_OWED, amount: '30.00' })]);
    expect(await told(key)).toHaveLength(2);
  });

  it.skipIf(!available || model === 'rows')('given back by staff on one payment, and that fails: both owe their part again', async () => {
    const { trip: key, ids } = await trip(['100.00', '30.00'], '80.00');
    await cancel(key, 'staff');
    given = state('pending');
    expect(await requestRefund(deps, { attemptId: ids[0]!, amount: '50.00', reason: 'requested_by_customer', note: null, key: `staff-all-${ids[0]!}`, requestedBy: manager })).toMatchObject({ ok: true });
    given = state('succeeded');
    await jobs();
    expect([(await byId(ids[0]!)).problem, (await byId(ids[1]!)).problem]).toEqual([null, null]);
    const [row] = await refundsRepo(h.meta).forAttempt(ids[0]!);
    later = (ref) => ({ ok: true, ref, paymentRef: row!.paymentRef, status: 'failed', amount: '50.00', currency: 'EUR', failureMessage: 'The card was closed.' }) as RefundState;
    await settleRefund(deps, row!.id);
    await jobs();
    expect([(await byId(ids[0]!)).problem, (await byId(ids[1]!)).problem]).toEqual([expect.objectContaining({ amount: '20.00' }), expect.objectContaining({ amount: '30.00' })]);
  });

  it.skipIf(!available || model === 'rows').each(['pending', 'succeeded'] as const)('staff gave it back before the move, and it is not on the record yet (%s): it does not go back twice', async (status) => {
    given = state(status);
    const { trip: key, ids } = await trip(['200.00'], '160.00');
    expect(await requestRefund(deps, { attemptId: ids[0]!, amount: '40.00', reason: 'requested_by_customer', note: null, key: `staff-before-${ids[0]!}`, requestedBy: manager })).toMatchObject({ ok: true });
    // Done, and its write to the record is still to come.
    await h.meta.db.updateTable('adminium_refunds').set({ createdAt: Date.now() - 60_000, appliedAt: null } as never).where('attemptId', '=', ids[0]!).execute();
    given = state('succeeded');
    const before = sent.length;
    await cancel(key);
    await jobs();
    expect(sent).toHaveLength(before);
    expect(await refunds(ids[0]!)).toEqual([`staff 40.00 ${status}`]);
    expect((await byId(ids[0]!)).problem).toBeNull();
    if (status === 'succeeded') return;
    // It fails after all: now nothing went back, and it is owed.
    const [row] = await refundsRepo(h.meta).forAttempt(ids[0]!);
    later = (ref) => ({ ok: true, ref, paymentRef: row!.paymentRef, status: 'failed', amount: '40.00', currency: 'EUR', failureMessage: 'The card was closed.' }) as RefundState;
    await settleRefund(deps, row!.id);
    await jobs();
    const [auto] = (await refundsRepo(h.meta).forAttempt(ids[0]!)).filter((one) => one.source === 'auto');
    expect([auto?.amount ?? null, (await byId(ids[0]!)).problem?.amount ?? null]).toEqual([null, '40.00']);
  });

  it.skipIf(!available || model === 'rows')('told of less while some of it was on its way, and that fails: the managers read the whole sum again', async () => {
    given = () => providerError('REFUND_REFUSED', 'Not now.');
    const { trip: key, ids } = await trip(['200.00'], '185.00');
    await cancel(key);
    await jobs();
    const notices = async () => (await told(key)).filter((one) => one.startsWith('A refund is owed'));
    expect(await notices()).toEqual([expect.stringMatching(/€15(\.00)? /)]);
    given = state('pending');
    expect(await requestRefund(deps, { attemptId: ids[0]!, amount: '3.00', reason: 'requested_by_customer', note: null, key: `staff-three-${ids[0]!}`, requestedBy: manager })).toMatchObject({ ok: true });
    given = state('succeeded');
    expect(await owedLeft(h.meta, await byId(ids[0]!))).toMatch(/^12/);
    // A dispute opens and is won: each time the managers hear what is left at that moment.
    for (const [type, status] of [['created', 'open'], ['closed', 'won']] as const) {
      await new Promise((done) => setTimeout(done, 5));
      await disputeEvent(deps, await byId(ids[0]!), { type: `charge.dispute.${type}`, occurredAt: Date.now(), dispute: { status, amount: '10.00', currency: 'EUR' } } as never);
      await disputeMoved({ meta: h.meta, notices: deps.notices, enqueue: deps.enqueue } as never, ids[0]!);
    }
    await jobs();
    expect((await notices())[0]).toMatch(/€12(\.00)? /);
    const before = (await notices()).length;
    const three = (await refundsRepo(h.meta).forAttempt(ids[0]!)).find((one) => one.source === 'staff')!;
    later = (ref) => ({ ok: true, ref, paymentRef: three.paymentRef, status: 'failed', amount: '3.00', currency: 'EUR', failureMessage: 'The card was closed.' }) as RefundState;
    await new Promise((done) => setTimeout(done, 5));
    await settleRefund(deps, three.id);
    await jobs();
    expect(await owedLeft(h.meta, await byId(ids[0]!))).toMatch(/^15/);
    expect((await notices())[0]).toMatch(/€15(\.00)? /);
    // Once.
    await tellOwed(deps, ids[0]!);
    expect(await notices()).toHaveLength(before + 1);
  });

  it.skipIf(!available)('moved back, and cancelled again: a second sum counts what went back since, and is a person\'s', async () => {
    const { trip: key, ids } = await trip(['200.00'], '160.00');
    await cancel(key);
    await jobs();
    await h.rows(`update ${h.real('trips')} set status = 'booked', fee = 100 where id = ${String(key)}`);
    const before = sent.length;
    await cancel(key);
    await jobs();
    // A payment is refunded by itself once.
    expect(sent).toHaveLength(before);
    expect((await byId(ids[0]!)).problem).toMatchObject({ code: REFUND_OWED, amount: '100.00' });
  });

  it.skipIf(!available)('what online money cannot cover is owed too, with its sum, up to what was paid another way', async () => {
    const { trip: key, ids } = await trip(['50.00'], '10.00', ['80.00']);
    // One transfer was a mistake, and is void: nothing of it was paid.
    await h.rows(`insert into ${h.real('trip_payments')} (id, trip_id, amount, method, voided) values (${String(key * 10 + 9)}, ${String(key)}, 500, 'transfer', ${dialect === 'postgres' ? 'true' : '1'})`);
    await h.rows(`update ${h.real('trips')} set paid = 630 where id = ${String(key)}`);
    await cancel(key);
    await jobs();
    expect(await refunds(ids[0]!)).toEqual(['auto 50.00 succeeded']);
    expect(attemptFlag(await byId(ids[0]!))).toMatchObject({ code: 'refund-owed', byHand: '80.00' });
    expect(attemptFlag(await byId(ids[0]!))).not.toHaveProperty('owed');
    expect((await told(key)).filter((one) => one.startsWith('A refund is owed'))).toEqual([expect.stringMatching(/€80 .*not paid online/)]);
    // Seen to by a person: it stays seen to.
    await paymentAttemptsRepo(h.meta).check(ids[0]!, manager, 'sent by transfer', Date.now());
    await jobs();
    expect((await byId(ids[0]!)).check).not.toBeNull();
  });

  it.skipIf(!available)('both at once: the refused online part and the rest are each said', async () => {
    given = () => providerError('REFUND_REFUSED', 'Not before Monday.');
    const { trip: key, ids } = await trip(['50.00'], '0', ['20.00']);
    await cancel(key);
    await jobs();
    given = state('succeeded');
    expect(attemptFlag(await byId(ids[0]!))).toMatchObject({ code: 'refund-owed', owed: '50.00', byHand: '20.00' });
    expect(await told(key)).toEqual(expect.arrayContaining([expect.stringMatching(/€70 .*Not before Monday/)]));
  });

  it.skipIf(!available)('a payment its service gave no reference for: its part is owed and told, and stays so', async () => {
    const { trip: key, ids } = await trip(['80.00', '50.00'], '30.00', ['40.00']);
    await h.meta.db.updateTable('adminium_payment_attempts').set({ paymentRef: null } as never).where('id', '=', ids[1]!).execute();
    const before = sent.length;
    await cancel(key);
    await jobs();
    expect(sent.slice(before).map((one) => one.amount)).toEqual(['80.00']);
    expect(await refunds(ids[0]!)).toEqual(['auto 80.00 succeeded']);
    // 140.00 in all: the last 10.00 are of the transfer.
    expect(attemptFlag(await byId(ids[1]!))).toMatchObject({ code: 'refund-owed', owed: '50.00' });
    expect(await refundsRepo(h.meta).forAttempt(ids[1]!)).toEqual([]);
    const marks = (await Promise.all(ids.map(byId))).map((one) => attemptFlag(one) as { byHand?: string } | null);
    expect(marks.flatMap((one) => one?.byHand ?? [])).toEqual(['10.00']);
    const owed = (await told(key)).filter((one) => one.startsWith('A refund is owed'));
    expect(owed.join()).toContain('€50.00');
    // Nothing was asked of the service, so it gives no reason.
    expect(owed.join()).not.toContain('No money was taken');
    // Seen to by a person: it stays seen to.
    await paymentAttemptsRepo(h.meta).check(ids[1]!, manager, 'sent by transfer', Date.now());
    const kept = (await byId(ids[1]!)).owedWaits.find((one) => one.kind === 'payments.auto-refund')!;
    queued.push({ kind: kept.kind, payload: kept.payload });
    await jobs();
    expect((await byId(ids[1]!)).check).not.toBeNull();
    expect((await told(key)).filter((one) => one.startsWith('A refund is owed'))).toHaveLength(owed.length);
  });

  it.skipIf(!available).each([['still say it went back', false], ['say that it failed', true]] as const)('a refund of 40.00 was done and then failed, and the books %s: all of the 100.00 goes back', async (_what, undone) => {
    const { trip: key, ids } = await trip(['200.00'], '100.00');
    const appRow = { connectionId: h.connectionId, table: model === 'rows' ? w.targetOf('trip_refunds').table.id : '', rowKey: String(1000 * key) };
    const { refund } = await refundsRepo(h.meta).create({ attemptId: ids[0]!, paymentId: null, provider: 'fakepay', mode: 'live', paymentRef: (await byId(ids[0]!)).paymentRef!, amount: '40.00', currency: 'EUR', reason: 'requested_by_customer', note: null, idempotencyKey: `failed-${ids[0]!}`, source: 'staff', requestedBy: manager, ...(model === 'rows' ? { appRow } : {}) }, Date.now() - 60_000);
    if (model === 'rows') await h.rows(`insert into ${h.real('trip_refunds')} (id, payment_id, amount, method, refund_state) values (${String(1000 * key)}, ${String(key * 10)}, 40, 'online', '${undone ? 'not-sent' : 'done'}')`);
    await h.meta.db.updateTable('adminium_refunds').set({ state: 'failed', appliedAt: Date.now() - 50_000, ...(undone ? { undoneAt: Date.now() - 40_000 } : {}) } as never).where('id', '=', refund.id).execute();
    await h.rows(`update ${h.real('trips')} set paid = ${undone ? '200' : '160'} where id = ${String(key)}`);
    await cancel(key);
    await jobs();
    expect((await refunds(ids[0]!)).filter((one) => one.startsWith('auto'))).toEqual(['auto 100.00 succeeded']);
  });

  it.skipIf(!available).each(['customer', 'staff'] as const)('the sum and its jobs are kept in one step: a server that stops right after loses nobody\'s part (%s)', async (by) => {
    const { trip: key, ids } = await trip(['80.00', '50.00'], '30.00');
    // The server stops as soon as the first payment has its sum: nothing after that step is written.
    const whole = deps;
    let steps = 0;
    const db = new Proxy(h.meta.db, {
      get: (of, name) => {
        const own = Reflect.get(of, name) as unknown;
        if (name === 'transaction') {
          return () => {
            if ((steps += 1) > 1) throw new Error('stopped');
            return of.transaction();
          };
        }
        return typeof own === 'function' ? (own.bind(of) as unknown) : own;
      },
    });
    deps = { ...whole, meta: { ...h.meta, db }, enqueue: async () => Promise.reject(new Error('stopped')) };
    await expect(cancel(key, by)).rejects.toThrow();
    deps = whole;
    expect(steps).toBeGreaterThan(1);
    await jobs();
    if (by === 'customer') for (const one of ids) expect(await refunds(one)).toEqual(['auto 50.00 succeeded']);
    else for (const one of ids) expect(attemptFlag(await byId(one))).toMatchObject({ code: 'refund-owed', owed: '50.00' });
  });

  it.skipIf(!available)('never paid online: the managers are told once, with the sum', async () => {
    const { trip: key } = await trip([], '30.00', ['100.00']);
    await cancel(key);
    expect(queued).toEqual([]);
    expect(await told(key)).toEqual([expect.stringMatching(/^A refund is owed: €70.00 .*not paid online/)]);
  });
});
