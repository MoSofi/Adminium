// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A balance is whole thousandths of a day, or whole minutes on an hours
 * policy, so a sum is exact on all three databases. Every division here says
 * which way it rounds.
 */

/** One day, in thousandths. */
export const UNITS_PER_DAY = 1000;
/** Half a day, in thousandths. */
export const HALF_DAY = 500;

/** What a policy counts in. */
export type LeaveBasis = 'days' | 'minutes';

const remainder = (a: number, b: number): number => ((a % b) + b) % b;

/** `a ÷ b`, rounded down. `b` is positive. */
export const floorDiv = (a: number, b: number): number => (a - remainder(a, b)) / b;

/** `a ÷ b`, rounded up. `b` is positive. */
export const ceilDiv = (a: number, b: number): number => -floorDiv(-a, b);

/** A day split into its morning and afternoon: the two always add up to the day, and the morning takes an odd unit. */
export function halves(whole: number): { am: number; pm: number } {
  const am = ceilDiv(whole, 2);
  return { am, pm: whole - am };
}
