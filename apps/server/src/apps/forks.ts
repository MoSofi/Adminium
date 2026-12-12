// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE OWNER'S OWN COPY OF AN INSTALLED APP, in two kinds.
 *
 *  - The whole app, DETACHED IN PLACE: the same key, tables and data, now
 *    the owner's to change. It takes no update from its publisher again,
 *    security fixes included; the way back is an uninstall and a fresh
 *    install, with the data moved across.
 *  - The CUSTOMER SCREENS only: the owner's own build of them is served for
 *    that install in place of the app's bundle. The staff side and the back
 *    end stay the app's and keep their updates.
 *
 * The record is a column of the install's row (`adminium_manifests.fork`,
 * read with `readAppFork`), never a rewrite of the stored manifest: a
 * folder's apply and the owner's own uploads write that document, and the
 * record has to outlive both. It goes wherever the row goes (an archive, a
 * restore) and is gone with it on uninstall.
 *
 * Every door that could put the publisher's app back over a detached copy
 * asks one function, {@link heldPublisherOf}: a detached install's publisher
 * reads `local`, so the publisher's own package meets the refusal any
 * package of another publisher meets (`PUBLISHER_CHANGED`), and the owner's
 * own package (`local`) goes over it.
 *
 * ─── The customer build ─────────────────────────────────────────────────────
 *
 * The owner builds the customer side from the app's source and uploads it as
 * a gzipped tarball made by `npm pack` of a folder holding `customer/` and its
 * `package.json`. It is read by the package reader every package goes through
 * (USTAR, plain files only, no links, nothing that climbs out), under caps of
 * its own, and nothing in it is ever run here: only files a browser loads are
 * taken, under `customer/`, with `customer/index.html` among them. It is kept
 * under the install's own folder, `<data>/app-forks/<install>/<build>/`, with
 * a sha256 per file pinned beside the tree (never inside it, as a package's
 * pin), and served by handing the install's customer mount that folder as its
 * root: the same serve hook, headers and fallbacks the app's bundle gets.
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';

import { LOCAL_PUBLISHER_ID } from '@adminium/manifest';
import { readAppFork, type AppFork, type InstalledManifest } from '@adminium/meta';

import { readAddOnTarball, type ArchiveLimits } from '../add-ons/archive.js';
import { sha512Integrity } from '../add-ons/store.js';
import type { InstalledAppRef } from './installed.js';

/** The two kinds of own copy. */
export const FORK_KINDS = ['app', 'customer'] as const;
export type ForkKind = (typeof FORK_KINDS)[number];

/** The folder under the data dir that holds every install's customer builds. */
export const FORK_BUILDS_DIR = 'app-forks';

/** An install's own-copy record, or null while it follows its publisher. */
export function forkOf(install: Pick<InstalledManifest, 'row'>): AppFork | null {
  return readAppFork((install.row as { fork?: unknown }).fork);
}

/** Whether the whole app of this install is the owner's own copy. */
export function isDetached(install: Pick<InstalledManifest, 'row'>): boolean {
  return forkOf(install)?.app !== undefined;
}

/** The publisher id a stored manifest document names, or null. */
function documentPublisher(document: unknown): string | null {
  const id = (document as { publisher?: { id?: unknown } } | null)?.publisher?.id;
  return typeof id === 'string' ? id : null;
}

/**
 * The publisher an install is held to: `local` once it is detached (the
 * owner's own), whatever its stored document says; the document's otherwise.
 */
export function heldPublisherOf(install: Pick<InstalledManifest, 'row' | 'document'>): string | null {
  return isDetached(install) ? LOCAL_PUBLISHER_ID : documentPublisher(install.document);
}

// ── The customer build ─────────────────────────────────────────────────────

/** What one customer build may be. A built shop side is a few megabytes; these leave room without leaving a door. */
export const FORK_BUILD_LIMITS: ArchiveLimits = {
  maxCompressedBytes: 20 * 1024 * 1024,
  maxUncompressedBytes: 48 * 1024 * 1024,
  maxEntryBytes: 16 * 1024 * 1024,
  maxEntries: 1500,
  maxPathLength: 200,
  maxPathDepth: 12,
};

/** The side a build serves, and the one file it must carry. */
const SIDE = 'customer';
const INDEX = `${SIDE}/index.html`;

/** What a browser loads. Anything else is not part of a built side (sources, scripts for a server, binaries). */
const SERVED_EXTENSIONS = new Set([
  'html', 'htm', 'js', 'mjs', 'css', 'json', 'map', 'txt', 'xml', 'webmanifest',
  'ico', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg',
  'woff', 'woff2', 'ttf', 'otf',
  'mp3', 'mp4', 'webm', 'ogg', 'wav', 'pdf', 'wasm',
]);

/** Why a build was refused, for `details.problem`. */
export type BuildProblem = 'NOT_A_BUILD' | 'NO_INDEX' | 'OUTSIDE_SIDE' | 'HIDDEN_FILE' | 'DEPENDENCIES' | 'FILE_TYPE';

export class ForkBuildRefused extends Error {
  override readonly name = 'ForkBuildRefused';
  constructor(
    readonly problem: BuildProblem,
    message: string,
    readonly path?: string,
  ) {
    super(message);
  }
}

/** One file of a build, its path under `customer/`. */
export interface BuildFile {
  path: string;
  bytes: Uint8Array;
}

/**
 * The files of an uploaded build, checked. Throws the package reader's own
 * refusals (`AddOnArchiveError`) for a file that is not a safe tarball, and
 * {@link ForkBuildRefused} for one that is not a built customer side.
 */
export function readCustomerBuild(tarball: Uint8Array): BuildFile[] {
  const entries = readAddOnTarball(tarball, FORK_BUILD_LIMITS);
  const files: BuildFile[] = [];
  for (const entry of entries) {
    // `npm pack` adds the folder's package.json: it is read by nobody here.
    if (entry.path === 'package.json') continue;
    if (!entry.path.startsWith(`${SIDE}/`)) {
      throw new ForkBuildRefused('OUTSIDE_SIDE', `${entry.path} is not under customer/. A build carries the customer side only.`, entry.path);
    }
    const parts = entry.path.split('/');
    if (parts.some((part) => part.startsWith('.'))) {
      throw new ForkBuildRefused('HIDDEN_FILE', `${entry.path} is a hidden file, which a built side never needs (an .env would be served to anyone).`, entry.path);
    }
    if (parts.includes('node_modules')) {
      throw new ForkBuildRefused('DEPENDENCIES', `${entry.path} is in node_modules: upload the built files, not the project.`, entry.path);
    }
    const name = parts[parts.length - 1] ?? '';
    const dot = name.lastIndexOf('.');
    const extension = dot <= 0 ? '' : name.slice(dot + 1).toLowerCase();
    if (!SERVED_EXTENSIONS.has(extension)) {
      throw new ForkBuildRefused('FILE_TYPE', `${entry.path} is not a file a browser loads. A build carries pages, scripts, styles, pictures, fonts and media.`, entry.path);
    }
    files.push({ path: entry.path.slice(SIDE.length + 1), bytes: entry.bytes });
  }
  if (files.length === 0) throw new ForkBuildRefused('NOT_A_BUILD', 'The file carries no customer/ folder.');
  if (!entries.some((entry) => entry.path === INDEX)) throw new ForkBuildRefused('NO_INDEX', 'The build has no customer/index.html.');
  return files;
}

/** An install id as a folder name: the meta store's own id grammar, nothing else. */
const INSTALL_ID_RE = /^[a-z]{2,8}_[0-9A-Za-z]{6,40}$/;
/** A build's folder name: `b<time><random>`. */
const BUILD_ID_RE = /^b[0-9]{13}[0-9a-f]{8}$/;
const PIN_SUFFIX = '.pin.json';

export interface ForkBuilds {
  /** `<data>/app-forks`. */
  readonly root: string;
  /** The folder a build serves from (its `customer/` files), or null for a name that is not one. No I/O. */
  dirOf(installId: string, buildId: string): string | null;
  /** Whether that build's `index.html` is on this server. */
  has(installId: string, buildId: string): boolean;
  /** Write a checked build into a folder of its own, beside the install's others. */
  keep(installId: string, files: readonly BuildFile[], tarball: Uint8Array): Promise<{ id: string; integrity: string; bytes: number; files: number }>;
  /** Remove every build of the install but `keep` (all of them when absent). */
  prune(installId: string, keep?: string): Promise<void>;
}

export function createForkBuilds(opts: { dataDir: string }): ForkBuilds {
  const root = resolve(opts.dataDir, FORK_BUILDS_DIR);

  /** The install's folder, contained; null for an id that is not one. */
  function installDir(installId: string): string | null {
    if (!INSTALL_ID_RE.test(installId)) return null;
    const dir = join(root, installId);
    return dir.startsWith(root + sep) ? dir : null;
  }

  function dirOf(installId: string, buildId: string): string | null {
    const base = installDir(installId);
    if (base === null || !BUILD_ID_RE.test(buildId)) return null;
    return join(base, buildId);
  }

  return {
    root,
    dirOf,
    has(installId, buildId) {
      const dir = dirOf(installId, buildId);
      return dir !== null && existsSync(join(dir, 'index.html'));
    },
    async keep(installId, files, tarball) {
      const base = installDir(installId);
      if (base === null) throw new Error(`Not an install id: ${JSON.stringify(installId)}`);
      const id = `b${String(Date.now()).padStart(13, '0')}${randomBytes(4).toString('hex')}`;
      const target = join(base, id);
      await mkdir(base, { recursive: true, mode: 0o700 });
      const temp = join(base, `.staging-${id}`);
      await mkdir(temp, { recursive: true, mode: 0o700 });
      const pins: Record<string, string> = {};
      try {
        for (const file of files) {
          const out = resolve(join(temp, file.path));
          // The reader refused traversal already; this is the check that governs the write.
          if (!out.startsWith(temp + sep)) throw new ForkBuildRefused('OUTSIDE_SIDE', `${file.path} would be written outside its folder.`, file.path);
          await mkdir(dirname(out), { recursive: true, mode: 0o700 });
          await writeFile(out, file.bytes, { mode: 0o600 });
          pins[file.path] = createHash('sha256').update(file.bytes).digest('hex');
        }
        await rename(temp, target);
      } catch (error) {
        await rm(temp, { recursive: true, force: true });
        throw error;
      }
      const integrity = sha512Integrity(tarball);
      const sorted = Object.fromEntries(Object.entries(pins).sort(([a], [b]) => (a < b ? -1 : 1)));
      await writeFile(`${target}${PIN_SUFFIX}`, `${JSON.stringify({ install: installId, build: id, integrity, files: sorted }, null, 2)}\n`, { mode: 0o600 });
      return { id, integrity, bytes: tarball.byteLength, files: files.length };
    },
    async prune(installId, keep) {
      const base = installDir(installId);
      if (base === null) return;
      let names: string[];
      try {
        names = await readdir(base);
      } catch {
        return;
      }
      for (const name of names) {
        if (keep !== undefined && (name === keep || name === `${keep}${PIN_SUFFIX}`)) continue;
        await rm(join(base, name), { recursive: true, force: true });
      }
      if (keep === undefined) await rm(base, { recursive: true, force: true });
    },
  };
}

/**
 * An installed row as the served list reads it: its key and version, and,
 * for an install whose customer screens are the owner's own, the folder of
 * the build that serves them (when its files are on this server).
 */
export function installedRefOf(install: InstalledManifest, builds: ForkBuilds | null): InstalledAppRef {
  const build = forkOf(install)?.customer?.build;
  const customerRoot = build === undefined || builds === null || !builds.has(install.row.id, build.id) ? null : builds.dirOf(install.row.id, build.id);
  return {
    key: install.row.manifestKey,
    version: install.row.version,
    status: install.row.status,
    ...(customerRoot === null ? {} : { customerRoot }),
  };
}
