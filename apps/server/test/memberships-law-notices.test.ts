// SPDX-License-Identifier: MIT
/**
 * PLAN 96, on every meta store, with the demo service and the app's tables in
 * memory (as the daily job's tests).
 *
 * A cancel asked for a later day: a pay link renews until the period that
 * reaches it is paid, then is cancelling (`ends_on`).
 *
 * The UK subscription rules, for memberships made from 1 January 2027: a
 * cancelled membership's end-of-contract notice goes once, in the hourly
 * run; a withdrawal's at once; a trial with a card is reminded before its
 * first charge with the minimum it costs and the day to cancel by. Nothing
 * with the rules off, nothing for a membership made in 2026.
 */
import { addInterval, createDemoSubscriptionBackend, createDemoSubscriptionProvider, type DemoSubscriptionBackend, type PaymentMode } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, writeBool, type MembershipSettings, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { configureEmailRuntime, resetEmailRuntime } from '../src/email/send.js';
import { cancelAtEnd, withdraw } from '../src/memberships/actions.js';
import { cancelNow } from '../src/memberships/staff.js';
import { endOfDay, laterEnd } from '../src/memberships/cancel-form.js';
import { dueOf, runMembershipsDaily } from '../src/memberships/daily.js';
import { noticeSum } from '../src/memberships/give-back.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership, type SignupDeps, type StartRequest } from '../src/memberships/signup.js';
import { DAY_MS } from '../src/memberships/states.js';
import { addAmounts, minimumTotal, UK_RULES_FROM } from '../src/memberships/uk.js';
import type { SubscriptionLookup } from '../src/payments/subscription-providers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { mailOf, mailReady } from './person-fixture.js';

const credentials = { secretKey: 'demo_test_lawnote1', webhookSecret: 'demo_whsec_lawnote1' };
const mapping = membershipEntrySchema.parse(entry());
const T0 = Date.UTC(2027, 0, 5, 9);

const plan = (over: Partial<MembershipPlan> = {}): MembershipPlan => ({
  key: '7',
  name: 'Monthly',
  amount: '30.00',
  currency: 'GBP',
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

describe('the sums and days of plan 96', () => {
  it('ends a later day at the first period’s end on or after it, never before the earliest', () => {
    const earliest = Date.UTC(2027, 1, 5);
    expect(laterEnd(earliest, earliest - DAY_MS, plan(), addInterval)).toBe(earliest);
    expect(laterEnd(earliest, Date.UTC(2027, 2, 20), plan(), addInterval)).toBe(Date.UTC(2027, 3, 5));
    expect(laterEnd(earliest, Date.UTC(2027, 2, 5), plan(), addInterval)).toBe(Date.UTC(2027, 2, 5));
    expect(laterEnd(earliest, Date.UTC(2027, 2, 20), null, addInterval)).toBeNull();
  });
  it('reads a day asked for as its last moment on the app’s clock', () => {
    expect(endOfDay('2027-03-31', 'UTC')).toBe(Date.UTC(2027, 3, 1) - 1);
    expect(endOfDay('2027-03-31', 'Europe/Berlin')).toBe(Date.UTC(2027, 2, 31, 22) - 1);
  });
  it('adds exactly, and counts the minimum over the term with the joining fee', () => {
    expect(addAmounts('0', '12.50')).toBe('12.50');
    expect(addAmounts('0.10', '0.20')).toBe('0.30');
    expect(minimumTotal(plan({ minimumPeriods: 12 }), 1, '39.00')).toBe('399.00');
    expect(minimumTotal(plan(), 2, null)).toBe('60.00');
  });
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
  const plans = new Map<string, Row>([['7', { id: 7, name: 'Monthly', price: '30.00', period: 'month', period_count: 1, trial_days: 14, active: 1, joining_fee: null, max_periods: null, minimum_periods: null }]]);
  const sources = {
    table: async (connectionId: string, name: string) => (rows.has(name) ? ({ table: tableOf(name), target: { connectionId, timezone: 'UTC', table: tableOf(name) } } as never) : null),
    connectionCurrency: async () => null,
    readRow: async (_connectionId: string, name: string, key: string) => (name === mapping.plans.table ? (plans.get(key) ?? null) : (rows.get(name)?.find((row) => String(row['id']) === key) ?? null)),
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
  describe.skipIf(!engine.available)(`plan 96: a later end, and the UK notices [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let clock = T0;
    let backend: DemoSubscriptionBackend;
    let app: ReturnType<typeof appTables>;
    let connectionId: string;
    let settings: MembershipSettings;
    const subscriptionFor = async (key: string, mode: PaymentMode): Promise<SubscriptionLookup> =>
      key === 'demo' && mode === 'test' ? { ok: true, key, mode, provider: createDemoSubscriptionProvider({ http: backend.http, credentials, mode }), redirectHosts: [] } : { ok: false, code: 'NOT_INSTALLED', message: 'no' };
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
      way: 'link',
      quantity: 1,
      legal: { version: '2027-01', acceptedAt: clock, earlyStart: true },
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
    const mails = async (template: string) => (await mailOf(meta)).filter((one) => one.template === template);
    /** A pay-link member, paid a month ahead from now. */
    const paidLink = async () => {
      const started = await startMembership(deps(), request());
      if (!started.ok || started.next !== 'pay') throw new Error('no link');
      const held = (await repo().get(started.membershipId))!;
      const [first] = await repo().periodsOf(held.id);
      await repo().movePeriod(first!.id, ['due'], { state: 'paid' }, clock);
      return (await repo().move(held.id, held.version, { status: 'active', paidThrough: addInterval(clock, 'month', 1), renewsOn: addInterval(clock, 'month', 1) }, clock))!;
    };

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      clock = T0;
      backend = createDemoSubscriptionBackend({ now: () => clock });
      app = appTables();
      configureEmailRuntime({ secret: TEST_SECRET });
      await seedBuiltinEmailTemplates(meta);
      await mailReady(meta);
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      settings = await repo().installSettings({ connectionId, appKey: 'studio', membersTable: 'memberships' }, mapping, ['provider'], clock);
      await set({ enabled: true, failedRule: 'grace', graceDays: 3, ways: ['provider', 'link', 'trial'], trialsOn: true, trialsNeedCard: true, ukRules: 'on' });
    }, 60_000);
    afterEach(async () => {
      resetEmailRuntime();
      await handle.destroy();
    });

    it('keeps the switch, and reads it back', async () => {
      expect(settings.ukRules).toBe('on');
      await set({ ukRules: null });
      expect(settings.ukRules).toBeNull();
    });

    it('cancels a pay link asked to end later once the period that reaches it is paid', async () => {
      const member = await paidLink();
      const later = addInterval(member.paidThrough!, 'month', 1);
      const asked = (await repo().move(member.id, member.version, { endsOn: later }, clock))!;
      expect(dueOf(asked, clock)).toBeNull();
      // The renewal that reaches the day is paid: the membership then ends there, nothing more written.
      const reached = (await repo().move(asked.id, asked.version, { paidThrough: later }, clock))!;
      expect(dueOf(reached, clock)).toBe('ends-on');
      await run();
      expect(await repo().get(member.id)).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true, endsOn: later });
    });

    it('sends the end-of-contract notice once when a member cancels, and none with the rules off or for 2026', async () => {
      const member = await paidLink();
      expect(await cancelAtEnd(deps(), mapping, member, member.paidThrough)).toEqual({ ok: true });
      expect(await run()).toMatchObject({ notices: 1, failed: 0 });
      expect(await run()).toMatchObject({ notices: 0 });
      const [notice] = await mails('membership-ending');
      expect(notice).toMatchObject({ to: 'mia@example.com' });
      expect(notice!.subject).toMatch(/Your membership ends on February 5, 2027/);
      expect(notice!.text).toContain('Your membership has been cancelled.');

      // Off: nothing.
      await set({ ukRules: 'off' });
      const other = await startMembership(deps(), request({ customerKey: '2', email: 'noor@example.com' }));
      if (!other.ok) throw new Error('no second');
      const held = (await repo().get(other.membershipId))!;
      const active = (await repo().move(held.id, held.version, { status: 'active', paidThrough: addInterval(clock, 'month', 1) }, clock))!;
      expect(await cancelAtEnd(deps(), mapping, active, active.paidThrough)).toEqual({ ok: true });
      expect(await run()).toMatchObject({ notices: 0 });
      // Made in 2026: never, even with the rules on.
      await set({ ukRules: 'on' });
      const old = await repo().start({ connectionId, appKey: 'studio', membersTable: 'memberships', customerKey: '3', way: 'link', provider: null, mode: 'test', planKey: '7', priceAmount: '30.00', currency: 'GBP', quantity: 1, status: 'active' }, UK_RULES_FROM - DAY_MS);
      if (!old.ok) throw new Error('no old');
      await repo().move(old.membership.id, old.membership.version, { status: 'cancelling', cancelAtPeriodEnd: true, paidThrough: clock + 10 * DAY_MS }, clock);
      // Back on, the member cancelled meanwhile is told now; the one made in 2026 never is.
      expect(await run()).toMatchObject({ notices: 1 });
      expect((await mails('membership-ending')).map((one) => one.to)).toEqual(['mia@example.com', 'noor@example.com']);
    });

    it('says what goes back to one who leaves by a notice', async () => {
      const member = await paidLink();
      const [paid] = (await repo().periodsOf(member.id)).filter((one) => one.state === 'paid');
      const end = paid!.startsAt + 10 * DAY_MS;
      await repo().move(member.id, member.version, { status: 'cancelling', cancelAtPeriodEnd: true, noticeEnd: end }, clock);
      const back = await noticeSum(meta, await repo().periodsOf(member.id), end, 'UTC');
      expect(Number(back)).toBeGreaterThan(15);
      expect(await run()).toMatchObject({ notices: 1, failed: 0 });
      const [notice] = await mails('membership-ending');
      expect(notice!.text).toContain(`£${back!}`);
    });

    it('tells a member who withdrew at once that it ended', async () => {
      const member = await paidLink();
      expect(await withdraw({ ...deps(), refund: async () => true }, mapping, member)).toMatchObject({ ok: true });
      const [notice] = await mails('membership-ending');
      expect(notice).toMatchObject({ to: 'mia@example.com' });
      expect(notice!.subject).toMatch(/January 5, 2027/);
    });

    it('tells a member who withdraws after staff ended it, and says so when nothing more comes of it', async () => {
      const member = await paidLink();
      clock += 2 * DAY_MS;
      expect(await cancelNow({ ...deps(), refund: async () => true }, mapping, member, null)).toEqual({ ok: true });
      clock += 3 * DAY_MS;
      const ended = (await repo().get(member.id))!;
      // Its whole period used up, by a member who asked to start at once: nothing goes back.
      const [period] = await repo().periodsOf(member.id);
      await meta.db.updateTable('adminium_membership_periods').set({ endsAt: ended.endedAt! }).where('id', '=', period!.id).execute();
      await meta.db.updateTable('adminium_memberships').set({ earlyStart: writeBool(meta, true) }).where('id', '=', member.id).execute();
      const again = async () => withdraw({ ...deps(), refund: async () => true }, mapping, (await repo().get(member.id))!);
      expect(await again()).toEqual({ ok: true, refund: null, pending: false });
      expect(await again()).toEqual({ ok: true, refund: null, pending: false });
      const sent = await mails('membership-ending');
      expect(sent).toHaveLength(2);
      const said = sent.find((one) => one.text.includes('withdrawal'))!;
      expect(said.text).toContain('We have received your withdrawal. Your membership had already ended, on January 7, 2027.');
      expect(said.text).toContain('Nothing more is refunded to you.');
      expect(sent.find((one) => one !== said)!.text).not.toContain('Nothing more is refunded');
    });

    it('reminds a trial with a card before its first charge, inside the window, once', async () => {
      const started = await startMembership(deps(), request({ way: 'provider', plan: plan({ trialDays: 14 }) }));
      if (!started.ok) throw new Error(JSON.stringify(started));
      const pending = (await repo().get(started.membershipId))!;
      await backend.completeSignup(pending.signupRef!, 'succeeds');
      await settleMembership(deps(), pending.id);
      const trialing = (await repo().get(pending.id))!;
      expect(trialing).toMatchObject({ status: 'trialing', trialWithCard: true });
      // Eight days before the charge: outside the week the reminder goes in.
      clock = trialing.trialEndsAt! - 8 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 0 });
      clock = trialing.trialEndsAt! - 6 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 1 });
      expect(await run()).toMatchObject({ notices: 0 });
      const [reminder] = await mails('membership-trial-reminder');
      expect(reminder).toMatchObject({ to: 'mia@example.com' });
      expect(reminder!.subject).toMatch(/^Reminder: your paid membership starts on January 19, 2027/);
      expect(reminder!.text).toContain('On January 19, 2027 you will be charged £30.00.');
      expect(reminder!.text).toContain('If you do nothing, you will pay at least £30.00.');
      expect(reminder!.text).toContain('every month');
      expect(reminder!.text).toMatch(/To end it, cancel by January 1[89], 2027/);
    });
  });
}
