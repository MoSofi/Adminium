// SPDX-License-Identifier: MIT
/**
 * AN INDEX ON EACH LINK TO A ROW THAT GOES. For every row it deletes the
 * database looks for the rows that name it, link by link. Without an index it
 * reads the whole table each time: a shop with a hundred thousand mails would
 * read all of them for each old order.
 *
 * MySQL makes the index with the foreign key. On SQLite and PostgreSQL the
 * nightly pass makes the missing ones before it deletes, once, on the tables
 * Adminium made for the app (a table the owner made is not Adminium's to
 * change). On a new install they are made while the tables are still empty.
 * The links totals go over are indexed the same way (`total-links.ts`).
 *
 *  - PostgreSQL makes it `concurrently`: nobody who writes waits for it. But it
 *    has to wait itself for every transaction that is older, a backup's above
 *    all. So it is not begun while one is open, and it gives up after ten
 *    seconds. What is cut short the database leaves behind: no use to a reader,
 *    and kept up by every write. It is dropped at once. Whoever asked is told
 *    which links are worth another try at another hour.
 *  - SQLite answers nobody while it makes one, about a tenth of a second for a
 *    hundred thousand rows. So a table over {@link SQLITE_MOST} rows is left
 *    without: its rows go more slowly, a few at a time.
 *
 * A database that refuses (a user who may not change the schema) is no reason
 * to keep what is due: the rows go without.
 */
import type { Dialect } from '@adminium/engine';
import { plainIndexName } from '@adminium/manifest';
import { appTablesRepo, realTableOf, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { Inbound } from './let-go.js';
import type { Pace } from './pace.js';

/** The most rows a table may have for SQLite to make an index on it while the server runs. */
export const SQLITE_MOST = 300_000;

/** The longest Postgres may take over one index, made beside everybody's work. */
const PG_MOST_MS = 60 * 60_000;
/** Postgres: `lock_timeout` ran out. */
const LOCK_NOT_AVAILABLE = '55P03';

/** How long a transaction is open before an index would wait for it: a save is over by then. */
const PG_OPEN_MS = 2_000;

export interface LinksIndexed {
  /** The links that have an index now, as `<table>.<column>`. */
  made: string[];
  /** The links an older transaction stood in the way of: they can be had at another time. */
  later: string[];
}

export interface IndexDeps {
  meta: MetaDb;
  log?: { warn: (object: unknown, message: string) => void } | undefined;
}

type Conn = Kysely<SourceDatabase>;

/** The transactions of others that are open in this database now. Every role may read these locks. */
async function openNow(conn: Conn): Promise<Set<string>> {
  const { rows } = await sql<{ id: string }>`select l.virtualtransaction as id from pg_locks l join pg_stat_activity a on a.pid = l.pid where l.locktype = 'virtualxid' and l.granted and l.pid <> pg_backend_pid() and a.datid = (select oid from pg_database where datname = current_database())`.execute(conn);
  return new Set(rows.map((row) => row.id));
}

/** Whether somebody's transaction stays open: a backup, a long report. */
async function longOpen(conn: Conn): Promise<boolean> {
  const before = await openNow(conn);
  if (before.size === 0) return false;
  await new Promise((resolve) => setTimeout(resolve, PG_OPEN_MS));
  return [...(await openNow(conn))].some((id) => before.has(id));
}

/** Makes one index beside everybody's work, and leaves none half made. Answers whether it is there: not while an older transaction is in the way. */
async function indexBeside(conn: Conn, table: Inbound['table'], column: string, name: string): Promise<boolean> {
  const [schema, bare] = table.id.includes('.') ? [table.id.slice(0, table.id.indexOf('.')), table.name] : ['public', table.name];
  const dropBroken = async (): Promise<void> => {
    const cut = await sql<{ n: number }>`select 1 as n from pg_index i join pg_class c on c.oid = i.indexrelid join pg_class t on t.oid = i.indrelid join pg_namespace s on s.oid = t.relnamespace where c.relname = ${name} and t.relname = ${bare} and s.nspname = ${schema} and not i.indisvalid`.execute(conn);
    if (cut.rows.length > 0) await sql`drop index concurrently if exists ${sql.id(schema, name)}`.execute(conn);
  };
  try {
    await dropBroken();
    if (await longOpen(conn)) return false;
    await sql`create index concurrently if not exists ${sql.id(name)} on ${sql.table(table.id)} (${sql.id(column)})`.execute(conn);
    return true;
  } catch (error) {
    // A backup that began meanwhile can be in the way of this too: then the next try drops it.
    await dropBroken().catch(() => undefined);
    if ((error as { code?: unknown }).code === LOCK_NOT_AVAILABLE) return false;
    throw error;
  }
}

/** Makes the indexes missing on these links, and says which it made and which are to be tried again. */
export async function indexLinks(deps: IndexDeps, db: Kysely<SourceDatabase>, dialect: Dialect, view: SnapshotView, connectionId: string, links: readonly Inbound[], pace: Pace): Promise<LinksIndexed> {
  const made: string[] = [];
  const later: string[] = [];
  if (dialect === 'mysql') return { made, later };
  const missing = links.filter((link) => !link.table.table.indexes.some((index) => index.expression === null && !index.partial && index.columns[0] === link.column) && !(link.table.primaryKey[0] === link.column));
  if (missing.length === 0) return { made, later };
  const ours = new Set((await appTablesRepo(deps.meta).forConnection(connectionId)).filter((record) => record.state === 'created').map((record) => view.linkTable(realTableOf(record))?.id));
  const taken = new Set(view.model.tables.flatMap((table) => table.indexes.map((index) => index.name)));
  for (const { table, column } of missing) {
    if (!ours.has(table.id)) continue;
    const name = plainIndexName(table.name, column, taken);
    const started = Date.now();
    let there = true;
    try {
      if (dialect === 'postgres') {
        await db.connection().execute(async (conn) => {
          // It waits for whoever is writing to the table now, and no longer than this.
          await sql`set lock_timeout = '10s'`.execute(conn);
          // …and works for as long as a large table takes: the limit is for what somebody waits for.
          await sql.raw(`set statement_timeout = '${String(PG_MOST_MS)}ms'`).execute(conn);
          try {
            there = await indexBeside(conn, table, column, name);
          } finally {
            await sql`reset lock_timeout`.execute(conn);
            await sql`reset statement_timeout`.execute(conn);
          }
        });
      } else {
        const { rows } = await sql<{ n: number }>`select count(*) as n from ${sql.table(table.id)}`.execute(db);
        if (Number(rows[0]?.n ?? 0) > SQLITE_MOST) continue;
        // SQLite takes the schema before the index's name, and none before the table's.
        const schema = table.id.includes('.') ? table.id.slice(0, table.id.indexOf('.')) : 'main';
        await sql`create index if not exists ${sql.id(schema, name)} on ${sql.id(table.name)} (${sql.id(column)})`.execute(db);
      }
      (there ? made : later).push(`${table.id}.${column}`);
    } catch (error) {
      deps.log?.warn({ err: error, table: table.id, column }, 'a link between two tables could not be indexed: finding its rows reads the whole table');
    }
    await pace.rest(Date.now() - started);
  }
  return { made, later };
}
