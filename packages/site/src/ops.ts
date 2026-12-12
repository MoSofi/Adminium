// SPDX-License-Identifier: MIT
/**
 * CHANGING A SITE DOCUMENT: operations, their inverses, and the save.
 *
 * Five primitive operations change a document, and each one, applied, gives
 * back the primitive that undoes it exactly:
 * - `insert` an item (a page, a section, an element) into a list at an index;
 * - `remove` a page or a node;
 * - `move` a page or a node to a list and an index (read after it is taken out);
 * - `set` one key of the site, a page or a node (no `value`: the key is taken away);
 * - `word` one word of one language (`null`: taken away).
 * Setting the site's `languages` gives a language added words of its own
 * (empty until written), and takes a language's words away with it.
 * Two more are made of them: `duplicate` (a copy beside the node, with new ids
 * the caller gives, and new word keys when it gives those too, so editing the
 * copy leaves the original's words alone) and `wrap` (siblings in a new stack
 * or grid).
 *
 * A save is `{ baseRev, ops }`: refused whole when `baseRev` isn't the
 * document's `rev`, when an operation's target or list is gone, or when the
 * document it makes has problems or knows less than before (a new unknown) —
 * every result is read again by `parseSite` before it is stored or drawn. A
 * save that goes through moves `rev` by one.
 *
 * The assistant's operations (`writer: 'ai'`) put `ai: true` on what they
 * add or change, as primitives of their own, so an undo takes the mark back
 * with the change; it can never take a mark away. Anyone's edit of a node or a
 * word that came with a template ends its `origin: "template"`. An `undo` save
 * applies the primitives as they are: it is for the canvas's own undo stack,
 * never a tool the assistant holds.
 *
 * Pure: the document given is never changed.
 */
import type { SiteDocument, SiteNode, SitePage, Word, WordKey } from './document.js';
import { LANGUAGE_RE, NODE_ID_RE, WORD_KEY_RE } from './links.js';
import { parseSite, unknownInWords, type SiteParseOptions, type SiteProblem } from './parse.js';
import { PROFILE_RULES } from './profiles.js';
import { childrenOf, findNode, nodesOf } from './walk.js';
import { nodeWordKeys, renameNodeWordKeys } from './words.js';

/** A list an item goes into: the site's pages, a page's sections, a node's children. */
export type SitePlace = { pages: true } | { page: string } | { node: string };
/** A page or a node, by id. */
export type SiteItemRef = { page: string } | { node: string };
/** What a `set` changes one key of. */
export type SiteTarget = { site: true } | SiteItemRef;

export type SitePrimitive =
  | { op: 'insert'; into: SitePlace; index: number; item: SitePage | SiteNode }
  | { op: 'remove'; target: SiteItemRef }
  | { op: 'move'; target: SiteItemRef; into: SitePlace; index: number }
  | { op: 'set'; target: SiteTarget; key: string; value?: unknown }
  | { op: 'word'; language: string; key: WordKey; value: Word | null };

export type SiteOp =
  | SitePrimitive
  | { op: 'duplicate'; target: { node: string }; ids: Record<string, string>; keys?: Record<string, string> }
  | { op: 'wrap'; ids: string[]; wrapper: { id: string; kind: 'stack' | 'grid' } & Record<string, unknown> };

export interface SiteSave {
  baseRev: number;
  ops: SiteOp[];
}

export interface SiteSaveOptions extends Omit<SiteParseOptions, 'mode'> {
  /** Who is writing: the assistant's changes carry its mark. Default `person`. */
  writer?: 'person' | 'ai';
  /** Apply primitives as given, adding nothing (the canvas's undo and redo). */
  undo?: boolean;
}

export type SiteSaveResult =
  | { ok: true; document: SiteDocument; applied: SitePrimitive[]; inverse: SitePrimitive[] }
  | { ok: false; code: SiteOpCode; message: string; op?: number; problems?: SiteProblem[] };

export type SiteOpCode = 'save' | 'rev' | 'base' | 'shape' | 'gone' | 'index' | 'key' | 'chrome' | 'cycle' | 'mark' | 'cap' | 'problems' | 'unknown';

/** The most operations one save may carry. */
export const SITE_OPS_MAX = 500;

/** Keys a `set` never changes: structure has operations of its own. */
const FIXED_KEYS = {
  site: new Set(['v', 'rev', 'pages', 'words']),
  page: new Set(['id', 'sections']),
  node: new Set(['id', 'kind', 'children']),
};
const SET_KEY_RE = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
const FORBIDDEN_KEYS = new Set(['constructor', 'prototype']);

class Refusal extends Error {
  constructor(
    readonly code: SiteOpCode,
    message: string,
  ) {
    super(message);
  }
}

const refuse = (code: SiteOpCode, message: string): never => {
  throw new Refusal(code, message);
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const clone = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));
const isIndex = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

// ── shapes ───────────────────────────────────────────────────────────────────

function isPlace(value: unknown): value is SitePlace {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  if (keys[0] === 'pages') return value['pages'] === true;
  return (keys[0] === 'page' || keys[0] === 'node') && typeof value[keys[0]] === 'string';
}

function isItemRef(value: unknown): value is SiteItemRef {
  return isPlace(value) && !('pages' in value);
}

function isTarget(value: unknown): value is SiteTarget {
  return isItemRef(value) || (isRecord(value) && Object.keys(value).length === 1 && value['site'] === true);
}

function isIdMap(value: unknown, re: RegExp): value is Record<string, string> {
  return isRecord(value) && Object.entries(value).every(([key, to]) => typeof to === 'string' && re.test(to) && re.test(key));
}

/** Whether a value is an operation this version knows, by shape (what it names is checked as it applies). */
export function isSiteOp(value: unknown): value is SiteOp {
  if (!isRecord(value)) return false;
  const has = (...keys: string[]) => Object.keys(value).every((key) => key === 'op' || keys.includes(key));
  switch (value['op']) {
    case 'insert':
      return has('into', 'index', 'item') && isPlace(value['into']) && isIndex(value['index']) && isRecord(value['item']) && typeof value['item']['id'] === 'string';
    case 'remove':
      return has('target') && isItemRef(value['target']);
    case 'move':
      return has('target', 'into', 'index') && isItemRef(value['target']) && isPlace(value['into']) && isIndex(value['index']);
    case 'set':
      return has('target', 'key', 'value') && isTarget(value['target']) && typeof value['key'] === 'string';
    case 'word':
      return (
        has('language', 'key', 'value') &&
        typeof value['language'] === 'string' &&
        typeof value['key'] === 'string' &&
        (value['value'] === null || typeof value['value'] === 'string' || Array.isArray(value['value']))
      );
    case 'duplicate':
      return has('target', 'ids', 'keys') && isItemRef(value['target']) && 'node' in value['target'] && isIdMap(value['ids'], NODE_ID_RE) && (value['keys'] === undefined || isIdMap(value['keys'], WORD_KEY_RE));
    case 'wrap':
      return (
        has('ids', 'wrapper') &&
        Array.isArray(value['ids']) &&
        value['ids'].length > 0 &&
        value['ids'].every((id) => typeof id === 'string') &&
        isRecord(value['wrapper']) &&
        typeof value['wrapper']['id'] === 'string' &&
        (value['wrapper']['kind'] === 'stack' || value['wrapper']['kind'] === 'grid') &&
        !('children' in value['wrapper'])
      );
    default:
      return false;
  }
}

// ── finding things ───────────────────────────────────────────────────────────

interface Located {
  list: unknown[];
  index: number;
  item: Record<string, unknown>;
  /** The list it sits in, as a place. */
  place: SitePlace;
}

function pageOf(doc: SiteDocument, id: string): SitePage {
  return doc.pages.find((page) => page.id === id) ?? refuse('gone', `no page "${id}"`);
}

function nodeOf(doc: SiteDocument, id: string): SiteNode {
  return findNode(doc, id)?.node ?? refuse('gone', `no node "${id}"`);
}

/** The list a place names. */
function listOf(doc: SiteDocument, place: SitePlace): unknown[] {
  if ('pages' in place) return doc.pages;
  if ('page' in place) return pageOf(doc, place.page).sections;
  return childrenOf(nodeOf(doc, place.node)) ?? refuse('shape', `node "${place.node}" holds no children`);
}

/** Where a page or a node sits. The site's header and footer sit in no list: `set` them. */
function locate(doc: SiteDocument, ref: SiteItemRef): Located {
  if ('page' in ref) {
    const index = doc.pages.findIndex((page) => page.id === ref.page);
    if (index < 0) refuse('gone', `no page "${ref.page}"`);
    return { list: doc.pages, index, item: doc.pages[index] as unknown as Record<string, unknown>, place: { pages: true } };
  }
  const found = findNode(doc, ref.node) ?? refuse('gone', `no node "${ref.node}"`);
  if (found.parent === null) {
    if ('chrome' in found.home) return refuse('chrome', `the site's ${found.home.chrome} is set, not moved or removed`);
    const page = found.home.page;
    return { list: pageOf(doc, page).sections, index: found.index, item: found.node as unknown as Record<string, unknown>, place: { page } };
  }
  return { list: childrenOf(found.parent)!, index: found.index, item: found.node as unknown as Record<string, unknown>, place: { node: found.parent.id } };
}

/** Every id in a node's tree. */
function idsIn(node: SiteNode): string[] {
  const out = [node.id];
  for (const child of childrenOf(node) ?? []) out.push(...idsIn(child));
  return out;
}

/** Each node of a tree, the root first. */
function eachNode(node: SiteNode, visit: (node: SiteNode) => void): void {
  visit(node);
  for (const child of childrenOf(node) ?? []) eachNode(child, visit);
}

// ── the primitives ───────────────────────────────────────────────────────────

/** Applies one primitive to `doc` (changed in place) and returns the primitive that undoes it. */
function applyPrimitive(doc: SiteDocument, op: SitePrimitive): SitePrimitive {
  switch (op.op) {
    case 'insert': {
      const list = listOf(doc, op.into);
      if (op.index > list.length) refuse('index', `index ${String(op.index)} is past the end (${String(list.length)})`);
      list.splice(op.index, 0, clone(op.item));
      const id = op.item.id;
      return { op: 'remove', target: 'pages' in op.into ? { page: id } : { node: id } };
    }
    case 'remove': {
      const at = locate(doc, op.target);
      at.list.splice(at.index, 1);
      return { op: 'insert', into: at.place, index: at.index, item: at.item as unknown as SitePage | SiteNode };
    }
    case 'move': {
      const at = locate(doc, op.target);
      if (('page' in op.target) !== ('pages' in op.into)) refuse('shape', 'a page moves among pages, a node among sections and children');
      if ('node' in op.into && idsIn(at.item as unknown as SiteNode).includes(op.into.node)) refuse('cycle', 'a node can not move into itself');
      const list = listOf(doc, op.into);
      const sameList = list === at.list;
      if (op.index > list.length - (sameList ? 1 : 0)) refuse('index', `index ${String(op.index)} is past the end`);
      at.list.splice(at.index, 1);
      list.splice(op.index, 0, at.item);
      return { op: 'move', target: op.target, into: at.place, index: at.index };
    }
    case 'set': {
      const kind = 'site' in op.target ? 'site' : 'page' in op.target ? 'page' : 'node';
      if (!SET_KEY_RE.test(op.key) || FORBIDDEN_KEYS.has(op.key) || FIXED_KEYS[kind].has(op.key)) refuse('key', `"${op.key}" is not set this way`);
      const holder = ('site' in op.target ? doc : 'page' in op.target ? pageOf(doc, op.target.page) : nodeOf(doc, op.target.node)) as unknown as Record<string, unknown>;
      const had = Object.hasOwn(holder, op.key);
      const old = holder[op.key];
      if ('site' in op.target && op.key === 'languages') wordsFollow(doc, old, op.value);
      if (op.value === undefined) delete holder[op.key];
      else holder[op.key] = clone(op.value);
      return had ? { op: 'set', target: op.target, key: op.key, value: clone(old) } : { op: 'set', target: op.target, key: op.key };
    }
    case 'word': {
      if (!LANGUAGE_RE.test(op.language) || !Object.hasOwn(doc.words, op.language)) refuse('gone', `no words for "${op.language}"`);
      if (!WORD_KEY_RE.test(op.key)) refuse('key', `"${op.key}" is not a word key`);
      const set = doc.words[op.language]!;
      const old = Object.hasOwn(set, op.key) ? set[op.key]! : null;
      if (op.value === null) delete set[op.key];
      else set[op.key] = clone(op.value);
      return { op: 'word', language: op.language, key: op.key, value: clone(old) };
    }
  }
}

const languageList = (value: unknown): string[] | null => (Array.isArray(value) && value.every((tag) => typeof tag === 'string') ? (value as string[]) : null);

/**
 * The words follow the site's languages: a language added gets its own words,
 * empty until they are written; a language taken off takes its words with
 * it, once they are gone (a save takes them away first, word by word, so an
 * undo brings each one back).
 */
function wordsFollow(doc: SiteDocument, before: unknown, after: unknown): void {
  const was = languageList(before) ?? [];
  const now = languageList(after);
  if (now === null) return;
  for (const language of now) if (!was.includes(language) && LANGUAGE_RE.test(language) && !Object.hasOwn(doc.words, language)) doc.words[language] = {};
  for (const language of was) {
    if (now.includes(language) || !Object.hasOwn(doc.words, language)) continue;
    if (Object.keys(doc.words[language]!).length > 0) refuse('shape', `"${language}" still has words: take them away before the language`);
    delete doc.words[language];
  }
}

// ── the composite operations ─────────────────────────────────────────────────

function expand(doc: SiteDocument, op: SiteOp): SitePrimitive[] {
  if (op.op === 'set' && 'site' in op.target && op.key === 'languages') {
    // A language taken off: its words go first, one by one, so the undo brings each one back.
    const now = languageList(op.value) ?? doc.languages;
    const out: SitePrimitive[] = [];
    for (const language of doc.languages)
      if (!now.includes(language)) for (const key of Object.keys(doc.words[language] ?? {})) out.push({ op: 'word', language, key, value: null });
    return [...out, op];
  }
  if (op.op === 'duplicate') {
    const at = locate(doc, op.target);
    const copy = clone(at.item) as unknown as SiteNode;
    const ids = idsIn(copy);
    const map = op.ids;
    if (ids.some((id) => !Object.hasOwn(map, id)) || Object.keys(map).length !== ids.length) refuse('shape', 'ids names a new id for every node of the copy');
    const fresh = new Set(Object.values(map));
    if (fresh.size !== ids.length) refuse('shape', 'the new ids are all different');
    for (const id of fresh) if (findNode(doc, id) !== null) refuse('shape', `"${id}" is taken`);
    const keys = op.keys ?? {};
    const used = new Set<string>();
    eachNode(copy, (node) => {
      for (const key of nodeWordKeys(node as unknown as Record<string, unknown>)) used.add(key);
    });
    for (const from of Object.keys(keys)) if (!used.has(from)) refuse('shape', `the copy uses no word "${from}"`);
    const out: SitePrimitive[] = [];
    eachNode(copy, (node) => {
      (node as { id: string }).id = map[node.id]!;
      renameNodeWordKeys(node as unknown as Record<string, unknown>, keys);
    });
    for (const [from, to] of Object.entries(keys))
      for (const [language, set] of Object.entries(doc.words)) {
        if (Object.hasOwn(set, to)) refuse('shape', `the word key "${to}" is taken`);
        if (Object.hasOwn(set, from)) out.push({ op: 'word', language, key: to, value: set[from]! });
      }
    out.push({ op: 'insert', into: at.place, index: at.index + 1, item: copy });
    return out;
  }
  if (op.op === 'wrap') {
    const places = op.ids.map((id) => locate(doc, { node: id }));
    const first = places[0]!;
    if (places.some((at, k) => at.list !== first.list || at.index !== first.index + k)) refuse('shape', 'wrap takes siblings next to each other, in order');
    const wrapper = { ...clone(op.wrapper), children: [] } as unknown as SiteNode;
    return [{ op: 'insert', into: first.place, index: first.index, item: wrapper }, ...op.ids.map((id, k): SitePrimitive => ({ op: 'move', target: { node: id }, into: { node: op.wrapper.id }, index: k }))];
  }
  return [op];
}

// ── marks ────────────────────────────────────────────────────────────────────

/** The primitives a writer's change brings with it: the assistant's mark, the end of a template's origin. */
function withMarks(doc: SiteDocument, op: SitePrimitive, ai: boolean, marks: boolean): SitePrimitive[] {
  if (op.op === 'set' && (op.key === 'ai' || op.key === 'origin') && !('site' in op.target)) {
    // Only the person takes a mark away ("Looks right"); no one gives a node a template's origin.
    if (op.value !== undefined || (ai && op.key === 'ai')) refuse('mark', ai && op.key === 'ai' ? 'the assistant never takes its mark away' : `"${op.key}" is only taken away`);
    return [op];
  }
  if (op.op === 'set' && 'site' in op.target && op.key === 'templateWords') refuse('key', '"templateWords" follows the words');
  if (!marks) return [op];
  const out: SitePrimitive[] = [];
  const mark = (node: SiteNode) => {
    if (ai && node.ai !== true) out.push({ op: 'set', target: { node: node.id }, key: 'ai', value: true });
  };
  const touch = (node: SiteNode) => {
    mark(node);
    if (node.origin === 'template') out.push({ op: 'set', target: { node: node.id }, key: 'origin' });
  };
  switch (op.op) {
    case 'insert': {
      if (!ai) return [op];
      const item = clone(op.item) as unknown as Record<string, unknown>;
      if ('pages' in op.into) for (const section of Array.isArray(item['sections']) ? (item['sections'] as Record<string, unknown>[]) : []) section['ai'] = true;
      else item['ai'] = true;
      return [{ ...op, item: item as unknown as SitePage | SiteNode }];
    }
    case 'set':
    case 'move':
      if ('node' in op.target) touch(nodeOf(doc, op.target.node));
      return [op, ...out];
    case 'word': {
      for (const place of nodesOf(doc)) if (nodeWordKeys(place.node as unknown as Record<string, unknown>).includes(op.key)) mark(place.node);
      const listed = doc.templateWords;
      if (listed?.includes(op.key) === true) {
        const left = listed.filter((key) => key !== op.key);
        out.push(left.length === 0 ? { op: 'set', target: { site: true }, key: 'templateWords' } : { op: 'set', target: { site: true }, key: 'templateWords', value: left });
      }
      return [op, ...out];
    }
    default:
      return [op];
  }
}

/** The pages and nodes an operation changes, so an undo can tell what changed since. */
export function opTouches(op: SitePrimitive): string[] {
  switch (op.op) {
    case 'insert':
      return [op.item.id];
    case 'remove':
    case 'move':
    case 'set':
      return 'site' in op.target ? [] : ['page' in op.target ? op.target.page : op.target.node];
    case 'word':
      return [];
  }
}

// ── the save ─────────────────────────────────────────────────────────────────

/** Applies a save to a document, or says why not. The document given is never changed. */
export function applySiteSave(document: SiteDocument, save: unknown, options: SiteSaveOptions): SiteSaveResult {
  if (!isRecord(save) || !Number.isInteger(save['baseRev']) || !Array.isArray(save['ops'])) return { ok: false, code: 'save', message: 'a save is { baseRev, ops }' };
  const ops = save['ops'] as unknown[];
  if (ops.length > SITE_OPS_MAX) return { ok: false, code: 'cap', message: `a save carries at most ${String(SITE_OPS_MAX)} operations` };
  const bad = ops.findIndex((op) => !isSiteOp(op));
  if (bad >= 0) return { ok: false, code: 'shape', message: 'not an operation', op: bad };
  if (save['baseRev'] !== document.rev) return { ok: false, code: 'rev', message: `the document is at rev ${String(document.rev)}` };
  const parse = { ...options, mode: 'read' as const };
  const before = parseSite(document, parse);
  if (!before.ok) return { ok: false, code: 'base', message: 'the stored document does not read', problems: before.problems };

  const doc = clone(document);
  // Every language the site lists holds its words, if only none yet: a document written before that rule reads the same.
  for (const language of doc.languages) if (LANGUAGE_RE.test(language) && !Object.hasOwn(doc.words, language)) doc.words[language] = {};
  const ai = options.writer === 'ai';
  const marks = PROFILE_RULES[options.profile].marks;
  const applied: SitePrimitive[] = [];
  const inverse: SitePrimitive[] = [];
  for (let i = 0; i < ops.length; i += 1) {
    try {
      const primitives = options.undo === true ? [ops[i] as SitePrimitive] : expand(doc, ops[i] as SiteOp);
      for (const primitive of primitives)
        for (const one of options.undo === true ? [primitive] : withMarks(doc, primitive, ai, marks)) {
          inverse.unshift(applyPrimitive(doc, one));
          applied.push(one);
        }
    } catch (error) {
      if (error instanceof Refusal) return { ok: false, code: error.code, message: error.message, op: i };
      throw error;
    }
  }
  doc.rev = document.rev + 1;
  const after = parseSite(doc, parse);
  if (!after.ok) return { ok: false, code: 'problems', message: 'the document it makes has problems', problems: after.problems };
  if (after.unknown.length > before.unknown.length) {
    // Named, so the writer can fix it: what is new, else (a place that moved) all of it.
    const was = new Set(before.unknown);
    const fresh = after.unknown.filter((path) => !was.has(path));
    const problems = (fresh.length > 0 ? fresh : after.unknown).map((path) => ({ path, code: 'unknown', message: unknownInWords(doc, path) }));
    return { ok: false, code: 'unknown', message: 'an operation brings in what this version does not know', problems };
  }
  return { ok: true, document: doc, applied, inverse };
}
