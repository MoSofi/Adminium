// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's one period and its "Compare with", as its address carries them.
 *
 * The period is the figures' own grammar (the server reads it, on the venue's clock): `today`, `7d`, `30d`,
 * `month` (the 1st to today), `last-month`, or a custom `YYYY-MM-DD..YYYY-MM-DD` of at most 400 days, none to come.
 * The dates the menu prints beside each choice are worked out here, in the business's time zone, only to be read:
 * what a figure counts is always the server's.
 *
 * Pure: no React, no i18n. Read only by the place's lazy chunks: the route leaves the address to the place.
 */

/** The periods the menu names; a custom range is the sixth choice. */
export const NAMED_PERIODS = ['today', '7d', '30d', 'month', 'last-month'] as const;
export type NamedPeriod = (typeof NAMED_PERIODS)[number];

export type Compare = 'prior' | 'year' | 'none';

export const DEFAULT_PERIOD: NamedPeriod = '7d';
export const DEFAULT_COMPARE: Compare = 'prior';

/** The longest custom range the figures read a day at a time. */
export const CUSTOM_DAYS_MAX = 400;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const RANGE_RE = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/;
const DAY_MS = 86_400_000;

/** A span of whole days, both ends in, as `YYYY-MM-DD`. */
export interface DaySpan {
  from: string;
  to: string;
}

/** A day as a UTC midnight, the one clock this module counts days on. */
function dayMs(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDays(day: string, n: number): string {
  return dayOf(dayMs(day) + n * DAY_MS);
}

/** Whether a `YYYY-MM-DD` is a real day (not 2026-02-30). */
export function isDay(value: string): boolean {
  return DAY_RE.test(value) && dayOf(dayMs(value)) === value;
}

/** How many days a span holds, both ends in. */
export function spanDays(span: DaySpan): number {
  return Math.round((dayMs(span.to) - dayMs(span.from)) / DAY_MS) + 1;
}

/** A custom range's two days, when the value is one. */
export function customRangeOf(period: string): DaySpan | null {
  const match = RANGE_RE.exec(period);
  if (match === null) return null;
  const [, from = '', to = ''] = match;
  return isDay(from) && isDay(to) ? { from, to } : null;
}

/** Why a custom range cannot be read, or null when it can. */
export function customRangeProblem(span: DaySpan, today: string): 'order' | 'future' | 'long' | null {
  if (dayMs(span.to) < dayMs(span.from)) return 'order';
  if (dayMs(span.to) > dayMs(today)) return 'future';
  if (spanDays(span) > CUSTOM_DAYS_MAX) return 'long';
  return null;
}

/** The address's period, or the default; an unreadable one never reaches the figures. */
export function parsePeriod(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_PERIOD;
  if ((NAMED_PERIODS as readonly string[]).includes(value)) return value;
  const range = customRangeOf(value);
  return range !== null && dayMs(range.to) >= dayMs(range.from) && spanDays(range) <= CUSTOM_DAYS_MAX ? value : DEFAULT_PERIOD;
}

export function parseCompare(value: unknown): Compare {
  return value === 'year' || value === 'none' ? value : DEFAULT_COMPARE;
}

/** Today in a time zone, as `YYYY-MM-DD`; an unknown zone reads as UTC. */
export function todayIn(zone: string, now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
    const part = (type: string) => parts.find((one) => one.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  } catch {
    return dayOf(now.getTime());
  }
}

function firstOfMonth(day: string, back = 0): string {
  const at = new Date(dayMs(day));
  return dayOf(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - back, 1));
}

/** The days a period covers, ending today (or the custom range); null for a value the grammar does not hold. */
export function spanOf(period: string, today: string): DaySpan | null {
  switch (period) {
    case 'today':
      return { from: today, to: today };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case 'month':
      return { from: firstOfMonth(today), to: today };
    case 'last-month':
      return { from: firstOfMonth(today, 1), to: addDays(firstOfMonth(today), -1) };
    default:
      return customRangeOf(period);
  }
}

/** The same day a year back; the 29th of February is the 28th. */
function yearBack(day: string): string {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y - 1, m, 0)).getUTCDate();
  return dayOf(Date.UTC(y - 1, m - 1, Math.min(d, last)));
}

/**
 * What the figures are held against, as the server works it out: the span just before (this month to date against
 * the same days of the month before, last month against the whole month before it), or the same span a year back.
 */
export function compareSpanOf(period: string, compare: Compare, today: string): DaySpan | null {
  const span = spanOf(period, today);
  if (span === null || compare === 'none') return null;
  if (compare === 'year') return { from: yearBack(span.from), to: yearBack(span.to) };
  if (period === 'month') {
    const before = firstOfMonth(today, 1);
    const lastOfBefore = addDays(firstOfMonth(today), -1);
    const to = addDays(before, spanDays(span) - 1);
    return { from: before, to: dayMs(to) > dayMs(lastOfBefore) ? lastOfBefore : to };
  }
  if (period === 'last-month') return { from: firstOfMonth(today, 2), to: addDays(firstOfMonth(today, 1), -1) };
  const days = spanDays(span);
  return { from: addDays(span.from, -days), to: addDays(span.from, -1) };
}

/**
 * A span as the menu prints it, in the reader's language: "10 Dec", "4–10 Dec", "11 Nov–10 Dec", and the year only
 * when it is not this one ("4–10 Dec 2025"). A whole calendar month reads as its name ("November").
 */
export function spanLabel(span: DaySpan, locale: string, today: string): string {
  const year = span.from.slice(0, 4) !== today.slice(0, 4) || span.to.slice(0, 4) !== today.slice(0, 4);
  const from = new Date(dayMs(span.from));
  const to = new Date(dayMs(span.to));
  const wholeMonth = span.from.endsWith('-01') && dayOf(dayMs(span.to) + DAY_MS).endsWith('-01') && span.from.slice(0, 7) === span.to.slice(0, 7);
  try {
    if (wholeMonth) return new Intl.DateTimeFormat(locale, { month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(from);
    const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
    // The comp's ranges sit tight against their dash ("4–10 Dec"), as the menu's narrow column needs.
    return span.from === span.to ? format.format(from) : format.formatRange(from, to).replace(/\s+–\s+/gu, '–');
  } catch {
    return span.from === span.to ? span.from : `${span.from}–${span.to}`;
  }
}
