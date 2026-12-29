// SPDX-License-Identifier: MIT
/**
 * DATED MONEY EVENTS (plan 92 LA21), on SQLite, Postgres and MySQL.
 *
 * A payment taken online and recorded in the app's own payments table: each
 * refund done (asked in Adminium, or made in the service's dashboard and dated
 * by the service), each refund undone, and a dispute opened and then lost or
 * won becomes one row of the app's events table, dated when the money moved,
 * written once however often the record follows, told to the app's rules as
 * every write is, and never made, changed or deleted by anyone else. A lost
 * dispute's money is its own event, never a refund too. A test payment, and
 * an app that names no events table, write nothing.
 */
import { payableProfilesRepo, paymentAttemptsRepo, refundsRepo, type PaymentAttempt } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { WriteContext } from '../src/crud/write-context.js';
import { createPayableSources } from '../src/payments/payables.js';
import { moneyEventsOf } from '../src/payments/money-events.js';
import { recordAttempt } from '../src/payments/record.js';
import { disputeEvent, followRecord, refundEvent, type RefundDeps } from '../src/payments/refunds.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });
const KINDS = ['refund', 'refund_undone', 'dispute_opened', 'dispute_won', 'dispute_lost'];

function school(): Doc {
  const m = invoicingManifest([
    { ref: 'purchases', columns: [id, { ref: 'number', type: 'text', maxLength: 40, nullable: true }, money('total'), money('balance')] },
    {
      ref: 'payments',
      columns: [id, { ref: 'purchase_id', type: 'fk', references: 'purchases' }, money('amount'), { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, { ref: 'paid_on', type: 'date', nullable: true }, money('refunded'), { ref: 'country', type: 'text', maxLength: 2, nullable: true }, { ref: 'fee', type: 'decimal', scale: 2, nullable: true }],
    },
    {
      ref: 'money_events',
      columns: [
        id,
        { ref: 'payment_id', type: 'fk', references: 'payments' },
        { ref: 'ref', type: 'text', maxLength: 120, unique: true },
        { ref: 'kind', type: 'enum', enum: KINDS },
        money('amount'),
        { ref: 'at', type: 'timestamptz' },
        { ref: 'currency', type: 'text', maxLength: 3, nullable: true },
        { ref: 'source', type: 'text', maxLength: 16, nullable: true },
      ],
    },
  ]);
  m['key'] = 'school';
  m['compatibility'] = { minAdminiumVersion: '0.4.0-rc.17' };
  (m['pages'] as { bindings: Record<string, string> }[])[0]!.bindings = { rows: 'purchases' };
  m['payments'] = {
    payables: [
      {
        table: 'purchases',
        label: 'number',
        amount: { column: 'total' },
        currency: { fixed: 'EUR' },
        due: { column: 'balance' },
        payments: {
          kind: 'table',
          table: 'payments',
          link: 'purchase_id',
          amount: 'amount',
          date: 'paid_on',
          method: { column: 'method', values: { '*': 'online' } },
          reference: 'payment_ref',
          refunded: 'refunded',
          country: 'country',
          fee: 'fee',
          events: { table: 'money_events', payment: 'payment_id', ref: 'ref', kind: 'kind', amount: 'amount', at: 'at', currency: 'currency', source: 'source' },
        },
      },
    ],
  };
  return m;
}

const asPerson: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: 'usr_cara', label: 'Cara' }, request: { can: async () => true } as unknown as FastifyRequest };

describe.each(LEGS)('dated money events — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  const heard: { table: { id: string }; action: string; after: unknown }[] = [];
  const refundsAt = new Map<string, { amount: string; createdAt?: number; status?: 'pending' | 'failed' }>();
  let n = 0;

  /** A purchase paid online, recorded into the app's payments table. */
  const paid = async (mode: 'live' | 'test' = 'live'): Promise<PaymentAttempt> => {
    n += 1;
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode, accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('purchases').table.id, rowKey: String(n) }, payableLabel: `P-${String(n)}`, amount: '40.00', currency: 'EUR', linkId: null, nonce: `nonce-${dialect}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${String(n)}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '40.00', takenCurrency: 'EUR', paymentRef: `pi_${dialect}_${String(n)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await h.rows(`insert into ${h.real('purchases')} (id, number, total, balance) values (${String(n)}, 'P-${String(n)}', 40.00, 0.00)`);
    await h.rows(`insert into ${h.real('payments')} (purchase_id, amount, method, payment_ref) values (${String(n)}, 40.00, 'online', '${made.id}')`);
    const [payment] = await h.rows(`select id from ${h.real('payments')} where payment_ref = '${made.id}'`);
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${w.targetOf('payments').table.id}:${String(payment!['id'])}`, recordedAt: Date.now() });
    return (await attempts.byId(made.id))!;
  };
  const momentOf = (value: unknown): number => {
    if (value instanceof Date) return value.getTime();
    const text = String(value).replace(' ', 'T');
    // SQLite keeps a moment as the connection's wall time, which the harness takes from this machine's zone.
    return /Z|[+-]\d\d:?\d\d$/.test(text) ? Date.parse(text) : new Date(text).getTime();
  };
  const eventsOf = async (payment: number) =>
    (await h.rows(`select e.ref, e.kind, e.amount, e.at, e.currency, e.source from ${h.real('money_events')} e join ${h.real('payments')} p on p.id = e.payment_id where p.purchase_id = ${String(payment)} order by e.id`)).map((row) => ({ ...row, amount: Number(row['amount']), at: momentOf(row['at']) }) as { ref: string; kind: string; amount: number; at: number; currency: string | null; source: string | null });

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, school());
    w = await writerFor(h);
    const provider = {
      refundStatus: async (ref: string) => {
        const known = refundsAt.get(ref)!;
        return { ok: true as const, ref, paymentRef: `pi_${dialect}_${ref.split('_')[1]!}`, status: known.status ?? ('succeeded' as const), amount: known.amount, currency: 'EUR', failureMessage: null, ...(known.createdAt === undefined ? {} : { createdAt: known.createdAt }) };
      },
    };
    const app = {
      hasDecorator: (name: string) => name === 'automations',
      automations: { onRecordEvent: async (event: { table: { id: string }; action: string; after: unknown }) => void heard.push(event) },
      log: { warn: () => undefined },
    } as unknown as FastifyInstance;
    deps = { meta: h.meta, sources: createPayableSources({ meta: h.meta, manager: h.manager }), providerFor: async () => ({ ok: true, provider } as never), enqueue: async () => undefined, app };
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)("writes a refund made in the service's dashboard once, dated by the service, and the app's rules hear it", async () => {
    const attempt = await paid();
    const madeAt = Date.UTC(2026, 2, 3, 9, 30);
    refundsAt.set(`re_${String(n)}_dash`, { amount: '15.00', createdAt: madeAt });
    await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: `re_${String(n)}_dash` });
    expect(await followRecord(deps, attempt.id)).toBe('written');
    expect(await followRecord(deps, attempt.id)).toBe('written');
    const events = await eventsOf(n);
    expect(events).toEqual([{ ref: expect.stringMatching(/^refund:rfd/), kind: 'refund', amount: 15, at: madeAt, currency: 'EUR', source: 'provider' }]);
    expect(heard.filter((event) => event.table.id === w.targetOf('money_events').table.id && event.action === 'create')).toHaveLength(1);
  });

  it.skipIf(!available)("dates a refund the service dates by nothing else by its event's moment", async () => {
    await paid();
    refundsAt.set(`re_${String(n)}_bare`, { amount: '5.00' });
    const eventAt = Date.UTC(2026, 3, 1, 12);
    const made = await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: `re_${String(n)}_bare`, occurredAt: eventAt });
    expect(made?.occurredAt).toBe(eventAt);
    expect((await eventsOf(n))[0]).toMatchObject({ kind: 'refund', amount: 5, at: eventAt });
  });

  it.skipIf(!available)('writes a dispute opened, then lost, as its own events and never as a refund', async () => {
    const attempt = await paid();
    const opened = Date.UTC(2026, 4, 2, 8);
    const closed = Date.UTC(2026, 5, 20, 8);
    await disputeEvent(deps, attempt, { type: 'charge.dispute.created', occurredAt: opened, dispute: { status: 'open', amount: '40.00', currency: 'EUR', openedAt: opened } });
    expect(await eventsOf(n)).toEqual([expect.objectContaining({ kind: 'dispute_opened', amount: 40, at: opened })]);
    const now = (await paymentAttemptsRepo(h.meta).byId(attempt.id))!;
    await disputeEvent(deps, now, { type: 'charge.dispute.closed', occurredAt: closed, dispute: { status: 'lost', amount: '40.00', currency: 'EUR', openedAt: opened } });
    const events = await eventsOf(n);
    expect(events.map((event) => event.kind)).toEqual(['dispute_opened', 'dispute_lost']);
    expect(events[1]).toMatchObject({ amount: 40, at: closed });
    // The lost dispute's money is in the refund rows (the record's total follows it), but no refund event says it twice.
    expect((await refundsRepo(h.meta).forAttempt(attempt.id)).map((row) => row.source)).toEqual(['dispute']);
  });

  it.skipIf(!available)('says of a lost dispute only what the bank took besides a refund given during it', async () => {
    for (const [given, rest] of [['15.00', 25], ['40.00', null]] as const) {
      const attempt = await paid();
      const opened = Date.UTC(2026, 4, 2, 8);
      const at = (status: 'open' | 'lost', when: number) => disputeEvent(deps, attempt, { type: status === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: when, dispute: { status, amount: '40.00', currency: 'EUR', openedAt: opened } });
      await at('open', opened);
      const ref = `re_${String(n)}_settles`;
      refundsAt.set(ref, { amount: given, createdAt: opened + 86_400_000 });
      await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: ref });
      await at('lost', opened + 2 * 86_400_000);
      const back = (await eventsOf(n)).filter((event) => event.kind === 'refund' || event.kind === 'dispute_lost').map((event) => [event.kind, event.amount]);
      expect(back).toEqual([['refund', Number(given)], ...(rest === null ? [] : [['dispute_lost', rest]])]);
    }
  });

  it.skipIf(!available)('says what the bank took besides, once a refund on its way as the dispute was lost has failed', async () => {
    for (const [given, rest] of [['15.00', 25], ['40.00', null]] as const) {
      const attempt = await paid();
      const opened = Date.UTC(2026, 4, 2, 8);
      const closed = opened + 2 * 86_400_000;
      const at = (status: 'open' | 'lost', when: number) => disputeEvent(deps, attempt, { type: status === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: when, dispute: { status, amount: '40.00', currency: 'EUR', openedAt: opened } });
      await at('open', opened);
      const ref = `re_${String(n)}_waits`;
      refundsAt.set(ref, { amount: given, createdAt: opened + 86_400_000, status: 'pending' });
      await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: ref });
      await at('lost', closed);
      const back = async () => (await eventsOf(n)).filter((event) => event.kind !== 'dispute_opened').map((event) => [event.kind, event.amount, event.at]);
      const first = rest === null ? [] : [['dispute_lost', rest, closed]];
      expect(await back()).toEqual(first);
      refundsAt.set(ref, { ...refundsAt.get(ref)!, status: 'failed' });
      await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: ref });
      expect(await back()).toEqual([...first, ['dispute_lost', Number(given), closed]]);
      // The record's own total is all that went back.
      const [row] = await h.rows(`select refunded from ${h.real('payments')} where payment_ref = '${attempt.id}'`);
      expect(Number(row!['refunded'])).toBe(40);
    }
  });

  it.skipIf(!available)('writes a won dispute as its own close', async () => {
    const attempt = await paid();
    const opened = Date.UTC(2026, 6, 1);
    await disputeEvent(deps, attempt, { type: 'charge.dispute.created', occurredAt: opened, dispute: { status: 'open', amount: '12.00', currency: 'EUR', openedAt: opened } });
    const now = (await paymentAttemptsRepo(h.meta).byId(attempt.id))!;
    await disputeEvent(deps, now, { type: 'charge.dispute.closed', occurredAt: opened + 86_400_000, dispute: { status: 'won', amount: '12.00', currency: 'EUR', openedAt: opened } });
    expect((await eventsOf(n)).map((event) => [event.kind, event.amount])).toEqual([
      ['dispute_opened', 12],
      ['dispute_won', 12],
    ]);
  });

  it.skipIf(!available)('writes a refund undone after it was done', async () => {
    const attempt = await paid();
    const made = await refundsRepo(h.meta).create({ attemptId: attempt.id, paymentId: null, provider: 'fakepay', mode: 'live', paymentRef: attempt.paymentRef!, amount: '8.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: `undo-${dialect}`.padEnd(20, 'x'), source: 'staff', requestedBy: 'usr_cara', state: 'succeeded', providerRefundId: `re_undo_${dialect}` });
    await followRecord(deps, attempt.id);
    await refundsRepo(h.meta).move(made.refund.id, 'failed', { failureMessage: 'bank refused' });
    await followRecord(deps, attempt.id);
    expect((await eventsOf(n)).map((event) => [event.kind, event.amount, event.source])).toEqual([
      ['refund', 8, 'staff'],
      ['refund_undone', 8, 'staff'],
    ]);
  });

  it.skipIf(!available)('lets nobody else make, change or delete an event', async () => {
    const rows = await eventsOf(1);
    expect(rows.length).toBeGreaterThan(0);
    const [first] = await h.rows(`select id from ${h.real('money_events')} order by id`);
    const at = new Date().toISOString();
    await expect(w.create('money_events', { payment_id: 1, ref: 'made-by-hand', kind: 'refund', amount: '1.00', at }, asPerson)).rejects.toMatchObject({ code: 'TABLE_FORBIDDEN' });
    await expect(w.update('money_events', first!['id'] as number, { amount: '99.00' }, asPerson)).rejects.toMatchObject({ code: 'TABLE_FORBIDDEN' });
    await expect(w.writes.delete({ target: w.targetOf('money_events'), pk: { id: first!['id'] }, context: asPerson, announce: async () => {} } as never)).rejects.toMatchObject({ code: 'TABLE_FORBIDDEN' });
  });

  it.skipIf(!available)("writes the payer's country and the service's fee the service gave to the payment row, and lets nobody else", async () => {
    n += 1;
    const attempts = paymentAttemptsRepo(h.meta);
    await h.rows(`insert into ${h.real('purchases')} (id, number, total, balance) values (${String(n)}, 'P-${String(n)}', 40.00, 40.00)`);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('purchases').table.id, rowKey: String(n) }, payableLabel: `P-${String(n)}`, amount: '40.00', currency: 'EUR', linkId: null, nonce: `nonce-ev-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_ev_${dialect}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '40.00', takenCurrency: 'EUR', paymentRef: `pi_ev_${dialect}`, paidWith: { method: 'card', label: 'Visa ••4242', delayed: false, country: 'AT' }, feeAmount: '1.45', feeCurrency: 'EUR', settledAt: Date.now() });
    expect((await attempts.byId(made.id))?.fee).toEqual({ amount: '1.45', currency: 'EUR' });
    // The app's payments switched on, as a payment manager does.
    const profile = (await payableProfilesRepo(h.meta).byTable(h.connectionId, w.targetOf('purchases').table.id))!;
    await payableProfilesRepo(h.meta).update(profile.id, { enabled: true });
    const outcome = await recordAttempt({ meta: h.meta, sources: deps.sources }, made.id);
    if (outcome.state !== 'recorded') throw new Error(`not recorded: ${JSON.stringify(outcome)}`);
    const [row] = await h.rows(`select country, fee from ${h.real('payments')} where purchase_id = ${String(n)}`);
    expect(row!['country']).toBe('AT');
    expect(Number(row!['fee'])).toBe(1.45);
    // A person's payment by hand may not say what only the service says.
    await expect(w.create('payments', { purchase_id: n, amount: '1.00', method: 'cash', country: 'DE' }, asPerson)).rejects.toMatchObject({ code: 'TABLE_FORBIDDEN' });
  });

  it.skipIf(!available)('writes nothing for a test payment', async () => {
    const attempt = await paid('test');
    await refundsRepo(h.meta).create({ attemptId: attempt.id, paymentId: null, provider: 'fakepay', mode: 'test', paymentRef: attempt.paymentRef!, amount: '2.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: `test-${dialect}`.padEnd(20, 'x'), source: 'staff', requestedBy: null, state: 'succeeded', providerRefundId: `re_test_${dialect}` });
    await followRecord(deps, attempt.id);
    expect(await eventsOf(n)).toEqual([]);
  });
});

describe('the events a payment has had', () => {
  const attempt = { id: 'pat_1', amount: '40.00', currency: 'EUR', takenAmount: '40.00', takenCurrency: 'EUR', dispute: null } as unknown as PaymentAttempt;
  const refund = (over: Doc) => ({ id: 'rfd_1', amount: '5.00', currency: 'EUR', source: 'staff', state: 'succeeded', settledAt: 1000, occurredAt: null, undoneAt: null, updatedAt: 1000, idempotencyKey: 'k', ...over }) as never;

  it('counts only refunds done in the payment currency, dated by the service first', () => {
    expect(moneyEventsOf(attempt, [refund({ occurredAt: 500 }), refund({ id: 'rfd_2', settledAt: null, state: 'pending' }), refund({ id: 'rfd_3', currency: 'USD' })])).toEqual([
      { ref: 'refund:rfd_1', kind: 'refund', amount: '5.00', currency: 'EUR', at: 500, source: 'staff', refund: 'rfd_1' },
    ]);
  });

  it('keys a dispute by when it began, so a second dispute is new', () => {
    const disputed = { ...attempt, dispute: { state: 'closed', at: 2000, closedAt: 3000, outcome: 'lost' } } as unknown as PaymentAttempt;
    expect(moneyEventsOf(disputed, [], { amount: '30.00', currency: 'EUR' }).map((event) => [event.ref, event.amount])).toEqual([
      ['dispute-opened:pat_1:2000', '30.00'],
      ['dispute-lost:pat_1:2000', '30.00'],
    ]);
  });
});
