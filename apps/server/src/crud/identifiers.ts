// SPDX-License-Identifier: MIT
/**
 * Snapshot-backed identifier allowlisting: every `:table` and column name in a
 * data request resolves against the active schema snapshot — the strings that
 * reach SQL are the snapshot's own, never the client's. Unknown identifiers →
 * 422 `UNKNOWN_IDENTIFIER`; masked/secret columns → 403 `COLUMN_FORBIDDEN`.
 */

import type { LogicalType } from '@adminium/engine';

import { AppError, ForbiddenError } from '../errors.js';
import type { EffectiveFileRule, EffectiveModel, EffectiveTable } from '../connections/effective-schema.js';
import { columnPolicyFor } from '../connections/effective-schema.js';

/**
 * Text-ish logical types the `q=` quick search matches over. `enum`/`uuid`
 * are excluded — PG has no ILIKE operator for them without a cast, and
 * casting is a widget-data concern, not quick search.
 */
const TEXTISH: ReadonlySet<LogicalType> = new Set(['text', 'varchar']);

export class UnknownIdentifierError extends AppError {
  override readonly name = 'UnknownIdentifierError';

  constructor(message: string, details?: unknown) {
    super(422, 'UNKNOWN_IDENTIFIER', message, details);
  }
}

export interface ResolvedColumn {
  /** The snapshot's own column name — safe to pass to dynamic Kysely. */
  name: string;
  logicalType: LogicalType;
  nullable: boolean;
  isPrimaryKey: boolean;
  masked: boolean;
  secret: boolean;
  textish: boolean;
  /**
   * Not shown to this caller: their role's read of the table is limited to
   * other columns. Hidden as a secret column is (never read, never listed)
   * and refused by name as a masked one is (403 `COLUMN_FORBIDDEN`).
   */
  unreadable?: true;
  /** The column holds a position on the map (`column.place`) or an area (`column.area`): kept as JSON, read back as an object. */
  geo?: 'place' | 'area';
  /** The column holds files a signed-in person uploaded for it (`column.file`): one id, or a list of them read back as an array. */
  file?: EffectiveFileRule;
}

export interface ResolvedTable {
  /** Qualified snapshot id, e.g. `public.customers` — safe for SQL. */
  id: string;
  schema: string;
  name: string;
  /** Ordered PK column names; empty ⇒ read-only (no mutations, no undo). */
  primaryKey: string[];
  columns: Map<string, ResolvedColumn>;
  /** Views / PK-less tables are read-only variants. */
  readOnly: boolean;
  table: EffectiveTable;
  /** Set where the database holds a key to its type: one of another shape names no row there (`parseRecordId`). SQLite holds none to it. */
  typedKeys?: 'postgres' | 'mysql';
}

/**
 * One table of the effective model, as SQL-safe identifiers. `readable`: the
 * columns a caller's limited read shows — every other is theirs to know
 * nothing of, but the key. A link to another row is a column like any other:
 * one the list leaves out is not shown (which company a won deal is for is
 * something read, not a way through the screen).
 */
function resolveTable(table: EffectiveTable, dialect: EffectiveModel['dialect'], readable?: ReadonlySet<string>): ResolvedTable {
  const policy = columnPolicyFor(table);
  const columns = new Map<string, ResolvedColumn>();
  for (const column of table.columns) {
    const hidden = readable !== undefined && !readable.has(column.name) && !column.isPrimaryKey;
    columns.set(column.name, {
      name: column.name,
      logicalType: column.logicalType,
      nullable: column.nullable,
      isPrimaryKey: column.isPrimaryKey,
      masked: policy.masked.has(column.name),
      secret: hidden || policy.secret.has(column.name),
      // A place or an area is JSON whatever the engine keeps it in (TEXT, on SQLite): never searched as text.
      // …and a file column holds ids, not words.
      textish: TEXTISH.has(column.logicalType) && column.place !== true && column.area !== true && column.file === undefined,
      ...(column.place === true ? { geo: 'place' as const } : column.area === true ? { geo: 'area' as const } : {}),
      ...(column.file === undefined ? {} : { file: column.file }),
      ...(hidden && !policy.secret.has(column.name) ? { unreadable: true as const } : {}),
    });
  }
  return {
    id: table.id,
    schema: table.schema,
    name: table.name,
    primaryKey: [...table.primaryKey],
    columns,
    readOnly: table.kind !== 'table' || table.primaryKey.length === 0,
    table,
    ...(dialect === 'postgres' || dialect === 'mysql' ? { typedKeys: dialect } : {}),
  };
}

export class SnapshotView {
  readonly connectionId: string;
  readonly model: EffectiveModel;
  /**
   * The values of every OPTION LIST a rule on this connection names, resolved
   * when the view was built.
   *
   * They ride the view rather than being read per write for the same reason the
   * effective model does: a write path that goes to the meta store for a list is
   * a write path that pays for it on every row of a CSV import. The view's stamp
   * carries the lists' revision, so an edited list is in force on the very next
   * request.
   */
  readonly optionLists: ReadonlyMap<string, readonly string[]>;
  readonly #tables = new Map<string, ResolvedTable>();
  /** Excluded tables reached through a relation, resolved on demand. */
  readonly #linkTables = new Map<string, ResolvedTable>();
  /** Per table id, the columns a caller's limited read shows; empty for a view anyone reads whole. */
  readonly #readable: ReadonlyMap<string, ReadonlySet<string>>;

  constructor(
    connectionId: string,
    model: EffectiveModel,
    optionLists: ReadonlyMap<string, readonly string[]> = new Map(),
    /** A caller's limited reads, by table id (see {@link SnapshotView.readAs}). */
    readable: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
  ) {
    this.connectionId = connectionId;
    this.model = model;
    this.optionLists = optionLists;
    this.#readable = readable;
    for (const table of model.tables) {
      // A system table and an operator-excluded table are not addressable
      // through `/data` AT ALL.
      //
      // This index was built from every table in the model, with no filter, and
      // super-admin bypass is total (`rbac/resolver.ts`). So on the same-database
      // meta placement Adminium explicitly supports, a super admin could
      // `GET`/`PATCH`/`DELETE /api/v1/data/:conn/adminium_users` — reaching
      // Adminium's own users, sessions and audit log through the source
      // connection's CRUD routes. `table.system` has been computed by all three
      // introspectors since M3 (`SYSTEM_TABLE_PATTERN`, which matches
      // `adminium_*` and every common migration ledger) and nothing read it here.
      //
      // `excluded` is the same class of bug with a smaller blast radius: a table
      // the operator un-checked in the wizard, or excluded in Studio, was still
      // fully readable and writable through `/data` — the exclusion only ever
      // reached generation.
      //
      // Skipping them here is what makes both refusals a 422 `UNKNOWN_IDENTIFIER`
      // rather than a hidden button: the strings never enter the allowlist, so
      // every path that resolves an identifier refuses them, for every principal.
      if (table.system) continue;
      if (table.excluded === true) continue;
      const resolved = this.#resolve(table);
      this.#tables.set(table.id, resolved);
      if (table.schema === model.defaultSchema) this.#tables.set(table.name, resolved);
    }
  }

  /**
   * A table the caller reaches THROUGH another one: a link table, resolved by
   * its snapshot id.
   *
   * It exists because the index above skips excluded tables, and hiding a join
   * table in Studio is the tidy, ordinary thing to do — a relation field would
   * otherwise break on exactly the schemas somebody had kept neat. What it does
   * NOT relax is `system`: `adminium_*` and the migration ledgers stay
   * unreachable through every door, which is the whole reason the index filters
   * them.
   *
   * Nothing here is addressable as `:table`: the id never enters the allowlist,
   * so no request can name this table directly.
   */
  linkTable(tableId: string): ResolvedTable | null {
    const addressable = this.#tables.get(tableId);
    if (addressable !== undefined) return addressable;
    const cached = this.#linkTables.get(tableId);
    if (cached !== undefined) return cached;
    const table = this.model.tables.find((candidate) => candidate.id === tableId);
    if (table === undefined || table.system) return null;
    const resolved = this.#resolve(table);
    this.#linkTables.set(tableId, resolved);
    return resolved;
  }

  /** One table, with this view's limit on its read (if any): its key always shown, a link only when the limit lists it. */
  #resolve(table: EffectiveTable): ResolvedTable {
    return resolveTable(table, this.model.dialect, this.#readable.get(table.id));
  }

  /** Whether some table of this view is read only in part. */
  get readLimited(): boolean {
    return this.#readable.size > 0;
  }

  /**
   * This view as a caller whose reads of some tables are limited to some
   * columns sees it: those tables' other columns hidden, as secret columns
   * are, and refused by name. The model is the same one — rules and
   * relations read it whole — so only what is READ changes. The same view
   * when nothing is limited.
   */
  readAs(readable: ReadonlyMap<string, ReadonlySet<string>>): SnapshotView {
    if (readable.size === 0) return this;
    return new SnapshotView(this.connectionId, this.model, this.optionLists, readable);
  }

  /** Resolve the client's `:table` segment to snapshot identifiers (422 otherwise). */
  table(clientName: string): ResolvedTable {
    const resolved = this.#tables.get(clientName);
    if (resolved === undefined) {
      throw new UnknownIdentifierError(`Unknown table ${JSON.stringify(clientName)}.`, {
        table: clientName,
      });
    }
    return resolved;
  }

  /** Resolve a column; secret columns are invisible (422), and one the caller's read does not show is refused (403). */
  column(table: ResolvedTable, clientName: string): ResolvedColumn {
    const column = table.columns.get(clientName);
    if (column?.unreadable === true) {
      throw new ForbiddenError(`Column ${JSON.stringify(clientName)} is not shown to your role.`, 'COLUMN_FORBIDDEN', {
        table: table.id,
        column: clientName,
        reason: 'read-limit',
      });
    }
    if (column === undefined || column.secret) {
      throw new UnknownIdentifierError(
        `Unknown column ${JSON.stringify(clientName)} on ${table.id}.`,
        { table: table.id, column: clientName },
      );
    }
    return column;
  }

  /** Resolve a column that the caller intends to read/filter/sort (403 when masked). */
  readableColumn(table: ResolvedTable, clientName: string, canReadPii: boolean): ResolvedColumn {
    const column = this.column(table, clientName);
    if (column.masked && !canReadPii) {
      throw new ForbiddenError(
        `Column ${JSON.stringify(clientName)} is masked for your role.`,
        'COLUMN_FORBIDDEN',
        { table: table.id, column: clientName },
      );
    }
    return column;
  }

  /** Non-secret columns, for the default SELECT list. */
  selectableColumns(table: ResolvedTable): ResolvedColumn[] {
    return [...table.columns.values()].filter((column) => !column.secret);
  }

  /** Inbound relations (other tables' FKs pointing here) for reference counts. */
  inboundRelations(table: ResolvedTable): { relationId: string; fromTable: string; fromColumns: string[]; toColumns: string[] }[] {
    return this.model.relations
      .filter((relation) => relation.to.tableId === table.id && relation.through === null)
      .map((relation) => ({
        relationId: relation.id,
        fromTable: relation.from.tableId,
        fromColumns: [...relation.from.columns],
        toColumns: [...relation.to.columns],
      }));
  }
}
