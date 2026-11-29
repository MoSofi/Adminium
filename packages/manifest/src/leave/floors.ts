// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The fewest days a year a country's law allows, against which a policy's own
 * figure (`days_per_year`, a full-time year of five working days) is held. A
 * preset takes the policy's figure as the contractual allowance and never
 * goes below this; a lower figure is refused with the reason below.
 *
 *  - England and Wales: 5.6 weeks, 28 days on five days a week, bank holidays
 *    included (a part-timer's share of it pro rata). The preset gives full
 *    timers the 8 bank holidays on top of the rest, so the default 33 is
 *    "25 days plus bank holidays".
 *  - Germany (BUrlG section 3): 24 working days on a six-day week, which is
 *    20 on five; public holidays are never counted. The default 28 is 20
 *    statutory and 8 extra.
 *  - France (Code du travail, L3141-3): 2.5 working days a month counted
 *    Monday to Saturday, at most 30 a year, which is 25 on five days.
 *  - Denmark (the Holiday Act, Ferieloven): 2.08 days for each month
 *    employed, 25 a holiday year.
 *  - Czechia (the Labour Code, section 212): at least 4 weeks a year, 20
 *    days on five days; 5 weeks for public employers.
 *
 * The United States has no federal minimum.
 */

export interface StatutoryFloor {
  /** The fewest days a year on five days a week. */
  days: number;
  /** Why a lower figure is refused, in plain words. */
  reason: string;
}

const FLOORS: Readonly<Record<string, StatutoryFloor>> = {
  'england-wales': {
    days: 28,
    reason: 'England and Wales give at least 5.6 weeks a year: 28 days on five days a week, bank holidays included. Count the bank holidays in the figure (25 days plus bank holidays is 33).',
  },
  germany: {
    days: 20,
    reason: 'Germany gives at least 24 working days a year on a six-day week (BUrlG), which is 20 on five days a week. Public holidays are not counted in the figure.',
  },
  france: {
    days: 25,
    reason: 'France gives 30 working days a year counted Monday to Saturday (2.5 a month, Code du travail), which is 25 on five days a week. Count the figure on five days a week.',
  },
  denmark: {
    days: 25,
    reason: 'Denmark gives 25 days of holiday a year, 2.08 for each month employed (the Holiday Act). Days an agreement adds on top count in the figure.',
  },
  czechia: {
    days: 20,
    reason: 'Czechia gives at least 4 weeks of leave a year (the Labour Code), which is 20 days on five days a week. Public employers give 5 weeks, 25 days.',
  },
};

/** The floor of a preset, or null when its country has none. */
export const statutoryFloorOf = (preset: string | null): StatutoryFloor | null => (preset === null ? null : (FLOORS[preset] ?? null));

/** Why a policy's days a year are below its country's floor, or null when they are not (or no figure is given). */
export function belowStatutoryFloor(preset: string | null, daysPerYear: number | null): string | null {
  const floor = statutoryFloorOf(preset);
  if (floor === null || daysPerYear === null) return null;
  return daysPerYear < floor.days ? floor.reason : null;
}
