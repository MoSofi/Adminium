// SPDX-License-Identifier: MIT
/**
 * The generated CRUD API (`routes/data/`): list (filter DSL + `q` +
 * keyset/offset), get (+ inbound counts), the cascade preflight,
 * create/update/delete, bulk, and undo.
 *
 * Invariants: every table/column string that reaches SQL is the schema snapshot's
 * own; RBAC (`table:<conn>:<schema.table>:<action>`) runs after identifier
 * resolution; PII columns mask for callers without the unmask grant; every
 * mutation is audited with a RecordRef and fans out on
 * `widget-data:<connectionId>:<schema.table>` when the realtime hub is wired.
 */

import { refuseDeskWrite } from '../../desk/gate.js';
import type { SpecialRemover } from '../../special/remove.js';
import { assertSpecialRoute } from '../../special/wall.js';
import { onceFor } from './once.js';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { z } from 'zod';
import {
  connectionTenantConfig,
  appTablesRepo,
  auditEntityKeyOf,
  pagesRepo,
  publicChallengesRepo,
  publicEndpointsRepo,
  removedRowsRepo,
  type MetaDb,
  type RecordRef,
} from '@adminium/meta';
import { CAP_REACHED_PURPOSE, capReachedSubject } from '../../public-api/anonymous-caps.js';
import type { Dialect } from '@adminium/engine';
import type { TablePrivileges } from '@adminium/engine/adapter';
import { sql, type Kysely } from 'kysely';

import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { savesAs } from '../../connections/before-commit.js';
import type { CarryRule } from '../../connections/effective-schema.js';
import { keptView } from '../../connections/kept-schema.js';
import { DAY_MS, PERSON_FAILURES_DAY, addressKey, hashAddress, normaliseAddress, plausibleAddress, subjectOf } from '../../public-api/claim-code.js';
import { linkSubject } from '../../public-api/sign-in-link.js';
import { PersonRaced, PersonRefused, PersonTableUnusable, personLocks, resolvePerson } from '../../crud/person.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import { staffPersonFill, staffPersonRuleOf } from '../../crud/staff-person.js';
import { generateCode, isUniqueViolation } from '../../crud/decided-columns.js';
import { auditExempt, audited } from '../../audit/coverage.js';
import { parseDefinition } from '../../public-api/endpoint.js';
import type { ConnectionManager, SourceDatabase } from '../../connections/manager.js';
import { isPrivilegeRefusal, privilegeRefusal, privilegesOf, writeRefused } from '../../connections/privileges.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { applyDerivedFields } from '../../crud/derive.js';
import { applyMeasureMask, fetchMeasureValues } from '../../crud/measures.js';
import { gives } from '../../crud/left-out.js';
import { runList } from '../../crud/list.js';
import { keepReadsWhileSaving } from '../../crud/one-save.js';
import { historyPermission, historyRefused } from '../../rbac/row-history.js';
import { assertNotPrivate, fetchVisible, rowRefinement, type RowAction, type RowLimitContext } from '../../crud/row-limit.js';
import { limitProjections, rowLimitContextOf, rowTestOf, venueDayOf } from '../../crud/row-limit-context.js';
import { logOpens, openOfStoredRow, opensOfPage, throughLoggedDoor } from '../../crud/read-log-door.js';
import { assertLinksReached, assertLinksToUnreadTables, assertListedCanOpen, assertNoUnreachedChildren, assertStaffColumns, linkRefused, reachedKeys, type LinkWriter, type StaffWriteOptions } from '../../crud/row-writes.js';
import { applyLookupMask, fetchLookupValues } from '../../crud/lookups.js';
import { presentOnly } from '../../crud/present-only.js';
import {
  resolveProjections,
  type ProjectionRefusal,
  type Projections,
} from '../../crud/projections.js';
import { canReadPii, codeColumnsOf, maskRow, piiCheckFor, renewingCodeColumnsOf, type Row } from '../../crud/mask.js';
import { staffInstants } from '../../crud/instants.js';
import { renewedBy, renewForUndo, withRenewRetry } from '../../crud/code-renew.js';
import { assertMovedFrom, assertNoneLeftOut, assertWithinCreateLimit, assertWithinLimit, changesRow, createLimitOf, movedFromSeen, updateLimitOf, type UpdateLimit } from '../../rbac/update-limits.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { permissionSetAllows } from '../../rbac/resolver.js';
import { readableImage, readsHidden, readViewOf, refuseHiddenIn } from '../../crud/read-view.js';
import { actorOfRequest, forgetRemoved, keepRemoved, keepsRemoved, linksNaming, personReason, reachesRemoved, reasonEntry, shownRemoved, withoutEarlierValues } from '../../crud/removals.js';
import {
  fetchByPk,
  parseRecordId,
  pkLabel,
  referenceCounts,
  type ReferenceCount,
} from '../../crud/records.js';
import { binlogRefusal, isBinlogRefusal, isStatementCutOff, isWriteConflict, ranOutOfTime, readDbRefusal, writeConflict, writeOutOfTime } from '../../crud/db-errors.js';
import { optOutContext } from './opt-out.js';
import { labelColumnFor } from '../../crud/labels.js';
import { numbersWithoutGaps, tableRulesFor } from '../../crud/column-rules.js';
import { touchedFormulas } from '../../crud/formulas.js';
import { copiesAgain } from '../../crud/copies-again.js';
import { sealRows, sealsOf } from '../../crud/seal.js';
import { batchNeedsGuard } from '../../crud/capacity/door.js';
import type { JudgedRow, LockNameRow } from '../../crud/capacity/types.js';
import { attachSeen, guardOf, tiedToStates, withoutRepeatedState, type EffectWritten } from '../../crud/states.js';
import {
  rowsEqual,
  UndoStore,
  type UndoAction,
  type UndoChildren,
  type UndoEntry,
  type UndoLinks,
} from '../../crud/undo.js';
import {
  afterRecordWrite,
  emitRecordEvent,
  invalidateWidgetData,
  publishChildWrite,
  tellRowBelow,
  type RecordWriteAction,
} from '../../crud/after-record-write.js';
import { ruledBlocksOf } from '../../files/column-blocks.js';
import type { FileReconciler } from '../../files/reconcile.js';
import { columnsMoved, dayText, normalizeWriteValue, sameInColumn, sameValue } from '../../crud/write-values.js';
import { bookingDays, bookingSlots, kindMinutes } from '../../crud/booking-guard.js';
import { capacityCounts } from '../../crud/capacity/counts.js';
import { quoteNights, storedNights } from '../../crud/per-night.js';
import { diffLinks, resolveLink, sameKeys, type ResolvedLink } from '../../crud/links.js';
import {
  childRelationByName,
  diffChildRows,
  MAX_CHILD_ROWS,
  resolveChild,
  type ChildDiff,
  type RequestedChildRow,
  type ResolvedChild,
} from '../../crud/child-rows.js';
import { availabilityColumns, readAvailability, availabilityIsOfRule } from '../../crud/availability.js';
import { STAFF_TREE_MAX_ROWS, type TreeNode, type TreeOutcome, type TreePath, type TreeWritten } from '../../crud/write-tree.js';
import { priceAnswer, type PriceAnswer } from '../../crud/adjust/replies.js';
import type { AdjustedOrder } from '../../crud/adjust/step.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import { TreeCheckRefused } from '../../public-api/tree-checks.js';
import { staffTreeRules } from './tree.js';
import { declaredColumns, expectColumnOf, priceCheck, staffRetryKey } from './staff-quote.js';
import { RuleNotBuiltError } from '../../crud/unbuilt-rules.js';
import { rowKeyOf } from '../../payments/payables.js';
import { timetableTables, timetableTarget } from '../../timetable/plan.js';
import { previewTimetable, previewed, type TimetablePreview } from '../../timetable/preview.js';
import { tellRefusal } from './refusal-scrub.js';
import { clientKeySecret } from '../public/tree.js';

/**
 * How many links one record's field reads and replaces.
 *
 * A record with more links than this has an association LIST, not a field:
 * the picker cannot draw two thousand chips and nobody can review them in a
 * dialog. The read says `hasMore`, and the related tab is where that record's
 * links are actually managed.
 */
const LINK_READ_CAP = 200;

/** What a rule's own write to a record is audited as (`afterRecordWrite`): the only rows of the rules' category a record's history lists. */
const RULE_RECORD_ACTIONS = ['record.create', 'record.update', 'record.delete'] as const;
import { withOccurredAt } from '../../crud/occurred-at.js';
import { withSeenState } from '../../crud/seen-state.js';
import { recordActionRoutes } from './actions.js';
import { priceTryRoutes } from './adjust-try.js';
import { bookStaffRoutes } from './book.js';
import { moveBackOf, undoRolesOf } from '../../crud/undo-moves.js';
import type { ReleasedLink } from '../../outbox/release.js';
import { publishWidgetDataStream } from '../../widget-data/stream-publisher.js';
import { parseJsonColumn } from '../audit/index.js';
import { cursorText } from '../../security/nul-bytes.js';
import { announceEffects, effectsOf } from '../../states/effects.js';
import { holds, isStateRefusal } from '../../crud/state-conditions.js';
import {
  createWriteService,
  deleteRows,
  insertRow,
  insertRows,
  keyAfter,
  requestWriteContext,
  uncheckedForUndo,
  updateRows,
  writeSeals,
  type CheckedRow,
  type PlannedRow,
  type PreparedRow,
  type RecordWriteService,
  type RowTurn,
  type RowsBelow,
  type WriteAction,
  type WriteContext,
  type WriteTarget,
  type WrittenRow,
} from '../../crud/write-service.js';
import { postingAnswers, type PostedOutcome, type PostingAnswer } from '../../crud/ledger-write.js';
import { tellPostings } from '../../ledgers/announce.js';
import { assertMentions, mentionColumns, tellMentioned } from '../../crud/mentions.js';
import type { NotificationPublisher } from '../../notifications/notify.js';
import { linkOrigin } from '../../security/public-origin.js';
import { paymentOf, type PaidRow, type PaymentAnswer } from '../../ledgers/payment.js';
import { answersFor, hideLedgerFigures } from '../../ledgers/tell.js';
import { wholeTableReader } from '../../crud/row-reach-request.js';
import { writeStores } from '../../crud/write-stores.js';
import {
  dataRecordParams,
  dataTableParams,
  recordBulkBody,
  recordBulkReply,
  recordOneByOneBody,
  recordOneByOneReply,
  recordCreateBody,
  recordDryRunBody,
  recordDryRunReply,
  recordDeleteBody,
  recordDeleteQuery,
  recordDeleteReply,
  recordGetQuery,
  recordListQuery,
  availabilityQuery,
  availabilityReply,
  bookingSlotsQuery,
  capacityCountsQuery,
  capacityCountsReply,
  nightlyQuery,
  nightlyReply,
  bookingSlotsReply,
  publicCapReachedReply,
  recordLinksParams,
  recordLinksQuery,
  recordLinksReply,
  recordListReply,
  recordMutationReply,
  recordReply,
  recordUpdateBody,
  recordChangeDryRunBody,
  recordChangeDryRunReply,
  recordHistoryQuery,
  removedChildParams,
  removedChildRecordParams,
  removedChildrenQuery,
  removedChildrenReply,
  recordHistoryReply,
  referencesReply,
  claimLockClearedReply,
  claimLockReply,
  regenerateCodeBody,
  undoParams,
  undoReply,
  findPersonBody,
  findPersonReply,
} from './schema.js';
import type { UnsavedRow, UnsavedRows } from './unsaved.js';
import { tagRoutes } from '../../security/route-audience.js';
import { scrubUrlForLog } from '../../log-scrub.js';

type TableAction = 'read' | 'create' | 'update' | 'delete';

/** What an undo does to the rows: a deleted row comes back, a created one goes. */
const UNDO_WRITE: Record<UndoAction, WriteAction> = { create: 'delete', update: 'update', delete: 'create' };

/**
 * The columns a bulk update changed. Hooks may add columns to some rows, and
 * the undo must put every one of them back.
 */
/** A price check sent with a quote: it goes with the save, the quote checks none (422, naming the field). */
function quoteChecksNoPrice(): ValidationFailedError {
  return new ValidationFailedError('A quote shows the figures; a price check goes with the save.', { fields: { expect: { code: 'not-allowed' } } });
}

function changedColumns(values: Row, prepared: readonly PreparedRow[]): string[] {
  const columns = new Set(Object.keys(values));
  for (const row of prepared) for (const key of Object.keys(row.values)) columns.add(key);
  return [...columns];
}

export interface DataRoutesDeps {
  manager: ConnectionManager;
  meta: MetaDb;
  /** Injectable for TTL tests; a fresh store otherwise. */
  undoStore?: UndoStore | undefined;
  /** How long one row-by-row call may run before the rows not reached answer `NOT_RUN` (25 s; a test sets less). */
  oneByOneBudgetMs?: number | undefined;
  /**
   * Keeps `adminium_files` in step with what the customer's own file columns
   * say. ABSENT ⇒ no file behaviour at all, which is what every test that
   * predates 37 gets and is why they are unchanged: a store with no file
   * columns configured reconciles nothing.
   */
  files?: FileReconciler | undefined;
  /** Where every write goes, with the project's hooks. A service with no hooks otherwise. */
  writes?: RecordWriteService | undefined;
  /** Where a notice to somebody mentioned is shown as it is made; none in a test that reads the bell by its route. */
  hub?: NotificationPublisher | undefined;
  /**
   * The server's secret, to name a sign-in-link person's code lock by their
   * address as the public side keys it. Absent: only locks kept by the row.
   */
  secret?: string | undefined;
  /** Where a row that is not saved is tried for another door (`unsaved.ts`). */
  unsaved?: UnsavedRows | undefined;
  /** Removes one row of a special table, with its files and what belongs to it (`special/remove.ts`). Absent: none is removed here. */
  removeSpecial?: SpecialRemover | undefined;
}

/** What the PATCH's body carries; a record's action sends a part of it. */
type RecordChange = z.infer<typeof recordUpdateBody>;

interface DataContext {
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  unmasked: boolean;
  target: WriteTarget;
  /**
   * The connection and the table as this caller READS them: a role whose read
   * of a table is limited to some columns sees the others hidden
   * (rbac/read-limits.ts). The same as `view` and `table` for nearly everyone.
   * Writes, and the rules they run, always go through the whole ones.
   */
  readView: SnapshotView;
  /**
   * What it takes to ask which ROWS this caller reaches (`crud/row-limit.ts`),
   * or null when nothing can limit them here: no grant of theirs carries a
   * row limit and the connection has no private table. Null for nearly
   * everyone, and then every read below is the one it always was.
   */
  rows: RowLimitContext | null;
  readTable: ResolvedTable;
  /** The caller as a link is judged by: which tables they read at all, and who they are (`crud/row-writes.ts`). */
  writer: LinkWriter;
  /** Whether the caller manages people, and may be told what a colleague's account lacks (`StaffWriteOptions.tellsWhy`). */
  managesPeople?: (() => Promise<boolean>) | undefined;
  /** Columns this caller may not read but may write: their update's `writable` or their create's `creatable` names them (a code typed once, never read back). */
  hiddenWritable: ReadonlySet<string>;
  /** The same for a row of another table written below this one (a child row a form adds). */
  hiddenCreatable?: ((tableId: string, column: string) => boolean) | undefined;
}

/** A read-only route's context: the connection as the caller reads it, for its reads and its checks alike. */
function asReader(ctx: DataContext): DataContext {
  if (ctx.readView === ctx.view) return ctx;
  return { ...ctx, view: ctx.readView, table: ctx.readTable, target: { ...ctx.target, view: ctx.readView, table: ctx.readTable } };
}

/**
 * PG SQLSTATE / MySQL errno symbol / SQLite message → envelope codes for
 * inline form errors.
 *
 * Unique and foreign-key keep the shapes they have always had. Everything else
 * used to be rethrown, which the global handler answered as HTTP 500
 * `INTERNAL` with no column named — a NOT NULL, CHECK, enum, length or type
 * refusal told the person filling in the form nothing at all. With the target
 * TABLE in hand, `crud/db-errors.ts` reads those and this raises 422
 * `VALIDATION_FAILED` with `details.fields`, which the dashboard renders under
 * the field. The table is optional only because the export predates it.
 *
 * A lock conflict (deadlock, serialization failure, busy SQLite file) is none
 * of these: it is 409 `WRITE_CONFLICT` with `{ retry: true }`, table or not.
 */
/**
 * The columns of the unique rule a refused write broke, read from what each
 * engine says — Postgres names the constraint, MySQL the key, SQLite the
 * columns themselves — and kept only when they are the table's own.
 */
export function uniqueColumnsOf(dbError: { constraint?: string; message?: string }, table: ResolvedTable): string[] | null {
  const own = (columns: readonly string[]) => (columns.length > 0 && columns.every((c) => table.columns.has(c)) ? [...columns] : null);
  const byName = (name: string): string[] | null => {
    const model = table.table;
    const found = [...(model?.uniques ?? []), ...(model?.indexes ?? []).filter((index) => index.unique)].find((rule) => rule.name === name);
    return found === undefined ? null : own(found.columns);
  };
  if (typeof dbError.constraint === 'string') return byName(dbError.constraint);
  const message = dbError.message ?? '';
  const mysql = /for key '(?:[^'.]*\.)?([^']+)'/.exec(message);
  if (mysql !== null) return byName(mysql[1]!);
  const sqlite = /UNIQUE constraint failed: (.+)$/.exec(message);
  if (sqlite !== null) return own(sqlite[1]!.split(',').map((part) => part.trim().split('.').at(-1)!));
  return null;
}

/** The refusals of a write that met another at that moment: nothing of it was saved. */
const GIVEN_UP: ReadonlySet<string> = new Set(['WRITE_CONFLICT', 'CAPACITY_BUSY', 'NUMBER_BUSY', 'BOOKING_BUSY']);

export function mapDbError(error: unknown, table?: ResolvedTable): never {
  if (isWriteConflict(error)) throw writeConflict();
  if (isStatementCutOff(error)) throw writeOutOfTime();
  if (isBinlogRefusal(error)) throw binlogRefusal();
  const dbError = error as { code?: string; detail?: string; constraint?: string; message?: string };
  const message = typeof dbError.message === 'string' ? dbError.message : '';
  if (
    dbError.code === '23505' ||
    dbError.code === 'ER_DUP_ENTRY' ||
    message.includes('UNIQUE constraint failed')
  ) {
    const columns = table === undefined ? null : uniqueColumnsOf(dbError, table);
    throw new ConflictError('A record with this value already exists.', 'UNIQUE_VIOLATION', {
      constraint: dbError.constraint ?? null,
      // Never the database's own sentence: Postgres spells out the OTHER row's values there (a masked or hidden column's too).
      detail: null,
      // The columns the rule keeps unique (together), so a form marks each: only the table's own.
      ...(columns === null ? {} : { columns }),
    });
  }
  if (
    dbError.code === '23503' ||
    dbError.code === 'ER_NO_REFERENCED_ROW' ||
    dbError.code === 'ER_NO_REFERENCED_ROW_2' ||
    dbError.code === 'ER_ROW_IS_REFERENCED' ||
    dbError.code === 'ER_ROW_IS_REFERENCED_2' ||
    message.includes('FOREIGN KEY constraint failed')
  ) {
    throw new ConflictError('The change violates a foreign-key constraint.', 'FK_VIOLATION', {
      constraint: dbError.constraint ?? null,
      detail: dbError.detail ?? null,
    });
  }
  // Checked up front where the rights are known; this is the database saying it
  // itself (rights unknown, or revoked within the last minute).
  if (isPrivilegeRefusal(error)) throw privilegeRefusal(table);
  if (table !== undefined) {
    const refusal = readDbRefusal(error, table);
    if (refusal !== null) {
      // The WORDS are chosen on the client from the code, so a
      // translated screen never shows the server's English.
      throw new ValidationFailedError(
        'Some values were refused.',
        refusal.column === null
          ? { code: refusal.code }
          : { fields: { [refusal.column]: { code: refusal.code } } },
      );
    }
  }
  throw error as Error;
}

/** The row primitive now lives with every other source write. */
export { insertRow } from '../../crud/write-service.js';

export function dataRoutes(deps: DataRoutesDeps): FastifyPluginAsyncZod {
  const { manager, meta } = deps;
  const undoStore = deps.undoStore ?? new UndoStore();
  const writes = deps.writes ?? createWriteService(writeStores(meta));
  // The roles a person holds, as a move judges them: an Undo is offered only for a move back they may make.
  const undoRoles = writeStores(meta).rolesOf;
  // What a desk's retry key is hashed under: the guest's derivation of the server's secret.
  const retrySecret = deps.secret === undefined ? null : clientKeySecret(deps.secret);

  async function viewFor(connectionId: string): Promise<SnapshotView> {
    const view = await keptView(meta, connectionId, { lists: 'all' });
    if (view === null) {
      throw new NotFoundError('No schema snapshot — introspect the connection first.', { connectionId });
    }
    return view;
  }

  /** How the caller of a request reads: its refusals leave out what they may not read. */
  const readersOf = new WeakMap<FastifyRequest, Pick<DataContext, 'readView' | 'readTable' | 'writer' | 'rows' | 'db'>>();
  /** A refusal as that caller may be told it (`refusal-scrub.ts`). */
  const toldTo = (ctx: Pick<DataContext, 'readView' | 'readTable' | 'writer' | 'rows' | 'db'>, error: AppError, table: ResolvedTable = ctx.readTable): Promise<AppError> =>
    tellRefusal(error, { view: ctx.readView, reads: ctx.writer.reads, rows: ctx.rows, db: ctx.db }, table);
  return async (app) => {
    keepReadsWhileSaving(app);
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    /*
     * The people a walk-in's save made ({@link makeStaffPerson}), held
     * unannounced until the save is answered. A saved row's person is
     * announced then; a refused save takes its person back, so the desk's
     * second try (the time put right) finds nobody on file by that address
     * and links the person it makes again.
     */
    app.addHook('onResponse', async (request, reply) => {
      const made = madeFor.get(request);
      if (made === undefined) return;
      madeFor.delete(request);
      for (const one of made) {
        try {
          if (reply.statusCode < 400) await announceStaffPerson(request, one);
          else await takeBackStaffPerson(request, one);
        } catch (error) {
          request.log.warn({ err: error }, 'staff person: a walk-in\'s person could not be settled');
        }
      }
    });
    /** The outbox links that let go of a table's rows as they are removed: a message never stops its row from going (`outbox/release.ts`). */
    const releasedFor = async (connectionId: string, tableId: string): Promise<readonly ReleasedLink[]> =>
      app.hasDecorator('outbox') ? ((await app.outbox.releasing?.(connectionId, tableId)) ?? []) : [];
    /*
     * A write judges the row whole, and its refusal repeats some of what it
     * judged (a strict row's stamps, a pool's key, a balance). The caller is
     * told it without the values they may not read: a column of the table
     * written, or anything of another row — an effect's, a parent's, a total's
     * — whose table, column or row is not theirs to read. The refusal of a
     * child row is told as they read the child's table.
     */
    const scrubForReader = async (request: FastifyRequest, error: unknown): Promise<void> => {
      const ctx = readersOf.get(request);
      if (ctx === undefined || !(error instanceof AppError)) return;
      const relation = (error.details as { relation?: unknown } | null | undefined)?.relation;
      let table = ctx.readTable;
      if (typeof relation === 'string') {
        const resolution = resolveChild(ctx.readView, ctx.readTable, relation);
        if (resolution.ok) table = resolution.child.child;
      }
      const scrubbed = await toldTo(ctx, error, table);
      if (scrubbed !== error) {
        Object.defineProperty(error, 'details', { value: scrubbed.details, configurable: true });
        Object.defineProperty(error, 'message', { value: scrubbed.message, configurable: true, writable: true });
      }
    };
    app.addHook('onError', async (request, _reply, error) => await scrubForReader(request, error));
    /*
     * A REQUEST OF SOMEBODY WHO REACHES ONLY SOME ROWS (`crud/row-limit.ts`).
     *
     * Two things such a person is told differently. A foreign key the
     * database refused is told without the database's own sentence, which
     * names the key and the table: "is not present" and "is still
     * referenced" would each tell whether a row out of their reach exists.
     * And a row their own write left out of their reach — given to a
     * colleague — is answered by its key alone: the save happened, and the
     * row is no longer theirs to read.
     */
    const limitedOf = new WeakMap<FastifyRequest, DataContext>();
    /** A person made by a walk-in's save on the dashboard, and where they were made. */
    interface MadeStaffPerson {
      ctx: DataContext;
      pk: Row;
      row: Row;
    }
    const madeFor = new WeakMap<FastifyRequest, MadeStaffPerson[]>();
    const hideKeyNames = (request: FastifyRequest, error: unknown): void => {
      if (!limitedOf.has(request) || !(error instanceof AppError) || error.code !== 'FK_VIOLATION') return;
      Object.defineProperty(error, 'details', { value: { constraint: null, detail: null }, configurable: true });
    };
    app.addHook('onError', async (request, _reply, error) => hideKeyNames(request, error));
    /** A row a write made or changed, as its writer may be told it: whole while they reach it, else its key. */
    const toldRow = async (ctx: DataContext, data: Row): Promise<Row> => {
      if (ctx.rows === null) return data;
      const pk = Object.fromEntries(ctx.table.primaryKey.map((column) => [column, data[column]]));
      // A reply with no key in it cannot be asked about: told as a row out of reach, never shown on trust.
      if (Object.values(pk).some((value) => value === undefined || value === null)) return { _handedOver: true };
      return (await fetchVisible(ctx.rows, ctx.db, ctx.table, pk, 'read')) === undefined ? { ...pk, _handedOver: true } : data;
    };
    /** The requests whose reply is one written row: a create, a change, a record's button. */
    const answersRow = new WeakSet<FastifyRequest>();
    /** A read-logged table's row in a write's reply: its key alone. Every write route answers through here, a delete and a button included. */
    const keyOfLogged = (table: ResolvedTable, row: unknown): unknown => {
      if (typeof row !== 'object' || row === null || Array.isArray(row)) return row;
      return { ...Object.fromEntries(table.primaryKey.map((column) => [column, (row as Row)[column]])), _handedOver: true };
    };
    app.addHook('preSerialization', async (request, reply, payload) => {
      const ctx = limitedOf.get(request);
      // A special row is kept by no browser and no proxy: each look at it asks, and is written down.
      if (ctx?.table.table?.special !== undefined) void reply.header('cache-control', 'no-store');
      // Only the logged doors show a logged row, and a write is not one of them.
      if (ctx !== undefined && request.method !== 'GET' && ctx.table.table.readLog !== undefined && typeof payload === 'object' && payload !== null) {
        const reply = payload as { data?: unknown; children?: unknown };
        return {
          ...reply,
          ...('data' in reply ? { data: Array.isArray(reply.data) ? reply.data.map((row) => keyOfLogged(ctx.table, row)) : keyOfLogged(ctx.table, reply.data) } : {}),
          ...('children' in reply ? { children: {} } : {}),
        };
      }
      const data = (payload as { data?: unknown } | null)?.data;
      if (ctx === undefined || !answersRow.has(request) || typeof data !== 'object' || data === null || Array.isArray(data)) return payload;
      const told = await toldRow(ctx, data as Row);
      return told === data ? payload : { ...(payload as object), data: told };
    });

    function principalId(request: FastifyRequest): string | null {
      const user = (request as unknown as { user?: { id?: string } }).user;
      return user?.id ?? request.apiKeyPrincipal?.id ?? null;
    }

    /**
     * The row a caller named by its key, when they reach it for `action`. A
     * row they do not reach is a row that is not there: every route below
     * answers the two alike, and before anything else is said of the row
     * (a limit on what an update may change answers 403, which would tell).
     */
    const startRow = (ctx: DataContext, pk: Row, action: RowAction, db: Kysely<SourceDatabase> = ctx.db): Promise<Row | undefined> =>
      ctx.rows === null ? fetchByPk(db, ctx.table, pk) : fetchVisible(ctx.rows, db, ctx.table, pk, action);

    /** The row a write of several statements changes, held on its transaction, its values worked out from what it holds now. */
    const heldRow = (ctx: DataContext, db: Kysely<SourceDatabase>, turn: RowTurn): ReturnType<typeof writes.heldRow> => {
      const { rows } = ctx;
      return writes.heldRow({ ...ctx.target, db }, rows === null ? turn : { ...turn, read: (hold) => fetchVisible(rows, db, ctx.table, turn.pk, turn.action, hold) });
    };

    /** Whose question a count of other tables' rows is: a table they may not read is not counted for them, whether or not a row limit holds them. */
    const readerOf = (request: FastifyRequest, ctx: DataContext): { rows: RowLimitContext | null; canRead: (tableId: string) => Promise<boolean> } => ({ rows: ctx.rows, canRead: (tableId) => request.can(`table:${ctx.connectionId}:${tableId}:read`) });

    /**
     * What a write names, judged for a writer who reaches only some rows: a
     * link to a table they read in part names a row they reach, and each
     * staff column follows what its table lets them put there
     * (`crud/row-writes.ts`). `values` are what the caller sent; `before` the
     * stored row, or null for a new one.
     */
    const judgeWrite = async (ctx: DataContext, tableId: string, values: Row, before: Row | null, opts?: StaffWriteOptions, db: Kysely<SourceDatabase> = ctx.db): Promise<void> => {
      await assertLinksReached(ctx.rows, db, tableId, values, before);
      // …and a link into a table they do not read at all names a row that is theirs, or none.
      await assertLinksToUnreadTables(ctx.view.model, ctx.connectionId, ctx.writer, db, tableId, values, before);
      await assertStaffColumns(ctx.rows, meta, db, ctx.view.model, tableId, values, before, { ...opts, connectionId: ctx.connectionId, tellsWhy: ctx.managesPeople });
      // …and each person its text mentions is somebody who signs in here.
      await assertMentions(meta, ctx.view.model.tables.find((candidate) => candidate.id === tableId), values, before);
    };

    /**
     * The same test, in the UPDATE or the DELETE itself: a row handed to
     * somebody else between `startRow` and the statement is not written by
     * the one who gave it up. With it a write that matches no row stops
     * quietly, and the route answers what `startRow` would have: not there.
     */
    const withinReach = (ctx: DataContext, action: 'update' | 'delete'): { refine: never; skipIfNone: true } | Record<string, never> => {
      const refine = rowRefinement(ctx.rows, ctx.db, ctx.table, action);
      return refine === undefined ? {} : { refine: refine as never, skipIfNone: true };
    };
    /**
     * The row a write was to change is not there any more, or no longer the limited caller's: the answer of a row that is
     * not there. The count alone does not say it: a trigger may keep a row (or mark it) and have the database count none.
     */
    const stillThere = (ctx: DataContext, { count, after }: { count: number; after?: Row | null | undefined }, pk: Row): void => {
      if (count === 0 && (ctx.rows !== null || (after ?? null) === null)) throw new NotFoundError('Record not found.', { pk });
    };

    async function contextFor(request: FastifyRequest, action: TableAction, otherTable?: string, otherConnection?: string): Promise<DataContext> {
      /*
       * 401 without a principal, BEFORE any lookup. The resolution below
       * answers differently for a missing connection, an un-introspected one,
       * an unknown table and a real one, so a signed-out caller holding a
       * connection id could list its table names; and `request.can` is merely
       * false for them, so a real table answered 403 and wrote a
       * `permission.denied` audit row with no actor. `widget-data` and the
       * undo route below have always opened this way.
       */
      await app.rbac.resolve(request);
      const { connectionId: ownConnection, table: named } = request.params as {
        connectionId: string;
        table: string;
      };
      // Named by a door whose own address has neither (`unsaved.ts`).
      const connectionId = otherConnection ?? ownConnection;
      // A route that reads a second table (a parent's removed children) asks for it by name, judged as the first.
      const tableParam = otherTable ?? named;
      const connection = await manager.mustFind(connectionId);
      const view = await viewFor(connectionId);
      // Identifier resolution FIRST, then RBAC on the resolved name.
      const table = view.table(tableParam);
      const permission = `table:${connectionId}:${table.id}:${action}`;
      // A special table takes three of these routes, asked in one way: refused here for every other (`special/wall.ts`).
      assertSpecialRoute(request, table);
      if (!(await request.can(permission))) {
        await app.rbac.audit(request, {
          category: 'rbac',
          action: 'permission.denied',
          connectionId,
          changes: { after: { permission, method: request.method, url: scrubUrlForLog(request.url) } },
        });
        throw new ForbiddenError('You do not have access to this table.', 'TABLE_FORBIDDEN', {
          permission,
        });
      }
      let rights: TablePrivileges | null = null;
      if (action !== 'read') {
        if (connection.readOnly) {
          throw new ForbiddenError(
            'This connection is read-only — Adminium never writes to it.',
            'READ_ONLY_MODE',
            { connectionId },
          );
        }
        if (table.readOnly) {
          throw new ForbiddenError(
            'This table has no primary key (or is a view) and is read-only.',
            'READ_ONLY_MODE',
            { table: table.id },
          );
        }
        const map = await manager.tablePrivileges(connection);
        if (writeRefused(map, table.id, action)) throw privilegeRefusal(table);
        rights = privilegesOf(map, table.id);
      }
      // The row is already in hand from `mustFind` above — passing it spares
      // this path a second primary-key read on every CRUD request.
      const { db, dialect } = await manager.data(connection);
      // The tables this caller's reads are limited on, and what they may still write there.
      const permissions = await app.rbac.resolve(request);
      // …and a code no desk hands out (`code.hiddenFromStaff`), which no staff read shows, Super Admin's included (`readViewOf`).
      const readView = readViewOf(view, permissions);
      const readTable = readView === view ? table : readView.table(table.id);
      const hidden = [...readTable.columns.values()].filter((column) => column.unreadable === true).map((column) => column.name);
      const writable = hidden.length === 0 ? null : updateLimitOf(permissions, connectionId, table.id);
      const creatable = hidden.length === 0 ? null : createLimitOf(permissions, connectionId, table.id);
      const ctx: DataContext = {
        connectionId,
        view,
        table,
        db,
        dialect,
        // This table's personal columns; a lookup asks of the table it reaches.
        unmasked: await canReadPii(request, connectionId, table.id),
        target: { connectionId, view, table, db, dialect, rights },
        readView,
        readTable,
        rows: await rowLimitContextOf(meta, permissions, connectionId, view.model),
        writer: {
          reads: (tableId) => permissionSetAllows(permissions, `table:${connectionId}:${tableId}:read`),
          userId: request.apiKeyPrincipal === null || request.apiKeyPrincipal === undefined ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null) : null,
          today: () => venueDayOf(meta, connectionId),
        },
        managesPeople: async () => permissionSetAllows(permissions, PERMISSIONS.usersManage),
        hiddenWritable: new Set(hidden.filter((column) => writable?.writable.includes(column) === true || creatable?.writable.includes(column) === true)),
        hiddenCreatable: (tableId, column) => createLimitOf(permissions, connectionId, tableId)?.writable.includes(column) === true,
      };
      // A refusal of this request is told as the caller reads the table (see the error hook below).
      readersOf.set(request, ctx);
      if (ctx.rows !== null) limitedOf.set(request, ctx);
      return ctx;
    }

    /**
     * What this caller's update on one table may write, or null for anything
     * (rbac/update-limits.ts). Asked with what the caller SENT, before a rule
     * or a hook adds to it: a stamp a status change sets is not theirs.
     */
    /**
     * The values carrying the plain columns the writer saw (`seen`) as
     * conditions of the change. A column the caller may not read is no
     * condition (it would be a way to guess it); one that already moved is
     * refused here, before anything runs.
     */
    function withSeenValues(ctx: DataContext, values: Row, before: Row, seen: Record<string, unknown> | undefined): Row {
      if (seen === undefined) return values;
      const expect: Row = {};
      for (const [name, value] of Object.entries(seen)) {
        const column = ctx.view.column(ctx.table, name);
        ctx.readView.readableColumn(ctx.readTable, name, ctx.unmasked);
        // (A day as the database spells one: a longer text of it is no value of its column on every engine.)
        const normalized = value === null ? null : column.logicalType === 'date' ? (dayText(value) ?? value) : normalizeWriteValue(column, value);
        if (!sameInColumn(column, normalized, before[name])) {
          throw new ConflictError('The row changed while you were changing it; look again.', 'ROW_CHANGED', { column: name, expected: value, retry: true });
        }
        expect[name] = normalized;
      }
      return attachSeen(values, expect);
    }

    /** A row as a staff reader gets it: masked for them, a SQLite source's times as instants. */
    function staffRow(dialect: Dialect, row: Row, table: ResolvedTable, unmasked: boolean): Row {
      return staffInstants(maskRow(row, table, unmasked), table, dialect);
    }

    async function updateLimitFor(request: FastifyRequest, connectionId: string, tableId: string): Promise<UpdateLimit | null> {
      return updateLimitOf(await app.rbac.resolve(request), connectionId, tableId);
    }

    /**
     * Refuse a NEW row the caller's create on its table may not make
     * (`creatable`, rbac/update-limits.ts): judged on what was sent, the state
     * column at its first state and empty values being no choice of theirs —
     * and, on the whole row, on a limited column left out, which would take
     * its default. `also`: what the row is given beside `values`. A quote
     * (`dry`) keeps nothing, and a form asks its price before every choice is
     * made: what is left out is asked for by the save alone.
     */
    async function assertCreatable(request: FastifyRequest, connectionId: string, table: ResolvedTable, values: Row, also: readonly string[] = [], mode: 'save' | 'dry' = 'save'): Promise<void> {
      const limit = createLimitOf(await app.rbac.resolve(request), connectionId, table.id);
      if (limit === null) return;
      const states = table.table?.states;
      assertWithinCreateLimit(limit, table.id, values, states === undefined ? undefined : { column: states.column, state: states.initial });
      if (mode === 'save') assertNoneLeftOut(limit, table, (column) => gives(values)(column) || also.includes(column));
    }

    /**
     * Refuse a write whose file columns do not hold what they are configured
     * to hold — a `multiple` column handed a non-array, or a list past the
     * column's `maxCount`.
     *
     * PRE-COMMIT, and it is the only file check that can be: the reconcile
     * hook runs after the row is written and is forbidden from throwing, so a
     * cap enforced there would be reported after being exceeded.
     *
     * No-op when the table has no `multiple` file column, which is every table
     * that predates 38 — so nothing existing pays for this beyond one cached
     * block lookup.
     */
    async function assertFileColumns(ctx: DataContext, values: Row): Promise<void> {
      if (deps.files === undefined) return;
      const problem = await deps.files.validateWrite({
        connectionId: ctx.connectionId,
        table: ctx.table.id,
        values,
        ruled: new Set(ruledBlocksOf(ctx.table.columns.values()).keys()),
      });
      if (problem === null) return;
      if (problem.reason === 'too-many') {
        throw new ValidationFailedError(
          `${problem.column} accepts at most ${String(problem.maxCount)} file(s); this record would have ${String(problem.count)}.`,
          { column: problem.column, maxCount: problem.maxCount, count: problem.count },
        );
      }
      throw new ValidationFailedError(
        `${problem.column} stores a list of files, so its value must be a JSON array.`,
        { column: problem.column },
      );
    }

    /** Whether a column carries `column.venueLocal`: its times are judged by the write service. */
    function isVenueLocal(table: ResolvedTable, column: string): boolean {
      return table.table?.columns.some((c) => c.name === column && c.venueLocal === true) === true;
    }

    /** Allowlist incoming row keys against the snapshot (422 otherwise). */
    function allowlistValues(ctx: DataContext, values: Row): Row {
      const entries = Object.entries(values);
      if (entries.length === 0) {
        throw new ValidationFailedError('`values` must contain at least one column.', {});
      }
      const out: Row = {};
      for (const [key, value] of entries) {
        // A column this caller's read does not show is not theirs to write either, unless their update or their create names it.
        if (ctx.readTable.columns.get(key)?.unreadable === true && !ctx.hiddenWritable.has(key)) ctx.readView.column(ctx.readTable, key);
        const column = ctx.view.column(ctx.table, key); // 422 unknown/secret
        // Zoned instants aimed at naive timestamp columns re-encode to the
        // server-local wall clock — see crud/write-values.ts for the drift
        // this prevents. (Undo binds driver Date objects and is unaffected.)
        // A venue-local column is left to the write service, which reads a
        // zone-less wall time on the venue's clock FIRST: re-encoding a zoned
        // instant here would hand it a server wall time to misread as the
        // venue's, moving the booking by the difference between the zones.
        out[column.name] = isVenueLocal(ctx.table, column.name) ? value : normalizeWriteValue(column, value);
      }
      return out;
    }

    function pkFromLoose(table: ResolvedTable, id: unknown): Row {
      if (table.primaryKey.length === 1) {
        const name = table.primaryKey[0] as string;
        return { [name]: id };
      }
      if (typeof id === 'object' && id !== null && !Array.isArray(id)) {
        const pk: Row = {};
        for (const name of table.primaryKey) {
          const value = (id as Row)[name];
          if (value === undefined) {
            throw new ValidationFailedError(`Bulk id missing PK component ${JSON.stringify(name)}.`, {});
          }
          pk[name] = value;
        }
        return pk;
      }
      throw new ValidationFailedError('Composite-PK bulk ids must be objects.', { expected: table.primaryKey });
    }

    function recordRef(ctx: DataContext, pk: Row): RecordRef {
      return { connectionId: ctx.connectionId, table: ctx.table.id, pk, label: pkLabel(ctx.table, pk) };
    }

    /**
     * Every single-row write ends here, and here is now a thin call into
     * `crud/after-record-write.ts` — the body moved out so the bulk route,
     * the public surface and the automation runner reach the same downstream.
     * What stays is the origin: a write made through this route is
     * `dashboard`, which is the origin whose rules wait out the undo window.
     */
    async function afterMutation(
      request: FastifyRequest,
      ctx: DataContext,
      action: RecordWriteAction,
      entity: RecordRef,
      before: Row | null,
      after: Row | null,
      /** A removal's reason, for a table that asks for one (`table.removal`). */
      reason?: string | null,
    ): Promise<void> {
      await afterRecordWrite(app, {
        request,
        connectionId: ctx.connectionId,
        table: ctx.table,
        action,
        entity,
        before,
        after,
        origin: 'dashboard',
        files: deps.files,
        ...(reason === undefined ? {} : { reason }),
      });
      if (after !== null && action !== 'delete') await tellMentionsOf(request, ctx, ctx.table, before, after);
    }

    /**
     * The child rows a parent's save took off (a member taken off the deal's
     * form) of a table that keeps its removed rows: kept under the rows they
     * linked to, with no reason (`crud/removals.ts`). Such a row announces no
     * event of its own, so it is kept here.
     */
    async function keepChildRemovals(request: FastifyRequest, ctx: DataContext, events: readonly ChildEvent[]): Promise<void> {
      const by = actorOfRequest(request);
      for (const event of events) {
        // Its status links end, and those a row of the same key left behind.
        if (event.action !== 'update' && app.hasDecorator('statusLinks')) await app.statusLinks.endForKey(ctx.connectionId, event.table.id, rowKeyOf(event.table, event.pk as Row));
        if (event.action !== 'delete') continue;
        if (!keepsRemoved(event.table)) continue;
        await keepRemoved(meta, { connectionId: ctx.connectionId, table: event.table, rows: [{ pk: event.pk, before: event.row }], reason: null, actor: by, view: ctx.view }, (error) => request.log.warn({ err: error }, 'removals: a removed child row could not be kept'));
      }
    }

    /** The people a saved row newly mentions are told, once it is saved; a notice that fails is not the save's failure. */
    async function tellMentionsOf(request: FastifyRequest, ctx: DataContext, table: ResolvedTable, before: Row | null, after: Row): Promise<void> {
      const writer = request.user;
      if (writer === undefined || writer === null || mentionColumns(table.table).length === 0) return;
      try {
        await tellMentioned(
          { meta, manager, hub: deps.hub },
          { connectionId: ctx.connectionId, view: ctx.view, table, before, after, writer: { id: writer.id, name: writer.name }, origin: await linkOrigin(meta, request) },
        );
      } catch (error) {
        request.log.warn({ err: error }, 'mentions: telling the people named failed');
      }
    }

    /**
     * The same for rows saved under another record's form (a comment written
     * as a line of its deal). A NEW line tells everybody it names. A line
     * that was changed tells nobody: what it held before is not in hand here,
     * and telling everybody again on every edit would be worse than silence.
     */
    async function tellChildMentions(request: FastifyRequest, ctx: DataContext, events: readonly ChildEvent[]): Promise<void> {
      for (const event of events) if (event.action === 'create' && event.row !== null) await tellMentionsOf(request, ctx, event.table, null, event.row);
    }

    /**
     * The rows a save made under its record, told as rows made on their own
     * are: a joiner's employment made on HR's one-save form starts the joining
     * checklist, an answer's lines the rows they are owed, a payment entered
     * with its invoice the receipt. A dashboard write's, so their rules wait
     * out the undo window with it and an undo drops them. A changed or removed
     * line is the parent's change: only a row it answers for hears of it.
     */
    async function tellChildRows(request: FastifyRequest, ctx: DataContext, events: readonly ChildEvent[]): Promise<void> {
      for (const event of events) {
        if (event.row === null) continue;
        if (event.action === 'create') await tellRowBelow(app, { connectionId: ctx.connectionId, table: event.table, row: event.row, origin: 'dashboard', request });
        else await tellAnswers({ connectionId: ctx.connectionId, table: event.table, action: event.action, pk: event.pk, before: event.action === 'delete' ? event.row : null, after: event.action === 'delete' ? null : event.row });
      }
    }

    /**
     * A row that moved with no event of its own, told to nothing but the row
     * it answers for (`answers/`): no rule fires and no message is written.
     * A line changed or removed under its record, and all an undo puts back.
     */
    async function tellAnswers(moved: { connectionId: string; table: ResolvedTable; action: 'create' | 'update' | 'delete'; pk: Row; before: Row | null; after: Row | null }): Promise<void> {
      if (!app.hasDecorator('answers') || !moved.table.columns.has('receipt_id')) return;
      const { connectionId, table, action, pk, before, after } = moved;
      await app.answers.onRecordEvent({ connectionId, table, action, entity: { connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before, after, origin: 'dashboard' });
    }

    /**
     * A relation named by a write: resolved, authorized, and asked whether its
     * table has hooks.
     *
     * Everything that can be decided BEFORE the transaction is decided here —
     * which table and columns, whether this caller may add, whether they may
     * remove, and whether a before hook is waiting on the link table. The DIFF
     * is taken inside the transaction, against the set that is really there;
     * a removal this caller was never allowed to make is refused rather than
     * quietly skipped, which is why both answers ride along.
     */
    interface RequestedLink {
      link: ResolvedLink;
      /** The target keys the request wants this record linked to. */
      wanted: string[];
      canAdd: boolean;
      canRemove: boolean;
      /** The link table has a before hook, so its rows cannot be written blind. */
      hooked: boolean;
    }

    /** A child row a parent's write changed, announced once the transaction commits. */
    interface ChildEvent {
      table: ResolvedTable;
      action: 'create' | 'update' | 'delete';
      pk: Row;
      row: Row | null;
    }

    /** The link table as a write target — same connection, same transaction. */
    function linkTargetOf(ctx: DataContext, link: ResolvedLink, db: Kysely<SourceDatabase>): WriteTarget {
      return {
        connectionId: ctx.connectionId,
        view: ctx.view,
        table: link.linkTable,
        db,
        dialect: ctx.dialect,
      };
    }

    async function requestedLinks(
      request: FastifyRequest,
      ctx: DataContext,
      context: WriteContext,
      raw: Record<string, (string | number)[]> | undefined,
    ): Promise<RequestedLink[]> {
      if (raw === undefined) return [];
      const out: RequestedLink[] = [];
      for (const [relationId, keys] of Object.entries(raw)) {
        const resolution = resolveLink(ctx.view, ctx.table, relationId);
        if (!resolution.ok) {
          // The reason IS the message: a relation that cannot be written is
          // something an operator can act on, and `fields` puts it under the
          // relation rather than under an innocent column.
          throw new ValidationFailedError(resolution.refusal.reason, {
            fields: { [relationId]: { code: 'not-allowed' } },
            relation: relationId,
          });
        }
        const { link } = resolution;
        out.push({
          link,
          wanted: keys.map((key) => String(key)),
          canAdd: await request.can(`table:${ctx.connectionId}:${link.linkTable.id}:create`),
          canRemove: await request.can(`table:${ctx.connectionId}:${link.linkTable.id}:delete`),
          hooked: await writes.wants('before', 'create', linkTargetOf(ctx, link, ctx.db), context),
        });
      }
      return out;
    }

    /**
     * A child relation named by a write: resolved, authorized, and asked
     * whether its table has hooks.
     *
     * Everything decidable BEFORE the transaction is decided here. The grants
     * are the CHILD table's, not the parent's: a line-items field writes real
     * rows into a real table, and trusting the parent's `create` would write
     * them for a caller who was never given that table.
     */
    interface RequestedChildren {
      child: ResolvedChild;
      rows: RequestedChildRow[];
      canCreate: boolean;
      canUpdate: boolean;
      canDelete: boolean;
      /** What the caller's update on the CHILD table may write (rbac/update-limits.ts). */
      updateLimit: UpdateLimit | null;
      /** The child table has a before hook, so its rows cannot be written blind. */
      hooked: boolean;
      /**
       * Rows a hand-over carries (`carries`): not sent by anybody, but the
       * rows of this child whose `column` names the old person `from`, and
       * that meet `where`, read inside the write, each given `to`.
       */
      carry?: {
        column: string;
        from: unknown;
        to: unknown;
        where: readonly NonNullable<CarryRule['where']>[number][];
        /**
         * The carried rows the writer's update reaches, judged before the write
         * moves the record (a reach `via` the record would judge them by the NEW
         * owner inside it), by key. Null: the writer is held to no row limit.
         */
        reached: ReadonlySet<string> | null;
      };
    }

    function childTargetOf(
      ctx: DataContext,
      child: ResolvedChild,
      db: Kysely<SourceDatabase>,
    ): WriteTarget {
      return {
        connectionId: ctx.connectionId,
        view: ctx.view,
        table: child.child,
        db,
        dialect: ctx.dialect,
      };
    }

    /**
     * A save's lists of child rows by the relation each is of: a list named
     * by an app's short table name (`quote_lines`) is the one relation from
     * that table to this one (`childRelationByName`), and so are the lists
     * below its rows, against its own table. Done first, so every check after
     * — the grants, `writable`, the reach, `linkable`, the tree's own rules —
     * is the relation's, whatever name it came by. Two names for one list are
     * refused.
     */
    async function childrenByRelation<T extends { children?: Record<string, unknown[]> | undefined }>(ctx: DataContext, raw: Record<string, T[]> | undefined): Promise<Record<string, T[]> | undefined> {
      if (raw === undefined) return raw;
      let records: Awaited<ReturnType<ReturnType<typeof appTablesRepo>['forConnection']>> | null = null;
      const recordsOf = async () => (records ??= await appTablesRepo(deps.meta).forConnection(ctx.connectionId));
      const known = (name: string) => ctx.view.model.relations.some((relation) => relation.id === name);
      const translate = async <R>(parent: ResolvedTable, lists: Record<string, R[]>): Promise<Record<string, R[]>> => {
        if (Object.keys(lists).every(known)) return lists;
        const out: Record<string, R[]> = {};
        for (const [name, rows] of Object.entries(lists)) {
          const relationId = known(name) ? name : childRelationByName(ctx.view, parent, name, await recordsOf());
          if (Object.prototype.hasOwnProperty.call(out, relationId)) {
            throw new ValidationFailedError('One list of rows is named twice.', { fields: { [name]: { code: 'not-allowed' } }, relation: relationId });
          }
          out[relationId] = rows;
        }
        return out;
      };
      const top = await translate(ctx.table, raw);
      const out: Record<string, T[]> = {};
      for (const [relationId, rows] of Object.entries(top)) {
        const resolution = resolveChild(ctx.view, ctx.table, relationId);
        const below = resolution.ok ? resolution.child.child : null;
        out[relationId] =
          below === null || !rows.some((row) => row.children !== undefined)
            ? rows
            : await Promise.all(rows.map(async (row) => (row.children === undefined ? row : { ...row, children: await translate(below, row.children) })));
      }
      return out;
    }

    async function requestedChildren(
      request: FastifyRequest,
      ctx: DataContext,
      context: WriteContext,
      raw: Record<string, { key?: Row | undefined; values: Row }[]> | undefined,
      /** Under a NEW record: every row sent is a new row, whatever key it carries (a tree writes them all). */
      fresh = false,
      /** What that new record itself was sent: a row under it may be its owner's. */
      parentValues?: Row,
      mode: 'save' | 'dry' = 'save',
    ): Promise<RequestedChildren[]> {
      if (raw === undefined) return [];
      const out: RequestedChildren[] = [];
      for (const [relationId, rows] of Object.entries(raw)) {
        const resolution = resolveChild(ctx.view, ctx.table, relationId);
        if (!resolution.ok) {
          throw new ValidationFailedError(resolution.refusal.reason, {
            fields: { [relationId]: { code: 'not-allowed' } },
            relation: relationId,
          });
        }
        const { child } = resolution;
        const id = child.child.id;
        // A row the form adds (no key) is a create of the child table, held to that create's limit.
        for (const row of rows) if (row.key === undefined || fresh) await assertCreatable(request, ctx.connectionId, child.child, row.values, [], mode);
        // …and names only rows and people its writer may: its link to this parent is the parent's own, never sent.
        // Whose the parent is, is asked where the link is known: here for a parent this save makes, and with the link below for one already there.
        for (const row of rows) if (row.key === undefined || fresh) await judgeWrite(ctx, id, allowlistChild(ctx, child, row.values), null, fresh ? { parentValues: parentValues ?? {} } : { parentLater: true });
        out.push({
          child,
          rows: rows.map((row) => ({
            ...(row.key === undefined ? {} : { key: row.key }),
            values: allowlistChild(ctx, child, row.values),
          })),
          canCreate: await request.can(`table:${ctx.connectionId}:${id}:create`),
          canUpdate: await request.can(`table:${ctx.connectionId}:${id}:update`),
          canDelete: await request.can(`table:${ctx.connectionId}:${id}:delete`),
          updateLimit: await updateLimitFor(request, ctx.connectionId, id),
          hooked: await writes.wants('before', 'create', childTargetOf(ctx, child, ctx.db), context),
        });
      }
      return out;
    }

    /**
     * THE ROWS A HAND-OVER CARRIES. A record's hand-over button may carry the
     * old person's child rows along (`carries`): a deal's booked visits and
     * its owner's open follow-ups go to the new owner, while a visit already
     * made, and a colleague's rows, stay as they are. For each carry whose
     * person this change hands over (the record's `from` column moves from
     * one person to another), the child rows are found inside the write
     * (`applyChildren`) and each is changed as its own update: its rules and
     * hooks, the listing rule, its audit row, its live frame and the rules
     * that watch it. The writer's update must reach each one; the column it
     * moves is the button's to write, as the columns it sets are. None when
     * no row is carried, so the change takes its plain path.
     */
    async function carriedChildren(request: FastifyRequest, ctx: DataContext, context: WriteContext, carries: readonly CarryRule[], values: Row, before: Row): Promise<RequestedChildren[]> {
      const out: RequestedChildren[] = [];
      for (const carry of carries) {
        if (carry.from === undefined || !Object.hasOwn(values, carry.from)) continue;
        const [was, now] = [before[carry.from], values[carry.from]];
        // Handed to nobody, from nobody, or to whom it already was: nothing goes anywhere.
        if (was === null || was === undefined || was === '' || now === null || now === undefined || now === '' || String(was) === String(now)) continue;
        const relation = ctx.view.model.relations.find((r) => r.through === null && r.from.tableId === carry.table && r.from.columns.length === 1 && r.from.columns[0] === carry.via && r.to.tableId === ctx.table.id && r.to.columns.length === 1);
        const resolution = relation === undefined ? null : resolveChild(ctx.view, ctx.table, relation.id);
        if (resolution === null || !resolution.ok) {
          throw new ValidationFailedError('This hand-over carries rows of a table that is not one of this record\'s child tables.', { fields: { [carry.via]: { code: 'not-allowed' } }, relation: carry.table });
        }
        const { child } = resolution;
        const found = { column: carry.column, from: was, to: now, where: carry.where ?? [] };
        const rows = await carriedRows(ctx.db, child, before[child.parentKeyColumn], { ...found, reached: null });
        // Nothing to carry today: the change keeps its plain path. The rows are found again inside the write.
        if (rows.length === 0) continue;
        // Which of them the writer's update reaches, by the record as it stands now: inside the write the record already has its new owner.
        const reached = ctx.rows === null ? null : new Set<string>();
        if (ctx.rows !== null && reached !== null) {
          for (const row of rows) {
            const key = Object.fromEntries(child.child.primaryKey.map((name) => [name, row[name]]));
            if ((await fetchVisible(ctx.rows, ctx.db, child.child, key, 'update')) !== undefined) reached.add(carriedKey(child, row));
          }
        }
        const carried = { ...found, reached };
        out.push({
          child,
          rows: [],
          canCreate: false,
          canUpdate: await request.can(`table:${ctx.connectionId}:${child.child.id}:update`),
          canDelete: false,
          updateLimit: await updateLimitFor(request, ctx.connectionId, child.child.id),
          hooked: await writes.wants('before', 'update', childTargetOf(ctx, child, ctx.db), context),
          carry: carried,
        });
      }
      return out;
    }

    /** A carried row's key, as {@link RequestedChildren.carry}'s `reached` keeps it. */
    function carriedKey(child: ResolvedChild, row: Row): string {
      return JSON.stringify(child.child.primaryKey.map((name) => String(row[name])));
    }

    /** The child rows of one parent a carry moves: its column names the old person, and every `where` holds. Read whole: a row the writer cannot reach refuses the hand-over. */
    async function carriedRows(db: Kysely<SourceDatabase>, child: ResolvedChild, parentKey: unknown, carry: NonNullable<RequestedChildren['carry']>): Promise<Row[]> {
      if (parentKey === null || parentKey === undefined) return [];
      const rows = (await db
        .selectFrom(child.child.id)
        .selectAll()
        .where((eb) => eb(db.dynamic.ref(child.foreignColumn), '=', parentKey))
        .where((eb) => eb(db.dynamic.ref(carry.column), '=', carry.from as never))
        .limit(MAX_CHILD_ROWS + 1)
        .execute()) as Row[];
      if (rows.length > MAX_CHILD_ROWS) throw new ValidationFailedError(`This hand-over would carry more than ${String(MAX_CHILD_ROWS)} rows of ${child.child.name}.`, { code: 'too-many', relation: child.relationId });
      return rows.filter((row) => carry.where.every((condition) => holds(condition, row)));
    }

    /**
     * A child row's values, allowlisted against the CHILD's own columns.
     *
     * The foreign key is stripped rather than refused: the parent decides it,
     * and a request naming it is describing a row that belongs to a different
     * parent — which a field on this one has no business writing.
     */
    function allowlistChild(ctx: DataContext, child: ResolvedChild, values: Row): Row {
      const out: Row = {};
      // A child table as this caller reads it: a column it does not show is not written through a form either.
      const shown = ctx.readView === ctx.view ? null : ctx.readView.linkTable(child.child.id);
      for (const [key, value] of Object.entries(values)) {
        if (key === child.foreignColumn) continue;
        if (shown?.columns.get(key)?.unreadable === true && ctx.hiddenCreatable?.(child.child.id, key) !== true) ctx.readView.column(shown, key);
        const column = ctx.view.column(child.child, key);
        out[column.name] = isVenueLocal(child.child, column.name) ? value : normalizeWriteValue(column, value);
      }
      return out;
    }

    /** The child rows one parent has right now. */
    async function currentChildren(
      db: Kysely<SourceDatabase>,
      child: ResolvedChild,
      parentKey: unknown,
      /**
       * Whose question it is: a person who reads the child table only in
       * part gets the rows they reach. A row out of their reach is then not
       * shown, and — a form sends back the rows it was shown — not taken for
       * one the form removed.
       */
      rows: RowLimitContext | null = null,
    ): Promise<Row[]> {
      const test = rowTestOf(rows, child.child.id, 'read');
      let query = db
        .selectFrom(child.child.id)
        .selectAll()
        .where((eb) => eb(db.dynamic.ref(child.foreignColumn), '=', parentKey));
      if (test !== null) query = query.where(test(db, child.child.name));
      return (await query.limit(MAX_CHILD_ROWS).execute()) as Row[];
    }

    /**
     * A record's rows as they are before its save waits for anybody, read once: one that another save moves or takes away
     * meanwhile is then found gone when its turn comes, never taken for a new one, and one added meanwhile is not taken
     * for one the form removed; also by a save that begins again. (A hand-over's rows are those the record has by then.)
     */
    const linesSeen = async (ctx: DataContext, children: readonly RequestedChildren[], record: Row): Promise<(Row[] | undefined)[]> => {
      const seen: (Row[] | undefined)[] = [];
      for (const { child, carry } of children) seen.push(carry === undefined ? await currentChildren(ctx.db, child, record[child.parentKeyColumn], ctx.rows) : undefined);
      return seen;
    };

    /** Whether a child table's rows add to a total of some other row than the record they are saved with. */
    const feedsOthers = (ctx: DataContext, child: ResolvedChild): boolean =>
      (tableRulesFor({ view: ctx.view, table: child.child })?.rollupsInto ?? []).some((rollup) => rollup.parent !== ctx.table.id);

    /** The child rows a save writes, for the rows they feed to be held in their place (`RowsBelow`): those there now, and those sent. */
    const belowOf = (ctx: DataContext, children: readonly RequestedChildren[], record: Row | null, seen?: readonly (Row[] | undefined)[]): RowsBelow[] =>
      children.map((requested, i) => ({
        target: childTargetOf(ctx, requested.child, ctx.db),
        rows: async (db) => {
          const { child, carry } = requested;
          const parentKey = record?.[child.parentKeyColumn];
          const there = record === null ? [] : (seen?.[i] ?? (carry === undefined ? await currentChildren(db, child, parentKey, ctx.rows) : await carriedRows(db, child, parentKey, carry)));
          const own = record === null ? {} : { [child.foreignColumn]: parentKey };
          return [...there.map((stored) => ({ stored })), ...(carry === undefined ? requested.rows.map((row) => ({ values: { ...own, ...row.values } })) : there.map(() => ({ values: { ...own, [carry.column]: carry.to } })))];
        },
      }));

    /**
     * Bring one parent's child rows in line with the request, inside the
     * caller's transaction. Returns what changed, for the undo entry.
     *
     * Every row goes through the write service — fills, rules, hooks — because
     * a child row is a record and the rules on its columns are the table's, not
     * this field's. `prepared` are the rows a hooked table already ran through
     * it OUTSIDE the transaction, for the same reason links do it: a hook
     * writing through its own connection would wait for this very transaction
     * on SQLite.
     */
    async function applyChildren(
      ctx: DataContext,
      db: Kysely<SourceDatabase>,
      requested: RequestedChildren,
      parentKey: unknown,
      context: WriteContext,
      options: {
        existing?: Row[] | undefined;
        /** Each child row this write changed, to announce once it commits. */
        events?: ChildEvent[] | undefined;
        /** Written under their pools' locks by a caller that judges them there. */
        judged?: boolean | undefined;
        /** The rows the child rows' moves moved too, to announce once it commits. */
        effects?: EffectWritten[] | undefined;
        /** Rows of a quote: no number claimed, nothing held they do not write. */
        quote?: boolean | undefined;
        /** The rows a hand-over carried, as changes of their own, to announce once it commits. */
        carried?: EffectWritten[] | undefined;
      } = {},
    ): Promise<UndoChildren> {
      const limits = options.judged === true ? ({ capacity: 'judged', ...(options.quote === true ? { quote: true } : {}) } as const) : options.quote === true ? { quote: true } : undefined;
      const { child } = requested;
      const target = childTargetOf(ctx, child, db);
      const keyOf = (row: Row) => Object.fromEntries(child.child.primaryKey.map((name) => [name, row[name]]));
      // What the children moved: a parent's total over them is settled inside
      // the same transaction, as a child written on its own would be.
      const settled: { action: 'create' | 'update' | 'delete'; record: Row; before: Row | null }[] = [];
      const carry = requested.carry;
      // A hand-over's carried rows: those the carry names, read now, inside the write; each given the new person.
      const existing = options.existing ?? (carry !== undefined ? await carriedRows(db, child, parentKey, carry) : await currentChildren(db, child, parentKey, ctx.rows));
      const sent = carry === undefined ? requested.rows : existing.map((row) => ({ key: keyOf(row), values: { [carry.column]: carry.to } }));
      const diff: ChildDiff = diffChildRows(child.child.primaryKey, existing, sent);
      /** A child row the caller reads may still be one their update, or their delete, does not reach. */
      const within = async (row: Row, action: 'update' | 'delete'): Promise<boolean> => ctx.rows === null || (await fetchVisible(ctx.rows, db, child.child, keyOf(row), action)) !== undefined;

      const refuse = (action: string): never => {
        throw new ForbiddenError(
          `You do not have permission to ${action} rows of ${child.child.name}.`,
          'TABLE_FORBIDDEN',
          { permission: `table:${ctx.connectionId}:${child.child.id}:${action}` },
        );
      };
      if (diff.added.length > 0 && !requested.canCreate) refuse('create');
      if (diff.changed.length > 0 && !requested.canUpdate) refuse('update');
      if (diff.removed.length > 0 && !requested.canDelete) refuse('delete');

      const undo: UndoChildren = {
        relationId: child.relationId,
        added: [],
        removed: [],
        changed: [],
      };

      for (const removed of diff.removed) if (!(await within(removed, 'delete'))) refuse('delete');
      // What the rows feed besides this record, held before the first of them is written.
      const rowOf = (key: Row): Row | undefined => existing.find((row) => child.child.primaryKey.every((name) => String(row[name]) === String(key[name])));
      if (options.quote !== true && feedsOthers(ctx, child)) {
        await writes.holdAbove(
          target,
          [
            ...diff.added.map((values) => ({ values: { ...values, [child.foreignColumn]: parentKey } })),
            ...diff.changed.map((change) => ({ pk: change.key, values: change.values, stored: rowOf(change.key) })),
            ...diff.removed.map((key) => ({ pk: key, stored: rowOf(key) })),
          ],
          context,
        );
      }
      for (const values of diff.added) {
        // With its link to this record: a row that is its parent's owner's is judged by whose this record is.
        await judgeWrite(ctx, child.child.id, { ...values, [child.foreignColumn]: parentKey }, null, undefined, db);
        const row = { ...values, [child.foreignColumn]: parentKey };
        const [prepared] = await writes.beforeEach('create', target, context, [{ values: row }], limits);
        if (prepared === undefined) throw new AppError(500, 'INTERNAL', 'The write could not be prepared.');
        if (prepared.issues !== null) {
          throw new ValidationFailedError('Some values were refused.', {
            fields: prepared.issues,
            relation: child.relationId,
          });
        }
        const written = await (async () => {
          try {
            const made = await insertRow(db, ctx.dialect, child.child, prepared.values);
            await writes.startsNew({ ...target, db }, [prepared.values], [made]);
            return made;
          } catch (error) {
            return mapDbError(error, child.child);
          }
        })();
        undo.added.push(keyOf(written));
        (undo.addedRows ??= []).push(written);
        // The parent outside this record a new child moved (`moveOnCreate`).
        options.effects?.push(...effectsOf(prepared.values));
        settled.push({ action: 'create', record: written, before: null });
        options.events?.push({ table: child.child, action: 'create', pk: keyOf(written), row: written });
      }

      /** A child row as it stands when its turn comes, held, and its values worked out from that; a quote holds nothing. */
      const turnOf = async (action: 'update' | 'delete', key: Row, values: CheckedRow, was: Row | undefined): ReturnType<typeof writes.heldRow> =>
        options.quote === true || was === undefined ? { before: was, values } : stillIts(action, await writes.heldRow({ ...target, db }, { action, pk: key, values, context }), was);

      const goneMeanwhile = (): ConflictError =>
        new ConflictError(`A ${child.child.name} row of this record was moved or removed by someone else meanwhile, so nothing was saved. Load it again.`, 'ROW_CHANGED', { table: child.child.id, relation: child.relationId });
      /** A row that hangs on another record by now is not this one's to change or take away, and one that is gone is not to change: nothing of the form is saved. */
      const stillIts = <T extends { before: Row | undefined }>(action: 'update' | 'delete', turn: T, was: Row): T => {
        const same = turn.before === undefined ? action === 'delete' : sameValue(turn.before[child.foreignColumn], was[child.foreignColumn]);
        if (same) return turn;
        throw goneMeanwhile();
      };

      /** A row handed to somebody else while this save waited for it is no longer the caller's to change or take away: asked again of the row as held. */
      const stillReached = async (action: 'update' | 'delete', row: Row): Promise<void> => {
        if (ctx.rows === null || options.quote === true) return;
        // (Held, MySQL reads what is committed. A role that may only delete holds nothing on PostgreSQL, which reads that anyway.)
        const hold = action === 'update' || ctx.dialect === 'mysql';
        if ((await fetchVisible(ctx.rows, db, child.child, keyOf(row), action, hold)) === undefined) throw goneMeanwhile();
      };

      for (const change of diff.changed) {
        let before = rowOf(change.key);
        // Every existing row a form sends is "changed"; only what moved is judged. A carried row's column is the button's to write.
        if (carry === undefined) assertWithinLimit(requested.updateLimit, child.child.id, change.values, before ?? null);
        // …and a row that does move is one the caller's update reaches, by what it holds now.
        if (changesRow(change.values, before)) assertMovedFrom(requested.updateLimit, child.child.id, before ?? null, change.values);
        // …and by whose it is: theirs to change, and naming nobody and no row they may not (a carried row: anybody the hand-over names).
        if (changesRow(change.values, before)) {
          // A carried row is judged by the reach found before the record moved: one found only now is judged as it stands.
          const reachedBefore = carry !== undefined && before !== undefined && carry.reached !== null && carry.reached.has(carriedKey(child, before));
          if (before !== undefined && !reachedBefore && !(await within(before, 'update'))) refuse('update');
          await judgeWrite(ctx, child.child.id, change.values, before ?? null, carry === undefined ? undefined : { handOver: true }, db);
          // The listing rule, on each row a hand-over carries: the new person can open what the row lists them on.
          if (carry !== undefined) await assertListedCanOpen(meta, db, ctx.view.model, ctx.connectionId, child.child.id, change.values, before ?? null);
        }
        // A carried row of a table that takes a resource for a time (a booked visit) is placed one at a time, under the day's lock the write named.
        const placed = carry !== undefined ? ({ ...(limits ?? {}), booking: 'placed' } as const) : limits;
        const [prepared] = await writes.beforeEach('update', target, context, [
          // The state a row sent back whole already holds is no move.
          { match: change.key, values: withoutRepeatedState(child.child, change.values, before), ...(before === undefined ? {} : { record: before }) },
        ], placed);
        if (prepared === undefined) throw new AppError(500, 'INTERNAL', 'The write could not be prepared.');
        if (prepared.issues !== null) {
          throw new ValidationFailedError('Some values were refused.', {
            fields: prepared.issues,
            relation: child.relationId,
          });
        }
        // …judged by its booking rule as a single change is: the new person's own clash refuses the hand-over, by name.
        const turn = await turnOf('update', change.key, prepared.values, before);
        before = turn.before;
        if (carry === undefined && before !== undefined && changesRow(change.values, before)) {
          assertMovedFrom(requested.updateLimit, child.child.id, before, change.values);
          await stillReached('update', before);
        }
        const picked = carry !== undefined && before !== undefined ? await writes.placeBooked({ target, context, values: turn.values, before }) : {};
        const toWrite = Object.keys(picked).length === 0 ? turn.values : ({ ...turn.values, ...picked } as typeof turn.values);
        try {
          // A code the change renewed is made again if the new one is taken.
          await withRenewRetry(db, ctx.dialect, toWrite, (values) => updateRows(db, ctx.dialect, child.child, values, change.key));
        } catch (error) {
          mapDbError(error, child.child);
        }
        options.effects?.push(...effectsOf(toWrite));
        const after = (await fetchByPk(db, child.child, change.key)) ?? null;
        if (before !== undefined) undo.changed.push({ key: change.key, before, ...(after === null ? {} : { after }) });
        if (after !== null) settled.push({ action: 'update', record: after, before: before ?? null });
        // A carried row is a change of its own (its audit row, its frame, the rules that watch it); a form's row, the form's.
        if (carry !== undefined && before !== undefined && after !== null) options.carried?.push({ table: child.child.id, pk: change.key, before, after });
        else options.events?.push({ table: child.child, action: 'update', pk: change.key, row: after });
      }

      for (const key of diff.removed) {
        let before = rowOf(key);
        // A child row removed is a delete like any other: its before hooks,
        // and the states of the document it belongs to (a sent invoice's
        // lines stay), judged where it is deleted.
        const [prepared] = await writes.beforeEach('delete', target, context, [{ match: key, values: {}, record: before ?? null }], limits);
        if (prepared !== undefined && prepared.issues !== null) {
          throw new ValidationFailedError('Some values were refused.', { fields: prepared.issues, relation: child.relationId });
        }
        if (prepared !== undefined) {
          before = (await turnOf('delete', key, prepared.values, before)).before;
          if (before !== undefined) await stillReached('delete', before);
        }
        try {
          await deleteRows(db, child.child, key, undefined, prepared === undefined ? undefined : { dialect: ctx.dialect, prepared: prepared.values }, await releasedFor(ctx.connectionId, child.child.id));
        } catch (error) {
          mapDbError(error, child.child);
        }
        if (before !== undefined) {
          undo.removed.push(before);
          settled.push({ action: 'delete', record: before, before: null });
        }
        options.events?.push({ table: child.child, action: 'delete', pk: key, row: before ?? null });
      }
      // Inside the form's transaction: a payment row the balance has no room
      // for refuses the whole save.
      for (const action of ['create', 'update', 'delete'] as const) {
        const rows = settled.filter((row) => row.action === action);
        if (rows.length > 0) await writes.settle(action, target, rows, { cap: true, context, quote: options.quote });
      }
      return undo;
    }


    /**
     * A RECORD WITH ITS CHILD ROWS, AND THEIR ROWS (an order, its lines, each
     * line's options): one write through the write service's tree — every
     * row's rules, every limit, the totals settled bottom-up, every row or
     * none — held to what the app declares for its guests' creates of the
     * same rows (`routes/data/tree.ts`). A quote (`dry`) runs the same and
     * keeps nothing. Refusals name the relation and the row.
     */
    async function staffTree(
      request: FastifyRequest,
      ctx: DataContext,
      context: WriteContext,
      values: Row,
      links: RequestedLink[],
      children: RequestedChildren[],
      raw: Record<string, { key?: Row | undefined; values: Row; children?: Record<string, { values: Row }[]> | undefined }[]>,
      mode: 'save' | 'dry',
      /** A save's price check on the record as it leaves it, and the retry key it is found again by. */
      guards: { expect?: ((row: Row, priced?: PriceAnswer) => void) | undefined; retry?: { column: string; hash: string } | undefined } = {},
      /** Of a quote: what looks at the record before it is rolled back. */
      look?: UnsavedRow['look'],
    ): Promise<{ outcome: TreeOutcome; links: { relationId: string; before: string[]; after: string[] }[]; children: UndoChildren[]; events: ChildEvent[] }> {
      const relations = new Map<string, ResolvedChild>();
      // What the app declares for its guests' creates of these rows: the lists below each row, and what they are held to.
      const rules = await staffTreeRules(deps.meta, ctx.connectionId, ctx.view, ctx.table, (name, parentTable) => {
        let relation = relations.get(name);
        if (relation === undefined) {
          const resolution = resolveChild(ctx.view, parentTable, name);
          if (!resolution.ok) return null;
          relation = resolution.child;
          relations.set(name, relation);
        }
        return { table: relation.child, via: relation.foreignColumn };
      });
      const forbidden = (child: ResolvedChild): never => {
        throw new ForbiddenError(`You do not have permission to create rows of ${child.child.name}.`, 'TABLE_FORBIDDEN', {
          permission: `table:${ctx.connectionId}:${child.child.id}:create`,
        });
      };
      const level1: TreeNode[] = [];
      for (const requested of children) {
        const { child } = requested;
        if (requested.rows.length > 0 && !requested.canCreate) forbidden(child);
        relations.set(child.relationId, child);
        for (const [index, row] of requested.rows.entries()) {
          const at = [child.relationId, index];
          const below: TreeNode[] = [];
          for (const [relationId, rows] of Object.entries(raw[child.relationId]?.[index]?.children ?? {})) {
            const resolution = resolveChild(ctx.view, child.child, relationId);
            if (!resolution.ok) {
              throw new ValidationFailedError(resolution.refusal.reason, { fields: { [relationId]: { code: 'not-allowed' } }, relation: relationId });
            }
            const grandchild = resolution.child;
            if (rows.length > 0 && !(await request.can(`table:${ctx.connectionId}:${grandchild.child.id}:create`))) forbidden(grandchild);
            relations.set(relationId, grandchild);
            for (const [j, grandRow] of rows.entries()) {
              // A row two levels down is a new row of its own table: held to that table's create, and to whom and what it may name.
              await assertCreatable(request, ctx.connectionId, grandchild.child, grandRow.values, [], mode);
              await judgeWrite(ctx, grandchild.child.id, allowlistChild(ctx, grandchild, grandRow.values), null, { parentValues: allowlistChild(ctx, child, row.values) });
              below.push({
                name: relationId,
                target: childTargetOf(ctx, grandchild, ctx.db),
                values: allowlistChild(ctx, grandchild, grandRow.values),
                via: { column: grandchild.foreignColumn, parentKey: grandchild.parentKeyColumn },
                at: [...at, relationId, j],
                children: [],
              });
            }
          }
          level1.push({
            name: child.relationId,
            target: childTargetOf(ctx, child, ctx.db),
            values: row.values,
            via: { column: child.foreignColumn, parentKey: child.parentKeyColumn },
            at,
            children: below,
            lists: [...new Set([...Object.keys(raw[child.relationId]?.[index]?.children ?? {}), ...rules.listsOf(child.child, 1)])],
          });
        }
      }
      const root: TreeNode = {
        name: ctx.table.name,
        target: ctx.target,
        values,
        at: [],
        children: level1,
        lists: [...new Set([...children.map((requested) => requested.child.relationId), ...rules.listsOf(ctx.table, 0)])],
      };
      const tableAt = (at: TreePath): ResolvedTable => (at.length === 0 ? ctx.table : (relations.get(String(at[at.length - 2]))?.child ?? ctx.table));
      const written: { relationId: string; before: string[]; after: string[] }[] = [];
      const events: ChildEvent[] = [];
      const outcome = await writes.createTree({
        // The rows below are told once this answered, and what they moved after them.
        tellsMoved: true,
        maxRows: STAFF_TREE_MAX_ROWS,
        root,
        context,
        mode,
        ...(mode === 'save' ? { leaveDoor: true as const } : {}),
        // A row that takes a resource for a time, sent alone with a retry key: placed under its lock, as a create with no key is.
        placeRoot: guards.retry !== undefined,
        look,
        checks: rules.checks,
        siblings: rules.siblings,
        // The record's link rows, in the same transaction (a quote links nothing).
        ...(mode === 'dry' || links.length === 0
          ? {}
          : {
              inside: async (db, made) => {
                for (const requested of links) written.push(await applyLinks(ctx, db, requested, made[requested.link.ownKeyColumn], context, { existing: [] }));
              },
            }),
        // The price the desk showed, against the record as the save leaves it (a save only).
        ...(guards.expect === undefined ? {} : { expect: (db, made, rows, adjusted) => checked(guards.expect!, made, () => pricedAs(request, ctx, adjusted, rows, db)) }),
        // The record an earlier save under the same retry key made: answered again, nothing made.
        ...(guards.retry === undefined
          ? {}
          : {
              replay: async (db) => {
                const { column, hash } = guards.retry!;
                const found = (await db.selectFrom(ctx.table.id).selectAll().where(db.dynamic.ref(column), '=', hash as never).limit(1).executeTakeFirst()) as Row | undefined;
                return found === undefined ? null : { root: found, rows: [{ node: { ...root, children: [] }, record: found }] };
              },
            }),
        announce: async (row) => {
          const of = row.node.target.table;
          const pk = Object.fromEntries(of.primaryKey.map((c) => [c, row.record[c]]));
          if (row.node.at.length === 0) await afterMutation(request, ctx, 'create', recordRef(ctx, pk), null, row.record);
          else events.push({ table: of, action: 'create', pk, row: row.record });
        },
        mapError: (error, at) => {
          // The row a refusal is about: its relation and its place, and the row it hangs from.
          const where =
            at.length >= 2
              ? { relation: String(at[at.length - 2]), row: Number(at[at.length - 1]), ...(at.length === 4 ? { under: { relation: String(at[0]), row: Number(at[1]) } } : {}) }
              : {};
          if (error instanceof ValidationFailedError) throw new ValidationFailedError(error.message, { ...((error.details as Record<string, unknown> | undefined) ?? {}), ...where });
          // A time taken by a row below (a batch's machine booking): the desk is told which row, as for a value refused.
          if (error instanceof AppError && error.code.startsWith('BOOKING_') && at.length >= 2) throw new AppError(error.statusCode, error.code, error.message, { ...((error.details as Record<string, unknown> | undefined) ?? {}), ...where });
          if (error instanceof AppError) throw error;
          return mapDbError(error, tableAt(at));
        },
      });
      // What the undo takes away: the rows added, by relation, and below each the rows added under them.
      const undo = new Map<string, UndoChildren>();
      for (const row of outcome.rows) {
        const at = row.node.at;
        if (at.length === 0) continue;
        const top = undo.get(String(at[0])) ?? { relationId: String(at[0]), added: [], addedRows: [], removed: [], changed: [], nested: [] };
        undo.set(String(at[0]), top);
        let list = top;
        if (at.length === 4) {
          const nested = top.nested!.find((entry) => entry.relationId === String(at[2]));
          list = nested ?? { relationId: String(at[2]), added: [], addedRows: [], removed: [], changed: [] };
          if (nested === undefined) top.nested!.push(list);
        }
        const of = row.node.target.table;
        list.added.push(Object.fromEntries(of.primaryKey.map((c) => [c, row.record[c]])));
        list.addedRows!.push(row.record);
      }
      return { outcome, links: written, children: [...undo.values()], events };
    }

    /**
     * What a record of this table agrees to be (a stay's guests within what its
     * room sleeps), as the app declares it for its guests' creates: judged on
     * the row as written, inside the write, on every door that writes one — or
     * null when nothing is declared.
     */
    async function recordAgrees(ctx: DataContext): Promise<((db: Kysely<SourceDatabase>, row: Row) => Promise<void>) | null> {
      const rules = await staffTreeRules(deps.meta, ctx.connectionId, ctx.view, ctx.table, () => null);
      return rules.rootAgrees ? (db, row) => rules.judgeRecord(db, row) : null;
    }

    /**
     * A create's price check and retry key, from its body: the check a
     * function of the record as the save leaves it, the key's keyed hash put
     * in the values it is kept in. Null when the body sends neither.
     */
    async function createGuards(
      request: FastifyRequest,
      ctx: DataContext,
      values: Row,
      body: { expect?: { total: string; column?: string | undefined } | undefined; clientKey?: string | undefined },
      repeated: boolean,
    ): Promise<{ expect?: (row: Row, priced?: PriceAnswer) => void; retry?: { column: string; hash: string } } | null> {
      const { expect, clientKey } = body;
      if (expect === undefined && clientKey === undefined) return null;
      if (repeated) {
        throw new ValidationFailedError('A field that makes one record per value checks no price and keeps no retry key.', { fields: { [expect !== undefined ? 'expect' : 'clientKey']: { code: 'not-allowed' } } });
      }
      const declared = await declaredColumns(meta, ctx.connectionId, ctx.view, ctx.table);
      const out: { expect?: (row: Row, priced?: PriceAnswer) => void; retry?: { column: string; hash: string } } = {};
      if (expect !== undefined) out.expect = priceCheck(ctx.view, ctx.table, expectColumnOf(ctx.table, declared, expect.column, (column) => void ctx.readView.readableColumn(ctx.readTable, column, ctx.unmasked)), expect.total);
      if (clientKey !== undefined) {
        out.retry = staffRetryKey(retrySecret, declared, ctx.connectionId, ctx.table, principalId(request), clientKey);
        values[out.retry.column] = out.retry.hash;
      }
      return out;
    }

    /** A change's price check, from its body, or null. */
    /** Whether a save asked an order's price. */
    const pricedBy = (adjusted: readonly AdjustedOrder[] | undefined): boolean => adjusted !== undefined && adjusted.length > 0;
    /** What a reply says of a price that was asked: the reductions, named in the reader's language; nothing when none was asked. */
    /**
     * `db` is the save's own transaction when it is asked from inside one (a
     * refused price check): the order it reads was written there and is not
     * committed. Read through the outer handle, SQLite waited on the write lock
     * the transaction itself held, and the request never answered.
     */
    async function pricedAs(request: FastifyRequest, ctx: DataContext, adjusted: readonly AdjustedOrder[] | undefined, tree?: readonly TreeWritten[], db: Kysely<SourceDatabase> = ctx.db): Promise<PriceAnswer> {
      if (!pricedBy(adjusted)) return {};
      // An order's reductions are told to somebody who may read the order: a role that only writes its lines is told nothing of them.
      const readable: AdjustedOrder[] = [];
      for (const one of adjusted ?? []) {
        if (!(await request.can(`table:${ctx.connectionId}:${one.table}:read`))) continue;
        // …and who reaches that order: a line written under one out of the caller's reach tells them nothing of its price.
        const order = ctx.rows === null ? null : ctx.view.linkTable(one.table);
        if (order !== null && order.primaryKey.length === 1 && (await fetchVisible(ctx.rows!, db, order, { [order.primaryKey[0]!]: one.key }, 'read')) === undefined) continue;
        readable.push(one);
      }
      if (readable.length === 0) return {};
      // In the language the user reads the dashboard in.
      return priceAnswer(readable, { locale: await recipientLocale(meta, principalId(request)), nameOf: (id) => ctx.view.table(id).name, tree });
    }
    /**
     * What a payment whose amount Adminium decided took, and what is still to
     * pay. The balance it left behind is told to somebody who may read the rows
     * the ledger wrote for it, and to nobody else.
     */
    async function paidAs(request: FastifyRequest, ctx: DataContext, rows: readonly PaidRow[], outcomes: readonly PostedOutcome[] | undefined, dry = false): Promise<{ payment?: PaymentAnswer }> {
      if (outcomes === undefined || !outcomes.some((outcome) => outcome.decided.length > 0)) return {};
      // The row a payment is against, read as the caller reads it: one out of their reach tells no balance.
      const parentOf = async (table: ResolvedTable, key: unknown): Promise<Row | null> => {
        const pk = { [table.primaryKey[0]!]: key };
        return (ctx.rows === null ? await fetchByPk(ctx.db, table, pk) : await fetchVisible(ctx.rows, ctx.db, table, pk, 'read')) ?? null;
      };
      const found = await paymentOf({ view: ctx.view, rows, outcomes, dry, parentOf });
      if (found === undefined) return {};
      let reads = found.balanceAfter !== undefined && found.wrote.length > 0;
      for (const table of reads ? found.wrote : []) if (!(await request.can(`table:${ctx.connectionId}:${table.id}:read`))) reads = false;
      return { payment: { ...found.payment, ...(reads ? { balanceAfter: found.balanceAfter! } : {}) } };
    }
    /** The rows a write with child rows made, as the save left them. */
    const treeRows = (tree: TreeOutcome): PaidRow[] => tree.rows.map((made) => ({ table: made.node.target.table, row: made.record }));

    /** A price check, told what the order would have only when the price is not the one shown. */
    async function checked(check: (row: Row, priced?: PriceAnswer) => void, row: Row, priced: () => Promise<PriceAnswer>): Promise<void> {
      try {
        check(row);
      } catch (error) {
        if (!(error instanceof ConflictError) || error.code !== 'PRICE_CHANGED') throw error;
        check(row, await priced());
        throw error;
      }
    }

    async function changeCheck(ctx: DataContext, expect: { total: string; column?: string | undefined } | undefined): Promise<((row: Row, priced?: PriceAnswer) => void) | null> {
      if (expect === undefined) return null;
      const declared = await declaredColumns(meta, ctx.connectionId, ctx.view, ctx.table);
      return priceCheck(ctx.view, ctx.table, expectColumnOf(ctx.table, declared, expect.column, (column) => void ctx.readView.readableColumn(ctx.readTable, column, ctx.unmasked)), expect.total);
    }

    /** The target keys this record is linked to right now. */
    async function currentLinks(
      db: Kysely<SourceDatabase>,
      link: ResolvedLink,
      ownKey: unknown,
      /**
       * Whose reading it is: for somebody who reaches only some rows of the
       * target, the links to the rows they reach — asked in this read itself,
       * so the page that is cut from it, and "there are more", are of rows
       * they can be shown.
       */
      rows: RowLimitContext | null = null,
    ): Promise<string[]> {
      const test = rowTestOf(rows, link.target.id, 'read');
      let query = db
        .selectFrom(link.linkTable.id)
        .select((eb) => [eb.ref(link.targetColumn).as('key')])
        .where((eb) => eb(db.dynamic.ref(link.ownColumn), '=', ownKey));
      if (test !== null) {
        const reached = db
          .selectFrom(`${link.target.id} as adm_lt` as never)
          .select(sql.lit(1).as('one'))
          .where(sql.id('adm_lt', link.targetKeyColumn), '=', sql.id(link.linkTable.name, link.targetColumn))
          .where(test(db, 'adm_lt'));
        query = query.where(sql<boolean>`exists ${reached}`);
      }
      const found = await query.limit(LINK_READ_CAP + 1).execute();
      return (found as { key: unknown }[]).map((row) => String(row.key));
    }

    /**
     * One link row's values, with the two keys coerced the way the link
     * table's own columns want them: a target key travels as a string and an
     * integer column must not be handed one.
     */
    function linkRowValues(link: ResolvedLink, ownKey: unknown, targetKey: string): Row {
      const targetColumn = link.linkTable.columns.get(link.targetColumn);
      const numeric =
        targetColumn !== undefined &&
        ['integer', 'bigint', 'decimal', 'float'].includes(targetColumn.logicalType);
      const coerced = numeric && targetKey.trim() !== '' && !Number.isNaN(Number(targetKey))
        ? Number(targetKey)
        : targetKey;
      return { [link.ownColumn]: ownKey, [link.targetColumn]: coerced };
    }

    /**
     * Bring one record's links in line with the request, inside the caller's
     * transaction. Returns what changed, for the undo entry.
     *
     * `prepared` are rows the caller already ran through the write service
     * OUTSIDE the transaction — the path a hooked link table has to take,
     * because a project hook may write through its own connection and would
     * wait for this transaction on SQLite.
     */
    async function applyLinks(
      ctx: DataContext,
      db: Kysely<SourceDatabase>,
      requested: RequestedLink,
      ownKey: unknown,
      context: WriteContext,
      opts: { existing?: string[] | undefined } = {},
    ): Promise<{ relationId: string; before: string[]; after: string[] }> {
      const { link } = requested;
      // Among the targets the writer reaches: a link to a row out of their reach is neither listed nor taken for one they removed.
      const all = opts.existing ?? (await currentLinks(db, link, ownKey));
      const reached = ctx.rows === null ? null : await reachedKeys(ctx.rows, db, link.target.id, link.targetKeyColumn, all);
      const before = reached === null ? all : all.filter((key) => reached.has(key));
      const { add, remove } = diffLinks(before, requested.wanted);
      // …and a link they add names a row they reach, or a row that is not there.
      if (ctx.rows !== null && add.length > 0 && (await reachedKeys(ctx.rows, db, link.target.id, link.targetKeyColumn, add)).size < new Set(add).size) throw linkRefused();
      if (add.length > 0 && !requested.canAdd) {
        throw new ForbiddenError(`You cannot add rows to ${link.linkTable.name}.`, 'TABLE_FORBIDDEN', {
          permission: `table:${ctx.connectionId}:${link.linkTable.id}:create`,
        });
      }
      if (remove.length > 0 && !requested.canRemove) {
        throw new ForbiddenError(`You cannot remove rows from ${link.linkTable.name}.`, 'TABLE_FORBIDDEN', {
          permission: `table:${ctx.connectionId}:${link.linkTable.id}:delete`,
        });
      }
      if (add.length > 0) {
        const target = linkTargetOf(ctx, link, db);
        const prepared = await writes.beforeEach(
          'create',
          target,
          context,
          add.map((key) => ({ values: linkRowValues(link, ownKey, key) })),
        );
        for (const row of prepared) {
          if (row.issues !== null) {
            throw new ValidationFailedError('Some values were refused.', {
              fields: { [link.relationId]: { code: 'not-allowed' } },
              relation: link.relationId,
            });
          }
          await insertRow(db, ctx.dialect, link.linkTable, row.values);
        }
      }
      if (remove.length > 0) {
        // A link row taken away is a delete like any other: its before hooks,
        // and the states of the document it belongs to (a sent invoice keeps its tags).
        const target = linkTargetOf(ctx, link, db);
        for (const key of remove) {
          const match = linkRowValues(link, ownKey, key);
          const [prepared] = await writes.beforeEach('delete', target, context, [{ match, values: {} }]);
          if (prepared !== undefined && prepared.issues !== null) {
            throw new ValidationFailedError('Some values were refused.', { fields: { [link.relationId]: { code: 'not-allowed' } }, relation: link.relationId });
          }
          await deleteRows(db, link.linkTable, match, undefined, prepared === undefined ? undefined : { dialect: ctx.dialect, prepared: prepared.values });
        }
      }
      return { relationId: link.relationId, before, after: [...requested.wanted] };
    }

    /**
     * The link sets a write changed, in the audit trail.
     *
     * The record's own audit row carries its columns; a relation lives in
     * another table, so "who linked this booking to the X-ray" would otherwise
     * be visible only as an unexplained row appearing in a join table nobody
     * audits. Written once per relation that actually moved.
     */
    async function auditLinks(
      request: FastifyRequest,
      ctx: DataContext,
      entity: RecordRef,
      written: readonly UndoLinks[],
    ): Promise<void> {
      for (const links of written) {
        if (sameKeys(links.before, links.after)) continue;
        await app.rbac.audit(request, {
          category: 'data',
          action: 'record.links',
          connectionId: ctx.connectionId,
          entity,
          changes: {
            before: { relation: links.relationId, keys: links.before },
            after: { relation: links.relationId, keys: links.after },
          },
        });
      }
    }

    /** A write's child rows at every level: each list, then the lists below its rows. */
    function everyLevel(children: readonly UndoChildren[]): UndoChildren[] {
      return children.flatMap((child) => [child, ...everyLevel(child.nested ?? [])]);
    }

    /**
     * Whether undoing this write would delete a row numbered without gaps: a
     * create of one, or child rows added to a table that numbers them. An undo
     * deletes with no rules (it restores history), so INV-0042 would be gone
     * and — the newest — handed out again to the next invoice. Such a write is
     * given no undo; a mistake is voided, never unwritten.
     */
    function takesNumberBack(ctx: DataContext, action: UndoAction, children: readonly UndoChildren[]): boolean {
      if (action === 'create' && numbersWithoutGaps(tableRulesFor(ctx.target))) return true;
      return everyLevel(children).some((child) => {
        if (child.added.length === 0) return false;
        const relation = ctx.view.model.relations.find((candidate) => candidate.id === child.relationId);
        if (relation === undefined) return false;
        return numbersWithoutGaps(tableRulesFor({ view: ctx.view, table: ctx.view.table(relation.from.tableId) }));
      });
    }

    /**
     * Whether undoing this write would take a document's life back: a write
     * to a table that keeps states, or to rows tied to one (a sent invoice's
     * lines, its payments). An undo writes with no rules — it restores
     * history — so it would put a sent invoice back to draft after its email
     * went, or a line back onto a locked invoice. Such a write is given no
     * undo; a mistake is moved on (voided, sent back), never unwritten.
     */
    function takesStateBack(ctx: DataContext, children: readonly UndoChildren[], links: readonly UndoLinks[] = []): boolean {
      if (tiedToStates(ctx.table)) return true;
      const childTied = everyLevel(children).some((child) => {
        const relation = ctx.view.model.relations.find((candidate) => candidate.id === child.relationId);
        return relation !== undefined && tiedToStates(ctx.view.table(relation.from.tableId));
      });
      // An undo puts link rows back with no rules too: a link table tied to a document's states is the document's.
      const linkTied = links.some((entry) => {
        if (sameKeys(entry.before, entry.after)) return false;
        const resolution = resolveLink(ctx.view, ctx.table, entry.relationId);
        return resolution.ok && tiedToStates(resolution.link.linkTable);
      });
      return childTied || linkTied;
    }

    /**
     * A change's reply without the codes it made (a ticket handed on), for a
     * caller who may change the table but not read it — as "make a new link"
     * answers: one who may only change a row is not handed its new secret.
     */
    async function unreadCodesOut(request: FastifyRequest, ctx: DataContext, data: Row, before: Row, after: Row | null): Promise<Row> {
      if (renewedBy({ values: {}, before, after }, ctx.table.table.columns).size === 0) return data;
      if (await request.can(`table:${ctx.connectionId}:${ctx.table.id}:read`)) return data;
      for (const name of codeColumnsOf(ctx.table)) delete data[name];
      return data;
    }

    async function issueUndo(
      request: FastifyRequest,
      ctx: DataContext,
      action: UndoAction,
      before: Row[],
      after: Row[],
      changedColumns: string[] = [],
      /** Files trashed alongside this write; the undo restores them. */
      fileIds: string[] = [],
      /** Link sets this write replaced; the undo puts them back. */
      links: UndoLinks[] = [],
      /** Child rows this write touched; the undo puts them back too. */
      children: UndoChildren[] = [],
      /** Rows of other tables the write's move moved too (a room set to cleaning): no move back would take them back. */
      effected: readonly unknown[] = [],
    ): Promise<string | null> {
      const userId = principalId(request);
      if (userId === null || ctx.table.primaryKey.length === 0) return null;
      // A code a change of hands made (a ticket handed on) is never taken back: the old secret stays dead, the rest is undone.
      const renewing = renewingCodeColumnsOf(ctx.table);
      if (action === 'update' && changedColumns.some((column) => renewing.has(column))) {
        changedColumns = changedColumns.filter((column) => !renewing.has(column));
        if (changedColumns.length === 0) return null;
      }
      // No undo that would delete a row numbered without gaps, or take a document's state back — but a status move the app lists an undo for.
      const moveBack = action === 'update' && children.length === 0 && links.length === 0 && effected.length === 0 ? moveBackOf(ctx.table.table, before, after, changedColumns) : null;
      if (takesNumberBack(ctx, action, children) || (takesStateBack(ctx, children, links) && moveBack === null)) return null;
      // A move back kept for some roles is offered only to a person who holds one: an Undo that could never be made is none.
      const backRoles = moveBack === null || ctx.table.table.states === undefined ? undefined : undoRolesOf(ctx.table.table.states, { from: moveBack.from, to: moveBack.to });
      if (backRoles !== undefined) {
        const held = (await undoRoles?.(requestWriteContext(request, 'dashboard').actor ?? null)) ?? new Set<string>();
        if (held !== 'any' && !backRoles.some((role) => held.has(role))) return null;
      }
      const named = action === 'delete' ? await writes.namedBy(ctx.target, before) : [];
      const { token } = undoStore.issue({
        ...(named.length === 0 ? {} : { named }),
        ...(moveBack === null ? {} : { moveBack }),
        auditId: null,
        userId,
        connectionId: ctx.connectionId,
        tableId: ctx.table.id,
        action,
        pkColumns: ctx.table.primaryKey,
        before,
        after,
        changedColumns,
        fileIds,
        links,
        children,
      });
      return token;
    }

    /**
     * Everything a deleted record owned: its sidecar attachments, and whatever
     * its file columns pointed at. Returns the ids so the undo entry can carry
     * them — nothing else knows which files a `DELETE` took with it once the
     * row is gone.
     */
    async function trashRecordFiles(ctx: DataContext, entity: RecordRef, before: Row): Promise<string[]> {
      if (deps.files === undefined) return [];
      const trashed = await deps.files.trashForRecord({
        connectionId: ctx.connectionId,
        table: ctx.table.id,
        entity,
        row: before,
        ruled: ruledBlocksOf(ctx.table.columns.values()),
      });
      return trashed;
    }

    /**
     * Resolve `lookup=`, `agg=` and `compute=` for one request through the
     * shared resolver (crud/projections.ts) and audit every refused projection.
     * The export preview and the export job call the same resolver, so
     * the per-reached-table permission decision is made in one place for every
     * reader of a row.
     */
    async function projectionsFor(
      request: FastifyRequest,
      ctx: DataContext,
      query: { lookup?: string | string[] | undefined; agg?: string | string[] | undefined; compute?: string | string[] | undefined },
    ): Promise<Projections> {
      const projections = await resolveProjections({
        view: ctx.view,
        table: ctx.table,
        canReadPii: piiCheckFor(request, ctx.connectionId),
        canReadTable: (tableId) => request.can(`table:${ctx.connectionId}:${tableId}:read`),
        lookup: query.lookup,
        agg: query.agg,
        compute: query.compute,
      });
      await auditRefusedProjections(request, ctx, projections.refusals);
      // A value looked up, a count or a sum: over the rows this reader reaches of the table it comes from.
      limitProjections(ctx.rows, projections.lookups, projections.measures);
      return projections;
    }

    /**
     * One `app.rbac.audit` row per refused projection.
     *
     * The gap this closes: `contextFor` audits a denied TABLE read one file
     * over, while a lookup or a measure that resolves to `null` because the
     * caller cannot read the table it reaches wrote nothing at all — the
     * refusals that degrade were the ones invisible to the trail. Widening
     * the disclosure from a row count to an invoice total is exactly the
     * moment to close it.
     */
    async function auditRefusedProjections(
      request: FastifyRequest,
      ctx: DataContext,
      refusals: readonly ProjectionRefusal[],
    ): Promise<void> {
      for (const entry of refusals) {
        await app.rbac.audit(request, {
          category: 'rbac',
          action: 'projection.denied',
          connectionId: ctx.connectionId,
          changes: {
            after: {
              alias: entry.alias,
              table: entry.table,
              reason: entry.reason,
              method: request.method,
              url: scrubUrlForLog(request.url),
            },
          },
        });
      }
    }

    // --- list -----------------------------------------------------------------

    app.get(
      '/data/:connectionId/:table',
      { schema: { params: dataTableParams, querystring: recordListQuery, response: { 200: recordListReply } } },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        const { lookups, measures, requiredColumns, fields } = await projectionsFor(
          request,
          ctx,
          request.query,
        );
        // A read-logged table opens here, for this table alone: its lookups and figures stay behind the wall.
        const logged = ctx.table.table.readLog !== undefined;
        const listed = await runList({
          db: ctx.db,
          view: ctx.view,
          table: ctx.table,
          params: request.query,
          canReadPii: ctx.unmasked,
          dialect: ctx.dialect,
          rowTest: rowTestOf(logged ? throughLoggedDoor(ctx.rows, ctx.table.id) : ctx.rows, ctx.table.id, 'read') ?? undefined,
          lookups,
          measures,
          requiredColumns,
          derivedFields: fields,
        });
        // Before the reply: a log that cannot be written answers 503, and the page is not sent.
        if (logged) await logOpens(meta, request, await opensOfPage(ctx.db, ctx.connectionId, ctx.table, listed.data, 'list'));
        // A SQLite source's times as instants, as every reader elsewhere gets them.
        const read = ctx.dialect === 'sqlite' ? listed.data.map((row) => staffInstants(row, ctx.readTable, ctx.dialect)) : listed.data;
        return { ...listed, data: presentOnly(read, request.query.presentOnly) };
      },
    );

    // --- undo (static segment — registered before the :recordId matcher) -------

    app.post(
      '/data/undo/:token',
      { schema: { params: undoParams, response: { 200: undoReply } } },
      async (request) => {
        await app.rbac.resolve(request); // 401 without a principal
        const actor = principalId(request);
        // Read, not spent: only an undo that will go ahead uses the token up (`spend`, below).
        const { token } = request.params;
        const result = undoStore.peek(token);
        if (result.status === 'unknown') {
          throw new NotFoundError('Unknown or already-used undo token.', {});
        }
        if (result.status === 'expired') {
          throw new AppError(410, 'UNDO_EXPIRED', 'The undo window has closed.');
        }
        const entry = result.entry;
        if (entry.userId !== actor) {
          throw new ForbiddenError('Only the user who made the change can undo it.', 'FORBIDDEN', {});
        }
        // The caller must still hold the original action's write permission.
        const permission = `table:${entry.connectionId}:${entry.tableId}:${entry.action}`;
        if (!(await request.can(permission))) {
          throw new ForbiddenError('You no longer hold the permission this undo needs.', 'TABLE_FORBIDDEN', {
            permission,
          });
        }
        const spend = (): void => {
          if (!undoStore.take(token, entry)) throw new NotFoundError('Unknown or already-used undo token.', {});
        };
        /** The undo's own writes: given up by the database, nothing is written, and the token is there for another try. */
        const tried = async <T>(write: () => Promise<T>): Promise<T> => {
          try {
            return await write();
          } catch (error) {
            const cutOff = ranOutOfTime(error);
            if (cutOff || isWriteConflict(error) || (error instanceof AppError && GIVEN_UP.has(error.code))) undoStore.giveBack(token, entry);
            if (cutOff) throw writeOutOfTime();
            if (isWriteConflict(error)) throw writeConflict();
            // About a row they may not read: the hook above tells it, by the reader noted below.
            throw error;
          }
        };
        const view = await viewFor(entry.connectionId);
        const table = view.table(entry.tableId);
        const { db, dialect } = await manager.data(entry.connectionId);
        const target: WriteTarget = { connectionId: entry.connectionId, view, table, db, dialect };
        // A token issued before the table numbered its rows without gaps: the rule decides now.
        const undone: DataContext = {
          connectionId: entry.connectionId,
          view,
          table,
          db,
          dialect,
          unmasked: false,
          target,
          readView: view,
          readTable: table,
          rows: await rowLimitContextOf(meta, await app.rbac.resolve(request), entry.connectionId, view.model),
          // An undo puts back what was there: it names nothing new, and is judged as somebody who reads everything.
          writer: { reads: () => true, userId: null, today: () => venueDayOf(meta, entry.connectionId) },
          hiddenWritable: new Set(),
        };
        // …but told as the person asking reads it, when it is refused.
        const permissions = await app.rbac.resolve(request);
        const readView = readViewOf(view, permissions);
        readersOf.set(request, {
          readView,
          readTable: readView.table(table.id),
          rows: undone.rows,
          db,
          writer: { ...undone.writer, reads: (tableId) => permissionSetAllows(permissions, `table:${entry.connectionId}:${tableId}:read`) },
        });
        if (takesNumberBack(undone, entry.action, entry.children)) {
          throw new ConflictError(
            'This record has a number from an unbroken series, so creating it cannot be undone. Void it instead.',
            'CONFLICT',
            { reason: 'UNDO_NUMBERED' },
          );
        }
        // A status move the app lists an undo for is taken back by that move: judged, stamped and told like any.
        if (entry.moveBack !== undefined) {
          spend();
          const back = entry.moveBack;
          return tried(() => undoByMove(request, undone, entry, back));
        }
        // A token issued before the table kept states: the rule decides now.
        if (takesStateBack(undone, entry.children, entry.links)) {
          throw new ConflictError('This record moves through states, so a change to it cannot be undone.', 'CONFLICT', { reason: 'UNDO_STATES' });
        }
        spend();
        const context = requestWriteContext(request, 'undo');
        const hookAction = UNDO_WRITE[entry.action];
        // Before hooks judge the restore like any other write, before the
        // transaction opens (see crud/write-service.ts).
        /*
         * `rules: false` — an undo restores HISTORY. A column rule added since
         * the row was written must not stop it coming back, or a validation
         * becomes a data loss. The named escape is `uncheckedForUndo`.
         */
        const { restored: restoredIds, written, changed, children: undoneChildren } = await tried(async () => {
          const prepared = await writes.beforeEach(hookAction, target, context, undoRows(entry), { rules: false });
          return executeUndo(target, entry, prepared, context, undone.rows);
        });
        invalidateWidgetData(app, entry.connectionId, entry.tableId);
        /*
         * The removed rows of a table that keeps them (`crud/removals.ts`): a
         * row brought back comes off the list; a row the undo took away (a row
         * made by mistake, a child row the undone save had added) goes on it,
         * with no reason.
         */
        const by = actorOfRequest(request);
        const warnKept = (error: unknown) => request.log.warn({ err: error }, 'removals: an undone row could not be kept');
        if (entry.action === 'delete') await forgetRemoved(meta, entry.connectionId, table, entry.before.map((row) => Object.fromEntries(entry.pkColumns.map((c) => [c, row[c]]))));
        if (entry.action === 'create') await keepRemoved(meta, { connectionId: entry.connectionId, table, rows: changed.filter((row) => row.record !== null).map((row) => ({ pk: row.pk, before: row.record })), reason: null, actor: by, view: undone.view }, warnKept);
        // The key of a row that is gone may be given to another: its status links end.
        const gone = [...(entry.action === 'create' ? changed.flatMap((row) => (row.record === null ? [] : [{ of: table, row: row.record }])) : []), ...undoneChildren.flatMap((moved) => (moved.action === 'delete' ? moved.rows.map((row) => ({ of: moved.target.table, row: row.record })) : []))];
        if (app.hasDecorator('statusLinks')) for (const one of gone) await app.statusLinks.endForKey(entry.connectionId, one.of.id, rowKeyOf(one.of, one.row));
        for (const moved of undoneChildren) {
          const pks = moved.rows.map((row) => Object.fromEntries(moved.target.table.primaryKey.map((c) => [c, row.record[c]])));
          if (moved.action === 'create') await forgetRemoved(meta, entry.connectionId, moved.target.table, pks);
          if (moved.action === 'delete') await keepRemoved(meta, { connectionId: entry.connectionId, table: moved.target.table, rows: moved.rows.map((row, i) => ({ pk: pks[i]!, before: row.record })), reason: null, actor: by, view: undone.view }, warnKept);
        }
        /*
         * A change taken back is a change of those columns again: an app's
         * email of "these columns changed" (a stay's dates) hears it, so the
         * guest is not left with the dates the undone change sent them. No
         * other listener does: an undo is not a new event for rules.
         */
        if (entry.action === 'update' && app.hasDecorator('outbox')) {
          for (const row of changed) {
            if (row.before === null) continue;
            const after = row.now ?? null;
            if (after === null) continue;
            await app.outbox.onRecordEvent({ connectionId: entry.connectionId, table, action: 'update', entity: { connectionId: entry.connectionId, table: table.id, pk: row.pk, label: pkLabel(table, row.pk) }, before: row.before, after, origin: 'dashboard', cause: 'undo' });
          }
        }
        // What an add-on's row says again is told to the row it answers for.
        if (table.columns.has('receipt_id')) {
          for (const row of changed) {
            const after = entry.action === 'create' ? null : (row.now ?? null);
            await tellAnswers({ connectionId: entry.connectionId, table, action: UNDO_WRITE[entry.action], pk: row.pk, before: entry.action === 'create' ? row.record : row.before, after });
          }
        }
        for (const { target: below, action, rows } of undoneChildren) {
          for (const { record, before } of rows) {
            const pk = Object.fromEntries(below.table.primaryKey.map((c) => [c, record[c]]));
            await tellAnswers({ connectionId: entry.connectionId, table: below.table, action, pk, before: action === 'delete' ? record : before, after: action === 'delete' ? null : record });
          }
        }
        // The record is back; so are its files. Before the audit row,
        // so a partial restore is visible in the same entry that claims it.
        if (entry.fileIds.length > 0 && deps.files !== undefined) {
          await deps.files.restoreAll(entry.fileIds);
        }
        /*
         * A change taken back puts its files back too: a file of the record's
         * it names again comes out of the bin the change put it in, and one it
         * names no more goes there, as a replaced one does. A new row taken
         * back takes its files with it, as a deleted one does.
         */
        if (deps.files !== undefined && entry.action !== 'delete') {
          for (const row of changed) {
            const entity: RecordRef = { connectionId: entry.connectionId, table: table.id, pk: row.pk, label: pkLabel(table, row.pk) };
            if (entry.action === 'create') {
              if (row.record !== null) await trashRecordFiles(undone, entity, row.record);
              continue;
            }
            if (row.before === null) continue;
            const after = row.now;
            if (after === undefined) continue;
            await deps.files.reconcile({ connectionId: entry.connectionId, table: table.id, entity, before: row.before, after, ruled: ruledBlocksOf(table.columns.values()), restoring: true });
          }
        }
        await app.rbac.audit(request, {
          category: 'data',
          action: 'record.undo',
          connectionId: entry.connectionId,
          // Rows a create's undo took away, of a table that asks why a row goes: no reason.
          changes: { after: { table: entry.tableId, action: entry.action, restored: restoredIds.length, ...(entry.action === 'update' ? columnsMoved(changed.map((row) => ({ before: row.before, after: row.now }))) : {}) }, ...(entry.action === 'create' ? reasonEntry(table, null) : {}) },
        });
        // Screens watching the table (a board, a kitchen) look again: the rows are back as they were.
        if (app.hasDecorator('realtime')) publishWidgetDataStream(app.realtime, { connectionId: entry.connectionId, table, type: 'record.undo', pk: null, row: null });
        /*
         * D7 — the undo window is the reason a dashboard-origin rule waits 60 s
         * before it runs. Now that the write is taken back, the runs it queued
         * must never happen: `onUndo` flips the ones still pending to skipped
         * and cancels their jobs. An `update` undo is NOT included — the row
         * still exists and its rule (if any) fired on a change that has now
         * been reversed by a second change, which is itself an event. The
         * rows such a save made below the record are, as a create's are: the
         * undo takes them away.
         */
        if (app.hasDecorator('automations')) {
          const images = entry.action === 'create' ? entry.after : entry.action === 'delete' ? entry.before : [];
          // …and the rows below it the undone save made, which the undo took away: their rules were told of them too.
          const madeBelow = undoneChildren.filter((moved) => moved.action === 'delete').flatMap((moved) => moved.rows.map((row) => ({ table: moved.target.table, row: row.record })));
          await app.automations.onUndo([
            ...images.map((row) => ({
              connectionId: entry.connectionId,
              table: entry.tableId,
              pk: Object.fromEntries(entry.pkColumns.map((c) => [c, row[c]])),
              label: '',
            })),
            ...madeBelow.map(({ table: of, row }) => ({ connectionId: entry.connectionId, table: of.id, pk: Object.fromEntries(of.primaryKey.map((c) => [c, row[c]])), label: '' })),
          ]);
        }
        await writes.afterEach(hookAction, target, context, written, { settled: true });
        return { restoredIds };
      },
    );

    /**
     * An undo of a status move: the table's move marked `undo` the other way,
     * made as the writer's own change naming the state it left the row in —
     * so a row moved on since is refused, what the move waits for is judged,
     * the stamps it wrote are emptied and a waiting message is dropped.
     */
    async function undoByMove(request: FastifyRequest, ctx: DataContext, entry: UndoEntry, back: NonNullable<UndoEntry['moveBack']>) {
      const pk = Object.fromEntries(entry.pkColumns.map((column) => [column, entry.after[0]?.[column]]));
      // A move taken back is a move: of a row the person reaches now, like any other.
      if ((await startRow(ctx, pk, 'update')) === undefined) throw new ConflictError('Rows changed since the mutation — undo aborted.', 'CONFLICT', { code: 'UNDO_CONFLICT' });
      const outcome = await writes.update({
        target: ctx.target,
        pk,
        values: withSeenState(ctx.table, { [back.column]: back.to }, back.from),
        context: requestWriteContext(request, 'dashboard'),
        mapError: (error) => mapDbError(error, ctx.table),
        ...withinReach(ctx, 'update'),
        announce: async (result) => {
          await afterMutation(request, ctx, 'update', recordRef(ctx, pk), result.before ?? entry.after[0]!, result.after ?? entry.before[0]!);
          await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: result.effects, origin: 'dashboard', request });
        },
      });
      if (outcome.count === 0 && outcome.after === null) throw new ConflictError('Rows changed since the mutation — undo aborted.', 'CONFLICT', { code: 'UNDO_CONFLICT' });
      invalidateWidgetData(app, entry.connectionId, entry.tableId);
      await app.rbac.audit(request, {
        category: 'data',
        action: 'record.undo',
        connectionId: entry.connectionId,
        changes: { after: { table: entry.tableId, action: entry.action, restored: outcome.count, moveBack: back, ...columnsMoved([{ before: outcome.before ?? null, after: outcome.after }]) } },
      });
      if (app.hasDecorator('realtime')) publishWidgetDataStream(app.realtime, { connectionId: entry.connectionId, table: ctx.table, type: 'record.undo', pk: null, row: null });
      return { restoredIds: outcome.count > 0 ? [pkLabel(ctx.table, pk)] : [] };
    }

    /**
     * The rows an undo writes, in the order `executeUndo` writes them: the
     * deleted rows go back, an update's changed columns go back, and created
     * rows go away.
     */
    function undoRows(entry: UndoEntry): { match?: Row; values: Row }[] {
      const pkOf = (row: Row): Row => Object.fromEntries(entry.pkColumns.map((c) => [c, row[c]]));
      if (entry.action === 'delete') return entry.before.map((before) => ({ values: before }));
      if (entry.action === 'update') {
        const columns = undoColumns(entry);
        return entry.before.map((before, i) => ({
          // Found by the key the change left it: a change of the key itself is taken back too.
          match: pkOf(entry.after[i] ?? before),
          values: Object.fromEntries(columns.map((c) => [c, before[c]])),
        }));
      }
      return entry.after.map((after) => ({ match: pkOf(after), values: {} }));
    }

    function undoColumns(entry: UndoEntry): string[] {
      return entry.changedColumns.length > 0 ? entry.changedColumns : Object.keys(entry.after[0] ?? {});
    }

    /**
     * Put one record's link sets back the way the undone write found them.
     *
     * The conflict rule is the one the columns follow: if the set is no longer
     * what this write left behind, somebody else has edited it since and the
     * undo aborts rather than overwriting their edit. An undo of a CREATE ends
     * with the set empty, which is what deleting the parent needs.
     */
    async function undoLinks(
      db: Kysely<SourceDatabase>,
      target: WriteTarget,
      entry: UndoEntry,
      record: Row,
      conflict: () => never,
      /** Whose undo it is: the links are read among the targets they reach, as the write that is undone read them. */
      rows: RowLimitContext | null = null,
    ): Promise<void> {
      for (const links of entry.links) {
        const resolution = resolveLink(target.view, target.table, links.relationId);
        // The relation is gone (a re-introspection dropped it, an override
        // removed it). There is nothing to restore and nothing to overwrite.
        if (!resolution.ok) continue;
        const { link } = resolution;
        const ownKey = record[link.ownKeyColumn];
        const linked = await currentLinks(db, link, ownKey);
        const reached = rows === null ? null : await reachedKeys(rows, db, link.target.id, link.targetKeyColumn, linked);
        const now = reached === null ? linked : linked.filter((key) => reached.has(key));
        const wanted = entry.action === 'create' ? [] : links.before;
        if (!sameKeys(now, links.after)) conflict();
        const { add, remove } = diffLinks(now, wanted);
        for (const key of add) {
          await insertRows(db, target.dialect, link.linkTable, uncheckedForUndo([linkRowValues(link, ownKey, key)]));
        }
        for (const key of remove) {
          await deleteRows(db, link.linkTable, linkRowValues(link, ownKey, key));
        }
      }
    }

    /** Every child row an undo writes, as it stood and as the save left it. */
    const imagesOf = (one: UndoChildren): { stored: Row }[] =>
      [...(one.addedRows ?? []), ...one.removed, ...one.changed.flatMap(({ before, after }) => (after === undefined ? [before] : [before, after]))].map((stored) => ({ stored }));

    /** The rows below a record an undo writes, as its entry holds them, for what they feed to be held in its place (`RowsBelow`). */
    function undoneBelow(target: WriteTarget, table: ResolvedTable, children: readonly UndoChildren[]): RowsBelow[] {
      return children.flatMap((one) => {
        const resolution = resolveChild(target.view, table, one.relationId);
        if (!resolution.ok) return [];
        const { child } = resolution.child;
        return [{ target: { ...target, table: child }, rows: () => Promise.resolve(imagesOf(one)) }, ...undoneBelow(target, child, one.nested ?? [])];
      });
    }

    /** Rows of one table an undo took away, put back or changed back. */
    interface UndoneRows {
      target: WriteTarget;
      action: 'create' | 'update' | 'delete';
      rows: WrittenRow[];
    }

    /**
     * Put a write's child rows back.
     *
     * The order matters on a create undo: the children go BEFORE the parent, or
     * the parent's delete meets its own foreign keys. And it is a write in the
     * opposite direction for each of the three lists — delete what was added,
     * insert what was removed, restore what was changed — which is why the
     * entry carries whole rows for removals and keys for additions.
     *
     * A relation that has since disappeared is skipped rather than refused:
     * there is nothing left to restore and nothing left to overwrite.
     */
    async function undoChildren(
      db: Kysely<SourceDatabase>,
      target: WriteTarget,
      entry: Pick<UndoEntry, 'children'>,
      context: WriteContext,
      conflict: () => never,
      /** What each table's rows fed, to settle once every row is back (see {@link settleUndone}). */
      moved: UndoneRows[],
    ): Promise<void> {
      for (const children of entry.children) {
        // The rows added below the rows added here go first: they point at them.
        if ((children.nested?.length ?? 0) > 0) {
          const above = resolveChild(target.view, target.table, children.relationId);
          if (above.ok) await undoChildren(db, { ...target, table: above.child.child }, { children: children.nested! }, context, conflict, moved);
        }
        const resolution = resolveChild(target.view, target.table, children.relationId);
        if (!resolution.ok) continue;
        const child = resolution.child.child;
        const childTarget: WriteTarget = { ...target, db, table: child };
        // What the rows fed besides the record, held before the first of them is written, as the save that wrote them held it.
        const feeds = (tableRulesFor({ view: target.view, table: child })?.rollupsInto ?? []).some((rollup) => rollup.parent !== target.table.id);
        if (feeds) await writes.holdAbove(childTarget, imagesOf(children), context);
        /*
         * Each child row goes back only while it is still as this write left
         * it — the conflict rule the parent follows — and through the child
         * table's before hooks, as any write to it: a message the outbox has
         * sent since is not put back to held, to be sent a second time.
         */
        const still = async (key: Row, image: Row | undefined, going: 'update' | 'delete', values?: CheckedRow): Promise<Row | undefined> => {
          const now = await undoing(childTarget, key, going, context, values);
          if (image !== undefined && (now === undefined || !rowsEqual(now, image, saidByPeople(childTarget, image)))) conflict();
          return now;
        };
        const judge = async (action: WriteAction, planned: PlannedRow): Promise<CheckedRow> => {
          const [prepared] = await writes.beforeEach(action, childTarget, context, [planned], { rules: false });
          return prepared?.values ?? uncheckedForUndo([planned.values])[0]!;
        };
        // What each row fed as it goes, comes back or changes back: settled once every row is as it was.
        const gone: WrittenRow[] = [];
        const back: WrittenRow[] = [];
        const changedBack: WrittenRow[] = [];
        for (const [i, key] of children.added.entries()) {
          const record = await still(key, children.addedRows?.[i], 'delete');
          await judge('delete', { match: key, values: {}, record: children.addedRows?.[i] });
          await deleteRows(db, child, key, undefined, undefined, await releasedFor(target.connectionId, child.id));
          if (record !== undefined) gone.push({ record, before: null });
        }
        for (const row of children.removed) {
          // Put back as it was, but for a copy that always wins: taken again from its row as it is now.
          const again = await takenAgain(db, childTarget, await judge('create', { values: row }));
          await insertRows(db, target.dialect, child, [again]);
          back.push({ record: { ...row, ...again }, before: null });
        }
        for (const change of children.changed) {
          const current = (await still(change.key, change.after, 'update', uncheckedForUndo([change.before])[0]!)) ?? null;
          // A code a change of hands made is never taken back: the rest of the row is.
          const codes = renewingCodeColumnsOf(child);
          const judged = await judge('update', { match: change.key, values: Object.fromEntries(Object.entries(change.before).filter(([column]) => !codes.has(column))), record: current });
          const renewed = current === null ? judged : renewForUndo(await writes.codeRules(childTarget), judged, current, { table: child, rights: childTarget.rights });
          await withRenewRetry(db, target.dialect, renewed, (values) => updateRows(db, target.dialect, child, values as typeof judged, change.key));
          const record = await fetchByPk(db, child, change.key);
          if (record !== undefined) changedBack.push({ record, before: current });
        }
        moved.push({ target: childTarget, action: 'delete', rows: gone }, { target: childTarget, action: 'create', rows: back }, { target: childTarget, action: 'update', rows: changedBack });
      }
    }

    /**
     * A row an undo is about to change back or take away, read holding it: it
     * goes back only while it is still as the write left it, and a save that
     * came between the look and the statement would otherwise be undone too.
     */
    const undoing = async (target: WriteTarget, pk: Row, action: 'update' | 'delete', context: WriteContext, values: CheckedRow = uncheckedForUndo([{}])[0]!): Promise<Row | undefined> =>
      (await writes.heldRow(target, { action, pk, values, context })).before;

    /**
     * The columns an undo compares: all but what an add-on answered meanwhile,
     * and what is worked out from it. Nobody changed the row by that. The
     * receipt is compared: with another one, the row was handed over since.
     */
    function saidByPeople(target: WriteTarget, image: Row): string[] {
      const heard = (target.table.table.postings ?? []).flatMap((posting) => Object.keys(posting.hears ?? {}));
      if (heard.length === 0) return Object.keys(image);
      const answered = new Set([...heard, ...touchedFormulas(tableRulesFor(target)?.formulas ?? [], heard).map((formula) => formula.column)]);
      return Object.keys(image).filter((column) => !answered.has(column));
    }

    /**
     * The totals the rows an undo took away, put back or changed back fed —
     * a total outside the write too (a ticket type's sales) — settled inside
     * the undo's transaction, once every row is as it was: settled earlier,
     * a row the undo still compares against would no longer match its image.
     */
    async function settleUndone(moved: readonly UndoneRows[], context: WriteContext): Promise<void> {
      for (const { target, action, rows } of moved) if (rows.length > 0) await writes.settle(action, target, rows, { context });
    }

    /**
     * A row an undo puts back, with each copy that always wins taken again
     * from its linked row as it is now (`crud/copies-again.ts`): a member
     * row restored after its deal changed hands names the deal's owner now.
     */
    async function takenAgain(db: Kysely<SourceDatabase>, target: WriteTarget, values: CheckedRow): Promise<CheckedRow> {
      const again = await copiesAgain({ db, dialect: target.dialect, rules: tableRulesFor(target), table: target.table, values, zone: async () => target.timezone ?? (await connectionTenantConfig(meta, target.connectionId))?.timezone ?? 'UTC', currency: async () => (await connectionTenantConfig(meta, target.connectionId))?.currency ?? null });
      return again === values ? values : uncheckedForUndo([again])[0]!;
    }

    async function executeUndo(
      target: WriteTarget,
      entry: UndoEntry,
      prepared: PreparedRow[],
      context: WriteContext,
      /**
       * Whose undo it is. An undo is judged by what it LEAVES: inside the
       * transaction, the row it put back or changed back must be one the
       * person reaches, or all of it is rolled back. So a hand-over made by
       * mistake can be taken back (the row is theirs again once it is), and a
       * row somebody else was given since is not written by the one who had it.
       */
      rows: RowLimitContext | null = null,
    ): Promise<{ restored: unknown[]; written: WrittenRow[]; changed: { pk: Row; before: Row | null; record: Row | null; now?: Row | undefined }[]; children: UndoneRows[] }> {
      const { table } = target;
      const pkOf = (row: Row): Row => Object.fromEntries(entry.pkColumns.map((c) => [c, row[c]]));
      const conflict = (): never => {
        throw new ConflictError('Rows changed since the mutation — undo aborted.', 'CONFLICT', {
          code: 'UNDO_CONFLICT',
        });
      };
      /** The rows as they stand once the undo has written them, for the totals they feed, for after hooks and for whoever is told. */
      const standing: WrittenRow[] = [];
      const undo = async (tdb: Kysely<SourceDatabase>) => {
        await savesAs(tdb, 'again');
        const restored: unknown[] = [];
        /** `now`: the row as the undo left it, once all it moves is settled. */
        const written: { pk: Row; before: Row | null; record: Row | null; now?: Row | undefined }[] = [];
        const moved: UndoneRows[] = [];
        const theirs = async (pk: Row, action: RowAction): Promise<void> => {
          if (rows !== null && (await fetchVisible(rows, tdb, table, pk, action)) === undefined) conflict();
        };
        if (entry.action === 'delete') {
          // Restore rows with their ORIGINAL PKs.
          for (const [i, before] of entry.before.entries()) {
            const existing = await fetchByPk(tdb, table, pkOf(before));
            if (existing !== undefined) conflict();
            // As it was, but for a copy that always wins: taken again from its row as it is now.
            await insertRows(tdb, target.dialect, table, [await takenAgain(tdb, target, prepared[i]?.values ?? uncheckedForUndo([before])[0]!)]);
            await theirs(pkOf(before), 'update');
            restored.push(pkLabel(table, pkOf(before)));
            written.push({ pk: pkOf(before), before: null, record: null });
          }
          await writes.namedAgain({ ...target, db: tdb }, entry.before, entry.named ?? []);
          return { restored, written, moved };
        }
        if (entry.action === 'update') {
          const compareColumns = undoColumns(entry);
          for (let i = 0; i < entry.before.length; i += 1) {
            const before = entry.before[i] as Row;
            const after = entry.after[i] as Row;
            const pk = pkOf(before);
            const at = pkOf(after);
            const current = await undoing({ ...target, db: tdb }, at, 'update', context, prepared[i]?.values);
            if (current === undefined || !rowsEqual(current, after, compareColumns)) conflict();
            const restoreValues =
              prepared[i]?.values ??
              uncheckedForUndo([Object.fromEntries(compareColumns.map((c) => [c, before[c]]))])[0]!;
            // A change of hands taken back makes its code again: the one handed on stops working with it.
            const renewed = renewForUndo(await writes.codeRules(target), restoreValues, current!, { table, rights: target.rights });
            await withRenewRetry(tdb, target.dialect, renewed, (values) => updateRows(tdb, target.dialect, table, values as typeof restoreValues, at));
            await undoLinks(tdb, target, entry, before, conflict, rows);
            await undoChildren(tdb, target, entry, context, conflict, moved);
            await theirs(pk, 'update');
            restored.push(pkLabel(table, pk));
            written.push({ pk, before: current ?? null, record: null });
          }
          await settleUndone(moved, context);
          return { restored, written, moved };
        }
        // create undo: delete the inserted rows if untouched.
        for (const after of entry.after) {
          const pk = pkOf(after);
          const current = await undoing({ ...target, db: tdb }, pk, 'delete', context);
          if (current === undefined) continue; // already gone
          if (!rowsEqual(current, after, saidByPeople(target, after))) conflict();
          // The row they made, still theirs to change: one given to somebody else since is that person's to keep.
          await theirs(pk, 'update');
          /*
           * The link rows FIRST, in the same transaction: a parent deleted with
           * its links still pointing at it is either an orphan or a foreign-key
           * failure, and both are worse than the mistake being undone.
           */
          await undoLinks(tdb, target, entry, after, conflict, rows);
          // …and the child rows for the same reason, before the parent they
          // point at is gone.
          await undoChildren(tdb, target, entry, context, conflict, moved);
          // A message already written about the row made by mistake lets go of it, as of any row that goes.
          await deleteRows(tdb, table, pk, undefined, undefined, await releasedFor(target.connectionId, table.id));
          restored.push(pkLabel(table, pk));
          written.push({ pk, before: null, record: current });
        }
        await settleUndone(moved, context);
        return { restored, written, moved };
      };
      /*
       * One transaction with the totals the rows feed and the rows that follow
       * them, as a bulk edit's: an undo that cannot bring them along takes
       * nothing back, and can be tried again.
       */
      const outcome = await writes.inBatch(target, {
        rows: undoRows(entry).map((row) => (row.match === undefined ? { values: row.values } : { pk: row.match, values: row.values })),
        context,
        below: undoneBelow(target, target.table, entry.children),
        run: async (tdb) => {
          const done = await undo(tdb);
          for (const row of done.written) {
            const record = row.record ?? (await fetchByPk(tdb, table, row.pk));
            if (record !== undefined) standing.push({ record, before: row.before, left: (now) => void (row.now = now) });
          }
          return done;
        },
        written: () => [{ action: UNDO_WRITE[entry.action], rows: standing }],
      });
      return { restored: outcome.restored, written: standing, changed: outcome.written, children: outcome.moved };
    }

    // --- one by one (static segment) --------------------------------------------

    /*
     * ROWS WRITTEN ONE AT A TIME. A bulk edit writes its rows in one
     * transaction and cannot post; this writes each row as a save of its
     * own — its own locks, its own posting, its own refusal — and answers
     * what became of each. A refused row does not stop the next. Sequential,
     * so many rows, within so much time: the rows not reached answer
     * `NOT_RUN` and can be sent again. No undo token: each row's own way back
     * is its rule's.
     */
    app.post(
      '/data/:connectionId/:table/one-by-one',
      { schema: { params: dataTableParams, body: recordOneByOneBody, response: { 200: recordOneByOneReply } } },
      async (request) => {
        const creates = request.body.creates;
        const ctx = await contextFor(request, creates === undefined ? 'update' : 'create');
        const context = requestWriteContext(request, 'dashboard');
        const started = Date.now();
        const late = () => Date.now() - started > (deps.oneByOneBudgetMs ?? 25_000);
        type Result = { id?: unknown; index?: number; ok: boolean; data?: Row; postings?: PostingAnswer[]; error?: { code: string; message?: string; reason?: string; details?: unknown } };
        const results: Result[] = [];
        const refusedAs = async (caught: unknown): Promise<NonNullable<Result['error']>> => {
          // Anything that is not a refusal is a fault of the server's: the call fails as a whole.
          if (!(caught instanceof AppError)) throw caught;
          // A row's refusal leaves in the reply, not through the error hooks: what is left of a ledger's rows is for its readers here too,
          // and what a caller's role may not read of the table is left out as it is from a single save's refusal.
          await hideLedgerFigures(caught, wholeTableReader(meta, request));
          const error = await toldTo(ctx, caught);
          const reason = (error.details as { reason?: unknown } | undefined)?.reason;
          // A foreign key the database refused, to somebody who reaches only some rows: without the database's own sentence, as the error hook tells it.
          const details = ctx.rows !== null && error.code === 'FK_VIOLATION' ? { constraint: null, detail: null } : error.details;
          return { code: error.code, message: error.message, ...(typeof reason === 'string' ? { reason } : {}), ...(details === undefined ? {} : { details }) };
        };
        if (creates !== undefined) {
          for (const [index, sent] of creates.entries()) {
            if (late()) {
              results.push({ index, ok: false, error: { code: 'NOT_RUN' } });
              continue;
            }
            let madePerson: MadeStaffPerson | null = null;
            try {
              const values = allowlistValues(ctx, sent);
              await assertFileColumns(ctx, values);
              // Each new row is held to the caller's create limit, as a row made on its own is.
              await assertCreatable(request, ctx.connectionId, ctx.table, values);
              await judgeWrite(ctx, ctx.table.id, values, null);
              madePerson = await makeStaffPerson(request, ctx, values, context, undefined);
              let told: PostingAnswer[] | undefined;
              const inserted = await writes.create({
                target: ctx.target,
                values,
                // Each row is a write of its own: what one moved beside it is not read again by the next.
                context: { ...context },
                recheck: (final) => assertFileColumns(ctx, final),
                mapError: (error) => mapDbError(error, ctx.table),
                announce: async (row, written, posted) => {
                  told = postingAnswers(posted);
                  await afterMutation(request, ctx, 'create', recordRef(ctx, Object.fromEntries(ctx.table.primaryKey.map((c) => [c, row[c]]))), null, row);
                  await tellPostings(app, { connectionId: ctx.connectionId, view: ctx.view, postings: posted, origin: 'dashboard', request });
                  // The parent a new row moved (`moveOnCreate`).
                  await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: effectsOf(written), origin: 'bulk', request });
                },
              });
              const key = ctx.table.primaryKey.length === 1 ? inserted[ctx.table.primaryKey[0]!] : Object.fromEntries(ctx.table.primaryKey.map((c) => [c, inserted[c]]));
              const once = onceFor(ctx.connectionId, request.user?.id ?? null, [{ table: ctx.table, row: inserted }]);
              results.push({ index, id: key, ok: true, data: await toldRow(ctx, staffRow(ctx.dialect, inserted, ctx.readTable, ctx.unmasked)), ...(told === undefined ? {} : { postings: told }), ...(once === undefined ? {} : { once }) });
            } catch (error) {
              // A refused row takes back the person its walk-in made: a second try links the one it makes.
              if (madePerson !== null) await takeBackStaffPerson(request, madePerson);
              results.push({ index, ok: false, error: await refusedAs(error) });
            }
          }
        } else {
          // One `values` for every row: allow-listed once, and the state every row was seen in travels with each change.
          const values = withSeenState(ctx.table, allowlistValues(ctx, request.body.values ?? {}), request.body.from);
          await assertFileColumns(ctx, values);
          const limit = await updateLimitFor(request, ctx.connectionId, ctx.table.id);
          for (const id of request.body.ids ?? []) {
            if (late()) {
              results.push({ id, ok: false, error: { code: 'NOT_RUN' } });
              continue;
            }
            try {
              const pk = pkFromLoose(ctx.table, id);
              const before = await startRow(ctx, pk, 'update');
              if (before === undefined) throw new NotFoundError('Record not found.', { pk });
              assertWithinLimit(limit, ctx.table.id, values, before);
              assertMovedFrom(limit, ctx.table.id, before, values);
              await judgeWrite(ctx, ctx.table.id, values, before);
              const held = movedFromSeen(limit, before);
              const outcome = await writes.update({
                target: ctx.target,
                pk,
                // What the row was judged by is a condition of the change: it may not move on in between.
                values: held === null ? values : attachSeen(values, held),
                before,
                context: { ...context },
                recheck: (final) => assertFileColumns(ctx, final),
                mapError: (error) => mapDbError(error, ctx.table),
                ...withinReach(ctx, 'update'),
                announce: async (result) => {
                  await afterMutation(request, ctx, 'update', recordRef(ctx, pk), result.before, result.after);
                  await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: result.effects, origin: 'dashboard', request });
                  await tellPostings(app, { connectionId: ctx.connectionId, view: ctx.view, postings: result.postings, origin: 'dashboard', request });
                },
              });
              stillThere(ctx, outcome, pk);
              const told = postingAnswers(outcome.postings);
              results.push({ id, ok: true, ...(told === undefined ? {} : { postings: told }) });
            } catch (error) {
              results.push({ id, ok: false, error: await refusedAs(error) });
            }
          }
        }
        const notRun = results.filter((result) => result.error?.code === 'NOT_RUN').length;
        const done = results.filter((result) => result.ok).length;
        // The call itself, beside each row's own record of its change.
        await app.rbac.audit(request, {
          category: 'data',
          action: 'record.one-by-one',
          connectionId: ctx.connectionId,
          changes: { after: { table: ctx.table.id, form: creates === undefined ? 'change' : 'create', rows: results.length, done, refused: results.length - done - notRun, notRun } },
        });
        return { results, done, notRun };
      },
    );

    // --- bulk (static segment) --------------------------------------------------

    app.post(
      '/data/:connectionId/:table/bulk',
      { schema: { params: dataTableParams, body: recordBulkBody, response: { 200: recordBulkReply } } },
      async (request) => {
        const action = request.body.action;
        const ctx = await contextFor(request, action);
        // The state every row was seen in, when it names one, travels as a condition of each row's change.
        const values = action === 'update' ? withSeenState(ctx.table, allowlistValues(ctx, request.body.values ?? {}), request.body.from) : null;
        if (action === 'delete' && request.body.from !== undefined) throw new ValidationFailedError('A state seen goes with a change, not a delete.', { fields: { from: { code: 'not-allowed' } } });
        if (action !== 'delete' && request.body.reason !== undefined) throw new ValidationFailedError('A reason goes with a removal, not a change.', { fields: { reason: { code: 'not-allowed' } } });
        // Why the rows go, where the table asks: one reason for the batch, refused before any row is touched.
        const reason = action === 'delete' ? personReason(ctx.table, request.body.reason) : null;
        // One `values` for every row, so every column sent counts as a change.
        const limit = values === null ? null : await updateLimitFor(request, ctx.connectionId, ctx.table.id);
        if (values !== null) assertWithinLimit(limit, ctx.table.id, values);
        const context = requestWriteContext(request, 'bulk');
        const pks = request.body.ids.map((id) => pkFromLoose(ctx.table, id));
        /*
         * The rows out of the caller's reach leave the batch HERE, before a
         * hook runs for them, a refusal names them or a count is taken: each
         * answers `NOT_FOUND`, as a key that names no row does. Judged again
         * inside the transaction, where a row given away meanwhile joins them.
         */
        const out = new Set<number>();
        // The messages that name a removed row let go of it as it goes.
        const released = action === 'delete' ? await releasedFor(ctx.connectionId, ctx.table.id) : [];
        if (ctx.rows !== null) {
          for (const [i, pk] of pks.entries()) {
            const stored = await startRow(ctx, pk, action);
            if (stored === undefined) {
              out.add(i);
              continue;
            }
            // What the batch names, judged for each row before a hook reads anything through it; named by the row it was refused for.
            try {
              if (values !== null) await judgeWrite(ctx, ctx.table.id, values, stored);
              else await assertNoUnreachedChildren(ctx.rows, ctx.db, ctx.table.id, stored, released);
            } catch (error) {
              if (!(error instanceof AppError)) throw error;
              throw new AppError(error.statusCode, error.code, error.message, { ...(error.details as object), id: request.body.ids[i] });
            }
          }
        }
        /*
         * A delete the table's states refuse (a numbered invoice, a sent one's
         * lines) is refused straight away, naming the row, before any hook
         * runs or any row goes. The transaction below judges again.
         */
        if (action === 'delete' && tiedToStates(ctx.table)) {
          for (const [i, pk] of pks.entries()) {
            const row = out.has(i) ? undefined : await fetchByPk(ctx.db, ctx.table, pk);
            if (row === undefined) continue;
            const refused = await writes.deleteRefusal(ctx.target, context, [row]);
            if (refused !== null) throw new AppError(refused.statusCode, refused.code, refused.message, { ...(refused.details as object), id: request.body.ids[i] });
          }
        }
        // Before hooks for every row the caller reaches, before the transaction opens.
        const live = pks.map((pk, i) => ({ pk, i })).filter(({ i }) => !out.has(i));
        const readied = await writes.beforeEach(
          action,
          ctx.target,
          context,
          live.map(({ pk }) => ({ match: pk, values: values ?? {} })),
        );
        // By each id's own place in the request, as everything below names a row.
        const prepared: (typeof readied)[number][] = [];
        for (const [at, { i }] of live.entries()) prepared[i] = readied[at]!;
        /*
         * A bulk update sends ONE `values` object for every id, so a refused
         * value is a property of the request, not of a row: the whole thing
         * fails before the transaction opens and nothing is written. (A hook
         * may still have changed one row's values, so the row is named.)
         */
        for (const [i, row] of prepared.entries()) {
          if (row === undefined || row.issues === null) continue;
          throw new ValidationFailedError('Some values were refused.', {
            fields: row.issues,
            row: i,
            id: request.body.ids[i],
          });
        }
        const results: { id: unknown; ok: boolean; error?: string }[] = [];
        const beforeImages: Row[] = [];
        /** A changed row could not be read again: what the change moved is not known then. */
        let unread = false;
        /*
         * O7 — a bulk write fires record triggers, per row, bounded by this
         * route's own 1,000-id cap. Collected inside the transaction and
         * emitted after it commits: a rule must never see a row that a later
         * failure rolled back.
         */
        const events: { pk: Row; before: Row; after: Row | null }[] = [];
        // The rows the moves moved too (`states.effects`), announced once the batch commits.
        const effected: EffectWritten[] = [];
        // What each changed record agrees to be, judged on the row as changed.
        const agrees = action === 'update' ? await recordAgrees(ctx) : null;

        // Written with the totals and the followers they move (`inBatch`).
        const written = (): Parameters<typeof writes.afterEach>[3] =>
          events.map((event) => (action === 'delete' ? { record: event.before, before: null } : { record: event.after ?? event.before, before: event.before, left: (row) => void (event.after = row) }));
        const planned = live.map(({ pk, i }) => ({ pk, values: action === 'delete' ? undefined : prepared[i]?.values }));
        const changeRows = async (tdb: Kysely<SourceDatabase>): Promise<void> => {
          for (const [i, id] of request.body.ids.entries()) {
            const pk = pks[i] as Row;
            // Read holding it, and what the change works out worked out from it: another save may have been in between.
            const turn = out.has(i) ? undefined : await heldRow(ctx, tdb, { action, pk, values: prepared[i]!.values, context });
            const before = turn?.before;
            if (turn === undefined || before === undefined) {
              results.push({ id, ok: false, error: 'NOT_FOUND' });
              continue;
            }
            // A row the caller's update does not reach, by what it holds now: named, and nothing of the batch is kept.
            try {
              if (action === 'update') assertMovedFrom(limit, ctx.table.id, before, values ?? undefined);
              // …nor a person or a row it may not name, nor a delete that would take rows out of the caller's sight with it.
              if (action === 'update') await judgeWrite(ctx, ctx.table.id, values ?? {}, before, undefined, tdb);
              else await assertNoUnreachedChildren(ctx.rows, tdb, ctx.table.id, before, released);
            } catch (error) {
              throw new AppError((error as AppError).statusCode, (error as AppError).code, (error as AppError).message, { ...((error as AppError).details as object), id });
            }
            try {
              if (action === 'delete') {
                let gone = before;
                const count = await deleteRows(tdb, ctx.table, pk, undefined, { dialect: ctx.dialect, prepared: prepared[i]!.values }, released, undefined, (row) => void (gone = row));
                if (count === 0 && (await fetchByPk(tdb, ctx.table, pk)) === undefined) {
                  results.push({ id, ok: false, error: 'NOT_FOUND' });
                  continue;
                }
                beforeImages.push(gone);
                events.push({ pk, before: gone, after: null });
              } else {
                await updateRows(tdb, ctx.dialect, ctx.table, turn.values, pk);
                const after = await fetchByPk(tdb, ctx.table, pk);
                if (agrees !== null && after !== undefined) await agrees(tdb, after);
                if (after === undefined) unread = true;
                beforeImages.push(before);
                events.push({ pk, before, after: after ?? before });
                effected.push(...(guardOf(turn.values)?.effected ?? []));
              }
              results.push({ id, ok: true });
            } catch (error) {
              // A row the states refuse is named, like a refused value: one values object, one row that cannot take it.
              if (isStateRefusal(error)) throw new AppError((error as AppError).statusCode, (error as AppError).code, (error as AppError).message, { ...((error as AppError).details as object), id });
              // A record its agreement refuses: named, as a refused value is.
              if (error instanceof TreeCheckRefused) throw new ValidationFailedError(error.message, { ...((error.details as object | undefined) ?? {}), row: i, id });
              mapDbError(error, ctx.table);
            }
          }
        };
        try {
          await writes.inBatch(ctx.target, { rows: planned, context, run: changeRows, written: () => [{ action, rows: written() }] });
        } catch (error) {
          if (error instanceof AppError) throw error;
          mapDbError(error, ctx.table);
        }

        const okCount = results.filter((r) => r.ok).length;
        /*
         * Each row's files, as a row's own write moves them: a deleted row's go
         * to the bin (and come back with its undo), a changed row holds what it
         * names now and lets go of what it named.
         */
        const trashedFileIds: string[] = [];
        if (deps.files !== undefined) {
          for (const event of events) {
            const entity = recordRef(ctx, event.pk);
            if (action === 'delete') trashedFileIds.push(...(await trashRecordFiles(ctx, entity, event.before)));
            else await deps.files.reconcile({ connectionId: ctx.connectionId, table: ctx.table.id, entity, before: event.before, after: event.after, ruled: ruledBlocksOf(ctx.table.columns.values()) });
          }
        }
        const undoToken =
          okCount === 0
            ? null
            : await issueUndo(
                request,
                ctx,
                action,
                beforeImages,
                action === 'delete' ? [] : events.map((event) => event.after ?? event.before),
                action === 'update' && values !== null ? changedColumns(values, readied) : [],
                trashedFileIds,
                [],
                [],
                effected,
              );
        await app.rbac.audit(request, {
          category: 'data',
          action: `record.bulk-${action}`,
          connectionId: ctx.connectionId,
          changes: {
            after: { table: ctx.table.id, requested: request.body.ids.length, succeeded: okCount, ...(action === 'delete' || unread ? {} : columnsMoved(events)) },
            ...(action === 'delete' ? reasonEntry(ctx.table, reason) : {}),
          },
        });
        invalidateWidgetData(app, ctx.connectionId, ctx.table.id);
        // Each row changed, as a row's own write announces it: a kitchen's board sees a bulk menu edit as it sees one dish's.
        if (app.hasDecorator('realtime')) {
          for (const event of events) {
            publishWidgetDataStream(app.realtime, {
              connectionId: ctx.connectionId,
              table: ctx.table,
              type: action === 'delete' ? 'record.delete' : 'record.update',
              pk: event.pk,
              row: action === 'delete' ? event.before : event.after,
              ...(action === 'delete' ? {} : { before: event.before }),
            });
          }
        }
        await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: effected, origin: 'bulk', request });
        // Events, not the full helper: one operator action stays ONE audit row
        // and one counted publish (see `crud/after-record-write.ts`).
        for (const event of events) {
          await emitRecordEvent(app, {
            connectionId: ctx.connectionId,
            table: ctx.table,
            action: action === 'delete' ? 'delete' : 'update',
            entity: recordRef(ctx, event.pk),
            before: event.before,
            after: event.after,
            origin: 'bulk',
            ...(action === 'delete' ? { reason, by: actorOfRequest(request) } : {}),
          });
        }
        await writes.afterEach(action, ctx.target, context, written(), { settled: true });
        return { results, undoToken };
      },
    );

    // --- references preflight -----------------------------------------------------

    app.get(
      '/data/:connectionId/:table/:recordId/references',
      { schema: { params: dataRecordParams, response: { 200: referencesReply } } },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        const pk = parseRecordId(ctx.table, request.params.recordId);
        const row = await startRow(ctx, pk, 'read');
        if (row === undefined) throw new NotFoundError('Record not found.', { pk });
        return { references: await referenceCounts(ctx.db, ctx.view, ctx.table, pk, readerOf(request, ctx)) };
      },
    );

    /*
     * A RECORD'S HISTORY, for whoever reads the record: its own changes from
     * the audit log, newest first, without the columns the reader's role
     * does not read (nor a code no desk hands out), and without where they
     * came from (address, browser, request). The audit page stays Studio's;
     * this is what an app's own screens show beside a record (a box office's
     * order timeline).
     *
     * What a rule wrote to the record is a change of it too (a stamp a rule
     * set, a row a rule moved): listed with the rule's name as who did it,
     * cut to the reader exactly as a person's change is. Nothing else the
     * rules log about a record is listed (a run refused, a loop stopped).
     */
    app.get(
      '/data/:connectionId/:table/:recordId/history',
      { schema: { params: dataRecordParams, querystring: recordHistoryQuery, response: { 200: recordHistoryReply } } },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        const pk = parseRecordId(ctx.table, request.params.recordId);
        if ((await startRow(ctx, pk, 'read')) === undefined) throw new NotFoundError('Record not found.', { pk });
        await assertReadsHistory(request, ctx, pk);
        return historyOf(ctx, pk, request.query);
      },
    );

    /**
     * On a table that keeps its history to who names it (`table.history`),
     * the reader holds that right, for this row (`rbac/row-history.ts`): of a
     * row of the table when `pk` is given, else of the table at all.
     */
    async function assertReadsHistory(request: FastifyRequest, ctx: DataContext, pk?: Row): Promise<void> {
      if (ctx.table.table.history !== 'named') return;
      if (!(await request.can(historyPermission(ctx.connectionId, ctx.table.id)))) throw historyRefused();
      if (pk !== undefined && (await startRow(ctx, pk, 'history')) === undefined) throw historyRefused();
    }

    /*
     * A RECORD'S ENTRIES, as its reader may read them: the history route's
     * answer, and a removed row's (read through a row it linked to). The
     * columns whose earlier values only the audit log keeps
     * (`column.history: "audit"`) are left out of every before and after:
     * the audit page, the install's owner's, keeps them.
     */
    async function historyOf(ctx: DataContext, pk: Row, query: { limit: number; cursor?: string | undefined }) {
        const keys = auditEntityKeyOf(recordRef(ctx, pk));
        let q = meta.db
          .selectFrom('adminium_audit_log')
          .select(['id', 'createdAt', 'actorKind', 'actorLabel', 'action', 'changes'])
          .where((eb) => eb.or([eb('category', '=', 'data'), eb.and([eb('category', '=', 'automation'), eb('action', 'in', RULE_RECORD_ACTIONS)])]))
          .where('connectionId', '=', ctx.connectionId)
          .where('entityTable', '=', keys.entityTable)
          .where('entityId', '=', keys.entityId);
        const { limit, cursor } = query;
        if (cursor !== undefined) {
          // `cursorText` decodes the cursor itself (and refuses one that holds U+0000).
          const decoded = cursorText(cursor) ?? '';
          const at = Number(decoded.slice(0, decoded.indexOf(':')));
          const id = decoded.slice(decoded.indexOf(':') + 1);
          if (!Number.isFinite(at) || id === '') throw new ValidationFailedError('Malformed pagination cursor.', { cursor });
          q = q.where((eb) => eb.or([eb('createdAt', '<', at), eb.and([eb('createdAt', '=', at), eb('id', '<', id)])]));
        }
        const rows = await q.orderBy('createdAt', 'desc').orderBy('id', 'desc').limit(limit + 1).execute();
        const page = rows.slice(0, limit);
        const last = page.at(-1);
        const image = (value: unknown) =>
          typeof value === 'object' && value !== null && !Array.isArray(value) ? readableImage(ctx.readView, ctx.table.id, withoutEarlierValues(ctx.table, value as Row)) : value;
        /*
         * A change of the record's links keeps the keys it linked to. For a
         * reader who reaches only some rows of the linked table, the keys of
         * the rows out of their reach are left out, as the record's own list
         * of links leaves them out.
         */
        const reachedOf = new Map<string, Set<string> | null>();
        const linkKeys = async (side: unknown): Promise<unknown> => {
          const held = side as { relation?: unknown; keys?: unknown } | null;
          if (ctx.rows === null || held === null || typeof held !== 'object' || typeof held.relation !== 'string' || !Array.isArray(held.keys)) return side;
          const resolution = resolveLink(ctx.view, ctx.table, held.relation);
          // A link that is no longer one: nothing says which table its keys were of, so none is shown.
          if (!resolution.ok) return { ...held, keys: [] };
          const { link } = resolution;
          const keys = held.keys.map((key) => String(key));
          const cached = reachedOf.get(`${held.relation}|${keys.join(',')}`);
          const reached = cached ?? (await reachedKeys(ctx.rows, ctx.db, link.target.id, link.targetKeyColumn, keys));
          reachedOf.set(`${held.relation}|${keys.join(',')}`, reached);
          return { ...held, keys: keys.filter((key) => reached.has(key)) };
        };
        const shown: Record<string, unknown>[] = [];
        for (const row of page) {
          const changes = parseJsonColumn(row.changes) as Record<string, unknown> | null;
          shown.push(changes !== null && row.action === 'record.links' ? { ...changes, ...('before' in changes ? { before: await linkKeys(changes['before']) } : {}), ...('after' in changes ? { after: await linkKeys(changes['after']) } : {}) } : (changes as Record<string, unknown>));
        }
        return {
          entries: page.map((row, at) => {
            const changes = shown[at] as Record<string, unknown> | null;
            return {
              id: row.id,
              createdAt: Number(row.createdAt),
              actorKind: row.actorKind,
              actorLabel: row.actorLabel,
              action: row.action,
              changes:
                changes === null
                  ? null
                  : { ...changes, ...('before' in changes ? { before: image(changes['before']) } : {}), ...('after' in changes ? { after: image(changes['after']) } : {}) },
            };
          }),
          nextCursor: rows.length > limit && last !== undefined ? Buffer.from(`${String(last.createdAt)}:${last.id}`, 'utf8').toString('base64url') : null,
        };
    }

    /*
     * A RECORD'S REMOVED CHILDREN (`table.removal.history`): the rows of a
     * table that linked to this record and were removed, read only through a
     * record the reader reads NOW, and only by a reader the child table's own
     * grants let read it: its read permission, its row limit (judged on the
     * row as it was) and the columns their role reads, as a live read is
     * held to them. Never a private table's, never a table that keeps none:
     * answered as a table that keeps none. A removed contact of a table that
     * does not opt in is read by nobody, through anything.
     *
     * …/removed/:childTable lists them, newest first, with who removed each,
     * when and why; …/removed/:childTable/:childId/history is one of them's
     * own history, as the record's history route answers a live one.
     */
    async function removedReading(request: FastifyRequest) {
      const params = request.params as { recordId: string; childTable: string };
      const parent = asReader(await contextFor(request, 'read'));
      const pk = parseRecordId(parent.table, params.recordId);
      const parentRow = await startRow(parent, pk, 'read');
      if (parentRow === undefined) throw new NotFoundError('Record not found.', { pk });
      const child = asReader(await contextFor(request, 'read', params.childTable));
      if (!keepsRemoved(child.table)) throw new NotFoundError('This table keeps no removed rows.', { table: child.table.id });
      const linked = parent.view.model.relations.some((relation) => relation.through === null && relation.from.tableId === child.table.id && relation.to.tableId === parent.table.id);
      if (!linked) throw new NotFoundError('That table does not link to this one.', { table: child.table.id });
      // That a row was removed, when, why and by whom is its history.
      await assertReadsHistory(request, child);
      return { parent, child, links: linksNaming(parent.view, child.table, parent.table, parentRow) };
    }

    app.get(
      '/data/:connectionId/:table/:recordId/removed/:childTable',
      { schema: { params: removedChildParams, querystring: removedChildrenQuery, response: { 200: removedChildrenReply } } },
      async (request) => {
        const { parent, child, links } = await removedReading(request);
        const { limit, cursor } = request.query;
        let before: { removedAt: number; id: string } | undefined;
        if (cursor !== undefined) {
          const decoded = cursorText(cursor) ?? '';
          const at = Number(decoded.slice(0, decoded.indexOf(':')));
          const id = decoded.slice(decoded.indexOf(':') + 1);
          if (!Number.isFinite(at) || id === '') throw new ValidationFailedError('Malformed pagination cursor.', { cursor });
          before = { removedAt: at, id };
        }
        const repo = removedRowsRepo(meta);
        const shown: { key: string; removedAt: number; actorKind: string; actorLabel: string; reason: string | null; via: string; row: Row }[] = [];
        let more = false;
        let last: { removedAt: number; id: string } | undefined;
        // A row the reader's limit does not reach is passed over: read on until the page is full or the list ends.
        for (let round = 0; round < 20 && shown.length <= limit; round += 1) {
          const batch = await repo.listUnder({ connectionId: child.connectionId, entityTable: child.table.id, parentTable: parent.table.id, links, limit: limit + 1, before });
          for (const row of batch) {
            if (!(await reachesRemoved(child.rows, child.db, child.table, row.image))) continue;
            if (shown.length === limit) {
              more = true;
              break;
            }
            shown.push({ key: row.entityId, removedAt: row.removedAt, actorKind: row.actorKind, actorLabel: row.actorLabel, reason: row.reason, via: row.via, row: shownRemoved(child.readView, child.table, row.image) });
            last = { removedAt: row.removedAt, id: row.id };
          }
          if (more || batch.length <= limit) break;
          const end = batch.at(-1)!;
          before = { removedAt: end.removedAt, id: end.id };
        }
        return {
          removed: shown,
          nextCursor: more && last !== undefined ? Buffer.from(`${String(last.removedAt)}:${last.id}`, 'utf8').toString('base64url') : null,
        };
      },
    );

    app.get(
      '/data/:connectionId/:table/:recordId/removed/:childTable/:childId/history',
      { schema: { params: removedChildRecordParams, querystring: recordHistoryQuery, response: { 200: recordHistoryReply } } },
      async (request) => {
        const { parent, child, links } = await removedReading(request);
        const childPk = parseRecordId(child.table, request.params.childId);
        const kept = await removedRowsRepo(meta).findUnder({ connectionId: child.connectionId, entityTable: child.table.id, entityId: pkLabel(child.table, childPk), parentTable: parent.table.id, links });
        // Not removed from under this record, or not a row the reader's read of its table would reach: as a row that is not there.
        if (kept === null || !(await reachesRemoved(child.rows, child.db, child.table, kept.image))) throw new NotFoundError('Record not found.', { pk: childPk });
        return historyOf(child, childPk, request.query);
      },
    );

    // --- a person the desk links by address ------------------------------------

    /*
     * THE DESK LINKS A BOOKING TO A PERSON ONLY WHEN IT PICKS ONE. A staff
     * write never finds a guest by the address typed into it: a typo would
     * hand a real guest's stay to a stranger's account. The desk looks the
     * address up (an ordinary read of the people table), sees the match, and
     * — when it confirms it, or asks for a new person — calls this: the one
     * find-or-make every public create uses (trimmed, lower case, one person
     * per address, the same checks and grants), holding the right to add
     * people to the table. The answer says whether the person was already
     * there: the desk is not a stranger.
     */
    app.post(
      '/data/:connectionId/:table/person',
      {
        config: { audit: audited('rbac') },
        schema: {
          params: dataTableParams,
          body: findPersonBody,
          response: { 200: findPersonReply },
        },
      },
      async (request) => {
        // Whether an address is on file, and whose key it is, is a read of the table: a desk that may only add people is told neither.
        await contextFor(request, 'read');
        const ctx = await contextFor(request, 'create');
        // The table's own sign-in by address names the column a person is found by; the entries that make people by it, what a new one is filled with.
        let email: string | undefined;
        const definitions = (await publicEndpointsRepo(meta).listByConnection(ctx.connectionId)).flatMap((stored) => {
          const parsed = parseDefinition(stored.definition);
          return parsed.ok ? [parsed.definition] : [];
        });
        for (const definition of definitions) {
          if (definition.source === ctx.table.id && definition.identity?.strategy === 'email-link') email = definition.identity.email;
        }
        if (email === undefined) throw new NotFoundError('Nobody is found by address in this table.', { table: ctx.table.id });
        // Finding by an address is a read of it: a role that does not read the address column is told nothing by it.
        if (ctx.readTable.columns.get(email)?.unreadable === true) ctx.readView.column(ctx.readTable, email);
        if (!plausibleAddress(request.body.email)) throw new ValidationFailedError('That is not an address.', { fields: { [email]: { code: 'format' } } });
        const fillable = new Set<string>();
        for (const definition of definitions) {
          const finds = definition.find_or_create;
          const people = finds === undefined ? undefined : definitions.find((other) => other.path === `/${finds.identity_ref}`);
          if (finds !== undefined && people?.source === ctx.table.id) for (const column of Object.keys(finds.fill ?? {})) fillable.add(column);
        }
        fillable.delete(email);
        // Only the details a new person is made with — never its key, a secret, a stamp or its address.
        const asked = request.body.fill ?? {};
        const refusedFill = Object.keys(asked).filter((column) => !fillable.has(column));
        if (refusedFill.length > 0) {
          throw new ValidationFailedError('Only the details a new person is made with may be filled.', { fields: Object.fromEntries(refusedFill.map((column) => [column, { code: 'not-fillable' }])) });
        }
        const fill = Object.keys(asked).length === 0 ? {} : allowlistValues(ctx, asked);
        // (Asked alike for an address on file and a new one: the address itself is given.)
        await assertCreatable(request, ctx.connectionId, ctx.table, fill, [email]);
        await judgeWrite(ctx, ctx.table.id, fill, null);
        const context = requestWriteContext(request, 'dashboard');
        const rights = privilegesOf(await manager.tablePrivilegesById(ctx.connectionId), ctx.table.id);
        // On MySQL the address's lock is taken before the transaction, as a guest's create takes it.
        const once = () =>
          withNamedLocks(ctx.target, personLocks(ctx.target, ctx.table.id, request.body.email), (tdb) =>
            resolvePerson({ writes, identity: { ...ctx.target, db: tdb, rights }, email: email!, address: request.body.email, fill, context }),
          );
        let person;
        try {
          try {
            person = await once();
          } catch (error) {
            // Made by another writer a moment ago: found this time.
            if (!(error instanceof PersonRaced)) throw error;
            person = await once();
          }
        } catch (error) {
          if (error instanceof PersonRefused) throw new ValidationFailedError('Some values were refused.', { fields: { [error.column]: { code: error.reason } } });
          if (error instanceof PersonTableUnusable) throw new ValidationFailedError(error.message, { table: ctx.table.id });
          if (error instanceof PersonRaced) throw writeConflict();
          throw mapDbError(error, ctx.table);
        }
        if (person.made !== null) {
          const pk = Object.fromEntries(ctx.table.primaryKey.map((c) => [c, person.made![c]]));
          await afterMutation(request, ctx, 'create', recordRef(ctx, pk), null, person.made);
        }
        if (person.link === null) throw new ValidationFailedError('That address only looks like one on file: pick the person instead.', { fields: { [email]: { code: 'look-alike' } } });
        /*
         * The match is made over every row: a search held to the caller's own
         * rows would make a second person with an address somebody already
         * has. But a person the caller does not reach is not handed to them:
         * the answer is the one for an address that only looks like one on
         * file — nothing made, no key.
         */
        if (person.made === null && ctx.rows !== null && (await startRow(ctx, { [ctx.table.primaryKey[0]!]: person.link }, 'read')) === undefined) {
          throw new ValidationFailedError('That address only looks like one on file: pick the person instead.', { fields: { [email]: { code: 'look-alike' } } });
        }
        return { data: { key: person.link, found: person.made === null } };
      },
    );

    /*
     * A ROW STAFF MAKE FOR SOMEBODY NEW (`publicAccess[].identity.staff`): a
     * walk-in typed in on the dashboard's own form, with an address and no
     * person picked. When nobody has that address, a person is made with it,
     * through the same find-or-make as above, and the row is linked to them.
     * An address somebody already has links nobody, as above: a typo must
     * never hand a stranger's account the row, so the desk picks a known
     * person itself. Asked only of a caller who may read and add people.
     */
    async function makeStaffPerson(request: FastifyRequest, ctx: DataContext, values: Row, context: WriteContext, repeated: string | undefined): Promise<MadeStaffPerson | null> {
      const rule = await staffPersonRuleOf(meta, ctx.view, ctx.table.id);
      if (rule === null || repeated === rule.email || repeated === rule.link) return null;
      const linked = values[rule.link];
      if (linked !== null && linked !== undefined && linked !== '') return null;
      const typed = values[rule.email];
      if (!plausibleAddress(typed)) return null;
      const people = rule.people;
      const may = (action: string) => request.can(`table:${ctx.connectionId}:${people.id}:${action}`);
      if (!(await may('read')) || !(await may('create'))) return null;
      // Somebody has it, or something like it: nobody is linked.
      const onFile = await ctx.db
        .selectFrom(people.id as never)
        .select(sql.ref(rule.address).as('address'))
        .where(sql`lower(trim(${sql.ref(rule.address)}))`, '=', normaliseAddress(typed) as never)
        .limit(1)
        .executeTakeFirst();
      if (onFile !== undefined) return null;
      // The people table's context is a side errand: the request's reply and refusals stay the row's own.
      const ownLimited = limitedOf.get(request);
      const ownReaders = readersOf.get(request);
      const peopleCtx = await contextFor(request, 'create', people.id);
      if (ownLimited === undefined) limitedOf.delete(request);
      else limitedOf.set(request, ownLimited);
      if (ownReaders === undefined) readersOf.delete(request);
      else readersOf.set(request, ownReaders);
      const fill = staffPersonFill(rule, values);
      await assertCreatable(request, peopleCtx.connectionId, peopleCtx.table, { ...fill, [rule.address]: typed });
      const rights = privilegesOf(await manager.tablePrivilegesById(ctx.connectionId), people.id);
      let person;
      try {
        person = await withNamedLocks(peopleCtx.target, personLocks(peopleCtx.target, people.id, typed), (tdb) =>
          resolvePerson({ writes, identity: { ...peopleCtx.target, db: tdb, rights }, email: rule.address, address: typed, fill, context }),
        );
      } catch (error) {
        // Refused, or made by another writer a moment ago: the row is saved as it was sent, with nobody linked.
        if (error instanceof PersonRefused || error instanceof PersonTableUnusable || error instanceof PersonRaced) return null;
        throw mapDbError(error, people);
      }
      // Found after all (another writer made them first): a known person is the desk's to pick.
      if (person.made === null) return null;
      const pk = Object.fromEntries(people.primaryKey.map((c) => [c, person.made![c]]));
      // Announced once the row is saved, or taken back if it is refused (the hook above).
      const made: MadeStaffPerson = { ctx: peopleCtx, pk, row: person.made };
      madeFor.set(request, [...(madeFor.get(request) ?? []), made]);
      values[rule.link] = person.link;
      await judgeWrite(ctx, ctx.table.id, { [rule.link]: person.link }, null);
      return made;
    }

    /** A walk-in's person whose row was saved: announced as any row made on the dashboard. */
    async function announceStaffPerson(request: FastifyRequest, made: MadeStaffPerson): Promise<void> {
      await afterMutation(request, made.ctx, 'create', recordRef(made.ctx, made.pk), null, made.row);
    }

    /**
     * A walk-in's person whose row was refused: removed again, never having
     * been announced. One somebody linked in the moment between (a guest's
     * booking by the same address) is kept, and announced as made.
     */
    async function takeBackStaffPerson(request: FastifyRequest, made: MadeStaffPerson): Promise<void> {
      const held = madeFor.get(request);
      if (held !== undefined) madeFor.set(request, held.filter((one) => one !== made));
      try {
        await deleteRows(made.ctx.db, made.ctx.table, made.pk);
      } catch {
        await announceStaffPerson(request, made);
      }
    }

    // --- a person's code lock -----------------------------------------------------

    /**
     * The subjects a row is counted under when people find themselves by it:
     * one per public identity on this table, by that identity's own column —
     * the same as the claim route writes (`subjectOf`), whichever key or
     * endpoint the person came through.
     */
    async function claimSubjectsOf(ctx: DataContext, row: Row): Promise<{ rows: string[]; addresses: string[] }> {
      const subjects = new Set<string>();
      const addresses = new Set<string>();
      for (const stored of await publicEndpointsRepo(meta).listByConnection(ctx.connectionId)) {
        const parsed = parseDefinition(stored.definition);
        if (!parsed.ok || parsed.definition.source !== ctx.table.id || parsed.definition.identity === undefined) continue;
        const identity = parsed.definition.identity;
        const column = identity.column;
        if (row[column] !== undefined && row[column] !== null) subjects.add(subjectOf(ctx.connectionId, ctx.table.id, column, row[column]));
        // Signed in by an emailed link: the code path's lock is kept by the address, as the public side counts it.
        const email = identity.email === undefined ? undefined : row[identity.email];
        if (identity.verify === 'email-link' && typeof email === 'string' && deps.secret !== undefined) {
          addresses.add(linkSubject(hashAddress(addressKey(deps.secret), email)));
        }
      }
      return { rows: [...subjects], addresses: [...addresses] };
    }

    /*
     * The desk sees whether a person is locked out of the emailed code (too
     * many wrong codes today — perhaps someone else guessing), and lifts it
     * once they have checked who is asking. Reading needs the table's read;
     * lifting needs its update, like any change to the person's record.
     */
    app.get(
      '/data/:connectionId/:table/:recordId/claim-lock',
      { schema: { params: dataRecordParams, response: { 200: claimLockReply } } },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        const pk = parseRecordId(ctx.table, request.params.recordId);
        const row = await startRow(ctx, pk, 'read');
        if (row === undefined) throw new NotFoundError('Record not found.', { pk });
        const since = Date.now() - DAY_MS;
        let failures = 0;
        const { rows, addresses } = await claimSubjectsOf(ctx, row);
        for (const subject of rows) failures = Math.max(failures, await publicChallengesRepo(meta).failuresSince(subject, since));
        for (const subject of addresses) failures = Math.max(failures, await publicChallengesRepo(meta).dailyTries(subject));
        return { locked: failures >= PERSON_FAILURES_DAY, failures };
      },
    );

    app.delete(
      '/data/:connectionId/:table/:recordId/claim-lock',
      { config: { audit: audited('rbac') }, schema: { params: dataRecordParams, response: { 200: claimLockClearedReply } } },
      async (request) => {
        const ctx = await contextFor(request, 'update');
        const pk = parseRecordId(ctx.table, request.params.recordId);
        const row = await startRow(ctx, pk, 'update');
        if (row === undefined) throw new NotFoundError('Record not found.', { pk });
        let cleared = 0;
        const { rows, addresses } = await claimSubjectsOf(ctx, row);
        for (const subject of [...rows, ...addresses]) cleared += await publicChallengesRepo(meta).clearSubject(subject);
        await app.rbac.audit(request, {
          category: 'data',
          action: 'public.claim.lock.clear',
          connectionId: ctx.connectionId,
          entity: recordRef(ctx, pk),
          changes: { after: { cleared } },
        });
        return { cleared };
      },
    );

    // --- a shared link's code, made again ------------------------------------------

    /*
     * "Make a new link": a fresh code in a column Adminium fills with one (a
     * handover page's share token). Nobody types a code — not the desk, not
     * an import — so this is the one way to change it, and the old link
     * stops opening anything at the next request made with it. No undo: the
     * old secret never comes back.
     */
    app.post(
      '/data/:connectionId/:table/:recordId/regenerate-code',
      {
        config: { audit: audited('rbac') },
        schema: { params: dataRecordParams, body: regenerateCodeBody, response: { 200: recordMutationReply } },
      },
      async (request) => {
        const ctx = await contextFor(request, 'update');
        const pk = parseRecordId(ctx.table, request.params.recordId);
        const column = request.body.column;
        const rule = ctx.table.table.columns.find((candidate) => candidate.name === column)?.code;
        if (rule === undefined) throw new ValidationFailedError('This column holds no code Adminium makes.', { column });
        assertWithinLimit(await updateLimitFor(request, ctx.connectionId, ctx.table.id), ctx.table.id, { [column]: '' }, {});
        // A code the caller's role does not read is not theirs to make again, unless their update names it.
        if (ctx.readTable.columns.get(column)?.unreadable === true && !ctx.hiddenWritable.has(column)) ctx.readView.column(ctx.readTable, column);
        const before = await startRow(ctx, pk, 'update');
        if (before === undefined) throw new NotFoundError('Record not found.', { pk });
        assertMovedFrom(await updateLimitFor(request, ctx.connectionId, ctx.table.id), ctx.table.id, before, { [column]: '' });
        // A server action: the one writer whose value for a code column is taken.
        const context: WriteContext = { ...requestWriteContext(request, 'dashboard'), origin: 'action' };
        // (A code of a column that may not start with some words is made around them, as a new row's is.)
        const avoid = (await writes.codeRules(ctx.target)).find((code) => code.column === column)?.avoid;
        for (let attempt = 0; ; attempt += 1) {
          try {
            const outcome = await writes.update({
              target: ctx.target,
              pk,
              values: { [column]: generateCode(rule.prefix ?? '', rule.length, avoid) },
              before,
              context,
              ...withinReach(ctx, 'update'),
              announce: async (result) => {
                await afterMutation(request, ctx, 'update', recordRef(ctx, pk), result.before, result.after);
              },
            });
            stillThere(ctx, outcome, pk);
            const data = staffRow(ctx.dialect, outcome.after ?? before, ctx.readTable, ctx.unmasked);
            // The new code goes back only to a caller who may read the table: one who may only
            // change it made a new link, and is not handed it (nor any other code of the row).
            if (!(await request.can(`table:${ctx.connectionId}:${ctx.table.id}:read`))) {
              for (const name of codeColumnsOf(ctx.table)) delete data[name];
            }
            return { data, undoToken: null };
          } catch (error) {
            // Another row holds the same code: made again, a few times at most.
            if (!isUniqueViolation(error) || attempt >= 2) mapDbError(error, ctx.table);
          }
        }
      },
    );

    // --- single record --------------------------------------------------------------

    app.get(
      '/data/:connectionId/:table/:recordId',
      {
        schema: { params: dataRecordParams, querystring: recordGetQuery, response: { 200: recordReply } },
      },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        const pk = parseRecordId(ctx.table, request.params.recordId);
        const logged = ctx.table.table.readLog !== undefined;
        const row = await startRow(logged ? { ...ctx, rows: throughLoggedDoor(ctx.rows, ctx.table.id) } : ctx, pk, 'read');
        if (row === undefined) throw new NotFoundError('Record not found.', { pk });
        if (logged) await logOpens(meta, request, [openOfStoredRow(ctx.connectionId, ctx.table, row, 'record')]);
        let data = staffRow(ctx.dialect, row, ctx.readTable, ctx.unmasked);
        const { lookups, measures, fields } = await projectionsFor(request, ctx, request.query);
        if (lookups.length > 0) {
          const fetched = await fetchLookupValues(ctx.db, ctx.table, pk, lookups);
          data = applyLookupMask([{ ...data, ...fetched.values }], fetched.lookups)[0] as Row;
        }
        if (measures.length > 0) {
          const values = await fetchMeasureValues(ctx.db, ctx.table, pk, measures);
          data = applyMeasureMask([{ ...data, ...values }], measures)[0] as Row;
        }
        // The fourth stage, in the same position the list runs it: after the
        // whole masking chain, so list and record answer the same numbers and
        // the same markers for the same row.
        data = applyDerivedFields([data], fields)[0] as Row;
        if (request.query.include === 'inboundCounts') {
          return { data, inboundCounts: await referenceCounts(ctx.db, ctx.view, ctx.table, pk, readerOf(request, ctx)) };
        }
        return { data };
      },
    );

    /**
     * The records one relation links this record to.
     *
     * Two reads rather than a join: the link table answers which keys, the
     * target answers what they are called, and the target's own masking policy
     * is applied to the second read exactly as it would be to a list. A join
     * would have to re-derive that policy for aliased columns.
     *
     * `name` and `detail` are the FIELD's settings, sent by the caller and
     * resolved through the allowlist like any other column — which is what
     * keeps a masked column out of a picker label.
     */
    /*
     * WHICH INSTANTS ARE ALREADY TAKEN — one read per visible month, behind a
     * calendar control. It is a READ of the same table under the same grant,
     * so it hangs here rather than anywhere new: `contextFor` is the whole of
     * its authorization, and the leaf owns everything else.
     */
    app.get(
      '/data/:connectionId/:table/availability',
      {
        schema: {
          params: dataTableParams,
          querystring: availabilityQuery,
          response: { 200: availabilityReply },
        },
      },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        // Answered over every row where a rule takes the times, so it would read past the log.
        if (ctx.table.table.readLog !== undefined) assertNotPrivate(ctx.table, 'no calendar reads its times');
        const query = request.query;
        const { exclude: excludeId, ...rest } = query;
        const columns = availabilityColumns(ctx.view, ctx.table, rest, ctx.unmasked);
        /*
         * WHICH TIMES ARE TAKEN is asked of every row only where it is the
         * table's own rule that takes them: a booking or a limit it declares,
         * over the columns that rule counts by. A calendar that showed a
         * colleague's slot as free would offer a time the save then refuses.
         * Any other date column of a table the asker reads in part — when a
         * deal is due to close, whose it is — is read over their rows.
         */
        const whole = availabilityIsOfRule(ctx.table, columns);
        // A row to leave out is one the asker reaches: asked with and without a colleague's key, the two answers would give its time away.
        const named = excludeId === undefined ? undefined : parseRecordId(ctx.table, excludeId);
        const exclude = named === undefined || (ctx.rows !== null && (await startRow(ctx, named, 'read')) === undefined) ? undefined : named;
        return await readAvailability(
          ctx.db,
          ctx.dialect,
          ctx.table,
          columns,
          {
            ...rest,
            ...(exclude === undefined ? {} : { exclude }),
          },
          whole ? null : rowTestOf(ctx.rows, ctx.table.id, 'read'),
        );
      },
    );

    /*
     * FREE TIMES FOR THE DESK — the booking rule's own answer, from the same
     * day-read the write path's guard runs, so the day sheet's open slots,
     * "next free times" and a waiting list's fits are the times a booking
     * would take. Behind the table's read grant like the read above.
     */
    app.get(
      '/data/:connectionId/:table/booking-slots',
      {
        schema: {
          params: dataTableParams,
          querystring: bookingSlotsQuery,
          response: { 200: bookingSlotsReply },
        },
      },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        const booking = ctx.table.table?.booking;
        if (booking === undefined) throw new NotFoundError('This table books no one.', { table: ctx.table.id });
        const query = request.query;
        const oneDay = query.date !== undefined;
        if (oneDay === (query.from !== undefined) || (query.from !== undefined) !== (query.days !== undefined)) {
          throw new ValidationFailedError('Ask for one date, or a from date with a number of days.', {});
        }
        const timezone = (await connectionTenantConfig(meta, ctx.connectionId))?.timezone ?? 'UTC';
        const target = { connectionId: ctx.connectionId, table: ctx.table, db: ctx.db, dialect: ctx.dialect, timezone, origin: 'dashboard' as const };
        // A booking to leave out is one the asker reaches: a colleague's key, left out, would show which slot is theirs.
        const leaveOut = query.exclude === undefined ? null : parseRecordId(ctx.table, query.exclude);
        const excluded = leaveOut === null || (ctx.rows !== null && (await startRow(ctx, leaveOut, 'read')) === undefined) ? null : leaveOut;
        const input = {
          kind: query.kind,
          resource: query.resource ?? 'any',
          isPublic: false,
          excludePk: excluded === null ? null : ctx.table.primaryKey.map((key) => String(excluded[key] ?? '')).join('|'),
          now: new Date(),
        };
        const minutes = await kindMinutes(booking, target, query.kind);
        if (minutes === null) throw new ValidationFailedError('That kind has no length to book.', { kind: query.kind });
        return {
          data: oneDay
            ? (await bookingSlots(booking, target, query.date!, minutes, input)).slots
            : await bookingDays(booking, target, query.from!, query.days!, minutes, input),
        };
      },
    );

    /*
     * HOW OFTEN ONLINE BOOKING HIT ITS HOURLY LIMIT, for the desk's "Needs you":
     * minutes of the last hour with a refused create. A count of the
     * whole table, so a reader limited to their own rows is told nothing.
     */
    app.get(
      '/data/:connectionId/:table/public-cap-reached',
      { schema: { params: dataTableParams, response: { 200: publicCapReachedReply } } },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        if (rowTestOf(ctx.rows, ctx.table.id, 'read') !== null) return { data: { lastHour: 0 } };
        const subject = capReachedSubject(ctx.connectionId, ctx.table.id);
        return { data: { lastHour: await publicChallengesRepo(meta).sentSince(subject, Date.now() - 3_600_000, CAP_REACHED_PURPOSE) } };
      },
    );

    /*
     * A LIMIT'S COUNTS FOR THE DESK — size, taken, held and left per pool
     * (`crud/capacity/counts.ts`). Behind the table's read grant like the
     * reads above.
     */
    app.get(
      '/data/:connectionId/:table/capacity-counts',
      { schema: { params: dataTableParams, querystring: capacityCountsQuery, response: { 200: capacityCountsReply } } },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        if ((ctx.table.table?.capacityRules?.length ?? 0) === 0) throw new NotFoundError('This table keeps no limit.', { table: ctx.table.id });
        // Counts are made of the rule's columns (its dates, its states, its pools' sizes): refused, as a masked column, to a role that may not read one.
        refuseHiddenIn(ctx.view, ctx.table.table?.capacityRules?.[Number(request.query.rule ?? 0)] ?? ctx.table.table?.capacityRules);
        const timezone = (await connectionTenantConfig(meta, ctx.connectionId))?.timezone ?? 'UTC';
        const { ids, values, ...rest } = request.query;
        const list = (text: string) => text.split(',').map((item) => item.trim()).filter((item) => item !== '');
        // The tables the counts read beyond this one (the pools' rows), and a column asked under, as the asker may read them.
        const access = {
          table: async (tableId: string) => {
            const permission = `table:${ctx.connectionId}:${tableId}:read`;
            if (!(await request.can(permission))) throw new ForbiddenError('You do not have access to this table.', 'TABLE_FORBIDDEN', { permission });
          },
          column: async (table: ResolvedTable, name: string) => {
            ctx.view.readableColumn(table, name, await canReadPii(request, ctx.connectionId, table.id));
          },
          rows: ctx.rows,
        };
        const answer = await capacityCounts(
          { connectionId: ctx.connectionId, view: ctx.view, table: ctx.table, db: ctx.db, dialect: ctx.dialect, timezone },
          { ...rest, ...(ids === undefined ? {} : { ids: list(ids) }), ...(values === undefined ? {} : { values: list(values) }) },
          new Date(),
          access,
        );
        if (!answer.ok) throw new ValidationFailedError(answer.message, {});
        return { data: answer.data };
      },
    );

    /*
     * A ROW'S NIGHTS FOR THE DESK — each night of a price by the night (a
     * stay's room total) with its rate and tags, priced from the rates as
     * they are now; one line for them all when those no longer add up to the
     * stored figure. A night's price is a decided value of the row, so the
     * row's read grant (and the priced column's) is what it takes.
     */
    app.get(
      '/data/:connectionId/:table/:recordId/nightly',
      { schema: { params: dataRecordParams, querystring: nightlyQuery, response: { 200: nightlyReply } } },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        const rules = tableRulesFor({ view: ctx.view, table: ctx.table });
        const priced = rules?.perNight;
        if (rules === null || priced === undefined || (request.query.column !== undefined && request.query.column !== priced.column)) {
          throw new NotFoundError('This table has no price by the night.', { table: ctx.table.id });
        }
        ctx.view.readableColumn(ctx.table, priced.column, await canReadPii(request, ctx.connectionId, ctx.table.id));
        // Each night spells out the row's dates and the rates it is priced from: refused to a role that may not read one of them.
        refuseHiddenIn(ctx.view, priced);
        const pk = parseRecordId(ctx.table, request.params.recordId);
        const row = await startRow(ctx, pk, 'read');
        if (row === undefined) throw new NotFoundError('Record not found.', { pk });
        const currency = (await connectionTenantConfig(meta, ctx.connectionId))?.currency ?? null;
        const nights = await storedNights(ctx.db, rules, row, currency);
        return {
          data: {
            column: priced.column,
            nights: nights.lines.map(({ date, rate, base, tags, qty, amount }) => ({ date, rate, base, tags, qty, amount })),
            total: nights.total,
            stale: nights.stale,
          },
        };
      },
    );

    app.get(
      '/data/:connectionId/:table/:recordId/links/:relationId',
      {
        schema: {
          params: recordLinksParams,
          querystring: recordLinksQuery,
          response: { 200: recordLinksReply },
        },
      },
      async (request) => {
        const ctx = asReader(await contextFor(request, 'read'));
        const pk = parseRecordId(ctx.table, request.params.recordId);
        const resolution = resolveLink(ctx.view, ctx.table, request.params.relationId);
        if (!resolution.ok) {
          throw new ValidationFailedError(resolution.refusal.reason, {
            relation: request.params.relationId,
          });
        }
        const { link } = resolution;
        for (const table of [link.linkTable, link.target]) {
          const permission = `table:${ctx.connectionId}:${table.id}:read`;
          if (!(await request.can(permission))) {
            throw new ForbiddenError('You do not have access to this table.', 'TABLE_FORBIDDEN', {
              permission,
            });
          }
        }
        const record = await startRow(ctx, pk, 'read');
        if (record === undefined) throw new NotFoundError('Record not found.', { pk });
        const ownKey = record[link.ownKeyColumn];

        const keys = await currentLinks(ctx.db, link, ownKey, ctx.rows);
        const hasMore = keys.length > LINK_READ_CAP;
        const page = keys.slice(0, LINK_READ_CAP);
        if (page.length === 0) return { data: [], hasMore: false };

        // The picker names rows of the TARGET table, so its grant decides.
        const pii = await canReadPii(request, ctx.connectionId, link.target.id);
        /*
         * The name the picker shows: the field's own setting, else the target's
         * classified display column — the same answer the search palette
         * labels a record with, and never a masked one.
         */
        const nameColumn = ctx.view.readableColumn(
          link.target,
          request.query.name ?? labelColumnFor(ctx.view, link.target) ?? link.targetKeyColumn,
          pii,
        );
        const detailColumns = (request.query.detail ?? '')
          .split(',')
          .map((name) => name.trim())
          .filter((name) => name !== '')
          .slice(0, 2)
          .map((name) => ctx.view.readableColumn(link.target, name, pii));
        const keyColumn = ctx.view.readableColumn(link.target, link.targetKeyColumn, pii);

        const rows = await ctx.db
          .selectFrom(link.target.id)
          .select((eb) =>
            [keyColumn, nameColumn, ...detailColumns].map((column) => eb.ref(column.name).as(column.name)),
          )
          .where((eb) => eb(ctx.db.dynamic.ref(keyColumn.name), 'in', page))
          .limit(LINK_READ_CAP)
          .execute();

        const byKey = new Map(
          (rows as Row[]).map((row) => [String(row[keyColumn.name]), row] as const),
        );
        return {
          // The request's order, so a picker's chips do not reshuffle on every
          // read; a key whose row is gone still shows, as itself.
          data: page.map((key) => {
            const row = byKey.get(key);
            const name = row === undefined ? key : String(row[nameColumn.name] ?? key);
            const detail = detailColumns
              .map((column) => row?.[column.name])
              .filter((value) => value !== null && value !== undefined && value !== '')
              .map((value) => String(value))
              .join(' · ');
            return { key, name, ...(detail === '' ? {} : { detail }) };
          }),
          hasMore,
        };
      },
    );

    app.post(
      '/data/:connectionId/:table',
      { schema: { params: dataTableParams, body: recordCreateBody, response: { 200: recordMutationReply, 201: recordMutationReply } } },
      async (request, reply) => {
        const ctx = await contextFor(request, 'create');
        const sentChildren = await childrenByRelation(ctx, request.body.children);
        await assertPageUnchanged(request.body.page);
        const values = allowlistValues(ctx, request.body.values);
        await assertFileColumns(ctx, values);
        // What the caller chose for the new row, before a rule or the retry key adds to it; each value of a repeat too.
        // (Each is the whole row with its own value: a column left out is judged on that, and the repeated one is not.)
        await assertCreatable(request, ctx.connectionId, ctx.table, values, request.body.repeat === undefined ? [] : [request.body.repeat.column]);
        for (const value of request.body.repeat?.values ?? []) await assertCreatable(request, ctx.connectionId, ctx.table, { ...values, [request.body.repeat!.column]: value });
        // …and names only rows and people the caller may: before anything is copied from a row a link points at.
        await judgeWrite(ctx, ctx.table.id, values, null);
        for (const value of request.body.repeat?.values ?? []) {
          const repeated = ctx.view.column(ctx.table, request.body.repeat!.column);
          await judgeWrite(ctx, ctx.table.id, { [repeated.name]: normalizeWriteValue(repeated, value) }, null);
        }
        answersRow.add(request);
        // The screen showed the opt-out line (a signed-in staff member's word only): the row's mark is stamped.
        const context = { ...withOccurredAt(requestWriteContext(request, 'dashboard'), request.body.occurredAt), ...(await optOutContext(meta, request, ctx, request.body.optOut, values)) };
        await makeStaffPerson(request, ctx, values, context, request.body.repeat?.column);
        const links = await requestedLinks(request, ctx, context, request.body.links);
        const children = await requestedChildren(request, ctx, context, sentChildren, true, values);
        const repeat = request.body.repeat;
        let undoToken: string | null = null;
        // The price the desk showed and the key a retry finds this save by: the tree's own checks.
        const guards = await createGuards(request, ctx, values, request.body, repeat !== undefined);

        /*
         * ONE ROW PER VALUE. The column is allowlisted like any other, and the
         * rows are written in ONE transaction under ONE undo token: an
         * invitation list half sent is worse than one refused, and two people
         * invited out of five with no way back is the failure this shape is
         * for. Links and child rows are refused alongside it rather than
         * silently applied to whichever row won — "the same links on five rows"
         * is a decision nobody has made.
         */
        if (repeat !== undefined) {
          if (links.length > 0 || children.length > 0) {
            throw new ValidationFailedError(
              'A field that makes one record per value cannot be combined with relation fields.',
              { column: repeat.column },
            );
          }
          const column = ctx.view.column(ctx.table, repeat.column);
          const prepared = await writes.beforeEach(
            'create',
            ctx.target,
            context,
            repeat.values.map((value) => ({
              values: { ...values, [column.name]: normalizeWriteValue(column, value) },
            })),
          );
          for (const [index, row] of prepared.entries()) {
            if (row.issues === null) continue;
            throw new ValidationFailedError('Some values were refused.', {
              fields: row.issues,
              row: index,
              value: repeat.values[index],
            });
          }
          // What each record agrees to be, judged on the row as written.
          const agrees = await recordAgrees(ctx);
          // Holding the series a number without gaps comes from, when the table has one.
          const rows = await writes.transaction(ctx.target, prepared.map((row) => row.values), async (trx) => {
            const tdb = trx as unknown as Kysely<SourceDatabase>;
            await writes.holdAbove({ ...ctx.target, db: tdb }, prepared.map((row) => ({ values: row.values })), context);
            const written: Row[] = [];
            for (const [index, row] of prepared.entries()) {
              let made: Row;
              try {
                // A copy that follows its parent, read again from the parent as held.
                made = await insertRow(tdb, ctx.dialect, ctx.table, await writes.followed({ ...ctx.target, db: tdb }, tdb, row.values));
                await writes.startsNew({ ...ctx.target, db: tdb }, [row.values], [made]);
              } catch (error) {
                return mapDbError(error, ctx.table);
              }
              try {
                if (agrees !== null) await agrees(tdb, made);
              } catch (error) {
                // Named by the value that made the row, as a refused value is.
                if (error instanceof TreeCheckRefused) throw new ValidationFailedError(error.message, { ...((error.details as object | undefined) ?? {}), row: index, value: repeat.values[index] });
                throw error;
              }
              written.push(made);
            }
            // What the rows move above them and in their own totals, in this same save; then each row as all of it left it.
            await writes.settle('create', { ...ctx.target, db: tdb }, written.map((record) => ({ record, before: null })), { context });
            return await writes.stored({ ...ctx.target, db: tdb }, written);
          });
          // The parents the new rows moved (`moveOnCreate`): such a save offers no Undo.
          const moved = prepared.flatMap((row) => effectsOf(row.values));
          // One token over every row: the create-undo path already deletes
          // each `after` it holds, in order.
          if (moved.length === 0) undoToken = await issueUndo(request, ctx, 'create', [], rows);
          for (const row of rows) {
            const pk = Object.fromEntries(ctx.table.primaryKey.map((c) => [c, row[c]]));
            await afterMutation(request, ctx, 'create', recordRef(ctx, pk), null, row);
          }
          await writes.afterEach(
            'create',
            ctx.target,
            context,
            rows.map((record) => ({ record, before: null })),
            { settled: true },
          );
          // Told once the new rows are settled into them.
          await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: moved, origin: 'dashboard', request });
          const [first] = rows as [Row];
          return reply
            .status(201)
            .send({ data: staffRow(ctx.dialect, first, ctx.readTable, ctx.unmasked), undoToken, created: rows.length });
        }

        /*
         * WITH NO RELATIONS, NOTHING CHANGES. The write service holds the whole
         * order for one row — fill, hooks, check, statement, announce, after
         * hooks — and a create that names no relation still goes through it,
         * untouched, without opening a transaction it does not need.
         */
        // A record the app holds to an agreement of its own (a room's guests) is written the tree's way, rows below or none.
        const agreed = links.length === 0 && children.length === 0 && (await staffTreeRules(deps.meta, ctx.connectionId, ctx.view, ctx.table, () => null)).rootAgrees;
        if (agreed || (guards !== null && links.length === 0 && children.length === 0)) {
          const tree = await staffTree(request, ctx, context, values, [], [], {}, 'save', guards ?? {});
          const created = tree.outcome.root;
          if (tree.outcome.replayed) return reply.status(200).send({ data: staffRow(ctx.dialect, created, ctx.readTable, ctx.unmasked), undoToken: null, replayed: true as const });
          const told = postingAnswers(tree.outcome.postings);
          // A save that posted is not undone by a token: the rule's own way back is. Nor one that moved its parent.
          if (told === undefined && !pricedBy(tree.outcome.adjusted) && tree.outcome.effects === undefined) undoToken = await issueUndo(request, ctx, 'create', [], [created], [], [], [], []);
          await tellPostings(app, { connectionId: ctx.connectionId, view: ctx.view, postings: tree.outcome.postings, origin: 'dashboard', request });
          // The parent the new row moved (`moveOnCreate`): announced as a change of its own, after the row's.
          await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: tree.outcome.effects, origin: 'dashboard', request });
          // The rows a template gave it, announced as a tree's rows are.
          for (const event of tree.events) publishChildWrite(app, { connectionId: ctx.connectionId, ...event });
          await tellChildRows(request, ctx, tree.events);
          await tree.outcome.tellMoved?.();
          const once = onceFor(ctx.connectionId, request.user?.id ?? null, tree.outcome.rows.map((made) => ({ table: made.node.target.table, row: made.record })));
          return reply.status(201).send({ data: staffRow(ctx.dialect, created, ctx.readTable, ctx.unmasked), undoToken, ...(told === undefined ? {} : { postings: told }), ...(once === undefined ? {} : { once }), ...(await pricedAs(request, ctx, tree.outcome.adjusted, tree.outcome.rows)), ...(await paidAs(request, ctx, treeRows(tree.outcome), tree.outcome.postings)) });
        }
        if (links.length === 0 && children.length === 0) {
          let told: PostingAnswer[] | undefined;
          let asked: readonly AdjustedOrder[] | undefined;
          let outcomes: readonly PostedOutcome[] | undefined;
          const inserted = await writes.create({
            target: ctx.target,
            values,
            context,
            leaveDoor: true,
            recheck: (final) => assertFileColumns(ctx, final),
            mapError: (error) => mapDbError(error, ctx.table),
            // The rows a template gave it, announced as a tree's rows are.
            announceChild: async (table, row) => {
              publishChildWrite(app, { connectionId: ctx.connectionId, table, action: 'create', pk: Object.fromEntries(table.primaryKey.map((c) => [c, row[c]])), row });
              await tellRowBelow(app, { connectionId: ctx.connectionId, table, row, origin: 'dashboard', request });
            },
            announce: async (row, written, posted, adjusted) => {
              const pk = Object.fromEntries(ctx.table.primaryKey.map((c) => [c, row[c]]));
              told = postingAnswers(posted);
              asked = adjusted;
              outcomes = posted;
              // The parent the new row moved (`moveOnCreate`): announced as a change of its own, after the row's.
              const moved = effectsOf(written);
              // A save that moved an order's price has no Undo: its way back is another save, priced in its turn. Nor one that moved its parent.
              if (told === undefined && !pricedBy(adjusted) && moved.length === 0) undoToken = await issueUndo(request, ctx, 'create', [], [row]);
              await afterMutation(request, ctx, 'create', recordRef(ctx, pk), null, row);
              await tellPostings(app, { connectionId: ctx.connectionId, view: ctx.view, postings: posted, origin: 'dashboard', request });
              await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: moved, origin: 'dashboard', request });
            },
          });
          const once = onceFor(ctx.connectionId, request.user?.id ?? null, [{ table: ctx.table, row: inserted }]);
          return reply.status(201).send({ data: staffRow(ctx.dialect, inserted, ctx.readTable, ctx.unmasked), undoToken, ...(told === undefined ? {} : { postings: told }), ...(once === undefined ? {} : { once }), ...(await pricedAs(request, ctx, asked)), ...(await paidAs(request, ctx, [{ table: ctx.table, row: inserted }], outcomes)) });
        }

        /*
         * WITH LINKS, the route drives the steps itself — the shape the undo
         * path already uses. The parent and its link rows are one transaction,
         * and the announcement (undo token, audit, realtime) happens only after
         * it commits: announcing inside would publish a write that can still
         * roll back.
         */
        /*
         * WITH CHILD ROWS — and their own rows, two levels — one write through
         * the write service's tree (`staffTree`): every rule and limit of
         * every row, the totals settled bottom-up, every row or none. A child
         * table a before hook runs for keeps the one-level path below.
         */
        const rowsBelow = Object.values(sentChildren ?? {}).some((rows) => rows.some((row) => Object.keys(row.children ?? {}).length > 0));
        if ((children.length > 0 || guards !== null) && !children.some((requested) => requested.hooked)) {
          const hookedLink = links.find((requested) => requested.hooked);
          if (hookedLink === undefined) {
            const tree = await staffTree(request, ctx, context, values, links, children, sentChildren ?? {}, 'save', guards ?? {});
            const created = tree.outcome.root;
            if (tree.outcome.replayed) return reply.status(200).send({ data: staffRow(ctx.dialect, created, ctx.readTable, ctx.unmasked), undoToken: null, replayed: true as const });
            const pk = Object.fromEntries(ctx.table.primaryKey.map((c) => [c, created[c]]));
            const told = postingAnswers(tree.outcome.postings);
            if (told === undefined && !pricedBy(tree.outcome.adjusted) && tree.outcome.effects === undefined) undoToken = await issueUndo(request, ctx, 'create', [], [created], [], [], tree.links, tree.children);
            await tellPostings(app, { connectionId: ctx.connectionId, view: ctx.view, postings: tree.outcome.postings, origin: 'dashboard', request });
            await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: tree.outcome.effects, origin: 'dashboard', request });
            for (const event of tree.events) publishChildWrite(app, { connectionId: ctx.connectionId, ...event });
            await tellChildMentions(request, ctx, tree.events);
            await tellChildRows(request, ctx, tree.events);
            await tree.outcome.tellMoved?.();
            await auditLinks(request, ctx, recordRef(ctx, pk), tree.links);
            const once = onceFor(ctx.connectionId, request.user?.id ?? null, tree.outcome.rows.map((made) => ({ table: made.node.target.table, row: made.record })));
            return reply.status(201).send({ data: staffRow(ctx.dialect, created, ctx.readTable, ctx.unmasked), undoToken, ...(told === undefined ? {} : { postings: told }), ...(once === undefined ? {} : { once }), ...(await pricedAs(request, ctx, tree.outcome.adjusted, tree.outcome.rows)), ...(await paidAs(request, ctx, treeRows(tree.outcome), tree.outcome.postings)) });
          }
        }
        if (rowsBelow) {
          throw new ValidationFailedError('Rows below a child row are written only when no table of the write runs a hook.', { code: 'not-allowed' });
        }
        // Written row by row with a table's own hook: its totals settle after it commits, so no price is checked and no key kept here.
        if (guards !== null) {
          throw new ValidationFailedError('A price check and a retry key go with a save whose rows no hook runs for.', { fields: { [request.body.expect !== undefined ? 'expect' : 'clientKey']: { code: 'not-allowed' } } });
        }

        /*
         * A CHILD TABLE'S before hook cannot run on a row whose foreign key
         * does not exist yet — and child tables carry hooks far more often than
         * join tables do, so this refusal is one real people will meet. It says
         * which table and which column rather than throwing a shape at them.
         */
        for (const requested of children) {
          if (!requested.hooked) continue;
          if (values[requested.child.parentKeyColumn] === undefined) {
            throw new ValidationFailedError(
              `${requested.child.child.name} runs a hook, so its rows cannot be added while ` +
                `${ctx.table.name}.${requested.child.parentKeyColumn} is filled in by the database.`,
              {
                fields: { [requested.child.relationId]: { code: 'not-allowed' } },
                relation: requested.child.relationId,
              },
            );
          }
        }

        const hooked = links.filter((requested) => requested.hooked);
        for (const requested of hooked) {
          const key = values[requested.link.ownKeyColumn];
          if (key === undefined || key === null) {
            /*
             * A link row's foreign key does not exist until the parent's INSERT,
             * and a before hook cannot be run outside the transaction on a row
             * that has no key yet — nor inside it, because a hook writing
             * through its own connection would wait for this very transaction
             * on SQLite. Refusing is the only honest answer: skipping the hook
             * would enforce nothing while looking like it had.
             */
            throw new ValidationFailedError(
              `${requested.link.linkTable.name} runs a hook, so its rows cannot be added while ` +
                `${ctx.table.name}.${requested.link.ownKeyColumn} is filled in by the database.`,
              {
                fields: { [requested.link.relationId]: { code: 'not-allowed' } },
                relation: requested.link.relationId,
              },
            );
          }
        }

        const [prepared] = await writes.beforeEach('create', ctx.target, context, [{ values }]);
        if (prepared === undefined) throw new AppError(500, 'INTERNAL', 'The write could not be prepared.');
        if (prepared.issues !== null) {
          throw new ValidationFailedError('Some values were refused.', { fields: prepared.issues });
        }
        await assertFileColumns(ctx, prepared.values as Row);

        const written: { relationId: string; before: string[]; after: string[] }[] = [];
        const childWrites: UndoChildren[] = [];
        const childEvents: ChildEvent[] = [];
        /** The parents the new rows moved (`moveOnCreate`): the record's own, and its children's. */
        const childEffects: EffectWritten[] = [];
        const numbered = children.map((requested) => ({ target: childTargetOf(ctx, requested.child, ctx.db), row: {} }));
        const agrees = await recordAgrees(ctx);
        const inserted = await writes.transaction(ctx.target, [prepared.values], async (trx) => {
          const tdb = trx as unknown as Kysely<SourceDatabase>;
          await writes.holdAbove({ ...ctx.target, db: tdb }, [{ values: prepared.values }], context, belowOf(ctx, children, null));
          const row = await (async () => {
            try {
              const made = await insertRow(tdb, ctx.dialect, ctx.table, prepared.values);
              await writes.startsNew({ ...ctx.target, db: tdb }, [prepared.values], [made]);
              return made;
            } catch (error) {
              return mapDbError(error, ctx.table);
            }
          })();
          for (const requested of links) {
            // A brand-new record has no links yet, so the diff is the whole
            // list — and saying so spares a SELECT per relation.
            written.push(
              await applyLinks(ctx, tdb, requested, row[requested.link.ownKeyColumn], context, {
                existing: [],
              }),
            );
          }
          for (const requested of children) {
            childWrites.push(
              await applyChildren(ctx, tdb, requested, row[requested.child.parentKeyColumn], context, {
                existing: [],
                events: childEvents,
                effects: childEffects,
              }),
            );
          }
          // The record as its children left it: a total over them has moved,
          // and the undo compares against this row, not the one inserted.
          let made = row;
          if (children.length > 0) {
            const key = Object.fromEntries(ctx.table.primaryKey.map((c) => [c, row[c]]));
            // A fingerprint covers the child rows this same save wrote: sealed again, last.
            await sealRows(tdb, ctx.table, key, sealsOf(prepared.values), writeSeals);
            made = (await fetchByPk(tdb, ctx.table, key)) ?? row;
          }
          // What the record moves above it and in its own totals, in this same save; then the record as all of it left it.
          await writes.settle('create', { ...ctx.target, db: tdb }, [{ record: made, before: null }], { context });
          made = (await writes.stored({ ...ctx.target, db: tdb }, [made]))[0] ?? made;
          // What the record agrees to be, on the row as written.
          if (agrees !== null) await agrees(tdb, made);
          return made;
        }, numbered);

        const pk = Object.fromEntries(ctx.table.primaryKey.map((c) => [c, inserted[c]]));
        const moved = [...effectsOf(prepared.values), ...childEffects];
        // A save that moved a parent offers no Undo: taking the row back would leave the parent moved.
        if (moved.length === 0) undoToken = await issueUndo(request, ctx, 'create', [], [inserted], [], [], written, childWrites);
        await afterMutation(request, ctx, 'create', recordRef(ctx, pk), null, inserted);
        for (const event of childEvents) publishChildWrite(app, { connectionId: ctx.connectionId, ...event });
        await tellChildMentions(request, ctx, childEvents);
        await tellChildRows(request, ctx, childEvents);
        await auditLinks(request, ctx, recordRef(ctx, pk), written);
        await writes.afterEach('create', ctx.target, context, [{ record: inserted, before: null }], { settled: true });
        // Told once the new row is settled into them.
        await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: moved, origin: 'dashboard', request });
        const once = onceFor(ctx.connectionId, request.user?.id ?? null, [{ table: ctx.table, row: inserted }]);
        return reply.status(201).send({ data: staffRow(ctx.dialect, inserted, ctx.readTable, ctx.unmasked), undoToken, ...(once === undefined ? {} : { once }) });
      },
    );

    /**
     * A STAFF FORM'S RECORD TRIED FIRST — the desk's "Take a booking" summary:
     * the record with its child rows written and rolled back, every figure the
     * save would work out, refused as the save would be; nothing kept, nothing
     * announced, no number taken.
     */
    app.post(
      '/data/:connectionId/:table/dry-run',
      {
        config: { audit: auditExempt('a quote writes nothing: its transaction is always rolled back') },
        schema: { params: dataTableParams, body: recordDryRunBody, response: { 200: recordDryRunReply } },
      },
      async (request) => {
        const ctx = await contextFor(request, 'create');
        // Only a leave request is quoted as a change of one it names.
        if (request.body.changing !== undefined && ctx.table.table?.leave === undefined) throw new ValidationFailedError('Only a leave request is quoted as a change.', { fields: { changing: { code: 'not-allowed' } } });
        const sentChildren = await childrenByRelation(ctx, request.body.children);
        // A price check goes with a save: a quote shows the figures and checks none.
        if (request.body.expect !== undefined) throw quoteChecksNoPrice();
        const values = allowlistValues(ctx, request.body.values);
        await assertFileColumns(ctx, values);
        await assertCreatable(request, ctx.connectionId, ctx.table, values, [], 'dry');
        // A quote copies from the rows it names as a save would: judged first, as a save is.
        await judgeWrite(ctx, ctx.table.id, values, null);
        const context = requestWriteContext(request, 'dashboard');
        // A leave request is quoted by the pure read: no transaction, no lock, nothing written and rolled back.
        const leaveRule = ctx.table.table?.leave;
        if (leaveRule !== undefined) {
          if (writes.leave === undefined) throw new RuleNotBuiltError(ctx.table.id, 'leave');
          return { data: null, children: {}, leave: await writes.leave.quote(ctx.target, context, leaveRule, values, request.body.changing === undefined ? undefined : { changing: String(request.body.changing) }) };
        }
        const children = await requestedChildren(request, ctx, context, sentChildren, true, values, 'dry');
        const tree = await staffTree(request, ctx, context, values, [], children, sentChildren ?? {}, 'dry');
        const shown: Record<string, { data: Row; children?: Record<string, { data: Row }[]> }[]> = {};
        const byPlace = new Map<string, { data: Row; children?: Record<string, { data: Row }[]> }>();
        for (const row of [...tree.outcome.rows].sort((a, b) => a.node.at.length - b.node.at.length)) {
          const at = row.node.at;
          if (at.length === 0) continue;
          // A child table's own columns are shown as a read of it would show them.
          // …and a read-logged child, by its key alone: this reply is no door of its log.
          const data = row.node.target.table.table.readLog !== undefined
            ? (keyOfLogged(row.node.target.table, row.record) as Row)
            : staffRow(ctx.dialect, row.record, ctx.readView.linkTable(row.node.target.table.id) ?? row.node.target.table, false);
          if (at.length === 2) {
            const entry = { data };
            (shown[String(at[0])] ??= [])[Number(at[1])] = entry;
            byPlace.set(`${String(at[0])}\u0000${String(at[1])}`, entry);
            continue;
          }
          const parent = byPlace.get(`${String(at[0])}\u0000${String(at[1])}`);
          if (parent !== undefined) ((parent.children ??= {})[String(at[2])] ??= [])[Number(at[3])] = { data };
        }
        // The desk's booking summary: the nights a price by the night is made of.
        const nights = await quoteNights(ctx.db, tableRulesFor({ view: ctx.view, table: ctx.table }), tree.outcome.root, async () => (await connectionTenantConfig(meta, ctx.connectionId))?.currency ?? null, (column) => ctx.readTable.columns.get(column)?.secret === false && (ctx.readTable.columns.get(column)?.masked !== true || ctx.unmasked) && !readsHidden(ctx.readView, tableRulesFor({ view: ctx.view, table: ctx.table })?.perNight));
        const told = await answersFor(wholeTableReader(meta, request), tree.outcome.postings);
        return { data: staffRow(ctx.dialect, tree.outcome.root, ctx.readTable, ctx.unmasked), children: shown, ...(nights === undefined ? {} : { nights }), ...(told === undefined ? {} : { postings: told }), ...(await pricedAs(request, ctx, tree.outcome.adjusted, tree.outcome.rows)), ...(await paidAs(request, ctx, treeRows(tree.outcome), tree.outcome.postings, true)), ...(await timetableOf(request, ctx, tree.outcome.root, true)) };
      },
    );

    /** A row that is not saved, tried for a door elsewhere: the very quote above, looked at and rolled back. */
    if (deps.unsaved !== undefined) {
      deps.unsaved.tryRow = async (request, row) => {
        try {
          const ctx = await contextFor(request, 'create', row.table, row.connectionId);
          const sentChildren = await childrenByRelation(ctx, row.children);
          const values = allowlistValues(ctx, row.values);
          await assertFileColumns(ctx, values);
          // Judged as the save is, a limited column left out included: nobody asks about a row they could not create.
          await assertCreatable(request, ctx.connectionId, ctx.table, values);
          await judgeWrite(ctx, ctx.table.id, values, null);
          const context = requestWriteContext(request, 'dashboard');
          const children = await requestedChildren(request, ctx, context, sentChildren, true, values);
          await staffTree(request, ctx, context, values, [], children, sentChildren ?? {}, 'dry', {}, row.look);
        } catch (error) {
          await scrubForReader(request, error);
          hideKeyNames(request, error);
          throw error;
        }
      };
    }

    /**
     * What the save of a weekly slot or a closure would do to the rows of its
     * timetable, for a caller who may read those rows: their own places' rows,
     * the rest as a count. Nothing for any other table.
     */
    async function timetableOf(request: FastifyRequest, ctx: DataContext, saved: Row, isNew: boolean): Promise<{ timetable?: TimetablePreview }> {
      const found = timetableTables(ctx.view).flatMap((one) => {
        const kind = previewed(one, ctx.table.id);
        return kind === null ? [] : [{ ...one, kind }];
      })[0];
      if (found === undefined || !(await request.can(`table:${ctx.connectionId}:${found.table.id}:read`))) return {};
      const zone = (await connectionTenantConfig(meta, ctx.connectionId))?.timezone ?? 'UTC';
      const target = timetableTarget({ connectionId: ctx.connectionId, view: ctx.view, table: found.table, rule: found.rule, db: ctx.db, dialect: ctx.dialect, zone });
      // A quote of a new row holds a key the save will not have: no stored row is taken for it.
      const row = isNew ? { ...saved, ...Object.fromEntries(ctx.table.primaryKey.map((column) => [column, null])) } : saved;
      return { timetable: await previewTimetable(target, found.kind, row, new Date(), (keys) => reachedKeys(ctx.rows, ctx.db, found.table.id, found.table.primaryKey[0]!, keys)) };
    }

    /**
     * A STAFF FORM'S CHANGE TRIED FIRST — the desk's Edit of a booking: the
     * record changed as the save would change it, with the child rows it
     * sends, and rolled back. Its own places are left out of what it takes
     * from; it holds no named lock, claims no number and keeps nothing;
     * refused as the save would be. The nights of a row priced by the night
     * are shown only to a caller who may read the price they make up.
     */
    app.post(
      '/data/:connectionId/:table/:recordId/dry-run',
      {
        config: { audit: auditExempt('a quote writes nothing: its transaction is always rolled back') },
        schema: { params: dataRecordParams, body: recordChangeDryRunBody, response: { 200: recordChangeDryRunReply } },
      },
      async (request) => {
        const ctx = await contextFor(request, 'update');
        const sentChildren = await childrenByRelation(ctx, request.body.children);
        // A price check goes with a save: a quote shows the figures and checks none.
        if (request.body.expect !== undefined) throw quoteChecksNoPrice();
        const pk = parseRecordId(ctx.table, request.params.recordId);
        const values = withSeenState(ctx.table, Object.keys(request.body.values).length === 0 ? {} : allowlistValues(ctx, request.body.values), request.body.from);
        await assertFileColumns(ctx, values);
        const before = await startRow(ctx, pk, 'update');
        if (before === undefined) throw new NotFoundError('Record not found.', { pk });
        const limit = await updateLimitFor(request, ctx.connectionId, ctx.table.id);
        assertWithinLimit(limit, ctx.table.id, values, before);
        assertMovedFrom(limit, ctx.table.id, before, values);
        await judgeWrite(ctx, ctx.table.id, values, before);
        const context = requestWriteContext(request, 'dashboard');
        const children = await requestedChildren(request, ctx, context, sentChildren, false, undefined, 'dry');
        if (Object.values(sentChildren ?? {}).some((rows) => rows.some((row) => Object.keys(row.children ?? {}).length > 0))) {
          throw new ValidationFailedError('Rows below a child row are written with a new record only.', { code: 'not-allowed' });
        }
        // A quote runs no hook: a list whose table runs one cannot be tried.
        for (const requested of children) {
          const target = childTargetOf(ctx, requested.child, ctx.db);
          for (const action of ['create', 'update', 'delete'] as const) {
            if (!(await writes.wants('before', action, target, context))) continue;
            throw new ValidationFailedError(`${requested.child.child.name} runs a hook, so a change of its rows cannot be tried first.`, {
              fields: { [requested.child.relationId]: { code: 'not-allowed' } },
              relation: requested.child.relationId,
            });
          }
        }
        const agrees = await recordAgrees(ctx);
        const timezone = (await connectionTenantConfig(meta, ctx.connectionId))?.timezone ?? 'UTC';
        const shown: Record<string, { data: Row }[]> = {};
        const outcome = await writes.update({
          target: { ...ctx.target, timezone },
          pk,
          values,
          before,
          context,
          mode: 'dry',
          recheck: (final) => assertFileColumns(ctx, final),
          mapError: (error) => mapDbError(error, ctx.table),
          // What the record agrees to be, then its lists as the change leaves them — read before it is rolled back.
          inside: async (db, after) => {
            if (agrees !== null) await agrees(db, after);
            for (const requested of children) {
              const rows = await currentChildren(db, requested.child, after[requested.child.parentKeyColumn], ctx.rows);
              const read = ctx.readView.linkTable(requested.child.child.id) ?? requested.child.child;
              shown[requested.child.relationId] = rows.map((row) => ({ data: staffRow(ctx.dialect, row, read, false) }));
            }
          },
          ...(children.length === 0
            ? {}
            : {
                children: {
                  names: async () => [],
                  write: async (db, after) => {
                    const judged: JudgedRow[] = [];
                    for (const requested of children) {
                      const undo = await applyChildren(ctx, db, requested, after[requested.child.parentKeyColumn], context, { judged: true, quote: true });
                      const target = { ...childTargetOf(ctx, requested.child, db), timezone };
                      for (const [i, key] of undo.added.entries()) judged.push({ target, pk: key, row: undo.addedRows![i]!, before: null });
                      for (const change of undo.changed) if (change.after !== undefined) judged.push({ target, pk: change.key, row: change.after, before: change.before });
                    }
                    return judged;
                  },
                },
              }),
          announce: async () => {},
        });
        if (outcome.after === null) throw new NotFoundError('Record not found.', { pk });
        const after: Row = { ...outcome.after };
        // A quote never shows a code the change would make: the row's own is shown until the save makes one.
        for (const column of renewingCodeColumnsOf(ctx.table)) if (Object.hasOwn(after, column)) after[column] = before[column];
        // The nights spell out the dates and rates they are made of: shown only to a role that reads every one of them.
        const readable = (column: string) =>
          ctx.readTable.columns.get(column)?.secret === false && (ctx.readTable.columns.get(column)?.masked !== true || ctx.unmasked) && !readsHidden(ctx.readView, tableRulesFor({ view: ctx.view, table: ctx.table })?.perNight);
        const nights = await quoteNights(ctx.db, tableRulesFor({ view: ctx.view, table: ctx.table }), outcome.after, async () => (await connectionTenantConfig(meta, ctx.connectionId))?.currency ?? null, readable);
        const told = await answersFor(wholeTableReader(meta, request), outcome.postings);
        return { data: staffRow(ctx.dialect, after, ctx.readTable, ctx.unmasked), children: shown, ...(nights === undefined ? {} : { nights }), ...(told === undefined ? {} : { postings: told }), ...(await pricedAs(request, ctx, outcome.adjusted)), ...(outcome.after === null || outcome.after === undefined ? {} : await paidAs(request, ctx, [{ table: ctx.table, row: outcome.after }], outcome.postings, true)), ...(await timetableOf(request, ctx, outcome.after, false)) };
      },
    );

    /**
     * THE CHANGE OF ONE RECORD: what a PATCH does, and what a record's own
     * action does through the same door (routes/data/actions.ts) — the hooks,
     * the lock, the effects, the postings, the audit row and the Undo are one
     * body, never two. `own` is an action's: the values are the rule's and the
     * few its form asked for, already read (`values`), and the role's limit is
     * asked about `judged` — what the caller chose, not what a move sets for itself.
     */
    /**
     * The rows a hand-over carried, once it committed: each a change of its
     * own, as an effect's row is (its audit row, its live frame, the rules
     * and the outbox that watch it), and its table's after hooks.
     */
    async function announceCarried(request: FastifyRequest, ctx: DataContext, context: WriteContext, carried: readonly EffectWritten[]): Promise<void> {
      if (carried.length === 0) return;
      await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: [...carried], origin: 'dashboard', request });
      for (const tableId of new Set(carried.map((row) => row.table))) {
        const rows = carried.filter((row) => row.table === tableId && row.after !== null).map((row) => ({ record: row.after!, before: row.before }));
        await writes.afterEach('update', { connectionId: ctx.connectionId, view: ctx.view, table: ctx.view.table(tableId), db: ctx.db, dialect: ctx.dialect }, context, rows);
      }
    }

    /**
     * A save made from a page's form, when the page's settings moved since the
     * form opened, is refused: what the form drew (a picture field) may not be
     * what the page holds now (a text column), and a picture saved into a
     * column that keeps no files is never taken by its record. The form keeps
     * what the person did, reads the page again, and they save again.
     */
    async function assertPageUnchanged(page: { id: string; revision: number } | undefined): Promise<void> {
      if (page === undefined) return;
      const stored = await pagesRepo(deps.meta).findById(page.id);
      if (stored !== null && stored.revision !== page.revision) {
        throw new ConflictError("This page's settings changed. Save again.", 'PAGE_CHANGED', { revision: stored.revision });
      }
    }

    async function changeRecord(request: FastifyRequest, ctx: DataContext, recordId: string, body: RecordChange, own?: { values: Row; judged: Row; handOver?: true; carries?: CarryRule[] }) {
      const sentChildren = await childrenByRelation(ctx, body.children);
      await assertPageUnchanged(body.page);
      const pk = parseRecordId(ctx.table, recordId);
      // An edit form sends only what changed, so an edit of links or line
      // items alone — or of nothing — arrives with no values at all.
      // The state the writer saw the row in, when it names one, travels as a condition of the change.
      const typed = own !== undefined ? own.values : Object.keys(body.values).length === 0 ? {} : allowlistValues(ctx, body.values);
      const sent = withSeenState(ctx.table, typed, body.from);
      await assertFileColumns(ctx, sent);
      const before = await startRow(ctx, pk, 'update');
      if (before === undefined) throw new NotFoundError('Record not found.', { pk });
      const limit = await updateLimitFor(request, ctx.connectionId, ctx.table.id);
      assertWithinLimit(limit, ctx.table.id, own?.judged ?? sent, before);
      // The rows their update reaches at all, by what this one holds now — whatever the change is: of a column, of a link, of a line under it.
      assertMovedFrom(limit, ctx.table.id, before, own?.judged ?? sent);
      // The rows and the people the change names: what the caller typed, never what a rule sets beside it.
      await judgeWrite(ctx, ctx.table.id, own?.judged ?? sent, before, own?.handOver === true ? { handOver: true } : undefined);
      answersRow.add(request);
      const held = movedFromSeen(limit, before);
      // The plain columns the writer saw, as conditions of the change: refused now if the row already moved, and in the statement if it moves meanwhile.
      // What the row was judged by is such a condition too.
      const seenValues = withSeenValues(ctx, sent, before, body.seen);
      const values = held === null ? seenValues : attachSeen(seenValues, held);
      const context = { ...withOccurredAt(requestWriteContext(request, 'dashboard'), body.occurredAt), ...(await optOutContext(meta, request, ctx, body.optOut, null)) };
      const links = await requestedLinks(request, ctx, context, body.links);
      // …and the rows a hand-over carries along with the record: changed in this same write, each as its own update.
      const carried = own?.handOver === true && own.carries !== undefined ? await carriedChildren(request, ctx, context, own.carries, own.values, before) : [];
      const children = [...(await requestedChildren(request, ctx, context, sentChildren)), ...carried];
      // What the record agrees to be (a stay's guests within what its room sleeps), judged on the row as changed, inside the change.
      const agrees = await recordAgrees(ctx);
      const inside = agrees === null ? {} : { inside: agrees };
      // The price the desk showed for the change, against the record as the change leaves it.
      const check = await changeCheck(ctx, body.expect);
      const priced = check === null ? {} : { expect: (db: Kysely<SourceDatabase>, after: Row, adjusted?: readonly AdjustedOrder[]) => checked(check, after, () => pricedAs(request, ctx, adjusted, undefined, db)) };
      // Rows below a child row come with a new record only.
      if (Object.values(sentChildren ?? {}).some((rows) => rows.some((row) => Object.keys(row.children ?? {}).length > 0))) {
        throw new ValidationFailedError('Rows below a child row are written with a new record only.', { code: 'not-allowed' });
      }
      let undoToken: string | null = null;

      /*
       * A PATCH that names no relation leaves every link and every child row
       * alone — the same rule an absent column follows — and takes the path
       * it always took.
       */
      if (links.length === 0 && children.length === 0) {
        /*
         * Nothing to change: an edit form saved with nothing touched (it sends
         * only what changed). Writing anyway would stamp an `updated_at`, run
         * the hooks and automations, and offer an Undo of nothing.
         */
        if (Object.keys(values).length === 0) {
          check?.(before);
          return { data: staffRow(ctx.dialect, before, ctx.readTable, ctx.unmasked), undoToken: null };
        }
        const outcome = await writes.update({
          target: ctx.target,
          pk,
          values,
          before,
          context,
          recheck: (final) => assertFileColumns(ctx, final),
          mapError: (error) => mapDbError(error, ctx.table),
          ...inside,
          ...priced,
          ...withinReach(ctx, 'update'),
          announce: async (result) => {
            // As the save found the row and left it: another save may have been in between since it was read above.
            const was = result.before ?? before;
            const after = result.after ?? before;
            if (result.postings === undefined && !pricedBy(result.adjusted)) undoToken = await issueUndo(request, ctx, 'update', [was], [after], Object.keys(result.values), [], [], [], result.effects ?? []);
            await afterMutation(request, ctx, 'update', recordRef(ctx, pk), was, after);
            // The rows this move moved too (a room turned to cleaning), as changes of their own.
            await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: result.effects, origin: 'dashboard', request });
            await tellPostings(app, { connectionId: ctx.connectionId, view: ctx.view, postings: result.postings, origin: 'dashboard', request });
          },
        });
        stillThere(ctx, outcome, pk);
        // Masked columns may be written but are never echoed back.
        const told = postingAnswers(outcome.postings);
        return { data: await unreadCodesOut(request, ctx, staffRow(ctx.dialect, outcome.after ?? before, ctx.readTable, ctx.unmasked), before, outcome.after), undoToken, ...(told === undefined ? {} : { postings: told }), ...(await pricedAs(request, ctx, outcome.adjusted)), ...(outcome.after === null || outcome.after === undefined ? {} : await paidAs(request, ctx, [{ table: ctx.table, row: outcome.after }], outcome.postings)) };
      }

      /*
       * A RECORD OR ROWS THAT TAKE FROM A LIMIT (a booking's dates, a ticket
       * added to an order): one lock-first write — the pools' locks named for
       * the record and every row before the transaction, the record changed
       * through the write service, its rows written under the same locks and
       * judged there. A child table a before hook runs for keeps the path
       * below, which refuses a limited row.
       */
      if (links.length === 0 && !children.some((requested) => requested.hooked)) {
        const timezone = (await connectionTenantConfig(meta, ctx.connectionId))?.timezone ?? 'UTC';
        const limitedRows = children.some(
          (requested) =>
            requested.rows.some((row) => batchNeedsGuard(childTargetOf(ctx, requested.child, ctx.db), row.key === undefined ? 'create' : 'update', row.values)) ||
            // A hand-over's carried rows of a table that takes a resource for a time: each placed under its day's lock, named here with the rest.
            (requested.carry !== undefined && (requested.child.child.table?.booking !== undefined || requested.child.child.table?.occupies !== undefined)),
        );
        // So is a record whose change is settled inside its own write (a stay's dates, under its extras and its balance).
        // And a change whose price is checked: its rows and its totals settle inside it, before the check.
        if (limitedRows || check !== null || batchNeedsGuard(ctx.target, 'update', values) || writes.settlesInside(ctx.target, values, before)) {
          let childWrites: UndoChildren[] = [];
          let childEvents: ChildEvent[] = [];
          let childEffects: EffectWritten[] = [];
          let childCarried: EffectWritten[] = [];
          const seen = await linesSeen(ctx, children, before);
          const outcome = await writes.update({
            target: { ...ctx.target, timezone },
            pk,
            values,
            before,
            context,
            recheck: (final) => assertFileColumns(ctx, final),
            mapError: (error) => mapDbError(error, ctx.table),
            ...inside,
            ...priced,
            ...withinReach(ctx, 'update'),
            children: {
              above: belowOf(ctx, children, before),
              // Each row as it will stand: a new one under this record, a changed one over what it holds now (read without a lock; the judge checks it again).
              names: async () => {
                const rows: LockNameRow[] = [];
                for (const requested of children) {
                  const target = { ...childTargetOf(ctx, requested.child, ctx.db), timezone };
                  const existing = requested.carry !== undefined ? await carriedRows(ctx.db, requested.child, before[requested.child.parentKeyColumn], requested.carry) : await currentChildren(ctx.db, requested.child, before[requested.child.parentKeyColumn], ctx.rows);
                  // A carried row as it will stand: the new person in the carried column.
                  const carry = requested.carry;
                  const sent = carry === undefined ? requested.rows : existing.map((row) => ({ key: Object.fromEntries(requested.child.child.primaryKey.map((name) => [name, row[name]])), values: { [carry.column]: carry.to } }));
                  for (const row of sent) {
                    const stored = row.key === undefined ? undefined : existing.find((one) => requested.child.child.primaryKey.every((name) => String(one[name]) === String(row.key![name])));
                    rows.push({ target, row: { ...(stored ?? {}), ...row.values, [requested.child.foreignColumn]: before[requested.child.parentKeyColumn] }, before: stored ?? null, prepared: false });
                  }
                }
                return rows;
              },
              write: async (db, after, checked) => {
                // An attempt made again starts with nothing written.
                childWrites = [];
                childEvents = [];
                childEffects = [];
                childCarried = [];
                const judged: JudgedRow[] = [];
                for (const [i, requested] of children.entries()) {
                  const { parentKeyColumn } = requested.child;
                  const undo = await applyChildren(ctx, db, requested, after[parentKeyColumn], context, { existing: sameValue(after[parentKeyColumn], before[parentKeyColumn]) ? seen[i] : undefined, events: childEvents, effects: childEffects, judged: true, carried: childCarried });
                  childWrites.push(undo);
                  const target = { ...childTargetOf(ctx, requested.child, db), timezone };
                  for (const [i, key] of undo.added.entries()) judged.push({ target, pk: key, row: undo.addedRows![i]!, before: null });
                  for (const change of undo.changed) if (change.after !== undefined) judged.push({ target, pk: change.key, row: change.after, before: change.before });
                }
                // A fingerprint covers the child rows this same save wrote: sealed again, last.
                await sealRows(db, ctx.table, pk, sealsOf(checked), writeSeals);
                return judged;
              },
            },
            announce: async (result) => {
              const was = result.before ?? before;
              const after = result.after ?? before;
              // A hand-over that carried rows has no undo: no move back would take them back.
              if (result.postings === undefined && !pricedBy(result.adjusted) && carried.length === 0) undoToken = await issueUndo(request, ctx, 'update', [was], [after], Object.keys(result.values), [], [], childWrites, [...(result.effects ?? []), ...childEffects]);
              await afterMutation(request, ctx, 'update', recordRef(ctx, pk), was, after);
              await announceCarried(request, ctx, context, childCarried);
              for (const event of childEvents) publishChildWrite(app, { connectionId: ctx.connectionId, ...event });
              await keepChildRemovals(request, ctx, childEvents);
              await tellChildMentions(request, ctx, childEvents);
              await tellChildRows(request, ctx, childEvents);
              // The rows the record's and its child rows' moves moved too, as changes of their own.
              await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: [...(result.effects ?? []), ...childEffects], origin: 'dashboard', request });
              await tellPostings(app, { connectionId: ctx.connectionId, view: ctx.view, postings: result.postings, origin: 'dashboard', request });
            },
          });
          stillThere(ctx, outcome, pk);
          const stored = outcome.after ?? before;
          const told = postingAnswers(outcome.postings);
          return { data: await unreadCodesOut(request, ctx, staffRow(ctx.dialect, stored, ctx.readTable, ctx.unmasked), before, stored), undoToken, ...(told === undefined ? {} : { postings: told }), ...(await pricedAs(request, ctx, outcome.adjusted)), ...(outcome.after === null || outcome.after === undefined ? {} : await paidAs(request, ctx, [{ table: ctx.table, row: outcome.after }], outcome.postings)) };
        }
      }

      // Written with a table's own hook, or with link rows: its totals settle after it commits, so no price is checked here.
      if (check !== null) {
        throw new ValidationFailedError('A price check goes with a change that sends no link field and no row a hook runs for.', { fields: { expect: { code: 'not-allowed' } } });
      }
      const [prepared] = await writes.beforeEach('update', ctx.target, context, [
        { match: pk, values, record: before },
      ]);
      if (prepared === undefined) throw new AppError(500, 'INTERNAL', 'The write could not be prepared.');
      if (prepared.issues !== null) {
        throw new ValidationFailedError('Some values were refused.', { fields: prepared.issues });
      }
      await assertFileColumns(ctx, prepared.values as Row);
      // The record's own key, which the link rows point at. A PATCH may move
      // it, so the links follow the value that is being WRITTEN.
      const written: UndoLinks[] = [];
      const childWrites: UndoChildren[] = [];
      const childEvents: ChildEvent[] = [];
      const effected: EffectWritten[] = [];
      const childCarried: EffectWritten[] = [];
      // The series a child row added here takes a number in, held until the save commits.
      const numbered = children.map((requested) => ({
        target: childTargetOf(ctx, requested.child, ctx.db),
        row: { [requested.child.foreignColumn]: before[requested.child.parentKeyColumn] },
      }));
      /** The record as the change found it. */
      let stood = before;
      const seen = await linesSeen(ctx, children, before);
      const after = await writes.transaction(ctx.target, [], async (trx) => {
        const tdb = trx as unknown as Kysely<SourceDatabase>;
        await writes.holdAbove({ ...ctx.target, db: tdb }, [{ pk, values: prepared.values }], context, belowOf(ctx, children, before, seen));
        let at = pk;
        if (Object.keys(prepared.values).length > 0) {
          let count = 0;
          let held: Row | undefined;
          try {
            // Read again holding it, and what the change works out worked out from it: another save may have been in between.
            const turn = await heldRow(ctx, tdb, { action: 'update', pk, values: prepared.values, context });
            held = turn.before;
            stood = held ?? before;
            count = await updateRows(tdb, ctx.dialect, ctx.table, turn.values, pk, rowRefinement(ctx.rows, ctx.db, ctx.table, 'update') as never);
            if (count > 0) at = keyAfter(pk, turn.values);
          } catch (error) {
            mapDbError(error, ctx.table);
          }
          // Gone, or handed to somebody else, since it was read: nothing was written, and nothing below is.
          stillThere(ctx, { count, after: held }, pk);
          effected.push(...effectsOf(prepared.values));
        } else {
          // Only links or child rows change: the record itself is asked again, inside the transaction that changes them.
          if (ctx.rows !== null && (await startRow(ctx, pk, 'update', tdb)) === undefined) throw new NotFoundError('Record not found.', { pk });
          // …and held, as its own change holds it: its totals move with the rows under it.
          const turn = await heldRow(ctx, tdb, { action: 'update', pk, values: prepared.values, context });
          if (turn.before === undefined) throw new NotFoundError('Record not found.', { pk });
          stood = turn.before;
        }
        const row = (await fetchByPk(tdb, ctx.table, at)) ?? before;
        for (const requested of links) {
          written.push(await applyLinks(ctx, tdb, requested, row[requested.link.ownKeyColumn], context));
        }
        for (const [i, requested] of children.entries()) {
          const { parentKeyColumn } = requested.child;
          // The DIFF is taken inside the transaction, against the rows that
          // are really there — the same rule links follow, for the same
          // reason: what was there when the dialog opened is not evidence.
          childWrites.push(
            await applyChildren(ctx, tdb, requested, row[parentKeyColumn], context, {
              // (A save that changes what its rows point at reads them again: they followed.)
              existing: sameValue(row[parentKeyColumn], before[parentKeyColumn]) ? seen[i] : undefined,
              events: childEvents,
              effects: effected,
              carried: childCarried,
            }),
          );
        }
        // A fingerprint covers the child rows this same save wrote: sealed again, last.
        if (children.length > 0) await sealRows(tdb, ctx.table, at, sealsOf(prepared.values), writeSeals);
        // What the change moves above it and in its own totals, in this same save; then the record as all of it left it.
        await writes.settle('update', { ...ctx.target, db: tdb }, [{ record: row, before: stood }], { context });
        const changed = (await fetchByPk(tdb, ctx.table, at)) ?? row;
        if (agrees !== null) await agrees(tdb, changed);
        return changed;
      }, numbered, [{ pk, values: prepared.values }]);

      // A hand-over that carried rows has no undo: no move back would take them back.
      undoToken =
        carried.length > 0
          ? null
          : await issueUndo(
              request,
              ctx,
              'update',
              [stood],
              [after],
              Object.keys(prepared.values),
              [],
              written,
              childWrites,
              effected,
            );
      await afterMutation(request, ctx, 'update', recordRef(ctx, pk), stood, after);
      await announceCarried(request, ctx, context, childCarried);
      for (const event of childEvents) publishChildWrite(app, { connectionId: ctx.connectionId, ...event });
      await keepChildRemovals(request, ctx, childEvents);
      await tellChildMentions(request, ctx, childEvents);
      await tellChildRows(request, ctx, childEvents);
      await auditLinks(request, ctx, recordRef(ctx, pk), written);
      await writes.afterEach('update', ctx.target, context, [{ record: after, before: stood }], { settled: true });
      // The rows the record's and its child rows' moves moved too, as changes of their own: told once the record is settled into them.
      await announceEffects(app, { connectionId: ctx.connectionId, view: ctx.view, effects: effected, origin: 'dashboard', request });
      return { data: await unreadCodesOut(request, ctx, staffRow(ctx.dialect, after, ctx.readTable, ctx.unmasked), before, after), undoToken };
    }

    app.patch(
      '/data/:connectionId/:table/:recordId',
      {
        schema: { params: dataRecordParams, body: recordUpdateBody, response: { 200: recordMutationReply } },
      },
      async (request) => changeRecord(request, await contextFor(request, 'update'), request.params.recordId, request.body),
    );

    priceTryRoutes(app, {
      writes,
      contextFor,
      rowOf: (ctx, key) => startRow(ctx as DataContext, pkFromLoose(ctx.table, key), 'read'),
      shown: (ctx, row) => staffRow(ctx.dialect, row, ctx.readTable, ctx.unmasked),
      localeOf: (request) => recipientLocale(meta, principalId(request)),
    });

    // A place booked by what a person holds, at the desk (`table.book`).
    bookStaffRoutes(app, {
      meta,
      writes,
      contextFor,
      reached: async (request, ctx, table, key) => {
        if (!(await request.can(`table:${ctx.connectionId}:${table.id}:read`))) return null;
        let pk: Row;
        try {
          pk = parseRecordId(table, key);
        } catch {
          return null;
        }
        const { rows } = ctx as DataContext;
        return (rows === null ? await fetchByPk(ctx.db, table, pk) : await fetchVisible(rows, ctx.db, table, pk, 'read')) ?? null;
      },
      readsAddresses: (request, ctx, table) => canReadPii(request, ctx.connectionId, table.id),
      shown: (ctx, row) => staffRow(ctx.target.dialect, row, (ctx as DataContext).readTable, (ctx as DataContext).unmasked),
      zoneOf: async (connectionId) => (await connectionTenantConfig(meta, connectionId))?.timezone ?? 'UTC',
      keySecret: retrySecret,
    });

    recordActionRoutes(app, { contextFor, changeRecord, asked: (ctx, values) => allowlistValues(ctx, values), fixed: (ctx, name, value) => normalizeWriteValue(ctx.view.column(ctx.table, name), value) });

    app.delete(
      '/data/:connectionId/:table/:recordId',
      {
        schema: {
          params: dataRecordParams,
          querystring: recordDeleteQuery,
          body: recordDeleteBody,
          response: { 200: recordDeleteReply },
        },
      },
      async (request) => {
        const ctx = await contextFor(request, 'delete');
        const pk = parseRecordId(ctx.table, request.params.recordId);
        const before = await startRow(ctx, pk, 'delete');
        if (before === undefined) throw new NotFoundError('Record not found.', { pk });
        // A special row goes for good, with its files: no undo, no kept copy, and one line that says it went (`special/remove.ts`).
        if (ctx.table.table.special !== undefined) {
          if (request.query.dryRun === true) return { references: [], requiresConfirm: false };
          if (deps.removeSpecial === undefined || !(await deps.removeSpecial(ctx.connectionId, ctx.table, before))) throw new NotFoundError('Record not found.', { pk });
          await app.rbac.audit(request, { category: 'data', action: 'record.delete', connectionId: ctx.connectionId, entity: recordRef(ctx, pk) });
          return { data: pk, undoToken: null };
        }
        const context = requestWriteContext(request, 'dashboard');
        /*
         * A delete the table's states refuse — a numbered invoice, an accepted
         * proposal, a sent invoice's line — is refused straight away, dry run
         * included: nobody is asked to confirm what goes with a row that will
         * not go. The delete below judges again, holding the row.
         */
        // A ticket, and what is kept with it, goes only through its desk: refused before anything is counted or asked to be confirmed.
        refuseDeskWrite(ctx.target, context);
        const refused = await writes.deleteRefusal(ctx.target, context, [before]);
        if (refused !== null) throw refused;
        // Rows the caller cannot see still hang off it: not theirs to carry away, and not counted for them either — asked before
        // anything is counted, so a try and a delete answer alike.
        await assertNoUnreachedChildren(ctx.rows, ctx.db, ctx.table.id, before, await releasedFor(ctx.connectionId, ctx.table.id));
        const reader = readerOf(request, ctx);
        const references: ReferenceCount[] = await referenceCounts(ctx.db, ctx.view, ctx.table, pk, reader);
        // Rows of a table they may not read are asked about too, and never named: nothing goes with a row unasked.
        const all = ctx.rows === null ? await referenceCounts(ctx.db, ctx.view, ctx.table, pk) : references;
        const inbound = all.reduce((sum, r) => sum + r.count, 0);
        if (request.query.dryRun === true) {
          // No write happens — cascade-modal payload.
          return { references, requiresConfirm: inbound > 0 };
        }
        // Why it goes, where the table asks: refused before anything is asked to be confirmed.
        const reason = personReason(ctx.table, request.body?.reason);
        if (inbound > 0 && request.query.confirm !== true) {
          throw new ConflictError(
            'Record has inbound references — retry with ?confirm=true after reviewing them.',
            'CONFLICT',
            { references },
          );
        }
        let undoToken: string | null = null;
        let asked: readonly AdjustedOrder[] | undefined;
        const removed = await writes.delete({
          target: ctx.target,
          pk,
          before,
          context,
          mapError: (error) => mapDbError(error, ctx.table),
          ...withinReach(ctx, 'delete'),
          // A DELETE that matched nothing (somebody else's landed first) announces nothing: no file to the bin, no Undo.
          skipIfNone: true,
          announce: async (_count, held, adjusted) => {
            asked = adjusted;
            // As the delete found it: what is told, logged and brought back is the row that went.
            const gone = held ?? before;
            const entity = recordRef(ctx, pk);
            // The record is gone; its files go with it — sidecar
            // attachments AND anything its file columns named. Trashed, not
            // deleted, so the 60 s undo below can put them back and the
            // retention sweep owns the bytes.
            const trashedFileIds = await trashRecordFiles(ctx, entity, gone);
            // A line taken off an order moved its price: no Undo, as for any save that did.
            if (!pricedBy(adjusted)) undoToken = await issueUndo(request, ctx, 'delete', [gone], [], [], trashedFileIds);
            await afterMutation(request, ctx, 'delete', entity, gone, null, reason);
          },
        });
        if (removed === 0) stillThere(ctx, { count: 0, after: await fetchByPk(ctx.db, ctx.table, pk) }, pk);
        return { data: staffRow(ctx.dialect, before, ctx.readTable, ctx.unmasked), undoToken, ...(await pricedAs(request, ctx, asked)) };
      },
    );
  };
}
