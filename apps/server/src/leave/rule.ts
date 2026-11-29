// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Which tables of a connection are leave tables, read from the `leave` word on
 * its request table. A kept table has no mark of its own: the word names it.
 */
import { LEAVE_KEPT_KEYS } from '@adminium/manifest';

import type { EffectiveModel, EffectiveTable, TableLeaveRule } from '../connections/effective-schema.js';

/** Per model, the kept tables' ids. A snapshot's model is never edited in place, so it is read once. */
const KEPT = new WeakMap<object, ReadonlySet<string>>();

function keptIds(model: Pick<EffectiveModel, 'tables'>): ReadonlySet<string> {
  const known = KEPT.get(model);
  if (known !== undefined) return known;
  const ids = new Set<string>();
  // A hand-built target may carry a model with no tables: nothing of it is kept.
  for (const table of model.tables ?? []) {
    const rule = table.leave;
    if (rule !== undefined) for (const key of LEAVE_KEPT_KEYS) ids.add(rule.tables[key]);
  }
  KEPT.set(model, ids);
  return ids;
}

/** The leave word of a table, when it holds leave requests. */
export const leaveRuleOf = (table: Pick<EffectiveTable, 'leave'> | undefined): TableLeaveRule | undefined => table?.leave;

/** Whether only Adminium writes this table, because a leave word keeps it. */
export function isKeptLeaveTable(view: { model?: Pick<EffectiveModel, 'tables'> } | undefined, tableId: string): boolean {
  return view?.model !== undefined && keptIds(view.model).has(tableId);
}
