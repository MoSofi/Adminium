// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN FOLDER WORN STRAIGHT FROM DISK, for `adminium skin preview` only.
 *
 * An author edits `skin.json` and its CSS in a folder; the preview shows the
 * released app wearing that folder, read again on every request, so a reload
 * shows the last save. No package is made, uploaded or stored.
 *
 * Like the add-on dev trust (`add-ons/dev-trust.ts`) this never reaches a
 * real server: there is no environment variable for it. Only the CLI's own
 * throwaway server, composed in the same process, registers a folder
 * ({@link wearFolderForThisRun}), and a process whose `NODE_ENV` says
 * production refuses to.
 *
 * While a folder is registered for an app it is worn by every install and
 * surface of that app on this process's servers, in place of whatever is
 * attached: the throwaway holds one install. Its files are served `no-store`
 * like a held skin's preview.
 *
 * A BUILT-IN LOOK WORN FOR THE RUN ({@link wearLookForThisRun}), for
 * `adminium skin new <app> --from <look>`: the app's customer config carries
 * `look: <id>` and no skin at all, so the app draws that look of its own with
 * nothing over it, whatever its settings say. Same rules: the CLI's throwaway
 * only, never with NODE_ENV=production.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { assetType, SIZE_CAPS } from '@adminium/skin-kit';

import type { SkinFiles } from './state.js';

/** The key a worn folder is served under: never a key a package may have (`local-` keys are a package's). */
export const DEV_SKIN_KEY_PREFIX = 'dev-folder-';
export const DEV_SKIN_VERSION = '0.0.0-preview';

const folders = new Map<string, string>();
const looks = new Map<string, string>();

function refuseProduction(nodeEnv: string | undefined, what: string): void {
  if ((nodeEnv ?? '').trim().toLowerCase() === 'production') throw new Error(`${what} is worn on a preview server only, never with NODE_ENV=production.`);
}

/**
 * Wear this folder as `appKey`'s skin on this process's servers, until the
 * returned function is called. Refused when `NODE_ENV` is production.
 */
export function wearFolderForThisRun(appKey: string, folder: string, nodeEnv: string | undefined = process.env['NODE_ENV']): () => void {
  refuseProduction(nodeEnv, 'A skin folder');
  folders.set(appKey, folder);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (folders.get(appKey) === folder) folders.delete(appKey);
  };
}

/**
 * Wear one of `appKey`'s built-in looks on this process's servers, with no
 * skin over it, until the returned function is called. Refused when
 * `NODE_ENV` is production. The id is not checked against the app's looks
 * here: the caller read them from its contract.
 */
export function wearLookForThisRun(appKey: string, lookId: string, nodeEnv: string | undefined = process.env['NODE_ENV']): () => void {
  refuseProduction(nodeEnv, 'A built-in look');
  looks.set(appKey, lookId);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (looks.get(appKey) === lookId) looks.delete(appKey);
  };
}

/** The built-in look worn for `appKey` on this run, or null when none is. */
export function wornLookOf(appKey: string): string | null {
  return looks.get(appKey) ?? null;
}

/** The files of a folder a skin may carry, by package path (POSIX), skin.json first. Never more than the kit's file cap. */
export function folderFiles(folder: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 4 || out.length > SIZE_CAPS.files) return;
    for (const name of readdirSync(dir).sort()) {
      if (name.startsWith('.')) continue;
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full, depth + 1);
      else if (st.isFile()) {
        const path = relative(folder, full).split(sep).join('/');
        if (path === 'manifest.json' || path === 'skin.json') continue;
        if (assetType(path) !== null) out.push(path);
      }
    }
  };
  walk(folder, 0);
  return out;
}

/** The package a worn folder stands for, or null when none is worn for this app (or its skin.json can't be read). */
export function devSkinPackage(appKey: string): { key: string; version: string; document: unknown } | null {
  const folder = folders.get(appKey);
  if (folder === undefined) return null;
  let of: { app: string; contract: string };
  try {
    const skin = JSON.parse(readFileSync(join(folder, 'skin.json'), 'utf8')) as { of?: { app?: unknown; contract?: unknown } };
    of = { app: String(skin.of?.app ?? appKey), contract: String(skin.of?.contract ?? '') };
  } catch {
    // An unreadable skin.json is still worn, so the preview says why instead of quietly showing the app's look.
    of = { app: appKey, contract: '0.0' };
  }
  return { key: `${DEV_SKIN_KEY_PREFIX}${appKey}`, version: DEV_SKIN_VERSION, document: { key: `${DEV_SKIN_KEY_PREFIX}${appKey}`, version: DEV_SKIN_VERSION, addOn: { skin: { of, data: 'skin.json', assets: folderFiles(folder) } } } };
}

/** Whether a key is a worn folder's. */
export const isDevSkinKey = (key: string): boolean => key.startsWith(DEV_SKIN_KEY_PREFIX);

function folderOfKey(key: string): string | null {
  return isDevSkinKey(key) ? (folders.get(key.slice(DEV_SKIN_KEY_PREFIX.length)) ?? null) : null;
}

function readInFolder(folder: string, relativePath: string): Buffer {
  if (relativePath.includes('..') || relativePath.startsWith('/') || (relativePath !== 'skin.json' && assetType(relativePath) === null)) throw new Error('not a skin file');
  return readFileSync(join(folder, ...relativePath.split('/')));
}

type StoreFiles = SkinFiles & { readVerifiedFile(key: string, version: string, relativePath: string): Promise<{ bytes: Buffer; sha256: string }> };

/** The store's files, with a worn folder's read from disk under its own key. */
export function withDevFolders<T extends StoreFiles>(store: T): StoreFiles {
  const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
  return {
    async readFile(key, version, relativePath) {
      const folder = folderOfKey(key);
      return folder === null ? store.readFile(key, version, relativePath) : readInFolder(folder, relativePath);
    },
    async pinnedSha256(key, version, relativePath) {
      const folder = folderOfKey(key);
      return folder === null ? store.pinnedSha256(key, version, relativePath) : sha(readInFolder(folder, relativePath));
    },
    async readVerifiedFile(key, version, relativePath) {
      const folder = folderOfKey(key);
      if (folder === null) return store.readVerifiedFile(key, version, relativePath);
      const bytes = readInFolder(folder, relativePath);
      return { bytes, sha256: sha(bytes) };
    },
  };
}
