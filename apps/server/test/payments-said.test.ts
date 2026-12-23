// SPDX-License-Identifier: MIT
/** A payment service's words in the log: the sentence, its days and its amounts, without what says who or opens anything. */
import { describe, expect, it } from 'vitest';

import { saidForLog } from '../src/payments/said.js';

describe('a payment service’s words, for the log', () => {
  it.each([
    'A payment can be refunded from 7 days after it was charged. Try again from 2026-12-31.',
    'Refund of 1234.50 EUR refused at 2026-12-31T10:15:00Z, retry after 2027-01-02 08:00.',
    "The bank can't take it: the mandate isn't active, and it won't be.",
    'Insufficient permissions for internationalization.',
  ])('keeps %s', (text) => {
    expect(saidForLog(text)).toBe(text);
  });

  it.each([
    ["No customer 'Mia Berg' found", 'No customer […] found'],
    ["No customer 'Mia O’Hara' found, or \"Noor\"", 'No customer […] found, or […]'],
    ['Write to mia.berg+gym@example.co.uk now', 'Write to […] now'],
    ['Account DE89 3704 0044 0532 0130 00 is closed', 'Account […] is closed'],
    ['Account DE89370400440532013000 is closed', 'Account […] is closed'],
    ['Account 12345678, sort code 20-00-00', 'Account […], sort code 20-00-00'],
    ['Call +49 170 123 45 67', 'Call […]'],
    ['Invalid API Key provided: sk_live_51Habc**********wxyz9', 'Invalid API Key provided: […]'],
    ['access_token live_Zk3hT9aPq7LmN2xW8vR4 was revoked on 2026-12-31', 'access_token […] was revoked on 2026-12-31'],
    ['See https://pay.example.test/x?customer=mia', 'See […]'],
    ['Reference 2026-12-31123456789', 'Reference […]'],
  ])('hides what says who: %s', (text, out) => {
    expect(saidForLog(text)).toBe(out);
  });

  it('is one line, and not a long one', () => {
    expect(saidForLog('  one\n two\t three ')).toBe('one two three');
    expect(saidForLog('word '.repeat(200)).length).toBe(301);
  });
});
