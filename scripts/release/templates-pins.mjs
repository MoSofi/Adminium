// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pinned launch templates (`templates-bundle.json`): what both of its
 * scripts read and write.
 *
 *   update-templates-pins.mjs   writes the pins (and the server's compiled copy)
 *   fetch-templates-bundle.mjs  fetches the pinned packages into a folder
 *
 * A pin is exact: a `template-` key, a version, the sha512 of the package and
 * the engine it needs. Beside it are the words its card shows while the
 * templates list can't be read (its name and line in each language, its author
 * and the languages its site is written in), so the bundle needs nothing at
 * build time but the download host.
 *
 * `published: false` says the pins are of packages that are not on the
 * download host yet (packed locally, before the release round): a build then
 * bundles none, and a release refuses them.
 *
 * Zero dependencies, Node >= 20.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

export const TEMPLATE_KEY_RE = /^template-[a-z0-9][a-z0-9-]{0,69}$/;
export const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const ANY_VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:[-+][0-9A-Za-z.+-]+)?$/;
/** sha512 = 64 digest bytes = 88 base64 characters (two `=` of padding). */
export const SRI_RE = /^sha512-[A-Za-z0-9+/]{86}==$/;
const LANGUAGE_RE = /^[a-z]{2}(-[A-Z]{2})?$/;
/** The format the templates list answers in, and the bundle's own index keeps. */
export const TEMPLATES_FORMAT = 'adminium-templates/1';
/** The index of a bundle folder, beside its packages. */
export const INDEX_FILE = 'catalog.json';
/** A template package is a few hundred KB; 32 MiB is "something is wrong" (a template may be 20 MB). */
export const MAX_TARBALL_BYTES = 32 * 1024 * 1024;

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export class PinError extends Error {}

/** `{ en: '…', … }` with an English entry and only strings. */
function words(value, what) {
  if (!isRecord(value) || typeof value.en !== 'string' || value.en.trim() === '') throw new PinError(`${what} needs an English entry`);
  for (const [language, text] of Object.entries(value)) {
    if (typeof text !== 'string' || text.length > 400) throw new PinError(`${what}.${language} is not a line of words`);
  }
  return value;
}

/** Read and check a pin file. Throws {@link PinError} naming what is wrong. */
export function parsePins(doc, label = 'the pin file') {
  if (!isRecord(doc) || doc.schemaVersion !== 1) throw new PinError(`${label} must declare "schemaVersion": 1`);
  if (typeof doc.published !== 'boolean') throw new PinError(`${label} must say "published": true or false`);
  if (!Array.isArray(doc.templates)) throw new PinError(`${label} has no "templates" list`);
  const seen = new Set();
  for (const pin of doc.templates) {
    const key = isRecord(pin) && typeof pin.key === 'string' ? pin.key : '(no key)';
    if (!isRecord(pin)) throw new PinError(`pin ${key}: not an object`);
    if (!TEMPLATE_KEY_RE.test(pin.key)) throw new PinError(`pin ${key}: "key" must match ${String(TEMPLATE_KEY_RE)}`);
    if (typeof pin.version !== 'string' || !VERSION_RE.test(pin.version)) throw new PinError(`pin ${key}: "version" must be an exact x.y.z`);
    if (typeof pin.integrity !== 'string' || !SRI_RE.test(pin.integrity)) throw new PinError(`pin ${key}: "integrity" is missing or not a sha512 SRI string`);
    if (typeof pin.minAdminiumVersion !== 'string' || !ANY_VERSION_RE.test(pin.minAdminiumVersion)) throw new PinError(`pin ${key}: "minAdminiumVersion" must be a version`);
    const listing = pin.listing;
    if (!isRecord(listing)) throw new PinError(`pin ${key}: "listing" is missing`);
    words(listing.name, `pin ${key}: listing.name`);
    words(listing.tagline, `pin ${key}: listing.tagline`);
    if (!isRecord(listing.author) || typeof listing.author.name !== 'string' || listing.author.name.trim() === '') throw new PinError(`pin ${key}: listing.author.name is missing`);
    if (!Array.isArray(listing.languages) || !listing.languages.every((one) => typeof one === 'string' && LANGUAGE_RE.test(one))) throw new PinError(`pin ${key}: listing.languages must be language tags`);
    if (seen.has(pin.key)) throw new PinError(`pin ${key}: listed twice`);
    seen.add(pin.key);
  }
  return doc;
}

export async function loadPins(path) {
  let raw;
  try {
    raw = await readFile(path, 'utf8');
  } catch (err) {
    throw new PinError(`cannot read pin file ${path}: ${err instanceof Error ? err.message : String(err)}`);
  }
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch {
    throw new PinError(`pin file ${path} is not valid JSON`);
  }
  return parsePins(doc, `pin file ${path}`);
}

/** The `sha512-<base64>` of some bytes. */
export const sriOf = (bytes) => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;

/** Whether bytes hash to an SRI string, compared in constant time over the raw digests. */
export function digestsMatch(bytes, integrity) {
  if (!SRI_RE.test(integrity)) return false;
  const actual = createHash('sha512').update(bytes).digest();
  const expected = Buffer.from(integrity.slice('sha512-'.length), 'base64');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * The `manifest.json` a package carries at its top (`package/manifest.json`), read from the gzip'd tar: enough of
 * a tar reader for a package the add-on packer made (ustar headers, pax headers skipped).
 */
export function manifestOf(tarball) {
  let tar;
  try {
    tar = gunzipSync(tarball);
  } catch {
    throw new PinError('the package is not a gzip file');
  }
  const text = (from, length) => tar.subarray(from, from + length).toString('utf8').replace(/\0.*$/s, '');
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const name = text(offset, 100);
    const prefix = text(offset + 345, 155);
    const size = Number.parseInt(text(offset + 124, 12).trim() || '0', 8);
    const type = String.fromCharCode(header[156] || 48);
    const path = prefix === '' ? name : `${prefix}/${name}`;
    const body = offset + 512;
    if ((type === '0' || type === '\0') && path.replace(/^\.\//, '').replace(/^package\//, '') === 'manifest.json') {
      try {
        return JSON.parse(tar.subarray(body, body + size).toString('utf8'));
      } catch {
        throw new PinError('the package\'s manifest.json is not JSON');
      }
    }
    offset = body + Math.ceil(size / 512) * 512;
  }
  throw new PinError('the package carries no manifest.json');
}

/** Why a package is not the pinned template, or null when it is. */
export function packageProblem(pin, tarball) {
  if (!digestsMatch(tarball, pin.integrity)) return `its bytes are not the pinned sha512 for ${pin.key}-${pin.version}.tgz`;
  const manifest = manifestOf(tarball);
  if (!isRecord(manifest) || manifest.key !== pin.key || manifest.version !== pin.version) return `its manifest says ${String(manifest?.key)} ${String(manifest?.version)}, not ${pin.key} ${pin.version}`;
  const min = isRecord(manifest.compatibility) ? manifest.compatibility.minAdminiumVersion : undefined;
  if (min !== pin.minAdminiumVersion) return `its manifest needs Adminium ${String(min)}, the pin says ${pin.minAdminiumVersion}`;
  return null;
}

/** The address a template package is downloaded from, as the server builds it for the add-on store. */
export const downloadUrl = (base, pin) => `${base}/add-ons/${pin.key}/${pin.key}-${pin.version}.tgz`;

/**
 * The bundle's index: the templates list's own format, one entry per pin, so the server reads it with the same
 * lenient parser it reads the live list with. `page` is the template's page on adminium.dev.
 */
export function indexOf(pins, generatedAt) {
  return {
    format: TEMPLATES_FORMAT,
    generatedAt,
    templates: pins.map((pin) => ({
      key: pin.key,
      status: 'published',
      name: pin.listing.name,
      tagline: pin.listing.tagline,
      author: { name: pin.listing.author.name, ...(typeof pin.listing.author.url === 'string' ? { url: pin.listing.author.url } : {}) },
      publisher: 'adminium',
      license: 'MIT',
      languages: pin.listing.languages,
      art: { shots: [] },
      links: { page: `https://adminium.dev/marketplace/templates/${pin.key}/` },
      release: { version: pin.version, integrity: pin.integrity, minAdminiumVersion: pin.minAdminiumVersion },
      file: null,
    })),
    withdrawn: [],
  };
}
