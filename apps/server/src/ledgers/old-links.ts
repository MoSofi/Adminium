// SPDX-License-Identifier: MIT
/**
 * THE ADD-ONS' OWN ROWS THAT NAME A ROW OF ANOTHER TABLE BY ITS NUMBER.
 *
 * Which stock a product takes, which gift card paid an order, what a teacher
 * was credited for: the table stands in a column marked `tableRef`, the row's
 * number in the column beside it (`namedRowColumn`). Once that row is gone and
 * its number is given again, such a row would speak of the new one: a coffee
 * that takes the flour of the bread before it, a refund on a stranger's card.
 *
 * So they are set aside with the receipts of the row (`old-receipts.ts`, which
 * says when): never deleted, the table they name given their own number behind
 * it. A text of the same row that must be the only one of its kind and begins
 * with the table's name (`shop:orders:7:sale`) gets the same ending, or the
 * new row's own would be refused.
 */
import type { Dialect } from '@adminium/engine';
import { namedRowColumn } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { bindWriteValue } from '../crud/write-values.js';
import { asideOf, isAside, MARK, numberOf, receiptTablesOf, sameText, type Where } from './set-aside.js';

type Db = Kysely<SourceDatabase>;

/** One place an add-on's table names a row. */
export interface Link {
  table: ResolvedTable;
  /** The column that names the table, and the one that names its row. */
  names: string;
  row: string;
  /** Texts of the row no other may hold, which may be made from the table's name. */
  single: readonly string[];
  /** The column that names the receipt the row was written by, and that receipt's table; null for a row people make. */
  receipt: { column: string; table: ResolvedTable } | null;
}

const LINKS = new WeakMap<object, Link[]>();

/**
 * Every such place of a database but the receipts themselves, whether or not
 * the add-on is on, or connected to the app.
 *
 * `kept`: tables (their ids) an app or add-on made here, where a column is
 * known by its name too. The marks go with an add-on taken away, whose tables
 * stay; and some columns never had one (which dish a review is about). Such a
 * column has no index to find its rows by, so only a look that may take its
 * time asks for them.
 */
export function linksOf(view: SnapshotView, kept?: ReadonlySet<string>): Link[] {
  let found = kept === undefined ? LINKS.get(view.model) : undefined;
  if (found !== undefined) return found;
  const receipts = receiptTablesOf(view, kept);
  found = view.model.tables.flatMap((table) => {
    const has = (name: string) => table.columns.some((column) => column.name === name);
    const naming = table.columns.filter((column) => column.tableRef === true || (kept?.has(table.id) === true && namedRowColumn(column.name, has) !== undefined));
    if (naming.length === 0 || receipts.some((one) => one.id === table.id)) return [];
    let resolved: ResolvedTable;
    try {
      resolved = view.table(table.id);
    } catch {
      return [];
    }
    if (resolved.readOnly || resolved.primaryKey.length !== 1) return [];
    const alone = (name: string) => (table.indexes ?? []).some((index) => index.unique === true && index.columns.length === 1 && index.columns[0] === name);
    const single = table.columns.filter((column) => column.isPrimaryKey !== true && !naming.includes(column) && resolved.columns.get(column.name)?.textish === true && (column.isUnique === true || alone(column.name))).map((column) => column.name);
    const by = table.columns.find((column) => column.name === 'receipt_id')?.references;
    const receipt = by == null ? undefined : receipts.find((one) => one.id === by.tableId);
    return naming.flatMap((column) => {
      if (resolved.columns.get(column.name)?.textish !== true) return [];
      const row = namedRowColumn(column.name, (name) => resolved.columns.has(name));
      return row === undefined ? [] : [{ table: resolved, names: column.name, row, single, receipt: receipt === undefined ? null : { column: 'receipt_id', table: receipt } }];
    });
  });
  if (kept === undefined) LINKS.set(view.model, found);
  return found;
}

/** The rows that name one of these tables; with `before`, only those a receipt says are older, and null where none can say it. */
export function linksToTables(db: Db, dialect: Dialect, link: Link, refs: readonly string[], before?: number): Where | null {
  if (before === undefined) return (eb) => eb(sql.ref(link.names), 'in', refs);
  const { receipt } = link;
  if (receipt === null) return null;
  const at = bindWriteValue(receipt.table.columns.get('at')!, new Date(before).toISOString(), dialect);
  const older = db.selectFrom(receipt.table.id as never).select(sql.ref(receipt.table.primaryKey[0]!).as('id')).where(sql.ref('at'), '<', at as never);
  return (eb) => eb.and([eb(sql.ref(link.names), 'in', refs), eb(sql.ref(receipt.column), 'in', older)]);
}

/** Sets the rows a condition picks aside. How many. */
export async function setLinksAside(db: Db, dialect: Dialect, link: Link, where: Where): Promise<number> {
  const names = sql.ref(link.names);
  const start = dialect === 'mysql' ? sql`concat(${names}, ':')` : sql`${names} || ':'`;
  const begins = (name: string) => sameText(dialect, sql`substr(${sql.ref(name)}, 1, ${sql.raw(dialect === 'mysql' ? 'char_length' : 'length')}(${names}) + 1)`, start);
  const set: Record<string, unknown> = {};
  // The table's name last: MySQL reads a column it has just set as set.
  for (const name of link.single) set[name] = sql`case when ${begins(name)} and not (${isAside(dialect, link.table, name)}) then ${asideOf(dialect, link.table, name)} else ${sql.ref(name)} end`;
  set[link.names] = asideOf(dialect, link.table, link.names);
  const done = await db
    .updateTable(link.table.id as never)
    .set(set as never)
    .where(where as never)
    .executeTakeFirst();
  return Number(done.numUpdatedRows ?? 0n);
}

/** Rows of one place, by their own keys. */
export interface Named {
  link: Link;
  ids: string[];
}

const keyIn = (link: Link, ids: readonly string[]): Where => (eb) => eb(sql.ref(link.table.primaryKey[0]!), 'in', ids);

/** The keys of the rows a condition picks. */
export async function keysOf(db: Db, link: Link, where: Where): Promise<string[]> {
  const key = link.table.primaryKey[0]!;
  const rows = (await db.selectFrom(link.table.id as never).select(sql.ref(key).as('id') as never).where(where as never).execute()) as Row[];
  return rows.map((row) => String(row['id']));
}

/** What names these rows of a table now. */
export async function linksNaming(db: Db, view: SnapshotView, ref: string, keys: readonly string[]): Promise<Named[]> {
  const found: Named[] = [];
  for (const link of linksOf(view)) {
    const ids = await keysOf(db, link, (eb) => eb.and([eb(sql.ref(link.names), '=', ref), eb(sql.ref(link.row), 'in', keys)]));
    if (ids.length > 0) found.push({ link, ids });
  }
  return found;
}

/**
 * Rows deleted and put back: what named them as they went names them again.
 * Their number may have been another row's in between, and that row gone too:
 * what named them was set aside for it, and what names the number now was
 * written for the other.
 */
export async function linksBack(db: Db, dialect: Dialect, ref: string, keys: readonly string[], named: readonly Named[]): Promise<void> {
  for (const { link, ids } of named) {
    const names = sql.ref(link.names);
    const aside = await keysOf(db, link, (eb) => eb.and([keyIn(link, ids)(eb), eb(names, '<>', ref)]));
    if (aside.length === 0) continue;
    const others = (await keysOf(db, link, (eb) => eb.and([eb(names, '=', ref), eb(sql.ref(link.row), 'in', keys)]))).filter((id) => !ids.includes(id));
    if (others.length > 0) await setLinksAside(db, dialect, link, keyIn(link, others));
    const long = sql.raw(dialect === 'mysql' ? 'char_length' : 'length');
    const id = numberOf(dialect, link.table);
    const set: Record<string, unknown> = {};
    for (const name of link.single) {
      const text = sql.ref(name);
      set[name] = sql`case when ${isAside(dialect, link.table, name)} then substr(${text}, 1, ${long}(${text}) - ${long}(${id}) - ${sql.lit(MARK.length)}) else ${text} end`;
    }
    set[link.names] = ref;
    // Only what is set aside under this table's name: a row somebody has pointed elsewhere since is theirs.
    await db
      .updateTable(link.table.id as never)
      .set(set as never)
      .where(((eb: Parameters<Where>[0]) => eb.and([keyIn(link, aside)(eb), eb(sql.ref(link.row), 'in', keys), isAside(dialect, link.table, link.names)])) as never)
      .execute();
  }
}
