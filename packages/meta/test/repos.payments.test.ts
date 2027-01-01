// SPDX-License-Identifier: MIT
/**
 * The payments repos (0061) on all three engines: the open slot, the
 * compare-and-set moves, insert-first recording, exact sums, the refund cap,
 * idempotent refunds, one current link, and the counters.
 */
import { describe, expect, it } from 'vitest';

import {
  ATTEMPT_MOVES,
  amountLeft,
  appRefundKeyOf,
  connectionsRepo,
  keptPaymentsRepo,
  openKeyOf,
  payableKeyOf,
  payableNameOf,
  payableProfilesRepo,
  paymentAttemptsRepo,
  paymentCountersRepo,
  paymentEventsRepo,
  paymentLinksRepo,
  paymentMethodsRepo,
  paymentReadersRepo,
  paymentSettingsRepo,
  READER_GIVEN_UP,
  READER_NO_ANSWER,
  REFUND_NO_ANSWER,
  REFUND_NOT_SENT,
  refundsRepo,
  sumAmounts,
  NO_RULES,
  type CreateAttemptInput,
  type DsnCrypto,
  type PayableRef,
} from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';
import { z } from 'zod';

const T0 = 1_760_000_000_000;
const testCrypto: DsnCrypto = {
  encrypt: (plaintext) => `enc:test:${Buffer.from(plaintext, 'utf8').toString('base64')}`,
  decrypt: (token) => Buffer.from(token.slice('enc:test:'.length), 'base64').toString('utf8'),
};

const INVOICE: PayableRef = { kind: 'shape', connectionId: 'conn_X', tableName: 'public.invoices', rowKey: '42' };
const DOCUMENT: PayableRef = { kind: 'document', connectionId: null, tableName: null, rowKey: 'idoc_1' };

function attempt(payable: PayableRef = INVOICE, over: Partial<CreateAttemptInput> = {}): CreateAttemptInput {
  return {
    provider: 'demo',
    mode: 'test',
    accountId: 'demo_account',
    payable,
    payableLabel: 'INV-0042',
    amount: '120.00',
    currency: 'EUR',
    linkId: null,
    nonce: `nonce-${Math.random().toString(36).slice(2)}`,
    createdBy: null,
    ...over,
  };
}

describe('exact sums', () => {
  it('adds what a float gets wrong', () => {
    expect(sumAmounts(['0.1', '0.2'])).toBe('0.3');
    expect(sumAmounts(['45.250', '0.750'])).toBe('46');
    expect(amountLeft('120.00', '50')).toBe('70');
    expect(amountLeft('50', '120.00')).toBeNull();
  });

  it('keys a payable the same way whoever asks, as a hash every engine compares exactly', () => {
    expect(payableNameOf(INVOICE)).toBe('conn_X:public.invoices:42');
    expect(payableNameOf(DOCUMENT)).toBe('document:idoc_1');
    expect(payableKeyOf(INVOICE)).toMatch(/^pk1:[0-9a-f]{64}$/);
    expect(payableKeyOf({ ...INVOICE })).toBe(payableKeyOf(INVOICE));
    expect(payableKeyOf({ ...INVOICE, rowKey: 'ab' })).not.toBe(payableKeyOf({ ...INVOICE, rowKey: 'AB' }));
    expect(openKeyOf(INVOICE, 'test')).not.toBe(openKeyOf(INVOICE, 'live'));
  });

  it('never lets an attempt move back into creating', () => {
    expect(ATTEMPT_MOVES.creating).toEqual([]);
    for (const [to, from] of Object.entries(ATTEMPT_MOVES)) {
      if (to !== 'creating') expect(from.length, to).toBeGreaterThan(0);
    }
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`payments repos [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    describe('attempts', () => {
      it('holds one open slot per payable, and frees it on leaving the open states', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const first = await attempts.create(attempt(), T0);
        expect(first?.state).toBe('creating');
        expect(await attempts.create(attempt(), T0 + 1)).toBeNull();
        // Another payable is not held up.
        expect(await attempts.create(attempt(DOCUMENT), T0 + 1)).not.toBeNull();

        expect(await attempts.move(first!.id, 'open', { providerRef: 'cs_1', checkoutUrl: 'https://x.test/p' }, T0 + 2)).toBe(true);
        expect((await attempts.openFor(INVOICE))?.id).toBe(first!.id);
        expect(await attempts.move(first!.id, 'expired', {}, T0 + 3)).toBe(true);
        expect(await attempts.openFor(INVOICE)).toBeNull();
        expect((await attempts.byId(first!.id))?.openKey).toBeNull();
        expect(await attempts.create(attempt(), T0 + 4)).not.toBeNull();
      });

      it('holds the slot until the payment is written down, so nobody can pay twice meanwhile', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt(), T0))!;
        await attempts.move(one.id, 'open', { providerRef: 'cs_hold' }, T0 + 1);
        await attempts.move(one.id, 'succeeded', {}, T0 + 2);
        expect(await attempts.create(attempt(), T0 + 3)).toBeNull();
        await attempts.move(one.id, 'recording', {}, T0 + 4);
        expect(await attempts.create(attempt(), T0 + 5)).toBeNull();
        await attempts.move(one.id, 'recorded', { recordedKey: 'row:x:1', recordedAt: T0 + 6 }, T0 + 6);
        expect(await attempts.create(attempt(), T0 + 7)).not.toBeNull();
      });

      it('records a success the provider reports after the attempt was marked expired', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt(), T0))!;
        await attempts.move(one.id, 'open', { providerRef: 'cs_late' }, T0 + 1);
        await attempts.move(one.id, 'expired', {}, T0 + 2);
        expect(await attempts.move(one.id, 'succeeded', { takenAmount: '120.00', takenCurrency: 'EUR' }, T0 + 3)).toBe(true);
        expect(await attempts.move(one.id, 'recording', {}, T0 + 4)).toBe(true);
      });

      it('moves only from the states its table allows', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt(), T0))!;
        expect(await attempts.move(one.id, 'succeeded', {}, T0 + 1)).toBe(false);
        expect(await attempts.move(one.id, 'recording', {}, T0 + 1)).toBe(false);
        expect((await attempts.byId(one.id))?.state).toBe('creating');
        await expect(attempts.move(one.id, 'creating')).rejects.toThrow(/never moves/);
      });

      it('lets exactly one of two racing moves win', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt(), T0))!;
        await attempts.move(one.id, 'open', { providerRef: 'cs_race' }, T0 + 1);
        await attempts.move(one.id, 'succeeded', { takenAmount: '120.00', takenCurrency: 'EUR', paymentRef: 'pay_1' }, T0 + 2);
        const results = await Promise.all([
          attempts.move(one.id, 'recording', {}, T0 + 3),
          attempts.move(one.id, 'recording', {}, T0 + 3),
        ]);
        expect(results.filter(Boolean)).toHaveLength(1);
        const read = await attempts.byId(one.id);
        expect(read).toMatchObject({ state: 'recording', takenAmount: '120.00', paymentRef: 'pay_1' });
      });

      it('finds an attempt by its provider ref, payment ref and nonce, and keeps the ref unique', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt(INVOICE, { nonce: 'n-1' }), T0))!;
        await attempts.move(one.id, 'open', { providerRef: 'cs_9' }, T0 + 1);
        await attempts.note(one.id, 'open', { paymentRef: 'pi_9', paidWith: { method: 'card', label: 'Visa ••4242', delayed: false } }, T0 + 2);
        expect((await attempts.byProviderRef('demo', 'test', 'cs_9'))?.id).toBe(one.id);
        expect((await attempts.byPaymentRef('demo', 'test', 'pi_9'))?.paidWith).toEqual({ method: 'card', label: 'Visa ••4242', delayed: false });
        expect((await attempts.byNonce('n-1'))?.id).toBe(one.id);
        expect(await attempts.byProviderRef('demo', 'live', 'cs_9')).toBeNull();
        const two = (await attempts.create(attempt(DOCUMENT), T0))!;
        await expect(attempts.move(two.id, 'open', { providerRef: 'cs_9' }, T0 + 3)).rejects.toThrow();
      });

      it('keeps a problem and a flag, and lists what the sweep picks up', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt(), T0))!;
        await attempts.move(one.id, 'open', { providerRef: 'cs_p' }, T0 + 1);
        await attempts.move(one.id, 'processing', {}, T0 + 2);
        expect(await attempts.flag(one.id, T0 + 3)).toBe(true);
        expect(await attempts.flag(one.id, T0 + 4)).toBe(false);
        expect((await attempts.stale(['processing'], T0 + 10)).map((a) => a.id)).toEqual([one.id]);
        expect(await attempts.stale(['processing'], T0)).toEqual([]);
        await attempts.move(one.id, 'succeeded', {}, T0 + 5);
        await attempts.move(one.id, 'recording', {}, T0 + 6);
        await attempts.move(one.id, 'record_refused', { problem: { code: 'VOIDED', message: 'The invoice was voided.' } }, T0 + 7);
        expect((await attempts.byId(one.id))?.problem).toEqual({ code: 'VOIDED', message: 'The invoice was voided.' });
        expect((await attempts.forPayable(INVOICE)).map((a) => a.id)).toEqual([one.id]);
      });
    });

    describe('attempts, at the edges', () => {
      it('claims a refused payment for its recording anew once, and only one nobody settled otherwise', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const refused = async (rowKey: string, code = 'CURRENCY_DIFFERS') => {
          const made = (await attempts.create(attempt({ ...INVOICE, rowKey })))!;
          await attempts.move(made.id, 'open', {});
          await attempts.move(made.id, 'succeeded', { takenAmount: '120.00', takenCurrency: 'EUR' });
          await attempts.move(made.id, 'recording', {});
          await attempts.move(made.id, 'record_refused', { problem: { code, message: 'no' } });
          return made.id;
        };
        const one = await refused('again-1');
        const claims = await Promise.all([1, 2, 3].map(() => attempts.recordAgain(one, 'CURRENCY_DIFFERS', T0)));
        expect(claims.sort()).toEqual(['claimed', 'not-open', 'not-open']);
        expect(await attempts.byId(one)).toMatchObject({ state: 'recording', problem: null, flaggedAt: null, updatedAt: T0 });
        // It holds the record's slot again until it is written down.
        expect(await attempts.create(attempt({ ...INVOICE, rowKey: 'again-1' }))).toBeNull();
        expect(await attempts.move(one, 'recorded', { recordedKey: 'row:x:1', recordedAt: T0 })).toBe(true);
        expect(await attempts.recordAgain(one, 'CURRENCY_DIFFERS')).toBe('not-open');

        // Refused for another reason, checked by a person, given back in part, unknown: never.
        expect(await attempts.recordAgain(await refused('again-2', 'GONE'), 'CURRENCY_DIFFERS')).toBe('not-open');
        const given = await refused('again-3');
        await attempts.commitRefund(given, '0', '1.00');
        expect(await attempts.recordAgain(given, 'CURRENCY_DIFFERS')).toBe('not-open');
        expect(await attempts.recordAgain('patt_none', 'CURRENCY_DIFFERS')).toBe('not-open');
        // Another payment of the record is on its way: the refused one stays as it is.
        const beside = await refused('again-4');
        expect(await attempts.create(attempt({ ...INVOICE, rowKey: 'again-4' }))).not.toBeNull();
        expect(await attempts.recordAgain(beside, 'CURRENCY_DIFFERS')).toBe('busy');
        expect(await attempts.byId(beside)).toMatchObject({ state: 'record_refused', problem: { code: 'CURRENCY_DIFFERS' } });
      });

      it('keeps two rows whose keys differ only in case apart, on every engine', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const lower = await attempts.create(attempt({ ...INVOICE, rowKey: 'ab' }, { nonce: 'n-ab' }), T0);
        const upper = await attempts.create(attempt({ ...INVOICE, rowKey: 'AB' }, { nonce: 'n-AB' }), T0);
        expect(lower).not.toBeNull();
        expect(upper).not.toBeNull();
        expect((await attempts.openFor({ ...INVOICE, rowKey: 'AB' }))?.id).toBe(upper!.id);
        expect((await attempts.forPayable({ ...INVOICE, rowKey: 'ab' })).map((one) => one.id)).toEqual([lower!.id]);
        expect((await attempts.byNonce('n-ab'))?.id).toBe(lower!.id);
        expect((await attempts.byNonce('N-AB'))).toBeNull();
      });

      it('names the records a payment was only tried on, once each', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const order = { kind: 'profile', connectionId: 'conn_1', tableName: 'main.orders' } as const;
        const taken = async (rowKey: string, more: { mode: 'test' | 'live'; provider?: string; nonce: string }, amount: string | null = '10.00') => {
          const one = (await attempts.create(attempt({ ...order, rowKey }, more), T0))!;
          await attempts.move(one.id, 'open', {}, T0);
          if (amount !== null) await attempts.move(one.id, 'succeeded', { takenAmount: amount, takenCurrency: 'EUR' }, T0);
        };
        await taken('1', { mode: 'test', nonce: 'n-1' });
        await taken('1', { mode: 'live', nonce: 'n-2' });
        await taken('2', { mode: 'live', nonce: 'n-3' });
        await taken('3', { mode: 'live', provider: 'pretend', nonce: 'n-4' });
        await taken('4', { mode: 'test', nonce: 'n-5' }, null);
        expect((await attempts.triedOn('conn_1', 'main.orders', ['pretend'])).sort()).toEqual(['1', '3']);
        expect(await attempts.triedOn('conn_1', 'main.orders', [])).toEqual(['1']);
        expect(await attempts.triedOn('conn_1', 'main.other', ['pretend'])).toEqual([]);
      });

      it('holds a test slot and a live slot apart', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const test = await attempts.create(attempt(INVOICE, { mode: 'test' }), T0);
        const live = await attempts.create(attempt(INVOICE, { mode: 'live', nonce: 'n-live' }), T0);
        expect(live).not.toBeNull();
        expect((await attempts.openFor(INVOICE, 'test'))?.id).toBe(test!.id);
        expect((await attempts.openFor(INVOICE, 'live'))?.id).toBe(live!.id);
        expect((await attempts.openFor(INVOICE))?.id).toBe(live!.id);
      });

      it('takes the slot back on a late success, and flags it when another attempt holds the slot', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt(), T0))!;
        await attempts.move(one.id, 'open', { providerRef: 'cs_l1' }, T0 + 1);
        await attempts.move(one.id, 'failed', {}, T0 + 2);
        expect(await attempts.openFor(INVOICE, 'test')).toBeNull();
        expect(await attempts.move(one.id, 'succeeded', {}, T0 + 3)).toBe(true);
        expect((await attempts.openFor(INVOICE, 'test'))?.id).toBe(one.id);

        const two = (await attempts.create(attempt(DOCUMENT, { nonce: 'n-2' }), T0))!;
        await attempts.move(two.id, 'open', { providerRef: 'cs_l2' }, T0 + 1);
        await attempts.move(two.id, 'expired', {}, T0 + 2);
        const three = (await attempts.create(attempt(DOCUMENT, { nonce: 'n-3' }), T0 + 3))!;
        expect(await attempts.move(two.id, 'succeeded', {}, T0 + 4)).toBe(true);
        const late = (await attempts.byId(two.id))!;
        expect(late).toMatchObject({ state: 'succeeded', openKey: null, problem: { code: 'TWO_AT_ONCE' } });
        expect(late.flaggedAt).toBe(T0 + 4);
        expect((await attempts.openFor(DOCUMENT, 'test'))?.id).toBe(three.id);
        expect((await attempts.needingLook()).map((a) => a.id)).toEqual([two.id]);
        expect(await attempts.countNeedingLook()).toBe(1);
      });

      it('counts each decline once, through events or the move, under concurrency too', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt(), T0))!;
        expect(await attempts.countFailure(one.id, false)).toBe(1);
        expect(await attempts.countFailure(one.id, false)).toBe(0);
        expect(await attempts.countFailure(one.id, true)).toBe(0);
        const added = await Promise.all([attempts.countFailure(one.id, true), attempts.countFailure(one.id, true)]);
        expect(added.reduce((a, b) => a + b, 0)).toBe(2);
        expect((await attempts.byId(one.id))).toMatchObject({ failEvents: 3, failCounted: 3 });
      });

      it('asks the longest-unasked first, by service and mode in the database, and lets stale creating attempts go', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const a = (await attempts.create(attempt(INVOICE, { nonce: 'w-a' }), T0))!;
        const b = (await attempts.create(attempt(DOCUMENT, { nonce: 'w-b' }), T0))!;
        await attempts.move(a.id, 'open', { providerRef: 'cs_wa' }, T0 + 1);
        await attempts.move(b.id, 'open', { providerRef: 'cs_wb' }, T0 + 2);
        await attempts.looked(a.id, T0 + 50);
        expect((await attempts.waitingOn('demo', 'test', ['open'], T0 + 100)).map((one) => one.id)).toEqual([b.id, a.id]);
        expect(await attempts.waitingOn('demo', 'live', ['open'], T0 + 100)).toEqual([]);
        expect(await attempts.waitingOn('other', 'test', ['open'], T0 + 100)).toEqual([]);
        expect(await attempts.countIn('demo', 'test', ['open'])).toBe(2);
        const stuck = (await attempts.create(attempt({ ...INVOICE, rowKey: 'stuck' }, { nonce: 'w-s', provider: 'gone' }), T0))!;
        expect(await attempts.abandonStale(T0 + 1, T0 + 10)).toBe(1);
        expect((await attempts.byId(stuck.id))).toMatchObject({ state: 'abandoned', openKey: null });
      });

      it('moves a capture to its next try once', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt(), T0))!;
        expect(await attempts.nextCaptureTry(one.id, 0)).toBe(true);
        expect(await attempts.nextCaptureTry(one.id, 0)).toBe(false);
        expect((await attempts.byId(one.id))!.captureTry).toBe(1);
      });
    });

    describe('events', () => {
      it('stores an event once, re-drives the unprocessed, and sweeps the old', async () => {
        const events = paymentEventsRepo(meta());
        const input = {
          provider: 'demo',
          mode: 'test',
          eventId: 'evt_1',
          type: 'checkout.succeeded',
          kind: 'checkout',
          checkoutRef: 'cs_1',
          paymentRef: null,
          refundRef: null,
          attemptId: 'pat_1',
          source: 'webhook' as const,
          body: { status: 'succeeded' },
        };
        // About no attempt of ours: never work for the sweep.
        await events.record({ ...input, eventId: 'evt_none', attemptId: null }, T0);
        await events.record({ ...input, eventId: 'evt_live', mode: 'live' }, T0);
        const first = await events.record(input, T0);
        const again = await events.record({ ...input, source: 'sweep' }, T0 + 1);
        expect(first.fresh).toBe(true);
        expect(again.fresh).toBe(false);
        expect(again.event.id).toBe(first.event.id);
        expect(again.event.body).toEqual({ status: 'succeeded' });
        expect((await events.unprocessed(T0 + 10, 100, { provider: 'demo', mode: 'test' })).map((e) => e.id)).toEqual([first.event.id]);
        expect((await events.unprocessed(T0 + 10)).map((e) => e.eventId).sort()).toEqual(['evt_1', 'evt_live']);
        expect(await events.markProcessed(first.event.id, T0 + 2)).toBe(true);
        expect(await events.markProcessed(first.event.id, T0 + 3)).toBe(false);
        expect(await events.unprocessed(T0 + 10, 100, { provider: 'demo', mode: 'test' })).toEqual([]);
        expect(await events.gc(T0 + 40 * 86_400_000, 30)).toBe(1);
      });

      it('keeps an event about money no attempt holds yet, ties it once, and gives up on it after a while', async () => {
        const events = paymentEventsRepo(meta());
        const dispute = (eventId: string, paymentRef: string, mode = 'test') => ({
          provider: 'payments-stripe',
          mode,
          eventId,
          type: 'charge.dispute.created',
          kind: 'dispute',
          checkoutRef: null,
          paymentRef,
          refundRef: null,
          attemptId: null,
          source: 'webhook' as const,
          body: { occurredAt: T0, dispute: { status: 'open', amount: '120.00', currency: 'EUR' } },
        });
        const early = (await events.record(dispute('evt_d1', 'pi_A'), T0)).event;
        await events.record(dispute('evt_d2', 'pi_B'), T0 + 1);
        await events.record(dispute('evt_d3', 'pi_A', 'live'), T0 + 2);
        expect((await events.unattached('payments-stripe', 'test', 'pi_A')).map((one) => one.eventId)).toEqual(['evt_d1']);
        expect((await events.unattached('payments-stripe', 'test', 'pi_A'))[0]!.body).toEqual({ occurredAt: T0, dispute: { status: 'open', amount: '120.00', currency: 'EUR' } });
        expect((await events.unattachedWaiting(T0 + 10, { provider: 'payments-stripe', mode: 'test' })).map((one) => one.eventId)).toEqual(['evt_d1', 'evt_d2']);
        // Never work for the redrive while it has no attempt.
        expect(await events.unprocessed(T0 + 10, 100, { provider: 'payments-stripe', mode: 'test' })).toEqual([]);
        expect(await events.attach(early.id, 'pat_A')).toBe(true);
        expect(await events.attach(early.id, 'pat_other')).toBe(false);
        expect(await events.unattached('payments-stripe', 'test', 'pi_A')).toEqual([]);
        expect((await events.unprocessed(T0 + 10, 100, { provider: 'payments-stripe', mode: 'test' })).map((one) => one.attemptId)).toEqual(['pat_A']);
        // Given up: handled, the rows kept.
        expect(await events.giveUpUnattached(T0 + 2, T0 + 100)).toBe(1);
        expect((await events.unattachedWaiting(T0 + 10, { provider: 'payments-stripe', mode: 'test' })).map((one) => one.eventId)).toEqual([]);
        expect((await events.unattachedWaiting(T0 + 10, { provider: 'payments-stripe', mode: 'live' })).map((one) => one.eventId)).toEqual(['evt_d3']);
        expect(await meta().db.selectFrom('adminium_payment_events').select('id').where('provider', '=', 'payments-stripe').execute()).toHaveLength(3);
      });
    });

    describe('payments Adminium keeps', () => {
      it('records an online payment once: the second insert is null', async () => {
        const kept = keptPaymentsRepo(meta());
        const input = {
          payable: DOCUMENT,
          number: 'REC-0012',
          amount: '120.00',
          currency: 'EUR',
          method: 'card',
          methodNote: 'Visa ••4242',
          provider: 'demo',
          mode: 'live' as const,
          attemptId: 'pat_01',
          approvalCode: null,
          cardLast4: null,
          note: null,
          paidOn: T0,
          recordedBy: 'Online payment (Demo)',
          recordedByUser: null,
        };
        const first = await kept.insert(input, T0);
        expect(first).not.toBeNull();
        expect(await kept.insert(input, T0 + 1)).toBeNull();
        expect((await kept.byAttempt('pat_01'))?.id).toBe(first!.id);
        // Manual payments carry no attempt and are never refused as duplicates.
        await kept.insert({ ...input, attemptId: null, amount: '0.1' }, T0 + 2);
        await kept.insert({ ...input, attemptId: null, amount: '0.2' }, T0 + 3);
        expect(await kept.paid(DOCUMENT, 'EUR')).toBe('120.3');
        expect(await kept.paid(DOCUMENT, 'EUR', 'test')).toBe('0');
        expect(await kept.paid(DOCUMENT, 'USD')).toBe('0');
      });

      it('takes refunds by compare-and-set, never past what was paid', async () => {
        const kept = keptPaymentsRepo(meta());
        const payment = (await kept.insert(
          {
            payable: INVOICE,
            number: null,
            amount: '120.00',
            currency: 'EUR',
            method: 'card',
            methodNote: null,
            provider: 'demo',
            mode: 'live',
            attemptId: 'pat_02',
            approvalCode: null,
            cardLast4: null,
            note: null,
            paidOn: T0,
            recordedBy: 'Online payment (Demo)',
            recordedByUser: null,
          },
          T0,
        ))!;
        expect(await kept.addRefunded(payment.id, '0', '40')).toBe(true);
        expect(await kept.addRefunded(payment.id, '0', '40')).toBe(false); // stale previous value
        expect(await kept.addRefunded(payment.id, '40', '80.01')).toBe(false); // past what was paid
        expect(await kept.paid(INVOICE, 'EUR')).toBe('80');
        expect(await kept.subtractRefunded(payment.id, '40', '40')).toBe(true);
        expect(await kept.paid(INVOICE, 'EUR')).toBe('120');
        expect(await kept.void(payment.id, 'Entered twice', T0 + 1)).toBe(true);
        expect(await kept.void(payment.id, 'Entered twice', T0 + 2)).toBe(false);
        expect(await kept.paid(INVOICE, 'EUR')).toBe('0');
        expect((await kept.byId(payment.id))?.voided).toBe(true);
      });

      it('sets what stands refunded as a total, the same again changing nothing, never past what was paid', async () => {
        const kept = keptPaymentsRepo(meta());
        const payment = (await kept.insert(
          { payable: DOCUMENT, number: null, amount: '50.00', currency: 'EUR', method: 'card', methodNote: null, provider: 'demo', mode: 'live', attemptId: 'pat_03', approvalCode: null, cardLast4: null, note: null, paidOn: T0, recordedBy: 'Online payment (Demo)', recordedByUser: null },
          T0,
        ))!;
        expect(await kept.setRefunded(payment.id, '20.00')).toBe(true);
        expect(await kept.setRefunded(payment.id, '20.00')).toBe(true);
        expect(await kept.setRefunded(payment.id, '50.01')).toBe(false);
        expect(await kept.setRefunded('kp_none', '1.00')).toBe(false);
        expect((await kept.byId(payment.id))?.refundedAmount).toBe('20.00');
        expect(await kept.setRefunded(payment.id, '0')).toBe(true);
        expect((await kept.byId(payment.id))?.refundedAmount).toBe('0');
      });
    });

    describe('refunds held on an attempt, and disputes', () => {
      async function taken(amount = '120.00', rowKey = DOCUMENT.rowKey) {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt({ ...DOCUMENT, rowKey }, { mode: 'live', nonce: `n-${Math.random().toString(36).slice(2)}` }), T0))!;
        await attempts.move(one.id, 'open', { providerRef: `cs_${one.id}` }, T0);
        await attempts.move(one.id, 'succeeded', { takenAmount: amount, takenCurrency: 'EUR', paymentRef: `pi_${one.id}` }, T0);
        return one.id;
      }

      it('holds what refunds promise back by compare-and-set, never past the money taken unless it already happened', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const id = await taken();
        expect((await attempts.byId(id))).toMatchObject({ refundCommitted: '0', dispute: null });
        expect(await attempts.commitRefund(id, '0', '40.00', T0 + 1)).toBe(true);
        expect(await attempts.commitRefund(id, '0', '50.00', T0 + 2)).toBe(false); // moved by another first
        expect(await attempts.commitRefund(id, '40.00', '120.01', T0 + 3)).toBe(false); // past what was taken
        expect(await attempts.commitRefund(id, '40.00', '130.00', T0 + 4, true)).toBe(true); // made at the provider
        expect(await attempts.commitRefund('pat_none', '0', '1', T0 + 5)).toBe(false);
        expect((await attempts.byId(id))?.refundCommitted).toBe('130.00');
        // No money taken: nothing may be held.
        const open = (await attempts.create(attempt(DOCUMENT, { mode: 'live', nonce: 'n-open-1', payable: { ...DOCUMENT, rowKey: 'idoc_2' } }), T0))!;
        expect(await attempts.commitRefund(open.id, '0', '1.00', T0 + 6)).toBe(false);
      });

      it('opens a dispute once, closes it once, opens it again, and lists the disputed', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const id = await taken();
        expect(await attempts.noteDispute(id, 'open', T0 + 2)).toBe(true);
        expect(await attempts.noteDispute(id, 'open', T0 + 3)).toBe(false);
        expect((await attempts.byId(id))?.dispute).toEqual({ state: 'open', at: T0 + 2, closedAt: null, outcome: null });
        expect((await attempts.disputed('open')).map((one) => one.id)).toEqual([id]);
        expect(await attempts.noteDispute(id, 'closed', T0 + 4)).toBe(true);
        expect((await attempts.byId(id))?.dispute).toEqual({ state: 'closed', at: T0 + 2, closedAt: T0 + 4, outcome: null });
        expect(await attempts.disputed('open')).toEqual([]);
        expect((await attempts.disputed('closed')).map((one) => one.id)).toEqual([id]);
        expect(await attempts.noteDispute(id, 'open', T0 + 5)).toBe(true);
        expect((await attempts.byId(id))?.dispute).toEqual({ state: 'open', at: T0 + 5, closedAt: null, outcome: null });
      });

      it('takes dispute events in any order: a close before its open, an update after the close, an old open', async () => {
        const attempts = paymentAttemptsRepo(meta());
        // The close came first: closed, and the open that follows (older) changes nothing.
        const first = await taken();
        expect(await attempts.noteDispute(first, 'closed', T0 + 20)).toBe(true);
        expect((await attempts.byId(first))?.dispute).toEqual({ state: 'closed', at: T0 + 20, closedAt: T0 + 20, outcome: null });
        expect(await attempts.noteDispute(first, 'open', T0 + 10)).toBe(false);
        expect(await attempts.noteDispute(first, 'closed', T0 + 21)).toBe(false);
        // An update after the close never reopens it; a new dispute after it does.
        expect(await attempts.noteDispute(first, 'open', T0 + 30, false)).toBe(false);
        expect((await attempts.byId(first))?.dispute?.state).toBe('closed');
        expect(await attempts.noteDispute(first, 'open', T0 + 40)).toBe(true);
        // A close older than the open it would close is a close of something before it.
        expect(await attempts.noteDispute(first, 'closed', T0 + 35)).toBe(false);
        expect((await attempts.byId(first))?.dispute).toEqual({ state: 'open', at: T0 + 40, closedAt: null, outcome: null });
        // An update about a dispute never heard of opens it.
        const second = await taken('120.00', 'idoc_9');
        expect(await attempts.noteDispute(second, 'open', T0 + 5, false)).toBe(true);
        expect(await attempts.noteDispute(second, 'open', T0 + 6)).toBe(false);
      });

      it('keeps how a dispute ended, takes the outcome a later close says, and forgets it when a new dispute opens', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const won = await taken();
        expect(await attempts.noteDispute(won, 'open', T0 + 2)).toBe(true);
        expect(await attempts.noteDispute(won, 'closed', T0 + 4, false, 'won')).toBe(true);
        expect((await attempts.byId(won))?.dispute).toEqual({ state: 'closed', at: T0 + 2, closedAt: T0 + 4, outcome: 'won' });
        // Said once: a later close changes nothing.
        expect(await attempts.noteDispute(won, 'closed', T0 + 5, false, 'lost')).toBe(false);
        expect((await attempts.byId(won))?.dispute?.outcome).toBe('won');
        // A new dispute: open again, with no outcome yet.
        expect(await attempts.noteDispute(won, 'open', T0 + 6)).toBe(true);
        expect((await attempts.byId(won))?.dispute).toEqual({ state: 'open', at: T0 + 6, closedAt: null, outcome: null });

        // A close that said nothing, then one that says it was lost.
        const lost = await taken('120.00', 'idoc_lost');
        expect(await attempts.noteDispute(lost, 'open', T0 + 2)).toBe(true);
        expect(await attempts.noteDispute(lost, 'closed', T0 + 4)).toBe(true);
        expect((await attempts.byId(lost))?.dispute?.outcome).toBeNull();
        // Not an older one, though.
        expect(await attempts.noteDispute(lost, 'closed', T0 + 3, false, 'lost')).toBe(false);
        expect(await attempts.noteDispute(lost, 'closed', T0 + 7, false, 'lost')).toBe(true);
        expect((await attempts.byId(lost))?.dispute).toEqual({ state: 'closed', at: T0 + 2, closedAt: T0 + 7, outcome: 'lost' });
      });

      it('starts a dispute when the provider opened it, when no earlier open was heard, and keeps a start once recorded', async () => {
        const attempts = paymentAttemptsRepo(meta());
        // The close is the first event heard (the open came under an add-on that did not listen): it starts when it opened.
        const closedFirst = await taken('120.00', 'idoc_open_1');
        expect(await attempts.noteDispute(closedFirst, 'closed', T0 + 50, false, 'lost', T0 + 5)).toBe(true);
        expect((await attempts.byId(closedFirst))?.dispute).toEqual({ state: 'closed', at: T0 + 5, closedAt: T0 + 50, outcome: 'lost' });
        // News of an open dispute never heard of (PayPal's capture reversal) starts it when it opened too.
        const reversed = await taken('120.00', 'idoc_open_2');
        expect(await attempts.noteDispute(reversed, 'open', T0 + 30, false, null, T0 + 10)).toBe(true);
        expect((await attempts.byId(reversed))?.dispute).toMatchObject({ state: 'open', at: T0 + 10 });
        // A start once recorded stays: the open heard later, and the close, change nothing of it.
        expect(await attempts.noteDispute(reversed, 'open', T0 + 31, true, null, T0 + 8)).toBe(false);
        expect(await attempts.noteDispute(reversed, 'closed', T0 + 60, false, 'won', T0 + 8)).toBe(true);
        expect((await attempts.byId(reversed))?.dispute).toEqual({ state: 'closed', at: T0 + 10, closedAt: T0 + 60, outcome: 'won' });
        // Never after the event that tells of it; nothing said is the event's own time.
        const odd = await taken('120.00', 'idoc_open_3');
        expect(await attempts.noteDispute(odd, 'closed', T0 + 40, false, 'lost', T0 + 90)).toBe(true);
        expect((await attempts.byId(odd))?.dispute?.at).toBe(T0 + 40);
        const unsaid = await taken('120.00', 'idoc_open_4');
        expect(await attempts.noteDispute(unsaid, 'closed', T0 + 40, false, 'lost', null)).toBe(true);
        expect((await attempts.byId(unsaid))?.dispute?.at).toBe(T0 + 40);
      });

      it('takes a later "won" over "lost" (a chargeback read as lost when filed), never the reverse', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const id = await taken('120.00', 'idoc_won_late');
        expect(await attempts.noteDispute(id, 'open', T0 + 2)).toBe(true);
        expect(await attempts.noteDispute(id, 'closed', T0 + 4, false, 'lost')).toBe(true);
        // Not an older one.
        expect(await attempts.noteDispute(id, 'closed', T0 + 3, false, 'won')).toBe(false);
        expect(await attempts.noteDispute(id, 'closed', T0 + 9, false, 'won')).toBe(true);
        expect((await attempts.byId(id))?.dispute).toEqual({ state: 'closed', at: T0 + 2, closedAt: T0 + 9, outcome: 'won' });
        expect(await attempts.noteDispute(id, 'closed', T0 + 12, false, 'lost')).toBe(false);
        expect((await attempts.byId(id))?.dispute?.outcome).toBe('won');
      });

      it('lets one writer at a time hold an attempt, each seeing what the one before made', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const id = await taken('120.00', 'idoc_held');
        const seen: string[] = [];
        const writer = (name: string, pause: number) =>
          attempts.holding(id, async (held, attempt) => {
            const before = (await refundsRepo(held).forAttempt(id)).map((row) => row.idempotencyKey);
            seen.push(`${name} saw [${before.join(',')}] held ${attempt.refundCommitted}`);
            await new Promise((resolve) => setTimeout(resolve, pause));
            await refundsRepo(held).create({ attemptId: id, paymentId: null, provider: 'demo', mode: 'live', paymentRef: `pi_${id}`, amount: '10.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: `held-${name}-${id}`, source: 'provider', requestedBy: null, state: 'succeeded' }, T0);
            expect(await paymentAttemptsRepo(held).commitRefund(id, attempt.refundCommitted, name === 'a' ? '10.00' : '20.00', T0, true)).toBe(true);
            return name;
          });
        // Both start at once; the second waits for the first to commit, then reads its row and its hold.
        const [a, b] = await Promise.all([writer('a', 150), (async () => { await new Promise((resolve) => setTimeout(resolve, 20)); return writer('b', 0); })()]);
        expect([a, b]).toEqual(['a', 'b']);
        expect(seen).toEqual(['a saw [] held 0', `b saw [held-a-${id}] held 10.00`]);
        expect((await attempts.byId(id))?.refundCommitted).toBe('20.00');
        // A writer that throws leaves nothing behind.
        await expect(attempts.holding(id, async (held) => {
          await refundsRepo(held).create({ attemptId: id, paymentId: null, provider: 'demo', mode: 'live', paymentRef: `pi_${id}`, amount: '1.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: `held-c-${id}`, source: 'provider', requestedBy: null }, T0);
          throw new Error('no');
        })).rejects.toThrow('no');
        expect(await refundsRepo(meta()).byKey(`held-c-${id}`)).toBeNull();
        expect(await attempts.holding('pat_none', async () => 'ran')).toBeNull();
      });

      it('lets a provider refund take on only a lost dispute’s row that still stands', async () => {
        const refunds = refundsRepo(meta());
        const id = await taken('120.00', 'idoc_adopt');
        const lost = async (key: string) => (await refunds.create({ attemptId: id, paymentId: null, provider: 'demo', mode: 'live', paymentRef: `pi_${id}`, amount: '120.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: key, source: 'dispute', requestedBy: null, state: 'succeeded' }, T0)).refund;
        const standing = await lost(`dispute-a-${id}`);
        expect(await refunds.adoptForDispute(standing.id, `re_a_${id}`, T0 + 1)).toBe(true);
        expect(await refunds.adoptForDispute(standing.id, `re_b_${id}`, T0 + 2)).toBe(false);
        // Undone (the dispute was won after all): the money came back, so no refund is that money.
        const undone = await lost(`dispute-b-${id}`);
        expect(await refunds.move(undone.id, 'failed', { failureMessage: 'won' }, T0 + 3)).toBe(true);
        expect(await refunds.adoptForDispute(undone.id, `re_c_${id}`, T0 + 4)).toBe(false);
      });

      it('finds the refunds the record has not followed yet, on payments already written down', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const refunds = refundsRepo(meta());
        const id = await taken();
        const make = async (key: string) => (await refunds.create({ attemptId: id, paymentId: null, provider: 'demo', mode: 'live', paymentRef: `pi_${id}`, amount: '10.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: key, source: 'staff', requestedBy: null }, T0)).refund;
        const done = await make(`rk-u1-${id}`);
        const undone = await make(`rk-u2-${id}`);
        const gone = await make(`rk-u3-${id}`);
        const waiting = await make(`rk-u4-${id}`);
        await refunds.move(done.id, 'succeeded', { providerRefundId: `re_u1_${id}` }, T0 + 1);
        await refunds.move(undone.id, 'succeeded', { providerRefundId: `re_u2_${id}` }, T0 + 2);
        await refunds.markApplied(undone.id, T0 + 3);
        await refunds.move(undone.id, 'failed', {}, T0 + 4);
        await refunds.move(gone.id, 'succeeded', { providerRefundId: `re_u3_${id}` }, T0 + 5);
        expect(await refunds.setProblem(gone.id, 'RECORD_GONE', T0 + 6)).toBe(true);
        expect(await refunds.setProblem(gone.id, 'RECORD_GONE', T0 + 7)).toBe(false);
        // Not written down yet: nothing to follow.
        expect(await refunds.unfollowed()).toEqual([]);
        await attempts.move(id, 'recording', {}, T0 + 8);
        await attempts.move(id, 'recorded', { recordedKey: 'kept:pay_1', recordedAt: T0 + 8 }, T0 + 8);
        expect((await refunds.unfollowed()).map((one) => one.id)).toEqual([done.id, undone.id]);
        // A write that failed is retried; once it lands, the problem is cleared.
        expect(await refunds.setProblem(done.id, 'NOT_WRITTEN', T0 + 9)).toBe(true);
        expect((await refunds.unfollowed()).map((one) => one.id)).toEqual([undone.id, done.id]);
        expect(await refunds.setProblem(done.id, null, T0 + 10, 'NOT_WRITTEN')).toBe(true);
        expect(await refunds.setProblem(gone.id, null, T0 + 10, 'NOT_WRITTEN')).toBe(false);
        expect((await refunds.byId(gone.id))?.problemCode).toBe('RECORD_GONE');
        // A problem needs a person's look like a refund made at the provider.
        expect(await refunds.countNeedingLook()).toBe(1);
        expect((await refunds.list({ needingLook: true })).map((one) => one.id)).toEqual([gone.id]);
        // A refund whose answer was lost takes the id an event brought, only while it has none.
        expect(await refunds.adopt(waiting.id, `re_u4_${id}`, T0 + 11)).toBe(true);
        expect(await refunds.adopt(waiting.id, `re_u5_${id}`, T0 + 12)).toBe(false);
        expect((await refunds.byId(waiting.id))?.providerRefundId).toBe(`re_u4_${id}`);
      });

      it('needs a look while a dispute is open and unchecked, and again when it opens anew', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const id = await taken();
        expect(await attempts.countNeedingLook()).toBe(0);
        await attempts.noteDispute(id, 'open', T0 + 10);
        expect((await attempts.needingLook()).map((one) => one.id)).toEqual([id]);
        expect(await attempts.countNeedingLook()).toBe(1);
        expect(await attempts.check(id, null, null, T0 + 11)).toBe(true);
        expect(await attempts.check(id, null, null, T0 + 12)).toBe(false);
        expect(await attempts.countNeedingLook()).toBe(0);
        await attempts.noteDispute(id, 'closed', T0 + 20);
        await attempts.noteDispute(id, 'open', T0 + 30);
        expect(await attempts.countNeedingLook()).toBe(1);
      });
    });

    describe('a dispute beside something else to look at', () => {
      it('takes a look at the dispute as that alone: what it hides needs its own once the bank has decided', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt({ ...DOCUMENT, rowKey: 'waits' }, { mode: 'live', nonce: 'n-waits' }), T0))!;
        await attempts.move(one.id, 'open', { providerRef: 'cs_waits' }, T0);
        await attempts.move(one.id, 'succeeded', { takenAmount: '120.00', takenCurrency: 'EUR', paymentRef: 'pi_waits' }, T0);
        const others = await attempts.countNeedingLook();
        await meta().db.updateTable('adminium_payment_attempts').set({ problemCode: 'REFUND_OWED', flaggedAt: T0 + 5 }).where('id', '=', one.id).execute();
        await attempts.noteDispute(one.id, 'open', T0 + 10);
        // One payment, one look at a time.
        expect(await attempts.countNeedingLook()).toBe(others + 1);
        expect(await attempts.check(one.id, 'usr_1', 'Answered.', T0 + 11)).toBe(true);
        expect(await attempts.check(one.id, 'usr_1', 'Paid another way.', T0 + 12)).toBe(false);
        expect(await attempts.byId(one.id)).toMatchObject({ check: null, disputeCheck: { at: T0 + 11, by: 'usr_1', note: 'Answered.' } });
        expect(await attempts.countNeedingLook()).toBe(others);
        await attempts.noteDispute(one.id, 'closed', T0 + 20, false, 'won');
        expect(await attempts.countNeedingLook()).toBe(others + 1);
        expect(await attempts.check(one.id, 'usr_1', 'Paid another way.', T0 + 21)).toBe(true);
        expect(await attempts.countNeedingLook()).toBe(others);
      });

      it('keeps what waits for the bank, and what the bank took', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt({ ...DOCUMENT, rowKey: 'took' }, { mode: 'live', nonce: 'n-took' }), T0))!;
        const took = { dispute: T0, amount: '12.00', currency: 'EUR', since: T0, until: T0 + 5, closedAt: T0 + 5 };
        await attempts.setDisputeTook(one.id, took);
        await attempts.setOwedWaits(one.id, [{ kind: 'payments.auto-refund', payload: { attemptId: one.id }, amount: '12.00' }]);
        expect(await attempts.byId(one.id)).toMatchObject({ disputeTook: took, owedWaits: [{ kind: 'payments.auto-refund', payload: { attemptId: one.id }, amount: '12.00' }] });
        await attempts.setOwedWaits(one.id, []);
        expect((await attempts.byId(one.id))!.owedWaits).toEqual([]);
      });

      it('keeps what was given back otherwise than by a refund, whatever becomes of its mark', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const one = (await attempts.create(attempt({ ...DOCUMENT, rowKey: 'given' }, { mode: 'live', nonce: 'n-given' }), T0))!;
        expect(one.owedGiven).toEqual([]);
        const given = [{ amount: '12.00', at: T0, how: 'checked' as const }, { amount: '3.50', at: T0 + 1, how: 'service' as const }];
        await attempts.setOwedGiven(one.id, given);
        expect((await attempts.byId(one.id))!.owedGiven).toEqual(given);
        await attempts.setOwedGiven(one.id, []);
        expect((await attempts.byId(one.id))!.owedGiven).toEqual([]);
      });
    });

    describe('refunds', () => {
      const base = {
        attemptId: 'pat_1',
        paymentId: null,
        provider: 'demo',
        mode: 'live' as const,
        paymentRef: 'pi_1',
        amount: '40.00',
        currency: 'EUR',
        reason: 'requested_by_customer',
        note: null,
        source: 'staff' as const,
        requestedBy: null,
      };

      it('makes one refund per idempotency key, whatever the double click', async () => {
        const refunds = refundsRepo(meta());
        const [a, b] = await Promise.all([
          refunds.create({ ...base, idempotencyKey: 'rk-1' }, T0),
          refunds.create({ ...base, idempotencyKey: 'rk-1' }, T0),
        ]);
        expect([a.fresh, b.fresh].filter(Boolean)).toHaveLength(1);
        expect(a.refund.id).toBe(b.refund.id);
        expect(await refunds.committed('pi_1')).toBe('40');
      });

      it('moves through its states, fails after success, and is applied and undone once', async () => {
        const refunds = refundsRepo(meta());
        const { refund } = await refunds.create({ ...base, idempotencyKey: 'rk-2' }, T0);
        expect(await refunds.move(refund.id, 'pending', { providerRefundId: 're_1' }, T0 + 1)).toBe(true);
        expect(await refunds.markApplied(refund.id, T0 + 2)).toBe(false); // not succeeded yet
        expect(await refunds.move(refund.id, 'succeeded', {}, T0 + 3)).toBe(true);
        expect(await refunds.markApplied(refund.id, T0 + 4)).toBe(true);
        expect(await refunds.markApplied(refund.id, T0 + 5)).toBe(false);
        expect(await refunds.move(refund.id, 'failed', { failureMessage: 'The card was closed.' }, T0 + 6)).toBe(true);
        expect(await refunds.markUndone(refund.id, T0 + 7)).toBe(true);
        expect(await refunds.markUndone(refund.id, T0 + 8)).toBe(false);
        expect(await refunds.committed('pi_1')).toBe('0');
        expect((await refunds.byProviderId('demo', 'live', 're_1'))?.state).toBe('failed');
        expect(await refunds.move(refund.id, 'pending', {}, T0 + 9)).toBe(false);
      });

      it('gives a refund without an answer one new key, and its id once it is known to be done', async () => {
        const refunds = refundsRepo(meta());
        const { refund } = await refunds.create({ ...base, idempotencyKey: 'rk-again', sentAt: T0 }, T0);
        expect(refund).toMatchObject({ sentAt: T0, sentAs: null });
        // Two servers that read the same row: one key is kept.
        const both = await Promise.all([refunds.sendAs(refund, 'one', T0 + 5, T0 + 5), refunds.sendAs(refund, 'two', T0 + 6, T0 + 6)]);
        expect(both.filter(Boolean)).toHaveLength(1);
        const now = (await refunds.byId(refund.id))!;
        expect(['one', 'two']).toContain(now.sentAs);
        expect(await refunds.sendAs(now, 'three', T0 + 7)).toBe(true);
        expect(await refunds.adoptDone(refund.id, 're_again')).toBe(false); // not known to be done yet
        expect(await refunds.move(refund.id, 'succeeded', {}, T0 + 8)).toBe(true);
        expect(await refunds.sendAs({ id: refund.id, sentAs: 'three' }, 'four', T0 + 9)).toBe(false);
        expect(await refunds.adoptDone(refund.id, 're_again')).toBe(true);
        expect(await refunds.adoptDone(refund.id, 're_other')).toBe(false);
        expect(await refunds.byId(refund.id)).toMatchObject({ state: 'succeeded', providerRefundId: 're_again', sentAt: T0 + 7, sentAs: 'three' });
      });

      it('keeps that nothing of a refund was sent, until it is', async () => {
        const refunds = refundsRepo(meta());
        const { refund } = await refunds.create({ ...base, idempotencyKey: 'rk-unsent', sentAt: T0, unsent: true }, T0);
        expect([refund.unsent, (await refunds.byId(refund.id))!.unsent]).toEqual([true, true]);
        expect(await refunds.sending(refund.id, T0)).toBe(true);
        expect(await refunds.byId(refund.id)).toMatchObject({ unsent: false, sentAt: T0, state: 'requested' });
        // Sent by now: not closed as never sent. And one that is closed is not sent.
        expect(await refunds.move(refund.id, 'failed', { failedAs: 'not-sent' }, T0)).toBe(false);
        const { refund: left } = await refunds.create({ ...base, idempotencyKey: 'rk-unsent-left', sentAt: T0, unsent: true }, T0);
        expect(await refunds.move(left.id, 'failed', { failedAs: 'not-sent' }, T0)).toBe(true);
        expect(await refunds.sending(left.id, T0)).toBe(false);
        expect(await refunds.byId(left.id)).toMatchObject({ state: 'failed', unsent: true });
        const { refund: again } = await refunds.create({ ...base, idempotencyKey: 'rk-unsent-key', sentAt: T0, unsent: true }, T0);
        expect(await refunds.sendAs(again, 'new', T0 + 5)).toBe(true);
        expect((await refunds.byId(again.id))!.unsent).toBe(false);
        expect((await refunds.create({ ...base, idempotencyKey: 'rk-sent', sentAt: T0 }, T0)).refund.unsent).toBe(false);
      });

      it('keeps why a refund is closed as a word of its own, one from a later version as it is', async () => {
        const refunds = refundsRepo(meta());
        for (const [n, word] of [REFUND_NO_ANSWER, REFUND_NOT_SENT, 'a-later-word', undefined].entries()) {
          const { refund } = await refunds.create({ ...base, idempotencyKey: `rk-word-${String(n)}`, unsent: word === REFUND_NOT_SENT }, T0);
          expect(refund.failedAs).toBeNull();
          expect(await refunds.move(refund.id, 'failed', word === undefined ? { failureMessage: 'The card was closed.' } : { failedAs: word }, T0 + 1)).toBe(true);
          expect(await refunds.byId(refund.id)).toMatchObject({ state: 'failed', failedAs: word ?? null, failureMessage: word === undefined ? 'The card was closed.' : null });
        }
      });

      it('records a refund made at the provider as already settled', async () => {
        const refunds = refundsRepo(meta());
        const { refund } = await refunds.create(
          { ...base, idempotencyKey: 'provider:re_9', source: 'provider', state: 'succeeded', providerRefundId: 're_9' },
          T0,
        );
        expect(refund).toMatchObject({ state: 'succeeded', source: 'provider', settledAt: T0 });
      });

      it('records a lost dispute as a refund of its own, done, and shows it to a person until checked', async () => {
        const refunds = refundsRepo(meta());
        const { refund } = await refunds.create({ ...base, idempotencyKey: 'dispute:pat_1:1', source: 'dispute', state: 'succeeded' }, T0);
        expect(refund).toMatchObject({ state: 'succeeded', source: 'dispute', providerRefundId: null, settledAt: T0 });
        expect((await refunds.byId(refund.id))?.source).toBe('dispute');
        expect((await refunds.list({ needingLook: true })).map((one) => one.id)).toContain(refund.id);
        const before = await refunds.countNeedingLook();
        expect(await refunds.check(refund.id, null, null, T0 + 1)).toBe(true);
        expect(await refunds.countNeedingLook()).toBe(before - 1);
      });

      it("asks one refund per app refund row, found again by that row, whoever asks", async () => {
        const refunds = refundsRepo(meta());
        const row = { connectionId: 'conn_1', table: 'public.order_refunds', rowKey: '7' };
        const made = await refunds.create({ ...base, idempotencyKey: appRefundKeyOf(row), source: 'app', appRow: row }, T0);
        expect(made.fresh).toBe(true);
        expect(made.refund).toMatchObject({ source: 'app', appRow: row });
        expect(appRefundKeyOf(row)).toMatch(/^app:[A-Za-z0-9_-]{43}$/);
        expect(appRefundKeyOf({ ...row, rowKey: '8' })).not.toBe(appRefundKeyOf(row));
        const again = await refunds.create({ ...base, idempotencyKey: appRefundKeyOf(row), source: 'auto', appRow: row }, T0 + 1);
        expect(again).toMatchObject({ fresh: false, refund: { id: made.refund.id, source: 'app' } });
        expect((await refunds.forAppRow(row))?.id).toBe(made.refund.id);
        expect(await refunds.forAppRow({ ...row, rowKey: '9' })).toBeNull();
        // A refund asked in Adminium names no app row.
        expect((await refunds.create({ ...base, idempotencyKey: 'rk-plain' }, T0)).refund.appRow).toBeNull();
      });

      it('lists the refunds still on their way, longest waiting first, and the refunds of one attempt', async () => {
        const refunds = refundsRepo(meta());
        const a = (await refunds.create({ ...base, attemptId: 'pat_w', idempotencyKey: 'rk-w1' }, T0)).refund;
        const b = (await refunds.create({ ...base, attemptId: 'pat_w', idempotencyKey: 'rk-w2' }, T0 + 10)).refund;
        const c = (await refunds.create({ ...base, attemptId: 'pat_v', idempotencyKey: 'rk-w3' }, T0 + 20)).refund;
        await refunds.move(c.id, 'succeeded', { providerRefundId: 're_w3' }, T0 + 30);
        expect((await refunds.waiting(T0 + 100)).map((one) => one.id)).toEqual([a.id, b.id]);
        expect((await refunds.waiting(T0 + 5)).map((one) => one.id)).toEqual([a.id]);
        expect((await refunds.forAttempt('pat_w')).map((one) => one.id)).toEqual([a.id, b.id]);
        expect(await refunds.forAttempt('pat_none')).toEqual([]);
      });
    });

    describe('links', () => {
      it('keeps one current link per payable', async () => {
        const links = paymentLinksRepo(meta());
        const first = await links.mint({ tokenHash: 'h1', tokenSealed: 's1', payable: INVOICE, mode: 'live', expiresAt: T0 + 1, createdBy: null }, T0);
        expect(first.replaced).toBe(false);
        const second = await links.mint({ tokenHash: 'h2', tokenSealed: 's2', payable: INVOICE, mode: 'live', expiresAt: T0 + 1, createdBy: null }, T0);
        expect(second.replaced).toBe(true);
        expect((await links.byHash('h1'))?.current).toBe(false);
        expect((await links.currentFor(INVOICE))?.id).toBe(second.link.id);
        expect(await links.revoke(second.link.id, T0 + 2)).toBe(true);
        expect(await links.currentFor(INVOICE)).toBeNull();
        expect((await links.byId(second.link.id))?.revokedAt).toBe(T0 + 2);
        expect((await links.byId(second.link.id))?.revokeReason).toBeNull();
      });

      it("keeps a public start's own link current beside the shop's, never in its place", async () => {
        const links = paymentLinksRepo(meta());
        const shop = await links.mint({ tokenHash: 'p-s1', tokenSealed: 's1', payable: INVOICE, mode: 'live', expiresAt: T0 + 9, createdBy: 'usr_1' }, T0);
        const pub = await links.mint({ tokenHash: 'p-p1', tokenSealed: 's2', payable: INVOICE, mode: 'live', expiresAt: T0 + 9, createdBy: null, audience: 'public' }, T0);
        expect(pub.replaced).toBe(false);
        expect(pub.link.audience).toBe('public');
        expect(await links.currentFor(INVOICE)).toMatchObject({ id: shop.link.id, audience: 'staff' });
        expect(await links.currentFor(INVOICE, 'public')).toMatchObject({ id: pub.link.id, audience: 'public', current: true });
        // A new public link replaces only the public one; a paid record ends both.
        const again = await links.mint({ tokenHash: 'p-p2', tokenSealed: 's3', payable: INVOICE, mode: 'live', expiresAt: T0 + 9, createdBy: null, audience: 'public' }, T0);
        expect(again.replaced).toBe(true);
        expect((await links.currentFor(INVOICE))?.id).toBe(shop.link.id);
        expect(await links.retire(INVOICE)).toBe(2);
        expect(await links.currentFor(INVOICE)).toBeNull();
        expect(await links.currentFor(INVOICE, 'public')).toBeNull();
      });

      it('ends every current test link at once, saying why, and leaves live ones', async () => {
        const links = paymentLinksRepo(meta());
        const test = await links.mint({ tokenHash: 't1', tokenSealed: 's1', payable: INVOICE, mode: 'test', expiresAt: T0 + 9, createdBy: null }, T0);
        const live = await links.mint({ tokenHash: 'l1', tokenSealed: 's2', payable: DOCUMENT, mode: 'live', expiresAt: T0 + 9, createdBy: null }, T0);
        expect(await links.revokeTestLinks(T0 + 1)).toBe(1);
        expect(await links.byId(test.link.id)).toMatchObject({ current: false, revokedAt: T0 + 1, revokeReason: 'test-ended' });
        expect(await links.byId(live.link.id)).toMatchObject({ current: true, revokedAt: null });
        expect(await links.revokeTestLinks(T0 + 2)).toBe(0);
      });
    });

    describe('profiles, ways to pay, settings and counters', () => {
      it('marks a table payable once, and reads a broken mapping as not payable', async () => {
        const conn = await connectionsRepo(meta(), testCrypto).create({
          name: 'shop',
          engine: 'postgres',
          introspectDsn: 'postgres://ro:s@db/shop',
          dataDsn: 'postgres://rw:s@db/shop',
        });
        const profiles = payableProfilesRepo(meta());
        const mapping = {
          label: 'order_no',
          amount: { column: 'total', unit: null },
          currency: { column: 'currency' },
          due: null,
          payments: { kind: 'kept' as const },
          status: { column: 'status', paid: 'Paid', refunded: 'Cancelled' },
          customerEmail: 'email',
          customerCountry: 'country',
          pageFields: ['order_no'],
        };
        const profile = await profiles.create({ connectionId: conn.id, tableName: 'public.catering_orders', mapping, ownerApp: null, createdBy: null }, T0);
        expect(profile?.mapping).toEqual(mapping);
        expect(await profiles.create({ connectionId: conn.id, tableName: 'public.catering_orders', mapping, ownerApp: null, createdBy: null })).toBeNull();
        // Paid into the table's own payments, the due must come from the table's balance column.
        const own = { ...mapping, due: null, payments: { kind: 'table' as const, table: 'public.payments', link: 'order_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: {} }, note: null, voided: null, reference: 'payment_ref' } };
        await expect(profiles.create({ connectionId: conn.id, tableName: 'public.other', mapping: own as never, ownerApp: null, createdBy: null })).rejects.toThrow(/balance column/);
        expect((await profiles.byTable(conn.id, 'public.catering_orders'))?.id).toBe(profile!.id);
        await meta().db.updateTable('adminium_payable_profiles').set({ mapping: JSON.stringify({ amount: 3 }) }).where('id', '=', profile!.id).execute();
        expect((await profiles.byId(profile!.id))?.mapping).toBeNull();
        expect(await profiles.update(profile!.id, { mapping, enabled: false }, T0 + 1)).toBe(true);
        expect(await profiles.byId(profile!.id)).toMatchObject({ mapping, enabled: false });
        expect((await profiles.list(conn.id)).length).toBe(1);
      });

      it('saves a way to pay by source and method', async () => {
        const methods = paymentMethodsRepo(meta());
        await methods.put({ source: 'manual', method: 'cash-on-delivery', label: { 'en-US': 'Cash on delivery' }, enabled: true, rules: NO_RULES, details: null, position: 2 }, T0);
        const saved = await methods.put(
          { source: 'manual', method: 'cash-on-delivery', label: null, enabled: false, rules: { ...NO_RULES, countries: ['DE', 'AT'], max: '150.00' }, details: null, position: 2 },
          T0 + 1,
        );
        expect(saved).toMatchObject({ enabled: false, rules: { countries: ['DE', 'AT'], max: '150.00' } });
        expect(await methods.list()).toHaveLength(1);
        expect(await methods.remove('manual', 'cash-on-delivery')).toBe(true);
      });

      it('keeps small documents by name, parsed with their schema', async () => {
        const settings = paymentSettingsRepo(meta());
        const schema = z.object({ shopName: z.string() });
        expect(await settings.get('page', schema)).toBeNull();
        await settings.set('page', schema, { shopName: 'Crumb & Co.' }, T0);
        await settings.set('page', schema, { shopName: 'Crumb & Co. GmbH' }, T0 + 1);
        expect(await settings.get('page', schema)).toEqual({ shopName: 'Crumb & Co. GmbH' });
        expect(await settings.get('page', z.object({ other: z.number() }))).toBeNull();
      });

      it('claims a document once in every process, and drops old claims by prefix', async () => {
        const settings = paymentSettingsRepo(meta());
        const schema = z.object({ at: z.number() });
        const claims = await Promise.all(Array.from({ length: 4 }, () => settings.claim('notice:landed:pat_1', schema, { at: T0 }, T0)));
        expect(claims.filter(Boolean)).toHaveLength(1);
        expect(await settings.claim('notice:landed:pat_2', schema, { at: T0 + 5 }, T0 + 5)).toBe(true);
        await settings.set('page', z.object({ shopName: z.string() }), { shopName: 'kept' }, T0);
        expect(await settings.gcPrefix('notice:', T0 + 1)).toBe(1);
        expect(await settings.get('notice:landed:pat_2', schema)).toEqual({ at: T0 + 5 });
        expect(await settings.get('page', z.object({ shopName: z.string() }))).toEqual({ shopName: 'kept' });
        await expect(settings.gcPrefix('notice_%', T0)).rejects.toThrow(/plain prefix/);
      });

      it('holds a lease for one at a time, and gives it to the next once it ran out', async () => {
        const settings = paymentSettingsRepo(meta());
        const both = await Promise.all(Array.from({ length: 4 }, (_, n) => settings.takeLease('run:a', T0, T0 + 100 + n)));
        expect(both.filter(Boolean)).toHaveLength(1);
        const until = T0 + 100 + both.indexOf(true);
        expect(await settings.takeLease('run:a', until - 1, T0 + 500)).toBe(false);
        expect(await settings.renewLease('run:a', until, T0 + 200)).toBe(true);
        // Whoever holds an older one renews and frees nothing.
        expect(await settings.renewLease('run:a', until, T0 + 900)).toBe(false);
        await settings.endLease('run:a', until);
        expect(await settings.takeLease('run:a', T0 + 150, T0 + 500)).toBe(false);
        // Its server is gone: free again as it runs out.
        const next = await Promise.all(Array.from({ length: 4 }, (_, n) => settings.takeLease('run:a', T0 + 200, T0 + 300 + n)));
        expect(next.filter(Boolean)).toHaveLength(1);
        expect(await settings.renewLease('run:a', T0 + 200, T0 + 900)).toBe(false);
        await settings.endLease('run:a', T0 + 300 + next.indexOf(true));
        expect(await settings.takeLease('run:a', T0 + 201, T0 + 400)).toBe(true);
        expect(await settings.takeLease('run:b', T0, T0 + 1)).toBe(true);
      });

      it('counts every hit per hour, under concurrency too', async () => {
        const counters = paymentCountersRepo(meta());
        await Promise.all(Array.from({ length: 8 }, () => counters.hit('link:1', T0)));
        expect(await counters.read('link:1', T0)).toBe(8);
        expect(await counters.hit('link:1', T0 + 1)).toBe(9);
        expect(await counters.read('link:1', T0 + 3_600_000)).toBe(0);
        expect(await counters.gc(T0 + 30 * 3_600_000)).toBeGreaterThan(0);
      });

      it('reads a count over this hour and the one before', async () => {
        const counters = paymentCountersRepo(meta());
        const hour = Math.floor(T0 / 3_600_000) * 3_600_000;
        await counters.hit('decline:a', hour + 3_590_000);
        await counters.hit('decline:a', hour + 3_610_000);
        await counters.hit('decline:a', hour + 3_620_000);
        expect(await counters.read('decline:a', hour + 3_620_000)).toBe(2);
        expect(await counters.readRecent('decline:a', hour + 3_620_000)).toBe(3);
        expect(await counters.readRecent('decline:a', hour + 2 * 3_600_000 + 10)).toBe(2);
      });

      it('holds a card reader for one charge at a time, and frees it once the charge is off the reader', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const first = (await attempts.create(attempt({ ...INVOICE, rowKey: 'r1' }, { mode: 'live', readerId: 'prd_1' }), T0))!;
        expect(first.reader).toEqual({ readerId: 'prd_1', asked: '120.00', tip: null, approvalCode: null, last4: null, interac: false });
        // Another charge on the same reader, from another till: refused while the first is on it.
        expect(await attempts.create(attempt({ ...INVOICE, rowKey: 'r2' }, { mode: 'live', readerId: 'prd_1' }), T0)).toBeNull();
        expect(await attempts.move(first.id, 'open', { providerRef: 'tmc_1' }, T0 + 1)).toBe(true);
        expect(await attempts.move(first.id, 'succeeded', { takenAmount: '125.00', takenCurrency: 'EUR', paymentRef: 'tmp_1', tipAmount: '5.00', approvalCode: 'A1B2', cardLast4: '4242', interac: false }, T0 + 2)).toBe(true);
        expect((await attempts.byId(first.id))!.reader).toEqual({ readerId: 'prd_1', asked: '120.00', tip: '5.00', approvalCode: 'A1B2', last4: '4242', interac: false });
        const next = await attempts.create(attempt({ ...INVOICE, rowKey: 'r3' }, { mode: 'live', readerId: 'prd_1' }), T0 + 3);
        expect(next?.reader?.readerId).toBe('prd_1');
        // A pay page's attempt names no reader.
        expect((await attempts.create(attempt({ ...INVOICE, rowKey: 'r4' }), T0))!.reader).toBeNull();
      });

      it('leaves a reader charge without an answer to a person once, and takes a late answer', async () => {
        const attempts = paymentAttemptsRepo(meta());
        const on = (rowKey: string) => attempts.create(attempt({ ...INVOICE, rowKey }, { mode: 'live', readerId: 'prd_9' }), T0);
        const one = (await on('u1'))!;
        // A page's attempt is none of its business.
        const page = (await attempts.create(attempt({ ...INVOICE, rowKey: 'u0' }), T0))!;
        expect(await attempts.leaveUnanswered(page.id, null, 'x', T0 + 1)).toBe(false);
        expect((await attempts.holdingReaders(T0 + 1, T0 + 9)).map((row) => row.id)).toContain(one.id);
        expect((await attempts.holdingReaders(T0, T0 + 9)).map((row) => row.id)).not.toContain(one.id);
        expect((await attempts.holdingReaders(T0 - 9, T0 - 1)).map((row) => row.id)).toContain(one.id);
        const both = await Promise.all([attempts.leaveUnanswered(one.id, null, 'No answer.', T0 + 1), attempts.leaveUnanswered(one.id, null, 'No answer.', T0 + 1)]);
        expect(both.filter(Boolean)).toHaveLength(1);
        expect(await attempts.byId(one.id)).toMatchObject({ state: 'failed', openKey: null, flaggedAt: T0 + 1, problem: { code: READER_NO_ANSWER } });
        expect((await attempts.needingLook()).map((row) => row.id)).toContain(one.id);
        // The record takes no other charge on a reader until somebody has looked; another record does, and a test one is apart.
        expect((await attempts.unansweredOn({ ...INVOICE, rowKey: 'u1' }, 'live'))?.id).toBe(one.id);
        expect([await attempts.unansweredOn({ ...INVOICE, rowKey: 'U1' }, 'live'), await attempts.unansweredOn({ ...INVOICE, rowKey: 'u1' }, 'test')]).toEqual([null, null]);
        // The reader is free, and another charge takes it: the late answer waits beside it.
        const two = (await on('u2'))!;
        expect(await attempts.answeredLate(one.id, 'ch_u1', T0 + 2)).toBe(true);
        expect(await attempts.holdReader(one.id, T0 + 2)).toBe(false);
        expect((await attempts.holdingReaders(T0, T0 + 9)).map((row) => row.id)).toContain(one.id);
        await attempts.move(two.id, 'failed', {}, T0 + 3);
        expect(await attempts.holdReader(two.id, T0 + 3)).toBe(false);
        expect(await attempts.holdReader(one.id, T0 + 4)).toBe(true);
        expect(await on('u3')).toBeNull();
        await attempts.letReaderGo(one.id);
        // Answered after another send of it was refused: a person's until it is read.
        expect(await attempts.answeredLate(two.id, 'ch_u2', T0 + 4)).toBe(true);
        expect(await attempts.byId(two.id)).toMatchObject({ providerRef: 'ch_u2', flaggedAt: T0 + 4, problem: { code: READER_NO_ANSWER } });
        // Somebody looked meanwhile; the card was charged all the same. The mark stays: it may be written down by hand.
        expect(await attempts.check(one.id, 'usr_1', 'Recorded by hand.', T0 + 5)).toBe(true);
        expect(await attempts.unansweredOn({ ...INVOICE, rowKey: 'u1' }, 'live')).toBeNull();
        expect(await attempts.move(one.id, 'succeeded', { takenAmount: '120.00', takenCurrency: 'EUR' }, T0 + 6)).toBe(true);
        expect(await attempts.byId(one.id)).toMatchObject({ state: 'succeeded', providerRef: 'ch_u1', problem: { code: READER_NO_ANSWER }, check: { by: 'usr_1' } });
        // Nobody had looked: the mark goes.
        expect(await attempts.move(two.id, 'succeeded', { takenAmount: '120.00', takenCurrency: 'EUR' }, T0 + 6)).toBe(true);
        expect(await attempts.byId(two.id)).toMatchObject({ state: 'succeeded', problem: null, flaggedAt: null });
        expect((await attempts.needingLook()).map((row) => row.id)).not.toContain(two.id);
        // Nothing taken after all: the mark goes, and the reader with it. One on the reader is left by its reference.
        const three = (await on('u3'))!;
        await attempts.move(three.id, 'open', { providerRef: 'ch_u3' }, T0 + 7);
        await attempts.giveUp(three.id, 'Cancelled.');
        expect(await attempts.byId(three.id)).toMatchObject({ state: 'open', updatedAt: T0 + 7, flaggedAt: null, problem: { code: READER_GIVEN_UP } });
        expect(await attempts.leaveUnanswered(three.id, null, 'No answer.', T0 + 7)).toBe(false);
        expect(await attempts.leaveUnanswered(three.id, 'ch_u3', 'No answer.', T0 + 7)).toBe(true);
        expect(await attempts.holdReader(three.id, T0 + 8)).toBe(true);
        expect(await attempts.nothingTaken(three.id, { code: 'CANCELLED', message: 'Taken off.' }, T0 + 9)).toBe(true);
        expect(await attempts.nothingTaken(three.id, { code: 'CANCELLED', message: 'Taken off.' }, T0 + 9)).toBe(false);
        expect(await attempts.byId(three.id)).toMatchObject({ state: 'failed', flaggedAt: null, problem: { code: 'CANCELLED' } });
        expect(await on('u4')).not.toBeNull();
      });

      it('keeps the paired card readers, named, by service and mode', async () => {
        const readers = paymentReadersRepo(meta());
        const front = await readers.pair({ provider: 'demo-reader', mode: 'test', readerRef: 'tmr_1', label: 'Front counter', locationId: 'loc_1', locationName: 'Shop', model: 'Demo reader', online: true, lastSeenAt: T0, createdBy: 'usr_1' }, T0);
        const again = await readers.pair({ provider: 'demo-reader', mode: 'test', readerRef: 'tmr_1', label: 'Front', locationId: 'loc_1', locationName: 'Shop', model: 'Demo reader', online: false, lastSeenAt: T0 + 5, createdBy: 'usr_2' }, T0 + 5);
        expect(again.id).toBe(front.id);
        expect(again).toMatchObject({ label: 'Front', online: false, lastSeenAt: T0 + 5 });
        await readers.pair({ provider: 'demo-reader', mode: 'live', readerRef: 'tmr_1', label: 'Back', locationId: null, locationName: null, model: null, online: true, lastSeenAt: null, createdBy: null }, T0);
        expect((await readers.list({ mode: 'test' })).map((one) => one.label)).toEqual(['Front']);
        expect(await readers.rename(front.id, 'Till 1', T0 + 6)).toBe(true);
        await readers.seen(front.id, true, T0 + 7, T0 + 7);
        expect(await readers.byId(front.id)).toMatchObject({ label: 'Till 1', online: true, lastSeenAt: T0 + 7 });
        expect(await readers.remove(front.id)).toBe(true);
        expect(await readers.byId(front.id)).toBeNull();
      });

      it("keeps a public checkout's hashed start address, and forgets it once its window is over", async () => {
        const attempts = paymentAttemptsRepo(meta());
        const made = (await attempts.create(attempt(INVOICE, { mode: 'live', startAddress: 'a'.repeat(43) }), T0))!;
        expect(made.startAddress).toBe('a'.repeat(43));
        expect((await attempts.byId(made.id))?.startAddress).toBe('a'.repeat(43));
        expect(await attempts.clearStartAddresses(T0)).toBe(0);
        expect(await attempts.clearStartAddresses(T0 + 1)).toBe(1);
        expect((await attempts.byId(made.id))?.startAddress).toBeNull();
      });
    });
  });
}
