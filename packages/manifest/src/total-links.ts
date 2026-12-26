// SPDX-License-Identifier: MIT
/**
 * THE LINKS AN APP'S TOTALS GO OVER, AND WHICH OF THEM HAVE AN INDEX.
 *
 * A total (`rules.rollup`) is added up again after every change below it, by
 * finding the rows that point at one parent. Without an index on that link
 * the database reads the whole table each time. MySQL makes one with the
 * foreign key; SQLite and Postgres make none.
 *
 * So Adminium makes it with the table (an install, a table an update brings).
 * On a table that is there already and has rows, it is made afterwards and
 * beside the work (`apps/server/src/retention/total-links.ts`), never as a
 * step of the update: a build that writers wait for, or a table too large for
 * one, must not hold an update up. Pure.
 */
import { ledgerIndexes } from './ledger-indexes.js';
import type { Manifest, RequiredTable } from './schema.js';

export interface TotalLink {
  /** The table whose rows are added up, by its short name, and its link to the parent. */
  table: string;
  column: string;
  /** The totals that go over it, as `<table>.<column>`. */
  totals: string[];
}

/** Every link a total goes over that the manifest gives no index to: none of its own, no unique set, index or key that begins with it. */
export function totalLinksWithoutIndex(manifest: Manifest): TotalLink[] {
  const tables = (manifest.requiredSchema?.tables ?? []) as readonly RequiredTable[];
  const ledgers = ledgerIndexes(manifest);
  const links = new Map<string, TotalLink>();
  for (const parent of tables) {
    for (const column of parent.columns) {
      const rollup = column.rules?.rollup;
      if (rollup === undefined) continue;
      const child = tables.find((table) => table.ref === rollup.from);
      const link = child?.columns.find((one) => one.ref === rollup.via);
      if (child === undefined || link === undefined || link.role === 'pk' || link.unique === true || link.index === true) continue;
      const sets = [...(child.unique ?? []), ...(child.indexes ?? []), ...ledgers.filter((index) => index.table === child.ref).map((index) => index.columns)];
      if (sets.some((columns) => columns[0] === rollup.via)) continue;
      const key = `${child.ref}.${rollup.via}`;
      const known = links.get(key) ?? { table: child.ref, column: rollup.via, totals: [] };
      known.totals.push(`${parent.ref}.${column.ref}`);
      links.set(key, known);
    }
  }
  return [...links.values()];
}
