// SPDX-License-Identifier: AGPL-3.0-only
/**
 * RECORDS RUNNING OUT, TOLD AS A NUMBER (`table.expiryNotice`). No rule may
 * name a read-logged table, so this job is the one way its holders hear that
 * its rows run out. Once an hour the schedule enqueues one job per connection
 * with such a table; each run does the table's morning when the install's
 * clock reads 06:xx:
 *
 *  1. who would be told: the active holders of the app's roles that hold a
 *     read of this table by its own name (a wildcard never reaches a named
 *     table), each by their own row of the app's people (`staffAccounts`).
 *     Nobody to tell: nothing is read.
 *  2. the count: the rows whose `column` falls between today and `days` from
 *     today on the install's calendar, sample rows left out, and the first of
 *     those dates. None: nothing is written.
 *  3. once: the same count and first date are told to each person once (the
 *     outbox's repeat key). Everybody told already: nothing is written.
 *  4. the read log, as Adminium, AWAITED: "counted N rows for an expiry
 *     notice". A log that cannot be written sends nothing (fail closed).
 *  5. one message of the outbox kind `records-expiring` to each person not yet
 *     told: about their own row, holding the count and the first date and no
 *     row, name, title or kind of the table.
 *
 * A second run the same morning, or a clock put back, writes nothing new. A
 * table that fails is counted and stops no other.
 */
import { z } from 'zod';

import { RECORDS_EXPIRING_KIND, type OutboxProducer } from '@adminium/manifest';
import { appTablesRepo, connectionTenantConfig, manifestsRepo, permissionsRepo, readLogRepo, rolesRepo, SYSTEM_ACTOR_LABEL, usersRepo, type EnqueueJobInput, type MetaDb, type ReadLogOpen } from '@adminium/meta';
import type { Kysely } from 'kysely';

import { sampleKeyOf, sampleKeysOf } from '../apps/sample-data.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { SnapshotView, ResolvedTable } from '../crud/identifiers.js';
import { readDay } from '../crud/moments.js';
import type { JobRegistry } from '../jobs/registry.js';
import type { OutboxProducers } from '../outbox/producers.js';
import { repeatKeyOf } from '../outbox/repeat-key.js';

export const RECORDS_EXPIRING_JOB = 'records.expiring';
export const RECORDS_EXPIRING_SCHEDULE = 'records-expiring';
export const RECORDS_EXPIRING_CRON = '0 * * * *';
/** Who the read log says counted: Adminium itself. */
export const READ_LOG_SYSTEM_ACTOR = 'system';
/** The read log's row for a count: what was done and how many, never a row's key. */
export const expiryCountKey = (count: number): string => `expiry-notice:${String(count)}`;

/** The value a notice is told once per: the count and the first date. A column of no table. */
const TOLD = '\u0000records-expiring';

const DAY_MS = 86_400_000;
/** The hour of the install's clock the count is made in: the leave morning's (`leave/daily.ts`). */
export const RECORDS_EXPIRING_HOUR = 6;

type Row = Record<string, unknown>;

export interface RecordsExpiringDeps {
  meta: MetaDb;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  data(connectionId: string): Promise<{ db: Kysely<SourceDatabase> }>;
  connectionIds(): Promise<string[]>;
  outbox: Pick<OutboxProducers, 'live' | 'queueKind'>;
  clock(): number;
  /** Writes the count to the read log; left out, the store's own. A throw sends nothing. */
  readLog?: ((opens: readonly ReadLogOpen[], at: number) => Promise<unknown>) | undefined;
  log: { warn(fields: object, message: string): void };
}

export interface RecordsExpiringTally {
  /** Tables whose morning it was. */
  tables: number;
  /** Counts written to the read log. */
  counted: number;
  /** Messages queued. */
  told: number;
  failed: number;
}

/** The judge at install: the column is the table's own. */
export function expiryNoticeRuleIssue(value: Record<string, unknown>, table: { name: string; columns: readonly { name: string }[] }): string | null {
  const column = value['column'];
  if (typeof column !== 'string' || !table.columns.some((one) => one.name === column)) return `"${table.name}" has no column "${String(column)}".`;
  return null;
}

/** The tables of a connection whose holders are told of rows running out: read-logged ones only. */
function noticeTablesOf(view: SnapshotView): { id: string; column: string; days: number }[] {
  return view.model.tables.flatMap((table) => (table.expiryNotice === undefined || table.readLog === undefined ? [] : [{ id: table.id, column: table.expiryNotice.column, days: table.expiryNotice.days }]));
}

/** One connection's job for this hour: a second for the same hour is the first. */
export const recordsExpiringJob = (connectionId: string, at: number): EnqueueJobInput => ({
  kind: RECORDS_EXPIRING_JOB,
  payload: { connectionId },
  dedupeKey: `records-expiring:${connectionId}:${new Date(at).toISOString().slice(0, 13)}`,
  maxAttempts: 3,
});

/** The schedule's tick: one job for each connection with such a table. A connection that cannot be read is skipped. */
export async function enqueueRecordsExpiring(deps: Pick<RecordsExpiringDeps, 'connectionIds' | 'viewFor' | 'log'>, enqueue: (input: EnqueueJobInput) => Promise<unknown>, at: number): Promise<number> {
  let made = 0;
  for (const connectionId of await deps.connectionIds()) {
    try {
      const view = await deps.viewFor(connectionId);
      if (view === null || noticeTablesOf(view).length === 0) continue;
      await enqueue(recordsExpiringJob(connectionId, at));
      made += 1;
    } catch (error) {
      deps.log.warn({ err: error, connectionId }, 'records expiring: the job could not be queued for this connection');
    }
  }
  return made;
}

/** The hour a clock in this zone reads at this moment, 0 to 23. */
const hourIn = (instant: number, timeZone: string): number => Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(instant))) % 24;

/** The app whose table this is, while it is the app's: its roles and its outbox are its own. */
async function appKeyOf(meta: MetaDb, connectionId: string, tableId: string): Promise<string | null> {
  const name = tableId.slice(tableId.lastIndexOf('.') + 1);
  const records = await appTablesRepo(meta).forConnection(connectionId);
  return records.find((record) => record.role === 'app' && record.state !== 'dropped' && record.tableName === name)?.appKey ?? null;
}

/** A calendar day `days` after another. */
const plusDays = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Today on this zone's calendar. */
const todayIn = (instant: number, timeZone: string): string => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(instant));

/** The install's zone: the company's, else UTC. */
async function zoneOf(meta: MetaDb, connectionId: string): Promise<string> {
  const zone = (await connectionTenantConfig(meta, connectionId))?.timezone;
  if (typeof zone !== 'string' || zone === '') return 'UTC';
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}

/** An app's manifest holds no credential. */
const NO_SECRET = {
  encrypt: (): string => {
    throw new Error('a manifest never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('a manifest never reads a credential');
  },
};

/** The people the notice goes to: each active holder of a named read of the table, by their own row of the app's people. */
async function peopleTold(deps: RecordsExpiringDeps, connectionId: string, appKey: string, view: SnapshotView, db: Kysely<SourceDatabase>, tableId: string): Promise<{ table: ResolvedTable; rows: Row[] } | null> {
  const install = (await manifestsRepo(deps.meta, NO_SECRET).list('app')).find((one) => one.row.connectionId === connectionId && one.row.manifestKey === appKey && one.row.status === 'installed');
  const block = (install?.document as { staffAccounts?: { table?: unknown; identity?: unknown } } | null | undefined)?.staffAccounts;
  if (typeof block?.table !== 'string' || typeof block.identity !== 'string') return null;
  const real = (await appTablesRepo(deps.meta).realNames(connectionId, appKey))[block.table];
  if (real === undefined) return null;
  const people = view.table(real);
  if (!people.columns.has(block.identity) || people.primaryKey.length !== 1) return null;
  // Held by the role's own grant on this table: a wildcard is a row of its own (`<connection>/*`), never this one.
  const holders = new Set<string>();
  for (const role of (await rolesRepo(deps.meta).list()).filter((one) => one.appKey === appKey)) {
    if (!(await permissionsRepo(deps.meta).isAllowed(role.id, 'table', `${connectionId}/${tableId}`, 'read'))) continue;
    for (const userId of await rolesRepo(deps.meta).usersInRole(role.id)) holders.add(userId);
  }
  const active = new Set((await usersRepo(deps.meta).list({ status: 'active' })).map((user) => user.id));
  const accounts = [...holders].filter((id) => active.has(id)).sort();
  if (accounts.length === 0) return { table: people, rows: [] };
  const rows = (await db
    .selectFrom(people.id as never)
    .selectAll()
    .where(db.dynamic.ref(block.identity) as never, 'in', accounts as never)
    .execute()) as Row[];
  const samples = await sampleKeysOf(deps.meta, db, connectionId, people);
  const key = people.primaryKey[0]!;
  return { table: people, rows: rows.filter((row) => !samples.has(sampleKeyOf(people, row) ?? '')).sort((a, b) => String(a[key]).localeCompare(String(b[key]))) };
}

/** How many of the table's rows fall within the days ahead, and the first of their dates: sample rows left out. */
async function countAhead(deps: RecordsExpiringDeps, connectionId: string, db: Kysely<SourceDatabase>, table: ResolvedTable, column: string, from: string, to: string): Promise<{ count: number; first: string | null }> {
  const rows = (await db
    .selectFrom(table.id as never)
    .select([...table.primaryKey, column].map((name) => db.dynamic.ref(name)) as never)
    .where(db.dynamic.ref(column) as never, '>=', from as never)
    .where(db.dynamic.ref(column) as never, '<=', to as never)
    .execute()) as Row[];
  const samples = await sampleKeysOf(deps.meta, db, connectionId, table);
  let count = 0;
  let first: string | null = null;
  for (const row of rows) {
    if (samples.has(sampleKeyOf(table, row) ?? '')) continue;
    const day = readDay(row[column]);
    if (day === null || day < from || day > to) continue;
    count += 1;
    if (first === null || day < first) first = day;
  }
  return { count, first };
}

/** One connection's run. Throws only when the connection itself cannot be read, so the job is tried again. */
export async function runRecordsExpiring(deps: RecordsExpiringDeps, connectionId: string): Promise<RecordsExpiringTally> {
  const tally: RecordsExpiringTally = { tables: 0, counted: 0, told: 0, failed: 0 };
  const view = await deps.viewFor(connectionId);
  if (view === null) return tally;
  const tables = noticeTablesOf(view);
  if (tables.length === 0) return tally;
  const now = deps.clock();
  const zone = await zoneOf(deps.meta, connectionId);
  if (hourIn(now, zone) !== RECORDS_EXPIRING_HOUR) return tally;
  const { db } = await deps.data(connectionId);
  const today = todayIn(now, zone);
  for (const rule of tables) {
    tally.tables += 1;
    try {
      tally.told += await tellOne(deps, connectionId, view, db, rule, today, now, tally);
    } catch (error) {
      tally.failed += 1;
      deps.log.warn({ err: error, connectionId, tableId: rule.id }, 'records expiring: one table was not counted; the others went on');
    }
  }
  return tally;
}

async function tellOne(deps: RecordsExpiringDeps, connectionId: string, view: SnapshotView, db: Kysely<SourceDatabase>, rule: { id: string; column: string; days: number }, today: string, now: number, tally: RecordsExpiringTally): Promise<number> {
  const appKey = await appKeyOf(deps.meta, connectionId, rule.id);
  if (appKey === null) return 0;
  const box = (await deps.outbox.live()).find((one) => one.connectionId === connectionId && one.appKey === appKey);
  if (box === undefined || box.definition.kinds[RECORDS_EXPIRING_KIND] === undefined || box.definition.columns.repeatKey === undefined) return 0;
  const told = await peopleTold(deps, connectionId, appKey, view, db, rule.id);
  if (told === null || told.rows.length === 0) return 0;
  const table = view.table(rule.id);
  const last = plusDays(today, rule.days);
  const { count, first } = await countAhead(deps, connectionId, db, table, rule.column, today, last);
  if (count === 0 || first === null) return 0;

  // Told once per count and first date: who already holds this very notice?
  const news = `${rule.id}|${first}|${String(count)}`;
  const producer = { kind: RECORDS_EXPIRING_KIND, repeatBy: TOLD } as unknown as OutboxProducer;
  const repeat = repeatKeyOf(box.definition, producer, { [TOLD]: news });
  if (repeat === undefined || repeat.key === null) return 0;
  const via = box.definition.recipient.via;
  const key = told.table.primaryKey[0]!;
  const already = new Set(
    (
      (await db
        .selectFrom(box.definition.table as never)
        .select(db.dynamic.ref(via) as never)
        .where(db.dynamic.ref(box.definition.columns.kind) as never, '=', RECORDS_EXPIRING_KIND as never)
        .where(db.dynamic.ref(repeat.column) as never, '=', repeat.key as never)
        .execute()) as Row[]
    ).map((row) => String(row[via])),
  );
  const pending = told.rows.filter((row) => !already.has(String(row[key])));
  if (pending.length === 0) return 0;

  // The log first, and awaited: a count that cannot be logged is told to nobody.
  const open: ReadLogOpen = { actorId: READ_LOG_SYSTEM_ACTOR, actorLabel: SYSTEM_ACTOR_LABEL, connectionId, tableRef: table.id, rowKey: expiryCountKey(count), subjectKey: null, door: 'count' };
  await (deps.readLog ?? ((opens, at) => readLogRepo(deps.meta).record(opens, at)))([open], now);
  tally.counted += 1;

  let queued = 0;
  for (const person of pending) {
    const sent = await deps.outbox.queueKind({ connectionId, appKey, kind: RECORDS_EXPIRING_KIND, table: told.table, row: { ...person, [TOLD]: news }, repeatBy: TOLD, person: person[key], about: 'recipient', kept: { count, first } });
    if (sent) queued += 1;
  }
  return queued;
}

export function registerRecordsExpiringJob(registry: JobRegistry, deps: RecordsExpiringDeps): void {
  registry.registerJobHandler(RECORDS_EXPIRING_JOB, z.object({ connectionId: z.string().min(1) }).strict(), async (payload) => ({ ...(await runRecordsExpiring(deps, payload.connectionId)) }), { internal: true });
}
