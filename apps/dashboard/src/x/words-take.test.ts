// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it } from 'vitest';

import { initXWords, languageOfTag, nested, takeWords, xLanguages } from './words.js';

describe("a page's words from the server", () => {
  afterEach(async () => {
    // The languages a read named stay for the page: put the eight back.
    const i18n = await initXWords('en_US');
    await takeWords(i18n, 'en-US', { languages: [] });
  });

  it('nests dotted keys, and keeps a word that would overwrite a branch out', () => {
    expect(nested({ 'ending.sent': 'Sent', 'ending.offline': 'Gone', top: 'Top' })).toEqual({ ending: { sent: 'Sent', offline: 'Gone' }, top: 'Top' });
  });

  it("draws a language the product does not ship: the English, with the words people wrote in it, and the server's languages", async () => {
    const i18n = await initXWords('en_US');
    const language = await takeWords(i18n, 'pl-PL', {
      words: { x: { 'ending.offline': 'Nie można otworzyć tej strony.' } },
      languages: [
        { tag: 'en-US', name: 'English', dir: 'ltr' },
        { tag: 'pl-PL', name: 'Polski', dir: 'ltr' },
      ],
    });
    expect(language).toMatchObject({ tag: 'pl-PL', name: 'Polski', dir: 'ltr' });
    expect(i18n.language).toBe('pl-PL');
    expect(i18n.t('x:ending.offline')).toBe('Nie można otworzyć tej strony.');
    // A word nobody wrote in Polish falls back to the English.
    expect(i18n.t('x:ending.offlineBody')).toBe(i18n.getFixedT('en-US')('x:ending.offlineBody'));
    expect(xLanguages().map((one) => one.tag)).toEqual(['en-US', 'pl-PL']);
  });

  it('finds the same language in another region, else English', () => {
    expect(languageOfTag('de').tag).toBe('de-DE');
    expect(languageOfTag('xx-YY').tag).toBe('en-US');
  });
});
