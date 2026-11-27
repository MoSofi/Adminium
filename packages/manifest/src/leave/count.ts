// SPDX-License-Identifier: AGPL-3.0-only
/**
 * How many days a request takes: the days of THAT PERSON'S pattern AT THAT
 * DATE, minus their location's holidays, per half day. A year nobody has
 * confirmed for the location is refused, because its holidays are not known.
 */
import { addDays, daysFrom, dayNumber, weekdayOf, yearOf, type CivilDay, type Weekday } from './civil.js';
import { floorDiv, halves, UNITS_PER_DAY, type LeaveBasis } from './units.js';

export type DayPart = 'am' | 'pm';
/** How the first or last day of a request is taken. */
export type PartChoice = 'full' | DayPart;

/** A work pattern: per week of its cycle, the minutes of each weekday worked. */
export interface WorkPattern {
  weeks: readonly Readonly<Partial<Record<Weekday, number>>>[];
  /** A day in the cycle's first week. Needed only when the pattern alternates. */
  anchor?: CivilDay | undefined;
}

/** Which pattern a person works from a day, to a day (empty: still). */
export interface WorkTerm {
  from: CivilDay;
  to: CivilDay | null;
  pattern: string;
}

export interface CountFacts {
  terms: readonly WorkTerm[];
  patterns: Readonly<Record<string, WorkPattern>>;
  /** The location's days off. */
  holidays: Readonly<Record<CivilDay, { kind: 'holiday' | 'company'; name: string }>>;
  /** The years someone has confirmed for the location. */
  confirmedYears: ReadonlySet<number>;
  basis?: LeaveBasis | undefined;
}

export type SkipReason = 'weekend' | 'not-working' | 'not-employed' | 'holiday' | 'company';

export interface CountedDay {
  day: CivilDay;
  parts: { part: DayPart; units: number }[];
  units: number;
}

export interface DayCount {
  units: number;
  days: CountedDay[];
  skipped: { day: CivilDay; why: SkipReason; name?: string }[];
  /** A year of the request nobody has confirmed: nothing is counted. */
  unconfirmed?: number;
}

/** The term in force on a day, if the person works here then. */
export function termOn<T extends WorkTerm>(terms: readonly T[], day: CivilDay): T | undefined {
  let found: T | undefined;
  for (const term of terms) if (term.from <= day && (term.to === null || day <= term.to)) found = term;
  return found;
}

const mondayOf = (day: CivilDay): number => {
  const index = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(weekdayOf(day));
  return dayNumber(addDays(day, -index));
};

/** The minutes a pattern works on a day; 0 when it does not. */
export function patternMinutes(pattern: WorkPattern, day: CivilDay): number {
  const size = pattern.weeks.length;
  if (size === 0) return 0;
  const weeks = size === 1 || pattern.anchor === undefined ? 0 : floorDiv(mondayOf(day) - mondayOf(pattern.anchor), 7);
  const index = ((weeks % size) + size) % size;
  return pattern.weeks[index]?.[weekdayOf(day)] ?? 0;
}

/** Whether the person works this day: on their pattern, and not on one of the location's days off. */
export function isWorkingDay(facts: Pick<CountFacts, 'terms' | 'patterns' | 'holidays'>, day: CivilDay): boolean {
  const term = termOn(facts.terms, day);
  const pattern = term === undefined ? undefined : facts.patterns[term.pattern];
  return pattern !== undefined && patternMinutes(pattern, day) > 0 && facts.holidays[day] === undefined;
}

/** Which halves of a day a request takes. */
export function partsFor(day: CivilDay, from: CivilDay, to: CivilDay, first: PartChoice, last: PartChoice): DayPart[] {
  let parts: DayPart[] = ['am', 'pm'];
  if (day === from) {
    if (first === 'pm') parts = ['pm'];
    else if (first === 'am' && from === to) parts = ['am'];
  }
  if (day === to) {
    if (last === 'am') parts = parts.filter((part) => part === 'am');
    else if (last === 'pm' && from === to) parts = parts.filter((part) => part === 'pm');
  }
  return parts;
}

/**
 * The public holidays that come out of a person's allowance in a year, per
 * half day: on a day they work, under a term whose rule says so, and not after
 * they leave. A company day is nobody's leave. Null: the year is not confirmed,
 * so nothing is known about it and nothing should change.
 */
export function holidaysWithin(facts: CountFacts, year: number, within: (term: WorkTerm) => boolean, lastDay: CivilDay | null = null): { day: CivilDay; part: DayPart; units: number }[] | null {
  if (!facts.confirmedYears.has(year)) return null;
  const basis = facts.basis ?? 'days';
  const out: { day: CivilDay; part: DayPart; units: number }[] = [];
  for (const day of Object.keys(facts.holidays).sort()) {
    if (yearOf(day) !== year || facts.holidays[day]?.kind !== 'holiday' || (lastDay !== null && day > lastDay)) continue;
    const term = termOn(facts.terms, day);
    const pattern = term === undefined ? undefined : facts.patterns[term.pattern];
    const minutes = pattern === undefined ? 0 : patternMinutes(pattern, day);
    if (term === undefined || minutes <= 0 || !within(term)) continue;
    const split = halves(basis === 'minutes' ? minutes : UNITS_PER_DAY);
    out.push({ day, part: 'am', units: split.am }, { day, part: 'pm', units: split.pm });
  }
  return out;
}

/**
 * What one half of a day counts now, on what is true today: 0 on a day the
 * person does not work, or one their location is closed. A recount compares
 * this with what a booked day was counted as.
 */
export function partUnits(facts: Pick<CountFacts, 'terms' | 'patterns' | 'holidays' | 'basis'>, day: CivilDay, part: DayPart): number {
  const term = termOn(facts.terms, day);
  const pattern = term === undefined ? undefined : facts.patterns[term.pattern];
  const minutes = pattern === undefined ? 0 : patternMinutes(pattern, day);
  if (minutes <= 0 || facts.holidays[day] !== undefined) return 0;
  return halves((facts.basis ?? 'days') === 'minutes' ? minutes : UNITS_PER_DAY)[part];
}

/** The days a request takes, and why each other day of it is not one. */
export function countDays(facts: CountFacts, from: CivilDay, to: CivilDay, first: PartChoice = 'full', last: PartChoice = 'full'): DayCount {
  const out: DayCount = { units: 0, days: [], skipped: [] };
  if (from > to) return out;
  for (let year = yearOf(from); year <= yearOf(to); year += 1) {
    if (!facts.confirmedYears.has(year)) return { units: 0, days: [], skipped: [], unconfirmed: year };
  }
  const basis = facts.basis ?? 'days';
  for (const day of daysFrom(from, to)) {
    const term = termOn(facts.terms, day);
    if (term === undefined) {
      out.skipped.push({ day, why: 'not-employed' });
      continue;
    }
    const pattern = facts.patterns[term.pattern];
    const minutes = pattern === undefined ? 0 : patternMinutes(pattern, day);
    if (minutes <= 0) {
      const weekday = weekdayOf(day);
      out.skipped.push({ day, why: weekday === 'sat' || weekday === 'sun' ? 'weekend' : 'not-working' });
      continue;
    }
    const holiday = facts.holidays[day];
    if (holiday !== undefined) {
      out.skipped.push({ day, why: holiday.kind, name: holiday.name });
      continue;
    }
    const taken = partsFor(day, from, to, first, last);
    if (taken.length === 0) continue;
    const split = halves(basis === 'minutes' ? minutes : UNITS_PER_DAY);
    const parts = taken.map((part) => ({ part, units: split[part] }));
    const units = parts.reduce((sum, one) => sum + one.units, 0);
    out.units += units;
    out.days.push({ day, parts, units });
  }
  return out;
}
