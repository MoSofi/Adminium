// SPDX-License-Identifier: MIT
/**
 * An app's sample data: added in one go, remembered row by row, and taken out
 * again without touching anything the operator made or changed.
 *
 * ── THE LEDGER ─────────────────────────────────────────────────────────────
 * `<prefix>sample_data` in the operator's own database, one row per sample
 * record: its order, its table, its key (canonical JSON, as TEXT — a json
 * column reorders keys on Postgres and MySQL), its label, and hashes of the row
 * as it was read back. It is made on the first add, recorded with role
 * `sample-ledger`, excluded from CRUD and endpoints by an override, and left
 * out of page generation. Files the sample added are ledger rows too
 * (`table_ref = '@file'`), and so are the rows a removal kept
 * (`'@kept:<ref>'`): a `table_ref` starting with `@` is bookkeeping, never a
 * sample row — the outbox's exact match on the ref already passes it by.
 *
 * ── ADD ────────────────────────────────────────────────────────────────────
 * The bundle is checked first; its images go to the Files library (and to the
 * bin if anything later fails); then every row is written in ONE transaction,
 * parents first, through the same column rules a person's write goes through
 * but with no hooks and no automations — a demo booking must not send email.
 * A failure anywhere rolls the whole add back. Two rows may name each other (a
 * member and their mandate): the first is written with that link empty, and
 * takes it, held to the same checks, as soon as the second is in.
 *
 * A row the last removal kept is not written twice: a bundle row with the
 * same identity (its `@label`, or the key it names itself) takes the kept row
 * back instead — its entry returns to the ledger and the other sample rows
 * point at it. Only while it reads exactly as the sample wrote it, over every
 * column the ledger hashed: a row the operator changed since, or a key the
 * database handed to another row, is theirs, and the sample writes its own
 * copy beside it. The row itself is never written to (bar the totals a table
 * keeps, settled as for every sample row). Kept entries nothing took back
 * leave the ledger when the add is done.
 *
 * ── REMOVE ─────────────────────────────────────────────────────────────────
 * A preview first: how many per table; which sample rows the operator's own
 * records still point at (kept, with the rows they point at in turn and the
 * rows their lock ties to them — a document's lines stay with it); which
 * the operator changed since (kept when they ask; what Adminium itself did as
 * time passed is no change of theirs, `sample-ledger.ts`). Then, in ONE
 * transaction, the rest are deleted, whatever state they are in, each before
 * the rows it names (of two that name each other, one lets go of the other
 * first), then their ledger entries: a row
 * that stays is the operator's from then on — their records use it, or they
 * changed it — so the app reads "not loaded". Its entry stays as `@kept:`, the
 * one thing that lets the next add take it back rather than copy it. A
 * reference the scan missed makes the database refuse, and nothing is removed.
 */
import { addOnTablesFor } from './add-on-tables.js';
import { keptSampleFile, SampleFileRefused } from './sample-files.js';
import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';

import { sql, type Kysely } from 'kysely';
import { z } from 'zod';
import {
  byClockSchema,
  byStaySchema,
  codeSchemaOf,
  isoDurationMs,
  prefixFor,
  ROW_DIRECTIVES,
  SAMPLE_JSON_DEPTH,
  sampleBundleIssues,
  sampleBundleSchema,
  sampleDirective,
  sampleFileKindOf,
  sampleSectionIssues,
  seedLabelsOf,
  seedRowIdentity,
  shareCodeColumns,
  type Manifest,
  type RequiredTable,
  type SampleBundle,
} from '@adminium/manifest';
import {
  appTablesRepo,
  auditRepo,
  automationsRepo,
  connectionTenantConfig,
  documentSequencesRepo,
  documentsRepo,
  originalDuesRepo,
  filesRepo,
  isId,
  jobsRepo,
  newId,
  readJson,
  realTableOf,
  type Job,
  overridesRepo,
  rolesRepo,
  settingsRepo,
  snapshotsRepo,
  teamsRepo,
  usersRepo,
  type MetaDb,
  readAppModules,
} from '@adminium/meta';

import { createAppFiles, type AppFiles } from './app-files.js';
import { roleSlugFor } from './manifest-roles.js';
import { tableOfReal } from '../installs/table-id.js';
import { typedWhileRehearsing, type ListedRow, type RehearsedRows } from './sample-by-hand.js';
import { enterOwnLines } from '../desk/own-hand.js';
import { asDb, canonicalJson, entryKey, hashRow, isReceipts, keyIdOf, LEDGER_DATES_AS_DAYS, normaliseValue, REF_WIDTH, rehashSampleRow, safeJson, writingWithin, type LedgerRow } from './sample-ledger.js';
import type { AppStore } from './store.js';
import { savesAs } from '../connections/before-commit.js';
import { applyOverrides, type EffectiveModel } from '../connections/effective-schema.js';
import { runIntrospection } from '../connections/introspect.js';
import type { ConnectionManager, DataHandle, SourceDatabase } from '../connections/manager.js';
import { revisionColumn } from '../crud/booking-revision.js';
import { SnapshotView, type ResolvedTable } from '../crud/identifiers.js';
import { settingsRow } from '../crud/settings-row.js';
import { tableRulesFor } from '../crud/column-rules.js';
import { literalDefault } from '../crud/left-out.js';
import { postingScope } from '../crud/ledger-points.js';
import { bindWriteValue } from '../crud/write-values.js';
import { isWriteConflict } from '../crud/db-errors.js';
import { RecordLocked } from '../crud/states.js';
import { countersPastTheTable, isUniqueViolation, ruleDecidedColumns } from '../crud/decided-columns.js';
import { RECEIPT_LINK } from '../crud/ledger-write.js';
import { labelColumnFor } from '../crud/labels.js';
import { renderNow } from '../crud/instants.js';
import { isMintedKey } from '../add-ons/install-ddl.js';
import { createWriteService, deleteRows, insertRow, updateRows, type RecordWriteService, type WriteContext, type WriteTarget } from '../crud/write-service.js';
import { ledgersOf } from '../ledgers/rules.js';
import { fetchByPk, pkLabel } from '../crud/records.js';
import { dropSampleQuizKeys, keepSampleQuizKeys } from '../quizzes/sample-keys.js';
import { writeStores } from '../crud/write-stores.js';
import { AppError, ConflictError, NotFoundError, ValidationFailedError } from '../errors.js';
import { createFileColumnJudge, storedBytes } from '../files/column-judge.js';
import type { FileStore } from '../files/store.js';
import type { JobHandlerContext, JobRegistry } from '../jobs/registry.js';
import type { Row } from '../crud/mask.js';
import { Reads } from '../crud/capacity/count.js';
import { slotDays } from '../crud/capacity/placement.js';
import { slotKey as countKey } from '../crud/capacity/count.js';
import { tallyFor } from '../crud/capacity/judge.js';
import { rulesFor } from '../crud/capacity/rules.js';
import { madeKeys, setAsideForNew } from '../ledgers/old-receipts.js';
import { storedTableRef, tableRefIndex } from './table-ref.js';

export interface SampleDataDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  store: AppStore;
  /** Where each app's own files are read from: the store, or a project folder. The store alone when absent. */
  appFiles?: AppFiles | undefined;
  /** Where an ADD-ON's own files are read from: its package, verified against what was staged. Absent: an add-on has no sample here. */
  addOnFiles?: { readVerifiedFile(key: string, version: string, relativePath: string): Promise<{ bytes: Buffer; sha256: string }> } | undefined;
  files: FileStore;
  /** Tell open dashboards their data moved; absent in a bare composition. */
  publish?: ((connectionId: string) => Promise<void>) | undefined;
  /**
   * How a table is named where a row names one by text (a receipt's source):
   * `<maker>:<short name>`, or its id. With it, a sample row that a ledger's
   * receipt names is kept like one a real row points at; without it, receipts
   * are not looked at.
   */
  storedRefs?: ((connectionId: string) => Promise<(tableId: string) => string>) | undefined;
  /**
   * The write service every save goes through, ledgers and all: what makes
   * the moves an app's file asks of an add-on's rows (`moves`), so the
   * add-on's ledger writes what follows a move itself. Absent: a file that
   * asks for moves is refused before any of it is written.
   */
  writes?: (() => RecordWriteService) | undefined;
  /**
   * Told the rows a removal took away, once it is done (the payments: their
   * pay links end, their open checkouts close). The caller does that work off
   * the request and logs its own failures; it never undoes the removal.
   */
  onRowsRemoved?: ((connectionId: string, rows: readonly { table: ResolvedTable; pk: Row }[]) => Promise<void>) | undefined;
  /**
   * Told the rows an add wrote, once they are in (plan 92 LA28: an app's sample member rows are recorded as Adminium's
   * own test memberships). A failure here is logged, never undoing the add.
   */
  onRowsAdded?: ((connectionId: string, manifest: SampleApp['manifest'], rows: readonly { table: ResolvedTable; key: Row }[]) => Promise<void>) | undefined;
  /** For tests: how long a removal waits for Adminium's own writes to hold still, asked for by a person and as a job. */
  removalWaits?: { request?: number | undefined; job?: number | undefined } | undefined;
  /** The server's log, for what an add lets pass but someone should hear of (a `@rule` naming no rule here). */
  warn?: ((fields: Record<string, unknown>, message: string) => void) | undefined;
}

/** How long a removal somebody waits for goes on looking while the list moves under it, and one that runs as a job. */
const REQUEST_WAIT_MS = 30_000;
const JOB_WAIT_MS = 300_000;
/** What the dialog that comes before it waits, at most: then it says that what would be kept cannot be told yet. */
const PREVIEW_WAIT_MS = 8_000;
/** A row a job has written is entered in the list a moment later: how long a removal gives it. */
const LIST_SETTLES_MS = 250;
/** …and for how long at most, when Adminium is seen writing on the same database all the while. */
const LIST_SETTLES_AT_MOST_MS = 5_000;

/** What a removal is told. */
export interface RemoveOptions {
  keepChanged: boolean;
  userId: string | null;
  userLabel: string;
  /** How long it may go on looking while Adminium is still writing. */
  waitMs?: number | undefined;
  /** By list, the entries an earlier go of the same removal kept: what has become part of those rows since stays with them. */
  held?: Readonly<Record<string, readonly number[]>> | undefined;
}

/** A sample row a removal left, and why: records of the owner's use it, a person changed it (no column named: typed while payments were tried out), or it goes with one of those. */
export interface StayedRow {
  ref: string;
  label: string | null;
  title: string | null;
  why: 'used' | 'changed' | 'linked';
  usedBy?: number | undefined;
  columns?: string[] | undefined;
}

export interface RemoveResult {
  removed: number;
  kept: number;
  /** Of the kept rows, the first {@link STAYED_NAMED}: those with a reason of their own before those kept with them. */
  stayed: StayedRow[];
  byTable: Record<string, number>;
  /** Adminium was still writing rows of this sample when the time was up: what is left is still on the list, to be taken by another go. */
  later: boolean;
  held: Record<string, number[]>;
}

/** How many of a rehearsal's rows a preview names. */
const TRIED_NAMED = 100;
/** How many of the rows it left a removal names. */
const STAYED_NAMED = 100;

/** A link of a row an add wrote that names a row further down the file. */
interface WaitingLink {
  column: string;
  /** Shared by every waiting link of the row: `good` as it was judged, `stored` as it stands, `given` the columns the file gives it. */
  row: { good: Row; stored: Row; key: Row; given: ReadonlySet<string> };
  ref: string;
  target: WriteTarget;
  /** Its entry in the list. */
  seq: number;
}

/** One look of a removal at a list and at every row on it. */
interface RemovalLook {
  all: LedgerRow[];
  names: Readonly<Record<string, string>>;
  /** Entries whose table is gone, which another app's list has too, and the rest: what this removal is about. */
  ghosts: number[];
  shared: ReadonlySet<number>;
  rows: LedgerRow[];
  analysis: Awaited<ReturnType<typeof analyse>>;
  /** The list as it was read (`listPrint`). */
  print: string;
  /** The list never held still for as long as it took to look. */
  moving: boolean;
}

/** What one go of a removal did: the entries it kept, and the rows it deleted, for whoever must hear of it. */
interface RemovedRows {
  byTable: Record<string, number>;
  kept: number[];
  gone: { table: ResolvedTable; pk: Row }[];
  goneForms: { addOn: string; table: ResolvedTable; pk: Row }[];
}

/** The list moved between a removal's look and its own transaction: nothing was removed, and it looks again. */
class ListMovedError extends Error {}

/** A list as one text: an entry more, one less, or one recorded again makes another. */
function listPrint(rows: readonly LedgerRow[]): string {
  return rows.map((row) => `${String(row.seq)}\u0000${row.table_ref}\u0000${row.pk}\u0000${row.col_hashes}`).join('\u0001');
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** What an add is told. */
export interface AddOptions {
  locale: string;
  userId: string | null;
  userLabel: string;
  progress?: (pct: number, message: string) => void;
  now?: number;
}

/** One run of the row loop: an owner's own bundle, or the rows an app ships for one add-on. */
interface AddPass {
  bundle: SampleBundle;
  /** The add-on a section's rows are for; absent for an owner's own bundle. */
  section?: string | undefined;
  /** Which ledger refs are this pass's to forget when a kept row was not taken back. */
  owns: (ref: string) => boolean;
  /** Labels of rows already in (the app's own, the add-on's sample): a section row may point at one. */
  labels?: ReadonlyMap<string, unknown> | undefined;
  /** Labels a section row points at that are not in: such a row is left out, with every row that names it. */
  leftOut?: ReadonlySet<string> | undefined;
  /** The keys Adminium makes, by the bundle's table ref (`mintedKeysOf`); absent: the owner's own declared tables. */
  minted?: ReadonlyMap<string, string> | undefined;
}

/**
 * The tables whose key Adminium makes (`isMintedKey`: an `id` or a `uuid`
 * key), each with that key's column, by the ref a bundle names the table by
 * (`prefix` + its ref: an app's rows for an add-on name `<addOn>:<ref>`).
 */
export function mintedKeysOf(tables: readonly RequiredTable[], prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const table of tables) {
    const keys = table.columns.filter((column) => column.role === 'pk');
    if (keys.length === 1 && isMintedKey(keys[0]!)) out.set(`${prefix}${table.ref}`, keys[0]!.ref);
  }
  return out;
}

/** The kinds of column a made key can be read back as: text on every engine, or Postgres's own uuid. */
const MINTED_KEY_TYPES: ReadonlySet<string> = new Set(['text', 'varchar', 'uuid']);

/** The installed app a sample-data call is about. */
/** The people and teams one add made (or took back): who each key is, and what is new and so the ledger's to list. */
interface SampleStaff {
  ids: Map<string, string>;
  people: { id: string; label: string }[];
  teams: { id: string; label: string }[];
}
const NO_STAFF: SampleStaff = { ids: new Map(), people: [], teams: [] };

export interface SampleApp {
  key: string;
  version: string;
  manifestId: string;
  connectionId: string | null;
  manifest: Manifest;
}

/** A file the sample added to the library: `pk` holds its id, and — for a file of an app's rows for an add-on — that add-on's key (`section`). */
const FILE_REF = '@file';

/** The add-on whose section added a file entry; null for a file of the owner's own sample. */
function fileSectionOf(row: LedgerRow): string | null {
  try {
    const section = (JSON.parse(row.pk) as { section?: unknown }).section;
    return typeof section === 'string' ? section : null;
  } catch {
    return null;
  }
}
/** A staff member the sample made (`sampleData.people`): `pk` holds the user's id, `label` the person's key. */
const PERSON_REF = '@person';
/** A team the sample made (`sampleData.teams`): `pk` holds the team's id, `label` the name the manifest gives it. */
const TEAM_REF = '@team';
/** A row a removal kept, as its ledger entry remembers it: `@kept:<ref>`. */
const KEPT_PREFIX = '@kept:';
/** Columns a sample filled in a row that was already there (`@fillEmpty`): the entry holds what it wrote, by column. */
const FILLED_PREFIX = '@filled:';

// ── pure helpers ──────────────────────────────────────────────────────────

/** The UTC instant of a wall-clock time in `timeZone`. */
export function zonedWallTime(date: { y: number; m: number; d: number }, time: string, timeZone: string): Date {
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const guess = Date.UTC(date.y, date.m - 1, date.d, hh, mm);
  const offset = zoneOffsetMs(timeZone, guess);
  let utc = guess - offset;
  // Across a clock change the first guess can land an hour out; one more pass settles it.
  const again = zoneOffsetMs(timeZone, utc);
  if (again !== offset) utc = guess - again;
  return new Date(utc);
}

/**
 * The first time at or after `instant` that falls on a `grid`-minute step of
 * the venue's own clock, counted from its midnight: 12:07 on a 15-minute grid
 * is 12:15, and 12:15 stays 12:15.
 */
export function onVenueGrid(instant: number, grid: number, timeZone: string): Date {
  const local = instant + zoneOffsetMs(timeZone, instant);
  const midnight = Math.floor(local / 86_400_000) * 86_400_000;
  const step = grid * 60_000;
  // Never past the next midnight, which starts the next day's grid.
  const rounded = new Date(midnight + Math.min(Math.ceil((local - midnight) / step) * step, 86_400_000));
  const time = `${pad2(rounded.getUTCHours())}:${pad2(rounded.getUTCMinutes())}`;
  return zonedWallTime({ y: rounded.getUTCFullYear(), m: rounded.getUTCMonth() + 1, d: rounded.getUTCDate() }, time, timeZone);
}

/** How far `timeZone` is ahead of UTC at `instant`, in ms. */
function zoneOffsetMs(timeZone: string, instant: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((local - instant) / 60_000) * 60_000;
}

/** Today's date in `timeZone`, moved by `days`. */
function zonedDay(now: number, timeZone: string, days: number): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(
    new Date(now),
  );
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const shifted = new Date(Date.UTC(get('year'), get('month') - 1, get('day') + days));
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth() + 1, d: shifted.getUTCDate() };
}

/** The text for the adding person's language: theirs, their language, US English, any. */
export function pickText(texts: Readonly<Record<string, string>>, locale: string): string {
  const tag = locale.replace('_', '-');
  if (texts[tag] !== undefined) return texts[tag]!;
  const language = tag.split('-')[0];
  const near = Object.entries(texts).find(([key]) => key.split('-')[0] === language);
  if (near !== undefined) return near[1];
  return texts['en-US'] ?? Object.values(texts)[0] ?? '';
}

export interface ResolveContext {
  now: number;
  timeZone: string;
  locale: string;
  /** Label → the row's key value. */
  labels: ReadonlyMap<string, unknown>;
  /** Asset label → Files library id. */
  assets: ReadonlyMap<string, string>;
  /** How one of the owner's tables is named inside a row (`{"@table": "<ref>"}`); absent, such a value is refused. */
  tableRef?: ((ref: string) => string | null) | undefined;
  /** The weekday the bundle's `@week` days count from. */
  weekAnchor?: string | undefined;
  /** Sample person's key → the staff member made for it (`{"@person": "<key>"}`). */
  people?: ReadonlyMap<string, string> | undefined;
  /** The rules the file's owner ships, as installed here: rule key → its id (`{"@rule": "<key>"}`). */
  rules?: ReadonlyMap<string, string> | undefined;
  /** Told of a `@rule` with no such rule here, written as null (the sample goes in all the same). */
  noRule?: ((key: string) => void) | undefined;
  /**
   * The open times of a table's slot limits the sample's rows take, placed
   * before the rows are resolved, in row order, per table and earliest instant
   * asked (`slotKey`): each row takes the next one.
   */
  slotTimes?: ReadonlyMap<string, (Date | null)[]> | undefined;
  /** Asked of a link whose row is not in: whether it waits for it (a row further down the file). It is then left out of the row. */
  waits?: ((column: string, label: string) => boolean) | undefined;
}

/** What `ResolveContext.slotTimes` is keyed by: the table and the earliest instant asked. */
export const slotKey = (table: string, earliest: number) => `${table}\u0000${String(earliest)}`;

const WEEKDAY_INDEX: Readonly<Record<string, number>> = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };

/**
 * The day with the bundle's anchor weekday nearest today in `timeZone` (at
 * most three days either side), moved by `days`: a sample's dates keep the
 * weekdays they were written for.
 */
export function zonedWeekDay(now: number, timeZone: string, anchor: string, days: number): { y: number; m: number; d: number } {
  const today = zonedDay(now, timeZone, 0);
  const at = new Date(Date.UTC(today.y, today.m - 1, today.d));
  const weekday = (at.getUTCDay() + 6) % 7;
  let shift = (WEEKDAY_INDEX[anchor] ?? weekday) - weekday;
  if (shift > 3) shift -= 7;
  if (shift < -3) shift += 7;
  at.setUTCDate(at.getUTCDate() + shift + days);
  return { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
}

/**
 * The day `n` working days (Monday to Friday) from today in `timeZone`; day 0
 * on a weekend is the Monday after, so a sample's "today" is a working day.
 */
function zonedWorkday(now: number, timeZone: string, n: number): { y: number; m: number; d: number } {
  const today = zonedDay(now, timeZone, 0);
  const at = new Date(Date.UTC(today.y, today.m - 1, today.d));
  const weekend = (date: Date) => date.getUTCDay() === 0 || date.getUTCDay() === 6;
  while (weekend(at)) at.setUTCDate(at.getUTCDate() + 1);
  for (let left = Math.abs(n); left > 0; ) {
    at.setUTCDate(at.getUTCDate() + Math.sign(n));
    if (!weekend(at)) left -= 1;
  }
  return { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
}

/**
 * Day `dom` of the month `months` from this one in `timeZone`: the month's
 * last day when it has fewer, and today when that day has not come yet.
 */
export function zonedMonthDay(now: number, timeZone: string, months: number, dom: number): { y: number; m: number; d: number; today: boolean } {
  const today = zonedDay(now, timeZone, 0);
  const first = new Date(Date.UTC(today.y, today.m - 1 + months, 1));
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth() + 1;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const day = { y, m, d: Math.min(dom, last) };
  const later = day.y * 10_000 + day.m * 100 + day.d >= today.y * 10_000 + today.m * 100 + today.d;
  return later ? { ...today, today: true } : { ...day, today: false };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Half an hour either side of the adding moment is "around" it. */
const AROUND_MS = 30 * 60_000;

/**
 * One sample row, with every directive replaced by its value — or null when
 * its `@byClock` set says to leave it out.
 */
export function resolveSampleRow(row: Readonly<Record<string, unknown>>, ctx: ResolveContext): Row | null {
  const chosen = chooseSampleRow(row, ctx);
  return chosen === null ? null : resolveValues(chosen, ctx);
}

/**
 * A row's columns with its `@byClock` / `@byStay` branch for the adding
 * moment in, still unresolved; null when that branch leaves the row out.
 */
export function chooseSampleRow(row: Readonly<Record<string, unknown>>, ctx: ResolveContext): Readonly<Record<string, unknown>> | null {
  const clock = row['@byClock'] === undefined ? null : byClockSchema.parse(row['@byClock']);
  const stay = row['@byStay'] === undefined ? null : byStaySchema.parse(row['@byStay']);
  let values: Readonly<Record<string, unknown>> = row;
  if (stay !== null) {
    // The row's arrival and departure, against the adding moment: before its stay, during it, or after it.
    const edge = (end: 'from' | 'to'): number => {
      const when = resolveValues({ at: typeof stay[end] === 'string' ? row[stay[end]] : stay[end] }, ctx)['at'];
      if (when instanceof Date) return when.getTime();
      const day = typeof when === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(when.trim()) : null;
      if (day === null) return Number.NaN;
      return zonedWallTime({ y: Number(day[1]), m: Number(day[2]), d: Number(day[3]) }, stay.times?.[end] ?? '00:00', ctx.timeZone).getTime();
    };
    const from = edge('from');
    const to = edge('to');
    const branch = Number.isNaN(from) || Number.isNaN(to) ? undefined : ctx.now < from ? stay.before : ctx.now < to ? stay.during : stay.after;
    if (branch?.['@skip'] === true) return null;
    const { ['@skip']: _skip, ...columns } = branch ?? {};
    values = { ...row, ...columns };
  } else if (clock !== null) {
    // The row's own time, against the adding moment.
    const when = resolveValues({ at: typeof clock.at === 'string' ? row[clock.at] : clock.at }, ctx)['at'];
    const instant = when instanceof Date ? when.getTime() : Number.NaN;
    const branch = Number.isNaN(instant)
      ? undefined
      : instant < ctx.now - AROUND_MS
        ? clock.before
        : instant <= ctx.now + AROUND_MS
          ? clock.around
          : clock.after;
    if (branch?.['@skip'] === true) return null;
    const { ['@skip']: _skip, ...columns } = branch ?? {};
    values = { ...row, ...columns };
  }
  return values;
}

/**
 * A row left out still takes its place in the slot-time queues its `@in`
 * times would have used, so the rows after it get the times meant for them.
 */
export function releaseSlots(values: Readonly<Record<string, unknown>>, ctx: ResolveContext): void {
  for (const [column, value] of Object.entries(values)) {
    if (ROW_DIRECTIVES.has(column)) continue;
    const found = sampleDirective(value);
    if (found?.kind === 'in' && found.slot !== null) ctx.slotTimes?.get(slotKey(found.slot, ctx.now + isoDurationMs(found.duration)))?.shift();
  }
}

function resolveValues(row: Readonly<Record<string, unknown>>, ctx: ResolveContext): Row {
  const out: Row = {};
  for (const [column, value] of Object.entries(row)) {
    if (ROW_DIRECTIVES.has(column)) continue;
    const found = sampleDirective(value);
    if (found === null) {
      // A json value may name a sample person (a saved filter's rep), a row (a funnel's step), words in the adding
      // person's language (a page's blocks) or a rule anywhere inside it.
      out[column] = typeof value === 'object' && value !== null ? withinJson(value, ctx, 0) : value;
      continue;
    }
    switch (found.kind) {
      case 'person':
        out[column] = personOf(found.key, ctx);
        break;
      case 'ref': {
        if (!ctx.labels.has(found.label) && ctx.waits?.(column, found.label) === true) break;
        if (!ctx.labels.has(found.label)) throw new ValidationFailedError(`The sample row "${found.label}" was not written.`);
        out[column] = ctx.labels.get(found.label);
        break;
      }
      // An instant: spelled for its column and engine by the caller.
      case 'ago':
        out[column] = new Date(ctx.now - isoDurationMs(found.duration));
        break;
      case 'in': {
        const at = ctx.now + isoDurationMs(found.duration);
        // On a slot limit: its first open time from then on (found beforehand); a limit with none in reach keeps the plain time.
        const slot = found.slot === null ? undefined : ctx.slotTimes?.get(slotKey(found.slot, at))?.shift();
        out[column] = slot instanceof Date ? slot : found.grid === null ? new Date(at) : onVenueGrid(at, found.grid, ctx.timeZone);
        break;
      }
      case 'wall': {
        const day = dayOf(found, ctx);
        out[column] = zonedWallTime(day, found.time, ctx.timeZone);
        break;
      }
      // A date is the venue's day, spelled as the day — never the server's.
      case 'date': {
        const day = dayOf(found, ctx);
        out[column] = `${String(day.y).padStart(4, '0')}-${pad2(day.m)}-${pad2(day.d)}`;
        break;
      }
      // History in calendar months: never later than the adding moment.
      case 'month': {
        const day = zonedMonthDay(ctx.now, ctx.timeZone, found.months, found.dom);
        if (found.time === null) {
          out[column] = `${String(day.y).padStart(4, '0')}-${pad2(day.m)}-${pad2(day.d)}`;
        } else {
          const at = zonedWallTime(day, found.time, ctx.timeZone);
          out[column] = day.today && at.getTime() > ctx.now ? new Date(ctx.now) : at;
        }
        break;
      }
      case 't':
        out[column] = pickText(found.texts, ctx.locale);
        break;
      case 'rule':
        out[column] = ruleOf(found.key, ctx);
        break;
      case 'asset': {
        const id = ctx.assets.get(found.label);
        if (id === undefined) throw new ValidationFailedError(`The sample asset "${found.label}" was not added.`);
        out[column] = id;
        break;
      }
      // A table of the owner's, as rows name one: by who made it and its short name, never by its real name.
      case 'table': {
        const stored = ctx.tableRef?.(found.ref) ?? null;
        if (stored === null) throw new ValidationFailedError(`The sample names the table "${found.ref}", which is not one of its own here.`);
        out[column] = stored;
        break;
      }
    }
  }
  return out;
}

/**
 * The id of the rule the owner ships under this key, as installed here: a
 * rule's id is made at install, so a file names it by its key. A key with no
 * such rule here (never shipped, or the owner removed it) is null, and the
 * caller is told: a missing rule never stops the sample.
 */
function ruleOf(key: string, ctx: ResolveContext): string | null {
  const id = ctx.rules?.get(key);
  if (id !== undefined) return id;
  ctx.noRule?.(key);
  return null;
}

/** The staff member a sample person's key stands for. */
function personOf(key: string, ctx: ResolveContext): string {
  const id = ctx.people?.get(key);
  if (id === undefined) throw new ValidationFailedError(`The sample person "${key}" was not added.`);
  return id;
}

/**
 * The key of an earlier row, as a json value names it: as text, for a json
 * document names a row by a text key (a page's link, a funnel's step), and
 * Postgres and MySQL hand some keys back as numbers and some as text.
 */
function keyTextOf(label: string, ctx: ResolveContext): string {
  if (!ctx.labels.has(label)) throw new ValidationFailedError(`The sample row "${label}" was not written.`);
  const key = ctx.labels.get(label);
  if (typeof key === 'string' || typeof key === 'number' || typeof key === 'bigint') return String(key);
  throw new ValidationFailedError(`The sample row "${label}" has a key of several columns, so a json value cannot name it.`);
}

/**
 * A json value with every `{"@person": "<key>"}` inside it replaced by that
 * person's id, every `{"@ref": "<label>"}` by that row's key as text, every
 * `{"@t": {…}}` by its words in the adding person's language and every
 * `{"@rule": "<key>"}` by that rule's id (or null), down to
 * {@link SAMPLE_JSON_DEPTH} levels (the bundle's check refuses one deeper;
 * past them, the value stays as written). Any other directive inside json is
 * left as it is.
 */
function withinJson(value: unknown, ctx: ResolveContext, depth: number): unknown {
  const found = sampleDirective(value);
  if (found?.kind === 'person') return personOf(found.key, ctx);
  if (found?.kind === 'ref') return keyTextOf(found.label, ctx);
  if (found?.kind === 't') return pickText(found.texts, ctx.locale);
  if (found?.kind === 'rule') return ruleOf(found.key, ctx);
  if (found !== null || depth >= SAMPLE_JSON_DEPTH) return value;
  if (Array.isArray(value)) return value.map((item) => withinJson(item, ctx, depth + 1));
  if (typeof value === 'object' && value !== null) return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, withinJson(item, ctx, depth + 1)]));
  return value;
}

/** The venue day a `@day` names: from today, in working days, or from the bundle's week anchor. */
function dayOf(found: { day: number; workdays: boolean; week: boolean }, ctx: ResolveContext): { y: number; m: number; d: number } {
  if (found.week && ctx.weekAnchor !== undefined) return zonedWeekDay(ctx.now, ctx.timeZone, ctx.weekAnchor, found.day);
  return found.workdays ? zonedWorkday(ctx.now, ctx.timeZone, found.day) : zonedDay(ctx.now, ctx.timeZone, found.day);
}

/** Every `@in` on a slot limit in a bundle (a column's, or one a row directive sets), in row order: its table, duration and row. */
export function slotAsks(bundle: SampleBundle): { table: string; duration: string; row: Readonly<Record<string, unknown>> }[] {
  const out: { table: string; duration: string; row: Readonly<Record<string, unknown>> }[] = [];
  let row: Readonly<Record<string, unknown>> = {};
  const look = (value: unknown, depth: number) => {
    const found = sampleDirective(value);
    if (found?.kind === 'in' && found.slot !== null) out.push({ table: found.slot, duration: found.duration, row });
    else if (found === null && depth < 2 && typeof value === 'object' && value !== null && !Array.isArray(value)) {
      for (const inner of Object.values(value as Record<string, unknown>)) look(inner, depth + 1);
    }
  };
  for (const table of bundle.tables) {
    for (const one of table.rows) {
      row = one;
      for (const [key, value] of Object.entries(one)) look(value, key === '@byClock' || key === '@byStay' ? 0 : 1);
    }
  }
  return out;
}

/** Places a sample's rows on a table's slot limit, each on the first open time with room for it. */
export interface SlotPlacer {
  /** The first open time at or after `earliest` with room for `row` beside the rows already there and those placed before it; null for none. */
  place(earliest: number, row: Readonly<Record<string, unknown>>): Promise<Date | null>;
}

/**
 * A placer over a table's slot limit, or null when it keeps none. A time is
 * open on the limit's grid on each day it opens (its hours, or its opening and
 * closing), never on a closed day nor a paused time — today, or the next day
 * it opens, up to two weeks on — and has room while what its counted rows
 * take, with the sample's rows placed on it so far, leaves room for the row:
 * a sample never fills a time past its limit, so a guest never finds it full
 * by the sample's doing alone.
 */
export async function slotPlacer(
  target: { connectionId: string; view: SnapshotView; table: ResolvedTable; db: Kysely<SourceDatabase>; dialect: DataHandle['dialect'] },
  timeZone: string,
  now: number,
): Promise<SlotPlacer | null> {
  const rule = rulesFor(target.view, target.table).find((candidate) => candidate.kind === 'slot');
  if (rule === undefined || rule.kind !== 'slot') return null;
  const reads = new Reads(target.db);
  const size = await reads.number(rule.rule.perSlot);
  const placed = new Map<number, number>();
  const stored = new Map<number, number>();
  const judged = { ...target, timezone: timeZone } as unknown as WriteTarget;
  return {
    async place(earliest, row) {
      const raw = 'value' in rule.amount ? rule.amount.value : Number(row[rule.amount.column] ?? 1);
      const amount = Number.isFinite(raw) && raw > 0 ? raw : 1;
      const first = zonedDay(earliest, timeZone, -1);
      const days = Array.from({ length: 16 }, (_, i) => new Date(Date.UTC(first.y, first.m - 1, first.d + i)).toISOString().slice(0, 10));
      const grid = await slotDays(rule, reads, timeZone, days);
      const open = grid.flatMap((day) => (day.closed ? [] : day.slots.filter((slot) => slot.instant.getTime() >= earliest && !day.paused.has(slot.instant.getTime())).map((slot) => ({ day: day.day, slot }))));
      // What the rows already there take of each time, counted once.
      const unread = open.filter(({ slot }) => !stored.has(slot.instant.getTime()));
      if (size !== null && unread.length > 0) {
        const states = await tallyFor(target.db, judged, rule, unread.map(({ day, slot }) => ({ part: 's', key: countKey(slot.instant, null), at: day })), new Date(now), [], 'staff', reads);
        const byKey = new Map(states.map((state) => [state.key, state.taken]));
        for (const { slot } of unread) stored.set(slot.instant.getTime(), byKey.get(slot.instant.toISOString()) ?? 0);
      }
      for (const { slot } of open) {
        const at = slot.instant.getTime();
        const taken = (stored.get(at) ?? 0) + (placed.get(at) ?? 0);
        if (size !== null && taken + amount > size) continue;
        placed.set(at, (placed.get(at) ?? 0) + amount);
        return slot.instant;
      }
      return null;
    },
  };
}

/**
 * A resolved instant, spelled the way the ordinary write path spells "now"
 * for that column and engine — a zoned instant, a naive local timestamp, a
 * date — so a sample row stores exactly what a person's would.
 */
function spellInstants(values: Row, table: ResolvedTable): Row {
  const out: Row = {};
  for (const [column, value] of Object.entries(values)) {
    if (!(value instanceof Date)) {
      out[column] = value;
      continue;
    }
    const shape = table.table.columns.find((candidate) => candidate.name === column);
    // A venue-local column reads a zone-less time as the VENUE's wall clock;
    // the server's would be off by the difference. The instant goes as it is.
    if (shape?.venueLocal === true) {
      out[column] = value.toISOString();
      continue;
    }
    out[column] = (shape === undefined ? null : renderNow(shape, value)) ?? value.toISOString();
  }
  return out;
}

/** Column types that hold text. */
const TEXT_TYPES = new Set(['text', 'varchar']);

/**
 * A number into a TEXT column goes in as the text a save writes there ("12"):
 * a row's key named there (a receipt's source row), and any whole number the
 * file itself gives (a leave row's `employee_id: 50`). Left a number, an
 * engine spells it its own way (SQLite: "12.0"), and the row would name no
 * row: nothing posted for it could be found again or given back, and a read
 * by that key would find nobody.
 */
function keysAsText(values: Row, given: Row, table: ResolvedTable): Row {
  const out: Row = { ...values };
  for (const [column, value] of Object.entries(values)) {
    if (typeof value !== 'number' && typeof value !== 'bigint') continue;
    if (!TEXT_TYPES.has(table.columns.get(column)?.logicalType ?? '')) continue;
    if (typeof value === 'bigint' || Number.isInteger(value) || sampleDirective(given[column])?.kind === 'ref') out[column] = String(value);
  }
  return out;
}

/** Let what else waits for this thread run first: a long add on SQLite would answer nobody meanwhile. */
const giveWay = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Key types an identity sequence counts in. */
const INTEGER_TYPES = new Set(['integer', 'bigint', 'smallint']);

// ── the service ───────────────────────────────────────────────────────────

/** The bundle file the app's manifest names, if it ships one. */
export function sampleFileOf(manifest: Manifest): string | undefined {
  return 'sampleData' in manifest ? manifest.sampleData?.file : undefined;
}

/** The ledger table's name for an app: in its prefix, or its key when it has none. */
export function ledgerNameFor(manifest: Manifest): string {
  const prefix = manifest.requiredSchema?.prefixed === true ? prefixFor(manifest.key) : `${manifest.key.replace(/-/g, '_')}_`;
  return `${prefix}sample_data`;
}

/** An entry for a sample row now: not a file, not a row a removal kept. */
const isSampleRow = (row: LedgerRow): boolean => !row.table_ref.startsWith('@');

/**
 * Whether the row in the table holds what a bundle row would write: every
 * column the bundle gives, bar the key (the table decides it) and a file (each
 * add uploads its own copy). What tells the SAME sample row of another app
 * from one that only shares its label: a copy whose sample was edited to other
 * dishes or other prices writes its own.
 */
function holdsWhat(values: Row, current: Row, table: ResolvedTable): boolean {
  for (const [column, value] of Object.entries(values)) {
    if (ROW_DIRECTIVES.has(column) || table.primaryKey.includes(column)) continue;
    const logicalType = table.columns.get(column)?.logicalType;
    if (logicalType === undefined) return false;
    if (isId(value, 'file') || isId(current[column], 'file')) continue;
    if (normaliseValue(value, logicalType) !== normaliseValue(current[column], logicalType)) return false;
  }
  return true;
}

/**
 * A sample row's identity across adds: its `@label`, or else the key it names
 * itself, spelled one way whatever the engine hands back; null when it has
 * neither, and so cannot be recognised.
 */
function identityOf(ref: string, label: string | null, key: Row | null, table: ResolvedTable): string | null {
  if (label !== null) return `${ref}\u0000label\u0000${label}`;
  if (key === null || table.primaryKey.length === 0) return null;
  const normal: Record<string, string | null> = {};
  for (const column of table.primaryKey) {
    if (key[column] === undefined || key[column] === null) return null;
    const logicalType = table.columns.get(column)?.logicalType ?? 'text';
    const value = normaliseValue(key[column], logicalType);
    // Postgres hands a uuid back in lower case, whatever the bundle wrote.
    normal[column] = logicalType === 'uuid' ? (value?.toLowerCase() ?? null) : value;
  }
  return `${ref}\u0000key\u0000${canonicalJson(normal)}`;
}

/**
 * How a row of `table` is part of a row of another: a document's lines are
 * part of it (its lock ties them to it), and the rows a part's own totals add
 * up are part of that part (an order line's chosen options, which make its
 * price). `ofParts` links count only under a row that is itself a part, so a
 * customer never takes in the orders its totals count.
 */
function partLinks(view: SnapshotView, table: ResolvedTable): { parent: string; via: string; ofParts: boolean }[] {
  return [
    ...(table.table.stateParents ?? []).filter((parent) => parent.lock === true).map((parent) => ({ parent: parent.table, via: parent.via, ofParts: false })),
    ...(tableRulesFor({ view, table })?.rollupsInto ?? []).map((rollup) => ({ parent: rollup.parent, via: rollup.via, ofParts: true })),
  ];
}

/** Whether a row is a document's line: its lock ties it to a parent it names. */
function lockTied(table: ResolvedTable, row: Row): boolean {
  return (table.table.stateParents ?? []).some((parent) => parent.lock === true && row[parent.via] !== null && row[parent.via] !== undefined);
}

/**
 * Whether a row is a part of a record (`partLinks`): a document's line, or
 * what a line adds up (a rollup into a table whose rows are lines). A part
 * comes back only with its record: taken back on its own, it would name the
 * record the operator kept and leave the sample's fresh copy of it empty.
 */
function isPart(view: SnapshotView, table: ResolvedTable, row: Row): boolean {
  return partLinks(view, table).some((link) => {
    if (row[link.via] === null || row[link.via] === undefined) return false;
    if (!link.ofParts) return true;
    return (safeTable(view, link.parent)?.table.stateParents ?? []).some((parent) => parent.lock === true);
  });
}

/** Every label a bundle value points at (`{"@ref": label}`), in a column or a `@byClock` / `@byStay` branch. */
function refsIn(value: unknown): string[] {
  const found = sampleDirective(value);
  if (found !== null) return found.kind === 'ref' ? [found.label] : [];
  if (typeof value !== 'object' || value === null) return [];
  return Object.values(value).flatMap(refsIn);
}

/**
 * Whether a kept row still reads as the sample wrote it, over every column its
 * entry hashed (a column an app update added since does not count). Anything
 * else — changed, gone, or a reused key now holding another row — is not the
 * sample's to take back. Measured as the removal measured it: the
 * {@link LEDGER_DATES_AS_DAYS} mark is not a column, and an entry recorded
 * without it hashed a Postgres or MySQL date as its local midnight's UTC day.
 */
function unchangedSince(entry: LedgerRow, now: Row, table: ResolvedTable, dialect: string): boolean {
  let before: Record<string, string>;
  try {
    before = JSON.parse(entry.col_hashes) as Record<string, string>;
  } catch {
    return false;
  }
  const recordedAsDays = Object.prototype.hasOwnProperty.call(before, LEDGER_DATES_AS_DAYS);
  delete before[LEDGER_DATES_AS_DAYS];
  const recorded = Object.keys(before);
  if (recorded.length === 0) return false;
  const { colHashes } = hashRow(now, table, dialect !== 'sqlite' && !recordedAsDays);
  return recorded.every((column) => colHashes[column] === before[column]);
}

export function createSampleDataService(deps: SampleDataDeps) {
  const records = appTablesRepo(deps.meta);
  const appFiles = deps.appFiles ?? createAppFiles({ store: deps.store });
  /** Where an owner's own files are: an app's in its store or folder, an add-on's in its package. */
  const filesOf = (app: SampleApp): Pick<AppFiles, 'readVerifiedFile'> => {
    if (app.manifest.kind !== 'add-on') return appFiles;
    if (deps.addOnFiles === undefined) throw new NotFoundError(`"${app.key}" ships no sample data.`, { reason: 'NO_SAMPLE_DATA' });
    return deps.addOnFiles as Pick<AppFiles, 'readVerifiedFile'>;
  };

  async function connectionOf(app: SampleApp): Promise<string> {
    if (app.connectionId === null) {
      throw new ValidationFailedError(`"${app.key}" is installed without a database, so it has no sample data.`);
    }
    return app.connectionId;
  }

  async function ledgerRecord(app: SampleApp, connectionId: string) {
    return (await records.forInstall(connectionId, app.key)).find(
      (record) => record.role === 'sample-ledger' && record.state === 'created',
    );
  }

  async function leftOutOf(app: SampleApp): Promise<{ tables: ReadonlySet<string>; columns: Readonly<Record<string, readonly string[]>> } | null> {
    const row = await deps.meta.db.selectFrom('adminium_manifests').select('modules').where('id', '=', app.manifestId).executeTakeFirst();
    const leftOut = readAppModules(row?.modules)?.leftOut;
    return leftOut === undefined ? null : { tables: new Set(leftOut.tables), columns: leftOut.columns };
  }

  function withoutLeftOut(bundle: SampleBundle, leftOut: Awaited<ReturnType<typeof leftOutOf>>): SampleBundle {
    if (leftOut === null) return bundle;
    return {
      ...bundle,
      tables: bundle.tables
        .filter((table) => !leftOut.tables.has(table.ref))
        .map((table) => {
          const lost = leftOut.columns[table.ref];
          return lost === undefined ? table : { ...table, rows: table.rows.map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => !lost.includes(column)))) };
        }),
    };
  }

  async function loadBundle(app: SampleApp): Promise<SampleBundle> {
    const file = sampleFileOf(app.manifest);
    if (file === undefined) {
      throw new NotFoundError(`"${app.key}" ships no sample data.`, { reason: 'NO_SAMPLE_DATA' });
    }
    const { bytes } = await filesOf(app).readVerifiedFile(app.key, app.version, file);
    let parsed: unknown;
    try {
      parsed = JSON.parse(bytes.toString('utf8'));
    } catch {
      throw new ValidationFailedError(`"${file}" is not JSON.`, { reason: 'SAMPLE_INVALID' });
    }
    const bundle = sampleBundleSchema.safeParse(parsed);
    if (!bundle.success) {
      throw new ValidationFailedError(`"${file}" is not an adminium.sample/1 bundle.`, {
        reason: 'SAMPLE_INVALID',
        issues: bundle.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      });
    }
    // A part of the app this install left out has no tables here: its sample rows, and the links to them, are left out with it.
    const data = withoutLeftOut(bundle.data, await leftOutOf(app));
    const issues = sampleBundleIssues(data, app.manifest);
    if (issues.length > 0) {
      throw new ValidationFailedError(`"${file}" does not fit this app.`, { reason: 'SAMPLE_INVALID', issues });
    }
    return data;
  }

  async function viewFor(connectionId: string): Promise<SnapshotView> {
    const snapshot = await snapshotsRepo(deps.meta).latest(connectionId);
    if (snapshot === null) throw new NotFoundError('No schema snapshot yet — run introspection first.');
    const active = await overridesRepo(deps.meta).listForConnection(connectionId, { status: 'active' });
    // With the add-ons' tables found: a link into one (`addOnLink`) is then a link the remover can follow.
    return new SnapshotView(connectionId, applyOverrides(snapshot.schema as never, active, { addOnTables: await addOnTablesFor(deps.meta, connectionId, snapshot.schema as never) }));
  }

  async function modelFor(connectionId: string): Promise<EffectiveModel> {
    return (await viewFor(connectionId)).model;
  }

  /** Make the ledger on the first add, record it, and keep it out of CRUD and endpoints. */
  async function ensureLedger(app: SampleApp, connectionId: string, handle: DataHandle): Promise<string> {
    const existing = await ledgerRecord(app, connectionId);
    if (existing !== undefined) return existing.tableName;
    const name = ledgerNameFor(app.manifest);
    // A list an earlier install left, of rows in tables this install does not read (it started on its own).
    const stale = (await records.forInstall(connectionId, app.key)).some((record) => record.role === 'sample-ledger' && record.state === 'dropped' && record.tableName === name);
    await asDb(handle.db)
      .schema.createTable(name)
      .ifNotExists()
      .addColumn('seq', 'integer', (col) => col.primaryKey())
      .addColumn('table_ref', 'varchar(64)', (col) => col.notNull())
      .addColumn('pk', 'text', (col) => col.notNull())
      .addColumn('label', 'varchar(96)')
      .addColumn('row_hash', 'varchar(64)', (col) => col.notNull())
      .addColumn('col_hashes', 'text', (col) => col.notNull())
      .addColumn('created_at', 'bigint', (col) => col.notNull())
      .execute();
    // Its table, when still there, is taken empty: counted with this install's, those rows would read as its sample.
    if (stale) await asDb(handle.db).deleteFrom(name as never).execute();
    await records.record({
      appKey: app.key,
      manifestId: app.manifestId,
      connectionId,
      ref: 'sample_data',
      tableName: name,
      owned: true,
      state: 'created',
      role: 'sample-ledger',
    });
    await runIntrospection({ manager: deps.manager, meta: deps.meta, connectionId });
    const model = await modelFor(connectionId);
    const table = model.tables.find((candidate) => candidate.name === name);
    if (table !== undefined) {
      await overridesRepo(deps.meta).create({
        connectionId,
        op: 'table.exclude',
        tableName: table.id,
        value: { excluded: true },
        origin: 'app',
      });
    }
    return name;
  }

  async function ledgerRows(handle: DataHandle, ledger: string): Promise<LedgerRow[]> {
    const rows = await sql<LedgerRow>`SELECT * FROM ${sql.table(ledger)} ORDER BY seq`.execute(asDb(handle.db));
    return rows.rows.map((row) => ({ ...row, seq: Number(row.seq) }));
  }

  /**
   * The tables whose sample rows an add leaves out: the app's
   * `sampleData.skipWhenShared.skip`, when the table it watches is one
   * another installed app uses too (a shared menu) and already holds a real
   * row — one no installed app's sample data added. A venue's real menu then
   * never gains the sample dishes, nor sample orders of them.
   */
  async function skippedWhenShared(app: SampleApp, connectionId: string, handle: DataHandle, names: Readonly<Record<string, string>>): Promise<ReadonlySet<string>> {
    const rule = app.manifest.kind === 'app' ? app.manifest.sampleData?.skipWhenShared : undefined;
    const real = rule === undefined ? undefined : names[rule.table];
    if (rule === undefined || real === undefined) return new Set();
    const live = (state: string) => state === 'created' || state === 'adopted' || state === 'shared';
    const everyRecord = await records.forConnection(connectionId);
    const sharedWith = everyRecord.filter((r) => r.appKey !== app.key && r.role === 'app' && realTableOf(r) === real && live(r.state));
    if (sharedWith.length === 0) return new Set();
    const view = await viewFor(connectionId);
    const table = view.table(real);
    const keyOf = (row: Readonly<Record<string, unknown>>) => table.primaryKey.map((column) => String(row[column])).join('\u0000');
    // Every row an installed app's sample data put in the table, by key.
    const sample = new Set<string>();
    for (const ledger of everyRecord.filter((r) => r.role === 'sample-ledger' && r.state === 'created')) {
      const refs = new Set(Object.entries(await records.realNames(connectionId, ledger.appKey)).filter(([, name]) => name === real).map(([ref]) => ref));
      if (refs.size === 0) continue;
      for (const row of await ledgerRows(handle, ledger.tableName)) {
        const key = safeJson(row.pk);
        if (refs.has(row.table_ref) && typeof key === 'object' && key !== null) sample.add(keyOf(key as Record<string, unknown>));
      }
    }
    const keys = (await asDb(handle.db)
      .selectFrom(table.id as never)
      .select(table.primaryKey.map((column) => sql.ref(column).as(column)))
      .execute()) as Record<string, unknown>[];
    return keys.some((key) => !sample.has(keyOf(key))) ? new Set(rule.skip) : new Set();
  }

  /**
   * The sample rows OTHER installed apps hold on this connection, by the real
   * table each is in: what an add may take as its own rather than write again
   * (two apps on one menu), and what a removal must leave where it is.
   */
  async function othersSampleRows(app: SampleApp, connectionId: string, handle: DataHandle): Promise<Map<string, LedgerRow[]>> {
    const out = new Map<string, LedgerRow[]>();
    const everyRecord = await records.forConnection(connectionId);
    for (const ledger of everyRecord.filter((r) => r.role === 'sample-ledger' && r.state === 'created' && r.appKey !== app.key)) {
      // Each ledger is read with ITS names: its owner's own refs, and `<addOn>:<ref>` for the add-ons its rows name.
      const listed = await ledgerRows(handle, ledger.tableName);
      const theirs = await sampleNames(connectionId, ledger.appKey, prefixesIn(listed));
      for (const row of listed) {
        const real = isSampleRow(row) ? theirs[row.table_ref] : undefined;
        if (real !== undefined) out.set(real, [...(out.get(real) ?? []), row]);
      }
    }
    return out;
  }

  /** The ledger rows of `rows` that another installed app's sample lists too: the same row of the same table. */
  async function alsoAnothers(app: SampleApp, connectionId: string, handle: DataHandle, view: SnapshotView, names: Readonly<Record<string, string>>, rows: readonly LedgerRow[]): Promise<Set<number>> {
    const others = await othersSampleRows(app, connectionId, handle);
    const shared = new Set<number>();
    if (others.size === 0) return shared;
    const listed = new Map<string, Set<string>>();
    for (const row of rows) {
      const real = names[row.table_ref] ?? row.table_ref;
      const theirs = others.get(real);
      const table = theirs === undefined ? null : safeTable(view, real);
      if (theirs === undefined || table === null) continue;
      let keys = listed.get(real);
      if (keys === undefined) {
        keys = new Set(theirs.flatMap((entry) => keyIdOf(table, entryKey(entry)) ?? []));
        listed.set(real, keys);
      }
      const mine = keyIdOf(table, entryKey(row));
      if (mine !== null && keys.has(mine)) shared.add(row.seq);
    }
    return shared;
  }

  /**
   * The tables a bundle marks `onlyIfEmpty` that already hold a row: the
   * operator set them (their opening hours), so the sample's rows stay out.
   */
  async function skippedWhenFilled(bundle: SampleBundle, handle: DataHandle, names: Readonly<Record<string, string>>): Promise<ReadonlySet<string>> {
    const out = new Set<string>();
    for (const table of bundle.tables) {
      const real = names[table.ref];
      if (table.onlyIfEmpty !== true || real === undefined) continue;
      if ((await asDb(handle.db).selectFrom(real as never).select(sql<number>`1`.as('one')).limit(1).executeTakeFirst()) !== undefined) out.add(table.ref);
    }
    return out;
  }

  /** Ledger ref → real table for one owner's ledger: its own refs, and `<addOn>:<ref>` for each add-on its rows may be in. */
  async function sampleNames(connectionId: string, ownerKey: string, addOnKeys: Iterable<string>): Promise<Record<string, string>> {
    const out: Record<string, string> = { ...(await records.realNames(connectionId, ownerKey)) };
    for (const key of new Set(addOnKeys)) {
      for (const [ref, name] of Object.entries(await records.realNames(connectionId, key))) out[`${key}:${ref}`] = name;
    }
    return out;
  }

  /** The add-ons an app ships sample rows for. */
  const sectionKeysOf = (app: SampleApp): string[] => (app.manifest.kind === 'app' ? Object.keys(app.manifest.sampleData?.addOns ?? {}) : []);

  /** The add-on keys a ledger's own rows name (`inventory:links`), so an entry outlives the manifest dropping the key. */
  const prefixesIn = (rows: readonly LedgerRow[]): string[] =>
    rows.flatMap((row) => {
      const ref = row.table_ref.startsWith(KEPT_PREFIX) ? row.table_ref.slice(KEPT_PREFIX.length) : row.table_ref;
      const at = ref.indexOf(':');
      return at > 0 ? [ref.slice(0, at)] : [];
    });

  /** Every name an owner's ledger can hold, as it stands: the manifest's sections and whatever its rows already name. */
  async function namesOf(app: SampleApp, connectionId: string, handle: DataHandle): Promise<Record<string, string>> {
    const ledger = await ledgerRecord(app, connectionId);
    const rows = ledger === undefined ? [] : await ledgerRows(handle, ledger.tableName);
    return sampleNames(connectionId, app.key, [...sectionKeysOf(app), ...prefixesIn(rows)]);
  }

  /** The add-on, when it is here for this app: installed in this database, attached to the app, switched on for it. */
  async function liveAddOn(app: SampleApp, connectionId: string, addOnKey: string): Promise<SampleApp | null> {
    const addOn = await findSampleOwner(deps.meta, addOnKey, 'add-on', { connectionId });
    if (addOn === null || addOn.connectionId !== connectionId) return null;
    const attached = await deps.meta.db
      .selectFrom('adminium_manifest_attachments')
      .select('disabledAt')
      .where('manifestId', '=', addOn.manifestId)
      .where('attachedTo', '=', app.key)
      // Attached to this install of the app, not another database's copy.
      .where('hostInstall', '=', app.manifestId)
      .executeTakeFirst();
    return attached !== undefined && attached.disabledAt === null ? addOn : null;
  }

  /** The labels a ledger's sample rows carry, each with its row's key. */
  async function labelsIn(owner: SampleApp, connectionId: string, handle: DataHandle): Promise<Map<string, unknown>> {
    const out = new Map<string, unknown>();
    const ledger = await ledgerRecord(owner, connectionId);
    if (ledger === undefined) return out;
    for (const row of await ledgerRows(handle, ledger.tableName)) {
      const key = isSampleRow(row) && row.label !== null ? entryKey(row) : null;
      if (key === null) continue;
      const values = Object.values(key);
      out.set(row.label as string, values.length === 1 ? values[0] : key);
    }
    return out;
  }

  /**
   * The owner's labelled starting rows (its manifest's `seeds`), found again
   * in their tables by what tells each apart: `found` is label → key, `gone`
   * the labels whose row is not there any more (the operator deleted the
   * unit, or renamed it). A sample row that names one of the first points at
   * the operator's row, which is never the sample's own; one that names one
   * of the second is left out.
   */
  async function seededLabels(owner: SampleApp, connectionId: string, handle: DataHandle): Promise<{ found: Map<string, unknown>; gone: Set<string> }> {
    const found = new Map<string, unknown>();
    const gone = new Set<string>();
    const seeds = (owner.manifest.seeds ?? []).filter((seed) => (seed.rows ?? []).some((row) => typeof row['@label'] === 'string'));
    if (seeds.length === 0) return { found, gone };
    const names = await sampleNames(connectionId, owner.key, []);
    const view = await viewFor(connectionId);
    const db = asDb(handle.db);
    for (const seed of seeds) {
      const real = names[seed.table];
      const table = real === undefined ? null : safeTable(view, real);
      for (const row of seed.rows ?? []) {
        const label = row['@label'];
        if (typeof label !== 'string') continue;
        const identity = seedRowIdentity(owner.manifest, seed.table, row);
        if (table === null || identity.length === 0) {
          gone.add(label);
          continue;
        }
        let query = db.selectFrom(table.id as never).selectAll();
        for (const part of identity) query = query.where(sql.ref(part.column), 'in', part.values as never);
        for (const column of table.primaryKey) query = query.orderBy(sql.ref(column), 'asc');
        const there = (await query.limit(1).executeTakeFirst()) as Row | undefined;
        if (there === undefined) gone.add(label);
        else found.set(label, table.primaryKey.length === 1 ? there[table.primaryKey[0]!] : Object.fromEntries(table.primaryKey.map((column) => [column, there[column]])));
      }
    }
    return { found, gone };
  }

  /** An app's file of rows for one add-on, read and checked against both manifests; and whether a row of it points at the add-on's own sample. */
  async function readSection(app: SampleApp, addOnKey: string, addOn: SampleApp) {
    const file = app.manifest.kind === 'app' ? app.manifest.sampleData?.addOns?.[addOnKey]?.file : undefined;
    if (file === undefined || app.manifest.kind !== 'app' || addOn.manifest.kind !== 'add-on') throw new NotFoundError(`"${app.key}" ships no rows for "${addOnKey}".`, { reason: 'NO_SAMPLE_DATA' });
    // The APP's file, from wherever the app's files are: its store, or the folder a person edits.
    const { bytes } = await appFiles.readVerifiedFile(app.key, app.version, file);
    let parsed: unknown;
    try {
      parsed = JSON.parse(bytes.toString('utf8'));
    } catch {
      throw new ValidationFailedError(`"${file}" is not JSON.`, { reason: 'SAMPLE_INVALID' });
    }
    const read = sampleBundleSchema.safeParse(parsed);
    const issues = read.success ? sampleSectionIssues(read.data, app.manifest, addOn.manifest) : read.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
    if (!read.success || issues.length > 0) {
      throw new ValidationFailedError(`"${file}" does not fit this app and "${addOnKey}".`, { reason: 'SAMPLE_INVALID', issues: issues.slice(0, 20) });
    }
    const section = read.data;
    const labelsOf = (bundle: SampleBundle) => new Set(bundle.tables.flatMap((table) => table.rows.flatMap((row) => (typeof row['@label'] === 'string' ? [row['@label']] : []))));
    const own = labelsOf(section);
    const named = new Set(section.tables.flatMap((table) => table.rows.flatMap((row) => Object.entries(row).flatMap(([column, value]) => (ROW_DIRECTIVES.has(column) ? [] : refsIn(value))))));
    const appBundle = await loadBundle(app);
    const appBundleLabels = labelsOf(appBundle);
    // A starting row of the add-on, or of the app, is there whether the add-on's sample is or not: naming one holds nothing back.
    const seeded = new Set([...seedLabelsOf(addOn.manifest), ...seedLabelsOf(app.manifest)]);
    // The app's own tables only this file fills: their rows in the app's list are this section's, and no other's.
    const elsewhere = new Set(appBundle.tables.map((table) => table.ref));
    const ownTables = new Set(section.tables.filter((table) => table.own === true && !elsewhere.has(table.ref)).map((table) => table.ref));
    return { section, own, named, ownTables, namesTheirSample: [...named].some((label) => !own.has(label) && !appBundleLabels.has(label) && !seeded.has(label)) };
  }

  /** Whether a row of an app's list of sample rows is of its section for this add-on: a row of the add-on's table, of an own table only that file fills, or a file that file added. */
  const ofSection = (addOnKey: string, ownTables: ReadonlySet<string>) => (row: LedgerRow): boolean =>
    (isSampleRow(row) && (row.table_ref.startsWith(`${addOnKey}:`) || ownTables.has(row.table_ref))) || (row.table_ref === FILE_REF && fileSectionOf(row) === addOnKey);

  /** The apps whose loaded section for this add-on points at a row of the add-on's own sample: those rows leave before that sample does. */
  async function sectionsNaming(addOn: SampleApp, connectionId: string): Promise<{ app: SampleApp; ownTables: ReadonlySet<string> }[]> {
    const out: { app: SampleApp; ownTables: ReadonlySet<string> }[] = [];
    const handle = await deps.manager.data(connectionId);
    const keys = (await deps.meta.db.selectFrom('adminium_manifests').select('manifestKey').where('kind', '=', 'app').where('connectionId', '=', connectionId).orderBy('manifestKey', 'asc').execute()).map((row) => row.manifestKey);
    for (const key of keys) {
      const app = await findSampleApp(deps.meta, key, { connectionId });
      const ledger = app === null ? undefined : await ledgerRecord(app, connectionId);
      if (app === null || ledger === undefined || !sectionKeysOf(app).includes(addOn.key)) continue;
      const rows = await ledgerRows(handle, ledger.tableName);
      if (!rows.some(isSampleRow)) continue;
      // A file that no longer reads is no section to take out: the app's own removal still takes its rows.
      const read = await readSection(app, addOn.key, addOn).catch(() => null);
      if (read === null || !read.namesTheirSample || !rows.some(ofSection(addOn.key, read.ownTables))) continue;
      out.push({ app, ownTables: read.ownTables });
    }
    return out;
  }

  /**
   * The rows an app ships for one add-on, ready for the row loop — or null
   * while they must wait: the add-on is not here for the app, the section is
   * already in, or it points at a row of the add-on's own sample and that
   * sample is not in yet.
   *
   * Its tables are entered in the app's ledger under `<addOn>:<ref>` (a table
   * of the app's own, marked `own`, under its plain ref). A row may point at
   * a row of the app's own sample or of the add-on's: one that is not in
   * leaves the section row out, never fails the load.
   */
  async function sectionPass(app: SampleApp, connectionId: string, addOnKey: string): Promise<AddPass | null> {
    const file = app.manifest.kind === 'app' ? app.manifest.sampleData?.addOns?.[addOnKey]?.file : undefined;
    const addOn = file === undefined ? null : await liveAddOn(app, connectionId, addOnKey);
    if (file === undefined || addOn === null) return null;
    const handle = await deps.manager.data(connectionId);
    const ledger = await ledgerRecord(app, connectionId);
    const mine = ledger === undefined ? [] : await ledgerRows(handle, ledger.tableName);
    // Loaded already: the app's ledger lists rows of it — of the add-on's tables…
    if (mine.some((row) => isSampleRow(row) && row.table_ref.startsWith(`${addOnKey}:`))) return null;

    const { section, own, named, ownTables, namesTheirSample } = await readSection(app, addOnKey, addOn);
    // …or of an own table only this file fills (a file may hold nothing else). Its rows, never its files: they say nothing went in.
    if (mine.some((row) => isSampleRow(row) && ownTables.has(row.table_ref))) return null;
    const labels = await labelsIn(app, connectionId, handle);
    const theirs = await labelsIn(addOn, connectionId, handle);
    // A row that points at the ADD-ON's own sample: the whole file waits until that sample is in.
    if (namesTheirSample && theirs.size === 0) return null;
    for (const [label, key] of theirs) if (!labels.has(label)) labels.set(label, key);
    for (const [label, key] of (await seededLabels(addOn, connectionId, handle)).found) if (!labels.has(label)) labels.set(label, key);
    // The app's own starting rows too (a product of this file filed under a category the install wrote), as its own sample names them.
    // One the operator deleted is not in `labels`, so the row naming it is left out.
    for (const [label, key] of (await seededLabels(app, connectionId, handle)).found) if (!labels.has(label)) labels.set(label, key);
    return {
      // Its files are its own: a label resolves within this file, and the files leave with its rows.
      bundle: { ...section, tables: section.tables.map((table) => ({ ...table, ref: table.own === true ? table.ref : `${addOnKey}:${table.ref}` })) },
      section: addOnKey,
      owns: (ref) => ref.startsWith(`${addOnKey}:`),
      // The add-on's tables are the add-on's: its declarations say which keys are made.
      minted: mintedKeysOf(addOn.manifest.requiredSchema?.tables ?? [], `${addOnKey}:`),
      labels,
      leftOut: new Set([...named].filter((label) => !own.has(label) && !labels.has(label))),
    };
  }

  /** Every section of an app that can load now; one whose file cannot be read is told in `missing`, and stops no other. */
  async function sectionsFor(app: SampleApp, connectionId: string, missing: MissingSection[]): Promise<AddPass[]> {
    const out: AddPass[] = [];
    for (const key of sectionKeysOf(app)) {
      const pass = await sectionPass(app, connectionId, key).catch(async (error: unknown) => (missing.push(await missingOf(app, connectionId, key, error)), null));
      if (pass !== null) out.push(pass);
    }
    return out;
  }

  /** A section that did not go in, with the add-on by its name. */
  async function missingOf(app: SampleApp, connectionId: string, addOnKey: string, error: unknown): Promise<MissingSection> {
    const addOn = await liveAddOn(app, connectionId, addOnKey).catch(() => null);
    return { app, addOn: { key: addOnKey, name: addOn === null ? addOnKey : nameOf(addOn) }, error };
  }

  /** The sections of installed apps that were waiting for this add-on's sample: their own sample is in, their section is not. */
  async function sectionsWaitingFor(addOn: SampleApp, connectionId: string, missing: MissingSection[]): Promise<{ app: SampleApp; pass: AddPass }[]> {
    const out: { app: SampleApp; pass: AddPass }[] = [];
    const handle = await deps.manager.data(connectionId);
    const keys = (await deps.meta.db.selectFrom('adminium_manifests').select('manifestKey').where('kind', '=', 'app').where('connectionId', '=', connectionId).orderBy('manifestKey', 'asc').execute()).map((row) => row.manifestKey);
    for (const key of keys) {
      const app = await findSampleApp(deps.meta, key, { connectionId });
      if (app === null || !sectionKeysOf(app).includes(addOn.key)) continue;
      const ledger = await ledgerRecord(app, connectionId);
      // Only an app whose own sample is in: a section is part of the app's sample, never the first of it.
      if (ledger === undefined || !(await ledgerRows(handle, ledger.tableName)).some(isSampleRow)) continue;
      const pass = await sectionPass(app, connectionId, addOn.key).catch((error: unknown) => (missing.push({ app, addOn: { key: addOn.key, name: nameOf(addOn) }, error }), null));
      if (pass !== null) out.push({ app, pass });
    }
    return out;
  }

  /**
   * THE MOVES A SECTION ASKS FOR. An app's rows for an add-on are things with
   * no history (an item, a receipt still a draft). What the add-on's ledger
   * keeps (stock, a level, a movement) it writes itself: each move is a save
   * of its own, made after the rows are committed, through the write service
   * every save goes through — so the move is judged like anybody's, its
   * posting runs, and the figures are the add-on's own.
   *
   * What the ledger wrote for those saves is then listed as the app's sample,
   * so "Remove sample data" takes it with the rows that caused it. A move
   * that is refused undoes the whole file: its rows, and what earlier moves
   * of it posted, are taken out again, and the refusal is said.
   */
  async function makeMoves(input: {
    app: SampleApp;
    section: string;
    moves: NonNullable<SampleBundle['moves']>;
    wrote: readonly { ref: string; label: string | null; table: ResolvedTable; key: Row; seq: number }[];
    connectionId: string;
    handle: DataHandle;
    view: SnapshotView;
    names: Readonly<Record<string, string>>;
    timeZone: string;
    refOf: (tableId: string) => string;
    opts: AddOptions;
    now: number;
  }): Promise<Record<string, number>> {
    const { app, section, wrote, connectionId, handle, view, opts } = input;
    const full = (deps.writes as () => RecordWriteService)();
    const db = asDb(handle.db);
    const context: WriteContext = { origin: 'import', hops: 0, actor: { kind: 'user', id: opts.userId, label: opts.userLabel }, request: null };
    const firstSeq = wrote.reduce((least, row) => Math.min(least, row.seq), Number.MAX_SAFE_INTEGER);
    try {
      for (const move of input.moves) {
        const rows = wrote.filter((row) => (move.ref !== undefined ? row.label === move.ref : row.ref === `${section}:${move.table ?? ''}`));
        for (const row of rows) {
          const column = tableRulesFor({ view, table: row.table })?.states?.column;
          if (column === undefined) throw new ValidationFailedError(`"${row.ref}" has no states, so its rows make no move.`, { reason: 'SAMPLE_MOVE_REFUSED', table: row.ref });
          await full.update({
            target: { connectionId, view, table: row.table, db, dialect: handle.dialect, timezone: input.timeZone },
            pk: row.key,
            values: { [column]: move.to },
            context,
            announce: async () => undefined,
          });
        }
      }
      return await listPosted(input);
    } catch (error) {
      // Nothing of a file whose move was refused stays: what was posted so far is listed first, so it leaves with the rows.
      await listPosted(input).catch(() => undefined);
      await removeRows(app, { keepChanged: false, userId: opts.userId, userLabel: opts.userLabel }, (row) => row.seq >= firstSeq).catch(() => undefined);
      const cause = error instanceof Error ? error.message : String(error);
      const why = `a move they ask for was refused. ${cause}`;
      throw new SampleFileRefusedError(`The sample rows of "${app.key}" for "${section}" were not added: ${why}`, why, {
        reason: 'SAMPLE_MOVE_REFUSED',
        cause,
        details: (error as { details?: unknown }).details,
      });
    }
  }

  /**
   * What the add-on's ledgers wrote for the rows a file brought: the
   * receipts that name one of them, and every row of a ledger table that
   * names one of those receipts. Each is entered in the app's list as it
   * stands, parents before the rows that point at them, so a removal runs
   * them backwards. The file's own rows are hashed again (a move changed
   * their state, a posting their average cost), and so is every row a total
   * of which the new rows feed — in whichever list names it.
   */
  async function listPosted(input: Parameters<typeof makeMoves>[0]): Promise<Record<string, number>> {
    const { app, section, wrote, connectionId, handle, view, names, now } = input;
    const db = asDb(handle.db);
    const counts: Record<string, number> = {};
    const addOn = await findSampleOwner(deps.meta, section, 'add-on', { connectionId });
    const ledgerTable = await ensureLedger(app, connectionId, handle);
    const entries = await ledgerRows(handle, ledgerTable);
    const listed = new Set(entries.map((entry) => `${entry.table_ref}\u0000${entry.pk}`));
    let seq = entries.reduce((max, entry) => Math.max(max, entry.seq), 0);
    const found: { ref: string; table: ResolvedTable; row: Row }[] = [];
    for (const ledger of addOn === null || addOn.manifest.kind !== 'add-on' ? [] : ledgersOf(addOn.manifest as never)) {
      const receipts = safeTable(view, names[`${section}:${ledger.receipts}`] ?? '');
      if (receipts === null || receipts.primaryKey.length !== 1) continue;
      const receiptKey = receipts.primaryKey[0] as string;
      // The receipts that name a row this file wrote: as the row a posting is of, or as one of its lines.
      const ids: unknown[] = [];
      const byTable = new Map<string, string[]>();
      for (const row of wrote) {
        if (row.table.primaryKey.length !== 1) continue;
        byTable.set(row.table.id, [...(byTable.get(row.table.id) ?? []), String(row.key[row.table.primaryKey[0] as string])]);
      }
      for (const [tableId, keys] of byTable) {
        for (const [tableColumn, rowColumn] of [['source_table', 'source_row'], ['line_table', 'source_line']] as const) {
          if (!receipts.columns.has(tableColumn) || !receipts.columns.has(rowColumn)) continue;
          for (let i = 0; i < keys.length; i += 500) {
            const rows = (await db
              .selectFrom(receipts.id as never)
              .selectAll()
              .where(tableColumn as never, '=', input.refOf(tableId) as never)
              .where(rowColumn as never, 'in', keys.slice(i, i + 500) as never)
              .orderBy(receiptKey as never)
              .execute()) as Row[];
            for (const row of rows) {
              if (ids.some((id) => String(id) === String(row[receiptKey]))) continue;
              ids.push(row[receiptKey]);
              found.push({ ref: `${section}:${ledger.receipts}`, table: receipts, row });
            }
          }
        }
      }
      if (ids.length === 0) continue;
      // Every row a plan added under one of those receipts, a table's parents among them first.
      const added = Object.entries(ledger.writes)
        .filter(([, scope]) => (scope as { insert?: unknown }).insert !== undefined)
        .flatMap(([ref]) => {
          const table = safeTable(view, names[`${section}:${ref}`] ?? '');
          return table === null || !table.columns.has('receipt_id') ? [] : [{ ref, table }];
        });
      const order: typeof added = [];
      const waiting = [...added];
      while (waiting.length > 0) {
        const at = waiting.findIndex((one) => !waiting.some((other) => other !== one && one.table.table?.columns.some((column) => column.references?.tableId === other.table.id) === true));
        order.push(...waiting.splice(at === -1 ? 0 : at, 1));
      }
      for (const { ref, table } of order) {
        for (let i = 0; i < ids.length; i += 500) {
          const rows = (await db
            .selectFrom(table.id as never)
            .selectAll()
            .where('receipt_id' as never, 'in', ids.slice(i, i + 500) as never)
            .orderBy(table.primaryKey[0] as never)
            .execute()) as Row[];
          for (const row of rows) found.push({ ref: `${section}:${ref}`, table, row });
        }
      }
    }
    for (const { ref, table, row } of found) {
      const key = Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
      const pk = canonicalJson(key);
      if (listed.has(`${ref}\u0000${pk}`)) continue;
      listed.add(`${ref}\u0000${pk}`);
      const { rowHash, colHashes } = hashRow(row, table);
      seq += 1;
      await db
        .insertInto(ledgerTable as never)
        .values({ seq, table_ref: ref, pk, label: null, row_hash: rowHash, col_hashes: JSON.stringify({ ...colHashes, [LEDGER_DATES_AS_DAYS]: '1' }), created_at: now } as never)
        .execute();
      counts[ref] = (counts[ref] ?? 0) + 1;
    }
    // As they stand now: the file's own rows, and the keepers of every total the new rows feed.
    for (const row of wrote) await rehashSampleRow(deps.meta, { connectionId, db, dialect: handle.dialect, table: row.table }, row.key);
    const settled = new Set<string>();
    for (const { table, row } of found) {
      for (const rollup of tableRulesFor({ view, table })?.rollupsInto ?? []) {
        const parent = safeTable(view, rollup.parent);
        const via = row[rollup.via];
        if (parent === null || via === null || via === undefined || settled.has(`${parent.id}\u0000${String(via)}`)) continue;
        settled.add(`${parent.id}\u0000${String(via)}`);
        await rehashSampleRow(deps.meta, { connectionId, db, dialect: handle.dialect, table: parent }, { [rollup.parentKey]: via });
      }
    }
    return counts;
  }

  /**
   * AN APP'S SAMPLE ROWS POSTED INTO AN ADD-ON'S LEDGER. A sample row is
   * written as history, so it hands nothing to a ledger: a sample payment
   * would stand in the add-on's books with none of the rows a real one makes
   * (a payee's share of it), and a check that compares the two finds a
   * difference that is not there. Where the add-on lets sample rows post into
   * an action (`sample` on the action), the app's own sample rows that a rule
   * of theirs hands to it are posted once the app's rows for that add-on are
   * in: the rule's `post` phase, run for the row as it stands, through the
   * write service every save goes through — so the add-on's own code works
   * the rows out, and every lock and check of a real save holds.
   *
   * Only a rule that posts on the row's create is run (the sample row was
   * made, and nothing since moved it), and only for a row of the app's own
   * table, as its source. What the ledger wrote is listed as the app's
   * sample, after the rows that caused it, so it leaves with them and with
   * the add-on's rows; a phase the round has already seen writes nothing, so
   * nothing is posted twice. A posting that is refused takes out what was
   * posted and the add-on's rows of this file, and says so.
   */
  async function postSampleRows(input: Parameters<typeof makeMoves>[0]): Promise<Record<string, number>> {
    const { app, section, wrote, connectionId, handle, view, names, opts } = input;
    const addOn = await liveAddOn(app, connectionId, section);
    if (addOn === null || addOn.manifest.kind !== 'add-on') return {};
    const open = new Set<string>();
    for (const ledger of ledgersOf(addOn.manifest as never)) {
      for (const [name, action] of Object.entries(ledger.actions)) if ((action as { sample?: true }).sample === true) open.add(`${ledger.id}\u0000${name}`);
    }
    if (open.size === 0) return {};
    if (deps.writes === undefined) {
      deps.warn?.({ app: app.key, addOn: section, connectionId }, 'sample data: this instance makes no postings, so the sample rows were not posted');
      return {};
    }
    const full = deps.writes();
    const db = asDb(handle.db);
    const ledgerTable = await ensureLedger(app, connectionId, handle);
    const entries = (await ledgerRows(handle, ledgerTable)).filter(isSampleRow).sort((a, b) => a.seq - b.seq);
    const firstSeq = Math.min(...wrote.map((row) => row.seq), entries.reduce((max, entry) => Math.max(max, entry.seq), 0) + 1);
    const context: WriteContext = { origin: 'import', hops: 0, actor: { kind: 'user', id: opts.userId, label: opts.userLabel }, request: null };
    const sources: { ref: string; label: string | null; table: ResolvedTable; key: Row; seq: number }[] = [];
    try {
      for (const entry of entries) {
        // The app's own rows: the add-on's rows (`<addOn>:<ref>`) are no source of the app's rules.
        if (entry.table_ref.includes(':')) continue;
        const table = safeTable(view, names[entry.table_ref] ?? '');
        const key = table === null ? null : entryKey(entry);
        if (table === null || key === null) continue;
        const postings = (tableRulesFor({ view, table })?.postings ?? []).filter((posting) => {
          const on = posting.post?.on as { create?: true } | undefined;
          return posting.via === undefined && posting.into.addOn === section && open.has(`${posting.into.ledger}\u0000${posting.into.action}`) && on?.create === true;
        });
        if (postings.length === 0) continue;
        if ((await fetchByPk(db, table, key)) === undefined) continue;
        for (const posting of postings) {
          await full.post({
            target: { connectionId, view, table, db, dialect: handle.dialect, timezone: input.timeZone },
            pk: key,
            posting: posting.id,
            phase: 'post',
            context,
            announce: async () => undefined,
          });
        }
        sources.push({ ref: entry.table_ref, label: entry.label, table, key, seq: entry.seq });
      }
      return sources.length === 0 ? {} : await listPosted({ ...input, wrote: sources });
    } catch (error) {
      // Nothing of a file whose posting was refused stays: what was posted so far is listed first, so it leaves with the rows.
      await listPosted({ ...input, wrote: sources }).catch(() => undefined);
      await removeRows(app, { keepChanged: false, userId: opts.userId, userLabel: opts.userLabel }, (row) => row.seq >= firstSeq).catch(() => undefined);
      const cause = error instanceof Error ? error.message : String(error);
      const why = `a posting of the sample's rows was refused. ${cause}`;
      throw new SampleFileRefusedError(`The sample rows of "${app.key}" for "${section}" were not added: ${why}`, why, {
        reason: 'SAMPLE_POST_REFUSED',
        cause,
        details: (error as { details?: unknown }).details,
      });
    }
  }

  async function addPass(app: SampleApp, pass: AddPass, opts: AddOptions): Promise<{ counts: Record<string, number>; files: number }> {
    const connectionId = await connectionOf(app);
    const bundle = pass.bundle;
    const now = opts.now ?? Date.now();
    const handle = await deps.manager.data(connectionId);
    const names = await namesOf(app, connectionId, handle);
    const minted = pass.minted ?? mintedKeysOf(app.manifest.requiredSchema?.tables ?? []);
    const timeZone = (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC';
    // An app's own rule about a shared table is about its own bundle; a section's tables are an add-on's.
    const skipped = new Set([...(pass.section === undefined ? await skippedWhenShared(app, connectionId, handle, names) : []), ...(await skippedWhenFilled(bundle, handle, names))]);
    opts.progress?.(5, 'Checked the sample data');

    // Images first, into the Files library; to the bin if anything later fails.
    const fileIds = new Map<string, string>();
    const files = filesRepo(deps.meta);
    /** Each image's bytes, by its file id: a second row that names it is given a copy of its own. */
    const assetsById = new Map<string, { filename: string; mime: string; bytes: Buffer }>();
    /** Sample images some row already owns, and the copies made for the rows after it. */
    const owned = new Set<string>();
    const copies: string[] = [];
    /** A copy of one image for one more row: a file is attached to one row, and only that row's picture is shown. */
    const copyFor = async (sourceId: string): Promise<string> => {
      const asset = assetsById.get(sourceId)!;
      const id = newId('file');
      const stored = await deps.files.write({ id, kind: 'upload', filename: asset.filename, mime: asset.mime, bytes: asset.bytes });
      await files.create({
        id,
        filename: asset.filename,
        mime: asset.mime,
        sizeBytes: stored.sizeBytes,
        sha256: stored.sha256,
        storageKey: stored.storageKey,
        storage: stored.storage,
        destinationId: stored.destinationId,
        kind: 'upload',
        entityConnectionId: connectionId,
        uploadedBy: opts.userId,
        attachedAt: now,
      });
      copies.push(id);
      return id;
    };
    /** The sample's own people and teams: made before its rows, taken away again if anything later fails. */
    let staff: SampleStaff = NO_STAFF;
    /** Set once the rows are committed: from then on they name the people and the files, and nothing is taken back. */
    let committed = false;
    try {
      for (const [label, asset] of Object.entries(bundle.assets)) {
        const { bytes: read, sha256: actual } = await filesOf(app).readVerifiedFile(app.key, app.version, asset.file);
        if (actual !== asset.sha256) {
          throw new ValidationFailedError(`The sample file "${asset.file}" is not the file the bundle names.`, {
            reason: 'SAMPLE_INVALID',
          });
        }
        // Held to what an upload of it is held to: an SVG cleaned, a model what its name says, each within its public cap.
        let kept: { bytes: Buffer; mime: string };
        try {
          kept = await keptSampleFile(read, asset.file);
        } catch (error) {
          if (!(error instanceof SampleFileRefused)) throw error;
          throw new ValidationFailedError(error.message, { reason: 'SAMPLE_INVALID' });
        }
        const { bytes, mime } = kept;
        // A PDF is a download a person could have uploaded: no larger than this install takes one.
        if (sampleFileKindOf(asset.file) === 'pdf') {
          const limit = await settingsRepo(deps.meta).get('files.maxBytes');
          if (bytes.length > limit) {
            throw new ValidationFailedError(`The sample file "${asset.file}" is ${String(bytes.length)} bytes, and this installation takes files of at most ${String(limit)} bytes.`, { reason: 'SAMPLE_INVALID' });
          }
        }
        const id = newId('file');
        const filename = basename(asset.file);
        const stored = await deps.files.write({ id, kind: 'upload', filename, mime, bytes });
        await files.create({
          id,
          filename,
          mime,
          sizeBytes: stored.sizeBytes,
          sha256: stored.sha256,
          storageKey: stored.storageKey,
          storage: stored.storage,
          destinationId: stored.destinationId,
          kind: 'upload',
          entityConnectionId: connectionId,
          uploadedBy: opts.userId,
          attachedAt: now,
        });
        fileIds.set(label, id);
        assetsById.set(id, { filename, mime, bytes });
      }
      opts.progress?.(20, 'Added the files');
      const sampleFileIds = new Set(fileIds.values());

      const ledger = await ensureLedger(app, connectionId, handle);
      // The app's own file may name its sample people; rows for an add-on name none.
      if (pass.section === undefined) staff = await addPeople(app, await ledgerRows(handle, ledger), opts.userId, now);
      const view = await viewFor(connectionId);
      // And no larger than each column a row gives it to takes, as an upload into that column is held.
      for (const table of bundle.tables) {
        for (const row of table.rows) {
          for (const [column, value] of Object.entries(row)) {
            const given = sampleDirective(value);
            if (given?.kind !== 'asset') continue;
            const asset = bundle.assets[given.label];
            if (asset === undefined || sampleFileKindOf(asset.file) !== 'pdf') continue;
            const maxBytes = safeTable(view, names[table.ref] ?? table.ref)?.columns.get(column)?.file?.maxBytes;
            const size = assetsById.get(fileIds.get(given.label) ?? '')?.bytes.length ?? 0;
            if (maxBytes !== undefined && size > maxBytes) {
              throw new ValidationFailedError(`The sample file "${asset.file}" is ${String(size)} bytes, and "${table.ref}.${column}" takes files of at most ${String(maxBytes)} bytes.`, { reason: 'SAMPLE_INVALID' });
            }
          }
        }
      }
      // How a row names one of the owner's own tables: read once, before the transaction.
      const refIndex = await tableRefIndex(deps.meta, connectionId, view.model);
      const tableRef = (ref: string): string | null => {
        const real = names[ref];
        const found = real === undefined ? undefined : tableOfReal(view.model, real);
        return found === undefined ? null : storedTableRef(refIndex, found.id);
      };
      // The rules the owner ships, as installed on this database, by their keys: a row names one with `@rule`.
      const shippedRules = new Map<string, string>();
      for (const rule of await automationsRepo(deps.meta).listManagedBy(app.key, connectionId)) if (rule.templateKey !== null && !shippedRules.has(rule.templateKey)) shippedRules.set(rule.templateKey, rule.id);
      const noRule = (key: string): void => deps.warn?.({ app: app.key, connectionId, rule: key }, `sample data: "${app.key}" ships no rule "${key}" here, so a row's @rule is written empty`);
      /*
       * What another installed app's sample already put in a table this app
       * shares with it (two apps on one menu; a copy beside its original),
       * by the identity this bundle would name it by. A bundle row that is
       * the same row is taken as this app's own instead of written again.
       */
      const lentBy = new Map<string, LedgerRow[]>();
      for (const [real, theirs] of await othersSampleRows(app, connectionId, handle)) {
        const ref = Object.entries(names).find(([, name]) => name === real)?.[0];
        const table = ref === undefined ? null : safeTable(view, real);
        if (ref === undefined || table === null) continue;
        for (const entry of theirs) {
          const identity = entry.label === null ? null : identityOf(ref, entry.label, null, table);
          // Every lister of a label: with an add-on's ledger in play, the add-on, an app and its copy may all list one row.
          if (identity !== null) lentBy.set(identity, [...(lentBy.get(identity) ?? []), entry]);
        }
      }
      // The judge reads the files' bytes, so an SVG named is shown to be one the cleaner wrote.
      const writes = createWriteService({ ...writeStores(deps.meta), files: createFileColumnJudge({ meta: deps.meta, bytesOf: storedBytes(deps.files) }) });
      const context: WriteContext = {
        origin: 'import',
        hops: 0,
        actor: { kind: 'user', id: opts.userId, label: opts.userLabel },
        request: null,
        // A picture column the app's own rule makes a file column takes the pictures added above, and no other file.
        minted: sampleFileIds,
      };
      const total = bundle.tables.reduce((sum, table) => sum + (skipped.has(table.ref) ? 0 : table.rows.length), 0);
      const counts: Record<string, number> = {};
      const explicitKeys = new Set<string>();
      /** The moves a section asks for once its rows are in, and the rows this add wrote that a move may name. */
      const moves = pass.section === undefined ? [] : (bundle.moves ?? []);
      if (moves.length > 0 && deps.writes === undefined) {
        throw new ValidationFailedError(`The sample rows of "${app.key}" for "${pass.section ?? ''}" ask for moves, which this instance cannot make.`, { reason: 'SAMPLE_MOVES_UNAVAILABLE' });
      }
      /** The tables the file has rows of its own in by now. */
      const filled = new Set<string>();
      const wrote: { ref: string; label: string | null; table: ResolvedTable; key: Row; seq: number }[] = [];
      const quizKeysFile = pass.section === undefined || app.manifest.kind !== 'app' ? undefined : app.manifest.sampleData?.addOns?.[pass.section]?.quizKeys;
      /** Every row this add wrote, for whoever is told of them once they are in (`onRowsAdded`). */
      const added: { table: ResolvedTable; key: Row }[] = [];
      let reused = 0;
      /** Rows taken from another app's sample rather than written. */
      let takenShared = 0;
      /** Set when a section's pass put none of its rows in: its files are let go, and the section waits. */
      let unused = false;

      await handle.db.transaction().execute(async (trx) => {
        const db = asDb(trx);
        await savesAs(db, 'sample');
        const labels = new Map<string, unknown>(pass.labels ?? []);
        /** Whether THIS pass already has the row a label names: one only handed in (another list's row) may still be this very row. */
        const has = (label: string): boolean => labels.has(label) && pass.labels?.get(label) !== labels.get(label);
        /** The open times the sample's rows are placed on, per slot limit, found as each table comes (its hours may be the sample's own). */
        const slotTimes = new Map<string, (Date | null)[]>();
        const placers = new Map<string, SlotPlacer | null>();
        /** The rows of tables that keep totals, settled once every row is in. */
        const totals = new Map<string, { target: WriteTarget; rows: { seq: number; key: Row; record: Row }[] }>();
        const entries = (await sql<LedgerRow>`SELECT * FROM ${sql.table(ledger)} ORDER BY seq`.execute(db)).rows.map((row) => ({
          ...row,
          seq: Number(row.seq),
        }));
        /** The rows the last removal kept, by identity; each is taken back once at most. */
        const keptBy = new Map<string, LedgerRow>();
        /** Every kept row, by table: a parent taken back takes the rows its lock ties to it from here. */
        const keptByTable = new Map<string, LedgerRow[]>();
        for (const entry of entries) {
          if (!entry.table_ref.startsWith(KEPT_PREFIX)) continue;
          const ref = entry.table_ref.slice(KEPT_PREFIX.length);
          const table = safeTable(view, names[ref] ?? ref);
          if (table === null) continue;
          let key: Row | null = null;
          try {
            key = JSON.parse(entry.pk) as Row;
          } catch {
            continue;
          }
          const identity = identityOf(ref, entry.label, key, table);
          if (identity !== null && !keptBy.has(identity)) keptBy.set(identity, entry);
          keptByTable.set(ref, [...(keptByTable.get(ref) ?? []), entry]);
        }
        const adopted = new Set<number>();
        /** The kept rows the operator changed that stand for the sample's (`standsFor`): theirs, and still known for the next add. */
        const standing = new Set<number>();
        /** Files a row taken back still names: the sample's again, binned with it on the next removal. */
        const adoptedFiles = new Set<string>();
        /** The rows this add took back (`<table id>\u0000<key>`), each marked when it came back as a part: none of their parts is written. */
        const takenBack = new Map<string, boolean>();
        /**
         * The labels of rows that were there before this add: taken back, standing for the sample's, or another app's
         * sample row. They may have moved on since (an order that is paid by now), so a row that hangs on one may be
         * refused where the sample's own would not be: it is left out then, and never stops the add.
         */
        const thereBefore = new Set<string>();
        /** The labels of rows left out under a parent taken back that were not taken back themselves (changed, or gone). */
        const leftOut = new Set<string>(pass.leftOut ?? []);
        /** The kept rows that are part of a row (`partLinks`), by `<parent table id>\u0000<key>`: read once, on the first take-back. */
        const tied = new Map<string, { entry: LedgerRow; ref: string; table: ResolvedTable; row: Row; ofParts: boolean }[]>();
        let tiedRead = false;
        const tiedTo = async (parent: string, key: unknown) => {
          if (!tiedRead) {
            tiedRead = true;
            for (const [ref, kept] of keptByTable) {
              const table = safeTable(view, names[ref] ?? ref);
              const links = table === null ? [] : partLinks(view, table);
              if (table === null || links.length === 0) continue;
              for (const entry of kept) {
                const row = await fetchByPk(db, table, JSON.parse(entry.pk) as Row);
                if (row === undefined) continue;
                for (const link of links) {
                  const via = row[link.via];
                  if (via === null || via === undefined) continue;
                  const at = `${link.parent}\u0000${String(via)}`;
                  tied.set(at, [...(tied.get(at) ?? []), { entry, ref, table, row, ofParts: link.ofParts }]);
                }
              }
            }
          }
          return tied.get(`${parent}\u0000${String(key)}`) ?? [];
        };
        /*
         * A kept row, taken back as it reads now: its entry is re-hashed
         * (the same over the columns it had) and the rows after it point at
         * it by its label. Its parts (a document's lines, a terms version's
         * clauses, a line's chosen options) come back with it, each while it
         * reads as the sample wrote it: a document keeps the lines it has,
         * and the sample writes none under it (below), whatever its own lines
         * read as today — in another locale, on another day.
         */
        const takeBack = async (entry: LedgerRow, current: Row, ref: string, resolved: ResolvedTable, label: string | null, asPart = false): Promise<void> => {
          adopted.add(entry.seq);
          const key = Object.fromEntries(resolved.primaryKey.map((column) => [column, current[column]]));
          const single = resolved.primaryKey.length === 1 ? current[resolved.primaryKey[0]!] : undefined;
          if (label !== null) {
            labels.set(label, single ?? key);
            thereBefore.add(label);
          }
          // Hashed as it reads now, so recorded as every entry this add writes: dates as days.
          const { rowHash, colHashes } = hashRow(current, resolved);
          await db
            .updateTable(ledger as never)
            .set({
              table_ref: ref,
              row_hash: rowHash,
              col_hashes: JSON.stringify({ ...colHashes, [LEDGER_DATES_AS_DAYS]: '1' }),
              created_at: now,
            } as never)
            .where('seq' as never, '=', entry.seq as never)
            .execute();
          if ((tableRulesFor({ view, table: resolved })?.ownRollups?.length ?? 0) > 0) {
            const bucket = totals.get(ref) ?? { target: { connectionId, view, table: resolved, db, dialect: handle.dialect }, rows: [] as { seq: number; key: Row; record: Row }[] };
            bucket.rows.push({ seq: entry.seq, key, record: current });
            totals.set(ref, bucket);
          }
          for (const value of Object.values(current)) if (isId(value, 'file')) adoptedFiles.add(value as string);
          counts[ref] = (counts[ref] ?? 0) + 1;
          if (single === undefined || single === null) return;
          const part = asPart || lockTied(resolved, current);
          takenBack.set(`${resolved.id}\u0000${String(single)}`, part);
          for (const child of await tiedTo(resolved.id, single)) {
            if (child.ofParts && !part) continue;
            if (!adopted.has(child.entry.seq) && unchangedSince(child.entry, child.row, child.table, handle.dialect)) {
              await takeBack(child.entry, child.row, child.ref, child.table, child.entry.label, true);
            }
          }
        };
        /*
         * The operator's own row, kept by an earlier removal because they
         * changed it, standing for the sample's row that could only clash
         * with it: the sample's is left out, and the rows after it name
         * theirs. Nothing is written to it but its totals, which count the
         * sample's rows from here on; it is not on the list, and stays when
         * the sample goes.
         */
        const standsFor = (entry: LedgerRow, current: Row, ref: string, resolved: ResolvedTable, label: string | null): void => {
          standing.add(entry.seq);
          const key = Object.fromEntries(resolved.primaryKey.map((column) => [column, current[column]]));
          const single = resolved.primaryKey.length === 1 ? current[resolved.primaryKey[0]!] : undefined;
          if (label !== null) {
            labels.set(label, single ?? key);
            thereBefore.add(label);
          }
          // The lines of a document of theirs are theirs: the sample writes none under it.
          if (single !== undefined && lockTied(resolved, current)) takenBack.set(`${resolved.id}\u0000${String(single)}`, true);
          if ((tableRulesFor({ view, table: resolved })?.ownRollups?.length ?? 0) > 0) {
            const bucket = totals.get(ref) ?? { target: { connectionId, view, table: resolved, db, dialect: handle.dialect }, rows: [] as { seq: number; key: Row; record: Row }[] };
            bucket.rows.push({ seq: entry.seq, key, record: current });
            totals.set(ref, bucket);
          }
        };
        // Kept entries hold their seq; new ones count on from the last.
        let seq = entries.reduce((max, entry) => Math.max(max, entry.seq), 0);
        /** The rows taken from another app's sample (`<table id>\u0000<key>`): their parts are taken with them, or left out. */
        const sharedIn = new Set<string>();
        /*
         * Another app's sample row, taken as this app's own: entered in this
         * ledger as it reads now, and named by its label for the rows after
         * it. The row is not written to, and its files stay the other app's.
         * Whether it is the same row was decided by the caller.
         */
        const takeShared = async (current: Row, ref: string, resolved: ResolvedTable, label: string): Promise<void> => {
          const key = Object.fromEntries(resolved.primaryKey.map((column) => [column, current[column]]));
          const single = resolved.primaryKey.length === 1 ? current[resolved.primaryKey[0]!] : undefined;
          labels.set(label, single ?? key);
          thereBefore.add(label);
          const { rowHash, colHashes } = hashRow(current, resolved);
          seq += 1;
          await db
            .insertInto(ledger as never)
            .values({
              seq,
              table_ref: ref,
              pk: canonicalJson(key),
              label,
              row_hash: rowHash,
              col_hashes: JSON.stringify({ ...colHashes, [LEDGER_DATES_AS_DAYS]: '1' }),
              created_at: now,
            } as never)
            .execute();
          counts[ref] = (counts[ref] ?? 0) + 1;
          if (single === undefined || single === null) return;
          const at = `${resolved.id}\u0000${String(single)}`;
          sharedIn.add(at);
          // As a record taken back: the sample writes no part under it. Its parts are taken with it, below.
          takenBack.set(at, lockTied(resolved, current));
        };
        /** The other app's row a bundle row names, when it is the same row: still as that sample wrote it, and holding what this one would write. */
        const sameRowOf = async (identity: string | null, values: Row, resolved: ResolvedTable, asPart: boolean): Promise<Row | null> => {
          // The first lister's entry whose row still reads as that ledger recorded it and holds what this row gives.
          for (const lent of identity === null ? [] : (lentBy.get(identity) ?? [])) {
            const key = entryKey(lent);
            const current = key === null ? undefined : await fetchByPk(db, resolved, key);
            if (current === undefined || !unchangedSince(lent, current, resolved, handle.dialect) || !holdsWhat(values, current, resolved)) continue;
            // A part comes only with its record.
            if (!asPart && isPart(view, resolved, current)) continue;
            return current;
          }
          return null;
        };
        /** The labels of the file's rows whose turn has not come. */
        const ahead = new Set(bundle.tables.flatMap((table) => table.rows.flatMap((row) => (typeof row['@label'] === 'string' ? [row['@label']] : []))));
        /** The links that wait for a row further down, by its label. A row left out leaves them empty. */
        const waiting = new Map<string, WaitingLink[]>();
        /** The labels of the rows this add wrote itself. */
        const written = new Set<string>();
        /*
         * A row that waited for the one just put in takes its link now, before
         * anything after it reads it. It is judged as a new row is, whole, with
         * the link: the same conditions, and what follows from it (a formula, a
         * copy) worked out again. A row the operator had kept may no longer
         * suit it (their mandate, of another member): then the link stays empty.
         */
        const takeLinks = async (label: string): Promise<void> => {
          const links = waiting.get(label);
          waiting.delete(label);
          if (links === undefined || !labels.has(label)) return;
          for (const { column, row, ref, target: at, seq: entry } of links) {
            const { table: resolved } = at;
            const given = Object.fromEntries(Object.entries(row.good).filter(([name, value]) => value !== null || row.given.has(name)));
            const asked = keysAsText({ ...given, [column]: labels.get(label) }, { [column]: { '@ref': label } }, resolved);
            const checked = await writes.check('create', at, context, [asked], { capacity: 'unchecked', quote: true, stored: [row.stored], fillsHeldRow: true });
            const good = checked.rows[0] as Row | null | undefined;
            if (good === null || good === undefined) {
              if (!written.has(label)) {
                deps.warn?.({ app: app.key, connectionId, table: ref, column }, `sample data: "${ref}.${column}" stays empty, since the row already there does not suit it`);
                continue;
              }
              throw new ValidationFailedError(`A sample row for "${ref}" was refused.`, { reason: 'SAMPLE_ROW_REFUSED', table: ref, issues: checked.issues[0] });
            }
            const moved = Object.entries(good).filter(([name, value]) => {
              if (resolved.primaryKey.includes(name)) return false;
              const logicalType = resolved.columns.get(name)?.logicalType;
              return logicalType !== undefined && (name === column || normaliseValue(value, logicalType) !== normaliseValue(row.good[name] ?? null, logicalType));
            });
            const before = (await fetchByPk(db, resolved, row.key)) ?? row.stored;
            try {
              await updateRows(db, handle.dialect, resolved, Object.fromEntries(moved) as never, row.key);
            } catch (error) {
              if (isUniqueViolation(error)) throw sampleClash(ref, [{ column, value: asked[column] }]);
              throw error;
            }
            Object.assign(row.good, Object.fromEntries(moved));
            // The same object the totals are settled from: a total that is added up through this link counts the row now.
            Object.assign(row.stored, (await fetchByPk(db, resolved, row.key)) ?? {});
            await writes.settle('update', at, [{ record: row.stored, before }], { judged: true });
            Object.assign(row.stored, (await fetchByPk(db, resolved, row.key)) ?? {});
            markStale(resolved, ref);
            const { rowHash, colHashes } = hashRow(row.stored, resolved);
            await db
              .updateTable(ledger as never)
              .set({ row_hash: rowHash, col_hashes: JSON.stringify({ ...colHashes, [LEDGER_DATES_AS_DAYS]: '1' }) } as never)
              .where('seq' as never, '=', entry as never)
              .execute();
          }
        };
        let done = 0;
        /**
         * The tables whose totals have moved since they were last settled: one just written, and each one a table just
         * written adds up into, however far above. The rest stand as they were, and settling all of them before every
         * table took a sample of two thousand rows two minutes.
         */
        const stale = new Set<string>();
        /** The totals of some rows, a few at a time: everybody else waits on this thread, and on SQLite for its writes. */
        const settleInSteps = async (parent: WriteTarget, rows: readonly { record: Row }[]): Promise<void> => {
          for (let i = 0; i < rows.length; i += 25) {
            await writes.settle('create', parent, rows.slice(i, i + 25).map((row) => ({ record: row.record, before: null })));
            await giveWay();
          }
        };
        const refOf = new Map(Object.entries(names).map(([ref, real]) => [safeTable(view, real)?.id, ref]));
        const markStale = (table: ResolvedTable, ref: string, seen = new Set<string>()): void => {
          if (seen.has(table.id)) return;
          seen.add(table.id);
          stale.add(ref);
          for (const rollup of tableRulesFor({ view, table })?.rollupsInto ?? []) {
            const parent = safeTable(view, rollup.parent);
            if (parent !== null) markStale(parent, refOf.get(parent.id) ?? parent.id, seen);
          }
        };
        for (const table of bundle.tables) {
          // A shared table already holding real rows keeps these tables' sample rows out.
          if (skipped.has(table.ref)) continue;
          /*
           * The totals so far, before the next table: its rows may copy one
           * (a stage of a quote copies the quote's subtotal), and a copy
           * reads the row as it stands. Settled again at the end, once
           * every child row is in.
           */
          for (const [ref, { target: parent, rows }] of totals) {
            if (!stale.has(ref)) continue;
            await settleInSteps(parent, rows);
          }
          stale.clear();
          // The first open times this table's rows are timed on, read with the rows written so far (hours, closures) in.
          const own = safeTable(view, names[table.ref] ?? table.ref);
          for (const ask of slotAsks({ ...bundle, tables: [table] })) {
            const earliest = now + isoDurationMs(ask.duration);
            /*
             * A row the last removal kept, and that is taken back as it is:
             * it already holds its time, and the placer counts it there. It
             * takes no second time (its place kept in the queue, empty).
             */
            const label = typeof ask.row['@label'] === 'string' ? ask.row['@label'] : null;
            const identity = own === null ? null : identityOf(table.ref, label, ask.row as Row, own);
            const kept = identity === null ? undefined : keptBy.get(identity);
            if (kept !== undefined && own !== null) {
              const current = await fetchByPk(db, own, JSON.parse(kept.pk) as Row);
              if (current !== undefined && unchangedSince(kept, current, own, handle.dialect) && !isPart(view, own, current)) {
                const key = slotKey(ask.table, earliest);
                slotTimes.set(key, [...(slotTimes.get(key) ?? []), null]);
                continue;
              }
            }
            let placer = placers.get(ask.table);
            if (placer === undefined) {
              const on = safeTable(view, names[ask.table] ?? ask.table);
              placer = on === null ? null : await slotPlacer({ connectionId, view, table: on, db, dialect: handle.dialect }, timeZone, now);
              placers.set(ask.table, placer);
            }
            const key = slotKey(ask.table, earliest);
            slotTimes.set(key, [...(slotTimes.get(key) ?? []), placer === null ? null : await placer.place(earliest, ask.row)]);
          }
          const resolved = view.table(names[table.ref] ?? table.ref);
          const target = { connectionId, view, table: resolved, db, dialect: handle.dialect };
          markStale(resolved, table.ref);
          /*
           * A table that keeps totals is settled once its rows are in. In an
           * owner's own bundle that covers every total: the rows that feed one
           * come with the row that keeps it. A section's rows may feed a total
           * kept by a row that is NOT in the section (a take of the add-on's
           * own item), so there the feeding rows are settled too.
           */
          const feeds = pass.section === undefined ? [] : (tableRulesFor({ view, table: resolved })?.rollupsInto ?? []);
          const keepsTotals = (tableRulesFor({ view, table: resolved })?.ownRollups?.length ?? 0) > 0 || feeds.length > 0;
          /** The label of the row before this one: whatever became of it, the links that wait for it are seen to before the next. */
          let before: string | null = null;
          for (const row of table.rows) {
            if (before !== null) await takeLinks(before);
            before = typeof row['@label'] === 'string' ? row['@label'] : null;
            if (before !== null) ahead.delete(before);
            const waits: { column: string; label: string }[] = [];
            const ctx: ResolveContext = {
              now,
              timeZone,
              locale: opts.locale,
              labels,
              assets: fileIds,
              weekAnchor: bundle.weekAnchor,
              slotTimes,
              tableRef,
              people: staff.ids,
              rules: shippedRules,
              noRule,
              waits: (column, named) => ahead.has(named) && resolved.columns.get(column)?.nullable === true && waits.push({ column, label: named }) > 0,
            };
            const chosen = chooseSampleRow(row, ctx);
            // Its `@byClock` set left it out: a payment for a visit that has not happened yet.
            if (chosen === null) {
              done += 1;
              continue;
            }
            /*
             * A row that points at one left out goes too: it hung off a line
             * the record no longer has as the sample wrote it. Read from the
             * columns it would be written with (a branch not chosen does not
             * count), and it still takes its place in the slot-time queues.
             */
            const pointsAtLeftOut = Object.entries(chosen).some(([column, value]) => !ROW_DIRECTIVES.has(column) && refsIn(value).some((named) => leftOut.has(named)));
            if (leftOut.size > 0 && pointsAtLeftOut) {
              releaseSlots(chosen, ctx);
              if (typeof row['@label'] === 'string') leftOut.add(row['@label']);
              done += 1;
              continue;
            }
            const resolvedRow = resolveValues(chosen, ctx);
            const values = keysAsText(spellInstants(resolvedRow, resolved), chosen, resolved);
            const label = typeof row['@label'] === 'string' ? row['@label'] : null;
            // A part of a row this add took back: that row came back with the parts it has.
            const underTakenBack = partLinks(view, resolved).some((link) => {
              const key = values[link.via];
              const parentIsPart = key === null || key === undefined ? undefined : takenBack.get(`${link.parent}\u0000${String(key)}`);
              return parentIsPart !== undefined && (!link.ofParts || parentIsPart);
            });
            if (underTakenBack) {
              // Under a record taken from another app's sample, its part is taken the same way when it is the same row.
              const underShared = partLinks(view, resolved).some((link) => values[link.via] !== null && values[link.via] !== undefined && sharedIn.has(`${link.parent}\u0000${String(values[link.via])}`));
              const part = underShared && label !== null && !has(label) ? await sameRowOf(identityOf(table.ref, label, values, resolved), values, resolved, true) : null;
              if (part !== null && label !== null) await takeShared(part, table.ref, resolved, label);
              else if (label !== null && !has(label)) leftOut.add(label);
              done += 1;
              continue;
            }
            /*
             * The row the last removal kept, taken back rather than written
             * again — only while it reads as the sample wrote it. It keeps
             * its own links: one to a kept parent the operator changed still
             * names that parent, not the fresh copy. What the hash cannot
             * tell apart is a row of the operator's that is identical in
             * every column AND took the kept row's key after it was deleted
             * (SQLite reuses the highest rowid). A part (a line, its options)
             * is not taken back on its own: its record did not come back (it
             * would have brought the part with it), so the part stays with
             * the record the operator kept, and the sample writes its own
             * under the fresh copy.
             */
            const identity = identityOf(table.ref, label, values, resolved);
            const keptEntry = identity === null ? undefined : keptBy.get(identity);
            if (keptEntry !== undefined && !adopted.has(keptEntry.seq)) {
              keptBy.delete(identity!);
              const current = await fetchByPk(db, resolved, JSON.parse(keptEntry.pk) as Row);
              if (current !== undefined && unchangedSince(keptEntry, current, resolved, handle.dialect) && !isPart(view, resolved, current)) {
                await takeBack(keptEntry, current, table.ref, resolved, label);
                done += 1;
                continue;
              }
              /*
               * The operator changed it, and the sample names its very key: their row stands for the sample's, which
               * is left out (it could only clash), and the rows after it point at theirs, as a row only for an empty
               * table does. Adding the sample again after a removal that kept it would otherwise stop at that key.
               */
              if (current !== undefined && resolved.primaryKey.some((column) => values[column] !== undefined && values[column] !== null)) {
                standsFor(keptEntry, current, table.ref, resolved, label);
                done += 1;
                continue;
              }
            }
            /*
             * The same row, already put there by another installed app's
             * sample (a menu two apps share; a copy beside its original):
             * taken as this app's own, never written twice.
             */
            if (label !== null && !has(label)) {
              const same = await sameRowOf(identity, values, resolved, false);
              if (same !== null) {
                await takeShared(same, table.ref, resolved, label);
                takenShared += 1;
                done += 1;
                continue;
              }
            }
            /*
             * A row only for an empty table — the app's one settings row — is
             * left out when the operator already has one; the rows after it
             * point at theirs, which the sample never takes as its own.
             */
            if (row['@onlyIfEmpty'] === true) {
              // The settings row as every reader takes it: the first by key (`crud/settings-row.ts`).
              const existing = await settingsRow(db, resolved.id);
              if (existing !== undefined) {
                const key = Object.fromEntries(resolved.primaryKey.map((column) => [column, existing[column]]));
                const named = row['@label'];
                if (typeof named === 'string') labels.set(named, resolved.primaryKey.length === 1 ? existing[resolved.primaryKey[0]!] : key);
                /*
                 * `@fillEmpty`: the row that is there takes the sample's values where it holds none — never over
                 * a value. What was written is entered by column, so the removal empties again what nobody changed.
                 */
                if (row['@fillEmpty'] === true) {
                  // Held and read again: a value somebody is typing in this very second is theirs, too.
                  const held = await heldByKey(db, handle.dialect, resolved, key);
                  const empty =
                    held === undefined
                      ? []
                      : Object.keys(values).filter((column) => !resolved.primaryKey.includes(column) && resolved.columns.has(column) && values[column] !== null && values[column] !== undefined && (held[column] === null || held[column] === undefined));
                  if (empty.length > 0) {
                    const checked = await writes.check('create', target, context, [values], { capacity: 'unchecked', fillsHeldRow: true });
                    const good = checked.rows[0];
                    if (good === null || good === undefined) {
                      throw new ValidationFailedError(`A sample row for "${table.ref}" was refused.`, { reason: 'SAMPLE_ROW_REFUSED', table: table.ref, issues: checked.issues[0] });
                    }
                    await updateRows(db, handle.dialect, resolved, Object.fromEntries(empty.map((column) => [column, (good as Row)[column]])) as never, key);
                    const filled = (await fetchByPk(db, resolved, key)) as Row;
                    const { colHashes } = hashRow(filled, resolved);
                    seq += 1;
                    await db
                      .insertInto(ledger as never)
                      .values({ seq, table_ref: `${FILLED_PREFIX}${table.ref}`, pk: canonicalJson(key), label: null, row_hash: '', col_hashes: JSON.stringify({ ...Object.fromEntries(empty.map((column) => [column, colHashes[column]])), [LEDGER_DATES_AS_DAYS]: '1' }), created_at: now } as never)
                      .execute();
                  }
                }
                done += 1;
                continue;
              }
            }
            if (resolved.primaryKey.some((column) => values[column] !== undefined)) explicitKeys.add(resolved.name);
            // A shared link's code the sample gives is printed in the app's package for anyone to
            // read: every sample row's link is made here, like a person's create (`empty-code`).
            // So is a code no staff member reads: it is such a link's whether or not an entry claims by it.
            for (const column of shareCodeColumns(app.manifest.kind === 'app' ? (app.manifest.publicAccess ?? []) : [], table.ref, codeSchemaOf(app.manifest.requiredSchema?.tables ?? []))) delete values[column];
            /*
             * A code or a running number the table already holds — a row
             * kept from an earlier add, or one of the operator's own — is
             * left for Adminium to decide, as it would be on a person's
             * create: the sample's own spelling is a nicety, a clash a refusal.
             */
            const rules = tableRulesFor({ view, table: resolved });
            for (const decided of [...(rules?.codes ?? []), ...(rules?.sequences ?? [])]) {
              const value = values[decided.column];
              if (value === undefined || value === null) continue;
              const taken = await db
                .selectFrom(resolved.id as never)
                .select(sql`1`.as('taken'))
                .where(sql.ref(decided.column), '=', value as never)
                .executeTakeFirst();
              if (taken !== undefined) {
                delete values[decided.column];
                // The number as people read it ("PO-1001") is written from its running number: decided again with it.
                const written = (decided as { format?: { column: string } }).format?.column;
                if (written !== undefined) delete values[written];
              }
            }
            /*
             * Any other one-of-a-kind value the table already holds — in one
             * column, or in several together — is in one of the operator's
             * own records. One the last removal kept because they changed it
             * stands for the sample's row (`standsFor`). In any other (their
             * Monday opening hours, a day they already closed) the sample
             * never overwrites it and never guesses around it, it stops —
             * with the table, the columns and the values named, not the
             * database's own words. Nothing of the add is kept (it is one
             * transaction).
             */
            let stands = false;
            for (const columns of uniqueSetsOf(resolved)) {
              if (columns.some((column) => values[column] === undefined || values[column] === null)) continue;
              let query = db.selectFrom(resolved.id as never).selectAll();
              for (const column of columns) {
                const bound = bindWriteValue(resolved.columns.get(column)!, values[column], handle.dialect);
                query = query.where(sql.ref(column), '=', (handle.dialect === 'sqlite' && typeof bound === 'boolean' ? Number(bound) : bound) as never);
              }
              const holder = (await query.executeTakeFirst()) as Row | undefined;
              if (holder === undefined) continue;
              const held = keyIdOf(resolved, holder);
              const entry = held === null ? undefined : (keptByTable.get(table.ref) ?? []).find((one) => !adopted.has(one.seq) && keyIdOf(resolved, entryKey(one)) === held);
              if (entry === undefined) throw sampleClash(table.ref, columns.map((column) => ({ column, value: values[column] })));
              standsFor(entry, holder, table.ref, resolved, label);
              stands = true;
              break;
            }
            if (stands) {
              done += 1;
              continue;
            }
            /*
             * A key Adminium makes (an add-on's `id` or `uuid` key) that the
             * row does not name: a new uuid, as every other row Adminium
             * writes into such a table is given. Made here, after the row's
             * identity was read and after the keys it names were counted, so
             * a made key is never taken for one the sample chose.
             */
            const mintedKey = minted.get(table.ref);
            if (
              mintedKey !== undefined &&
              resolved.primaryKey.length === 1 &&
              resolved.primaryKey[0] === mintedKey &&
              MINTED_KEY_TYPES.has(resolved.columns.get(mintedKey)?.logicalType ?? '') &&
              (values[mintedKey] === undefined || values[mintedKey] === null)
            ) {
              values[mintedKey] = randomUUID();
            }
            // Sample data is history the operator asked for, not bookings to judge.
            const under = Object.entries(chosen).flatMap(([column, value]) => (ROW_DIRECTIVES.has(column) ? [] : refsIn(value))).find((named) => thereBefore.has(named));
            const notTaken = (issues: unknown): void => {
              deps.warn?.({ app: app.key, connectionId, table: table.ref, under, issues }, `sample data: a row for "${table.ref}" is left out, since the record already there does not take it`);
              if (label !== null) leftOut.add(label);
              done += 1;
            };
            const checked = await writes.check('create', target, context, [values], { capacity: 'unchecked' }).catch((error: unknown) => {
              if (under !== undefined && error instanceof AppError) return { rows: [null], issues: [error.message] };
              throw error;
            });
            const good = checked.rows[0];
            if (good === null || good === undefined) {
              if (under !== undefined) {
                notTaken(checked.issues[0]);
                continue;
              }
              throw new ValidationFailedError(`A sample row for "${table.ref}" was refused.`, {
                reason: 'SAMPLE_ROW_REFUSED',
                table: table.ref,
                issues: checked.issues[0],
              });
            }
            // An image an earlier row already owns: this row is written with a copy of its own.
            for (const [column, value] of Object.entries(good)) {
              if (typeof value !== 'string' || !sampleFileIds.has(value)) continue;
              if (owned.has(value)) good[column] = await copyFor(value);
              else owned.add(value);
            }
            let stored: Row;
            try {
              stored = await insertRow(db, handle.dialect, resolved, good);
            } catch (error) {
              // Its parent's state takes no such row, which is asked before the row is written (`judgeParents`).
              if (under !== undefined && error instanceof RecordLocked && refusedByParent(error, resolved)) {
                notTaken(error.message);
                continue;
              }
              // A unique rule the check above cannot see (over part of the rows, or an expression).
              if (isUniqueViolation(error)) throw sampleClash(table.ref, []);
              throw error;
            }
            const key = Object.fromEntries(resolved.primaryKey.map((column) => [column, stored[column]]));
            // What names a row gone since, under the number this one got, is not the sample's: listed as its own, a receipt would go with it. (Once the file has rows of its own in a table, one there that names this row may be its.)
            filled.add(resolved.id);
            const posts = postingScope(tableRulesFor(target));
            await setAsideForNew(db, handle.dialect, view, { ref: storedTableRef(refIndex, resolved.id), keys: madeKeys(resolved, [good], [stored]), receipts: posts !== null, lines: (posts?.asLine.length ?? 0) > 0, except: filled });
            if (label !== null) {
              labels.set(label, resolved.primaryKey.length === 1 ? stored[resolved.primaryKey[0]!] : key);
              written.add(label);
            }
            // A picture the row names is the row's own from here on: only a file attached to its row is shown to visitors.
            for (const value of Object.values(good)) {
              if (typeof value === 'string' && (sampleFileIds.has(value) || copies.includes(value))) {
                await files.attach(value, { connectionId, table: resolved.id, pk: key, label: pkLabel(resolved, key) }, now);
              }
            }
            const { rowHash, colHashes } = hashRow(stored, resolved);
            seq += 1;
            if (keepsTotals) {
              const bucket = totals.get(table.ref) ?? { target, rows: [] as { seq: number; key: Row; record: Row }[] };
              bucket.rows.push({ seq, key, record: stored });
              totals.set(table.ref, bucket);
            }
            await db
              .insertInto(ledger as never)
              .values({
                seq,
                table_ref: table.ref,
                pk: canonicalJson(key),
                label,
                row_hash: rowHash,
                col_hashes: JSON.stringify({ ...colHashes, [LEDGER_DATES_AS_DAYS]: '1' }),
                created_at: now,
              } as never)
              .execute();
            counts[table.ref] = (counts[table.ref] ?? 0) + 1;
            const waiter = { good: { ...(good as Row) }, stored, key, given: new Set(Object.keys(values)) };
            for (const link of waits) waiting.set(link.label, [...(waiting.get(link.label) ?? []), { column: link.column, row: waiter, ref: table.ref, target, seq }]);
            // A move names a row this add wrote; so does a sample quiz's key (its form).
            // A section's rows are kept by number too: a posting refused after them takes them out again.
            if (moves.length > 0 || quizKeysFile !== undefined || pass.section !== undefined) wrote.push({ ref: table.ref, label, table: resolved, key, seq });
            added.push({ table: resolved, key });
            done += 1;
            await giveWay();
            if (done % 25 === 0) opts.progress?.(20 + Math.round((done / total) * 70), `Wrote ${String(done)} of ${String(total)}`);
          }
          if (before !== null) await takeLinks(before);
        }
        /*
         * Totals last, from every child row: the rows went in one at a time
         * and nothing settled them (a payment's visit, a visit's balance).
         * Each settled row is hashed again as it now stands, or its removal
         * would take the new total for an edit and keep the row.
         */
        for (const { target, rows } of totals.values()) {
          await settleInSteps(target, rows);
        }
        // Hashed only once every total is settled: a line's settle climbs into its order, after the order's own.
        for (const [ref, { target, rows }] of totals) {
          for (const row of rows) {
            const now = (await fetchByPk(db, target.table, row.key)) ?? row.record;
            const { rowHash, colHashes } = hashRow(now, target.table);
            await giveWay();
            await db
              .updateTable(ledger as never)
              .set({ row_hash: rowHash, col_hashes: JSON.stringify({ ...colHashes, [LEDGER_DATES_AS_DAYS]: '1' }) } as never)
              .where('seq' as never, '=', row.seq as never)
              .where('table_ref' as never, '=', ref as never)
              .execute();
          }
        }
        /*
         * A total a section row fed is kept by a row of another list (the
         * add-on's own sample): recorded again there as it now stands, or that
         * list's removal would take the new total for somebody's edit.
         */
        if (pass.section !== undefined) {
          for (const { target, rows } of totals.values()) {
            for (const rollup of tableRulesFor({ view, table: target.table })?.rollupsInto ?? []) {
              const parent = safeTable(view, rollup.parent);
              if (parent === null) continue;
              for (const key of new Set(rows.map((row) => row.record[rollup.via]).filter((value) => value !== null && value !== undefined))) {
                const kept = await fetchByPk(db, parent, { [rollup.parentKey]: key });
                if (kept !== undefined) await rehashSampleRow(deps.meta, { connectionId, db, dialect: handle.dialect, table: parent }, { [rollup.parentKey]: kept[rollup.parentKey] });
              }
            }
          }
        }
        // A kept row not taken back stays the operator's, and leaves the ledger; one that stands for the sample's is known
        // by it for the next add, which would clash with it again.
        const forgotten = entries
          .filter((entry) => entry.table_ref.startsWith(KEPT_PREFIX) && !adopted.has(entry.seq) && !standing.has(entry.seq) && pass.owns(entry.table_ref.slice(KEPT_PREFIX.length)))
          .map((entry) => entry.seq);
        for (let i = 0; i < forgotten.length; i += 500) {
          await db
            .deleteFrom(ledger as never)
            .where('seq' as never, 'in', forgotten.slice(i, i + 500) as never)
            .execute();
        }
        reused = adopted.size + takenShared;
        // A section none of whose rows went in (each left out) keeps none of its files: it is tried again, files and all, later.
        unused = pass.section !== undefined && reused === 0 && Object.values(counts).every((n) => n === 0);
        /** A file's entry: a section's says whose, so the section's removal takes it with its rows. */
        const fileKey = (id: string): string => canonicalJson(pass.section === undefined ? { id } : { id, section: pass.section });
        for (const id of unused ? [] : adoptedFiles) {
          const file = await files.findById(id);
          if (file === null || file.deletedAt !== null || file.entityConnectionId !== connectionId) continue;
          seq += 1;
          await db
            .insertInto(ledger as never)
            .values({
              seq,
              table_ref: FILE_REF,
              pk: fileKey(id),
              label: null,
              row_hash: '',
              col_hashes: '{}',
              created_at: now,
            } as never)
            .execute();
        }
        // The copies made for the rows after an image's first: removed with the sample, like the images.
        for (const id of unused ? [] : copies) {
          seq += 1;
          await db
            .insertInto(ledger as never)
            .values({
              seq,
              table_ref: FILE_REF,
              pk: fileKey(id),
              label: null,
              row_hash: '',
              col_hashes: '{}',
              created_at: now,
            } as never)
            .execute();
        }
        for (const [label, id] of unused ? [] : fileIds) {
          seq += 1;
          await db
            .insertInto(ledger as never)
            .values({
              seq,
              table_ref: FILE_REF,
              pk: fileKey(id),
              label,
              row_hash: '',
              col_hashes: '{}',
              created_at: now,
            } as never)
            .execute();
        }
        // The people and teams made just now: the removal takes away what is listed here, and nobody else.
        for (const made of [...staff.people.map((one) => ({ ...one, ref: PERSON_REF })), ...staff.teams.map((one) => ({ ...one, ref: TEAM_REF }))]) {
          seq += 1;
          await db
            .insertInto(ledger as never)
            .values({ seq, table_ref: made.ref, pk: canonicalJson({ id: made.id }), label: made.label, row_hash: '', col_hashes: '{}', created_at: now } as never)
            .execute();
        }
      });

      committed = true;
      if (unused) for (const id of [...fileIds.values(), ...copies]) await files.markDeleted(id).catch(() => undefined);
      if (pass.section !== undefined && !unused && quizKeysFile !== undefined) {
        const addOn = await liveAddOn(app, connectionId, pass.section);
        if (addOn !== null) {
          await keepSampleQuizKeys({
            meta: deps.meta,
            connectionId,
            app,
            readFile: (key, version, path) => appFiles.readVerifiedFile(key, version, path),
            addOn,
            wrote,
            readRow: async (table, key) => (await fetchByPk(asDb(handle.db), table, key)) ?? null,
            warn: deps.warn,
          }).catch((err: unknown) => deps.warn?.({ app: app.key, addOn: pass.section, err }, 'sample quiz keys: not kept'));
        }
      }
      if (moves.length > 0 && pass.section !== undefined) {
        const posted = await makeMoves({ app, section: pass.section, moves, wrote, connectionId, handle, view, names, timeZone, refOf: (tableId) => storedTableRef(refIndex, tableId), opts, now });
        for (const [ref, n] of Object.entries(posted)) counts[ref] = (counts[ref] ?? 0) + n;
      }
      if (pass.section !== undefined && !unused) {
        const posted = await postSampleRows({ app, section: pass.section, moves, wrote, connectionId, handle, view, names, timeZone, refOf: (tableId) => storedTableRef(refIndex, tableId), opts, now });
        for (const [ref, n] of Object.entries(posted)) counts[ref] = (counts[ref] ?? 0) + n;
      }

      // A sample row is written with the number it was given (PO-1001): a series already counting is moved past it,
      // or the owner's next order would be handed a number the sample holds.
      // The rows are in by now: a counter that could not be moved here is moved when its series is next used, so this
      // never undoes the add.
      for (const table of bundle.tables) {
        if (skipped.has(table.ref)) continue;
        try {
          const resolved = view.table(names[table.ref] ?? table.ref);
          await countersPastTheTable(tableRulesFor({ view, table: resolved }), { db: asDb(handle.db), table: resolved, connectionId } as never, documentSequencesRepo(deps.meta));
        } catch {
          /* healed on the series' next use (`claimSequences`) */
        }
      }

      // A row that named its own key leaves an identity sequence behind it.
      if (handle.dialect === 'postgres') {
        for (const tableName of explicitKeys) {
          const resolved = view.table(tableName);
          // Only a counting key has a sequence; a uuid key has none (and no MAX).
          for (const column of resolved.primaryKey.filter((name) => INTEGER_TYPES.has(resolved.columns.get(name)?.logicalType ?? ''))) {
            await sql`SELECT setval(pg_get_serial_sequence(${`${resolved.schema}.${resolved.name}`}, ${column}), COALESCE((SELECT MAX(${sql.ref(column)}) FROM ${sql.table(`${resolved.schema}.${resolved.name}`)}), 0) + 1, false) WHERE pg_get_serial_sequence(${`${resolved.schema}.${resolved.name}`}, ${column}) IS NOT NULL`.execute(
              asDb(handle.db),
            );
          }
        }
      }
      // Told of the rows now they are in (the sample's members recorded as Adminium's own): never undoing the add.
      if (added.length > 0 && deps.onRowsAdded !== undefined) {
        await deps.onRowsAdded(connectionId, app.manifest, added).catch((error: unknown) => deps.warn?.({ err: error, app: app.key, connectionId }, 'sample data: what the added rows are told of could not be done'));
      }
      opts.progress?.(95, 'Written');

      await auditRepo(deps.meta).append({
        actorKind: 'user',
        actorId: opts.userId,
        actorLabel: opts.userLabel,
        category: 'app',
        action: 'app.sample-data.add',
        connectionId,
        changes: { after: { key: app.key, counts, reused, files: unused ? 0 : fileIds.size } },
      });
      await deps.publish?.(connectionId);
      return { counts, files: unused ? 0 : fileIds.size };
    } catch (error) {
      // After the commit the rows are in, and they name these people and files: a later step that failed (a counter
      // moved on, the audit entry, telling the open screens) takes neither away. The error is still said.
      if (!committed) {
        for (const id of [...fileIds.values(), ...copies]) await files.markDeleted(id).catch(() => undefined);
        await dropStaff(staff.people.map((one) => one.id), staff.teams.map((one) => one.id)).catch(() => undefined);
      }
      throw error;
    }
  }

  /**
   * The people and teams an app's sample brings (`sampleData.people`,
   * `.teams`), made in Adminium's own database before the rows that name
   * them. A person is a staff member with status `sample`: no password, so
   * no way in; never mailed; one of the app's own roles. A person the last
   * removal kept (a row of the operator's still names them) is taken back,
   * not made twice. An address somebody already has is left to them: the
   * sample person gets one of Adminium's own.
   */
  async function addPeople(app: SampleApp, listed: readonly LedgerRow[], userId: string | null, now: number): Promise<SampleStaff> {
    const sample = app.manifest.kind === 'app' ? app.manifest.sampleData : undefined;
    const people = sample?.people ?? [];
    if (people.length === 0) return NO_STAFF;
    const users = usersRepo(deps.meta);
    const roles = rolesRepo(deps.meta);
    const teams = teamsRepo(deps.meta);
    const ids = new Map<string, string>();
    const made: SampleStaff = { ids, people: [], teams: [] };
    try {
      const kept = new Map(listed.filter((row) => row.table_ref === PERSON_REF && row.label !== null).map((row) => [row.label as string, (JSON.parse(row.pk) as { id: string }).id]));
      await dropOrphans(app, new Set(listed.filter((row) => row.table_ref === PERSON_REF).map((row) => (JSON.parse(row.pk) as { id: string }).id)));
      for (const person of people) {
        const before = kept.get(person.key);
        const held = before === undefined ? null : await users.findById(before);
        if (held !== null && held.status === 'sample') {
          ids.set(person.key, held.id);
          continue;
        }
        // Never the address the manifest prints: that may be a real person's, who could then not be invited here.
        const own = `${person.key}.${app.key}@sample.invalid`;
        const email = (await users.findByEmail(own)) === null ? own : `${person.key}.${app.key}.${newId('usr').slice(-8).toLowerCase()}@sample.invalid`;
        const user = await users.create({ email, name: person.name, passwordHash: null, status: 'sample' }, now);
        made.people.push({ id: user.id, label: person.key });
        ids.set(person.key, user.id);
        const role = person.role === undefined ? null : await roles.findBySlug(roleSlugFor(app.key, person.role));
        if (role !== null) await roles.assignToUser(user.id, role.id, userId, now);
      }
      const keptTeams = new Map(listed.filter((row) => row.table_ref === TEAM_REF && row.label !== null).map((row) => [row.label as string, (JSON.parse(row.pk) as { id: string }).id]));
      const all = await teams.list();
      for (const team of sample?.teams ?? []) {
        const before = keptTeams.get(team.name);
        let id = before !== undefined && all.some((one) => one.id === before) ? before : undefined;
        if (id === undefined) {
          // A team of the operator's own keeps its name and its people: the sample's stands beside it.
          const taken = new Set(all.map((one) => one.name));
          const name = [team.name, `${team.name} (sample)`, `${team.name} (sample, ${app.key})`].find((candidate) => !taken.has(candidate)) ?? `${team.name} (${newId('usr').slice(-6)})`;
          const created = await teams.create(name, now);
          all.push(created);
          made.teams.push({ id: created.id, label: team.name });
          id = created.id;
        }
        for (const [key, lead] of [...(team.lead === undefined ? [] : [[team.lead, true] as const]), ...team.members.map((member) => [member, false] as const)]) {
          const member = ids.get(key);
          if (member !== undefined) await teams.setMember(id, member, lead, now);
        }
      }
      return made;
    } catch (error) {
      await dropStaff(made.people.map((one) => one.id), made.teams.map((one) => one.id)).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Sample people of this app that no list names: an add that stopped between
   * making them and entering them (a crash) left them behind, and nobody can
   * remove a sample person by hand. Found by the address only this code
   * gives, and taken away before the next add makes its own.
   */
  async function dropOrphans(app: SampleApp, listedIds: ReadonlySet<string>): Promise<void> {
    const mine = new RegExp(`^[a-z0-9_-]+\\.${app.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\.[a-z0-9]{1,12})?@sample\\.invalid$`);
    const orphans = (await usersRepo(deps.meta).list({ status: 'sample', limit: 500 })).filter((user) => !listedIds.has(user.id) && mine.test(user.email));
    await dropStaff(orphans.map((user) => user.id), []);
  }

  /** Take sample people and teams away again: their roles and team places go with them. */
  async function dropStaff(people: readonly string[], teams: readonly string[]): Promise<void> {
    for (const id of teams) await teamsRepo(deps.meta).delete(id);
    for (const id of people) {
      const user = await usersRepo(deps.meta).findById(id);
      // Only ever a sample person: an id that has become somebody real is not this code's to delete.
      if (user === null || user.status !== 'sample') continue;
      await deps.meta.db.deleteFrom('adminium_users').where('id', '=', id).execute();
    }
  }

  /**
   * The sample people a removal may not take: those a row that stays still
   * names — in any staff column of the connection's tables (a deal the
   * operator made and gave to a sample rep), or in a value of a row the
   * removal kept.
   */
  async function peopleStillNamed(handle: DataHandle, view: SnapshotView, ids: readonly string[], keptValues: ReadonlySet<unknown>, connectionId?: string): Promise<Set<string>> {
    const named = new Set(ids.filter((id) => keptValues.has(id)));
    if (ids.length === 0) return named;
    /** A column that could not be read says nothing: then everybody may still be named there, and nobody is taken away. */
    const everybody = () => {
      for (const id of ids) named.add(id);
    };
    const look = async (db: Kysely<SourceDatabase>, model: SnapshotView['model']): Promise<void> => {
      for (const table of model.tables) {
        for (const column of table.columns) {
          if (column.staff !== true) continue;
          try {
            const rows = await db.selectFrom(table.id as never).select(sql.ref(column.name).as('person')).distinct().where(sql.ref(column.name), 'in', ids as never).execute();
            for (const row of rows) named.add(String((row as { person: unknown }).person));
          } catch {
            everybody();
          }
        }
      }
    };
    await look(asDb(handle.db), view.model);
    // A sample person is a staff member of the whole server: a row of another connection may name them too.
    const others = await deps.meta.db.selectFrom('adminium_connections').select(['id']).execute();
    for (const other of others) {
      if (other.id === connectionId) continue;
      try {
        // Never read: Adminium knows of no staff column there, so of nothing that could name anybody.
        if ((await snapshotsRepo(deps.meta).latest(other.id)) === null) continue;
        const theirs = await viewFor(other.id);
        if (!theirs.model.tables.some((table) => table.columns.some((column) => column.staff === true))) continue;
        await look(asDb((await deps.manager.data(other.id)).db), theirs.model);
      } catch {
        everybody();
      }
    }
    return named;
  }

  return {
    /**
     * The app's list of sample rows on a database, made when there is none yet
     * (a rehearsal order, made before any sample data was added): its table name.
     */
    async ledgerFor(app: SampleApp, connectionId: string): Promise<string> {
      return ensureLedger(app, connectionId, await deps.manager.data(connectionId));
    },
    /** Whether this app's sample data was ever added here (and may since have been removed by a person). */
    async everAdded(app: SampleApp): Promise<boolean> {
      return app.connectionId !== null && (await ledgerRecord(app, app.connectionId)) !== undefined;
    },
    /** What is loaded now: counts per table and when it was added. */
    async status(app: SampleApp) {
      const offered = sampleFileOf(app.manifest) !== undefined;
      if (app.connectionId === null) return { offered, loaded: false, total: 0, addedAt: null, tables: [] };
      const ledger = await ledgerRecord(app, app.connectionId);
      if (ledger === undefined) return { offered, loaded: false, total: 0, addedAt: null, tables: [] };
      const handle = await deps.manager.data(app.connectionId);
      const listed = await ledgerRows(handle, ledger.tableName);
      // An entry whose table is gone (an add-on removed with its tables) is no sample row any more: not counted.
      const names = await sampleNames(app.connectionId, app.key, [...sectionKeysOf(app), ...prefixesIn(listed)]);
      const rows = listed.filter((row) => isSampleRow(row) && names[row.table_ref] !== undefined);
      const counts = new Map<string, number>();
      for (const row of rows) counts.set(row.table_ref, (counts.get(row.table_ref) ?? 0) + 1);
      const first = rows.reduce<number | null>((min, row) => {
        const at = Number(row.created_at);
        return min === null || at < min ? at : min;
      }, null);
      return {
        offered,
        loaded: rows.length > 0,
        total: rows.length,
        addedAt: first,
        tables: [...counts.entries()].map(([ref, count]) => ({ ref, count })),
      };
    },

    /** What an add would write, per table, without writing it. */
    async addPreview(app: SampleApp) {
      const bundle = await loadBundle(app);
      // The tables a shared table's real rows keep the sample out of are not written: not listed.
      const skipped = new Set<string>();
      if (app.connectionId !== null) {
        const handle = await deps.manager.data(app.connectionId);
        const names = await records.realNames(app.connectionId, app.key);
        if (app.manifest.kind === 'app' && app.manifest.sampleData?.skipWhenShared !== undefined) for (const ref of await skippedWhenShared(app, app.connectionId, handle, names)) skipped.add(ref);
        for (const ref of await skippedWhenFilled(bundle, handle, names)) skipped.add(ref);
      }
      const tables = bundle.tables.filter((table) => !skipped.has(table.ref));
      return {
        tables: tables.map((table) => ({ ref: table.ref, count: table.rows.length })),
        total: tables.reduce((sum, table) => sum + table.rows.length, 0),
        assets: Object.keys(bundle.assets).length,
      };
    },

    /**
     * Adds an owner's sample data: its own bundle, then — for an app — the
     * rows it ships for each add-on that is here for it, each section in a
     * transaction of its own (a section that fails leaves the app's own rows
     * in, and the other sections still go in: `SamplePartlyAddedError`). An
     * add-on's own add also brings in the sections that were waiting for its
     * sample.
     */
    async add(app: SampleApp, opts: AddOptions): Promise<SampleAdded> {
      const connectionId = await connectionOf(app);
      const bundle = await loadBundle(app);
      await refuseWhileRemoving(deps.meta, app);
      const status = await this.status(app);
      if (status.loaded) {
        throw new ConflictError(`"${app.key}" already has its sample data. Remove it first to add it again.`, 'CONFLICT');
      }
      const seeded = await seededLabels(app, connectionId, await deps.manager.data(connectionId));
      const done = await addPass(app, { bundle, owns: (ref) => !ref.includes(':'), labels: seeded.found, leftOut: seeded.gone }, opts);
      const counts = { ...done.counts };
      let files = done.files;
      const missing: MissingSection[] = [];
      for (const section of await sectionsFor(app, connectionId, missing)) {
        try {
          const added = await addPass(app, section, opts);
          for (const [ref, count] of Object.entries(added.counts)) counts[ref] = (counts[ref] ?? 0) + count;
          files += added.files;
        } catch (error) {
          missing.push(await missingOf(app, connectionId, section.section ?? '', error));
        }
      }
      // The sections of apps that named this add-on's sample and were waiting for it.
      if (app.manifest.kind === 'add-on') {
        for (const waiting of await sectionsWaitingFor(app, connectionId, missing)) {
          await addPass(waiting.app, waiting.pass, opts).catch((error: unknown) => missing.push({ app: waiting.app, addOn: { key: app.key, name: nameOf(app) }, error }));
        }
      }
      if (missing.length > 0) throw new SamplePartlyAddedError(app, missing, { counts, files });
      return { counts, files };
    },

    /**
     * What a removal would take and keep. Re-reads the database first: a
     * record made since the add may now point at a sample row.
     */
    async removePreview(app: SampleApp) {
      const connectionId = await connectionOf(app);
      const ledger = await ledgerRecord(app, connectionId);
      if (ledger === undefined) return { tables: [], kept: [], changed: [], tried: [], total: 0, moving: false };
      await runIntrospection({ manager: deps.manager, meta: deps.meta, connectionId });
      const handle = await deps.manager.data(connectionId);
      const view = await viewFor(connectionId);
      await enterOwnLines(deps.meta, { connectionId, view, db: asDb(handle.db), dialect: handle.dialect });
      // A row another installed app's sample lists too stays where it is, as that app's: not removed, not "kept".
      const { names, rows, analysis, moving } = await settledLook(app, connectionId, handle, view, ledger.tableName, {
        keepChanged: true,
        until: Date.now() + Math.min(PREVIEW_WAIT_MS, deps.removalWaits?.request ?? PREVIEW_WAIT_MS),
      });
      const counts = new Map<string, number>();
      for (const row of rows) counts.set(row.table_ref, (counts.get(row.table_ref) ?? 0) + 1);
      // What the record is called now, as the rest of the console names it:
      // the dialog says "Flat white", not the bundle's own label.
      const titleOf = (row: LedgerRow): string | null => titleIn(view, names, analysis, row);
      const tables = [...counts.entries()].map(([ref, count]) => ({ ref, count }));
      // Adminium is writing still: a row it has just made would pass for the owner's here, and one it moved for a change of theirs.
      if (moving) return { tables, kept: [], changed: [], tried: [], total: rows.length, moving };
      return {
        tables,
        kept: rows
          .filter((row) => analysis.used.has(row.seq))
          .map((row) => ({ ref: row.table_ref, label: row.label, title: titleOf(row), usedBy: analysis.used.get(row.seq)! })),
        changed: rows
          .filter((row) => analysis.changed.has(row.seq))
          .map((row) => ({
            ref: row.table_ref,
            label: row.label,
            title: titleOf(row),
            columns: analysis.changed.get(row.seq)!,
          })),
        // By name, so an owner sees what of their trying out goes: a row that says no name of its own is in the counts.
        tried: rows
          .filter((row) => analysis.tried.has(row.seq) && !analysis.keep.has(row.seq))
          .map((row) => ({ ref: row.table_ref, title: titleOf(row) }))
          .filter((row): row is { ref: string; title: string } => row.title !== null)
          .slice(0, TRIED_NAMED),
        total: rows.length,
        moving,
      };
    },

    /**
     * Removes an owner's sample data. An add-on's goes after the sections
     * that point at its rows: an app's rows for it that name a row of its
     * sample leave first, so nothing of the add-on's is kept as "in use" by
     * rows that were only ever sample rows themselves.
     */
    async remove(app: SampleApp, opts: RemoveOptions): Promise<RemoveResult> {
      const held: Record<string, number[]> = Object.fromEntries(Object.entries(opts.held ?? {}).map(([list, seqs]) => [list, [...seqs]]));
      if (app.manifest.kind === 'add-on' && app.connectionId !== null) {
        // The whole section goes: the add-on's rows it added, and the app's own rows that link to them.
        for (const section of await sectionsNaming(app, app.connectionId)) {
          const done = await removeRows(section.app, { ...opts, held }, ofSection(app.key, section.ownTables));
          Object.assign(held, done.held);
          // Its rows still name the add-on's: taken now, those would be kept as in use by nothing of the owner's.
          if (done.later) return { removed: 0, kept: 0, stayed: [], byTable: {}, later: true, held };
        }
      }
      const done = await removeRows(app, { ...opts, held });
      return { ...done, held: { ...held, ...done.held } };
    },

    /** How long a removal that runs as a job goes on looking. */
    jobWaitMs: deps.removalWaits?.job ?? JOB_WAIT_MS,
  };

  /** Asked by `analyse`: which of an owner's listed rows somebody typed while they rehearsed. */
  function typedAmong(connectionId: string, view: SnapshotView) {
    return (rows: readonly ListedRow[]) => typedWhileRehearsing(deps.meta, connectionId, view.model, rows);
  }

  /**
   * A list and every row on it, looked at while nothing moved. Reading a big
   * sample takes seconds, and a job of Adminium's may be writing rows of it
   * all the while: a row made and entered after the list was read would pass
   * for a record of the owner's, and keep every row it names; one moved and
   * recorded again, for one they changed. So the list is read again at the
   * end, and a list that moved is looked at once more. Where something would
   * be kept, a moment is left first: a job enters its row just after it
   * wrote it.
   */
  async function settledLook(
    app: SampleApp,
    connectionId: string,
    handle: DataHandle,
    view: SnapshotView,
    list: string,
    opts: { keepChanged: boolean; until: number; only?: ((row: LedgerRow) => boolean) | undefined; held?: ReadonlySet<number> | undefined },
  ): Promise<RemovalLook> {
    for (;;) {
      const read = await ledgerRows(handle, list);
      const names = await sampleNames(connectionId, app.key, [...sectionKeysOf(app), ...prefixesIn(read)]);
      const { only, held } = opts;
      // What this removal has kept already is looked at with the rest, so that its parts stay with it.
      const stays = new Set(read.filter((row) => held?.has(row.seq) === true && row.table_ref.startsWith(KEPT_PREFIX)).map((row) => row.seq));
      const all = read.map((row) => (stays.has(row.seq) ? { ...row, table_ref: row.table_ref.slice(KEPT_PREFIX.length) } : row));
      const missing = (row: LedgerRow) => safeTable(view, names[row.table_ref] ?? row.table_ref) === null;
      // An entry whose table no longer resolves (an add-on removed with its tables): out of the ledger, counted nowhere.
      const ghosts = all.filter((row) => isSampleRow(row) && missing(row)).map((row) => row.seq);
      const gone = new Set(ghosts);
      const resolved = all.filter((row) => isSampleRow(row) && !gone.has(row.seq) && (only === undefined || only(row)));
      // A row another installed app's sample lists too is not this app's alone to delete: it leaves this ledger and stays.
      const shared = await alsoAnothers(app, connectionId, handle, view, names, resolved);
      const rows = resolved.filter((row) => !shared.has(row.seq));
      const analysis = await analyse(handle, view, names, rows, opts.keepChanged, await deps.storedRefs?.(connectionId), typedAmong(connectionId, view), stays);
      if (analysis.used.size > 0 || analysis.changed.size > 0) {
        const enough = Date.now() + LIST_SETTLES_AT_MOST_MS;
        do await pause(LIST_SETTLES_MS);
        while (writingWithin(connectionId, LIST_SETTLES_MS) && Date.now() < enough);
      }
      const print = listPrint(read);
      const moving = listPrint(await ledgerRows(handle, list)) !== print;
      if (!moving || Date.now() >= opts.until) return { all, names, ghosts, shared, rows, analysis, print, moving };
      await pause(LIST_SETTLES_MS);
    }
  }

  /**
   * The removal itself; `only` narrows it to some of the ledger's rows and
   * files (one section), leaving the rest as they are. Every go deletes what
   * one settled look found, whole or not at all; a row Adminium made while it
   * deleted is found by the next. When the time is up and the list still
   * moves, what is left stays the sample's, and the answer says so.
   */
  async function removeRows(app: SampleApp, opts: RemoveOptions, only?: (row: LedgerRow) => boolean): Promise<RemoveResult> {
    const connectionId = await connectionOf(app);
    const ledger = await ledgerRecord(app, connectionId);
    if (ledger === undefined) return { removed: 0, kept: 0, stayed: [], byTable: {}, later: false, held: {} };
    await runIntrospection({ manager: deps.manager, meta: deps.meta, connectionId });
    const handle = await deps.manager.data(connectionId);
    const view = await viewFor(connectionId);
    await enterOwnLines(deps.meta, { connectionId, view, db: asDb(handle.db), dialect: handle.dialect });
    const until = Date.now() + (opts.waitMs ?? deps.removalWaits?.request ?? REQUEST_WAIT_MS);
    const held = new Set(opts.held?.[ledger.tableName] ?? []);
    const byTable: Record<string, number> = {};
    const gone: RemovedRows['gone'] = [];
    const goneForms: RemovedRows['goneForms'] = [];
    /** The rows left, as the go that first left them saw them. */
    const stayed = new Map<number, StayedRow>();
    let rounds = 0;
    let refusals = 0;
    let later = false;
    let failure: { error: unknown } | null = null;
    for (;;) {
      const look = await settledLook(app, connectionId, handle, view, ledger.tableName, { keepChanged: opts.keepChanged, until, only, held });
      if (look.moving) {
        later = true;
        break;
      }
      let round: RemovedRows;
      try {
        round = await takeAway(app, connectionId, handle, view, ledger.tableName, look, only);
      } catch (error) {
        const raced = error instanceof ListMovedError || isWriteConflict(error);
        // A row somebody or a job wrote after the look still names one that was to go: the next look sees it.
        const named = error instanceof ConflictError && error.code === 'CONFLICT';
        if (raced || named) {
          await pause(LIST_SETTLES_MS);
          const moved = raced || listPrint(await ledgerRows(handle, ledger.tableName)) !== look.print;
          if (!moved) refusals += 1;
          if (Date.now() < until && refusals < 3) continue;
          if (moved) {
            later = true;
            break;
          }
        }
        failure = { error };
        break;
      }
      rounds += 1;
      for (const [ref, count] of Object.entries(round.byTable)) byTable[ref] = (byTable[ref] ?? 0) + count;
      gone.push(...round.gone);
      // Their documents were never real either: the first real invoice may have the number a sample one had.
      for (const table of new Set(round.gone.map((one) => one.table.id))) {
        const pks = round.gone.filter((one) => one.table.id === table).map((one) => one.pk);
        await documentsRepo(deps.meta).letGoOfRows(connectionId, table, pks).catch((err: unknown) => deps.warn?.({ app: app.key, err }, 'sample documents: their numbers were not freed'));
        await originalDuesRepo(deps.meta).forgetRows(connectionId, table, pks).catch((err: unknown) => deps.warn?.({ app: app.key, err }, 'sample documents: what they are made of was not forgotten'));
      }
      goneForms.push(...round.goneForms);
      for (const seq of round.kept) held.add(seq);
      for (const row of look.rows) {
        if (!look.analysis.keep.has(row.seq)) continue;
        const said = whyStays(view, look, row, opts.keepChanged);
        if (!stayed.has(row.seq) || (stayed.get(row.seq)!.why === 'linked' && said.why !== 'linked')) stayed.set(row.seq, said);
      }
      if (!(await ledgerRows(handle, ledger.tableName)).some((row) => isSampleRow(row) && (only === undefined || only(row)))) break;
      if (Date.now() >= until) {
        later = true;
        break;
      }
    }
    const result: RemoveResult = {
      removed: Object.values(byTable).reduce((sum, n) => sum + n, 0),
      kept: held.size,
      stayed: [...stayed.values()].sort((a, b) => Number(a.why === 'linked') - Number(b.why === 'linked')).slice(0, STAYED_NAMED),
      byTable,
      later,
      held: { [ledger.tableName]: [...held] },
    };
    if (rounds > 0) {
      await auditRepo(deps.meta).append({
        actorKind: 'user',
        actorId: opts.userId,
        actorLabel: opts.userLabel,
        category: 'app',
        action: 'app.sample-data.remove',
        connectionId,
        changes: { after: { key: app.key, removed: byTable, kept: result.kept, keepChanged: opts.keepChanged } },
      });
      await deps.publish?.(connectionId);
      if (goneForms.length > 0) await dropSampleQuizKeys(deps.meta, connectionId, goneForms).catch((err: unknown) => deps.warn?.({ app: app.key, err }, 'sample quiz keys: not removed'));
      if (gone.length > 0) await deps.onRowsRemoved?.(connectionId, gone).catch(() => undefined);
    }
    if (failure !== null) throw failure.error;
    return result;
  }

  /** One go of a removal: what a look found, in one transaction, and then the files and people that went with it. */
  async function takeAway(
    app: SampleApp,
    connectionId: string,
    handle: DataHandle,
    view: SnapshotView,
    list: string,
    look: RemovalLook,
    only: ((row: LedgerRow) => boolean) | undefined,
  ): Promise<RemovedRows> {
    {
      const { all, names, ghosts, shared, rows, analysis } = look;
      const byTable: Record<string, number> = {};
      const removedSeqs: number[] = [];
      const kept: LedgerRow[] = [];
      /** Rows of a section that fed a total kept elsewhere, as they read before they went. */
      const fed: { table: ResolvedTable; record: Row }[] = [];
      /** The rows this removal deleted, for whoever must hear of it once it is done. */
      const gone: RemovedRows['gone'] = [];
      const goneForms: RemovedRows['goneForms'] = [];
      /** The rows this removal takes, as `<table id>\u0000<key>`. */
      const leaves = new Set(
        rows.flatMap((row) => {
          const table = view.table(names[row.table_ref] ?? row.table_ref);
          return analysis.keep.has(row.seq) || table.primaryKey.length !== 1 ? [] : [`${table.id}\u0000${String((JSON.parse(row.pk) as Row)[table.primaryKey[0]!])}`];
        }),
      );

      await handle.db.transaction().execute(async (trx) => {
        const db = asDb(trx);
        if (listPrint(await ledgerRows({ ...handle, db: trx } as DataHandle, list)) !== look.print) throw new ListMovedError();
        const order = childrenFirst(view, names, rows, analysis.current);
        const letGo = ringLinks(view, names, order.filter((row) => !analysis.keep.has(row.seq) && !analysis.gone.has(row.seq)), analysis.current);
        for (const row of order) {
          // Kept: the operator's now, remembered below so the next add takes it back.
          if (analysis.keep.has(row.seq)) {
            kept.push(row);
            continue;
          }
          removedSeqs.push(row.seq);
          if (!analysis.gone.has(row.seq)) {
            const table = view.table(names[row.table_ref] ?? row.table_ref);
            const pk = JSON.parse(row.pk) as Row;
            // The rows that name this one and go after it: their link to it is emptied first, or no order would do.
            for (const { table: naming, key, column } of letGo.get(row.seq) ?? []) await updateRows(db, handle.dialect, naming, { [column]: null } as never, key);
            try {
              // Unjudged, one the operator changed included: they said not to keep it, and none of it was ever a real
              // record — a class they marked taught, a sample invoice they moved on. What is real keeps what it names.
              await deleteRows(db, table, pk);
            } catch (error) {
              const code = (error as { code?: unknown }).code;
              if (code === 'DELETE_REFUSED' || code === 'RECORD_LOCKED' || isWriteConflict(error)) throw error;
              throw new ConflictError(
                `A record of yours still uses a sample row in "${row.table_ref}", so nothing was removed.`,
                'CONFLICT',
                { table: row.table_ref, cause: error instanceof Error ? error.message : String(error) },
              );
            }
            byTable[row.table_ref] = (byTable[row.table_ref] ?? 0) + 1;
            gone.push({ table, pk });
            // A sample quiz's key leaves with its form (plan 92, CF22): the add-on is the ref's maker, or the owner itself.
            if (table.table.formsPart?.part === 'forms') goneForms.push({ addOn: row.table_ref.includes(':') ? row.table_ref.slice(0, row.table_ref.indexOf(':')) : app.key, table, pk });
            const was = analysis.current.get(row.seq);
            // What keeps a total of it may stay: an add-on's own item, or a sample class a real member is booked into.
            if (was !== undefined && was !== null && (tableRulesFor({ view, table })?.rollupsInto ?? []).some((rollup) => was[rollup.via] !== null && was[rollup.via] !== undefined && !leaves.has(`${rollup.parent}\u0000${String(was[rollup.via])}`))) fed.push({ table, record: was });
          }
        }
        /*
         * Rows left, and a row that keeps a total of them stays (an add-on's
         * own item, a class somebody real is booked into): the total is worked
         * out again, and the keeper recorded again in every list that names
         * it, over the figures that moved alone.
         */
        for (const { table, record } of fed) {
          const keepers: { parent: ResolvedTable; pk: Row; before: Row }[] = [];
          for (const rollup of tableRulesFor({ view, table })?.rollupsInto ?? []) {
            const parent = safeTable(view, rollup.parent);
            const before = parent === null || record[rollup.via] === null || record[rollup.via] === undefined ? undefined : await fetchByPk(db, parent, { [rollup.parentKey]: record[rollup.via] });
            if (parent !== null && before !== undefined) keepers.push({ parent, pk: { [rollup.parentKey]: before[rollup.parentKey] }, before });
          }
          await createWriteService(writeStores(deps.meta)).settle('delete', { connectionId, view, table, db, dialect: handle.dialect }, [{ record, before: null }]);
          for (const { parent, pk, before } of keepers) {
            const after = await fetchByPk(db, parent, pk);
            if (after !== undefined) await rehashSampleRow(deps.meta, { connectionId, db, dialect: handle.dialect, table: parent }, pk, { before, after });
          }
        }
        // What the sample filled in a row that was the owner's before it (`@fillEmpty`): emptied again, column by column,
        // where it still reads as the sample wrote it. A value somebody changed since is theirs, and stays.
        for (const entry of only === undefined ? all.filter((one) => one.table_ref.startsWith(FILLED_PREFIX)) : []) {
          removedSeqs.push(entry.seq);
          const table = safeTable(view, names[entry.table_ref.slice(FILLED_PREFIX.length)] ?? entry.table_ref.slice(FILLED_PREFIX.length));
          const key = entryKey(entry);
          const current = table === null || key === null ? undefined : await fetchByPk(db, table, key);
          if (table === null || key === null || current === undefined) continue;
          const wrote = JSON.parse(entry.col_hashes) as Record<string, string>;
          const { colHashes } = hashRow(current, table);
          const back = Object.keys(wrote).filter((column) => column !== LEDGER_DATES_AS_DAYS && table.columns.has(column) && colHashes[column] === wrote[column]);
          if (back.length > 0) await updateRows(db, handle.dialect, table, Object.fromEntries(back.map((column) => [column, null])) as never, key);
        }
        // The files' entries go too; a file a kept row still names stays in the library.
        // A removal narrowed to one section takes the files that section added, and no other.
        for (const row of all.filter((entry) => entry.table_ref === FILE_REF && (only === undefined || only(entry)))) removedSeqs.push(row.seq);
        // What another app's sample lists too: out of this ledger, never out of the table.
        for (const seq of shared) removedSeqs.push(seq);
        for (const seq of ghosts) removedSeqs.push(seq);
        /*
         * A kept row's entry stays, marked, so it no longer counts as sample
         * data anywhere. A ref too long to mark is forgotten, as every kept
         * row used to be: the next add then writes a copy, never worse.
         */
        for (const row of kept) {
          const marked = `${KEPT_PREFIX}${row.table_ref}`;
          if (marked.length > REF_WIDTH) {
            removedSeqs.push(row.seq);
            continue;
          }
          await db
            .updateTable(list as never)
            .set({ table_ref: marked } as never)
            .where('seq' as never, '=', row.seq as never)
            .execute();
        }
        for (let i = 0; i < removedSeqs.length; i += 500) {
          await db
            .deleteFrom(list as never)
            .where('seq' as never, 'in', removedSeqs.slice(i, i + 500) as never)
            .execute();
        }
      });

      const files = filesRepo(deps.meta);
      const keptValues = new Set(analysis.keptValues);
      // A picture a shared row still shows stays in the library with it: the row is the other app's now.
      for (const entry of all.filter((row) => shared.has(row.seq))) {
        const table = safeTable(view, names[entry.table_ref] ?? entry.table_ref);
        const key = entryKey(entry);
        const current = table === null || key === null ? undefined : await fetchByPk(asDb(handle.db), table, key);
        for (const value of Object.values(current ?? {})) if (isId(value, 'file')) keptValues.add(value as string);
      }
      for (const row of all.filter((entry) => entry.table_ref === FILE_REF && (only === undefined || only(entry)))) {
        const id = (JSON.parse(row.pk) as { id: string }).id;
        if (!keptValues.has(id)) await files.markDeleted(id).catch(() => undefined);
      }
      // The sample's people go with it, but for one a row that stays still names; a team goes once nobody is left in it.
      if (only === undefined) {
        const idOf = (row: LedgerRow): string => (JSON.parse(row.pk) as { id: string }).id;
        const people = all.filter((entry) => entry.table_ref === PERSON_REF);
        const named = await peopleStillNamed(handle, view, people.map(idOf), keptValues, connectionId);
        const gone = people.filter((entry) => !named.has(idOf(entry)));
        await dropStaff(gone.map(idOf), []);
        const forgotten = gone.map((entry) => entry.seq);
        for (const entry of all.filter((row) => row.table_ref === TEAM_REF)) {
          if ((await teamsRepo(deps.meta).members(idOf(entry))).length > 0) continue;
          await teamsRepo(deps.meta).delete(idOf(entry));
          forgotten.push(entry.seq);
        }
        if (forgotten.length > 0) await asDb(handle.db).deleteFrom(list as never).where('seq' as never, 'in', forgotten as never).execute();
      }
      return { byTable, kept: kept.map((row) => row.seq), gone, goneForms };
    }
  }
}

/** Whether a new row of this table was refused by the state of a row it points at: said before anything is written. */
function refusedByParent(error: RecordLocked, table: ResolvedTable): boolean {
  const said = error.details as { table?: unknown; parent?: unknown } | undefined;
  return said?.table === table.name && said.parent !== undefined;
}

/**
 * Which sample rows the operator's own records use, which they changed, and
 * which are already gone — and so which must stay: the used ones, the changed
 * ones when asked, every sample row those point at in turn, and the rows a
 * kept row's lock ties to it.
 */
async function analyse(
  handle: DataHandle,
  view: SnapshotView,
  names: Readonly<Record<string, string>>,
  rows: readonly LedgerRow[],
  keepChanged = true,
  storedRef?: (tableId: string) => string,
  typedAmong?: (rows: readonly ListedRow[]) => Promise<RehearsedRows>,
  /** What an earlier go of the same removal kept: it stays, and so do its parts. */
  held?: ReadonlySet<number>,
): Promise<{
  used: Map<number, number>;
  changed: Map<number, string[]>;
  gone: Set<number>;
  keep: Set<number>;
  keptValues: string[];
  /** Each sample row as it reads now; null once it is gone. */
  current: Map<number, Row | null>;
  /** The rows somebody made trying the app's payments out. */
  tried: ReadonlySet<number>;
}> {
  const db = asDb(handle.db);
  // Sample rows by table and by key value (single-column keys, which is what a
  // reference can point at).
  const byTable = new Map<string, Map<string, LedgerRow>>();
  const tableOf = (row: LedgerRow): ResolvedTable => view.table(names[row.table_ref] ?? row.table_ref);
  const current = new Map<number, Row | null>();
  for (const row of rows) {
    const table = tableOf(row);
    const match = JSON.parse(row.pk) as Row;
    let query = db.selectFrom(`${table.schema}.${table.name}` as never).selectAll();
    for (const [column, value] of Object.entries(match)) query = query.where(column as never, '=', value as never);
    const found = (await query.executeTakeFirst()) as Row | undefined;
    current.set(row.seq, found ?? null);
    const keyValue = table.primaryKey.length === 1 ? String(match[table.primaryKey[0]!]) : null;
    if (keyValue !== null) {
      const map = byTable.get(table.id) ?? new Map<string, LedgerRow>();
      map.set(keyValue, row);
      byTable.set(table.id, map);
    }
  }

  const gone = new Set(rows.filter((row) => current.get(row.seq) === null).map((row) => row.seq));
  const changed = new Map<number, string[]>();
  /** The columns only Adminium writes, by table: whatever moved one, no person did. */
  const decided = new Map<string, ReadonlySet<string> | 'all'>();
  const decidedIn = (table: ResolvedTable): ReadonlySet<string> | 'all' => {
    let found = decided.get(table.id);
    if (found === undefined) decided.set(table.id, (found = isReceipts(table) ? 'all' : decidedByAdminium(view, table)));
    return found;
  };
  for (const row of rows) {
    const now = current.get(row.seq);
    if (now === null || now === undefined) continue;
    const table = tableOf(row);
    const before = JSON.parse(row.col_hashes) as Record<string, string>;
    const recordedAsDays = Object.prototype.hasOwnProperty.call(before, LEDGER_DATES_AS_DAYS);
    delete before[LEDGER_DATES_AS_DAYS];
    const { rowHash, colHashes } = hashRow(now, table, handle.dialect !== 'sqlite' && !recordedAsDays);
    if (rowHash === row.row_hash) continue;
    /*
     * A column the ledger never recorded came later (an update added it), and
     * every row the sample wrote got it empty, or with the column's default.
     * Only a value somebody put there since is a change; hashed against
     * nothing, it would read as one in every sample row of the table.
     */
    const adminiums = decidedIn(table);
    if (adminiums === 'all') continue;
    const columns = Object.keys(colHashes).filter(
      (column) =>
        !adminiums.has(column) &&
        (Object.prototype.hasOwnProperty.call(before, column) ? before[column] !== colHashes[column] : !asAdded(now[column], table, column)),
    );
    if (columns.length > 0) changed.set(row.seq, columns);
  }
  // A record typed while somebody rehearsed, and never paid in test mode, may be a real one: the owner's, like a row
  // they changed. The sample's own rows are none of these, and are not asked about.
  const rehearsed = await typedAmong?.(rows.flatMap((row) => (current.get(row.seq) == null ? [] : [{ seq: row.seq, table: tableOf(row), pk: JSON.parse(row.pk) as Row, row: current.get(row.seq)! }])));
  for (const seq of rehearsed?.typed ?? []) if (!changed.has(seq)) changed.set(seq, []);

  // Referrers that are not sample rows keep what they point at.
  const sampleSeqs = new Set(rows.map((row) => row.seq));
  const isSample = (tableId: string, pkRow: Row, table: ResolvedTable): boolean => {
    if (table.primaryKey.length !== 1) return false;
    const found = byTable.get(tableId)?.get(String(pkRow[table.primaryKey[0]!]));
    return found !== undefined && sampleSeqs.has(found.seq);
  };
  const used = new Map<number, number>();
  for (const table of view.model.tables) {
    if (table.system || table.excluded === true) continue;
    for (const column of table.columns) {
      const ref = column.references;
      if (ref === null) continue;
      const targets = byTable.get(ref.tableId);
      if (targets === undefined || targets.size === 0) continue;
      const resolved = safeTable(view, table.id);
      if (resolved === null) continue;
      const values = [...targets.keys()];
      for (let i = 0; i < values.length; i += 500) {
        const found = (await db
          .selectFrom(`${table.schema}.${table.name}` as never)
          .select([...resolved.primaryKey, column.name] as never)
          .where(column.name as never, 'in', values.slice(i, i + 500) as never)
          .execute()) as Row[];
        for (const referrer of found) {
          if (isSample(table.id, referrer, resolved)) continue;
          const target = targets.get(String(referrer[column.name]));
          if (target !== undefined) used.set(target.seq, (used.get(target.seq) ?? 0) + 1);
        }
      }
    }
  }

  /*
   * A column that links a row to an add-on's row (`addOnLink`: a line's
   * stock item, a payment's card) has no foreign key behind it, so the loop
   * above never sees it. An item a real row names this way is in use all the
   * same, before anything was posted for it: taken out, the row would name
   * nothing, and could never be posted.
   */
  for (const table of view.model.tables) {
    if (table.system || table.excluded === true) continue;
    for (const column of table.columns) {
      const link = (column as { addOnLink?: { tableId?: string | null; key?: string | null } }).addOnLink;
      if (link === undefined || typeof link.tableId !== 'string' || typeof link.key !== 'string') continue;
      const targets = byTable.get(link.tableId);
      if (targets === undefined || targets.size === 0) continue;
      const linked = safeTable(view, link.tableId);
      const resolved = safeTable(view, table.id);
      // The sample's rows are known by their table's own key: a link by any other column names none of them here.
      if (linked === null || resolved === null || linked.primaryKey.length !== 1 || linked.primaryKey[0] !== link.key) continue;
      const values = [...targets.keys()];
      for (let i = 0; i < values.length; i += 500) {
        const found = (await db
          .selectFrom(`${table.schema}.${table.name}` as never)
          .select([...resolved.primaryKey, column.name] as never)
          .where(column.name as never, 'in', values.slice(i, i + 500) as never)
          .execute()) as Row[];
        for (const referrer of found) {
          if (isSample(table.id, referrer, resolved)) continue;
          const target = targets.get(String(referrer[column.name]));
          if (target !== undefined) used.set(target.seq, (used.get(target.seq) ?? 0) + 1);
        }
      }
    }
  }

  /*
   * A ledger's receipt names its source row, and the line it was for, by
   * TEXT — the table's stored name and the row's key — which no foreign key
   * shows. A sample row a receipt names is in use like any other: taken out,
   * the receipt would point at nothing and what was posted for it could
   * never be given back. A receipt that is itself a sample row of this same
   * list goes with it, and keeps nothing.
   */
  if (storedRef !== undefined) {
    for (const table of view.model.tables) {
      if (table.system || table.excluded === true) continue;
      const receipts = safeTable(view, table.id);
      if (receipts === null || !isReceipts(receipts)) continue;
      for (const [tableId, targets] of byTable) {
        if (targets.size === 0) continue;
        const ref = storedRef(tableId);
        const keys = [...targets.keys()];
        for (const [tableColumn, rowColumn] of [['source_table', 'source_row'], ['line_table', 'source_line']] as const) {
          for (let i = 0; i < keys.length; i += 500) {
            const found = (await db
              .selectFrom(`${table.schema}.${table.name}` as never)
              .select([...receipts.primaryKey, rowColumn] as never)
              .where(tableColumn as never, '=', ref as never)
              .where(rowColumn as never, 'in', keys.slice(i, i + 500) as never)
              .execute()) as Row[];
            for (const receipt of found) {
              if (isSample(table.id, receipt, receipts)) continue;
              const target = targets.get(String(receipt[rowColumn]));
              if (target !== undefined) used.set(target.seq, (used.get(target.seq) ?? 0) + 1);
            }
          }
        }
      }
    }
  }

  /*
   * The sample rows that are part of another (`partLinks`): a document's lines,
   * a terms version's clauses, a line's chosen options. A kept row keeps its
   * parts. Deleted, they went from a record the operator uses (the terms their
   * sent proposal prints lost their clauses; a kept order's lines lost the
   * options their price counts), and the next add wrote them again under it.
   */
  const partsOf = new Map<string, { seq: number; ofParts: boolean }[]>();
  /** A table by the name a receipt keeps of it. */
  const byStoredRef = new Map(storedRef === undefined ? [] : [...byTable.keys()].map((id) => [storedRef(id), id] as const));
  for (const row of rows) {
    const values = current.get(row.seq);
    if (values === null || values === undefined) continue;
    const table = tableOf(row);
    // Beside a document's lines: what Adminium keeps of a row, which means nothing without it and it nothing without them —
    // the receipt of what was posted for it, the rows written on that receipt, and a membership's periods and pauses.
    const kept = [
      ...(isReceipts(table) ? [{ parent: byStoredRef.get(String(values['source_table'])) ?? '', via: 'source_row', ofParts: false }] : []),
      ...table.table.columns.flatMap((column) => {
        const to = column.references === null ? null : safeTable(view, column.references.tableId);
        const receipt = column.name === RECEIPT_LINK && to !== null && isReceipts(to);
        const member = table.table.membership !== undefined && table.table.membership.role !== 'members' && to?.table.membership?.role === 'members';
        return to !== null && (receipt || member) ? [{ parent: to.id, via: column.name, ofParts: false }] : [];
      }),
    ];
    for (const link of [...partLinks(view, table), ...kept]) {
      const key = values[link.via];
      if (key === null || key === undefined) continue;
      const at = `${link.parent}\u0000${String(key)}`;
      partsOf.set(at, [...(partsOf.get(at) ?? []), { seq: row.seq, ofParts: link.ofParts }]);
    }
  }

  // Kept: used ones, changed ones when asked, then what those point at and their parts.
  const keep = new Set<number>(used.keys());
  if (keepChanged) for (const seq of changed.keys()) keep.add(seq);
  for (const row of rows) if (held?.has(row.seq) === true && !gone.has(row.seq)) keep.add(row.seq);
  const queue = [...keep];
  const bySeq = new Map(rows.map((row) => [row.seq, row]));
  const keepToo = (seq: number) => {
    if (keep.has(seq)) return;
    keep.add(seq);
    queue.push(seq);
  };
  /** The kept rows that are a part: their own totals' rows are parts too. Seen again when a row first becomes one. */
  const parts = new Set<number>();
  const keepAsPart = (seq: number) => {
    if (parts.has(seq)) return;
    parts.add(seq);
    keep.add(seq);
    queue.push(seq);
  };
  while (queue.length > 0) {
    const seq = queue.pop()!;
    const row = bySeq.get(seq);
    const values = current.get(seq);
    if (row === undefined || values === null || values === undefined) continue;
    const table = tableOf(row);
    for (const column of table.table.columns) {
      const ref = column.references;
      if (ref === null) continue;
      const parent = byTable.get(ref.tableId)?.get(String(values[column.name]));
      if (parent !== undefined) keepToo(parent.seq);
    }
    if (table.primaryKey.length !== 1) continue;
    for (const part of partsOf.get(`${table.id}\u0000${String(values[table.primaryKey[0]!])}`) ?? []) {
      if (!part.ofParts || parts.has(seq) || lockTied(table, values)) keepAsPart(part.seq);
    }
  }
  const keptValues: string[] = [];
  for (const seq of keep) {
    for (const value of Object.values(current.get(seq) ?? {})) if (typeof value === 'string') keptValues.push(value);
  }
  return { used, changed, gone, keep, keptValues, current, tried: rehearsed?.tried ?? new Set() };
}

/**
 * The columns of a table that Adminium alone writes: totals, balances,
 * formulas, copies kept in step, a timetable's moments, a membership's mirror.
 * They move when another row does — a real booking counted on a sample class —
 * and nobody typed them. A leave request's are not among them: a person
 * decides it; nor is a stamp a person may type over (a due date).
 */
function decidedByAdminium(view: SnapshotView, table: ResolvedTable): ReadonlySet<string> {
  const rules = tableRulesFor({ view, table });
  const { leave: _leave, ...rest } = table.table;
  const revision = revisionColumn(table.table.booking);
  return new Set([
    ...deskDecided(view, table),
    // The number of a booking's calendar entry: it rises when the time, the person or the state does, and nobody can send one.
    ...(revision === undefined ? [] : [revision]),
    ...ruleDecidedColumns(rest, view.model),
    ...(rules?.readOnly ?? []),
    ...table.table.columns.filter((column) => column.copy?.mode === 'always').map((column) => column.name),
    ...[...(rules?.bands ?? []), ...(rules?.linkBys ?? []), ...(rules?.lastFours ?? []), ...(rules?.secondFactors ?? []), ...(rules?.stamps ?? []).filter((stamp) => stamp.strict === true)].map((rule) => rule.column),
  ]);
}

/** What a sample row is called now (its label column), as the rest of the console names it; null when it says no name. */
function titleIn(view: SnapshotView, names: Readonly<Record<string, string>>, analysis: RemovalLook['analysis'], row: LedgerRow): string | null {
  const column = labelColumnFor(view, view.table(names[row.table_ref] ?? row.table_ref));
  const value = column === null ? undefined : analysis.current.get(row.seq)?.[column];
  return value === undefined || value === null || value === '' ? null : String(value);
}

/** Why a look keeps a row: a reason of its own, or a kept row it goes with. */
function whyStays(view: SnapshotView, { names, analysis }: RemovalLook, row: LedgerRow, keepChanged: boolean): StayedRow {
  const named = { ref: row.table_ref, label: row.label, title: titleIn(view, names, analysis, row) };
  const usedBy = analysis.used.get(row.seq);
  if (usedBy !== undefined) return { ...named, why: 'used', usedBy };
  const columns = keepChanged ? analysis.changed.get(row.seq) : undefined;
  return columns === undefined ? { ...named, why: 'linked' } : { ...named, why: 'changed', columns };
}

/** A ticket's stamps, which its desk's running clocks write; every column of the clocks; the count of an hours' edits. */
function deskDecided(view: SnapshotView, table: ResolvedTable): readonly string[] {
  if (table.table.desk !== undefined) return ['sla_risk_at', 'sla_miss_at', 'sla_due_at', 'sla_running'];
  for (const { desk } of view.model.tables) {
    if (desk?.tables.clocks === table.id) return [...table.columns.keys()];
    if (desk?.tables.hours === table.id) return ['version'];
  }
  return [];
}

/**
 * The rows, each before the rows it names: a class before its room, whichever
 * was written first (a rule may have linked a row to one made after it). The
 * newest goes first where there is a choice. In a ring of rows that name each
 * other, one goes first that is named only by links that may be empty: those
 * are emptied as it goes (`ringLinks`).
 */
function childrenFirst(view: SnapshotView, names: Readonly<Record<string, string>>, rows: readonly LedgerRow[], current: ReadonlyMap<number, Row | null>): LedgerRow[] {
  const tableOf = (row: LedgerRow): ResolvedTable => view.table(names[row.table_ref] ?? row.table_ref);
  const at = new Map<string, number>();
  for (const row of rows) {
    const table = tableOf(row);
    if (table.primaryKey.length === 1) at.set(`${table.id}\u0000${String((JSON.parse(row.pk) as Row)[table.primaryKey[0]!])}`, row.seq);
  }
  /** Whom each row names, and how many rows still here name it: by any link, and by one that needs a value. */
  const parents = new Map<number, { seq: number; needed: boolean }[]>();
  const named = new Map(rows.map((row) => [row.seq, { any: 0, needed: 0 }]));
  for (const row of rows) {
    const values = current.get(row.seq) ?? {};
    const mine = tableOf(row).table.columns.flatMap((column) => {
      const seq = column.references === null || values[column.name] === null || values[column.name] === undefined ? undefined : at.get(`${column.references.tableId}\u0000${String(values[column.name])}`);
      return seq === undefined || seq === row.seq ? [] : [{ seq, needed: column.nullable !== true }];
    });
    parents.set(row.seq, mine);
    for (const parent of mine) {
      const count = named.get(parent.seq)!;
      count.any += 1;
      if (parent.needed) count.needed += 1;
    }
  }
  const left = new Map([...rows].sort((x, y) => y.seq - x.seq).map((row) => [row.seq, row]));
  const out: LedgerRow[] = [];
  const free = [...left.keys()].filter((seq) => named.get(seq)!.any === 0).reverse();
  const go = (seq: number): void => {
    out.push(left.get(seq)!);
    left.delete(seq);
    for (const parent of parents.get(seq)!) {
      const count = named.get(parent.seq)!;
      count.any -= 1;
      if (parent.needed) count.needed -= 1;
      if (count.any > 0 || !left.has(parent.seq)) continue;
      // Kept oldest to newest: the newest is taken off the end.
      let place = free.length;
      while (place > 0 && free[place - 1]! > parent.seq) place -= 1;
      free.splice(place, 0, parent.seq);
    }
  };
  const inPair = (seq: number): boolean => parents.get(seq)!.some((parent) => left.has(parent.seq) && parents.get(parent.seq)!.some((back) => back.seq === seq));
  while (left.size > 0) {
    const next = free.pop();
    if (next !== undefined) {
      go(next);
      continue;
    }
    // Everything left is in a ring, or named from one: two rows that name each other are parted before a row beside them.
    const loose = [...left.keys()].filter((seq) => named.get(seq)!.needed === 0);
    go(loose.find(inPair) ?? loose[0] ?? [...left.keys()][0]!);
  }
  return out;
}

/**
 * The links that keep a ring of rows from going one by one: of a row to one
 * that goes BEFORE it, by the entry of the row that goes first. A link that may
 * not be empty is not among them: such a ring could never have been written.
 */
function ringLinks(view: SnapshotView, names: Readonly<Record<string, string>>, order: readonly LedgerRow[], current: ReadonlyMap<number, Row | null>): Map<number, { table: ResolvedTable; key: Row; column: string }[]> {
  const out = new Map<number, { table: ResolvedTable; key: Row; column: string }[]>();
  /** The rows that go before the one looked at, by `<table id>\u0000<key>`. */
  const earlier = new Map<string, number>();
  for (const row of order) {
    const table = view.table(names[row.table_ref] ?? row.table_ref);
    const key = JSON.parse(row.pk) as Row;
    const values = current.get(row.seq) ?? {};
    for (const column of table.table.columns) {
      if (column.references === null || column.nullable !== true || values[column.name] === null || values[column.name] === undefined) continue;
      const first = earlier.get(`${column.references.tableId}\u0000${String(values[column.name])}`);
      if (first !== undefined) out.set(first, [...(out.get(first) ?? []), { table, key, column: column.name }]);
    }
    if (table.primaryKey.length === 1) earlier.set(`${table.id}\u0000${String(key[table.primaryKey[0]!])}`, row.seq);
  }
  return out;
}

/** Whether a column added after the row was written still holds what it was added with: nothing, or its default. */
function asAdded(value: unknown, table: ResolvedTable, column: string): boolean {
  if (value === null || value === undefined) return true;
  const declared = table.table.columns.find((candidate) => candidate.name === column);
  if (declared === undefined) return false;
  const given = literalDefault(declared.default, declared.logicalType);
  return given !== undefined && given !== null && normaliseValue(value, declared.logicalType) === normaliseValue(given, declared.logicalType);
}

function safeTable(view: SnapshotView, id: string): ResolvedTable | null {
  try {
    return view.table(id);
  } catch {
    return null;
  }
}

/** A row as it stands now, held until the transaction ends. */
async function heldByKey(db: ReturnType<typeof asDb>, dialect: string, table: ResolvedTable, key: Row): Promise<Row | undefined> {
  let query = db.selectFrom(table.id as never).selectAll();
  for (const column of table.primaryKey) query = query.where(sql.ref(column), '=', key[column] as never);
  if (dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
  return (await query.executeTakeFirst()) as Row | undefined;
}

// ── the job ─────────────────────────────────────────────────────────────────

/** What an add wrote: the rows by table, and its files. */
interface SampleAdded {
  counts: Record<string, number>;
  files: number;
}

/** Rows of an app for an add-on that did not go in, though the sample they belong to did. */
interface MissingSection {
  app: SampleApp;
  /** The add-on's key, and its name. */
  addOn: { key: string; name: string };
  error: unknown;
}

const nameOf = (owner: SampleApp): string => (typeof owner.manifest.name === 'string' ? owner.manifest.name : owner.key);

/** Why a row file was not added, without the words that nothing was. */
function whyNot(error: unknown): string {
  const why = (error as { why?: unknown } | null)?.why;
  return typeof why === 'string' ? why : error instanceof Error ? error.message : String(error);
}

/** A sample file refused whole; `why` is the reason alone, for a sentence that says itself what is missing. */
class SampleFileRefusedError extends ValidationFailedError {
  constructor(
    message: string,
    readonly why: string,
    details: unknown,
  ) {
    super(message, details);
  }
}

/**
 * An owner's own sample rows are in, and stay in, but rows of a file that
 * belongs to them are not: an app's rows for an add-on, each file a
 * transaction of its own. Said as that, never as "nothing was added".
 */
export class SamplePartlyAddedError extends ValidationFailedError {
  constructor(
    readonly owner: SampleApp,
    readonly missing: readonly MissingSection[],
    /** What did go in. */
    readonly done: SampleAdded,
    also = '',
  ) {
    const [first] = missing;
    const parts = missing.map((one) => `${one.app.manifestId === owner.manifestId ? 'Its rows' : `The rows of ${nameOf(one.app)}`} for ${one.addOn.name} were not: ${whyNot(one.error)}`);
    super(`The sample data of ${nameOf(owner)} was added. ${parts.join(' ')} To try again, remove the sample data and add it again.${also}`, {
      ...((first?.error as { details?: object } | undefined)?.details ?? {}),
      partly: true,
    });
  }
}

/** The columns of a table that hold one of a kind, alone or several together; its own key is not among them. */
function uniqueSetsOf(table: ResolvedTable): string[][] {
  const out = new Map<string, string[]>();
  const add = (columns: readonly string[]) => {
    if (columns.length === 0 || columns.some((column) => !table.columns.has(column))) return;
    if (columns.length === table.primaryKey.length && columns.every((column) => table.primaryKey.includes(column))) return;
    out.set([...columns].sort().join('\u0000'), [...columns]);
  };
  for (const column of table.table.columns) if (column.isUnique && !column.isPrimaryKey) add([column.name]);
  for (const unique of table.table.uniques) add(unique.columns);
  for (const index of table.table.indexes) if (index.unique && !index.primary && !index.partial && index.expression === null) add(index.columns);
  return [...out.values()];
}

/** A sample row that would repeat what one of the operator's own records already holds, one of a kind. */
function sampleClash(ref: string, held: readonly { column: string; value: unknown }[]): ValidationFailedError {
  const what = held.length === 0 ? 'a record already there' : `a record already there with ${held.map((one) => `${one.column} "${String(one.value)}"`).join(' and ')}`;
  const column = held.length === 0 ? null : held.map((one) => one.column).join(', ');
  const why = `a sample row for "${ref}" clashes with ${what}. Sample data is for tables that hold none of your own records of that kind yet.`;
  return new SampleFileRefusedError(
    `The sample data was not added: ${why}`,
    why,
    { reason: 'SAMPLE_ROW_CLASH', table: ref, column },
  );
}

export const SAMPLE_ADD_KIND = 'app-sample-add';

const sampleAddPayloadSchema = z.object({
  key: z.string().min(1),
  locale: z.string().min(2),
  userId: z.string().nullable(),
  userLabel: z.string(),
  /** Whose sample it is; an app's when absent (every job queued before add-ons had one). */
  kind: z.enum(['app', 'add-on']).optional(),
  /**
   * With an app's sample: the add-ons installed in the same install, whose own
   * sample is added after the app's. Without it an app's rows for an add-on
   * that point at that add-on's sample wait for a second step in another
   * screen, which nothing on the install said was there.
   */
  withAddOns: z.array(z.string().min(1)).max(32).optional(),
  /** The install whose sample it is: the same app may be installed once per database. */
  installId: z.string().max(36).optional(),
});
export type SampleAddPayload = z.infer<typeof sampleAddPayloadSchema>;

export const SAMPLE_REMOVE_KIND = 'app-sample-remove';

const sampleRemovePayloadSchema = z.object({
  key: z.string().min(1),
  kind: z.enum(['app', 'add-on']),
  installId: z.string().max(36),
  keepChanged: z.boolean(),
  userId: z.string().nullable(),
  userLabel: z.string(),
  /** What the part of it that is done has kept (`RemoveOptions.held`). */
  held: z.record(z.string(), z.array(z.number())),
});

/** The installed app a key names, read straight off its row; null when not installed. */
export async function findSampleApp(meta: MetaDb, key: string, where: { installId?: string | null | undefined; connectionId?: string | null | undefined } = {}): Promise<SampleApp | null> {
  return findSampleOwner(meta, key, 'app', where);
}

/** The installed manifest of either kind whose sample data a key names; null when not installed. An add-on only once its install finished. */
export async function findSampleOwner(
  meta: MetaDb,
  key: string,
  kind: 'app' | 'add-on',
  /** Which install: by id, or the one on a database (its own, else a server-wide add-on). Absent: the key's only one; several answer which. */
  where: { installId?: string | null | undefined; connectionId?: string | null | undefined } = {},
): Promise<SampleApp | null> {
  let query = meta.db
    .selectFrom('adminium_manifests')
    .select(['id', 'manifestKey', 'version', 'connectionId', 'scopeKey', 'instanceSlug'])
    .where('manifestKey', '=', key)
    .where('kind', '=', kind);
  if (kind === 'add-on') query = query.where('status', '=', 'installed');
  if (where.installId !== undefined && where.installId !== null) query = query.where('id', '=', where.installId);
  else if (where.connectionId !== undefined && where.connectionId !== null) query = query.where('scopeKey', 'in', [where.connectionId, 'server']);
  const rows = await query.orderBy('installedAt', 'asc').execute();
  // Its own copy before a server-wide one; several of a key with nothing naming which is not a guess this makes.
  const sorted = where.connectionId === undefined || where.connectionId === null ? rows : [...rows].sort((a, b) => Number(b.scopeKey === where.connectionId) - Number(a.scopeKey === where.connectionId));
  if (sorted.length > 1 && (where.connectionId === undefined || where.connectionId === null) && (where.installId === undefined || where.installId === null)) {
    throw new ConflictError(`${key} is installed on ${sorted.length} databases. Say which one.`, 'APP_INSTALL_AMBIGUOUS', {
      key,
      installs: sorted.map((one) => ({ installId: one.id, connectionId: one.scopeKey === 'server' ? null : one.scopeKey, connectionName: null, slug: one.instanceSlug })),
    });
  }
  const row = sorted[0];
  if (row === undefined) return null;
  // The one manifest read after the sort: MySQL cannot sort a row that holds a large one (`inIdOrder`).
  const document = await meta.db.selectFrom('adminium_manifests').select('manifest').where('id', '=', row.id).executeTakeFirst();
  if (document === undefined) return null;
  return {
    key: row.manifestKey,
    version: row.version,
    manifestId: row.id,
    connectionId: row.connectionId,
    manifest: readJson<Manifest>(document.manifest),
  };
}

/**
 * Add runs as a job, with progress on `jobs:<id>`: a café's worth of rows and
 * images is more than a request should hold open. Internal — only the app
 * route enqueues it, after its own permission check.
 */
export function registerSampleDataHandler(registry: JobRegistry, deps: SampleDataDeps): void {
  const service = createSampleDataService(deps);
  registry.registerJobHandler(
    SAMPLE_ADD_KIND,
    sampleAddPayloadSchema,
    async (payload: SampleAddPayload, ctx: JobHandlerContext) => {
      const app = await findSampleOwner(deps.meta, payload.key, payload.kind ?? 'app', { installId: payload.installId });
      if (app === null) throw new NotFoundError(`"${payload.key}" is not installed.`);
      const withAddOns = payload.kind === 'add-on' ? [] : (payload.withAddOns ?? []);
      // The app's share of the bar when add-ons follow it: each owner gets an equal part.
      const parts = withAddOns.length + 1;
      // One bar for all of it, and it never runs backwards: an add-on's add starts over for the rows of the app that waited for it.
      let reached = 0;
      const opts = (part: number) => ({
        locale: payload.locale,
        userId: payload.userId,
        userLabel: payload.userLabel,
        progress: (pct: number, message: string) => {
          reached = Math.max(reached, Math.round((part * 100 + pct) / parts));
          return ctx.progress(reached, { step: 'sample', message });
        },
      });
      /** The rows of apps for an add-on that did not go in: an add-on's own add tries the ones for it once more. */
      const missing = new Map<string, MissingSection>();
      const missed = (error: unknown): SampleAdded => {
        if (!(error instanceof SamplePartlyAddedError)) throw error;
        for (const one of error.missing) missing.set(`${one.app.manifestId}\u0000${one.addOn.key}`, one);
        return error.done;
      };
      const added = await service.add(app, opts(0)).catch(missed);
      /*
       * The app's own rows first, then each add-on's sample: an add-on's add
       * brings in the app's rows that were waiting for it, so the order is the
       * one an owner already takes by hand. An add-on that is not here, ships
       * no sample or already holds one is passed over — its rows are not this
       * install's to touch.
       */
      const addOns: Record<string, SampleAdded> = {};
      for (const [index, key] of withAddOns.entries()) {
        // The add-on as the app's database has it.
        const owner = await findSampleOwner(deps.meta, key, 'add-on', { connectionId: app.connectionId });
        if (owner === null) continue;
        const status = await service.status(owner);
        if (!status.offered || status.loaded) continue;
        try {
          addOns[key] = await service.add(owner, opts(index + 1));
          missing.delete(`${app.manifestId}\u0000${key}`);
        } catch (error) {
          if (error instanceof SamplePartlyAddedError) {
            missing.delete(`${app.manifestId}\u0000${key}`);
            addOns[key] = missed(error);
            continue;
          }
          // The app's sample is in and stays in: say which half is missing and where it is added.
          const own = `${nameOf(owner)}’s own sample data was not: ${error instanceof Error ? error.message : String(error)} Add it under Add-ons.`;
          if (missing.size > 0) throw new SamplePartlyAddedError(app, [...missing.values()], added, ` ${own}`);
          throw new ConflictError(`The sample data of ${nameOf(app)} was added. ${own}`, 'CONFLICT');
        }
      }
      if (missing.size > 0) throw new SamplePartlyAddedError(app, [...missing.values()], added);
      return withAddOns.length === 0 ? added : { ...added, addOns };
    },
    { internal: true },
  );
}

/** How often the job starts over before it is told as failed: each go waits its own while. */
const REMOVE_JOB_GOES = 6;

/**
 * The rest of a removal that found Adminium still at work: it waits for the
 * writing to end, and takes what is left as the person asked for it.
 */
export function registerSampleRemoveHandler(registry: JobRegistry, deps: SampleDataDeps): void {
  const service = createSampleDataService(deps);
  registry.registerJobHandler(
    SAMPLE_REMOVE_KIND,
    sampleRemovePayloadSchema,
    async (payload: z.infer<typeof sampleRemovePayloadSchema>, ctx: JobHandlerContext) => {
      let held: RemoveOptions['held'] = payload.held;
      for (let go = 0; go < REMOVE_JOB_GOES && !ctx.signal.aborted; go += 1) {
        const app = await findSampleOwner(deps.meta, payload.key, payload.kind, { installId: payload.installId });
        // Uninstalled since: its list went with it.
        if (app === null) return { removed: 0 };
        const done = await service.remove(app, { keepChanged: payload.keepChanged, userId: payload.userId, userLabel: payload.userLabel, waitMs: service.jobWaitMs, held });
        if (!done.later) return { removed: done.removed, kept: done.kept };
        held = done.held;
      }
      throw new ConflictError(`Adminium was still writing records of the sample data of "${payload.key}", so what is left of it was not removed. Remove it again.`, 'CONFLICT');
    },
    { internal: true },
  );
}

const removeKeyOf = (install: Pick<SampleApp, 'manifestId'>): string => `${SAMPLE_REMOVE_KIND}:${install.manifestId}`;

/** An add waits for a removal that is not finished: its job would take the new rows for the old ones. */
async function refuseWhileRemoving(meta: MetaDb, install: Pick<SampleApp, 'key' | 'manifestId'>): Promise<void> {
  if ((await jobsRepo(meta).active(removeKeyOf(install))) === null) return;
  throw new ConflictError(`The sample data of "${install.key}" is still being removed. Add it again in a few minutes.`, 'CONFLICT');
}

/**
 * A removal somebody asked for: done while they wait, and what Adminium was
 * still writing by a job after it (`later`). Asked for again before that job
 * has begun, this one takes its place, with what is ticked now.
 */
export async function removeSampleOrLater(
  deps: SampleDataDeps,
  app: SampleApp,
  opts: Pick<RemoveOptions, 'keepChanged' | 'userId' | 'userLabel'>,
): Promise<Omit<RemoveResult, 'held'>> {
  const jobs = jobsRepo(deps.meta);
  const waiting = await jobs.active(removeKeyOf(app));
  let held: RemoveOptions['held'];
  if (waiting !== null) {
    if (!(await jobs.cancel(waiting.id))) return { removed: 0, kept: 0, stayed: [], byTable: {}, later: true };
    held = sampleRemovePayloadSchema.safeParse(waiting.payload).data?.held;
  }
  const { held: kept, ...done } = await createSampleDataService(deps).remove(app, { ...opts, held });
  if (done.later) {
    await jobs.enqueue({
      kind: SAMPLE_REMOVE_KIND,
      payload: { key: app.key, kind: app.manifest.kind === 'add-on' ? 'add-on' : 'app', installId: app.manifestId, ...opts, held: kept },
      dedupeKey: removeKeyOf(app),
      maxAttempts: 1,
    });
  }
  return done;
}

/**
 * Whether an add of this install's sample is queued or running. While it is, the
 * sample is not loaded yet, whatever rows are already in: an app's job writes
 * the app's own rows first and its add-ons' after them, so a reader that took
 * the first rows for the whole would go on without the add-ons' sections.
 */
export async function sampleAddUnderway(meta: MetaDb, install: Pick<SampleApp, 'key' | 'manifestId'>): Promise<boolean> {
  // An add is queued under its install; one queued before installs were per database, under the key.
  const jobs = jobsRepo(meta);
  return (await jobs.active(`${SAMPLE_ADD_KIND}:${install.manifestId}`)) !== null || (await jobs.active(`${SAMPLE_ADD_KIND}:${install.key}`)) !== null;
}

export async function enqueueSampleAdd(meta: MetaDb, payload: SampleAddPayload): Promise<Job> {
  if (payload.installId !== undefined) await refuseWhileRemoving(meta, { key: payload.key, manifestId: payload.installId });
  return jobsRepo(meta).enqueue({
    kind: SAMPLE_ADD_KIND,
    payload,
    // One add per app at a time: a double click must not write the café twice.
    dedupeKey: `${SAMPLE_ADD_KIND}:${payload.installId ?? payload.key}`,
    maxAttempts: 1,
  });
}
