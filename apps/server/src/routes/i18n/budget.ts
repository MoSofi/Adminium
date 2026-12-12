// SPDX-License-Identifier: AGPL-3.0-only
/**
 * How many words an instance may store, measured from what ships.
 *
 * Two ceilings, checked before every write that adds words (one word, a batch,
 * an import, a copy):
 *
 * - **Per language,** over the namespaces a browser downloads overrides for:
 *   the largest language Adminium ships, times 1.5. That is a complete
 *   re-wording of the biggest catalogue with room to spare, so it only ever
 *   stops abuse. It used to be a fixed 256 KiB, sized when those namespaces held
 *   2,770 keys; they have since grown past 11,000, and a fixed number refused a
 *   full new language. Measured from the catalogue, it grows with it.
 * - **Per instance,** over every stored word in every language: a bound on the
 *   table itself, whatever the number of languages.
 *
 * A write is measured by what the store WILL hold afterwards: a word that
 * replaces another counts only the difference, so editing a word at the limit
 * is never refused for the words it replaces.
 */
import { LOCALES, loadLocaleBundle, type Namespace } from '@adminium/i18n';
import { flattenBundle, sourceIndex } from '@adminium/i18n/editing';

/**
 * Namespaces a browser downloads overrides for — what the per-language budget
 * is measured over.
 *
 * Each of `studio`, `email`, `dataio`, `files`, `project` and `roles` joined on
 * its way out of `common` (or as its own surface's words), where its bytes had
 * always counted. Leaving one off would quietly RAISE what a language may carry
 * rather than keep it. LATER is not FREE: a deferred namespace's bytes still
 * cross the wire to the same browser. `generated` is out, and correctly:
 * nothing fetches overrides for it.
 */
export const BUDGETED_NAMESPACES: readonly Namespace[] = [
  'common',
  'ui',
  'errors',
  'studio',
  'email',
  'automations',
  'dataio',
  'files',
  'project',
  'roles',
];

/** Room over the largest shipped language: a full re-wording, and half again. */
export const LANGUAGE_BUDGET_FACTOR = 1.5;

/**
 * Every stored word on the instance, in bytes. Thirty-odd packages in sixteen
 * languages, each re-worded in full, is far beneath it; a table that grows past
 * it is being filled, not translated.
 */
export const INSTANCE_BUDGET_BYTES = 32 * 1024 * 1024;

/** The language the words are written in; it ships every namespace, some of them inline. */
const SOURCE_TAG = 'en-US';

/**
 * The words one language ships for one namespace. English's are the source
 * itself: its first-paint namespaces ship inline with the instance, so the
 * language loader never hands them out.
 */
export async function shippedWords(tag: string, namespace: Namespace): Promise<ReadonlyMap<string, string>> {
  if (tag === SOURCE_TAG) return sourceIndex().get(namespace) ?? new Map<string, string>();
  const mod = await loadLocaleBundle(tag, namespace);
  return mod === null ? new Map<string, string>() : flattenBundle(mod.default);
}

let shipped: Promise<number> | null = null;

/** The UTF-8 bytes of the largest shipped language over the budgeted namespaces. Read once per process. */
export function largestShippedLanguageBytes(): Promise<number> {
  shipped ??= (async () => {
    let largest = 0;
    for (const locale of LOCALES) {
      let bytes = 0;
      for (const namespace of BUDGETED_NAMESPACES) {
        for (const value of (await shippedWords(locale.tag, namespace)).values()) bytes += Buffer.byteLength(value, 'utf8');
      }
      largest = Math.max(largest, bytes);
    }
    return largest;
  })();
  return shipped;
}

/** What one language may hold over the budgeted namespaces, in bytes. */
export async function languageBudgetBytes(): Promise<number> {
  return Math.ceil((await largestShippedLanguageBytes()) * LANGUAGE_BUDGET_FACTOR);
}

/** One word about to be written. */
export interface BudgetWrite {
  namespace: string;
  key: string;
  value: string;
}

/**
 * The bytes a store will hold after `writes`, given what it holds now and the
 * words they replace. Only words in `namespaces` count, when given.
 */
export function bytesAfter(
  currentBytes: number,
  existing: ReadonlyMap<string, string>,
  writes: readonly BudgetWrite[],
  namespaces?: readonly string[],
): number {
  const counted = namespaces === undefined ? null : new Set(namespaces);
  // The last write of one key wins, as it does in the store.
  const last = new Map<string, BudgetWrite>();
  for (const write of writes) last.set(`${write.namespace}:${write.key}`, write);
  let bytes = currentBytes;
  for (const [id, write] of last) {
    if (counted !== null && !counted.has(write.namespace)) continue;
    const before = existing.get(id);
    if (before !== undefined) bytes -= Buffer.byteLength(before, 'utf8');
    bytes += Buffer.byteLength(write.value, 'utf8');
  }
  return bytes;
}

/** `namespace:key` → stored value, the shape {@link bytesAfter} reads. */
export function storedWords(rows: readonly { namespace: string; key: string; value: string }[]): Map<string, string> {
  return new Map(rows.map((row) => [`${row.namespace}:${row.key}`, row.value]));
}
