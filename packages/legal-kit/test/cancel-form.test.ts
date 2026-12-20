// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { CANCEL_PAGE_WORDS, checkCancellation, LOCALES } from '../src/index.js';

describe('the cancel page (§ 312k BGB)', () => {
  it('says the statute’s own words in German', () => {
    expect(CANCEL_PAGE_WORDS['de-DE'].start).toBe('Verträge hier kündigen');
    expect(CANCEL_PAGE_WORDS['de-DE'].confirm).toBe('jetzt kündigen');
    for (const locale of LOCALES) expect(Object.values(CANCEL_PAGE_WORDS[locale]).every((word) => word.trim() !== '')).toBe(true);
  });

  it('asks a reason only for an extraordinary cancellation, and holds it to plain text', () => {
    const base = { name: 'Mia Weber', email: 'mia@example.com' };
    expect(checkCancellation({ ...base, kind: 'ordinary' })).toEqual({});
    expect(checkCancellation({ ...base, kind: 'extraordinary' })).toEqual({ reason: 'missing' });
    expect(checkCancellation({ ...base, kind: 'extraordinary', reason: 'Long illness, I cannot train any more.' })).toEqual({});
    expect(checkCancellation({ ...base, kind: 'extraordinary', reason: 'see www.example.com' })).toEqual({ reason: 'plain' });
    expect(checkCancellation({ ...base, kind: 'extraordinary', reason: 'x'.repeat(501) })).toEqual({ reason: 'too-long' });
  });

  it('takes a day or nothing for the end, and a name without digits', () => {
    expect(checkCancellation({ name: 'Mia', email: 'mia@example.com', endsOn: '2027-03-31' })).toEqual({});
    expect(checkCancellation({ name: 'Mia', email: 'mia@example.com', endsOn: 'soon' })).toEqual({ endsOn: 'plain' });
    expect(checkCancellation({ name: 'Mia 2', email: 'nope' })).toEqual({ name: 'digits', email: 'email' });
  });

  it('takes the member’s first name to tell two memberships of one payer apart, as plain text', () => {
    expect(checkCancellation({ name: 'Mia Weber', email: 'mia@example.com', member: 'Lena' })).toEqual({});
    expect(checkCancellation({ name: 'Mia Weber', email: 'mia@example.com', member: 'Lena 2' })).toEqual({ member: 'digits' });
    expect(checkCancellation({ name: 'Mia Weber', email: 'mia@example.com', member: 'x'.repeat(61) })).toEqual({ member: 'too-long' });
  });
});
