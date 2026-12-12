// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The template commands' seams, wired: `template new --from`, `template list`
 * and `new --from` reach the remix (`templates/remix.ts`) and the live
 * templates list (`templates/catalog.ts`) through what `defaultCliDeps()`
 * hands in. The list is on where the command's environment has sites and
 * network features; adminium.dev is a fake here.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { catalogNotHere, cliTemplateCatalog, cliTemplateSeams, fetchTemplatesFrom, remixNotHere, remixWith } from '../src/cli/commands/template/seams.js';
import { runCli } from '../src/cli/run.js';
import { defaultCliDeps } from '../src/cli/runtime.js';
import { fakeDeps, fakeIo } from './cli-helpers.js';
import { catalogOf, pizzeriaTarball, TEMPLATE_KEY, TEMPLATE_VERSION, templatesSite, type SiteTemplate } from './template-remix.helpers.js';

const SITES = { ADMINIUM_EXPERIMENTAL_SITES: 'on' };
const AT = `${TEMPLATE_KEY}@${TEMPLATE_VERSION}`;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'adminium-template-seams-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

async function listed(over: Partial<SiteTemplate> = {}): Promise<SiteTemplate> {
  const packed = await pizzeriaTarball();
  // The list asks for an old Adminium, so this server takes it whatever its version.
  return { key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: { en: 'Pizzeria', de: 'Pizzeria Luigi' }, author: 'Halden Studio', tarball: packed.tarball, integrity: packed.integrity, minAdminiumVersion: '0.0.1', ...over };
}

const appJson = (root: string, key: string): Record<string, unknown> => JSON.parse(readFileSync(join(root, 'apps', key, 'manifest', 'app.json'), 'utf8')) as Record<string, unknown>;

describe('the template seams', () => {
  it('are real in defaultCliDeps(), not the stand-ins', () => {
    const deps = defaultCliDeps();
    expect(typeof deps.remixTemplate).toBe('function');
    expect(deps.remixTemplate).not.toBe(remixNotHere);
    expect(deps.fetchTemplates).not.toBe(catalogNotHere);
    expect(typeof deps.resolveCatalogTemplate).toBe('function');
  });

  it('read the list only where the environment has sites and network features', async () => {
    const one = await listed();
    const calls: string[][] = [];
    const ask = async (env: Record<string, string>) => {
      const site = templatesSite(() => [one]);
      calls.push(site.calls);
      return fetchTemplatesFrom(cliTemplateCatalog(env, { fetchImpl: site.fetch }))();
    };
    expect(await ask({ ADMINIUM_EXPERIMENTAL_SITES: 'off' })).toEqual({ open: false, templates: [] });
    expect(await ask({ ...SITES, ADMINIUM_NETWORK_FEATURES: 'off' })).toEqual({ open: false, templates: [] });
    expect(await ask({ ...SITES, ADMINIUM_NETWORK_FEATURES: 'maybe' })).toEqual({ open: false, templates: [] });
    expect(calls.flat()).toEqual([]);
    // Sites are on by default: an environment that says nothing of them reads the list.
    expect(await ask({})).toEqual({ open: true, templates: [{ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: 'Pizzeria', author: 'Halden Studio' }] });
    expect(await ask(SITES)).toEqual({ open: true, templates: [{ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: 'Pizzeria', author: 'Halden Studio' }] });
    expect(calls.flat()).toEqual(['adminium.dev/api/v1/marketplace/templates', 'adminium.dev/api/v1/marketplace/templates']);
  });

  it('list none withdrawn, and say plainly when adminium.dev does not answer', async () => {
    const one = await listed();
    const site = templatesSite(() => [one, { ...one, key: 'template-gone' }], () => ['template-gone']);
    expect((await fetchTemplatesFrom(cliTemplateCatalog(SITES, { fetchImpl: site.fetch }))()).templates.map((t) => t.key)).toEqual([TEMPLATE_KEY]);
    const down = fetchTemplatesFrom(cliTemplateCatalog(SITES, { fetchImpl: (async () => Promise.reject(new Error('offline'))) as typeof globalThis.fetch }));
    await expect(down()).rejects.toThrow(/adminium\.dev did not answer/);
  });

  it('read a list the operator moved, from its own addresses, and credit what it lists as not reviewed', async () => {
    const one = await listed();
    const hosts = { list: 'staging.example.com', downloads: 'files.staging.example.com' };
    const site = templatesSite(() => [one], () => [], hosts);
    const env = { ...SITES, ADMINIUM_TEMPLATES_CATALOG_URL: 'https://staging.example.com/api/v1/marketplace/templates', ADMINIUM_TEMPLATES_DOWNLOAD_URL: 'https://files.staging.example.com/' };
    const catalog = cliTemplateCatalog(env, { fetchImpl: site.fetch });
    expect((await fetchTemplatesFrom(catalog)()).templates.map((t) => t.key)).toEqual([TEMPLATE_KEY]);
    const prepared = await remixWith(catalog.resolveCatalogTemplate)({ kind: 'catalog', key: TEMPLATE_KEY, version: TEMPLATE_VERSION }, dir);
    expect(prepared.card.template.reviewed).toBe(false);
    expect(site.calls.every((call) => call.includes('staging.example.com'))).toBe(true);
  });

  it('refuse a plain-http list off a test or development server, when the list is asked for and not before', async () => {
    const one = await listed();
    const site = templatesSite(() => [one], () => [], { list: '127.0.0.1:4799', downloads: '127.0.0.1:4799' });
    const local = { ...SITES, ADMINIUM_TEMPLATES_CATALOG_URL: 'http://127.0.0.1:4799/api/v1/marketplace/templates' };
    const refused = cliTemplateCatalog({ ...local, NODE_ENV: 'production' }, { fetchImpl: site.fetch });
    await expect(fetchTemplatesFrom(refused)()).rejects.toThrow(/ADMINIUM_TEMPLATES_CATALOG_URL is plain http/);
    expect(site.calls).toEqual([]);
    const dev = cliTemplateCatalog({ ...local, NODE_ENV: 'development' }, { fetchImpl: site.fetch });
    expect((await fetchTemplatesFrom(dev)()).templates.map((t) => t.key)).toEqual([TEMPLATE_KEY]);
    const nowhere = cliTemplateCatalog({ ...SITES, ADMINIUM_TEMPLATES_CATALOG_URL: 'http://staging.example.com/list', NODE_ENV: 'development' }, { fetchImpl: site.fetch });
    await expect(fetchTemplatesFrom(nowhere)()).rejects.toThrow(/ADMINIUM_TEMPLATES_CATALOG_URL must be one https/);
  });

  it('remix a listed template: read and carded first, written only by the write', async () => {
    const one = await listed();
    const catalog = catalogOf({ [AT]: { name: one.name, author: one.author, tarball: one.tarball, integrity: one.integrity } }, []);
    const prepared = await remixWith(catalog.resolveCatalogTemplate)({ kind: 'catalog', key: TEMPLATE_KEY, version: TEMPLATE_VERSION }, dir);
    expect(catalog.asked).toEqual([AT]);
    expect(prepared.card).toMatchObject({ template: { key: TEMPLATE_KEY, name: 'Pizzeria', author: 'Halden Studio', reviewed: true }, appKey: 'pizzeria', sampleRows: 3 });
    expect(existsSync(join(dir, 'apps'))).toBe(false);
    const written = await prepared.write({ appKey: 'luigis', name: 'Luigi’s', addOns: [] });
    expect(written).toContain('manifest/app.json');
    expect(appJson(dir, 'luigis')).toMatchObject({ key: 'luigis', name: 'Luigi’s', remix: { from: { key: TEMPLATE_KEY, reviewed: true } } });
  });

  it('remix only a file where no list is handed in', async () => {
    await expect(remixWith(undefined)({ kind: 'catalog', key: TEMPLATE_KEY, version: TEMPLATE_VERSION }, dir)).rejects.toMatchObject({ reason: 'NO_CATALOG' });
    const prepared = await remixWith(undefined)({ kind: 'file', bytes: (await listed()).tarball, label: 'pizzeria.tgz' }, dir);
    expect(prepared.card.template).toMatchObject({ reviewed: false, file: 'pizzeria.tgz' });
  });
});

describe('the commands over the live list', () => {
  async function seams(env: Record<string, string>, over: Partial<SiteTemplate> = {}) {
    const one = await listed(over);
    const site = templatesSite(() => [one]);
    return { site, deps: cliTemplateSeams(cliTemplateCatalog(env, { fetchImpl: site.fetch })) };
  }

  it('template new --from <key> takes the version the list gives, remixes it, then makes the folder', async () => {
    writeFileSync(join(dir, 'adminium.config.ts'), 'export default {};\n');
    const { site, deps } = await seams(SITES);
    const io = fakeIo({ interactive: false });
    const code = await runCli(['template', 'new', '--from', TEMPLATE_KEY, '--yes'], { io, deps: { ...fakeDeps({ cwd: dir, env: SITES }), ...deps } });
    expect(code, io.stderr()).toBe(0);
    expect(io.stdout()).toContain('The remix is your app pizzeria');
    expect(appJson(dir, 'pizzeria')).toMatchObject({ remix: { from: { key: TEMPLATE_KEY, version: TEMPLATE_VERSION, author: 'Halden Studio' } } });
    expect(existsSync(join(dir, 'templates', 'pizzeria', 'manifest.json'))).toBe(true);
    // The list for the version, then the list again and the file for the remix: a remix always reads it live.
    expect(site.calls).toEqual(['adminium.dev/api/v1/marketplace/templates', 'adminium.dev/api/v1/marketplace/templates', `downloads.adminium.dev/add-ons/${TEMPLATE_KEY}/${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`]);
  });

  it('template list shows the list’s templates', async () => {
    writeFileSync(join(dir, 'adminium.config.ts'), 'export default {};\n');
    const { deps } = await seams(SITES);
    const io = fakeIo({ interactive: false });
    expect(await runCli(['template', 'list'], { io, deps: { ...fakeDeps({ cwd: dir, env: SITES }), ...deps } })).toBe(0);
    expect(io.stdout()).toContain(`${TEMPLATE_KEY} ${TEMPLATE_VERSION}  "Pizzeria" by Halden Studio`);
  });

  it('new --from <key@version> makes the project from the live list', async () => {
    const { site, deps } = await seams(SITES);
    const io = fakeIo({ interactive: false });
    const code = await runCli(['new', 'my-site', '--yes', '--no-install', '--no-git', '--from', AT], { io, deps: { ...fakeDeps({ cwd: dir, env: SITES }), ...deps } });
    expect(code, io.stderr()).toBe(0);
    expect(io.stdout()).toContain('Remixed Pizzeria 1.2.0 by Halden Studio into apps/pizzeria/.');
    expect(appJson(join(dir, 'my-site'), 'pizzeria')).toMatchObject({ remix: { from: { key: TEMPLATE_KEY, reviewed: true } } });
    expect(site.calls).toContain(`downloads.adminium.dev/add-ons/${TEMPLATE_KEY}/${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`);
  });

  it('new --from refuses a template the list no longer offers, and one too new, writing nothing', async () => {
    const gone = await seams(SITES);
    const io = fakeIo({ interactive: false });
    expect(await runCli(['new', 'my-site', '--yes', '--no-install', '--no-git', '--from', `${TEMPLATE_KEY}@9.9.9`], { io, deps: { ...fakeDeps({ cwd: dir, env: SITES }), ...gone.deps } })).not.toBe(0);
    expect(io.stderr()).toContain("doesn't list the template");
    const later = await seams(SITES, { minAdminiumVersion: '99.0.0' });
    const io2 = fakeIo({ interactive: false });
    expect(await runCli(['new', 'my-site', '--yes', '--no-install', '--no-git', '--from', AT], { io: io2, deps: { ...fakeDeps({ cwd: dir, env: SITES }), ...later.deps } })).not.toBe(0);
    expect(io2.stderr()).toContain('needs a newer Adminium');
    expect(existsSync(join(dir, 'my-site'))).toBe(false);
  });
});
