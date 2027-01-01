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
import { changePlan, previewUpgrade } from '../src/memberships/actions.js';
import { linkPeriodPaid, readPlan, renewLink, writeDue } from '../src/memberships/link.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { entryOf, settleMembership } from '../src/memberships/settle.js';
import { movePrice } from '../src/memberships/staff.js';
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

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.14' }));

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
  // As the released apps do: a period says which plan it is for.
  (tables.find((one) => one['ref'] === 'membership_periods')!['columns'] as Doc[]).push({ ref: 'plan_id', type: 'fk', references: 'membership_plans', nullable: true });
  const words = [doc['memberships']].flat() as { periods: Doc }[];
  for (const word of words) word.periods['plan'] = 'plan_id';
  doc['compatibility'] = { ...(doc['compatibility'] as Doc), minAdminiumVersion: '0.4.0-rc.14' };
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
    const made = (await attempts().create({ provider: 'payments-stripe', mode: 'live', accountId: 'acct', payable, payableLabel: (await resolvePayable(sources(), payable))?.label ?? payable.rowKey, amount, currency, linkId: null, nonce: `nonce-${dialect}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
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
  const actionDeps = () => signup() as never;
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
    // Asked in another currency than the membership's, before it was asked in its own: written down as it was taken, and a person is told.
    const started = await member();
    await h.meta.db.updateTable('adminium_membership_periods').set({ currency: 'USD' }).where('periodKey', '=', started.periodKey).execute();
    const wrong = await taken(ref('membership_periods', started.periodKey), '30.00', 'EUR');
    expect(await recordAttempt(deps(), wrong.id)).toMatchObject({ state: 'recorded' });
    expect(await periodPayments(started.periodKey)).toEqual([[wrong.id, 30, 'EUR']]);
    expect(attemptFlag(await byId(wrong.id))).toMatchObject({ code: 'other-currency', message: expect.stringContaining('agreed in USD') });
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
    expect(written.filter((entry) => (entry.changes?.after as { attemptId?: string } | undefined)?.attemptId === old.id).sort((a, b) => a.createdAt - b.createdAt)).toMatchObject([
      { actorLabel: 'desk', category: 'payments', changes: { after: { amount: '15.00', currency: 'EUR', state: 'recorded', reason: null } } },
      { actorLabel: 'owner', category: 'payments', changes: { after: { state: 'refused', reason: 'NOT_OPEN' } } },
    ]);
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

  /** A member whose first period is paid, in euros. */
  const paidMember = async () => {
    const one = await member();
    const first = await taken(ref('membership_periods', one.periodKey), '30.00', 'EUR');
    await recordAttempt(deps(), first.id);
    await linkPeriodPaid(signup(), first.id);
    return one;
  };
  const planPrice = async (price: string) => h.rows(`update membership_plans set price = ${price} where id = 7`);
  const plus = async (price: string) => {
    if ((await h.rows('select id from membership_plans where id = 8')).length > 0) await h.rows(`update membership_plans set price = ${price} where id = 8`);
    else await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active) values (8, 'Plus', ${price}, 'month', 1, null, ${dialect === 'postgres' ? 'true' : '1'})`);
  };
  /** Their next period, written, and what it asks for. */
  const renewed = async (one: Awaited<ReturnType<typeof member>>) => {
    const now = await one.membership();
    const outcome = await renewLink(signup(), one.entry, now, 30, now.paidThrough! - 86_400_000);
    const due = (await membershipsRepo(h.meta).periodsOf(now.id)).find((period) => period.state === 'due');
    return { outcome, due, asks: due === undefined ? null : await resolvePayable(sources(), ref('membership_periods', due.periodKey!)) };
  };

  it.skipIf(!available)('writes down a period asked in the new currency by an older version, and says so', async () => {
    const one = await member();
    await currencyIs('USD');
    const inFlight = await taken(ref('membership_periods', one.periodKey), '30.00', 'USD');
    expect(await recordAttempt(deps(), inFlight.id)).toMatchObject({ state: 'recorded' });
    expect(await periodPayments(one.periodKey)).toEqual([[inFlight.id, 30, 'USD']]);
    expect(attemptFlag(await byId(inFlight.id))).toMatchObject({ code: 'other-currency', message: expect.stringContaining('agreed in EUR') });
    const two = await member();
    const before = await refusedBefore(ref('membership_periods', two.periodKey), '30.00', 'USD');
    expect((await press('desk', before)).json()).toEqual({ data: { state: 'recorded', reason: null } });
  });

  it.skipIf(!available)('never asks a member for a new plan or price in the old currency', async () => {
    const one = await paidMember();
    await plus('7000.00');
    await currencyIs('JPY');
    await planPrice('4500.00');
    const before = await one.membership();
    const plan = (await readPlan(signup(), one.entry, before, '8'))!;
    const current = (await readPlan(signup(), one.entry, before, '7'))!;
    expect(plan).toMatchObject({ amount: '7000', currency: 'JPY' });
    const input = { plan, current, settings: { upgradesAtOnce: true }, returnUrl: '', by: 'staff' as const };
    for (const when of ['renewal', 'now'] as const) expect(await changePlan(actionDeps(), one.entry, before, { ...input, when })).toMatchObject({ ok: false, code: 'OTHER_CURRENCY' });
    expect(await previewUpgrade(actionDeps(), one.entry, before, input)).toMatchObject({ ok: false, code: 'OTHER_CURRENCY' });
    expect(await movePrice(actionDeps(), one.entry, before, current, { settings: { priceConsent: 'off' } as never, by: null })).toMatchObject({ ok: false, code: 'OTHER_CURRENCY' });
    expect(await one.membership()).toMatchObject({ nextPlanKey: null, priceMoveFrom: null, priceAmount: '30.00', currency: 'EUR' });
    // They go on at their own price.
    expect(await renewed(one)).toMatchObject({ outcome: 'written', asks: { due: '30.00', currency: 'EUR' } });
    await planPrice('30.00');
  });

  it.skipIf(!available)('drops a change booked before the currency was changed, and tells a person', async () => {
    const booked = await paidMember();
    const moving = await paidMember();
    await plus('45.00');
    await planPrice('35.00');
    const was = await booked.membership();
    expect(await changePlan(actionDeps(), booked.entry, was, { plan: (await readPlan(signup(), booked.entry, was, '8'))!, current: null, settings: { upgradesAtOnce: false }, when: 'renewal', returnUrl: '', by: 'staff' })).toEqual({ ok: true });
    expect(await movePrice(actionDeps(), moving.entry, await moving.membership(), (await readPlan(signup(), moving.entry, await moving.membership(), '7'))!, { settings: { priceConsent: 'off' } as never, by: null })).toEqual({ ok: true });
    const moved = await moving.membership();
    await membershipsRepo(h.meta).move(moved.id, moved.version, { priceMoveFrom: moved.paidThrough }, Date.now());
    await currencyIs('JPY');
    await plus('7000.00');
    await planPrice('4500.00');
    for (const one of [booked, moving]) {
      const { outcome, due, asks } = await renewed(one);
      expect({ outcome, due: asks?.due, currency: asks?.currency }).toEqual({ outcome: 'written', due: '30.00', currency: 'EUR' });
      expect(await one.membership()).toMatchObject({ planKey: '7', nextPlanKey: null, priceMoveFrom: null, priceAmount: '30.00', needsLook: true, needsLookReason: 'currency' });
      const paid = await taken(ref('membership_periods', due!.periodKey!), '30.00', 'EUR');
      await recordAttempt(deps(), paid.id);
      expect(await linkPeriodPaid(signup(), paid.id)).toBe('moved');
      expect(await one.membership()).toMatchObject({ planKey: '7', priceAmount: '30.00' });
    }
    await planPrice('30.00');
  });

  it.skipIf(!available)('a change billed before the currency was changed is theirs once paid, at the price it was billed at', async () => {
    await plus('45.00');
    const renewal = await paidMember();
    const atOnce = await paidMember();
    const plan = (await readPlan(signup(), renewal.entry, await renewal.membership(), '8'))!;
    const input = { plan, current: monthly, settings: { upgradesAtOnce: true }, returnUrl: '', by: 'staff' as const };
    expect(await changePlan(actionDeps(), renewal.entry, await renewal.membership(), { ...input, when: 'renewal' })).toEqual({ ok: true });
    const { due } = await renewed(renewal);
    expect(due!.amount).toBe('45.00');
    expect(await changePlan(actionDeps(), atOnce.entry, await atOnce.membership(), { ...input, when: 'now' })).toMatchObject({ ok: true, pay: {} });
    const difference = (await membershipsRepo(h.meta).periodsOf((await atOnce.membership()).id)).find((period) => period.kind === 'difference')!;
    await currencyIs('JPY');
    await plus('7000.00');
    for (const period of [due!, difference]) {
      const paid = await taken(ref('membership_periods', period.periodKey!), period.amount, 'EUR');
      expect(await recordAttempt(deps(), paid.id)).toMatchObject({ state: 'recorded' });
      expect(await linkPeriodPaid(signup(), paid.id)).toBe('moved');
    }
    expect(await renewal.membership()).toMatchObject({ planKey: '8', nextPlanKey: null, priceAmount: '45.00', needsLook: false });
    // What the whole period costs is not known from its rest: the old price, and a person looks.
    expect(await atOnce.membership()).toMatchObject({ planKey: '8', nextPlanKey: null, priceAmount: '30.00', needsLook: true, needsLookReason: 'currency' });
  });

  it.skipIf(!available)("renews while the plan's price has other decimals than the member's currency, or than the app's new one", async () => {
    const yen = await paidMember();
    const was = await yen.membership();
    await h.meta.db.updateTable('adminium_memberships').set({ currency: 'JPY', priceAmount: '3000' }).where('id', '=', was.id).execute();
    await planPrice('29.90');
    expect(await renewed(yen)).toMatchObject({ outcome: 'written', due: { amount: '3000', currency: 'JPY' } });
    const euro = await paidMember();
    await currencyIs('JPY');
    expect(await readPlan(signup(), euro.entry, await euro.membership(), '7')).toMatchObject({ currency: 'JPY' });
    expect(await renewed(euro)).toMatchObject({ outcome: 'written', due: { amount: '30.00', currency: 'EUR' } });
    await planPrice('30.00');
  });

  it.skipIf(!available)('writes nothing to another record that was given the key of the deleted one', async () => {
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (40, 'GONE', 15.00, 0, 15.00, 'open')`);
    const old = await refusedBefore(ref('orders', 40), '15.00', 'EUR');
    await h.rows('delete from orders where id = 40');
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (40, 'OTHER', 15.00, 0, 15.00, 'open')`);
    const pressed = await press('desk', old);
    expect(pressed.statusCode).toBe(409);
    expect(pressed.json()).toMatchObject({ error: { details: { reason: 'OTHER_RECORD' } } });
    expect(await paymentsOf('orders', 40)).toEqual([]);
    expect((await h.rows('select state from orders where id = 40'))[0]).toMatchObject({ state: 'open' });
    expect((await byId(old.id)).state).toBe('record_refused');
    // A press that recorded nothing is in the log too.
    const written = await auditRepo(h.meta).list({ action: 'payments.attempt.recorded' });
    expect(written.filter((entry) => (entry.changes?.after as { attemptId?: string } | undefined)?.attemptId === old.id)).toMatchObject([{ actorLabel: 'desk', changes: { after: { state: 'refused', reason: 'OTHER_RECORD' } } }]);
  });

  it.skipIf(!available)("records a service's charge by the press, and never on a row that is another period's now", async () => {
    const one = await paidMember();
    const was = await one.membership();
    const ends = was.paidThrough! + 30 * 86_400_000;
    await h.meta.db.updateTable('adminium_memberships').set({ way: 'provider', provider: 'payments-stripe', subscriptionRef: `sub_${dialect}`, priceRef: 'price_1' }).where('id', '=', was.id).execute();
    const provider = {
      status: async () => ({ ok: true, status: 'active', livemode: true, membershipId: was.id, currency: 'EUR', quantity: 1, discounted: false, foreign: false, priceRef: 'price_1', unitAmount: '30.00', currentPeriodEnd: ends, cancelAtPeriodEnd: false, cancelAt: null, firstChargeAt: null, pausedBy: null }),
      periods: async () => ({ ok: true, more: false, cursor: null, periods: [{ periodRef: `in_${dialect}`, kind: 'period', state: 'paid', amount: '30.00', currency: 'EUR', start: was.paidThrough!, end: ends, chargeRef: `pi_sub_${dialect}`, paidAt: Date.now(), paidWith: { method: 'card', label: 'Visa', delayed: false }, joiningFee: null, failureMessage: null }] }),
    };
    await settleMembership({ ...signup(), subscriptionFor: async () => ({ ok: true, key: 'payments-stripe', mode: 'live', redirectHosts: [], provider }) as never }, was.id);
    const repo = membershipsRepo(h.meta);
    const kept = (await repo.periodsOf(was.id)).find((period) => period.providerRef === `in_${dialect}`)!;
    await currencyIs('USD');
    await attempts().move(kept.attemptId!, 'recording', {});
    await attempts().move(kept.attemptId!, 'record_refused', { problem: { code: 'CURRENCY_DIFFERS', message: 'The payment service took EUR; the record is in USD.' } });
    const charge = await byId(kept.attemptId!);
    expect(charge.subscription).toBe(true);
    // Another member's period stands under the key: nothing is written to it.
    const other = await member();
    const theirs = (await repo.periodsOf((await other.membership()).id))[0]!;
    await h.meta.db.updateTable('adminium_membership_periods').set({ periodKey: kept.periodKey!, createdAt: Date.now() + 1000 }).where('id', '=', theirs.id).execute();
    expect((await press('desk', charge)).json()).toMatchObject({ error: { details: { reason: 'OTHER_RECORD' } } });
    expect(await periodPayments(kept.periodKey!)).toEqual([]);
    await h.meta.db.updateTable('adminium_membership_periods').set({ periodKey: theirs.periodKey }).where('id', '=', theirs.id).execute();
    expect((await press('desk', charge)).json()).toEqual({ data: { state: 'recorded', reason: null } });
    expect(await periodPayments(kept.periodKey!)).toEqual([[charge.id, 30, 'EUR']]);
  });

  it.skipIf(!available)("gives a member nothing of a plan booked after the one they paid for", async () => {
    await plus('45.00');
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active) values (9, 'Gold', 200.00, 'month', 1, null, ${dialect === 'postgres' ? 'true' : '1'})`);
    const one = await paidMember();
    const book = async (key: string) => changePlan(actionDeps(), one.entry, await one.membership(), { plan: (await readPlan(signup(), one.entry, await one.membership(), key))!, current: null, settings: { upgradesAtOnce: false }, when: 'renewal', returnUrl: '', by: 'staff' });
    expect(await book('8')).toEqual({ ok: true });
    const { due } = await renewed(one);
    expect(due!.amount).toBe('45.00');
    expect(await book('9')).toEqual({ ok: true });
    await currencyIs('JPY');
    const paid = await taken(ref('membership_periods', due!.periodKey!), '45.00', 'EUR');
    await recordAttempt(deps(), paid.id);
    expect(await linkPeriodPaid(signup(), paid.id)).toBe('moved');
    expect(await one.membership()).toMatchObject({ planKey: '7', priceAmount: '30.00', needsLook: true, needsLookReason: 'currency' });
  });

  it.skipIf(!available)('can be pressed again when the database could not be read', async () => {
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (42, 'O-42', 15.00, 0, 15.00, 'open')`);
    const old = await refusedBefore(ref('orders', 42), '15.00', 'EUR');
    const away: RecordDeps = { ...deps(), sources: { ...sources(), table: async () => Promise.reject(new Error('the database is away')) } };
    expect(await recordAgain(away, old.id)).toEqual({ state: 'away' });
    expect((await byId(old.id)).state).toBe('record_refused');
    expect((await press('desk', old)).json()).toEqual({ data: { state: 'recorded', reason: null } });
  });

  it.skipIf(!available)('says that a table is not set up to be paid, and can be pressed again once it is', async () => {
    await h.rows(`insert into orders (id, number, total, paid, balance, state) values (41, 'O-41', 15.00, 0, 15.00, 'open')`);
    const old = await refusedBefore(ref('orders', 41), '15.00', 'EUR');
    const profile = (await payableProfilesRepo(h.meta).list(h.connectionId)).find((one) => one.tableName === tableId('orders'))!;
    await payableProfilesRepo(h.meta).update(profile.id, { enabled: false });
    await press('desk', old);
    expect((await byId(old.id)).problem).toMatchObject({ code: 'CURRENCY_DIFFERS', message: 'This table is not set up to be paid.' });
    await payableProfilesRepo(h.meta).update(profile.id, { enabled: true });
    expect((await press('desk', old)).json()).toEqual({ data: { state: 'recorded', reason: null } });
  });
});
