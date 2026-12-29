// SPDX-License-Identifier: MIT
/**
 * A refund whose answer was lost, looked at again when the server comes back later (`refund-again.ts`). A payment
 * service forgets a request's key after a day, and a request with a forgotten key is a new one to it: an old one is never
 * simply sent again. The service is asked what it gave back; where that does not settle it, a person looks.
 */
import { createDemoPaymentBackend, createDemoPaymentProvider, DEMO_PAYMENT_KEY, isProviderError, type PaymentProvider, type RefundInput, type RefundState } from '@adminium/add-on-contracts';
import { keptPaymentsRepo, notificationsRepo, payableProfilesRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, usersRepo, type PayableRef } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { JobRegistry } from '../src/jobs/registry.js';
import { forgetClockReadings, noteServiceDate } from '../src/payments/clock.js';
import { owedWords } from '../src/payments/notices.js';
import { createPayableSources } from '../src/payments/payables.js';
import { recordAttempt } from '../src/payments/record.js';
import { membershipRefund } from '../src/payments/refund-moves.js';
import { pickUpRefunds, refundEvent, registerPaymentsRefundHandler, requestRefund, settleRefund, type RefundDeps } from '../src/payments/refunds.js';
import { heardRefundFailed, registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { refundViewOf } from '../src/routes/payments/refunds.js';
import { installInvoicing, invoicingManifest, invoicingTables, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const PROVIDER = 'payments-fake';

interface World {
  /** This server's clock. */
  now: number;
  /** How far the service's clock, the true one, is ahead of it. */
  ahead: number;
  /** Whether the service's answers carry its clock. */
  dated: boolean;
}

/** A service that remembers a key for a day, as Stripe says it does; `says`: it can tell what it gave back of a payment. */
function service(world: World, says: boolean) {
  const byKey = new Map<string, { at: number; state: RefundState }>();
  const made: RefundState[] = [];
  const keys: string[] = [];
  let next: 'answers' | 'loses' | 'away' = 'answers';
  let away = false;
  const silence = { ok: false, code: 'UNAVAILABLE', providerMessage: 'Timed out.', retryable: true } as const;
  const truth = () => world.now + world.ahead;
  const answers = () => {
    if (world.dated) noteServiceDate(PROVIDER, new Date(Date.now() + world.ahead).toUTCString());
  };
  const make = (paymentRef: string, amount: string): RefundState => {
    const state: RefundState = { ok: true, ref: `re_${paymentRef}_${String(made.length + 1)}`, paymentRef, status: 'succeeded', amount, currency: 'EUR', failureMessage: null };
    made.push(state);
    return state;
  };
  const provider = {
    key: PROVIDER,
    mode: 'live',
    async checkCredentials() {
      if (away) return silence;
      answers();
      return { ok: true };
    },
    async refund(input: RefundInput) {
      if (away) return silence;
      keys.push(input.idempotencyKey);
      const how = next;
      next = 'answers';
      if (how === 'away') return silence;
      const known = byKey.get(input.idempotencyKey);
      if (known !== undefined && truth() - known.at < DAY) {
        answers();
        return known.state;
      }
      const state = make(input.paymentRef, input.amount);
      byKey.set(input.idempotencyKey, { at: truth(), state });
      if (how === 'loses') return silence;
      answers();
      return state;
    },
    async refundStatus(ref: string) {
      return away ? silence : (made.find((one) => one.ref === ref) ?? ({ ok: false, code: 'NOT_FOUND', providerMessage: 'No such refund.', retryable: false } as const));
    },
    ...(says
      ? { refundedOf: async (paymentRef: string) => (away ? silence : { ok: true, amount: made.filter((one) => one.paymentRef === paymentRef && one.status === 'succeeded').reduce((sum, one) => sum + Number(one.amount), 0).toFixed(2), currency: 'EUR' }) }
      : {}),
  } as unknown as PaymentProvider;
  return {
    provider,
    made,
    keys,
    sent: () => made.map((one) => one.amount),
    then: (how: typeof next) => (next = how),
    off: (is: boolean) => (away = is),
    /** Somebody gives money back in the service's own dashboard. */
    byHand: make,
  };
}

describe.each(LEGS)('a refund whose answer was lost, looked at again later — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let depositsId: string;
  let manager: string;
  let n = 0;

  beforeAll(async () => {
    if (!available) return;
    const deposits = { ref: 'deposits', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'label', type: 'text', maxLength: 40, nullable: true }, { ref: 'amount', type: 'decimal', scale: 2 }, { ref: 'currency', type: 'text', maxLength: 3, nullable: true }] };
    h = await installInvoicing(dialect, invoicingManifest([...invoicingTables(), deposits] as never));
    w = await writerFor(h);
    depositsId = w.targetOf('deposits').table.id;
    await payableProfilesRepo(h.meta).create({
      connectionId: h.connectionId,
      tableName: depositsId,
      mapping: { label: 'label', amount: { column: 'amount', unit: null }, currency: { column: 'currency' }, due: null, payments: { kind: 'kept' }, status: null, customerEmail: null, customerCountry: null, pageFields: ['label'] },
      ownerApp: null,
      createdBy: null,
    });
    const person = await usersRepo(h.meta).create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
    await rolesRepo(h.meta).assignToUser(person.id, ((await rolesRepo(h.meta).findBySlug('super-admin')) ?? (await rolesRepo(h.meta).create({ slug: 'super-admin', name: 'Super admin' }))).id);
    manager = person.id;
  }, 180_000);
  afterEach(() => forgetClockReadings());
  afterAll(async () => {
    if (available) await h.close();
  });

  /** A deposit of 120, taken. */
  async function paid(says: boolean, how: Partial<World> = {}) {
    const world: World = { now: Date.now(), ahead: 0, dated: false, ...how };
    const fake = service(world, says);
    const sources = createPayableSources({ meta: h.meta, manager: h.manager });
    const queued: Record<string, unknown>[] = [];
    let installed = true;
    const deps: RefundDeps = {
      meta: h.meta,
      sources,
      now: () => world.now,
      providerFor: async () => (installed ? { ok: true, key: PROVIDER, mode: 'live', provider: fake.provider, redirectHosts: [] } : ({ ok: false, code: 'SWITCHED_OFF', message: 'Off.' } as never)),
      enqueue: (async (job: { payload: Record<string, unknown> }) => queued.push(job.payload)) as never,
      notices: { meta: h.meta, now: () => world.now },
      onMoneyMoved: async (attempt, failing) => (failing === undefined ? undefined : heardRefundFailed(attempt, failing)),
    };
    n += 1;
    const label = `DEP-${dialect}-${String(n)}`;
    const deposit = await w.create('deposits', { label, amount: '120.00', currency: 'EUR' });
    const ref: PayableRef = { kind: 'profile', connectionId: h.connectionId, tableName: depositsId, rowKey: String(deposit['id']) };
    const attempts = paymentAttemptsRepo(h.meta);
    const paymentRef = `pi_days_${dialect}_${String(n)}`;
    const attempt = (await attempts.create({ provider: PROVIDER, mode: 'live', accountId: 'acct', payable: ref, payableLabel: label, amount: '120.00', currency: 'EUR', linkId: null, nonce: `days-${dialect}-${String(n)}`, createdBy: null }))!;
    await attempts.move(attempt.id, 'open', { providerRef: `cs_days_${dialect}_${String(n)}` });
    await attempts.move(attempt.id, 'succeeded', { takenAmount: '120.00', takenCurrency: 'EUR', paymentRef, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    expect(await recordAttempt({ meta: h.meta, sources }, attempt.id)).toMatchObject({ state: 'recorded' });
    /** Somebody asks back a part of it. */
    const ask = (key = 'abcdefgh', amount = '40.00') => requestRefund(deps, { attemptId: attempt.id, amount, reason: 'requested_by_customer', note: null, key: `days-${dialect}-${String(n)}-${key}`, requestedBy: null });
    /** The watch asks about what is still on its way, and the queue runs its jobs. */
    const watch = async (): Promise<void> => {
      queued.length = 0;
      await pickUpRefunds(deps);
      let handler: ((payload: never, ctx: never) => Promise<unknown>) | null = null;
      registerPaymentsRefundHandler({ registerJobHandler: (_kind: string, _schema: unknown, fn: typeof handler) => (handler = fn) } as unknown as JobRegistry, deps);
      for (const payload of queued.splice(0)) if ('refundId' in payload && (await refundsRepo(h.meta).byId(String(payload['refundId'])))?.attemptId === attempt.id) await handler!(payload as never, { attempt: 1 } as never).catch(() => undefined);
    };
    const rows = () => refundsRepo(h.meta).forAttempt(attempt.id);
    const stand = async () => (await rows()).map((row) => `${row.source} ${row.amount} ${row.state}`);
    const now = async () => (await attempts.byId(attempt.id))!;
    /** What the payment is marked with for a person, as Activity shows it. */
    const flag = async () => attemptFlag(await now(), world.now);
    const kept = async () => String(Number((await keptPaymentsRepo(h.meta).byId((await now()).recordedKey!.slice('kept:'.length)))?.refundedAmount));
    return { world, fake, deps, attempt, paymentRef, label, ask, watch, rows, stand, now, flag, kept, uninstall: () => (installed = false), install: () => (installed = true) };
  }

  /** The same with 40 of it asked back and no answer, and the server off for `off`. */
  async function lost(says: boolean, first: 'loses' | 'away', off: number, how: Partial<World> = {}) {
    const one = await paid(says, how);
    one.fake.then(first);
    expect(await one.ask()).toMatchObject({ ok: true, refund: { state: 'requested' } });
    one.world.now += off;
    // A server that starts again knows nothing of the service's clock.
    forgetClockReadings();
    return one;
  }

  const OWED = { code: 'refund-owed', owed: '40.00', unanswered: true };

  describe('by its age', () => {
    it.runIf(available)('is found again within the day, with the same key', async () => {
      const one = await lost(false, 'loses', 2 * HOUR);
      await one.watch();
      expect([one.fake.sent(), await one.stand(), await one.flag(), await one.kept()]).toEqual([['40.00'], ['staff 40.00 succeeded'], null, '40']);
      expect(new Set(one.fake.keys).size).toBe(1);
    });

    it.runIf(available)('is left to a person after three days, where the service cannot say what it gave back', async () => {
      const one = await lost(false, 'loses', 3 * DAY);
      await one.watch();
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 failed']]);
      expect(await one.flag()).toMatchObject(OWED);
      // Kept as a word for the program, and no sentence that a screen would print.
      const [row] = await one.rows();
      expect(row).toMatchObject({ failedAs: 'no-answer', failureMessage: null });
      expect(refundViewOf(row!)).toMatchObject({ state: 'failed', unanswered: true, failureMessage: null });
      // What it held is free again: a person who found nothing at the service gives it.
      expect((await one.now()).refundCommitted).toMatch(/^0/);
      one.world.now += MINUTE;
      expect(await one.ask('by-a-person')).toMatchObject({ ok: true, refund: { state: 'succeeded' } });
      expect(await one.flag()).toBeNull();
    });

    it.runIf(available)('is left to a person too where the service was never reached: nothing tells the two apart', async () => {
      const one = await lost(false, 'away', 3 * DAY);
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([[], ['staff 40.00 failed']]);
      expect(await one.flag()).toMatchObject(OWED);
    });

    it.runIf(available)('counts from the first asking, however often it was asked since', async () => {
      const one = await lost(false, 'loses', 0);
      for (const hours of [10, 9]) {
        one.world.now += hours * HOUR;
        one.fake.then('away');
        await one.watch();
      }
      expect(await one.stand()).toEqual(['staff 40.00 requested']);
      // In the hour after that nobody asks, nor gives up: another server may still wait for its answer.
      one.world.now += 1.5 * HOUR;
      await one.watch();
      expect([one.fake.keys.length, await one.stand()]).toEqual([3, ['staff 40.00 requested']]);
      one.world.now += 4 * HOUR;
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 failed']]);
    });

    it.runIf(available)('goes by the day its row was made where nothing says when it was asked: from before an update', async () => {
      const one = await lost(false, 'loses', 3 * DAY);
      await h.meta.db.updateTable('adminium_refunds').set({ sentAt: null } as never).where('attemptId', '=', one.attempt.id).execute();
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 failed']]);
    });

    it.runIf(available)('is not sent again by the same confirmation pressed once more days later', async () => {
      const one = await lost(false, 'loses', 3 * DAY);
      expect(await one.ask()).toMatchObject({ ok: true, fresh: false, refund: { state: 'failed' } });
      expect(one.fake.sent()).toEqual(['40.00']);
    });

    it.runIf(available)('waits some days for a service that is there and does not answer, then a person is told', async () => {
      const one = await lost(true, 'loses', 2 * DAY);
      one.fake.off(true);
      await one.watch();
      expect(await one.stand()).toEqual(['staff 40.00 requested']);
      one.world.now += 2 * DAY;
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 failed']]);
      expect(await one.flag()).toMatchObject(OWED);
    });

    it.runIf(available)('is a person’s after a day also while the add-on is away: it may have been made', async () => {
      const one = await lost(false, 'loses', 20 * HOUR);
      one.uninstall();
      await one.watch();
      expect([await one.stand(), await one.flag()]).toEqual([['staff 40.00 requested'], null]);
      one.world.now += HOUR + MINUTE;
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 failed']]);
      const flag = await one.flag();
      expect(flag).toMatchObject(OWED);
      expect(flag).not.toHaveProperty('unsent');
    });
  });

  describe('asked for while the add-on is not loaded', () => {
    /** 40 asked back with the add-on away, and the time that goes by. */
    async function unsent(off: number, says = false) {
      const one = await paid(says);
      one.uninstall();
      expect(await one.ask()).toMatchObject({ ok: true, refund: { state: 'requested', unsent: true } });
      one.world.now += off;
      return one;
    }

    it.runIf(available)('a try too early counts for nothing, and it goes out once when the add-on is there: minutes or 19 hours later', async () => {
      for (const later of [15 * MINUTE, 19 * HOUR]) {
        const one = await unsent(later);
        await expect(settleRefund(one.deps, (await one.rows())[0]!.id, { strict: true })).rejects.toThrow('could not be asked');
        expect([one.fake.keys, await one.stand(), await one.flag()]).toEqual([[], ['staff 40.00 requested'], null]);
        one.install();
        await one.watch();
        await one.watch();
        expect([one.fake.sent(), await one.stand(), await one.flag(), await one.kept()]).toEqual([['40.00'], ['staff 40.00 succeeded'], null, '40']);
        expect((await one.rows())[0]!.unsent).toBe(false);
      }
    });

    it.runIf(available)('is a person’s after 21 hours or ten days, though the add-on is there: nothing was sent, and they send it', async () => {
      for (const later of [21 * HOUR, 10 * DAY]) {
        const one = await unsent(later);
        one.install();
        await one.watch();
        await one.watch();
        expect([one.fake.keys, await one.stand()]).toEqual([[], ['staff 40.00 failed']]);
        expect(refundViewOf((await one.rows())[0]!)).toMatchObject({ unanswered: true, unsent: true, failureMessage: null });
        expect(await one.flag()).toMatchObject({ ...OWED, unsent: true });
        expect(owedWords(await one.now(), '40.00', 'en-US').body.key).toBe('look.refundUnsent');
        one.world.now += MINUTE;
        expect(await one.ask('by-a-person')).toMatchObject({ ok: true, refund: { state: 'succeeded' } });
        expect([one.fake.sent(), await one.flag()]).toEqual([['40.00'], null]);
      }
    });

    it.runIf(available)('is told to a person after 21 hours while the add-on is still away, and Refund says so until it is back', async () => {
      const one = await unsent(20 * HOUR);
      await one.watch();
      expect([await one.stand(), await one.flag()]).toEqual([['staff 40.00 requested'], null]);
      one.world.now += HOUR;
      await one.watch();
      expect([one.fake.keys, await one.stand()]).toEqual([[], ['staff 40.00 failed']]);
      expect(await one.flag()).toMatchObject({ ...OWED, unsent: true });
      expect(owedWords(await one.now(), '40.00', 'en-US').body.key).toBe('look.refundUnsent');
      // Pressed before it is back: refused in so many words, nothing is kept for later, and it is still owed.
      const press = (key: string) => requestRefund(one.deps, { attemptId: one.attempt.id, amount: '40.00', reason: 'requested_by_customer', note: null, key: `days-${dialect}-${one.label}-${key}`, requestedBy: null, pressed: true });
      one.world.now += MINUTE;
      expect(await press('early')).toMatchObject({ ok: false, refusal: { code: 'SERVICE_AWAY' } });
      expect([(await one.rows()).length, await one.flag()]).toMatchObject([1, { ...OWED, unsent: true }]);
      expect((await one.now()).refundCommitted).toMatch(/^0/);
      one.install();
      await one.watch();
      expect(one.fake.keys).toEqual([]);
      expect(await press('back')).toMatchObject({ ok: true, refund: { state: 'succeeded' } });
      expect([one.fake.sent(), await one.flag(), await one.kept()]).toEqual([['40.00'], null, '40']);
    });

    it.runIf(available)('the time runs from the asking, however late it went out: an answer lost then is a person’s as one that may have been sent', async () => {
      const one = await unsent(19 * HOUR);
      one.install();
      one.fake.then('loses');
      await one.watch();
      one.world.now += 3 * HOUR;
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 failed']]);
      const flag = await one.flag();
      expect(flag).toMatchObject(OWED);
      expect(flag).not.toHaveProperty('unsent');
      expect(owedWords(await one.now(), '40.00', 'en-US').body.key).toBe('look.refundUnanswered');
    });

    it.runIf(available)('says "may have been sent" where that holds for one of two', async () => {
      const one = await paid(false);
      one.fake.then('away');
      await one.ask('first');
      one.uninstall();
      await one.ask('second');
      one.world.now += 3 * DAY;
      one.install();
      await one.watch();
      expect(await one.stand()).toEqual(['staff 40.00 failed', 'staff 40.00 failed']);
      const flag = await one.flag();
      expect(flag).toMatchObject({ ...OWED, owed: '80.00' });
      expect(flag).not.toHaveProperty('unsent');
    });

    it.runIf(available)('two servers that cross at the limit: it goes out and is not called unsent, or it is and does not go out', async () => {
      // How far the second server's clock is ahead, and which of the two writes first.
      for (const [between, first] of [[2 * MINUTE, 'left'], [62 * MINUTE, 'left'], [2 * MINUTE, 'sent'], [62 * MINUTE, 'sent']] as const) {
        const one = await unsent(0);
        one.install();
        one.fake.then('loses');
        const [row] = await one.rows();
        forgetClockReadings();
        const start = one.world.now;
        const gate = () => {
          let open: () => void = () => undefined;
          const opened = new Promise<void>((resolve) => (open = resolve));
          return { open, opened };
        };
        // The first server, a minute before the limit: it has read the refund, and waits for the service's clock.
        const [reads, goesOn] = [gate(), gate()];
        const slow = { ...one.fake.provider, checkCredentials: async () => { reads.open(); await goesOn.opened; return { ok: true }; } } as unknown as PaymentProvider;
        const a: RefundDeps = { ...one.deps, now: () => start + 20 * HOUR - MINUTE, providerFor: async () => ({ ok: true, key: PROVIDER, mode: 'live', provider: slow, redirectHosts: [] }) as never };
        // The second one, past the limit, its add-on not loaded: it has read the refund, and is about to leave it to a person.
        const [looks, leaves] = [gate(), gate()];
        const b: RefundDeps = { ...one.deps, now: () => start + 20 * HOUR - MINUTE + between, providerFor: async () => { looks.open(); await leaves.opened; return { ok: false, code: 'NOT_LOADED', message: 'x' } as never; } };
        vi.resetModules();
        const other = await import('../src/payments/refunds.js');
        const [sends, hands] = [settleRefund(a, row!.id), other.settleRefund(b, row!.id)];
        await Promise.all([reads.opened, looks.opened]);
        if (first === 'left') {
          leaves.open();
          await hands;
          goesOn.open();
        } else {
          goesOn.open();
          await sends;
          leaves.open();
        }
        await Promise.all([sends, hands]);
        one.world.now = start + 20 * HOUR + 5 * MINUTE;
        const flag = await one.flag();
        if (first === 'left') {
          expect([one.fake.keys, await one.stand()]).toEqual([[], ['staff 40.00 failed']]);
          expect(flag).toMatchObject({ ...OWED, unsent: true });
        } else {
          expect([one.fake.sent(), await one.stand(), flag]).toEqual([['40.00'], ['staff 40.00 requested'], null]);
          expect((await one.rows())[0]!.unsent).toBe(false);
          // Its answer was lost: a person's an hour later, as one that may have been sent.
          one.world.now = start + 22 * HOUR;
          await one.watch();
          expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 failed']]);
          expect(await one.flag()).not.toHaveProperty('unsent');
        }
      }
    });

    it.runIf(available)('after 21 hours a service that can say what it gave back is asked first', async () => {
      for (const byHand of [true, false]) {
        const one = await unsent(30 * HOUR, true);
        if (byHand) one.fake.byHand(one.paymentRef, '40.00');
        one.install();
        await one.watch();
        expect([one.fake.keys.length, one.fake.sent(), await one.stand(), await one.kept()]).toEqual([byHand ? 0 : 1, ['40.00'], ['staff 40.00 succeeded'], '40']);
      }
    });
  });

  describe('by what the service gave back', () => {
    it.runIf(available)('is done where the sum holds it, and its event later is this one', async () => {
      const one = await lost(true, 'loses', 3 * DAY);
      await one.watch();
      expect([one.fake.sent(), await one.stand(), await one.flag(), await one.kept()]).toEqual([['40.00'], ['staff 40.00 succeeded'], null, '40']);
      const refundRef = one.fake.made[0]!.ref;
      await refundEvent(one.deps, { provider: PROVIDER, mode: 'live', refundRef });
      expect([await one.stand(), (await one.rows())[0]!.providerRefundId, await one.kept()]).toEqual([['staff 40.00 succeeded'], refundRef, '40']);
      // And it fails after all: the money is the payment's again.
      Object.assign(one.fake.made[0]!, { status: 'failed', failureMessage: 'The card was closed.' });
      await refundEvent(one.deps, { provider: PROVIDER, mode: 'live', refundRef });
      expect([await one.stand(), await one.kept()]).toEqual([['staff 40.00 failed'], '0']);
    });

    it.runIf(available)('is sent once where the sum does not hold it, and never under two new keys', async () => {
      const one = await lost(true, 'away', 3 * DAY);
      one.fake.then('loses');
      await one.watch();
      // Sent under its new key, and that answer is lost too; the server stops, and starts again soon after.
      const [row] = await one.rows();
      expect([one.fake.sent(), row!.state, row!.sentAs === null]).toEqual([['40.00'], 'requested', false]);
      one.world.now += HOUR;
      await one.watch();
      expect([one.fake.sent(), await one.stand(), await one.kept()]).toEqual([['40.00'], ['staff 40.00 succeeded'], '40']);
      expect(one.fake.keys.slice(1)).toEqual([row!.sentAs, row!.sentAs]);
      expect(one.fake.keys[0]).not.toBe(row!.sentAs);
    });

    it.runIf(available)('is sent once by two servers that look at the same moment', async () => {
      const one = await lost(true, 'away', 3 * DAY);
      const [row] = await one.rows();
      vi.resetModules();
      const other = await import('../src/payments/refunds.js');
      await Promise.all([settleRefund(one.deps, row!.id), other.settleRefund(one.deps, row!.id)]);
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 succeeded']]);
    });

    it.runIf(available)('counts the refunds that are known, and asks how they stand there now', async () => {
      const known = await paid(true);
      expect(await known.ask('first', '15.00')).toMatchObject({ refund: { state: 'succeeded' } });
      known.fake.then('loses');
      await known.ask();
      known.world.now += 3 * DAY;
      await known.watch();
      expect([known.fake.sent(), await known.stand()]).toEqual([['15.00', '40.00'], ['staff 15.00 succeeded', 'staff 40.00 succeeded']]);
      // One of the same sum failed there and nobody heard: what stands there is the one without an answer.
      const failed = await paid(true);
      await failed.ask('first', '40.00');
      failed.fake.then('loses');
      await failed.ask();
      Object.assign(failed.fake.made[0]!, { status: 'failed', failureMessage: 'The card was closed.' });
      failed.world.now += 3 * DAY;
      await failed.watch();
      expect([failed.fake.sent(), await failed.stand()]).toEqual([['40.00', '40.00'], ['staff 40.00 failed', 'staff 40.00 succeeded']]);
    });

    it.runIf(available)('is a person’s where another sum went back there, or two have no answer', async () => {
      const more = await lost(true, 'loses', 3 * DAY);
      more.fake.byHand(more.paymentRef, '15.00');
      await more.watch();
      expect([more.fake.sent(), await more.stand()]).toEqual([['40.00', '15.00'], ['staff 40.00 failed']]);
      expect(await more.flag()).toMatchObject(OWED);
      const two = await paid(true);
      two.fake.then('loses');
      await two.ask('first');
      two.fake.then('away');
      await two.ask('second');
      two.world.now += 3 * DAY;
      await two.watch();
      expect([two.fake.sent(), await two.stand()]).toEqual([['40.00'], ['staff 40.00 failed', 'staff 40.00 failed']]);
      expect(await two.flag()).toMatchObject({ ...OWED, owed: '80.00' });
    });

    it.runIf(available)('is a person’s where a refund of the same sum was heard of since', async () => {
      const one = await lost(true, 'away', 3 * DAY);
      const there = one.fake.byHand(one.paymentRef, '40.00');
      await refundsRepo(h.meta).create({ attemptId: one.attempt.id, paymentId: null, provider: PROVIDER, mode: 'live', paymentRef: one.paymentRef, amount: '40.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: `provider:${there.ref}`, providerRefundId: there.ref, source: 'provider', requestedBy: null, state: 'succeeded' }, one.world.now);
      await one.watch();
      expect([one.fake.sent(), (await one.stand()).sort()]).toEqual([['40.00'], ['provider 40.00 succeeded', 'staff 40.00 failed']]);
    });

    it.runIf(available)('is a person’s while the bank decides a dispute on the payment', async () => {
      const one = await lost(true, 'away', 3 * DAY);
      await paymentAttemptsRepo(h.meta).noteDispute(one.attempt.id, 'open', one.world.now, true, null, one.world.now);
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([[], ['staff 40.00 failed']]);
    });
  });

  describe('with a clock that was set wrong', () => {
    it.runIf(available)('is not sent again where this server’s clock was set back', async () => {
      // Three days went by, and the clock says one hour.
      const one = await lost(false, 'loses', HOUR, { dated: true });
      one.world.ahead = 3 * DAY - HOUR;
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 failed']]);
      // Set back to long before it was asked, and the service names no time.
      const before = await lost(false, 'loses', -5 * DAY);
      before.world.ahead = 8 * DAY;
      await before.watch();
      expect(before.fake.sent()).toEqual(['40.00']);
    });

    it.runIf(available)('is not sent again where the clock ran ahead as it was asked, and was put right since', async () => {
      const one = await paid(false, { dated: true, now: Date.now() + 3 * DAY, ahead: -3 * DAY });
      // An answer of the service since the server started said so.
      await one.fake.provider.checkCredentials();
      one.fake.then('loses');
      await one.ask();
      one.world.now += HOUR;
      one.world.ahead = 0;
      forgetClockReadings();
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 failed']]);
    });

    it.runIf(available)('is still found again within the day where the clock is wrong all along', async () => {
      const one = await lost(false, 'loses', 2 * HOUR, { dated: true, now: Date.now() - 2 * MINUTE, ahead: 2 * MINUTE });
      await one.watch();
      expect([one.fake.sent(), await one.stand()]).toEqual([['40.00'], ['staff 40.00 succeeded']]);
    });
  });

  it.runIf(available)('tells the payment managers once to look at the service first, and nothing more of it is sent by itself', async () => {
    const one = await lost(false, 'loses', 3 * DAY);
    await one.watch();
    const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
    registerWithdrawalHandlers({ registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never, { ...one.deps, viewFor: async () => w.view } as never);
    const jobs = (await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', 'in', Object.keys(handlers)).execute()).map((job) => ({ kind: job.kind, payload: (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as Record<string, unknown> }));
    const mine = jobs.filter((job) => job.payload['attemptId'] === one.attempt.id);
    expect(mine).toHaveLength(1);
    for (let twice = 0; twice < 2; twice += 1) for (const job of mine) await handlers[job.kind]!(job.payload, { attempt: 1, maxAttempts: 20 });
    const told = (await notificationsRepo(h.meta).listForUser(manager, { limit: 500 })).filter((notice) => String(notice.kind).startsWith('payments.') && String(notice.body).includes(`${one.label} was asked`));
    expect(told.map((notice) => String(notice.body))).toEqual([expect.stringMatching(/^The refund of €40\.00 for .* and no answer came\. It may have been made\. Look there first/)]);
    expect(await membershipRefund(one.deps, { attemptId: one.attempt.id, amount: '40.00', key: `mbw:${one.attempt.id}`, note: 'Withdrawn.', requestedBy: null, byMember: true })).toBe(false);
    expect(one.fake.sent()).toEqual(['40.00']);
  });

  it.runIf(available)('is known by its word, by the sentence kept before there was one, and by a word from a later version', async () => {
    const refused = 'The card was closed.';
    for (const [kept, unanswered] of [
      [{ failedAs: 'no-answer', failureMessage: null }, true],
      [{ failedAs: null, failureMessage: 'The payment service never answered, so this refund may have been made. Look there first.' }, true],
      [{ failedAs: 'not-sent', failureMessage: null }, true],
      [{ failedAs: 'a-later-word', failureMessage: null }, true],
      [{ failedAs: null, failureMessage: refused }, false],
    ] as const) {
      const one = await paid(false);
      one.fake.then('away');
      await one.ask();
      await h.meta.db.updateTable('adminium_refunds').set({ state: 'failed', ...kept } as never).where('attemptId', '=', one.attempt.id).execute();
      const [row] = await one.rows();
      const view = refundViewOf(row!);
      expect([view.unanswered === true, view.failureMessage]).toEqual([unanswered, unanswered ? null : refused]);
      // Left to a person: nothing more of the payment is sent by itself. One the service refused leaves the way free.
      const sent = await membershipRefund(one.deps, { attemptId: one.attempt.id, amount: '40.00', key: `mbw:${one.attempt.id}`, note: 'Withdrawn.', requestedBy: null, byMember: true });
      expect([sent, one.fake.sent()]).toEqual(unanswered ? [false, []] : [true, ['40.00']]);
    }
  });

  it.runIf(available)('the demo service forgets a payment after seven days', async () => {
    let at = Date.now();
    const demo = createDemoPaymentBackend({ now: () => at });
    const provider = createDemoPaymentProvider({ http: demo.http, credentials: { secretKey: 'demo_test_days00001', webhookSecret: 'demo_whsec_days00001' }, mode: 'test' });
    expect(provider.key).toBe(DEMO_PAYMENT_KEY);
    const ask = async (days: number) => {
      const made = await provider.createCheckout({ attemptId: `a${String(days)}`, payable: { reference: 'DEP', description: 'DEP', amount: '120.00', currency: 'EUR', customerEmail: null, locale: null }, methods: ['card'], idempotencyKey: `c-${dialect}-${String(days)}`, successUrl: 'https://example.com/back', cancelUrl: 'https://example.com/no' } as never);
      if (isProviderError(made)) throw new Error(made.providerMessage);
      await demo.pay(made.ref, 'succeeds' as never);
      const state = await provider.status(made.ref);
      at += days * DAY;
      const answer = await provider.refund({ paymentRef: (state as unknown as { paymentRef: string }).paymentRef, amount: '40.00', currency: 'EUR', reason: 'other', idempotencyKey: `r-${dialect}-${String(days)}` });
      return isProviderError(answer) ? [answer.code, answer.providerMessage] : 'given';
    };
    expect([await ask(6), await ask(8)]).toEqual(['given', ['NOT_FOUND', expect.any(String)]]);
  });
});
