// SPDX-License-Identifier: AGPL-3.0-only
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
 * bound. The webhook's claim keeps an event of a membership once and queues
 * its settle; one about a subscription the engine never made is not claimed.
 */
import { createDemoSubscriptionBackend, createDemoSubscriptionProvider, isProviderError, type DemoSubscriptionBackend, type PaymentMode } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, paymentAttemptsRepo, type Membership, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { claimMembershipEvent, MEMBERSHIPS_SETTLE_JOB } from '../src/memberships/events.js';
import { settleMembership, type SettleDeps } from '../src/memberships/settle.js';
import { DAY_MS, isCurrent } from '../src/memberships/states.js';
import { PAYMENTS_RECORD_JOB } from '../src/payments/record.js';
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
      backend.setCard(bound.subscriptionRef!, 'succeeds');
      await backend.retryNow(bound.subscriptionRef!);
      await settleMembership(deps(), membership.id);
      expect(await repo().get(membership.id)).toMatchObject({ status: 'active', rule: null, graceEndsAt: null });
      expect((await repo().periodsOf(membership.id)).map((one) => one.state)).toEqual(['paid', 'paid']);
    });

    it('never binds a sign-up made for another membership', async () => {
      const membership = await signedUp({ membershipIdAtService: 'mbr_someone_else' });
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      expect(await settleMembership(deps(), membership.id)).toEqual({ state: 'held' });
      const held = (await repo().get(membership.id))!;
      expect(held).toMatchObject({ subscriptionRef: null, needsLook: true, status: 'pending' });
      expect(isCurrent(held, clock)).toBe(false);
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
