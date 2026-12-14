// SPDX-License-Identifier: MIT
/**
 * Deferred translations, marked so the compiler and a person can both see them.
 *
 * The other languages are typed against the English key set, so a missing key is
 * a compile error, not a quiet fallback: that is what stops a screen going
 * half-English. It also means a new screen needs seven translations at once, and
 * pasting the English into all eight hides the debt, since nothing can tell
 * pasted English from a translation.
 *
 * A word authored `en("Place order")` becomes optional in the other languages
 * (absent, not English-identical) and falls back to English at run time. A word
 * authored plainly stays required. A brand rather than `Partial<>`: `Partial`
 * would make every key optional, so a translation could be deleted with no
 * error. The brand makes exactly the deferred keys optional.
 *
 * It also makes the debt countable: `adminium-app untranslated` lists every key
 * authored `en("…")` in the app's committed ledger.
 *
 * No imports: this module is bundled into the app's screens.
 */

/** A string the other languages have not translated yet. */
export type Untranslated<T extends string> = T & { readonly __untranslated: unique symbol };

/**
 * Marks an English string as not yet translated.
 *
 * ```ts
 * export const screens = {
 *   "en-US": {
 *     "book.title": "Book a visit",         // required in all eight
 *     "book.newField": en("Choose a time"), // optional in the other seven
 *   },
 *   "de-DE": { "book.title": "Termin buchen" },
 * };
 * ```
 */
export const en = <T extends string>(source: T): Untranslated<T> => source as Untranslated<T>;

/** One language's shape: deferred keys optional, every other key required. */
export type Translated<EN> = {
  [K in keyof EN as EN[K] extends Untranslated<string> ? never : K]: string;
} & {
  [K in keyof EN as EN[K] extends Untranslated<string> ? K : never]?: string;
};
