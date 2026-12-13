// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wall time in a zone, and the real instant it names. The desk counts real
 * instants, so a day the clocks change is 23 or 25 hours long, as it is on the
 * wall: never the 1,440 minutes of a day on paper.
 *
 * The same reading as a chat's hours (`apps/server/src/chat/hours.ts`), which a
 * server test holds this to: a wall time the clocks skip is read by the offset
 * before the jump, so it lands the gap later, as calendars read it.
 */

export interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/** A zone this runtime knows, else UTC. */
export function knownZone(zone: string | null | undefined): string {
  if (zone === null || zone === undefined || zone === '') return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone }).format(0);
    return zone;
  } catch {
    return 'UTC';
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(zone: string): Intl.DateTimeFormat {
  let found = formatters.get(zone);
  if (found === undefined) {
    found = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    formatters.set(zone, found);
  }
  return found;
}

/** The wall clock in `zone` at an instant. */
export function wallAt(at: number, zone: string): Wall & { second: number } {
  const parts = Object.fromEntries(formatterFor(zone).formatToParts(at).map((part) => [part.type, part.value]));
  return { year: Number(parts['year']), month: Number(parts['month']), day: Number(parts['day']), hour: Number(parts['hour']) % 24, minute: Number(parts['minute']), second: Number(parts['second']) };
}

/** How far `zone` is ahead of UTC at an instant, in ms. */
function offsetAt(at: number, zone: string): number {
  const wall = wallAt(at, zone);
  return Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second) - Math.floor(at / 1000) * 1000;
}

/** The instant a wall time in `zone` names. */
export function instantOfWall(wall: Wall, zone: string): number {
  const naive = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
  // Two rounds settle any zone: the offset at a first guess, then at the answer it gives.
  const first = naive - offsetAt(naive, zone);
  return naive - offsetAt(first, zone);
}

const MS_PER_DAY = 86_400_000;

/** A calendar day as a count of days since 1970-01-01, for arithmetic. */
export const dayNumberOf = (year: number, month: number, day: number): number => Date.UTC(year, month - 1, day) / MS_PER_DAY;

/** The calendar day a day number names. */
export function dateOfDayNumber(value: number): { year: number; month: number; day: number } {
  const date = new Date(value * MS_PER_DAY);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** `yyyy-mm-dd` of a day number. */
export function dayTextOf(value: number): string {
  const { year, month, day } = dateOfDayNumber(value);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The day number of the wall day in `zone` at an instant. */
export function dayNumberAt(at: number, zone: string): number {
  const wall = wallAt(at, zone);
  return dayNumberOf(wall.year, wall.month, wall.day);
}
