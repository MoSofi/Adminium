// SPDX-License-Identifier: MIT
/**
 * THE LAST MOMENT OF A SAVE: what a transaction on a source database does
 * just before it is kept.
 *
 * An issued row's document is made of the data as it stands when the row is
 * issued (`documents/dues.ts`). A row is issued by many doors, and its lines,
 * totals and copied values are written after the row itself, so the one place
 * where the save is whole, and still a save, is right before its commit.
 * Whoever writes a row tells of it ({@link noteWritten}); the driver asks the
 * watch about those rows before it commits.
 *
 * What the watch does before the commit belongs to the save: when it throws,
 * the save is not kept. It is told of a commit that went through, and of no
 * other: a commit that answers with an error may have been kept all the same
 * (the connection was cut after it), and only the row says which.
 *
 * Only a table the watch names costs anything ({@link CommitWatch.columns}).
 * A row written by a statement of somebody's own SQL is never told of.
 */
import type { DatabaseConnection, Dialect, Driver, Kysely, TransactionSettings } from 'kysely';

type Row = Record<string, unknown>;
/** A source database's handle, and a table as the rest of the server resolves it: said here in as few words as are needed, so that nothing this file is used by is read by it. */
type Db = Kysely<Record<string, Record<string, unknown>>>;
export interface WrittenTable {
  id: string;
  schema: string;
  name: string;
  primaryKey: string[];
  columns: ReadonlyMap<string, unknown>;
}

export interface ToldRow {
  table: WrittenTable;
  pk: Row;
  /** The watched columns as the save found them; null for a row it made. */
  was: Row | null;
}

/** What was done before a commit, told once the commit went through. It may not throw. */
export interface BeforeCommit {
  kept(): Promise<void>;
}

/** `sample`: rows that were never issued to anybody. `again`: rows an undo puts back, the very ones that were there. */
export type SavedAs = 'work' | 'sample' | 'again';

export interface CommitWatch {
  /** The columns whose change is told of, or null: nothing of this table is. */
  columns(table: WrittenTable): Promise<readonly string[] | null>;
  /** The rows of one save, through its own transaction, before it is kept. */
  before(db: Db, rows: readonly ToldRow[], as: SavedAs): Promise<BeforeCommit | null>;
}

interface Save {
  watch: CommitWatch;
  /** The handle the rows were written through, still inside the transaction when it commits. */
  db: Db | null;
  rows: Map<string, ToldRow>;
  as: SavedAs;
}

const SAVES = new WeakMap<DatabaseConnection, Save>();
/** The watch of a data handle itself, outside any transaction. */
const HANDLES = new WeakMap<object, CommitWatch>();

export function registerCommitWatch(db: object, watch: CommitWatch): void {
  HANDLES.set(db, watch);
}

const forget = (connection: DatabaseConnection): void => {
  const save = SAVES.get(connection);
  if (save === undefined) return;
  save.db = null;
  save.rows = new Map();
  save.as = 'work';
};

async function run(connection: DatabaseConnection): Promise<BeforeCommit | null> {
  const save = SAVES.get(connection);
  if (save === undefined || save.db === null || save.rows.size === 0) return null;
  const { db, rows, as } = save;
  save.rows = new Map();
  return await save.watch.before(db, [...rows.values()], as);
}

/** `commit`, with what is to be done before it done, and told once it went through. */
async function committed(connection: DatabaseConnection, commit: () => Promise<void>): Promise<void> {
  const before = await run(connection);
  forget(connection);
  await commit();
  await before?.kept();
}

/** `dialect`, whose transactions ask `watch` about the rows they wrote before they are kept. */
export function committingDialect(dialect: Dialect, watch: CommitWatch): Dialect {
  return {
    createAdapter: () => dialect.createAdapter(),
    createQueryCompiler: () => dialect.createQueryCompiler(),
    createIntrospector: (db) => dialect.createIntrospector(db),
    createDriver: () => committingDriver(dialect.createDriver(), watch),
  };
}

function committingDriver(driver: Driver, watch: CommitWatch): Driver {
  const out: Driver = {
    init: (options) => driver.init(options),
    acquireConnection: async (options) => {
      const connection = await driver.acquireConnection(options);
      SAVES.set(connection, { watch, db: null, rows: new Map(), as: 'work' });
      return connection;
    },
    beginTransaction: async (connection, settings: TransactionSettings) => {
      forget(connection);
      await driver.beginTransaction(connection, settings);
    },
    commitTransaction: (connection) => committed(connection, () => driver.commitTransaction(connection)),
    rollbackTransaction: async (connection) => {
      forget(connection);
      await driver.rollbackTransaction(connection);
    },
    releaseConnection: async (connection, options) => {
      SAVES.delete(connection);
      await driver.releaseConnection(connection, options);
    },
    destroy: (options) => driver.destroy(options),
  };
  if (driver.savepoint !== undefined) out.savepoint = driver.savepoint.bind(driver);
  if (driver.rollbackToSavepoint !== undefined) out.rollbackToSavepoint = driver.rollbackToSavepoint.bind(driver);
  if (driver.releaseSavepoint !== undefined) out.releaseSavepoint = driver.releaseSavepoint.bind(driver);
  return out;
}

/** The connection a handle inside a transaction (or a `connection()`) runs on. */
async function connectionOf(db: Db): Promise<DatabaseConnection> {
  let found: DatabaseConnection | undefined;
  await db.getExecutor().provideConnection((connection) => {
    found = connection;
    return Promise.resolve();
  });
  return found!;
}

/** A transaction begun and ended by statements of our own (SQLite's `begin immediate`), whose commit the driver never sees as one. */
export async function commitByHand(db: Db, commit: () => Promise<void>): Promise<void> {
  await committed(await connectionOf(db), commit);
}

export async function forgetByHand(db: Db): Promise<void> {
  forget(await connectionOf(db));
}

/** The columns of a table whose change is told of, or null. `inside`: whether `db` is in a transaction. */
export async function watchedColumns(db: Db, table: WrittenTable, inside: boolean): Promise<readonly string[] | null> {
  const watch = inside ? SAVES.get(await connectionOf(db))?.watch : HANDLES.get(db);
  return watch === undefined ? null : await watch.columns(table);
}

/** A row of a watched table was written in the transaction `db` is in. The first word on a row stands: what the save found. */
export async function noteWritten(db: Db, row: ToldRow): Promise<void> {
  const save = SAVES.get(await connectionOf(db));
  if (save === undefined) return;
  save.db ??= db;
  const key = JSON.stringify([row.table.id, row.table.primaryKey.map((column) => String(row.pk[column]))]);
  if (!save.rows.has(key)) save.rows.set(key, row);
}

/** What the transaction `db` is in writes, where that is no ordinary work. */
export async function savesAs(db: Db, as: SavedAs): Promise<void> {
  const save = SAVES.get(await connectionOf(db));
  if (save !== undefined) save.as = as;
}
