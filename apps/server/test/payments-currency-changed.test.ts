// SPDX-License-Identifier: MIT
/**
 * A PAYMENT AFTER THE APP'S CURRENCY WAS CHANGED, on SQLite, Postgres and
 * MySQL.
 *
 * A membership is charged in the currency it was sold in for as long as it
 * runs, and a pay page may be open while an admin changes the currency. Both
 * payments are taken, so both are written down, in the currency they were
 * taken in. A record that names its own currency keeps it: a payment in
 * another one is never written to it.
 *
 * Two currencies are never added up without a word: where the app's payments
 * table keeps no currency, or a record holds a payment in another one, the
 * payment is written down and flagged for a person.
 *
 * One refused by an older version is recorded by a person who manages
 * payments, once: pressed twice, or by two people at the same moment, it
 * writes one payment.
 */
import { validateManifest, type AppManifest } from '@adminium/manifest';
import { auditRepo, membershipsRepo, payableProfilesRepo, paymentAttemptsRepo, permissionsRepo, rolesRepo, snapshotsRepo, usersRepo, type MembershipSettings, type PayableRef, type PaymentAttempt } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { app as studio, periodPayable } from '../../../packages/manifest/test/memberships-fixture.js';
import { installMemberships } from '../src/memberships/install.js';
import { linkPeriodPaid, writeDue } from '../src/memberships/link.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { entryOf } from '../src/memberships/settle.js';
import { startMembership, type SignupDeps } from '../src/memberships/signup.js';
import { linkSealFromSecret, mintLink } from '../src/payments/links.js';
import { createPayableSources, resolvePayable } from '../src/payments/payables.js';
import { recordAgain } from '../src/payments/record-again.js';
import { recordAttempt, type RecordDeps } from '../src/payments/record.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.13' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, nullable: true });
const code = (ref: string, maxLength: number) => ({ ref, type: 'text', maxLength, nullable: true });

/** A table people pay, and its payments table: `own`, with a currency of its own; `kept`, whose payments keep theirs. */
function payableTable(ref: string, opts: { own?: boolean; kept?: boolean }): { tables: Doc[]; payable: Doc } {
  const payments = `${ref}_payments`;
  return {
    tables: [
      {
        ref,
        columns: [
          id,
          code('number', 20),
          money('total'),
          { ...money('paid'), rules: { rollup: { from: payments, via: 'record_id', sum: 'amount', balance: { column: 'balance', of: 'total' } } } },
          money('balance'),
          { ref: 'state', type: 'enum', enum: ['open', 'paid'], default: 'open' },
          ...(opts.own === true ? [code('currency', 3)] : []),
        ],
      },
      {
        ref: payments,
        columns: [id, { ref: 'record_id', type: 'fk', references: ref }, money('amount'), { ref: 'paid_at', type: 'timestamptz', nullable: true }, { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, ...(opts.kept === true ? [code('currency', 3)] : [])],
      },
    ],
    payable: {
      table: ref,
      label: 'number',
      amount: { column: 'total' },
      due: { column: 'balance' },
      currency: opts.own === true ? { column: 'currency' } : { connection: true },
      payments: { kind: 'table', table: payments, link: 'record_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', ...(opts.kept === true ? { currency: 'currency' } : {}) },
      status: { column: 'state', paid: 'paid', from: ['open'] },
      returnTo: '/',
    },
  };
}

const PARTS = [payableTable('tickets', {}), payableTable('orders', { kept: true }), payableTable('bills', { own: true, kept: true })];

function manifest(): Doc {
  const doc = studio();
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  (tables.find((one) => one['ref'] === 'payments')!['columns'] as Doc[]).push(code('currency', 3));
  tables.push(...PARTS.flatMap((part) => part.tables));
  const periods = periodPayable();
  doc['payments'] = { payables: [{ ...periods, payments: { ...(periods['payments'] as Doc), currency: 'currency' } }, ...PARTS.map((part) => part.payable)] };
  return doc;
}

const monthly: MembershipPlan = { key: '7', name: 'Monthly', amount: '30.00', currency: 'EUR', interval: 'month', intervalCount: 1, trialDays: 0, active: true, maxQuantity: 1, joiningFee: null, maxPeriods: null, minimumPeriods: null };

describe.each(LEGS)("a payment after the app's currency was changed — %s", (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let settings: MembershipSettings;
  let tableId: (ref: string) => string;
  const cookie: Record<string, string> = {};
  let n = 0;
  let customers = 0;

  const currencyIs = async (currency: string) => {
    await h.meta.db.updateTable('adminium_connections').set({ currency }).where('id', '=', h.connectionId).execute();
  };
  const sources = () => createPayableSources({ meta: h.meta, manager: h.manager });
  const deps = (): RecordDeps => ({ meta: h.meta, sources: sources(), app: served.composed.app as never });
  const ref = (table: string, key: string | number): PayableRef => ({ kind: 'profile', connectionId: h.connectionId, tableName: tableId(table), rowKey: String(key) });
  const attempts = () => paymentAttemptsRepo(h.meta);
  const byId = async (key: string) => (await attempts().byId(key))!;

  /** A payment asked for in one currency, and taken: in the same one unless said. */
  const taken = async (payable: PayableRef, amount: string, currency: string, took = currency): Promise<PaymentAttempt> => {
    n += 1;
    const made = (await attempts().create({ provider: 'payments-stripe', mode: 'live', accountId: 'acct', payable, payableLabel: `R-${payable.rowKey}`, amount, currency, linkId: null, nonce: `nonce-${dialect}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts().move(made.id, 'open', { providerRef: `cs_${dialect}_${String(n)}` });
    await attempts().move(made.id, 'succeeded', { takenAmount: amount, takenCurrency: took, paymentRef: `pi_${dialect}_${String(n)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    return made;
  };
  /** One refused for its currency, as an older version left it. */
  const refusedBefore = async (payable: PayableRef, amount: string, currency: string): Promise<PaymentAttempt> => {
    const made = await taken(payable, amount, currency);
    await attempts().move(made.id, 'recording', {});
    await attempts().move(made.id, 'record_refused', { problem: { code: 'CURRENCY_DIFFERS', message: `The payment service took ${currency}; the record is in USD.` } });
    return byId(made.id);
  };
  const paymentsOf = async (table: string, key: string | number) => (await h.rows(`select payment_ref, amount, currency from ${table}_payments where record_id = ${String(key)} order by id`)).map((row) => [row['payment_ref'], Number(row['amount']), row['currency']]);
  const press = (who: string, attempt: PaymentAttempt) => served.composed.app.inject({ method: 'POST', url: `/api/v1/payments/activity/attempts/${attempt.id}/record`, remoteAddress: '10.9.1.1', headers: who === '' ? {} : { cookie: cookie[who]! }, payload: {} });
  const rowOf = async (attempt: PaymentAttempt) => {
    const list = await served.composed.app.inject({ method: 'GET', url: '/api/v1/payments/activity?limit=100', remoteAddress: '10.9.1.1', headers: { cookie: cookie['owner']! } });
    expect(list.statusCode, list.body).toBe(200);
    return (list.json() as { data: { rows: { id: string; recordable: boolean; flag: { code: string } | null }[] } }).data.rows.find((row) => row.id === attempt.id)!;
  };

  const signup = (): SignupDeps => ({ meta: h.meta, sources: sources(), app: served.composed.app as never, subscriptionFor: async () => ({ ok: false, code: 'NOT_INSTALLED', message: 'no' }) as never, enqueue: async () => undefined, secret: TEST_SECRET });
  /** A member who joined at 30.00 EUR a month, their first period due. */
  const member = async () => {
    customers += 1;
    const customerKey = String(customers);
    await h.rows(`insert into customers (id, name, email) values (${customerKey}, 'Member ${customerKey}', 'member${customerKey}@example.com')`);
    const entry = (await entryOf(settings))!;
    const started = await startMembership(signup(), { connectionId: h.connectionId, appKey: 'studio', entry, settings, customerKey, email: `member${customerKey}@example.com`, locale: null, plan: monthly, way: 'link', quantity: 1, legal: { version: '2026-11', acceptedAt: Date.now(), earlyStart: false }, mode: 'live', rehearsedBy: null, service: 'demo', successUrl: '', cancelUrl: '' });
    if (!started.ok || started.next !== 'pay') throw new Error(JSON.stringify(started));
    return { entry, periodKey: started.periodKey, membership: async () => (await membershipsRepo(h.meta).get(started.membershipId))! };
  };
  const periodPayments = async (key: string) => (await h.rows(`select payment_ref, amount, currency from payments where period_id = ${key}`)).map((row) => [row['payment_ref'], Number(row['amount']), row['currency']]);

  beforeAll(async () => {
    if (!available) return;
    const { memberships: _word, ...plain } = manifest();
    h = await installInvoicing(dialect, plain);
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    tableId = (one) => tables.find((table) => table.name === one)?.id ?? one;
    await installMemberships({ meta: h.meta, manifest: parsed.manifest as AppManifest, connectionId: h.connectionId, realId: (one) => tables.find((table) => table.name === one)?.id ?? null, payables: { written: ['payable:membership_periods'], skipped: [] }, at: Date.now() });
    await mailReady(h.meta);
    await currencyIs('EUR');
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active) values (7, 'Monthly', 30.00, 'month', 1, null, ${dialect === 'postgres' ? 'true' : '1'})`);
    const [made] = await membershipsRepo(h.meta).settingsOfApp(h.connectionId, 'studio');
    settings = (await membershipsRepo(h.meta).changeSettings(made!.id, made!.version, { ways: ['provider', 'link'], enabled: true, failedRule: 'lock' }, null))!;
    for (const profile of await payableProfilesRepo(h.meta).list(h.connectionId)) await payableProfilesRepo(h.meta).update(profile.id, { enabled: true });
    served = await servePublic(h, null);
    const roles = rolesRepo(h.meta);
    const books = await roles.create({ slug: 'books', name: 'Bookkeeper' });
    await permissionsRepo(h.meta).grant(books.id, 'system', 'payments.view', { allowed: true });
    const desk = await roles.create({ slug: 'desk', name: 'Payments desk' });
    for (const right of ['payments.view', 'payments.manage']) await permissionsRepo(h.meta).grant(desk.id, 'system', right, { allowed: true });
    for (const [who, role] of [['owner', (await roles.findBySlug('super-admin'))!.id], ['desk', desk.id], ['books', books.id]] as const) {
      const user = await usersRepo(h.meta).create({ email: `${who}@studio.test`, name: who, passwordHash: await adminPasswordHash() });
      await roles.assignToUser(user.id, role);
      const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.9.1.1', payload: { email: `${who}@studio.test`, password: ADMIN_PASSWORD } });
      expect(login.statusCode, login.body).toBe(200);
      cookie[who] = sessionCookie(login.headers['set-cookie']);
    }
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
  });
  beforeEach(async () => {
    if (available) await currencyIs('EUR');
  });

  it.skipIf(!available)("writes a membership's next payment down in the currency it was sold in, and the member goes on", async () => {
    const one = await member();
    const first = await taken(ref('membership_periods', one.periodKey), '30.00', 'EUR');
    expect(await recordAttempt(deps(), first.id)).toMatchObject({ state: 'recorded' });
    expect(await linkPeriodPaid(signup(), first.id)).toBe('moved');
    const before = await one.membership();

    // The business moves to dollars; the member's service goes on charging euros.
    await currencyIs('USD');
    const next = await writeDue(signup(), one.entry, before, { kind: 'period', amount: '30.00', startsAt: before.paidThrough!, endsAt: before.paidThrough! + 30 * 86_400_000 }, Date.now());
    const second = await taken(ref('membership_periods', next.periodKey!), '30.00', 'EUR');
    expect(await recordAttempt(deps(), second.id)).toMatchObject({ state: 'recorded' });
    expect(await linkPeriodPaid(signup(), second.id)).toBe('moved');
    expect(await periodPayments(next.periodKey!)).toEqual([[second.id, 30, 'EUR']]);
    expect((await h.rows(`select state from membership_periods where id = ${next.periodKey!}`))[0]).toMatchObject({ state: 'paid' });
    expect((await one.membership()).paidThrough!).toBeGreaterThan(before.paidThrough!);
    // Its payments keep their currency: nothing to look at.
    expect(attemptFlag(await byId(second.id))).toBeNull();
  });

  it.skipIf(!available)("asks a member who pays by link in the membership's currency, whatever the app's is now", async () => {
    const one = await member();
    await currencyIs('USD');
    const period = ref('membership_periods', one.periodKey);
    expect(await resolvePayable(sources(), period)).toMatchObject({ currency: 'EUR', appCurrency: 'USD', total: '30.00', due: '30.00', refusal: null });
    const { token } = await mintLink(h.meta, linkSealFromSecret(TEST_SECRET), { payable: period, mode: 'live', createdBy: null });
    const page = (await served.composed.app.inject({ method: 'GET', url: `/pay/api/${token}`, remoteAddress: '10.9.1.2' })).json() as { payable: Record<string, unknown> };
    expect(JSON.stringify(page.payable)).toContain('EUR');
    expect(JSON.stringify(page.payable)).not.toContain('USD');
    const paid = await taken(period, '30.00', 'EUR');
    expect(await recordAttempt(deps(), paid.id)).toMatchObject({ state: 'recorded' });
    expect(await periodPayments(one.periodKey)).toEqual([[paid.id, 30, 'EUR']]);
    // Somebody joining today is asked in dollars, and a payment in euros is none of theirs.
    const started = await member();
    await h.meta.db.updateTable('adminium_membership_periods').set({ currency: 'USD' }).where('periodKey', '=', started.periodKey).execute();
    const wrong = await taken(ref('membership_periods', started.periodKey), '30.00', 'EUR');
    expect(await recordAttempt(deps(), wrong.id)).toMatchObject({ state: 'record_refused', problem: { code: 'CURRENCY_DIFFERS' } });
    expect(await periodPayments(started.periodKey)).toEqual([]);
  });

  it.skipIf(!available)('writes a payment down that was begun before the change, and says so where the app keeps no currency with it', async () => {
    await h.rows(`insert into tickets (id, number, total, paid, balance, state) values (1, 'T-1', 12.00, 0, 12.00, 'open')`);
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (1, 'O-1', 12.00, 0, 12.00, 'open')`);
    const ticket = await taken(ref('tickets', 1), '12.00', 'EUR');
    const order = await taken(ref('orders', 1), '12.00', 'EUR');
    await currencyIs('USD');
    // Anybody paying now is asked in dollars.
    expect(await resolvePayable(sources(), ref('tickets', 1))).toMatchObject({ currency: 'USD' });
    expect(await recordAttempt(deps(), ticket.id)).toMatchObject({ state: 'recorded' });
    expect(await recordAttempt(deps(), order.id)).toMatchObject({ state: 'recorded' });
    expect(await h.rows('select payment_ref from tickets_payments where record_id = 1')).toEqual([{ payment_ref: ticket.id }]);
    expect((await h.rows('select state from tickets where id = 1'))[0]).toMatchObject({ state: 'paid' });
    expect(await paymentsOf('orders', 1)).toEqual([[order.id, 12, 'EUR']]);
    expect(attemptFlag(await byId(ticket.id))).toMatchObject({ code: 'other-currency', message: expect.stringContaining('USD') });
    expect(attemptFlag(await byId(order.id))).toBeNull();
    // Nothing is flagged where nothing was changed.
    await h.rows(`insert into tickets (id, number, total, paid, balance, state) values (2, 'T-2', 5.00, 0, 5.00, 'open')`);
    const plain = await taken(ref('tickets', 2), '5.00', 'USD');
    expect(await recordAttempt(deps(), plain.id)).toMatchObject({ state: 'recorded' });
    expect(attemptFlag(await byId(plain.id))).toBeNull();
  });

  it.skipIf(!available)('flags a record that holds payments in two currencies', async () => {
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (2, 'O-2', 20.00, 0, 20.00, 'open')`);
    const deposit = await taken(ref('orders', 2), '8.00', 'EUR');
    expect(await recordAttempt(deps(), deposit.id)).toMatchObject({ state: 'recorded' });
    await currencyIs('USD');
    const rest = await taken(ref('orders', 2), '12.00', 'USD');
    expect(await recordAttempt(deps(), rest.id)).toMatchObject({ state: 'recorded' });
    expect(await paymentsOf('orders', 2)).toEqual([[deposit.id, 8, 'EUR'], [rest.id, 12, 'USD']]);
    expect(attemptFlag(await byId(deposit.id))).toBeNull();
    expect(attemptFlag(await byId(rest.id))).toMatchObject({ code: 'other-currency', message: expect.stringContaining('EUR') });
  });

  it.skipIf(!available)('never writes money to a record that names another currency itself, nor money taken in another than was asked', async () => {
    await h.rows(`insert into bills (id, number, total, paid, balance, state, currency) values (1, 'B-1', 40.00, 0, 40.00, 'open', 'EUR'), (2, 'B-2', 40.00, 0, 40.00, 'open', 'EUR')`);
    const kept = await taken(ref('bills', 1), '40.00', 'EUR');
    await currencyIs('USD');
    expect(await recordAttempt(deps(), kept.id)).toMatchObject({ state: 'recorded' });
    const moved = await taken(ref('bills', 2), '40.00', 'EUR');
    await h.rows(`update bills set currency = 'USD' where id = 2`);
    expect(await recordAttempt(deps(), moved.id)).toMatchObject({ state: 'record_refused', problem: { code: 'CURRENCY_DIFFERS' } });
    expect(await paymentsOf('bills', 2)).toEqual([]);
    // Pressed all the same: still refused, still open, nothing written.
    const pressed = await press('desk', moved);
    expect(pressed.json()).toEqual({ data: { state: 'refused', reason: 'CURRENCY_DIFFERS' } });
    expect(await rowOf(moved)).toMatchObject({ recordable: true, flag: { code: 'amount-differs' } });
    expect(await paymentsOf('bills', 2)).toEqual([]);

    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (3, 'O-3', 9.00, 0, 9.00, 'open')`);
    const other = await taken(ref('orders', 3), '9.00', 'USD', 'EUR');
    expect(await recordAttempt(deps(), other.id)).toMatchObject({ state: 'record_refused', problem: { code: 'CURRENCY_DIFFERS' } });
    expect((await rowOf(other)).recordable).toBe(false);
    expect((await press('desk', other)).statusCode).toBe(409);
    expect(await paymentsOf('orders', 3)).toEqual([]);
  });

  it.skipIf(!available)('records one refused before by the press of a person who manages payments, and only once', async () => {
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (4, 'O-4', 15.00, 0, 15.00, 'open')`);
    const old = await refusedBefore(ref('orders', 4), '15.00', 'EUR');
    await currencyIs('USD');
    expect(await rowOf(old)).toMatchObject({ recordable: true, flag: { code: 'amount-differs' } });
    expect((await press('', old)).statusCode).toBe(401);
    expect((await press('books', old)).statusCode).toBe(403);
    expect(await paymentsOf('orders', 4)).toEqual([]);

    const pressed = await press('desk', old);
    expect(pressed.statusCode, pressed.body).toBe(200);
    expect(pressed.json()).toEqual({ data: { state: 'recorded', reason: null } });
    expect(await paymentsOf('orders', 4)).toEqual([[old.id, 15, 'EUR']]);
    expect((await h.rows('select state from orders where id = 4'))[0]).toMatchObject({ state: 'paid' });
    expect(await rowOf(old)).toMatchObject({ recordable: false, flag: null });
    const again = await press('owner', old);
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ error: { details: { reason: 'NOT_OPEN' } } });
    expect(await paymentsOf('orders', 4)).toHaveLength(1);
    const written = await auditRepo(h.meta).list({ action: 'payments.attempt.recorded' });
    expect(written.filter((entry) => (entry.changes?.after as { attemptId?: string } | undefined)?.attemptId === old.id)).toMatchObject([{ actorLabel: 'desk', category: 'payments', changes: { after: { amount: '15.00', currency: 'EUR', state: 'recorded' } } }]);
  });

  it.skipIf(!available)('writes one payment when two people press it at the same moment', async () => {
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (5, 'O-5', 15.00, 0, 15.00, 'open')`);
    const old = await refusedBefore(ref('orders', 5), '15.00', 'EUR');
    await currencyIs('USD');
    const both = await Promise.all([press('desk', old), press('owner', old), press('desk', old)]);
    expect(both.map((reply) => reply.statusCode).sort()).toEqual([200, 409, 409]);
    expect(await paymentsOf('orders', 5)).toEqual([[old.id, 15, 'EUR']]);
    expect((await byId(old.id)).state).toBe('recorded');
  });

  it.skipIf(!available)('records nothing that was given back, looked after by hand, or paid another way meanwhile', async () => {
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (6, 'O-6', 15.00, 0, 15.00, 'open'), (7, 'O-7', 15.00, 0, 15.00, 'open'), (8, 'O-8', 15.00, 0, 15.00, 'open'), (9, 'O-9', 15.00, 0, 15.00, 'open')`);
    const given = await refusedBefore(ref('orders', 6), '15.00', 'EUR');
    expect(await attempts().commitRefund(given.id, given.refundCommitted, '15.00')).toBe(true);
    const looked = await refusedBefore(ref('orders', 7), '15.00', 'EUR');
    await served.composed.app.inject({ method: 'POST', url: `/api/v1/payments/activity/attempts/${looked.id}/check`, remoteAddress: '10.9.1.1', headers: { cookie: cookie['owner']! }, payload: { note: 'Typed in by hand.' } });
    for (const one of [given, looked]) {
      expect((await rowOf(one)).recordable).toBe(false);
      expect((await press('desk', one)).statusCode).toBe(409);
      // The claim itself refuses it too, whoever calls.
      expect(await attempts().recordAgain(one.id, 'CURRENCY_DIFFERS')).toBe('not-open');
    }
    // Another payment of the same order is on its way.
    const beside = await refusedBefore(ref('orders', 8), '15.00', 'EUR');
    await attempts().create({ provider: 'payments-stripe', mode: 'live', accountId: 'acct', payable: ref('orders', 8), payableLabel: 'O-8', amount: '15.00', currency: 'EUR', linkId: null, nonce: `beside-${dialect}`.padEnd(22, 'x'), createdBy: null });
    const busy = await press('desk', beside);
    expect(busy.statusCode).toBe(409);
    expect(busy.json()).toMatchObject({ error: { details: { reason: 'BUSY' } } });
    expect((await byId(beside.id)).state).toBe('record_refused');
    // The order was paid at the desk since: refused for that reason now, and no longer offered.
    const late = await refusedBefore(ref('orders', 9), '15.00', 'EUR');
    await h.rows(`update orders set paid = 15.00, balance = 0, state = 'paid' where id = 9`);
    expect((await press('desk', late)).json()).toEqual({ data: { state: 'refused', reason: 'ALREADY_PAID' } });
    expect((await rowOf(late)).recordable).toBe(false);
    for (const key of [6, 7, 8, 9]) expect(await paymentsOf('orders', key)).toEqual([]);
  });

  it.skipIf(!available)('a press whose write failed is finished by the next run, once', async () => {
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (10, 'O-10', 15.00, 0, 15.00, 'open')`);
    const old = await refusedBefore(ref('orders', 10), '15.00', 'EUR');
    await currencyIs('USD');
    const failing: RecordDeps = { ...deps(), faults: { afterWrite: async () => Promise.reject(new Error('the server stopped')) } };
    expect(await recordAgain(failing, old.id)).toEqual({ state: 'waits' });
    expect((await byId(old.id)).state).toBe('recording');
    expect(await recordAgain(deps(), old.id)).toEqual({ state: 'not-open' });
    expect(await recordAttempt(deps(), old.id)).toMatchObject({ state: 'recorded', already: true });
    expect(await paymentsOf('orders', 10)).toEqual([[old.id, 15, 'EUR']]);
  });
});
