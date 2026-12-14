// SPDX-License-Identifier: AGPL-3.0-only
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
