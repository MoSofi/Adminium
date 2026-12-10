// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Numbers, changes and days in the reader's own language: its digits (Arabic
 * in ar-EG), its separators, and a day as "3 Dec" or its equivalent.
 */

const numbers = new Map<string, Intl.NumberFormat>();
const percents = new Map<string, Intl.NumberFormat>();
const days = new Map<string, Intl.DateTimeFormat>();

function held<T>(cache: Map<string, T>, locale: string, make: () => T): T {
  let found = cache.get(locale);
  if (found === undefined) {
    found = make();
    cache.set(locale, found);
  }
  return found;
}

export function formatCount(locale: string, value: number): string {
  return held(numbers, locale, () => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })).format(Math.round(value));
}

/** A change as a signed whole percent: "+12%", "−2%". */
export function formatChange(locale: string, ratio: number): string {
  const text = held(percents, locale, () => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' })).format(ratio);
  // A typographic minus, as the comp draws it, where the locale writes a hyphen.
  return text.replace('-', '−');
}

/** A share of a whole as a whole percent: "66%". */
export function formatShare(locale: string, ratio: number): string {
  return held(percents, `${locale}|share`, () => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })).format(ratio);
}

/** A day (`YYYY-MM-DD`) as the locale writes a short date: "3 Dec". */
export function formatDay(locale: string, day: string): string {
  const at = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(at)) return day;
  return held(days, locale, () => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })).format(new Date(at));
}

/** A country by its code, in the reader's language; the code itself where the browser has no name for it. */
export function countryName(locale: string, code: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/** A language by its base tag, in the reader's language. */
export function languageName(locale: string, tag: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

/** Whether a language is written right to left. */
export function isRtl(locale: string): boolean {
  const base = locale.split('-')[0]?.toLowerCase() ?? '';
  return base === 'ar' || base === 'he' || base === 'fa' || base === 'ur';
}
