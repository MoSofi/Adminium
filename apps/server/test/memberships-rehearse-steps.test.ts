// SPDX-License-Identifier: MIT
/**
 * THE TEST PANEL'S STEPS against the demo service, on every meta store.
 *
 * Moving to the next renewal three times bills three periods end to end:
 * paid-through moves a period on each time. Paying what failed leaves a
 * working test card on, so the charge after it is paid too. A dispute on
 * the last charge, named by its period, reads disputed on that period.
 */
import { addInterval, createDemoSubscriptionBackend, createDemoSubscriptionProvider, isProviderError, type DemoSubscriptionBackend, type PaymentMode } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, type Membership, type MembershipSettings, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import type { ActionDeps } from '../src/memberships/actions.js';
import { rehearse, rehearseStepsOf, type RehearseStep } from '../src/memberships/rehearse.js';
import { settleMembership } from '../src/memberships/settle.js';
import type { SubscriptionLookup } from '../src/payments/subscription-providers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const credentials = { secretKey: 'demo_test_rehearse01', webhookSecret: 'demo_whsec_rehearse01' };
const mapping = membershipEntrySchema.parse(entry());
const T0 = Date.UTC(2026, 11, 1, 9);

/** The app's tables, in memory: rows by table, made and changed as the write service would. */
function appTables() {
  const rows = new Map<string, Row[]>([['memberships', [{ id: 1, status: 'pending' }]], ['membership_periods', []]]);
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
  describe.skipIf(!engine.available)(`the test panel's steps at the demo service [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let backend: DemoSubscriptionBackend;
    let app: ReturnType<typeof appTables>;
    let connectionId: string;
    let settings: MembershipSettings;
    const clock = T0;
    const subscriptionFor = async (key: string, mode: PaymentMode): Promise<SubscriptionLookup> =>
      key === 'demo' && mode === 'test' ? { ok: true, key, mode, provider: createDemoSubscriptionProvider({ http: backend.http, credentials, mode }), redirectHosts: [] } : { ok: false, code: 'NOT_INSTALLED', message: 'no' };
    const deps = (): ActionDeps => ({ meta, sources: app.sources as never, writes: app.writes as never, subscriptionFor, enqueue: async () => undefined, now: () => clock });
    const repo = () => membershipsRepo(meta);
    const ok = <T>(answer: T): Exclude<T, { ok: false }> => {
      if (isProviderError(answer)) throw new Error(`${answer.code}: ${answer.providerMessage}`);
      return answer as Exclude<T, { ok: false }>;
    };

    /** A test membership at the demo, its first month paid and settled. */
    const paidMember = async (): Promise<Membership> => {
      const started = await repo().start({ connectionId, appKey: 'studio', membersTable: 'memberships', customerKey: '1', memberKey: '1', way: 'provider', provider: 'demo', mode: 'test', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'pending' }, clock);
      if (!started.ok) throw new Error('slot taken');
      const provider = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
      const price = ok(await provider.ensurePrice({ productKey: 'studio:memberships', planKey: '7', name: 'Monthly', amount: '30.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null, idempotencyKey: 'price-7' }));
      const customer = ok(await provider.ensureCustomer({ membershipId: started.membership.id, email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: `cus-${started.membership.id}` }));
      const signup = ok(
        await provider.startSignup({ priceRef: price.priceRef, quantity: 1, customerRef: customer.customerRef, customerEmail: 'm@example.test', locale: null, firstChargeAt: null, joiningFee: null, successUrl: 'https://studio.example.test/m', cancelUrl: 'https://studio.example.test/m', membershipId: started.membership.id, idempotencyKey: `signup-${started.membership.id}` }),
      );
      const moved = (await repo().move(started.membership.id, started.membership.version, { signupRef: signup.signupRef, priceRef: price.priceRef }, clock))!;
      await backend.completeSignup(signup.signupRef, 'succeeds');
      await settleMembership(deps(), moved.id);
      return (await repo().get(moved.id))!;
    };

    const step = async (membership: Membership, name: RehearseStep) => rehearse({ ...deps(), demo: backend }, settings, mapping, (await repo().get(membership.id))!, name);

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      backend = createDemoSubscriptionBackend({ now: () => clock });
      app = appTables();
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      const made = await repo().installSettings({ connectionId, appKey: 'studio', membersTable: 'memberships' }, mapping, ['provider'], clock);
      settings = (await repo().changeSettings(made.id, made.version, { enabled: true, failedRule: 'grace', graceDays: 3 }, null, clock))!;
    }, 60_000);
    afterEach(async () => {
      await handle.destroy();
    });

    it('moves paid-through a period on at each move to the next renewal, the periods end to end', async () => {
      const member = await paidMember();
      const first = member.paidThrough!;
      expect(first).toBe(addInterval(T0, 'month', 1));
      for (let renewal = 1; renewal <= 3; renewal += 1) {
        expect(await step(member, 'next-renewal')).toEqual({ ok: true });
        expect((await repo().get(member.id))!.paidThrough).toBe(addInterval(T0, 'month', 1 + renewal));
      }
      const periods = (await repo().periodsOf(member.id)).sort((a, b) => a.startsAt - b.startsAt);
      expect(periods.map((one) => one.state)).toEqual(['paid', 'paid', 'paid', 'paid']);
      for (let i = 1; i < periods.length; i += 1) expect(periods[i]!.startsAt).toBe(periods[i - 1]!.endsAt);
      expect((await repo().get(member.id))!).toMatchObject({ status: 'active', renewsOn: addInterval(T0, 'month', 4) });
    });

    it('leaves a working test card on once what failed is paid, so the next charge is paid too', async () => {
      const member = await paidMember();
      expect(await step(member, 'renewal-fails')).toEqual({ ok: true });
      expect((await repo().get(member.id))!.status).toBe('past_due');
      expect(await step(member, 'pay-outstanding')).toEqual({ ok: true });
      expect((await repo().get(member.id))!.status).toBe('active');
      // A charge the panel did not set a card for: the service's own renewal.
      await backend.renewNow(member.subscriptionRef!);
      await settleMembership(deps(), member.id);
      expect((await repo().get(member.id))!.status).toBe('active');
      expect((await repo().periodsOf(member.id)).map((one) => one.state)).toEqual(['paid', 'paid', 'paid']);
    });

    it('lets the service give up only on a renewal that failed: the member lapses, and paying brings it back', async () => {
      const member = await paidMember();
      expect(rehearseStepsOf(member)).not.toContain('service-gives-up');
      expect(await step(member, 'service-gives-up')).toMatchObject({ ok: false, code: 'NOT_SUPPORTED' });
      expect(await step(member, 'renewal-fails')).toEqual({ ok: true });
      const due = (await repo().get(member.id))!;
      expect(rehearseStepsOf(due)).toContain('service-gives-up');
      expect(await step(member, 'service-gives-up')).toEqual({ ok: true });
      const lapsed = (await repo().get(member.id))!;
      expect(lapsed.status).toBe('lapsed');
      expect(app.rows.get('memberships')![0]!['status']).toBe('lapsed');
      expect(rehearseStepsOf(lapsed)).not.toContain('service-gives-up');
      // Lapse and come back: the member pays what failed.
      expect(await step(member, 'pay-outstanding')).toEqual({ ok: true });
      expect((await repo().get(member.id))!.status).toBe('active');
    });

    it('opens a dispute on the last charge, and its period reads disputed', async () => {
      const member = await paidMember();
      expect(await step(member, 'dispute')).toEqual({ ok: true });
      const [period] = await repo().periodsOf(member.id);
      expect(period!.state).toBe('disputed');
      // An open dispute only flags the period: the member keeps the time.
      expect((await repo().get(member.id))!).toMatchObject({ status: 'active', paidThrough: addInterval(T0, 'month', 1) });
    });
  });
}
