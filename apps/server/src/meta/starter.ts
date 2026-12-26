// SPDX-License-Identifier: MIT
/**
 * The starter store: an embedded SQLite meta store with every migration
 * applied and nothing else in it, made while the Docker image is built.
 *
 * WHY. A first start used to run every migration (195 of them on 0.4.15). On
 * a server that hosts many small instances that is the heaviest minute of an
 * instance's life: seconds of CPU, and memory the process never gives back.
 * All of them end at the same tables, so the image carries the result and a
 * first start copies it.
 *
 * WHAT IS IN IT. Tables and the migration ledger. No role, no setting, no
 * e-mail template, no id: `firstRun` writes those into the copy, as it does
 * into a store it migrated itself, so two instances never share an instance id
 * or a setup token. {@link writeStarterStore} refuses to write one that holds
 * any other row.
 *
 * WHEN IT IS USED. Only for the embedded store (`<dataDir>/meta.db`), only
 * when that file does not exist, and only when the starter was made from
 * exactly this build's migrations ({@link migrationsDigest}). Anything else,
 * a missing file or a failed copy included, is a first start as it always was.
 * An npm install, a dev checkout and the desktop app have no starter.
 */
import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ALL_MIGRATIONS, applyMigrations, migrationChecksum } from '@adminium/meta';
import { sql } from 'kysely';

import { connectMetaStore } from './store.js';

/** `<server package>/starter-store`: the image's `/app/starter-store`. The hop is the same from `src/` and `dist/`. */
export const STARTER_STORE_DIR = fileURLToPath(new URL('../../starter-store/', import.meta.url));

const STORE_FILE = 'meta.db';
const DIGEST_FILE = 'migrations.sha256';

/** One hash over every migration this build has, in order: names and bodies. */
export function migrationsDigest(): string {
  const hash = createHash('sha256');
  for (const migration of ALL_MIGRATIONS) hash.update(`${migrationChecksum(migration)}\n`);
  return hash.digest('hex');
}

/**
 * Put the starter at `file`, which must not exist. True when it did.
 *
 * The copy is written beside its place and linked in whole, so a process that
 * is stopped halfway leaves no half database, and one that lost a race to
 * another start leaves the winner's alone.
 */
export function placeStarterStore(file: string, dir: string = STARTER_STORE_DIR): boolean {
  const store = join(dir, STORE_FILE);
  const digest = join(dir, DIGEST_FILE);
  // A journal without its database is somebody's lost file, not a first start.
  if (existsSync(file) || existsSync(`${file}-wal`) || existsSync(`${file}-journal`)) return false;
  if (!existsSync(store) || !existsSync(digest)) return false;
  const partial = `${file}.starter-${String(process.pid)}`;
  try {
    if (readFileSync(digest, 'utf8').trim() !== migrationsDigest()) return false;
    mkdirSync(dirname(file), { recursive: true });
    const handle = openSync(partial, 'w');
    try {
      writeFileSync(handle, readFileSync(store));
      fsyncSync(handle);
    } finally {
      closeSync(handle);
    }
    try {
      linkSync(partial, file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
      // A disk without hard links (some network mounts).
      if (existsSync(file)) return false;
      renameSync(partial, file);
    }
    return true;
  } catch {
    return false;
  } finally {
    rmSync(partial, { force: true });
  }
}

/** Make the starter in `dir` (`scripts/release/make-starter-store.mjs`, in the image's build). */
export async function writeStarterStore(dir: string): Promise<{ file: string; migrations: number }> {
  const file = join(dir, STORE_FILE);
  rmSync(file, { force: true });
  mkdirSync(dir, { recursive: true });
  const store = await connectMetaStore({ url: `sqlite:${file}`, engine: 'sqlite', source: 'embedded' });
  let migrations: number;
  try {
    migrations = (await applyMigrations(store.meta.db, { dialect: 'sqlite' })).applied.length;
    const tables = await sql<{ name: string }>`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`.execute(store.meta.db);
    for (const { name } of tables.rows) {
      if (name === 'adminium_migrations') continue;
      const { rows } = await sql<{ n: number }>`SELECT count(*) AS n FROM ${sql.table(name)}`.execute(store.meta.db);
      if ((rows[0]?.n ?? 0) > 0) throw new Error(`the starter store must hold no rows, and ${name} has ${String(rows[0]?.n)}`);
    }
    await sql`VACUUM`.execute(store.meta.db);
  } finally {
    await store.close();
  }
  writeFileSync(join(dir, DIGEST_FILE), `${migrationsDigest()}\n`);
  return { file, migrations };
}
