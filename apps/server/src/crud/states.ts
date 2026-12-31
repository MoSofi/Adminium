// SPDX-License-Identifier: MIT
/**
 * STATES — a document's life, kept for every writer (`table.states`).
 *
 * A row moves only along the table's moves (draft → sent → void), a move may
 * ask for something first (at least one line, nothing paid) and may be kept
 * for some roles; once the row is in a locked state only the columns the lock
 * leaves open change; child rows tied to it (lines, payments) follow it; a
 * numbered or locked row is never deleted; and some dates only ever move
 * later.
 *
 * ─── Judged where the statement runs ───────────────────────────────────────
 *
 * Every door that writes a row reaches a statement through `insertRow`,
 * `updateRows` or a guarded `deleteRows` — a form, a bulk edit, an import, a
 * parent form's child rows, the public API, an automation, the outbox. So the
 * judgement lives there, inside the statement's own transaction, against rows
 * read holding them (`FOR UPDATE`; SQLite writes one transaction at a time):
 *
 *  - an update or a delete holds its own row, and judges the move and the
 *    lock on the row as it is NOW — a writer who moved it meanwhile has
 *    committed, or waits for this one;
 *  - a child row holds its parent first, so a move of the parent and a write
 *    to its lines never interleave: a line added to an invoice being sent
 *    either lands before the send, or is refused because it is sent;
 *  - a move's requirements are read inside the same transaction, the child
 *    rows it counts under the parent's lock (MySQL reads them with a share
 *    lock, past its snapshot).
 *
 * That is the compare-and-set: a decision taken on the row a writer read
 * earlier can never be applied to a row that has moved since.
 *
 * ─── What a write carries ──────────────────────────────────────────────────
 *
 * The write service attaches a guard to each row it prepares (`attachGuard`):
 * whether the write brings in history, the roles of the writer, and the
 * columns its own rules decided. A row with no guard is judged by nothing —
 * that is only an undo, which is refused outright on a table tied to states,
 * and the outbox's own writes, which keep their own moves.
 *
 * History — an import, an app's sample data — may write rows in any state and
 * add child rows to a sent document: those rows say what happened then. The
 * lock still holds for an import's update of a row already locked.
 *
 * ─── A released line, and the row a line bills ────────────────────────────
 *
 * A locked child may be RELEASED in some of its parent's states: a void
 * invoice's line may empty its link to the time it billed, and nothing else,
 * so the time can go on another invoice. And a child's link may LOCK columns
 * of the row it points at (`lockLinked`): the hours of time on an invoice do
 * not change while the invoice stands — unless it is in a state that
 * releases that link, which is what lets void, release and bill again follow
 * each other.
 *
 * The locked row's writer holds its row, then reads the lines pointing at it
 * and their parents; a line's writer that sets a link holds the linked row
 * FIRST — before its parent and before itself. So the two meet on the linked
 * row, in one order: the line waits for the change of hours to commit (and
 * bills the hours as changed), or the change of hours waits for the line to
 * commit (and is refused). A link lock is judged on every update, an undo's
 * included: an undo may not change the hours of time billed since.
 */
import { sql, type Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';
import { giveVias, isChangeEffect, isGiveEffect, isMoveEffect, type Moment } from '@adminium/manifest';

import type { StateLink, StateMoveRule, StateParent, TableStatesRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import { AppError, ConflictError, ValidationFailedError } from '../errors.js';
import { inTransaction } from './capacity-guard.js';
import type { ResolvedTable } from './identifiers.js';
import type { Row } from './mask.js';
import { copiedOf } from './decided-columns.js';
import { figureFrom, refusedOn } from './refusal-table.js';
import { lateRuleFor, lateVerdict, refusedBy } from './late.js';
import { momentOf, momentSettings, momentVias, type MomentContext } from './moments.js';
import { columnsEmptiedByUndo, emptyValue } from './undo-moves.js';
import {
  HeldLinks,
  StateTooLate,
  rowsInKeyOrder,
  StateUnchanged,
  holdLinkedRows,
  judgeWaits,
  judgeWindow,
  momentSources,
  linkMoved,
  stateLinkOf,
  strictEcho,
  waitVias,
  windowsOf,
  type LinkedHold,
  type StateWindow,
} from './state-conditions.js';
import { venueClock, venueDay } from './venue-time.js';
import { ruleNow, type WriteClock } from './write-clock.js';
import type { WriteOrigin } from './write-context.js';
import { booleanOf, sameInColumn, sameValue } from './write-values.js';
import { refuseBookedChange, refuseBookedCreate } from '../book/gate.js';

type Db = Kysely<SourceDatabase>;

/** What a prepared row carries to its statement. */
export interface StateGuard {
  /**
   * An import or an app's sample data: history. A NEW row of history may
   * start in any state — it says what happened then. Nothing else is
   * exempt: an update of a row already there is judged like anyone's, and a
   * child row is held to its parent unless the same history brought that
   * parent in (`created`).
   */
  history: boolean;
  /** The rows this same history write has created so far (`<table>\u0000<key>`). */
  created?: Set<string>;
  /** The role slugs the writer holds, or `any` (Super Admin). */
  roles: ReadonlySet<string> | 'any';
  /** Columns this write's own rules decided — a stamp a move writes, a formula: the lock never refuses them. */
  decided: readonly string[];
  /**
   * The code columns a server action renews (a row's own link made again). A
   * write that changes only these is judged by no lock: not the row's own, a
   * parent's, nor a linking row's.
   */
  renewing?: readonly string[] | undefined;
  /** The write records money already moved, and nothing else (`WriteContext.moneyMoved`): judged by no lock, its own or its parent's. */
  moneyMoved?: boolean | undefined;
  /** The write's clock: a condition on the time is judged at its locked instant (`write-clock.ts`). */
  clock?: WriteClock | undefined;
  /** A quote (a dry run of a change or a create): judged on rows read as they are, holding none it does not write. */
  quote?: boolean | undefined;
  /**
   * A quote's own rows (a tree's rows, new in its transaction): a parent among
   * them has its `clearOnCreate` columns emptied as a save's would be. Any
   * other parent a quote leaves as it is — it writes no row it did not make.
   */
  quoteOwns?: ((table: string, key: unknown) => boolean) | undefined;
  /**
   * The write named, before its transaction, the locks of the limits its
   * effects' rows count in (a single change does): a row that moved since is
   * the retry's. A write that named none (a bulk edit, an import) cannot hold
   * a pool's lock, and an effect whose row needs one is refused.
   */
  effectsNamed?: boolean | undefined;
  /** The booking door's own write, or an app's sample rows: a booking changed past it is refused (`book/gate.ts`). */
  booked?: boolean | undefined;
  /** The venue's time zone: where a moment's wall time and its days are read. */
  zone?: string | undefined;
  /** A person at the desk writes, or the business's own key: whoever is asked before a row is issued whose document cannot be made (`documents/dues.ts`). */
  by?: { userId: string | null } | undefined;
  /** The empty columns of a locked row that may be filled in, as its document waits for them (`documents/held-open.ts`). */
  heldOpen?: ((row: Row) => Promise<ReadonlySet<string>>) | undefined;
  /** Where the write came from: a late move turns away a guest, or everyone. */
  origin?: WriteOrigin | undefined;
  /**
   * A move Adminium makes itself, declared by the app — a timed move, or a
   * linked row moved by an effect: the roles a listed move is kept for do not
   * stop it, for this move only (`from` absent: from any state). A timed
   * move's moment (`at`) is read again on the row as held: a row re-dated
   * since it was found due is left as it is.
   */
  declared?: { from?: string | undefined; to: string; at?: Moment | undefined; sets?: readonly string[] | undefined } | undefined;
  /** Moves the row a link points at (an effect), by the write service's own statement, inside this transaction. */
  effect?: EffectWriter | undefined;
  /** Hands a value over to the rows a move is about (`exchange`, `hand`), by the write service's own statements, inside this transaction. */
  giving?: GivingWriter | undefined;
  /** The rows this write's effects moved, for the write to announce once it commits. */
  effected?: EffectWritten[] | undefined;
  /**
   * Whether a payment for the row is on its way now (`payments/in-flight.ts`):
   * what a move that says `requires.noPaymentInFlight` is refused by. Absent on
   * a write service built without the meta store: it knows of no payment.
   */
  paymentInFlight?: ((row: Row) => Promise<boolean>) | undefined;
  /**
   * A person's move back or to cancelled, on the row as held: refused while
   * the row has a paid shipping label nobody has decided about
   * (`shipping/order-guard.ts`). Absent where nobody is there to answer.
   */
  paidLabelMove?: ((row: Row, from: string, to: string) => Promise<void>) | undefined;
}

/** How many steps each state is from where a row starts. An undo is never a step forward. */
function stepsFromStart(states: Pick<TableStatesRule, 'moves'> & Partial<Pick<TableStatesRule, 'initial'>>): ReadonlyMap<string, number> {
  const forward = (name: string) => (states.moves[name] ?? []).flatMap((next) => (typeof next === 'string' ? [next] : next.undo === true ? [] : [next.to]));
  const reached = new Set(Object.keys(states.moves).flatMap(forward));
  const starts = Object.keys(states.moves).filter((name) => !reached.has(name));
  if (states.initial !== undefined && !starts.includes(states.initial)) starts.push(states.initial);
  const steps = new Map(starts.map((name) => [name, 0]));
  const queue = [...starts];
  for (let at = 0; at < queue.length; at += 1) {
    const name = queue[at]!;
    for (const target of forward(name)) {
      if (steps.has(target)) continue;
      steps.set(target, steps.get(name)! + 1);
      queue.push(target);
    }
  }
  return steps;
}

/**
 * Whether a move takes a row back: a declared undo, a cancel, or a move to a
 * state nearer the start. Two states that can each reach the other are told
 * apart by that distance, so the step forward of a reversible pair is not a
 * move back. Where the distance cannot say, a move to a state the row can come
 * forward from counts as back, and the person is asked.
 */
export function movesBack(states: Pick<TableStatesRule, 'moves'> & Partial<Pick<TableStatesRule, 'initial'>>, from: string, to: string, move: unknown): boolean {
  if (typeof move === 'object' && move !== null && (move as { undo?: unknown }).undo === true) return true;
  if (/^cancell?ed$/i.test(to)) return true;
  const steps = stepsFromStart(states);
  const fromSteps = steps.get(from);
  const toSteps = steps.get(to);
  if (fromSteps !== undefined && toSteps !== undefined && fromSteps !== toSteps) return toSteps < fromSteps;
  const seen = new Set<string>([to]);
  const walk = [to];
  while (walk.length > 0) {
    for (const next of states.moves[walk.pop()!] ?? []) {
      const target = typeof next === 'string' ? next : next.to;
      if (target === from) return true;
      if (!seen.has(target)) {
        seen.add(target);
        walk.push(target);
      }
    }
  }
  return false;
}

/** A row a move of another row moved too (an effect), as it was and as it is. */
export interface EffectWritten {
  /** The moved row's table id. */
  table: string;
  pk: Row;
  before: Row;
  after: Row | null;
}

/**
 * Moves one row an effect points at to `state`, through the write service's
 * own steps (fill, stamps, checks, its limits and totals, and this table's
 * states, judged as the app's declared move), on the transaction's handle.
 * `guard` is the moving row's: a quote's effect is judged the same way and
 * written nowhere. `held` is the row as the caller already holds it, read
 * past any snapshot (MySQL's plain read inside a transaction may not see a
 * row another write committed since it began). Returns the row moved, or
 * null when it is already there.
 */
export type EffectWriter = (db: Db, link: StateLink, key: unknown, column: string, state: string, guard: StateGuard, held?: Row) => Promise<EffectWritten | null>;

/**
 * Changes the rows a move hands a value over to (`crud/exchange.ts`): `row` is
 * the moving row as the save leaves it, `to` the state it moves to, `rowOf`
 * a linked row as held. Answers the rows changed; throws whatever refuses
 * one, and with it the whole save.
 */
export type GivingWriter = (db: Db, row: Row, to: string, rowOf: (link: StateLink, key: unknown) => Row | null, guard: StateGuard) => Promise<EffectWritten[]>;

const GUARD = Symbol('adminium.state-guard');

type Carrier = Row & { [GUARD]?: StateGuard };

/** The row with its guard attached (a copy; the symbol survives every spread on the way to the statement). */
export function attachGuard<T extends Row>(row: T, guard: StateGuard): T {
  const out = { ...row } as T & Carrier;
  out[GUARD] = guard;
  return out;
}

export function guardOf(row: Row): StateGuard | undefined {
  return (row as Carrier)[GUARD];
}

const EXPECT = Symbol('adminium.expect');

type Expecting = Row & { [EXPECT]?: Row };

/** The values with what a before hook judged the write on attached (see `BeforeWriteEvent.expect`). */
export function attachExpect<T extends Row>(row: T, expect: Row): T {
  const out = { ...row } as T & Expecting;
  out[EXPECT] = { ...(out[EXPECT] ?? {}), ...expect };
  return out;
}

export function expectOf(row: Row): Row | undefined {
  return (row as Expecting)[EXPECT];
}

const SEEN = Symbol('adminium.seen');

/** The values with plain columns the writer saw (`seen`) as conditions too, told apart from what a rule judged. */
export function attachSeen<T extends Row>(row: T, seen: Row): T {
  const out = attachExpect(row, seen) as T & { [SEEN]?: string[] };
  out[SEEN] = [...new Set([...(out[SEEN] ?? []), ...Object.keys(seen)])];
  return out;
}

/**
 * An update that matched nothing because the row moved since it was judged:
 * a refused move — or, when a column the writer saw (`seen`) holds another
 * value now, `ROW_CHANGED`.
 */
export function rowMoved(expect: Row, values?: Row): AppError {
  const seen = values === undefined ? [] : ((values as { [SEEN]?: string[] })[SEEN] ?? []);
  if (seen.length > 0) return new ConflictError('The row changed while you were changing it; look again.', 'ROW_CHANGED', { expected: expect, retry: true });
  return new StateMoveRefused('The row changed while you were changing it; look again.', { expected: expect, retry: true });
}

/**
 * The rows one history write (an import run, a sample load) creates, kept
 * per context object: each is one run, and nothing else holds it.
 */
const CREATED = new WeakMap<object, Set<string>>();

export function createdBy(context: object): Set<string> {
  let out = CREATED.get(context);
  if (out === undefined) CREATED.set(context, (out = new Set()));
  return out;
}

const rowKey = (table: string, key: unknown) => `${table}\u0000${String(key)}`;

/** Whether a table's writes are judged here at all: it keeps states, or is tied to a parent that does. */
export function tiedToStates(table: ResolvedTable): boolean {
  const effective = table.table;
  return effective?.states !== undefined || (effective?.stateParents?.length ?? 0) > 0;
}

/**
 * A row a form sends back whole (a parent form's child rows), with the state
 * it already holds left out: naming it is no move, and a strict table would
 * refuse it as one. Any other value is the writer's, as sent.
 */
export function withoutRepeatedState(table: ResolvedTable, values: Row, stored: Row | null | undefined): Row {
  const states = table.table?.states;
  if (states?.strict === undefined || stored === null || stored === undefined || !Object.prototype.hasOwnProperty.call(values, states.column)) return values;
  if (!sameValue(values[states.column], text(stored[states.column]) ?? states.initial)) return values;
  const out = { ...values };
  delete out[states.column];
  return out;
}

/** Whether rows of other tables keep columns of this one while they link to it (`lockLinked`). */
export function lockedByLinks(table: ResolvedTable): boolean {
  return (table.table?.linkLocks?.length ?? 0) > 0;
}

// ─── refusals ──────────────────────────────────────────────────────────────

export class StateMoveRefused extends AppError {
  override readonly name = 'StateMoveRefused';
  constructor(message: string, details: Record<string, unknown>) {
    super(409, 'STATE_MOVE_REFUSED', message, details);
  }
}

/**
 * A move refused while a payment for its row is on its way
 * (`requires.noPaymentInFlight`): the payment service processing it, or
 * Adminium writing it down. Told apart from a move the row's state does not
 * allow, so a screen can say "your payment is still landing".
 */
export class PaymentInFlight extends AppError {
  override readonly name = 'PaymentInFlight';
  constructor(message: string, details: Record<string, unknown>) {
    super(409, 'PAYMENT_IN_FLIGHT', message, details);
  }
}

/**
 * A move made after the last day its row gives it (`requires.notPast`): which
 * date column, and the day it holds. Told apart from a move the row's state
 * does not allow, so a screen can say the day has passed.
 */
export class StateDatePassed extends AppError {
  override readonly name = 'StateDatePassed';
  constructor(message: string, details: { column: string; from: string; to: string | null; date: string; until: string }) {
    super(409, 'STATE_DATE_PASSED', message, details);
  }
}

export class RecordLocked extends AppError {
  override readonly name = 'RecordLocked';
  constructor(message: string, details: Record<string, unknown>) {
    super(409, 'RECORD_LOCKED', message, details);
  }
}

export class DeleteRefused extends AppError {
  override readonly name = 'DeleteRefused';
  constructor(message: string, details: Record<string, unknown>) {
    super(409, 'DELETE_REFUSED', message, details);
  }
}

// ─── reading, holding ─────────────────────────────────────────────────────

const text = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

/** Run `run` in the caller's transaction, or in one of its own. */
function within<T>(db: Db, run: (db: Db) => Promise<T>): Promise<T> {
  return inTransaction(db) ? run(db) : db.transaction().execute(run);
}

/**
 * The rows matching `match`, held for this transaction. On Postgres a row the
 * write leaves in place — a parent, a row it changes — is held FOR NO KEY
 * UPDATE, as the totals above a row and the rows an effect moves are: one
 * mode for every row a write keeps, so none is held two ways (a row pointing
 * at it still goes in). Only a row a delete takes away is held FOR UPDATE.
 */
async function heldRows(db: Db, dialect: Dialect, table: string, match: Row, stays = false): Promise<Row[]> {
  let query = db.selectFrom(table).selectAll();
  for (const [column, value] of Object.entries(match)) query = query.where((eb) => eb(db.dynamic.ref(column), '=', value));
  if (dialect !== 'sqlite') query = stays && dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
  return (await query.execute()) as Row[];
}

/** Whether a row of another table, in one of its states, points at this one — which locks it. */
async function referenced(db: Db, dialect: Dialect, table: ResolvedTable, row: Row): Promise<boolean> {
  const key = table.primaryKey[0];
  if (key === undefined || table.primaryKey.length !== 1) return false;
  for (const ref of table.table?.lockedBy ?? []) {
    let query = db
      .selectFrom(ref.table)
      .select(sql<number>`1`.as('one'))
      .where((eb) => eb(db.dynamic.ref(ref.via), '=', row[key]))
      .where((eb) => eb(db.dynamic.ref(ref.column), 'in', ref.in as never))
      .limit(1);
    if (dialect === 'mysql') query = query.forShare();
    if ((await query.executeTakeFirst()) !== undefined) return true;
  }
  return false;
}

/** Whether a row of this table is locked right now: in one of the lock's states, or pointed at by a row that locks it. */
async function lockedNow(db: Db, dialect: Dialect, table: ResolvedTable, row: Row): Promise<boolean> {
  const states = table.table?.states;
  if (states?.lock === undefined) return false;
  const state = text(row[states.column]) ?? states.initial;
  return states.lock.when.includes(state) || (await referenced(db, dialect, table, row));
}

/**
 * The rows a write of this table links to that keep columns while it does
 * (`StateParent.links`), to be held for share with every other linked row of
 * the write, after its parents and before its own rows (see
 * `state-conditions.ts` for the order). Only a link the write sets to a row is
 * held — emptying one locks nothing new.
 *
 * What the write copied from that row (a `copy` through the link, of a column
 * the link keeps) was read before anything was held. `check` reads it again
 * from the row as held: another writer changed it in between, and the write
 * is refused, to be made again, rather than keep what the row no longer says.
 */
function lockLinkedHolds(table: ResolvedTable, row: Row): { holds: LinkedHold[]; check: (held: HeldLinks) => void } {
  const read = copiedOf(row) ?? {};
  const holds: LinkedHold[] = [];
  const checks: { link: StateLink; copied: [string, unknown][] }[] = [];
  for (const parent of table.table?.stateParents ?? []) {
    for (const link of parent.links ?? []) {
      const value = row[link.via];
      if (value === null || value === undefined) continue;
      const copied = Object.entries(read[link.via] ?? {}).filter(([from]) => link.columns.includes(from));
      const target = { via: link.via, table: link.table, key: link.key };
      holds.push({ link: target, value, forUpdate: false });
      if (copied.length > 0) checks.push({ link: target, copied });
    }
  }
  return {
    holds,
    check: (held) => {
      for (const { link, copied } of checks) {
        const found = held.of(link, row);
        if (found === null) continue;
        for (const [from, was] of copied) {
          if (!sameValue(found[from], was)) {
            throw new ConflictError('Someone else changed what this row copies at the same moment. Try again.', 'WRITE_CONFLICT', { retry: true, column: from });
          }
        }
      }
    },
  };
}

/**
 * A write that sets a link a `lockLinked` names but the model can no longer
 * follow (`unresolvedLinks`) is refused: the row it would link could not be
 * kept from changing. Emptying the link, or leaving it as it is, is not.
 */
function refuseUnresolvedLink(table: ResolvedTable, row: Row, changed?: readonly string[]): void {
  for (const parent of table.table?.stateParents ?? []) {
    for (const link of parent.unresolvedLinks ?? []) {
      const value = row[link];
      if (value === null || value === undefined || (changed !== undefined && !changed.includes(link))) continue;
      throw new RecordLocked(
        `${table.name}.${link} cannot be linked now: the rows it points at are to be kept as they are, and the table or a column that rule names is not in the database's schema. Put the link back, or change the ${parent.name} states in Admin.`,
        { table: table.name, column: link, unresolved: true },
      );
    }
  }
}

/**
 * The first column of `changed` a row linking to this one keeps (`lockLinked`),
 * with the linking table, or null. Read after the row itself is held, so a
 * line's writer that links to it has committed (and is seen: MySQL reads it
 * with a share lock, past its snapshot) or waits for this write.
 *
 * A link locks unless its row's parent is in a state that releases the link.
 * A linking row whose parent is gone, or has no state, locks.
 */
async function linkLockedColumn(db: Db, dialect: Dialect, table: ResolvedTable, stored: Row, changed: readonly string[]): Promise<{ column: string; by: string } | null> {
  for (const lock of table.table?.linkLocks ?? []) {
    const column = changed.find((name) => lock.columns.includes(name));
    const key = stored[lock.key];
    if (column === undefined || key === null || key === undefined) continue;
    const state = sql.ref(`adm_parent.${lock.parent.column}`);
    const join =
      lock.releasedIn.length === 0
        ? sql``
        : sql` left join ${sql.table(lock.parent.table)} as adm_parent on ${sql.ref(`adm_parent.${lock.parent.key}`)} = ${sql.ref(`adm_link.${lock.parent.via}`)}`;
    const unreleased = lock.releasedIn.length === 0 ? sql`` : sql` and (${state} is null or ${state} not in (${sql.join(lock.releasedIn)}))`;
    // MySQL reads past its snapshot only with a lock (Postgres's statement already sees what committed).
    const shared = dialect === 'mysql' ? sql` for share` : sql``;
    const found = await sql<{ one: number }>`select 1 as one from ${sql.table(lock.table)} as adm_link${join} where ${sql.ref(`adm_link.${lock.via}`)} = ${key}${unreleased} limit 1${shared}`.execute(db);
    if (found.rows.length > 0) return { column, by: lock.name };
  }
  return null;
}

/** A parent's state, and whether it is locked, read holding it. */
async function heldParent(db: Db, dialect: Dialect, parent: StateParent, key: unknown): Promise<{ state: string | null; locked: boolean } | null> {
  const [row] = await heldRows(db, dialect, parent.table, { [parent.key]: key }, true);
  if (row === undefined) return null;
  const state = text(row[parent.column]);
  let locked = state !== null && parent.lockedIn.includes(state);
  for (const ref of locked ? [] : parent.lockedBy) {
    let query = db
      .selectFrom(ref.table)
      .select(sql<number>`1`.as('one'))
      .where((eb) => eb(db.dynamic.ref(ref.via), '=', key))
      .where((eb) => eb(db.dynamic.ref(ref.column), 'in', ref.in as never))
      .limit(1);
    if (dialect === 'mysql') query = query.forShare();
    if ((await query.executeTakeFirst()) !== undefined) locked = true;
  }
  return { state, locked };
}

// ─── the judgements ────────────────────────────────────────────────────────

/**
 * The parents a child row is tied to — before and after a move to another
 * parent — each held and judged: a locked parent takes no change to its
 * lines, and a parent outside `parentIn` takes no payment. Returns the parents
 * a new row empties columns of (`clearOnCreate`) or moves (`moveOnCreate`),
 * each with its state as held.
 */
async function judgeParents(
  db: Db,
  dialect: Dialect,
  table: ResolvedTable,
  sides: { now: Row | null; was: Row | null },
  guard: StateGuard,
  /** An update's changed columns: what a release is judged on. */
  changed?: readonly string[],
): Promise<{ parent: StateParent; key: unknown; state: string | null }[]> {
  const out: { parent: StateParent; key: unknown; state: string | null }[] = [];
  for (const parent of table.table?.stateParents ?? []) {
    const keys = new Map<string, unknown>();
    for (const side of [sides.now, sides.was]) {
      const key = side?.[parent.via];
      if (key !== null && key !== undefined) keys.set(String(key), key);
    }
    const was = sides.was?.[parent.via];
    for (const key of keys.values()) {
      const found = await heldParent(db, dialect, parent, key);
      // A parent that is not there is the foreign key's to refuse.
      if (found === null) continue;
      out.push({ parent, key, state: found.state });
      // A parent the same history brought in takes its own past children.
      if (guard.history && guard.created?.has(rowKey(parent.table, key)) === true) continue;
      // Money already given back is written down under whatever its parent has become.
      if (guard.moneyMoved === true) continue;
      // The state either refusal repeats is the parent's: told to whoever reads that row.
      const theirs = [{ table: parent.table, row: { column: parent.key, value: key } }];
      if (parent.lock === true && found.locked && !released(parent, found.state, sides, changed)) {
        throw figureFrom(
          new RecordLocked(`${table.name} rows cannot change while their ${parent.name} is ${found.state ?? 'locked'}.`, {
            table: table.name,
            parent: parent.name,
            state: found.state,
          }),
          theirs,
        );
      }
      // A parent the row comes to (a new row, or one moved under it) takes it in its `createIn` states; the parent it
      // stays with or leaves (a change, a delete) in its `changeIn` states. `parentIn` is both.
      const joins = was === null || was === undefined || String(was) !== String(key);
      const within = joins ? (parent.createIn ?? parent.parentIn) : (parent.changeIn ?? parent.parentIn);
      if (within !== undefined && (found.state === null || !within.includes(found.state))) {
        throw figureFrom(
          new RecordLocked(`${table.name} rows can ${joins ? 'be added' : 'change'} only while their ${parent.name} is ${within.join(' or ')}.`, {
            table: table.name,
            parent: parent.name,
            state: found.state,
            parentIn: within,
            on: joins ? 'create' : 'change',
          }),
          theirs,
        );
      }
    }
  }
  return out;
}

/**
 * Whether a change to a locked child is one its parent's state releases: an
 * update, under the same parent, that only EMPTIES columns the release lists.
 * Setting one to a value, changing any other column, moving the row to
 * another parent, creating and deleting stay locked.
 */
function released(parent: StateParent, state: string | null, sides: { now: Row | null; was: Row | null }, changed: readonly string[] | undefined): boolean {
  const release = parent.release;
  if (release === undefined || state === null || !release.when.includes(state)) return false;
  if (changed === undefined || changed.length === 0 || sides.now === null || sides.was === null) return false;
  if (!sameValue(sides.now[parent.via], sides.was[parent.via])) return false;
  return changed.every((column) => release.columns.includes(column) && (sides.now![column] === null || sides.now![column] === undefined));
}

/** The target of a move written either way. */
function targetOf(move: string | StateMoveRule): string {
  return typeof move === 'string' ? move : move.to;
}

/** A date as `YYYY-MM-DD`: a driver's Date at local midnight, or the text's first ten characters. */
export function dayOf(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${String(value.getFullYear())}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value).trim());
  return match?.[1] ?? null;
}

/**
 * The day a column's value falls on at the venue: a moment's where the venue
 * is, a date as itself. The two sides of a comparison are both read by it: a
 * moment's day in UTC is another one for half the evening west of it.
 */
export function dayAtVenue(logicalType: string | undefined, value: unknown, zone: string): string | null {
  if (logicalType !== 'timestamp' && logicalType !== 'timestamptz') return dayOf(value);
  const at = instantOf(value);
  return at === null ? null : venueDay(new Date(at), zone);
}

/**
 * A moment as milliseconds: a driver's Date, an ISO spelling with its offset,
 * or SQLite's zone-less wall clock (this server's, as it was written).
 */
export function instantOf(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const at = value instanceof Date ? value : new Date(/^\d{4}-\d{2}-\d{2} \d/.test(String(value)) ? String(value).replace(' ', 'T') : String(value));
  const ms = at.getTime();
  return Number.isNaN(ms) ? null : ms;
}

/** What a judge of one row reads beyond it: the rows its links point at, held, and the write's clock. */
interface Judging {
  held: HeldLinks;
  settings: MomentContext['settings'];
  /** Links beyond the table's own states' that the write reads through (a public window's). */
  links?: readonly StateLink[];
}

/** A moment context over a row of this table, its links as held. */
function momentsOver(db: Db, table: ResolvedTable, row: Row, guard: StateGuard, judging: Judging): MomentContext {
  const links = [...(table.table?.stateLinks ?? []), ...(judging.links ?? [])];
  return { table, row, linked: judging.held.byVia(links, row), zone: guard.zone ?? 'UTC', settings: judging.settings, db };
}

/** "Now" for the row's own conditions: under the write's locks, or the device's time. */
function nowOf(db: Db, guard: StateGuard): Date {
  return guard.clock === undefined ? new Date() : ruleNow(guard.clock, db);
}

/** An update of a row of a table that keeps states: the move and what it waits for, then the lock, then the dates that only move later. */
async function judgeOwnUpdate(
  db: Db,
  dialect: Dialect,
  table: ResolvedTable,
  states: TableStatesRule,
  stored: Row,
  values: Row,
  changed: readonly string[],
  guard: StateGuard,
  judging: Judging,
): Promise<void> {
  const from = text(stored[states.column]) ?? states.initial;
  // What an undo move empties (its stamps and its `clears`): open to the lock for that move only, to be emptied.
  let emptiedByMove: readonly string[] = [];
  if (changed.includes(states.column)) {
    const to = text(values[states.column]);
    const move = (states.moves[from] ?? []).find((candidate) => targetOf(candidate) === to);
    const refuse = (message: string, extra: Record<string, unknown> = {}): never => {
      throw new StateMoveRefused(message, { column: states.column, from, to, ...extra });
    };
    // The state the writer saw the row in, when it names one: a row moved on since is refused, never moved from where it is now.
    const named = expectOf(values)?.[states.column];
    if (named !== undefined && text(named) !== from) refuse(`This ${table.name} row is ${from} now, not ${String(text(named))}. Look again.`, { named: text(named) });
    if (move === undefined) refuse(`A ${table.name} row cannot go from ${from} to ${String(to)}.`);
    if (typeof move === 'object') {
      // A move kept for a ledger's own planned row: nobody else makes it — no role, no effect, no timed move, no import.
      if (move.planned === true && guard.origin !== 'ledger') refuse(`A ${table.name} row goes from ${from} to ${String(to)} only when the add-on that keeps it moves it.`, { planned: true });
      const declared = guard.declared !== undefined && guard.declared.to === to && (guard.declared.from === undefined || guard.declared.from === from);
      if (move.roles !== undefined && !declared && guard.roles !== 'any' && !move.roles.some((role) => (guard.roles as ReadonlySet<string>).has(role))) {
        refuse(`Only some roles may move a ${table.name} row from ${from} to ${String(to)}.`, { roles: move.roles });
      }
      // An undo is made only by a write that names the state it takes the row back from.
      if (move.undo === true && named === undefined) refuse(`A ${table.name} row goes back from ${from} to ${String(to)} only when the change names the state it was in.`, { undo: true });
      // A column the undo empties is emptied: a value sent for one is refused, never written.
      const valued = (move.undo === true ? (move.clears ?? []) : []).find((column) => Object.prototype.hasOwnProperty.call(values, column) && !emptyValue(values[column]));
      if (valued !== undefined) refuse(`A ${table.name} row goes back from ${from} to ${String(to)} with ${valued} emptied.`, { clears: valued });
      const key = table.primaryKey[0];
      for (const [child, min] of Object.entries(move.requires?.children ?? {})) {
        const via = states.children?.[child]?.via;
        if (via === undefined || key === undefined) continue;
        let query = db
          .selectFrom(child)
          .select((eb) => eb.fn.countAll().as('n'))
          .where((eb) => eb(db.dynamic.ref(via), '=', stored[key]));
        // MySQL reads past its snapshot only with a lock; the parent row, held, keeps new ones waiting.
        if (dialect === 'mysql') query = query.forShare();
        const found = Number(((await query.executeTakeFirst()) as { n?: unknown } | undefined)?.n ?? 0);
        if (found < min) refuse(`A ${table.name} row goes from ${from} to ${String(to)} only with at least ${String(min)} ${child} row(s).`, { requires: child, min });
      }
      // An undo is judged on the row as it stands: what it empties is read as it was.
      const kept = move.undo === true ? [...columnsEmptiedByUndo(table.table?.columns ?? [], states.column, { from, to: to! }), ...(move.clears ?? [])] : [];
      emptiedByMove = kept;
      // DECIDE read the row before the locks: a take-back it did not see (the row was moved back and on again meanwhile) emptied nothing. Start again.
      const missed = move.undo === true && !guard.history ? kept.find((column) => !Object.prototype.hasOwnProperty.call(values, column) && !emptyValue(stored[column])) : undefined;
      if (missed !== undefined) throw new ConflictError('This row moved while the change was made. Try again.', 'WRITE_CONFLICT', { retry: true, column: missed });
      const next = { ...stored, ...values, ...Object.fromEntries(kept.map((column) => [column, stored[column]])) };
      // An import's move of a row already there is a move like anyone's: it waits for what the move waits for.
      const waits = move.requires;
      // The last day of the move, read from the row as it was HELD — a date sent with the move does not open it again —
      // against today where the business is, on the write's own clock. A row with no date is held to none.
      if (waits?.notPast !== undefined) {
        const until = dayOf(stored[waits.notPast]);
        if (until !== null && venueClock(nowOf(db, guard), guard.zone ?? 'UTC').day > until) {
          throw new StateDatePassed(`It is too late to move this ${table.name} row to ${String(to)}: its ${waits.notPast} was ${until}.`, { column: states.column, from, to, date: waits.notPast, until });
        }
      }
      // Money landing for the row: refused for every writer but the payment's own move to paid, read on the row as held.
      if (waits?.noPaymentInFlight === true && guard.origin !== 'payment' && guard.paymentInFlight !== undefined && (await guard.paymentInFlight(stored))) {
        throw new PaymentInFlight(`A payment for this ${table.name} row is on its way: it cannot go from ${from} to ${String(to)} until the payment settles.`, { column: states.column, from, to });
      }
      if (waits !== undefined) {
        await judgeWaits(waits, table, { moments: momentsOver(db, table, next, guard, judging), now: nowOf(db, guard) }, (message, details) =>
          refuse(`A ${table.name} row goes from ${from} to ${String(to)} ${message}.`, details),
        );
      }
    }
    if (to !== null && !guard.history) await judgeLate(db, table, states, stored, values, from, to, guard, judging);
    // Judged last: someone the move is closed to is told that, and not about a label.
    if (guard.paidLabelMove !== undefined && to !== null && movesBack(states, from, to, move)) await guard.paidLabelMove(stored, from, to);
  }
  if (await lockedNow(db, dialect, table, stored)) {
    const lateFlags = (states.late ?? []).flatMap((rule) => (rule.flag === undefined ? [] : [rule.flag]));
    // What a timed move writes with its move is the move's own, as a stamp is.
    const to = changed.includes(states.column) ? text(values[states.column]) : null;
    const timedSets = (states.timed ?? [])
      .filter((rule) => guard.declared !== undefined && rule.from === from && rule.to === to && guard.declared.to === to)
      .flatMap((rule) => Object.keys(rule.set ?? {}));
    const emptied = emptiedByMove.filter((name) => emptyValue(values[name]));
    // What the payment's own move to paid writes beside the state (`status.set`): the move's own, as a timed move's `set` is.
    const paidSets = guard.declared !== undefined && guard.origin === 'payment' && guard.declared.to === to && (guard.declared.from === undefined || guard.declared.from === from) ? (guard.declared.sets ?? []) : [];
    const open = new Set([states.column, ...(states.lock?.except ?? []), ...guard.decided, ...lateFlags, ...timedSets, ...emptied, ...paidSets]);
    const closed = changed.filter((name) => !open.has(name));
    // What was empty when the row was issued and holds its document back: it may be filled, never changed.
    const fills = closed.length > 0 && guard.heldOpen !== undefined && closed.every((name) => emptyValue(stored[name]) && !emptyValue(values[name])) ? await guard.heldOpen(stored) : null;
    const column = closed.find((name) => fills?.has(name) !== true);
    if (column !== undefined) {
      throw new RecordLocked(`This ${table.name} row is ${from}: ${column} can no longer change.`, { column, state: from });
    }
  }
  for (const entry of states.onlyLater ?? []) {
    const column = typeof entry === 'string' ? entry : entry.column;
    if (!changed.includes(column)) continue;
    // Held only while the row is in one of `in` (a stay in the house departs no earlier).
    if (typeof entry !== 'string' && !entry.in.includes(from)) continue;
    // A moment is compared as a moment, a date as a day.
    const moment = ['timestamp', 'timestamptz'].includes(table.columns.get(column)?.logicalType ?? '');
    const was = moment ? instantOf(stored[column]) : dayOf(stored[column]);
    const next = moment ? instantOf(values[column]) : dayOf(values[column]);
    if (was !== null && (next === null || next < was)) {
      throw new ValidationFailedError('Some values were refused.', { fields: { [column]: { code: 'out-of-range' } }, reason: 'ONLY_LATER' });
    }
  }
}

/**
 * A late move judged again under the locks (DECIDE marked it on the row read
 * before them, on the clock the write began by). The moment is the STORED
 * row's. A move turned away is refused here too; a flag DECIDE set, or did
 * not, that the window now says otherwise makes the write start again.
 */
async function judgeLate(db: Db, table: ResolvedTable, states: TableStatesRule, stored: Row, values: Row, from: string, to: string, guard: StateGuard, judging: Judging): Promise<void> {
  const rule = lateRuleFor(states, from, to, { ...stored, ...values });
  if (rule === undefined) return;
  const verdict = await lateVerdict(rule, momentsOver(db, table, stored, guard, judging), nowOf(db, guard));
  if (verdict.inside && refusedBy(rule, guard.origin)) {
    throw figureFrom(
      new StateTooLate(`It is too late to move this ${table.name} row to ${to}.`, { column: states.column, at: verdict.at?.toISOString() ?? null }),
      momentSources(rule.moment, table, stored),
    );
  }
  if (rule.mode !== 'flag' || rule.flag === undefined) return;
  const flagged = Object.prototype.hasOwnProperty.call(values, rule.flag) && booleanOf(values[rule.flag]) === true;
  if (flagged !== verdict.inside) {
    throw new ConflictError('The time this change is judged by moved while it was made. Try again.', 'WRITE_CONFLICT', { retry: true, column: rule.flag });
  }
}

// ─── the statements ────────────────────────────────────────────────────────

/**
 * An INSERT of a row tied to states. A new row of a table that keeps states
 * starts in its first state, and meets what the table asks of a new row
 * (`states.create`): its own values, the rows its links point at, the
 * settings row and the clock; a child row's parent is held and judged; a
 * child created empties the parent's `clearOnCreate` columns in the same
 * transaction. Held in the one order: the parents, then the linked rows.
 */
/** Empties columns of one row: the statement lives in the write service, the one place a source row is written. */
export type ClearColumns = (db: Db, table: string, keyColumn: string, key: unknown, columns: readonly string[]) => Promise<void>;

export async function guardedInsert<T>(
  db: Db,
  dialect: Dialect,
  table: ResolvedTable,
  row: Row,
  run: (db: Db) => Promise<T>,
  clear: ClearColumns,
): Promise<T> {
  const guard = guardOf(row);
  if (guard === undefined || !tiedToStates(table)) return run(db);
  if (guard.booked !== true) refuseBookedCreate(table);
  // A quote reads what it judges without a lock (read as SQLite reads it): it waits on no save, and no save on it.
  const hold: Dialect = guard.quote === true ? 'sqlite' : dialect;
  return within(db, async (tx) => {
    // What this attempt moves: an attempt made again starts with none.
    guard.effected = [];
    refuseUnresolvedLink(table, row);
    const states = table.table?.states;
    if (states !== undefined && !guard.history) {
      const state = text(row[states.column]);
      // A row a ledger's own answer adds may start where only a plan could take it from the first state: adding it there is
      // that add and that move in one (an older gift card brought in already active). A move that asks something first is not
      // stepped over: its row starts at the beginning and is moved. Nobody else's new row starts anywhere else —
      // but in a state the table names as another start (`starts`: an order made already waiting for its payment).
      const plannedStart = guard.origin === 'ledger' && state !== null && (states.moves[states.initial] ?? []).some((move) => typeof move !== 'string' && move.to === state && move.planned === true && move.requires === undefined);
      const declaredStart = state !== null && (states.starts ?? []).includes(state);
      if (state !== null && state !== states.initial && !plannedStart && !declaredStart) {
        throw new StateMoveRefused(`A new ${table.name} row starts as ${states.initial}.`, { column: states.column, from: null, to: state });
      }
    }
    // The parents first, then the rows the new row's links point at (the one order every writer takes).
    const parents = await judgeParents(tx, hold, table, { now: row, was: null }, guard);
    const waits = guard.history ? undefined : states?.create?.requires;
    const kept = lockLinkedHolds(table, row);
    const reads: LinkedHold[] = waitVias(waits).flatMap((via) => {
      const link = stateLinkOf(table, via);
      return link === undefined ? [] : [{ link, value: row[via], forUpdate: false }];
    });
    // The row the earlier rows share, held as a row a write changes: two new rows on it take their turns, so the second finds the first.
    const supersedes = guard.history ? undefined : supersedeLink(table, row);
    if (supersedes !== undefined) reads.push({ link: supersedes, value: row[supersedes.via], forUpdate: true });
    const held = await holdLinkedRows(tx, hold, [...kept.holds, ...reads]);
    kept.check(held);
    if (waits !== undefined && states !== undefined) {
      const state = text(row[states.column]) ?? states.initial;
      const judging: Judging = { held, settings: momentSettings(tx) };
      await judgeWaits(waits, table, { moments: momentsOver(tx, table, row, guard, judging), now: nowOf(tx, guard) }, (message, details) => {
        throw new StateMoveRefused(`A new ${table.name} row is created ${message}.`, { column: states.column, from: null, to: state, create: true, ...details });
      });
    }
    // The earlier rows it will supersede, held before it is written, so it is never one of them.
    const earlier = supersedes === undefined ? [] : await earlierRows(tx, hold, table, row, supersedes);
    const out = await run(tx);
    // What this history brought in: its own children may follow it, in its past state.
    const key = table.primaryKey.length === 1 ? (out as Row | null)?.[table.primaryKey[0]!] : undefined;
    if (guard.history && guard.created !== undefined && key !== null && key !== undefined) guard.created.add(rowKey(table.id, key));
    if (!guard.history) {
      for (const { parent, key } of parents) {
        if ((parent.clearOnCreate?.length ?? 0) === 0) continue;
        // A quote empties only a parent it made itself: any other is a real row it neither holds nor writes.
        if (guard.quote === true && guard.quoteOwns?.(parent.table, key) !== true) continue;
        await clear(tx, parent.table, parent.key, key, parent.clearOnCreate!);
      }
      // Then the parents a new row moves, the row in: counted by what their move asks for.
      await moveParentsOnCreate(tx, table, parents, guard);
      // And the earlier rows it supersedes, last: rows of this table, after the rows it is tied to.
      await supersedeOnCreate(tx, table, earlier, guard);
    }
    return out;
  });
}

/**
 * The link a new row supersedes the earlier ones by (`states.supersedes`), or
 * undefined: the table supersedes nothing, or this row's link is empty. A link
 * the model can no longer follow refuses the write: the rows it would move
 * could not be held in turn.
 */
function supersedeLink(table: ResolvedTable, row: Row): StateLink | undefined {
  const rule = table.table?.states?.supersedes;
  if (rule === undefined) return undefined;
  const value = row[rule.by];
  if (value === null || value === undefined || value === '') return undefined;
  const link = stateLinkOf(table, rule.by);
  if (link === undefined) {
    throw new RecordLocked(`${table.name}.${rule.by} no longer links another table, so the earlier rows a new one moves on cannot be found.`, { column: rule.by, unresolved: true });
  }
  return link;
}

/**
 * The earlier rows a new row will supersede (`states.supersedes`): every row
 * of the table pointing at the same row through `by` and still in one of
 * `from`, held in the database's key order. Read BEFORE the new row is
 * written, once the row they share is held: the new row is never among them,
 * whatever its key (one the database makes, such as MySQL's `DEFAULT (UUID())`,
 * cannot always be read back), and a second new row on the same link waits for
 * the first and finds it.
 */
async function earlierRows(db: Db, dialect: Dialect, table: ResolvedTable, row: Row, link: StateLink): Promise<Row[]> {
  const states = table.table?.states;
  const rule = states?.supersedes;
  if (states === undefined || rule === undefined) return [];
  const [keyColumn] = table.primaryKey;
  if (keyColumn === undefined || table.primaryKey.length !== 1) {
    throw new RecordLocked(`A new ${table.name} row moves the earlier ones on, and a table without a one-column key cannot have them moved.`, { column: rule.by });
  }
  let query = db
    .selectFrom(table.id)
    .selectAll()
    .where((eb) => eb(db.dynamic.ref(rule.by), '=', row[link.via]))
    .where((eb) => eb(db.dynamic.ref(states.column), 'in', rule.from as never))
    .orderBy(keyColumn as never);
  if (dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
  return (await query.execute()) as Row[];
}

/**
 * The earlier rows a new row supersedes (`states.supersedes`), found before
 * it was written ({@link earlierRows}), each moved to `to` by this table's own
 * listed move once the new row is in, made as an effect's move is — through
 * the write service's own statement, judged as the app's declared move (its
 * conditions, its lock, its limits and totals), inside the new row's
 * transaction, so a refused move refuses the new row and a refused new row
 * moves nothing.
 *
 * It is the table's rule, not the writer's: a row the writer may not read is
 * moved too, and the roles a move is kept for do not stop it — as they do not
 * stop an effect. History supersedes nothing (it writes the state each row was
 * in); a quote judges the moves and writes none.
 */
async function supersedeOnCreate(db: Db, table: ResolvedTable, earlier: readonly Row[], guard: StateGuard): Promise<void> {
  const rule = table.table?.states?.supersedes;
  const [keyColumn] = table.primaryKey;
  if (rule === undefined || keyColumn === undefined || earlier.length === 0) return;
  if (guard.effect === undefined) {
    throw new RecordLocked(`A new ${table.name} row moves the earlier ones on, and this write cannot make that move.`, { column: rule.by });
  }
  for (const stored of earlier) {
    const written = await guard.effect(db, { via: rule.by, table: table.id, key: keyColumn }, stored[keyColumn], table.table!.states!.column, rule.to, guard, stored);
    if (written !== null) (guard.effected ??= []).push(written);
  }
}

/** Whether a new row of this table may move earlier rows of it on (`supersedes`). */
export function supersedesOnCreate(table: ResolvedTable): boolean {
  return table.table?.states?.supersedes !== undefined;
}

/**
 * The parents a new row moves (`children.<table>.moveOnCreate`): each by its
 * table's own listed move to the state, made as an effect's move is — through
 * the write service's own statement, judged as the app's declared move (its
 * conditions, the new row already counted among its children; its lock, its
 * limits and totals, its own states) — once the new row is in, on the parent
 * held since before it was written. A parent already in the state is left as
 * it is: a correction made later moves nothing. A parent in a state with no
 * listed move there, or whose move's conditions do not hold, refuses the
 * whole write. History sets nothing off; a quote judges the move and writes
 * nothing.
 *
 * Whoever may create the row moves the parent: the roles a move is kept for
 * do not stop it, as they do not stop an effect.
 */
async function moveParentsOnCreate(db: Db, table: ResolvedTable, parents: readonly { parent: StateParent; key: unknown; state: string | null }[], guard: StateGuard): Promise<void> {
  for (const { parent, key, state } of parents) {
    const to = parent.moveOnCreate;
    if (to === undefined || state === to) continue;
    if (guard.effect === undefined) {
      throw new RecordLocked(`A new ${table.name} row moves its ${parent.name} too, and this write cannot make that move.`, { column: parent.via });
    }
    // The parent's own rules may refuse its move: a refusal about that row, told as its table is read.
    const written = await guard.effect(db, { via: parent.via, table: parent.table, key: parent.key }, key, parent.column, to, guard).catch((error: unknown) => {
      throw refusedOn(error, parent.table, { column: parent.key, value: key });
    });
    if (written !== null) (guard.effected ??= []).push(written);
  }
}

/** Whether a new row of this table moves a parent (`moveOnCreate`). */
export function movesParentsOnCreate(table: ResolvedTable): boolean {
  return (table.table?.stateParents ?? []).some((parent) => parent.moveOnCreate !== undefined);
}

/**
 * The parents rows of this table are tied to, held BEFORE the rows
 * themselves: every writer takes a document before its lines, so a send and
 * a line edit never wait on each other crosswise (a deadlock on MySQL).
 * The rows are read as they are, without a lock, only to learn their parents.
 */
export async function holdParentsFirst(db: Db, dialect: Dialect, table: ResolvedTable, match: Row, values?: Row): Promise<void> {
  const parents = table.table?.stateParents ?? [];
  if (parents.length === 0 || dialect === 'sqlite') return;
  const peek = await heldRows(db, 'sqlite', table.id, match);
  // Every parent row of one table in one pass (two links to one table too), tables in name order, keys in the database's.
  const byTable = new Map<string, { table: string; key: string; keys: unknown[] }>();
  for (const parent of parents) {
    const entry = byTable.get(`${parent.table}\u0000${parent.key}`) ?? { table: parent.table, key: parent.key, keys: [] };
    for (const side of [...peek, ...(values === undefined ? [] : [values])]) {
      const key = side[parent.via];
      if (key !== null && key !== undefined) entry.keys.push(key);
    }
    byTable.set(`${parent.table}\u0000${parent.key}`, entry);
  }
  for (const [, entry] of [...byTable.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    await rowsInKeyOrder(db, entry.table, entry.key, entry.keys, 'change', dialect);
  }
}

/**
 * The links an update reads through, for a row as peeked: a move's linked
 * conditions and time moments (every listed move to the state it names —
 * which one applies is judged on the row as held), a late rule's moment, the
 * rows the move's effects move (held for update), and a public window's link.
 */
function updateReads(table: ResolvedTable, values: Row, windows: readonly StateWindow[], guard: StateGuard | undefined): { via: string; forUpdate: boolean; stored: boolean }[] {
  const out: { via: string; forUpdate: boolean; stored: boolean }[] = [];
  const states = table.table?.states;
  if (guard !== undefined && states !== undefined && Object.prototype.hasOwnProperty.call(values, states.column)) {
    const to = text(values[states.column]);
    const moves = Object.values(states.moves).flatMap((list) => list.filter((move): move is StateMoveRule => typeof move === 'object' && move.to === to));
    for (const move of moves) for (const via of waitVias(move.requires)) out.push({ via, forUpdate: false, stored: false });
    // History decides nothing late and sets nothing off: it brings in what already happened.
    if (!guard.history) {
      // A late moment is the stored row's: read through the link as stored.
      for (const rule of (states.late ?? []).filter((late) => late.to === to)) for (const via of momentVias(rule.moment)) out.push({ via, forUpdate: false, stored: true });
      for (const effect of (states.effects ?? []).filter(isMoveEffect).filter((e) => e.on.to === to)) out.push({ via: effect.via, forUpdate: true, stored: false });
      // Every row a value could be handed over to: whether it is, is judged on the row as held.
      for (const effect of (states.effects ?? []).filter(isGiveEffect).filter((e) => e.on.to === to)) for (const via of giveVias(effect)) out.push({ via, forUpdate: true, stored: false });
    }
  }
  // A link the write changes: the row it pointed at (as stored) and the row it will point at, each moved by its side of the effect.
  if (guard !== undefined && states !== undefined && !guard.history) {
    for (const effect of (states.effects ?? []).filter(isChangeEffect)) {
      if (!Object.prototype.hasOwnProperty.call(values, effect.on.change)) continue;
      if (effect.old !== undefined) out.push({ via: effect.on.change, forUpdate: true, stored: true });
      if (effect.new !== undefined) out.push({ via: effect.on.change, forUpdate: true, stored: false });
    }
  }
  for (const window of windows) if (window.link !== undefined) out.push({ via: window.link.via, forUpdate: false, stored: false });
  return out;
}

/** What the linked layer of an update holds: the rows its links point at, named from the row as peeked. */
interface LinkedLayer {
  kept: ReturnType<typeof lockLinkedHolds>;
  reads: ReturnType<typeof updateReads>;
  peek: Row[];
  holds: LinkedHold[];
}

async function linkedLayer(
  tx: Db,
  table: ResolvedTable,
  values: Row,
  match: Row,
  windows: readonly StateWindow[],
  guard: StateGuard | undefined,
  peeked?: Row[] | undefined,
): Promise<LinkedLayer> {
  const kept = guard !== undefined ? lockLinkedHolds(table, values) : { holds: [], check: () => undefined };
  const reads = updateReads(table, values, windows, guard);
  const peek = reads.length === 0 ? [] : (peeked ?? (await heldRows(tx, 'sqlite', table.id, match)));
  const linkOf = (via: string) => stateLinkOf(table, via) ?? windows.find((w) => w.link?.via === via)?.link;
  const holds: LinkedHold[] = [...kept.holds];
  for (const read of reads) {
    const link = linkOf(read.via);
    if (link === undefined) continue;
    for (const row of peek) {
      if (!read.stored && Object.prototype.hasOwnProperty.call(values, read.via)) holds.push({ link, value: values[read.via], forUpdate: read.forUpdate });
      else holds.push({ link, value: row[read.via], forUpdate: read.forUpdate });
      if (read.stored) holds.push({ link, value: row[read.via], forUpdate: read.forUpdate });
    }
  }
  return { kept, reads, peek, holds };
}

/** The rows an update peeked when it took its linked layer early, by the transaction behind them, table and key. */
const LINKED_FIRST = new WeakMap<object, Map<string, Row[]>>();

const matchKey = (table: ResolvedTable, match: Row) => `${table.id}\u0000${JSON.stringify(Object.entries(match).map(([k, v]) => [k, String(v)]))}`;

function takeLinkedFirst(tx: Db, table: ResolvedTable, match: Row): Row[] | undefined {
  const byKey = LINKED_FIRST.get(tx);
  const key = matchKey(table, match);
  const found = byKey?.get(key);
  byKey?.delete(key);
  return found;
}

/**
 * The linked layer of an update taken BEFORE the write holds its own row:
 * for a write that holds that row early — to count a limit, work out a
 * formula, settle a total — the rows its links point at (a move's linked
 * conditions, the rows its effects move, for update) come first, as for
 * every writer (the one order: parents, linked rows, own rows). What was
 * peeked to name them is kept for the statement's own judge
 * (`guardedUpdate`), which holds them again as named, and refuses the write
 * if the row's link moved in between. Nothing outside a transaction, and
 * nothing on SQLite, which writes one transaction at a time.
 */
export async function holdLinkedFirst(db: Db, dialect: Dialect, table: ResolvedTable, values: Row, match: Row): Promise<void> {
  if (dialect === 'sqlite' || !inTransaction(db)) return;
  const guard = guardOf(values);
  const tied = guard !== undefined && tiedToStates(table);
  const windows = windowsOf(values);
  if (!tied && windows.length === 0) return;
  const layer = await linkedLayer(db, table, values, match, windows, tied ? guard : undefined);
  if (layer.holds.length === 0) return;
  await holdLinkedRows(db, dialect, layer.holds);
  let byKey = LINKED_FIRST.get(db);
  if (byKey === undefined) LINKED_FIRST.set(db, (byKey = new Map()));
  byKey.set(matchKey(table, match), layer.peek);
}

/**
 * An UPDATE of rows tied to states: each row matched is held and judged
 * against what it holds NOW. A row the write does not really change (a form
 * sending a locked line back as it was) is judged by nothing — unless the
 * table is strict and the write names the state the row already holds, which
 * is refused, saying when and by whom it got there.
 *
 * Held in the one order: the parents, then every row the write's links point
 * at (for share; for update when an effect moves it), then the rows
 * themselves. A link the row moved between the peek that named its linked row
 * and the hold refuses the write, to be made again.
 *
 * `visible` answers whether the caller's own scope reaches the row (the
 * public API's): a refusal about a row the caller could not see would tell
 * them it exists, so the write then simply matches nothing.
 */
export async function guardedUpdate(
  db: Db,
  dialect: Dialect,
  table: ResolvedTable,
  values: Row,
  match: Row,
  run: (db: Db) => Promise<number>,
  visible?: (db: Db) => Promise<boolean>,
): Promise<number> {
  const guard = guardOf(values);
  // The states judge a write that carries a guard; a link lock judges every update, an undo's too.
  const tied = guard !== undefined && tiedToStates(table);
  const linked = lockedByLinks(table);
  const windows = windowsOf(values);
  if (!tied && !linked && windows.length === 0) return run(db);
  // A quote reads what it judges without a lock (read as SQLite reads it): it waits on no save, and no save on it.
  const hold: Dialect = guard?.quote === true ? 'sqlite' : dialect;
  return within(db, async (tx) => {
    // What this attempt's effects move: an attempt made again starts with none.
    if (guard !== undefined) guard.effected = [];
    if (tied) await holdParentsFirst(tx, hold, table, match, values);
    // The linked layer: every row the write's links point at, in one pass —
    // taken already, before the write held its own row, when the write
    // service holds that row early (`holdLinkedFirst`); held again here, as
    // it was then, which waits for nobody.
    const { kept, reads, peek, holds } = await linkedLayer(tx, table, values, match, windows, tied ? guard : undefined, takeLinkedFirst(tx, table, match));
    const held = await holdLinkedRows(tx, hold, holds);
    kept.check(held);
    const judging: Judging = { held, settings: momentSettings(tx), links: windows.flatMap((w) => (w.link === undefined ? [] : [w.link])) };
    const peeked = new Map(peek.map((row) => [keyOf(table, row), row]));
    const moved: { stored: Row; to: string }[] = [];
    /** Rows whose links an effect watches really changed: the effects move the rows on both sides once the rows are written. */
    const relinked: Row[] = [];
    for (const stored of await heldRows(tx, hold, table.id, match, true)) {
      // The link each linked row was named by must still be the row's.
      if (reads.length > 0) {
        const was = peeked.get(keyOf(table, stored));
        for (const read of reads) {
          if (!read.stored && Object.prototype.hasOwnProperty.call(values, read.via)) continue;
          if (was === undefined || !sameValue(was[read.via], stored[read.via])) throw linkMoved(read.via);
        }
      }
      const states = table.table?.states;
      try {
        // A timed move is made only while the row, as held, is still due by its own moment.
        if (tied && states !== undefined && guard.declared?.at !== undefined && (text(stored[states.column]) ?? states.initial) === guard.declared.from) {
          const at = await momentOf(guard.declared.at, momentsOver(tx, table, stored, guard, judging));
          if (at === null || at.getTime() > nowOf(tx, guard).getTime()) throw notDue(states.column);
        }
        // Once means once: a write naming the state the row already holds.
        if (tied && states?.strict !== undefined && !guard.history && Object.prototype.hasOwnProperty.call(values, states.column)) {
          const state = text(stored[states.column]) ?? states.initial;
          if (sameValue(values[states.column], state)) {
            throw new StateUnchanged(`This ${table.name} row is ${state} already.`, { column: states.column, state, ...strictEcho(table, states, stored, state) });
          }
        }
        const changed = Object.keys(values).filter((column) => !sameInColumn(table.columns.get(column), values[column], stored[column]));
        if (changed.length === 0) continue;
        // A row's own link made again by a server action, and nothing else: no lock keeps that code.
        const renewal = guard?.renewing !== undefined && changed.every((column) => guard.renewing!.includes(column));
        if (renewal) continue;
        // What a refund already gave back is written down whatever state the row is in. What the change sets off is set off as ever.
        if (guard?.moneyMoved !== true) {
          if (tied) refuseUnresolvedLink(table, values, changed);
          if (tied && states !== undefined) await judgeOwnUpdate(tx, hold, table, states, stored, values, changed, guard, judging);
          if (tied && guard.booked !== true) refuseBookedChange(table, stored, { ...stored, ...values }, changed);
          if (tied) await judgeParents(tx, hold, table, { now: { ...stored, ...values }, was: stored }, guard, changed);
          const lockedColumn = linked ? await linkLockedColumn(tx, hold, table, stored, changed) : null;
          if (lockedColumn !== null) {
            throw new RecordLocked(`This ${table.name} row is linked from ${lockedColumn.by}: ${lockedColumn.column} can no longer change.`, { column: lockedColumn.column, linkedFrom: lockedColumn.by });
          }
          // A guest's change inside the window its entry opens, judged on the row as held — before the change: a date moved
          // later never re-opens a window its own stamps would move with it — and the clock under the locks.
          for (const window of windows) {
            const moments = momentsOver(tx, table, stored, guard ?? { history: false, roles: new Set(), decided: [] }, judging);
            await judgeWindow(window, { moments: { ...moments, zone: window.zone ?? moments.zone }, now: guard === undefined ? new Date() : nowOf(tx, guard) });
          }
        }
        if (tied && states !== undefined && changed.includes(states.column) && !guard.history) {
          moved.push({ stored, to: text(values[states.column])! });
        }
        if (tied && states !== undefined && !guard.history && (states.effects ?? []).some((effect) => isChangeEffect(effect) && changed.includes(effect.on.change))) {
          relinked.push(stored);
        }
      } catch (refusal) {
        if (visible !== undefined && !(await visible(tx))) return 0;
        throw refusal;
      }
    }
    const count = await run(tx);
    if (count > 0 && tied) await runEffects(tx, table, values, moved, guard, held);
    if (count > 0 && tied) await runGiving(tx, table, values, moved, guard, held);
    if (count > 0 && tied) await runLinkEffects(tx, table, values, relinked, guard, held);
    return count;
  });
}

/**
 * The rows a changed link moves (`states.effects` with `on.change`): for each
 * row whose link really changed while it was — and stays — in one of the
 * effect's states, the row the link pointed at moves by `old`, and the row it
 * now points at by `new`, each held for update before this write's own rows
 * and moved by its table's declared move. The old row already there is left
 * as it is; the new row already there refuses the write (a room someone is in
 * is no room to move into). An emptied link moves only the old side, a first
 * one only the new.
 */
async function runLinkEffects(db: Db, table: ResolvedTable, values: Row, relinked: readonly Row[], guard: StateGuard, held: HeldLinks): Promise<void> {
  const states = table.table?.states;
  const effects = (states?.effects ?? []).filter(isChangeEffect);
  if (states === undefined || effects.length === 0) return;
  for (const stored of relinked) {
    const next = { ...stored, ...values };
    const was = text(stored[states.column]) ?? states.initial;
    const now = text(next[states.column]) ?? states.initial;
    for (const effect of effects) {
      const via = effect.on.change;
      if (!Object.prototype.hasOwnProperty.call(values, via) || sameValue(stored[via], next[via])) continue;
      if (effect.on.in !== undefined && !(effect.on.in.includes(was) && effect.on.in.includes(now))) continue;
      const link = stateLinkOf(table, via);
      if (link === undefined) {
        throw new RecordLocked(`${table.name}.${via} no longer links another table, so the move it sets off cannot be made.`, { column: via, unresolved: true });
      }
      const sides = [
        { side: 'old' as const, row: stored, set: effect.old?.set },
        { side: 'new' as const, row: next, set: effect.new?.set },
      ];
      for (const { side, row, set } of sides) {
        if (set === undefined) continue;
        const heldRow = held.of(link, row);
        if (heldRow === null) continue;
        // As this write left it: a move's effect earlier in the same write may have moved this row already (a check-in
        // into the new room) — that is this write's own doing, not a room someone is in.
        const moved = (guard.effected ?? []).filter((e) => e.table === link.table && sameValue(e.pk[link.key], row[via])).at(-1)?.after ?? undefined;
        const target = moved ?? heldRow;
        const [column, state] = Object.entries(set)[0]!;
        if (sameValue(target[column], state)) {
          if (side === 'old' || moved !== undefined) continue;
          // About the linked row's state: told as its table is read.
          throw refusedOn(
            new StateMoveRefused(`The row ${table.name}.${via} now points at is ${state} already, so it cannot be moved to ${state}.`, {
              column: via,
              from: state,
              to: state,
              effect: side,
            }),
            link.table,
            { column: link.key, value: row[via] },
          );
        }
        if (guard.effect === undefined) {
          throw new RecordLocked(`A change of ${table.name}.${via} moves another row too, and this write cannot make that move.`, { column: via });
        }
        // The linked row's own rules may refuse its move: a refusal about that row.
        const written = await guard.effect(db, link, row[via], column, state, guard).catch((error: unknown) => {
          throw refusedOn(error, link.table, { column: link.key, value: row[via] });
        });
        if (written !== null) (guard.effected ??= []).push(written);
      }
    }
  }
}

/** A timed move whose row was re-dated since it was found due: left for the next look, never refused. */
function notDue(column: string): ConflictError {
  return new ConflictError('This row is no longer due to move on its own; it is left as it is.', 'WRITE_CONFLICT', { retry: true, column });
}

/** A row's key as text, to find it again among rows read before. */
function keyOf(table: ResolvedTable, row: Row): string {
  return table.primaryKey.map((column) => String(row[column])).join('\u0000');
}

/**
 * The rows the moves just made move too (`states.effects`): each linked row,
 * held for update before this write's own rows, moved by the app's declared
 * move of its table through the write service's own statement. A link the
 * database no longer has refuses the whole write; an empty link moves
 * nothing; a row already in the state is left as it is.
 */
async function runEffects(db: Db, table: ResolvedTable, values: Row, moved: readonly { stored: Row; to: string }[], guard: StateGuard, held: HeldLinks): Promise<void> {
  const effects = (table.table?.states?.effects ?? []).filter(isMoveEffect);
  if (effects.length === 0) return;
  for (const { stored, to } of moved) {
    const next = { ...stored, ...values };
    for (const effect of effects.filter((e) => e.on.to === to)) {
      const link = stateLinkOf(table, effect.via);
      if (link === undefined) {
        throw new RecordLocked(`${table.name}.${effect.via} no longer links another table, so the move it sets off cannot be made.`, { column: effect.via, unresolved: true });
      }
      const target = held.of(link, next);
      if (target === null) continue;
      // A link that points at the row being moved (a version that "replaces" itself) moves nothing: the row is already making its own move,
      // and a second one on top of it would undo that.
      if (link.table === table.id && sameValue(target[link.key], stored[link.key])) continue;
      const [column, state] = Object.entries(effect.set)[0]!;
      if (sameValue(target[column], state)) continue;
      if (guard.effect === undefined) {
        throw new RecordLocked(`A move of ${table.name} moves another row too, and this write cannot make that move.`, { column: effect.via });
      }
      // The linked row's own rules may refuse its move: a refusal about that row.
      const written = await guard.effect(db, link, next[effect.via], column, state, guard).catch((error: unknown) => {
        throw refusedOn(error, link.table, { column: link.key, value: next[effect.via] });
      });
      if (written !== null) (guard.effected ??= []).push(written);
    }
  }
}

/**
 * What the moves just made hand over (`exchange`, `hand`): the rows their
 * links point at, held for update before this write's own rows, in the order
 * of their keys. A row an earlier part of this write changed is read as that
 * left it.
 */
async function runGiving(db: Db, table: ResolvedTable, values: Row, moved: readonly { stored: Row; to: string }[], guard: StateGuard, held: HeldLinks): Promise<void> {
  if (!(table.table?.states?.effects ?? []).some(isGiveEffect)) return;
  for (const { stored, to } of moved) {
    const next = { ...stored, ...values };
    const rowOf = (link: StateLink, key: unknown): Row | null =>
      (guard.effected ?? []).filter((e) => e.table === link.table && sameValue(e.pk[link.key], key)).at(-1)?.after ?? held.of(link, { [link.via]: key });
    if (guard.giving === undefined) {
      throw new RecordLocked(`A move of ${table.name} changes other rows too, and this write cannot change them.`, { column: table.table!.states!.column });
    }
    (guard.effected ??= []).push(...(await guard.giving(db, next, to, rowOf, guard)));
  }
}

/**
 * Whether a row of this table may be deleted: a numbered row, one in a
 * `noDelete` state, or a locked one never is — it is voided instead — and a
 * child row's parent is judged (a sent invoice keeps its lines). Throws the
 * refusal. `dialect` says how rows are read: holding them inside the delete's
 * own transaction, or as they are (`deleteRefusal`), before anyone is asked
 * to confirm a delete that would only be refused.
 */
async function judgeDelete(db: Db, dialect: Dialect, table: ResolvedTable, stored: Row, guard: StateGuard): Promise<void> {
  const states = table.table?.states;
  if (states !== undefined) {
    const state = text(stored[states.column]) ?? states.initial;
    const when = states.noDelete?.when;
    const numbered =
      when === 'numbered' && (table.table?.columns ?? []).some((column) => column.sequence?.gapless === true && stored[column.name] !== null && stored[column.name] !== undefined);
    if (numbered || (Array.isArray(when) && when.includes(state))) {
      throw new DeleteRefused(`This ${table.name} row cannot be deleted${numbered ? ': it has a number' : ` while it is ${state}`}. Void it instead.`, {
        state,
        numbered,
      });
    }
    if (await lockedNow(db, dialect, table, stored)) {
      throw new DeleteRefused(`This ${table.name} row is ${state}, so it cannot be deleted.`, { state, numbered: false });
    }
  }
  await judgeParents(db, dialect, table, { now: null, was: stored }, guard);
}

/**
 * A DELETE of rows tied to states, each judged holding it (`judgeDelete`).
 */
export async function guardedDelete(
  db: Db,
  dialect: Dialect,
  table: ResolvedTable,
  match: Row,
  guard: StateGuard | undefined,
  run: (db: Db) => Promise<number>,
): Promise<number> {
  if (guard === undefined || !tiedToStates(table)) return run(db);
  return within(db, async (tx) => {
    await holdParentsFirst(tx, dialect, table, match);
    for (const stored of await heldRows(tx, dialect, table.id, match)) await judgeDelete(tx, dialect, table, stored, guard);
    return run(tx);
  });
}

/**
 * The refusal a delete of this row would meet, or null — read as the row is
 * now, holding nothing: what a person is told before they are asked to
 * confirm anything. The delete itself judges again, holding the row.
 */
export async function deleteRefusal(db: Db, table: ResolvedTable, stored: Row, guard: StateGuard | undefined): Promise<AppError | null> {
  if (guard === undefined || !tiedToStates(table)) return null;
  try {
    // Read without locks: SQLite's reading takes none.
    await judgeDelete(db, 'sqlite', table, stored, guard);
    return null;
  } catch (error) {
    if (error instanceof DeleteRefused || error instanceof RecordLocked) return error;
    throw error;
  }
}
