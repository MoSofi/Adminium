// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The `memberships` word, on Bookings' own shapes: the mapping it will ship,
 * which validates whole, then each refusal one break at a time — tables and
 * columns of the wrong kind, status values the column does not hold, a status
 * the app's own states would move, a public entry that writes the engine's
 * columns, and a period payable missing or paying a period as the word does not.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, membershipEngineColumns, membershipEntrySchema, MEMBERSHIPS_MIN, validateManifest, WORD_FLOORS } from '../src/index.js';

type Doc = Record<string, unknown>;

const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });
const moment = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });

/** Bookings' memberships, as its manifest will map them. */
function entry(over: Doc = {}): Doc {
  return {
    members: 'memberships',
    plans: {
      table: 'membership_plans',
      name: 'name',
      amount: 'price',
      currency: { connection: true },
      period: 'period',
      periodCount: 'period_count',
      trialDays: 'trial_days',
      active: 'active',
      quantity: null,
      joiningFee: 'joining_fee',
      maxPeriods: 'max_periods',
      minimumPeriods: 'minimum_periods',
    },
    member: {
      customer: 'customer_id',
      email: 'email',
      plan: 'plan_id',
      nextPlan: 'next_plan_id',
      status: { column: 'status', values: { pending: 'pending', trialing: 'trial', active: 'active', pastDue: 'past_due', lapsed: 'lapsed', paused: 'paused', cancelling: 'ending', ended: 'ended' } },
      paidThrough: 'paid_through',
      renewsAt: 'renews_at',
      trialEndsAt: 'trial_ends_at',
      way: 'way',
      legal: { version: 'legal_version', acceptedAt: 'terms_accepted_at', earlyStart: 'early_start' },
    },
    periods: {
      table: 'membership_periods',
      membership: 'membership_id',
      kind: 'kind',
      start: 'starts_on',
      end: 'ends_on',
      amount: 'amount',
      due: 'due',
      state: { column: 'state', due: 'due', paid: 'paid', refunded: 'refunded', disputed: 'disputed', void: 'void' },
    },
    returnTo: '/membership',
    ...over,
  };
}

/** The app's payable on its periods, as memberships need it. */
function periodPayable(over: Doc = {}): Doc {
  return {
    table: 'membership_periods',
    amount: { column: 'amount' },
    currency: { connection: true },
    due: { column: 'due' },
    payments: { kind: 'table', table: 'payments', link: 'period_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', provider: 'provider' },
    status: { column: 'state', paid: 'paid', refunded: 'refunded', from: ['due'] },
    payableWhen: [{ column: 'state', eq: 'due' }],
    returnTo: '/membership',
    receipt: 'engine',
    instantOnly: true,
    ...over,
  };
}

function app(memberships: Doc[] = [entry()], over: Doc = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'studio',
    name: 'Studio',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 's.desc', fallback: 'A studio.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: MEMBERSHIPS_MIN },
    requiredSchema: {
      tables: [
        { ref: 'customers', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 120 }, { ref: 'email', type: 'text', maxLength: 254, unique: true }] },
        {
          ref: 'membership_plans',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'name', type: 'text', maxLength: 120 },
            money('price'),
            { ref: 'period', type: 'enum', enum: ['week', 'month', 'year', 'day'], default: 'month' },
            { ref: 'period_count', type: 'int', default: 1 },
            { ref: 'trial_days', type: 'int', nullable: true },
            { ref: 'active', type: 'bool', default: true },
            { ref: 'joining_fee', type: 'decimal', scale: 2, nullable: true },
            { ref: 'max_periods', type: 'int', nullable: true },
            { ref: 'minimum_periods', type: 'int', nullable: true },
          ],
        },
        {
          ref: 'memberships',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'customer_id', type: 'fk', references: 'customers' },
            { ref: 'email', type: 'text', maxLength: 254 },
            { ref: 'plan_id', type: 'fk', references: 'membership_plans' },
            { ref: 'next_plan_id', type: 'fk', references: 'membership_plans', nullable: true },
            { ref: 'status', type: 'enum', enum: ['pending', 'trial', 'active', 'past_due', 'lapsed', 'paused', 'ending', 'ended'], default: 'pending' },
            { ref: 'paid_through', type: 'date', nullable: true },
            moment('renews_at'),
            moment('trial_ends_at'),
            { ref: 'way', type: 'enum', enum: ['provider', 'link', 'trial'], default: 'provider' },
            { ref: 'legal_version', type: 'text', maxLength: 40, nullable: true },
            moment('terms_accepted_at'),
            { ref: 'early_start', type: 'bool', default: false },
            { ref: 'staff_note', type: 'text', maxLength: 1000, nullable: true },
          ],
        },
        {
          ref: 'membership_periods',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'membership_id', type: 'fk', references: 'memberships' },
            { ref: 'kind', type: 'enum', enum: ['period', 'difference', 'fee'], default: 'period' },
            { ref: 'starts_on', type: 'date' },
            { ref: 'ends_on', type: 'date' },
            money('amount'),
            money('due'),
            { ref: 'state', type: 'enum', enum: ['due', 'paid', 'refunded', 'disputed', 'void'], default: 'due' },
            { ref: 'credits', type: 'int', nullable: true },
          ],
        },
        {
          ref: 'payments',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'period_id', type: 'fk', references: 'membership_periods', nullable: true },
            money('amount'),
            moment('paid_at'),
            { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' },
            { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true },
            { ref: 'provider', type: 'text', maxLength: 40, nullable: true },
          ],
        },
      ],
    },
    pages: [{ ref: 'studio-members', template: 'page-crud', title: { key: 's.members', fallback: 'Members' }, nav: { group: 'manifest:studio', icon: 'list', order: 1 }, bindings: { main: 'memberships' } }],
    frontends: [{ side: 'staff', kind: 'none' }],
    payments: { payables: [periodPayable()] },
    memberships,
    ...over,
  };
}

const issues = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const tables = (doc: Doc): Doc[] => (doc['requiredSchema'] as { tables: Doc[] }).tables;
const columnsOf = (doc: Doc, table: string): Doc[] => tables(doc).find((one) => one['ref'] === table)!['columns'] as Doc[];
const columnOf = (doc: Doc, table: string, ref: string): Doc => columnsOf(doc, table).find((one) => one['ref'] === ref)!;
const deep = <T>(value: T): T => structuredClone(value);
const found = (doc: Doc): string => issues(doc).join('\n');

describe('the memberships word', () => {
  it("validates Bookings' mapping whole, from the release that runs it", () => {
    expect(issues(app())).toEqual([]);
    expect(installFloorWords(app()).map((one) => one.word)).toContain('memberships');
    expect(WORD_FLOORS['memberships']).toBe(MEMBERSHIPS_MIN);
    expect(found({ ...app(), compatibility: { minAdminiumVersion: '0.4.0-rc.3' } })).toContain(`"memberships" is read by Adminium ${MEMBERSHIPS_MIN} and later`);
  });

  it('names every mapped column of a member and a period as the engine’s, and nothing else', () => {
    const engine = membershipEngineColumns(membershipEntrySchema.parse(entry()));
    expect(engine.members).toEqual(['customer_id', 'email', 'plan_id', 'next_plan_id', 'status', 'paid_through', 'renews_at', 'trial_ends_at', 'way', 'legal_version', 'terms_accepted_at', 'early_start']);
    expect(engine.periods).toEqual(['membership_id', 'kind', 'starts_on', 'ends_on', 'amount', 'due', 'state']);
    const bare = membershipEntrySchema.parse({ ...entry(), member: { ...(entry()['member'] as Doc), nextPlan: null, trialEndsAt: undefined, legal: undefined } });
    expect(membershipEngineColumns(bare).members).not.toContain('legal_version');
  });

  it('holds every status of a membership and every state of a period, each its own value', () => {
    const member = deep(entry()['member'] as Doc);
    delete (member['status'] as { values: Doc }).values['paused'];
    expect(found(app([entry({ member })]))).toContain('memberships.0.member.status.values');
    const twice = deep(entry()['member'] as Doc);
    (twice['status'] as { values: Doc }).values['lapsed'] = 'ended';
    expect(found(app([entry({ member: twice })]))).toContain('each status of a membership is a value of its own');
    const unheld = deep(entry()['member'] as Doc);
    (unheld['status'] as { values: Doc }).values['cancelling'] = 'cancelling';
    expect(found(app([entry({ member: unheld })]))).toContain('"cancelling" is not a value of "memberships.status"');
    const periods = deep(entry()['periods'] as Doc);
    (periods['state'] as Doc)['void'] = 'paid';
    expect(found(app([entry({ periods })]))).toContain('each state of a period is a value of its own');
  });

  it('refuses tables that are not the app’s, one used twice, and two roles in one table', () => {
    expect(found(app([entry({ members: 'members' })]))).toContain('"members" is not a table of this app');
    expect(found(app([entry(), entry()]))).toContain('"memberships" is a table of another membership already');
    const plans = { ...(entry()['plans'] as Doc), table: 'memberships' };
    expect(found(app([entry({ plans })]))).toContain('the plans, the members and the periods are three tables');
  });

  it('reads each column as the kind it keeps', () => {
    const doc = app();
    columnOf(doc, 'memberships', 'renews_at')['type'] = 'date';
    columnOf(doc, 'membership_plans', 'price')['type'] = 'int';
    columnOf(doc, 'membership_plans', 'active')['type'] = 'int';
    columnOf(doc, 'membership_periods', 'starts_on')['type'] = 'text';
    const said = found(doc);
    expect(said).toContain('"memberships.renews_at" must be a timestamptz column');
    expect(said).toContain('"membership_plans.price" must be a money or decimal column');
    expect(said).toContain('"membership_plans.active" must be a yes-or-no column');
    expect(said).toContain('"membership_periods.starts_on" must be a date or timestamptz column');
    const missing = app();
    columnsOf(missing, 'memberships').splice(columnsOf(missing, 'memberships').findIndex((one) => one['ref'] === 'way'), 1);
    expect(found(missing)).toContain('"memberships" has no column "way", which memberships read');
  });

  it('holds the links: the plan and the next plan to the plans, a period to its membership, the customer to a table', () => {
    const doc = app();
    columnOf(doc, 'memberships', 'plan_id')['references'] = 'customers';
    columnOf(doc, 'membership_periods', 'membership_id')['references'] = 'membership_plans';
    delete columnOf(doc, 'memberships', 'next_plan_id')['nullable'];
    const said = found(doc);
    expect(said).toContain('"memberships.plan_id" must link to "membership_plans"');
    expect(said).toContain('"membership_periods.membership_id" must link to "memberships"');
    expect(said).toContain('"memberships.next_plan_id" is empty while no change waits: it must be nullable');
    const text = app();
    columnOf(text, 'memberships', 'customer_id')['type'] = 'int';
    delete columnOf(text, 'memberships', 'customer_id')['references'];
    expect(found(text)).toContain('"memberships.customer_id" must be a link (fk)');
  });

  it('needs the values the engine writes: the plan periods, the ways, the period kinds', () => {
    const doc = app();
    columnOf(doc, 'membership_plans', 'period')['enum'] = ['month', 'year'];
    columnOf(doc, 'memberships', 'way')['enum'] = ['provider'];
    columnOf(doc, 'membership_periods', 'kind')['enum'] = ['period', 'difference'];
    const said = found(doc);
    expect(said).toContain('"week" is not a value of "membership_plans.period"');
    expect(said).toContain('"link" is not a value of "memberships.way"');
    expect(said).toContain('"fee" is not a value of "membership_periods.kind"');
    // Without a joining fee, no fee row is ever written.
    const plans = { ...(entry()['plans'] as Doc), joiningFee: null };
    const noFee = app([entry({ plans })]);
    columnOf(noFee, 'membership_periods', 'kind')['enum'] = ['period', 'difference'];
    expect(issues(noFee)).toEqual([]);
  });

  it('keeps the status and the state out of the app’s own states, and in an enum', () => {
    const doc = app();
    (tables(doc).find((one) => one['ref'] === 'memberships')!)['states'] = { column: 'status', initial: 'pending', moves: { pending: ['active'] } };
    expect(found(doc)).toContain('"memberships.status" is moved by the engine: the table\'s states may not hold it');
    const text = app();
    const state = columnOf(text, 'membership_periods', 'state');
    state['type'] = 'text';
    state['maxLength'] = 20;
    delete state['enum'];
    delete state['default'];
    expect(found(text)).toContain('"membership_periods.state" holds where a period stands: an enum column');
  });

  it('lets no public entry write what only the engine writes', () => {
    const doc = app([entry()], { publicAccess: [{ table: 'memberships', methods: ['POST'], writable: ['staff_note', 'status'], humanCheck: true }] });
    expect(found(doc)).toContain('"memberships.status" is written only by the engine, so no public entry may write it');
    expect(found(doc)).not.toContain('"memberships.staff_note"');
  });

  it('pays a period through the app’s own payable, mapped as the periods are', () => {
    expect(found(app([entry()], { payments: { payables: [] } }))).toContain('"membership_periods" is not one of this app\'s payable tables (payments.payables): a period is paid through it');
    const wrongly = found(
      app([entry()], {
        payments: {
          payables: [
            periodPayable({
              amount: { column: 'due' },
              due: { column: 'amount' },
              currency: { fixed: 'EUR' },
              status: { column: 'state', paid: 'paid', refunded: 'refunded', from: ['due', 'void'] },
              payableWhen: [{ column: 'state', in: ['due', 'void'] }],
            }),
          ],
        },
      }),
    );
    expect(wrongly).toContain('a period\'s amount is "amount", as memberships map it');
    expect(wrongly).toContain('a period\'s balance is "due", as memberships map it');
    expect(wrongly).toContain('a period is paid in its plan\'s currency, taken from the same place');
    expect(wrongly).toContain('a period is paid only from "due"');
    expect(wrongly).toContain('a period may be paid only while "state" is "due"');
    const moves = found(app([entry()], { payments: { payables: [periodPayable({ status: { column: 'state', paid: 'refunded', from: ['due'] } })] } }));
    expect(moves).toContain('a period\'s payment moves "state" to "paid" (and a refund to "refunded"), as memberships map it');
  });
});
