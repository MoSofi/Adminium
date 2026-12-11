// SPDX-License-Identifier: AGPL-3.0-only
/**
 * translationsRepo over every package's words: who wrote a word and which run,
 * a fill that never overwrites, approval, undoing a run without taking a
 * person's correction, a version per package, and the nightly sweep of words
 * a package stopped using or whose package went.
 */
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TRANSLATION_SCOPE,
  UNINSTALLED_KEEP_DAYS,
  UNUSED_KEEP_DAYS,
  parseTranslationScope,
  readI18nVersion,
  readScopeVersion,
  translationScope,
  translationsRepo,
} from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const DAY = 86_400_000;
const SHOP = 'app:shop';
const word = (key: string, value: string, extra: Record<string, unknown> = {}) => ({ scope: SHOP, locale: 'de_DE', namespace: 'customer', key, value, ...extra });

describe('a scope', () => {
  it('names a package by its kind and key, and reads back', () => {
    expect(translationScope('addon', 'holiday-calendars')).toBe('addon:holiday-calendars');
    expect(parseTranslationScope('addon:holiday-calendars')).toEqual({ kind: 'addon', key: 'holiday-calendars' });
    expect(parseTranslationScope(DEFAULT_TRANSLATION_SCOPE)).toEqual({ kind: 'core' });
    expect(parseTranslationScope('kit:legal')).toEqual({ kind: 'kit', key: 'legal' });
    for (const bad of ['shop', 'theme:shop', 'app:Shop', 'app:-shop', 'app:', `app:${'a'.repeat(81)}`]) expect(parseTranslationScope(bad)).toBeNull();
    expect(() => translationScope('app', 'Shop')).toThrow(RangeError);
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`translationsRepo, every package [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it("says who wrote a word, and a person's correction clears the run that drafted it", async () => {
      const repo = translationsRepo(meta());
      const drafted = await repo.upsert(word('cart.total', 'Summe', { origin: 'ai', runId: 'trr_1' }), { at: T0 });
      expect(drafted).toMatchObject({ origin: 'ai', runId: 'trr_1' });
      await repo.approve([word('cart.total', '')], { approvedBy: null, at: T0 + 1 });
      expect((await repo.get(word('cart.total', '')))?.approvedAt).toBe(T0 + 1);

      const corrected = await repo.upsert(word('cart.total', 'Gesamtsumme'), { at: T0 + 2 });
      expect(corrected).toMatchObject({ origin: 'person', runId: null, approvedBy: null, approvedAt: null });
    });

    it('undoes a run without taking the words a person corrected since', async () => {
      const repo = translationsRepo(meta());
      await repo.upsertMany([word('a', 'A', { origin: 'ai', runId: 'trr_1' }), word('b', 'B', { origin: 'ai', runId: 'trr_1' }), word('c', 'C', { origin: 'ai', runId: 'trr_2' })], { at: T0 });
      await repo.upsert(word('b', 'B, corrected'), { at: T0 + 1 });
      expect((await repo.listRun('trr_1')).map((row) => row.key)).toEqual(['a']);
      expect(await repo.removeRun('trr_1')).toBe(1);
      expect(await repo.get(word('a', ''))).toBeNull();
      expect((await repo.get(word('b', '')))?.value).toBe('B, corrected');
      expect((await repo.get(word('c', '')))?.value).toBe('C');
    });

    it('approves what a run wrote and nobody approved yet', async () => {
      const repo = translationsRepo(meta());
      await repo.upsertMany([word('a', 'A', { origin: 'ai', runId: 'trr_1' }), word('b', 'B', { origin: 'ai', runId: 'trr_1' })], { at: T0 });
      await repo.approve([word('a', '')], { approvedBy: null, at: T0 });
      expect(await repo.approveRun('trr_1', { approvedBy: null, at: T0 + 5 })).toBe(1);
      const rows = await repo.listRun('trr_1');
      expect(rows.map((row) => [row.key, row.origin, row.approvedAt])).toEqual([
        ['a', 'ai', T0],
        ['b', 'ai', T0 + 5],
      ]);
    });

    it('fills only what is missing, and never overwrites a word written meanwhile', async () => {
      const repo = translationsRepo(meta());
      await repo.upsert(word('a', 'by a person'), { at: T0 });
      const before = await readScopeVersion(meta().db, SHOP);
      const result = await repo.insertMissing([word('a', 'drafted', { origin: 'ai', runId: 'trr_1' }), word('b', 'drafted', { origin: 'ai', runId: 'trr_1' })], { at: T0 + 1 });
      expect(result).toEqual({ written: 1, skipped: 1 });
      expect(await repo.get(word('a', ''))).toMatchObject({ value: 'by a person', origin: 'person' });
      expect(await repo.get(word('b', ''))).toMatchObject({ value: 'drafted', origin: 'ai', runId: 'trr_1' });
      expect(await readScopeVersion(meta().db, SHOP)).toBe(before + 1);
      // Nothing new: no version moves.
      expect(await repo.insertMissing([word('b', 'again', { origin: 'ai' })])).toEqual({ written: 0, skipped: 1 });
      expect(await readScopeVersion(meta().db, SHOP)).toBe(before + 1);
    });

    it("moves only the version of the package it wrote, and the core's only for the core", async () => {
      const repo = translationsRepo(meta());
      await repo.upsert(word('a', 'A'), { at: T0 });
      expect(await readScopeVersion(meta().db, SHOP)).toBe(1);
      expect(await readScopeVersion(meta().db, 'addon:forms')).toBe(0);
      expect(await readI18nVersion(meta().db)).toBe(0);
      await repo.upsert({ locale: 'de_DE', namespace: 'common', key: 'k', value: 'v' }, { at: T0 });
      expect(await readI18nVersion(meta().db)).toBe(1);
      expect(await readScopeVersion(meta().db, DEFAULT_TRANSLATION_SCOPE)).toBe(1);
      expect(await readScopeVersion(meta().db, SHOP)).toBe(1);
      await repo.remove(word('a', ''));
      expect(await readScopeVersion(meta().db, SHOP)).toBe(2);
      expect(await readI18nVersion(meta().db)).toBe(1);
      // The core's own reads see the core alone.
      expect((await repo.listLocale('de_DE')).map((row) => row.key)).toEqual(['k']);
      expect(await repo.countsByLocale()).toEqual(new Map([['de_DE', 1]]));
    });

    it('marks words their package stopped using once, and takes the mark off when it uses them again', async () => {
      const repo = translationsRepo(meta());
      await repo.upsertMany([word('a', 'A'), word('b', 'B'), { ...word('m', 'M'), namespace: 'manifest' }], { at: T0 });
      expect(await repo.markUnused(SHOP, new Map([['customer', new Set(['a'])]]), T0 + DAY)).toEqual({ marked: 2, restored: 0 });
      // A later update that still lacks them does not restart the clock.
      await repo.markUnused(SHOP, new Map([['customer', new Set(['a'])]]), T0 + 2 * DAY);
      expect((await repo.get(word('b', '')))?.unusedSince).toBe(T0 + DAY);
      expect(await repo.markUnused(SHOP, new Map([['customer', new Set(['a', 'b'])]]), T0 + 3 * DAY)).toEqual({ marked: 0, restored: 1 });
      expect((await repo.get(word('b', '')))?.unusedSince).toBeNull();
    });

    it('sweeps words unused past their keeping time, and nothing younger', async () => {
      const repo = translationsRepo(meta());
      await repo.upsertMany([word('old', 'O'), word('young', 'Y'), word('used', 'U')], { at: T0 });
      await repo.markUnused(SHOP, new Map([['customer', new Set(['used', 'young'])]]), T0);
      await repo.markUnused(SHOP, new Map([['customer', new Set(['used'])]]), T0 + 10 * DAY);
      const version = await readScopeVersion(meta().db, SHOP);
      expect(await repo.gc(T0 + UNUSED_KEEP_DAYS * DAY)).toEqual({ unused: 1, uninstalled: 0 });
      expect((await repo.listLocale('de_DE', { scope: SHOP })).map((row) => row.key)).toEqual(['used', 'young']);
      expect(await readScopeVersion(meta().db, SHOP)).toBe(version + 1);
    });

    it("sweeps a package's words once its keeping time ends, and keeps them when it is installed again", async () => {
      const repo = translationsRepo(meta());
      await repo.upsertMany([word('a', 'A'), { ...word('f', 'F'), scope: 'addon:forms' }, { locale: 'de_DE', namespace: 'common', key: 'k', value: 'core' }], { at: T0 });
      const ends = T0 + UNINSTALLED_KEEP_DAYS * DAY;
      await repo.keepScopeUntil(SHOP, ends, T0);
      await repo.keepScopeUntil('addon:forms', ends, T0);
      // Installed again inside the thirty days.
      await repo.keepScopeUntil('addon:forms', null, T0 + DAY);
      expect(await repo.keptUntil(SHOP)).toBe(ends);
      expect(await repo.gc(ends - 1)).toEqual({ unused: 0, uninstalled: 0 });
      expect(await repo.gc(ends)).toEqual({ unused: 0, uninstalled: 1 });
      expect(await repo.listLocale('de_DE', { scope: SHOP })).toEqual([]);
      expect(await repo.keptUntil(SHOP)).toBeNull();
      expect((await repo.listLocale('de_DE', { scope: 'addon:forms' })).map((row) => row.value)).toEqual(['F']);
      expect((await repo.listLocale('de_DE')).map((row) => row.value)).toEqual(['core']);
    });

    it('starts the keeping clock of an app or add-on no longer installed, once, and stops it when it is back', async () => {
      const repo = translationsRepo(meta());
      await repo.upsertMany([word('a', 'A'), { ...word('f', 'F'), scope: 'addon:forms' }, { ...word('s', 'S'), scope: 'skin:dawn' }, { locale: 'de_DE', namespace: 'common', key: 'k', value: 'core' }], { at: T0 });
      expect(await repo.settleKeeping(new Set(['addon:forms']), T0)).toEqual({ started: 1, stopped: 0 });
      expect(await repo.keptUntil(SHOP)).toBe(T0 + UNINSTALLED_KEEP_DAYS * DAY);
      expect(await repo.keptUntil('addon:forms')).toBeNull();
      expect(await repo.keptUntil('skin:dawn')).toBeNull();
      // A night later, still gone: the clock runs on from where it started.
      expect(await repo.settleKeeping(new Set(['addon:forms']), T0 + DAY)).toEqual({ started: 0, stopped: 0 });
      expect(await repo.keptUntil(SHOP)).toBe(T0 + UNINSTALLED_KEEP_DAYS * DAY);
      // Installed again.
      expect(await repo.settleKeeping(new Set([SHOP, 'addon:forms']), T0 + 2 * DAY)).toEqual({ started: 0, stopped: 1 });
      expect(await repo.gc(T0 + 40 * DAY)).toEqual({ unused: 0, uninstalled: 0 });
      expect(await repo.listLocale('de_DE', { scope: SHOP })).toHaveLength(1);
    });

    it("reads a package's words in one go: of every install, of one, and of one language", async () => {
      const repo = translationsRepo(meta());
      await repo.upsertMany([word('a', 'A'), { ...word('a', 'A2'), install: 'shop~b' }, { ...word('b', 'B'), locale: 'fr_FR' }, { ...word('x', 'X'), scope: 'addon:forms' }], { at: T0 });
      expect((await repo.listScope(SHOP)).map((row) => [row.install, row.locale, row.key])).toEqual([
        ['', 'de_DE', 'a'],
        ['shop~b', 'de_DE', 'a'],
        ['', 'fr_FR', 'b'],
      ]);
      expect((await repo.listScope(SHOP, { install: 'shop~b' })).map((row) => row.value)).toEqual(['A2']);
      expect((await repo.listScope(SHOP, { install: '', locale: 'fr_FR' })).map((row) => row.value)).toEqual(['B']);
    });

    it("approves one package's drafts by key, by run, or all of them, and nothing a person wrote", async () => {
      const repo = translationsRepo(meta());
      await repo.upsertMany(
        [
          word('a', 'A', { origin: 'ai', runId: 'trr_1' }),
          word('b', 'B', { origin: 'ai', runId: 'trr_1' }),
          word('c', 'C', { origin: 'ai', runId: 'trr_2' }),
          word('d', 'D'),
          { ...word('e', 'E', { origin: 'ai', runId: 'trr_1' }), install: 'shop~b' },
          { ...word('f', 'F', { origin: 'ai', runId: 'trr_1' }), locale: 'fr_FR' },
        ],
        { at: T0 },
      );
      const which = { scope: SHOP, install: '', locale: 'de_DE' };
      const before = await readScopeVersion(meta().db, SHOP);
      expect(await repo.approveDrafts({ ...which, keys: [{ namespace: 'customer', key: 'a' }, { namespace: 'customer', key: 'd' }] }, { approvedBy: 'usr_1', at: T0 + 1 })).toBe(1);
      expect(await readScopeVersion(meta().db, SHOP)).toBe(before + 1);
      expect(await repo.approveDrafts({ ...which, runId: 'trr_1' }, { approvedBy: 'usr_1', at: T0 + 2 })).toBe(1);
      expect(await repo.approveDrafts({ ...which, keys: [] }, { approvedBy: 'usr_1' })).toBe(0);
      expect(await repo.approveDrafts(which, { approvedBy: 'usr_1', at: T0 + 3 })).toBe(1);
      expect(await repo.approveDrafts(which, { approvedBy: 'usr_1', at: T0 + 4 })).toBe(0);
      const rows = await repo.listScope(SHOP);
      expect(rows.filter((row) => row.approvedAt !== null).map((row) => [row.key, row.approvedAt, row.approvedBy])).toEqual([
        ['a', T0 + 1, 'usr_1'],
        ['b', T0 + 2, 'usr_1'],
        ['c', T0 + 3, 'usr_1'],
      ]);
    });

    it('holds an edit against the English as it is now, and keeps the edit and who wrote it', async () => {
      const repo = translationsRepo(meta());
      await repo.upsert(word('a', 'A', { origin: 'ai', runId: 'trr_1', sourceText: 'Old' }), { at: T0 });
      await repo.approveDrafts({ scope: SHOP, install: '', locale: 'de_DE' }, { approvedBy: 'usr_2', at: T0 + 1 });
      const before = await readScopeVersion(meta().db, SHOP);
      expect(await repo.confirmSource(word('a', ''), 'New', { at: T0 + 2 })).toBe(true);
      expect(await repo.get(word('a', ''))).toMatchObject({ value: 'A', sourceText: 'New', origin: 'ai', runId: 'trr_1', approvedBy: 'usr_2', updatedAt: T0 });
      expect(await readScopeVersion(meta().db, SHOP)).toBe(before + 1);
      expect(await repo.confirmSource(word('zz', ''), 'New')).toBe(false);
    });

    it("copies an install's own words to every install, and keeps them on the install", async () => {
      const repo = translationsRepo(meta());
      const b = (key: string, value: string, extra: Record<string, unknown> = {}) => ({ ...word(key, value, extra), install: 'shop~b' });
      await repo.upsertMany([b('a', 'A-b'), b('c', 'C-b', { origin: 'ai', runId: 'trr_1', sourceText: 'See' }), { ...b('d', 'D-b'), locale: 'fr_FR' }, b('gone', 'G'), word('a', 'A-every'), word('z', 'Z-every')], { at: T0 });
      await repo.approveDrafts({ scope: SHOP, install: 'shop~b', locale: 'de_DE' }, { approvedBy: 'usr_1', at: T0 + 1 });
      await repo.markUnused(SHOP, new Map([['customer', new Set(['a', 'c', 'd', 'z'])]]), T0 + 2);

      const preview = await repo.copyToEveryInstall(SHOP, 'shop~b', { dryRun: true });
      expect(preview).toEqual({ copied: 3, replaced: 1, languages: [{ locale: 'de_DE', words: 2, replaces: 1 }, { locale: 'fr_FR', words: 1, replaces: 0 }] });
      expect((await repo.listScope(SHOP, { install: '' })).map((row) => row.value)).toEqual(['A-every', 'Z-every']);

      const german = await repo.copyToEveryInstall(SHOP, 'shop~b', { locale: 'de_DE', at: T0 + 3 });
      expect(german).toEqual({ copied: 2, replaced: 1, languages: [{ locale: 'de_DE', words: 2, replaces: 1 }] });
      const every = await repo.listScope(SHOP, { install: '' });
      expect(every.map((row) => [row.locale, row.key, row.value])).toEqual([
        ['de_DE', 'a', 'A-b'],
        ['de_DE', 'c', 'C-b'],
        ['de_DE', 'z', 'Z-every'],
      ]);
      expect(every.find((row) => row.key === 'c')).toMatchObject({ origin: 'ai', runId: 'trr_1', approvedBy: 'usr_1', approvedAt: T0 + 1, sourceText: 'See', updatedAt: T0 + 3 });
      // A copy, never a move.
      expect((await repo.listScope(SHOP, { install: 'shop~b' })).map((row) => row.key)).toEqual(['a', 'c', 'gone', 'd']);
      await expect(repo.copyToEveryInstall(SHOP, '')).rejects.toThrow(RangeError);
    });

    it('removes a language from every package', async () => {
      const repo = translationsRepo(meta());
      await repo.upsertMany([word('a', 'A'), { locale: 'de_DE', namespace: 'common', key: 'k', value: 'core' }, { ...word('b', 'B'), locale: 'fr_FR' }], { at: T0 });
      expect(await repo.removeLocale('de_DE')).toBe(2);
      expect((await repo.listLocale('fr_FR', { scope: SHOP })).map((row) => row.key)).toEqual(['b']);
    });
  });
}
