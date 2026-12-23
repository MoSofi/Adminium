// SPDX-License-Identifier: MIT
/** The nightly deletion's pace: portions by the clock, a real pause after each, and a night shared among the classes. */
import { describe, expect, it } from 'vitest';

import { MOST, paceUntil, portionOf, PORTION_MS, shareOf } from '../src/retention/pace.js';
import { lawPeriodOf, periodInForce, shorterThan } from '../src/retention/period.js';

describe('a portion', () => {
  it('starts small, at most doubles, and never takes more than the most', () => {
    const portion = portionOf();
    const first = portion.size();
    expect(first).toBeLessThanOrEqual(20);
    portion.took(first, 1);
    expect(portion.size()).toBe(first * 2);
    for (let n = 0; n < 20; n += 1) portion.took(portion.size(), 1);
    expect(portion.size()).toBe(MOST);
  });

  it('shrinks to what fits the time, down to one row', () => {
    const portion = portionOf();
    for (let n = 0; n < 20; n += 1) portion.took(portion.size(), 1);
    portion.took(500, PORTION_MS * 10);
    expect(portion.size()).toBe(50);
    portion.took(50, PORTION_MS * 200);
    expect(portion.size()).toBe(1);
  });
});

describe('a night', () => {
  it('lets a waiting timer have its turn in every pause, and pauses longer after longer work', async () => {
    const pace = paceUntil(Date.now() + 1_000);
    let turns = 0;
    const timer = setInterval(() => (turns += 1), 1);
    for (let n = 0; n < 5; n += 1) await pace.rest(0);
    clearInterval(timer);
    expect(turns).toBeGreaterThanOrEqual(3);
    const started = performance.now();
    await pace.rest(40);
    expect(performance.now() - started).toBeGreaterThan(30);
    const long = performance.now();
    await pace.rest(60_000);
    expect(performance.now() - long).toBeLessThan(1_000);
  });

  it('is late once its share is over, and shares what is left', () => {
    let now = 0;
    const pace = paceUntil(shareOf(0, 900, 3), () => now);
    now = 299;
    expect(pace.late()).toBe(false);
    now = 300;
    expect(pace.late()).toBe(true);
    // The first was quick: the two others have more.
    expect(shareOf(100, 900, 2)).toBe(500);
    expect(shareOf(1_000, 900, 2)).toBe(1_000);
  });
});

describe('the period in force', () => {
  const entry = (law?: string) => ({ keep: { n: 24, unit: 'months', from: ['on_day'] }, ...(law === undefined ? {} : { law }) }) as never;

  it('is the owner\'s, the app\'s where there is none, and never shorter than the law\'s', () => {
    expect(periodInForce(entry(), { n: 1, unit: 'days' })).toEqual({ n: 1, unit: 'days' });
    expect(periodInForce(entry(), null)).toEqual({ n: 24, unit: 'months' });
    expect(periodInForce(entry('tax'), { n: 700, unit: 'days' })).toEqual({ n: 24, unit: 'months' });
    expect(periodInForce(entry('tax'), { n: 2, unit: 'years' })).toEqual({ n: 2, unit: 'years' });
    expect(periodInForce(entry('tax'), { n: 3, unit: 'years' })).toEqual({ n: 3, unit: 'years' });
    expect([lawPeriodOf(entry()), lawPeriodOf(entry('tax'))]).toEqual([null, { n: 24, unit: 'months' }]);
    expect([shorterThan({ n: 23, unit: 'months' }, { n: 2, unit: 'years' }), shorterThan({ n: 24, unit: 'months' }, { n: 2, unit: 'years' })]).toEqual([true, false]);
  });
});
