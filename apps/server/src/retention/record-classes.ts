// SPDX-License-Identifier: MIT
/**
 * THE CLASS SWEEP: what an app said it keeps for a period, dealt with when the
 * period is over.
 *
 * Each class is one try: a class that fails is reported and the others go on,
 * and a retry runs only what failed. It is safe to repeat, because what it did
 * is gone or already empty. A held person's rows are skipped, whatever the
 * class says. A `bundle` class is the leave engine's own step: each person's
 * closed years, deleted whole (`leave/periods/bundle.ts`).
 *
 * A row is due when `keep.from`, followed through its links to a date, is
 * older than the period. An empty value on the way means never due.
 *
 * ── WHILE SOMETHING HOLDS THE PERSON ───────────────────────────────────────
 * A class with `keep.while` asks one thing more of a row that is due by its own
 * date: does a membership, a pack or a booking still hold its person, and if
 * not, is the period since the last of them ended over too (`held.ts`)? So a
 * row is never younger than the period, and never goes from somebody who came
 * back. A source that cannot be read fails the class: nothing of it goes, and
 * Record keeping says so. A row that names nobody is left.
 *
 * NOTHING GOES ON A GUESS: somebody nothing of the app ever held may be
 * somebody whose membership was not brought in yet, and one that ended without
 * a day may have ended yesterday. Their rows stay. And what would go is
 * counted, and said, a week before the first of it does (`counted-first.ts`).
 *
 * What goes leaves NO COPY: no undo, no removed row's history, and the row's
 * values are taken out of the audit log, whose entries (who changed which row,
 * when) stay. The point of the class is that nobody keeps what was written
 * about somebody who left; a copy in a bin for the bin's own time would keep it
 * that much longer. A note somebody deleted by hand before then left its values
 * in the log: they go with the log's own period, so an app marks such a column
 * `personal`, and the log never holds them.
 *
 * WHEN SOMETHING ELSE POINTS AT A ROW that is due, a link that may be empty lets
 * go of it, rows of the class that hang on it go first, and a row another
 * record can't do without stays, alone, and is said (`let-go.ts`, `stays.ts`).
 * One row that will not go never stops the next.
 *
 * A ROW'S FILES GO WITH IT, to the bin, as any deleted row's do: a class that
 * keeps a person's documents for two years keeps the documents for two years.
 *
 * NO WAITING FOR A PLAIN CLASS: each row goes by a day written on it, which is
 * no guess, so a first night with years of rows due takes them that night, a
 * hundred to a transaction.
 *
 * Each class that took or emptied rows is one line in the audit log, with how
 * many and never whose.
 */
import type { RecordClass } from '@adminium/manifest';
import { appTablesRepo, auditEntityKeyPart, auditRepo, connectionTenantConfig, isRowHeld, manifestsRepo, removedRowsRepo, recordPeriodsRepo, type CredentialCrypto, type HeldKeys, type MetaDb, type SweepClasses } from '@adminium/meta';
import { sql, type Kysely, type SelectQueryBuilder } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { pkLabel } from '../crud/records.js';
import { ruledBlocksOf } from '../files/column-blocks.js';
import type { FileReconciler } from '../files/reconcile.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { scrubHalfMadeRows } from '../privacy/erase-meta.js';
import type { NotifyOptions } from '../notifications/notify.js';
import { mayGoTonight, printOf } from './counted-first.js';
import { personHeld, type Held, type HeldClock } from './held.js';
import { blockersOf, childrenFirst, CHUNK, deleteRowsLettingGo, heldBothWays, inboundOf, SweepStopped, walkedLinks, type Blocker, type LettingGo } from './let-go.js';
import { sayStays } from './stays.js';
import type { ReleasedLink } from '../outbox/release.js';

const BATCH = 500;
/** How often a class whose rows hang on one another in a circle is gone over in one night, at most. */
const ROUNDS = 100;

export interface ClassSweepDeps {
  meta: MetaDb;
  crypto: CredentialCrypto;
  manager: Pick<ConnectionManager, 'data'>;
  log?: { warn: (object: unknown, message: string) => void } | undefined;
  /** Where a notice is shown at once to somebody who is looking. */
  hub?: NotifyOptions['hub'];
  /** The links of an app's message table that let go of a table's rows as they go (the producers' `releasing`), its waiting messages skipped. */
  releases?: ((connectionId: string, tableId: string) => Promise<readonly ReleasedLink[]>) | undefined;
  /** The bin a deleted row's files go to; absent, only the rows go. */
  files?: Pick<FileReconciler, 'trashForRecord'> | undefined;
  /** The leave engine's step for a `bundle` class: each person's years past `cutoff`, whole. Left out, a bundle class is only counted. */
  bundle?: ((input: { connectionId: string; appKey: string; cutoff: string; held: HeldKeys; at: number }) => Promise<{ count: number; failed: number }>) | undefined;
}

/** The day before which a row is due: `at`, less the period, on the UTC calendar. */
export function cutoffDay(at: number, n: number, unit: 'days' | 'months' | 'years'): string {
  const day = new Date(at);
  if (unit === 'days') day.setUTCDate(day.getUTCDate() - n);
  else {
    const months = unit === 'months' ? n : n * 12;
    const wanted = day.getUTCMonth() - months;
    const date = day.getUTCDate();
    day.setUTCDate(1);
    day.setUTCMonth(wanted);
    // The 31st of a month that has 30: its last day.
    const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
    day.setUTCDate(Math.min(date, last));
  }
  return day.toISOString().slice(0, 10);
}

/** `day` (`YYYY-MM-DD`) moved on by a period, on the UTC calendar, the last day of a shorter month standing for its 31st. */
export function addPeriod(day: string, n: number, unit: 'days' | 'months' | 'years'): string {
  const at = new Date(`${day}T00:00:00.000Z`);
  if (unit === 'days') at.setUTCDate(at.getUTCDate() + n);
  else {
    const date = at.getUTCDate();
    at.setUTCDate(1);
    at.setUTCMonth(at.getUTCMonth() + (unit === 'months' ? n : n * 12));
    at.setUTCDate(Math.min(date, new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate()));
  }
  return at.toISOString().slice(0, 10);
}

type Db = Kysely<SourceDatabase>;
// Built from names read at run time, so nothing about these tables is known to the compiler.
type Query = SelectQueryBuilder<Record<string, Record<string, unknown>>, string, Record<string, unknown>>;

/** `query` held to rows whose path ends on a date before `cutoff`: a link at a time, each a subquery every engine reads. */
function whereDue(db: Db, view: SnapshotView, table: ResolvedTable, query: Query, from: readonly string[], cutoff: string): Query | null {
  const [step, ...rest] = from;
  if (step === undefined) return null;
  if (rest.length === 0) return query.where(db.dynamic.ref(step) as never, '<', cutoff as never) as Query;
  const relation = view.model.relations.find((one) => one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === step);
  const next = relation === undefined ? null : view.linkTable(relation.to.tableId);
  if (next === null || relation === undefined) return null;
  const target = relation.to.columns[0];
  if (target === undefined) return null;
  const inner = whereDue(db, view, next, db.selectFrom(next.id as never).select(db.dynamic.ref(target) as never) as Query, rest, cutoff);
  return inner === null ? null : (query.where(db.dynamic.ref(step) as never, 'in', inner as never) as Query);
}

/** A stored date or moment as the day it says. */
function dayOf(value: unknown): string | null {
  if (value instanceof Date) {
    const pad = (part: number): string => String(part).padStart(2, '0');
    return `${String(value.getFullYear())}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

/** The oldest date a table's rows reach along `from`, or null when none holds one. */
async function oldestDay(db: Db, view: SnapshotView, start: ResolvedTable, from: readonly string[]): Promise<string | null> {
  let table = start;
  let keys: { column: string; among: Query } | null = null;
  for (const step of from.slice(0, -1)) {
    let linked = db.selectFrom(table.id as never).select(db.dynamic.ref(step) as never) as Query;
    if (keys !== null) linked = linked.where(db.dynamic.ref(keys.column) as never, 'in', keys.among as never) as Query;
    const relation = view.model.relations.find((one) => one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === step);
    const next = relation === undefined ? null : view.linkTable(relation.to.tableId);
    const column = relation?.to.columns[0];
    if (next === null || column === undefined) return null;
    keys = { column, among: linked };
    table = next;
  }
  const date = from[from.length - 1];
  if (date === undefined) return null;
  let query = db.selectFrom(table.id as never).select(sql<unknown>`min(${sql.ref(date)})`.as('oldest') as never) as Query;
  if (keys !== null) query = query.where(db.dynamic.ref(keys.column) as never, 'in', keys.among as never) as Query;
  const row = (await query.executeTakeFirst()) as { oldest?: unknown } | undefined;
  return dayOf(row?.oldest);
}

export interface ClassFigures {
  /** Each table of the class that is there, with its rows; null where they could not be counted. */
  tables: { ref: string; label: string; rows: number | null }[];
  /** The first night anything of this class falls due; null when no row has a date yet. */
  firstDue: string | null;
  /** A table of it is read-logged. */
  logged: boolean;
}

/** What Record keeping shows of a class. A table that cannot be read says so and takes nothing else with it. */
export async function classFigures(deps: ClassSweepDeps, connectionId: string, appKey: string, entry: RecordClass, period: { n: number; unit: 'days' | 'months' | 'years' }): Promise<ClassFigures> {
  const out: ClassFigures = { tables: [], firstDue: null, logged: false };
  const view = await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true });
  const real = await appTablesRepo(deps.meta).realNames(connectionId, appKey);
  const { db } = await deps.manager.data(connectionId);
  const source = db as unknown as Db;
  const starts = entry.then === 'bundle' ? entry.tables.slice(0, 1) : entry.tables;
  for (const ref of entry.tables) {
    const table = real[ref] === undefined ? null : view.linkTable(real[ref]!);
    if (table === null) continue;
    if (table.table.readLog !== undefined) out.logged = true;
    let rows: number | null = null;
    try {
      const counted = (await source.selectFrom(table.id as never).select(sql<number>`count(*)`.as('n') as never).executeTakeFirst()) as { n?: unknown } | undefined;
      rows = Number(counted?.n ?? 0);
      // By whose rows something still holds, nobody can say a day ahead of them.
      if (starts.includes(ref) && entry.keep.while === undefined) {
        const oldest = await oldestDay(source, view, table, entry.keep.from);
        // A row is due once its date is before the day less the period: the night after the period ends.
        const due = oldest === null ? null : addPeriod(addPeriod(oldest, period.n, period.unit), 1, 'days');
        if (due !== null && (out.firstDue === null || due < out.firstDue)) out.firstDue = due;
      }
    } catch (error) {
      deps.log?.warn({ err: error, table: table.id }, 'record keeping: a table could not be counted');
    }
    out.tables.push({ ref, label: table.table.label ?? table.name, rows });
  }
  return out;
}

/** Asks, once a person, whether a class with `while` lets their rows go: something held them, nothing does, and the last of it ended, on a day it says, before the period. */
function letGo(db: Db, view: SnapshotView, entry: RecordClass, tableOf: (ref: string) => ResolvedTable | null, cutoff: string, clock: HeldClock): (person: unknown) => Promise<boolean> {
  const holds = {
    by: entry.keep.while ?? [],
    table: tableOf,
    linked: (from: ResolvedTable, column: string): ResolvedTable | null => {
      const relation = view.model.relations.find((one) => one.through === null && one.from.tableId === from.id && one.from.columns.length === 1 && one.from.columns[0] === column);
      return relation === undefined ? null : view.linkTable(relation.to.tableId);
    },
  };
  const asked = new Map<string, Promise<Held>>();
  return async (person) => {
    const key = String(person);
    let held = asked.get(key);
    if (held === undefined) asked.set(key, (held = personHeld(db, holds, person, clock)));
    const answer = await held;
    if (answer.held === 'unreadable') throw new Error(`"${answer.source}" cannot be read as the app wrote it, so nobody can say who has nothing left.`);
    return answer.held === false && !answer.undated && answer.ended !== null && answer.ended < cutoff;
  };
}

/** What one pass over a class did, kept as it goes: a pass that stops part of the way still says what went. */
interface Tally {
  count: number;
  /** Rows past their time that stay, because another record needs them, and the tables of those records. */
  stays: number;
  by: Set<string>;
  /** Rows past their time that go once a row of another class has gone in its own time, and the tables of those. */
  waits: number;
  waitsFor: Set<string>;
  /** The first thing that failed, for rows that did not go for no reason of their own. */
  error: unknown;
}

/** What a pass over one class works with. */
interface Pass {
  deps: ClassSweepDeps;
  db: Db;
  view: SnapshotView;
  entry: RecordClass;
  connectionId: string;
  cutoff: string;
  held: HeldKeys;
  /** The class's tables, children first. */
  own: ReadonlyMap<string, ResolvedTable>;
  /** The class each table's rows are deleted by, over every class of the app. */
  goesBy: ReadonlyMap<string, GoesBy>;
  walked: ReadonlySet<string>;
  /** Only count: nothing is written. */
  counting: boolean;
  tally: Tally;
  /** By table, the rows that stay for good as things are: what hangs on one of them stays as well. */
  stuck: Map<string, Set<string>>;
  /** By table, the rows that wait for a row of another class: what hangs on one of them waits as well. */
  waiting: Map<string, Set<string>>;
}

/** What a table's rows need to fall due: a day at the end of `from`, and in a class with `while` a person. */
interface GoesBy {
  from: readonly string[];
  person: string | undefined;
}

const among = (kept: Map<string, Set<string>>, tableId: string): Set<string> => {
  let keys = kept.get(tableId);
  if (keys === undefined) kept.set(tableId, (keys = new Set()));
  return keys;
};

/**
 * Of these rows, the ones that may go: nothing that can't let go points at them. The others are left, for one of three
 * reasons: a row of their own class that is not due yet, or a hold, which needs no word; a row of another class, that
 * goes in its own time (`waits`); or a row that never goes by itself (`stays`).
 */
async function freeOf(pass: Pass, letting: LettingGo, rows: readonly Record<string, unknown>[]): Promise<Record<string, unknown>[]> {
  const { table } = letting;
  const single = table.primaryKey.length === 1 ? table.primaryKey[0]! : undefined;
  if (single === undefined || rows.length === 0) return [...rows];
  const { tally } = pass;
  const keys = rows.map((row) => row[single]);
  const kept = new Set<string>();
  const stays = new Set<string>();
  const waits = new Map<string, Set<string>>();
  const timed = new Map<string, { table: ResolvedTable; blockers: Blocker[] }>();
  const stay = (one: Blocker): void => {
    stays.add(one.key);
    tally.by.add(one.table.id);
  };
  for (const one of await blockersOf(letting, keys, pass.goesBy)) {
    kept.add(one.key);
    if (one.onHold) continue;
    if (one.row === null || one.table.primaryKey.length === 0 || pass.stuck.get(one.table.id)?.has(pkLabel(one.table, one.row)) === true) {
      stay(one);
      continue;
    }
    const more = timed.get(one.table.id) ?? { table: one.table, blockers: [] };
    more.blockers.push(one);
    timed.set(one.table.id, more);
  }
  // A row with a day of its own goes in its time. One without a day never does, and keeps what it hangs on.
  for (const { table: child, blockers } of timed.values()) {
    const dated = await datedAmong(pass, child, blockers.map((one) => one.row!));
    const ownClass = pass.own.has(child.id);
    const by = new Map<string, Set<string>>();
    for (const one of blockers) by.set(one.key, (by.get(one.key) ?? new Set()).add(pkLabel(child, one.row!)));
    const both = ownClass ? new Set<string>() : await heldBothWays(letting, pass.view, child, by, keys);
    for (const one of blockers) {
      const label = pkLabel(child, one.row!);
      if (!dated.has(label) || both.has(one.key)) stay(one);
      else if (!ownClass || pass.waiting.get(child.id)?.has(label) === true) waits.set(one.key, (waits.get(one.key) ?? new Set()).add(child.id));
    }
  }
  tally.stays += stays.size;
  for (const key of stays) among(pass.stuck, table.id).add(key);
  for (const [key, tables] of waits) {
    if (stays.has(key)) continue;
    tally.waits += 1;
    for (const one of tables) tally.waitsFor.add(one);
    among(pass.waiting, table.id).add(key);
  }
  return rows.filter((row) => !kept.has(String(row[single])));
}

/** Of these rows, the ones that fall due one day. */
async function datedAmong(pass: Pass, table: ResolvedTable, rows: readonly Record<string, unknown>[]): Promise<Set<string>> {
  const out = new Set<string>();
  const single = table.primaryKey.length === 1 ? table.primaryKey[0]! : undefined;
  const goes = pass.goesBy.get(table.id);
  if (single === undefined || goes === undefined) return out;
  const { dynamic } = pass.db;
  for (let at = 0; at < rows.length; at += CHUNK) {
    const keys = rows.slice(at, at + CHUNK).map((row) => row[single]);
    let base = pass.db.selectFrom(table.id as never).select(dynamic.ref(single) as never).where(dynamic.ref(single) as never, 'in', keys as never) as Query;
    if (goes.person !== undefined) base = base.where(dynamic.ref(goes.person) as never, 'is not', null as never) as Query;
    const dated = whereDue(pass.db, pass.view, table, base, goes.from, '9999-12-31');
    for (const row of dated === null ? [] : ((await dated.execute()) as Record<string, unknown>[])) out.add(pkLabel(table, row));
  }
  return out;
}

/** The class each table's rows are deleted by. One a class only empties, or no class names, is not among them: its rows stay. */
function goingBy(classes: readonly RecordClass[], tableOf: (ref: string) => ResolvedTable | null): Map<string, GoesBy> {
  const out = new Map<string, GoesBy>();
  for (const entry of classes) {
    if (entry.then === 'empty') continue;
    for (const ref of entry.tables) {
      const table = tableOf(ref);
      if (table !== null) out.set(table.id, { from: entry.keep.from, person: entry.keep.while === undefined ? undefined : entry.person?.[ref] });
    }
  }
  return out;
}

/** Whether rows of a table have files: a column for them, or one hanging on a row. */
async function holdsFiles(meta: MetaDb, connectionId: string, table: ResolvedTable): Promise<boolean> {
  if ([...table.columns.values()].some((column) => column.file !== undefined)) return true;
  const one = await meta.db.selectFrom('adminium_files').select('id').where('entityConnectionId', '=', connectionId).where('entityTable', '=', auditEntityKeyPart(table.id)).where('deletedAt', 'is', null).limit(1).executeTakeFirst();
  return one !== undefined;
}

/** One table of a class: its due rows deleted or emptied, or with `counting` only counted, into the pass's tally. */
async function sweepTable(pass: Pass, table: ResolvedTable, gone: { person: string; mayGo: (person: unknown) => Promise<boolean> } | null): Promise<void> {
  const { deps, db, view, entry, connectionId, held, tally, counting } = pass;
  if (table.primaryKey.length === 0) throw new Error(`"${table.id}" has no primary key, so its rows cannot be named one by one.`);
  const deletes = entry.then === 'delete';
  const empties = entry.then === 'empty' ? (entry.empties ?? []).filter((name) => table.columns.has(name)) : [];
  if (!deletes && empties.length === 0) return;
  const letting: LettingGo | null = !deletes
    ? null
    : { db, table, connectionId, inbound: inboundOf(view, table), walked: pass.walked, released: (await deps.releases?.(connectionId, table.id)) ?? [], held };
  const single = table.primaryKey.length === 1 ? table.primaryKey[0] : undefined;
  const files = letting !== null && !counting && deps.files !== undefined && (await holdsFiles(deps.meta, connectionId, table));
  // What stays is first in the order, so the next page starts past it.
  let kept = 0;
  for (;;) {
    let base = db.selectFrom(table.id as never).select([...new Set([...table.primaryKey, ...(gone === null ? [] : [gone.person])])].map((key) => db.dynamic.ref(key)) as never) as Query;
    // An emptied row is finished: it is not asked about again.
    if (empties.length > 0) base = base.where((eb) => eb.or(empties.map((name) => eb(db.dynamic.ref(name) as never, 'is not', null)))) as Query;
    const due = whereDue(db, view, table, base, entry.keep.from, pass.cutoff);
    if (due === null) throw new Error(`"${table.id}": the period's path cannot be followed.`);
    let ordered = due;
    for (const key of table.primaryKey) ordered = ordered.orderBy(db.dynamic.ref(key) as never) as Query;
    const page = (await ordered.limit(BATCH).offset(kept).execute()) as Record<string, unknown>[];
    if (page.length === 0) return;
    let going: Record<string, unknown>[] = [];
    for (const row of page) {
      if (isRowHeld(held, connectionId, table.id, pkLabel(table, row))) continue;
      const person = gone === null ? undefined : row[gone.person];
      if (gone !== null && (person === null || person === undefined || !(await gone.mayGo(person)))) continue;
      going.push(row);
    }
    if (letting !== null) going = await freeOf(pass, letting, going);
    if (counting) {
      tally.count += going.length;
      kept += page.length;
      if (page.length < BATCH) return;
      continue;
    }
    // Its copies first: stopped in between, the row is still there for the next night, and nothing is left behind it.
    const forget = async (rows: readonly Record<string, unknown>[]): Promise<void> => {
      if (gone === null || rows.length === 0) return;
      const keys = rows.map((row) => pkLabel(table, row));
      await removedRowsRepo(deps.meta).forget(connectionId, table.id, keys);
      await scrubHalfMadeRows(deps.meta, connectionId, deletes ? table : { id: table.id, columns: new Map(empties.map((name) => [name, table.columns.get(name)!])) }, keys);
    };
    if (letting !== null) {
      // Read whole while it is there: what the row says is how its files are found once it is gone.
      const whole = new Map<string, Record<string, unknown>>();
      const read = async (rows: readonly Record<string, unknown>[]): Promise<void> => {
        await forget(rows);
        if (!files || single === undefined) return;
        const found = (await db.selectFrom(table.id as never).selectAll().where(db.dynamic.ref(single) as never, 'in', rows.map((row) => row[single]) as never).execute()) as Record<string, unknown>[];
        for (const row of found) whole.set(pkLabel(table, row), row);
      };
      const toTheBin = async (rows: readonly Record<string, unknown>[]): Promise<void> => {
        for (const row of rows) {
          const label = pkLabel(table, row);
          const full = whole.get(label);
          if (full === undefined || single === undefined) continue;
          await deps.files?.trashForRecord({ connectionId, table: table.id, entity: { connectionId, table: table.id, pk: { [single]: row[single] }, label }, row: full, ruled: ruledBlocksOf(table.columns.values()) });
        }
      };
      const done = await deleteRowsLettingGo(letting, going, read).catch(async (error: unknown) => {
        if (error instanceof SweepStopped) {
          tally.count += error.sofar.went.length;
          await toTheBin(error.sofar.went);
        }
        throw error;
      });
      tally.count += done.went.length;
      await toTheBin(done.went);
      tally.stays += done.refused.length;
      for (const row of done.refused) among(pass.stuck, table.id).add(pkLabel(table, row));
      if (done.failed.length > 0) tally.error ??= done.error;
      kept += page.length - done.went.length;
    } else {
      kept += page.length - going.length;
      await forget(going);
      for (const row of going) {
        let statement = db.updateTable(table.id as never).set(Object.fromEntries(empties.map((name) => [name, null])) as never);
        for (const key of table.primaryKey) statement = statement.where(db.dynamic.ref(key) as never, '=', row[key] as never);
        await statement.execute();
        tally.count += 1;
      }
    }
    if (page.length < BATCH) return;
  }
}

/** Every table a class with `while` is worked out from: its own, their people, what holds them, and the rows those count from. */
function tablesRead(view: SnapshotView, entry: RecordClass, tableOf: (ref: string) => ResolvedTable | null): string[] {
  const out = new Set<string>();
  const add = (ref: string, link?: string): void => {
    const table = tableOf(ref);
    if (table === null) return;
    out.add(table.id);
    for (const relation of view.model.relations) if (link !== undefined && relation.from.tableId === table.id && relation.from.columns[0] === link) out.add(relation.to.tableId);
  };
  for (const ref of entry.tables) add(ref, entry.person?.[ref]);
  for (const one of entry.keep.while ?? []) add(one.table, typeof one.until === 'object' ? one.until.via : undefined);
  return [...out];
}

interface DeclaredTable {
  ref: string;
  label?: unknown;
  labelPlural?: unknown;
}

/** What the app calls a table's rows, in a language it speaks. */
function nameOfTable(table: DeclaredTable | undefined, language: string): string | undefined {
  const words = table?.labelPlural ?? table?.label;
  if (typeof words === 'string') return words;
  if (typeof words !== 'object' || words === null) return undefined;
  const byLanguage = words as Record<string, unknown>;
  const word = byLanguage[language] ?? byLanguage['en-US'];
  return typeof word === 'string' ? word : undefined;
}

/** The line a class leaves for what it did in one pass: how many rows, and never whose or which. */
async function auditSweep(meta: MetaDb, input: { connectionId: string; app: string; entry: RecordClass; count: number }, at: number): Promise<void> {
  await auditRepo(meta).append(
    {
      actorKind: 'system',
      actorId: null,
      actorLabel: 'system',
      category: 'data',
      action: 'privacy.records.swept',
      connectionId: input.connectionId,
      entity: null,
      changes: { after: { app: input.app, class: input.entry.key, then: input.entry.then, rows: input.count } },
    },
    at,
  );
}

/** Every class on every install, or only `only` (`<connection>/<app>/<class>`, a retry's failed ones). */
export async function sweepRecordClasses(deps: ClassSweepDeps, at: number, held: HeldKeys, only?: ReadonlySet<string>): Promise<SweepClasses> {
  const out: SweepClasses = {};
  const periods = new Map((await recordPeriodsRepo(deps.meta).list()).map((one) => [`${one.connectionId}/${one.appKey}/${one.classKey}`, one]));
  for (const install of await manifestsRepo(deps.meta, deps.crypto).list('app')) {
    const document = install.document as { recordClasses?: readonly RecordClass[]; requiredSchema?: { tables?: readonly DeclaredTable[] } };
    const classes = document.recordClasses ?? [];
    const declared = document.requiredSchema?.tables ?? [];
    const connectionId = install.row.connectionId;
    if (classes.length === 0 || connectionId === null) continue;
    for (const entry of classes) {
      const name = `${connectionId}/${install.row.manifestKey}/${entry.key}`;
      if (only !== undefined && !only.has(name)) continue;
      if (entry.then === 'bundle' && deps.bundle === undefined) {
        out[name] = { action: 'bundle', count: 0, failed: false };
        continue;
      }
      const fresh = (): Tally => ({ count: 0, stays: 0, by: new Set(), waits: 0, waitsFor: new Set(), error: undefined });
      const done = fresh();
      try {
        const period = periods.get(name) ?? entry.keep;
        const cutoff = cutoffDay(at, period.n, period.unit);
        if (entry.then === 'bundle') {
          const bundled = await deps.bundle!({ connectionId, appKey: install.row.manifestKey, cutoff, held, at });
          out[name] = { action: 'bundle', count: bundled.count, failed: bundled.failed > 0 };
          continue;
        }
        const view = await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true });
        const real = await appTablesRepo(deps.meta).realNames(connectionId, install.row.manifestKey);
        const { db: handle } = await deps.manager.data(connectionId);
        const db = handle as unknown as Db;
        const tableOf = (ref: string): ResolvedTable | null => (real[ref] === undefined ? null : view.linkTable(real[ref]!));
        const mayGo = entry.keep.while === undefined ? null : letGo(db, view, entry, tableOf, cutoff, { now: at, timezone: (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC' });
        const persons = new Map<string, string | undefined>();
        const tables: ResolvedTable[] = [];
        for (const ref of entry.tables) {
          const table = tableOf(ref);
          if (table === null) continue;
          tables.push(table);
          const person = entry.person?.[ref];
          if (mayGo !== null && (person === undefined || !table.columns.has(person))) throw new Error(`"${table.id}" does not say whose its rows are.`);
          persons.set(table.id, person);
        }
        const { order, circular } = childrenFirst(view, tables);
        const walked = walkedLinks(view, classes, tableOf);
        const own = new Map(order.map((table) => [table.id, table]));
        const goesBy = goingBy(classes, tableOf);
        const pass = async (counting: boolean, tally: Tally): Promise<Tally> => {
          // Rows of one class that hang on one another in a circle, or on their own table, free the next ones as they go.
          for (let round = 0; ; round += 1) {
            const before = tally.count;
            tally.stays = 0;
            tally.by = new Set();
            tally.waits = 0;
            tally.waitsFor = new Set();
            const one: Pass = { deps, db, view, entry, connectionId, cutoff, held, own, goesBy, walked, counting, tally, stuck: new Map(), waiting: new Map() };
            for (const table of order) await sweepTable(one, table, mayGo === null ? null : { person: persons.get(table.id)!, mayGo });
            if (counting || !circular || tally.count === before || round >= ROUNDS) return tally;
          }
        };
        const print = printOf(install.row.id, entry, period);
        if (entry.keep.while !== undefined) {
          const { count: due } = await pass(true, fresh());
          let total = 0;
          for (const table of tables) {
            const counted = (await db.selectFrom(table.id as never).select(sql<number>`count(*)`.as('n') as never).executeTakeFirst()) as { n?: unknown } | undefined;
            total += Number(counted?.n ?? 0);
          }
          const counted = { name, print, connectionId, app: install.row.manifestKey, entry, tables: tablesRead(view, entry, tableOf), due, total };
          if (!(await mayGoTonight(deps, counted, at))) {
            out[name] = { action: entry.then, count: 0, failed: false };
            continue;
          }
        }
        await pass(false, done);
        const refOf = new Map(Object.keys(real).map((ref) => [tableOf(ref)?.id, ref]));
        const tableName = (id: string, language: string): string => nameOfTable(declared.find((one) => one.ref === refOf.get(id)), language) ?? refOf.get(id) ?? view.linkTable(id)?.table.label ?? id;
        if (entry.then === 'delete') await sayStays(deps, { name, print, entry, rows: done.stays, by: [...done.by].sort(), waits: done.waits, waitsFor: [...done.waitsFor].sort(), tableName }, at);
        if (done.error !== undefined) throw done.error;
        out[name] = { action: entry.then, count: done.count, failed: false };
      } catch (error) {
        deps.log?.warn({ err: error, class: name }, 'retention sweep: a record class failed');
        // What went before it failed is gone, and is said.
        out[name] = { action: entry.then, count: done.count, failed: true };
      }
      if (done.count === 0) continue;
      try {
        await auditSweep(deps.meta, { connectionId, app: install.row.manifestKey, entry, count: done.count }, at);
      } catch (error) {
        deps.log?.warn({ err: error, class: name }, 'retention sweep: what a record class did could not be written in the audit log');
        out[name] = { action: entry.then, count: done.count, failed: true };
      }
    }
  }
  return out;
}
