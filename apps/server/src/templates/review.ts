// SPDX-License-Identifier: MIT
/**
 * ONE REVIEW OF A TEMPLATE PACKAGE, FOR EVERY DOOR.
 *
 * A template is a site to start from: a site app as data, which a remix
 * copies into a new app of the person's own. `reviewTemplate(pkg, {profile})`
 * is what its pack, the remix (on every package, catalog ones too), the
 * catalog's check and its reviewer all run, so an author sees at home what the
 * reviewer will see. The report has the skin review's shape.
 *
 * The package is add-on shaped: `manifest.json` (an add-on with a `template`
 * block, read with `validateManifest`'s `template` option) and four folders,
 * each named as an app's own folder names it:
 *
 *   app/              the app's manifest as parts: app.json, tables/, pages/,
 *                     settings.json, option-lists.json, sample.json,
 *                     access.json, add-ons.json, legal.json,
 *                     automations.json, emails.json
 *   site/             site.json (the working copy) and fonts/
 *   seeds/            sample rows, and the pictures they add
 *   assets/pictures/  spots.json, CREDITS.json and the pictures
 *
 * It is an allow-list. Everything else is refused whole: roles (a remix gets
 * the engine's default roles), the deployment's parts (instance, staff
 * accounts, people, person import, shipping, saved reports and payments,
 * record classes, documents), code (hooks, actions, a build of its own,
 * built screens), the site's published copy (a remix starts unpublished).
 * What the app's manifest may say is `templateManifestIssues`'s, the same
 * function every site apply runs: rules that only tell staff and make or
 * change rows, public entries only under `site` and `forms`, no keys. Its
 * `site` entries are compiled as the running server compiles them
 * (`siteAccessIssues`), so a list that would answer nothing is said here.
 *
 * What it may hold:
 *  - no key- or secret-shaped string anywhere (the save gate's own shapes);
 *  - sample rows and settings defaults with e-mail addresses only on domains
 *    kept for examples (example.com, .org and .net, `.test`, `.example`) and
 *    phone numbers only in ranges kept for fiction, so a remix that loads
 *    them mails and calls no one; anything else is flagged for the reviewer;
 *  - pictures raster only (PNG, JPEG, WebP, GIF), each at most 5 MiB and 16
 *    MiB in all of the package's 20, each credited under one of the named
 *    licences (never `template`, an HTML site's pictures, whose rights are
 *    unknown); what a camera wrote beside a picture is taken out at pack;
 *  - fonts OFL, with their licence beside them and, for the catalog, byte
 *    for byte the upstream files `SOURCES.txt` names, as skins' are.
 *
 * Two profiles, as skins have: `private` (a person's own file, and what a
 * remix runs on every package) and `catalog` (offered to every Adminium
 * server), stricter where a catalog template speaks for more than its author:
 * fonts compared upstream, pictures already cleaned, words checked for marks
 * and Adminium's name, every picture described, and the add-ons it requires
 * published by Adminium.
 *
 * Pure but for `fetchUpstream` and `addOnPublisher`, which the caller gives.
 */
import { createHash } from 'node:crypto';

import {
  composeManifest,
  MANIFEST_PART_FIELDS,
  namedAddOns,
  templateManifestIssues,
  validateManifest,
  type ManifestPartFile,
} from '@adminium/manifest';
import { completeLanguages, missingWords, parseSite, picturesOf, plainText, nodesOf, type SiteDocument } from '@adminium/site';
import {
  FontFileError,
  isOflText,
  namesAdminium,
  parseSources,
  readFontFile,
  type FindingLevel,
  type ReviewFinding,
  type ReviewFont,
  type ReviewProfile,
  type ReviewString,
} from '@adminium/skin-kit/testing';

import { providerSecret, randomLooking } from '../apps/save/gates/warnings.js';
import type { LicenceCode } from '../designer/licences.js';
import { imageTypeOf } from '../designer/picture-type.js';
import { SPOT_FILE_MAX_BYTES, creditsFromJson, parseSpots } from '../designer/spots.js';
import { cleanPicture, PictureRefused } from '../public-api/picture.js';
import { fontFileOf, fontSlug, SITE_FONT_MAX_BYTES, SITE_FONTS_FOLDER } from '../sites/pictures.js';
import { siteAccessIssues, siteFormsUnfit } from '../sites/scope.js';

export type TemplateProfile = ReviewProfile;
/** A finding, as a skin review's are: a template's needs no fixes of the skin kind. */
export type TemplateFinding = Omit<ReviewFinding, 'fix'>;

/** A template package as read: its manifest, and every other file by its path. */
export interface TemplateFiles {
  /** `manifest.json`, parsed; undefined when the package has none. */
  manifest: unknown;
  /** Every other file, by its path in the package (`app/app.json`, `site/site.json`, …). */
  files: ReadonlyMap<string, Uint8Array>;
}

export interface TemplateReviewOptions {
  profile: TemplateProfile;
  /** Fetch a font's upstream file by the address `SOURCES.txt` gives; with none, upstream is not compared. */
  fetchUpstream?: (url: string) => Promise<Uint8Array>;
  /** Fonts a reviewer cleared by hand (file paths): their upstream finding is kept as a note. */
  clearedFonts?: readonly string[];
  /**
   * Who publishes a catalogue add-on, by its key: null for one the catalogue doesn't list. The catalog profile
   * asks it of every add-on the app requires; without it, that is left unchecked (and said).
   */
  addOnPublisher?: (key: string) => Promise<string | null> | string | null;
  /**
   * Pictures credited `own` that the author has confirmed they may share under the template's licence (file paths):
   * the catalog profile flags every other `own` picture for that word.
   */
  confirmedOwn?: readonly string[];
}

/** One picture of the package, as the review read it. */
export interface ReviewPicture {
  file: string;
  bytes: number;
  /** Its type by its first bytes; null for none of the four a template takes. */
  type: string | null;
  /** The licence its credit names, when it names one a template takes. */
  licence: LicenceCode | null;
  /** It carries what a camera wrote beside it (a place, a device): pack takes that out. */
  metadata: boolean;
}

export interface TemplateReview {
  profile: TemplateProfile;
  /** `pass` when nothing must be fixed. */
  verdict: 'pass' | 'changes';
  findings: TemplateFinding[];
  /** The site's languages that count: its default, and every other that has all its words. */
  languages: string[];
  /** Languages that miss words (not counted as the site's). */
  incomplete: { language: string; missing: string[] }[];
  /** The site's words, the app's and the template's names: what a reviewer reads. */
  strings: ReviewString[];
  fonts: ReviewFont[];
  pictures: ReviewPicture[];
  /** The app's manifest, composed from `app/`; null when it does not compose. */
  app: Record<string, unknown> | null;
  /** The site document; null when it does not read. */
  site: SiteDocument | null;
}

/** The largest picture a template carries: what a picture spot takes. */
export const TEMPLATE_PICTURE_MAX_BYTES = SPOT_FILE_MAX_BYTES;
/** The most bytes of pictures a template carries, in all. */
export const TEMPLATE_PICTURES_MAX_BYTES = 16 * 1024 * 1024;
/** The most bytes a template package carries, in all. */
export const TEMPLATE_MAX_BYTES = 20 * 1024 * 1024;
/** What the catalog says of a picture credited `own` until its author confirms it. */
export const OWN_PICTURE_WORDS = 'is marked Your own (you took or made it yourself, not with AI): confirm you may share it under the template\'s licence';

/**
 * The licences a template's pictures may be under: `own` (the author took or made it themselves, and attests it),
 * `made` (made with AI: its credit names the service and the model), the named open licences and the stock sites';
 * `template` (an HTML site's pictures) is not one. A remix credits an `own` picture to the template's author
 * (`remixed`), never to the person.
 */
export const TEMPLATE_LICENCES = ['cc0', 'pdm', 'by', 'by-sa', 'pexels', 'unsplash', 'pixabay', 'own', 'made'] as const satisfies readonly LicenceCode[];

/** Adminium's own publisher, as its catalog templates carry it: the only one whose name may read as Adminium. */
export const ADMINIUM_PUBLISHER = { id: 'adminium', name: 'Adminium' } as const;

/**
 * Why a template's publisher can't stand, or null: a name that reads as Adminium's own is Adminium's publisher alone
 * (`adminium`). What `template new --author` writes is held to the same rule ({@link templatePublisherFor}).
 */
export function templatePublisherProblem(publisher: Readonly<Record<string, unknown>>): string | null {
  const name = publisher['name'];
  if (typeof name !== 'string' || publisher['id'] === ADMINIUM_PUBLISHER.id || !namesAdminium(name)) return null;
  return `"${name}" reads as Adminium's own name: only Adminium publishes as Adminium`;
}

/**
 * The publisher a template made here carries for its author: the author's own (`local`), and Adminium's when the
 * author is exactly "Adminium", as its catalog templates are published. Throws for any other name that reads as
 * Adminium's, with the review's words.
 */
export function templatePublisherFor(author: string): { id: string; name: string } {
  if (author === ADMINIUM_PUBLISHER.name) return { ...ADMINIUM_PUBLISHER };
  const publisher = { id: 'local', name: author };
  const problem = templatePublisherProblem(publisher);
  if (problem !== null) throw new TypeError(problem);
  return publisher;
}

/** The package's folders, as the `template` block names them. */
export const TEMPLATE_APP = 'app';
export const TEMPLATE_SITE = 'site';
export const TEMPLATE_SEEDS = 'seeds';
export const TEMPLATE_PICTURES = 'assets/pictures';
const SITE_DOCUMENT = `${TEMPLATE_SITE}/site.json`;
const FONTS = `${TEMPLATE_SITE}/${SITE_FONTS_FOLDER}`;
const SPOTS = `${TEMPLATE_PICTURES}/spots.json`;
const CREDITS = `${TEMPLATE_PICTURES}/CREDITS.json`;

/** The app's part files a template may carry. */
const ALLOWED_PARTS: ReadonlySet<string> = new Set([
  'app.json',
  'settings.json',
  'option-lists.json',
  'sample.json',
  'access.json',
  'add-ons.json',
  'legal.json',
  'automations.json',
  'emails.json',
]);
const PART_DIRS = ['tables', 'pages'] as const;

/** Parts refused whole, and why, in a line. */
const REFUSED_PARTS: Readonly<Record<string, string>> = {
  'roles.json': 'a remix gets Adminium\'s default roles, never a template\'s',
  'instance.json': 'it changes the whole server\'s look, words and mail',
  'staff-accounts.json': 'it makes staff accounts',
  'people.json': 'it holds people',
  'person-import.json': 'it brings people in',
  'shipping.json': 'it ships orders',
  'saved.json': 'its reports and payments reach beyond the site',
  'record-classes.json': 'it changes how records are kept',
  'documents.json': 'it draws documents',
  'status-pages.json': 'it shows a record by a private link',
};
/** Names that are code, wherever they sit: a template is data only. */
const CODE_NAMES: ReadonlySet<string> = new Set(['hooks', 'actions', 'build.json', 'customer', 'staff', 'mobile', 'source', 'src', 'server', 'client']);

const RASTER_EXTENSIONS: Readonly<Record<string, string>> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const extensionOf = (path: string): string => (path.includes('.') ? (path.slice(path.lastIndexOf('.') + 1) ?? '').toLowerCase() : '');
const isRasterName = (path: string): boolean => RASTER_EXTENSIONS[extensionOf(path)] !== undefined;

// ── addresses, phone numbers and keys ───────────────────────────────────────

/** Domains kept for examples (RFC 2606, RFC 6761): `example.com`, `.org`, `.net` and theirs, or a `.test` or `.example` name. */
export function reservedDomain(domain: string): boolean {
  const name = domain.trim().toLowerCase().replace(/\.$/, '');
  const labels = name.split('.');
  const top = labels.at(-1) ?? '';
  if (top === 'test' || top === 'example') return labels.length >= 2 && labels.every((label) => label !== '');
  const base = labels.slice(-2).join('.');
  return ['example.com', 'example.org', 'example.net'].includes(base) && labels.every((label) => label !== '');
}

/** The e-mail addresses a text holds: a word with an `@` and a dotted domain after it (no regex to backtrack). */
export function addressesIn(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[\s<>()[\],;:"'`]+/u)) {
    const word = raw.replace(/^mailto:/iu, '').replace(/[.!?]+$/u, '');
    const at = word.indexOf('@');
    if (at <= 0 || at !== word.lastIndexOf('@')) continue;
    const domain = word.slice(at + 1);
    if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/iu.test(domain)) out.push(word);
  }
  return out;
}

/**
 * Whether a phone number is in a range kept for fiction, by its digits (a leading `+` read as the country code):
 *  - North America: `555-0100` to `555-0199`, in any area;
 *  - the United Kingdom (Ofcom's drama numbers): 07700 900xxx, 01632 960xxx, 020 7946 0xxx, 0113–0118, 0121, 0131,
 *    0141, 0151 and 0161 496 0xxx, 028 9018 0xxx, 029 2018 0xxx, 0808 157 0xxx, 0909 879 0xxx, 03069 990xxx;
 *  - Australia (fixed lines): 0[2378] 5550 xxxx and 0[2378] 7010 xxxx;
 *  - France: 01 99 00, 02 61 91, 03 53 01, 04 65 71, 05 36 49 and 06 39 98, then xx xx.
 */
export function fictionalPhone(number: string): boolean {
  const plus = number.trim().startsWith('+');
  const digits = number.replace(/\D/gu, '');
  const national = (country: string): string | null => {
    if (plus) return digits.startsWith(country) ? `0${digits.slice(country.length)}` : null;
    return digits.startsWith('0') ? digits : null;
  };
  // North America: +1, or ten digits (eleven with the leading 1), or the seven of a local number.
  const nanp = plus ? (digits.startsWith('1') ? digits.slice(1) : null) : digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (nanp !== null) {
    if (nanp.length === 10 && nanp.slice(3, 8) === '55501') return true;
    if (!plus && nanp.length === 7 && nanp.startsWith('55501')) return true;
  }
  const uk = national('44');
  if (uk !== null && uk.length === 11) {
    const ofcom = ['07700900', '01632960', '02079460', '01134960', '01144960', '01154960', '01164960', '01174960', '01184960', '01214960', '01314960', '01414960', '01514960', '01614960', '02890180', '02920180', '08081570', '09098790', '03069990'];
    if (ofcom.some((prefix) => uk.startsWith(prefix))) return true;
  }
  const au = national('61');
  if (au !== null && au.length === 10 && /^0[2378](?:5550|7010)/u.test(au)) return true;
  const fr = national('33');
  if (fr !== null && fr.length === 10 && ['019900', '026191', '035301', '046571', '053649', '063998'].some((prefix) => fr.startsWith(prefix))) return true;
  return false;
}

/** A value that is a phone number as a whole: digits with the marks numbers are written with, seven to fifteen of them. */
function wholePhone(value: string, column: string | null): boolean {
  const text = value.trim();
  const digits = text.replace(/\D/gu, '').length;
  if (digits < 7 || digits > 15) return false;
  if (column !== null && /phone|mobile|(?:^|[_-])(?:tel|fax|cell|whatsapp|sms)(?:[_-]|$)/iu.test(column)) return /^[+\d\s().\-/]+$/u.test(text);
  if (!/^\+?[\d(][\d\s().\-/]*\d$/u.test(text)) return false;
  // A date, a decimal, or a plain count is no number to call.
  if (/^\d{4}-\d{2}-\d{2}/u.test(text) || /^\d+[.,]\d{1,2}$/u.test(text)) return false;
  return text.startsWith('+') || text.startsWith('0') || text.startsWith('(') || /[\s.\-/)]/u.test(text);
}

/** The phone numbers written in a text (a `+`, a `0` or a bracket first). */
function phonesIn(text: string): string[] {
  return (text.match(/(?:\+\d|\(\d|(?<![\d.,:/-])0\d)[\d\s().\-/]{5,}\d/gu) ?? []).filter((found) => found.replace(/\D/gu, '').length >= 7);
}

/** The web addresses a text holds whose host is not one kept for examples. */
function urlsIn(text: string): string[] {
  const out: string[] = [];
  for (const found of text.match(/\bhttps?:\/\/[^\s"'<>]+|\bwww\.[^\s"'<>]+/giu) ?? []) {
    let host = '';
    try {
      host = new URL(found.startsWith('www.') ? `https://${found}` : found).hostname;
    } catch {
      host = '';
    }
    if (!reservedDomain(host)) out.push(found);
  }
  return out;
}

/** What a string holds that looks like a key: a provider's shape anywhere, or a random-looking token outside a web address's path. */
function secretIn(text: string): string | null {
  const shaped = providerSecret(text);
  if (shaped !== null) return shaped;
  // A picture's or a page's address names files by long ids on purpose: only what it hands over after `?` or `#` can be a key.
  // A template's own pictures are named by their spot and the first eight digits of their hash (`logo-white-b805d3fa.webp`): that ending is no key either.
  const plain = text.replace(/\bhttps?:\/\/[^\s?#"'<>]+/giu, ' ').replace(/-[0-9a-f]{8}\.(?:webp|avif|jpe?g|png|gif)\b/gu, ' ');
  return randomLooking(plain) === null ? null : 'a long random string, like a key';
}

// ── the review ──────────────────────────────────────────────────────────────

// Zero-width characters, bidi marks and overrides, line and paragraph separators, the soft hyphen (as skins).
const MARKS_RE = /[\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u206f\ufeff]/u;

// Where a long word of a site may break (`Oversigts\u00addage`): a soft hyphen inside a word shows as a hyphen or as nothing, so it hides
// and reorders nothing. It is taken out before a word is judged, so it can split no name and no address; anywhere else it stays a mark.
const WORD_BREAK_RE = /(?<=\p{L}{2})\u00ad(?=\p{L}{2})/gu;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const at = (file: string, ...parts: (string | number)[]): string => [file, ...parts.map(String)].join(' › ');

/** Every string of a parsed JSON value, with its path and the nearest property name that is no directive and no language of one. */
function stringLeaves(value: unknown, path: (string | number)[] = [], column: string | null = null, out: { path: (string | number)[]; column: string | null; text: string }[] = []): typeof out {
  if (typeof value === 'string') out.push({ path, column, text: value });
  else if (Array.isArray(value)) value.forEach((item, i) => stringLeaves(item, [...path, i], column, out));
  else if (isRecord(value)) {
    // A sample value in the adding person's language (`{"@t": {"en-US": "…"}}`) is still its column's.
    const languages = path.at(-1) === '@t';
    for (const [key, item] of Object.entries(value)) stringLeaves(item, [...path, key], key.startsWith('@') || languages ? column : key, out);
  }
  return out;
}

/** Review a template package. */
export async function reviewTemplate(pkg: TemplateFiles, options: TemplateReviewOptions): Promise<TemplateReview> {
  const { profile } = options;
  const catalog = profile === 'catalog';
  const findings: TemplateFinding[] = [];
  const add = (level: FindingLevel, code: string, where: string, words: string, extra: Partial<TemplateFinding> = {}) => findings.push({ level, code, where, words, ...extra });
  /** Must-fix for the catalog, should-fix for a person's own. */
  const strict: FindingLevel = catalog ? 'must-fix' : 'should-fix';
  /** Flagged for the reviewer: should-fix for the catalog, a note for a person's own. */
  const flag: FindingLevel = catalog ? 'should-fix' : 'note';
  const strings: ReviewString[] = [];

  // ── the package's own manifest ──
  const manifest = pkg.manifest;
  if (manifest === undefined) add('must-fix', 'manifest', 'manifest.json', 'is missing: a template package is an add-on with a template block');
  else {
    const valid = validateManifest(manifest, { template: true, allowThirdPartyPublishers: true, allowLocalPublisher: true });
    if (!valid.ok) for (const issue of valid.issues) add('must-fix', 'manifest', at('manifest.json', issue.path), issue.message);
  }
  const doc = isRecord(manifest) ? manifest : {};
  if (doc['license'] !== undefined && doc['license'] !== 'MIT') add(strict, 'license', 'manifest.json › license', `says ${JSON.stringify(doc['license'])}: a template is MIT (its pictures keep their own licences, its fonts their OFL)`);
  if (typeof doc['name'] === 'string') strings.push({ where: 'manifest.json › name', language: null, text: doc['name'] });
  const block = isRecord(doc['addOn']) && isRecord(doc['addOn']['template']) ? doc['addOn']['template'] : {};
  const publisher = isRecord(doc['publisher']) ? doc['publisher'] : {};

  // ── which files it carries ──
  let total = 0;
  const parts: ManifestPartFile[] = [];
  const seedFiles: string[] = [];
  const pictureFiles: string[] = [];
  const fontFiles: string[] = [];
  for (const [path, bytes] of pkg.files) {
    total += bytes.length;
    const segments = path.split('/');
    // Where an app keeps code and parts: at the top of its folder, or of its manifest's (a picture folder may be called anything).
    const top = segments[0] === TEMPLATE_APP ? segments.slice(1) : segments;
    const code = CODE_NAMES.has(top[0] ?? '') ? top[0] : undefined;
    if (code !== undefined) {
      add('must-fix', 'code', path, `is code (${code}): a template is data only, drawn and run by Adminium`);
      continue;
    }
    const refused = top.length === 1 ? REFUSED_PARTS[top[0] ?? ''] : undefined;
    if (refused !== undefined) {
      add('must-fix', 'refused-part', path, `is refused: ${refused}. Take it out`);
      continue;
    }
    if (path.startsWith(`${TEMPLATE_APP}/`)) {
      const inner = path.slice(TEMPLATE_APP.length + 1);
      const [dir, file, ...deeper] = inner.split('/');
      const allowed = ALLOWED_PARTS.has(inner) || ((PART_DIRS as readonly string[]).includes(dir ?? '') && file !== undefined && deeper.length === 0 && file.endsWith('.json'));
      if (allowed) parts.push({ path: inner, text: decode(bytes) });
      else add('must-fix', 'unknown-file', path, 'is not part of a template\'s app: its parts are app.json, tables/, pages/ and the files a site may hold');
      continue;
    }
    if (path.startsWith(`${TEMPLATE_SITE}/`)) {
      if (path === SITE_DOCUMENT) continue;
      if (segments.includes('.published')) add('must-fix', 'published-copy', path, 'is the site\'s published copy: a template carries its working copy, and a remix starts unpublished');
      else if (path.startsWith(`${FONTS}/`) && segments.length === 3 && (path.endsWith('.woff2') || path.endsWith('.txt'))) {
        if (path.endsWith('.woff2')) fontFiles.push(path);
      } else add('must-fix', 'unknown-file', path, 'is not part of a site: a site folder holds site.json and its fonts/ (woff2 faces and their licence texts)');
      continue;
    }
    if (path.startsWith(`${TEMPLATE_SEEDS}/`)) {
      if (path.endsWith('.json')) seedFiles.push(path);
      else if (isRasterName(path)) pictureFiles.push(path);
      else add('must-fix', 'not-raster', path, 'is a sample file a template doesn\'t carry: its sample pictures are PNG, JPEG, WebP or GIF, and nothing else (no SVG, no models)');
      continue;
    }
    if (path.startsWith(`${TEMPLATE_PICTURES}/`)) {
      if (path === SPOTS || path === CREDITS) continue;
      if (isRasterName(path)) pictureFiles.push(path);
      else add('must-fix', 'not-raster', path, 'is not a picture a template carries: PNG, JPEG, WebP or GIF only (no SVG, which can carry script)');
      continue;
    }
    add('must-fix', 'unknown-file', path, 'is not part of a template: it carries app/, site/, seeds/ and assets/pictures/ beside its manifest.json');
  }
  if (total + (manifest === undefined ? 0 : JSON.stringify(manifest).length) > TEMPLATE_MAX_BYTES) add('must-fix', 'too-large', 'package', `is ${mb(total)}; a template may be ${mb(TEMPLATE_MAX_BYTES)}`);

  // The block names the folders the package has.
  const has = (folder: string): boolean => [...pkg.files.keys()].some((path) => path.startsWith(`${folder}/`));
  for (const [field, folder] of [['seeds', TEMPLATE_SEEDS], ['pictures', TEMPLATE_PICTURES]] as const) {
    if (has(folder) !== (block[field] !== undefined)) add('must-fix', 'block', `manifest.json › addOn.template.${field}`, has(folder) ? `is missing: the package carries ${folder}/, so its block names it ("${field}": "${folder}")` : `names ${folder}/, which the package doesn't carry: leave it out`);
  }

  // ── the app ──
  let app: Record<string, unknown> | null = null;
  let unfit: ReadonlyMap<string, string> = new Map();
  if (!parts.some((part) => part.path === 'app.json')) add('must-fix', 'app-missing', `${TEMPLATE_APP}/app.json`, 'is missing: a template carries its app as parts, app.json first');
  else {
    const composed = composeManifest(parts);
    if (!composed.ok) for (const problem of composed.problems) add('must-fix', 'app-invalid', `${TEMPLATE_APP}/${problem.file}`, problem.message);
    else {
      app = composed.document;
      for (const issue of templateManifestIssues(app)) add('must-fix', 'not-allowed', at(`${TEMPLATE_APP}/${partOf(String(issue.path[0] ?? ''))}`, ...issue.path), issue.message);
      const valid = validateManifest(app, { allowThirdPartyPublishers: true, allowLocalPublisher: true, incoming: true });
      if (!valid.ok) for (const issue of valid.issues) add('must-fix', 'app-invalid', at(`${TEMPLATE_APP}/${partOf(issue.path.split('.')[0] ?? '')}`, issue.path), issue.message);
      const tables = isRecord(app['requiredSchema']) && Array.isArray(app['requiredSchema']['tables']) ? app['requiredSchema']['tables'] : [];
      if (tables.length === 0 || !Array.isArray(app['pages']) || app['pages'].length === 0) add('must-fix', 'app-empty', `${TEMPLATE_APP}/tables`, 'a site\'s app has at least one table and its staff page (where what the site takes in is read)');
      if (typeof app['name'] === 'string') strings.push({ where: `${TEMPLATE_APP}/app.json › name`, language: null, text: app['name'] });
      if (valid.ok) {
        // Its lists compile as the site door compiles them: one that does not would leave them all closed.
        for (const issue of siteAccessIssues(valid.manifest)) add('must-fix', 'access-closed', at(`${TEMPLATE_APP}/${partOf(String(issue.path[0] ?? ''))}`, ...issue.path), issue.message);
        unfit = siteFormsUnfit(valid.manifest);
        await requiredAddOns(app, options, add);
      }
    }
  }

  // ── the words and values the app carries ──
  for (const part of parts) {
    const file = `${TEMPLATE_APP}/${part.path}`;
    let parsed: unknown;
    try {
      parsed = JSON.parse(part.text) as unknown;
    } catch {
      continue; // composing said so
    }
    if (part.path === 'sample.json') sampleValues(file, parsed, add);
    else if (part.path === 'settings.json') {
      (Array.isArray(parsed) ? parsed : []).forEach((setting, i) => {
        if (!isRecord(setting)) return;
        for (const leaf of stringLeaves(setting['default'], [i, 'default'])) mustBeMadeUp(at(file, ...leaf.path), leaf.text, null, add, 'a setting\'s default');
      });
      wordValues(file, Array.isArray(parsed) ? parsed.map((setting) => (isRecord(setting) ? { ...setting, default: undefined } : setting)) : parsed, add, flag);
    } else wordValues(file, parsed, add, flag);
  }

  // ── sample rows ──
  for (const file of seedFiles) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(decode(pkg.files.get(file) ?? new Uint8Array())) as unknown;
    } catch (error) {
      add('must-fix', 'seeds-invalid', file, `is not readable JSON: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    sampleValues(file, parsed, add);
  }
  const sampleFile = isRecord(app?.['sampleData']) ? app['sampleData']['file'] : undefined;
  if (typeof sampleFile === 'string' && !pkg.files.has(sampleFile)) add('must-fix', 'seeds-missing', `${TEMPLATE_APP}/sample.json › sampleData.file`, `names ${sampleFile}, which the package doesn't carry`);

  // ── the site ──
  const site = reviewSite(pkg, app, unfit, add, strict, flag, strings);

  // ── fonts ──
  const fonts = await reviewFonts(pkg, site.document, fontFiles, options, add, strict);

  // ── pictures ──
  const pictures = reviewPictures(pkg, site.document, pictureFiles, add, strict, catalog);
  // The catalog's: a picture the author credits as their own (taken or made by them, never with AI: that is `made`)
  // waits on their word that they may share it under the template's licence.
  if (catalog) {
    const confirmed = new Set(options.confirmedOwn ?? []);
    for (const picture of pictures) {
      if (picture.licence === 'own' && !confirmed.has(picture.file)) add('should-fix', 'picture-own', picture.file, OWN_PICTURE_WORDS);
    }
  }

  // ── secrets, everywhere ──
  for (const [path, bytes] of [['manifest.json', new TextEncoder().encode(manifest === undefined ? '' : JSON.stringify(manifest))] as const, ...pkg.files]) {
    if (path.endsWith('.txt')) {
      decode(bytes).split('\n').forEach((line, i) => {
        const what = providerSecret(line);
        if (what !== null) add('must-fix', 'secret', `${path}:${String(i + 1)}`, `holds what looks like ${what}: a template carries no key or secret`);
      });
    } else if (path.endsWith('.json')) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(decode(bytes)) as unknown;
      } catch {
        continue;
      }
      for (const leaf of stringLeaves(parsed)) {
        const what = secretIn(leaf.text);
        if (what !== null) add('must-fix', 'secret', at(path, ...leaf.path), `holds what looks like ${what}: a template carries no key or secret`);
      }
    }
  }

  // ── names: no mark that hides words, and never Adminium's own ──
  for (const s of strings) {
    if (MARKS_RE.test(s.text)) add(strict, 'text-marks', s.where, 'holds an invisible character (a zero-width or direction mark) that can hide or reorder what a visitor reads');
    if (namesAdminium(s.text)) add(strict, 'text-adminium', s.where, `"${s.text}" reads as Adminium's own name: a template speaks for its site, never for Adminium`);
  }
  const publisherProblem = templatePublisherProblem(publisher);
  if (publisherProblem !== null) add('must-fix', 'text-adminium', 'manifest.json › publisher.name', publisherProblem);

  return {
    profile,
    verdict: findings.some((f) => f.level === 'must-fix') ? 'changes' : 'pass',
    findings: dedupe(findings),
    languages: site.languages,
    incomplete: site.incomplete,
    strings,
    fonts,
    pictures,
    app,
    site: site.document,
  };
}

type Add = (level: FindingLevel, code: string, where: string, words: string, extra?: Partial<TemplateFinding>) => void;

/** The part file a manifest field is written in. */
function partOf(field: string): string {
  for (const [file, fields] of Object.entries(MANIFEST_PART_FIELDS)) if (fields.includes(field)) return file.replace('<ref>', '…');
  return 'app.json';
}

/** In the catalog, every add-on the app requires is one Adminium publishes: a remix installs it on the person's yes. */
async function requiredAddOns(app: Record<string, unknown>, options: TemplateReviewOptions, add: Add): Promise<void> {
  if (options.profile !== 'catalog') return;
  const required = namedAddOns(app['addOns'] as Parameters<typeof namedAddOns>[0]).filter((need) => need.need === 'requires');
  for (const { key } of required) {
    const where = `${TEMPLATE_APP}/add-ons.json › requires › ${key}`;
    if (options.addOnPublisher === undefined) {
      add('should-fix', 'add-on-unchecked', where, 'wasn\'t looked up in the catalogue here (the catalog\'s check does): a catalog template requires only add-ons Adminium publishes');
      continue;
    }
    const by = await options.addOnPublisher(key);
    if (by === null) add('must-fix', 'add-on-unknown', where, 'is not in the add-ons catalogue: a catalog template requires only add-ons Adminium publishes');
    else if (by !== 'adminium') add('must-fix', 'add-on-publisher', where, `is published by "${by}": a catalog template requires only add-ons Adminium publishes`);
  }
}

/** A value a remix loads or sends: an address only on a domain kept for examples, a phone number only in a range kept for fiction. */
function mustBeMadeUp(where: string, text: string, column: string | null, add: Add, what: string): void {
  for (const address of addressesIn(text)) {
    const domain = address.slice(address.indexOf('@') + 1);
    if (!reservedDomain(domain)) add('must-fix', 'real-address', where, `${what} holds "${address}": a template's addresses are made up, on example.com, example.org, example.net, or a .test or .example name`);
  }
  const phones = wholePhone(text, column) ? [text.trim()] : phonesIn(text);
  for (const phone of phones) {
    if (!fictionalPhone(phone)) add('must-fix', 'real-phone', where, `${what} holds "${phone}": a template's phone numbers are made up, in a range kept for fiction (such as 555-0100 to 555-0199, or 07700 900000 to 900999)`);
  }
}

/** Sample rows (a sample file, the app's sample.json): every value made up; web addresses flagged. */
function sampleValues(file: string, parsed: unknown, add: Add): void {
  for (const leaf of stringLeaves(parsed)) {
    // A sample file's own fields (its format, its asset files and their hashes) are no values.
    if (leaf.path.at(-1) === 'sha256' || (leaf.path.length === 1 && leaf.path[0] === 'format')) continue;
    mustBeMadeUp(at(file, ...leaf.path), leaf.text, leaf.column, add, 'a sample value');
    for (const url of urlsIn(leaf.text)) add('note', 'text-url', at(file, ...leaf.path), `a sample value names "${url}": check it sends a visitor nowhere real`);
  }
}

/** Words of the app or the site: addresses, phone numbers and web addresses flagged for the reviewer. */
function wordValues(file: string, parsed: unknown, add: Add, level: FindingLevel): void {
  for (const leaf of stringLeaves(parsed)) {
    const where = at(file, ...leaf.path);
    for (const address of addressesIn(leaf.text)) if (!reservedDomain(address.slice(address.indexOf('@') + 1))) add(level, 'text-address', where, `"${address}" is an e-mail address: a template's words fit any site, so it is made up (on example.com or a .test name), or left out`);
    for (const phone of phonesIn(leaf.text)) if (!fictionalPhone(phone)) add(level, 'text-phone', where, `"${phone}" looks like a phone number: a template's are made up, in a range kept for fiction`);
    for (const url of urlsIn(leaf.text)) add(level, 'text-url', where, `"${url}" is a web address: check it sends a visitor nowhere they shouldn't go`);
  }
}

/** The site: it reads, every entry it names is the app's, its languages, its words. */
function reviewSite(pkg: TemplateFiles, app: Record<string, unknown> | null, unfit: ReadonlyMap<string, string>, add: Add, strict: FindingLevel, flag: FindingLevel, strings: ReviewString[]): { document: SiteDocument | null; languages: string[]; incomplete: { language: string; missing: string[] }[] } {
  const none = { document: null, languages: [], incomplete: [] };
  const bytes = pkg.files.get(SITE_DOCUMENT);
  if (bytes === undefined) {
    add('must-fix', 'site-missing', SITE_DOCUMENT, 'is missing: a template is a site, and its site is site/site.json');
    return none;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(decode(bytes)) as unknown;
  } catch (error) {
    add('must-fix', 'site-invalid', SITE_DOCUMENT, `is not readable JSON: ${error instanceof Error ? error.message : String(error)}`);
    return none;
  }
  const parsed = parseSite(raw, { profile: 'site', mode: 'write' });
  if (!parsed.ok) {
    for (const problem of parsed.problems) add('must-fix', 'site-invalid', at(SITE_DOCUMENT, problem.path), problem.message);
    return none;
  }
  const document = parsed.document;

  // Every data element reads through one of the app's site entries, every form writes through one of its forms entries.
  const entries = (key: string): Set<string> => new Set((Array.isArray(app?.['publicAccess']) ? app['publicAccess'] : []).filter((e): e is Record<string, unknown> => isRecord(e) && e['key'] === key).map((e) => String(e['table'])));
  const reads = entries('site');
  const writes = entries('forms');
  for (const { node } of nodesOf(document)) {
    const named = (node as { entry?: unknown }).entry;
    // A form, or a booking request, through an entry the site door opens no form for: every visitor's would be refused.
    const into = node.kind === 'part' && node.part === 'booking-request' ? node.settings['entry'] : node.kind === 'form' ? named : undefined;
    const why = typeof into === 'string' ? unfit.get(into) : undefined;
    if (why !== undefined) add('must-fix', 'access-closed', at(SITE_DOCUMENT, node.id), `writes through "${String(into)}", whose forms entry opens no site form: ${why}`);
    if (typeof named !== 'string') continue;
    const form = node.kind === 'form';
    if (!(form ? writes : reads).has(named)) {
      add(strict, 'entry-missing', at(SITE_DOCUMENT, node.id), `${form ? 'writes through' : 'reads'} "${named}", which is none of the app's ${form ? 'forms' : 'site'} entries: it would show nothing`);
    }
  }

  // Languages: one counts only when it has every word.
  const languages = completeLanguages(document);
  const incomplete = document.languages
    .filter((language) => !languages.includes(language))
    .map((language) => ({ language, missing: missingWords(document, language) }));
  for (const { language, missing } of incomplete) {
    add('should-fix', 'language-incomplete', at(SITE_DOCUMENT, 'words', language), `misses ${String(missing.length)} words (${missing.slice(0, 6).join(', ')}${missing.length > 6 ? '…' : ''}); it isn't one of the site's languages until it has them all`);
  }

  // Its words, for the reviewer, and what they hold.
  for (const [language, set] of Object.entries(document.words)) {
    for (const [key, word] of Object.entries(set)) strings.push({ where: at(SITE_DOCUMENT, 'words', language, key), language, text: plainText(word).replace(WORD_BREAK_RE, '') });
  }
  wordValues(SITE_DOCUMENT, raw, add, flag);
  return { document, languages, incomplete };
}

/** The site's faces: named and listed as the site door serves them, OFL, from upstream unchanged (as skins'). */
async function reviewFonts(pkg: TemplateFiles, document: SiteDocument | null, files: readonly string[], options: TemplateReviewOptions, add: Add, strict: FindingLevel): Promise<ReviewFont[]> {
  const catalog = options.profile === 'catalog';
  const sourcesFile = pkg.files.get(`${FONTS}/SOURCES.txt`);
  const sources = sourcesFile === undefined ? new Map<string, string>() : parseSources(decode(sourcesFile));
  const sourceOf = (file: string): string | null => {
    const name = file.slice(FONTS.length + 1);
    return sources.get(name) ?? sources.get(`${SITE_FONTS_FOLDER}/${name}`) ?? sources.get(file) ?? null;
  };
  const oflBeside = [...pkg.files].some(([path, bytes]) => path.startsWith(`${FONTS}/`) && path.endsWith('.txt') && isOflText(decode(bytes)));
  const faces = document?.theme?.fonts.faces ?? [];
  const wanted = new Map<string, string>();
  for (const face of faces) {
    for (const weight of face.weights) {
      wanted.set(`${FONTS}/${fontFileOf(face.family, weight, false)}`, face.family);
      if (face.italic === true) wanted.set(`${FONTS}/${fontFileOf(face.family, weight, true)}`, face.family);
    }
  }
  for (const [file, family] of wanted) {
    if (!files.includes(file)) add(strict, 'font-missing', file, `is missing: the theme lists ${family} in this weight, and a visitor's browser falls back without it`);
  }
  const fonts: ReviewFont[] = [];
  for (const file of [...files].sort()) {
    const bytes = pkg.files.get(file) ?? new Uint8Array();
    const source = sourceOf(file);
    const entry: ReviewFont = { file, bytes: bytes.length, sha256: sha256(bytes), family: null, ofl: false, source, upstream: null };
    fonts.push(entry);
    if (!wanted.has(file)) add(strict, 'font-unused', file, 'is no face the theme lists, by the name the site serves it under (<family>-<weight>[-italic].woff2): no visitor gets it');
    if (bytes.length > SITE_FONT_MAX_BYTES) add('must-fix', 'font-too-large', file, `is ${mb(bytes.length)}; a site's face may be ${mb(SITE_FONT_MAX_BYTES)}`);
    let report;
    try {
      report = readFontFile(bytes);
    } catch (error) {
      add('must-fix', 'font-unreadable', file, `can't be read as a font: ${error instanceof FontFileError ? error.message : 'it is damaged'}`);
      continue;
    }
    entry.family = report.family;
    entry.ofl = report.ofl;
    const family = wanted.get(file);
    const named = new Set([...report.families, ...(report.typographic === null ? [] : [report.typographic])].map(fontSlug));
    if (family !== undefined && !named.has(fontSlug(family))) add(strict, 'font-family', file, `is listed as ${family} but the file calls itself ${report.families.map((f) => `"${f}"`).join(' / ') || 'nothing'}`);
    if (!report.ofl) add(strict, 'font-not-ofl', file, 'doesn\'t say it is under the SIL Open Font License (its name table\'s licence fields); a template brings OFL fonts only');
    if (report.pictureTables.length > 0) add(strict, 'font-picture', file, `is a colour or bitmap font (${report.pictureTables.map((t) => t.trim()).join(', ')}): a picture by another door`);
    if (report.symbolOnly) add(strict, 'font-symbol', file, 'is a symbol or icon font: it maps no letters a visitor reads');
    if (!oflBeside) add(strict, 'font-ofl-text', file, `has no OFL text beside it: put the font's own OFL.txt in ${FONTS}/ (it comes with the font)`);
    if (source === null) add(catalog ? 'must-fix' : 'note', 'font-source', file, `isn't named in ${FONTS}/SOURCES.txt: add a line "<file> <https address of the upstream file>"`);
    else if (!source.startsWith('https://')) add(catalog ? 'must-fix' : 'note', 'font-source', `${FONTS}/SOURCES.txt`, `gives "${source}" for ${file}: an upstream address is https`);
    else if (catalog) {
      const cleared = (options.clearedFonts ?? []).includes(file);
      if (options.fetchUpstream === undefined) {
        add('should-fix', 'font-upstream-unchecked', file, 'wasn\'t compared with its upstream file here (the catalog\'s check does)');
        continue;
      }
      let upstream: Uint8Array | null = null;
      try {
        upstream = await options.fetchUpstream(source);
      } catch {
        upstream = null;
      }
      const same = upstream !== null && sha256(upstream) === entry.sha256;
      entry.upstream = upstream === null ? null : same;
      if (!same) {
        const why = upstream === null ? `couldn't be fetched from ${source}` : `differs from the file at ${source}`;
        add(cleared ? 'note' : 'must-fix', 'font-upstream', file, `${why}: a catalog template carries the upstream OFL file unchanged${cleared ? ' (cleared by a reviewer)' : ''}`, cleared ? {} : { clearable: true });
      }
    }
  }
  return fonts;
}

/** The pictures: raster, small enough, credited under a named licence, described, and clean of what a camera wrote. */
function reviewPictures(pkg: TemplateFiles, document: SiteDocument | null, files: readonly string[], add: Add, strict: FindingLevel, catalog: boolean): ReviewPicture[] {
  // The credits, by file.
  let credits = new Map<string, { licence: LicenceCode | undefined; creator: string }>();
  const creditsBytes = pkg.files.get(CREDITS);
  if (creditsBytes !== undefined) {
    try {
      credits = new Map(creditsFromJson(JSON.parse(decode(creditsBytes)) as unknown).map((line) => [line.file, { licence: line.licenceCode, creator: line.creator }]));
    } catch {
      add('must-fix', 'credits-invalid', CREDITS, 'is not readable JSON: it lists each picture\'s file, maker and licence');
    }
  }

  const pictures: ReviewPicture[] = [];
  let all = 0;
  for (const file of [...files].sort()) {
    const bytes = Buffer.from(pkg.files.get(file) ?? new Uint8Array());
    all += bytes.length;
    const type = imageTypeOf(bytes);
    const credit = credits.get(file);
    const licence = credit?.licence !== undefined && (TEMPLATE_LICENCES as readonly string[]).includes(credit.licence) ? credit.licence : null;
    const entry: ReviewPicture = { file, bytes: bytes.length, type, licence, metadata: false };
    pictures.push(entry);
    if (bytes.length > TEMPLATE_PICTURE_MAX_BYTES) add('must-fix', 'picture-too-large', file, `is ${mb(bytes.length)}; a template's picture may be ${mb(TEMPLATE_PICTURE_MAX_BYTES)}`);
    if (type === null || type !== RASTER_EXTENSIONS[extensionOf(file)]) {
      add('must-fix', 'picture-type', file, type === null ? 'is not a PNG, JPEG, WebP or GIF by its bytes, whatever its name says' : `is a ${type.slice(6).toUpperCase()} by its bytes: name it so`);
    } else {
      try {
        const cleaned = cleanPicture(bytes, type);
        entry.metadata = !cleaned.bytes.equals(bytes);
      } catch (error) {
        add('must-fix', 'picture-unreadable', file, `can't be shown to a visitor: ${error instanceof PictureRefused ? error.message : 'it is damaged'}`);
      }
      if (entry.metadata) {
        add(catalog ? 'must-fix' : 'note', 'picture-metadata', file, 'carries what a camera wrote beside it (where and with what it was taken): pack it with Adminium, which takes that out');
      }
    }
    if (credit === undefined) add('must-fix', 'picture-licence', file, `isn't credited: add a line for it to ${CREDITS} with who made it and its licence`);
    else if (credit.licence === 'template') add('must-fix', 'picture-licence', file, 'came with an HTML site, so its rights are unknown: a template carries pictures under a licence it names (choose another picture, or one of your own)');
    else if (licence === null) add('must-fix', 'picture-licence', file, `names no licence a template takes (${TEMPLATE_LICENCES.join(', ')}) in ${CREDITS}`);
    else if ((licence === 'by' || licence === 'by-sa') && credit.creator === '') add(strict, 'picture-credit', file, 'is under a licence that asks for its maker\'s name, and its credit names no one');
  }
  if (all > TEMPLATE_PICTURES_MAX_BYTES) add('must-fix', 'pictures-too-large', 'pictures', `are ${mb(all)} in all; a template's pictures may be ${mb(TEMPLATE_PICTURES_MAX_BYTES)}`);

  // The spots: each a file the package carries, described.
  const spotsBytes = pkg.files.get(SPOTS);
  const spotIds = new Set<string>();
  if (spotsBytes !== undefined) {
    const { spots, problems } = parseSpots(decode(spotsBytes));
    for (const problem of problems) add('must-fix', 'spots', SPOTS, problem);
    for (const spot of spots) {
      spotIds.add(spot.id);
      const where = at(SPOTS, spot.id);
      if (spot.file === null) continue;
      if (spot.file.startsWith('https:')) add(strict, 'picture-address', where, 'shows a picture from Unsplash\'s address: a site draws only its own files, so a template carries the picture itself');
      else if (!files.includes(`${TEMPLATE_PICTURES}/${spot.file}`)) add(strict, 'picture-missing', where, `shows ${spot.file}, which the package doesn't carry`);
      if (spot.alt.trim() === '' && !spot.decorative) add(strict, 'picture-alt', where, 'says nothing of what it shows: write its alt text, or mark it decorative');
    }
  }
  if (document !== null) {
    for (const picture of picturesOf(document)) {
      if (!spotIds.has(picture.src)) add(strict, 'picture-spot', at(SITE_DOCUMENT, picture.src), `shows the picture spot "${picture.src}", which ${SPOTS} doesn't have`);
    }
  }
  return pictures;
}

function dedupe(findings: TemplateFinding[]): TemplateFinding[] {
  const seen = new Set<string>();
  return findings.filter((f) => {
    const key = `${f.level}|${f.code}|${f.where}|${f.words}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mb(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${String(Math.ceil(bytes / 1024))} KB`;
}
