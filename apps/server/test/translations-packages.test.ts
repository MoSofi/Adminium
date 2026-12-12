// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The installed packages' words held against their own English each night:
 * keys a package dropped are marked unused, keys it has again unmarked, a
 * package whose words cannot be read is left alone, and a package without
 * the folder has no words of its own.
 */
import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, translationsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installedFolderOf, packageReader, settleUnusedWords, type InstalledFileRead } from '../src/translations/packages.js';

const T0 = 1_750_000_000_000;
let meta: MetaDb;

beforeEach(async () => {
  meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);
});
afterEach(async () => {
  await meta.db.destroy();
});

/** One install; a second install of a key is another business's, with a slug of its own. */
async function installed(key: string, kind: 'app' | 'add-on', version: string, updatedAt = T0, instanceSlug = ''): Promise<void> {
  await meta.db
    .insertInto('adminium_manifests')
    .values({ id: `mf_${key}_${version}`, manifestKey: key, version, source: 'file', manifest: '{}', licenseKeyEncrypted: null, connectionId: null, status: 'installed', kind, packageIntegrity: null, installedAt: updatedAt, updatedAt, instanceSlug, scopeKey: instanceSlug === '' ? 'db_a' : `db_${instanceSlug}` } as never)
    .execute();
}

const folder = (english: Record<string, string>) => ({
  'translations/index.json': JSON.stringify({ format: 'adminium-translations/1', english: 'en-US', languages: ['en-US'], parts: ['staff'], plural: 'pipe' }),
  'translations/staff/en-US.json': JSON.stringify(english),
});

function reader(packages: Record<string, Record<string, string>>): InstalledFileRead {
  return async (key, version, path) => {
    const files = packages[`${key}@${version}`];
    if (files === undefined) throw new Error(`${key}@${version} is not installed here`);
    const file = files[path];
    if (file === undefined) throw new Error(`${path} is not one of the files pinned for ${key}@${version}`);
    return Buffer.from(file);
  };
}

describe("the installed packages' words, each night", () => {
  it('marks what an update dropped, at the newest version, and unmarks what came back', async () => {
    // Mid-update: one install still on 1.0.0, another already on 1.1.0.
    await installed('shop', 'app', '1.0.0', T0);
    await installed('shop', 'app', '1.1.0', T0 + 1, 'b');
    const words = translationsRepo(meta);
    await words.upsertMany([
      { scope: 'app:shop', locale: 'de_DE', namespace: 'staff', key: 'kept', value: 'K' },
      { scope: 'app:shop', locale: 'de_DE', namespace: 'staff', key: 'dropped', value: 'D' },
    ]);
    const packages = { 'shop@1.0.0': folder({ kept: 'Kept', dropped: 'Dropped' }), 'shop@1.1.0': folder({ kept: 'Kept' }) };
    const first = await settleUnusedWords(meta, { app: reader(packages), addOn: reader({}) }, T0 + 10);
    expect(first).toEqual({ packages: 1, marked: 1, restored: 0, unread: {} });
    expect((await words.get({ scope: 'app:shop', locale: 'de_DE', namespace: 'staff', key: 'dropped' }))?.unusedSince).toBe(T0 + 10);

    await installed('shop', 'app', '1.2.0', T0 + 2, 'c');
    const back = await settleUnusedWords(meta, { app: reader({ ...packages, 'shop@1.2.0': folder({ kept: 'Kept', dropped: 'Dropped' }) }), addOn: reader({}) }, T0 + 20);
    expect(back).toMatchObject({ marked: 0, restored: 1 });
  });

  it('leaves alone a package whose words cannot be read, and reads none for a package nobody wrote words for', async () => {
    await installed('forms', 'add-on', '1.0.0');
    await installed('quiet', 'add-on', '1.0.0');
    await translationsRepo(meta).upsert({ scope: 'addon:forms', locale: 'de_DE', namespace: 'staff', key: 'a', value: 'A' });
    const broken = { 'forms@1.0.0': { ...folder({ a: 'A' }), 'translations/staff/en-US.json': '{ nope' } };
    const result = await settleUnusedWords(meta, { app: reader({}), addOn: reader(broken) }, T0);
    expect(result.packages).toBe(0);
    expect(result.unread['addon:forms']).toMatch(/not JSON/);
    expect(result.unread['addon:quiet']).toBeUndefined();
    expect((await translationsRepo(meta).get({ scope: 'addon:forms', locale: 'de_DE', namespace: 'staff', key: 'a' }))?.unusedSince).toBeNull();
  });

  it('treats a package without the folder as one with no words of its own', async () => {
    await installed('forms', 'add-on', '2.0.0');
    await translationsRepo(meta).upsert({ scope: 'addon:forms', locale: 'de_DE', namespace: 'staff', key: 'a', value: 'A' });
    expect(await settleUnusedWords(meta, { app: reader({}), addOn: reader({ 'forms@2.0.0': {} }) }, T0)).toMatchObject({ packages: 1, marked: 1 });
  });

  it('reads a missing file as none, and a pinned file gone as an error', async () => {
    const read = packageReader(reader({ 'x@1.0.0': {} }), 'x', '1.0.0');
    expect(await read('translations/index.json')).toBeNull();
    const gone = packageReader(async () => Promise.reject(new Error('pinned file is missing: translations/index.json')), 'x', '1.0.0');
    await expect(gone('translations/index.json')).rejects.toThrow('pinned file is missing');
  });

  it("reads a package's folder as its newest install has it, where its locked keys are named", async () => {
    await installed('shop', 'app', '1.0.0', T0);
    await installed('shop', 'app', '1.1.0', T0 + 1, 'b');
    const locked = (version: string, keys: string[]) => ({
      'translations/index.json': JSON.stringify({ format: 'adminium-translations/1', english: 'en-US', languages: ['en-US'], parts: ['staff'], plural: 'pipe', locked: keys }),
      'translations/staff/en-US.json': JSON.stringify({ notice: `Notice ${version}`, other: 'Other' }),
    });
    const readers = { app: reader({ 'shop@1.0.0': locked('1.0.0', []), 'shop@1.1.0': locked('1.1.0', ['notice']) }), addOn: reader({}) };
    const shop = await installedFolderOf(meta, readers, 'app:shop');
    expect(shop?.index.locked).toEqual(['notice']);
    expect(shop?.words.get('staff')?.get('en-US')?.get('notice')).toBe('Notice 1.1.0');
    // Not installed, not a package, or a skin (which has no locked words): none.
    expect(await installedFolderOf(meta, readers, 'addon:forms')).toBeNull();
    expect(await installedFolderOf(meta, readers, 'skin:fern')).toBeNull();
    expect(await installedFolderOf(meta, readers, 'workspace')).toBeNull();
  });
});
