// SPDX-License-Identifier: MIT
/**
 * What an add-on's answer changes on the row it is written to: the columns
 * that hear, with what the row's own rules work out from them. No lock keeps
 * a change of these alone: a finished job is closed to its people, and the
 * part used on it is told "used" only then. A row that could not hear it
 * would say something else for good.
 */
import type { TableRules } from '../crud/column-rules.js';

export function answerColumns(rules: TableRules | null): string[] {
  return rules === null ? [] : [...(rules.heard ?? []), ...(rules.formulas ?? []).map((one) => one.column), ...(rules.stamps ?? []).map((one) => one.column)];
}
