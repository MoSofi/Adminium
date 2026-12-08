// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Designer's site sessions (`kind: 'site'`), short of a turn:
 *
 *  - a new site starts blank: one page with a contact form, a theme, the
 *    Messages table and its inbox page, the form a forms entry fit for a site,
 *    the whole of it passing the app check and the site allow-list;
 *  - every check of a site's app holds it to the allow-list (a role, a screen,
 *    a build of its own are refused), and only on a server that has sites;
 *  - a site session's tools have no free file to write, and the page is not
 *    looked at nor judged as a design;
 *  - the blank site applies on every engine, its inbox's table made.
 *
 * Its turns on a whole server are in `operator-ai.test.ts`.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { AdapterRegistry, type AdapterProvider } from '@adminium/engine/adapter';
import { formsEntriesOf, templateManifestIssues, validateManifest, type AppManifest } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo } from '@adminium/meta';
import { parseSite } from '@adminium/site';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';

import { composeServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { ConnectionManager } from '../src/connections/manager.js';
import { registerAdapters } from '../src/connections/register-adapters.js';
import type { RunnerDeps } from '../src/designer/runner.js';
import type { DesignerSession } from '../src/designer/session-store.js';
import { blankSiteParts, MESSAGES_TABLE, writeBlankSite } from '../src/designer/site/blank.js';
import { SITE_TOOL_NAMES, siteAware, siteTools } from '../src/designer/site/session.js';
import { createSkills } from '../src/designer/skills.js';
import { DESIGNER_TOOL_NAMES } from '../src/designer/tool-types.js';
import { createDesignerTools } from '../src/designer/tools.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { checkApp } from '../src/project/apps/check-app.js';
import { readAppFolder } from '../src/project/apps/read-app.js';
import { buildProject } from '../src/project/build.js';
import { syncProjectDatabases } from '../src/project/databases.js';
import { siteFormUnfit } from '../src/sites/scope.js';
import { useSites } from '../src/sites/document.js';
import { APP_VERSION } from '../src/version.js';
import { asProject, tempProject } from './app-project-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaEngine } from './meta-dialects.js';

const KEY = 'rosa-flowers';

/** Sites on for this test only. */
function sitesOn(): void {
  useSites(true);
  onTestFinished(() => {
    useSites(false);
  });
}

const errorsOf = (root: string, key = KEY): string[] =>
  checkApp(root, key, { version: APP_VERSION })
    .findings.filter((finding) => finding.level === 'error')
    .map((finding) => `${finding.file} · ${finding.path} · ${finding.message}`);

const session = (kind?: 'site' | 'skin'): DesignerSession =>
  ({ id: 'ds_000000000000000000000001', ...(kind === undefined ? {} : { kind }), appKey: KEY, title: 'Rosa', target: 'web', connectionId: 'env:ollama', model: 'm', createdAt: 0, updatedAt: 0, turns: 0, version: null, createdApp: true, tokens: { in: 0, out: 0 } }) as DesignerSession;

describe('a new site, started blank', () => {
  let root: string;
  beforeEach(() => {
    root = tempProject('adminium-designer-site-');
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('is one page with a contact form writing Messages, a theme, and the inbox: all of it passes the check and the allow-list', () => {
    sitesOn();
    const written = writeBlankSite(root, { key: KEY, name: 'Rosa’s Flowers', version: APP_VERSION });
    expect(written.sort()).toEqual(['manifest/access.json', 'manifest/app.json', `manifest/pages/${KEY}-messages.json`, 'manifest/tables/messages.json', 'site/site.json']);
    // Unpublished: nobody sees it until the person publishes it.
    expect(existsSync(join(root, 'apps', KEY, 'site', '.published'))).toBe(false);
    expect(errorsOf(root)).toEqual([]);

    const site = parseSite(readFileSync(join(root, 'apps', KEY, 'site', 'site.json'), 'utf8'), { profile: 'site', mode: 'write' });
    expect(site.ok).toBe(true);
    if (!site.ok) return;
    expect(site.document.pages).toHaveLength(1);
    expect(site.document.theme).toBeDefined();
    expect(site.document.words['en']?.['site.name']).toBe('Rosa’s Flowers');
    const form = site.document.pages[0]?.sections.flatMap((section) => section.children).find((element) => element.kind === 'form');
    expect(form).toMatchObject({ entry: MESSAGES_TABLE });

    const folder = readAppFolder(root, KEY);
    expect(templateManifestIssues(folder.document)).toEqual([]);
    const valid = validateManifest(folder.document, { allowLocalPublisher: true });
    if (!valid.ok) throw new Error(JSON.stringify(valid.issues));
    const manifest = valid.manifest as AppManifest;
    // The inbox: a staff page on the table, and no roles of its own (a site carries none).
    expect(manifest.pages.map((page) => page.ref)).toEqual([`${KEY}-messages`]);
    expect(manifest.roles).toBeUndefined();
    // The form's way in is a forms entry a site form may write through: limits per visitor and per name, plain text.
    const entries = formsEntriesOf(manifest);
    expect(entries.map((entry) => entry.table)).toEqual([MESSAGES_TABLE]);
    const text = new Set(manifest.requiredSchema.tables.find((table) => table.ref === MESSAGES_TABLE)?.columns.flatMap((column) => (column.type === 'text' ? [column.ref] : [])));
    expect(siteFormUnfit(entries[0]!, text)).toBeNull();
    // Every field the form draws is a column the entry lets it fill.
    if (form?.kind === 'form' && 'fields' in form) expect(form.fields.map((field) => field.column).every((column) => entries[0]!.writable.includes(column))).toBe(true);
  });

  it('keeps a long name to what a site’s title takes, and never writes over a folder that holds something', () => {
    const name = 'A'.repeat(80);
    const doc = blankSiteParts({ key: KEY, name, version: APP_VERSION })['site/site.json'] as { words: Record<string, Record<string, string>> };
    expect(doc.words['en']?.['site.name']).toHaveLength(70);
    mkdirSync(join(root, 'apps', KEY), { recursive: true });
    writeFileSync(join(root, 'apps', KEY, 'notes.md'), 'mine');
    expect(() => writeBlankSite(root, { key: KEY, name: 'Rosa', version: APP_VERSION })).toThrow(/not empty/);
    expect(readFileSync(join(root, 'apps', KEY, 'notes.md'), 'utf8')).toBe('mine');
  });
});

describe('every check of a site’s app holds it to what a site may hold', () => {
  let root: string;
  beforeEach(() => {
    root = tempProject('adminium-designer-site-');
    writeBlankSite(root, { key: KEY, name: 'Rosa', version: APP_VERSION });
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('refuses a role, in the file it is written in', () => {
    sitesOn();
    const parts = join(root, 'apps', KEY, 'manifest');
    writeFileSync(join(parts, 'roles.json'), JSON.stringify([{ key: 'staff', name: 'Staff', permissions: [`page:@${KEY}-messages:view`] }]));
    expect(errorsOf(root)).toEqual([`apps/${KEY}/manifest/roles.json ·  · "roles" (roles.json) is not part of a site: take it out`]);
  });

  it('refuses screens of its own and a build of its own', () => {
    sitesOn();
    const file = join(root, 'apps', KEY, 'manifest', 'app.json');
    const app = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...app, frontends: [{ side: 'staff', kind: 'none' }, { side: 'customer', kind: 'spa' }] }));
    writeFileSync(join(root, 'apps', KEY, 'build.json'), JSON.stringify({ command: 'npm run build' }));
    const errors = errorsOf(root).join('\n');
    expect(errors).toContain('a site has no screens of its own');
    expect(errors).toContain(`apps/${KEY}/build.json ·  · is a build of the app’s own, and a site is drawn by Adminium`);
  });

  it('is an ordinary app’s check on a server without sites', () => {
    const parts = join(root, 'apps', KEY, 'manifest');
    writeFileSync(join(parts, 'roles.json'), JSON.stringify([{ key: 'staff', name: 'Staff', permissions: [] }]));
    expect(errorsOf(root).join('\n')).not.toContain('not part of a site');
  });
});

describe('a site session’s tools and turn', () => {
  it('has no free file to write, and keeps each of its tools as the app’s list gates it', () => {
    const root = tempProject('adminium-designer-site-');
    try {
      const all = createDesignerTools({ root, version: APP_VERSION, designer: () => ({ store: { messages: () => [] } }) as never, skills: createSkills(), listAddOns: async () => [], mode: 'live' }, KEY);
      expect(all.map((tool) => tool.name)).toEqual(expect.arrayContaining(['write_file', 'edit_file', 'delete_file', 'add_side']));
      const mine = siteTools(session('site'), all);
      const names = mine.map((tool) => tool.name);
      for (const never of ['write_file', 'edit_file', 'delete_file', 'add_side', 'add_ui_part', 'set_style', 'request_package', 'run_tests', 'use_html_site', 'build_sides']) expect(names).not.toContain(never);
      expect(names.every((name) => SITE_TOOL_NAMES.includes(name))).toBe(true);
      // The very tools of the app's list, not copies: each keeps its gates.
      for (const tool of mine) expect(all).toContain(tool);
      // An app session keeps them all.
      expect(siteTools(session(), all)).toEqual(all);
      // Every name is one the Designer has: a renamed tool would fall out silently.
      for (const name of SITE_TOOL_NAMES) expect(DESIGNER_TOOL_NAMES as readonly string[]).toContain(name);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('is not looked at, nor judged as a design, nor advised; everything else is the app’s', async () => {
    const deps = {
      problems: () => ['a problem'],
      advice: () => ['some advice'],
      design: () => ['a design line'],
      sight: async () => ({ text: 'the page' }),
      closing: () => ['a closing word'],
    } as unknown as RunnerDeps;
    const aware = siteAware(deps);
    const signal = new AbortController().signal;
    expect(aware.advice?.(session('site'))).toEqual([]);
    expect(await aware.design?.(session('site'))).toEqual([]);
    expect(await aware.sight?.(session('site'), { since: 0, signal, again: false })).toBeNull();
    expect(aware.problems?.(session('site'))).toEqual(['a problem']);
    expect(aware.closing?.(session('site'))).toEqual(['a closing word']);
    expect(aware.advice?.(session())).toEqual(['some advice']);
    expect(await aware.design?.(session())).toEqual(['a design line']);
    expect(await aware.sight?.(session(), { since: 0, signal, again: false })).toEqual({ text: 'the page' });
    // Parts a runner was not given stay absent.
    expect(siteAware({} as RunnerDeps)).toEqual({});
  });
});

// ── the blank site applied, on every engine ─────────────────────────────────

/** A project whose meta store and `main` database are both on the engine, each a database of its own. */
async function projectOn(engine: MetaEngine): Promise<{ root: string; meta: Awaited<ReturnType<MetaEngine['make']>>['meta']; manager: ConnectionManager; dataDir: string; close: () => Promise<void> }> {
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

describe.each(META_ENGINES)('the blank site applied, on $name', (engine) => {
  it.skipIf(!engine.available)('installs with its Messages table and its inbox page, as any folder app does', { timeout: 120_000 }, async () => {
    const project = await projectOn(engine);
    onTestFinished(() => project.close());
    writeBlankSite(project.root, { key: KEY, name: 'Rosa’s Flowers', version: APP_VERSION });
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

    const installed = (await manifestsRepo(project.meta, dsnCryptoFromSecret(TEST_SECRET)).listByKey(KEY))[0];
    expect(installed?.row.status, warn.join('\n')).toBe('installed');
    const manifest = installed?.document as { pages?: { ref: string }[] } | undefined;
    expect(manifest?.pages?.map((page) => page.ref)).toEqual([`${KEY}-messages`]);
    // The inbox's table was made, in the app's own name.
    const main = await project.manager.connections.findByProjectKey('main');
    const names = await appTablesRepo(project.meta).realNames(main!.id, KEY);
    expect(names[MESSAGES_TABLE]).toMatch(/messages$/);
  });
});
