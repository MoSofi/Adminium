// SPDX-License-Identifier: MIT
/**
 * Rows only as visible as their parent: a resource that says `visibleWith`
 * reaches a row only where its PARENT resource, in the same scope and for the
 * same session, reaches the row it belongs to — a draft's lines stay as hidden
 * as the draft, an unshared deliverable's versions as hidden as it.
 *
 * ── WHY AN EXISTS, AND NEVER A COPIED COLUMN ────────────────────────────────
 * Child tables often carry the person's key too (`client_id` on a line), for
 * the desk's convenience. It is not an authority: a staff edit, an import or a
 * copy rule can put any value there, and the child's own row says nothing
 * about the parent's state. So a child is filtered by an EXISTS over the
 * parent's WHOLE compiled scope — its claim, its conditions (fixed and
 * calendar), and, when the parent is itself a child, ITS parent in turn. Two
 * steps at most (`scope.ts` refuses more). The link runs either way:
 * `localColumn` of the child equals `foreignColumn` of the parent, which is
 * the child's key to the parent or the parent's key to the child
 * (a proposal points at the terms version it was sent with).
 *
 * ── A PARENT OPEN ONLY TO HOLDERS (`holds: true`) ──────────────────────────
 * A parent's `holds` is not in its scope: it is worked out for one person at
 * one moment. A child that says `holds: true` asks it too, so a comment is
 * seen only where its post could be read now. The caller works out what the
 * person holds for the parent and brings it (`held`); its filter joins the
 * parent's inside the EXISTS. Without it the child is unreachable: a door that
 * does not ask is shut, never open. One level only. A child that does not say
 * so follows its parent's scope alone (somebody whose plan ended still reads
 * the decision about what they wrote).
 *
 * ── HOW IT REACHES THE LIST ────────────────────────────────────────────────
 * The list and the one-row read are `runList`, whose mandatory predicate is a
 * single-table filter. The EXISTS reaches it through the database handle
 * instead: a plugin that ANDs it into the WHERE of the statement the list
 * runs — a SELECT from the child's own table, or the capped count of one
 * (`select count(*) from (select … from child limit n)`, where it goes inside,
 * before the limit) — and refuses any other statement outright. A read that became something else would fail closed,
 * never read unscoped.
 *
 * ── WHAT A CREATE PROVES ───────────────────────────────────────────────────
 * A child entry may create (a client's note on a deliverable). Every foreign
 * key the new row carries must name a row this key's session can READ,
 * through the resources on that table — the parent by its whole scope — and
 * when the row points at a table twice over (a note's version and its
 * deliverable), the two must agree: the version must belong to that
 * deliverable. Checked inside the write's own transaction, with the
 * referenced row held for share, so a parent withdrawn at the same moment is
 * either seen withdrawn or stays as it was until the note is in.
 */
import {
  AliasNode,
  QueryNode,
  SelectQueryNode,
  sql,
  type Expression,
  type Kysely,
  type KyselyPlugin,
  type OperationNode,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryResult,
  type RootOperationNode,
  type SqlBool,
  type UnknownRow,
} from 'kysely';

import type { Dialect } from '@adminium/engine';

import type { SourceDatabase } from '../connections/manager.js';
import { compileFilter, type RecordFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { RowTest } from '../crud/row-limit.js';
import type { HoldsAnswer } from './holds.js';
import { claimPredicateFor, combinePredicates, type PublicSessionContext } from './claim.js';
import { mandatoryAt } from './relative-filters.js';
import { VISIBLE_WITH_MAX_STEPS, type CompiledResource, type CompiledScope, type ScopeChild, type VisibleWith } from './scope.js';
import { familyAsk, readersFor } from './readers.js';

/** The parent a resource's rows are visible with, or null — absent reads as none. */
export function parentOf(resource: Pick<CompiledResource, 'visibleWith'>): VisibleWith | null {
  return resource.visibleWith ?? null;
}

/** One step up: the parent, its table, and everything it narrows its own rows by. */
export interface VisibilityStep {
  link: VisibleWith;
  parent: CompiledResource;
  table: ResolvedTable;
  /** The parent's mandatory filter and its claim, for this session, now. */
  predicate: RecordFilter | null;
}

/** Whether a resource's rows can be reached at all, and the steps an EXISTS walks when they can. */
export type Visibility = { reachable: false } | { reachable: true; steps: readonly VisibilityStep[]; /** On a screen's entry held to its staff member (`ofStaff`): the test their rows pass. */ rows?: RowTest | undefined };

const UNREACHABLE: Visibility = { reachable: false };

/**
 * What a session reaches of `resource` through its parents. A resource with
 * no `visibleWith` answers with no steps (its own claim is the caller's
 * business). A child answers unreachable — the one 404 — when there is no
 * session, or any parent is missing, cannot be read, needs a level the
 * session lacks, or belongs to another identity.
 */
export function visibilityOf(input: {
  scope: CompiledScope;
  resource: CompiledResource;
  session: PublicSessionContext | null;
  view: SnapshotView;
  now?: Date;
  /** What the person holds for the parent, where the resource asks (`visibleWith.holds`). Absent: it was not asked, so nothing is reached. */
  held?: HoldsAnswer | undefined;
  /** The rows of the parent held in the address this session proved, where the parent is read by it (`heldBy`). Absent or null: nothing is reached. */
  addressed?: RecordFilter | null | undefined;
}): Visibility {
  const { scope, session, view } = input;
  const asks = parentOf(input.resource)?.holds === true;
  if (asks && (session === null || input.held === undefined || input.held.kind === 'none')) return UNREACHABLE;
  if (parentOf(input.resource) === null) return { reachable: true, steps: [] };
  const steps: VisibilityStep[] = [];
  let at = input.resource;
  const seen = new Set<string>([at.ref]);
  for (let link = parentOf(at); link !== null; link = parentOf(at)) {
    if (steps.length >= VISIBLE_WITH_MAX_STEPS) return UNREACHABLE;
    // One level: a parent gated for its child has no parent, and is nobody's grandparent.
    if (steps.length > 0 && (asks || link.holds === true)) return UNREACHABLE;
    const parent = scope.byRef.get(link.ref);
    if (parent === undefined || seen.has(parent.ref) || !parent.actions.has('read') || parent.kind !== 'records') return UNREACHABLE;
    seen.add(parent.ref);
    // A screen's rows, and rows for families, are held by the read of that table itself: nothing is seen through them.
    if (parent.ofStaff === true || parent.family === true) return UNREACHABLE;
    if (parent.level === 'verified' && session?.level !== 'verified') return UNREACHABLE;
    // A parent's own `claim` (a person's rows), or none when it is a child in turn.
    const claim = claimPredicateFor(parent, session);
    if (!claim.reachable) return UNREACHABLE;
    let table: ResolvedTable;
    try {
      table = view.table(parent.table);
    } catch {
      return UNREACHABLE;
    }
    // What a row asks beyond holding (an address on it, a code) is asked by a read of that table itself.
    if (link.holds === true && (parent.holds === undefined || parent.heldBy !== undefined || (parent.unlockBy ?? null) !== null)) return UNREACHABLE;
    /*
     * A parent read by the address a session proved has no claim to narrow it: its rows are that address's alone. So
     * the filter is asked for here, for a read one step below it, and with none given nothing is reached.
     */
    let mine = claim.predicate;
    if (parent.heldBy !== undefined) {
      if (steps.length > 0 || session === null || session.level !== 'verified' || (input.addressed ?? null) === null || parentOf(parent) !== null) return UNREACHABLE;
      if ([...input.resource.actions].some((action) => action !== 'read')) return UNREACHABLE;
      mine = combinePredicates(mine, input.addressed!);
    }
    const own = combinePredicates(mandatoryAt(parent.where, table, scope.timezone, input.now), mine);
    steps.push({ link, parent, table, predicate: link.holds === true && input.held?.kind === 'only' ? combinePredicates(own, input.held.filter) : own });
    at = parent;
  }
  /*
   * The chain ends on a resource a person claims — or (LA24) on a list anyone reads, whose children are then read by
   * anyone, only where the list's own filters keep the parent row (a published course's outline), and never changed.
   */
  if (readByAnyone(at)) return [...input.resource.actions].every((action) => action === 'read') ? { reachable: true, steps } : UNREACHABLE;
  // Its parent's rows are a person's by what they hold, not by a claim.
  if (asks && at.claim === null) return { reachable: true, steps };
  // Or by the address they proved, asked above.
  if (at.heldBy !== undefined && at.claim === null) return { reachable: true, steps };
  if (session === null || at.claim === null || at.claim.optional === true) return UNREACHABLE;
  return { reachable: true, steps };
}

/** What the person of this request holds for a resource open only to holders, as its own read asks it. */
export interface HoldsOf {
  (resource: CompiledResource): Promise<HoldsAnswer>;
  /** The rows of a resource read by the address this person proved (`heldBy`), as its own read asks them; `null` with no proved address. Absent: such a reader shows nothing. */
  byAddress?: ((resource: CompiledResource) => Promise<RecordFilter | null>) | undefined;
}

/** {@link visibilityOf}, with what the person holds for a parent that is asked for it, or that is read by their address, worked out first. */
export async function visibilityHeld(input: Omit<Parameters<typeof visibilityOf>[0], 'held' | 'addressed'>, holdsOf: HoldsOf | undefined): Promise<Visibility> {
  const link = parentOf(input.resource);
  const above = link === null ? undefined : input.scope.byRef.get(link.ref);
  const parent = link?.holds === true ? above : undefined;
  return visibilityOf({
    ...input,
    held: parent?.holds === undefined || holdsOf === undefined ? undefined : await holdsOf(parent),
    ...(above?.heldBy === undefined ? {} : { addressed: (await holdsOf?.byAddress?.(above)) ?? null }),
  });
}

/**
 * Whether an entry asks something of its reader on the way to a row: itself,
 * or any parent it is read under. A parent this scope no longer holds counts
 * as asking, since nobody reaches a row through it.
 */
export function gatedOnTheWay(scope: CompiledScope, resource: CompiledResource): boolean {
  let at = resource;
  for (let step = 0; step <= VISIBLE_WITH_MAX_STEPS; step += 1) {
    if (!readByAnyone(at)) return true;
    const link = parentOf(at);
    if (link === null) return false;
    const parent = scope.byRef.get(link.ref);
    if (parent === undefined) return true;
    at = parent;
  }
  return true;
}

/**
 * What a reader open only to holders, or read by a proved address, adds when a row of its table is named: the rows this
 * person holds, `null` when it asks nothing or they hold them all, and `'none'` when it shows them nothing. With nobody
 * to ask, it shows nothing.
 */
export async function heldForNaming(reader: CompiledResource, holdsOf: HoldsOf | undefined): Promise<RecordFilter | null | 'none'> {
  const addressed = reader.heldBy === undefined ? null : ((await holdsOf?.byAddress?.(reader)) ?? 'none');
  if (addressed === 'none') return 'none';
  if (reader.holds === undefined) return addressed;
  const answer = await holdsOf?.(reader);
  if (answer === undefined || answer.kind === 'none') return 'none';
  return combinePredicates(addressed, answer.kind === 'only' ? answer.filter : null);
}

/**
 * The readers a new row's references are asked of that are open only to holders or read by a proved address, or seen with
 * a parent that is either: those of the tables the row, and the rows made with it, point at. Asked before the write opens its transaction, since what a person holds is read outside
 * it, and a database of one connection would wait for itself.
 */
export function gatesNamedBy(scope: CompiledScope, view: SnapshotView, resource: Pick<CompiledResource, 'table' | 'children'>): CompiledResource[] {
  const makes = new Set<string>();
  const add = (table: string): void => {
    const id = tableIdOf(view, table);
    if (id !== null) makes.add(id);
  };
  add(resource.table);
  for (const child of (resource.children ?? new Map<string, ScopeChild>()).values()) {
    add(child.table);
    for (const grandchild of Object.values(child.children ?? {})) add(grandchild.table);
  }
  const named = new Set(view.model.relations.filter((relation) => relation.through === null && makes.has(relation.from.tableId)).map((relation) => relation.to.tableId));
  const readers = [...scope.byRef.values()].filter((reader) => reader.kind === 'records' && reader.actions.has('read') && named.has(tableIdOf(view, reader.table) ?? ''));
  // And the parent a reader is seen with, where that is open only to holders or read by a proved address.
  const gates = readers.flatMap((reader) => {
    const link = parentOf(reader);
    const above = link === null ? undefined : scope.byRef.get(link.ref);
    return [reader, ...(link?.holds === true || above?.heldBy !== undefined ? [above] : [])];
  });
  return [...new Set(gates)].filter((one): one is CompiledResource => one?.holds !== undefined || one?.heldBy !== undefined);
}

/** Whether a child's chain of parents ends on a list anyone reads (LA24), so it is read with no session. */
export function opensWithoutSession(scope: CompiledScope, resource: CompiledResource): boolean {
  let at = resource;
  for (let step = 0; step <= VISIBLE_WITH_MAX_STEPS; step += 1) {
    const link = parentOf(at);
    if (link === null) return at !== resource && readByAnyone(at);
    const parent = scope.byRef.get(link.ref);
    if (parent === undefined) return false;
    at = parent;
  }
  return false;
}

/** A resource anyone reads (LA24): no claim, no session asked, no holding, no code, and no parent of its own. */
export function readByAnyone(resource: Pick<CompiledResource, 'claim' | 'ofStaff' | 'family' | 'sessionOnly' | 'holds' | 'unlockBy' | 'visibleWith'>): boolean {
  return resource.claim === null && resource.ofStaff !== true && resource.family !== true && resource.sessionOnly !== true && (resource.holds ?? null) === null && (resource.unlockBy ?? null) === null && (resource.visibleWith ?? null) === null;
}

interface BuildContext {
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  view: SnapshotView;
}

/**
 * The EXISTS a row of the table known as `outer` passes when its parent chain
 * is visible: one correlated subquery per step, each parent aliased so a
 * child and a parent on the same table never read each other's columns. The
 * parent's own predicate is compiled at its own level, where an unqualified
 * column is the parent's.
 */
export function visibleCondition(ctx: BuildContext, outer: string, steps: readonly VisibilityStep[], depth = 0): Expression<SqlBool> {
  const [step, ...rest] = steps;
  if (step === undefined) return sql<SqlBool>`1 = 1`;
  const alias = `adm_vw${String(depth)}`;
  let sub = ctx.db
    .selectFrom(`${step.table.id} as ${alias}` as never)
    .select(sql.lit(1).as('one'))
    .where(sql.ref(`${alias}.${step.link.foreignColumn}`), '=', sql.ref(`${outer}.${step.link.localColumn}`));
  const predicate = step.predicate;
  if (predicate !== null) {
    // The server's own predicate: a masked column in it is still compared.
    const filterCtx = { view: ctx.view, table: step.table, canReadPii: true, dynamic: ctx.db.dynamic, dialect: ctx.dialect };
    sub = sub.where((eb) => compileFilter(eb as never, filterCtx, predicate));
  }
  if (rest.length > 0) sub = sub.where(visibleCondition(ctx, alias, rest, depth + 1));
  return sql<SqlBool>`exists ${sub}`;
}

/**
 * ANDs one condition into the single SELECT a scoped read runs on its table
 * (or into the SELECT a capped count wraps), and refuses every other
 * statement: a read through this handle that is neither would be a read
 * nobody scoped.
 */
class VisibleRowsOnly implements KyselyPlugin {
  readonly #from: string;
  readonly #condition: OperationNode;

  constructor(from: OperationNode, condition: OperationNode) {
    this.#from = JSON.stringify(from);
    this.#condition = condition;
  }

  transformQuery(args: PluginTransformQueryArgs): RootOperationNode {
    const node = args.node;
    if (this.#readsTheTable(node)) return QueryNode.cloneWithWhere(node, this.#condition);
    const counted = this.#countedOnly(node);
    if (counted !== null) return counted;
    throw new Error('a read of rows visible with a parent runs one SELECT on its own table');
  }

  #readsTheTable(node: OperationNode): node is SelectQueryNode {
    const froms = SelectQueryNode.is(node) ? (node.from?.froms ?? []) : [];
    return froms.length === 1 && JSON.stringify(froms[0]) === this.#from;
  }

  /**
   * The capped count, with the condition inside it: an outer SELECT that is
   * nothing but a selection over ONE aliased SELECT on the table. Any other
   * part on the outside (a join, a WITH, a union, a condition) could read
   * rows of its own, so it is no count and null.
   */
  #countedOnly(node: RootOperationNode): SelectQueryNode | null {
    if (!SelectQueryNode.is(node) || node.from?.froms.length !== 1) return null;
    const said = Object.entries(node).filter(([, value]) => value !== undefined).map(([name]) => name);
    if (said.some((name) => name !== 'kind' && name !== 'from' && name !== 'selections')) return null;
    const [from] = node.from.froms;
    if (from === undefined || !AliasNode.is(from) || !this.#readsTheTable(from.node)) return null;
    const inner = { ...from, node: QueryNode.cloneWithWhere(from.node, this.#condition) };
    return { ...node, from: { ...node.from, froms: [inner] } };
  }

  transformResult(args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    return Promise.resolve(args.result);
  }
}

/**
 * The handle a list or a one-row read of `table` runs on: the database as it
 * is when the resource has no parent, else one whose every SELECT on the
 * table carries the parent chain's EXISTS.
 */
export function readerFor(ctx: BuildContext, table: ResolvedTable, visibility: Visibility & { reachable: true }): Kysely<SourceDatabase> {
  if (visibility.steps.length === 0 && visibility.rows === undefined) return ctx.db;
  const from = ctx.db.selectFrom(table.id as never).toOperationNode().from?.froms[0];
  if (from === undefined) throw new Error('a table with no name cannot be read');
  const seen = visibleCondition(ctx, table.name, visibility.steps);
  const condition = (visibility.rows === undefined ? seen : sql<SqlBool>`(${seen} and ${visibility.rows(ctx.db, table.name)})`).toOperationNode();
  return ctx.db.withPlugin(new VisibleRowsOnly(from, condition));
}

/* ------------------------------------------------------------ the create */

/** A value that names nothing: no reference to check. */
const absent = (value: unknown): boolean => value === null || value === undefined;

/**
 * Whether every reference a child's new row makes is one this session may
 * make — run on the write's own transaction (`db`), before the INSERT and
 * again after any before hook changed the values.
 *
 * - The link to the parent must be there: a child with no parent would be
 *   visible to nobody, its maker included.
 * - A value the caller sent for a column pointing at the identity's own table
 *   (a denormalised `client_id`) is refused: that column is the desk's, and
 *   the parent's own copy rule fills it.
 * - Every foreign key present names a row that at least one of this key's
 *   read resources on that table shows this session, by its whole scope and
 *   by what the person holds where it is open only to holders —
 *   and a table the key does not read at all is refused.
 * - Where the referenced row is visible with a parent it points at, and the
 *   new row names that parent too, the two agree.
 */
export async function referencesAllowed(input: {
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  view: SnapshotView;
  scope: CompiledScope;
  session: PublicSessionContext | null;
  resource: CompiledResource;
  table: ResolvedTable;
  values: Readonly<Record<string, unknown>>;
  /** The columns the caller sent, before the server's own defaults. */
  supplied: ReadonlySet<string>;
  now?: Date;
  /** What the person holds, for a reader open only to holders and for one whose parent is. Absent: such a reader shows nothing. */
  holdsOf?: HoldsOf | undefined;
}): Promise<boolean> {
  const { db, dialect, view, scope, session, resource, table, values } = input;
  const link = parentOf(resource);
  if (link === null || session === null) return false;
  if (absent(values[link.localColumn])) return false;

  /*
   * The link to the parent first, and against the parent the child declares
   * alone — never another reader of that table (a public portfolio would
   * otherwise let a note be made under anyone's work), and whether or not
   * the database knows the column as a foreign key.
   */
  const declared = scope.byRef.get(link.ref);
  // Nothing is made below a row held by address: such a parent's children are only read.
  if (declared === undefined || declared.heldBy !== undefined) return false;
  const parentTable = view.linkTable(tableIdOf(view, declared.table) ?? '');
  if (parentTable === null) return false;
  const parentVisibility = visibilityOf({ scope, resource: declared, session, view, ...(input.now === undefined ? {} : { now: input.now }) });
  if (!parentVisibility.reachable || (declared.level === 'verified' && session.level !== 'verified')) return false;
  const parentClaim = claimPredicateFor(declared, session);
  if (!parentClaim.reachable) return false;
  // The parent's own gate, where the child asks it: the same rows its list would show this person now.
  let gate: RecordFilter | null = null;
  if (link.holds === true) {
    const answer = declared.holds === undefined || input.holdsOf === undefined ? null : await input.holdsOf(declared);
    if (answer === null || answer.kind === 'none') return false;
    gate = answer.kind === 'only' ? answer.filter : null;
  }
  {
    const alias = 'adm_parent';
    let query = db
      .selectFrom(`${parentTable.id} as ${alias}` as never)
      .select(sql.lit(1).as('one'))
      .where(sql.ref(`${alias}.${link.foreignColumn}`), '=', values[link.localColumn] as never);
    const predicate = combinePredicates(combinePredicates(mandatoryAt(declared.where, parentTable, scope.timezone, input.now), parentClaim.predicate), gate);
    if (predicate !== null) {
      const filterCtx = { view, table: parentTable, canReadPii: true, dynamic: db.dynamic, dialect };
      query = query.where((eb) => compileFilter(eb as never, filterCtx, predicate));
    }
    if (parentVisibility.steps.length > 0) query = query.where(visibleCondition({ db, dialect, view }, alias, parentVisibility.steps));
    // Held for share where the database can: a parent withdrawn now waits for this row.
    const held = dialect === 'sqlite' ? query.limit(1) : query.limit(1).forShare();
    if ((await held.executeTakeFirst()) === undefined) return false;
  }

  const family = familyAsk({ db: db as never, view, dialect }, scope, session);
  const identity = scope.claim?.ref === undefined ? undefined : scope.byRef.get(scope.claim.ref);
  const identityTable = identity === undefined ? null : tableIdOf(view, identity.table);
  // The link itself is checked above, against its own parent only.
  const outgoing = view.model.relations.filter(
    (relation) => relation.through === null && relation.from.tableId === table.id && !(relation.from.columns.length === 1 && relation.from.columns[0] === link.localColumn),
  );
  // What the row points at directly, one column to one column: the other side of a diamond.
  const direct = view.model.relations.filter((relation) => relation.through === null && relation.from.tableId === table.id).flatMap((relation) =>
    relation.from.columns.length === 1 && relation.to.columns.length === 1 && !absent(values[relation.from.columns[0] as string])
      ? [{ column: relation.from.columns[0] as string, table: relation.to.tableId, to: relation.to.columns[0] as string, value: values[relation.from.columns[0] as string] }]
      : [],
  );

  for (const relation of outgoing) {
    const columns = relation.from.columns;
    if (columns.some((column) => absent(values[column]))) continue;
    /*
     * A reference the caller did not send is Adminium's own: a copy rule filled it from a row the parent
     * already reaches (a returned piece's variant, copied from its order line), or the entry's defaults did.
     * Nothing the person chose is in it, so it is not theirs to be allowed: a key that reads no variants may
     * still make a row that names one by copy.
     */
    if (!columns.some((column) => input.supplied.has(column))) continue;
    if (identityTable !== null && relation.to.tableId === identityTable && columns.some((column) => input.supplied.has(column))) return false;
    const target = view.linkTable(relation.to.tableId);
    if (target === null) return false;
    const readers = await readersFor(
      // A read that shows its rows only with a typed code is no reader here: none was typed.
      [...scope.byRef.values()].filter((candidate) => candidate.kind === 'records' && candidate.actions.has('read') && tableIdOf(view, candidate.table) === target.id && (candidate.unlockBy ?? null) === null),
      family,
    );
    if (readers.length === 0) return false;

    let reached = false;
    for (const reader of readers) {
      /*
       * A diamond: the referenced row is visible with a parent it points at,
       * and the new row names that parent too. They must be one row — a note
       * on deliverable 7 may not name a version of deliverable 8, even one
       * this person can see.
       */
      const agree: { column: string; value: unknown }[] = [];
      const up = parentOf(reader);
      const upTable = up === null ? null : tableIdOf(view, scope.byRef.get(up.ref)?.table ?? '');
      if (up !== null && upTable !== null) {
        const pointsUp = view.model.relations.some(
          (onward) =>
            onward.through === null &&
            onward.from.tableId === target.id &&
            onward.to.tableId === upTable &&
            onward.from.columns.length === 1 &&
            onward.from.columns[0] === up.localColumn &&
            onward.to.columns[0] === up.foreignColumn,
        );
        for (const mine of pointsUp ? direct : []) {
          if (mine.table !== upTable || mine.to !== up.foreignColumn || columns.includes(mine.column)) continue;
          agree.push({ column: up.localColumn, value: mine.value });
        }
      }
      const visibility = await visibilityHeld({ scope, resource: reader, session, view, ...(input.now === undefined ? {} : { now: input.now }) }, input.holdsOf);
      if (!visibility.reachable) continue;
      if (reader.level === 'verified' && session.level !== 'verified') continue;
      const claim = claimPredicateFor(reader, session);
      if (!claim.reachable) continue;
      const mine = await heldForNaming(reader, input.holdsOf);
      if (mine === 'none') continue;
      const predicate = combinePredicates(combinePredicates(mandatoryAt(reader.where, target, scope.timezone, input.now), claim.predicate), mine);
      const alias = 'adm_ref';
      let query = db.selectFrom(`${target.id} as ${alias}` as never).select(sql.lit(1).as('one'));
      relation.to.columns.forEach((column, i) => {
        query = query.where(sql.ref(`${alias}.${column}`), '=', values[columns[i] as string] as never);
      });
      for (const pair of agree) query = query.where(sql.ref(`${alias}.${pair.column}`), '=', pair.value as never);
      if (predicate !== null) {
        const filterCtx = { view, table: target, canReadPii: true, dynamic: db.dynamic, dialect };
        query = query.where((eb) => compileFilter(eb as never, filterCtx, predicate));
      }
      if (visibility.steps.length > 0) query = query.where(visibleCondition({ db, dialect, view }, alias, visibility.steps));
      // Held for share where the database can: a parent withdrawn now waits for this row.
      const held = dialect === 'sqlite' ? query.limit(1) : query.limit(1).forShare();
      if ((await held.executeTakeFirst()) !== undefined) {
        reached = true;
        break;
      }
    }
    if (!reached) return false;
  }
  return true;
}

/** A resource's table as the snapshot knows it, or null when it is gone. */
function tableIdOf(view: SnapshotView, table: string): string | null {
  try {
    return view.table(table).id;
  } catch {
    return view.linkTable(table)?.id ?? null;
  }
}
