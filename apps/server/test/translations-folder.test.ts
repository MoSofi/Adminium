// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A package's `translations/` folder, read and checked: the index, the key
 * grammar, both plural forms for a language with four categories, partial
 * languages, placeholders, and manifest labels keyed by their English.
 */
import { describe, expect, it } from 'vitest';

import {
  WORD_KEY_MAX,
  englishKeys,
  hasErrors,
  manifestEnglishOf,
  manifestWordKey,
  pipeForms,
  readTranslationsFolder,
  splitWordKey,
  type FolderProblem,
} from '../src/translations/folder.js';

type Files = Record<string, unknown>;

const reader = (files: Files) => async (path: string) => (path in files ? Buffer.from(typeof files[path] === 'string' ? (files[path] as string) : JSON.stringify(files[path])) : null);

const index = (extra: Record<string, unknown> = {}) => ({
  format: 'adminium-translations/1',
  english: 'en-US',
  languages: ['en-US', 'de-DE'],
  parts: ['customer'],
  plural: 'pipe',
  ...extra,
});

const messages = (problems: readonly FolderProblem[], level: 'error' | 'warning' = 'error') =>
  problems.filter((problem) => problem.level === level).map((problem) => `${problem.path}${problem.key === undefined ? '' : ` ${problem.key}`}: ${problem.message}`);

describe('a translations folder', () => {
  it('is no folder at all when there is no index', async () => {
    expect(await readTranslationsFolder(reader({}))).toEqual({ folder: null, problems: [] });
  });

  it('reads a folder that is right, in the pipe form, Polish included', async () => {
    expect(pipeForms('pl-PL')).toEqual(['one', 'few', 'many', 'other']);
    const result = await readTranslationsFolder(
      reader({
        'translations/index.json': index({ languages: ['en-US', 'de-DE', 'pl-PL'], parts: ['customer', 'manifest'], partial: ['pl-PL'], accessibleNames: ['nav.open'] }),
        'translations/customer/en-US.json': { 'cart.items': '{count} item|{count} items', 'nav.open': 'Open the menu', 'holiday-calendars.title': 'Holidays' },
        'translations/customer/de-DE.json': { 'cart.items': '{count} Artikel|{count} Artikel', 'nav.open': 'Menü öffnen', 'holiday-calendars.title': 'Feiertage' },
        'translations/customer/pl-PL.json': { 'cart.items': '{count} produkt|{count} produkty|{count} produktów|{count} produktu' },
        'translations/manifest/en-US.json': { 'Average order today': 'Average order today' },
        'translations/manifest/de-DE.json': { 'Average order today': 'Durchschnittliche Bestellung heute' },
        'translations/manifest/pl-PL.json': {},
      }),
    );
    expect(messages(result.problems)).toEqual([]);
    expect(result.folder?.words.get('customer')?.get('de-DE')?.get('cart.items')).toBe('{count} Artikel|{count} Artikel');
    expect(englishKeys(result.folder!)).toEqual(
      new Map([
        ['customer', new Set(['cart.items', 'nav.open', 'holiday-calendars.title'])],
        ['manifest', new Set(['Average order today'])],
      ]),
    );
  });

  it('counts the pipe forms each language writes', async () => {
    const result = await readTranslationsFolder(
      reader({
        'translations/index.json': index({ languages: ['en-US', 'pl-PL', 'zh-CN'] }),
        'translations/customer/en-US.json': { items: '{count} item|{count} items', title: 'Shop' },
        'translations/customer/pl-PL.json': { items: '{count} produkt|{count} produkty', title: 'Sklep|Sklepy' },
        'translations/customer/zh-CN.json': { items: '{count} 件', title: '{name}商店' },
      }),
    );
    expect(hasErrors(result.problems)).toBe(true);
    expect(messages(result.problems)).toEqual([
      'translations/customer/pl-PL.json items: pl-PL writes 4 plural forms (one|few|many|other), and this has 2.',
      'translations/customer/pl-PL.json title: The English has no plural forms, so this may not have "|".',
      'translations/customer/zh-CN.json title: {name} is not in the English.',
    ]);
  });

  it('checks the ICU form with the editor’s own checks', async () => {
    const result = await readTranslationsFolder(
      reader({
        'translations/index.json': index({ languages: ['en-US', 'pl-PL'], plural: 'icu' }),
        'translations/customer/en-US.json': { files: '{count, plural, one {# file} other {# files}}', gone: '{count, plural, one {# file} other {# files}}' },
        'translations/customer/pl-PL.json': {
          files: '{count, plural, one {# plik} few {# pliki} many {# plików} other {# pliku}}',
          gone: '{count, plural, one {# plik} few {# pliki}',
        },
      }),
    );
    expect(messages(result.problems)).toHaveLength(1);
    expect(messages(result.problems)[0]).toMatch(/^translations\/customer\/pl-PL\.json gone: /);
  });

  it('refuses keys it cannot store, keys twice by case, and keys the English lacks', async () => {
    const long = `k${'.a'.repeat(WORD_KEY_MAX)}`;
    const result = await readTranslationsFolder(
      reader({
        'translations/index.json': index(),
        'translations/customer/en-US.json': { 'cart.Total': 'Total', 'cart.total': 'Total', 'addon.forms.title': 'Forms', 'has space': 'x', [long]: 'x' },
        'translations/customer/de-DE.json': { 'cart.Total': 'Summe', 'cart.total': 'Summe', 'addon.forms.title': 'Formulare', 'has space': 'x', [long]: 'x', stray: 'Streuner' },
      }),
    );
    const errors = messages(result.problems);
    expect(errors).toContain('translations/customer/en-US.json cart.total: "cart.total" and "cart.Total" differ only by case, and some databases read them as one key.');
    expect(errors).toContain('translations/customer/en-US.json addon.forms.title: A key does not start with "addon.": the package is already named by where its words are.');
    expect(errors).toContain('translations/customer/en-US.json has space: A key is dotted words of letters, digits, "_" and "-".');
    expect(errors).toContain(`translations/customer/en-US.json ${long}: A key is at most 120 characters.`);
    expect(errors).toContain('translations/customer/de-DE.json stray: This key is not in the English.');
  });

  it('wants every word of a language that is not partial, and none of one that is', async () => {
    const files = {
      'translations/customer/en-US.json': { a: 'A', b: 'B' },
      'translations/customer/de-DE.json': { a: 'Ä' },
    };
    const whole = await readTranslationsFolder(reader({ ...files, 'translations/index.json': index() }));
    expect(messages(whole.problems)).toEqual(['translations/customer/de-DE.json: 1 word is missing (b). List de-DE in "partial" while it is being translated.']);
    const partial = await readTranslationsFolder(reader({ ...files, 'translations/index.json': index({ partial: ['de-DE'] }) }));
    expect(messages(partial.problems)).toEqual([]);
  });

  it('never lets a word a screen reader announces be empty', async () => {
    const result = await readTranslationsFolder(
      reader({
        'translations/index.json': index({ accessibleNames: ['nav.open'] }),
        'translations/customer/en-US.json': { 'nav.open': 'Open the menu', hint: 'A hint' },
        'translations/customer/de-DE.json': { 'nav.open': '', hint: '' },
      }),
    );
    expect(messages(result.problems)).toEqual(['translations/customer/de-DE.json nav.open: A screen reader announces this word: it is never empty.']);
    expect(messages(result.problems, 'warning')).toEqual(['translations/customer/de-DE.json hint: An empty word shows nothing.']);
  });

  it('keys a manifest word that needs a second translation by its English and where it sits', async () => {
    const result = await readTranslationsFolder(
      reader({
        'translations/index.json': index({ parts: ['manifest'] }),
        'translations/manifest/en-US.json': { Name: 'Name', 'Name#table:products': 'Name', 'Name#nowhere': 'Name' },
        'translations/manifest/de-DE.json': { Name: 'Name', 'Name#table:products': 'Bezeichnung', 'Name#nowhere': 'Name' },
      }),
    );
    // A place that is not one a reader names is no split: its key must equal its English.
    expect(messages(result.problems)).toEqual(['translations/manifest/en-US.json Name#nowhere: A manifest label is keyed by its English (or by its English and where it sits, "English#table:orders"): the key starts with the text.']);
    expect(manifestEnglishOf('Name#table:products')).toBe('Name');
    expect(splitWordKey('Name', 'table:products')).toBe('Name#table:products');
  });

  it('checks manifest labels as plain labels, whatever plural form the folder writes', async () => {
    const result = await readTranslationsFolder(
      reader({
        'translations/index.json': index({ parts: ['manifest', 'staff'], plural: 'icu' }),
        'translations/manifest/en-US.json': { 'Stock of {{record.name}}': 'Stock of {{record.name}}', Items: 'Items' },
        'translations/manifest/de-DE.json': { 'Stock of {{record.name}}': 'Bestand von {{record.title}}', Items: 'Artikel|Artikel' },
        'translations/staff/en-US.json': { count: '{n, plural, one {# item} other {# items}}' },
        'translations/staff/de-DE.json': { count: '{n, plural, one {# Artikel} other {# Artikel}' },
      }),
    );
    const errors = messages(result.problems);
    expect(errors).toContain('translations/manifest/de-DE.json Stock of {{record.name}}: {{record.title}} is not in the English.');
    // A "|" in a label is a character, not a plural form.
    expect(errors.some((line) => line.includes('Items'))).toBe(false);
    // The staff words are still ICU: an unclosed message fails.
    expect(errors.some((line) => line.startsWith('translations/staff/de-DE.json count:'))).toBe(true);
    expect(messages(result.problems, 'warning')).toContain('translations/manifest/de-DE.json Stock of {{record.name}}: {{record.name}} from the English is not used.');
  });

  it('keys a manifest label by its English, and stores a long one by its start and a hash', async () => {
    const long = 'A label that goes on and on '.repeat(8);
    const result = await readTranslationsFolder(
      reader({
        'translations/index.json': index({ parts: ['manifest'] }),
        'translations/manifest/en-US.json': { Orders: 'Orders', Customers: 'Clients', [long]: long },
        'translations/manifest/de-DE.json': { Orders: 'Bestellungen', Customers: 'Kunden', [long]: 'Lang' },
      }),
    );
    expect(messages(result.problems)).toEqual(['translations/manifest/en-US.json Customers: A manifest label is keyed by its English (or by its English and where it sits, "English#table:orders"): the key starts with the text.']);
    const key = manifestWordKey(long);
    expect(key.length).toBeLessThanOrEqual(WORD_KEY_MAX);
    expect(key).toMatch(/^A label that goes on and on .*#[0-9a-f]{16}$/);
    expect(manifestWordKey(long)).toBe(key);
    expect(manifestWordKey('Orders')).toBe('Orders');
    expect(englishKeys(result.folder!).get('manifest')).toEqual(new Set(['Orders', 'Customers', key]));
  });

  it('says what is wrong with the index, and reads no further', async () => {
    const cases: [unknown, string][] = [
      [{ ...index(), format: 'adminium-words/1' }, '"format": Invalid input: expected "adminium-translations/1"'],
      [index({ languages: ['de-DE', 'en-US'] }), '"languages" starts with the English, "en-US".'],
      [index({ partial: ['fr-FR'] }), '"fr-FR" is partial but not in "languages".'],
      [index({ languages: ['en-US', 'de_DE'] }), '"de_DE" is not a language tag written as "de-DE".'],
      [index({ parts: ['admin'] }), '"parts.0": '],
      [{ ...index(), words: 1 }, 'Unrecognized key'],
      ['{ not json', 'This is not JSON'],
    ];
    for (const [file, wanted] of cases) {
      const result = await readTranslationsFolder(reader({ 'translations/index.json': file }));
      expect(result.folder).toBeNull();
      expect(messages(result.problems).join('\n')).toContain(wanted);
    }
  });

  it('says a file the index lists is missing', async () => {
    const result = await readTranslationsFolder(reader({ 'translations/index.json': index(), 'translations/customer/en-US.json': { a: 'A' } }));
    expect(messages(result.problems)).toEqual(['translations/customer/de-DE.json: index.json lists de-DE and the customer part, and this file is not there.']);
  });
});
