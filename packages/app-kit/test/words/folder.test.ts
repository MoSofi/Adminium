// SPDX-License-Identifier: MIT
/**
 * The folder, the parts, the plural forms and the review ledger: the pieces the
 * words command is built of, each held on words written for the test.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import {
  emptyWords,
  folderFiles,
  inLanguageForms,
  inLanguagesForms,
  keyStarts,
  languagesOf,
  mergeWords,
  partsFromSource,
  partsOf,
  pipeForms,
  readFolder,
  sideOf,
  sourceFiles,
  withoutAddOnPrefix,
  writeFolder,
  acrossLanguages,
  copyFiles,
  fingerprint,
  pinned,
  readStatus,
  statusFiles,
  withCopy,
  en,
  type Translated,
} from '../../src/words/index.js';

const scratch = mkdtempSync(join(tmpdir(), 'words-folder-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function app(name: string, files: Record<string, string>): string {
  const dir = join(scratch, name);
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  }
  return dir;
}

const SIDES = { customer: ['src/diner/'], staff: ['src/kitchen/'] };

describe('the folder', () => {
  it('drops an add-on prefix and leaves any other key alone', () => {
    expect(withoutAddOnPrefix('addon.invoices.refuse.missing', 'invoices')).toBe('refuse.missing');
    expect(withoutAddOnPrefix('refuse.missing', 'invoices')).toBe('refuse.missing');
  });

  it('merges sources in the order keys are met, and refuses two texts for one key', () => {
    const into = emptyWords();
    mergeWords(into, { staff: { 'en-US': { 'a.one': 'One' } } });
    mergeWords(into, { staff: { 'en-US': { 'a.one': 'One', 'a.two': 'Two' } } });
    expect(into).toEqual({ staff: { 'en-US': { 'a.one': 'One', 'a.two': 'Two' } } });
    expect(() => mergeWords(into, { staff: { 'en-US': { 'a.one': 'Uno' } } }, 'areas')).toThrow('areas: staff/en-US "a.one" is "One" already, and this says "Uno".');
    expect(() => mergeWords(into, { kitchen: { 'en-US': {} } })).toThrow('"kitchen" is not a part');
    expect(() => mergeWords(into, { staff: { 'en-US': { 'a.three': 3 } } })).toThrow('"a.three" is not a string');
  });

  it("lists the English first, then the add-ons' order, then any other language", () => {
    expect(languagesOf({ shared: { 'zh-TW': {}, 'en-US': {}, 'xx-XX': {}, 'de-DE': {} } })).toEqual(['en-US', 'de-DE', 'zh-TW', 'xx-XX']);
    expect(() => languagesOf({ shared: { 'de-DE': {} } })).toThrow('There are no English words.');
  });

  it('writes the index and one file per part and language, a missing word making a language partial', () => {
    const files = folderFiles(
      { shared: { 'en-US': { 'a.one': 'One' }, 'de-DE': {} }, staff: { 'en-US': {} } },
      { plural: 'pipe', locked: ['a.one'] },
    );
    expect(Object.keys(files).sort()).toEqual(['translations/index.json', 'translations/shared/de-DE.json', 'translations/shared/en-US.json']);
    expect(JSON.parse(files['translations/index.json'] as string)).toEqual({
      format: 'adminium-translations/1',
      english: 'en-US',
      languages: ['en-US', 'de-DE'],
      partial: ['de-DE'],
      parts: ['shared'],
      plural: 'pipe',
      locked: ['a.one'],
      sensitive: [],
      accessibleNames: [],
    });
    expect(() => folderFiles({ shared: { 'en-US': {} } }, { plural: 'none' as 'pipe' })).toThrow('"plural" is "pipe" or "icu"');
  });

  it('reads a folder back, and none where there is none; a write replaces all but the review notes', () => {
    const dir = app('round', { 'translations/status/de-DE.json': '{}\n', 'translations/old/de-DE.json': '{}\n' });
    expect(readFolder(dir)).toBeNull();
    writeFolder(dir, folderFiles({ shared: { 'en-US': { 'a.one': 'One' }, 'de-DE': { 'a.one': 'Eins' } } }, { plural: 'icu' }));
    expect(existsSync(join(dir, 'translations/old'))).toBe(false);
    expect(existsSync(join(dir, 'translations/status/de-DE.json'))).toBe(true);
    // A language file the index names and the disk lacks reads as no words.
    rmSync(join(dir, 'translations/shared/de-DE.json'));
    expect(readFolder(dir)).toEqual({
      index: expect.objectContaining({ parts: ['shared'], languages: ['en-US', 'de-DE'], plural: 'icu' }) as unknown,
      words: { shared: { 'en-US': { 'a.one': 'One' } } },
    });
  });
});

describe('the parts: a key goes where it is shown', () => {
  it("tells a side's files by their paths, and any other file is both sides'", () => {
    expect(sideOf('src/diner/Cart.tsx', SIDES)).toBe('customer');
    expect(sideOf('src/kitchen/Board.tsx', SIDES)).toBe('staff');
    expect(sideOf('src/app/App.tsx', SIDES)).toBe('both');
    expect(sideOf('src/app/App.tsx', {})).toBe('both');
  });

  it('reads the starts of keys a screen builds', () => {
    expect([...keyStarts('t(`track.step.${s}`); t("kitchen.col." + c); t(`plain`)')].sort()).toEqual(['kitchen.col.', 'track.step.']);
  });

  it("files one side's keys there, both sides' and the unnamed in shared", () => {
    const keys = ['cart.items', 'board.col.new', 'shell.home', 'shell.title', 'unused.word'];
    const { part } = partsOf(
      keys,
      [
        { path: 'src/diner/Cart.tsx', text: 't("cart.items"); t("shell.home")' },
        { path: 'src/kitchen/Board.tsx', text: 't(`board.col.${c}`); t("shell.home"); t(`board.col.${d}`)' },
        { path: 'src/app/Shell.tsx', text: 't("shell.title")' },
      ],
      SIDES,
    );
    expect(part).toEqual({ 'cart.items': 'customer', 'board.col.new': 'staff', 'shell.home': 'shared', 'shell.title': 'shared', 'unused.word': 'shared' });
  });

  it('reads the source files, leaving tests, type files and skipped folders out', () => {
    const dir = app('scan', {
      'src/diner/Cart.tsx': 't("cart.items");\n',
      'src/diner/Cart.test.tsx': 't("board.col.new");\n',
      'src/diner/types.d.ts': 'export {};\n',
      'src/i18n/strings.ts': 't("board.col.new");\n',
      'src/kitchen/Board.tsx': 't("board.col.new");\n',
      'src/notes.md': 'cart.items\n',
    });
    expect(sourceFiles(dir, { skip: ['src/i18n'] })).toEqual(['src/diner/Cart.tsx', 'src/kitchen/Board.tsx']);
    expect(sourceFiles(dir, { root: 'src/diner', skip: ['src/diner/'] })).toEqual([]);
    expect(partsFromSource(dir, ['cart.items', 'board.col.new'], { scan: { skip: ['src/i18n'] }, sides: SIDES }).part).toEqual({ 'cart.items': 'customer', 'board.col.new': 'staff' });
    expect(() => partsFromSource(dir, ['cart.items'], {})).toThrow('names no `sides`');
  });
});

describe("plural forms: the language's own categories, each showing what it showed", () => {
  it('names the categories as Intl does', () => {
    expect(pipeForms('fr-FR')).toEqual(['one', 'many', 'other']);
    expect(pipeForms('cs-CZ')).toEqual(['one', 'few', 'many', 'other']);
    expect(pipeForms('zh-CN')).toEqual(['other']);
    expect(pipeForms('not a tag')).toEqual(['other']);
  });

  it('gives a category the old table lacked the last form, and every category the one form a word had', () => {
    expect(inLanguageForms('{count} article|{count} articles', '{count} item|{count} items', 'fr-FR', ['one', 'other'])).toBe('{count} article|{count} articles|{count} articles');
    expect(inLanguageForms('Plus que {count}', '{count} left|{count} left', 'fr-FR', ['one', 'other'])).toBe('Plus que {count}|Plus que {count}|Plus que {count}');
    expect(inLanguageForms('a|b|c', 'x|y', 'cs-CZ', ['one', 'few', 'other'])).toBe('a|b|c|c');
    expect(inLanguageForms('Plain', 'Plain', 'cs-CZ', ['one', 'few', 'other'])).toBe('Plain');
    expect(inLanguageForms('a|b|c|d', 'x|y', 'cs-CZ', pipeForms('cs-CZ'))).toBe('a|b|c|d');
  });

  it("writes every language's words in its forms, by the old table where there is one", () => {
    const words = { 'en-US': { n: '{count} pen|{count} pens', x: 'Extra' }, 'fr-FR': { n: 'un|des', y: 'Seul' }, 'cs-CZ': { n: 'a|b|c' } };
    expect(inLanguagesForms(words, words['en-US'], { 'fr-FR': ['one', 'other'] })).toEqual({
      'en-US': { n: '{count} pen|{count} pens', x: 'Extra' },
      'fr-FR': { n: 'un|des|des', y: 'Seul' },
      'cs-CZ': { n: 'a|b|c|c' },
    });
  });
});

describe('the review ledger, a file per language', () => {
  it("keeps the note, each surface's place, who read it, under `surfaces` (no part is called that)", () => {
    const files = statusFiles(
      { note: 'Drafts.', surfaces: { screens: 'old', legal: 'texts.ts' }, languages: { 'de-DE': { screens: { reviewed: true, by: 'Jo' }, legal: { reviewed: false } } } },
      { what: { screens: 'translations/' } },
    );
    expect(JSON.parse(files['translations/status/de-DE.json'] as string)).toEqual({
      note: 'Drafts.',
      surfaces: { screens: { what: 'translations/', reviewed: true, by: 'Jo' }, legal: { what: 'texts.ts', reviewed: false, by: null } },
    });
  });

  it('refuses a ledger without surfaces, a language silent on a surface, and one naming a surface it does not describe', () => {
    expect(() => statusFiles({ surfaces: {} })).toThrow('has no "surfaces" and "languages"');
    expect(() => statusFiles({ surfaces: { screens: 's', legal: 'l' }, languages: { 'de-DE': { screens: { reviewed: false, by: null } } } })).toThrow("nothing of de-DE's legal");
    expect(() => statusFiles({ surfaces: {}, languages: { 'de-DE': { emails: { reviewed: false } } } })).toThrow('names surfaces it does not describe: emails');
  });

  it('writes none for an app that kept no ledger, or whose ledger is gone', () => {
    expect(readStatus(scratch, undefined)).toBeNull();
    expect(readStatus(scratch, null)).toBeNull();
    expect(readStatus(scratch, { from: 'src/i18n/review-status.json' })).toBeNull();
  });

  it('reads a surfaces ledger, and refuses a mode it does not know', () => {
    const dir = app('ledger', {
      'src/i18n/review-status.json': JSON.stringify({ surfaces: { screens: 'old' }, languages: { 'fr-FR': { screens: { reviewed: true, by: 'Anne' } } } }),
    });
    expect(Object.keys(readStatus(dir, { from: 'src/i18n/review-status.json' }) ?? {})).toEqual(['translations/status/fr-FR.json']);
    expect(Object.keys(readStatus(dir, { from: 'src/i18n/review-status.json', what: { screens: 'new' } }) ?? {})).toEqual(['translations/status/fr-FR.json']);
    expect(() => readStatus(dir, { from: 'src/i18n/review-status.json', mode: 'other' as 'copy' })).toThrow('mode is "surfaces" or "copy", not "other"');
  });
});

describe('the copy ledger, a file per language', () => {
  const OLD = { 'en-US': { 'a.one': 'One', 'a.two': '{count} pen|{count} pens' }, 'fr-FR': { 'a.one': 'Un', 'a.two': '{count} stylo|{count} stylos' } };
  const LEDGER = {
    'a.one': acrossLanguages({ 'en-US': 'One', 'fr-FR': 'Un' }),
    'a.two': acrossLanguages({ 'en-US': '{count} pen|{count} pens', 'fr-FR': '{count} stylo|{count} stylos' }),
  };
  const WORDS = {
    shared: { 'en-US': { 'a.one': 'One' }, 'fr-FR': { 'a.one': 'Un' } },
    staff: { 'en-US': { 'a.two': '{count} pen|{count} pens' }, 'fr-FR': { 'a.two': '{count} stylo|{count} stylos|{count} stylos' } },
  };

  it("fingerprints a key over every language's words, as the old ledger did, so one language moving moves it", () => {
    expect(acrossLanguages({ 'en-US': 'Order', 'de-DE': 'Bestellung' })).toBe(fingerprint(['en-US\x00Order', 'de-DE\x00Bestellung'].sort().join('\x01')));
    expect(acrossLanguages({ 'en-US': 'Order', 'de-DE': 'Zur Kasse' })).not.toBe(acrossLanguages({ 'en-US': 'Order', 'de-DE': 'Bestellung' }));
    expect(fingerprint('x')).toMatch(/^[0-9a-f]{12}$/);
  });

  it('pins each language part by part, in the copy order', () => {
    expect(pinned(WORDS)).toEqual({
      'en-US': { shared: { 'a.one': fingerprint('One') }, staff: { 'a.two': fingerprint('{count} pen|{count} pens') } },
      'fr-FR': { shared: { 'a.one': fingerprint('Un') }, staff: { 'a.two': fingerprint('{count} stylo|{count} stylos|{count} stylos') } },
    });
  });

  it('carries a ledger that matches the old words over: each language pins its own words, English too', () => {
    const files = copyFiles(LEDGER, { old: OLD, words: WORDS, note: 'Read it.' });
    expect(Object.keys(files).sort()).toEqual(['translations/status/en-US.json', 'translations/status/fr-FR.json']);
    expect(JSON.parse(files['translations/status/fr-FR.json'] as string)).toEqual({
      note: 'Read it.',
      copy: { shared: { 'a.one': fingerprint('Un') }, staff: { 'a.two': fingerprint('{count} stylo|{count} stylos|{count} stylos') } },
    });
  });

  it('refuses a word changed since it was read, a word never read, a ledger key no area has, and a ledger with no old words', () => {
    const changed = { ...OLD, 'fr-FR': { ...OLD['fr-FR'], 'a.one': 'Payant' } };
    expect(() => copyFiles(LEDGER, { old: changed, words: WORDS })).toThrow('"a.one" changed after it was read');
    expect(() => copyFiles({ 'a.one': LEDGER['a.one'] }, { old: OLD, words: WORDS })).toThrow('"a.two" was never read');
    expect(() => copyFiles({ ...LEDGER, 'a.gone': '000000000000' }, { old: OLD, words: WORDS })).toThrow('"a.gone" is in the copy ledger and in no area');
    expect(() => copyFiles(LEDGER, { old: null, words: WORDS })).toThrow('the old modules are not');
    expect(() => copyFiles([], { old: OLD, words: WORDS })).toThrow('not a map of keys');
  });

  it('sets the pins and keeps whatever else a status file holds', () => {
    const held = JSON.stringify({ note: 'Old.', staff: { 'a.two': { status: 'contributed', srcHash: 'abc' } }, copy: { staff: {} } });
    expect(JSON.parse(withCopy(held, { staff: { 'a.two': 'x' } }, 'New.'))).toEqual({ note: 'New.', staff: { 'a.two': { status: 'contributed', srcHash: 'abc' } }, copy: { staff: { 'a.two': 'x' } } });
    expect(JSON.parse(withCopy(held, {}))).toEqual({ note: 'Old.', staff: { 'a.two': { status: 'contributed', srcHash: 'abc' } }, copy: {} });
  });

  it('reads a copy ledger from disk through the config', () => {
    const dir = app('copy', { 'src/i18n/reviewed-copy.json': JSON.stringify(LEDGER) });
    const files = readStatus(dir, { mode: 'copy', from: 'src/i18n/reviewed-copy.json', note: 'Read.' }, { old: OLD, words: WORDS });
    expect(JSON.parse(files?.['translations/status/en-US.json'] ?? '{}')).toMatchObject({ note: 'Read.' });
    expect(readFileSync(join(dir, 'src/i18n/reviewed-copy.json'), 'utf8')).toContain('a.one');
  });
});

describe('the untranslated marker', () => {
  it('is the English itself at run time, and makes exactly the deferred keys optional', () => {
    const EN = { 'book.title': 'Book a visit', 'book.slot': en('Choose a time') };
    const de: Translated<typeof EN> = { 'book.title': 'Termin buchen' };
    expect(EN['book.slot']).toBe('Choose a time');
    expect(de['book.title']).toBe('Termin buchen');
    // @ts-expect-error a required key may not be left out
    const missing: Translated<typeof EN> = { 'book.slot': 'Zeit' };
    expect(missing['book.slot']).toBe('Zeit');
  });
});
