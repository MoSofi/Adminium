// SPDX-License-Identifier: MIT
/**
 * Lays words written by id over a word set: `at` is the set's id, and a word's id is its path in the set
 * (`email.receipt.paras.0`). A word nobody wrote, or wrote empty, stays as it was.
 */
export function overlayWords(value: unknown, at: string, written: Readonly<Record<string, string>>): unknown {
  if (typeof value === 'string') {
    const word = written[at];
    return word === undefined || word === '' ? value : word;
  }
  if (Array.isArray(value)) return value.map((item, index) => overlayWords(item, `${at}.${String(index)}`, written));
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, overlayWords(item, `${at}.${key}`, written)]));
  return value;
}
