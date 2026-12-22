// SPDX-License-Identifier: MIT
/**
 * A payment service's own words, for the log.
 *
 * What a service says when it refuses ("Try again from 2026-12-31") is what a
 * person needs to put it right, and it may repeat what it was asked with: a
 * name in quotes, an address, an account number, a key. Those are taken out;
 * the sentence, its dates and its amounts stay. Staff who manage payments read
 * the words whole, on screen.
 */
const OUT = '[…]';
const MAX = 300;

/** A day, with or without its time: kept, though it is mostly digits. */
const MOMENT = /\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?/g;

const HIDDEN: readonly RegExp[] = [
  // What it was sent, repeated in quotes.
  /"[^"]*"|“[^”]*”|«[^»]*»|`[^`]*`|(?<![\p{L}\p{N}])(?:'(?:[^']|(?<=\p{L})'(?=\p{L}))*'|‘(?:[^’]|(?<=\p{L})’(?=\p{L}))*’)(?![\p{L}\p{N}])/gu,
  /[a-z][a-z0-9+.-]*:\/\/\S+/gi,
  /[^\s@<>(),;:]+@[^\s@<>(),;:]+/g,
  // Keys and tokens: long, and no plain word.
  /(?=[\w+/=.*-]*[\d_])[\w+/=-][\w+/=.*-]{14,}[\w+/=]/g,
  // An account's, a card's or a phone's number, also in groups.
  /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{2,4}){3,}\b/g,
  /\+?\d(?:[ ()./-]?\d){7,}/g,
];

const hide = (text: string): string => HIDDEN.reduce((left, one) => left.replace(one, OUT), text);

/** `message` without what says who, or opens anything. */
export function saidForLog(message: string): string {
  const text = message.replace(/\s+/g, ' ').trim();
  // Quotes first, over the whole sentence: a day inside them is hidden with them.
  const open = text.replace(HIDDEN[0]!, OUT);
  let out = '';
  let from = 0;
  for (const day of open.matchAll(MOMENT)) {
    // Digits that go on past it are a longer number, not a day.
    if (/[\w-]$/.test(open.slice(0, day.index)) || /^[\w-]/.test(open.slice(day.index + day[0].length))) continue;
    out += hide(open.slice(from, day.index)) + day[0];
    from = day.index + day[0].length;
  }
  out += hide(open.slice(from));
  return out.length > MAX ? `${out.slice(0, MAX)}…` : out;
}
