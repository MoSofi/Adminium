// SPDX-License-Identifier: MIT
/**
 * A time limit per figure.
 *
 * A figure's statements run on the source's pooled connections, so a limit
 * set the plain way (`SET SESSION …` on whatever connection the pool hands
 * out) would stay on that connection for the next reader. Each engine gets the
 * form that cannot leak:
 *
 * - **PostgreSQL:** a read-only transaction whose first statement is
 *   `SET LOCAL statement_timeout`. The setting ends with the transaction,
 *   whatever happens inside it, and it is the one form a transaction pooler
 *   (pgbouncer, Neon's `-pooler` host) accepts. The session's shorter wait for
 *   a lock is off for it: a figure that waits on a table being changed is a
 *   figure that took too long, not a write that met another.
 * - **MySQL / MariaDB:** one connection held for the figure, its session limit
 *   set (`max_execution_time` in ms on MySQL, `max_statement_time` in seconds
 *   on MariaDB, which knows only the second) and put back to `DEFAULT` before
 *   the connection goes back to the pool. A connection that cannot be put back
 *   is killed, so the pool drops it rather than hand it on with a limit.
 * - **SQLite:** no limit. `better-sqlite3` has no interrupt; the heavy figures
 *   (cohorts, funnels, a percentile read by the scan) are refused before they
 *   run over more than {@link SQLITE_FIGURE_ROWS_MAX} rows instead
 *   ({@link capSqliteFigure}), and the rest keep the caps they had (the group
 *   cap, the percentile scan's cap).
 *
 * A statement stopped by its limit is "This figure took too long"
 * (`FIGURE_TOO_SLOW`), never the driver's words, and nothing is cached for it.
 */

import { MysqlAdapter, PostgresAdapter, SqliteAdapter, sql, type Compilable, type CompiledQuery, type Kysely } from 'kysely';

import { AppError } from '../errors.js';

/** The limit when `analytics.queryMs` is unset. */
export const FIGURE_LIMIT_DEFAULT_MS = 10_000;

/** A figure that ran past its limit. Nothing to try again at once: the same figure would run as long. */
export class FigureTooSlowError extends AppError {
  override readonly name = 'FigureTooSlowError';
  constructor(limitMs: number) {
    super(503, 'FIGURE_TOO_SLOW', 'This figure took too long.', { limitMs });
  }
}

/** Runs one of the figure's statements on the limited connection; the rows it read. */
export type FigureRunner = <R>(query: Compilable<R>) => Promise<R[]>;

/** Anything that runs a compiled statement: the pool, a transaction, a held connection. */
interface Executes {
  executeQuery<R>(query: CompiledQuery<R>): Promise<{ rows: R[] }>;
}

const runnerOn = (on: Executes): FigureRunner => async (query) => (await on.executeQuery(query.compile())).rows;

/** Which name a MySQL-family server gives a statement's limit, learnt once per pool (MariaDB refuses MySQL's with 1193). */
const mysqlFlavours = new WeakMap<object, 'mysql' | 'mariadb'>();

/** PostgreSQL 57014 (`query_canceled`); MySQL 3024 (`ER_QUERY_TIMEOUT`), 1317 (interrupted); MariaDB 1969 (`ER_STATEMENT_TIMEOUT`). */
export function isStatementTimeout(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current !== null && typeof current === 'object' && depth < 5; depth += 1) {
    const { code, errno } = current as { code?: unknown; errno?: unknown };
    if (code === '57014' || code === 'ER_QUERY_TIMEOUT' || code === 'ER_QUERY_INTERRUPTED' || code === 'ER_STATEMENT_TIMEOUT') return true;
    if (errno === 3024 || errno === 1317 || errno === 1969) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Run a figure's statements under `limitMs`, each statement through `run`.
 * `work` must send every statement it wants limited through `run`; one sent
 * on the pool directly runs without the limit (and, on PostgreSQL, outside
 * the transaction).
 */
export async function withFigureLimit<DB, T>(db: Kysely<DB>, limitMs: number, work: (run: FigureRunner) => Promise<T>): Promise<T> {
  const ms = Math.max(1, Math.floor(limitMs));
  const pool = db as unknown as Kysely<Record<string, never>>;
  /*
   * The engine is the driver's own, not the connection's label: the limit's
   * statements are that driver's SQL (a stand-in source that calls itself
   * postgres over SQLite gets SQLite's none).
   */
  const adapter = pool.getExecutor().adapter;
  const dialect = adapter instanceof PostgresAdapter ? 'postgres' : adapter instanceof MysqlAdapter ? 'mysql' : 'none';
  try {
    if (dialect === 'postgres') {
      return await pool
        .transaction()
        .setAccessMode('read only')
        .execute(async (trx) => {
          await sql.raw(`SET LOCAL statement_timeout = ${String(ms)}`).execute(trx);
          await sql.raw('SET LOCAL lock_timeout = 0').execute(trx);
          return work(runnerOn(trx));
        });
    }
    if (dialect === 'mysql') return await onHeldMysqlConnection(pool, ms, work);
    return await work(runnerOn(pool));
  } catch (error) {
    if (dialect !== 'none' && isStatementTimeout(error)) throw new FigureTooSlowError(ms);
    throw error;
  }
}

async function onHeldMysqlConnection<T>(pool: Kysely<Record<string, never>>, ms: number, work: (run: FigureRunner) => Promise<T>): Promise<T> {
  return pool.connection().execute(async (conn) => {
    let flavour = mysqlFlavours.get(pool);
    let set: 'max_execution_time' | 'max_statement_time' | null = null;
    // MySQL first; a server that does not know the name (MariaDB, 1193) is asked by its own.
    if (flavour !== 'mariadb') {
      try {
        await sql.raw(`SET SESSION max_execution_time = ${String(ms)}`).execute(conn);
        set = 'max_execution_time';
        flavour = 'mysql';
      } catch (error) {
        if ((error as { errno?: unknown }).errno !== 1193) throw error;
        flavour = 'mariadb';
      }
    }
    if (set === null) {
      // In seconds, to the millisecond.
      await sql.raw(`SET SESSION max_statement_time = ${(ms / 1000).toFixed(3)}`).execute(conn);
      set = 'max_statement_time';
    }
    mysqlFlavours.set(pool, flavour);
    try {
      return await work(runnerOn(conn));
    } finally {
      try {
        await sql.raw(`SET SESSION ${set} = DEFAULT`).execute(conn);
      } catch {
        /*
         * Not put back: the connection must not go back to the pool with a
         * limit on it. Killed, the driver sees it closed and the pool drops
         * it. (A connection that refuses a SET is almost always gone already.)
         */
        await sql
          .raw('SELECT CONNECTION_ID() AS id')
          .execute(conn)
          .then(async (result) => {
            const id = Number((result.rows[0] as { id?: unknown } | undefined)?.id);
            if (Number.isSafeInteger(id)) await sql.raw(`KILL ${String(id)}`).execute(conn);
          })
          .catch(() => undefined);
      }
    }
  });
}

/** A compiled figure's statements: the main read, its "compare with" twin, a list's count. */
interface FigureStatements {
  query: Compilable<unknown>;
  prior: Compilable<unknown> | null;
  count: Compilable<unknown> | null;
}

/** Read a compiled figure under its limit: its rows, the prior's rows, and a list's total. */
export async function readFigure<DB>(
  db: Kysely<DB>,
  limitMs: number,
  compiled: FigureStatements,
): Promise<{ rows: Record<string, unknown>[]; priorRows: Record<string, unknown>[] | undefined; total: unknown }> {
  return withFigureLimit(db, limitMs, async (run) => {
    const rows = (await run(compiled.query)) as Record<string, unknown>[];
    const priorRows = compiled.prior === null ? undefined : ((await run(compiled.prior)) as Record<string, unknown>[]);
    const total = compiled.count === null ? undefined : ((await run(compiled.count))[0] as { total?: unknown } | undefined)?.total;
    return { rows, priorRows, total };
  });
}

/** `analytics.queryMs`, or the default when it cannot be read. */
export async function figureLimitOf(settings: { get(key: 'analytics.queryMs'): Promise<number> }): Promise<number> {
  return settings.get('analytics.queryMs').catch(() => FIGURE_LIMIT_DEFAULT_MS);
}

/** The most rows a heavy figure reads on a SQLite source: above it, "This figure needs a bigger database". */
export const SQLITE_FIGURE_ROWS_MAX = 200_000;

/** A heavy figure refused on a SQLite source: it would hold the whole server while it ran. */
export class FigureNeedsBiggerDatabaseError extends AppError {
  override readonly name = 'FigureNeedsBiggerDatabaseError';
  constructor(rowsMax: number) {
    super(422, 'FIGURE_NEEDS_BIGGER_DATABASE', 'This figure needs a bigger database.', { rowsMax });
  }
}

/**
 * Refuse a heavy figure on a SQLite source whose tables hold more than
 * `rowsMax` rows between them. SQLite runs on this process's only thread and
 * cannot be stopped, so the rows are counted first, each count itself stopped
 * past the limit (`select 1 … limit max + 1`: a few milliseconds whatever the
 * table's size). Nothing on PostgreSQL or MySQL, which the time limit stops.
 * The engine is the driver's own, as for {@link withFigureLimit}.
 */
export async function capSqliteFigure<DB>(db: Kysely<DB>, tableIds: readonly string[], rowsMax = SQLITE_FIGURE_ROWS_MAX): Promise<void> {
  const pool = db as unknown as Kysely<Record<string, never>>;
  if (!(pool.getExecutor().adapter instanceof SqliteAdapter)) return;
  let rows = 0;
  for (const id of new Set(tableIds)) {
    const counted = await sql<{ n: number | bigint }>`select count(*) as n from (select 1 from ${sql.table(id)} limit ${sql.lit(rowsMax + 1 - rows)}) as capped`.execute(pool);
    rows += Number(counted.rows[0]?.n ?? 0);
    if (rows > rowsMax) throw new FigureNeedsBiggerDatabaseError(rowsMax);
  }
}
