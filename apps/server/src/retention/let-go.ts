// SPDX-License-Identifier: MIT
/**
 * ROWS PAST THEIR TIME, AND WHAT POINTS AT THEM.
 *
 * An app's links have no delete action, so the database refuses to delete a
 * row while another one points at it. A KEPT RECORD IS KEPT WHOLE: only a link
 * nobody promised to keep is emptied, and otherwise the row waits. So what
 * points at a row is one of these:
 *
 *  - A LINK THAT MAY BE EMPTY (a mail in the app's message table, a note that
 *    names its visit) is emptied, in the same short transaction as the delete.
 *    The row that held it stays as it was otherwise. A message about the row
 *    that had not gone yet is skipped (`outbox/release.ts`). Nothing is told of
 *    it: no mail, no rule, no line in the row's history, for a change nobody
 *    made. How many links, of which tables, is in the class's audit line.
 *  - A ROW OF THE SAME CLASS goes first ({@link childrenFirst}), and its link is
 *    never emptied, or an answer would stand there as a question. One that is
 *    not due yet, or is on hold, keeps the row it hangs on until its own time.
 *  - A LINK THAT IS KEPT ({@link keptLinks}), or can't be empty, keeps the row.
 *    It stays, alone, and is counted (`stays.ts`). Where the other row goes in
 *    its own class's time, this one goes after it. Where it never goes,
 *    somebody is told.
 *
 * THE APP'S MAIL LOG KEEPS NOTHING BACK, whatever its own period: it says what
 * was written to whom, in its own words, and is no record of the row. Its link
 * is emptied and the mail stays as it was.
 *
 * These links are kept though they may be empty: one in a table the law keeps
 * (the payment says what it was for as long as the payment is there), one on a
 * row kept longer than the row it points at, one a record class counts its
 * period along or finds its person by (emptied, that row would never fall due,
 * or no hold would find it), and one on a row of somebody on hold.
 *
 * Every portion of rows is a transaction of its own (`pace.ts`), so a first
 * night with years of rows holds no lock for long.
 */
import type { RecordClass } from '@adminium/manifest';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { pkLabel } from '../crud/records.js';
import type { Row } from '../crud/mask.js';
import { releaseMany, type ReleasedLink } from '../outbox/release.js';
import type { HoldsNow } from './hold-now.js';

type Db = Kysely<SourceDatabase>;

/** One link of another row (or of the table's own) to the rows of a table. */
export interface Inbound {
  table: ResolvedTable;
  column: string;
  nullable: boolean;
}

/** One link, by its table and column. */
const spot = (tableId: string, column: string): string => `${tableId}\u0000${column}`;

/** The links the database holds a table's rows by. One it deals with itself (`cascade`, `set null`) is not among them. */
export function inboundOf(view: SnapshotView, table: ResolvedTable): Inbound[] {
  const key = table.primaryKey.length === 1 ? table.primaryKey[0] : undefined;
  const out = new Map<string, Inbound>();
  for (const relation of view.model.relations) {
    if (relation.kind !== 'declared-fk' || relation.through !== null || relation.to.tableId !== table.id) continue;
    if (relation.onDelete === 'cascade' || relation.onDelete === 'set-null') continue;
    const name = relation.from.columns.length === 1 && relation.to.columns[0] === key ? relation.from.columns[0] : undefined;
    const from = view.linkTable(relation.from.tableId);
    const column = name === undefined ? undefined : from?.columns.get(name);
    // One that cannot be read from here is met as the database's refusal, a row at a time.
    if (from === null || column === undefined) continue;
    out.set(spot(from.id, column.name), { table: from, column: column.name, nullable: column.nullable });
  }
  return [...out.values()];
}

/** The class's tables, each after those whose rows hang on its own. `circular`: some hang on one another, or on their own table. */
export function childrenFirst(view: SnapshotView, tables: readonly ResolvedTable[]): { order: ResolvedTable[]; circular: boolean } {
  const order: ResolvedTable[] = [];
  const state = new Map<string, 'open' | 'done'>();
  let circular = false;
  const visit = (table: ResolvedTable): void => {
    state.set(table.id, 'open');
    for (const link of inboundOf(view, table)) {
      const child = tables.find((one) => one.id === link.table.id);
      if (child === undefined) continue;
      const seen = state.get(child.id);
      if (seen === 'open') circular = true;
      else if (seen === undefined) visit(child);
    }
    state.set(table.id, 'done');
    order.push(table);
  };
  for (const table of tables) if (!state.has(table.id)) visit(table);
  return { order, circular };
}

/** The links the app's record classes walk to a day or a person: emptied, their rows would never be due, or never be found. */
export function walkedLinks(view: SnapshotView, classes: readonly RecordClass[], tableOf: (ref: string) => ResolvedTable | null): Set<string> {
  const out = new Set<string>();
  const walk = (ref: string, steps: readonly string[]): void => {
    let table = tableOf(ref);
    for (const step of steps) {
      if (table === null) return;
      out.add(spot(table.id, step));
      const from = table;
      const relation = view.model.relations.find((one) => one.through === null && one.from.tableId === from.id && one.from.columns.length === 1 && one.from.columns[0] === step);
      table = relation === undefined ? null : view.linkTable(relation.to.tableId);
    }
  };
  for (const entry of classes) {
    for (const ref of entry.tables) {
      walk(ref, entry.keep.from.slice(0, -1));
      if (entry.person?.[ref] !== undefined) walk(ref, [entry.person[ref]!]);
    }
    for (const one of entry.keep.while ?? []) {
      walk(one.table, [one.person]);
      if (typeof one.until === 'object' && one.until.via !== undefined) walk(one.table, [one.until.via]);
    }
  }
  return out;
}

/**
 * The links to a class's tables that are never emptied, though they may be empty: beside the {@link walkedLinks}, those
 * of rows `keeps` answers yes for (the class's own, those the law keeps, those kept for longer than the class's). Never
 * one of a message log (`mails`).
 */
export function keptLinks(view: SnapshotView, tables: readonly ResolvedTable[], walked: ReadonlySet<string>, keeps: (tableId: string) => boolean, mails: readonly ReleasedLink[]): Set<string> {
  const logs = new Set(mails.filter((link) => link.status !== undefined).map((link) => spot(link.outbox, link.link)));
  const out = new Set(walked);
  for (const table of tables) for (const link of inboundOf(view, table)) if (keeps(link.table.id) && !logs.has(spot(link.table.id, link.column))) out.add(spot(link.table.id, link.column));
  return out;
}

export interface LettingGo {
  table: ResolvedTable;
  inbound: readonly Inbound[];
  /** The links never emptied ({@link keptLinks}). */
  kept: ReadonlySet<string>;
  released: readonly ReleasedLink[];
}

const mayEmpty = (one: Pick<LettingGo, 'kept'>, link: Inbound): boolean => link.nullable && !one.kept.has(spot(link.table.id, link.column));

/** What keeps a row where it is. */
export interface Blocker {
  /** The key of the row that stays. */
  key: string;
  table: ResolvedTable;
  /** The row that points at it, where which one it is matters: a row that goes in its own time, or a held person's. */
  row: Row | null;
  /** That row is somebody's on hold: the hold keeps both, and nothing is wrong. */
  onHold: boolean;
}

/** Everything that keeps one of these rows (`keys`: their single key's values). `going`: the tables whose rows go in a time of their own, by id. */
export async function blockersOf(one: LettingGo, db: Db, keys: readonly unknown[], going: { has: (tableId: string) => boolean }, holds: HoldsNow): Promise<Blocker[]> {
  const out: Blocker[] = [];
  const { dynamic } = db;
  for (const link of one.inbound) {
    const free = mayEmpty(one, link);
    if (free && !holds.any) continue;
    const { table, column } = link;
    const named = db.selectFrom(table.id as never).where(dynamic.ref(column) as never, 'in', keys as never);
    if (!free && !going.has(table.id)) {
      const rows = (await named.select(dynamic.ref(column) as never).distinct().execute()) as Row[];
      for (const row of rows) out.push({ key: String(row[column]), table, row: null, onHold: false });
      continue;
    }
    const wanted = holds.any ? holds.columns(table) : table.primaryKey;
    const rows = (await named.select([...new Set([...wanted, column])].map((name) => dynamic.ref(name)) as never).execute()) as Row[];
    const held = await holds.heldAmong(db, table, rows, free);
    for (const row of rows) {
      const label = table.primaryKey.length === 0 ? '' : pkLabel(table, row);
      // A row that names itself keeps nothing but itself.
      if (table.id === one.table.id && label === String(row[column])) continue;
      const onHold = held.has(label);
      if (!free || onHold) out.push({ key: String(row[column]), table, row, onHold });
    }
  }
  return out;
}

/**
 * Of these rows of the table, the ones that hold the very row that holds them (`by`: a row's key, and the keys of the
 * rows of `other` that point at it): each waits for the other, so neither ever goes.
 */
export async function heldBothWays(one: LettingGo, db: Db, view: SnapshotView, other: ResolvedTable, by: ReadonlyMap<string, ReadonlySet<string>>, keys: readonly unknown[]): Promise<Set<string>> {
  const out = new Set<string>();
  const single = one.table.primaryKey[0]!;
  const { dynamic } = db;
  for (const link of inboundOf(view, other)) {
    if (link.table.id !== one.table.id || (link.nullable && !one.kept.has(spot(link.table.id, link.column)))) continue;
    const rows = (await db.selectFrom(one.table.id as never).select([dynamic.ref(single), dynamic.ref(link.column)] as never).where(dynamic.ref(single) as never, 'in', keys as never).execute()) as Row[];
    for (const row of rows) if (by.get(String(row[single]))?.has(String(row[link.column])) === true) out.add(String(row[single]));
  }
  return out;
}

/** Empties what may be emptied of the links to these rows, inside the caller's transaction: rows nothing keeps, as {@link blockersOf} found. Answers how many, by table. */
export async function emptyLinks(one: LettingGo, tx: Db, keys: readonly unknown[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const add = (tableId: string, count: number): void => {
    if (count > 0) out.set(tableId, (out.get(tableId) ?? 0) + count);
  };
  for (const [tableId, count] of await releaseMany(tx, one.released, keys)) add(tableId, count);
  const done = new Set(one.released.map((link) => spot(link.outbox, link.link)));
  for (const link of one.inbound) {
    if (!mayEmpty(one, link) || done.has(spot(link.table.id, link.column))) continue;
    const result = await tx
      .updateTable(link.table.id as never)
      .set({ [link.column]: null } as never)
      .where(tx.dynamic.ref(link.column) as never, 'in', keys as never)
      .executeTakeFirst();
    add(link.table.id, Number(result.numUpdatedRows));
  }
  return out;
}

/** Empties the links these rows of `from` have to one another's (`among`), which all go in this transaction: a row that names itself, two that name each other. */
export async function untie(view: SnapshotView, tx: Db, from: ResolvedTable, keys: readonly unknown[], among: ReadonlyMap<string, readonly unknown[]>): Promise<void> {
  const single = from.primaryKey[0]!;
  for (const [tableId, theirs] of among) {
    const target = view.linkTable(tableId);
    if (target === null || theirs.length === 0) continue;
    for (const link of inboundOf(view, target)) {
      if (link.table.id !== from.id || !link.nullable) continue;
      await tx
        .updateTable(from.id as never)
        .set({ [link.column]: null } as never)
        .where(tx.dynamic.ref(link.column) as never, 'in', theirs as never)
        .where(tx.dynamic.ref(single) as never, 'in', keys as never)
        .execute();
    }
  }
}

/** Deletes these rows inside the caller's transaction. Answers how many the database says went. */
export async function deleteRows(tx: Db, table: ResolvedTable, rows: readonly Row[]): Promise<number> {
  const single = table.primaryKey.length === 1 ? table.primaryKey[0]! : undefined;
  if (single !== undefined) {
    const result = await tx.deleteFrom(table.id as never).where(tx.dynamic.ref(single) as never, 'in', rows.map((row) => row[single]) as never).executeTakeFirst();
    return Number(result.numDeletedRows);
  }
  let gone = 0;
  for (const row of rows) {
    let statement = tx.deleteFrom(table.id as never);
    for (const key of table.primaryKey) statement = statement.where(tx.dynamic.ref(key) as never, '=', row[key] as never);
    gone += Number((await statement.executeTakeFirst()).numDeletedRows);
  }
  return gone;
}
