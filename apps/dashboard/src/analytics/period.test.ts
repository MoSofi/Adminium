// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The place's period and "Compare with": what the address may carry, and the days the menu prints beside each choice.
 */
import { describe, expect, it } from 'vitest';

import { compareSpanOf, customRangeProblem, parseCompare, parsePeriod, spanLabel, spanOf, todayIn } from './period.js';
import { tabOf, validateAnalyticsSearch } from './search.js';

const TODAY = '2026-12-10';

describe('the period an address may carry', () => {
  it('keeps the five named periods and a readable custom range', () => {
    for (const one of ['today', '7d', '30d', 'month', 'last-month', '2026-11-01..2026-11-30']) expect(parsePeriod(one)).toBe(one);
  });

  it('falls back to 7 days for anything else', () => {
    for (const one of [undefined, 3, 'week', '2026-02-30..2026-03-01', '2026-12-10..2026-12-01', '2024-01-01..2026-01-01']) expect(parsePeriod(one)).toBe('7d');
  });

  it('compares with the period before unless the address says otherwise', () => {
    expect(parseCompare('year')).toBe('year');
    expect(parseCompare('none')).toBe('none');
    expect(parseCompare('nonsense')).toBe('prior');
  });

  it('leaves the defaults out of the address and drops what it cannot read', () => {
    expect(validateAnalyticsSearch({ tab: 'overview', period: '7d', compare: 'prior' })).toEqual({});
    expect(validateAnalyticsSearch({ tab: 'boards', period: '30d', compare: 'year', board: 'weekly-sales', connection: 'conn_1' })).toEqual({ tab: 'boards', period: '30d', compare: 'year', board: 'weekly-sales', connection: 'conn_1' });
    expect(validateAnalyticsSearch({ tab: 'elsewhere', board: '../x', connection: 'a b' })).toEqual({});
    // A board's History opens over it; without a board there is none to open.
    expect(validateAnalyticsSearch({ tab: 'boards', board: 'weekly-sales', history: '1' })).toEqual({ tab: 'boards', board: 'weekly-sales', history: '1' });
    expect(validateAnalyticsSearch({ tab: 'boards', history: '1' })).toEqual({ tab: 'boards' });
    expect(tabOf({})).toBe('overview');
  });
});

describe('the days each choice covers', () => {
  it('ends every named period today, and last month is the whole month before', () => {
    expect(spanOf('today', TODAY)).toEqual({ from: TODAY, to: TODAY });
    expect(spanOf('7d', TODAY)).toEqual({ from: '2026-12-04', to: TODAY });
    expect(spanOf('30d', TODAY)).toEqual({ from: '2026-11-11', to: TODAY });
    expect(spanOf('month', TODAY)).toEqual({ from: '2026-12-01', to: TODAY });
    expect(spanOf('last-month', TODAY)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('holds a period against the days just before it, or the same days a year back', () => {
    expect(compareSpanOf('7d', 'prior', TODAY)).toEqual({ from: '2026-11-27', to: '2026-12-03' });
    expect(compareSpanOf('7d', 'year', TODAY)).toEqual({ from: '2025-12-04', to: '2025-12-10' });
    expect(compareSpanOf('month', 'prior', TODAY)).toEqual({ from: '2026-11-01', to: '2026-11-10' });
    expect(compareSpanOf('last-month', 'prior', TODAY)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(compareSpanOf('7d', 'none', TODAY)).toBeNull();
  });

  it('reads the 31st of a month after a shorter one as its last day', () => {
    expect(compareSpanOf('month', 'prior', '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(compareSpanOf('today', 'year', '2028-02-29')).toEqual({ from: '2027-02-28', to: '2027-02-28' });
  });

  it('prints the days as the menu does', () => {
    expect(spanLabel({ from: TODAY, to: TODAY }, 'en-GB', TODAY)).toBe('10 Dec');
    expect(spanLabel({ from: '2026-12-04', to: TODAY }, 'en-GB', TODAY)).toBe('4–10 Dec');
    expect(spanLabel({ from: '2026-11-11', to: TODAY }, 'en-GB', TODAY)).toBe('11 Nov–10 Dec');
    expect(spanLabel({ from: '2026-11-01', to: '2026-11-30' }, 'en-GB', TODAY)).toBe('November');
    expect(spanLabel({ from: '2025-12-04', to: '2025-12-10' }, 'en-GB', TODAY)).toBe('4–10 Dec 2025');
  });

  it('refuses a custom range that runs backwards, reaches past today or is too long', () => {
    expect(customRangeProblem({ from: '2026-12-05', to: '2026-12-01' }, TODAY)).toBe('order');
    expect(customRangeProblem({ from: '2026-12-01', to: '2026-12-11' }, TODAY)).toBe('future');
    expect(customRangeProblem({ from: '2025-01-01', to: TODAY }, TODAY)).toBe('long');
    expect(customRangeProblem({ from: '2026-01-01', to: TODAY }, TODAY)).toBeNull();
  });

  it('reads today in the business’s zone', () => {
    const lateInLondon = new Date('2026-12-10T23:30:00Z');
    expect(todayIn('Europe/London', lateInLondon)).toBe('2026-12-10');
    expect(todayIn('Asia/Tokyo', lateInLondon)).toBe('2026-12-11');
    expect(todayIn('Not/AZone', lateInLondon)).toBe('2026-12-10');
  });
});
