// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The desk's clock carries its own copy of the wall-clock sums, so an app can
 * vendor it with no server code. The copy must agree with the server's chat
 * hours on every instant, across both daylight-saving moves of the year.
 */
import { deskCore } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import { instantOfWall } from '../src/chat/hours.js';

const ZONES = ['Europe/Berlin', 'America/New_York', 'Africa/Cairo', 'Australia/Lord_Howe', 'Asia/Kolkata', 'UTC'];

describe("the desk clock's copy of the wall-clock sums", () => {
  it.each(ZONES)('agrees with the chat hours in %s, every half hour of 2026', (zone) => {
    const apart: string[] = [];
    for (let day = 0; day < 365; day += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + day));
      for (let half = 0; half < 48; half += 1) {
        const wall = { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), hour: Math.floor(half / 2), minute: (half % 2) * 30 };
        if (deskCore.instantOfWall(wall, zone) !== instantOfWall(wall, zone)) apart.push(JSON.stringify(wall));
      }
    }
    expect(apart).toEqual([]);
  });
});
