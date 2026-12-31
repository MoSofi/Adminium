// SPDX-License-Identifier: MIT
/**
 * WHICH APPS AND ADD-ONS A REPORT MAY NAME: the ones in the public catalogue.
 *
 * A customer's own app, or the skin made for their shop, often carries their
 * name in its key. So a package is named only when its BYTES are ones the
 * public catalogue published (the tarball's sha512, recorded when it was
 * unpacked), for that key and version. Everything else, a changed copy of a
 * public app included, is `private app`. So is a public one the owner made
 * their own copy of, whole or its customer side alone (`apps/forks.ts`), and
 * an app of a project's folder, whatever key it has.
 *
 * A customer page's files are asked about one by one ({@link Catalogue.nameOfPage}):
 * one served from anywhere but the public package's own folder, or changed
 * there, is the owner's.
 *
 * The catalogue's list holds each package's newest release only, so a match
 * is written down (`<data>/error-reports/public-packages.json`): an app stays
 * named after a newer version of it came out. Nothing is fetched for this.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { LOCAL_PUBLISHER_ID } from '@adminium/manifest';
import { manifestsRepo, type MetaDb } from '@adminium/meta';

import { BUNDLED_PINS } from '../add-ons/bundled-pins.js';
import { RELEASED_PINS } from '../add-ons/released-pins.js';
import { forkOf, heldPublisherOf } from '../apps/forks.js';
import { PRIVATE_APP } from './format.js';

type Kind = 'app' | 'add-on';

export interface CatalogueDeps {
  meta: MetaDb;
  /** Where the matches are kept. */
  file: string;
  /** The `sha512-…` recorded for a package on disk; null when there is none to read. */
  integrityOf(kind: Kind, key: string, version: string): Promise<string | null>;
  /** The catalogue as last fetched, `key@version` → integrity. */
  published: Record<Kind, () => Promise<ReadonlyMap<string, string>>>;
  /** Where packages of a kind are unpacked: `<folder>/<key>/<version>/…`. */
  folders: Record<Kind, string>;
  /** Whether one file of an unpacked app is still, byte for byte, the one its package held. */
  isAsPacked(key: string, version: string, path: string): Promise<boolean>;
}

export interface Catalogue {
  /** Read the installed packages again and work out which may be named. */
  refresh(): Promise<void>;
  /** `bookings 0.2.15` for a public one, `private app` for any other key. */
  nameOf(key: string): string;
  /** The same for an app's customer page, by the files it was served from: `root` is their folder, `files` those the error names. */
  nameOfPage(key: string, root: string, files: readonly string[]): Promise<string>;
  /** The key of the app or add-on whose folder holds one of these files; null when none does. */
  ownerOf(paths: readonly string[]): string | null;
}

/** The folder of a package its customer pages are in. */
const PAGES = 'customer';
/** The names are worked out without any of the installs' connected keys. */
const NO_KEYS = {
  encrypt: (): never => {
    throw new Error('no key is written here');
  },
  decrypt: (): never => {
    throw new Error('no key is read here');
  },
};

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,5}$/;
const KEY = /^[a-z0-9][a-z0-9-]{0,62}$/;

const pinned: ReadonlySet<string> = new Set([...BUNDLED_PINS, ...RELEASED_PINS].map((pin) => `add-on ${pin.key}@${pin.version} ${pin.integrity}`));

export function createCatalogue(deps: CatalogueDeps): Catalogue {
  /** key → its public version, for the installed packages that may be named. */
  let named = new Map<string, string>();
  /** `kind key@version integrity`, matched with a list at some time. */
  let seen: Set<string> | null = null;

  async function matches(): Promise<Set<string>> {
    if (seen !== null) return seen;
    try {
      const kept = JSON.parse(await readFile(deps.file, 'utf8')) as unknown;
      seen = new Set(Array.isArray(kept) ? kept.filter((one): one is string => typeof one === 'string') : []);
    } catch {
      seen = new Set();
    }
    return seen;
  }

  async function isPublic(kind: Kind, key: string, version: string): Promise<boolean> {
    if (!KEY.test(key) || !VERSION.test(version)) return false;
    const integrity = await deps.integrityOf(kind, key, version);
    if (integrity === null) return false;
    const mark = `${kind} ${key}@${version} ${integrity}`;
    if (pinned.has(mark)) return true;
    const known = await matches();
    if (known.has(mark)) return true;
    if ((await deps.published[kind]()).get(`${key}@${version}`) !== integrity) return false;
    known.add(mark);
    await mkdir(dirname(deps.file), { recursive: true, mode: 0o700 });
    await writeFile(`${deps.file}.partial`, JSON.stringify([...known]), { mode: 0o600 });
    await rename(`${deps.file}.partial`, deps.file);
    return true;
  }

  const nameOf = (key: string): string => {
    const version = named.get(key);
    return version === undefined ? PRIVATE_APP : `${key} ${version}`;
  };

  return {
    async refresh() {
      // Only the rows' plain columns and the stored document are read; no connected key is opened.
      const installs = (await manifestsRepo(deps.meta, NO_KEYS).list()).sort((a, b) => Number(a.row.updatedAt) - Number(b.row.updatedAt));
      const next = new Map<string, string>();
      const hidden = new Set<string>();
      for (const install of installs) {
        const { row } = install;
        const kind: Kind = row.kind === 'add-on' ? 'add-on' : 'app';
        // Two installs under one key, one of them not public: neither is named, for which one it was is not known.
        const own = forkOf(install) !== null || heldPublisherOf(install) === LOCAL_PUBLISHER_ID;
        if (!own && (await isPublic(kind, row.manifestKey, row.version).catch(() => false))) next.set(row.manifestKey, row.version);
        else hidden.add(row.manifestKey);
      }
      for (const key of hidden) next.delete(key);
      named = next;
    },
    nameOf,
    async nameOfPage(key, root, files) {
      const version = named.get(key);
      if (version === undefined || root !== join(deps.folders.app, key, version, PAGES)) return PRIVATE_APP;
      for (const file of files) if (!(await deps.isAsPacked(key, version, `${PAGES}/${file}`).catch(() => false))) return PRIVATE_APP;
      return nameOf(key);
    },
    ownerOf(paths) {
      for (const path of paths) {
        for (const folder of Object.values(deps.folders)) {
          if (!path.startsWith(`${folder}/`)) continue;
          const key = path.slice(folder.length + 1).split('/')[0] ?? '';
          if (KEY.test(key)) return key;
        }
      }
      return null;
    },
  };
}
