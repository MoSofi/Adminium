// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The words a stranger's page reads from this server: the ones people
 * changed for its language (approved ones only), and the server's languages
 * once they are not the shipped eight.
 */
import { FORM_LANGUAGES } from '@adminium/add-on-contracts/forms';
import { localesRepo, translationsRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { offeredLanguages, pickOffered, publicI18n, publicWords } from '../src/i18n/public-words.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

describe("a stranger's page's words", () => {
  it("picks the reader's first language the server offers: that tag, else the same language elsewhere, else English", () => {
    const offered = ['en-US', 'de-DE', 'pl-PL'];
    expect(pickOffered(offered, ['pl-pl', 'de-DE'])).toBe('pl-PL');
    expect(pickOffered(offered, ['fr-FR', 'de-AT'])).toBe('de-DE');
    expect(pickOffered(offered, ['pl'])).toBe('pl-PL');
    expect(pickOffered(offered, ['ja-JP'])).toBe('en-US');
    expect(pickOffered(offered, [])).toBe('en-US');
  });

  for (const engine of META_ENGINES) {
    describe.skipIf(!engine.available)(engine.name, () => {
      let handle: MetaHandle | null = null;
      afterEach(async () => {
        await handle?.destroy();
        handle = null;
      });

      it('says nothing on a server with the shipped eight and no changed words', async () => {
        handle = await engine.make();
        expect(await publicI18n(handle.meta, 'de-DE', ['x'])).toEqual({});
        expect(await offeredLanguages(handle.meta)).toEqual(FORM_LANGUAGES);
      });

      it("carries a changed word, never a model's draft until somebody approves it", async () => {
        handle = await engine.make();
        const repo = translationsRepo(handle.meta);
        await repo.upsertMany([
          { scope: 'workspace', locale: 'de_DE', namespace: 'x', key: 'ending.offline', value: 'Seite nicht erreichbar.' },
          { scope: 'workspace', locale: 'de_DE', namespace: 'x', key: 'ending.offlineBody', value: 'Entwurf.', origin: 'ai' },
          // Another namespace than the page reads stays out.
          { scope: 'workspace', locale: 'de_DE', namespace: 'xChat', key: 'send', value: 'Los' },
        ]);
        expect(await publicWords(handle.meta, 'de-DE', ['x'])).toEqual({ words: { x: { 'ending.offline': 'Seite nicht erreichbar.' } } });
        await repo.approve([{ scope: 'workspace', locale: 'de_DE', namespace: 'x', key: 'ending.offlineBody' }], { approvedBy: null });
        expect((await publicWords(handle.meta, 'de-DE', ['x'])).words?.['x']).toEqual({ 'ending.offline': 'Seite nicht erreichbar.', 'ending.offlineBody': 'Entwurf.' });
        expect((await publicWords(handle.meta, 'de-DE', ['x', 'xChat'])).words?.['xChat']).toEqual({ send: 'Los' });
      });

      it("names the server's languages once it has one of its own, and offers the eight it did not switch off after them", async () => {
        handle = await engine.make();
        const locales = localesRepo(handle.meta);
        await locales.upsertCustom('pl_PL', { english: 'Polish', native: 'Polski', dir: 'ltr', fontHint: 'latin', intlTag: 'pl', pluralCategories: ['one', 'few', 'many', 'other'], sortOrder: -1 });
        await locales.upsertBuiltin('da_DK', { enabled: false });
        const found = await publicWords(handle.meta, 'pl-PL', ['x']);
        expect(found.words).toBeUndefined();
        expect(found.languages?.[0]).toEqual({ tag: 'pl-PL', name: 'Polski', dir: 'ltr', plurals: ['one', 'few', 'many', 'other'] });
        const offered = await offeredLanguages(handle.meta);
        expect(offered[0]).toBe('pl-PL');
        // A shipped language switched off is still offered, after the server's own: a form written in it is served as before.
        expect(offered.at(-1)).toBe('da-DK');
        expect(offered).toHaveLength(9);
      });
    });
  }
});
