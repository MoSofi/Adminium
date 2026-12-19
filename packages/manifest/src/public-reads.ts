// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN ADD-ON'S ROWS READ BY THE PERSON WHOSE OWN ROW OF THE APP LINKS THEM.
 *
 * An affiliate signs in to the app and reads their own Earnings lines: the
 * lines are the add-on's, the affiliate row is the app's, and the app's row
 * names the add-on's payee (`affiliates.payee_id`, an `addOnLink`). Two words
 * make it, one on each side, and neither reads without the other:
 *
 *  - the ADD-ON opts a table in (`publicRead`): the one link a public reader
 *    reaches its rows by (`via`, its foreign key to another of its tables:
 *    the payee), and the columns such a reader may see at most. It knows which
 *    link says whose a row is, and what a payee may see of their own line;
 *  - the APP reads it (`publicReads`): through which of its tables, by which
 *    of that table's links into the add-on (`through.link`), and what it shows.
 *
 * At run time a row is read only where the session reads the app's row (the
 * entry on `through.table` on the app's key, its claim and every condition of
 * it, read again at each request) and that row's link names the same row the
 * add-on's `via` does. Read only: nothing is written through it. A table of
 * its own, never one of the app's `publicAccess` entries: an app may have a
 * table of the same short name, whose rules are not these rows'.
 */
import { z } from 'zod';

import { CUSTOMER_KEY, ENTRY_NAME_PATTERN } from './public-access.js';
import { refSchema, type ReferenceIssue } from './refs.js';

const addOnKey = z.string().regex(/^[a-z][a-z0-9-]{1,79}$/, 'an add-on key');

/** On an add-on's table: what a person whose app row links it may read of it. */
export const publicReadSchema = z
  .object({
    /** The table's foreign key to another of the add-on's tables: the one link a reader reaches a row by (a line's payee). */
    via: refSchema,
    /** The columns a public read may show, at most. */
    columns: z.array(refSchema).min(1).max(32),
  })
  .strict();
export type PublicRead = z.infer<typeof publicReadSchema>;

/** On an app: a read of an add-on's table, through the app's own row the session reads. */
export const publicReadEntrySchema = z
  .object({
    addOn: addOnKey,
    /** The add-on's table, by its own short name. */
    table: refSchema,
    /** What a reader is shown: of the add-on's `publicRead.columns`. */
    select: z.array(refSchema).min(1).max(32),
    through: z
      .object({
        /** The app's table whose row the session reads (an affiliate's own). */
        table: refSchema,
        /** That table's link into the add-on (`rules.addOnLink`): the row the add-on's `via` names too. */
        link: refSchema,
        /** The add-on table's link that must name the same row (its `publicRead.via`). */
        via: refSchema,
        /** The entry on `table` that reads the session's row, when more than one reads it. */
        entry: z.string().regex(ENTRY_NAME_PATTERN).optional(),
      })
      .strict(),
  })
  .strict();
export type PublicReadEntry = z.infer<typeof publicReadEntrySchema>;

export const publicReadsSchema = z.array(publicReadEntrySchema).min(1).max(16);

interface ColumnShape {
  ref: string;
  type?: string | undefined;
  references?: string | undefined;
  secret?: boolean | undefined;
  rules?: Readonly<Record<string, unknown>> | undefined;
}
interface TableShape {
  ref: string;
  columns: readonly ColumnShape[];
  publicRead?: PublicRead | undefined;
}
interface EntryShape {
  table: string;
  key?: string | undefined;
  name?: string | undefined;
  kind?: string | undefined;
  methods: readonly string[];
  claim?: unknown;
  claimedBy?: unknown;
  visibleWith?: unknown;
  writable?: readonly string[] | undefined;
  writableValues?: Readonly<Record<string, unknown>> | undefined;
  defaults?: Readonly<Record<string, unknown>> | undefined;
}

/** The entry on the app's key that reads the session's own row of `table` (the one named, else the only one). */
export function publicReadParentIndex(entries: readonly EntryShape[], through: PublicReadEntry['through']): number {
  const reads = entries
    .map((entry, i) => [entry, i] as const)
    .filter(([entry]) => entry.table === through.table && (entry.key ?? CUSTOMER_KEY) === CUSTOMER_KEY && entry.methods.includes('GET') && entry.kind !== 'availability');
  const named = through.entry === undefined ? reads : reads.filter(([entry]) => entry.name === through.entry);
  return named.length === 1 ? named[0]![1] : -1;
}

/** Every problem of an app's reads of add-on tables, each at its place. */
export function publicReadsIssues(
  reads: readonly PublicReadEntry[] | undefined,
  ctx: { tables: readonly TableShape[]; entries: readonly EntryShape[]; addOns: ReadonlySet<string> },
): ReferenceIssue[] {
  if (reads === undefined) return [];
  const out: ReferenceIssue[] = [];
  const seen = new Set<string>();
  reads.forEach((read, i) => {
    const at = (...rest: (string | number)[]) => ['publicReads', i, ...rest];
    if (!ctx.addOns.has(read.addOn)) out.push({ path: at('addOn'), message: `"${read.addOn}" is not an add-on this app names: add it to addOns.requires or addOns.suggests` });
    const pair = `${read.addOn}/${read.table}/${read.through.table}`;
    if (seen.has(pair)) out.push({ path: at('table'), message: `"${read.table}" of "${read.addOn}" is read through "${read.through.table}" twice` });
    seen.add(pair);
    if (new Set(read.select).size !== read.select.length) out.push({ path: at('select'), message: 'a column is shown once' });
    const table = ctx.tables.find((one) => one.ref === read.through.table);
    if (table === undefined) {
      out.push({ path: at('through', 'table'), message: `"${read.through.table}" is not a table of this app` });
      return;
    }
    const link = table.columns.find((column) => column.ref === read.through.link);
    const linked = (link?.rules?.['addOnLink'] as { addOn?: string } | undefined)?.addOn;
    if (link === undefined) out.push({ path: at('through', 'link'), message: `"${read.through.table}" has no column "${read.through.link}"` });
    else if (linked !== read.addOn) out.push({ path: at('through', 'link'), message: `"${read.through.table}.${read.through.link}" is not a link to a table of "${read.addOn}" (rules.addOnLink): a reader reaches the add-on's rows only by the app's own link into it` });
    const parent = publicReadParentIndex(ctx.entries, read.through);
    if (parent === -1) {
      out.push({
        path: at('through', read.through.entry === undefined ? 'table' : 'entry'),
        message: read.through.entry === undefined ? `no one entry reads "${read.through.table}" on the app's key: name it (through.entry)` : `no entry named "${read.through.entry}" reads "${read.through.table}" on the app's key`,
      });
      return;
    }
    const entry = ctx.entries[parent]!;
    // A row anyone reads is nobody's own: its link would hand every reader every row it names.
    if (entry.claim === undefined && entry.claimedBy === undefined && entry.visibleWith === undefined) {
      out.push({ path: at('through', 'table'), message: `the entry that reads "${read.through.table}" is open to anyone: an add-on's rows are read through a signed-in person's own row (claim, claimedBy or visibleWith)` });
    }
    // The link is what the rows are read by: a browser that could write it would point its row at another's rows.
    ctx.entries.forEach((other, j) => {
      if (other.table !== read.through.table) return;
      const writes = (other.writable ?? []).includes(read.through.link) || Object.prototype.hasOwnProperty.call(other.writableValues ?? {}, read.through.link) || Object.prototype.hasOwnProperty.call(other.defaults ?? {}, read.through.link);
      if (writes) out.push({ path: ['publicAccess', j, 'writable'], message: `"${read.through.table}.${read.through.link}" is the link an add-on's rows are read by (publicReads ${String(i)}), so no browser writes it` });
    });
  });
  return out;
}

/** Every problem of an add-on's own `publicRead`s, of its tables. */
export function publicReadIssues(tables: readonly TableShape[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  tables.forEach((table, t) => {
    const read = table.publicRead;
    if (read === undefined) return;
    const at = (...rest: (string | number)[]) => ['requiredSchema', 'tables', t, 'publicRead', ...rest];
    const via = table.columns.find((column) => column.ref === read.via);
    if (via === undefined) out.push({ path: at('via'), message: `"${table.ref}" has no column "${read.via}"` });
    else if (via.type !== 'fk' || via.references === undefined || via.references === table.ref || !tables.some((other) => other.ref === via.references)) {
      out.push({ path: at('via'), message: `"${table.ref}.${read.via}" is not a link to another of this add-on's tables: a reader reaches a row only by the row it names (a line's payee)` });
    }
    if (new Set(read.columns).size !== read.columns.length) out.push({ path: at('columns'), message: 'a column is listed once' });
    read.columns.forEach((ref, c) => {
      const column = table.columns.find((one) => one.ref === ref);
      if (column === undefined) out.push({ path: at('columns', c), message: `"${table.ref}" has no column "${ref}"` });
      else if (column.secret === true) out.push({ path: at('columns', c), message: `"${table.ref}.${ref}" is a secret: no response carries it` });
    });
  });
  return out;
}

/** Whether a read's columns are the add-on's to show: each of `select` among what the table opts in. */
export function publicReadFits(read: Pick<PublicReadEntry, 'select' | 'through'>, opted: PublicRead | undefined): string | null {
  if (opted === undefined) return 'the add-on does not let this table be read by the public (publicRead)';
  if (read.through.via !== opted.via) return `the add-on's rows are read by "${opted.via}" only, not "${read.through.via}"`;
  const outside = read.select.filter((column) => !opted.columns.includes(column));
  return outside.length === 0 ? null : `the add-on does not let ${outside.map((column) => `"${column}"`).join(', ')} be read by the public`;
}
