// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A RELEASED APP'S PACKAGE, for the skin commands: the version the
 * marketplace offers (or the one asked for), downloaded from
 * downloads.adminium.dev, its sha512 checked against the shelf's before it is
 * kept, and kept in a cache folder so the next preview starts at once.
 *
 * A skin is made against what shops run, so only released builds count: a
 * package handed over by path (`--package`) is taken as it is, for a local or
 * a CI run that already holds it.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

import { addOnItemWireSchema, appItemWireSchema, parseShelf } from '@adminium/manifest';

import { addOnCatalogFromShelf, CATALOG_ENDPOINT, downloadUrlFor } from '../../add-ons/catalog.js';
import { APP_CATALOG_ENDPOINT, appCatalogFromShelf, appDownloadUrlFor } from '../../apps/catalog.js';
import { APP_VERSION } from '../../version.js';

export interface ReleasedApp {
  key: string;
  version: string;
  /** The add-ons the release requires, by key (empty for a package handed over by path). */
  requires?: readonly string[];
  /** The add-ons the release suggests, by key: a demo of the app shows the parts they bring. */
  suggests?: readonly string[];
  /** `sha512-<base64>`. */
  integrity: string;
  tarball: Buffer;
  /** Where it was read from: a path or an address. */
  from: string;
}

export interface ReleasedAppDeps {
  fetch?: typeof fetch;
  cacheDir?: string;
}

export function sha512Of(bytes: Buffer): string {
  return `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
}

/** The cache folder: `$XDG_CACHE_HOME/adminium/apps`, else `~/.cache/adminium/apps`. */
export function defaultCacheDir(env: NodeJS.ProcessEnv = process.env): string {
  return join(env['XDG_CACHE_HOME'] ?? join(homedir(), '.cache'), 'adminium', 'apps');
}

/** A package file handed over by path: its key and version from the name (`<key>-<version>.tgz`). */
export function readPackageFile(path: string): ReleasedApp {
  const m = /([a-z][a-z0-9-]*?)-(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.tgz$/.exec(path);
  if (m === null) throw new Error(`${path} is not named <key>-<version>.tgz`);
  const tarball = readFileSync(path);
  return { key: m[1] ?? '', version: m[2] ?? '', integrity: sha512Of(tarball), tarball, from: path };
}

/** The released package of an app: the shelf's version (or `version`), downloaded once and checked. */
export async function releasedApp(key: string, version: string | null, deps: ReleasedAppDeps = {}): Promise<ReleasedApp> {
  const doFetch = deps.fetch ?? fetch;
  const shelfResponse = await doFetch(`${APP_CATALOG_ENDPOINT}?adminium=${encodeURIComponent(APP_VERSION)}`, { redirect: 'error' });
  if (!shelfResponse.ok) throw new Error(`The marketplace answered ${String(shelfResponse.status)} for its app list.`);
  const shelf = parseShelf(appItemWireSchema, await shelfResponse.json());
  if (shelf === null) throw new Error('The marketplace\'s app list is not in a format this Adminium reads.');
  const catalog = appCatalogFromShelf(shelf);
  const entry = catalog.apps.find((app) => app.key === key);
  if (entry === undefined) throw new Error(`No released app "${key}" is in the marketplace. Known: ${catalog.apps.map((a) => a.key).join(', ')}.`);
  if (version !== null && version !== entry.version) throw new Error(`The marketplace offers ${key} ${entry.version}, not ${version}. Pass --package <file> for another version.`);
  const got = await download(doFetch, appDownloadUrlFor(key, entry.version), join(deps.cacheDir ?? defaultCacheDir(), `${key}-${entry.version}.tgz`), entry.integrity);
  return { key, version: entry.version, integrity: entry.integrity, requires: entry.addOns?.requires ?? [], suggests: entry.addOns?.suggests ?? [], ...got };
}

/** A file from downloads.adminium.dev, cached, kept only when its sha512 is the listed one. */
async function download(doFetch: typeof fetch, url: string, cached: string, integrity: string): Promise<{ tarball: Buffer; from: string }> {
  if (existsSync(cached)) {
    const tarball = readFileSync(cached);
    if (sha512Of(tarball) === integrity) return { tarball, from: cached };
  }
  const response = await doFetch(url, { redirect: 'error' });
  if (!response.ok) throw new Error(`${url} answered ${String(response.status)}.`);
  const tarball = Buffer.from(await response.arrayBuffer());
  if (sha512Of(tarball) !== integrity) throw new Error(`${url} is not the file the marketplace lists (its sha512 differs): nothing was kept.`);
  mkdirSync(dirname(cached), { recursive: true });
  writeFileSync(`${cached}.part`, tarball);
  renameSync(`${cached}.part`, cached);
  return { tarball, from: url };
}

/** The add-ons a demo of `app` runs with: the ones it requires, and the ones it suggests that are offered. */
export async function demoAddOns(app: ReleasedApp, folder: string, deps: ReleasedAppDeps = {}): Promise<string | undefined> {
  if ((app.requires ?? []).length === 0 && (app.suggests ?? []).length === 0) return undefined;
  return requiredAddOns(app.requires ?? [], folder, deps, app.suggests ?? []);
}

/**
 * The released add-ons an app requires (and, best effort, those it suggests), written into a folder as
 * `<key>-<version>.tgz` with `.tgz.integrity` beside, the way the preview
 * server and `adminium app try` take them. Returns the folder.
 */
export async function requiredAddOns(keys: readonly string[], folder: string, deps: ReleasedAppDeps = {}, suggested: readonly string[] = []): Promise<string> {
  mkdirSync(folder, { recursive: true });
  if (keys.length === 0 && suggested.length === 0) return folder;
  const doFetch = deps.fetch ?? fetch;
  const response = await doFetch(`${CATALOG_ENDPOINT}?adminium=${encodeURIComponent(APP_VERSION)}`, { redirect: 'error' });
  if (!response.ok) throw new Error(`The marketplace answered ${String(response.status)} for its add-on list.`);
  const shelf = parseShelf(addOnItemWireSchema, await response.json());
  if (shelf === null) throw new Error('The marketplace\'s add-on list is not in a format this Adminium reads.');
  const catalog = addOnCatalogFromShelf(shelf);
  // A suggested add-on the marketplace doesn't offer to this Adminium is left out: the app runs without it.
  const offered = suggested.filter((key) => !keys.includes(key) && catalog.addOns.some((a) => a.key === key));
  for (const key of [...keys, ...offered]) {
    const entry = catalog.addOns.find((a) => a.key === key);
    if (entry === undefined) throw new Error(`The app needs the add-on "${key}", which the marketplace doesn't offer to this Adminium.`);
    const name = `${key}-${entry.version}.tgz`;
    const { tarball } = await download(doFetch, downloadUrlFor(key, entry.version), join(deps.cacheDir ?? defaultCacheDir(), '..', 'add-ons', name), entry.integrity);
    writeFileSync(join(folder, name), tarball);
    writeFileSync(join(folder, `${name}.integrity`), `${entry.integrity}\n`);
  }
  return folder;
}
