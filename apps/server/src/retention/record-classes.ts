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
 * Each class that took or emptied rows is one line in the audit log, with how
 * many and never whose.
 */
import type { RecordClass } from '@adminium/manifest';
import { appTablesRepo, auditRepo, connectionTenantConfig, isRowHeld, manifestsRepo, removedRowsRepo, recordPeriodsRepo, type CredentialCrypto, type HeldKeys, type MetaDb, type SweepClasses } from '@adminium/meta';
import { sql, type Kysely, type SelectQueryBuilder } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { pkLabel } from '../crud/records.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { scrubHalfMadeRows } from '../privacy/erase-meta.js';
import type { NotifyOptions } from '../notifications/notify.js';
import { mayGoTonight, printOf } from './counted-first.js';
import { personHeld, type Held, type HeldClock } from './held.js';

const BATCH = 500;

export interface ClassSweepDeps {
  meta: MetaDb;
  crypto: CredentialCrypto;
  manager: Pick<ConnectionManager, 'data'>;
  log?: { warn: (object: unknown, message: string) => void } | undefined;
  /** Where a notice is shown at once to somebody who is looking. */
  hub?: NotifyOptions['hub'];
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

/** One table of a class. Answers how many rows it dealt with, or with `count` how many it would. */
async function sweepTable(meta: MetaDb, db: Db, view: SnapshotView, table: ResolvedTable, entry: RecordClass, connectionId: string, cutoff: string, held: HeldKeys, gone: { person: string; mayGo: (person: unknown) => Promise<boolean> } | null, count = false): Promise<number> {
  if (table.primaryKey.length === 0) throw new Error(`"${table.id}" has no primary key, so its rows cannot be named one by one.`);
  const empties = entry.then === 'empty' ? (entry.empties ?? []).filter((name) => table.columns.has(name)) : [];
  if (entry.then === 'empty' && empties.length === 0) return 0;
  let dealt = 0;
  // What is held stays first in the order, so the next page starts past it.
  let kept = 0;
  for (;;) {
    let base = db.selectFrom(table.id as never).select([...new Set([...table.primaryKey, ...(gone === null ? [] : [gone.person])])].map((key) => db.dynamic.ref(key)) as never) as Query;
    // An emptied row is finished: it is not asked about again.
    if (empties.length > 0) base = base.where((eb) => eb.or(empties.map((name) => eb(db.dynamic.ref(name) as never, 'is not', null)))) as Query;
    const due = whereDue(db, view, table, base, entry.keep.from, cutoff);
    if (due === null) throw new Error(`"${table.id}": the period's path cannot be followed.`);
    let ordered = due;
    for (const key of table.primaryKey) ordered = ordered.orderBy(db.dynamic.ref(key) as never) as Query;
    const page = (await ordered.limit(BATCH).offset(kept).execute()) as Record<string, unknown>[];
    if (page.length === 0) return dealt;
    const going: Record<string, unknown>[] = [];
    for (const row of page) {
      if (isRowHeld(held, connectionId, table.id, pkLabel(table, row))) continue;
      const person = gone === null ? undefined : row[gone.person];
      if (gone !== null && (person === null || person === undefined || !(await gone.mayGo(person)))) continue;
      going.push(row);
    }
    if (count) {
      dealt += going.length;
      kept += page.length;
      if (page.length < BATCH) return dealt;
      continue;
    }
    kept += page.length - going.length;
    // Its copies first: stopped in between, the row is still there for the next night, and nothing is left behind it.
    if (gone !== null && going.length > 0) {
      const keys = going.map((row) => pkLabel(table, row));
      await removedRowsRepo(meta).forget(connectionId, table.id, keys);
      await scrubHalfMadeRows(meta, connectionId, entry.then === 'delete' ? table : { id: table.id, columns: new Map(empties.map((name) => [name, table.columns.get(name)!])) }, keys);
    }
    for (const row of going) {
      const pk = Object.entries(Object.fromEntries(table.primaryKey.map((key) => [key, row[key]])));
      if (entry.then === 'delete') {
        let statement = db.deleteFrom(table.id as never);
        for (const [key, value] of pk) statement = statement.where(db.dynamic.ref(key) as never, '=', value as never);
        await statement.execute();
      } else {
        let statement = db.updateTable(table.id as never).set(Object.fromEntries(empties.map((name) => [name, null])) as never);
        for (const [key, value] of pk) statement = statement.where(db.dynamic.ref(key) as never, '=', value as never);
        await statement.execute();
      }
      dealt += 1;
    }
    if (page.length < BATCH) return dealt;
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
    const classes = (install.document as { recordClasses?: readonly RecordClass[] }).recordClasses ?? [];
    const connectionId = install.row.connectionId;
    if (classes.length === 0 || connectionId === null) continue;
    for (const entry of classes) {
      const name = `${connectionId}/${install.row.manifestKey}/${entry.key}`;
      if (only !== undefined && !only.has(name)) continue;
      if (entry.then === 'bundle' && deps.bundle === undefined) {
        out[name] = { action: 'bundle', count: 0, failed: false };
        continue;
      }
      try {
        const period = periods.get(name) ?? entry.keep;
        const cutoff = cutoffDay(at, period.n, period.unit);
        if (entry.then === 'bundle') {
          const done = await deps.bundle!({ connectionId, appKey: install.row.manifestKey, cutoff, held, at });
          out[name] = { action: 'bundle', count: done.count, failed: done.failed > 0 };
          continue;
        }
        const view = await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true });
        const real = await appTablesRepo(deps.meta).realNames(connectionId, install.row.manifestKey);
        const { db } = await deps.manager.data(connectionId);
        const tableOf = (ref: string): ResolvedTable | null => (real[ref] === undefined ? null : view.linkTable(real[ref]!));
        const mayGo =
          entry.keep.while === undefined ? null : letGo(db as unknown as Db, view, entry, tableOf, cutoff, { now: at, timezone: (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC' });
        const pass = async (counting: boolean): Promise<number> => {
          let rows = 0;
          for (const ref of entry.tables) {
            const table = tableOf(ref);
            if (table === null) continue;
            const person = entry.person?.[ref];
            if (mayGo !== null && (person === undefined || !table.columns.has(person))) throw new Error(`"${table.id}" does not say whose its rows are.`);
            rows += await sweepTable(deps.meta, db as unknown as Db, view, table, entry, connectionId, cutoff, held, mayGo === null ? null : { person: person!, mayGo }, counting);
          }
          return rows;
        };
        if (entry.keep.while !== undefined) {
          const due = await pass(true);
          let total = 0;
          for (const ref of entry.tables) {
            const table = tableOf(ref);
            if (table === null) continue;
            const counted = (await (db as unknown as Db).selectFrom(table.id as never).select(sql<number>`count(*)`.as('n') as never).executeTakeFirst()) as { n?: unknown } | undefined;
            total += Number(counted?.n ?? 0);
          }
          const counted = { name, print: printOf(install.row.id, entry, period), connectionId, app: install.row.manifestKey, entry, tables: tablesRead(view, entry, tableOf), due, total };
          if (!(await mayGoTonight(deps, counted, at))) {
            out[name] = { action: entry.then, count: 0, failed: false };
            continue;
          }
        }
        const count = await pass(false);
        out[name] = { action: entry.then, count, failed: false };
        if (count > 0) await auditSweep(deps.meta, { connectionId, app: install.row.manifestKey, entry, count }, at);
      } catch (error) {
        deps.log?.warn({ err: error, class: name }, 'retention sweep: a record class failed');
        out[name] = { action: entry.then, count: 0, failed: true };
      }
    }
  }
  return out;
}
