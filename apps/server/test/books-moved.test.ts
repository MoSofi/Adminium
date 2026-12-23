// SPDX-License-Identifier: MIT
/**
 * What the books may say of a payment: only what really moved, once, on the
 * day it did. Each state is brought about by the payments' own code, on each
 * engine the meta store runs on.
 */
import type { PaymentProvider, RefundState } from '@adminium/add-on-contracts';
import { paymentAttemptsRepo, refundsRepo, type PaymentAttempt } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { movedBack, type Moved } from '../src/books/moved.js';
import { REFUND_OWED, markOwed } from '../src/payments/owed.js';
import type { PayableSources } from '../src/payments/payables.js';
import { membershipRefund } from '../src/payments/refund-moves.js';
import { disputeEvent, memberWithdrawalRefund, refundEvent, requestRefund, type RefundDeps } from '../src/payments/refunds.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const DAY = 86_400_000;
const MARCH = Date.UTC(2026, 2, 2, 10);

describe.each(META_ENGINES)('what moved, meta store on $name', ({ available, make }) => {
  let handle: MetaHandle;
  let deps: RefundDeps;
  let clock = MARCH;
  let next: RefundState['status'] = 'succeeded';
  const there = new Map<string, RefundState>();
  let n = 0;

  beforeAll(async () => {
    if (!available) return;
    handle = await make();
    const provider = {
      refund: async (input: { paymentRef: string; amount: string; currency: string }) => {
        n += 1;
        const state = { ok: true, ref: `re_${String(n)}`, paymentRef: input.paymentRef, status: next, amount: input.amount, currency: input.currency, failureMessage: next === 'failed' ? 'The card is closed.' : null } as RefundState;
        there.set(state.ref, state);
        return state;
      },
      refundStatus: async (ref: string) => there.get(ref),
    } as unknown as PaymentProvider;
    deps = {
      meta: handle.meta,
      sources: { table: async () => null, profile: async () => null, readRow: async () => null } as unknown as PayableSources,
      providerFor: async () => ({ ok: true, key: 'fakepay', mode: 'live', provider, redirectHosts: [] }) as never,
      now: () => clock,
    };
  }, 180_000);
  afterAll(async () => handle?.destroy());

  async function paid(mode: 'live' | 'test' = 'live', provider = 'fakepay'): Promise<PaymentAttempt> {
    n += 1;
    clock = MARCH;
    next = 'succeeded';
    const attempts = paymentAttemptsRepo(handle.meta);
    const payable = { kind: 'profile', connectionId: null, tableName: 'orders', rowKey: String(n) } as const;
    const made = (await attempts.create({ provider, mode, accountId: 'acct', payable, payableLabel: 'P', amount: '40.00', currency: 'EUR', linkId: null, nonce: `n${String(n)}`, createdBy: null }, clock)) as PaymentAttempt;
    await attempts.move(made.id, 'open', { providerRef: `cs_${String(n)}` }, clock);
    await attempts.move(made.id, 'succeeded', { takenAmount: '40.00', takenCurrency: 'EUR', paymentRef: `pi_${String(n)}` }, clock);
    await attempts.move(made.id, 'recording', {}, clock);
    await attempts.move(made.id, 'recorded', { recordedAt: clock }, clock);
    return (await attempts.byId(made.id))!;
  }
  const moved = async (id: string): Promise<Moved[]> => movedBack((await paymentAttemptsRepo(handle.meta).byId(id))!, await refundsRepo(handle.meta).forAttempt(id));
  const told = async (id: string) => (await moved(id)).map((one) => [one.way, one.because, one.amount, one.at]);
  const ask = (id: string, amount: string, key: string) => requestRefund(deps, { attemptId: id, amount, key: `${id}:${key}`, reason: 'other', note: null, requestedBy: null });
  /** Given back in the payment service's own pages: how a seller settles a dispute. */
  const settle = async (id: string, amount: string, status: RefundState['status'] = 'succeeded') => {
    n += 1;
    const ref = `re_there_${String(n)}`;
    there.set(ref, { ok: true, ref, paymentRef: (await paymentAttemptsRepo(handle.meta).byId(id))!.paymentRef!, status, amount, currency: 'EUR', failureMessage: null } as RefundState);
    await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: ref });
  };
  const dispute = async (id: string, at: number, status: 'open' | 'won' | 'lost', amount = '40.00', currency = 'EUR') => {
    const attempt = (await paymentAttemptsRepo(handle.meta).byId(id))!;
    await disputeEvent(deps, attempt, { type: status === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: at, dispute: { status, amount, currency, openedAt: MARCH + DAY } });
  };

  it.skipIf(!available)('says nothing of a refund that is owed, until it is given', async () => {
    const { id } = await paid();
    await markOwed(deps, id, { marked: () => false, amount: async () => '40.00', message: () => 'Owed.', reason: async () => null });
    expect((await paymentAttemptsRepo(handle.meta).byId(id))!.problem?.code).toBe(REFUND_OWED);
    expect(await told(id)).toEqual([]);
    clock = MARCH + 3 * DAY;
    await ask(id, '40.00', 'given');
    expect(await told(id)).toEqual([['back', 'refund', '40.00', clock]]);
  });

  it.skipIf(!available)('says nothing of a refund refused at once, or still on its way', async () => {
    const { id } = await paid();
    next = 'failed';
    await ask(id, '5.00', 'refused');
    next = 'pending';
    await ask(id, '6.00', 'waits');
    expect(await told(id)).toEqual([]);
    const [waits] = (await refundsRepo(handle.meta).forAttempt(id)).filter((one) => one.state === 'pending');
    clock = MARCH + 2 * DAY;
    there.set(waits!.providerRefundId!, { ...there.get(waits!.providerRefundId!)!, status: 'succeeded' } as RefundState);
    await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: waits!.providerRefundId! });
    expect(await told(id)).toEqual([['back', 'refund', '6.00', clock]]);
  });

  it.skipIf(!available)('keeps the day of a refund refused days later, and says on its own day that the money is here again', async () => {
    const { id } = await paid();
    await ask(id, '40.00', 'first');
    const [done] = await refundsRepo(handle.meta).forAttempt(id);
    clock = MARCH + 6 * DAY;
    there.set(done!.providerRefundId!, { ...there.get(done!.providerRefundId!)!, status: 'failed', failureMessage: 'The card is closed.' } as RefundState);
    await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: done!.providerRefundId! });
    const both = [['back', 'refund', '40.00', MARCH], ['returned', 'refund', '40.00', MARCH + 6 * DAY]];
    expect(await told(id)).toEqual(both);
    // Given again, it is a third one, and the first two stand.
    clock = MARCH + 8 * DAY;
    await ask(id, '40.00', 'again');
    expect((await told(id)).sort((a, b) => Number(a[3]) - Number(b[3]))).toEqual([...both, ['back', 'refund', '40.00', clock]]);
    expect(new Set((await moved(id)).map((one) => one.ref)).size).toBe(3);
  });

  it.skipIf(!available)('has a dispute only once it is lost, on the day the bank decided, less what was given back meanwhile', async () => {
    const { id } = await paid();
    await dispute(id, MARCH + DAY, 'open');
    expect(await told(id)).toEqual([]);
    clock = MARCH + 2 * DAY;
    await settle(id, '15.00');
    // Heard of two days after it was decided, and twice.
    clock = MARCH + 12 * DAY;
    await dispute(id, MARCH + 10 * DAY, 'lost');
    await dispute(id, MARCH + 10 * DAY, 'lost');
    const lost = [['back', 'refund', '15.00', MARCH + 2 * DAY], ['back', 'dispute', '25.00', MARCH + 10 * DAY]];
    expect((await told(id)).sort((a, b) => Number(a[3]) - Number(b[3]))).toEqual(lost);
    // Won after all: the day it was lost stays, and the money is back on the day of the second word.
    clock = MARCH + 31 * DAY;
    await dispute(id, MARCH + 30 * DAY, 'won');
    expect((await told(id)).sort((a, b) => Number(a[3]) - Number(b[3]))).toEqual([...lost, ['returned', 'dispute', '25.00', MARCH + 30 * DAY]]);
  });

  it.skipIf(!available)('says nothing of a dispute that was won, and nothing twice of one settled by a refund', async () => {
    const won = await paid();
    await dispute(won.id, MARCH + DAY, 'open');
    await dispute(won.id, MARCH + 9 * DAY, 'won');
    expect(await told(won.id)).toEqual([]);
    const settled = await paid();
    await dispute(settled.id, MARCH + DAY, 'open');
    clock = MARCH + 4 * DAY;
    await settle(settled.id, '40.00');
    await dispute(settled.id, MARCH + 5 * DAY, 'lost');
    expect(await told(settled.id)).toEqual([['back', 'refund', '40.00', MARCH + 4 * DAY]]);
  });

  it.skipIf(!available)('has all the bank took when a refund on its way as the dispute was lost is refused afterwards', async () => {
    for (const [given, rest] of [['15.00', '25.00'], ['40.00', null]] as const) {
      const { id } = await paid();
      await dispute(id, MARCH + DAY, 'open');
      clock = MARCH + 2 * DAY;
      await settle(id, given, 'pending');
      const [waits] = await refundsRepo(handle.meta).forAttempt(id);
      clock = MARCH + 10 * DAY;
      await dispute(id, MARCH + 10 * DAY, 'lost');
      const first = rest === null ? [] : [['back', 'dispute', rest, MARCH + 10 * DAY]];
      expect(await told(id)).toEqual(first);
      clock = MARCH + 14 * DAY;
      there.set(waits!.providerRefundId!, { ...there.get(waits!.providerRefundId!)!, status: 'failed', failureMessage: 'Disputed.' } as RefundState);
      // Heard of twice: written down once.
      for (let i = 0; i < 2; i += 1) await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: waits!.providerRefundId! });
      const all = [...first, ['back', 'dispute', given, MARCH + 10 * DAY]];
      expect((await told(id)).sort()).toEqual([...all].sort());
      expect((await paymentAttemptsRepo(handle.meta).byId(id))!.refundCommitted).toMatch(/^40(\.0+)?$/);
      // Won after all: every part of it is here again, on the day of the second word.
      clock = MARCH + 31 * DAY;
      await dispute(id, MARCH + 30 * DAY, 'won');
      expect((await told(id)).sort()).toEqual([...all, ...all.map(([, , amount]) => ['returned', 'dispute', amount, MARCH + 30 * DAY])].sort());
      expect((await paymentAttemptsRepo(handle.meta).byId(id))!.refundCommitted).toMatch(/^0(\.0+)?$/);
      expect(new Set((await moved(id)).map((one) => one.ref)).size).toBe(all.length * 2);
    }
  });

  it.skipIf(!available)("keeps a bank's money in the currency it was taken in", async () => {
    const { id } = await paid();
    await dispute(id, MARCH + DAY, 'open', '43.10', 'USD');
    await dispute(id, MARCH + 2 * DAY, 'lost', '43.10', 'USD');
    expect(await moved(id)).toMatchObject([{ because: 'dispute', amount: '43.10', currency: 'USD' }]);
  });

  it.skipIf(!available)('has what a withdrawal and an end by notice give back once, however often they are asked for', async () => {
    const { id } = await paid();
    clock = MARCH + DAY;
    for (let i = 0; i < 2; i += 1) await memberWithdrawalRefund(deps, { attemptId: id, amount: '30.00', key: `${id}:withdrawn` });
    clock = MARCH + 2 * DAY;
    for (let i = 0; i < 2; i += 1) await membershipRefund(deps, { attemptId: id, amount: '4.00', key: `${id}:unused`, note: 'The days after the end.', requestedBy: null, byMember: false });
    expect((await told(id)).sort((a, b) => Number(a[3]) - Number(b[3]))).toEqual([['back', 'refund', '30.00', MARCH + DAY], ['back', 'refund', '4.00', MARCH + 2 * DAY]]);
  });

  it.skipIf(!available)('has nothing of a test payment or of the demo service', async () => {
    for (const one of [await paid('test'), await paid('live', 'demo')]) {
      await ask(one.id, '5.00', 'try');
      await dispute(one.id, MARCH + DAY, 'open');
      await dispute(one.id, MARCH + 2 * DAY, 'lost');
      expect((await refundsRepo(handle.meta).forAttempt(one.id)).length).toBeGreaterThan(0);
      expect(await told(one.id)).toEqual([]);
    }
  });
});
