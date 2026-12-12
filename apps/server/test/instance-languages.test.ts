// SPDX-License-Identifier: AGPL-3.0-only
import { localesRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { instanceLanguages, languagesOf, packageLanguages } from '../src/i18n/instance-languages.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

describe("this server's languages, as a package reads them", () => {
  it('is the shipped eight, unchanged, until somebody adds, switches off or moves one', () => {
    const shipped = languagesOf([]);
    expect(shipped.shipped).toBe(true);
    expect(shipped.languages).toHaveLength(8);
    expect(shipped.languages.find((language) => language.tag === 'ar-EG')).toEqual({ tag: 'ar-EG', name: 'العربية (مصر)', dir: 'rtl', plurals: ['zero', 'one', 'two', 'few', 'many', 'other'] });
    expect(shipped.languages.find((language) => language.tag === 'de-DE')?.plurals).toEqual(['one', 'other']);
  });

  it('names packages the fewest languages they must fit, their own first', () => {
    expect(packageLanguages(['en', 'de'], ['en', 'fr-FR', 'sw-KE', 'de'], (tag) => tag !== 'sw-KE', 3)).toEqual({ carried: ['en', 'de', 'fr-FR'], leftOut: [] });
    expect(packageLanguages(['en'], ['fr-FR', 'sw-KE', 'cs-CZ'], () => true, 2)).toEqual({ carried: ['en', 'fr-FR'], leftOut: ['sw-KE', 'cs-CZ'] });
  });

  for (const engine of META_ENGINES) {
    describe.skipIf(!engine.available)(engine.name, () => {
      let handle: MetaHandle | null = null;
      afterEach(async () => {
        await handle?.destroy();
        handle = null;
      });
      it("lays a language made here and one switched off over the shipped ones, in the pickers' order", async () => {
        handle = await engine.make();
        const locales = localesRepo(handle.meta);
        await locales.upsertCustom('sw_KE', { english: 'Swahili', native: 'Kiswahili', dir: 'ltr', fontHint: 'latin', intlTag: 'sw', pluralCategories: ['one', 'other'], sortOrder: -1 });
        await locales.upsertBuiltin('da_DK', { enabled: false });
        const { languages, shipped } = await instanceLanguages(handle.meta);
        expect(shipped).toBe(false);
        expect(languages[0]).toEqual({ tag: 'sw-KE', name: 'Kiswahili', dir: 'ltr', plurals: ['one', 'other'] });
        expect(languages.map((language) => language.tag)).not.toContain('da-DK');
        expect(languages).toHaveLength(8);
      });
    });
  }
});
