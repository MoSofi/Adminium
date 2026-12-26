// SPDX-License-Identifier: MIT
/** Times and values as a shared tablet says them: on the clock of its place, in the tablet's language. */
import type { PinValue } from './api.js';

export interface Say {
  language: string;
  zone: string;
  /** The moment it is now, by the server's clock. */
  now: number;
}

const tagOf = (say: Say): string => `${say.language}-u-nu-latn`;

/** "09:21", everywhere with 24 hours: a wall clock says it so. */
export const clock = (say: Say, at: number): string => new Intl.DateTimeFormat(tagOf(say), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: say.zone }).format(at);

const dayKey = (at: number, zone: string): string => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(at);

/** "Monday" within a week of today, else "9 June". */
export function dayWord(say: Say, at: number, zone = say.zone): string {
  const days = Math.abs(Date.parse(dayKey(at, zone)) - Date.parse(dayKey(say.now, say.zone))) / 86_400_000;
  return new Intl.DateTimeFormat(tagOf(say), days < 7 ? { weekday: 'long', timeZone: zone } : { day: 'numeric', month: 'long', timeZone: zone }).format(at);
}

export const longDay = (say: Say): string => new Intl.DateTimeFormat(tagOf(say), { weekday: 'long', day: 'numeric', month: 'long', timeZone: say.zone }).format(say.now);

const isToday = (say: Say, at: number): boolean => dayKey(at, say.zone) === dayKey(say.now, say.zone);

/** A moment: its time today, with its day on any other. */
export const moment = (say: Say, at: number): string => (isToday(say, at) ? clock(say, at) : `${dayWord(say, at)} ${clock(say, at)}`);

/** "09:30–15:30", with its day when that is not today. */
export const span = (say: Say, from: number, to: number): string => `${isToday(say, from) || from < say.now ? '' : `${dayWord(say, from)} `}${clock(say, from)}–${clock(say, to)}`;

export function valueText(say: Say, value: PinValue, words: { yes: string; no: string }): string {
  switch (value.kind) {
    case 'text':
      return value.value;
    case 'minutes':
      return `${String(Math.trunc(value.value / 60))}:${String(Math.abs(value.value % 60)).padStart(2, '0')}`;
    case 'number':
      return new Intl.NumberFormat(tagOf(say), { maximumFractionDigits: 6 }).format(Number(value.value));
    case 'money':
      return new Intl.NumberFormat(tagOf(say), { style: 'currency', currency: value.currency }).format(Number(value.value));
    case 'yesNo':
      return value.value ? words.yes : words.no;
    case 'day':
      return dayWord(say, Date.parse(`${value.value}T00:00:00Z`), 'UTC');
    case 'time':
      return value.value.slice(0, 5);
    default:
      return moment(say, Date.parse(value.value));
  }
}
