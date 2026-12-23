// SPDX-License-Identifier: MIT
/**
 * ROWS PAST THEIR TIME, AND WHAT POINTS AT THEM.
 *
 * An app's links have no delete action, so the database refuses to delete a
 * row while another one points at it. What points at it is one of three:
 *
 *  - A LINK THAT MAY BE EMPTY (a mail in the app's message table, a grade that
 *    names its attempt) is emptied, in the same short transaction as the
 *    delete. The row that held it stays as it was otherwise. A message about
 *    the row that had not gone yet is skipped (`outbox/release.ts`). Nothing
 *    is told of it: no mail, no rule, no line in the row's history, for a
 *    change nobody made.
 *  - A ROW OF THE SAME CLASS goes first ({@link childrenFirst}). One that is
 *    not due yet, or is on hold, keeps the row it hangs on until its own time.
 *  - A LINK THAT CAN'T BE EMPTY, on a row the class does not name, keeps the
 *    row: deleting it would delete what nobody said may go. It stays, alone,
 *    and is counted (`stays.ts`). Where the other row goes in its own class's
 *    time, this one goes after it. Where it never goes, somebody is told.
 *
 * TWO LINKS THAT MAY BE EMPTY ARE LEFT ALONE, and keep the row as well: one a
 * record class counts its period along or finds its person by (emptied, that
 * row would never fall due, or no hold would find it), and one on a row that is
 * on hold, which nobody may change.
 *
 * Rows go {@link CHUNK} at a time, a transaction each, so a first night with
 * years of rows holds no lock for long. When the database still refuses a
 * chunk, for a reason not seen from here, its rows are tried one by one.
 */
import type { RecordClass } from '@adminium/manifest';
import { isRowHeld, type HeldKeys } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { inTransaction } from '../crud/capacity/locks.js';
import { isKeyRefusal, readDbRefusal, retryLockRace } from '../crud/db-errors.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { pkLabel } from '../crud/records.js';
import type { Row } from '../crud/mask.js';
import { releaseMany, type ReleasedLink } from '../outbox/release.js';

type Db = Kysely<SourceDatabase>;

/** How many rows one transaction deletes. */
export const CHUNK = 100;
/** So many rows in a row that fail for no reason of their own: the database is not there, and the rest waits for the next night. */
const GIVE_UP_AFTER = 5;

/** One link of another row (or of the table's own) to the rows of a table. */
export interface Inbound {
  table: ResolvedTable;
  column: string;
  nullable: boolean;
}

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

/** The class's tables, each after those whose rows hang on its own. */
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
      if (seen === 'open' && !link.nullable) circular = true;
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

export interface LettingGo {
  db: Db;
  table: ResolvedTable;
  connectionId: string;
  inbound: readonly Inbound[];
  walked: ReadonlySet<string>;
  released: readonly ReleasedLink[];
  held: HeldKeys;
}

const mayEmpty = (one: LettingGo, link: Inbound): boolean => link.nullable && !one.walked.has(spot(link.table.id, link.column));

/** What keeps a row where it is. */
export interface Blocker {
  /** The key of the row that stays. */
  key: string;
  table: ResolvedTable;
  /** The row that points at it, where which one it is matters: a row that goes in its own time, or one on hold. */
  row: Row | null;
  /** That row is on hold: the hold keeps both, and nothing is wrong. */
  onHold: boolean;
}

/** Everything that keeps one of these rows (`keys`: their single key's values). `going`: the tables whose rows go in a time of their own, by id. */
export async function blockersOf(one: LettingGo, keys: readonly unknown[], going: { has: (tableId: string) => boolean }): Promise<Blocker[]> {
  const out: Blocker[] = [];
  const { dynamic } = one.db;
  for (const link of one.inbound) {
    const free = mayEmpty(one, link);
    if (free && one.held.rows.size === 0) continue;
    const { table, column } = link;
    const named = one.db.selectFrom(table.id as never).where(dynamic.ref(column) as never, 'in', keys as never);
    if (!free && !going.has(table.id)) {
      const rows = (await named.select(dynamic.ref(column) as never).distinct().execute()) as Row[];
      for (const row of rows) out.push({ key: String(row[column]), table, row: null, onHold: false });
      continue;
    }
    const rows = (await named.select([...new Set([...table.primaryKey, column])].map((name) => dynamic.ref(name)) as never).execute()) as Row[];
    for (const row of rows) {
      const label = table.primaryKey.length === 0 ? null : pkLabel(table, row);
      // A row that names itself keeps nothing but itself.
      if (table.id === one.table.id && label === String(row[column])) continue;
      const onHold = isRowHeld(one.held, one.connectionId, table.id, label);
      if (!free || onHold) out.push({ key: String(row[column]), table, row, onHold });
    }
  }
  return out;
}

/**
 * Of these rows of the table, the ones that hold the very row that holds them (`by`: a row's key, and the keys of the
 * rows of `other` that point at it): each waits for the other, so neither ever goes.
 */
export async function heldBothWays(one: LettingGo, view: SnapshotView, other: ResolvedTable, by: ReadonlyMap<string, ReadonlySet<string>>, keys: readonly unknown[]): Promise<Set<string>> {
  const out = new Set<string>();
  const single = one.table.primaryKey[0]!;
  const { dynamic } = one.db;
  for (const link of inboundOf(view, other)) {
    if (link.table.id !== one.table.id || mayEmpty(one, link)) continue;
    const rows = (await one.db.selectFrom(one.table.id as never).select([dynamic.ref(single), dynamic.ref(link.column)] as never).where(dynamic.ref(single) as never, 'in', keys as never).execute()) as Row[];
    for (const row of rows) if (by.get(String(row[single]))?.has(String(row[link.column])) === true) out.add(String(row[single]));
  }
  return out;
}

/** Empties what may be emptied of the links to these rows: inside the caller's transaction. */
export async function emptyLinks(one: Pick<LettingGo, 'table' | 'inbound' | 'walked' | 'released'>, tx: Db, keys: readonly unknown[]): Promise<void> {
  const released = one.released.filter((link) => !one.walked.has(spot(link.outbox, link.link)));
  await releaseMany(tx, released, keys);
  const done = new Set(released.map((link) => spot(link.outbox, link.link)));
  for (const link of one.inbound) {
    if (!link.nullable || one.walked.has(spot(link.table.id, link.column)) || done.has(spot(link.table.id, link.column))) continue;
    await tx
      .updateTable(link.table.id as never)
      .set({ [link.column]: null } as never)
      .where(tx.dynamic.ref(link.column) as never, 'in', keys as never)
      .execute();
  }
}

/** One transaction: the links let go, and the rows go. Answers how many went. */
async function deleteTogether(one: LettingGo, rows: readonly Row[]): Promise<number> {
  const { db, table } = one;
  const single = table.primaryKey.length === 1 ? table.primaryKey[0]! : undefined;
  const run = async (tx: Db): Promise<number> => {
    if (single !== undefined) {
      const keys = rows.map((row) => row[single]);
      await emptyLinks(one, tx, keys);
      const result = await tx.deleteFrom(table.id as never).where(tx.dynamic.ref(single) as never, 'in', keys as never).executeTakeFirst();
      return Number(result.numDeletedRows);
    }
    let gone = 0;
    for (const row of rows) {
      let statement = tx.deleteFrom(table.id as never);
      for (const key of table.primaryKey) statement = statement.where(tx.dynamic.ref(key) as never, '=', row[key] as never);
      gone += Number((await statement.executeTakeFirst()).numDeletedRows);
    }
    return gone;
  };
  return retryLockRace(() => (inTransaction(db) ? run(db) : db.transaction().execute((tx) => run(tx as unknown as Db))));
}

export interface WentAndStayed {
  /** The rows that went, as they were read. */
  went: Row[];
  /** Rows the database refused to delete, for a reason not seen beforehand. */
  refused: Row[];
  /** Rows that failed for a reason that is no refusal, and the first of those reasons. */
  failed: Row[];
  error: unknown;
}

/** Deletes these rows, a chunk at a time, and one by one where a chunk will not go. `before` runs ahead of each try with the rows about to go. */
export async function deleteRowsLettingGo(one: LettingGo, rows: readonly Row[], before?: (rows: readonly Row[]) => Promise<void>): Promise<WentAndStayed> {
  const out: WentAndStayed = { went: [], refused: [], failed: [], error: undefined };
  let inARow = 0;
  for (let at = 0; at < rows.length; at += CHUNK) {
    const chunk = rows.slice(at, at + CHUNK);
    await before?.(chunk);
    try {
      await deleteTogether(one, chunk);
      out.went.push(...chunk);
      inARow = 0;
      continue;
    } catch {
      // Which of them it was is found below, a row at a time.
    }
    for (const row of chunk) {
      try {
        await deleteTogether(one, [row]);
        out.went.push(row);
        inARow = 0;
      } catch (error) {
        if (isKeyRefusal(error) || readDbRefusal(error, one.table) !== null) {
          out.refused.push(row);
          inARow = 0;
          continue;
        }
        out.error ??= error;
        out.failed.push(row);
        inARow += 1;
        if (inARow >= GIVE_UP_AFTER) throw new SweepStopped(out);
      }
    }
  }
  return out;
}

/** The database stopped answering part of the way: what went is in `sofar`. */
export class SweepStopped extends Error {
  override name = 'SweepStopped';
  constructor(readonly sofar: WentAndStayed) {
    super('The rows could not be deleted, one after another.', { cause: sofar.error });
  }
}
