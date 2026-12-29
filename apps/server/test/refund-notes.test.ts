// SPDX-License-Identifier: MIT
/**
 * A MOVE THAT GIVES MONEY BACK IS WRITTEN DOWN IN ITS OWN SAVE, so a server
 * that stops between the save and its refund leaves the refund to be found:
 * given once, never for a save that was rolled back, and a person's where
 * nobody can tell. Under both refund models, everything given back and a sum
 * the app works out, on three databases. A server that stops is one whose
 * next step never runs.
 */
import { type RefundState } from '@adminium/add-on-contracts';
import { notificationsRepo, paymentAttemptsRepo, refundNotesRepo, refundsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import { DefaultQueryExecutor } from 'kysely';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { nothingInSave } from '../src/crud/in-save.js';
import type { Row } from '../src/crud/mask.js';
import type { WriteContext } from '../src/crud/write-service.js';
import { createPayableSources } from '../src/payments/payables.js';
import { actOnMove, createRefundMoveWatch, giveAutoRefund, registerAutoRefundHandler } from '../src/payments/refund-moves.js';
import { eachOnItsOwn, pickUpRefundNotes } from '../src/payments/refund-notes-sweep.js';
import { requestRefund, type RefundDeps } from '../src/payments/refunds.js';
import { heardRefundFailed, registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { trips, type Doc } from './trips.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

const CASES = LEGS.flatMap(([dialect, available]) =>
  (['rows', 'column'] as const).flatMap((model) => ([true, false] as const).map((whole) => [dialect, model, whole ? 'everything' : 'a sum', whole, available] as const)),
);

describe.each(CASES)('the note of a refund — %s, the %s model, %s goes back', (_dialect, model, _what, whole, available) => {
  const dialect = _dialect;
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let deps: RefundDeps;
  let own: MetaHandle;
  let manager: string;
  /** The payment service's own dashboard: what was given back there, by payment, and whether it can say what it gave at all. */
  const byItsOwner = new Map<string, number>();
  let says = true;
  /** It can say, and does not answer now. */
  let silent = false;
  let sent: { paymentRef: string; amount: string }[];
  let clock: number | null = null;
  const queued: { kind: string; payload: Doc }[] = [];
  const seen = new Set<string>();
  let n = 0;
  const notes = () => refundNotesRepo(h.meta);
  const customer: WriteContext = { origin: 'public', hops: 0, actor: { kind: 'public', id: null, label: 'A customer' } as never, request: null };

  beforeAll(async () => {
    if (!available) return;
    // Adminium's own store beside it: on the same engine for one model, on SQLite for the other.
    own = await META_ENGINES.find((one) => one.name === (model === 'column' ? dialect : 'sqlite'))!.make();
    h = await installInvoicing(dialect, trips(model, whole), undefined, {}, { meta: own.meta });
    w = await writerFor(h);
    const person = await usersRepo(h.meta).create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
    await rolesRepo(h.meta).assignToUser(person.id, ((await rolesRepo(h.meta).findBySlug('super-admin')) ?? (await rolesRepo(h.meta).create({ slug: 'super-admin', name: 'Super admin' }))).id);
    manager = person.id;
    sent = [];
    const provider = {
      refund: async (input: { paymentRef: string; amount: string; currency: string }) => {
        sent.push({ paymentRef: input.paymentRef, amount: input.amount });
        return { ok: true, ref: `re_${String(sent.length)}_${input.paymentRef}`, paymentRef: input.paymentRef, status: 'succeeded', amount: input.amount, currency: input.currency, failureMessage: null } as RefundState;
      },
      refundedOf: async (paymentRef: string) =>
        silent ? { ok: false, code: 'UNAVAILABLE', message: 'away', retryable: true } : says ? { ok: true, paymentRef, amount: (sent.filter((one) => one.paymentRef === paymentRef).reduce((sum, one) => sum + Number(one.amount), 0) + (byItsOwner.get(paymentRef) ?? 0)).toFixed(2), currency: 'EUR' } : { ok: false, code: 'UNKNOWN', message: 'not just now' },
    };
    deps = {
      meta: h.meta,
      sources: createPayableSources({ meta: h.meta, manager: h.manager }),
      providerFor: async () => ({ ok: true, provider }) as never,
      enqueue: async (job) => void queued.push(job as never),
      notices: { meta: h.meta },
      now: () => clock ?? Date.now(),
      onMoneyMoved: async (attempt, failing) => (failing === undefined ? undefined : heardRefundFailed(attempt, failing)),
    };
  }, 180_000);
  afterEach(() => {
    clock = null;
    says = true;
    silent = false;
    queued.splice(0);
  });
  afterAll(async () => {
    if (!available) return;
    await h.close();
    await own.destroy();
  });

  const byId = async (one: string) => (await paymentAttemptsRepo(h.meta).byId(one))!;
  const noteOf = async (key: number) => notes().of({ connectionId: h.connectionId, tableName: w.targetOf('trips').table.id, rowKey: String(key) });
  const statusOf = async (key: number) => (await h.rows(`select status from ${h.real('trips')} where id = ${String(key)}`))[0]?.['status'] ?? 'gone';
  /** A trip, paid online by these sums, the oldest first, and by others outside. What goes back of it: all of it, or all but the fee. */
  const trip = async (online: readonly string[], fee = '0.00', outside: readonly string[] = [], state: 'recorded' | 'recording' = 'recorded'): Promise<{ key: number; ids: string[] }> => {
    n += 1;
    const [key, attempts, ids] = [700 + n, paymentAttemptsRepo(h.meta), [] as string[]];
    const all = [...online, ...outside].reduce((sum, one) => sum + Number(one), 0);
    await h.rows(`insert into ${h.real('trips')} (id, number, total, balance, paid, fee, status, to_return) values (${String(key)}, 'T-${String(key)}', ${String(all)}, 0, ${String(all)}, ${fee}, 'booked', 0)`);
    for (const [nth, amount] of online.entries()) {
      const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: w.targetOf('trips').table.id, rowKey: String(key) }, payableLabel: `T-${String(key)}`, amount, currency: 'EUR', linkId: null, nonce: `note-${model}-${dialect}-${String(n)}-${String(nth)}`.padEnd(22, 'x'), createdBy: null }))!;
      await attempts.move(made.id, 'open', { providerRef: `cs_${made.id}` });
      await attempts.move(made.id, 'succeeded', { takenAmount: amount, takenCurrency: 'EUR', paymentRef: `pi_${String(n)}_${String(nth)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
      await attempts.move(made.id, 'recording', {});
      if (state === 'recorded') await attempts.move(made.id, 'recorded', { recordedKey: `row:${w.targetOf('trip_payments').table.id}:${String(key * 10 + nth)}`, recordedAt: Date.now() });
      await h.meta.db.updateTable('adminium_payment_attempts').set({ createdAt: Date.now() - 100_000 + nth * 1000 } as never).where('id', '=', made.id).execute();
      await h.rows(`insert into ${h.real('trip_payments')} (id, trip_id, amount, method, payment_ref) values (${String(key * 10 + nth)}, ${String(key)}, ${amount}, 'online', '${made.id}')`);
      ids.push(made.id);
    }
    for (const [nth, amount] of outside.entries()) await h.rows(`insert into ${h.real('trip_payments')} (id, trip_id, amount, method) values (${String(key * 10 + 5 + nth)}, ${String(key)}, ${amount}, 'transfer')`);
    return { key, ids };
  };
  /** The trip is moved by a real save. `heard`: whether the step after the save runs, or the server stopped before it. */
  const move = async (key: number, to = 'cancelled', how: { heard?: boolean; by?: WriteContext; mode?: 'dry'; db?: unknown } = {}): Promise<void> => {
    const failed: unknown[] = [];
    const watch = createRefundMoveWatch({ ...deps, warn: (fields) => void failed.push(fields['err']) });
    const target = { ...w.targetOf('trips'), ...(how.db === undefined ? {} : { db: how.db as never }) };
    const context = how.by ?? customer;
    const before = (await target.db.selectFrom(target.table.id as never).selectAll().where('id' as never, '=', key as never).executeTakeFirst()) as Row;
    await w.writes.update({
      target,
      pk: { id: key },
      values: { status: to },
      before,
      context,
      ...(how.mode === undefined ? {} : { mode: how.mode }),
      announce: async (outcome) => {
        if (how.heard === false) return;
        await watch.onRecordEvent({ connectionId: h.connectionId, table: target.table, action: 'update', before, after: outcome.after, origin: context.origin, request: context.request } as never);
      },
    });
    expect(failed).toEqual([]);
  };
  const stoppedCancel = (key: number, by?: WriteContext) => move(key, 'cancelled', { heard: false, ...(by === undefined ? {} : { by }) });
  const sweep = (more: Partial<RefundDeps> = {}) => pickUpRefundNotes({ ...deps, ...more }, { atStart: true });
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
  const told = async (key: number) => (await notificationsRepo(h.meta).listForUser(manager, { limit: 500 })).filter((one) => String(one.kind).startsWith('payments.needs') && new RegExp(`T-${String(key)}\\b`).test(String(one.body))).map((one) => String(one.body));
  const flagged = async (one: string) => attemptFlag(await byId(one));
  /** What is asked of the provider, by the payment's own reference. */
  const asked = async (one: string) => sent.filter((each) => each.paymentRef === refOf[one]).map((each) => each.amount);
  const refOf: Record<string, string> = {};
  const known = async (ids: readonly string[]) => {
    for (const one of ids) refOf[one] = (await byId(one)).paymentRef!;
  };

  it.skipIf(!available)('is there as the row is written, and gone once the refund is asked for', async () => {
    const { key, ids } = await trip(['200.00'], '0.00');
    await known(ids);
    await move(key);
    expect(await noteOf(key)).toBeNull();
    await jobs();
    expect([await asked(ids[0]!), await refunds(ids[0]!)]).toEqual([['200.00'], ['auto 200.00 succeeded']]);
    expect(await sweep()).toEqual({ asked: 0, person: 0, back: 0, waits: 0 });
  });

  it.skipIf(!available)('given back in part by the owner at the service before the cancellation, and nobody here heard: the service is asked first', async () => {
    const { key, ids } = await trip(['60.00'], whole ? '0.00' : '10.00');
    await known(ids);
    byItsOwner.set(refOf[ids[0]!]!, 30);
    await move(key);
    await jobs();
    // All that was paid goes back: that is the rest. A sum the app worked out may hold the 30.00 or not: a person looks.
    expect([await asked(ids[0]!), (await flagged(ids[0]!))?.code ?? null]).toEqual(whole ? [['30.00'], null] : [[], 'refund-owed']);
  });

  it.skipIf(!available)('the service does not say now what it gave back: nothing is sent, it is asked again, and later a person looks', async () => {
    const run = async (id: string, since: number) => giveAutoRefund(deps, id, false, null, { since });
    const { ids } = await trip(['60.00']);
    await known(ids);
    silent = true;
    const since = Date.now();
    await expect(run(ids[0]!, since)).rejects.toThrow('does not say now');
    expect([await asked(ids[0]!), await flagged(ids[0]!)]).toEqual([[], null]);
    silent = false;
    expect(await run(ids[0]!, since)).toBe('refunded');
    expect(await asked(ids[0]!)).toEqual(['60.00']);

    const second = await trip(['70.00']);
    await known(second.ids);
    silent = true;
    clock = Date.now() + 11 * 60_000;
    expect(await run(second.ids[0]!, since)).toBe('refused');
    expect([await asked(second.ids[0]!), (await flagged(second.ids[0]!))?.code]).toEqual([[], 'refund-owed']);
  });

  it.skipIf(!available)('stopped right after the save: the next start gives the money back, once, however often it looks', async () => {
    const { key, ids } = await trip(['100.00', '30.00']);
    await known(ids);
    await stoppedCancel(key);
    expect(await noteOf(key)).toMatchObject({ fromState: 'booked', toState: 'cancelled', verdict: 'refund' });
    expect(queued).toEqual([]);
    // Young, it is left to the server that wrote it; as a server starts, it is not.
    expect(await pickUpRefundNotes(deps)).toMatchObject({ asked: 0 });
    expect(await sweep()).toEqual({ asked: 1, person: 0, back: 0, waits: 0 });
    expect(await noteOf(key)).toBeNull();
    await jobs();
    expect(await sweep()).toMatchObject({ asked: 0 });
    await jobs();
    expect(await Promise.all(ids.map(asked))).toEqual([['100.00'], ['30.00']]);
    expect(await Promise.all(ids.map(flagged))).toEqual([null, null]);
  });

  it.skipIf(!available)('stopped again after the refund was asked for, before the note was gone: given once', async () => {
    const { key, ids } = await trip(['80.00']);
    await known(ids);
    await stoppedCancel(key);
    const note = (await noteOf(key))!;
    for (let again = 0; again < 3; again += 1) {
      expect(await sweep()).toMatchObject({ asked: 1 });
      if (again !== 1) await jobs();
      // The step that takes the note away was lost: it lies there as before.
      await h.meta.db.insertInto('adminium_refund_notes').values({ ...note, waitsFor: null }).execute();
    }
    await sweep();
    await jobs();
    expect(await asked(ids[0]!)).toEqual(['80.00']);
    expect([await flagged(ids[0]!), await told(key)]).toEqual([null, []]);
  });

  it.skipIf(!available)('two servers look at once: given once, and a mark is told once', async () => {
    const one = await trip(['60.00']);
    const two = await trip(['70.00']);
    await known([...one.ids, ...two.ids]);
    await stoppedCancel(one.key);
    // Nobody who may refund by themselves: a person's.
    await stoppedCancel(two.key, w.desk);
    await Promise.all([sweep(), sweep(), sweep()]);
    await jobs();
    expect([await asked(one.ids[0]!), await asked(two.ids[0]!)]).toEqual([['60.00'], []]);
    expect((await flagged(two.ids[0]!))?.code).toBe('refund-owed');
    expect(await told(two.key)).toHaveLength(1);
    // Seen to by a person, it is not marked again by whoever comes late.
    await paymentAttemptsRepo(h.meta).check(two.ids[0]!, manager, null);
    await sweep();
    expect(await told(two.key)).toHaveLength(1);
  });

  it.skipIf(!available)('a save that is rolled back gives nothing back, and its note is thrown away', async () => {
    const { key, ids } = await trip(['50.00']);
    const { db } = w.targetOf('trips');
    await expect(
      db.transaction().execute(async (tx) => {
        await move(key, 'cancelled', { heard: false, db: tx });
        throw new Error('something after it failed');
      }),
    ).rejects.toThrow('something after it failed');
    expect([await statusOf(key), (await noteOf(key))?.toState]).toEqual(['booked', 'cancelled']);
    expect(await sweep()).toEqual({ asked: 0, person: 0, back: 1, waits: 0 });
    await jobs();
    expect([await noteOf(key), await refunds(ids[0]!), await flagged(ids[0]!), await told(key)]).toEqual([null, [], null, []]);
  });

  it.skipIf(!available)('one lying there from a save rolled back goes as the record moves on otherwise', async () => {
    const { key } = await trip(['50.00']);
    const { db } = w.targetOf('trips');
    await db.transaction().execute(async (tx) => {
      await move(key, 'cancelled', { heard: false, db: tx });
      throw new Error('back');
    }).catch(() => undefined);
    await move(key, 'held');
    expect(await noteOf(key)).toBeNull();
    // From there a cancellation is none that gives money back.
    await move(key, 'cancelled');
    expect(await sweep()).toEqual({ asked: 0, person: 0, back: 0, waits: 0 });
    expect(queued).toEqual([]);
  });

  it.skipIf(!available)('a quote of the move writes nothing down', async () => {
    const { key } = await trip(['50.00']);
    await move(key, 'cancelled', { mode: 'dry', heard: false }).catch(() => undefined);
    expect([await statusOf(key), await noteOf(key)]).toEqual(['booked', null]);
  });

  it.skipIf(!available)('it cannot be written: the move is refused, to be made again, and nothing changed', async () => {
    const { key, ids } = await trip(['50.00']);
    // The step that writes it fails, as a store that is away does.
    const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };
    const real = base.executeQuery;
    base.executeQuery = function (this: unknown, ...args: unknown[]) {
      if (/^insert into .adminium_refund_notes/i.test((args[0] as { sql: string }).sql)) return Promise.reject(new Error('the store is away'));
      return real.apply(this, args);
    };
    try {
      await expect(move(key)).rejects.toMatchObject({ statusCode: 409, code: 'WRITE_CONFLICT', details: { retry: true } });
    } finally {
      base.executeQuery = real;
    }
    expect([await statusOf(key), await noteOf(key), queued.length]).toEqual(['booked', null, 0]);
    await move(key);
    await jobs();
    expect(await refunds(ids[0]!)).toEqual(['auto 50.00 succeeded']);
  });

  it.skipIf(!available)('the record is gone, or reads otherwise: nothing is sent, and a person is told to look', async () => {
    for (const change of [`delete from TRIPS where id = KEY`, `update TRIPS set status = 'held' where id = KEY`]) {
      const { key, ids } = await trip(['45.00']);
      await stoppedCancel(key);
      if (change.startsWith('delete')) {
        await h.rows(`delete from ${h.real('trip_payments')} where trip_id = ${String(key)}`);
      }
      await h.rows(change.replace('TRIPS', h.real('trips')).replace('KEY', String(key)));
      expect(await sweep()).toEqual({ asked: 0, person: 1, back: 0, waits: 0 });
      await jobs();
      expect(await refunds(ids[0]!)).toEqual([]);
      expect(await flagged(ids[0]!)).toMatchObject({ code: 'refund-owed', look: true });
      expect(await told(key)).toEqual([expect.stringMatching(/^T-\d+ was cancelled, and has changed since or is gone\. €45\.00 of it was paid online, and nothing was sent back\. Look whether it is still owed/)]);
      expect(await noteOf(key)).toBeNull();
    }
  });

  it.skipIf(!available)('a note an hour old, or put back from a backup, starts nothing by itself: it is owed, for a person', async () => {
    const old = await trip(['35.00']);
    await stoppedCancel(old.key);
    clock = Date.now() + 61 * 60_000;
    expect(await sweep()).toMatchObject({ asked: 0, person: 1 });
    await jobs();
    clock = null;
    const restored = await trip(['36.00']);
    await stoppedCancel(restored.key);
    await h.meta.db.updateTable('adminium_refund_notes').set({ verdict: 'owed' }).execute();
    expect(await sweep()).toMatchObject({ asked: 0, person: 1 });
    await jobs();
    for (const { key, ids } of [old, restored]) {
      expect(await refunds(ids[0]!)).toEqual([]);
      expect((await flagged(ids[0]!))?.code).toBe('refund-owed');
      expect(await told(key)).toHaveLength(1);
    }
  });

  it.skipIf(!available)('settled by hand meanwhile: nothing is sent, and nothing is owed', async () => {
    const { key, ids } = await trip(['90.00']);
    await stoppedCancel(key);
    if (model === 'column') {
      expect(await requestRefund(deps, { attemptId: ids[0]!, amount: '90.00', reason: 'requested_by_customer', note: null, key: `by-hand-${ids[0]!}`, requestedBy: manager })).toMatchObject({ ok: true });
    } else {
      // The app's own refund row, by a person, and its money sent.
      const [row, attempt] = [String(1000 * key), await byId(ids[0]!)];
      await h.rows(`insert into ${h.real('trip_refunds')} (id, payment_id, amount, method, refund_state) values (${row}, ${String(key * 10)}, 90, 'online', 'refunded')`);
      const { refund } = await refundsRepo(h.meta).create({ attemptId: attempt.id, paymentId: null, provider: 'fakepay', mode: 'live', paymentRef: attempt.paymentRef!, amount: '90.00', currency: 'EUR', reason: 'requested_by_customer', note: null, idempotencyKey: `by-hand-${attempt.id}`, source: 'app', appRow: { connectionId: h.connectionId, table: w.targetOf('trip_refunds').table.id, rowKey: row }, requestedBy: manager } as never);
      await h.meta.db.updateTable('adminium_refunds').set({ state: 'succeeded', appliedAt: Date.now() } as never).where('id', '=', refund.id).execute();
      await h.meta.db.updateTable('adminium_payment_attempts').set({ refundCommitted: '90.00' } as never).where('id', '=', attempt.id).execute();
    }
    await sweep();
    clock = Date.now() + 61 * 60_000;
    await sweep();
    clock = null;
    await jobs();
    expect(await refunds(ids[0]!)).toEqual([expect.stringMatching(/90\.00 succeeded$/)]);
    expect([await flagged(ids[0]!), await told(key)]).toEqual([null, []]);
  });

  it.skipIf(!available)('a payment still being written down as its record is cancelled is waited for, then given back', async () => {
    const { key, ids } = await trip(['25.00'], '0.00', [], 'recording');
    await known(ids);
    await move(key);
    expect((await noteOf(key))?.verdict).toBe('refund');
    expect(await sweep()).toEqual({ asked: 0, person: 0, back: 0, waits: 1 });
    await paymentAttemptsRepo(h.meta).move(ids[0]!, 'recorded', { recordedKey: `row:${w.targetOf('trip_payments').table.id}:${String(key * 10)}`, recordedAt: Date.now() });
    expect(await sweep()).toMatchObject({ asked: 1, waits: 0 });
    await jobs();
    expect(await asked(ids[0]!)).toEqual(['25.00']);
  });

  it.runIf(available && !whole)('the sum is the move’s: worked out anew since, a person looks', async () => {
    const { key, ids } = await trip(['200.00'], '160.00');
    await stoppedCancel(key);
    expect((await noteOf(key))?.amount).toMatch(/^40(\.0+)?$/);
    await h.rows(`update ${h.real('trips')} set to_return = 15 where id = ${String(key)}`);
    expect(await sweep()).toMatchObject({ asked: 0, person: 1 });
    await jobs();
    expect(await refunds(ids[0]!)).toEqual([]);
    expect(await flagged(ids[0]!)).toMatchObject({ code: 'refund-owed', owed: '40.00', look: true });
  });

  it.runIf(available && !whole)('what was not paid online is a person’s, told once though the note came back', async () => {
    const { key, ids } = await trip(['100.00'], '0.00', ['50.00']);
    await known(ids);
    await stoppedCancel(key);
    const note = (await noteOf(key))!;
    await sweep();
    await jobs();
    expect(await asked(ids[0]!)).toEqual(['100.00']);
    expect(await flagged(ids[0]!)).toMatchObject({ byHand: '50.00' });
    // Lost before the mark was made, the note is there still, and the refund given by now.
    await h.meta.db.insertInto('adminium_refund_notes').values({ ...note, waitsFor: null }).execute();
    await sweep();
    await jobs();
    expect(await asked(ids[0]!)).toEqual(['100.00']);
    expect(await flagged(ids[0]!)).toMatchObject({ byHand: '50.00' });
    expect(await told(key)).toHaveLength(1);
  });

  it.skipIf(!available)('a move that gives nothing back asks the databases at most one small question more', async () => {
    const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };
    const real = base.executeQuery;
    const count = async (run: () => Promise<unknown>): Promise<number> => {
      let made = 0;
      base.executeQuery = function (this: unknown, ...args: unknown[]) {
        made += 1;
        return real.apply(this, args);
      };
      try {
        await run();
      } finally {
        base.executeQuery = real;
      }
      return made;
    };
    const plain = await writerFor(h, undefined, { refundNote: undefined });
    const ours = w;
    // Never paid; paid, and all of it kept as the fee; a move that is none of the app's; and a change that is no move.
    // One small statement more for what a save that was never kept may have left, and only where such a move starts and something was paid online.
    const cases: [() => Promise<{ key: number }>, string, number][] = [[() => trip([]), 'cancelled', 0], ...(whole ? [] : [[() => trip(['70.00'], '70.00'), 'cancelled', 1] as [() => Promise<{ key: number }>, string, number]]), [() => trip(['20.00']), 'held', 1], [() => trip(['20.00']), 'booked', 0]];
    for (const [make, to, more] of cases) {
      const [without, withIt] = [await make(), await make()];
      w = plain;
      const before = await count(() => move(without.key, to));
      w = ours;
      expect(await count(() => move(withIt.key, to)), to).toBeLessThanOrEqual(before + more);
      expect(await noteOf(withIt.key)).toBeNull();
      queued.splice(0);
    }
  });

  it.skipIf(!available)('what this server did not see saved is found by its note', async () => {
    const { key, ids } = await trip(['55.00']);
    await known(ids);
    await stoppedCancel(key);
    const note = (await noteOf(key))!;
    const row = (await h.rows(`select * from ${h.real('trips')} where id = ${String(key)}`))[0]!;
    // A record read as moved by another server: its note goes with the refund it asks for.
    const other = await writerFor(h);
    const profile = (await (await import('@adminium/meta')).payableProfilesRepo(h.meta).list(h.connectionId)).find((one) => one.tableName === other.targetOf('trips').table.id)!;
    const act = () => actOnMove(deps, { connectionId: h.connectionId, tableId: note.tableName, profile, ref: { kind: 'profile', connectionId: h.connectionId, tableName: note.tableName, rowKey: String(key) }, online: [], to: 'cancelled', asks: true, at: note.movedAt, keyColumn: 'id', row, note });
    expect(await act()).toBe('done');
    expect(await noteOf(key)).toBeNull();
    // Taken by one, it is nothing to the next.
    expect(await act()).toBe('done');
    expect(nothingInSave({ id: key })).toBeUndefined();
  });

  it.skipIf(!available)('a person’s own move at the desk is theirs to settle, and is not in the note as given by itself', async () => {
    const { key, ids } = await trip(['15.00']);
    const request = { user: { id: 'usr_kim' }, can: async () => false } as unknown as FastifyRequest;
    await move(key, 'cancelled', { by: { ...w.desk, request } });
    expect([await noteOf(key), (await flagged(ids[0]!))?.code]).toEqual([null, 'refund-owed']);
  });

  /** Another server on the same two databases: a store of its own, so nothing this process remembers. */
  const otherServer = async () => {
    const db = h.meta.db.withPlugin({ transformQuery: (args) => args.node, transformResult: async (args) => args.result });
    return writerFor({ ...h, meta: { ...h.meta, db } } as InvoicingHarness);
  };
  const rolledBack = (key: number) =>
    w.targetOf('trips').db.transaction().execute(async (tx) => {
      await move(key, 'cancelled', { heard: false, db: tx });
      throw new Error('back');
    }).catch(() => undefined);
  /** A move made by the other server, its own step after the save run too. */
  const moveThere = async (key: number, to: string): Promise<void> => {
    const ours = w;
    const mine = deps;
    w = await otherServer();
    deps = { ...mine, meta: { ...h.meta, db: h.meta.db.withPlugin({ transformQuery: (args) => args.node, transformResult: async (args) => args.result }) } };
    try {
      await move(key, to);
    } finally {
      w = ours;
      deps = mine;
    }
  };

  it.skipIf(!available)('two servers: a cancellation rolled back on one, the record cancelled on the other in a way that gives nothing back: nothing is sent', async () => {
    const { key, ids } = await trip(['50.00']);
    await rolledBack(key);
    expect(await statusOf(key)).toBe('booked');
    await moveThere(key, 'held');
    // From there the app gives nothing back.
    await moveThere(key, 'cancelled');
    expect(queued).toEqual([]);
    clock = Date.now() + 2 * 60_000;
    const seenTo = await pickUpRefundNotes(deps);
    clock = null;
    await jobs();
    expect([await refunds(ids[0]!), (await flagged(ids[0]!))?.code ?? null, seenTo]).toEqual([[], null, { asked: 0, person: 0, back: 0, waits: 0 }]);
  });

  it.skipIf(!available)('one server: the same gives nothing back', async () => {
    const { key, ids } = await trip(['50.00']);
    await rolledBack(key);
    await move(key, 'held');
    await move(key, 'cancelled');
    clock = Date.now() + 2 * 60_000;
    await pickUpRefundNotes(deps);
    clock = null;
    await jobs();
    expect([await refunds(ids[0]!), await flagged(ids[0]!)]).toEqual([[], null]);
  });

  it.skipIf(!available)('two servers: a cancellation rolled back on one, the record moved on by the other: nobody is told it was cancelled', async () => {
    const { key, ids } = await trip(['50.00']);
    await rolledBack(key);
    await moveThere(key, 'held');
    await sweep();
    expect([await flagged(ids[0]!), await told(key)]).toEqual([null, []]);
  });

  it.skipIf(!available)('one payment that cannot be written down keeps none of the others back, and is told of after an hour', async () => {
    const { key, ids } = await trip(['40.00', '10.00']);
    await known(ids);
    // The second was taken, and its row is refused by a fault each time it is tried.
    await h.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recording', recordedAt: null, recordedKey: null } as never).where('id', '=', ids[1]!).execute();
    await move(key);
    await jobs();
    clock = Date.now() + 25 * 60 * 60_000;
    const seenTo = await sweep();
    clock = null;
    await jobs();
    expect([await asked(ids[0]!), seenTo.waits]).toEqual([['40.00'], 1]);
    // Told once, however often it is looked for.
    clock = Date.now() + 26 * 60 * 60_000;
    await sweep();
    expect(await told(key)).toEqual([expect.stringContaining('10.00')]);
    // Written down after all, it is marked for a person, and the first is not asked for again.
    await paymentAttemptsRepo(h.meta).move(ids[1]!, 'recorded', { recordedKey: `row:${w.targetOf('trip_payments').table.id}:${String(key * 10 + 1)}`, recordedAt: clock });
    expect(await sweep()).toMatchObject({ waits: 0, asked: 0 });
    await jobs();
    clock = null;
    expect([await asked(ids[0]!), await asked(ids[1]!), await flagged(ids[1]!), await noteOf(key)]).toEqual([['40.00'], [], expect.objectContaining({ code: 'refund-owed', ...(whole ? {} : { owed: '10.00' }) }), null]);
  });

  it.skipIf(!available)('a note from a clock that ran ahead is a person’s at once, and nothing is sent by itself later', async () => {
    const { key, ids } = await trip(['50.00']);
    await known(ids);
    await stoppedCancel(key);
    // Written by a server whose clock ran a day ahead, and was put right as it started again.
    await h.meta.db.updateTable('adminium_refund_notes').set({ movedAt: Date.now() + 24 * 60 * 60_000 }).execute();
    const atStart = await sweep();
    clock = Date.now() + 24 * 60 * 60_000 + 2 * 60_000;
    const later = await pickUpRefundNotes(deps);
    await jobs();
    clock = null;
    expect([atStart.asked + atStart.person > 0 ? 'seen to at once' : 'not looked at', later.asked, await asked(ids[0]!), (await flagged(ids[0]!))?.code]).toEqual(['seen to at once', 0, [], 'refund-owed']);
  });

  it.skipIf(!available)('a store put back after five weeks: the managers are told of what is owed', async () => {
    const { key, ids } = await trip(['50.00']);
    await stoppedCancel(key);
    clock = Date.now() + 35 * 24 * 60 * 60_000;
    expect(await sweep()).toMatchObject({ person: 1 });
    clock = null;
    expect((await flagged(ids[0]!))?.code).toBe('refund-owed');
    expect(await told(key)).toHaveLength(1);
  });

  it.runIf(available && !whole)('looks at once: what was not paid online is marked for a person all the same', async () => {
    for (let round = 0; round < 6; round += 1) {
      const { key, ids } = await trip(['100.00'], '0.00', ['50.00']);
      await stoppedCancel(key);
      await Promise.all([sweep(), sweep(), sweep()]);
      await jobs();
      expect([round, await flagged(ids[0]!)]).toEqual([round, expect.objectContaining({ byHand: '50.00' })]);
    }
  });

  it.skipIf(!available)('cancelled, given back, booked and paid anew, cancelled again and stopped: only the new payment goes back', async () => {
    const { key, ids } = await trip(['50.00']);
    await known(ids);
    await move(key);
    await jobs();
    expect(await asked(ids[0]!)).toEqual(['50.00']);
    await move(key, 'booked', { by: w.desk });
    await stoppedCancel(key);
    await sweep();
    await jobs();
    expect(await asked(ids[0]!)).toEqual(['50.00']);
  });

  it.skipIf(!available)('cancelled and stopped, undone, cancelled again and stopped: given once', async () => {
    const { key, ids } = await trip(['50.00']);
    await known(ids);
    await stoppedCancel(key);
    await move(key, 'booked', { by: w.desk });
    expect(await sweep()).toMatchObject({ asked: 0 });
    await stoppedCancel(key);
    await sweep();
    await sweep();
    await jobs();
    expect(await asked(ids[0]!)).toEqual(['50.00']);
  });

  it.skipIf(!available)('the payment add-on is gone by then: nobody can say what it gave, so a person gives it', async () => {
    const { key, ids } = await trip(['50.00']);
    await known(ids);
    await stoppedCancel(key);
    const mine = deps;
    deps = { ...deps, providerFor: async () => ({ ok: false, code: 'NOT_INSTALLED', message: 'gone' }) as never };
    try {
      await sweep();
      await jobs();
    } finally {
      deps = mine;
    }
    expect([await asked(ids[0]!), await refunds(ids[0]!), (await flagged(ids[0]!))?.code]).toEqual([[], [], 'refund-owed']);
  });

  it.skipIf(!available)('given back in the service’s own dashboard before the look, where the service says so: nothing more is sent', async () => {
    const { key, ids } = await trip(['50.00']);
    await known(ids);
    await stoppedCancel(key);
    byItsOwner.set((await byId(ids[0]!)).paymentRef!, 50);
    await sweep();
    await jobs();
    expect(await asked(ids[0]!)).toEqual([]);
  });

  it.runIf(available && !whole)('a part given back in the service’s own dashboard, and the service cannot say so just then: not sent a second time', async () => {
    const { key, ids } = await trip(['100.00'], '70.00');
    await known(ids);
    await stoppedCancel(key);
    // Its owner gave the 30.00 back by hand while the server stood still for four minutes; the service does not answer what it gave.
    clock = Date.now() + 4 * 60_000;
    says = false;
    await sweep();
    await jobs();
    clock = null;
    expect(await asked(ids[0]!), 'sent by itself though nobody can tell').toEqual([]);
  });

  it.skipIf(!available)('found later than an hour: never sent by itself', async () => {
    const { key, ids } = await trip(['50.00']);
    await known(ids);
    await stoppedCancel(key);
    clock = Date.now() + 61 * 60_000;
    await sweep();
    await jobs();
    clock = null;
    expect(await asked(ids[0]!)).toEqual([]);
  });

  it.skipIf(!available)('more notes than one look sees: the next goes on where it stopped', async () => {
    const all = [];
    for (let k = 0; k < 3; k += 1) {
      const one = await trip(['5.00'], '0.00', [], 'recording');
      await stoppedCancel(one.key);
      all.push(one);
    }
    const looks = [];
    for (let k = 0; k < 3; k += 1) looks.push((await pickUpRefundNotes(deps, { atStart: true, most: 1 })).waits);
    expect(looks).toEqual([1, 1, 1]);
    // The first was seen, though none of them has gone: it is recorded now, and found by a look of the next round.
    for (const { key, ids } of all) await paymentAttemptsRepo(h.meta).move(ids[0]!, 'recorded', { recordedKey: `row:${w.targetOf('trip_payments').table.id}:${String(key * 10)}`, recordedAt: Date.now() });
    let given = 0;
    for (let k = 0; k < 5; k += 1) given += (await pickUpRefundNotes(deps, { atStart: true, most: 1 })).asked;
    expect(given).toBe(3);
    await sweep();
    queued.splice(0);
  });

  it('each step of the regular look has its turn, whatever became of the one before', async () => {
    const [ran, warned] = [[] as string[], [] as string[]];
    const step = (name: string, fails: boolean) => [`${name} failed`, async () => (ran.push(name), fails ? Promise.reject(new Error(name)) : undefined)] as const;
    await eachOnItsOwn([step('one', true), step('two', false), step('three', true), step('four', false)], (_fields, message) => void warned.push(message));
    expect([ran, warned]).toEqual([['one', 'two', 'three', 'four'], ['one failed', 'three failed']]);
  });
});
