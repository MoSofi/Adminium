// SPDX-License-Identifier: MIT
/**
 * QUIET HOURS: a stretch of the day in which nobody is told anything, on the
 * business's own clock, over midnight too (22:00 to 07:00). The end belongs to
 * the day again: at 07:00 people are told. Read alike by the messages an app
 * sends (`outbox/producers.ts`) and by the waiting list, which books nobody it
 * could not tell in time (`book/list.ts`). Pure, but for the settings read.
 */
import type { Quiet } from '@adminium/manifest';

import { venueClock, wallTimeToInstant } from './venue-time.js';

/** From one minute of the day to another; null: no quiet hours. */
export interface QuietHours {
  from: number;
  to: number;
}

const minuteOf = (value: unknown): number | null => {
  const found = /^([01]\d|2[0-3]):([0-5]\d)/.exec(typeof value === 'string' ? value.trim() : '');
  return found === null ? null : Number(found[1]) * 60 + Number(found[2]);
};

/** The two times read, from the word or the settings row; none while either is empty, unreadable, or both are one time. */
export async function quietHours(quiet: Quiet | undefined, setting: (source: { table: string; column: string }) => Promise<unknown>): Promise<QuietHours | null> {
  if (quiet === undefined) return null;
  const read = async (side: Quiet['from']): Promise<number | null> => minuteOf(typeof side === 'string' ? side : await setting(side));
  const [from, to] = [await read(quiet.from), await read(quiet.to)];
  return from === null || to === null || from === to ? null : { from, to };
}

const nextDay = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const at = (day: string, minute: number, zone: string): number => {
  const wall = `${day} ${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  return (wallTimeToInstant(wall, zone) ?? new Date(`${wall.replace(' ', 'T')}:00Z`)).getTime();
};

/** The quiet stretch a moment falls in, by its two ends; null: people may be told then. */
export function quietAt(moment: number, quiet: QuietHours | null, zone: string): { from: number; to: number } | null {
  if (quiet === null) return null;
  const { day, minute } = venueClock(new Date(moment), zone);
  const over = quiet.from > quiet.to;
  if (!over) return minute >= quiet.from && minute < quiet.to ? { from: at(day, quiet.from, zone), to: at(day, quiet.to, zone) } : null;
  if (minute >= quiet.from) return { from: at(day, quiet.from, zone), to: at(nextDay(day, 1), quiet.to, zone) };
  return minute < quiet.to ? { from: at(nextDay(day, -1), quiet.from, zone), to: at(day, quiet.to, zone) } : null;
}

/** When somebody may be told of something that happened at a moment: then, or once the quiet hours are over. */
export const toldAt = (moment: number, quiet: QuietHours | null, zone: string): number => quietAt(moment, quiet, zone)?.to ?? moment;
