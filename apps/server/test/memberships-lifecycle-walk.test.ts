// SPDX-License-Identifier: MIT
/**
 * A MEMBERSHIP'S LIFE against the demo service, on every meta store: the
 * moves a hands-on walk takes, each checked in meta and in the app's row.
 *
 * A card trial cancelled keeps the member to the trial's end. A pause booked
 * from paid-through keeps the membership running until that day, though the
 * service pauses at once, and the daily job begins it then. Ending every
 * membership ends a paused one at once, and a booked pause with its paid
 * days kept; a try again of an end asked before an undo touches nobody, and
 * an end asked after it still works. A withdrawal leaves no paid time past
 * today. A resume whose charge is declined says so, and the membership
 * stays paused. A booked pause taken back renews on its old day with
 * nothing charged.
 */
import { createDemoSubscriptionBackend, createDemoSubscriptionProvider, isProviderError, type DemoSubscriptionBackend, type PaymentMode, type SubscriptionProvider } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, type Membership, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { cancelAtEnd, withdraw, type ActionDeps } from '../src/memberships/actions.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { endEveryState, runEndEvery } from '../src/memberships/end-every.js';
import { settleMembership } from '../src/memberships/settle.js';
import { pauseMembership, resumeMembership } from '../src/memberships/staff.js';
import { DAY_MS, endsAtOf, isCurrent } from '../src/memberships/states.js';
import type { SubscriptionLookup } from '../src/payments/subscription-providers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const credentials = { secretKey: 'demo_test_lifewalk01', webhookSecret: 'demo_whsec_lifewalk01' };
const mapping = membershipEntrySchema.parse(entry());
const T0 = Date.UTC(2026, 11, 1, 9);

/** The app's tables, in memory: rows by table, made and changed as the write service would. */
function appTables() {
  const rows = new Map<string, Row[]>([['memberships', [1, 2, 3].map((id) => ({ id, status: 'pending' }))], ['membership_periods', []]]);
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
    create: async (input: { target: { table: { name: string } }; values: Row }) => {
      const row = { id: next++, ...input.values };
      rows.get(input.target.table.name)!.push(row);
      return row;
    },
    update: async (input: { target: { table: { name: string } }; pk: Row; values: Row }) => {
      const row = rows.get(input.target.table.name)!.find((one) => one['id'] === input.pk['id'])!;
      Object.assign(row, input.values);
      return { row } as never;
    },
  };
  return { rows, sources, writes };
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a membership's life [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let clock = T0;
    let backend: DemoSubscriptionBackend;
    let app: ReturnType<typeof appTables>;
    let connectionId: string;
    /** Subscriptions whose cancel the service cannot be reached for. */
    let unreachable: Set<string>;
    const name = () => ({ connectionId, appKey: 'studio', membersTable: 'memberships' });
    const subscriptionFor = async (key: string, mode: PaymentMode): Promise<SubscriptionLookup> => {
      if (key !== 'demo' || mode !== 'test') return { ok: false, code: 'NOT_INSTALLED', message: 'no' };
      const real = createDemoSubscriptionProvider({ http: backend.http, credentials, mode });
      const provider: SubscriptionProvider = { ...real, cancel: async (ref, input) => (unreachable.has(ref) ? { ok: false, code: 'UNAVAILABLE', providerMessage: 'away', retryable: true } : real.cancel(ref, input)) };
      return { ok: true, key, mode, provider, redirectHosts: [] };
    };
    const deps = (): ActionDeps => ({ meta, sources: app.sources as never, writes: app.writes as never, subscriptionFor, enqueue: async () => undefined, now: () => clock });
    const repo = () => membershipsRepo(meta);
    const get = async (id: string) => (await repo().get(id))!;
    const ok = <T>(answer: T): Exclude<T, { ok: false }> => {
      if (isProviderError(answer)) throw new Error(`${answer.code}: ${answer.providerMessage}`);
      return answer as Exclude<T, { ok: false }>;
    };
    const service = () => createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
    const rowOf = (member: string) => app.rows.get('memberships')!.find((row) => String(row['id']) === member)!;

    /** A member signed up at the demo and settled: paid, or on a card trial whose first charge is `firstChargeAt`. */
    const member = async (memberKey: string, firstChargeAt: number | null = null): Promise<Membership> => {
      const started = await repo().start({ connectionId, appKey: 'studio', membersTable: 'memberships', customerKey: memberKey, memberKey, way: 'provider', provider: 'demo', mode: 'test', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'pending' }, clock);
      if (!started.ok) throw new Error('slot taken');
      const id = started.membership.id;
      const price = ok(await service().ensurePrice({ productKey: 'studio:memberships', planKey: '7', name: 'Monthly', amount: '30.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null, idempotencyKey: 'price-7' }));
      const customer = ok(await service().ensureCustomer({ membershipId: id, email: `m${memberKey}@example.test`, locale: null, knownRef: null, idempotencyKey: `cus-${id}` }));
      const signup = ok(
        await service().startSignup({ priceRef: price.priceRef, quantity: 1, customerRef: customer.customerRef, customerEmail: `m${memberKey}@example.test`, locale: null, firstChargeAt, joiningFee: null, successUrl: 'https://studio.example.test/m', cancelUrl: 'https://studio.example.test/m', membershipId: id, idempotencyKey: `signup-${id}` }),
      );
      await repo().move(id, started.membership.version, { signupRef: signup.signupRef, priceRef: price.priceRef }, clock);
      await backend.completeSignup(signup.signupRef, 'succeeds');
      await settleMembership(deps(), id);
      return get(id);
    };

    /** A paid member whose pause, booked from paid-through, has begun. */
    const pausedMember = async (memberKey: string): Promise<Membership> => {
      const one = await member(memberKey);
      expect(await pauseMembership(deps(), mapping, one)).toEqual({ ok: true });
      clock = one.paidThrough! + 60_000;
      await runMembershipsDaily(deps(), connectionId);
      const paused = await get(one.id);
      expect(paused.status).toBe('paused');
      return paused;
    };

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      clock = T0;
      unreachable = new Set();
      backend = createDemoSubscriptionBackend({ now: () => clock });
      app = appTables();
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      const made = await repo().installSettings({ connectionId, appKey: 'studio', membersTable: 'memberships' }, mapping, ['provider'], clock);
      await repo().changeSettings(made.id, made.version, { enabled: true, failedRule: 'grace', graceDays: 3 }, null, clock);
    }, 60_000);
    afterEach(async () => {
      await handle.destroy();
    });

    it('keeps a cancelled card trial current to the trial end, which is when it ends', async () => {
      const trialEnd = T0 + 14 * DAY_MS;
      const one = await member('1', trialEnd);
      expect(one).toMatchObject({ status: 'trialing', trialEndsAt: trialEnd, paidThrough: null });
      expect(await cancelAtEnd(deps(), mapping, one, null)).toEqual({ ok: true });
      const cancelling = await get(one.id);
      expect(cancelling.status).toBe('cancelling');
      expect(isCurrent(cancelling, clock)).toBe(true);
      expect(isCurrent(cancelling, trialEnd - 1)).toBe(true);
      expect(isCurrent(cancelling, trialEnd)).toBe(false);
      expect(endsAtOf(cancelling)).toBe(trialEnd);
    });

    it('keeps a pause booked from paid-through running until that day, then pauses it', async () => {
      const one = await member('1');
      expect(await pauseMembership(deps(), mapping, one)).toEqual({ ok: true });
      // The service paused at once; the member keeps the days paid.
      expect(ok(await service().status(one.subscriptionRef!)).status).toBe('paused');
      const booked = await get(one.id);
      expect(booked).toMatchObject({ status: 'active', pauseFrom: one.paidThrough, paidThrough: one.paidThrough });
      expect(isCurrent(booked, clock)).toBe(true);
      expect(rowOf('1')['status']).toBe('active');
      // A settle meanwhile (a webhook of the pause) keeps it so.
      clock = one.paidThrough! - DAY_MS;
      await settleMembership(deps(), one.id);
      await runMembershipsDaily(deps(), connectionId);
      expect((await get(one.id)).status).toBe('active');
      // On the day the daily job begins it.
      clock = one.paidThrough! + 60_000;
      await runMembershipsDaily(deps(), connectionId);
      const paused = await get(one.id);
      expect(paused.status).toBe('paused');
      expect(isCurrent(paused, clock)).toBe(false);
      expect(rowOf('1')['status']).toBe('paused');
    });

    it('ends a paused membership at once when every membership is ended, and keeps a booked pause to its paid end', async () => {
      const paused = await pausedMember('1');
      const booked = await member('2');
      expect(await pauseMembership(deps(), mapping, booked)).toEqual({ ok: true });
      expect(await runEndEvery(deps(), name(), false, 'usr_1', clock + 4 * DAY_MS, clock)).toEqual({ done: 2, away: 0 });
      expect(await get(paused.id)).toMatchObject({ status: 'ended' });
      expect(ok(await service().status(paused.subscriptionRef!)).status).toBe('ended');
      expect(rowOf('1')['status']).toBe('ended');
      // Paid ahead: ended at the service, its paid days kept here.
      const ending = await get(booked.id);
      expect(ending).toMatchObject({ status: 'cancelling', pauseFrom: null, paidThrough: booked.paidThrough });
      expect(isCurrent(ending, clock)).toBe(true);
      expect(ok(await service().status(booked.subscriptionRef!)).status).toBe('ended');
      // Both are kept apart as ended at once, so the undo can say it cannot take them back.
      expect((await endEveryState(deps(), name()))!.atOnce.sort()).toEqual([paused.id, booked.id].sort());
      // Taking it back cannot bring an ended subscription back: refused, and the run completes.
      clock += 60_000;
      expect(await runEndEvery(deps(), name(), true, 'usr_1', null, clock)).toEqual({ done: 0, away: 0 });
      expect((await get(booked.id)).status).toBe('cancelling');
      expect((await endEveryState(deps(), name()))!.atOnce).toHaveLength(2);
    });

    it('never ends again on a try again of an end asked before the undo', async () => {
      const reached = await member('1');
      const away = await member('2');
      unreachable.add(away.subscriptionRef!);
      const askedAt = clock;
      // The end's first try: one member reached, one not, so the job will try again.
      await expect(runEndEvery(deps(), name(), false, 'usr_1', clock + 4 * DAY_MS, askedAt)).rejects.toThrow('1 memberships could not be reached');
      expect((await get(reached.id)).status).toBe('cancelling');
      // Staff take it back.
      clock += 60_000;
      const undoneAt = clock;
      expect(await runEndEvery(deps(), name(), true, 'usr_1', null, undoneAt)).toEqual({ done: 1, away: 0 });
      expect((await get(reached.id)).status).toBe('active');
      // The service is back, and the end's job tries again: nobody is touched, the undo stands.
      unreachable.clear();
      clock += 40_000;
      expect(await runEndEvery(deps(), name(), false, 'usr_1', askedAt + 4 * DAY_MS, askedAt)).toEqual({ done: 0, away: 0 });
      expect((await get(reached.id)).status).toBe('active');
      expect((await get(away.id)).status).toBe('active');
      expect(await endEveryState({ meta }, name())).toMatchObject({ undone: true, undoneAt });
      // An end asked after the undo still works.
      clock += 60_000;
      expect(await runEndEvery(deps(), name(), false, 'usr_1', clock + 4 * DAY_MS, clock)).toEqual({ done: 2, away: 0 });
      expect((await get(reached.id)).status).toBe('cancelling');
      expect((await get(away.id)).status).toBe('cancelling');
      expect(await endEveryState({ meta }, name())).toMatchObject({ undone: false, at: clock });
      // …and the undo's own late try again leaves that new end alone.
      expect(await runEndEvery(deps(), name(), true, 'usr_1', null, undoneAt)).toEqual({ done: 0, away: 0 });
      expect((await get(reached.id)).status).toBe('cancelling');
    });

    it('leaves no paid time past today on a withdrawal', async () => {
      const one = await member('1');
      expect(one.paidThrough).toBeGreaterThan(clock + 27 * DAY_MS);
      clock += 2 * DAY_MS;
      const refunds: string[] = [];
      const refund = async (_attemptId: string, amount: string) => {
        refunds.push(amount);
        return true;
      };
      expect(await withdraw({ ...deps(), refund }, mapping, one)).toMatchObject({ ok: true });
      expect(refunds).toEqual(['30.00']);
      expect(await get(one.id)).toMatchObject({ status: 'ended', paidThrough: clock });
      expect(rowOf('1')).toMatchObject({ status: 'ended', paid_through: new Date(clock - 1).toISOString().slice(0, 10) });
    });

    it('takes a booked pause back with nothing charged: the old renewal day stands', async () => {
      const one = await member('1');
      expect(await pauseMembership(deps(), mapping, one)).toEqual({ ok: true });
      clock = one.paidThrough! - 5 * DAY_MS;
      const charges = async () => ok(await service().periods(one.subscriptionRef!, { since: null, cursor: null })).periods.length;
      const before = await charges();
      expect(await resumeMembership(deps(), mapping, await get(one.id), null)).toEqual({ ok: true });
      expect(await charges()).toBe(before);
      expect(ok(await service().status(one.subscriptionRef!))).toMatchObject({ status: 'active', currentPeriodEnd: one.paidThrough });
      expect(await get(one.id)).toMatchObject({ status: 'active', pauseFrom: null, paidThrough: one.paidThrough, renewsOn: one.paidThrough });
      expect(rowOf('1')['status']).toBe('active');
      // It renews on the old day, one period on.
      clock = one.paidThrough! + 60_000;
      await settleMembership(deps(), one.id);
      expect((await get(one.id)).paidThrough).toBeGreaterThan(one.paidThrough!);
    });

    it('refuses to take back a pause the service has begun', async () => {
      const paused = await pausedMember('1');
      // The engine's record still says booked (a daily job not yet run), but the paid period has ended.
      const booked = { ...paused, status: 'active' as const };
      expect(await resumeMembership(deps(), mapping, booked, null)).toEqual({ ok: false, code: 'NOT_NOW', message: 'The pause has begun: resume the membership instead.' });
      expect(ok(await service().status(paused.subscriptionRef!)).status).toBe('paused');
    });

    it('says a resume whose charge was declined, and keeps the membership paused', async () => {
      const paused = await pausedMember('1');
      backend.setCard(paused.subscriptionRef!, 'fails');
      expect(await resumeMembership(deps(), mapping, paused, null)).toEqual({ ok: false, code: 'NOT_NOW', message: 'The card was declined: the membership stays paused.' });
      expect(ok(await service().status(paused.subscriptionRef!)).status).toBe('paused');
      expect(await get(paused.id)).toMatchObject({ status: 'paused', pauseFrom: paused.pauseFrom });
      expect(rowOf('1')['status']).toBe('paused');
      // A card that works then resumes it.
      backend.setCard(paused.subscriptionRef!, 'succeeds');
      expect(await resumeMembership(deps(), mapping, await get(paused.id), null)).toEqual({ ok: true });
      expect(await get(paused.id)).toMatchObject({ status: 'active', pauseFrom: null });
    });
  });
}
