// SPDX-License-Identifier: AGPL-3.0-only
/**
 * JOINING, AND WHAT A MEMBER DOES THEMSELF, against the demo service on
 * every meta store. The app's tables are an in-memory stand-in, as in the
 * settle's tests.
 *
 * A start takes the slot, makes the member row pending with its legal
 * columns, and answers the service's page; a start again while that sign-up
 * is open answers the same page, and once paid, refuses. A no-card trial
 * starts at once, once per person by their address however it is written. A
 * pay-link start makes its first period due. A service that cannot be
 * reached refuses, and lets the slot go.
 *
 * A member cancels at the period's end and takes it back; a change at the
 * renewal is booked, and takes once a period of the new plan is paid; the
 * card page is the service's own; a trial joins through a sign-up; a
 * withdrawal ends the membership and asks the whole charge back.
 */
import { addInterval, createDemoSubscriptionBackend, createDemoSubscriptionProvider, type DemoSubscriptionBackend, type PaymentMode } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, type MembershipSettings, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { cancelAtEnd, cancelTakesAt, changePlan, manageCard, previewUpgrade, undoCancel, withdraw, withdrawalEnded, withdrawalRefund } from '../src/memberships/actions.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { claimMembershipEvent, SIGNUP_DECLINES_TO_END } from '../src/memberships/events.js';
import { settleMembership } from '../src/memberships/settle.js';
import { joinFromTrial, normalisedAddress, startMembership, type SignupDeps, type StartRequest } from '../src/memberships/signup.js';
import { DAY_MS } from '../src/memberships/states.js';
import type { SubscriptionLookup } from '../src/payments/subscription-providers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const credentials = { secretKey: 'demo_test_signup01', webhookSecret: 'demo_whsec_signup01' };
const mapping = membershipEntrySchema.parse(entry());
const T0 = Date.UTC(2026, 11, 1, 9);

const plan = (over: Partial<MembershipPlan> = {}): MembershipPlan => ({
  key: '7',
  name: 'Monthly',
  amount: '30.00',
  currency: 'EUR',
  interval: 'month',
  intervalCount: 1,
  trialDays: 0,
  active: true,
  maxQuantity: 1,
  joiningFee: null,
  maxPeriods: null,
  minimumPeriods: null,
  ...over,
});

/** The app's tables, in memory: rows by table, made and changed as the write service would. */
function appTables() {
  const rows = new Map<string, Row[]>([
    ['memberships', []],
    ['membership_periods', []],
  ]);
  let next = 100;
  const columns = [...new Set(['id', 'staff_note', ...Object.values(mapping.member).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.member.status.column, 'legal_version', 'terms_accepted_at', 'early_start', ...Object.values(mapping.periods).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.periods.state.column])];
  const tableOf = (name: string) => ({ id: name, name, schema: 'main', primaryKey: ['id'], columns: new Map(columns.map((column) => [column, { name: column, logicalType: column === 'id' ? 'integer' : 'text' }])) });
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
  describe.skipIf(!engine.available)(`joining a membership [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let clock = T0;
    let backend: DemoSubscriptionBackend;
    let app: ReturnType<typeof appTables>;
    let connectionId: string;
    let settings: MembershipSettings;
    let away = false;
    /** What each sign-up was asked with, after the key: the sign-up asked for before, if any. */
    let knownRefs: (string | null | undefined)[] = [];
    const asked = (provider: ReturnType<typeof createDemoSubscriptionProvider>): ReturnType<typeof createDemoSubscriptionProvider> => ({
      ...provider,
      startSignup: async (input) => {
        knownRefs.push(input.knownRef);
        return await provider.startSignup(input);
      },
    });
    let offHost = false;
    // The demo answers in test mode only; a test of live sign-ups lets it stand in for a live service, its answers said to be live.
    let liveToo = false;
    // A service that changes the price from the next period only, as PayPal does.
    let nextOnly = false;
    const demoAsLive = () => {
      const demo = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
      return {
        ...demo,
        readEvent: async (delivery: Parameters<typeof demo.readEvent>[0]) => {
          const event = await demo.readEvent(delivery);
          return 'code' in event ? event : { ...event, livemode: true };
        },
        signupStatus: async (ref: string) => {
          const state = await demo.signupStatus(ref);
          return 'code' in state ? state : { ...state, livemode: true };
        },
      };
    };
    const subscriptionFor = async (key: string, mode: PaymentMode): Promise<SubscriptionLookup> =>
      !away && key === 'demo' && (mode === 'test' || liveToo)
        ? offHost
          ? // An add-on whose pages are on hosts it never declared.
            { ok: true, key: 'payments-elsewhere', mode, provider: createDemoSubscriptionProvider({ http: backend.http, credentials, mode }), redirectHosts: ['checkout.stripe.com'] }
          : { ok: true, key, mode, provider: mode === 'live' ? demoAsLive() : nextOnly ? { ...asked(createDemoSubscriptionProvider({ http: backend.http, credentials, mode })), changesAtOnce: false } : asked(createDemoSubscriptionProvider({ http: backend.http, credentials, mode })), redirectHosts: [] }
        : { ok: false, code: 'NOT_INSTALLED', message: 'no' };
    const deps = (): SignupDeps => ({ meta, sources: app.sources as never, writes: app.writes as never, subscriptionFor, enqueue: async () => undefined, now: () => clock, secret: TEST_SECRET });
    const repo = () => membershipsRepo(meta);
    const request = (over: Partial<StartRequest> = {}): StartRequest => ({
      connectionId,
      appKey: 'studio',
      entry: mapping,
      settings,
      customerKey: '1',
      email: 'Mia.Berg+studio@gmail.com',
      locale: 'en-US',
      plan: plan(),
      way: 'provider',
      quantity: 1,
      legal: { version: '2026-11', acceptedAt: clock, earlyStart: false },
      mode: 'test',
      service: 'demo',
      successUrl: 'https://studio.example.test/membership',
      cancelUrl: 'https://studio.example.test/membership?left=1',
      ...over,
    });
    const set = async (change: Parameters<ReturnType<typeof membershipsRepo>['changeSettings']>[2]) => {
      settings = (await repo().changeSettings(settings.id, settings.version, change, null, clock))!;
    };
    /** A paid membership: started, its sign-up paid at the demo, settled. */
    const paid = async () => {
      const started = await startMembership(deps(), request());
      if (!started.ok || started.next !== 'page') throw new Error(JSON.stringify(started));
      const held = (await repo().get(started.membershipId))!;
      await backend.completeSignup(held.signupRef!, 'succeeds');
      await settleMembership(deps(), held.id);
      return (await repo().get(held.id))!;
    };

    beforeEach(async () => {
      knownRefs = [];
      handle = await engine.make();
      meta = handle.meta;
      clock = T0;
      away = false;
      liveToo = false;
      nextOnly = false;
      backend = createDemoSubscriptionBackend({ now: () => clock });
      app = appTables();
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      settings = await repo().installSettings({ connectionId, appKey: 'studio', membersTable: 'memberships' }, mapping, ['provider'], clock);
      await set({ enabled: true, failedRule: 'grace', graceDays: 3, ways: ['provider', 'link'] });
    }, 60_000);
    afterEach(async () => {
      await handle.destroy();
    });

    it('starts at the service, answers its page again while it is open, and refuses once paid', async () => {
      const started = await startMembership(deps(), request());
      expect(started).toMatchObject({ ok: true, next: 'page', url: expect.stringMatching(/^https:\/\//) });
      if (!started.ok || started.next !== 'page') return;
      const held = (await repo().get(started.membershipId))!;
      expect(held).toMatchObject({ status: 'pending', way: 'provider', provider: 'demo', mode: 'test', planKey: '7', legalVersion: '2026-11', earlyStart: false });
      expect(held.signupRef).not.toBeNull();
      expect(held.customerRef).not.toBeNull();
      expect(held.priceRef).not.toBeNull();
      // The member row: pending, the proved address, the legal columns, written by memberships alone.
      expect(app.rows.get('memberships')).toEqual([expect.objectContaining({ id: Number(held.memberKey), status: 'pending', email: 'Mia.Berg+studio@gmail.com', customer_id: '1', legal_version: '2026-11', early_start: false })]);
      const again = await startMembership(deps(), request());
      expect(again).toEqual({ ok: true, next: 'page', membershipId: held.id, url: started.url });
      // Asked again with the sign-up it stored, for a service that cannot tell by the key.
      expect(knownRefs).toEqual([null, held.signupRef]);
      expect(app.rows.get('memberships')!.length).toBe(1);
      await backend.completeSignup(held.signupRef!, 'succeeds');
      await settleMembership(deps(), held.id);
      expect(await repo().get(held.id)).toMatchObject({ status: 'active' });
      expect(await startMembership(deps(), request())).toMatchObject({ ok: false, code: 'ALREADY_A_MEMBER' });
    });

    it('counts the cards declined on a live sign-up by the address it started from, and ends it at the fifth', async () => {
      liveToo = true;
      const started = await startMembership(deps(), request({ mode: 'live', startAddress: 'addr-hash-1' }));
      if (!started.ok || started.next !== 'page') throw new Error(JSON.stringify(started));
      const held = (await repo().get(started.membershipId))!;
      expect(held).toMatchObject({ mode: 'live', startAddress: 'addr-hash-1', declines: 0 });
      // A test sign-up keeps no address: a rehearsal is never counted.
      const rehearsed = await startMembership(deps(), request({ customerKey: '2', email: 'noor@example.test', startAddress: 'addr-hash-2' }));
      if (!rehearsed.ok) throw new Error(JSON.stringify(rehearsed));
      expect((await repo().get(rehearsed.membershipId))!.startAddress).toBeNull();
      const told: string[] = [];
      const claim = { meta, subscriptionFor, enqueue: async () => undefined, now: () => clock, onDecline: async (address: string) => void told.push(address) };
      const decline = async () => {
        await backend.completeSignup(held.signupRef!, 'fails');
        const event = [...backend.events()].reverse().find((one) => one.signupRef === held.signupRef && one.type === 'signup.declined')!;
        const delivery = await backend.deliveryFor(event.id, credentials.webhookSecret);
        expect(await claimMembershipEvent(claim, { provider: 'demo', mode: 'live', delivery })).toBe('claimed');
        // The same delivery again is the same decline: not counted twice.
        expect(await claimMembershipEvent(claim, { provider: 'demo', mode: 'live', delivery })).toBe('claimed');
      };
      for (let n = 1; n < SIGNUP_DECLINES_TO_END; n += 1) await decline();
      expect(await repo().get(held.id)).toMatchObject({ status: 'pending', declines: SIGNUP_DECLINES_TO_END - 1 });
      expect(await settleMembership(deps(), held.id)).toEqual({ state: 'pending' });
      await decline();
      expect(told).toEqual(Array.from({ length: SIGNUP_DECLINES_TO_END }, () => 'addr-hash-1'));
      // Ended at the service: the settle ends the membership and lets the slot go.
      expect(await settleMembership(deps(), held.id)).toMatchObject({ state: 'settled', status: 'ended' });
      expect(await repo().get(held.id)).toMatchObject({ status: 'ended', live: false });
      // The breakers' window over, the address is forgotten.
      expect(await repo().clearStartAddresses(clock + 1)).toBe(1);
      expect((await repo().get(held.id))!.startAddress).toBeNull();
    });

    it('starts a no-card trial at once, once per person however the address is written', async () => {
      await set({ trialsOn: true, trialsNeedCard: false });
      const trial = plan({ trialDays: 14 });
      expect(await startMembership(deps(), request({ way: 'trial', plan: plan() }))).toMatchObject({ ok: false, code: 'WAY_OFF' });
      const started = await startMembership(deps(), request({ way: 'trial', plan: trial, service: null }));
      expect(started).toMatchObject({ ok: true, next: 'trialing' });
      if (!started.ok) return;
      expect(await repo().get(started.membershipId)).toMatchObject({ status: 'trialing', way: 'trial', provider: null, trialEndsAt: clock + 14 * DAY_MS });
      expect(app.rows.get('memberships')![0]).toMatchObject({ status: 'trial', way: 'trial' });
      // The same mailbox, written otherwise, on another customer row: no second trial.
      expect(normalisedAddress('miaberg@googlemail.com')).toBe(normalisedAddress('Mia.Berg+studio@gmail.com'));
      expect(await startMembership(deps(), request({ way: 'trial', plan: trial, customerKey: '2', email: 'miaberg@googlemail.com' }))).toMatchObject({ ok: false, code: 'TRIAL_USED' });
      // No credits in a no-card trial unless the admin switched them on: no period at all.
      expect(await repo().periodsOf(started.membershipId)).toEqual([]);
    });

    it("gives a no-card trial's credits as a trial period, paid and worth nothing, where the app takes one", async () => {
      await set({ trialsOn: true, trialsNeedCard: false, trialCredits: true });
      const trials = membershipEntrySchema.parse(entry({ periods: { ...(entry()['periods'] as object), trials: true } }));
      const started = await startMembership(deps(), request({ way: 'trial', plan: plan({ trialDays: 14 }), service: null, entry: trials }));
      if (!started.ok) throw new Error(JSON.stringify(started));
      expect((await repo().periodsOf(started.membershipId)).map((one) => [one.kind, one.state, one.amount, one.startsAt, one.endsAt])).toEqual([['trial', 'paid', '0', clock, clock + 14 * DAY_MS]]);
      expect(app.rows.get('membership_periods')!.map((row) => [row[trials.periods.kind], row[trials.periods.state.column]])).toEqual([['trial', trials.periods.state.paid]]);
      // The trial's period is no paid time: the member is still in their trial.
      expect(await repo().get(started.membershipId)).toMatchObject({ status: 'trialing', paidThrough: null });
    });

    it('makes a pay-link membership its first period, due', async () => {
      const started = await startMembership(deps(), request({ way: 'link' }));
      expect(started).toMatchObject({ ok: true, next: 'pay', periodsTable: 'membership_periods' });
      if (!started.ok || started.next !== 'pay') return;
      const [period] = await repo().periodsOf(started.membershipId);
      expect(period).toMatchObject({ kind: 'period', state: 'due', amount: '30.00', periodKey: started.periodKey });
      expect(app.rows.get('membership_periods')).toEqual([expect.objectContaining({ id: Number(started.periodKey), state: 'due', amount: '30.00', due: '30.00' })]);
      // A joining fee goes with the first charge.
      const fee = await startMembership(deps(), request({ way: 'link', customerKey: '2', plan: plan({ joiningFee: '10.00' }) }));
      if (!fee.ok || fee.next !== 'pay') throw new Error(JSON.stringify(fee));
      expect((await repo().periodsOf(fee.membershipId))[0]).toMatchObject({ kind: 'period', amount: '40.00' });
    });

    it('refuses while the service cannot be reached, and lets the slot go', async () => {
      away = true;
      expect(await startMembership(deps(), request())).toMatchObject({ ok: false, code: 'SERVICE_AWAY' });
      expect((await repo().forCustomer({ connectionId, appKey: 'studio', membersTable: 'memberships' }, '1')).map((one) => one.status)).toEqual(['ended']);
      away = false;
      expect(await startMembership(deps(), request())).toMatchObject({ ok: true, next: 'page' });
      expect(await startMembership(deps(), request({ quantity: 2 }))).toMatchObject({ ok: false, code: 'QUANTITY' });
    });

    it('cancels at the period end, takes the cancel back, and holds the minimum term', async () => {
      const member = await paid();
      expect(cancelTakesAt(member, plan({ minimumPeriods: 3 }), addInterval)).toBe(addInterval(member.createdAt, 'month', 3));
      expect(cancelTakesAt(member, plan(), addInterval)).toBe(member.paidThrough);
      expect(await cancelAtEnd(deps(), mapping, member, member.paidThrough)).toEqual({ ok: true });
      const ending = (await repo().get(member.id))!;
      expect(ending).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true, renewsOn: null });
      expect(app.rows.get('memberships')![0]).toMatchObject({ status: 'ending' });
      expect(await cancelAtEnd(deps(), mapping, ending, ending.paidThrough)).toMatchObject({ ok: false, code: 'NOT_NOW' });
      expect(await undoCancel(deps(), mapping, ending)).toEqual({ ok: true });
      expect(await repo().get(member.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
      expect(app.rows.get('memberships')![0]).toMatchObject({ status: 'active' });
    });

    it('books a change for the renewal, and takes it once a period of the new plan is paid', async () => {
      const member = await paid();
      const yearly = plan({ key: '8', name: 'Gold', amount: '45.00' });
      const provider = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
      const priceRefOf = async (next: MembershipPlan) => {
        const terms = { connectionId, appKey: 'studio', provider: 'demo', mode: 'test' as const, productKey: 'studio:memberships', planKey: next.key, amount: next.amount, currency: next.currency, period: next.interval, periodCount: next.intervalCount, maxCycles: null };
        const made = await provider.ensurePrice({ productKey: terms.productKey, planKey: next.key, name: next.name, amount: next.amount, currency: next.currency, interval: next.interval, intervalCount: next.intervalCount, maxCycles: null, idempotencyKey: `p-${next.key}` });
        if (!made.ok) return null;
        return (await repo().keepPrice(terms, made, clock)).priceRef;
      };
      const change = (when: 'renewal' | 'now', at: typeof member) => changePlan(deps(), mapping, at, { plan: yearly, current: plan(), settings, when, returnUrl: 'https://studio.example.test/membership', priceRefOf });
      // At once is an upgrade only while upgrades at once are on.
      expect(await change('now', member)).toMatchObject({ ok: false, code: 'NOT_AN_UPGRADE' });
      expect(await change('renewal', member)).toMatchObject({ ok: true });
      const booked = (await repo().get(member.id))!;
      expect(booked).toMatchObject({ planKey: '7', nextPlanKey: '8', status: 'active' });
      expect(app.rows.get('memberships')![0]).toMatchObject({ plan_id: '7', next_plan_id: '8' });
      await backend.renewNow(booked.subscriptionRef!);
      await settleMembership(deps(), member.id);
      const moved = (await repo().get(member.id))!;
      expect(moved).toMatchObject({ planKey: '8', nextPlanKey: null, priceAmount: '45.00', needsLook: false, status: 'active' });
      expect((await repo().periodsOf(member.id)).map((one) => [one.amount, one.state])).toEqual([
        ['30.00', 'paid'],
        ['45.00', 'paid'],
      ]);
      expect(app.rows.get('memberships')![0]).toMatchObject({ plan_id: '8', next_plan_id: null });
    });

    it("previews an upgrade at once with the service's own figure, and changes nothing", async () => {
      const member = await paid();
      const gold = plan({ key: '8', name: 'Gold', amount: '45.00' });
      const provider = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
      const priceRefOf = async (next: MembershipPlan) => {
        const made = await provider.ensurePrice({ productKey: 'studio:memberships', planKey: next.key, name: next.name, amount: next.amount, currency: next.currency, interval: next.interval, intervalCount: next.intervalCount, maxCycles: null, idempotencyKey: `p-${next.key}` });
        return made.ok ? made.priceRef : null;
      };
      expect(await previewUpgrade(deps(), member, { plan: gold, current: plan(), settings, priceRefOf })).toMatchObject({ ok: false, code: 'NOT_AN_UPGRADE' });
      const told = await previewUpgrade(deps(), member, { plan: gold, current: plan(), settings: { upgradesAtOnce: true }, priceRefOf });
      expect(told).toMatchObject({ ok: true, currency: 'EUR', then: '45.00' });
      if (!told.ok) throw new Error('refused');
      expect(Number(told.amount)).toBeGreaterThan(0);
      expect(Number(told.amount)).toBeLessThanOrEqual(15);
      expect(told.until).toBeGreaterThan(clock);
      // A service that cannot be asked: no figure, never a guess.
      away = true;
      expect(await previewUpgrade(deps(), member, { plan: gold, current: plan(), settings: { upgradesAtOnce: true }, priceRefOf })).toMatchObject({ ok: false, code: 'SERVICE_AWAY' });
      away = false;
      expect(await repo().get(member.id)).toMatchObject({ planKey: '7', nextPlanKey: null, version: member.version });
      // A service that changes the price from the next period only is never asked for an upgrade at once.
      nextOnly = true;
      expect(await previewUpgrade(deps(), member, { plan: gold, current: plan(), settings: { upgradesAtOnce: true }, priceRefOf })).toMatchObject({ ok: false, code: 'NOT_AN_UPGRADE' });
    });

    it('never sends a member to a page on a host the provider did not declare', async () => {
      const member = await paid();
      offHost = true;
      expect(await manageCard(deps(), member, { returnUrl: 'https://studio.example.test/membership', locale: null })).toMatchObject({ ok: false, code: 'SERVICE_AWAY' });
      expect(await startMembership(deps(), request({ customerKey: '2', email: 'noor@example.test' }))).toMatchObject({ ok: false, code: 'SERVICE_AWAY' });
      offHost = false;
    });

    it("opens the service's own card page for this member", async () => {
      const member = await paid();
      expect(await manageCard(deps(), member, { returnUrl: 'https://studio.example.test/membership', locale: 'en-US' })).toMatchObject({ ok: true, url: expect.stringMatching(/^https:\/\//) });
      away = true;
      expect(await manageCard(deps(), member, { returnUrl: 'https://studio.example.test/membership', locale: null })).toMatchObject({ ok: false, code: 'SERVICE_AWAY' });
    });

    it('joins a no-card trial through a sign-up whose first charge is the trial end', async () => {
      await set({ trialsOn: true, trialsNeedCard: false });
      const trial = plan({ trialDays: 14 });
      const started = await startMembership(deps(), request({ way: 'trial', plan: trial, service: null }));
      if (!started.ok) throw new Error('no trial');
      const trialing = (await repo().get(started.membershipId))!;
      const { way: _way, quantity: _quantity, legal: _legal, ...rest } = request({ plan: trial });
      const joined = await joinFromTrial(deps(), rest, trialing);
      expect(joined).toMatchObject({ ok: true, next: 'page', membershipId: trialing.id });
      const after = (await repo().get(trialing.id))!;
      expect(after).toMatchObject({ way: 'provider', provider: 'demo', status: 'trialing', trialWithCard: true, trialEndsAt: trialing.trialEndsAt });
      await backend.completeSignup(after.signupRef!, 'succeeds');
      await settleMembership(deps(), after.id);
      expect(await repo().get(after.id)).toMatchObject({ status: 'trialing' });
      expect((await repo().get(after.id))!.subscriptionRef).not.toBeNull();
    });

    it('withdraws within the legal period: ended, the whole charge asked back', async () => {
      const member = await paid();
      const asked: [string, string][] = [];
      const refund = async (attemptId: string, amount: string) => {
        asked.push([attemptId, amount]);
        return true;
      };
      clock += 3 * DAY_MS;
      expect(await withdraw({ ...deps(), refund }, mapping, (await repo().get(member.id))!)).toEqual({ ok: true });
      const [period] = await repo().periodsOf(member.id);
      expect(asked).toEqual([[period!.attemptId!, '30.00']]);
      // An upgrade's difference paid within the period is given back with it.
      const again = await paid();
      const difference = await repo().addPeriod({ membershipId: again.id, kind: 'difference', attemptId: (await repo().periodsOf(again.id))[0]!.attemptId, providerRef: null, periodKey: null, amount: '7.50', currency: 'EUR', startsAt: clock, endsAt: clock + 10 * DAY_MS, state: 'paid' }, clock);
      asked.length = 0;
      expect(await withdraw({ ...deps(), refund }, mapping, (await repo().get(again.id))!)).toEqual({ ok: true });
      expect(asked).toContainEqual([difference.attemptId!, '7.50']);
      expect(asked).toHaveLength(2);
      expect(await repo().get(member.id)).toMatchObject({ status: 'ended', live: false });
      expect(app.rows.get('memberships')![0]).toMatchObject({ status: 'ended' });
      // An early start gives back the unused part, by the day.
      expect(withdrawalRefund({ amount: '30.00', startsAt: 0, endsAt: 30 * DAY_MS }, true, 3 * DAY_MS)).toBe('27.00');
      expect(withdrawalRefund({ amount: '30.00', startsAt: 0, endsAt: 30 * DAY_MS }, false, 3 * DAY_MS)).toBe('30.00');
      clock += 20 * DAY_MS;
      expect(await withdraw({ ...deps(), refund }, mapping, (await repo().get(member.id))!)).toMatchObject({ ok: false, code: 'NOT_NOW' });
    });

    it('withdraws by what the plan sells: recorded content ends the right at first access with consent, and gives no share back (LA27)', async () => {
      const sells = membershipEntrySchema.parse(entry({ plans: { ...(entry()['plans'] as Record<string, unknown>), content: { column: 'sells', recorded: ['recorded'] } } }));
      const kinds = new Map<string, string>([['7', 'recorded']]);
      app.rows.set('membership_plans', [{ id: 7, name: 'Monthly', price: '30.00', period: 'month', period_count: 1, active: true, get sells() { return kinds.get('7'); } }]);
      const asked: [string, string][] = [];
      const refund = async (attemptId: string, amount: string) => {
        asked.push([attemptId, amount]);
        return true;
      };
      const early = async () => {
        const started = await startMembership(deps(), request({ legal: { version: '2026-11', acceptedAt: clock, earlyStart: true } }));
        if (!started.ok || started.next !== 'page') throw new Error(JSON.stringify(started));
        const held = (await repo().get(started.membershipId))!;
        await backend.completeSignup(held.signupRef!, 'succeeds');
        await settleMembership(deps(), held.id);
        return (await repo().get(held.id))!;
      };

      // Recorded, consent to start at once, not opened yet: nothing was had, all of it back (no share back).
      const unopened = await early();
      clock += 3 * DAY_MS;
      expect(withdrawalEnded(unopened, { recorded: true })).toBe(false);
      expect(await withdraw({ ...deps(), refund }, sells, (await repo().get(unopened.id))!)).toEqual({ ok: true });
      expect(asked.map(([, amount]) => amount)).toEqual(['30.00']);

      // Opened once: stamped once, never moved again; the right has ended.
      const opened = await early();
      expect(await repo().markFirstAccess([opened.id], clock)).toBe(1);
      expect(await repo().markFirstAccess([opened.id], clock + DAY_MS)).toBe(0);
      expect((await repo().get(opened.id))!.firstAccessAt).toBe(clock);
      clock += DAY_MS;
      asked.length = 0;
      expect(await withdraw({ ...deps(), refund }, sells, (await repo().get(opened.id))!)).toMatchObject({ ok: false, code: 'RIGHT_ENDED' });
      expect(asked).toEqual([]);
      expect(await repo().get(opened.id)).toMatchObject({ status: 'active' });

      // The same membership on a plan that sells live teaching keeps D29: the unused part, by the day.
      kinds.set('7', 'live');
      expect(await withdraw({ ...deps(), refund }, sells, (await repo().get(opened.id))!)).toEqual({ ok: true });
      expect(asked).toHaveLength(1);
      expect(Number(asked[0]![1])).toBeGreaterThan(25);
      expect(Number(asked[0]![1])).toBeLessThan(30);
      // Without consent to start at once, the right does not end, whatever was opened.
      expect(withdrawalEnded({ earlyStart: false, firstAccessAt: clock }, { recorded: true })).toBe(false);
      expect(withdrawalEnded({ earlyStart: true, firstAccessAt: clock }, null)).toBe(false);
    });
  });
}
