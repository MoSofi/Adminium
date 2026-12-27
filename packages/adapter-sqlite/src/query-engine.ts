// SPDX-License-Identifier: MIT
/**
 * `createQueryEngine()` — the Kysely dialect factory for the SQLite data
 * connection (`QueryEngine`).
 *
 * `@adminium/engine` does not depend on `kysely`, so `QueryEngine.dialect`
 * is typed opaquely there; `@adminium/server` casts it to `kysely.Dialect`
 * at the composition boundary. This package owns the concrete dependency.
 *
 * Supports better-sqlite3 INSTANCE INJECTION: callers that already hold an
 * open handle (the Electron main process, tests) pass it via
 * `options.database` — the engine then never opens its own and `destroy()`
 * leaves the injected handle to its owner.
 */
import Database from 'better-sqlite3';
import { CompiledQuery, SqliteDialect, SqliteDriver, type DatabaseConnection, type Driver, type SqliteDialectConfig, type TransactionSettings } from 'kysely';

import {
  AdapterError,
  type DataConnectionConfig,
  type QueryEngine,
} from '@adminium/engine/adapter';

import { toAdapterError } from './errors.js';
import { normalizeSqliteFile } from './file.js';
import {
  SQLITE_MAX_IDENTIFIER_LENGTH,
  quoteIdentifier,
  sqliteSerializers,
} from './serialization.js';

/** The subset of a better-sqlite3 Database kysely needs (structural). */
export type InjectableDatabase = Database.Database;

/**
 * A transaction that says it writes takes the write lock as it begins: one
 * that read first could not take it any more once another process had written
 * in between, however long it waited.
 */
class WritingDriver extends SqliteDriver {
  override async beginTransaction(connection: DatabaseConnection, settings?: TransactionSettings): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw(settings?.accessMode === 'read write' ? 'begin immediate' : 'begin'));
  }
}

class WritingDialect extends SqliteDialect {
  readonly #config: SqliteDialectConfig;

  constructor(config: SqliteDialectConfig) {
    super(config);
    this.#config = config;
  }

  override createDriver(): Driver {
    return new WritingDriver(this.#config);
  }
}

export interface SqliteQueryEngineOptions {
  /** Inject an already-open handle instead of opening `config.file`. */
  database?: InjectableDatabase;
}

/** Data-role session pragmas. */
export function applyDataPragmas(db: InjectableDatabase, file: string): void {
  if (file !== ':memory:') db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
}

/**
 * Build the CRUD query port for a data-role connection. Accepts a file path /
 * DSN string or the role-branded config. The database opens lazily on first
 * query (unless injected), and `destroy()` tears it down idempotently —
 * closing only handles this engine opened itself.
 */
export function createQueryEngine(
  config: DataConnectionConfig | string,
  options: SqliteQueryEngineOptions = {},
): QueryEngine {
  const injected = options.database ?? null;
  const file =
    injected !== null
      ? null
      : typeof config === 'string'
        ? normalizeSqliteFile({ file: config })
        : normalizeSqliteFile(config);

  let owned: InjectableDatabase | null = null;
  const open = (): InjectableDatabase => {
    if (injected !== null) return injected;
    if (owned !== null) return owned;
    if (file === null || file.length === 0) {
      throw new AdapterError('UNKNOWN', 'sqlite query engine requires a file path', {
        hint: "pass { file: '/abs/path.db' } (or ':memory:'), a sqlite:// DSN, or inject a database handle",
      });
    }
    try {
      owned = new Database(file, { fileMustExist: file !== ':memory:' });
      applyDataPragmas(owned, file);
    } catch (error) {
      throw toAdapterError(error, 'sqlite open failed');
    }
    return owned;
  };

  // Kysely's SqliteDialect accepts a thunk — resolved once on first query.
  const dialectConfig: SqliteDialectConfig = {
    database: () => Promise.resolve(open()),
  };

  let destroyed = false;
  return {
    dialect: new WritingDialect(dialectConfig),
    identifiers: { quote: quoteIdentifier, maxLength: SQLITE_MAX_IDENTIFIER_LENGTH },
    serializers: sqliteSerializers,
    async destroy(): Promise<void> {
      if (destroyed) return;
      destroyed = true;
      // Injected handles belong to their owner (Electron main, tests).
      if (owned !== null) {
        owned.close();
        owned = null;
      }
    },
  };
}
