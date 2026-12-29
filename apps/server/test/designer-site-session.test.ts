// SPDX-License-Identifier: MIT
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
 *  - the blank site applies on every engine, its inbox's table made with the
 *    reply address;
 *  - no rule of a site may mail the address a visitor gave: the allow-list
 *    refuses it, and the operator's reach counts it as mail to the public.
 *
 * Its turns on a whole server are in `operator-ai.test.ts`.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { formsEntriesOf, templateManifestIssues, validateManifest, type AppManifest } from '@adminium/manifest';
import { appTablesRepo } from '@adminium/meta';
import { parseSite } from '@adminium/site';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';

import { publicReach } from '../src/designer/operator-scope.js';
import type { RunnerDeps } from '../src/designer/runner.js';
import type { DesignerSession } from '../src/designer/session-store.js';
import { blankSiteParts, MESSAGES_TABLE, writeBlankSite } from '../src/designer/site/blank.js';
import { SITE_TOOL_NAMES, siteAware, siteTools } from '../src/designer/site/session.js';
import { createSkills } from '../src/designer/skills.js';
import { DESIGNER_TOOL_NAMES } from '../src/designer/tool-types.js';
import { createDesignerTools } from '../src/designer/tools.js';
import { checkApp } from '../src/project/apps/check-app.js';
import { readAppFolder } from '../src/project/apps/read-app.js';
import { useSites } from '../src/sites/document.js';
import { siteFormColumnsOf, siteFormUnfit } from '../src/sites/scope.js';
import { APP_VERSION } from '../src/version.js';
import { tempProject } from './app-project-helpers.js';
import { META_ENGINES } from './meta-dialects.js';
import { applyProject, projectOn } from './site-apply.helpers.js';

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
    // The form's way in is a forms entry a site form may write through: limits per visitor and per name or address,
    // plain text, and one reply address.
    const entries = formsEntriesOf(manifest);
    expect(entries.map((entry) => entry.table)).toEqual([MESSAGES_TABLE]);
    const columns = siteFormColumnsOf(manifest.requiredSchema.tables.find((table) => table.ref === MESSAGES_TABLE)?.columns ?? []);
    expect([...columns.email]).toEqual(['email']);
    expect(siteFormUnfit(entries[0]!, columns)).toBeNull();
    expect(form).toMatchObject({ fields: expect.arrayContaining([{ column: 'email', label: 'contact.email', kind: 'email', required: true }]) });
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

  it('refuses a list its site could not show, in the file it is written in', () => {
    sitesOn();
    const parts = join(root, 'apps', KEY, 'manifest');
    const access = JSON.parse(readFileSync(join(parts, 'access.json'), 'utf8')) as { publicAccess: unknown[] };
    const table = JSON.parse(readFileSync(join(parts, 'tables', `${MESSAGES_TABLE}.json`), 'utf8')) as Record<string, unknown>;
    writeFileSync(join(parts, 'tables', 'projects.json'), JSON.stringify({ ...table, ref: 'projects', keyField: 'title', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'title', type: 'text', maxLength: 80, default: '', rules: { personal: false } }, { ref: 'rank', type: 'int', default: 0 }] }));
    const open = (select: string[]) => writeFileSync(join(parts, 'access.json'), JSON.stringify({ ...access, publicAccess: [...access.publicAccess, { table: 'projects', key: 'site', methods: ['GET'], select, pagination: { defaultLimit: 20, maxLimit: 50, order: 'rank.asc' } }] }));
    open(['id', 'title']);
    expect(errorsOf(root)).toEqual([expect.stringMatching(/^apps\/[^ ]+\/manifest\/access\.json · publicAccess\.1\.pagination\.order · .*table "projects", column "rank"/)]);
    open(['id', 'title', 'rank']);
    expect(errorsOf(root)).toEqual([]);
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

  it('lets no rule mail the address a visitor gave: only staff are written to', () => {
    sitesOn();
    const parts = join(root, 'apps', KEY, 'manifest');
    const rule = (to: Record<string, unknown>) => [
      {
        key: 'thank-the-visitor',
        name: 'Thank the visitor',
        trigger: { kind: 'record.created', table: MESSAGES_TABLE },
        graph: { nodes: [{ id: 'a', kind: 'action', action: { kind: 'email', templateKey: 'thanks', to } }] },
      },
    ];
    const before = publicReach(root, KEY);
    for (const to of [{ kind: 'field', column: 'email' }, { kind: 'fixed' }]) {
      writeFileSync(join(parts, 'automations.json'), JSON.stringify(rule(to)));
      // The allow-list every apply of a site meets, read on the folder as it is.
      expect(templateManifestIssues(readAppFolder(root, KEY).document), JSON.stringify(to)).toContainEqual({ code: 'automation', path: ['automations', 0, 'graph', 'nodes', 0, 'action', 'to'], message: "a site's rules mail only staff: a staff column of the row, or the people a table lists against it" });
      expect(errorsOf(root), JSON.stringify(to)).not.toEqual([]);
      // And the operator's reach counts it as mail to the public, were it ever written.
      expect([...publicReach(root, KEY)].filter((mark) => !before.has(mark)).some((mark) => mark.startsWith('mail:automation:thank-the-visitor:')), JSON.stringify(to)).toBe(true);
    }
    // The blank site itself has no rule and no mail of its own.
    rmSync(join(parts, 'automations.json'));
    expect([...publicReach(root, KEY)].filter((mark) => mark.startsWith('mail:'))).toEqual([]);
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

describe.each(META_ENGINES)('the blank site applied, on $name', (engine) => {
  it.skipIf(!engine.available)('installs with its Messages table and its inbox page, as any folder app does', { timeout: 120_000 }, async () => {
    const project = await projectOn(engine);
    onTestFinished(() => project.close());
    writeBlankSite(project.root, { key: KEY, name: 'Rosa’s Flowers', version: APP_VERSION });
    const installed = await applyProject(project, engine, KEY);
    expect(installed.status, installed.warnings.join('\n')).toBe('installed');
    const manifest = installed.document as { pages?: { ref: string }[] } | undefined;
    expect(manifest?.pages?.map((page) => page.ref)).toEqual([`${KEY}-messages`]);
    // The inbox's table was made, in the app's own name, with the reply address.
    const main = await project.manager.connections.findByProjectKey('main');
    const names = await appTablesRepo(project.meta).realNames(main!.id, KEY);
    expect(names[MESSAGES_TABLE]).toMatch(/messages$/);
    const data = await project.manager.data(main!.id);
    expect(await data.db.selectFrom(names[MESSAGES_TABLE]!).select(['name', 'email', 'message']).execute()).toEqual([]);
  });
});
