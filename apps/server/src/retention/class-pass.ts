// SPDX-License-Identifier: MIT
/**
 * ONE CLASS, GONE OVER ONCE: its due rows deleted or emptied, a portion at a
 * time, or only counted.
 *
 * A PORTION IS JUDGED WHERE IT GOES. In one short transaction, under the lock
 * that placing a hold takes: whose rows they are, what points at them, which
 * links are emptied, the files that go with them written down, and the delete.
 * So nothing is decided on a reading that is an hour old, and a server stopped
 * anywhere leaves each row either as it was or gone. And whether a row goes
 * tonight at all: it was said, or it fell due in the ordinary way
 * (`counted-first.ts`).
 *
 * A class too large for one night is gone over in parts: the pass says where it
 * stopped ({@link Place}), and the next night goes on there.
 *
 * A portion the database refuses is tried again a row at a time: one row that
 * will not go never stops the next.
 */
import type { Dialect } from '@adminium/engine';
import type { RecordClass } from '@adminium/manifest';
import { filesRepo, recordsSaidRepo, removedRowsRepo, saidRow, type MetaDb } from '@adminium/meta';
import { sql, type Kysely, type RawBuilder, type SelectQueryBuilder } from 'kysely';

import { ownWrite, type OwnRows } from '../apps/sample-ledger.js';
import type { SourceDatabase } from '../connections/manager.js';
import { withNamedLocks } from '../crud/capacity/locks.js';
import { isKeyRefusal, readDbRefusal, retryLockRace } from '../crud/db-errors.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import { ruledBlocksOf } from '../files/column-blocks.js';
import type { FileReconciler } from '../files/reconcile.js';
import type { ReleasedLink } from '../outbox/release.js';
import { scrubHalfMadeRows } from '../privacy/erase-meta.js';
import type { Counted, Look, Place } from './counted-first.js';
import { holdsLock, type HoldsNow } from './hold-now.js';
import { withColumn, WITH_ROW } from './leaving-files.js';
import { blockersOf, deleteRows, emptyLinks, heldBothWays, inboundOf, untie, type Blocker, type LettingGo } from './let-go.js';
import { portionOf, type Pace } from './pace.js';
import { holdTotals, type Totals } from './totals.js';

export type Db = Kysely<SourceDatabase>;
// Built from names read at run time, so nothing about these tables is known to the compiler.
export type Query = SelectQueryBuilder<Record<string, Record<string, unknown>>, string, Record<string, unknown>>;

const PAGE = 500;
/** What a row is read with beside its columns: the day it counts from, and in a class with `while` the day the last that held its person ended. */
const DAY = 'adminium_counts_from';
const ENDED = 'adminium_held_until';
/** How often a class whose rows hang on one another is gone over in one night, at most. */
const ROUNDS = 100;
/** So many rows in a row that fail for no reason of their own: the database is not there, and the rest waits for the next night. */
const GIVE_UP_AFTER = 5;
/** The most rows that hold one another in a circle and go together. */
const CIRCLE_MOST = 200;
/** So often, a night that goes on writes down what went so far. */
const SAY_EVERY_MS = 60_000;

/** `query` held to rows whose path ends on a date before `cutoff`: a link at a time, each a subquery every engine reads. */
export function whereDue(db: Db, view: SnapshotView, table: ResolvedTable, query: Query, from: readonly string[], cutoff: string): Query | null {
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

/** The day a row's path ends on, as it is stored: a link at a time, as {@link whereDue} follows it. */
function dayOfRow(view: SnapshotView, table: ResolvedTable, name: string, from: readonly string[], depth = 0): RawBuilder<unknown> | null {
  const [step, ...rest] = from;
  if (step === undefined) return null;
  if (rest.length === 0) return sql`${sql.ref(`${name}.${step}`)}`;
  const relation = view.model.relations.find((one) => one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === step);
  const next = relation === undefined ? null : view.linkTable(relation.to.tableId);
  const target = relation?.to.columns[0];
  if (next === null || target === undefined) return null;
  const as = `adminium_linked_${String(depth)}`;
  const inner = dayOfRow(view, next, as, rest, depth + 1);
  return inner === null ? null : sql`(select ${inner} from ${sql.table(next.id)} as ${sql.id(as)} where ${sql.ref(`${as}.${target}`)} = ${sql.ref(`${name}.${step}`)})`;
}

/** What went since it was last written down in the audit log: rows by table, and links emptied in other tables. */
export interface Unsaid {
  rows: Map<string, number>;
  emptied: Map<string, number>;
}
const nothingUnsaid = (): Unsaid => ({ rows: new Map(), emptied: new Map() });
const plus = (into: Map<string, number>, tableId: string, count: number): void => {
  if (count > 0) into.set(tableId, (into.get(tableId) ?? 0) + count);
};

/** What a class did in a night, kept as it goes: one that stops part of the way still says what went. */
export interface Tally {
  count: number;
  /** Rows past their time that stay, because another record needs them, and the tables of those records. */
  stays: number;
  by: Set<string>;
  /** Rows past their time that go once other rows have gone in their own time, and the tables of those. */
  waits: number;
  waitsFor: Set<string>;
  /** The first thing that failed, for rows that did not go for no reason of their own. */
  error: unknown;
  /** The night's share ended before the class did. */
  late: boolean;
  /** Rows that were due and did not go, as they would have been said (`saidRow`). */
  left: Set<string>;
  unsaid: Unsaid;
}
export const newTally = (): Tally => ({ count: 0, stays: 0, by: new Set(), waits: 0, waitsFor: new Set(), error: undefined, late: false, left: new Set(), unsaid: nothingUnsaid() });

/** What a table's rows need to fall due: a day at the end of `from`, and in a class with `while` a person. */
export interface GoesBy {
  from: readonly string[];
  person: string | undefined;
}

/** Which rows may go tonight. */
export interface Going extends Look {
  /** The class, as what is said of it is written down. */
  name: string;
  /** Of these lines, the ones that were said, each with its day; null when nothing of the class was. */
  said: ((ids: readonly string[]) => Promise<ReadonlyMap<string, string>>) | null;
  /** The lines of the rows that may go in the ordinary way, where they were counted first; null where nothing counts them. */
  clear: ReadonlySet<string> | null;
}

/** What a pass over one class works with. */
export interface Pass {
  meta: MetaDb;
  db: Db;
  dialect: Dialect;
  view: SnapshotView;
  entry: RecordClass;
  connectionId: string;
  cutoff: string;
  /** The class's tables, each after those whose rows hang on its own. */
  order: readonly ResolvedTable[];
  /** Rows of the class hang on one another in a circle, or on their own table. */
  circular: boolean;
  /** The class each table's rows are deleted by, over every class of the app. */
  goesBy: ReadonlyMap<string, GoesBy>;
  /** The links to the class's tables that are never emptied tonight. */
  kept: ReadonlySet<string>;
  /** And of those the ones that still will not be in a week, when what is said tonight goes. */
  keptOn: ReadonlySet<string>;
  /** The message links that let go of a table's rows. */
  released: ReadonlyMap<string, readonly ReleasedLink[]>;
  /** The holds, read now. */
  holds: () => Promise<HoldsNow>;
  /** With `while`: the column that names a row's person, by table, and who says of these people for whom nothing is left, each with the day the last of it ended. */
  whose: { person: ReadonlyMap<string, string>; ended: (db: Db, people: readonly unknown[]) => Promise<ReadonlyMap<string, string>> } | null;
  going: Going;
  /** What of a table's totals is added up again as its rows go. */
  totals: (table: ResolvedTable) => Totals | null;
  files: Pick<FileReconciler, 'goingWith'> | undefined;
  pace: Pace;
  at: number;
  tally: Tally;
  /** Writes down what went and was not said yet. */
  say: (unsaid: Unsaid) => Promise<void>;
  log?: { warn: (object: unknown, message: string) => void } | undefined;
}

/** What a round over the class found, for the rows that hang on them. */
interface Round {
  /** By table, the rows that stay for good as things are: what hangs on one of them stays as well. */
  stuck: Map<string, Set<string>>;
  /** Rows all of whose holders are due rows of the class: they wait for a round, or hold one another. */
  tied: { table: ResolvedTable; key: unknown }[];
  saidAt: number;
  /** Something was gone over tonight: however short the night, it gets on. */
  begun: boolean;
}

const among = (kept: Map<string, Set<string>>, tableId: string): Set<string> => {
  let keys = kept.get(tableId);
  if (keys === undefined) kept.set(tableId, (keys = new Set()));
  return keys;
};
const singleOf = (table: ResolvedTable): string | undefined => (table.primaryKey.length === 1 ? table.primaryKey[0]! : undefined);
const lettingOf = (pass: Pass, table: ResolvedTable, kept = pass.kept): LettingGo => ({ table, inbound: inboundOf(pass.view, table), kept, released: pass.released.get(table.id) ?? [] });
const emptiesOf = (pass: Pass, table: ResolvedTable): string[] => (pass.entry.then === 'empty' ? (pass.entry.empties ?? []).filter((name) => table.columns.has(name)) : []);

/** The due rows of a table, with their links and their person, or null when the class does nothing with the table. */
function dueRows(pass: Pass, db: Db, table: ResolvedTable, columns: readonly string[], cutoff: string): Query | null {
  const empties = emptiesOf(pass, table);
  if (pass.entry.then !== 'delete' && empties.length === 0) return null;
  let base = db.selectFrom(table.id as never).select(columns.map((name) => db.dynamic.ref(name)) as never) as Query;
  const day = dayOfRow(pass.view, table, table.id, pass.entry.keep.from);
  if (day !== null) base = base.select(day.as(DAY) as never) as Query;
  // An emptied row is finished: it is not asked about again.
  if (empties.length > 0) base = base.where((eb) => eb.or(empties.map((name) => eb(db.dynamic.ref(name) as never, 'is not', null)))) as Query;
  const due = whereDue(db, pass.view, table, base, pass.entry.keep.from, cutoff);
  if (due === null) throw new Error(`"${table.id}": the period's path cannot be followed.`);
  return due;
}

/** Where a page of a table's rows starts: past the last row of the one before, or, where a key has several columns, past so many rows. */
interface From {
  after?: unknown;
  skip: number;
}
/** The first page of a table, where the pass starts at `place`. */
const startOf = (place: Place | null, table: ResolvedTable): From => (place?.table !== table.id ? { skip: 0 } : place.after === undefined ? { skip: place.skip } : { after: place.after, skip: 0 });
/** Behind a row, written down for another night; null where its key cannot be: the next starts anew. */
function behind(table: ResolvedTable, from: From): Place | null {
  if (singleOf(table) === undefined) return { table: table.id, skip: from.skip };
  const { after } = from;
  if (after === undefined) return { table: table.id, skip: 0 };
  return typeof after === 'string' || typeof after === 'number' ? { table: table.id, after, skip: 0 } : typeof after === 'bigint' ? { table: table.id, after: String(after), skip: 0 } : null;
}
/** Rows that hang on their own table are mostly younger than the row they hang on: the last first. */
const lastFirst = (pass: Pass, table: ResolvedTable): boolean => inboundOf(pass.view, table).some((link) => link.table.id === table.id);
/** The class's tables from `place` on. One that is not there any more: from the first. */
const tablesFrom = (pass: Pass, place: Place | null): readonly ResolvedTable[] => pass.order.slice(Math.max(0, place === null ? 0 : pass.order.findIndex((table) => table.id === place.table)));

/** The next page, by key. Past a key and not past a count: that would read every earlier row again for each page. */
async function pageOf(db: Db, table: ResolvedTable, due: Query, from: From, backwards = false): Promise<Row[]> {
  let query = due;
  for (const key of table.primaryKey) query = query.orderBy(db.dynamic.ref(key) as never, backwards ? 'desc' : 'asc') as Query;
  const single = singleOf(table);
  if (single === undefined) query = query.offset(from.skip) as Query;
  else if (from.after !== undefined) query = query.where(db.dynamic.ref(single) as never, backwards ? '<' : '>', from.after as never) as Query;
  const page = (await query.limit(PAGE).execute()) as Row[];
  if (single !== undefined && page.length > 0) from.after = page.at(-1)![single];
  return page;
}

const columnsOf = (pass: Pass, holds: HoldsNow, table: ResolvedTable): string[] => {
  const person = pass.whose?.person.get(table.id);
  return [...new Set([...holds.columns(table), ...(person === undefined ? [] : [person]), ...(pass.totals(table)?.columns ?? [])])];
};

/** At most so many rows of the class are due before a day, by table: those that can't go are among them. */
export async function countDue(pass: Pass, cutoff: string): Promise<Counted> {
  const of: Counted['of'] = [];
  for (const table of pass.order) {
    if (dueRows(pass, pass.db, table, table.primaryKey, cutoff) === null) continue;
    const counting = whereDue(pass.db, pass.view, table, pass.db.selectFrom(table.id as never).select(sql<number>`count(*)`.as('n') as never) as Query, pass.entry.keep.from, cutoff)!;
    const empties = emptiesOf(pass, table);
    const row = (await (empties.length === 0 ? counting : (counting.where((eb) => eb.or(empties.map((name) => eb(pass.db.dynamic.ref(name) as never, 'is not', null)))) as Query)).executeTakeFirst()) as { n?: unknown } | undefined;
    const rows = Number(row?.n ?? 0);
    if (rows > 0) of.push({ table: table.id, rows });
  }
  return { rows: of.reduce((sum, one) => sum + one.rows, 0), of };
}

/** Of these rows, those of nobody on hold, and in a class with `while` of somebody who has nothing left. */
async function letBy(pass: Pass, db: Db, holds: HoldsNow, table: ResolvedTable, rows: readonly Row[], cutoff: string): Promise<{ mine: Row[]; held: Row[] }> {
  const theirs = await holds.heldAmong(db, table, rows, false);
  const out: { mine: Row[]; held: Row[] } = { mine: [], held: [] };
  for (const row of await nothingLeft(pass, db, table, rows, cutoff)) (theirs.has(pkLabel(table, row)) ? out.held : out.mine).push(row);
  return out;
}

/** With `while`: of these rows, those of somebody for whom nothing is left since before a day. Without it, all of them. */
async function nothingLeft(pass: Pass, db: Db, table: ResolvedTable, rows: readonly Row[], cutoff: string): Promise<readonly Row[]> {
  if (pass.whose === null) return rows;
  const person = pass.whose.person.get(table.id);
  // Asked again for every portion: somebody may have come back since the last.
  const theirs = person === undefined ? [] : rows.filter((row) => row[person] !== null && row[person] !== undefined);
  if (theirs.length === 0) return [];
  const ended = await pass.whose.ended(db, theirs.map((row) => row[person!]));
  const out: Row[] = [];
  for (const row of theirs) {
    const day = ended.get(String(row[person!]));
    if (day === undefined || day >= cutoff) continue;
    row[ENDED] = day;
    out.push(row);
  }
  return out;
}

/** A row as it is said: by its key and the day it counts from, so that a later row under the number of a deleted one is another. */
function lineOf(pass: Pass, table: ResolvedTable, row: Row): string {
  const day = row[DAY];
  return saidRow(pass.going.name, table.id, pkLabel(table, row), day instanceof Date ? day.toISOString() : String(day));
}

/** Of these rows of nobody who has something left, those that should have gone before the class was last gone over. */
async function lateAmong(pass: Pass, db: Db, table: ResolvedTable, rows: readonly Row[]): Promise<Set<string>> {
  const { seen } = pass.going;
  const late = new Set((await dueOf(pass, db, table, rows, table.primaryKey, seen)).map((row) => pkLabel(table, row)));
  return new Set(rows.filter((row) => pass.whose === null || (row[ENDED] as string) < seen).map((row) => pkLabel(table, row)).filter((label) => late.has(label)));
}

/** Of these rows, those that may go tonight: they were said and their day has come, or they fell due in the ordinary way. */
async function mayGoAmong(pass: Pass, db: Db, table: ResolvedTable, rows: readonly Row[]): Promise<Row[]> {
  if (rows.length === 0) return [];
  const { free, today, said, clear } = pass.going;
  const days = said === null ? new Map<string, string>() : await said(rows.map((row) => lineOf(pass, table, row)));
  const told = new Set<Row>();
  const others = new Set<Row>();
  for (const row of rows) {
    const day = days.get(lineOf(pass, table, row));
    if (day === undefined) others.add(row);
    else if (day <= today) told.add(row);
  }
  const late = free ? await lateAmong(pass, db, table, [...others]) : null;
  return rows.filter((row) => told.has(row) || (late !== null && others.has(row) && !late.has(pkLabel(table, row)) && (clear === null || clear.has(lineOf(pass, table, row)))));
}

/** Of these rows, those nobody was told of, and which of them go only once somebody was. */
async function unsaidAmong(pass: Pass, db: Db, table: ResolvedTable, rows: readonly Row[]): Promise<{ unsaid: Row[]; toSay: Set<string> }> {
  if (rows.length === 0) return { unsaid: [], toSay: new Set() };
  const { free, said } = pass.going;
  const days = said === null ? new Map<string, string>() : await said(rows.map((row) => lineOf(pass, table, row)));
  const unsaid = rows.filter((row) => !days.has(lineOf(pass, table, row)));
  return { unsaid, toSay: free ? await lateAmong(pass, db, table, unsaid) : new Set(unsaid.map((row) => pkLabel(table, row))) };
}

/** What is left where it is of a portion, and why. */
interface Left {
  free: Row[];
  stays: Set<string>;
  by: Set<string>;
  waits: Set<string>;
  waitsFor: Set<string>;
  tied: Set<string>;
}

/**
 * Of these rows, the ones that may go: nothing that is kept points at them. The others are left, for one of three
 * reasons: a hold, which needs no word; a row that goes in its own time (`waits`), of the class itself or of another; or
 * a row that never goes by itself (`stays`).
 */
async function sortOut(pass: Pass, round: Round, db: Db, holds: HoldsNow, letting: LettingGo, rows: readonly Row[]): Promise<Left> {
  const { table } = letting;
  const out: Left = { free: [...rows], stays: new Set(), by: new Set(), waits: new Set(), waitsFor: new Set(), tied: new Set() };
  const single = singleOf(table);
  if (single === undefined || rows.length === 0) return out;
  const keys = rows.map((row) => row[single]);
  const kept = new Set<string>();
  const notTied = new Set<string>();
  const waits = new Map<string, Set<string>>();
  const timed = new Map<string, { table: ResolvedTable; blockers: Blocker[] }>();
  const stay = (one: Blocker): void => {
    out.stays.add(one.key);
    out.by.add(one.table.id);
  };
  for (const one of await blockersOf(letting, db, keys, pass.goesBy, holds)) {
    kept.add(one.key);
    if (one.onHold) {
      notTied.add(one.key);
      continue;
    }
    if (one.row === null || one.table.primaryKey.length === 0 || round.stuck.get(one.table.id)?.has(pkLabel(one.table, one.row)) === true) {
      stay(one);
      continue;
    }
    const more = timed.get(one.table.id) ?? { table: one.table, blockers: [] };
    more.blockers.push(one);
    timed.set(one.table.id, more);
  }
  // A row with a day of its own goes in its time. One without a day never does, and keeps what it hangs on.
  for (const { table: child, blockers } of timed.values()) {
    const childRows = blockers.map((one) => one.row!);
    const dated = await dueAmong(pass, db, child, childRows, '9999-12-31');
    const own = pass.order.some((one) => one.id === child.id);
    const now = own ? await dueAmong(pass, db, child, childRows, pass.cutoff) : new Set<string>();
    const by = new Map<string, Set<string>>();
    for (const one of blockers) by.set(one.key, (by.get(one.key) ?? new Set()).add(pkLabel(child, one.row!)));
    const both = own ? new Set<string>() : await heldBothWays(letting, db, pass.view, child, by, keys);
    for (const one of blockers) {
      const label = pkLabel(child, one.row!);
      if (!now.has(label)) notTied.add(one.key);
      if (!dated.has(label) || both.has(one.key)) stay(one);
      else waits.set(one.key, (waits.get(one.key) ?? new Set()).add(child.id));
    }
  }
  for (const [key, tables] of waits) {
    if (out.stays.has(key)) continue;
    out.waits.add(key);
    for (const one of tables) out.waitsFor.add(one);
    if (!notTied.has(key)) out.tied.add(key);
  }
  out.free = rows.filter((row) => !kept.has(String(row[single])));
  return out;
}

/** Of these rows, the ones that are due before a day, one day or never. */
async function dueAmong(pass: Pass, db: Db, table: ResolvedTable, rows: readonly Row[], cutoff: string): Promise<Set<string>> {
  const out = new Set<string>();
  const single = singleOf(table);
  const goes = pass.goesBy.get(table.id);
  if (single === undefined || goes === undefined) return out;
  const { dynamic } = db;
  for (let at = 0; at < rows.length; at += PAGE) {
    const keys = rows.slice(at, at + PAGE).map((row) => row[single]);
    let base = db.selectFrom(table.id as never).select(dynamic.ref(single) as never).where(dynamic.ref(single) as never, 'in', keys as never) as Query;
    if (goes.person !== undefined) base = base.where(dynamic.ref(goes.person) as never, 'is not', null as never) as Query;
    const due = whereDue(db, pass.view, table, base, goes.from, cutoff);
    for (const row of due === null ? [] : ((await due.execute()) as Row[])) out.add(pkLabel(table, row));
  }
  return out;
}

/** What one transaction did. */
interface Took extends Left {
  /** How many of the rows are still due: one may have been changed or deleted since the page was read. */
  due: number;
  /** Those that are due and did not go, as they would have been said. */
  still: string[];
  /** Those that went and may have been said: that is done with. */
  done: string[];
  gone: number;
  emptied: Map<string, number>;
  files: string[];
}

/** One transaction, under the lock that placing a hold takes. */
const under = <T>(pass: Pass, about: readonly OwnRows[], run: (tx: Db, holds: HoldsNow) => Promise<T>): Promise<T> =>
  ownWrite(pass.meta, pass, about, (around) =>
    retryLockRace(() => withNamedLocks({ db: pass.db, dialect: pass.dialect }, [holdsLock(pass.connectionId)], (tx) => around(tx, async () => run(tx, await pass.holds())))),
  );

/** What letting rows of a table go moves of rows that stay: the links to them, and what a class empties. Without `rows`, looked for among all the sample's. */
function movedBy(pass: Pass, letting: LettingGo, rows?: readonly Row[]): OwnRows[] {
  const { table } = letting;
  const single = singleOf(table);
  const keys = single === undefined ? undefined : rows?.map((row) => row[single]);
  const empties = emptiesOf(pass, table);
  if (empties.length > 0) return [{ table, set: new Set(empties), ...(keys === undefined ? {} : { where: { column: single!, values: keys } }) }];
  const among = (link: string) => (keys === undefined ? {} : { where: { column: link, values: keys } });
  return [
    ...letting.inbound.filter((link) => link.nullable).map((link): OwnRows => ({ table: link.table, set: new Set([link.column]), ...among(link.column) })),
    ...letting.released.flatMap((link): OwnRows[] => {
      const outbox = pass.view.linkTable(link.outbox);
      return outbox === null ? [] : [{ table: outbox, set: new Set([link.link, link.status, link.skipReason, link.error].filter((name): name is string => name !== undefined)), ...among(link.link) }];
    }),
  ];
}

/** Before rows go, or lose what they hold: the copies of a class that leaves none, and their files written down as leaving. Answers the files. */
async function ahead(pass: Pass, tx: Db, table: ResolvedTable, rows: readonly Row[]): Promise<string[]> {
  if (rows.length === 0) return [];
  const labels = rows.map((row) => pkLabel(table, row));
  const empties = emptiesOf(pass, table);
  if (pass.whose !== null) {
    await removedRowsRepo(pass.meta).forget(pass.connectionId, table.id, labels);
    await scrubHalfMadeRows(pass.meta, pass.connectionId, empties.length === 0 ? table : { id: table.id, columns: new Map(empties.map((name) => [name, table.columns.get(name)!])) }, labels);
  }
  const single = singleOf(table);
  if (pass.files === undefined || single === undefined) return [];
  // Read whole while they are there: what a row says is how its files are found.
  const whole = (await tx.selectFrom(table.id as never).selectAll().where(tx.dynamic.ref(single) as never, 'in', rows.map((row) => row[single]) as never).execute()) as Row[];
  const going = await pass.files.goingWith({
    connectionId: pass.connectionId,
    table: table.id,
    rows: whole.map((row) => ({ entity: { connectionId: pass.connectionId, table: table.id, pk: { [single]: row[single] }, label: pkLabel(table, row) }, row })),
    ruled: ruledBlocksOf(table.columns.values()),
    ...(empties.length === 0 ? {} : { only: new Set(empties) }),
  });
  const marks = new Map<string, string[]>();
  for (const { id, column } of going) {
    const mark = empties.length > 0 && column !== null ? withColumn(column) : WITH_ROW;
    marks.set(mark, [...(marks.get(mark) ?? []), id]);
  }
  for (const [mark, ids] of marks) await filesRepo(pass.meta).setLeaving(ids, mark);
  return going.map((one) => one.id);
}

/** These rows as they are now, those that are due before a day. */
async function dueOf(pass: Pass, db: Db, table: ResolvedTable, rows: readonly Row[], columns: readonly string[], cutoff: string): Promise<Row[]> {
  const due = dueRows(pass, db, table, columns, cutoff);
  if (due === null || rows.length === 0) return [];
  const { dynamic } = db;
  const single = singleOf(table);
  const named =
    single !== undefined
      ? due.where(dynamic.ref(single) as never, 'in', rows.map((row) => row[single]) as never)
      : due.where((eb) => eb.or(rows.map((row) => eb.and(table.primaryKey.map((key) => eb(dynamic.ref(key) as never, '=', row[key] as never))))));
  return (await named.execute()) as Row[];
}

/** A portion of a table's due rows: those that may go, gone or emptied, all in one transaction. */
const take = (pass: Pass, round: Round, letting: LettingGo, rows: readonly Row[]): Promise<Took> =>
  under(pass, movedBy(pass, letting, rows), async (tx, holds) => {
    const { table } = letting;
    const now = await dueOf(pass, tx, table, rows, columnsOf(pass, holds, table), pass.cutoff);
    const due = now.length;
    const { mine, held } = await letBy(pass, tx, holds, table, now, pass.cutoff);
    const deletes = pass.entry.then === 'delete';
    const left = deletes ? await sortOut(pass, round, tx, holds, letting, mine) : { free: mine, stays: new Set<string>(), by: new Set<string>(), waits: new Set<string>(), waitsFor: new Set<string>(), tied: new Set<string>() };
    left.free = await mayGoAmong(pass, tx, table, left.free);
    // Due, and not going: what was said of it stands.
    const goes = new Set(left.free);
    const still = pass.going.said === null ? [] : [...held, ...mine].filter((row) => !goes.has(row)).map((row) => lineOf(pass, table, row));
    const done = pass.going.said === null ? [] : left.free.map((row) => lineOf(pass, table, row));
    if (left.free.length === 0) return { ...left, still, done, due, gone: 0, emptied: new Map(), files: [] };
    const files = await ahead(pass, tx, table, left.free);
    if (!deletes) {
      const nothing = Object.fromEntries(emptiesOf(pass, table).map((name) => [name, null]));
      for (const row of left.free) {
        let statement = tx.updateTable(table.id as never).set(nothing as never);
        for (const key of table.primaryKey) statement = statement.where(tx.dynamic.ref(key) as never, '=', row[key] as never);
        await statement.execute();
      }
      return { ...left, still, done, due, gone: left.free.length, emptied: new Map(), files };
    }
    const single = singleOf(table);
    let emptied = new Map<string, number>();
    if (single !== undefined) {
      const keys = left.free.map((row) => row[single]);
      emptied = await emptyLinks(letting, tx, keys);
      if (letting.inbound.some((link) => link.table.id === table.id && link.nullable)) await untie(pass.view, tx, table, keys, new Map([[table.id, keys]]));
    }
    const settle = await holdTotals(pass.totals(table), tx, pass.dialect, left.free, holds);
    const gone = await deleteRows(tx, table, left.free);
    await settle();
    return { ...left, still, done, due, gone, emptied, files };
  });

/** What a transaction did, once it is done: counted, and its files in the bin. */
async function settle(pass: Pass, round: Round, tableId: string, took: Pick<Took, 'gone' | 'emptied' | 'files' | 'done'>): Promise<void> {
  const { tally } = pass;
  tally.count += took.gone;
  plus(tally.unsaid.rows, tableId, took.gone);
  for (const [emptied, count] of took.emptied) plus(tally.unsaid.emptied, emptied, count);
  // They are written down as leaving: one that fails here goes the next night.
  if (took.files.length > 0) await filesRepo(pass.meta).binLeaving(took.files, pass.at).catch((error: unknown) => pass.log?.warn({ err: error, table: tableId }, 'retention sweep: the files of deleted rows are not in the bin yet; the next night puts them there'));
  // One left behind names a row that is not there, and nothing else.
  if (took.done.length > 0) await recordsSaidRepo(pass.meta).drop(took.done).catch((error: unknown) => pass.log?.warn({ err: error, table: tableId }, 'retention sweep: what was said of rows that are gone could not be forgotten'));
  if (Date.now() - round.saidAt < SAY_EVERY_MS) return;
  round.saidAt = Date.now();
  await sayUnsaid(pass);
}

/** Writes down what went since the last time. */
export async function sayUnsaid(pass: Pass): Promise<void> {
  const { unsaid } = pass.tally;
  if (unsaid.rows.size === 0) return;
  await pass.say(unsaid);
  pass.tally.unsaid = nothingUnsaid();
}

/** One table of the class, a portion after another, from `from` up to `until`. Answers where the night ended in it; null when it is done. */
async function goOver(pass: Pass, round: Round, table: ResolvedTable, from: From, until: From | null): Promise<From | null> {
  const { tally, pace } = pass;
  if (table.primaryKey.length === 0) throw new Error(`"${table.id}" has no primary key, so its rows cannot be named one by one.`);
  const letting = lettingOf(pass, table);
  const last = lastFirst(pass, table);
  const single = singleOf(table);
  const portion = portionOf();
  const leave = (left: Took): void => {
    for (const line of left.still) tally.left.add(line);
    tally.stays += left.stays.size;
    for (const one of left.by) tally.by.add(one);
    for (const key of left.stays) among(round.stuck, table.id).add(key);
    tally.waits += left.waits.size;
    for (const one of left.waitsFor) tally.waitsFor.add(one);
    for (const key of left.tied) round.tied.push({ table, key });
  };
  // Without a key of one column: what stays is first in the order, so the next page starts past it.
  const reached: From = { ...from };
  /** Of a key with several columns, how many rows `until` leaves to go over. */
  let left = until === null || single !== undefined ? Infinity : until.skip - from.skip;
  let inARow = 0;
  for (;;) {
    const started = Date.now();
    let due = dueRows(pass, pass.db, table, columnsOf(pass, await pass.holds(), table), pass.cutoff);
    if (due === null) return null;
    if (single !== undefined && until?.after !== undefined) due = due.where(pass.db.dynamic.ref(single) as never, last ? '>=' : '<=', until.after as never) as Query;
    const whole = await pageOf(pass.db, table, due, from, last);
    const page = whole.slice(0, Math.min(whole.length, left));
    left -= page.length;
    await pace.rest(Date.now() - started);
    for (let at = 0; at < page.length; ) {
      if (round.begun && pace.late()) {
        tally.late = true;
        return reached;
      }
      round.begun = true;
      const rows = page.slice(at, at + portion.size());
      at += rows.length;
      const began = Date.now();
      let took: Took | null = null;
      try {
        took = await take(pass, round, letting, rows);
        inARow = 0;
      } catch {
        // Which of them it was is found below, a row at a time.
      }
      portion.took(rows.length, Date.now() - began);
      await pace.rest(Date.now() - began);
      if (took !== null) {
        leave(took);
        await settle(pass, round, table.id, took);
        from.skip += took.due - took.free.length;
        Object.assign(reached, { skip: from.skip, ...(single === undefined ? {} : { after: rows.at(-1)![single] }) });
        continue;
      }
      for (const row of rows) {
        const one = Date.now();
        try {
          const alone = await take(pass, round, letting, [row]);
          leave(alone);
          await settle(pass, round, table.id, alone);
          from.skip += alone.due - alone.free.length;
          inARow = 0;
        } catch (error) {
          from.skip += 1;
          tally.left.add(lineOf(pass, table, row));
          if (isKeyRefusal(error) || readDbRefusal(error, table) !== null) {
            tally.stays += 1;
            among(round.stuck, table.id).add(pkLabel(table, row));
            inARow = 0;
          } else {
            tally.error ??= error;
            inARow += 1;
            if (inARow >= GIVE_UP_AFTER) throw new Error('The rows could not be deleted, one after another.', { cause: error });
          }
        }
        await pace.rest(Date.now() - one);
      }
      Object.assign(reached, { skip: from.skip, ...(single === undefined ? {} : { after: rows.at(-1)![single] }) });
    }
    if (page.length < PAGE) return null;
  }
}

/** The rows, by table, that hold one another in a circle with this one, when all of them are due and nothing else keeps one; null otherwise. */
async function circleOf(pass: Pass, tx: Db, holds: HoldsNow, seed: { table: ResolvedTable; key: unknown }): Promise<Map<string, Row[]> | null> {
  const own = new Map(pass.order.map((table) => [table.id, table]));
  const seen = new Map<string, Row[]>();
  const known = new Set<string>();
  let next = new Map<string, Map<string, unknown>>([[seed.table.id, new Map([[String(seed.key), seed.key]])]]);
  while (next.size > 0) {
    const after = new Map<string, Map<string, unknown>>();
    for (const [tableId, wanted] of next) {
      const table = own.get(tableId);
      const single = table === undefined ? undefined : singleOf(table);
      if (table === undefined || single === undefined) return null;
      const due = dueRows(pass, tx, table, columnsOf(pass, holds, table), pass.cutoff);
      if (due === null) return null;
      const rows = (await due.where(tx.dynamic.ref(single) as never, 'in', [...wanted.values()] as never).execute()) as Row[];
      if (rows.length < wanted.size || (await letBy(pass, tx, holds, table, rows, pass.cutoff)).mine.length < rows.length || (await mayGoAmong(pass, tx, table, rows)).length < rows.length) return null;
      for (const row of rows) known.add(`${tableId}\u0000${String(row[single])}`);
      seen.set(tableId, [...(seen.get(tableId) ?? []), ...rows]);
      if (known.size > CIRCLE_MOST) return null;
      for (const one of await blockersOf(lettingOf(pass, table), tx, rows.map((row) => row[single]), pass.goesBy, holds)) {
        const from = own.get(one.table.id);
        const key = from === undefined || one.row === null || one.onHold ? undefined : singleOf(from);
        if (key === undefined) return null;
        const value = one.row![key];
        if (known.has(`${one.table.id}\u0000${String(value)}`)) continue;
        after.set(one.table.id, (after.get(one.table.id) ?? new Map<string, unknown>()).set(String(value), value));
      }
    }
    next = after;
  }
  return seen;
}

/** Rows that only wait for one another, all of them due, go together: a thread that names its last message, whose messages name the thread. */
async function takeCircles(pass: Pass, round: Round): Promise<void> {
  const tried = new Set<string>();
  for (const seed of round.tied) {
    if (tried.has(`${seed.table.id}\u0000${String(seed.key)}`)) continue;
    if (pass.pace.late()) {
      pass.tally.late = true;
      return;
    }
    const began = Date.now();
    try {
      const done = await under(pass, pass.order.flatMap((table) => movedBy(pass, lettingOf(pass, table))), async (tx, holds) => {
        const circle = await circleOf(pass, tx, holds, seed);
        if (circle === null) return null;
        const keys = new Map(pass.order.flatMap((table) => (circle.has(table.id) ? [[table.id, circle.get(table.id)!.map((row) => row[singleOf(table)!])] as const] : [])));
        const out: { tableId: string; gone: number; emptied: Map<string, number>; files: string[]; done: string[] }[] = [];
        const totals: (() => Promise<void>)[] = [];
        for (const table of pass.order) if (circle.has(table.id)) totals.push(await holdTotals(pass.totals(table), tx, pass.dialect, circle.get(table.id)!, holds));
        for (const table of pass.order) {
          const theirs = keys.get(table.id);
          if (theirs === undefined) continue;
          const files = await ahead(pass, tx, table, circle.get(table.id)!);
          const emptied = await emptyLinks(lettingOf(pass, table), tx, theirs);
          await untie(pass.view, tx, table, theirs, keys);
          out.push({ tableId: table.id, gone: 0, emptied, files, done: pass.going.said === null ? [] : circle.get(table.id)!.map((row) => lineOf(pass, table, row)) });
        }
        for (const one of out) one.gone = await deleteRows(tx, pass.order.find((table) => table.id === one.tableId)!, circle.get(one.tableId)!);
        for (const settle of totals) await settle();
        return { out, keys };
      });
      if (done !== null) {
        for (const [tableId, theirs] of done.keys) for (const key of theirs) tried.add(`${tableId}\u0000${String(key)}`);
        for (const one of done.out) await settle(pass, round, one.tableId, one);
      }
    } catch (error) {
      // Links that can't be empty, in a circle: the database takes none of them, and nothing here can.
      if (!isKeyRefusal(error)) throw error;
      pass.tally.waits -= 1;
      pass.tally.stays += 1;
      pass.tally.by.add(seed.table.id);
    }
    await pass.pace.rest(Date.now() - began);
  }
}

/** How far a night came: over all it was given (`whole`) or not, and where the next one starts; null: at the first row. */
export interface Reached {
  whole: boolean;
  at: Place | null;
}

/** The class's due rows, deleted or emptied, from `begin` up to `end`, as far as the night goes. */
export async function sweepClass(pass: Pass, begin: Place | null = null, end: Place | null = null): Promise<Reached> {
  const { tally } = pass;
  const saidAt = Date.now();
  const tables = tablesFrom(pass, begin);
  let after: Place | null = end;
  // Rows of one class that hang on one another free the next ones as they go.
  for (let n = 0; ; n += 1) {
    const before = tally.count;
    Object.assign(tally, { stays: 0, by: new Set(), waits: 0, waitsFor: new Set(), left: new Set() });
    const round: Round = { stuck: new Map(), tied: [], saidAt, begun: n > 0 };
    for (const table of tables) {
      const from = startOf(begin, table);
      const stopped = await goOver(pass, round, table, from, end?.table === table.id ? startOf(end, table) : null);
      // Cut short in a later round, every row was gone over once: the same part again, for those that others kept until now.
      if (stopped !== null) return { whole: false, at: n > 0 ? begin : behind(table, stopped) };
      if (end?.table === table.id) {
        // Where rows are counted off, those that went are not among them any more.
        if (singleOf(table) === undefined) after = behind(table, from);
        break;
      }
    }
    if (!pass.circular || n >= ROUNDS) return { whole: true, at: after };
    if (tally.count === before) await takeCircles(pass, round);
    if (tally.late) return { whole: false, at: begin };
    if (tally.count === before) return { whole: true, at: after };
  }
}

/** Rows by table, each by its key and as it is said. */
type Lines = ReadonlyMap<string, ReadonlyMap<string, string>>;

/** Rows as a person reads of them, and as they are written down. */
export function countedOf(...some: readonly Lines[]): Counted & { lines: string[] } {
  const rows = new Map<string, number>();
  const lines: string[] = [];
  for (const one of some) for (const [table, of] of one) {
    plus(rows, table, of.size);
    for (const line of of.values()) lines.push(line);
  }
  return { rows: lines.length, of: [...rows].map(([table, count]) => ({ table, rows: count })), lines };
}

/** What counting found. */
export interface Found {
  /** The rows nobody was told of that go only once somebody was. */
  toSay: Lines;
  /** With `while`: those nobody was told of that would go tonight in the ordinary way. */
  ordinary: Lines;
  /** How many rows it read. */
  read: number;
  reached: Reached;
}

/**
 * The rows due before a day that nobody was told of, and that would go if somebody was: every row nothing keeps, and
 * those that only wait for rows that go. Nothing is written. A night that ends first answers what it found, and where.
 */
export async function countToSay(pass: Pass, cutoff: string, begin: Place | null = null): Promise<Found> {
  const toSay = new Map<string, Map<string, string>>();
  const ordinary = new Map<string, Map<string, string>>();
  const put = (into: Map<string, Map<string, string>>, tableId: string, label: string, line: string): void => {
    const lines = into.get(tableId);
    if (lines === undefined) into.set(tableId, new Map([[label, line]]));
    else lines.set(label, line);
  };
  /** Rows others of the class hang on: which of them go decides about those. */
  const holding = new Set<string>();
  for (const table of pass.order) for (const link of inboundOf(pass.view, table)) if (pass.order.some((one) => one.id === link.table.id)) holding.add(link.table.id);
  const going = new Set<string>();
  const stays = new Set<string>();
  const waiting = new Map<string, string[]>();
  const spot = (tableId: string, key: string): string => `${tableId}\u0000${key}`;
  let read = 0;
  let reached: Reached = { whole: true, at: null };
  for (const table of tablesFrom(pass, begin)) {
    const letting = lettingOf(pass, table, pass.keptOn);
    const single = singleOf(table);
    for (const from = startOf(begin, table); ; from.skip += PAGE) {
      const started = Date.now();
      const holds = await pass.holds();
      const due = dueRows(pass, pass.db, table, columnsOf(pass, holds, table), cutoff);
      if (due === null) break;
      if (read > 0 && pass.pace.late()) {
        reached = { whole: false, at: behind(table, from) };
        break;
      }
      const page = await pageOf(pass.db, table, due, from, lastFirst(pass, table));
      read += page.length;
      const { mine } = await letBy(pass, pass.db, holds, table, page, cutoff);
      const { unsaid, toSay: late } = await unsaidAmong(pass, pass.db, table, mine);
      const lines = new Map(unsaid.map((row) => [pkLabel(table, row), row] as const).filter(([label]) => pass.whose !== null || late.has(label)).map(([label, row]) => [label, lineOf(pass, table, row)]));
      const kept = new Set<string>();
      if (pass.entry.then === 'delete' && single !== undefined && mine.length > 0) {
        for (const one of await blockersOf(letting, pass.db, mine.map((row) => row[single]), pass.goesBy, holds)) {
          const own = one.row !== null && !one.onHold && pass.order.some((other) => other.id === one.table.id);
          if (!own) kept.add(one.key);
          else {
            const holder = spot(one.table.id, pkLabel(one.table, one.row!));
            waiting.set(holder, [...(waiting.get(holder) ?? []), spot(table.id, one.key)]);
          }
        }
      }
      for (const row of mine) {
        const label = pkLabel(table, row);
        if (kept.has(label)) stays.add(spot(table.id, label));
        else {
          const line = lines.get(label);
          if (line !== undefined) put(late.has(label) ? toSay : ordinary, table.id, label, line);
          if (holding.has(table.id)) going.add(spot(table.id, label));
        }
      }
      await pass.pace.rest(Date.now() - started);
      if (page.length < PAGE) break;
    }
    if (!reached.whole) break;
  }
  // Whoever hangs on a row that stays, stays: from the rows that hold others and do not go themselves.
  const open = [...waiting.keys()].filter((holder) => !going.has(holder));
  const seen = new Set(open);
  while (open.length > 0) {
    for (const one of waiting.get(open.pop()!) ?? []) {
      if (seen.has(one)) continue;
      seen.add(one);
      open.push(one);
      const cut = one.indexOf('\u0000');
      if (!stays.has(one)) for (const lines of [toSay, ordinary]) lines.get(one.slice(0, cut))?.delete(one.slice(cut + 1));
    }
  }
  return { toSay, ordinary, read, reached };
}

/** How many rows the class's tables hold. */
export async function rowsOf(pass: Pass): Promise<number> {
  let rows = 0;
  for (const table of pass.order) rows += Number(((await pass.db.selectFrom(table.id as never).select(sql<number>`count(*)`.as('n') as never).executeTakeFirst()) as { n?: unknown } | undefined)?.n ?? 0);
  return rows;
}
