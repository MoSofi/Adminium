// SPDX-License-Identifier: AGPL-3.0-only
/**
 * EXPORT FOR ADMINIUM: the file of a package's words a server sends back.
 *
 * A server's people change a package's words in one language; the ones that
 * differ from what the package ships may go back to the package, for a later
 * release. The file is `adminium-words/1`:
 *
 *   {
 *     "format": "adminium-words/1",
 *     "package": { "kind": "app", "key": "shop", "version": "1.4.2" },
 *     "language": "pl-PL",
 *     "fluent": true,
 *     "entries": [{ "part", "key", "text", "origin", "english" }]
 *   }
 *
 * It names the package, its version, the language and each word with the
 * English it was written against. Never the server, its address, an install,
 * a business or a person: the schema is strict, so a field that would say
 * one cannot be added by accident. `adminium words accept` reads the same
 * schema when it writes a file into a repository.
 *
 * Before a word is offered, its text is read for what a business or a person
 * put in it by the way (the flags): the business's own name and details, the
 * server's legal identity, a user's name, a web address, an e-mail address, a
 * phone number, a price. A flagged word is offered unticked, with the
 * fragment marked. A fragment the English has too is the package's own, and
 * is not flagged.
 */
import { z } from 'zod';

export const ADMINIUM_WORDS_FORMAT = 'adminium-words/1';
/** The file's name ends so: `<key>-<version>.<tag>.adminium-words.json`. */
export const ADMINIUM_WORDS_SUFFIX = '.adminium-words.json';

/** Who wrote a word that is offered: a person, a model, an import, or a word accepted from elsewhere. */
export const EXPORT_ORIGINS = ['person', 'ai', 'import', 'accepted'] as const;
export type ExportOrigin = (typeof EXPORT_ORIGINS)[number];

/** The kinds of package whose words go back. A skin's, a site's and the legal kit's never do. */
export const EXPORT_KINDS = ['core', 'app', 'addon'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

const TAG = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|\d{3}))?$/;

export const adminiumWordsEntry = z
  .object({
    part: z.string().min(1).max(64),
    key: z.string().min(1).max(1000),
    text: z.string().max(4000),
    origin: z.enum(EXPORT_ORIGINS),
    /** The English the word was written against, as the server read it. */
    english: z.string().max(4000),
  })
  .strict();

export const adminiumWordsFile = z
  .object({
    format: z.literal(ADMINIUM_WORDS_FORMAT),
    package: z
      .object({
        kind: z.enum(EXPORT_KINDS),
        key: z.string().min(1).max(120),
        version: z.string().min(1).max(64),
      })
      .strict(),
    language: z.string().regex(TAG),
    /** The sender says they speak the language fluently. Accepted words are `contributed` either way. */
    fluent: z.boolean(),
    entries: z.array(adminiumWordsEntry).max(50_000),
  })
  .strict();

export type AdminiumWordsFile = z.infer<typeof adminiumWordsFile>;
export type AdminiumWordsEntry = z.infer<typeof adminiumWordsEntry>;

/** `shop-1.4.2.pl-PL.adminium-words.json`. */
export function adminiumWordsFileName(key: string, version: string, tag: string): string {
  return `${key}-${version}.${tag}${ADMINIUM_WORDS_SUFFIX}`;
}

// --- the flags -----------------------------------------------------------------

/**
 * Why a word is offered unticked: the business's name or details (an
 * install's identity, the server's legal identity), a user's name, an e-mail
 * address, a web address, a price, a phone number. In this order a fragment
 * two kinds match is named once, by the first.
 */
export const FLAG_KINDS = ['business', 'legal', 'person', 'email', 'url', 'price', 'phone'] as const;
export type FlagKind = (typeof FLAG_KINDS)[number];

export interface WordFlag {
  kind: FlagKind;
  /** The fragment's place in the text, in UTF-16 code units: `text.slice(start, end)`. */
  start: number;
  end: number;
  text: string;
  /** What it matched when that is a name the server knows: the business's, a user's. */
  source: string | null;
}

/** What the server knows of the businesses and people on it. */
export interface KnownNames {
  /** Every install's business identity: names, address lines, e-mail, phone, register. */
  business: readonly string[];
  /** The server's legal identity, and the name the business goes by. */
  legal: readonly string[];
  /** Users' names. */
  people: readonly string[];
}

export const NO_NAMES: KnownNames = { business: [], legal: [], people: [] };

const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NOT_WORD_BEFORE = '(?<![\\p{L}\\p{N}])';
const NOT_WORD_AFTER = '(?![\\p{L}\\p{N}])';

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
/** A web address with its scheme or `www.`, or a bare domain on a common top-level domain, with any path. */
const URL_PATTERN = new RegExp(
  '(?:https?:\\/\\/|www\\.)[^\\s<>"\')\\]]+' +
    `|${NOT_WORD_BEFORE}(?<![@.\\-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+` +
    '(?:com|org|net|io|dev|app|shop|store|online|site|info|biz|co|eu|uk|de|pl|fr|cz|dk|nl|es|it|at|ch|se|no|example)' +
    `(?:\\/[^\\s<>"')\\]]*)?${NOT_WORD_AFTER}`,
  'giu',
);
/** Digits in groups, perhaps with a leading `+` or `(`: a phone number has seven to fifteen. */
const PHONE = /(?<![\p{L}\p{N}{])(?:\+|\(\d)?\d[\d ()./-]{5,}\d(?![\p{L}\p{N}}])/gu;
const CURRENCY = '(?:[$€£¥₹₽]|zł|kr|Kč|Ft|lei|(?:USD|EUR|GBP|PLN|CHF|CZK|DKK|SEK|NOK|HUF|JPY|CNY|AED|EGP))';
const AMOUNT = '\\d[\\d.,\\u00a0\\u202f ]*\\d|\\d';
const PRICE = new RegExp(`${CURRENCY}\\s?(?:${AMOUNT})|(?:${AMOUNT})[\\s\\u00a0\\u202f]?${CURRENCY}${NOT_WORD_AFTER}`, 'gu');
/** A date or a time is not a phone number. */
const DATE_LIKE = /^\d{4}-\d{2}-\d{2}$|^\d{1,2}[./]\d{1,2}[./]\d{2,4}$/;

function* matches(text: string, pattern: RegExp): Generator<{ start: number; end: number; text: string }> {
  pattern.lastIndex = 0;
  for (const match of text.matchAll(pattern)) {
    const found = match[0].trimEnd().replace(/[.,]+$/, '');
    if (found === '') continue;
    yield { start: match.index, end: match.index + found.length, text: found };
  }
}

/** The fragments worth looking for in a name the server knows: the whole of it, at least three letters. */
function usable(values: readonly string[]): string[] {
  const out = new Set<string>();
  for (const value of values) {
    for (const line of value.split('\n')) {
      const trimmed = line.trim();
      if (trimmed.length >= 3) out.add(trimmed);
    }
  }
  return [...out].sort((a, b) => b.length - a.length);
}

/** A person's name and its parts (`Sam Okafor`, `Sam`, `Okafor`), at least three letters each. */
function nameParts(names: readonly string[]): string[] {
  const out = new Set<string>();
  for (const name of names) {
    const trimmed = name.trim();
    if (trimmed.length >= 3) out.add(trimmed);
    for (const part of trimmed.split(/\s+/)) if (part.length >= 3 && /^\p{Lu}/u.test(part)) out.add(part);
  }
  return [...out].sort((a, b) => b.length - a.length);
}

/**
 * What in `text` a business or a person put there, and where. `english` is
 * what the package ships: a fragment it has too is the package's own.
 */
export function flagsOf(text: string, english: string, known: KnownNames): WordFlag[] {
  const englishLower = english.toLowerCase();
  const own = (fragment: string): boolean => englishLower.includes(fragment.toLowerCase());
  const found: WordFlag[] = [];

  for (const [kind, values] of [['business', known.business], ['legal', known.legal]] as const) {
    for (const value of usable(values)) {
      if (own(value)) continue;
      const pattern = new RegExp(`${NOT_WORD_BEFORE}${escape(value)}${NOT_WORD_AFTER}`, 'giu');
      for (const one of matches(text, pattern)) found.push({ kind, ...one, source: value });
    }
  }
  // A name as written, or bent by the language's grammar (Sam → Sama, Samowi): a few lower-case letters after it.
  for (const name of nameParts(known.people)) {
    if (own(name)) continue;
    const pattern = new RegExp(`${NOT_WORD_BEFORE}${escape(name)}\\p{Ll}{0,3}${NOT_WORD_AFTER}`, 'gu');
    for (const one of matches(text, pattern)) found.push({ kind: 'person', ...one, source: name });
  }
  for (const one of matches(text, EMAIL)) if (!own(one.text)) found.push({ kind: 'email', ...one, source: null });
  for (const one of matches(text, URL_PATTERN)) if (!own(one.text)) found.push({ kind: 'url', ...one, source: null });
  for (const one of matches(text, PHONE)) {
    const digits = one.text.replace(/\D/g, '').length;
    if (digits < 7 || digits > 15 || DATE_LIKE.test(one.text) || own(one.text)) continue;
    found.push({ kind: 'phone', ...one, source: null });
  }
  for (const one of matches(text, PRICE)) if (!own(one.text)) found.push({ kind: 'price', ...one, source: null });

  // One flag per fragment: the first kind that matched it wins, a later overlapping one is dropped.
  const rank = (kind: FlagKind): number => FLAG_KINDS.indexOf(kind);
  const kept: WordFlag[] = [];
  for (const flag of [...found].sort((a, b) => rank(a.kind) - rank(b.kind) || a.start - b.start || b.end - a.end)) {
    if (kept.some((one) => flag.start < one.end && one.start < flag.end)) continue;
    kept.push(flag);
  }
  return kept.sort((a, b) => a.start - b.start);
}
