// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CLASS SWEEP: what an app said it keeps for a period, dealt with when the
 * period is over.
 *
 * Each class is one try: a class that fails is reported and the others go on,
 * and a retry runs only what failed. It is safe to repeat, because what it did
 * is gone or already empty. A held person's rows are skipped, whatever the
 * class says. `bundle` classes are the leave engine's own step, and are only
 * counted as such here.
 *
 * A row is due when `keep.from`, followed through its links to a date, is
 * older than the period. An empty value on the way means never due.
 */
import type { RecordClass } from '@adminium/manifest';
import { appTablesRepo, isRowHeld, manifestsRepo, recordPeriodsRepo, type HeldKeys, type MetaDb, type SweepClasses } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { pkLabel } from '../crud/records.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';

const BATCH = 500;

export interface ClassSweepDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  log?: { warn: (object: unknown, message: string) => void } | undefined;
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

type Db = Kysely<SourceDatabase>;
type Query = ReturnType<Db['selectFrom']>;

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
  for (const install of await manifestsRepo(deps.meta).list('app')) {
    const classes = (install.document as { recordClasses?: readonly RecordClass[] }).recordClasses ?? [];
    const connectionId = install.row.connectionId;
    if (classes.length === 0 || connectionId === null) continue;
    for (const entry of classes) {
      const name = `${connectionId}/${install.row.manifestKey}/${entry.key}`;
      if (only !== undefined && !only.has(name)) continue;
      if (entry.then === 'bundle') {
        out[name] = { action: 'bundle', count: 0, failed: false };
        continue;
      }
      try {
        const period = periods.get(name) ?? entry.keep;
        const cutoff = cutoffDay(at, period.n, period.unit);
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
