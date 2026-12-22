// SPDX-License-Identifier: MIT
/**
 * Dialect-parameterized test harness: every suite iterates TEST_DIALECTS with
 * `describe.skipIf(!d.available)`. SQLite (better-sqlite3, in-memory) always
 * runs; PostgreSQL and MySQL join in when TEST_POSTGRES_URL / TEST_MYSQL_URL
 * are set (same env-var names the rest of the wave uses —
 * apps/e2e/tests/constants.ts, ci.yml). `pg` and `mysql2` are dev dependencies
 * of this package, so the `resolvable()` guard is only a belt-and-braces check
 * — the legs run whenever their URL is set, they are not silently skipped for a
 * missing driver.
 *
 * TEST_*_URL is a server-level DSN and may carry NO database path — CI's is
 * the bare `mysql://root:root@127.0.0.1:3306` (ci.yml). Pooling straight to a
 * bare MySQL URL means no schema is ever selected, and the very first
 * migration statement dies with ER_NO_DB_ERROR. So, exactly like
 * packages/adapter-mysql/test/harness.ts, `make()` provisions a dedicated
 * `adminium_test_meta_<rand>` database through a short-lived admin connection
 * on the server DSN, pools with that database selected, and `destroy()` drops
 * it. Per-test databases also keep vitest's parallel test files isolated —
 * a shared database + "drop adminium_* between tests" would race across
 * worker processes.
 */

import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';

import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach } from 'vitest';

import type { MetaDb } from '../../src/index.js';
import {
  applyMigrations,
  createMysqlMetaDb,
  createPostgresMetaDb,
  createSqliteMetaDb,
  initMetaDb,
  postgresInt8AsNumber,
} from '../../src/index.js';

const require = createRequire(import.meta.url);

function resolvable(pkg: string): boolean {
  try {
    require.resolve(pkg);
    return true;
  } catch {
    return false;
  }
}

export interface TestDb {
  meta: MetaDb;
  destroy: () => Promise<void>;
}

export interface TestDialect {
  name: 'sqlite' | 'postgres' | 'mysql';
  available: boolean;
  make: () => Promise<TestDb>;
  /**
   * A database set up once and copied as often as asked. For a test that starts many times from the same older store:
   * climbing there migration by migration costs more with every migration that is added, a copy does not.
   */
  prepare: (init: (meta: MetaDb) => Promise<unknown>) => Promise<PreparedDb>;
}

export interface PreparedDb {
  /** A database of its own, holding the tables and rows `init` left. */
  copy: () => Promise<TestDb>;
  destroy: () => Promise<void>;
}

/** Fresh per-test database name (adapter-mysql harness naming convention). */
export function testDatabaseName(): string {
  return `adminium_test_meta_${randomBytes(4).toString('hex')}`;
}

/**
 * Re-point a server-level DSN at `database`. Works whether the base URL is
 * bare (CI: `mysql://root:root@127.0.0.1:3306`) or already carries a path,
 * and preserves credentials, port, and query parameters.
 */
export function urlWithDatabase(base: string, database: string): string {
  const url = new URL(base);
  url.pathname = `/${database}`;
  return url.toString();
}

/**
 * DSN for the Postgres ADMIN connection (CREATE/DROP DATABASE). MySQL happily
 * connects with no schema selected, but node-postgres always needs a database
 * — on a bare DSN it silently defaults to one named after the connecting user,
 * which usually does not exist. Keep the DSN's own database when it has one;
 * otherwise fall back to the standard `postgres` maintenance database.
 */
export function postgresAdminUrl(base: string): string {
  const url = new URL(base);
  if (url.pathname === '' || url.pathname === '/') url.pathname = '/postgres';
  return url.toString();
}

const sqliteDialect: TestDialect = {
  name: 'sqlite',
  available: resolvable('better-sqlite3'),
  async make() {
    const { default: BetterSqlite3 } = await import('better-sqlite3');
    const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await initMetaDb(meta);
    return { meta, destroy: () => meta.db.destroy() };
  },
  async prepare(init) {
    const { default: BetterSqlite3 } = await import('better-sqlite3');
    const open = async (database: InstanceType<typeof BetterSqlite3>): Promise<TestDb> => {
      const meta = createSqliteMetaDb({ database });
      await initMetaDb(meta);
      return { meta, destroy: () => meta.db.destroy() };
    };
    const source = new BetterSqlite3(':memory:');
    const first = await open(source);
    await init(first.meta);
    const image = source.serialize();
    await first.destroy();
    return { copy: () => open(new BetterSqlite3(image)), destroy: async () => {} };
  },
};

const postgresDialect: TestDialect = {
  name: 'postgres',
  available: Boolean(process.env.TEST_POSTGRES_URL) && resolvable('pg'),
  make: () => postgresDatabase(),
  async prepare(init) {
    const first = await postgresDatabase();
    const { database } = first;
    await init(first.meta);
    // A database is copied only while nobody is connected to it.
    await first.meta.db.destroy();
    return { copy: () => postgresDatabase(database), destroy: () => dropPostgres(database) };
  },
};

/** Run one statement on the server itself, outside every test database. */
async function postgresAdmin(statement: string): Promise<void> {
  const { default: pg } = await import('pg');
  const admin = new pg.Client({ connectionString: postgresAdminUrl(process.env.TEST_POSTGRES_URL as string) });
  await admin.connect();
  try {
    await admin.query(statement);
  } finally {
    await admin.end();
  }
}
const dropPostgres = (database: string) => postgresAdmin(`DROP DATABASE IF EXISTS "${database}"`);

/** A new database, empty or a copy of `template`. */
async function postgresDatabase(template?: string): Promise<TestDb & { database: string }> {
  const { default: pg } = await import('pg');
  const database = testDatabaseName();
  await postgresAdmin(`CREATE DATABASE "${database}"${template === undefined ? '' : ` TEMPLATE "${template}"`}`);
  const meta = createPostgresMetaDb({
    // Per-pool, via the shared helper — not the process-global
    // `pg.types.setTypeParser(20, …)` this used to call. That global made
    // int8 parse correctly for everything in the process, which is precisely
    // how the product shipped a Postgres meta store whose every timestamp
    // came back as a string: the harnesses configured the driver and the
    // product never did.
    pool: new pg.Pool({
      connectionString: urlWithDatabase(process.env.TEST_POSTGRES_URL as string, database),
      max: 4,
      types: postgresInt8AsNumber(pg as unknown as Record<string, unknown>),
    }),
  });
  return {
    meta,
    database,
    destroy: async () => {
      await meta.db.destroy();
      await dropPostgres(database);
    },
  };
}

const mysqlDialect: TestDialect = {
  name: 'mysql',
  available: Boolean(process.env.TEST_MYSQL_URL) && resolvable('mysql2'),
  make: () => mysqlDatabase(),
  async prepare(init) {
    const first = await mysqlDatabase();
    const { database } = first;
    await init(first.meta);
    // MySQL copies no database whole: each table as the server spells it (its keys, links and indexes by name), then its rows.
    const tables = await listTables(first.meta);
    const spelled: string[] = [];
    for (const table of tables) {
      const { rows } = await sql<Record<string, string>>`SHOW CREATE TABLE ${sql.table(table)}`.execute(first.meta.db);
      spelled.push(Object.values(rows[0]!)[1]!);
    }
    await first.meta.db.destroy();
    return {
      copy: () => mysqlDatabase([...spelled, ...tables.map((table) => `INSERT INTO \`${table}\` SELECT * FROM \`${database}\`.\`${table}\``)]),
      destroy: () => mysqlAdmin([`DROP DATABASE IF EXISTS \`${database}\``]),
    };
  },
};

/** Run statements on one connection to the server itself. */
async function mysqlAdmin(statements: readonly string[]): Promise<void> {
  const mysql = await import('mysql2/promise');
  const admin = await mysql.createConnection({ uri: process.env.TEST_MYSQL_URL as string });
  try {
    for (const statement of statements) await admin.query(statement);
  } finally {
    await admin.end();
  }
}

/** A new database, empty or filled by `statements` with the links between tables not asked until all are in. */
async function mysqlDatabase(statements: readonly string[] = []): Promise<TestDb & { database: string }> {
  const database = testDatabaseName();
  await mysqlAdmin([`CREATE DATABASE \`${database}\``, ...(statements.length === 0 ? [] : [`USE \`${database}\``, 'SET FOREIGN_KEY_CHECKS = 0', ...statements])]);
  const { createPool } = await import('mysql2');
  const meta = createMysqlMetaDb({
    pool: createPool({ uri: urlWithDatabase(process.env.TEST_MYSQL_URL as string, database), connectionLimit: 4 }),
  });
  return {
    meta,
    database,
    destroy: async () => {
      await meta.db.destroy();
      await mysqlAdmin([`DROP DATABASE IF EXISTS \`${database}\``]);
    },
  };
}

export const TEST_DIALECTS: readonly TestDialect[] = [sqliteDialect, postgresDialect, mysqlDialect];

/** Physical table names present in the database. */
export async function listTables(meta: MetaDb): Promise<string[]> {
  const tables = await meta.db.introspection.getTables();
  return tables.map((t) => t.name).sort();
}

/**
 * What the database is made of, as it says itself: every table with its columns, and every index and link by name. Two
 * stores that came to the same place by different ways read the same.
 */
export async function shape(meta: MetaDb): Promise<string[]> {
  const read = async (query: string): Promise<string[]> => (await sql.raw<Record<string, unknown>>(query).execute(meta.db)).rows.map((row) => JSON.stringify(Object.values(row))).sort();
  if (meta.dialect === 'sqlite') return read(`SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'`);
  if (meta.dialect === 'postgres') {
    return [
      ...(await read(`SELECT table_name, column_name, data_type, character_maximum_length, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema()`)),
      ...(await read(`SELECT tablename, indexdef FROM pg_indexes WHERE schemaname = current_schema()`)),
      ...(await read(`SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace = current_schema()::regnamespace`)),
    ];
  }
  return [
    ...(await read(`SELECT table_name, column_name, column_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = DATABASE()`)),
    ...(await read(`SELECT table_name, index_name, non_unique, seq_in_index, column_name, sub_part FROM information_schema.statistics WHERE table_schema = DATABASE()`)),
    ...(await read(`SELECT k.table_name, k.constraint_name, k.column_name, k.referenced_table_name, k.referenced_column_name, r.delete_rule FROM information_schema.key_column_usage k JOIN information_schema.referential_constraints r ON r.constraint_schema = k.constraint_schema AND r.constraint_name = k.constraint_name WHERE k.table_schema = DATABASE()`)),
  ];
}

/**
 * The migration ledger, which a reset must NOT empty — the same table
 * `RELOCATE_SKIP_TABLES` names, for the same reason: it is the record of what
 * has been applied, not data the schema holds.
 */
const LEDGER = 'adminium_migrations';

/**
 * The tables that hold a row, asked in one statement. A test writes to a few of the store's many tables, and on MySQL
 * emptying one costs the same whether it held anything or not: emptying them all was most of what this suite took.
 */
async function filledTables(meta: MetaDb): Promise<string[]> {
  const known = {
    sqlite: `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
    postgres: `SELECT tablename AS name FROM pg_tables WHERE schemaname = current_schema()`,
    mysql: `SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'`,
  }[meta.dialect];
  const names = async (query: string) => (await sql.raw<{ name: string }>(query).execute(meta.db)).rows.map((row) => row.name);
  const tables = (await names(known)).filter((name) => name !== LEDGER);
  if (tables.length === 0) return [];
  const quote = meta.dialect === 'mysql' ? '`' : '"';
  const from = meta.dialect === 'mysql' ? ' FROM DUAL' : '';
  // SQLite takes 500 parts in one statement; a store has a third of that.
  return names(tables.map((name) => `SELECT '${name}' AS name${from} WHERE EXISTS (SELECT 1 FROM ${quote}${name}${quote})`).join(' UNION ALL '));
}

/**
 * Empty every table but the ledger, leaving the schema in place.
 *
 * WHY THIS EXISTS. Provisioning is what this suite costs. Each live-engine
 * test used to CREATE DATABASE, apply all migrations, and DROP DATABASE — on
 * CI's MySQL that is seconds per test, and there are hundreds of them across
 * postgres and mysql. Emptying the tables reaches the same starting state
 * without rebuilding the schema to get there.
 *
 * Pinned to ONE connection on purpose. MySQL's `FOREIGN_KEY_CHECKS` is a
 * SESSION variable, so disabling it on a pooled connection and truncating on
 * another leaves the checks on where it matters — the truncations would fail
 * in FK order and the reset would be silently partial.
 */
export async function resetMetaDb(meta: MetaDb): Promise<void> {
  const tables = await filledTables(meta);
  if (tables.length === 0) return;

  if (meta.dialect === 'postgres') {
    // One statement: CASCADE settles FK order, and it is atomic, so a failure
    // cannot leave half the tables emptied.
    const list = tables.map((name) => `"${name}"`).join(', ');
    await sql.raw(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`).execute(meta.db);
    return;
  }

  if (meta.dialect === 'mysql') {
    await meta.db.connection().execute(async (db) => {
      await sql.raw('SET FOREIGN_KEY_CHECKS = 0').execute(db);
      try {
        for (const name of tables) await sql.raw(`TRUNCATE TABLE \`${name}\``).execute(db);
      } finally {
        await sql.raw('SET FOREIGN_KEY_CHECKS = 1').execute(db);
      }
    });
    return;
  }

  // SQLite has no TRUNCATE, and `PRAGMA foreign_keys` is per-connection too.
  await meta.db.connection().execute(async (db) => {
    await sql.raw('PRAGMA foreign_keys = OFF').execute(db);
    try {
      for (const name of tables) await sql.raw(`DELETE FROM "${name}"`).execute(db);
    } finally {
      await sql.raw('PRAGMA foreign_keys = ON').execute(db);
    }
  });
}

/**
 * The first-boot call for a suite that wants the tables and nothing in them.
 * The seeded counterpart is `firstRun`, which this package exports; both are
 * idempotent, which is what lets {@link useMetaDb} re-run one after a reset.
 */
export function migrateOnly(meta: MetaDb): Promise<unknown> {
  return applyMigrations(meta.db, { dialect: meta.dialect });
}

/**
 * One database per FILE, emptied between tests.
 *
 * Registers the hooks itself, so a suite reads as `const db = useMetaDb(...)`
 * and every test still starts from the state `init` leaves behind. `init` is
 * the file's own first-boot call — `applyMigrations` for a suite that wants
 * bare tables, `firstRun` for one that wants the seeded roles and settings —
 * and it runs again after each reset because both are idempotent: the ledger
 * survives, so the migrations no-op and only the seeding repeats.
 *
 * Call it in the describe body BEFORE the suite's own `beforeEach`; vitest
 * runs hooks in registration order, so the reset then lands before whatever
 * rows the suite sets up for itself.
 */
export function useMetaDb(dialect: TestDialect, init: (meta: MetaDb) => Promise<unknown>): () => MetaDb {
  let handle: TestDb | null = null;

  beforeAll(async () => {
    handle = await dialect.make();
    await init(handle.meta);
  });

  beforeEach(async () => {
    if (handle === null) throw new Error('useMetaDb: the database was not provisioned');
    await resetMetaDb(handle.meta);
    await init(handle.meta);
  });

  afterAll(async () => {
    if (handle !== null) await handle.destroy();
    handle = null;
  });

  return () => {
    if (handle === null) throw new Error('useMetaDb: read outside a test');
    return handle.meta;
  };
}
