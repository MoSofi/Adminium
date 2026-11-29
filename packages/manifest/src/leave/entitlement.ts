// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a person is granted for a year, as the lots a policy would post. Each
 * lot is rounded ONCE: rounding per month is how 2.08 × 12 becomes 24.96.
 *
 * A year with a change of terms gives each term its share. When every term
 * runs from the first of a month to the last of one, the share is whole
 * months; otherwise it is calendar days, so a change in mid-month never loses
 * that month to both sides.
 */
import { addDays, addMonths, daysBetween, daysInYear, earlierDay, fullMonths, isFirstOfMonth, isLastOfMonth, laterDay, yearEnd, yearStart, type CivilDay } from './civil.js';
import { ceilDiv, floorDiv } from './units.js';

/** A share of full time, in thousandths (600 is three days of five). */
export interface EntitlementTerm {
  from: CivilDay;
  to: CivilDay | null;
  share: number;
}

export interface EntitlementPerson {
  started: CivilDay;
  lastDay?: CivilDay | null | undefined;
  terms: readonly EntitlementTerm[];
}

/** A lot earned as the year goes: one lot, rounded once, usable a period at a time. */
export interface EarnRule {
  every: 'month';
  from: CivilDay;
  to: CivilDay;
}

export interface LotPlan {
  kind: 'grant';
  tier: 'statutory' | 'extra' | null;
  usableFrom: CivilDay;
  expiresOn: CivilDay | null;
  amount: number;
  rule: string;
  earn?: EarnRule;
  /** The location's public holidays on this person's days come out of this lot. */
  holidaysWithin?: true;
}

/** One term's part of a year, and the fraction of the year it is. */
export interface TermPart {
  from: CivilDay;
  to: CivilDay;
  share: number;
  numerator: number;
  denominator: number;
}

/** The person's terms inside a year, cut to when they work here. */
export function termsInYear(person: EntitlementPerson, year: number): { from: CivilDay; to: CivilDay; share: number }[] {
  const first = laterDay(person.started, yearStart(year));
  const last = person.lastDay === undefined || person.lastDay === null ? yearEnd(year) : earlierDay(person.lastDay, yearEnd(year));
  const out: { from: CivilDay; to: CivilDay; share: number }[] = [];
  for (const term of person.terms) {
    const from = laterDay(term.from, first);
    const to = term.to === null ? last : earlierDay(term.to, last);
    if (from <= to) out.push({ from, to, share: term.share });
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : 1));
}

/** Each term's fraction of the year: whole months when the terms fall on month ends, else calendar days. */
export function termFractions(parts: readonly { from: CivilDay; to: CivilDay; share: number }[], year: number): TermPart[] {
  const onMonths = parts.every((part) => isFirstOfMonth(part.from) && isLastOfMonth(part.to));
  return parts.map((part) => (onMonths ? { ...part, numerator: fullMonths(part.from, part.to), denominator: 12 } : { ...part, numerator: daysBetween(part.from, part.to) + 1, denominator: daysInYear(year) }));
}

const periodsOf = (earn: EarnRule): number => {
  for (let count = 1; count <= 1200; count += 1) if (addDays(addMonths(earn.from, count), -1) >= earn.to) return count;
  return 1200;
};

/**
 * How much of a lot is earned by the end of a day: a share for each whole
 * period gone, rounded down, and the last period is exactly the whole lot. A
 * lot with no rule is earned in full.
 */
export function earnedBy(lot: { amount: number; earn?: EarnRule | null | undefined }, day: CivilDay): number {
  const earn = lot.earn;
  if (earn === undefined || earn === null) return lot.amount;
  if (day < earn.from) return 0;
  if (day >= earn.to) return lot.amount;
  const periods = periodsOf(earn);
  let gone = 0;
  while (gone < periods && addDays(addMonths(earn.from, gone + 1), -1) <= day) gone += 1;
  return gone >= periods ? lot.amount : floorDiv(lot.amount * gone, periods);
}

/**
 * A figure a preset starts with that no law sets. The setup screen shows it as
 * a default for HR to confirm, never as a legal figure.
 */
export interface PresetDefault {
  field: string;
  value: number;
  isDefault: true;
  legalFigure: false;
  confirmBy: 'hr';
}

/** What a country's starting rules say beyond the lots. */
export interface LeavePreset {
  key: string;
  /** The figures still at their default, for the setup screen. */
  defaults: readonly PresetDefault[];
  /** How many days ahead a notice must go for days to lapse. */
  minNoticeDays: number;
  /** How long after a notice is sent it counts as read, when nobody saw it. */
  graceDays: number;
  /** What carries over without a reason, and to which month and day of the next year. */
  carry: { units: number | null; until: string } | null;
  /** How many months after the leave year a held lot goes to HR's list. Check with your adviser. */
  holdLimitMonths: number | null;
  /** Whether public holidays on this share of full time come out of the allowance. */
  holidaysWithin: (share: number) => boolean;
  lotsFor: (person: EntitlementPerson, year: number) => LotPlan[];
  /** What the preset does not model, in plain words, for the setup screen and the adviser. */
  limits?: readonly string[];
}

export const totalOf = (lots: readonly LotPlan[]): number => lots.reduce((sum, lot) => sum + lot.amount, 0);

/** A proportion of a figure, rounded up once. */
export const shareOf = (base: number, part: Pick<TermPart, 'numerator' | 'denominator'>): number => (part.numerator === part.denominator ? base : ceilDiv(base * part.numerator, part.denominator));
