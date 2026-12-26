// SPDX-License-Identifier: MIT
/**
 * How long "What stays" says a thing is kept. A notification's clock starts
 * when it is read, and an unread one is never swept, so a plain "Kept for 90
 * days" would be untrue for it.
 */
import { describe, expect, it } from 'vitest';

import type { StaysItem } from './privacyApi.js';
import { elsewhereWords, heldStayWords, staysWords } from './privacyWords.js';

const notifications: StaysItem = { kind: 'notifications', reason: 'kept-a-while', count: 3, keptDays: 90, forever: false };

describe('how long a stay is kept', () => {
  it('says a notification is kept until it is read, then for the set days', () => {
    expect(staysWords(notifications)).toEqual({
      line: '3 notifications to staff.',
      kept: 'Kept until read, then for 90 days.',
    });
    expect(staysWords({ ...notifications, keptDays: 1 }).kept).toBe('Kept until read, then for 1 day.');
  });

  it('keeps the plain wording for a store whose clock does not wait to be read', () => {
    expect(staysWords({ kind: 'exports', reason: 'kept-a-while', count: null, keptDays: 30, forever: false }).kept).toBe('Kept for 30 days.');
  });

  it('names the law that keeps an app\'s rows', () => {
    const rows = (reason: StaysItem['reason']) => staysWords({ kind: 'app-rows', reason, count: 2, label: 'Shifts', keptDays: null, forever: false } as StaysItem).line;
    expect(rows('working-time')).toBe('2 rows in Shifts, because working-time law needs them.');
    expect(rows('tax')).toBe('2 rows in Shifts, because tax law needs them.');
  });
});

describe('what may be theirs elsewhere', () => {
  const at = (kind: 'other-address' | 'other-number', label: string, count: number): StaysItem => ({ kind, reason: 'not-proved', count, keptDays: null, forever: false, source: 'copy', label, app: 'cafe' });

  it('is one sentence for the address, and one for the number', () => {
    const all = [at('other-address', 'Cards', 1), at('other-number', 'Bookings', 2), at('other-address', 'Passes', 3), notifications];
    expect(elsewhereWords(all, 'other-address')).toBe('Under the address their letters go to: 1 in Cards — cafe, 3 in Passes — cafe. They never signed in with it, so it isn’t taken. Search for that address too.');
    expect(elsewhereWords(all, 'other-number')).toBe('With a number of theirs and no address: 2 in Bookings — cafe. It may be somebody else, so it isn’t taken. Search for that number too.');
    expect(elsewhereWords([notifications], 'other-number')).toBeNull();
  });
});

describe('several lists with a balance left', () => {
  const held = (label: string, count: number): StaysItem => ({ kind: 'held-values', reason: 'live-balance', count, keptDays: null, forever: false, label });

  it('are one sentence', () => {
    expect(heldStayWords([held('Cards', 2), notifications, held('Points', 1)])).toEqual({
      line: 'Packs, cards or credits still with a balance, so the holder can use them: 2 in Cards, 1 in Points.',
      kept: 'Their name and address go once each is used up or expires.',
    });
  });

  it('leave a single one worded as itself', () => {
    expect(heldStayWords([held('Cards', 2), notifications])).toBeNull();
    expect(staysWords(held('Cards', 2)).line).toBe('2 packs, gift cards or credits in Cards still with a balance, so the holder can use it.');
  });
});
