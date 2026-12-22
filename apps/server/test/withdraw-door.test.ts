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
import { auditRepo, paymentAttemptsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { school } from '../../../packages/manifest/test/courses-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { createPayableSources } from '../src/payments/payables.js';
import { requestRefund } from '../src/payments/refunds.js';
import { registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { refusing } from './gigs.helpers.js';
import { loseRaceAt } from './lose-race.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.4' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;
type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
/** A moment as every engine reads it written: UTC, no zone. */
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');

function manifest(): Doc {
  const held = { rows: [{ table: 'purchases', by: 'person_id', where: [{ column: 'status', in: ['paid'] }], match: { column: 'course_id', row: 'course_id' } }] };
  const doc = school({ lessons: { holds: held } });
  doc['compatibility'] = { minAdminiumVersion: '0.4.4' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  tables.push(
    {
      ref: 'purchases',
      columns: [
        pk,
        { ref: 'person_id', type: 'fk', references: 'customers' },
        { ref: 'course_id', type: 'fk', references: 'courses' },
        { ref: 'kind', type: 'enum', enum: ['digital', 'service'], default: 'digital' },
        { ref: 'total', type: 'decimal', scale: 2, default: 0 },
        { ref: 'balance', type: 'decimal', scale: 2, default: 0 },
        { ref: 'status', type: 'enum', enum: ['open', 'paid', 'withdrawn'], default: 'open' },
        { ref: 'paid_at', type: 'timestamptz', nullable: true },
        { ref: 'start_now_at', type: 'timestamptz', nullable: true },
        { ref: 'sessions', type: 'int', default: 0 },
        { ref: 'sessions_had', type: 'int', default: 0 },
        // What a service keeps is the sessions had; a digital course not started keeps nothing.
        { ref: 'kept', type: 'decimal', scale: 2, default: 0, rules: { formula: { if: [{ eq: ['kind', 'service'] }, { div: [{ mul: ['total', 'sessions_had'] }, 'sessions'] }, 0] } } },
        { ref: 'refund', type: 'decimal', scale: 2, default: 0, rules: { formula: { sub: ['total', 'kept'] } } },
      ],
    },
    {
      ref: 'purchase_payments',
      columns: [pk, { ref: 'purchase_id', type: 'fk', references: 'purchases' }, { ref: 'amount', type: 'decimal', scale: 2 }, { ref: 'method', type: 'text', maxLength: 20 }, { ref: 'paid_at', type: 'timestamptz', nullable: true }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, { ref: 'provider', type: 'text', maxLength: 40, nullable: true }],
    },
    {
      ref: 'withdrawals',
      columns: [
        pk,
        { ref: 'purchase_id', type: 'fk', references: 'purchases' },
        { ref: 'refund', type: 'decimal', scale: 2, nullable: true },
        { ref: 'kept', type: 'decimal', scale: 2, nullable: true },
        { ref: 'name', type: 'text', maxLength: 120 },
        { ref: 'email', type: 'text', maxLength: 254 },
        { ref: 'received_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: 'create' } } },
      ],
    },
  );
  const payments = (doc['payments'] ?? {}) as Doc;
  doc['payments'] = {
    ...payments,
    payables: [
      ...((payments['payables'] ?? []) as Doc[]),
      {
        table: 'purchases',
        amount: { column: 'total' },
        currency: { fixed: 'EUR' },
        due: { column: 'balance' },
        payments: { kind: 'table', table: 'purchase_payments', link: 'purchase_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', provider: 'provider' },
        status: { column: 'status', paid: 'paid', from: ['open'] },
        withdraw: { table: 'withdrawals', link: 'purchase_id', within: { days: 14, from: 'paid_at' }, refund: 'refund', kept: 'kept', noRight: { column: 'start_now_at', filled: true }, state: { column: 'status', to: 'withdrawn' } },
      },
    ],
  };
  (doc['publicAccess'] as Doc[]).push({ table: 'purchases', methods: ['GET'], select: ['id', 'status', 'refund', 'kept'], claimedBy: { table: 'customers', column: 'person_id' }, level: 'verified' });
  return doc;
}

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
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, manifest());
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
      if (available) mia = await g.signIn('mia@example.com');
    });
    let nth = 0;
    const service = (refund: (input: { amount: string; paymentRef: string; currency: string }) => unknown) =>
      ({ meta: h.meta, sources: createPayableSources({ meta: h.meta, manager: h.manager }), providerFor: async () => ({ ok: true, key: 'stripe', mode: 'live', provider: { refund: async (input: never) => refund(input), refundStatus: async () => ({ ok: false, code: 'UNAVAILABLE', providerMessage: 'x', retryable: true }) }, redirectHosts: [] }) }) as never;
    const gives = () => service((input) => ({ ok: true, ref: `re_${String((nth += 1))}${dialect}`, paymentRef: input.paymentRef, status: 'succeeded', amount: input.amount, currency: input.currency, failureMessage: null }));
    const byHand = async (attemptId: string, amount: string) => {
      const answer = await requestRefund(gives(), { attemptId, amount, reason: 'requested_by_customer', note: null, key: `hand-${String((nth += 1))}-${attemptId}`.slice(0, 40).padEnd(20, 'x'), requestedBy: null } as never);
      expect(answer.ok).toBe(true);
    };
    const half = async (id: number) => {
      await more(id);
      await h.rows(`update purchases set kind = 'service', sessions = 4, sessions_had = 2, kept = 20, refund = 20 where id = ${String(id)}`);
      return paidOnline(id, '40.00');
    };
    const given = async (attemptId: string) => Number((await paymentAttemptsRepo(h.meta).byId(attemptId))!.refundCommitted);
    /** The app's own rules refuse the purchase's move. */
    const refused = <T,>(id: number, during: () => Promise<T>) => refusing({ dialect, rows: h.rows } as never, { table: 'purchases', when: `NEW.id = ${String(id)} AND NEW.status = 'withdrawn'` }, during);
    /** The refunds queued for a payment, run with `deps`, as the worker runs them. */
    const runRefunds = async (attemptId: string, deps: never) => {
      const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
      registerWithdrawalHandlers({ registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never, deps);
      const out: unknown[] = [];
      for (const job of (await refundJobs()).filter((one) => one.attemptId === attemptId)) out.push(await handlers['payments.withdraw-refund']!(job, { attempt: 1, maxAttempts: 20 }));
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
