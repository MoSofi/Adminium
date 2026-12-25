// SPDX-License-Identifier: MIT
/**
 * EVERY JOB FITS THE QUEUE, WHATEVER AN APP, ITS TABLES AND ITS ROWS ARE CALLED.
 *
 * A job is queued under a key, so a second ask while the first waits is the
 * same job. PostgreSQL and MySQL hold 120 characters of it, and a table's and
 * a row's name can be longer by themselves: "End every membership" was answered
 * with an error there, and other jobs were lost without a word. SQLite, which
 * most tests run on, keeps any length.
 *
 * The queue shortens a key itself (`jobsRepo.enqueue`). Here every kind the
 * whole server registers, and every key as the source spells it, goes through
 * with the longest names Adminium takes, on every engine a store can be on.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, jobsRepo, type MetaDb } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { composeServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { ConnectionManager } from '../src/connections/manager.js';
import { confirmMailDedupe } from '../src/desk/mail/links.js';
import { issueJobKey } from '../src/issues/watch.js';
import { addOnEventKind } from '../src/jobs/add-on-events.js';
import { downloadDedupeKey } from '../src/jobs/add-on-acquire.js';
import { appDownloadDedupeKey } from '../src/jobs/app-acquire.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { endEveryJob } from '../src/memberships/end-every.js';
import { membershipsSweepKey } from '../src/memberships/sweep.js';
import { paymentsSweepKey } from '../src/payments/sweep.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const AT = 1_750_000_000_000;

/** The longest of each: an id, an app's or add-on's key, a table with its schema, a column, a row's key. */
const ID = `conn_${'0'.repeat(26)}`;
const APP = 'a'.repeat(80);
const TABLE = `${'s'.repeat(63)}.${'t'.repeat(64)}`;
const COLUMN = 'c'.repeat(64);
const ROW = 'r'.repeat(512);
const NAMES = [ID, APP, TABLE, COLUMN, ROW].join(':');

/** Every kind the whole server registers, in its widest shape. */
async function registeredKinds(): Promise<string[]> {
  const meta: MetaDb = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);
  const runService = createRunService({ meta });
  const composed = await composeServer({
    env: makeEnv({ ADMINIUM_RUNTIME: 'desktop', ADMINIUM_BOOT_TOKEN: 'a'.repeat(64), ADMINIUM_BRIDGE_ORIGINS: 'https://adminium.dev' }),
    metaStore: { meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => undefined },
    manager: new ConnectionManager({ meta, crypto: dsnCryptoFromSecret(TEST_SECRET), metaDsn: null }),
    runService,
    applyService: createApplyService({ meta, runService }),
    allowed: { templates: [], widgets: [], widgetContracts: {} },
    logger: false,
    telemetry: false,
    onMetaRelocated: () => undefined,
    project: { root: tmpdir(), mode: 'server', log: () => undefined, warn: () => undefined },
  });
  await composed.app.ready();
  const kinds = composed.jobs.registry.kinds();
  await composed.app.close();
  await meta.db.destroy();
  return kinds;
}

const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.ts'))
  .map((file) => ({ file: relative(SRC, join(SRC, file)), text: readFileSync(join(SRC, file), 'utf8') }));

/** Every key the source spells in place, with a long name for each value put into it (which begins as the source names it, so two spellings stay two). */
const spelledKeys = (): string[] => {
  const keys = new Set<string>();
  for (const { text } of sources) for (const [, spelled] of text.matchAll(/dedupeKey: `([^`]*)`/g)) keys.add(spelled!.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, (value) => value.padEnd(ROW.length, 'r')));
  return [...keys];
};

/** The keys a function spells, with the longest names. */
const builtKeys = (): string[] => [
  endEveryJob({ connectionId: ID, appKey: APP, membersTable: TABLE }, false, null, AT).dedupeKey,
  issueJobKey({ installId: ID, issue: { key: APP } } as never, ROW),
  confirmMailDedupe({ connectionId: ID, tickets: { id: TABLE } } as never, ROW),
  downloadDedupeKey(APP, `1.0.0-${'9'.repeat(80)}`),
  appDownloadDedupeKey(APP, `1.0.0-${'9'.repeat(80)}`),
  paymentsSweepKey(APP, 'live'),
  membershipsSweepKey(APP, 'live'),
];

it('no caller cuts a key by itself: two that begin alike would be one', () => {
  const cut = sources.flatMap(({ file, text }) => [...text.matchAll(/dedupeKey: `[^\n]*`\s*\.(?:slice|substring|substr)\(/g)].map(() => file));
  expect(cut).toEqual([]);
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`every job with long names [${engine.name}]`, () => {
    let handle: MetaHandle;
    let kinds: string[];
    beforeAll(async () => {
      handle = await engine.make();
      kinds = [...(await registeredKinds()), addOnEventKind(APP, 'e'.repeat(80))];
    }, 120_000);
    afterAll(async () => handle?.destroy());

    /** Queued twice it is one job, found by its key; one that differs in its last character is another; ended, the key is free. */
    async function goesThrough(kind: string, key: string): Promise<void> {
      const jobs = jobsRepo(handle.meta);
      const first = await jobs.enqueue({ kind, payload: {}, dedupeKey: key }, AT);
      expect((await jobs.enqueue({ kind, payload: {}, dedupeKey: key }, AT)).id, key).toBe(first.id);
      expect((await jobs.active(key))?.id, key).toBe(first.id);
      const other = await jobs.enqueue({ kind, payload: {}, dedupeKey: `${key}~` }, AT);
      expect(other.id, key).not.toBe(first.id);
      expect(await jobs.findById(first.id), key).toMatchObject({ kind, dedupeKey: first.dedupeKey });
      await jobs.cancel(first.id, AT);
      expect(await jobs.active(key), key).toBeNull();
      await jobs.cancel(other.id, AT);
    }

    it('of every kind the server runs', async () => {
      expect(kinds.length).toBeGreaterThan(80);
      for (const kind of kinds) await goesThrough(kind, `${kind}:${NAMES}`);
    }, 120_000);

    it('under every key the source spells', async () => {
      const keys = [...spelledKeys(), ...builtKeys()];
      expect(keys.length).toBeGreaterThan(60);
      expect(keys.filter((key) => key.length > 120).length).toBeGreaterThan(50);
      for (const key of keys) await goesThrough('x', key);
    }, 120_000);
  });
}
