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
 * somebody on hold: whose a copy is, its own columns say, the key of the
 * person's row or their address. While anybody of that table is on hold, one
 * that says neither stays. (A class that waits for its person, `while`, has no
 * table that posts.)
 *
 * Where the row is still there its copy stays too, however old.
 */
import type { Dialect } from '@adminium/engine';
import { holdsRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { withNamedLocks } from '../crud/capacity/locks.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { leftBehind, postedColumns, type PostedPeople } from '../ledgers/copies-by-receipt.js';
import { rowKeyOf } from '../payments/payables.js';
import type { DeclaredPeopleTable } from '../people/declared.js';
import { linkColumnsOf } from '../privacy/copy-rows.js';
import { blankRow, pkOf } from '../privacy/erase-rows.js';
import type { ForgottenRow } from '../privacy/forget-choice.js';
import { filesOf, letGoOf } from '../privacy/let-go.js';
import { erasedNameOf } from '../privacy/sources.js';
import { holdsLock } from './hold-now.js';
import type { Pace } from './pace.js';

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
  /** The class's tables. */
  tables: ReadonlySet<string>;
  cutoff: string;
  pace: Pace;
  at: number;
  failed: (error: unknown, what: string) => void;
}

const said = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim().toLowerCase());

/** Of these copies, those of somebody on hold, and while there is one, those that say nothing of whose they are. */
async function onHold(pass: LeftBehindPass, db: Db, entry: DeclaredPeopleTable, posted: PostedPeople, table: ResolvedTable, rows: readonly Row[]): Promise<Set<Row>> {
  const people = pass.view.linkTable(entry.table);
  const keys = new Set((await holdsRepo(pass.meta).active()).filter((one) => one.connectionId === pass.connectionId && (pass.view.linkTable(one.personTable)?.id ?? one.personTable) === people?.id).map((one) => one.personKey));
  if (keys.size === 0) return new Set();
  if (people === null || people.primaryKey.length !== 1) return new Set(rows);
  const theirs = entry.email === null ? [] : ((await db.selectFrom(people.id as never).select(db.dynamic.ref(entry.email) as never).where(db.dynamic.ref(people.primaryKey[0]!) as never, 'in', [...keys] as never).execute()) as Row[]).map((row) => said(row[entry.email!]));
  const held = posted.tables.find((one) => one.table === table.id)!;
  const mails = [...postedColumns(table, held, new Set())].flatMap(([name, role]) => (role === 'email' ? [name] : []));
  return new Set(
    rows.filter((row) => {
      const named = held.names.flatMap((pair) => (row[pair.table] === posted.personRef && said(row[pair.row]) !== '' ? [String(row[pair.row])] : []));
      const mailed = mails.map((name) => said(row[name])).filter((one) => one !== '');
      return named.length + mailed.length === 0 || named.some((key) => keys.has(key)) || mailed.some((one) => theirs.includes(one));
    }),
  );
}

/** Lets go of them, for every posting of the class's tables, as far as the night goes. Answers how many rows, by table. */
export async function clearLeftBehind(pass: LeftBehindPass): Promise<Map<string, number>> {
  const { meta, view, connectionId } = pass;
  const out = new Map<string, number>();
  const work = pass.people.flatMap((entry) => (entry.posted ?? []).filter((posted) => pass.tables.has(posted.source)).flatMap((posted) => posted.tables.filter((held) => held.receipt).map((held) => ({ entry, posted, held }))));
  if (work.length === 0) return out;
  const erasedName = await erasedNameOf(meta);
  for (const { entry, posted, held } of work) {
    for (let after: unknown; !pass.pace.late(); ) {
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
          mayGo: async (table, rows) => {
            const stay = await onHold(pass, db, entry, posted, table, rows);
            return rows.filter((row) => !stay.has(row));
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
      for (const { table } of done.gone) out.set(table.id, (out.get(table.id) ?? 0) + 1);
      // Their files and their words in the log go too, now that it stands.
      if (done.gone.length > 0) await letGoOf({ meta, manager: pass.manager, now: () => pass.at, failed: pass.failed }, connectionId, done.gone, await filesOf(meta, connectionId, done.gone));
      await pass.pace.rest(Date.now() - began);
      if (done.next === undefined) break;
      after = done.next;
    }
  }
  return out;
}
