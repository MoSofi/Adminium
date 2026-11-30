// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The planner.
 *
 * Desired state in, an ordered and hazard-classified `DdlPlan` out. Pure: no
 * connection, no Kysely, no SQL string. That is what lets all three dialects'
 * plans be golden-tested from one fixture set with no database in sight, and
 * it is why the executor (which needs a live `Kysely`) lives in the server.
 *
 * ─── Ordering is the part that is easy to get wrong ────────────────────────
 *
 * Creation order is a topological sort over foreign keys — the same walk as
 * `creationOrder` in the server's `add-ons/install-ddl.ts`, which an app
 * install uses. The DROP direction is its mirror: constraints before the
 * columns they name, columns before the tables they sit in, and referencing
 * tables before referenced ones. Getting it backwards does not produce a
 * subtly wrong schema — it produces a statement the database rejects, half
 * way through a partial apply.
 *
 * A foreign-key CYCLE has no such order in either direction, and both walks
 * break it at one link. On Postgres and MySQL that link becomes a step of its
 * own — an `add-fk` after the creates, a `drop-fk` before the drops. SQLite
 * keeps it inline on create (it accepts a target that does not exist yet) and
 * the compiler drops the cycle with enforcement off, because it has no
 * `ALTER TABLE … ADD/DROP CONSTRAINT` to split it with.
 *
 * ─── One subcommand per statement ──────────────────────────────────────────
 *
 * Postgres takes the STRICTEST lock any subcommand in an `ALTER TABLE` needs,
 * for the whole statement. So batching a rename (metadata) with a type change
 * (rewrite) makes the rename as expensive as the rewrite. Every step here is
 * one subcommand, and the executor emits one statement per step.
 */
import { z } from 'zod';

import type { ColumnModel, DatabaseModel, Relation, TableModel } from '../schema-model.js';
import {
  diffTableDefinitions,
  isEmptyDefinitionDiff,
  type TableDefinitionDiff,
} from './diff-definitions.js';
import { enumCheckColumn } from './edit.js';
import type { AppliedRename } from './rename.js';
import {
  classifyStep,
  ddlStepSchema,
  refusalCodeSchema,
  requiresSuperAdmin,
  worseHazard,
  type DdlStep,
  type DdlStepKind,
  type Hazard,
  type HazardContext,
} from './steps.js';

export const refusalSchema = z.strictObject({
  code: refusalCodeSchema,
  message: z.string().min(1),
  table: z.string().nullable().default(null),
  column: z.string().nullable().default(null),
});
export type Refusal = z.infer<typeof refusalSchema>;

export const ddlPlanSchema = z.strictObject({
  steps: z.array(ddlStepSchema),
  refusals: z.array(refusalSchema),
  warnings: z.array(z.strictObject({ message: z.string().min(1), table: z.string().nullable().default(null) })),
  /** Worst hazard across every step — what the confirm dialog gates on. */
  hazard: z.enum(['safe', 'locking', 'rewrite', 'lossy', 'irreversible', 'refused']),
  requiresSuperAdmin: z.boolean(),
  /**
   * Stable digest of the plan's inputs and steps. `apply` sends it back and
   * the server refuses when it no longer matches (D2, `SCHEMA_DRIFT`).
   * Computed by the caller, which owns the hash function.
   */
  checksum: z.string().min(1),
});
export type DdlPlan = z.infer<typeof ddlPlanSchema>;

export interface PlanInput {
  /** The snapshot's model, with renames already pre-applied. */
  actual: DatabaseModel;
  /** The tables the edit wants, converted to IR (`desiredTableToModel`). */
  desired: readonly TableModel[];
  /** FKs the edit wants, per table id. */
  desiredRelations?: readonly Relation[];
  /** Table ids to drop. */
  dropTables?: readonly string[];
  /** Renames that resolved, from `applyRenames`. */
  renames?: readonly AppliedRename[];
  dialect: HazardContext['dialect'];
  serverVersion: string | null;
  isMariaDb?: boolean;
  /**
   * `(tableId) => true` when the table is known to hold rows. Preflight fills
   * this from capped exact counts; unknown (`null`) is treated as "yes".
   */
  tableHasRows?: (tableId: string) => boolean | null;
}

/**
 * A required time column given `now`, added on MySQL: added empty, every row
 * already there given the current time, then made required.
 *
 * MySQL is given no `now` on such a column (a `DATETIME` there, which Adminium
 * reads on its own server's clock while the database's session is in UTC), so
 * the database has nothing to fill the rows a table already holds. It used to
 * be refused as a column with no default, which stopped a Studio "add column"
 * on any table with rows. The server compiles the fill on the clock Adminium's
 * own `now` is written on (`compile.ts`).
 */
export function fillsNowWhenAdded(
  column: Pick<ColumnModel, 'default' | 'logicalType' | 'nullable'>,
  dialect: HazardContext['dialect'],
): boolean {
  return (
    dialect === 'mysql' &&
    !column.nullable &&
    column.default?.kind === 'now' &&
    (column.logicalType === 'timestamp' || column.logicalType === 'timestamptz')
  );
}

/**
 * A column given `now`, added on SQLite: part of the table's rebuild when the
 * table holds rows (or may).
 *
 * SQLite refuses `ADD COLUMN … DEFAULT (datetime('now', 'localtime'))` on a
 * table that has rows — "Cannot add a column with non-constant default",
 * required or not — and takes it on an empty one. A rebuilt table's `CREATE
 * TABLE` carries the default, and the row copy leaves the new column out, so
 * every row already there is given the current time: the same outcome MySQL
 * reaches by adding it empty and filling it (`fillsNowWhenAdded`).
 */
export function clockDefaultNeedsRebuild(
  column: Pick<ColumnModel, 'default'>,
  dialect: HazardContext['dialect'],
): boolean {
  return dialect === 'sqlite' && column.default?.kind === 'now';
}

let stepCounter = 0;
/** Deterministic within a plan: ordinal, not random (plans are hashed). */
function nextId(kind: DdlStepKind): string {
  stepCounter += 1;
  return `${kind}-${stepCounter}`;
}

function make(
  kind: DdlStepKind,
  table: string,
  ctx: HazardContext,
  opts: {
    column?: string | null;
    /** The constraint's name as the database spells it, when there is one. */
    constraint?: string | null;
    summary: string;
    detail?: Parameters<typeof classifyStep>[2];
    dependsOn?: string[];
    outsideTransaction?: boolean;
    /** `rename-column`: the new name. */
    renameTo?: string | null;
  },
): { step: DdlStep; needsRebuild: boolean } {
  const verdict = classifyStep(kind, ctx, opts.detail);
  const step: DdlStep = {
    id: nextId(kind),
    kind,
    table,
    column: opts.column ?? null,
    constraint: opts.constraint ?? null,
    hazard: verdict.hazard,
    requiresSuperAdmin: requiresSuperAdmin(verdict.hazard),
    summary: opts.summary,
    rationale: verdict.rationale,
    consequences: [],
    dependsOn: opts.dependsOn ?? [],
    outsideTransaction: opts.outsideTransaction ?? false,
    refusal: verdict.refusal ?? null,
    renameTo: opts.renameTo ?? null,
  };
  return { step, needsRebuild: verdict.needsRebuild === true };
}

/**
 * The table a link points at, among `tables`, by id or by bare name.
 *
 * A foreign key to a table the SAME edit creates names it bare (`invoices`):
 * that table has no id until it exists, and the validator resolves it by name.
 * Looking it up by id alone found nothing, so two new tables were created in
 * declaration order whatever their links said — a child declared before its
 * parent failed on Postgres and MySQL with "relation … does not exist".
 */
function targetAmong(tables: readonly TableModel[], tableId: string): TableModel | undefined {
  return tables.find((t) => t.id === tableId) ?? tables.find((t) => t.name === tableId);
}

/**
 * Topological order over the FKs an edit creates — the walk `install-ddl.ts`'s
 * `creationOrder` uses, kept identical including its ruling on cycles: two
 * tables referencing each other is legal in every dialect that supports
 * post-hoc constraints, and refusing it here would refuse a schema the
 * operator could write by hand. The walk breaks a cycle by creating a table
 * before one it references; `planDdl` adds that link once both exist.
 */
function creationOrder(tables: readonly TableModel[], relations: readonly Relation[]): TableModel[] {
  const fksOf = new Map<string, string[]>();
  for (const r of relations) {
    if (r.kind !== 'declared-fk') continue;
    const list = fksOf.get(r.from.tableId) ?? [];
    list.push(r.to.tableId);
    fksOf.set(r.from.tableId, list);
  }
  const emitted = new Set<string>();
  const order: TableModel[] = [];
  const visit = (table: TableModel, seen: Set<string>): void => {
    if (emitted.has(table.id) || seen.has(table.id)) return;
    seen.add(table.id);
    for (const targetId of fksOf.get(table.id) ?? []) {
      const target = targetAmong(tables, targetId);
      if (target !== undefined) visit(target, seen);
    }
    if (emitted.has(table.id)) return;
    emitted.add(table.id);
    order.push(table);
  };
  for (const t of tables) visit(t, new Set());
  return order;
}

/** The drop direction: referencing tables before the tables they reference. */
function dropOrder(ids: readonly string[], relations: readonly Relation[]): string[] {
  const set = new Set(ids);
  const referencedBy = new Map<string, string[]>();
  for (const r of relations) {
    if (r.kind !== 'declared-fk') continue;
    if (!set.has(r.to.tableId)) continue;
    const list = referencedBy.get(r.to.tableId) ?? [];
    if (set.has(r.from.tableId)) list.push(r.from.tableId);
    referencedBy.set(r.to.tableId, list);
  }
  const emitted = new Set<string>();
  const order: string[] = [];
  const visit = (id: string, seen: Set<string>): void => {
    if (emitted.has(id) || seen.has(id)) return;
    seen.add(id);
    for (const dependent of referencedBy.get(id) ?? []) visit(dependent, seen);
    if (emitted.has(id)) return;
    emitted.add(id);
    order.push(id);
  };
  for (const id of ids) visit(id, new Set());
  return order;
}

/**
 * The links the drop walk could not honour: a table dropped LATER references
 * one dropped earlier. Only a cycle among the dropped tables produces one, and
 * no order avoids it — Postgres refuses the earlier DROP ("other objects
 * depend on it"), MySQL too ("referenced by a foreign key constraint"), and
 * SQLite's implicit DELETE fails once rows link the tables both ways.
 */
export function dropCycleLinks(order: readonly string[], relations: readonly Relation[]): Relation[] {
  const at = new Map(order.map((id, index) => [id, index]));
  return relations.filter((r) => {
    if (r.kind !== 'declared-fk' || r.from.tableId === r.to.tableId) return false;
    const from = at.get(r.from.tableId);
    const to = at.get(r.to.tableId);
    return from !== undefined && to !== undefined && from > to;
  });
}

/**
 * Build the plan.
 *
 * `checksum` is left as the empty string here and filled by the caller — the
 * engine has no hash primitive it wants to own, and `snapshot/hash.ts`'s
 * `sha256Hex` is the server's to apply over the canonical JSON.
 */
export function planDdl(input: PlanInput): Omit<DdlPlan, 'checksum'> {
  stepCounter = 0;
  const steps: DdlStep[] = [];
  const refusals: Refusal[] = [];
  const warnings: { message: string; table: string | null }[] = [];
  const desiredRelations = input.desiredRelations ?? [];
  const actualByIdRaw = new Map(input.actual.tables.map((t) => [t.id, t]));
  const hasRows = input.tableHasRows ?? (() => null);

  const ctxFor = (tableId: string): HazardContext => ({
    dialect: input.dialect,
    serverVersion: input.serverVersion,
    tableHasRows: hasRows(tableId),
    ...(input.isMariaDb === undefined ? {} : { isMariaDb: input.isMariaDb }),
  });

  const push = (made: { step: DdlStep; needsRebuild: boolean }): DdlStep => {
    if (made.step.refusal !== null) {
      refusals.push({
        code: made.step.refusal,
        message: made.step.rationale,
        table: made.step.table,
        column: made.step.column,
      });
    }
    steps.push(made.step);
    return made.step;
  };

  // --- 1. renames first ----------------------------------------------------
  // A rename must precede every other step on that table, because every later
  // step names the table by its NEW name (the diff ran on the renamed model).
  for (const rename of input.renames ?? []) {
    const ctx = ctxFor(rename.newTableId);
    if (rename.kind === 'table') {
      push(
        make('rename-table', rename.tableId, ctx, {
          summary: `Rename ${rename.from} to ${rename.to}`,
        }),
      );
    } else {
      push(
        make('rename-column', rename.newTableId, ctx, {
          column: rename.from,
          renameTo: rename.to,
          summary: `Rename ${rename.from} to ${rename.to} on ${rename.newTableId}`,
        }),
      );
    }
  }

  /** `public.clients` → `clients` — what a summary should say out loud. */
  const bareTableName = (id: string): string => id.slice(id.lastIndexOf('.') + 1);

  // --- 2. creates, in dependency order -------------------------------------
  //
  // A new table's foreign keys are part of its CREATE, not steps of their own.
  //
  // They were separate `add-fk` steps once, and the review argument for that was
  // good — "Link client_id to clients(id)" is the thing the operator clicked and
  // it deserves its own line. It was also wrong on the engine Adminium ships on
  // the desktop: SQLite has no `ALTER TABLE … ADD CONSTRAINT` at all, so every
  // new table with a link applied HALF — the table created, the constraint a
  // syntax error, the change reported `partial`. Its only other route is the
  // 12-step rebuild, and rebuilding a table created two statements ago to
  // add a constraint that could have been in the CREATE is not a design.
  //
  // Nothing is lost by inlining. A table being created is empty, so its FK is
  // `safe` on all three dialects — none of `add-fk`'s interesting hazards (the
  // full scan, postgres's `NOT VALID` + validate) can apply to zero rows. The
  // review still shows the constraint, because D2 makes the SQL the preview and
  // the `FOREIGN KEY` clause is in it; the summary names the links as well.
  //
  // The earlier bug this replaces was worse and must not come back: a
  // `foreignKeys` entry on a new table was accepted by the route, validated by
  // the coherence checks, and then never planned at all — the table created
  // without the constraint and nothing said so.
  //
  // Except the link that closes a CYCLE between two new tables (`orders →
  // invoices`, `invoices → orders`). Whichever is created first references one
  // that does not exist yet, which SQLite accepts and Postgres and MySQL
  // refuse. There it is an `add-fk` after the creates; the compiler leaves it
  // out of the CREATE because this step exists.
  const creates = input.desired.filter((t) => !actualByIdRaw.has(t.id));
  const createOrder = creationOrder(creates, desiredRelations);
  const createdAt = new Map(createOrder.map((t, index) => [t.id, index]));
  const closing = new Set(
    input.dialect === 'sqlite'
      ? []
      : desiredRelations.filter((r) => {
          if (r.kind !== 'declared-fk') return false;
          const from = createdAt.get(r.from.tableId);
          const target = targetAmong(createOrder, r.to.tableId);
          const to = target === undefined ? undefined : createdAt.get(target.id);
          return from !== undefined && to !== undefined && to > from;
        }),
  );
  for (const table of createOrder) {
    const links = desiredRelations.filter((r) => r.from.tableId === table.id && !closing.has(r));
    const columns = `${table.columns.length} column${table.columns.length === 1 ? '' : 's'}`;
    const linkText =
      links.length === 0
        ? ''
        : `, linked to ${links.map((r) => bareTableName(r.to.tableId)).join(', ')}`;
    push(
      make('create-table', table.id, ctxFor(table.id), {
        summary: `Create table ${table.name} with ${columns}${linkText}`,
      }),
    );
  }
  for (const link of closing) {
    const made = make('add-fk', link.from.tableId, ctxFor(link.from.tableId), {
      column: link.from.columns[0] ?? null,
      summary:
        `Link ${link.from.columns.join(', ')} to ${bareTableName(link.to.tableId)}` +
        `(${link.to.columns.join(', ')}), now that both tables exist`,
    });
    // Both tables were created a moment ago and are empty, so none of
    // `add-fk`'s scan or lock hazards apply — and a `locking` verdict would
    // send preflight to count the rows of a table that does not exist yet.
    push({
      ...made,
      step: {
        ...made.step,
        hazard: 'safe',
        requiresSuperAdmin: requiresSuperAdmin('safe'),
        rationale: 'Both tables are created empty by this change, so there are no rows to check.',
      },
    });
  }

  // --- 3. alters -----------------------------------------------------------
  for (const desired of input.desired) {
    const actual = actualByIdRaw.get(desired.id);
    if (actual === undefined) continue; // handled as a create
    const diff = diffTableDefinitions(actual, desired, {
      actualFks: input.actual.relations.filter(
        (r) => r.kind === 'declared-fk' && r.from.tableId === desired.id,
      ),
      desiredFks: desiredRelations.filter((r) => r.from.tableId === desired.id),
    });
    if (isEmptyDefinitionDiff(diff)) continue;
    // The columns a foreign key of the table leads with: on MySQL an index must keep leading with each.
    const linkedLeads = new Set(
      input.actual.relations
        .filter((r) => r.kind === 'declared-fk' && r.from.tableId === desired.id)
        .flatMap((r) => (r.from.columns[0] === undefined ? [] : [r.from.columns[0]])),
    );
    planAlters(diff, actual, desired, ctxFor(desired.id), push, warnings, linkedLeads);
  }

  // --- 4. drops, in the mirror order ---------------------------------------
  const doomed = dropOrder(input.dropTables ?? [], input.actual.relations);
  if (input.dialect !== 'sqlite') {
    for (const link of dropCycleLinks(doomed, input.actual.relations)) {
      push(
        make('drop-fk', link.from.tableId, ctxFor(link.from.tableId), {
          column: link.from.columns[0] ?? null,
          constraint: link.constraintName,
          summary:
            `Drop foreign key ${link.constraintName ?? link.from.columns.join(', ')} → ` +
            `${bareTableName(link.to.tableId)}, so tables that reference each other can be dropped`,
        }),
      );
    }
  }
  for (const id of doomed) {
    const table = actualByIdRaw.get(id);
    push(
      make('drop-table', id, ctxFor(id), {
        summary: `Drop table ${table?.name ?? id} and all of its data`,
      }),
    );
  }

  const hazard = steps.reduce<Hazard>((worst, s) => worseHazard(worst, s.hazard), 'safe');
  return {
    steps,
    refusals,
    warnings,
    hazard,
    requiresSuperAdmin: steps.some((s) => s.requiresSuperAdmin),
  };
}

/**
 * Emit the steps for one table's definition diff, in an order the database
 * will accept: drop constraints, then columns, then change what remains, then
 * add columns, then add constraints. Adding a constraint before the column it
 * names is the classic partial-apply failure.
 */
function planAlters(
  diff: TableDefinitionDiff,
  actual: TableModel,
  desired: TableModel,
  ctx: HazardContext,
  push: (made: { step: DdlStep; needsRebuild: boolean }) => DdlStep,
  warnings: { message: string; table: string | null }[],
  /** The columns the table's foreign keys lead with. */
  linkedLeads: ReadonlySet<string> = new Set(),
): void {
  const id = diff.tableId;
  const lite = ctx.dialect === 'sqlite';
  /*
   * MySQL indexes a foreign key's column with an index that leads with it,
   * and refuses to drop the one that does while no other does (error 1553):
   * a unique made with the table is that index for its first column. Such a
   * rule (or index) going is dropped AFTER the indexes this change adds, so
   * the one that takes its place is there first. Not when an added rule takes
   * its very name: that one can only be made once it is gone.
   */
  const addedNames = new Set([...diff.uniquesAdded.map((u) => u.name), ...diff.indexesAdded.map((i) => i.name)].filter((name): name is string => name !== null && name !== undefined));
  // A link this change drops needs no index; a rule over a column it drops goes before the column does.
  const unlinked = new Set(diff.fksRemoved.flatMap((fk) => (fk.columns[0] === undefined ? [] : [fk.columns[0]])));
  const servesLink = (columns: readonly string[], name: string | null | undefined): boolean =>
    ctx.dialect === 'mysql' &&
    columns[0] !== undefined &&
    linkedLeads.has(columns[0]) &&
    !unlinked.has(columns[0]) &&
    !columns.some((column) => diff.removedColumns.includes(column)) &&
    (name === null || name === undefined || !addedNames.has(name));
  const lateDrops: { step: DdlStep; needsRebuild: boolean }[] = [];

  /**
   * On SQLite, any step the classifier marks `needsRebuild` collapses into ONE
   * `rebuild-table` step for the whole table — running four rebuilds for four
   * changed columns would copy the table four times.
   */
  let rebuildNeeded = false;
  /** Columns that go inside the rebuild rather than by a step of their own. */
  const droppedInRebuild: string[] = [];
  const emit = (made: { step: DdlStep; needsRebuild: boolean }): void => {
    if (lite && made.needsRebuild) {
      rebuildNeeded = true;
      return;
    }
    push(made);
  };

  // --- drops (constraints, then columns) -----------------------------------
  for (const fk of diff.fksRemoved) {
    emit(
      make('drop-fk', id, ctx, {
        // The link's own name and column travel with the step: it is in no desired document, so the compiler finds it in the actual schema by them.
        constraint: fk.constraintName ?? null,
        column: fk.columns.length === 1 ? (fk.columns[0] ?? null) : null,
        summary: `Drop foreign key ${fk.constraintName ?? fk.columns.join(', ')} → ${fk.toTable}`,
      }),
    );
  }
  for (const u of diff.uniquesRemoved) {
    // Its own name travels with the step, as a dropped index's does: the compiler must never guess one.
    const made = make('drop-unique', id, ctx, { constraint: u.name ?? null, summary: `Drop unique constraint on ${u.columns.join(', ')}` });
    if (servesLink(u.columns, u.name)) lateDrops.push(made);
    else emit(made);
  }
  for (const c of diff.checksRemoved) {
    emit(
      make('drop-check', id, ctx, {
        column: enumCheckColumn(c.expression, actual.columns.map((col) => col.name)),
        constraint: c.name,
        summary: `Drop check constraint ${c.name ?? c.expression}`,
      }),
    );
  }
  for (const i of diff.indexesRemoved) {
    // The index's own name travels with the step: the compiler must never guess one.
    const made = make('drop-index', id, ctx, { constraint: i.name ?? null, summary: `Drop index ${i.name ?? i.columns.join(', ')}` });
    if (servesLink(i.columns, i.name)) lateDrops.push(made);
    else emit(made);
  }
  if (diff.pkChanged !== null && diff.pkChanged.from.length > 0) {
    emit(make('drop-pk', id, ctx, { summary: `Drop primary key (${diff.pkChanged.from.join(', ')})` }));
  }
  for (const name of diff.removedColumns) {
    /*
     * SQLite's DROP COLUMN refuses a column that a constraint still names,
     * and a constraint only goes in the rebuild, which runs last. So where the
     * table is rebuilt anyway, the column goes in the rebuild (it is built
     * from the desired table, which no longer has it) and is said here,
     * rather than as an ALTER that would stop the change halfway.
     */
    if (lite && rebuildNeeded) {
      droppedInRebuild.push(name);
      warnings.push({ message: `${actual.name}.${name} and its data are dropped in the rebuild.`, table: id });
      continue;
    }
    emit(make('drop-column', id, ctx, { column: name, summary: `Drop column ${name} and its data` }));
  }

  // --- column changes ------------------------------------------------------
  for (const change of diff.changedColumns) {
    if (change.typeChanged !== null) {
      emit(
        make('alter-column-type', id, ctx, {
          column: change.column,
          summary: `Change ${change.column} from ${change.typeChanged.from.logicalType} to ${change.typeChanged.to.logicalType}`,
          detail: { typeFrom: change.typeChanged.from, typeTo: change.typeChanged.to },
        }),
      );
    }
    if (change.nullabilityChanged !== null) {
      emit(
        make(change.nullabilityChanged.nowNullable ? 'drop-not-null' : 'set-not-null', id, ctx, {
          column: change.column,
          summary: change.nullabilityChanged.nowNullable
            ? `Allow NULL in ${change.column}`
            : `Require a value in ${change.column}`,
        }),
      );
    }
    if (change.defaultChanged !== null) {
      /*
       * Auto-increment is NOT a default. It is an identity sequence on
       * postgres, a column attribute on MySQL and the rowid alias on SQLite, so
       * it gets its own two step kinds — and a change FROM auto-increment TO a
       * real default is both of them, in that order, because the identity has
       * to be detached before the column will accept one (postgres refuses
       * `DROP DEFAULT` on an identity column by name).
       */
      // `defaultChanged` carries RENDERED defaults (`diff-definitions.ts:149`),
      // so the kind is the string itself — `'autoincrement'`, `'now'`,
      // `'literal:0'`. Reading `.kind` off it compiled, matched nothing, and
      // left every identity change planned as the `set-default` that throws.
      const wasIdentity = change.defaultChanged.from === 'autoincrement';
      const wantsIdentity = change.defaultChanged.to === 'autoincrement';
      if (wasIdentity && !wantsIdentity) {
        emit(
          make('drop-identity', id, ctx, {
            column: change.column,
            summary: `Stop generating ${change.column} automatically`,
          }),
        );
      }
      if (wantsIdentity && !wasIdentity) {
        emit(
          make('set-identity', id, ctx, {
            column: change.column,
            summary: `Generate ${change.column} automatically`,
          }),
        );
      } else if (change.defaultChanged.to !== null && !wantsIdentity) {
        emit(
          make('set-default', id, ctx, {
            column: change.column,
            summary: `Set the default on ${change.column}`,
          }),
        );
      } else if (change.defaultChanged.to === null && !wasIdentity) {
        // `drop-identity` already removed it; a second `drop-default` would be
        // a no-op on postgres and another whole-table copy on MySQL.
        emit(
          make('drop-default', id, ctx, {
            column: change.column,
            summary: `Remove the default on ${change.column}`,
          }),
        );
      }
    }
    if (change.commentChanged !== null) {
      emit(make('set-comment', id, ctx, { column: change.column, summary: `Update the comment on ${change.column}` }));
    }
  }

  // --- adds (columns, then constraints) ------------------------------------
  const lastColumnName = desired.columns[desired.columns.length - 1]?.name;
  for (const name of diff.addedColumns) {
    const column = desired.columns.find((c) => c.name === name);
    if (column !== undefined && fillsNowWhenAdded(column, ctx.dialect)) {
      /*
       * Two steps, so the review shows what really happens: the column goes in
       * empty and every row already there is given the current time, then it
       * is made required. MySQL commits each statement as it runs, so they
       * cannot share a transaction; a failure between them leaves the column
       * added and not yet required, and the ledger says which step stopped.
       */
      const added = make('add-column', id, ctx, {
        column: name,
        summary: `Add column ${name} (${column.dbType}), giving every row already there the current time`,
        detail: { columnNullable: true, hasDefault: false, fillsRows: true, isLastPosition: name === lastColumnName },
      });
      emit(added);
      emit(make('set-not-null', id, ctx, { column: name, summary: `Require ${name} on every row`, dependsOn: [added.step.id] }));
      continue;
    }
    emit(
      make('add-column', id, ctx, {
        column: name,
        summary: `Add column ${name}${column === undefined ? '' : ` (${column.dbType})`}`,
        detail: {
          columnNullable: column?.nullable ?? true,
          hasDefault: (column?.default ?? null) !== null,
          isLastPosition: name === lastColumnName,
          // Rebuilt, on SQLite, when the table has rows (the classifier asks).
          clockDefault: column !== undefined && clockDefaultNeedsRebuild(column, ctx.dialect),
        },
      }),
    );
  }
  if (diff.pkChanged !== null && diff.pkChanged.to.length > 0) {
    emit(make('set-pk', id, ctx, { summary: `Set the primary key to (${diff.pkChanged.to.join(', ')})` }));
  }
  for (const u of diff.uniquesAdded) {
    // Named, and its column said, so each of two added in one plan is compiled as itself.
    emit(
      make('add-unique', id, ctx, {
        column: u.columns.length === 1 ? (u.columns[0] ?? null) : null,
        constraint: u.name,
        summary: `Require ${u.columns.join(', ')} to be unique`,
      }),
    );
  }
  for (const c of diff.checksAdded) {
    const column = enumCheckColumn(c.expression, desired.columns.map((col) => col.name));
    emit(
      make('add-check', id, ctx, {
        column,
        constraint: c.name,
        summary:
          column === null
            ? `Restrict values with ${c.name ?? 'a check constraint'}`
            : `Restrict ${column} to its allowed values`,
      }),
    );
  }
  for (const i of diff.indexesAdded) {
    /*
     * A unique index is named, and its column said, so it is made as itself:
     * UNIQUE, under its own name, and each of two in one plan as its own.
     */
    emit(
      i.unique
        ? make('add-index', id, ctx, {
            column: i.columns.length === 1 ? (i.columns[0] ?? null) : null,
            constraint: i.name,
            summary: `Require ${i.columns.join(', ')} to be unique`,
          })
        : make('add-index', id, ctx, {
            column: i.columns.length === 1 ? (i.columns[0] ?? null) : null,
            constraint: i.name,
            summary: `Index ${i.columns.join(', ')}`,
          }),
    );
  }
  // The rules and indexes a link's column was indexed by, once what replaces them is there.
  for (const made of lateDrops) emit(made);
  for (const fk of diff.fksAdded) {
    /*
     * A link on a column this same change ADDS, nullable with no default, is
     * part of that column on SQLite: `ADD COLUMN … REFERENCES` is the one
     * constraint SQLite can add in place (every existing row starts NULL, so
     * none can break it). The add-column step compiles it; a separate add-fk
     * here would only be the 12-step rebuild, copying every row to add a link
     * no row has yet.
     */
    const [only] = fk.columns;
    const added = only === undefined || fk.columns.length !== 1 ? undefined : desired.columns.find((c) => c.name === only);
    if (lite && added !== undefined && diff.addedColumns.includes(only!) && added.nullable && added.default === null) continue;
    emit(
      make('add-fk', id, ctx, {
        column: fk.columns[0] ?? null,
        summary: `Link ${fk.columns.join(', ')} to ${fk.toTable}(${fk.toColumns.join(', ')})`,
      }),
    );
  }
  for (const change of diff.fksActionsChanged) {
    // A referential-action change has no ALTER form anywhere: the constraint is
    // dropped and re-added. Two steps, so the review shows what really happens.
    emit(
      make('drop-fk', id, ctx, {
        summary: `Drop foreign key ${change.from.constraintName ?? change.from.columns.join(', ')} to change its rules`,
      }),
    );
    emit(
      make('add-fk', id, ctx, {
        summary: `Re-add the foreign key to ${change.to.toTable} with ON DELETE ${change.to.onDelete ?? 'NO ACTION'}`,
      }),
    );
  }
  if (diff.commentChanged !== null) {
    emit(make('set-table-comment', id, ctx, { summary: `Update the comment on ${actual.name}` }));
  }

  if (rebuildNeeded) {
    const rebuild = make('rebuild-table', id, ctx, {
      summary: `Rebuild ${actual.name}: SQLite cannot express these changes as ALTER statements`,
    });
    /*
     * A rebuild that takes columns with it destroys their data, so it is held
     * to exactly what a `drop-column` is: lossy, and Super Admin's alone. The
     * step that would have said so was folded in above; without this the
     * rebuild would read as a plain rewrite and anyone who may edit the
     * schema could drop a column that sits under a rule.
     */
    if (droppedInRebuild.length > 0) {
      const lossy = classifyStep('drop-column', ctx);
      rebuild.step.hazard = lossy.hazard;
      rebuild.step.requiresSuperAdmin = requiresSuperAdmin(lossy.hazard);
      rebuild.step.summary = `Rebuild ${actual.name}, dropping ${droppedInRebuild.join(', ')} and ${droppedInRebuild.length === 1 ? 'its' : 'their'} data`;
      rebuild.step.rationale = `${rebuild.step.rationale} ${lossy.rationale}`;
    }
    push(rebuild);
    warnings.push({
      message:
        `${actual.name} is rebuilt rather than altered. Every row is copied, and indexes and triggers ` +
        'are recreated afterwards.',
      table: id,
    });
  }
}
