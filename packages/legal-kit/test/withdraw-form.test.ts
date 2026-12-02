// SPDX-License-Identifier: MIT
/**
 * THE WITHDRAWAL FORM'S RULES. A name holds no digits; the order number at
 * most 8 and the "which items" box at most 6, so neither can carry a phone
 * number into a receipt sent to any address; none takes a web or e-mail
 * address; "which items" is needed only when some items are cancelled.
 */
import { describe, expect, it } from 'vitest';

import { checkWithdrawal, fieldProblem, WITHDRAW_FIELDS } from '../src/index.js';

describe('the withdrawal form', () => {
  it('caps the digits a receipt may quote', () => {
    expect(WITHDRAW_FIELDS.order_ref.digits).toBe(8);
    expect(WITHDRAW_FIELDS.which.digits).toBe(6);
    expect(fieldProblem('order_ref', 'BR-12345678', true)).toBeNull();
    expect(fieldProblem('order_ref', '0151 23456789', true)).toBe('digits');
    expect(fieldProblem('which', 'the 2 mugs and 1 plate', false)).toBeNull();
    expect(fieldProblem('which', 'call me on 0151 2345', false)).toBe('digits');
    expect(fieldProblem('name', 'Ada 2', true)).toBe('digits');
  });

  it('refuses addresses and the characters a link is made of', () => {
    expect(fieldProblem('which', 'see www.example.com', false)).toBe('plain');
    expect(fieldProblem('which', 'https://x', false)).toBe('plain');
    expect(fieldProblem('name', 'Ada <b>', true)).toBe('plain');
    expect(fieldProblem('name', 'ada@example.com', true)).toBe('plain');
    expect(fieldProblem('name', 'Zoë O’Neill-Dupont', true)).toBeNull();
    expect(fieldProblem('name', '王小明', true)).toBeNull();
    expect(fieldProblem('name', 'محمد، أحمد', true)).toBeNull();
  });

  it('holds each field to its length and the address to an address', () => {
    expect(fieldProblem('name', 'a'.repeat(81), true)).toBe('too-long');
    expect(fieldProblem('email', 'ada@example.com', true)).toBeNull();
    expect(fieldProblem('email', 'ada@example', true)).toBe('email');
    expect(fieldProblem('email', 'not an address', true)).toBe('email');
  });

  it('asks for which items only when some are cancelled', () => {
    const base = { name: 'Ada Lovelace', order_ref: 'BR-2291', email: 'ada@example.com' };
    expect(checkWithdrawal({ ...base, scope: 'all' })).toEqual({});
    expect(checkWithdrawal({ ...base, scope: 'some' })).toEqual({ which: 'missing' });
    expect(checkWithdrawal({ ...base, scope: 'some', which: 'The walnut coaster' })).toEqual({});
    expect(checkWithdrawal({})).toEqual({ name: 'missing', order_ref: 'missing', email: 'missing' });
  });
});
