// SPDX-License-Identifier: MIT
/**
 * What is kept in memory for a save, or for everybody, keeps to its bounds: a
 * server with many databases does not read their schemas over and over, work a
 * save sets off does not take on what the save kept, and what `recent()` tells
 * everybody is a second old at most, whoever asked first.
 */
import BetterSqlite3 from 'better-sqlite3';
import { DefaultQueryExecutor } from 'kysely';
import { connectionsRepo, createSqliteMetaDb, firstRun, keptRead, manifestsRepo, optionListsRepo, snapshotsRepo, withKeptReads } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import { keepAddOnInstalls } from '../src/apps/table-ref.js';
import { JobWorker } from '../src/jobs/worker.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { META_ENGINES } from './meta-dialects.js';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const plainly = { encrypt: (value: string) => value, decrypt: (value: string) => value } as never;

it('a save that asks at every row what is installed reads it once a second, and again at once when this server changed it', async () => {
  const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);
  let reads = 0;
  const keeper = keepAddOnInstalls(meta, () => Promise.resolve({ tables: [] }) as never, { stamp: () => Promise.resolve(String((reads += 1))) });
  await withKeptReads(async () => {
    const first = await keeper.fresh();
    for (let row = 0; row < 50; row += 1) expect(await keeper.fresh()).toBe(first);
    expect(reads).toBe(1);
    keeper.changed();
    expect(await keeper.fresh()).not.toBe(first);
    expect(reads).toBe(2);
  });
  // Outside a save every question is read.
  await keeper.fresh();
  await keeper.fresh();
  expect(reads).toBe(4);
});

it('a server with a hundred databases reads no schema again while nothing changes', async () => {
  const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);
  const column = { name: 'id', nativeType: 'text', logicalType: 'text', nullable: false, default: null, isPrimaryKey: true, isUnique: false, isGenerated: false, ordinal: 1, maxLength: null, numericPrecision: null, numericScale: null, enumValues: null, comment: null, semanticType: null, confidence: 0 };
  const table = { id: 'main.t', schema: 'main', name: 't', kind: 'table', system: false, primaryKey: ['id'], uniques: [], indexes: [], checks: [], estimatedRows: 0, comment: null, columns: [column] };
  const ids: string[] = [];
  for (let n = 0; n < 100; n += 1) {
    const { id } = await connectionsRepo(meta, plainly).create({ name: `Database ${String(n)}`, engine: 'sqlite', dataDsn: 'sqlite:none.db', introspectDsn: 'sqlite:none.db' } as never);
    await snapshotsRepo(meta).create({ connectionId: id, source: 'introspection', schema: { dialect: 'sqlite', defaultSchema: 'main', relations: [], enums: [], tables: [table] }, checksum: id } as never);
    ids.push(id);
  }
  const views = createPublicViews(meta);
  for (const id of ids) expect(await views.viewFor(id)).not.toBeNull();
  const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };
  const before = base.executeQuery;
  let read = 0;
  base.executeQuery = function (this: unknown, ...args: unknown[]) {
    if (/^select \* from .adminium_schema_snapshots/i.test((args[0] as { sql: string }).sql)) read += 1;
    return before.apply(this, args);
  };
  try {
    for (const id of ids) await views.viewFor(id);
  } finally {
    base.executeQuery = before;
  }
  expect(read).toBe(0);
}, 120_000);

describe.each(META_ENGINES.map((engine) => [engine.name, engine] as const))('beside a save — %s', (_name, engine) => {
  it.runIf(engine.available)('a job the worker runs after a save nudged it asks the store anew', async () => {
    const store = await engine.make();
    const other = await store.again();
    const seen: string[] = [];
    const read = async () => (await store.meta.db.selectFrom('adminium_option_lists').select('name').where('key', '=', 'sizes').executeTakeFirst())?.name;
    const jobs: { id: string; kind: string }[] = [];
    const runs: Promise<void>[] = [];
    const worker = new JobWorker({ meta: store.meta, registry: { besideKinds: () => [] }, hub: { publish: () => undefined }, pollIntervalMs: 20 } as never);
    // The queue is a list: what is asked is only in whose memory a job runs.
    Object.assign(worker as unknown as Record<string, unknown>, {
      jobs: { claim: () => Promise.resolve(jobs.shift() ?? null) },
      launch: () => {
        const run = keptRead(store.meta, ['adminium_option_lists'], 'sizes', read).then((name) => void seen.push(String(name)));
        runs.push(run);
        return run;
      },
    });
    const list = (name: string) => ({ name, items: [{ value: 's', label: 'S' }] });
    try {
      await optionListsRepo(store.meta).create({ key: 'sizes', ...list('before') } as never);
      worker.start();
      await wait(60);
      await withKeptReads(async () => {
        worker.nudge();
        await Promise.resolve();
      });
      await wait(100);
      jobs.push({ id: 'one', kind: 'x' });
      await wait(100);
      await optionListsRepo(other.meta).update('sizes', list('after') as never);
      jobs.push({ id: 'two', kind: 'x' });
      await wait(150);
      await Promise.all(runs);
      expect(seen).toEqual(['before', 'after']);
    } finally {
      await worker.stop();
      await other.close();
      await store.destroy();
    }
  }, 60_000);

  it.runIf(engine.available)('what is installed is told a second old at most, also when a long save asked for it', async () => {
    const store = await engine.make();
    const other = await store.again();
    try {
      const keeper = keepAddOnInstalls(store.meta, () => Promise.resolve({ tables: [] }) as never);
      let changedAt = 0;
      let first: unknown;
      await withKeptReads(async () => {
        first = await keeper.fresh();
        await wait(100);
        await manifestsRepo(other.meta, plainly).install({ manifestKey: 'stock', version: '1.0.0', kind: 'add-on', source: 'file', document: { kind: 'add-on', key: 'stock' }, status: 'installed', connectionId: null } as never);
        changedAt = Date.now();
        await wait(850);
        await keeper.fresh();
      });
      await wait(Math.max(0, changedAt + 1_300 - Date.now()));
      // Rebuilt, never patched: the very same object would be what stood before the change.
      expect(await keeper.recent()).not.toBe(first);
    } finally {
      await other.close();
      await store.destroy();
    }
  }, 60_000);
});
