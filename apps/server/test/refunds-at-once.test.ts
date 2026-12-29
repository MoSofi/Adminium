// SPDX-License-Identifier: MIT
/**
 * TWO THINGS HAPPEN TO ONE PAYMENT'S REFUNDS AT ONCE, on two servers: one
 * reads how they stand, the other writes the newer figure, and only then does
 * the first write. What it read is old by then, and must not stand: not the
 * refunded total, not the order's status, not the stamp on the app's own
 * refund row. The first server's write is held back here at the very moment.
 */
import { auditRepo, paymentAttemptsRepo, refundsRepo, type PaymentAttempt, type RefundRowState } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createWriteService, type RecordWriteService, type WriteContext } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { askAppRefund, pickUpAppRefunds, registerAppRefundHandler } from '../src/payments/app-refunds.js';
import { createPayableSources } from '../src/payments/payables.js';
import { pickUpRefunds, refundEvent, type RefundDeps } from '../src/payments/refunds.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.25' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });

/** `column`: the payment takes the whole refunded total. `rows`: the app keeps a row for each refund. */
function shop(kind: 'column' | 'rows'): Doc {
  const m = invoicingManifest([
    { ref: 'orders', columns: [id, { ref: 'number', type: 'text', maxLength: 40, nullable: true }, money('total'), money('balance'), { ref: 'status', type: 'enum', enum: ['open', 'placed', 'refunded'], default: 'open' }] },
    { ref: 'order_payments', columns: [id, { ref: 'order_id', type: 'fk', references: 'orders' }, money('amount'), { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, { ref: 'paid_on', type: 'date', nullable: true }, money('refunded')] },
    ...(kind === 'rows' ? [{ ref: 'order_refunds', columns: [id, { ref: 'payment_id', type: 'fk', references: 'order_payments' }, money('amount'), { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'provider_ref', type: 'text', maxLength: 255, nullable: true }, { ref: 'refund_state', type: 'text', maxLength: 16, nullable: true }] }] : []),
  ]);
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
        status: { column: 'status', paid: 'placed', from: ['open'], refunded: 'refunded' },
        payments: { kind: 'table', table: 'order_payments', link: 'order_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', ...(kind === 'rows' ? { refundedElsewhere: 'refunded' } : { refunded: 'refunded' }) },
        refunds: kind === 'rows' ? { model: 'rows', table: 'order_refunds', payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'provider_ref', state: 'refund_state' } : { model: 'column' },
      },
    ],
  };
  return m;
}

const CASES = LEGS.flatMap(([dialect, available]) => (['column', 'rows'] as const).map((kind) => [dialect, kind, available] as const));

describe.each(CASES)('refunds of one payment at once — %s, %s', (dialect, kind, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  let answer: 'succeeded' | 'pending' = 'succeeded';
  let n = 0;
  const at: Record<string, { status: string; amount: string; paymentRef: string }> = {};
  const queued: { kind: string; dedupeKey?: string | null }[] = [];

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shop(kind));
    w = await writerFor(h);
    const provider = {
      refund: async (input: { paymentRef: string; amount: string; currency: string }) => {
        const ref = `re_${String(Object.keys(at).length)}`;
        at[ref] = { status: answer, amount: input.amount, paymentRef: input.paymentRef };
        return { ok: true as const, ref, paymentRef: input.paymentRef, status: answer, amount: input.amount, currency: input.currency, failureMessage: null };
      },
      refundStatus: async (ref: string) => ({ ok: true as const, ref, ...at[ref]!, currency: 'EUR', failureMessage: null }),
    };
    deps = {
      meta: h.meta,
      sources: createPayableSources({ meta: h.meta, manager: h.manager }),
      providerFor: async () => ({ ok: true, provider }) as never,
      enqueue: async (input) => void queued.push(input),
      log: { warn: () => undefined } as never,
    };
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  const engine: WriteContext = { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: 'Online payment' }, request: null };
  async function paid(): Promise<{ order: number; attempt: PaymentAttempt }> {
    n += 1;
    queued.length = 0;
    answer = 'succeeded';
    const order = 100 + n;
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('orders').table.id, rowKey: String(order) }, payableLabel: `C-${String(order)}`, amount: '50.00', currency: 'EUR', linkId: null, nonce: `once-${dialect}-${kind}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${String(n)}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '50.00', takenCurrency: 'EUR', paymentRef: `pi_${String(n)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${w.targetOf('order_payments').table.id}:${String(order)}`, recordedAt: Date.now() });
    await w.create('orders', { id: order, number: `C-${String(order)}`, total: '50.00', status: 'placed' });
    await w.create('order_payments', { id: order, order_id: order, amount: '50.00', method: 'online', payment_ref: made.id }, engine);
    return { order, attempt: (await attempts.byId(made.id))! };
  }
  const stands = async (order: number) => {
    const [row] = await h.rows(`select o.status as status, p.refunded as gone from ${h.real('orders')} o join ${h.real('order_payments')} p on p.order_id = o.id where o.id = ${String(order)}`);
    return [String(row!['status']), Number(row!['gone'])];
  };
  /** A refund made at the payment service, heard by its event; `ref` again is the same one heard again. */
  const heard = (attempt: PaymentAttempt, amount: string, over: Partial<RefundDeps> = {}, ref = `re_there_${String(Object.keys(at).length)}`) => {
    at[ref] ??= { status: 'succeeded', amount, paymentRef: attempt.paymentRef! };
    return { ref, done: refundEvent({ ...deps, ...over }, { provider: 'fakepay', mode: 'live', refundRef: ref }) };
  };
  /** A server whose next write into `column` waits at the door until it is let go, and what each such write of its left. */
  function slow(column: string) {
    const real = createWriteService(writeStores(h.meta));
    let reached!: () => void;
    let go!: () => void;
    const there = new Promise<void>((done) => (reached = done));
    const open = new Promise<void>((done) => (go = done));
    const kept: unknown[] = [];
    const writes: RecordWriteService = {
      ...real,
      update: async (input) => {
        if (!(column in input.values)) return real.update(input);
        reached();
        await open;
        const out = await real.update(input);
        kept.push(input.values[column]);
        return out;
      },
    };
    return { over: { writes }, there, go, kept };
  }

  it.skipIf(!available || kind !== 'column')('a total read before another refund was done never stands over the newer one', async () => {
    const { order, attempt } = await paid();
    const first = slow('refunded');
    const one = heard(attempt, '20.00', first.over);
    await first.there;
    await heard(attempt, '30.00').done;
    expect(await stands(order)).toEqual(['refunded', 50]);
    first.go();
    await one.done;
    // Nothing of the old total was kept, not even for a moment.
    expect(first.kept).toEqual(['50.00']);
    expect(await stands(order)).toEqual(['refunded', 50]);
    expect((await refundsRepo(h.meta).forAttempt(attempt.id)).map((row) => [Number(row.amount), row.state, row.appliedAt !== null, row.problemCode]).sort()).toEqual([[20, 'succeeded', true, null], [30, 'succeeded', true, null]]);
    expect(await pickUpRefunds(deps)).toBe(0);
  });

  it.skipIf(!available || kind !== 'column')('nor does one read before a refund failed after all', async () => {
    const { order, attempt } = await paid();
    const twenty = heard(attempt, '20.00');
    await twenty.done;
    const first = slow('refunded');
    const one = heard(attempt, '30.00', first.over);
    await first.there;
    at[twenty.ref]!.status = 'failed';
    await heard(attempt, '20.00', {}, twenty.ref).done;
    expect(await stands(order)).toEqual(['placed', 30]);
    first.go();
    await one.done;
    expect(first.kept).toEqual(['30.00']);
    expect(await stands(order)).toEqual(['placed', 30]);
    expect(await pickUpRefunds(deps)).toBe(0);
  });

  it.skipIf(!available || kind !== 'column')('the order’s status is no older than its refunds', async () => {
    const { order, attempt } = await paid();
    const first = slow('status');
    const all = heard(attempt, '50.00', first.over);
    await first.there;
    // It fails while the first server is about to say "refunded".
    at[all.ref]!.status = 'failed';
    await heard(attempt, '50.00', {}, all.ref).done;
    expect(await stands(order)).toEqual(['placed', 0]);
    first.go();
    await all.done;
    expect(first.kept).toEqual([]);
    expect(await stands(order)).toEqual(['placed', 0]);
    expect(await pickUpRefunds(deps)).toBe(0);
  });

  it.skipIf(!available || kind !== 'rows')('a stamp of how a refund stood before never goes over the newer one', async () => {
    for (const after of ['succeeded', 'failed'] as const) {
      const { order, attempt } = await paid();
      answer = 'pending';
      await w.create('order_refunds', { id: order, payment_id: order, amount: '50.00', method: 'online' }, engine);
      const row = { connectionId: h.connectionId, table: w.targetOf('order_refunds').table.id, rowKey: String(order) };
      const first = slow('refund_state');
      const asking = askAppRefund({ ...deps, ...first.over }, row);
      await first.there;
      const [refund] = await refundsRepo(h.meta).forAttempt(attempt.id);
      at[refund!.providerRefundId!]!.status = after;
      queued.length = 0;
      await heard(attempt, '50.00', {}, refund!.providerRefundId!).done;
      // The job of the newer state is one of its own: the one that asked may be running still.
      const jobs = queued.filter((job) => job.kind === 'payments.app-refund');
      expect(jobs).toHaveLength(1);
      expect(jobs[0]!.dedupeKey).toMatch(new RegExp(`:${after}$`));
      await askAppRefund(deps, row);
      first.go();
      await asking;
      const said = after === 'succeeded' ? 'done' : 'not-sent';
      expect(first.kept).toEqual([said]);
      expect((await h.rows(`select refund_state from ${h.real('order_refunds')} where id = ${String(order)}`))[0]!['refund_state']).toBe(said);
    }
  });

  /** The look at refund rows left behind, and its jobs, as a server runs them; the rows it asked for. `then`: between the look and the jobs. */
  const putRight = async (over: Partial<RefundDeps> = {}, size = 100, then: () => Promise<unknown> = async () => undefined): Promise<string[]> => {
    const asked: { payload: { rowKey: string } }[] = [];
    let run: (payload: unknown) => Promise<unknown> = async () => undefined;
    registerAppRefundHandler({ registerJobHandler: (_kind: string, _schema: unknown, does: never) => void (run = does) } as never, { ...deps, ...over });
    await pickUpAppRefunds({ ...deps, ...over, enqueue: async (input) => void asked.push(input as never) }, size);
    await then();
    for (const one of asked) await run(one.payload);
    return asked.map((one) => one.payload.rowKey).sort((a, b) => Number(a) - Number(b));
  };
  const rowOf = async (key: number) => (await h.rows(`select method, refund_state from ${h.real('order_refunds')} where id = ${String(key)}`))[0]!;
  /** A row that still says "pending" though its refund ended a while ago. */
  const leftAt = async (attempt: PaymentAttempt, order: number, key: number, state: RefundRowState, ago: number, row: { method?: string; amount?: string } = {}): Promise<void> => {
    await h.rows(`insert into ${h.real('order_refunds')} (id, payment_id, amount, method, provider_ref, refund_state) values (${String(key)}, ${String(order)}, ${row.amount ?? '1.00'}, '${row.method ?? 'online'}', 're_left_${String(key)}', 'pending')`);
    await refundsRepo(h.meta).create({ attemptId: attempt.id, paymentId: null, provider: 'fakepay', mode: 'live', paymentRef: attempt.paymentRef!, amount: '1.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: `left-${dialect}-${String(key)}`.padEnd(20, 'x'), source: 'app', requestedBy: null, state, providerRefundId: `re_left_${String(key)}`, appRow: { connectionId: h.connectionId, table: w.targetOf('order_refunds').table.id, rowKey: String(key) } }, Date.now() - ago);
  };

  it.skipIf(!available || kind !== 'rows')('a row left behind that a person has changed since stays as they left it', async () => {
    const { order, attempt } = await paid();
    const said = (key: number, actorKind: 'user' | 'system', action: string, ago: number, changes: { before: Record<string, unknown>; after: Record<string, unknown> } | null = null) => auditRepo(h.meta).append({ actorKind, actorId: null, actorLabel: 'Cara', category: 'data', action, connectionId: h.connectionId, entity: { connectionId: h.connectionId, table: w.targetOf('order_refunds').table.id, pk: { id: key }, label: String(key) }, changes }, Date.now() - ago);
    // Given by hand since the online refund failed; another sum; and one with a word changed on it.
    await leftAt(attempt, order, 5001, 'failed', 60_000, { method: 'cash' });
    await leftAt(attempt, order, 5002, 'succeeded', 60_000, { amount: '2.00' });
    await leftAt(attempt, order, 5003, 'succeeded', 60_000);
    await said(5003, 'user', 'record.update', 30_000);
    // Made by a person, written to by Adminium, changed before its money was asked for: that is no change since.
    await leftAt(attempt, order, 5004, 'failed', 60_000);
    await said(5004, 'user', 'record.create', 59_000);
    await said(5004, 'system', 'record.update', 30_000);
    await said(5004, 'user', 'record.update', 90_000);
    expect(await putRight()).toEqual(['5004']);
    expect([await rowOf(5001), await rowOf(5002), await rowOf(5003), await rowOf(5004)]).toEqual([
      { method: 'cash', refund_state: 'pending' },
      { method: 'online', refund_state: 'pending' },
      { method: 'online', refund_state: 'pending' },
      { method: 'online', refund_state: 'not-sent' },
    ]);
    // A note typed into it says nothing of its money. Its state does, and so does a sum the log keeps hidden.
    const row = { payment_id: order, amount: '1.00', method: 'online', provider_ref: 're', refund_state: 'pending', note: null as string | null };
    for (const key of [5007, 5008, 5009]) await leftAt(attempt, order, key, 'failed', 60_000);
    await said(5007, 'user', 'record.update', 30_000, { before: row, after: { ...row, note: 'Called the customer.' } });
    await said(5008, 'user', 'record.update', 30_000, { before: { ...row, refund_state: 'asked' }, after: row });
    await said(5009, 'user', 'record.update', 30_000, { before: { ...row, amount: null, _masked: ['amount'] }, after: { ...row, amount: null, _masked: ['amount'] } });
    expect(await putRight()).toEqual(['5007']);
    // Changed between the look and its job.
    await leftAt(attempt, order, 5005, 'failed', 60_000);
    await leftAt(attempt, order, 5006, 'failed', 60_000);
    expect(await putRight({}, 100, async () => { await h.rows(`update ${h.real('order_refunds')} set method = 'cash' where id = 5005`); await said(5006, 'user', 'record.update', 0); })).toEqual(['5005', '5006']);
    expect([await rowOf(5005), await rowOf(5006)]).toEqual([{ method: 'cash', refund_state: 'pending' }, { method: 'online', refund_state: 'pending' }]);
    await h.rows(`delete from ${h.real('order_refunds')} where id > 5000`);
  });

  it.skipIf(!available || kind !== 'rows')('500 rows left behind long ago are put right without a word to anybody; one of today is told as any other', async () => {
    const { order, attempt } = await paid();
    const many = Array.from({ length: 500 }, (_, i) => 6000 + i);
    for (const key of many) await leftAt(attempt, order, key, key % 5 === 0 ? 'failed' : 'succeeded', (25 + (key % 700)) * 60 * 60_000);
    await leftAt(attempt, order, 7000, 'succeeded', 23 * 60 * 60_000);
    // What hears a change of a row: the app's emails, and the rules.
    const heardBy: Record<string, string[]> = { outbox: [], automations: [] };
    const hears = (who: string) => ({ onRecordEvent: async (event: { entity: { pk: Record<string, unknown> }; after: Record<string, unknown> }) => void heardBy[who]!.push(`${String(event.entity.pk['id'])} ${String(event.after['refund_state'])}`) });
    const app = { hasDecorator: (name: string) => name in heardBy, outbox: hears('outbox'), automations: hears('automations'), log: { warn: () => undefined } } as never;
    expect(await putRight({ app })).toEqual([...many, 7000].map(String));
    const states = await h.rows(`select refund_state, count(*) as n from ${h.real('order_refunds')} where id >= 6000 group by refund_state order by refund_state`);
    expect(states.map((row) => [row['refund_state'], Number(row['n'])])).toEqual([['done', 401], ['not-sent', 100]]);
    expect(heardBy).toEqual({ outbox: ['7000 done'], automations: ['7000 done'] });
    // The log has every one of them.
    const log = await auditRepo(h.meta).imagesOf(h.connectionId, w.targetOf('order_refunds').table.id, [...many, 7000].map(String));
    expect(new Set(log.map((one) => one.entityId)).size).toBe(501);
    expect(await putRight({ app })).toEqual([]);
    await h.rows(`delete from ${h.real('order_refunds')} where id >= 6000`);
  }, 120_000);

  it.skipIf(!available || kind !== 'rows')('a row left at "asked" or "pending" by an older version is stamped as its refund stands, once', async () => {
    const left: { order: number; ref: string; said: string }[] = [];
    for (const [stuck, after, said] of [['pending', 'succeeded', 'done'], ['asked', 'succeeded', 'done'], ['pending', 'failed', 'not-sent'], ['pending', 'pending', 'pending']] as const) {
      const { order, attempt } = await paid();
      answer = 'pending';
      await w.create('order_refunds', { id: order, payment_id: order, amount: '50.00', method: 'online' }, engine);
      const row = { connectionId: h.connectionId, table: w.targetOf('order_refunds').table.id, rowKey: String(order) };
      await askAppRefund(deps, row);
      const ref = (await refundsRepo(h.meta).forAttempt(attempt.id))[0]!.providerRefundId!;
      at[ref]!.status = after;
      await heard(attempt, '50.00', {}, ref).done;
      await askAppRefund(deps, row);
      await h.rows(`update ${h.real('order_refunds')} set refund_state = '${stuck}' where id = ${String(order)}`);
      left.push({ order, ref, said });
    }
    // One a person typed: no refund of Adminium's stands behind it.
    const { order: typed } = await paid();
    await w.create('order_refunds', { id: typed, payment_id: typed, amount: '50.00', method: 'cash', refund_state: 'pending' }, engine);
    const sent = Object.keys(at).length;
    // Two at a time: the rows that still are on their way keep none of the others from their turn.
    expect(await putRight({}, 2)).toEqual(left.slice(0, 3).map((one) => String(one.order)));
    for (const { order, ref, said } of left) expect((await h.rows(`select refund_state, provider_ref from ${h.real('order_refunds')} where id = ${String(order)}`))[0]).toEqual({ refund_state: said, provider_ref: ref });
    expect((await h.rows(`select refund_state from ${h.real('order_refunds')} where id = ${String(typed)}`))[0]!['refund_state']).toBe('pending');
    // Once, and no money was sent for it.
    expect([await putRight({}, 2), Object.keys(at).length]).toEqual([[], sent]);
  });
});
