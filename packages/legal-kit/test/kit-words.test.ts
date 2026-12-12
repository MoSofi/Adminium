// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { GUARANTEE, KIT_ENGLISH, KIT_LANGUAGES, KIT_LEGAL_SCOPE, kitSetIn, kitWords, kitWordsIn, LEGAL_EMAIL_WORDS, shipsKitLanguage } from '../src/index.js';

describe("the kit's words by id", () => {
  it('names every word of every set in every language, each language at least the English ids', () => {
    const ids = Object.keys(KIT_ENGLISH);
    expect(ids.length).toBeGreaterThan(200);
    expect(KIT_ENGLISH['email.receipt.subject']).toBe(LEGAL_EMAIL_WORDS['en-US'].receipt.subject);
    expect(KIT_ENGLISH['email.receipt.paras.0']).toBe(LEGAL_EMAIL_WORDS['en-US'].receipt.paras[0]);
    // A language may say more than English (a translation's notice, a plural form English has no use for).
    for (const locale of KIT_LANGUAGES) expect(Object.keys(kitWords(locale)), locale).toEqual(expect.arrayContaining(ids));
    expect(KIT_LEGAL_SCOPE).toBe('kit:legal');
  });

  it('keeps its own words in its languages, whatever was written', () => {
    expect(shipsKitLanguage('de-DE')).toBe(true);
    expect(shipsKitLanguage('pl-PL')).toBe(false);
    expect(kitWordsIn('email', 'de-DE', { 'email.receipt.subject': 'Changed' })).toBe(LEGAL_EMAIL_WORDS['de-DE']);
  });

  it('reads a new language as the English with the words written there laid over it', () => {
    const polish = kitWordsIn('email', 'pl-PL', { 'email.receipt.subject': 'Otrzymaliśmy odstąpienie {{withdrawal.number}}', 'email.receipt.paras.0': 'To jest potwierdzenie.', 'email.name': '' });
    expect(polish.receipt.subject).toBe('Otrzymaliśmy odstąpienie {{withdrawal.number}}');
    expect(polish.receipt.paras[0]).toBe('To jest potwierdzenie.');
    // Nobody wrote it, or wrote it empty: the English stands, so nothing is missing.
    expect(polish.receipt.heading).toBe(LEGAL_EMAIL_WORDS['en-US'].receipt.heading);
    expect(polish.name).toBe(LEGAL_EMAIL_WORDS['en-US'].name);
    expect(kitWordsIn('buttons', 'pl-PL').order).toBe(KIT_ENGLISH['buttons.order']);
    // What is not a word (the English's absent translation notice) stays as it is.
    expect(kitWordsIn('guarantee', 'pl-PL').translation).toBeNull();
  });

  it('reads one set handed over as kitWordsIn reads it by id', () => {
    expect(kitSetIn(GUARANTEE, 'guarantee', 'de-DE', { 'guarantee.heading': 'Changed' })).toBe(GUARANTEE['de-DE']);
    const written = { 'email.receipt.subject': 'Otrzymaliśmy {{withdrawal.number}}' };
    expect(kitSetIn(LEGAL_EMAIL_WORDS, 'email', 'pl-PL', written)).toEqual(kitWordsIn('email', 'pl-PL', written));
    expect(kitSetIn(LEGAL_EMAIL_WORDS, 'email', 'pl-PL').receipt.heading).toBe(LEGAL_EMAIL_WORDS['en-US'].receipt.heading);
  });
});
