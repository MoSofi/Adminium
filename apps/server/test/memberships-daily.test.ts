// SPDX-License-Identifier: MIT
/**
 * THE MOVES TIME MAKES, against the demo service on every meta store. The
 * app's tables are an in-memory stand-in, as in the settle's tests.
 *
 * A no-card trial ends at its end; one with time left is not touched. A
 * pay-link member unpaid at the end of their paid time turns past due under
 * the rule in force, and ends once its grace has run, its due period voided;
 * a pay-link sign-up nobody paid ends after two days. A cancelling member
 * held at a service ends only on the service's own fresh word: while it
 * cannot be asked, nothing moves. A join from a trial that was never
 * finished gives the trial back, to its own end. A run again writes nothing.
 */
import { addInterval, createDemoSubscriptionBackend, createDemoSubscriptionProvider, type DemoSubscriptionBackend, type PaymentMode } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, type MembershipSettings, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { cancelAtEnd } from '../src/memberships/actions.js';
import { dueOf, runMembershipsDaily, STALE_PENDING_MS } from '../src/memberships/daily.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { settleMembership } from '../src/memberships/settle.js';
import { joinFromTrial, startMembership, type SignupDeps, type StartRequest } from '../src/memberships/signup.js';
import { DAY_MS, isCurrent } from '../src/memberships/states.js';
import type { SubscriptionLookup } from '../src/payments/subscription-providers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const credentials = { secretKey: 'demo_test_dailyjb1', webhookSecret: 'demo_whsec_dailyjb1' };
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
  describe.skipIf(!engine.available)(`the memberships daily job [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let clock = T0;
    let backend: DemoSubscriptionBackend;
    let app: ReturnType<typeof appTables>;
    let connectionId: string;
    let settings: MembershipSettings;
    let away = false;
    const subscriptionFor = async (key: string, mode: PaymentMode): Promise<SubscriptionLookup> =>
      !away && key === 'demo' && mode === 'test' ? { ok: true, key, mode, provider: createDemoSubscriptionProvider({ http: backend.http, credentials, mode }), redirectHosts: [] } : { ok: false, code: 'NOT_INSTALLED', message: 'no' };
    const deps = (): SignupDeps => ({ meta, sources: app.sources as never, writes: app.writes as never, subscriptionFor, enqueue: async () => undefined, now: () => clock, secret: TEST_SECRET });
    const repo = () => membershipsRepo(meta);
    const request = (over: Partial<StartRequest> = {}): StartRequest => ({
      connectionId,
      appKey: 'studio',
      entry: mapping,
      settings,
      customerKey: '1',
      email: 'mia@example.com',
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
    const run = () => runMembershipsDaily(deps(), connectionId);
    const memberRow = (key: string | null) => app.rows.get('memberships')!.find((row) => String(row['id']) === key);

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      clock = T0;
      away = false;
      backend = createDemoSubscriptionBackend({ now: () => clock });
      app = appTables();
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      settings = await repo().installSettings({ connectionId, appKey: 'studio', membersTable: 'memberships' }, mapping, ['provider'], clock);
      await set({ enabled: true, failedRule: 'grace', graceDays: 3, ways: ['provider', 'link', 'trial'], trialsOn: true, trialsNeedCard: false });
    }, 60_000);
    afterEach(async () => {
      await handle.destroy();
    });

    it('ends a no-card trial at its end, and leaves one with time left', async () => {
      const started = await startMembership(deps(), request({ way: 'trial', plan: plan({ trialDays: 14 }), service: null }));
      if (!started.ok) throw new Error('no trial');
      clock += 13 * DAY_MS;
      expect(await run()).toMatchObject({ ended: 0 });
      clock += 2 * DAY_MS;
      expect(await run()).toMatchObject({ ended: 1, failed: 0 });
      const ended = (await repo().get(started.membershipId))!;
      expect(ended).toMatchObject({ status: 'ended', live: false });
      expect(memberRow(ended.memberKey)).toMatchObject({ status: 'ended' });
      expect(await run()).toMatchObject({ ended: 0, pastDue: 0, settled: 0 });
    });

    it('turns an unpaid pay-link member past due, and ends them once the grace has run', async () => {
      const started = await startMembership(deps(), request({ way: 'link' }));
      if (!started.ok || started.next !== 'pay') throw new Error('no link');
      // As the paid period would leave it: paid through a month.
      const held = (await repo().get(started.membershipId))!;
      const [first] = await repo().periodsOf(held.id);
      await repo().movePeriod(first!.id, ['due'], { state: 'paid' }, clock);
      const through = addInterval(T0, 'month', 1);
      await repo().move(held.id, held.version, { status: 'active', paidThrough: through }, clock);
      // The next period, written due as the renewal does.
      const next = await repo().addPeriod({ membershipId: held.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount: '30.00', currency: 'EUR', startsAt: through, endsAt: addInterval(through, 'month', 1), state: 'due' }, clock);
      app.rows.get('membership_periods')!.push({ id: 555, state: 'due' });
      await repo().movePeriod(next.id, ['due'], { periodKey: '555' }, clock);
      clock = through + 60_000;
      expect(await run()).toMatchObject({ pastDue: 1 });
      const pastDue = (await repo().get(held.id))!;
      expect(pastDue).toMatchObject({ status: 'past_due', rule: 'grace', graceEndsAt: clock + 3 * DAY_MS });
      expect(isCurrent(pastDue, clock)).toBe(true);
      expect(memberRow(pastDue.memberKey)).toMatchObject({ status: 'past_due' });
      clock += 3 * DAY_MS + 60_000;
      expect(await run()).toMatchObject({ ended: 1 });
      expect(await repo().get(held.id)).toMatchObject({ status: 'ended' });
      expect((await repo().period(next.id))!.state).toBe('void');
      expect(app.rows.get('membership_periods')!.find((row) => row['id'] === 555)).toMatchObject({ state: 'void' });
    });

    it('ends a pay-link sign-up nobody paid after two days, voiding its period', async () => {
      const started = await startMembership(deps(), request({ way: 'link' }));
      if (!started.ok || started.next !== 'pay') throw new Error('no link');
      clock += STALE_PENDING_MS - 60_000;
      expect(await run()).toMatchObject({ ended: 0 });
      clock += 120_000;
      expect(await run()).toMatchObject({ ended: 1 });
      const [period] = await repo().periodsOf(started.membershipId);
      expect(period!.state).toBe('void');
      expect(app.rows.get('membership_periods')!.find((row) => String(row['id']) === started.periodKey)).toMatchObject({ state: 'void' });
    });

    it('ends a cancelling member held at a service only on its fresh word, and nothing while it cannot be asked', async () => {
      const started = await startMembership(deps(), request());
      if (!started.ok) throw new Error(JSON.stringify(started));
      const pending = (await repo().get(started.membershipId))!;
      await backend.completeSignup(pending.signupRef!, 'succeeds');
      await settleMembership(deps(), pending.id);
      const member = (await repo().get(pending.id))!;
      expect(await cancelAtEnd(deps(), mapping, member, member.paidThrough)).toEqual({ ok: true });
      clock = member.paidThrough! + 60_000;
      expect(dueOf((await repo().get(member.id))!, clock)).toBe('settle');
      away = true;
      expect(await run()).toMatchObject({ away: 1, ended: 0, settled: 0 });
      expect(await repo().get(member.id)).toMatchObject({ status: 'cancelling' });
      away = false;
      expect(await run()).toMatchObject({ settled: 1, failed: 0 });
      expect(await repo().get(member.id)).toMatchObject({ status: 'ended' });
    });

    it('keeps a trial whose join is open, and gives the trial back when the join is never finished', async () => {
      const trial = plan({ trialDays: 14 });
      const started = await startMembership(deps(), request({ way: 'trial', plan: trial, service: null }));
      if (!started.ok) throw new Error('no trial');
      const trialing = (await repo().get(started.membershipId))!;
      const { way: _way, quantity: _quantity, legal: _legal, ...rest } = request({ plan: trial });
      const joined = await joinFromTrial(deps(), rest, trialing);
      expect(joined, JSON.stringify(joined)).toMatchObject({ ok: true, next: 'page' });
      const joining = (await repo().get(trialing.id))!;
      expect(isCurrent(joining, trialing.trialEndsAt! + 60_000)).toBe(joining.signupExpiresAt! > trialing.trialEndsAt! + 60_000);
      // The sign-up's own end passes with the trial still running: the trial goes on, held by the engine.
      clock = joining.signupExpiresAt! + 60_000;
      await settleMembership(deps(), joining.id);
      expect(await repo().get(joining.id)).toMatchObject({ status: 'trialing', way: 'trial', provider: null, signupRef: null, trialWithCard: false });
      clock = trialing.trialEndsAt! + 60_000;
      expect(await run()).toMatchObject({ ended: 1 });
    });
  });
}
