// SPDX-License-Identifier: MIT
/**
 * THE ONE WAY A ROW IN A SOURCE DATABASE IS WRITTEN.
 *
 * Every insert, update and delete Adminium makes in a connected database goes
 * through this module: the data API (single rows, bulk and undo), the public
 * API, automation steps, CSV imports and project code. The statements live
 * here and nowhere else, and `test/source-write-guard.test.ts` fails when a
 * new one appears outside.
 *
 * ─── The order of a write ──────────────────────────────────────────────────
 *
 *   1. the caller prepares the values (allow-listing, coercion, defaults);
 *   2. FILL — a column rule puts a value in an absent key (`crud/column-rules.ts`),
 *      and a venue-local column's wall time is read on the venue's clock;
 *   3. RESOLVE — a copied value and a code are put in (`crud/decided-columns.ts`),
 *      then DECIDE — what the change itself makes Adminium write, judged
 *      against the stored row: a stamp, a late cancellation's flag (`crud/decide.ts`);
 *   4. before hooks run, and may change the values or reject the write;
 *   5. FORMULA — every scaled decimal is rounded and every formula the write
 *      touches is worked out, over the stored row with the new values over it
 *      (`crud/formulas.ts`), so nothing a hook set survives in one;
 *   6. CHECK — the filled values are judged; a refusal is 422 with the column named;
 *   7. GUARD — on a table with a booking limit, the slot is locked and its
 *      room counted (`crud/capacity-guard.ts`); 7–9 then run in one transaction;
 *   8. SEQUENCE — a running number is claimed, only now, so a refusal burns none;
 *      a number without gaps is taken later still, inside the INSERT's own
 *      transaction (`crud/gapless.ts`);
 *   9. the statement runs (a create whose generated code collides runs again
 *      with a fresh one), and SETTLE keeps a parent in step with it: its
 *      totals over child rows, then the formulas that read them, then its
 *      balances — in that order, so a balance is taken from the new total;
 *  10. the caller announces the write (audit, files, realtime, record events);
 *  11. after hooks run. Their errors are recorded and never undo the write.
 *
 * {@link RecordWriteService.create}, `update` and `delete` hold that order for
 * one row. The multi-row paths (bulk, undo, import) keep their own
 * transactions, so they use the steps directly: {@link RecordWriteService.beforeEach}
 * before the transaction, the statements inside it, the announcement, then
 * {@link RecordWriteService.afterEach}. Before hooks run OUTSIDE a transaction
 * on purpose: a hook may read or write through its own connection, and on
 * SQLite that connection would wait for the transaction to finish.
 *
 * ─── A row that skipped the rules does not compile ─────────────────────────
 *
 * The statements take a {@link CheckedRow} — a branded type only this module's
 * check step produces. That is what covers the paths a behavioural test would
 * miss: the CSV import's fast path writes a whole chunk without ever asking
 * for a before hook, and a `beforeEach` that filled and checked would never
 * have run for it. There is exactly one named escape,
 * {@link uncheckedForUndo}: an undo restores HISTORY, including rows written
 * before a rule existed, and refusing to put one back would be a data loss
 * dressed as a validation.
 *
 * ─── With no hooks and no rules, nothing changes ───────────────────────────
 *
 * The hook steps ask {@link RecordHooks.wants} first, and the rule steps ask
 * `tableRulesFor` — which answers `null` for a table with nothing to fill and
 * nothing to check, and then brands the SAME OBJECT. No rows are read, no
 * values copied and no queries added, so every path answers exactly as it did
 * before this module existed. The one thing judged on every table is U+0000
 * in text, which one engine refuses and the other two store
 * (`unstorableText` in `crud/column-rules.ts`): it costs a walk over the
 * values and nothing more.
 *
 * ─── What stays outside, and why ───────────────────────────────────────────
 *
 * - Schema changes, including the SQLite table rebuild that copies rows into
 *   the rebuilt table (`schema-ddl/sqlite-rebuild.ts`): the rows do not change.
 * - The tables an app or add-on installation creates (`add-ons/install-ddl.ts`):
 *   DDL only, no rows.
 * - The placeholder rows the desktop app writes into a database it has just
 *   created (`routes/desktop-local-db/handlers.ts`): no connection, no
 *   project, and no user's record yet.
 * - Adminium's own `adminium_*` tables in the meta store.
 */

import { withDeciders } from '../add-ons/decide.js';
import { postingScope } from './ledger-points.js';
import type { SampleWrite } from '../apps/sample-ledger.js';
import { createLedgerWriter, type PostedOutcome, type TreeRowIn, type UsesFor } from './ledger-write.js';
import type { CustomerKeyOf } from '../public-api/customer-key.js';
import { couldBeKey, inertLinkWritten, softLinkIssues } from './soft-links.js';
import { linksBack, linksNaming, type Named } from '../ledgers/old-links.js';
import { madeKeys, setAsideForNew } from '../ledgers/old-receipts.js';
import type { LedgerRuntime } from '../ledgers/registry.js';
import type { FastifyRequest } from 'fastify';
import { sql, type DeleteQueryBuilder, type DeleteResult, type Kysely, type UpdateQueryBuilder, type UpdateResult } from 'kysely';
import type { Dialect } from '@adminium/engine';
import type { TablePrivileges } from '@adminium/engine/adapter';

import { giveVias, givingOf, isChangeEffect, isGiveEffect, isMoveEffect, normalizedText, rollupValue, type GiveEffect } from '@adminium/manifest';

import { AppError, ConflictError, ForbiddenError, ValidationFailedError, PostingRefusedError } from '../errors.js';
import { noteWritten, watchedColumns, type ToldRow } from '../connections/before-commit.js';
import type { StateLink } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import { columnGranted, refuseUngrantedColumns } from '../connections/privileges.js';
import { getPrincipal } from '../rbac/principal.js';
import { negotiateLocale } from '../plugins/surfaces.js';
import type { LandingFormat } from '../landing/format.js';
import { landingAddressLockName, liveAddressOf, movesAddress, sealLandingWrite, slugTakenRefusal } from '../landing/seal.js';
import { applyTotals, engineReviewValues, hiddenHasReason, recountTotals, refusePersonReviewWrite, staffReviewValues, type ReviewTables } from '../reviews/tables.js';
import { capacityLockNames, touchesCapacity } from './capacity/judge.js';
import { batchNeedsGuard, judgeRows, withLimitLocks } from './capacity/door.js';
import { isKeptBusyTable } from './booking-busy.js';
import { ExchangeForbidden, givenChanges, givesFor, handsOver } from './exchange.js';
import type { MoverMayChange, PersonReads } from './mover.js';
import { bookingColumn, bookingCounts, isPlain, lockDays, bookingLockName, bookingLocks, bookingNeed, bookingRefusal, checkBooking, sameDays, touchesBooking, withBookingLock } from './booking-guard.js';
import { raisedRevision } from './booking-revision.js';
import { countsFromMoment, decideRow, followedMomentColumns, hasStampsAfterFormulas, needsStored, stampFires, stampYields, stampsAfterFormulas, stampsAfterSettle, type DecideContext } from './decide.js';
import { judgeChangeGuards } from './change-guards.js';
import { renewedColumns, withRenewRetry } from './code-renew.js';
import { isLookupIssue, lookupIssue, reservedIssue, type LookupMiss } from './code-lookup.js';
import { isStatementCutOff, isWriteConflict, retryLockRace } from './db-errors.js';
import { renderNow } from './instants.js';
import {
  attachRequiredGuards,
  checkRow,
  fillRow,
  guardedBy,
  requiredGuards,
  requiredGuardsOf,
  sendsMisfit,
  tableRulesFor,
  unstorableText,
  priceIssuesOf,
  withoutReadOnly,
  withoutRequiredWhen,
  type ColumnCode,
  type ColumnFormula,
  type DateBound,
  type DateBoundSide,
  type LinkableSame,
  type RequiredGuard,
  type FieldIssues,
  type RollupInto,
  type Scale,
  type TableBalance,
  type TableRules,
} from './column-rules.js';
import { inTransaction, withNamedLock } from './capacity-guard.js';
import { mergedMoves, movedRowsNow, savedRowId, toldByPostings, type SavedRow, type SettledMove } from './settled-moves.js';
import { evaluateAll, placesFor, touchedFormulas, workOut } from './formulas.js';
import { refuseSecondFactorWrite, withSecondFactors, type SecondFactorOf } from './second-factor.js';
import { bandMoved, bandsAfterFormulas, bandsOf, bandsOnHeld, settleBands } from './band.js';
import { byTheirKeys } from './by-their-keys.js';
import { withoutMatched } from './link-by.js';
import { claimsNumbers, insertNumbered, numberLockName, prepareNumbers, seriesOf, withSeriesLocks } from './gapless.js';
import { defaultOfColumn, fillFromElsewhere, fillLinksFromElsewhere, settingsReaderOn, type RuleSettingsStore } from './rule-settings.js';
import { attachInSave, inSaveOf, nothingInSave, type InSave } from './in-save.js';
import { attachSeals, sealRows, sealsOf, type WriteSeals } from './seal.js';
import { balanceSet, balancesTogether, maySettleApart, overBalances, roundedSql, settleBalancesOf, settleParents, settlesTogether, sumsByPercent } from './settle-many.js';
import { attachExpect, attachGuard, createdBy, dayAtVenue, deleteRefusal, expectOf, guardOf, guardedDelete, holdLinkedFirst, holdParentsFirst, instantOf, guardedInsert, guardedUpdate, movesParentsOnCreate, rowMoved, StateMoveRefused, supersedesOnCreate, tiedToStates, type ClearColumns, type EffectWriter, type EffectWritten, type GivingWriter, type StateGuard } from './states.js';
import { attachWindows, holds, statesReadClock, waitVias, type StateWindow } from './state-conditions.js';
import { momentVias } from './moments.js';
import { refuseUnbuiltTable, RuleNotBuiltError } from './unbuilt-rules.js';
import { allowanceRefusal } from '../leave/allowance.js';
import { refuseLeaveWrite } from '../leave/gate.js';
import { refuseKeptWrite } from '../special/gate.js';
import { refuseMembershipWrite, sameStored } from '../memberships/gate.js';
import { answerColumns } from '../answers/columns.js';
import { refuseBookKept, throughBookDoor } from '../book/gate.js';
import { judgeSale, refuseSoldAlone, saleLocks } from '../book/newcomer.js';
import { refuseQuizWrite } from '../quizzes/gate.js';
import { refuseAnswersWrite } from '../status/gate.js';
import { QUIZ_HELD_FORM_COLUMNS, type QuizFormsJudge } from '../quizzes/keys.js';
import type { HoldsSourceDoor } from './holds-source-door.js';
import type { LeaveRuntime, LeaveStep } from '../leave/types.js';
import { refusedAt } from './adjust/answers.js';
import { frozenNow, isLine, moved as movedInputs, type AdjustParent } from './adjust/rule.js';
import type { AppliedReply } from './adjust/replies.js';
import { storedReductions } from './adjust/stored.js';
import { addOnOff, type ChangedRow } from './adjust/paused.js';
import { adjustOrigin, createAdjuster, usesRefusal, type AdjustedOrder, type AdjustFor, type AdjustPeek, type AdjustTried, type AdjustTry, type PackRow } from './adjust/step.js';
import { checkedAt, createDesignCheck, type FileFact } from './check/step.js';
import { venueClock } from './venue-time.js';
import { isOutboxWrite } from '../outbox/context.js';
import { releaseLinks, restoreLinks, type Released, type ReleasedLink } from '../outbox/release.js';
import {
  claimSequences,
  forgetCopiesThrough,
  generatedCodes,
  isUniqueViolation,
  lastFours,
  regenerateCodes,
  resolveRow,
  sameLink,
  sequenceKey,
  type CopyMemo,
  type SequenceStore,
} from './decided-columns.js';
import type { ResolvedColumn, ResolvedTable, SnapshotView } from './identifiers.js';
import type { Row } from './mask.js';
import { defaultPlaces, type Places } from '../geo/places.js';
import { areaValueOf, placeValueOf } from '../geo/values.js';
import { fetchByPk, pkLabel } from './records.js';
import { venueLocalValue } from './venue-time.js';
import { priceValues, repricedBy } from './per-night.js';
import type { AddressProofs } from './guardian-address.js';
import { FOLLOW_BATCH_MAX, followChanged, followColumns, followedRollups, followNow, followsFrom, followTotals, movedFollows, refuseTooManyFollowers, refuseTooManyTogether, totalFollowReads, writeFollowers, type Followed, type TotalFollowers } from './follow.js';
import { stampNow, writeClock, type WriteClock } from './write-clock.js';
import type { ClimbStart, HeldBalances, HoldChain, SettleChain, SettleStamps } from './climb.js';
import { TREE_MAX_ROWS, type CreateTree, type TreeNode, type TreeOutcome, type TreeWritten } from './write-tree.js';
import { namesTemplate, withTemplateRows } from './from-template.js';
import { hasLimits, judgeCapacity } from './capacity/judge.js';
import { LockMoved, beginOn, heldNames, withNamedLocks, type NamedLock } from './capacity/locks.js';
import { figureFrom, refusedOn } from './refusal-table.js';
import type { JudgedRow, LockNameRow, MovedAside, PoolState } from './capacity/types.js';
import { bindValue, bindWriteValue, booleanOf, dayWriteValue, textWriteValue, normalizeWriteValue, sameNumber, sameValue, zonedWriteValue } from './write-values.js';
import { atTheDesk, type BalancePassed, type WriteAction, type WriteActor, type WriteContext, type WriteOrigin, type WriteTarget } from './write-context.js';
import { setsListing } from './row-writes.js';
import { refuseHeldWrite } from '../connections/write-hold.js';
import { fileColumnsOf, NO_NEW_FILES, type FileColumnJudge } from '../files/column-judge.js';

// The write's own vocabulary lives in a leaf, because `column-rules.ts` reads
// it and this module reads the rules — see `write-context.ts`. Re-exported so
// every caller still finds them here. `WriteContext` joined them because the
// outbox's own context (`outbox/context.ts`) is read here and names it.
export type { WriteAction, WriteActor, WriteContext, WriteOrigin, WriteTarget } from './write-context.js';
import type { PeopleOfTable, PeopleWrite, PublicConsentTick } from './write-context.js';


/**
 * The origins whose value for a `code` column is never taken: a code is an
 * unguessable secret (a shared link's token), so a person never picks it —
 * a create makes one, a change leaves it be, and only the server's own "make
 * a new link" (an `action`) replaces it. A whole-record form that sends the
 * code back unchanged still saves: the value is dropped, not refused, as
 * every read-only column is. An undo restores what was there, and imports
 * are held to it in the import job (sample loads keep their own codes).
 */
const CODE_BLIND_ORIGINS: ReadonlySet<WriteOrigin> = new Set(['dashboard', 'bulk', 'public', 'automation']);

function withoutTypedCodes(rules: TableRules | null, context: WriteContext, values: Row): Row {
  const codes = rules?.codes ?? [];
  if (codes.length === 0 || !CODE_BLIND_ORIGINS.has(context.origin)) return values;
  if (!codes.some((code) => Object.prototype.hasOwnProperty.call(values, code.column))) return values;
  const out = { ...values };
  for (const code of codes) delete out[code.column];
  return out;
}

/** The rules a write is judged by: the outbox's own writes to its own table skip a `requiredWhen` (`withoutRequiredWhen`). */
function judgedBy(rules: TableRules | null, target: WriteTarget, context: WriteContext): TableRules | null {
  return isOutboxWrite(context, target.table.id) ? withoutRequiredWhen(rules) : rules;
}

/** The context of a write that a signed-in person or an API key asked for. */
export function requestWriteContext(request: FastifyRequest, origin: WriteOrigin): WriteContext {
  const principal = getPrincipal(request);
  // The language the request asked for: what a price's reductions are named in.
  const locale = negotiateLocale((request.headers as FastifyRequest['headers'] | undefined)?.['accept-language']);
  return {
    origin,
    hops: 0,
    actor: principal === null ? null : { kind: principal.kind, id: principal.id, label: principal.label, ...(principal.kind === 'api-key' ? { madeBy: principal.madeBy } : {}) },
    request,
    ...(locale === null ? {} : { adjust: { locale } }),
  };
}

// --- the hooks seam ----------------------------------------------------------

export type HookTiming = 'before' | 'after';

export interface BeforeWriteEvent {
  action: WriteAction;
  target: WriteTarget;
  /** The values about to be written; empty for a delete. Hooks may change them. */
  values: Row;
  /** The row as it is now (update, delete); null for a create. */
  record: Row | null;
  context: WriteContext;
  /**
   * What the hook judged the write on, that must still hold when it runs:
   * each `column = value` joins the UPDATE's own WHERE, so a decision taken
   * on the row as the hook saw it is never applied to a row that has moved
   * since (a message the outbox sent meanwhile). An update that then matches
   * nothing, on a row that is still there, is refused with 409
   * `STATE_MOVE_REFUSED`. A create has nothing to compare, and ignores it.
   */
  expect?: Row;
}

export interface AfterWriteEvent {
  action: WriteAction;
  target: WriteTarget;
  /** The row as written (create, update), or as it was (delete). */
  record: Row;
  /** The row before an update; null otherwise. */
  before: Row | null;
  context: WriteContext;
}

/**
 * What runs around a write. The project's hooks implement it
 * (`project/code/hooks.ts`); {@link NO_RECORD_HOOKS} is everything else.
 */
export interface RecordHooks {
  /** Whether any hook runs for this write, so a caller can skip reading rows. */
  wants(timing: HookTiming, action: WriteAction, target: WriteTarget, context: WriteContext): Promise<boolean>;
  /** Runs the before hooks in order. Throws {@link HookRejectedError} or {@link HookFailedError}. */
  before(event: BeforeWriteEvent): Promise<void>;
  /** Runs the after hooks in order. Never throws. */
  after(event: AfterWriteEvent): Promise<void>;
}

export const NO_RECORD_HOOKS: RecordHooks = {
  wants: () => Promise.resolve(false),
  before: () => Promise.resolve(),
  after: () => Promise.resolve(),
};

/**
 * A before hook called `reject(message)`. The write fails with 422 and the
 * hook's own words, the same shape as any other refused value.
 */
export class HookRejectedError extends AppError {
  override readonly name = 'HookRejectedError';

  /** `more` adds facts a caller reads beside the message (a refusal's stable codes, say); it never replaces `hook` or `rejected`. */
  constructor(
    message: string,
    readonly hook: string,
    more?: Readonly<Record<string, unknown>>,
  ) {
    super(422, 'VALIDATION_FAILED', message, { ...more, hook, rejected: true });
  }
}

/** A before hook threw or ran out of time. The write does not happen. */
export class HookFailedError extends AppError {
  override readonly name = 'HookFailedError';

  constructor(
    readonly hook: string,
    readonly reason: string,
  ) {
    super(
      500,
      'HOOK_FAILED',
      `The change was not saved: the project hook ${hook} failed. The details are in the server log.`,
      { hook },
    );
  }
}

// --- the brand ---------------------------------------------------------------

declare const checked: unique symbol;

/**
 * A row that has been through FILL and CHECK. Nothing outside this module can
 * make one: the symbol is declared, never exported and never assigned, so the
 * only ways to hold a `CheckedRow` are {@link RecordWriteService.check} and
 * {@link uncheckedForUndo}.
 */
export type CheckedRow = Row & { readonly [checked]: true };

function brand(row: Row): CheckedRow {
  return row as CheckedRow;
}

/**
 * THE ONE NAMED ESCAPE. An undo puts back a row exactly as it was, and a rule
 * added since then must not stop it: the alternative is a restore that refuses
 * history, which loses the row for good. Loud on purpose — a new caller of
 * this function is a change somebody has to argue for.
 */
export function uncheckedForUndo(rows: readonly Row[]): CheckedRow[] {
  return rows.map(brand);
}

// --- statements --------------------------------------------------------------

type Db = Kysely<SourceDatabase>;
type AnyUpdate = UpdateQueryBuilder<SourceDatabase, string, string, UpdateResult>;
type AnyDelete = DeleteQueryBuilder<SourceDatabase, string, DeleteResult>;

/**
 * INSERT one row and return the STORED row (defaults resolved), per dialect.
 *
 * Postgres and SQLite do it in one round trip with `RETURNING *`. MySQL has
 * no RETURNING — kysely's MysqlQueryCompiler still compiles the clause, so
 * `.returningAll()` dies with ER_PARSE_ERROR 1064 ("near 'returning *'"),
 * which 500'd every generated-app create on mysql. Instead, insert bare and
 * re-select by key (as the adapter-mysql live suite does): prefer the CLIENT-PROVIDED PK values whenever the payload carries
 * them — provided keys cover char/uuid PKs (northwind customers, char(5))
 * and composite PKs (order_details) where `LAST_INSERT_ID()` is 0 — and fall
 * back to the driver's `insertId` only for a single missing auto-increment
 * column. A NULL PK value counts as "not provided": that is mysql's own
 * "generate it" spelling. If the new row is unaddressable (multi-column
 * DB-generated key, non-auto default), echo the payload rather than guess.
 */
/**
 * A JSON column's object or array, as the JSON text the column stores. The
 * drivers disagree about a bare array and none of them writes it as JSON:
 * node-postgres binds it as a Postgres array literal, mysql2 expands it into a
 * list of parameters (a column-count error), and better-sqlite3 refuses it.
 * better-sqlite3 refuses a boolean too, so on SQLite one is bound as 1 or 0.
 * And an instant for a MySQL `TIMESTAMP` is spelled as its UTC wall time — an
 * ISO one is refused there, and a Date read back (an undo) would be written in
 * this process's zone (`bindWriteValue`). A day with a time behind it is
 * stored as its day, on every engine (`dayWriteValue`), and a number sent for a
 * text as its digits (`textWriteValue`).
 */
function storable(table: ResolvedTable, values: CheckedRow, dialect: Dialect): CheckedRow {
  let out: Row | null = null;
  for (const [name, value] of Object.entries(values)) {
    if (typeof value === 'string' && value.length > 10) {
      const day = dayWriteValue(table.columns.get(name), value);
      if (day !== value) {
        out ??= { ...values };
        out[name] = day;
        continue;
      }
    }
    if (dialect === 'mysql' && value !== null && value !== undefined) {
      const column = table.columns.get(name);
      const bound = column?.logicalType === 'timestamptz' ? bindWriteValue(column, value, dialect) : value;
      if (bound !== value) {
        out ??= { ...values };
        out[name] = bound;
        continue;
      }
    }
    const text = textWriteValue(table.columns.get(name), value);
    if (text !== value) {
      out ??= { ...values };
      out[name] = text;
      continue;
    }
    if (typeof value === 'boolean' && dialect === 'sqlite') {
      out ??= { ...values };
      out[name] = bindValue(dialect, value);
      continue;
    }
    if (typeof value !== 'object' || value === null || value instanceof Date || value instanceof Uint8Array) continue;
    // SQLite keeps JSON in a TEXT column, so it is not typed json there.
    if (table.columns.get(name)?.logicalType !== 'json' && dialect !== 'sqlite') continue;
    out ??= { ...values };
    out[name] = JSON.stringify(value);
  }
  return (out ?? values) as CheckedRow;
}

/** Values as their columns store them (see {@link storable}), for a statement of Adminium's own outside a write: an update filling the columns it added. */
export function storableValues(table: ResolvedTable, values: Row, dialect: Dialect): Row {
  return storable(table, values as CheckedRow, dialect);
}

export async function insertRow(
  db: Db,
  dialect: Dialect,
  table: ResolvedTable,
  checked: CheckedRow,
): Promise<Row> {
  const inside = inTransaction(db);
  if ((await watchedColumns(db, table, inside)) !== null) {
    // What an issued row's document is made of is kept by the same save (`connections/before-commit.ts`).
    if (!inside) return db.transaction().execute((tx) => insertRow(tx, dialect, table, checked));
    const made = await insertJudged(db, dialect, table, checked);
    if (table.primaryKey.every((column) => made[column] !== null && made[column] !== undefined)) {
      await noteWritten(db, { table, pk: Object.fromEntries(table.primaryKey.map((column) => [column, made[column]])), was: null, by: guardOf(checked)?.by });
    }
    return made;
  }
  return insertJudged(db, dialect, table, checked);
}

function insertJudged(db: Db, dialect: Dialect, table: ResolvedTable, checked: CheckedRow): Promise<Row> {
  // A row tied to a document's states is judged here, holding its parent;
  // a number without gaps is taken here too, inside the INSERT's own
  // transaction, whoever opened it; and a fingerprint is sealed over the row
  // as stored.
  return guardedInsert(db, dialect, table, checked, async (tx) => {
    const row = await insertNumbered(tx, dialect, table, checked, (within, numbered) => insertOne(within, dialect, table, numbered as CheckedRow));
    const plan = sealsOf(checked);
    if (plan !== undefined && table.primaryKey.every((column) => row[column] !== null && row[column] !== undefined)) {
      await sealRows(tx, table, Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])), plan, writeSeals);
      return (await fetchByPk(tx, table, Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])))) ?? row;
    }
    return row;
  }, clearColumns);
}

/**
 * Empty columns of one row — a parent's `clearOnCreate` when a child of it is
 * created (a recorded payment clears the client's "I've paid"). Adminium's own
 * write, beside the statement the writer asked for, in its transaction.
 */
const clearColumns: ClearColumns = async (db, table, keyColumn, key, columns) => {
  await db
    .updateTable(table)
    .set(Object.fromEntries(columns.map((column) => [column, null])) as never)
    .where((eb) => eb(db.dynamic.ref(keyColumn), '=', key))
    .execute();
};

/** Write a row's fingerprints (`crud/seal.ts` works them out), beside the statement that sealed it. */
export const writeSeals: WriteSeals = async (db, table, key, set) => {
  let update = db.updateTable(table.id).set(set as never);
  for (const [column, value] of Object.entries(key)) update = update.where((eb) => eb(db.dynamic.ref(column), '=', value));
  await update.execute();
};

async function insertOne(db: Db, dialect: Dialect, table: ResolvedTable, checked: CheckedRow): Promise<Row> {
  const values = storable(table, checked, dialect);
  if (dialect !== 'mysql') {
    // A row of nothing but defaults (its only sent values were totals, which a
    // settle writes): Postgres and SQLite refuse `() values ()`.
    const insert = db.insertInto(table.id);
    return (await (Object.keys(values).length === 0 ? insert.defaultValues() : insert.values(values as never))
      .returningAll()
      .executeTakeFirstOrThrow()) as Row;
  }
  const result = await db
    .insertInto(table.id)
    .values(values as never)
    .executeTakeFirstOrThrow();
  const pk: Row = {};
  const missing: string[] = [];
  for (const name of table.primaryKey) {
    const provided = values[name];
    if (provided === undefined || provided === null) missing.push(name);
    else pk[name] = provided;
  }
  if (missing.length > 0) {
    // kysely's mysql driver leaves insertId undefined when the packet
    // reports 0 (i.e. no auto-increment column took part in this insert).
    const insertId = result.insertId;
    if (missing.length > 1 || insertId === undefined || insertId <= 0n) {
      return { ...values };
    }
    // Bind as a plain number while it is exactly representable (the driver
    // returns bigint); past 2^53 fall back to the decimal string — mysql
    // still resolves the PK lookup over an implicit conversion.
    pk[missing[0] as string] =
      insertId <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(insertId) : insertId.toString();
  }
  return (await fetchByPk(db, table, pk)) ?? { ...values };
}

/** INSERT several rows in one statement, returning nothing (the CSV import's chunk). */
export async function insertRows(db: Db, dialect: Dialect, table: ResolvedTable, rows: readonly CheckedRow[]): Promise<void> {
  // Rows that take a number without gaps take it one at a time, each right
  // before its own INSERT; so do rows judged by a document's states, or sealed.
  // …and rows whose table is watched, told of one by one.
  if (rows.some((row) => claimsNumbers(row) || (guardOf(row) !== undefined && tiedToStates(table)) || sealsOf(row) !== undefined) || (await watchedColumns(db, table, inTransaction(db))) !== null) {
    for (const row of rows) await insertRow(db, dialect, table, row);
    return;
  }
  await db
    .insertInto(table.id)
    .values(rows.map((row) => storable(table, row, dialect)) as never)
    .execute();
}

/**
 * {@link insertRows}, answering the rows' keys in no order: each row's key
 * columns, and nothing else of it. Empty where the database made keys it does
 * not tell (MySQL, a key it does not count).
 */
export async function insertRowsForKeys(db: Db, dialect: Dialect, table: ResolvedTable, rows: readonly CheckedRow[]): Promise<Row[]> {
  const keyOf = (row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
  const lacks = (row: Row): boolean => table.primaryKey.some((column) => row[column] === undefined || row[column] === null);
  if (rows.length === 0) return [];
  if (table.primaryKey.length === 0 || (dialect === 'mysql' && !rows.some(lacks))) {
    await insertRows(db, dialect, table, rows);
    return table.primaryKey.length === 0 ? [] : rows.map(keyOf);
  }
  const alone = rows.some((row) => claimsNumbers(row) || (guardOf(row) !== undefined && tiedToStates(table)) || sealsOf(row) !== undefined) || (await watchedColumns(db, table, inTransaction(db))) !== null;
  // MySQL counts the rows of one statement on from the first, when it counts them all.
  if (alone || (dialect === 'mysql' && (table.primaryKey.length > 1 || !rows.every(lacks)))) {
    const out: Row[] = [];
    for (const row of rows) out.push(keyOf(await insertRow(db, dialect, table, row)));
    return out;
  }
  const insert = db.insertInto(table.id).values(rows.map((row) => storable(table, row, dialect)) as never);
  if (dialect !== 'mysql') return (await insert.returning(table.primaryKey.map((column) => db.dynamic.ref(column)) as never).execute()) as Row[];
  const { insertId } = await insert.executeTakeFirstOrThrow();
  if (insertId === undefined || insertId <= 0n) return [];
  const step = (await sql<{ step: unknown }>`select @@session.auto_increment_increment as step`.execute(db)).rows[0]?.step;
  return rows.map((_row, n) => ({ [table.primaryKey[0]!]: String(insertId + BigInt(n) * BigInt(String(step ?? 1))) }));
}

/**
 * The conditions a column required by another was judged on
 * (`RequiredGuard`), in an UPDATE's WHERE: the column still holds an answer,
 * or the other column still holds none of the values. A value the rule lists
 * as `true` is `1` to a column that keeps a boolean as a number.
 */
function requiredWhere(query: AnyUpdate, table: ResolvedTable, dialect: Dialect, guards: readonly RequiredGuard[]): AnyUpdate {
  let out = query;
  for (const guard of guards) {
    if (guard.kind === 'filled') {
      out = out.where((eb) => eb(eb.ref(guard.column as never), 'is not', null));
      if (guard.text) out = out.where((eb) => eb(eb.fn('trim', [eb.ref(guard.column as never)]), '<>', ''));
      continue;
    }
    const numeric = table.columns.get(guard.other)?.logicalType !== 'boolean';
    const listed = guard.values.map((value) => (typeof value === 'boolean' && (numeric || dialect === 'sqlite') ? (value ? 1 : 0) : value));
    out = out.where((eb) => eb.or([eb(eb.ref(guard.other as never), 'is', null), eb(eb.ref(guard.other as never), 'not in', listed as never[])]));
  }
  return out;
}

/**
 * A value as the write carries it for its column, from the moment it is
 * filled to the statement: a zoned time bound for a zone-less `timestamp` is
 * this server's wall clock; a zone-less time bound for a column that keeps a
 * zone is the instant it names on this server's clock (`zonedWriteValue`),
 * so the database's session zone never decides it and a formula counting
 * hours reads the moment that is stored; a day with a time behind it is its
 * day (`dayWriteValue`); and a yes or a no — in a boolean
 * column, or on SQLite in a number one a `requiredWhen` reads as one (SQLite
 * keeps an app's boolean as a number) — is `true` or `false`, stored as that
 * answer on every engine and compared as it by every rule. A number column
 * on Postgres or MySQL keeps its numbers, whatever a rule lists: `true` is
 * no integer there.
 */
function spelledForColumn(rules: TableRules | null, column: ResolvedColumn, value: unknown, dialect: Dialect, venueLocal = false): unknown {
  if (typeof value === 'string' && column.logicalType === 'timestamp') return normalizeWriteValue(column, value);
  if (column.logicalType === 'timestamptz') return venueLocal ? value : zonedWriteValue(column, value);
  if (column.logicalType === 'date') return dayWriteValue(column, value);
  const yesNo =
    column.logicalType === 'boolean' ||
    (dialect === 'sqlite' && (rules?.checks ?? []).some((check) => check.requiredWhen?.column === column.name && check.requiredWhen.in.some((listed) => typeof listed === 'boolean')));
  if (!yesNo || typeof value === 'boolean') return value;
  return booleanOf(value) ?? value;
}

/** The refusal a guarded update gets when the row it was judged on changed under it. */
function requiredRefusal(guards: readonly RequiredGuard[]): ValidationFailedError {
  return new ValidationFailedError('Some values were refused.', { fields: Object.fromEntries(guards.map((guard) => [guard.column, { code: 'required' }])) });
}

/**
 * UPDATE the rows whose columns equal `match` (a primary key, or the CSV
 * import's match column), optionally narrowed further. Returns the count.
 */
export async function updateRows(
  db: Db,
  // The dialect decides how a value binds: better-sqlite3 refuses a boolean, so
  // an UPDATE that sets one (a ticket put on hold) was a 500 on SQLite.
  dialect: Dialect,
  table: ResolvedTable,
  values: CheckedRow,
  match: Row,
  refine?: (query: AnyUpdate) => AnyUpdate,
): Promise<number> {
  const inside = inTransaction(db);
  const watched = await watchedColumns(db, table, inside);
  if (watched === null || !watched.some((column) => Object.prototype.hasOwnProperty.call(values, column))) return updateJudged(db, dialect, table, values, match, refine);
  // What an issued row's document is made of is kept by the same save (`connections/before-commit.ts`).
  if (!inside) return db.transaction().execute((tx) => updateRows(tx, dialect, table, values, match, refine));
  const stood = await rowsMatching(db, table, match, watched);
  const count = await updateJudged(db, dialect, table, values, match, refine);
  if (count > 0) for (const row of stood) await noteWritten(db, { ...row, by: guardOf(values)?.by });
  return count;
}

/** The rows a match names, by key, with some columns as they stand. */
async function rowsMatching(db: Db, table: ResolvedTable, match: Row, columns: readonly string[]): Promise<ToldRow[]> {
  if (table.primaryKey.length === 0) return [];
  let query = db.selectFrom(table.id).select([...new Set([...table.primaryKey, ...columns])].map((column) => db.dynamic.ref(column)) as never);
  for (const [column, value] of Object.entries(match)) query = query.where((eb) => eb(db.dynamic.ref(column), '=', value));
  return ((await query.execute()) as Row[]).map((row) => ({ table, pk: Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])), was: row }));
}

async function updateJudged(db: Db, dialect: Dialect, table: ResolvedTable, values: CheckedRow, match: Row, refine?: (query: AnyUpdate) => AnyUpdate): Promise<number> {
  const statement = async (tx: Db, set: Record<string, unknown>, asRead: Row = {}) => {
    let query = tx.updateTable(table.id).set(set as never) as unknown as AnyUpdate;
    for (const [column, value] of Object.entries(match)) {
      query = query.where((eb) => eb(tx.dynamic.ref(column), '=', value));
    }
    if (narrowed !== undefined) query = narrowed(query);
    query = holding(query, asRead);
    const result = await query.executeTakeFirst();
    return Number(result.numUpdatedRows);
  };
  /** Whether the row is still there for the caller, whatever it holds now. */
  const present = async (tx: Db): Promise<boolean> => {
    let query = tx.updateTable(table.id).set(same as never) as unknown as AnyUpdate;
    for (const [column, value] of Object.entries(match)) query = query.where((eb) => eb(tx.dynamic.ref(column), '=', value));
    if (refine !== undefined) query = refine(query);
    return Number((await query.executeTakeFirst()).numUpdatedRows) > 0;
  };
  // Every column the writer sent was Adminium's to decide (a total, a formula
  // sent back by a whole-row form): the key set to itself still answers
  // whether the row is there, through the same WHERE.
  const same = { [table.primaryKey[0]!]: sql.ref(table.primaryKey[0]!) };
  const set = Object.keys(values).length > 0 ? storable(table, values, dialect) : same;
  const plan = sealsOf(values);
  const besides = inSaveOf(values);
  const expected = expectOf(values);
  // What a column required by another was judged on must still hold, in the same WHERE.
  const required = requiredGuardsOf(values);
  const stillRequired = required === undefined ? undefined : (query: AnyUpdate): AnyUpdate => requiredWhere(query, table, dialect, required);
  const holding = (query: AnyUpdate, stood: Row): AnyUpdate => {
    let out = query;
    for (const [column, value] of Object.entries(stood)) {
      const resolved = table.columns.get(column);
      // A moment read back as a Date: on MySQL, spelled as the column holds it.
      // …and a yes or no as the engine binds one (SQLite takes no boolean: a `seen` tick box answered 500 there).
      const bound = resolved?.logicalType === 'timestamptz' ? bindWriteValue(resolved, value, dialect) : bindValue(dialect, value);
      out = out.where((eb) => (bound === null || bound === undefined ? eb(eb.ref(column as never), 'is', null) : eb(eb.ref(column as never), '=', bound as never)));
    }
    return out;
  };
  // What a before hook judged the write on must still hold, in the statement's own WHERE.
  const narrowed =
    expected === undefined && stillRequired === undefined
      ? refine
      : (query: AnyUpdate): AnyUpdate => {
          const out = holding(refine === undefined ? query : refine(query), expected ?? {});
          return stillRequired === undefined ? out : stillRequired(out);
        };
  /** Whether the row, as it is now, still answers what the required rule judged it on. */
  const answers = async (tx: Db): Promise<boolean> => {
    let query = tx.updateTable(table.id).set(same as never) as unknown as AnyUpdate;
    for (const [column, value] of Object.entries(match)) query = query.where((eb) => eb(tx.dynamic.ref(column), '=', value));
    if (refine !== undefined) query = refine(query);
    return Number((await stillRequired!(query).executeTakeFirst()).numUpdatedRows) > 0;
  };
  // A row of a document's states is judged holding it; `visible` asks the
  // caller's own scope whether the row is theirs to hear about, by the same
  // statement setting nothing.
  const guarded = (within: Db): Promise<number> => guardedUpdate(
    within,
    dialect,
    table,
    values,
    match,
    async (tx) => {
      const raised = await raisedRevision(tx, table, values, match, set);
      let count = await statement(tx, raised, besides?.asRead);
      let run = besides?.run ?? null;
      // Not as it was judged: held, read again, and judged by what it holds now.
      if (count === 0 && besides !== undefined) {
        const again = async (held: Db): Promise<number> => {
          const stood = await heldFor(held, dialect, table, match);
          if (stood === undefined) return 0;
          run = besides.anew(stood)?.run ?? null;
          const made = await statement(held, raised);
          if (made > 0 && run !== null) await run(held, values);
          return made;
        };
        count = inTransaction(tx) ? await again(tx) : await tx.transaction().execute(again);
        run = null;
      }
      // Another writer changed the row since it was judged: refused as the check would refuse it now.
      if (count === 0 && required !== undefined && (await present(tx)) && !(await answers(tx))) throw requiredRefusal(required);
      if (count === 0 && expected !== undefined && (await present(tx))) throw rowMoved(expected, values);
      if (count > 0 && plan !== undefined) await sealRows(tx, table, match, plan, writeSeals);
      if (count > 0 && run !== null) await run(tx, values);
      return count;
    },
    refine === undefined ? undefined : present,
  );
  // What is done besides is done before the row is kept, or not at all.
  return besides === undefined || besides.run === null || inTransaction(db) ? guarded(db) : db.transaction().execute(guarded);
}

/** The row a match names, held until the transaction ends. */
async function heldFor(db: Db, dialect: Dialect, table: ResolvedTable, match: Row): Promise<Row | undefined> {
  let query = db.selectFrom(table.id).selectAll();
  for (const [column, value] of Object.entries(match)) query = query.where((eb) => eb(db.dynamic.ref(column), '=', value));
  if (dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
  return (await query.executeTakeFirst()) as Row | undefined;
}

/**
 * DELETE the rows whose columns equal `match`, optionally narrowed further
 * (the public API's scope, in the statement's own WHERE). Returns the count.
 */
export async function deleteRows(
  db: Db,
  table: ResolvedTable,
  match: Row,
  refine?: (query: AnyDelete) => AnyDelete,
  /**
   * A write that is a person's (or a rule's, or a guest's) — judged by the
   * table's states: the row prepared for it by the write service carries the
   * guard. Absent, the row is deleted as it is (an undo of a create, the
   * sample data's own rows going).
   */
  judged?: { dialect: Dialect; prepared: Row } | undefined,
  /**
   * The outbox links that let go of this table's rows (`outbox/release.ts`):
   * emptied in the same transaction, just before the row goes, and put back
   * when the statement then removes nothing. Only for a row named by its one key.
   */
  released?: readonly ReleasedLink[] | undefined,
  /** Told of the messages that lost their link with the row. */
  freed?: ((messages: readonly Released[]) => void) | undefined,
  /** Told the row as the statement removed it. Postgres alone can say (`RETURNING`); elsewhere it is never called. */
  went?: ((row: Row) => void) | undefined,
): Promise<number> {
  const key = table.primaryKey.length === 1 ? table.primaryKey[0] : undefined;
  const named = key === undefined || Object.keys(match).length !== 1 ? undefined : match[key];
  const links = released === undefined || named === undefined || named === null ? [] : released;
  const lets = links.length > 0;
  const run = async (tx: Db) => {
    const loosed = lets ? await releaseLinks(tx, links, named) : [];
    let query = tx.deleteFrom(table.id) as unknown as AnyDelete;
    for (const [column, value] of Object.entries(match)) {
      query = query.where((eb) => eb(tx.dynamic.ref(column), '=', value));
    }
    if (refine !== undefined) query = refine(query);
    let count: number;
    if (went !== undefined && judged?.dialect === 'postgres') {
      const rows = await (query as unknown as { returningAll: () => { execute: () => Promise<Row[]> } }).returningAll().execute();
      for (const row of rows) went(row);
      count = rows.length;
    } else {
      count = Number((await query.executeTakeFirst()).numDeletedRows);
    }
    // The row did not go (out of the caller's reach, or gone already): its messages are as they were.
    if (count === 0 && loosed.length > 0) await restoreLinks(tx, loosed);
    if (count > 0 && loosed.length > 0) freed?.(loosed);
    return count;
  };
  // The links and the row go together, or neither does.
  const whole = (tx: Db) => (lets && !inTransaction(tx) ? tx.transaction().execute((inner) => run(inner as unknown as Db)) : run(tx));
  if (judged === undefined) return whole(db);
  return guardedDelete(db, judged.dialect, table, match, guardOf(judged.prepared), whole);
}

/**
 * The connection's currency, read only when a `currency` scale needs it and
 * the row names none of its own.
 */
export type CurrencyOf = () => Promise<string | null>;

export const NO_CURRENCY: CurrencyOf = () => Promise.resolve(null);

/** The parent row a settle works on: its table, key and own currency column. */
interface SettledRow {
  table: string;
  keyColumn: string;
  currencyColumn?: string | undefined;
}

/**
 * The places each scale means for one stored row. A `currency` scale reads
 * the row's own currency column, so a document keeps the places of the
 * currency it was written in, whatever the connection says later. Null when
 * there is no such row: nothing of it to round, and never a reason to round by
 * the connection's currency instead.
 */
async function placesOf(db: Db, dialect: Dialect, row: SettledRow, key: unknown, scales: readonly Scale[], currency: CurrencyOf): Promise<((scale: Scale) => number) | null> {
  if (!scales.includes('currency')) return (scale) => (typeof scale === 'number' ? scale : 2);
  let own: unknown = null;
  if (row.currencyColumn !== undefined) {
    let query = db
      .selectFrom(row.table)
      .select(sql<unknown>`${sql.ref(row.currencyColumn)}`.as('currency'))
      .where((eb) => eb(db.dynamic.ref(row.keyColumn), '=', key));
    // MySQL's plain read shows the row as it was when the transaction began, or none at all: held, it is read as it is now.
    if (dialect === 'mysql') query = query.forUpdate();
    const found = (await query.executeTakeFirst()) as { currency?: unknown } | undefined;
    if (found === undefined) return null;
    own = found.currency;
  }
  const connection = typeof own === 'string' && own.trim() !== '' ? null : await currency();
  return (scale) => placesFor(scale, { currency: own }, 'currency', connection);
}

/**
 * Set a parent's total to what its child rows add up to now — `column.rollup`,
 * kept in step with every write to a child. Rounded in SQL to the total's own
 * places, since SQLite adds money up as a float. A child whose `unlessSet`
 * column holds a value (a voided line) adds nothing, nor one that fails the
 * rollup's `where` (a voided payment).
 */
async function rollupStatement(
  db: Db,
  dialect: Dialect,
  rollup: RollupInto,
  parentKey: unknown,
  places: number,
  read: 'locking' | 'plain' = 'locking',
  overlay?: RowsAsTheyWouldStand,
): Promise<void> {
  if (overlay !== undefined) {
    await rollupOverlaid(db, rollup, parentKey, places, overlay);
    return;
  }
  const conditions = [
    sql`${sql.ref(rollup.via)} = ${parentKey}`,
    ...(rollup.unlessSet === undefined ? [] : [sql`${sql.ref(rollup.unlessSet)} is null`]),
    ...(rollup.where === undefined ? [] : [sql`${sql.ref(rollup.where.column)} = ${bindValue(dialect, rollup.where.eq)}`]),
    ...(rollup.within === undefined ? [] : withinConditions(rollup, rollup.within, parentKey)),
  ];
  const where = sql.join(conditions, sql` and `);
  if (rollup.latest !== undefined) {
    await latestStatement(db, dialect, rollup, rollup.latest, parentKey, where, read);
    return;
  }
  if (rollup.percentBy !== undefined) {
    // Each rate's sum by the database, exactly; its share, and the rounding, here (`rollupValue`).
    const rows = await sumsByPercent(db, dialect, { ...rollup, percentBy: rollup.percentBy }, where, read);
    await db
      .updateTable(rollup.parent)
      .set({ [rollup.column]: rollupValue(rows, { sum: rollup.sum, percentBy: rollup.percentBy }, places) } as never)
      .where((eb) => eb(db.dynamic.ref(rollup.parentKey), '=', parentKey))
      .execute();
    return;
  }
  /*
   * SQLite adds decimals as floats: a line of 1.500 × 0.33 is a hair under
   * 0.495 there and rounds to 0.49, where Postgres and MySQL, adding exact
   * decimals, round to 0.50. So SQLite reads the rows and adds them up
   * exactly here (it has one writer: the read needs no lock); a count is
   * exact everywhere and stays in SQL.
   */
  if (dialect === 'sqlite' && rollup.count !== true) {
    const columns = [rollup.sum, ...(rollup.times === undefined ? [] : [rollup.times])];
    const rows = (await sql<Row>`select ${sql.join(columns.map((column) => sql.ref(column)))} from ${sql.table(rollup.child)} where ${where}`.execute(db)).rows;
    await db
      .updateTable(rollup.parent)
      .set({ [rollup.column]: rollupValue(rows, { sum: rollup.sum, times: rollup.times }, places) } as never)
      .where((eb) => eb(db.dynamic.ref(rollup.parentKey), '=', parentKey))
      .execute();
    return;
  }
  const amount = rollup.times === undefined ? sql`${sql.ref(rollup.sum)}` : sql`${sql.ref(rollup.sum)} * ${sql.ref(rollup.times)}`;
  // A count of rows is a whole number: nothing to round.
  const rounded = rollup.count === true ? sql`count(*)` : roundedSql(dialect, sql`coalesce(sum(${amount}), 0)`, places);
  const added = sql`(select ${rounded} from ${sql.table(rollup.child)} where ${where})`;
  /*
   * MySQL reads the rows an UPDATE's subquery adds up with shared locks, gap
   * included — up to the end of the index for the newest parent. Taken BEFORE
   * a writer's own INSERT (the catch-up below), two writers on two documents
   * each hold the gap the other must insert into: a deadlock, proved with
   * concurrent documents. So the catch-up adds up with a plain read (the
   * parent is already held, so no writer of its rows is in flight) and writes
   * the figure; the settle after the INSERT keeps the locking read.
   */
  const value = read === 'plain' && dialect === 'mysql' ? ((await sql<{ value: unknown }>`select ${added} as value`.execute(db)).rows[0]?.value ?? 0) : added;
  await db
    .updateTable(rollup.parent)
    .set({ [rollup.column]: value } as never)
    .where((eb) => eb(db.dynamic.ref(rollup.parentKey), '=', parentKey))
    .execute();
}

/**
 * A child row's date within the parent's own range (`rollup.within`): the
 * parent's two bounds read in the statement itself, through a derived table
 * (MySQL reads no table it is updating in a subquery of its own), so a bound
 * is compared as the database keeps it on every engine. An empty bound, or an
 * empty date, compares to nothing: the row is not counted.
 */
function withinConditions(rollup: RollupInto, within: NonNullable<RollupInto['within']>, parentKey: unknown) {
  const bound = (column: string) => sql`(select ${sql.ref('adm_bounds.adm_b')} from (select ${sql.ref(column)} as adm_b from ${sql.table(rollup.parent)} where ${sql.ref(rollup.parentKey)} = ${parentKey}) adm_bounds)`;
  return [sql`${sql.ref(within.column)} >= ${bound(within.from)}`, sql`${sql.ref(within.column)} <= ${bound(within.to)}`];
}

/**
 * Set a parent's column to the newest child row's value — `rollup.latest`:
 * `of` from the row whose `by` is greatest among the rows the rule keeps, and
 * with `row` that row's key beside it; both empty while no row qualifies. A
 * row whose `by` is empty is no candidate (a quote not sent yet), and of two
 * rows with the same `by` the greater key wins, so the answer is one row on
 * every engine. Read in the UPDATE itself, as a total is, so it sees what a
 * sum would; MySQL's catch-up reads plainly first (see `rollupStatement`).
 */
async function latestStatement(
  db: Db,
  dialect: Dialect,
  rollup: RollupInto,
  latest: NonNullable<RollupInto['latest']>,
  parentKey: unknown,
  where: ReturnType<typeof sql>,
  read: 'locking' | 'plain',
): Promise<void> {
  const order = latest.key === '' ? sql`${sql.ref(latest.by)} desc` : sql`${sql.ref(latest.by)} desc, ${sql.ref(latest.key)} desc`;
  const newest = (column: string) => sql`(select ${sql.ref(column)} from ${sql.table(rollup.child)} where ${where} and ${sql.ref(latest.by)} is not null order by ${order} limit 1)`;
  const takes = [{ into: rollup.column, from: latest.of }, ...(latest.row === undefined || latest.key === '' ? [] : [{ into: latest.row, from: latest.key }])];
  const set: Record<string, unknown> = {};
  for (const take of takes) {
    set[take.into] = read === 'plain' && dialect === 'mysql' ? ((await sql<{ value: unknown }>`select ${newest(take.from)} as value`.execute(db)).rows[0]?.value ?? null) : newest(take.from);
  }
  await db
    .updateTable(rollup.parent)
    .set(set as never)
    .where((eb) => eb(db.dynamic.ref(rollup.parentKey), '=', parentKey))
    .execute();
}

/** Where a value falls among others of its kind: a moment or a day as its time, a number as itself. */
function latestRank(value: unknown): number | string {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  const text = String(value);
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  // SQLite keeps a moment as text, with a space or a T, with or without a zone: read as UTC unless it names one.
  // Postgres writes a zone as `+00`; a zone of hours alone is given its minutes.
  const day = /^\d{4}-\d\d-\d\d$/.test(text);
  const iso = day ? `${text}T00:00:00` : text.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00');
  const moment = Date.parse(!day && /[zZ]$|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  return Number.isNaN(moment) ? text : moment;
}

/** The newest of `rows` by `by`, an empty `by` left out, the greater key breaking a tie; undefined when none is left. */
export function latestOf(rows: readonly Row[], latest: { by: string; key: string }): Row | undefined {
  let best: Row | undefined;
  const beats = (a: unknown, b: unknown): number => {
    const x = latestRank(a);
    const y = latestRank(b);
    return typeof x === 'number' && typeof y === 'number' ? x - y : String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0;
  };
  for (const row of rows) {
    const at = row[latest.by];
    if (at === null || at === undefined) continue;
    if (best === undefined) {
      best = row;
      continue;
    }
    const order = beats(at, best[latest.by]);
    if (order > 0 || (order === 0 && latest.key !== '' && beats(row[latest.key], best[latest.key]) > 0)) best = row;
  }
  return best;
}

/**
 * Child rows as a change would leave them, by their key: what a quote of a
 * change that child rows follow adds up in place of the rows it never wrote.
 */
interface RowsAsTheyWouldStand {
  key: readonly string[];
  rows: readonly Row[];
}

/**
 * A parent's total added up, in JavaScript and without a lock, from its child
 * rows as stored with some of them as a change would leave them — the same
 * rows the statement adds up (`unlessSet` empty, `where` held), exactly.
 */
async function rollupOverlaid(db: Db, rollup: RollupInto, parentKey: unknown, places: number, overlay: RowsAsTheyWouldStand): Promise<void> {
  const columns = [
    ...new Set([
      ...overlay.key,
      ...(rollup.count === true || rollup.latest !== undefined ? [] : [rollup.sum]),
      ...(rollup.latest === undefined ? [] : [rollup.latest.of, rollup.latest.by, ...(rollup.latest.key === '' ? [] : [rollup.latest.key])]),
      ...(rollup.times === undefined ? [] : [rollup.times]),
      ...(rollup.percentBy === undefined ? [] : [rollup.percentBy]),
      ...(rollup.unlessSet === undefined ? [] : [rollup.unlessSet]),
      ...(rollup.where === undefined ? [] : [rollup.where.column]),
      ...(rollup.within === undefined ? [] : [rollup.within.column]),
    ]),
  ];
  const idOf = (row: Row) => JSON.stringify(overlay.key.map((column) => String(row[column] ?? '')));
  // The parent's own range, as stored, for a total between two of its dates.
  const bounds =
    rollup.within === undefined
      ? null
      : (((await sql<Row>`select ${sql.ref(rollup.within.from)} as adm_from, ${sql.ref(rollup.within.to)} as adm_to from ${sql.table(rollup.parent)} where ${sql.ref(rollup.parentKey)} = ${parentKey}`.execute(db)).rows[0] as Row | undefined) ?? { adm_from: null, adm_to: null });
  const standing = new Map(overlay.rows.map((row) => [idOf(row), row]));
  const stored = (await sql<Row>`select ${sql.join(columns.map((column) => sql.ref(column)))} from ${sql.table(rollup.child)} where ${sql.ref(rollup.via)} = ${parentKey}`.execute(db)).rows;
  const rows = stored
    .map((row) => standing.get(idOf(row)) ?? row)
    .filter((row) => rollup.unlessSet === undefined || row[rollup.unlessSet] === null || row[rollup.unlessSet] === undefined)
    .filter((row) => rollup.where === undefined || sameValue(row[rollup.where.column], rollup.where.eq))
    .filter((row) => bounds === null || inRange(row[rollup.within!.column], bounds));
  if (rollup.latest !== undefined) {
    const newest = latestOf(rows, rollup.latest);
    await db
      .updateTable(rollup.parent)
      .set({ [rollup.column]: newest?.[rollup.latest.of] ?? null, ...(rollup.latest.row === undefined || rollup.latest.key === '' ? {} : { [rollup.latest.row]: newest?.[rollup.latest.key] ?? null }) } as never)
      .where((eb) => eb(db.dynamic.ref(rollup.parentKey), '=', parentKey))
      .execute();
    return;
  }
  await db
    .updateTable(rollup.parent)
    .set({ [rollup.column]: rollupValue(rows, { sum: rollup.sum, times: rollup.times, count: rollup.count, percentBy: rollup.percentBy }, places) } as never)
    .where((eb) => eb(db.dynamic.ref(rollup.parentKey), '=', parentKey))
    .execute();
}

/** Whether a change writes a bound of one of the row's own totals between two dates (`rollup.within`). */
function rangedTotalsMoved(rules: TableRules | null, values: Row): boolean {
  return (rules?.ownRollups ?? []).some((rollup) => rollup.within !== undefined && (Object.prototype.hasOwnProperty.call(values, rollup.within.from) || Object.prototype.hasOwnProperty.call(values, rollup.within.to)));
}

/** Whether a stored date (or moment) falls between a parent's two bounds, both counted; an empty one is never within. */
function inRange(value: unknown, bounds: Row): boolean {
  const at = (one: unknown): number | null => {
    if (one === null || one === undefined || one === '') return null;
    if (one instanceof Date) return one.getTime();
    const text = String(one);
    const parsed = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00Z` : text.replace(' ', 'T'));
    return Number.isNaN(parsed) ? null : parsed;
  };
  const [value_, from, to] = [at(value), at(bounds['adm_from']), at(bounds['adm_to'])];
  return value_ !== null && from !== null && to !== null && value_ >= from && value_ <= to;
}

/**
 * The parent's formulas that read a total just settled, worked out again from
 * the row as it is now stored — read holding it, which on MySQL is also what
 * reads past the transaction's snapshot to the latest row. Held as the climb
 * and the states guard hold a parent (FOR NO KEY UPDATE on Postgres: see
 * `rowsByKey`), so no row is held two ways in one write: a FOR UPDATE taken
 * over it would wait for a writer that went in between with a row pointing
 * at it, which may be waiting for this one.
 */
async function formulaStatement(
  db: Db,
  dialect: Dialect,
  row: SettledRow,
  formulas: RollupInto['formulas'],
  key: unknown,
  currency: CurrencyOf,
): Promise<void> {
  if (formulas.length === 0) return;
  let query = db
    .selectFrom(row.table)
    .selectAll()
    .where((eb) => eb(db.dynamic.ref(row.keyColumn), '=', key));
  if (dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
  const stored = (await query.executeTakeFirst()) as Row | undefined;
  if (stored === undefined) return;
  const own = row.currencyColumn === undefined ? null : stored[row.currencyColumn];
  const needsConnection = formulas.some((formula) => formula.scale === 'currency') && !(typeof own === 'string' && own.trim() !== '');
  const worked = evaluateAll(formulas, stored, row.currencyColumn, needsConnection ? await currency() : null);
  await db
    .updateTable(row.table)
    .set(worked as never)
    .where((eb) => eb(db.dynamic.ref(row.keyColumn), '=', key))
    .execute();
}

/**
 * SETTLE one parent row, in the one order that is right: the totals over its
 * child rows, then the formulas that read them (`tax` over `subtotal`,
 * `total` over both), then the bands a total (or a formula over one) is
 * placed in — an order's delivery band by its weight — with what is copied
 * through them and the formulas over that, then its balances — each a
 * statement of its own, so each reads what the one before it wrote, on every
 * engine. `rollups` are the totals to add up again (one parent's);
 * `balances` the balances to work out again afterwards.
 */
export async function settleParent(
  db: Db,
  dialect: Dialect,
  rollups: readonly RollupInto[],
  parentKey: unknown,
  balances: readonly TableBalance[],
  currency: CurrencyOf = NO_CURRENCY,
  read: 'locking' | 'plain' = 'locking',
  /** A quote's child rows as its change would leave them (none of them written). */
  overlay?: RowsAsTheyWouldStand,
): Promise<void> {
  const first = rollups[0];
  if (first === undefined) return;
  const row: SettledRow = { table: first.parent, keyColumn: first.parentKey, currencyColumn: first.currencyColumn };
  const derived = new Set(rollups.flatMap((rollup) => rollup.derived));
  const formulas = first.formulas.filter((formula) => derived.has(formula.column));
  const places = await placesOf(db, dialect, row, parentKey, [...rollups.map((r) => r.scale), ...balances.map((b) => b.scale)], currency);
  if (places === null) return;
  for (const rollup of rollups) await rollupStatement(db, dialect, rollup, parentKey, places(rollup.scale), read, overlay);
  await formulaStatement(db, dialect, row, formulas, parentKey, currency);
  const bands = [...new Set(rollups.flatMap((rollup) => rollup.bands ?? []))];
  const moved = await settleBands(db, dialect, row.table, row.keyColumn, bands, parentKey);
  if (moved.length > 0) {
    // What a band copied in moves the formulas over it (a delivery price into the total); never the band's own number.
    const again = touchedFormulas(first.formulas, moved).filter((formula) => !bands.some((band) => band.value === formula.column));
    await formulaStatement(db, dialect, row, again, parentKey, currency);
  }
  await balanceStatement(db, dialect, row.table, row.keyColumn, balances, parentKey, places);
  // What reads a balance (an invoice open while its balance is not 0) is worked out again from the balance just written.
  await formulaStatement(db, dialect, row, overBalances(first.formulas, balances), parentKey, currency);
}

/**
 * Work a row's balances out again — `of − Σminus − total` — from the columns
 * as they are STORED, in a statement of its own. One statement that set a
 * total and read it back for the balance would read the new total on MySQL
 * (which evaluates SET left to right) and the old one elsewhere; a second
 * statement reads what the first wrote on every engine, and covers a `minus`
 * that is another table's total (a write-off) settled by a different write.
 */
export async function settleBalances(
  db: Db,
  dialect: Dialect,
  table: string,
  keyColumn: string,
  balances: readonly TableBalance[],
  key: unknown,
  /** `formulas`: the row's formulas, of which those reading a balance are worked out again once it is. */
  opts: { currencyColumn?: string | undefined; currency?: CurrencyOf; formulas?: RollupInto['formulas'] | undefined } = {},
): Promise<void> {
  if (balances.length === 0) return;
  const places = await placesOf(db, dialect, { table, keyColumn, currencyColumn: opts.currencyColumn }, key, balances.map((b) => b.scale), opts.currency ?? NO_CURRENCY);
  if (places === null) return;
  await balanceStatement(db, dialect, table, keyColumn, balances, key, places);
  const again = overBalances(opts.formulas ?? [], balances);
  if (again.length > 0) await formulaStatement(db, dialect, { table, keyColumn, currencyColumn: opts.currencyColumn }, again, key, opts.currency ?? NO_CURRENCY);
}

async function balanceStatement(
  db: Db,
  dialect: Dialect,
  table: string,
  keyColumn: string,
  balances: readonly TableBalance[],
  key: unknown,
  places: (scale: Scale) => number,
): Promise<void> {
  if (balances.length === 0) return;
  await db
    .updateTable(table)
    .set(balanceSet(dialect, balances, places) as never)
    .where((eb) => eb(db.dynamic.ref(keyColumn), '=', key))
    .execute();
}

/**
 * Hold the rows a write will move a balance of, and read those balances as
 * they are, before the write: a second payment on the same visit waits here
 * until the first commits, and then adds up a total that includes it (a
 * statement already waiting on the row would add up the old one). Held as
 * every row a write keeps is (FOR NO KEY UPDATE on Postgres, FOR UPDATE on
 * MySQL: see `states.ts` `heldRows`). SQLite writes one transaction at a time.
 */
export async function holdBalances(
  db: Db,
  dialect: Dialect,
  table: string,
  keyColumn: string,
  keys: readonly unknown[],
  balances: readonly TableBalance[],
): Promise<Map<string, Row>> {
  const unique = new Map<string, unknown>();
  for (const key of keys) if (key !== null && key !== undefined) unique.set(String(key), key);
  if (unique.size === 0) return new Map();
  // In key order, so two writes that hold the same two rows never wait on each other crosswise.
  let query = db
    .selectFrom(table)
    .select([keyColumn, ...balances.map((balance) => balance.column)] as never)
    .where((eb) => eb(db.dynamic.ref(keyColumn), 'in', [...unique.values()] as never))
    .orderBy(keyColumn as never);
  if (dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : byTheirKeys(query, dialect, table).forUpdate();
  const rows = (await query.execute()) as Row[];
  return new Map(rows.map((row) => [String(row[keyColumn]), row]));
}

/**
 * A row read and held for this transaction (SQLite writes one at a time): a
 * row the write changes FOR NO KEY UPDATE on Postgres, as every row a write
 * keeps is held (`states.ts` `heldRows`); one it deletes FOR UPDATE.
 */
export async function fetchHeld(db: Db, target: WriteTarget, pk: Row, stays: boolean): Promise<Row | undefined> {
  let query = db.selectFrom(target.table.id).selectAll();
  for (const [column, value] of Object.entries(pk)) query = query.where((eb) => eb(db.dynamic.ref(column), '=', value));
  if (target.dialect !== 'sqlite') query = stays && target.dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
  return (await query.executeTakeFirst()) as Row | undefined;
}

/** The key a changed row is found by: as it was named, but for a part of it the change itself writes. */
export function keyAfter(pk: Row, values: Row): Row {
  return Object.fromEntries(Object.entries(pk).map(([column, value]) => [column, values[column] ?? value]));
}

/** A row's key. */
function pkOf(table: ResolvedTable, row: Row): Row {
  return Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
}

/**
 * A written row read again by its key: what a settle wrote beside it (its own
 * totals, its balances) is in the row the caller hands back. The row as given
 * when its key is not all there (a MySQL row the INSERT could not address).
 */
async function readAgain(db: Db, table: ResolvedTable, row: Row): Promise<Row> {
  const pk: Row = {};
  for (const column of table.primaryKey) {
    const value = row[column];
    if (value === null || value === undefined) return row;
    pk[column] = value;
  }
  return (await fetchByPk(db, table, pk)) ?? row;
}

/** {@link readAgain} for many rows: the ones of a table by its one key column in one read, any other each on its own. */
async function rowsAgain<T>(db: Db, asked: readonly { of: T; table: ResolvedTable; row: Row }[]): Promise<Map<T, Row>> {
  const out = new Map<T, Row>();
  const tables = new Map<string, { of: T; table: ResolvedTable; row: Row }[]>();
  for (const one of asked) {
    const list = tables.get(one.table.id) ?? [];
    list.push(one);
    tables.set(one.table.id, list);
  }
  for (const list of tables.values()) {
    const { table } = list[0]!;
    const column = table.primaryKey.length === 1 ? table.primaryKey[0]! : null;
    const found = new Map<string, Row>();
    if (column !== null && list.length > 1) {
      const keys = list.map((one) => one.row[column]).filter((key) => key !== null && key !== undefined);
      for (let from = 0; from < keys.length; from += 400) {
        const rows = (await db.selectFrom(table.id).selectAll().where((eb) => eb(db.dynamic.ref(column), 'in', keys.slice(from, from + 400) as never)).execute()) as Row[];
        for (const row of rows) found.set(String(row[column]), row);
      }
    }
    // One whose key reads back spelled otherwise is read as a single one is.
    for (const one of list) out.set(one.of, (column === null ? undefined : found.get(String(one.row[column]))) ?? (await readAgain(db, table, one.row)));
  }
  return out;
}

/** A money value as a number, or null. */
function amountOf(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** A yes/no as the three engines hand one back. */
const lifted = (value: unknown): boolean => value === true || value === 1 || value === '1';

/** Where a write that records money already moved tells of the balances it passed; undefined for every other write, which is refused. */
const passedBy = (context: WriteContext | undefined): ((balance: BalancePassed) => void) | undefined =>
  context?.origin === 'payment' && context.moneyMoved !== undefined ? (balance) => void context.moneyMoved!.passed.push(balance) : undefined;

/** A try that is run again tells afresh what it passed and what it left. */
const startAgain = ({ moneyMoved }: WriteContext): void => {
  if (moneyMoved === undefined) return;
  moneyMoved.passed.length = 0;
  moneyMoved.left?.clear();
};

/** The same write as it reaches another row through a move it sets off: that row is a move like any, judged by every lock and limit of its own. */
const ofAnotherRow = (context: WriteContext): WriteContext => (context.moneyMoved === undefined ? context : { ...context, moneyMoved: undefined });

/** A rule's or a lock's own refusal, not a write that is to be made again and not the database's. */
const isRefusal = (error: unknown): boolean => error instanceof AppError && error.statusCode < 500 && (error.details as { retry?: unknown } | null | undefined)?.retry !== true;
/** `none` in place of what a rule refused, which the write is told of (`moneyMoved.left`); anything else stays an error. */
const notMade =
  <T>(context: WriteContext, none: T) =>
  (error: unknown): T => {
    if (!isRefusal(error)) throw error;
    const { code, message } = error as AppError;
    context.moneyMoved?.left?.add(`${code}: ${message}`);
    return none;
  };

/**
 * The refusal a capped balance gives, or null. A balance whose rule names a
 * yes/no column that lifts the cap is not judged for a row where it is on. A write may not take a
 * balance below zero, nor further below it; a row whose balance was already
 * below zero (old data, a rule added since) can still be written in any way
 * that does not lower it.
 */
export async function capRefusal(
  db: Db,
  table: string,
  keyColumn: string,
  key: unknown,
  balances: readonly TableBalance[],
  before: Row | undefined,
  /** The write records money already moved: every capped balance below zero is told here, whatever it was before, and none refused. */
  passed?: ((balance: BalancePassed) => void) | undefined,
): Promise<ConflictError | null> {
  const capped = balances.filter((balance) => balance.cappedBy.length > 0);
  if (capped.length === 0) return null;
  const lifts = capped.flatMap((balance) => (balance.capUnless === undefined ? [] : [balance.capUnless]));
  const after = (await db
    .selectFrom(table)
    .select([...new Set([...capped.map((balance) => balance.column), ...lifts])] as never)
    .where((eb) => eb(db.dynamic.ref(keyColumn), '=', key))
    .executeTakeFirst()) as Row | undefined;
  for (const balance of capped) {
    // A row that says its cap is lifted (a yes/no: `true`, or 1 where the engine keeps one) may go below.
    if (balance.capUnless !== undefined && lifted(after?.[balance.capUnless])) continue;
    const now = amountOf(after?.[balance.column]);
    const was = amountOf(before?.[balance.column]);
    if (now === null || now >= -1e-9) continue;
    const refuses = was === null || now < was - 1e-9;
    if (passed !== undefined) {
      passed({ table, key, column: balance.column, was, now, refuses });
      continue;
    }
    if (!refuses) continue;
    // The balance is this row's: the row written, or a row its totals climb into (an invoice, its customer).
    return figureFrom(
      new ConflictError('That is more than the balance.', 'BALANCE_EXCEEDED', {
        column: balance.column,
        balance: was === null ? null : Math.max(was, 0),
      }),
      [{ table, row: { column: keyColumn, value: key } }],
    );
  }
  return null;
}

// --- totals that climb -------------------------------------------------------

/** A chain climbs this many rows high at most: option → line → order → customer. */
const CLIMB_HOPS = 3;

/** Where a write's rows start a chain: each total they feed, and the parents they feed it in — before and after a move. */
export function chainStarts(rules: TableRules | null, rows: readonly { record: Row | null; before: Row | null }[]): ClimbStart[] {
  const out: ClimbStart[] = [];
  for (const rollup of rules?.rollupsInto ?? []) {
    const keys = new Map<string, unknown>();
    for (const row of rows) {
      for (const side of [row.record, row.before]) {
        const key = side?.[rollup.via];
        if (key !== null && key !== undefined) keys.set(String(key), key);
      }
    }
    if (keys.size > 0) out.push({ rollup, keys: [...keys.values()] });
  }
  return out;
}

/** One table's rows at one height of a chain: the totals that reach it, and their keys. */
interface ChainLevel {
  table: string;
  keyColumn: string;
  /** The totals of this table the chain moves (one parent's; they share its balances). */
  rollups: RollupInto[];
  keys: Map<string, unknown>;
}

/** The starts grouped by parent table, keys deduplicated. */
function chainLevel(start: readonly ClimbStart[]): Map<string, ChainLevel> {
  const out = new Map<string, ChainLevel>();
  for (const { rollup, keys } of start) {
    const level = out.get(rollup.parent) ?? { table: rollup.parent, keyColumn: rollup.parentKey, rollups: [], keys: new Map<string, unknown>() };
    if (!level.rollups.includes(rollup)) level.rollups.push(rollup);
    for (const key of keys) if (key !== null && key !== undefined) level.keys.set(String(key), key);
    out.set(rollup.parent, level);
  }
  return out;
}

/** The totals one height up from these, by the link each row climbs through. */
function climbsOf(level: ChainLevel): RollupInto[] {
  const out: RollupInto[] = [];
  for (const rollup of level.rollups) for (const climb of rollup.climbs) if (!out.includes(climb)) out.push(climb);
  return out;
}

/** A write-conflict refusal: a row moved between being found and being held. */
/** A race lost by a transaction that had written nothing yet: it may begin again. */
class NothingWritten extends Error {
  constructor(readonly lost: unknown) {
    super('A race was lost before anything was written.');
  }
}

function climbMoved(table: string): ConflictError {
  return new ConflictError('A row these totals climb through moved at the same moment. Try again.', 'WRITE_CONFLICT', { retry: true, table });
}

/** Rows by key, with the columns asked for — held (`FOR UPDATE`, in key order) where the engine can, else read. */
/** One row, every column, by its key: held as {@link rowsByKey} holds one. Null when it is gone. */
async function wholeRow(db: Db, dialect: Dialect, table: string, keyColumn: string, key: unknown, hold: boolean): Promise<Row | null> {
  let query = db
    .selectFrom(table)
    .selectAll()
    .where((eb) => eb(db.dynamic.ref(keyColumn), '=', key as never));
  if (hold && dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
  return ((await query.executeTakeFirst()) as Row | undefined) ?? null;
}

/** How many keys one read of whole rows names. */
const WHOLE_ROWS_AT_ONCE = 400;

/** Whole rows by key, held as {@link wholeRow} holds one, many in one read: by the key's text, a row that is gone left out. */
async function wholeRows(db: Db, dialect: Dialect, table: string, keyColumn: string, keys: ReadonlyMap<string, unknown>, hold: boolean): Promise<Map<string, Row>> {
  const out = new Map<string, Row>();
  const asked = [...keys];
  if (asked.length > 1) {
    for (let from = 0; from < asked.length; from += WHOLE_ROWS_AT_ONCE) {
      let query = db
        .selectFrom(table)
        .selectAll()
        .where((eb) => eb(db.dynamic.ref(keyColumn), 'in', asked.slice(from, from + WHOLE_ROWS_AT_ONCE).map(([, key]) => key) as never))
        .orderBy(keyColumn as never);
      if (hold && dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : byTheirKeys(query, dialect, table).forUpdate();
      for (const row of (await query.execute()) as Row[]) out.set(String(row[keyColumn]), row);
    }
  }
  // One alone, or one whose key reads back spelled otherwise.
  for (const [text, key] of asked) {
    if (out.has(text)) continue;
    const row = await wholeRow(db, dialect, table, keyColumn, key, hold);
    if (row !== null) out.set(text, row);
  }
  return out;
}

async function rowsByKey(db: Db, dialect: Dialect, table: string, keyColumn: string, keys: Iterable<unknown>, columns: readonly string[], hold: boolean): Promise<Map<string, Row>> {
  const unique = new Map<string, unknown>();
  for (const key of keys) if (key !== null && key !== undefined) unique.set(String(key), key);
  if (unique.size === 0) return new Map();
  let query = db
    .selectFrom(table)
    .select([...new Set([keyColumn, ...columns])] as never)
    .where((eb) => eb(db.dynamic.ref(keyColumn), 'in', [...unique.values()] as never))
    .orderBy(keyColumn as never);
  /*
   * Held as the states guard holds a parent, so no row is held two ways in
   * one write (a lock upgrade). On Postgres that is FOR NO KEY UPDATE: it
   * keeps every other writer of the row out, and lets a row that only points
   * at it go in — a quote's order for a customer a save is settling never
   * waits on the save, nor the save on it.
   */
  if (hold && dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : byTheirKeys(query, dialect, table).forUpdate();
  const rows = (await query.execute()) as Row[];
  return new Map(rows.map((row) => [String(row[keyColumn]), row]));
}

/**
 * HOLD a chain top-down: the rows a write's totals climb into, highest first,
 * each height sorted by table then key — every writer takes a customer
 * before an order and an order before its lines, so two never wait on each
 * other crosswise. The heights above the first are found by reading, without
 * a lock, the link each row climbs by; each row is read again once held, and
 * a row moved in between (a line moved to another order) is 409
 * `WRITE_CONFLICT {retry: true}`. The first height is held as a single-row
 * write always held it: its totals added up again first when it keeps a
 * balance (what is stored may lag), then its balances read — what a capped
 * balance is judged against. SQLite writes one transaction at a time and
 * takes no lock, and there the heights above the first are not read at all.
 */
export const holdChain: HoldChain = (db, dialect, start, currency) => holdChainWith(db, dialect, start, currency, true);

/**
 * {@link holdChain}; `catchUp: false` holds the first height without adding its totals up again (it is read again later).
 * `later`: tables of the first height whose rows are held afterwards, in their own place ({@link RowsBelow}).
 * `followers`: who hears of the copies that follow a total added up again here.
 */
async function holdChainWith(db: Db, dialect: Dialect, start: readonly ClimbStart[], currency: CurrencyOf, catchUp: boolean, later?: ReadonlySet<string>, followers?: TotalFollowers): Promise<HeldBalances> {
  const held: HeldBalances = new Map();
  const first = chainLevel(start);
  // Peek up: the heights above the first, and the link each row was found through.
  const heights: Map<string, ChainLevel>[] = [];
  const peeked = new Map<string, Map<string, unknown>>();
  if (dialect !== 'sqlite') {
    let current = [...first.values()];
    for (let hop = 1; hop < CLIMB_HOPS && current.length > 0; hop += 1) {
      const next = new Map<string, ChainLevel>();
      for (const level of current) {
        const climbs = climbsOf(level);
        if (climbs.length === 0) continue;
        const rows = await rowsByKey(db, dialect, level.table, level.keyColumn, level.keys.values(), [...new Set(climbs.map((climb) => climb.via))], false);
        for (const [key, row] of rows) {
          const links = peeked.get(`${level.table}\u0000${key}`) ?? new Map<string, unknown>();
          for (const climb of climbs) {
            const up = row[climb.via];
            links.set(climb.via, up ?? null);
            if (up === null || up === undefined) continue;
            const entry = next.get(climb.parent) ?? { table: climb.parent, keyColumn: climb.parentKey, rollups: [], keys: new Map<string, unknown>() };
            if (!entry.rollups.includes(climb)) entry.rollups.push(climb);
            entry.keys.set(String(up), up);
            next.set(climb.parent, entry);
          }
          peeked.set(`${level.table}\u0000${key}`, links);
        }
      }
      if (next.size > 0) heights.push(next);
      current = [...next.values()];
    }
  }
  /**
   * Held rows' links, read holding them, against what the peek found. Only
   * the links THIS hold read: a table that is a start's parent and also a
   * height above another start (a stock point under its own moves and above
   * its levels') is held once at each, each time with the links that height
   * climbs through — a link the other height peeked is not in this read, and
   * its absence is not a row that moved.
   */
  const verify = (table: string, rows: Map<string, Row>, read: readonly string[]): void => {
    for (const [key, row] of rows) {
      const links = peeked.get(`${table}\u0000${key}`);
      for (const [via, was] of links ?? []) {
        if (!read.includes(via)) continue;
        if (String(row[via] ?? null) !== String(was ?? null)) throw climbMoved(table);
      }
    }
  };
  const sorted = (levels: Map<string, ChainLevel>) => [...levels.values()].sort((a, b) => (a.table < b.table ? -1 : a.table > b.table ? 1 : 0));
  // Hold top-down: the highest rows first.
  for (const height of [...heights].reverse()) {
    for (const level of sorted(height)) {
      const vias = [...new Set(climbsOf(level).map((climb) => climb.via))];
      const balances = level.rollups[0]?.balances ?? [];
      const rows = await rowsByKey(db, dialect, level.table, level.keyColumn, level.keys.values(), [...vias, ...balances.map((b) => b.column)], true);
      verify(level.table, rows, vias);
      const known = held.get(level.table) ?? new Map<string, Row>();
      for (const [key, row] of rows) known.set(key, row);
      held.set(level.table, known);
    }
  }
  // Totals that lagged, added up again below: the copies that follow one are brought along once every row above is held.
  const lagged: { rollup: RollupInto; before: Map<string, Row>; after: Map<string, Row> }[] = [];
  // The first height, as a single-row write always held it.
  for (const level of sorted(first)) {
    if (later?.has(level.table) === true) continue;
    const rollup = level.rollups[0]!;
    const vias = dialect === 'sqlite' ? [] : [...new Set(climbsOf(level).map((climb) => climb.via))];
    const followed = rollup.follows === undefined ? [] : totalFollowReads(rollup.follows);
    const found = await rowsByKey(db, dialect, level.table, level.keyColumn, level.keys.values(), [...vias, ...rollup.balances.map((b) => b.column), ...followed], true);
    verify(level.table, found, vias);
    if (rollup.balances.length > 0 && catchUp) {
      const keys = [...level.keys.values()].filter((key) => found.has(String(key)));
      // A catch-up before this write's own rows go in: read plainly (see `rollupStatement`).
      const apart = async (): Promise<void> => {
        for (const key of keys) await settleParent(db, dialect, rollup.siblings, key, rollup.balances, currency, 'plain');
      };
      if (keys.length > 1 && settlesTogether(rollup.siblings)) await orApart(db, dialect, () => settleParents(db, dialect, { rollups: rollup.siblings, keys, balances: rollup.balances }, currency, 'plain'), apart);
      else await apart();
      const caught = await rowsByKey(db, dialect, level.table, level.keyColumn, level.keys.values(), [...rollup.balances.map((b) => b.column), ...followed], true);
      held.set(level.table, caught);
      if (followed.length > 0) lagged.push({ rollup, before: found, after: caught });
    } else {
      const known = held.get(level.table) ?? new Map<string, Row>();
      for (const [key, row] of found) known.set(key, row);
      held.set(level.table, known);
    }
  }
  for (const { rollup, before, after } of lagged) await followSettled(db, dialect, rollup, before, after, currency, true, followers);
  return held;
}

/** The copies that follow a total of these rows of one table, brought into step with it: `before` and `after` a settle, by their key's text. */
async function followSettled(db: Db, dialect: Dialect, rollup: RollupInto, before: ReadonlyMap<string, Row>, after: ReadonlyMap<string, Row>, currency: CurrencyOf, hold: boolean, followers?: TotalFollowers): Promise<void> {
  const follows = rollup.follows;
  if (follows === undefined) return;
  for (const [text, now] of after) {
    const was = before.get(text);
    if (was !== undefined) await followTotals({ db, dialect, follows, parent: rollup.parent, before: was, after: now, currency, hold, followers });
  }
}

/**
 * SETTLE a chain bottom-up: each parent the write moved adds up its totals,
 * works out the formulas that read them, then its balances; then the rows
 * one height up that add up what moved, and so on, three rows high at most.
 * Each height is settled from the one below it just written, so the order's
 * total takes the line amounts the line's options have just changed. A row
 * is settled once per total however many rows below it moved (an import of a
 * thousand options settles each line once and each order once).
 */
export const settleChain: SettleChain = async (db, dialect, start, currency, opts = {}) => {
  const read = opts.read ?? 'locking';
  const done = new Set<string>();
  // A start whose total another start climbs INTO waits for it. One save may add a row and the rows above it together (a
  // stock point, its level, a movement on that level): the level's total is added up first, then the point's from it. Settled
  // in the order they were written, the point would be added up from a level that had not been yet — and never again.
  // Looked up once a total, not once a row: a large order writes hundreds of rows into the same few totals.
  const times = new Map<RollupInto, number>();
  for (const { rollup } of start) times.set(rollup, (times.get(rollup) ?? 0) + 1);
  const heights = new Map([...times.keys()].map((rollup) => [rollup, Math.max(0, ...[...times].filter(([other, count]) => other !== rollup || count > 1).map(([other]) => heightsAbove(other, totalId(rollup))))]));
  const waits = start.map((one) => ({ one, at: heights.get(one.rollup)! }));
  let level: ClimbStart[] = waits.filter((wait) => wait.at === 0).map((wait) => wait.one);
  for (let hop = 0; hop < CLIMB_HOPS && (level.length > 0 || waits.some((wait) => wait.at > hop)); hop += 1) {
    const climbing = new Map<string, ChainLevel>();
    // The caps of this height, judged once a row after EVERY total of it that moved is added up again: a write that moves two totals of
    // one balance (what was held is taken: one goes up as the other comes down) is judged by where it leaves the balance, not by the
    // order its totals happen to be settled in.
    const capped = new Map<string, { rollup: RollupInto; key: unknown; text: string; balances: Map<string, TableBalance> }>();
    // The rows of this height a stamp watches, as they were before it settled: worked out again once every total of theirs is in.
    const stamping = new Map<string, { rollup: RollupInto; key: unknown; text: string; before: Row | null }>();
    // What this height settles, in order; the rows of one table that follow each other are settled together.
    let run: { rollup: RollupInto; key: unknown }[] = [];
    // Of those, the watched rows not read yet, by their key's text: read as they stand just before the run settles them.
    let unread = new Map<string, unknown>();
    // The rows of this height other rows follow a total of, by table: each as it was before the height settled it.
    const followed = new Map<string, { rollup: RollupInto; keys: Map<string, unknown>; before: Map<string, Row> }>();
    const settleRun = async (): Promise<void> => {
      const settling = run;
      run = [];
      const following = settling.length === 0 ? undefined : followed.get(settling[0]!.rollup.parent);
      if (following !== undefined) {
        const { rollup, keys, before } = following;
        const unseen = [...keys].filter(([text]) => !before.has(text)).map(([, key]) => key);
        for (const [text, row] of await rowsByKey(db, dialect, rollup.parent, rollup.parentKey, unseen, totalFollowReads(rollup.follows!), read === 'locking')) before.set(text, row);
      }
      if (unread.size > 0) {
        const { parent, parentKey } = settling[0]!.rollup;
        const rows = await wholeRows(db, dialect, parent, parentKey, unread, read === 'locking');
        for (const [text, key] of unread) {
          const before = rows.get(text) ?? null;
          stamping.get(`${parent}\u0000${text}`)!.before = before;
          if (before !== null) opts.stamps?.stood?.(parent, parentKey, key, before);
        }
        unread = new Map();
      }
      await settleTogether(db, dialect, settling, currency, read);
    };
    for (const { rollup, keys } of level) {
      const unique = new Map<string, unknown>();
      for (const key of keys) if (key !== null && key !== undefined) unique.set(String(key), key);
      if (run.length > 0 && run[0]!.rollup.parent !== rollup.parent) await settleRun();
      for (const [text, key] of unique) {
        const id = `${rollup.parent}.${rollup.column}\u0000${text}`;
        if (done.has(id)) continue;
        done.add(id);
        if (opts.only !== undefined && !opts.only(rollup.parent, key)) continue;
        const stampId = `${rollup.parent}\u0000${text}`;
        if (!stamping.has(stampId) && opts.stamps?.watches(rollup.parent, rollup.parentKey, key) === true) {
          stamping.set(stampId, { rollup, key, text, before: null });
          unread.set(text, key);
        }
        run.push({ rollup, key });
        if (rollup.follows !== undefined && opts.followers !== false) {
          const table = followed.get(rollup.parent) ?? { rollup, keys: new Map<string, unknown>(), before: new Map<string, Row>() };
          table.keys.set(text, key);
          followed.set(rollup.parent, table);
        }
        if (opts.cap !== undefined && rollup.capped) {
          const row = capped.get(`${rollup.parent}\u0000${text}`) ?? { rollup, key, text, balances: new Map<string, TableBalance>() };
          for (const balance of guardedBy(rollup)) row.balances.set(balance.column, balance);
          capped.set(`${rollup.parent}\u0000${text}`, row);
        }
        if (rollup.climbs.length === 0 || opts.climb === false) continue;
        const entry = climbing.get(rollup.parent) ?? { table: rollup.parent, keyColumn: rollup.parentKey, rollups: [], keys: new Map<string, unknown>() };
        if (!entry.rollups.includes(rollup)) entry.rollups.push(rollup);
        entry.keys.set(text, key);
        climbing.set(rollup.parent, entry);
      }
    }
    await settleRun();
    if (stamping.size > 0 && opts.stamps?.stood === undefined) {
      const settledNow = new Map<string, { rollup: RollupInto; keys: Map<string, unknown> }>();
      for (const { rollup, key, text, before } of stamping.values()) {
        if (before === null) continue;
        const table = settledNow.get(rollup.parent) ?? { rollup, keys: new Map<string, unknown>() };
        table.keys.set(text, key);
        settledNow.set(rollup.parent, table);
      }
      for (const { rollup, keys } of settledNow.values()) {
        const rows = await wholeRows(db, dialect, rollup.parent, rollup.parentKey, keys, read === 'locking');
        for (const [text, key] of keys) {
          const after = rows.get(text);
          if (after !== undefined) await opts.stamps!.stamp(rollup.parent, rollup.parentKey, key, stamping.get(`${rollup.parent}\u0000${text}`)!.before!, after);
        }
      }
    }
    const cap = opts.cap;
    if (cap !== undefined) {
      for (const { rollup, key, text, balances } of capped.values()) {
        const was = cap === 'strict' ? undefined : cap.get(rollup.parent)?.get(text);
        const refusal = await capRefusal(db, rollup.parent, rollup.parentKey, key, [...balances.values()], was, opts.passed);
        if (refusal !== null) throw refusal;
      }
    }
    // The copies that follow a total of these rows, once every total of this height is in. They feed nothing above.
    for (const [, { rollup, keys, before }] of [...followed].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      const after = await rowsByKey(db, dialect, rollup.parent, rollup.parentKey, keys.values(), totalFollowReads(rollup.follows!), read === 'locking');
      await followSettled(db, dialect, rollup, before, after, currency, read === 'locking', opts.followers === false ? undefined : opts.followers);
    }
    // One height up: each settled row's link to the rows that add it up, read as it is now (held on Postgres and MySQL).
    const next: ClimbStart[] = [];
    for (const entry of climbing.values()) {
      const climbs = climbsOf(entry);
      const rows = await rowsByKey(db, dialect, entry.table, entry.keyColumn, entry.keys.values(), [...new Set(climbs.map((climb) => climb.via))], read === 'locking');
      for (const climb of climbs) {
        const keys = [...rows.values()].map((row) => row[climb.via]).filter((key) => key !== null && key !== undefined);
        if (keys.length > 0) next.push({ rollup: climb, keys });
      }
    }
    level = [...next, ...waits.filter((wait) => wait.at === hop + 1).map((wait) => wait.one)];
  }
};

/** Totals of one table's rows, each a row and a total of it: from here on they are settled together, where that comes out the same. */
const SETTLED_TOGETHER_FROM = 2;

/**
 * Settle totals of one parent table: one at a time in the order given, or, for
 * enough of them, all of a row's at once and many rows in one statement
 * (`settle-many.ts`, which says when the two come out the same). Refused
 * together, they are settled one at a time, whose refusal is the answer.
 */
async function settleTogether(db: Db, dialect: Dialect, settling: readonly { rollup: RollupInto; key: unknown }[], currency: CurrencyOf, read: 'locking' | 'plain'): Promise<void> {
  const apart = async (): Promise<void> => {
    for (const { rollup, key } of settling) await settleParent(db, dialect, [rollup], key, rollup.balances, currency, read);
  };
  if (settling.length < SETTLED_TOGETHER_FROM || !settlesTogether([...new Set(settling.map((one) => one.rollup))])) return apart();
  // The rows by which of their totals moved: nearly always one group.
  const rows = new Map<string, { key: unknown; rollups: RollupInto[] }>();
  for (const { rollup, key } of settling) {
    const row = rows.get(String(key)) ?? { key, rollups: [] };
    row.rollups.push(rollup);
    rows.set(String(key), row);
  }
  const alike = new Map<string, { rollups: RollupInto[]; keys: unknown[] }>();
  for (const { key, rollups } of rows.values()) {
    const name = rollups.map((rollup) => rollup.column).join('\u0000');
    const group = alike.get(name) ?? { rollups, keys: [] };
    group.keys.push(key);
    alike.set(name, group);
  }
  await orApart(
    db,
    dialect,
    async () => {
      for (const { rollups, keys } of alike.values()) await settleParents(db, dialect, { rollups, keys, balances: rollups[0]!.balances }, currency, read);
    },
    apart,
  );
}

let savepoints = 0;

/**
 * Work for many rows at once, or, refused by the database, the same work row
 * by row. Both only write what they work out from what is stored, so what the
 * first left behind the second writes over; Postgres, which ends a transaction
 * at the first refusal, goes back to where the work began.
 */
async function orApart(db: Db, dialect: Dialect, together: () => Promise<void>, apart: () => Promise<void>, lost: (error: unknown) => never = (error) => { throw error; }): Promise<void> {
  const name = dialect === 'postgres' && db.isTransaction ? sql.raw(`adminium_together_${String((savepoints = (savepoints + 1) % 1_000_000))}`) : null;
  if (name !== null) await sql`savepoint ${name}`.execute(db);
  try {
    await together();
  } catch (error) {
    // A refusal of our own left nothing half done; the single way says whose it is.
    if (!(error instanceof AppError) && !maySettleApart(error)) return lost(error);
    if (name !== null) await sql`rollback to savepoint ${name}`.execute(db);
    await apart();
  }
  if (name !== null) await sql`release savepoint ${name}`.execute(db);
}

/** Work inside a write's transaction that may be refused and then never was: whatever it wrote before the refusal is taken back, and the write goes on. */
async function orNotMade<T>(db: Db, context: WriteContext, work: () => Promise<T>): Promise<T | null> {
  const name = sql.raw(`adminium_apart_${String((savepoints = (savepoints + 1) % 1_000_000))}`);
  await sql`savepoint ${name}`.execute(db);
  let made: T | null = null;
  try {
    made = await work();
  } catch (error) {
    made = notMade(context, null)(error);
    await sql`rollback to savepoint ${name}`.execute(db);
  }
  await sql`release savepoint ${name}`.execute(db);
  return made;
}

/** A total, by the table and the column that hold it. */
const totalId = (rollup: RollupInto): string => `${rollup.parent}.${rollup.column}`;

/** How many heights above one total another sits, when the first climbs into it; 0 when it does not. */
function heightsAbove(from: RollupInto, to: string): number {
  let reach = 0;
  let above: RollupInto[] = [from];
  for (let hop = 1; hop < CLIMB_HOPS && above.length > 0; hop += 1) {
    above = above.flatMap((rollup) => rollup.climbs);
    if (above.some((rollup) => totalId(rollup) === to)) reach = hop;
  }
  return reach;
}

/**
 * Whether many rows of a table may be settled in one climb instead of a climb
 * each. A climb settles each total once, so one climb for all is right when
 * every total it reaches is reached at one height alone: then all that the
 * total adds up was settled at the heights below. And no total on the way may
 * have a cap: a cap is judged as each row's own climb leaves it.
 */
function climbsAsOne(rollups: readonly RollupInto[]): boolean {
  const heights = new Map<string, number>();
  let sound = true;
  const visit = (rollup: RollupInto, hop: number): void => {
    if (hop >= CLIMB_HOPS || !sound) return;
    const known = heights.get(totalId(rollup));
    if (rollup.capped || (known !== undefined && known !== hop)) {
      sound = false;
      return;
    }
    if (known !== undefined) return;
    heights.set(totalId(rollup), hop);
    for (const climb of rollup.climbs) visit(climb, hop + 1);
  };
  for (const rollup of rollups) visit(rollup, Math.max(0, ...rollups.filter((other) => other !== rollup).map((other) => heightsAbove(other, totalId(rollup)))));
  return sound;
}

/**
 * The columns a chain above this table's rows will write: every total the
 * write moves, and every one it climbs into — each with the formulas that read
 * it and the balances beside it — by table. What the connection's role must
 * be granted before the write's first statement.
 */
function chainColumns(rollups: readonly RollupInto[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const visit = (rollup: RollupInto, hop: number): void => {
    const columns = out.get(rollup.parent) ?? new Set<string>();
    const before = columns.size;
    for (const column of [rollup.column, ...(rollup.latest?.row === undefined ? [] : [rollup.latest.row]), ...rollup.derived, ...rollup.balances.map((b) => b.column)]) columns.add(column);
    out.set(rollup.parent, columns);
    if (hop + 1 >= CLIMB_HOPS || (columns.size === before && before > 0)) return;
    for (const climb of rollup.climbs) visit(climb, hop + 1);
  };
  for (const rollup of rollups) visit(rollup, 0);
  return out;
}

/** The columns the copies that follow a total of such a chain are kept in, and what is worked out from them, by table. */
function chainFollowers(rollups: readonly RollupInto[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const seen = new Set<RollupInto>();
  let level = [...rollups];
  for (let hop = 0; hop < CLIMB_HOPS && level.length > 0; hop += 1) {
    for (const rollup of level) {
      const view = rollup.follows?.view();
      if (seen.has(rollup) || view === undefined) continue;
      for (const [table, columns] of followColumns(view, { follows: [...rollup.follows!.out] })) out.set(table, new Set([...(out.get(table) ?? []), ...columns]));
    }
    for (const rollup of level) seen.add(rollup);
    level = level.flatMap((rollup) => rollup.climbs).filter((rollup) => !seen.has(rollup));
  }
  return out;
}

// --- a create with its child rows -------------------------------------------

/** One row of a tree write: its node, its table with the role's grants, where it hangs. */
interface TreeRow {
  node: TreeNode;
  target: WriteTarget;
  parent: TreeRow | null;
  /** Its place among the rows of the same list under the same parent. */
  index: number;
  depth: number;
}

/**
 * How a tree's transaction ends without committing, and without a refusal: a
 * quote (always rolled back), a retry of a create already made, or a twin
 * with the same retry key that committed first.
 */
class TreeSignal extends Error {
  override readonly name = 'TreeSignal';

  constructor(
    readonly kind: 'dry' | 'replayed' | 'twin',
    readonly outcome: TreeOutcome | null,
    readonly original?: unknown,
  ) {
    super(kind);
  }
}

/**
 * A level's rows by table, when all of them may be settled at once: no cap on
 * a balance of theirs or above them, each total above reached at one height
 * ({@link climbsAsOne}), their balances right in one round, and every climb of
 * their own totals among what the row itself climbs into. Null when not.
 */
function settledAsOne(level: readonly TreeRow[], rulesOf: (target: WriteTarget) => TableRules | null): { rules: TableRules | null; rows: TreeRow[] }[] | null {
  const tables = new Map<string, { rules: TableRules | null; rows: TreeRow[] }>();
  for (const row of level) {
    const known = tables.get(row.target.table.id);
    if (known !== undefined) {
      known.rows.push(row);
      continue;
    }
    const rules = rulesOf(row.target);
    const into = rules?.rollupsInto ?? [];
    const own = rules?.ownRollups ?? [];
    const balances = rules?.balances ?? [];
    const above = new Set(into.map(totalId));
    if (
      !climbsAsOne(into) ||
      balances.some((balance) => balance.cappedBy.length > 0) ||
      !balancesTogether(balances, { currencyColumn: rules?.currencyColumn, formulas: rules?.formulas }) ||
      own.some((rollup) => rollup.climbs.some((climb) => !above.has(totalId(climb))))
    ) return null;
    tables.set(row.target.table.id, { rules, rows: [row] });
  }
  return [...tables.values()];
}

/** A row's key as text (its one key column's value, or its columns' values), or null while any is empty. */
/** A row of a tree by its table and its key. */
const treeRowId = (table: string, key: unknown): string => `${table}\u0000${String(key)}`;

function keyOf(table: ResolvedTable, row: Row): string | null {
  const values = table.primaryKey.map((column) => row[column]);
  if (values.length === 0 || values.some((value) => value === null || value === undefined)) return null;
  return values.length === 1 ? String(values[0]) : JSON.stringify(values.map(String));
}

/** A quote of a change: the states judge it on rows read as they are, holding none it does not write. */
function quoteOnly(values: Row): void {
  const guard = guardOf(values);
  if (guard !== undefined) guard.quote = true;
  nothingInSave(values);
}

/** Rows by key held for this transaction — for update, or for share — in key order; SQLite has one writer and holds nothing. */
async function holdKeys(db: Db, dialect: Dialect, table: string, keyColumn: string, keys: Iterable<unknown>, share: boolean): Promise<void> {
  if (dialect === 'sqlite') return;
  const unique = new Map<string, unknown>();
  for (const key of keys) if (key !== null && key !== undefined) unique.set(String(key), key);
  if (unique.size === 0) return;
  const query = byTheirKeys(
    db
      .selectFrom(table)
      .select(sql<number>`1`.as('adm_one'))
      .where((eb) => eb(db.dynamic.ref(keyColumn), 'in', [...unique.values()] as never))
      .orderBy(keyColumn as never),
    dialect,
    table,
  );
  // A parent held as the states guard holds one (FOR NO KEY UPDATE on Postgres: see `rowsByKey`).
  await (share ? query.forShare() : dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate()).execute();
}

// --- values after hooks --------------------------------------------------------

export { bindValue };

/**
 * The first key in `values` that is not a column of the table, or null. Any
 * column counts, secret ones included: project code may fill a password hash.
 */
export function unknownColumn(table: ResolvedTable, values: Row): string | null {
  for (const key of Object.keys(values)) {
    if (!table.columns.has(key)) return key;
  }
  return null;
}

/**
 * The values the before hooks left. The hook runner has already refused
 * unknown columns and named the hook; this is the backstop for a runner that
 * did not. A value a hook changed is spelled the way the data API spells it.
 *
 * What the caller carried beside the values (the state the writer saw, the
 * columns it saw, a guard, a seal plan) is keyed by symbols, which
 * `Object.entries` never lists: it is carried over as the caller sent it —
 * from the values the hooks were given, never from what they left, so a hook
 * cannot replace it — and a table with a before hook judges a write on what
 * the writer saw exactly as a table without one does. A link a hook points
 * at another row keeps no copy read from the row it named before.
 */
function valuesAfterHooks(target: WriteTarget, original: Row, changed: Row): Row {
  const unknown = unknownColumn(target.table, changed);
  if (unknown !== null) {
    throw new HookFailedError('a project hook', `${target.table.id} has no column ${JSON.stringify(unknown)}.`);
  }
  const out: Row = {};
  const carried = out as Record<symbol, unknown>;
  for (const key of Object.getOwnPropertySymbols(original)) carried[key] = (original as Record<symbol, unknown>)[key];
  const repointed = Object.keys(changed).filter((key) => changed[key] !== undefined && !sameLink(changed[key], original[key]));
  if (repointed.length > 0) forgetCopiesThrough(out, repointed);
  for (const [key, value] of Object.entries(changed)) {
    if (value === undefined) continue;
    const column = target.table.columns.get(key);
    out[key] =
      column === undefined || original[key] === value
        ? value
        : bindValue(target.dialect, zonedWriteValue(column, normalizeWriteValue(column, value)));
  }
  return out;
}

// --- the service -------------------------------------------------------------

export interface CreateRecordInput {
  target: WriteTarget;
  values: Row;
  context: WriteContext;
  /** The data route's single create: the one way a person's leave request comes in. Every other door is refused. */
  leaveDoor?: true | undefined;
  /**
   * The caller's own checks (file columns), run again when before hooks
   * changed the values. The caller runs them once itself, where it always has.
   */
  recheck?: ((values: Row) => Promise<void>) | undefined;
  /** Turns a failed statement into the caller's own error. */
  mapError?: ((error: unknown) => never) | undefined;
  /**
   * `posted`: what each posting of the write did, when the table hands rows to an add-on's ledger.
   * `adjusted`: each order the row belongs to (itself, when its rows are orders), as a price rule priced it.
   */
  announce: (row: Row, values: Row, posted?: readonly PostedOutcome[], adjusted?: readonly AdjustedOrder[]) => Promise<void>;
  /** A row a template made below this one (`table.fromTemplate`), announced after the commit as the row is. Left out, only the row is. */
  announceChild?: ((table: ResolvedTable, row: Row) => Promise<void>) | undefined;
  /**
   * For a row made inside somebody else's transaction: what follows it (its
   * listeners, after hooks, counts) is handed to `add`, for the caller to run
   * once that transaction has committed, on the database `db` and not on it.
   */
  afterCommit?: { db: WriteTarget['db']; add: (run: () => Promise<void>) => void } | undefined;
}

export interface UpdateRecordInput {
  target: WriteTarget;
  pk: Row;
  values: Row;
  context: WriteContext;
  /** The row now, when the caller has read it. */
  before?: Row | undefined;
  /**
   * How to read the row now when a hook needs it and `before` is absent. The
   * public API passes a read that carries its scope, so a hook never sees,
   * and a rejection never reveals, a row the caller could not update.
   */
  load?: (() => Promise<Row | null>) | undefined;
  /** More conditions for the UPDATE itself (the public API's scope). */
  refine?: ((query: AnyUpdate) => AnyUpdate) | undefined;
  /** Stop quietly, with nothing announced, when no row matched. */
  skipIfNone?: boolean | undefined;
  recheck?: ((values: Row) => Promise<void>) | undefined;
  mapError?: ((error: unknown) => never) | undefined;
  announce: (outcome: UpdateOutcome) => Promise<void>;
  /**
   * `dry`: the change tried and rolled back — a quote of it. No named lock is
   * taken, nothing is kept and nothing announced; the outcome carries the row
   * as the change would leave it. A save by default.
   */
  mode?: 'save' | 'dry' | undefined;
  /**
   * The row as the change leaves it, inside its transaction, against the
   * figure the caller expected: throws to refuse the change (a save only).
   */
  expect?: ((db: Kysely<SourceDatabase>, after: Row, adjusted?: readonly AdjustedOrder[]) => Promise<void>) | undefined;
  /**
   * The row as the change leaves it, inside its transaction, before the price
   * check: throws to refuse the change — a save and a quote alike (an entry's
   * agreements: a stay's guests within what its room sleeps).
   */
  inside?: ((db: Kysely<SourceDatabase>, after: Row) => Promise<void>) | undefined;
  /**
   * Rows the same change writes below this one (a staff form's child rows on
   * a table with limits): named with the row's own locks before the
   * transaction, written inside it once the row is changed, and judged under
   * those locks. `write` answers the rows it wrote or changed.
   */
  children?: { names(): Promise<LockNameRow[]>; /** What the rows feed besides this row. */ above?: readonly RowsBelow[] | undefined; write(db: Kysely<SourceDatabase>, after: Row, values: Row): Promise<JudgedRow[]> } | undefined;
  /** A public entry's windows read from moments: the change is refused outside them, judged holding the row. */
  windows?: readonly StateWindow[] | undefined;
  /** Named locks of the door's own, taken with the change's in the one sorted call (a person whose bookings it counts). */
  locks?: readonly NamedLock[] | undefined;
}

/**
 * What a change did: `before` is the row as the save held it and `after` as
 * it left it, both read in its own transaction. Whoever tells of the change,
 * logs it or takes it back goes by these two, never by a row read before the
 * save: another save may have come in between.
 */
export interface UpdateOutcome {
  /** Null when no row matched and nobody had read one. */
  before: Row | null;
  /** Null when no row matched. */
  after: Row | null;
  values: Row;
  count: number;
  /** The rows of other tables this write's moves moved too (`states.effects`), for the caller to announce. */
  effects?: EffectWritten[] | undefined;
  /** What each posting of the write did, when the change crossed a point of a rule that hands rows to an add-on's ledger. */
  postings?: PostedOutcome[] | undefined;
  /** Each order the change moved the price of (the row itself, when its rows are orders), as a price rule priced it. */
  adjusted?: AdjustedOrder[] | undefined;
}

/** One phase of one posting rule, run for a row as it is stored: nothing of the row itself changes. */
export interface PostRecordInput {
  target: WriteTarget;
  pk: Row;
  /** The rule's id on the row's table. */
  posting: string;
  phase: 'reserve' | 'post' | 'reverse';
  context: WriteContext;
  mapError?: ((error: unknown) => never) | undefined;
  /** Plan what a receipt nobody planned stands for (a save let through while the add-on could not answer), rather than start anything. */
  catchUp?: boolean | undefined;
  /** A person asks for what produced nothing to be worked out again: `post` alone, and only while the row stands at its point. */
  again?: boolean | undefined;
  /** Give back only what these receipts (by id) still keep until a time: the timed release, which read them a moment before. */
  kept?: readonly (string | number)[] | undefined;
  /** What the phase did, with the row it was run for — once it committed. Not called when there was nothing to do. */
  announce: (row: Row, postings: PostedOutcome[]) => Promise<void>;
}

/** Work whose changes of one table hand something on: see `handOver` of the service. */
export interface HandOverInput<T> {
  /** The table whose rows are changed. */
  target: WriteTarget;
  context: WriteContext;
  /** The names the work itself stands on, taken with the add-on's in one call. */
  locks: readonly NamedLock[];
  /** Tells of each row by its key before it is changed or removed. May be run again: an undone try leaves nothing. */
  run: (db: Kysely<SourceDatabase>, touched: { changing: (pk: Row) => Promise<void>; removing: (pk: Row) => Promise<void> }) => Promise<T>;
  /** What was handed on, once it committed. */
  announce: (postings: PostedOutcome[]) => Promise<void>;
}

export interface DeleteRecordInput {
  target: WriteTarget;
  pk: Row;
  /** The row being deleted, when the caller has read it (the dashboard always has). */
  before?: Row | undefined;
  /**
   * How to read the row when `before` is absent. The public API passes a read
   * that carries its scope, so a before hook never sees — and a rejection
   * never reveals — a row the caller could not delete.
   */
  load?: (() => Promise<Row | null>) | undefined;
  /** More conditions for the DELETE itself (the public API's scope). */
  refine?: ((query: AnyDelete) => AnyDelete) | undefined;
  /**
   * Stop quietly — no hook, no statement, nothing announced — when the row
   * cannot be read, and announce nothing when the DELETE matched no row.
   */
  skipIfNone?: boolean | undefined;
  context: WriteContext;
  mapError?: ((error: unknown) => never) | undefined;
  /** `before` is the row as read; null only when nobody read it. `adjusted`: each order the row was part of, as a price rule priced it without it. */
  announce: (count: number, before: Row | null, adjusted?: readonly AdjustedOrder[]) => Promise<void>;
}

/** One row of a multi-row write, before its hooks. */
export interface PlannedRow {
  /** How to find the row now (update, delete); ignored for a create. */
  match?: Row | undefined;
  /** The values to write; ignored for a delete. */
  values: Row;
  /** The row now, when the caller has it. */
  record?: Row | null | undefined;
}

/** A multi-row write's row, after its fill, its before hooks and its check. */
export interface PreparedRow {
  values: CheckedRow;
  /** The row the hooks saw; undefined when no hook ran. */
  record: Row | null | undefined;
  /** What the check refused, or null. The caller decides what a bad row costs:
   *  the bulk route fails the request, the import fails the row and goes on. */
  issues: FieldIssues | null;
}

export interface BeforeEachOptions {
  /**
   * Fill and check every row (the default).
   *
   * `false` is the UNDO path and the only caller that passes it: a restore
   * puts back history, so the rules that judge a NEW value must not judge an
   * OLD one (see {@link uncheckedForUndo}). This flag is that escape, spelled
   * where the undo route can reach it.
   */
  rules?: boolean;
  /**
   * A table with a booking limit takes its rows one at a time, each holding
   * its slot (`create` and `update`); a multi-row write to one is refused.
   * `unchecked` is the operator bringing in HISTORY — an import, an app's
   * sample data — where yesterday's bookings are not new ones to be judged.
   */
  capacity?: 'refuse' | 'unchecked' | 'judged';
  /**
   * `placed`: rows of a table that takes a resource for a time (a booking,
   * `occupies`) that the caller writes one at a time under the booking-day
   * locks it named with its own, and judges there by {@link RecordWriteService.placeBooked}
   * (the rows a hand-over carries). Not refused as a multi-row write.
   */
  booking?: 'placed';
  /**
   * Rows of a quote (a staff change tried and rolled back): no running number
   * claimed from the counter nor taken in a series, and nothing held that the
   * quote does not write. No hook runs for a quote: its caller refuses tables
   * that run one.
   */
  quote?: boolean;
}

/**
 * A multi-row write to a table whose rows each hold a slot. The slot is
 * locked and counted per row inside `create` and `update`, which a batch
 * of rows written in one statement cannot do.
 */
export class GuardedBatchError extends AppError {
  override readonly name = 'GuardedBatchError';

  constructor(table: string) {
    super(409, 'CONFLICT', `${table} limits how much of a time slot its rows take, so they are written one at a time.`, {
      reason: 'CAPACITY_ONE_AT_A_TIME',
    });
  }
}

/**
 * A multi-row write to a table whose rows move a balance kept at zero or
 * above. Each row is written, settled and checked in its own transaction.
 */
export class BalanceBatchError extends AppError {
  override readonly name = 'BalanceBatchError';

  constructor(table: string) {
    super(409, 'CONFLICT', `${table} keeps a balance that may not go below zero, so its rows are written one at a time.`, {
      reason: 'BALANCE_ONE_AT_A_TIME',
    });
  }
}

/** The row moved to another day between naming the booking lock and holding it. */
class DayMoved extends Error {}

/** A row a create stored that hands something over its first look did not see: the row is taken back, and looked at as it was stored. */
class StalePeek extends Error {
  constructor(readonly row: Row) {
    super('A row was stored that its look before the locks did not see as posting.');
  }
}

/** How a quote of a change ends: rolled back, with the row as the change would have left it. */
class UpdateQuoted extends Error {
  override readonly name = 'UpdateQuoted';

  constructor(
    readonly after: Row | null,
    readonly count: number,
  ) {
    super('quoted');
  }
}

/** The balances of the rows a write holds, per parent table, per key, as they were before it. */
type Held = Map<string, Map<string, Row>>;

/** A row a write of several statements is about to write: a changed or deleted one by its key, a new one by its values. */
export interface RowAbout {
  pk?: Row | undefined;
  values?: Row | undefined;
  /** The row as the writer just read it, in the same transaction; read by its key without it. */
  stored?: Row | undefined;
}

/**
 * The rows below a record that are written in its save: read on the write's
 * own handle, and only when they feed a total of some other row than the
 * record. Such a row is held with the rows above the record where a save of
 * the lower row alone would hold it before the record: rows of one height go
 * by their tables' names, for every writer.
 */
export interface RowsBelow {
  target: WriteTarget;
  rows: (db: Db) => Promise<readonly RowAbout[]>;
}

/** A multi-row write, for {@link RecordWriteService.inBatch}. */
export interface BatchWrite<T> {
  /** The rows as readied: a changed or deleted one by its key, a new one by its values. */
  rows: readonly RowAbout[];
  context: WriteContext;
  below?: readonly RowsBelow[] | undefined;
  /** The new rows take numbers of a series without gaps, held until they are in. */
  series?: true;
  run: (db: Kysely<SourceDatabase>) => Promise<T>;
  /** What `run` wrote, from what it returned. */
  written: (result: T) => readonly { action: WriteAction; rows: WrittenRow[] }[];
}

/** One row of a multi-row write whose turn has come, for {@link RecordWriteService.heldRow}. */
export interface RowTurn {
  action: 'update' | 'delete';
  pk: Row;
  /** The row's values, as {@link RecordWriteService.beforeEach} readied them. */
  values: CheckedRow;
  context: WriteContext;
  /** What the writer sent for the row: an import that brings a price of its own keeps it. */
  sent?: Row | undefined;
  /** Reads the row, where the writer reaches only some rows; `fetchHeld` without it. `hold`: holding it, which every turn asks for but a delete by a role that may not. */
  read?: ((hold: boolean) => Promise<Row | undefined>) | undefined;
}

export interface WrittenRow {
  record: Row;
  before: Row | null;
  /** Told the row as the whole write leaves it, inside its transaction ({@link RecordWriteService.inBatch}). */
  left?: ((record: Row) => void) | undefined;
}

/** The packs of a table's price add-on, for a place that a pack may pay for. */
export interface BookedPacks {
  /** Those of these customer keys, and those sold by these lines of the app's own. */
  held(db: Kysely<SourceDatabase>, input: { keys: readonly string[]; ids?: readonly string[] | undefined; sold?: { table: string; rows: readonly string[] } | undefined }): Promise<PackRow[]>;
  /**
   * What the add-on answers to a new row with these packs named on it by
   * whoever holds them (`holder`, a customer key): each that does not pay for
   * it, with why. Nothing is written or locked.
   */
  cover(input: { values: Row; packs: readonly string[]; holder: string }): Promise<{ id: string; reason: string; name?: string | undefined }[]>;
}

export interface RecordWriteService {
  /** The hooks in force right now. */
  readonly hooks: RecordHooks;
  /** The leave rules, on a service built with them. */
  readonly leave?: LeaveRuntime | undefined;
  /**
   * FILL + CHECK for rows written through the statements directly, with no
   * before hook in the way — the CSV import's fast path. Reports per row and
   * never throws for a bad row: a caller that writes a thousand rows decides
   * for itself whether one refusal stops the other 999.
   */
  check(
    action: WriteAction,
    target: WriteTarget,
    context: WriteContext,
    rows: readonly Row[],
    /**
     * `stored`: for a change, the row each one changes, by index (a link sent back as it stands is no change).
     * `fillsHeldRow`: a create's values worked out to fill the row a one-row table already holds (sample data's
     * `@fillEmpty`), never written as a row of their own: not refused for the row that is there.
     */
    opts?: Pick<BeforeEachOptions, 'capacity' | 'quote'> & { stored?: readonly (Row | null)[]; fillsHeldRow?: true },
  ): Promise<{ rows: (CheckedRow | null)[]; issues: (FieldIssues | null)[] }>;
  create(input: CreateRecordInput): Promise<Row>;
  /** A create with its child rows, every row or none; or a quote of one (`write-tree.ts`). */
  createTree: CreateTree;
  update(input: UpdateRecordInput): Promise<UpdateOutcome>;
  delete(input: DeleteRecordInput): Promise<number>;
  /**
   * Runs one phase of one posting for a stored row, with no change to the
   * row: a hold let go when its time has passed, a save that went through
   * while the add-on could not answer worked out at last. The same locks,
   * checks and receipts as a save that crosses the point; a phase the round
   * has already seen writes nothing. Answers what it did.
   */
  post(input: PostRecordInput): Promise<PostedOutcome[]>;
  /**
   * Work on rows of one table by statements that are no save of this service
   * (a leave run), with what each changed row hands to an add-on run on the
   * same transaction, under the same locks, as a save of that row would.
   */
  handOver<T>(input: HandOverInput<T>): Promise<T>;
  /**
   * The rules of a table's code columns as a write makes codes by them: with
   * the words a made code may not start with, read from what is installed now.
   * For a door that makes a code itself (a new link, an undo of a change of hands).
   */
  codeRules(target: WriteTarget): Promise<readonly ColumnCode[]>;
  /**
   * The packs a table's price add-on keeps, asked about for a row that is its
   * own one line. Null while the add-on is not there to be asked. Looked up
   * once, outside any transaction; `held` then reads on the handle it is given.
   */
  packsOf(target: WriteTarget, context: WriteContext): Promise<BookedPacks | null>;
  /** How a table is named in rows another manifest keeps (`<app>:<ref>`); its id when nobody made it. */
  refOf(connectionId: string, tableId: string): string;
  /**
   * Which reductions a stored order took, read off the rows kept for it —
   * what a read of the order says where a save said it. Null for a table whose
   * price rule is not live.
   */
  storedReductions(target: WriteTarget, key: unknown, opts: { locale: string; guest: boolean; tree?: readonly TreeWritten[] | undefined }): Promise<AppliedReply[] | null>;
  /**
   * A price tried on a stored order of a table whose price an add-on lowers:
   * other codes in place of its own, a buyer supposed, an offer not saved yet.
   * Reads on the pool and nothing else — no transaction, no lock, no write —
   * and the order's figures worked out in memory from the answer.
   */
  tryPrice(input: AdjustTry): Promise<AdjustTried>;
  /**
   * Told that a row's hold end was brought forward by a statement of the
   * caller's own, on `target.db` (a buyer's new hold letting the old one go):
   * what a ledger keeps for the row until that column is kept until the new
   * time too. Nothing for a table no rule of which holds until that column.
   */
  holdEndMoved(input: { target: WriteTarget; row: Row; column: string; at: string }): Promise<void>;
  /**
   * One changed row of a table that takes a resource for a time, judged by its
   * booking rule as a single update judges it, inside a write that already
   * holds the row's booking-day lock (named by the caller with its own:
   * {@link bookingLockNames}). Refused by name when the time is taken; answers
   * what the rule picks for the row (a resource "anyone" finds). A row that
   * moved to another day since the lock was named starts the write again.
   */
  placeBooked(input: { target: WriteTarget; context: WriteContext; values: Row; before: Row }): Promise<Row>;
  /**
   * The refusal deleting these rows would meet from the table's states (a
   * numbered or locked row, a sent invoice's line), or null — read before the
   * delete, so a person is told straight away rather than asked first to
   * confirm what goes with the row. The delete judges again, holding it.
   */
  deleteRefusal(target: WriteTarget, context: WriteContext, rows: readonly Row[]): Promise<AppError | null>;
  /** Whether a multi-row write needs {@link beforeEach} or {@link afterEach} at all. */
  wants(timing: HookTiming, action: WriteAction, target: WriteTarget, context: WriteContext): Promise<boolean>;
  /**
   * Before hooks for several rows, in order, before any of them is written.
   * A rejection stops the whole write. Rows that no longer exist are passed
   * through untouched; the caller reports them.
   */
  beforeEach(
    action: WriteAction,
    target: WriteTarget,
    context: WriteContext,
    rows: PlannedRow[],
    opts?: BeforeEachOptions,
  ): Promise<PreparedRow[]>;
  /**
   * After hooks for rows that were written, in order, once every parent total
   * they feed is settled. Hooks never throw.
   */
  afterEach(action: WriteAction, target: WriteTarget, context: WriteContext, rows: WrittenRow[], opts?: { settled?: boolean }): Promise<void>;
  /**
   * The one transaction of a multi-row write whose rows {@link beforeEach}
   * readied: `run` writes them through the handle it is given, and the totals
   * they feed and the rows that follow them are brought into step on it too,
   * so a stop in between leaves none of it. The parents those totals are kept
   * on are held first, as every write of a row holds them.
   *
   * A write more than `FOLLOW_BATCH_MAX` rows follow together is refused
   * before anything is written (409 `FOLLOW_TOO_MANY`), and so is, part of
   * the way, one too many of whose followers take a value of their own.
   * {@link afterEach} is told `settled` after it.
   */
  inBatch<T>(target: WriteTarget, batch: BatchWrite<T>): Promise<T>;
  /**
   * One row of a multi-row write, as it stands when its turn comes, on the
   * transaction's handle (`target.db`): held in the order a save of its own
   * holds it (what it hangs on, what its links point at, the row), and
   * `values`, which {@link beforeEach} worked out from the row as it was
   * before the transaction, worked out again from it where they read it (an
   * undo's stay as they are: they put history back). `before` is what the row really held, for the totals it moves and an
   * undo; undefined when it is gone (or `read` does not reach it), and the
   * caller then writes nothing.
   */
  heldRow(target: WriteTarget, turn: RowTurn): Promise<{ before: Row | undefined; values: CheckedRow }>;
  /**
   * The rows above `rows`, held on the transaction's handle (`target.db`)
   * before any of them is written: a write that settles inside
   * {@link transaction} calls it before it holds or writes anything, as
   * {@link inBatch} does itself: lost to another save there, the whole
   * transaction begins again.
   * The rows below a record held already are asked for by their own table
   * once more, before the first of them is written: the rest is held then.
   */
  holdAbove(target: WriteTarget, rows: readonly RowAbout[], context: WriteContext, below?: readonly RowsBelow[]): Promise<void>;
  /**
   * Whether a write to this table is told to the consent log (its app
   * declares a consent column for it, `WriteServiceOptions.people`): a path
   * that writes rows by itself (an import's chunk) then goes row by row and
   * calls {@link afterEach}, so each changed row is heard.
   */
  mirrors(target: WriteTarget): Promise<boolean>;
  /**
   * Settle the parent totals rows written without `afterEach` feed — the
   * import's fast path, a parent form's child rows. `record` is the row as
   * written (or as it was, for a delete). `cap` refuses a capped balance
   * left below zero; only a caller still inside the rows' transaction can
   * ask for it. `judged`: inside the rows' transaction, for rows
   * {@link beforeEach} has judged already: nothing is judged a second time.
   */
  settle(action: WriteAction, target: WriteTarget, rows: WrittenRow[], opts?: { cap?: boolean; judged?: boolean; /** Whose write it is: the figures its rows move are told once it has committed ({@link afterEach}). */ context?: WriteContext; statements?: FollowSpent; /** A quote's rows: rolled back, and nobody is told. */ quote?: boolean | undefined }): Promise<void>;
  /**
   * A new row prepared before its write began, its copies that follow a
   * parent (`copy.follow`) read again from the parent — held for share on
   * `db`, the write's own handle — just before it goes in: a change of the
   * parent committed since followed every row but this one, not yet written.
   * The same object when nothing moved.
   */
  followed<V extends Row>(target: WriteTarget, db: Db, values: V): Promise<V>;
  /**
   * Rows a path has just inserted itself, in the same transaction and before
   * anything else is done with them: what named their keys before is set
   * aside. `values` as they were written, `stored` as they (or their keys)
   * were read back: a row that brought its own key keeps the add-ons' rows
   * that name it. Every path that makes new rows without {@link create} calls
   * it; one that puts a row back does not.
   */
  startsNew(target: WriteTarget, values: readonly Row[], stored: readonly Row[]): Promise<void>;
  /**
   * The add-ons' rows that name rows just deleted, for {@link namedAgain}:
   * asked only where a number may be given again before an undo (SQLite, which
   * counts on from the highest number there is).
   */
  namedBy(target: WriteTarget, rows: readonly Row[]): Promise<Named[]>;
  /** Deleted rows are back, in the same transaction: what named them does again, though their number was used in between. */
  namedAgain(target: WriteTarget, rows: readonly Row[], named: readonly Named[]): Promise<void>;
  /**
   * One transaction for rows prepared by {@link beforeEach} or {@link check},
   * holding the lock of every series without gaps they take a number in until
   * it commits. A multi-row path opens its transaction here: on MySQL a named
   * lock cannot be taken inside a transaction someone else opened, and twenty
   * writers numbering inside their own would wait on each other's gap locks.
   */
  transaction<T>(
    target: WriteTarget,
    rows: readonly Row[],
    run: (db: Kysely<SourceDatabase>) => Promise<T>,
    /** Child rows the transaction will add, each with what it already knows (its parent's key, on an edit). */
    children?: readonly { target: WriteTarget; row: Row }[],
    /** Stored rows of the table the transaction will change, and to what: a page that goes live or moves is judged in it. */
    changes?: readonly { pk: Row; values: Row }[],
  ): Promise<T>;
  /**
   * Created or updated rows as their own totals left them, once `afterEach`
   * or `settle` ran: read again from the table that keeps totals on its own
   * rows, and handed back as they are from any other. What a multi-row path
   * replies with, so the caller shows the balance that is stored.
   */
  stored(target: WriteTarget, rows: readonly Row[]): Promise<Row[]>;
  /**
   * Whether a change of one stored row is settled inside its own write — it
   * prices its nights again, or other rows follow it — so a form that saves
   * it with its child rows writes both through {@link update} (with
   * `children`): judged as a change of the row on its own, then its child
   * rows' writes, rather than refused as a multi-row write.
   */
  settlesInside(target: WriteTarget, values: Row, before: Row): boolean;
}

/** Where a person is behind a write, so a move back can be asked about a paid label. */
const PAID_LABEL_ORIGINS: ReadonlySet<WriteOrigin> = new Set<WriteOrigin>(['dashboard', 'bulk', 'public', 'action', 'undo']);

/** What a create in a table kept to one row is told ({@link WriteServiceOptions.oneRow}); the dashboard says it in the reader's language. */
export const ONE_ROW_REFUSAL = "This table holds the app's settings: it has one row. Edit that row.";

/** What the rows that follow one save have come to so far: the statements made for rows with a value of their own, and the rows that followed a total. */
interface FollowSpent {
  made: number;
  rows?: number;
}

/** The figures each write's settles moved, until it commits and they are told (a write that fails tells nothing). */
const SETTLED = new WeakMap<WriteContext, SettledMove[]>();
/** The tables whose rows followed a write's, told once each when it has committed (`WriteServiceOptions.followersMoved`). */
const FOLLOWED = new WeakMap<WriteContext, Set<string>>();
/** The rows each write moved beside its own in columns no person set, until it commits and the sample lists are told. */
const ASIDE = new WeakMap<WriteContext, MovedAside[]>();
const asideOf =
  (context: WriteContext) =>
  (moved: MovedAside): void => {
    const all = ASIDE.get(context);
    if (all === undefined) ASIDE.set(context, [moved]);
    else all.push(moved);
  };
interface MovedByEffect {
  target: WriteTarget;
  rules: TableRules | null;
  effect: EffectWritten;
  /** The columns its own statement wrote. */
  set: readonly string[];
}
/** The rows each write's moves moved whose own totals the write may still settle: `after` is read again once it has. */
const EFFECTED = new WeakMap<WriteContext, MovedByEffect[]>();
const settledBy = (context: WriteContext): SettledMove[] => {
  let moves = SETTLED.get(context);
  if (moves === undefined) {
    moves = [];
    SETTLED.set(context, moves);
  }
  return moves;
};

export interface WriteServiceOptions {
  /**
   * Told once a write has committed: the rows whose announced figures its settles moved (an enrolment whose lessons
   * are all complete), each once, as a change nobody made by hand (`cause: 'settled'`). Absent: nobody is told.
   */
  /**
   * The source door (`crud/holds-source-door.ts`): a row a course's gate is held by is made, and its read columns
   * moved, from the dashboard, a bulk edit, an undo or a person's file only by a holder of the enrol right.
   */
  holdsSourceDoor?: HoldsSourceDoor | undefined;
  /**
   * A changed address a proof was made from (`crud/guardian-address.ts`): the guardian links' proofs made from the old
   * address go, in the step that tells the consent log, for every writer. A table it hears is read before a change and
   * gone through row by row, as one the consent log hears is.
   */
  addressProofs?: AddressProofs | undefined;
  /** Told once a write has committed whose followers moved (a show's tickets took its new time): each table once, never row by row. */
  followersMoved?: ((input: { connectionId: string; view: SnapshotView | undefined; tables: readonly string[] }) => void) | undefined;
  settled?: ((input: { connectionId: string; view: SnapshotView | undefined; moves: readonly SettledMove[]; context: WriteContext }) => Promise<void>) | undefined;
  /**
   * Told of each write once it has committed (`apps/sample-ledger.ts`): what Adminium itself moved on a sample row, or
   * made of one, stays the sample's. A failure there never fails the write: the row then reads as the owner's, and stays.
   */
  samples?: { written(write: SampleWrite): Promise<void> } | undefined;
  /** Read on every write, so a reload swaps the hooks for the next one. */
  hooks?: (() => RecordHooks) | undefined;
  /**
   * The listing rule (`assertListedCanOpen` in `crud/row-writes.ts`): a row
   * that lists somebody against rows of other tables lists only somebody who
   * can open them. Asked of the row as the write leaves it — a rule's write
   * step, the owner's code, a timed move, and a person's own write
   * ({@link LISTING_ORIGINS}) — and of every row an effect
   * moves, whoever's write set it off; each with what the rules filled in (a
   * stamp that copies a person in). The data routes also ask it of what a
   * person sends, before the write. A service without it asks nobody.
   */
  listings?: ((target: WriteTarget, values: Row, before: Row | null) => Promise<void>) | undefined;
  /**
   * The outbox links that let go of a table's rows as they are removed (an
   * app that writes to people about a removal: `outbox/release.ts`). Asked
   * before each delete; a service without it removes a row as the database
   * allows, and a message that names the row still stops it.
   */
  releases?: ((connectionId: string, tableId: string) => Promise<readonly ReleasedLink[]>) | undefined;
  /** The place list a town in a place column is read from; the one this server ships unless a test says otherwise. */
  places?: Places | undefined;
  /**
   * The add-ons a table's postings hand rows to: whether each rule is live
   * now, and the code that plans its rows. A server with no add-on runtime
   * has none, and a table with a live posting then refuses its writes rather
   * than be written with nothing posted.
   */
  ledgers?: LedgerRuntime | undefined;
  /**
   * A customer's key in a connection (`public-api/customer-key.ts`): what a
   * column ruled `customerKey` is written with. A service without it refuses
   * a write that would make one, rather than leave the key empty.
   */
  customerKey?: CustomerKeyOf | undefined;
  /** Whether a staff member has a second factor (`crud/second-factor.ts`): what a column ruled `secondFactor` is written with. */
  secondFactorOf?: SecondFactorOf | undefined;
  /**
   * The meta store's counters, for a column with a running number. A table
   * with one, written through a service without them, is refused rather
   * than written unnumbered.
   */
  sequences?: SequenceStore | undefined;
  /** The connection's time zone, looked up only for a table with a rule that reads a clock. */
  timezoneOf?: ((connectionId: string) => Promise<string | null>) | undefined;
  /**
   * The meta store's settings a rule reads: the connection's currency (a
   * `currency` scale, a document's currency) and an add-on's settings (a
   * default, a prefix, a start). Without one, a `currency` scale keeps 2
   * places and a fill from an add-on's setting fills nothing.
   */
  settings?: RuleSettingsStore | undefined;
  /**
   * The role slugs a writer holds (`any` for Super Admin), for a move only
   * some roles may make. Without it, such a move is refused: nobody can be
   * shown to hold the role.
   */
  rolesOf?: ((actor: WriteActor | null) => Promise<ReadonlySet<string> | 'any'>) | undefined;
  /**
   * Whether whoever writes could change a row of another table themselves,
   * for a move that hands a value over to it (`crud/mover.ts`). Without it,
   * such a move is refused: nobody can be shown to have the right.
   */
  moverMayChange?: MoverMayChange | undefined;
  /** Whether a signed-in person may read a row (`mover.ts`): who may name a voucher that has no holder. Absent, nobody may. */
  personReads?: PersonReads | undefined;
  /**
   * Whether something after the write compares a table's rows before and
   * after (an app's email queued when a column changes to a value): an
   * update of it then reads the stored row first, so the event carries it.
   */
  watched?: ((connectionId: string, tableId: string) => Promise<boolean>) | undefined;
  /**
   * What the connection's data role may write in a table
   * (`ConnectionManager.tablePrivileges`), for a target that does not carry
   * it. Every write reads it — an import, an automation step, the public API,
   * a child row — so a column the role may not write is refused when sent and
   * never filled, whichever door the write came through.
   */
  rights?: ((connectionId: string, tableId: string) => Promise<TablePrivileges | null>) | undefined;
  /**
   * Which files a write may name in a column that holds files
   * (`files/column-judge.ts`). Without it a write may keep or clear what such
   * a column holds and name no new file: nothing here can vouch for one.
   */
  files?: FileColumnJudge | undefined;
  /**
   * What is known of stored files (their type and size), by id: what a
   * design check hands an add-on of the files a design holds, never their
   * bytes. Without it every file is handed in as not there.
   */
  fileFacts?: ((ids: readonly string[]) => Promise<ReadonlyMap<string, FileFact>>) | undefined;
  /**
   * The people an app declares (`people/declared.ts`): which of a table's
   * columns is the address, the consent and the opt-out mark (`tableOf`, read
   * by DECIDE on a table with a strict stamp), and what the consent log
   * hears of a row written (`written`): a staff change of a consent column,
   * a public tick (`people/consent-writes.ts`). Told after the statement, in
   * the same write, before its after hooks. Without it a mark is never set
   * and nothing is told.
   */
  people?: PeopleWrites | undefined;
  /**
   * Whether a table's rows are Adminium's own record, written by Adminium
   * alone (a forms add-on's answers and the files they hold,
   * `forms/files.ts`): a person's create or change of one is refused
   * whichever door it came through (a save, a bulk change, a file brought
   * in, a rule's step, an API key). Reads and deletes are let through.
   * Without it, no table is.
   */
  ownRecords?: ((connectionId: string, tableId: string) => Promise<boolean>) | undefined;
  /**
   * Whether an installed app or add-on keeps a table to ONE row: its settings
   * table, or a table its settings are read from (`oneRowTables` in
   * `@adminium/manifest`). A create there is refused while the table holds a
   * row, and a batch of more than one row is refused outright, whoever writes
   * and whichever door it came through (a save, a tree, a file brought in, a
   * rule's step, an API key): a second row would make the readers disagree on
   * which row is the settings. Without it, no table is. `askedJustNow`, as
   * for {@link landingPages}: {@link ownRecords} read what is installed on
   * this write a moment before.
   */
  oneRow?: ((connectionId: string, tableId: string, askedJustNow?: boolean) => Promise<boolean>) | undefined;
  /**
   * Whether a table's rows are Adminium's own record that no person removes
   * either (a chat add-on's conversations, messages and choices): a person's
   * delete of one is refused whichever door it came through (a single
   * delete, a bulk delete, a rule's step, an API key). Only Adminium's own
   * paths remove them (the keeping sweep, a person's erasure), outside this
   * service. Without it, no table is.
   */
  sealedRecords?: ((connectionId: string, tableId: string) => Promise<boolean>) | undefined;
  /**
   * Whether a table is a landing pages add-on's pages table, whose publish
   * the engine seals (`landing/seal.ts`): a write that makes a page live or
   * writes its published copy leaves a copy that parses whole, carries no
   * mark of the assistant's and sits at an allowed address no other page holds; the engine
   * says when it was published; the assistant publishes nothing. Without it,
   * no table is sealed.
   *
   * Asked once per write, never once per row. `askedJustNow` is true when
   * {@link ownRecords} was asked about the same table on this write a moment
   * before (a person's write), so what is installed was read then and need
   * not be read again.
   */
  landingPages?: ((connectionId: string, tableId: string, askedJustNow?: boolean) => Promise<boolean>) | undefined;
  /**
   * The format the install that owns a landing pages table writes its pages
   * in (`landing/format.ts`): at 2 the seal converts a version 1 write and
   * holds a publish to the site format. Without it, every table is format 1.
   */
  landingFormat?: ((connectionId: string, tableId: string) => Promise<LandingFormat>) | undefined;
  /**
   * Whether a table is a reviews add-on's reviews or totals (`reviews/tables.ts`):
   * a person creates neither, changes a review's state, hide reason and reply
   * alone and one at a time, and every change of a review's state moves the
   * totals in its own transaction. Without it, no table is.
   */
  reviewTables?: ((connectionId: string, tableId: string, askedJustNow?: boolean) => Promise<{ kind: 'reviews' | 'totals'; tables: ReviewTables } | null>) | undefined;
  /**
   * A forms add-on's forms table, and which of its quizzes have attempts
   * (plan 92, LA4): a form an attempt was drawn from keeps its published
   * copy and its kind, and is not deleted, by any writer but the quiz door.
   * Without it, no form is held.
   */
  quizForms?: QuizFormsJudge | undefined;
  /**
   * A review about to be published, by anyone, read on the write's own
   * handle: throws while its app's site shows no reviews, and for a review
   * taken private (`reviews/publish.ts`).
   */
  reviewPublish?: ((view: SnapshotView, db: Db, review: Row) => Promise<void>) | undefined;
  /**
   * Whether a table is a payable's payments table, and which of its columns
   * name a payment taken online (`payments/payment-rows.ts`). A row that
   * carries the reference is the provider's record: no person, key, rule or
   * stranger creates, changes or deletes it, whichever door they came
   * through; only the payment itself writes it, and a refund changes it. The
   * reference and the service it was taken by are never filled by anyone
   * else, on any row. A payment a person recorded by hand (cash, a card on
   * the counter's own terminal) is theirs, as before. Without it, no table is
   * guarded.
   */
  paymentRows?: ((target: Pick<WriteTarget, 'connectionId' | 'view' | 'table'>) => Promise<PaymentRowRule | null>) | undefined;
  /** What a change of a paid record does in its own save: a move that gives money back is written down before it is kept. Null for any other change. */
  refundNote?: ((target: Pick<WriteTarget, 'connectionId' | 'view' | 'table'>, context: WriteContext, stored: Row, values: Row, effect?: boolean) => Promise<InSave | null>) | undefined;
  /**
   * Whether a payment for one row is on its way now — the service processing
   * it, or Adminium writing it down (`payments/in-flight.ts`): what a move
   * that says `requires.noPaymentInFlight` is refused by, whoever writes.
   * Without it, no payment is known of and no move is refused for one.
   */
  /** The empty columns of a locked row its held document waits for (`documents/held-open.ts`). */
  heldOpen?: ((target: Pick<WriteTarget, 'connectionId' | 'table'>, row: Row) => Promise<ReadonlySet<string>>) | undefined;
  paymentInFlight?: ((target: Pick<WriteTarget, 'connectionId' | 'table'>, row: Row) => Promise<boolean>) | undefined;
  /**
   * The leave rules (`leave/save.ts`), late-bound: they need the outbox. A
   * service built without them refuses a person's leave write (501), and
   * never writes the row bare.
   */
  leave?: (() => LeaveRuntime | undefined) | undefined;
  /** A person's move back or to cancelled on a row with a paid shipping label: refuses it (`shipping/order-guard.ts`). */
  paidLabelMove?: ((target: Pick<WriteTarget, 'connectionId' | 'table'>, context: Pick<WriteContext, 'origin' | 'request'>, row: Row, from: string, to: string) => Promise<void>) | undefined;
}

/** What {@link WriteServiceOptions.paymentRows} says of a payable's payments table, or of an app's refund table. */
export interface PaymentRowRule {
  /** The column Adminium writes each online payment's attempt id into: a row with it filled is a payment taken online. Null on a refund table alone. */
  reference: string | null;
  /** The columns only Adminium fills, on any row: the reference, the service the payment was taken by, a refund's stamps. */
  engineOnly: readonly string[];
  /**
   * Whether a stored row was taken online: by a payment service's attempt recorded into it (`payments/taken-online.ts`).
   * Absent: a filled reference that is not Payments' own `hand_…` says so.
   */
  takenOnline?: ((stored: Row) => Promise<boolean>) | undefined;
  /**
   * A table where the app keeps refunds as rows: a row that sends money
   * back (`sendsMoney`, the mapping's `when`) is made only by someone who may
   * refund (`mayRefund`), so a cashier who may write the table cannot move
   * money; it is checked before the write commits. `notSent`: Adminium's
   * stamp says that its money never went, or came back.
   */
  refund?: { notSent: (row: Row) => boolean; sendsMoney: (row: Row) => boolean; mayRefund: (context: WriteContext) => Promise<boolean> } | undefined;
  /**
   * An app that keeps recording a payment to some of its staff (`payments/record-right.ts`): whether the writer may make,
   * change or delete this row. `before` is null for a new one, `after` for one that goes.
   */
  mayRecord?: ((context: WriteContext, before: Row | null, after: Row | null) => Promise<boolean>) | undefined;
}

/** Whether a write may make or change a payment taken online: the payment itself, and an app's own sample or seed rows. */
export function mayWritePayments(context: Pick<WriteContext, 'origin' | 'stamps'>): boolean {
  return context.origin === 'payment' || (context.origin === 'import' && context.stamps !== 'left-out');
}

/** The row a multi-row change names by its own key columns, as it stands; null when the values carry no whole key. */
async function fetchMatched(target: Pick<WriteTarget, 'db' | 'table'>, values: Row): Promise<Row | null> {
  const keys = target.table.primaryKey;
  if (keys.length === 0 || keys.some((column) => !filledValue(values[column]))) return null;
  return (await fetchByPk(target.db, target.table, Object.fromEntries(keys.map((column) => [column, values[column]])))) ?? null;
}

/** The reference a payment recorded by hand in Payments carries (`routes/payments/panel.ts`): never an online payment's. */
export const HAND_REFERENCE_PREFIX = 'hand_';

function filledValue(value: unknown): boolean {
  return value !== null && value !== undefined && !(typeof value === 'string' && value.trim() === '');
}

/**
 * Whether a write is Adminium's own (and so may write a table only it
 * writes): a stranger's answer at a door Adminium draws (`public`: a form,
 * a chat; never one through a public API key, which is the stranger's own
 * write), the undo of a person's delete (the row as it was), a ledger's or a
 * payment's row, and an app's sample or seed rows (`import` that brings
 * history, not a person's file, which stamps what it leaves out).
 */
export function writtenByAdminium(context: Pick<WriteContext, 'origin' | 'stamps' | 'publicKey'>): boolean {
  switch (context.origin) {
    case 'public':
      return context.publicKey === undefined;
    case 'undo':
    case 'ledger':
    case 'payment':
    case 'shipping':
    case 'membership':
    case 'quiz':
      return true;
    case 'import':
      return context.stamps !== 'left-out';
    default:
      return false;
  }
}

/** What the write service asks of the people an app declares (see {@link WriteServiceOptions.people}). */
export interface PeopleWrites {
  tableOf(target: WriteTarget): Promise<PeopleOfTable | null>;
  written?(write: PeopleWrite): Promise<void>;
  /** Whether an app's public entry draws a box for texts whose column is on this table (`people/consent-writes.ts`). */
  textBoxesOn?(target: WriteTarget): Promise<boolean>;
  /**
   * Whether a public tick that asks for confirmation (`consent.confirm`) is
   * held on this database now: `true` always, `by-country` by the business's
   * country. Without it, every tick that asks is held.
   */
  holdsTick?(connectionId: string, tick: PublicConsentTick): Promise<boolean>;
}

/** How many times a create whose generated code collided is tried again. */
const CODE_RETRIES = 4;
/** How often the totals of rows kept already are added up, where another writer holds them at that moment. */
const SETTLE_TRIES = 6;

/**
 * The writers the service asks the listing rule of, on the row as it will be
 * written (`listings`): a rule's write step and a timed move (`automation`),
 * the owner's code (`hook`, `action`), and a person's own write through the
 * data routes (`dashboard`, `bulk`) — judged there on what they sent, and
 * here again on the row as its rules filled it, so a stamp that puts a
 * person in a listing's person column is judged too. An import has its own
 * judge (`data-io/import-judge.ts`), an undo puts history back, and a guest
 * names no staff member. The rows an effect moves are asked whoever wrote.
 */
const LISTING_ORIGINS: ReadonlySet<WriteOrigin> = new Set(['automation', 'hook', 'action', 'dashboard', 'bulk']);

/**
 * Run `insert` so a refusal leaves the transaction usable: Postgres aborts a
 * whole transaction on a failed statement, so inside one the attempt runs
 * under a savepoint. Outside a transaction, and on the other two engines, a
 * failed INSERT leaves nothing to undo.
 */
async function underSavepoint<T>(target: WriteTarget, insert: () => Promise<T>): Promise<T> {
  if (target.dialect !== 'postgres' || !target.db.isTransaction) return insert();
  await sql`savepoint adminium_code`.execute(target.db);
  try {
    const out = await insert();
    await sql`release savepoint adminium_code`.execute(target.db);
    return out;
  } catch (error) {
    await sql`rollback to savepoint adminium_code`.execute(target.db);
    throw error;
  }
}

/**
 * The refusal a failed check raises. It travels the caller's own `mapError`
 * when there is one, because the surfaces disagree about how much a refusal
 * may say: the dashboard wants the column named, and the public API must not
 * name it — `details.fields` would tell an anonymous caller which columns are
 * required and which enum values exist, a membership oracle `refuseWrite`
 * exists to prevent.
 */
function refusal(fields: FieldIssues): ValidationFailedError {
  return new ValidationFailedError('Some values were refused.', { fields });
}

/**
 * Text no engine keeps alike (U+0000, `unstorableText`), judged on the values
 * as the caller sent them, before FILL reads anything with them — a copy
 * looked up by a key holding one would reach Postgres, and be refused there
 * as a 500, before CHECK ever saw it. CHECK judges it again after the hooks.
 */
function earlyIssues(target: WriteTarget, values: Row): FieldIssues | null {
  return unstorableText(values, target.table.columns, target.dialect);
}

/** A time of day as minutes since midnight: `09:30`, `9:30`, a database's `09:30:00`; null for anything else. */
function clockMinutes(value: unknown): number | null {
  const found = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?$/.exec(String(value).trim());
  return found === null ? null : Number(found[1]) * 60 + Number(found[2]) + Number(found[3] ?? 0) / 60;
}

/** A calendar day (`2026-10-22`) as a count of days, so a span of days is a sum. */
function dayNumber(day: string | null): number | null {
  if (day === null) return null;
  const ms = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(ms) ? null : Math.round(ms / 86_400_000);
}

/**
 * One side of a bound as a number to compare: a day as a count of days, a
 * number as itself, a time of day as minutes. Text is read by what it holds
 * (a time of day, else a date), or as the other side was (`want`). Null for a
 * value that is none of these: the column's own check is the one to refuse it.
 */
function comparable(
  kind: DateBound['kind'],
  value: unknown,
  /** A date's day, or a moment's where the venue is ({@link dayAtVenue}): the same for both sides. */
  day: (value: unknown) => string | null,
  want?: 'day' | 'number' | 'clock',
): { kind: 'day' | 'number' | 'clock'; value: number } | null {
  if (kind === 'number') {
    const n = typeof value === 'bigint' ? Number(value) : typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    return Number.isFinite(n) ? { kind: 'number', value: n } : null;
  }
  if (kind === 'time' || (kind === 'text' && (want === 'clock' || (want === undefined && clockMinutes(value) !== null)))) {
    const minutes = clockMinutes(value);
    return minutes === null ? null : { kind: 'clock', value: minutes };
  }
  const days = dayNumber(day(value));
  return days === null ? null : { kind: 'day', value: days };
}

function refuseEarly(target: WriteTarget, action: 'create' | 'update', values: Row, mapError: ((error: unknown) => never) | undefined): void {
  refuseUngrantedColumns(target.rights, target.table, action, Object.keys(values));
  const issues = earlyIssues(target, values);
  if (issues === null) return;
  const error = refusal(issues);
  if (mapError !== undefined) mapError(error);
  throw error;
}

/** What DECIDE needs to know about a write. */
function decideContext(target: WriteTarget, context: WriteContext, now: Date, zone: string | undefined, people: Pick<DecideContext, 'optOut' | 'settings'> = {}): DecideContext {
  return {
    ...people,
    db: target.db,
    dialect: target.dialect,
    table: target.table,
    origin: context.origin,
    actor: context.actor,
    now,
    zone,
    claimed: context.claimed ?? null,
    proved: context.adjust?.proved,
    relations: target.view?.model?.relations,
    rights: target.rights,
    stamps: context.stamps,
    timetable: context.timetable,
  };
}

/**
 * Text a rule keeps trimmed, or trimmed and in lower case (an address), or
 * as a code (upper case, no spaces or dashes). The same object when nothing
 * changes. An import reads a file's cells through it too, so a line is
 * matched on the value its row would hold.
 */
/**
 * The formulas a row works out from its running numbers — an order's number
 * as it is typed (`number_code`, a join over `number`), kept as a code — and
 * a function that works them out on the row once its numbers are written:
 * a counted number when it is claimed, a number without gaps at its INSERT
 * (`gapless.ts`). Worked out before then they read no number at all. Null
 * for a table with none.
 */
export function formulasAfterNumbers(rules: TableRules | null): ((row: Row) => Row) | null {
  if (rules === null) return null;
  const numbers = [...(rules.gapless ?? []), ...(rules.sequences ?? [])].flatMap((sequence) => [sequence.column, ...(sequence.format === undefined ? [] : [sequence.format.column])]);
  const formulas = numbers.length === 0 ? [] : touchedFormulas(rules.formulas ?? [], numbers);
  if (formulas.length === 0) return null;
  // A money formula over a number is no formula anyone writes: the connection's currency is not read for it.
  return (row) => ({ ...row, ...evaluateAll(formulas, row, rules.currencyColumn, null) });
}

export function normalizeText(rules: TableRules | null, values: Row): Row {
  let out: Row | null = null;
  for (const { column, how } of rules?.normalizes ?? []) {
    const value = values[column];
    if (typeof value !== 'string') continue;
    const next = normalizedText(how, value);
    if (next === value) continue;
    out ??= { ...values };
    out[column] = next;
  }
  return out ?? values;
}

/**
 * The values without the columns Adminium stamps: a fingerprint, when
 * something happened and who did it — its own record of a write, never the
 * writer's. Two kinds stay open: a date worked out from another (a due date
 * the desk may move later), and a `byOrigin` word with no staff word (staff
 * say it themselves; a guest never does) — unless the stamp is `strict`. An
 * import keeps what it brings (a strict stamp's is refused in `decide.ts`).
 */
function withoutStamped(rules: TableRules | null, values: Row, origin: WriteOrigin): Row {
  if (origin === 'import' || origin === 'undo') return values;
  const guest = origin === 'public';
  const kept = (stamp: { set: unknown; strict?: true }): boolean => {
    // A strict stamp keeps nothing a writer sends, whatever it writes.
    if (stamp.strict === true) return false;
    const set = stamp.set;
    if (typeof set !== 'object' || set === null) return false;
    if ('addDays' in set || 'addWorkingDays' in set) return !guest;
    // A deadline or a hold's end staff may move by hand (a reminder that gives a day more); the stamp wins when it fires.
    if ('addMinutes' in set || 'deadline' in set) return !guest;
    if ('byOrigin' in set) return !guest && (set as { byOrigin: { staff?: string } }).byOrigin.staff === undefined;
    return false;
  };
  const dropped = [...(rules?.stamps ?? []).filter((stamp) => !kept(stamp)), ...(rules?.seals ?? [])].map((stamp) => stamp.column);
  if (!dropped.some((column) => Object.prototype.hasOwnProperty.call(values, column))) return values;
  const out = { ...values };
  for (const column of dropped) delete out[column];
  return out;
}

/**
 * The values without a band's link (`column.band`): Adminium picks it from
 * the number it places, so what any writer sends for it — a form, a bulk
 * edit, a rule, an add-on — is dropped. History keeps its own: an import and
 * an undo bring the link as it was.
 */
function withoutBanded(rules: TableRules | null, values: Row, origin: WriteOrigin, linkFill = false): Row {
  if (origin === 'import' || origin === 'undo') return values;
  // A link matched by columns of the row (`column.linkBy`) is Adminium's too; its fill job carries the pick itself.
  const matched = linkFill ? values : withoutMatched(rules?.linkBys ?? [], values);
  const bands = rules?.bands ?? [];
  if (bands.length === 0) return matched;
  if (!bands.some((band) => Object.prototype.hasOwnProperty.call(matched, band.column))) return matched;
  const out = { ...matched };
  for (const band of bands) delete out[band.column];
  return out;
}

/** Two refusals as one: a column named twice keeps its first issue. */
function mergeIssues(a: FieldIssues | null, b: FieldIssues | null): FieldIssues | null {
  if (a === null) return b;
  if (b === null) return a;
  return { ...b, ...a };
}

export function createWriteService(opts: WriteServiceOptions = {}): RecordWriteService {
  const current = (): RecordHooks => opts.hooks?.() ?? NO_RECORD_HOOKS;

  /** A person's create or change of a table only Adminium writes ({@link WriteServiceOptions.ownRecords}): refused, by name. */
  const refuseOwnRecords = async (target: Pick<WriteTarget, 'connectionId' | 'table' | 'view'>, context: WriteContext): Promise<void> => {
    if (writtenByAdminium(context)) return;
    // A connected calendar's busy times: swapped in by the sync alone, whoever is asking.
    if (isKeptBusyTable(target.view, target.table.id)) throw new ForbiddenError('Only Adminium writes and removes these rows.', 'TABLE_FORBIDDEN', { table: target.table.id, reason: 'adminium-keeps' });
    if (opts.ownRecords === undefined) return;
    if (!(await opts.ownRecords(target.connectionId, target.table.id))) return;
    const sealed = (await opts.sealedRecords?.(target.connectionId, target.table.id)) === true;
    throw new ForbiddenError(sealed ? 'Only Adminium writes these rows. You can read them.' : 'Only Adminium writes these rows. You can read and delete them.', 'TABLE_FORBIDDEN', { table: target.table.id, reason: 'adminium-writes' });
  };

  /**
   * A create of `count` rows in a table kept to one row ({@link WriteServiceOptions.oneRow}): refused while the
   * table holds a row, read through the write's own handle, and refused outright for more than one.
   */
  const refuseSecondRow = async (target: Pick<WriteTarget, 'connectionId' | 'table' | 'db'>, context: WriteContext, count: number): Promise<void> => {
    if (opts.oneRow === undefined || count === 0) return;
    if (!(await opts.oneRow(target.connectionId, target.table.id, opts.ownRecords !== undefined && !writtenByAdminium(context)))) return;
    const held = count > 1 || (await target.db.selectFrom(target.table.id).select(sql<number>`1`.as('one')).limit(1).executeTakeFirst()) !== undefined;
    if (held) throw new ConflictError(ONE_ROW_REFUSAL, 'ONE_ROW_TABLE', { table: target.table.id });
  };

  /** A person's delete of a table only Adminium removes rows from ({@link WriteServiceOptions.sealedRecords}): refused, by name. */
  const refuseSealedDelete = async (target: Pick<WriteTarget, 'connectionId' | 'table' | 'view'>, context: WriteContext): Promise<void> => {
    if (writtenByAdminium(context)) return;
    if (isKeptBusyTable(target.view, target.table.id)) throw new ForbiddenError('Only Adminium writes and removes these rows.', 'TABLE_FORBIDDEN', { table: target.table.id, reason: 'adminium-keeps' });
    if (opts.sealedRecords === undefined) return;
    if (!(await opts.sealedRecords(target.connectionId, target.table.id))) return;
    throw new ForbiddenError('Only Adminium writes and removes these rows. You can read them.', 'TABLE_FORBIDDEN', { table: target.table.id, reason: 'adminium-keeps' });
  };

  /**
   * A change of a quiz's published copy or kind, or a delete of it, once an
   * attempt was drawn from it: refused for every writer but the quiz door,
   * the Super Admin's own hand included (`quizzes/keys.ts`). A row named by
   * no key (a pre-check before the rows are read) is judged when they are.
   */
  const refuseQuizFormChange = async (
    target: Pick<WriteTarget, 'connectionId' | 'table'>,
    context: WriteContext,
    action: 'update' | 'delete',
    rows: readonly { match?: Row | null | undefined; values?: Row | undefined; stored?: Row | null | undefined }[],
  ): Promise<void> => {
    if (opts.quizForms === undefined || context.origin === 'quiz' || rows.length === 0) return;
    const forms = await opts.quizForms.formsTable(target.connectionId, target.table.id);
    if (forms === null) return;
    const keys: string[] = [];
    for (const row of rows) {
      if (action === 'update') {
        const changes = QUIZ_HELD_FORM_COLUMNS.some((column) => row.values !== undefined && column in row.values && (row.stored === null || row.stored === undefined || !sameStored(row.values[column], row.stored[column])));
        if (!changes) continue;
      }
      const key = row.stored?.[forms.key] ?? row.match?.[forms.key];
      if (key !== undefined && key !== null) keys.push(String(key));
    }
    if (keys.length === 0) return;
    const held = await opts.quizForms.attempted(target.connectionId, forms.addOn, keys);
    if (held.length === 0) return;
    throw new ConflictError(
      action === 'delete' ? 'Students have taken this quiz: it is kept. Close it instead.' : 'Students have taken this quiz: its questions, key and kind stay as they are. Close it, or make a copy.',
      'QUIZ_HAS_ATTEMPTS',
      { table: target.table.id, forms: held },
    );
  };

  /** Which reviews table a target is, if any ({@link WriteServiceOptions.reviewTables}). */
  // A person's write has just asked {@link refuseOwnRecords}, which read what is installed: asked again of that read.
  const reviewKindOf = async (target: Pick<WriteTarget, 'connectionId' | 'table'>, context: WriteContext) =>
    opts.reviewTables === undefined ? null : await opts.reviewTables(target.connectionId, target.table.id, opts.ownRecords !== undefined && !writtenByAdminium(context));

  /** A person's create of a review, or a write of many reviews at once: refused, by name (`reviews/tables.ts`). */
  const refuseReviewWrite = async (target: Pick<WriteTarget, 'connectionId' | 'table'>, context: WriteContext, action: 'create' | 'bulk' | 'delete'): Promise<void> => {
    if (opts.reviewTables === undefined || writtenByAdminium(context) || action === 'delete') return;
    const reviewed = await reviewKindOf(target, context);
    if (reviewed !== null) refusePersonReviewWrite(target.table.id, reviewed.kind, action);
  };

  /**
   * After a write that made or removed reviews as Adminium (sample rows, a
   * file brought in with its stamps): the add-on's totals worked out again
   * from the published reviews. A person's write never makes or removes one.
   */
  const recountAfter = async (target: Pick<WriteTarget, 'connectionId' | 'view' | 'db' | 'dialect' | 'table'>, context: WriteContext): Promise<void> => {
    if (opts.reviewTables === undefined || !writtenByAdminium(context)) return;
    const reviewed = await reviewKindOf(target, context);
    if (reviewed?.kind !== 'reviews') return;
    const reviews = target.view.linkTable(reviewed.tables.reviews);
    const totals = target.view.linkTable(reviewed.tables.totals);
    if (reviews !== null && totals !== null) await recountTotals(target.db, target.dialect, reviews, totals);
  };

  /**
   * A change of a review, written with the totals it moves: in one transaction
   * (the caller's, else its own), the review read and locked first, the
   * totals moved after, a review hidden only with its reason.
   */
  const reviewTotalled = <T>(target: Pick<WriteTarget, 'view' | 'table' | 'dialect' | 'committedReads'>, reviewed: { kind: 'reviews' | 'totals'; tables: ReviewTables } | null, pk: Record<string, unknown>, write: (db: Db) => Promise<T>): ((db: Db) => Promise<T>) => {
    if (reviewed?.kind !== 'reviews') return write;
    const totals = target.view.linkTable(reviewed.tables.totals);
    return (db) =>
      withNamedLocks(
        { db, dialect: target.dialect, ...(target.committedReads === true ? { committedReads: true as const } : {}) },
        [],
        async (trx) => {
          let read = trx.selectFrom(target.table.id).selectAll();
          for (const [column, value] of Object.entries(pk)) read = read.where(trx.dynamic.ref(column), '=', value as never);
          const before = ((await (target.dialect === 'sqlite' ? read : read.forUpdate()).executeTakeFirst()) as Row | undefined) ?? null;
          const result = await write(trx);
          const after = (await fetchByPk(trx, target.table, pk)) ?? null;
          hiddenHasReason(target.table.id, after);
          if (opts.reviewPublish !== undefined && after?.['state'] === 'published' && before?.['state'] !== 'published') await opts.reviewPublish(target.view, trx, after);
          if (totals !== null) await applyTotals(trx, target.dialect, totals, before, after);
          return result;
        },
        { openTransaction: 'run' },
      );
  };

  /** The public ticks a write held for their confirmation: what the consent log is told of the row says so. */
  const heldTicks = new WeakSet<PublicConsentTick>();

  /**
   * A PUBLIC TICK HELD FOR ITS CONFIRMATION (`publicAccess[].consent.confirm`).
   * A stranger's write through the tick's own table that turns its column on
   * writes it off instead, on every path (a create, a tree, a change, a batch),
   * so nothing that reads the column (an outbox's `onCreate`, a rule, the
   * declared consent column's own mirror) takes it for a yes before the person
   * clicks the link in the mail. A change keeps a yes the row already holds:
   * there is nothing to ask. The tick is marked held, and the consent log
   * hears of it as one to confirm (`people/consent-writes.ts`).
   */
  const holdTick = async (action: WriteAction, target: Pick<WriteTarget, 'connectionId' | 'table'>, context: WriteContext, values: Row, stored: () => Promise<Row | null>): Promise<Row> => {
    const tick = context.consentTick;
    if (action === 'delete' || context.origin !== 'public' || tick === undefined || tick.confirm === undefined || tick.means !== 'yes' || tick.table !== target.table.id) return values;
    if (!Object.hasOwn(values, tick.column) || booleanOf(values[tick.column]) !== true) return values;
    if (opts.people?.holdsTick !== undefined && !(await opts.people.holdsTick(target.connectionId, tick))) return values;
    if (action === 'update') {
      const row = await stored();
      if (row !== null && booleanOf(row[tick.column]) === true) return values;
    }
    heldTicks.add(tick);
    return { ...values, [tick.column]: false };
  };

  /**
   * A write of a landing page, sealed ({@link WriteServiceOptions.landingPages}):
   * the values it may write, with when the page was published set by the
   * engine, or its refusal. Whatever door the write came through; the
   * assistant's door is told apart by the request it carries.
   */
  const sealLanding = async (action: WriteAction, target: Pick<WriteTarget, 'connectionId' | 'table' | 'db'>, context: WriteContext, given: Row, stored: () => Promise<Row | null>, seals?: boolean): Promise<Row> => {
    // Every write's given values pass here first: a public tick held for its confirmation leaves its column off.
    const values = await holdTick(action, target, context, given, stored);
    if (action === 'delete' || !(seals ?? (await sealsLanding(action, target, context)))) return values;
    const column = target.table.columns.get('published_at');
    // Where the page stands is judged again with the write, under its lock ({@link movesPages}).
    return sealLandingWrite({
      action,
      table: target.table.id,
      values,
      stored,
      assistant: context.request?.assistantVia != null,
      format: (await opts.landingFormat?.(target.connectionId, target.table.id)) ?? 1,
      now: () => (column === undefined ? new Date().toISOString() : renderNow(column, new Date())),
      slugTaken: (slug, own) => landingSlugHeld(target.db, target.table, slug, own),
    });
  };

  /**
   * Whether a write is one the landing seal judges: asked once for a write of
   * many rows. A person's write has just asked {@link refuseOwnRecords}, which
   * read what is installed, so the judge need not read it again.
   */
  const sealsLanding = async (action: WriteAction, target: Pick<WriteTarget, 'connectionId' | 'table'>, context: WriteContext): Promise<boolean> => {
    if (action === 'delete' || opts.landingPages === undefined) return false;
    return opts.landingPages(target.connectionId, target.table.id, opts.ownRecords !== undefined && !writtenByAdminium(context));
  };

  /** Whether a row of the table other than `own` holds the slug, read through `db`. */
  const landingSlugHeld = async (db: Db, table: WriteTarget['table'], slug: string, own: Row | null): Promise<boolean> => {
    const keys = table.primaryKey;
    const holders = (await db
      .selectFrom(table.id)
      .select(keys.map((key) => db.dynamic.ref(key)))
      .where((eb) => eb(db.dynamic.ref('slug'), '=', slug))
      .limit(2)
      .execute()) as Row[];
    return holders.some((holder) => own === null || !keys.every((key) => String(holder[key]) === String(own[key])));
  };

  /**
   * A write that moves a page's address, or puts one live or takes one off, is made under a named lock of its pages
   * table (`landing/seal.ts`), and judged once more there, each page as it stands by then: whoever comes second finds
   * what the first left. Null for any other write. Two pages of one write cannot take one address either.
   */
  const movesPages = async (target: Pick<WriteTarget, 'connectionId' | 'table' | 'db' | 'dialect'>, rows: readonly { pk?: Row | undefined; values?: Row | undefined }[]): Promise<{ locks: NamedLock[]; judge: (db: Db) => Promise<void> } | null> => {
    const { table } = target;
    if (opts.landingPages === undefined || !table.columns.has('slug') || !table.columns.has('published')) return null;
    const moving = rows.flatMap(({ pk, values }) => (values !== undefined && movesAddress(values) ? [{ pk, values }] : []));
    if (moving.length === 0 || !(await opts.landingPages(target.connectionId, table.id, true))) return null;
    return {
      // MySQL takes a name only before a transaction opens: inside somebody else's the pages are judged without it.
      locks: target.dialect === 'mysql' && inTransaction(target.db) ? [] : [{ name: landingAddressLockName(target.connectionId, table.id), busy: 'WRITE_CONFLICT' }],
      judge: async (db) => {
        const taken = new Set<string>();
        for (const { pk, values } of moving) {
          const stored = pk === undefined ? null : ((await fetchByPk(db, table, pk)) ?? null);
          // Gone meanwhile: nothing is written, and the write says so itself.
          if (pk !== undefined && stored === null) continue;
          const slug = liveAddressOf(table.id, values, stored);
          if (slug === null) continue;
          if (taken.has(slug) || (await landingSlugHeld(db, table, slug, stored))) slugTakenRefusal(table.id);
          taken.add(slug);
        }
      },
    };
  };

  /** A single row's write, under the lock {@link movesPages} names. A quote judges and waits for nobody. */
  const addressLocked = <T>(target: Pick<WriteTarget, 'dialect' | 'committedReads'>, pages: Awaited<ReturnType<typeof movesPages>>, write: (db: Db) => Promise<T>, quote = false): ((db: Db) => Promise<T>) => {
    if (pages === null) return write;
    return (db) =>
      withNamedLocks(
        { db, dialect: target.dialect, ...(target.committedReads === true ? { committedReads: true as const } : {}) },
        quote ? [] : pages.locks,
        async (trx) => {
          await pages.judge(trx);
          return write(trx);
        },
        { openTransaction: 'run' },
      );
  };

  /**
   * A payment taken online, refused to everyone but the payment itself
   * ({@link WriteServiceOptions.paymentRows}): its row is neither made, changed
   * nor deleted, and nobody fills the columns that say a payment was taken
   * online. `stored` reads the row as it stands, for a change or a delete; a
   * reference is written once and never changes, so the read cannot race it.
   */
  const refusePaymentRows = async (
    action: WriteAction,
    target: Pick<WriteTarget, 'connectionId' | 'view' | 'table'>,
    context: WriteContext,
    rows: readonly { values: Row; stored: () => Promise<Row | null> }[],
  ): Promise<void> => {
    if (opts.paymentRows === undefined || mayWritePayments(context) || rows.length === 0) return;
    const rule = await opts.paymentRows(target);
    if (rule === null) return;
    for (const row of rows) {
      if (action !== 'delete') {
        const column = rule.engineOnly.find((one) => filledValue(row.values[one]));
        if (column !== undefined) {
          throw new ForbiddenError(`Only Adminium fills ${column}: it names a payment taken online.`, 'TABLE_FORBIDDEN', { table: target.table.id, reason: 'payment-column', column });
        }
      }
      // A refund row that sends money back: only someone who may refund makes one, or turns one into one.
      if (rule.refund !== undefined && action !== 'delete') {
        const before = action === 'create' ? null : await row.stored();
        const after = { ...(before ?? {}), ...row.values };
        const sends = rule.refund.sendsMoney(after) && (before === null || !rule.refund.sendsMoney(before));
        if (sends && !(await rule.refund.mayRefund(context))) {
          throw new ForbiddenError('Sending money back needs the right to refund payments.', 'PAYMENT_REFUND_NOT_ALLOWED', { table: target.table.id });
        }
      }
      if (rule.mayRecord !== undefined) {
        const before = action === 'create' ? null : await row.stored();
        if (!(await rule.mayRecord(context, before, action === 'delete' ? null : { ...(before ?? {}), ...row.values }))) {
          throw new ForbiddenError('Only some roles may record a payment here.', 'PAYMENT_RECORD_NOT_ALLOWED', { table: target.table.id });
        }
      }
      if (action === 'create' || rule.reference === null) continue;
      const stored = await row.stored();
      // A payment recorded by hand in Payments carries a reference too (`hand_<key>`, its retry key): it stays a person's.
      const reference = stored === null ? null : stored[rule.reference!];
      const online = stored === null ? false : rule.takenOnline !== undefined ? await rule.takenOnline(stored) : filledValue(reference) && !String(reference).startsWith(HAND_REFERENCE_PREFIX);
      if (online) {
        throw new ForbiddenError('This payment was taken online. Only a refund changes it.', 'TABLE_FORBIDDEN', { table: target.table.id, reason: 'online-payment' });
      }
    }
  };

  /**
   * What DECIDE reads of the people a table holds: its opt-out mark, looked up
   * only for a table with a strict stamp (every other table costs nothing).
   */
  const peopleDecide = async (rules: TableRules | null, target: WriteTarget, context: WriteContext): Promise<Pick<DecideContext, 'optOut' | 'settings'>> => {
    // The settings a stamp reads (a working week, a cut-off), as every other rule reads them.
    const reader = settingsReaderOn(opts.settings, target.connectionId);
    const settings = reader === undefined ? {} : { settings: reader };
    if (opts.people === undefined || !(rules?.stamps ?? []).some((stamp) => stamp.strict === true)) return settings;
    const declared = await opts.people.tableOf(target);
    if (declared?.optOutMark == null) return settings;
    return { ...settings, optOut: { column: declared.optOutMark, email: declared.email, shown: context.optOut?.shown === true, carried: context.optOut?.carried ?? null } };
  };

  /**
   * The working-day stamps that wait for the formulas (a ready-by counted in
   * days a formula works out), worked out on the row as the formulas leave
   * it (`decide.ts`). The same object for a table with none.
   */
  /** The tables whose rows followed the write's, told now it has committed — once each, however many rows moved. */
  const tellFollowed = (target: WriteTarget, context: WriteContext): void => {
    const tables = FOLLOWED.get(context);
    if (tables === undefined) return;
    FOLLOWED.delete(context);
    opts.followersMoved?.({ connectionId: target.connectionId, view: target.view, tables: [...tables] });
  };

  /** The rows the write moved beside its own, told to the sample lists now it has committed: nobody changed them by hand. */
  const tellAside = async (target: WriteTarget, context: WriteContext): Promise<void> => {
    const aside = ASIDE.get(context);
    if (aside === undefined) return;
    ASIDE.delete(context);
    await tellSamples(target, context, { aside });
  };

  /**
   * What the write's settles moved of an announced figure, told now it has
   * committed — each row once, then forgotten. `said`: rows whose own change
   * was told, so what is left to tell is what moved since the row as told.
   * `made`: rows the save made, told as new rows (`shown`: as it left them).
   */
  const tellSettled = async (target: WriteTarget, context: WriteContext, rows: { said?: readonly SavedRow[]; made?: readonly SavedRow[]; shown?: boolean } = {}): Promise<void> => {
    tellFollowed(target, context);
    await tellAside(target, context);
    const moves = SETTLED.get(context);
    if (moves === undefined || moves.length === 0) return;
    SETTLED.delete(context);
    if (opts.settled === undefined) return;
    const said = new Map((rows.said ?? []).map((row) => [savedRowId(row), row]));
    const made = new Set((rows.made ?? []).map(savedRowId));
    const told = mergedMoves(moves).flatMap((move): SettledMove[] => {
      const id = savedRowId(move);
      const own = said.get(id);
      if (own !== undefined) return own.row === undefined ? [] : [{ ...move, was: Object.fromEntries(Object.keys(move.was).map((column) => [column, own.row![column]])) }];
      const isNew = move.made === true || made.has(id);
      // A new record's total of no rows is nothing, or none: no move of either to the other.
      return isNew ? [{ ...move, was: { ...move.was, ...move.unfed }, made: true, ...(move.shown === true || rows.shown === true ? { shown: true as const } : {}) }] : [move];
    });
    if (told.length > 0) await opts.settled({ connectionId: target.connectionId, view: target.view, moves: told, context });
  };

  /**
   * A row whose figures this save's settles moved AND a posting of it moved
   * or wrote is told by the posting (`ledgers/announce.ts`), once: from the
   * figures as the settles found them. Before the save is announced, which
   * tells the postings.
   */
  const handToPostings = (context: WriteContext, postings: readonly PostedOutcome[] | undefined): void => {
    const moves = SETTLED.get(context);
    if (moves !== undefined && moves.length > 0 && postings !== undefined && postings.length > 0) SETTLED.set(context, toldByPostings(moves, postings));
  };

  /** A committed write, told to the sample lists — before anybody else hears of it, so a mail or a rule knows a sample row for one. */
  const tellSamples = async (target: WriteTarget, context: WriteContext, done: Pick<SampleWrite, 'created' | 'changed' | 'effects' | 'postings' | 'aside'>): Promise<void> => {
    if (opts.samples === undefined || target.view === undefined) return;
    await opts.samples.written({ connectionId: target.connectionId, view: target.view, db: target.db, dialect: target.dialect, context, ...done }).catch(() => undefined);
  };

  const daysAfterFormulas = async (rules: TableRules | null, action: WriteAction, target: WriteTarget, context: WriteContext, values: Row, before: Row | null, clock: WriteClock, zone: string | undefined): Promise<Row> =>
    hasStampsAfterFormulas(rules) ? stampsAfterFormulas(rules, action, values, before, decideContext(target, context, stampNow(clock), zone, await peopleDecide(rules, target, context))) : values;

  /** Whether the consent log hears of writes to this table: its consent column, or a public tick on it. */
  const mirrored = async (target: WriteTarget, context?: WriteContext): Promise<boolean> => {
    if ((await opts.addressProofs?.hears(target)) === true) return true;
    if (opts.people?.written === undefined) return false;
    if (context?.consentTick !== undefined && context.consentTick.table === target.table.id) return true;
    if (context?.textConsentTicks?.some((tick) => tick.table === target.table.id) === true) return true;
    if ((await opts.people.tableOf(target))?.consent != null) return true;
    // A column a public box for texts writes: a staff change of it is told to the text consent log.
    return (await opts.people.textBoxesOn?.(target)) === true;
  };

  /** A row written, told to the consent log (a staff change of a consent column, a public tick): after the statement, before the after hooks. */
  const toldPeople = async (action: WriteAction, target: WriteTarget, context: WriteContext, record: Row | null, before: Row | null): Promise<void> => {
    // An address a guardian link's proof was made from, changed: that proof goes first, in the same step.
    if (action === 'update' && record !== null && before !== null) await opts.addressProofs?.written({ target, context, record, before });
    if (opts.people?.written === undefined || action === 'delete' || record === null) return;
    const tick = context.consentTick;
    const tickHeld = tick !== undefined && tick.table === target.table.id && heldTicks.has(tick);
    await opts.people.written({ action, target, context, record, before, ...(tickHeld ? { tickHeld } : {}) });
  };

  const rulesOf = (target: WriteTarget): TableRules | null => {
    const rules = tableRulesFor(target);
    // The table an installed add-on keeps its discount codes in: no code there starts as a voucher's or a card's does — typed or made.
    const reserved = target.view === undefined || target.table.table === undefined ? null : (opts.ledgers?.reservedStarts?.(target.view, target.table) ?? null);
    if (reserved === null) return rules;
    const codes = rules?.codes?.map((code) => (code.column === reserved.column ? { ...code, avoid: reserved.words } : code));
    return { ...(rules ?? { fills: [], checks: [] }), reservedStarts: reserved, ...(codes === undefined ? {} : { codes }) };
  };

  /**
   * What is installed, read again before a write to a table that keeps codes:
   * whether it is an add-on's table of discount codes is asked of what is
   * installed NOW — never of what this process last happened to load. Any
   * other table costs nothing here.
   */
  const freshCodes = async (target: WriteTarget): Promise<void> => {
    const plain = tableRulesFor(target);
    if ((plain?.codes?.length ?? 0) > 0 || (plain?.normalizes ?? []).some((one) => one.how === 'code')) await opts.ledgers?.refresh?.();
  };

  /** The target with the role's grants on it, looked up when it came without them. */
  const withRights = async (target: WriteTarget): Promise<WriteTarget> =>
    target.rights !== undefined || opts.rights === undefined
      ? target
      : { ...target, rights: await opts.rights(target.connectionId, target.table.id) };

  /**
   * The columns a write's totals will write in other rows — each parent's
   * total, the formulas that read it and the balances beside it, and every
   * row they climb into — refused by name before the first statement when the
   * connection's role may not write them. Left to the database, the refusal
   * would come at the settle and name only a table.
   */
  const refuseUngrantedChain = async (target: WriteTarget, rollups: readonly RollupInto[]): Promise<void> => {
    if (rollups.length === 0 || opts.rights === undefined) return;
    for (const [table, columns] of chainColumns(rollups)) {
      const rights = table === target.table.id && target.rights !== undefined ? target.rights : await opts.rights(target.connectionId, table);
      refuseUngrantedColumns(rights, { id: table }, 'update', [...columns]);
    }
    // And the copies that follow one of those totals.
    for (const [table, columns] of chainFollowers(rollups)) refuseUngrantedColumns(await opts.rights(target.connectionId, table), { id: table }, 'update', [...columns]);
  };

  /** The connection's currency, read at most once per write, and only when a `currency` scale asks for it. */
  const currencyFor = (target: WriteTarget): CurrencyOf => {
    let memo: Promise<string | null> | undefined;
    return () => (memo ??= opts.settings?.currency(target.connectionId) ?? Promise.resolve(null));
  };

  /** Whether any scale of the table is a currency's, so the connection's currency may be needed. */
  const readsCurrency = (rules: TableRules | null): boolean =>
    (rules?.scales ?? []).some((s) => s.scale === 'currency') || (rules?.formulas ?? []).some((f) => f.scale === 'currency');

  /**
   * PRICE, then FORMULA: a price by the night worked out (`crud/per-night.ts`),
   * then the scaled decimals rounded and the touched formulas worked out, over
   * the stored row (an update) with the values over it.
   */
  const formulate = async (rules: TableRules | null, action: WriteAction, target: WriteTarget, values: Row, stored: Row | null, origin?: WriteOrigin, named?: true): Promise<Row> => {
    if (rules === null || action === 'delete') return values;
    const currency = currencyFor(target);
    const priced = await priceValues(rules, action, target.db, values, stored, { origin, currency, named });
    const worked = workOut(rules, action, priced, stored, readsCurrency(rules) ? await currency() : null);
    // A band over a formula of the row is picked from the worked-out number, and the formulas over its copies worked out again.
    const banded = action === 'create' || action === 'update' ? await bandsAfterFormulas(target.db, rules, action, worked, stored, currency) : worked;
    // Whether the row's person has a second factor: Adminium's, worked out from who the row names.
    return withSecondFactors(rules, action, lastFours(rules, action, keyCustomers(rules, action, target, banded)), opts.secondFactorOf, (column, on) => {
      const facts = target.table.columns.get(column);
      return facts === undefined ? on : normalizeWriteValue(facts, on);
    });
  };

  /**
   * A customer's key, made from the address beside it: on a create, and on
   * any change that writes the address. Worked out here, after every hook and
   * with the formulas, because no writer's value for it is kept — a key is
   * Adminium's alone to write. An empty address has no key.
   */
  const keyCustomers = (rules: TableRules | null, action: WriteAction, target: WriteTarget, values: Row): Row => {
    const keys = (rules?.customerKeys ?? []).filter((key) => action === 'create' || Object.prototype.hasOwnProperty.call(values, key.of));
    if (keys.length === 0) return values;
    const keyOf = opts.customerKey;
    // A wiring fault, never a refusal a person can act on: a row saved with no key would be counted as nobody's.
    if (keyOf === undefined) throw new Error(`${target.table.name} keeps a customer key, and this write service was built without the function that makes one.`);
    const out = { ...values };
    for (const key of keys) {
      const address = values[key.of];
      out[key.column] = typeof address === 'string' && address.trim() !== '' ? keyOf(target.connectionId, address) : null;
    }
    return out;
  };

  const fill = (
    rules: TableRules | null,
    action: WriteAction,
    target: WriteTarget,
    context: WriteContext,
    values: Row,
    now: Date,
  ): Row => {
    const out = normalizeText(
      rules,
      withoutStamped(
        rules,
        withoutBanded(
          rules,
          withoutReadOnly(
            rules,
            fillRow(rules, action, values, {
              dialect: target.dialect,
              now,
              actor: context.actor,
              ...(target.rights == null || action === 'delete'
                ? {}
                : { granted: (column: string) => columnGranted(target.rights, column, action) }),
            }),
            context.origin,
            context.stamps,
          ),
          context.origin,
          context.linkFill === true,
        ),
        context.origin,
      ),
    );
    // A new document starts in its first state.
    const states = rules?.states;
    if (action !== 'create' || states === undefined || Object.prototype.hasOwnProperty.call(out, states.column)) return out;
    return { ...out, [states.column]: states.initial };
  };

  /** The venue's zone for a table whose rules read a clock; undefined for every other. */
  async function zoneFor(rules: TableRules | null, target: WriteTarget): Promise<string | undefined> {
    // A stamp of the venue's date: `today`, or `today` as one side's word of a `byOrigin` stamp (a client's approval day).
    const saysToday = (set: unknown): boolean =>
      set === 'today' || (typeof set === 'object' && set !== null && 'byOrigin' in set && Object.values((set as { byOrigin: Record<string, unknown> }).byOrigin).includes('today'));
    // …and a moment read as a day: a date kept on one side of it, or counted from it.
    const moment = (type: string | undefined): boolean => type === 'timestamp' || type === 'timestamptz';
    const typeOf = (column: string): string | undefined => target.table.columns.get(column)?.logicalType;
    const boundsDay = (bound: DateBound): boolean =>
      bound.notAfter === 'today' ||
      (bound.kind === 'date' && [bound.notBefore, bound.notAfter].some((side) => typeof side === 'object' && (moment(typeOf(bound.column)) || moment(side.through === undefined ? typeOf(side.column) : side.through.type))));
    const readsDay = (rules?.stamps ?? []).some((stamp) => saysToday(stamp.set) || countsFromMoment(stamp, target.table)) || (rules?.bounds ?? []).some(boundsDay);
    // A move waiting for a time, a late or timed move, a stamp worked out from a moment: all read the venue's clock.
    const readsClock = statesReadClock(rules?.states, rules?.stamps) || (rules?.codeLookups?.length ?? 0) > 0;
    // A row that posts into a ledger: the add-on's code is told what day it is where the venue is (a batch's last day).
    const posts = (rules?.postings?.length ?? 0) > 0 || (rules?.asLine?.length ?? 0) > 0 || (rules?.linePostings?.length ?? 0) > 0;
    if (!posts && rules?.capacity === undefined && rules?.capacityRules === undefined && rules?.capacityOwners === undefined && rules?.booking === undefined && (rules?.venueLocal?.length ?? 0) === 0 && !readsDay && !readsClock) return undefined;
    return target.timezone ?? (await opts.timezoneOf?.(target.connectionId)) ?? 'UTC';
  }

  /**
   * Values kept on one side of others (`column.bounds`): a date never later
   * than today on the venue's calendar, never earlier than another date — the
   * row's own, or the row a foreign key points at, read through the write's
   * own handle — or later than it moved by so many days (a cover lasts a year
   * at most); a number against a number (warm below stale); a time of day
   * against another (work starts before it ends); a new row's moment not in
   * the past (`notBefore: 'now'`, on a create only, to the minute).
   *
   * History is not judged where it says what happened: an import brings in
   * the dates it brings (a payment dated before its invoice, a day already
   * past), and an undo puts a row back as it was. What is no history — a
   * number against a number, a time of day against another, a span of days —
   * is judged on an import too: a file cannot bring in warm above stale.
   *
   * A refusal names the column, and the other one too when it is of the same
   * row (`out-of-range` on both), so a form shows the pair.
   */
  async function boundIssues(
    rules: TableRules | null,
    action: WriteAction,
    target: WriteTarget,
    context: WriteContext,
    values: Row,
    stored: Row | null,
  ): Promise<FieldIssues | null> {
    if ((rules?.bounds?.length ?? 0) === 0 || action === 'delete' || context.origin === 'undo') return null;
    const history = context.origin === 'import';
    let issues: FieldIssues | null = null;
    const refuse = (column: string) => {
      issues ??= {};
      issues[column] ??= { code: 'out-of-range' };
    };
    const row = { ...(stored ?? {}), ...values };
    const zone = (await zoneFor(rules, target)) ?? 'UTC';
    const typeOf = (column: string) => target.table.columns.get(column)?.logicalType;
    /** The other side's value: this row's, or the one the link points at, read through the write's own handle. */
    const otherValue = async (side: DateBoundSide): Promise<unknown> => {
      if (side.through === undefined) return row[side.column];
      const key = row[side.through.via];
      if (key === null || key === undefined) return null;
      const found = (await target.db
        .selectFrom(side.through.table)
        .select(sql<unknown>`${sql.ref(side.column)}`.as('value'))
        .where((eb) => eb(target.db.dynamic.ref(side.through!.key), '=', key))
        .executeTakeFirst()) as { value?: unknown } | undefined;
      return found?.value;
    };
    const sent = (column: string) => Object.prototype.hasOwnProperty.call(values, column);
    const sides = (bound: DateBound) =>
      [bound.notBefore === 'now' ? undefined : bound.notBefore, bound.notAfter === 'today' ? undefined : bound.notAfter].filter((side): side is DateBoundSide => side !== undefined);
    /** The columns of this row a side reads: its link, and what its conditions look at. */
    const reads = (side: DateBoundSide) => [
      ...(side.through === undefined ? [side.column] : [side.through.via]),
      ...(side.when ?? []).map((c) => c.column),
      ...(Array.isArray(side.strict) ? side.strict.map((c) => c.column) : []),
    ];
    for (const bound of rules!.bounds!) {
      const value = row[bound.column];
      if (value === null || value === undefined || value === '') continue;
      // A new row's moment, not in the past: on a create, never one that brings history. To the minute: a form filled at 14:30 is sent a little after.
      if (bound.notBefore === 'now' && action === 'create' && !history) {
        const at = instantOf(value);
        const now = (context.occurredAt ?? new Date()).getTime();
        if (at !== null && at < now - 60_000) refuse(bound.column);
      }
      // Judged when the value is written, and when what it is bounded by changes (a payment moved to another invoice, a credit's kind).
      if (!sent(bound.column) && !sides(bound).some((side) => reads(side).some(sent))) continue;
      const own = comparable(bound.kind, value, (v) => dayAtVenue(typeOf(bound.column), v, zone));
      if (own === null) continue;
      // Today is history's to say: an import brings in a payment as it came.
      if (bound.notAfter === 'today' && !history && own.kind === 'day' && own.value > dayNumber(venueClock(new Date(), zone).day)!) {
        refuse(bound.column);
        continue;
      }
      for (const [side, below] of [[bound.notBefore === 'now' ? undefined : bound.notBefore, true] as const, [bound.notAfter === 'today' ? undefined : bound.notAfter, false] as const]) {
        if (side === undefined) continue;
        // A date against a date is history an import keeps; a number, a time of day and a span of days are not.
        if (history && own.kind === 'day' && side.days === undefined) continue;
        if (!(side.when ?? []).every((condition) => holds(condition, row))) continue;
        const raw = await otherValue(side);
        if (raw === null || raw === undefined || raw === '') continue;
        const other = comparable(bound.kind, raw, (v) => dayAtVenue(side.through === undefined ? typeOf(side.column) : side.through.type, v, zone), own.kind);
        if (other === null || other.kind !== own.kind) continue;
        const limit = other.kind === 'day' && side.days !== undefined ? other.value + side.days : other.value;
        const strict = side.strict === true || (Array.isArray(side.strict) && side.strict.every((condition) => holds(condition, row)));
        const refused = below ? (strict ? own.value <= limit : own.value < limit) : strict ? own.value >= limit : own.value > limit;
        if (!refused) continue;
        refuse(bound.column);
        if (side.through === undefined) refuse(side.column);
      }
    }
    return issues;
  }

  /**
   * Links that may name only some rows (`column.linkable`): a new row's link,
   * or one this change moves, names a row of the linked table that meets the
   * rule's conditions — a price-list line still offered. It is the data's own
   * rule, not a permission: judged for every writer and on every door but an
   * undo (which puts back a row as it was), an import and sample data
   * included, and read on the linked row as it stands, through the write's
   * own handle. A link left as the row holds it (sent back unchanged, or not
   * sent) is not judged again: a line naming a price retired since keeps it
   * while its other columns change. An empty link names nothing, and a key
   * that names no row at all is the foreign key's to refuse, so a refusal here
   * tells nothing a row that is not there would not. Refused as the field's
   * `not-allowed`, naming nothing of the linked row. `refused` is what the
   * columns' own checks said of the values.
   */
  async function linkableIssues(rules: TableRules | null, action: WriteAction, target: WriteTarget, context: WriteContext, values: Row, stored: Row | null, refused: FieldIssues | null): Promise<FieldIssues | null> {
    if ((rules?.linkable?.length ?? 0) === 0 || action === 'delete' || context.origin === 'undo') return null;
    let issues: FieldIssues | null = null;
    const samePair = (pair: LinkableSame, a: unknown, b: unknown): boolean => (pair.number === undefined ? sameValue(a, b) : sameNumber(a, b, pair.number === 'exact', pair.places));
    /** Whether this write sets a column to something other than what the row holds. */
    const moves = (column: string): boolean => Object.prototype.hasOwnProperty.call(values, column) && (stored === null || !sameValue(values[column], stored[column]));
    for (const rule of rules!.linkable!) {
      // A value refused for itself is compared with nothing: the write is refused as it is, and the value may be anything.
      if (refused !== null && [rule.column, ...rule.same.map((pair) => pair.own)].some((column) => refused[column] !== undefined)) continue;
      // Judged when the link moves; with `same`, also when what the row's side reads moves (a visit moved to another deal).
      if (!moves(rule.column) && !rule.same.some((pair) => moves(pair.own) && !(stored !== null && pair.far === undefined && samePair(pair, values[pair.own], stored[pair.own])))) continue;
      const value = Object.prototype.hasOwnProperty.call(values, rule.column) ? values[rule.column] : stored?.[rule.column];
      if (value === null || value === undefined || value === '') continue;
      if (rule.unresolved === true) {
        (issues ??= {})[rule.column] = { code: 'not-allowed' };
        continue;
      }
      // A value that could never be a key is not asked of the database (Postgres answers it with an error): the column's own check refuses it.
      if (!couldBeKey(rule.keyType, value)) continue;
      const read = [...new Set([...rule.where.map((condition) => condition.column), ...rule.same.map((pair) => pair.column)])];
      const found = (await target.db
        .selectFrom(rule.table)
        .select(read.map((column) => sql.ref(column).as(column)) as never)
        .where((eb) => eb(target.db.dynamic.ref(rule.key), '=', value))
        .limit(1)
        .executeTakeFirst()) as Row | undefined;
      if (found === undefined) continue;
      let meets = rule.where.every((condition) => holds(condition, found));
      // Each pair: the named row's column holds what the written row holds, as the write leaves it. An empty side matches nothing.
      // A create that leaves the row's side out is stored with the column's database default there, so it is judged with it.
      for (const pair of rule.same) {
        if (!meets) break;
        const defaulted = action === 'create' && !Object.prototype.hasOwnProperty.call(values, pair.own) && pair.ownDefault !== undefined ? { [pair.own]: pair.ownDefault } : {};
        const ours = await sameSideOf(target, pair, { ...defaulted, ...(stored ?? {}), ...values });
        const theirs = found[pair.column];
        meets = ours !== null && theirs !== null && theirs !== undefined && theirs !== '' && samePair(pair, ours, theirs);
      }
      if (!meets) (issues ??= {})[rule.column] = { code: 'not-allowed' };
    }
    return issues;
  }

  /**
   * The written row's side of a `same` pair: its own column, or the column of
   * the row a link of it names, read as it stands through the write's own
   * handle. Null when it is empty, when the link is empty or names no row.
   */
  async function sameSideOf(target: WriteTarget, pair: LinkableSame, row: Row): Promise<unknown> {
    const own = row[pair.own];
    if (own === null || own === undefined || own === '') return null;
    if (pair.far === undefined) return own;
    if (!couldBeKey(pair.far.keyType, own)) return null;
    const far = (await target.db
      .selectFrom(pair.far.table)
      .select(sql.ref(pair.far.column).as('value') as never)
      .where((eb) => eb(target.db.dynamic.ref(pair.far!.key), '=', own))
      .limit(1)
      .executeTakeFirst()) as { value?: unknown } | undefined;
    const value = far?.value;
    return value === null || value === undefined || value === '' ? null : value;
  }

  /**
   * Columns that hold files (`column.file`): a write names only a file its
   * writer uploaded and no record holds yet, of a kind the column takes and
   * no larger than it allows (`files/column-judge.ts`). Every writer and
   * every door but an undo; a door with no person behind it names no new
   * file at all. A file the row already held in that column is not judged
   * again. A page's file column is judged as well, through a person's door.
   */
  async function fileIssues(action: WriteAction, target: WriteTarget, context: WriteContext, values: Row, stored: Row | null): Promise<FieldIssues | null> {
    if (action === 'delete' || context.origin === 'undo') return null;
    const write = { connectionId: target.connectionId, table: target.table, origin: context.origin, actor: context.actor ?? null, values, stored, minted: context.minted, held: context.held };
    return (opts.files ?? NO_NEW_FILES).judge(write);
  }

  /** CHECK, then the dates a rule keeps within dates; the caller's own refusal when there is one. */
  /**
   * A link into an add-on's table has no foreign key behind it, so it is
   * judged here, on every way of writing the row but history (an import, an
   * undo), which keeps what it names: a value for a link whose add-on is not
   * there for this table is refused outright; one that names no row there is
   * the column's own issue.
   */
  async function linkIssues(rules: TableRules | null, action: WriteAction, target: WriteTarget, context: WriteContext, values: Row, mapError?: ((error: unknown) => never) | undefined, stored?: Row | null): Promise<FieldIssues | null> {
    if (action === 'delete' || context.origin === 'import' || context.origin === 'undo') return null;
    const inert = inertLinkWritten(rules, values, stored);
    if (inert !== null) {
      const error =
        opts.ledgers?.pausedFor?.(target.view, target.table, inert.addOn) === true
          ? addOnOff({ column: inert.column })
          : new PostingRefusedError('The add-on this links to is not here for this table, so the link cannot be filled.', { reason: 'add-on-unavailable', column: inert.column });
      if (mapError !== undefined) mapError(error);
      throw error;
    }
    // A code typed on an order nobody would price: refused, never taken in silence at the full price.
    const typed = adjuster.inertCode(target, rules, values, stored);
    if (typed !== null) {
      const error = typed.off
        ? addOnOff({ column: typed.column })
        : new PostingRefusedError('The add-on that reads this code is not here for this table, so the code cannot be taken.', { reason: 'add-on-unavailable', column: typed.column });
      if (mapError !== undefined) mapError(error);
      throw error;
    }
    return softLinkIssues(target.db, rules, values);
  }

  /**
   * The place and area columns this write gives, each as its column keeps it
   * (`geo/values.ts`), and the ones refused. Null when the write gives none:
   * every other table pays one look at its columns.
   */
  async function geoValues(target: WriteTarget, values: Row): Promise<{ values: Row; issues: FieldIssues | null } | null> {
    let out: Row | null = null;
    let issues: FieldIssues | null = null;
    for (const [name, column] of target.table.columns) {
      if (column.geo === undefined || !Object.prototype.hasOwnProperty.call(values, name)) continue;
      const judged = column.geo === 'place' ? await placeValueOf(values[name], opts.places ?? defaultPlaces()) : areaValueOf(values[name]);
      out ??= { ...values };
      if (judged.ok) out[name] = judged.value;
      else (issues ??= {})[name] = { code: judged.code };
    }
    return out === null ? null : { values: out, issues };
  }

  async function checkAllOrThrow(
    rules: TableRules | null,
    action: WriteAction,
    target: WriteTarget,
    context: WriteContext,
    values: Row,
    stored: Row | null,
    mapError: ((error: unknown) => never) | undefined,
  ): Promise<CheckedRow> {
    const judged = judgedBy(rules, target, context);
    // A place and an area are made alike before anything judges or stores them, whoever wrote them.
    const geo = action === 'delete' ? null : await geoValues(target, values);
    if (geo !== null) values = geo.values;
    // A leave policy's days a year below its country's floor, said in plain words.
    const allowance = allowanceRefusal(target, action, values, stored);
    const own = checkRow(judged, action, values, { dialect: target.dialect, stored, columns: target.table.columns });
    // The record of money already moved: a rule of the app (what a column takes, what it asks for beside it, who may change it, and when) judges what is
    // still to be done, never what was. A value the column cannot hold is the database's to refuse.
    if (passedBy(context) !== undefined) return brand(values);
    const issues = mergeIssues(
      mergeIssues(mergeIssues(mergeIssues(geo?.issues ?? null, allowance?.fields ?? null), own), await boundIssues(rules, action, target, context, values, stored)),
      mergeIssues(
        mergeIssues(await linkIssues(rules, action, target, context, values, mapError, stored), action === 'delete' ? null : reservedIssue(rules, values)),
        mergeIssues(await linkableIssues(rules, action, target, context, values, stored, own), await fileIssues(action, target, context, values, stored)),
      ),
    );
    if (issues !== null) {
      const error = allowance === null ? refusal(issues) : new ValidationFailedError(allowance.reason, { fields: issues });
      if (mapError !== undefined) mapError(error);
      throw error;
    }
    // When, and by whom, a column may change: what the guards read of the stored row is held by the statement too.
    const guarded = await judgeChangeGuards(rules, action, target, context, values, stored);
    if (guarded.refusal !== null) {
      if (mapError !== undefined) mapError(guarded.refusal);
      throw guarded.refusal;
    }
    const held = guarded.expect === null ? values : attachExpect(values, guarded.expect);
    // What the check read of the stored row goes with the values, for the statement to hold it to.
    return brand(attachRequiredGuards(held, requiredGuards(judged, action, values, stored)));
  }

  /**
   * The code columns a server action's update renews (`context.renewing`), or undefined: only an `action` write's own code columns.
   * What an add-on answered is judged by no lock either (`answers/columns.ts`): a part used up is told to the job it was used on.
   */
  function renewingCodes(action: WriteAction, target: WriteTarget, context: WriteContext): readonly string[] | undefined {
    if (context.origin === 'answer') return answerColumns(tableRulesFor(target));
    if (action !== 'update' || context.origin !== 'action' || context.renewing === undefined) return undefined;
    const codes = context.renewing.filter((column) => target.table.table?.columns.some((candidate) => candidate.name === column && candidate.code !== undefined) === true);
    return codes.length === 0 ? undefined : codes;
  }

  /** Whether any move of the table is refused while a payment for its row is on its way. */
  function waitsForNoPayment(rules: TableRules): boolean {
    return Object.values(rules.states?.moves ?? {}).some((moves) => moves.some((move) => typeof move === 'object' && move.requires?.noPaymentInFlight === true));
  }

  /**
   * What a checked row carries to its statement: the guard a document's
   * states judge it by (whether it is history, the writer's roles, the
   * columns this write's own rules decided), and the fingerprints it seals.
   * The outbox's own writes and an undo carry no guard: the outbox keeps its
   * own moves, and an undo on a table tied to states is refused before it
   * gets here.
   */
  async function carryRules(
    rules: TableRules | null,
    action: WriteAction,
    target: WriteTarget,
    context: WriteContext,
    values: CheckedRow,
    stored: Row | null,
    clock: WriteClock,
  ): Promise<CheckedRow> {
    if (rules === null || context.origin === 'undo') return values;
    if (action === 'update' && target.table.table?.newcomer !== undefined) refuseSoldAlone(target.table, 'update', values, stored, context);
    const history = context.origin === 'import';
    let out: Row = values;
    // A server action's new code for a row's own link: judged by no lock (the guard says which columns), on any table a lock reaches.
    const renewing = renewingCodes(action, target, context);
    // The record of money already moved: judged by no lock either, on any table a lock reaches.
    const moneyMoved = action !== 'delete' && passedBy(context) !== undefined;
    // The outbox's own writes keep their own moves — on the outbox's own table only.
    if ((tiedToStates(target.table) || renewing !== undefined || moneyMoved) && !isOutboxWrite(context, target.table.id)) {
      const roleMoves = Object.values(rules.states?.moves ?? {}).some((moves) => moves.some((move) => typeof move === 'object' && move.roles !== undefined));
      // An import's move of a row already there is a move like anyone's: its roles too.
      const roles = action === 'update' && roleMoves ? ((await opts.rolesOf?.(context.actor ?? null)) ?? new Set<string>()) : new Set<string>();
      // Only what this write's rules really wrote is theirs: a stamp that fired and gave nothing is not.
      const decided = [
        ...(rules.stamps ?? [])
          .filter((stamp) => stampFires(stamp, action, values, stored) && stampYields(stamp, context.origin, context.claimed ?? null))
          .map((stamp) => stamp.column),
        ...(rules.seals ?? []).filter((stamp) => stampFires(stamp, action, values, stored)).map((stamp) => stamp.column),
        ...(rules.formulas ?? []).map((formula) => formula.column),
        ...renewedColumns(values),
      ];
      out = attachGuard(out, {
        history,
        roles,
        decided,
        clock,
        ...(history ? { created: createdBy(context) } : {}),
        ...(target.table.table?.book === undefined && target.table.table?.bookList === undefined ? {} : { booked: throughBookDoor(context) }),
        zone: await zoneFor(rules, target),
        origin: context.origin,
        ...(atTheDesk(context) ? { by: { userId: context.actor?.kind === 'user' ? context.actor.id : null } } : {}),
        ...(action === 'update' && !history && opts.heldOpen !== undefined && rules.states?.lock !== undefined ? { heldOpen: (row: Row) => opts.heldOpen!(target, row) } : {}),
        declared: context.declared,
        // A move's or a changed link's effects; a new row's move of its parent (`moveOnCreate`) or of the earlier rows it supersedes, made the same way.
        effect:
          (action === 'update' && (rules.states?.effects?.length ?? 0) > 0) || (action === 'create' && !history && movesOnCreate(target.table))
            ? effectWriter(target, context, clock)
            : undefined,
        ...(action === 'update' && !history && handsOver(target.table) ? { giving: givingWriter(target, context, clock) } : {}),
        ...(renewing === undefined ? {} : { renewing }),
        ...(moneyMoved ? { moneyMoved } : {}),
        // A move that waits for no payment on its way asks, on the row as held.
        ...(action === 'update' && opts.paymentInFlight !== undefined && waitsForNoPayment(rules)
          ? { paymentInFlight: (row: Row) => opts.paymentInFlight!(target, row) }
          : {}),
        // A person's move, wherever it was made. A move Adminium makes itself has nobody to answer the question.
        ...(action === 'update' && !history && context.declared === undefined && opts.paidLabelMove !== undefined && PAID_LABEL_ORIGINS.has(context.origin)
          ? { paidLabelMove: (row: Row, from: string, to: string) => opts.paidLabelMove!(target, context, row, from, to) }
          : {}),
      });
    }
    const seals = history || action === 'delete' ? [] : (rules.seals ?? []).filter((stamp) => stampFires(stamp, action, values, stored));
    if (seals.length > 0) out = attachSeals(out, { view: target.view, stamps: seals, currency: await currencyFor(target)() });
    return brand(out);
  }

  /** The same, with what a change of the row does in its own save: a move that gives money back is written down there (`payments/refund-notes.ts`). */
  async function carry(
    rules: TableRules | null,
    action: WriteAction,
    target: WriteTarget,
    context: WriteContext,
    values: CheckedRow,
    stored: Row | null,
    clock: WriteClock,
    /** A move another row's move makes: what this row adds up may be settled after it. */
    effect = false,
  ): Promise<CheckedRow> {
    const out = await carryRules(rules, action, target, context, values, stored, clock);
    const besides = action !== 'update' || stored === null || opts.refundNote === undefined ? null : await opts.refundNote(target, context, stored, out, effect);
    return besides === null ? out : brand(attachInSave(out, besides));
  }

  /**
   * The row an effect moves (`states.effects`), prepared for its move by the
   * same steps as any update of that row — fill, stamps, formulas, checks,
   * and what its statement judges it by — as the app's declared move of it,
   * read through `db`: the write's own transaction, or (naming the write's
   * locks before it opens) the pool, holding nothing. Null when the row is
   * gone. A table whose move could not be judged in the one write is
   * refused, by the manifest's check too (`states.ts`): one kept by a
   * booking guard (its lock is its own, taken per day), one whose rows are a
   * document's lines (their parent would be held after this write's own
   * rows), one whose move sets off effects, waits for another row, or is
   * judged late by another row's time (read after them, for the same
   * reason). Nor is one a hook watches: its hooks cannot run inside another
   * row's write.
   */
  async function prepareEffect(...of: Parameters<typeof prepareMoved>): Promise<PreparedEffect | null> {
    const [db, from, context, ...rest] = of;
    if (passedBy(context) === undefined) return prepareMoved(...of);
    // The record of money already moved is written; a move of another row it would set off, and which that row's own rules refuse, is not made.
    return prepareMoved(db, from, ofAnotherRow(context), ...rest).catch(notMade(context, null));
  }

  async function prepareMoved(
    db: Db,
    from: WriteTarget,
    context: WriteContext,
    clock: WriteClock,
    link: StateLink,
    key: unknown,
    column: string,
    /** The state it moves to; none, for a row that is handed a value and stays where it is. */
    state: string | undefined,
    /** The row as the caller holds it: read past a snapshot that may not see it (see `EffectWriter`). */
    held?: Row,
    /** What it is handed (`exchange`, `hand`): the column, and every value it gets, its new state among them. */
    given?: { column: string; values: Row },
  ): Promise<PreparedEffect | null> {
    const sets: Row = given?.values ?? { [column]: state };
    const moved = await withRights({ ...from, table: from.view.table(link.table), db, rights: undefined });
    const rules = rulesOf(moved);
    const effective = moved.table.table;
    // An add-on is asked about a save that names what it checks, and cannot be asked within another row's write.
    const gives = given === undefined ? [] : Object.keys(given.values);
    const kept =
      (rules?.check !== undefined && gives.includes(rules.check.design)) ||
      (rules?.checkParents ?? []).some((parent) => gives.includes(parent.via) || gives.includes(parent.feature)) ||
      // (A plain rule's lock, one resource at a time, is named by a write that hands a value over: `givenRows`.)
      (rules?.booking !== undefined && (given === undefined || !isPlain(rules.booking))) ||
      // Rows changed through a door of their own alone.
      (given !== undefined && [effective?.leave, effective?.desk, effective?.book].some((word) => word !== undefined)) ||
      (effective?.stateParents?.length ?? 0) > 0 ||
      // A chain: the state this sets is one the moved row's own effects start from. (A table with effects is still moved to any other state.)
      (effective?.states?.effects ?? []).some((their) => (isChangeEffect(their) ? given !== undefined && their.on.change === given.column : their.on.to === state)) ||
      // Its move may wait only for its own row: the rows it would read are taken after this write's own.
      Object.values(effective?.states?.moves ?? {}).some((list) =>
        list.some((move) => typeof move === 'object' && move.to === state && waitVias(move.requires).length > 0),
      ) ||
      // Nor be judged late by a time read through another row, for the same reason.
      (effective?.states?.late ?? []).some((late) => late.to === state && momentVias(late.moment).length > 0);
    if (kept) {
      throw new StateMoveRefused(`A move of ${from.table.name} cannot move a ${moved.table.name} row too: that table keeps a booking guard or a parent, an add-on checks what it is given, or its move waits for another row.`, {
        column,
        to: state,
        effect: moved.table.name,
      });
    }
    const declared: WriteContext = { ...context, declared: state === undefined ? undefined : { to: state } };
    // A table a hook watches is not moved this way: its hooks could not run inside this write.
    const hooks = current();
    if ((await hooks.wants('before', 'update', moved, declared)) || (await hooks.wants('after', 'update', moved, declared))) {
      throw new StateMoveRefused(`A move of ${from.table.name} cannot move a ${moved.table.name} row too: a hook watches ${moved.table.name}, and it could not run inside this write.`, {
        column,
        to: state,
        effect: moved.table.name,
        hooked: true,
      });
    }
    const pk = { [link.key]: key };
    const before = held ?? (await fetchByPk(db, moved.table, pk)) ?? null;
    if (before === null) return null;
    // A row moved by another row's move posts nothing: a move that would is made on its own.
    await refuseBatch({ target: { ...moved, db }, rules, action: 'update', context: { ...context, origin: context.origin === 'import' ? 'bulk' : context.origin }, rows: [{ values: sets, record: before }], effect: moved.table.name });
    const zone = await zoneFor(rules, moved);
    let values = await prepareValues(rules, 'update', moved, declared, sets, clock.startedAt);
    values = await decideRow(rules, 'update', values, before, decideContext(moved, declared, stampNow(clock), zone, await peopleDecide(rules, moved, declared)));
    values = await formulate(rules, 'update', moved, values, before, declared.origin);
    values = await daysAfterFormulas(rules, 'update', moved, declared, values, before, clock, zone);
    // …judged again on the row as it will be written: a point may be reached by what the move stamps or works out, not by the state alone.
    await refuseBatch({ target: { ...moved, db }, rules, action: 'update', context: { ...context, origin: context.origin === 'import' ? 'bulk' : context.origin }, rows: [{ values, record: before }], effect: moved.table.name });
    const checked = await carry(rules, 'update', moved, declared, await checkAllOrThrow(rules, 'update', moved, declared, values, before, undefined), before, clock, true);
    // The listing rule: no person door judged this row, whoever's write moved it (an undo puts history back).
    if (opts.listings !== undefined && context.origin !== 'undo') await opts.listings({ ...moved, db }, values, before);
    return { target: { ...moved, timezone: zone ?? moved.timezone }, rules, pk, before, checked };
  }

  /** The rules of each table a change's effects would move a row of (the effects its new state sets off). */
  function effectTablesOf(target: WriteTarget, values: Row): (TableRules | null)[] {
    const states = target.table.table?.states;
    if (states === undefined) return [];
    const out: (TableRules | null)[] = [];
    // A move's effects, and a changed link's (the rows on both sides of it).
    const vias = [
      ...(Object.prototype.hasOwnProperty.call(values, states.column)
        ? (states.effects ?? []).flatMap((e) => (isChangeEffect(e) || !sameValue(values[states.column], e.on.to) ? [] : isGiveEffect(e) ? giveVias(e) : [e.via]))
        : []),
      ...(states.effects ?? []).flatMap((e) => (isChangeEffect(e) && Object.prototype.hasOwnProperty.call(values, e.on.change) ? [e.on.change] : [])),
    ];
    for (const via of vias) {
      const link = (target.table.table?.stateLinks ?? []).find((candidate) => candidate.via === via);
      if (link === undefined) continue;
      try {
        out.push(rulesOf({ ...target, table: target.view.table(link.table) }));
      } catch {
        // A table the model no longer has: the effect refuses the write when it runs.
      }
    }
    return out;
  }

  /** Whether a table keeps a limit, or owns rows a limit counts by their owner. */
  const keepsLimits = (rules: TableRules | null): boolean => rules?.capacityRules !== undefined || rules?.capacityOwners !== undefined;

  /**
   * The rows a change's effects will move, prepared — each read, without a
   * lock, through the link of the row as stored now — for a write to name
   * their limits' locks or hold the totals they climb into before its
   * transaction takes anything else. What a peek misread the judge finds
   * again under the locks (the write starts over).
   */
  async function effectRows(db: Db, target: WriteTarget, context: WriteContext, clock: WriteClock, values: Row, storedRow: Promise<Row | null>): Promise<PreparedEffect[]> {
    const states = target.table.table?.states;
    if (states === undefined) return [];
    const relinks = (states.effects ?? []).filter((e) => isChangeEffect(e) && Object.prototype.hasOwnProperty.call(values, e.on.change));
    if (!Object.prototype.hasOwnProperty.call(values, states.column) && relinks.length === 0) return [];
    const stored = await storedRow;
    if (stored === null) return [];
    const to = values[states.column];
    const out: PreparedEffect[] = [];
    // A changed link's rows, as they would move: the one it pointed at, and the one it will point at.
    for (const effect of (states.effects ?? []).filter(isChangeEffect)) {
      const via = effect.on.change;
      if (!Object.prototype.hasOwnProperty.call(values, via) || sameValue(stored[via], values[via])) continue;
      const was = String(stored[states.column] ?? states.initial);
      const now = String({ ...stored, ...values }[states.column] ?? states.initial);
      if (effect.on.in !== undefined && !(effect.on.in.includes(was) && effect.on.in.includes(now))) continue;
      const link = (target.table.table?.stateLinks ?? []).find((candidate) => candidate.via === via);
      if (link === undefined) continue;
      for (const [key, set] of [[stored[via], effect.old?.set], [values[via], effect.new?.set]] as const) {
        if (set === undefined || key === null || key === undefined) continue;
        const [column, state] = Object.entries(set)[0]!;
        const prepared = await prepareEffect(db, target, context, clock, link, key, column, String(state));
        if (prepared !== null && !sameValue(prepared.before[column], state)) out.push(prepared);
      }
    }
    if (!Object.prototype.hasOwnProperty.call(values, states.column)) return out;
    for (const effect of (states.effects ?? []).filter(isMoveEffect).filter((e) => sameValue(to, e.on.to))) {
      const link = (target.table.table?.stateLinks ?? []).find((candidate) => candidate.via === effect.via);
      const key = { ...stored, ...values }[effect.via];
      if (link === undefined || key === null || key === undefined) continue;
      const [column, state] = Object.entries(effect.set)[0]!;
      const prepared = await prepareEffect(db, target, context, clock, link, key, column, String(state));
      if (prepared !== null && !sameValue(prepared.before[column], state)) out.push(prepared);
    }
    // The rows it hands a value over to, as they would stand.
    if (!sameValue(to, stored[states.column])) {
      const next = { ...stored, ...values };
      for (const effect of givesFor(target.table, next, to)) {
        const given = givenRows(db, target, ofAnotherRow(context), clock, effect, next, async (link, key) => (await fetchByPk(db, target.view.table(link.table), { [link.key]: key })) ?? null);
        out.push(...(await (passedBy(context) === undefined ? given : given.catch(notMade<PreparedEffect[]>(context, [])))));
      }
    }
    return out;
  }

  /** Whether an effect's row needs a lock named before the write: a limit it counts in, or a resource it takes for a time. */
  const needsNamedLock = (rules: TableRules | null): boolean => keepsLimits(rules) || rules?.booking !== undefined;

  /**
   * The rows one give effect changes, prepared as an effect's row is, once
   * each is found to hold what the moving row says and whoever makes the move
   * could make the change themselves (`crud/exchange.ts`, `crud/mover.ts`).
   */
  async function givenRows(db: Db, target: WriteTarget, context: WriteContext, clock: WriteClock, effect: GiveEffect, row: Row, rowOf: (link: StateLink, key: unknown) => Promise<Row | null> | Row | null): Promise<PreparedEffect[]> {
    const { column } = givingOf(effect);
    const about = (link: StateLink, key: unknown) => (error: unknown) => {
      throw refusedOn(error, link.table, { column: link.key, value: key });
    };
    const refines = new Map<string, PreparedEffect['refine']>();
    const changes = await givenChanges(
      target.table,
      effect,
      row,
      rowOf,
      async ({ link, key, before, values }) => {
        const theirs: WriteTarget = { ...target, table: target.view.table(link.table), db };
        // A service built with nobody to ask knows of no right: refused, as a role's move is. So is a visitor's write,
        // whoever it is written down as.
        const answer = opts.moverMayChange === undefined ? { refused: 'no-update' as const } : await opts.moverMayChange(theirs, context.origin === 'public' ? null : context.actor, { pk: { [link.key]: key }, before, values }).catch(about(link, key));
        if (answer.refused !== null) {
          throw new ExchangeForbidden(`This move changes a ${theirs.table.name} row too, and that one is not yours to change.`, { column: link.via, reason: answer.refused });
        }
        refines.set(link.via, answer.refine as PreparedEffect['refine']);
      },
      (link) => target.view.table(link.table).table?.states?.column,
    );
    const out: PreparedEffect[] = [];
    for (const { link, key, before, values, state } of changes) {
      const prepared = await prepareEffect(db, target, context, clock, link, key, column, state, before, { column, values }).catch(about(link, key));
      if (prepared !== null) out.push({ ...prepared, via: link.via, refine: refines.get(link.via) });
    }
    return out;
  }

  /**
   * The totals a new row's move of its parents (`moveOnCreate`) climbs into,
   * named from a look at each parent now, holding nothing: a parent already
   * in the state moves nothing and names none. The move itself is judged
   * again on the parent as held, once the row is in.
   */
  async function parentMoveStarts(db: Db, target: WriteTarget, context: WriteContext, clock: WriteClock, values: Row): Promise<ClimbStart[]> {
    const out: ClimbStart[] = [];
    for (const parent of target.table.table?.stateParents ?? []) {
      const key = values[parent.via];
      if (parent.moveOnCreate === undefined || key === null || key === undefined) continue;
      let theirs: TableRules | null;
      try {
        theirs = rulesOf({ ...target, table: target.view.table(parent.table) });
      } catch {
        // A table the model no longer has: the move refuses the write when it runs.
        continue;
      }
      if ((theirs?.rollupsInto?.length ?? 0) === 0) continue;
      const prepared = await prepareEffect(db, target, context, clock, { via: parent.via, table: parent.table, key: parent.key }, key, parent.column, parent.moveOnCreate).catch((error: unknown) => {
        throw refusedOn(error, parent.table, { column: parent.key, value: key });
      });
      if (prepared === null || sameValue(prepared.before[parent.column], parent.moveOnCreate)) continue;
      if (!movesTotal(prepared.rules, prepared.rules?.rollupsInto ?? [], prepared.checked)) continue;
      out.push(...chainStarts(prepared.rules, [{ record: { ...prepared.before, ...prepared.checked }, before: prepared.before }]));
    }
    return out;
  }

  /**
   * The totals the earlier rows a new row supersedes (`states.supersedes`)
   * climb into as they move, named from a look at those rows now, holding
   * nothing. The rows are found again, held, once the new row is in.
   */
  async function supersedeStarts(db: Db, target: WriteTarget, context: WriteContext, clock: WriteClock, values: Row): Promise<ClimbStart[]> {
    const states = target.table.table?.states;
    const rule = states?.supersedes;
    const [keyColumn] = target.table.primaryKey;
    const value = rule === undefined ? undefined : values[rule.by];
    if (states === undefined || rule === undefined || keyColumn === undefined || value === null || value === undefined || value === '') return [];
    const rules = rulesOf(target);
    if ((rules?.rollupsInto?.length ?? 0) === 0) return [];
    const earlier = (await db
      .selectFrom(target.table.id)
      .selectAll()
      .where((eb) => eb(db.dynamic.ref(rule.by), '=', value))
      .where((eb) => eb(db.dynamic.ref(states.column), 'in', rule.from as never))
      .execute()) as Row[];
    const out: ClimbStart[] = [];
    for (const row of earlier) {
      const prepared = await prepareEffect(db, target, context, clock, { via: rule.by, table: target.table.id, key: keyColumn }, row[keyColumn], states.column, rule.to, row);
      if (prepared === null || !movesTotal(prepared.rules, prepared.rules?.rollupsInto ?? [], prepared.checked)) continue;
      out.push(...chainStarts(prepared.rules, [{ record: { ...prepared.before, ...prepared.checked }, before: prepared.before }]));
    }
    return out;
  }

  /** Whether a new row of this table moves other rows as it is made: its parent (`moveOnCreate`), or the earlier rows it supersedes. */
  function movesOnCreate(table: ResolvedTable): boolean {
    return movesParentsOnCreate(table) || supersedesOnCreate(table);
  }

  /**
   * An effect's move of the row a link points at (`states.effects`), inside
   * the write's transaction on its handle, judged as the app's declared move
   * of that row by the writer who made the first: its limits (a change of what
   * its rows' places count by, under the locks the write named for it), the
   * totals it climbs into and its own balances, and its table's states. The
   * row was held for update before the write's own rows. A quote's effect is
   * judged the same way and written nowhere: it holds no row, and waits on no
   * save.
   */
  function effectWriter(target: WriteTarget, context: WriteContext, clock: WriteClock): EffectWriter {
    return async (db, link, key, column, state, guard, stored) => {
      const prepared = await prepareEffect(db, target, context, clock, link, key, column, state, stored);
      if (prepared === null) return null;
      const make = async (): Promise<EffectWritten | null> => (await writeEffects(db, [prepared], guard, ofAnotherRow(context), clock))[0] ?? null;
      return passedBy(context) === undefined ? make() : orNotMade(db, context, make);
    };
  }

  /** Changes the rows a move hands a value over to, all judged before the first is written (see `GivingWriter`). */
  function givingWriter(target: WriteTarget, context: WriteContext, clock: WriteClock): GivingWriter {
    return async (db, row, to, rowOf, guard) => {
      const out: EffectWritten[] = [];
      for (const effect of givesFor(target.table, row, to)) {
        const make = async (): Promise<EffectWritten[]> =>
          writeEffects(db, await givenRows(db, target, ofAnotherRow(context), clock, effect, row, (link, key) => out.filter((e) => e.table === link.table && sameValue(e.pk[link.key], key)).at(-1)?.after ?? rowOf(link, key)), guard, ofAnotherRow(context), clock);
        out.push(...((passedBy(context) === undefined ? await make() : await orNotMade(db, context, make)) ?? []));
      }
      return out;
    };
  }

  /**
   * The rows one effect moves, all of one table, judged and written: what
   * needs a lock (a limit, a resource taken for a time) is judged for all of
   * them before the first statement, as they will stand together — two people
   * who exchange their shifts never clash with each other — and the totals
   * they climb into are settled once all are in.
   */
  async function writeEffects(db: Db, prepared: readonly PreparedEffect[], guard: StateGuard, context: WriteContext, clock: WriteClock): Promise<EffectWritten[]> {
    const [first] = prepared;
    if (first === undefined) return [];
    const { rules } = first;
    const within: WriteTarget = { ...first.target, db };
    const table = within.table.id;
    const quote = guard.quote === true;
    const about = (one: PreparedEffect) => (error: unknown): never => {
      // A row that moves by itself is named by whoever set the effect off (`states.ts`).
      throw one.via === undefined ? error : refusedOn(error, table, { column: Object.keys(one.pk)[0]!, value: Object.values(one.pk)[0] });
    };
    if (quote) for (const one of prepared) quoteOnly(one.checked);
    const merged = (one: PreparedEffect): Row => ({ ...one.before, ...one.checked });
    if (keepsLimits(rules)) {
      try {
        await judgeCapacity(db, prepared.map((one) => ({ target: within, pk: one.pk, row: merged(one), before: one.before, values: one.checked })), { clock, origin: context.origin, aside: asideOf(context), mode: quote ? 'dry' : 'save' });
      } catch (error) {
        // A write that named no lock for it (a bulk edit, an import) cannot hold the pools this row counts in.
        if (error instanceof LockMoved && guard.effectsNamed !== true) throw new GuardedBatchError(within.table.name);
        throw error;
      }
    }
    const booking = rules?.booking;
    if (booking !== undefined) {
      for (const one of prepared) {
        const need = bookingNeed(booking, one.checked, one.before);
        if (need === null) continue;
        if (!quote) {
          const held = heldNames(db);
          if (!lockDays(booking, merged(one), within.timezone ?? 'UTC').every((day) => held.has(bookingLockName(within, day)))) {
            if (guard.effectsNamed !== true) throw new GuardedBatchError(within.table.name);
            throw new LockMoved('booking day');
          }
        }
        // The other rows of the same exchange are left out: they let go of the time this one takes.
        const apart = prepared.filter((other) => other !== one).map((other) => other.before);
        await checkBooking(booking, { ...within, origin: context.origin }, { row: merged(one), before: one.before, need, now: new Date(), apart }).catch(about(one));
      }
    }
    // Rows that follow what it moves (a room's tasks, its state copied in): brought into step in the same write,
    // taken after the row itself as a single change takes them; refused by name first when the role may not write them.
    const following = new Set(prepared.filter((one) => followsFrom(rules, one.checked) && movedFollows(rules, merged(one), one.before).length > 0));
    if (quote) {
      const out: EffectWritten[] = [];
      for (const one of prepared) {
        // Judged as its statement judges it — its move, its lock — and written nowhere.
        await guardedUpdate(db, within.dialect, within.table, one.checked, one.pk, async () => 1).catch(about(one));
        if (following.has(one)) await followAndSettle(within, rules, one.before, merged(one), currencyFor(within), 'dry');
        out.push({ table, pk: one.pk, before: one.before, after: merged(one) });
      }
      return out;
    }
    if (following.size > 0) await refuseUngrantedFollow(within, rules);
    const currency = currencyFor(within);
    // The totals it climbs into move only when it writes what they read; its own balances when it writes theirs.
    const rolling = prepared.filter((one) => movesTotal(rules, rules?.rollupsInto ?? [], one.checked));
    if (rolling.length > 0) await refuseUngrantedChain(within, rules?.rollupsInto ?? []);
    const held = rolling.length > 0 ? await holdParents(rules, within, rolling.map((one) => ({ record: merged(one), before: one.before })), currency, followersOf(within, context, clock)) : undefined;
    const written: { one: PreparedEffect; ownMoved: ReturnType<typeof movedBalances>; ownBefore: Row | undefined; after: Row | null }[] = [];
    for (const one of prepared) {
      const ownMoved = movedBalances(rules, one.checked, one.before);
      const ownBefore = ownMoved.some((balance) => balance.cappedBy.length > 0) ? await holdOwn(rules, within, one.pk, ownMoved, currency, followersOf(within, context, clock)) : undefined;
      const count = await updateRows(db, within.dialect, within.table, one.checked, one.pk, one.refine).catch(about(one));
      if (count === 0) {
        if (one.via === undefined) continue;
        // Out of the mover's reach since it was looked at, or gone: a hand-over is all of its rows or none.
        throw new ExchangeForbidden(`This move changes a ${within.table.name} row too, and that one is not yours to change.`, { column: one.via, reason: 'not-reached' });
      }
      written.push({ one, ownMoved, ownBefore, after: (await fetchByPk(db, within.table, one.pk)) ?? null });
    }
    for (const row of written) {
      if (!following.has(row.one) || row.after === null) continue;
      await followAndSettle(within, rules, row.one.before, row.after, currency, 'save', true, undefined, context);
      row.after = (await fetchByPk(db, within.table, row.one.pk)) ?? null;
    }
    const settling = written.filter((row) => rolling.includes(row.one));
    if (settling.length > 0) await settleRows(rules, within, settling.map((row) => ({ record: row.after, before: row.one.before })), currency, held, { context, clock });
    for (const row of written) {
      if (!settling.includes(row) && row.ownMoved.length === 0) continue;
      if (row.ownMoved.length > 0) await settleOwn(rules, within, 'update', row.after, row.one.checked, currency, row.ownBefore, undefined, followersOf(within, context, clock));
      const sealing = sealsOf(row.one.checked);
      if (sealing !== undefined) await sealRows(db, within.table, row.one.pk, sealing, writeSeals);
      row.after = (await fetchByPk(db, within.table, row.one.pk)) ?? null;
    }
    const effects = written.map((row): MovedByEffect => ({ target: within, rules, effect: { table, pk: row.one.pk, before: row.one.before, after: row.after }, set: Object.keys(row.one.checked) }));
    // The row that moved it may be one its totals add up, and is settled only after this.
    if (keepsOwnTotals(rules)) EFFECTED.set(context, [...(EFFECTED.get(context) ?? []), ...effects]);
    return effects.map((one) => one.effect);
  }

  /**
   * What a write leaves of the rows it moved beside its own, read at the end
   * of its transaction: whoever hears of one is told what this write left,
   * never what another made of it since.
   */
  async function readLeft(db: Db, context: WriteContext | undefined, posted: readonly PostedOutcome[] = [], moves: readonly SettledMove[] = []): Promise<void> {
    if (context === undefined) return;
    await effectsAgain(db, context);
    // (A file's figures are told as tables that moved, never as rows.)
    const settled = opts.settled === undefined || context.origin === 'import' ? [] : [...(SETTLED.get(context) ?? []), ...moves];
    const figures = [...settled, ...posted.flatMap((call) => call.announced ?? [])];
    if (figures.length === 0) return;
    const rows = await movedRowsNow(db, figures);
    for (const one of figures) one.now = rows.get(savedRowId(one));
  }

  /** The rows the write's moves moved too, as its settles left them: whoever hears of one is told the totals it ended with. */
  async function effectsAgain(db: Db, context: WriteContext): Promise<void> {
    const all = EFFECTED.get(context);
    if (all === undefined) return;
    const rows = new Map<string, MovedByEffect[]>();
    for (const one of all) {
      const name = `${one.effect.table}|${pkLabel(one.target.table, one.effect.pk)}`;
      rows.set(name, [...(rows.get(name) ?? []), one]);
    }
    for (const moves of rows.values()) {
      const last = moves.at(-1)!;
      last.effect.after = (await fetchByPk(db, last.target.table, last.effect.pk)) ?? last.effect.after;
      // A row moved twice: each move is told with the totals the write ends with, and with what the next move changed as it stood before that.
      for (let i = moves.length - 1; i > 0; i -= 1) {
        const { effect, rules, set, target } = moves[i]!;
        if (effect.after === null) break;
        const between = { ...effect.after, ...Object.fromEntries(set.map((column) => [column, effect.before[column]])) };
        const again = touchedFormulas(rules?.formulas ?? [], set);
        Object.assign(between, evaluateAll(again, between, rules?.currencyColumn, readsCurrency(rules) ? await currencyFor(target)() : null));
        effect.before = between;
        moves[i - 1]!.effect.after = between;
      }
    }
  }

  /**
   * Times, as the column keeps them: a venue-local column's wall time is the
   * instant it names where the venue is, and a zoned instant bound for a
   * zone-less column is this server's wall clock — what the data routes have
   * always written, now whoever writes, so a guest's booking and a till's
   * name the same slot the same way. A zone-less time bound for a column that
   * keeps a zone is the instant it names on this server's clock, and a yes or
   * a no is `true` or `false` (`spelledForColumn`). The same object when
   * nothing changes.
   */
  const localize = (rules: TableRules | null, target: WriteTarget, values: Row, zone: string | undefined): Row => {
    let out: Row | null = null;
    for (const name of rules?.venueLocal ?? []) {
      const column = target.table.columns.get(name);
      if (zone === undefined || column === undefined || typeof values[name] !== 'string') continue;
      out ??= { ...values };
      out[name] = venueLocalValue(column, values[name], zone);
    }
    for (const [name, value] of Object.entries(out ?? values)) {
      const column = target.table.columns.get(name);
      if (column === undefined) continue;
      // A venue-local time was read on the venue's clock just above, never on this server's.
      const spelled = spelledForColumn(rules, column, value, target.dialect, (rules?.venueLocal ?? []).includes(name));
      if (spelled === value) continue;
      out ??= { ...values };
      out[name] = spelled;
    }
    return out ?? values;
  };

  /** FILL (with the venue's clock, text normalised, a new document's first state), then RESOLVE — a copy, a code, then what a create fills from elsewhere. */
  const prepareValues = async (
    rules: TableRules | null,
    action: WriteAction,
    target: WriteTarget,
    context: WriteContext,
    values: Row,
    now: Date,
    memo?: CopyMemo,
    /** The row as stored, read when a typed code's scope needs a column the change does not send. */
    stored?: () => Promise<Row | null>,
  ): Promise<Row> =>
    fillFromElsewhere(
      rules,
      action,
      target,
      await resolveRow(
        rules,
        action,
        target,
        await fillLinksFromElsewhere(rules, action, target, localize(rules, target, fill(rules, action, target, context, withoutTypedCodes(rules, context, values), now), await zoneFor(rules, target)), settingsReaderOn(opts.settings, target.connectionId)),
        memo,
        context.origin === 'undo',
        {
          origin: context.origin,
          provedAddress: context.provedAddress ?? null,
          zone: await zoneFor(rules, target),
          now,
          stored,
          rights: target.rights,
          linkFill: context.linkFill === true,
          again: context.timetable === true,
          defaultOf: (column) => defaultOfColumn(rules, column, target, settingsReaderOn(opts.settings, target.connectionId)),
        },
      ),
      settingsReaderOn(opts.settings, target.connectionId),
    );

  /**
   * SEQUENCE, on a row that passed CHECK: a counted number claimed now, and
   * what a number without gaps needs at its INSERT attached to the row.
   */
  const numbered = async (rules: TableRules | null, action: WriteAction, target: WriteTarget, context: WriteContext, values: CheckedRow) =>
    brand(
      await prepareNumbers(
        rules,
        action,
        target,
        afterCounted(rules, action, context.origin, values, await claimSequences(rules, action, target, values, opts.sequences)),
        context.origin,
        settingsReaderOn(opts.settings, target.connectionId),
        formulasAfterNumbers(rules) ?? undefined,
      ),
    );

  /** A row a counted number was just claimed for, with what its formulas work out from that number. */
  const afterCounted = (rules: TableRules | null, action: WriteAction, origin: WriteOrigin, before: Row, claimed: Row): Row => {
    if (action !== 'create' || claimed === before || origin === 'import' || origin === 'undo') return claimed;
    const after = formulasAfterNumbers(rules);
    return after === null ? claimed : after(claimed);
  };

  /**
   * INSERT, trying again with fresh codes when a code this create generated
   * collided with one already stored. Returns the stored row and the values
   * that were written. `ends`: a refusal ends the caller's transaction, so
   * without a code to make again there is nothing to go back to.
   */
  async function insertWithCodes(
    target: WriteTarget,
    values: CheckedRow,
    codes: readonly ColumnCode[],
    mapError: ((error: unknown) => never) | undefined,
    ends = false,
  ): Promise<{ row: Row; values: CheckedRow }> {
    let current = values;
    const insert = (): Promise<Row> => insertRow(target.db, target.dialect, target.table, current);
    for (let attempt = 0; ; attempt += 1) {
      try {
        const row = ends && codes.length === 0 ? await insert() : await underSavepoint(target, insert);
        await startsNew(target, [current], [row]);
        return { row, values: current };
      } catch (error) {
        if (codes.length > 0 && attempt < CODE_RETRIES && isUniqueViolation(error)) {
          current = brand(lastFours(rulesOf(target), 'create', regenerateCodes(current, codes)));
          continue;
        }
        if (mapError !== undefined) mapError(error);
        throw error;
      }
    }
  }

  /**
   * Nothing names a row just made: a receipt that does was written for a row
   * gone since, and would say its phases are done already; an add-on's own
   * row that does would speak of this one — but for a row that brought its
   * key, which is the one they name (`ledgers/old-receipts.ts`).
   */
  async function startsNew(target: WriteTarget, values: readonly Row[], stored: readonly Row[]): Promise<void> {
    const { ledgers } = opts;
    if (ledgers === undefined || target.view?.model === undefined || target.table.primaryKey.length === 0) return;
    const scope = postingScope(rulesOf(target));
    await setAsideForNew(target.db, target.dialect, target.view, { ref: ledgers.refOf(target.view.connectionId, target.table.id), keys: madeKeys(target.table, values, stored), receipts: scope !== null, lines: (scope?.asLine.length ?? 0) > 0 });
  }

  /** A guard's refusal travels the caller's own `mapError`, like a check's. */
  async function guarded(run: () => Promise<void>, mapError: ((error: unknown) => never) | undefined): Promise<void> {
    try {
      await run();
    } catch (error) {
      if (mapError !== undefined) mapError(error);
      throw error;
    }
  }

  /**
   * An update to a booking table. Nothing is locked when the stored row says
   * the write asks the guard nothing (a status step). Otherwise the lock is
   * named by the day the row WILL hold, read from the stored row outside the
   * lock, and the write re-reads it inside: if another writer moved it in
   * between, the day is named again, up to three times.
   */
  async function bookedUpdate(
    booking: NonNullable<TableRules['booking']>,
    target: WriteTarget,
    zone: string | undefined,
    pk: Record<string, unknown>,
    values: Row,
    setDays: (days: readonly string[]) => void,
    write: (db: Db) => Promise<number>,
    mapError: ((error: unknown) => never) | undefined,
  ): Promise<number> {
    for (let attempt = 0; ; attempt += 1) {
      const current = (await fetchByPk(target.db, target.table, pk)) ?? null;
      const need = current === null ? null : bookingNeed(booking, values, current);
      if (need === null) {
        setDays([]);
        return await atomically(target, write);
      }
      const days = lockDays(booking, { ...current, ...values }, zone ?? 'UTC');
      if (days.length === 0) await guarded(() => Promise.reject(bookingRefusal('BOOKING_OUT_OF_RANGE', bookingColumn(booking))), mapError);
      setDays(days);
      try {
        return await withBookingLock({ ...target, timezone: zone }, days, write);
      } catch (error) {
        if (!(error instanceof DayMoved) || attempt >= 2) throw error;
      }
    }
  }

  /** A guard's answer, or its refusal through the caller's own `mapError`. */
  async function guardedValue<T>(run: () => Promise<T>, mapError: ((error: unknown) => never) | undefined): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (mapError !== undefined) mapError(error);
      throw error;
    }
  }

  /**
   * What a change worked out from its row as it was first read, worked out
   * again from the row as held (`prior`; null where the write holds none):
   * another save of the row may have been in between, and an amount over
   * the quantity it held before would be stored over the one it holds now.
   * The copies that follow a parent the change names, the band a number of
   * it falls in with what is copied through that, the price by the night, and
   * every formula the change moves; the rest stays as given.
   */
  async function onHeld(
    rules: TableRules | null,
    target: WriteTarget,
    values: CheckedRow,
    prior: Row | null,
    how: { origin: WriteOrigin; /** The change names what the price by the night reads, and brings no price of its own. */ repricing: boolean; currency: CurrencyOf; quote?: boolean; mapError?: ((error: unknown) => never) | undefined },
  ): Promise<CheckedRow> {
    let written = values;
    const sets = (column: string): boolean => Object.prototype.hasOwnProperty.call(written, column);
    // A copy that follows its parent, when the change moves the row to another parent: read from that parent as held.
    if (how.quote !== true && (rules?.copies ?? []).some((copy) => copy.follow === true && sets(copy.via))) {
      // The copies only: the formulas that read them are worked out again just below, from the row as held.
      const fresh = await followNow({ db: target.db, dialect: target.dialect, rules, values: { ...(prior ?? {}), ...written }, written: Object.keys(written), currency: how.currency, stamps: { table: target.table, stored: prior, zone: () => zoneFor(rules, target) } });
      const copied: Row = { ...written };
      for (const copy of rules?.copies ?? []) if (copy.follow === true && sets(copy.via)) copied[copy.column] = fresh[copy.column];
      // And a date or a moment worked out again from a copy read again.
      for (const stamp of rules?.stamps ?? []) if (!sameValue(fresh[stamp.column], { ...(prior ?? {}), ...written }[stamp.column])) copied[stamp.column] = fresh[stamp.column];
      written = brand(copied);
    }
    if (prior === null) return written;
    // The price by the night again, from the row as held: another writer may have moved the dates it reads meanwhile.
    const perNight = rules?.perNight;
    if (how.repricing && perNight !== undefined) {
      if (repricedBy(perNight, written, prior)) {
        const again = await priceValues(rules, 'update', target.db, written, prior, { origin: how.origin, currency: how.currency });
        const refused = priceIssuesOf(again);
        if (refused !== undefined) await guardedValue(() => Promise.reject(refusal(refused)), how.mapError);
        written = brand({ ...written, [perNight.column]: again[perNight.column] });
      } else {
        // Its dates and rate as the row holds them: the price it was charged stays, whatever the rates are today.
        written = brand({ ...written, [perNight.column]: prior[perNight.column] ?? null });
      }
    }
    // Worked out again from the row as held: another save of the row, or a total over its child rows, may have moved what they read.
    const read = how.repricing && perNight !== undefined ? [perNight.column] : [];
    /** The bands of a kind, picked again: what moved with them is read by the formulas below. */
    const picking = async (by: 'copies' | 'formulas'): Promise<string[]> => {
      const bands = bandsOf(rules, by);
      if (bands.length === 0) return [];
      const again = await guardedValue(() => bandsOnHeld(target.db, bands, written, prior, how.origin === 'import'), how.mapError);
      if (again.values !== written) written = brand(forgetCopiesThrough(again.values, bands.map((band) => band.column)));
      // What the writer gave, written over by a pick that no longer stands: judged now, as it would have been.
      if (again.typed.length > 0) {
        const given = Object.fromEntries(again.typed.map((column) => [column, written[column]]));
        const issues = checkRow(rules, 'update', given, { dialect: target.dialect, stored: { ...prior, ...written }, was: prior, columns: target.table.columns });
        if (issues !== null) await guardedValue(() => Promise.reject(refusal(issues)), how.mapError);
      }
      return again.moved;
    };
    const workedOut = async (which: readonly ColumnFormula[]): Promise<void> => {
      if (which.length === 0) return;
      const connection = readsCurrency(rules) ? await how.currency() : null;
      written = brand({ ...written, ...evaluateAll(which, { ...prior, ...written }, rules?.currencyColumn, connection) });
    };
    read.push(...(await picking('copies')));
    const moved = new Set(touchedFormulas(rules?.formulas ?? [], read).map((formula) => formula.column));
    await workedOut((rules?.formulas ?? []).filter((formula) => sets(formula.column) || moved.has(formula.column)));
    // A band over a formula of the row, once that is worked out; then the formulas over what is copied through it.
    const numbers = new Set(bandsOf(rules, 'formulas').map((band) => band.value));
    await workedOut(touchedFormulas(rules?.formulas ?? [], await picking('formulas')).filter((formula) => !numbers.has(formula.column)));
    return written;
  }

  /**
   * Hold every parent row whose totals the write will move, in table then key
   * order — whether or not it keeps a balance: two writers adding lines to one
   * proposal at once would otherwise each add its subtotal up without the
   * other's line. A parent that keeps a balance has its totals added up again
   * from the rows as they are (what is stored may lag: a rule added since, a
   * write made elsewhere) and its balances read: that is the "before" a
   * capped write is judged against.
   */
  async function holdParents(
    rules: TableRules | null,
    target: WriteTarget,
    rows: readonly { record: Row | null; before: Row | null }[],
    currency: CurrencyOf,
    followers?: TotalFollowers,
  ): Promise<Held> {
    // Every row the totals climb into, top-down: the grandparents before the parents.
    return holdChainWith(target.db, target.dialect, chainStarts(rules, rows), currency, true, undefined, followers);
  }

  /**
   * The parents a row feeds or is tied to, held BEFORE the row itself. Every
   * writer takes a document before its lines — a send holds the invoice and
   * then counts its lines, and a line edit now holds the invoice too before
   * its line — so the two never wait on each other crosswise (a deadlock on
   * MySQL). The row is read as it is, without a lock, only to learn which
   * parents; SQLite writes one transaction at a time and needs none of it.
   */
  async function holdFirst(rules: TableRules | null, target: WriteTarget, pk: Row, values?: Row, also: readonly ClimbStart[] = [], later?: ReadonlySet<string>): Promise<void> {
    if (target.dialect === 'sqlite') return;
    if ((rules?.rollupsInto?.length ?? 0) > 0 || also.length > 0) {
      const peek = (rules?.rollupsInto?.length ?? 0) > 0 ? ((await fetchByPk(target.db, target.table, pk)) ?? null) : null;
      // The whole chain above the row — and above the rows its effects move — top-down; the balances are read again once the row is held.
      await holdChainWith(target.db, target.dialect, [...chainStarts(rules, [{ record: values ?? null, before: peek }]), ...also], NO_CURRENCY, false, later);
    }
    await holdParentsFirst(target.db, target.dialect, target.table, pk, values);
  }

  /**
   * The rows above the rows a write of several statements is about to write,
   * held before the first of them, top-down, as every save of one row holds
   * them ({@link holdFirst}): each total they feed, and the totals the rows
   * their making or their move moves climb into. Held later — by the settle, once the
   * rows are in — two such writes under one parent would each hold a row the
   * other waits for. SQLite writes one transaction at a time.
   */
  async function holdAbove(target: WriteTarget, rows: readonly RowAbout[], context: WriteContext, below: readonly RowsBelow[] = []): Promise<void> {
    if (target.dialect === 'sqlite') return;
    if (!unwritten.delete(target.db)) return holdRowsAbove(target, rows, context, below);
    try {
      await holdRowsAbove(target, rows, context, below);
    } catch (error) {
      if (isWriteConflict(error) || (error instanceof ConflictError && error.code === 'WRITE_CONFLICT')) throw new NothingWritten(error);
      throw error;
    }
  }

  /**
   * A transaction whose first statement holds the rows above ({@link holdAbove}), begun again when that lost a race: a
   * row it climbs through moved meanwhile, or two waited for each other. Nothing was written, judged or told by then,
   * so it is as if the save had come a moment later. Anything lost after that is the caller's to answer.
   */
  async function beginning<T>(target: WriteTarget, begin: (first: (db: Db) => void) => Promise<T>): Promise<T> {
    if (target.dialect === 'sqlite' || inTransaction(target.db)) return begin(() => undefined);
    try {
      return await retryLockRace(() => begin((db) => void unwritten.add(db)), { tries: SETTLE_TRIES, waits: 2, also: (error) => error instanceof NothingWritten, stop: (error) => !(error instanceof NothingWritten) });
    } catch (error) {
      throw error instanceof NothingWritten ? error.lost : error;
    }
  }

  /** The transactions in which nothing is written yet, and whose begin is watched ({@link beginning}). */
  const unwritten = new WeakSet<Db>();

  async function holdRowsAbove(target: WriteTarget, rows: readonly RowAbout[], context: WriteContext, below: readonly RowsBelow[]): Promise<void> {
    const starts = await startsOf(target, rows);
    if (context.origin !== 'import' && context.origin !== 'undo') {
      const clock = writeClock(context);
      for (const row of rows) {
        const { pk, values } = row;
        if (values === undefined) continue;
        try {
          if (pk === undefined) {
            if (movesOnCreate(target.table)) starts.push(...(await parentMoveStarts(target.db, target, context, clock, values)), ...(await supersedeStarts(target.db, target, context, clock, values)));
          } else if (effectTablesOf(target, values).some(holdsParent)) {
            starts.push(...effectStarts(await effectRows(target.db, target, context, clock, values, fetchByPk(target.db, target.table, pk).then((stored) => stored ?? null))));
          }
        } catch (error) {
          // A move that is refused is refused where the row is written, and named there.
          if (!(error instanceof AppError)) throw error;
        }
      }
    }
    const under = await startsBelow(target, below, starts);
    if (starts.length + under.starts.length > 0) await holdChainWith(target.db, target.dialect, [...starts, ...under.starts], NO_CURRENCY, false, under.later);
  }

  /** The totals the rows a move's effects move climb into: as they would stand, and as they stand. */
  const effectStarts = (effects: readonly PreparedEffect[]): ClimbStart[] =>
    effects
      .filter((effect) => movesTotal(effect.rules, effect.rules?.rollupsInto ?? [], effect.checked))
      .flatMap((effect) => chainStarts(effect.rules, [{ record: { ...effect.before, ...effect.checked }, before: effect.before }]));

  /** The totals rows about to be written feed: as they will stand, and as they stand. */
  async function startsOf(target: WriteTarget, rows: readonly RowAbout[]): Promise<ClimbStart[]> {
    const rules = rulesOf(target);
    if (!holdsParent(rules)) return [];
    const sides: { record: Row | null; before: Row | null }[] = [];
    for (const row of rows) sides.push({ record: row.values ?? null, before: row.stored ?? (row.pk === undefined ? null : ((await fetchByPk(target.db, target.table, row.pk)) ?? null)) });
    return chainStarts(rules, sides);
  }

  /** What the rows below a record feed besides it, and which of those tables are held after the record ({@link RowsBelow}). */
  async function startsBelow(target: WriteTarget, below: readonly RowsBelow[], own: readonly ClimbStart[] = []): Promise<{ starts: ClimbStart[]; later: ReadonlySet<string> }> {
    const starts: ClimbStart[] = [];
    const later = new Set<string>();
    if (target.dialect === 'sqlite') return { starts, later };
    for (const one of below) {
      if (!(rulesOf(one.target)?.rollupsInto ?? []).some((rollup) => rollup.parent !== target.table.id)) continue;
      const theirs = await startsOf({ ...one.target, db: target.db }, await one.rows(target.db));
      starts.push(...theirs);
      if (!theirs.some((start) => start.rollup.parent === target.table.id)) continue;
      for (const { rollup } of theirs) if (rollup.parent >= target.table.id && !own.some((start) => start.rollup.parent === rollup.parent)) later.add(rollup.parent);
    }
    return { starts, later };
  }

  /**
   * Whether the connection's role may hold a row it is about to delete:
   * Postgres lets only a role that may change a row hold it, and one that may
   * delete and not change is told what went by the DELETE itself, or by a
   * plain read just before it.
   */
  async function mayHoldGone(target: WriteTarget): Promise<boolean> {
    if (target.dialect !== 'postgres') return true;
    const rights = target.rights !== undefined ? target.rights : ((await opts.rights?.(target.connectionId, target.table.id)) ?? null);
    return rights === null || rights.update || Object.values(rights.columns ?? {}).some((column) => column.update);
  }

  /** Hold a row whose own capped balance a write moves; add its totals up again; read its balances. */
  async function holdOwn(
    rules: TableRules | null,
    target: WriteTarget,
    pk: Row,
    balances: TableBalance[],
    currency: CurrencyOf,
    followers?: TotalFollowers,
  ): Promise<Row | undefined> {
    const own = rules?.ownRollups ?? [];
    const keyColumn = own[0]?.parentKey;
    if (keyColumn === undefined) return undefined;
    const key = pk[keyColumn];
    if ((await holdBalances(target.db, target.dialect, target.table.id, keyColumn, [key], balances)).size === 0) return undefined;
    const follows = own[0]!.follows;
    const standing = async (): Promise<Map<string, Row>> => (follows === undefined ? new Map() : rowsByKey(target.db, target.dialect, target.table.id, keyColumn, [key], totalFollowReads(follows), true));
    const before = await standing();
    await settleParent(target.db, target.dialect, own, key, rules?.balances ?? [], currency);
    await followSettled(target.db, target.dialect, own[0]!, before, await standing(), currency, true, followers);
    return (await holdBalances(target.db, target.dialect, target.table.id, keyColumn, [key], balances)).get(String(key));
  }

  /**
   * Every parent total a written row feeds — before and after a move — and
   * the balances they move. `cap` judges each capped balance the write moved:
   * against what {@link holdParents} read before it, or — `strict`, for a
   * write already made in this transaction — against zero.
   */
  async function settleRows(
    rules: TableRules | null,
    target: WriteTarget,
    rows: readonly { record: Row | null; before: Row | null }[],
    currency: CurrencyOf,
    cap?: Held | 'strict',
    /** The write's own: a working-day stamp a settled row's totals set off is worked out on its clock (`settleStamps`). */
    by?: { context: WriteContext; clock: WriteClock; /** Nothing of it is kept, so nobody is told. */ quote?: boolean | undefined; followers?: TotalFollowers | undefined },
  ): Promise<void> {
    // Bottom-up: each parent, then the rows above it that add it up.
    await settleChain(target.db, target.dialect, chainStarts(rules, rows), currency, {
      cap,
      passed: passedBy(by?.context),
      stamps: by === undefined ? undefined : settleStamps(target, by.context, by.clock, by.quote),
      followers: by === undefined ? undefined : by.quote === true ? false : (by.followers ?? followersOf(target, by.context, by.clock)),
    });
  }

  /**
   * What a save adds to the copies that follow a total it moved
   * (`follow.ts` `followTotals`): the stamps their rows' new values set off,
   * worked out as a settled row's are, and the announced figures that moved,
   * told once it has committed. `spent`: the rows and statements of all its
   * followers, kept to the limits of one save.
   */
  function followersOf(target: WriteTarget, context: WriteContext, clock: WriteClock, spent: { rows: number; made: number } | null = { rows: 0, made: 0 }): TotalFollowers {
    const tableOf = watchedTables(target);
    return {
      zone: (rules) => zoneFor(rules, target),
      ...(spent === null ? {} : { spent }),
      wrote: async (table, rows) => {
        const child = tableOf(table.id);
        if (child === null) return;
        const now = await stampFollowed(target, child, rows, context, clock);
        for (const [i, { before }] of rows.entries()) {
          const move = moveOf(child, pkOf(table, before), before, now[i]!);
          if (move !== null) settledBy(context).push(move);
        }
      },
      done: (followed) => void rowsFollowed(context, followed),
    };
  }

  /** The rows that followed a save, remembered until it has committed: the dates worked out again in them, and the tables they are in. */
  function rowsFollowed(context: WriteContext, followed: readonly Followed[]): ReadonlySet<string> {
    const tables = new Set(followed.filter((moved) => moved.rows.length > 0).map((moved) => moved.table.id));
    for (const moved of followed) for (const row of moved.times) asideOf(context)({ table: moved.table, ...row });
    if (tables.size > 0) FOLLOWED.set(context, new Set([...(FOLLOWED.get(context) ?? []), ...tables]));
    return tables;
  }

  /**
   * The stamps the followed rows' new values set off (an enrolment's
   * `completed_at`, once its course has no lesson left that is not done),
   * many rows in one statement where they say the same. A stamp the follow
   * itself works out again is not fired a second time.
   */
  async function stampFollowed(target: WriteTarget, child: WatchedTable, rows: readonly { record: Row; before: Row }[], context: WriteContext, clock: WriteClock): Promise<Row[]> {
    const copied = (child.rules.copies ?? []).filter((copy) => copy.follow === true).map((copy) => copy.column);
    const again = new Set(followedMomentColumns(child.rules, copied));
    const stamps = (child.rules.stamps ?? []).filter((stamp) => stamp.follows === undefined && !again.has(stamp.column));
    if (stamps.length === 0) return rows.map((row) => row.record);
    const rules = { ...child.rules, stamps };
    const table = child.target.table;
    const decide = decideContext(child.target, context, stampNow(clock), await zoneFor(rules, child.target), await peopleDecide(rules, child.target, context));
    const alike = new Map<string, { set: Row; pks: Row[] }>();
    const out: Row[] = [];
    for (const { record, before } of rows) {
      const set = Object.fromEntries(Object.entries(await stampsAfterSettle(rules, before, record, decide)).filter(([column, value]) => !sameValue(record[column], value)));
      out.push({ ...record, ...set });
      if (Object.keys(set).length === 0) continue;
      const pk = pkOf(table, record);
      const spelled = JSON.stringify(set, (_name, value: unknown) => (typeof value === 'bigint' ? `${String(value)}n` : value));
      const group = alike.get(spelled) ?? { set, pks: [] };
      group.pks.push(pk);
      alike.set(spelled, group);
      asideOf(context)({ table, pk, before: Object.fromEntries(Object.keys(set).map((column) => [column, record[column]])) });
    }
    for (const { set, pks } of alike.values()) await writeFollowers(target.db, target.dialect)(table, pks, set);
    return out;
  }

  /**
   * The working-day stamps of the rows a settle moves: a parent whose stamp
   * reads or watches a total or a formula over one (`decide.ts`
   * `stampsAfterSettle`), worked out as the write's own DECIDE would —
   * on its clock, by its writer — and written to the row in a statement of
   * its own, as the settle writes its totals. A table with no working-day
   * stamp costs nothing.
   */
  function settleStamps(target: WriteTarget, context: WriteContext, clock: WriteClock, quote = false): SettleStamps {
    const parentOf = watchedTables(target);
    return {
      watches: (table) => parentOf(table) !== null,
      stamp: async (table, keyColumn, key, before, after) => {
        const parent = parentOf(table);
        if (parent === null) return;
        const now = await stampSettled(target, parent, { keyColumn, key, before, after }, context, clock);
        const move = quote ? null : moveOf(parent, { [keyColumn]: key }, before, now);
        if (move !== null) settledBy(context).push(move);
      },
    };
  }

  /** A table whose rows a settle looks at: its rules, whether it stamps anything, and the figures it announces (`rules.announce`). */
  interface WatchedTable {
    target: WriteTarget;
    rules: TableRules;
    stamps: boolean;
    announced: string[];
  }

  /** The tables of a write whose settled rows are looked at again, by id: null for one that stamps nothing and announces nothing. */
  function watchedTables(target: WriteTarget): (table: string) => WatchedTable | null {
    const tables = new Map<string, WatchedTable | null>();
    return (table) => {
      if (!tables.has(table)) {
        let resolved: ResolvedTable | undefined;
        try {
          resolved = target.view?.table(table);
        } catch {
          // A table the view cannot name has no stamp a settle works out here.
          resolved = undefined;
        }
        const parent = resolved === undefined ? null : { ...target, table: resolved, rights: undefined };
        const rules = parent === null ? null : rulesOf(parent);
        const stamps = (rules?.stamps ?? []).length > 0;
        // A settle that moves a figure the table announces is told after the commit, as a change nobody made by hand.
        const announced = (resolved?.table?.columns ?? []).filter((column) => column.announce === true).map((column) => column.name);
        tables.set(table, parent === null || rules === null || (!stamps && announced.length === 0) ? null : { target: parent, rules, stamps, announced });
      }
      return tables.get(table) ?? null;
    };
  }

  /** The stamps a settle set off in one row, written to it: the row as they leave it. */
  async function stampSettled(target: WriteTarget, parent: WatchedTable, row: { keyColumn: string; key: unknown; before: Row; after: Row }, context: WriteContext, clock: WriteClock): Promise<Row> {
    if (!parent.stamps) return row.after;
    const zone = await zoneFor(parent.rules, parent.target);
    const set = await stampsAfterSettle(parent.rules, row.before, row.after, decideContext(parent.target, context, stampNow(clock), zone, await peopleDecide(parent.rules, parent.target, context)));
    if (Object.entries(set).every(([column, value]) => sameValue(row.after[column], value))) return row.after;
    const bound = Object.fromEntries(Object.entries(set).map(([column, value]) => [column, bindValue(target.dialect, value)]));
    await target.db.updateTable(parent.target.table.id).set(bound as never).where((eb) => eb(target.db.dynamic.ref(row.keyColumn), '=', row.key as never)).execute();
    asideOf(context)({ table: parent.target.table, pk: { [row.keyColumn]: row.key }, before: Object.fromEntries(Object.keys(set).map((column) => [column, row.after[column]])) });
    return { ...row.after, ...set };
  }

  /** What a settle moved of the figures a row announces; null when none moved. */
  function moveOf(parent: WatchedTable, pk: Row, before: Row, now: Row): SettledMove | null {
    const changed = parent.announced.filter((column) => !sameValue(before[column], now[column]));
    if (changed.length === 0) return null;
    const unset = parent.announced.filter((column) => before[column] === null || before[column] === undefined);
    return {
      table: parent.target.table,
      pk,
      was: Object.fromEntries(parent.announced.map((column) => [column, before[column]])),
      changed,
      ...(unset.length === 0 ? {} : { unfed: unfedFigures(parent.rules, before, unset) }),
    };
  }

  /** What a row's figures come to while no row is below it: its totals none, and the formulas over them. */
  function unfedFigures(rules: TableRules, row: Row, columns: readonly string[]): Row {
    const empty: Row = { ...row };
    for (const total of rules.ownRollups ?? []) if (total.latest === undefined) empty[total.column] ??= 0;
    const figures: Row = { ...empty, ...evaluateAll(rules.formulas ?? [], empty, rules.currencyColumn, null) };
    return Object.fromEntries(columns.map((column) => [column, figures[column] ?? null]));
  }

  /**
   * THE ROWS A TREE'S LINES MOVE, looked at once, from where its last settle
   * leaves them. A tree settles in steps — its lines, then its payments, then
   * what they climb into — and a row stands between two of them as nobody
   * ever left it: an order with its payment in and its lines not yet added up
   * is no paid order. So each row is kept as it stood before the first step
   * (a row of the tree: as it went in), and its stamps and its announced
   * figures are worked out when every step is done.
   */
  function treeMoves(
    target: WriteTarget,
    context: WriteContext,
    clock: WriteClock,
    /** The tree's rows as they went in, by table and key ({@link treeRowId}). */
    made: ReadonlyMap<string, Row>,
    settle: (starts: ClimbStart[], stamps: SettleStamps) => Promise<void>,
    hold: boolean,
  ) {
    const parentOf = watchedTables(target);
    const stood = new Map<string, { table: string; keyColumn: string; key: unknown; before: Row; now: Row; made: boolean }>();
    let touched = new Set<string>();
    /** `own` false: a settle of the tree's rows' own totals, which looks at the rows above them alone. */
    const watch = (own: boolean): SettleStamps => ({
      watches: (table, keyColumn, key) => {
        if (parentOf(table) === null) return false;
        const id = treeRowId(table, key);
        const row = made.get(id);
        if (row !== undefined) {
          if (!own) return false;
          if (!stood.has(id)) stood.set(id, { table, keyColumn, key, before: row, now: row, made: true });
        }
        touched.add(id);
        return !stood.has(id);
      },
      stood: (table, keyColumn, key, before) => void stood.set(treeRowId(table, key), { table, keyColumn, key, before, now: before, made: false }),
      stamp: async () => undefined,
    });
    const following = followersOf(target, context, clock);
    return {
      watch,
      /** The rows that follow a total the tree moved: looked at with the rest, once every step is done. */
      followers: {
        ...following,
        fresh: (table, key) => made.has(treeRowId(table, key)),
        wrote: async (table, rows) => {
          if (parentOf(table.id) === null) return;
          const keyColumn = table.primaryKey.length === 1 ? table.primaryKey[0]! : null;
          if (keyColumn === null) return following.wrote(table, rows);
          for (const { before } of rows) {
            const key = before[keyColumn];
            const id = treeRowId(table.id, key);
            const row = made.get(id);
            if (!stood.has(id)) stood.set(id, { table: table.id, keyColumn, key, before: row ?? before, now: row ?? before, made: row !== undefined });
            touched.add(id);
          }
        },
      } satisfies TotalFollowers,
      /** After the last settle: each row as it now stands, its stamps written — and what a stamp moves above it settled too. */
      workOut: async (): Promise<void> => {
        for (let hop = 0; hop < CLIMB_HOPS && touched.size > 0; hop += 1) {
          const tables = new Map<string, Map<string, unknown>>();
          for (const id of touched) {
            const row = stood.get(id);
            if (row === undefined) continue;
            const keys = tables.get(row.table) ?? new Map<string, unknown>();
            keys.set(String(row.key), row.key);
            tables.set(row.table, keys);
          }
          touched = new Set();
          for (const [table, keys] of tables) {
            const parent = parentOf(table)!;
            const { keyColumn } = stood.get(treeRowId(table, [...keys.values()][0]))!;
            const rows = await wholeRows(target.db, target.dialect, table, keyColumn, keys, hold);
            const stamped: { record: Row; before: Row }[] = [];
            for (const [text, after] of rows) {
              const row = stood.get(treeRowId(table, text));
              if (row === undefined) continue;
              row.now = await stampSettled(target, parent, { keyColumn, key: row.key, before: row.before, after }, context, clock);
              if (row.now !== after) stamped.push({ record: row.now, before: after });
            }
            const starts = stamped.length === 0 ? [] : chainStarts(parent.rules, stamped);
            if (starts.length > 0) await settle(starts, watch(true));
          }
        }
      },
      /** The announced figures that moved, for who is told once the tree has committed. */
      moves: (): SettledMove[] =>
        [...stood.values()].flatMap((row) => {
          const move = moveOf(parentOf(row.table)!, { [row.keyColumn]: row.key }, row.before, row.now);
          return move === null ? [] : [row.made ? { ...move, made: true as const, shown: true as const } : move];
        }),
    };
  }

  /**
   * FOLLOW: the child rows whose copies follow a changed row (`crud/follow.ts`),
   * brought into step inside its write, and their totals settled into it —
   * judged against its balances as they were (`prior`), so a paid stay
   * shortened below what was paid is refused.
   *
   * `save`: the child rows held and written, at most `FOLLOW_MAX` of them.
   * `dry`: a quote — the child rows read without a lock and never written;
   * the row's totals added up from them as the change would leave them, and
   * judged as the save judges them, so a quote refuses what the save refuses
   * and holds nothing. `judged`: a multi-row write (a bulk edit, an import)
   * whose rows were counted and judged before they were written
   * (`beforeEach`): every row follows, and nothing is judged twice.
   */
  async function followAndSettle(
    target: WriteTarget,
    rules: TableRules | null,
    prior: Row,
    after: Row,
    currency: CurrencyOf,
    /** `dry-written`: a quote whose own child rows are written next (a form's lists): the followed rows are written too, holding nothing more, so the lists read them as the save would leave them. */
    mode: 'save' | 'dry' | 'dry-written' | 'judged',
    /** False where the row's price is asked next: its balances are judged once the price is in, not on totals a reduction has yet to follow. */
    judged = true,
    /** What a multi-row write has made for its followers so far (`followChanged`). */
    statements?: FollowSpent,
    /** Whose write it is: the tables moved are told once it has committed ({@link tellFollowed}). */
    context?: WriteContext,
  ): Promise<ReadonlySet<string>> {
    const written = mode === 'dry-written';
    const dry = mode === 'dry' || written;
    const watched = watchedTables(target);
    const followed = await followChanged({
      db: target.db,
      dialect: target.dialect,
      view: target.view,
      rules,
      before: prior,
      after,
      currency,
      zone: (childRules) => zoneFor(childRules, target),
      hold: !dry,
      ...(mode === 'judged' ? { max: Number.POSITIVE_INFINITY, statements } : {}),
      // Adminium's own columns (a copy, the formulas over it): written as a settle writes, judged by no state or seal.
      write: async (table, pks, set) => {
        if (!dry || written) await writeFollowers(target.db, target.dialect)(table, pks, set);
      },
      // An announced figure that moved with its copy is told, as one a settle moved is. A stamp is fired by neither: the follow works out again those that say so.
      ...(dry || context === undefined
        ? {}
        : {
            wrote: async (table, rows) => {
              const child = watched(table.id);
              if (child === null) return;
              for (const { record, before } of rows) {
                const move = moveOf(child, pkOf(table, before), before, record);
                if (move !== null) settledBy(context).push(move);
              }
            },
          }),
    });
    const own = target.table.id;
    for (const moved of followed) {
      const starts = chainStarts(moved.rules, moved.rows).filter((start) => start.rollup.parent === own);
      if (starts.length === 0) continue;
      const key = after[starts[0]!.rollup.parentKey];
      const cap = mode === 'judged' || !judged ? undefined : new Map([[own, new Map([[String(key), prior]])]]);
      if (!dry) {
        await settleChain(target.db, target.dialect, starts, currency, { ...(cap === undefined ? {} : { cap }), followers: context === undefined ? undefined : followersOf(target, context, writeClock(context), limitOf(mode, statements)) });
        continue;
      }
      // A quote: the row's totals from its child rows as the change would leave them, read without a lock.
      const rollups = [...new Set(starts.map((start) => start.rollup))];
      await settleParent(target.db, target.dialect, rollups, key, rollups[0]!.balances, currency, 'plain', {
        key: moved.table.primaryKey,
        rows: moved.rows.map((row) => row.record),
      });
      for (const rollup of rollups) {
        if (!rollup.capped || !judged) continue;
        const refusal = await capRefusal(target.db, own, rollup.parentKey, key, guardedBy(rollup), prior);
        if (refusal !== null) throw refusal;
      }
    }
    // The tables whose rows moved with it.
    return dry || context === undefined ? new Set(followed.filter((moved) => moved.rows.length > 0).map((moved) => moved.table.id)) : rowsFollowed(context, followed);
  }

  /** What the followers of one save may come to: counted with the rest of a multi-row write; without a limit for rows that are kept already. */
  const limitOf = (mode: 'save' | 'judged' | 'dry' | 'dry-written', statements: FollowSpent | undefined): { rows: number; made: number } | null => {
    if (statements !== undefined) return Object.assign(statements, { rows: statements.rows ?? 0 }) as { rows: number; made: number };
    return mode === 'judged' ? null : { rows: 0, made: 0 };
  };

  /**
   * The columns a follow writes — the child columns, and the totals those
   * rows add up into this row with the formulas and balances beside them —
   * refused by name before the first statement when the role may not write them.
   */
  const refuseUngrantedFollow = async (target: WriteTarget, rules: TableRules | null): Promise<void> => {
    if (opts.rights === undefined) return;
    for (const [child, columns] of followColumns(target.view, rules)) {
      refuseUngrantedColumns(await opts.rights(target.connectionId, child), { id: child }, 'update', columns);
    }
    await refuseUngrantedChain(target, followedRollups(target.view, rules));
  };

  /** Whether a write to this table settles a total: a parent's, or its own. */
  const settles = (rules: TableRules | null): boolean => (rules?.rollupsInto?.length ?? 0) + (rules?.ownRollups?.length ?? 0) > 0;

  /** Whether a settle writes to the written row itself: a total over its own child rows, and the balances beside it. */
  const keepsOwnTotals = (rules: TableRules | null): boolean => (rules?.ownRollups?.length ?? 0) > 0;

  /** Whether a written row moves a parent's total, and the parent is then held while it is written. */
  const holdsParent = (rules: TableRules | null): boolean => (rules?.rollupsInto?.length ?? 0) > 0;

  /**
   * The balances of this table a change of `values` moves: its `of` or a
   * `minus` is written — or the link a copied `of` comes through changes (a
   * new visit type, a new fee). With `record`, only a value that differs from
   * the stored one moves it: a whole-row edit sends the fee back unchanged.
   */
  const movedBalances = (rules: TableRules | null, values: Row, record?: Row | null): TableBalance[] => {
    const differs = (column: string) =>
      Object.prototype.hasOwnProperty.call(values, column) && (record === undefined || record === null || !sameValue(values[column], record[column]));
    const copiedThrough = (column: string) => (rules?.copies ?? []).filter((copy) => copy.column === column).map((copy) => copy.via);
    return (rules?.balances ?? []).filter((balance) =>
      [balance.of, ...balance.minus].some((column) => differs(column) || copiedThrough(column).some(differs)),
    );
  };

  /**
   * A row's own totals and balances. A new row's totals are added up (to
   * nothing, usually) and its balances worked out; a changed `of` or `minus`
   * works its balances out again. Given the balances as they were (`before`),
   * a capped one taken below zero refuses the write.
   */
  async function settleOwn(
    rules: TableRules | null,
    target: WriteTarget,
    action: 'create' | 'update',
    row: Row | null,
    values: Row,
    currency: CurrencyOf,
    before?: Row,
    context?: WriteContext,
    /** What the copies that follow one of its totals are told through; false for a quote, which moves none. */
    followers?: TotalFollowers | false,
  ): Promise<void> {
    const own = rules?.ownRollups ?? [];
    const key = row?.[own[0]?.parentKey ?? ''];
    if (own.length === 0 || key === null || key === undefined) return;
    const moved = action === 'create' ? (rules?.balances ?? []) : movedBalances(rules, values);
    // A new row's totals, and the formulas that read them, and what climbs from them; its balances just below.
    if (action === 'create') await settleChain(target.db, target.dialect, own.map((rollup) => ({ rollup, keys: [key] })), currency, { followers });
    // A total between two of its own dates (`rollup.within`), settled again when either bound moves: the month moved, its count with it.
    const ranged = action === 'update' ? own.filter((rollup) => rollup.within !== undefined && (Object.prototype.hasOwnProperty.call(values, rollup.within.from) || Object.prototype.hasOwnProperty.call(values, rollup.within.to))) : [];
    if (ranged.length > 0) await settleChain(target.db, target.dialect, ranged.map((rollup) => ({ rollup, keys: [key] })), currency, { followers });
    if (moved.length === 0) return;
    await settleBalances(target.db, target.dialect, target.table.id, own[0]!.parentKey, moved, key, {
      currencyColumn: rules?.currencyColumn,
      currency,
      formulas: rules?.formulas,
    });
    if (action === 'update' && before === undefined) return;
    const refusal = await capRefusal(target.db, target.table.id, own[0]!.parentKey, key, moved, before, passedBy(context));
    if (refusal !== null) throw refusal;
  }

  /**
   * The totals rows written by a multi-row path move. Most run after their
   * commit, so nothing is refused: those paths may not write a capped balance
   * ({@link refuseGuardedBatch}) unless they bring in history. A parent form's
   * child rows are written inside its transaction, and `cap` judges them
   * there. A total that keeps a balance is settled holding its parent row, in
   * a transaction of its own when there is none.
   */
  async function settle(action: WriteAction, target: WriteTarget, rows: WrittenRow[], settleOpts?: { cap?: boolean; judged?: boolean; context?: WriteContext; statements?: FollowSpent; quote?: boolean | undefined; /** The caller reads what the write leaves, once, at its own end. */ inside?: true }): Promise<void> {
    const rules = rulesOf(target);
    // A change of rows other rows follow (a bulk edit of stays, an import's updates, an undo): the followers are brought into step too.
    const following = action === 'update' && rows.some((row) => row.before !== null && (rules?.follows ?? []).some((follow) => !sameValue(row.before![follow.from], row.record[follow.from])));
    if (rows.length === 0 || (!settles(rules) && !following)) return;
    await refuseUngrantedChain(target, [...(rules?.rollupsInto ?? []), ...(action === 'delete' ? [] : (rules?.ownRollups ?? []))]);
    if (following) await refuseUngrantedFollow(target, rules);
    // Inside the caller's transaction (an undo, a parent form) a follow's refusal takes the whole write back with it.
    // Rows of a bulk edit or an import were counted and judged before they were written (`beforeEach`), and so were rows committed already.
    const followMode = settleOpts?.judged !== true && (settleOpts?.cap === true || inTransaction(target.db)) ? 'save' : 'judged';
    const currency = currencyFor(target);
    const sides = rows.map((row) => (action === 'delete' ? { record: null, before: row.record } : { record: row.record, before: row.before }));
    const settled = async (db: Db): Promise<void> => {
      const within = { ...target, db };
      const clock = settleOpts?.context === undefined ? undefined : writeClock(settleOpts.context);
      const by =
        settleOpts?.context === undefined
          ? undefined
          : { context: settleOpts.context, clock: clock!, quote: settleOpts.quote, followers: followersOf(within, settleOpts.context, clock!, limitOf(inTransaction(target.db) ? 'save' : 'judged', settleOpts.statements)) };
      if (holdsParent(rules)) await holdParents(rules, within, sides, currency, by?.followers);
      if (following) {
        for (const row of rows) {
          if (row.before === null) continue;
          // The row as it now stands, held: its followers are taken after it, as a single change takes them.
          const after = (await fetchHeld(db, target, pkOf(target.table, row.record), true)) ?? null;
          if (after !== null) await followAndSettle(within, rules, row.before, after, currency, followMode, true, settleOpts?.statements, settleOpts?.context);
        }
      }
      await settleRows(rules, within, sides, currency, settleOpts?.cap === true ? 'strict' : undefined, by);
      if (action === 'delete' || (rules?.ownRollups?.length ?? 0) === 0) return;
      const keys = rows.map((row) => row.record[rules!.ownRollups![0]!.parentKey]).filter((key) => key !== null && key !== undefined);
      if (keys.length === 0) return;
      // Its own totals too, and what they feed: a restored or edited row may carry child rows written beside it.
      const starts = rules!.ownRollups!.map((rollup) => ({ rollup, keys }));
      // Added up holding the row, by a statement that begins once it is held: one that waited for another save's hold would
      // add up the rows as they were before that save. A caller's transaction wrote the row, and holds it.
      if (!inTransaction(target.db)) await holdChainWith(db, target.dialect, starts, NO_CURRENCY, false);
      await settleChain(db, target.dialect, starts, currency, { followers: by?.quote === true ? false : by?.followers });
    };
    const run = async (db: Db): Promise<void> => {
      await settled(db);
      if (settleOpts?.inside !== true) await readLeft(db, settleOpts?.context);
    };
    if (inTransaction(target.db)) return run(target.db);
    // The rows are kept already, so a total lost to a race for its row is added up again, never left as it was.
    const told = settleOpts?.context === undefined ? undefined : settledBy(settleOpts.context);
    const before = { told: told?.length ?? 0, made: settleOpts?.statements?.made ?? 0, rows: settleOpts?.statements?.rows ?? 0 };
    await retryLockRace(() => atomically(target, run), {
      tries: SETTLE_TRIES,
      waits: 2,
      also: (error) => error instanceof ConflictError && error.code === 'WRITE_CONFLICT',
      onRetry: () => {
        if (told !== undefined) told.length = before.told;
        if (settleOpts?.statements !== undefined) Object.assign(settleOpts.statements, { made: before.made, rows: before.rows });
      },
    });
  }

  /** One transaction for a write and the totals it moves, unless one is open. */
  async function atomically<T>(target: WriteTarget, run: (db: Db) => Promise<T>): Promise<T> {
    return inTransaction(target.db) ? run(target.db) : beginOn(target.db, freshReads(target)).execute(run);
  }

  /**
   * A table whose rows post into a ledger (as a source, a line, or the parent of lines) is saved reading what is committed
   * (`WriteTarget.committedReads`). So is a table whose rows are orders an add-on prices, or part of one: such a save
   * waits for the order's row, then reads the order's lines and codes — which another save may have written while it waited.
   * So is a table with totals, its own or above it: adding one up would otherwise lock the gaps between the rows it
   * reads, where another save's new row waits while holding what this one asks for next (a deadlock).
   */
  function freshReads<T extends WriteTarget>(target: T, posts?: boolean): T {
    if (target.dialect !== 'mysql' || target.committedReads === true) return target;
    const rules = rulesOf(target);
    return posts === true || holdsParent(rules) || keepsOwnTotals(rules) || postingScope(rules) !== null || rules?.adjust !== undefined || (rules?.adjustParents?.length ?? 0) > 0 ? { ...target, committedReads: true } : target;
  }

  /**
   * Whether one row of a batch update could need the booking guard: it moves
   * the visit, or sets a status that takes time (which may be a cancelled
   * visit booked again). A status step out of counting — marking visits seen
   * or no-show together — needs no lock and goes through as a batch.
   */
  function movesBooking(rule: NonNullable<TableRules['booking']>, row: Row): boolean {
    // Any column that places the row, or the one that decides whether it counts (then only when it does).
    if (!touchesBooking(rule, row)) return false;
    const counted = 'plain' in rule ? rule.plain.countWhere?.column : rule.countWhere.column;
    const others = Object.keys(row).filter((column) => column !== counted);
    return touchesBooking(rule, Object.fromEntries(others.map((column) => [column, row[column]]))) || bookingCounts(rule, row);
  }

  /**
   * Whether an update of a child row can move one of these totals: it writes
   * what a total adds up, links, leaves out or counts — or an input of the
   * formula that works the added-up column out (a line's qty, under its
   * amount). Putting lines in another order moves no total.
   */
  function movesTotal(rules: TableRules | null, rollups: readonly RollupInto[], row: Row): boolean {
    const written = new Set(Object.keys(row));
    for (const formula of touchedFormulas(rules?.formulas ?? [], written)) written.add(formula.column);
    return rollups.some((rollup) =>
      [rollup.sum, rollup.times, rollup.percentBy, rollup.via, rollup.unlessSet, rollup.where?.column, rollup.within?.column, rollup.latest?.of, rollup.latest?.by].some((column) => column !== undefined && written.has(column)),
    );
  }

  /**
   * The booking-day locks of the changed rows of tables that take a resource
   * for a time, among the rows a write names (its child rows): the day each
   * will hold, as {@link RecordWriteService.placeBooked} asks for it.
   */
  async function bookingLockNames(rows: readonly LockNameRow[]): Promise<NamedLock[]> {
    const out: NamedLock[] = [];
    for (const one of rows) {
      const rules = rulesOf(one.target);
      const booking = rules?.booking;
      if (booking === undefined || one.before === null || bookingNeed(booking, one.row, one.before) === null) continue;
      out.push(...bookingLocks(one.target, lockDays(booking, one.row, (await zoneFor(rules, one.target)) ?? 'UTC')));
    }
    return out;
  }

  /** Whether a multi-row write must be refused: rows that each need their slot held, or a balance kept at zero. */
  function refuseGuardedBatch(
    rules: TableRules | null,
    action: WriteAction,
    target: WriteTarget,
    rows: readonly Row[],
    capacity: BeforeEachOptions['capacity'],
    booking?: BeforeEachOptions['booking'],
  ): void {
    if (capacity === 'unchecked') return;
    // A multi-row path settles its totals after it commits, too late to take
    // back a payment the balance had no room for. A parent form's child rows
    // are the exception: written inside the form's transaction, and settled
    // and judged there (`settle` with `cap`).
    const capped = (rules?.rollupsInto ?? []).filter((rollup) => rollup.capped);
    if (capped.length > 0 && !target.db.isTransaction && !(capacity === 'judged' && inTransaction(target.db)) && (action !== 'update' || rows.some((row) => movesTotal(rules, capped, row)))) {
      throw new BalanceBatchError(target.table.name);
    }
    if (action === 'delete') return;
    // A limit is kept only under its pool's lock: a row that could take from one is refused; one leaving what counts passes.
    const limited = rules?.capacityRules !== undefined || rules?.capacityOwners !== undefined;
    // `judged`: rows written under their pools' locks by a caller that judges them there (a form's child rows).
    if (limited && capacity !== 'judged' && rows.some((row) => batchNeedsGuard(target, action, row))) throw new GuardedBatchError(target.table.name);
    if (rules?.booking === undefined) return;
    if (action === 'update' && !rows.some((row) => movesBooking(rules.booking!, row))) return;
    // Rows the caller places one at a time under the locks it named (a hand-over's carried rows).
    if (action === 'update' && booking === 'placed') return;
    throw new GuardedBatchError(target.table.name);
  }

  /**
   * A row of a multi-row update that changes a capped balance's `of` or
   * `minus` (a lower fee), judged once its values are resolved and its hooks
   * have run — against the stored row, so a whole-row edit that sends the
   * fee back unchanged is not one.
   */
  function refuseMovedBalance(
    rules: TableRules | null,
    target: WriteTarget,
    values: Row,
    record: Row | null,
    capacity: BeforeEachOptions['capacity'],
  ): void {
    if (capacity === 'unchecked' || target.db.isTransaction) return;
    if (movedBalances(rules, values, record).some((balance) => balance.cappedBy.length > 0)) throw new BalanceBatchError(target.table.name);
  }

  /**
   * A row of a multi-row update that other rows follow, or that prices its
   * nights again. Its follow runs once the rows are written — too late to
   * take the write back — so whatever could refuse it is judged here, before
   * the first statement: the columns its follow writes (by name), how many
   * rows follow it, and, as for a changed fee, a balance kept at zero or
   * above that the change could move. `worked` are its values after PRICE
   * and FORMULA; `record` the row as stored.
   */
  async function refuseBatchFollow(
    rules: TableRules | null,
    target: WriteTarget,
    given: Row,
    worked: Row,
    record: Row | null,
    match: Row | undefined,
    capacity: BeforeEachOptions['capacity'],
  ): Promise<void> {
    const perNight = rules?.perNight;
    if (perNight !== undefined && repricedBy(perNight, given, record)) refuseMovedBalance(rules, target, worked, record, capacity);
    const moved = movedFollows(rules, worked, record);
    if (moved.length === 0) return;
    await refuseUngrantedFollow(target, rules);
    if (capacity !== 'unchecked' && !target.db.isTransaction && followedRollups(target.view, rules).some((rollup) => rollup.parent === target.table.id && rollup.capped)) {
      throw new BalanceBatchError(target.table.name);
    }
    await refuseTooManyFollowers(target.db, target.view, moved, { ...(match ?? {}), ...(record ?? {}), ...worked });
  }

  /** A create's row as `prepareOne` leaves it: checked, carried, and what its INSERT needs. */
  /** The row an effect moves, prepared for its move (`prepareEffect`). */
  interface PreparedEffect {
    /** Its table, on the venue's clock. */
    target: WriteTarget;
    rules: TableRules | null;
    pk: Row;
    /** The row as read: held, inside the write. */
    before: Row;
    checked: CheckedRow;
    /** The link it was handed a value through (`givenRows`), and the mover's reach its statement still holds it to. */
    via?: string | undefined;
    refine?: ((query: AnyUpdate) => AnyUpdate) | undefined;
  }

  interface PreparedCreate {
    rules: TableRules | null;
    zone: string | undefined;
    /** The values after FORMULA. */
    values: Row;
    checked: CheckedRow;
    /** The codes generated here, and left alone by the hooks: made again when one collides. */
    codes: ColumnCode[];
  }

  /**
   * A new row prepared, the one way a single create and a create with its
   * child rows both do it: FILL, RESOLVE, DECIDE, the before hooks (when
   * asked: a save's own row, outside any transaction), FORMULA, CHECK, then
   * what its numbers need and what its statement is judged by. A quote
   * (`dry`) takes no number: a column that must hold one is given the next
   * as it stands, unclaimed. `grants` refuses, by name, every column the
   * INSERT will write that the role may not — the decided ones included.
   */
  async function prepareOne(input: {
    target: WriteTarget;
    values: Row;
    context: WriteContext;
    clock: WriteClock;
    mode: 'save' | 'dry';
    hooks: boolean;
    recheck?: ((values: Row) => Promise<void>) | undefined;
    mapError?: ((error: unknown) => never) | undefined;
    grants?: boolean | undefined;
  }): Promise<PreparedCreate> {
    const { target, context, clock, mapError } = input;
    refuseUnbuiltTable(target);
    await refuseHeldWrite(target.db, 'create');
    await refuseOwnRecords(target, context);
    await refuseSecondRow(target, context, 1);
    await refuseReviewWrite(target, context, 'create');
    await refusePaymentRows('create', target, context, [{ values: input.values, stored: async () => null }]);
    const given = await sealLanding('create', target, context, input.values, async () => null);
    refuseSecondFactorWrite(rulesOf(target), given, null);
    refuseEarly(target, 'create', given, mapError);
    const hooks = current();
    await freshCodes(target);
    const rules = rulesOf(target);
    const zone = await zoneFor(rules, target);
    // A link the settings fill is filled first: what is copied through it is copied in this save.
    const filled = await fillLinksFromElsewhere(rules, 'create', target, localize(rules, target, fill(rules, 'create', target, context, withoutTypedCodes(rules, context, given), clock.startedAt), zone), settingsReaderOn(opts.settings, target.connectionId));
    const resolved = await fillFromElsewhere(
      rules,
      'create',
      target,
      // A code a person typed is found here: a miss is the caller's to word.
      await guardedValue(() => resolveRow(rules, 'create', target, filled, undefined, context.origin === 'undo', { origin: context.origin, provedAddress: context.provedAddress ?? null, zone, now: clock.startedAt, rights: target.rights }), mapError),
      settingsReaderOn(opts.settings, target.connectionId),
    );
    // DECIDE: what creating the row makes Adminium write (a stamp), before the hooks and CHECK.
    const decided = await decideRow(rules, 'create', resolved, null, decideContext(target, context, stampNow(clock), zone, await peopleDecide(rules, target, context)));
    // A total, a formula and a number are Adminium's alone, whatever a hook set.
    const hooked =
      input.hooks && (await hooks.wants('before', 'create', target, context))
        ? withoutReadOnly(rules, await runBefore(hooks, 'create', target, context, decided, null), context.origin, context.stamps)
        : decided;
    const values = await daysAfterFormulas(rules, 'create', target, context, await formulate(rules, 'create', target, hooked, null, context.origin), null, clock, zone);
    if (values !== given && input.recheck !== undefined) await input.recheck(values);
    const judged = await checkAllOrThrow(rules, 'create', target, context, values, null, mapError);
    // The listing rule, for a writer no person door judged: the new row as its rules filled it.
    if (opts.listings !== undefined && LISTING_ORIGINS.has(context.origin)) await guardedValue(() => opts.listings!(target, judged, null), mapError);
    // What a number without gaps needs at its INSERT, read before any lock is taken; a quote takes none.
    const numbered = input.mode === 'save' ? await prepareNumbers(rules, 'create', target, judged, context.origin, settingsReaderOn(opts.settings, target.connectionId), formulasAfterNumbers(rules) ?? undefined) : await unclaimedNumbers(rules, target, judged);
    const checked = await carry(rules, 'create', target, context, brand(numbered), null, clock);
    // A quote's row is judged on rows read as they are: it holds none it does not write, and waits on no save.
    if (input.mode === 'dry') quoteOnly(checked);
    if (input.grants === true) refuseUngrantedColumns(target.rights, target.table, 'create', Object.keys(checked));
    // Only the codes generated here, and left alone by the hooks, are made again.
    const codes = generatedCodes(rules, filled, context.origin === 'undo').filter((code) => values[code.column] === resolved[code.column]);
    return { rules, zone, values, checked, codes };
  }

  /**
   * A new row as it will stand, as far as can be told before it is written:
   * filled, resolved, decided and worked out on the pool, with nothing
   * checked and nothing claimed. What a tree's child hands to a ledger is
   * mapped from this for the look before the locks (a quantity that is a
   * default, a price that is a copy); the save maps it again from the row as
   * written. Whatever cannot be prepared yet is left as sent.
   */
  async function previewRow(target: WriteTarget, values: Row, context: WriteContext, clock: WriteClock): Promise<Row> {
    try {
      const rules = rulesOf(target);
      const zone = await zoneFor(rules, target);
      const filled = await fillLinksFromElsewhere(rules, 'create', target, localize(rules, target, fill(rules, 'create', target, context, withoutTypedCodes(rules, context, values), clock.startedAt), zone), settingsReaderOn(opts.settings, target.connectionId));
      const resolved = await fillFromElsewhere(rules, 'create', target, await resolveRow(rules, 'create', target, filled, undefined, context.origin === 'undo', { origin: context.origin, provedAddress: context.provedAddress ?? null, zone, now: clock.startedAt, rights: target.rights }), settingsReaderOn(opts.settings, target.connectionId));
      const decided = await decideRow(rules, 'create', resolved, null, decideContext(target, context, stampNow(clock), zone, await peopleDecide(rules, target, context)));
      return await daysAfterFormulas(rules, 'create', target, context, await formulate(rules, 'create', target, decided, null, context.origin), null, clock, zone);
    } catch {
      return values;
    }
  }

  /**
   * A quote's running numbers: none claimed from the counter, none taken in a
   * series. A column that must hold one is given the counter's next as it
   * stands; any other is left empty (the reply never shows one).
   */
  async function unclaimedNumbers(rules: TableRules | null, target: WriteTarget, values: Row): Promise<Row> {
    let out: Row | null = null;
    for (const sequence of rules?.sequences ?? []) {
      if (Object.prototype.hasOwnProperty.call(values, sequence.column) || target.table.columns.get(sequence.column)?.nullable !== false) continue;
      const next = (await opts.sequences?.read(sequenceKey(target.connectionId, target.table, sequence.column)))?.next ?? sequence.start;
      out ??= { ...values };
      out[sequence.column] = sequence.logicalType === 'text' || sequence.logicalType === 'varchar' ? String(next) : next;
    }
    return out ?? values;
  }

  /**
   * A tree row's values as sent, with each link a copy fills (a ticket's
   * event, copied through its type) read through its source without a lock —
   * what its locks and the rows it is tied to are named from. A copy through
   * the row's own parent in the tree reads the parent's values. A link filled
   * by a copy through another copied link is read after it: the copies come in
   * that order (`column-rules.ts`).
   */
  async function peekLinks(row: TreeRow, values: Row, parent: Row | null): Promise<Row> {
    const rules = rulesOf(row.target);
    const copies = rules?.copies ?? [];
    const links = new Set([
      ...(rules?.rollupsInto ?? []).map((rollup) => rollup.via),
      ...(row.target.table.table?.stateParents ?? []).flatMap((p) => [p.via, ...(p.links ?? []).map((link) => link.via)]),
    ]);
    // The copied links those links are copied through, all the way down.
    for (let i = copies.length - 1; i >= 0; i -= 1) {
      const copy = copies[i]!;
      if (links.has(copy.column) && copies.some((other) => other.column === copy.via)) links.add(copy.via);
    }
    let out: Row | null = null;
    for (const copy of copies) {
      if (!links.has(copy.column)) continue;
      const sent = values[copy.column];
      if (copy.mode === 'default' && sent !== null && sent !== undefined) continue;
      out ??= { ...values };
      if (copy.via === row.node.via?.column) {
        out[copy.column] = parent?.[copy.from] ?? null;
        continue;
      }
      const link = (out ?? values)[copy.via];
      if (link === null || link === undefined) continue;
      const db = row.target.db;
      const found = (await db
        .selectFrom(copy.toTable)
        .select(sql<unknown>`${sql.ref(copy.from)}`.as('value'))
        .where((eb) => eb(db.dynamic.ref(copy.toColumn), '=', link))
        .executeTakeFirst()) as { value?: unknown } | undefined;
      out[copy.column] = found?.value ?? null;
    }
    return out ?? values;
  }

  /**
   * Every row outside a tree that its rows are tied to, held for ALL of them
   * at once, before the root's INSERT, in the one order every writer takes:
   * the totals they climb into, top-down; then the parents whose states
   * judge them; then the rows they link to, for share. A row's own parent in
   * the tree is new, and nobody else can hold it.
   */
  async function holdOutside(db: Db, dialect: Dialect, rows: readonly TreeRow[], peeked: ReadonlyMap<TreeRow, Row>, currency: CurrencyOf, followers: TotalFollowers): Promise<HeldBalances> {
    const starts: ClimbStart[] = [];
    const parents = new Map<string, { table: string; key: string; keys: unknown[] }>();
    const linked = new Map<string, { table: string; key: string; keys: unknown[] }>();
    const add = (into: typeof parents, table: string, key: string, value: unknown) => {
      if (value === null || value === undefined) return;
      const entry = into.get(`${table}\u0000${key}`) ?? { table, key, keys: [] };
      entry.keys.push(value);
      into.set(`${table}\u0000${key}`, entry);
    };
    for (const row of rows) {
      const values = peeked.get(row) ?? row.node.values;
      const own = row.node.via?.column;
      for (const rollup of rulesOf(row.target)?.rollupsInto ?? []) {
        const key = values[rollup.via];
        if (rollup.via !== own && key !== null && key !== undefined) starts.push({ rollup, keys: [key] });
      }
      for (const parent of row.target.table.table?.stateParents ?? []) {
        if (parent.via !== own) add(parents, parent.table, parent.key, values[parent.via]);
        for (const link of parent.links ?? []) add(linked, link.table, link.key, values[link.via]);
      }
      // The order a row is part of (a code typed on it, money given back): held as a parent is, before the row goes in.
      for (const parent of rulesOf(row.target)?.adjustParents ?? []) {
        if (parent.via !== own) add(parents, parent.order, parent.orderKey, values[parent.via]);
      }
      // What a new row waits for through its links (`states.create`): read for share, with the others, not row by row.
      for (const link of (row.target.table.table?.stateLinks ?? []).filter((l) => l.via !== own && waitVias(row.target.table.table?.states?.create?.requires).includes(l.via))) {
        add(linked, link.table, link.key, values[link.via]);
      }
    }
    const held = await holdChainWith(db, dialect, starts, currency, true, undefined, followers);
    const sorted = (map: typeof parents) => [...map.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, entry]) => entry);
    for (const entry of sorted(parents)) await holdKeys(db, dialect, entry.table, entry.key, entry.keys, false);
    for (const entry of sorted(linked)) await holdKeys(db, dialect, entry.table, entry.key, entry.keys, true);
    return held;
  }

  async function runBefore(
    hooks: RecordHooks,
    action: WriteAction,
    target: WriteTarget,
    context: WriteContext,
    values: Row,
    record: Row | null,
  ): Promise<Row> {
    const event: BeforeWriteEvent = { action, target, values: { ...values }, record, context };
    await hooks.before(event);
    const out = valuesAfterHooks(target, values, event.values);
    // A hook makes no answer either: what it left is judged as what the writer sent was.
    if (action !== 'delete') refuseAnswersWrite(target, context, action === 'create' ? { action, created: [out] } : { action, values: [out], stored: [record] });
    // What the hook judged on travels with the values to the UPDATE's own WHERE, beside what the writer saw (kept by valuesAfterHooks).
    // Where both name a column, the writer's value stands: a hook reading the row as it is now never excuses a writer who saw it otherwise.
    return action === 'update' && event.expect !== undefined && Object.keys(event.expect).length > 0 ? attachExpect(out, { ...event.expect, ...(expectOf(out) ?? {}) }) : out;
  }

  async function statement<T>(run: () => Promise<T>, mapError: ((error: unknown) => never) | undefined): Promise<T> {
    try {
      return await run();
    } catch (error) {
      // A row that moved away from the lock it was named by (an effect's, judged inside the statement) is the retry's, never a refusal.
      if (error instanceof LockMoved) throw error;
      if (mapError !== undefined) mapError(error);
      throw error;
    }
  }

  /**
   * A whole write, locks and commit included. A lock conflict can surface
   * where no `statement` is watching — the `FOR UPDATE` on a parent's
   * balance, a named lock, the COMMIT itself — so ONLY a lock conflict, and
   * a statement cut off for its time, are handed to the caller's `mapError`
   * here (`db-errors.ts` rule 5). Anything else has already been through it,
   * or never should be.
   */
  async function conflicted<T>(run: () => Promise<T>, mapError: ((error: unknown) => never) | undefined): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (mapError !== undefined && (isWriteConflict(error) || isStatementCutOff(error))) mapError(error);
      throw error;
    }
  }

  /*
   * POSTINGS. A table's rule may hand its rows to an add-on's ledger. The
   * writer peeks before the transaction (what fires, what it stands on) and
   * posts inside it, with this service's own preparation, holds and settle.
   */
  const ledgerWriter = createLedgerWriter({
    ledgers: opts.ledgers,
    rulesOf,
    withRights,
    prepare: async (target, values, context, clock) => {
      const prepared = await prepareOne({ target, values, context, clock, mode: 'save', hooks: false, grants: true });
      return { rules: prepared.rules, checked: prepared.checked, codes: prepared.codes };
    },
    insert: async (target, checked, codes) => (await insertWithCodes(target, checked as CheckedRow, codes, undefined)).row,
    // Bound as any written value is: a time for a column that keeps a zone is spelled as each engine takes it.
    insertRaw: (target, values) =>
      insertRow(
        target.db,
        target.dialect,
        target.table,
        Object.fromEntries(Object.entries(values).map(([column, value]) => [column, target.table.columns.has(column) ? bindWriteValue(target.table.columns.get(column)!, value, target.dialect) : value])) as CheckedRow,
      ),
    fetchHeld: (target, key) => fetchHeld(target.db, target, key, true),
    // A planned change is prepared as an effect's row is: stamps, formulas and checks from the stored row, and its
    // table's states judging the move as one Adminium makes — listed from where the row is, whatever the saver's role.
    change: async (target, set, key, before, context, clock) => {
      const rules = rulesOf(target);
      const states = target.table.table?.states;
      const moving = states !== undefined && Object.prototype.hasOwnProperty.call(set, states.column) && !sameValue(set[states.column], before[states.column]);
      let declared = context;
      if (moving) {
        const to = String(set[states.column]);
        // What could not be judged inside another row's write: a move that sets off effects, or waits for another row.
        const waits = Object.values(states.moves).some((list) => list.some((move) => typeof move === 'object' && move.to === to && waitVias(move.requires).length > 0));
        // As for an effect's row: only an effect this very move would set off (one that starts from the state it moves to).
        if ((states.effects ?? []).some((their) => !isChangeEffect(their) && their.on.to === to) || waits) {
          throw new StateMoveRefused(`An add-on's plan cannot move a ${target.table.name} row: its move sets off effects or waits for another row.`, { column: states.column, to });
        }
        declared = { ...context, declared: { from: String(before[states.column] ?? states.initial), to } };
      }
      const zone = await zoneFor(rules, target);
      let values = await prepareValues(rules, 'update', target, declared, set, clock.startedAt);
      values = await decideRow(rules, 'update', values, before, decideContext(target, declared, stampNow(clock), zone, await peopleDecide(rules, target, declared)));
      values = await formulate(rules, 'update', target, values, before, declared.origin);
      values = await daysAfterFormulas(rules, 'update', target, declared, values, before, clock, zone);
      const checked = await carry(rules, 'update', target, declared, await checkAllOrThrow(rules, 'update', target, declared, values, before, undefined), before, clock);
      await updateRows(target.db, target.dialect, target.table, checked, key);
      return (await fetchByPk(target.db, target.table, key)) ?? null;
    },
    // An amount decided for the row that posted: Adminium's own statement — no state or lock of the row judges it. The row's
    // formulas that read it are worked out again, and the totals and balances it moves settled against what the save holds.
    decide: async (target, pk, set, before) => {
      const rules = rulesOf(target);
      const currency = currencyFor(target);
      const written = brand(await formulate(rules, 'update', target, set, before, 'ledger'));
      const held = await holdParents(rules, target, [{ record: { ...before, ...written }, before }], currency);
      const ownMoved = movedBalances(rules, written, before);
      const ownBefore = ownMoved.some((balance) => balance.cappedBy.length > 0) ? await holdOwn(rules, target, pk, ownMoved, currency) : undefined;
      await updateRows(target.db, target.dialect, target.table, written, pk);
      const after = (await fetchByPk(target.db, target.table, pk)) ?? null;
      if (after === null) return null;
      await settleRows(rules, target, [{ record: after, before }], currency, held);
      if (ownMoved.length > 0) await settleOwn(rules, target, 'update', after, written, currency, ownBefore);
      return (await fetchByPk(target.db, target.table, pk)) ?? null;
    },
    limited: (target) => hasLimits(target.table),
    poolNames: async (rows) => (rows.length === 0 ? [] : capacityLockNames(rows[0]!.target.db, rows.map((row) => ({ target: row.target, row: row.row, before: row.before, prepared: row.before !== null })))),
    judge: async (db, rows, context, clock) => {
      await judgeCapacity(db, rows.map((row) => ({ target: row.target, pk: row.pk, row: row.row, before: row.before })), { clock, origin: context.origin, aside: asideOf(context), mode: 'save' });
    },
    fetch: (target, key) => fetchByPk(target.db, target.table, key),
    updateRaw: (target, set, key) => updateRows(target.db, target.dialect, target.table, set as CheckedRow, key),
    hooked: (target, action, context) => current().wants('before', action, target, context),
    refuseUngranted: async (target, action, columns) => {
      refuseUngrantedColumns(target.rights, target.table, action, [...columns]);
      await refuseUngrantedChain(target, rulesOf(target)?.rollupsInto ?? []);
    },
    starts: chainStarts,
    hold: (target, starts) => holdChain(target.db, target.dialect, starts, currencyFor(target)),
    settle: async (target, starts, held) => {
      await settleChain(target.db, target.dialect, starts, currencyFor(target), { cap: held });
    },
    // Written as a settle writes: what follows is Adminium's own columns, judged by no state and refused by nothing.
    follow: async (target, rules, before, after) => {
      await followAndSettle(target, rules, before, after, currencyFor(target), 'judged');
    },
  });

  /** A step of the ledger's, with its refusal recorded for an operator BEFORE the door words it its own way (a public door names nothing). */
  const ledgerStep = <T>(run: () => Promise<T>, about: { target: WriteTarget; context: WriteContext }, mapError: ((error: unknown) => never) | undefined): Promise<T> =>
    guardedValue(() => ledgerWriter.audited(run, about), mapError);

  /*
   * THE PRICE QUESTION. A table's rule may say an add-on lowers the price of
   * its rows. A save that moves an order's price looks before its
   * transaction (which orders, and whether their add-on can be asked), holds
   * each order before its own statement, and asks — once an order — after
   * the statement and before the totals are settled.
   */
  const adjuster = createAdjuster({
    ledgers: opts.ledgers,
    rulesOf,
    withRights,
    hooked: (target, action, context) => current().wants('before', action, target, context),
    update: async (target, set, key) => {
      await updateRows(target.db, target.dialect, target.table, brand(set), key);
    },
    insert: async (target, rows) => startsNew(target, rows, await insertRowsForKeys(target.db, target.dialect, target.table, rows.map((row) => brand(row)))),
    remove: async (target, match) => {
      await deleteRows(target.db, target.table, match);
    },
    currency: (target) => currencyFor(target)(),
    zone: async (target) => target.timezone ?? (await opts.timezoneOf?.(target.connectionId)) ?? 'UTC',
    customerKey: opts.customerKey,
    rolesOf: opts.rolesOf,
    personReads: opts.personReads,
    refundNotSent: async (target) => (await opts.paymentRows?.(target))?.refund?.notSent,
  });

  /*
   * THE DESIGN QUESTION. A line's table may say an add-on checks the design
   * a line names. A save that makes or changes such a line, or the features
   * it pays for, asks — once a table — after its statements and before any
   * price or total, in the save's transaction (`check/step.ts`).
   */
  const designCheck = createDesignCheck({ ledgers: opts.ledgers, rulesOf, fileFacts: opts.fileFacts });

  /** One order a save is about to price: held, as it stood before the save's own statement. */
  interface PricedOrder {
    for: AdjustFor;
    key: unknown;
    /** Null for an order the save itself makes. */
    stood: Row | null;
    touches: boolean;
    /** The order as just written, when the save has it in hand. */
    order?: Row | undefined;
    /** Whether the save's own settle works this order's totals out afterwards (a line that adds up into it). */
    settled: boolean;
    /** `post`: the rule that records what the order used fires in this save. */
    point?: 'line' | 'post' | undefined;
    /** Whether the save changes WHICH reductions the order has, or only what its lines are worth. */
    changes?: 'uses' | 'lines' | undefined;
    /** The row is money given back from the order: its price is not moved — what the refund comes to is decided. */
    refund?: boolean | undefined;
    /** The typed code this save moves here from another order, or from none, by its key: what it holds, this order never took. */
    came?: { column: string; key: string } | undefined;
    /** The rows of the order this save changed or took away; none for rows it only added. Absent: the order's own row. */
    changed?: readonly ChangedRow[] | undefined;
  }

  /**
   * The orders a row is PART of — a line, a typed code, money given back —
   * each read and held before the row's own statement, lower key first: every
   * writer of an order's rows takes the order first, so two of them never
   * wait on each other crosswise. `rows`: the row as it is and as it will be
   * (a row moved to another order holds both).
   */
  async function holdOrders(
    db: Db,
    peeked: AdjustPeek,
    input: {
      target: WriteTarget;
      rules: TableRules | null;
      rows: readonly (Row | null | undefined)[];
      /** A change: what it sends, and the row read AGAIN once its orders are held — what it really moves is told from that, never from a look taken before. */
      change?: { sent: Row; again: () => Promise<Row | null> } | undefined;
      /** The row is taken away by this save. */
      gone?: boolean | undefined;
      quote?: boolean | undefined;
    },
  ): Promise<PricedOrder[]> {
    const held: { order: AdjustFor; parents: AdjustParent[]; key: unknown; stood: Row; settled: boolean }[] = [];
    const names = new Set<string>();
    for (const order of peeked.orders) {
      const keys = new Map<string, { key: unknown; settled: boolean; parents: AdjustParent[] }>();
      for (const parent of input.rules?.adjustParents ?? []) {
        if (parent.order !== order.target.table.id) continue;
        // A row that is no line of the order (a voided one, a kind the rule leaves out), made or taken away, moves no price.
        const part = parent.as === 'line' && parent.part !== undefined ? order.adjust.parts[parent.part] : undefined;
        const removed = parent.as === 'codes' ? order.adjust.codes?.removed : undefined;
        const apart = (row: Row): boolean =>
          part !== undefined
            ? (part.unlessSet !== undefined && !isLine({ unlessSet: part.unlessSet }, row)) || (part.only !== undefined && Object.prototype.hasOwnProperty.call(row, part.only.column) && !isLine({ only: part.only }, row))
            : removed !== undefined && row[removed] !== null && row[removed] !== undefined;
        if (input.change === undefined && input.rows.every((row) => row === null || row === undefined || apart(row))) continue;
        const settled = (input.rules?.rollupsInto ?? []).some((rollup) => rollup.parent === parent.order && rollup.via === parent.via);
        for (const row of input.rows) {
          const key = row?.[parent.via];
          if (key === null || key === undefined) continue;
          const known = keys.get(String(key));
          keys.set(String(key), { key, settled: settled || known?.settled === true, parents: [...(known?.parents ?? []), parent] });
        }
      }
      // Lower key first, as the database orders them: two writers of two orders never wait on each other crosswise.
      const ordered = [...keys.keys()].sort((a, b) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? (BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0) : a < b ? -1 : a > b ? 1 : 0));
      for (const name of ordered) {
        const { key, settled, parents } = keys.get(name)!;
        const at = { [order.adjust.key]: key };
        const orderTarget = { ...order.target, db };
        // An order whose totals this save's own settle does not work out (a code typed on it) is settled by the price step, climbing:
        // the rows its totals climb into are held first, as a line's writer holds them.
        if (input.quote !== true && !settled && input.target.dialect !== 'sqlite') {
          const looked = (await fetchByPk(db, order.target.table, at)) ?? null;
          if (looked !== null) await holdChainWith(db, input.target.dialect, chainStarts(rulesOf(orderTarget), [{ record: looked, before: looked }]), NO_CURRENCY, false);
        }
        // (A quote holds nothing: it reads the order as it is.)
        const stood = (input.quote === true ? await fetchByPk(db, order.target.table, at) : await fetchHeld(db, orderTarget, at, true)) ?? null;
        // An order that is not there prices nothing: the row's own link refuses the write, where it must.
        if (stood === null) continue;
        held.push({ order, parents, key, stood, settled });
        names.add(`${order.target.table.id}|${name}`);
      }
    }
    const change = input.change;
    // A code typed, changed or taken off changes which reductions the order has; a line, what its lines are worth.
    const changes = (parents: readonly AdjustParent[]): 'uses' | 'lines' => (parents.some((parent) => parent.as === 'codes') ? 'uses' : 'lines');
    /** Money given back, and nothing else of the order. */
    const givesBack = (parents: readonly AdjustParent[]): boolean => parents.length > 0 && parents.every((parent) => parent.as === 'refund');
    const rowsOf = (parents: readonly AdjustParent[], before: Row | null | undefined, after: Row | null): ChangedRow[] => (before === null || before === undefined ? [] : parents.map((parent) => ({ as: parent.as, part: parent.part, before, after })));
    if (change === undefined) return held.map((one) => ({ for: one.order, key: one.key, stood: one.stood, touches: true, settled: one.settled, changes: changes(one.parents), refund: givesBack(one.parents), changed: input.gone === true ? rowsOf(one.parents, input.rows[0], null) : [] }));
    // Every writer of the row takes its order first, so the row is now as this change will find it.
    const now = await change.again();
    const out: PricedOrder[] = [];
    for (const one of held) {
      const moving = one.parents.filter((parent) => movedInputs(parent.inputs, change.sent, now).length > 0);
      // Moved to another order while this one waited: the orders it is now part of are named again.
      for (const parent of moving) {
        const key = now?.[parent.via];
        if (input.quote !== true && key !== null && key !== undefined && !names.has(`${parent.order}|${String(key)}`)) throw new LockMoved('order');
      }
      // A change that repeats what the row holds moves no price: nobody is asked, and an order whose price stands refuses nothing.
      const pk = input.target.table.primaryKey[0];
      const came = pk !== undefined && now !== null && moving.some((parent) => parent.as === 'codes' && String(now[parent.via] ?? '') !== String(one.key)) ? { column: pk, key: String(now[pk]) } : undefined;
      if (moving.length > 0) out.push({ for: one.order, key: one.key, stood: one.stood, touches: true, settled: one.settled, changes: changes(moving), refund: givesBack(moving), came, changed: rowsOf(moving, now, { ...now, ...change.sent }) });
    }
    return out;
  }

  /**
   * Each order priced, after the save's statement and before its totals.
   * Where no settle of the save's own follows for an order (a code typed on
   * it adds up into nothing), its balances are worked out here from what the
   * price wrote, and a capped one is judged against the order as it was held.
   */
  async function adjustHeld(
    db: Db,
    priced: readonly PricedOrder[],
    /** `made`: the rows this save has just written — the refund rows among them are the ones whose amount it decides. */
    input: { mode: 'save' | 'dry'; context: WriteContext; clock: WriteClock; expects?: boolean | undefined; made?: readonly { table: string; row: Row }[] | undefined },
  ): Promise<AdjustedOrder[]> {
    const out: AdjustedOrder[] = [];
    for (const one of priced) {
      // Money given back moves no price: the refund's own amount is decided, from the order as it would be without what was returned.
      const result =
        one.refund === true
          ? await adjuster.refund(db, { for: one.for, key: one.key, stood: one.stood, mode: input.mode, context: input.context, clock: input.clock, made: input.made ?? [] })
          : await adjuster.run(db, { for: one.for, key: one.key, order: one.order, stood: one.stood, touches: one.touches, mode: input.mode, context: input.context, clock: input.clock, expects: input.expects, point: one.point, changes: one.changes, came: one.came, changed: one.changed });
      if (result === null) continue;
      out.push({ ...result, table: one.for.target.table.id, key: one.key });
      if (one.settled || (Object.keys(result.wrote).length === 0 && result.changedLines === 0)) continue;
      const orderTarget = { ...one.for.target, db };
      const orderRules = rulesOf(orderTarget);
      const at = { [one.for.adjust.key]: one.key };
      const own = orderRules?.ownRollups ?? [];
      if (input.mode === 'dry') {
        // A quote shows its own rows: the order's totals as the price leaves them, judged as the save judges them — never the totals the order feeds.
        if (own.length === 0) continue;
        await settleParent(db, orderTarget.dialect, own, one.key, orderRules?.balances ?? [], currencyFor(orderTarget), 'plain');
        const refusal = await capRefusal(db, orderTarget.table.id, own[0]!.parentKey, one.key, orderRules?.balances ?? [], one.stood ?? undefined);
        if (refusal !== null) throw refusal;
        continue;
      }
      // The order's totals over its lines added up again (a line's net moved with its reduction), the formulas and balances beside them, a capped
      // one judged, and the totals above the order that those feed (a customer's spend)…
      const followers = followersOf(orderTarget, input.context, input.clock);
      await settleOwn(orderRules, orderTarget, 'create', { ...(one.stood ?? {}), ...at }, {}, currencyFor(orderTarget), one.stood ?? undefined, undefined, followers);
      // …which an order with no totals of its own feeds from its row as written.
      if (own.length > 0 || (orderRules?.rollupsInto?.length ?? 0) === 0) continue;
      const after = (await fetchByPk(db, orderTarget.table, at)) ?? null;
      await settleRows(orderRules, orderTarget, [{ record: after, before: one.stood }], currencyFor(orderTarget));
    }
    return out;
  }

  /**
   * What a save hands, before its locks, to the rule that records an order's
   * uses: every row a use could be of. Nothing for an order with no such rule.
   */
  const usesNamed = async (order: AdjustFor | undefined, from: { key?: unknown; typed?: readonly string[] | undefined; order?: { row: Row; context: WriteContext } | undefined }): Promise<UsesFor[]> => {
    const posting = order?.adjust.uses;
    if (order === undefined || posting === undefined) return [];
    return [{ table: order.target.table.id, posting, ...(from.key === undefined || from.key === null ? {} : { key: String(from.key) }), uses: await adjuster.candidates(order.target.db, order, from) }];
  };
  /** Whether the rule that records an order's uses fires among the calls a save's look found. */
  const recordsUses = (order: AdjustFor | undefined, calls: readonly { posting: { id: string }; phase: string; role?: string | undefined }[] | undefined): boolean =>
    order?.adjust.uses !== undefined && (calls ?? []).some((call) => call.posting.id === order.adjust.uses && call.phase !== 'reverse' && (call.role ?? 'source') === 'source');
  /** A use the ledger refused under its lock, answered as the code's own refusal (see `usesRefusal`). */
  const usesRefused =
    (adjusted: readonly AdjustedOrder[], context: WriteContext) =>
    (error: unknown): never => {
      throw usesRefusal(error, adjusted, adjustOrigin(context));
    };
  /** What each order priced at that rule's point really used: the posting step's to write. */
  const usesRecorded = (adjusted: readonly AdjustedOrder[]): UsesFor[] =>
    adjusted.flatMap((one) => (one.recorder === undefined ? [] : [{ table: one.table, posting: one.recorder, key: String(one.key), uses: one.uses }]));

  /** A row of a many-row write that would hand something to a ledger, or move an order's price: refused by either, one row at a time. */
  const refuseBatch = async (input: Parameters<typeof ledgerWriter.refuseBatch>[0]): Promise<(Record<string, { code: string }> | null)[]> => {
    const posts = await ledgerWriter.refuseBatch(input);
    const prices = await adjuster.refuseBatch(input);
    return posts.map((issue, index) => issue ?? prices[index] ?? null);
  };

  /** A write that moves an order's price cannot be made inside a transaction somebody else opened: it is made on its own. */
  const pricedAlone = (): PostingRefusedError => new PostingRefusedError('This is saved one row at a time: it changes what an order costs.', { reason: 'one-at-a-time' });

  /** A table's own price rule with the add-on that answers it, for a look at an order not made yet; null while it is not there or cannot be asked. */
  const priceOf = async (target: WriteTarget, context: WriteContext): Promise<AdjustFor | null> => {
    try {
      return (await adjuster.peek({ target, rules: rulesOf(target), action: 'create', values: null, context }))?.orders.find((order) => order.target.table.id === target.table.id && order.decider !== null) ?? null;
    } catch (error) {
      if (error instanceof PostingRefusedError) return null;
      throw error;
    }
  };

  const service: RecordWriteService = {
    get hooks() {
      return current();
    },

    get leave() {
      return opts.leave?.();
    },

    wants: (timing, action, target, context) => current().wants(timing, action, target, context),

    mirrors: (target) => mirrored(target),

    async check(action, target, context, given, checkOpts) {
      refuseLeaveWrite(target, context, 'other', opts.leave?.() !== undefined);
      refuseKeptWrite(target, context);
      refuseMembershipWrite(target, context, action === 'update' ? { action, values: given, stored: checkOpts?.stored } : { action });
      refuseQuizWrite(target, context, action === 'update' ? { action, values: given, stored: checkOpts?.stored } : { action });
      refuseAnswersWrite(target, context, action === 'update' ? { action, values: given, stored: checkOpts?.stored } : { action, ...(action === 'create' ? { created: given } : {}) });
      if (action === 'update') await refuseQuizFormChange(target, context, 'update', given.map((values, index) => ({ values, stored: checkOpts?.stored?.[index] })));
      await opts.holdsSourceDoor?.(target, context, action === 'update' ? { action, values: given, stored: checkOpts?.stored } : action === 'create' ? { action, values: given } : { action });
      if (action !== 'delete') refuseUnbuiltTable(target);
      await refuseHeldWrite(target.db, action);
      if (action !== 'delete') await refuseOwnRecords(target, context);
      else await refuseSealedDelete(target, context);
      if (action === 'create' && checkOpts?.fillsHeldRow !== true) await refuseSecondRow(target, context, given.length);
      await refuseReviewWrite(target, context, action === 'delete' ? 'delete' : 'bulk');
      const heldOf = (values: Row, index: number) => async () => checkOpts?.stored?.[index] ?? (action === 'create' ? null : await fetchMatched(target, values));
      await refusePaymentRows(action, target, context, given.map((values, index) => ({ values, stored: heldOf(values, index) })));
      const rows: Row[] = [];
      const seals = await sealsLanding(action, target, context);
      for (const [index, values] of given.entries()) rows.push(await sealLanding(action, target, context, values, heldOf(values, index), seals));
      if (action !== 'delete') await freshCodes(target);
      const rules = rulesOf(target);
      refuseGuardedBatch(rules, action, target, rows, checkOpts?.capacity);
      // Rows written through the statements post nothing: one that would hand something to a ledger is refused here, by name.
      const unposted = await refuseBatch({ target, rules, action, context, rows: rows.map((values) => ({ values })), history: checkOpts?.capacity === 'unchecked' });
      const clock = writeClock(context);
      const now = clock.startedAt;
      const memo: CopyMemo = new Map();
      const out: (CheckedRow | null)[] = [];
      const issues: (FieldIssues | null)[] = [];
      /** The venue's zone for a file's stamps, read once for the batch. */
      let stampZone: { zone: string | undefined } | undefined;
      for (const [index, row] of rows.entries()) {
        if (unposted[index] != null) {
          issues.push(unposted[index] as FieldIssues);
          out.push(null);
          continue;
        }
        const early = earlyIssues(target, row);
        if (early !== null) {
          issues.push(early);
          out.push(null);
          continue;
        }
        // No stored row here: an update's formulas are worked out by a path that reads one (`beforeEach`).
        const prepared = await lookupIssue(prepareValues(rules, action, target, context, row, now, memo));
        if (isLookupIssue(prepared)) {
          issues.push(prepared.issues);
          out.push(null);
          continue;
        }
        // A line of a file somebody brings in is their create: the stamps it leaves out are written (`decide.ts`).
        let stamped: Row = prepared;
        if (action === 'create' && context.stamps === 'left-out') {
          try {
            stamped = await decideRow(rules, 'create', prepared, null, decideContext(target, context, stampNow(clock), (stampZone ??= { zone: await zoneFor(rules, target) }).zone, await peopleDecide(rules, target, context)));
          } catch (error) {
            const column = String(((error as { details?: { column?: unknown } }).details?.column ?? '') || 'row');
            issues.push({ [column]: { code: 'not-allowed' } });
            out.push(null);
            continue;
          }
        }
        let formulated = await formulate(rules, action, target, stamped, null, context.origin);
        // …and those of its stamps that count days its formulas work out, once they are.
        if (action === 'create' && context.stamps === 'left-out' && hasStampsAfterFormulas(rules)) {
          try {
            formulated = await daysAfterFormulas(rules, 'create', target, context, formulated, null, clock, (stampZone ??= { zone: await zoneFor(rules, target) }).zone);
          } catch (error) {
            const column = String(((error as { details?: { column?: unknown } }).details?.column ?? '') || 'row');
            issues.push({ [column]: { code: 'not-allowed' } });
            out.push(null);
            continue;
          }
        }
        // A place and an area as their columns keep them: a line of a file is read as a save is.
        const geo = action === 'delete' ? null : await geoValues(target, formulated);
        const values = geo?.values ?? formulated;
        // Judged again as it will be written: a row made in a state its table starts in reaches that state's point without being sent it.
        const [late] = action === 'delete' ? [null] : await refuseBatch({ target, rules, action, context, rows: [{ values }], history: checkOpts?.capacity === 'unchecked' });
        if (late != null) {
          issues.push(late as FieldIssues);
          out.push(null);
          continue;
        }
        const own = checkRow(judgedBy(rules, target, context), action, values, { dialect: target.dialect, was: checkOpts?.stored?.[index] ?? null, columns: target.table.columns });
        const issue = mergeIssues(
          mergeIssues(mergeIssues(mergeIssues(geo?.issues ?? null, allowanceRefusal(target, action, values, checkOpts?.stored?.[index] ?? null)?.fields ?? null), own), await boundIssues(rules, action, target, context, values, null)),
          mergeIssues(
            mergeIssues(await linkIssues(rules, action, target, context, values), action === 'delete' ? null : reservedIssue(rules, values)),
            // A change judged here (an import's preview of a hooked table) is judged against the row it matched.
            mergeIssues(await linkableIssues(rules, action, target, context, values, checkOpts?.stored?.[index] ?? null, own), await fileIssues(action, target, context, values, checkOpts?.stored?.[index] ?? null)),
          ),
        );
        // An intro offer added to an order that stands, or in a file of lines: sold with its order alone.
        if (action === 'create' && target.table.table?.newcomer !== undefined) refuseSoldAlone(target.table, 'create', values, null, context);
        // When, and by whom, a column may change: a new row, or a change judged against the row it matched.
        if (issue === null) {
          const guarded = await judgeChangeGuards(rules, action, target, context, values, checkOpts?.stored?.[index] ?? null);
          if (guarded.refusal !== null) throw guarded.refusal;
        }
        issues.push(issue);
        if (issue === null && checkOpts?.quote === true) {
          // Rows judged and never written (an import's preview): no number is claimed for them.
          const carried = await carry(rules, action, target, context, brand(await unclaimedNumbers(rules, target, values)), null, clock);
          quoteOnly(carried);
          out.push(carried);
          continue;
        }
        out.push(issue === null ? await carry(rules, action, target, context, await numbered(rules, action, target, context, brand(values)), null, clock) : null);
      }
      return { rows: out, issues };
    },

    async create(input) {
      // A row made from a template is written as a tree, with the template's rows below it (`crud/from-template.ts`).
      if (namesTemplate(input.target.table, input.values)) {
        const outcome = await service.createTree({
          root: { name: input.target.table.name, target: input.target, values: input.values, at: [], children: [] },
          context: input.context,
          mode: 'save',
          ...(input.leaveDoor === true ? { leaveDoor: true as const } : {}),
          // The template's rows, and nothing else, below it.
          maxRows: 0,
          // One that takes a resource for a time is placed as a create places it, its template's rows with it.
          placeRoot: true,
          announce: async (written) => {
            if (written.node.at.length === 0) await input.announce(written.record, written.record);
            else await input.announceChild?.(written.node.target.table, written.record);
          },
          mapError: (error) => {
            if (input.mapError !== undefined) input.mapError(error);
            throw error;
          },
        });
        return outcome.root;
      }
      const { context } = input;
      const target = freshReads(await withRights(input.target));
      const leave = opts.leave?.();
      refuseLeaveWrite(target, context, input.leaveDoor === true ? 'single-create' : 'other', leave !== undefined);
      refuseKeptWrite(target, context);
      refuseMembershipWrite(target, context, { action: 'create' });
      await refuseBookKept(target, context, [{ values: input.values, stored: async () => null }]);
      refuseQuizWrite(target, context, { action: 'create' });
      refuseAnswersWrite(target, context, { action: 'create', created: [input.values] });
      await opts.holdsSourceDoor?.(target, context, { action: 'create', values: [input.values] });
      const hooks = current();
      // One clock for the write: its start for what is prepared here, its locked instant for what is judged under the locks.
      const clock = writeClock(context);
      const { rules, zone, checked, codes } = await prepareOne({
        target,
        values: input.values,
        context,
        clock,
        mode: 'save',
        hooks: true,
        recheck: input.recheck,
        mapError: input.mapError,
      });
      // An intro offer is sold with its order, judged there.
      if (target.table.table?.newcomer !== undefined) await guarded(async () => refuseSoldAlone(target.table, 'create', checked, null, context), input.mapError);
      const currency = currencyFor(target);
      // A leave request, decided under its person's lock. An app's sample rows bring their state with them.
      const leaveStep: LeaveStep | null = rules?.leave === undefined || context.origin === 'import' ? null : { target, context, action: 'create', values: checked, rule: rules.leave };
      if (leaveStep !== null && leave === undefined) throw new RuleNotBuiltError(target.table.id, 'leave');
      let leaveAfter: (() => void) | null = null;
      await refuseUngrantedChain(target, [...(rules?.rollupsInto ?? []), ...(rules?.ownRollups ?? [])]);
      // A new row that moves its parent, or the earlier rows it supersedes (history moves nothing).
      const movesParent = context.origin !== 'import' && movesOnCreate(target.table);
      const booking = rules?.booking;
      const need = booking === undefined ? null : bookingNeed(booking, checked, null);
      const now = new Date();
      const limits = (rules?.capacityRules?.length ?? 0) > 0;
      // What the row hands to an add-on's ledger, looked at before any lock: null for a table with no rule that fires now.
      const about = { target, context };
      // (Inside a transaction somebody else opened nothing can be worked out first: such a row is refused below, and made on its own.)
      if (!inTransaction(target.db)) await ledgerStep(() => ledgerWriter.settleBefore([{ target, rules, action: 'create', before: null, after: checked }], context), about, input.mapError);
      /** What the rule that records an order's uses is handed before the locks: filled once the price's own look is taken, just below. */
      const usesBefore: UsesFor[] = [];
      let posting = await ledgerStep(() => ledgerWriter.peek({ target: { ...target, timezone: zone }, rules, action: 'create', before: null, after: checked, context, uses: usesBefore }), about, input.mapError);
      // Inside a transaction somebody else opened no named lock can be taken (on one engine at all): a row that would post is made on its own.
      const alone = (id: string) => ledgerStep(() => Promise.reject(new PostingRefusedError('This is saved one row at a time: it hands something to an add-on.', { reason: 'one-at-a-time', posting: id })), about, input.mapError);
      if (posting !== null && inTransaction(target.db)) await alone(posting.calls[0]!.posting.id);
      // Which orders the row moves the price of — itself, when its rows are orders — and whether their add-on can be asked: before any lock.
      const pricing = await ledgerStep(() => adjuster.peek({ target: { ...target, timezone: zone }, rules, action: 'create', values: checked, context }), about, input.mapError);
      if (pricing !== null && inTransaction(target.db)) await ledgerStep(() => Promise.reject(pricedAlone()), about, input.mapError);
      // (A new order has no code on it yet: the offers there to be asked about are all a use could be of. Named with its locks, below.)
      const ownOrder = pricing?.orders.find((order) => order.target.table.id === target.table.id);
      // The add-ons that check the design a new line names, or the line a new paid feature is of: held against an update for the save.
      const checks = designCheck.addOnsOf([target]);
      if (checks.length > 0) await designCheck.refresh();
      let adjusted: AdjustedOrder[] = [];
      /** Whether the look was taken again, from a row this save stored and took back (`StalePeek`). */
      let lookedAgain = false;
      let posted: PostedOutcome[] = [];
      const writeRow = async (db: Db) => {
        // A try that is run again starts from nothing: what an undone try posted was undone with it.
        posted = [];
        startAgain(context);
        const peeked = posting;
        const within = { ...target, db, timezone: zone, origin: context.origin };
        // The limits this row takes from, judged under their locks (the write's clock is read first, inside).
        if (limits) await judgeRows(db, [{ target: within, pk: null, row: checked, before: null }], { clock, origin: context.origin, aside: asideOf(context), mode: 'save' }, input.mapError);
        leaveAfter = null;
        const leaveHere: LeaveStep | null = leaveStep === null ? null : { ...leaveStep, target: within };
        // "Anyone" comes back as the person the guard picked, written and reported with the row.
        // A leave request comes back with its count and the state it starts in.
        const placed =
          booking !== undefined && need !== null
            ? brand({ ...checked, ...(await guardedValue(() => checkBooking(booking, within, { row: checked, before: null, need, now }), input.mapError)) })
            : leaveHere !== null
              ? brand({ ...checked, ...(await guardedValue(() => leave!.decide(db, leaveHere), input.mapError)) })
              : checked;
        // A parent this row moves (`moveOnCreate`): the totals its move climbs into, held with this row's own, top-down,
        // before the parent itself is held — the order a change of the parent takes them in.
        if (movesParent && target.dialect !== 'sqlite') {
          const also = [...(await parentMoveStarts(db, within, context, clock, placed)), ...(await supersedeStarts(db, within, context, clock, placed))];
          if (also.length > 0) await holdChainWith(db, target.dialect, [...chainStarts(rules, [{ record: placed, before: null }]), ...also], NO_CURRENCY, false);
        }
        // The parents whose totals this row moves, held before it is written.
        const held = await holdParents(rules, within, [{ record: placed, before: null }], currency, followersOf(within, context, clock));
        // And the row a line that posts belongs to.
        if (peeked !== null) await ledgerWriter.holdParents(db, target, rules, [placed]);
        // And the order a line, a typed code or a refund is part of.
        const orders = pricing === null ? [] : await holdOrders(db, pricing, { target: within, rules, rows: [placed] });
        // A copy that follows its parent, read again from the parent as held: a change of it meanwhile would not have reached this row.
        const followed = brand(await followNow({ db, dialect: target.dialect, rules, values: placed, currency, stamps: { table: target.table, stored: null, zone: () => zoneFor(rules, target) } }));
        const counted = brand(afterCounted(rules, 'create', context.origin, followed, await claimSequences(rules, 'create', within, followed, opts.sequences)));
        const out = await insertWithCodes(within, counted, codes, input.mapError);
        // Its days, what they charge and who is told: in this transaction, so a refusal takes the row back too.
        if (leaveHere !== null) leaveAfter = await guardedValue(() => leave!.write(db, leaveHere, out.row, null, (starts) => settleChain(db, target.dialect, starts, NO_CURRENCY, { cap: 'strict', followers: followersOf(within, context, clock) })), input.mapError);
        // The design a line names (or the line a paid feature is of), asked once the row is in: before its price and its totals.
        if (checks.length > 0) {
          const asked = designCheck.linesOf(within, out.row, null, 'all');
          if (asked.length > 0) await guarded(() => designCheck.run(db, asked, { mode: 'save', context }), input.mapError);
        }
        // The price, asked once the row is in and before any total is worked out: the settle below reads the reductions it writes.
        if (pricing !== null) {
          const own = pricing.orders.find((order) => order.target.table.id === target.table.id);
          const made: PricedOrder[] = own === undefined ? [] : [{ for: own, key: out.row[own.adjust.key], stood: null, touches: true, order: out.row, settled: true, point: recordsUses(own, peeked?.calls) ? 'post' : 'line' }];
          adjusted = await ledgerStep(() => adjustHeld(db, [...made, ...orders], { mode: 'save', context, clock, made: [{ table: target.table.id, row: out.row }] }), about, input.mapError);
        }
        await guarded(async () => {
          await settleRows(rules, within, [{ record: out.row, before: null }], currency, held, { context, clock });
          await settleOwn(rules, within, 'create', out.row, out.values, currency, undefined, context, followersOf(within, context, clock));
        }, input.mapError);
        // What the row hands to a ledger: after its own totals, on the same transaction — a refusal undoes the row too.
        if (peeked !== null) {
          // The row as its own totals left it: what is due on it is read from there.
          // (…and a refund as it was just decided: what it gives back to a card is the amount Adminium worked out.)
          const settled = keepsOwnTotals(rules) || adjusted.some((one) => one.refund !== undefined) ? await readAgain(db, target.table, out.row) : out.row;
          posted = await ledgerStep(() => ledgerWriter.postStep(db, peeked, { target: { ...target, timezone: zone }, rules, action: 'create', before: null, row: settled, context, clock, uses: usesRecorded(adjusted) }).catch(usesRefused(adjusted, context)), about, input.mapError);
        }
        // The look before the locks saw nothing to hand over, and the row as stored has something (a value its parent
        // gave it changed meanwhile, or the database filled a column itself): nothing is stored unposted. The row is
        // taken back and the save made again from a look at it as stored — once; inside somebody's transaction it
        // cannot be taken back, and is refused as any row that posts there is.
        else if (ledgerWriter.firesAsStored({ target: { ...target, timezone: zone }, rules, row: out.row })) {
          if (inTransaction(target.db)) await alone('');
          if (!lookedAgain) throw new StalePeek(out.row);
          await guarded(() => Promise.reject(new ConflictError('The row this one reads from changed at the same moment. Try again.', 'WRITE_CONFLICT', { retry: true, table: target.table.id })), input.mapError);
        }
        // SEAL again over the row's own totals, once they are added up.
        const sealing = sealsOf(checked);
        if (sealing !== undefined && keepsOwnTotals(rules)) await sealRows(db, target.table, pkOf(target.table, out.row), sealing, writeSeals);
        await readLeft(db, context, posted);
        // The row as its own totals left it: the INSERT returned it before they were added up.
        // …or as an amount decided for it left it.
        // …or as the price left it.
        return keepsOwnTotals(rules) || posted.some((call) => call.decided.length > 0) || adjusted.length > 0 ? { ...out, row: await readAgain(db, target.table, out.row) } : out;
      };
      // A page that goes live, or moves: written under its table's lock, judged again there (`landing/seal.ts`).
      const pages = await movesPages(target, [{ values: checked }]);
      const write = addressLocked(target, pages, writeRow);
      let days: readonly string[] = [];
      if (booking !== undefined && need !== null) {
        days = lockDays(booking, checked, zone ?? 'UTC');
        if (days.length === 0) await guarded(() => Promise.reject(bookingRefusal('BOOKING_OUT_OF_RANGE', bookingColumn(booking))), input.mapError);
      }
      // A number without gaps is taken under the series' lock, held until the row commits.
      const series = numberLockName(target.table, checked);
      const save = (peeked: typeof posting) => conflicted(
        () =>
          peeked !== null || pricing !== null || leaveStep !== null
            ? // A row that posts, or moves an order's price, or is a leave request, always writes under one lock call: its own limits, its day, its series and the
              // add-on's rows it stands on — and, with nothing to name, in a plain transaction, the add-ons it asks held against an update.
              withDeciders([...new Set([...(peeked?.addOns ?? []), ...(pricing?.addOns ?? []), ...checks])].sort(), () =>
                withLimitLocks(
                  target,
                  async () => [
                    ...(limits ? await capacityLockNames(target.db, [{ target: { ...target, timezone: zone }, row: checked, before: null, prepared: true }]) : []),
                    ...bookingLocks(target, days),
                    ...(pages?.locks ?? []),
                    ...(series === null ? [] : seriesOf(rules, target.table, checked).map((name) => ({ name, busy: 'NUMBER_BUSY' as const }))),
                    ...(leaveStep === null ? [] : await guardedValue(() => leave!.names(leaveStep, null), input.mapError)),
                    // (Every row a use could be of, looked up again at each attempt: an offer switched on a moment ago is in the next one.)
                    ...(peeked === null
                      ? []
                      : await ledgerStep(
                          async () => {
                            usesBefore.splice(0, usesBefore.length, ...(await usesNamed(ownOrder, { order: { row: checked, context } })));
                            return peeked.names(checked);
                          },
                          about,
                          input.mapError,
                        )),
                  ],
                  write,
                  clock,
                ),
              )
            : withDeciders(checks, () => limits
            ? // The pools' locks and the numbers' series, in one call: one order for every writer.
              withLimitLocks(
                target,
                async () => [
                  ...(await capacityLockNames(target.db, [{ target: { ...target, timezone: zone }, row: checked, before: null, prepared: true }])),
                  ...(pages?.locks ?? []),
                  ...(series === null ? [] : seriesOf(rules, target.table, checked).map((name) => ({ name, busy: 'NUMBER_BUSY' as const }))),
                ],
                write,
                clock,
              )
            : days.length > 0
              ? withBookingLock({ ...target, timezone: zone }, days, write)
              : series !== null && !inTransaction(target.db)
                ? withNamedLock(target, series, 'NUMBER_BUSY', write)
                : pages === null && (settles(rules) || series !== null || postingScope(rules) !== null || movesParent || checks.length > 0)
                  ? // A table with a posting rule too: a row stored that turns out to post must be one that can be taken back.
                    // A row that moves its parent too: the totals that move climbs into are held for the whole write.
                    // A line whose design is asked about too: a refused design takes the row back with it.
                    atomically(target, write)
                  : // (A page's lock is taken before its transaction opens.)
                    write(target.db)),
        input.mapError,
      );
      const { row, values: written } = await save(posting).catch(async (error: unknown) => {
        if (!(error instanceof StalePeek)) throw error;
        const stored = error.row;
        lookedAgain = true;
        posting = await ledgerStep(() => ledgerWriter.peek({ target: { ...target, timezone: zone }, rules, action: 'create', before: null, after: stored, context, uses: usesBefore }), about, input.mapError);
        return save(posting);
      });
      (leaveAfter as (() => void) | null)?.();
      const { afterCommit } = input;
      const follow = async (on: WriteTarget): Promise<void> => {
        await tellSamples(on, context, { created: [{ table: on.table, row }], effects: guardOf(checked)?.effected, postings: posted });
        handToPostings(context, posted);
        await input.announce(row, written, posted, adjusted);
        await tellSettled(on, context);
        await toldPeople('create', on, context, row, null);
        if (await hooks.wants('after', 'create', on, context)) {
          await hooks.after({ action: 'create', target: on, record: row, before: null, context });
        }
        await recountAfter(on, context);
      };
      if (afterCommit === undefined) await follow(target);
      else afterCommit.add(() => follow({ ...target, db: afterCommit.db }));
      return row;
    },

    async createTree(asked) {
      // Each row made from a template, with the template's rows below it: counted beside what the door may send.
      const templated = await withTemplateRows(asked.root);
      const input = templated.added === 0 ? asked : { ...asked, root: templated.root, maxRows: (asked.maxRows ?? TREE_MAX_ROWS) + templated.added };
      const { context, mode } = input;
      const hooks = current();
      const clock = writeClock(context);
      const dry = mode === 'dry';
      /** A refusal about one row of the tree, through the door's own mapping. */
      const at = async <T>(node: TreeNode, run: () => Promise<T>): Promise<T> => {
        try {
          return await run();
        } catch (error) {
          if (error instanceof LockMoved || error instanceof TreeSignal) throw error;
          return input.mapError(error, node.at);
        }
      };

      // 1. Every row's place, level by level, and what the role may write in each table — read outside any transaction.
      const rights = new Map<string, WriteTarget>();
      const withGrants = async (target: WriteTarget): Promise<WriteTarget> => {
        const known = rights.get(target.table.id);
        if (known !== undefined) return { ...target, rights: known.rights };
        const granted = await withRights(target);
        rights.set(target.table.id, granted);
        return granted;
      };
      const rootRow: TreeRow = { node: input.root, target: await withGrants(input.root.target), parent: null, index: 0, depth: 0 };
      const levels: TreeRow[][] = [[rootRow]];
      for (let depth = 0; depth < 2; depth += 1) {
        const next: TreeRow[] = [];
        for (const row of levels[depth]!) {
          const counted = new Map<string, number>();
          for (const child of row.node.children) {
            const index = counted.get(child.name) ?? 0;
            counted.set(child.name, index + 1);
            next.push({ node: child, target: await withGrants(child.target), parent: row, index, depth: depth + 1 });
          }
        }
        if (next.length === 0) break;
        levels.push(next);
      }
      const everyRow = levels.flat();
      // So many rows below one create and no more, whichever door sent them.
      const most = input.maxRows ?? TREE_MAX_ROWS;
      if (everyRow.length - 1 > most) {
        await at(rootRow.node, () => Promise.reject(new ValidationFailedError(`A create carries ${String(most)} rows below it at most.`, { child: levels[1]![0]!.node.name, reason: 'too-many' })));
      }
      // A leave table takes a person's request at the root of a tree, and no row below one.
      const leave = opts.leave?.();
      for (const [index, row] of everyRow.entries()) refuseLeaveWrite(row.target, context, index === 0 && input.leaveDoor === true ? 'single-create' : 'other', leave !== undefined);
      for (const row of everyRow) refuseKeptWrite(row.target, context);
      for (const row of everyRow) refuseMembershipWrite(row.target, context, { action: 'create' });
      for (const row of everyRow) await refuseBookKept(row.target, context, [{ values: row.node.values, stored: async () => null }]);
      for (const row of everyRow) refuseQuizWrite(row.target, context, { action: 'create' });
      for (const row of everyRow) refuseAnswersWrite(row.target, context, { action: 'create', created: [row.node.values] });
      for (const row of everyRow) await opts.holdsSourceDoor?.(row.target, context, { action: 'create', values: [row.node.values] });
      // A table only Adminium writes takes no row of a person's tree, at its root or below.
      for (const row of everyRow) await refuseHeldWrite(row.target.db, 'create');
      for (const row of everyRow) await refuseOwnRecords(row.target, context);
      // A table kept to one row takes one at most, and none while it holds its row.
      const perTable = new Map<string, { target: WriteTarget; count: number; node: TreeNode }>();
      for (const row of everyRow) {
        const seen = perTable.get(row.target.table.id);
        if (seen === undefined) perTable.set(row.target.table.id, { target: row.target, count: 1, node: row.node });
        else seen.count += 1;
      }
      for (const one of perTable.values()) await at(one.node, () => refuseSecondRow(one.target, context, one.count));
      for (const row of everyRow) await refuseReviewWrite(row.target, context, 'create');
      for (const row of everyRow) await refusePaymentRows('create', row.target, context, [{ values: row.node.values, stored: async () => null }]);
      // A child table a before hook runs for cannot take rows here: a hook may write through its own connection, which waits on this transaction.
      for (const row of everyRow.slice(1)) {
        refuseUnbuiltTable(row.target);
        // A row below that takes a resource for a time is placed under its day's lock on a staff save (`placed`, below); a quote's or a guest's is refused.
        if (rulesOf(row.target)?.booking !== undefined && (dry || context.origin === 'public')) await at(row.node, () => Promise.reject(new GuardedBatchError(row.target.table.name)));
        if (await hooks.wants('before', 'create', row.target, context)) {
          await at(row.node, () =>
            Promise.reject(
              new ValidationFailedError(`${row.target.table.name} runs a hook, so its rows cannot be written with the row they belong to.`, {
                child: row.node.name,
                reason: 'hooked',
              }),
            ),
          );
        }
      }
      /*
       * A ROOT THAT TAKES A RESOURCE FOR A TIME (a booking, a cover). With
       * rows below it, or as a quote, it is refused as it always was: such a
       * row is written alone. A save of the one row, from a door that asks
       * for it (`placeRoot`: the desk's create with a retry key), is made as
       * a single create makes it (`create`): its day's lock is named with the
       * write's other locks, and the row is judged under it, inside the
       * transaction. The rows its own template gives it are no reason to
       * refuse it: nobody sent them. So a create sent with a retry key, which
       * comes this way to be found again, is placed like any other; and a
       * second key for a time that is taken is refused by the rule, as an
       * unkeyed create is.
       * The public door asks for more (`with-rows`): its rows below are written
       * under that lock, and its quote is judged by the rule without one.
       */
      const rootBooking = rulesOf(rootRow.target)?.booking;
      const rootPlaced = input.placeRoot === 'with-rows' || (input.placeRoot === true && !dry && everyRow.length === 1 + templated.added);
      if (rootBooking !== undefined && !rootPlaced) await at(rootRow.node, () => Promise.reject(new GuardedBatchError(rootRow.target.table.name)));
      // A leave request is saved alone, under its person's lock: no quote through here (the dry-run has its own answer), and no rows below it.
      const rootLeave = rulesOf(rootRow.target)?.leave;
      const leaveRoot: LeaveStep | null = rootLeave === undefined || context.origin === 'import' ? null : { target: rootRow.target, context, action: 'create', values: {}, rule: rootLeave };
      if (leaveRoot !== null && leave === undefined) await at(rootRow.node, () => Promise.reject(new RuleNotBuiltError(rootRow.target.table.id, 'leave')));
      if (leaveRoot !== null && (dry || everyRow.length > 1)) await at(rootRow.node, () => Promise.reject(new GuardedBatchError(rootRow.target.table.name)));
      let leaveAfter: (() => void) | null = null;

      /*
       * A retry of a create already made answers the rows it stored, with
       * nothing written — and nothing prepared: its before hooks do not run
       * again, and what it carries is not judged again against a world the
       * first send changed (the files a sign-off's first send named are that
       * sign-off's now, and a second judging would refuse them).
       */
      const replayed = async (db: Db): Promise<TreeOutcome | null> => {
        if (dry || input.replay === undefined) return null;
        const found = await input.replay(db);
        return found === null ? null : { mode, root: found.root, rows: found.rows, capacity: [], replayed: true };
      };
      const before = await replayed(rootRow.target.db);
      if (before !== null) return before;

      // 2. The root, prepared as a single create prepares its row; its before hooks run for a save only.
      const root = await at(rootRow.node, () =>
        prepareOne({ target: rootRow.target, values: rootRow.node.values, context, clock, mode, hooks: !dry, grants: true }),
      );
      // What the rule must check of the root (nothing for a row that holds no time), and the day it is locked by.
      const rootNeed = rootBooking === undefined ? null : bookingNeed(rootBooking, root.checked, null);
      const rootDays = rootBooking === undefined || rootNeed === null ? [] : lockDays(rootBooking, root.checked, root.zone ?? 'UTC');
      if (rootBooking !== undefined && rootNeed !== null && rootDays.length === 0) {
        await at(rootRow.node, () => Promise.reject(bookingRefusal('BOOKING_OUT_OF_RANGE', bookingColumn(rootBooking))));
      }
      /*
       * A ROW BELOW THAT TAKES A RESOURCE FOR A TIME (a batch's machine
       * booking): placed as the root is. Its day's lock — the resource's, for
       * a plain rule — is named from the values it was sent with, beside the
       * write's other locks, and the row is judged under it inside the
       * transaction, before it is written: a time that is taken refuses the
       * whole tree. A row whose resource or time is filled only once it is
       * prepared (no lock could be named for it) is refused as before:
       * written one at a time.
       */
      const placedDays = new Map<TreeRow, readonly string[]>();
      if (!dry) {
        for (const row of everyRow.slice(1)) {
          const booking = rulesOf(row.target)?.booking;
          if (booking === undefined) continue;
          placedDays.set(row, lockDays(booking, row.node.values, (await zoneFor(rulesOf(row.target), row.target)) ?? 'UTC'));
        }
      }
      // Every column the tree's totals write in other rows, granted, before anything is written.
      for (const target of rights.values()) {
        const rules = rulesOf(target);
        await at(rootRow.node, () => refuseUngrantedChain(target, [...(rules?.rollupsInto ?? []), ...(rules?.ownRollups ?? [])]));
      }
      const currency = currencyFor(rootRow.target);

      // What each row says of the rows outside the tree it will be tied to: its values as sent, a copied link read through its source.
      const peeked = new Map<TreeRow, Row>();
      if (!dry) {
        for (const row of everyRow) {
          const own = row === rootRow ? (root.checked as Row) : row.node.values;
          peeked.set(row, row === rootRow ? own : await peekLinks(row, own, peeked.get(row.parent!) ?? null));
        }
      }

      // What the tree hands to an add-on's ledger, looked at before any lock: the root as prepared, each child as it will stand as far as can be told.
      const about = { target: rootRow.target, context };
      /** What the rule that records an order's uses is handed before the locks: filled once the price's own look is taken, below. */
      const treeUses: UsesFor[] = [];
      const treePosting = dry
        ? null
        : await at(rootRow.node, async () => {
            const looked: TreeRowIn[] = [];
            // No row of it hands a ledger anything: there is nothing to look at them for.
            if (everyRow.every((row) => postingScope(rulesOf(row.target)) === null)) return null;
            for (const row of everyRow) {
              const rules = rulesOf(row.target);
              looked.push({ target: { ...row.target, timezone: row.target.timezone ?? root.zone }, rules, row: row === rootRow ? (root.checked as Row) : await previewRow(row.target, peeked.get(row) ?? row.node.values, context, clock), parent: row.parent === null ? null : everyRow.indexOf(row.parent), path: row.node.at });
            }
            await ledgerWriter.audited(() => ledgerWriter.settleBefore(looked.map((row) => ({ target: row.target, rules: row.rules, action: 'create' as const, before: null, after: row.row })), context), about);
            return ledgerWriter.audited(() => ledgerWriter.treePeek(looked, context, treeUses), about);
          });

      // Which orders the tree's rows move the price of — the root, a child that is an order, or an order outside the tree a row is part
      // of — and whether their add-on can be asked. A quote asks too: it says what the save would cost.
      // The add-ons that check the designs the tree's lines name: held against an update for the write, as the ones that price it.
      const treeChecks = designCheck.addOnsOf(everyRow.map((row) => row.target));
      if (treeChecks.length > 0) await designCheck.refresh();
      const treePricing = await at(rootRow.node, () =>
        ledgerWriter.audited(async () => {
          const found = new Map<string, AdjustFor>();
          // Once a table: every row of a tree is a create, and which orders a create moves turns on its table alone.
          const looked = new Set<string>();
          for (const row of everyRow) {
            if (looked.has(row.target.table.id)) continue;
            looked.add(row.target.table.id);
            const peekedRow = await adjuster.peek({ target: { ...row.target, timezone: row.target.timezone ?? root.zone }, rules: rulesOf(row.target), action: 'create', values: row === rootRow ? root.checked : row.node.values, context });
            for (const order of peekedRow?.orders ?? []) if (!found.has(order.target.table.id)) found.set(order.target.table.id, order);
          }
          return found.size === 0 ? null : { orders: [...found.values()], addOns: [...new Set([...found.values()].map((order) => order.adjuster.addOn))].sort() };
        }, about),
      );

      /** Every row a use of an order made in this tree could be of — the codes typed in it, the offers there to be asked about — looked up again at each attempt. */
      const nameUses = async (): Promise<void> => {
        if (treePosting === null || treePricing === null) return;
        const named: UsesFor[] = [];
        for (const order of treePricing.orders) {
          if (!recordsUses(order, treePosting.calls)) continue;
          const codes = order.adjust.codes;
          const typed = codes === undefined ? [] : everyRow.filter((row) => row.target.table.id === order.target.view.table(codes.table).id).map((row) => row.node.values[codes.typed]).filter((value) => value !== null && value !== undefined && value !== '').map(String);
          // (The root, prepared, when it is the order itself: a row below is prepared only once it is written.)
          named.push(...(await usesNamed(order, { typed, ...(order.target.table.id === rootRow.target.table.id ? { order: { row: root.checked, context } } : {}) })));
        }
        treeUses.splice(0, treeUses.length, ...named);
      };

      // 3. The locks a save names: every limit the rows may take from, and every series they number in.
      const lockNames = async (): Promise<NamedLock[]> => {
        if (dry) return [];
        const limits = await capacityLockNames(
          rootRow.target.db,
          everyRow.map((row) => ({
            target: { ...row.target, timezone: row.target.timezone ?? root.zone },
            row: row === rootRow ? (root.checked as Row) : row.node.values,
            before: null,
            prepared: row === rootRow,
          })),
        );
        const series = everyRow.flatMap((row) =>
          seriesOf(rulesOf(row.target), row.target.table, row === rootRow ? root.checked : row.node.values).map((name) => ({ name, busy: 'NUMBER_BUSY' as const })),
        );
        return [
          ...limits,
          ...bookingLocks(rootRow.target, rootDays),
          ...[...placedDays.entries()].flatMap(([row, days]) => bookingLocks(row.target, days)),
          ...series,
          ...saleLocks(everyRow.map((row) => ({ target: row.target, row: row === rootRow ? (root.checked as Row) : row.node.values, parent: row.parent === null ? null : row.parent === rootRow ? (root.checked as Row) : row.parent.node.values }))),
          ...(input.locks ?? []),
          ...(leaveRoot === null ? [] : await at(rootRow.node, () => leave!.names({ ...leaveRoot, values: root.checked as Row }, null))),
          ...(treePosting === null
            ? []
            : await ledgerWriter.audited(async () => {
                await nameUses();
                return treePosting.names();
              }, about)),
        ];
      };

      /** The announced figures the tree's rows moved, as the try that commits leaves them. */
      let figures: SettledMove[] = [];
      /** The whole write, inside one transaction holding `names`. */
      const run = async (trx: Db): Promise<TreeOutcome> => {
        // The instant every rule of this write judges by: now, under the locks.
        clock.locked(trx);
        leaveAfter = null;
        // 5. The retry key again, under the locks: a twin that waited on them finds the rows the first one made.
        const again = await replayed(trx);
        if (again !== null) throw new TreeSignal('replayed', again);
        // 6. The person found or made by address (a save only; never a quote).
        const person = dry || input.identity === undefined ? {} : await at(rootRow.node, () => input.identity!(trx));
        // 7a. A parent outside the tree a row moves (`moveOnCreate`): the totals its move climbs into, top-down, before any parent is held.
        if (!dry && rootRow.target.dialect !== 'sqlite') {
          const also: ClimbStart[] = [];
          for (const row of everyRow) {
            if (!movesOnCreate(row.target.table) || context.origin === 'import') continue;
            also.push(...(await at(row.node, () => parentMoveStarts(trx, { ...row.target, db: trx }, context, clock, peeked.get(row) ?? row.node.values))));
            also.push(...(await at(row.node, () => supersedeStarts(trx, { ...row.target, db: trx }, context, clock, peeked.get(row) ?? row.node.values))));
          }
          if (also.length > 0) await holdChainWith(trx, rootRow.target.dialect, also, NO_CURRENCY, false);
        }
        // 7. Every row outside the tree it is tied to, held for ALL rows at once in the one order: totals top-down, parents, linked rows for share.
        const held = dry ? new Map<string, Map<string, Row>>() : await at(rootRow.node, () => holdOutside(trx, rootRow.target.dialect, everyRow, peeked, currency, followersOf({ ...rootRow.target, db: trx, timezone: rootRow.target.timezone ?? root.zone }, context, clock)));
        // 7b. The write's own rows it changes besides the tree, held last (the own rows' place in the order); a quote's, only read.
        const ownRows = input.ownRows === undefined ? [] : await at(rootRow.node, () => input.ownRows!(trx, dry ? 'dry' : 'save'));
        const heldKey = new Set<string>();
        for (const [table, rows] of held) for (const key of rows.keys()) heldKey.add(`${table}\u0000${key}`);

        // 8. The rows, root first, then each level in request order.
        const written = new Map<TreeRow, Row>();
        // Each row as prepared: what its fingerprints are sealed from again once the totals below it are in.
        const preparedOf = new Map<TreeRow, CheckedRow>();
        const inTree = new Map<string, Row>();
        const writeRow = async (row: TreeRow, prepared: PreparedCreate): Promise<Row> => {
          preparedOf.set(row, prepared.checked);
          // A quote's parent among its own rows is emptied as a save's would be; a real row it leaves alone.
          const guard = dry ? guardOf(prepared.checked) : undefined;
          if (guard !== undefined) guard.quoteOwns = (table, key) => inTree.has(treeRowId(table, key));
          const within: WriteTarget = { ...row.target, db: trx, timezone: prepared.zone ?? row.target.timezone };
          const parent = row.parent === null ? null : written.get(row.parent)!;
          await input.checks?.(trx, row.node, prepared.checked, parent);
          // An intro offer, sold to somebody new alone: under their lock (`book/newcomer.ts`).
          if (within.table.table?.newcomer !== undefined) {
            if (parent === null) refuseSoldAlone(within.table, 'create', prepared.checked, null, context);
            else await judgeSale(within, trx, prepared.checked, parent, { locked: !dry, context, sent: row.node.values, parentSent: row.parent === null ? null : row.parent === rootRow ? (root.checked as Row) : row.parent.node.values });
          }
          // A row that takes a resource for a time, judged under its day's lock: "anyone" comes back as the person the rule picked.
          const booking = row === rootRow ? rootBooking : placedDays.has(row) ? prepared.rules?.booking : undefined;
          const need = booking === undefined ? null : row === rootRow ? rootNeed : bookingNeed(booking, prepared.checked, null);
          // A row below judged under the lock named for it: one whose day is only known now, or another than it was sent with, was named no lock.
          if (row !== rootRow && booking !== undefined && need !== null) {
            const days = lockDays(booking, prepared.checked, prepared.zone ?? 'UTC');
            if (days.length === 0) throw bookingRefusal('BOOKING_OUT_OF_RANGE', bookingColumn(booking));
            if (!sameDays(days, placedDays.get(row) ?? [])) throw new GuardedBatchError(row.target.table.name);
          }
          const leaveHere: LeaveStep | null = row === rootRow && leaveRoot !== null ? { ...leaveRoot, target: within, values: prepared.checked as Row } : null;
          const placed =
            booking !== undefined && need !== null
              ? brand({ ...prepared.checked, ...(await checkBooking(booking, { ...within, origin: context.origin }, { row: prepared.checked, before: null, need, now: new Date() })) })
              : leaveHere !== null
                ? brand({ ...prepared.checked, ...(await leave!.decide(trx, leaveHere)) })
                : prepared.checked;
          // The root was prepared before the write began: a copy that follows its parent is read again from the parent, held.
          const current = !dry && row === rootRow ? brand(await followNow({ db: trx, dialect: within.dialect, rules: prepared.rules, values: placed, currency, stamps: { table: within.table, stored: null, zone: () => zoneFor(prepared.rules, within) } })) : placed;
          const counted = dry ? (row === rootRow && input.look !== undefined ? brand({ ...current, ...Object.fromEntries(Object.entries(input.look.standIn).filter(([column]) => (current[column] ?? null) === null)) }) : current) : brand(afterCounted(prepared.rules, 'create', context.origin, current, await claimSequences(prepared.rules, 'create', within, current, opts.sequences)));
          let out: { row: Row; values: CheckedRow };
          try {
            out = await insertWithCodes(within, counted, prepared.codes, undefined, true);
          } catch (error) {
            // A twin with the same retry key committed first: its rows are answered once this transaction is gone.
            if (row === rootRow && input.replay !== undefined && !dry && isUniqueViolation(error)) throw new TreeSignal('twin', null, error);
            throw error;
          }
          written.set(row, out.row);
          const key = keyOf(row.target.table, out.row);
          if (key !== null) inTree.set(treeRowId(row.target.table.id, key), out.row);
          // Its days, what they charge and who is told, in this transaction.
          if (leaveHere !== null) leaveAfter = await leave!.write(trx, leaveHere, out.row, null, (starts) => settleChain(trx, within.dialect, starts, NO_CURRENCY, { cap: 'strict', followers: followersOf(within, context, clock) }));
          return out.row;
        };
        await at(rootRow.node, async () => {
          const values = Object.keys(person).length === 0 ? root : { ...root, checked: brand({ ...root.checked, ...person }) };
          const made = await writeRow(rootRow, values);
          await input.inside?.(trx, made);
        });
        for (let depth = 1; depth <= 2; depth += 1) {
          const level = levels[depth] ?? [];
          for (const row of level) {
            await at(row.node, async () => {
              const parent = written.get(row.parent!)!;
              const via = row.node.via;
              const values: Row = {
                ...row.node.values,
                ...(via === undefined ? {} : { [via.column]: parent[via.parentKey] }),
                ...(row.node.position === undefined ? {} : { [row.node.position]: row.index + 1 }),
              };
              // The same steps as the root's, on this transaction; no before hook runs inside one.
              const prepared = await prepareOne({ target: { ...row.target, db: trx }, values, context, clock, mode, hooks: false, grants: true });
              // A row tied to a total outside the tree whose link a peek misread: held too late to keep the one order.
              // A link to no row at all is not a race: it is refused as a quote refuses it (the reference, then the key).
              if (!dry) {
                for (const rollup of prepared.rules?.rollupsInto ?? []) {
                  const key = prepared.checked[rollup.via];
                  if (key === null || key === undefined || inTree.has(`${rollup.parent}\u0000${String(key)}`)) continue;
                  if (heldKey.has(`${rollup.parent}\u0000${String(key)}`)) continue;
                  if ((await rowsByKey(trx, row.target.dialect, rollup.parent, rollup.parentKey, [key], [], false)).size > 0) throw climbMoved(rollup.parent);
                }
              }
              await writeRow(row, prepared);
            });
          }
          // Each child list of each row one level up, once all of it is written — an empty one too: what its rows come to together.
          if (input.siblings === undefined) continue;
          for (const parent of levels[depth - 1] ?? []) {
            const byName = new Map<string, TreeWritten[]>((parent.node.lists ?? []).map((name) => [name, []]));
            for (const row of level) {
              if (row.parent !== parent) continue;
              const list = byName.get(row.node.name) ?? [];
              list.push({ node: row.node, record: written.get(row)! });
              byName.set(row.node.name, list);
            }
            for (const [name, rows] of byName) {
              await at(parent.node, () => input.siblings!(trx, { node: parent.node, record: written.get(parent)! }, name, rows));
            }
          }
        }

        // 9. The limits, judged once over every row written.
        const judged = everyRow.map((row) => {
          const record = written.get(row)!;
          const key = keyOf(row.target.table, record) === null ? null : pkOf(row.target.table, record);
          return { target: { ...row.target, db: trx, timezone: row.target.timezone ?? root.zone }, pk: key, row: record, before: null, path: row.node.at };
        });
        let capacity: PoolState[];
        try {
          // Beside them, the rows the write changes besides its tree as they will stand (a buyer's old hold let go).
          capacity = await judgeCapacity(trx, [...judged, ...ownRows], { clock, origin: context.origin, aside: asideOf(context), mode });
        } catch (error) {
          if (error instanceof LockMoved) throw error;
          const index = (error as { details?: { row?: unknown } }).details?.row;
          const row = typeof index === 'number' ? everyRow[index] : undefined;
          return input.mapError(error, row?.node.at ?? []);
        }

        /** A code that does not stand is refused on the row it was typed into. */
        const refusedCode = (error: unknown): never => {
          const where = refusedAt(error);
          const row = where === undefined ? undefined : everyRow.find((candidate) => candidate.target.table.id === where.table && keyOf(candidate.target.table, written.get(candidate)!) === where.key);
          return input.mapError(error, row?.node.at ?? rootRow.node.at);
        };
        // 9a. The designs the lines name, asked once every row is in (a line's paid features with it) and before any price or total.
        if (treeChecks.length > 0) {
          const asked = everyRow.flatMap((row) => designCheck.linesOf({ ...row.target, db: trx }, written.get(row)!, null, 'all'));
          try {
            await designCheck.run(trx, asked, { mode: dry ? 'dry' : 'save', context });
          } catch (error) {
            if (error instanceof LockMoved) throw error;
            const where = checkedAt(error);
            const row = where === undefined ? undefined : everyRow.find((candidate) => candidate.target.table.id === where.table && keyOf(candidate.target.table, written.get(candidate)!) === where.key);
            return input.mapError(error, row?.node.at ?? rootRow.node.at);
          }
        }
        // 9b. The price, asked once for each order the rows belong to — after every row is in and the limits are judged, before any
        // total is worked out: the settle below reads the reductions it writes.
        const adjusted: AdjustedOrder[] = [];
        if (treePricing !== null) {
          const priced = new Map<string, PricedOrder>();
          for (const row of everyRow) {
            const record = written.get(row)!;
            for (const order of treePricing.orders) {
              const tableId = order.target.table.id;
              // A row that is an order itself: new, and in hand.
              if (tableId === row.target.table.id) priced.set(`${tableId}\u0000${String(record[order.adjust.key])}`, { for: order, key: record[order.adjust.key], stood: null, touches: true, order: record, settled: true, point: recordsUses(order, treePosting?.calls) ? 'post' : 'line' });
              for (const parent of rulesOf(row.target)?.adjustParents ?? []) {
                const key = record[parent.via];
                if (parent.order !== tableId || key === null || key === undefined) continue;
                const name = `${tableId}\u0000${String(key)}`;
                // An order of this same tree was named by its own row, above (a parent is always written before its children).
                if (inTree.has(name)) continue;
                const known = priced.get(name);
                if (known !== undefined) {
                  // A second row of the tree for the same order outside it. Money given back is decided on its own: never in one write with a line or a code of that order.
                  if ((known.refund === true) !== (parent.as === 'refund')) throw pricedAlone();
                  if (parent.as === 'codes') known.changes = 'uses';
                  continue;
                }
                // An order outside the tree: held before the tree's rows went in (a quote holds nothing, and reads it as it is).
                const pkOfOrder = { [order.adjust.key]: key };
                const stood = (dry ? await fetchByPk(trx, order.target.table, pkOfOrder) : await fetchHeld(trx, { ...order.target, db: trx }, pkOfOrder, true)) ?? null;
                const settled = (rulesOf(row.target)?.rollupsInto ?? []).some((rollup) => rollup.parent === tableId && rollup.via === parent.via);
                if (stood !== null) priced.set(name, { for: order, key, stood, touches: true, settled, changes: parent.as === 'codes' ? 'uses' : 'lines', refund: parent.as === 'refund', changed: [] });
              }
            }
          }
          for (const one of priced.values()) {
            try {
              adjusted.push(...(await ledgerWriter.audited(() => adjustHeld(trx, [one], { mode: dry ? 'dry' : 'save', context, clock, expects: input.expect !== undefined, made: [...written].map(([row, record]) => ({ table: row.target.table.id, row: record })) }), about)));
            } catch (error) {
              if (error instanceof LockMoved) throw error;
              return refusedCode(error);
            }
          }
        }

        // 10. The totals, bottom-up, climbing; a quote settles only its own rows.
        const only = dry ? (table: string, key: unknown) => inTree.has(treeRowId(table, key)) : undefined;
        const read = dry ? ('plain' as const) : ('locking' as const);
        const moves = treeMoves({ ...rootRow.target, db: trx, timezone: rootRow.target.timezone ?? root.zone }, context, clock, inTree, (starts, stamps) => settleChain(trx, rootRow.target.dialect, starts, currency, { only, read, stamps, followers: moves.followers }), !dry);
        const settleRow = (row: TreeRow): Promise<void> => {
          const rules = rulesOf(row.target);
          const record = written.get(row)!;
          return at(row.node, async () => {
            const own = rules?.ownRollups ?? [];
            const key = own[0] === undefined ? undefined : record[own[0].parentKey];
            if (key !== null && key !== undefined) {
              await settleChain(trx, row.target.dialect, own.map((rollup) => ({ rollup, keys: [key] })), currency, { only, read, stamps: moves.watch(false), followers: moves.followers });
              const balances = rules?.balances ?? [];
              if (balances.length > 0) {
                await settleBalances(trx, row.target.dialect, row.target.table.id, own[0]!.parentKey, balances, key, { currencyColumn: rules?.currencyColumn, currency, formulas: rules?.formulas });
                const refusal = await capRefusal(trx, row.target.table.id, own[0]!.parentKey, key, balances, undefined);
                if (refusal !== null) throw refusal;
              }
            }
            await settleChain(trx, row.target.dialect, chainStarts(rules, [{ record, before: null }]), currency, { only, read, cap: dry ? undefined : held, stamps: moves.watch(true), followers: moves.followers });
          });
        };
        for (const level of [...levels].reverse()) {
          const apart = async (): Promise<void> => {
            for (const row of level) await settleRow(row);
          };
          const tables = level.length < 2 ? null : settledAsOne(level, rulesOf);
          if (tables === null) {
            await apart();
            continue;
          }
          // Every row of the level is in: its rows' own totals, their balances, then what they climb into, each table at once.
          await orApart(
            trx,
            rootRow.target.dialect,
            async () => {
              for (const { rules, rows } of tables) {
                const { dialect, table } = rows[0]!.target;
                const records = rows.map((row) => written.get(row)!);
                const own = rules?.ownRollups ?? [];
                const balances = rules?.balances ?? [];
                const keys = own[0] === undefined ? [] : records.map((record) => record[own[0]!.parentKey]).filter((key) => key !== null && key !== undefined);
                if (keys.length > 0) {
                  // Their climb is the next step's, which starts from every total the row feeds.
                  await settleChain(trx, dialect, own.map((rollup) => ({ rollup, keys })), currency, { only, read, climb: false, stamps: moves.watch(false), followers: moves.followers });
                  await settleBalancesOf(trx, dialect, table.id, own[0]!.parentKey, balances, keys, { currencyColumn: rules?.currencyColumn, currency, formulas: rules?.formulas });
                }
                await settleChain(trx, dialect, chainStarts(rules, records.map((record) => ({ record, before: null }))), currency, { only, read, stamps: moves.watch(true), followers: moves.followers });
              }
            },
            apart,
            (error) => input.mapError(error, level[0]!.node.at),
          );
        }
        // What the totals set off, in the tree's rows and in those outside it: from where the last of them left each row.
        await at(rootRow.node, () => moves.workOut());
        figures = dry ? [] : moves.moves();
        // What the rows hand to a ledger: after their own totals, on the same transaction — a refusal undoes every row of the tree.
        let posted: PostedOutcome[] = [];
        {
          const stand: TreeRowIn[] = [];
          const again = await rowsAgain(trx, everyRow.filter((row) => keepsOwnTotals(rulesOf(row.target)) || adjusted.some((one) => one.refund !== undefined)).map((row) => ({ of: row, table: row.target.table, row: written.get(row)! })));
          for (const row of everyRow) {
            const rules = rulesOf(row.target);
            const record = written.get(row)!;
            stand.push({ target: { ...row.target, db: trx, timezone: row.target.timezone ?? root.zone }, rules, row: again.get(row) ?? record, parent: row.parent === null ? null : everyRow.indexOf(row.parent), path: row.node.at });
          }
          try {
            posted = dry ? await ledgerWriter.treeQuote(trx, stand, { context, clock }) : await ledgerWriter.audited(() => ledgerWriter.treeStep(trx, treePosting, stand, { context, clock, uses: usesRecorded(adjusted) }), about);
          } catch (error) {
            if (error instanceof LockMoved) throw error;
            // The last use of a code went to another order: the code's own refusal, on the row it was typed into.
            const asCode = usesRefusal(error, adjusted, adjustOrigin(context));
            if (asCode !== error) return refusedCode(asCode);
            const path = (error as { details?: { path?: unknown } }).details?.path;
            return input.mapError(error, Array.isArray(path) ? (path as (string | number)[]) : rootRow.node.at);
          }
        }
        // Every row as its totals left it, sealed again over them.
        const moved: TreeRow[] = [];
        for (const row of everyRow) {
          const record = written.get(row)!;
          if (keepsOwnTotals(rulesOf(row.target))) {
            const sealing = sealsOf(preparedOf.get(row) ?? record);
            if (sealing !== undefined && keyOf(row.target.table, record) !== null) await sealRows(trx, row.target.table, pkOf(row.target.table, record), sealing, writeSeals);
            moved.push(row);
          } else if ((posted.some((call) => call.decided.length > 0) || adjusted.length > 0) && keyOf(row.target.table, record) !== null) {
            // …or as an amount decided for it, or the price, left it.
            moved.push(row);
          }
        }
        const left = await rowsAgain(trx, moved.map((row) => ({ of: row, table: row.target.table, row: written.get(row)! })));
        const rows: TreeWritten[] = everyRow.map((row) => ({ node: row.node, record: left.get(row) ?? written.get(row)! }));
        // The parents outside the tree its rows moved as they were made (`moveOnCreate`), for the caller to announce.
        if (!dry) await readLeft(trx, context, posted, figures);
        const effects = [...preparedOf.values()].flatMap((checked) => guardOf(checked)?.effected ?? []);
        const outcome: TreeOutcome = { mode, root: rows[0]!.record, rows, capacity, replayed: false, ...(posted.length === 0 ? {} : { postings: posted }), ...(adjusted.length === 0 ? {} : { adjusted }), ...(effects.length === 0 ? {} : { effects }) };
        // 11. The price the caller expected (a save only), then 12: commit — or a quote rolled back.
        if (!dry) await input.expect?.(trx, outcome.root, rows, adjusted);
        // The price is as the caller was shown it without the code that no longer stands: the code is refused after all.
        const heldBack = adjusted.find((one) => one.heldBack !== undefined)?.heldBack;
        if (heldBack !== undefined) refusedCode(heldBack);
        if (dry) {
          await input.look?.at(trx, outcome.root);
          throw new TreeSignal('dry', outcome);
        }
        return outcome;
      };

      let outcome: TreeOutcome;
      try {
        // A row moved away from the lock it was named by: named again from a fresh read, a few times, then 409 WRITE_CONFLICT.
        outcome = await conflicted(() => withDeciders([...new Set([...(treePosting?.addOns ?? []), ...(treePricing?.addOns ?? []), ...treeChecks])].sort(), () => withLimitLocks(freshReads(rootRow.target, treePosting !== null || treePricing !== null), lockNames, run, clock)), (error) => input.mapError(error, []));
      } catch (error) {
        if (error instanceof AppError && error.code === 'WRITE_CONFLICT' && !(error instanceof TreeSignal)) return input.mapError(error, []);
        if (!(error instanceof TreeSignal)) throw error;
        if (error.kind === 'dry' || error.kind === 'replayed') return error.outcome!;
        // The twin's rows, read once its transaction and this one are both over.
        const twin = await replayed(rootRow.target.db);
        if (twin !== null) return twin;
        return input.mapError(error.original, rootRow.node.at);
      }

      // (A replay returned above: the first save told everybody.)
      (leaveAfter as (() => void) | null)?.();
      await tellSamples(rootRow.target, context, { created: outcome.rows.map((row) => ({ table: row.node.target.table, row: row.record })), effects: outcome.effects, postings: outcome.postings });
      if (figures.length > 0) settledBy(context).push(...figures);
      handToPostings(context, outcome.postings);
      // After the commit, root first, then each level in request order: announced, then the after hooks.
      for (const row of outcome.rows) {
        await input.announce(row);
        const target = rights.get(row.node.target.table.id) ?? row.node.target;
        await toldPeople('create', target, context, row.record, null);
        if (await hooks.wants('after', 'create', target, context)) {
          await hooks.after({ action: 'create', target, record: row.record, before: null, context });
        }
      }
      // The figures its rows moved, last: whoever hears of one finds every row of the save told.
      const tellMoved = () => tellSettled(rootRow.target, context);
      if (input.tellsMoved === true) return { ...outcome, tellMoved };
      await tellMoved();
      return outcome;
    },

    async update(input) {
      const { context, pk } = input;
      const target = freshReads(await withRights(input.target));
      const leave = opts.leave?.();
      refuseLeaveWrite(target, context, 'other', leave !== undefined);
      refuseKeptWrite(target, context);
      refuseMembershipWrite(target, context, { action: 'update', values: [input.values], stored: [input.before] });
      await refuseBookKept(target, context, [{ values: input.values, stored: async () => input.before ?? (await fetchByPk(target.db, target.table, pk)) ?? null }]);
      refuseQuizWrite(target, context, { action: 'update', values: [input.values], stored: [input.before] });
      refuseAnswersWrite(target, context, { action: 'update', values: [input.values], stored: [input.before] });
      await refuseQuizFormChange(target, context, 'update', [{ match: pk, values: input.values, stored: input.before }]);
      await opts.holdsSourceDoor?.(target, context, {
        action: 'update',
        values: [input.values],
        stored: [input.before],
        load: async () => (input.before !== undefined ? input.before : input.load !== undefined ? await input.load() : ((await fetchByPk(target.db, target.table, pk)) ?? null)),
      });
      refuseUnbuiltTable(target);
      await refuseHeldWrite(target.db, 'update');
      await refuseOwnRecords(target, context);
      // A review: a person changes its state, hide reason and reply alone; its totals move with it, whoever changes it.
      const reviewed = await reviewKindOf(target, context);
      const offered = reviewed?.kind !== 'reviews' ? input.values : writtenByAdminium(context) ? engineReviewValues(target.table.id, input.values) : staffReviewValues(target.table.id, input.values, new Date());
      await refusePaymentRows('update', target, context, [
        { values: offered, stored: async () => (input.before !== undefined ? input.before : input.load !== undefined ? await input.load() : ((await fetchByPk(target.db, target.table, pk)) ?? null)) },
      ]);
      const given = await sealLanding('update', target, context, offered, async () => (input.before !== undefined ? input.before : input.load !== undefined ? await input.load() : ((await fetchByPk(target.db, target.table, pk)) ?? null)));
      refuseEarly(target, 'update', given, input.mapError);
      await freshCodes(target);
      const hooks = current();
      const rules = rulesOf(target);
      const currency = currencyFor(target);
      let before = input.before ?? null;
      /*
       * The FILLED values, from here on. `UpdateOutcome.values` is what the
       * PATCH route hands `issueUndo` as the entry's changed columns, so an
       * `updated_at` that never reached this variable would be left OUT of the
       * undo — and the restored row would come back carrying the timestamp of
       * the edit that was just taken back.
       */
      const zone = await zoneFor(rules, target);
      const clock = writeClock(context);
      // A code a person typed is found against the row as stored (its show), read inside the caller's scope.
      const storedRow = async () => (input.before !== undefined ? input.before : input.load !== undefined ? await input.load() : ((await fetchByPk(target.db, target.table, pk)) ?? null));
      // Whether a person has a second factor is Adminium's to say: a value that would change it is refused, whoever sends it.
      if ((rules?.secondFactors ?? []).some((one) => Object.prototype.hasOwnProperty.call(given, one.column))) refuseSecondFactorWrite(rules, given, await storedRow());
      let values = await guardedValue(() => prepareValues(rules, 'update', target, context, given, clock.startedAt, undefined, storedRow), input.mapError);
      // A quote runs no hook: it says so (`exact`), as a quote of a create does.
      const wantsBefore = input.mode !== 'dry' && (await hooks.wants('before', 'update', target, context));
      const wantsAfter = await hooks.wants('after', 'update', target, context);
      // The stored row: for the hooks, and for what Adminium decides and works out from it.
      const stored = needsStored(rules);
      const watched = input.before === undefined && !(wantsBefore || wantsAfter || stored) && (await opts.watched?.(target.connectionId, target.table.id)) === true;
      // …and so does one the consent log hears of: whether its consent column (or a tick) changed is told against the stored row.
      const told = input.before === undefined && !(wantsBefore || wantsAfter || stored || watched) && (await mirrored(target, context));
      // A change naming a file column is judged against what the row holds in it: the files a list keeps are not new.
      const namesFiles = input.before === undefined && fileColumnsOf(target.table).some((column) => Object.prototype.hasOwnProperty.call(values, column.name));
      // A value the column's type does not take passes only as the row holds it already.
      const misfit = sendsMisfit(rules, values, target.dialect);
      if ((wantsBefore || wantsAfter || stored || watched || told || namesFiles || misfit) && input.before === undefined) {
        before = input.load !== undefined ? await input.load() : ((await fetchByPk(target.db, target.table, pk)) ?? null);
      }
      // DECIDE: what this change makes Adminium write (a late cancellation's
      // flag, a stamp), before the hooks and CHECK see the values — so it is
      // checked, written in the same statement, and carried into the undo entry.
      if (stored) {
        values = await guardedValue(
          async () => decideRow(rules, 'update', values, before, decideContext(target, context, stampNow(clock), zone, await peopleDecide(rules, target, context))),
          input.mapError,
        );
      }
      // A row the caller cannot see is not a hook's business: the UPDATE below
      // matches nothing and the caller answers as it always has.
      if (wantsBefore && before !== null) {
        values = withoutReadOnly(rules, await runBefore(hooks, 'update', target, context, values, before), context.origin, context.stamps);
      }
      // A price by the night this change names (its dates, its rate): decided below against the row as held —
      // priced again when they differ from it, else the price it holds kept (a whole-row send repeats them).
      const perNight = rules?.perNight;
      const repricing =
        perNight !== undefined &&
        before !== null &&
        repricedBy(perNight, values) &&
        !(context.origin === 'import' && values[perNight.column] !== null && values[perNight.column] !== undefined && values[perNight.column] !== '');
      // PRICE and FORMULA, over the stored row: a change of `qty` alone still has the `rate` it multiplies.
      values = await formulate(rules, 'update', target, values, before, context.origin, repricing ? true : undefined);
      if (stored) values = await guardedValue(async () => daysAfterFormulas(rules, 'update', target, context, values, before, clock, zone), input.mapError);
      if (values !== given && input.recheck !== undefined) await input.recheck(values);
      // CHECK, and what the statement judges this write by: a document's states, and the fingerprints it seals.
      const carried = await carry(rules, 'update', target, context, await checkAllOrThrow(rules, 'update', target, context, values, before, input.mapError), before, clock);
      // The listing rule, for a writer no person door judged: the change as its rules filled it, against the row as stored.
      if (opts.listings !== undefined && LISTING_ORIGINS.has(context.origin) && setsListing(target.view.model, target.table.id, Object.keys(values))) {
        before ??= await storedRow();
        await guardedValue(() => opts.listings!(target, values, before), input.mapError);
      }
      // A public entry's windows read from moments go with the values to the statement, which judges them holding the row.
      const checkedValues = input.windows === undefined ? carried : brand(attachWindows(carried, input.windows));
      // A change that moves what a limit counts — its own rows', or the rows it owns — is judged under the pools' locks.
      const limits = (rules?.capacityRules !== undefined || rules?.capacityOwners !== undefined) && touchesCapacity(target, values);
      const booking = rules?.booking !== undefined && touchesBooking(rules.booking, values) ? rules.booking : undefined;
      // The formulas this change moves: worked out again below from the row as held.
      const worked = (rules?.formulas ?? []).filter((formula) => Object.prototype.hasOwnProperty.call(checkedValues, formula.column));
      // A changed fee (or what is taken off it, or a total a formula works out) moves this row's own balances.
      const moved = movedBalances(rules, checkedValues);
      // A change that can move a column the rows of another table follow (a stay's nights, under its extras).
      const following = followsFrom(rules, checkedValues);
      // A bound of one of its own totals between two dates (`rollup.within`): that total is counted again.
      const ranged = rangedTotalsMoved(rules, checkedValues);
      // A number that falls in a band: the band is picked again from the row as held.
      const banded = [...bandsOf(rules, 'copies'), ...bandsOf(rules, 'formulas')].some((band) => bandMoved(band, 'update', checkedValues));
      const rolls = (rules?.rollupsInto?.length ?? 0) > 0 || moved.length > 0 || worked.length > 0 || repricing || following || ranged || banded;
      const now = new Date();
      // A quote of the change (`dry`) runs it and rolls it back; a price check runs inside the change's transaction.
      const dry = input.mode === 'dry';
      // A leave request moves through the door alone, judged inside the write. No quote of a change comes through here.
      if (dry && rules?.leave !== undefined) throw new GuardedBatchError(target.table.name);
      const leaveStep: LeaveStep | null = rules?.leave !== undefined && context.origin === 'leave' ? { target, context, action: 'update', values: checkedValues, rule: rules.leave } : null;
      if (leaveStep !== null && leave === undefined) throw new RuleNotBuiltError(target.table.id, 'leave');
      let leaveAfter: (() => void) | null = null;
      const quoted = dry || input.expect !== undefined || input.inside !== undefined;
      // A quote reads as things are and holds no row it does not write: it never waits on a save, nor a save on it.
      if (dry) quoteOnly(checkedValues);
      // The rows this move's effects move (a room, an order): their limits are named with this row's, the totals they climb into held with its own.
      const effectTables = effectTablesOf(target, checkedValues);
      const effectLimits = !dry && effectTables.some((rules) => needsNamedLock(rules));
      const effectTotals = !dry && effectTables.some((rules) => (rules?.rollupsInto?.length ?? 0) > 0);
      if (effectLimits) {
        const guard = guardOf(checkedValues);
        if (guard !== undefined) guard.effectsNamed = true;
      }
      if (rolls) await refuseUngrantedChain(target, rules?.rollupsInto ?? []);
      // Refused by name before anything is written, through the caller's own refusal (a public change's is opaque).
      if (following) await guarded(() => refuseUngrantedFollow(target, rules), input.mapError);
      /** The days (or resources) the booking locks were named by; the write refuses to go on under different ones. */
      let lockedDays: readonly string[] = [];
      // A table that hands rows to an add-on's ledger there to be asked: every change of it is written under one lock call, its row held,
      // and what the change crosses is judged on the row as held. A quote posts nothing.
      const about = { target, context };
      const watching = await ledgerStep(() => ledgerWriter.watched(target, rules), about, input.mapError);
      // Inside a transaction somebody else opened no named lock can be taken: a change that would post is made on its own, and any other goes on as ever.
      const nested = !dry && watching !== null && inTransaction(target.db);
      if (nested && before !== null) {
        const stands = before;
        await ledgerStep(
          async () => {
            const crossed = await ledgerWriter.peek({ target: { ...target, timezone: zone }, rules, action: 'update', before: stands, after: { ...stands, ...checkedValues }, context });
            if (crossed !== null) throw new PostingRefusedError('This is saved one row at a time: it hands something to an add-on.', { reason: 'one-at-a-time', posting: crossed.calls[0]!.posting.id });
            // What an open round read of the row stays as it read it, here as in a save of its own: judged on the caller's own handle.
            await ledgerWriter.guard(target.db, { target, rules, action: 'update', stood: stands, values: checkedValues });
          },
          about,
          input.mapError,
        );
      }
      const posts = dry || nested ? null : watching;
      if (posts !== null && ledgerWriter.needsSettled(target, rules)) {
        const stands = before ?? (await storedRow());
        if (stands !== null) await ledgerStep(() => ledgerWriter.settleBefore([{ target, rules, action: 'update', before: stands, after: { ...stands, ...checkedValues } }], context), about, input.mapError);
      }
      // Which orders the change moves the price of, and whether their add-on can be asked: before any lock. A quote asks too.
      const pricing = await ledgerStep(() => adjuster.peek({ target: { ...target, timezone: zone }, rules, action: 'update', values: checkedValues, context }), about, input.mapError);
      if (pricing !== null && inTransaction(target.db)) await ledgerStep(() => Promise.reject(pricedAlone()), about, input.mapError);
      const ownPricing = pricing?.orders.find((order) => order.target.table.id === target.table.id);
      // A change of a line's design link, or of the line or feature of a paid feature: the design is asked about again, in the change's transaction.
      const checks = designCheck.asksOn(target, Object.keys(checkedValues)) ? designCheck.addOnsOf([target]) : [];
      if (checks.length > 0) await designCheck.refresh();
      let adjusted: AdjustedOrder[] = [];
      /** What the change hands to a ledger, from the look each attempt takes before its locks. */
      let posting: Awaited<ReturnType<typeof ledgerWriter.peek>> = null;
      let posted: PostedOutcome[] = [];
      /** A leave request as its verb left it in the last try: the state and the dates are the verb's to set, so no look before the locks sees them. */
      let asDecided: Row | null = null;
      /** The row as this save held it, and as it left it. */
      let heldAs = null as Row | null;
      let leftAs = null as Row | null;
      const writeRow = async (db: Db) => {
        // A try that is run again starts from nothing: what an undone try posted was undone with it.
        posted = [];
        startAgain(context);
        heldAs = null;
        leftAs = null;
        leaveAfter = null;
        // (An attempt that is made again starts with nothing priced: what an earlier one asked was rolled back with it.)
        adjusted = [];
        const within = { ...target, db, timezone: zone, origin: context.origin };
        // The row as stored is read holding it: what the guard leaves out of
        // its sum, the parent a moved child leaves, what a formula reads, and
        // what the change is told from.
        // The document before its line: every writer takes the parent first (see `holdFirst`).
        // A quote holds neither: it reads as things are (the rows its own statements write aside).
        if (!dry) {
          // The totals the rows its effects move climb into, named from a look at them now (held again, and judged, when they move).
          const also = effectTotals
            ? effectStarts(await statement(() => effectRows(db, within, context, clock, checkedValues, fetchByPk(db, target.table, pk).then((row) => row ?? null)), input.mapError))
            : [];
          const under = await startsBelow(within, input.children?.above ?? []);
          await holdFirst(rules, within, pk, checkedValues, [...also, ...under.starts], under.later);
        }
        // Then the rows its links point at (its conditions, its effects' rows): before its own row, held next.
        if (!dry) await holdLinkedFirst(db, target.dialect, target.table, checkedValues, pk);
        // A line that posts: the row it belongs to (and the one it is moved to) before the line itself.
        if (posts !== null && (rules?.asLine?.length ?? 0) > 0) await ledgerWriter.holdParents(db, target, rules, [(await fetchByPk(db, target.table, pk)) ?? null, checkedValues]);
        // The order a line, a typed code or a refund is part of — and the one it is moved to — before the row itself.
        const asIs = pricing === null ? null : ((await fetchByPk(db, target.table, pk)) ?? null);
        const orders = pricing === null ? [] : await holdOrders(db, pricing, { target: within, rules, rows: [asIs, checkedValues], change: { sent: checkedValues, again: async () => (await fetchByPk(db, target.table, pk)) ?? null }, quote: dry });
        // The row as it stands, held: what a posting point is crossed from, and what an order's price stood on. (A quote holds nothing, and reads it.)
        const stood = posts === null && ownPricing === undefined ? null : ((dry ? await fetchByPk(db, target.table, pk) : await fetchHeld(db, target, pk, true)) ?? null);
        // What an open posting read of the row stays as it was read.
        if (posts !== null && stood !== null) await ledgerStep(() => ledgerWriter.guard(db, { target, rules, action: 'update', stood, values: checkedValues }), about, input.mapError);
        // Held by every save, whatever it changes: what it says the row was is the row it changed, never one somebody else has changed since.
        const prior = stood ?? (dry ? await fetchByPk(db, target.table, pk) : await fetchHeld(db, target, pk, true)) ?? null;
        heldAs = prior;
        if (limits && prior !== null) {
          // A quote of the change counts the same pools, holding none: its own places are left out by its key.
          await judgeRows(db, [{ target: within, pk, row: { ...prior, ...checkedValues }, before: prior, values: checkedValues }], { clock, origin: context.origin, aside: asideOf(context), mode: dry ? 'dry' : 'save' }, input.mapError);
        }
        let written = checkedValues;
        if (booking !== undefined && prior !== null) {
          const need = bookingNeed(booking, checkedValues, prior);
          if (need !== null) {
            // Another writer moved the row between the lock's naming and now:
            // start again under the day it will really hold.
            if (!dry && !sameDays(lockDays(booking, { ...prior, ...checkedValues }, zone ?? 'UTC'), lockedDays)) throw new DayMoved();
            const merged = { ...prior, ...checkedValues };
            const picked = await guardedValue(() => checkBooking(booking, within, { row: merged, before: prior, need, now }), input.mapError);
            if (Object.keys(picked).length > 0) written = brand({ ...checkedValues, ...picked });
          }
        }
        // What was worked out from the row as it was first read, worked out again from the row as held.
        written = await onHeld(rules, within, written, prior, { origin: context.origin, repricing, currency, quote: dry, mapError: input.mapError });
        // The parents whose totals the write moves, and this row's own capped
        // balances, held — and read as they are — before the statement.
        const held = dry ? new Map<string, Map<string, Row>>() : await holdParents(rules, within, [{ record: { ...(prior ?? {}), ...written }, before: prior }], currency, followersOf(within, context, clock));
        // This row's own balances, when the write really changes what they are worked out from.
        // (The record of money already moved is told of a balance below zero each time it is written, so nothing is missed by a run that stopped.)
        const ownMoved = movedBalances(rules, written, passedBy(context) === undefined ? prior : null);
        const ownBefore = !ownMoved.some((balance) => balance.cappedBy.length > 0)
          ? undefined
          : dry
            ? ((await fetchByPk(db, target.table, pk)) ?? undefined)
            : await holdOwn(rules, within, pk, ownMoved, currency, followersOf(within, context, clock));
        // The row as it stood, for the line a paid feature leaves when it is moved to another: that line is asked about again too.
        const checkStood = checks.length > 0 && (rules?.checkParents?.length ?? 0) > 0 ? ((await fetchByPk(db, target.table, pk)) ?? null) : null;
        // A renewed code that collides with a stored one is made again (`crud/code-renew.ts`).
        const renewing = await statement(() => withRenewRetry(db, target.dialect, written, (row) => updateRows(db, target.dialect, target.table, row, pk, input.refine)), input.mapError);
        written = renewing.values;
        const changed = renewing.result;
        // Its key too may have been changed: from here on the row is found by the key it has now.
        const at = changed > 0 ? keyAfter(pk, written) : pk;
        // The state guard was judged in that statement: what the move does to the days comes after it, and a refusal takes it back.
        if (leaveStep !== null && changed > 0) {
          const movedRow = (await fetchByPk(db, target.table, at)) ?? null;
          if (movedRow !== null) leaveAfter = await guardedValue(() => leave!.write(db, { ...leaveStep, target: within, values: written }, movedRow, prior, (starts) => settleChain(db, target.dialect, starts, NO_CURRENCY, { cap: 'strict', followers: followersOf(within, context, clock) })), input.mapError);
        }
        // The design a line names, asked again once the change is in: before its price and its totals.
        if (checks.length > 0 && changed > 0) {
          const now = (await fetchByPk(db, target.table, at)) ?? null;
          const asked = designCheck.linesOf(within, now, checkStood, Object.keys(written));
          if (asked.length > 0) await guarded(() => designCheck.run(db, asked, { mode: dry ? 'dry' : 'save', context }), input.mapError);
        }
        // The price, asked once the change is in and before any total is worked out.
        /** The rows that follow an order of its own price, brought into step BEFORE the price is asked: its lines are then what they will be. */
        let followedFirst = false;
        if (pricing !== null && changed > 0) {
          const priced: PricedOrder[] = [...orders];
          if (ownPricing !== undefined && stood !== null) {
            let followed = false;
            if (rolls && following && prior !== null) {
              const now = (await fetchByPk(db, target.table, at)) ?? null;
              if (now !== null) {
                const moved = await guardedValue(() => followAndSettle(within, rules, prior, now, currency, dry ? (input.children === undefined ? 'dry' : 'dry-written') : 'save', false, undefined, context), input.mapError);
                // The order's own lines alone: a mark or a fee that follows it is nothing its price rests on.
                followed = ownPricing.adjust.parts.some((part) => !part.self && moved.has(part.table));
                followedFirst = true;
              }
            }
            // What the price rests on that the change really moved; or the move to where the price stands, which prices it one last time.
            const inputs = movedInputs([...ownPricing.adjust.inputs.uses, ...ownPricing.adjust.inputs.lines], written, stood);
            const column = rules?.states?.column;
            const freezing = !frozenNow(ownPricing.adjust, stood, column) && frozenNow(ownPricing.adjust, { ...stood, ...written }, column);
            // …or the save in which the rule that records its uses fires: the add-on says which uses the order has, once.
            const recording = recordsUses(ownPricing, posting?.calls);
            const which = movedInputs(ownPricing.adjust.inputs.uses, written, stood).length > 0 ? ('uses' as const) : ('lines' as const);
            if (inputs.length > 0 || freezing || followed || recording) {
              priced.push({ for: ownPricing, key: stood[ownPricing.adjust.key], stood, touches: inputs.length > 0 || followed, settled: false, point: recording ? 'post' : 'line', changes: which });
            }
          }
          adjusted = await ledgerStep(() => adjustHeld(db, priced, { mode: dry ? 'dry' : 'save', context, clock, expects: input.expect !== undefined }), about, input.mapError);
          // Its totals from the rows that followed, and its balances, judged now the price is in — against the row as it was held.
          if (followedFirst && stood !== null) await guarded(() => settleOwn(rules, within, 'create', { ...stood, ...written }, {}, currency, prior ?? stood, undefined, dry ? false : followersOf(within, context, clock)), input.mapError);
        }
        if (changed > 0 && rolls) {
          const after = (await fetchByPk(db, target.table, at)) ?? null;
          await guarded(async () => {
            // The rows that follow this one (a stay's extras), brought into step, and their totals settled into it — before its own balances are judged.
            if (following && !followedFirst && prior !== null && after !== null) await followAndSettle(within, rules, prior, after, currency, dry ? (input.children === undefined ? 'dry' : 'dry-written') : 'save', true, undefined, context);
            // A quote shows its own row: the totals it feeds elsewhere are not its to settle.
            if (!dry) await settleRows(rules, within, [{ record: after, before: prior }], currency, held, { context, clock });
            if (ownMoved.length > 0 || ranged) await settleOwn(rules, within, 'update', after, written, currency, ownBefore, context, dry ? false : followersOf(within, context, clock));
          }, input.mapError);
          // SEAL again over the totals the settle just wrote beside the row.
          const sealing = sealsOf(written);
          if (sealing !== undefined) await sealRows(db, target.table, at, sealing, writeSeals);
        } else if (changed > 0 && adjusted.some((one) => one.table === target.table.id && Object.keys(one.wrote).length > 0)) {
          // …and over the reduction the price just wrote on it.
          const sealing = sealsOf(written);
          if (sealing !== undefined) await sealRows(db, target.table, at, sealing, writeSeals);
        }
        if (written !== checkedValues) values = written;
        // A form's child rows, written under the same locks and judged there.
        if (input.children !== undefined && changed > 0) {
          const after = (await fetchByPk(db, target.table, at)) ?? null;
          // A quote's rows are judged as they would stand, holding nothing.
          if (after !== null) await judgeRows(db, await input.children.write(db, after, written), { clock, origin: context.origin, aside: asideOf(context), mode: dry ? 'dry' : 'save' }, input.mapError);
        }
        // What the change hands to a ledger: after the row and its totals, on the same transaction — a refusal undoes the change too.
        if (posts !== null && stood !== null && changed > 0) {
          const after = (await fetchByPk(db, target.table, at)) ?? null;
          const peeked = posting;
          if (after !== null) {
            if (leaveStep !== null) {
              // What the verb wrote is judged as what a person writes is, and named before the next try when this one did not foresee it.
              asDecided = after;
              await ledgerStep(() => ledgerWriter.guard(db, { target, rules, action: 'update', stood, values: after }), about, input.mapError);
            }
            posted = await ledgerStep(() => ledgerWriter.postStep(db, peeked, { target: { ...target, timezone: zone }, rules, action: 'update', before: stood, row: after, context, clock, uses: usesRecorded(adjusted) }).catch(usesRefused(adjusted, context)), about, input.mapError);
            // A payment kept until a time stands, once its row reaches a posting state.
            await ledgerWriter.closeHeld(db, { target, rules, before: stood, row: after });
          }
        }
        // A quote of a change that would post: what each ledger would say, with nothing of the add-on's written and no lock named.
        if (dry && watching !== null && before !== null && changed > 0) {
          const quotedRow = (await fetchByPk(db, target.table, at)) ?? null;
          if (quotedRow !== null) posted = await ledgerStep(() => ledgerWriter.quoteStep(db, { target: { ...target, timezone: zone }, rules, action: 'update', before, row: quotedRow, context, clock }), about, input.mapError);
        }
        if (quoted && changed > 0) {
          const after = (await fetchByPk(db, target.table, at)) ?? null;
          if (after !== null) await input.inside?.(db, after);
          if (!dry && after !== null) await input.expect?.(db, after, adjusted);
          // The price is as the caller was shown it without the code that no longer stands: the code is refused after all.
          const heldBack = adjusted.find((one) => one.heldBack !== undefined)?.heldBack;
          if (heldBack !== undefined) await ledgerStep(() => Promise.reject(heldBack), about, input.mapError);
          // A quote ends here: nothing it wrote is kept.
          if (dry) throw new UpdateQuoted(after, changed);
        }
        if (changed > 0) await readLeft(db, context, posted);
        // What the save left is read while it holds the row: read once it has let go, it may be what another save made of it.
        // (Counted as none and there all the same: a trigger kept it, and it is told as it stands.)
        if (changed > 0 || (prior !== null && input.refine === undefined)) leftAs = (await fetchHeld(db, target, at, true)) ?? null;
        return changed;
      };
      // A page that goes live, or moves: written under its table's lock, judged again there (`landing/seal.ts`).
      const pages = await movesPages(target, [{ pk, values: checkedValues }]);
      // A review: written with the totals it moves (`reviews/tables.ts`).
      const write = reviewTotalled(target, reviewed, pk, addressLocked(target, pages, writeRow, dry));
      let count: number;
      try {
        count = await conflicted(async () => {
          // A quote takes no named lock: it waits for nobody, and nobody waits for it.
          if (dry) return await withDeciders([...new Set([...(pricing?.addOns ?? []), ...checks])].sort(), () => withNamedLocks(target, [], write));
          if (posts !== null || pricing !== null || limits || input.children !== undefined || effectLimits || leaveStep !== null || input.locks !== undefined) {
            // The locks are named by the pools the row will take from, from a fresh look each time. A change of a posting table always
            // writes here: its own limits, its booking day and the add-on's rows it stands on in one call — and with nothing to name, a plain transaction.
            const locked = () =>
              withLimitLocks(
                target,
                async () => {
                  // A caller that reads through a scope of its own (a guest's) is shown no more of the row here than there.
                  const current = posts !== null && input.load !== undefined ? await input.load() : posts !== null || pricing !== null || booking !== undefined || limits || effectLimits || leaveStep !== null ? ((await fetchByPk(target.db, target.table, pk)) ?? null) : null;
                  const below = input.children === undefined ? [] : await input.children.names();
                  // The rows its effects move, as they will stand: their pools, and the rows they own.
                  const moved = effectLimits ? (await statement(() => effectRows(target.db, { ...target, timezone: zone }, context, clock, checkedValues, Promise.resolve(current)), input.mapError)).filter((effect) => needsNamedLock(effect.rules)) : [];
                  // A new child row's running number without gaps: its series held with the pools, as a form's rows always held it.
                  const series = below.filter((row) => row.before === null).flatMap((row) => seriesOf(rulesOf(row.target), row.target.table, row.row).map((name) => ({ name, busy: 'NUMBER_BUSY' as const })));
                  // A changed child row of a table that takes a resource for a time (a hand-over's carried visit): the day it will hold, held with the rest.
                  const bookedDays = await bookingLockNames([...below, ...moved.map((effect) => ({ target: effect.target, row: { ...effect.before, ...effect.checked }, before: effect.before, prepared: true }))]);
                  const merged = { ...(current ?? before ?? {}), ...checkedValues };
                  const ledger: NamedLock[] = [];
                  // The day (or the resources) a booked row will hold, named with the rest: a class whose places are a limit's takes its room here too.
                  lockedDays = booking === undefined || current === null || bookingNeed(booking, checkedValues, current) === null ? [] : lockDays(booking, merged, zone ?? 'UTC');
                  ledger.push(...bookingLocks(target, lockedDays));
                  if (posts !== null) {
                    posting = await ledgerStep(
                      async () => {
                        // (Every row a use of this order could be of, looked up now: the rule that records uses names its locks from them.)
                        const peeked = current === null ? null : await ledgerWriter.peek({ target: { ...target, timezone: zone }, rules, action: 'update', before: current, after: asDecided ?? merged, context, uses: await usesNamed(ownPricing, { key: pk[ownPricing?.adjust.key ?? ''] }) });
                        if (peeked !== null) ledger.push(...(await peeked.names(asDecided ?? merged)));
                        return peeked;
                      },
                      about,
                      input.mapError,
                    );
                  }
                  return [
                    ...(await capacityLockNames(target.db, [
                      ...(current === null || !limits ? [] : [{ target: { ...target, timezone: zone }, row: merged, before: current, prepared: true }]),
                      ...below,
                      ...moved.filter((effect) => keepsLimits(effect.rules)).map((effect) => ({ target: effect.target, row: { ...effect.before, ...effect.checked }, before: effect.before, prepared: true })),
                    ])),
                    ...series,
                    ...ledger,
                    ...bookedDays,
                    ...(pages?.locks ?? []),
                    ...(input.locks ?? []),
                    ...(leaveStep === null ? [] : await guardedValue(() => leave!.names(leaveStep, current), input.mapError)),
                  ];
                },
                async (db) => {
                  try {
                    return await write(db);
                  } catch (error) {
                    // The booking's day moved under the lock: the one retry loop names everything again.
                    if (error instanceof DayMoved) throw new LockMoved('booking day');
                    throw error;
                  }
                },
                clock,
              );
            return posts === null && pricing === null && checks.length === 0 ? await locked() : await withDeciders([...new Set([...(posts ?? []), ...(pricing?.addOns ?? []), ...checks])].sort(), locked);
          }
          if (booking !== undefined) {
            return await withDeciders(checks, () => bookedUpdate(booking, target, zone, pk, checkedValues, (days) => {
              lockedDays = days;
            }, write, input.mapError));
          }
          // One transaction, whatever it changes: the row is held, changed and read again in it.
          // (A page's lock is taken before its transaction opens: MySQL takes none once one is open.)
          return await withDeciders(checks, () => (pages === null ? atomically(target, write) : write(target.db)));
        }, input.mapError);
      } catch (error) {
        if (!(error instanceof UpdateQuoted)) throw error;
        return { before: heldAs ?? before, after: error.after, values, count: error.count, ...(posted.length === 0 ? {} : { postings: posted }), ...(adjusted.length === 0 ? {} : { adjusted }) };
      }
      // The row is gone, or the caller does not reach it: nothing changed, and nobody is told of a change.
      if (count === 0 && (input.skipIfNone === true || heldAs === null)) return { before, after: null, values, count };
      const after = leftAs;
      // (A trigger may keep the row and have the database count none: it is there, and answered as saved.)
      before = heldAs;
      (leaveAfter as (() => void) | null)?.();
      const effects = guardOf(checkedValues)?.effected;
      const outcome: UpdateOutcome = { before, after, values, count, ...(effects === undefined || effects.length === 0 ? {} : { effects }), ...(posted.length === 0 ? {} : { postings: posted }), ...(adjusted.length === 0 ? {} : { adjusted }) };
      if (count > 0) await tellSamples(target, context, { changed: [{ table: target.table, pk, before, after, set: new Set(Object.keys(values)) }], effects, postings: posted });
      handToPostings(context, posted);
      await input.announce(outcome);
      // The row itself was announced as it was and as the save left it, figures and all.
      await tellSettled(target, context, { said: [{ table: target.table, pk: after === null || after === undefined ? pk : pkOf(target.table, after), row: after ?? undefined }] });
      if (count > 0) await toldPeople('update', target, context, after, before);
      if (count > 0 && after !== null && wantsAfter) {
        await hooks.after({ action: 'update', target, record: after, before, context });
      }
      return outcome;
    },

    async placeBooked(input) {
      const { target, context, values, before } = input;
      const rules = rulesOf(target);
      const booking = rules?.booking;
      if (booking === undefined) return {};
      const need = bookingNeed(booking, values, before);
      if (need === null) return {};
      const zone = await zoneFor(rules, target);
      const merged = { ...before, ...values };
      const days = lockDays(booking, merged, zone ?? 'UTC');
      if (days.length === 0) throw bookingRefusal('BOOKING_OUT_OF_RANGE', bookingColumn(booking));
      const held = heldNames(target.db);
      if (!days.every((day) => held.has(bookingLockName(target, day)))) {
        // Written where no day of the table was named (a path that holds no booking lock): one at a time, as ever.
        if (![...held].some((name) => name.startsWith(bookingLockName(target, '')))) throw new GuardedBatchError(target.table.name);
        // Named from a look before the lock: a row moved to another day since starts the write again, under the day it holds now.
        throw new LockMoved('booking day');
      }
      return checkBooking(booking, { ...target, timezone: zone, origin: context.origin }, { row: merged, before, need, now: new Date() });
    },

    async holdEndMoved(input) {
      await ledgerWriter.holdEndMoved(input.target.db, { ...input, rules: rulesOf(input.target) });
    },

    async packsOf(target, context) {
      const on = await priceOf(target, context);
      if (on === null) return null;
      return {
        held: (db, input) => adjuster.packsHeld(db, on, input),
        cover: async (input) => {
          const typed = new Map(input.packs.map((id) => [`held:${id}`, id]));
          const row = await previewRow(target, input.values, context, writeClock(context));
          const looked = await adjuster.look(target.db, on, { order: row, typed: [...typed.keys()], context, buyer: input.holder });
          return (looked?.refused ?? []).flatMap((one) => (typed.has(one.typed) ? [{ id: typed.get(one.typed)!, reason: one.reason, ...(one.params?.name === undefined ? {} : { name: one.params.name }) }] : []));
        },
      };
    },

    refOf: (connectionId, tableId) => opts.ledgers?.refOf(connectionId, tableId) ?? tableId,

    async codeRules(target) {
      await freshCodes(target);
      return rulesOf(target)?.codes ?? [];
    },

    async storedReductions(target, key, options) {
      const kept = await adjuster.reductions(target, key, { tree: options.tree });
      return kept === null ? null : storedReductions({ ...kept, locale: options.locale, guest: options.guest });
    },

    async tryPrice(input) {
      const addOn = input.target.table.table?.adjust?.by.addOn;
      // As a reader of the add-on's gate: an update of it waits for the answer, and the answer is never worked out by half of two versions.
      return withDeciders(addOn === undefined ? [] : [addOn], () => adjuster.tried(input));
    },

    async post(input) {
      const { context, pk } = input;
      const target = freshReads(await withRights(input.target));
      const rules = rulesOf(target);
      const zone = await zoneFor(rules, target);
      const clock = writeClock(context);
      const about = { target, context };
      const only = { posting: input.posting, phase: input.phase, ...(input.catchUp === true ? { catchUp: true } : {}), ...(input.again === true ? { again: true } : {}), ...(input.kept === undefined ? {} : { kept: new Set(input.kept.map(String)) }) };
      const at = { ...target, timezone: zone };
      const posts = await ledgerStep(() => ledgerWriter.watched(target, rules), about, input.mapError);
      if (posts === null) return [];
      // The rule that records what an order used, reached with no save of the order: the add-on is asked which uses it has, here too.
      const recording = rules?.adjust?.uses === input.posting && input.phase !== 'reverse' ? await ledgerStep(() => adjuster.live(at), about, input.mapError) : null;
      let peeked: Awaited<ReturnType<typeof ledgerWriter.peek>> = null;
      let stored: Row | null = null;
      const posted = await conflicted(
            () =>
              withDeciders(posts, () =>
                withLimitLocks(
                  target,
                  () =>
                    ledgerStep(
                      async () => {
                        const current = (await fetchByPk(target.db, target.table, pk)) ?? null;
                        peeked = current === null ? null : await ledgerWriter.peek({ target: at, rules, action: 'update', before: current, after: current, context, only, ...(recording === null ? {} : { uses: await usesNamed(recording, { key: pk[recording.adjust.key] }) }) });
                        return peeked === null || current === null ? [] : await peeked.names(current);
                      },
                      about,
                      input.mapError,
                    ),
                  async (db) => {
                    // The row held, as every save that posts for it holds it: the round is read under it.
                    stored = (await fetchHeld(db, target, pk, true)) ?? null;
                    if (stored === null) return [];
                    const held = stored;
                    const adjusted =
                      recording === null || !recordsUses(recording, peeked?.calls)
                        ? []
                        : await ledgerStep(() => adjustHeld(db, [{ for: recording, key: held[recording.adjust.key], stood: held, touches: false, settled: false, point: 'post' }], { mode: 'save', context, clock }), about, input.mapError);
                    const done = await ledgerStep(() => ledgerWriter.postStep(db, peeked, { target: at, rules, action: 'update', before: stored, row: stored!, context, clock, only, uses: usesRecorded(adjusted) }).catch(usesRefused(adjusted, context)), about, input.mapError);
                    await readLeft(db, context, done);
                    return done;
                  },
                  clock,
                ),
              ),
            input.mapError,
          );
      if (posted.length > 0 && stored !== null) {
        await tellSamples(target, context, { postings: posted });
        await input.announce(stored, posted);
      }
      return posted;
    },

    async handOver<T>(input: HandOverInput<T>): Promise<T> {
      const { context } = input;
      const target = freshReads(await withRights(input.target));
      const rules = rulesOf(target);
      const about = { target, context };
      const posts = await ledgerStep(() => ledgerWriter.watched(target, rules), about, undefined);
      const nobody = async () => undefined;
      if (posts === null) return await withNamedLocks(input.target, input.locks, (db) => input.run(db, { changing: nobody, removing: nobody }));
      const zone = await zoneFor(rules, target);
      const clock = writeClock(context);
      const at = { ...target, timezone: zone };
      const keyOf = (pk: Row): string => JSON.stringify(target.table.primaryKey.map((column) => String(pk[column])));
      /** What the last try changed: its names are taken before the next one. The first try has nothing to go by. */
      let foreseen = new Map<string, { before: Row; row: Row }>();
      let looks = new Map<string, Awaited<ReturnType<typeof ledgerWriter.peek>>>();
      let posted: PostedOutcome[] = [];
      const result = await conflicted(
        () =>
          withDeciders(posts, () =>
            withLimitLocks(
              target,
              async () => {
                looks = new Map();
                const names = [...input.locks];
                for (const [key, { before, row }] of foreseen) {
                  const look = await ledgerStep(() => ledgerWriter.peek({ target: at, rules, action: 'update', before, after: row, context }), about, undefined);
                  looks.set(key, look);
                  if (look !== null) names.push(...(await look.names(row)));
                }
                return names;
              },
              async (db) => {
                posted = [];
                const stood = new Map<string, { pk: Row; before: Row }>();
                const done = await input.run(db, {
                  changing: async (pk) => {
                    if (stood.has(keyOf(pk))) return;
                    const before = await fetchHeld(db, target, pk, true);
                    if (before !== undefined) stood.set(keyOf(pk), { pk, before });
                  },
                  removing: async (pk) => {
                    const row = await fetchHeld(db, target, pk, true);
                    if (row !== undefined) await ledgerStep(() => ledgerWriter.guard(db, { target, rules, action: 'delete', stood: row }), about, undefined);
                  },
                });
                foreseen = new Map();
                for (const [key, { pk, before }] of stood) {
                  const row = await fetchByPk(db, target.table, pk);
                  if (row !== undefined) foreseen.set(key, { before, row });
                }
                for (const [key, { before, row }] of foreseen) {
                  await ledgerStep(() => ledgerWriter.guard(db, { target, rules, action: 'update', stood: before, values: row }), about, undefined);
                  posted.push(...(await ledgerStep(() => ledgerWriter.postStep(db, looks.get(key) ?? null, { target: at, rules, action: 'update', before, row, context, clock }), about, undefined)));
                  await ledgerWriter.closeHeld(db, { target, rules, before, row });
                }
                await readLeft(db, context, posted);
                return done;
              },
              clock,
            ),
          ),
        undefined,
      );
      if (posted.length > 0) {
        await tellSamples(target, context, { postings: posted });
        await input.announce(posted);
      }
      return result;
    },

    async delete(input) {
      const { context, pk } = input;
      const target = freshReads(input.target);
      refuseLeaveWrite(target, context, 'other', opts.leave?.() !== undefined);
      refuseKeptWrite(target, context);
      refuseMembershipWrite(target, context, { action: 'delete' });
      refuseQuizWrite(target, context, { action: 'delete' });
      refuseAnswersWrite(target, context, { action: 'delete' });
      await refuseQuizFormChange(target, context, 'delete', [{ match: pk }]);
      const hooks = current();
      await refuseSealedDelete(target, context);
      let before = input.before ?? (input.load === undefined ? null : await input.load());
      if (before === null && input.load !== undefined && input.skipIfNone === true) return 0;
      // A row the caller's read could not see is not looked at here: the DELETE below matches nothing.
      await refusePaymentRows('delete', target, context, [
        { values: {}, stored: async () => (before !== null ? before : input.load !== undefined ? null : ((await fetchByPk(target.db, target.table, pk)) ?? null)) },
      ]);
      if (before !== null && (await hooks.wants('before', 'delete', target, context))) {
        await runBefore(hooks, 'delete', target, context, {}, before);
      }
      const rules = rulesOf(target);
      const currency = currencyFor(target);
      const rolls = (rules?.rollupsInto?.length ?? 0) > 0;
      if (rolls) await refuseUngrantedChain(target, rules?.rollupsInto ?? []);
      // A document's states judge the delete — unless the caller's scope could not see the row, which then matches nothing.
      const judged =
        input.refine !== undefined && before === null ? undefined : { dialect: target.dialect, prepared: await carry(rules, 'delete', target, context, brand({}), before, writeClock(context)) };
      // A table that hands rows to a ledger: the row is held, and may not go while a posting of it is open.
      const posts = await ledgerStep(() => ledgerWriter.watched(target, rules), { target, context }, input.mapError);
      // Which orders the row is part of, and whether their add-on can be asked: before any lock. An order that goes takes what was applied to it with it.
      const pricing = await ledgerStep(() => adjuster.peek({ target, rules, action: 'delete', values: null, context }), { target, context }, input.mapError);
      const leaving = rules?.adjust === undefined ? null : await adjuster.live(target);
      if (pricing !== null && inTransaction(target.db)) await ledgerStep(() => Promise.reject(pricedAlone()), { target, context }, input.mapError);
      const clock = writeClock(context);
      let adjusted: AdjustedOrder[] = [];
      // The messages that name the row let go of it as it goes (an app that writes to people about a removal).
      const released = opts.releases === undefined ? undefined : await opts.releases(target.connectionId, target.table.id);
      const freed = (messages: readonly Released[]): void => {
        for (const { link, id, rows } of messages) {
          const outbox = target.view?.linkTable(link.outbox) ?? null;
          const reason = link.status === undefined ? undefined : (link.skipReason ?? link.error);
          if (outbox !== null) for (const row of rows) asideOf(context)({ table: outbox, pk: { [link.key]: row.key }, before: { [link.link]: id, ...(link.status === undefined ? {} : { [link.status]: row.status }), ...(reason === undefined ? {} : { [reason]: row.reason }) } });
        }
      };
      // The row as this delete held it: what it is told, logged and brought back from.
      let heldAs = null as Row | null;
      // Nothing is worked out from the row before it goes: the statement that removes it says what went, and no other is needed.
      const saysWhatWent = target.dialect === 'postgres' && judged !== undefined && !rolls && posts === null && pricing === null && leaving === null;
      const mayHold = saysWhatWent || (await mayHoldGone(target));
      const count = await conflicted(() => withDeciders([...new Set([...(pricing?.addOns ?? []), ...(leaving === null ? [] : [leaving.adjuster.addOn])])].sort(), () => atomically(target, async (db) => {
            // The parent the row fed, held first; then the row, read — and held — before it goes.
            const within = { ...target, db };
            await holdFirst(rules, within, pk);
            // The order a line, a typed code or a refund is part of: before the row itself.
            const orders = pricing === null ? [] : await holdOrders(db, pricing, { target: within, rules, rows: [(await fetchByPk(db, target.table, pk)) ?? null], gone: true });
            if (posts !== null && (rules?.asLine?.length ?? 0) > 0) await ledgerWriter.holdParents(db, target, rules, [(await fetchByPk(db, target.table, pk)) ?? null]);
            const gone = saysWhatWent ? null : ((mayHold ? await fetchHeld(db, target, pk, false) : await fetchByPk(db, target.table, pk)) ?? null);
            heldAs = gone;
            if (posts !== null && gone !== null) await ledgerStep(() => ledgerWriter.guard(db, { target, rules, action: 'delete', stood: gone }), { target, context }, input.mapError);
            const held = await holdParents(rules, within, [{ record: null, before: gone }], currency, followersOf(within, context, clock));
            const removed = await statement(() => deleteRows(db, target.table, pk, input.refine, judged, released, freed, (row) => void (heldAs = row)), input.mapError);
            // The price, asked once the row is gone and before any total is worked out.
            if (removed > 0 && orders.length > 0) adjusted = await ledgerStep(() => adjustHeld(db, orders, { mode: 'save', context, clock }), { target, context }, input.mapError);
            if (removed > 0 && leaving !== null && gone !== null) await adjuster.forget(db, leaving, gone[leaving.adjust.key]);
            if (removed > 0) await guarded(() => settleRows(rules, within, [{ record: null, before: gone }], currency, held, { context, clock }), input.mapError);
            if (removed > 0) await readLeft(db, context);
            return removed;
          })), input.mapError);
      // Nothing went — somebody else's delete landed first, or the caller does not reach the row: nobody is told of one.
      // (A row still there was kept by a trigger, which may have marked it instead: told, unless the caller asks not to be.)
      if (count === 0 && (input.skipIfNone === true || (await fetchByPk(target.db, target.table, pk)) === undefined)) return 0;
      before = heldAs ?? before;
      await input.announce(count, before, adjusted);
      await tellSettled(target, context);
      if (count > 0 && before !== null && (await hooks.wants('after', 'delete', target, context))) {
        await hooks.after({ action: 'delete', target, record: before, before: null, context });
      }
      if (count > 0) await recountAfter(target, context);
      return count;
    },

    async deleteRefusal(target, context, rows) {
      if (!tiedToStates(target.table)) return null;
      const rules = rulesOf(target);
      for (const row of rows) {
        const refused = await deleteRefusal(target.db, target.table, row, guardOf(await carry(rules, 'delete', target, context, brand({}), row, writeClock(context))));
        if (refused !== null) return refused;
      }
      return null;
    },

    async beforeEach(action, givenTarget, context, givenRows, beforeOpts) {
      const target = action === 'delete' ? givenTarget : await withRights(givenTarget);
      refuseLeaveWrite(target, context, 'other', opts.leave?.() !== undefined);
      refuseKeptWrite(target, context);
      refuseMembershipWrite(target, context, action === 'update' ? { action, values: givenRows.map((row) => row.values), stored: givenRows.map((row) => row.record) } : { action });
      if (action !== 'delete') {
        await refuseBookKept(target, context, givenRows.map((row) => ({ values: row.values, stored: async () => row.record ?? (action === 'create' || row.match === undefined ? null : ((await fetchByPk(target.db, target.table, row.match)) ?? null)) })));
      }
      refuseQuizWrite(target, context, action === 'update' ? { action, values: givenRows.map((row) => row.values), stored: givenRows.map((row) => row.record) } : { action });
      refuseAnswersWrite(target, context, action === 'update' ? { action, values: givenRows.map((row) => row.values), stored: givenRows.map((row) => row.record) } : { action, ...(action === 'create' ? { created: givenRows.map((row) => row.values) } : {}) });
      if (action !== 'create') await refuseQuizFormChange(target, context, action, givenRows.map((row) => ({ match: row.match, values: row.values, stored: row.record })));
      await opts.holdsSourceDoor?.(target, context, action === 'update' ? { action, values: givenRows.map((row) => row.values), stored: givenRows.map((row) => row.record) } : action === 'create' ? { action, values: givenRows.map((row) => row.values) } : { action });
      if (action !== 'delete') refuseUnbuiltTable(target);
      await refuseHeldWrite(target.db, action);
      if (action !== 'delete') await refuseOwnRecords(target, context);
      else await refuseSealedDelete(target, context);
      if (action === 'create') await refuseSecondRow(target, context, givenRows.length);
      await refuseReviewWrite(target, context, action === 'delete' ? 'delete' : 'bulk');
      const heldOf = (row: (typeof givenRows)[number]) => async () => (row.record !== undefined ? row.record : row.match === undefined ? null : ((await fetchByPk(target.db, target.table, row.match)) ?? null));
      await refusePaymentRows(
        action,
        target,
        context,
        givenRows.map((row) => ({ values: row.values, stored: heldOf(row) })),
      );
      const rows: typeof givenRows = [];
      const seals = await sealsLanding(action, target, context);
      for (const row of givenRows) rows.push({ ...row, values: await sealLanding(action, target, context, row.values, heldOf(row), seals) });
      if (action !== 'delete') await freshCodes(target);
      const hooks = current();
      const withRules = beforeOpts?.rules !== false;
      const rules = withRules ? rulesOf(target) : null;
      refuseGuardedBatch(
        rules,
        action,
        target,
        rows.map((row) => row.values),
        beforeOpts?.capacity,
        beforeOpts?.booking,
      );
      // …nor may it post: judged by the table's rules even for an undo, which carries none of its own.
      const unposted = await refuseBatch({ target, rules: rulesOf(target), action, context, rows, history: beforeOpts?.capacity === 'unchecked' });
      const clock = writeClock(context);
      const now = clock.startedAt;
      const memo: CopyMemo = new Map();
      const zone = withRules ? await zoneFor(rules, target) : undefined;
      /**
       * FORMULA over the row as stored, CHECK, then SEQUENCE for a row that
       * passed — carrying what its statement judges it by.
       */
      const prepare = async (values: Row, record: Row | null): Promise<{ values: CheckedRow; issues: FieldIssues | null }> => {
        if (!withRules) return { values: brand(values), issues: null };
        let formulated = await formulate(rules, action, target, values, record, context.origin);
        // The working-day stamps that count days a formula works out, once it is: a refusal is that row's own issue, as DECIDE's is.
        if (action !== 'delete' && hasStampsAfterFormulas(rules)) {
          try {
            formulated = await daysAfterFormulas(rules, action, target, context, formulated, record, clock, zone);
          } catch (error) {
            const column = String(((error as { details?: { column?: unknown } }).details?.column ?? '') || 'row');
            return { values: brand(formulated), issues: { [column]: { code: 'not-allowed' } } };
          }
        }
        // A place and an area as their columns keep them, on this way of writing a row too.
        const geo = action === 'delete' ? null : await geoValues(target, formulated);
        const worked = geo?.values ?? formulated;
        // Judged again as it will be written: a point reached only by a default, a stamp or a formula is a point all the same.
        if (action !== 'delete') {
          const [late] = await refuseBatch({ target, rules: rulesOf(target), action, context, rows: [{ values: worked, record }], history: beforeOpts?.capacity === 'unchecked' });
          if (late != null) return { values: brand(worked), issues: late as FieldIssues };
        }
        const judged = judgedBy(rules, target, context);
        const own = checkRow(judged, action, worked, { dialect: target.dialect, stored: record, columns: target.table.columns });
        const issues = mergeIssues(
          mergeIssues(mergeIssues(mergeIssues(geo?.issues ?? null, allowanceRefusal(target, action, worked, record)?.fields ?? null), own), await boundIssues(rules, action, target, context, worked, record)),
          mergeIssues(
            mergeIssues(await linkIssues(rules, action, target, context, worked, undefined, record), action === 'delete' ? null : reservedIssue(rules, worked)),
            mergeIssues(await linkableIssues(rules, action, target, context, worked, record ?? null, own), await fileIssues(action, target, context, worked, record ?? null)),
          ),
        );
        // A refused row is not written, so it is given no number.
        if (issues !== null) return { values: brand(worked), issues };
        if (action === 'create' && target.table.table?.newcomer !== undefined) refuseSoldAlone(target.table, 'create', worked, null, context);
        // The listing rule, on the row as its rules filled it (a stamp that copies a person in), for the writers it is asked of.
        if (action !== 'delete' && opts.listings !== undefined && LISTING_ORIGINS.has(context.origin) && setsListing(target.view.model, target.table.id, Object.keys(worked))) await opts.listings(target, worked, record);
        // When, and by whom, a column may change: refused by name; what it read of the stored row is held by the statement.
        const changes = await judgeChangeGuards(rules, action, target, context, worked, record);
        if (changes.refusal !== null) throw changes.refusal;
        const guarded = brand(attachRequiredGuards(changes.expect === null ? worked : attachExpect(worked, changes.expect), requiredGuards(judged, action, worked, record)));
        // A quote's rows claim no number and hold nothing they do not write.
        if (beforeOpts?.quote === true) {
          const carried = await carry(rules, action, target, context, brand(await unclaimedNumbers(rules, target, guarded)), record, clock);
          quoteOnly(carried);
          return { values: carried, issues };
        }
        return { values: await carry(rules, action, target, context, await numbered(rules, action, target, context, guarded), record, clock), issues };
      };
      /** FILL and RESOLVE; a code typed that finds nothing is that row's own issue. An update's scope reads the row as stored. */
      const start = (values: Row, row?: PlannedRow): Promise<Row | LookupMiss> =>
        withRules ? lookupIssue(prepareValues(rules, action, target, context, values, now, memo, row === undefined || action !== 'update' ? undefined : () => storedOf(row))) : Promise.resolve(values);
      /** DECIDE against the stored row, as a single-row write does; a refusal is that row's own issue. */
      const decided = async (values: Row, record: Row | null): Promise<{ values: Row; refused: FieldIssues | null }> => {
        if (!withRules || action === 'delete' || (action === 'update' && !needsStored(rules))) return { values, refused: null };
        try {
          return { values: await decideRow(rules, action, values, record, decideContext(target, context, stampNow(clock), zone, await peopleDecide(rules, target, context))), refused: null };
        } catch (error) {
          const column = String(((error as { details?: { column?: unknown } }).details?.column ?? '') || 'row');
          return { values, refused: { [column]: { code: 'not-allowed' } } };
        }
      };
      /** A row whose values hold text no engine keeps alike is refused before anything reads with them; an undo restores history as it was. */
      const early = (row: PlannedRow): FieldIssues | null => (withRules && action !== 'delete' ? earlyIssues(target, row.values) : null);
      const storedOf = async (row: PlannedRow): Promise<Row | null> =>
        row.record !== undefined ? row.record : row.match === undefined ? null : ((await fetchByPk(target.db, target.table, row.match)) ?? null);
      if (!(await hooks.wants('before', action, target, context))) {
        const out: PreparedRow[] = [];
        for (const [index, row] of rows.entries()) {
          const unstorable = (unposted[index] as FieldIssues | null | undefined) ?? early(row);
          if (unstorable !== null) {
            out.push({ values: brand(row.values), issues: unstorable, record: undefined });
            continue;
          }
          const filled = await start(row.values, row);
          if (isLookupIssue(filled)) {
            out.push({ values: brand(row.values), issues: filled.issues, record: undefined });
            continue;
          }
          if (action === 'update' && withRules && movedBalances(rules, filled).some((balance) => balance.cappedBy.length > 0)) {
            refuseMovedBalance(rules, target, filled, await storedOf(row), beforeOpts?.capacity);
          }
          if (withRules && (action === 'create' || needsStored(rules) || (rules?.follows !== undefined && followsFrom(rules, filled)))) {
            const record = action === 'create' ? null : await storedOf(row);
            const { values, refused } = await decided(filled, record);
            if (refused !== null) {
              out.push({ values: brand(values), issues: refused, record: undefined });
              continue;
            }
            const done = await prepare(values, record);
            if (action === 'update' && done.issues === null) await refuseBatchFollow(rules, target, values, done.values, record, row.match, beforeOpts?.capacity);
            out.push({ ...done, record: undefined });
            continue;
          }
          out.push({ ...(await prepare(filled, action === 'update' && withRules && sendsMisfit(rules, filled, target.dialect) ? await storedOf(row) : null)), record: undefined });
        }
        return out;
      }
      const prepared: PreparedRow[] = [];
      for (const [index, row] of rows.entries()) {
        const unstorable = (unposted[index] as FieldIssues | null | undefined) ?? early(row);
        if (unstorable !== null) {
          prepared.push({ values: brand(row.values), record: undefined, issues: unstorable });
          continue;
        }
        const started = await start(row.values, row);
        if (isLookupIssue(started)) {
          prepared.push({ values: brand(row.values), record: undefined, issues: started.issues });
          continue;
        }
        const filled = started;
        let record: Row | null = null;
        if (action !== 'create') {
          record = await storedOf(row);
          if (record === null) {
            // The row is gone; the caller reports it. Nothing is checked,
            // because nothing will be written.
            prepared.push({ values: brand(filled), record: null, issues: null });
            continue;
          }
        }
        const { values: settled, refused } = await decided(filled, record);
        if (refused !== null) {
          prepared.push({ values: brand(settled), record, issues: refused });
          continue;
        }
        const values = withoutReadOnly(rules, await runBefore(hooks, action, target, context, action === 'delete' ? {} : settled, record), context.origin, context.stamps);
        if (action === 'update') refuseMovedBalance(rules, target, values, record, beforeOpts?.capacity);
        const done = await prepare(action === 'delete' ? settled : values, record);
        if (action === 'update' && withRules && done.issues === null) await refuseBatchFollow(rules, target, values, done.values, record, row.match, beforeOpts?.capacity);
        prepared.push({ ...done, record });
      }
      return prepared;
    },

    async inBatch(target, { rows, context, below, series, run, written }) {
      const rules = rulesOf(target);
      if (target.view !== undefined) await refuseTooManyTogether(target.db, target.view, rules, target.table, rows, FOLLOW_BATCH_MAX);
      const statements: FollowSpent = { made: 0, rows: 0 };
      const names = series === true && target.dialect === 'mysql' ? rows.flatMap((row) => (row.pk === undefined && row.values !== undefined ? (numberLockName(target.table, row.values) ?? []) : [])) : [];
      // MySQL: a total is added up from the rows as they are once their parent is held, and a row is told as it stands once it is held, not as either was when the batch began.
      const own = target.dialect === 'mysql' ? { ...target, committedReads: true as const } : target;
      const pages = await movesPages(target, rows);
      const done = await beginning(target, (first) => withNamedLocks(own, [...names.map((name) => ({ name, busy: 'NUMBER_BUSY' as const })), ...(pages?.locks ?? [])], async (db) => {
        first(db);
        await pages?.judge(db);
        await holdAbove({ ...target, db }, rows, context, below);
        const out = await run(db);
        const parts = written(out);
        for (const part of parts) await settle(part.action, { ...target, db }, part.rows, { judged: true, context, statements, inside: true });
        // Each row as the write leaves it: the settles above, and the moves of the rows beside it, may have changed it since its own statement.
        const told = parts.flatMap((part) => (part.action === 'delete' ? [] : part.rows.filter((row) => row.left !== undefined)));
        const now = await rowsAgain(db, told.map((row) => ({ of: row, table: target.table, row: row.record })));
        for (const row of told) row.left!(now.get(row) ?? row.record);
        await readLeft(db, context);
        return out;
      }));
      // A file's rows are announced to nobody, so nobody's telling comes after them: what they moved is told here.
      if (context.origin === 'import' && !inTransaction(target.db)) await tellSettled(target, context);
      return done;
    },

    holdAbove,

    async heldRow(target, { action, pk, values, context, sent, read }) {
      const { db, dialect, table } = target;
      await holdParentsFirst(db, dialect, table, pk, action === 'update' ? values : undefined);
      if (action === 'update') await holdLinkedFirst(db, dialect, table, values, pk);
      const holds = action === 'update' || (await mayHoldGone(target));
      const before = read !== undefined ? await read(holds) : holds ? await fetchHeld(db, target, pk, action === 'update') : await fetchByPk(db, table, pk);
      if (before === undefined || action === 'delete' || context.origin === 'undo') return { before, values };
      const rules = rulesOf(target);
      const perNight = rules?.perNight;
      const price = perNight === undefined ? undefined : sent?.[perNight.column];
      const repricing = perNight !== undefined && repricedBy(perNight, values) && !(context.origin === 'import' && price !== null && price !== undefined && price !== '');
      return { before, values: await onHeld(rules, target, values, before, { origin: context.origin, repricing, currency: currencyFor(target) }) };
    },

    async afterEach(action, target, context, rows, afterOpts) {
      // (A write that changed nothing here may still have moved a figure elsewhere: a record whose lines alone were undone.)
      if (rows.length > 0 && afterOpts?.settled !== true) await settle(action, target, rows, { context });
      // An undo tells nobody of the rows it brings back or changes back, but as its route says.
      const own = rows.map((row) => ({ table: target.table, pk: pkOf(target.table, row.record), row: context.origin === 'undo' || action === 'delete' ? undefined : row.record }));
      await tellSettled(target, context, action === 'create' && context.origin !== 'undo' ? { made: own, shown: afterOpts?.settled === true } : { said: own });
      if (rows.length === 0) return;
      if (action !== 'update') await recountAfter(target, context);
      if (action !== 'delete') for (const row of rows) await toldPeople(action, target, context, row.record, row.before);
      const hooks = current();
      if (!(await hooks.wants('after', action, target, context))) return;
      for (const row of rows) {
        await hooks.after({ action, target, record: row.record, before: row.before, context });
      }
    },

    settle,

    startsNew,

    async namedBy(target, rows) {
      const { ledgers } = opts;
      if (target.dialect !== 'sqlite' || ledgers === undefined || target.view?.model === undefined || target.table.primaryKey.length !== 1) return [];
      return linksNaming(target.db, target.view, ledgers.refOf(target.view.connectionId, target.table.id), rows.map((row) => String(row[target.table.primaryKey[0]!])));
    },

    async namedAgain(target, rows, named) {
      if (named.length === 0 || opts.ledgers === undefined || target.view === undefined) return;
      await linksBack(target.db, target.dialect, opts.ledgers.refOf(target.view.connectionId, target.table.id), rows.map((row) => String(row[target.table.primaryKey[0]!])), named);
    },

    async followed(target, db, values) {
      const rules = rulesOf(target);
      if (!(rules?.copies ?? []).some((copy) => copy.follow === true)) return values;
      const fresh = await followNow({ db, dialect: target.dialect, rules, values, currency: currencyFor(target), stamps: { table: target.table, stored: null, zone: () => zoneFor(rules, target) } });
      return (fresh === values ? values : brand(fresh)) as typeof values;
    },

    transaction: async (target, rows, run, children = [], changes = []) => {
      const pages = await movesPages(target, [...rows.map((values) => ({ values })), ...changes]);
      return beginning(target, (first) => withSeriesLocks(
        // MySQL: a row changed here, and the rows under it, are read as they stand once they are held.
        target.dialect === 'mysql' ? { ...target, committedReads: true as const } : target,
        [
          ...rows.flatMap((row) => numberLockName(target.table, row) ?? []),
          ...children.flatMap((child) => seriesOf(rulesOf(child.target), child.target.table, child.row)),
        ],
        async (db) => {
          first(db);
          await pages?.judge(db);
          return run(db);
        },
        pages?.locks,
      ));
    },

    async stored(target, rows) {
      if (!keepsOwnTotals(rulesOf(target))) return [...rows];
      const out: Row[] = [];
      for (const row of rows) out.push(await readAgain(target.db, target.table, row));
      return out;
    },

    settlesInside(target, values, before) {
      const rules = rulesOf(target);
      // What really changes: a whole-row form sends the fee back as it was.
      const changed = Object.fromEntries(Object.entries(values).filter(([column, value]) => !sameValue(value, before[column])));
      if (rules === null || Object.keys(changed).length === 0) return false;
      return followsFrom(rules, changed) || (rules.perNight !== undefined && repricedBy(rules.perNight, values, before));
    },
  };
  return service;
}
