// SPDX-License-Identifier: MIT
/**
 * WHAT A DOCUMENT SAYS, KEPT AS IT STOOD: everything a draw is given, as text
 * that reads back as the very same values, so a document drawn from it later
 * is the document that would have been drawn then.
 *
 * And the one way it may change: a document its add-on held back for a
 * missing detail was never handed out, and the detail may be filled in
 * afterwards. What was filled when the row was issued stays as it was; only
 * what was empty is taken from the record as it is now ({@link completed}),
 * and a part of a whole (the town of an address) only while the parts that
 * were there still say the same.
 */
import type { DocumentHolders } from '@adminium/meta';

import type { IssuedState } from './provider.js';

export interface Frozen<Source> {
  v: 1;
  /** The moment the row was issued: the document's own clock. */
  at: number;
  /** What the row became in that moment: only a kind its add-on makes for such rows is owed one. */
  as: IssuedState;
  locale: string;
  /** Null: it could not be read then. The settings it was issued under are kept all the same. */
  source: Source | null;
  mapping: Record<string, unknown>;
  options: Record<string, unknown>;
  settings: Record<string, unknown>;
  business: Record<string, unknown>;
  words: Record<string, string> | null;
  /** Whose the row was then (`holders.ts`), as hashes; null where the row could not be read. */
  holders: DocumentHolders | null;
  /** Of one that is held back: the columns of its row that may be filled in all the same, though the row is locked (`held-open.ts`). */
  open?: readonly string[] | undefined;
}

/** The marks of values JSON has no word for. */
const DATE = '$date';
const BIG = '$big';
const BYTES = '$bytes';
const OWN = '$own';
const MARKS: ReadonlySet<string> = new Set([DATE, BIG, BYTES, OWN]);

function packed(value: unknown): unknown {
  if (value instanceof Date) return { [DATE]: Number.isNaN(value.getTime()) ? null : value.toISOString() };
  if (typeof value === 'bigint') return { [BIG]: value.toString() };
  if (value instanceof Uint8Array) return { [BYTES]: Buffer.from(value).toString('base64') };
  if (Array.isArray(value)) return value.map(packed);
  if (value === null || typeof value !== 'object') return value;
  const keys = Object.keys(value);
  const out = Object.fromEntries(keys.map((key) => [key, packed((value as Record<string, unknown>)[key])]));
  // A value of the record's own that looks like a mark is wrapped, and never read as one.
  return keys.length === 1 && MARKS.has(keys[0]!) ? { [OWN]: out } : out;
}

function unpacked(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(unpacked);
  if (value === null || typeof value !== 'object') return value;
  const keys = Object.keys(value);
  const only = keys.length === 1 ? (value as Record<string, unknown>)[keys[0]!] : undefined;
  if (keys.length === 1) {
    if (keys[0] === DATE) return new Date(only === null ? Number.NaN : String(only));
    if (keys[0] === BIG) return BigInt(String(only));
    if (keys[0] === BYTES) return Buffer.from(String(only), 'base64');
    if (keys[0] === OWN) return Object.fromEntries(Object.entries(only as Record<string, unknown>).map(([key, one]) => [key, unpacked(one)]));
  }
  return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, unpacked(one)]));
}

export const freeze = <Source>(frozen: Frozen<Source>): string => JSON.stringify(packed(frozen));

/** What the row of a due became when it was kept; null where that is not known. */
export const keptAs = (due: { frozen: string | null }): IssuedState | null => (due.frozen === null ? null : (unfreeze(due.frozen)?.as ?? null));

/** Null for a text no version of this server reads. */
export function unfreeze<Source>(text: string): Frozen<Source> | null {
  try {
    const read = unpacked(JSON.parse(text)) as Frozen<Source>;
    return read.v === 1 ? read : null;
  } catch {
    return null;
  }
}

export const empty = (value: unknown): boolean => value === null || value === undefined || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.length === 0);

/** What makes sense only as a whole (an address, a bank account), as the add-on names it: the slots of the document, and its own settings. */
export interface Together {
  slots?: readonly (readonly string[])[] | undefined;
  settings?: readonly (readonly string[])[] | undefined;
}

/** What of the letterhead belongs together. The name is a whole of its own too: it is never a text that was taken apart. */
const LETTERHEAD: readonly (readonly string[])[] = [['name', 'lines', 'taxNumber'], ['name']];

/** A value to compare: blanks at the edges of a line and double ones say nothing, everything else does. */
const plain = (value: unknown): string => {
  if (empty(value)) return '';
  if (typeof value === 'string') return value.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
  return JSON.stringify(packed(Array.isArray(value) ? value.map((one: unknown) => (typeof one === 'string' ? plain(one) : one)) : value));
};

/** Whether a value is a bank account number: two letters, two digits, and the check they stand for (ISO 13616). */
function isAccount(value: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)) return false;
  let rest = 0;
  for (const sign of value.slice(4) + value.slice(0, 4)) rest = Number(String(rest) + String(Number.parseInt(sign, 36))) % 97;
  return rest === 1;
}

/** Whether a part still says what it said: as a whole, to the letter. Only an account number may be grouped another way. */
function isSame(then: unknown, now: unknown): boolean {
  if (plain(then) === plain(now)) return true;
  if (typeof then !== 'string' || typeof now !== 'string') return false;
  const account = then.replace(/\s+/g, '');
  return account === now.replace(/\s+/g, '') && isAccount(account);
}

/** The words of a value: blanks, line breaks and commas stand between them. */
const wordsOf = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap(wordsOf) : plain(value).split(/[\s,]+/).filter((word) => word !== ''));

/** A country as a document writes it: two letters. */
const COUNTRY = /^[A-Z]{2}$/;

/**
 * Whether a text was only taken apart: it is what the field says today and
 * what the parts say that were empty, put one after the other in any order,
 * no word more and none fewer. Only a country may be new: a text seldom names
 * its own.
 */
function wasTakenApart(then: unknown, now: unknown, parts: readonly unknown[]): boolean {
  const added = parts.map(wordsOf).filter((words) => words.length > 0);
  const isMadeOf = (text: readonly string[], pieces: readonly (readonly string[])[]): boolean =>
    text.length === 0
      ? pieces.every((words) => words.length === 1 && COUNTRY.test(words[0]!))
      : pieces.some((words, at) => words.every((word, n) => word === text[n]) && isMadeOf(text.slice(words.length), pieces.filter((_, other) => other !== at)));
  const text = wordsOf(then);
  const field = wordsOf(now);
  return added.length > 0 && text.length > field.length && isMadeOf(text, field.length === 0 ? added : [field, ...added]);
}

/** `stays`: the names whose empty value stays empty. `apart`: those whose text stands in several fields today. */
interface Judged {
  stays: string[];
  apart: string[];
}

/**
 * What of each whole can be filled in. Nothing, where a part that was filled
 * when the row was issued says something else today: the town of a new address
 * is no part of the old one, and a mistyped street put right since is another
 * one too. An address of one field that was taken apart into street, postcode
 * and town is the same address: that field is then read as it is today, so
 * that the town does not stand there twice.
 *
 * A name may be part of several wholes. What it says has to be the same in
 * each of them, so that a customer's name, which their address and their tax
 * number both belong to, is never read as a text that was taken apart.
 */
function judged(groups: readonly (readonly string[])[], then: (name: string) => unknown, now: (name: string) => unknown): Judged {
  const wholes = groups.map((group) => {
    const changed = group.filter((name) => !empty(then(name)) && !isSame(then(name), now(name)));
    const missing = group.filter((name) => empty(then(name)));
    const [only] = changed;
    return { changed, missing, apart: changed.length === 1 && wasTakenApart(then(only!), now(only!), missing.map(now)) ? only! : null };
  });
  const apart = new Set(wholes.flatMap((whole) => whole.apart ?? []));
  const stays = new Set<string>();
  // One refusal can be the reason of another: no text loses a town that another whole keeps from being filled in.
  for (let round = 0; round <= wholes.length; round += 1) {
    for (const { changed, missing, apart: name } of wholes) {
      if (changed.length === 0 || (name !== null && apart.has(name) && !missing.some((part) => stays.has(part)))) continue;
      for (const part of changed) apart.delete(part);
      for (const part of missing) stays.add(part);
    }
  }
  return { stays: [...stays], apart: [...apart] };
}

function filled<T extends Readonly<Record<string, unknown>>>(then: T, now: Readonly<Record<string, unknown>>, stays: ReadonlySet<string>, apart: ReadonlySet<string> = new Set()): T {
  const out: Record<string, unknown> = { ...then };
  for (const [key, value] of Object.entries(now)) if (apart.has(key) || (!stays.has(key) && empty(out[key]) && !empty(value))) out[key] = value;
  return out as T;
}

/** `then`, with what was empty in it taken from `now`, and what could not be taken because the rest of it changed. */
export function completed<T extends Readonly<Record<string, unknown>>>(then: T, now: Readonly<Record<string, unknown>>, groups: readonly (readonly string[])[] = []): { value: T; parted: string[] } {
  const { stays, apart } = judged(groups, (name) => then[name], (name) => now[name]);
  return { value: filled(then, now, new Set(stays), new Set(apart)), parted: stays };
}

export const completedLetterhead = <T extends Readonly<Record<string, unknown>>>(then: T, now: Readonly<Record<string, unknown>>): T => completed(then, now, LETTERHEAD).value;

/**
 * The same of all that was read around a row. `groups` are slots, looked up
 * where the mapping reads them. What a link leads to is completed only while
 * it leads to the same record. A list keeps the lines it had: a line of it is
 * completed by the same line, and only while there are as many.
 */
export function completedSource<
  Source extends { row: Readonly<Record<string, unknown>>; lookups: Readonly<Record<string, unknown>>; collections: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>; currency: string | null },
>(then: Source, now: Source, mapping: Readonly<Record<string, unknown>>, groups: readonly (readonly string[])[] = []): { source: Source; parted: string[] } {
  /** Where a slot is read: a column of the row, or `<link>.<column>` across one. */
  const placeOf = (slot: string): { link: string | null; key: string } | null => {
    const mapped = mapping[slot] as { ref?: unknown; column?: unknown } | null | undefined;
    if (mapped === null || typeof mapped !== 'object' || typeof mapped.column !== 'string') return null;
    return typeof mapped.ref === 'string' ? { link: mapped.ref, key: `${mapped.ref}.${mapped.column}` } : { link: null, key: mapped.column };
  };
  const read = (from: Source) => (slot: string): unknown => {
    const place = placeOf(slot);
    return place === null ? undefined : place.link === null ? from.row[place.key] : from.lookups[place.key];
  };
  const isElsewhere = (link: string): boolean => !empty(then.row[link]) && plain(then.row[link]) !== plain(now.row[link]);

  const { stays: changed, apart } = judged(groups, read(then), read(now));
  const stays = new Set(changed);
  for (const slot of Object.keys(mapping)) {
    const link = placeOf(slot)?.link ?? null;
    if (link !== null && isElsewhere(link) && empty(read(then)(slot))) stays.add(slot);
  }
  const inRow = (slots: readonly string[]): string[] => slots.map(placeOf).flatMap((place) => (place !== null && place.link === null ? [place.key] : []));
  const inLookups = (slots: readonly string[]): string[] => slots.map(placeOf).flatMap((place) => (place !== null && place.link !== null ? [place.key] : []));
  const elsewhere = Object.keys(now.lookups).filter((key) => isElsewhere(key.slice(0, key.indexOf('.'))));
  const collections = Object.fromEntries(
    Object.entries(then.collections).map(([key, lines]) => {
      const others = now.collections[key] ?? [];
      return [key, lines.length === others.length ? lines.map((line, at) => (plain(line['id']) === plain(others[at]!['id']) ? filled(line, others[at]!, new Set()) : line)) : lines];
    }),
  );
  return {
    source: { ...then, row: filled(then.row, now.row, new Set(inRow([...stays])), new Set(inRow(apart))), lookups: filled(then.lookups, now.lookups, new Set([...inLookups([...stays]), ...elsewhere]), new Set(inLookups(apart).filter((key) => !elsewhere.includes(key)))), collections, currency: then.currency ?? now.currency },
    // By name: the databases give a mapping back in an order of their own.
    parted: [...stays].sort(),
  };
}
