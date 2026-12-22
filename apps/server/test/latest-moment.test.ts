// SPDX-License-Identifier: MIT
/** The latest of several moments a move waits for (`requires.time`, `latest`), where the first filled in would be the wrong one. */
import { describe, expect, it } from 'vitest';

import { momentOf, type MomentContext } from '../src/crud/moments.js';

const over = (row: Record<string, unknown>) =>
  ({ table: { columns: new Map(['promised', 'cancel_until', 'starts_at'].map((name) => [name, { logicalType: 'timestamptz' }])) }, row, linked: new Map(), zone: 'Europe/Berlin', settings: async () => undefined, db: undefined }) as unknown as MomentContext;
const [MON, TUE, WED] = ['2026-10-05T10:00:00.000Z', '2026-10-06T10:00:00.000Z', '2026-10-07T10:00:00.000Z'];
const told = async (row: Record<string, unknown>, latest?: true) =>
  (await momentOf({ column: 'promised', or: [{ column: 'cancel_until' }], ...(latest === undefined ? {} : { latest }) }, over(row)))?.toISOString() ?? null;

describe('the latest of several moments', () => {
  it('is the later one whichever comes first, and the one there is', async () => {
    expect(await told({ promised: MON, cancel_until: WED }, true)).toBe(WED);
    expect(await told({ promised: TUE, cancel_until: MON }, true)).toBe(TUE);
    expect(await told({ promised: null, cancel_until: MON }, true)).toBe(MON);
    expect(await told({ promised: TUE, cancel_until: null }, true)).toBe(TUE);
    expect(await told({ promised: null, cancel_until: null }, true)).toBeNull();
  });
  it('without the word, the first that is filled in stands as before', async () => {
    expect(await told({ promised: MON, cancel_until: WED })).toBe(MON);
  });
});
