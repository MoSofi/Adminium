// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * A refused value as a sentence: every code the server or the form can give
 * has one, and the two that say something a person can act on — text that
 * may hold no address, a link to a row that is gone — are not folded into
 * the general "not valid here".
 */
import { describe, expect, it } from 'vitest';

import { FIELD_ISSUE_CODES, fieldIssueMessage, fieldMessagesOf, isFieldIssueCode } from './field-issues.js';

const t = (_key: string, fallback: string, args?: Record<string, unknown>) => fallback.replace(/\{(\w+)\}/g, (_match, name: string) => String(args?.[name] ?? ''));

describe('a refused value, as a sentence', () => {
  it('every code has a sentence, and a code this build does not know reads as the general one', () => {
    for (const code of FIELD_ISSUE_CODES) expect(fieldIssueMessage(t, { code, n: 3 }).length, code).toBeGreaterThan(0);
    expect(fieldIssueMessage(t, { code: 'too_wibbly' })).toBe(fieldIssueMessage(t, { code: 'invalid' }));
    expect(isFieldIssueCode('plain-text')).toBe(true);
    expect(isFieldIssueCode('not-found')).toBe(true);
    expect(isFieldIssueCode('too_wibbly')).toBe(false);
  });

  it('text held to a name or a note, and a link to a row that is gone, say what to do', () => {
    const general = fieldIssueMessage(t, { code: 'invalid' });
    expect(fieldIssueMessage(t, { code: 'plain-text' })).toBe('Use letters, spaces and ordinary punctuation only: no web or email address.');
    expect(fieldIssueMessage(t, { code: 'not-found' })).toBe('This is no longer there. Choose another.');
    expect(fieldIssueMessage(t, { code: 'choice-needed' })).toBe('Choose a value here: your role may not leave this open.');
    expect(fieldIssueMessage(t, { code: 'plain-text' })).not.toBe(general);
    expect(fieldIssueMessage(t, { code: 'not-found' })).not.toBe(general);
  });

  it('a person who cannot open what they would be listed on: what to do, and the missing second factor only when the server said so', () => {
    const plain = fieldMessagesOf(t, { fieldIssues: { user_id: { code: 'cannot-open' } } })!['user_id'];
    expect(plain).toBe('This person cannot open these records yet. They need a role that opens them and, if that role asks for one, a second factor set up on their account.');
    const told = fieldMessagesOf(t, { fieldIssues: { user_id: { code: 'cannot-open', reason: 'second-factor' } } })!['user_id'];
    expect(told).toContain('has not set up their second factor');
    expect(fieldMessagesOf(t, { fieldIssues: { user_id: { code: 'cannot-open', reason: 'something-newer' } } })!['user_id']).toBe(plain);
  });

  it("a number the app refuses: the app's own words in the reader's language, else one like it, else US English", () => {
    const words = { 'en-US': 'Write 7 % as 700.', 'de-DE': '7 % wird als 700 geschrieben.' };
    const before = document.documentElement.lang;
    const told = (lang: string) => {
      document.documentElement.lang = lang;
      return fieldMessagesOf(t, { fieldIssues: { rate: { code: 'refused-range', words } } })!['rate'];
    };
    try {
      expect([told('de-DE'), told('de-AT'), told('en-US'), told('fr-FR'), told('')]).toEqual([words['de-DE'], words['de-DE'], words['en-US'], words['en-US'], words['en-US']]);
    } finally {
      document.documentElement.lang = before;
    }
    expect(fieldIssueMessage(t, { code: 'refused-range' })).toBe(fieldIssueMessage(t, { code: 'invalid' }));
  });
});
