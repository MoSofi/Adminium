// SPDX-License-Identifier: MIT
/**
 * A charge sent to a card reader whose answer was lost, looked at again when the server comes back later
 * (`reader-charges.ts`). It goes by the rule of a lost refund (`refund-again.ts`): a payment service forgets a send's key
 * after a day, and the same key would then put the amount on the reader a second time. After 20 hours it is never sent
 * again: a person is told, and the reader is free. And money taken on a reader goes back by the same rule.
 */
import type { CardTerminal, ReaderChargeInput, ReaderChargeState, RefundInput, RefundState } from '@adminium/add-on-contracts';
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
  let next: 'answers' | 'loses' | 'refuses' = 'answers';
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
      return away ? silence : say(of(ref));
    },
    async cancelOnReader(ref: string) {
      if (away) return silence;
      const charge = of(ref);
      if (charge.status === 'on_reader') {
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
    const charge = async (tipping = false) => {
      deposits += 1;
      const deposit = await w.create('deposits', { label: `DEP-${String(nr)}-${String(deposits)}`, amount: '40.00', currency: 'EUR' });
      const ref: PayableRef = { kind: 'profile', connectionId: h.connectionId, tableName: depositsId, rowKey: String(deposit['id']) };
      const started = await startReaderCharge(deps, { ref, readerId: reader.id, tipping, by: null });
      if (!started.ok) throw new Error(started.message);
      return { ...started.attempt, ref };
    };
    const now = async (id: string) => (await attempts.byId(id))!;
    const waiting = async (id: string) => {
      const rows = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', PAYMENTS_READER_POLL_JOB).where('status', '=', 'pending').execute();
      return rows.map((row) => ({ id: row.id, runAt: Number(row.runAt), payload: (typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload) as { attemptId: string; tick: number; tipping?: boolean } })).filter((job) => job.payload.attemptId === id);
    };
    /** The queue runs what is due for a charge, each job holding its key while it runs, as the worker does. */
    const work = async (id: string): Promise<number> => {
      let ran = 0;
      for (const job of await waiting(id)) {
        if (job.runAt > world.now) continue;
        await h.meta.db.updateTable('adminium_jobs').set({ status: 'running' }).where('id', '=', job.id).execute();
        await pollReaderCharge(deps, job.payload.attemptId, job.payload.tick, job.payload.tipping);
        await h.meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', dedupeKey: null }).where('id', '=', job.id).execute();
        ran += 1;
      }
      return ran;
    };
    const flag = async (id: string) => attemptFlag(await now(id), world.now);
    const record = (id: string) => recordAttempt({ meta: h.meta, sources }, id);
    return { world, fake, deps, reader, log, attempts, charge, now, waiting, work, flag, record, uninstall: () => (installed = false), install: () => (installed = true) };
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
    // The same reader and the same record take the next one.
    const next = await startReaderCharge(one.deps, { ref: one.attempt.ref, readerId: one.reader.id, tipping: false, by: null });
    expect(next).toMatchObject({ ok: true, attempt: { state: 'open' } });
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
