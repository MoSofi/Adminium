// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CHECKS A MODEL'S WORD PASSES BEFORE IT IS WRITTEN.
 *
 * A person's word is held to the package's own rules (placeholders, plural
 * forms, a skin's limits). A model's word is held to those and to these as
 * well, because a model can be told things by the text it reads and can say
 * things nobody asked for:
 *
 *   - an answer for the words of the batch only (checked where the reply is
 *     read: an id the batch did not send is dropped);
 *   - not empty;
 *   - every plural category of the language, when the word is a plural;
 *   - no `{{`, no markup tag, web address, e-mail address or number that the
 *     English does not have;
 *   - at most four times as long as the English (an English shorter than
 *     four characters is measured as four, so "OK" may become "D'accord").
 *
 * A word that fails is repaired once, with what failed; one that fails again
 * is kept on the run for a person ("needs you"), never written.
 */
import { PLURAL_ORDER } from '../folder.js';

/** How a word writes its plural forms, and the forms the language needs. */
export type FillPlural = { kind: 'pipe'; forms: readonly string[] } | { kind: 'icu'; forms: readonly string[] } | null;

/** The longest a model's word may be, as a multiple of the English's length. */
export const FILL_LENGTH_FACTOR = 4;
/** An English shorter than this is measured as this long. */
const SHORTEST_MEASURE = 4;

const TAG = /<\/?[A-Za-z][^<>]*>/g;
const URL = /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const NUMBER = /\d+(?:[.,]\d+)*/g;
/** `{count}`, `{0}`, an ICU argument's head, an exact-match selector (`=0`): no number a person reads. */
const PLACEHOLDER = /\{[^{}]*\}|=\d+/g;
const CATEGORY = new RegExp(`(?:^|[\\s}])(${PLURAL_ORDER.join('|')})\\s*\\{`, 'g');

const found = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((match) => match[0]);

/** What `text` has that `english` lacks, by one pattern, each named once. */
function extra(text: string, english: string, pattern: RegExp, normalize: (value: string) => string = (value) => value): string[] {
  const own = new Set(found(english, pattern).map(normalize));
  return [...new Set(found(text, pattern).map(normalize))].filter((value) => !own.has(value));
}

/** The numbers a reader sees: placeholders and ICU selectors left out. */
const numbersOf = (text: string): string => text.replace(PLACEHOLDER, ' ');

/** Why a model's word may not be written as it is, in plain words; empty when it may. */
export function fillProblems(text: string, english: string, plural: FillPlural): string[] {
  const problems: string[] = [];
  if (text.trim() === '') return ['The answer is empty.'];
  if (plural !== null && plural.kind === 'pipe') {
    const forms = text.split('|');
    if (forms.length !== plural.forms.length) problems.push(`It needs ${String(plural.forms.length)} plural forms (${plural.forms.join(', ')}) joined by "|", and has ${String(forms.length)}.`);
    else if (forms.some((form) => form.trim() === '')) problems.push('One of its plural forms is empty.');
  }
  if (plural !== null && plural.kind === 'icu') {
    const written = new Set([...text.matchAll(CATEGORY)].map((match) => match[1]!));
    const missing = plural.forms.filter((form) => !written.has(form));
    if (missing.length > 0) problems.push(`It misses the plural form${missing.length === 1 ? '' : 's'} ${missing.join(', ')}.`);
  }
  if (text.includes('{{') && !english.includes('{{')) problems.push('It has "{{", which the English does not.');
  const tags = extra(text, english, TAG, (tag) => tag.toLowerCase());
  if (tags.length > 0) problems.push(`It has markup the English does not: ${tags.join(' ')}.`);
  const urls = extra(text, english, URL, (url) => url.toLowerCase());
  if (urls.length > 0) problems.push(`It has a web address the English does not: ${urls.join(' ')}.`);
  const emails = extra(text, english, EMAIL, (email) => email.toLowerCase());
  if (emails.length > 0) problems.push(`It has an e-mail address the English does not: ${emails.join(' ')}.`);
  const numbers = extra(numbersOf(text), numbersOf(english), NUMBER);
  if (numbers.length > 0) problems.push(`It has a number the English does not: ${numbers.join(' ')}.`);
  const most = Math.max(english.length, SHORTEST_MEASURE) * FILL_LENGTH_FACTOR;
  if (text.length > most) problems.push(`It is ${String(text.length)} characters long, more than four times the English (${String(english.length)}).`);
  return problems;
}
