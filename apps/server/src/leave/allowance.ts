// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A POLICY'S DAYS A YEAR, NEVER BELOW ITS COUNTRY'S FLOOR. A write that leaves
 * a leave word's policy group (`groups`) with a preset that has a statutory
 * floor (England and Wales, Germany: `floors.ts` in the leave core) and a
 * `days_per_year` below it is refused, the column named `too-small` with the
 * floor, and the reason in plain words. Judged on the row as the write leaves
 * it: a change of the preset alone is held to the figure already there. An
 * empty figure is the preset's default, and is not judged.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { EffectiveModel } from '../connections/effective-schema.js';
import type { FieldIssues } from '../crud/column-rules.js';
import type { Row } from '../crud/mask.js';

/** Per model, the ids of the leave words' policy group tables. */
const GROUPS = new WeakMap<object, ReadonlySet<string>>();

function groupIds(model: Pick<EffectiveModel, 'tables'>): ReadonlySet<string> {
  const known = GROUPS.get(model);
  if (known !== undefined) return known;
  const ids = new Set<string>();
  for (const table of model.tables ?? []) if (table.leave !== undefined) ids.add(table.leave.tables.groups);
  GROUPS.set(model, ids);
  return ids;
}

const has = (values: Row, column: string): boolean => Object.prototype.hasOwnProperty.call(values, column);
const blank = (value: unknown): boolean => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

/** The refusal of a policy group's days a year below its country's floor, with its reason; null when there is none. */
export function allowanceRefusal(
  target: { table: { id: string }; view?: { model?: Pick<EffectiveModel, 'tables'> } | undefined },
  action: 'create' | 'update' | 'delete',
  values: Row,
  stored: Row | null | undefined,
): { fields: FieldIssues; reason: string } | null {
  if (action === 'delete' || target.view?.model === undefined) return null;
  if (!has(values, 'preset') && !has(values, 'days_per_year')) return null;
  if (!groupIds(target.view.model).has(target.table.id)) return null;
  const preset = has(values, 'preset') ? values['preset'] : stored?.['preset'];
  const days = has(values, 'days_per_year') ? values['days_per_year'] : stored?.['days_per_year'];
  if (blank(preset) || blank(days)) return null;
  const figure = Number(days);
  // A figure that is no number is the column's own check's to refuse.
  if (!Number.isFinite(figure)) return null;
  const reason = core.belowStatutoryFloor(String(preset), figure);
  if (reason === null) return null;
  return { fields: { days_per_year: { code: 'too-small', n: core.statutoryFloorOf(String(preset))!.days } }, reason };
}
