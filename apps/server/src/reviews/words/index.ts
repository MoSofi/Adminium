// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE REVIEW FILTER'S WORD LISTS: one per language, encoded (see
 * `scripts/review-words.mjs`), decoded once when first asked for.
 */
import { AR_EG } from './ar-EG.js';
import { CS_CZ } from './cs-CZ.js';
import { DA_DK } from './da-DK.js';
import { DE_DE } from './de-DE.js';
import { EN_US } from './en-US.js';
import { FR_FR } from './fr-FR.js';
import { ZH_CN } from './zh-CN.js';
import { ZH_TW } from './zh-TW.js';

/** One language's list as the file keeps it: each entry base64 of its UTF-8 text. */
export interface EncodedWordList {
  tag: string;
  /** Words and phrases of abuse. */
  words: readonly string[];
  /** Of `words`, those never an ordinary word in any of the eight languages: they count in a review of any language. */
  everywhere: readonly string[];
  /** Stems that count inside a longer word (German compounds). */
  inside: readonly string[];
  /** This language's ordinary words that another list holds: never counted in a review written in it. */
  innocent: readonly string[];
}

export type WordList = EncodedWordList;

const ENCODED: readonly EncodedWordList[] = [EN_US, DE_DE, FR_FR, DA_DK, CS_CZ, AR_EG, ZH_CN, ZH_TW];

let decoded: readonly WordList[] | null = null;

/** The eight lists, decoded. */
export function wordLists(): readonly WordList[] {
  if (decoded !== null) return decoded;
  const plain = (list: readonly string[]) => list.map((one) => Buffer.from(one, 'base64').toString('utf8'));
  decoded = ENCODED.map((list) => ({ tag: list.tag, words: plain(list.words), everywhere: plain(list.everywhere), inside: plain(list.inside), innocent: plain(list.innocent) }));
  return decoded;
}
