// SPDX-License-Identifier: MIT
/**
 * A SKIN PACKAGE'S `skin.json`, CHECKED AGAINST AN APP'S CONTRACT.
 *
 * The same function runs in the engine (when the package is attached and each
 * time the shop's config is served) and in the shopper's browser (before a
 * block is drawn), so Studio can say what the browser would refuse.
 *
 * What it holds a skin to:
 *  - the envelope: known keys only, the kit and contract versions it needs;
 *  - tokens: only the shared set, each value in its grammar, AA in both themes;
 *  - faces: a strict grammar, never a family the app owns;
 *  - blocks: nine types, each key typed; every `{hole}` names a prop the slot
 *    is given, of a kind that may go there (text into text nodes only, a
 *    picture only through `src`, a link target only through `to`);
 *  - hosts: only the slot's own, never repeated, never under `each` or `when`,
 *    every required group present;
 *  - limits on depth, size and count;
 *  - pages (kit 1.1): only for an app whose contract shows pages, each a
 *    page document (`page.ts`) at an address no rules screen, route or legal
 *    page goes by, its pictures the package's own files.
 *
 * Every problem names its place ("skin.json › home.featured › c.1: unknown
 * prop `badge`", comp map CD26), so the owner can fix it.
 *
 * Pure.
 */
import { contractProblems, KIT_1_3, PAGES_KIT, reservedFamilies, sameSpec, specDifference, SLOT_ID_RE, type PropSpec, type SkinContract, type SlotSpec } from './contract.js';
import { parseSite, type SiteDocument } from '@adminium/site';

import { isPageAddress, pageProblems, PAGES_MAX, type PageDocument } from './page.js';
import { aaFailures, COLOR_TOKENS, FAMILY_RE, familyKey, needsBothThemes, resolveTokens, SKIN_TOKENS, tokenValueProblem, type ResolvedTokens, type ThemeTokens } from './tokens.js';
import { fitProblem, KIT_VERSION } from './version.js';

/** The nine block types. */
export const BLOCK_TYPES = ['stack', 'row', 'grid', 'heading', 'text', 'image', 'link', 'host', 'icon'] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

/** Container tags a stack, row or grid may be. */
export const CONTAINER_TAGS = ['div', 'section', 'header', 'footer', 'nav', 'article', 'aside', 'address', 'ul', 'ol', 'li'] as const;
/** Tags that may carry an accessible name (`label`). */
export const LABELLED_TAGS: ReadonlySet<string> = new Set(['nav', 'section', 'aside', 'header', 'footer', 'article']);

/** Which keys each block type takes. */
const KEYS: Readonly<Record<BlockType, readonly string[]>> = {
  stack: ['t', 'tag', 'cls', 'c', 'label', 'each', 'as', 'item', 'when', 'on'],
  row: ['t', 'tag', 'cls', 'c', 'label', 'each', 'as', 'item', 'when', 'on'],
  grid: ['t', 'tag', 'cls', 'c', 'label', 'each', 'as', 'item', 'when', 'on'],
  heading: ['t', 'cls', 'text', 'parts', 'level', 'id', 'when'],
  text: ['t', 'cls', 'text', 'parts', 'inline', 'when'],
  image: ['t', 'cls', 'src', 'alt', 'decorative', 'when'],
  link: ['t', 'cls', 'to', 'text', 'parts', 'c', 'label', 'when', 'on'],
  host: ['t', 'name', 'area'],
  icon: ['t', 'cls', 'name', 'when'],
};

/** Limits, shared by the engine and the browser. */
export const LIMITS = {
  depth: 24,
  blocksPerSlot: 2000,
  blocksPerPackage: 6000,
  children: 64,
  parts: 16,
  classes: 4,
  text: 300,
  faces: 8,
  words: 200,
  languages: 16,
  drawnPerSlot: 5000,
  eachDrawn: 200,
} as const;

/** Package files: the data, CSS, fonts, pictures and licence texts. No script, no SVG, no HTML. */
export const ASSET_TYPES: Readonly<Record<string, string>> = {
  json: 'application/json',
  css: 'text/css',
  woff2: 'font/woff2',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  txt: 'text/plain',
};
/** Byte caps per file type, and for the whole package. */
export const SIZE_CAPS = { json: 512 * 1024, css: 64 * 1024, cssTotal: 256 * 1024, woff2: 2 * 1024 * 1024, image: 4 * 1024 * 1024, txt: 64 * 1024, files: 64, total: 20 * 1024 * 1024 } as const;

/** A package path: lower-case folders, a file name, an allowed extension; no `..`. */
export const ASSET_PATH_RE = /^(?:[a-z0-9][a-z0-9_-]{0,31}\/){0,3}[A-Za-z0-9][A-Za-z0-9_-]{0,63}(?:\.[A-Za-z0-9_-]{1,16})*\.(json|css|woff2|png|jpg|jpeg|webp|avif|txt)$/;

/** The file type a package path has, or null when it isn't one a skin may carry. */
export function assetType(path: string): string | null {
  const m = ASSET_PATH_RE.exec(path);
  return m === null ? null : (ASSET_TYPES[m[1] ?? ''] ?? null);
}

/** The cap for one file of this path, in bytes. */
export function sizeCap(path: string): number {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (ext === 'json') return SIZE_CAPS.json;
  if (ext === 'css') return SIZE_CAPS.css;
  if (ext === 'woff2') return SIZE_CAPS.woff2;
  if (ext === 'txt') return SIZE_CAPS.txt;
  return SIZE_CAPS.image;
}

const ENVELOPE_KEYS = ['kit', 'of', 'name', 'defaultLanguage', 'tokens', 'faces', 'words', 'slots', 'styles', 'pages'] as const;
const CLASS_RE = /^[a-z][a-z0-9-]{0,31}$/;
const AREA_RE = /^[a-z][a-z0-9-]{0,23}$/;
const LOOP_RE = /^[a-z][a-zA-Z0-9]{0,15}$/;
const LANG_RE = /^[a-z]{2}(-[A-Z]{2})?$/;
const WORD_KEY_RE = /^[a-zA-Z][a-zA-Z0-9]{0,31}$/;
const SEG_RE = /^[a-zA-Z][a-zA-Z0-9]{0,31}$/;
// Control characters, and the bidi overrides a spoofed line would use.
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/;

// ── the shapes, as checked ───────────────────────────────────────────────────

export interface Part {
  text: string;
  mono?: boolean;
}

export interface Block {
  t: BlockType;
  tag?: string;
  cls?: string;
  c?: Block[];
  text?: string;
  parts?: Part[];
  inline?: boolean;
  level?: number;
  src?: string;
  alt?: string;
  decorative?: boolean;
  to?: string;
  label?: string;
  each?: string;
  as?: string;
  item?: Block | string;
  when?: string;
  on?: 'accent' | 'accent-2';
  name?: string;
  area?: string;
  id?: string;
}

export interface Face {
  family: string;
  file: string;
  weight?: string;
  style?: 'normal' | 'italic';
  unicodeRange?: string;
}

export interface SkinPackage {
  kit: string;
  of: { app: string; contract: string };
  name: string;
  defaultLanguage?: string;
  tokens: { light: ThemeTokens; dark: ThemeTokens };
  faces?: Face[];
  words?: Record<string, Record<string, string>>;
  slots: Record<string, Block>;
  styles?: Record<string, string>;
  /** Kit 1.1: the skin's own pages, by address (shown at the contract's page prefix); kit 1.3: version 1 or site-format pages. */
  pages?: Record<string, PageDocument | SiteDocument>;
}

export interface SkinProblem {
  /** Where: `skin.json › <slot> › c.1 › item`. */
  path: string;
  message: string;
}

export interface ValidateOptions {
  /** Every file the package declares besides skin.json (the manifest's `skin.assets`, or the config's `files`). */
  files?: readonly string[];
  /** Skip the AA check (only the kit's own tests). */
  skipAa?: boolean;
  /**
   * A reader's check (the loader in a shopper's browser): a site-format page's
   * element, part or style a newer kit wrote is kept and skipped when drawn,
   * never a reason to drop the skin. A writer's check (pack, review) refuses it.
   */
  lenient?: boolean;
}

export interface ValidationResult {
  ok: boolean;
  problems: SkinProblem[];
  /** The package as checked, when ok. */
  skin?: SkinPackage;
  /** The tokens with dark's one-value tokens filled, when ok. */
  tokens?: ResolvedTokens;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const ROOT = 'skin.json';
const at = (...parts: (string | number)[]): string => [ROOT, ...parts.map(String)].join(' › ');

// ── templates ────────────────────────────────────────────────────────────────

/** A text template's pieces: literal text and `{path}` holes. `{{` writes `{`. */
export type TemplatePiece = { text: string } | { hole: string[] };

/** A template, read; a string saying what is wrong otherwise. */
export function parseTemplate(source: string): TemplatePiece[] | string {
  const out: TemplatePiece[] = [];
  let literal = '';
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{' && source[i + 1] === '{') {
      literal += '{';
      i++;
      continue;
    }
    if (ch !== '{') {
      literal += ch;
      continue;
    }
    const end = source.indexOf('}', i);
    if (end < 0) return 'has a "{" with no "}" (write "{{" for a brace)';
    const path = source.slice(i + 1, end).split('.');
    if (path.length > 6 || path.some((seg) => !SEG_RE.test(seg))) return `has "{${source.slice(i + 1, end)}}", which is not a prop path`;
    if (literal !== '') out.push({ text: literal });
    literal = '';
    out.push({ hole: path });
    i = end;
  }
  if (literal !== '') out.push({ text: literal });
  return out;
}

/** A whole-value hole (`"{a.b}"`), read; null when the value is anything else. */
export function wholeHole(value: string): string[] | null {
  const parsed = parseTemplate(value);
  return Array.isArray(parsed) && parsed.length === 1 && 'hole' in parsed[0]! ? parsed[0].hole : null;
}

// ── scopes ───────────────────────────────────────────────────────────────────

interface Scope {
  props: Readonly<Record<string, PropSpec>>;
  words: ReadonlySet<string>;
  skinWords: ReadonlySet<string>;
  loops: Readonly<Record<string, PropSpec>>;
  /** Every prop path a slot reads (not through a loop), for `together`. */
  used?: Set<string>;
}

/** The spec a path names in a scope, or why it names nothing. */
function resolve(scope: Scope, path: readonly string[]): PropSpec | string {
  const [root, ...rest] = path;
  if (root === undefined) return 'is empty';
  if (root === 't') {
    if (rest.length !== 1 || !scope.words.has(rest[0] ?? '')) return `names the app's word \`${rest.join('.')}\`, which this slot isn't given`;
    return { kind: 'text' };
  }
  if (root === 'w') {
    if (rest.length !== 1 || !scope.skinWords.has(rest[0] ?? '')) return `names the skin's word \`${rest.join('.')}\`, which its words don't hold`;
    return { kind: 'text' };
  }
  let spec: PropSpec | undefined = scope.loops[root] ?? scope.props[root];
  if (spec === undefined) return `unknown prop \`${path.join('.')}\``;
  if (scope.loops[root] === undefined) scope.used?.add(path.join('.'));
  for (const seg of rest) {
    if (spec.kind === 'image' && ['url', 'alt', 'w', 'h'].includes(seg)) return `reads \`${path.join('.')}\`: a picture is drawn whole, through src`;
    if (spec.kind !== 'object') return `unknown prop \`${path.join('.')}\``;
    const next: PropSpec | undefined = spec.props?.[seg];
    if (next === undefined) return `unknown prop \`${path.join('.')}\``;
    spec = next;
  }
  return spec;
}

/**
 * The spec a hole names inside a slot (the renderer asks, to draw a figure in
 * the app's own face); null when it names nothing.
 */
export function specAt(contract: SkinContract, slot: string, loops: Readonly<Record<string, PropSpec>>, path: readonly string[]): PropSpec | null {
  const spec = contract.slots[slot];
  if (spec === undefined) return null;
  const found = resolve({ props: spec.props, words: new Set(spec.words ?? []), skinWords: new Set(), loops }, path);
  return typeof found === 'string' ? (path[0] === 'w' ? { kind: 'text' } : null) : found;
}

/** Kinds a hole may draw as text. */
const TEXT_KINDS: ReadonlySet<string> = new Set(['text', 'figure', 'enum']);

// ── the check ────────────────────────────────────────────────────────────────

interface Walk {
  contract: SkinContract;
  slot: string;
  spec: SlotSpec;
  problems: SkinProblem[];
  files: ReadonlySet<string> | null;
  blocks: number;
  hosts: Map<string, number>;
  skinWords: ReadonlySet<string>;
}

/** Check one block and its children. `guarded` is true under `each` or `when`. */
function walk(w: Walk, b: unknown, path: (string | number)[], scope: Scope, depth: number, guarded: boolean, parent: Block | null): void {
  const here = at(w.slot, ...path);
  const problem = (message: string) => w.problems.push({ path: here, message });
  if (depth > LIMITS.depth) {
    problem(`nests deeper than ${String(LIMITS.depth)}`);
    return;
  }
  if (!isRecord(b)) {
    problem('must be a block');
    return;
  }
  w.blocks++;
  const t = b['t'];
  if (!(BLOCK_TYPES as readonly string[]).includes(t as string)) {
    problem(`block type "${String(t)}" isn't allowed`);
    return;
  }
  const type = t as BlockType;
  for (const key of Object.keys(b)) if (!KEYS[type].includes(key)) problem(`key "${key}" isn't allowed on ${type}`);

  // A list item sits right under a list, and a list holds only items.
  const tag = b['tag'];
  if (tag !== undefined) {
    if (!['stack', 'row', 'grid'].includes(type) || !(CONTAINER_TAGS as readonly string[]).includes(tag as string)) problem(`tag "${String(tag)}" isn't allowed`);
  }
  const parentList = parent !== null && (parent.tag === 'ul' || parent.tag === 'ol');
  if (tag === 'li' && !parentList) problem('an li sits directly in a ul or ol');
  if (parentList && tag !== 'li') problem('a ul or ol holds only li blocks');

  if (b['cls'] !== undefined) {
    const names = typeof b['cls'] === 'string' ? b['cls'].split(/\s+/).filter(Boolean) : null;
    if (names === null || names.length > LIMITS.classes || names.some((n) => !CLASS_RE.test(n))) problem(`cls: one string of up to ${String(LIMITS.classes)} class names separated by spaces, like "card hero-pic" (never a list)`);
  }

  if (b['label'] !== undefined && type !== 'link' && !LABELLED_TAGS.has(String(tag ?? 'div'))) problem('label only names a nav, section, aside, header, footer, article or link');
  if (b['on'] !== undefined && b['on'] !== 'accent' && b['on'] !== 'accent-2') problem('on is accent or accent-2');
  if (b['level'] !== undefined && (typeof b['level'] !== 'number' || !Number.isInteger(b['level']) || b['level'] < 1 || b['level'] > 6)) problem('level is 1 to 6');
  if (type === 'heading' && b['level'] === undefined) problem('a heading needs a level');
  if (b['inline'] !== undefined && typeof b['inline'] !== 'boolean') problem('inline is true or false');
  if (b['decorative'] !== undefined && b['decorative'] !== true) problem('decorative is true');

  // `when`: a path, `!path`, or `path=value`.
  let whenGuard = false;
  if (b['when'] !== undefined) {
    whenGuard = true;
    const m = typeof b['when'] === 'string' ? /^(!?)([a-zA-Z][a-zA-Z0-9.]*)(?:=([a-z0-9-]{1,32}))?$/.exec(b['when']) : null;
    if (m === null) problem('when is a prop path, "!path" or "path=value"');
    else {
      const spec = resolve(scope, (m[2] ?? '').split('.'));
      if (typeof spec === 'string') problem(`when ${spec}`);
      else if (m[3] !== undefined && spec.kind === 'enum' && !(spec.values ?? []).includes(m[3])) problem(`when compares with "${m[3]}", which ${m[2] ?? ''} never is`);
      else if (m[3] !== undefined && !['enum', 'text'].includes(spec.kind)) problem('when compares only a text or an enum');
    }
  }

  // Text: a template, or one hole naming rich text.
  const template = (key: string, value: unknown, allowRich: boolean) => {
    if (typeof value !== 'string') {
      problem(`${key} must be text`);
      return;
    }
    if (value.length > LIMITS.text) problem(`${key} is longer than ${String(LIMITS.text)} characters`);
    if (CONTROL_RE.test(value)) problem(`${key} holds a control character`);
    const pieces = parseTemplate(value);
    if (typeof pieces === 'string') {
      problem(`${key} ${pieces}`);
      return;
    }
    for (const piece of pieces) {
      if (!('hole' in piece)) continue;
      const spec = resolve(scope, piece.hole);
      if (typeof spec === 'string') problem(spec);
      // The title is drawn once, as the heading; a label or alt may still name it (an accessible name, not text on the page).
      else if (spec.heading !== undefined && key === 'text' && (type !== 'heading' || b['level'] !== spec.heading || pieces.length !== 1)) problem(`{${piece.hole.join('.')}} is the page's title: draw it alone as a level-${String(spec.heading)} heading`);
      else if (spec.kind === 'rich') {
        if (!allowRich || pieces.length !== 1) problem(`{${piece.hole.join('.')}} is rich text: a text block's text, alone`);
      } else if (!TEXT_KINDS.has(spec.kind)) problem(`{${piece.hole.join('.')}} is ${spec.kind === 'image' ? 'a picture (use src)' : `a ${spec.kind}`}, not text`);
    }
  };
  if (b['text'] !== undefined) template('text', b['text'], type === 'text');
  if (b['alt'] !== undefined) template('alt', b['alt'], false);
  if (b['label'] !== undefined) template('label', b['label'], false);
  if (b['parts'] !== undefined) {
    if (!Array.isArray(b['parts']) || b['parts'].length === 0 || b['parts'].length > LIMITS.parts) problem(`parts lists 1 to ${String(LIMITS.parts)} runs`);
    else
      b['parts'].forEach((part, i) => {
        if (!isRecord(part) || Object.keys(part).some((k) => k !== 'text' && k !== 'mono') || (part['mono'] !== undefined && typeof part['mono'] !== 'boolean')) {
          w.problems.push({ path: at(w.slot, ...path, `parts.${String(i)}`), message: 'a run is { text, mono? }' });
        } else template(`parts.${String(i)}`, part['text'], false);
      });
    if (b['text'] !== undefined) problem('text and parts don\'t go together');
  }
  if ((type === 'heading' || type === 'text') && b['text'] === undefined && b['parts'] === undefined) problem(`a ${type} needs text or parts`);

  // A picture: one image prop, or a declared asset.
  if (type === 'image') {
    const src = b['src'];
    if (typeof src !== 'string') problem('an image needs src');
    else if (src.startsWith('asset:')) {
      const file = src.slice('asset:'.length);
      if (assetType(file)?.startsWith('image/') !== true) problem(`src names "${file}", which is not a picture file`);
      else if (w.files !== null && !w.files.has(file)) problem(`src names "${file}", which the package doesn't declare`);
      if (b['alt'] === undefined && b['decorative'] !== true) problem('a picture of the package needs alt, or decorative: true');
    } else {
      const hole = wholeHole(src);
      const spec = hole === null ? 'src is "{prop}" naming a picture, or "asset:<file>"' : resolve(scope, hole);
      if (typeof spec === 'string') problem(spec);
      else if (spec.kind !== 'image') problem(`src {${hole?.join('.') ?? ''}} is a ${spec.kind}, not a picture`);
      else if (spec.optional === true && !whenGuard) problem(`src {${hole?.join('.') ?? ''}} may be empty: put the image under when`);
    }
  }

  // A link: a literal route id, or one prop naming a route, a target or an anchor.
  if (type === 'link') {
    const to = b['to'];
    if (typeof to !== 'string') problem('a link needs to');
    else if (to.includes('{')) {
      const hole = wholeHole(to);
      const spec = hole === null ? 'to is a route id, or "{prop}" alone' : resolve(scope, hole);
      if (typeof spec === 'string') problem(spec);
      else if (!['route', 'target', 'anchor'].includes(spec.kind)) problem(`to {${hole?.join('.') ?? ''}} is a ${spec.kind}, not a link target`);
    } else if (!w.contract.routes.includes(to)) problem(`to "${to}" is not a route this app has`);
    if (b['text'] === undefined && b['parts'] === undefined && b['c'] === undefined) problem('a link needs words: text, parts or blocks');
  }

  // An icon: a literal from the app's set, or an icon prop.
  if (type === 'icon') {
    const name = b['name'];
    if (typeof name !== 'string') problem('an icon needs name');
    else if (name.includes('{')) {
      const hole = wholeHole(name);
      const spec = hole === null ? 'name is an icon id, or "{prop}" alone' : resolve(scope, hole);
      if (typeof spec === 'string') problem(spec);
      else if (spec.kind !== 'icon') problem(`name {${hole?.join('.') ?? ''}} is a ${spec.kind}, not an icon`);
    } else if (!(w.contract.icons ?? []).includes(name)) problem(`icon "${name}" is not one this app draws`);
  }

  // An anchor id on a heading.
  if (b['id'] !== undefined) {
    const id = b['id'];
    if (typeof id !== 'string') problem('id must be text');
    else if (id.includes('{')) {
      const hole = wholeHole(id);
      const spec = hole === null ? 'id is a name, or "{prop}" alone' : resolve(scope, hole);
      if (typeof spec === 'string') problem(spec);
      else if (spec.kind !== 'anchor') problem(`id {${hole?.join('.') ?? ''}} is a ${spec.kind}, not an anchor`);
    } else if (!CLASS_RE.test(id)) problem('id is a name like "who-we-are"');
  }

  // A host: this slot's, once, never conditional.
  if (type === 'host') {
    const name = b['name'];
    if (typeof name !== 'string' || !(w.spec.hosts ?? []).includes(name)) problem(`host "${String(name)}" can't be placed in ${w.slot}`);
    else {
      w.hosts.set(name, (w.hosts.get(name) ?? 0) + 1);
      if ((w.hosts.get(name) ?? 0) > 1) problem(`host "${name}" is placed twice`);
      if (guarded) problem(`host "${name}" sits under each or when: the app's own controls are always drawn`);
    }
    if (b['area'] !== undefined && (typeof b['area'] !== 'string' || !AREA_RE.test(b['area']))) problem('area is a grid area name like "search"');
    if (parent?.t === 'link') problem('a host never sits inside a link');
  }

  // Children, and lists.
  const hasEach = b['each'] !== undefined;
  if (b['c'] !== undefined) {
    if (!['stack', 'row', 'grid', 'link'].includes(type) || !Array.isArray(b['c']) || b['c'].length > LIMITS.children) problem(`c lists up to ${String(LIMITS.children)} blocks`);
    else if (hasEach) problem('a block repeats item for each, or holds c, not both');
    else b['c'].forEach((child, i) => walk(w, child, [...path, `c.${String(i)}`], scope, depth + 1, guarded || whenGuard, b as unknown as Block));
  }
  if (type === 'link' && Array.isArray(b['c']) && containsType(b['c'], 'link')) problem('a link never holds another link');
  if (hasEach) {
    const each = b['each'];
    const spec = typeof each === 'string' ? resolve(scope, each.split('.')) : 'each is a prop path';
    const loop = b['as'] ?? 'item';
    if (typeof spec === 'string') problem(`each ${spec}`);
    else if (spec.kind !== 'list' || spec.of === undefined) problem(`each ${String(each)} is a ${spec.kind}, not a list`);
    else if (typeof loop !== 'string' || !LOOP_RE.test(loop) || loop === 't' || loop === 'w' || loop in w.spec.props) problem('as is a short loop name that is not a prop, t or w');
    else {
      const item = b['item'];
      if (typeof item === 'string') {
        const target = item.startsWith('@') ? item.slice(1) : '';
        const reused = w.contract.slots[target];
        if (reused?.reusable !== true) problem(`item "${item}" is not a slot that can be reused`);
        else if (target === w.slot) problem(`item "${item}" draws the slot inside itself`);
        else if (!sameSpec(reused.props['item'], spec.of)) problem(`item "${item}" is drawn from ${String(each)}, whose elements are not that slot's item: ${specDifference(reused.props['item'], spec.of) ?? 'they differ'}`);
      } else if (item === undefined) problem('each needs an item');
      else walk(w, item, [...path, 'item'], { ...scope, loops: { ...scope.loops, [loop]: spec.of } }, depth + 1, true, b as unknown as Block);
    }
  } else if (b['item'] !== undefined || b['as'] !== undefined) problem('item and as go with each');
}

function containsType(blocks: unknown[], type: string): boolean {
  return blocks.some((b) => isRecord(b) && (b['t'] === type || (Array.isArray(b['c']) && containsType(b['c'], type)) || (isRecord(b['item']) && containsType([b['item']], type))));
}

/** Check a `skin.json` against an app's contract. */
export function validateSkin(input: unknown, contract: SkinContract, options: ValidateOptions = {}): ValidationResult {
  const problems: SkinProblem[] = [];
  const problem = (path: string, message: string) => problems.push({ path, message });
  const contractIssues = contractProblems(contract);
  if (contractIssues.length > 0) return { ok: false, problems: contractIssues.map((p) => ({ path: `contract › ${p.path}`, message: p.message })) };
  if (!isRecord(input)) return { ok: false, problems: [{ path: ROOT, message: 'must be an object' }] };
  for (const key of Object.keys(input)) if (!(ENVELOPE_KEYS as readonly string[]).includes(key)) problem(at(key), 'unknown key');

  // Versions first: a skin for another app or kit is refused before anything else is read. The skin must fit
  // the kit this code speaks and the kit the app's contract says it was built with (its own browser checks again).
  const kitProblem =
    typeof input['kit'] === 'string'
      ? (fitProblem('the skin\'s kit', KIT_VERSION, input['kit']) ?? fitProblem('the skin\'s kit', contract.kit, input['kit']))
      : 'kit is the kit version the skin is written for, such as "1.0"';
  if (kitProblem !== null) return { ok: false, problems: [{ path: at('kit'), message: kitProblem }] };
  const of = input['of'];
  if (!isRecord(of) || typeof of['app'] !== 'string' || typeof of['contract'] !== 'string') return { ok: false, problems: [{ path: at('of'), message: 'of is { app, contract }' }] };
  if (of['app'] !== contract.app) return { ok: false, problems: [{ path: at('of', 'app'), message: `this skin is for "${of['app']}", not "${contract.app}"` }] };
  const fit = fitProblem('the skin\'s contract', contract.contract, of['contract']);
  if (fit !== null) return { ok: false, problems: [{ path: at('of', 'contract'), message: fit }] };

  const files = options.files === undefined ? null : new Set(options.files);
  if (files !== null) for (const file of files) if (assetType(file) === null) problem(at('files'), `"${file}" is not a file a skin may carry`);

  if (typeof input['name'] !== 'string' || input['name'].trim() === '' || input['name'].length > 60 || CONTROL_RE.test(input['name'])) problem(at('name'), 'name is plain text, up to 60 characters');

  // Words of the skin's own, per language.
  const skinWords = new Set<string>();
  const words = input['words'];
  if (words !== undefined) {
    const lang = input['defaultLanguage'];
    if (typeof lang !== 'string' || !LANG_RE.test(lang)) problem(at('defaultLanguage'), 'defaultLanguage is a language tag such as "en" or "de-DE"');
    if (!isRecord(words) || Object.keys(words).length > LIMITS.languages) problem(at('words'), 'words maps languages to { key: text }');
    else {
      for (const [language, entries] of Object.entries(words)) {
        if (!LANG_RE.test(language)) problem(at('words', language), 'is not a language tag');
        if (!isRecord(entries) || Object.keys(entries).length > LIMITS.words) {
          problem(at('words', language), `maps up to ${String(LIMITS.words)} keys to text`);
          continue;
        }
        for (const [key, value] of Object.entries(entries)) {
          if (!WORD_KEY_RE.test(key)) problem(at('words', language, key), 'is not a word key');
          if (typeof value !== 'string' || value.length > LIMITS.text || CONTROL_RE.test(value)) problem(at('words', language, key), `is plain text up to ${String(LIMITS.text)} characters`);
        }
      }
      const base = typeof lang === 'string' && isRecord(words[lang]) ? words[lang] : null;
      if (base === null) problem(at('words'), 'words needs the default language');
      else for (const key of Object.keys(base)) skinWords.add(key);
    }
  } else if (input['defaultLanguage'] !== undefined && (typeof input['defaultLanguage'] !== 'string' || !LANG_RE.test(input['defaultLanguage']))) problem(at('defaultLanguage'), 'is a language tag');

  // Faces: a strict grammar; never a family the app owns.
  const reserved = reservedFamilies(contract);
  const declared = new Set<string>();
  const faces = input['faces'];
  if (faces !== undefined) {
    if (!Array.isArray(faces) || faces.length > LIMITS.faces) problem(at('faces'), `faces lists up to ${String(LIMITS.faces)} faces`);
    else
      faces.forEach((face, i) => {
        const here = at('faces', i);
        if (!isRecord(face) || Object.keys(face).some((k) => !['family', 'file', 'weight', 'style', 'unicodeRange'].includes(k))) {
          problem(here, 'a face is { family, file, weight?, style?, unicodeRange? }');
          return;
        }
        const family = face['family'];
        if (typeof family === 'string' && reserved.has(familyKey(family))) problem(here, `"${family}" is a family the app owns: a skin may name it but never bring its own`);
        else if (typeof family !== 'string' || !FAMILY_RE.test(family) || family.length > 40) problem(here, 'family is letters, digits and single spaces');
        else declared.add(family);
        const file = face['file'];
        if (typeof file !== 'string' || !file.startsWith('fonts/') || !file.endsWith('.woff2') || assetType(file) === null) problem(here, 'file is a fonts/*.woff2 file of the package');
        else if (files !== null && !files.has(file)) problem(here, `file "${file}" is not declared by the package`);
        if (face['weight'] !== undefined && (typeof face['weight'] !== 'string' || !/^[1-9]00( [1-9]00)?$/.test(face['weight']))) problem(here, 'weight is "400" or a range such as "200 800"');
        if (face['style'] !== undefined && face['style'] !== 'normal' && face['style'] !== 'italic') problem(here, 'style is normal or italic');
        if (face['unicodeRange'] !== undefined && (typeof face['unicodeRange'] !== 'string' || !/^U\+[0-9A-F?]{1,6}(-[0-9A-F]{1,6})?(, ?U\+[0-9A-F?]{1,6}(-[0-9A-F]{1,6})?){0,31}$/.test(face['unicodeRange']))) problem(here, 'unicodeRange is a list such as "U+0000-00FF, U+0131"');
      });
  }

  // Tokens: the shared set, typed, both themes, AA.
  const tokens = input['tokens'];
  let resolved: ResolvedTokens | undefined;
  if (!isRecord(tokens) || !isRecord(tokens['light']) || !isRecord(tokens['dark']) || Object.keys(tokens).length !== 2) problem(at('tokens'), 'tokens is { light, dark }');
  else {
    for (const theme of ['light', 'dark'] as const) {
      const set = tokens[theme] as Record<string, unknown>;
      for (const [token, value] of Object.entries(set)) {
        if (!(SKIN_TOKENS as readonly string[]).includes(token)) {
          problem(at('tokens', theme, token), 'is not a token a skin may set');
          continue;
        }
        const issue = tokenValueProblem(token, value, declared, reserved);
        if (issue !== null) problem(at('tokens', theme, token), issue);
      }
      for (const token of [...COLOR_TOKENS, '--shadow-color'] as const) if (set[token] === undefined) problem(at('tokens', theme), `needs ${token}`);
    }
    for (const token of Object.keys(tokens['dark'] as object)) if (!needsBothThemes(token) && (tokens['light'] as Record<string, unknown>)[token] === undefined) problem(at('tokens', 'dark', token), 'is set in dark only');
    if (problems.length === 0) {
      resolved = resolveTokens(tokens as unknown as SkinPackage['tokens']);
      if (options.skipAa !== true) {
        for (const pair of aaFailures(resolved, { pairs: contract.aaPairs ?? [], derived: contract.derived ?? {} })) {
          problem(at('tokens', pair.theme), `${pair.fg} on ${pair.on} is ${pair.ratio.toFixed(2)}:1; it needs ${String(pair.need)}:1`);
        }
      }
    }
  }

  // Slots.
  const slots = input['slots'];
  let total = 0;
  if (!isRecord(slots)) problem(at('slots'), 'slots maps slot ids to a block');
  else
    for (const [slot, tree] of Object.entries(slots)) {
      const spec = contract.slots[slot];
      if (!SLOT_ID_RE.test(slot) || spec === undefined) {
        problem(at(slot), `"${slot}" is not a slot of ${contract.app}`);
        continue;
      }
      const w: Walk = { contract, slot, spec, problems, files, blocks: 0, hosts: new Map(), skinWords };
      const used = new Set<string>();
      const scope: Scope = { props: spec.props, words: new Set(spec.words ?? []), skinWords, loops: {}, used };
      walk(w, tree, [], scope, 0, false, null);
      for (const group of spec.together ?? []) {
        const shown = group.filter((p) => used.has(p) || [...used].some((u) => u.startsWith(`${p}.`)));
        if (shown.length > 0 && shown.length < group.length) problem(at(slot), `shows ${shown.map((p) => `{${p}}`).join(', ')} without ${group.filter((p) => !shown.includes(p)).map((p) => `{${p}}`).join(', ')}: they go together`);
      }
      if (w.blocks > LIMITS.blocksPerSlot) problem(at(slot), `has ${String(w.blocks)} blocks; a slot holds up to ${String(LIMITS.blocksPerSlot)}`);
      total += w.blocks;
      for (const group of spec.requiredHosts ?? []) {
        if (!group.some((host) => w.hosts.has(host))) problem(at(slot), `needs the host ${group.map((h) => `"${h}"`).join(' or ')}`);
      }
    }
  if (total > LIMITS.blocksPerPackage) problem(at('slots'), `has ${String(total)} blocks; a package holds up to ${String(LIMITS.blocksPerPackage)}`);

  // Styles: one CSS file per slot the skin fills.
  const styles = input['styles'];
  if (styles !== undefined) {
    if (!isRecord(styles)) problem(at('styles'), 'styles maps slot ids to css files');
    else
      for (const [slot, file] of Object.entries(styles)) {
        if (!isRecord(slots) || !(slot in slots)) problem(at('styles', slot), 'styles a slot the skin doesn\'t fill');
        if (typeof file !== 'string' || !file.endsWith('.css') || assetType(file) === null) problem(at('styles', slot), 'is a .css file of the package');
        else if (files !== null && !files.has(file)) problem(at('styles', slot), `"${file}" is not declared by the package`);
      }
  }

  // Pages (kit 1.1): for an app that shows them, each a page document of the skin's own.
  const pages = input['pages'];
  if (pages !== undefined) {
    if (fitProblem('pages', String(input['kit']), PAGES_KIT) !== null) problem(at('pages'), `pages need kit ${PAGES_KIT}: say "kit": "${PAGES_KIT}"`);
    else if (contract.pages === undefined) problem(at('pages'), `${contract.app} shows no pages of a skin`);
    else if (!isRecord(pages) || Object.keys(pages).length > PAGES_MAX) problem(at('pages'), `pages maps up to ${String(PAGES_MAX)} addresses to a page`);
    else {
      const addresses = Object.keys(pages);
      // Never at an address the app's own screens and routes go by: a page can't pass for one.
      const taken = new Set([...contract.routes, ...contract.screens.rules, ...contract.screens.bare]);
      for (const [address, page] of Object.entries(pages)) {
        if (!isPageAddress(address) || taken.has(address)) {
          problem(at('pages', address), 'is not an address a page may have (lower-case words and dashes; never a route, a screen, a legal page or a sign-in)');
          continue;
        }
        const sitePage = isRecord(page) && page['v'] === 2;
        if (sitePage && fitProblem('site-format pages', String(input['kit']), KIT_1_3) !== null) {
          problem(at('pages', address), `a site-format page needs kit ${KIT_1_3}: say "kit": "${KIT_1_3}"`);
          continue;
        }
        const issues = sitePage
          ? (() => {
              const parsed = parseSite(page, { profile: 'skin', mode: options.lenient === true ? 'read' : 'write', routes: contract.routes, addresses, ...(files === null ? {} : { files }) });
              return parsed.ok ? [] : parsed.problems;
            })()
          : pageProblems(page, { kind: 'skin', routes: contract.routes, addresses, ...(files === null ? {} : { files }) });
        for (const issue of issues) {
          problem(at('pages', address, ...(issue.path === '' ? [] : [issue.path])), issue.message);
        }
      }
    }
  }

  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, problems: [], skin: input as unknown as SkinPackage, ...(resolved === undefined ? {} : { tokens: resolved }) };
}
