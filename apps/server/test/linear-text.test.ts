// SPDX-License-Identifier: MIT
/** Addresses as people write them, and text without what it ends in. */
import { describe, expect, it } from 'vitest';

import { hasAddressForm, withoutBlanksAtLineEnds, withoutTail } from '../src/security/linear-text.js';

describe('hasAddressForm', () => {
  it.each(['ana@example.com', 'a@b.c', "o'neil+news@mail.example.co.uk", 'ana@bücher.de', 'a@b..c', 'a@.b.c', '用户@例子.公司'])('takes %s', (text) => {
    expect(hasAddressForm(text)).toBe(true);
  });
  it.each(['', '@', 'ana', 'ana@example', '@example.com', 'ana@.com', 'ana@example.', 'a@b@c.d', 'ana @example.com', 'ana@exam ple.com', 'a\n@b.c'])('refuses %j', (text) => {
    expect(hasAddressForm(text)).toBe(false);
  });
});

describe('withoutTail', () => {
  it('takes off the run a text ends in, and nothing else', () => {
    expect(withoutTail('12.500', '0')).toBe('12.5');
    expect(withoutTail('example.com..', '.')).toBe('example.com');
    expect(withoutTail('a.b', '.')).toBe('a.b');
    expect(withoutTail('...', '.')).toBe('');
    expect(withoutTail('', '.')).toBe('');
  });
});

describe('withoutBlanksAtLineEnds', () => {
  it('takes spaces and tabs off before a line break, and keeps every other', () => {
    expect(withoutBlanksAtLineEnds('a \t\n  b  c \n\n \n d ')).toBe('a\n  b  c\n\n\n d ');
    expect(withoutBlanksAtLineEnds('')).toBe('');
    expect(withoutBlanksAtLineEnds('\n')).toBe('\n');
  });
});
