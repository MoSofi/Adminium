// SPDX-License-Identifier: MIT
/**
 * The languages every Adminium app with a customer side ships, by their BCP 47
 * tags. Every text in this package is written in all of them; a test holds
 * each record to the full list.
 *
 * Five are official EU languages (English, German, French, Danish, Czech).
 * Arabic and Chinese are not, so a statutory text in them is a translation and
 * says so.
 */

export const LOCALES = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
export type Locale = (typeof LOCALES)[number];

/** The languages with an official EU wording of a statutory text. */
export const EU_LANGUAGES: readonly Locale[] = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ'];

/** A text in every language. */
export type InEvery<T> = Record<Locale, T>;

/** Whether a string names one of the languages, so a caller can narrow an untyped tag. */
export const isLocale = (tag: unknown): tag is Locale => typeof tag === 'string' && (LOCALES as readonly string[]).includes(tag);

/** The language a tag falls back to: itself where shipped, else US English. */
export const localeOf = (tag: unknown): Locale => (isLocale(tag) ? tag : 'en-US');
