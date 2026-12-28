// SPDX-License-Identifier: MIT
/**
 * A PERSON'S COPIES ON OTHER TABLES, ROW BY ROW: which rows of a copy table
 * are theirs, and which columns of each row. The search (`sources.ts`) finds
 * and downloads them with it; the erasure (`erase-rows.ts`) empties them.
 *
 * A row is theirs when one of the person's copies on it is:
 *  - a copy whose link names one of their rows;
 *  - an address copy that holds their address;
 *  - a phone copy that holds one of their phone numbers, on a row that names
 *    nobody. Their numbers are the phone
 *    columns of their own rows and the phone copies already found by a link
 *    or the address. Two numbers are the same when their digits are, or when
 *    one ends with the other's eight or more (a leading 0 or a country code).
 *
 * Or it was ticked by the name on it, by a member of staff (`people-list.ts`).
 *
 * On such a row the columns that are theirs:
 *  - each copy found as above;
 *  - each other copy of the person on the row whose link is empty: nobody
 *    else is named by it (an unlinked enquiry's name, a booking's mobile);
 *  - when nobody else is on the row, every column marked (or guessed)
 *    personal: their own words on it (a stay's note, an enquiry's message).
 *
 * A row that holds nothing of theirs but a number, and names somebody by a
 * link, an address or a name, is that person's alone. Whoever searches by
 * the number finds it, and ticks who is meant (`people-list.ts`).
 *
 * Somebody else is on the row when one of the person's copies links to
 * another row of the people table (a quote sent to Ben and accepted by
 * Marta), or an unlinked address copy holds another address. Then only the
 * copies that are theirs by a link, their address or their number go; the
 * rest of the row is the other person's too.
 *
 * A copy on a table of an add-on the app requires is reached through the
 * app's own link into it (an order line's design): the add-on's rows named
 * by the person's rows of the line's table — their own rows, their rows of
 * a copy table, or the rows linking to either — are theirs, and the copies
 * declared on them are what is theirs of each. Nothing else of such a row:
 * the add-on keeps it, and other people's lines may name it too. A copy
 * with `from` reaches the add-on's rows one or two links further (a design's
 * versions, and their files), the same way.
 *
 * A copy whose `via` is a chain (`path`) is reached through its row's
 * parents: an order line is theirs because its order links to one of their
 * rows. Each link is checked against the database's own foreign keys, and
 * the row is found by one condition that walks them back to their keys
 * (`chainLeadsTo`). A parent link that is empty, or that names another
 * person's row, finds nothing. On such a row only the chained copies are
 * theirs: it names nobody itself, so none of its personal columns go. It is
 * the same source as the table's other copies, one row once.
 *
 * A posting that hands the person to an add-on (`posted`) leads to the rows
 * the add-on made of theirs, by their receipts and by what stands in them
 * (`ledgers/copies-by-receipt.ts`): what the add-on's manifest lists of such a
 * row is theirs, or the whole row. Where somebody else is on it too, only the
 * columns that are theirs, and never the row whole. A row found by a phone
 * number alone is not followed there.
 *
 * Never a key, never a link, never a column another table's link points at,
 * never a secret. Reads only.
 */
import { sharedRowsRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { postedColumns, postedRole, postedRows, theirsOf, type PostedPeople, type TheirSource } from '../ledgers/copies-by-receipt.js';
import type { DeclaredCopy } from '../people/declared.js';
import { foreignKeyOf } from '../public-api/tree-checks.js';
import { rowKeyOf } from '../payments/payables.js';
import type { ErasedRole } from './erase-values.js';
import { isAddress } from './values.js';
import { addressIs, rowsByKey } from './reading.js';

/** One row of a copy table that is the person's, with the columns of it that are theirs. */
export interface TheirCopyRow {
  key: string;
  row: Row;
  /** Each column of theirs on the row, with what it is to them. */
  columns: Map<string, ErasedRole>;
  /** The links on the row that name one of their rows (the download shows them). */
  links: string[];
  /** Found by the number alone, which a household may share: nothing is followed from this row. */
  numberOnly?: true;
  /** Somebody else is on the row too: only `columns` of it are theirs. */
  shared?: true;
  /** An add-on's row made of one of their rows, by its receipt or a link: theirs whoever else has the address on it. */
  tied?: true;
  /** Of `columns`, those a download hands over; left out: all of them. Whose the others are, nobody can say any more. */
  shown?: ReadonlySet<string>;
}

/** One copy table of one people entry: its copies, and the rows that are theirs. */
export interface TheirCopyTable {
  table: ResolvedTable;
  copies: DeclaredCopy[];
  rows: TheirCopyRow[];
  /** An add-on's table whose rows of theirs go whole, rather than being emptied. */
  whole?: true;
}

export interface CopyRowsInput {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  /** The people entry's copies, by the copy table's id (as declared). */
  copies: readonly DeclaredCopy[];
  /** The entry's postings that hand the person to an add-on. */
  posted?: readonly PostedPeople[] | undefined;
  address: string;
  /** Their rows' key values on the people table: what a copy's link points at. */
  pks: readonly unknown[];
  /** Their own rows on the people table, as found: their phone columns give their numbers. */
  ownRows: readonly Row[];
  ownTable: ResolvedTable | null;
  /** The column of it the app names as their number. */
  ownPhone?: string | undefined;
  /** Resolves a copy table by its declared id (null when it is gone). */
  tableOf: (id: string) => ResolvedTable | null;
  /** The most rows a table gives (the search's cap); none for the erasure. */
  limit?: number;
  /** Told each link of an add-on's table to a row of theirs: a row removed while it linked there is theirs in the removed-row history. */
  removed?: ((link: { copyTable: string; via: string; columns: string[]; parentTable: string; parentKeys: string[] }) => void) | undefined;
  /** Where it is noted who else is on an add-on's row (`adminium_shared_rows`), and this database's connection. */
  shared: { meta: MetaDb; connectionId: string };
  /** Rows of a copy table that are theirs by name (`people-list.ts`), by the table's id: a booking with no link back, ticked by the name on it. */
  named?: readonly { table: string; key: string }[] | undefined;
  /** The address those rows hold, which another's row may hold too. */
  known?: string | undefined;
  /** Only what a link leads to: nothing is found by a number their own rows hold. */
  linksOnly?: true;
  /** Whether a row is somebody else's though the address stands on it (`others.ts`): it is left out, and nothing is followed from it. */
  others?: ((tableId: string, key: string) => boolean) | undefined;
}

/** The fewest digits a number has to share at its end to be the same number written another way. */
const SAME_TAIL = 8;
/** The most digits one way of writing a number may add in front: a country code (a number from another country is not it). */
const MOST_IN_FRONT = 3;
/** The fewest digits a phone number has. */
const PHONE_MIN = 7;

/** A phone number's digits, without the leading zeros or a "(0)" after a country code; null when it holds too few to be a number. */
export function phoneDigits(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const digits = String(value).replace(/\(\s*0\s*\)/g, '').replace(/\D+/g, '').replace(/^0+/, '');
  return digits.length >= PHONE_MIN ? digits : null;
}

/** Whether two numbers' digits are the same number: equal, or one ending with eight or more of the other's and at most a country code in front. */
export function samePhone(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= SAME_TAIL && long.length - short.length <= MOST_IN_FRONT && long.endsWith(short);
}

const holdsPhone = (value: unknown, phones: readonly string[]): boolean => {
  const digits = phoneDigits(value);
  return digits !== null && phones.some((one) => samePhone(one, digits));
};

const isSet = (value: unknown): boolean => value !== null && value !== undefined && String(value).trim() !== '';

/** The columns any link of the model starts from or points at. */
export function linkColumnsOf(view: SnapshotView, tableId: string): Set<string> {
  const out = new Set<string>();
  for (const relation of view.model.relations) {
    if (relation.from.tableId === tableId) for (const column of relation.from.columns) out.add(column);
    if (relation.to.tableId === tableId) for (const column of relation.to.columns) out.add(column);
  }
  return out;
}

/** `column in (values)`, a chunk at a time so no engine meets too long a list. */
export function inList(column: string, values: readonly unknown[]): ReturnType<typeof sql<boolean>>[] {
  const out: ReturnType<typeof sql<boolean>>[] = [];
  for (let at = 0; at < values.length; at += 500) {
    out.push(sql<boolean>`${sql.ref(column)} in (${sql.join(values.slice(at, at + 500).map((value) => sql`${value as never}`))})`);
  }
  return out;
}

async function rowsWhere(db: Kysely<SourceDatabase>, table: ResolvedTable, conditions: ReturnType<typeof sql<boolean>>[], limit: number | undefined): Promise<Row[]> {
  if (conditions.length === 0) return [];
  let query = db
    .selectFrom(table.id as never)
    .selectAll()
    .where(sql<boolean>`(${sql.join(conditions, sql` or `)})`);
  if (limit !== undefined) query = query.limit(limit);
  return (await query.execute()) as Row[];
}

/** One link of a copy's chain, as the database holds it: the table it is a column of, the column, and the key of the table it points at. */
export interface ChainStep {
  table: ResolvedTable;
  column: string;
  to: ResolvedTable;
  key: string;
}

/**
 * A chained copy's links, checked against the database's own foreign keys:
 * each to the next table of its path, the last to the person's table, each
 * by a one-column key. Null when one does not hold (a link the operator
 * dropped, a table renamed): such a copy finds nothing, never something else.
 */
export function chainOf(view: SnapshotView, path: NonNullable<DeclaredCopy['path']>, personTable: string, tableOf: (id: string) => ResolvedTable | null): ChainStep[] | null {
  if (path.length === 0) return null;
  const steps: ChainStep[] = [];
  for (const [k, step] of path.entries()) {
    const table = tableOf(step.table);
    const target = foreignKeyOf(view, step.table, step.column);
    const next = k === path.length - 1 ? personTable : path[k + 1]!.table;
    if (table === null || target === null || target.table.id !== next) return null;
    steps.push({ table, column: step.column, to: target.table, key: target.key });
  }
  return steps;
}

/**
 * The condition, on the first table of a chain, that its links lead to one
 * of `keys` on the last table they point at:
 * `order_id in (select id from orders where customer_id in (…))`. A link
 * that is empty matches nothing.
 */
export function chainLeadsTo(steps: readonly ChainStep[], keys: readonly unknown[]): ReturnType<typeof sql<boolean>> {
  const last = steps[steps.length - 1]!;
  const lists = inList(last.column, keys);
  let condition = lists.length === 0 ? sql<boolean>`1 = 0` : sql<boolean>`(${sql.join(lists, sql` or `)})`;
  for (let at = steps.length - 2; at >= 0; at -= 1) {
    const step = steps[at]!;
    condition = sql<boolean>`${sql.ref(step.column)} in (select ${sql.ref(step.key)} from ${sql.table(step.to.id)} where ${condition})`;
  }
  return condition;
}

/** The key values of the first parent a chain passes (an order line's orders), of those that lead to one of `keys`. */
export async function chainParentKeys(db: Kysely<SourceDatabase>, steps: readonly ChainStep[], keys: readonly unknown[]): Promise<unknown[]> {
  if (steps.length < 2 || keys.length === 0) return [];
  const first = steps[0]!;
  const rows = (await db
    .selectFrom(first.to.id as never)
    .select(sql.ref(first.key).as('key') as never)
    .where(chainLeadsTo(steps.slice(1), keys))
    .execute()) as { key: unknown }[];
  return rows.map((row) => row.key).filter(isSet);
}

/** The groups of a person's chained copies: one table, one chain. */
export function chainedGroups(copies: readonly DeclaredCopy[]): DeclaredCopy[][] {
  const out = new Map<string, DeclaredCopy[]>();
  for (const copy of copies) {
    if (copy.path === undefined) continue;
    const group = `${copy.table}\u0000${copy.path.map((step) => `${step.table}.${step.column}`).join('\u0000')}`;
    out.set(group, [...(out.get(group) ?? []), copy]);
  }
  return [...out.values()];
}

/** The phone columns of a table: the one its app names (`people.phone`), and those the schema reads as one by their name. */
export function phoneColumnsOf(table: ResolvedTable, named?: string | undefined): string[] {
  return table.table.columns.filter((column) => (column.semantics?.primary === 'phone' || column.name === named) && table.columns.get(column.name)?.secret !== true).map((column) => column.name);
}

/** What a copy's column is to the person: JSON of theirs (a design's words), their address, their name, or another field. */
const roleOf = (copy: DeclaredCopy): ErasedRole => (copy.json === true ? 'json' : copy.holds === 'email' ? 'email' : copy.holds === 'name' ? 'name' : 'other');

/** What of one row is theirs (see the header); null when nothing on it is. */
function judge(table: ResolvedTable, row: Row, copies: readonly DeclaredCopy[], pkSet: ReadonlySet<string>, address: string, phones: readonly string[], links: ReadonlySet<string>, named = false): TheirCopyRow | null {
  let matched = named;
  // Found by a link, the address or its name: a shared number alone does not make a row theirs to empty.
  let surely = named;
  let someoneElse = false;
  const direct = new Set<string>();
  const linkedTo = new Set<string>();
  for (const copy of copies) {
    const via = copy.via === null ? null : row[copy.via];
    const linked = copy.via !== null && isSet(via) && pkSet.has(String(via));
    if (linked) linkedTo.add(copy.via!);
    if (copy.via !== null && isSet(via) && !linked) someoneElse = true;
    const value = row[copy.column];
    // No address (an erasure by phone): an empty copy is nobody's, never a match.
    const holdsTheirs = (copy.holds === 'email' && address !== '' && isAddress(value, address)) || (copy.holds === 'phone' && holdsPhone(value, phones));
    if (linked || holdsTheirs) {
      matched = true;
      if (linked || copy.holds === 'email') surely = true;
      direct.add(copy.column);
    } else if (copy.holds === 'email' && !isSet(via) && isSet(value)) {
      // An unlinked address of somebody else's: the row is theirs too.
      someoneElse = true;
    }
  }
  if (!matched) return null;
  if (!surely) {
    // Matched by the number alone, and somebody is named on it by a link, an address or a name: in doubt, it is their number on their row.
    if (someoneElse || copies.some((copy) => copy.holds === 'name' && isSet(row[copy.column]))) return null;
    // Nobody is (a household's or a switchboard's number may be shared): the number goes, nothing else.
    someoneElse = true;
  }
  const columns = new Map<string, ErasedRole>();
  const take = (column: string, role: ErasedRole) => {
    const resolved = table.columns.get(column);
    if (resolved === undefined || resolved.isPrimaryKey || resolved.secret || links.has(column) || columns.has(column)) return;
    columns.set(column, role);
  };
  for (const copy of copies) {
    const viaEmpty = copy.via === null || !isSet(row[copy.via]);
    if (direct.has(copy.column) || (!someoneElse && viaEmpty)) take(copy.column, roleOf(copy));
  }
  // Nobody else on the row: their own words on it go with them. A support desk's ticket has its words taken by the desk's own step
  // (`desk/erase.ts`), which reads whose they are: staff's keep all but the name.
  const deskWords = table.table.desk === undefined ? [] : ['subject', 'body'];
  if (!someoneElse) for (const column of table.columns.values()) if (column.masked && !deskWords.includes(column.name)) take(column.name, 'other');
  return { key: rowKeyOf(table, row), row, columns, links: [...linkedTo], ...(surely ? {} : { numberOnly: true as const }), ...(someoneElse ? { shared: true as const } : {}) };
}

/**
 * Every copy table of one people entry, with the rows of it that are the
 * person's (see the header). A table is left out when no row of it is.
 */
export async function theirCopyRows(input: CopyRowsInput): Promise<TheirCopyTable[]> {
  const { db, view, address, pks, limit } = input;
  const pkSet = new Set(pks.map((pk) => String(pk)));
  const byTable = new Map<string, DeclaredCopy[]>();
  for (const copy of input.copies) if (copy.through === undefined && copy.path === undefined) byTable.set(copy.table, [...(byTable.get(copy.table) ?? []), copy]);

  // Their numbers: their own rows' phone columns, then the phone copies a link or the address finds.
  const phones: string[] = [];
  const addPhone = (value: unknown) => {
    const digits = phoneDigits(value);
    if (digits !== null && !phones.includes(digits)) phones.push(digits);
  };
  if (input.ownTable !== null && input.linksOnly !== true) for (const row of input.ownRows) for (const column of phoneColumnsOf(input.ownTable, input.ownPhone)) addPhone(row[column]);

  const out: TheirCopyTable[] = [];
  const tables: { table: ResolvedTable; copies: DeclaredCopy[]; links: Set<string>; rows: Map<string, TheirCopyRow> }[] = [];
  for (const [copyTableId, copies] of byTable) {
    const table = input.tableOf(copyTableId);
    if (table === null || table.primaryKey.length === 0) continue;
    const links = linkColumnsOf(view, table.id);
    // JSON is never compared as an address (Postgres has no lower() of it): such a row is theirs by its link.
    const conditions = copies.flatMap((copy) => [...(copy.holds === 'email' && copy.json !== true && address !== '' ? [addressIs(copy.column, address)] : []), ...(copy.via !== null && pks.length > 0 ? inList(copy.via, pks) : [])]);
    const rows = new Map<string, TheirCopyRow>();
    for (const row of await rowsWhere(db, table, conditions, limit)) {
      const theirs = judge(table, row, copies, pkSet, address, phones, links);
      if (theirs === null || (theirs.links.length === 0 && input.others?.(table.id, theirs.key) === true)) continue;
      rows.set(theirs.key, theirs);
      for (const copy of copies) if (copy.holds === 'phone' && theirs.columns.has(copy.column)) addPhone(row[copy.column]);
    }
    tables.push({ table, copies, links, rows });
  }

  // Rows found by their number alone: a booking with no address and no link back.
  if (phones.length > 0 && input.linksOnly !== true) {
    for (const held of tables) {
      const phoneCopies = held.copies.filter((copy) => copy.holds === 'phone');
      if (phoneCopies.length === 0 || held.table.primaryKey.length !== 1) continue;
      const pk = held.table.primaryKey[0]!;
      const candidates = (await db
        .selectFrom(held.table.id as never)
        .select([pk, ...new Set(phoneCopies.map((copy) => copy.column))] as never)
        .where(sql<boolean>`(${sql.join(
          phoneCopies.map((copy) => sql<boolean>`${sql.ref(copy.column)} is not null`),
          sql` or `,
        )})`)
        .execute()) as Row[];
      const keys = candidates.filter((row) => phoneCopies.some((copy) => holdsPhone(row[copy.column], phones))).map((row) => row[pk]);
      const fresh = keys.filter((key) => !held.rows.has(rowKeyOf(held.table, { [pk]: key })));
      if (fresh.length === 0) continue;
      const found = await rowsWhere(db, held.table, inList(pk, fresh), limit === undefined ? undefined : Math.max(0, limit - held.rows.size));
      for (const row of found) {
        const theirs = judge(held.table, row, held.copies, pkSet, address, phones, held.links);
        if (theirs !== null) held.rows.set(theirs.key, theirs);
      }
    }
  }

  // Rows that are theirs by name.
  for (const held of input.linksOnly === true ? [] : tables) {
    for (const one of input.named ?? []) {
      if (one.table !== held.table.id || held.rows.has(one.key)) continue;
      for (const row of await rowsByKey(db, held.table, one.key)) {
        const theirs = judge(held.table, row, held.copies, pkSet, input.known ?? '', phones, held.links, true);
        if (theirs !== null) held.rows.set(theirs.key, theirs);
      }
    }
  }

  // Copies reached through their rows' parents (an order line, through its order): only the chained copies of such a row.
  for (const copies of input.ownTable === null || pks.length === 0 ? [] : chainedGroups(input.copies)) {
    const table = input.tableOf(copies[0]!.table);
    const steps = table === null || table.primaryKey.length === 0 ? null : chainOf(view, copies[0]!.path!, input.ownTable!.id, input.tableOf);
    if (table === null || steps === null) continue;
    let held = tables.find((one) => one.table.id === table.id);
    if (held === undefined) tables.push((held = { table, copies: [], links: linkColumnsOf(view, table.id), rows: new Map() }));
    held.copies.push(...copies);
    const columns = new Map<string, ErasedRole>();
    for (const copy of copies) {
      const resolved = table.columns.get(copy.column);
      if (resolved === undefined || resolved.isPrimaryKey || resolved.secret || held.links.has(copy.column)) continue;
      columns.set(copy.column, roleOf(copy));
    }
    const link = steps[0]!.column;
    for (const row of await rowsWhere(db, table, [chainLeadsTo(steps, pks)], limit)) {
      const key = rowKeyOf(table, row);
      const theirs = held.rows.get(key);
      // Reached by its own link or the address too: one row, its columns together.
      if (theirs !== undefined) {
        for (const [column, role] of columns) if (!theirs.columns.has(column)) theirs.columns.set(column, role);
        if (!theirs.links.includes(link)) theirs.links.push(link);
        delete theirs.numberOnly;
        continue;
      }
      if (limit !== undefined && held.rows.size >= limit) break;
      held.rows.set(key, { key, row, columns: new Map(columns), links: [link] });
    }
  }

  for (const held of tables) if (held.rows.size > 0) out.push({ table: held.table, copies: held.copies, rows: [...held.rows.values()] });

  // Copies on an add-on's table, reached through the app's link into it (and, with `from`, the add-on's own links back to it).
  const onAddOns = new Map<string, DeclaredCopy[]>();
  for (const copy of input.copies) {
    if (copy.through === undefined) continue;
    const group = `${copy.table}\u0000${(copy.through.from ?? []).join('\u0000')}`;
    onAddOns.set(group, [...(onAddOns.get(group) ?? []), copy]);
  }
  /** The key values of their rows of a table of the app: their own, or the ones found on a copy table. */
  const theirRowsOf = (tableId: string): Row[] => {
    if (input.ownTable !== null && tableId === input.ownTable.id) return [...input.ownRows];
    return [...(tables.find((held) => held.table.id === tableId)?.rows.values() ?? [])].map((theirs) => theirs.row);
  };
  const keyValues = (tableId: string): unknown[] => {
    if (input.ownTable !== null && tableId === input.ownTable.id) return [...pks];
    const table = input.tableOf(tableId);
    if (table === null || table.primaryKey.length !== 1) return [];
    return theirRowsOf(tableId).map((row) => row[table.primaryKey[0]!]).filter(isSet);
  };
  for (const copies of onAddOns.values()) {
    const table = input.tableOf(copies[0]!.table);
    if (table === null || table.primaryKey.length !== 1) continue;
    const named = new Set<string>();
    const keys: unknown[] = [];
    for (const copy of copies) {
      const through = copy.through!;
      const line = input.tableOf(through.line);
      if (line === null || !line.columns.has(through.link)) continue;
      let lines: Row[];
      if (through.up === null) lines = theirRowsOf(through.line);
      else {
        const up = keyValues(through.up.to);
        lines = up.length === 0 ? [] : await rowsWhere(db, line, inList(through.up.column, up), undefined);
      }
      for (const row of lines) {
        const value = row[through.link];
        if (!isSet(value) || named.has(String(value))) continue;
        named.add(String(value));
        keys.push(value);
      }
    }
    if (keys.length === 0) continue;
    const from = copies[0]!.through!.from;
    const found = from === undefined ? await rowsWhere(db, table, inList(table.primaryKey[0]!, keys), limit) : await rowsFrom(db, view, table, from, copies[0]!.through!, keys, limit);
    const rows: TheirCopyRow[] = [];
    for (const row of found) {
      const columns = new Map<string, ErasedRole>();
      for (const copy of copies) {
        const resolved = table.columns.get(copy.column);
        if (resolved === undefined || resolved.isPrimaryKey || resolved.secret) continue;
        columns.set(copy.column, roleOf(copy));
      }
      rows.push({ key: rowKeyOf(table, row), row, columns, links: [] });
    }
    if (rows.length > 0) out.push({ table, copies, rows });
  }

  // The rows an add-on made of theirs, by the receipts of what was handed to it.
  const followed = (tableId: string): TheirSource[] => {
    if (input.ownTable !== null && tableId === input.ownTable.id) return input.ownRows.map((row) => ({ row, theirs: null }));
    return [...(tables.find((held) => held.table.id === tableId)?.rows.values() ?? [])].flatMap(({ row, columns, numberOnly, shared }) => (numberOnly === true ? [] : [{ row, theirs: shared === true ? new Set(columns.keys()) : null }]));
  };
  /** Whether a row nothing above found for them is somebody else's: it links to another person, or holds another address. */
  const othersOn = (tableId: string, row: Row): boolean => {
    if (tableId === input.ownTable?.id) return true;
    return input.copies.some((copy) => copy.table === tableId && copy.through === undefined && (copy.path !== undefined || (copy.via !== null && isSet(row[copy.via]) && !pkSet.has(String(row[copy.via]))) || (copy.holds === 'email' && isSet(row[copy.column]) && !isAddress(row[copy.column], address))));
  };
  const known = new Set(input.ownRows.flatMap((row) => Object.values(row)).filter((value): value is string => typeof value === 'string').map((value) => value.trim().toLowerCase()));
  const { ownTable } = input;
  const ownDetails = ownTable === null ? [] : [...[...ownTable.columns.keys()].filter((name) => ['name', 'email'].includes(postedRole(ownTable, name))), ...phoneColumnsOf(ownTable, input.ownPhone)];
  const own = new Set(input.ownRows.flatMap((row) => ownDetails.map((name) => row[name])).filter(isSet).map((value) => String(value).trim().toLowerCase()));
  const notes = sharedRowsRepo(input.shared.meta);
  const shared = { of: notes.of.bind(notes), where: notes.where.bind(notes), connectionId: input.shared.connectionId };
  const detailsOf = (tableId: string, row: Row): unknown[] => input.copies.flatMap((copy) => (copy.table === tableId && copy.through === undefined && ['name', 'email', 'phone'].includes(copy.holds) ? [row[copy.column]] : []));
  for (const posted of input.posted ?? []) {
    const reached = await postedRows({ db, view, posted, theirRowsOf: followed, othersOn, tableOf: input.tableOf, address, pks, known, own, shared, detailsOf, limit });
    for (const { table, held, rows: found } of reached) {
      const ref = `${posted.addOn}-${held.ref}-${posted.posting}`;
      const columns = postedColumns(table, held, linkColumnsOf(view, table.id));
      // A table listed only as the way to another holds nothing of theirs itself.
      if (columns.size === 0) continue;
      for (const link of held.links) {
        const parent = reached.find((one) => one.table.id === link.to);
        const alone = parent === undefined ? [] : parent.rows.filter((one) => one.part === null);
        if (parent !== undefined && alone.length > 0) input.removed?.({ copyTable: table.id, via: link.column, columns: [...columns.keys()], parentTable: parent.table.id, parentKeys: alone.map((one) => rowKeyOf(parent.table, one.row)) });
      }
      const rows = found.flatMap(({ row, part, unsure, byAddress }): TheirCopyRow[] => {
        const key = rowKeyOf(table, row);
        const tied = byAddress === true ? {} : { tied: true as const };
        const theirs = (columnsOf: readonly string[], whose: NonNullable<typeof part>) => theirsOf(posted, held, columnsOf, row, whose, pkSet);
        if (part === null) return [{ key, row, columns: new Map(columns), links: [], ...tied, ...(unsure === true ? { shown: new Set(theirs([...columns.keys()], { columns: null, values: known, address })) } : {}) }];
        // Somebody else's row too: it never goes whole.
        const some = held.columns === 'delete' ? [] : theirs([...columns.keys()], part);
        return some.length === 0 ? [] : [{ key, row, columns: new Map(some.map((name) => [name, columns.get(name)!])), links: [], ...tied, shared: true }];
      });
      // Reached through the app's own link as well: one row, listed once, with all that is theirs on it.
      for (const other of out) {
        if (other.table.id !== table.id) continue;
        for (const one of rows) {
          const twice = other.rows.findIndex((row) => row.key === one.key);
          if (twice < 0) continue;
          for (const [column, role] of other.rows[twice]!.columns) if (!one.columns.has(column)) one.columns.set(column, role);
          if (other.rows[twice]!.shared === true) one.shared = true;
          if (one.shown !== undefined) one.shown = new Set([...one.shown, ...other.rows[twice]!.columns.keys()]);
          other.rows.splice(twice, 1);
        }
      }
      if (rows.length === 0) continue;
      const copies = [...columns.keys()].map((column): DeclaredCopy => ({ table: table.id, ref, column, holds: 'details', via: null }));
      out.push({ table, copies, rows, ...(held.columns === 'delete' ? { whole: true as const } : {}) });
    }
  }
  return out.filter((one) => one.rows.length > 0);
}

/** The add-on table an app's link names as its manifest declares it, by its one-column key; null when it is not here. */
function declaredTarget(view: SnapshotView, through: NonNullable<DeclaredCopy['through']>): { table: ResolvedTable; key: string } | null {
  if (through.names === undefined) return null;
  const table = view.linkTable(through.names);
  return table === null || table.primaryKey.length !== 1 ? null : { table, key: table.primaryKey[0]! };
}

/**
 * The rows of an add-on's table reached from the rows the app's link names
 * (`keys`) through the table's own links (`from`), followed back: a design's
 * versions by their `design_id`, a version's files by their `version_id`
 * and that version's `design_id`. Each link must lead where the next one
 * starts, and the last to the table the app's link names; otherwise none.
 */
async function rowsFrom(
  db: Kysely<SourceDatabase>,
  view: SnapshotView,
  table: ResolvedTable,
  from: readonly string[],
  through: NonNullable<DeclaredCopy['through']>,
  keys: readonly unknown[],
  limit: number | undefined,
): Promise<Row[]> {
  const steps: { table: ResolvedTable; column: string; key: string }[] = [];
  let here: ResolvedTable = table;
  for (const column of from) {
    const target = foreignKeyOf(view, here.id, column);
    if (target === null) return [];
    steps.push({ table: here, column, key: target.key });
    here = target.table;
  }
  /*
   * The table the app's link names, and the column of it the link holds: the
   * database's foreign key when it has one, else the add-on table the app's
   * manifest says the column links to (an `addOnLink` has no key behind it,
   * and a snapshot may hold no guess at it), by that table's own key.
   */
  const named = foreignKeyOf(view, through.line, through.link) ?? declaredTarget(view, through);
  if (named === null || named.table.id !== here.id || named.key !== steps[steps.length - 1]!.key) return [];
  let values: unknown[] = [...keys];
  // From the far end back: the rows of each table between, by the link into the next one.
  for (let at = steps.length - 1; at >= 1; at -= 1) {
    const step = steps[at]!;
    const between = await rowsWhere(db, step.table, inList(step.column, values), undefined);
    values = [...new Set(between.map((row) => row[steps[at - 1]!.key]).filter(isSet))];
    if (values.length === 0) return [];
  }
  return rowsWhere(db, table, inList(steps[0]!.column, values), limit);
}
