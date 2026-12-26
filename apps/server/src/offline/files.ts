// SPDX-License-Identifier: MIT
/**
 * THE FILES A PHONE MAY KEEP so that a page opens without a signal, each with
 * the SHA-256 of what this server serves at its address.
 *
 * Two sources, and never a third:
 *  - a folder of built files (the dashboard's build, an app's staff side),
 *    hashed here as they lie on disk;
 *  - an add-on's package, whose hashes were recorded when it was verified.
 *
 * The dashboard's build is some eighty megabytes, so it says itself which of
 * its files an add-on's page needs: `offline.json`, written by the build
 * (`apps/dashboard/vite.config.ts`). A build without it keeps no page.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

export interface OfflineFile {
  /** The address, on this origin, as a page asks for it. */
  url: string;
  sha256: string;
}

/** The most a side's build may take on a phone. Past it, pictures are left out first; past it without them, nothing is kept. */
export const OFFLINE_BYTES_MAX = 25 * 1024 * 1024;
export const OFFLINE_FILES_MAX = 600;

/** A file's name as a browser asks for it: `logo@2x.png` and `(home).js` as they stand, a space or an umlaut encoded. The worker compares addresses letter by letter. */
export const addressOfFile = (name: string): string => new URL(name.replace(/[%?#\\]/g, encodeURIComponent), 'http://files.invalid/').pathname.slice(1);

/** What a page can't be drawn without, and what it is only drawn nicer with. */
const NEEDED = /\.(?:js|mjs|css|json|woff2|wasm)$/i;
const NICER = /\.(?:svg|png|jpe?g|webp|avif|gif|ico|woff|ttf|otf)$/i;
/** Files a build writes for the server or a tool to read, not a page. */
const NOT_A_PAGES = /(?:^|\/)(?:surface|skin-contract|surface-config|dev-build)\.json$|\.map$/i;

const hashed = new Map<string, { mtimeMs: number; size: number; sha256: string }>();

/** The hash of a file on disk, worked out again only when the file changes. Null when it is not there. */
export async function hashOfFile(path: string): Promise<{ sha256: string; size: number } | null> {
  try {
    const info = await stat(path);
    if (!info.isFile()) return null;
    const known = hashed.get(path);
    if (known !== undefined && known.mtimeMs === info.mtimeMs && known.size === info.size) return known;
    const sha256 = createHash('sha256').update(await readFile(path)).digest('hex');
    const fresh = { mtimeMs: info.mtimeMs, size: info.size, sha256 };
    // An app updated many times under one running server leaves old paths behind.
    if (hashed.size > 5_000) hashed.clear();
    hashed.set(path, fresh);
    return fresh;
  } catch {
    return null;
  }
}

/**
 * A side's own build as a list, or null when it is too large to keep. Links
 * in the folder are not followed: what a package was verified to hold are
 * plain files.
 */
export async function filesOfSide(root: string, prefix: string): Promise<OfflineFile[] | null> {
  let names: string[];
  try {
    names = (await readdir(root, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1).replaceAll('\\', '/'));
  } catch {
    return null;
  }
  const wanted = names.filter((name) => name !== 'index.html' && !NOT_A_PAGES.test(name)).sort();
  const files: OfflineFile[] = [];
  let bytes = 0;
  for (const kind of [NEEDED, NICER]) {
    for (const name of wanted.filter((one) => kind.test(one))) {
      const found = await hashOfFile(join(root, name));
      if (found === null) continue;
      if (bytes + found.size > OFFLINE_BYTES_MAX || files.length >= OFFLINE_FILES_MAX) {
        if (kind === NEEDED) return null;
        continue;
      }
      bytes += found.size;
      files.push({ url: `${prefix}/${addressOfFile(name)}`, sha256: found.sha256 });
    }
  }
  return files;
}

/** One group of the build's files: those every reader needs, and those of one language. */
interface BuildGroup {
  files: string[];
  locales: Record<string, string[]>;
}

export interface OfflineBuild {
  /** What an add-on's page needs of the dashboard. */
  page: BuildGroup;
  /** What an app's own screens need of the kit. */
  kit: BuildGroup;
}

const BUILT = /^assets\/(?:kit\/)?[A-Za-z0-9_.-]+$/;
const namesOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string' && BUILT.test(name)) : []);
const groupOf = (value: unknown): BuildGroup => {
  const { files, locales } = (typeof value === 'object' && value !== null ? value : {}) as { files?: unknown; locales?: unknown };
  const tags = typeof locales === 'object' && locales !== null ? Object.entries(locales) : [];
  return { files: namesOf(files), locales: Object.fromEntries(tags.map(([tag, names]) => [tag, namesOf(names)])) };
};

/** What the dashboard's build says of itself, or null for a build that says nothing. */
export async function offlineBuildOf(spaRoot: string | null): Promise<OfflineBuild | null> {
  if (spaRoot === null) return null;
  try {
    const doc = JSON.parse(await readFile(join(spaRoot, 'offline.json'), 'utf8')) as { contract?: unknown; page?: unknown; kit?: unknown };
    return doc.contract === 1 ? { page: groupOf(doc.page), kit: groupOf(doc.kit) } : null;
  } catch {
    return null;
  }
}

/** English stands behind every language: a word nobody translated yet is read from it. */
const ENGLISH = 'en-US';

/** One group's files for a reader of the language `tag` (`de-DE`), hashed. Null when one of them is not in the build. */
export async function filesOfBuild(spaRoot: string, group: BuildGroup, tag: string): Promise<OfflineFile[] | null> {
  const out: OfflineFile[] = [];
  for (const name of new Set([...group.files, ...(group.locales[ENGLISH] ?? []), ...(group.locales[tag] ?? [])])) {
    const found = await hashOfFile(join(spaRoot, name));
    if (found === null) return null;
    out.push({ url: `/${name}`, sha256: found.sha256 });
  }
  return out;
}

/** The name of a whole list: another list, another name. */
export function versionOf(parts: { opens: readonly string[]; shell: string | null; files: readonly OfflineFile[] }): string {
  const lines = [...parts.opens, parts.shell ?? '', ...parts.files.map((file) => `${file.url} ${file.sha256}`).sort()];
  return createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 32);
}

/** The pin a file's address can carry (`?v=`): enough of its sha256 that a new version is a new address. */
export const pinTag = (sha256: string): string => sha256.slice(0, 16);
export const pinnedAddress = (url: string, sha256: string): string => `${url}?v=${pinTag(sha256)}`;
