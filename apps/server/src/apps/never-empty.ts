// SPDX-License-Identifier: MIT
/**
 * COLUMNS AN APP SAYS ARE NEVER EMPTY, IN A TABLE AN UPDATE ADDED THEM TO.
 *
 * An update adds every column as one that may be empty, whatever the manifest
 * says (`missing-columns.ts`). A total that adds up only some rows (`where`),
 * and a cap one row can lift (`capUnless`), need a column that is never empty:
 * a row without a value would drop out unseen. Such a column is never empty
 * all the same where every row there gets a value with the update: the
 * manifest's fixed default, or one Adminium works out (`derived-fill.ts`).
 * There the rules are judged as on a table made with the column. Anywhere else
 * the check says so before the update moves anything.
 *
 * It stays never empty: a save that would leave it empty is refused, as the
 * database refuses one where the table was made with the column
 * (`crud/column-rules.ts` · `neverEmpty`), and an update whose own working out
 * leaves a row without a value stops, with nothing filled (`leftEmpty`). What
 * is worked out past a save's own check does not count as filled: a value that
 * follows a column of another row that may be empty, or one worked out from a
 * total.
 */
import type { DatabaseModel } from '@adminium/engine';
import { formulaColumns, type InstallPlan, type Manifest, type PlanProblem, type RequiredColumn } from '@adminium/manifest';

import { addedDefault } from './missing-columns.js';
import { canonicalJson } from './sample-ledger.js';

/** Whether a column of a table, by the names the manifest gives them, never holds an empty value as the database has it. */
type Solid = (table: string, column: string) => boolean;

/** Whether what Adminium works out in this column always has a value, or a save that leaves none is refused. */
function workedOut(column: RequiredColumn, columns: readonly RequiredColumn[], solid: Solid, seen: ReadonlySet<string> = new Set()): boolean {
  const { formula, rollup, copy } = column.rules ?? {};
  if (rollup !== undefined) return rollup.latest === undefined;
  if (formula !== undefined) {
    // One over a total is worked out as the total settles, after the save's check.
    return formulaColumns(formula).every((ref) => {
      if (seen.has(ref)) return true;
      const read = columns.find((one) => one.ref === ref);
      if (read?.rules?.formula !== undefined) return workedOut(read, columns, solid, new Set([...seen, ref]));
      return read?.rules?.rollup === undefined && !columns.some((one) => one.rules?.rollup?.balance?.column === ref);
    });
  }
  return copy !== undefined && (copy.follow !== true || solid(columns.find((one) => one.ref === copy.via)?.references ?? '', copy.from));
}
/** Whether an update that adds this column leaves no row without a value in it. */
const filled = (column: RequiredColumn, columns: readonly RequiredColumn[], solid: Solid): boolean => column.nullable !== true && (addedDefault(column) !== null || workedOut(column, columns, solid));

/** The live tables as the app's rules are judged on them: a column it made, says is never empty and fills is not one that may be empty. `made`: its declared columns by the real table's id, of the tables the app made itself; `idOf`: a table's id by its name in the manifest. */
export function asDeclared(model: DatabaseModel, made: ReadonlyMap<string, readonly RequiredColumn[]>, idOf: (ref: string) => string | undefined): DatabaseModel {
  const solid: Solid = (table, column) => model.tables.find((one) => one.id === idOf(table))?.columns.find((one) => one.name === column)?.nullable === false;
  return {
    ...model,
    tables: model.tables.map((table) => {
      const declared = made.get(table.id) ?? [];
      const never = new Set(declared.filter((column) => filled(column, declared, solid) && (workedOut(column, declared, solid) || table.columns.find((one) => one.name === column.ref)?.default !== null)).map((column) => column.ref));
      return never.size === 0 ? table : { ...table, columns: table.columns.map((column) => (column.nullable && never.has(column.name) ? { ...column, nullable: false } : column)) };
    }),
  };
}

const columnOf = (manifest: Manifest | null, table: string, column: string): RequiredColumn | undefined => manifest?.requiredSchema?.tables.find((one) => one.ref === table)?.columns.find((one) => one.ref === column);

/** What each total of an app needs never to be empty: the total, spelled one way, by its own column. */
function needs(manifest: Manifest | null): { table: string; column: string; rule: string; of: { table: string; column: string }[] }[] {
  return (manifest?.requiredSchema?.tables ?? []).flatMap((table) =>
    table.columns.flatMap((column) => {
      const rollup = column.rules?.rollup;
      if (rollup === undefined) return [];
      const of = [
        ...(rollup.where === undefined ? [] : [{ table: rollup.from, column: rollup.where.column }]),
        ...(rollup.capUnless === undefined ? [] : [{ table: table.ref, column: rollup.capUnless.column }]),
      ];
      return of.length === 0 ? [] : [{ table: table.ref, column: column.ref, rule: canonicalJson(rollup), of }];
    }),
  );
}

/**
 * The totals an update brings that would stand on a column some row has no
 * value in, by name. `made`: the tables the app made itself; on another's a rule
 * that does not fit is left out, and stops nothing. `there`: the column as the
 * database has it; null where it is not there yet. `empty`: how many rows have none.
 */
export async function totalsOnEmpty(
  plan: InstallPlan,
  made: ReadonlySet<string>,
  manifest: Manifest,
  before: Manifest | null,
  there: (table: string, column: string) => { mayBeEmpty: boolean; hasDefault: boolean } | null,
  empty: (table: string, column: string) => Promise<number>,
): Promise<PlanProblem[]> {
  const had = new Map(needs(before).map((one) => [`${one.table}.${one.column}`, one.rule]));
  const out: PlanProblem[] = [];
  const solid: Solid = (ref, name) => {
    const table = plan.tables?.find((candidate) => candidate.ref === ref);
    if (table === undefined) return false;
    if (table.action !== 'create' && table.action !== 'rename-existing') return there(table.table, name)?.mayBeEmpty === false;
    return manifest.requiredSchema?.tables.find((candidate) => candidate.ref === ref)?.columns.some((column) => column.ref === name && column.nullable !== true) === true;
  };
  for (const one of needs(manifest)) {
    // One the version before had is written already, and stays.
    if (had.get(`${one.table}.${one.column}`) === one.rule) continue;
    for (const { table: ref, column: name } of one.of) {
      const table = plan.tables?.find((candidate) => candidate.ref === ref);
      const columns = manifest.requiredSchema?.tables.find((candidate) => candidate.ref === ref)?.columns ?? [];
      const column = columns.find((candidate) => candidate.ref === name);
      if (table === undefined || column === undefined || !made.has(one.table) || !made.has(ref) || table.action === 'create' || table.action === 'rename-existing') continue;
      const now = there(table.table, name);
      if (now?.mayBeEmpty === false) continue;
      const say = (reason: string): void => void out.push({ code: 'TOTAL_ON_EMPTY', table: one.table, column: one.column, message: `The total "${one.table}.${one.column}" goes by "${table.table}.${name}", ${reason}` });
      const worked = workedOut(column, columns, solid);
      // One that is there keeps the default it has: an update gives a column none.
      if (!filled(column, columns, solid) || (now?.hasDefault === false && !worked)) say('and rows could have no value in it, so they would drop out of the total unseen. The app has to give that column a fixed default, or work it out from columns of the same row.');
      // What this update works out anew is filled by it, and looked at then (`leftEmpty`).
      else if (now !== null && !(worked && canonicalJson(columnOf(before, ref, name)?.rules ?? null) !== canonicalJson(column.rules ?? null)) && (await empty(table.table, name)) > 0) say('and rows already there have no value in it, so they would drop out of the total unseen. Give them one, then check again.');
    }
  }
  return out;
}

/**
 * Once the columns an update adds are worked out for the rows already there:
 * the first total that goes by one of `filled` which left a row without a
 * value, in words; null when none did.
 */
export async function leftEmpty(manifest: Manifest, filled: readonly { table: string; column: string }[], empty: (table: string, column: string) => Promise<number>): Promise<string | null> {
  const asked = new Set<string>();
  for (const one of needs(manifest)) {
    for (const { table, column } of one.of) {
      const key = `${table}.${column}`;
      if (asked.has(key) || !filled.some((done) => done.table === table && done.column === column)) continue;
      asked.add(key);
      const rows = await empty(table, column);
      if (rows > 0) return `The total "${one.table}.${one.column}" goes by "${key}", and Adminium could work out no value for ${String(rows)} of its rows, so they would drop out of the total unseen. Fill in what "${key}" is worked out from in those rows, then update again.`;
    }
  }
  return null;
}
