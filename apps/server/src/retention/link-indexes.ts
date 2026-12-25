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
 *  - PostgreSQL makes it `concurrently`: nobody who writes waits for it. One
 *    that was cut short is left invalid by the database, and is made again.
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

export interface IndexDeps {
  meta: MetaDb;
  log?: { warn: (object: unknown, message: string) => void } | undefined;
}

/** Makes the indexes missing on these links. Answers the ones it made, as `<table>.<column>`. */
export async function indexLinks(deps: IndexDeps, db: Kysely<SourceDatabase>, dialect: Dialect, view: SnapshotView, connectionId: string, links: readonly Inbound[], pace: Pace): Promise<string[]> {
  const made: string[] = [];
  if (dialect === 'mysql') return made;
  const missing = links.filter((link) => !link.table.table.indexes.some((index) => index.expression === null && !index.partial && index.columns[0] === link.column) && !(link.table.primaryKey[0] === link.column));
  if (missing.length === 0) return made;
  const ours = new Set((await appTablesRepo(deps.meta).forConnection(connectionId)).filter((record) => record.state === 'created').map((record) => view.linkTable(realTableOf(record))?.id));
  const taken = new Set(view.model.tables.flatMap((table) => table.indexes.map((index) => index.name)));
  for (const { table, column } of missing) {
    if (!ours.has(table.id)) continue;
    const name = plainIndexName(table.name, column, taken);
    const started = Date.now();
    try {
      if (dialect === 'postgres') {
        await db.connection().execute(async (conn) => {
          // It waits for whoever is writing to the table now, and no longer than this.
          await sql`set lock_timeout = '10s'`.execute(conn);
          // …and works for as long as a large table takes: the limit is for what somebody waits for.
          await sql.raw(`set statement_timeout = '${String(PG_MOST_MS)}ms'`).execute(conn);
          try {
            const [schema, bare] = table.id.includes('.') ? [table.id.slice(0, table.id.indexOf('.')), table.name] : ['public', table.name];
            const cut = await sql<{ n: number }>`select 1 as n from pg_index i join pg_class c on c.oid = i.indexrelid join pg_class t on t.oid = i.indrelid join pg_namespace s on s.oid = t.relnamespace where c.relname = ${name} and t.relname = ${bare} and s.nspname = ${schema} and not i.indisvalid`.execute(conn);
            if (cut.rows.length > 0) await sql`drop index concurrently if exists ${sql.id(schema, name)}`.execute(conn);
            await sql`create index concurrently if not exists ${sql.id(name)} on ${sql.table(table.id)} (${sql.id(column)})`.execute(conn);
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
      made.push(`${table.id}.${column}`);
    } catch (error) {
      deps.log?.warn({ err: error, table: table.id, column }, 'a link between two tables could not be indexed: finding its rows reads the whole table');
    }
    await pace.rest(Date.now() - started);
  }
  return made;
}
