// SPDX-License-Identifier: MIT
/**
 * THE STATUTORY TEXTS. The model withdrawal form and the legal-guarantee
 * words are the same, value for value, as the copy Maker Shop 0.2.12 and the
 * Online Shop 0.2.29 each carried (`src/legal/texts.ts`, byte-identical in both
 * at those releases; sha256 of the whole file e2fb0090…36d8). The fixture is
 * that file's data, from its first declaration to its end, untouched; it is
 * read here as data and compared with this package's. Every language has
 * every part, a translation says it is one, and the trader's line is filled
 * with the business's name, address and e-mail.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { EU_LANGUAGES, GUARANTEE, isLocale, localeOf, LOCALES, MODEL_FORM, modelFormFor, traderLine } from '../src/index.js';

const FIXTURE = readFileSync(new URL('./fixtures/app-texts.ts.txt', import.meta.url), 'utf8');

/** The object literal assigned to `name` in the fixture, evaluated as the plain data it is. */
function literal(name: string): unknown {
  const start = FIXTURE.indexOf(`export const ${name}`);
  const open = FIXTURE.indexOf('{', FIXTURE.indexOf('=', start));
  const close = FIXTURE.indexOf('\n};', open);
  return new Function(`return (${FIXTURE.slice(open, close + 2)});`)();
}

describe('the statutory texts', () => {
  it('reads the fixture as the apps released it', () => {
    expect(createHash('sha256').update(FIXTURE).digest('hex')).toBe('6bc5c6293f1d857ac6054acb900367e95baf56f92ac1b46c59bf4c3a57bd27bb');
  });

  it('are the apps’ own, value for value, in every language, but the two titles 0.3.91 put right', () => {
    const released = literal('MODEL_FORM') as typeof MODEL_FORM;
    // Annex I(B)'s own French title, and 範本 (a template) where 示範 also reads "a demo".
    released['fr-FR'] = { ...released['fr-FR'], title: 'Modèle de formulaire de rétractation' };
    released['zh-TW'] = { ...released['zh-TW'], title: '撤銷表格範本', translation: '歐盟範本表格的譯文，僅供參考。' };
    expect(MODEL_FORM).toEqual(released);
    expect(JSON.stringify(MODEL_FORM)).not.toContain('示範');
    expect(GUARANTEE).toEqual(literal('GUARANTEE'));
    expect(Object.keys(MODEL_FORM)).toEqual([...LOCALES]);
    expect(Object.keys(GUARANTEE)).toEqual([...LOCALES]);
  });

  it('say they are translations exactly where no official EU wording exists', () => {
    for (const locale of LOCALES) {
      const official = EU_LANGUAGES.includes(locale);
      expect(MODEL_FORM[locale].translation === null).toBe(official);
      expect(GUARANTEE[locale].translation === null).toBe(official);
      expect(MODEL_FORM[locale].to).toContain('{to}');
      expect(MODEL_FORM[locale].lines).toHaveLength(6);
    }
  });

  it('fill the trader’s line, empty parts left out and line breaks made commas', () => {
    const shop = { name: 'Birch Row', address: 'Hauptstr. 1\n10115 Berlin', email: 'hi@birch.example' };
    expect(traderLine(shop)).toBe('Birch Row, Hauptstr. 1, 10115 Berlin, hi@birch.example');
    expect(traderLine({ name: 'Birch Row', address: '  ', email: '' })).toBe('Birch Row');
    expect(modelFormFor('de-DE', shop).to).toBe('An Birch Row, Hauptstr. 1, 10115 Berlin, hi@birch.example:');
    expect(modelFormFor('de-DE', shop).lines).toEqual(MODEL_FORM['de-DE'].lines);
  });

  it('name the languages and fall back to US English', () => {
    expect([isLocale('de-DE'), isLocale('de'), isLocale(3)]).toEqual([true, false, false]);
    expect([localeOf('zh-TW'), localeOf('xx'), localeOf(undefined)]).toEqual(['zh-TW', 'en-US', 'en-US']);
  });
});

describe('the trader line on hostile input', () => {
  it('joins lines and drops blank ones, as before', () => {
    expect(traderLine({ name: 'Kestrel Cycles', address: '  Hafenstraße 4 \n\n 20457 Hamburg ', email: 'hi@kestrel.example' })).toBe('Kestrel Cycles, Hafenstraße 4, 20457 Hamburg, hi@kestrel.example');
  });

  it('reads a long run of tabs in well under a second', () => {
    const started = performance.now();
    traderLine({ name: 'x', address: `a${'\t'.repeat(100_000)}b`, email: '' });
    expect(performance.now() - started).toBeLessThan(500);
  });
});
