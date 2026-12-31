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
import { DefaultQueryExecutor, SingleConnectionProvider, Transaction, type ConnectionProvider, type DatabaseConnection, type Dialect, type Driver, type Kysely, type TransactionSettings } from 'kysely';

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
  /** The person at the desk (or with the business's own key) who writes it, by user where there is one; absent for a payment, a customer, a rule or a job. */
  by?: { userId: string | null } | undefined;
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
  /** What the save's own connection is spoken to with once its commit is under way ({@link lastWords}). */
  dialect: Dialect;
  driver: Driver;
  /** The handle the rows were written through. */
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

/**
 * A handle on the save's own connection, still inside its transaction, for
 * what is done right before the commit. The handle the rows were written
 * through is no good for that: from 0.29.10 on, Kysely takes no more queries
 * through a transaction whose commit was asked for, and that is this moment.
 * The two read alike: the same dialect, the same plugins.
 *
 * It ends with that work (`end`): soon after, the connection is in somebody
 * else's save.
 */
function lastWords(connection: DatabaseConnection, save: Save, db: Db): { db: Db; end: () => void } {
  const { dialect, driver } = save;
  const only = new SingleConnectionProvider(connection);
  let ended = false;
  const provider: ConnectionProvider = {
    provideConnection: async (consumer) =>
      await only.provideConnection(async (one) => {
        if (ended) throw new Error('This save is over: nothing more can be asked or written through its handle.');
        return await consumer(one);
      }),
  };
  const executor = new DefaultQueryExecutor(dialect.createQueryCompiler(), dialect.createAdapter(), provider, [...db.getExecutor().plugins]);
  return { db: new Transaction({ config: { dialect }, dialect, driver, executor }), end: () => void (ended = true) };
}

async function run(connection: DatabaseConnection): Promise<BeforeCommit | null> {
  const save = SAVES.get(connection);
  if (save === undefined || save.db === null || save.rows.size === 0) return null;
  const { db, rows, as } = save;
  save.rows = new Map();
  const last = lastWords(connection, save, db);
  try {
    return await save.watch.before(last.db, [...rows.values()], as);
  } finally {
    last.end();
  }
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
    createDriver: () => committingDriver(dialect, dialect.createDriver(), watch),
  };
}

function committingDriver(dialect: Dialect, driver: Driver, watch: CommitWatch): Driver {
  const out: Driver = {
    init: (options) => driver.init(options),
    acquireConnection: async (options) => {
      const connection = await driver.acquireConnection(options);
      SAVES.set(connection, { watch, dialect, driver, db: null, rows: new Map(), as: 'work' });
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
  const known = save.rows.get(key);
  if (known === undefined) save.rows.set(key, row);
  // One save, one hand: a rule of the row that writes it once more is still that person's save.
  else if (known.by === undefined && row.by !== undefined) known.by = row.by;
}

/** What the transaction `db` is in writes, where that is no ordinary work. */
export async function savesAs(db: Db, as: SavedAs): Promise<void> {
  const save = SAVES.get(await connectionOf(db));
  if (save !== undefined) save.as = as;
}
