// SPDX-License-Identifier: MIT
/**
 * The starter store (`meta/starter.ts`): a first start on a copy ends in the
 * same tables as one that ran the migrations, with an instance id and a setup
 * token of its own; and a starter that does not fit is not used.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { firstRun, settingsRepo } from '@adminium/meta';

import { placeStarterStore, writeStarterStore } from '../src/meta/starter.js';
import { openMetaStore } from '../src/meta/store.js';

const SECRET = 'starter-store-test-secret-0123456789abcdef';

let root: string;
let starter: string;
let dataDir: string;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'starter-store-'));
  starter = join(root, 'starter');
  await writeStarterStore(starter);
}, 120_000);
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});
beforeEach(() => {
  dataDir = mkdtempSync(join(root, 'data-'));
});

/** Every table, index and trigger as SQLite wrote it down. */
function schemaOf(file: string): unknown[] {
  const db = new BetterSqlite3(file, { readonly: true });
  try {
    return db.prepare("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name").all();
  } finally {
    db.close();
  }
}

async function start(dir: string, from: string | null): Promise<{ applied: number; instanceId: string | null; setupLedger: number }> {
  const store = await openMetaStore({ dataDir: dir, secret: SECRET, ...(from === null ? {} : { placeStarter: (file: string) => placeStarterStore(file, from) }) });
  try {
    const { appliedMigrations } = await firstRun(store.meta);
    const oldest = await store.meta.db.selectFrom('adminium_migrations').select(({ fn }) => fn.min('appliedAt').as('at')).executeTakeFirstOrThrow();
    return { applied: appliedMigrations.length, instanceId: (await settingsRepo(store.meta).get('system.instanceId')) as string | null, setupLedger: Number(oldest.at) };
  } finally {
    await store.close();
  }
}

describe('the starter store', () => {
  it('gives a first start the tables the migrations make, and nothing to migrate', async () => {
    const began = Date.now();
    const copied = await start(dataDir, starter);
    const other = mkdtempSync(join(root, 'data-'));
    const migrated = await start(other, null);

    expect(copied.applied).toBe(0);
    expect(migrated.applied).toBeGreaterThan(190);
    expect(schemaOf(join(dataDir, 'meta.db'))).toEqual(schemaOf(join(other, 'meta.db')));
    expect(copied.setupLedger).toBeGreaterThanOrEqual(began);
    expect(readdirSync(dataDir).filter((name) => name.includes('starter'))).toEqual([]);
  }, 60_000);

  it('gives two instances ids of their own', async () => {
    const other = mkdtempSync(join(root, 'data-'));
    const [a, b] = [await start(dataDir, starter), await start(other, starter)];
    expect(a.instanceId).toEqual(expect.any(String));
    expect(a.instanceId).not.toBe(b.instanceId);
  }, 60_000);

  it('never replaces a store, nor takes the place of one whose journal is left', () => {
    const file = join(dataDir, 'meta.db');
    writeFileSync(file, 'mine');
    expect(placeStarterStore(file, starter)).toBe(false);
    expect(readFileSync(file, 'utf8')).toBe('mine');
    rmSync(file);
    writeFileSync(`${file}-wal`, '');
    expect(placeStarterStore(file, starter)).toBe(false);
    expect(existsSync(file)).toBe(false);
  });

  it('is left alone when it was made from other migrations, or is not there', async () => {
    const stale = join(root, 'stale');
    await writeStarterStore(stale);
    writeFileSync(join(stale, 'migrations.sha256'), 'of another release\n');
    expect(placeStarterStore(join(dataDir, 'meta.db'), stale)).toBe(false);
    expect(placeStarterStore(join(dataDir, 'meta.db'), join(root, 'nowhere'))).toBe(false);
    expect((await start(dataDir, stale)).applied).toBeGreaterThan(190);
  }, 60_000);
});
