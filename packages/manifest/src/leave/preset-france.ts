// SPDX-License-Identifier: AGPL-3.0-only
/**
 * France (congés payés): a starting point, to check with your adviser.
 *
 * Counted in working days of a five-day week (jours ouvrés), the unit every
 * preset's `days_per_year` is in: the law's 30 days counted Monday to
 * Saturday (jours ouvrables) are 25 on five days. Counting 30 on a five-day
 * pattern would give six weeks instead of five.
 *
 * The policy's days a year (25 when it names none, never below 25:
 * `floors.ts`) × the share, earned month by month over the reference year,
 * 1 June to 31 May, and that year's figure rounded up to a whole day. Days can
 * be taken as they are earned. A reference year's days are kept to the
 * 31 December after it ends, and what is left then carries to 31 May, so the
 * days earned to 31 May 2027 can be taken to 31 May 2028.
 *
 * Not modelled (`FRANCE_LIMITS`): the extra days for taking leave outside
 * 1 May to 31 October, earning at 2 days a month while sick, other absences
 * that do not count as work, a taking period the firm sets differently, and
 * the 15 months a person back from sickness has from their notice.
 */
import type { LeavePreset } from './entitlement.js';
import { earningYearLots } from './earning-year.js';
import { statutoryFloorOf } from './floors.js';

/** The days a year when a policy names none: the law's five weeks. */
export const FRANCE_DEFAULT_DAYS = 25;

/** What this preset does not do, for the setup screen and the adviser. */
export const FRANCE_LIMITS: readonly string[] = [
  'Counts in working days of a five-day week (jours ouvrés): 25 a year, not 30 counted Monday to Saturday.',
  'Does not add the one or two extra days for taking part of the main leave outside 1 May to 31 October (fractionnement). Add them by hand.',
  'Earns the full rate in every month employed: it does not lower what is earned while sick (2 days a month counted Monday to Saturday) or on other absences that do not count as work.',
  'Keeps a reference year\'s days to the 31 December after it ends and carries what is left to 31 May. A firm that sets another taking period must check its dates.',
  'Does not count the 15 months a person back from sickness has to take their days from the notice they get on return. Record a reason to carry them.',
];

/** The preset with a policy's own days a year; a figure below the floor counts as the floor, and none as the default, marked for HR to confirm. */
export const franceWith = (confirmed?: number | null): LeavePreset => {
  const days = confirmed === undefined || confirmed === null ? FRANCE_DEFAULT_DAYS : Math.max(confirmed, statutoryFloorOf('france')!.days);
  return {
    key: 'france',
    defaults: confirmed === undefined || confirmed === null ? [{ field: 'days_per_year', value: FRANCE_DEFAULT_DAYS, isDefault: true, legalFigure: false, confirmBy: 'hr' }] : [],
    minNoticeDays: 90,
    graceDays: 14,
    carry: { units: null, until: '05-31' },
    holdLimitMonths: null,
    holidaysWithin: () => false,
    lotsFor: (person, year) => earningYearLots({ startMonth: 6, days, roundTo: 'day', label: 'France' }, person, year),
    limits: FRANCE_LIMITS,
  };
};

/** On the default figure. */
export const france: LeavePreset = franceWith(null);
