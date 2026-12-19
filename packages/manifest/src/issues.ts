// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A ROW ISSUED WHEN ANOTHER MOVES (`issues`, plan 92 LA32).
 *
 * One top-level list. Each entry says: when a column of a watched table
 * moves into one of some values (an enrolment's `certificate_due` turning 1),
 * make one row of another table for it (its certificate), once per watched
 * row, as Adminium — never a person, never a rule the owner may delete:
 *
 * ```json
 * "issues": [{
 *   "key": "certificate",
 *   "when": { "table": "enrolments", "column": "certificate_due", "to": [1] },
 *   "where": [{ "column": "course_id.certificate_on", "in": [true] }],
 *   "make": "certificates",
 *   "link": "enrolment_id",
 *   "values": {
 *     "person_id": { "from": "person_id" },
 *     "course_id": { "from": "course_id" },
 *     "title": { "from": "course_id.title" },
 *     "issued_on": { "today": true },
 *     "expires_on": { "today": true, "months": "course_id.certificate_months" }
 *   }
 * }]
 * ```
 *
 *  - `when`: the watched column, and the values it moves into. Heard from
 *    any door, a total worked out after a save (`announce`) included; a row
 *    made already holding one is heard too.
 *  - `where`: more of the watched row (or one link further) that must hold,
 *    each a value among some, at the move and again when the row is made.
 *  - `make` and `link`: the table made, and its column naming the watched
 *    row (a link to it). A watched row that already has one makes none.
 *  - `per` (0.4.1): one made row per distinct value of these columns of it,
 *    as `values` gives them, in place of one per watched row: a member's
 *    course in a month, made by the first lesson completed, found again by
 *    the next. The made table keeps them unique (a `unique` set of exactly
 *    these columns), so two first completions at once make one row. `link`
 *    is then optional: the watched row that made it first.
 *  - a value `monthOf`: the first day of the month a date (or moment) of the
 *    watched row falls in, on the venue's calendar.
 *  - `values`: what the made row is given: a column of the watched row or of
 *    the row a link of it names (`from`), or today on the venue's calendar
 *    (`today`), so many months on (`months`, read from a whole-number
 *    column; empty: no date). The made table's own rules do the rest: its
 *    code (`rules.code`), its stamps.
 *
 * Pure, and nothing imported from the manifest's own schema file.
 */
import { z } from 'zod';

import { refSchema, type ReferenceIssue } from './refs.js';
import { settledUntold, settledUntoldMessage } from './settled.js';

/** The most entries one app declares, and values one entry gives. */
export const ISSUES_MAX = 8;
export const ISSUE_VALUES_MAX = 16;

/** A column of the watched row, or `<link column>.<column>` of the row it names. */
const pathSchema = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/, 'a column, or <link column>.<column>');
const scalar = z.union([z.string().max(256), z.number(), z.boolean()]);

const issueValueSchema = z.union([
  z.object({ from: pathSchema }).strict(),
  z.object({ today: z.literal(true), months: pathSchema.optional() }).strict(),
  /** The first day of the month a date (or moment) of the watched row falls in, on the venue's calendar. */
  z.object({ monthOf: pathSchema }).strict(),
]);
export type IssueValue = z.infer<typeof issueValueSchema>;

export const issueSchema = z
  .object({
    key: z.string().regex(/^[a-z][a-z0-9-]*$/, 'a key is lower-case words joined by hyphens').max(60),
    when: z.object({ table: refSchema, column: refSchema, to: z.array(scalar).min(1).max(8) }).strict(),
    where: z.array(z.object({ column: pathSchema, in: z.array(scalar).min(1).max(8) }).strict()).min(1).max(4).optional(),
    make: refSchema,
    /** The made table's link to the watched row; optional with `per` (the watched row that made it first). */
    link: refSchema.optional(),
    /** One made row per distinct value of these of its columns (each given by `values`), not one per watched row. */
    per: z.array(refSchema).min(1).max(4).optional(),
    values: z.record(refSchema, issueValueSchema).refine((values) => Object.keys(values).length <= ISSUE_VALUES_MAX, { message: `at most ${String(ISSUE_VALUES_MAX)} values` }),
  })
  .strict();
export type Issue = z.infer<typeof issueSchema>;

export const issuesSchema = z.array(issueSchema).min(1).max(ISSUES_MAX);

interface ColumnShape {
  ref: string;
  type?: string | undefined;
  references?: string | undefined;
  nullable?: boolean | undefined;
  role?: string | undefined;
  unique?: boolean | undefined;
  rules?: Readonly<Record<string, unknown>> | undefined;
}
interface TableShape {
  ref: string;
  columns: readonly ColumnShape[];
  unique?: readonly (readonly string[])[] | undefined;
}

/** The column a path names, or why it names none: a column of `table`, or one link further. */
export function issuePathColumn(tables: ReadonlyMap<string, TableShape>, table: string, path: string): ColumnShape | string {
  const [first, second] = path.split('.') as [string, string | undefined];
  const here = tables.get(table);
  const column = here?.columns.find((one) => one.ref === first);
  if (column === undefined) return `"${table}" has no column "${first}"`;
  if (second === undefined) return column;
  if (column.type !== 'fk' || column.references === undefined) return `"${table}.${first}" is not a link`;
  const further = tables.get(column.references)?.columns.find((one) => one.ref === second);
  return further ?? `"${column.references}" has no column "${second}"`;
}

const DATES: ReadonlySet<string> = new Set(['date', 'timestamptz']);
const WHOLE: ReadonlySet<string> = new Set(['int', 'bigint']);

/** Every problem of the app's `issues`, each at its place. */
export function issueIssues(issues: readonly Issue[] | undefined, schemaTables: readonly TableShape[]): ReferenceIssue[] {
  if (issues === undefined) return [];
  const out: ReferenceIssue[] = [];
  const tables = new Map(schemaTables.map((table) => [table.ref, table]));
  const keys = new Set<string>();
  issues.forEach((entry, i) => {
    const at = (...rest: (string | number)[]): (string | number)[] => ['issues', i, ...rest];
    if (keys.has(entry.key)) out.push({ path: at('key'), message: `"${entry.key}" is declared twice` });
    keys.add(entry.key);
    const watched = tables.get(entry.when.table);
    const made = tables.get(entry.make);
    if (watched === undefined) out.push({ path: at('when', 'table'), message: `"${entry.when.table}" is not a table of this app` });
    else if (!watched.columns.some((column) => column.ref === entry.when.column)) out.push({ path: at('when', 'column'), message: `"${entry.when.table}" has no column "${entry.when.column}"` });
    // A total settled after a save is heard only of a formula over it that is announced: a row is never issued otherwise.
    else if (settledUntold(watched.columns, entry.when.column)) out.push({ path: at('when', 'column'), message: settledUntoldMessage(entry.when.table, entry.when.column) });
    if (made === undefined) {
      out.push({ path: at('make'), message: `"${entry.make}" is not a table of this app` });
      return;
    }
    if (entry.make === entry.when.table) out.push({ path: at('make'), message: 'a row is issued for a row of another table' });
    if (entry.link === undefined) {
      if (entry.per === undefined) out.push({ path: at('link'), message: 'a row issued once per watched row names it (link); or say which columns make it one of its own (per)' });
    } else {
      const link = made.columns.find((column) => column.ref === entry.link);
      if (link === undefined) out.push({ path: at('link'), message: `"${entry.make}" has no column "${entry.link}"` });
      else if (link.type !== 'fk' || link.references !== entry.when.table) out.push({ path: at('link'), message: `"${entry.make}.${entry.link}" must link to "${entry.when.table}": it names the row each one is issued for` });
      if (Object.prototype.hasOwnProperty.call(entry.values, entry.link)) out.push({ path: at('values', entry.link), message: `"${entry.link}" names the watched row, which Adminium writes` });
    }
    if (entry.per !== undefined) {
      // Found again by the values it is given: each column one of them, and the set kept unique, so a race makes one row.
      if (new Set(entry.per).size !== entry.per.length) out.push({ path: at('per'), message: 'a column is named once' });
      entry.per.forEach((ref, p) => {
        if (!Object.prototype.hasOwnProperty.call(entry.values, ref)) out.push({ path: at('per', p), message: `"${ref}" is not one of the values the row is given, so it could not be found again by it` });
      });
      const wanted = [...entry.per].sort().join('|');
      const sets = [...(made.unique ?? []).map((set) => [...set]), ...made.columns.filter((column) => column.unique === true).map((column) => [column.ref])];
      if (!sets.some((set) => [...set].sort().join('|') === wanted)) {
        out.push({ path: at('per'), message: `"${entry.make}" keeps no unique set of exactly ${entry.per.map((ref) => `"${ref}"`).join(', ')}: add it (unique), so two rows made at once are one` });
      }
    }
    if (watched === undefined) return;
    (entry.where ?? []).forEach((condition, w) => {
      const found = issuePathColumn(tables, entry.when.table, condition.column);
      if (typeof found === 'string') out.push({ path: at('where', w, 'column'), message: found });
    });
    for (const [ref, value] of Object.entries(entry.values)) {
      const target = made.columns.find((column) => column.ref === ref);
      if (target === undefined) {
        out.push({ path: at('values', ref), message: `"${entry.make}" has no column "${ref}"` });
        continue;
      }
      if (target.role === 'pk') out.push({ path: at('values', ref), message: `"${ref}" is the key of the row made, which its table decides` });
      if ('from' in value) {
        const found = issuePathColumn(tables, entry.when.table, value.from);
        if (typeof found === 'string') out.push({ path: at('values', ref, 'from'), message: found });
        continue;
      }
      if ('monthOf' in value) {
        const found = issuePathColumn(tables, entry.when.table, value.monthOf);
        if (typeof found === 'string') out.push({ path: at('values', ref, 'monthOf'), message: found });
        else if (!DATES.has(found.type ?? '')) out.push({ path: at('values', ref, 'monthOf'), message: `"${value.monthOf}" is not a date or a moment, so it falls in no month` });
        if (target.type !== 'date') out.push({ path: at('values', ref), message: `"${entry.make}.${ref}" is not a date: "monthOf" writes the month's first day` });
        continue;
      }
      if (!DATES.has(target.type ?? '')) out.push({ path: at('values', ref), message: `"${entry.make}.${ref}" is not a date: "today" writes a day` });
      if (value.months !== undefined) {
        const found = issuePathColumn(tables, entry.when.table, value.months);
        if (typeof found === 'string') out.push({ path: at('values', ref, 'months'), message: found });
        else if (!WHOLE.has(found.type ?? '')) out.push({ path: at('values', ref, 'months'), message: `"${value.months}" is not a whole number of months` });
        else if (target.nullable !== true) out.push({ path: at('values', ref), message: `"${entry.make}.${ref}" is empty when there are no months: it must allow no value` });
      }
    }
  });
  return out;
}
