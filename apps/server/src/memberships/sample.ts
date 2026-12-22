// SPDX-License-Identifier: MIT
/**
 * Sample rows removed: a test membership whose member row went with them is
 * ended here too, at its service and in meta, so it holds no slot and points
 * at no row. A live membership is never touched: only test memberships are
 * written as sample rows. Sample rows added: with `sampleData.memberships`,
 * the sample's member rows are recorded as test memberships (LA28).
 *
 * In the currency the app sells its plans in, as its sign-up reads it: most
 * apps keep it in their own settings row, which the sample brings. An app
 * that sells in the database's own currency has none until somebody sets it:
 * its members wait, and are recorded then ({@link recordWaitingSampleMembers}).
 */
import type { Manifest, MembershipEntry } from '@adminium/manifest';
import { connectionTenantConfig, MEMBERSHIP_PERIOD_KINDS, membershipsRepo, type MembershipPeriodKind, type MembershipPeriodState, type MembershipStatus } from '@adminium/meta';

import { wallTimeToInstant } from '../crud/venue-time.js';
import { asDb, sampleKeysOf } from '../apps/sample-ledger.js';
import type { ActionDeps } from './actions.js';
import { planCurrency, planOf, type CurrencySources } from './plans.js';
import { entryOf } from './settle.js';
import { cancelNow } from './staff.js';

/** The removed rows, as sample data names them: a table by its id and key columns, a row by its key. */
export type RemovedRows = readonly { table: { id: string; primaryKey: readonly string[] }; pk: Record<string, unknown> }[];

/** Ends each test membership of a removed member row. Answers how many it ended. */
export async function endRemovedTestMembers(deps: ActionDeps, connectionId: string, rows: RemovedRows): Promise<number> {
  const repo = membershipsRepo(deps.meta);
  const settings = await repo.settingsOfConnection(connectionId);
  if (settings.length === 0) return 0;
  let ended = 0;
  for (const { table, pk } of rows) {
    if (table.primaryKey.length !== 1) continue;
    const kept = settings.find((one) => one.membersTable === table.id);
    if (kept === undefined) continue;
    const entry = await entryOf(kept);
    if (entry === null) continue;
    const memberKey = String(pk[table.primaryKey[0]!]);
    for (const membership of await repo.forMember({ connectionId, appKey: kept.appKey, membersTable: kept.membersTable }, memberKey)) {
      if (membership.mode !== 'test' || membership.status === 'ended') continue;
      // Nothing is refunded: test money only, and the row it would be written to is gone.
      const answer = await cancelNow({ ...deps, refund: async () => false }, entry, membership, null);
      if (answer.ok) ended += 1;
    }
  }
  return ended;
}

/** An added row, as sample data names it: its table and its key. */
export type AddedRows = readonly { table: { id: string; primaryKey: readonly string[] }; key: Record<string, unknown> }[];

/** The engine's status a member row's status value names, by the word's map; null for one it does not name. */
function statusOf(entry: MembershipEntry, value: unknown): MembershipStatus | null {
  const found = (Object.entries(entry.member.status.values) as [string, string][]).find(([, mapped]) => mapped === value)?.[0];
  if (found === undefined) return null;
  return found === 'pastDue' ? 'past_due' : (found as MembershipStatus);
}

/** A period row's state, by the word's map; null for one it does not name. */
function periodStateOf(entry: MembershipEntry, value: unknown): MembershipPeriodState | null {
  const { column: _column, ...states } = entry.periods.state;
  const found = (Object.entries(states) as [string, string][]).find(([, mapped]) => mapped === value)?.[0];
  return found === undefined ? null : (found as MembershipPeriodState);
}

const dayText = (value: unknown): string | null => {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
};
const momentOf = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const at = value instanceof Date ? value.getTime() : new Date(String(value).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(value)) ? '' : 'Z')).getTime();
  return Number.isNaN(at) ? null : at;
};
/** An amount as a database keeps it (SQLite: `30`), in the decimals of the plan's own amount (`30.00`). */
const inDecimalsOf = (value: unknown, like: string): string => {
  const scale = (like.split('.')[1] ?? '').length;
  const number = Number(value ?? like);
  return Number.isFinite(number) ? number.toFixed(scale) : like;
};
/** The start of a day on the venue's calendar, or of the day after it. */
const dayStart = (day: string, zone: string, after = false): number | null => {
  const next = after ? new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : day;
  return wallTimeToInstant(`${next} 00:00`, zone)?.getTime() ?? null;
};

/**
 * When a sample member joined, as the row tells it: the moment its terms were
 * accepted, else its start, else the first day of its first period. The 14
 * days to withdraw and a minimum term are counted from here: taken as the day
 * the sample was added, somebody who joined in April could still withdraw. A
 * sign-up still open was made now, and no row joined later than now.
 */
function joinedAt(entry: MembershipEntry, row: Record<string, unknown>, status: MembershipStatus, periods: readonly { line: Record<string, unknown> }[], zone: string, now: number): number {
  if (status === 'pending') return now;
  const { legal, startsAt } = entry.member;
  const first = periods.map(({ line }) => dayText(line[entry.periods.start])).filter((day) => day !== null).sort()[0];
  const told = (legal === undefined ? null : momentOf(row[legal.acceptedAt])) ?? (startsAt === undefined ? null : momentOf(row[startsAt])) ?? (first === undefined ? null : dayStart(first, zone));
  return told === null ? now : Math.min(told, now);
}

/** Let what else waits for this thread run between two rows. */
const giveWay = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

export type SampleMemberDeps = ActionDeps & {
  sources: ActionDeps['sources'] & CurrencySources;
  warn?: ((fields: Record<string, unknown>, message: string) => void) | undefined;
};

/**
 * A sample's member rows recorded as Adminium's own memberships (plan 92 LA28, `sampleData.memberships`): each member
 * row the sample added becomes a test membership (paid by link: a sample has no card), as its row reads — its
 * customer, plan, status, paid-through day, renewal and trial — with the sample's period rows that name it as its
 * periods. Removed with the sample, as any test membership of a removed member row is (`endRemovedTestMembers`). A
 * row the engine cannot read (no plan, a status the map does not name, a customer already a member) is told and left.
 * Answers how many it recorded.
 */
export async function recordSampleMembers(
  deps: SampleMemberDeps,
  connectionId: string,
  manifest: Manifest,
  rows: AddedRows,
): Promise<number> {
  if (manifest.kind !== 'app' || manifest.sampleData?.memberships !== true) return 0;
  const repo = membershipsRepo(deps.meta);
  const settings = (await repo.settingsOfConnection(connectionId)).filter((one) => one.appKey === manifest.key);
  const zone = (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC';
  let recorded = 0;
  for (const kept of settings) {
    const entry = await entryOf(kept);
    if (entry === null) continue;
    const name = { connectionId, appKey: kept.appKey, membersTable: kept.membersTable };
    const memberRows = rows.filter((one) => one.table.id === kept.membersTable && one.table.primaryKey.length === 1);
    if (memberRows.length === 0) continue;
    const currency = await planCurrency(entry, connectionId, deps.sources);
    if (currency === null && !('column' in entry.plans.currency)) {
      deps.warn?.({ connectionId, table: kept.membersTable, rows: memberRows.length }, 'memberships: the sample members wait to be recorded: no currency is set');
      continue;
    }
    const periodRows = rows.filter((one) => one.table.primaryKey.length === 1 && (one.table.id === entry.periods.table || one.table.id.endsWith(`.${entry.periods.table}`)));
    /** Each period row read once, by the member row it names: read again for every member, a sample of a hundred and thirty members took minutes. */
    const periodsOf = new Map<string, { periodKey: string; line: Record<string, unknown> }[]>();
    for (const period of periodRows) {
      const periodKey = String(period.key[period.table.primaryKey[0]!]);
      const line = await deps.sources.readRow(connectionId, entry.periods.table, periodKey);
      if (line === null) continue;
      const of = String(line[entry.periods.membership]);
      periodsOf.set(of, [...(periodsOf.get(of) ?? []), { periodKey, line }]);
      await giveWay();
    }
    for (const added of memberRows) {
      await giveWay();
      const memberKey = String(added.key[added.table.primaryKey[0]!]);
      const row = await deps.sources.readRow(connectionId, entry.members, memberKey);
      const told = (why: string) => deps.warn?.({ connectionId, table: kept.membersTable, row: memberKey }, `memberships: a sample member row is not recorded: ${why}`);
      if (row === null) continue;
      const member = entry.member;
      const status = statusOf(entry, row[member.status.column]);
      const planKey = row[member.plan] === null || row[member.plan] === undefined ? null : String(row[member.plan]);
      const customerKey = row[member.customer] === null || row[member.customer] === undefined ? null : String(row[member.customer]);
      if (status === null || planKey === null || customerKey === null) {
        told('its status, plan or customer does not read');
        continue;
      }
      const planRow = await deps.sources.readRow(connectionId, entry.plans.table, planKey);
      const plan = planRow === null ? null : planOf(entry, planKey, planRow, currency);
      if (plan === null) {
        told('its plan does not read whole');
        continue;
      }
      const joined = joinedAt(entry, row, status, periodsOf.get(memberKey) ?? [], zone, Date.now());
      const started = await repo.start({
        ...name,
        customerKey,
        payerKey: member.payer === undefined || row[member.payer] == null || String(row[member.payer]) === customerKey ? null : String(row[member.payer]),
        memberKey,
        way: row[member.way] === 'trial' ? 'trial' : 'link',
        provider: null,
        mode: 'test',
        planKey,
        priceAmount: plan.amount,
        currency: plan.currency,
        quantity: 1,
        status,
        trialEndsAt: member.trialEndsAt == null ? null : momentOf(row[member.trialEndsAt]),
        startsAt: member.startsAt === undefined ? null : momentOf(row[member.startsAt]),
        ...(member.legal === undefined
          ? {}
          : { legalVersion: row[member.legal.version] == null ? null : String(row[member.legal.version]), legalAcceptedAt: momentOf(row[member.legal.acceptedAt]), earlyStart: row[member.legal.earlyStart] === true || row[member.legal.earlyStart] === 1 }),
      }, joined);
      if (!started.ok) {
        told('the customer holds a membership there already');
        continue;
      }
      const paid = dayText(row[member.paidThrough]);
      const moved = await repo.move(started.membership.id, started.membership.version, { paidThrough: paid === null ? null : dayStart(paid, zone, true), renewsOn: momentOf(row[member.renewsAt]) });
      if (moved === null) continue;
      for (const { periodKey, line } of periodsOf.get(memberKey) ?? []) {
        const state = periodStateOf(entry, line[entry.periods.state.column]);
        const start = dayText(line[entry.periods.start]);
        const end = dayText(line[entry.periods.end]);
        const kind = (MEMBERSHIP_PERIOD_KINDS as readonly string[]).includes(String(line[entry.periods.kind])) ? (String(line[entry.periods.kind]) as MembershipPeriodKind) : null;
        const startsAt = start === null ? null : dayStart(start, zone);
        const endsAt = end === null ? null : dayStart(end, zone, true);
        if (state === null || kind === null || startsAt === null || endsAt === null) {
          told(`its period ${periodKey} does not read whole`);
          continue;
        }
        await repo.addPeriod({ membershipId: moved.id, kind, attemptId: null, providerRef: null, periodKey, amount: inDecimalsOf(line[entry.periods.amount], plan.amount), currency: plan.currency, startsAt, endsAt, state });
      }
      recorded += 1;
    }
  }
  return recorded;
}

/**
 * The sample members of a database that Adminium holds no membership for yet,
 * recorded now: they were added before the app had a currency to sell in, or
 * by an Adminium that looked for it in the wrong place. A row is a sample's
 * by the app's own list alone, and one that was ever recorded (ended since,
 * too) is left as it is. Safe to run again. Answers how many it recorded.
 */
export async function recordWaitingSampleMembers(
  deps: SampleMemberDeps & { manifestOf: (appKey: string, connectionId: string) => Promise<Manifest | null> },
  connectionId: string,
): Promise<number> {
  const repo = membershipsRepo(deps.meta);
  let recorded = 0;
  for (const appKey of new Set((await repo.settingsOfConnection(connectionId)).map((one) => one.appKey))) {
    const manifest = await deps.manifestOf(appKey, connectionId);
    if (manifest === null || manifest.kind !== 'app' || manifest.sampleData?.memberships !== true) continue;
    const rows: AddedRows[number][] = [];
    for (const kept of await repo.settingsOfApp(connectionId, appKey)) {
      const entry = await entryOf(kept);
      if (entry === null) continue;
      const listed = async (tableName: string): Promise<AddedRows[number][]> => {
        const found = await deps.sources.table(connectionId, tableName);
        if (found === null || found.table.primaryKey.length !== 1) return [];
        const keys = await sampleKeysOf(deps.meta, asDb(found.target.db), connectionId, found.table);
        return [...keys].map((key) => ({ table: found.table, key: JSON.parse(key) as Record<string, unknown> }));
      };
      const members = await listed(kept.membersTable);
      const keyOf = (row: AddedRows[number]): string => String(row.key[row.table.primaryKey[0]!]);
      const known = await repo.forMembers({ connectionId, appKey, membersTable: kept.membersTable }, members.map(keyOf));
      const waiting = members.filter((row) => !known.has(keyOf(row)));
      if (waiting.length > 0) rows.push(...waiting, ...(await listed(entry.periods.table)));
    }
    if (rows.length > 0) recorded += await recordSampleMembers(deps, connectionId, manifest, rows);
  }
  return recorded;
}
