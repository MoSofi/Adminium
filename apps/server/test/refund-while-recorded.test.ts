// SPDX-License-Identifier: MIT
/**
 * A TRIP CANCELLED WHILE ITS PAYMENT IS STILL BEING WRITTEN DOWN gives the
 * money back by itself once it is, and once only: whatever runs twice, stops
 * in between, or is given back at the payment service in the same seconds.
 * The payment service cannot say what it gave back, as none of ours can, and
 * gives no more than it took. Under both refund models, everything given back
 * and a sum the app works out from what is paid, with and without what went
 * back taken off it, on three databases.
 */
import type { RefundState } from '@adminium/add-on-contracts';
import { jobsRepo, notificationsRepo, payableProfilesRepo, paymentAttemptsRepo, refundNotesRepo, refundsRepo, rolesRepo, usersRepo, type MetaDb } from '@adminium/meta';
import { DefaultQueryExecutor } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Row } from '../src/crud/mask.js';
import type { WriteContext } from '../src/crud/write-service.js';
import { createPayableSources } from '../src/payments/payables.js';
import { recordAttempt } from '../src/payments/record.js';
import type { RecordDeps } from '../src/payments/record-deps.js';
import { askOnceRecorded, createRefundMoveWatch, registerAutoRefundHandler } from '../src/payments/refund-moves.js';
import { giveOnceRecorded, pickUpRefundNotes, registerRecordedLateHandler } from '../src/payments/refund-notes-sweep.js';
import { refundEvent, type RefundDeps } from '../src/payments/refunds.js';
import { heardRefundFailed, registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { trips, type Doc } from './trips.helpers.js';
import { wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.29' }));

const CASES = LEGS.flatMap(([dialect, available]) =>
  (
    [
      ['rows', 'everything'],
      ['rows', 'a sum'],
      ['column', 'everything'],
      ['column', 'a sum'],
      ['column', 'a sum less what went back'],
    ] as const
  ).map(([model, what]) => [dialect, model, what, available] as const),
);
const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };

/** The app's payable takes payments: a person switched it on. */
const switchOn = async (meta: MetaDb): Promise<void> => {
  for (const profile of await payableProfilesRepo(meta).list()) await payableProfilesRepo(meta).update(profile.id, { enabled: true });
};

describe.each(CASES)('cancelled while its payment is written down — %s, the %s model, %s goes back', (dialect, model, what, available) => {
  const whole = what === 'everything';
  const less = what === 'a sum less what went back';
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  let own: MetaHandle;
  let manager: string;
  let clock: number | null = null;
  let n = 0;
  const customer: WriteContext = { origin: 'public', hops: 0, actor: { kind: 'public', id: null, label: 'A customer' } as never, request: null };
  /** The payment service: what it gave back, by its own reference. */
  const there = new Map<string, { paymentRef: string; amount: string; by: 'adminium' | 'owner' }>();
  const taken = new Map<string, number>();
  const given = (paymentRef: string, by?: 'adminium' | 'owner') => [...there.values()].filter((one) => one.paymentRef === paymentRef && (by === undefined || one.by === by)).reduce((sum, one) => sum + Number(one.amount), 0);
  const giveThere = (paymentRef: string, amount: string, by: 'adminium' | 'owner'): string | null => {
    if (given(paymentRef) + Number(amount) > taken.get(paymentRef)! + 0.001) return null;
    const ref = `re_${String(there.size + 1)}_${paymentRef}`;
    there.set(ref, { paymentRef, amount, by });
    return ref;
  };
  const stateOf = (ref: string): RefundState => ({ ok: true, ref, paymentRef: there.get(ref)!.paymentRef, status: 'succeeded', amount: there.get(ref)!.amount, currency: 'EUR', failureMessage: null }) as unknown as RefundState;

  beforeAll(async () => {
    if (!available) return;
    own = await META_ENGINES.find((one) => one.name === (model === 'column' ? dialect : 'sqlite'))!.make();
    h = await installInvoicing(dialect, trips(model, whole, false, less ? 'less' : true), undefined, {}, { meta: own.meta });
    w = await writerFor(h);
    await switchOn(h.meta);
    const person = await usersRepo(h.meta).create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
    await rolesRepo(h.meta).assignToUser(person.id, ((await rolesRepo(h.meta).findBySlug('super-admin')) ?? (await rolesRepo(h.meta).create({ slug: 'super-admin', name: 'Super admin' }))).id);
    manager = person.id;
    const provider = {
      refund: async (input: { paymentRef: string; amount: string }) => {
        const ref = giveThere(input.paymentRef, input.amount, 'adminium');
        return ref === null ? { ok: false, code: 'REFUND_REFUSED', message: 'More than is left of the payment.', retryable: false } : stateOf(ref);
      },
      refundStatus: async (ref: string) => stateOf(ref),
    };
    deps = {
      meta: h.meta,
      sources: createPayableSources({ meta: h.meta, manager: h.manager }),
      providerFor: async () => ({ ok: true, provider }) as never,
      enqueue: async (job) => jobsRepo(h.meta).enqueue(job as never),
      notices: { meta: h.meta },
      now: () => clock ?? Date.now(),
      onMoneyMoved: async (attempt, failing) => (failing === undefined ? undefined : heardRefundFailed(attempt, failing)),
    };
  }, 180_000);
  beforeEach(() => void (clock = null));
  afterAll(async () => {
    if (!available) return;
    await h.close();
    await own.destroy();
  });

  const attempts = () => paymentAttemptsRepo(h.meta);
  const byId = async (id: string) => (await attempts().byId(id))!;
  const noteOf = (key: number) => refundNotesRepo(h.meta).of({ connectionId: h.connectionId, tableName: w.targetOf('trips').table.id, rowKey: String(key) });
  /** A payment of a trip, taken by the service and not written down yet. */
  const pay = async (key: number, amount: string): Promise<{ id: string; ref: string }> => {
    n += 1;
    const ref = `pi_${String(n)}`;
    const made = (await attempts().create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('trips').table.id, rowKey: String(key) }, payableLabel: `T-${String(key)}`, amount, currency: 'EUR', linkId: null, nonce: `while-${model}-${dialect}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts().move(made.id, 'open', { providerRef: `cs_${made.id}` });
    await attempts().move(made.id, 'succeeded', { takenAmount: amount, takenCurrency: 'EUR', paymentRef: ref, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    taken.set(ref, Number(amount));
    return { id: made.id, ref };
  };
  /** A booked trip and its payment. */
  const trip = async (fee: string, total = '80.00', first = '80.00'): Promise<{ key: number; id: string; ref: string }> => {
    n += 1;
    const key = 900 + n;
    await h.rows(`insert into ${h.real('trips')} (id, number, total, balance, paid, fee, status, to_return) values (${String(key)}, 'T-${String(key)}', ${total}, ${total}, 0, ${fee}, 'booked', 0)`);
    return { key, ...(await pay(key, first)) };
  };
  /** The trip is cancelled by its customer, by a real save. */
  const cancel = async (key: number): Promise<void> => {
    const failed: unknown[] = [];
    const watch = createRefundMoveWatch({ ...deps, warn: (fields) => void failed.push(fields['err']) });
    const target = w.targetOf('trips');
    const before = (await target.db.selectFrom(target.table.id as never).selectAll().where('id' as never, '=', key as never).executeTakeFirst()) as Row;
    await w.writes.update({
      target,
      pk: { id: key },
      values: { status: 'cancelled' },
      before,
      context: customer,
      announce: async (outcome) => void (await watch.onRecordEvent({ connectionId: h.connectionId, table: target.table, action: 'update', before, after: outcome.after, origin: 'public', request: null } as never)),
    });
    expect(failed).toEqual([]);
  };
  /** The payment is written down as its job does it. `stops`: the server stops right after, before anything else is done. */
  const record = (id: string, faults: RecordDeps['faults'] = {}, stops = false) =>
    recordAttempt({ meta: h.meta, sources: deps.sources, now: deps.now!, faults, onRecorded: async (attempt) => (stops ? undefined : askOnceRecorded(deps, attempt)) }, id);
  /** Every job waiting, run as the worker runs them until none is left; `twice`: each by two servers. */
  const jobs = async (twice = false): Promise<string[]> => {
    const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
    const registry = { registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never;
    registerWithdrawalHandlers(registry, deps as never);
    registerAutoRefundHandler(registry, deps);
    registerRecordedLateHandler(registry, deps);
    const ran: string[] = [];
    for (let turn = 0; turn < 30; turn += 1) {
      const kept = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', 'in', Object.keys(handlers)).where('status', '=', 'pending').execute();
      if (kept.length === 0) return ran;
      for (const one of kept) {
        await h.meta.db.updateTable('adminium_jobs').set({ status: 'done' } as never).where('id', '=', one.id).execute();
        const payload = (typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload) as Doc;
        ran.push(one.kind);
        // A failed try is tried again: by the second server, or here.
        const run = () => handlers[one.kind]!(payload, { attempt: 1, maxAttempts: 20 });
        const outcomes = await Promise.allSettled(twice ? [run(), run()] : [run()]);
        if (outcomes.every((each) => each.status === 'rejected')) await run();
      }
    }
    expect.fail('the jobs never end');
  };
  const sweep = () => pickUpRefundNotes(deps, { atStart: true });
  const flagged = async (id: string) => attemptFlag(await byId(id));
  const refunds = async (id: string) => (await refundsRepo(h.meta).forAttempt(id)).map((row) => `${row.source} ${row.amount} ${row.state}`);
  const told = async (key: number) => (await notificationsRepo(h.meta).listForUser(manager, { limit: 500 })).filter((one) => String(one.kind).startsWith('payments.needs') && new RegExp(`T-${String(key)}\\b`).test(String(one.body))).length;
  /** What of 80.00 goes back: all of it, or all but the fee. */
  const back = whole ? '80.00' : '65.00';
  const FEE = whole ? '0.00' : '15.00';

  it.skipIf(!available).each(['before its row is written', 'after its row is written'])('cancelled %s: given back by itself, once', async (when) => {
    const { key, id, ref } = await trip(FEE);
    const now = async () => cancel(key);
    expect(await record(id, when.startsWith('before') ? { afterClaim: now } : { afterWrite: now })).toMatchObject({ state: 'recorded' });
    // Seconds later, not at the watch's next look.
    expect(await jobs()).toEqual(['payments.recorded-late', 'payments.auto-refund']);
    expect([given(ref), await refunds(id), await flagged(id), await noteOf(key), await told(key)]).toEqual([Number(back), [`auto ${back} succeeded`], null, null, 0]);
    expect(await sweep()).toEqual({ asked: 0, person: 0, back: 0, waits: 0 });
    expect(await jobs()).toEqual([]);
  });

  it.skipIf(!available)('nothing of it is cancelled: nothing is looked for', async () => {
    const { id, ref } = await trip(FEE);
    await record(id);
    expect([await jobs(), given(ref)]).toEqual([[], 0]);
  });

  it.skipIf(!available)('written down while the step after the cancellation is under way: neither leaves it to the other', async () => {
    const { key, id, ref } = await trip(FEE);
    await attempts().move(id, 'recording', {});
    const real = base.executeQuery;
    let done = false;
    // The payment is written down after that step read it, right before it says what it waits for.
    base.executeQuery = async function (this: unknown, ...args: unknown[]) {
      if (!done && /^update .adminium_refund_notes. set .waits_?for/i.test((args[0] as { sql: string }).sql)) {
        done = true;
        await record(id);
      }
      return real.apply(this, args);
    };
    try {
      await cancel(key);
    } finally {
      base.executeQuery = real;
    }
    expect(done).toBe(true);
    await jobs();
    expect([given(ref), await flagged(id), await noteOf(key)]).toEqual([Number(back), null, null]);
  });

  it.skipIf(!available)('two servers ask for the look in the same moment: asked for once, and neither fails', async () => {
    const { key, id, ref } = await trip(FEE);
    await record(id, { afterClaim: () => cancel(key) }, true);
    const attempt = await byId(id);
    const real = base.executeQuery;
    let done = false;
    // The other server's job is in right after this one looked for it, and before it writes its own.
    base.executeQuery = async function (this: unknown, ...args: unknown[]) {
      if (!done && /^insert into .adminium_jobs/i.test((args[0] as { sql: string }).sql)) {
        done = true;
        expect(await askOnceRecorded(deps, attempt)).toBe(true);
      }
      return real.apply(this, args);
    };
    try {
      expect(await askOnceRecorded(deps, attempt)).toBe(true);
    } finally {
      base.executeQuery = real;
    }
    expect(done).toBe(true);
    expect(await jobs()).toEqual(['payments.recorded-late', 'payments.auto-refund']);
    expect([given(ref), await flagged(id), await noteOf(key)]).toEqual([Number(back), null, null]);
  });

  it.skipIf(!available)('the webhook’s and the watch’s recording, the look and the watch, on two servers at once: given once', async () => {
    for (let round = 0; round < 6; round += 1) {
      const { key, id, ref } = await trip(FEE);
      let cancelled: Promise<void> | null = null;
      const now = (): void => void (cancelled ??= cancel(key));
      const faults = round % 2 === 0 ? { afterClaim: now } : { afterWrite: now };
      await Promise.all([record(id, faults), record(id, faults)].map((one) => one.catch(() => undefined)));
      expect(cancelled).not.toBeNull();
      await cancelled;
      // A run that lost against the other's row is tried again.
      await record(id);
      await Promise.all([jobs(true), pickUpRefundNotes(deps), jobs(true)]);
      await sweep();
      await jobs(true);
      expect([round, given(ref), (await refunds(id)).length, await flagged(id), await noteOf(key)]).toEqual([round, Number(back), 1, null, null]);
    }
  });

  it.skipIf(!available)('stopped while it is written down: written down and given back as the server is there again, once', async () => {
    const { key, id, ref } = await trip(FEE);
    await expect(record(id, { afterWrite: async () => { await cancel(key); throw new Error('stopped'); } })).rejects.toThrow('stopped');
    expect([(await byId(id)).state, given(ref)]).toEqual(['recording', 0]);
    // The look of a server that starts leaves what is still being written down.
    expect(await sweep()).toMatchObject({ waits: 1, asked: 0, back: 0 });
    await record(id);
    await jobs(true);
    await sweep();
    await jobs();
    expect([given(ref), await flagged(id), await noteOf(key)]).toEqual([Number(back), null, null]);
  });

  it.skipIf(!available)('stopped right after it was written down: a person gives it, and nothing is sent', async () => {
    const { key, id, ref } = await trip(FEE);
    await record(id, { afterClaim: () => cancel(key) }, true);
    expect(await jobs()).toEqual([]);
    // Within the first minute the watch leaves it to its job.
    clock = Date.now() + 61_000;
    await h.meta.db.updateTable('adminium_payment_attempts').set({ recordedAt: clock } as never).where('id', '=', id).execute();
    expect(await pickUpRefundNotes(deps)).toMatchObject({ waits: 1, asked: 0, person: 0 });
    clock += 61_000;
    await pickUpRefundNotes(deps);
    await jobs();
    expect([given(ref), (await flagged(id))?.code, await noteOf(key)]).toEqual([0, 'refund-owed', null]);
  });

  it.skipIf(!available)('stopped after the look was asked for, and again after the refund was: given once', async () => {
    const { key, id, ref } = await trip(FEE);
    await record(id, { afterClaim: () => cancel(key) });
    await jobs();
    // Both jobs were lost before they were marked as done, and the note's going too.
    await h.meta.db.updateTable('adminium_jobs').set({ status: 'pending' } as never).where('kind', 'in', ['payments.recorded-late', 'payments.auto-refund']).execute();
    await jobs(true);
    await sweep();
    await jobs();
    expect([given(ref), (await refunds(id)).length, await flagged(id)]).toEqual([Number(back), 1, null]);
  });

  it.skipIf(!available)('written down within a minute of the cancellation it goes back by itself; later a person gives it', async () => {
    for (const [seconds, sent, code] of [[40, Number(back), null], [70, 0, 'refund-owed'], [8 * 60, 0, 'refund-owed'], [11 * 60, 0, 'refund-owed']] as const) {
      const { key, id, ref } = await trip(FEE);
      await attempts().move(id, 'recording', {});
      await cancel(key);
      clock = Date.now() + seconds * 1_000;
      await record(id);
      await jobs();
      expect([seconds, given(ref), (await flagged(id))?.code ?? null, await noteOf(key)]).toEqual([seconds, sent, code, null]);
      clock = null;
    }
  });

  it.skipIf(!available)('written down in time, and its look or its refund run by a server that stood still for two minutes: a person gives it', async () => {
    for (const looked of [false, true]) {
      const { key, id, ref } = await trip(FEE);
      await record(id, { afterClaim: () => cancel(key) });
      if (looked) await giveOnceRecorded(deps, id);
      clock = Date.now() + 2 * 60_000;
      await jobs();
      expect([looked, given(ref), (await flagged(id))?.code]).toEqual([looked, 0, 'refund-owed']);
      clock = null;
    }
  });

  it.skipIf(!available)('given back by the owner at the service before it was written down, and nobody here heard: not a second time', async () => {
    const { key, id, ref } = await trip(whole ? '0.00' : '50.00');
    await attempts().move(id, 'recording', {});
    await cancel(key);
    giveThere(ref, '30.00', 'owner');
    clock = Date.now() + 8 * 60_000;
    await record(id);
    await jobs();
    await sweep();
    await jobs();
    expect([given(ref), given(ref, 'owner'), (await flagged(id))?.code]).toEqual([30, 30, 'refund-owed']);
  });

  it.skipIf(!available)('given back whole at the payment service in the same seconds: never more than was paid, and the books say so', async () => {
    for (const heardFirst of [true, false]) {
      const { key, id, ref } = await trip(FEE);
      await record(id, { afterClaim: () => cancel(key) });
      const theirs = giveThere(ref, '80.00', 'owner')!;
      const webhook = () => refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: theirs, occurredAt: Date.now() });
      if (heardFirst) await webhook();
      await jobs(true);
      if (!heardFirst) await webhook();
      await jobs();
      await sweep();
      await jobs();
      expect([heardFirst, given(ref), given(ref, 'adminium')]).toEqual([heardFirst, 80, 0]);
      expect([heardFirst, await flagged(id)]).toEqual([heardFirst, null]);
      expect((await refunds(id)).filter((one) => one.endsWith('succeeded'))).toEqual(['provider 80.00 succeeded']);
    }
  });

  it.skipIf(!available)('a part given back at the payment service in the same seconds, and heard of: only the rest is sent, or a person looks where the app works out the sum', async () => {
    const { key, id, ref } = await trip(FEE);
    await record(id, { afterClaim: () => cancel(key) });
    const theirs = giveThere(ref, '30.00', 'owner')!;
    await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: theirs, occurredAt: Date.now() });
    await jobs(true);
    // Whether the sum the app says now has the 30.00 taken off already is the app's own business.
    expect([given(ref), await flagged(id)]).toEqual(whole ? [80, null] : [30, expect.objectContaining({ code: 'refund-owed', owed: less ? '35.00' : '50.00', look: true })]);
    expect(await noteOf(key)).toBeNull();
  });

  it.runIf(available && less)('all that is due given back at the payment service in the same seconds, and heard of: the app says 0 is due now, and nothing is marked', async () => {
    const { key, id, ref } = await trip(FEE);
    await record(id, { afterClaim: () => cancel(key) });
    await refundEvent(deps, { provider: 'fakepay', mode: 'live', refundRef: giveThere(ref, back, 'owner')!, occurredAt: Date.now() });
    await jobs(true);
    expect([given(ref), await flagged(id), await noteOf(key)]).toEqual([Number(back), null, null]);
  });

  it.skipIf(!available)('one payment is on record, a second still being written down: each goes back, or a person is told of it', async () => {
    const { key, id, ref } = await trip(FEE, '100.00');
    await record(id);
    const second = await pay(key, '20.00');
    await attempts().move(second.id, 'recording', {});
    await cancel(key);
    await jobs();
    await record(second.id);
    await jobs();
    const flag = (await flagged(second.id)) as { code: string; owed?: string } | null;
    // Everything: both by themselves. A sum: what the app worked out before is given, and the rest is a person's.
    expect([given(ref) + given(second.ref), flag?.code ?? null, flag?.owed ?? null]).toEqual(whole ? [100, null, null] : [65, 'refund-owed', '20.00']);
    expect(await noteOf(key)).toBeNull();
  });

  it.runIf(available && !whole)('the same, and the server stopped before it looked: the watch tells a person of the second', async () => {
    const { key, id, ref } = await trip(FEE, '100.00');
    await record(id);
    const second = await pay(key, '20.00');
    await attempts().move(second.id, 'recording', {});
    await cancel(key);
    await jobs();
    await record(second.id, {}, true);
    clock = Date.now() + 2 * 60_000;
    await pickUpRefundNotes(deps);
    await jobs();
    expect([given(ref), given(second.ref), await flagged(second.id)]).toEqual([65, 0, expect.objectContaining({ code: 'refund-owed', owed: '20.00' })]);
    expect((await flagged(id))?.code ?? null).toBeNull();
  });

  it.runIf(available && !whole)('two payments of the same sum, the second written down after the first went back: a person is told of it', async () => {
    for (const stops of [false, true]) {
      const { key, id, ref } = await trip('0.00', '100.00', '50.00');
      await record(id);
      const second = await pay(key, '50.00');
      await attempts().move(second.id, 'recording', {});
      await cancel(key);
      await jobs();
      expect([given(ref), await flagged(id)]).toEqual([50, null]);
      await record(second.id, {}, stops);
      if (stops) {
        clock = Date.now() + 2 * 60_000;
        await pickUpRefundNotes(deps);
      }
      await jobs(true);
      expect([stops, given(ref), given(second.ref), await flagged(id), await noteOf(key)]).toEqual([stops, 50, 0, null, null]);
      expect(await flagged(second.id)).toMatchObject({ code: 'refund-owed', owed: '50.00' });
      clock = null;
    }
  });

  it.runIf(available && !whole)('paid in part by hand, and online the rest, which was still being written down: a person is told both parts', async () => {
    const { key, id, ref } = await trip('15.00', '80.00', '30.00');
    n += 1;
    await w.create('trip_payments', { id: 5000 + n, trip_id: key, amount: '50.00', method: 'transfer' });
    await attempts().move(id, 'recording', {});
    await cancel(key);
    await jobs();
    expect((await noteOf(key))?.amount).toMatch(/^35(\.0+)?$/);
    await record(id);
    await jobs(true);
    await sweep();
    await jobs();
    expect([given(ref), await noteOf(key)]).toEqual([0, null]);
    expect(await flagged(id)).toMatchObject({ code: 'refund-owed', owed: '30.00', byHand: '35.00' });
  });
});

describe.each(LEGS)('the same on a whole server — %s', (dialect, available) => {
  let s: WholeServer;
  let own: MetaHandle;
  beforeAll(async () => {
    if (!available) return;
    own = await META_ENGINES.find((one) => one.name === dialect)!.make();
    s = await wholeServer(dialect, trips('column', true, false, true), { meta: own.meta });
    await switchOn(s.meta);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await s.close();
    await own.destroy();
  });

  it.skipIf(!available)('its own jobs find the cancellation and ask for the refund', async () => {
    const table = (ref: string) => (dialect === 'mysql' ? `\`trips_${ref}\`` : `"trips_${ref}"`);
    await s.rows(`insert into ${table('trips')} (id, number, total, balance, paid, fee, status, to_return) values (7, 'T-7', 80, 80, 0, 0, 'booked', 0)`);
    const attempts = paymentAttemptsRepo(s.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: s.connectionId, tableName: s.t('trips'), rowKey: '7' }, payableLabel: 'T-7', amount: '80.00', currency: 'EUR', linkId: null, nonce: 'while-whole-server'.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: 'cs_7' });
    await attempts.move(made.id, 'succeeded', { takenAmount: '80.00', takenCurrency: 'EUR', paymentRef: 'pi_7', paidWith: { method: 'card', label: 'Visa', delayed: false } });
    expect((await s.change('owner', 'trips', 7, { status: 'cancelled' })).statusCode).toBe(200);
    const note = () => refundNotesRepo(s.meta).of({ connectionId: s.connectionId, tableName: s.t('trips'), rowKey: '7' });
    await vi.waitFor(async () => expect((await note())?.waitsFor).toEqual([made.id]), { timeout: 5000 });
    await jobsRepo(s.meta).enqueue({ kind: 'payments.record', payload: { attemptId: made.id } });
    await s.jobs({ except: ['payments.auto-refund'] });
    const asked = (await s.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', 'payments.auto-refund').execute()).map((one) => (typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload) as Doc);
    expect([(await attempts.byId(made.id))!.state, asked, await note()]).toEqual(['recorded', [expect.objectContaining({ attemptId: made.id })], null]);
    expect(asked[0]).not.toHaveProperty('late');
  });
});
