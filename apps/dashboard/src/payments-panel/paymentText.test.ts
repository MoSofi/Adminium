// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { formatMoney } from './paymentText.js';

describe('an amount as the reader reads it', () => {
  it('in its own currency, with the decimals the server sent', () => {
    expect(formatMoney('1189.00', 'USD', 'en-US')).toBe('$1,189.00');
    expect(formatMoney('12000', 'JPY', 'en-US')).toBe('¥12,000');
  });

  it('as the number alone where no currency is known: never one that is guessed', () => {
    expect(formatMoney('1189.00', '', 'en-US')).toBe('1,189.00');
  });
});
