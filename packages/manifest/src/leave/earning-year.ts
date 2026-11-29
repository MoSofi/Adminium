// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An earning year that does not start on 1 January (France's 1 June,
 * Denmark's 1 September), posted the way the engine posts every year: by
 * calendar year. A calendar year holds two pieces of two earning years. Its
 * first months end the earning year begun the year before; its last months
 * begin the next one. Both pieces of one earning year expire on the same
 * 31 December, the one after that earning year ends, so the year-end close of
 * that calendar year closes the whole earning year, and a day in the autumn
 * can be spent from either year's days, the older first.
 *
 * An earning year is rounded ONCE, over the whole of it: its first piece is
 * rounded up on its own, and its second is the whole less the first, so the
 * two always add up to the year's figure. Both are earned month by month.
 */
import { addDays, daysBetween, daysInMonth, earlierDay, isFirstOfMonth, isLastOfMonth, laterDay, yearEnd, type CivilDay } from './civil.js';
import type { EntitlementPerson, LotPlan } from './entitlement.js';
import { ceilDiv, UNITS_PER_DAY } from './units.js';

export interface EarningYearRule {
  /** The month the earning year starts in: 6 for June, 9 for September. */
  startMonth: number;
  /** The days a year at full time. */
  days: number;
  /** `day`: the year's figure is rounded up to a whole day; `unit`: to a thousandth. */
  roundTo: 'day' | 'unit';
  /** The country, for the lot's rule text. */
  label: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
const pad = (value: number): string => String(value).padStart(2, '0');
const monthStart = (year: number, month: number): CivilDay => `${String(year)}-${pad(month)}-01`;

/** The earning year that starts in this calendar year. */
export function earningYear(startMonth: number, year: number): { from: CivilDay; to: CivilDay } {
  return { from: monthStart(year, startMonth), to: addDays(monthStart(year + 1, startMonth), -1) };
}

/** The person's terms between two days, cut to when they work here. */
function termsBetween(person: EntitlementPerson, from: CivilDay, to: CivilDay): { from: CivilDay; to: CivilDay; share: number }[] {
  const first = laterDay(person.started, from);
  const last = person.lastDay === undefined || person.lastDay === null ? to : earlierDay(person.lastDay, to);
  const out: { from: CivilDay; to: CivilDay; share: number }[] = [];
  for (const term of person.terms) {
    const start = laterDay(term.from, first);
    const end = term.to === null ? last : earlierDay(term.to, last);
    if (start <= end) out.push({ from: start, to: end, share: term.share });
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : 1));
}

/** The whole calendar months between two days, both counted, across a year's end too. */
function monthsCovered(from: CivilDay, to: CivilDay): number {
  let count = 0;
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  while (monthStart(year, month) <= to) {
    const end = `${String(year)}-${pad(month)}-${pad(daysInMonth(year, month))}`;
    if (from <= monthStart(year, month) && end <= to) count += 1;
    year += month === 12 ? 1 : 0;
    month = month === 12 ? 1 : month + 1;
  }
  return count;
}

/**
 * What an earning year gives up to a day, as an exact fraction: whole months
 * when every term runs from a month's first to a month's last, else calendar
 * days, as the calendar-year presets share a year.
 */
function earnedUpTo(rule: EarningYearRule, person: EntitlementPerson, window: { from: CivilDay; to: CivilDay }, cut: CivilDay): { units: number; over: number } {
  const parts = termsBetween(person, window.from, window.to);
  const onMonths = parts.every((part) => isFirstOfMonth(part.from) && isLastOfMonth(part.to));
  const over = onMonths ? 12 : daysBetween(window.from, window.to) + 1;
  let units = 0;
  for (const part of parts) {
    if (part.from > cut) continue;
    const to = earlierDay(part.to, cut);
    units += rule.days * part.share * (onMonths ? monthsCovered(part.from, to) : daysBetween(part.from, to) + 1);
  }
  return { units, over };
}

/** The whole earning year's figure, rounded once. */
function yearFigure(rule: EarningYearRule, person: EntitlementPerson, window: { from: CivilDay; to: CivilDay }): number {
  const { units, over } = earnedUpTo(rule, person, window, window.to);
  const exact = ceilDiv(units, over);
  return rule.roundTo === 'day' ? ceilDiv(exact, UNITS_PER_DAY) * UNITS_PER_DAY : exact;
}

/** The earning year's first piece, to 31 December: the whole year's figure when nothing is earned after it. */
function firstPiece(rule: EarningYearRule, person: EntitlementPerson, window: { from: CivilDay; to: CivilDay }): number {
  const end = yearEnd(Number(window.from.slice(0, 4)));
  const after = termsBetween(person, addDays(end, 1), window.to);
  if (after.length === 0) return yearFigure(rule, person, window);
  const { units, over } = earnedUpTo(rule, person, window, end);
  return ceilDiv(units, over);
}

const nameOf = (window: { from: CivilDay; to: CivilDay }): string => `${MONTHS[Number(window.from.slice(5, 7)) - 1]!} ${window.from.slice(0, 4)} to ${MONTHS[Number(window.to.slice(5, 7)) - 1]!} ${window.to.slice(0, 4)}`;

function lotOf(rule: EarningYearRule, person: EntitlementPerson, window: { from: CivilDay; to: CivilDay }, piece: { from: CivilDay; to: CivilDay }, amount: number): LotPlan[] {
  const parts = termsBetween(person, piece.from, piece.to);
  if (parts.length === 0 || amount <= 0) return [];
  const from = parts[0]!.from;
  const to = parts.at(-1)!.to;
  return [
    {
      kind: 'grant',
      tier: null,
      usableFrom: from,
      expiresOn: yearEnd(Number(window.to.slice(0, 4))),
      amount,
      rule: `${rule.label} ${nameOf(window)}: ${String(rule.days)} days a year, earned monthly`,
      earn: { every: 'month', from, to },
    },
  ];
}

/** A calendar year's lots: the end of the earning year begun last year, then the start of this year's. */
export function earningYearLots(rule: EarningYearRule, person: EntitlementPerson, year: number): LotPlan[] {
  const ending = earningYear(rule.startMonth, year - 1);
  const starting = earningYear(rule.startMonth, year);
  return [
    ...lotOf(rule, person, ending, { from: `${String(year)}-01-01`, to: ending.to }, yearFigure(rule, person, ending) - firstPiece(rule, person, ending)),
    ...lotOf(rule, person, starting, { from: starting.from, to: yearEnd(year) }, firstPiece(rule, person, starting)),
  ];
}
