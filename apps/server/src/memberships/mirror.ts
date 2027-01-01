// SPDX-License-Identifier: MIT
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
 *
 * A TEST membership (a rehearsal's) is the rehearsing person's sample data:
 * its member row goes in the app's list of sample rows as it is made, each
 * period row after it in the same lists, so a test payment on a period is
 * written into the app like any sample row's, and "Remove sample data" takes
 * them all. A live membership's rows are never listed.
 */
import type { MembershipEntry } from '@adminium/manifest';
import type { Membership, MembershipPause, MembershipPeriod, MetaDb } from '@adminium/meta';

import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';

import { afterRecordWrite } from '../crud/after-record-write.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import type { WriteActor, WriteContext } from '../crud/write-context.js';
import { createWriteService, type RecordWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { listMadeRow, sampleListsNaming } from '../apps/sample-ledger.js';
import { pkOfRowKey, rowKeyOf, type PayableSources } from '../payments/payables.js';
import { localDate } from '../payments/record.js';
import type { MembershipChanges } from './changes.js';
import { sameStored } from './gate.js';
import { cappedByNotice, endsAtOf } from './states.js';

export interface MirrorDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table' | 'readRow' | 'connectionCurrency' | 'setting'>;
  writes?: RecordWriteService;
  /** For the audit row, the app's mail and its rules: a mirror write is announced like any write. */
  app?: FastifyInstance;
  /** Told when a membership ends or gets a pause booked. */
  changes?: Pick<MembershipChanges, 'tell'>;
}

export const MEMBERSHIPS_ACTOR = { kind: 'system', id: null, label: 'Memberships' } as const satisfies WriteActor;
const context = (): WriteContext => ({ origin: 'membership', hops: 0, actor: MEMBERSHIPS_ACTOR, request: null });

/** What the member row holds of the membership, by the word's columns. */
export function memberValues(entry: Pick<MembershipEntry, 'member'>, membership: Pick<Membership, 'status' | 'planKey' | 'nextPlanKey' | 'paidThrough' | 'renewsOn' | 'trialEndsAt' | 'way'> & Partial<Pick<Membership, 'pauseFrom' | 'priceMoveFrom' | 'startsAt' | 'cancelAtPeriodEnd' | 'endsOn' | 'noticeEnd' | 'endedAt' | 'withdrawal'>>, timeZone: string): Row {
  const member = entry.member;
  // The last day the member has it: a notice may end it before what is paid for does.
  const through = membership.paidThrough === null ? null : cappedByNotice(membership, membership.paidThrough);
  const out: Row = {
    // An app whose word names no later start has no value for one: it reads as the sign-up it still is.
    [member.status.column]: member.status.values[toWordStatus(membership.status)] ?? member.status.values.pending,
    [member.plan]: membership.planKey,
    [member.paidThrough]: through === null ? null : localDate(through - 1, timeZone),
  };
  if (member.nextPlan !== undefined && member.nextPlan !== null) out[member.nextPlan] = membership.nextPlanKey;
  out[member.renewsAt] = membership.renewsOn === null ? null : new Date(membership.renewsOn).toISOString();
  if (member.trialEndsAt !== undefined && member.trialEndsAt !== null) out[member.trialEndsAt] = membership.trialEndsAt === null ? null : new Date(membership.trialEndsAt).toISOString();
  const moment = (at: number | null | undefined) => (at == null ? null : new Date(at).toISOString());
  if (member.startsAt !== undefined) out[member.startsAt] = moment(membership.startsAt);
  if (member.endsAt !== undefined) out[member.endsAt] = moment(endsAtOf({ ...membership, endedAt: membership.endedAt ?? null }));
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
export function periodValues(entry: Pick<MembershipEntry, 'periods'>, period: Pick<MembershipPeriod, 'kind' | 'amount' | 'startsAt' | 'endsAt'>, memberKey: unknown, timeZone: string, planKey?: string | null): Row {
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
  // The plan it pays for, where the app keeps it: the member's own plan can move after the period is written.
  if (periods.plan !== undefined && planKey !== undefined && planKey !== null) out[periods.plan] = planKey;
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

const pkOf = (table: Found['table'], row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));

/** Warned of, never thrown: the membership's own move stands whether or not its row could be listed. */
const warned = (deps: MirrorDeps, message: string) => (error: unknown) => {
  deps.app?.log.warn({ err: error }, message);
};

/**
 * A test membership's new member row, entered in its app's list of sample
 * rows (the list made first when the app never had sample data) for the
 * person rehearsing: as every row of a rehearsal is (`payments/rehearsal.ts`).
 */
async function listTestMember(deps: MirrorDeps, at: Found, pk: Row, rehearsedBy: string): Promise<void> {
  if (deps.app === undefined || !deps.app.hasDecorator('rehearsalRows')) return;
  await deps.app.rehearsalRows.onCreate({ connectionId: at.target.connectionId, table: at.table, pk, userId: rehearsedBy, made: 'door' });
}

/** A test membership's new period row, in the lists its member row is in, and the rehearsing person's as that row is. */
async function listTestPeriod(deps: MirrorDeps, members: Found, memberPk: Row, at: Found, pk: Row): Promise<void> {
  const connectionId = at.target.connectionId;
  const lists = await sampleListsNaming(deps.meta, members.target.db, connectionId, members.table, memberPk);
  if (lists.length === 0) return;
  await listMadeRow(deps.meta, at.target, pk, lists, Date.now(), [{ table: members.table, pk: memberPk }]);
}

/** Brings the member row in step with the engine's record: `written` when it differed, `missing` when the row is gone. */
export async function mirrorMember(deps: MirrorDeps, entry: MembershipEntry, membership: Membership, how: { withdrawn?: boolean } = {}): Promise<'same' | 'written' | 'missing'> {
  // Every move of a membership comes through here: what ended or will pause is told, whatever becomes of the row. One not told now is told by the hourly run.
  await deps.changes?.tell(membership, how).catch(warned(deps, 'memberships: a change could not be told'));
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
 * the customer, who pays when somebody else does, the address they proved, the plan, the status, the way and
 * the legal consent they gave. Not announced to the app (no audit row of a
 * stranger's start, no mail, no rule): an app hears of a member when a
 * later move writes the row, so a sign-up abandoned at the payment page
 * mails nobody. A test membership's row is a sample row of `rehearsedBy`.
 */
export async function mirrorNewMember(
  deps: MirrorDeps,
  entry: MembershipEntry,
  membership: Pick<Membership, 'status' | 'planKey' | 'nextPlanKey' | 'paidThrough' | 'renewsOn' | 'trialEndsAt' | 'way' | 'connectionId' | 'customerKey' | 'legalVersion' | 'legalAcceptedAt' | 'earlyStart' | 'mode' | 'startsAt' | 'payerKey'>,
  email: string,
  rehearsedBy: string | null = null,
): Promise<string> {
  const at = await found(deps, membership.connectionId, entry.members);
  const { table, target } = at;
  const member = entry.member;
  const values: Row = { ...memberValues(entry, membership, target.timezone ?? 'UTC'), [member.customer]: membership.customerKey, [member.email]: email };
  if (member.payer !== undefined) values[member.payer] = membership.payerKey;
  if (member.legal !== undefined) {
    values[member.legal.version] = membership.legalVersion;
    values[member.legal.acceptedAt] = membership.legalAcceptedAt === null ? null : new Date(membership.legalAcceptedAt).toISOString();
    values[member.legal.earlyStart] = membership.earlyStart;
  }
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const row = await writes.create({ target, values: prepared(table, values), context: context(), announce: async () => {} });
  if (membership.mode === 'test' && rehearsedBy !== null) await listTestMember(deps, at, pkOf(table, row), rehearsedBy);
  return rowKeyOf(table, row);
}

/** Makes a period's row in the app's periods table and answers its key. A test membership's is listed with its member row before anything hears of it. */
export async function mirrorNewPeriod(deps: MirrorDeps, entry: MembershipEntry, membership: Membership, period: Pick<MembershipPeriod, 'kind' | 'amount' | 'startsAt' | 'endsAt'>, planKey: string = membership.planKey): Promise<string> {
  if (membership.memberKey === null) throw new Error('The membership has no member row yet.');
  const members = await found(deps, membership.connectionId, entry.members);
  const memberPk = pkOfRowKey(members.table, membership.memberKey);
  const memberKey = memberPk === null ? membership.memberKey : Object.values(memberPk)[0];
  const at = await found(deps, membership.connectionId, entry.periods.table);
  const { table, target } = at;
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const row = await writes.create({
    target,
    values: prepared(table, periodValues(entry, period, memberKey, target.timezone ?? 'UTC', planKey)),
    context: context(),
    announce: async (created) => {
      const pk = pkOf(table, created);
      if (membership.mode === 'test' && memberPk !== null) await listTestPeriod(deps, members, memberPk, at, pk).catch(warned(deps, 'memberships: a test period could not be entered as sample data'));
      await announced(deps, at, 'create', pk, null, created);
    },
  });
  return rowKeyOf(table, row);
}

type PauseRow = Pick<MembershipPause, 'fromAt' | 'untilAt' | 'fee' | 'state'>;

/** A pause as the app's row holds it: its first and last day, what it costs, and where it stands. */
export function pauseValues(pauses: NonNullable<MembershipEntry['pauses']>, pause: PauseRow, timeZone: string): Row {
  return {
    [pauses.from]: localDate(pause.fromAt, timeZone),
    [pauses.until]: localDate(Math.max(pause.fromAt, pause.untilAt - 1), timeZone),
    ...(pauses.fee === undefined ? {} : { [pauses.fee]: pause.fee ?? '0' }),
    [pauses.state.column]: pauses.state[pause.state],
  };
}

/** Makes a pause's row in the app's table and answers its key. */
export async function mirrorNewPause(deps: MirrorDeps, entry: MembershipEntry, membership: Membership, pause: PauseRow): Promise<string> {
  const pauses = entry.pauses;
  if (membership.memberKey === null || pauses === undefined) throw new Error('This app keeps no pauses.');
  const members = await found(deps, membership.connectionId, entry.members);
  const memberPk = pkOfRowKey(members.table, membership.memberKey);
  const at = await found(deps, membership.connectionId, pauses.table);
  const { table, target } = at;
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const row = await writes.create({
    target,
    values: prepared(table, { [pauses.membership]: memberPk === null ? membership.memberKey : Object.values(memberPk)[0], ...pauseValues(pauses, pause, target.timezone ?? 'UTC') }),
    context: context(),
    announce: async (created) => {
      const pk = pkOf(table, created);
      if (membership.mode === 'test' && memberPk !== null) await listTestPeriod(deps, members, memberPk, at, pk).catch(warned(deps, 'memberships: a test pause could not be entered as sample data'));
      await announced(deps, at, 'create', pk, null, created);
    },
  });
  return rowKeyOf(table, row);
}

/** Brings a pause's row to where the pause stands, its days with it. False when the row is gone. */
export async function mirrorPause(deps: MirrorDeps, entry: MembershipEntry, pause: PauseRow & Pick<MembershipPause, 'connectionId' | 'pauseKey'>, state: MembershipPause['state']): Promise<boolean> {
  if (entry.pauses === undefined || pause.pauseKey === null) return false;
  const at = await found(deps, pause.connectionId, entry.pauses.table);
  const { table, target } = at;
  const pk = pkOfRowKey(table, pause.pauseKey);
  const before = pk === null ? null : await deps.sources.readRow(pause.connectionId, entry.pauses.table, pause.pauseKey);
  if (pk === null || before === null) return false;
  const { [entry.pauses.fee ?? '']: _fee, ...values } = prepared(table, pauseValues(entry.pauses, { ...pause, state }, target.timezone ?? 'UTC'));
  if (Object.entries(values).every(([column, value]) => sameStored(value, before[column]))) return true;
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  await writes.update({ target, pk, values, before, context: context(), announce: async (outcome) => (outcome.count === 0 ? undefined : announced(deps, at, 'update', pk, outcome.before ?? before, outcome.after)) });
  return true;
}

/** Makes a serious-reason request's row in the app's table, or moves the one there, and answers its key. One made before under the same ref is taken up. */
export async function mirrorRequestRow(
  deps: MirrorDeps,
  entry: { members: string; requests: NonNullable<MembershipEntry['requests']> },
  membership: Membership,
  request: { ref: string; rowKey: string | null; state: 'open' | 'decided' },
): Promise<string> {
  const { requests } = entry;
  const at = await found(deps, membership.connectionId, requests.table);
  const { table, target } = at;
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const values = prepared(table, { [requests.state.column]: requests.state[request.state] });
  // The server stopped after the row was made and before its key was kept: the ref is unique, so it is found by it.
  const rowKey = request.rowKey ?? (await rowByRef(at, requests.ref, request.ref));
  if (rowKey !== null) {
    const pk = pkOfRowKey(table, rowKey);
    const before = pk === null ? null : await deps.sources.readRow(membership.connectionId, requests.table, rowKey);
    if (pk !== null && before !== null && !Object.entries(values).every(([column, value]) => sameStored(value, before[column]))) {
      await writes.update({ target, pk, values, before, context: context(), announce: async (outcome) => (outcome.count === 0 ? undefined : announced(deps, at, 'update', pk, outcome.before ?? before, outcome.after)) });
    }
    return rowKey;
  }
  const members = await found(deps, membership.connectionId, entry.members);
  const memberPk = pkOfRowKey(members.table, membership.memberKey!);
  const row = await writes.create({
    target,
    values: { ...prepared(table, { [requests.ref]: request.ref, [requests.membership]: memberPk === null ? membership.memberKey : Object.values(memberPk)[0] }), ...values },
    context: context(),
    announce: async (created) => {
      const pk = pkOf(table, created);
      if (membership.mode === 'test' && memberPk !== null) await listTestPeriod(deps, members, memberPk, at, pk).catch(warned(deps, 'memberships: a test request could not be entered as sample data'));
      await announced(deps, at, 'create', pk, null, created);
    },
  });
  return rowKeyOf(table, row);
}

async function rowByRef(at: Found, column: string, ref: string): Promise<string | null> {
  const db = at.target.db as unknown as Kysely<Record<string, Record<string, unknown>>> | undefined;
  if (db === undefined) return null;
  const row = await db.selectFrom(at.table.id).selectAll().where((eb) => eb(db.dynamic.ref(column), '=', ref as never)).executeTakeFirst();
  return row === undefined ? null : rowKeyOf(at.table, row as Row);
}

/**
 * Moves a period row's state (void, disputed, and back to paid from
 * disputed, to paid from due for a service's charge), as the engine moved
 * its period. A move to paid or refunded is otherwise the payment's own.
 * `from`: only while the row reads that state (a test payment never writes
 * a paid row outside the sample data, so its row is never marked disputed
 * either).
 */
export async function mirrorPeriodState(deps: MirrorDeps, entry: MembershipEntry, connectionId: string, periodKey: string, state: 'disputed' | 'void' | 'due' | 'paid', from?: 'paid' | 'disputed' | 'due'): Promise<boolean> {
  const moved = await movePeriodRow(deps, entry, connectionId, periodKey, state, from);
  return moved === 'written' || moved === 'same';
}

/** {@link mirrorPeriodState}, saying whether the row had to be written. */
export async function movePeriodRow(deps: MirrorDeps, entry: MembershipEntry, connectionId: string, periodKey: string, state: 'disputed' | 'void' | 'due' | 'paid', from?: 'paid' | 'disputed' | 'due'): Promise<'same' | 'written' | 'missing' | 'other'> {
  const at = await found(deps, connectionId, entry.periods.table);
  const { table, target } = at;
  const pk = pkOfRowKey(table, periodKey);
  if (pk === null) return 'missing';
  const before = await deps.sources.readRow(connectionId, entry.periods.table, periodKey);
  if (before === null) return 'missing';
  const value = entry.periods.state[state];
  const now = String(before[entry.periods.state.column] ?? '');
  if (now === value) return 'same';
  if (from !== undefined && now !== entry.periods.state[from]) return 'other';
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  await writes.update({ target, pk, values: prepared(table, { [entry.periods.state.column]: value }), before, context: context(), announce: async (outcome) => (outcome.count === 0 ? undefined : announced(deps, at, 'update', pk, outcome.before ?? before, outcome.after)) });
  return 'written';
}
