// SPDX-License-Identifier: MIT
/**
 * A package's `translations/` folder, as the words commands write it.
 *
 * Adminium reads a package's words from one folder beside its manifest, in one
 * format (`adminium-translations/1`):
 *
 *   translations/index.json            what the folder holds
 *   translations/<part>/<tag>.json     `{ key: text }`, one part in one language
 *
 * The parts are `staff` (screens only staff see), `customer` (screens anyone may
 * see), `shared` (both) and `manifest` (the manifest's own labels, keyed by their
 * English). An app and an add-on write the folder alike.
 *
 * This module merges words and writes the folder. It never decides a word: a key
 * two sources give two different texts is an error, not a choice.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const FORMAT = 'adminium-translations/1';
export const ENGLISH = 'en-US';
/** The eight languages every package ships, in the order the add-ons list them. */
export const LANGUAGES = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
export const PARTS = ['staff', 'customer', 'shared', 'manifest'] as const;
export const DIR = 'translations';

export type Part = (typeof PARTS)[number];
export type ScreenPart = Exclude<Part, 'manifest'>;
export const SCREEN_PARTS: readonly ScreenPart[] = ['staff', 'customer', 'shared'];

/** `{ key: text }`, one language's words. */
export type WordMap = Record<string, string>;
/** `{ tag: { key: text } }`, every language's words of one part. */
export type ByTag = Record<string, WordMap>;
/** `{ part: { tag: { key: text } } }`. */
export type Words = Partial<Record<Part, ByTag>>;
/** `{ path: text }`, paths under the package, `/`-separated. */
export type Files = Record<string, string>;

export type Plural = 'pipe' | 'icu';

export interface FolderIndex {
  format: string;
  english: string;
  languages: string[];
  partial: string[];
  parts: Part[];
  plural: Plural;
  locked: string[];
  sensitive: string[];
  accessibleNames: string[];
}

export interface Folder {
  index: FolderIndex;
  words: Words;
}

export interface IndexLists {
  plural: Plural;
  locked?: readonly string[];
  sensitive?: readonly string[];
  accessibleNames?: readonly string[];
}

const isPart = (value: string): value is Part => (PARTS as readonly string[]).includes(value);

/** A file as every words file is written: two spaces, a newline at the end. */
export const jsonText = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** `addon.invoices.refuse.missing` → `refuse.missing`; a key without the prefix is returned as it is. */
export function withoutAddOnPrefix(key: string, addOn: string): string {
  const prefix = `addon.${addOn}.`;
  return key.startsWith(prefix) ? key.slice(prefix.length) : key;
}

/** An empty set of words: part → tag → key → text. */
export const emptyWords = (): Words => ({});

/**
 * Puts `from` into `into`, part by part and language by language, keeping the
 * order each key was first met in. Throws when a key already there has another
 * text: two sources disagreeing is for a person to settle.
 */
export function mergeWords(
  into: Words,
  from: Record<string, Record<string, Record<string, unknown>>>,
  source = 'a codemod',
): Words {
  for (const [part, byTag] of Object.entries(from)) {
    if (!isPart(part)) throw new Error(`${source}: "${part}" is not a part (${PARTS.join(', ')}).`);
    const ownPart = (into[part] ??= {});
    for (const [tag, words] of Object.entries(byTag)) {
      const own = (ownPart[tag] ??= {});
      for (const [key, text] of Object.entries(words)) {
        if (typeof text !== 'string') throw new Error(`${source}: ${part}/${tag} "${key}" is not a string.`);
        const held = own[key];
        if (held !== undefined && held !== text) {
          throw new Error(`${source}: ${part}/${tag} "${key}" is "${held}" already, and this says "${text}".`);
        }
        own[key] = text;
      }
    }
  }
  return into;
}

/** The languages that have words, the English first and the rest in the add-ons' order. */
export function languagesOf(words: Words): string[] {
  const seen = new Set<string>();
  for (const byTag of Object.values(words)) for (const tag of Object.keys(byTag)) seen.add(tag);
  if (!seen.has(ENGLISH)) throw new Error('There are no English words.');
  const known: string[] = LANGUAGES.filter((tag) => seen.has(tag));
  const other = [...seen].filter((tag) => !(LANGUAGES as readonly string[]).includes(tag)).sort();
  return [...known, ...other];
}

/**
 * The folder for these words: `index.json` and one file per part and language,
 * as `{ path: text }` under the package. A language missing a word of a part's
 * English is listed as partial; a part a language has no file for gets an empty
 * one, which the server's check reads as every word missing.
 */
export function folderFiles(words: Words, { plural, locked = [], sensitive = [], accessibleNames = [] }: IndexLists): Files {
  if (plural !== 'pipe' && plural !== 'icu') throw new Error(`"plural" is "pipe" or "icu", not "${String(plural)}".`);
  const parts = PARTS.filter((part) => Object.keys(words[part]?.[ENGLISH] ?? {}).length > 0);
  const languages = languagesOf(words);
  const partial = new Set<string>();
  const files: Files = {};
  for (const part of parts) {
    const byTag = words[part] ?? {};
    const english = byTag[ENGLISH] ?? {};
    for (const tag of languages) {
      const own = byTag[tag] ?? {};
      if (tag !== ENGLISH && Object.keys(english).some((key) => !(key in own))) partial.add(tag);
      files[`${DIR}/${part}/${tag}.json`] = jsonText(own);
    }
  }
  const index: FolderIndex = {
    format: FORMAT,
    english: ENGLISH,
    languages,
    partial: languages.filter((tag) => partial.has(tag)),
    parts: [...parts],
    plural,
    locked: [...locked],
    sensitive: [...sensitive],
    accessibleNames: [...accessibleNames],
  };
  return { [`${DIR}/index.json`]: jsonText(index), ...files };
}

/** Reads a package's folder back as words and the index, or null when it has none. */
export function readFolder(packageDir: string): Folder | null {
  const indexPath = join(packageDir, DIR, 'index.json');
  if (!existsSync(indexPath)) return null;
  const index = JSON.parse(readFileSync(indexPath, 'utf8')) as FolderIndex;
  const words: Words = {};
  for (const part of index.parts) {
    const byTag: ByTag = {};
    words[part] = byTag;
    for (const tag of index.languages) {
      const file = join(packageDir, DIR, part, `${tag}.json`);
      if (existsSync(file)) byTag[tag] = JSON.parse(readFileSync(file, 'utf8')) as WordMap;
    }
  }
  return { index, words };
}

/** Writes `{ path: text }` under `root`, making the folders it needs. */
export function writeFiles(root: string, files: Files): void {
  for (const [path, text] of Object.entries(files)) {
    const file = join(root, ...path.split('/'));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

/**
 * Writes the folder, replacing what was there: every file the folder had that
 * these words do not name is removed, so a part or a language dropped here is
 * dropped on disk. `status/` (a package's review notes) is kept.
 */
export function writeFolder(packageDir: string, files: Files): void {
  const root = join(packageDir, DIR);
  if (existsSync(root)) {
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (entry.name === 'status') continue;
      rmSync(join(root, entry.name), { recursive: true });
    }
  }
  writeFiles(packageDir, files);
}
