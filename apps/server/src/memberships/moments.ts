// SPDX-License-Identifier: MIT
/**
 * Moments and days as a member reads them in a mail: in their language, on
 * the app's own clock, with Latin digits; US English for a language the
 * server does not know, UTC for a zone it does not.
 */
import { tagForLocale, type LocaleId } from '@adminium/i18n';

/** A moment as the person reads it: their app's day and time, its zone named. */
export function momentText(at: number, locale: string, zone: string): string {
  let tag = 'en-US';
  try {
    tag = tagForLocale(locale as LocaleId);
  } catch {
    // An unknown locale reads as US English.
  }
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' };
  try {
    return new Intl.DateTimeFormat(`${tag}-u-nu-latn`, { ...options, timeZone: zone }).format(new Date(at));
  } catch {
    return new Intl.DateTimeFormat(`${tag}-u-nu-latn`, { ...options, timeZone: 'UTC' }).format(new Date(at));
  }
}

/** A day as the person reads it, on the app's clock. */
export function dayText(at: number, locale: string, zone: string): string {
  let tag = 'en-US';
  try {
    tag = tagForLocale(locale as LocaleId);
  } catch {
    // As above.
  }
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };
  try {
    return new Intl.DateTimeFormat(`${tag}-u-nu-latn`, { ...options, timeZone: zone }).format(new Date(at));
  } catch {
    return new Intl.DateTimeFormat(`${tag}-u-nu-latn`, { ...options, timeZone: 'UTC' }).format(new Date(at));
  }
}
