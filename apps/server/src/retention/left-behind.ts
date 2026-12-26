// SPDX-License-Identifier: MIT
/**
 * WHAT AN ADD-ON STILL HOLDS OF A PERSON WHEN THE ROW IT WAS MADE OF IS GONE.
 *
 * An order goes in its class's time, or somebody deletes it. The add-on it was
 * handed to keeps its own row: a stop with a name and a door that nobody needs
 * and no order leads to. So a class that deletes the rows of a table also lets
 * go of what a posting of that table left behind (`copies` of a `people` entry
 * that name the posting): what the add-on lists as the person's is emptied, or
 * deleted where it says so, as an erasure does it.
 *
 * BY THE CLASS'S OWN PERIOD, counted from the day the row was last handed over:
 * nobody can say any more which day the row itself counted from. Not of
 * somebody on hold: while there is one, a copy goes only when it is certainly
 * somebody else's (`whose-copy.ts`), and one in doubt is counted for the
 * owner. (A class that waits for its person, `while`, has no table that posts.)
 *
 * A ROW TWO SOURCES ARE ON (two orders in one stop) goes with the last of them:
 * the store knows which others were put into it (`shared_rows`), and it stays
 * while one of these is there, or was handed over since. A row linked to one
 * that goes, and made of a source of its own, has its own turn.
 *
 * Where the row is still there its copy stays too, however old.
 */
import type { Dialect } from '@adminium/engine';
import { sharedRowsRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { withNamedLocks } from '../crud/capacity/locks.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import { leftBehind, postedColumns } from '../ledgers/copies-by-receipt.js';
import { rowKeyOf } from '../payments/payables.js';
import type { DeclaredPeopleTable } from '../people/declared.js';
import { linkColumnsOf } from '../privacy/copy-rows.js';
import { blankRow, pkOf } from '../privacy/erase-rows.js';
import type { ForgottenRow } from '../privacy/forget-choice.js';
import { filesOf, letGoOf } from '../privacy/let-go.js';
import { erasedNameOf } from '../privacy/sources.js';
import { holdsLock } from './hold-now.js';
import type { Pace } from './pace.js';
import { whoseCopies, type CopySource } from './whose-copy.js';

type Db = Kysely<SourceDatabase>;

/** The rows looked at in one transaction. */
const AT_A_TIME = 200;

export interface LeftBehindPass {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  db: Db;
  dialect: Dialect;
  view: SnapshotView;
  connectionId: string;
  /** The app's people entries on this database. */
  people: readonly DeclaredPeopleTable[];
  /** Every people entry on this database. */
  everybody: readonly DeclaredPeopleTable[];
  /** The class's tables. */
  tables: ReadonlySet<string>;
  cutoff: string;
  pace: Pace;
  at: number;
  failed: (error: unknown, what: string) => void;
}

export interface LeftBehindDone {
  /** How many rows went, by table. */
  gone: Map<string, number>;
  /** How many stay because they may be somebody's who is on hold, by table. */
  doubt: Map<string, number>;
  /** Every one was looked at. */
  whole: boolean;
}

/** The other sources each of these rows is on, and whether one of them keeps it: it is there still, or its time has not come. */
async function othersOn(pass: LeftBehindPass, db: Db, table: ResolvedTable, rows: readonly Row[]): Promise<{ of: Map<Row, readonly CopySource[]>; keeps: Set<Row> }> {
  const byKey = await sharedRowsRepo(pass.meta).of(pass.connectionId, table.id, rows.map((row) => pkLabel(table, row)));
  const of = new Map(rows.map((row) => [row, byKey.get(pkLabel(table, row)) ?? []]));
  const keeps = new Set<Row>();
  const all = [...byKey.values()].flat();
  const there = new Set<string>();
  for (const id of new Set(all.map((one) => one.table))) {
    const source = pass.view.linkTable(id);
    if (source === null) continue;
    const keys = [...new Set(all.flatMap((one) => (one.table === id ? [one.key] : [])))];
    // A key of several columns is not looked up: its row counts as there.
    if (source.primaryKey.length !== 1) for (const key of keys) there.add(`${id} ${key}`);
    else for (const row of (await db.selectFrom(source.id as never).select(db.dynamic.ref(source.primaryKey[0]!) as never).where(db.dynamic.ref(source.primaryKey[0]!) as never, 'in', keys as never).execute()) as Row[]) there.add(`${id} ${String(row[source.primaryKey[0]!])}`);
  }
  for (const [row, others] of of) if (others.some((one) => there.has(`${one.table} ${one.key}`) || new Date(one.at).toISOString().slice(0, 10) >= pass.cutoff)) keeps.add(row);
  return { of, keeps };
}

/** Lets go of them, for every posting of the class's tables, as far as the night goes. */
export async function clearLeftBehind(pass: LeftBehindPass): Promise<LeftBehindDone> {
  const { meta, view, connectionId } = pass;
  const out: LeftBehindDone = { gone: new Map(), doubt: new Map(), whole: true };
  const work = pass.people.flatMap((entry) => (entry.posted ?? []).filter((posted) => pass.tables.has(posted.source)).flatMap((posted) => posted.tables.filter((held) => held.receipt).map((held) => ({ entry, posted, held }))));
  if (work.length === 0) return out;
  const erasedName = await erasedNameOf(meta);
  for (const { entry, posted, held } of work) {
    for (let after: unknown; ; ) {
      if (pass.pace.late()) return { ...out, whole: false };
      const doubt: string[] = [];
      const began = Date.now();
      const done = await withNamedLocks({ db: pass.db, dialect: pass.dialect }, [holdsLock(connectionId)], async (tx) => {
        const db = tx as unknown as Db;
        const found = await leftBehind({
          db,
          view,
          posted,
          held,
          tableOf: (id) => view.linkTable(id),
          before: pass.cutoff,
          after,
          limit: AT_A_TIME,
          mayGo: async (sourceOf) => {
            const table = view.linkTable(held.table)!;
            const { of, keeps } = await othersOn(pass, db, table, [...sourceOf.keys()]);
            const rows = [...sourceOf].flatMap(([row, key]) => (keeps.has(row) ? [] : [{ row, sources: [{ table: posted.source, key }, ...of.get(row)!] }]));
            const whose = await whoseCopies({ ...pass, db, entry, posted, held, table, rows, linked: false });
            doubt.push(...[...whose.values()].flatMap((one) => (one === 'doubt' ? [table.id] : [])));
            return new Set([...whose].flatMap(([row, one]) => (one === 'another' ? [row] : [])));
          },
          mayGoAlong: async (listed, rows) => {
            const table = view.linkTable(listed.table)!;
            const whose = await whoseCopies({ ...pass, db, entry, posted, held: listed, table, rows: rows.map((row) => ({ row, sources: [] })), linked: true });
            return new Set([...whose].flatMap(([row, one]) => (one === 'another' ? [row] : [])));
          },
        });
        const gone: ForgottenRow[] = [];
        for (const { table, held: listed, rows } of found.rows) {
          const columns = postedColumns(table, listed, linkColumnsOf(view, table.id));
          for (const { row } of rows) {
            const blank = blankRow(table, row, columns, pass.dialect, erasedName, new Map());
            if (listed.columns !== 'delete' && Object.keys(blank.values).length === 0) continue;
            gone.push({ table, key: rowKeyOf(table, row), before: row, emptied: blank.columns });
            const pk = Object.entries(pkOf(table, row));
            if (listed.columns === 'delete') {
              let query = db.deleteFrom(table.id as never);
              for (const [column, value] of pk) query = query.where(sql.ref(column), '=', value as never);
              await query.execute();
            } else {
              let query = db.updateTable(table.id as never).set(blank.values as never);
              for (const [column, value] of pk) query = query.where(sql.ref(column), '=', value as never);
              await query.execute();
            }
          }
        }
        return { gone, next: found.next };
      });
      for (const { table } of done.gone) out.gone.set(table.id, (out.gone.get(table.id) ?? 0) + 1);
      for (const table of doubt) out.doubt.set(table, (out.doubt.get(table) ?? 0) + 1);
      for (const table of new Set(done.gone.map((one) => one.table))) await sharedRowsRepo(meta).forget(connectionId, table.id, done.gone.flatMap((one) => (one.table === table ? [pkLabel(table, one.before)] : [])));
      // Their files and their words in the log go too, now that it stands.
      if (done.gone.length > 0) await letGoOf({ meta, manager: pass.manager, now: () => pass.at, failed: pass.failed }, connectionId, done.gone, await filesOf(meta, connectionId, done.gone));
      await pass.pace.rest(Date.now() - began);
      if (done.next === undefined) break;
      after = done.next;
    }
  }
  return out;
}
