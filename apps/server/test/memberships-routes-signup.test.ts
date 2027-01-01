// SPDX-License-Identifier: MIT
/**
 * STARTING AGAIN, AND JOINING FROM A TRIAL, against the demo service on every
 * meta store. The app's tables are an in-memory stand-in, as in the settle's
 * tests.
 *
 * A card trial's sign-up asked for again while it is open is the same
 * sign-up, its page answered once more (a second tab, a retry): it is asked
 * for in the very words of the first, though the trial was noted meanwhile.
 * A second free trial is refused in words about the person, not the plan.
 * Joining from a no-card trial takes back a cancel at the trial's end.
 */
import { createDemoSubscriptionBackend, createDemoSubscriptionProvider, type DemoSubscriptionBackend, type PaymentMode } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, type MembershipSettings, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { cancelAtEnd } from '../src/memberships/actions.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { settleMembership } from '../src/memberships/settle.js';
import { joinFromTrial, startMembership, type SignupDeps, type StartRequest } from '../src/memberships/signup.js';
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
  describe.skipIf(!engine.available)(`starting again and joining [${engine.name}]`, () => {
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
    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      clock = T0;
      away = false;
      backend = createDemoSubscriptionBackend({ now: () => clock });
      app = appTables();
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      settings = await repo().installSettings({ connectionId, appKey: 'studio', membersTable: 'memberships' }, mapping, ['provider'], clock);
      await set({ enabled: true, failedRule: 'grace', graceDays: 3, ways: ['provider', 'link'] });
    }, 60_000);
    afterEach(async () => {
      await handle.destroy();
    });

    it("answers a card trial's open sign-up again, asked for as it was the first time", async () => {
      await set({ trialsOn: true, trialsNeedCard: true });
      const trial = plan({ trialDays: 14 });
      const first = await startMembership(deps(), request({ plan: trial }));
      expect(first).toMatchObject({ ok: true, next: 'page' });
      if (!first.ok || first.next !== 'page') return;
      expect((await repo().get(first.membershipId))!.trialEndsAt).toBe(T0 + 14 * DAY_MS);
      // A second tab an hour on: the trial is noted already, and the same sign-up and its page come back.
      clock += 3_600_000;
      const again = await startMembership(deps(), request({ plan: trial }));
      expect(again).toEqual({ ok: true, next: 'page', membershipId: first.membershipId, url: first.url });
      expect(app.rows.get('memberships')!.length).toBe(1);
      expect((await repo().get(first.membershipId))!.trialEndsAt).toBe(T0 + 14 * DAY_MS);
    });

    it('refuses a second free trial in words about the person', async () => {
      await set({ trialsOn: true, trialsNeedCard: false });
      const trial = plan({ trialDays: 14 });
      expect(await startMembership(deps(), request({ way: 'trial', plan: trial, service: null }))).toMatchObject({ ok: true, next: 'trialing' });
      expect(await startMembership(deps(), request({ way: 'trial', plan: plan({ key: '8', trialDays: 7 }), customerKey: '2', service: null }))).toEqual({ ok: false, code: 'TRIAL_USED', message: 'You have had a free trial here already.' });
    });

    it('takes back a cancel at the trial end when the person joins', async () => {
      await set({ trialsOn: true, trialsNeedCard: false });
      const trial = plan({ trialDays: 14 });
      const started = await startMembership(deps(), request({ way: 'trial', plan: trial, service: null }));
      if (!started.ok) throw new Error('no trial');
      expect(await cancelAtEnd(deps(), mapping, (await repo().get(started.membershipId))!, null)).toEqual({ ok: true });
      const ending = (await repo().get(started.membershipId))!;
      expect(ending).toMatchObject({ status: 'trialing', cancelAtPeriodEnd: true });
      const { way: _way, quantity: _quantity, legal: _legal, ...rest } = request({ plan: trial });
      expect(await joinFromTrial(deps(), rest, ending)).toMatchObject({ ok: true, next: 'page' });
      const joined = (await repo().get(ending.id))!;
      expect(joined).toMatchObject({ way: 'provider', status: 'trialing', cancelAtPeriodEnd: false });
      // Paid at the service: it renews, nothing ends it at the trial's end.
      await backend.completeSignup(joined.signupRef!, 'succeeds');
      await settleMembership(deps(), joined.id);
      expect(await repo().get(joined.id)).toMatchObject({ status: 'trialing', cancelAtPeriodEnd: false });
    });
  });
}
