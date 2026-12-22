// SPDX-License-Identifier: MIT
/**
 * WHAT A SAVE WOULD DO TO THE ROWS OF A TIMETABLE, said before it: part of the
 * answer to a dry run of a slot's or a closure's save (`routes/data`). The
 * same plan the run makes, over the slot or the closure as the save would
 * leave it, with nothing written.
 *
 * Only rows the caller may read are told; the rest are a count. A clash is
 * looked for among the rows as they would stand then, so a class that moves
 * away is not in the way of the one that takes its room.
 */
import type { Row } from '../crud/mask.js';
import { readDay, readInstant } from '../crud/moments.js';
import { venueClock } from '../crud/venue-time.js';
import { overlapping, resourcesOf } from './clash.js';
import { heldCount, isClosed, isOpenRow, keyColumn, planTimetable, readFacts, type TimetableStep, type TimetableTarget } from './plan.js';
import { emptyValue } from './rule.js';

export interface TimetablePreviewRow {
  /** The row's key; null for one that would be made. */
  id: string | number | null;
  /** `made`, `moved` (its day, its time, its room or its teacher), `changed`, `removed`, `kept`, or `refused`: it stays as it is, or is not made. */
  what: 'made' | 'moved' | 'changed' | 'removed' | 'kept' | 'refused';
  /** The day of the slot it stands for; null for one made by hand. */
  day: string | null;
  start: string | null;
  end: string | null;
  /** Where it is now, when it would move. */
  from?: { day: string | null; start: string | null; end: string | null };
  /** Why it is kept: somebody is in it, its new time is over, it was changed by hand, or it is no row of a slot. */
  because?: 'held' | 'past' | 'by-hand' | 'made-by-hand';
  /** Which resource is taken then, by its column. */
  resource?: string;
  /** The columns a change writes. */
  columns?: string[];
  /** The marks that kept a group of columns as somebody left it. */
  byHand?: string[];
  /** How many people are in it. */
  held: number;
}

export interface TimetablePreview {
  rows: TimetablePreviewRow[];
  counts: { made: number; moved: number; changed: number; removed: number; kept: number; refused: number; held: number };
  /** Rows at places the caller may not read. */
  elsewhere: number;
}

const idOf = (value: unknown): string | number => (typeof value === 'number' ? value : String(value));
const iso = (value: unknown): string | null => readInstant(value)?.toISOString() ?? null;

/** Whether the table is one of the timetable's own setup tables, and which. */
export function previewed(target: Pick<TimetableTarget, 'rule'>, tableId: string): 'slot' | 'closure' | null {
  if (target.rule.slots.table === tableId) return 'slot';
  return target.rule.closures?.table === tableId ? 'closure' : null;
}

/**
 * @param saved The slot or the closure as the save would leave it; a new one may have no key yet.
 * @param reach Of these keys, the ones the caller may read.
 */
export async function previewTimetable(target: TimetableTarget, kind: 'slot' | 'closure', saved: Row, now: Date, reach: (keys: unknown[]) => Promise<ReadonlySet<string>>): Promise<TimetablePreview> {
  const { rule, table } = target;
  const facts = await readFacts(target, now);
  const setup = target.view.table(kind === 'slot' ? rule.slots.table : rule.closures!.table);
  const setupKey = setup.primaryKey[0]!;
  const isSaved = (row: Row) => row === saved || (!emptyValue(saved[setupKey]) && String(row[setupKey]) === String(saved[setupKey]));
  const swap = (rows: Row[]) => [...rows.filter((row) => !isSaved(row)), saved];
  if (kind === 'slot') facts.slots = swap(facts.slots);
  const before = facts.closures;
  if (kind === 'closure') facts.closures = swap(facts.closures);
  const key = keyColumn(table);

  let steps: TimetableStep[];
  const byHand: Row[] = [];
  if (kind === 'slot') steps = planTimetable(target, facts, isSaved);
  else {
    // The days this closure closes now, or would: what the plan does on them, and the rows nobody's slot made.
    const mine = [saved, ...before.filter(isSaved)];
    const touched = (place: unknown, day: string | null) => day !== null && isClosed(rule, mine, place, day);
    const placeOf = (step: TimetableStep) => (rule.slots.place === undefined || step.slot === null ? null : step.slot[rule.slots.place]);
    steps = planTimetable(target, facts, () => true).filter((step) => touched(placeOf(step), 'day' in step ? step.day : readDay(step.row[rule.slots.day])) || (step.do === 'change' && touched(placeOf(step), readDay(step.row[rule.slots.day]))));
    for (const row of facts.rows) {
      if (!isOpenRow(rule, row, now) || !emptyValue(row[rule.slots.link])) continue;
      if (isClosed(rule, [saved], rule.place === undefined ? null : row[rule.place], dayAt(target, row))) byHand.push(row);
    }
  }

  // The rows as they would stand, for the clashes.
  const standing = new Map(facts.rows.map((row) => [String(row[key]), row]));
  for (const step of steps) if (step.do === 'remove') standing.delete(String(step.row[key]));
  const out: TimetablePreviewRow[] = [];
  for (const step of [...steps].sort((a, b) => (a.do === 'make' ? 1 : 0) - (b.do === 'make' ? 1 : 0))) {
    if (step.do === 'make') {
      const wanted = { ...step.values, [rule.time.start]: step.start, [rule.time.end]: step.end, [rule.state.column]: rule.state.open };
      const taken = resourcesOf(table).find((resource) => overlapping(table, [...standing.values()], wanted, resource, null) !== undefined);
      if (taken === undefined) standing.set(`new:${step.day}`, wanted);
      out.push({ id: null, what: taken === undefined ? 'made' : 'refused', day: step.day, start: step.start.toISOString(), end: step.end.toISOString(), ...(taken === undefined ? {} : { resource: taken }), held: 0 });
      continue;
    }
    const { row } = step;
    const id = String(row[key]);
    const now_ = { day: readDay(row[rule.slots.day]), start: iso(row[rule.time.start]), end: iso(row[rule.time.end]) };
    const held = heldCount(rule, row);
    if (step.do === 'remove') out.push({ id: idOf(row[key]), what: 'removed', ...now_, held });
    else if (step.do === 'keep') {
      out.push({ id: idOf(row[key]), what: 'kept', ...now_, because: step.because, ...(step.byHand.length === 0 ? {} : { byHand: step.byHand }), held });
    } else {
      // Its figures brought up to date are nothing this save does.
      const own = [...Object.keys(step.placed), ...Object.keys(step.rest).filter((column) => !step.refreshed.includes(column))];
      if (own.length === 0) continue;
      const wanted = { ...row, ...step.placed };
      const moves = Object.keys(step.placed).length > 0;
      const taken = moves ? resourcesOf(table).find((resource) => overlapping(table, [...standing.values()], wanted, resource, row) !== undefined) : undefined;
      if (moves && taken === undefined) standing.set(id, wanted);
      out.push({
        id: idOf(row[key]),
        what: taken !== undefined ? 'refused' : moves ? 'moved' : 'changed',
        day: step.day === '' ? null : step.day,
        start: iso(wanted[rule.time.start]),
        end: iso(wanted[rule.time.end]),
        ...(moves ? { from: now_ } : {}),
        ...(taken === undefined ? {} : { resource: taken }),
        columns: own,
        ...(step.byHand.length === 0 ? {} : { byHand: step.byHand }),
        held,
      });
    }
  }
  for (const row of byHand) out.push({ id: idOf(row[key]), what: 'kept', day: null, start: iso(row[rule.time.start]), end: iso(row[rule.time.end]), because: 'made-by-hand', held: heldCount(rule, row) });

  const reached = await reach(out.filter((one) => one.id !== null).map((one) => one.id));
  const rows = out.filter((one) => one.id === null || reached.has(String(one.id))).sort((a, b) => ((a.start ?? '') < (b.start ?? '') ? -1 : (a.start ?? '') > (b.start ?? '') ? 1 : 0));
  const count = (what: TimetablePreviewRow['what']) => rows.filter((one) => one.what === what).length;
  return {
    rows,
    counts: { made: count('made'), moved: count('moved'), changed: count('changed'), removed: count('removed'), kept: count('kept'), refused: count('refused'), held: rows.filter((one) => one.held > 0).length },
    elsewhere: out.length - rows.length,
  };
}

function dayAt(target: TimetableTarget, row: Row): string {
  const start = readInstant(row[target.rule.time.start])!;
  return venueClock(start, target.zone).day;
}
