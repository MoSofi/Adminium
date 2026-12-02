// SPDX-License-Identifier: MIT
/**
 * WHEN THE EU PARTS SHOW. The owner's yes or no wins; left unsaid, the
 * business's country decides: in the EU on, outside it off, and with no
 * country set yet, on. The formula Adminium works out is held to the same
 * rule as the function a browser reads, case by case, through the engine's
 * own formula evaluator.
 */
import { evaluateFormula, type FormulaExpr } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import { EU_COUNTRIES, euOn, euOnFormula, isEuCountry } from '../src/index.js';

const SWITCHES = [true, false, null] as const;
const COUNTRIES = ['DE', 'FR', 'SE', 'US', 'GB', 'CH', null, '', 'de'] as const;

const shown = (formula: Record<string, unknown>, row: Record<string, unknown>) => evaluateFormula(formula as FormulaExpr, row, 0) === '1';

describe('the EU switch', () => {
  it('lists the 27 member states', () => {
    expect(EU_COUNTRIES).toHaveLength(27);
    expect(new Set(EU_COUNTRIES).size).toBe(27);
    expect([isEuCountry('de'), isEuCountry(' AT '), isEuCountry('GB'), isEuCountry(null)]).toEqual([true, true, false, false]);
  });

  it('follows the owner first, then the country, and shows the parts while no country is set', () => {
    expect(euOn(true, 'US')).toBe(true);
    expect(euOn(false, 'DE')).toBe(false);
    expect(euOn(null, 'DE')).toBe(true);
    expect(euOn(null, 'US')).toBe(false);
    expect(euOn(null, null)).toBe(true);
    expect(euOn(undefined, '  ')).toBe(true);
  });

  it('is worked out by Adminium exactly as the browser reads it', () => {
    const formula = euOnFormula();
    for (const sells_eu of SWITCHES) {
      for (const home_country of COUNTRIES) {
        expect(shown(formula, { sells_eu, home_country }), `${String(sells_eu)} / ${String(home_country)}`).toBe(euOn(sells_eu, home_country));
      }
    }
  });

  it('reads the app’s own columns, and only the switch where the app keeps no country', () => {
    const own = euOnFormula({ switch: 'consumer_eu', country: 'country_code' });
    expect(shown(own, { consumer_eu: null, country_code: 'IT' })).toBe(true);
    expect(shown(own, { consumer_eu: null, country_code: 'NO' })).toBe(false);
    const none = euOnFormula({ switch: 'sells_eu', country: null });
    expect(JSON.stringify(none)).not.toContain('home_country');
    for (const sells_eu of SWITCHES) expect(shown(none, { sells_eu })).toBe(sells_eu !== false);
  });
});
