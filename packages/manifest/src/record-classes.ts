// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT AN APP KEEPS, AND FOR HOW LONG (`recordClasses`).
 *
 * One top-level list. A class is a group of tables kept for one period and
 * then dealt with one way:
 *  - `tables`, and `person`: for each table, the column linking a row to its
 *    person, so a hold on somebody keeps their rows. A class without
 *    `person` keeps rows that belong to no person (a class's recordings):
 *    nothing holds them, and it neither bundles nor names a law;
 *  - `keep`: `n` days, months or years from `from`. `from` is a path of links
 *    ending on a date column, read from a row. An empty value on it means the
 *    row is never due;
 *  - `then`: `delete`, `empty` (blank the `empties` columns and keep the row),
 *    or `bundle` (the app's leave year, deleted whole by the leave engine's own
 *    step). The owner may change the period, never this;
 *  - `law`: the law keeps these rows, so an erasure leaves them until the
 *    period ends.
 *
 * A `delete` or `empty` class is swept table by table, so `from` must resolve
 * on each of its tables. A `bundle` is decided as one unit, so it resolves on
 * the first.
 */
import { z } from 'zod';

import { KEPT_BY_LAW_REASONS } from './people.js';
import { labelsSchema, refSchema, type ReferenceIssue } from './refs.js';

/** The most classes one app declares, and tables one class holds. */
export const RECORD_CLASSES_MAX = 32;
export const RECORD_CLASS_TABLES_MAX = 24;

export const RECORD_CLASS_UNITS = ['days', 'months', 'years'] as const;
export const RECORD_CLASS_THEN = ['delete', 'empty', 'bundle'] as const;

export const recordClassSchema = z
  .object({
    key: z.string().regex(/^[a-z][a-z0-9-]*$/, 'a class key is lower-case words joined by hyphens').max(60),
    label: labelsSchema,
    what: labelsSchema.optional(),
    tables: z.array(refSchema).min(1).max(RECORD_CLASS_TABLES_MAX),
    /** Absent: the class's rows belong to no person (Adminium 0.4.0-rc.17). */
    person: z.record(refSchema, refSchema).optional(),
    keep: z
      .object({
        n: z.number().int().min(1).max(1200),
        unit: z.enum(RECORD_CLASS_UNITS),
        from: z.array(refSchema).min(1).max(4),
      })
      .strict(),
    then: z.enum(RECORD_CLASS_THEN),
    empties: z.array(refSchema).min(1).max(64).optional(),
    law: z.enum(KEPT_BY_LAW_REASONS).optional(),
  })
  .strict();
export type RecordClass = z.infer<typeof recordClassSchema>;

export const recordClassesSchema = z.array(recordClassSchema).min(1).max(RECORD_CLASSES_MAX);

interface ColumnShape {
  ref: string;
  type?: string | undefined;
  references?: string | undefined;
  nullable?: boolean | undefined;
  role?: string | undefined;
}
interface TableShape {
  ref: string;
  columns: readonly ColumnShape[];
}

const DATE_TYPES: ReadonlySet<string> = new Set(['date', 'timestamptz']);

/** Why `from` does not resolve on `start`, or null: every step but the last a link, and the last a date. */
function pathIssue(tables: ReadonlyMap<string, TableShape>, start: string, from: readonly string[]): string | null {
  let here = tables.get(start);
  for (const [i, step] of from.entries()) {
    if (here === undefined) return `"${from[i - 1] ?? start}" leads to no table of this app`;
    const column = here.columns.find((candidate) => candidate.ref === step);
    if (column === undefined) return `"${here.ref}" has no column "${step}"`;
    if (i === from.length - 1) return DATE_TYPES.has(column.type ?? '') ? null : `"${here.ref}.${step}" is not a date`;
    if (column.type !== 'fk' || column.references === undefined) return `"${here.ref}.${step}" is not a link`;
    here = tables.get(column.references);
  }
  return null;
}

/** Every problem of the app's record classes, each at its place. */
export function recordClassIssues(classes: readonly RecordClass[] | undefined, schemaTables: readonly TableShape[]): ReferenceIssue[] {
  if (classes === undefined) return [];
  const out: ReferenceIssue[] = [];
  const tables = new Map(schemaTables.map((table) => [table.ref, table]));
  const keys = new Set<string>();
  const classOf = new Map<string, string>();
  classes.forEach((entry, c) => {
    const at = (...rest: (string | number)[]): (string | number)[] => ['recordClasses', c, ...rest];
    if (keys.has(entry.key)) out.push({ path: at('key'), message: `the class "${entry.key}" is declared twice` });
    keys.add(entry.key);

    entry.tables.forEach((ref, t) => {
      const table = tables.get(ref);
      if (table === undefined) {
        out.push({ path: at('tables', t), message: `"${ref}" is not a table of this app` });
        return;
      }
      const other = classOf.get(ref);
      if (other !== undefined) out.push({ path: at('tables', t), message: `"${ref}" is already in the class "${other}": a table is kept for one period` });
      classOf.set(ref, entry.key);
      if (entry.person === undefined) return;
      const link = entry.person[ref];
      if (link === undefined) out.push({ path: at('person'), message: `say which column of "${ref}" links a row to its person` });
      else if (!table.columns.some((column) => column.ref === link)) out.push({ path: at('person', ref), message: `"${ref}" has no column "${link}"` });
    });
    if (entry.person === undefined) {
      // Nobody's rows: no person to keep them for, no person-year to bundle.
      if (entry.then === 'bundle') out.push({ path: at('then'), message: 'a class of rows that belong to no person cannot be bundled: a bundle is a person\'s year' });
      if (entry.law !== undefined) out.push({ path: at('law'), message: 'a class of rows that belong to no person names no law: the law keeps a person\'s records' });
    }
    for (const ref of Object.keys(entry.person ?? {})) {
      if (!entry.tables.includes(ref)) out.push({ path: at('person', ref), message: `"${ref}" is not one of this class's tables` });
    }

    const starts = entry.then === 'bundle' ? entry.tables.slice(0, 1) : entry.tables;
    for (const start of starts) {
      if (!tables.has(start)) continue;
      const issue = pathIssue(tables, start, entry.keep.from);
      if (issue !== null) out.push({ path: at('keep', 'from'), message: `from "${start}": ${issue}` });
    }

    if (entry.then === 'empty' && entry.empties === undefined) out.push({ path: at('empties'), message: 'a class that empties its rows says which columns' });
    if (entry.then !== 'empty' && entry.empties !== undefined) out.push({ path: at('empties'), message: `only a class whose "then" is "empty" names columns to empty` });
    (entry.empties ?? []).forEach((ref, e) => {
      const holders = entry.tables.flatMap((name) => tables.get(name)?.columns.filter((column) => column.ref === ref) ?? []);
      if (holders.length === 0) out.push({ path: at('empties', e), message: `no table of this class has a column "${ref}"` });
      else if (holders.some((column) => column.nullable !== true || column.role === 'pk')) out.push({ path: at('empties', e), message: `"${ref}" cannot be emptied: it must allow no value on every table of this class` });
    });
  });
  return out;
}
