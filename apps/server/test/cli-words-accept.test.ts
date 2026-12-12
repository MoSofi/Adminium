// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium words accept`: a file a server saved with Export for Adminium,
 * written into the engine's repository or a package's.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runCli } from '../src/cli/run.js';
import { fakeDeps, fakeIo } from './cli-helpers.js';

let dir: string;

function write(path: string, value: unknown): void {
  const file = join(dir, ...path.split('/'));
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`);
}
const read = (path: string): Record<string, unknown> => JSON.parse(readFileSync(join(dir, ...path.split('/')), 'utf8')) as Record<string, unknown>;
const hash = (english: string): string => createHash('sha1').update(english, 'utf8').digest('hex').slice(0, 12);

function wordsFile(name: string, file: { kind: string; key: string; version?: string; language: string; fluent?: boolean; entries: { part: string; key: string; text: string; origin?: string; english: string }[] }): string {
  write(`incoming/${name}`, {
    format: 'adminium-words/1',
    package: { kind: file.kind, key: file.key, version: file.version ?? '1.0.0' },
    language: file.language,
    fluent: file.fluent ?? false,
    entries: file.entries.map((one) => ({ origin: 'person', ...one })),
  });
  return join(dir, 'incoming', name);
}

/** The engine's repository: English and German core words, with their review status. */
function anEngine(): string {
  const repo = join(dir, 'engine');
  write('engine/packages/i18n/locales/en-US/common.json', { common: { save: 'Save', cancel: 'Cancel' }, 'menu.open': 'Open menu', count: '{n, plural, one {# row} other {# rows}}' });
  write('engine/packages/i18n/locales/de-DE/common.json', { common: { save: 'Sichern', cancel: 'Abbrechen' } });
  write('engine/packages/i18n/locales/de-DE/.meta.json', {
    'common.common.cancel': { status: 'reviewed', srcHash: hash('Cancel') },
    'common.common.save': { status: 'mt', srcHash: hash('Save') },
  });
  return repo;
}

/** An app's repository with its translations/ folder. */
function anApp(): string {
  const repo = join(dir, 'shop');
  write('shop/manifest.json', { kind: 'app', key: 'shop', version: '1.4.2' });
  write('shop/translations/index.json', { format: 'adminium-translations/1', english: 'en-US', languages: ['en-US', 'de-DE'], partial: ['de-DE'], parts: ['customer', 'manifest'], plural: 'pipe' });
  write('shop/translations/customer/en-US.json', { 'cart.title': 'Your basket', 'cart.items': '{count} item|{count} items', 'help.title': 'Help' });
  write('shop/translations/customer/de-DE.json', { 'cart.title': 'Ihr Warenkorb', 'help.title': 'Hilfe' });
  write('shop/translations/manifest/en-US.json', { Orders: 'Orders' });
  write('shop/translations/manifest/de-DE.json', { Orders: 'Bestellungen' });
  write('shop/translations/status/de-DE.json', { customer: { 'help.title': { status: 'reviewed', srcHash: hash('Help') } } });
  return repo;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'adminium-words-accept-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const accept = async (argv: string[]) => {
  const io = fakeIo({ interactive: false });
  const code = await runCli(['words', 'accept', ...argv], { io, deps: fakeDeps({ cwd: dir }) });
  return { code, out: io.stdout(), err: io.stderr() };
};

describe('adminium words accept', () => {
  it("writes the core's words and their status, with srcHash from the sender's English", async () => {
    const repo = anEngine();
    const file = wordsFile('adminium-0.3.99.de-DE.adminium-words.json', {
      kind: 'core',
      key: 'adminium',
      version: '0.3.99',
      language: 'de-DE',
      fluent: true,
      entries: [
        { part: 'common', key: 'common.save', text: 'Speichern', english: 'Save' },
        // A key the English keeps flat, written against older English.
        { part: 'common', key: 'menu.open', text: 'Menü öffnen', english: 'Open the menu' },
        { part: 'common', key: 'count', text: '{n, plural, one {# Zeile} other {# Zeilen}}', english: '{n, plural, one {# row} other {# rows}}', origin: 'ai' },
      ],
    });
    const { code, out } = await accept([file, '--repo', repo]);
    expect(code).toBe(0);
    expect(read('engine/packages/i18n/locales/de-DE/common.json')).toEqual({
      common: { save: 'Speichern', cancel: 'Abbrechen' },
      'menu.open': 'Menü öffnen',
      count: '{n, plural, one {# Zeile} other {# Zeilen}}',
    });
    expect(read('engine/packages/i18n/locales/de-DE/.meta.json')).toEqual({
      'common.common.cancel': { status: 'reviewed', srcHash: hash('Cancel') },
      'common.common.save': { status: 'contributed', srcHash: hash('Save') },
      'common.count': { status: 'contributed', srcHash: hash('{n, plural, one {# row} other {# rows}}') },
      'common.menu.open': { status: 'contributed', srcHash: hash('Open the menu') },
    });
    expect(out).toContain('3 word(s) written into the engine\'s de-DE words as "contributed".');
    expect(out).toContain('1 of them were translated from English that has changed since');
    expect(out).toContain('does not make the words reviewed');
  });

  it("writes an app's translations/ files and status, and drops keys the repository no longer has", async () => {
    const repo = anApp();
    const file = wordsFile('shop-1.4.2.de-DE.adminium-words.json', {
      kind: 'app',
      key: 'shop',
      language: 'de-DE',
      entries: [
        { part: 'customer', key: 'cart.items', text: '{count} Artikel|{count} Artikel', english: '{count} item|{count} items' },
        { part: 'customer', key: 'cart.title', text: 'Dein Warenkorb', english: 'Your basket' },
        { part: 'manifest', key: 'Orders', text: 'Aufträge', english: 'Orders' },
        { part: 'customer', key: 'gone.word', text: 'Weg', english: 'Gone' },
        { part: 'staff', key: 'cart.title', text: 'x', english: 'Your basket' },
      ],
    });
    const { code, out, err } = await accept([file, '--repo', repo]);
    expect(code).toBe(0);
    expect(read('shop/translations/customer/de-DE.json')).toEqual({ 'cart.title': 'Dein Warenkorb', 'cart.items': '{count} Artikel|{count} Artikel', 'help.title': 'Hilfe' });
    expect(Object.keys(read('shop/translations/customer/de-DE.json'))).toEqual(['cart.title', 'cart.items', 'help.title']);
    expect(read('shop/translations/manifest/de-DE.json')).toEqual({ Orders: 'Aufträge' });
    expect(read('shop/translations/status/de-DE.json')).toEqual({
      customer: {
        'help.title': { status: 'reviewed', srcHash: hash('Help') },
        'cart.items': { status: 'contributed', srcHash: hash('{count} item|{count} items') },
        'cart.title': { status: 'contributed', srcHash: hash('Your basket') },
      },
      manifest: { Orders: { status: 'contributed', srcHash: hash('Orders') } },
    });
    expect(err).toContain('Dropped customer "gone.word": this repository has no such word any more.');
    expect(err).toContain('Dropped staff "cart.title"');
    expect(out).toContain('3 word(s) written into shop\'s de-DE words as "contributed", 2 dropped.');

    // The folder still reads as a server reads it.
    const check = fakeIo({ interactive: false });
    await expect(runCli(['words', 'check', repo], { io: check, deps: fakeDeps({ cwd: dir }) })).resolves.toBe(0);
  });

  it('leaves a reviewed word as it is, with the three-way view, unless --force', async () => {
    const repo = anEngine();
    const file = wordsFile('core.json', { kind: 'core', key: 'adminium', language: 'de-DE', entries: [{ part: 'common', key: 'common.cancel', text: 'Zurück', english: 'Cancel' }] });
    const first = await accept([file, '--repo', repo]);
    expect(first.code).toBe(3);
    expect(first.out).toContain('! common "common.cancel" is marked reviewed, so it was left as it is (--force writes it):');
    expect(first.out).toContain('    English here:        Cancel');
    expect(first.out).toContain('    English it was from: Cancel');
    expect(first.out).toContain('    Word here:           Abbrechen');
    expect(first.out).toContain('    Word sent:           Zurück');
    expect((read('engine/packages/i18n/locales/de-DE/common.json')['common'] as Record<string, string>)['cancel']).toBe('Abbrechen');

    const forced = await accept([file, '--repo', repo, '--force']);
    expect(forced.code).toBe(0);
    expect((read('engine/packages/i18n/locales/de-DE/common.json')['common'] as Record<string, string>)['cancel']).toBe('Zurück');
    expect(read('engine/packages/i18n/locales/de-DE/.meta.json')['common.common.cancel']).toEqual({ status: 'contributed', srcHash: hash('Cancel') });

    // An app's reviewed word too.
    const app = anApp();
    const appFile = wordsFile('app.json', { kind: 'app', key: 'shop', language: 'de-DE', entries: [{ part: 'customer', key: 'help.title', text: 'Unterstützung', english: 'Help' }] });
    const kept = await accept([appFile, '--repo', app]);
    expect(kept.out).toContain('    Word here:           Hilfe');
    expect(read('shop/translations/customer/de-DE.json')['help.title']).toBe('Hilfe');
  });

  it('parks a language the repository does not have, and adds nothing', async () => {
    const repo = anApp();
    const file = wordsFile('shop-1.4.2.pl-PL.adminium-words.json', { kind: 'app', key: 'shop', language: 'pl-PL', entries: [{ part: 'customer', key: 'cart.title', text: 'Twój koszyk', english: 'Your basket' }] });
    const { code, out } = await accept([file, '--repo', repo]);
    expect(code).toBe(0);
    expect(out).toContain('pl-PL is not a language of this repository yet, so nothing was added.');
    expect(read('shop/translations-incoming/pl-PL/shop-1.4.2.pl-PL.adminium-words.json')).toMatchObject({ language: 'pl-PL', entries: [{ key: 'cart.title' }] });
    expect(read('shop/translations/index.json')['languages']).toEqual(['en-US', 'de-DE']);
    expect(existsSync(join(repo, 'translations', 'customer', 'pl-PL.json'))).toBe(false);

    const engine = anEngine();
    const core = wordsFile('core-pl.json', { kind: 'core', key: 'adminium', language: 'pl-PL', entries: [{ part: 'common', key: 'common.save', text: 'Zapisz', english: 'Save' }] });
    expect((await accept([core, '--repo', engine])).code).toBe(0);
    expect(existsSync(join(engine, 'packages', 'i18n', 'incoming', 'pl-PL', 'core-pl.json'))).toBe(true);
    expect(existsSync(join(engine, 'packages', 'i18n', 'locales', 'pl-PL'))).toBe(false);
  });

  it('marks the words reviewed only with --reviewed, and refuses a file for another package or one that is not a words file', async () => {
    const repo = anApp();
    const file = wordsFile('a.json', { kind: 'app', key: 'shop', language: 'de-DE', entries: [{ part: 'customer', key: 'cart.title', text: 'Dein Warenkorb', english: 'Your basket' }] });
    expect((await accept([file, '--repo', repo, '--reviewed'])).code).toBe(0);
    expect((read('shop/translations/status/de-DE.json')['customer'] as Record<string, unknown>)['cart.title']).toEqual({ status: 'reviewed', srcHash: hash('Your basket') });

    const other = wordsFile('b.json', { kind: 'addon', key: 'forms', language: 'de-DE', entries: [] });
    const refused = await accept([other, '--repo', repo]);
    expect(refused.code).toBe(1);
    expect(refused.err).toContain('The file holds the words of addon "forms", and');

    write('incoming/c.json', { format: 'adminium-words/1', package: { kind: 'app', key: 'shop', version: '1' }, language: 'de-DE', fluent: false, entries: [], host: 'desk.example' });
    const strict = await accept([join(dir, 'incoming', 'c.json'), '--repo', repo]);
    expect(strict.code).toBe(1);
    expect(strict.err).toContain('is not an adminium-words/1 file');

    const plural = wordsFile('d.json', { kind: 'app', key: 'shop', language: 'de-DE', entries: [{ part: 'customer', key: 'cart.items', text: 'Artikel', english: '{count} item|{count} items' }] });
    const bad = await accept([plural, '--repo', repo]);
    expect(bad.err).toContain('Skipped customer "cart.items": de-DE writes 2 plural forms');
  });
});
