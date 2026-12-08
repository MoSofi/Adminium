// SPDX-License-Identifier: MIT
/**
 * THE CODE PARTS ONLY ADMINIUM WRITES, and the typed settings each takes.
 * A site places a part by name; the part does the work a page of plain
 * elements can't (read a setting's opening hours, group a price list, build
 * a map link, ask for a booking), and a template can never bring a part of
 * its own.
 *
 * - `opening-hours`: the opening hours a site setting holds.
 * - `price-list`: rows of an entry grouped by a column, a price from a money
 *   column.
 * - `where-we-are`: the address a site setting holds, and a map link built
 *   from it (no map tiles are ever loaded).
 * - `booking-request`: a form with a date and a time, answered by the forms
 *   door like any site form; no availability logic.
 *
 * A setting a newer engine adds to a part is listed, not refused, under the
 * lenient read, like an element kind.
 *
 * Pure.
 */
import type { SitePartName, SiteTextUse } from './document.js';
import { COLUMN_RE, ENTRY_RE, SETTING_RE, WORD_KEY_RE } from './links.js';

type Setting = { kind: 'setting' } | { kind: 'entry' } | { kind: 'column' } | { kind: 'word' } | { kind: 'currency' } | { kind: 'switch' } | { kind: 'choice'; values: readonly string[] };

interface PartSpec {
  settings: Record<string, Setting>;
  required: readonly string[];
}

/** Each part's settings: what each holds, and which must be there. */
export const PART_SPECS: Readonly<Record<SitePartName, PartSpec>> = {
  'opening-hours': {
    settings: { hours: { kind: 'setting' }, title: { kind: 'word' }, note: { kind: 'word' }, layout: { kind: 'choice', values: ['list', 'table'] } },
    required: ['hours'],
  },
  'price-list': {
    settings: {
      entry: { kind: 'entry' },
      name: { kind: 'column' },
      price: { kind: 'column' },
      group: { kind: 'column' },
      description: { kind: 'column' },
      currency: { kind: 'currency' },
      title: { kind: 'word' },
      note: { kind: 'word' },
    },
    required: ['entry', 'name', 'price'],
  },
  'where-we-are': {
    settings: { address: { kind: 'setting' }, title: { kind: 'word' }, note: { kind: 'word' }, mapLink: { kind: 'switch' } },
    required: ['address'],
  },
  'booking-request': {
    settings: {
      entry: { kind: 'entry' },
      date: { kind: 'column' },
      time: { kind: 'column' },
      name: { kind: 'column' },
      contact: { kind: 'column' },
      people: { kind: 'column' },
      note: { kind: 'column' },
      title: { kind: 'word' },
      submit: { kind: 'word' },
      done: { kind: 'word' },
    },
    required: ['entry', 'date', 'time', 'name', 'contact', 'submit', 'done'],
  },
};

const SETTING_WORDS: Record<Setting['kind'], string> = {
  setting: "a site setting's key",
  entry: "an entry's name",
  column: 'a column',
  word: 'a word key',
  currency: 'a currency code such as EUR',
  switch: 'true or false',
  choice: '',
};

/** A part's settings in a line, the ones it needs first: `hours (a site setting's key, needed), title (a word key), …`. */
export function partSettingsInWords(part: SitePartName): string {
  const spec = PART_SPECS[part];
  const keys = Object.keys(spec.settings).sort((a, b) => Number(!spec.required.includes(a)) - Number(!spec.required.includes(b)));
  return keys
    .map((key) => {
      const setting = spec.settings[key]!;
      const what = setting.kind === 'choice' ? setting.values.join(' or ') : SETTING_WORDS[setting.kind];
      return `${key} (${what}${spec.required.includes(key) ? ', needed' : ''})`;
    })
    .join(', ');
}

/** A part's settings that name word keys, and what each word is used for. */
export function partWordSettings(part: SitePartName): { key: string; use: SiteTextUse }[] {
  return Object.entries(PART_SPECS[part].settings)
    .filter(([, setting]) => setting.kind === 'word')
    .map(([key]) => ({ key, use: key === 'title' ? 'heading' : key === 'submit' ? 'label' : 'short' }));
}

const CURRENCY_RE = /^[A-Z]{3}$/;

export interface PartProblem {
  path: string;
  message: string;
  /** A setting this version doesn't know (listed, not refused, under the lenient read). */
  unknown?: true;
}

/** Every reason these are not a part's settings, with their places. */
export function partProblems(part: SitePartName, settings: Record<string, unknown>, at: string, lenient: boolean): PartProblem[] {
  const spec = PART_SPECS[part];
  const problems: PartProblem[] = [];
  for (const [key, value] of Object.entries(settings)) {
    const setting = spec.settings[key];
    const path = `${at}.${key}`;
    if (setting === undefined) {
      problems.push(lenient ? { path, message: 'unknown setting', unknown: true } : { path, message: 'unknown setting' });
      continue;
    }
    const kind = setting.kind;
    const bad = (message: string) => problems.push({ path, message });
    switch (kind) {
      case 'setting':
        if (typeof value !== 'string' || !SETTING_RE.test(value)) bad('is the key of a site setting');
        break;
      case 'entry':
        if (typeof value !== 'string' || !ENTRY_RE.test(value)) bad("is the name of one of the app's entries");
        break;
      case 'column':
        if (typeof value !== 'string' || !COLUMN_RE.test(value)) bad('is a column');
        break;
      case 'word':
        if (typeof value !== 'string' || !WORD_KEY_RE.test(value)) bad('is a word key');
        break;
      case 'currency':
        if (typeof value !== 'string' || !CURRENCY_RE.test(value)) bad('is a currency code such as EUR');
        break;
      case 'switch':
        if (typeof value !== 'boolean') bad('is true or false');
        break;
      case 'choice':
        if (!setting.values.includes(value as string)) bad(`is one of ${setting.values.join(', ')}`);
    }
  }
  for (const key of spec.required) if (settings[key] === undefined) problems.push({ path: `${at}.${key}`, message: `${part} needs ${key}` });
  return problems;
}
