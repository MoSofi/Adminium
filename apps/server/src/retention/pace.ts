// SPDX-License-Identifier: MIT
/**
 * THE PACE OF THE NIGHTLY DELETION: a server goes on answering while rows go.
 *
 * On SQLite the database runs inside this process, so while a statement runs
 * nobody is answered; on the others a long transaction holds rows a shop may
 * want. So rows go a portion at a time, each a short transaction. How many a
 * portion takes is found by the clock, not written down: a row costs what the
 * tables that point at it cost to read, which differs a thousandfold. After
 * each portion comes a real pause, in which whoever waited is answered.
 *
 * A NIGHT ENDS. A first night with years of rows due stops after
 * {@link NIGHT_MS}, and the next night goes on where it stopped. Each class has
 * its share of what is left of the night, so one that is slow never keeps the
 * others from their turn; and where it does two things, neither keeps the other
 * from its half.
 */

/** How long one night deletes, over every class of every app. */
export const NIGHT_MS = 60 * 60_000;
/** How long a portion should take. */
export const PORTION_MS = 100;
/** A portion starts small, and takes at most so many rows. */
const FIRST = 10;
export const MOST = 500;
const PAUSE_MIN_MS = 5;
const PAUSE_MAX_MS = 100;

export interface Pace {
  /** Whether this class's share of the night is over. */
  late(): boolean;
  /** Lets everybody else have a turn, for about as long as the work before it took. */
  rest(tookMs: number): Promise<void>;
}

export function paceUntil(end: number, clock: () => number = Date.now): Pace {
  return {
    late: () => clock() >= end,
    rest: (tookMs) => new Promise((resolve) => setTimeout(resolve, Math.min(PAUSE_MAX_MS, Math.max(PAUSE_MIN_MS, tookMs)))),
  };
}

/** The end of a class's share of the night, with `left` classes still to come, itself among them. */
export const shareOf = (now: number, end: number, left: number): number => now + Math.max(0, end - now) / Math.max(1, left);

/** How many rows of one table the next portion takes. */
export interface Portion {
  size(): number;
  took(rows: number, ms: number): void;
}

export function portionOf(): Portion {
  let size = FIRST;
  return {
    size: () => size,
    took: (rows, ms) => {
      // By what a row cost just now, never more than twice as many as before.
      const fits = Math.floor((rows * PORTION_MS) / Math.max(1, ms));
      size = Math.max(1, Math.min(MOST, size * 2, Math.max(1, fits)));
    },
  };
}
