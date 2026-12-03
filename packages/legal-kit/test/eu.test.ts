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

import { EU_COUNTRIES, EU_SWITCH_FLOOR, euLegalSwitch, euOn, euOnFormula, isEuCountry } from '../src/index.js';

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

  it('answers empty, never 0, while the parts are off: a block shown only with it is dropped', () => {
    const formula = euOnFormula();
    for (const [sells_eu, home_country] of [[null, 'US'], [false, 'DE'], [false, null]] as const) {
      const value = evaluateFormula(formula as FormulaExpr, { sells_eu, home_country }, 0);
      expect(value === null || value === '', `${String(sells_eu)} / ${String(home_country)}: ${String(value)}`).toBe(true);
    }
    expect(evaluateFormula(formula as FormulaExpr, { sells_eu: null, home_country: null }, 0)).toBe('1');
  });

  it('names the worked-out column as the manifest\'s switch, for the Adminium that reads its empty as off', () => {
    expect(euLegalSwitch()).toEqual({ table: 'settings', column: 'eu_on' });
    expect(euLegalSwitch('practice')).toEqual({ table: 'practice', column: 'eu_on' });
    expect(EU_SWITCH_FLOOR).toBe('0.3.87');
  });
});
