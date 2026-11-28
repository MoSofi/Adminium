// SPDX-License-Identifier: AGPL-3.0-only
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
 */
import type { RecordClass } from '@adminium/manifest';
import { appTablesRepo, isRowHeld, manifestsRepo, recordPeriodsRepo, type CredentialCrypto, type HeldKeys, type MetaDb, type SweepClasses } from '@adminium/meta';
import { sql, type Kysely, type SelectQueryBuilder } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { pkLabel } from '../crud/records.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';

const BATCH = 500;

export interface ClassSweepDeps {
  meta: MetaDb;
  crypto: CredentialCrypto;
  manager: Pick<ConnectionManager, 'data'>;
  log?: { warn: (object: unknown, message: string) => void } | undefined;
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
      if (starts.includes(ref)) {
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

/** One table of a class. Answers how many rows it dealt with. */
async function sweepTable(db: Db, view: SnapshotView, table: ResolvedTable, entry: RecordClass, connectionId: string, cutoff: string, held: HeldKeys): Promise<number> {
  if (table.primaryKey.length === 0) throw new Error(`"${table.id}" has no primary key, so its rows cannot be named one by one.`);
  const empties = entry.then === 'empty' ? (entry.empties ?? []).filter((name) => table.columns.has(name)) : [];
  if (entry.then === 'empty' && empties.length === 0) return 0;
  let dealt = 0;
  // What is held stays first in the order, so the next page starts past it.
  let kept = 0;
  for (;;) {
    let base = db.selectFrom(table.id as never).select(table.primaryKey.map((key) => db.dynamic.ref(key)) as never) as Query;
    // An emptied row is finished: it is not asked about again.
    if (empties.length > 0) base = base.where((eb) => eb.or(empties.map((name) => eb(db.dynamic.ref(name) as never, 'is not', null)))) as Query;
    const due = whereDue(db, view, table, base, entry.keep.from, cutoff);
    if (due === null) throw new Error(`"${table.id}": the period's path cannot be followed.`);
    let ordered = due;
    for (const key of table.primaryKey) ordered = ordered.orderBy(db.dynamic.ref(key) as never) as Query;
    const page = (await ordered.limit(BATCH).offset(kept).execute()) as Record<string, unknown>[];
    if (page.length === 0) return dealt;
    const going = page.filter((row) => !isRowHeld(held, connectionId, table.id, pkLabel(table, row)));
    kept += page.length - going.length;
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
        let count = 0;
        for (const ref of entry.tables) {
          const table = real[ref] === undefined ? null : view.linkTable(real[ref]!);
          if (table === null) continue;
          count += await sweepTable(db as unknown as Db, view, table, entry, connectionId, cutoff, held);
        }
        out[name] = { action: entry.then, count, failed: false };
      } catch (error) {
        deps.log?.warn({ err: error, class: name }, 'retention sweep: a record class failed');
        out[name] = { action: entry.then, count: 0, failed: true };
      }
    }
  }
  return out;
}
