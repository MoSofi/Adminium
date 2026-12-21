// SPDX-License-Identifier: MIT
/**
 * Which row is in the way of another, among rows already read: what a refusal
 * names, and what a dry run warns of. The save itself asks the database, under
 * the lock of each resource (`crud/booking-guard.ts`); this never lets a row in.
 */
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { emptyValue } from './rule.js';

/** What a row of the table takes: the columns its `occupies` rule names. */
export function resourcesOf(table: ResolvedTable): string[] {
  const rule = table.table.occupies;
  if (rule === undefined || rule.start === undefined) return [];
  return typeof rule.resource === 'string' ? [rule.resource] : [...rule.resource];
}

/** A counted row that takes the same `resource` at the same time, or undefined. */
export function overlapping(table: ResolvedTable, rows: readonly Row[], wanted: Row, resource: string, own: Row | null): Row | undefined {
  const rule = table.table.occupies;
  if (rule === undefined || rule.start === undefined || rule.shared === true || emptyValue(wanted[resource])) return undefined;
  const key = table.primaryKey[0]!;
  const spanOf = (row: Row): { start: number; end: number } | null => {
    const start = readInstant(row[rule.start!])?.getTime();
    const end = rule.end !== undefined ? readInstant(row[rule.end])?.getTime() : start === undefined ? undefined : start + Number(row[rule.minutes!]) * 60_000;
    return start === undefined || end === undefined || !Number.isFinite(end) ? null : { start, end };
  };
  const mine = spanOf(wanted);
  if (mine === null) return undefined;
  return rows.find((row) => {
    if (own !== null && String(row[key]) === String(own[key])) return false;
    if (String(row[resource] ?? '') !== String(wanted[resource])) return false;
    if (rule.countWhere !== undefined && !rule.countWhere.values.includes(String(row[rule.countWhere.column]))) return false;
    const theirs = spanOf(row);
    return theirs !== null && theirs.start < mine.end && theirs.end > mine.start;
  });
}
