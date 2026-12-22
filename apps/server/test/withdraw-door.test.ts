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
  /** An online payment of the purchase, taken by a service and recorded. */
  const paidOnline = async (purchase: number, amount: string) => {
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'stripe', mode: 'live', accountId: null, payable: { kind: 'profile', connectionId: h.connectionId, tableName: purchasesId, rowKey: String(purchase) }, payableLabel: `Purchase ${String(purchase)}`, amount, currency: 'EUR', linkId: null, nonce: `w-${String(purchase)}-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
    for (const [to, patch] of [['open', {}], ['succeeded', { paymentRef: `pi_${made.id}`, takenAmount: amount, takenCurrency: 'EUR' }], ['recording', {}], ['recorded', { recordedKey: `row:x:${String(purchase)}` }]] as const) await attempts.move(made.id, to, patch);
    return made.id;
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

  /*
   * A withdrawal already on record, for a purchase the door holds while it
   * looks (one of class packs): it goes on with what the buyer began here, and
   * with nothing else. What holding does besides is not what is asked here.
   */
  describe('with a withdrawal on record', () => {
    let release = (): void => undefined;
    beforeAll(() => {
      if (!available) return;
      const { bookKeep } = shop.composed.app;
      const holdSale = bookKeep.holdSale;
      bookKeep.holdSale = (input, run) => holdSale(input, () => run({ settle: async () => undefined, clear: async () => undefined }));
      release = () => void (bookKeep.holdSale = holdSale);
    });
    afterAll(() => release());

    /** One more paid purchase of Mia's, of 40.00, paid online so many days ago. */
    const another = async (id: number, days: number, startNow = false) => {
      await h.rows(`insert into purchases (id, person_id, course_id, kind, total, balance, status, paid_at, start_now_at, sessions, sessions_had, kept, refund) values (${String(id)}, 1, 2, 'digital', 40, 0, 'paid', '${when(-days * DAY)}', ${startNow ? `'${when(-days * DAY)}'` : 'null'}, 0, 0, 0, 40)`);
      return paidOnline(id, '40.00');
    };
    const entered = (id: number) => h.rows(`insert into withdrawals (purchase_id, refund, kept, name, email) values (${String(id)}, 0, 40, 'Mia Kowalska', 'mia@example.com')`);
    const stands = async (id: number, attemptId: string) => [(await h.rows(`select status from purchases where id = ${String(id)}`))[0]!['status'], (await refundJobs()).filter((job) => job.attemptId === attemptId).length];
    /** Withdrawn from by the buyer, and the purchase's move lost: given up in a race every time. */
    const halfway = async (id: number) => {
      const restore = loseRaceAt(dialect, /^update \S*purchases/i, 'race', 0, true);
      try {
        expect(reason(await withdraw(id))).toBe('409 PUBLIC_SLOT_BUSY');
      } finally {
        restore();
      }
    };
    /** Staff's own change of the withdrawal, as the dashboard logs one. */
    const changedByStaff = async (id: number) => {
      const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
      const row = (await h.rows(`select id from withdrawals where purchase_id = ${String(id)}`))[0]!;
      await auditRepo(h.meta).append({ actorKind: 'user', actorId: null, actorLabel: 'Ivy', category: 'data', action: 'record.update', connectionId: h.connectionId, entity: { connectionId: h.connectionId, table: tables.find((one) => one.name === 'withdrawals')!.id, pk: { id: row['id'] }, label: '1' } as never, changes: null });
    };

    it.skipIf(!available)('leaves one that staff entered to them, inside the days, past them, and where the right was given up', async () => {
      for (const [id, days, startNow] of [[20, 1, false], [21, 90, false], [22, 1, true]] as const) {
        const paid = await another(id, days, startNow);
        await entered(id);
        expect(reason(await withdraw(id))).toBe('409 already');
        expect(await stands(id, paid)).toEqual(['paid', 0]);
        expect((await withdrawals()).find((row) => row[0] === id)).toEqual([id, 0, 40, 'Mia Kowalska', 'mia@example.com']);
      }
    });

    it.skipIf(!available)('finishes one the buyer began, once, also when the days have passed since', async () => {
      const paid = await another(23, 1);
      await halfway(23);
      expect(await stands(23, paid)).toEqual(['paid', 0]);
      await h.rows(`update purchases set paid_at = '${when(-90 * DAY)}' where id = 23`);
      expect((await withdraw(23)).statusCode).toBe(201);
      expect(await stands(23, paid)).toEqual(['withdrawn', 1]);
      expect(reason(await withdraw(23))).toBe('409 already');
    });

    it.skipIf(!available)('leaves one the buyer began to staff who have changed it since', async () => {
      const paid = await another(24, 1);
      await halfway(24);
      await changedByStaff(24);
      expect(reason(await withdraw(24))).toBe('409 already');
      expect(await stands(24, paid)).toEqual(['paid', 0]);
    });

    it.skipIf(!available)('is not made again on a purchase that was withdrawn from and put back', async () => {
      const paid = await another(25, 1);
      expect((await withdraw(25)).statusCode).toBe(201);
      await h.rows(`update purchases set status = 'paid' where id = 25`);
      expect(reason(await withdraw(25))).toBe('409 already');
      expect(await stands(25, paid)).toEqual(['paid', 1]);
    });
  });
});
