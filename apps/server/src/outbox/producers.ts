// SPDX-License-Identifier: MIT
/**
 * THE PRODUCERS — what queues an app's emails, as its manifest declares.
 *
 * An app's outbox table is the log a person reads; every email is a row in
 * it. The producers put rows there by themselves:
 *
 *  - `onCreate`: a row made in a table (a visit booked, by anyone);
 *  - `onChange`: a column changed to one of some values (a visit marked no-show);
 *  - `onDelete`: a row was removed (a visit called off), by anyone;
 *  - `before`: a lead time before a timestamp — a reminder at the hour each
 *    person chose — found by a scan once a minute, not by a write.
 *
 * A source may be a CHILD table (`via`): a version posted to a deliverable
 * makes a message about the deliverable, linked to it, addressed through it.
 *
 * Each queued row carries the address and language as they are at that
 * moment, and the links the template reads through (the visit, the person).
 * A row with no address is logged `skipped`, not dropped: the desk sees why.
 *
 * ── HELD, DUE, BATCHED ──────────────────────────────────────────────────────
 * A producer that HOLDS writes its rows `held`: nothing is sent until a
 * person approves one. Each carries its own due moment (`timing.ts`) — an
 * invoice's three reminders are made when it is SENT, each due some days
 * after its due date at 09:00 on the venue's clock, and "ready" means held
 * and due. A held row is made even with no address on file: the address is
 * looked up again when it is approved and when it is sent.
 * A producer with `batchMinutes` sends one message per linked row per
 * window: the first event opens a row due at the window's end, and every
 * event while it still waits is taken in by it (five versions posted in ten
 * minutes make one "new work to review" email).
 * A producer with `recipient.setting` writes to the address a setting holds
 * (the studio's own), never to the person the row links.
 *
 * ── THE MINUTE SCAN ─────────────────────────────────────────────────────────
 * Besides the `before` reminders, once a minute the scan:
 *  - REPAIRS: producers run after a write, so a crash between the two leaves
 *    a sent invoice with no reminders; the scan makes a held producer's row
 *    for every watched row in the state that has none of that kind — an
 *    imported sent invoice too (an import announces nothing). Held only: a
 *    notice that sends by itself is never made late by a repair.
 *  - RE-DATES every message still waiting (held, or queued with its due still
 *    ahead) whose date inputs moved — by UPDATE, never a new row;
 *  - DROPS waiting messages no longer needed (`dropWhen`: the invoice paid,
 *    voided) — a balance moves in settle statements that announce nothing,
 *    so the scan reads the rows rather than waiting for an event;
 *  - SUPERSEDES: once a later message of a group has come due for a row, the
 *    earlier ones not yet sent are skipped as overtaken — so one invoice
 *    never has two reminders ready at once.
 * The sender judges all three again just before it sends. A batch still
 * waiting for its window to close is dropped and overtaken too, but never
 * re-dated: its window is its day.
 *
 * ── A ROW REMOVED ──────────────────────────────────────────────────────────
 * The message is written once the row is gone, so it names no row: its link
 * is empty, and all it says of the row is what it kept of it (`was`, bounded
 * as on a change: the columns the producer lists, never a secret or a
 * personal one). The other links it reads through are filled from the removed
 * row (the contact a visit named), and its address is the one on file when it
 * is written: an address column of the removed row is kept in the message's
 * own address and nowhere else. Each removal is one message, never deduped
 * (there is no row left to be told twice about); a row taken back by an undo
 * of its creation, and a child row removed inside its parent's own save,
 * announce nothing, as their creation announced nothing. The other messages
 * that named the row let go of it as it went (`release.ts`).
 *
 * ── WHAT NEVER PRODUCES ────────────────────────────────────────────────────
 * History: an import and sample data announce no record event, so they
 * never reach a producer. An undo is announced as the change it makes: a
 * producer of "these columns changed" hears it (the columns move back), while
 * a create's or a "changed to" producer does not, and an undo that puts one of
 * the outbox's own messages back to queued waits for the next sweep. A
 * person's details deleted at their asking reach no producer at all. Nor
 * does a row the app's sample ledger lists (a sample visit a person marked
 * no-show, a near-future sample visit the reminder scan finds, a sample
 * invoice the repair finds); an app that is switched off; a producer gated
 * by a settings switch that is off; a recipient who opted out of reminders.
 *
 * ── ONCE ───────────────────────────────────────────────────────────────────
 * The log is the dedupe: a producer adds nothing when a row of that kind is
 * already there for that source (for a reminder, for that moment — a moved
 * visit gets a fresh one; for a batch, one still waiting in its window). The
 * check and the insert run under one lock per app, so two instances — or a
 * producer and the repair — cannot both add the row.
 */
import { appPartIsOn } from '../rbac/app-parts.js';
import type { Dialect } from '@adminium/engine';
import { EACH_MOST, isTextKind, removalTableOf, EVERY_ROWS_MOST, STAFF_MOST, resendAddressOf, sameDecimal, type Outbox, type OutboxProducer, type SettingSource } from '@adminium/manifest';
import { eachRecipients } from './each.js';
import { staffRecipients, type StaffRecipient } from './staff-recipients.js';
import { clockMoment, clockOf, clockSpan } from './clock-moment.js';
import { dayHasCome, heldUntil } from './counted-before.js';
import { appOutboxesRepo, appTablesRepo, connectionTenantConfig, keptRead, manifestsRepo, membershipsRepo, outboxDayCountsRepo, usersRepo, type AppOutboxRow, type MetaDb } from '@adminium/meta';
import { dayKey } from '../sms/send/policy.js';

import { noteRehearsalRow, rehearsalRowOwner } from '../payments/rehearsal-state.js';
import { tableIdIn } from '../installs/table-id.js';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { ledgersListing, listRuleMadeRow, sampleListsNaming } from '../apps/sample-ledger.js';
import type { RecordWriteEvent } from '../crud/after-record-write.js';
import { slotInstant, withNamedLock } from '../crud/capacity-guard.js';
import { withNamedLocks } from '../crud/capacity/locks.js';
import { writableConnections } from '../connections/own-writes.js';
import { putFollowedMomentsRight } from '../crud/followed-moments-right.js';
import { isWriteConflict, ranOutOfTime } from '../crud/db-errors.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { quietHours, toldAt } from '../crud/quiet-hours.js';
import { settingsRow } from '../crud/settings-row.js';
import type { RecordWriteService } from '../crud/write-service.js';
import { bindWriteValue, normalizeWriteValue, sameValue } from '../crud/write-values.js';
import { asInstant } from '../automations/conditions.js';
import { readDay, readInstant, wallOn } from '../crud/moments.js';
import { venueClock } from '../crud/venue-time.js';
import { outboxContext } from './context.js';
import { notDropped } from './dropped.js';
import { entryOf, periodOf, renewalNoticeDays } from '../memberships/plans.js';
import { RENEW_DAYS_DEFAULT } from '../memberships/states.js';
import { ukHoldsAppMail } from '../memberships/uk-hold.js';
import { rowKeyOf } from '../payments/payables.js';
import { producedLanguage } from './language.js';
import { expiringLinksOf, releasedLinksOf, withLinks, type ReleasedLink } from './release.js';
import { repeatKeyOf } from './repeat-key.js';
import { addressFor, referenced, rowOf } from './recipient.js';
import { TEXT_NO_NUMBER } from './text-words.js';
import { leftOut } from './except.js';
import { cameDue, dropReason, dueFor, groupRanks, producerOf, settingReader, skipSentence, sourceOf, type SettingReader, type SkipReason } from './timing.js';
import { asksForPayment } from '../payments/reminder-hold.js';
import { visitorCell, VisitorMap } from '../demo/per-visitor.js';
import { AppError } from '../errors.js';
import type { JobRegistry } from '../jobs/registry.js';

/** What a capped kind's message past its day's cap says until a person releases it (`dailyCap`). */
export const DAILY_CAP_SENTENCE = 'Not sent: the daily limit for this message is reached. Release it to send it.';

export interface OutboxLogger {
  info?(obj: Record<string, unknown>, msg: string): void;
  warn(obj: Record<string, unknown>, msg: string): void;
}

export interface OutboxDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  writes: RecordWriteService;
  logger?: OutboxLogger | undefined;
  /** A row was queued: the sender should look. */
  onQueued?: ((appKey: string) => void) | undefined;
  /** Tell the screens watching the log that a row was added or changed — no audit, no rule run. */
  announce?: ((connectionId: string, table: ResolvedTable, row: Row, action?: 'create' | 'update') => void) | undefined;
  /**
   * Whether the app takes payments online for one of its tables now, as its
   * customers are told (`payments/public-pay.ts`) — or, for a row someone is
   * rehearsing, whether it has a payable there at all: what a producer
   * queued only while payments are on (or off) is judged by. Without it,
   * payments are never on.
   */
  paymentsOn?: ((connectionId: string, appKey: string, table: string, rehearsing: boolean) => Promise<boolean>) | undefined;
  /** Asks a little later for a message that could not be queued because the outbox was held (`OUTBOX_AGAIN_JOB_KIND`). Without it, it is only logged. */
  askAgain?: ((payload: OutboxAgain) => Promise<unknown>) | undefined;
}

/** The job that queues a message the outbox had no room for in time. */
export const OUTBOX_AGAIN_JOB_KIND = 'outbox.queue-again';

/** Which message it was: its producer, the row that made it, and who it goes to where it goes to several. No address, and of the row only the old values the message is to say. */
export const outboxAgainSchema = z
  .object({
    connectionId: z.string().min(1).max(64),
    app: z.string().min(1).max(64),
    /** The producer's place in the app's list, and its kind: an update may have moved it. */
    producer: z.number().int().min(0),
    kind: z.string().min(1).max(120),
    table: z.string().min(1).max(300),
    pk: z.union([z.string(), z.number()]),
    person: z.union([z.string(), z.number()]).optional(),
    staff: z.string().max(64).optional(),
    before: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type OutboxAgain = z.infer<typeof outboxAgainSchema>;

/** A key as a job keeps it. */
const plainKey = (value: unknown): string | number => (typeof value === 'number' ? value : String(value));

/** Whether the outbox, or a row of it, was only held by somebody else: the same message is queued a moment later. */
const onlyHeld = (error: unknown): boolean => isWriteConflict(error) || ranOutOfTime(error) || (error instanceof AppError && (error.code === 'CAPACITY_BUSY' || error.code === 'WRITE_CONFLICT'));

/** An installed app's outbox, as stored — its tables already real. */
export interface LiveOutbox {
  appKey: string;
  connectionId: string;
  definition: Outbox;
  row: AppOutboxRow;
}

/** How long the list of live outboxes is trusted: an install shows up within it. */
const LIST_TTL_MS = 5_000;

const HOUR = 3_600_000;
/** When a look for times left behind is tried again after it failed. */
const LOOK_AGAIN_MS = 600_000;
const MINUTE = 60_000;

/** The most rows one scan repairs, or judges, per producer or outbox; the next minute takes the rest. */
const SCAN_BATCH = 200;
/** Rows a producer by the clock reads at a time. */
const EVERY_PAGE = 500;

/** The once-a-minute pass that queues the reminders now due. */
export const OUTBOX_SCAN_SCHEDULE_NAME = 'app-outbox-reminders';

/** Why a message that keeps its row's old values was not sent: they are more than the outbox's column holds. */
export const WAS_TOO_LONG = 'Not sent: the values before the change are more than the outbox keeps';

const NUMBER_TYPES: ReadonlySet<string> = new Set(['integer', 'bigint', 'decimal', 'float']);

/**
 * Whether a column really changed between the stored row and the row after
 * a write, read as its type is: a number by its value (`8.250` is `8.25`), a
 * calendar day by its day, an instant by its moment, anything else as it is.
 */
export function changedValue(table: ResolvedTable, column: string, before: unknown, after: unknown): boolean {
  const type = table.columns.get(column)?.logicalType;
  if (type === 'date') return readDay(before) !== readDay(after);
  if (type !== undefined && NUMBER_TYPES.has(type)) return !sameDecimal(before, after, 12);
  return !sameValue(before, after);
}

/**
 * The columns a message keeps of its row as it was, as the text the outbox's
 * `was` column holds: a calendar day as its day, an instant as its moment, a
 * number as its text — read back by the sender in every form the column has.
 */
export function wasOf(table: ResolvedTable, columns: readonly string[], before: Row | null): string {
  const out: Record<string, unknown> = {};
  for (const column of columns) {
    const value = before?.[column] ?? null;
    const type = table.columns.get(column)?.logicalType;
    // A column marked secret or personal since the app was installed is kept empty: the outbox is read by others.
    const resolved = table.columns.get(column);
    if (resolved === undefined || resolved.secret || resolved.masked) out[column] = null;
    else if (value === null) out[column] = null;
    else if (type === 'date') out[column] = readDay(value);
    else if (type === 'timestamp' || type === 'timestamptz') out[column] = readInstant(value)?.toISOString() ?? null;
    else if (value instanceof Date) out[column] = value.toISOString();
    else if (typeof value === 'bigint') out[column] = String(value);
    else out[column] = value;
  }
  return JSON.stringify(out);
}

type Condition = { column: string; eq?: unknown; in?: unknown[] | undefined; isNull?: boolean | undefined };

const isList = (condition: Condition | readonly Condition[]): condition is readonly Condition[] => Array.isArray(condition);

export function holds(condition: Condition | readonly Condition[] | undefined, row: Row): boolean {
  if (condition === undefined) return true;
  // A list: every condition holds.
  if (isList(condition)) return condition.every((one) => holds(one, row));
  const value = row[condition.column];
  if (condition.isNull !== undefined) return (value === null || value === undefined) === condition.isNull;
  if (condition.in !== undefined) return condition.in.some((candidate) => sameValue(candidate, value));
  return sameValue(condition.eq, value);
}

/**
 * Every table an outbox's newer fields name, as the real table. The install
 * stores the log's, the person's, the settings' and each producer's source
 * by their real names; a table an `onSent`, a setting recipient or a setting
 * of days names is mapped here too, so a short name never reaches a query.
 * A name that already is a table is kept.
 */
export function withRealTables(definition: Outbox, realId: (name: string) => string): Outbox {
  const setting = (source: SettingSource): SettingSource => ('table' in source ? { ...source, table: realId(source.table) } : source);
  if (definition.producers === undefined) return definition;
  return {
    ...definition,
    producers: definition.producers.map((producer) => {
      const days = producer.due?.days;
      return {
        ...producer,
        ...(typeof producer.gate === 'object' && 'setting' in producer.gate ? { gate: { ...producer.gate, setting: { ...producer.gate.setting, table: realId(producer.gate.setting.table) } } } : {}),
        ...(producer.onSent === undefined ? {} : { onSent: { ...producer.onSent, table: realId(producer.onSent.table) } }),
        // The link tables one message to each of many passes through.
        ...(producer.each === undefined ? {} : { each: { ...producer.each, through: producer.each.through.map((hop) => ({ ...hop, table: realId(hop.table) })) } }),
        // The staff rows a message to staff reads, and the link tables on the way.
        ...(producer.staff === undefined
          ? {}
          : {
              staff: {
                ...producer.staff,
                user: { ...producer.staff.user, table: realId(producer.staff.user.table) },
                ...(producer.staff.through === undefined ? {} : { through: producer.staff.through.map((hop) => ({ ...hop, table: realId(hop.table) })) }),
              },
            }),
        ...(producer.recipient === undefined || !('setting' in producer.recipient) ? {} : { recipient: { setting: setting(producer.recipient.setting) } }),
        // The link rows an `except` reads, and the settings row a clock is set in.
        ...(producer.except === undefined ? {} : { except: producer.except.map((one) => ('table' in one ? { ...one, table: realId(one.table) } : one)) }),
        ...('every' in producer
          ? {
              every: {
                ...producer.every,
                ...(typeof producer.every.day === 'object' ? { day: { setting: { ...producer.every.day.setting, table: realId(producer.every.day.setting.table) } } } : {}),
                ...(typeof producer.every.at === 'object' ? { at: { setting: { ...producer.every.at.setting, table: realId(producer.every.at.setting.table) } } } : {}),
              },
            }
          : {}),
        ...(producer.due !== undefined && typeof days === 'object' && 'setting' in days ? { due: { ...producer.due, days: { ...days, setting: setting(days.setting) } } } : {}),
      };
    }),
  };
}

/** An app's manifest holds no credential: nothing here seals or opens one. */
const NEVER_A_SECRET = {
  encrypt: (): string => {
    throw new Error('an outbox never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('an outbox never reads a credential');
  },
};

/**
 * Whether a feature of an installed app is on: every add-on it needs is
 * attached to the app and switched on — the same test its documents and
 * pages take. A feature the app no longer declares is off.
 */
export async function featureOn(meta: MetaDb, appKey: string, feature: string, connectionId: string): Promise<boolean> {
  const manifests = manifestsRepo(meta, NEVER_A_SECRET);
  // The app's install on this database, and the add-ons attached to that install.
  const install = await manifests.findInScope(appKey, connectionId);
  const manifest = install?.document as { kind?: string; addOns?: { features?: { id: string; requires?: string[] }[] } } | undefined;
  const found = manifest?.addOns?.features?.find((candidate) => candidate.id === feature);
  if (found === undefined || install === null) return false;
  const attached = new Set((await manifests.enabledForHost(appKey, install.row.id)).map((m) => m.row.manifestKey));
  return (found.requires ?? []).every((key) => attached.has(key));
}

/**
 * The links of a message about a row, filled from that row: a column of the
 * same name that points at the same table (a visit's `patient_id`), else — when the row names the link's
 * table through exactly ONE foreign key — that key (a payment's
 * `document_id` fills the message's `invoice_id`: a table built on an
 * add-on's shape names its keys the shape's way). A link still empty is then
 * looked for, the same two ways, on the rows the filled links name, one hop
 * (the invoice a payment belongs to names its client). Two keys to the same
 * table are a question this cannot answer: that link is left empty, on the
 * row and past it, rather than guessed.
 */
export async function fillLinks(
  db: Kysely<SourceDatabase>,
  view: SnapshotView,
  definition: Outbox,
  outbox: ResolvedTable,
  about: { table: ResolvedTable; row: Row },
  values: Row,
  own: string,
): Promise<void> {
  const recipient = definition.recipient;
  const columns = [...new Set([...Object.values(definition.links ?? {}), recipient.via, ...(recipient.fallback === undefined ? [] : [recipient.fallback.via])])].filter(
    (column) => column !== own && outbox.columns.has(column),
  );
  const present = (value: unknown) => value !== null && value !== undefined;
  /** The value a row gives a link, `undefined` for none, `null` when two keys make it a guess. */
  const from = (table: ResolvedTable, row: Row, column: string): unknown => {
    const target = referenced(view, outbox.id, column);
    // A column of the same name is the link only when it points where the message's link points: a sign-off's
    // `visit_id` (a job's visit) is no `visit_id` of a message about site visits.
    if (table.columns.has(column) && present(row[column])) {
      const points = referenced(view, table.id, column);
      if (target === undefined || points === undefined || points === target) return row[column];
    }
    if (target === undefined) return undefined;
    const keys = view.model.relations.filter((relation) => relation.from.tableId === table.id && relation.from.columns.length === 1 && relation.to.tableId === target);
    if (keys.length > 1) return null;
    const value = keys.length === 1 ? row[keys[0]!.from.columns[0]!] : undefined;
    return present(value) ? value : undefined;
  };
  const ambiguous = new Set<string>();
  for (const column of columns) {
    const value = from(about.table, about.row, column);
    if (value === null) ambiguous.add(column);
    else if (value !== undefined) values[column] = value;
  }
  // The row a filled link names, read once however many empty links look through it.
  const linked = new Map<string, { value: unknown; row: Row | null }>();
  for (const column of columns) {
    if (present(values[column]) || ambiguous.has(column)) continue;
    for (const link of [own, ...columns]) {
      if (link === column || !present(values[link])) continue;
      const tableId = referenced(view, outbox.id, link);
      const known = linked.get(link);
      const row = known !== undefined && known.value === values[link] ? known.row : await rowOf(db, view, tableId, values[link]);
      linked.set(link, { value: values[link], row });
      if (tableId === undefined || row === null) continue;
      const value = from(view.table(tableId), row, column);
      if (value !== null && value !== undefined) {
        values[column] = value;
        break;
      }
    }
  }
}

export interface OutboxProducers {
  /** A row was written: queue what its producers ask for. Never throws. */
  onRecordEvent(event: RecordWriteEvent): Promise<void>;
  /** The minute scan: the reminders now due, the repairs, the re-dating, the drops and the overtaken. Returns how many rows were queued or made. */
  scan(now?: number): Promise<number>;
  /** The live outboxes, for the sender. */
  live(): Promise<LiveOutbox[]>;
  /** The look for times left behind before 0.4.11, done or waited for: the sender sends nothing by such a time before it. Never throws. */
  timesRight(box: LiveOutbox, now?: number): Promise<void>;
  /** Queues a message the outbox was held for (`askAgain`). Throws while it still is, so the job comes again. */
  queueAgain(payload: OutboxAgain): Promise<boolean>;
  /** Every stored outbox, its app switched on or not — whose table's moves are guarded. */
  all(): Promise<LiveOutbox[]>;
  /** Whether an `onChange` producer compares this table's rows before and after. */
  watches(connectionId: string, tableId: string): Promise<boolean>;
  /** Whether a live producer is told of anything written to this table, a new row as well as a change: a ledger's own rows are announced only then. */
  hears(connectionId: string, tableId: string): Promise<boolean>;
  /** Whether a live producer is told of this table's new rows (`onCreate`): a door that writes many at once tells it of each. */
  hearsCreates(connectionId: string, tableId: string): Promise<boolean>;
  /**
   * The outbox links that let go of this table's rows as they are removed:
   * of every stored outbox on the connection, its app switched on or not (the
   * key holds the row either way): every link that points at the table (a
   * producer's removal link among them).
   */
  releasing(connectionId: string, tableId: string): Promise<readonly ReleasedLink[]>;
  /** Forget the cached list: an app was installed, updated or removed. */
  reset(): void;
  /**
   * Queue the app's message `kind` about one row now, once per value of the
   * row's `repeatBy` column (a new link, emailed once per code): true when it
   * was queued to go. Nothing when the app has no outbox, its kind or a link
   * to the row's table.
   */
  queueKind(input: { connectionId: string; appKey: string; kind: string; table: ResolvedTable; row: Row; repeatBy: string; person?: unknown; dry?: boolean } & Pick<KindInput, 'about' | 'kept'>): Promise<boolean>;
  /**
   * Where a message of `kind` about a row would go now: its address, or null
   * (none on file, sample data, no such kind). `resend`: addressed as the
   * kind's own producer declares it, from the row alone (`resendAddressOf`).
   */
  addressKind?(input: KindInput): Promise<string | null>;
  /**
   * The same message queued inside the caller's open transaction `db`, so it
   * is kept or rolled back with the caller's write: what to call once that
   * commits (the screens told, the sender woken), or null when nothing was queued.
   */
  queueKindIn?(db: Kysely<SourceDatabase>, input: KindInput): Promise<{ id: unknown; settle: () => void } | null>;
}

/** A message of one kind about one row, asked for by a caller rather than heard from a write. */
export interface KindInput {
  connectionId: string;
  appKey: string;
  kind: string;
  table: ResolvedTable;
  row: Row;
  repeatBy: string;
  person?: unknown;
  resend?: boolean | undefined;
  /** Sent again though one is on record for this row: a person asked for it to go once more. */
  again?: true | undefined;
  /** The message's own words, stored on it and sent in place of its template's. */
  override?: { subject?: string | undefined; body?: string | undefined } | undefined;
  /**
   * `recipient`: the row is the recipient's own (their row of the people
   * table), linked through the recipient column, and the message fills no
   * other link: it names nothing but its recipient (an expiry notice).
   */
  about?: 'recipient' | undefined;
  /** Figures of the caller's own, kept on the message in the outbox's `was` column: none kept there, none sent. */
  kept?: Readonly<Record<string, unknown>> | undefined;
}

/**
 * Whether a row is sample data: ANY list of sample rows on its database names
 * it — its owner's own, or another owner's (an app's rows for an add-on are
 * in the app's list; a row two samples share is in both).
 */
export async function isSampleRow(meta: MetaDb, db: Kysely<SourceDatabase>, box: LiveOutbox, table: ResolvedTable, key: Row): Promise<boolean> {
  return (await ledgersListing(meta, db, box.connectionId, table, key)).length > 0;
}

export function createOutboxProducers(deps: OutboxDeps): OutboxProducers {
  const cached = visitorCell<{ at: number; list: (LiveOutbox & { installed: boolean })[] } | null>(() => null);

  /** Every stored outbox that parses, its tables real, and whether its app is installed and on. */
  async function stored(): Promise<(LiveOutbox & { installed: boolean })[]> {
    const now = Date.now();
    if (cached.value !== null && now - cached.value.at < LIST_TTL_MS) return cached.value.list;
    const rows = await appOutboxesRepo(deps.meta).list();
    const statuses = new Map(
      (await deps.meta.db.selectFrom('adminium_manifests').select(['id', 'status']).execute()).map((m) => [m.id, m.status] as const),
    );
    const list: (LiveOutbox & { installed: boolean })[] = [];
    for (const row of rows) {
      let definition: Outbox;
      try {
        definition = JSON.parse(row.definition) as Outbox;
      } catch {
        deps.logger?.warn({ appKey: row.appKey }, 'app outbox definition does not parse — nothing is produced for it');
        continue;
      }
      try {
        const names = await appTablesRepo(deps.meta).realNames(row.connectionId, row.appKey);
        const view = await deps.viewFor(row.connectionId);
        const realId = (name: string): string => {
          if (view === null || view.model.tables.some((table) => table.id === name)) return name;
          const real = names[name];
          return real === undefined ? name : tableIdIn(view.model, real);
        };
        definition = withRealTables(definition, realId);
      } catch (error) {
        deps.logger?.warn({ err: error, appKey: row.appKey }, 'app outbox tables could not be matched to the database');
      }
      list.push({ appKey: row.appKey, connectionId: row.connectionId, definition, row, installed: statuses.get(row.manifestId) === 'installed' });
    }
    cached.value = { at: now, list };
    return list;
  }

  /** Every outbox of an app that is installed and switched on. */
  async function live(): Promise<LiveOutbox[]> {
    return (await stored()).filter((box) => box.installed);
  }

  const isSample = (db: Kysely<SourceDatabase>, box: LiveOutbox, table: ResolvedTable, key: Row) => isSampleRow(deps.meta, db, box, table, key);

  /**
   * The settings row's switch, as the public switches read theirs: on only
   * when there is a row and it is on — a practice with no settings row sends
   * nothing it did not mean to. The row is the first by key, the one the
   * Settings page edits (`crud/settings-row.ts`): a stray second row neither
   * switches it on nor off.
   */
  async function switchedOn(db: Kysely<SourceDatabase>, box: LiveOutbox, gate: OutboxProducer['gate']): Promise<boolean> {
    // A feature of the app: on while every add-on it needs is attached and switched on (a receipt, with Invoices & Receipts).
    if (typeof gate === 'object' && 'feature' in gate && !(await featureOn(deps.meta, box.appKey, gate.feature, box.connectionId))) return false;
    // A feature alone is all it waits for; with a setting beside it, both must hold (a receipt the manager switched on).
    if (typeof gate === 'object' && !('setting' in gate)) return true;
    // The outbox's own switch, or the producer's (each studio notice has one).
    const at = typeof gate === 'object' ? gate.setting : box.definition.settings?.enabled === undefined ? undefined : { table: box.definition.settings.table, column: box.definition.settings.enabled };
    if (at === undefined) return true;
    const row = await settingsRow(db, at.table, [at.column]);
    return row !== undefined && sameValue(true, row[at.column]);
  }

  const zoneOf = async (connectionId: string): Promise<string> => (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC';

  /** A moment as the outbox's due column keeps it. */
  const spell = (outbox: ResolvedTable, column: string, ms: number): unknown => {
    const due = outbox.columns.get(column);
    return due === undefined ? new Date(ms).toISOString() : normalizeWriteValue(due, new Date(ms).toISOString());
  };

  /** A moment compared with the outbox's due column, as this engine binds one. */
  const bound = (outbox: ResolvedTable, column: string, ms: number, dialect: Dialect): unknown => {
    const due = outbox.columns.get(column);
    return due === undefined ? new Date(ms).toISOString() : bindWriteValue(due, new Date(ms).toISOString(), dialect);
  };

  /**
   * Queue one email for one producing row, once. `at` is a reminder's moment
   * (kept in the due column, so a moved visit is a new reminder).
   */
  async function queue(
    box: LiveOutbox,
    producer: OutboxProducer,
    source: ResolvedTable,
    row: Row,
    opts: {
      at?: number | undefined;
      /** A message of this kind due in this time is this one: the day or the hour a setting holds was changed after it went. */
      within?: { from: number; to: number } | undefined;
      now: number;
      before?: Row | null | undefined;
      /** The person the message goes to, named by the caller rather than read from the row (a new link asked for by its person). */
      person?: unknown;
      /** Only ask whether it would be queued to go (an address on file, not sample data): nothing is written, and nothing deduped. */
      dry?: boolean | undefined;
      /** Inside the caller's open transaction: written there, and nothing told until the caller says so (`written`). */
      db?: Kysely<SourceDatabase> | undefined;
      /** The address a dry ask found (null: none). */
      onAddress?: ((address: string | null) => void) | undefined;
      /** The row written inside the caller's transaction. */
      written?: ((row: Row) => void) | undefined;
      /** Words of the caller's own, for this one message. */
      override?: KindInput['override'];
      /** The row was removed: the message names no row, and is one of its own for each removal. */
      removed?: boolean | undefined;
      /** The message is about its recipient's own row and fills no other link. */
      alone?: boolean | undefined;
      /** Figures kept in the `was` column (`KindInput.kept`). */
      kept?: KindInput['kept'];
      /** A message to one of the staff (`staff`): their sign-in address, in place of the outbox's recipient. */
      staff?: StaffRecipient | undefined;
    },
  ): Promise<boolean> {
    const view = await deps.viewFor(box.connectionId);
    if (view === null) return false;
    const handle = await deps.manager.data(box.connectionId);
    const outbox = view.table(box.definition.table);
    const key = source.primaryKey[0];
    if (key === undefined) return false;
    const sourceKey = Object.fromEntries(source.primaryKey.map((column) => [column, row[column]]));
    const cols = box.definition.columns;
    // The row the message is about: the source row, or — a child source —
    // the row its foreign key names (the deliverable a version was posted to).
    const via = sourceOf(producer).via;
    let about: { table: ResolvedTable; row: Row } = { table: source, row };
    if (via !== undefined) {
      const parentId = referenced(view, source.id, via);
      const parent = await rowOf(handle.db, view, parentId, row[via]);
      if (parentId === undefined || parent === null) return false;
      about = { table: view.table(parentId), row: parent };
    }
    const aboutKey = about.table.primaryKey[0];
    if (aboutKey === undefined) return false;
    const zone = await zoneOf(box.connectionId);
    const { at, now } = opts;
    // Inside a caller's transaction the lock is taken in it; MySQL's cannot join one, and the repeat key (a new code) keeps it one message there.
    const lockName = [{ name: `outbox|${box.connectionId}|${box.appKey}`, busy: 'CAPACITY_BUSY' as const }];
    // The rehearsing person whose row this message is about, when it is a rehearsal's (read inside the lock below).
    let rehearser: string | null = null;
    // The place this message took under its producer's daily cap, given back when its row is not kept.
    let took: { kind: string; day: string } | null = null;
    const giveBack = async (): Promise<void> => {
      if (took === null) return;
      const place = took;
      took = null;
      await outboxDayCountsRepo(deps.meta)
        .giveBack(box.row.manifestId, place.kind, place.day)
        .catch((error: unknown) => deps.logger?.warn({ err: error, kind: place.kind }, 'a daily cap place could not be given back'));
    };
    const written = await withNamedLocks({ db: opts.db ?? handle.db, dialect: handle.dialect }, lockName, async (db): Promise<Row | null> => {
      // A rehearsal's row (a payments manager walking the app's checkout): its mail goes to them, marked TEST — judged by
      // the row the message is ABOUT, made in their rehearsal and a sample row still. A row of a rehearsal about a real
      // row (a note made on a real order while rehearsing) makes the real row's ordinary mail, to its real recipient.
      // Any other sample row sends none.
      const aboutKeyRow = Object.fromEntries(about.table.primaryKey.map((c) => [c, about.row[c]]));
      const sourceOwner = await rehearsalRowOwner(deps.meta, box.connectionId, source.id, sourceKey);
      const aboutOwner = about.row === row ? sourceOwner : await rehearsalRowOwner(deps.meta, box.connectionId, about.table.id, aboutKeyRow);
      const aboutSample = await isSample(db, box, about.table, aboutKeyRow);
      rehearser = aboutOwner !== null && aboutSample ? aboutOwner : null;
      if (rehearser === null && aboutSample && aboutOwner === null) return null;
      if (rehearser === null && about.row !== row && sourceOwner === null && (await isSample(db, box, source, sourceKey))) return null;
      // An email of a part of the app that is switched off is not queued.
      if (producer.module !== undefined && !(await appPartIsOn(deps.meta, box.appKey, producer.module, { installId: box.row.manifestId, connectionId: box.connectionId }))) return null;
      if (producer.gate !== undefined && !(await switchedOn(db, box, producer.gate))) return null;
      // Payments on (or off) for the row the message is about, as its customer is told now: one of two mails of an event.
      if (producer.payments !== undefined) {
        const on = deps.paymentsOn === undefined ? false : await deps.paymentsOn(box.connectionId, box.appKey, about.table.id, rehearser !== null);
        if (on !== (producer.payments === 'on')) return null;
      }
      const read = settingReader(deps.meta, db, view, box.connectionId);
      // The log is the dedupe.
      let seen = db
        .selectFrom(outbox.id as never)
        .select(sql`1`.as('one'))
        .where(cols.kind as never, '=', producer.kind as never)
        .where(producer.link as never, '=', about.row[aboutKey] as never);
      if (at !== undefined && cols.due !== undefined) {
        // A reminder is the same one within a second of the same moment: a stored
        // instant may carry microseconds a JavaScript date cannot.
        const { from, to } = opts.within ?? { from: at - 1_000, to: at + 1_000 };
        seen = seen.where(cols.due as never, '>', bound(outbox, cols.due, from - 1, handle.dialect) as never).where(cols.due as never, '<', bound(outbox, cols.due, to, handle.dialect) as never);
      } else if (producer.batchMinutes !== undefined && cols.due !== undefined) {
        // One per window: a message still waiting for its window to close takes this one in.
        seen = seen.where(cols.status as never, 'in', ['queued', 'held'] as never).where(cols.due as never, '>', bound(outbox, cols.due, now, handle.dialect) as never);
      } else if (producer.holdSeconds !== undefined) {
        // A message dropped while it waited (the move taken back) does not stop the next one.
        seen = seen.where(notDropped(cols, producer) as never);
      }
      // One per value of the row's repeat column (an offer's own link): a second offer is a second message.
      const repeat = repeatKeyOf(box.definition, producer, about.row);
      if (repeat !== undefined) seen = repeat.key === null ? seen.where(repeat.column as never, 'is', null) : seen.where(repeat.column as never, '=', repeat.key as never);
      // One per change heard of (`repeat`): each change is its own message, never one already there.
      // …nor one for a row that is gone: its link is empty, so the log has nothing to find it by.
      // One message to each of many: each person's own, once — another member's message is not theirs.
      if (producer.each !== undefined && opts.person !== undefined) seen = seen.where(box.definition.recipient.via as never, '=', opts.person as never);
      // One message to each of the staff: each their own, by the address it went to.
      if (opts.staff !== undefined) seen = seen.where(cols.to as never, '=', opts.staff.address as never);
      if (producer.repeat !== true && opts.removed !== true && opts.dry !== true && (await seen.executeTakeFirst()) !== undefined) return null;

      // The links the template reads through, and the recipient's. A removed row is named by no link.
      const recipient = box.definition.recipient;
      const values: Row = opts.removed === true ? { [cols.kind]: producer.kind } : { [cols.kind]: producer.kind, [producer.link]: about.row[aboutKey] };
      if (repeat !== undefined) values[repeat.column] = repeat.key;
      if (opts.alone !== true) await fillLinks(db, view, box.definition, outbox, about, values, producer.link);
      // The person the caller names, never one the row happens to point at.
      if (opts.person !== undefined) values[recipient.via] = opts.person;
      // Its writer, and whoever hid them: asked again when it goes.
      if (await leftOut(db, view, producer.except, row, values[recipient.via])) return null;
      if (cols.due !== undefined) {
        let due: number | null | undefined;
        if (at !== undefined) due = at;
        else if (producer.batchMinutes !== undefined) due = now + producer.batchMinutes * MINUTE;
        else if (producer.holdSeconds !== undefined) due = now + producer.holdSeconds * 1_000;
        else if (producer.due !== undefined) {
          due = await dueFor(producer.due, about.row, about.table.columns.get(producer.due.date), zone, read);
        }
        // Made in the quiet hours, or due in them: it waits for their end.
        if (producer.quiet !== undefined) {
          const told = toldAt(due ?? now, await quietHours(producer.quiet, read), zone);
          if (told !== (due ?? now)) due = told;
        }
        if (due !== undefined && due !== null) values[cols.due] = spell(outbox, cols.due, due);
      }

      // Who it goes to, as they are now: a setting's address, the person, else what a first visit carries.
      // A removed row is read from the copy in hand, as if the message still named it: an address or a fallback it holds is found there.
      // A message to one of the staff goes to their own sign-in address, written in the workspace's language.
      const addressed =
        opts.staff !== undefined
          ? { address: opts.staff.address, language: null, identity: null, person: null, bySetting: true }
          : await addressFor(
              { db, view, outboxId: outbox.id, read },
              box.definition,
              producer,
              opts.removed === true ? { ...values, [producer.link]: about.row[aboutKey] } : values,
              { tableId: about.table.id, row: about.row },
            );
      if (addressed.person !== null && producer.optIn === true && recipient.optIn !== undefined && !sameValue(true, addressed.person[recipient.optIn])) return null;
      // Asked only whether it would go: an address to send it to.
      if (opts.dry === true) {
        opts.onAddress?.(addressed.address);
        return addressed.address === null ? null : values;
      }
      // A rehearsal's message is the rehearsing person's: never the address the row carries.
      const rehearsing = rehearser === null ? null : ((await usersRepo(deps.meta).findById(rehearser))?.email ?? null);
      values[cols.to] = rehearser === null ? addressed.address : rehearsing;
      // The row the message is about may say its language (an order placed in German): it wins over the person's.
      // A message to an address a setting holds is the business's own (a new order told to the shop): it is written in
      // the workspace's language, never in the language of the customer whose row it is about.
      const width = cols.language === undefined ? null : (outbox.table.columns.find((column) => column.name === cols.language)?.maxLength ?? null);
      const language = addressed.bySetting ? null : (producedLanguage(box.definition, producer, about.row, width) ?? addressed.language);
      if (cols.language !== undefined && language !== null) values[cols.language] = language;
      // A held message waits for a person whatever its address: it is looked up again when approved.
      values[cols.status] = producer.hold === true ? 'held' : addressed.address !== null ? 'queued' : 'skipped';
      if (values[cols.status] === 'skipped' && cols.error !== undefined) values[cols.error] = isTextKind(box.definition, producer.kind) ? TEXT_NO_NUMBER : 'No email on file';
      // The changed row as it was (a stay's old dates and total), kept on the message for its template.
      if (producer.was !== undefined && cols.was !== undefined) {
        const kept = wasOf(source, producer.was, opts.before ?? null);
        const width = outbox.table.columns.find((column) => column.name === cols.was)?.maxLength;
        if (width !== undefined && width !== null && kept.length > width) {
          values[cols.status] = 'failed';
          if (cols.error !== undefined) values[cols.error] = WAS_TOO_LONG;
        } else values[cols.was] = kept;
      }

      // A message whose figures have nowhere to be kept is not one to send.
      if (opts.kept !== undefined) {
        if (cols.was === undefined) return null;
        values[cols.was] = JSON.stringify(opts.kept);
      }
      if (opts.override?.subject !== undefined && cols.subjectOverride !== undefined) values[cols.subjectOverride] = opts.override.subject;
      if (opts.override?.body !== undefined && cols.bodyOverride !== undefined) values[cols.bodyOverride] = opts.override.body;
      // A capped kind past its day's cap is kept and waits for a person to release it (held → queued); nothing else changes.
      // The place is taken last, just before the row is written, and given back if the write fails (below): meta and the
      // app's database are two databases, so the count cannot share the row's transaction.
      if (producer.dailyCap !== undefined && values[cols.status] === 'queued' && rehearser === null) {
        const day = dayKey(now, zone);
        if (await outboxDayCountsRepo(deps.meta).take(box.row.manifestId, producer.kind, day, producer.dailyCap)) took = { kind: producer.kind, day };
        else {
          values[cols.status] = 'held';
          if (cols.error !== undefined) values[cols.error] = DAILY_CAP_SENTENCE;
        }
      }
      return await deps.writes.create({
        target: { connectionId: box.connectionId, view, table: outbox, db, dialect: handle.dialect },
        values,
        context: outboxContext(box.appKey, outbox.id),
        announce: async () => {},
      });
    }, opts.db === undefined ? {} : { openTransaction: 'run' }).catch(async (error: unknown) => {
      // The row was not written (or its transaction did not commit): the place it took is free again.
      await giveBack();
      throw error;
    });
    if (written === null) return false;
    if (opts.dry === true) return true;
    if (rehearser !== null) {
      const messageKey = Object.fromEntries(outbox.primaryKey.map((c) => [c, written[c]]));
      await noteRehearsalRow(deps.meta, box.connectionId, outbox.id, messageKey, rehearser);
      // A rehearsal's row goes with the sample, and so does what was said of it, though it names the real person it was
      // rehearsed for: left behind, it would keep the row, and the plan or the class it is of. A message written inside
      // its caller's transaction is not entered: nothing that is rehearsed writes one there.
      if (opts.db === undefined) {
        const lists = await sampleListsNaming(deps.meta, handle.db, box.connectionId, about.table, { [aboutKey]: about.row[aboutKey] }).catch(() => []);
        await listRuleMadeRow(deps.meta, { connectionId: box.connectionId, db: handle.db, dialect: handle.dialect, table: outbox }, messageKey, lists, now).catch((error: unknown) => {
          deps.logger?.warn({ err: error, kind: producer.kind }, 'a rehearsal’s message could not be entered as sample data');
        });
      }
    }
    if (opts.db !== undefined) {
      opts.written?.(written);
      return written[cols.status] === 'queued' || written[cols.status] === 'held';
    }
    deps.announce?.(box.connectionId, outbox, written, 'create');
    return written[cols.status] === 'queued' || written[cols.status] === 'held';
  }

  /**
   * The same, for a message heard from a write: the write stands whatever becomes of its message, and nobody asks for
   * it again. So one the outbox was held for is asked for by a job. One a removal announces has no row to be read again:
   * it is only logged, as before. `outbox.held`: found held once for this write, so the rest of its messages go to the
   * job at once, and whoever saves waits for one, not for each of them.
   */
  async function queueOrAsk(box: LiveOutbox, producer: OutboxProducer, source: ResolvedTable, row: Row, opts: Parameters<typeof queue>[4], outbox: { held: boolean }): Promise<boolean> {
    const key = source.primaryKey[0];
    const pk = key === undefined ? undefined : row[key];
    try {
      if (!outbox.held) return await queue(box, producer, source, row, opts);
    } catch (error) {
      if (!onlyHeld(error) || deps.askAgain === undefined || opts.at !== undefined || opts.removed === true || pk === null || pk === undefined) throw error;
      outbox.held = true;
    }
    if (deps.askAgain !== undefined && pk !== null && pk !== undefined) {
      const { person, staff } = opts;
      await deps.askAgain({
        connectionId: box.connectionId,
        app: box.appKey,
        producer: (box.definition.producers ?? []).indexOf(producer),
        kind: producer.kind,
        table: source.id,
        pk: plainKey(pk),
        ...(person === undefined || person === null ? {} : { person: plainKey(person) }),
        ...(staff === undefined ? {} : { staff: staff.user }),
        ...(producer.was === undefined ? {} : { before: JSON.parse(wasOf(source, producer.was, opts.before ?? null)) as Row }),
      });
      deps.logger?.info?.({ appKey: box.appKey, kind: producer.kind }, 'the outbox was held; the message is queued a little later');
    }
    return false;
  }

  /** Whether a row is still in the state a message heard from a write tells of: the message may be asked for again. */
  function stillSo(producer: OutboxProducer, row: Row): boolean {
    if ('onCreate' in producer) return holds(producer.onCreate.where, row);
    if (!('onChange' in producer)) return true;
    const change = producer.onChange;
    if (!holds(change.where, row)) return false;
    return 'columns' in change || (Array.isArray(change.to) ? change.to : [change.to]).some((candidate) => sameValue(candidate, row[change.column]));
  }

  async function queueAgain(payload: OutboxAgain): Promise<boolean> {
    const box = (await live()).find((one) => one.connectionId === payload.connectionId && one.appKey === payload.app);
    const producers = box?.definition.producers ?? [];
    const matches = (one: OutboxProducer | undefined): one is OutboxProducer => one !== undefined && one.kind === payload.kind && !('onDelete' in one) && sourceOf(one).table === payload.table;
    const producer = matches(producers[payload.producer]) ? producers[payload.producer] : producers.find(matches);
    if (box === undefined || producer === undefined) return false;
    const view = await deps.viewFor(box.connectionId);
    if (view === null) return false;
    const { db } = await deps.manager.data(box.connectionId);
    const row = await rowOf(db, view, payload.table, payload.pk);
    // Gone meanwhile, or past needing it: nothing to say.
    if (row === null || !stillSo(producer, row) || (sourceOf(producer).via === undefined && dropReason(producer.dropWhen, row) !== null)) return false;
    let staff: StaffRecipient | undefined;
    if (payload.staff !== undefined) {
      const user = await usersRepo(deps.meta).findById(payload.staff);
      if (user === null || user.status !== 'active') return false;
      staff = { user: user.id, address: user.email, name: user.name ?? '' };
    }
    const queued = await queue(box, producer, view.table(payload.table), row, {
      now: Date.now(),
      ...(payload.before === undefined ? {} : { before: payload.before }),
      ...(payload.person === undefined ? {} : { person: payload.person }),
      ...(staff === undefined ? {} : { staff }),
    });
    if (queued && producer.hold !== true) deps.onQueued?.(box.appKey);
    return queued;
  }

  /** A row was removed: one message for each producer that announces removals of its table. */
  async function onRemoved(event: RecordWriteEvent): Promise<void> {
    const gone = event.before;
    // Nobody read the row before it went, or it went as an undo or a forgetting: nothing is said of it.
    if (gone === null || event.cause !== undefined) return;
    try {
      for (const box of await live()) {
        if (box.connectionId !== event.connectionId || box.definition.table === event.table.id) continue;
        let queued = false;
        const now = Date.now();
        for (const producer of box.definition.producers ?? []) {
          if (!('onDelete' in producer) || producer.onDelete.table !== event.table.id || !holds(producer.onDelete.where, gone)) continue;
          queued = (await queue(box, producer, event.table, gone, { now, before: gone, removed: true })) || queued;
        }
        if (queued) deps.onQueued?.(box.appKey);
      }
    } catch (error) {
      // The row is gone; an email its removal should have queued is logged, never the removal's failure.
      deps.logger?.warn({ err: error, table: event.table.id }, 'app outbox producer failed');
    }
  }

  /**
   * Whether an app's own mail to a member is held for a membership the UK
   * rules reach: the engine sends the notice it stands for (`memberships/uk.ts`).
   * `about` reads a status move by the member table's own status words.
   */
  async function heldForUk(box: LiveOutbox, table: ResolvedTable, row: Row, about: { renewal: { interval: string; intervalCount: number } | null } | { column: string; before: Row | null }): Promise<boolean> {
    const name = { connectionId: box.connectionId, appKey: box.appKey, membersTable: table.id };
    const settings = await keptRead(deps.meta, ['adminium_membership_settings'], `membership-settings:${JSON.stringify(name)}`, () => membershipsRepo(deps.meta).settingsFor(name)).catch(() => null);
    const entry = settings === null ? null : await entryOf(settings);
    if (entry === null || table.primaryKey.length === 0) return false;
    if ('renewal' in about) return ukHoldsAppMail(deps.meta, name, rowKeyOf(table, row), 'renewal', null, about.renewal as never);
    const status = entry.member.status;
    if (about.column !== status.column) return false;
    const statusOf = (value: unknown) => (Object.entries(status.values).find(([, word]) => word === String(value))?.[0] ?? null) as string | null;
    const to = statusOf(row[status.column]);
    if (to !== 'cancelling' && to !== 'ended') return false;
    const left = statusOf(about.before?.[status.column]);
    const before = left === 'pastDue' ? 'past_due' : left;
    return ukHoldsAppMail(deps.meta, name, rowKeyOf(table, row), to === 'cancelling' ? 'ending' : 'ended', before as never);
  }

  async function onRecordEvent(event: RecordWriteEvent): Promise<void> {
    if (event.action === 'delete') return onRemoved(event);
    if (event.after === null) return;
    // A person's details deleted at their asking is no change anyone is told of: no producer hears it, and no message keeps what it was.
    if (event.cause === 'forget') return;
    try {
      for (const box of await live()) {
        if (box.connectionId !== event.connectionId) continue;
        if (box.definition.table === event.table.id) {
          // An undo that puts a message back to queued waits for the next sweep, as it would have.
          if (event.cause === 'undo') continue;
          // A person approved a message, or queued one again: send it now, not at the next sweep.
          const status = box.definition.columns.status;
          if (event.after[status] === 'queued' && event.before?.[status] !== 'queued') deps.onQueued?.(box.appKey);
          continue;
        }
        let queued = false;
        const outbox = { held: false };
        const now = Date.now();
        for (const producer of box.definition.producers ?? []) {
          if ('onCreate' in producer) {
            if (event.action !== 'create' || producer.onCreate.table !== event.table.id || !holds(producer.onCreate.where, event.after)) continue;
          } else if ('onChange' in producer) {
            const change = producer.onChange;
            if (event.action !== 'update' || change.table !== event.table.id || !holds(change.where, event.after)) continue;
            // "Changed to": with no stored row to compare, nothing is assumed to have changed.
            if (event.before === null) continue;
            if ('columns' in change) {
              // Any of these columns really changed, compared with the row as it was stored.
              const before = event.before;
              if (!change.columns.some((column) => changedValue(event.table, column, before[column], event.after![column]))) continue;
            } else {
              // An undo puts back what a change moved: only a producer of "these columns changed" hears it.
              if (event.cause === 'undo') continue;
              const to = Array.isArray(change.to) ? change.to : [change.to];
              const value = event.after[change.column];
              if (!to.some((candidate) => sameValue(candidate, value)) || sameValue(event.before[change.column], value)) continue;
              // A member's own mail on a cancel or its end: the engine's UK notice goes instead.
              if (producer.staff === undefined && (await heldForUk(box, event.table, event.after, { column: change.column, before: event.before }))) continue;
            }
          } else continue;
          if (event.cause === 'undo' && 'onCreate' in producer) continue;
          if (producer.each !== undefined || producer.staff !== undefined) {
            // One message to each of the people the links reach (or the staff), each their own.
            const view = await deps.viewFor(box.connectionId);
            if (view === null) continue;
            const made = await queueEach(box, view, producer, event.table, event.after, { now, before: event.before }, outbox);
            queued = (made > 0 && producer.hold !== true) || queued;
            continue;
          }
          const made = await queueOrAsk(box, producer, event.table, event.after, { now, before: event.before }, outbox);
          queued = (made && producer.hold !== true) || queued;
        }
        if (queued) deps.onQueued?.(box.appKey);
      }
    } catch (error) {
      // The write happened; an email it should have queued is logged, never the write's failure.
      deps.logger?.warn({ err: error, table: event.table.id }, 'app outbox producer failed');
    }
  }

  /** The `before` reminders now due. */
  async function reminders(box: LiveOutbox, view: SnapshotView, db: Kysely<SourceDatabase>, dialect: Dialect, now: number): Promise<number> {
    let queued = 0;
    for (const producer of box.definition.producers ?? []) {
      if (!('before' in producer)) continue;
      const before = producer.before;
      const source = view.table(before.table);
      const atColumn = source.columns.get(before.at);
      if (atColumn === undefined) continue;
      // Everything that could be due within the largest lead anyone may
      // choose, bounded in the spelling the engine keeps the column in.
      const spelled = (ms: number) => bindWriteValue(atColumn, new Date(ms).toISOString(), dialect);
      // A lead sent at a wall time may fall up to a day earlier than the hour itself: look a day further.
      const reach = before.lead.max * HOUR + (before.lead.at === undefined ? 0 : 24 * HOUR);
      const zone = before.lead.at === undefined ? 'UTC' : await zoneOf(box.connectionId);
      const rows = (await db
        .selectFrom(source.id as never)
        .selectAll()
        .where(before.at as never, '>', spelled(now) as never)
        .where(before.at as never, '<=', spelled(now + reach) as never)
        .execute()) as Row[];
      const lead = before.lead;
      // A member table's renewals: led by the days before a renewal its admin set (a week until set).
      const memberSettings = 'memberships' in lead ? await membershipsRepo(deps.meta).settingsFor({ connectionId: box.connectionId, appKey: box.appKey, membersTable: source.id }) : null;
      const renewalDays = 'memberships' in lead ? (memberSettings?.renewDaysBefore ?? RENEW_DAYS_DEFAULT) : null;
      // A yearly plan's renewal is told a month ahead at least: its plan read once a run.
      const memberEntry = memberSettings === null ? null : await entryOf(memberSettings);
      const periods = new Map<string, { interval: string; intervalCount: number } | null>();
      const periodOfPlan = async (planKey: unknown): Promise<{ interval: string; intervalCount: number } | null> => {
        if (memberEntry === null || planKey === null || planKey === undefined) return null;
        const key = String(planKey);
        if (!periods.has(key)) {
          const plan = await rowOf(db, view, memberEntry.plans.table, planKey).catch(() => null);
          periods.set(key, plan === null ? null : periodOf(memberEntry, plan));
        }
        return periods.get(key) ?? null;
      };
      const fallback =
        'memberships' in lead || lead.fallback === undefined ? null : ((await settingsRow(db, lead.fallback.table, [lead.fallback.column]))?.[lead.fallback.column] ?? null);
      for (const row of rows) {
        if (!holds(before.where, row)) continue;
        let hours: number;
        if ('memberships' in lead) {
          // A renewal the UK rules remind of: the engine's reminder goes instead.
          const period = await periodOfPlan(memberEntry === null ? null : row[memberEntry.member.plan]);
          if (producer.staff === undefined && (await heldForUk(box, source, row, { renewal: period }))) continue;
          hours = renewalNoticeDays(renewalDays!, period) * 24;
        }
        else {
          const person = await rowOf(db, view, lead.table, row[lead.via]);
          const chosen = person?.[lead.column];
          hours = Number(chosen === null || chosen === undefined ? fallback : chosen);
        }
        if (!Number.isFinite(hours) || hours <= 0) continue;
        const instant = asInstant(row[before.at]);
        if (instant === null) continue;
        const reached = instant - Math.min(hours, before.lead.max) * HOUR;
        // "The day before at 09:00": the venue's day the lead reaches, at that wall time.
        const due = before.lead.at === undefined ? reached : (wallOn(venueClock(new Date(reached), zone).day, before.lead.at, zone)?.getTime() ?? reached);
        if (due > now) continue;
        // Made, or moved to its time, once the reminder's moment was here or as good as: the message that said so says it all.
        if (before.madeAt?.some((column) => (asInstant(row[column]) ?? -Infinity) > due - HOUR) === true) continue;
        queued += await queueEach(box, view, producer, source, row, { at: instant, now });
      }
    }
    return queued + (await everyTime(box, view, db, now));
  }

  /**
   * One message about `row`, or — with `each` — one to each of the people its links reach, each their own (a class
   * tomorrow told to every member). Answers how many were queued.
   */
  async function queueEach(box: LiveOutbox, view: SnapshotView, producer: OutboxProducer, source: ResolvedTable, row: Row, opts: { at?: number | undefined; within?: { from: number; to: number } | undefined; now: number; before?: Row | null | undefined }, outbox = { held: false }): Promise<number> {
    if (producer.staff !== undefined) {
      const handle = await deps.manager.data(box.connectionId);
      // The staff are reached from the row the message is about: the source row, or the row a child source's link names.
      const via = sourceOf(producer).via;
      const aboutRow = via === undefined ? row : await rowOf(handle.db, view, referenced(view, source.id, via), row[via]);
      if (aboutRow === null) return 0;
      const staff = await staffRecipients({ meta: deps.meta, db: handle.db, view, dialect: handle.dialect, staff: producer.staff, row: aboutRow, timezone: await zoneOf(box.connectionId), now: opts.now });
      if (staff === 'too-many') {
        deps.logger?.warn({ appKey: box.appKey, kind: producer.kind, table: source.id }, `a message to staff reaches more than ${String(STAFF_MOST)} people: nobody was told`);
        return 0;
      }
      let made = 0;
      for (const one of staff) if (await queueOrAsk(box, producer, source, row, { ...opts, staff: one }, outbox)) made += 1;
      return made;
    }
    if (producer.each === undefined) return (await queueOrAsk(box, producer, source, row, opts, outbox)) ? 1 : 0;
    const handle = await deps.manager.data(box.connectionId);
    const people = await eachRecipients({ db: handle.db, view, dialect: handle.dialect, each: producer.each, row, timezone: await zoneOf(box.connectionId), now: opts.now });
    if (people === 'too-many') {
      deps.logger?.warn({ appKey: box.appKey, kind: producer.kind, table: source.id }, `one message to each of many reaches more than ${String(EACH_MOST)} people: nobody was told`);
      return 0;
    }
    let made = 0;
    for (const person of people) if (await queueOrAsk(box, producer, source, row, { ...opts, person }, outbox)) made += 1;
    return made;
  }

  /** The moment a producer by the clock last finished, by producer: its rows are not read again until the next. */
  const everyDone = new VisitorMap<string, number>();
  /** Where one stopped with rows still to tell, for the moment it was telling: the next minute goes on from there. */
  const everyUpTo = new VisitorMap<string, { moment: number; key: unknown }>();

  /**
   * The messages by the clock now due (`every`): today's moment (or this week's, with a `day`), `at` on the venue's
   * clock, once it has come and for a day after (a server away longer sends that one none). Each row meeting `where`
   * then, one message a row (or person) each time: the moment is the message's due, which the log finds it by.
   */
  async function everyTime(box: LiveOutbox, view: SnapshotView, db: Kysely<SourceDatabase>, now: number): Promise<number> {
    let queued = 0;
    const zone = await zoneOf(box.connectionId);
    for (const [index, producer] of (box.definition.producers ?? []).entries()) {
      if (!('every' in producer)) continue;
      const set = typeof producer.every.day === 'object' || typeof producer.every.at === 'object';
      const clock = await clockOf(producer.every, settingReader(deps.meta, db, view, box.connectionId));
      const moment = clock === null ? null : clockMoment(clock.day, clock.at, zone, now);
      if (moment === null || now - moment > 24 * HOUR) continue;
      // A day or an hour changed in the settings after this time's went: one a calendar week or day on the venue's clock, whatever they were changed to.
      const within = set ? clockSpan(producer.every.day !== undefined, moment, zone) : undefined;
      const done = `${box.connectionId}|${box.appKey}|${String(index)}`;
      if (everyDone.get(done) === moment) continue;
      let source: ResolvedTable;
      try {
        source = view.table(producer.every.table);
      } catch {
        continue;
      }
      const key = source.primaryKey[0];
      if (key === undefined) continue;
      // The whole table, a page at a time in the order of its key: `where` narrows the rows, never which ones are looked at.
      const stopped = everyUpTo.get(done);
      let after: unknown = stopped?.moment === moment ? stopped.key : undefined;
      let told = 0;
      let over = false;
      for (;;) {
        let page = db.selectFrom(source.id as never).selectAll();
        if (after !== undefined) page = page.where(key as never, '>', after as never);
        const rows = (await page.orderBy(key as never).limit(EVERY_PAGE).execute()) as Row[];
        for (const row of rows) {
          after = row[key];
          if (!holds(producer.every.where, row)) continue;
          queued += await queueEach(box, view, producer, source, row, { at: moment, within, now });
          told += 1;
          if (told >= EVERY_ROWS_MOST) break;
        }
        if (told >= EVERY_ROWS_MOST) break;
        if (rows.length < EVERY_PAGE) {
          over = true;
          break;
        }
      }
      // More than one look tells: the next one, a minute on, goes on from there.
      if (!over) {
        everyUpTo.set(done, { moment, key: after });
        continue;
      }
      everyUpTo.delete(done);
      everyDone.set(done, moment);
    }
    return queued;
  }

  /**
   * A watched row that reached its state with no message of a held
   * producer's kind — a crash between the write and its producers, or an
   * invoice brought in by an import — gets it now, held. Only `onChange`
   * producers on the watched table itself: they say what "reached the state"
   * means. A row a `dropWhen` already covers needs none.
   */
  /** Where each held producer's repair stopped, so the next minute goes on from there. */
  const repairedUpTo = new VisitorMap<string, unknown>();
  async function repair(box: LiveOutbox, view: SnapshotView, db: Kysely<SourceDatabase>, now: number): Promise<number> {
    let made = 0;
    const outbox = view.table(box.definition.table);
    for (const producer of box.definition.producers ?? []) {
      // Only a producer of a state reached: "these columns changed" says no state a row sits in.
      if (producer.hold !== true || !('onChange' in producer) || producer.onChange.via !== undefined || 'columns' in producer.onChange) continue;
      const change = producer.onChange;
      const source = view.table(change.table);
      const key = source.primaryKey[0];
      if (key === undefined) continue;
      const states = Array.isArray(change.to) ? change.to : [change.to];
      // A page a minute, taken up where the last one stopped: rows it passes
      // over for good (paid, sample) never starve the ones after them.
      const place = `${box.appKey}|${producer.kind}`;
      const after = repairedUpTo.get(place);
      let query = db
        .selectFrom(`${source.id} as src` as never)
        .selectAll('src' as never)
        .where(sql.ref(`src.${change.column}`), 'in', states as never);
      if (after !== undefined) query = query.where(sql.ref(`src.${key}`), '>', after as never);
      const candidates = (await query
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom(`${outbox.id} as ob` as never)
                .select(sql`1`.as('one'))
                .where(sql.ref(`ob.${box.definition.columns.kind}`), '=', producer.kind)
                .whereRef(sql.ref(`ob.${producer.link}`) as never, '=', sql.ref(`src.${key}`) as never),
            ),
          ),
        )
        .orderBy(sql.ref(`src.${key}`))
        .limit(SCAN_BATCH)
        .execute()) as Row[];
      if (candidates.length < SCAN_BATCH) repairedUpTo.delete(place);
      else repairedUpTo.set(place, candidates.at(-1)![key]);
      for (const row of candidates) {
        if (!holds(change.where, row) || dropReason(producer.dropWhen, row) !== null) continue;
        if (await queue(box, producer, source, row, { now })) made += 1;
      }
    }
    return made;
  }

  /**
   * The waiting messages judged again: re-dated when their inputs moved,
   * skipped when no longer needed, skipped when overtaken.
   */
  async function judge(box: LiveOutbox, view: SnapshotView, now: number): Promise<void> {
    const definition = box.definition;
    const cols = definition.columns;
    // A batch is dropped and overtaken like any message, but never re-dated: its window is its day.
    const judged = (definition.producers ?? []).filter(
      (producer) => (producer.batchMinutes === undefined && producer.due !== undefined) || producer.dropWhen !== undefined || producer.supersede !== undefined,
    );
    if (judged.length === 0) return;
    const handle = await deps.manager.data(box.connectionId);
    const outbox = view.table(definition.table);
    const key = outbox.primaryKey[0];
    if (key === undefined) return;
    const zone = await zoneOf(box.connectionId);
    const kinds = [...new Set(judged.map((producer) => producer.kind))];
    // Every waiting message, a page at a time. The outbox is let go of after each: whoever queues a message meanwhile
    // waits for one page, not for a whole show's reminders.
    let last: unknown;
    for (let more = true; more; ) {
      const changed: Row[] = [];
      await withNamedLock({ db: handle.db, dialect: handle.dialect }, `outbox|${box.connectionId}|${box.appKey}`, 'CAPACITY_BUSY', async (db) => {
        const read = settingReader(deps.meta, db, view, box.connectionId);
        let page = db
          .selectFrom(outbox.id as never)
          .selectAll()
          .where(cols.kind as never, 'in', kinds as never)
          .where(cols.status as never, 'in', ['held', 'queued'] as never);
        if (last !== undefined) page = page.where(key as never, '>', last as never);
        const rows = (await page.orderBy(key as never).limit(SCAN_BATCH).execute()) as Row[];
        more = rows.length === SCAN_BATCH;
        if (rows.length === 0) return;
        last = rows.at(-1)![key];
        const verdicts = await verdictsFor({ db, view, outbox, definition, zone, read, now }, rows, 'scan');
        for (const row of rows) {
          const verdict = verdicts.get(row);
          if (verdict === undefined) continue;
          const values: Row = {};
          if (verdict.skip !== undefined) {
            values[cols.status] = 'skipped';
            if (cols.skipReason !== undefined) values[cols.skipReason] = verdict.skip;
            else if (cols.error !== undefined) values[cols.error] = skipSentence(verdict.skip);
          } else if (verdict.due !== undefined && cols.due !== undefined) {
            values[cols.due] = verdict.due === null ? null : spell(outbox, cols.due, verdict.due);
          } else continue;
          const result = await deps.writes.update({
            target: { connectionId: box.connectionId, view, table: outbox, db, dialect: handle.dialect },
            pk: { [key]: row[key] },
            values,
            context: outboxContext(box.appKey, outbox.id),
            // Only while it still is as it was read: a person approving it meanwhile wins.
            refine: (query) => query.where(sql.ref(cols.status), '=', row[cols.status] as string),
            skipIfNone: true,
            announce: async () => {},
          });
          if (result.count > 0 && result.after !== null) changed.push(result.after);
        }
      });
      for (const row of changed) deps.announce?.(box.connectionId, outbox, row, 'update');
      if (more) await new Promise((resolve) => setImmediate(resolve));
    }
  }

  /** Connections whose times this process looks or looked through, and until when that holds: one that failed is tried again. */
  const lookedThrough = new VisitorMap<string, { until: number; look: Promise<void> }>();

  /** Times left behind their followed column before 0.4.11, put right once, before anything is timed or sent by them. */
  function timesRight(box: LiveOutbox, now: number = Date.now()): Promise<void> {
    const known = lookedThrough.get(box.connectionId);
    if (known !== undefined && known.until > now) return known.look;
    const entry = { until: now + LOOK_AGAIN_MS, look: Promise.resolve() };
    entry.look = lookThrough(box.connectionId, now).then((done) => {
      if (done) entry.until = Number.POSITIVE_INFINITY;
    });
    lookedThrough.set(box.connectionId, entry);
    return entry.look;
  }

  async function lookThrough(connectionId: string, now: number): Promise<boolean> {
    try {
      // Nothing is put right where Adminium doesn't write; asked again in ten minutes.
      if (!(await writableConnections(deps.meta)).has(connectionId)) return false;
      const view = await deps.viewFor(connectionId);
      if (view === null) return false;
      const { db, dialect } = await deps.manager.data(connectionId);
      const put = await putFollowedMomentsRight({ meta: deps.meta, connectionId, view, db, dialect, zone: await zoneOf(connectionId), now });
      if (put !== null && put > 0) deps.logger?.info?.({ connectionId, rows: put }, 'times that had stayed behind the column they are counted from were put right');
      return true;
    } catch (error) {
      deps.logger?.warn({ err: error, connectionId }, 'times counted from a followed column could not be looked through; tried again in ten minutes');
      return false;
    }
  }

  async function scan(now: number = Date.now()): Promise<number> {
    let total = 0;
    for (const box of await live()) {
      try {
        const view = await deps.viewFor(box.connectionId);
        if (view === null) continue;
        const { db, dialect } = await deps.manager.data(box.connectionId);
        await timesRight(box, now);
        const queued = await reminders(box, view, db, dialect, now);
        const made = await repair(box, view, db, now);
        await judge(box, view, now);
        await appOutboxesRepo(deps.meta).markScanned(box.appKey, now);
        if (queued > 0) deps.onQueued?.(box.appKey);
        total += queued + made;
      } catch (error) {
        deps.logger?.warn({ err: error, appKey: box.appKey }, 'app outbox scan failed');
      }
    }
    return total;
  }

  async function watches(connectionId: string, tableId: string): Promise<boolean> {
    return (await live()).some(
      (box) =>
        box.connectionId === connectionId &&
        // A person approving a message is told apart from one re-sending it by the stored row.
        (box.definition.table === tableId || (box.definition.producers ?? []).some((producer) => 'onChange' in producer && producer.onChange.table === tableId)),
    );
  }

  async function hearsCreates(connectionId: string, tableId: string): Promise<boolean> {
    return (await live()).some((box) => box.connectionId === connectionId && (box.definition.producers ?? []).some((producer) => 'onCreate' in producer && producer.onCreate.table === tableId));
  }

  const hears = async (connectionId: string, tableId: string): Promise<boolean> => (await watches(connectionId, tableId)) || (await hearsCreates(connectionId, tableId));

  async function releasing(connectionId: string, tableId: string): Promise<readonly ReleasedLink[]> {
    const boxes = (await stored()).filter((box) => box.connectionId === connectionId);
    if (boxes.length === 0) return [];
    const removing = boxes.filter((box) => (box.definition.producers ?? []).some((producer) => removalTableOf(producer) === tableId));
    const view = await deps.viewFor(connectionId);
    if (view === null) return [];
    const keyOf = (outbox: string): string | undefined => {
      try {
        const key = view.table(outbox).primaryKey;
        return key.length === 1 ? key[0] : undefined;
      } catch {
        return undefined;
      }
    };
    const out = removing.flatMap((box) => releasedLinksOf(box.definition, tableId, keyOf));
    /*
     * Every link of an app's outbox to the table lets go too, whatever its producers listen for: a message mailed
     * about a recording must not stop a teacher removing it (or an undo taking its create back). The key has no
     * delete action, so without this the database refuses the removal while a message names the row.
     */
    return withLinks(out, boxes.flatMap((box) => expiringLinksOf(box.definition, tableId, keyOf, (outbox, column) => referenced(view, outbox, column))));
  }

  /** The outbox of the app, and the message it would write about the row: its link to the row's table, and the recipient the kind declares when resent. */
  async function kindProducer(input: KindInput): Promise<{ box: LiveOutbox; producer: OutboxProducer } | null> {
    const box = (await live()).find((candidate) => candidate.connectionId === input.connectionId && candidate.appKey === input.appKey);
    if (box === undefined || box.definition.kinds[input.kind] === undefined) return null;
    const view = await deps.viewFor(box.connectionId);
    if (view === null) return null;
    const outbox = view.table(box.definition.table);
    // The outbox's own link to the row's table: the column its message is about. A message about its recipient: the recipient column.
    const via = box.definition.recipient.via;
    const link =
      input.about === 'recipient'
        ? referenced(view, outbox.id, via) === input.table.id
          ? via
          : undefined
        : Object.values(box.definition.links ?? {}).find((column) => referenced(view, outbox.id, column) === input.table.id);
    if (link === undefined) return null;
    let recipient: OutboxProducer['recipient'];
    if (input.resend === true) {
      // As the kind's own producer addresses it, from the row alone: the one answer the validator gave.
      const columnsOf = (tableId: string) => {
        try {
          const table = view.table(tableId);
          return [...table.columns.keys()].map((name) => ({ name, references: referenced(view, table.id, name) ?? null }));
        } catch {
          return undefined;
        }
      };
      const address = resendAddressOf(box.definition as never, input.kind, input.table.id, columnsOf);
      if (address === null) return null;
      recipient = address.recipient;
    }
    // Sent by the kind's own rules: its gate judged as any of its messages' (a switch off sends nothing), and a message a person approves never sent from a link.
    const declared = producerOf(box.definition, input.kind);
    // …nor one that is written when a row is removed: this row is there.
    if (declared?.hold === true || (declared !== undefined && 'onDelete' in declared)) return null;
    const producer = {
      kind: input.kind,
      link,
      onCreate: { table: input.table.id },
      ...(input.again === true ? { repeat: true as const } : { repeatBy: input.repeatBy }),
      ...(recipient === undefined ? {} : { recipient }),
      ...(declared?.gate === undefined ? {} : { gate: declared.gate }),
    } as OutboxProducer;
    return { box, producer };
  }

  async function queueKind(input: { connectionId: string; appKey: string; kind: string; table: ResolvedTable; row: Row; repeatBy: string; person?: unknown; dry?: boolean } & Pick<KindInput, 'about' | 'kept'>): Promise<boolean> {
    const found = await kindProducer(input);
    if (found === null) return false;
    const queued = await queue(found.box, found.producer, input.table, input.row, {
      now: Date.now(),
      ...(input.person === undefined ? {} : { person: input.person }),
      ...(input.dry === true ? { dry: true } : {}),
      ...(input.about === 'recipient' ? { alone: true } : {}),
      ...(input.kept === undefined ? {} : { kept: input.kept }),
    });
    if (queued && input.dry !== true) deps.onQueued?.(found.box.appKey);
    return queued;
  }

  async function addressKind(input: KindInput): Promise<string | null> {
    const found = await kindProducer(input);
    if (found === null) return null;
    let address: string | null = null;
    const would = await queue(found.box, found.producer, input.table, input.row, {
      now: Date.now(),
      dry: true,
      ...(input.person === undefined ? {} : { person: input.person }),
      onAddress: (value) => {
        address = value;
      },
    });
    return would ? address : null;
  }

  async function queueKindIn(db: Kysely<SourceDatabase>, input: KindInput): Promise<{ id: unknown; settle: () => void } | null> {
    const found = await kindProducer(input);
    if (found === null) return null;
    let row: Row | null = null;
    const queued = await queue(found.box, found.producer, input.table, input.row, {
      now: Date.now(),
      db,
      ...(input.person === undefined ? {} : { person: input.person }),
      ...(input.override === undefined ? {} : { override: input.override }),
      written: (value) => {
        row = value;
      },
    });
    if (!queued || row === null) return null;
    const made: Row = row;
    const held = await deps.viewFor(found.box.connectionId);
    const key = held?.table(found.box.definition.table).primaryKey[0];
    return {
      id: key === undefined ? null : (made[key] ?? null),
      settle: () => {
        void (async () => {
          const view = await deps.viewFor(found.box.connectionId);
          if (view !== null) deps.announce?.(found.box.connectionId, view.table(found.box.definition.table), made, 'create');
          deps.onQueued?.(found.box.appKey);
        })().catch(() => {});
      },
    };
  }

  return {
    onRecordEvent,
    scan,
    timesRight,
    live,
    all: stored,
    watches,
    hears,
    hearsCreates,
    releasing,
    reset: () => {
      cached.value = null;
    },
    queueKind,
    addressKind,
    queueKindIn,
    queueAgain,
  };
}

// --- judging a message before it goes -----------------------------------------

export interface Verdict {
  /** Skip it, and why. */
  skip?: SkipReason;
  /** Its due moment worked out again (null: it can no longer be worked out). */
  due?: number | null;
  /** Not now: a payment for the row it is about has been on its way since this moment (a bank's direct debit). */
  heldSince?: number;
}

/**
 * What becomes of each row, judged together so a group's rows see each
 * other: skipped when the row it is about no longer needs it (`dropWhen`),
 * else overtaken when a later message of its group has come due, else
 * re-dated when its due moved by a second or more. A row absent from the map
 * stays as it is. The scan and the sender (just before it sends) share it.
 *
 * `scan` judges the rows still waiting: held, or queued with the due still
 * ahead, or queued by a person's approval. `send` judges rows about to go:
 * dropped and overtaken the same way, and a row whose due has moved ahead
 * is re-dated rather than sent. A queued row of a producer that holds was
 * approved by a person: it is dropped or overtaken, never re-dated. Nor is a
 * batch, whose due is the end of its window: it is dropped and overtaken
 * like any message, or the manifest's `dropWhen` and `supersede` on it would
 * say something that never happens.
 */
export async function verdictsFor(
  ctx: {
    db: Kysely<SourceDatabase>;
    view: SnapshotView;
    outbox: ResolvedTable;
    definition: Outbox;
    zone: string;
    read: SettingReader;
    now: number;
    /** Since when a payment for this row has been waiting for the bank, or null: a reminder about it waits. */
    paymentHold?: (table: ResolvedTable, row: Row) => Promise<number | null>;
  },
  rows: readonly Row[],
  mode: 'scan' | 'send',
): Promise<Map<Row, Verdict>> {
  const { db, view, outbox, definition, now } = ctx;
  const cols = definition.columns;
  const key = outbox.primaryKey[0] ?? '';
  const out = new Map<Row, Verdict>();
  const about = new Map<string, Row | null>();
  const aboutRow = async (producer: OutboxProducer, row: Row): Promise<{ table: ResolvedTable; row: Row } | null> => {
    const tableId = referenced(view, outbox.id, producer.link);
    if (tableId === undefined) return null;
    const id = row[producer.link];
    const memo = `${tableId}|${String(id)}`;
    if (!about.has(memo)) about.set(memo, await rowOf(db, view, tableId, id));
    const found = about.get(memo) ?? null;
    return found === null ? null : { table: view.table(tableId), row: found };
  };

  const judged: Row[] = [];
  for (const row of rows) {
    const producer = producerOf(definition, row[cols.kind]);
    if (producer === undefined) continue;
    // A batch is due when its window closes, whatever its producer's `due` reads.
    const batched = producer.batchMinutes !== undefined;
    const status = row[cols.status];
    const due = slotInstant(cols.due === undefined ? null : row[cols.due])?.getTime() ?? null;
    const approved = status === 'queued' && producer.hold === true;
    // Waiting: held; approved; for later; or of a producer with a day not yet worked out.
    const judge =
      mode === 'send' ? status === 'queued' : status === 'held' || (status === 'queued' && (approved || (due !== null && due > now) || (due === null && producer.due !== undefined)));
    if (!judge) continue;
    judged.push(row);
    const linked = await aboutRow(producer, row);
    const reason = dropReason(producer.dropWhen, linked?.row ?? null);
    if (reason !== null) {
      out.set(row, { skip: reason });
      continue;
    }
    // A dated mail that comes due while its switch is off is dropped, so it does not go out late when the switch comes back.
    // Judged only at its moment: a switch turned off and on again before then loses no one's reminder, because nothing would
    // queue it a second time. A mail a person holds, approved or queued again is theirs to decide.
    const decided = status === 'held' || (cols.approvedBy !== undefined && row[cols.approvedBy] !== null && row[cols.approvedBy] !== undefined && row[cols.approvedBy] !== '');
    if (
      producer.due !== undefined &&
      producer.hold !== true &&
      !decided &&
      due !== null &&
      due <= now &&
      typeof producer.gate === 'object' &&
      'setting' in producer.gate &&
      producer.gate.setting !== undefined
    ) {
      // Its moment as it stands now: a day moved ahead re-dates it below, and the switch is judged when that day comes.
      const moment = !batched && linked !== null && cols.due !== undefined ? await dueFor(producer.due, linked.row, linked.table.columns.get(producer.due.date), ctx.zone, ctx.read) : due;
      if (moment !== null && moment <= now && !sameValue(true, await ctx.read(producer.gate.setting))) {
        out.set(row, { skip: 'no-longer-needed' });
        continue;
      }
    }
    // Sent once per value of the row's repeat column: a message for a value the row no longer holds (an
    // offer that lapsed, offered again since) is overtaken by the message for the new one.
    const repeat = linked === null ? undefined : repeatKeyOf(definition, producer, linked.row);
    if (repeat !== undefined && !sameValue(row[repeat.column] ?? null, repeat.key)) {
      out.set(row, { skip: 'overtaken' });
      continue;
    }
    // A request to pay, about to go while the customer's payment is on its way: it would ask them to pay twice.
    if (mode === 'send' && linked !== null && ctx.paymentHold !== undefined && asksForPayment(producer)) {
      const since = await ctx.paymentHold(linked.table, linked.row).catch(() => null);
      if (since !== null) {
        out.set(row, { heldSince: since });
        continue;
      }
    }
    if (producer.due !== undefined && !approved && !batched && linked !== null && cols.due !== undefined) {
      const next = await dueFor(producer.due, linked.row, linked.table.columns.get(producer.due.date), ctx.zone, ctx.read);
      // "Tomorrow", when tomorrow is today or over: held back, unless a person queued it, and let go of a day later — a
      // date typed wrong is put right by then, and the message timed again. While it waits, it stays as it is.
      if (next !== null && !decided && producer.hold !== true && (await dayHasCome(ctx, producer, linked, next))) {
        const until = heldUntil(due, now, ctx.zone);
        if (mode === 'send') out.set(row, until === null ? { skip: 'no-longer-needed' } : { due: until });
        continue;
      }
      const moved = next === null ? due !== null : due === null || Math.abs(next - due) >= 1_000;
      // About to go: a due now AHEAD, or one that can no longer be worked out, holds it back.
      if (mode === 'send' ? moved && (next === null || next > now) : moved) out.set(row, { due: next });
    }
  }

  // Overtaken: per group and row it is about, the latest-ranked message that
  // has come due takes the place of every earlier one not yet sent.
  const judgedByKey = new Map(judged.map((row) => [String(row[key]), row] as const));
  const verdictOf = (candidate: Row): Verdict | undefined => {
    const own = judgedByKey.get(String(candidate[key]));
    return own === undefined ? undefined : out.get(own);
  };
  const dueOf = (candidate: Row): unknown => {
    const verdict = verdictOf(candidate);
    if (verdict?.due !== undefined) return verdict.due === null ? null : new Date(verdict.due);
    return cols.due === undefined ? null : candidate[cols.due];
  };
  const groups = new Set((definition.producers ?? []).flatMap((producer) => (producer.supersede === undefined ? [] : [producer.supersede])));
  for (const group of groups) {
    const ranks = groupRanks(definition, group);
    const members = judged.filter((row) => ranks.has(String(row[cols.kind])) && out.get(row)?.skip === undefined);
    if (members.length === 0) continue;
    // Every message of the group for these rows, the sent ones too.
    const links = [...new Set((definition.producers ?? []).filter((producer) => producer.supersede === group).map((producer) => producer.link))];
    const siblings: Row[] = [];
    for (const link of links) {
      const ids = [...new Set(members.map((row) => row[link]).filter((id) => id !== null && id !== undefined))];
      if (ids.length === 0) continue;
      siblings.push(
        ...((await db
          .selectFrom(outbox.id as never)
          .selectAll()
          .where(cols.kind as never, 'in', [...ranks.keys()] as never)
          .where(link as never, 'in', ids as never)
          .execute()) as Row[]),
      );
    }
    for (const row of members) {
      const producer = producerOf(definition, row[cols.kind]);
      if (producer === undefined) continue;
      const rank = ranks.get(String(row[cols.kind])) ?? 0;
      const overtaken = siblings.some(
        (sibling) =>
          !sameValue(sibling[key], row[key]) &&
          sameValue(sibling[producer.link], row[producer.link]) &&
          (ranks.get(String(sibling[cols.kind])) ?? -1) > rank &&
          verdictOf(sibling)?.skip === undefined &&
          cameDue(sibling[cols.status], dueOf(sibling), now),
      );
      if (overtaken) out.set(row, { skip: 'overtaken' });
    }
  }
  return out;
}

/** The job of `askAgain`: internal. It comes again while the outbox is held. */
export function registerOutboxAgainHandler(registry: JobRegistry, producers: Pick<OutboxProducers, 'queueAgain'>): void {
  registry.registerJobHandler(OUTBOX_AGAIN_JOB_KIND, outboxAgainSchema, async (payload) => ({ queued: await producers.queueAgain(payload) }), { internal: true });
}
