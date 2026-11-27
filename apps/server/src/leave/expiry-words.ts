// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE WORDS OF AN EXPIRY NOTICE, in the person's language. The company keeps
 * the notice as its proof that somebody was told their days could lapse, so
 * each sentence says only what is really at risk: days that carry over are
 * never told they lapse at year end, and days within the carry are never told
 * anything lapses but the carry. Read from the compiled catalogue alone: an
 * adviser reads these as they ship, and no override changes them.
 */
import { createServerI18n } from '@adminium/i18n/server';
import { intlTagForLocale } from '@adminium/i18n';

export interface YearlyFigures {
  year: number;
  /** All in thousandths of a day. */
  left: number;
  carry: number;
  atRisk: number;
  carryUntil: string | null;
  yearEnd: string;
}

export interface ExpiryWords {
  /** The language the words are in, as the notice keeps it (`en-US`). */
  language: string;
  yearly(figures: YearlyFigures): string;
  fresh(figures: { year: number; left: number; takeBy: string }): string;
}

const days = (units: number): number => units / 1000;

const KEYS = {
  carryAndLapse: 'email:leaveExpiry.yearly.carryAndLapse',
  carryOnly: 'email:leaveExpiry.yearly.carryOnly',
  lapseOnly: 'email:leaveExpiry.yearly.lapseOnly',
  fresh: 'email:leaveExpiry.fresh',
  keep: 'email:leaveExpiry.keep',
} as const;

/** The words in a locale (`en_US`, `de_DE`…); US English for one with none. */
export async function expiryWordsFor(locale: string): Promise<ExpiryWords> {
  const i18n = await createServerI18n({ locale });
  const tag = intlTagForLocale(locale);
  const day = (civil: string): string => new Intl.DateTimeFormat(tag, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${civil}T12:00:00Z`));
  const t = (key: keyof typeof KEYS, values: Record<string, unknown>): string => i18n.t(KEYS[key], values);
  const keep = t('keep', {});
  return {
    language: tag,
    yearly(f) {
      const values = { year: String(f.year), left: days(f.left), carry: days(f.carry), atRisk: days(f.atRisk), yearEnd: day(f.yearEnd), carryUntil: f.carryUntil === null ? '' : day(f.carryUntil) };
      const key = f.carry > 0 ? (f.atRisk > 0 ? 'carryAndLapse' : 'carryOnly') : 'lapseOnly';
      return `${t(key, values)}\n\n${keep}`;
    },
    fresh(f) {
      return `${t('fresh', { year: String(f.year), left: days(f.left), takeBy: day(f.takeBy) })}\n\n${keep}`;
    },
  };
}
