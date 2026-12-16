// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Bookings' memberships, as its manifest will map them: a studio app with a
 * plan table, a member table, its periods and the payable those periods are
 * paid through. Shared by the word's tests and the server's install tests.
 */
import { MEMBERSHIPS_MIN } from '../src/index.js';

export type Doc = Record<string, unknown>;

const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });
const moment = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });

/** Bookings' memberships, as its manifest will map them. */
export function entry(over: Doc = {}): Doc {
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
export function periodPayable(over: Doc = {}): Doc {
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

export function app(memberships: Doc[] = [entry()], over: Doc = {}): Doc {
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

/** The app with a renewal reminder in its own outbox, led by the member table's days (`max` hours at most). */
export function withRenewalReminder(doc: Doc, max: number): Doc {
  const schema = doc['requiredSchema'] as { tables: Doc[] };
  schema.tables.push({
    ref: 'messages',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'kind', type: 'enum', enum: ['renewal'] },
      { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'], default: 'queued' },
      { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
      { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true },
      { ref: 'membership_id', type: 'fk', references: 'memberships', nullable: true },
      { ref: 'error', type: 'text', maxLength: 200, nullable: true },
      { ref: 'skip_reason', type: 'text', maxLength: 40, nullable: true },
      { ref: 'sent_at', type: 'timestamptz', nullable: true },
      { ref: 'due', type: 'timestamptz', nullable: true },
    ],
  });
  doc['outbox'] = {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', skipReason: 'skip_reason', sentAt: 'sent_at', due: 'due' },
    classes: { renewal: 'service' },
    links: { membership: 'membership_id', customer: 'customer_id' },
    recipient: { via: 'customer_id', table: 'customers', email: 'email', name: 'name' },
    kinds: { renewal: 'studio-renewal' },
    producers: [{ kind: 'renewal', link: 'membership_id', before: { table: 'memberships', at: 'renews_at', lead: { memberships: 'renewal', max } } }],
  };
  doc['emailTemplates'] = [{ key: 'studio-renewal', name: 'Renewal', locales: { 'en-US': { subject: 'Your membership renews', blocks: [{ block: 'email.text', data: { text: 'It renews soon.' } }] } } }];
  return doc;
}
