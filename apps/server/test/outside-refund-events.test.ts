// SPDX-License-Identifier: MIT
/**
 * A REFUND GIVEN OUTSIDE BECOMES A DATED MONEY EVENT (plan 92 LA55), on
 * SQLite, Postgres and MySQL. A purchase paid by bank and recorded by hand;
 * the business gives some of it back, in cash, and writes it down. One
 * `refund` event of the app's events table about the payment row, by a
 * person (`staff`), dated the day it was given, with the amount; the payment
 * row's `refunded` follows; and a ledger's posting on the events table hears
 * it as it hears an online refund's event (an earnings line given back). Two
 * partial refunds never come to more than the payment, also when asked at
 * once; an online payment is refunded through its service, never here.
 */
import { payableProfilesRepo, paymentAttemptsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { paymentRowsOf } from '../src/crud/payment-rows.js';
import { createPayableSources } from '../src/payments/payables.js';
import { onlineAttemptOf } from '../src/payments/taken-online.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { ConflictError } from '../src/errors.js';
import { OutsideRefundRefused, recordOutsideRefund } from '../src/payments/money-events.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { sayHandWays } from './hand-ways.helpers.js';
import { servePublic } from './public-lane.helpers.js';
import { ledgerWorld, type LedgerWorld } from './ledger.helpers.js';

/** A posting of each money event, as an earnings ledger's refund posting is: one receipt per event, on its create. */
const HEARS = { id: 'refund', into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' }, map: { account: 'payment_id', quantity: 'amount' }, post: { on: { create: true } } };
const ACTOR = { kind: 'user' as const, id: 'usr_cara', label: 'Cara' };

describe.each(LEGS)('a refund given outside, as a money event — %s', (dialect, available) => {
  let w: LedgerWorld;
  let deps: Parameters<typeof recordOutsideRefund>[0];
  let purchasesId = '';
  let elsewhere = '';
  let paymentsId = '';
  const refOf = (purchase: number) => ({ kind: 'profile' as const, connectionId: w.h.connectionId, tableName: purchasesId, rowKey: String(purchase) });
  const refund = (purchase: number, payment: number, amount: string, day = '2026-03-03') =>
    recordOutsideRefund(deps, { ref: refOf(purchase), paymentKey: `row:${String(payment)}`, amount, at: Date.parse(`${day}T12:00:00Z`), actor: ACTOR });
  const refusal = async (promise: Promise<unknown>): Promise<string> => {
    try {
      await promise;
      return 'none';
    } catch (error) {
      if (error instanceof OutsideRefundRefused) return error.reason;
      throw error;
    }
  };
  const events = async (payment: number) =>
    (await w.h.rows(`SELECT ref, kind, amount, source, currency FROM money_events WHERE payment_id = ${String(payment)} ORDER BY id`)).map((row) => ({ ...row, amount: Number(row['amount']) }));
  const refunded = async (payment: number) => Number((await w.h.rows(`SELECT refunded FROM payments WHERE id = ${String(payment)}`))[0]!['refunded']);
  const receipts = async (payment: number) => {
    const ids = new Set((await w.h.rows(`SELECT id FROM money_events WHERE payment_id = ${String(payment)}`)).map((row) => String(row['id'])));
    return (await w.h.rows(`SELECT source_row FROM ledger_kit_postings WHERE posting = 'refund'`)).filter((row) => ids.has(String(row['source_row']))).length;
  };

  beforeAll(async () => {
    if (!available) return;
    w = await ledgerWorld(
      dialect,
      {
        purchases: { columns: 'total DECIMAL(10,2) NULL, balance DECIMAL(10,2) NULL', postings: [] },
        payments: { columns: 'purchase_id INT NOT NULL, amount DECIMAL(10,2) NOT NULL, method VARCHAR(20) NULL, payment_ref VARCHAR(64) NULL UNIQUE, paid_on DATE NULL, refunded DECIMAL(10,2) NULL', postings: [] },
        money_events: {
          columns: 'payment_id INT NOT NULL, ref VARCHAR(120) NOT NULL UNIQUE, kind VARCHAR(20) NOT NULL, amount DECIMAL(10,2) NOT NULL, at TIMESTAMP NULL, currency VARCHAR(3) NULL, source VARCHAR(16) NULL',
          postings: [HEARS],
        },
      },
      undefined,
      async (h, idOf) => {
        purchasesId = idOf('purchases');
        paymentsId = idOf('payments');
        const made = await payableProfilesRepo(h.meta).create({
          connectionId: h.connectionId,
          tableName: idOf('purchases'),
          ownerApp: null,
          createdBy: null,
          mapping: {
            label: null,
            amount: { column: 'total', unit: 'units' },
            currency: { fixed: 'EUR' },
            due: { column: 'balance' },
            payments: {
              kind: 'table',
              table: idOf('payments'),
              link: 'purchase_id',
              amount: 'amount',
              date: 'paid_on',
              method: { column: 'method', values: { bank: 'bank', cash: 'cash', '*': 'online' } },
              note: null,
              voided: null,
              reference: 'payment_ref',
              refunded: 'refunded',
              events: { table: idOf('money_events'), payment: 'payment_id', ref: 'ref', kind: 'kind', amount: 'amount', at: 'at', currency: 'currency', source: 'source' },
              amountUnit: 'units',
            },
            status: null,
            customerEmail: null,
            customerCountry: null,
            pageFields: [],
          } as never,
        });
        expect(made).not.toBeNull();
      },
    );
    deps = { meta: w.h.meta, sources: createPayableSources({ meta: w.h.meta, manager: w.h.manager }), writes: w.writes };
    await w.h.rows(`INSERT INTO purchases (id, total, balance) VALUES (1, 40.00, 0.00), (2, 40.00, 0.00), (3, 40.00, 0.00), (4, 40.00, 0.00), (5, 40.00, 0.00), (6, 40.00, 0.00), (7, 40.00, 0.00), (8, 40.00, 0.00), (9, 40.00, 0.00)`);
    // Taken by a payment service: an attempt recorded into a payment row, the service's charge named.
    const attempts = paymentAttemptsRepo(w.h.meta);
    const tookOnline = async (purchase: number, row: number): Promise<string> => {
      const made = (await attempts.create({ provider: 'stripe', mode: 'live', accountId: null, payable: refOf(purchase), payableLabel: `Purchase ${String(purchase)}`, amount: '40.00', currency: 'EUR', linkId: null, nonce: `n-${String(purchase)}-${String(row)}`, createdBy: null }))!;
      for (const [to, patch] of [['open', {}], ['succeeded', { paymentRef: `pi_${made.id}` }], ['recording', {}], ['recorded', { recordedKey: `row:${paymentsId}:${String(row)}` }]] as const) expect(await attempts.move(made.id, to, patch)).toBe(true);
      return made.id;
    };
    const online = await tookOnline(4, 4);
    // Another purchase's, recorded into a payment row that is not here: its id is what a forged reference copies.
    elsewhere = await tookOnline(9, 99);
    const reverse = await tookOnline(8, 8);
    expect(reverse).not.toBe(online);
    // By bank, by hand (Payments' own reference), by hand with none, at the same moment, one taken online; a bank
    // transfer recorded at the desk under the bank's own reference; one at the desk whose typed reference reads like
    // another payment's attempt; and one taken online whose reference column says it was by hand.
    await w.h.rows(
      `INSERT INTO payments (id, purchase_id, amount, method, payment_ref, paid_on, refunded) VALUES (1, 1, 40.00, 'bank', 'hand_0123456789abcdef', '2026-02-01', 0), (2, 2, 40.00, 'cash', NULL, '2026-02-01', 0), (3, 3, 40.00, 'bank', 'hand_fedcba9876543210', '2026-02-01', 0), (4, 4, 40.00, 'online', '${online}', '2026-02-01', 0), (5, 5, 40.00, 'cash', NULL, '2026-02-01', 0), (6, 6, 40.00, 'bank', 'SEPA-2026-0042', '2026-02-01', 0), (7, 7, 40.00, 'bank', '${elsewhere}', '2026-02-01', 0), (8, 8, 40.00, 'online', 'hand_forged000000000', '2026-02-01', 0)`,
    );
    // The ledger's accounts the postings count on: one a payment.
    for (const id of [1, 2, 3, 4, 5, 6, 7, 8]) await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (${String(id)}, 'Payment ${String(id)}', 100, 0, 100, ${w.flag(true)}, 0)`);
  }, 240_000);
  afterAll(async () => {
    if (available) await w.close();
  });

  it.skipIf(!available)('writes one dated refund event by a person, moves the payment\'s refunded, and the ledger\'s posting hears it', async () => {
    const done = await refund(1, 1, '15.00');
    expect(done).toEqual({ ref: 'outside-refund:1:1', refunded: '15.00', left: '25.00' });
    expect(await events(1)).toEqual([{ ref: 'outside-refund:1:1', kind: 'refund', amount: 15, source: 'staff', currency: 'EUR' }]);
    expect(await refunded(1)).toBe(15);
    expect(await receipts(1)).toBe(1);
  });

  it.skipIf(!available)('takes a second partial refund up to what is left, and nothing past it', async () => {
    expect((await refund(1, 1, '25.00')).left).toBe('0.00');
    expect(await refusal(refund(1, 1, '0.01'))).toBe('MORE_THAN_LEFT');
    expect((await events(1)).map((one) => one.amount)).toEqual([15, 25]);
    expect(await refunded(1)).toBe(40);
    expect(await receipts(1)).toBe(2);
    // A payment with no reference at all is one recorded by hand too.
    expect(await refusal(refund(2, 2, '40.01'))).toBe('MORE_THAN_LEFT');
    expect((await refund(2, 2, '40.00')).refunded).toBe('40.00');
  });

  it.skipIf(!available)('never comes to more than the payment when two refunds are asked at once', async () => {
    const both = await Promise.allSettled([refund(3, 3, '30.00'), refund(3, 3, '30.00')]);
    expect(both.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
    const refused = both.find((one) => one.status === 'rejected') as PromiseRejectedResult;
    expect((refused.reason as OutsideRefundRefused).reason).toBe('MORE_THAN_LEFT');
    expect((await events(3)).map((one) => one.amount)).toEqual([30]);
    expect(await refunded(3)).toBe(30);
  });

  it.skipIf(!available)('writes neither the event nor the total when the app refuses the total', async () => {
    // The app's own limit or lock on the payment's row: asked before the event is written, so no half of it stands.
    const real = createWriteService(writeStores(w.h.meta));
    const update = vi.fn(() => Promise.reject(new ConflictError('That is more than the balance.', 'BALANCE_EXCEEDED')));
    await expect(recordOutsideRefund({ ...deps, writes: { ...real, update } as never }, { ref: refOf(5), paymentKey: 'row:5', amount: '10.00', at: Date.parse('2026-03-03T12:00:00Z'), actor: ACTOR })).rejects.toMatchObject({ code: 'BALANCE_EXCEEDED' });
    expect(update).toHaveBeenCalledTimes(1);
    expect(await events(5)).toEqual([]);
    expect(await refunded(5)).toBe(0);
  });

  it.skipIf(!available)('refuses a payment taken online, one of another record, and no amount', async () => {
    expect(await refusal(refund(4, 4, '10.00'))).toBe('ONLINE');
    expect(await events(4)).toEqual([]);
    expect(await refusal(refund(2, 1, '1.00'))).toBe('NO_PAYMENT');
    expect(await refusal(refund(3, 3, '0'))).toBe('AMOUNT');
  });

  it.skipIf(!available)('takes a bank transfer recorded at the desk under the bank\'s own reference: online is how it was taken, not what it says', async () => {
    const made = await refund(6, 6, '15.00');
    expect(made.ref).toBe('outside-refund:6:1');
    expect(await events(6)).toEqual([{ ref: 'outside-refund:6:1', kind: 'refund', amount: 15, source: 'staff', currency: 'EUR' }]);
    expect(await refunded(6)).toBe(15);
  });

  it.skipIf(!available)('is never fooled by a reference: one that reads like an attempt makes no desk payment online, nor one that reads by hand an online one', async () => {
    expect(elsewhere).not.toBe('');
    expect((await refund(7, 7, '5.00')).ref).toBe('outside-refund:7:1');
    expect(await refusal(refund(8, 8, '5.00'))).toBe('ONLINE');
    expect(await events(8)).toEqual([]);
    // The app's refund rows ask the service by the same test: a typed reference sends nothing back on the payment it copies.
    const asked = (connectionId: string, table: string, rowKey: string) => onlineAttemptOf(w.h.meta, { connectionId, table, payable: null, rowKey, reference: elsewhere });
    expect(await asked(w.h.connectionId, paymentsId, '7')).toBeNull();
    expect(await asked(w.h.connectionId, paymentsId, '99')).not.toBeNull();
    // Another table's row of that key, and another connection's attempt, are never this payment.
    expect(await asked(w.h.connectionId, purchasesId, '99')).toBeNull();
    expect(await asked('other', paymentsId, '99')).toBeNull();
  });

  it.skipIf(!available)('lets staff change a payment taken at the desk, whatever its reference, and keeps one a service took as it was', async () => {
    const guarded = w.service(null, { paymentRows: paymentRowsOf(w.h.meta) });
    const staff = { origin: 'dashboard' as const, hops: 0, actor: ACTOR, request: null };
    for (const id of [6, 7]) await w.update('payments', id, { paid_on: '2026-02-02' }, staff, guarded);
    expect((await w.h.rows('SELECT id FROM payments WHERE id IN (6, 7) ORDER BY id')).length).toBe(2);
    for (const id of [4, 8]) {
      const said = await w.update('payments', id, { paid_on: '2026-02-02' }, staff, guarded).then(
        () => 'saved',
        (error: unknown) => (error as { details?: { reason?: string } }).details?.reason ?? String(error),
      );
      expect(said).toBe('online-payment');
    }
  });

  it.skipIf(!available)('is asked by a person on the record\'s payments, through the whole server', async () => {
    // The composed server loads the kit's deciding file from the harness's own store, as a developer's server does.
    const trusted = process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'ledger-kit';
    const served = await servePublic(w.h as never, null, { ADMINIUM_DATA_DIR: w.h.dataDir });
    try {
      const user = await usersRepo(w.h.meta).create({ email: `desk-${dialect}@refund.dev`, name: 'Desk', passwordHash: await adminPasswordHash() });
      await rolesRepo(w.h.meta).assignToUser(user.id, (await rolesRepo(w.h.meta).findBySlug('super-admin'))!.id);
      const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.5.0.1', payload: { email: user.email, password: ADMIN_PASSWORD } });
      expect(login.statusCode, login.body).toBe(200);
      const cookie = sessionCookie(login.headers['set-cookie']);
      const ask = (recordId: string, payment: string, amount: string) =>
        served.composed.app.inject({ method: 'POST', url: '/api/v1/payments/record-refund', headers: { cookie }, payload: { connectionId: w.h.connectionId, table: purchasesId, recordId, payment, amount, refundedOn: '2026-03-04' } });
      const given = await ask('5', 'row:5', '12.50');
      expect(given.statusCode, given.body).toBe(200);
      expect((given.json() as { data: unknown }).data).toEqual({ ref: 'outside-refund:5:1', refunded: '12.50', left: '27.50' });
      expect(await events(5)).toEqual([{ ref: 'outside-refund:5:1', kind: 'refund', amount: 12.5, source: 'staff', currency: 'EUR' }]);
      const past = await ask('5', 'row:5', '30.00');
      expect(past.statusCode).toBe(422);
      expect(past.body).toContain('MORE_THAN_LEFT');
      const online = await ask('4', 'row:4', '1.00');
      expect(online.statusCode).toBe(422);
      expect(online.body).toContain('ONLINE');
      // Where an app says which ways this business has, a refund says which it was, and never one it has not.
      const by = (over: Record<string, unknown>) =>
        served.composed.app.inject({ method: 'POST', url: '/api/v1/payments/record-refund', headers: { cookie }, payload: { connectionId: w.h.connectionId, table: purchasesId, recordId: '5', payment: 'row:5', amount: '1.00', refundedOn: '2026-03-04', ...over } });
      await sayHandWays(w.h.meta, ['bank-transfer', 'till-receipt']);
      expect((await by({})).json()).toMatchObject({ error: { details: { field: 'way', reason: 'HAND_WAY', ways: ['bank-transfer', 'till-receipt'] } } });
      expect((await by({ way: 'cash' })).json()).toMatchObject({ error: { details: { reason: 'HAND_WAY' } } });
      expect((await by({ way: 'till-receipt' })).json()).toMatchObject({ error: { details: { reason: 'RECEIPT' } } });
      expect(await events(5)).toHaveLength(1);
      expect((await by({ way: 'bank-transfer' })).statusCode).toBe(200);
      expect(await events(5)).toHaveLength(2);
      await sayHandWays(w.h.meta, null);
      // The ledger's posting heard the refund through the server's own writer too.
      expect(await receipts(5)).toBe(2);
    } finally {
      await served.close();
      if (trusted === undefined) delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
      else process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = trusted;
    }
  });
});
