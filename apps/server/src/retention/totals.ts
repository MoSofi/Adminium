// SPDX-License-Identifier: MIT
/**
 * A TOTAL COUNTS WHAT IS THERE. Rows that go may be counted or added up in a
 * row above them (a topic's questions, a day's bookings): it is added up again
 * in the same transaction, as after any other delete, and the totals above it
 * with it. Without that it would say too much until somebody happened to write
 * a row beside them, and then change for no reason anybody could see.
 *
 * NOT IN A RECORD THAT IS KEPT LONGER THAN THE ROWS THAT GO: a kept record is
 * kept whole (`let-go.ts`), so an invoice goes on saying what it came to when
 * its lines are gone. Nor in a row of somebody on hold.
 */
import type { Dialect } from '@adminium/engine';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ClimbCurrency, ClimbStart } from '../crud/climb.js';
import { tableRulesFor, type TableRules } from '../crud/column-rules.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import { chainStarts, holdChain, settleChain } from '../crud/write-service.js';
import type { HoldsNow } from './hold-now.js';

type Db = Kysely<SourceDatabase>;

export interface Totals {
  /** What to read of a row: the links its totals climb by. */
  columns: readonly string[];
  rules: TableRules;
  view: SnapshotView;
  /** Whether a table's rows are kept as they are. */
  keeps: (tableId: string) => boolean;
  currency: ClimbCurrency;
}

/** The totals a table's rows feed that are added up again as they go; null when there are none. */
export function totalsOf(view: SnapshotView, table: ResolvedTable, keeps: (tableId: string) => boolean, currency: ClimbCurrency): Totals | null {
  const rules = tableRulesFor({ view, table });
  const columns = [...new Set((rules?.rollupsInto ?? []).filter((rollup) => !keeps(rollup.parent)).map((rollup) => rollup.via))];
  return rules === null || columns.length === 0 ? null : { columns, rules, view, keeps, currency };
}

/** Holds the rows above these, before they go. Answers what adds them up again once they have gone. */
export async function holdTotals(totals: Totals | null, tx: Db, dialect: Dialect, rows: readonly Row[], holds: HoldsNow): Promise<() => Promise<void>> {
  if (totals === null) return async () => undefined;
  const { view, keeps, currency } = totals;
  const starts: ClimbStart[] = [];
  for (const { rollup, keys } of chainStarts(totals.rules, rows.map((row) => ({ record: row, before: null })))) {
    if (keeps(rollup.parent)) continue;
    const parent = view.linkTable(rollup.parent);
    if (parent === null) continue;
    let held = new Set<string>();
    if (holds.any) {
      const above = (await tx.selectFrom(parent.id as never).select(holds.columns(parent).map((name) => tx.dynamic.ref(name)) as never).where(tx.dynamic.ref(rollup.parentKey) as never, 'in', keys as never).execute()) as Row[];
      const theirs = await holds.heldAmong(tx, parent, above, false);
      held = new Set(above.filter((row) => theirs.has(pkLabel(parent, row))).map((row) => String(row[rollup.parentKey])));
    }
    const left = keys.filter((key) => !held.has(String(key)));
    if (left.length > 0) starts.push({ rollup, keys: left });
  }
  if (starts.length === 0) return async () => undefined;
  await holdChain(tx, dialect, starts, currency);
  return () => settleChain(tx, dialect, starts, currency, { only: (table) => !keeps(table) });
}
