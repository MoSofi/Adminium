// SPDX-License-Identifier: AGPL-3.0-only
/** "Keep me signed in" (LA13): the limits a school's settings lower, and the rough name of a device. */
import { describe, expect, it } from 'vitest';

import { deviceLabel, rememberLimits } from '../src/public-api/remember.js';

const DAY = 24 * 60 * 60_000;
const remember = { days: 30, idleDays: 7, setting: { days: { table: 's', column: 'days' }, idleDays: { table: 's', column: 'idle' } } };

describe('the limits a device is held to', () => {
  const read = (values: Record<string, unknown>) => async (_table: string, column: string) => values[column];

  it('is the manifest\'s when the school says nothing', async () => {
    expect(await rememberLimits(remember, read({}))).toEqual({ maxMs: 30 * DAY, idleMs: 7 * DAY });
    expect(await rememberLimits({ days: 10, idleDays: 3 }, read({ days: 1 }))).toEqual({ maxMs: 10 * DAY, idleMs: 3 * DAY });
  });

  it('is lowered by whole days in the settings row, and never raised', async () => {
    expect(await rememberLimits(remember, read({ days: 14, idle: 2 }))).toEqual({ maxMs: 14 * DAY, idleMs: 2 * DAY });
    expect(await rememberLimits(remember, read({ days: '5', idle: '1' }))).toEqual({ maxMs: 5 * DAY, idleMs: DAY });
    for (const odd of [90, 31, 0, -1, 2.5, 'two', null, true]) {
      expect(await rememberLimits(remember, read({ days: odd, idle: odd }))).toEqual({ maxMs: 30 * DAY, idleMs: 7 * DAY });
    }
  });

  it('never lets idle outlast the days', async () => {
    expect(await rememberLimits(remember, read({ days: 3 }))).toEqual({ maxMs: 3 * DAY, idleMs: 3 * DAY });
  });

  it('reads a failed read as the manifest\'s', async () => {
    expect(await rememberLimits(remember, async () => Promise.reject(new Error('down')))).toEqual({ maxMs: 30 * DAY, idleMs: 7 * DAY });
  });
});

describe('the rough name of a device', () => {
  it('names the browser and the system, and nothing finer', () => {
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0')).toBe('Firefox on Windows');
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1')).toBe('Safari on iPhone');
    expect(deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0')).toBe('Edge on Mac');
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36')).toBe('Chrome on Android');
    expect(deviceLabel('curl/8.0')).toBeNull();
    expect(deviceLabel(undefined)).toBeNull();
  });
});
