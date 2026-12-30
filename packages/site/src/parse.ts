// SPDX-License-Identifier: MIT
/**
 * READING A SITE DOCUMENT: the document, or every reason it is not one, each
 * with its place (`pages.0.sections.2.children.1.link.href`).
 *
 * Two modes:
 * - `write` (strict): what the canvas, the Designer's tools and a template's
 *   check hand in. An unknown key, element kind, part or style value is a
 *   problem.
 * - `read` (lenient): what a reader takes from a store or a newer engine. An
 *   unknown element kind, part, key or style value is listed in `unknown`
 *   and kept in the document (the renderer skips what it doesn't know, a
 *   save keeps it); everything this version knows is still checked whole.
 *
 * Only a change of structure moves `v`, so a `v` other than 2 is refused in
 * both.
 *
 * Pure.
 */
import {
  CLICK_NAME_MAX,
  SITE_BUTTON_LOOKS,
  SITE_CAPS,
  SITE_ELEMENT_KINDS,
  SITE_FIELD_AS,
  SITE_FORM_FIELD_KINDS,
  SITE_FORM_LOOKS,
  SITE_ICONS,
  SITE_NAV_LOOKS,
  SITE_PART_NAMES,
  SITE_SPACER_SIZES,
  SITE_TEXT_MAX,
  SITE_VOCABULARY_VERSION,
  type SiteDocument,
  type SiteTextUse,
  SITE_APPEARS,
  SITE_FILM_COLUMNS_MAX,
  SITE_FILM_COUNT_MAX,
  SITE_FILM_LONG_MAX,
  SITE_FILM_SHEETS_MAX,
  SITE_FILM_SPILL_MAX,
  SITE_FILM_SPILL_MIN,
  SITE_HOVERS,
  SITE_IDLES,
  SITE_POINTERS,
  SITE_SCROLLS,
} from './document.js';
import {
  ADD_ON_RE,
  ADDRESS_RE,
  BIDI_RE,
  COLUMN_RE,
  CONTROL_RE,
  ENTRY_RE,
  FILE_ID_RE,
  LANGUAGE_RE,
  LINE_BREAK_RE,
  NODE_ID_RE,
  PACKAGE_PICTURE_RE,
  ROUTE_RE,
  ROW_KEY_RE,
  SAME_SITE_PATH_RE,
  SETTING_RE,
  SPOT_RE,
  WORD_KEY_RE,
  isClickName,
  isSiteAddress,
  isSiteHref,
} from './links.js';
import { PART_SPECS, partProblems, partSettingsInWords, partWordSettings } from './parts.js';
import { PROFILE_RULES, type ProfileRules, type SiteProfile } from './profiles.js';
import { STYLE_VALUES, styleProblems, type StyleCheck } from './style.js';
import { themeProblems } from './theme.js';

export interface SiteProblem {
  /** Where in the document. */
  path: string;
  /** A short code a caller can act on. */
  code: string;
  /** What is wrong, in a line. */
  message: string;
}

export interface SiteParseOptions {
  profile: SiteProfile;
  /** `write` (default) refuses anything unknown; `read` lists it and keeps it. */
  mode?: 'write' | 'read';
  /** `skin`: the package's picture files (a picture must be one); absent, only their shape is checked. */
  files?: ReadonlySet<string> | readonly string[];
  /** `skin`: the app's route ids a `route` link may name. */
  routes?: readonly string[];
  /** `skin`: the skin's page addresses a `page` link may name. */
  addresses?: readonly string[];
}

export type ParsedSite = { ok: true; document: SiteDocument; unknown: string[] } | { ok: false; problems: SiteProblem[]; unknown: string[] };

type Path = (string | number)[];

interface WordUse {
  key: string;
  use: SiteTextUse;
  lines: boolean;
  path: string;
  language: string;
}

interface Walk {
  rules: ProfileRules;
  profile: SiteProfile;
  lenient: boolean;
  options: SiteParseOptions;
  problems: SiteProblem[];
  unknown: string[];
  ids: Set<string>;
  formIds: Set<string>;
  pageLinks: { page: string; path: string }[];
  formLinks: { form: string; path: string }[];
  uses: WordUse[];
  /** The language the current tree's words are read in. */
  language: string;
  files: ReadonlySet<string> | null;
}

const BASE_KEYS = ['id', 'kind', 'name', 'ai', 'origin', 'motion', 'style', 'tablet', 'phone'];
const KIND_KEYS: Record<string, readonly string[]> = {
  section: ['children'],
  stack: ['children'],
  grid: ['children'],
  disclosure: ['summary', 'children'],
  text: ['as', 'level', 'text', 'items', 'ordered'],
  picture: ['picture', 'film'],
  button: ['label', 'link', 'look', 'icon', 'measure'],
  link: ['label', 'link', 'logo', 'measure'],
  icon: ['icon', 'label'],
  divider: [],
  spacer: ['size'],
  quote: ['text', 'who'],
  nav: ['pages', 'look'],
  rows: ['entry', 'children', 'limit', 'empty'],
  row: ['entry', 'children'],
  groups: ['entry', 'by', 'children', 'empty'],
  board: ['entry', 'by', 'children', 'empty'],
  field: ['column', 'as'],
  form: ['entry', 'fields', 'submit', 'done', 'look', 'addOn', 'form'],
  part: ['part', 'settings'],
};
const MOTION_VALUES: Record<string, readonly unknown[]> = {
  appear: SITE_APPEARS,
  stagger: [true],
  hover: SITE_HOVERS,
  press: ['shrink'],
  transition: ['colour', 'size'],
  idle: SITE_IDLES,
  pointer: SITE_POINTERS,
  scroll: SITE_SCROLLS,
  ticker: [true],
};
const NAME_MAX = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
const join = (path: Path) => path.join('.');

function problem(w: Walk, path: Path, code: string, message: string): void {
  w.problems.push({ path: join(path), code, message });
}

/** Keys outside `allowed`: refused in write, listed in read. */
function keys(w: Walk, path: Path, value: Record<string, unknown>, allowed: readonly string[]): void {
  for (const key of Object.keys(value)) {
    if (allowed.includes(key)) continue;
    if (w.lenient) w.unknown.push(join([...path, key]));
    else problem(w, [...path, key], 'unknown-key', 'unknown key');
  }
}

/** A word key used for `use`, read in the tree's language. */
function word(w: Walk, path: Path, value: unknown, use: SiteTextUse, lines = false, optional = false): void {
  if (value === undefined && optional) return;
  if (typeof value !== 'string' || !WORD_KEY_RE.test(value)) {
    problem(w, path, 'word-key', 'is a word key: letters, digits, ".", "_" and "-", up to 80');
    return;
  }
  w.uses.push({ key: value, use, lines, path: join(path), language: w.language });
}

function plainName(w: Walk, path: Path, value: unknown): void {
  if (value === undefined) return;
  if (typeof value !== 'string' || value.length === 0 || value.length > NAME_MAX || CONTROL_RE.test(value) || LINE_BREAK_RE.test(value) || !/\S/.test(value))
    problem(w, path, 'name', `name is one line of 1 to ${String(NAME_MAX)} characters`);
}

/**
 * A counted button's or link's name. Strict on write; on a read an odd one is
 * listed and kept, and counts nothing (the renderer and the counter both ask
 * {@link isClickName}).
 */
function clickName(w: Walk, path: Path, value: unknown): void {
  if (value === undefined || isClickName(value)) return;
  if (w.lenient) w.unknown.push(join(path));
  else problem(w, path, 'measure', `measure is one line of 1 to ${String(CLICK_NAME_MAX)} characters, no spaces at its ends`);
}

function oneOf(w: Walk, path: Path, value: unknown, allowed: readonly unknown[], what: string, optional = false): void {
  if (value === undefined && optional) return;
  if (!allowed.includes(value)) problem(w, path, 'value', `${what} is one of ${allowed.map(String).join(', ')}`);
}

function pattern(w: Walk, path: Path, value: unknown, re: RegExp, what: string): value is string {
  if (typeof value === 'string' && re.test(value)) return true;
  problem(w, path, 'shape', what);
  return false;
}

function picture(w: Walk, path: Path, value: unknown): void {
  if (!isRecord(value)) {
    problem(w, path, 'picture', 'a picture is { src, alt } or { src, decorative: true }');
    return;
  }
  const decorative = 'decorative' in value;
  keys(w, path, value, decorative ? ['src', 'decorative', 'credit'] : ['src', 'alt', 'credit']);
  if (decorative) {
    if (value['decorative'] !== true) problem(w, [...path, 'decorative'], 'picture', 'decorative is true');
  } else word(w, [...path, 'alt'], value['alt'], 'alt');
  word(w, [...path, 'credit'], value['credit'], 'short', false, true);
  pictureSrc(w, [...path, 'src'], value['src']);
}

/** The frames of a picture's sheet. */
function film(w: Walk, path: Path, value: unknown): void {
  if (!isRecord(value)) return problem(w, path, 'film', 'a film is { columns, count, sheets?, moves?, spill? }');
  keys(w, path, value, ['columns', 'count', 'sheets', 'moves', 'spill']);
  const whole = (key: string, from: number, to: number) => {
    const n = value[key];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < from || n > to) problem(w, [...path, key], 'film', `${key} is a whole number from ${from} to ${to}`);
  };
  const sheets = value['sheets'];
  whole('columns', 1, SITE_FILM_COLUMNS_MAX);
  whole('count', 2, sheets === undefined ? SITE_FILM_COUNT_MAX : SITE_FILM_LONG_MAX);
  if (sheets !== undefined) {
    if (!Array.isArray(sheets) || sheets.length === 0 || sheets.length > SITE_FILM_SHEETS_MAX - 1) problem(w, [...path, 'sheets'], 'film', `sheets are 1 to ${SITE_FILM_SHEETS_MAX - 1} more pictures`);
    else sheets.forEach((one, i) => pictureSrc(w, [...path, 'sheets', i], one));
  }
  const moves = value['moves'];
  if (moves !== undefined) {
    const lie = 1 + (Array.isArray(sheets) ? sheets.length : 0);
    if (!isRecord(moves) || !Array.isArray(moves['pictures']) || moves['pictures'].length !== lie) problem(w, [...path, 'moves'], 'film', `moves are { pictures, reach }, with a picture for each sheet (${lie})`);
    else {
      keys(w, [...path, 'moves'], moves, ['pictures', 'reach']);
      moves['pictures'].forEach((one, i) => pictureSrc(w, [...path, 'moves', 'pictures', i], one));
      const reach = moves['reach'];
      if (typeof reach !== 'number' || !(reach > 0) || reach > 1) problem(w, [...path, 'moves', 'reach'], 'film', 'reach is a part of the width of a frame, over 0 and at most 1');
    }
  }
  if (value['spill'] !== undefined) whole('spill', SITE_FILM_SPILL_MIN, SITE_FILM_SPILL_MAX);
}

function pictureSrc(w: Walk, at: Path, src: unknown): void {
  switch (w.rules.picture) {
    case 'spot':
      pattern(w, at, src, SPOT_RE, 'src is a picture spot of the site: lower-case letters, digits and "-"');
      break;
    case 'file':
      pattern(w, at, src, FILE_ID_RE, 'src is a file id (never an address)');
      break;
    case 'address':
      pattern(w, at, src, SAME_SITE_PATH_RE, "src is the picture's address on this site (a path)");
      break;
    case 'package':
      if (pattern(w, at, src, PACKAGE_PICTURE_RE, 'src is a picture file of the package (.png, .jpg, .webp, .avif)') && w.files !== null && !w.files.has(src))
        problem(w, at, 'picture', `src "${src}" is not declared by the package`);
  }
}

/** A link's logo: picture spots, and only on a site. */
function logo(w: Walk, path: Path, value: unknown): void {
  if (!w.rules.site) return problem(w, path, 'unknown-key', "only a site's link carries a logo");
  if (!isRecord(value)) return problem(w, path, 'picture', 'a logo is { src, dark? }');
  keys(w, path, value, ['src', 'dark']);
  pictureSrc(w, [...path, 'src'], value['src']);
  if (value['dark'] !== undefined) pictureSrc(w, [...path, 'dark'], value['dark']);
}

function link(w: Walk, path: Path, value: unknown, inData: boolean): void {
  if (!isRecord(value)) {
    problem(w, path, 'link', 'a link is { kind, … }');
    return;
  }
  const kind = value['kind'];
  if (typeof kind !== 'string' || !(w.rules.links as readonly string[]).includes(kind)) {
    problem(w, [...path, 'kind'], 'link-kind', `kind is one of ${w.rules.links.join(', ')}`);
    return;
  }
  const at = (key: string) => [...path, key];
  switch (kind) {
    case 'url':
      keys(w, path, value, ['kind', 'href']);
      if (!isSiteHref(value['href'])) problem(w, at('href'), 'link-https', 'href is an absolute https: address with a host and no user or password');
      return;
    case 'page': {
      keys(w, path, value, ['kind', 'page']);
      const page = value['page'];
      if (w.profile === 'site') {
        if (pattern(w, at('page'), page, NODE_ID_RE, 'page is the id of one of the site\'s pages')) w.pageLinks.push({ page, path: join(at('page')) });
      } else if (w.profile === 'landing') pattern(w, at('page'), page, ROW_KEY_RE, 'page is the key of another page');
      else if (w.profile === 'served') pattern(w, at('page'), page, ADDRESS_RE, 'page is the address of another page');
      else if (!isSiteAddress(page)) problem(w, at('page'), 'shape', "page is the address of one of the skin's pages");
      else if (w.options.addresses !== undefined && !w.options.addresses.includes(page)) problem(w, at('page'), 'link-target', `page "${page}" is not one of the skin's pages`);
      return;
    }
    case 'row': {
      keys(w, path, value, ['kind', 'page']);
      if (!inData) problem(w, at('kind'), 'link-row', 'a row link sits inside rows, groups, a board or a row');
      const page = value['page'];
      if (pattern(w, at('page'), page, NODE_ID_RE, 'page is the id of the page that shows one row')) w.pageLinks.push({ page, path: join(at('page')) });
      return;
    }
    case 'form': {
      if (w.profile === 'site') {
        keys(w, path, value, ['kind', 'form']);
        const form = value['form'];
        if (form !== undefined && pattern(w, at('form'), form, NODE_ID_RE, 'form is the id of a form on the site')) w.formLinks.push({ form, path: join(at('form')) });
      } else keys(w, path, value, ['kind']);
      return;
    }
    case 'route': {
      keys(w, path, value, ['kind', 'route']);
      const route = value['route'];
      if (pattern(w, at('route'), route, ROUTE_RE, 'route is a route id') && w.options.routes !== undefined && !w.options.routes.includes(route))
        problem(w, at('route'), 'link-target', `route "${route}" is not one this app has`);
      return;
    }
    default:
      keys(w, path, value, ['kind', 'setting']);
      pattern(w, at('setting'), value['setting'], SETTING_RE, 'setting is the key of a site setting');
  }
}

function motion(w: Walk, path: Path, value: unknown): void {
  if (!isRecord(value)) {
    problem(w, path, 'motion', `a motion is { ${Object.keys(MOTION_VALUES).join('?, ')}? }`);
    return;
  }
  for (const [key, v] of Object.entries(value)) {
    const allowed = MOTION_VALUES[key];
    if (allowed === undefined) {
      if (w.lenient) w.unknown.push(join([...path, key]));
      else problem(w, [...path, key], 'unknown-key', 'unknown key');
    } else if (!allowed.includes(v)) {
      if (w.lenient && typeof v === 'string') w.unknown.push(join([...path, key]));
      else problem(w, [...path, key], 'value', `${key} is one of ${allowed.map(String).join(', ')}`);
    }
  }
}

interface Tree {
  /** How many nodes the tree holds so far. */
  count: number;
  cap: number;
  /** Where the tree starts, for the cap's problem. */
  at: Path;
  capped: boolean;
  /** The header section (the one place `sticky` is allowed). */
  header: boolean;
}

function children(w: Walk, path: Path, value: unknown, depth: number, inData: boolean, tree: Tree): void {
  if (!Array.isArray(value) || value.length > SITE_CAPS.children) {
    problem(w, path, 'children', `children lists up to ${String(SITE_CAPS.children)} elements`);
    return;
  }
  value.forEach((child, i) => node(w, [...path, i], child, depth + 1, inData, tree));
}

/** A section (depth 1) or an element under one. */
function node(w: Walk, path: Path, n: unknown, depth: number, inData: boolean, tree: Tree): void {
  const at = (...more: Path) => [...path, ...more];
  if (!isRecord(n)) {
    problem(w, path, 'node', depth === 1 ? 'a section is { id, kind: "section", children }' : 'an element is { id, kind, … }');
    return;
  }
  tree.count += 1;
  if (tree.count > tree.cap && !tree.capped) {
    tree.capped = true;
    problem(w, tree.at, 'cap', `holds more than ${String(tree.cap)} nodes`);
  }
  if (depth > SITE_CAPS.depth) {
    problem(w, path, 'depth', `goes deeper than ${String(SITE_CAPS.depth)} levels`);
    return;
  }
  const id = n['id'];
  if (pattern(w, at('id'), id, NODE_ID_RE, 'id is letters, digits, "_" and "-", up to 40')) {
    if (w.ids.has(id)) problem(w, at('id'), 'id-twice', 'two nodes share this id');
    w.ids.add(id);
  }
  const kind = n['kind'];
  if (depth === 1 && kind !== 'section') {
    problem(w, at('kind'), 'kind', 'a page holds sections: kind is "section"');
    return;
  }
  if (depth > 1 && !(SITE_ELEMENT_KINDS as readonly unknown[]).includes(kind)) {
    if (w.lenient && typeof kind === 'string' && kind !== 'section') w.unknown.push(join(at('kind')));
    else problem(w, at('kind'), 'kind', `kind "${String(kind)}" is not an element`);
    return;
  }
  const own = KIND_KEYS[kind as string]!;
  keys(w, path, n, [...BASE_KEYS, ...own]);
  plainName(w, at('name'), n['name']);
  if (n['ai'] !== undefined && (n['ai'] !== true || !w.rules.marks)) problem(w, at('ai'), 'mark', w.rules.marks ? 'ai is true or left out' : `a ${w.profile} page carries no marks`);
  if (n['origin'] !== undefined && (n['origin'] !== 'template' || !w.rules.marks)) problem(w, at('origin'), 'mark', w.rules.marks ? 'origin is "template" or left out' : `a ${w.profile} page carries no marks`);
  if (n['motion'] !== undefined) motion(w, at('motion'), n['motion']);
  const styles: StyleCheck = { problems: [], unknown: [] };
  for (const frame of ['style', 'tablet', 'phone'] as const) {
    const style = n[frame];
    if (style === undefined) continue;
    styleProblems(style, join(at(frame)), w.lenient, styles);
    if (!isRecord(style)) continue;
    const isHeader = tree.header && depth === 1;
    if (style['sticky'] === true && !isHeader && kind !== 'stack' && kind !== 'picture') problem(w, at(frame, 'sticky'), 'sticky', 'only the header section, a stack or a picture stays at the top');
    if (style['place'] !== undefined && !isHeader) problem(w, at(frame, 'place'), 'place', 'only the header section has a place');
  }
  for (const p of styles.problems) w.problems.push({ ...p, code: 'style' });
  w.unknown.push(...styles.unknown);

  switch (kind) {
    case 'section':
    case 'stack':
    case 'grid':
      children(w, at('children'), n['children'], depth, inData, tree);
      return;
    case 'disclosure':
      word(w, at('summary'), n['summary'], 'question');
      children(w, at('children'), n['children'], depth, inData, tree);
      return;
    case 'text': {
      const as = n['as'];
      if (as === 'heading') {
        if (!Number.isInteger(n['level']) || (n['level'] as number) < 1 || (n['level'] as number) > 6) problem(w, at('level'), 'level', 'level is 1 to 6');
        word(w, at('text'), n['text'], 'heading');
        for (const key of ['items', 'ordered']) if (n[key] !== undefined) problem(w, at(key), 'unknown-key', 'a heading has no ' + key);
      } else if (as === 'paragraph') {
        word(w, at('text'), n['text'], 'long', true);
        for (const key of ['level', 'items', 'ordered']) if (n[key] !== undefined) problem(w, at(key), 'unknown-key', 'a paragraph has no ' + key);
      } else if (as === 'list') {
        const items = n['items'];
        if (!Array.isArray(items) || items.length === 0 || items.length > 50) problem(w, at('items'), 'items', 'items lists 1 to 50 word keys');
        else items.forEach((item, i) => word(w, at('items', i), item, 'short', true));
        if (n['ordered'] !== undefined && n['ordered'] !== true) problem(w, at('ordered'), 'value', 'ordered is true or left out');
        for (const key of ['level', 'text']) if (n[key] !== undefined) problem(w, at(key), 'unknown-key', 'a list has no ' + key);
      } else problem(w, at('as'), 'value', 'as is heading, paragraph or list');
      return;
    }
    case 'picture':
      picture(w, at('picture'), n['picture']);
      if (n['film'] !== undefined) film(w, at('film'), n['film']);
      return;
    case 'button':
      word(w, at('label'), n['label'], 'label');
      link(w, at('link'), n['link'], inData);
      oneOf(w, at('look'), n['look'], SITE_BUTTON_LOOKS, 'look', true);
      oneOf(w, at('icon'), n['icon'], SITE_ICONS, 'icon', true);
      clickName(w, at('measure'), n['measure']);
      return;
    case 'link':
      word(w, at('label'), n['label'], 'label');
      link(w, at('link'), n['link'], inData);
      if (n['logo'] !== undefined) logo(w, at('logo'), n['logo']);
      clickName(w, at('measure'), n['measure']);
      return;
    case 'icon':
      oneOf(w, at('icon'), n['icon'], SITE_ICONS, 'icon');
      word(w, at('label'), n['label'], 'label', false, true);
      return;
    case 'divider':
      return;
    case 'spacer':
      oneOf(w, at('size'), n['size'], SITE_SPACER_SIZES, 'size');
      return;
    case 'quote':
      word(w, at('text'), n['text'], 'short', true);
      word(w, at('who'), n['who'], 'heading', false, true);
      return;
    case 'nav': {
      oneOf(w, at('look'), n['look'], SITE_NAV_LOOKS, 'look', true);
      if (!w.rules.site) problem(w, at('kind'), 'profile', `a ${w.profile} page has no menu of pages`);
      const pages = n['pages'];
      if (pages === undefined) return;
      if (!Array.isArray(pages) || pages.length === 0 || pages.length > SITE_CAPS.pages) problem(w, at('pages'), 'pages', 'pages lists the ids of pages to show');
      else pages.forEach((page, i) => pattern(w, at('pages', i), page, NODE_ID_RE, 'is a page id') && w.pageLinks.push({ page, path: join(at('pages', i)) }));
      return;
    }
    case 'rows':
    case 'row':
    case 'groups':
    case 'board': {
      if (!w.rules.data) problem(w, at('kind'), 'profile', `a ${w.profile} page reads no rows`);
      if (inData) problem(w, at('kind'), 'data-nested', 'a data element sits outside any other');
      pattern(w, at('entry'), n['entry'], ENTRY_RE, "entry is the name of one of the app's site entries");
      if (kind === 'groups' || kind === 'board') pattern(w, at('by'), n['by'], COLUMN_RE, 'by is a column the entry selects');
      if (kind === 'rows' && n['limit'] !== undefined && (!Number.isInteger(n['limit']) || (n['limit'] as number) < 1 || (n['limit'] as number) > 50)) problem(w, at('limit'), 'value', 'limit is 1 to 50');
      if (kind !== 'row') word(w, at('empty'), n['empty'], 'short', false, true);
      children(w, at('children'), n['children'], depth, true, tree);
      return;
    }
    case 'field':
      if (!inData) problem(w, at('kind'), 'field', 'a field sits inside rows, groups, a board or a row');
      pattern(w, at('column'), n['column'], COLUMN_RE, 'column is a column the entry selects');
      oneOf(w, at('as'), n['as'], SITE_FIELD_AS, 'as', true);
      return;
    case 'form':
      form(w, path, n);
      return;
    case 'part': {
      if (!w.rules.parts) problem(w, at('kind'), 'profile', `a ${w.profile} page holds no parts`);
      const part = n['part'];
      if (!(SITE_PART_NAMES as readonly unknown[]).includes(part)) {
        if (w.lenient && typeof part === 'string') w.unknown.push(join(at('part')));
        else problem(w, at('part'), 'part', `part is one of ${SITE_PART_NAMES.join(', ')}`);
        return;
      }
      const settings = n['settings'];
      if (settings === undefined) {
        problem(w, at('settings'), 'settings', `a part needs "settings": { key: value }. ${String(part)} takes ${partSettingsInWords(part as (typeof SITE_PART_NAMES)[number])}`);
        return;
      }
      if (!isRecord(settings) || Object.keys(settings).length > SITE_CAPS.partSettings) {
        problem(w, at('settings'), 'settings', `settings is { key: value }, up to ${String(SITE_CAPS.partSettings)}`);
        return;
      }
      for (const p of partProblems(part as (typeof SITE_PART_NAMES)[number], settings, join(at('settings')), w.lenient)) {
        if (p.unknown) w.unknown.push(p.path);
        else w.problems.push({ path: p.path, code: 'settings', message: p.message });
      }
      // A word setting's value is checked as a word key by `partProblems`; here it is only counted as a use.
      for (const { key, use } of partWordSettings(part as (typeof SITE_PART_NAMES)[number])) if (typeof settings[key] === 'string' && WORD_KEY_RE.test(settings[key])) word(w, at('settings', key), settings[key], use);
      return;
    }
  }
}

function form(w: Walk, path: Path, n: Record<string, unknown>): void {
  const at = (...more: Path) => [...path, ...more];
  if (typeof n['id'] === 'string') w.formIds.add(n['id']);
  if (w.rules.form === null) {
    problem(w, at('kind'), 'profile', `a ${w.profile} page has no form`);
    return;
  }
  if (w.rules.form === 'add-on') {
    for (const key of ['entry', 'fields', 'submit', 'done']) if (n[key] !== undefined) problem(w, at(key), 'unknown-key', "a Landing page's form is one of the forms add-on's: { addOn, form }");
    pattern(w, at('addOn'), n['addOn'], ADD_ON_RE, 'addOn is the forms add-on\'s key');
    pattern(w, at('form'), n['form'], ROW_KEY_RE, "form is the key of one of the add-on's forms");
    return;
  }
  for (const key of ['addOn', 'form']) if (n[key] !== undefined) problem(w, at(key), 'unknown-key', "a site's form writes through one of the app's forms entries: { entry, fields, submit, done }");
  pattern(w, at('entry'), n['entry'], ENTRY_RE, "entry is the name of one of the app's forms entries");
  oneOf(w, at('look'), n['look'], SITE_FORM_LOOKS, 'look', true);
  word(w, at('submit'), n['submit'], 'label');
  word(w, at('done'), n['done'], 'short', true);
  const fields = n['fields'];
  if (!Array.isArray(fields) || fields.length === 0 || fields.length > SITE_CAPS.formFields) {
    problem(w, at('fields'), 'fields', `fields lists 1 to ${String(SITE_CAPS.formFields)} fields`);
    return;
  }
  const columns = new Set<string>();
  fields.forEach((field, i) => {
    const fat = (...more: Path) => at('fields', i, ...more);
    if (!isRecord(field)) {
      problem(w, fat(), 'field', 'a field is { column, label, kind, required?, help? }');
      return;
    }
    keys(w, fat(), field, ['column', 'label', 'kind', 'required', 'help']);
    if (pattern(w, fat('column'), field['column'], COLUMN_RE, 'column is a column the entry may write')) {
      if (columns.has(field['column'])) problem(w, fat('column'), 'field-twice', 'two fields write this column');
      columns.add(field['column']);
    }
    word(w, fat('label'), field['label'], 'label');
    word(w, fat('help'), field['help'], 'short', false, true);
    oneOf(w, fat('kind'), field['kind'], SITE_FORM_FIELD_KINDS, 'kind');
    if (field['required'] !== undefined && field['required'] !== true) problem(w, fat('required'), 'value', 'required is true or left out');
  });
}

function section(w: Walk, path: Path, value: unknown, cap: number, header = false): void {
  node(w, path, value, 1, false, { count: 0, cap, at: path, capped: false, header });
}

function page(w: Walk, path: Path, p: unknown, addresses: Map<string, string>, pageIds: Set<string>, languages: readonly string[], defaultLanguage: string): void {
  const at = (...more: Path) => [...path, ...more];
  if (!isRecord(p)) {
    problem(w, path, 'page', 'a page is { id, address, title, description, picture?, language?, sections }');
    return;
  }
  keys(w, path, p, ['id', 'address', 'title', 'description', 'picture', 'language', 'hideHeader', 'hideFooter', 'sections']);
  const id = p['id'];
  if (pattern(w, at('id'), id, NODE_ID_RE, 'id is letters, digits, "_" and "-", up to 40')) {
    if (pageIds.has(id)) problem(w, at('id'), 'id-twice', 'two pages share this id');
    pageIds.add(id);
  }
  const address = p['address'];
  if (address === undefined && w.rules.addressOptional) {
    // The row's slug, or the address it is served at.
  } else if (!isSiteAddress(address)) problem(w, at('address'), 'address', 'address is lower-case letters, digits and "-", and not a reserved word');
  else if (addresses.has(address)) problem(w, at('address'), 'address-twice', `page ${addresses.get(address)!} has this address`);
  else addresses.set(address, String(id));

  const language = p['language'];
  w.language = defaultLanguage;
  if (language !== undefined) {
    if (typeof language !== 'string' || !languages.includes(language)) problem(w, at('language'), 'language', 'language is one of the site\'s languages');
    else w.language = language;
  }
  word(w, at('title'), p['title'], 'title');
  word(w, at('description'), p['description'], 'description');
  if (p['picture'] !== undefined) picture(w, at('picture'), p['picture']);
  for (const key of ['hideHeader', 'hideFooter']) {
    if (p[key] === undefined) continue;
    if (!w.rules.site) problem(w, at(key), 'profile', `a ${w.profile} page has no site header or footer`);
    else if (p[key] !== true) problem(w, at(key), 'value', `${key} is true or left out`);
  }
  const sections = p['sections'];
  if (!Array.isArray(sections) || sections.length > SITE_CAPS.children) {
    problem(w, at('sections'), 'sections', `sections lists up to ${String(SITE_CAPS.children)} sections`);
    w.language = defaultLanguage;
    return;
  }
  const tree: Tree = { count: 0, cap: SITE_CAPS.nodesPerPage, at: at('sections'), capped: false, header: false };
  sections.forEach((s, i) => node(w, at('sections', i), s, 1, false, tree));
  w.language = defaultLanguage;
}

/** A word's text, plain or in runs, against what it is used for. */
function wordProblems(w: Walk, path: Path, value: unknown, max: number, lines: boolean): void {
  const text = (t: unknown, where: Path, total: { n: number }): void => {
    if (typeof t !== 'string' || t.length === 0) {
      problem(w, where, 'word', 'is text');
      return;
    }
    total.n += t.length;
    if (CONTROL_RE.test(t) || (!lines && LINE_BREAK_RE.test(t)) || (lines && /\t/.test(t))) problem(w, where, 'control-character', 'holds a control character');
    else if (w.rules.noBidi && BIDI_RE.test(t)) problem(w, where, 'bidi', 'holds a direction override');
  };
  const total = { n: 0 };
  if (typeof value === 'string') {
    text(value, path, total);
    if (total.n > 0 && !/\S/.test(value)) problem(w, path, 'blank', 'is only spaces');
  } else if (Array.isArray(value)) {
    if (value.length === 0 || value.length > SITE_CAPS.runs) {
      problem(w, path, 'word', `runs lists 1 to ${String(SITE_CAPS.runs)} runs`);
      return;
    }
    let visible = false;
    value.forEach((run, i) => {
      if (!isRecord(run)) {
        problem(w, [...path, i], 'word', 'a run is { text, strong?, em?, link? }');
        return;
      }
      keys(w, [...path, i], run, ['text', 'strong', 'em', 'link']);
      text(run['text'], [...path, i, 'text'], total);
      if (typeof run['text'] === 'string' && /\S/.test(run['text'])) visible = true;
      for (const mark of ['strong', 'em']) if (run[mark] !== undefined && run[mark] !== true) problem(w, [...path, i, mark], 'value', `${mark} is true or left out`);
      if (run['link'] !== undefined) link(w, [...path, i, 'link'], run['link'], false);
    });
    if (!visible) problem(w, path, 'blank', 'is only spaces');
  } else {
    problem(w, path, 'word', 'a word is text, or runs of text');
    return;
  }
  if (total.n > max) problem(w, path, 'too-long', `is longer than ${String(max)} characters`);
}

/** Read a site document in a profile: the document, or every reason it is not one. */
export function parseSite(json: unknown, options: SiteParseOptions): ParsedSite {
  let value = json;
  if (typeof json === 'string') {
    try {
      value = JSON.parse(json) as unknown;
    } catch {
      return { ok: false, problems: [{ path: '', code: 'not-json', message: 'is not JSON' }], unknown: [] };
    }
  }
  const rules = PROFILE_RULES[options.profile];
  const files = options.files === undefined ? null : options.files instanceof Set ? options.files : new Set(options.files as readonly string[]);
  const w: Walk = {
    rules,
    profile: options.profile,
    lenient: options.mode === 'read',
    options,
    problems: [],
    unknown: [],
    ids: new Set(),
    formIds: new Set(),
    pageLinks: [],
    formLinks: [],
    uses: [],
    language: '',
    files,
  };
  const fail = () => ({ ok: false as const, problems: w.problems, unknown: w.unknown });
  if (!isRecord(value)) {
    problem(w, [], 'document', 'a site document is { v: 2, rev, defaultLanguage, languages, pages, words, … }');
    return fail();
  }
  if (value['v'] !== SITE_VOCABULARY_VERSION) {
    problem(w, ['v'], 'version', 'v is 2');
    return fail();
  }
  const topKeys = ['v', 'rev', 'defaultLanguage', 'languages', 'pages', 'words'];
  if (rules.site) topKeys.push('name', 'home', 'notFound', 'header', 'footer', 'icon', 'logo');
  if (rules.theme) topKeys.push('theme');
  if (rules.marks) topKeys.push('templateWords');
  keys(w, [], value, topKeys);

  const rev = value['rev'];
  if (!Number.isInteger(rev) || (rev as number) < 0 || (rev as number) > 2 ** 31) problem(w, ['rev'], 'rev', 'rev is a whole number from 0');

  // Languages first: every word is read in one of them.
  const languages = value['languages'];
  const okLanguages: string[] = [];
  if (!Array.isArray(languages) || languages.length < rules.languages[0] || languages.length > rules.languages[1])
    problem(w, ['languages'], 'languages', rules.languages[1] === 1 ? 'languages names the one language the page is written in' : `languages lists 1 to ${String(rules.languages[1])} language tags`);
  // The tags are still read when there are too many, so one problem doesn't bring a dozen behind it.
  if (Array.isArray(languages))
    languages.slice(0, SITE_CAPS.languages).forEach((tag, i) => {
      if (typeof tag !== 'string' || !LANGUAGE_RE.test(tag)) problem(w, ['languages', i], 'language', 'is a language tag such as "en" or "ar-EG"');
      else if (okLanguages.includes(tag)) problem(w, ['languages', i], 'language', 'is listed twice');
      else okLanguages.push(tag);
    });
  const defaultLanguage = value['defaultLanguage'];
  if (typeof defaultLanguage !== 'string' || !okLanguages.includes(defaultLanguage)) problem(w, ['defaultLanguage'], 'language', 'defaultLanguage is one of languages');
  const fallback = typeof defaultLanguage === 'string' ? defaultLanguage : '';
  w.language = fallback;

  // Site-wide parts.
  if (rules.site) {
    word(w, ['name'], value['name'], 'title');
    if (value['header'] !== undefined) section(w, ['header'], value['header'], SITE_CAPS.nodesPerChrome, true);
    if (value['footer'] !== undefined) section(w, ['footer'], value['footer'], SITE_CAPS.nodesPerChrome);
    if (value['icon'] !== undefined) picture(w, ['icon'], value['icon']);
    if (value['logo'] !== undefined) picture(w, ['logo'], value['logo']);
  }
  if (rules.theme) {
    const theme = themeProblems(value['theme'], 'theme', w.lenient);
    for (const p of theme.problems) w.problems.push({ ...p, code: 'theme' });
    w.unknown.push(...theme.unknown);
  }

  // Pages.
  const pages = value['pages'];
  const pageIds = new Set<string>();
  if (!Array.isArray(pages) || pages.length < rules.pages[0] || pages.length > rules.pages[1])
    problem(w, ['pages'], 'pages', rules.pages[1] === 1 ? 'pages holds the one page' : `pages lists 1 to ${String(rules.pages[1])} pages`);
  else {
    const addresses = new Map<string, string>();
    pages.forEach((p, i) => page(w, ['pages', i], p, addresses, pageIds, okLanguages, fallback));
  }
  if (rules.site) {
    for (const key of ['home', 'notFound']) {
      const id = value[key];
      if (id === undefined && key === 'notFound') continue;
      if (typeof id !== 'string' || !pageIds.has(id)) problem(w, [key], 'page', `${key} is the id of one of the site's pages`);
    }
  }

  // Links and forms named by id.
  for (const link of w.pageLinks) if (!pageIds.has(link.page)) w.problems.push({ path: link.path, code: 'link-target', message: `no page has the id "${link.page}"` });
  for (const link of w.formLinks) if (!w.formIds.has(link.form)) w.problems.push({ path: link.path, code: 'link-target', message: `no form has the id "${link.form}"` });

  // Words: every language's, then every key used, in the language it is read in.
  const words = value['words'];
  if (!isRecord(words)) problem(w, ['words'], 'words', 'words is { language: { key: word } }');
  else {
    // A key's cap is the smallest of its uses; it may hold line breaks only when every use allows them.
    const byKey = new Map<string, { max: number; lines: boolean }>();
    for (const use of w.uses) {
      const was = byKey.get(use.key);
      byKey.set(use.key, { max: Math.min(was?.max ?? Infinity, SITE_TEXT_MAX[use.use]), lines: (was?.lines ?? true) && use.lines });
    }
    for (const [language, set] of Object.entries(words)) {
      if (!okLanguages.includes(language)) {
        problem(w, ['words', language], 'language', 'is not one of languages');
        continue;
      }
      if (!isRecord(set) || Object.keys(set).length > SITE_CAPS.wordsPerLanguage) {
        problem(w, ['words', language], 'words', `holds { key: word }, up to ${String(SITE_CAPS.wordsPerLanguage)}`);
        continue;
      }
      for (const [key, one] of Object.entries(set)) {
        if (!WORD_KEY_RE.test(key)) {
          problem(w, ['words', language, key], 'word-key', 'is not a word key');
          continue;
        }
        const cap = byKey.get(key) ?? { max: SITE_TEXT_MAX.long, lines: true };
        wordProblems(w, ['words', language, key], one, cap.max, cap.lines);
      }
    }
    for (const use of w.uses) {
      const set = words[use.language];
      if (!isRecord(set) || set[use.key] === undefined) w.problems.push({ path: use.path, code: 'word-missing', message: `"${use.key}" has no words in ${use.language || 'the default language'}` });
    }
  }
  if (rules.marks && value['templateWords'] !== undefined) {
    const list = value['templateWords'];
    if (!Array.isArray(list) || list.length > SITE_CAPS.wordsPerLanguage || list.some((key) => typeof key !== 'string' || !WORD_KEY_RE.test(key))) problem(w, ['templateWords'], 'mark', 'templateWords lists word keys');
  }

  return w.problems.length === 0 ? { ok: true, document: value as unknown as SiteDocument, unknown: w.unknown } : fail();
}

/**
 * One of a lenient read's `unknown` places in a line: the kind, part, key, setting or style value there that this
 * version does not know, and what it knows in its place. `json` is the document the place is in.
 */
export function unknownInWords(json: unknown, path: string): string {
  const steps = path.split('.');
  const last = steps[steps.length - 1] ?? '';
  // Every value along the path, the document first.
  const along: unknown[] = [json];
  for (const step of steps) {
    const at = along[along.length - 1];
    along.push(Array.isArray(at) ? at[Number(step)] : isRecord(at) ? at[step] : undefined);
  }
  const value = along[along.length - 1];
  const parent = along[along.length - 2];
  const shown = typeof value === 'string' ? `"${value.slice(0, 40)}"` : (JSON.stringify(value) ?? 'nothing').slice(0, 40);
  const holder = steps[steps.length - 2];
  if (holder === 'style' || holder === 'tablet' || holder === 'phone') {
    const allowed = (STYLE_VALUES as Record<string, readonly unknown[] | undefined>)[last];
    if (holder === 'style' && (last === 'tablet' || last === 'phone')) return `"${last}" is no style key: a ${last}'s own values go beside "style", as the element's "${last}": { … }, with the same keys`;
    return allowed === undefined ? `"${last}" is no style key; the keys are ${Object.keys(STYLE_VALUES).join(', ')}` : `${last} is one of ${allowed.map(String).join(', ')}, not ${shown}`;
  }
  if (holder === 'motion') {
    const allowed = MOTION_VALUES[last];
    return allowed === undefined ? `"${last}" is no motion; the motions are ${Object.keys(MOTION_VALUES).join(', ')}` : `${last} is one of ${allowed.map(String).join(', ')}, not ${shown}`;
  }
  const owner = along[along.length - 3];
  if (holder === 'settings' && isRecord(owner) && owner['kind'] === 'part' && Object.hasOwn(PART_SPECS, String(owner['part']))) {
    const part = owner['part'] as (typeof SITE_PART_NAMES)[number];
    return `"${last}" is no setting of ${part}; it takes ${partSettingsInWords(part)}`;
  }
  if (isRecord(parent) && typeof parent['kind'] === 'string') {
    if (last === 'kind') return `kind ${shown} is not an element; the kinds are ${SITE_ELEMENT_KINDS.join(', ')}`;
    if (last === 'part') return `part ${shown} is not one of ${SITE_PART_NAMES.join(', ')}`;
    const own = KIND_KEYS[parent['kind']];
    if (own !== undefined) return `a ${parent['kind']} has no "${last}"; its own keys are ${own.length === 0 ? 'none' : own.join(', ')}, beside ${BASE_KEYS.join(', ')}`;
  }
  return `"${last}" is not known here`;
}

/** Every reason a value is not a document in this profile (empty when it is one). */
export function siteProblems(json: unknown, options: SiteParseOptions): SiteProblem[] {
  const parsed = parseSite(json, options);
  return parsed.ok ? [] : parsed.problems;
}
