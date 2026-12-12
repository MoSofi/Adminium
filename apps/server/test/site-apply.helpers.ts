// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's app applied as the server applies it, on every engine: a project
 * whose meta store and `main` database are each a database of their own on
 * the engine, and the whole server composed over it with sites on, so its
 * folder apps install at boot.
 */
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { AdapterRegistry, type AdapterProvider } from '@adminium/engine/adapter';
import { manifestsRepo } from '@adminium/meta';
import { onTestFinished } from 'vitest';

import { composeServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { ConnectionManager } from '../src/connections/manager.js';
import { registerAdapters } from '../src/connections/register-adapters.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { buildProject } from '../src/project/build.js';
import { syncProjectDatabases } from '../src/project/databases.js';
import { useSites } from '../src/sites/document.js';
import { APP_VERSION } from '../src/version.js';
import { asProject } from './app-project-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import type { MetaEngine } from './meta-dialects.js';

export interface SiteProject {
  root: string;
  meta: Awaited<ReturnType<MetaEngine['make']>>['meta'];
  manager: ConnectionManager;
  dataDir: string;
  close: () => Promise<void>;
}

/** A project whose meta store and `main` database are both on the engine, each a database of its own. */
export async function projectOn(engine: MetaEngine): Promise<SiteProject> {
  const dir = await mkdtemp(join(tmpdir(), 'adminium-site-blank-'));
  const handle = await engine.make();
  const name = `adminium_site_${randomBytes(4).toString('hex')}`;
  let dsn: string;
  let drop: () => Promise<void> = async () => undefined;
  if (engine.name === 'sqlite') {
    const file = join(dir, 'main.db');
    new BetterSqlite3(file).close();
    dsn = `sqlite:${file}`;
  } else if (engine.name === 'postgres') {
    const base = process.env['TEST_POSTGRES_URL'] as string;
    const { default: pg } = await import('pg');
    const admin = new pg.Client({ connectionString: base });
    await admin.connect();
    await admin.query(`CREATE DATABASE "${name}"`);
    await admin.end();
    const url = new URL(base);
    url.pathname = `/${name}`;
    dsn = url.toString();
    drop = async () => {
      const again = new pg.Client({ connectionString: base });
      await again.connect();
      await again.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await again.end();
    };
  } else {
    const base = process.env['TEST_MYSQL_URL'] as string;
    const mysql = await import('mysql2/promise');
    const admin = await mysql.createConnection({ uri: base });
    await admin.query(`CREATE DATABASE \`${name}\``);
    await admin.end();
    const url = new URL(base);
    url.pathname = `/${name}`;
    dsn = url.toString();
    drop = async () => {
      const again = await mysql.createConnection({ uri: base });
      await again.query(`DROP DATABASE IF EXISTS \`${name}\``);
      await again.end();
    };
  }
  const registry = new AdapterRegistry<AdapterProvider>();
  await registerAdapters(registry);
  const manager = new ConnectionManager({ meta: handle.meta, crypto: dsnCryptoFromSecret(TEST_SECRET), registry, metaDsn: null, blockLoopback: false });
  await syncProjectDatabases({ manager, meta: handle.meta, root: dir, databases: new Map([['main', dsn]]), missing: [], log: () => undefined, warn: () => undefined });
  const dataDir = join(dir, '.data');
  mkdirSync(dataDir, { recursive: true });
  return {
    root: asProject(dir),
    meta: handle.meta,
    manager,
    dataDir,
    async close() {
      await manager.disposeAll().catch(() => undefined);
      await handle.destroy().catch(() => undefined);
      await drop().catch(() => undefined);
      await rm(dir, { recursive: true, force: true });
    },
  };
}

/**
 * The project built and the whole server composed over it, sites on, as `adminium dev` boots it: its folder apps are
 * applied. The app's install as the store keeps it, and what the server warned of. Closed when the test finishes.
 */
export async function applyProject(project: SiteProject, engine: MetaEngine, appKey: string): Promise<{ status: string | undefined; document: unknown; warnings: string[] }> {
  const warn: string[] = [];
  await buildProject({ root: project.root, configFile: join(project.root, 'adminium.config.ts') }, { version: APP_VERSION });
  const runService = createRunService({ meta: project.meta });
  const composed = await composeServer({
    env: makeEnv({ HOST: '127.0.0.1', ADMINIUM_DATA_DIR: project.dataDir, ADMINIUM_EXPERIMENTAL_SITES: 'on' }),
    metaStore: { meta: project.meta, url: `${engine.name}://test`, engine: engine.name, source: 'embedded', close: async () => Promise.resolve() },
    manager: project.manager,
    runService,
    applyService: createApplyService({ meta: project.meta, runService }),
    allowed: null,
    logger: false,
    telemetry: false,
    project: { root: project.root, mode: 'dev', log: () => undefined, warn: (line) => warn.push(line), databases: ['main'] },
  });
  onTestFinished(async () => {
    useSites(false);
    await composed.app.close();
  });
  await composed.app.ready();
  await composed.addOnsLoaded;
  await composed.jobs.worker.stop();
  composed.jobs.scheduler.stop();
  const installed = (await manifestsRepo(project.meta, dsnCryptoFromSecret(TEST_SECRET)).listByKey(appKey))[0];
  return { status: installed?.row.status, document: installed?.document, warnings: warn };
}
