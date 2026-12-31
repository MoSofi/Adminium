// SPDX-License-Identifier: MIT
/**
 * A throwaway meta store on each dialect, for server suites whose claim is
 * about what gets COMMITTED — transactions, compare-and-set, JSON columns.
 * SQLite alone hides exactly those (it has one connection, and hands JSON back
 * as text).
 *
 * The postgres and mysql legs gate on TEST_POSTGRES_URL / TEST_MYSQL_URL and
 * skip green without them; `''` counts as absent (CI leaves mysql empty on a
 * push). Each `make()` creates a fresh database and `destroy()` drops it.
 *
 * A test file climbs the migrations ONCE an engine: its first store is kept as
 * it was when it had just had its first run, and every later one is a copy of
 * that. Climbing for each test took longer with every migration there is, and
 * on a slow runner's MySQL one climb came near a test's whole 30 s. The copies
 * hold the same ids, as a restored store does.
 */

import { randomBytes } from 'node:crypto';

import BetterSqlite3 from 'better-sqlite3';
import {
  createMysqlMetaDb,
  createPostgresMetaDb,
  createSqliteMetaDb,
  firstRun,
  postgresInt8AsNumber,
  type MetaDb,
} from '@adminium/meta';
import { afterAll, beforeAll } from 'vitest';

export interface MetaHandle {
  meta: MetaDb;
  destroy: () => Promise<void>;
  /** Another server's own way in to the same store. Whoever opens it closes it, before `destroy`; SQLite's is the one connection with its one queue of transactions, never closed apart. */
  again: () => Promise<{ meta: MetaDb; close: () => Promise<void> }>;
}

export interface MetaEngine {
  name: 'sqlite' | 'postgres' | 'mysql';
  available: boolean;
  /** A migrated, first-run meta store in a database of its own. */
  make: () => Promise<MetaHandle>;
}

const freshDbName = (): string => `adminium_srv_${randomBytes(4).toString('hex')}`;

function withDatabase(base: string, database: string): string {
  const url = new URL(base);
  url.pathname = `/${database}`;
  return url.toString();
}

const PG = process.env['TEST_POSTGRES_URL'] || undefined;
const MYSQL = process.env['TEST_MYSQL_URL'] || undefined;

/** The first store of this file, as each engine keeps it to copy from. */
let sqliteImage: Buffer | undefined;
let postgresTemplate: Promise<string> | undefined;
let mysqlImage: Promise<{ tables: string[]; rows: { table: string; columns: string[]; values: unknown[][] }[] }> | undefined;

async function onPostgres(statement: string): Promise<void> {
  const { default: pg } = await import('pg');
  const admin = new pg.Client({ connectionString: PG });
  await admin.connect();
  try {
    await admin.query(statement);
  } finally {
    await admin.end();
  }
}

async function openPostgres(database: string): Promise<MetaDb> {
  const { default: pg } = await import('pg');
  return createPostgresMetaDb({
    pool: new pg.Pool({ connectionString: withDatabase(PG as string, database), max: 4, types: postgresInt8AsNumber(pg as unknown as Record<string, unknown>) }),
  });
}

/** A database is copied only while nobody is connected to it: the template is one no test is ever given. */
async function makePostgresTemplate(): Promise<string> {
  const database = freshDbName();
  await onPostgres(`CREATE DATABASE "${database}"`);
  const meta = await openPostgres(database);
  await firstRun(meta);
  await meta.db.destroy();
  return database;
}

// Climbed before the file's first test, not inside it: on a slow runner MySQL's climb alone passes a test's 30 s.
beforeAll(async () => {
  await Promise.all([PG === undefined ? null : (postgresTemplate ??= makePostgresTemplate()), MYSQL === undefined ? null : (mysqlImage ??= readMysqlImage())]);
}, 180_000);

afterAll(async () => {
  if (postgresTemplate !== undefined) await onPostgres(`DROP DATABASE IF EXISTS "${await postgresTemplate}"`);
  postgresTemplate = undefined;
});

/** MySQL copies no database whole: every table as the server spells it, and the rows a first run leaves, read as text. */
async function readMysqlImage(): Promise<NonNullable<Awaited<typeof mysqlImage>>> {
  const mysql = await import('mysql2/promise');
  const database = freshDbName();
  const admin = await mysql.createConnection({ uri: MYSQL as string });
  try {
    await admin.query(`CREATE DATABASE \`${database}\``);
    const { createPool } = await import('mysql2');
    const meta = createMysqlMetaDb({ pool: createPool({ uri: withDatabase(MYSQL as string, database), connectionLimit: 4 }) });
    await firstRun(meta);
    await meta.db.destroy();
    await admin.query(`USE \`${database}\``);
    const [names] = (await admin.query({ sql: 'SHOW TABLES', rowsAsArray: true })) as unknown as [string[][]];
    const tables: string[] = [];
    const rows: { table: string; columns: string[]; values: unknown[][] }[] = [];
    for (const [table] of names as [string][]) {
      const [[spelled]] = (await admin.query({ sql: `SHOW CREATE TABLE \`${table}\``, rowsAsArray: true })) as unknown as [string[][]];
      tables.push(spelled![1]!);
      const [values, fields] = (await admin.query({ sql: `SELECT * FROM \`${table}\``, rowsAsArray: true, typeCast: (field: { string: () => string | null }) => field.string() } as never)) as unknown as [unknown[][], { name: string }[]];
      if (values.length > 0) rows.push({ table, columns: fields.map((field) => field.name), values });
    }
    return { tables, rows };
  } finally {
    await admin.query(`DROP DATABASE IF EXISTS \`${database}\``);
    await admin.end();
  }
}

export const META_ENGINES: MetaEngine[] = [
  {
    name: 'sqlite',
    available: true,
    async make() {
      const database = sqliteImage === undefined ? new BetterSqlite3(':memory:') : new BetterSqlite3(sqliteImage);
      const meta = createSqliteMetaDb({ database });
      // On a copy it applies nothing: it is what turns the links between tables on for this connection.
      await firstRun(meta);
      sqliteImage ??= database.serialize();
      return { meta, destroy: async () => meta.db.destroy(), again: async () => Promise.resolve({ meta, close: async () => Promise.resolve() }) };
    },
  },
  {
    name: 'postgres',
    available: PG !== undefined,
    async make() {
      const template = await (postgresTemplate ??= makePostgresTemplate());
      const database = freshDbName();
      await onPostgres(`CREATE DATABASE "${database}" TEMPLATE "${template}"`);
      const meta = await openPostgres(database);
      return {
        meta,
        destroy: async () => {
          await meta.db.destroy();
          await onPostgres(`DROP DATABASE IF EXISTS "${database}"`);
        },
        again: async () => {
          const other = await openPostgres(database);
          return { meta: other, close: async () => other.db.destroy() };
        },
      };
    },
  },
  {
    name: 'mysql',
    available: MYSQL !== undefined,
    async make() {
      const base = MYSQL as string;
      const image = await (mysqlImage ??= readMysqlImage());
      const mysqlP = await import('mysql2/promise');
      const database = freshDbName();
      const admin = await mysqlP.createConnection({ uri: base });
      await admin.query(`CREATE DATABASE \`${database}\``);
      await admin.query(`USE \`${database}\``);
      // The links between tables are not asked until every table and row is in.
      await admin.query('SET FOREIGN_KEY_CHECKS = 0');
      for (const table of image.tables) await admin.query(table);
      for (const { table, columns, values } of image.rows) await admin.query(`INSERT INTO \`${table}\` (${columns.map((column) => `\`${column}\``).join(', ')}) VALUES ?`, [values]);
      await admin.end();
      const { createPool } = await import('mysql2');
      const open = (): MetaDb => createMysqlMetaDb({ pool: createPool({ uri: withDatabase(base, database), connectionLimit: 4 }) });
      const meta = open();
      return {
        meta,
        again: async () => {
          const other = open();
          return { meta: other, close: async () => other.db.destroy() };
        },
        destroy: async () => {
          await meta.db.destroy();
          const drop = await mysqlP.createConnection({ uri: base });
          await drop.query(`DROP DATABASE IF EXISTS \`${database}\``);
          await drop.end();
        },
      };
    },
  },
];
