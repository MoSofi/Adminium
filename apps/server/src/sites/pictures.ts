// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE'S OWN PICTURES AND FONTS, as visitors get them (SEC-5, SEC-8).
 *
 * Pictures: a published document names a picture by its spot (`src`); the
 * spot is looked up by name in the app's `assets/pictures/spots.json`, and
 * its file read only inside `assets/pictures/` by its real path
 * (`designer/spots.ts`). Never a path from the address, never a spot the
 * published copy does not name, never an Unsplash address (those are drawn
 * from Unsplash's own host, which a site page does not reach).
 *
 * Fonts: a face the published document's theme lists, by one file name per
 * family, weight and style (`<family>-<weight>[-italic].woff2`, the family in
 * small letters with `-` for its spaces), read from the site's `fonts/`
 * folder, woff2 by its first bytes, and small.
 */
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';

import { picturesOf, type SiteDocument } from '@adminium/site';

import { readPictureIn, readSpotsIn } from '../designer/spots.js';
import { cleanPicture, type CleanPicture } from '../public-api/picture.js';
import { SITE_FOLDER } from './document.js';

/** The raw file a published spot shows, or null when the published copy does not show it from this server. */
export function siteSpotFile(appDir: string, document: SiteDocument, spot: string): { absolute: string; bytes: Buffer; mime: string } | null {
  if (!picturesOf(document).some((picture) => picture.src === spot)) return null;
  const found = readSpotsIn(appDir).find((one) => one.id === spot);
  if (found === undefined || found.file === null || found.file.startsWith('https:')) return null;
  return readPictureIn(appDir, found.file);
}

/** The sha256 of the file each picture of the published copy shows; null for one it does not show from here. */
export function sitePictureHashes(appDir: string, document: SiteDocument): Map<string, string | null> {
  const out = new Map<string, string | null>();
  for (const { src } of picturesOf(document)) {
    if (out.has(src)) continue;
    const file = siteSpotFile(appDir, document, src);
    out.set(src, file === null ? null : createHash('sha256').update(file.bytes).digest('hex'));
  }
  return out;
}

/** The cleaned copies kept in memory: by file, size and time, at most this many bytes in all. */
const KEPT_BYTES = 32 * 1024 * 1024;

export function createSitePictureCache() {
  const kept = new Map<string, CleanPicture>();
  let bytes = 0;
  return {
    /** A spot's file cleaned (raster only, re-encoded, its metadata dropped), from memory when the file is unchanged. */
    cleaned(file: { absolute: string; bytes: Buffer; mime: string }): CleanPicture {
      const info = statSync(file.absolute);
      const key = `${file.absolute}|${String(info.size)}|${String(info.mtimeMs)}`;
      const held = kept.get(key);
      if (held !== undefined) {
        kept.delete(key);
        kept.set(key, held);
        return held;
      }
      const picture = cleanPicture(file.bytes, file.mime);
      kept.set(key, picture);
      bytes += picture.bytes.length;
      while (bytes > KEPT_BYTES && kept.size > 1) {
        const [oldest, value] = kept.entries().next().value as [string, CleanPicture];
        kept.delete(oldest);
        bytes -= value.bytes.length;
      }
      return picture;
    },
  };
}

// ── fonts ─────────────────────────────────────────────────────────────────────

/** Where a site's faces live, beside its document. */
export const SITE_FONTS_FOLDER = 'fonts';
/** The largest face file served. */
export const SITE_FONT_MAX_BYTES = 2 * 1024 * 1024;
const FONT_FILE = /^([a-z0-9]+(?:-[a-z0-9]+)*)-([1-9]00)(-italic)?\.woff2$/;

/** A family as its files name it: "Playfair Display" → "playfair-display". */
export function fontSlug(family: string): string {
  return family.trim().toLowerCase().replace(/\s+/g, '-');
}

/** The file name of one face of a family. */
export function fontFileOf(family: string, weight: number, italic: boolean): string {
  return `${fontSlug(family)}-${String(weight)}${italic ? '-italic' : ''}.woff2`;
}

/** A face file the published document lists, read and checked; null for any other. */
export function siteFontFile(appDir: string, document: SiteDocument, file: string): Buffer | null {
  const named = FONT_FILE.exec(file);
  if (named === null) return null;
  const [, slug, weight, italic] = named;
  const listed = (document.theme?.fonts.faces ?? []).some(
    (face) => fontSlug(face.family) === slug && face.weights.includes(Number(weight)) && (italic === undefined || face.italic === true),
  );
  if (!listed) return null;
  const folder = join(appDir, SITE_FOLDER, SITE_FONTS_FOLDER);
  const target = join(folder, file);
  try {
    if (lstatSync(target).isSymbolicLink()) return null;
    const real = realpathSync(target);
    if (!real.startsWith(`${realpathSync(folder)}${sep}`)) return null;
    const info = statSync(real);
    if (!info.isFile() || info.size > SITE_FONT_MAX_BYTES) return null;
    const bytes = readFileSync(real);
    // woff2 by its signature, whatever its name says.
    return bytes.subarray(0, 4).toString('latin1') === 'wOF2' ? bytes : null;
  } catch {
    return null;
  }
}
