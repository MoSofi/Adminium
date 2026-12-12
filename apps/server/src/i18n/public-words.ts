// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A STRANGER'S PAGE IS TOLD OF THIS SERVER'S WORDS: the words people
 * changed in the page's own namespaces, in the language it is drawn in, and
 * this server's languages.
 *
 * A page at `/x/` (a form, a chat, a landing page, connect, pay) ships the
 * engine's words in the eight languages. Its first data read carries the rest
 * beside its data, so no page makes a second request for them:
 *
 *   words      namespace → key → text: the changes for the drawn language,
 *              approved ones only (a model's draft nobody approved is shown
 *              to a stranger only where the language's "Show AI drafts to
 *              customers" is on, `ai-drafts.ts`). Left out when nobody
 *              changed one.
 *   languages  the server's languages, each named in itself, once they are
 *              not the shipped eight (`instance-languages.ts`). Left out
 *              otherwise: the page knows the eight.
 *
 * A language the server does not ship is drawn from the English with the
 * changes laid over it.
 */
import { FORM_LANGUAGES } from '@adminium/add-on-contracts/forms';
import { EVERY_INSTALL, readI18nVersion, type MetaDb } from '@adminium/meta';

import { instanceLanguages, type InstanceLanguage } from './instance-languages.js';
import { packageWords } from './label-for.js';

export interface PublicWords {
  words?: Record<string, Record<string, string>>;
  languages?: InstanceLanguage[];
}

/** What a page's first read spreads in: `i18n` only when there is something to say. */
export type PublicI18n = { i18n?: PublicWords };

/** A page's words are kept under the core's scope, for every install. */
const CORE_SCOPE = 'workspace';
/** Answers kept per language and namespaces, under the words' version: a page is asked often, the words change seldom. */
const MEMO_MAX = 64;
const memos = new WeakMap<MetaDb, Map<string, PublicWords>>();

/** The words and languages for a page drawn in `tag` (`pl-PL`) that reads `namespaces` (`x`, `xChat`). */
export async function publicWords(meta: MetaDb, tag: string, namespaces: readonly string[]): Promise<PublicWords> {
  const version = await readI18nVersion(meta.db);
  const key = `${String(version)}|${tag}|${namespaces.join(',')}`;
  let memo = memos.get(meta);
  if (memo === undefined) memos.set(meta, (memo = new Map()));
  const held = memo.get(key);
  if (held !== undefined) return held;
  const words: Record<string, Record<string, string>> = {};
  for (const namespace of namespaces) {
    const changed = await packageWords(meta, CORE_SCOPE, EVERY_INSTALL, tag, [namespace], 'public');
    if (Object.keys(changed).length > 0) words[namespace] = changed;
  }
  const { languages, shipped } = await instanceLanguages(meta);
  const out: PublicWords = { ...(Object.keys(words).length > 0 ? { words } : {}), ...(shipped ? {} : { languages }) };
  if (memo.size >= MEMO_MAX) memo.clear();
  memo.set(key, out);
  return out;
}

/** `publicWords` as a page's first read carries it. */
export async function publicI18n(meta: MetaDb, tag: string, namespaces: readonly string[]): Promise<PublicI18n> {
  const found = await publicWords(meta, tag, namespaces);
  return found.words === undefined && found.languages === undefined ? {} : { i18n: found };
}

/**
 * The languages a stranger may be shown a form, a chat or a page in, in the server's order: its own languages,
 * then any of the eight it switched off (a form written in one is still served in it, as before a server had
 * languages of its own). A language a person added and switched off is not one.
 */
export async function offeredLanguages(meta: MetaDb): Promise<readonly string[]> {
  const { languages, shipped } = await instanceLanguages(meta);
  // The shipped eight keep the order a form's menu has always listed them in.
  if (shipped) return FORM_LANGUAGES;
  const own = languages.map((one) => one.tag);
  return [...own, ...FORM_LANGUAGES.filter((tag) => !own.includes(tag))];
}

/** The first of a reader's languages (`pl-PL`, `de`) the server offers: that tag, else the same language in another region; else English. */
export function pickOffered(offered: readonly string[], preferred: readonly string[]): string {
  for (const tag of preferred) {
    const exact = offered.find((one) => one.toLowerCase() === tag.toLowerCase());
    if (exact !== undefined) return exact;
    const base = tag.toLowerCase().split('-')[0];
    const near = offered.find((one) => one.toLowerCase().split('-')[0] === base);
    if (near !== undefined) return near;
  }
  return 'en-US';
}
