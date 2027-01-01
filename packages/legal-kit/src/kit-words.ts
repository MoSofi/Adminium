// SPDX-License-Identifier: MIT
/**
 * The kit's words by id, and the one way to read them in a language the kit
 * does not ship.
 *
 * Every word set below is written in the kit's own languages (`LOCALES`), and
 * there it is locked: a business cannot change the law's words. A server that
 * offers another language may have its words written there once, by a person
 * who answers for them (never a machine). Those come back as a flat map of the
 * ids here (`email.receipt.subject`, `email.receipt.paras.0`), and
 * `kitWordsIn` lays them over the kit's English: a word nobody wrote stays
 * English, so nothing is ever missing.
 *
 * Product research, not legal advice.
 */
import { CONTRACT_STEP_WORDS } from './contract-steps.js';
import { LEGAL_EMAIL_WORDS } from './email-words.js';
import { GUARANTEE_NOTICE } from './guarantee-notice.js';
import { BUTTON_WORDS, CANCEL_PAGE_WORDS, CHECKOUT_WORDS, EARLY_ACCESS_DIGITAL, EARLY_START_REQUEST, ECOMMERCE_STEPS, FULL_STOP, NO_WITHDRAWAL, WITHDRAWAL_BUTTONS } from './lines.js';
import { isLocale, LOCALES, type InEvery, type Locale } from './locales.js';
import { LEGAL_NEED_WORDS } from './needs.js';
import { overlayWords } from './overlay.js';
import { GUARANTEE, MODEL_FORM } from './texts.js';
import { VISIT_BANNER_WORDS, VISIT_NOTICE_WORDS } from './visit-notice.js';

/** The word sets, by the id their words start with. */
export const KIT_WORD_SETS = {
  guarantee: GUARANTEE,
  guaranteeNotice: GUARANTEE_NOTICE,
  modelForm: MODEL_FORM,
  email: LEGAL_EMAIL_WORDS,
  buttons: BUTTON_WORDS,
  withdrawalButtons: WITHDRAWAL_BUTTONS,
  cancelPage: CANCEL_PAGE_WORDS,
  noWithdrawal: NO_WITHDRAWAL,
  fullStop: FULL_STOP,
  earlyStart: EARLY_START_REQUEST,
  earlyAccess: EARLY_ACCESS_DIGITAL,
  ecommerceSteps: ECOMMERCE_STEPS,
  checkout: CHECKOUT_WORDS,
  contractSteps: CONTRACT_STEP_WORDS,
  needs: LEGAL_NEED_WORDS,
  visitNotice: VISIT_NOTICE_WORDS,
  visitBanner: VISIT_BANNER_WORDS,
} as const satisfies Record<string, InEvery<unknown>>;

export type KitWordSet = keyof typeof KIT_WORD_SETS;

/** The scope a server keeps the kit's words under. */
export const KIT_LEGAL_SCOPE = 'kit:legal';

function flatten(value: unknown, at: string, out: Record<string, string>): void {
  if (typeof value === 'string') out[at] = value;
  else if (Array.isArray(value)) value.forEach((item, index) => flatten(item, `${at}.${String(index)}`, out));
  else if (value !== null && typeof value === 'object') for (const [key, item] of Object.entries(value)) flatten(item, `${at}.${key}`, out);
}

/** Every word of the kit in one of its languages, by id. A word that is not text (a builder) has no id. */
export function kitWords(locale: Locale): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, set] of Object.entries(KIT_WORD_SETS)) flatten((set as InEvery<unknown>)[locale], id, out);
  return out;
}

/** The kit's English by id: the model a person writes another language from. */
// Marked pure so a bundle that never reads it drops it, and with it every set it would flatten.
export const KIT_ENGLISH: Readonly<Record<string, string>> = /* @__PURE__ */ kitWords('en-US');

/** Whether the kit ships a language itself (`de-DE`): its words there are locked. */
export const shipsKitLanguage = (tag: string): boolean => isLocale(tag);

/**
 * One word set in a language (`de-DE`, `pl-PL`). In a language the kit ships, its own words, whatever `written`
 * says: they are locked. In another, the English with the words written there laid over it, by id.
 */
export function kitWordsIn<S extends KitWordSet>(set: S, tag: string, written: Readonly<Record<string, string>> = {}): (typeof KIT_WORD_SETS)[S][Locale] {
  return kitSetIn<(typeof KIT_WORD_SETS)[S][Locale]>(KIT_WORD_SETS[set] as InEvery<(typeof KIT_WORD_SETS)[S][Locale]>, set, tag, written);
}

/**
 * The same as `kitWordsIn`, handed the set itself (`kitSetIn(GUARANTEE, 'guarantee', tag, written)`), so a bundle
 * carries only the sets it names instead of all of them. `id` is the set's id in `KIT_WORD_SETS`.
 */
export function kitSetIn<T>(words: InEvery<T>, id: KitWordSet, tag: string, written: Readonly<Record<string, string>> = {}): T {
  if (isLocale(tag)) return words[tag];
  return overlayWords(words['en-US'], id, written) as T;
}

/** The kit's languages, for a caller that lists where its words are locked. */
export const KIT_LANGUAGES: readonly Locale[] = LOCALES;
