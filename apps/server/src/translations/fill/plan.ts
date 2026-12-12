// SPDX-License-Identifier: AGPL-3.0-only
/**
 * HOW A FILL IS CUT INTO BATCHES, AND WHAT EACH IS EXPECTED TO COST.
 *
 * A batch is at most {@link BATCH_KEYS_MAX} words, sized by what the model is
 * expected to WRITE: the English's tokens times a ratio for the language's
 * script (a Cyrillic or Devanagari word takes more tokens than its English,
 * a Chinese one about as many), times its plural forms, plus the JSON around
 * it. A batch closes when the next word would take it past
 * {@link BATCH_OUT_TOKENS}. Its `maxTokens` is half again what it is expected
 * to write, inside {@link CALL_OUT_TOKENS_MAX}, so an answer that runs long
 * is not cut off and one that runs away is.
 *
 * The estimate and the run cut the same list the same way, so the batches the
 * estimate counts are the batches the run sends.
 */
import { estimateTokens } from '@adminium/llm';

/** The most words one call is asked for. */
export const BATCH_KEYS_MAX = 40;
/** What one batch is expected to write, at most. */
export const BATCH_OUT_TOKENS = 3_000;
/** The most a call may write, whatever it was expected to. */
export const CALL_OUT_TOKENS_MAX = 6_000;
/** The JSON around one answer: its id, quotes, a comma. */
const ANSWER_OVERHEAD_TOKENS = 8;

/** Tokens a word in a script takes for one English token. */
const SCRIPT_RATIO: Readonly<Record<string, number>> = {
  Latn: 1.35,
  Cyrl: 2.2,
  Grek: 2.4,
  Armn: 2.6,
  Geor: 3,
  Arab: 2,
  Hebr: 2,
  Hans: 1.3,
  Hant: 1.3,
  Jpan: 1.4,
  Kore: 1.5,
  Thai: 3,
  Deva: 3.5,
  Beng: 3.5,
  Taml: 3.5,
  Telu: 3.5,
};
const OTHER_SCRIPT_RATIO = 2.5;

/** The script a language is written in (`Latn`, `Cyrl`, `Hans`…), from its tag; `Latn` when it cannot be told. */
export function scriptOf(tag: string): string {
  try {
    return new Intl.Locale(tag).maximize().script ?? 'Latn';
  } catch {
    return 'Latn';
  }
}

export function scriptRatio(tag: string): number {
  return SCRIPT_RATIO[scriptOf(tag)] ?? OTHER_SCRIPT_RATIO;
}

/** One word to fill, as a batch carries it. */
export interface FillWord {
  part: string;
  key: string;
  english: string;
  /** The plural forms the language writes, when the word is a plural. */
  forms: readonly string[] | null;
}

/** What one word is expected to cost the model to write. */
export function expectedOutTokens(word: FillWord, tag: string): number {
  const englishForms = word.forms === null ? 1 : Math.max(1, word.english.split('|').length);
  const forms = word.forms === null ? 1 : Math.max(1, word.forms.length / Math.min(englishForms, 2));
  return Math.ceil(estimateTokens(word.english) * scriptRatio(tag) * forms) + ANSWER_OVERHEAD_TOKENS;
}

/** The words, cut into batches, in order. */
export function cutBatches<W extends FillWord>(words: readonly W[], tag: string, maxKeys: number = BATCH_KEYS_MAX): W[][] {
  const batches: W[][] = [];
  let open: W[] = [];
  let tokens = 0;
  for (const word of words) {
    const cost = expectedOutTokens(word, tag);
    if (open.length > 0 && (open.length >= maxKeys || tokens + cost > BATCH_OUT_TOKENS)) {
      batches.push(open);
      open = [];
      tokens = 0;
    }
    open.push(word);
    tokens += cost;
  }
  if (open.length > 0) batches.push(open);
  return batches;
}

/** What one batch's call is allowed to write. */
export function batchMaxTokens(batch: readonly FillWord[], tag: string): number {
  const expected = batch.reduce((sum, word) => sum + expectedOutTokens(word, tag), 0);
  return Math.min(CALL_OUT_TOKENS_MAX, Math.ceil(expected * 1.5) + 256);
}

/** What one batch is expected to write. */
export function batchOutTokens(batch: readonly FillWord[], tag: string): number {
  return batch.reduce((sum, word) => sum + expectedOutTokens(word, tag), 0);
}
