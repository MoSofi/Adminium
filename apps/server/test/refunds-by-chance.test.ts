// SPDX-License-Identifier: MIT
/**
 * REFUNDS IN ANY ORDER, in a currency of two, of no and of three decimals, on
 * every database: refunds asked here, the same one asked three times at once
 * from two servers, an answer that is lost, money given back by hand, one
 * made at the payment service, and one that fails after all. After every step
 * the service, Adminium's own count, the app's record and the app's limit
 * tell one story:
 *
 *  - what is sent never passes what still fits, and what fits is not refused;
 *  - the record says what was done, up to what was paid;
 *  - nothing is left unwritten, and nothing is asked for twice;
 *  - a limit that is passed all the same is there for a person to see.
 *
 * The order is made up from a fixed number, so a run that fails fails again.
 */
import { paymentAttemptsRepo, refundsRepo, type PaymentAttempt } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { WriteContext } from '../src/crud/write-context.js';
import { createPayableSources } from '../src/payments/payables.js';
import * as here from '../src/payments/refunds.js';
import type { RefundDeps } from '../src/payments/refunds.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.25' }));

type Doc = Record<string, unknown>;
const ORDERS = 12;
const STEPS = 6;
const id = { ref: 'id', type: 'int', role: 'pk' };

/** A sale whose limit counts what went back by hand and online together. */
function shop(currency: string, scale: number): Doc {
  const money = (ref: string, rules?: Doc) => ({ ref, type: 'decimal', scale, ...(rules === undefined ? { default: 0 } : { nullable: true, rules }) });
  const m = invoicingManifest([
    {
      ref: 'orders',
      columns: [
        id,
        { ref: 'number', type: 'text', maxLength: 40, nullable: true },
        money('total'),
        money('balance'),
        money('taken_left', { rollup: { from: 'order_payments', via: 'order_id', sum: 'kept', where: { column: 'kind', eq: 'taken' } } }),
        money('given_back', { rollup: { from: 'order_payments', via: 'order_id', sum: 'amount', where: { column: 'kind', eq: 'given_back' }, balance: { column: 'may_give', of: 'taken_left' }, cap: true } }),
        { ref: 'may_give', type: 'decimal', scale, nullable: true },
      ],
    },
    {
      ref: 'order_payments',
      columns: [
        id,
        { ref: 'order_id', type: 'fk', references: 'orders' },
        { ref: 'kind', type: 'enum', enum: ['taken', 'given_back'], default: 'taken' },
        money('amount'),
        { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' },
        { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true },
        { ref: 'paid_on', type: 'date', nullable: true },
        money('refunded'),
        money('kept', { formula: { sub: ['amount', { coalesce: ['refunded', 0] }] } }),
      ],
    },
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
        currency: { fixed: currency },
        due: { column: 'balance' },
        payments: { kind: 'table', table: 'order_payments', link: 'order_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', refunded: 'refunded' },
        refunds: { model: 'column' },
      },
    ],
  };
  return m;
}

const CASES = LEGS.flatMap(([dialect, available]) => ([['EUR', 2], ['JPY', 0], ['KWD', 3]] as const).map(([currency, scale]) => [dialect, currency, scale, available] as const));

describe.each(CASES)('refunds in any order — %s, %s', (dialect, currency, scale, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  /** The same code a second time, with nothing in common but the databases: a second server. */
  let there: typeof here;
  let job: (payload: never) => Promise<unknown>;
  const asked: { key: string; ref: string }[] = [];
  const queued: Record<string, unknown>[] = [];
  const service: Record<string, { status: string; amount: string; paymentRef: string }> = {};
  let answerIsLost = false;

  const major = (units: number): string => (units / 10 ** scale).toFixed(scale);
  const units = (value: unknown): number => Math.round(Number(value) * 10 ** scale);

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shop(currency, scale));
    w = await writerFor(h);
    const byKey: Record<string, string> = {};
    const provider = {
      refund: async (input: { paymentRef: string; amount: string; currency: string; idempotencyKey: string }) => {
        const ref = (byKey[input.idempotencyKey] ??= `re_${String(Object.keys(service).length)}`);
        if (service[ref] === undefined) {
          asked.push({ key: input.idempotencyKey, ref });
          service[ref] = { status: 'succeeded', amount: input.amount, paymentRef: input.paymentRef };
        }
        if (answerIsLost) throw new Error('the server stopped');
        return { ok: true as const, ref, paymentRef: input.paymentRef, status: service[ref].status, amount: input.amount, currency: input.currency, failureMessage: null };
      },
      refundStatus: async (ref: string) => ({ ok: true as const, ref, ...service[ref]!, currency, failureMessage: null }),
    };
    deps = {
      meta: h.meta,
      sources: createPayableSources({ meta: h.meta, manager: h.manager }),
      providerFor: async () => ({ ok: true, provider }) as never,
      enqueue: async (input) => void queued.push(input.payload),
      log: { warn: () => undefined } as never,
    };
    here.registerPaymentsRefundHandler({ registerJobHandler: (_kind: string, _schema: unknown, run: (payload: never) => Promise<unknown>) => void (job = run) } as never, deps);
    vi.resetModules();
    there = (await import('../src/payments/refunds.js')) as typeof here;
    expect(there).not.toBe(here);
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  const engine: WriteContext = { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: 'Online payment' }, request: null };
  async function paid(order: number, whole: number): Promise<PaymentAttempt> {
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('orders').table.id, rowKey: String(order) }, payableLabel: `C-${String(order)}`, amount: major(whole), currency, linkId: null, nonce: `chance-${dialect}-${currency}-${String(order)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${String(order)}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: major(whole), takenCurrency: currency, paymentRef: `pi_${String(order)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${w.targetOf('order_payments').table.id}:${String(order)}`, recordedAt: Date.now() });
    await w.create('orders', { id: order, number: `C-${String(order)}`, total: major(whole) });
    await w.create('order_payments', { id: order, order_id: order, amount: major(whole), method: 'online', payment_ref: made.id }, engine);
    return (await attempts.byId(made.id))!;
  }
  const cell = async (table: string, column: string, key: number) => units((await h.rows(`select ${column} as v from ${h.real(table)} where id = ${String(key)}`))[0]!['v'] ?? 0);
  const ask = (attempt: PaymentAttempt, amount: number, key: string, by = here) => by.requestRefund(deps, { attemptId: attempt.id, amount: major(amount), reason: 'requested_by_customer', note: null, key: `${key}-${attempt.id}`.padEnd(20, 'x'), requestedBy: 'usr_1' });
  /** What the queue and the sweep do between two steps. */
  const settle = async (attempt: PaymentAttempt): Promise<void> => {
    for (const row of await refundsRepo(h.meta).forAttempt(attempt.id)) if (row.state === 'requested') await there.settleRefund(deps, row.id);
    for (let round = 0; round < 5; round += 1) {
      await here.pickUpRefunds(deps);
      const all = queued.splice(0);
      if (all.length === 0) return;
      for (const payload of all) await job(payload as never);
    }
  };

  it.skipIf(!available)('the service, the count, the record and the limit always agree', async () => {
    let seed = 7 + scale;
    const chance = (below: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * below);
    };
    let byHandKey = 5000;
    for (let order = 101; order <= 100 + ORDERS; order += 1) {
      const whole = 100 + chance(9000);
      const attempt = await paid(order, whole);
      const trail: string[] = [];
      let byHand = 0;
      let atService = false;
      asked.length = queued.length = 0;
      for (let step = 0; step < STEPS; step += 1) {
        const sum = 1 + chance(whole);
        const fits = await cell('orders', 'may_give', order);
        const sent = asked.length;
        switch (chance(6)) {
          case 0: {
            const written = await w.create('order_payments', { id: (byHandKey += 1), order_id: order, kind: 'given_back', amount: major(sum), method: 'cash' }).then(() => true, (error: { code?: string }) => {
              expect(error.code).toBe('BALANCE_EXCEEDED');
              return false;
            });
            if (written) byHand += sum;
            trail.push(`by hand ${String(sum)} ${String(written)}`);
            break;
          }
          case 1: {
            const one = await ask(attempt, sum, `one-${String(step)}`);
            trail.push(`ask ${String(sum)} ${one.ok ? 'ok' : one.refusal.code}`);
            expect(one.ok, `${trail.join(', ')}; ${String(fits)} fits`).toBe(sum <= fits);
            break;
          }
          case 2: {
            const three = await Promise.allSettled([ask(attempt, sum, `two-${String(step)}`), ask(attempt, sum, `two-${String(step)}`, there), ask(attempt, sum, `three-${String(step)}`, there)]);
            trail.push(`three times ${String(sum)} ${three.map((one) => (one.status === 'fulfilled' ? String(one.value.ok) : 'error')).join('/')}`);
            expect((asked.length - sent) * sum, trail.join(', ')).toBeLessThanOrEqual(Math.max(fits, 0));
            break;
          }
          case 3: {
            answerIsLost = true;
            await ask(attempt, sum, `lost-${String(step)}`).catch(() => undefined);
            answerIsLost = false;
            if (chance(2) === 0) await ask(attempt, sum, `lost-${String(step)}`, there);
            trail.push(`lost ${String(sum)}`);
            break;
          }
          case 4: {
            if (atService || chance(2) === 0) break;
            atService = true;
            const ref = `re_there_${String(order)}`;
            service[ref] = { status: 'succeeded', amount: major(sum), paymentRef: attempt.paymentRef! };
            // Heard by both servers at once. One may lose the race; the other wrote it.
            await Promise.allSettled([here, there].map((one) => one.refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: ref })));
            trail.push(`at the service ${String(sum)}`);
            break;
          }
          default: {
            const done = asked.filter((one) => service[one.ref]!.status === 'succeeded');
            const fails = done[chance(done.length)];
            if (fails === undefined) break;
            service[fails.ref]!.status = 'failed';
            await job({ provider: 'fakepay', mode: 'live', refundRef: fails.ref } as never);
            trail.push(`fails ${service[fails.ref]!.amount}`);
          }
        }
        await settle(attempt);

        const rows = await refundsRepo(h.meta).forAttempt(attempt.id);
        const said = `${currency}, ${String(whole)} paid: ${trail.join(', ')} → ${JSON.stringify(rows.map((row) => [row.state, row.amount, row.problemCode]))}`;
        const gone = Object.values(service).filter((one) => one.paymentRef === attempt.paymentRef && one.status === 'succeeded').reduce((sum_, one) => sum_ + units(one.amount), 0);
        const refunded = await cell('order_payments', 'refunded', order);
        const left = await cell('orders', 'may_give', order);
        expect(units((await paymentAttemptsRepo(h.meta).byId(attempt.id))!.refundCommitted), said).toBe(gone);
        expect(refunded, said).toBe(Math.min(gone, whole));
        expect(left, said).toBe(whole - refunded - byHand);
        expect(rows.filter((row) => row.problemCode === 'NOT_WRITTEN' || (row.state === 'succeeded' && row.appliedAt === null) || (row.state === 'failed' && row.appliedAt !== null && row.undoneAt === null)), said).toEqual([]);
        if (left < 0) expect(rows.some((row) => row.problemCode === 'OVER_LIMIT' || row.problemCode === 'MORE_THAN_PAID'), said).toBe(true);
        expect(new Set(asked.map((one) => one.key)).size, said).toBe(asked.length);
      }
    }
  }, 240_000);
});
