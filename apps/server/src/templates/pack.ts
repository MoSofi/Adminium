// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TEMPLATE AS A FILE, AND BACK.
 *
 * `readTemplateFolder` takes a site app's folder as a template's files, and
 * reads files only, never a database: its manifest parts, its site's working
 * copy and faces, its sample rows and its pictures. Nothing else of the folder
 * goes (code, built screens, the published copy, hidden files, links); what it
 * left out is said, so the author can see it.
 *
 * `packTemplate` makes the package: every picture cleaned first (what a
 * camera wrote beside it, a place or a device, taken out, by the same code
 * that cleans a picture for visitors), a sample file's hash of a picture it
 * adds moved with it, then the review, and only a package the review passes
 * is written, by the add-on packer, so it is the one archive shape the
 * server's reader takes. `readTemplateTarball` reads one back through that
 * reader.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { readAddOnTarball } from '../add-ons/archive.js';
import { packStagedTree } from '../add-ons/pack.js';
import { sha512Integrity } from '../add-ons/store.js';
import { imageTypeOf } from '../designer/picture-type.js';
import { MANIFEST_PARTS_DIR } from '../project/apps/read-app.js';
import { cleanPicture } from '../public-api/picture.js';
import { PUBLISHED_FOLDER, SITE_FILE, SITE_FOLDER } from '../sites/document.js';
import { reviewTemplate, TEMPLATE_APP, TEMPLATE_PICTURES, TEMPLATE_SEEDS, TEMPLATE_SITE, type TemplateFiles, type TemplateReview, type TemplateReviewOptions } from './review.js';

/** A package the review did not pass: nothing was written. */
export class TemplateRefused extends Error {
  override readonly name = 'TemplateRefused';
  constructor(readonly review: TemplateReview) {
    super(`The template is not packed: ${String(review.findings.filter((f) => f.level === 'must-fix').length)} things must be fixed first.`);
  }
}

export interface PackedTemplate {
  key: string;
  version: string;
  /** `<key>-<version>.tgz` */
  fileName: string;
  /** The gzipped archive. */
  tarball: Uint8Array;
  /** `sha512-<base64>`: the fingerprint an upload or a catalog asks for. */
  integrity: string;
  fileCount: number;
  /** The pictures whose camera data was taken out. */
  stripped: string[];
  /** The review of what was packed. */
  review: TemplateReview;
}

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const isPictureFolder = (path: string): boolean => path.startsWith(`${TEMPLATE_PICTURES}/`) || path.startsWith(`${TEMPLATE_SEEDS}/`);

/**
 * The package with every picture cleaned: what a camera wrote beside it taken out. A sample file that names a
 * cleaned picture by its hash names the new one. A file that is no picture, or one that does not clean, is left as
 * it is: the review says why.
 */
export function stripPictures(pkg: TemplateFiles): { pkg: TemplateFiles; stripped: string[] } {
  const files = new Map(pkg.files);
  const moved = new Map<string, string>();
  const stripped: string[] = [];
  for (const [path, bytes] of pkg.files) {
    if (!isPictureFolder(path)) continue;
    const buffer = Buffer.from(bytes);
    const type = imageTypeOf(buffer);
    if (type === null) continue;
    let clean: Buffer;
    try {
      clean = cleanPicture(buffer, type).bytes;
    } catch {
      continue;
    }
    if (clean.equals(buffer)) continue;
    files.set(path, new Uint8Array(clean));
    moved.set(sha256(buffer), sha256(clean));
    stripped.push(path);
  }
  if (moved.size > 0) {
    for (const [path, bytes] of files) {
      if (!path.startsWith(`${TEMPLATE_SEEDS}/`) || !path.endsWith('.json')) continue;
      const text = new TextDecoder().decode(bytes);
      // A hash is 64 hex digits, unique to its file: replaced where it is written, the file's own layout kept.
      const next = text.replace(/\b[a-f0-9]{64}\b/g, (hash) => moved.get(hash) ?? hash);
      if (next !== text) files.set(path, new TextEncoder().encode(next));
    }
  }
  return { pkg: { manifest: pkg.manifest, files }, stripped: stripped.sort() };
}

/** Pack a template: its pictures cleaned, reviewed, and written only when the review passes. Throws {@link TemplateRefused}. */
export async function packTemplate(pkg: TemplateFiles, options: TemplateReviewOptions): Promise<PackedTemplate> {
  const { pkg: clean, stripped } = stripPictures(pkg);
  const review = await reviewTemplate(clean, options);
  if (review.verdict !== 'pass') throw new TemplateRefused(review);
  const manifest = clean.manifest as { key: string; version: string };
  const staging = mkdtempSync(join(tmpdir(), 'adminium-template-pack-'));
  try {
    writeFileSync(join(staging, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    for (const [path, bytes] of clean.files) {
      const target = join(staging, ...path.split('/'));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    }
    const packed = await packStagedTree(staging);
    return {
      key: manifest.key,
      version: manifest.version,
      fileName: `${manifest.key}-${manifest.version}.tgz`,
      tarball: packed.tarball,
      integrity: sha512Integrity(packed.tarball),
      fileCount: packed.fileCount,
      stripped,
      review,
    };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/** A template package's files, read through the add-on archive reader (its caps and refusals). Throws what it throws. */
export function readTemplateTarball(tarball: Uint8Array): TemplateFiles {
  const files = new Map<string, Uint8Array>();
  let manifest: unknown;
  for (const entry of readAddOnTarball(tarball)) {
    if (entry.path !== 'manifest.json') {
      files.set(entry.path, entry.bytes);
      continue;
    }
    const raw = new TextDecoder().decode(entry.bytes);
    try {
      manifest = JSON.parse(raw) as unknown;
    } catch {
      // Unreadable: the review's manifest check says so.
      manifest = raw;
    }
  }
  return { manifest, files };
}

/** Every plain file under `dir`, by its path under it, with `/`; hidden files and links left out, and said. */
export function plainFiles(dir: string, under: string, left: string[]): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = `${under}/${entry.name}`;
    const stat = lstatSync(join(dir, entry.name));
    if (entry.name.startsWith('.') || stat.isSymbolicLink()) left.push(path);
    else if (stat.isDirectory()) out.push(...plainFiles(join(dir, entry.name), path, left));
    else if (stat.isFile()) out.push(path);
    else left.push(path);
  }
  return out;
}

/**
 * A site app's folder as a template's files, beside the template's own manifest. Its manifest's parts go under
 * `app/`; its site's working copy and faces, its sample rows and its pictures keep their paths. Files only: nothing
 * of a database, and nothing else of the folder.
 */
export function readTemplateFolder(appFolder: string, manifest: unknown): { pkg: TemplateFiles; left: string[] } {
  const files = new Map<string, Uint8Array>();
  const left: string[] = [];
  const take = (from: string, as: string) => files.set(as, readFileSync(join(appFolder, ...from.split('/'))));
  const folders: Record<string, string> = {
    [MANIFEST_PARTS_DIR]: TEMPLATE_APP,
    [TEMPLATE_SITE]: TEMPLATE_SITE,
    [TEMPLATE_SEEDS]: TEMPLATE_SEEDS,
    [TEMPLATE_PICTURES]: TEMPLATE_PICTURES,
  };
  for (const entry of readdirSync(appFolder).sort()) {
    if (entry in folders || entry === 'assets') continue;
    left.push(entry);
  }
  if (existsSync(join(appFolder, 'assets'))) for (const entry of readdirSync(join(appFolder, 'assets')).sort()) if (`assets/${entry}` !== TEMPLATE_PICTURES) left.push(`assets/${entry}`);
  for (const [from, as] of Object.entries(folders)) {
    const dir = join(appFolder, ...from.split('/'));
    if (!existsSync(dir) || !lstatSync(dir).isDirectory()) continue;
    for (const path of plainFiles(dir, from, left)) {
      if (from === SITE_FOLDER && path !== `${SITE_FOLDER}/${SITE_FILE}` && !path.startsWith(`${SITE_FOLDER}/fonts/`)) {
        left.push(path);
        continue;
      }
      take(path, `${as}${path.slice(from.length)}`);
    }
  }
  // The published copy is Publish's: a template carries the working copy, and a remix starts unpublished.
  const published = `${SITE_FOLDER}/${PUBLISHED_FOLDER}`;
  const at = left.indexOf(published);
  if (at !== -1) left.splice(at, 1);
  return { pkg: { manifest, files }, left: left.sort() };
}
