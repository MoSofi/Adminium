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
 */
import type { DatabaseModel } from '@adminium/engine';
import type { InstallPlan, Manifest, PlanProblem, RequiredColumn } from '@adminium/manifest';

import { addedDefault } from './missing-columns.js';
import { canonicalJson } from './sample-ledger.js';

const workedOut = ({ rules }: RequiredColumn): boolean => rules?.formula !== undefined || rules?.rollup !== undefined || rules?.copy !== undefined;
/** Whether an update that adds this column leaves no row without a value in it. */
const filled = (column: RequiredColumn): boolean => column.nullable !== true && (addedDefault(column) !== null || workedOut(column));

/** The live tables as the app's rules are judged on them: a column it made, says is never empty and fills is not one that may be empty. `made`: its declared columns by the real table's id, of the tables the app made itself. */
export function asDeclared(model: DatabaseModel, made: ReadonlyMap<string, readonly RequiredColumn[]>): DatabaseModel {
  return {
    ...model,
    tables: model.tables.map((table) => {
      const never = new Set((made.get(table.id) ?? []).filter((column) => filled(column) && (workedOut(column) || table.columns.find((one) => one.name === column.ref)?.default !== null)).map((column) => column.ref));
      return never.size === 0 ? table : { ...table, columns: table.columns.map((column) => (column.nullable && never.has(column.name) ? { ...column, nullable: false } : column)) };
    }),
  };
}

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
  for (const one of needs(manifest)) {
    // One the version before had is written already, and stays.
    if (had.get(`${one.table}.${one.column}`) === one.rule) continue;
    for (const { table: ref, column: name } of one.of) {
      const table = plan.tables?.find((candidate) => candidate.ref === ref);
      const column = manifest.requiredSchema?.tables.find((candidate) => candidate.ref === ref)?.columns.find((candidate) => candidate.ref === name);
      if (table === undefined || column === undefined || !made.has(one.table) || !made.has(ref) || table.action === 'create' || table.action === 'rename-existing') continue;
      const now = there(table.table, name);
      if (now?.mayBeEmpty === false) continue;
      const say = (reason: string): void => void out.push({ code: 'TOTAL_ON_EMPTY', table: one.table, column: one.column, message: `The total "${one.table}.${one.column}" goes by "${table.table}.${name}", ${reason}` });
      // One that is there keeps the default it has: an update gives a column none.
      if (!filled(column) || (now?.hasDefault === false && !workedOut(column))) say('and rows could have no value in it, so they would drop out of the total unseen. The app has to give that column a fixed default, or work it out.');
      else if (now !== null && !workedOut(column) && (await empty(table.table, name)) > 0) say('and rows already there have no value in it, so they would drop out of the total unseen. Give them one, then check again.');
    }
  }
  return out;
}
