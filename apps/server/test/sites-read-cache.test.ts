// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the site door keeps (`sites/read-cache.ts`): an answer for its time,
 * dropped at once by a write to its table (and only its table), and no more
 * answers than the ceiling, the oldest let go first.
 */
import { describe, expect, it } from 'vitest';

import { createSiteReadCache, SITE_READ_MS, SITE_READS_KEPT } from '../src/sites/read-cache.js';

describe('what the site door keeps', () => {
  it('answers for its time, then reads again', () => {
    let now = 0;
    const cache = createSiteReadCache({ now: () => now });
    cache.keep('q', 'c1', 't1', { rows: [1] });
    expect(cache.get('q', 'c1', 't1')).toEqual({ rows: [1] });
    now = SITE_READ_MS - 1;
    expect(cache.get('q', 'c1', 't1')).toEqual({ rows: [1] });
    now = SITE_READ_MS;
    expect(cache.get('q', 'c1', 't1')).toBeUndefined();
  });

  it('drops what it kept of a table written, and nothing of another', () => {
    const cache = createSiteReadCache();
    cache.keep('a', 'c1', 't1', 'A');
    cache.keep('b', 'c1', 't2', 'B');
    cache.keep('c', 'c2', 't1', 'C');
    cache.forget('c1', 't1');
    expect(cache.get('a', 'c1', 't1')).toBeUndefined();
    expect(cache.get('b', 'c1', 't2')).toBe('B');
    expect(cache.get('c', 'c2', 't1')).toBe('C');
    // Kept again after the write, it answers.
    cache.keep('a', 'c1', 't1', 'A2');
    expect(cache.get('a', 'c1', 't1')).toBe('A2');
    // A question asked of another table never reads this one's answer.
    expect(cache.get('a', 'c1', 't2')).toBeUndefined();
  });

  it('keeps no more than its ceiling, the oldest let go first', () => {
    const cache = createSiteReadCache();
    for (let i = 0; i <= SITE_READS_KEPT; i += 1) cache.keep(`q${String(i)}`, 'c', 't', i);
    expect(cache.get('q0', 'c', 't')).toBeUndefined();
    expect(cache.get('q1', 'c', 't')).toBe(1);
    expect(cache.get(`q${String(SITE_READS_KEPT)}`, 'c', 't')).toBe(SITE_READS_KEPT);
  });
});
