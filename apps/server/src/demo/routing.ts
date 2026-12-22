// SPDX-License-Identifier: MIT
/**
 * A public demo's databases: one process, a database for each visitor.
 *
 * Who a request belongs to is held in its context (`context.ts`), and a routing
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
import type { CompiledQuery, DatabaseConnection, Dialect, Driver } from 'kysely';

import { currentVisitor, runAs, type Visitor } from './context.js';
import type { SetupReads } from './setup-reads.js';

export type { Visitor } from './context.js';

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
  /** `base` for the start of the server, `open` for every other connection. `setup`: what answers a read of setup from memory. */
  dialect(base: Dialect, open: (target: OpenTarget) => Dialect | Promise<Dialect>, setup?: SetupReads): Dialect;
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
  /** Every handle's drivers by database, so a visitor's are closed in all of them. */
  const handles = new Set<Map<string, Promise<Driver>>>();
  let sealed = false;

  function routed(base: Driver, open: (target: OpenTarget) => Dialect | Promise<Dialect>, setup: SetupReads | undefined): Driver {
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

    /**
     * A connection taken only when a statement needs one, from the driver of whoever asked for it: most of what a request
     * reads is setup, answered from memory, and a visitor's database is dialled for the rest alone. It goes back to the
     * driver it came from, whoever is current by then.
     */
    interface Taken {
      driver: Driver;
      real: DatabaseConnection;
    }
    const taken = new WeakMap<DatabaseConnection, { now: Promise<Taken> | null; take: () => Promise<Taken> }>();
    const realOf = (connection: DatabaseConnection): Promise<Taken> => {
      const entry = taken.get(connection);
      if (entry === undefined) throw new Error('a connection this driver did not hand out');
      return entry.take();
    };

    return {
      init: (options) => base.init(options),
      async acquireConnection(options) {
        const who = currentVisitor();
        const starting = who === undefined && !sealed;
        const entry: { now: Promise<Taken> | null; take: () => Promise<Taken> } = {
          now: null,
          take: () =>
            (entry.now ??= (async () => {
              const driver = starting ? base : await driverOf(who?.database ?? SHARED);
              return { driver, real: await driver.acquireConnection(options) };
            })()),
        };
        const connection: DatabaseConnection = {
          async executeQuery<R>(query: CompiledQuery, given?: Parameters<DatabaseConnection['executeQuery']>[1]) {
            const ask = async () => (await entry.take()).real.executeQuery<R>(query, given);
            return setup === undefined || starting ? ask() : setup.read<R>(who ?? null, query, ask);
          },
          async *streamQuery<R>(query: CompiledQuery, size: number, given?: Parameters<DatabaseConnection['streamQuery']>[2]) {
            yield* (await entry.take()).real.streamQuery<R>(query, size, given);
          },
        };
        taken.set(connection, entry);
        return connection;
      },
      async beginTransaction(connection, settings) {
        const { driver, real } = await realOf(connection);
        await driver.beginTransaction(real, settings);
      },
      async commitTransaction(connection) {
        const { driver, real } = await realOf(connection);
        await driver.commitTransaction(real);
      },
      async rollbackTransaction(connection) {
        const { driver, real } = await realOf(connection);
        await driver.rollbackTransaction(real);
      },
      async releaseConnection(connection, options) {
        const took = await taken.get(connection)?.now?.catch(() => null);
        if (took !== undefined && took !== null) await took.driver.releaseConnection(took.real, options);
      },
      async savepoint(connection, name, compile) {
        const { driver, real } = await realOf(connection);
        await driver.savepoint?.(real, name, compile);
      },
      async rollbackToSavepoint(connection, name, compile) {
        const { driver, real } = await realOf(connection);
        await driver.rollbackToSavepoint?.(real, name, compile);
      },
      async releaseSavepoint(connection, name, compile) {
        const { driver, real } = await realOf(connection);
        await driver.releaseSavepoint?.(real, name, compile);
      },
      async destroy(options) {
        handles.delete(drivers);
        await Promise.all([...drivers.values()].map(async (opening) => (await opening.catch(() => null))?.destroy()));
        drivers.clear();
        await base.destroy(options);
      },
    };
  }

  return {
    run: runAs,
    current: currentVisitor,
    seal() {
      sealed = true;
    },
    dialect: (base, open, setup) => ({
      createAdapter: () => base.createAdapter(),
      createQueryCompiler: () => base.createQueryCompiler(),
      createIntrospector: (db) => base.createIntrospector(db),
      createDriver: () => routed(base.createDriver(), open, setup),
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
