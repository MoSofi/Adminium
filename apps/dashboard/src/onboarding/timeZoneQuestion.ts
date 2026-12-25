// SPDX-License-Identifier: MIT
/**
 * Whether the setup checklist asks which time the customers read.
 *
 * A new connection takes the server's own time zone, and in a container that
 * is UTC: mails then name a time the pages, drawn in the reader's zone, do
 * not. So while nobody has set the zone and its clock is not this browser's,
 * the checklist asks. The browser's zone is a suggestion somebody saves, never
 * a value taken by itself.
 */
import type { OnboardingState } from './api.js';

export interface TimeZoneQuestion {
  /** The zone the server's clock keeps. */
  server: string;
  /** This browser's zone. */
  mine: string;
  /** Every database the answer is saved on. */
  connectionIds: string[];
}

export function browserTimeZone(): string | null {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** Two names for one clock (`Etc/UTC` and `UTC`, `Asia/Calcutta` and `Asia/Kolkata`) tell the same time all year. */
export function sameClock(a: string, b: string, year = new Date().getUTCFullYear()): boolean {
  if (a === b) return true;
  try {
    const [one, other] = [a, b].map((timeZone) => new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'short', timeStyle: 'short' }));
    return Array.from({ length: 12 }, (_, month) => new Date(Date.UTC(year, month, 15, 12))).every((at) => one!.format(at) === other!.format(at));
  } catch {
    // A zone this browser does not know: another clock, as far as it can tell.
    return false;
  }
}

export function timeZoneQuestion(state: OnboardingState, mine: string | null = browserTimeZone()): TimeZoneQuestion | null {
  if (mine === null) return null;
  const open = (state.guessedTimeZones ?? []).filter((guess) => !sameClock(guess.timeZone, mine));
  const first = open[0];
  return first === undefined ? null : { server: first.timeZone, mine, connectionIds: open.map((guess) => guess.connectionId) };
}
