// SPDX-License-Identifier: MIT
/**
 * A BUYER WITHDRAWS FROM THEIR PURCHASE ONLINE (`payments.payables[].withdraw`),
 * on every engine. Inside the days the purchase allows, Adminium writes the
 * withdrawal row with what the app's own formulas give back and keep, moves
 * the purchase (the course closes), and starts a refund of that amount on its
 * online payment. Refused past the days, where the right was given up (a
 * digital course started at once), on a purchase not paid, and a second time;
 * somebody else's purchase is not there; a browser that names an amount is
 * refused.
 */
import { validateManifest } from '@adminium/manifest';
import { auditRepo, notificationsRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { createPayableSources } from '../src/payments/payables.js';
import { disputeEvent, owedLeft, requestRefund, settleRefund } from '../src/payments/refunds.js';
import { runPaymentWatch } from '../src/payments/watch.js';
import { registerAutoRefundHandler } from '../src/payments/refund-moves.js';
import { heardRefundFailed, registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { refusing } from './gigs.helpers.js';
import { loseRaceAt } from './lose-race.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { withdrawShop } from './withdraw-shop.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.4' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

/** What happens once, after a refund's sum was worked out and before it is held. */
const gap = vi.hoisted(() => ({ once: null as (() => Promise<void>) | null }));
/** The payment service the server itself asks, in place of an installed one. */
const asks = vi.hoisted(() => ({ service: null as (() => Promise<unknown>) | null }));
vi.mock('../src/payments/providers.js', async (original) => {
  const real = await original<typeof import('../src/payments/providers.js')>();
  return { ...real, paymentProviderFor: async (...input: Parameters<typeof real.paymentProviderFor>) => ((await asks.service?.()) as never) ?? real.paymentProviderFor(...input) };
});
vi.mock('../src/payments/refund-moves.js', async (original) => {
  const real = await original<typeof import('../src/payments/refund-moves.js')>();
  return {
    ...real,
    membershipRefund: async (...input: Parameters<typeof real.membershipRefund>) => {
      const run = gap.once;
      gap.once = null;
      await run?.();
      return real.membershipRefund(...input);
    },
  };
});

const DAY = 86_400_000;
type Doc = Record<string, unknown>;
/** A moment as every engine reads it written: UTC, no zone. */
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');


describe.each(LEGS)('a buyer withdraws from their purchase — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let mia: string;
  let purchasesId: string;

  const withdraw = (id: number, payload: Doc = {}) => g.request('POST', `/records/purchases_verified/${String(id)}/withdraw`, { payload, session: mia });
  const reason = (res: { statusCode: number; json: () => unknown }) => `${String(res.statusCode)} ${String((res.json() as { error?: { params?: { reason?: string }; code?: string } }).error?.params?.reason ?? (res.json() as { error?: { code?: string } }).error?.code ?? '')}`;
  const withdrawals = async () => (await h.rows(`select purchase_id, refund, kept, name, email from withdrawals order by purchase_id`)).map((row) => [Number(row['purchase_id']), Number(row['refund']), Number(row['kept']), row['name'], row['email']]);
  const refundJobs = async () =>
    (await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'payments.withdraw-refund').execute()).map((job) => (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { amount: string; attemptId: string });
  const lessons = async (): Promise<string[]> => {
    const res = await g.request('GET', '/records/lessons_verified', { session: mia });
    if (res.statusCode === 403) return [];
    return (res.json() as { data: { title: string }[] }).data.map((row) => row.title).sort();
  };
  /** Another paid purchase of Mia's, of 40.00, given back in full. */
  const more = (id: number) => h.rows(`insert into purchases (id, person_id, course_id, kind, total, balance, status, paid_at, start_now_at, sessions, sessions_had, kept, refund) select ${String(id)}, person_id, course_id, kind, total, balance, 'paid', paid_at, start_now_at, sessions, sessions_had, kept, total from purchases where id = 6`);
  const written = async (id: number) => (await withdrawals()).some((row) => row[0] === id);
  const state = async (id: number) => (await h.rows(`select status from purchases where id = ${String(id)}`))[0]!['status'];
  /** What was asked back on these payments, in all. */
  const asked = async (...attempts: string[]) => (await refundJobs()).filter((job) => attempts.includes(job.attemptId)).map((job) => [attempts.indexOf(job.attemptId), Number(job.amount)]);
  /** The purchase's withdrawal whose move is lost every time: on record, and nothing after it. */
  const leftHalfway = async (id: number) => {
    const restore = loseRaceAt(dialect, /^update \S*purchases/i, 'race', 0, true);
    try {
      expect(reason(await withdraw(id))).toBe('409 PUBLIC_SLOT_BUSY');
    } finally {
      restore();
    }
    expect([await written(id), await state(id)]).toEqual([true, 'paid']);
  };
  /** The look queued for a purchase, run now as the worker runs it. */
  const look = async (id: number, attempt = 1) => {
    const jobs = (await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'payments.withdraw-finish').execute()).map((job) => (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { key: string });
    const payload = jobs.find((job) => job.key === String(id));
    expect(payload, 'a look is queued').toBeDefined();
    const ran = await shop.composed.jobs.registry.get('payments.withdraw-finish')!.run(payload, { jobId: 'look', kind: 'payments.withdraw-finish', attempt, maxAttempts: 20, signal: new AbortController().signal, progress: () => undefined, log: () => undefined });
    return (ran as { outcome: string }).outcome;
  };
  const problem = async (attemptId: string) => (await paymentAttemptsRepo(h.meta).byId(attemptId))!.problem;
  /** An online payment of the purchase, taken by a service and recorded. */
  const paidOnline = async (purchase: number, amount: string, nth = 1) => {
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'stripe', mode: 'live', accountId: null, payable: { kind: 'profile', connectionId: h.connectionId, tableName: purchasesId, rowKey: String(purchase) }, payableLabel: `Purchase ${String(purchase)}`, amount, currency: 'EUR', linkId: null, nonce: `w-${String(purchase)}-${String(nth)}-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
    for (const [to, patch] of [['open', {}], ['succeeded', { paymentRef: `pi_${made.id}`, takenAmount: amount, takenCurrency: 'EUR' }], ['recording', {}], ['recorded', { recordedKey: `row:x:${String(purchase)}-${String(nth)}` }]] as const) await attempts.move(made.id, to, patch);
    return made.id;
  };

  /** Staff's own change of the withdrawal, or of the purchase, as the dashboard logs one. */
  const changedByStaff = async (id: number, of: 'withdrawals' | 'purchases' = 'withdrawals') => {
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    const row = of === 'purchases' ? { id } : (await h.rows(`select id from withdrawals where purchase_id = ${String(id)}`))[0]!;
    await auditRepo(h.meta).append({ actorKind: 'user', actorId: null, actorLabel: 'Ivy', category: 'data', action: 'record.update', connectionId: h.connectionId, entity: { connectionId: h.connectionId, table: tables.find((one) => one.name === of)!.id, pk: { id: row['id'] }, label: '1' } as never, changes: null });
  };

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(withdrawShop());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, withdrawShop());
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    purchasesId = tables.find((one) => one.name === 'purchases')!.id;
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia Kowalska', 'mia@example.com'), (2, 'Noah Berg', 'noah@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish'), (2, 'German')`);
    await h.rows(`insert into lessons (id, course_id, title) values (1, 1, 'Hola'), (2, 2, 'Hallo')`);
    const purchase = (id: number, person: number, course: number, kind: string, total: string, paid: number, extra: { sessions?: number; had?: number; startNow?: boolean; status?: string } = {}) =>
      `(${String(id)}, ${String(person)}, ${String(course)}, '${kind}', ${total}, 0, '${extra.status ?? 'paid'}', '${when(-paid * DAY)}', ${extra.startNow === true ? `'${when(-paid * DAY)}'` : 'null'}, ${String(extra.sessions ?? 0)}, ${String(extra.had ?? 0)}, 0, 0)`;
    await h.rows(
      `insert into purchases (id, person_id, course_id, kind, total, balance, status, paid_at, start_now_at, sessions, sessions_had, kept, refund) values ` +
        [
          purchase(1, 1, 1, 'digital', '80.00', 2),
          purchase(2, 1, 2, 'service', '80.00', 2, { sessions: 8, had: 2 }),
          purchase(3, 1, 2, 'digital', '40.00', 15),
          purchase(4, 1, 2, 'digital', '40.00', 1, { startNow: true }),
          purchase(5, 2, 1, 'digital', '80.00', 1),
          purchase(6, 1, 2, 'digital', '40.00', 1, { status: 'open' }),
        ].join(', '),
    );
    // The formulas, worked out as a save would: what a service keeps of its sessions, and what is given back.
    await h.rows(`update purchases set kept = case when kind = 'service' then total * sessions_had / sessions else 0 end`);
    await h.rows(`update purchases set refund = total - kept`);
    await paidOnline(1, '80.00');
    await paidOnline(2, '80.00');
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  it.skipIf(!available)('withdraws inside the days: one row, the purchase withdrawn, the course closed, a refund started of the full price', async () => {
    expect(await lessons()).toEqual(['Hallo', 'Hola']);
    const res = await withdraw(1, { legal: { language: 'de-DE' } });
    expect(res.statusCode, res.body).toBe(201);
    expect((res.json() as { data: { refund: string } }).data.refund).toMatch(/^80(\.00?)?$/);
    expect(await withdrawals()).toEqual([[1, 80, 0, 'Mia Kowalska', 'mia@example.com']]);
    expect((await h.rows(`select status from purchases where id = 1`))[0]!['status']).toBe('withdrawn');
    // Spanish closed; German is still held by the other purchases.
    expect(await lessons()).toEqual(['Hallo']);
    expect((await refundJobs()).map((job) => Number(job.amount))).toEqual([80]);
  });

  it.skipIf(!available)('keeps what a service gave: two of eight sessions had', async () => {
    const res = await withdraw(2);
    expect(res.statusCode, res.body).toBe(201);
    expect((await withdrawals()).find((row) => row[0] === 2)).toEqual([2, 60, 20, 'Mia Kowalska', 'mia@example.com']);
    expect((await refundJobs()).map((job) => Number(job.amount)).sort()).toEqual([60, 80]);
  });

  it.skipIf(!available)('refuses past the days, a right given up, a purchase not paid, and a second time', async () => {
    expect(reason(await withdraw(3))).toBe('409 window');
    expect(reason(await withdraw(4))).toBe('409 no-right');
    expect(reason(await withdraw(6))).toBe('409 not-paid');
    expect(reason(await withdraw(1))).toBe('409 already');
    expect((await withdrawals()).map((row) => row[0])).toEqual([1, 2]);
  });

  it.skipIf(!available)("finds no purchase of somebody else's, and refuses a browser that names an amount", async () => {
    expect((await withdraw(5)).statusCode).toBe(404);
    expect(reason(await withdraw(3, { refund: 1 }))).toBe('422 PUBLIC_WRITE_REFUSED');
    expect((await withdrawals()).map((row) => row[0])).toEqual([1, 2]);
    expect((await h.rows(`select status from purchases where id = 5`))[0]!['status']).toBe('paid');
  });

  it.skipIf(!available)('is made again after a lost race, and never after a write that used its time up', async () => {
    const withLoss = async (id: number, how: 'race' | 'time', { afterMs = 0, at = /insert into \S*withdrawals/i } = {}) => {
      const restore = loseRaceAt(dialect, at, how, afterMs);
      const res = await withdraw(id);
      restore();
      return reason(res);
    };
    await more(7);
    expect(await withLoss(7, 'race')).toMatch(/^201/);
    // SQLite cuts nothing off, and its driver waits before it says so.
    if (dialect === 'sqlite') return;
    await more(8);
    // Cut off for its time: it would run as long again.
    expect(await withLoss(8, 'time')).toBe('409 PUBLIC_SLOT_BUSY');
    expect(await written(8)).toBe(false);
    // A wait that ran out: no second one while everybody else waits for this purchase.
    expect(await withLoss(8, 'race', { afterMs: 5_200 })).toBe('409 PUBLIC_SLOT_BUSY');
    expect(await written(8)).toBe(false);
    expect((await withdraw(8)).statusCode).toBe(201);
    // The second step cut off, once the withdrawal is on record: not made again by itself either, and finished by the next ask.
    await more(9);
    expect(await withLoss(9, 'time', { at: /^update \S*purchases/i })).toBe('409 PUBLIC_SLOT_BUSY');
    expect([await written(9), await state(9)]).toEqual([true, 'paid']);
    expect((await withdraw(9)).statusCode).toBe(201);
    expect(await state(9)).toBe('withdrawn');
  }, 60_000);

  it.skipIf(!available)('is finished by the look when its move was lost and nobody asks again: moved, and the money asked back once', async () => {
    await more(20);
    const paid = await paidOnline(20, '40.00');
    await leftHalfway(20);
    expect(await asked(paid)).toEqual([]);
    expect(await look(20)).toBe('asked');
    expect(await state(20)).toBe('withdrawn');
    expect(await asked(paid)).toEqual([[0, 40]]);
    // Looked at again, and asked again: nothing twice.
    await look(20);
    expect(reason(await withdraw(20))).toBe('409 already');
    expect(await asked(paid)).toEqual([[0, 40]]);
    expect((await withdrawals()).filter((row) => row[0] === 20)).toHaveLength(1);
    expect(await problem(paid)).toBeNull();
  }, 60_000);

  it.skipIf(!available)('is finished by the next ask, and the look after it does nothing more', async () => {
    await more(21);
    const [large, small] = [await paidOnline(21, '30.00'), await paidOnline(21, '10.00', 2)];
    await leftHalfway(21);
    expect((await withdraw(21)).statusCode).toBe(201);
    expect(await state(21)).toBe('withdrawn');
    // Paid in two parts, given back in two: each payment as far as it goes.
    expect((await asked(large, small)).sort()).toEqual([[0, 30], [1, 10]]);
    await look(21);
    expect(await asked(large, small)).toHaveLength(2);
    expect((await withdrawals()).filter((row) => row[0] === 21)).toHaveLength(1);
  }, 60_000);

  it.skipIf(!available)('asks the money back when only that step was lost', async () => {
    await more(22);
    const paid = await paidOnline(22, '40.00');
    const { jobs } = shop.composed.app;
    const enqueue = jobs.enqueue.bind(jobs);
    const lost = vi.spyOn(jobs, 'enqueue').mockImplementation((input) => (input.kind === 'payments.withdraw-refund' ? Promise.reject(new Error('the server stopped')) : enqueue(input)));
    const res = await withdraw(22);
    lost.mockRestore();
    expect(res.statusCode).toBeGreaterThanOrEqual(500);
    expect([await state(22), await asked(paid)]).toEqual(['withdrawn', []]);
    expect(await look(22)).toBe('asked');
    expect(await asked(paid)).toEqual([[0, 40]]);
  }, 60_000);

  it.skipIf(!available)('leaves "Refund owed" for a person where it cannot be finished, and asks nothing back beside it', async () => {
    await more(23);
    const paid = await paidOnline(23, '40.00');
    await leftHalfway(23);
    // Somebody moved the purchase elsewhere meanwhile: whether they paid it back is theirs to say.
    await h.rows(`update purchases set status = 'open' where id = 23`);
    expect(await look(23)).toBe('owed');
    expect(await problem(paid)).toMatchObject({ code: 'REFUND_OWED' });
    await h.rows(`update purchases set status = 'paid' where id = 23`);
    await look(23);
    expect([await state(23), await asked(paid)]).toEqual(['withdrawn', []]);

    // The database away for as long as the look tries.
    await more(24);
    const other = await paidOnline(24, '40.00');
    await leftHalfway(24);
    const restore = loseRaceAt(dialect, /^update \S*purchases/i, 'race', 0, true);
    await expect(look(24)).rejects.toThrow();
    expect(await problem(other)).toBeNull();
    await expect(look(24, 20)).rejects.toThrow();
    restore();
    expect(await problem(other)).toMatchObject({ code: 'REFUND_OWED' });

    // The refund itself refused: more is asked than the payment still holds.
    await more(25);
    const spent = await paidOnline(25, '15.00');
    const ran = shop.composed.jobs.registry.get('payments.withdraw-refund')!.run({ attemptId: spent, amount: '40.00', key: `withdraw:${spent}` }, { jobId: 'refund', kind: 'payments.withdraw-refund', attempt: 1, maxAttempts: 20, signal: new AbortController().signal, progress: () => undefined, log: () => undefined });
    expect(await ran).toEqual({ asked: false });
    expect(await problem(spent)).toMatchObject({ code: 'REFUND_OWED' });
  }, 60_000);

  it.skipIf(!available)('finds nothing to finish where the withdrawal never came to be', async () => {
    await more(26);
    const paid = await paidOnline(26, '40.00');
    const restore = loseRaceAt(dialect, /insert into \S*withdrawals/i, 'race', 0, true);
    expect(reason(await withdraw(26))).toBe('409 PUBLIC_SLOT_BUSY');
    restore();
    expect(await look(26)).toBe('nothing');
    expect([await written(26), await state(26), await asked(paid), await problem(paid)]).toEqual([false, 'paid', [], null]);
  }, 60_000);

  /*
   * Money given back by hand while a withdrawal waits to be finished. Half of
   * a service of 40.00 was had, so 20.00 goes back, and the payment holds more.
   */
  describe('beside a refund by hand', () => {
    // Signed in anew: one session asks only so many times a minute.
    beforeAll(async () => {
      if (!available) return;
      mia = await g.signIn('mia@example.com');
      const person = await usersRepo(h.meta).create({ email: `money-${dialect}@adminium.test`, name: 'Ivy', status: 'active' });
      await rolesRepo(h.meta).assignToUser(person.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
      manager = person.id;
    });
    let nth = 0;
    let manager = '';
    const service = (refund: (input: { amount: string; paymentRef: string; currency: string }) => unknown, refundStatus: () => unknown = () => ({ ok: false, code: 'UNAVAILABLE', providerMessage: 'x', retryable: true })) =>
      ({
        meta: h.meta,
        sources: createPayableSources({ meta: h.meta, manager: h.manager }),
        providerFor: async () => ({ ok: true, key: 'stripe', mode: 'live', provider: { refund: async (input: never) => refund(input), refundStatus: async () => refundStatus() }, redirectHosts: [] }),
        onMoneyMoved: async (attempt: never, failing?: never) => (failing === undefined ? undefined : heardRefundFailed(attempt, failing)),
      }) as never;
    const gives = () => service((input) => ({ ok: true, ref: `re_${String((nth += 1))}${dialect}`, paymentRef: input.paymentRef, status: 'succeeded', amount: input.amount, currency: input.currency, failureMessage: null }));
    /** Taken by the service, and not done yet: it may still fail. */
    const slow = () => service((input) => ({ ok: true, ref: `re_${String((nth += 1))}${dialect}`, paymentRef: input.paymentRef, status: 'pending', amount: input.amount, currency: input.currency, failureMessage: null }));
    const byHand = async (attemptId: string, amount: string, by: () => never = gives) => {
      const answer = await requestRefund(by(), { attemptId, amount, reason: 'requested_by_customer', note: null, key: `hand-${String((nth += 1))}-${attemptId}`.slice(0, 40).padEnd(20, 'x'), requestedBy: null } as never);
      expect(answer.ok).toBe(true);
    };
    let noah: Awaited<ReturnType<typeof g.signIn>> | undefined;
    /** Another buyer, signed in once: a person is sent only so many links. */
    const asNoah = async () => (noah ??= await g.signIn('noah@example.com'));
    const half = async (id: number) => {
      await more(id);
      await h.rows(`update purchases set kind = 'service', sessions = 4, sessions_had = 2, kept = 20, refund = 20 where id = ${String(id)}`);
      return paidOnline(id, '40.00');
    };
    const given = async (attemptId: string) => Number((await paymentAttemptsRepo(h.meta).byId(attemptId))!.refundCommitted);
    /** The app's own rules refuse the purchase's move. */
    const refused = <T,>(id: number, during: () => Promise<T>) => refusing({ dialect, rows: h.rows } as never, { table: 'purchases', when: `NEW.id = ${String(id)} AND NEW.status = 'withdrawn'` }, during);
    /** One of the server's own jobs, run as the worker runs it. */
    const job = (kind: string, payload: unknown) => shop.composed.jobs.registry.get(kind)!.run(payload as never, { jobId: 'now', kind, attempt: 1, maxAttempts: 20, signal: new AbortController().signal, progress: () => undefined, log: () => undefined });
    /** The service says days later that a refund failed: the server asks about it as its webhook has it do, and what it queues then is run. */
    const fails = async (attemptId: string, which: 'staff' | 'member' = 'member') => {
      const one = (await refundsRepo(h.meta).forAttempt(attemptId)).find((row) => row.source === which && row.state !== 'failed')!;
      asks.service = (service(() => null, () => ({ ok: true, ref: one.providerRefundId, paymentRef: one.paymentRef, status: 'failed', amount: one.amount, currency: one.currency, failureMessage: 'The card was closed.' })) as unknown as { providerFor: () => Promise<unknown> }).providerFor;
      try {
        await job('payments.refund', { refundId: one.id });
      } finally {
        asks.service = null;
      }
      expect((await refundsRepo(h.meta).byId(one.id))!.state).toBe('failed');
      return lookedAfter(one.id);
    };
    /** The look queued for a refund that failed, run as the worker runs it. */
    const lookedAfter = async (refundId: string) => {
      const jobs = (await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'payments.withdraw-refund-failed').execute()).map((job) => (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { refundId: string });
      const payload = jobs.find((job) => job.refundId === refundId);
      if (payload === undefined) return 'not queued';
      return ((await job('payments.withdraw-refund-failed', payload)) as { outcome: string }).outcome;
    };
    /** What the payment managers were told is owed, for a payment. */
    const told = async (purchase: number) => (await notificationsRepo(h.meta).listForUser(manager, { limit: 200 })).filter((one) => one.kind === 'payments.needs-look' && new RegExp(`Purchase ${String(purchase)}(,| by )`).test(String(one.body))).map((one) => String(one.body));
    /** The refunds queued for a payment, run with `deps`, as the worker runs them. */
    const runRefunds = async (attemptId: string, deps: never, attempt = 1) => {
      const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
      registerWithdrawalHandlers({ registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never, deps);
      const out: unknown[] = [];
      for (const job of (await refundJobs()).filter((one) => one.attemptId === attemptId)) out.push(await handlers['payments.withdraw-refund']!(job, { attempt, maxAttempts: 20 }));
      return out;
    };

    it.skipIf(!available)('is marked as owed once, and once paid by hand is neither marked nor asked again', async () => {
      const paid = await half(40);
      await leftHalfway(40);
      await refused(40, async () => {
        expect(await look(40)).toBe('owed');
        expect(await problem(paid)).toMatchObject({ code: 'REFUND_OWED', amount: '20.00' });
        await byHand(paid, '20.00');
        expect(await problem(paid)).toBeNull();
        expect(await look(40, 2)).toBe('owed');
      });
      expect(await problem(paid)).toBeNull();
      // Moved by hand too, or by the next ask: the money is back already.
      expect((await withdraw(40)).statusCode).toBe(201);
      await look(40, 3);
      expect([await asked(paid), await given(paid), await problem(paid)]).toEqual([[], 20, null]);
    }, 60_000);

    it.skipIf(!available)('asks for what is left of it, over every payment of the purchase', async () => {
      const large = await half(41);
      const small = await paidOnline(41, '10.00', 2);
      await leftHalfway(41);
      await byHand(small, '5.00');
      await byHand(large, '3.00');
      expect(await look(41)).toBe('asked');
      const parts = await asked(large, small);
      expect(parts.reduce((sum, [, amount]) => sum + amount!, 0)).toBe(12);
      await runRefunds(large, gives());
      await runRefunds(small, gives());
      expect((await given(large)) + (await given(small))).toBe(20);
    }, 60_000);

    it.skipIf(!available)('looks again before it pays: what staff gave back since it was asked for is not paid twice', async () => {
      const paid = await half(42);
      expect((await withdraw(42)).statusCode).toBe(201);
      expect(await asked(paid)).toEqual([[0, 20]]);
      await byHand(paid, '20.00');
      expect(await runRefunds(paid, gives())).toEqual([{ asked: false }]);
      expect([await given(paid), await problem(paid)]).toEqual([20, null]);
    }, 60_000);

    it.skipIf(!available)('is owed where the payment service turns it down', async () => {
      const paid = await half(43);
      expect((await withdraw(43)).statusCode).toBe(201);
      expect(await runRefunds(paid, service(() => ({ ok: false, code: 'REFUND_REFUSED', providerMessage: 'This card cannot be refunded.', retryable: false })))).toEqual([{ asked: false }]);
      expect(await problem(paid)).toMatchObject({ code: 'REFUND_OWED', amount: '20.00' });
    }, 60_000);

    it.skipIf(!available)('is owed when its refund was taken, and fails days later', async () => {
      const paid = await half(60);
      expect((await withdraw(60)).statusCode).toBe(201);
      expect(await runRefunds(paid, slow())).toEqual([{ asked: true }]);
      expect([await given(paid), await problem(paid), await told(60)]).toEqual([20, null, []]);
      expect(await fails(paid)).toBe('looked');
      expect([await given(paid), await problem(paid)]).toMatchObject([0, { code: 'REFUND_OWED', amount: '20.00' }]);
      expect(await told(60)).toEqual([expect.stringContaining('20.00')]);
      // Looked at again, and the job run again: marked once, told once, and nothing asked by itself.
      expect(await look(60)).toBe('owed');
      expect(await runRefunds(paid, gives())).toEqual([{ asked: false }]);
      expect([await given(paid), (await problem(paid))!.amount, (await told(60)).length]).toEqual([0, '20.00', 1]);
      // Paid by hand, and that fails too: owed again, and shown again.
      await byHand(paid, '20.00');
      expect(await problem(paid)).toBeNull();
      expect(await fails(paid, 'staff')).toBe('looked');
      expect([await given(paid), await problem(paid), (await told(60)).length]).toMatchObject([0, { code: 'REFUND_OWED', amount: '20.00' }, 2]);
    }, 60_000);

    it.skipIf(!available)('is owed when a refund by hand that counted fails after everything had ended', async () => {
      const paid = await half(61);
      await leftHalfway(61);
      await byHand(paid, '20.00', slow);
      expect(await look(61)).toBe('moved');
      expect([await asked(paid), await problem(paid)]).toEqual([[], null]);
      expect(await fails(paid, 'staff')).toBe('looked');
      expect([await given(paid), await problem(paid), (await told(61)).length]).toMatchObject([0, { code: 'REFUND_OWED', amount: '20.00' }, 1]);
    }, 60_000);

    it.skipIf(!available)('is owed what a refund from before had taken from it, once that one fails', async () => {
      await more(62);
      const paid = await paidOnline(62, '40.00');
      await byHand(paid, '15.00', slow);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect((await withdraw(62)).statusCode).toBe(201);
      expect(await runRefunds(paid, gives())).toEqual([{ asked: true }]);
      expect([await given(paid), await problem(paid)]).toEqual([40, null]);
      expect(await fails(paid, 'staff')).toBe('looked');
      expect([await given(paid), await problem(paid)]).toMatchObject([25, { code: 'REFUND_OWED', amount: '15.00' }]);
    }, 60_000);

    it.skipIf(!available)('is owed more where a second refund fails while the first is owed', async () => {
      await more(63);
      const paid = await paidOnline(63, '40.00');
      await byHand(paid, '15.00', slow);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect((await withdraw(63)).statusCode).toBe(201);
      expect(await runRefunds(paid, slow())).toEqual([{ asked: true }]);
      await fails(paid);
      expect(await problem(paid)).toMatchObject({ code: 'REFUND_OWED', amount: '25.00' });
      await fails(paid, 'staff');
      expect([await given(paid), await problem(paid), (await told(63)).length]).toMatchObject([0, { code: 'REFUND_OWED', amount: '40.00' }, 2]);
    }, 60_000);

    it.skipIf(!available)('is not owed again for a refund that failed before a person checked it, nor where staff put the purchase back', async () => {
      const paid = await half(64);
      expect((await withdraw(64)).statusCode).toBe(201);
      await runRefunds(paid, slow());
      expect(await fails(paid)).toBe('looked');
      const own = (await refundsRepo(h.meta).forAttempt(paid))[0]!;
      // Paid by bank transfer, and ticked off.
      await paymentAttemptsRepo(h.meta).check(paid, null, 'By bank transfer.');
      expect((await paymentAttemptsRepo(h.meta).byId(paid))!.check).not.toBeNull();
      expect(await lookedAfter(own.id)).toBe('looked');
      expect([(await paymentAttemptsRepo(h.meta).byId(paid))!.check !== null, (await told(64)).length]).toEqual([true, 1]);
      // It is settled then: one made on top of it that fails is no refund owed.
      await byHand(paid, '5.00', slow);
      expect(await fails(paid, 'staff')).toBe('looked');
      const now = (await paymentAttemptsRepo(h.meta).byId(paid))!;
      expect([now.problem?.amount, now.check !== null, (await told(64)).filter((one) => one.includes('is owed')).length]).toEqual(['20.00', true, 1]);

      const other = await half(65);
      expect((await withdraw(65)).statusCode).toBe(201);
      await runRefunds(other, slow());
      await h.rows(`update purchases set status = 'paid' where id = 65`);
      await changedByStaff(65, 'purchases');
      expect(await fails(other)).toBe('nothing');
      expect(await problem(other)).toBeNull();
    }, 60_000);

    it.skipIf(!available)('is owed again when a dispute that had given it back is won after all', async () => {
      const paid = await half(70);
      await leftHalfway(70);
      const dispute = async (status: 'lost' | 'won', at: number) => disputeEvent(gives(), (await paymentAttemptsRepo(h.meta).byId(paid))!, { type: 'charge.dispute.closed', occurredAt: at, dispute: { status, amount: '40.00', currency: 'EUR' } } as never);
      await dispute('lost', Date.now());
      expect(await look(70)).toBe('moved');
      expect([await given(paid), await problem(paid)]).toEqual([40, null]);
      const back = (await refundsRepo(h.meta).forAttempt(paid))[0]!;
      await dispute('won', Date.now() + 1000);
      expect(await lookedAfter(back.id)).toBe('looked');
      expect([await given(paid), await problem(paid)]).toMatchObject([0, { code: 'REFUND_OWED', amount: '20.00' }]);
    }, 60_000);

    it.skipIf(!available)('counts a refund by hand that lands between the look and the hold', async () => {
      // All of it by hand: nothing more. A part of it: the rest.
      for (const [id, hand, rest] of [[66, '20.00', 0], [67, '8.00', 12]] as const) {
        const paid = await half(id);
        expect((await withdraw(id)).statusCode).toBe(201);
        // The sum is worked out; the refund is on its way to the hold; staff's own is there first.
        gap.once = () => byHand(paid, hand);
        const ran = await runRefunds(paid, gives());
        expect(gap.once).toBeNull();
        expect(ran).toEqual([{ asked: rest > 0 }]);
        const rows = (await refundsRepo(h.meta).forAttempt(paid)).map((one) => [one.source, Number(one.amount)]).sort();
        expect(rows).toEqual([...(rest > 0 ? [['member', rest]] : []), ['staff', Number(hand)]]);
        expect([await given(paid), await problem(paid)]).toEqual([20, null]);
      }
    }, 60_000);

    it.skipIf(!available)('is tried again while its app cannot be read, and owed and told once it was tried often enough', async () => {
      const paid = await half(68);
      const waits = await half(69);
      expect((await withdraw(68)).statusCode).toBe(201);
      await leftHalfway(69);
      const kept = await h.meta.db.selectFrom('adminium_payable_profiles').selectAll().where('tableName', '=', purchasesId).execute();
      expect(kept).toHaveLength(1);
      await h.meta.db.updateTable('adminium_payable_profiles').set({ tableName: 'away' }).where('id', '=', kept[0]!.id).execute();
      try {
        await expect(runRefunds(paid, gives())).rejects.toThrow('cannot be read');
        await expect(look(69)).rejects.toThrow('cannot be read');
        expect([await problem(paid), await problem(waits), await told(68)]).toEqual([null, null, []]);
        await expect(runRefunds(paid, gives(), 20)).rejects.toThrow('cannot be read');
        await expect(look(69, 20)).rejects.toThrow('cannot be read');
      } finally {
        await h.meta.db.updateTable('adminium_payable_profiles').set({ tableName: kept[0]!.tableName }).where('id', '=', kept[0]!.id).execute();
      }
      expect([await problem(paid), await problem(waits)]).toMatchObject([{ code: 'REFUND_OWED', amount: '20.00' }, { code: 'REFUND_OWED', amount: '20.00' }]);
      expect([(await told(68)).length, (await told(69)).length]).toEqual([1, 1]);
    }, 60_000);

    const watched = () => runPaymentWatch({ meta: h.meta, sources: createPayableSources({ meta: h.meta, manager: h.manager }), serviceKeys: async () => [] } as never);
    const notices = async (purchase: number) => (await notificationsRepo(h.meta).listForUser(manager, { limit: 500 })).filter((one) => one.kind === 'payments.needs-look' && new RegExp(`Purchase ${String(purchase)}\\b`).test(String(one.body))).length;
    /** How often staff were told that a refund failed, of any purchase: it names the card, not the purchase. */
    const failures = async () => (await notificationsRepo(h.meta).listForUser(manager, { limit: 500 })).filter((one) => one.kind === 'payments.refund-failed').length;
    const open = async (id: string) => (await paymentAttemptsRepo(h.meta).needingLook({ limit: 500 })).some((one) => one.id === id);
    const flagOf = async (id: string) => attemptFlag((await paymentAttemptsRepo(h.meta).byId(id))!)?.code ?? null;

    it.skipIf(!available)('is told once, and once it was paid by hand nothing more is said of it', async () => {
      const paid = await half(71);
      const before = await failures();
      expect((await withdraw(71)).statusCode).toBe(201);
      await runRefunds(paid, slow());
      expect(await fails(paid)).toBe('looked');
      await watched();
      // Owed, with the service's reason, and not told as a failed refund beside it.
      expect([await failures(), (await told(71)).length]).toEqual([before, 1]);
      expect((await told(71))[0]).toContain('The card was closed.');
      expect(await problem(paid)).toMatchObject({ code: 'REFUND_OWED', reason: 'The card was closed.' });
      expect([await notices(71), await open(paid), await flagOf(paid)]).toEqual([1, true, 'refund-owed']);
      await byHand(paid, '20.00');
      await watched();
      expect([await problem(paid), await notices(71), await open(paid), await flagOf(paid)]).toEqual([null, 1, false, null]);
      // A dispute after that is looked at like any other.
      await disputeEvent(gives(), (await paymentAttemptsRepo(h.meta).byId(paid))!, { type: 'charge.dispute.created', occurredAt: Date.now() + 1000, dispute: { status: 'open', amount: '40.00', currency: 'EUR' } } as never);
      expect([await open(paid), await flagOf(paid)]).toEqual([true, 'disputed']);
    }, 60_000);

    it.skipIf(!available)('paid by hand while a dispute is open, leaves the dispute to look at', async () => {
      const paid = await half(72);
      await disputeEvent(gives(), (await paymentAttemptsRepo(h.meta).byId(paid))!, { type: 'charge.dispute.created', occurredAt: Date.now() - 1000, dispute: { status: 'open', amount: '40.00', currency: 'EUR' } } as never);
      const attempts = paymentAttemptsRepo(h.meta);
      await attempts.flagRecorded(paid, { code: 'REFUND_OWED', message: 'Owed.', amount: '20.00' });
      expect(await attempts.flagRecorded(paid, null, Date.now(), 'REFUND_OWED')).toBe(true);
      expect([await open(paid), await flagOf(paid)]).toEqual([true, 'disputed']);
      await disputeEvent(gives(), (await attempts.byId(paid))!, { type: 'charge.dispute.closed', occurredAt: Date.now() + 1000, dispute: { status: 'won', amount: '40.00', currency: 'EUR' } } as never);
      expect([await open(paid), await flagOf(paid)]).toEqual([false, null]);
    }, 60_000);

    it.skipIf(!available)('is told once where the payment was flagged for something else before', async () => {
      const paid = await half(73);
      await paymentAttemptsRepo(h.meta).flagRecorded(paid, { code: 'STATUS_REFUSED', message: 'Its record would not move.' }, Date.now() - DAY);
      await paymentAttemptsRepo(h.meta).check(paid, null, 'Moved by hand.');
      expect((await withdraw(73)).statusCode).toBe(201);
      await runRefunds(paid, slow());
      expect(await fails(paid)).toBe('looked');
      await watched();
      expect(await notices(73)).toBe(1);
    }, 60_000);

    it.skipIf(!available)('is looked at after a refund that failed, or the failure is not written either', async () => {
      const paid = await half(74);
      expect((await withdraw(74)).statusCode).toBe(201);
      await runRefunds(paid, slow());
      const one = (await refundsRepo(h.meta).forAttempt(paid))[0]!;
      const failing = service(() => null, () => ({ ok: true, ref: one.providerRefundId, paymentRef: one.paymentRef, status: 'failed', amount: one.amount, currency: one.currency, failureMessage: 'The card was closed.' })) as object;
      const stops = async (_attempt: never, during?: never) => {
        if (during === undefined) return;
        await heardRefundFailed(_attempt, during);
        throw new Error('the server stopped');
      };
      await expect(settleRefund({ ...failing, onMoneyMoved: stops } as never, one.id)).rejects.toThrow('the server stopped');
      expect([(await refundsRepo(h.meta).byId(one.id))!.state, await given(paid), await lookedAfter(one.id)]).toEqual([one.state, 20, 'not queued']);
      // Heard again: all of it.
      await settleRefund(failing as never, one.id);
      expect([(await refundsRepo(h.meta).byId(one.id))!.state, await given(paid), await lookedAfter(one.id)]).toEqual(['failed', 0, 'looked']);
      expect(await problem(paid)).toMatchObject({ code: 'REFUND_OWED', amount: '20.00' });
    }, 60_000);

    it.skipIf(!available)('keeps the reason of the refund that failed last; one that nothing is owed for is told as failed', async () => {
      const paid = await half(75);
      const before = await failures();
      expect((await withdraw(75)).statusCode).toBe(201);
      await runRefunds(paid, service(() => ({ ok: false, code: 'REFUND_REFUSED', providerMessage: 'Not before Monday.', retryable: false })));
      expect(await problem(paid)).toMatchObject({ code: 'REFUND_OWED', amount: '20.00', reason: 'Not before Monday.' });
      expect((await told(75)).map((body) => body.includes('Not before Monday.'))).toEqual([true]);
      await byHand(paid, '20.00');
      expect(await problem(paid)).toBeNull();
      // Ten more on top, which fail: nothing is owed for them.
      await byHand(paid, '10.00', slow);
      const staff = async (amount: string) => (await refundsRepo(h.meta).forAttempt(paid)).find((row) => row.source === 'staff' && Number(row.amount) === Number(amount))!;
      const gone = (one: { providerRefundId: string | null; paymentRef: string; amount: string; currency: string }) => service(() => null, () => ({ ok: true, ref: one.providerRefundId, paymentRef: one.paymentRef, status: 'failed', amount: one.amount, currency: one.currency, failureMessage: 'The card was closed.' }));
      const more10 = await staff('10');
      await settleRefund(gone(more10), more10.id);
      expect(await lookedAfter(more10.id)).toBe('looked');
      expect([await problem(paid), await failures(), (await told(75)).length]).toEqual([null, before + 1, 1]);
      await lookedAfter(more10.id);
      expect(await failures()).toBe(before + 1);
      // The twenty that counted fail too: owed anew, with the newer reason, told once more and not as failed.
      const counted = await staff('20');
      await settleRefund(gone(counted), counted.id);
      expect(await lookedAfter(counted.id)).toBe('looked');
      expect(await problem(paid)).toMatchObject({ code: 'REFUND_OWED', amount: '20.00', reason: 'The card was closed.' });
      expect([(await told(75)).length, await failures()]).toEqual([2, before + 1]);
    }, 60_000);

    it.skipIf(!available)('is given once when two people give it, at the same moment or from an old page', async () => {
      const paid = await half(76);
      await paymentAttemptsRepo(h.meta).flagRecorded(paid, { code: 'REFUND_OWED', message: 'Owed.', amount: '20.00' });
      const by = gives();
      const press = (who: string, amount: string, seen?: { left?: string; owed?: boolean }) => requestRefund(by, { attemptId: paid, amount, reason: 'requested_by_customer', note: null, key: `${who}-76-${dialect}`.padEnd(24, 'x'), requestedBy: null, seen } as never);
      const page = { left: '40.00', owed: true };
      const both = await Promise.all([press('ana', '20.00', page), press('ben', '20.00', page)]);
      expect(both.filter((one) => one.ok)).toHaveLength(1);
      expect(both.find((one) => !one.ok)).toMatchObject({ refusal: { code: 'OWED_GIVEN' } });
      expect(await press('cleo', '20.00', page)).toMatchObject({ ok: false, refusal: { code: 'OWED_GIVEN' } });
      expect(await given(paid)).toBe(20);
      // Not asked for as owed, from an old page: what is left has changed.
      expect(await press('dora', '20.00', { left: '40.00' })).toMatchObject({ ok: false, refusal: { code: 'CHANGED' } });
      // On purpose, for another reason, from a page that shows the first one.
      expect(await press('emil', '5.00', { left: '20.00' })).toMatchObject({ ok: true });
      expect(await given(paid)).toBe(25);
    }, 60_000);

    it.skipIf(!available)('is said to be given, also where less is left than was owed', async () => {
      const paid = await half(78);
      await paymentAttemptsRepo(h.meta).flagRecorded(paid, { code: 'REFUND_OWED', message: 'Owed.', amount: '30.00' });
      const press = (who: string) => requestRefund(gives(), { attemptId: paid, amount: '30.00', reason: 'requested_by_customer', note: null, key: `${who}-78-${dialect}`.padEnd(24, 'x'), requestedBy: null, seen: { left: '40.00', owed: true } } as never);
      expect(await press('ana')).toMatchObject({ ok: true });
      expect(await press('ben')).toMatchObject({ ok: false, refusal: { code: 'OWED_GIVEN' } });
    }, 60_000);

    it.skipIf(!available)('is added to what was owed on the payment before', async () => {
      const paid = await half(44);
      await paymentAttemptsRepo(h.meta).flagRecorded(paid, { code: 'REFUND_OWED', message: 'Five for a session called off.', amount: '5.00' }, Date.now() - DAY);
      expect((await withdraw(44)).statusCode).toBe(201);
      expect(await asked(paid)).toEqual([]);
      const said = await problem(paid);
      expect(Number(said!.amount)).toBe(25);
      expect(said!.message).toContain('20.00 EUR');
      expect(said!.message).toContain('Five for a session called off.');
    }, 60_000);

    it.skipIf(!available)('is left to staff who changed the withdrawal before it was finished', async () => {
      const paid = await half(45);
      await leftHalfway(45);
      await changedByStaff(45);
      expect(await look(45)).toBe('owed');
      expect([await state(45), await asked(paid)]).toEqual(['paid', []]);
      expect(await problem(paid)).toMatchObject({ code: 'REFUND_OWED', amount: '20.00' });
    }, 60_000);

    it.skipIf(!available)('is not asked for once it was owed, also when the mark is gone and the sum has grown since', async () => {
      const paid = await half(47);
      await leftHalfway(47);
      await refused(47, async () => expect(await look(47)).toBe('owed'));
      await byHand(paid, '20.00');
      expect(await problem(paid)).toBeNull();
      await h.rows('update purchases set refund = 25, kept = 15 where id = 47');
      expect((await withdraw(47)).statusCode).toBe(201);
      await look(47, 2);
      expect([await state(47), await asked(paid), await given(paid), await problem(paid)]).toEqual(['withdrawn', [], 20, null]);
    }, 60_000);

    it.skipIf(!available)('is left to staff who moved the purchase themselves', async () => {
      const paid = await half(46);
      await leftHalfway(46);
      await h.rows(`update purchases set status = 'withdrawn' where id = 46`);
      await changedByStaff(46, 'purchases');
      expect(await look(46)).toBe('owed');
      expect([await asked(paid), await problem(paid)]).toMatchObject([[], { code: 'REFUND_OWED', amount: '20.00' }]);
    }, 60_000);

    it.skipIf(!available)('paid with two payments, both refused by the service: the marks together never say more than is owed, whichever payment the money goes back on', async () => {
      const jobs = async () => (await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'payments.owed-again').orderBy('id').execute()).map((one) => (typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload) as { attemptId: string });
      mia = await asNoah();
      for (const [id, on, amount, left] of [[97, 0, '10.00', 10], [98, 0, '20.00', 0], [99, 1, '5.00', 15], [100, 1, '15.00', 5]] as const) {
        await more(id);
        await h.rows(`update purchases set person_id = 2, kind = 'service', sessions = 4, sessions_had = 2, kept = 20, refund = 20 where id = ${String(id)}`);
        const both = [await paidOnline(id, '25.00'), await paidOnline(id, '15.00', 2)];
        expect((await withdraw(id)).statusCode).toBe(201);
        const refuses = service(() => ({ ok: false, code: 'REFUND_REFUSED', message: 'no', providerMessage: 'Not possible.', retryable: false }));
        for (const one of both) await runRefunds(one, refuses);
        const marked = async () => {
          let sum = 0;
          for (const one of both) sum += Number((await owedLeft(h.meta, (await paymentAttemptsRepo(h.meta).byId(one))!)) ?? 0);
          return sum;
        };
        expect(await marked()).toBe(20);
        // By hand, all of it on one of them.
        const seen = (await jobs()).length;
        await byHand(both[on]!, amount);
        for (const one of (await jobs()).slice(seen)) await job('payments.owed-again', one);
        expect(await marked()).toBe(left);
      }
    }, 60_000);

    it.skipIf(!available)('waits while the bank decides a dispute, and is left to a person where the purchase was moved meanwhile', async () => {
      // The other buyer's purchases: one session withdraws only so often a minute.
      mia = await asNoah();
      const attempts = paymentAttemptsRepo(h.meta);
      const dispute = async (paid: string, status: 'open' | 'won') => disputeEvent(gives(), (await attempts.byId(paid))!, { type: status === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: Date.now() + (status === 'open' ? -1000 : 1000), dispute: { status, amount: '40.00', currency: 'EUR' } } as never);
      const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
      const registry = { registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never;
      registerWithdrawalHandlers(registry, gives());
      registerAutoRefundHandler(registry, gives());
      const run = (kind: string, payload: unknown) => handlers[kind]!(payload, { attempt: 1, maxAttempts: 20 });
      const after = { withdrawn: { still: '20.00', kind: 'payments.withdraw-refund' }, cancelled: { still: '40.00', kind: 'payments.auto-refund' } } as const;
      let id = 80;
      for (const how of ['withdrawn', 'cancelled'] as const) {
        for (const moved of [false, true]) {
          id += 1;
          const paid = await half(id);
          await h.rows(`update purchases set person_id = 2 where id = ${String(id)}`);
          await dispute(paid, 'open');
          if (how === 'withdrawn') {
            expect((await withdraw(id)).statusCode).toBe(201);
            await runRefunds(paid, gives());
          } else {
            await h.rows(`update purchases set status = 'withdrawn' where id = ${String(id)}`);
            await run('payments.auto-refund', { attemptId: paid });
          }
          expect([await given(paid), await problem(paid)]).toMatchObject([0, { code: 'REFUND_OWED', amount: after[how].still, waits: true }]);
          if (moved) await h.rows(`update purchases set status = 'paid' where id = ${String(id)}`);
          await dispute(paid, 'won');
          const [waits, ...more] = (await attempts.byId(paid))!.owedWaits;
          expect([waits?.kind, more]).toEqual([after[how].kind, []]);
          await run(waits!.kind, waits!.payload);
          const now = (await attempts.byId(paid))!;
          expect(Number(now.refundCommitted)).toBe(moved ? 0 : Number(after[how].still));
          // Given or a person's now: should the refund fail later, or the bank take it and give it back after all, they are told.
          expect(now.owedWaits.map((one) => one.payload)).toEqual(how === 'cancelled' ? [{ attemptId: paid, person: true }] : []);
          if (moved) {
            expect(now.problem).toMatchObject({ code: 'REFUND_OWED', amount: after[how].still });
            expect(now.problem!.waits).not.toBe(true);
          } else expect(now.problem).toBeNull();
        }
      }
    }, 60_000);

    it.skipIf(!available)('sent late, after a server was stopped: asks the service what it gave back first, and is a person’s where that cannot say, or names money nobody heard of', async () => {
      const later = Date.now() + 3 * 3_600_000;
      mia = await asNoah();
      for (const [id, says, sends] of [[90, null, null], [91, '0', '20.00'], [92, '15.00', null], [93, '30.00', null]] as const) {
        const paid = await half(id);
        await h.rows(`update purchases set person_id = 2 where id = ${String(id)}`);
        expect((await withdraw(id)).statusCode).toBe(201);
        const sent: string[] = [];
        const back = service((input) => {
          sent.push(input.amount);
          return { ok: true, ref: `re_${String((nth += 1))}${dialect}`, paymentRef: input.paymentRef, status: 'succeeded', amount: input.amount, currency: input.currency, failureMessage: null };
        }) as { providerFor: () => Promise<{ provider: object }> };
        const { provider, ...rest } = await back.providerFor();
        const deps = { ...back, now: () => later, providerFor: async () => ({ ...rest, provider: { ...provider, ...(says === null ? {} : { refundedOf: async () => ({ ok: true, amount: says, currency: 'EUR' }) }) } }) };
        await runRefunds(paid, deps as never);
        expect([sent, (await problem(paid))?.amount ?? null]).toEqual([sends === null ? [] : [sends], sends !== null ? null : says === '30.00' ? '10.00' : '20.00']);
        if (sends === null) expect((await problem(paid))!.message).toContain('may have been given back already');
      }
    }, 60_000);

    it.skipIf(!available)('asked for before its withdrawal was kept with it: what went back since counts, and one put back is not sent', async () => {
      mia = await asNoah();
      for (const [id, byThen, then] of [[94, '5.00', '15.00'], [95, '20.00', null], [96, 'put back', null]] as const) {
        const paid = await half(id);
        await h.rows(`update purchases set person_id = 2 where id = ${String(id)}`);
        expect((await withdraw(id)).statusCode).toBe(201);
        if (byThen === 'put back') {
          await h.rows(`update purchases set status = 'paid' where id = ${String(id)}`);
          await changedByStaff(id, 'purchases');
        } else await byHand(paid, byThen);
        const sent: string[] = [];
        const old = service((input) => {
          sent.push(input.amount);
          return { ok: true, ref: `re_${String((nth += 1))}${dialect}`, paymentRef: input.paymentRef, status: 'succeeded', amount: input.amount, currency: input.currency, failureMessage: null };
        });
        const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
        registerWithdrawalHandlers({ registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never, { ...(old as object), manager: h.manager, viewFor: (on: string) => factsViewFor(h.meta, on) } as never);
        const answer = await handlers['payments.withdraw-refund']!({ attemptId: paid, amount: '20.00', key: `withdraw:${paid}` }, { attempt: 1, maxAttempts: 20 });
        expect([answer, sent, await problem(paid)]).toEqual([{ asked: then !== null }, then === null ? [] : [then], null]);
      }
    }, 60_000);
  });

  /*
   * A withdrawal already on record: the door goes on with what the buyer
   * began here, and with nothing else.
   */
  describe('with a withdrawal on record', () => {
    beforeAll(async () => {
      if (available) mia = await g.signIn('mia@example.com');
    });
    /** One more paid purchase of Mia's, of 40.00, paid online so many days ago. */
    const another = async (id: number, days: number, startNow = false) => {
      await h.rows(`insert into purchases (id, person_id, course_id, kind, total, balance, status, paid_at, start_now_at, sessions, sessions_had, kept, refund) values (${String(id)}, 1, 2, 'digital', 40, 0, 'paid', '${when(-days * DAY)}', ${startNow ? `'${when(-days * DAY)}'` : 'null'}, 0, 0, 0, 40)`);
      return paidOnline(id, '40.00');
    };
    const entered = (id: number) => h.rows(`insert into withdrawals (purchase_id, refund, kept, name, email) values (${String(id)}, 0, 40, 'Mia Kowalska', 'mia@example.com')`);
    const stands = async (id: number, attemptId: string) => [(await h.rows(`select status from purchases where id = ${String(id)}`))[0]!['status'], (await refundJobs()).filter((job) => job.attemptId === attemptId).length];
    it.skipIf(!available)('leaves one that staff entered to them, inside the days, past them, and where the right was given up', async () => {
      for (const [id, days, startNow] of [[50, 1, false], [51, 90, false], [52, 1, true]] as const) {
        const paid = await another(id, days, startNow);
        await entered(id);
        expect(reason(await withdraw(id))).toBe('409 already');
        expect(await stands(id, paid)).toEqual(['paid', 0]);
        expect((await withdrawals()).find((row) => row[0] === id)).toEqual([id, 0, 40, 'Mia Kowalska', 'mia@example.com']);
      }
    });

    it.skipIf(!available)('finishes one the buyer began, once, also when the days have passed since', async () => {
      const paid = await another(53, 1);
      await leftHalfway(53);
      expect(await stands(53, paid)).toEqual(['paid', 0]);
      await h.rows(`update purchases set paid_at = '${when(-90 * DAY)}' where id = 53`);
      expect((await withdraw(53)).statusCode).toBe(201);
      expect(await stands(53, paid)).toEqual(['withdrawn', 1]);
      expect(reason(await withdraw(53))).toBe('409 already');
    });

    it.skipIf(!available)('leaves one the buyer began to staff who have changed it since', async () => {
      const paid = await another(54, 1);
      await leftHalfway(54);
      await changedByStaff(54);
      expect(reason(await withdraw(54))).toBe('409 already');
      expect(await stands(54, paid)).toEqual(['paid', 0]);
    });

    it.skipIf(!available)('is not made again on a purchase that was withdrawn from and put back', async () => {
      const paid = await another(55, 1);
      expect((await withdraw(55)).statusCode).toBe(201);
      await h.rows(`update purchases set status = 'paid' where id = 55`);
      expect(reason(await withdraw(55))).toBe('409 already');
      expect(await stands(55, paid)).toEqual(['paid', 1]);
    });
  });
});
