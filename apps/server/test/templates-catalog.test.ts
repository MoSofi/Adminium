// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The templates list on this server: the site's `adminium-templates/1` list
 * read item by item (anything not a published `template-` release, or credited
 * to a name that reads as Adminium's, is not offered), fetched only behind its
 * three switches, read LIVE for every remix (a listing withdrawn after the
 * kept copy is refused at once), the file checked against the list's
 * fingerprint, and the one place a `template-` key resolves: the app and
 * add-on feeds skip one, their kept copies refuse one, and both upload routes
 * refuse one.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { MARKETPLACE_FORMAT, addOnItemWireSchema, appItemWireSchema, parseShelf } from '@adminium/manifest';
import { createSqliteMetaDb, firstRun, settingsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';

import { addOnCatalogFromShelf, TEMPLATE_IN_MAIN_FEED } from '../src/add-ons/catalog.js';
import { createAddOnStore, sha512Integrity } from '../src/add-ons/store.js';
import { appCatalogFromShelf } from '../src/apps/catalog.js';
import { createAppStore } from '../src/apps/store.js';
import { addOnEntryFromCache } from '../src/jobs/add-on-acquire.js';
import { appEntryFromCache } from '../src/jobs/app-acquire.js';
import { useSites } from '../src/sites/document.js';
import {
  authorNameProblem,
  createTemplateCatalog,
  findTemplate,
  isTemplateKey,
  parseTemplatesDocument,
  readTemplatesCache,
  TEMPLATES_CACHE_MAX_AGE_MS,
  TEMPLATES_CATALOG_ENABLED_SETTING,
  templatesUrl,
} from '../src/templates/catalog.js';
import { refuseTemplateUpload } from '../src/templates/upload-refusal.js';

const TARBALL = new Uint8Array(Buffer.from('a template package, as bytes'));
const INTEGRITY = sha512Integrity(TARBALL);

const template = (key: string, over: Record<string, unknown> = {}) => ({
  key,
  status: 'published',
  name: { en: 'Pizza place', de: 'Pizzeria' },
  tagline: { en: 'A menu, opening hours and a booking request' },
  author: { name: 'Mo Baker', page: 'https://adminium.dev/authors/mo-baker/' },
  publisher: 'adminium',
  license: 'MIT',
  languages: ['en', 'de'],
  art: { shots: [{ src: 'https://adminium.dev/s/p.png', thumb: 'https://adminium.dev/s/p-t.png', label: { en: 'Home' } }] },
  links: { page: `https://adminium.dev/marketplace/templates/${key}/`, demo: `https://demo.adminium.dev/${key}/` },
  release: { version: '1.0.0', integrity: INTEGRITY, minAdminiumVersion: '0.3.95' },
  file: { url: `https://downloads.adminium.dev/add-ons/${key}/${key}-1.0.0.tgz`, size: TARBALL.byteLength },
  somethingNew: { the: 'site may add fields' },
  ...over,
});

const DOC = {
  format: 'adminium-templates/1',
  generatedAt: '2026-12-08T00:00:00Z',
  templates: [
    template('template-pizza'),
    template('template-own', { author: { name: 'Adminium' } }),
    template('template-fake', { author: { name: 'Adm1nium Team' } }),
    template('template-hidden-name', { author: { name: 'Mo​Baker' } }),
    template('template-quiet', { status: 'hidden' }),
    template('template-soon', { release: null }),
    template('pizza'),
    template('template-other', { publisher: 'someone-else' }),
    { key: 42 },
  ],
  withdrawn: [{ key: 'template-copied', at: '2026-12-07T00:00:00Z', reason: 'It copied a real restaurant' }, { key: 'not-a-template', at: 'x', reason: '' }],
};

describe('the templates list', () => {
  it('reads each template on its own and offers only published template releases', () => {
    const parsed = parseTemplatesDocument(DOC, 1000)!;
    expect(parsed.templates.map((t) => t.key)).toEqual(['template-pizza', 'template-own']);
    expect(parsed.templates[0]).toEqual({
      key: 'template-pizza',
      version: '1.0.0',
      name: { en: 'Pizza place', de: 'Pizzeria' },
      tagline: { en: 'A menu, opening hours and a booking request' },
      author: { name: 'Mo Baker', page: 'https://adminium.dev/authors/mo-baker/' },
      license: 'MIT',
      languages: ['en', 'de'],
      shots: [{ src: 'https://adminium.dev/s/p.png', thumb: 'https://adminium.dev/s/p-t.png', label: { en: 'Home' } }],
      page: 'https://adminium.dev/marketplace/templates/template-pizza/',
      demo: 'https://demo.adminium.dev/template-pizza/',
      integrity: INTEGRITY,
      minAdminiumVersion: '0.3.95',
      size: TARBALL.byteLength,
    });
    expect(parsed.skipped.map((s) => s.key)).toEqual(['template-fake', 'template-hidden-name', 'pizza', 'template-other', null]);
    expect(parsed.skipped[0]?.reason).toBe('author: a name that reads as Adminium');
    expect(parsed.withdrawn).toEqual([DOC.withdrawn[0]]);
    expect(parseTemplatesDocument({ ...DOC, format: 'adminium-skins/1' }, 1)).toBeNull();
    expect(parseTemplatesDocument({ ...DOC, templates: [template('template-pizza', { name: { de: 'Pizzeria' } })] }, 1)?.templates).toEqual([]);
    // Older fields the site stops sending, or sends in a shape this server does not know, are no reason to refuse.
    const lean = parseTemplatesDocument({ format: 'adminium-templates/1', generatedAt: 'now', templates: [template('template-lean', { art: 'gone', links: null, file: 'x', tagline: undefined, languages: undefined })] }, 1)!;
    expect(lean.templates[0]).toMatchObject({ key: 'template-lean', page: '', shots: [], size: null, tagline: {}, languages: [] });
    expect(lean.withdrawn).toEqual([]);
  });

  it('credits Adminium by its own name only, and no name with marks a reader cannot see', () => {
    expect(authorNameProblem('Adminium')).toBeNull();
    expect(authorNameProblem('Mo Baker')).toBeNull();
    expect(authorNameProblem('ADMINIUM')).toBe('a name that reads as Adminium');
    expect(authorNameProblem('Admіnium')).toBe('a name that reads as Adminium');
    expect(authorNameProblem('The adminium team')).toBe('a name that reads as Adminium');
    expect(authorNameProblem('Mo‮Baker')).toBe('a name with marks a reader cannot see');
    expect(authorNameProblem(' Mo')).toBe('an empty name, or one with spaces around it');
    expect(authorNameProblem('')).toBe('an empty name, or one with spaces around it');
  });

  it('asks with this server\'s version and finds one release by key and exact version', () => {
    expect(templatesUrl('0.3.95')).toBe('https://adminium.dev/api/v1/marketplace/templates?adminium=0.3.95');
    expect(isTemplateKey('template-pizza')).toBe(true);
    expect(isTemplateKey('pizza')).toBe(false);
    const parsed = parseTemplatesDocument(DOC, 1)!;
    expect(findTemplate(parsed, 'template-pizza', '1.0.0')?.key).toBe('template-pizza');
    expect(findTemplate(parsed, 'template-pizza', '1.0.1')).toBeNull();
    expect(findTemplate(parsed, 'template-pizza', '1.0')).toBeNull();
    expect(findTemplate(parsed, 'pizza', '1.0.0')).toBeNull();
    const pulled = { ...parsed, withdrawn: [{ key: 'template-pizza', at: 'now', reason: '' }] };
    expect(findTemplate(pulled, 'template-pizza', '1.0.0')).toBeNull();
  });
});

/** A site that answers the list and the file, and records every address it is asked. */
function site(calls: string[], answer: { list?: unknown; file?: Uint8Array; status?: number } = {}): typeof globalThis.fetch {
  return (async (input: unknown) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('/api/v1/marketplace/templates')) {
      return new Response(JSON.stringify(answer.list ?? DOC), { status: answer.status ?? 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(Buffer.from(answer.file ?? TARBALL), { status: 200, headers: { 'content-type': 'application/octet-stream' } });
  }) as typeof globalThis.fetch;
}

describe('the templates client', () => {
  let meta: MetaDb;
  let dataDir: string;

  beforeEach(async () => {
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    dataDir = await mkdtemp(join(tmpdir(), 'templates-catalog-'));
    useSites(true);
    onTestFinished(() => useSites(false));
  });

  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  it('is on for a new install, and asks nothing with any of its three switches off', async () => {
    const calls: string[] = [];
    const on = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: site(calls) });
    expect(await on.isEnabled()).toBe(true);

    const offline = createTemplateCatalog({ meta, networkFeatures: false, fetchImpl: site(calls) });
    expect(await offline.isEnabled()).toBe(false);
    expect(offline.networkFeaturesAllowed()).toBe(false);
    await expect(offline.fetchTemplates()).rejects.toMatchObject({ reason: 'NETWORK_FEATURES_OFF' });

    await settingsRepo(meta).set(TEMPLATES_CATALOG_ENABLED_SETTING, false);
    expect(await on.isEnabled()).toBe(false);
    await expect(on.resolveCatalogTemplate('template-pizza', '1.0.0')).rejects.toMatchObject({ reason: 'CATALOG_DISABLED' });
    await settingsRepo(meta).set(TEMPLATES_CATALOG_ENABLED_SETTING, true);

    useSites(false);
    expect(await on.isEnabled()).toBe(false);
    await expect(on.lookupCatalogTemplate('template-pizza', '1.0.0')).rejects.toMatchObject({ reason: 'CATALOG_DISABLED' });
    expect(calls).toEqual([]);
  });

  it('reads the live list for every remix, so a listing withdrawn after the kept copy is refused at once', async () => {
    const calls: string[] = [];
    let list: unknown = DOC;
    const store = createAddOnStore({ dataDir });
    const fetchImpl = (async (input: unknown, init?: RequestInit) => site(calls, { list })(input as string, init)) as typeof globalThis.fetch;
    const catalog = createTemplateCatalog({ meta, networkFeatures: true, store, fetchImpl, serverVersion: '0.3.95', now: () => 5000 });

    const resolved = await catalog.resolveCatalogTemplate('template-pizza', '1.0.0');
    expect(resolved).toMatchObject({ key: 'template-pizza', version: '1.0.0', author: { name: 'Mo Baker' }, integrity: INTEGRITY });
    expect(Buffer.from(resolved!.tarball).toString()).toBe('a template package, as bytes');
    expect(calls).toEqual([
      'https://adminium.dev/api/v1/marketplace/templates?adminium=0.3.95',
      'https://downloads.adminium.dev/add-ons/template-pizza/template-pizza-1.0.0.tgz',
    ]);
    // The list was kept, for the list's page.
    expect((await catalog.cachedTemplates())?.templates.map((t) => t.key)).toEqual(['template-pizza', 'template-own']);

    list = { ...DOC, withdrawn: [{ key: 'template-pizza', at: '2026-12-08T01:00:00Z', reason: 'Asked by its author' }] };
    expect(await catalog.resolveCatalogTemplate('template-pizza', '1.0.0')).toBeNull();
    list = { ...DOC, templates: [template('template-pizza', { status: 'hidden' })] };
    expect(await catalog.lookupCatalogTemplate('template-pizza', '1.0.0')).toBeNull();
    expect(calls.filter((c) => c.includes('downloads.'))).toHaveLength(1);

    // Not a template's key, not an exact version, or a key it does not offer: nothing is downloaded, the first two not even asked.
    const asked = calls.length;
    expect(await catalog.resolveCatalogTemplate('pizza', '1.0.0')).toBeNull();
    expect(await catalog.resolveCatalogTemplate('template-pizza', 'latest')).toBeNull();
    expect(calls).toHaveLength(asked);
    expect(await catalog.resolveCatalogTemplate('template-unknown', '1.0.0')).toBeNull();
    expect(calls.filter((c) => c.includes('downloads.'))).toHaveLength(1);
  });

  it('refuses a file that is not the one the list names, and a release this server is too old for', async () => {
    const calls: string[] = [];
    const wrong = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: site(calls, { file: new Uint8Array([1, 2, 3]) }), serverVersion: '0.3.95' });
    await expect(wrong.resolveCatalogTemplate('template-pizza', '1.0.0')).rejects.toMatchObject({ reason: 'INTEGRITY_MISMATCH' });

    const old = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: site(calls), serverVersion: '0.3.94' });
    await expect(old.resolveCatalogTemplate('template-pizza', '1.0.0')).rejects.toMatchObject({ reason: 'REQUIRES_NEWER_ADMINIUM' });
    expect(calls.filter((c) => c.includes('downloads.'))).toHaveLength(1);
  });

  it('says plainly when the list is not there or not this format', async () => {
    const notJson = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: (async () => new Response('<html>', { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch });
    await expect(notJson.fetchTemplates()).rejects.toMatchObject({ reason: 'CATALOG_UNREACHABLE' });
    const other = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: site([], { list: { format: 'adminium-marketplace/1', items: [] } }) });
    await expect(other.fetchTemplates()).rejects.toMatchObject({ reason: 'CATALOG_MALFORMED' });
    // No store: nothing is kept, and nothing is read back.
    expect(await other.cachedTemplates()).toBeNull();
  });

  it('shows the kept list only while it is young', async () => {
    const store = createAddOnStore({ dataDir });
    const keep = store.writeTemplatesCache?.bind(store);
    if (!keep) throw new Error('the add-on store keeps no templates list');
    expect(await readTemplatesCache(store)).toBeNull();
    await keep(parseTemplatesDocument(DOC, 1000)!);
    expect((await readTemplatesCache(store, 1000 + TEMPLATES_CACHE_MAX_AGE_MS))?.fetchedAt).toBe(1000);
    expect(await readTemplatesCache(store, 1001 + TEMPLATES_CACHE_MAX_AGE_MS)).toBeNull();
    await keep({ format: 'adminium-templates/0' });
    expect(await readTemplatesCache(store, 1000)).toBeNull();
  });
});

describe('a template key resolves from the templates list only', () => {
  const release = { version: '1.0.0', integrity: INTEGRITY, minAdminiumVersion: '0.3.0' };
  const addOnItem = (key: string) => ({
    kind: 'add-on', key, availability: 'installable', name: { en: key }, tagline: { en: 'x' }, author: { name: 'Adminium' }, capabilities: [],
    art: { tint: '#000000', iconPaths: [] }, links: { page: '' }, lastUpdatedAt: '2026-12-08T00:00:00Z', file: null,
    release: { ...release, categories: ['template'], capabilities: [], publisher: 'adminium', provides: [], attaches: [], connect: { kind: 'none' }, network: { allow: [] } },
  });
  const appItem = (key: string) => ({
    kind: 'app', key, availability: 'installable', name: { en: key }, tagline: { en: 'x' }, author: { name: 'Adminium' }, capabilities: [],
    art: { tint: '#000000', iconPaths: [] }, links: { page: '' }, lastUpdatedAt: '2026-12-08T00:00:00Z', file: null,
    release: { ...release, categories: [], capabilities: [], publisher: 'Adminium', sides: ['staff'], addOns: { requires: [], suggests: [], features: [] } },
  });

  it('is skipped by the add-on and app feeds, said as that', () => {
    const shelf = (items: unknown[]) => ({ format: MARKETPLACE_FORMAT, generatedAt: '2026-12-08T00:00:00Z', items });
    const addOns = addOnCatalogFromShelf(parseShelf(addOnItemWireSchema, shelf([addOnItem('template-pizza'), addOnItem('invoices')]))!);
    expect(addOns.addOns.map((a) => a.key)).toEqual(['invoices']);
    expect(addOns.skipped).toContainEqual({ key: 'template-pizza', reason: TEMPLATE_IN_MAIN_FEED });
    const apps = appCatalogFromShelf(parseShelf(appItemWireSchema, shelf([appItem('template-pizza'), appItem('clinic')]))!);
    expect(apps.apps.map((a) => a.key)).toEqual(['clinic']);
    expect(apps.skipped).toContainEqual({ key: 'template-pizza', reason: TEMPLATE_IN_MAIN_FEED });
  });

  it('is refused by the kept add-on and app catalogues, whatever they hold', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'templates-keys-'));
    onTestFinished(() => rm(dataDir, { recursive: true, force: true }));
    const addOnStore = createAddOnStore({ dataDir });
    await expect(addOnEntryFromCache(addOnStore, 'template-pizza', '1.0.0')).rejects.toMatchObject({ reason: 'UNKNOWN_ADD_ON', message: expect.stringContaining('is a template') });
    const appStore = createAppStore({ dataDir });
    await expect(appEntryFromCache(appStore, 'template-pizza', '1.0.0')).rejects.toMatchObject({ reason: 'UNKNOWN_APP', message: expect.stringContaining('is a template') });
  });

  it('is refused at the upload, as a manifest or as its bytes', () => {
    expect(() => refuseTemplateUpload({ kind: 'add-on', key: 'template-pizza' })).toThrow('is a template');
    expect(() => refuseTemplateUpload(Buffer.from(JSON.stringify({ kind: 'app', key: 'template-pizza' })))).toThrow(expect.objectContaining({ details: { reason: 'TEMPLATE_KEY', key: 'template-pizza' } }));
    expect(() => refuseTemplateUpload({ kind: 'add-on', key: 'local-pizza' })).not.toThrow();
    expect(() => refuseTemplateUpload(Buffer.from('not json'))).not.toThrow();
    expect(() => refuseTemplateUpload(null)).not.toThrow();
  });
});
