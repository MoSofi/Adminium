// SPDX-License-Identifier: MIT
/**
 * Session rails shared by the two pools this package opens.
 *
 * Both the `PostgresAdapter` pool (catalog + statistics) and the
 * `createQueryEngine` pool (CRUD row reads) have to apply the same limits, spot
 * the same connection-pooler refusal, and resolve an `options=` in the DSN the
 * same way. They live here rather than in `index.ts` so `query-engine.ts` can
 * reach them without importing its own importer.
 */

import pg from 'pg';

/** `pg`'s OID for `date`. */
const PG_DATE_OID = 1082;

/**
 * The `types` both pools read values with: a `date` as the `YYYY-MM-DD` text
 * Postgres sends, everything else as `pg` reads it.
 *
 * A `date` is a calendar day with no clock. `pg` made it a Date at this
 * process's local midnight, so its ISO spelling named the day before on a
 * server east of UTC (`2026-08-14` read as `2026-08-13T22:00:00.000Z` in
 * Berlin), and a day it compared or printed moved with the server's zone. As
 * text it reads the same on every server and every engine: SQLite and MySQL
 * hand a date back the same way. Scoped to the pools, never `pg.types`'s
 * process-wide parser, which other code in the process shares.
 */
export const DATES_AS_TEXT: pg.CustomTypesConfig = {
  getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
    oid === PG_DATE_OID && format !== 'binary' ? (value: string) => value : pg.types.getTypeParser(oid, format)) as pg.CustomTypesConfig['getTypeParser'],
};

/**
 * A connection pooler refusing the startup `options` packet.
 *
 * Neon (the pooled `…-pooler.…neon.tech` host its dashboard hands you by
 * default) answers `unsupported startup parameter in options: statement_timeout`;
 * pgbouncer in transaction mode says `unsupported startup parameter: options`.
 * Matching the shared prefix covers both without pinning either vendor's exact
 * wording, and the check is deliberately on the MESSAGE — the SQLSTATE varies
 * between poolers, and Neon reports this as a plain connection failure.
 */
const POOLER_REJECTS_STARTUP_OPTIONS = /unsupported startup parameter/i;

/** Does `error` (or anything it wraps) carry the pooler's refusal? */
export function isPoolerStartupRejection(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current !== null && current !== undefined && depth < 5; depth += 1) {
    const message = (current as { message?: unknown }).message;
    if (typeof message === 'string' && POOLER_REJECTS_STARTUP_OPTIONS.test(message)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** An IANA zone name as it can ride a `-c TimeZone=…` startup option: no space, no quote. */
const ZONE_NAME = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*$/;

/**
 * This process's time zone, as a data session's `TimeZone`: the zone whose
 * wall clock Adminium keeps in a column with no zone of its own (a
 * `timestamp`), on every engine. Null where the process names none usable.
 *
 * Postgres fills `CURRENT_TIMESTAMP` into such a column, and reads a zone-less
 * time into a `timestamptz`, in its SESSION's zone, which is the server's
 * default unless a session sets one. A managed database in UTC served by an
 * Adminium in Paris stamped a row by the column's own default an hour behind
 * every row Adminium wrote, and read back an hour early. With the session in
 * this process's zone the database's clock and Adminium's are one, for tables
 * already made as well as new ones.
 */
export function processTimeZone(): string | null {
  let zone: string | undefined;
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
  return zone !== undefined && ZONE_NAME.test(zone) ? zone : null;
}

/**
 * Whether the DSN's own `options` already set the session's zone (`-c
 * TimeZone=UTC`, `--timezone=UTC`): an operator who named one keeps it, and
 * the process's zone is not added over it.
 */
export function optionsNameTimeZone(options: string | null): boolean {
  return options !== null && /(?:^|\s)(?:-c\s*|--)timezone\s*=/i.test(options);
}

/**
 * The server refusing the zone we asked for: a Postgres older than the zone's
 * name (`Europe/Kyiv` arrived in its 2022 time-zone data). The session then
 * keeps the server's own zone, as it did before one was set, rather than
 * every connection failing.
 */
export function isTimeZoneRefusal(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current !== null && current !== undefined && depth < 5; depth += 1) {
    const message = (current as { message?: unknown }).message;
    if (typeof message === 'string' && /invalid value for parameter "TimeZone"|time zone "[^"]*" not recognized/i.test(message)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** The longest a data session's statement waits for a lock another writer holds. */
const DATA_LOCK_TIMEOUT_MS = 10_000;

/**
 * How long a statement on a data session waits for a lock, under a statement
 * budget: always less than the budget, so a writer who waits for another is
 * given up as one who waited (`55P03`), which can be tried again. With the
 * budget alone the wait ends as a statement cut off (`57014`), which says
 * nothing about why. A budget of 0 is none.
 */
export function dataLockTimeoutMs(statementTimeoutMs: number): number {
  if (statementTimeoutMs <= 0) return DATA_LOCK_TIMEOUT_MS;
  return Math.max(1, Math.min(DATA_LOCK_TIMEOUT_MS, Math.floor((statementTimeoutMs * 2) / 3)));
}

/** Whether the DSN's own `options` already say how long to wait for a lock: the operator's word stands. */
export function optionsNameLockTimeout(options: string | null): boolean {
  return options !== null && /(?:^|\s)(?:-c\s*|--)lock[_-]timeout\s*=/i.test(options);
}

/** Where a setting comes from when somebody set it for this role or database, or on the way in. */
const SET_FOR_US: ReadonlySet<string> = new Set(['database', 'user', 'database user', 'client']);

/**
 * Whether a session's `lock_timeout` (its row of `pg_settings`, read on a
 * session we set none on) is the owner's word: set for the role or the
 * database, a 0 there included ("wait as long as it takes"), or any wait at
 * all in the server's own configuration, where a 0 is only its default
 * written out.
 */
export function isOwnersLockWait(row: { setting: string; source: string } | undefined): boolean {
  return row !== undefined && (SET_FOR_US.has(row.source) || row.setting !== '0');
}

/**
 * The session settings, in both shapes: the startup-packet form (zero round
 * trips, preferred) and the `SET LOCAL` prelude used when a pooler refuses
 * it. They are built together so the two can never drift into enforcing
 * different limits.
 */
export function buildSessionSettings(
  statementTimeoutMs: number,
  introspect: boolean,
  timeZone: string | null = null,
  /** A data session's longest wait for a lock ({@link dataLockTimeoutMs}); null leaves the server's own. */
  lockTimeoutMs: number | null = null,
): { startupOptions: string; prelude: string } {
  const pairs: [string, string][] = [['statement_timeout', String(statementTimeoutMs)]];
  if (introspect) {
    pairs.push(['lock_timeout', '2s'], ['idle_in_transaction_session_timeout', '10s']);
  } else if (lockTimeoutMs !== null) {
    pairs.push(['lock_timeout', String(lockTimeoutMs)]);
  }
  if (timeZone !== null) pairs.push(['TimeZone', timeZone]);
  return {
    startupOptions: pairs.map(([k, v]) => `-c ${k}=${v}`).join(' '),
    // Quoted values: `2s` is not a valid bare token for SET, unlike in `-c`.
    prelude: pairs.map(([k, v]) => `SET LOCAL ${k} = '${v}';`).join(' '),
  };
}

/**
 * Pull an `options=` parameter out of a DSN so it cannot silently outrank the
 * session settings we add to it.
 *
 * `pg` resolves its connection parameters as `Object.assign({}, config, parse(
 * connectionString))` — the DSN wins. So passing `options` alongside a
 * connection string that carries its own means OURS are the ones dropped, on
 * every connection, with no error and nothing in the log: `statement_timeout`
 * and `lock_timeout` simply never apply. Splitting the two here makes the
 * precedence ours to decide (see {@link PostgresAdapter.#buildPool}) instead
 * of `pg`'s.
 *
 * The DSN is only rewritten when there is something to remove, so an ordinary
 * connection string is passed through byte-for-byte. One that `URL` cannot
 * parse — the `host=… port=…` keyword form — is left alone: nothing to collide.
 */
export function splitDsnOptions(dsn: string): { dsn: string; options: string | null } {
  if (!dsn.includes('options')) return { dsn, options: null };
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return { dsn, options: null };
  }
  const options = url.searchParams.get('options');
  if (options === null) return { dsn, options: null };
  url.searchParams.delete('options');
  return { dsn: url.toString(), options };
}
