// SPDX-License-Identifier: MIT
/**
 * THE VERSION 1 PAGE CHECKER: a Landing page's document (and the skin kit's
 * pages written in it) as version 1 of the page vocabulary held it, so a
 * reader of the site format can still check what was stored before it.
 *
 * Two kinds of version 1 page share one vocabulary:
 *  - `served`: a Landing page the owner made on the dashboard, read from the
 *    shop's own `_pages/` folder exactly in this shape (each picture's `file`
 *    is its address on this site, served beside the page; a link to another
 *    page names that page's address);
 *  - `skin`: a page a skin package carries in `pages` (its pictures are the
 *    package's own picture files; a link names another of its pages by
 *    address, or one of the app's routes).
 *
 * `{ v: 1, title, description, language?, picture?, blocks }` (`language`,
 * a BCP 47 tag: the language the page is written in, and so its direction).
 * Every text is plain text, drawn as text: no HTML, no markdown, no link
 * inside a text. A link is typed (an absolute `https:` address with no user
 * or password, another page, or a route of the app). There is no form block,
 * no code, no footer and no assistant's mark.
 *
 * Version 1 is never written again: what it accepts, `siteFromV1` converts
 * (`convert.ts`). Imported as `@adminium/site/v1`, apart from the format's
 * own names.
 *
 * Pure.
 */

/** The Landing vocabulary version a page is written in. */
export const PAGE_VOCABULARY_VERSION = 1;

/** The most blocks one page holds. */
export const PAGE_BLOCKS_MAX = 60;

/** The most pages one skin package carries. */
export const PAGES_MAX = 24;

/** The longest each text may be, in characters (the Landing editor's limits). */
export const PAGE_TEXT_MAX = {
  title: 70,
  description: 200,
  heading: 120,
  short: 600,
  medium: 2000,
  long: 5000,
  question: 200,
  label: 60,
  alt: 300,
  href: 2048,
} as const;

export const PAGE_COLUMNS_MIN = 2;
export const PAGE_COLUMNS_MAX = 3;
export const PAGE_FEATURES_MAX = 12;
export const PAGE_QUESTIONS_MAX = 20;

/** The block kinds a page may hold: the Landing kinds, without the form. */
export const PAGE_BLOCK_KINDS = ['hero', 'heading', 'text', 'picture', 'button', 'columns', 'features', 'quote', 'questions', 'spacer'] as const;
export type PageBlockKind = (typeof PAGE_BLOCK_KINDS)[number];

export const PAGE_SPACER_SIZES = ['s', 'm', 'l'] as const;

/** The icons a feature may carry: a closed list, drawn by the app. */
export const PAGE_FEATURE_ICONS = [
  'check',
  'star',
  'heart',
  'shield-check',
  'clock',
  'calendar',
  'map-pin',
  'phone',
  'mail',
  'truck',
  'leaf',
  'sparkles',
  'zap',
  'wind',
  'volume-x',
  'move',
  'users',
  'wrench',
  'thumbs-up',
  'lock',
] as const;
export type PageFeatureIcon = (typeof PAGE_FEATURE_ICONS)[number];

/** An address a page is shown at, after the app's page prefix: the Landing slug rule. */
export const PAGE_ADDRESS_RE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

/**
 * Addresses no page may have: the Landing pages' reserved words (an address's
 * own words, and what a sign-in, staff or billing page is known by), and the
 * words of a shop's legal pages, so a skin's page can never pass for the
 * shop's own terms or its sign-in.
 */
export const PAGE_ADDRESSES_RESERVED: readonly string[] = [
  'api',
  'assets',
  'login',
  'log-in',
  'logon',
  'signin',
  'sign-in',
  'account',
  'password',
  'reset',
  'verify',
  'verification',
  'auth',
  'oauth',
  'sso',
  '2fa',
  'admin',
  'wp-admin',
  'billing',
  'payment',
  'payments',
  'invoice',
  'support',
  'security',
  // A shop's legal pages, in the words they go by.
  'terms',
  'privacy',
  'legal',
  'legal-notice',
  'imprint',
  'impressum',
  'withdrawal',
  'withdraw',
  'cookies',
  'returns',
  'agb',
  'datenschutz',
  'widerruf',
];

// ── the shapes ───────────────────────────────────────────────────────────────

/** Where a link goes. `route` only in a skin's page. */
export type PageLink = { kind: 'url'; href: string } | { kind: 'page'; key: string } | { kind: 'route'; to: string };

/** A picture: described for people who can't see it, or only decoration. */
export type PagePicture = { file: string; alt: string } | { file: string; decorative: true };

interface Base {
  id: string;
}
export type PageBlock =
  | (Base & { kind: 'hero'; heading: string; text: string; button?: { label: string; link: PageLink }; picture?: PagePicture })
  | (Base & { kind: 'heading'; text: string })
  | (Base & { kind: 'text'; text: string })
  | (Base & { kind: 'picture'; picture: PagePicture })
  | (Base & { kind: 'button'; label: string; link: PageLink })
  | (Base & { kind: 'columns'; columns: { heading?: string; text: string; picture?: PagePicture }[] })
  | (Base & { kind: 'features'; title?: string; items: { icon?: PageFeatureIcon; heading: string; text: string }[] })
  | (Base & { kind: 'quote'; text: string; who: string })
  | (Base & { kind: 'questions'; title: string; items: { question: string; answer: string }[] })
  | (Base & { kind: 'spacer'; size: (typeof PAGE_SPACER_SIZES)[number] });
export type PageBlockOf<K extends PageBlockKind> = Extract<PageBlock, { kind: K }>;

export interface PageDocument {
  v: 1;
  title: string;
  description: string;
  /** The language the page is written in (a BCP 47 tag): its `lang`, and its direction. */
  language?: string;
  picture?: PagePicture;
  blocks: PageBlock[];
}

export interface PageProblem {
  /** Where in the page: `blocks.2.link.href`. */
  path: string;
  message: string;
}

export interface PageCheckOptions {
  /** A Landing page served to the shop, or a page of a skin package. */
  kind: 'served' | 'skin';
  /** `skin`: the package's declared files (pictures must be among them); absent, only their shape is checked. */
  files?: ReadonlySet<string> | readonly string[];
  /** `skin`: the app's route ids a `route` link may name; absent, any route id's shape. */
  routes?: readonly string[];
  /** `skin`: the skin's own page addresses a `page` link may name; absent, any address's shape. */
  addresses?: readonly string[];
}

// ── the checks ───────────────────────────────────────────────────────────────

// C0 and C1 controls and DEL (a line break is let into a text of several lines by its own rule).
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/;
const LINE_BREAK = /[\n\r\t]/;
// The bidi overrides and isolates a spoofed line would use: refused in a skin, as in every other skin text.
const BIDI = /[‪-‮⁦-⁩]/;
/** A picture's address on this site: a path, never `//host`, never a backslash (which a browser reads as a slash), no space. */
export const SAME_SITE_PATH_RE = /^\/(?![/\\])[^\s\\]{0,511}$/;
/** A language tag as a page carries one. */
export const PAGE_LANGUAGE_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/;
const BLOCK_ID = /^[A-Za-z0-9_-]{1,40}$/;
const ROUTE_ID = /^[a-z][a-z0-9-]{0,31}$/;
/** A picture file of a package: lower-case folders, a name, a picture's extension. */
const PICTURE_FILE = /^(?:[a-z0-9][a-z0-9_-]{0,31}\/){0,3}[A-Za-z0-9][A-Za-z0-9_-]{0,63}(?:\.[A-Za-z0-9_-]{1,16})*\.(png|jpg|jpeg|webp|avif)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Whether a page may link to this address: absolute, `https:`, with a host
 * and no user or password, read by the URL parser as a browser reads it (so
 * `JAVASCRIPT:`, a leading space or a tab inside the scheme are what they are).
 */
export function isPageHref(text: unknown): text is string {
  if (typeof text !== 'string' || text.length > PAGE_TEXT_MAX.href || text !== text.trim() || CONTROL.test(text) || LINE_BREAK.test(text)) return false;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return false;
  }
  return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === '';
}

/** Which way a language is written: the languages written right to left, by their first part. */
const RIGHT_TO_LEFT: ReadonlySet<string> = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ku', 'ps', 'sd', 'ug', 'ur', 'yi']);
export function pageDirection(language: string | undefined): 'ltr' | 'rtl' {
  return language !== undefined && RIGHT_TO_LEFT.has(language.split('-')[0]!.toLowerCase()) ? 'rtl' : 'ltr';
}

/** Whether a page may have this address: the Landing slug rule, and no reserved word. */
export function isPageAddress(address: unknown): address is string {
  return typeof address === 'string' && PAGE_ADDRESS_RE.test(address) && !PAGE_ADDRESSES_RESERVED.includes(address);
}

interface Walk {
  options: PageCheckOptions;
  problems: PageProblem[];
  files: ReadonlySet<string> | null;
}

/** Check a page document; every problem with its place. */
export function pageProblems(input: unknown, options: PageCheckOptions): PageProblem[] {
  const files = options.files === undefined ? null : options.files instanceof Set ? options.files : new Set(options.files as readonly string[]);
  const w: Walk = { options, problems: [], files };
  const problem = (path: (string | number)[], message: string) => w.problems.push({ path: path.join('.'), message });
  if (!isRecord(input)) return [{ path: '', message: 'a page is { v, title, description, language?, picture?, blocks }' }];
  for (const key of Object.keys(input)) if (!['v', 'title', 'description', 'language', 'picture', 'blocks'].includes(key)) problem([key], 'unknown key');
  if (input['language'] !== undefined && (typeof input['language'] !== 'string' || !PAGE_LANGUAGE_RE.test(input['language']))) problem(['language'], 'language is a language tag such as "en" or "ar-EG"');
  if (input['v'] !== PAGE_VOCABULARY_VERSION) problem(['v'], 'v is 1');
  text(w, ['title'], input['title'], PAGE_TEXT_MAX.title, false);
  text(w, ['description'], input['description'], PAGE_TEXT_MAX.description, false);
  if (input['picture'] !== undefined) picture(w, ['picture'], input['picture']);
  const blocks = input['blocks'];
  if (!Array.isArray(blocks) || blocks.length > PAGE_BLOCKS_MAX) {
    problem(['blocks'], `blocks lists up to ${String(PAGE_BLOCKS_MAX)} blocks`);
    return w.problems;
  }
  const ids = new Set<string>();
  blocks.forEach((b, i) => {
    block(w, ['blocks', i], b);
    if (isRecord(b) && typeof b['id'] === 'string') {
      if (ids.has(b['id'])) problem(['blocks', i, 'id'], 'two blocks share this id');
      ids.add(b['id']);
    }
  });
  return w.problems;
}

/** A page, checked: the page, or every reason it isn't one. */
export function validatePage(input: unknown, options: PageCheckOptions): { ok: true; page: PageDocument } | { ok: false; problems: PageProblem[] } {
  const problems = pageProblems(input, options);
  return problems.length === 0 ? { ok: true, page: input as PageDocument } : { ok: false, problems };
}

function text(w: Walk, path: (string | number)[], value: unknown, max: number, lines: boolean, optional = false): void {
  const problem = (message: string) => w.problems.push({ path: path.join('.'), message });
  if (value === undefined && optional) return;
  if (typeof value !== 'string' || value.length === 0 || value.length > max) {
    problem(`is text of 1 to ${String(max)} characters`);
    return;
  }
  if (CONTROL.test(value) || (!lines && LINE_BREAK.test(value)) || (lines && /\t/.test(value))) problem('holds a control character');
  else if (w.options.kind === 'skin' && BIDI.test(value)) problem('holds a direction override');
  else if (!/\S/.test(value)) problem('is only spaces');
}

function keys(w: Walk, path: (string | number)[], value: Record<string, unknown>, allowed: readonly string[]): void {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) w.problems.push({ path: [...path, key].join('.'), message: 'unknown key' });
}

function picture(w: Walk, path: (string | number)[], value: unknown): void {
  const problem = (message: string, at: (string | number)[] = path) => w.problems.push({ path: at.join('.'), message });
  if (!isRecord(value)) {
    problem('a picture is { file, alt } or { file, decorative: true }');
    return;
  }
  const decorative = 'decorative' in value;
  keys(w, path, value, decorative ? ['file', 'decorative'] : ['file', 'alt']);
  if (decorative) {
    if (value['decorative'] !== true) problem('decorative is true', [...path, 'decorative']);
  } else text(w, [...path, 'alt'], value['alt'], PAGE_TEXT_MAX.alt, false);
  const file = value['file'];
  if (w.options.kind === 'served') {
    if (typeof file !== 'string' || !SAME_SITE_PATH_RE.test(file)) problem('file is the picture\'s address on this site (a path)', [...path, 'file']);
  } else if (typeof file !== 'string' || !PICTURE_FILE.test(file)) problem('file is a picture file of the package (.png, .jpg, .webp, .avif)', [...path, 'file']);
  else if (w.files !== null && !w.files.has(file)) problem(`file "${file}" is not declared by the package`, [...path, 'file']);
}

function link(w: Walk, path: (string | number)[], value: unknown): void {
  const problem = (message: string, at: (string | number)[] = path) => w.problems.push({ path: at.join('.'), message });
  if (!isRecord(value)) {
    problem('a link is { kind, … }');
    return;
  }
  const kind = value['kind'];
  if (kind === 'url') {
    keys(w, path, value, ['kind', 'href']);
    if (!isPageHref(value['href'])) problem('href is an absolute https: address with no user or password', [...path, 'href']);
  } else if (kind === 'page') {
    keys(w, path, value, ['kind', 'key']);
    const key = value['key'];
    if (w.options.kind === 'served') {
      if (typeof key !== 'string' || !PAGE_ADDRESS_RE.test(key)) problem('key is the address of another page', [...path, 'key']);
    } else if (!isPageAddress(key)) problem('key is the address of one of the skin\'s pages', [...path, 'key']);
    else if (w.options.addresses !== undefined && !w.options.addresses.includes(key)) problem(`key "${key}" is not one of the skin's pages`, [...path, 'key']);
  } else if (kind === 'route' && w.options.kind === 'skin') {
    keys(w, path, value, ['kind', 'to']);
    const to = value['to'];
    if (typeof to !== 'string' || !ROUTE_ID.test(to)) problem('to is a route id', [...path, 'to']);
    else if (w.options.routes !== undefined && !w.options.routes.includes(to)) problem(`to "${to}" is not a route this app has`, [...path, 'to']);
  } else if (kind === 'form') problem('a page in the shop has no form: link to another page or an address', [...path, 'kind']);
  else problem(w.options.kind === 'skin' ? 'kind is url, page or route' : 'kind is url or page', [...path, 'kind']);
}

function list(w: Walk, path: (string | number)[], value: unknown, min: number, max: number, what: string): unknown[] | null {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    w.problems.push({ path: path.join('.'), message: `lists ${String(min)} to ${String(max)} ${what}` });
    return null;
  }
  return value;
}

function block(w: Walk, path: (string | number)[], b: unknown): void {
  const problem = (message: string, at: (string | number)[] = path) => w.problems.push({ path: at.join('.'), message });
  if (!isRecord(b)) {
    problem('must be a block');
    return;
  }
  if (typeof b['id'] !== 'string' || !BLOCK_ID.test(b['id'])) problem('id is letters, digits, _ and -, up to 40', [...path, 'id']);
  const kind = b['kind'];
  const at = (...more: (string | number)[]) => [...path, ...more];
  switch (kind) {
    case 'hero': {
      keys(w, path, b, ['id', 'kind', 'heading', 'text', 'button', 'picture']);
      text(w, at('heading'), b['heading'], PAGE_TEXT_MAX.heading, false);
      text(w, at('text'), b['text'], PAGE_TEXT_MAX.short, true);
      if (b['button'] !== undefined) {
        const button = b['button'];
        if (!isRecord(button)) problem('a button is { label, link }', at('button'));
        else {
          keys(w, at('button'), button, ['label', 'link']);
          text(w, at('button', 'label'), button['label'], PAGE_TEXT_MAX.label, false);
          link(w, at('button', 'link'), button['link']);
        }
      }
      if (b['picture'] !== undefined) picture(w, at('picture'), b['picture']);
      return;
    }
    case 'heading':
      keys(w, path, b, ['id', 'kind', 'text']);
      text(w, at('text'), b['text'], PAGE_TEXT_MAX.heading, false);
      return;
    case 'text':
      keys(w, path, b, ['id', 'kind', 'text']);
      text(w, at('text'), b['text'], PAGE_TEXT_MAX.long, true);
      return;
    case 'picture':
      keys(w, path, b, ['id', 'kind', 'picture']);
      picture(w, at('picture'), b['picture']);
      return;
    case 'button':
      keys(w, path, b, ['id', 'kind', 'label', 'link']);
      text(w, at('label'), b['label'], PAGE_TEXT_MAX.label, false);
      link(w, at('link'), b['link']);
      return;
    case 'columns': {
      keys(w, path, b, ['id', 'kind', 'columns']);
      const columns = list(w, at('columns'), b['columns'], PAGE_COLUMNS_MIN, PAGE_COLUMNS_MAX, 'columns');
      columns?.forEach((one, i) => {
        if (!isRecord(one)) {
          problem('a column is { heading?, text, picture? }', at('columns', i));
          return;
        }
        keys(w, at('columns', i), one, ['heading', 'text', 'picture']);
        text(w, at('columns', i, 'heading'), one['heading'], PAGE_TEXT_MAX.heading, false, true);
        text(w, at('columns', i, 'text'), one['text'], PAGE_TEXT_MAX.medium, true);
        if (one['picture'] !== undefined) picture(w, at('columns', i, 'picture'), one['picture']);
      });
      return;
    }
    case 'features': {
      keys(w, path, b, ['id', 'kind', 'title', 'items']);
      text(w, at('title'), b['title'], PAGE_TEXT_MAX.heading, false, true);
      const items = list(w, at('items'), b['items'], 1, PAGE_FEATURES_MAX, 'features');
      items?.forEach((one, i) => {
        if (!isRecord(one)) {
          problem('a feature is { icon?, heading, text }', at('items', i));
          return;
        }
        keys(w, at('items', i), one, ['icon', 'heading', 'text']);
        if (one['icon'] !== undefined && !(PAGE_FEATURE_ICONS as readonly unknown[]).includes(one['icon'])) problem('icon is one of the closed list', at('items', i, 'icon'));
        text(w, at('items', i, 'heading'), one['heading'], PAGE_TEXT_MAX.heading, false);
        text(w, at('items', i, 'text'), one['text'], PAGE_TEXT_MAX.short, true);
      });
      return;
    }
    case 'quote':
      keys(w, path, b, ['id', 'kind', 'text', 'who']);
      text(w, at('text'), b['text'], PAGE_TEXT_MAX.short, true);
      text(w, at('who'), b['who'], PAGE_TEXT_MAX.heading, false);
      return;
    case 'questions': {
      keys(w, path, b, ['id', 'kind', 'title', 'items']);
      text(w, at('title'), b['title'], PAGE_TEXT_MAX.heading, false);
      const items = list(w, at('items'), b['items'], 1, PAGE_QUESTIONS_MAX, 'questions');
      items?.forEach((one, i) => {
        if (!isRecord(one)) {
          problem('a question is { question, answer }', at('items', i));
          return;
        }
        keys(w, at('items', i), one, ['question', 'answer']);
        text(w, at('items', i, 'question'), one['question'], PAGE_TEXT_MAX.question, false);
        text(w, at('items', i, 'answer'), one['answer'], PAGE_TEXT_MAX.medium, true);
      });
      return;
    }
    case 'spacer':
      keys(w, path, b, ['id', 'kind', 'size']);
      if (!(PAGE_SPACER_SIZES as readonly unknown[]).includes(b['size'])) problem('size is s, m or l', at('size'));
      return;
    case 'form':
      problem('a page in the shop has no form block', at('kind'));
      return;
    default:
      problem(`block kind "${String(kind)}" isn't one a page holds`, at('kind'));
  }
}

// ── readers ──────────────────────────────────────────────────────────────────

/**
 * The page's one main heading: the first Hero's, else the first Heading's,
 * else its title, drawn for people who can't see the page only (`block` is
 * then null). Every other heading is a section's.
 */
export function pageMainHeading(page: PageDocument): { block: string | null; text: string } {
  const hero = page.blocks.find((b): b is PageBlockOf<'hero'> => b.kind === 'hero');
  if (hero !== undefined) return { block: hero.id, text: hero.heading };
  const heading = page.blocks.find((b): b is PageBlockOf<'heading'> => b.kind === 'heading');
  if (heading !== undefined) return { block: heading.id, text: heading.text };
  return { block: null, text: page.title };
}

/** Every picture file a page names, once each, its sharing picture first. */
export function pageFiles(page: PageDocument): string[] {
  const files: string[] = [];
  const add = (file: string | undefined) => {
    if (file !== undefined && !files.includes(file)) files.push(file);
  };
  add(page.picture?.file);
  for (const b of page.blocks) {
    if (b.kind === 'hero') add(b.picture?.file);
    if (b.kind === 'picture') add(b.picture.file);
    if (b.kind === 'columns') for (const one of b.columns) add(one.picture?.file);
  }
  return files;
}

/** A text's paragraphs: split at a blank line; a single line break stays in its paragraph. */
export function pageParagraphs(text: string): string[] {
  return text
    .split(/\n[ ]*\n/)
    .map((part) => part.trim())
    .filter((part) => part !== '');
}
