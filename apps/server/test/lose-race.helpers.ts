// SPDX-License-Identifier: MIT
/**
 * The engine giving a write up in a lock race, on demand: the next statement
 * that matches a pattern fails as each driver fails one (Postgres 40P01,
 * MySQL 1213, SQLite SQLITE_BUSY_SNAPSHOT), once. For the tests of how each door tells
 * a lost race: a moment's wait, never a refusal. `time`: the statement was cut
 * off for running too long instead (Postgres 57014, MySQL 3024; SQLite has no
 * such limit). `afterMs`: the statement fails only then, as one that waited. `always`: every
 * time, until it is put back. `wait`: it waited for another writer's lock until
 * the wait ran out (Postgres 55P03, MySQL 1205, SQLite SQLITE_BUSY).
 */
import { createRequire } from 'node:module';

import BetterSqlite3 from 'better-sqlite3';
import pg from 'pg';
import { vi } from 'vitest';

const prepare = BetterSqlite3.prototype.prepare;
const pgQuery = pg.Client.prototype.query;
/** The prototype the MySQL adapter's connections take `query` from (its own copy of mysql2). */
const mysql = createRequire(new URL('../../../packages/adapter-mysql/package.json', import.meta.url))('mysql2') as { Connection: { prototype: object } };
const mysqlBase = Object.getPrototypeOf(mysql.Connection.prototype) as { query: (...args: unknown[]) => unknown };
const mysqlQuery = mysqlBase.query;

/** The engine giving this write up in a lock race, once (or `always`), at the statement that matches `pattern`. */
export function loseRaceAt(dialect: string, pattern: RegExp, how: 'race' | 'wait' | 'time' = 'race', afterMs = 0, always = false): () => void {
  const pgError = how === 'wait' ? Object.assign(new Error('canceling statement due to lock timeout'), { code: '55P03' }) : how === 'race' ? Object.assign(new Error('deadlock detected'), { code: '40P01' }) : Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014' });
  const mysqlError =
    how === 'wait'
      ? Object.assign(new Error('Lock wait timeout exceeded'), { code: 'ER_LOCK_WAIT_TIMEOUT', errno: 1205 })
      : how === 'race'
        ? Object.assign(new Error('Deadlock found when trying to get lock'), { code: 'ER_LOCK_DEADLOCK', errno: 1213 })
        : Object.assign(new Error('Query execution was interrupted, maximum statement execution time exceeded'), { code: 'ER_QUERY_TIMEOUT', errno: 3024 });
  let fired = false;
  const hit = (sql: unknown) => (always || !fired) && typeof sql === 'string' && pattern.test(sql) && (fired = true);
  if (dialect === 'sqlite') {
    const spy = vi.spyOn(BetterSqlite3.prototype, 'prepare').mockImplementation(function (this: BetterSqlite3.Database, source: string) {
      if (hit(source)) throw Object.assign(new Error('database is locked'), { code: how === 'wait' ? 'SQLITE_BUSY' : 'SQLITE_BUSY_SNAPSHOT' });
      return prepare.call(this, source);
    } as never);
    return () => spy.mockRestore();
  }
  if (dialect === 'postgres') {
    const spy = vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (this: pg.Client, ...args: unknown[]) {
      const sql = typeof args[0] === 'string' ? args[0] : (args[0] as { text?: unknown } | undefined)?.text;
      if (hit(sql)) return new Promise((_resolve, reject) => setTimeout(() => reject(pgError), afterMs));
      return (pgQuery as (...a: unknown[]) => unknown).apply(this, args);
    } as never);
    return () => spy.mockRestore();
  }
  const spy = vi.spyOn(mysqlBase, 'query').mockImplementation(function (this: unknown, ...args: unknown[]) {
    const sql = typeof args[0] === 'string' ? args[0] : (args[0] as { sql?: unknown } | undefined)?.sql;
    const done = args.find((arg) => typeof arg === 'function') as ((error: unknown) => void) | undefined;
    if (hit(sql) && done !== undefined) {
      setTimeout(() => done(mysqlError), afterMs);
      return undefined;
    }
    return mysqlQuery.apply(this, args);
  });
  return () => spy.mockRestore();
}
