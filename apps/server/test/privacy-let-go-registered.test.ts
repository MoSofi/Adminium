// SPDX-License-Identifier: MIT
/**
 * The job that makes sure of what an emptied row lets go of is there on every
 * server: one that serves no public API empties what an add-on still held of a
 * removed person too, and queues it.
 */
import { tmpdir } from 'node:os';

import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, type MetaDb } from '@adminium/meta';
import { expect, it } from 'vitest';

import { composeServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { ConnectionManager } from '../src/connections/manager.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { LET_GO_JOB } from '../src/privacy/let-go.js';
import { makeEnv, TEST_SECRET } from './helpers.js';

it.each([
  ['without the public API', {}],
  ['with it', { ADMINIUM_PUBLIC_API_ORIGINS: 'self', HOST: '127.0.0.1' }],
])('a server %s takes the job', async (_name, env) => {
  const meta: MetaDb = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);
  const runService = createRunService({ meta });
  const composed = await composeServer({
    env: makeEnv(env),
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
  expect(composed.jobs.registry.get(LET_GO_JOB)?.internal).toBe(true);
  await composed.app.close();
  await meta.db.destroy();
});
