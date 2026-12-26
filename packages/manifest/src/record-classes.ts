// SPDX-License-Identifier: MIT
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
 *    row is never due. With `while`, a list of what holds a person (a running
 *    membership, a pack not used up), the rows are kept as long as one of them
 *    does, and `n` days after the last of it ended, or after `from` if that is
 *    later: a row is never younger than the period when it goes;
 *  - `then`: `delete`, `empty` (blank the `empties` columns and keep the row),
 *    or `bundle` (the app's leave year, deleted whole by the leave engine's own
 *    step). The owner may change the period, never this;
 *  - `law`: the law keeps these rows, so an erasure leaves them until the
 *    period ends.
 *
 * A `delete` or `empty` class is swept table by table, so `from` must resolve
 * on each of its tables. A `bundle` is decided as one unit, so it resolves on
 * the first.
 *
 * A CLASS WITH `while` DELETES WHAT PEOPLE WROTE ABOUT PEOPLE, by a day nobody
 * wrote on the row, so what a slip could cost is refused at install: it takes no
 * table that anything else counts, sells, prints or links to (see
 * {@link looseTableIssues}), none the law keeps, and no list that leaves a
 * running membership out (`held-by.ts`).
 */
import { z } from 'zod';

import { HELD_BY_MAX, heldByIssues, heldBySchema, type HoldingMemberships } from './held-by.js';
import { KEPT_BY_LAW_REASONS } from './people.js';
import { labelsSchema, refSchema, tableIndex, type ColumnShape as RefColumn, type ReferenceIssue } from './refs.js';

/** The most classes one app declares, and tables one class holds. */
export const RECORD_CLASSES_MAX = 32;
export const RECORD_CLASS_TABLES_MAX = 24;

/** The shortest a class with `while` keeps its rows once nothing holds their person: a card that fails on a Friday is paid on Monday. */
export const RECORD_CLASS_WHILE_DAYS_MIN = 7;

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
        /** What holds a person: their rows stay while one of these does, and the period starts at its end. */
        while: z.array(heldBySchema).min(1).max(HELD_BY_MAX).optional(),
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

/** What a class is judged against beside the tables: the rest of the manifest, and the memberships it keeps. */
export interface RecordClassDocument {
  memberships?: readonly HoldingMemberships[] | undefined;
  [block: string]: unknown;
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
export function recordClassIssues(classes: readonly RecordClass[] | undefined, schemaTables: readonly TableShape[], document: RecordClassDocument = {}): ReferenceIssue[] {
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

    if (entry.keep.while !== undefined) {
      if (entry.then === 'bundle') out.push({ path: at('then'), message: 'a bundle is a person\'s year, over when the year is: it is not kept "while" something holds them' });
      if (entry.law !== undefined) out.push({ path: at('law'), message: 'what the law keeps is kept for the law\'s time, whoever left: leave "while" out' });
      if (entry.keep.unit === 'days' && entry.keep.n < RECORD_CLASS_WHILE_DAYS_MIN) out.push({ path: at('keep', 'n'), message: `at least ${String(RECORD_CLASS_WHILE_DAYS_MIN)} days: somebody whose membership lapses over a weekend would lose their rows before they are back` });
      const links = new Set<string>();
      for (const ref of entry.tables) {
        const table = tables.get(ref);
        if (table === undefined) continue;
        const link = table.columns.find((column) => column.ref === entry.person?.[ref]);
        if (entry.person === undefined || link === undefined || link.type !== 'fk' || link.references === undefined) out.push({ path: at('person'), message: `rows kept "while" something holds their person say who that is: a link of "${ref}" to the app's people` });
        else links.add(link.references);
        if (entry.keep.while.some((one) => one.table === ref)) out.push({ path: at('keep', 'while'), message: `"${ref}" is what goes, so it holds nobody` });
        for (const message of looseTableIssues(ref, schemaTables, document)) out.push({ path: at('tables', entry.tables.indexOf(ref)), message });
      }
      if (links.size > 1) out.push({ path: at('person'), message: 'the rows of one class with "while" are about the same people: every "person" links to one table' });
      const [people] = links;
      if (people !== undefined && links.size === 1) out.push(...heldByIssues(entry.keep.while, people, document.memberships, tableIndex(schemaTables as readonly (TableShape & { columns: readonly RefColumn[] })[]), (...rest) => at('keep', 'while', ...rest)));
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

/** The words a table may carry whose rows go by themselves once nothing holds their person: every other is refused, a later one too until it is listed here. */
const LOOSE_TABLE_WORDS: ReadonlySet<string> = new Set(['ref', 'label', 'labelPlural', 'columns', 'keyField', 'unique', 'indexes', 'module', 'belongs', 'private', 'access', 'history', 'readLog', 'removal', 'exclude']);
/** The rules a column of one may not carry: a number without gaps, the texts an order was placed under, and a file, whose bytes would outlive the row. */
const KEPT_RULES = ['number', 'legalVersion', 'file'] as const;
/** The blocks that may name one: who sees it, where it is shown, and what an app brings with it. */
const LOOSE_BLOCKS: ReadonlySet<string> = new Set(['requiredSchema', 'recordClasses', 'roles', 'pages', 'navGroups', 'navLinks', 'frontends', 'widgets', 'automations', 'seeds', 'sampleData', 'people', 'publicAccess', 'assistant']);
/** The keys under which a block names a table. */
const TABLE_KEYS: ReadonlySet<string> = new Set(['table', 'tables', 'members', 'plans', 'lines', 'parent', 'children', 'child', 'items', 'under', 'into']);

/** Why the rows of a table may not go by themselves, by a day worked out from others: empty when they may. */
function looseTableIssues(ref: string, schemaTables: readonly TableShape[], document: RecordClassDocument): string[] {
  const out: string[] = [];
  const own = schemaTables.find((table) => table.ref === ref);
  for (const [word, value] of Object.entries(own ?? {})) {
    if (value !== undefined && !LOOSE_TABLE_WORDS.has(word)) out.push(word === 'keep' ? `the law keeps "${ref}" ("keep"): its rows do not go with their person` : `"${ref}" carries "${word}": rows that count for something else do not go by themselves`);
  }
  for (const column of own?.columns ?? []) {
    const rules = ((column as { rules?: unknown }).rules ?? {}) as Record<string, unknown>;
    if (column.type === 'money') out.push(`"${ref}.${column.ref}" is money: the books keep it for the law's time`);
    for (const rule of KEPT_RULES) if (rules[rule] !== undefined) out.push(`"${ref}.${column.ref}" carries "${rule}": such a row does not go by itself`);
  }
  for (const table of schemaTables) {
    if (table.ref === ref) continue;
    for (const column of table.columns) {
      if (column.references === ref) out.push(`"${table.ref}.${column.ref}" links to "${ref}": a row that goes would take or strand what hangs on it`);
      else if (namesTable((column as { rules?: unknown }).rules, ref, 'from')) out.push(`"${table.ref}.${column.ref}" is worked out from "${ref}", and would change as its rows go`);
    }
    for (const [word, value] of Object.entries(table)) if (word !== 'columns' && namesTable(value, ref)) out.push(`"${word}" of "${table.ref}" names "${ref}": its rows count for something else`);
  }
  for (const [block, value] of Object.entries(document)) {
    if (!LOOSE_BLOCKS.has(block) && namesTable(value, ref)) out.push(`"${block}" names "${ref}": its rows count for something else, and do not go by themselves`);
  }
  return out;
}

/** Whether a value names the table under a key that holds tables. */
function namesTable(value: unknown, ref: string, more?: string): boolean {
  if (Array.isArray(value)) return value.some((one) => namesTable(one, ref, more));
  if (typeof value !== 'object' || value === null) return false;
  return Object.entries(value).some(([key, one]) => ((TABLE_KEYS.has(key) || key === more) && (one === ref || (Array.isArray(one) && one.includes(ref)))) || namesTable(one, ref, more));
}
