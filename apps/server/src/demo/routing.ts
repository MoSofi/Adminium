// SPDX-License-Identifier: MIT
/**
 * A public demo's databases: one process, a database for each visitor.
 *
 * Who a request belongs to is held in an `AsyncLocalStorage`, and a routing
 * dialect under the store and under each source's data handle takes its
 * connection from that visitor's database. No repository and no route knows.
 *
 *   a visitor   their own database;
 *   `null`      a request of somebody with no copy yet: the content every
 *               visitor starts from, READ-ONLY at PostgreSQL;
 *   nothing     work no request made. Read-write while the server starts,
 *               read-only from {@link DemoRouting.seal} on.
 *
 * Read-only is `default_transaction_read_only` on those connections, not a
 * look at the statement: work that lost its visitor on the way fails out loud
 * (SQLSTATE 25006) and can never write into what everybody sees.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

import type { DatabaseConnection, Dialect, Driver } from 'kysely';

export interface Visitor {
  /** Names the visitor in keys kept in memory. Never the cookie. */
  readonly id: string;
  /** Their database. */
  readonly database: string;
}

export interface OpenTarget {
  /** The database's name; null: the one the handle was opened on. */
  database: string | null;
  readOnly: boolean;
}

export interface DemoRouting {
  /** Run `fn`, and everything it starts, as `who`; null: somebody with no copy. */
  run<T>(who: Visitor | null, fn: () => T): T;
  /** Who this work belongs to: undefined outside any request. */
  current(): Visitor | null | undefined;
  /** The server has started: from now on work outside a request only reads. */
  seal(): void;
  /** `base` for the start of the server, `open` for every other connection. */
  dialect(base: Dialect, open: (target: OpenTarget) => Dialect | Promise<Dialect>): Dialect;
  /** Close every connection to a visitor's database, before it is dropped. */
  forget(database: string): Promise<void>;
}

/** A DSN naming another database, or read-only, or both. */
export function dsnFor(dsn: string, target: OpenTarget): string {
  const url = new URL(dsn);
  if (target.database !== null) url.pathname = `/${target.database}`;
  if (target.readOnly) url.searchParams.set('options', '-c default_transaction_read_only=on');
  return url.toString();
}

/** The shared, read-only connections' place among a handle's drivers. No database has this name. */
const SHARED = '';

export function createDemoRouting(): DemoRouting {
  const context = new AsyncLocalStorage<Visitor | null>();
  /** Every handle's drivers by database, so a visitor's are closed in all of them. */
  const handles = new Set<Map<string, Promise<Driver>>>();
  let sealed = false;

  function routed(base: Driver, open: (target: OpenTarget) => Dialect | Promise<Dialect>): Driver {
    const drivers = new Map<string, Promise<Driver>>();
    handles.add(drivers);

    const driverOf = (key: string): Promise<Driver> => {
      const known = drivers.get(key);
      if (known !== undefined) return known;
      const opening = (async () => {
        const dialect = await open(key === SHARED ? { database: null, readOnly: true } : { database: key, readOnly: false });
        const driver = dialect.createDriver();
        await driver.init();
        return driver;
      })();
      drivers.set(key, opening);
      // A failed opening is tried again by the next request, never remembered.
      opening.catch(() => {
        if (drivers.get(key) === opening) drivers.delete(key);
      });
      return opening;
    };

    // A connection goes back to the driver it came from, whoever is current by then.
    const owners = new WeakMap<DatabaseConnection, Driver>();
    const ownerOf = (connection: DatabaseConnection): Driver => owners.get(connection) ?? base;

    return {
      init: (options) => base.init(options),
      async acquireConnection(options) {
        const who = context.getStore();
        const driver = who === undefined && !sealed ? base : await driverOf(who?.database ?? SHARED);
        const connection = await driver.acquireConnection(options);
        owners.set(connection, driver);
        return connection;
      },
      beginTransaction: (connection, settings) => ownerOf(connection).beginTransaction(connection, settings),
      commitTransaction: (connection) => ownerOf(connection).commitTransaction(connection),
      rollbackTransaction: (connection) => ownerOf(connection).rollbackTransaction(connection),
      releaseConnection: (connection, options) => ownerOf(connection).releaseConnection(connection, options),
      savepoint: async (connection, name, compile) => ownerOf(connection).savepoint?.(connection, name, compile),
      rollbackToSavepoint: async (connection, name, compile) => ownerOf(connection).rollbackToSavepoint?.(connection, name, compile),
      releaseSavepoint: async (connection, name, compile) => ownerOf(connection).releaseSavepoint?.(connection, name, compile),
      async destroy(options) {
        handles.delete(drivers);
        await Promise.all([...drivers.values()].map(async (opening) => (await opening.catch(() => null))?.destroy()));
        drivers.clear();
        await base.destroy(options);
      },
    };
  }

  return {
    run: (who, fn) => context.run(who, fn),
    current: () => context.getStore(),
    seal() {
      sealed = true;
    },
    dialect: (base, open) => ({
      createAdapter: () => base.createAdapter(),
      createQueryCompiler: () => base.createQueryCompiler(),
      createIntrospector: (db) => base.createIntrospector(db),
      createDriver: () => routed(base.createDriver(), open),
    }),
    async forget(database) {
      await Promise.all(
        [...handles].map(async (drivers) => {
          const opening = drivers.get(database);
          drivers.delete(database);
          const driver = opening === undefined ? null : await opening.catch(() => null);
          await driver?.destroy();
        }),
      );
    },
  };
}
