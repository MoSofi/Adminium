// SPDX-License-Identifier: MIT
/**
 * A TEST MEMBERSHIP IS SAMPLE DATA, AND A DESK PAYMENT IS WRITTEN IN THE
 * APP'S OWN WORDS, through the whole server over a studio app on SQLite,
 * Postgres and MySQL.
 *
 * A payments manager rehearsing starts a test pay-link membership: its member
 * row and its period row go in the app's list of sample rows. A test payment
 * of the period is written into the app like any sample row's: the period
 * reads paid, the app's payments table gets its row (a sample row too), and
 * the member is active. On the customer side the rehearsal's own pay-link
 * start answers a TEST pay link, never "cannot be paid online".
 *
 * At the desk, a bank transfer is written as the app's payments mapping names
 * it (`*` → `online` here), cash as it is (the column takes it), and the
 * reference staff typed goes in the reference column.
 */
import { validateManifest, type AppManifest } from '@adminium/manifest';
import { membershipsRepo, payableProfilesRepo, paymentAttemptsRepo, paymentLinksRepo, rolesRepo, sessionsRepo, snapshotsRepo, usersRepo, type MembershipSettings } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { createSampleDataService, findSampleApp } from '../src/apps/sample-data.js';
import { sampleListsNaming } from '../src/apps/sample-ledger.js';
import { installMemberships } from '../src/memberships/install.js';
import { linkPeriodPaid } from '../src/memberships/link.js';
import { endRemovedTestMembers } from '../src/memberships/sample.js';
import { entryOf } from '../src/memberships/settle.js';
import { startMembership, type SignupDeps } from '../src/memberships/signup.js';
import { createPayableSources, pkOfRowKey } from '../src/payments/payables.js';
import { recordAttempt } from '../src/payments/record.js';
import { setRehearsal } from '../src/payments/rehearsal-state.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { sayHandWays } from './hand-ways.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { ORIGIN, servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.13' }));

const REFS = ['customers', 'membership_plans', 'memberships', 'membership_periods', 'payments'] as const;

function manifest(): Record<string, unknown> {
  const doc = studio();
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  (doc['requiredSchema'] as { tables: Record<string, unknown>[] }).tables.push({
    ref: 'signatures',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'customer_id', type: 'fk', references: 'customers' },
      { ref: 'typed_name', type: 'text', maxLength: 80, nullable: true },
      { ref: 'state', type: 'enum', enum: ['signed', 'withdrawn'], default: 'signed' },
    ],
  });
  doc['publicAccess'] = [
    { table: 'signatures', methods: ['GET', 'POST', 'PATCH'], select: ['id', 'typed_name', 'state'], writable: ['typed_name', 'state'], writableValues: { state: ['signed', 'withdrawn'] }, claimedBy: { table: 'customers', column: 'customer_id' }, level: 'verified' },
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    { table: 'membership_plans', methods: ['GET'], select: ['id', 'name', 'price', 'period', 'period_count', 'trial_days', 'active', 'joining_fee', 'max_periods', 'minimum_periods'] },
  ];
  return doc;
}

const monthly: MembershipPlan = { key: '7', name: 'Monthly', amount: '30.00', currency: 'EUR', interval: 'month', intervalCount: 1, trialDays: 0, active: true, maxQuantity: 1, joiningFee: null, maxPeriods: null, minimumPeriods: null };

describe.each(LEGS)('a test membership and a desk payment — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let tableId: (ref: string) => string;
  let settings: MembershipSettings;
  let ownerId: string;
  let cookie: string;
  let csrf: string;
  let nonce = 0;

  const deps = (): SignupDeps => ({
    meta: h.meta,
    sources: createPayableSources({ meta: h.meta, manager: h.manager }),
    app: shop.composed.app as never,
    subscriptionFor: async () => ({ ok: false, code: 'NOT_INSTALLED', message: 'no' }) as never,
    enqueue: async () => undefined,
    secret: TEST_SECRET,
  });
  const start = async (customerKey: string, mode: 'test' | 'live') => {
    const entry = (await entryOf(settings))!;
    const started = await startMembership(deps(), {
      connectionId: h.connectionId,
      appKey: 'studio',
      entry,
      settings,
      customerKey,
      email: `member${customerKey}@example.com`,
      locale: null,
      plan: monthly,
      way: 'link',
      quantity: 1,
      legal: { version: '2026-11', acceptedAt: Date.now(), earlyStart: false },
      mode,
      rehearsedBy: mode === 'test' ? ownerId : null,
      service: 'demo',
      successUrl: '',
      cancelUrl: '',
    });
    if (!started.ok || started.next !== 'pay') throw new Error(JSON.stringify(started));
    return { ...started, membership: (await membershipsRepo(h.meta).get(started.membershipId))!, entry };
  };
  const listed = async (ref: string, key: string) => {
    const found = (await createPayableSources({ meta: h.meta, manager: h.manager }).table(h.connectionId, tableId(ref)))!;
    return (await sampleListsNaming(h.meta, found.target.db, h.connectionId, found.table, pkOfRowKey(found.table, key)!)).length > 0;
  };
  const sampleStatus = async () => createSampleDataService({ meta: h.meta, manager: h.manager, store: {} as never, files: {} as never }).status((await findSampleApp(h.meta, 'studio', { connectionId: h.connectionId }))!);

  beforeAll(async () => {
    if (!available) return;
    const { memberships: _word, ...plain } = manifest();
    h = await installInvoicing(dialect, plain);
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    tableId = (ref) => tables.find((one) => one.name === ref)?.id ?? ref;
    await installMemberships({ meta: h.meta, manifest: parsed.manifest as AppManifest, connectionId: h.connectionId, realId: (ref) => ((REFS as readonly string[]).includes(ref) ? tableId(ref) : null), payables: { written: ['payable:membership_periods'], skipped: [] }, at: Date.now() });
    await mailReady(h.meta);
    await h.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' }).where('id', '=', h.connectionId).execute();
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com'), (3, 'Ola', 'ola@example.com')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Monthly', 30.00, 'month', 1, null, ${dialect === 'postgres' ? 'true' : '1'}, null, null, null)`);
    const [made] = await membershipsRepo(h.meta).settingsOfApp(h.connectionId, 'studio');
    settings = (await membershipsRepo(h.meta).changeSettings(made!.id, made!.version, { ways: ['provider', 'link'] }, null))!;
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    // A payments manager, signed in on the staff side, rehearsing.
    const owner = await usersRepo(h.meta).create({ email: 'selma@studio.test', name: 'Selma', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    ownerId = owner.id;
    const login = await shop.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.9.0.1', payload: { email: 'selma@studio.test', password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    cookie = sessionCookie(login.headers['set-cookie']);
    csrf = shop.composed.app.csrfTokenFor((await sessionsRepo(h.meta).listForUser(owner.id))[0]!.id);
    // Switched on in Studio: the periods table is switched on for payments with it, so a period takes a real payment.
    const on = await shop.composed.app.inject({ method: 'PATCH', url: '/api/v1/payments/memberships/settings', remoteAddress: '10.9.0.1', headers: { cookie }, payload: { id: settings.id, version: settings.version, change: { enabled: true, failedRule: 'lock' } } });
    expect(on.statusCode, on.body).toBe(200);
    settings = (await membershipsRepo(h.meta).settingsFor(settings))!;
    expect((await payableProfilesRepo(h.meta).byTable(h.connectionId, tableId('membership_periods')))!.enabled).toBe(true);
    await setRehearsal(h.meta, owner.id, true);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)("lists a test membership's rows as sample data, and writes a test payment of its period into the app", async () => {
    const started = await start('1', 'test');
    const { membership } = started;
    expect(membership.mode).toBe('test');
    // The member row and the period row: sample rows from the start.
    expect(await listed('memberships', membership.memberKey!)).toBe(true);
    expect(await listed('membership_periods', started.periodKey)).toBe(true);
    expect(await sampleStatus()).toMatchObject({ total: 2 });

    // A test payment of the period, as the demo service takes it.
    const attempts = paymentAttemptsRepo(h.meta);
    const ref = { kind: 'profile' as const, connectionId: h.connectionId, tableName: started.periodsTable, rowKey: started.periodKey };
    const attempt = (await attempts.create({ provider: 'demo', mode: 'test', accountId: 'demo', payable: ref, payableLabel: 'Monthly', amount: '30.00', currency: 'EUR', linkId: null, nonce: `nonce-${dialect}-${String((nonce += 1))}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(attempt.id, 'open', { providerRef: `demo_${dialect}` });
    await attempts.move(attempt.id, 'succeeded', { takenAmount: '30.00', takenCurrency: 'EUR', paymentRef: `demo_pi_${dialect}`, paidWith: { method: 'card', label: 'Demo', delayed: false } });
    const recorded = await recordAttempt({ meta: h.meta, sources: createPayableSources({ meta: h.meta, manager: h.manager }), app: shop.composed.app as never }, attempt.id);
    expect(recorded).toMatchObject({ state: 'recorded', key: expect.stringMatching(/^row:/) });
    expect(await linkPeriodPaid(deps(), attempt.id)).toBe('moved');

    // The app's own period reads paid, its payments table holds the payment, and the member is active.
    expect((await h.rows(`select state from membership_periods where id = ${started.periodKey}`))[0]).toMatchObject({ state: 'paid' });
    expect(await h.rows(`select payment_ref, method from payments where period_id = ${started.periodKey}`)).toEqual([{ payment_ref: attempt.id, method: 'online' }]);
    expect(await membershipsRepo(h.meta).get(membership.id)).toMatchObject({ status: 'active', paidThrough: expect.any(Number) });
    // Each of them is sample data: "Remove sample data" takes them all.
    expect(await sampleStatus()).toMatchObject({ total: 3 });
  });

  it.skipIf(!available)('ends a test membership whose member row was removed as sample data, and no live one', async () => {
    const name = { connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships') };
    const [held] = (await membershipsRepo(h.meta).forCustomer(name, '1')).filter((one) => one.live);
    expect(held).toMatchObject({ mode: 'test', status: 'active' });
    const rows = [{ table: { id: tableId('memberships'), primaryKey: ['id'] }, pk: { id: Number(held!.memberKey) } }];
    expect(await endRemovedTestMembers(deps(), h.connectionId, rows)).toBe(1);
    expect(await membershipsRepo(h.meta).get(held!.id)).toMatchObject({ status: 'ended', live: false });
    // Removed again: nothing left to end.
    expect(await endRemovedTestMembers(deps(), h.connectionId, rows)).toBe(0);
    // A live membership is never ended by a sample removal.
    const live = await start('2', 'live');
    expect(await endRemovedTestMembers(deps(), h.connectionId, [{ table: { id: tableId('memberships'), primaryKey: ['id'] }, pk: { id: Number(live.membership.memberKey) } }])).toBe(0);
    expect(await membershipsRepo(h.meta).get(live.membershipId)).toMatchObject({ status: 'pending' });
    await membershipsRepo(h.meta).move(live.membershipId, live.membership.version, { status: 'ended' });
  });

  it.skipIf(!available)('lists a desk payment of a test membership as sample data, written by staff who are not rehearsing', async () => {
    await h.rows(`insert into customers (id, name, email) values (6, 'Kai', 'kai@example.com')`);
    const started = await start('6', 'test');
    const [period] = await membershipsRepo(h.meta).periodsOf(started.membershipId);
    // The front desk takes it, with no rehearsal of their own on.
    await setRehearsal(h.meta, ownerId, false);
    try {
      const paid = await shop.composed.app.inject({ method: 'POST', url: '/api/v1/payments/memberships/action', remoteAddress: '10.9.0.3', headers: { cookie }, payload: { id: started.membershipId, action: 'desk-payment', periodId: period!.id, way: 'cash', reference: null, key: 'deskkey0006' } });
      expect(paid.statusCode, paid.body).toBe(200);
    } finally {
      await setRehearsal(h.meta, ownerId, true);
    }
    expect((await h.rows(`select state from membership_periods where id = ${started.periodKey}`))[0]).toMatchObject({ state: 'paid' });
    const [payment] = await h.rows(`select id from payments where period_id = ${started.periodKey}`);
    expect(await listed('payments', String(payment!['id']))).toBe(true);
    // Nothing of it holds the rest back: "Remove sample data" takes the payment, the period and the member row.
    const service = createSampleDataService({ meta: h.meta, manager: h.manager, store: {} as never, files: {} as never });
    const preview = await service.removePreview((await findSampleApp(h.meta, 'studio', { connectionId: h.connectionId }))!);
    expect(preview.kept).toEqual([]);
    expect(preview.changed).toEqual([]);
  });

  it.skipIf(!available)("answers a rehearsal's pay-link start with a test pay link", async () => {
    const g = guest(shop, h);
    const noor = await g.signIn('noor@example.com');
    const started = await shop.composed.app.inject({
      method: 'POST',
      url: '/api/v1/public/memberships/start',
      remoteAddress: '10.9.0.2',
      headers: { ...shop.headers(noor, { 'x-adminium-proof': await g.proof('pay-start') }), host: new URL(ORIGIN).host, cookie, 'x-adminium-csrf': csrf },
      payload: { plan: '7', way: 'link', legal: { version: '2026-11', earlyStart: false } },
    });
    expect(started.statusCode, started.body).toBe(200);
    expect(started.json().data).toMatchObject({ next: 'page', url: expect.stringContaining('/pay/') });
    const [held] = (await membershipsRepo(h.meta).forCustomer({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships') }, '2')).filter((one) => one.live);
    expect(held).toMatchObject({ mode: 'test', way: 'link', status: 'pending' });
    const [period] = await membershipsRepo(h.meta).periodsOf(held!.id);
    // The link it answered is a test one.
    const link = await paymentLinksRepo(h.meta).currentFor({ kind: 'profile', connectionId: h.connectionId, tableName: tableId('membership_periods'), rowKey: period!.periodKey! }, 'public');
    expect(link).toMatchObject({ mode: 'test', createdBy: ownerId });
  });

  it.skipIf(!available)("lists what a rehearsal writes through any public door as sample data, and what it does next to it is nobody's change", async () => {
    await h.rows(`insert into customers (id, name, email) values (8, 'Ute', 'ute@example.com')`);
    const g = guest(shop, h, 700);
    const ute = await g.signIn('ute@example.com');
    const service = createSampleDataService({ meta: h.meta, manager: h.manager, store: {} as never, files: {} as never });
    const changed = async () => (await service.removePreview((await findSampleApp(h.meta, 'studio', { connectionId: h.connectionId }))!)).changed.filter((row) => row.ref === 'signatures');
    const write = async (method: 'POST' | 'PATCH', at: string, values: Record<string, unknown>, as: Record<string, string>) => {
      const reply = await shop.composed.app.inject({ method, url: `/api/v1/public/records/${at}`, remoteAddress: g.from(), headers: { ...shop.headers(ute), host: new URL(ORIGIN).host, ...as }, payload: { values } });
      expect(reply.statusCode, reply.body).toBeLessThan(300);
      return String((reply.json() as { data: { id: unknown } }).data.id);
    };
    const rehearsing = { cookie, 'x-adminium-csrf': csrf };
    const test = await write('POST', 'signatures_verified', { typed_name: 'Ute' }, rehearsing);
    // The same person's own page, and the rehearser's browser without the token their page is handed: real.
    const own = await write('POST', 'signatures_verified', { typed_name: 'Ute' }, {});
    const bare = await write('POST', 'signatures_verified', { typed_name: 'Ute' }, { cookie });
    expect([await listed('signatures', test), await listed('signatures', own), await listed('signatures', bare)]).toEqual([true, false, false]);
    await write('PATCH', `signatures_verified/${test}`, { state: 'withdrawn' }, rehearsing);
    expect(await changed()).toEqual([]);
    // Changed by anybody else, it is a change somebody made.
    await write('PATCH', `signatures_verified/${test}`, { typed_name: 'Ute K.' }, {});
    expect(await changed()).toMatchObject([{ columns: ['typed_name'] }]);
    await h.rows('delete from signatures');
  });

  it.skipIf(!available)('says a cancelled card trial ends with the trial', async () => {
    await h.rows(`insert into customers (id, name, email) values (5, 'Ria', 'ria@example.com')`);
    const repo = membershipsRepo(h.meta);
    const trialEndsAt = Date.now() + 10 * 86_400_000;
    const started = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships'), customerKey: '5', way: 'provider', provider: 'demo', mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'cancelling', trialEndsAt, trialWithCard: true });
    if (!started.ok) throw new Error('slot');
    await repo.move(started.membership.id, started.membership.version, { cancelAtPeriodEnd: true, subscriptionRef: 'demo_sub_ria' });
    const g = guest(shop, h, 400);
    const ria = await g.signIn('ria@example.com');
    const mine = await g.request('GET', '/memberships/mine', { session: ria });
    expect(mine.statusCode, mine.body).toBe(200);
    expect(mine.json().data.memberships).toEqual([expect.objectContaining({ status: 'cancelling', paidThrough: null, endsAt: new Date(trialEndsAt).toISOString(), actions: expect.arrayContaining(['undo-cancel']) })]);
    // Ended at once at its service (a paused one, when every membership was ended): its paid days run, with nothing to take back.
    const kept = (await repo.get(started.membership.id))!;
    await repo.move(kept.id, kept.version, { cancelAtPeriodEnd: false });
    const after = await g.request('GET', '/memberships/mine', { session: ria });
    expect(after.json().data.memberships[0].actions).not.toContain('undo-cancel');
  });

  it.skipIf(!available)('writes a desk payment in the app’s own words, with the reference staff typed', async () => {
    const started = await start('3', 'live');
    const [period] = await membershipsRepo(h.meta).periodsOf(started.membershipId);
    const desk = (way: string, reference: string | null, key: string) =>
      shop.composed.app.inject({ method: 'POST', url: '/api/v1/payments/memberships/action', remoteAddress: '10.9.0.3', headers: { cookie }, payload: { id: started.membershipId, action: 'desk-payment', periodId: period!.id, way, reference, key } });
    const paid = await desk('bank-transfer', 'G2-PG-1', 'deskkey0001');
    expect(paid.statusCode, paid.body).toBe(200);
    expect(await h.rows(`select payment_ref, method from payments where period_id = ${started.periodKey}`)).toEqual([{ payment_ref: 'G2-PG-1', method: 'online' }]);
    expect((await membershipsRepo(h.meta).periodsOf(started.membershipId))[0]).toMatchObject({ state: 'paid' });
    // The same request again (its answer lost): nothing written twice.
    expect((await desk('bank-transfer', 'G2-PG-1', 'deskkey0001')).statusCode).toBe(422);
    expect(await h.rows(`select payment_ref from payments where period_id = ${started.periodKey}`)).toHaveLength(1);

    // Cash, which the column takes as it is, and no reference typed: the request's own key goes in the reference column.
    await h.rows(`insert into customers (id, name, email) values (4, 'Pia', 'pia@example.com')`);
    const cash = await start('4', 'live');
    const [due] = await membershipsRepo(h.meta).periodsOf(cash.membershipId);
    const taken = await shop.composed.app.inject({ method: 'POST', url: '/api/v1/payments/memberships/action', remoteAddress: '10.9.0.3', headers: { cookie }, payload: { id: cash.membershipId, action: 'desk-payment', periodId: due!.id, way: 'cash', reference: null, key: 'deskkey0002' } });
    expect(taken.statusCode, taken.body).toBe(200);
    expect(await h.rows(`select payment_ref, method from payments where period_id = ${cash.periodKey}`)).toEqual([{ payment_ref: 'hand_deskkey0002', method: 'cash' }]);
  });

  it.skipIf(!available)('takes no desk payment in cash where an app says this business records none, and a till receipt only with its number', async () => {
    await h.rows(`insert into customers (id, name, email) values (60, 'Nik', 'nik@example.com')`);
    const held = await start('60', 'live');
    const [due] = await membershipsRepo(h.meta).periodsOf(held.membershipId);
    const desk = (way: string, reference: string | null, key: string) =>
      shop.composed.app.inject({ method: 'POST', url: '/api/v1/payments/memberships/action', remoteAddress: '10.9.0.3', headers: { cookie }, payload: { id: held.membershipId, action: 'desk-payment', periodId: due!.id, way, reference, key } });
    const member = async () => (await shop.composed.app.inject({ method: 'GET', url: `/api/v1/payments/memberships/member?id=${held.membershipId}`, remoteAddress: '10.9.0.3', headers: { cookie } })).json().data as { deskWays: string[] };
    expect((await member()).deskWays).toEqual(['card', 'cash', 'bank-transfer']);
    await sayHandWays(h.meta, ['bank-transfer', 'card', 'till-receipt']);
    try {
      expect((await member()).deskWays).toEqual(['card', 'bank-transfer', 'till-receipt']);
      expect((await desk('cash', null, 'deskkey0101')).json()).toMatchObject({ error: { details: { reason: 'HAND_WAY' } } });
      expect((await desk('till-receipt', null, 'deskkey0102')).json()).toMatchObject({ error: { details: { reason: 'RECEIPT', field: 'reference' } } });
      expect(await h.rows(`select id from payments where period_id = ${held.periodKey}`)).toEqual([]);
      const paid = await desk('till-receipt', '0421', 'deskkey0103');
      expect(paid.statusCode, paid.body).toBe(200);
      expect(await h.rows(`select payment_ref from payments where period_id = ${held.periodKey}`)).toEqual([{ payment_ref: '0421' }]);
    } finally {
      await sayHandWays(h.meta, null);
    }
  });
});
