// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A COUNTRY'S PRESET DOES NOT MODEL, in the reader's language: the
 * `limits` a preset states, as Get started shows them where HR picks a
 * country. The engine's own words, read from the compiled catalogue alone as
 * an expiry notice's are: an adviser reads these as they ship. A preset whose
 * limits the catalogue has no words for answers them as the preset states
 * them, in English.
 */
import type { leaveCore as core } from '@adminium/manifest';
import { createServerI18n } from '@adminium/i18n/server';

/** Each preset's limits, in the order the preset states them. */
export const LIMIT_KEYS: Readonly<Record<string, readonly string[]>> = {
  'england-wales': ['email:leaveLimits.englandWales.irregularHours', 'email:leaveLimits.englandWales.firstYear', 'email:leaveLimits.englandWales.leaveYear', 'email:leaveLimits.englandWales.carry', 'email:leaveLimits.englandWales.sickPay', 'email:leaveLimits.englandWales.toil', 'email:leaveLimits.englandWales.holidayPay'],
  germany: ['email:leaveLimits.germany.sixDays', 'email:leaveLimits.germany.waiting', 'email:leaveLimits.germany.extraByLaw', 'email:leaveLimits.germany.extraLikeStatutory', 'email:leaveLimits.germany.carry', 'email:leaveLimits.germany.holidays', 'email:leaveLimits.germany.pay'],
  us: ['email:leaveLimits.us.noFloor', 'email:leaveLimits.us.sickLeave', 'email:leaveLimits.us.noCap', 'email:leaveLimits.us.payout', 'email:leaveLimits.us.earning', 'email:leaveLimits.us.family'],
  france: ['email:leaveLimits.france.units', 'email:leaveLimits.france.fractionnement', 'email:leaveLimits.france.absences', 'email:leaveLimits.france.takingPeriod', 'email:leaveLimits.france.sickness'],
  denmark: ['email:leaveLimits.denmark.fifthWeek', 'email:leaveLimits.denmark.hindrance', 'email:leaveLimits.denmark.holidayPay', 'email:leaveLimits.denmark.partMonths', 'email:leaveLimits.denmark.feriefridage'],
  czechia: ['email:leaveLimits.czechia.hours', 'email:leaveLimits.czechia.weeksWorked', 'email:leaveLimits.czechia.publicEmployers', 'email:leaveLimits.czechia.rounding', 'email:leaveLimits.czechia.carry'],
};

export interface LimitWords {
  /** What a preset does not model, one plain sentence each: none for a preset that states nothing. */
  limitsOf(preset: core.LeavePreset | null | undefined): string[];
}

/** In a locale (`en_US`, `de_DE`…); US English for one with no words. */
export async function limitWordsFor(locale: string): Promise<LimitWords> {
  const i18n = await createServerI18n({ locale });
  return {
    limitsOf(preset) {
      const stated = preset?.limits ?? [];
      const keys = preset === null || preset === undefined ? undefined : LIMIT_KEYS[preset.key];
      // The catalogue's words only when they are the preset's own, sentence for sentence.
      if (keys === undefined || keys.length !== stated.length) return [...stated];
      return keys.map((key) => i18n.t(key));
    },
  };
}

/** The words of each locale, made once: a catalogue never changes while the server runs. */
export function limitWordsCache(): (locale: string) => Promise<LimitWords> {
  const made = new Map<string, Promise<LimitWords>>();
  return (locale) => {
    let words = made.get(locale);
    if (words === undefined) {
      words = limitWordsFor(locale);
      made.set(locale, words);
      words.catch(() => made.delete(locale));
    }
    return words;
  };
}
