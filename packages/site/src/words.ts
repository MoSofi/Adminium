// SPDX-License-Identifier: MIT
/**
 * WORDS IN LANGUAGES. Every text of a document is a word key; a reader asks
 * for a language and gets, per key, the exact language's word, else its base
 * language's (`pt` for `pt-BR`), else the site's default language's. A
 * language COUNTS (is offered to visitors, listed as complete) only when it
 * has a word for every key the document uses.
 *
 * Titles and descriptions a server writes into a page's `<head>` or a page
 * list are resolved here too, on the server, in the reader's language, so a
 * visitor's first byte is already in their language.
 *
 * Pure.
 */
import type { Run, SiteDocument, SitePage, Word, WordKey } from './document.js';
import { bookingLabelKeys } from './parts.js';
import { nodesOf } from './walk.js';

/** A word read for a language, and the language it came from (another one when it fell back). */
export interface ResolvedWord {
  word: Word;
  language: string;
}

/** The languages a key is looked up in, in order: exact, base, the default. */
export function fallbackChain(document: Pick<SiteDocument, 'defaultLanguage' | 'languages'>, language: string): string[] {
  const chain: string[] = [];
  const add = (tag: string | undefined) => {
    if (tag !== undefined && document.languages.includes(tag) && !chain.includes(tag)) chain.push(tag);
  };
  add(language);
  const base = language.split('-')[0];
  add(base);
  // A base asked for may be carried as a regional tag only (`pt` asked, `pt-BR` carried).
  add(document.languages.find((tag) => tag.split('-')[0] === base));
  add(document.defaultLanguage);
  return chain;
}

/** One key's word in a language, with where it came from; null when no language in the chain has it. */
export function resolveWord(document: Pick<SiteDocument, 'defaultLanguage' | 'languages' | 'words'>, key: WordKey, language: string): ResolvedWord | null {
  for (const tag of fallbackChain(document, language)) {
    const word = document.words[tag]?.[key];
    if (word !== undefined) return { word, language: tag };
  }
  return null;
}

/** A word as plain text: runs joined, marks dropped. */
export function plainText(word: Word): string {
  return typeof word === 'string' ? word : word.map((run) => run.text).join('');
}

/** One key's word as plain text in a language ('' when no language has it). */
export function wordText(document: Pick<SiteDocument, 'defaultLanguage' | 'languages' | 'words'>, key: WordKey | undefined, language: string): string {
  if (key === undefined) return '';
  const found = resolveWord(document, key, language);
  return found === null ? '' : plainText(found.word);
}

const BLANK_LINE = /\n[ \t]*\n/;

/**
 * A paragraph word's paragraphs: split at a blank line (a single line break
 * stays inside its paragraph), the edges of each trimmed, empty ones dropped.
 * Runs keep their marks across the split.
 */
export function paragraphsOf(word: Word): Word[] {
  if (typeof word === 'string')
    return word
      .split(BLANK_LINE)
      .map((part) => part.trim())
      .filter((part) => part !== '');
  const out: Run[][] = [[]];
  for (const run of word) {
    run.text.split(BLANK_LINE).forEach((piece, i) => {
      if (i > 0) out.push([]);
      if (piece !== '') out[out.length - 1]!.push({ ...run, text: piece });
    });
  }
  return out
    .map((runs) => {
      if (runs.length === 0) return runs;
      runs[0] = { ...runs[0]!, text: runs[0]!.text.trimStart() };
      runs[runs.length - 1] = { ...runs[runs.length - 1]!, text: runs[runs.length - 1]!.text.trimEnd() };
      return runs.filter((run) => run.text !== '');
    })
    .filter((runs) => runs.length > 0);
}

/** What the key of a word that stands for a row's text starts with (`rows.margherita`). */
export const ROW_WORD_PREFIX = 'rows.';

/**
 * A text a row holds (a dish, its description, a section's name, a form's
 * choice), in a language. A site's rows are written once, in the site's
 * default language; a word whose key starts with `rows.` carries one of those
 * texts in the others, found by what it says in the default language:
 *
 *   words.en['rows.red'] = 'Red', words.de['rows.red'] = 'Rot'
 *
 * A row whose text was changed since finds no word and is shown as it was
 * written, so a visitor never reads a stale translation.
 */
export function rowText(document: Pick<SiteDocument, 'defaultLanguage' | 'languages' | 'words'>, value: string, language: string): string {
  if (value === '' || language === document.defaultLanguage) return value;
  for (const [key, word] of Object.entries(document.words[document.defaultLanguage] ?? {})) {
    if (!key.startsWith(ROW_WORD_PREFIX) || plainText(word) !== value) continue;
    const said = wordText(document, key, language);
    if (said !== '') return said;
  }
  return value;
}

/** Every word key a part of a document uses, with the language a one-language page pins it to. */
export function usedWordKeys(document: SiteDocument): { key: WordKey; language: string | null }[] {
  const out: { key: WordKey; language: string | null }[] = [];
  const add = (key: unknown, language: string | null) => {
    if (typeof key === 'string' && !out.some((one) => one.key === key && one.language === language)) out.push({ key, language });
  };
  add(document.name, null);
  for (const picture of [document.icon, document.logo]) if (picture !== undefined) addPicture(picture, null);
  for (const page of document.pages) {
    const language = page.language ?? null;
    add(page.title, language);
    add(page.description, language);
    if (page.picture !== undefined) addPicture(page.picture, language);
  }
  const pageLanguage = new Map(document.pages.map((page) => [page.id, page.language ?? null]));
  for (const { node, home } of nodesOf(document)) {
    const language = 'page' in home ? (pageLanguage.get(home.page) ?? null) : null;
    for (const key of nodeWordKeys(node as unknown as Record<string, unknown>)) add(key, language);
  }
  return out;

  function addPicture(picture: { alt?: string; credit?: string }, language: string | null): void {
    add(picture.alt, language);
    add(picture.credit, language);
  }
}

/** The word keys one node names directly (not its children's). */
export function nodeWordKeys(node: Record<string, unknown>): WordKey[] {
  const keys: WordKey[] = [];
  const push = (value: unknown) => {
    if (typeof value === 'string') keys.push(value);
  };
  for (const field of ['text', 'label', 'summary', 'who', 'empty', 'submit', 'done']) push(node[field]);
  if (Array.isArray(node['items'])) for (const item of node['items']) push(item);
  const picture = node['picture'];
  if (typeof picture === 'object' && picture !== null) {
    push((picture as Record<string, unknown>)['alt']);
    push((picture as Record<string, unknown>)['credit']);
  }
  if (Array.isArray(node['fields']))
    for (const field of node['fields'] as Record<string, unknown>[]) {
      push(field['label']);
      push(field['help']);
    }
  if (node['kind'] === 'part' && typeof node['settings'] === 'object' && node['settings'] !== null) {
    const settings = node['settings'] as Record<string, unknown>;
    for (const field of ['title', 'submit', 'done']) push(settings[field]);
    // `note` names a word in every part but the booking request, where it names a column.
    if (node['part'] !== 'booking-request') push(settings['note']);
    // A booking request's labels are words of their own, one for each field it draws.
    else keys.push(...bookingLabelKeys(settings));
  }
  return keys;
}

/**
 * A node with its word keys renamed by `map` (keys not in it kept): the same
 * places `nodeWordKeys` reads, so a copy can carry words of its own. Changes
 * the node it is given; its children are the caller's.
 */
export function renameNodeWordKeys(node: Record<string, unknown>, map: Readonly<Record<string, string>>): void {
  const swap = (holder: Record<string, unknown>, field: string) => {
    const value = holder[field];
    if (typeof value === 'string' && Object.hasOwn(map, value)) holder[field] = map[value];
  };
  for (const field of ['text', 'label', 'summary', 'who', 'empty', 'submit', 'done']) swap(node, field);
  if (Array.isArray(node['items'])) node['items'] = node['items'].map((item: unknown) => (typeof item === 'string' && Object.hasOwn(map, item) ? map[item] : item));
  const picture = node['picture'];
  if (typeof picture === 'object' && picture !== null) {
    swap(picture as Record<string, unknown>, 'alt');
    swap(picture as Record<string, unknown>, 'credit');
  }
  if (Array.isArray(node['fields']))
    for (const field of node['fields'] as Record<string, unknown>[]) {
      swap(field, 'label');
      swap(field, 'help');
    }
  if (node['kind'] === 'part' && typeof node['settings'] === 'object' && node['settings'] !== null) {
    const settings = node['settings'] as Record<string, unknown>;
    for (const field of ['title', 'submit', 'done']) swap(settings, field);
    if (node['part'] !== 'booking-request') swap(settings, 'note');
  }
}

/** The keys a language has no word for (a one-language page's keys count only in its own language). */
export function missingWords(document: SiteDocument, language: string): WordKey[] {
  const set = document.words[language] ?? {};
  return usedWordKeys(document)
    .filter((use) => (use.language === null || use.language === language) && set[use.key] === undefined)
    .map((use) => use.key)
    .filter((key, i, all) => all.indexOf(key) === i);
}

/** The languages that count: the default always, every other only when it is complete. */
export function completeLanguages(document: SiteDocument): string[] {
  return document.languages.filter((language) => language === document.defaultLanguage || missingWords(document, language).length === 0);
}

/**
 * The language to draw for a visitor: the first of their languages
 * (`Accept-Language` order, or a choice they made) that counts, matched
 * exactly then by base; else the site's default.
 */
export function pickLanguage(document: SiteDocument, wanted: readonly string[]): string {
  const offered = completeLanguages(document);
  for (const tag of wanted) {
    const exact = offered.find((one) => one.toLowerCase() === tag.toLowerCase());
    if (exact !== undefined) return exact;
    const base = tag.split('-')[0]!.toLowerCase();
    const near = offered.find((one) => one.split('-')[0]!.toLowerCase() === base);
    if (near !== undefined) return near;
  }
  return document.defaultLanguage;
}

/** The language a page is drawn in: its own when it has one, else the one asked for. */
export function pageLanguage(page: Pick<SitePage, 'language'>, language: string): string {
  return page.language ?? language;
}

/** A page's title and description as plain text in a language, for a `<head>` or a page list. */
export function pageHead(document: SiteDocument, page: SitePage, language: string): { title: string; description: string; language: string } {
  const lang = pageLanguage(page, language);
  return { title: wordText(document, page.title, lang), description: wordText(document, page.description, lang), language: lang };
}
