// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE APP'S MIRROR OF A MEMBERSHIP. The engine's record (`adminium_memberships`
 * and its periods) is the truth the gate reads; the app's member row and its
 * period rows mirror it for the app's own screens, emails and rules. Every
 * write here goes through the write service with origin `membership`, the
 * one origin the door lets change those columns, so it is announced like any
 * write: the app's mail and live screens hear of it.
 *
 * What a row holds is written in the column's own shape: a status through
 * the word's values, a day (`paid through`, a period's start and end) on the
 * business's own calendar, a moment as an instant. A column the app's word
 * does not map is never written.
 */
import type { MembershipEntry } from '@adminium/manifest';
import type { Membership, MembershipPeriod, MetaDb } from '@adminium/meta';

import type { FastifyInstance } from 'fastify';

import { afterRecordWrite } from '../crud/after-record-write.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import type { WriteActor, WriteContext } from '../crud/write-context.js';
import { createWriteService, type RecordWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { pkOfRowKey, rowKeyOf, type PayableSources } from '../payments/payables.js';
import { localDate } from '../payments/record.js';
import { sameStored } from './gate.js';

export interface MirrorDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table' | 'readRow'>;
  writes?: RecordWriteService;
  /** For the audit row, the app's mail and its rules: a mirror write is announced like any write. */
  app?: FastifyInstance;
}

export const MEMBERSHIPS_ACTOR = { kind: 'system', id: null, label: 'Memberships' } as const satisfies WriteActor;
const context = (): WriteContext => ({ origin: 'membership', hops: 0, actor: MEMBERSHIPS_ACTOR, request: null });

/** What the member row holds of the membership, by the word's columns. */
export function memberValues(entry: Pick<MembershipEntry, 'member'>, membership: Pick<Membership, 'status' | 'planKey' | 'nextPlanKey' | 'paidThrough' | 'renewsOn' | 'trialEndsAt' | 'way'> & Partial<Pick<Membership, 'pauseFrom' | 'priceMoveFrom'>>, timeZone: string): Row {
  const member = entry.member;
  const out: Row = {
    [member.status.column]: member.status.values[toWordStatus(membership.status)],
    [member.plan]: membership.planKey,
    [member.paidThrough]: membership.paidThrough === null ? null : localDate(membership.paidThrough - 1, timeZone),
  };
  if (member.nextPlan !== undefined && member.nextPlan !== null) out[member.nextPlan] = membership.nextPlanKey;
  out[member.renewsAt] = membership.renewsOn === null ? null : new Date(membership.renewsOn).toISOString();
  if (member.trialEndsAt !== undefined && member.trialEndsAt !== null) out[member.trialEndsAt] = membership.trialEndsAt === null ? null : new Date(membership.trialEndsAt).toISOString();
  const moment = (at: number | null | undefined) => (at == null ? null : new Date(at).toISOString());
  if (member.pausesAt != null) out[member.pausesAt] = moment(membership.pauseFrom);
  if (member.priceMovesAt != null) out[member.priceMovesAt] = moment(membership.priceMoveFrom);
  out[member.way] = membership.way;
  return out;
}

/** The engine's status by the word's name for it. */
function toWordStatus(status: Membership['status']): keyof MembershipEntry['member']['status']['values'] {
  switch (status) {
    case 'past_due':
      return 'pastDue';
    default:
      return status;
  }
}

/** A period row as the app holds it: what it pays for, and what is due on it. */
export function periodValues(entry: Pick<MembershipEntry, 'periods'>, period: Pick<MembershipPeriod, 'kind' | 'amount' | 'startsAt' | 'endsAt'>, memberKey: unknown, timeZone: string): Row {
  const periods = entry.periods;
  const out: Row = {
    [periods.membership]: memberKey,
    [periods.start]: localDate(period.startsAt, timeZone),
    // A period runs to its end, which is the next one's start: its last day is the day before.
    [periods.end]: localDate(Math.max(period.startsAt, period.endsAt - 1), timeZone),
    [periods.amount]: period.amount,
    [periods.due]: period.amount,
    [periods.state.column]: periods.state.due,
    [periods.kind]: period.kind,
  };
  return out;
}

type Found = NonNullable<Awaited<ReturnType<MirrorDeps['sources']['table']>>>;

/** Told as every door tells a write: the audit, the app's mail, live screens, rules. */
async function announced(deps: MirrorDeps, at: Found, action: 'create' | 'update', pk: Row, before: Row | null, after: Row | null): Promise<void> {
  if (deps.app === undefined || after === null) return;
  await afterRecordWrite(deps.app, {
    request: null,
    actor: MEMBERSHIPS_ACTOR,
    meta: deps.meta,
    connectionId: at.target.connectionId,
    table: at.table,
    action,
    entity: { connectionId: at.target.connectionId, table: at.table.id, pk, label: pkLabel(at.table, pk) },
    before,
    after,
    // To the rules, a membership's write is the server's own, as a scheduled one is (shipping's labels say the same).
    origin: 'schedule',
  });
}

async function found(deps: MirrorDeps, connectionId: string, tableName: string) {
  const table = await deps.sources.table(connectionId, tableName);
  if (table === null) throw new Error(`The table ${tableName} is not on its database any more.`);
  return table;
}

function prepared(table: Awaited<ReturnType<typeof found>>['table'], values: Row): Row {
  const out: Row = {};
  for (const [column, value] of Object.entries(values)) {
    const resolved = table.columns.get(column);
    if (resolved !== undefined) out[column] = value === null ? null : normalizeWriteValue(resolved, value);
  }
  return out;
}

/** Brings the member row in step with the engine's record: `written` when it differed, `missing` when the row is gone. */
export async function mirrorMember(deps: MirrorDeps, entry: MembershipEntry, membership: Membership): Promise<'same' | 'written' | 'missing'> {
  if (membership.memberKey === null) return 'missing';
  const at = await found(deps, membership.connectionId, entry.members);
  const { table, target } = at;
  const pk = pkOfRowKey(table, membership.memberKey);
  if (pk === null) return 'missing';
  const before = await deps.sources.readRow(membership.connectionId, entry.members, membership.memberKey);
  if (before === null) return 'missing';
  const values = prepared(table, memberValues(entry, membership, target.timezone ?? 'UTC'));
  // Nothing changed: no write, no announcement.
  if (Object.entries(values).every(([column, value]) => sameStored(value, before[column]))) return 'same';
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  await writes.update({ target, pk, values, before, context: context(), announce: async (outcome) => (outcome.count === 0 ? undefined : announced(deps, at, 'update', pk, outcome.before ?? before, outcome.after)) });
  return 'written';
}

/** Empties a forgotten member's address on their row, once the membership has ended. False when there was none. */
export async function mirrorForget(deps: MirrorDeps, entry: MembershipEntry, membership: Membership): Promise<boolean> {
  if (membership.memberKey === null) return false;
  const at = await found(deps, membership.connectionId, entry.members);
  const { table, target } = at;
  const pk = pkOfRowKey(table, membership.memberKey);
  if (pk === null) return false;
  const before = await deps.sources.readRow(membership.connectionId, entry.members, membership.memberKey);
  if (before === null || before[entry.member.email] === null || before[entry.member.email] === '') return false;
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  await writes.update({ target, pk, values: prepared(table, { [entry.member.email]: null }), before, context: context(), announce: async (outcome) => (outcome.count === 0 ? undefined : announced(deps, at, 'update', pk, outcome.before ?? before, outcome.after)) });
  return true;
}

/**
 * Makes the member row of a membership being started and answers its key:
 * the customer, the address they proved, the plan, the status, the way and
 * the legal consent they gave. Not announced to the app (no audit row of a
 * stranger's start, no mail, no rule): an app hears of a member when a
 * later move writes the row, so a sign-up abandoned at the payment page
 * mails nobody.
 */
export async function mirrorNewMember(
  deps: MirrorDeps,
  entry: MembershipEntry,
  membership: Pick<Membership, 'status' | 'planKey' | 'nextPlanKey' | 'paidThrough' | 'renewsOn' | 'trialEndsAt' | 'way' | 'connectionId' | 'customerKey' | 'legalVersion' | 'legalAcceptedAt' | 'earlyStart'>,
  email: string,
): Promise<string> {
  const at = await found(deps, membership.connectionId, entry.members);
  const { table, target } = at;
  const member = entry.member;
  const values: Row = { ...memberValues(entry, membership, target.timezone ?? 'UTC'), [member.customer]: membership.customerKey, [member.email]: email };
  if (member.legal !== undefined) {
    values[member.legal.version] = membership.legalVersion;
    values[member.legal.acceptedAt] = membership.legalAcceptedAt === null ? null : new Date(membership.legalAcceptedAt).toISOString();
    values[member.legal.earlyStart] = membership.earlyStart;
  }
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const row = await writes.create({ target, values: prepared(table, values), context: context(), announce: async () => {} });
  return rowKeyOf(table, row);
}

/** Makes a period's row in the app's periods table and answers its key. */
export async function mirrorNewPeriod(deps: MirrorDeps, entry: MembershipEntry, membership: Membership, period: Pick<MembershipPeriod, 'kind' | 'amount' | 'startsAt' | 'endsAt'>): Promise<string> {
  if (membership.memberKey === null) throw new Error('The membership has no member row yet.');
  const members = await found(deps, membership.connectionId, entry.members);
  const memberPk = pkOfRowKey(members.table, membership.memberKey);
  const memberKey = memberPk === null ? membership.memberKey : Object.values(memberPk)[0];
  const at = await found(deps, membership.connectionId, entry.periods.table);
  const { table, target } = at;
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const row = await writes.create({
    target,
    values: prepared(table, periodValues(entry, period, memberKey, target.timezone ?? 'UTC')),
    context: context(),
    announce: async (created) => announced(deps, at, 'create', Object.fromEntries(table.primaryKey.map((column) => [column, created[column]])), null, created),
  });
  return rowKeyOf(table, row);
}

/**
 * Moves a period row's state (void, disputed, and back to paid from
 * disputed), as the engine moved its period. A move to paid or refunded is
 * otherwise the payment's own. `from`: only while the row reads that state
 * (a test payment never writes a paid row outside the sample data, so its
 * row is never marked disputed either).
 */
export async function mirrorPeriodState(deps: MirrorDeps, entry: MembershipEntry, connectionId: string, periodKey: string, state: 'disputed' | 'void' | 'due' | 'paid', from?: 'paid' | 'disputed'): Promise<boolean> {
  const at = await found(deps, connectionId, entry.periods.table);
  const { table, target } = at;
  const pk = pkOfRowKey(table, periodKey);
  if (pk === null) return false;
  const before = await deps.sources.readRow(connectionId, entry.periods.table, periodKey);
  if (before === null) return false;
  const value = entry.periods.state[state];
  const now = String(before[entry.periods.state.column] ?? '');
  if (now === value) return true;
  if (from !== undefined && now !== entry.periods.state[from]) return false;
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  await writes.update({ target, pk, values: prepared(table, { [entry.periods.state.column]: value }), before, context: context(), announce: async (outcome) => (outcome.count === 0 ? undefined : announced(deps, at, 'update', pk, outcome.before ?? before, outcome.after)) });
  return true;
}
