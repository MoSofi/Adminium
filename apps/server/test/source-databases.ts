// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A throwaway SOURCE database on each engine (not the meta store: see
 * `meta-dialects.ts` for that), for suites whose claim is about the SQL a
 * figure runs. The postgres and mysql legs gate on TEST_POSTGRES_URL /
 * TEST_MYSQL_URL and skip green without them; `''` counts as absent.
 */

import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';

export type SourceDialect = 'sqlite' | 'postgres' | 'mysql';

const POSTGRES_URL = process.env['TEST_POSTGRES_URL'] || undefined;
const MYSQL_URL = process.env['TEST_MYSQL_URL'] || undefined;

/** Each engine, and whether this run can reach it. */
export const SOURCE_LEGS: [SourceDialect, boolean][] = [
  ['sqlite', true],
  ['postgres', POSTGRES_URL !== undefined],
  ['mysql', MYSQL_URL !== undefined],
];

/** A new, empty database on `dialect` (a file in `dir` for SQLite), and how to drop it again. */
export async function freshSourceDatabase(dialect: SourceDialect, dir: string, prefix = 'adminium_src'): Promise<{ dsn: string; drop: () => Promise<void> }> {
  const name = `${prefix}_${randomBytes(4).toString('hex')}`;
  if (dialect === 'sqlite') {
    const file = join(dir, `${name}.db`);
    new BetterSqlite3(file).close();
    return { dsn: `sqlite:${file}`, drop: async () => undefined };
  }
  if (dialect === 'postgres') {
    const { Client } = await import('pg');
    const admin = new Client({ connectionString: POSTGRES_URL });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    const url = new URL(POSTGRES_URL as string);
    url.pathname = `/${name}`;
    return {
      dsn: url.toString(),
      drop: async () => {
        const again = new Client({ connectionString: POSTGRES_URL });
        await again.connect();
        await again.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
        await again.end();
      },
    };
  }
  const mysql = await import('mysql2/promise');
  const admin = await mysql.createConnection(MYSQL_URL as string);
  await admin.query(`CREATE DATABASE \`${name}\``);
  await admin.end();
  const url = new URL(MYSQL_URL as string);
  url.pathname = `/${name}`;
  return {
    dsn: url.toString(),
    drop: async () => {
      const again = await mysql.createConnection(MYSQL_URL as string);
      await again.query(`DROP DATABASE IF EXISTS \`${name}\``);
      await again.end();
    },
  };
}
