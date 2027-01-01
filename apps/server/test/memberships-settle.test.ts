// SPDX-License-Identifier: MIT
/**
 * SETTLING A MEMBERSHIP against the demo service, on every meta store. The
 * app's tables are a small in-memory stand-in (the door and the write path
 * have their own tests): what is checked here is what the settle writes into
 * meta and asks of the app.
 *
 * A completed sign-up binds by its ref and pays its first period as a
 * subscription attempt the record job takes; a run again writes nothing
 * twice. A sign-up still open stays pending; an expired one ends. A failed
 * renewal turns the membership past due under the rule in force, and a
 * paid retry brings it back. A sign-up naming another membership is never
 * bound. A period's charge refunded in full, or its dispute lost, paid for
 * nothing; an open dispute only flags it; each queues the membership's
 * settle through the payment half's own refund and dispute paths. The
 * webhook's claim keeps an event of a membership once and queues
 * its settle; one about a subscription the engine never made is not claimed.
 *
 * The sweep reads what no webhook brought from the service's own list, asks
 * again about the waiting memberships, and is planned hourly or daily by
 * what waits; an event nobody finished is queued again, backing off. The
 * watch tells payment managers in counts and app names, live memberships
 * only, once a day; the integrity check puts right a member row changed
 * behind the engine's back. A bank debit still on its way turns nothing
 * past due.
 */
import { createDemoSubscriptionBackend, createDemoSubscriptionProvider, isProviderError, type DemoSubscriptionBackend, type PaymentMode, type RefundState } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, jobsRepo, membershipsRepo, notificationsRepo, paymentAttemptsRepo, rolesRepo, usersRepo, type Membership, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { claimMembershipEvent } from '../src/memberships/events.js';
import { MEMBERSHIPS_SETTLE_JOB } from '../src/memberships/settle-job.js';
import { checkSecondOff, MEMBERSHIPS_STRAY_JOB, stopSecondSubscription } from '../src/memberships/stray.js';
import { periodMoneyMoved } from '../src/memberships/money.js';
import { linkPeriodPaid } from '../src/memberships/link.js';
import { sweepForgottenMemberships } from '../src/memberships/privacy.js';
import { settleMembership, type SettleDeps } from '../src/memberships/settle.js';
import { DAY_MS, isCurrent } from '../src/memberships/states.js';
import { MEMBERSHIPS_SWEEP_JOB, planMembershipSweeps, runMembershipSweep } from '../src/memberships/sweep.js';
import { runMembershipIntegrity, runMembershipWatch } from '../src/memberships/watch.js';
import { PAYMENTS_RECORD_JOB } from '../src/payments/record.js';
import { disputeEvent, requestRefund, settleRefund, type RefundDeps } from '../src/payments/refunds.js';
import type { SubscriptionLookup } from '../src/payments/subscription-providers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const credentials = { secretKey: 'demo_test_settle01', webhookSecret: 'demo_whsec_settle01' };
const mapping = membershipEntrySchema.parse(entry());
const T0 = Date.UTC(2026, 11, 1, 9);

/** The app's tables, in memory: rows by table, made and changed as the write service would. */
function appTables() {
  const rows = new Map<string, Row[]>([['memberships', [{ id: 1, status: 'pending', staff_note: 'kept' }]], ['membership_periods', []]]);
  let next = 100;
  const tableOf = (name: string) => ({
    id: name,
    name,
    schema: 'main',
    primaryKey: ['id'],
    columns: new Map([...new Set(['id', ...Object.keys(rows.get(name)?.[0] ?? {}), ...Object.values(mapping.member).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.member.status.column, ...Object.values(mapping.periods).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.periods.state.column])].map((column) => [column, { name: column, logicalType: column === 'id' ? 'integer' : 'text' }])),
  });
  const sources = {
    table: async (connectionId: string, name: string) => (rows.has(name) ? ({ table: tableOf(name), target: { connectionId, timezone: 'UTC', table: tableOf(name) } } as never) : null),
    connectionCurrency: async () => null,
    readRow: async (_connectionId: string, name: string, key: string) => rows.get(name)?.find((row) => String(row['id']) === key) ?? null,
  };
  const writes = {
    create: async (input: { target: { table: { name: string } }; values: Row; context: { origin: string } }) => {
      expect(input.context.origin).toBe('membership');
      const row = { id: next++, ...input.values };
      rows.get(input.target.table.name)!.push(row);
      return row;
    },
    update: async (input: { target: { table: { name: string } }; pk: Row; values: Row; context: { origin: string } }) => {
      expect(input.context.origin).toBe('membership');
      const row = rows.get(input.target.table.name)!.find((one) => one['id'] === input.pk['id'])!;
      Object.assign(row, input.values);
      return { row } as never;
    },
  };
  return { rows, sources, writes };
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`settling a membership [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let clock = T0;
    let backend: DemoSubscriptionBackend;
    let app: ReturnType<typeof appTables>;
    let queued: { kind: string; payload: Record<string, unknown>; dedupeKey: string }[];
    let connectionId: string;
    const subscriptionFor = async (key: string, mode: PaymentMode): Promise<SubscriptionLookup> =>
      key === 'demo' && mode === 'test' ? { ok: true, key, mode, provider: createDemoSubscriptionProvider({ http: backend.http, credentials, mode }), redirectHosts: [] } : { ok: false, code: 'NOT_INSTALLED', message: 'no' };
    const deps = (): SettleDeps => ({ meta, sources: app.sources as never, writes: app.writes as never, subscriptionFor, enqueue: async (input) => void queued.push(input), now: () => clock });
    const repo = () => membershipsRepo(meta);
    const ok = <T>(answer: T): Exclude<T, { ok: false }> => {
      if (isProviderError(answer)) throw new Error(`${answer.code}: ${answer.providerMessage}`);
      return answer as Exclude<T, { ok: false }>;
    };

    /** A membership signed up at the demo, as the sign-up step will make it. */
    const signedUp = async (over: { membershipIdAtService?: string } = {}): Promise<Membership> => {
      const started = await repo().start({ connectionId, appKey: 'studio', membersTable: 'memberships', customerKey: '1', memberKey: '1', way: 'provider', provider: 'demo', mode: 'test', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'pending' }, clock);
      if (!started.ok) throw new Error('slot taken');
      const provider = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
      const price = ok(await provider.ensurePrice({ productKey: 'studio:memberships', planKey: '7', name: 'Monthly', amount: '30.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null, idempotencyKey: 'price-7' }));
      const customer = ok(await provider.ensureCustomer({ membershipId: started.membership.id, email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: `cus-${started.membership.id}` }));
      const signup = ok(
        await provider.startSignup({ priceRef: price.priceRef, quantity: 1, customerRef: customer.customerRef, customerEmail: 'm@example.test', locale: null, firstChargeAt: null, joiningFee: null, successUrl: 'https://studio.example.test/m', cancelUrl: 'https://studio.example.test/m', membershipId: over.membershipIdAtService ?? started.membership.id, idempotencyKey: `signup-${started.membership.id}` }),
      );
      return (await repo().move(started.membership.id, started.membership.version, { signupRef: signup.signupRef, priceRef: price.priceRef }, clock))!;
    };

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      clock = T0;
      backend = createDemoSubscriptionBackend({ now: () => clock });
      app = appTables();
      queued = [];
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      const made = await repo().installSettings({ connectionId, appKey: 'studio', membersTable: 'memberships' }, mapping, ['provider'], clock);
      await repo().changeSettings(made.id, made.version, { enabled: true, failedRule: 'grace', graceDays: 3 }, null, clock);
    }, 60_000);
    afterEach(async () => {
      await handle.destroy();
    });

    it('binds a completed sign-up and pays its first period as a subscription attempt', async () => {
      const membership = await signedUp();
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      const outcome = await settleMembership(deps(), membership.id);
      expect(outcome).toMatchObject({ state: 'settled', status: 'active', periods: 1 });
      const now = (await repo().get(membership.id))!;
      expect(now.subscriptionRef).not.toBeNull();
      expect(now.paidThrough).toBeGreaterThan(clock + 27 * DAY_MS);
      expect(isCurrent(now, clock)).toBe(true);
      const [period] = await repo().periodsOf(membership.id);
      expect(period).toMatchObject({ kind: 'period', state: 'paid', amount: '30.00', currency: 'EUR' });
      const attempt = (await paymentAttemptsRepo(meta).byId(period!.attemptId!))!;
      expect(attempt).toMatchObject({ state: 'succeeded', subscription: true, provider: 'demo', mode: 'test', takenAmount: '30.00', payable: { kind: 'profile', connectionId, tableName: 'membership_periods', rowKey: period!.periodKey } });
      expect(queued.filter((job) => job.kind === PAYMENTS_RECORD_JOB).map((job) => job.payload)).toEqual([{ attemptId: attempt.id }]);
      // The app's rows: a period row due (the record job moves it to paid), the member row in step, its own columns kept.
      expect(app.rows.get('membership_periods')).toEqual([expect.objectContaining({ membership_id: 1, kind: 'period', amount: '30.00', due: '30.00', state: 'due' })]);
      expect(app.rows.get('memberships')![0]).toMatchObject({ status: 'active', plan_id: '7', way: 'provider', staff_note: 'kept' });
      // Again: nothing written twice.
      await settleMembership(deps(), membership.id);
      expect(app.rows.get('membership_periods')!.length).toBe(1);
      expect((await repo().periodsOf(membership.id)).length).toBe(1);
      expect(queued.filter((job) => job.kind === PAYMENTS_RECORD_JOB).length).toBe(1);
      // Kept in meta only, the payment moves no row; written into the app's payments table, the period row reads paid, once.
      const attempts = paymentAttemptsRepo(meta);
      await attempts.move(attempt.id, 'recording', {}, clock);
      await attempts.move(attempt.id, 'recorded', { recordedKey: 'kept:kpt_1' }, clock);
      expect(await linkPeriodPaid(deps(), attempt.id)).toBe('not-due');
      expect(app.rows.get('membership_periods')![0]).toMatchObject({ state: 'due' });
      await meta.db.updateTable('adminium_payment_attempts').set({ recordedKey: 'row:payments:1' }).where('id', '=', attempt.id).execute();
      expect(await linkPeriodPaid(deps(), attempt.id)).toBe('moved');
      expect(app.rows.get('membership_periods')![0]).toMatchObject({ state: 'paid' });
      expect(await linkPeriodPaid(deps(), attempt.id)).toBe('moved');
      expect((await repo().get(membership.id))!.paidThrough).toBe(now.paidThrough);
    });

    it('keeps an open sign-up pending, and ends an expired one', async () => {
      const membership = await signedUp();
      expect(await settleMembership(deps(), membership.id)).toEqual({ state: 'pending' });
      clock += 2 * DAY_MS;
      expect(await settleMembership(deps(), membership.id)).toMatchObject({ state: 'settled', status: 'ended' });
      expect(await repo().get(membership.id)).toMatchObject({ status: 'ended', live: false });
      expect(app.rows.get('memberships')![0]).toMatchObject({ status: 'ended' });
    });

    it('turns past due under the rule in force on a failed renewal, and back on a paid retry', async () => {
      const membership = await signedUp();
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      await settleMembership(deps(), membership.id);
      const bound = (await repo().get(membership.id))!;
      // The renewal is billed now (the demo's clock stays), and its card is declined.
      backend.setCard(bound.subscriptionRef!, 'fails');
      await backend.renewNow(bound.subscriptionRef!);
      await settleMembership(deps(), membership.id);
      const failed = (await repo().get(membership.id))!;
      expect(failed).toMatchObject({ status: 'past_due', rule: 'grace', graceEndsAt: clock + 3 * DAY_MS });
      expect(isCurrent(failed, clock + DAY_MS)).toBe(true);
      expect(isCurrent(failed, clock + 4 * DAY_MS)).toBe(false);
      expect(app.rows.get('memberships')![0]).toMatchObject({ status: 'past_due' });
      // The failed period stays due on the app's row.
      expect(app.rows.get('membership_periods')!.map((row) => row['state'])).toEqual(['due', 'due']);
      // The service's words for the decline are kept for the member panel, until the period is paid.
      expect((await repo().periodsOf(membership.id)).map((one) => [one.state, one.failureMessage])).toEqual([['paid', null], ['failed', expect.any(String)]]);
      backend.setCard(bound.subscriptionRef!, 'succeeds');
      await backend.retryNow(bound.subscriptionRef!);
      await settleMembership(deps(), membership.id);
      expect(await repo().get(membership.id)).toMatchObject({ status: 'active', rule: null, graceEndsAt: null });
      expect((await repo().periodsOf(membership.id)).map((one) => [one.state, one.failureMessage])).toEqual([['paid', null], ['paid', null]]);
    });

    it('ends a period refunded in full or lost to a dispute, and only flags an open dispute', async () => {
      const membership = await signedUp();
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      await settleMembership(deps(), membership.id);
      const bound = (await repo().get(membership.id))!;
      await backend.renewNow(bound.subscriptionRef!);
      await settleMembership(deps(), membership.id);
      const [first, second] = await repo().periodsOf(membership.id);
      expect([first!.state, second!.state]).toEqual(['paid', 'paid']);
      expect((await repo().get(membership.id))!.paidThrough).toBe(second!.endsAt);
      const settles = () => queued.filter((job) => job.kind === MEMBERSHIPS_SETTLE_JOB).length;
      const refundDeps: RefundDeps = {
        meta,
        sources: app.sources as never,
        writes: app.writes as never,
        providerFor: async () => ({ ok: false, code: 'NOT_INSTALLED', message: 'the one-off half is not asked' }) as never,
        subscriptionFor,
        enqueue: async (input) => void queued.push(input),
        onMoneyMoved: async (attempt, failing) => failing === undefined && periodMoneyMoved({ meta, enqueue: async (input) => void queued.push(input) }, attempt),
        now: () => clock,
      };
      // Asked here, it goes back through the recurring half; asked again once the service says it is done.
      const refund = async (attemptId: string, amount: string, key: string) => {
        const answer = await requestRefund(refundDeps, { attemptId, amount, reason: 'requested_by_customer', note: null, key: `${key}-${engine.name}`.padEnd(20, 'x'), requestedBy: 'usr_mara' });
        if (!answer.ok) throw new Error(answer.refusal.message);
        expect(answer.refund).toMatchObject({ state: 'pending', providerRefundId: expect.any(String) });
        clock += 61_000;
        return await settleRefund(refundDeps, answer.refund.id, { strict: true });
      };

      // A goodwill refund of part of it changes nothing; the membership settles again and keeps its time.
      const before = settles();
      expect(await refund(second!.attemptId!, '10.00', 'rk-part')).toMatchObject({ state: 'succeeded' });
      expect(settles()).toBeGreaterThan(before);
      await settleMembership(deps(), membership.id);
      expect((await repo().period(second!.id))!.state).toBe('paid');

      // A dispute opened: flagged, and the time still counts. The app's row, paid as a live payment records it, reads disputed.
      app.rows.get('membership_periods')!.find((row) => String(row['id']) === second!.periodKey)!['state'] = 'paid';
      const attempts = paymentAttemptsRepo(meta);
      await disputeEvent(refundDeps, (await attempts.byId(second!.attemptId!))!, { type: 'charge.dispute.created', occurredAt: clock, dispute: { status: 'open', amount: '30.00', currency: 'EUR' } });
      await settleMembership(deps(), membership.id);
      expect(await repo().period(second!.id)).toMatchObject({ state: 'disputed', disputedAt: expect.any(Number) });
      expect(app.rows.get('membership_periods')!.find((row) => String(row['id']) === second!.periodKey)).toMatchObject({ state: 'disputed' });
      const disputed = (await repo().get(membership.id))!;
      expect(disputed.paidThrough).toBe(second!.endsAt);
      expect(isCurrent(disputed, clock)).toBe(true);

      // Lost: that period paid for nothing; paid-through falls back to the first period's end.
      clock += 1_000;
      await disputeEvent(refundDeps, (await attempts.byId(second!.attemptId!))!, { type: 'charge.dispute.closed', occurredAt: clock, dispute: { status: 'lost', amount: '30.00', currency: 'EUR' } });
      await settleMembership(deps(), membership.id);
      expect((await repo().period(second!.id))!.state).toBe('refunded');
      expect((await repo().get(membership.id))!.paidThrough).toBe(first!.endsAt);

      // The first refunded in full, through the recurring half: nothing paid for remains.
      expect(await refund(first!.attemptId!, '30.00', 'rk-full')).toMatchObject({ state: 'succeeded' });
      await settleMembership(deps(), membership.id);
      expect((await repo().period(first!.id))!.state).toBe('refunded');
      const none = (await repo().get(membership.id))!;
      expect(none.paidThrough).toBeNull();
      expect(isCurrent(none, clock)).toBe(false);
    });

    it('reads what no webhook brought, asks again about the waiting, and is planned by what waits', async () => {
      const membership = await signedUp();
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      const swept = await runMembershipSweep(deps(), 'demo', 'test');
      expect(swept.events).toBeGreaterThan(0);
      expect(swept.asked).toBe(1);
      expect(queued.filter((job) => job.kind === MEMBERSHIPS_SETTLE_JOB).every((job) => job.payload['membershipId'] === membership.id)).toBe(true);
      const kept = await meta.db.selectFrom('adminium_membership_events').select(['membershipId']).execute();
      expect(kept.length).toBe(swept.events);
      // From the cursor: nothing new is read twice.
      expect((await runMembershipSweep(deps(), 'demo', 'test')).events).toBe(0);
      // Pending: hourly.
      const sweeps = () => queued.filter((job) => job.kind === MEMBERSHIPS_SWEEP_JOB).length;
      expect(await planMembershipSweeps(deps())).toBe(0);
      clock += 60 * 60_000;
      expect(await planMembershipSweeps(deps())).toBe(1);
      expect(sweeps()).toBe(1);
      // Bound and active: daily.
      await settleMembership(deps(), membership.id);
      await runMembershipSweep(deps(), 'demo', 'test');
      clock += 60 * 60_000;
      expect(await planMembershipSweeps(deps())).toBe(0);
      clock += DAY_MS;
      expect(await planMembershipSweeps(deps())).toBe(1);
      // An event nobody finished: its settle queued again after a while, backing off.
      const left = await repo().keepEvent({ provider: 'demo', mode: 'test', eventId: 'evt_left_alone', type: 'subscription.updated', membershipId: membership.id, body: {} }, clock);
      const before = queued.filter((job) => job.kind === MEMBERSHIPS_SETTLE_JOB).length;
      clock += 11 * 60_000;
      await planMembershipSweeps(deps());
      expect(queued.filter((job) => job.kind === MEMBERSHIPS_SETTLE_JOB).length).toBe(before + 1);
      expect(await repo().event(left!.id)).toMatchObject({ tries: 1, processedAt: null });
      await planMembershipSweeps(deps());
      expect(queued.filter((job) => job.kind === MEMBERSHIPS_SETTLE_JOB).length).toBe(before + 1);
    });

    it('turns nothing past due while a bank debit is on its way, and pays the period when it lands', async () => {
      const membership = await signedUp();
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      await settleMembership(deps(), membership.id);
      const bound = (await repo().get(membership.id))!;
      backend.setCard(bound.subscriptionRef!, 'settles-late');
      const periodRef = (await backend.renewNow(bound.subscriptionRef!))!;
      await settleMembership(deps(), membership.id);
      expect(await repo().get(membership.id)).toMatchObject({ status: 'active' });
      expect((await repo().periodByRef(membership.id, periodRef))!.state).toBe('due');
      await backend.settleNow(periodRef);
      await settleMembership(deps(), membership.id);
      expect((await repo().periodByRef(membership.id, periodRef))!.state).toBe('paid');
    });

    it('tells payment managers in counts and app names, live memberships only, once a day', async () => {
      const users = usersRepo(meta);
      const owner = await users.create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
      await rolesRepo(meta).assignToUser(owner.id, (await rolesRepo(meta).findBySlug('super-admin'))!.id);
      const membership = await signedUp();
      const watch = { meta, now: () => clock, appName: async () => 'Studio' };
      // A test membership tells nobody.
      expect(await runMembershipWatch(watch)).toMatchObject({ looks: 0, prices: 0, pastDue: 0 });
      await meta.db.updateTable('adminium_memberships').set({ mode: 'live', status: 'past_due', needsLook: meta.dialect === 'postgres' ? true : 1, needsLookReason: 'price' } as never).where('id', '=', membership.id).execute();
      expect(await runMembershipWatch(watch)).toMatchObject({ looks: 1, prices: 1, pastDue: 1 });
      const told = await notificationsRepo(meta).listForUser(owner.id, { limit: 20 });
      expect(told.map((one) => one.body).sort()).toEqual(['Memberships of Studio on a price set at Demo, not one of its plans: 1.', 'Memberships of Studio past due: 1.', 'Memberships of Studio that need a look: 1.'].sort());
      expect(JSON.stringify(told)).not.toContain('m@example.test');
      expect(await runMembershipWatch(watch)).toMatchObject({ looks: 0, prices: 0, pastDue: 0 });
    });

    it('puts right a member row changed behind the engine, and leaves one in step alone', async () => {
      const membership = await signedUp();
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      await settleMembership(deps(), membership.id);
      const check = { meta, sources: app.sources as never, writes: app.writes as never, now: () => clock };
      expect(await runMembershipIntegrity(check)).toMatchObject({ checked: 1, put: 0 });
      app.rows.get('memberships')![0]!['status'] = 'lapsed';
      expect(await runMembershipIntegrity(check)).toMatchObject({ checked: 1, put: 1 });
      expect(app.rows.get('memberships')![0]).toMatchObject({ status: 'active', staff_note: 'kept' });
    });

    it('never binds a sign-up made for another membership', async () => {
      const membership = await signedUp({ membershipIdAtService: 'mbr_someone_else' });
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      expect(await settleMembership(deps(), membership.id)).toEqual({ state: 'held' });
      const held = (await repo().get(membership.id))!;
      expect(held).toMatchObject({ subscriptionRef: null, needsLook: true, status: 'pending' });
      expect(isCurrent(held, clock)).toBe(false);
    });

    describe('an erased member, whose ended membership holds no ref any more', () => {
      /** What was asked of the service for money, or to end something. */
      let asked: string[];
      const service = (): SettleDeps => ({
        ...deps(),
        subscriptionFor: async (key, mode) => {
          const demo = createDemoSubscriptionProvider({ http: backend.http, credentials, mode });
          return {
            ok: true,
            key,
            mode,
            redirectHosts: [],
            provider: {
              ...demo,
              refund: async (input) => (asked.push(`refund ${input.idempotencyKey}`), await demo.refund(input)),
              cancel: async (ref, how) => (asked.push(`cancel ${ref}`), await demo.cancel(ref, how)),
            },
          };
        },
      });
      const strays = () => queued.filter((job) => job.kind === MEMBERSHIPS_STRAY_JOB);
      const workStrays = async () => {
        for (const job of strays()) await stopSecondSubscription(service(), job.payload as never);
      };
      const heard = async (which: (event: ReturnType<DemoSubscriptionBackend['events']>[number]) => boolean) => {
        const event = [...backend.events()].reverse().find(which)!;
        return await claimMembershipEvent(service(), { provider: 'demo', mode: 'test', delivery: await backend.deliveryFor(event.id, credentials.webhookSecret) });
      };

      beforeEach(() => {
        asked = [];
      });

      const paidOf = async (id: string) => (await repo().periodsOf(id)).filter((one) => one.state === 'paid').length;
      /** At least three periods paid, its person erased while it ran, then ended at the service and here. */
      const erasedAndEnded = async () => {
        const { id, signupRef } = await signedUp();
        await backend.completeSignup(signupRef!, 'succeeds');
        await settleMembership(deps(), id);
        const ref = (await repo().get(id))!.subscriptionRef!;
        for (let n = 0; n < 2; n += 1) {
          clock += 31 * DAY_MS;
          await backend.renewNow(ref);
          await settleMembership(deps(), id);
        }
        const running = (await repo().get(id))!;
        await repo().move(id, running.version, { forgottenAt: clock }, clock);
        ok(await createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' }).cancel(ref, { at: 'now' }));
        for (let n = 0; n < 6 && (await repo().get(id))!.status !== 'ended'; n += 1) {
          clock += 40 * DAY_MS;
          await settleMembership(deps(), id);
        }
        expect(await repo().get(id)).toMatchObject({ status: 'ended', subscriptionRef: ref });
        const paid = await paidOf(id);
        expect(paid).toBeGreaterThanOrEqual(3);
        queued = [];
        return { id, signupRef: signupRef!, ref, paid };
      };
      const emptied = { subscriptionRef: null, signupRef: null, customerRef: null, needsLook: false };

      it('gets nothing back for its own old subscription: the daily emptying, then the sweep, then a webhook', async () => {
        const { id, ref, paid } = await erasedAndEnded();
        expect(await sweepForgottenMemberships(service() as never)).toBe(1);
        expect(await repo().get(id)).toMatchObject(emptied);
        // The sweep reads every event of it again, from the first page on.
        expect((await runMembershipSweep(service(), 'demo', 'test')).events).toBeGreaterThan(0);
        expect(await heard((one) => one.subscriptionRef === ref)).toBe('claimed');
        await workStrays();
        expect([strays(), asked]).toEqual([[], []]);
        // What the events queued finds nothing to do either.
        for (const job of queued.filter((one) => one.kind === MEMBERSHIPS_SETTLE_JOB)) await settleMembership(service(), job.payload['membershipId'] as string);
        expect([asked, (await repo().get(id))!.status]).toEqual([[], 'ended']);
        expect(await paidOf(id)).toBe(paid);
      });

      it('nor where the sweep comes first, and the emptying after it', async () => {
        const { id, ref } = await erasedAndEnded();
        await runMembershipSweep(service(), 'demo', 'test');
        expect(await sweepForgottenMemberships(service() as never)).toBe(1);
        await runMembershipSweep(service(), 'demo', 'test');
        expect(await heard((one) => one.subscriptionRef === ref)).toBe('claimed');
        await workStrays();
        expect([strays(), asked, (await repo().get(id))!.subscriptionRef]).toEqual([[], [], null]);
      });

      it('nor by a job that waited already, by its subscription or by its sign-up', async () => {
        const { id, signupRef, ref } = await erasedAndEnded();
        await sweepForgottenMemberships(service() as never);
        expect(await stopSecondSubscription(service(), { membershipId: id, signupRef, subscriptionRef: ref })).toBe('gone');
        expect(await stopSecondSubscription(service(), { membershipId: id, signupRef, subscriptionRef: null })).toBe('gone');
        expect([asked, strays()]).toEqual([[], []]);
      });

      it('while one that ended with its sign-up never paid still has a page paid later stopped and refunded', async () => {
        const membership = await signedUp();
        const demo = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
        const customer = ok(await demo.ensureCustomer({ membershipId: membership.id, email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: `cus-${membership.id}` }));
        const later = ok(
          await demo.startSignup({ priceRef: membership.priceRef!, quantity: 1, customerRef: customer.customerRef, customerEmail: 'm@example.test', locale: null, firstChargeAt: null, joiningFee: null, successUrl: 'https://studio.example.test/m', cancelUrl: 'https://studio.example.test/m', membershipId: membership.id, idempotencyKey: `later-${membership.id}` }),
        );
        await repo().move(membership.id, membership.version, { status: 'ended' }, clock);
        await backend.completeSignup(later.signupRef, 'succeeds');
        expect(await heard((one) => one.signupRef === later.signupRef)).toBe('claimed');
        await workStrays();
        expect(asked.map((one) => one.split(' ')[0])).toEqual(['cancel', 'refund']);
      });
    });

    it('takes up a second sign-up the member finished while waiting, and stops one a bound membership never asked for', async () => {
      const membership = await signedUp();
      const provider = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
      // A second page for the same membership, as a service that answers every create anew makes it.
      const customer = ok(await provider.ensureCustomer({ membershipId: membership.id, email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: `cus-${membership.id}` }));
      const second = ok(
        await provider.startSignup({ priceRef: membership.priceRef!, quantity: 1, customerRef: customer.customerRef, customerEmail: 'm@example.test', locale: null, firstChargeAt: null, joiningFee: null, successUrl: 'https://studio.example.test/m', cancelUrl: 'https://studio.example.test/m', membershipId: membership.id, idempotencyKey: `again-${membership.id}` }),
      );
      const claim = { meta, subscriptionFor, enqueue: async (input: (typeof queued)[number] & { maxAttempts: number }) => void queued.push(input), now: () => clock };
      const deliver = async (signupRef: string) => {
        const event = [...backend.events()].reverse().find((one) => one.signupRef === signupRef)!;
        return await claimMembershipEvent(claim, { provider: 'demo', mode: 'test', delivery: await backend.deliveryFor(event.id, credentials.webhookSecret) });
      };
      // The member finishes the second page: the waiting membership takes it, and the settle binds it.
      await backend.completeSignup(second.signupRef, 'succeeds');
      expect(await deliver(second.signupRef)).toBe('claimed');
      expect((await repo().get(membership.id))!.signupRef).toBe(second.signupRef);
      expect(await settleMembership(deps(), membership.id)).toMatchObject({ state: 'settled', status: 'active', periods: 1 });
      const bound = (await repo().get(membership.id))!;
      // Then the first page too: a second subscription for a bound membership, stopped and refunded, the membership flagged.
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      expect(await deliver(membership.signupRef!)).toBe('claimed');
      const stray = queued.find((job) => job.kind === MEMBERSHIPS_STRAY_JOB)!;
      expect(stray.payload).toMatchObject({ membershipId: membership.id, signupRef: membership.signupRef });
      // The refund is made at once, and has arrived a little later.
      expect(await stopSecondSubscription(deps(), stray.payload as never)).toBe('not-refunded-yet');
      expect(await repo().get(membership.id)).toMatchObject({ needsLook: true, needsLookReason: 'secondWaits' });
      clock += DAY_MS;
      expect(await stopSecondSubscription(deps(), stray.payload as never)).toBe('stopped');
      const firstSubscription = ok(await provider.signupStatus(membership.signupRef!)).subscriptionRef!;
      expect(ok(await provider.status(firstSubscription))).toMatchObject({ status: 'ended' });
      const [taken] = ok(await provider.periods(firstSubscription, { since: null, cursor: null })).periods;
      const more = await provider.refund({ paymentRef: taken!.chargeRef!, amount: '0.01', currency: 'EUR', reason: 'other', idempotencyKey: 'more' });
      expect(isProviderError(more) && more.code).toBe('REFUND_REFUSED');
      expect(await repo().get(membership.id)).toMatchObject({ subscriptionRef: bound.subscriptionRef, status: 'active', needsLook: true, needsLookReason: 'second' });
      // Asked again, nothing is refunded twice.
      expect(await stopSecondSubscription(deps(), stray.payload as never)).toBe('stopped');
    });

    describe('a second subscription whose refund the service refuses', () => {
      /** A bound membership and a second subscription of it, paid; `refuse` says when a refund is refused, `arrived` when its debit counts as paid. */
      const secondPaid = async (refuse: () => boolean, arrived: () => boolean = () => true, refundIs: () => RefundState['status'] = () => 'succeeded') => {
        const membership = await signedUp();
        await backend.completeSignup(membership.signupRef!, 'succeeds');
        await settleMembership(deps(), membership.id);
        const demo = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
        const customer = ok(await demo.ensureCustomer({ membershipId: membership.id, email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: `cus-${membership.id}` }));
        const again = ok(
          await demo.startSignup({ priceRef: membership.priceRef!, quantity: 1, customerRef: customer.customerRef, customerEmail: 'm@example.test', locale: null, firstChargeAt: null, joiningFee: null, successUrl: 'https://studio.example.test/m', cancelUrl: 'https://studio.example.test/m', membershipId: membership.id, idempotencyKey: `again-${membership.id}` }),
        );
        await backend.completeSignup(again.signupRef, 'succeeds');
        queued = [];
        const asked: string[] = [];
        let unknown = false;
        let meanwhile = async (): Promise<void> => {};
        const provider: typeof demo = {
          ...demo,
          refund: async (input) => {
            asked.push(input.idempotencyKey);
            // As GoCardless says it: the released add-ons have one code for "not yet", "no more" and "it has its money back".
            if (refuse()) return { ok: false, code: 'REFUND_REFUSED', providerMessage: 'Try again from 8 December.', retryable: false };
            const made = await demo.refund(input);
            return isProviderError(made) ? made : { ...made, status: refundIs() };
          },
          status: async (ref) => {
            if (unknown) return { ok: false, code: 'NOT_FOUND', providerMessage: 'No such subscription.', retryable: false };
            const is = await demo.status(ref);
            return isProviderError(is) ? is : { ...is, livemode: live };
          },
          refundStatus: async (refundRef) => {
            const made = await demo.refundStatus(refundRef);
            return isProviderError(made) ? made : { ...made, status: refundIs() };
          },
          periods: async (ref, query) => {
            await meanwhile();
            const listed = await demo.periods(ref, query);
            return isProviderError(listed) || arrived() ? listed : { ...listed, periods: listed.periods.map((one) => ({ ...one, state: 'processing' as const, paidAt: null })) };
          },
        };
        let away = false;
        let live = false;
        const told = async () => (await notificationsRepo(meta).listForUser(mara, { limit: 50 })).map((one) => one.body);
        let mara = '';
        const service: SettleDeps = {
          ...deps(),
          subscriptionFor: async (key, mode) => (away ? { ok: false, code: 'NOT_INSTALLED', message: 'off' } : { ok: true, key, mode, provider, redirectHosts: [] }),
          enqueue: (job) => jobsRepo(meta).enqueue(job, clock),
        };
        const waiting = async () => (await jobsRepo(meta).activeOfKind(MEMBERSHIPS_STRAY_JOB)).map((job) => ({ id: job.id, runAt: job.runAt, payload: job.payload }));
        let input = { membershipId: membership.id, signupRef: again.signupRef, subscriptionRef: null as string | null };
        const run = () => stopSecondSubscription(service, input);
        return {
          asked,
          run,
          waiting,
          id: membership.id,
          off: (is: boolean) => (away = is),
          forget: () => (unknown = true),
          /** Taken for real money, with somebody to tell. */
          goLive: async () => {
            const person = await usersRepo(meta).create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
            await rolesRepo(meta).assignToUser(person.id, (await rolesRepo(meta).findBySlug('super-admin'))!.id);
            mara = person.id;
            live = true;
            await meta.db.updateTable('adminium_memberships').set({ mode: 'live' }).where('id', '=', membership.id).execute();
          },
          told,
          end: async () => {
            const now = (await repo().get(membership.id))!;
            expect(await repo().move(now.id, now.version, { status: 'ended' }, clock)).toMatchObject({ status: 'ended' });
          },
          /** Something else marks it. */
          alsoFor: async (why: string) => {
            const now = (await repo().get(membership.id))!;
            await repo().move(now.id, now.version, { needsLook: true, needsLookReason: why }, clock);
          },
          during: (what: () => Promise<void>) => {
            meanwhile = what;
            return run;
          },
          status: async () => (await repo().get(membership.id))!,
          reason: async () => (await repo().get(membership.id))!.needsLookReason,
          /** The look it queued for the next day. */
          nextDay: async () => {
            const jobs = await waiting();
            expect(jobs).toMatchObject([{ payload: { membershipId: membership.id } }]);
            const job = jobs[0]!;
            expect(job.runAt).toBeGreaterThan(clock);
            clock = job.runAt;
            await meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', dedupeKey: null }).where('id', '=', job.id).execute();
            input = job.payload as typeof input;
            return run();
          },
        };
      };

      it('asks again every day and never says refunded before it is', async () => {
        const from = T0 + 7 * DAY_MS;
        const one = await secondPaid(() => clock < from);
        expect(await one.run()).toBe('not-refunded-yet');
        expect(await one.reason()).toBe('secondWaits');
        let days = 0;
        while ((await one.nextDay()) === 'not-refunded-yet') {
          expect(await one.reason()).toBe('secondWaits');
          days += 1;
        }
        expect(clock).toBeGreaterThanOrEqual(from);
        expect(days).toBeLessThan(8);
        expect([await one.reason(), await one.waiting()]).toEqual(['second', []]);
        // Refunded once, and known: an event that comes later asks nothing.
        const times = one.asked.length;
        expect([await one.run(), one.asked.length, await one.reason()]).toEqual(['stopped', times, 'second']);
      });

      it('hands what is refused for ten days to a person, says so, and never asks for it by itself again', async () => {
        let refuses = true;
        const one = await secondPaid(() => refuses);
        expect(await one.run()).toBe('not-refunded-yet');
        while ((await one.nextDay()) === 'not-refunded-yet') expect(clock).toBeLessThan(T0 + 12 * DAY_MS);
        expect([await one.reason(), await one.waiting()]).toEqual(['secondKept', []]);
        // They gave it back by bank transfer. The service would take the refund now.
        refuses = false;
        const times = one.asked.length;
        expect([await one.run(), one.asked.length, await one.reason()]).toEqual(['stopped', times, 'secondKept']);
      });

      it('waits for a debit that is still on its way, and gives it back when it has arrived', async () => {
        const one = await secondPaid(() => false, () => clock > T0 + 4 * DAY_MS);
        expect(await one.run()).toBe('not-refunded-yet');
        expect([one.asked, await one.reason()]).toEqual([[], 'secondWaits']);
        while ((await one.nextDay()) === 'not-refunded-yet') expect(clock).toBeLessThan(T0 + 8 * DAY_MS);
        expect([one.asked.length, await one.reason()]).toEqual([1, 'second']);
      });

      it('goes on the next day where the service was away for as long as a job tries, from the first time on', async () => {
        const one = await secondPaid(() => clock < T0 + 3 * DAY_MS);
        one.off(true);
        for (let tries = 0; tries < 12; tries += 1) {
          await expect(one.run()).rejects.toThrow('off');
          clock += 60_000;
        }
        one.off(false);
        // Nothing was asked yet; the job of the next day does all of it.
        expect([one.asked.length, (await one.waiting()).length]).toEqual([0, 1]);
        expect([await one.nextDay(), await one.nextDay()]).toEqual(['not-refunded-yet', 'not-refunded-yet']);
        one.off(true);
        for (let tries = 0; tries < 12; tries += 1) await expect(one.run()).rejects.toThrow('off');
        one.off(false);
        expect((await one.waiting()).length).toBe(1);
        while ((await one.nextDay()) === 'not-refunded-yet') expect(clock).toBeLessThan(T0 + 8 * DAY_MS);
        expect([await one.reason(), await one.waiting()]).toEqual(['second', []]);
      });

      it('asks no more once a person has checked it off, and does not put the mark back', async () => {
        const one = await secondPaid(() => clock < T0 + 7 * DAY_MS);
        await one.run();
        await one.nextDay();
        const times = one.asked.length;
        // Given back by bank transfer.
        expect(await checkSecondOff(meta, one.id, clock)).toBe(true);
        expect(await checkSecondOff(meta, one.id, clock)).toBe(false);
        expect(await one.nextDay()).toBe('stopped');
        expect([one.asked.length, (await one.status()).needsLook, await one.waiting()]).toEqual([times, false, []]);
        // Nor when an event of it comes after the seventh day, when the service would refund it.
        clock = T0 + 9 * DAY_MS;
        expect([await one.run(), await one.run()]).toEqual(['stopped', 'stopped']);
        expect([one.asked.length, (await one.status()).needsLook]).toEqual([times, false]);
      });

      it('hears of a check-off that comes while it is asking', async () => {
        let checkNow = false;
        const one = await secondPaid(() => true, () => true);
        await one.run();
        const job = (await one.waiting())[0]!;
        clock = job.runAt;
        // Checked off between the reading of the subscription and its refund.
        const at = one.during(async () => {
          if (!checkNow) await checkSecondOff(meta, one.id, clock);
          checkNow = true;
        });
        expect(await at()).toBe('stopped');
        expect([(await one.status()).needsLook, one.asked.length]).toEqual([false, 1]);
      });

      it('calls a refund on its way refunded only when it has arrived, and one that came back a person’s', async () => {
        let is: RefundState['status'] = 'pending';
        const one = await secondPaid(() => false, () => true, () => is);
        expect(await one.run()).toBe('not-refunded-yet');
        expect(await one.nextDay()).toBe('not-refunded-yet');
        expect([one.asked.length, await one.reason()]).toEqual([1, 'secondWaits']);
        is = 'succeeded';
        expect([await one.nextDay(), one.asked.length, await one.reason()]).toEqual(['stopped', 1, 'second']);
      });

      it('hands a refund that came back days later to a person, and asks for no other', async () => {
        let is: RefundState['status'] = 'pending';
        const one = await secondPaid(() => false, () => true, () => is);
        await one.run();
        is = 'failed';
        expect([await one.nextDay(), one.asked.length, await one.reason()]).toEqual(['stopped', 1, 'secondKept']);
        expect([await one.run(), one.asked.length]).toEqual(['stopped', 1]);
      });

      it('hands the money to a person where the service does not know the subscription any more', async () => {
        const one = await secondPaid(() => true);
        await one.run();
        one.forget();
        expect([await one.nextDay(), await one.reason(), await one.waiting()]).toEqual(['gone', 'secondKept', []]);
      });

      it.each(['price', 'chargedAfter'])('asks no more once it was checked off, whatever marks the membership after that (%s)', async (why) => {
        const one = await secondPaid(() => clock < T0 + 2 * DAY_MS);
        await one.run();
        expect(await checkSecondOff(meta, one.id, clock)).toBe(true);
        await one.alsoFor(why);
        const times = one.asked.length;
        expect(await one.nextDay()).toBe('stopped');
        clock = T0 + 5 * DAY_MS;
        expect([await one.run(), one.asked.length, await one.reason(), await one.waiting()]).toEqual(['stopped', times, why, []]);
      });

      it('leaves to a person what was charged before a check-off and nothing is known of, and asks for none of it', async () => {
        const one = await secondPaid(() => true);
        await one.run();
        // As the version before left it, and somebody checked that off.
        await meta.db.deleteFrom('adminium_payment_settings').where('name', 'like', 'membership-second:%').execute();
        await one.alsoFor('second');
        clock += DAY_MS;
        expect(await checkSecondOff(meta, one.id, clock)).toBe(true);
        const times = one.asked.length;
        expect([await one.run(), one.asked.length, await one.reason()]).toEqual(['stopped', times, 'secondKept']);
      });

      it('goes on following a refund that was on its way when it was checked off: quiet when it arrives', async () => {
        let is: RefundState['status'] = 'pending';
        const one = await secondPaid(() => false, () => true, () => is);
        await one.run();
        expect(await checkSecondOff(meta, one.id, clock)).toBe(true);
        expect([await one.nextDay(), await one.nextDay()]).toEqual(['not-refunded-yet', 'not-refunded-yet']);
        expect((await one.status()).needsLook).toBe(false);
        is = 'succeeded';
        expect([await one.nextDay(), (await one.status()).needsLook, one.asked.length, await one.waiting()]).toEqual(['stopped', false, 1, []]);
      });

      it('and said again when it comes back, to be checked off once more', async () => {
        let is: RefundState['status'] = 'pending';
        const one = await secondPaid(() => false, () => true, () => is);
        await one.goLive();
        await one.end();
        await one.run();
        expect(await checkSecondOff(meta, one.id, clock)).toBe(true);
        await one.nextDay();
        expect(await one.told()).toEqual([]);
        is = 'failed';
        expect([await one.nextDay(), await one.reason(), one.asked.length, (await one.told()).length]).toEqual(['stopped', 'secondKept', 1, 1]);
        expect(await checkSecondOff(meta, one.id, clock)).toBe(true);
        expect([await one.run(), (await one.status()).needsLook, one.asked.length, (await one.told()).length]).toEqual(['stopped', false, 1, 1]);
      });

      it.each(['before', 'while'])('says it on a membership that ended %s the refund was asked for, tells the managers once, and can be checked off', async (when) => {
        const one = await secondPaid(() => true);
        await one.goLive();
        if (when === 'before') await one.end();
        await one.run();
        expect(await one.reason()).toBe('secondWaits');
        if (when === 'while') await one.end();
        while ((await one.nextDay()) === 'not-refunded-yet') {
          expect(clock).toBeLessThan(T0 + 12 * DAY_MS);
          expect([await one.reason(), await one.told()]).toEqual(['secondWaits', []]);
        }
        expect([await one.reason(), await one.waiting()]).toEqual(['secondKept', []]);
        const told = await one.told();
        expect(told).toHaveLength(1);
        expect(told[0]).toMatch(/^studio: a second subscription was cancelled, and not all it took is known to be refunded\. Look at Demo for \S+, and give back what is missing\.$/);
        await one.run();
        const times = one.asked.length;
        expect(await one.told()).toHaveLength(1);
        expect(await checkSecondOff(meta, one.id, clock)).toBe(true);
        expect([await one.run(), one.asked.length, await one.status()]).toMatchObject(['stopped', times, { status: 'ended', needsLook: false, needsLookReason: null }]);
      });

      it('asks no more where one that has ended is checked off while its refund waits', async () => {
        const one = await secondPaid(() => clock < T0 + 3 * DAY_MS);
        await one.end();
        await one.run();
        expect(await checkSecondOff(meta, one.id, clock)).toBe(true);
        const times = one.asked.length;
        clock = T0 + 4 * DAY_MS;
        expect([await one.run(), one.asked.length, (await one.status()).needsLook]).toEqual(['stopped', times, false]);
      });

      it('tells the managers where another mark that must stay covers the words', async () => {
        const one = await secondPaid(() => true);
        await one.goLive();
        await one.run();
        await one.alsoFor('selfDeleted');
        while ((await one.nextDay()) === 'not-refunded-yet') expect(clock).toBeLessThan(T0 + 12 * DAY_MS);
        expect([await one.reason(), (await one.told()).length, await one.waiting()]).toEqual(['selfDeleted', 1, []]);
      });

      it('gives a second its money back after the member was erased, too', async () => {
        const one = await secondPaid(() => clock < T0 + 7 * DAY_MS);
        await one.run();
        await one.end();
        expect(await repo().forgetEnded(one.id, clock)).toBe(true);
        while ((await one.nextDay()) === 'not-refunded-yet') expect(clock).toBeLessThan(T0 + 10 * DAY_MS);
        expect([await one.reason(), await one.waiting()]).toEqual(['second', []]);
      });

      it.each([false, true])('tells the managers where the membership goes with its database connection while its money waits; checked off before: %s', async (checked) => {
        const one = await secondPaid(() => true);
        await one.goLive();
        await one.run();
        if (checked) await checkSecondOff(meta, one.id, clock);
        const times = one.asked.length;
        await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).delete(connectionId);
        expect(await repo().get(one.id)).toBeNull();
        expect([await one.nextDay(), one.asked.length, await one.waiting()]).toEqual(['gone', times, []]);
        await one.run();
        const told = await one.told();
        expect(told).toHaveLength(checked ? 0 : 1);
        if (!checked) expect(told[0]).toContain('studio: a second subscription was cancelled');
      });

      it('asks once about one an earlier version called refunded, and says plainly that it is not known', async () => {
        const one = await secondPaid(() => true);
        await one.run();
        // As the version before left it: marked as refunded, with nothing kept of the money.
        await meta.db.deleteFrom('adminium_payment_settings').where('name', 'like', 'membership-second:%').execute();
        const now = await one.status();
        await repo().move(one.id, now.version, { needsLookReason: 'second' }, clock);
        clock = T0 + 40 * DAY_MS;
        for (const job of await one.waiting()) await jobsRepo(meta).cancel(job.id, clock);
        const times = one.asked.length;
        expect([await one.run(), one.asked.length, await one.reason(), await one.waiting()]).toEqual(['stopped', times + 1, 'secondKept', []]);
      });
    });

    it("claims a membership's event once and queues its settle; not one about a subscription it never made", async () => {
      const membership = await signedUp();
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      const event = [...backend.events()].reverse().find((one) => one.signupRef === membership.signupRef)!;
      const delivery = await backend.deliveryFor(event.id, credentials.webhookSecret);
      const claim = { meta, subscriptionFor, enqueue: async (input: (typeof queued)[number] & { maxAttempts: number }) => void queued.push(input), now: () => clock };
      expect(await claimMembershipEvent(claim, { provider: 'demo', mode: 'test', delivery })).toBe('claimed');
      expect(await claimMembershipEvent(claim, { provider: 'demo', mode: 'test', delivery })).toBe('claimed');
      expect(queued.filter((job) => job.kind === MEMBERSHIPS_SETTLE_JOB).map((job) => job.dedupeKey)).toEqual([`${MEMBERSHIPS_SETTLE_JOB}:${membership.id}`, `${MEMBERSHIPS_SETTLE_JOB}:${membership.id}`]);
      const kept = await meta.db.selectFrom('adminium_membership_events').selectAll().execute();
      expect(kept.map((row) => [row.eventId, row.membershipId])).toEqual([[event.id, membership.id]]);
      // The settle reads the service after it: the event is done.
      await settleMembership(deps(), membership.id);
      expect((await meta.db.selectFrom('adminium_membership_events').select('processedAt').execute()).every((row) => row.processedAt !== null)).toBe(true);
      // Another membership's sign-up at the same service, unknown here; another mode; a service with no recurring half.
      const strange = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
      const price = ok(await strange.ensurePrice({ productKey: 'other:memberships', planKey: 'x', name: 'Other', amount: '5.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null, idempotencyKey: 'other' }));
      const otherCustomer = ok(await strange.ensureCustomer({ membershipId: 'mbr_elsewhere', email: 'o@example.test', locale: null, knownRef: null, idempotencyKey: 'cus-other' }));
      const other = ok(await strange.startSignup({ priceRef: price.priceRef, quantity: 1, customerRef: otherCustomer.customerRef, customerEmail: 'o@example.test', locale: null, firstChargeAt: null, joiningFee: null, successUrl: 'https://o.example.test', cancelUrl: 'https://o.example.test', membershipId: 'mbr_elsewhere', idempotencyKey: 'signup-other' }));
      await backend.completeSignup(other.signupRef, 'succeeds');
      const otherEvent = [...backend.events()].reverse().find((one) => one.signupRef === other.signupRef)!;
      const otherDelivery = await backend.deliveryFor(otherEvent.id, credentials.webhookSecret);
      expect(await claimMembershipEvent(claim, { provider: 'demo', mode: 'test', delivery: otherDelivery })).toBe('not-ours');
      expect(await claimMembershipEvent(claim, { provider: 'demo', mode: 'live', delivery })).toBe('not-ours');
      expect(await claimMembershipEvent(claim, { provider: 'paypal', mode: 'test', delivery })).toBe('not-ours');
    });
  });
}
