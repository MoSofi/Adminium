// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The templates a site can start from, as the Designer lists and offers them:
 * read through the templates list's own client, in the server's language
 * (else English), the kept copy while it is young and the live list only
 * when there is none, nothing while the list is off or out of reach (and not
 * asked again at once), none withdrawn and none too new for this server.
 */
import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, settingsRepo, type MetaDb } from '@adminium/meta';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';

import { useSites } from '../src/sites/document.js';
import { createTemplateCatalog, TEMPLATES_CATALOG_ENABLED_SETTING, type TemplatesCacheStore } from '../src/templates/catalog.js';
import { createTemplateListing, LISTING_RETRY_MS, templateListing } from '../src/templates/listing.js';
import { templatesSite, type SiteTemplate } from './template-remix.helpers.js';

const TARBALL = new Uint8Array([1, 2, 3]);
const PIZZA: SiteTemplate = {
  key: 'template-pizza',
  version: '1.0.0',
  name: { en: 'Pizza place', de: 'Pizzeria' },
  tagline: { en: 'A menu and a booking request', de: 'Eine Karte und eine Tischanfrage' },
  author: 'Mo Baker',
  tarball: TARBALL,
  integrity: `sha512-${'A'.repeat(86)}==`,
};

/** A kept copy in memory, the add-on store's twin. */
function memoryStore(): TemplatesCacheStore & { kept: unknown } {
  const store = {
    kept: null as unknown,
    readTemplatesCache: async () => Promise.resolve(store.kept),
    writeTemplatesCache: async (document: unknown) => {
      store.kept = document;
      return Promise.resolve();
    },
  };
  return store;
}

describe('the templates a site can start from', () => {
  let meta: MetaDb;
  beforeEach(async () => {
    useSites(true);
    onTestFinished(() => useSites(false));
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
  });

  function listing(templates: () => readonly SiteTemplate[], opts: { withdrawn?: () => readonly string[]; networkFeatures?: boolean; clock?: { now: number }; store?: TemplatesCacheStore } = {}) {
    const site = templatesSite(templates, opts.withdrawn);
    const clock = opts.clock ?? { now: 1_000_000 };
    const catalog = createTemplateCatalog({ meta, networkFeatures: opts.networkFeatures ?? true, store: opts.store, fetchImpl: site.fetch, serverVersion: '0.3.95', now: () => clock.now });
    const list = createTemplateListing({ catalog, locale: async () => (await settingsRepo(meta).get('locale.default')) ?? null, serverVersion: '0.3.95', now: () => clock.now });
    return { list, calls: site.calls, clock };
  }

  it('says each in the server’s language, else in English, with its author and its line', async () => {
    const { list } = listing(() => [PIZZA, { ...PIZZA, key: 'template-cafe', name: { en: 'Corner café' }, tagline: undefined }]);
    expect(await list()).toEqual([
      { key: 'template-pizza', version: '1.0.0', name: 'Pizza place', author: 'Mo Baker', line: 'A menu and a booking request' },
      { key: 'template-cafe', version: '1.0.0', name: 'Corner café', author: 'Mo Baker', line: '' },
    ]);
    await settingsRepo(meta).set('locale.default', 'de_DE', { updatedBy: null });
    expect((await list()).map((one) => [one.name, one.line])).toEqual([
      ['Pizzeria', 'Eine Karte und eine Tischanfrage'],
      ['Corner café', ''],
    ]);
  });

  it('reads the kept copy while it is young, and the live list only when there is none', async () => {
    const store = memoryStore();
    const clock = { now: 1_000_000 };
    const { list, calls } = listing(() => [PIZZA], { store, clock });
    expect(await list()).toHaveLength(1);
    expect(await list()).toHaveLength(1);
    // One ask of the list: the second read the copy the first one kept.
    expect(calls).toEqual(['adminium.dev/api/v1/marketplace/templates']);
    clock.now += 25 * 60 * 60 * 1000;
    expect(await list()).toHaveLength(1);
    expect(calls).toHaveLength(2);
  });

  it('offers none withdrawn, and none that needs a newer Adminium', async () => {
    const { list } = listing(() => [PIZZA, { ...PIZZA, key: 'template-gone' }, { ...PIZZA, key: 'template-later', minAdminiumVersion: '0.4.0' }], { withdrawn: () => ['template-gone'] });
    expect((await list()).map((one) => one.key)).toEqual(['template-pizza']);
  });

  it('is empty while the list is off, without a call', async () => {
    const off = listing(() => [PIZZA], { networkFeatures: false });
    expect(await off.list()).toEqual([]);
    expect(off.calls).toEqual([]);
    const on = listing(() => [PIZZA]);
    await settingsRepo(meta).set(TEMPLATES_CATALOG_ENABLED_SETTING, false, { updatedBy: null });
    expect(await on.list()).toEqual([]);
    useSites(false);
    await settingsRepo(meta).set(TEMPLATES_CATALOG_ENABLED_SETTING, true, { updatedBy: null });
    expect(await on.list()).toEqual([]);
    expect(on.calls).toEqual([]);
  });

  it('is empty while adminium.dev does not answer, and asks again only a while later', async () => {
    let up = false;
    const { list, calls, clock } = listing(() => {
      if (!up) throw new Error('offline');
      return [PIZZA];
    });
    expect(await list()).toEqual([]);
    expect(await list()).toEqual([]);
    expect(calls).toHaveLength(1);
    up = true;
    clock.now += LISTING_RETRY_MS;
    expect(await list()).toHaveLength(1);
    expect(calls).toHaveLength(2);
  });

  it('maps one entry by itself', () => {
    const entry = { key: 'template-pizza', version: '1.0.0', name: { en: 'Pizza place', fr: 'Pizzeria' }, tagline: {}, author: { name: 'Mo Baker' }, license: 'MIT', languages: [], shots: [], page: '', integrity: 'x', minAdminiumVersion: '0.3.95', size: null };
    expect(templateListing(entry, 'fr-FR')).toEqual({ key: 'template-pizza', version: '1.0.0', name: 'Pizzeria', author: 'Mo Baker', line: '' });
    expect(templateListing({ ...entry, name: {} }, 'fr-FR').name).toBe('template-pizza');
  });
});
