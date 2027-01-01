// SPDX-License-Identifier: MIT
/**
 * A studio's memberships to test against, on one meta store: its app tables
 * held in memory as the write service would keep them, the demo payment
 * service on a clock of the test's own, and the calls a person, the hourly run
 * and staff make. The mapping is the suite's own, so each says which of the
 * word's parts the app uses.
 */
import { addInterval, createDemoSubscriptionBackend, createDemoSubscriptionProvider, type DemoSubscriptionBackend, type DemoSubscriptionStyle, type PaymentMode } from '@adminium/add-on-contracts';
import { membershipEntrySchema, type MembershipEntry } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, paymentAttemptsRepo, type MemberTableName, type Membership, type MembershipSettings, type MetaDb } from '@adminium/meta';
import { afterAll, vi } from 'vitest';

import { entry, type Doc } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { createMembershipChanges, type MembershipChange } from '../src/memberships/changes.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { linkPeriodPaid } from '../src/memberships/link.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership, type SignupDeps, type StartRequest } from '../src/memberships/signup.js';
import type { SubscriptionLookup } from '../src/payments/subscription-providers.js';
import { TEST_SECRET } from './helpers.js';
import type { MetaEngine, MetaHandle } from './meta-dialects.js';

/**
 * One store per engine and file: a new one takes seconds on MySQL. Every world has a connection of its own in it, so
 * none sees another's memberships; one that reads what is kept for the whole install (its mail) asks for its own.
 */
const shared = new Map<string, Promise<MetaHandle>>();
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
afterAll(async () => {
  for (const handle of shared.values()) await (await handle).destroy();
  shared.clear();
});

export const credentials = { secretKey: 'demo_test_signup01', webhookSecret: 'demo_whsec_signup01' };

/** Every column a mapping names, at any depth, of the member table and of its periods. */
const namesIn = (value: unknown): string[] => (typeof value === 'string' ? [value] : value !== null && typeof value === 'object' ? Object.values(value).flatMap(namesIn) : []);

export interface World {
  meta: MetaDb;
  mapping: MembershipEntry;
  connectionId: string;
  backend: DemoSubscriptionBackend;
  rows: Map<string, Row[]>;
  /** Every write the engine made, in order. */
  written: { table: string; action: 'create' | 'update'; values: Row }[];
  clock: { now: number };
  /** The service cannot be reached. */
  away: { on: boolean };
  settings(): MembershipSettings;
  set(change: Parameters<ReturnType<typeof membershipsRepo>['changeSettings']>[2]): Promise<void>;
  deps(): SignupDeps;
  repo(): ReturnType<typeof membershipsRepo>;
  /** The member table, by its name. */
  table(): MemberTableName;
  /** What was told of its memberships, in order. */
  told: MembershipChange[];
  plan(over?: Partial<MembershipPlan>): MembershipPlan;
  /** The plan's row in the app, changed. */
  planRow(values: Row): void;
  request(over?: Partial<StartRequest>): StartRequest;
  get(id: string): Promise<Membership>;
  /** The member row as the app holds it. */
  memberRow(membership: Membership): Row;
  /** Started, its sign-up finished at the demo's page, settled. */
  joined(over?: Partial<StartRequest>): Promise<Membership>;
  /** A payment of one row of the app's, recorded as the record job does it. */
  attempt(tableName: string, rowKey: string, amount: string): Promise<string>;
  /** The oldest due period of a pay-link membership paid online. */
  payDue(membership: Membership, kind?: string): Promise<string>;
  run(): ReturnType<typeof runMembershipsDaily>;
  close(): Promise<void>;
}

export interface WorldOptions {
  /** Laid over the member's part of the shared mapping. */
  member?: Doc;
  plans?: Doc;
  over?: Doc;
  at: number;
  timezone?: string;
  /** A store of its own, for a test that reads what is kept for the whole install. */
  fresh?: boolean;
  style?: DemoSubscriptionStyle;
  /** What the demo service says of itself beyond the demo's own answers. */
  provider?: Record<string, unknown>;
}

export function mappingOf(options: Pick<WorldOptions, 'member' | 'plans' | 'over'>): MembershipEntry {
  const base = entry();
  const member = { ...(base['member'] as Doc), ...options.member };
  return membershipEntrySchema.parse({ ...base, member, plans: { ...(base['plans'] as Doc), ...options.plans }, ...options.over });
}

export async function makeWorld(engine: MetaEngine, options: WorldOptions): Promise<World> {
  if (options.fresh !== true && !shared.has(engine.name)) shared.set(engine.name, engine.make());
  const handle = await (options.fresh === true ? engine.make() : shared.get(engine.name)!);
  const meta = handle.meta;
  const mapping = mappingOf(options);
  const clock = { now: options.at };
  const away = { on: false };
  const backend = createDemoSubscriptionBackend({ now: () => clock.now, ...(options.style === undefined ? {} : { style: options.style }) });
  const timezone = options.timezone ?? 'UTC';
  const planRow: Row = { id: 7, name: 'Monthly', price: '30.00', period: 'month', period_count: 1, trial_days: null, active: 1, joining_fee: null, max_periods: null, minimum_periods: null };
  const rows = new Map<string, Row[]>([
    [mapping.members, []],
    [mapping.periods.table, []],
    [mapping.plans.table, [planRow]],
    ...(mapping.pauses === undefined ? [] : ([[mapping.pauses.table, []]] as [string, Row[]][])),
  ]);
  const written: World['written'] = [];
  let next = 100;
  const columns = [...new Set(['id', ...namesIn(mapping), ...Object.keys(planRow)])];
  const tableOf = (name: string) => ({ id: name, name, schema: 'main', primaryKey: ['id'], columns: new Map(columns.map((column) => [column, { name: column, logicalType: column === 'id' ? 'integer' : 'text' }])) });
  const sources = {
    table: async (connectionId: string, name: string) => (rows.has(name) ? { table: tableOf(name), target: { connectionId, timezone, table: tableOf(name) } } : null),
    connectionCurrency: async () => null,
    readRow: async (_connectionId: string, name: string, key: string) => rows.get(name)?.find((row) => String(row['id']) === key) ?? null,
  };
  const own = (origin: string) => {
    if (origin !== 'membership') throw new Error(`a write of origin ${origin}`);
  };
  const writes = {
    create: async (input: { target: { table: { name: string } }; values: Row; context: { origin: string } }) => {
      own(input.context.origin);
      const row = { id: next++, ...input.values };
      rows.get(input.target.table.name)!.push(row);
      written.push({ table: input.target.table.name, action: 'create', values: input.values });
      return row;
    },
    update: async (input: { target: { table: { name: string } }; pk: Row; values: Row; context: { origin: string } }) => {
      own(input.context.origin);
      const row = rows.get(input.target.table.name)!.find((one) => one['id'] === input.pk['id'])!;
      Object.assign(row, input.values);
      written.push({ table: input.target.table.name, action: 'update', values: input.values });
      return { row };
    },
  };
  const repo = () => membershipsRepo(meta);
  const connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:', timezone })).id;
  const name = { connectionId, appKey: 'studio', membersTable: mapping.members };
  const told: MembershipChange[] = [];
  const changes = createMembershipChanges({ meta, enqueue: async (input) => void told.push(input.payload as MembershipChange) });
  changes.on(async () => undefined);
  let settings = await repo().installSettings(name, mapping, ['provider'], clock.now);
  const set: World['set'] = async (change) => {
    settings = (await repo().changeSettings(settings.id, settings.version, change, null, clock.now))!;
  };
  await set({ enabled: true, failedRule: 'grace', graceDays: 3, linkGraceDays: 3, ways: ['provider', 'link', 'trial'], ukRules: 'off' });
  const subscriptionFor = async (key: string, mode: PaymentMode): Promise<SubscriptionLookup> =>
    key === 'demo' && mode === 'test' && !away.on
      ? { ok: true, key, mode, provider: { ...createDemoSubscriptionProvider({ http: backend.http, credentials, mode }), ...options.provider }, redirectHosts: [] }
      : { ok: false, code: 'NOT_INSTALLED', message: 'no' };
  let paid = 0;
  const world: World = {
    meta,
    mapping,
    connectionId,
    backend,
    rows,
    written,
    clock,
    away,
    settings: () => settings,
    set,
    deps: () => ({ meta, sources: sources as never, writes: writes as never, subscriptionFor, changes, enqueue: vi.fn(async () => undefined), now: () => clock.now, secret: TEST_SECRET }),
    repo,
    table: () => name,
    told,
    plan: (over = {}) => ({ key: '7', name: 'Monthly', amount: '30.00', currency: 'EUR', interval: 'month', intervalCount: 1, trialDays: 0, active: true, maxQuantity: 1, joiningFee: null, maxPeriods: null, minimumPeriods: null, ...over }),
    planRow: (values) => void Object.assign(planRow, values),
    request: (over = {}) => ({
      connectionId,
      appKey: 'studio',
      entry: mapping,
      settings,
      customerKey: '1',
      email: 'mia@example.com',
      locale: 'en-US',
      plan: world.plan(),
      way: 'provider',
      quantity: 1,
      legal: { version: '2027-01', acceptedAt: clock.now, earlyStart: false },
      mode: 'test',
      service: 'demo',
      successUrl: 'https://studio.example.test/membership',
      cancelUrl: 'https://studio.example.test/membership?left=1',
      ...over,
    }),
    get: async (id) => (await repo().get(id))!,
    memberRow: (membership) => rows.get(mapping.members)!.find((row) => String(row['id']) === membership.memberKey)!,
    joined: async (over = {}) => {
      const started = await startMembership(world.deps(), world.request(over));
      if (!started.ok) throw new Error(JSON.stringify(started));
      if (started.next === 'page') {
        const held = await world.get(started.membershipId);
        await backend.completeSignup(held.signupRef!, 'succeeds');
        await settleMembership(world.deps(), held.id);
      }
      return world.get(started.membershipId);
    },
    payDue: async (membership, kind) => {
      const due = (await repo().periodsOf(membership.id)).filter((one) => one.state === 'due' && (kind === undefined || one.kind === kind))[0];
      if (due === undefined) throw new Error('nothing is due');
      return linkPeriodPaid(world.deps(), await world.attempt(mapping.periods.table, due.periodKey!, due.amount));
    },
    attempt: async (tableName, rowKey, amount) => {
      const made = await paymentAttemptsRepo(meta).create({ provider: 'demo', mode: 'live', accountId: null, payable: { kind: 'profile', connectionId, tableName, rowKey }, payableLabel: 'Period', amount, currency: 'EUR', linkId: null, nonce: `w${String((paid += 1))}`.padEnd(22, 'x'), createdBy: null });
      return made!.id;
    },
    run: () => runMembershipsDaily(world.deps(), connectionId),
    close: async () => (options.fresh === true ? handle.destroy() : undefined),
  };
  return world;
}

export { addInterval };
