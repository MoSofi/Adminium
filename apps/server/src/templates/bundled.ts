// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SITE TEMPLATES THAT CAME WITH THIS BUILD, so "Start from a template" is
 * never empty offline: in the image and the desktop app, a folder holds the
 * launch templates' packages and their index (`catalog.json`, the templates
 * list's own format), written at build time by
 * `scripts/release/fetch-templates-bundle.mjs`.
 *
 * The folder is `ADMINIUM_BUNDLED_TEMPLATES`, `./templates-bundle` (beside the
 * bundled add-ons, `./add-ons-bundle`) when unset. A missing folder, or one
 * without an index, bundles nothing.
 *
 * Nothing in the folder is trusted for being there. A template is bundled only
 * when this server's compiled pins (`bundled-pins.ts`) name its key, version
 * and sha512, the index lists it at that version and hash, and its package is
 * there; the package's bytes are checked against the compiled pin again every
 * time a remix reads them. Where it is shown, and when a remix may fall back
 * to it, is the templates list's client's to say (`catalog.ts`).
 */
import { timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { AddOnStoreError, sha512Integrity } from '../add-ons/store.js';
import { BUNDLED_TEMPLATE_PINS, type TemplatePin } from './bundled-pins.js';
import { parseTemplatesDocument, type TemplateEntry } from './catalog.js';

export type { TemplatePin } from './bundled-pins.js';

/** The bundle folder's index, beside the packages. */
export const BUNDLED_TEMPLATES_INDEX = 'catalog.json';
/** The default folder, read from the server's working folder, as the bundled add-ons' is. */
export const DEFAULT_BUNDLED_TEMPLATES_DIR = './templates-bundle';
/** An index is a few KB; anything near this is not one. */
const MAX_INDEX_BYTES = 1024 * 1024;
/** A template package's ceiling (a template may be 20 MB in all). */
const MAX_PACKAGE_BYTES = 32 * 1024 * 1024;

/** The folder the environment names, as an absolute path. */
export function bundledTemplatesDir(env: Readonly<Record<string, string | undefined>> = process.env): string {
  const named = env['ADMINIUM_BUNDLED_TEMPLATES'];
  return resolve(named === undefined || named.trim() === '' ? DEFAULT_BUNDLED_TEMPLATES_DIR : named);
}

export interface BundledTemplates {
  /** The pinned templates the folder holds, as the templates list's entries; none when it holds none. */
  entries(): Promise<TemplateEntry[]>;
  /**
   * One pinned template's package, its sha512 checked against the compiled pin; null when this build pins no such
   * release or its file is gone. Throws {@link AddOnStoreError} `INTEGRITY_MISMATCH` for a package that is not the
   * pinned one.
   */
  tarball(key: string, version: string): Promise<Uint8Array | null>;
}

function sameIntegrity(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

const fileName = (key: string, version: string): string => `${key}-${version}.tgz`;

export function createBundledTemplates(opts: { dir: string; pins?: readonly TemplatePin[] | undefined }): BundledTemplates {
  const dir = resolve(opts.dir);
  const pins = opts.pins ?? BUNDLED_TEMPLATE_PINS;
  const pinOf = (key: string, version: string): TemplatePin | undefined => pins.find((pin) => pin.key === key && pin.version === version);
  // The folder is written at build time and never changes under a running server: read once.
  let read: Promise<TemplateEntry[]> | null = null;

  async function readEntries(): Promise<TemplateEntry[]> {
    if (pins.length === 0) return [];
    const index = join(dir, BUNDLED_TEMPLATES_INDEX);
    const size = await stat(index).then((s) => (s.isFile() ? s.size : null), () => null);
    if (size === null || size > MAX_INDEX_BYTES) return [];
    let document: unknown;
    try {
      document = JSON.parse(await readFile(index, 'utf8')) as unknown;
    } catch {
      return [];
    }
    const parsed = parseTemplatesDocument(document, 0);
    if (parsed === null) return [];
    const seen = new Set<string>();
    return parsed.templates.filter((entry) => {
      const pin = pinOf(entry.key, entry.version);
      if (pin === undefined || !sameIntegrity(pin.integrity, entry.integrity) || seen.has(entry.key)) return false;
      if (!existsSync(join(dir, fileName(entry.key, entry.version)))) return false;
      seen.add(entry.key);
      return true;
    });
  }

  return {
    entries() {
      read ??= readEntries();
      return read;
    },
    async tarball(key, version) {
      const pin = pinOf(key, version);
      if (pin === undefined) return null;
      const file = join(dir, fileName(key, version));
      const size = await stat(file).then((s) => (s.isFile() ? s.size : null), () => null);
      if (size === null) return null;
      if (size > MAX_PACKAGE_BYTES) throw new AddOnStoreError('INTEGRITY_MISMATCH', `the bundled file for ${key}@${version} is not the one this build pins`);
      const bytes = new Uint8Array(await readFile(file));
      if (!sameIntegrity(sha512Integrity(bytes), pin.integrity)) {
        throw new AddOnStoreError('INTEGRITY_MISMATCH', `the bundled file for ${key}@${version} is not the one this build pins`);
      }
      return bytes;
    },
  };
}
