// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Denmark (Ferieloven): a starting point, to check with your adviser.
 *
 * Concurrent holiday: the policy's days a year (25 when it names none, never
 * below 25: `floors.ts`) × the share, earned month by month over the holiday
 * year, 1 September to 31 August, and usable as they are earned. A holiday
 * year's days can be taken to the 31 December after it ends, sixteen months
 * in all, so an autumn day can come from two holiday years: the older goes
 * first. The year is rounded once (25 × months / 12), never 2.08 × 12 = 24.96.
 *
 * Nothing carries without a reason: moving the fifth week on needs a written
 * agreement, and a holiday hindrance such as sickness moves up to four weeks.
 * Both are a reason HR records (`DENMARK_LIMITS`).
 */
import type { LeavePreset } from './entitlement.js';
import { earningYearLots } from './earning-year.js';
import { statutoryFloorOf } from './floors.js';

/** The days a year when a policy names none: the Holiday Act's 25. */
export const DENMARK_DEFAULT_DAYS = 25;

/** What this preset does not do, for the setup screen and the adviser. */
export const DENMARK_LIMITS: readonly string[] = [
  'Does not carry the fifth week by itself: moving it to the next holiday period needs a written agreement by 31 December. Record it as a reason to carry, for no more than the days above 20.',
  'Does not carry days a holiday hindrance (sickness, parental leave) kept someone from taking. Record a reason to carry them, up to four weeks.',
  'Holds no holiday pay: what goes to the Labour Market Holiday Fund, or is paid out for the fifth week, is not worked out.',
  'Earns in every month employed, and shares a part month by calendar days. It does not tell holiday with pay from holiday allowance.',
  'Counts days an agreement adds (feriefridage) with the holiday, on the same rules. An agreement\'s own rules for them are not modelled.',
];

/** The preset with a policy's own days a year; a figure below the floor counts as the floor, and none as the default, marked for HR to confirm. */
export const denmarkWith = (confirmed?: number | null): LeavePreset => {
  const days = confirmed === undefined || confirmed === null ? DENMARK_DEFAULT_DAYS : Math.max(confirmed, statutoryFloorOf('denmark')!.days);
  return {
    key: 'denmark',
    defaults: confirmed === undefined || confirmed === null ? [{ field: 'days_per_year', value: DENMARK_DEFAULT_DAYS, isDefault: true, legalFigure: false, confirmBy: 'hr' }] : [],
    minNoticeDays: 90,
    graceDays: 14,
    carry: null,
    holdLimitMonths: null,
    holidaysWithin: () => false,
    lotsFor: (person, year) => earningYearLots({ startMonth: 9, days, roundTo: 'unit', label: 'Denmark' }, person, year),
    limits: DENMARK_LIMITS,
  };
};

/** On the default figure. */
export const denmark: LeavePreset = denmarkWith(null);
