// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The words of the packages installed here, read from their own files.
 *
 * An app's files are read through `AppFiles` (a store package, or a project
 * folder's app), an add-on's through its store; both by the pinned read, so a
 * file changed after install is not believed. A customer's own build of an
 * app's screens (`apps/forks.ts`) changes screens, never words: the words are
 * the package's.
 *
 * Once a night, before the sweep, every installed package's English is held
 * against the words people wrote for it: a key the package no longer has is
 * marked unused from that night (and swept when its keeping time is up),
 * and one it has again loses the mark. Doing it here rather than in every
 * install and update path sees each way a package changes — an install, an
 * update, a folder app rebuilt, an archive restored — in one place.
 */
import { translationsRepo, type MetaDb } from '@adminium/meta';

import { englishKeys, hasErrors, readTranslationsFolder, type FolderProblem, type PackageFileReader, type TranslationsFolder } from './folder.js';

/** Reads one file of one installed package by its pinned copy; throws when it is not there. */
export type InstalledFileRead = (key: string, version: string, path: string) => Promise<Buffer>;

export interface PackageReaders {
  app: InstalledFileRead;
  addOn: InstalledFileRead;
}

/**
 * A file the package does not have: not on disk, not in a folder app, or not
 * one of the files its pin lists (a file put there after the install is not
 * the package's, and is not believed). A pinned file gone or changed is not
 * this: that is an error.
 */
const isMissing = (error: unknown): boolean => {
  const e = error as { code?: unknown; message?: unknown } | null;
  if (e?.code === 'ENOENT') return true;
  return typeof e?.message === 'string' && (/is not one of the files pinned for /.test(e.message) || /^"[^"]*" does not exist\.$/.test(e.message));
};

/** A reader of one package: null for a file it does not have, a throw for anything else. */
export function packageReader(read: InstalledFileRead, key: string, version: string): PackageFileReader {
  return async (path) => {
    try {
      return await read(key, version, path);
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  };
}

/** A package's words, when it has a folder and the folder is right; why not, otherwise. */
export async function installedWords(read: PackageFileReader): Promise<{ folder: TranslationsFolder | null; problems: FolderProblem[] }> {
  const result = await readTranslationsFolder(read);
  return hasErrors(result.problems) ? { folder: null, problems: result.problems } : result;
}

export interface SettledWords {
  /** Packages read. */
  packages: number;
  marked: number;
  restored: number;
  /** Packages whose words could not be read, by scope: left as they were. */
  unread: Record<string, string>;
}

/**
 * Marks the words installed packages no longer have, and unmarks the ones
 * they have again. A package with several installs is read at its newest
 * version: during an update the older copies' keys are on their way out.
 */
export async function settleUnusedWords(meta: MetaDb, readers: PackageReaders, at: number): Promise<SettledWords> {
  const rows = await meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'kind', 'version', 'updatedAt']).execute();
  const newest = new Map<string, { kind: 'app' | 'add-on'; key: string; version: string; updatedAt: number }>();
  for (const row of rows) {
    if (row.kind !== 'app' && row.kind !== 'add-on') continue;
    const scope = `${row.kind === 'app' ? 'app' : 'addon'}:${row.manifestKey}`;
    const held = newest.get(scope);
    if (held === undefined || Number(row.updatedAt) > held.updatedAt) newest.set(scope, { kind: row.kind, key: row.manifestKey, version: row.version, updatedAt: Number(row.updatedAt) });
  }
  const repo = translationsRepo(meta);
  const withWords = new Set((await meta.db.selectFrom('adminium_translations').select('scope').distinct().execute()).map((row) => row.scope));
  const out: SettledWords = { packages: 0, marked: 0, restored: 0, unread: {} };
  for (const [scope, one] of newest) {
    // Nothing written for it: nothing to mark, and nothing to read.
    if (!withWords.has(scope)) continue;
    let result: { folder: TranslationsFolder | null; problems: FolderProblem[] };
    try {
      result = await installedWords(packageReader(one.kind === 'app' ? readers.app : readers.addOn, one.key, one.version));
    } catch (error) {
      out.unread[scope] = error instanceof Error ? error.message : String(error);
      continue;
    }
    if (result.folder === null && result.problems.length > 0) {
      out.unread[scope] = result.problems.find((problem) => problem.level === 'error')?.message ?? 'its words could not be read';
      continue;
    }
    // A package without the folder has no words of its own any more: every word written for it is unused.
    const keys = result.folder === null ? new Map<string, Set<string>>() : englishKeys(result.folder);
    const settled = await repo.markUnused(scope, keys, at);
    out.packages += 1;
    out.marked += settled.marked;
    out.restored += settled.restored;
  }
  return out;
}

/**
 * The folder of a package as its newest install has it, or null when it is not installed, has no folder, or the
 * folder is wrong. `scope` is `app:<key>` or `addon:<key>`.
 */
export async function installedFolderOf(meta: MetaDb, readers: PackageReaders, scope: string): Promise<TranslationsFolder | null> {
  const colon = scope.indexOf(':');
  const kind = scope.slice(0, colon);
  if (kind !== 'app' && kind !== 'addon') return null;
  // key-wide: a package's words are one per key, so the newest install's folder speaks for every copy.
  const rows = await meta.db
    .selectFrom('adminium_manifests')
    .select(['version', 'updatedAt'])
    .where('manifestKey', '=', scope.slice(colon + 1))
    .where('kind', '=', kind === 'app' ? 'app' : 'add-on')
    .execute();
  const newest = rows.sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt))[0];
  if (newest === undefined) return null;
  return (await installedWords(packageReader(kind === 'app' ? readers.app : readers.addOn, scope.slice(colon + 1), newest.version))).folder;
}
