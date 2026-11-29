// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A PRESET DOES NOT MODEL, in every language the engine ships: the US
 * English words are the preset's own, sentence for sentence, so the two can
 * never drift; every other locale has its own words for each; and a preset
 * that states nothing answers nothing.
 */
import { LOCALES } from '@adminium/i18n';
import { leaveCore } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import { LIMIT_KEYS, limitWordsFor } from '../src/leave/limit-words.js';

const PRESETS = [leaveCore.englandWales, leaveCore.germany, leaveCore.unitedStates(), leaveCore.france, leaveCore.denmark, leaveCore.czechia];

describe('what a preset does not model, in the reader\'s language', () => {
  it('has the preset\'s own words in US English, for every preset that states its limits', async () => {
    const words = await limitWordsFor('en_US');
    for (const preset of PRESETS) {
      expect(LIMIT_KEYS[preset.key]).toHaveLength(preset.limits!.length);
      expect(words.limitsOf(preset)).toEqual([...preset.limits!]);
    }
    expect(Object.keys(LIMIT_KEYS).sort()).toEqual(PRESETS.map((one) => one.key).sort());
  });

  it('has words of its own for each in every other locale', async () => {
    const english = await limitWordsFor('en_US');
    for (const locale of LOCALES.map((one) => one.id).filter((id) => id !== 'en_US')) {
      const words = await limitWordsFor(locale);
      for (const preset of PRESETS) {
        const said = words.limitsOf(preset);
        expect(said, `${locale} ${preset.key}`).toHaveLength(preset.limits!.length);
        said.forEach((line, at) => expect(line, `${locale} ${preset.key} ${String(at)}`).not.toBe(english.limitsOf(preset)[at]));
      }
    }
  });

  it('states the same limits whatever days a year the policy names', () => {
    expect(leaveCore.englandWalesWith(30).limits).toBe(leaveCore.ENGLAND_WALES_LIMITS);
    expect(leaveCore.germanyWith(25).limits).toBe(leaveCore.GERMANY_LIMITS);
    expect(leaveCore.unitedStates(20).limits).toBe(leaveCore.US_LIMITS);
    for (const limits of [leaveCore.ENGLAND_WALES_LIMITS, leaveCore.GERMANY_LIMITS, leaveCore.US_LIMITS]) expect(limits.length).toBeGreaterThan(0);
  });

  it('answers nothing for a preset that states nothing, or none', async () => {
    const words = await limitWordsFor('de_DE');
    const { limits, ...silent } = leaveCore.englandWales;
    expect(limits).toBe(leaveCore.ENGLAND_WALES_LIMITS);
    expect(words.limitsOf(silent)).toEqual([]);
    expect(words.limitsOf(null)).toEqual([]);
  });
});
