// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A plural word, one field per plural category of the language.
 *
 * A package writes a plural in one of two forms, and saves it back the same
 * way: `pipe` (`"{count} item|{count} items"`, one form per category in CLDR's
 * order) or ICU (`{count, plural, one {…} other {…}}`). The categories and the
 * sample numbers beside each field come from `Intl.PluralRules`, so a language
 * added on the server gets its own forms without a table here.
 *
 * An ICU message is split only when the whole message is one plural argument
 * whose branches are categories; any other shape (text around it, `=0`,
 * `offset:`) is edited as one field, as it is written.
 */

/** CLDR's plural categories, in the order `pipe` forms are written. */
export const PLURAL_ORDER = ['zero', 'one', 'two', 'few', 'many', 'other'] as const;

/** The categories a language writes, in CLDR's order. */
export function pluralCategories(tag: string): string[] {
  let categories: readonly string[];
  try {
    categories = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  } catch {
    categories = ['other'];
  }
  return PLURAL_ORDER.filter((category) => categories.includes(category));
}

const SCAN = 1000;
const FRACTIONS = [1.5, 0.5, 2.5, 0.1];

/**
 * Numbers a category is used for, shortened: up to two runs of whole numbers
 * (`2–4, 22–24…`), else one fraction (`1.5`). Empty when none is found.
 */
export function sampleNumbers(tag: string, category: string): string {
  let rules: Intl.PluralRules;
  try {
    rules = new Intl.PluralRules(tag);
  } catch {
    return '';
  }
  const runs: [number, number][] = [];
  for (let n = 0; n <= SCAN; n += 1) {
    if (rules.select(n) !== category) continue;
    const last = runs[runs.length - 1];
    if (last !== undefined && last[1] === n - 1) last[1] = n;
    else runs.push([n, n]);
  }
  if (runs.length === 0) {
    const fraction = FRACTIONS.find((n) => rules.select(n) === category);
    return fraction === undefined ? '' : String(fraction);
  }
  const shown = runs.slice(0, 2).map(([from, to]) => (from === to ? String(from) : `${from}–${to}`));
  return shown.join(', ') + (runs.length > 2 || runs[runs.length - 1]![1] === SCAN ? '…' : '');
}

export interface IcuPlural {
  arg: string;
  forms: Record<string, string>;
}

/** The end of a `{…}` block that opens at `start`, braces balanced; -1 when it does not close. */
function blockEnd(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "'" && (text[i + 1] === '{' || text[i + 1] === '}')) {
      // A quoted brace: skip to the closing quote.
      const close = text.indexOf("'", i + 1);
      if (close < 0) return -1;
      i = close;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const HEAD = /^\{\s*([\w.]+)\s*,\s*plural\s*,/;

/** An ICU message that is one plural argument and nothing else, split by category; null for any other shape. */
export function splitIcuPlural(message: string): IcuPlural | null {
  const text = message.trim();
  const head = HEAD.exec(text);
  if (head === null || blockEnd(text, 0) !== text.length - 1) return null;
  const arg = head[1]!;
  const forms: Record<string, string> = {};
  let i = head[0].length;
  const body = text.slice(0, -1);
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i]!)) i += 1;
    if (i >= body.length) break;
    const name = /^[a-z]+/.exec(body.slice(i));
    if (name === null || !(PLURAL_ORDER as readonly string[]).includes(name[0])) return null;
    i += name[0].length;
    while (i < body.length && /\s/.test(body[i]!)) i += 1;
    if (body[i] !== '{') return null;
    const end = blockEnd(body, i);
    if (end < 0) return null;
    forms[name[0]] = body.slice(i + 1, end);
    i = end + 1;
  }
  return Object.keys(forms).length === 0 ? null : { arg, forms };
}

/** The forms back into one ICU message, in CLDR's order. */
export function joinIcuPlural(arg: string, forms: Record<string, string>, categories: readonly string[]): string {
  return `{${arg}, plural, ${categories.map((category) => `${category} {${forms[category] ?? ''}}`).join(' ')}}`;
}

/** A pipe plural's forms, one per category; missing ones are empty. */
export function splitPipe(value: string, categories: readonly string[]): Record<string, string> {
  const parts = value === '' ? [] : value.split('|');
  return Object.fromEntries(categories.map((category, i) => [category, parts[i] ?? '']));
}

export function joinPipe(forms: Record<string, string>, categories: readonly string[]): string {
  return categories.map((category) => forms[category] ?? '').join('|');
}

/**
 * How a plural word is edited in one language: the fields' first values, and
 * how they are saved. Null when it is edited as one field.
 */
export interface PluralFields {
  categories: string[];
  initial: Record<string, string>;
  join: (forms: Record<string, string>) => string;
}

export function pluralFields(form: 'pipe' | 'icu' | 'plain', categories: string[] | null, english: string, current: string): PluralFields | null {
  if (categories === null || categories.length === 0 || form === 'plain') return null;
  if (form === 'pipe') {
    return { categories, initial: splitPipe(current, categories), join: (forms) => joinPipe(forms, categories) };
  }
  const model = splitIcuPlural(english);
  if (model === null) return null;
  const now = current === '' ? { arg: model.arg, forms: {} } : splitIcuPlural(current);
  if (now === null) return null;
  const initial = Object.fromEntries(categories.map((category) => [category, now.forms[category] ?? '']));
  return { categories, initial, join: (forms) => joinIcuPlural(now.arg, forms, categories) };
}
