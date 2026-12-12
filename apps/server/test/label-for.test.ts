// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A package's labels for a reader, with the words people changed here: an
 * install's own edit over the edit for every install over the package's word,
 * read once per scope and kept until the scope's version moves; an AI draft
 * kept off a customer's page until approved; a role the owner renamed keeps
 * the owner's name; and no label anywhere picked around the resolver.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, rolesRepo, translationsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { englishOf, labelEdits, labelEditsOfInstall, labelEditsReader, labelFor, labelIn, NO_EDITS, ownLanguageLabel, roleNamesFor } from '../src/i18n/label-for.js';
import type { HostedSurface } from '../src/cli/surfaces-root.js';
import { buildAppSections } from '../src/routes/bootstrap/handlers.js';

let meta: MetaDb;
beforeEach(async () => {
  meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);
});
afterEach(async () => {
  await meta.db.destroy();
});

const word = (key: string, value: string, extra: { install?: string; origin?: 'person' | 'ai' } = {}) => ({
  scope: 'app:shop',
  locale: 'de_DE',
  namespace: 'manifest',
  key,
  value,
  ...(extra.install === undefined ? {} : { install: extra.install }),
  ...(extra.origin === undefined ? {} : { origin: extra.origin }),
});

describe('the label resolver', () => {
  it("reads the install's own edit over every install's, over the package's word", async () => {
    await translationsRepo(meta).upsertMany([word('Orders', 'Bestellungen (alle)'), word('Orders', 'Aufträge', { install: 'shop~b' }), word('Stock', 'Lager')]);
    const shared = await labelEdits(meta, 'app:shop', 'shop', 'de-DE');
    const own = await labelEdits(meta, 'app:shop', 'shop~b', 'de_DE');
    const labels = { 'en-US': 'Orders', 'de-DE': 'Bestellungen' };
    expect(labelIn(shared, labels, 'de-DE')).toBe('Bestellungen (alle)');
    expect(labelIn(own, labels, 'de-DE')).toBe('Aufträge');
    expect(labelIn(own, { 'en-US': 'Stock' }, 'de-DE')).toBe('Lager');
    // Nothing edited: the package's word, and the picker's own fallbacks.
    expect(labelIn(own, { 'en-US': 'Rules', 'de-DE': 'Regeln' }, 'de-DE')).toBe('Regeln');
    expect(labelIn(NO_EDITS, labels, 'fr-FR')).toBe('Orders');
    expect(ownLanguageLabel(NO_EDITS, labels, 'fr-FR')).toBeUndefined();
    expect(ownLanguageLabel(shared, labels, 'de-DE')).toBe('Bestellungen (alle)');
    // Another language reads its own edits, not German's.
    expect(labelIn(await labelEdits(meta, 'app:shop', 'shop', 'fr-FR'), labels, 'fr-FR')).toBe('Orders');
  });

  it('keys a long English by its start and a hash, as the folder does', async () => {
    const english = `Average order value over the last thirty days, ${'counted per shop '.repeat(6)}`;
    expect(english.length).toBeGreaterThan(120);
    const { manifestWordKey } = await import('../src/translations/folder.js');
    await translationsRepo(meta).upsert(word(manifestWordKey(english), 'Durchschnitt'));
    expect(labelFor(await labelEdits(meta, 'app:shop', '', 'de-DE'), english, english)).toBe('Durchschnitt');
  });

  it('reads the edit of a word split by where it sits before the plain English, only at that place', async () => {
    await translationsRepo(meta).upsertMany([word('Name', 'Name (Person)'), word('Name#table:products', 'Bezeichnung')]);
    const edits = await labelEdits(meta, 'app:shop', '', 'de-DE');
    const labels = { 'en-US': 'Name', 'de-DE': 'Name' };
    expect(labelIn(edits, labels, 'de-DE', 'table:products')).toBe('Bezeichnung');
    expect(labelIn(edits, labels, 'de-DE', 'table:customers')).toBe('Name (Person)');
    expect(labelIn(edits, labels, 'de-DE')).toBe('Name (Person)');
    expect(labelFor(edits, 'Name', 'Name', 'table:products')).toBe('Bezeichnung');
  });

  it('reads the store once until the scope changes', async () => {
    const read = labelEditsReader(meta);
    await translationsRepo(meta).upsert(word('Orders', 'Bestellungen'));
    const first = await read('app:shop', '', 'de-DE');
    expect(await read('app:shop', '', 'de-DE')).toBe(first);
    await translationsRepo(meta).upsert(word('Orders', 'Aufträge'));
    const after = await read('app:shop', '', 'de-DE');
    expect(after).not.toBe(first);
    expect(after.words.get('Orders')).toBe('Aufträge');
  });

  it("keeps an AI draft nobody approved off a customer's page, and shows it to staff", async () => {
    const repo = translationsRepo(meta);
    await repo.upsert(word('Orders', 'Bestellungen (KI)', { origin: 'ai' }));
    expect((await labelEdits(meta, 'app:shop', '', 'de-DE')).words.get('Orders')).toBe('Bestellungen (KI)');
    expect((await labelEdits(meta, 'app:shop', '', 'de-DE', 'public')).words.has('Orders')).toBe(false);
    await repo.approve([{ scope: 'app:shop', locale: 'de_DE', namespace: 'manifest', key: 'Orders' }], { approvedBy: null });
    expect((await labelEdits(meta, 'app:shop', '', 'de-DE', 'public')).words.get('Orders')).toBe('Bestellungen (KI)');
  });

  it("names an app's role by the edit, and leaves a role the owner renamed as they wrote it", async () => {
    const roles = rolesRepo(meta);
    const cashier = await roles.create({ slug: 'shop-cashier', name: 'Cashier', appKey: 'shop', names: { from: 'Cashier', names: { 'en-US': 'Cashier', 'de-DE': 'Kassierer' } } });
    const renamed = await roles.create({ slug: 'shop-boss', name: 'Chef', appKey: 'shop', names: { from: 'Manager', names: { 'en-US': 'Manager', 'de-DE': 'Leitung' } } });
    const own = await roles.create({ slug: 'office', name: 'Office' });
    expect(await roleNamesFor(meta, [cashier, renamed, own], 'de-DE')).toEqual(new Map([[cashier.id, 'Kassierer'], [renamed.id, 'Chef'], [own.id, 'Office']]));
    await translationsRepo(meta).upsertMany([word('Cashier', 'Kasse'), word('Manager', 'Geschäftsführung')]);
    expect(await roleNamesFor(meta, [cashier, renamed], 'de-DE')).toEqual(new Map([[cashier.id, 'Kasse'], [renamed.id, 'Chef']]));
  });

  it("reads an install row's package, and none for a row that is not one", async () => {
    await meta.db
      .insertInto('adminium_manifests')
      .values({ id: 'mf_shop_b', manifestKey: 'shop', version: '1.0.0', source: 'file', manifest: '{}', licenseKeyEncrypted: null, connectionId: null, status: 'installed', kind: 'app', packageIntegrity: null, installedAt: 1, updatedAt: 1, instanceSlug: 'b', scopeKey: 'db_b' } as never)
      .execute();
    await translationsRepo(meta).upsert(word('Orders', 'Aufträge', { install: 'shop~b' }));
    expect((await labelEditsOfInstall(meta, 'mf_shop_b', 'de-DE')).words.get('Orders')).toBe('Aufträge');
    expect(await labelEditsOfInstall(meta, 'mf_none', 'de-DE')).toBe(NO_EDITS);
    expect(await labelEditsOfInstall(meta, null, 'de-DE')).toBe(NO_EDITS);
  });

  it("puts an edited word on an app's staff entry in the menu", async () => {
    await translationsRepo(meta).upsert(word('Home', 'Übersicht'));
    const surface: HostedSurface = {
      appKey: 'shop',
      side: 'staff',
      root: '/nowhere',
      prefix: '/apps/shop/staff',
      manifest: { v: 1, appLabels: { 'en-US': 'Shop' }, nav: [{ id: 'home', path: 'home', labels: { 'en-US': 'Home', 'de-DE': 'Start' } }] },
    };
    const sections = buildAppSections({
      apps: [{ key: 'shop', version: '1.0.0', name: 'Shop', navGroups: [] }],
      appItems: new Map(),
      hosted: [],
      surfaces: [surface],
      settings: { apps: { shop: { staff: 'external' as const } }, domains: {}, statuses: {} },
      locale: 'de-DE',
      protocol: 'https',
      edits: new Map([['shop', await labelEdits(meta, 'app:shop', 'shop', 'de-DE')]]),
    });
    expect(sections[0]?.staff?.items.map((item) => item.label)).toEqual(['Übersicht']);
  });

  it('takes the English of a label map', () => {
    expect(englishOf({ 'de-DE': 'Start', 'en-GB': 'Home' })).toBe('Home');
    expect(englishOf({ 'de-DE': 'Start' })).toBeUndefined();
  });
});

describe('every label goes through the resolver', () => {
  it('finds no picker called outside src/i18n', () => {
    const root = join(import.meta.dirname, '..', 'src');
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
      });
    const found = files(root)
      .filter((file) => !relative(root, file).startsWith('i18n'))
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split('\n')
          .flatMap((line, at) => (/\b(pickLabel|readerWords|sameLanguage)\(/.test(line) ? [`${relative(root, file)}:${at + 1}`] : [])),
      );
    expect(found).toEqual([]);
  });
});
