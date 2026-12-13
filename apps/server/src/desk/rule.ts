// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Which tables of a connection are a desk's, read from the `desk` word on its
 * ticket table. A kept table has no mark of its own: the word names it.
 */
import { DESK_KEPT_KEYS } from '@adminium/manifest';

import type { EffectiveModel, EffectiveTable, TableDeskRule } from '../connections/effective-schema.js';

/** Per model, the kept tables' ids. A snapshot's model is never edited in place, so it is read once. */
const KEPT = new WeakMap<object, ReadonlySet<string>>();

function keptIds(model: Pick<EffectiveModel, 'tables'>): ReadonlySet<string> {
  const known = KEPT.get(model);
  if (known !== undefined) return known;
  const ids = new Set<string>();
  // A hand-built target may carry a model with no tables: nothing of it is kept.
  for (const table of model.tables ?? []) {
    const rule = table.desk;
    if (rule !== undefined) for (const key of DESK_KEPT_KEYS) ids.add(rule.tables[key]);
  }
  KEPT.set(model, ids);
  return ids;
}

/** The desk word of a table, when it holds tickets. */
export const deskRuleOf = (table: Pick<EffectiveTable, 'desk'> | undefined): TableDeskRule | undefined => table?.desk;

/** Whether only the desk door writes this table, because a desk word keeps it. */
export function isKeptDeskTable(view: { model?: Pick<EffectiveModel, 'tables'> } | undefined, tableId: string): boolean {
  return view?.model !== undefined && keptIds(view.model).has(tableId);
}

/** Whether a table is the desk's to write: the ticket table, or one its word keeps. */
export function isDeskTable(table: { id: string; table?: Pick<EffectiveTable, 'desk'> | undefined }, view: { model?: Pick<EffectiveModel, 'tables'> } | undefined): boolean {
  return table.table?.desk !== undefined || isKeptDeskTable(view, table.id);
}
