// SPDX-License-Identifier: MIT
/**
 * A chat closed on public holidays, and the app it sends chats to: the hours
 * shut on a holiday and open on the next working day; the settings read the
 * holiday set and the app only as the words they may be; the holidays read
 * from Holiday calendars' table (a country, or one of its regions), and the
 * sets it holds, each with its next day.
 */
import BetterSqlite3 from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';
import { describe, expect, it } from 'vitest';

import { closedDaysOf, holidaySetName, holidaySetOf, holidaySetsOf } from '../src/chat/holidays.js';
import { hoursAt, type WeeklyHours } from '../src/chat/hours.js';
import { readChatSettings } from '../src/chat/settings.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import type { ResolvedTable } from '../src/crud/identifiers.js';

const WEEKDAYS: WeeklyHours = { mon: [['09:00', '17:30']], tue: [['09:00', '17:30']], wed: [['09:00', '17:30']], thu: [['09:00', '17:30']], fri: [['09:00', '17:30']] };
const at = (iso: string) => Date.parse(iso);

describe('a chat closed on public holidays', () => {
  it('is closed all day on a holiday, and opens on the next working day', () => {
    const zone = 'Europe/London';
    // Friday 25 December 2026, Christmas: closed; Monday 28 December is a holiday too (Boxing Day, moved).
    const closedDays = new Set(['2026-12-25', '2026-12-28']);
    const christmas = hoursAt({ hours: WEEKDAYS, closedUntil: null, timeZone: zone, closedDays }, at('2026-12-25T10:00:00Z'));
    expect(christmas.open).toBe(false);
    expect(christmas.nextOpen).toMatchObject({ date: '2026-12-29', time: '09:00' });
    // The evening before: it opens after both holidays, never on them.
    expect(hoursAt({ hours: WEEKDAYS, closedUntil: null, timeZone: zone, closedDays }, at('2026-12-24T18:00:00Z')).nextOpen).toMatchObject({ date: '2026-12-29' });
    // Without the holidays: open as on any Friday.
    expect(hoursAt({ hours: WEEKDAYS, closedUntil: null, timeZone: zone }, at('2026-12-25T10:00:00Z')).open).toBe(true);
  });

  it('the settings read the holiday set and the app only as the words they may be', () => {
    expect(readChatSettings(null)).toMatchObject({ takesApp: null, holidays: null });
    expect(readChatSettings({ takes_app: 'support-desk', holidays: 'GB/england-and-wales' })).toMatchObject({ takesApp: 'support-desk', holidays: 'GB/england-and-wales' });
    expect(readChatSettings({ takes_app: 'US', holidays: 'US' })).toMatchObject({ takesApp: null, holidays: 'US' });
    expect(readChatSettings({ takes_app: 'Support Desk', holidays: 'gb' })).toMatchObject({ takesApp: null, holidays: null });
    expect(readChatSettings({ takes_app: 'a'.repeat(81), holidays: `GB/${'a'.repeat(200)}` })).toMatchObject({ takesApp: null, holidays: null });
    // A settings table made before these columns: off, and no app chosen.
    expect(readChatSettings({ theme: 'dark' })).toMatchObject({ takesApp: null, holidays: null });
  });

  it('reads "Show as open only while someone is available" as off unless it is set', () => {
    expect(readChatSettings(null).needsSomeone).toBe(false);
    // A settings table made before the column, and each engine's way of saying yes and no.
    expect(readChatSettings({ theme: 'dark' }).needsSomeone).toBe(false);
    for (const on of [true, 1, '1', 'true', 't']) expect(readChatSettings({ needs_someone: on }).needsSomeone, String(on)).toBe(true);
    for (const off of [false, 0, '0', null, 'yes']) expect(readChatSettings({ needs_someone: off }).needsSomeone, String(off)).toBe(false);
  });

  it('a set is a country, or a country and one of its regions', () => {
    expect(holidaySetOf('GB/scotland')).toEqual({ country: 'GB', region: 'scotland' });
    expect(holidaySetOf('US')).toEqual({ country: 'US', region: null });
    expect(holidaySetName('GB', 'scotland')).toBe('GB/scotland');
    expect(holidaySetName('US', null)).toBe('US');
  });

  it('reads the days of one set near now, and every set with its next day', async () => {
    const raw = new BetterSqlite3(':memory:');
    raw.exec('CREATE TABLE holidays (id INTEGER PRIMARY KEY, country TEXT NOT NULL, region TEXT, day TEXT NOT NULL, name TEXT NOT NULL)');
    const add = raw.prepare('INSERT INTO holidays (country, region, day, name) VALUES (?, ?, ?, ?)');
    add.run('GB', 'england-and-wales', '2026-12-25', 'Christmas Day');
    add.run('GB', 'england-and-wales', '2026-12-28', 'Boxing Day');
    add.run('GB', 'scotland', '2027-01-04', '2nd January');
    add.run('GB', 'scotland', '2026-12-25', 'Christmas Day');
    add.run('US', null, '2026-12-25', 'Christmas Day');
    add.run('US', null, '2027-07-05', 'Independence Day');
    add.run('US', null, '2025-12-25', 'Christmas Day');
    const db = new Kysely<SourceDatabase>({ dialect: new SqliteDialect({ database: raw }) });
    const table = { id: 'holidays', name: 'holidays', columns: new Map([['country', {}], ['region', {}], ['day', {}], ['name', {}]]) } as unknown as ResolvedTable;
    const now = at('2026-12-20T12:00:00Z');
    expect([...(await closedDaysOf(db, table, 'GB/england-and-wales', now))].sort()).toEqual(['2026-12-25', '2026-12-28']);
    expect([...(await closedDaysOf(db, table, 'US', now))]).toEqual(['2026-12-25']);
    expect([...(await closedDaysOf(db, table, null, now))]).toEqual([]);
    expect([...(await closedDaysOf(db, null, 'US', now))]).toEqual([]);
    expect(await holidaySetsOf(db, table, now)).toEqual([
      { set: 'GB/england-and-wales', country: 'GB', region: 'england-and-wales', next: { day: '2026-12-25', name: 'Christmas Day' } },
      { set: 'GB/scotland', country: 'GB', region: 'scotland', next: { day: '2026-12-25', name: 'Christmas Day' } },
      { set: 'US', country: 'US', region: null, next: { day: '2026-12-25', name: 'Christmas Day' } },
    ]);
    expect(await holidaySetsOf(db, null, now)).toEqual([]);
    await db.destroy();
  });
});
