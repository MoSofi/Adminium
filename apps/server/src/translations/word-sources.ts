// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ONE PACKAGE'S WORDS, AS TRANSLATIONS SHOWS THEM.
 *
 * Every package whose words can be changed here is read into one shape: its
 * English word by word (part, key, text), what it ships in each language, how
 * its plurals are written, which words are locked and which a screen reader
 * announces. The core reads its compiled catalogue, the legal kit its own
 * words, an app or an add-on its `translations/` folder, a skin its data file.
 *
 * From that shape and the words people wrote, {@link wordViews} says where
 * each word stands in one language for one install (the install's own edit,
 * then the edit for every install, then what ships), and {@link countViews}
 * counts them. The same functions feed the matrix, a package's page and the
 * editor, so their numbers agree.
 */
import { LOCALES, NAMESPACES, type Namespace } from '@adminium/i18n';
import { isA11yCriticalKey, isFixedKey, sourceIndex } from '@adminium/i18n/editing';
import { KIT_ENGLISH, KIT_LANGUAGES, KIT_LEGAL_SCOPE, kitWords, shipsKitLanguage, type Locale } from '@adminium/legal-kit';
import { DEFAULT_TRANSLATION_SCOPE, EVERY_INSTALL, UNUSED_KEEP_DAYS, type TranslationRow } from '@adminium/meta';

import { largestShippedLanguageBytes, shippedWords } from '../routes/i18n/budget.js';
import { skinWordProblem, SKIN_WORDS_PART } from '../skins/words.js';
import { manifestWordKey, pipeForms, wordProblems, type TranslationPart, type TranslationsFolder } from './folder.js';
import { KIT_WORDS_PART, lockOf, type Lock } from './locks.js';

export type SourceKind = 'core' | 'kit' | 'app' | 'addon' | 'skin';

/** How a package writes a plural: `"one|other"` forms, ICU, or not at all. */
export type PluralForm = 'pipe' | 'icu' | 'plain';

export interface SourceWord {
  part: string;
  /** The key the store files it under (a manifest label's: its English, cut and hashed past 120). */
  key: string;
  /** The key in the package's own files: a manifest label's English, perhaps with where it sits (`Name#table:orders`). */
  fileKey: string;
  english: string;
}

/** What a package ships in one language: the word, or undefined where it ships none. */
export type ShippedLookup = (word: SourceWord) => string | undefined;

export interface WordSource {
  scope: string;
  kind: SourceKind;
  /** The language its words are written in, as a file names it. */
  english: string;
  parts: readonly string[];
  words: readonly SourceWord[];
  /** The languages it ships words in, its English first. */
  shippedLanguages: readonly string[];
  plural: PluralForm;
  shipped(tag: string): Promise<ShippedLookup>;
  lock(word: SourceWord, tag: string): Lock | null;
  accessibleName(word: SourceWord): boolean;
  /** Why a person's word may not be saved as written; empty when it may. */
  problems(word: SourceWord, value: string, tag: string): string[];
  /** The UTF-8 bytes of its largest shipped language: what its room for edits is measured from. */
  largestBytes(): Promise<number>;
}

const DAY_MS = 86_400_000;
const ICU_PLURAL = /\{\s*[\w.]+\s*,\s*(?:plural|selectordinal)\s*,/;
const bytes = (text: string): number => Buffer.byteLength(text, 'utf8');

/** The language part of a tag: `de` of `de-DE`. */
const languageOf = (tag: string): string => tag.split('-')[0]!.toLowerCase();

/** Whether two tags name the same words: the same tag, or a bare language and a tag of it (a skin writes `de`). */
function sameWords(a: string, b: string): boolean {
  if (a === b) return true;
  return (!a.includes('-') || !b.includes('-')) && languageOf(a) === languageOf(b);
}

// --- the core --------------------------------------------------------------

const shippedCore = new Map<string, Promise<ReadonlyMap<string, string>>>();

function coreShipped(tag: string, namespace: Namespace): Promise<ReadonlyMap<string, string>> {
  const id = `${tag}/${namespace}`;
  let held = shippedCore.get(id);
  if (held === undefined) {
    held = shippedWords(tag, namespace);
    shippedCore.set(id, held);
  }
  return held;
}

let coreSource: WordSource | null = null;

/** The core's words: its catalogue, less the fixed words the server sends as they ship. */
export function coreWords(): WordSource {
  if (coreSource !== null) return coreSource;
  const words: SourceWord[] = [];
  for (const [namespace, bundle] of sourceIndex()) {
    for (const [key, english] of bundle) if (!isFixedKey(namespace, key)) words.push({ part: namespace, key, fileKey: key, english });
  }
  coreSource = {
    scope: DEFAULT_TRANSLATION_SCOPE,
    kind: 'core',
    english: 'en-US',
    parts: [...NAMESPACES],
    words,
    shippedLanguages: LOCALES.map((one) => one.tag),
    plural: 'icu',
    async shipped(tag) {
      const maps = new Map<string, ReadonlyMap<string, string>>();
      for (const namespace of NAMESPACES) maps.set(namespace, await coreShipped(tag, namespace));
      return (word) => maps.get(word.part)?.get(word.key);
    },
    lock: () => null,
    accessibleName: (word) => isA11yCriticalKey(word.part as Namespace, word.key),
    problems: () => ['The core\'s words are changed where they are listed: PUT /api/v1/i18n/keys.'],
    // Over the namespaces a browser downloads changes for: the core's own budget (`routes/i18n/budget.ts`).
    largestBytes: largestShippedLanguageBytes,
  };
  return coreSource;
}

// --- the legal kit ------------------------------------------------------------

/** The legal kit's words: locked in the languages it ships, written once in another (`/i18n/locked`). */
export function kitSource(): WordSource {
  const words = Object.entries(KIT_ENGLISH).map(([key, english]) => ({ part: KIT_WORDS_PART, key, fileKey: key, english }));
  const shippedIn = (tag: string): Record<string, string> => (shipsKitLanguage(tag) ? kitWords(tag as Locale) : {});
  return {
    scope: KIT_LEGAL_SCOPE,
    kind: 'kit',
    english: 'en-US',
    parts: [KIT_WORDS_PART],
    words,
    shippedLanguages: ['en-US', ...KIT_LANGUAGES.filter((tag) => tag !== 'en-US')],
    plural: 'plain',
    async shipped(tag) {
      const found = shippedIn(tag);
      return (word) => found[word.key];
    },
    lock: (word, tag) => lockOf(KIT_LEGAL_SCOPE, word.part, word.key, tag, null),
    accessibleName: () => false,
    problems: (word, value, tag) => wordProblems(value, word.english, tag, 'plain').errors,
    async largestBytes() {
      let largest = 0;
      for (const tag of this.shippedLanguages) largest = Math.max(largest, Object.values(shippedIn(tag)).reduce((sum, text) => sum + bytes(text), 0));
      return largest;
    },
  };
}

// --- an app or an add-on ------------------------------------------------------

/** An app's or an add-on's words, from its `translations/` folder. */
export function folderSource(scope: string, kind: 'app' | 'addon', folder: TranslationsFolder): WordSource {
  const { index } = folder;
  const words: SourceWord[] = [];
  for (const part of index.parts) {
    const english = folder.words.get(part)?.get(index.english);
    if (english === undefined) continue;
    for (const [fileKey, text] of english) words.push({ part, key: part === 'manifest' ? manifestWordKey(fileKey) : fileKey, fileKey, english: text });
  }
  const accessible = new Set(index.accessibleNames);
  return {
    scope,
    kind,
    english: index.english,
    parts: [...index.parts],
    words,
    shippedLanguages: [...index.languages],
    plural: index.plural,
    async shipped(tag) {
      return (word) => folder.words.get(word.part as TranslationPart)?.get(tag)?.get(word.fileKey);
    },
    lock: (word, tag) => lockOf(scope, word.part, word.fileKey, tag, folder),
    accessibleName: (word) => accessible.has(word.fileKey),
    problems(word, value, tag) {
      if (value === '' && accessible.has(word.fileKey)) return ['A screen reader announces this word, so it is never empty. Translate it instead.'];
      return wordProblems(value, word.english, tag, word.part === 'manifest' ? 'plain' : index.plural).errors;
    },
    async largestBytes() {
      let largest = 0;
      for (const tag of index.languages) {
        let total = 0;
        for (const part of index.parts) for (const text of folder.words.get(part)?.get(tag)?.values() ?? []) total += bytes(text);
        largest = Math.max(largest, total);
      }
      return largest;
    },
  };
}

// --- a skin ------------------------------------------------------------------

/** A skin's data file, as far as its words go. */
export interface SkinWordsFile {
  defaultLanguage: string;
  words: Record<string, Record<string, string>>;
}

/** A skin's words: its data file's, in its own first language; the customers' part, plain text. */
export function skinSource(scope: string, data: SkinWordsFile): WordSource {
  const english = data.defaultLanguage;
  const own = data.words[english] ?? {};
  const words = Object.entries(own).map(([key, text]) => ({ part: SKIN_WORDS_PART, key, fileKey: key, english: text }));
  const tags = [english, ...Object.keys(data.words).filter((tag) => tag !== english)];
  const wordsIn = (tag: string): Record<string, string> | undefined => {
    if (data.words[tag] !== undefined) return data.words[tag];
    const near = Object.keys(data.words).find((one) => sameWords(one, tag));
    return near === undefined ? undefined : data.words[near];
  };
  return {
    scope,
    kind: 'skin',
    english,
    parts: [SKIN_WORDS_PART],
    words,
    shippedLanguages: tags,
    plural: 'plain',
    async shipped(tag) {
      const found = wordsIn(tag);
      return (word) => found?.[word.key];
    },
    lock: () => null,
    accessibleName: () => false,
    problems(word, value) {
      const problem = skinWordProblem(word.key, value);
      return problem === null ? [] : [problem];
    },
    async largestBytes() {
      let largest = 0;
      for (const tag of tags) largest = Math.max(largest, Object.values(data.words[tag] ?? {}).reduce((sum, text) => sum + bytes(text), 0));
      return largest;
    },
  };
}

// --- where each word stands ----------------------------------------------------

/** The states a word is filtered by. A word may be in several (an AI draft whose English changed). */
export const WORD_STATES = ['untranslated', 'changed', 'ai', 'locked', 'unused', 'edited', 'shipped'] as const;
export type WordState = (typeof WORD_STATES)[number];

export interface WordView {
  word: SourceWord;
  /** In the package's English no more: kept a while, then swept. */
  unused: boolean;
  shipped: string | null;
  /** The edit that wins here: the install's own, else every install's. */
  edit: TranslationRow | null;
  /** The edit is the install's own, not every install's. */
  own: boolean;
  lock: Lock | null;
  states: WordState[];
  /** The one state a row shows first. */
  state: WordState;
  /** The plural categories the language writes, when the word is a plural. */
  plural: string[] | null;
  accessibleName: boolean;
  /** When the nightly sweep deletes an unused word. */
  deleteAt: number | null;
}

const STATE_ORDER: readonly WordState[] = ['unused', 'locked', 'changed', 'ai', 'untranslated', 'edited', 'shipped'];

/** Whether a word is a plural, and its forms in a language that writes `plurals`. */
function pluralOf(source: WordSource, word: SourceWord, tag: string, plurals: readonly string[]): string[] | null {
  if (source.plural === 'plain' || word.part === 'manifest') return null;
  if (source.plural === 'pipe') return word.english.includes('|') ? pipeForms(tag) : null;
  return ICU_PLURAL.test(word.english) ? [...plurals] : null;
}

/**
 * Every word of a package in one language, as one install sees it: `rows` are
 * the package's words in that language for that install and for every
 * install. A word written for a key the package no longer has is listed too,
 * as unused. `plurals` are the language's plural categories.
 */
export function wordViews(source: WordSource, tag: string, install: string, rows: readonly TranslationRow[], shipped: ShippedLookup, plurals: readonly string[]): WordView[] {
  const every = new Map<string, TranslationRow>();
  const own = new Map<string, TranslationRow>();
  for (const row of rows) {
    if (row.install === EVERY_INSTALL) every.set(`${row.namespace}\u0000${row.key}`, row);
    else if (row.install === install) own.set(`${row.namespace}\u0000${row.key}`, row);
  }
  const isEnglish = sameWords(tag, source.english);
  const seen = new Set<string>();
  const out: WordView[] = [];
  for (const word of source.words) {
    const id = `${word.part}\u0000${word.key}`;
    seen.add(id);
    const mine = own.get(id);
    const edit = mine ?? every.get(id) ?? null;
    const shippedText = isEnglish ? word.english : (shipped(word) ?? null);
    const lock = source.lock(word, tag);
    const unused = edit?.unusedSince !== null && edit?.unusedSince !== undefined;
    out.push(view(word, { unused, shipped: shippedText, edit, own: mine !== undefined, lock, plural: pluralOf(source, word, tag, plurals), accessibleName: source.accessibleName(word) }));
  }
  // Words people wrote for keys the package has no more.
  for (const map of [own, every]) {
    for (const [id, row] of map) {
      if (seen.has(id)) continue;
      seen.add(id);
      const word = { part: row.namespace, key: row.key, fileKey: row.key, english: row.sourceText ?? '' };
      out.push(view(word, { unused: true, shipped: null, edit: row, own: row.install !== EVERY_INSTALL, lock: null, plural: null, accessibleName: false }));
    }
  }
  return out;
}

function view(word: SourceWord, facts: Omit<WordView, 'word' | 'states' | 'state' | 'deleteAt'>): WordView {
  const states: WordState[] = [];
  const { edit } = facts;
  if (facts.unused) states.push('unused');
  else {
    if (facts.lock !== null) states.push('locked');
    if (edit !== null && edit.sourceText !== null && edit.sourceText !== word.english) states.push('changed');
    if (edit !== null && edit.origin === 'ai' && edit.approvedAt === null) states.push('ai');
    if (edit === null && facts.shipped === null && facts.lock === null) states.push('untranslated');
    if (edit !== null) states.push('edited');
    if (edit === null && facts.shipped !== null) states.push('shipped');
  }
  const state = STATE_ORDER.find((one) => states.includes(one)) ?? 'untranslated';
  return { word, ...facts, states, state, deleteAt: edit?.unusedSince === null || edit?.unusedSince === undefined ? null : edit.unusedSince + UNUSED_KEEP_DAYS * DAY_MS };
}

/** How complete a package is in one language. Written counts the AI drafts too; the unused words count nowhere. */
export interface LanguageCounts {
  total: number;
  written: number;
  untranslated: number;
  englishChanged: number;
  aiDraft: number;
  locked: number;
  /** Written, as a whole percent rounded down (100 only when every word is). */
  percent: number;
  /** The AI drafts' share of the words, rounded down. */
  aiPercent: number;
}

export function countViews(views: readonly WordView[]): LanguageCounts {
  let total = 0;
  let written = 0;
  let untranslated = 0;
  let englishChanged = 0;
  let aiDraft = 0;
  let locked = 0;
  for (const one of views) {
    if (one.unused) continue;
    total += 1;
    if (one.edit !== null || one.shipped !== null) written += 1;
    if (one.states.includes('untranslated')) untranslated += 1;
    if (one.states.includes('changed')) englishChanged += 1;
    if (one.states.includes('ai')) aiDraft += 1;
    if (one.states.includes('locked')) locked += 1;
  }
  const share = (n: number): number => (total === 0 ? 0 : Math.floor((n * 100) / total));
  return { total, written, untranslated, englishChanged, aiDraft, locked, percent: share(written), aiPercent: share(aiDraft) };
}

/** Each state's count over the words, zeros kept: the editor's filters. */
export function stateCounts(views: readonly WordView[]): Record<WordState | 'all', number> {
  const counts = { all: views.length, untranslated: 0, changed: 0, ai: 0, locked: 0, unused: 0, edited: 0, shipped: 0 };
  for (const one of views) for (const state of one.states) counts[state] += 1;
  return counts;
}

/** Room for a package's edits in one language: its largest shipped language and half again, and never under this. */
export const PACKAGE_BUDGET_FLOOR_BYTES = 8 * 1024;
export const PACKAGE_BUDGET_FACTOR = 1.5;

export async function packageBudgetBytes(source: WordSource): Promise<number> {
  return Math.max(PACKAGE_BUDGET_FLOOR_BYTES, Math.ceil((await source.largestBytes()) * PACKAGE_BUDGET_FACTOR));
}
