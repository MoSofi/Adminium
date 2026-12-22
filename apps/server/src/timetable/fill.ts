// SPDX-License-Identifier: MIT
/**
 * WHAT EVERY SAVE OF A TIMETABLE'S ROW ADDS TO IT, whoever writes: part of
 * DECIDE (`crud/decide.ts`), so it is in the same statement, is checked with
 * the rest and is undone with it.
 *
 *  - The worked-out columns, from the row as it will be: a class made by hand,
 *    or moved to another room, opens and closes by its own rules at once. A
 *    value anybody sends for one goes; only a number that `less` works out may
 *    be somebody's own.
 *  - THE MARK OF A CHANGE BY HAND, on a row that came from a slot: a column a
 *    slot carries, changed by anybody but the timetable, sets the mark of its
 *    group, and the slot leaves that group alone from then on. A mark sent
 *    with the change is the sender's word: cleared, the slot has it back.
 *
 * History (an import, an undo) passes DECIDE by: it says what the row was.
 */
import type { Relation } from '@adminium/engine';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { TableTimetableRule } from '../connections/effective-schema.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { WriteAction } from '../crud/write-context.js';
import { emptyValue, holdsSame, isYes, spelled, timetableRuntime, TimetableSources, workedOut } from './rule.js';

const has = (values: Row, column: string) => Object.prototype.hasOwnProperty.call(values, column);

export interface TimetableFillContext {
  db: Kysely<SourceDatabase>;
  table: ResolvedTable;
  relations: readonly Relation[];
  zone: string;
  now: Date;
  /** The timetable's own write: it sets no mark. */
  own: boolean;
}

/** The groups of a rule: each mark, and the columns it guards. */
export function markedGroups(rule: TableTimetableRule): { mark: string; columns: string[] }[] {
  return [{ mark: rule.time.byHand, columns: [rule.time.start, rule.time.end] }, ...(rule.carries ?? []).map((group) => ({ mark: group.byHand, columns: group.columns.map((pair) => pair.column) }))];
}

export async function fillTimetableRow(rule: TableTimetableRule, action: WriteAction, values: Row, before: Row | null, ctx: TimetableFillContext): Promise<Row> {
  const { table } = ctx;
  const runtime = timetableRuntime(table.id, rule, ctx.relations);
  const out: Row = { ...values };
  for (const one of runtime.worked) if (one.kind !== 'less') delete out[one.column];

  const changed = (column: string) => has(out, column) && (before === null || !holdsSame(table, column, before[column], out[column]));
  if (action === 'update' && !ctx.own && before !== null && !emptyValue({ ...before, ...out }[rule.slots.link])) {
    for (const group of markedGroups(rule)) {
      if (!group.columns.some(changed) || changed(group.mark) || isYes(before[group.mark])) continue;
      out[group.mark] = spelled(table, group.mark, true);
    }
  }
  if (runtime.worked.length === 0) return out;

  const row = { ...(before ?? {}), ...out };
  const reads = [rule.time.start, ...runtime.vias, ...runtime.worked.flatMap((one) => (one.kind === 'less' ? [one.of, one.column] : []))];
  if (action === 'update' && !ctx.own && !reads.some(changed)) return out;
  const sources = new TimetableSources(ctx.db);
  await sources.forRows(runtime, before === null ? [row] : [row, before]);
  const worked = workedOut(runtime, row, sources, ctx.zone, ctx.now, before);
  const stood = before === null ? null : workedOut(runtime, before, sources, ctx.zone, ctx.now, null);
  for (const one of runtime.worked) {
    const next = worked.get(one.column) ?? null;
    if (one.kind === 'less') {
      // A number given with this save stands; an empty one asks for the worked-out one.
      if (has(out, one.column) && !emptyValue(out[one.column])) continue;
      if (before !== null && !has(out, one.column)) {
        const kept = before[one.column];
        const given = !emptyValue(kept) && !holdsSame(table, one.column, kept, stood?.get(one.column));
        // Somebody's own number stays, and never passes what there is now.
        if (given) {
          const most = Number(row[one.of]);
          if (Number.isFinite(most) && Number(kept) > most) out[one.column] = most;
          continue;
        }
      }
    }
    if (before !== null && !has(out, one.column) && holdsSame(table, one.column, before[one.column], next)) continue;
    // A column that is never empty keeps its default while no level says anything.
    if (next === null && table.columns.get(one.column)?.nullable === false) continue;
    out[one.column] = spelled(table, one.column, next);
  }
  return out;
}
