// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE REVIEW FILTER: what it finds in a review that passed the refusal of
 * web and e-mail addresses (`public-api/plain-text.ts`, `reviewText`).
 *
 * It runs on the server when a review is taken, on every review in every
 * mode, and answers reasons as codes, never the words that matched. Whether
 * a reason holds the review is the mode's (`reviews/publish.ts`): it holds
 * one only in "publish at once, hold flagged ones"; otherwise its reasons are
 * advice for staff. It never refuses.
 *
 *  1. `abuse`: a swear word or abuse from our own lists, all eight run on
 *     every review (a review stores no language). Whole words, after NFKC,
 *     case folding, marks taken off and the common letter swaps (`f4ck`),
 *     a letter written many times counted once; a German compound may hold
 *     one inside it. Never a single Han character, only phrases of two or
 *     more. A word of another language's list counts only when it is never
 *     an ordinary word in any of the eight, and never when it is an ordinary
 *     word of the review's own language (Danish "slut" is "end"). The
 *     business's names, the thing reviewed and the reviewer's own name never
 *     count. `name-abuse`: the same, on the name the review shows.
 *  2. `web-address`: one the refusal missed ("shop dot com", "bit ly", a
 *     domain with an ending the refusal's list does not know).
 *  3. `phone`: a run of 8 or more digits (10 in Chinese), every digit made
 *     0–9 first, joined only by spaces, `-`, `.`, `/`, `(`, `)` or a leading
 *     `+`. Dates, prices, "10/10", sizes and postcodes do not reach it.
 *  4. `copied`: the same words as another person's review of this app in
 *     the last 30 days, the body only, as read; only with 5 or more words, or
 *     15 or more letters in a script without spaces.
 *  5. `shouting`: 20 or more cased letters, 70 % of them capitals (so Arabic
 *     and Chinese are never checked), or one character 12 or more times in a
 *     row.
 * The business's own domain, e-mail and phone are taken out before 2 and 3.
 */
import { wordLists, type WordList } from './words/index.js';

/** The reasons, in the order they are kept and shown. */
export const REVIEW_HOLD_REASONS = ['abuse', 'web-address', 'phone', 'copied', 'shouting', 'name-abuse'] as const;
export type ReviewHoldReason = (typeof REVIEW_HOLD_REASONS)[number];

/** The business's own ways to be reached, as its settings give them: let through. */
export interface OwnContact {
  /** Whole addresses (`hello@shop.dk`). */
  emails: readonly string[];
  /** Domains (`shop.dk`): the domain and any part of it. */
  domains: readonly string[];
  /** Phone numbers as written: compared by their digits. */
  phones: readonly string[];
}

export const NO_OWN_CONTACT: OwnContact = { emails: [], domains: [], phones: [] };

/** Every kind of digit made 0–9 (Arabic-Indic, Persian, fullwidth). */
export function asciiDigits(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const digitsOf = (text: string) => asciiDigits(text).replace(/\D/g, '');

/** A run that may be a phone number: digits joined only by spaces, `-`, `.`, `/` and brackets, a `+` before. */
const PHONE_RUN = /\+?\(?\d[\d\s\-./()]*\d/g;
/** A date's shape (`12.10.2026`, `2026-12-10`, `12/10/26`): never a phone. */
const DATE = /^(?:\d{1,2}[./-]\d{1,2}[./-](?:\d{2}|\d{4})|\d{4}[./-]\d{1,2}[./-]\d{1,2})$/;

/** The text with the business's own addresses and numbers taken out, for judging only. */
export function withoutOwn(text: string, own: OwnContact): string {
  let out = text;
  for (const email of own.emails) if (email.trim() !== '') out = out.replace(new RegExp(escape(email.trim()), 'giu'), ' ');
  for (const domain of own.domains) {
    const bare = domain.trim().replace(/^www\./i, '');
    if (bare === '' || !bare.includes('.')) continue;
    out = out.replace(new RegExp(`(?:https?://)?(?:[a-z0-9-]+\\.)*${escape(bare)}(?![a-z0-9-])(?:/[^\\s]*)?`, 'giu'), ' ');
  }
  const mine = own.phones.map(digitsOf).filter((digits) => digits.length >= 6);
  if (mine.length > 0) {
    out = asciiDigits(out).replace(PHONE_RUN, (run) => {
      const digits = digitsOf(run);
      const tail = (one: string) => one.slice(-Math.min(9, one.length));
      return mine.some((own) => digits === own || (digits.length >= 7 && (own.endsWith(tail(digits)) || digits.endsWith(tail(own))))) ? ' ' : run;
    });
  }
  return out;
}

/** Letters as the lists are compared: NFKC, case folded, marks off, `ß` as `ss`, a letter written twice or more counted once. */
function folded(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/(\p{L})\1+/gu, '$1');
}

/** The common swaps inside a word that has a letter: `f4ck`, `$hit`, `b1tch`. */
const SWAPS: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

/** The words of a text, folded and swapped, in order. */
function tokens(text: string): string[] {
  const raw = text.normalize('NFKC').split(/[^\p{L}\p{N}@$!]+/u).filter((one) => one !== '');
  return raw
    .map((one) => one.replace(/^[@$!]+|[@$!]+$/g, ''))
    .map((one) => (/\p{L}/u.test(one) ? [...one].map((c) => SWAPS[c] ?? c).join('') : one))
    .map((one) => folded(one).replace(/[@$!]/g, ''))
    .filter((one) => one !== '');
}

const HAN = /\p{Script=Han}/u;
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

interface Matcher {
  /** Whole words (one or more), folded. */
  phrases: readonly string[][];
  /** Han phrases of two characters or more, matched anywhere. */
  han: readonly string[];
  /** Stems matched inside a word. */
  inside: readonly string[];
}

const matchers = new Map<string, Matcher>();

/** What counts in a review written in `locale`: its own list whole; another's words marked "everywhere"; never its own innocent words. */
function matcherFor(locale: string): Matcher {
  const known = matchers.get(locale);
  if (known !== undefined) return known;
  const lists = wordLists();
  const own: WordList | undefined = lists.find((list) => list.tag === locale) ?? lists.find((list) => list.tag.split('-')[0] === locale.split('-')[0]);
  const innocent = new Set((own?.innocent ?? []).map(folded));
  const words = new Set<string>();
  const inside = new Set<string>();
  for (const list of lists) {
    for (const word of list === own ? list.words : list.everywhere) if (!innocent.has(folded(word))) words.add(word);
    for (const stem of list.inside) if (list === own || list.everywhere.includes(stem)) inside.add(folded(stem));
  }
  const han = [...words].filter((word) => HAN.test(word)).map((word) => word.normalize('NFKC').toLowerCase().replace(/\s+/g, '')).filter((word) => [...word].length >= 2);
  const phrases = [...words].filter((word) => !HAN.test(word)).map(tokens).filter((parts) => parts.length > 0);
  const made = { phrases, han, inside: [...inside] };
  matchers.set(locale, made);
  return made;
}

/** Whether a text holds a word of abuse for a review in `locale`, the words in `spared` (the business's and the reviewer's names) aside. */
export function abuseIn(text: string, locale: string, spared: readonly string[] = []): boolean {
  if (text.trim() === '') return false;
  const matcher = matcherFor(locale);
  const keep = new Set(spared.flatMap(tokens));
  const words = tokens(text);
  for (const phrase of matcher.phrases) {
    for (let at = 0; at + phrase.length <= words.length; at += 1) {
      if (phrase.every((part, i) => words[at + i] === part) && !phrase.every((part) => keep.has(part))) return true;
    }
  }
  for (const word of words) {
    if (keep.has(word)) continue;
    if (matcher.inside.some((stem) => word.length > stem.length && word.includes(stem))) return true;
  }
  const flat = text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const sparedFlat = spared.map((one) => one.normalize('NFKC').toLowerCase().replace(/\s+/g, ''));
  return matcher.han.some((phrase) => flat.includes(phrase) && !sparedFlat.some((name) => name.includes(phrase)));
}

/**
 * Endings of real addresses the refusal's closed list does not hold
 * (`public-api/plain-text.ts`), none of them an ordinary short word in the
 * eight languages, read in lower case only: `myshop.bio`, `deals.pw`.
 */
const MORE_ENDINGS = [
  'bio', 'fyi', 'guru', 'ninja', 'rocks', 'photos', 'pics', 'games', 'yoga', 'salon', 'beauty', 'wtf', 'sex', 'porn', 'xxx', 'adult', 'bet', 'casino', 'poker',
  'dating', 'fans', 'reviews', 'coupons', 'discount', 'cheap', 'codes', 'pw', 'gl', 'gd', 'cx', 'nf', 'vu', 'mn', 'sx', 'tf', 'yt', 'kg', 'kh', 'lk', 'uz', 'iq',
];
const MORE_ENDING = new RegExp(`(?<![\\p{L}\\p{N}@.])[\\p{L}\\p{N}][\\p{L}\\p{N}-]{1,}(?:\\.[\\p{L}\\p{N}-]+)*\\.(?:${MORE_ENDINGS.join('|')})(?![\\p{L}\\p{N}])`, 'u');
/** A link shortener or a chat link, however its dot is dressed. */
const SHORT_LINK = /(?<![\p{L}\p{N}])(?:bit\s*[.,]?\s*ly|tinyurl|goo\s*[.,]\s*gl|t\s*[.,]\s*me|wa\s*[.,]\s*me|cutt\s*[.,]\s*ly|is\s*[.,]\s*gd)(?![\p{L}\p{N}])/iu;
/** An address spelt out: "shop dot com", "shop (punkt) de", "shop . com". */
const SPELT = /[\p{L}\p{N}-]{2,}\s*(?:[([]\s*)?(?:dot|punkt|point|prik|tečka|tecka|نقطة|点|點)(?:\s*[)\]])?\s*(?:com|net|org|info|biz|shop|store|online|site|de|fr|dk|cz|eu|uk|co|io|cn|tw|ru|me|app|xyz)(?![\p{L}\p{N}])|[\p{L}\p{N}-]{2,}\s+\.\s*(?:com|net|org|shop|de|fr|dk|cz|eu|cn|tw)(?![\p{L}\p{N}])/iu;

/** A web address the refusal let through: spelt out, a short link, a domain with an ending its list does not know. */
export function webAddressIn(text: string): boolean {
  const shown = text.normalize('NFKC');
  return SPELT.test(shown) || SHORT_LINK.test(shown) || MORE_ENDING.test(shown);
}

/** A phone number: eight digits or more (ten in Chinese), joined only by what a number is written with, never a date. */
export function phoneIn(text: string, locale: string): boolean {
  const least = locale.startsWith('zh') ? 10 : 8;
  for (const [run] of asciiDigits(text).matchAll(PHONE_RUN)) {
    const trimmed = run.trim();
    if (DATE.test(trimmed)) continue;
    // A gap of two spaces or more parts two numbers.
    if (trimmed.split(/\s{2,}/).some((part) => digitsOf(part).length >= least && !DATE.test(part.trim()))) return true;
  }
  return false;
}

/** Twenty cased letters or more, seven in ten of them capitals; or one character twelve times or more in a row. */
export function shoutingIn(text: string): boolean {
  if (/(.)\1{11,}/su.test(text)) return true;
  const cased = [...text].filter((c) => /[\p{Lu}\p{Ll}]/u.test(c));
  if (cased.length < 20) return false;
  return cased.filter((c) => /\p{Lu}/u.test(c)).length / cased.length >= 0.7;
}

/** A body as compared with others: folded, no punctuation, one space. */
export function copyKey(body: string | null): string | null {
  if (body === null) return null;
  const key = body.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (key === '') return null;
  const long = NO_SPACES.test(key) ? [...key.replace(/\s/g, '')].filter((c) => /[\p{L}\p{N}]/u.test(c)).length >= 15 : key.split(' ').length >= 5;
  return long ? key : null;
}

export interface FilterInput {
  title: string | null;
  body: string | null;
  /** The name the review will show. */
  shownName: string;
  /** The language the review was written in (the page's), `en-US` when none was said. */
  locale: string;
  own: OwnContact;
  /** The business's names, the thing reviewed and the reviewer's own name: never abuse. */
  spared: readonly string[];
  /** The bodies of other people's reviews of this app in the last 30 days, as {@link copyKey} keys them. */
  othersCopyKeys: ReadonlySet<string>;
}

/** What the filter finds in a review, as codes in their order. */
export function filterReview(input: FilterInput): ReviewHoldReason[] {
  const words = [input.title ?? '', input.body ?? ''].filter((one) => one !== '').join('\n');
  const judged = withoutOwn(words, input.own);
  const found = new Set<ReviewHoldReason>();
  if (abuseIn(words, input.locale, input.spared)) found.add('abuse');
  if (webAddressIn(judged)) found.add('web-address');
  if (phoneIn(judged, input.locale)) found.add('phone');
  const key = copyKey(input.body);
  if (key !== null && input.othersCopyKeys.has(key)) found.add('copied');
  if (shoutingIn(words)) found.add('shouting');
  // The name: abuse only, and the business's names aside, never the person's own name sparing itself.
  if (abuseIn(input.shownName, input.locale, [])) found.add('name-abuse');
  return REVIEW_HOLD_REASONS.filter((reason) => found.has(reason));
}
