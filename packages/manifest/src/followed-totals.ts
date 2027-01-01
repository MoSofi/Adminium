// SPDX-License-Identifier: MIT
/**
 * A COPY THAT FOLLOWS A TOTAL: an enrolment that keeps how many lessons its
 * course has (`copy {follow: true}` of a `rollup`, of the newest row's value
 * beside one, or of a formula over either).
 *
 * The row it copies from is not changed by the save that moves the total (a
 * lesson added to the course), so the copies are brought along where the total
 * is added up, in the same save. What they write may then feed nothing that is
 * added up again: no total reads it, and no other copy follows it. So a total
 * moves its followers once, never in a circle, and a save holds no row above
 * the one whose total moved.
 */
import { formulaColumns, type FormulaExpr } from './formula.js';

interface ColumnShape {
  ref: string;
  references?: string | undefined;
  rules?: unknown;
}
export interface FollowTable {
  ref: string;
  columns: readonly ColumnShape[];
}

interface Rules {
  copy?: { via?: unknown; from?: unknown; follow?: unknown };
  formula?: unknown;
  band?: { value?: unknown };
  rollup?: { from?: unknown; via?: unknown; sum?: unknown; times?: unknown; percentBy?: unknown; unlessSet?: unknown; where?: { column?: unknown }; within?: { column?: unknown }; latest?: { of?: unknown; by?: unknown; row?: unknown } };
  stamp?: { on?: unknown; set?: unknown };
}

const rulesOf = (column: ColumnShape | undefined): Rules => (typeof column?.rules === 'object' && column.rules !== null ? (column.rules as Rules) : {});
const isText = (value: unknown): value is string => typeof value === 'string';

/** The columns a formula reads; none of one that is not written as a formula is. */
function readBy(formula: unknown): string[] {
  try {
    return formulaColumns(formula as FormulaExpr).filter(isText);
  } catch {
    return [];
  }
}

/** The table's own total a column of it is, or is worked out from (through formulas, and what a band picks); null for none. */
export function totalUnder(table: FollowTable, from: string): string | null {
  const newest = new Map(table.columns.flatMap((column) => {
    const row = rulesOf(column).rollup?.latest?.row;
    return isText(row) ? [[row, column.ref] as const] : [];
  }));
  const seen = new Set<string>();
  const look = [from];
  for (let ref = look.shift(); ref !== undefined; ref = look.shift()) {
    if (seen.has(ref)) continue;
    seen.add(ref);
    const rules = rulesOf(table.columns.find((column) => column.ref === ref));
    if (rules.rollup !== undefined) return ref;
    if (newest.has(ref)) return ref;
    if (rules.formula !== undefined) look.push(...readBy(rules.formula));
    if (isText(rules.band?.value)) look.push(rules.band.value);
    // What is copied through a link a band picks moves with the band.
    const via = rules.copy?.via;
    if (isText(via) && rulesOf(table.columns.find((column) => column.ref === via)).band !== undefined) look.push(via);
  }
  return null;
}

/** The copies of a table that follow a total of the row they copy from, each with that total. */
export function followedTotals(tables: readonly FollowTable[], table: FollowTable): { column: string; parent: string; from: string; total: string }[] {
  return table.columns.flatMap((column) => {
    const copy = rulesOf(column).copy;
    if (copy?.follow !== true || !isText(copy.via) || !isText(copy.from)) return [];
    const parent = tables.find((one) => one.ref === table.columns.find((other) => other.ref === copy.via)?.references);
    const total = parent === undefined ? null : totalUnder(parent, copy.from);
    return parent === undefined || total === null ? [] : [{ column: column.ref, parent: parent.ref, from: copy.from, total }];
  });
}

/** What a follow of `own` writes in its row: the copy, the formulas over it, and the stamps those set off. */
function writtenBy(table: FollowTable, own: string): Set<string> {
  const written = new Set<string>([own]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const column of table.columns) {
      if (written.has(column.ref)) continue;
      const rules = rulesOf(column);
      const triggers = Array.isArray(rules.stamp?.on) ? rules.stamp.on : [rules.stamp?.on];
      const watched = triggers.flatMap((one: unknown) => (typeof one !== 'object' || one === null ? [] : 'columns' in one ? (one.columns as unknown[]) : 'column' in one ? [one.column] : []));
      if (![...(rules.formula === undefined ? [] : readBy(rules.formula)), ...watched].some((ref) => isText(ref) && written.has(ref))) continue;
      written.add(column.ref);
      grew = true;
    }
  }
  return written;
}

/** Why a copy may not follow a total: what it writes is added up again, or followed by another copy; null for a sound one. */
export function followedTotalIssue(tables: readonly FollowTable[], table: FollowTable, own: string, over: string): string | null {
  const written = writtenBy(table, own);
  const moved = (ref: unknown): ref is string => isText(ref) && written.has(ref);
  for (const other of tables) {
    for (const column of other.columns) {
      const { rollup, copy } = rulesOf(column);
      if (rollup?.from === table.ref) {
        const read = [rollup.via, rollup.sum, rollup.times, rollup.percentBy, rollup.unlessSet, rollup.where?.column, rollup.within?.column, rollup.latest?.of, rollup.latest?.by].find(moved);
        if (read !== undefined) return `"${table.ref}.${own}" follows a total (${over}), and "${other.ref}.${column.ref}" adds up "${table.ref}.${read}", which moves with it: what follows a total is added up nowhere`;
      }
      if (copy?.follow === true && moved(copy.from) && other.columns.find((one) => one.ref === copy.via)?.references === table.ref) {
        return `"${table.ref}.${own}" follows a total (${over}), and "${other.ref}.${column.ref}" follows "${table.ref}.${copy.from}", which moves with it: a copy follows one level`;
      }
    }
  }
  return null;
}
