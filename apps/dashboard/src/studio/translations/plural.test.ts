// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A plural word's fields: the language's categories and sample numbers from
 * `Intl.PluralRules`, and the two forms a package saves a plural in.
 */
import { describe, expect, it } from 'vitest';

import { joinIcuPlural, pluralCategories, pluralFields, sampleNumbers, splitIcuPlural, splitPipe } from './plural.js';

const POLISH = ['pl', 'PL'].join('-');

describe('plural categories and samples', () => {
  it('reads Polish as one, few, many, other with CLDR samples', () => {
    expect(pluralCategories(POLISH)).toEqual(['one', 'few', 'many', 'other']);
    expect(sampleNumbers(POLISH, 'one')).toBe('1');
    expect(sampleNumbers(POLISH, 'few')).toBe('2–4, 22–24…');
    expect(sampleNumbers(POLISH, 'many')).toBe('0, 5–21…');
    expect(sampleNumbers(POLISH, 'other')).toBe('1.5');
  });

  it('reads Arabic as its six categories', () => {
    expect(pluralCategories('ar-EG')).toEqual(['zero', 'one', 'two', 'few', 'many', 'other']);
    expect(sampleNumbers('ar-EG', 'zero')).toBe('0');
    expect(sampleNumbers('ar-EG', 'few')).toBe('3–10, 103–110…');
  });

  it('reads Chinese as other alone', () => {
    expect(pluralCategories('zh-CN')).toEqual(['other']);
  });
});

describe('the two saved forms', () => {
  it('splits and joins a pipe plural, one form per category', () => {
    expect(splitPipe('a|b', ['one', 'few', 'many', 'other'])).toEqual({ one: 'a', few: 'b', many: '', other: '' });
    const fields = pluralFields('pipe', ['one', 'few', 'many', 'other'], '{count} item|{count} items', '');
    expect(fields?.join({ one: '{count} produkt', few: '{count} produkty', many: '{count} produktów', other: '{count} produktu' })).toBe(
      '{count} produkt|{count} produkty|{count} produktów|{count} produktu',
    );
  });

  it('splits a whole ICU plural and rebuilds it in the language’s categories', () => {
    expect(splitIcuPlural('{n, plural, one {# word} other {# words}}')).toEqual({ arg: 'n', forms: { one: '# word', other: '# words' } });
    expect(joinIcuPlural('n', { one: 'a', other: 'b' }, ['one', 'other'])).toBe('{n, plural, one {a} other {b}}');
    const fields = pluralFields('icu', ['zero', 'one', 'two', 'few', 'many', 'other'], '{n, plural, one {# item} other {# items}}', '');
    expect(fields?.categories).toHaveLength(6);
    expect(fields?.join({ other: 'x' })).toBe('{n, plural, zero {} one {} two {} few {} many {} other {x}}');
  });

  it('keeps any other ICU shape as one field', () => {
    expect(splitIcuPlural('You have {n, plural, one {# item} other {# items}}')).toBeNull();
    expect(splitIcuPlural('{n, plural, =0 {none} other {#}}')).toBeNull();
    expect(pluralFields('icu', ['one', 'other'], 'Plain {name}', '')).toBeNull();
    expect(pluralFields('plain', ['one', 'other'], 'a|b', '')).toBeNull();
  });
});
