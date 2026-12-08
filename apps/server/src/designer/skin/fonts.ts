// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN'S FONTS, fetched for `use_font`.
 *
 * A skin brings OFL fonts only, carried in the package with their licence
 * text beside them, each named in `SOURCES.txt` with the upstream file's
 * https address (the catalog compares the bytes). The Designer takes them
 * from Fontsource's npm packages (`@fontsource/<family>`): Google's OFL
 * catalogue, one `.woff2` per subset, weight and style, the licence in the
 * package. Only the Latin subset is taken (a skin's faces are at most 8, and
 * a page in another script falls back to the app's own face).
 *
 * The package's licence field must say OFL, its LICENSE must be the OFL, and
 * each file's own name table must say the family and the OFL (the kit's
 * `readFontFile`); a family the app owns is refused before anything is fetched.
 */
import { familyKey } from '@adminium/skin-kit';
import { isOflText, readFontFile } from '@adminium/skin-kit/testing';

import { readAddOnTarball } from '../../add-ons/archive.js';

/**
 * The registry the packages are read from. A file's upstream address (for `SOURCES.txt`) is its package's tarball
 * with the file's path inside it after `#`: `…/lora-5.3.1.tgz#package/files/lora-latin-400-normal.woff2`. The
 * catalog's upstream comparison reads the file out of the tarball (`upstreamFile`); no package CDN is named.
 */
export const FONTSOURCE_REGISTRY = 'https://registry.npmjs.org';
/** The most bytes of a package's tarball read (Noto families run to a few MB). */
const TARBALL_MAX_BYTES = 16 * 1024 * 1024;

export type FontFetcher = (url: string, opts: { maxBytes: number; timeoutMs: number; signal?: AbortSignal }) => Promise<{ body: Buffer }>;

export interface FetchedFace {
  family: string;
  weight: number;
  style: 'normal' | 'italic';
  /** The package's path: `fonts/<file>.woff2`. */
  file: string;
  bytes: Uint8Array;
  /** The upstream address, for `SOURCES.txt`. */
  source: string;
}

export interface FetchedFont {
  family: string;
  /** `@fontsource/<slug>@<version>`. */
  from: string;
  faces: FetchedFace[];
  /** The OFL text, for `fonts/OFL-<Family>.txt`. */
  license: string;
}

export class FontError extends Error {}

/** A family's Fontsource package name: `Playfair Display` → `@fontsource/playfair-display`. */
export function fontsourcePackage(family: string): string {
  return `@fontsource/${family.trim().toLowerCase().replace(/\s+/g, '-')}`;
}

/** A family's OFL text file name, as the shops' own skins name theirs (Fernlight's `OFL-DMSerifDisplay.txt`): `OFL-PlayfairDisplay.txt`. */
export function oflFileName(family: string): string {
  return `OFL-${family.trim().replace(/\s+/g, '')}.txt`;
}

/** Whether a `fonts/` text is the OFL text of a family, however its name is spelled (`OFL-DM-Serif-Display.txt`, `OFL-DMSerifDisplay.txt`). */
export function isOflFileOf(file: string, family: string): boolean {
  const name = /^(?:.*\/)?OFL-(.+)\.txt$/i.exec(file)?.[1];
  const fold = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  return name !== undefined && fold(name) === fold(family);
}

/**
 * Fetch a family's Latin faces at the weights and styles asked for. Refuses a family the app owns, a package that is
 * not OFL, and a file whose own name table names another family or no OFL.
 */
export async function fetchFont(
  input: { family: string; weights: readonly number[]; italic?: boolean; reserved: readonly string[] },
  fetcher: FontFetcher,
  signal?: AbortSignal,
): Promise<FetchedFont> {
  const family = input.family.trim().replace(/\s+/g, ' ');
  if (!/^[A-Za-z0-9]+( [A-Za-z0-9]+)*$/.test(family) || family.length > 40) throw new FontError(`"${family.slice(0, 40)}" is not a font's name: letters, digits and single spaces, as Google Fonts writes it.`);
  if (input.reserved.some((face) => familyKey(face) === familyKey(family))) throw new FontError(`"${family}" is a face the app owns: a skin may not bring its own copy. Choose another.`);
  const name = fontsourcePackage(family);
  const opts = (maxBytes: number) => ({ maxBytes, timeoutMs: 20_000, ...(signal === undefined ? {} : { signal }) });
  let latest: { version?: unknown; license?: unknown; dist?: { tarball?: unknown } };
  try {
    latest = JSON.parse((await fetcher(`${FONTSOURCE_REGISTRY}/${name.replaceAll('/', '%2F')}/latest`, opts(256 * 1024))).body.toString('utf8')) as typeof latest;
  } catch {
    throw new FontError(`There is no font "${family}" in Google's catalogue, or it could not be reached now. Name a family as Google Fonts writes it.`);
  }
  const version = typeof latest.version === 'string' && /^\d+\.\d+\.\d+$/.test(latest.version) ? latest.version : null;
  const tarball = typeof latest.dist?.tarball === 'string' && latest.dist.tarball.startsWith(`${FONTSOURCE_REGISTRY}/${name}/-/`) ? latest.dist.tarball : null;
  if (version === null || tarball === null) throw new FontError(`"${family}" could not be read from the catalogue.`);
  if (typeof latest.license !== 'string' || !/^OFL-1\.1/.test(latest.license)) throw new FontError(`"${family}" is not under the SIL Open Font License (it says ${JSON.stringify(latest.license ?? null)}): a skin brings OFL fonts only.`);
  const entries = readAddOnTarball((await fetcher(tarball, opts(TARBALL_MAX_BYTES))).body);
  const byPath = new Map(entries.map((entry) => [entry.path.replace(/^package\//, ''), entry.bytes]));
  const license = byPath.get('LICENSE');
  const licenseText = license === undefined ? '' : Buffer.from(license).toString('utf8');
  if (!isOflText(licenseText)) throw new FontError(`"${family}" carries no OFL text: it can't be brought into a skin.`);
  const slug = name.slice('@fontsource/'.length);
  const styles: ('normal' | 'italic')[] = input.italic === true ? ['normal', 'italic'] : ['normal'];
  const faces: FetchedFace[] = [];
  for (const weight of [...new Set(input.weights)].sort()) {
    for (const style of styles) {
      const upstream = `files/${slug}-latin-${String(weight)}-${style}.woff2`;
      const bytes = byPath.get(upstream);
      if (bytes === undefined) {
        if (style === 'italic') continue;
        throw new FontError(`"${family}" has no weight ${String(weight)}. ${availableWeights(byPath, slug)}`);
      }
      const report = readFontFile(bytes);
      // The typographic family (name ID 16, else name ID 1 without a weight word: a static cut may call itself "Archivo SemiBold").
      const named = [report.typographic, ...report.families].filter((one): one is string => one !== null);
      if (named.length > 0 && !named.some((one) => familyKey(one) === familyKey(family))) throw new FontError(`The file for "${family}" names itself "${report.typographic ?? report.family ?? ''}": not taken.`);
      if (!report.ofl) throw new FontError(`The file for "${family}" ${String(weight)} doesn't say it is OFL in its own name table: not taken.`);
      faces.push({ family, weight, style, file: `fonts/${slug}-${String(weight)}${style === 'italic' ? '-italic' : ''}.woff2`, bytes, source: `${tarball}#package/${upstream}` });
    }
  }
  if (faces.length === 0) throw new FontError(`Name the weights of "${family}" to bring (400 for text, 700 for headings).`);
  return { family, from: `${name}@${version}`, faces, license: licenseText };
}

function availableWeights(files: ReadonlyMap<string, Uint8Array>, slug: string): string {
  const weights = [...files.keys()].flatMap((path) => new RegExp(`^files/${slug}-latin-(\\d00)-normal\\.woff2$`).exec(path)?.[1] ?? []);
  return weights.length === 0 ? 'It has no Latin faces.' : `It has ${[...new Set(weights)].sort().join(', ')}.`;
}

/**
 * An upstream font file's bytes by its `SOURCES.txt` address: a plain https file, or a file inside a package tarball
 * (`<tarball url>#<path>`), read out of the tarball after it is fetched.
 */
export async function upstreamFile(url: string, fetchBytes: (url: string) => Promise<Uint8Array>): Promise<Uint8Array> {
  const at = url.indexOf('#');
  if (at < 0 || !/\.tgz$/.test(url.slice(0, at))) return fetchBytes(url);
  const path = url.slice(at + 1);
  // The reader drops npm's `package/` folder, which the address keeps (it names the file as npm lists it).
  const inside = path.startsWith('package/') ? path.slice('package/'.length) : path;
  const entry = readAddOnTarball(await fetchBytes(url.slice(0, at))).find((one) => one.path === path || one.path === inside);
  if (entry === undefined) throw new Error(`${path} is not in ${url.slice(0, at)}`);
  return entry.bytes;
}
