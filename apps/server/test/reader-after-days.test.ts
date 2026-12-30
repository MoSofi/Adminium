// SPDX-License-Identifier: MIT
/**
 * A charge sent to a card reader whose answer was lost, looked at again when the server comes back later
 * (`reader-charges.ts`). It goes by the rule of a lost refund (`refund-again.ts`): a payment service forgets a send's key
 * after a day, and the same key would then put the amount on the reader a second time. After 20 hours it is never sent
 * again: a person is told, and the reader is free. And money taken on a reader goes back by the same rule.
 *
 * What the cashier cancelled, or what is paid another way, never waits on the reader for the next customer; a record whose
 * card may have been charged takes no second charge on a reader before somebody has looked.
 */
import type { CardTerminal, ProviderError, ReaderChargeInput, ReaderChargeState, RefundInput, RefundState } from '@adminium/add-on-contracts';
import { jobsRepo, keptPaymentsRepo, payableProfilesRepo, paymentAttemptsRepo, paymentReadersRepo, refundsRepo, rolesRepo, usersRepo, type PayableRef } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { forgetClockReadings, noteServiceDate } from '../src/payments/clock.js';
import { createPayableSources } from '../src/payments/payables.js';
import { cancelReaderCharge, chargeView, PAYMENTS_READER_POLL_JOB, pickUpReaderCharges, pollReaderCharge, startReaderCharge, type ReaderChargeDeps } from '../src/payments/reader-charges.js';
import { recordAttempt } from '../src/payments/record.js';
import { requestRefund, settleRefund, type RefundDeps } from '../src/payments/refunds.js';
import { lookWords, runPaymentWatch } from '../src/payments/watch.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { installInvoicing, invoicingManifest, invoicingTables, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const PROVIDER = 'readers-fake';

interface World {
  /** This server's clock. */
  now: number;
  /** How far the service's clock, the true one, is ahead of it. */
  ahead: number;
  /** Whether the service's answers carry its clock. */
  dated: boolean;
}

/** A card reader service that remembers a key for a day, and refuses it with another `tipping` than it was first sent with. */
function service(world: World) {
  interface Charge {
    ref: string;
    input: ReaderChargeInput;
    at: number;
    status: ReaderChargeState['status'];
  }
  const charges: Charge[] = [];
  const keys: string[] = [];
  const refunds: { at: number; key: string; state: RefundState }[] = [];
  /** `drops`: the request never reaches the service; `loses`: its answer does not come back. */
  let next: 'answers' | 'loses' | 'drops' | 'refuses' | ProviderError = 'answers';
  /** The reader is gone: off the network for good, or its charges are not known to the service any more. */
  let gone: 'offline' | 'NOT_FOUND' | null = null;
  let away = false;
  let gate: Promise<void> | null = null;
  const silence = { ok: false, code: 'UNAVAILABLE', providerMessage: 'Timed out.', retryable: true } as const;
  const truth = () => world.now + world.ahead;
  const answers = () => {
    if (world.dated) noteServiceDate(PROVIDER, new Date(Date.now() + world.ahead).toUTCString());
  };
  const say = (one: Charge): ReaderChargeState => {
    const taken = one.status === 'succeeded';
    return { ok: true, ref: one.ref, status: one.status, amount: taken ? one.input.amount : null, tip: taken ? '0' : null, currency: 'EUR', paymentRef: taken ? `pi_${one.ref}` : null, brand: taken ? 'Visa' : null, last4: taken ? '4242' : null, approvalCode: null, interac: false, failureMessage: null };
  };
  const of = (ref: string) => charges.find((one) => one.ref === ref)!;
  const terminal = {
    key: PROVIDER,
    mode: 'live',
    async checkCredentials() {
      if (away) return silence;
      answers();
      return { ok: true, accountId: 'acct', livemode: true, missing: [] };
    },
    async sendToReader(input: ReaderChargeInput) {
      if (away) return silence;
      keys.push(input.idempotencyKey);
      const how = next;
      next = 'answers';
      if (how === 'drops') return silence;
      if (typeof how === 'object') return how;
      if (how === 'refuses') return { ok: false, code: 'CREDENTIALS_REFUSED', providerMessage: 'The key was taken back.', retryable: false };
      let charge = charges.find((one) => one.input.idempotencyKey === input.idempotencyKey && truth() - one.at < DAY);
      if (charge !== undefined && charge.input.tipping !== input.tipping) return { ok: false, code: 'INVALID_REQUEST', providerMessage: 'This key was used with other parameters.', retryable: false };
      if (charge === undefined) {
        charge = { ref: `ch_${input.attemptId}_${String(charges.length + 1)}`, input, at: truth(), status: 'on_reader' };
        charges.push(charge);
      }
      if (gate !== null) await gate;
      if (how === 'loses') return silence;
      answers();
      return say(charge);
    },
    async readerStatus(ref: string) {
      if (away) return silence;
      if (gone === 'NOT_FOUND') return { ok: false, code: 'NOT_FOUND', providerMessage: 'No such charge.', retryable: false };
      return gone === 'offline' && of(ref).status === 'on_reader' ? { ...say(of(ref)), status: 'offline' } : say(of(ref));
    },
    async cancelOnReader(ref: string) {
      if (away) return silence;
      if (gone !== null) return { ok: false, code: gone === 'offline' ? 'READER_OFFLINE' : gone, providerMessage: 'Not there.', retryable: gone === 'offline' };
      const charge = of(ref);
      if (charge.status !== 'succeeded') {
        // As a real one: whatever is on that reader now comes off.
        for (const one of charges) if (one.input.readerId === charge.input.readerId && one.status === 'on_reader') one.status = 'cancelled';
      }
      return say(charge);
    },
    async refund(input: RefundInput) {
      if (away) return silence;
      const how = next;
      next = 'answers';
      const known = refunds.find((one) => one.key === input.idempotencyKey && truth() - one.at < DAY);
      const state: RefundState = known?.state ?? { ok: true, ref: `re_${input.paymentRef}_${String(refunds.length + 1)}`, paymentRef: input.paymentRef, status: 'succeeded', amount: input.amount, currency: 'EUR', failureMessage: null };
      if (known === undefined) refunds.push({ at: truth(), key: input.idempotencyKey, state });
      return how === 'loses' ? silence : state;
    },
    async refundStatus(ref: string) {
      return away ? silence : refunds.find((one) => one.state.ref === ref)!.state;
    },
  } as unknown as CardTerminal;
  return {
    terminal,
    charges,
    keys,
    refunds,
    then: (how: typeof next) => (next = how),
    off: (is: boolean) => (away = is),
    lose: (how: typeof gone) => (gone = how),
    /** The server that waits for an answer is stopped: it never hears it. */
    stop: () => (gate = null),
    /** The answers to a send are held up until the returned function is called. */
    hold: () => {
      let open = () => {};
      gate = new Promise<void>((resolve) => (open = resolve));
      return () => {
        gate = null;
        open();
      };
    },
  };
}

describe.each(LEGS)('a charge on a card reader whose answer was lost, looked at again later — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let depositsId: string;
  let n = 0;

  beforeAll(async () => {
    if (!available) return;
    const deposits = { ref: 'deposits', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'label', type: 'text', maxLength: 40, nullable: true }, { ref: 'amount', type: 'decimal', scale: 2 }, { ref: 'currency', type: 'text', maxLength: 3 }] };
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
  }, 180_000);
  afterEach(() => forgetClockReadings());
  afterAll(async () => {
    if (available) await h.close();
  });

  /** A counter with a reader of its own, and the queue its looks run in. */
  async function counter(how: Partial<World> = {}) {
    const world: World = { now: Date.now(), ahead: 0, dated: false, ...how };
    const fake = service(world);
    const sources = createPayableSources({ meta: h.meta, manager: h.manager });
    const log = { warn: vi.fn() };
    let installed = true;
    const deps: ReaderChargeDeps = {
      meta: h.meta,
      sources,
      terminalFor: async () => (installed ? { ok: true, key: PROVIDER, mode: 'live', terminal: fake.terminal } : ({ ok: false, code: 'NOT_LOADED', message: 'Not loaded.' } as never)),
      enqueue: (input) => jobsRepo(h.meta).enqueue(input, world.now),
      now: () => world.now,
      log,
    };
    n += 1;
    const nr = n;
    const reader = await paymentReadersRepo(h.meta).pair({ provider: PROVIDER, mode: 'live', readerRef: `tmr_${dialect}_${String(nr)}`, label: 'Counter', locationId: null, locationName: null, model: null, online: true, lastSeenAt: world.now, createdBy: null });
    const attempts = paymentAttemptsRepo(h.meta);
    let deposits = 0;
    /** Somebody puts 40 on the reader. */
    const charge = async (tipping = false, amount: string | null = null) => {
      deposits += 1;
      const deposit = await w.create('deposits', { label: `DEP-${String(nr)}-${String(deposits)}`, amount: '40.00', currency: 'EUR' });
      const ref: PayableRef = { kind: 'profile', connectionId: h.connectionId, tableName: depositsId, rowKey: String(deposit['id']) };
      const started = await startReaderCharge(deps, { ref, readerId: reader.id, amount, tipping, by: null });
      if (!started.ok) throw new Error(started.message);
      return { ...started.attempt, ref };
    };
    const now = async (id: string) => (await attempts.byId(id))!;
    const queued = async (id: string) => {
      const rows = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', PAYMENTS_READER_POLL_JOB).where('status', '=', 'pending').execute();
      return rows.map((row) => ({ id: row.id, runAt: Number(row.runAt), payload: (typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload) as { attemptId: string; tick: number; tipping?: boolean; since?: number; due?: number } })).filter((job) => job.payload.attemptId === id);
    };
    /** The looks that wait for a charge. The one from before the first send steps back while there is another. */
    const waiting = async (id: string) => {
      const all = await queued(id);
      return all.filter((job) => job.payload.tick !== 0 || all.length === 1);
    };
    /** The queue runs what is due for a charge, each job holding its key while it runs, as the worker does. */
    const work = async (id: string): Promise<number> => {
      let ran = 0;
      const looks = (await waiting(id)).map((job) => job.id);
      for (const job of await queued(id)) {
        if (job.runAt > world.now) continue;
        await h.meta.db.updateTable('adminium_jobs').set({ status: 'running' }).where('id', '=', job.id).execute();
        await pollReaderCharge(deps, job.payload.attemptId, job.payload.tick, job.payload.tipping, job.payload.since, job.payload.due);
        await h.meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', dedupeKey: null }).where('id', '=', job.id).execute();
        if (looks.includes(job.id)) ran += 1;
      }
      return ran;
    };
    /** Time goes on to `at` with the server running: the look that waits then was to run then. */
    const until = async (id: string, at: number) => {
      world.now = at;
      for (const job of await queued(id)) await h.meta.db.updateTable('adminium_jobs').set({ runAt: at, payload: JSON.stringify({ ...job.payload, ...(job.payload.due === undefined ? {} : { due: at }) }) }).where('id', '=', job.id).execute();
    };
    /** The queue loses every look of a charge. */
    const drop = async (id: string) => {
      for (const job of await queued(id)) await h.meta.db.deleteFrom('adminium_jobs').where('id', '=', job.id).execute();
    };
    /** Somebody writes a payment of the record down by hand. */
    const byHand = async (ref: PayableRef, amount: string) =>
      keptPaymentsRepo(h.meta).insert({ payable: ref, number: null, amount, currency: 'EUR', method: 'card', methodNote: null, provider: null, mode: 'live', attemptId: null, approvalCode: null, cardLast4: null, note: null, paidOn: world.now, recordedBy: 'Mara', recordedByUser: null } as never, world.now);
    const flag = async (id: string) => attemptFlag(await now(id), world.now);
    const record = (id: string) => recordAttempt({ meta: h.meta, sources }, id);
    return { world, fake, deps, reader, log, attempts, charge, now, waiting, work, until, drop, byHand, flag, record, uninstall: () => (installed = false), install: () => (installed = true) };
  }

  /** The same with a charge that got no answer, and the server off for `off`. */
  async function lost(off: number, how: Partial<World> = {}, tipping = false) {
    const one = await counter(how);
    one.fake.then('loses');
    const attempt = await one.charge(tipping);
    expect(attempt.state).toBe('creating');
    one.world.now += off;
    // A server that starts again knows nothing of the service's clock.
    forgetClockReadings();
    return { ...one, attempt };
  }

  const LEFT = { code: 'reader-unanswered', reason: 'READER_NO_ANSWER' };

  it.runIf(available)('is sent again with the same key within 20 hours, however often the answer is lost: one charge', async () => {
    const one = await lost(19 * HOUR, {}, true);
    one.fake.then('loses');
    expect(await one.work(one.attempt.id)).toBe(1);
    expect((await one.now(one.attempt.id)).state).toBe('creating');
    // The look that got no answer queued the next one, a little later, and it still knows that a tip was asked for.
    expect(await one.waiting(one.attempt.id)).toMatchObject([{ payload: { tick: 2, tipping: true } }]);
    one.world.now += MINUTE;
    expect(await one.work(one.attempt.id)).toBe(1);
    expect((await one.now(one.attempt.id)).state).toBe('open');
    expect([one.fake.charges.length, new Set(one.fake.keys).size, one.fake.keys.length]).toEqual([1, 1, 3]);
    one.fake.charges[0]!.status = 'succeeded';
    one.world.now += MINUTE;
    await one.work(one.attempt.id);
    expect(await one.record(one.attempt.id)).toMatchObject({ state: 'recorded' });
    expect([await one.flag(one.attempt.id), (await one.waiting(one.attempt.id)).length]).toEqual([null, 0]);
  });

  it.runIf(available)('is never sent again after 20 hours: a person is told, and the reader and the record are free', async () => {
    const one = await lost(3 * DAY);
    await one.work(one.attempt.id);
    const left = await one.now(one.attempt.id);
    expect([one.fake.keys.length, one.fake.charges.length]).toEqual([1, 1]);
    expect(left).toMatchObject({ state: 'failed', openKey: null, providerRef: null, problem: { code: 'READER_NO_ANSWER' }, flaggedAt: one.world.now, check: null });
    expect(await one.flag(one.attempt.id)).toMatchObject(LEFT);
    // The till never says that it simply failed.
    expect(chargeView(left)).toMatchObject({ state: 'unanswered', message: expect.stringContaining('may have been charged') });
    expect((await one.attempts.needingLook({ provider: PROVIDER })).map((row) => row.id)).toContain(one.attempt.id);
    expect(one.log.warn).toHaveBeenCalledTimes(1);
    // Nothing looks at it any more.
    expect(await one.waiting(one.attempt.id)).toEqual([]);
    expect(await pollReaderCharge(one.deps, one.attempt.id)).toBe('failed');
    // The payment managers hear it once, in words that send them to the service first.
    const said = lookWords(left)('en-US');
    expect(said).toMatchObject({ body: { key: 'look.readerUnanswered' }, values: { amount: '€40.00', provider: expect.any(String) } });
    const watch = () => runPaymentWatch({ meta: h.meta, sources: one.deps.sources, serviceKeys: async () => [], now: () => one.world.now });
    expect((await watch()).looks).toBeGreaterThanOrEqual(1);
    expect((await watch()).looks).toBe(0);
    // The reader takes the next record at once. This one takes no other charge, nor a part of it, before somebody has looked.
    const again = (amount: string | null) => startReaderCharge(one.deps, { ref: one.attempt.ref, readerId: one.reader.id, amount, tipping: false, by: null });
    expect(await again(null)).toMatchObject({ ok: false, reason: 'unanswered', message: expect.stringContaining('may have been charged') });
    expect(await again('5.00')).toMatchObject({ ok: false, reason: 'unanswered' });
    const other = await one.charge();
    expect(other.state).toBe('open');
    expect((await cancelReaderCharge(one.deps, other.id))?.state).toBe('cancelled');
    expect(await one.attempts.check(one.attempt.id, null, 'Not charged.', one.world.now)).toBe(true);
    expect(await again('5.00')).toMatchObject({ ok: true, attempt: { state: 'open' } });
  });

  it.runIf(available).each([10 * MINUTE, 19 * HOUR])('takes a cancelled amount off at once when the service is back after %s ms, whether it had reached the reader or not', async (off) => {
    for (const how of ['loses', 'drops'] as const) {
      const one = await counter();
      one.fake.then(how);
      const attempt = await one.charge(true);
      // No reference yet: the cancel is kept.
      expect((await cancelReaderCharge(one.deps, attempt.id))?.state).toBe('creating');
      await one.byHand(attempt.ref, '40.00');
      one.world.now += off;
      expect(await one.work(attempt.id)).toBe(1);
      expect([(await one.now(attempt.id)).state, one.fake.charges.map((charge) => charge.status)]).toEqual(['cancelled', ['cancelled']]);
      expect([await one.flag(attempt.id), chargeView(await one.now(attempt.id)).state]).toEqual([null, 'cancelled']);
      expect((await one.charge()).state).toBe('open');
    }
  });

  it.runIf(available)('records a card that was charged before the cancel, and goes on taking the amount off where the cancel is not answered', async () => {
    const taken = await lost(HOUR);
    await cancelReaderCharge(taken.deps, taken.attempt.id);
    taken.fake.charges[0]!.status = 'succeeded';
    await taken.work(taken.attempt.id);
    expect(await taken.record(taken.attempt.id)).toMatchObject({ state: 'recorded' });
    expect(await taken.now(taken.attempt.id)).toMatchObject({ problem: null, flaggedAt: null });

    const one = await lost(HOUR);
    await cancelReaderCharge(one.deps, one.attempt.id);
    // The send is answered, and the reader is off the network when the amount is to come off.
    one.fake.lose('offline');
    await one.work(one.attempt.id);
    expect((await one.now(one.attempt.id)).state).toBe('open');
    one.fake.lose(null);
    one.world.now += MINUTE;
    await one.work(one.attempt.id);
    expect([(await one.now(one.attempt.id)).state, one.fake.charges[0]!.status]).toEqual(['cancelled', 'cancelled']);
  });

  it.runIf(available)('takes an amount off that was cancelled while its first send was on its way', async () => {
    const one = await counter();
    const open = one.fake.hold();
    const started = one.charge();
    await vi.waitFor(() => expect(one.fake.charges.length).toBe(1));
    const id = one.fake.charges[0]!.input.attemptId;
    expect((await cancelReaderCharge(one.deps, id))?.state).toBe('creating');
    open();
    expect((await started).state).toBe('cancelled');
    expect(one.fake.charges[0]!.status).toBe('cancelled');
  });

  it.runIf(available)('reads what is due before a second send: a record paid another way, whole or in part, is asked nothing more', async () => {
    for (const paid of ['40.00', '10.00']) {
      const one = await lost(HOUR);
      await one.byHand(one.attempt.ref, paid);
      await one.work(one.attempt.id);
      expect([(await one.now(one.attempt.id)).state, one.fake.charges.map((charge) => charge.status)]).toEqual(['cancelled', ['cancelled']]);
    }
    // A part that is still due goes on.
    const part = await counter();
    part.fake.then('loses');
    const attempt = await part.charge(false, '15.00');
    await part.byHand(attempt.ref, '10.00');
    part.world.now += HOUR;
    await part.work(attempt.id);
    expect([(await part.now(attempt.id)).state, part.fake.charges[0]!.status]).toEqual(['open', 'on_reader']);
  });

  it.runIf(available).each([true, false])('finds a charge whose server stopped during the first send, and how it was sent (tip %s)', async (tipping) => {
    const one = await counter();
    one.fake.hold();
    void one.charge(tipping);
    await vi.waitFor(() => expect(one.fake.charges.length).toBe(1));
    one.fake.stop();
    const id = one.fake.charges[0]!.input.attemptId;
    one.fake.charges[0]!.status = 'succeeded';
    expect(await one.waiting(id)).toMatchObject([{ payload: { tick: 0, tipping } }]);
    one.world.now += 5 * MINUTE;
    // The watch queues nothing beside it.
    await pickUpReaderCharges(one.deps);
    expect(await one.work(id)).toBe(1);
    expect(await one.record(id)).toMatchObject({ state: 'recorded' });
    expect([one.fake.charges.length, await one.flag(id)]).toEqual([1, null]);
  });

  it.runIf(available)('keeps one chain of looks: the one from before the first send steps back', async () => {
    const one = await counter();
    const attempt = await one.charge();
    one.world.now += 2 * MINUTE;
    await one.work(attempt.id);
    const rows = await one.waiting(attempt.id);
    expect(rows.map((job) => job.payload.tick)).toEqual([2]);
  });

  it.runIf(available).each(['CURRENCY_UNSUPPORTED', 'AMOUNT_UNREPRESENTABLE', 'MODE_MISMATCH', 'NOT_SUPPORTED'] as const)('ends a charge whose first send is refused for good (%s), and frees the reader', async (code) => {
    const one = await counter();
    one.fake.then({ ok: false, code, providerMessage: 'Not this one.', retryable: false });
    const attempt = await one.charge();
    expect(attempt).toMatchObject({ state: 'failed', problem: { code }, flaggedAt: null });
    expect([chargeView(attempt).state, chargeView(attempt).message]).toEqual(['failed', 'Not this one.']);
    expect((await one.charge()).state).toBe('open');
  });

  it.runIf(available)('takes an answer nobody could read, or one to come later, for a silence', async () => {
    for (const [code, retryable] of [['UNAVAILABLE', false], ['RATE_LIMITED', true]] as const) {
      const one = await counter();
      one.fake.then({ ok: false, code, providerMessage: 'Hm.', retryable });
      expect((await one.charge()).state).toBe('creating');
    }
  });

  it.runIf(available)('counts only the hours the server ran: one switched off every night frees a dead reader too', async () => {
    const one = await counter();
    const attempt = await one.charge();
    one.fake.lose('offline');
    const start = one.world.now;
    /** The server runs for ten hours of a day, and is off for the rest of it. */
    const day = async (nr: number): Promise<void> => {
      one.world.now = Math.max(one.world.now, start + nr * 24 * HOUR);
      for (;;) {
        await one.work(attempt.id);
        const [next] = await one.waiting(attempt.id);
        if (next === undefined || (await one.now(attempt.id)).state === 'failed' || next.runAt >= start + (nr * 24 + 10) * HOUR) return;
        one.world.now = Math.max(one.world.now + 1, next.runAt);
      }
    };
    await day(0);
    await day(1);
    // Twenty hours of silence that it was there for, in 34.
    expect((await one.now(attempt.id)).state).toBe('open');
    await day(2);
    expect(await one.flag(attempt.id)).toMatchObject(LEFT);
    expect(one.world.now - start).toBeGreaterThanOrEqual((2 * 24 + 4) * HOUR - 30 * MINUTE);
    expect((await one.charge()).state).toBe('open');
  }, 120_000);

  it.runIf(available).each(['offline', 'NOT_FOUND'] as const)('asks a reader that never comes back (%s) less and less often, and leaves the charge to a person after a day', async (how) => {
    const one = await counter();
    const attempt = await one.charge();
    one.fake.lose(how);
    const start = one.world.now;
    let looks = 0;
    while (one.world.now < start + 10 * MINUTE) {
      const [next] = await one.waiting(attempt.id);
      one.world.now = Math.max(one.world.now, next!.runAt);
      looks += await one.work(attempt.id);
    }
    expect(looks).toBeLessThan(80);
    await one.until(attempt.id, start + 23 * HOUR);
    await one.work(attempt.id);
    expect((await one.now(attempt.id)).state).toBe('open');
    await one.until(attempt.id, start + 25 * HOUR);
    await one.work(attempt.id);
    expect(await one.flag(attempt.id)).toMatchObject(LEFT);
    expect(chargeView(await one.now(attempt.id)).state).toBe('unanswered');
    // The reader (or the one put in its place) is free, and stays so while the charge is still asked about.
    one.world.now += HOUR;
    await one.work(attempt.id);
    expect((await one.waiting(attempt.id)).length).toBe(1);
    const next = await one.charge();
    expect(next.state).toBe('open');
    one.fake.lose(null);
    expect((await cancelReaderCharge(one.deps, next.id))?.state).toBe('cancelled');
    // Somebody looked and marked it so: the till may stop its warning. Before that, the view does not speak of it.
    expect(chargeView(await one.now(attempt.id))).not.toHaveProperty('checked');
    expect(await one.attempts.check(attempt.id, null, 'Not charged.', one.world.now)).toBe(true);
    expect(chargeView(await one.now(attempt.id))).toMatchObject({ state: 'unanswered', checked: true });
    // It is back with the amount still on it: that comes off, and nothing was taken.
    one.fake.charges[0]!.status = 'on_reader';
    one.world.now += 3 * HOUR;
    await one.work(attempt.id);
    expect([one.fake.charges[0]!.status, await one.flag(attempt.id), (await one.now(attempt.id)).problem?.code]).toEqual(['cancelled', null, 'CANCELLED']);
    // As the till reads it: over, with nothing taken. Not `failed`, and no check to speak of.
    const view = chargeView(await one.now(attempt.id));
    expect([view.state, view.message, 'checked' in view]).toEqual(['cancelled', 'The amount was taken off the reader. No card was charged.', false]);
  });

  it.runIf(available)('does not take the time the server was off for a silence', async () => {
    const one = await counter();
    const attempt = await one.charge();
    one.fake.lose('NOT_FOUND');
    for (let look = 0; look < 3; look += 1) {
      one.world.now += MINUTE;
      await one.work(attempt.id);
    }
    // Off for two days, and the first answer after that is a bad one too.
    one.world.now += 48 * HOUR;
    await one.work(attempt.id);
    expect([(await one.now(attempt.id)).state, await one.flag(attempt.id)]).toEqual(['open', null]);
    one.fake.lose(null);
    one.fake.charges[0]!.status = 'succeeded';
    one.world.now += MINUTE;
    await one.work(attempt.id);
    expect(await one.record(attempt.id)).toMatchObject({ state: 'recorded' });
  });

  it.runIf(available)('leaves the next customer’s amount on the reader where another look took the old one off a moment before', async () => {
    const one = await counter();
    const old = await one.charge();
    one.fake.lose('offline');
    await cancelReaderCharge(one.deps, old.id);
    one.fake.lose(null);
    // Its look has read the charge, and is held up; meanwhile it is cancelled again, and the next amount goes on.
    let go = () => {};
    const held = new Promise<void>((resolve) => (go = resolve));
    let reached = false;
    const slow: ReaderChargeDeps = { ...one.deps, terminalFor: async (key, mode) => ((reached = true), await held, one.deps.terminalFor(key, mode)) };
    one.world.now += MINUTE;
    const look = pollReaderCharge(slow, old.id, 1);
    await vi.waitFor(() => expect(reached).toBe(true));
    expect((await cancelReaderCharge(one.deps, old.id))?.state).toBe('cancelled');
    const next = await one.charge();
    go();
    expect(await look).toBe('cancelled');
    expect([(await one.now(next.id)).state, one.fake.charges.map((charge) => charge.status)]).toEqual(['open', ['cancelled', 'on_reader']]);
  });

  it.runIf(available)('asks a service for its clock before a sale only where it is not known, and never waits for the whole check', async () => {
    const one = await counter();
    let checks = 0;
    let dates = true;
    const terminal = {
      ...one.fake.terminal,
      // As a real one: its first call is answered at once, and the rest of the check goes on.
      checkCredentials: () => {
        checks += 1;
        if (dates) noteServiceDate(PROVIDER, new Date(one.world.now).toUTCString(), one.world.now);
        return new Promise<never>(() => {});
      },
    };
    const deps: ReaderChargeDeps = { ...one.deps, terminalFor: async () => ({ ok: true, key: PROVIDER, mode: 'live', terminal: terminal as unknown as CardTerminal }) };
    const sale = async (): Promise<number> => {
      const deposit = await w.create('deposits', { label: 'CLOCK', amount: '40.00', currency: 'EUR' });
      const from = performance.now();
      const started = await startReaderCharge(deps, { ref: { kind: 'profile', connectionId: h.connectionId, tableName: depositsId, rowKey: String(deposit['id']) }, readerId: one.reader.id, amount: null, tipping: false, by: null });
      const took = performance.now() - from;
      if (!started.ok) throw new Error(started.message);
      await cancelReaderCharge(one.deps, started.attempt.id);
      return took;
    };
    await sale();
    expect(checks).toBe(1);
    // Hours later at a quiet till: this server's clock has run on as it should, so nothing is asked.
    const before = performance.now.bind(performance);
    const later = vi.spyOn(performance, 'now').mockImplementation(() => before() + 5 * HOUR);
    one.world.now += 5 * HOUR;
    await sale();
    expect(checks).toBe(1);
    later.mockRestore();
    // Set by hand: the clock is five hours further than the time that has passed.
    await sale();
    expect(checks).toBe(2);
    // A silent service holds a sale up for a second at most.
    forgetClockReadings();
    dates = false;
    expect(await sale()).toBeLessThan(5_000);
    expect(checks).toBe(3);
  });

  it.runIf(available)('counts from the service’s time where this server’s clock was hours ahead at the first send', async () => {
    const one = await counter({ dated: true, ahead: -10 * HOUR });
    one.fake.then('loses');
    const attempt = await one.charge();
    // Put right since, and 25 hours gone: by the wrong clock it would be 15.
    one.world.now += 15 * HOUR;
    one.world.ahead = 0;
    forgetClockReadings();
    await one.work(attempt.id);
    expect([one.fake.charges.length, await one.flag(attempt.id)]).toMatchObject([1, LEFT]);
  });

  it.runIf(available)('leaves a late answer to a person where somebody has looked: the payment may be written down by hand', async () => {
    const one = await counter();
    one.fake.then('loses');
    const attempt = await one.charge(false, '15.00');
    one.world.now += 20 * HOUR - MINUTE;
    const open = one.fake.hold();
    const first = pollReaderCharge(one.deps, attempt.id, 1);
    await vi.waitFor(() => expect(one.fake.keys.length).toBe(2));
    one.world.now += 2 * HOUR;
    await pollReaderCharge(one.deps, attempt.id, 6);
    // Found at the service, written down and marked.
    one.fake.charges[0]!.status = 'succeeded';
    await one.byHand(attempt.ref, '15.00');
    expect(await one.attempts.check(attempt.id, null, 'Charged. Recorded by hand.', one.world.now)).toBe(true);
    open();
    expect(await first).toBe('succeeded');
    expect(await one.record(attempt.id)).toMatchObject({ state: 'record_refused', problem: { code: 'CHECKED_BEFORE' } });
    expect(Number(await keptPaymentsRepo(h.meta).paid(attempt.ref, 'EUR'))).toBe(15);
    expect(await one.flag(attempt.id)).toMatchObject({ code: 'paid-not-recorded', reason: 'CHECKED_BEFORE' });
    expect((await one.attempts.needingLook({ provider: PROVIDER })).map((row) => row.id)).toContain(attempt.id);
  });

  it.runIf(available)('keeps the reference of a send that is answered after another one was refused', async () => {
    const one = await counter();
    const open = one.fake.hold();
    const started = one.charge();
    await vi.waitFor(() => expect(one.fake.charges.length).toBe(1));
    const id = one.fake.charges[0]!.input.attemptId;
    one.fake.then({ ok: false, code: 'READER_BUSY', providerMessage: 'Busy.', retryable: true });
    expect(await pollReaderCharge(one.deps, id, 1)).toBe('failed');
    one.fake.charges[0]!.status = 'succeeded';
    open();
    expect((await started).state).toBe('succeeded');
    expect([await one.record(id), await one.flag(id)]).toMatchObject([{ state: 'recorded' }, null]);
  });

  it.runIf(available)('queues one look where two servers, or two cancels, come at once', async () => {
    const one = await lost(HOUR);
    for (const both of [() => pickUpReaderCharges(one.deps), () => cancelReaderCharge(one.deps, one.attempt.id)]) {
      for (let round = 0; round < 4; round += 1) {
        await one.drop(one.attempt.id);
        await Promise.all([both(), both()]);
        expect((await one.waiting(one.attempt.id)).length).toBe(1);
      }
    }
  });

  it.runIf(available)('is left to a person also while its service is away or its add-on is not loaded, and waits until then', async () => {
    const away = await lost(2 * HOUR);
    away.fake.off(true);
    await away.work(away.attempt.id);
    expect([(await away.now(away.attempt.id)).state, (await away.waiting(away.attempt.id)).length]).toEqual(['creating', 1]);
    away.world.now += DAY;
    await away.work(away.attempt.id);
    expect(await away.flag(away.attempt.id)).toMatchObject(LEFT);

    const gone = await lost(2 * HOUR);
    gone.uninstall();
    await gone.work(gone.attempt.id);
    expect((await gone.now(gone.attempt.id)).state).toBe('creating');
    gone.world.now += DAY;
    await gone.work(gone.attempt.id);
    expect(await gone.flag(gone.attempt.id)).toMatchObject(LEFT);
    expect([away.fake.keys.length, gone.fake.keys.length]).toEqual([1, 1]);
  });

  it.runIf(available)('two servers at the limit: nothing is sent or given up in the hour between, and an answer after it counts once', async () => {
    const one = await lost(20 * HOUR - MINUTE);
    // One server asks in time, and its answer takes long.
    const open = one.fake.hold();
    const first = pollReaderCharge(one.deps, one.attempt.id, 1);
    await vi.waitFor(() => expect(one.fake.keys.length).toBe(2));
    // The other one, half an hour later: neither sends nor gives up.
    one.world.now += 30 * MINUTE;
    expect(await pollReaderCharge(one.deps, one.attempt.id, 5)).toBe('creating');
    expect(one.fake.keys.length).toBe(2);
    one.world.now += HOUR;
    // Two of them past the hour, at once: one tells a person.
    await Promise.all([pollReaderCharge(one.deps, one.attempt.id, 6), pollReaderCharge(one.deps, one.attempt.id, 7)]);
    expect(await one.flag(one.attempt.id)).toMatchObject(LEFT);
    expect(one.log.warn).toHaveBeenCalledTimes(1);
    // The card was charged after all, and the first server hears it now.
    one.fake.charges[0]!.status = 'succeeded';
    open();
    expect(await first).toBe('succeeded');
    expect([await one.record(one.attempt.id), await one.flag(one.attempt.id)]).toMatchObject([{ state: 'recorded' }, null]);
    await one.record(one.attempt.id);
    expect(await keptPaymentsRepo(h.meta).byAttempt(one.attempt.id)).toMatchObject({ amount: expect.stringMatching(/^40/) });
    expect([one.fake.charges.length, one.fake.keys.length]).toEqual([1, 2]);
    expect(await one.attempts.needingLook({ provider: PROVIDER })).not.toContainEqual(expect.objectContaining({ id: one.attempt.id }));
  });

  it.runIf(available)('does not believe a clock that was set back, nor a charge from the future', async () => {
    // Thirty hours later, by a clock set back to an hour after the send: the service says the time.
    const told = await lost(HOUR, { dated: true });
    told.world.ahead = 29 * HOUR;
    await told.work(told.attempt.id);
    expect([told.fake.keys.length, await told.flag(told.attempt.id)]).toMatchObject([1, LEFT]);
    // Nobody says it: a charge sent hours from now is an old one.
    const ahead = await lost(0);
    ahead.world.now -= 3 * HOUR;
    await pollReaderCharge(ahead.deps, ahead.attempt.id, 1);
    expect([ahead.fake.keys.length, await ahead.flag(ahead.attempt.id)]).toMatchObject([1, LEFT]);
    // Two clocks that differ by minutes: not old.
    const near = await lost(0);
    near.world.now -= 10 * MINUTE;
    expect(await pollReaderCharge(near.deps, near.attempt.id, 1)).toBe('open');
    expect(near.fake.charges.length).toBe(1);
  });

  it.runIf(available)('counts from the service’s time where this server’s clock was hours behind at the first send', async () => {
    const one = await counter({ dated: true, ahead: 10 * HOUR });
    noteServiceDate(PROVIDER, new Date(Date.now() + 10 * HOUR).toUTCString());
    one.fake.then('loses');
    const attempt = await one.charge();
    // Put right since, and 19 hours gone: by the wrong clock it would be 29.
    one.world.now += 10 * HOUR + 19 * HOUR;
    one.world.ahead = 0;
    forgetClockReadings();
    expect(await pollReaderCharge(one.deps, attempt.id, 1)).toBe('open');
    expect(one.fake.charges.length).toBe(1);
  });

  it.runIf(available)('takes the amount off the reader when the answer comes after a person was told, and clears the mark', async () => {
    const one = await lost(20 * HOUR - MINUTE);
    const open = one.fake.hold();
    const first = pollReaderCharge(one.deps, one.attempt.id, 1);
    await vi.waitFor(() => expect(one.fake.keys.length).toBe(2));
    one.world.now += 2 * HOUR;
    await pollReaderCharge(one.deps, one.attempt.id, 6);
    open();
    await first;
    // No card came: nothing was taken, and now that is known.
    expect(one.fake.charges[0]!.status).toBe('cancelled');
    expect(await one.now(one.attempt.id)).toMatchObject({ state: 'failed', problem: { code: 'CANCELLED' }, flaggedAt: null });
    expect(await one.flag(one.attempt.id)).toBeNull();
    expect(await one.charge()).toMatchObject({ state: 'open' });
  });

  it.runIf(available)('leaves another charge on the reader alone when a late answer comes, and still records the first', async () => {
    const one = await lost(20 * HOUR - MINUTE);
    const open = one.fake.hold();
    const first = pollReaderCharge(one.deps, one.attempt.id, 1);
    await vi.waitFor(() => expect(one.fake.keys.length).toBe(2));
    one.world.now += 2 * HOUR;
    await pollReaderCharge(one.deps, one.attempt.id, 6);
    // The next customer is at the reader by now; that send is not held up.
    const other = one.charge();
    await vi.waitFor(() => expect(one.fake.charges.length).toBe(2));
    open();
    const next = await other;
    await first;
    expect(one.fake.charges.map((charge) => charge.status)).toEqual(['on_reader', 'on_reader']);
    expect((await one.now(next.id)).state).toBe('open');
    expect(await one.flag(one.attempt.id)).toMatchObject(LEFT);
    one.fake.charges[0]!.status = 'succeeded';
    // Its look is lost: the watch finds it, though it holds no reader.
    await one.drop(one.attempt.id);
    await pickUpReaderCharges(one.deps);
    expect((await one.waiting(one.attempt.id)).length).toBe(1);
    one.world.now += 2 * MINUTE;
    await one.work(one.attempt.id);
    expect(await one.record(one.attempt.id)).toMatchObject({ state: 'recorded' });
    expect([await one.flag(one.attempt.id), (await one.now(next.id)).state]).toEqual([null, 'open']);
  });

  it.runIf(available)('says nothing was taken only where that is known: a second try refused for another reason is a person’s', async () => {
    const one = await lost(HOUR);
    one.fake.then('refuses');
    await one.work(one.attempt.id);
    expect(await one.flag(one.attempt.id)).toMatchObject(LEFT);
    // A first one that is refused never reached the reader.
    const other = await counter();
    other.fake.then('refuses');
    const refused = await other.charge();
    expect([refused.state, refused.problem?.code, await other.flag(refused.id)]).toEqual(['failed', 'CREDENTIALS_REFUSED', null]);
  });

  it.runIf(available)('finds a charge that lost its job, asks where one with a reference stands however old it is, and frees the reader', async () => {
    const one = await lost(3 * DAY);
    await h.meta.db.updateTable('adminium_jobs').set({ status: 'failed', dedupeKey: null }).where('kind', '=', PAYMENTS_READER_POLL_JOB).execute();
    expect(await one.waiting(one.attempt.id)).toEqual([]);
    expect(await pickUpReaderCharges(one.deps)).toBeGreaterThanOrEqual(1);
    // Queued once, however often it is looked for.
    await pickUpReaderCharges(one.deps);
    expect((await one.waiting(one.attempt.id)).length).toBe(1);
    one.world.now += MINUTE;
    await one.work(one.attempt.id);
    expect(await one.flag(one.attempt.id)).toMatchObject(LEFT);

    const known = await counter();
    const attempt = await known.charge();
    known.world.now += 5 * DAY;
    known.fake.charges[0]!.status = 'succeeded';
    await known.work(attempt.id);
    expect(await known.record(attempt.id)).toMatchObject({ state: 'recorded' });
    expect(known.fake.keys.length).toBe(1);
  });

  it.runIf(available)('keeps looking after a cancel that a silent service did not answer', async () => {
    const one = await counter();
    const attempt = await one.charge();
    one.fake.off(true);
    for (let round = 0; round < 4; round += 1) {
      await cancelReaderCharge(one.deps, attempt.id);
      one.world.now += MINUTE;
      await one.work(attempt.id);
      expect((await one.waiting(attempt.id)).length).toBeGreaterThanOrEqual(1);
    }
    one.fake.off(false);
    expect((await cancelReaderCharge(one.deps, attempt.id))?.state).toBe('cancelled');
  });

  describe('money taken on a reader, given back', () => {
    /** 40 taken on a reader, 15 of it asked back, and no answer. */
    async function asked(off: number) {
      const one = await counter();
      const attempt = await one.charge();
      one.fake.charges[0]!.status = 'succeeded';
      await pollReaderCharge(one.deps, attempt.id, 1);
      expect(await one.record(attempt.id)).toMatchObject({ state: 'recorded' });
      const deps: RefundDeps = { meta: h.meta, sources: one.deps.sources, now: () => one.world.now, providerFor: async () => ({ ok: false, code: 'NOT_INSTALLED', message: 'No pay page.' }) as never, terminalFor: one.deps.terminalFor };
      one.fake.then('loses');
      const answer = await requestRefund(deps, { attemptId: attempt.id, amount: '15.00', reason: 'requested_by_customer', note: null, key: `reader-back-${dialect}-${attempt.id}`, requestedBy: null });
      expect(answer).toMatchObject({ ok: true, refund: { state: 'requested' } });
      one.world.now += off;
      forgetClockReadings();
      const [row] = await refundsRepo(h.meta).forAttempt(attempt.id);
      await settleRefund(deps, row!.id);
      return { one, attempt, refund: (await refundsRepo(h.meta).byId(row!.id))! };
    }

    it.runIf(available)('is asked again with the same key within 20 hours, and once', async () => {
      const { one, refund } = await asked(19 * HOUR);
      expect([refund.state, one.fake.refunds.length]).toEqual(['succeeded', 1]);
    });

    it.runIf(available)('is a person’s after that, and never asked a second time', async () => {
      const { one, attempt, refund } = await asked(3 * DAY);
      expect([refund.state, refund.failedAs, one.fake.refunds.length]).toEqual(['failed', 'no-answer', 1]);
      expect(await one.flag(attempt.id)).toMatchObject({ code: 'refund-owed', owed: '15.00', unanswered: true });
    });
  });
});
