// SPDX-License-Identifier: MIT
/**
 * ONE REVIEW OF A SKIN PACKAGE, FOR EVERY DOOR.
 *
 * `reviewSkin(contract, pkg, { profile })` is what the Designer, `adminium
 * skin check`, the catalog's form, its review CI and its reviewer all run, so
 * an author sees at home what the reviewer will see. It reads the package's
 * data and files in Node; what only a drawn page can tell (a host covered,
 * words that don't show) is `reviewRendered` in `./testing/dom`.
 *
 * Two profiles:
 *  - `private`: a shop's own skin. The format's own rules, plus what a font
 *    file or a string really holds, as advice.
 *  - `catalog`: a skin offered to every Adminium shop. No pictures and no
 *    pages; fonts are the upstream OFL files `SOURCES.txt` names, 600 KB in
 *    all; only complete languages count; every string is listed for review;
 *    every CSS drop is a must-fix.
 *
 * Every finding says how much it matters, where it is, and in plain words
 * what to do. A `fix` names a repair that needs no judgement (`fixSkin`
 * applies them and reviews again); a fix never adds a licence.
 */
import { createHash } from 'node:crypto';
import { filterInBrowser, type BrowserName } from './browser-filter.js';
import { reservedFamilies, type SkinContract } from './contract.js';
import { FontFileError, isOflText, readFontFile, type FontFileReport } from './font-file.js';
import { familyKey } from './tokens.js';
import { assetType, parseTemplate, sizeCap, SIZE_CAPS, validateSkin } from './validate.js';

export type ReviewProfile = 'private' | 'catalog';
export type FindingLevel = 'must-fix' | 'should-fix' | 'note';

/** A repair that needs no judgement. */
export type ReviewFix =
  | { kind: 'set-default-language'; language: string }
  | { kind: 'replace-picture-block'; slot: string; path: (string | number)[] }
  | { kind: 'drop-file'; file: string }
  | { kind: 'drop-pages' }
  | { kind: 'strip-marks'; target: TextTarget };

/** Where a string of the skin's own sits, so a fix can reach it. */
export type TextTarget = { kind: 'name' } | { kind: 'word'; language: string; key: string };

export interface ReviewFinding {
  level: FindingLevel;
  /** A stable code (`font-not-ofl`, `picture`, `text-url`…). */
  code: string;
  /** `skin.json › home.hero › c.1`, a file path, or `package`. */
  where: string;
  /** What is wrong and what to do, in plain words. */
  words: string;
  fix?: ReviewFix;
  /** A reviewer may clear it by hand (a font whose upstream couldn't be matched). */
  clearable?: boolean;
}

export interface ReviewFont {
  file: string;
  bytes: number;
  sha256: string;
  family: string | null;
  ofl: boolean;
  source: string | null;
  /** True when compared with its upstream file and equal; false when different; null when not compared. */
  upstream: boolean | null;
}

export interface ReviewString {
  where: string;
  /** The language, for a word; null for the name and the blocks' own text. */
  language: string | null;
  text: string;
}

export interface SkinReview {
  profile: ReviewProfile;
  /** `pass` when nothing must be fixed. */
  verdict: 'pass' | 'changes';
  findings: ReviewFinding[];
  /** The languages that hold every word, in the order the skin gives them. */
  languages: string[];
  /** Languages that miss words (not counted as the skin's). */
  incomplete: { language: string; missing: string[] }[];
  strings: ReviewString[];
  fonts: ReviewFont[];
  /** Whether the CSS was read in a browser, and which. */
  cssCheckedIn: BrowserName[];
}

export interface SkinFiles {
  /** `skin.json`, parsed. */
  skin: unknown;
  /** Every other file of the package by its path (not `skin.json`; `manifest.json` goes in `manifest`). */
  files: ReadonlyMap<string, Uint8Array>;
  /** `manifest.json`, parsed, when the package has one. */
  manifest?: unknown;
}

export interface ReviewOptions {
  profile: ReviewProfile;
  /** Read every sheet through the CSS filter in these browsers (Playwright). None: the CSS is not checked here. */
  browsers?: readonly BrowserName[];
  /** Fetch a font's upstream file by the address `SOURCES.txt` gives; with none, upstream is not compared. */
  fetchUpstream?: (url: string) => Promise<Uint8Array>;
  /** The package was accepted into the catalog: its key may no longer be a `local-` one. */
  accepted?: boolean;
  /** Fonts a reviewer cleared by hand (file paths): their upstream finding is kept as a note. */
  clearedFonts?: readonly string[];
}

/** The catalog's limit on font bytes in all. */
export const CATALOG_FONT_BYTES = 600 * 1024;
/** The catalog's limit on blocks that only decorate (an empty box, a picture of the package). */
export const CATALOG_DECORATION_BLOCKS = 40;

// Zero-width characters, bidi marks and overrides, line and paragraph separators, the soft hyphen.
const MARK_RANGES: readonly [number, number][] = [[0xad, 0xad], [0x61c, 0x61c], [0x180e, 0x180e], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x2064], [0x2066, 0x206f], [0xfeff, 0xfeff]];
const MARKS_RE = new RegExp(`[${MARK_RANGES.map(([a, b]) => `${String.fromCodePoint(a)}-${String.fromCodePoint(b)}`).join('')}]`, 'gu');
const URL_RE = /\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]{2,}\.(?:com|net|org|io|dev|app|shop|store|co|de|uk|fr|nl|es|it|eu|info|biz)\b/iu;
/** Whether a text holds an e-mail address: a word with an `@` and a dotted domain after it (no regex to backtrack). */
function holdsEmail(text: string): boolean {
  return text.split(/\s/u).some((word) => {
    const at = word.indexOf('@');
    if (at <= 0) return false;
    const domain = word.slice(at + 1);
    const dot = domain.lastIndexOf('.');
    let end = domain.length;
    while (end > dot + 1 && !/[a-z]/iu.test(domain[end - 1] ?? '')) end--;
    return dot > 0 && /^[a-z]{2,}$/iu.test(domain.slice(dot + 1, end));
  });
}
const PHONE_RE = /\+?\d[\d\s().\-/]{6,}\d/u;
const CURRENCY_RE = /[$€£¥₹₺₽₪₩฿]|\b(?:USD|EUR|GBP|CHF|AED|SAR|JPY|CAD|AUD)\b|\d[.,]\d{2}\b/u;
const PERCENT_RE = /\d\s?[%٪]|[%٪]\s?\d/u;

/** Lookalikes folded before "adminium" is looked for. */
const CONFUSABLES: Readonly<Record<string, string>> = {
  '0': 'o', '1': 'i', l: 'i', '!': 'i', '|': 'i', '4': 'a', '@': 'a', '3': 'e',
  а: 'a', е: 'e', о: 'o', і: 'i', ı: 'i', ӏ: 'i', м: 'm', п: 'n', и: 'n', ս: 'u', υ: 'u', μ: 'u', ν: 'v', ԁ: 'd', ɑ: 'a', α: 'a', ι: 'i',
};

/** The text folded to a skeleton: compatibility forms, case, accents, lookalikes, then letters only. */
export function skeleton(text: string): string {
  const folded = text.normalize('NFKC').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  let out = '';
  for (const ch of folded.replace(MARKS_RE, '')) out += CONFUSABLES[ch] ?? ch;
  return out.replace(/rn/g, 'm').replace(/[^a-z]/g, '');
}

/** Whether a text could pass for Adminium's own name. */
export function namesAdminium(text: string): boolean {
  return skeleton(text).replace(/i+/g, 'i').includes('adminium'.replace(/i+/g, 'i'));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const at = (...parts: (string | number)[]): string => ['skin.json', ...parts.map(String)].join(' › ');

/** The literal text of a template, each hole a space (what the checks read). */
function literal(template: string): string {
  const pieces = parseTemplate(template);
  if (typeof pieces === 'string') return template;
  return pieces.map((p) => ('hole' in p ? ' ' : p.text)).join('');
}

interface BlockVisit {
  slot: string;
  path: (string | number)[];
  block: Record<string, unknown>;
}

/** Every block of every slot, with its path. */
function blocksOf(slots: unknown): BlockVisit[] {
  const out: BlockVisit[] = [];
  if (!isRecord(slots)) return out;
  const visit = (slot: string, b: unknown, path: (string | number)[], depth: number) => {
    if (!isRecord(b) || depth > 32) return;
    out.push({ slot, path, block: b });
    if (Array.isArray(b['c'])) b['c'].forEach((child, i) => visit(slot, child, [...path, `c.${String(i)}`], depth + 1));
    if (isRecord(b['item'])) visit(slot, b['item'], [...path, 'item'], depth + 1);
  };
  for (const [slot, tree] of Object.entries(slots)) visit(slot, tree, [], 0);
  return out;
}

/** Every `asset:` string anywhere in a value, with its path (`c.1` for a child, as the format's own problems say). */
function assetStrings(value: unknown, path: (string | number)[] = []): (string | number)[][] {
  if (typeof value === 'string') return value.trim().startsWith('asset:') ? [path] : [];
  if (Array.isArray(value)) {
    const last = path.at(-1);
    const head = path.slice(0, -1);
    return value.flatMap((v, i) => assetStrings(v, last === 'c' || last === 'parts' ? [...head, `${String(last)}.${String(i)}`] : [...path, i]));
  }
  if (isRecord(value)) return Object.entries(value).flatMap(([k, v]) => assetStrings(v, [...path, k]));
  return [];
}

/** `SOURCES.txt`: `fonts/<file>.woff2 <https address>` per line; `#` starts a comment. */
export function parseSources(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of text.split(/\r?\n/u)) {
    // A comment starts a line or follows a space: a `#` inside a URL (`<tarball>#package/files/x.woff2`, the form
    // `use_font` and `skin new` write) is part of it.
    const hash = raw.search(/(?:^|\s)#/u);
    const line = (hash === -1 ? raw : raw.slice(0, hash)).trim();
    if (line === '') continue;
    const [file, url] = line.split(/\s+/u);
    if (file !== undefined && url !== undefined) out.set(file, url);
  }
  return out;
}

const ENGLISH_RE = /^en(?:-[A-Z]{2})?$/u;

/** Review a skin package against an app's contract. */
export async function reviewSkin(contract: SkinContract, pkg: SkinFiles, options: ReviewOptions): Promise<SkinReview> {
  const { profile } = options;
  const catalog = profile === 'catalog';
  const findings: ReviewFinding[] = [];
  const add = (level: FindingLevel, code: string, where: string, words: string, extra: Partial<ReviewFinding> = {}) => findings.push({ level, code, where, words, ...extra });
  /** Must-fix for the catalog, should-fix for a shop's own. */
  const strict: FindingLevel = catalog ? 'must-fix' : 'should-fix';
  const skin = pkg.skin;
  const paths = [...pkg.files.keys()];

  // The format itself: what the engine and the browser would refuse.
  const valid = validateSkin(skin, contract, { files: paths });
  for (const p of valid.problems) add('must-fix', 'invalid', p.path, p.message);
  const doc = isRecord(skin) ? skin : {};

  // Sizes.
  let total = 0;
  let cssTotal = 0;
  for (const [file, bytes] of pkg.files) {
    total += bytes.length;
    if (file.endsWith('.css')) cssTotal += bytes.length;
    if (assetType(file) !== null && bytes.length > sizeCap(file)) add('must-fix', 'too-large', file, `is ${kb(bytes.length)}; a file like it may be ${kb(sizeCap(file))}`);
  }
  if (pkg.files.size + 1 > SIZE_CAPS.files) add('must-fix', 'too-many-files', 'package', `has ${String(pkg.files.size + 1)} files; a skin may have ${String(SIZE_CAPS.files)}`);
  if (total > SIZE_CAPS.total) add('must-fix', 'too-large', 'package', `is ${kb(total)}; a skin may be ${kb(SIZE_CAPS.total)}`);
  if (cssTotal > SIZE_CAPS.cssTotal) add('must-fix', 'too-large', 'css', `the CSS is ${kb(cssTotal)} in all; a skin may have ${kb(SIZE_CAPS.cssTotal)}`);

  // The manifest: the licence, and the key once accepted.
  if (isRecord(pkg.manifest)) {
    const license = pkg.manifest['license'];
    if (license !== 'MIT') add(strict, 'license', 'manifest.json › license', `says ${JSON.stringify(license ?? null)}: a catalog skin is MIT (the fonts keep their OFL)`);
    const key = pkg.manifest['key'];
    if (options.accepted === true && typeof key === 'string' && key.startsWith('local-')) add('must-fix', 'local-key', 'manifest.json › key', `"${key}" is a key for one server; an accepted skin takes its catalog key`);
  }

  // Pictures and pages: a catalog skin carries neither.
  const blocks = blocksOf(doc['slots']);
  if (catalog) {
    if (doc['pages'] !== undefined) add('must-fix', 'pages', at('pages'), 'a catalog skin carries no pages: a page is a shop\'s content, not its look (shops have Landing pages)', { fix: { kind: 'drop-pages' } });
    const replaced = new Set<string>();
    for (const v of blocks) {
      const src = v.block['src'];
      if (v.block['t'] === 'image' && typeof src === 'string' && src.trim().startsWith('asset:')) {
        replaced.add([v.slot, ...v.path].join('/'));
        add('must-fix', 'picture', at(v.slot, ...v.path), `draws the package's picture "${src.trim().slice(6)}": a catalog skin brings no pictures; draw a pattern in CSS instead`, { fix: { kind: 'replace-picture-block', slot: v.slot, path: v.path } });
      }
    }
    for (const path of assetStrings(doc)) {
      const [first, ...rest] = path;
      if (first === 'pages') continue;
      const where = first === 'slots' ? rest : path;
      if (first === 'slots' && path.at(-1) === 'src' && replaced.has(rest.slice(0, -1).join('/'))) continue;
      add('must-fix', 'picture', at(...where), 'names a picture of the package: a catalog skin brings none');
    }
    for (const file of paths) {
      if (assetType(file)?.startsWith('image/') === true) add('must-fix', 'picture', file, 'is a picture: a catalog skin brings none (a slot may still show the shop\'s own pictures)', { fix: { kind: 'drop-file', file } });
    }
    const decoration = blocks.filter((v) => {
      const t = v.block['t'];
      const box = (t === 'stack' || t === 'row' || t === 'grid') && v.block['each'] === undefined && (!Array.isArray(v.block['c']) || v.block['c'].length === 0);
      return box || (t === 'image' && v.block['decorative'] === true);
    }).length;
    if (decoration > CATALOG_DECORATION_BLOCKS) add('must-fix', 'decoration', at('slots'), `has ${String(decoration)} blocks that only decorate; a catalog skin may have ${String(CATALOG_DECORATION_BLOCKS)} (draw patterns in CSS)`);
  }

  // Words: which languages are complete, empty strings, the default.
  const languages: string[] = [];
  const incomplete: { language: string; missing: string[] }[] = [];
  const strings: ReviewString[] = [];
  const words = isRecord(doc['words']) ? doc['words'] : null;
  if (words !== null) {
    const keys = new Set<string>();
    for (const entries of Object.values(words)) if (isRecord(entries)) for (const key of Object.keys(entries)) keys.add(key);
    for (const [language, entries] of Object.entries(words)) {
      if (!isRecord(entries)) continue;
      const missing = [...keys].filter((k) => typeof entries[k] !== 'string');
      for (const [key, value] of Object.entries(entries)) {
        if (typeof value !== 'string') continue;
        strings.push({ where: at('words', language, key), language, text: value });
        if (value.trim() === '') add(strict, 'word-empty', at('words', language, key), 'is empty: an empty word wins over the skin\'s English, so the shopper sees nothing. Write it, or leave the key out');
      }
      const empty = Object.values(entries).some((v) => typeof v === 'string' && v.trim() === '');
      if (missing.length === 0 && !empty) languages.push(language);
      else if (missing.length > 0) {
        incomplete.push({ language, missing });
        add('should-fix', 'language-incomplete', at('words', language), `misses ${String(missing.length)} of ${String(keys.size)} words (${missing.slice(0, 6).join(', ')}${missing.length > 6 ? '…' : ''}); it isn't listed as one of the skin's languages until it has them all`);
      }
    }
    const english = languages.includes('en') ? 'en' : languages.find((l) => ENGLISH_RE.test(l));
    const current = doc['defaultLanguage'];
    if (catalog && english !== undefined && current !== english) {
      add('must-fix', 'default-language', at('defaultLanguage'), `is ${JSON.stringify(current ?? null)}; a catalog skin falls back to its complete English, "${english}"`, { fix: { kind: 'set-default-language', language: english } });
    }
  }

  // The skin's own text: the name, the words, the blocks' literal text.
  if (typeof doc['name'] === 'string') strings.unshift({ where: at('name'), language: null, text: doc['name'] });
  for (const v of blocks) {
    for (const key of ['text', 'alt', 'label'] as const) {
      const value = v.block[key];
      if (typeof value === 'string') strings.push({ where: at(v.slot, ...v.path, key), language: null, text: value });
    }
    if (Array.isArray(v.block['parts'])) {
      v.block['parts'].forEach((part, i) => {
        if (isRecord(part) && typeof part['text'] === 'string') strings.push({ where: at(v.slot, ...v.path, `parts.${String(i)}`), language: null, text: part['text'] });
      });
    }
  }
  for (const s of strings) {
    const plain = s.language === null && s.where !== at('name') ? literal(s.text) : s.text;
    const target: TextTarget | null = s.where === at('name') ? { kind: 'name' } : s.language !== null ? { kind: 'word', language: s.language, key: s.where.split(' › ').at(-1) ?? '' } : null;
    if (new RegExp(MARKS_RE.source, 'u').test(plain)) {
      add(strict, 'text-marks', s.where, 'holds an invisible character (a zero-width or direction mark) that can hide or reorder what a shopper reads', target === null ? {} : { fix: { kind: 'strip-marks', target } });
    }
    if (namesAdminium(plain)) add(strict, 'text-adminium', s.where, `"${s.text}" reads as Adminium's own name: a skin speaks for the shop, never for Adminium`);
    if (plain.normalize('NFKC') !== plain) add('note', 'text-compatibility', s.where, 'uses compatibility characters (full-width letters, ligatures); plain ones read the same everywhere');
    if (URL_RE.test(plain) || holdsEmail(plain)) add(catalog ? 'should-fix' : 'note', 'text-address', s.where, `"${s.text}" holds an address: a catalog skin's words fit any shop, and send no one anywhere`);
    if (PHONE_RE.test(plain)) add(catalog ? 'should-fix' : 'note', 'text-phone', s.where, `"${s.text}" holds what looks like a phone number`);
    if (CURRENCY_RE.test(plain) || PERCENT_RE.test(plain)) add(catalog ? 'should-fix' : 'note', 'text-promise', s.where, `"${s.text}" names a price or a share: a skin's words never promise what a shop must keep`);
  }

  // Fonts: what each file really is, its licence, its source.
  const reserved = reservedFamilies(contract);
  const sourcesFile = pkg.files.get('SOURCES.txt') ?? pkg.files.get('fonts/SOURCES.txt');
  const sources = sourcesFile === undefined ? new Map<string, string>() : parseSources(new TextDecoder().decode(sourcesFile));
  const faces = Array.isArray(doc['faces']) ? doc['faces'].filter(isRecord) : [];
  const fonts: ReviewFont[] = [];
  let fontBytes = 0;
  for (const file of paths.filter((p) => p.endsWith('.woff2')).sort()) {
    const bytes = pkg.files.get(file) ?? new Uint8Array();
    fontBytes += bytes.length;
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const source = sources.get(file) ?? null;
    const entry: ReviewFont = { file, bytes: bytes.length, sha256, family: null, ofl: false, source, upstream: null };
    fonts.push(entry);
    let report: FontFileReport;
    try {
      report = readFontFile(bytes);
    } catch (error) {
      add('must-fix', 'font-unreadable', file, `can't be read as a font: ${error instanceof FontFileError ? error.message : 'it is damaged'}`);
      continue;
    }
    entry.family = report.family;
    entry.ofl = report.ofl;
    const declared = faces.filter((f) => f['file'] === file).map((f) => String(f['family']));
    const named = new Set([...report.families, ...(report.typographic === null ? [] : [report.typographic])].map(familyKey));
    for (const family of declared) {
      if (!named.has(familyKey(family))) add(strict, 'font-family', file, `is declared as "${family}" but the file calls itself ${report.families.map((f) => `"${f}"`).join(' / ') || 'nothing'}: name the face as its file does`);
    }
    for (const family of report.families) if (reserved.has(familyKey(family))) add('must-fix', 'font-reserved', file, `is "${family}", a face the app owns: a skin may name it but never bring its own copy`);
    if (!report.ofl) add(strict, 'font-not-ofl', file, 'doesn\'t say it is under the SIL Open Font License (its name table\'s licence fields); a skin brings OFL fonts only');
    if (report.pictureTables.length > 0) add(strict, 'font-picture', file, `is a colour or bitmap font (${report.pictureTables.map((t) => t.trim()).join(', ')}): a picture by another door`);
    if (report.symbolOnly) add(strict, 'font-symbol', file, 'is a symbol or icon font: it maps no letters a shopper reads');
    const folder = file.includes('/') ? file.slice(0, file.lastIndexOf('/') + 1) : '';
    const oflBeside = paths.some((p) => p.startsWith(folder) && !p.slice(folder.length).includes('/') && p.endsWith('.txt') && isOflText(new TextDecoder().decode(pkg.files.get(p))));
    if (!oflBeside) add(strict, 'font-ofl-text', file, `has no OFL text beside it: put the font's own OFL.txt in ${folder === '' ? 'the package' : folder} (it comes with the font)`);
    if (source === null) add(catalog ? 'must-fix' : 'note', 'font-source', file, 'isn\'t named in SOURCES.txt: add a line "<file> <https address of the upstream file>"');
    else if (!source.startsWith('https://')) add(catalog ? 'must-fix' : 'note', 'font-source', 'SOURCES.txt', `gives "${source}" for ${file}: an upstream address is https`);
    else if (catalog) {
      const cleared = (options.clearedFonts ?? []).includes(file);
      if (options.fetchUpstream === undefined) add('should-fix', 'font-upstream-unchecked', file, 'wasn\'t compared with its upstream file here (the catalog\'s check does)');
      else {
        let upstream: Uint8Array | null = null;
        try {
          upstream = await options.fetchUpstream(source);
        } catch {
          upstream = null;
        }
        const same = upstream !== null && createHash('sha256').update(upstream).digest('hex') === sha256;
        entry.upstream = upstream === null ? null : same;
        if (!same) {
          const why = upstream === null ? `couldn't be fetched from ${source}` : `differs from the file at ${source}`;
          add(cleared ? 'note' : 'must-fix', 'font-upstream', file, `${why}: a catalog skin carries the upstream OFL file unchanged${cleared ? ' (cleared by a reviewer)' : ''}`, cleared ? {} : { clearable: true });
        }
      }
    }
  }
  if (catalog && fontBytes > CATALOG_FONT_BYTES) add('must-fix', 'font-budget', 'fonts', `are ${kb(fontBytes)} in all; a catalog skin may bring ${kb(CATALOG_FONT_BYTES)} (subset to the scripts you need, or drop a weight)`);

  // The CSS, read in real browsers.
  const cssCheckedIn: BrowserName[] = [];
  const styles = isRecord(doc['styles']) ? doc['styles'] : {};
  const sheets: Record<string, string> = {};
  for (const [slot, file] of Object.entries(styles)) {
    const bytes = typeof file === 'string' ? pkg.files.get(file) : undefined;
    if (bytes !== undefined) sheets[slot] = new TextDecoder().decode(bytes);
  }
  if (Object.keys(sheets).length > 0) {
    // Unread, a rule a shopper's browser leaves out (a whole phone layout, say) would go unsaid: said plainly, not as a note.
    if ((options.browsers ?? []).length === 0) add('should-fix', 'css-unchecked', 'css', 'the CSS wasn\'t read in a browser here, so what a shopper\'s browser would leave out of it is not listed: install Playwright\'s Chromium and WebKit (npx playwright install chromium webkit) and check again');
    for (const browser of options.browsers ?? []) {
      const { dropped } = await filterInBrowser(sheets, { container: contract.container, appColors: Object.keys(contract.derived ?? {}) }, browser);
      cssCheckedIn.push(browser);
      for (const d of dropped) {
        const file = typeof styles[d.slot] === 'string' ? String(styles[d.slot]) : d.slot;
        add(strict, 'css-dropped', `${file} › ${d.where}${d.property === undefined ? '' : ` › ${d.property}`}`, `${browser} leaves it out: ${d.reason}`);
      }
    }
  }

  return {
    profile,
    verdict: findings.some((f) => f.level === 'must-fix') ? 'changes' : 'pass',
    findings: dedupe(findings),
    languages,
    incomplete,
    strings,
    fonts,
    cssCheckedIn,
  };
}

function dedupe(findings: ReviewFinding[]): ReviewFinding[] {
  const seen = new Set<string>();
  return findings.filter((f) => {
    const key = `${f.level}|${f.code}|${f.where}|${f.words}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function kb(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${String(Math.ceil(bytes / 1024))} KB`;
}

const UNSAFE_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

/** The empty box a picture block becomes: an author styles `pattern` in the slot's CSS. */
export const PATTERN_BLOCK = { t: 'stack', cls: 'pattern' } as const;

/** Apply the repairs a review names; nothing else changes. */
export function applyFixes(pkg: SkinFiles, fixes: readonly ReviewFix[]): SkinFiles {
  const skin = JSON.parse(JSON.stringify(pkg.skin ?? null)) as unknown;
  const files = new Map(pkg.files);
  if (!isRecord(skin)) return { ...pkg, files };
  const dropped = new Set<string>();
  for (const fix of fixes) {
    if (fix.kind === 'set-default-language') skin['defaultLanguage'] = fix.language;
    else if (fix.kind === 'drop-pages') delete skin['pages'];
    else if (fix.kind === 'drop-file') {
      files.delete(fix.file);
      dropped.add(fix.file);
    } else if (fix.kind === 'replace-picture-block') {
      const slots = skin['slots'];
      if (!isRecord(slots)) continue;
      if (fix.path.length === 0) {
        slots[fix.slot] = { ...PATTERN_BLOCK };
        continue;
      }
      let parent: unknown = slots[fix.slot];
      for (const seg of fix.path.slice(0, -1)) parent = step(parent, seg);
      const last = fix.path.at(-1);
      if (last === 'item' && isRecord(parent)) parent['item'] = { ...PATTERN_BLOCK };
      else if (typeof last === 'string' && last.startsWith('c.') && isRecord(parent) && Array.isArray(parent['c'])) parent['c'][Number(last.slice(2))] = { ...PATTERN_BLOCK };
    } else if (fix.kind === 'strip-marks') {
      const strip = (s: string) => s.replace(MARKS_RE, '');
      if (fix.target.kind === 'name' && typeof skin['name'] === 'string') skin['name'] = strip(skin['name']);
      if (fix.target.kind === 'word') {
        const { language, key } = fix.target;
        // Only a word the skin has, by its own key: never a key that reaches an object's prototype.
        if (UNSAFE_KEYS.has(language) || UNSAFE_KEYS.has(key)) continue;
        const words = skin['words'];
        const entries = isRecord(words) && Object.hasOwn(words, language) ? words[language] : undefined;
        if (isRecord(entries) && Object.hasOwn(entries, key) && typeof entries[key] === 'string') entries[key] = strip(String(entries[key]));
      }
    }
  }
  let manifest = pkg.manifest;
  if (dropped.size > 0 && isRecord(manifest)) {
    manifest = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    const block = (manifest as { addOn?: { skin?: { assets?: unknown } } }).addOn?.skin;
    if (block !== undefined && Array.isArray(block.assets)) block.assets = block.assets.filter((a) => !dropped.has(String(a)));
  }
  return { skin, files, ...(manifest === undefined ? {} : { manifest }) };
}

function step(value: unknown, seg: string | number): unknown {
  if (!isRecord(value)) return undefined;
  const name = String(seg);
  if (name === 'item') return value['item'];
  if (name.startsWith('c.') && Array.isArray(value['c'])) return value['c'][Number(name.slice(2))];
  return undefined;
}

/** Apply every fix a review names and review again: the repaired package and its new review. */
export async function fixSkin(contract: SkinContract, pkg: SkinFiles, options: ReviewOptions): Promise<{ pkg: SkinFiles; review: SkinReview; applied: ReviewFix[] }> {
  const first = await reviewSkin(contract, pkg, options);
  const applied = first.findings.flatMap((f) => (f.fix === undefined ? [] : [f.fix]));
  if (applied.length === 0) return { pkg, review: first, applied };
  const fixed = applyFixes(pkg, applied);
  return { pkg: fixed, review: await reviewSkin(contract, fixed, options), applied };
}
