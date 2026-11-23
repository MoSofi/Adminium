// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `leaveState`: THE ONE READ of a person's balance. Home, "Why is my balance
 * this?", the dry-run, the Overview and every preview call it. It writes
 * nothing: a year nobody has opened is worked out as virtual lots, and only a
 * save opens one. "Taken" is never stored; it is worked out here from the day.
 */
import { yearOf, type CivilDay } from './civil.js';
import { replayLeave, type ReplayDay, type ReplayLot, type ReplayResult } from './replay.js';

export type LotKind = 'grant' | 'carry' | 'toil' | 'restore' | 'correction' | 'overdraft';

export interface StateLot extends ReplayLot {
  kind: LotKind;
  year: number;
  /** Worked out for a year nobody has opened: never saved. */
  virtual?: boolean | undefined;
}

/** Days a person is asking for, not saved. */
export interface LeaveDraft {
  days: readonly Pick<ReplayDay, 'day' | 'part' | 'units'>[];
  /** The stored day rows these would replace (a change of dates). */
  replaces?: readonly string[] | undefined;
}

export interface LeaveStateInput {
  lots: readonly StateLot[];
  days: readonly ReplayDay[];
  /** Today in the person's location. */
  today: CivilDay;
  /** For a person who is a sample row: the day their figures are read as of, for ever. */
  sampleAsOf?: CivilDay | null | undefined;
  /** The lots a save would post for a year nobody has opened. */
  openYear?: ((year: number) => readonly Omit<StateLot, 'virtual'>[]) | undefined;
  draft?: LeaveDraft | undefined;
  /** Years to answer for though no day falls in them yet: the balance a form shows before its days are added. */
  alsoYears?: readonly number[] | undefined;
}

export interface YearFigures {
  year: number;
  /** Whether a save has posted this year's lots. */
  opened: boolean;
  granted: number;
  carried: number;
  restored: number;
  taken: number;
  booked: number;
  pending: number;
  lapsed: number;
  overdraft: number;
  left: number;
}

export interface LeaveStanding {
  asOf: CivilDay;
  lots: (StateLot & { used: number; left: number })[];
  result: ReplayResult;
  years: YearFigures[];
  /** Whether the draft fits. Always true with no draft. */
  fits: boolean;
  shortBy: number;
}

/** Whether a day row is waiting, already taken, or still ahead. The morning of today has been taken; its afternoon is ahead. */
export function dayStanding(row: Pick<ReplayDay, 'day' | 'part' | 'state'>, asOf: CivilDay): 'pending' | 'taken' | 'booked' {
  if (row.state === 'pending') return 'pending';
  return row.day < asOf || (row.day === asOf && row.part === 'am') ? 'taken' : 'booked';
}

export function leaveState(input: LeaveStateInput): LeaveStanding {
  const asOf = input.sampleAsOf ?? input.today;
  const replaced = new Set(input.draft?.replaces ?? []);
  const drafted: ReplayDay[] = (input.draft?.days ?? []).map((day, index) => ({ ...day, id: `draft:${String(index)}`, live: true, state: 'pending' }));
  const days = [...input.days.filter((day) => !replaced.has(day.id)), ...drafted];

  // A year any day falls in, or today does, that nobody has opened.
  const stored = new Set(input.lots.filter((lot) => lot.kind !== 'overdraft').map((lot) => lot.year));
  const wanted = [...new Set([yearOf(asOf), ...(input.alsoYears ?? []), ...days.map((day) => yearOf(day.day))])].filter((year) => !stored.has(year)).sort((a, b) => a - b);
  const virtual: StateLot[] = input.openYear === undefined ? [] : wanted.flatMap((year) => input.openYear!(year).map((lot) => ({ ...lot, virtual: true })));
  const lots = [...input.lots, ...virtual];

  const result = replayLeave(input.draft === undefined ? { mode: 'absorb', lots, days } : { mode: 'judge', lots, days, fresh: new Set(drafted.map((day) => day.id)) });

  const figures = new Map(result.lots.map((one) => [one.id, one]));
  const shown = lots.filter((lot) => lot.overdraft !== true).map((lot) => ({ ...lot, used: figures.get(lot.id)?.used ?? 0, left: figures.get(lot.id)?.left ?? 0 }));
  const rowOf = new Map(days.map((day) => [day.id, day]));
  const yearOfLot = new Map<string, number>(lots.map((lot) => [lot.id, lot.year]));
  for (const use of result.overdraft) yearOfLot.set(use.lotId, use.year);

  const years = new Map<number, YearFigures>();
  const yearRow = (year: number): YearFigures => {
    let row = years.get(year);
    if (row === undefined) {
      row = { year, opened: stored.has(year), granted: 0, carried: 0, restored: 0, taken: 0, booked: 0, pending: 0, lapsed: 0, overdraft: 0, left: 0 };
      years.set(year, row);
    }
    return row;
  };
  const taken = new Map(result.corrections.map((post) => [post.lotId, post.units]));
  for (const lot of shown) {
    const row = yearRow(lot.year);
    if (lot.kind === 'carry') row.carried += lot.amount;
    else if (lot.kind === 'restore') row.restored += lot.amount;
    else row.granted += lot.amount;
    row.lapsed += (lot.lapsed ?? 0) - (taken.get(lot.id) ?? 0);
    row.left += lot.left;
  }
  for (const charge of result.charges) {
    const day = rowOf.get(charge.dayId);
    const year = yearOfLot.get(charge.lotId);
    if (day === undefined || year === undefined) continue;
    yearRow(year)[dayStanding(day, asOf)] += charge.units;
  }
  for (const use of result.overdraft) {
    const row = yearRow(use.year);
    row.overdraft += use.units;
    row.left -= use.units;
  }
  // Days handed back after their date are the person's again today, in the lot the next save posts.
  for (const post of result.restores) {
    const row = yearRow(yearOf(asOf));
    row.restored += post.units;
    row.left += post.units;
  }

  return { asOf, lots: shown, result, years: [...years.values()].sort((a, b) => a.year - b.year), fits: result.ok, shortBy: result.shortBy };
}
