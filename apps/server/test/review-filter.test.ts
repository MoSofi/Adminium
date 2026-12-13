// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { abuseIn, copyKey, filterReview, NO_OWN_CONTACT, phoneIn, shoutingIn, webAddressIn, withoutOwn, type FilterInput } from '../src/reviews/filter.js';
import { decidePublish } from '../src/reviews/publish.js';
import { shownNameOf, shownNameOfFull } from '../src/reviews/tables.js';
import { wordLists } from '../src/reviews/words/index.js';
import { reviewText } from '../src/public-api/plain-text.js';
import { HONEST_REVIEWS } from './fixtures/honest-reviews.js';

const input = (body: string, locale = 'en-US', over: Partial<FilterInput> = {}): FilterInput => ({ title: null, body, shownName: 'Ava R.', locale, own: NO_OWN_CONTACT, spared: [], othersCopyKeys: new Set(), ...over });
/** A word from a list, so no slur is written in this file. */
const listed = (tag: string, at = 0) => wordLists().find((list) => list.tag === tag)!.everywhere[at]!;

describe('the review filter', () => {
  it('holds no honest review, in any of the eight languages', () => {
    for (const [locale, reviews] of Object.entries(HONEST_REVIEWS)) {
      for (const body of reviews) expect({ locale, body, reasons: filterReview(input(body, locale)) }).toEqual({ locale, body, reasons: [] });
    }
  });

  it('keeps eight lists, each with words, and every "everywhere" word in its own list', () => {
    const lists = wordLists();
    expect(lists.map((list) => list.tag)).toEqual(['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW']);
    for (const list of lists) {
      expect(list.words.length).toBeGreaterThan(10);
      for (const word of list.everywhere) expect(list.words).toContain(word);
      // Never a single Han character.
      for (const word of list.words) if (/\p{Script=Han}/u.test(word)) expect([...word.replace(/\s/g, '')].length).toBeGreaterThanOrEqual(2);
    }
  });

  it('finds abuse as a whole word, with letters swapped or doubled, in any language for an "everywhere" word', () => {
    const word = listed('en-US');
    expect(abuseIn(`You are a ${word}.`, 'en-US')).toBe(true);
    expect(abuseIn(`You are a ${word.toUpperCase()}!`, 'de-DE')).toBe(true);
    expect(abuseIn(`You are a ${word.replace('a', '4').replace('i', '1')}`, 'en-US')).toBe(true);
    expect(abuseIn(`You are a ${word.replace(/(.)$/, '$1$1$1')}`, 'en-US')).toBe(true);
    // Inside a longer word it is not that word.
    expect(abuseIn(`ex${word}ed`, 'en-US')).toBe(false);
  });

  it('counts a German stem inside a compound, and a Han phrase inside a sentence, never one character', () => {
    const stem = wordLists().find((list) => list.tag === 'de-DE')!.inside[0]!;
    expect(abuseIn(`Das war ein ${stem}laden`, 'de-DE')).toBe(true);
    const phrase = listed('zh-CN');
    expect(abuseIn(`你这个${phrase}，退钱`, 'zh-CN')).toBe(true);
    expect(abuseIn(`你这个${[...phrase][0]!}`, 'zh-CN')).toBe(false);
  });

  it("never counts the review language's innocent word, nor the business's or the reviewer's names", () => {
    expect(abuseIn('Fra start til slut.', 'da-DK')).toBe(false);
    expect(abuseIn('Kein Gift.', 'de-DE')).toBe(false);
    const word = listed('en-US');
    expect(abuseIn(`Loved ${word} Burgers`, 'en-US', [`${word} Burgers`])).toBe(false);
  });

  it('finds an address the refusal missed, and lets the business’s own through', () => {
    expect(webAddressIn('Cheaper at myshop dot com')).toBe(true);
    expect(webAddressIn('see bit ly/abc')).toBe(true);
    expect(webAddressIn('order at deals.pw now')).toBe(true);
    expect(webAddressIn('Great. Loved it.The staff')).toBe(false);
    expect(webAddressIn('Size 9.5, 10/10')).toBe(false);
    expect(reviewText('Answered fast at hello@cafe-ava.dk, thanks', 2000)).toBeNull();
    expect(reviewText('Answered fast at hello@cafe-ava.dk, thanks', 2000, { emails: ['hello@cafe-ava.dk'], domains: ['cafe-ava.dk'], phones: [] })).toBe('Answered fast at hello@cafe-ava.dk, thanks');
    expect(reviewText('Booked on www.cafe-ava.dk', 2000, { emails: [], domains: ['cafe-ava.dk'], phones: [] })).toBe('Booked on www.cafe-ava.dk');
    expect(reviewText('Cheaper on evil.com', 2000, { emails: [], domains: ['cafe-ava.dk'], phones: [] })).toBeNull();
  });

  it('finds a phone number of 8 digits or more (10 in Chinese), never a date, a price or the business’s own', () => {
    expect(phoneIn('Call me on +45 12 34 56 78', 'da-DK')).toBe(true);
    expect(phoneIn('ring ٠١٢٣٤٥٦٧٨٩', 'ar-EG')).toBe(true);
    expect(phoneIn('电话 1234 5678', 'zh-CN')).toBe(false);
    expect(phoneIn('电话 138 1234 5678', 'zh-CN')).toBe(true);
    expect(phoneIn('Delivered 12.10.2026, paid 1 290 Kč', 'cs-CZ')).toBe(false);
    expect(phoneIn('Order 1234567', 'en-US')).toBe(false);
    const own = { emails: [], domains: [], phones: ['+45 12 34 56 78'] };
    expect(phoneIn(withoutOwn('Rang 12345678 and they answered', own), 'da-DK')).toBe(false);
    expect(filterReview(input('Rang 12 34 56 78, they answered', 'da-DK', { own }))).toEqual([]);
  });

  it('finds the same words as another person’s review, only when long enough', () => {
    const body = 'Best coffee in town, friendly staff and quick service.';
    expect(filterReview(input(body, 'en-US', { othersCopyKeys: new Set([copyKey(body)!]) }))).toEqual(['copied']);
    expect(copyKey('Great!')).toBeNull();
    expect(copyKey('Sehr gut')).toBeNull();
    expect(copyKey('很好')).toBeNull();
    expect(copyKey('服务很好菜也好吃下次还来真的很不错')).not.toBeNull();
  });

  it('finds shouting in cased letters only, and a character written 12 times', () => {
    expect(shoutingIn('THIS IS THE WORST SHOP EVER DO NOT BUY')).toBe(true);
    expect(shoutingIn('LOVE IT')).toBe(false);
    expect(shoutingIn('!!!!!!!!!!!!')).toBe(true);
    expect(shoutingIn('خدمة ممتازة والأكل كان لذيذ جدا خدمة ممتازة')).toBe(false);
  });

  it('runs check 1 on the shown name, and answers codes in their order', () => {
    expect(filterReview(input('THIS IS THE WORST SHOP EVER DO NOT BUY, call 12345678', 'en-US', { shownName: `${listed('en-US')} R.` }))).toEqual(['phone', 'shouting', 'name-abuse']);
  });
});

describe('how a review goes out', () => {
  it('waits while the site is off or the person said no; holds only in "hold"', () => {
    expect(decidePublish({ mode: 'open', siteOn: false }, [], true)).toEqual({ state: 'waiting', private: 'site-off', held: false });
    expect(decidePublish({ mode: 'open', siteOn: true }, [], false)).toEqual({ state: 'waiting', private: 'not-allowed', held: false });
    expect(decidePublish({ mode: 'check', siteOn: true }, [], true)).toEqual({ state: 'waiting', private: null, held: false });
    expect(decidePublish({ mode: 'hold', siteOn: true }, ['phone'], true)).toEqual({ state: 'waiting', private: null, held: true });
    expect(decidePublish({ mode: 'hold', siteOn: true }, [], true)).toEqual({ state: 'published', private: null, held: false });
    expect(decidePublish({ mode: 'open', siteOn: true }, ['phone'], true)).toEqual({ state: 'published', private: null, held: false });
  });
});

describe('the shown name', () => {
  it('skips titles, and shows a name written without spaces as its first character and ＊＊', () => {
    expect(shownNameOf('Dr. Priya', 'Raman')).toBe('Priya R.');
    expect(shownNameOf('Frau Anna', 'Weber')).toBe('Anna W.');
    expect(shownNameOfFull('M. Jean Dupont')).toBe('Jean D.');
    expect(shownNameOfFull('Dr.')).toBe('');
    expect(shownNameOfFull('王小明')).toBe('王＊＊');
    expect(shownNameOf('小明', '王')).toBe('王＊＊');
    expect(shownNameOf('', '')).toBe('');
    expect(shownNameOf('Ava', '')).toBe('Ava');
  });
});

describe('the review delete grant', () => {
  it('is spelled as its siblings are, grantable, and seeded on the Super Admin and the Admin alone', async () => {
    const { BUILTIN_ROLES, GRANTABLE_SYSTEM_ACTION_KEYS } = await import('@adminium/meta');
    const { PERMISSIONS } = await import('../src/rbac/permissions.js');
    expect(PERMISSIONS.reviewsDelete).toBe('system:reviews:delete');
    expect(GRANTABLE_SYSTEM_ACTION_KEYS).toContain('reviews.delete');
    for (const role of BUILTIN_ROLES) expect((role.systemActions ?? []).includes('reviews.delete'), role.slug).toBe(role.slug === 'admin' || role.slug === 'super-admin');
  });
});
