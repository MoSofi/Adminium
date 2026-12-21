// SPDX-License-Identifier: MIT
/**
 * `memberships` — the word that lets an app sell a membership: a plan, paid
 * every period until it ends.
 *
 * One entry per member table. It maps the app's own tables, column by column:
 * its plans, its members (one row per membership, a mirror of what the engine
 * keeps for its screens and emails) and its periods (one row per period paid
 * or owed). The engine keeps the truth in its own tables; the app's columns
 * named here are written only by the engine (the membership door), and a
 * period is paid through the app's own payable on the periods table.
 *
 * Arrives switched off: a person who manages payments switches it on once a
 * payment service is live and the failed-renewal rule is chosen. Nothing here
 * may choose that rule.
 *
 * Pure, and nothing imported from the manifest's own schema file.
 */
import { z } from 'zod';

import { refSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';
import { isShapePayable, payableCurrencySchema, returnToSchema, type SavedPayableEntry } from './saved-parts.js';

/**
 * The first Adminium that runs memberships. The one place it is written: if
 * the release number moves, this line moves.
 */
export const MEMBERSHIPS_MIN = '0.4.0-rc.13';

/**
 * The first Adminium whose memberships know more than one person and more than one day: a start after the withdrawal
 * period (`member.startsAt`), and a payer who is not the member (`member.payer`). The release round sets the real version here, in this one edit.
 */
export const MEMBERSHIP_PEOPLE_FLOOR = '0.4.6';

/** The most member tables one app maps. */
export const MEMBERSHIPS_MAX = 4;

/** What a membership is, in the engine's words; each maps to a value of the app's status column. */
export const MEMBER_STATUSES = ['pending', 'trialing', 'active', 'pastDue', 'lapsed', 'paused', 'cancelling', 'ended'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

/** What a period row is, as the engine writes its kind column. */
export const MEMBER_PERIOD_KINDS = ['period', 'difference', 'fee', 'trial'] as const;

/** Where a period stands, in the engine's words; each maps to a value of the app's state column. */
export const MEMBER_PERIOD_STATES = ['due', 'paid', 'refunded', 'disputed', 'void'] as const;

/** The plan periods the engine bills by, as the app's period column holds them. */
export const MEMBER_PLAN_PERIODS = ['day', 'week', 'month', 'year'] as const;

const statusValue = z.string().min(1).max(64);

export const membershipPlansSchema = z
  .object({
    table: refSchema,
    name: refSchema,
    amount: refSchema,
    currency: payableCurrencySchema,
    period: refSchema,
    periodCount: refSchema,
    trialDays: refSchema.nullable().optional(),
    active: refSchema,
    /** How many places a membership takes (a family of four). Null: always one. */
    quantity: refSchema.nullable().optional(),
    joiningFee: refSchema.nullable().optional(),
    maxPeriods: refSchema.nullable().optional(),
    minimumPeriods: refSchema.nullable().optional(),
    /**
     * What a plan sells (plan 92 LA27): the column, and its values that mean recorded content only. Such a plan gives
     * no share back on withdrawal, and its right of withdrawal ends at first access when the member asked to start at
     * once. Every other value (live teaching, both) keeps the share back. Word `memberships.content`.
     */
    content: z.object({ column: refSchema, recorded: z.array(z.string().min(1).max(64)).min(1).max(8) }).strict().optional(),
  })
  .strict();

export const membershipMemberSchema = z
  .object({
    customer: refSchema,
    email: refSchema,
    /**
     * Who pays, where that is not the member: a child's guardian, a row of the same table as "customer", empty when
     * the member pays for themself. Naming it lets a guardian join for a child they follow: the child is the member,
     * the guardian the contract's other side, whose address the row keeps and whose alone the card, the plan and the
     * end are. Word `memberships.payer`.
     */
    payer: refSchema.optional(),
    plan: refSchema,
    nextPlan: refSchema.nullable().optional(),
    status: z
      .object({
        column: refSchema,
        values: z
          .object({
            ...(Object.fromEntries(MEMBER_STATUSES.map((status) => [status, statusValue])) as Record<MemberStatus, typeof statusValue>),
            /** A membership made and starting on a later day (`startsAt`): held, not current, nothing charged yet. */
            scheduled: statusValue.optional(),
          })
          .strict(),
      })
      .strict(),
    paidThrough: refSchema,
    renewsAt: refSchema,
    trialEndsAt: refSchema.nullable().optional(),
    /**
     * When a membership starts, where that is after the day it was made. Naming it turns the later start on: a member
     * who does not ask to start inside the withdrawal period (`legal.earlyStart`) is `scheduled` until the day after
     * it, and is first charged then. Without it every membership starts when it is made. Word `memberships.startsAt`.
     */
    startsAt: refSchema.optional(),
    /** When a pause booked by staff starts (the paid-through date), for the app's mail to tell it. */
    pausesAt: refSchema.nullable().optional(),
    /** When the plan's new price is charged (at least 30 days after it was moved), for the app's mail to tell it. */
    priceMovesAt: refSchema.nullable().optional(),
    way: refSchema,
    legal: z.object({ version: refSchema, acceptedAt: refSchema, earlyStart: refSchema }).strict().optional(),
  })
  .strict();

export const membershipPeriodsSchema = z
  .object({
    table: refSchema,
    membership: refSchema,
    /** The plan a period is paid for, written by the engine: a renewal into a booked plan is the new plan's, before the member's own plan moves. */
    plan: refSchema.optional(),
    kind: refSchema,
    /**
     * The kind column also takes `trial`: a no-card trial that gives credits (the admin's switch) is written as a
     * period of that kind, paid and worth nothing, over the trial's days, so the app gives its credits as for any period.
     */
    trials: z.literal(true).optional(),
    start: refSchema,
    end: refSchema,
    amount: refSchema,
    due: refSchema,
    state: z
      .object({
        column: refSchema,
        ...(Object.fromEntries(MEMBER_PERIOD_STATES.map((state) => [state, statusValue])) as Record<(typeof MEMBER_PERIOD_STATES)[number], typeof statusValue>),
      })
      .strict(),
  })
  .strict();

export const membershipEntrySchema = z
  .object({
    /** The member table: one row per membership. */
    members: refSchema,
    plans: membershipPlansSchema,
    member: membershipMemberSchema,
    periods: membershipPeriodsSchema,
    /** Where a member comes back to on the app's customer side, after paying or managing a card. */
    returnTo: returnToSchema,
  })
  .strict();
export type MembershipEntry = z.infer<typeof membershipEntrySchema>;

export const membershipsSchema = z.array(membershipEntrySchema).min(1).max(MEMBERSHIPS_MAX);

/**
 * The app's columns only the engine writes, by table: every mapped column of
 * the member row, and every mapped column of a period. A row of either table
 * is made and removed by the engine too; the app's other columns stay its own.
 */
export function membershipEngineColumns(entry: MembershipEntry): { members: readonly string[]; periods: readonly string[] } {
  const { member, periods } = entry;
  const members = [
    member.customer,
    member.payer,
    member.email,
    member.plan,
    member.nextPlan,
    member.status.column,
    member.paidThrough,
    member.renewsAt,
    member.trialEndsAt,
    member.startsAt,
    member.pausesAt,
    member.priceMovesAt,
    member.way,
    member.legal?.version,
    member.legal?.acceptedAt,
    member.legal?.earlyStart,
  ];
  const period = [periods.membership, periods.plan, periods.kind, periods.start, periods.end, periods.amount, periods.due, periods.state.column];
  const named = (list: readonly (string | null | undefined)[]) => [...new Set(list.filter((one): one is string => typeof one === 'string'))];
  return { members: named(members), periods: named(period) };
}

/** What the word's checks read of the rest of the manifest. */
export interface MembershipsManifest {
  memberships?: readonly MembershipEntry[] | undefined;
  requiredSchema: { tables: readonly { ref: string; states?: { column?: string } | undefined; columns: readonly (ColumnShape & { unique?: boolean | undefined })[] }[] };
  publicAccess?: readonly { table: string; writable?: readonly string[] | undefined; defaults?: Readonly<Record<string, unknown>> | undefined; guardians?: unknown }[] | undefined;
  payments?: { payables?: readonly SavedPayableEntry[] | undefined } | undefined;
}

type Kind = 'money' | 'count' | 'flag' | 'text' | 'choice' | 'day' | 'moment' | 'link';

/** The column types each kind is kept in. */
const KIND_TYPES: Readonly<Record<Kind, readonly string[]>> = {
  money: ['decimal', 'money'],
  count: ['int', 'bigint'],
  flag: ['bool'],
  text: ['text'],
  choice: ['enum', 'text'],
  day: ['date', 'timestamptz'],
  // The outbox keys a mail on a moment, never on a plain day.
  moment: ['timestamptz'],
  link: ['fk'],
};

const KIND_WORDS: Readonly<Record<Kind, string>> = {
  money: 'a money or decimal column',
  count: 'a whole-number column',
  flag: 'a yes-or-no column',
  text: 'a text column',
  choice: 'an enum or text column',
  day: 'a date or timestamptz column',
  moment: 'a timestamptz column',
  link: 'a link (fk)',
};

/** Everything in the `memberships` word the engine could not run, or that would let a write around it. */
export function membershipsIssues(m: MembershipsManifest, index: TableIndex): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const entries = m.memberships ?? [];
  const seen = new Set<string>();
  const strangers = (table: string): Set<string> =>
    new Set((m.publicAccess ?? []).filter((entry) => entry.table === table).flatMap((entry) => [...(entry.writable ?? []), ...Object.keys(entry.defaults ?? {})]));

  entries.forEach((entry, e) => {
    const at = (...rest: (string | number)[]) => ['memberships', e, ...rest];
    for (const [key, table] of [
      ['members', entry.members],
      ['plans', entry.plans.table],
      ['periods', entry.periods.table],
    ] as const) {
      const path = key === 'members' ? at('members') : at(key, 'table');
      if (index.table(table) === undefined) out.push({ path, message: `"${table}" is not a table of this app` });
      else if (seen.has(table)) out.push({ path, message: `"${table}" is a table of another membership already` });
      seen.add(table);
    }
    if (new Set([entry.members, entry.plans.table, entry.periods.table]).size < 3) out.push({ path: at(), message: 'the plans, the members and the periods are three tables' });

    const column = (table: string, ref: string | null | undefined, kind: Kind, ...path: (string | number)[]): ColumnShape | undefined => {
      if (ref === null || ref === undefined || index.table(table) === undefined) return undefined;
      const found = index.column(table, ref);
      if (found === undefined) {
        out.push({ path: at(...path), message: `"${table}" has no column "${ref}", which memberships read` });
        return undefined;
      }
      if (!KIND_TYPES[kind].includes(found.type)) out.push({ path: at(...path), message: `"${table}.${ref}" must be ${KIND_WORDS[kind]}` });
      return found;
    };
    const linkTo = (table: string, ref: string, target: string, ...path: (string | number)[]) => {
      const found = column(table, ref, 'link', ...path);
      if (found !== undefined && found.type === 'fk' && found.references !== target) out.push({ path: at(...path), message: `"${table}.${ref}" must link to "${target}"` });
    };
    const values = (table: string, ref: string, wanted: readonly [string, string][], ...path: (string | number)[]) => {
      const found = index.column(table, ref);
      if (found === undefined || found.type !== 'enum') return;
      for (const [name, value] of wanted) {
        if (!(found.enum ?? []).includes(value)) out.push({ path: at(...path, name), message: `"${value}" is not a value of "${table}.${ref}"` });
      }
    };

    // The plans.
    const plans = entry.plans;
    column(plans.table, plans.name, 'text', 'plans', 'name');
    column(plans.table, plans.amount, 'money', 'plans', 'amount');
    if ('column' in plans.currency) column(plans.table, plans.currency.column, 'text', 'plans', 'currency', 'column');
    if ('setting' in plans.currency) {
      const { table, column: ref } = plans.currency.setting;
      if (index.table(table) === undefined) out.push({ path: at('plans', 'currency', 'setting', 'table'), message: `"${table}" is not a table of this app` });
      else if (index.column(table, ref)?.type !== 'text') out.push({ path: at('plans', 'currency', 'setting', 'column'), message: `"${table}.${ref}" is not a text column, so it holds no currency code` });
    }
    column(plans.table, plans.period, 'choice', 'plans', 'period');
    values(plans.table, plans.period, MEMBER_PLAN_PERIODS.map((one) => [one, one]), 'plans', 'period');
    column(plans.table, plans.periodCount, 'count', 'plans', 'periodCount');
    column(plans.table, plans.trialDays, 'count', 'plans', 'trialDays');
    column(plans.table, plans.active, 'flag', 'plans', 'active');
    column(plans.table, plans.quantity, 'count', 'plans', 'quantity');
    column(plans.table, plans.joiningFee, 'money', 'plans', 'joiningFee');
    column(plans.table, plans.maxPeriods, 'count', 'plans', 'maxPeriods');
    column(plans.table, plans.minimumPeriods, 'count', 'plans', 'minimumPeriods');
    if (plans.content !== undefined) {
      column(plans.table, plans.content.column, 'choice', 'plans', 'content', 'column');
      values(plans.table, plans.content.column, plans.content.recorded.map((value, i) => [String(i), value]), 'plans', 'content', 'recorded');
      if (entry.member.legal === undefined) out.push({ path: at('plans', 'content'), message: 'a plan that sells recorded content keeps the member\'s consent to start at once: map "member.legal"' });
    }

    // The member row.
    const { member } = entry;
    const members = entry.members;
    const customer = column(members, member.customer, 'link', 'member', 'customer');
    if (customer !== undefined && customer.type === 'fk' && customer.references === undefined) out.push({ path: at('member', 'customer'), message: `"${members}.${member.customer}" must link to the app's customers` });
    const payer = column(members, member.payer, 'link', 'member', 'payer');
    if (payer !== undefined) {
      if (member.payer === member.customer) out.push({ path: at('member', 'payer'), message: 'the member and who pays are two columns' });
      if (payer.type === 'fk' && customer?.type === 'fk' && payer.references !== customer.references) out.push({ path: at('member', 'payer'), message: `"${members}.${member.payer!}" must link to "${customer.references ?? ''}", as the member does` });
      if (payer.nullable !== true) out.push({ path: at('member', 'payer'), message: `"${members}.${member.payer!}" is empty for a member who pays for themself: it must be nullable` });
      // Somebody else pays only through a guardian's own door: an app whose people have none could never fill it.
      if (!(m.publicAccess ?? []).some((one) => one.table === customer?.references && one.guardians !== undefined)) {
        out.push({ path: at('member', 'payer'), message: `a guardian pays for a child they follow: name "guardians" on the entry "${customer?.references ?? ''}" sign in through` });
      }
    }
    column(members, member.email, 'text', 'member', 'email');
    linkTo(members, member.plan, plans.table, 'member', 'plan');
    if (member.nextPlan !== null && member.nextPlan !== undefined) {
      linkTo(members, member.nextPlan, plans.table, 'member', 'nextPlan');
      const next = index.column(members, member.nextPlan);
      if (next !== undefined && next.nullable !== true) out.push({ path: at('member', 'nextPlan'), message: `"${members}.${member.nextPlan}" is empty while no change waits: it must be nullable` });
    }
    const status = column(members, member.status.column, 'choice', 'member', 'status', 'column');
    if (status !== undefined) {
      if (status.type !== 'enum') out.push({ path: at('member', 'status', 'column'), message: `"${members}.${member.status.column}" holds the membership's status: an enum column` });
      const named = Object.entries(member.status.values).filter((one): one is [string, string] => one[1] !== undefined);
      values(members, member.status.column, named, 'member', 'status', 'values');
      const mapped = named.map(([, value]) => value);
      if (new Set(mapped).size !== mapped.length) out.push({ path: at('member', 'status', 'values'), message: 'each status of a membership is a value of its own' });
      // The engine moves the status; a state machine of the app's would refuse its moves, or let a person make one.
      if (index.table(members) !== undefined && tableOf(m, members)?.states?.column === member.status.column) {
        out.push({ path: at('member', 'status', 'column'), message: `"${members}.${member.status.column}" is moved by the engine: the table's states may not hold it` });
      }
    }
    column(members, member.paidThrough, 'day', 'member', 'paidThrough');
    column(members, member.renewsAt, 'moment', 'member', 'renewsAt');
    column(members, member.trialEndsAt, 'moment', 'member', 'trialEndsAt');
    const starts = column(members, member.startsAt, 'moment', 'member', 'startsAt');
    if (starts !== undefined && starts.nullable !== true) out.push({ path: at('member', 'startsAt'), message: `"${members}.${member.startsAt!}" is empty for a membership that starts at once: it must be nullable` });
    if (member.startsAt !== undefined && member.startsAt === member.trialEndsAt) out.push({ path: at('member', 'startsAt'), message: 'the day a membership starts and the day its trial ends are two columns' });
    if (member.startsAt !== undefined && member.status.values.scheduled === undefined) {
      out.push({ path: at('member', 'status', 'values', 'scheduled'), message: 'a membership that starts later is "scheduled" until then: name its value of the status column' });
    }
    if (member.startsAt === undefined && member.status.values.scheduled !== undefined) {
      out.push({ path: at('member', 'startsAt'), message: 'a "scheduled" membership starts on a later day: name the column that holds it' });
    }
    if (member.startsAt !== undefined && member.legal === undefined) {
      out.push({ path: at('member', 'startsAt'), message: "a later start is for a member who did not ask to start at once: keep what they asked in \"member.legal\"" });
    }
    column(members, member.pausesAt, 'moment', 'member', 'pausesAt');
    column(members, member.priceMovesAt, 'moment', 'member', 'priceMovesAt');
    column(members, member.way, 'choice', 'member', 'way');
    values(members, member.way, [['provider', 'provider'], ['link', 'link'], ['trial', 'trial']], 'member', 'way');
    if (member.legal !== undefined) {
      column(members, member.legal.version, 'text', 'member', 'legal', 'version');
      column(members, member.legal.acceptedAt, 'moment', 'member', 'legal', 'acceptedAt');
      column(members, member.legal.earlyStart, 'flag', 'member', 'legal', 'earlyStart');
    }

    // The periods.
    const { periods } = entry;
    linkTo(periods.table, periods.membership, members, 'periods', 'membership');
    if (periods.plan !== undefined) linkTo(periods.table, periods.plan, plans.table, 'periods', 'plan');
    column(periods.table, periods.kind, 'choice', 'periods', 'kind');
    const kinds: [string, string][] = [
      ['period', 'period'],
      ['difference', 'difference'],
      ...(plans.joiningFee === null || plans.joiningFee === undefined ? [] : ([['fee', 'fee']] as [string, string][])),
      ...(periods.trials === true ? ([['trial', 'trial']] as [string, string][]) : []),
    ];
    values(periods.table, periods.kind, kinds, 'periods', 'kind');
    column(periods.table, periods.start, 'day', 'periods', 'start');
    column(periods.table, periods.end, 'day', 'periods', 'end');
    column(periods.table, periods.amount, 'money', 'periods', 'amount');
    column(periods.table, periods.due, 'money', 'periods', 'due');
    const state = column(periods.table, periods.state.column, 'choice', 'periods', 'state', 'column');
    if (state !== undefined) {
      if (state.type !== 'enum') out.push({ path: at('periods', 'state', 'column'), message: `"${periods.table}.${periods.state.column}" holds where a period stands: an enum column` });
      const wanted = MEMBER_PERIOD_STATES.map((one) => [one, periods.state[one]] as [string, string]);
      values(periods.table, periods.state.column, wanted, 'periods', 'state');
      if (new Set(wanted.map(([, value]) => value)).size !== wanted.length) out.push({ path: at('periods', 'state'), message: 'each state of a period is a value of its own' });
      if (tableOf(m, periods.table)?.states?.column === periods.state.column) {
        out.push({ path: at('periods', 'state', 'column'), message: `"${periods.table}.${periods.state.column}" is moved by the engine: the table's states may not hold it` });
      }
    }

    // No stranger writes what only the engine writes.
    const engine = membershipEngineColumns(entry);
    for (const [key, table, list] of [
      ['member', members, engine.members],
      ['periods', periods.table, engine.periods],
    ] as const) {
      const open = strangers(table);
      for (const ref of list) if (open.has(ref)) out.push({ path: at(key), message: `"${table}.${ref}" is written only by the engine, so no public entry may write it` });
    }

    // A period is paid through the app's own payable on the periods table, mapped as the periods are.
    out.push(...periodPayableIssues(m, entry, at));
  });
  return out;
}

function tableOf(m: MembershipsManifest, ref: string) {
  return m.requiredSchema.tables.find((table) => table.ref === ref);
}

/** The app's payable on the periods table: it must exist, and pay a period as the engine moves it. */
function periodPayableIssues(m: MembershipsManifest, entry: MembershipEntry, at: (...rest: (string | number)[]) => (string | number)[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const { periods } = entry;
  const payables = m.payments?.payables ?? [];
  const p = payables.findIndex((one) => one.table === periods.table);
  const payable = payables[p];
  if (payable === undefined) {
    out.push({ path: at('periods', 'table'), message: `"${periods.table}" is not one of this app's payable tables (payments.payables): a period is paid through it` });
    return out;
  }
  const here = (...rest: (string | number)[]) => ['payments', 'payables', p, ...rest];
  if (isShapePayable(payable)) {
    out.push({ path: here('shape'), message: `"${periods.table}" holds membership periods: its payable maps its columns, not a shape` });
    return out;
  }
  if (payable.amount.column !== periods.amount) out.push({ path: here('amount', 'column'), message: `a period's amount is "${periods.amount}", as memberships map it` });
  if (payable.due?.column !== periods.due) out.push({ path: here('due', 'column'), message: `a period's balance is "${periods.due}", as memberships map it` });
  if (JSON.stringify(payable.currency) !== JSON.stringify(entry.plans.currency)) out.push({ path: here('currency'), message: 'a period is paid in its plan\'s currency, taken from the same place' });
  const status = payable.status;
  if (status === undefined || status.column !== periods.state.column || status.paid !== periods.state.paid || status.refunded !== periods.state.refunded) {
    out.push({ path: here('status'), message: `a period's payment moves "${periods.state.column}" to "${periods.state.paid}" (and a refund to "${periods.state.refunded}"), as memberships map it` });
  } else if (status.from === undefined || status.from.length !== 1 || status.from[0] !== periods.state.due) {
    out.push({ path: here('status', 'from'), message: `a period is paid only from "${periods.state.due}"` });
  }
  const when = payable.payableWhen ?? [];
  if (!when.some((condition) => condition.column === periods.state.column && condition.eq === periods.state.due)) {
    out.push({ path: here('payableWhen'), message: `a period may be paid only while "${periods.state.column}" is "${periods.state.due}"` });
  }
  if (payable.payments.kind === 'table') {
    const reference = m.requiredSchema.tables.find((table) => table.ref === (payable.payments as { table: string }).table)?.columns.find((column) => column.ref === (payable.payments as { reference: string }).reference);
    if (reference !== undefined && reference.unique !== true) out.push({ path: here('payments', 'reference'), message: 'a period\'s payment reference is unique' });
  }
  return out;
}
