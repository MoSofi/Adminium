// SPDX-License-Identifier: MIT
/**
 * A range of numbers a column refuses (`validation.not`), as the manifest
 * check reads it: numbers only, the range the right way round, the column's
 * own default outside it, words in US English at least; and a manifest that
 * uses it asks for the release that runs it.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, REFUSED_RANGE_FLOOR, validateManifest, WORD_FLOORS } from '../src/index.js';

const SAY = { 'en-US': 'Write 7 % as 700.', 'de-DE': '7 % wird als 700 geschrieben.' };

function shop(column: Record<string, unknown>, minAdminiumVersion = REFUSED_RANGE_FLOOR): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.shop.desc', fallback: 'A shop.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'shop', label: { 'en-US': 'Shop' }, order: 1 }],
    requiredSchema: { prefixed: true, tables: [{ ref: 'rates', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'rate', ...column }] }] },
    pages: [{ ref: 'shop-rates', template: 'page-crud', title: { key: 't.rates', fallback: 'Rates' }, nav: { group: 'shop', icon: 'list', order: 1 }, bindings: { rows: 'rates' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const said = (column: Record<string, unknown>): string => {
  const result = validateManifest(shop(column));
  return result.ok ? 'ok' : JSON.stringify(result.issues);
};
const not = (range: Record<string, unknown>) => ({ rules: { validation: { min: 0, not: range } } });

describe('a range of numbers a column refuses', () => {
  it('is taken on a number, with its words', () => {
    expect(said({ type: 'int', default: 0, ...not({ from: 1, to: 99, say: SAY }) })).toBe('ok');
    expect(said({ type: 'decimal', scale: 2, default: 0, ...not({ from: 0.01, to: 0.99, say: SAY }) })).toBe('ok');
    expect(said({ type: 'int', default: 0, ...not({ from: 13, to: 13, say: SAY }) })).toBe('ok');
  });

  it('is refused on text, the wrong way round, over the default, or without words in US English', () => {
    expect(said({ type: 'text', maxLength: 10, rules: { validation: { not: { from: 1, to: 99, say: SAY } } } })).toContain('only a number has a range to refuse');
    expect(said({ type: 'int', default: 0, ...not({ from: 99, to: 1, say: SAY }) })).toContain('begins after it ends');
    expect(said({ type: 'int', default: 7, ...not({ from: 1, to: 99, say: SAY }) })).toContain('starts at 7');
    expect(said({ type: 'int', default: 0, ...not({ from: 1, to: 99, say: { 'de-DE': 'Nein.' } }) })).toContain('en-US');
    expect(said({ type: 'int', default: 0, ...not({ from: 1, to: 99 }) })).not.toBe('ok');
  });

  it('is named with the release that runs it, and a check without it names nothing', () => {
    const used = shop({ type: 'int', default: 0, ...not({ from: 1, to: 99, say: SAY }) });
    expect(installFloorWords(used as never)).toContainEqual({ word: 'column.validation.not', path: 'requiredSchema.tables.0.columns.2.rules.validation.not' });
    expect(WORD_FLOORS['column.validation.not']).toBe(REFUSED_RANGE_FLOOR);
    expect(installFloorWords(shop({ type: 'int', default: 0, rules: { validation: { min: 0 } } }) as never).map((one) => one.word)).not.toContain('column.validation.not');
  });
});
