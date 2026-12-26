// SPDX-License-Identifier: MIT
/**
 * A PERSON'S DETAILS ON THE ROWS A POSTING MADE: `holdsPeople` ON A LEDGER'S
 * ACTION, AND A `people` COPY THAT NAMES THE POSTING.
 *
 * An app hands an order to an add-on, and the add-on's own rows then hold the
 * customer's name, address and number. Which columns those are is the add-on's
 * to say, once, for every app: the action's `holdsPeople` lists its tables,
 * each with the columns that are the person's, or `"delete"` for a table whose
 * rows go whole (a photo at the door, a signature). The app says only that a
 * posting carries its people: `{ "posting": "van" }` among the copies of a
 * `people` entry.
 *
 * The rows are found by the receipts of the person's own rows, never by a name
 * or an address: a table the action adds rows to carries `receipt_id`, and
 * every other listed table is reached by its own links to a listed one.
 *
 * What each manifest can see of it alone is checked here, and whether the two
 * fit where both are at hand ({@link postedCopyMisfits}).
 *
 * Pure: no I/O, and nothing imported from the manifest's own schema file.
 */
import { z } from 'zod';

import { refSchema, type ReferenceIssue } from './refs.js';

/** The most tables one action lists, and columns of one of them. */
export const HOLDS_PEOPLE_TABLES_MAX = 8;
export const HOLDS_PEOPLE_COLUMNS_MAX = 24;
/** What a table says whose rows go whole. */
export const HOLDS_PEOPLE_DELETE = 'delete';

export const holdsPeopleSchema = z
  .record(
    refSchema,
    z.union([
      z.literal(HOLDS_PEOPLE_DELETE),
      z
        .array(refSchema)
        .max(HOLDS_PEOPLE_COLUMNS_MAX)
        .refine((columns) => new Set(columns).size === columns.length, { message: 'a column is listed once' }),
    ]),
  )
  .refine((tables) => Object.keys(tables).length >= 1 && Object.keys(tables).length <= HOLDS_PEOPLE_TABLES_MAX, { message: `an action lists 1 to ${String(HOLDS_PEOPLE_TABLES_MAX)} tables that hold people` });
export type HoldsPeople = z.infer<typeof holdsPeopleSchema>;

/** A copy of the person on the rows a posting of the app made: what of them is theirs, the add-on says. */
export const postedCopySchema = z
  .object({
    posting: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'the id of a posting'),
    /** The table whose posting it is; needed only when two tables have a posting of that id. */
    table: refSchema.optional(),
  })
  .strict();
export type PostedCopy = z.infer<typeof postedCopySchema>;

/** Whether a copy names a posting. */
export const isPostedCopy = (copy: object): copy is PostedCopy => 'posting' in copy;

interface PeopleColumn {
  ref: string;
  type: string;
  role?: string | undefined;
  nullable?: boolean | undefined;
  unique?: boolean | undefined;
  references?: string | undefined;
  rules?: Readonly<Record<string, unknown>> | undefined;
}
interface PeopleTable {
  ref: string;
  columns: readonly PeopleColumn[];
  states?: { column: string } | undefined;
  keep?: unknown;
  holders?: unknown;
}

/** The listed tables a posting's rows are reached in: those that carry a receipt first, then the ones linked to a table reached before. */
function reached(holds: HoldsPeople, tables: ReadonlyMap<string, PeopleTable>, first: ReadonlySet<string>): Set<string> {
  const out = new Set(Object.keys(holds).filter((ref) => first.has(ref)));
  for (let grew = true; grew; ) {
    grew = false;
    for (const ref of Object.keys(holds)) {
      if (out.has(ref) || tables.get(ref)?.columns.some((column) => column.type === 'fk' && column.references !== undefined && column.references !== ref && out.has(column.references)) !== true) continue;
      out.add(ref);
      grew = true;
    }
  }
  return out;
}

/** Why a column cannot be emptied with a person, or null. */
function unblankable(table: PeopleTable, ref: string): string | null {
  const column = table.columns.find((one) => one.ref === ref);
  const at = `"${table.ref}.${ref}"`;
  if (column === undefined) return `"${table.ref}" has no column "${ref}"`;
  if (column.role === 'pk') return `${at} is the row's key, which stays`;
  if (column.type === 'fk') return `${at} is a link, which stays: list the table it leads to if that holds the person`;
  if (table.states?.column === ref) return `${at} keeps the row's state, which stays`;
  for (const rule of ['formula', 'rollup', 'sequence', 'code'] as const) if (column.rules?.[rule] !== undefined) return `${at} is decided by its ${rule} rule, so nothing empties it: list the columns it is made of`;
  if (column.nullable !== true && column.type !== 'text' && column.type !== 'json' && column.type !== 'bool') return `${at} may not be empty and is no text, so an erasure could not empty it: make it nullable`;
  return null;
}

/** Everything wrong with an action's `holdsPeople` that the add-on's manifest can see. */
export function holdsPeopleIssues(holds: HoldsPeople, ctx: { action: string; tables: ReadonlyMap<string, PeopleTable>; receipts: string; inserts: (table: string) => boolean }): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const first = new Set(Object.keys(holds).filter((ref) => ctx.inserts(ref)));
  const found = reached(holds, ctx.tables, first);
  for (const [ref, columns] of Object.entries(holds)) {
    const table = ctx.tables.get(ref);
    if (table === undefined) {
      out.push({ path: [ref], message: `"${ref}" is not one of this add-on's own tables` });
      continue;
    }
    if (ref === ctx.receipts) {
      out.push({ path: [ref], message: `"${ref}" is the receipt table: it names rows by their number and holds nobody` });
      continue;
    }
    if (!found.has(ref)) out.push({ path: [ref], message: `no row of "${ref}" is reached: the action "${ctx.action}" adds none there, and it links to no listed table that is reached` });
    if (table.keep !== undefined) out.push({ path: [ref], message: `the law keeps the rows of "${ref}" (keep), so they are not listed as emptied` });
    if (table.holders !== undefined) {
      // Who is on such a row, and when it may lose them, is said there: listed here too, one row would be found twice, and emptied while it is worth something.
      if (columns === HOLDS_PEOPLE_DELETE || columns.length > 0) out.push({ path: [ref], message: `"${ref}" says itself who holds its rows (holders), and is emptied by that: list it with no columns, as the way to what links to it, or leave it out` });
      continue;
    }
    if (columns === HOLDS_PEOPLE_DELETE) {
      // A row somebody links to, or adds up, does not simply go.
      for (const other of ctx.tables.values()) {
        const link = other.columns.find((column) => column.type === 'fk' && column.references === ref);
        if (link !== undefined) out.push({ path: [ref], message: `"${other.ref}.${link.ref}" links to "${ref}", so its rows cannot go whole: list the columns that hold the person` });
        const total = other.columns.find((column) => (column.rules?.['rollup'] as { from?: unknown } | undefined)?.from === ref);
        if (total !== undefined) out.push({ path: [ref], message: `"${other.ref}.${total.ref}" adds up the rows of "${ref}", so they cannot go whole: list the columns that hold the person` });
      }
      continue;
    }
    if (columns.length === 0 && !Object.keys(holds).some((other) => other !== ref && ctx.tables.get(other)?.columns.some((column) => column.type === 'fk' && column.references === ref) === true)) {
      out.push({ path: [ref], message: `"${ref}" lists no column, and no listed table is reached through it: name what of its rows is the person's, or leave it out` });
    }
    columns.forEach((column, c) => {
      const why = unblankable(table, column);
      if (why !== null) out.push({ path: [ref, c], message: why });
    });
    // What the add-on itself calls personal is never forgotten here.
    for (const column of table.columns) {
      if (column.rules?.['personal'] === true && !columns.includes(column.ref) && unblankable(table, column.ref) === null) out.push({ path: [ref], message: `"${ref}.${column.ref}" is marked personal and is not listed: an erasure would leave it` });
    }
  }
  return out;
}

interface PostingTable {
  ref: string;
  postings?: readonly { id: string; into: { addOn: string; ledger: string; action: string }; via?: string | undefined }[] | undefined;
  columns?: readonly { ref: string; type: string; references?: string | undefined }[] | undefined;
}

/** The app's tables with a posting of that id (the one the copy names, when it names one). */
export const postedCopyTables = <T extends PostingTable>(copy: PostedCopy, tables: readonly T[]): T[] => tables.filter((table) => (copy.table === undefined || copy.table === table.ref) && (table.postings ?? []).some((posting) => posting.id === copy.posting));

/** Everything wrong with a copy that names a posting, as far as the app's manifest can see. `reaching`: the app's tables that reach the person. */
export function postedCopyIssues(copy: PostedCopy, ctx: { person: string; tables: readonly PostingTable[]; reaching: ReadonlySet<string> }): ReferenceIssue[] {
  if (copy.table !== undefined && !ctx.tables.some((table) => table.ref === copy.table)) return [{ path: ['table'], message: `"${copy.table}" is not a table of this app` }];
  const found = postedCopyTables(copy, ctx.tables);
  if (found.length === 0) return [{ path: ['posting'], message: copy.table === undefined ? `no table of this app has a posting "${copy.posting}"` : `"${copy.table}" has no posting "${copy.posting}"` }];
  if (found.length > 1) return [{ path: ['posting'], message: `${found.map((table) => `"${table.ref}"`).join(' and ')} have a posting "${copy.posting}" each: say whose is meant ("table")` }];
  const table = found[0]!;
  if (!ctx.reaching.has(table.ref) && !(table.columns ?? []).some((column) => column.type === 'fk' && column.references !== undefined && ctx.reaching.has(column.references))) {
    return [{ path: ['posting'], message: `"${table.ref}" does not reach the person: it is not "${ctx.person}" or one of this entry's copy tables, and links to none of them` }];
  }
  return [];
}

/**
 * Each posting an app says carries its people, whose action says nothing of
 * them: an erasure would pass the add-on's rows by, so the two are not
 * installed together. An add-on that is not at hand is left out.
 */
export function postedCopyMisfits(
  app: { people?: readonly { table: string; copies?: readonly object[] | undefined }[] | undefined; requiredSchema?: { tables: readonly PostingTable[] } | undefined },
  addOn: (key: string) => { name: string; ledgers: readonly { id: string; actions: Readonly<Record<string, { holdsPeople?: unknown }>> }[] } | null | undefined,
): { table: string; posting: string; addOn: string; message: string }[] {
  const out: { table: string; posting: string; addOn: string; message: string }[] = [];
  for (const entry of app.people ?? []) {
    for (const copy of (entry.copies ?? []).filter(isPostedCopy)) {
      for (const table of postedCopyTables(copy, app.requiredSchema?.tables ?? [])) {
        const into = table.postings!.find((posting) => posting.id === copy.posting)!.into;
        const other = addOn(into.addOn);
        if (other === null || other === undefined) continue;
        const action = other.ledgers.find((ledger) => ledger.id === into.ledger)?.actions[into.action];
        if (action === undefined || action.holdsPeople !== undefined) continue;
        out.push({ table: table.ref, posting: copy.posting, addOn: into.addOn, message: `${other.name} does not say which of its rows hold the people "${table.ref}" hands to it, so erasing somebody would leave their details there: it needs a newer version of ${other.name}` });
      }
    }
  }
  return out;
}
