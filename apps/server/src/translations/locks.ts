// SPDX-License-Identifier: AGPL-3.0-only
/**
 * LOCKED WORDS.
 *
 * Three kinds of word may not be changed where they ship:
 *
 *   fixed    the core's fixed keys: the server sends them as they ship, in
 *            every language (`isFixedKey`).
 *   package  a package's `locked` keys (its `translations/index.json`), in
 *            the languages the package ships.
 *   legal    the legal kit's words (`kit:legal`), in the kit's languages.
 *
 * In a language the package or the kit does not ship, a package's locked word
 * and a legal word may be written once, by a person who types that they answer
 * for it; the write is recorded. A model never fills one and none is ever sent
 * back to Adminium: `lockedForMachines` is what the AI fill and the export ask.
 */
import type { Namespace } from '@adminium/i18n';
import { isFixedKey } from '@adminium/i18n/editing';
import { KIT_ENGLISH, KIT_LEGAL_SCOPE, shipsKitLanguage } from '@adminium/legal-kit';

import { EVERY_INSTALL, type MetaDb } from '@adminium/meta';

import { packageWords } from '../i18n/label-for.js';
import { TRANSLATION_PARTS, type TranslationPart, type TranslationsFolder } from './folder.js';

/** The part a server keeps the kit's words in: staff and customers both read them. */
export const KIT_WORDS_PART: TranslationPart = 'shared';

export type LockKind = 'fixed' | 'package' | 'legal';

export interface Lock {
  kind: LockKind;
  /** Locked outright here: the language ships the word. Else a person may write it once, answering for it. */
  shipped: boolean;
  /** The English the word is written from. */
  english: string;
  /** The part the word is kept in. */
  part: string;
}

/** The part of a package's folder that has a key in English, or null. */
function partOf(folder: TranslationsFolder, key: string): TranslationPart | null {
  for (const part of TRANSLATION_PARTS) if (folder.words.get(part)?.get(folder.index.english)?.has(key) === true) return part;
  return null;
}

/**
 * Whether a word is locked, and how. `tag` is the language as a file names it (`de-DE`); `folder` is the
 * package's own folder (an app's or an add-on's), null for the core and the kit.
 */
export function lockOf(scope: string, namespace: string, key: string, tag: string, folder: TranslationsFolder | null): Lock | null {
  if (scope === KIT_LEGAL_SCOPE) {
    const english = KIT_ENGLISH[key];
    return english === undefined ? null : { kind: 'legal', shipped: shipsKitLanguage(tag), english, part: KIT_WORDS_PART };
  }
  if (scope === 'workspace') return isFixedKey(namespace as Namespace, key) ? { kind: 'fixed', shipped: true, english: '', part: namespace } : null;
  if (folder === null || !folder.index.locked.includes(key)) return null;
  const part = partOf(folder, key);
  if (part === null) return null;
  const english = folder.words.get(part)?.get(folder.index.english)?.get(key) ?? '';
  // Locked where the package wrote it: a language whose file has the word.
  return { kind: 'package', shipped: folder.words.get(part)?.get(tag)?.has(key) === true, english, part };
}

/** A model fills none of these, and none is offered for sending back: the kit's words, and a package's locked keys. */
export function lockedForMachines(scope: string, key: string, folder: TranslationsFolder | null): boolean {
  if (scope === KIT_LEGAL_SCOPE) return KIT_ENGLISH[key] !== undefined;
  return folder !== null && folder.index.locked.includes(key);
}

/**
 * What a person types before a locked word is written in a new language, in that language's own name. The words
 * wait for a legal read; until then this sentence is the placeholder the comps use.
 */
export function lockedSentence(kind: 'package' | 'legal', languageName: string): string {
  return kind === 'legal' ? `I answer for this legal wording in ${languageName}` : `I answer for this locked wording in ${languageName}`;
}

/** The legal kit's words a person wrote in a language (`pl-PL`), by the kit's ids; none in a language the kit ships. */
export async function kitWordsWritten(meta: MetaDb, tag: string): Promise<Record<string, string>> {
  if (shipsKitLanguage(tag)) return {};
  return packageWords(meta, KIT_LEGAL_SCOPE, EVERY_INSTALL, tag, [KIT_WORDS_PART], 'public');
}
