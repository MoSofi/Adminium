// SPDX-License-Identifier: MIT
/**
 * ONE PLACE A RECORD WRITE IS ANNOUNCED (the shared helper designed and did
 * not build).
 *
 * ─── The problem this exists to fix ────────────────────────────────────────
 *
 * `routes/data` already had one function every single-row write ended in —
 * audit, file reconcile, cache fan-out, live stream. But it was a closure
 * inside that plugin, so the OTHER two write paths could not reach it: the
 * bulk route audits once with a count, and the public surface writes rows
 * that nothing downstream ever hears about. That was survivable while the
 * only consumers were an audit row and a websocket frame. It stops being
 * survivable the moment a rule can say "when a user signs up, send them a
 * welcome email", because the sign-ups that matter most — the ones the
 * customer's own app and the public API create — are exactly the ones that
 * never reached the closure.
 *
 * So the body moves here, and the three paths call it or, where the write is
 * already audited its own way, call {@link emitRecordEvent} alone.
 *
 * ─── Why bulk emits events but keeps ONE audit row ─────────────────────────
 *
 * The bulk route caps at 1,000 ids. Firing the whole helper per row would
 * turn one operator action into a thousand audit entries and a thousand
 * websocket frames — an audit log nobody can read is not a better audit log.
 * What a rule needs from a bulk write is the EVENTS (O7: bulk route writes
 * fire record triggers, per row), so bulk calls `emitRecordEvent` per
 * succeeded row and keeps its single `record.bulk-<action>` entry. Its live
 * frames go per row, as a row's own write sends them: a screen that listens
 * for a row's change (a kitchen's board) cannot tell a bulk edit apart.
 *
 * ─── `origin` and `hops` travel with the event ─────────────────────────────
 *
 * A rule's Update-field step writes a record, which is a `record.updated`
 * event, which can match the same rule. Every event therefore carries where
 * it came from and how many automation hops deep it already is; the matcher
 * skips an event a rule itself caused and refuses one past the ceiling.
 * That is a property of the EVENT, not of the matcher, which is why it is
 * stamped here at the source.
 */

import { rowKeyOf } from '../payments/payables.js';
import type { FastifyRequest } from 'fastify';
import type { FastifyInstance } from 'fastify';
import type { Dialect } from '@adminium/engine';
import type { Kysely } from 'kysely';
import {
  auditRepo,
  type ActorKind,
  type AuditCategory,
  type AutomationOrigin,
  type MetaDb,
  type RecordRef,
} from '@adminium/meta';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from './identifiers.js';
import { keptImages, type Row } from './mask.js';
import { forgetNotesOf } from '../ledgers/shared-notes.js';
import { actorOfRequest, keepRemoved, reasonEntry, type RemovalActor } from './removals.js';
import { occurredAtOf } from './occurred-at.js';
import { pkLabel } from './records.js';
import type { HeldSale } from '../book/held-sale.js';
import type { WriteOrigin } from './write-context.js';
import { ruledBlocksOf } from '../files/column-blocks.js';
import type { FileReconciler } from '../files/reconcile.js';
import type { ReleasedLink } from '../outbox/release.js';
import { publishWidgetDataStream } from '../widget-data/stream-publisher.js';
import type { WidgetDataCache } from '../widget-data/cache.js';

export type RecordWriteAction = 'create' | 'update' | 'delete';

/**
 * What happened to one row, as every consumer downstream sees it. `before` is
 * the row as the save held it and `after` as the save left it, both as the
 * write service hands them out (`UpdateOutcome`): a row read before the save
 * may have been changed by another since. Both are UNMASKED — the automation runner has to be able to address
 * the email and read the value it is about to compare — and masking happens
 * at each consumer's own boundary (the audit images here, the trace in
 * `automations/trace.ts`).
 */
export interface RecordWriteEvent {
  connectionId: string;
  table: ResolvedTable;
  action: RecordWriteAction;
  entity: RecordRef;
  before: Row | null;
  after: Row | null;
  origin: AutomationOrigin;
  /** The rule whose own write caused this — the loop guard's first test. */
  ruleId?: string | null | undefined;
  /** Written by a timetable itself (`timetable/run.ts`): heard by everybody but the timetable. */
  timetable?: true | undefined;
  /** Automation hops so far; the matcher refuses past 3. */
  hops?: number | undefined;
  occurredAt?: number | undefined;
  /**
   * Why the row changed, when that is more than a change: `forget` — a guest
   * deleted their details; `undo` — a person took their own change back
   * (heard by an app's "these columns changed" emails alone).
   */
  /**
   * `settled`: nobody changed the row — a figure of it that the app announces
   * moved because rows under it were written (an item turned low). It has no
   * key of its own to be heard once by: each such change is one event.
   */
  cause?: 'forget' | 'undo' | 'settled' | undefined;
  /** It says now what happened long ago (`WriteContext.quiet`): the app's emails and the rules do not hear it. */
  quiet?: true | undefined;
  /** With `settled`: the save that moved the figure made the row too, and it was told as a new row. Who hears any change of a row hears no second one. */
  made?: true | undefined;
  /**
   * A removal of a table that asks for a reason (`table.removal.reason`): the
   * one a person gave, or null — "no reason" — for every other door. Written
   * into the removal's audit entry and kept with the removed row.
   */
  reason?: string | null | undefined;
  /** Who removed the row, for a table that keeps its removed rows; the event's origin says so otherwise. */
  by?: RemovalActor | undefined;
  /**
   * The conversation with the assistant in which this write was confirmed,
   * or the write that caused it was. Travels with a rule run it starts, so
   * the rows that run writes say so too.
   */
  via?: { assistant: { sessionId: string; turnId: string } } | undefined;
}

/** What a rule dispatcher must offer; decorated by `automations/plugin.ts`. */
export interface AutomationDispatcher {
  onRecordEvent(event: RecordWriteEvent): Promise<void>;
  /** A dashboard write was undone inside its window — drop the runs it queued. */
  onUndo(refs: readonly RecordRef[]): Promise<void>;
  /** A rule was written; rebuild the in-memory index. */
  onRulesChanged(): Promise<void>;
}

/** What queues an installed app's emails from its writes; decorated by compose. */
export interface OutboxDispatcher {
  onRecordEvent(event: RecordWriteEvent): Promise<void>;
  /** The outbox links that let go of a table's rows as they are removed (`outbox/release.ts`). */
  releasing?(connectionId: string, tableId: string): Promise<readonly ReleasedLink[]>;
}

/**
 * What ends a signed-in person's sessions and takes back their sign-in
 * links when the desk changes the address they sign in by; decorated by
 * compose (`public-api/identity-email-watch.ts`). Never throws.
 */
export interface PublicIdentityListener {
  onRecordEvent(event: RecordWriteEvent): Promise<void>;
}

declare module 'fastify' {
  interface FastifyInstance {
    automations: AutomationDispatcher;
    outbox: OutboxDispatcher;
    publicIdentities: PublicIdentityListener;
    /** The public side's settings switches (`public-api/switches.ts`): a written table's are read again. */
    publicSwitches: { forget(connectionId: string, table: string): void };
    /** The ONE widget-data result cache `routes/widget-data` serves from (compose). */
    widgetDataCache: WidgetDataCache;
    /** The file reconciler the data routes hold, for the writes made outside them (compose). */
    fileReconciler: FileReconciler;
    /** A form answer's files go with the answer, a form's with the form (`forms/files.ts`); decorated by compose. Never throws. */
    formsFiles: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A landing pages or forms table written: what the pages door keeps of a page is read again (`landing/catalog.ts`); decorated by compose. Never throws. */
    landingDoor: { onRecordEvent(event: RecordWriteEvent): void };
    /** A table a site reads written: what the site door keeps of it is read again (`sites/read-cache.ts`); decorated by compose. Never throws. */
    sitesDoor: { onRecordEvent(event: RecordWriteEvent): void };
    /** A record that stopped being payable ends its open pay pages (`payments/row-left.ts`); decorated by compose. Never throws. */
    payableRows: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A row of an app's refund table that sends money back is asked for (`payments/app-refunds.ts`); decorated by compose. Never throws. */
    appRefundRows: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A payable row's move that refunds by itself, or owes a refund (`payments/refund-moves.ts`); decorated by compose. Never throws. */
    refundMoves: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A watched column moved into its values: the row an app's `issues` owes it is made, by a job (`issues/watch.ts`). Never throws. */
    issueRows: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A matched row made or moved: the links it may fill are picked again, by a job (`link-fill/watch.ts`). Never throws. */
    linkFills: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A row of an add-on's ledger moved: the row that posted it is told what it says now, by a job (`answers/watch.ts`). Never throws. */
    answers: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A class, a booking, a mark or a sale written: what Adminium keeps of the bookings is looked at, by a job (`book/keep.ts`). Never throws. */
    bookKeep: {
      onRecordEvent(event: RecordWriteEvent): Promise<void>;
      /** A withdrawal from a sale, from its first look to its last save: its packs are out of use meanwhile (`book/keep.ts`). */
      holdSale<T>(input: { connectionId: string; view: SnapshotView; db: Kysely<SourceDatabase>; dialect: Dialect; zone: string; table: ResolvedTable; key: string }, run: (sale: HeldSale | null) => Promise<T>): Promise<T>;
    };
    /** Something a weekly timetable reads was written: its dated rows are brought into step, by a job (`timetable/run.ts`). Never throws. */
    timetableRows: { onRecordEvent(event: RecordWriteEvent): Promise<void>; ask(connectionId: string): Promise<void> };
    /** A row a proof was handed in for was written: the file goes when the row is no longer open (`special/proofs.ts`). Never throws. */
    proofRows: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A written row whose calendar event may be out of date is marked for the sync (`calendar-sync/`); decorated by compose. Never throws. */
    calendarRows: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A person set up a second factor or took it off: the staff rows naming them say so (`crud/second-factor.ts`). Never throws. */
    secondFactors: { changed(userId: string, on: boolean): Promise<void> };
    /** A desk's hours, closed days or targets written: its running clocks are planned again (`desk/clocks.ts`); decorated by compose. Never throws. */
    deskClocks: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A person's manager changed: whoever decides their open leave now is told (`leave/watch.ts`); decorated by compose. Never throws. */
    leavePeople: { onRecordEvent(event: RecordWriteEvent): Promise<void> };
    /** A row a person rehearsing their app's checkout made on its staff screens is a sample row (`payments/rehearsal.ts`). Never throws. */
    rehearsalRows: { onCreate(input: { connectionId: string; table: ResolvedTable; pk: Row; userId: string; made: 'door' | 'staff' }): Promise<void> };
  }
}

/**
 * The files of a write nobody made by hand — a rule's step, a timed move, a
 * row another row's move moved. Nobody judged a file such a write names, so
 * it takes none (the sweep judges an upload nobody holds); what the row
 * stops naming is let go as a person's change lets it go, or the file stays
 * attached to a row that no longer shows it, and is never swept. Nothing
 * without a composed server.
 */
export function lettingGoFiles(app: FastifyInstance): Pick<AfterRecordWriteInput, 'files' | 'filesLettingGoOnly'> {
  return app.hasDecorator('fileReconciler') ? { files: app.fileReconciler, filesLettingGoOnly: true } : {};
}

/**
 * Drop the widget-data results over a table that was just written. Without
 * this the dashboard's refetch after a write (it invalidates `['widget-data']`
 * on the reply and on the realtime frame) is answered from the 30 s cache and
 * a new calendar event, board card or KPI count stays invisible until expiry.
 *
 * Called BEFORE the realtime fan-out and before the route replies, so no
 * refetch either one triggers can race a stale entry back in.
 *
 * Only the WRITTEN table's entries go. A descriptor with `lookups` also reads
 * a second table (a calendar titled through an FK hop), and its entry is keyed
 * to the bound table alone — so a write to the looked-up table leaves that
 * widget's resolved labels stale until the TTL runs out. Bounded, and rare
 * enough (renaming the parent row a title hops to) not to warrant a
 * dependency index yet.
 */
export function invalidateWidgetData(app: FastifyInstance, connectionId: string, tableId: string): void {
  // The same moment for the public side's settings switches: one thrown at
  // the desk is thrown at once, not when its fifteen seconds run out.
  if (app.hasDecorator('publicSwitches')) app.publicSwitches.forget(connectionId, tableId);
  if (!app.hasDecorator('widgetDataCache')) return;
  app.widgetDataCache.invalidateTable(connectionId, tableId);
}

export interface AfterRecordWriteInput extends RecordWriteEvent {
  /**
   * The request that made the write, for the audit row's actor and transport
   * fields. NULL when the automation runner is the writer — there is no
   * request, and {@link AfterRecordWriteInput.actor} names who it was instead.
   */
  request?: FastifyRequest | null | undefined;
  /** Required when `request` is null. `kind` defaults to `automation`. */
  actor?: { id: string | null; label: string; kind?: ActorKind | undefined } | undefined;
  /** Audit category for the `record.<action>` entry. Default `data`. */
  auditCategory?: AuditCategory | undefined;
  /** Column-bound file reconciliation. Absent ⇒ no file behaviour. */
  files?: FileReconciler | undefined;
  /** The write cannot judge a file it names: `files` lets go and takes nothing ({@link lettingGoFiles}). */
  filesLettingGoOnly?: boolean | undefined;
  /** The store the audit row goes to when there is no request. */
  meta?: MetaDb | undefined;
}

/**
 * The origin a rule hears for a write whose door is not its own (a figure a
 * save moved under it): a person's own door as itself, an import as bulk, and
 * Adminium's doors — a ledger, the leave, desk, shipping or membership door —
 * as an automation, so the loop guard counts them.
 */
export function heardOrigin(origin: WriteOrigin): AutomationOrigin {
  switch (origin) {
    case 'dashboard':
    case 'undo':
      return 'dashboard';
    case 'bulk':
    case 'import':
      return 'bulk';
    case 'public':
    case 'hook':
    case 'action':
    case 'payment':
    case 'automation':
      return origin;
    default:
      return 'automation';
  }
}

/**
 * Hand one record event to the rule engine, and nothing else. Used by write
 * paths that already audit and publish their own way (bulk, public).
 *
 * Awaited before the route replies, deliberately: a run row that exists
 * before the response is what makes "the rule fired for that sign-up" true
 * from the caller's point of view, and the work itself is a job the queue
 * picks up afterwards.
 */
export async function emitRecordEvent(app: FastifyInstance, event: RecordWriteEvent): Promise<void> {
  /*
   * A removed row of a table that keeps them, by whichever door it went:
   * kept under the rows it linked to (`crud/removals.ts`). Every door that
   * removes a row announces it here, which is why it is kept here; a row
   * taken off under its parent's save, which announces no event, is kept by
   * that route itself.
   */
  if (event.action === 'delete' && event.table.table?.removal?.history === true && app.hasDecorator('rbac')) {
    const by: RemovalActor = event.by ?? (event.origin === 'automation' ? { kind: 'automation', id: null, label: 'Automation' } : { kind: 'system', id: null, label: 'Adminium' });
    await keepRemoved(app.rbac.meta, { connectionId: event.connectionId, table: event.table, rows: [{ pk: event.entity.pk as Row, before: event.before }], reason: event.reason ?? null, actor: by }, (error) => app.log.warn({ err: error, table: event.table.id }, 'removals: the removed row could not be kept'));
  }
  // A deleted row's id can come back on a new row, so its settled shipping labels let go of it. Never throws.
  if (event.action === 'delete' && event.before !== null && app.hasDecorator('shippingRows')) {
    await app.shippingRows.onRowDeleted(event.connectionId, event.table.id, rowKeyOf(event.table, event.before));
  }
  // For the same reason its status links end: the next row of that key is somebody else's. Asked again as a row is
  // made, for one that went where nobody heard of it (a parent deleted in the database took it along). Never throws.
  if (event.action !== 'update' && app.hasDecorator('statusLinks')) {
    await app.statusLinks.endForKey(event.connectionId, event.table.id, rowKeyOf(event.table, event.entity.pk as Row));
  }
  // …and so are the notes of who else was on it. Never throws.
  if (event.action === 'delete' && app.hasDecorator('rbac')) await forgetNotesOf(app.rbac.meta, event.connectionId, [{ table: event.table, row: event.entity.pk as Row }], (fields, message) => app.log.warn(fields, message));
  // …and so does a person's PIN at a shared tablet (`pin/gone.ts`). Never throws.
  if (event.action !== 'update' && app.hasDecorator('pinRows')) {
    await app.pinRows.onRow({ connectionId: event.connectionId, table: event.table, action: event.action, key: rowKeyOf(event.table, event.entity.pk as Row), before: event.before });
  }
  // An app's emails are queued whether or not any rule exists; the producers never throw.
  if (event.quiet !== true && app.hasDecorator('outbox')) await app.outbox.onRecordEvent(event);
  // A person's sign-in address changed by the desk: their sessions and links end. Never throws.
  if (app.hasDecorator('publicIdentities')) await app.publicIdentities.onRecordEvent(event);
  // A landing page or a form written, by any door: the pages door reads its kept data again. Never waits, never throws.
  if (app.hasDecorator('landingDoor')) {
    try {
      app.landingDoor.onRecordEvent(event);
    } catch {
      // What is kept is read again within its own time anyway.
    }
  }
  // A table a site reads, written by any door: the site door reads it again. Never waits, never throws.
  if (app.hasDecorator('sitesDoor')) app.sitesDoor.onRecordEvent(event);
  // A form's answer removed, by any door: the files a stranger sent with it go too. Never throws.
  if (event.action === 'delete' && app.hasDecorator('formsFiles')) await app.formsFiles.onRecordEvent(event);
  // A record that stopped being payable: its open pay pages are ended, by a job. Never throws.
  if (event.action !== 'create' && app.hasDecorator('payableRows')) await app.payableRows.onRecordEvent(event);
  // A row of an app's refund table that sends money back: the money is asked for, by a job. Never throws.
  if (event.action !== 'delete' && app.hasDecorator('appRefundRows')) await app.appRefundRows.onRecordEvent(event);
  // A cancellation that refunds by itself (or owes a refund): judged now, at the move, by who made it. Never throws.
  if (event.action === 'update' && app.hasDecorator('refundMoves')) await app.refundMoves.onRecordEvent(event);
  // A watched column moved into its values (an enrolment complete): the row it is owed (a certificate) is made, by a job. Never throws.
  if (event.action !== 'delete' && app.hasDecorator('issueRows')) await app.issueRows.onRecordEvent(event);
  if (event.action !== 'delete' && app.hasDecorator('linkFills')) await app.linkFills.onRecordEvent(event);
  if (app.hasDecorator('answers')) await app.answers.onRecordEvent(event);
  if (event.action !== 'delete' && app.hasDecorator('bookKeep')) await app.bookKeep.onRecordEvent(event);
  if (app.hasDecorator('timetableRows')) await app.timetableRows.onRecordEvent(event);
  // A row somebody handed in a proof for (`special.proof`), no longer open: the file goes with the decision. Never throws.
  if (event.action !== 'create' && app.hasDecorator('proofRows')) await app.proofRows.onRecordEvent(event);
  // A booking written, or a row a booking's calendar title reads: marked, and a job makes the event right. Never throws.
  if (app.hasDecorator('calendarRows')) await app.calendarRows.onRecordEvent(event);
  // A desk's hours, closed days or targets written: its running clocks count on them from then, by a job. Never throws.
  if (app.hasDecorator('deskClocks')) await app.deskClocks.onRecordEvent(event);
  if (event.action === 'update' && app.hasDecorator('leavePeople')) await app.leavePeople.onRecordEvent(event);
  // A forms table's row may publish or change a form strangers see: the operator is told what changed. Never waits, never throws.
  app.operatorEvents?.onRecordEvent(event);
  if (event.quiet === true || !app.hasDecorator('automations')) return;
  await app.automations.onRecordEvent(event);
}

/**
 * A row made below the record a save made or changed (a tree's, a template's,
 * a line added under a change), told as a row made on its own is: everything
 * that hears a new row of its table hears this one — the app's e-mails, the
 * rows it is owed (`issues`), its table's rules, the calendar. After the
 * record's own, in the order the rows were written, once the write has
 * committed. Not its audit row: the record's covers the write. A row below a
 * record a person made rehearsing their checkout is entered as a sample row
 * first, as the record itself is, so that no e-mail takes it for a real one.
 *
 * A line the save changed or took away is the record's change, and is told
 * as no change of its own.
 */
export async function tellRowBelow(
  app: FastifyInstance,
  input: { connectionId: string; table: ResolvedTable; row: Row; origin: AutomationOrigin; request?: FastifyRequest | null | undefined; /** The rule that made the record, and how deep its chain is. */ ruleId?: string | undefined; hops?: number | undefined },
): Promise<void> {
  const { connectionId, table, row, origin, ruleId, hops } = input;
  const pk = Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
  const maker = input.request?.user?.id;
  if (origin !== 'public' && typeof maker === 'string' && app.hasDecorator('rehearsalRows')) await app.rehearsalRows.onCreate({ connectionId, table, pk, userId: maker, made: 'staff' });
  await emitRecordEvent(app, { connectionId, table, action: 'create', entity: { connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before: null, after: row, origin, ...(ruleId === undefined ? {} : { ruleId }), ...(hops === undefined ? {} : { hops }) });
}

/**
 * A row a door made without announcing it at all — a person and their parts
 * brought in from a file, the owner's own row as they claim it — told to its
 * table's rules, as a row made on its own is: a table's create rules hear
 * every row made in it, whichever door writes it. Once the write has
 * committed; one run per row whoever else hears of it (the created claim,
 * `matcher.ts`). The rules alone: no audit row, and no e-mail to people
 * somebody brought in by the hundred.
 */
export async function tellRulesOfCreated(
  app: FastifyInstance,
  input: { connectionId: string; table: ResolvedTable; row: Row; origin: AutomationOrigin },
): Promise<void> {
  if (!app.hasDecorator('automations')) return;
  const { connectionId, table, row } = input;
  const pk = Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
  await app.automations.onRecordEvent({ connectionId, table, action: 'create', entity: { connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before: null, after: row, origin: input.origin });
}

/**
 * Announce a row a parent's write changed alongside it — an order's lines
 * posted with the order. The same cache drop and the same two frames a
 * row's own write sends, so a screen watching the child table (a kitchen
 * watching lines) sees it; no second audit row (the parent's covers the
 * change). What else hears a new row is told by {@link tellRowBelow}.
 */
export function publishChildWrite(
  app: FastifyInstance,
  input: { connectionId: string; table: ResolvedTable; action: RecordWriteAction; pk: Row; row: Row | null; /** The row as it was before an update, when the caller has it. */ before?: Row | null | undefined },
): void {
  invalidateWidgetData(app, input.connectionId, input.table.id);
  if (!app.hasDecorator('realtime')) return;
  publishWidgetDataStream(app.realtime, {
    connectionId: input.connectionId,
    table: input.table,
    type: `record.${input.action}`,
    pk: input.pk,
    row: input.row,
    ...(input.before === undefined || input.action !== 'update' ? {} : { before: input.before }),
  });
}

/**
 * Announce tables many of whose rows a write moved beside its own (the rows
 * that follow a changed one): the cache drop and one frame a table that names
 * no row, so an open list reads itself again. No audit row, no rule.
 */
export function publishTablesMoved(app: FastifyInstance, input: { connectionId: string; tables: readonly ResolvedTable[] }): void {
  for (const table of input.tables) {
    invalidateWidgetData(app, input.connectionId, table.id);
    if (app.hasDecorator('realtime')) publishWidgetDataStream(app.realtime, { connectionId: input.connectionId, table, type: 'record.update', pk: null, row: null });
  }
}

/**
 * The full downstream of a single-row write: widget-data cache drop, audit,
 * file reconcile, cache fan-out, live stream, rule engine — in that order,
 * and the order matters.
 * The audit row is the record of what the customer asked for and must not
 * depend on anything after it succeeding.
 */
export async function afterRecordWrite(
  app: FastifyInstance,
  input: AfterRecordWriteInput,
): Promise<void> {
  const { connectionId, table, action, entity, before, after } = input;

  invalidateWidgetData(app, connectionId, table.id);

  // A record a person rehearsing their app's checkout made on its staff screens, to be paid: a sample row from the
  // start (the public door enters its own rows, with the rows below them). What else they type is theirs.
  const maker = input.request?.user?.id;
  if (action === 'create' && input.origin !== 'public' && typeof maker === 'string' && app.hasDecorator('rehearsalRows')) {
    await app.rehearsalRows.onCreate({ connectionId, table, pk: entity.pk as Row, userId: maker, made: 'staff' });
  }

  // Before/after images are PII-redacted in the audit trail, and carry no
  // code: whoever reads the audit log may not read this table (`keptImages`).
  // A removal of a table that asks for a reason says it, or says there was none.
  const kept = keptImages(table, before, after);
  const changes = action === 'delete' ? { ...kept, ...reasonEntry(table, input.reason) } : kept;
  // A staff device's own time for a write it sent late (an offline scan), kept beside the time it arrived.
  const occurredAt = occurredAtOf(input.request);
  const entry = {
    category: input.auditCategory ?? ('data' as AuditCategory),
    action: `record.${action}`,
    connectionId,
    entity,
    changes: occurredAt === undefined || changes === null ? changes : { ...changes, occurredAt },
  };
  if (input.request) {
    await app.rbac.audit(input.request, entry);
  } else {
    // The runner's own writes. `actorKind: 'automation'` is the fourth kind
    // the audit vocabulary has always carried and the reason a rule's
    // writes are not undoable by spec: nobody holds a token
    // for them.
    const meta = input.meta ?? app.rbac.meta;
    await auditRepo(meta).append({
      ...entry,
      // A rule's write that a confirmed proposal set off says where it began.
      ...(input.via === undefined ? {} : { changes: { ...(entry.changes ?? {}), via: input.via } }),
      actorKind: input.actor?.kind ?? 'automation',
      actorId: input.actor?.id ?? null,
      actorLabel: input.actor?.label ?? 'Automation',
    });
  }

  // Column-bound files: attach what appeared, trash what was replaced
  // . AFTER the audit row, for the reason above.
  const reconciled =
    input.files === undefined
      ? null
      : await input.files.reconcile({ connectionId, table: table.id, entity, before, after, ruled: ruledBlocksOf(table.columns.values()), lettingGoOnly: input.filesLettingGoOnly });

  if (app.hasDecorator('realtime')) {
    // An open record page refetches its Attachments panel. Every frame rides
    // the table's WIDGET-DATA channel: `widget-data:<conn>:<table>` is gated
    // by exactly `table:<conn>:<table>:read` — the grant that lets a caller
    // see this record and its files — and the shared publisher masks the pk
    // the way every other frame on that channel is masked, since a natural
    // key can itself be a PII column. (A `table:` channel no browser can
    // subscribe to is published on no more.)
    if (reconciled !== null && (reconciled.attached.length > 0 || reconciled.trashed.length > 0)) {
      publishWidgetDataStream(app.realtime, {
        connectionId,
        table,
        type: 'record.attachments',
        pk: entity.pk,
        row: null,
      });
    }
    // Live-stream fan-out — carries the PII-masked row so the
    // realtime-feed / live log-table tail can prepend it without a refetch.
    publishWidgetDataStream(app.realtime, {
      connectionId,
      table,
      type: `record.${action}`,
      pk: entity.pk,
      row: action === 'delete' ? before : after,
      // Whose it was: a row handed on is told to the one it left too.
      ...(action === 'update' ? { before } : {}),
    });
  }

  // A write that came through the assistant's door: the rules it starts are told.
  const through = input.request?.assistantVia ?? null;
  // Who removed a row: the request's person, or the writer the caller names (a rule, a move).
  const by: RemovalActor | undefined =
    action !== 'delete' ? undefined : (input.by ?? (input.request ? actorOfRequest(input.request) : input.actor === undefined ? undefined : { kind: input.actor.kind ?? 'automation', id: input.actor.id, label: input.actor.label }));
  const event = by === undefined ? input : { ...input, by };
  await emitRecordEvent(app, through === null || input.via !== undefined ? event : { ...event, via: { assistant: { sessionId: through.sessionId, turnId: through.turnId } } });
}
