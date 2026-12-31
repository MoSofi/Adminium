// SPDX-License-Identifier: MIT
/**
 * Effective schema = active snapshot + active override ops applied in
 * created_at order, later ops winning per (op, table, column) target
 * (read path). Pure functions — no I/O.
 *
 * The returned model is the snapshot's `DatabaseModel` JSON with
 * display-layer fields attached (`label`, `hidden`, `excluded`, …). It is a
 * reply/derived shape and is never re-parsed by the strict engine schema.
 */

import { closedToOthers } from '../connections/closed-to-others.js';
import { SEMANTIC_TAGS } from '@adminium/engine';
import type {
  ColumnModel,
  ColumnSemantics,
  DatabaseModel,
  Relation,
  SemanticTag,
  TableModel,
} from '@adminium/engine';
import { bookListColumns, isLegacyCapacity, type BookingCalendar, type CapacityKind, type CapacityRule, type DeskTableKey, type FormulaExpr, type LeaveTableKey, type Timetable, type Book } from '@adminium/manifest';
import { giveVias, isChangeEffect, isGiveEffect, type CreateRequires, type LateMove, type Moment, type StateEffect, type TimedMove, type LinkedCondition, type SettingCondition, type StateCondition, type TimeCondition } from '@adminium/manifest';
import type { SchemaOverride, StoredAdjust, StoredCheck, StoredPosting } from '@adminium/meta';

/** One answer a choice column accepts. */
export interface ColumnOptionItem {
  value: string;
  label?: string;
  tone?: string;
  description?: string;
}

/** `column.options`: a named list, or the values themselves. */
export type ColumnOptions = { list: string } | { values: ColumnOptionItem[] };

/**
 * A setting a rule reads when it runs: a column of the app's one-row settings
 * table (its id in the snapshot), or one of an add-on's settings in the meta
 * store.
 */
export type RuleSetting = { table: string; column: string } | { addOn: string; setting: string };

/** `column.default`: how Adminium fills the column when nobody does. */
export interface ColumnFillRule {
  kind: 'now' | 'uuid' | 'literal' | 'current-user' | 'database' | 'none' | 'from';
  text?: string;
  userField?: 'id' | 'name';
  onUpdate?: boolean;
  /** `from` only: where a create's empty value comes from. */
  from?: 'connection.currency' | RuleSetting;
}

/** `column.copy`: the value comes from the row `via` points at. */
export interface ColumnCopyRule {
  via: string;
  from: string;
  mode?: 'default' | 'always';
  /** Kept in step when the linked row's column changes later. */
  follow?: true;
  /** An update that empties the link empties this column too. */
  clearsWithLink?: true;
}

/**
 * `column.sequence`: the next number in this column's own counter — or, with
 * `gapless`, the next number after the largest the table holds, taken inside
 * the write that creates the row, so the series never skips or repeats.
 */
export interface ColumnSequenceRule {
  start?: number;
  gapless?: true;
  /** The first number, read from a setting (it only ever raises `start`). */
  startSetting?: RuleSetting;
  /** A foreign key column: each parent row has its own series. */
  scope?: string;
}

/** `column.format`: a text column written from a running number of the row (`INV-0042`). */
export interface ColumnFormatRule {
  from: string;
  prefix?: string;
  prefixSetting?: RuleSetting;
  pad?: number;
}

/** What renews a code: a change of a column, or a column moving to one of `values`. */
export type CodeRenewTrigger = { column: string; changed: true } | { column: string; values: (string | number | boolean)[] };

/** `column.code`: a short random code, Crockford base 32. */
export interface ColumnCodeRule {
  prefix?: string;
  length: number;
  /** A new code in the same write when a trigger fires (carried; not acted on yet). */
  renew?: { on: CodeRenewTrigger | CodeRenewTrigger[] };
  /** A code no desk hands out: left out of every staff read (`crud/read-view.ts`). */
  hiddenFromStaff?: true;
  /** A row an add-on's ledger adds may bring this code (`crud/ledger-write.ts`): kept, not made. */
  givenByLedger?: true;
}

/** A condition a looked-up code's row must meet (see `column.lookup`). */
export type CodeLookupWhere =
  | { column: string; eq: string | number | boolean }
  | { column: string; notBefore: 'now' | 'today'; orEmpty?: true }
  | { column: string; notAfter: 'now' | 'today'; orEmpty?: true };

/** `column.lookup`: a foreign key filled from a code typed into `from` (carried; not acted on yet). */
export interface ColumnLookupRule {
  from: string;
  /** The codes table's id in the snapshot. */
  table: string;
  column: string;
  where?: CodeLookupWhere[];
  /** The address column a row named `held:<key>` is held to. */
  held?: string;
  scope?: { column: string; equals: string; orEmpty?: true }[];
}

/**
 * `column.band`: a foreign key filled with the band a number of the row falls
 * in — of the rows of `table` within `scope` whose `min` is at most `value`,
 * the one with the greatest `min` (`crud/band.ts`).
 */
export interface ColumnBandRule {
  /** The band table's id in the snapshot. */
  table: string;
  min: string;
  max?: string;
  value: string;
  scope?: { column: string; equals: string }[];
  over?: 'refuse' | 'empty';
}

/**
 * `column.linkBy`: a foreign key filled with the one row of `table` whose `on`
 * columns hold what this row's `equals` columns hold (`crud/link-by.ts`).
 */
export interface ColumnLinkByRule {
  /** The matched table's id in the snapshot. */
  table: string;
  on: { column: string; equals: string }[];
}

/** `column.rollup`: this column is the total of its child rows. */
export interface ColumnRollupRule {
  /** The child table's id in the snapshot. */
  from: string;
  /** The child's column linking back to this row. */
  via: string;
  /** The child column added up; absent when the rows are counted (`count`). */
  sum?: string;
  /** The child rows counted instead of a column added up. */
  count?: true;
  /** Or the newest child row's value: `of` of the row whose `by` is greatest; `row`, a column of this table, holds that row's key. */
  latest?: { of: string; by: string; row?: string };
  times?: string;
  /** The child's percentage: each one's sum times it is rounded once, and those are added up (a tax by rate). */
  percentBy?: string;
  /** A child row whose column holds a value is left out (a voided line). */
  unlessSet?: string;
  /** Only child rows whose column equals the value are added up (`voided = false`). */
  where?: { column: string; eq: string | number | boolean };
  /** Only child rows whose date `column` falls between this row's `from` and `to`, both ends counted. */
  within?: { column: string; from: string; to: string };
  /** A second column of this row kept in step: `of − Σminus − total` (`balance = fee − waived − paid`). */
  balance?: { column: string; of: string; minus?: string[] };
  /** A write that would take a balance this total feeds below zero is refused. */
  cap?: true;
  /** With `cap`: not judged for a row whose yes/no column is true. A reader that misses it caps. */
  capUnless?: { column: string };
}

/**
 * `column.addOnLink`: a link into a table of an add-on, with no foreign key.
 * `tableId` and `key` are the add-on's real table and its key column once
 * the add-on is found on this connection; `null` while it is not — the link
 * is then inert, and so is a lookup through it.
 */
export interface ColumnAddOnLink {
  addOn: string;
  /** The add-on's own short name for the table. */
  table: string;
  tableId: string | null;
  key: string | null;
}

/** `column.plainText`: text with no link and no address — a name (`true`), or a note with its own bounds. */
export type ColumnPlainText = true | { digits?: number; max?: number };

/** A table's posting as it is stored (the manifest's own keys; a sibling table by its id in the snapshot). */
export type TablePosting = StoredPosting;

/** A table's price rule as it is stored (the manifest's own keys; a child table by its id in the snapshot). */
export type TableAdjust = StoredAdjust;

/** `table.check`, as stored: whether an order line's design may be ordered, asked of an add-on. */
export type TableCheck = StoredCheck;

/** `table.switchedOff`: the postings (and the price rule) the owner switched off on this table. */
export interface TableSwitchedOff {
  postings: string[];
  adjust?: true;
}

/**
 * `column.perNight`: a price worked out night by night — the rate read through
 * `rate.via`, plus each adjustment row (`adjust.table`, its id in the
 * snapshot) that matches the night.
 */
export interface ColumnPerNightRule {
  from: string;
  to: string;
  rate: { via: string; column: string };
  /** A part of another row's price by the night: this row's link to it, and its priced column. */
  of?: { via: string; column: string };
  adjust?: {
    table: string;
    match: { via?: string; weekdays?: string; from?: string; to?: string };
    add: string;
    name: string;
    where?: { column: string; eq: string | number | boolean };
  };
}

/** A child list a fingerprint covers: its rows in `orderBy` order, then by key. */
export interface HashChild {
  /** The child table's id in the snapshot. */
  table: string;
  via: string;
  columns: string[];
  orderBy?: string;
}

/** What a fingerprint covers: columns of the row, its child rows, and rows it points at. */
export interface HashOf {
  columns: string[];
  children?: HashChild[];
  linked?: { via: string; table: string; columns: string[]; children?: HashChild[] }[];
}

/**
 * What a stamp writes: the moment, today's date on the venue's calendar, who
 * did it, a word per kind of writer, another column of the row, a column of
 * the signed-in person's own row, a date so many days after another, or a
 * fingerprint.
 */
export type StampSet =
  | 'now'
  | 'today'
  | 'user-name'
  | 'user-id'
  | { byOrigin: { public: string; staff?: string } }
  | { copy: string }
  | { claim: string; staff?: 'user-name' | 'user-id' }
  /** Yes when the link it names is the person this write proved (a verified session's own claim, a user naming them); no otherwise. */
  | { proved: string }
  | { addDays: { date: string; days: string | number; map?: Record<string, number> } }
  | { hashOf: HashOf }
  /** Now plus minutes or hours, never later than `notAfter`; a setting's number is read from the settings row (its table id). */
  | { addMinutes: { minutes?: StampAmount; hours?: StampAmount; notAfter?: Moment } }
  /** Days after today at a time of day, never later than `notAfter`. */
  | { deadline: { days: StampAmount; time: string | { table: string; column: string }; notAfter?: Moment } }
  /** A moment of the row or a linked row; none found writes empty. */
  | { moment: Moment }
  /** A date so many working days after a moment on the venue's clock (`crud/working-days.ts`). */
  | { addWorkingDays: WorkingDaysRule };

/** `addWorkingDays`, as stored: the week and the cut-off stated, or an app's setting by key; the closures table by its id. */
export interface WorkingDaysRule {
  from: 'now' | string;
  days: string | number;
  map?: Record<string, number>;
  weekdays: string[] | { addOn: string; setting: string };
  cutoff?: string | { addOn: string; setting: string };
  closures?: { table: string; from: string; to: string; active?: string };
}

/** A number a stamp states, or a whole-number column of the settings row (its table id). */
export type StampAmount = number | { table: string; column: string };

/** When a stamp is written: on create, when a column changes to a value, or when a column is first filled. */
export type StampTrigger =
  | 'create'
  | { column: string; values: (string | number | boolean)[] }
  | { column: string; filled: true }
  /** Whenever one of these columns changes. */
  | { columns: string[] };

/**
 * `column.stamp`: a value written when something happens — the moment, or who
 * did it — on a create, or when another column changes to one of `values`.
 */
export interface ColumnStampRule {
  set: StampSet;
  on: StampTrigger | StampTrigger[];
  /** Emptied again when a move marked `undo` takes the row back out of a state it watches. */
  clearOnBack?: true;
  /** Always the server's: a value a writer sends is dropped, and a brought file's line carrying one is refused. */
  strict?: true;
  /** Never earlier than the date the column holds: the later of the two is written. */
  notEarlier?: true;
  /** Fired again when a followed copy rewrites the date it counts from (`addDays`), except on a row whose `unless` column is filled. */
  follows?: { unless?: string };
}

/**
 * `table.states`: a document's life — its states, the moves between them, what
 * stays open once it is locked, the child tables tied to its state (each by
 * its id in the snapshot), and when it may never be deleted.
 */
export interface TableStatesRule {
  column: string;
  initial: string;
  /** Other states a new row may be made in (an order made waiting for its payment): absent, `initial` only. */
  starts?: string[];
  moves: Record<string, (string | StateMoveRule)[]>;
  lock?: { when: string[]; except?: string[] };
  children?: Record<
    string,
    {
      via: string;
      lock?: true;
      parentIn?: string[];
      /** Apart from `parentIn`: the states a new child is added in, and those a child is changed or deleted in. */
      createIn?: string[];
      changeIn?: string[];
      clearOnCreate?: string[];
      /** A new child moves this row to this state, by this table's own listed move; a row already there is left as it is. */
      moveOnCreate?: string;
      /** While the parent is in one of `when`, a locked child may still empty these columns of its own, and change nothing else. */
      release?: { when: string[]; columns: string[] };
      /** A child's link column → the columns of the row it points at that stay as they are while it points there. */
      lockLinked?: Record<string, string[]>;
    }
  >;
  lockedWhenReferencedBy?: { table: string; via: string; in: string[] }[];
  noDelete?: { when: 'numbered' | string[] };
  /** Dates that only move later: always, or only while the row is in one of `in`. */
  onlyLater?: (string | { column: string; in: string[] })[];
  /** A write naming the state the row already holds is refused; `show` columns are repeated in the refusal. */
  strict?: true | { show: string[] };
  /** Moves made close to a moment: a flag set, or the move refused. */
  late?: LateMove[];
  /** Moves Adminium makes by itself once a moment of the row has passed. */
  timed?: TimedMove[];
  /** Moves of the row a link points at, set off by a move of this one. */
  effects?: StateEffect[];
  /** What a new row must meet to be created. */
  create?: CreateRequires;
  /** A new row moves the earlier rows sharing its link `by` that are in one of `from` to `to`, by this table's own listed moves. */
  supersedes?: { by: string; from: string[]; to: string };
  /** The buttons a record page offers on a row. */
  actions?: StateActionRule[];
}

/** A label as the store keeps it: one string, or one per locale (`en_US`). */
export type StoredWords = string | Record<string, string>;

/**
 * One button of a record page: a move, a write that moves nothing, a link to
 * another page, or a small form adding a row of a child table (its id in the
 * snapshot). `set` names columns of the row, or of the new child row.
 */
export type StateActionRule =
  | { id: string; label: StoredWords; move: { to: string }; tone?: StateActionTone; confirm?: StoredWords; set?: Record<string, string | number | boolean | { now: true }>; ask?: string[]; handOver?: true; carries?: CarryRule[] }
  | { id: string; label: StoredWords; set: Record<string, string | number | boolean | { now: true }>; in: string[]; tone?: StateActionTone; confirm?: StoredWords; ask?: string[]; handOver?: true; carries?: CarryRule[] }
  | { id: string; label: StoredWords; link: { page?: string; addOnPage?: string; param: string }; in: string[]; tone?: StateActionTone }
  | { id: string; label: StoredWords; child: { table: string; via: string; form: string[] }; set?: Record<string, string | number | boolean>; in: string[]; tone?: StateActionTone; confirm?: StoredWords };
export type StateActionTone = 'primary' | 'neutral' | 'danger';

/**
 * What a hand-over carries with its row: the rows of a child table (its id in
 * the snapshot, linked by `via`) whose staff `column` names the row's old
 * person in `from` (the staff column the button asks for, when it asks one)
 * and that meet every `where`; each is given the new person in the same write.
 */
export interface CarryRule {
  table: string;
  via: string;
  column: string;
  from?: string;
  where?: StateCondition[];
}

/** One side of `column.bounds`: another date, held `when` the row meets conditions, `strict` for the same day. */
export interface EffectiveDateBound {
  column: string;
  via?: string;
  when?: StateCondition[];
  strict?: true | StateCondition[];
  /** On a date: the other date moved by so many days (an end at most a year after its start). */
  days?: number;
}

/**
 * A link a table's states read through — a linked condition, a moment on the
 * linked row, the row an effect moves — resolved to the table it points at
 * and that table's one-column key.
 */
export interface StateLink {
  via: string;
  table: string;
  key: string;
}

/** One move of a state, with what it asks for first and who may make it (role slugs). */
export interface StateMoveRule {
  to: string;
  requires?: {
    children?: Record<string, number>;
    where?: { column: string; eq?: string | number | boolean; in?: (string | number | boolean)[]; isNull?: boolean; gt?: number; gte?: number; lt?: number; lte?: number }[];
    /** Conditions on the row a link of this one points at. */
    linked?: LinkedCondition[];
    /** A window on the clock: after one moment, before another. */
    time?: TimeCondition;
    /** Values of the settings row (its table id). */
    setting?: SettingCondition[];
    /** A date column of the row the move is not made after: refused once today, on the business's calendar, is later. */
    notPast?: string;
    /** Refused while a payment for the row is on its way (the service processing it, or Adminium writing it down). */
    noPaymentInFlight?: true;
  };
  roles?: string[];
  /** The move takes back the listed one the other way: made only by a write naming the state it saw. */
  undo?: true;
  /** An undo's further columns it empties: emptied by the move, and open to the lock for that move only. */
  clears?: string[];
  /** Made only by a ledger's own planned row: no person, effect, timed move or import makes it. */
  planned?: true;
}

/**
 * A row of another table that locks this one while it is in some states,
 * resolved when the model is built: `column` is that table's state column.
 */
export interface LockedByReference {
  table: string;
  via: string;
  column: string;
  in: string[];
}

/**
 * A parent whose state this table's rows are tied to (the parent's
 * `states.children` names this table), resolved when the model is built so a
 * write to a child row can judge it from the child table alone.
 */
export interface StateParent {
  /** The parent table's id and its one-column key. */
  table: string;
  /** The parent table's own name, as a refusal names it. */
  name: string;
  key: string;
  /** This table's foreign key to the parent. */
  via: string;
  /** The parent's state column, and the states it is locked in. */
  column: string;
  lockedIn: string[];
  /** Rows of other tables that lock the parent too. */
  lockedBy: LockedByReference[];
  lock?: true;
  parentIn?: string[];
  /** The states a new row is added in (`createIn`, else `parentIn`): absent, any. */
  createIn?: string[];
  /** The states a row is changed or deleted in (`changeIn`, else `parentIn`): absent, any. */
  changeIn?: string[];
  clearOnCreate?: string[];
  /** The parent's state a new row moves it to, by the parent's own listed move (`moveOnCreate`): left as it is when already there. */
  moveOnCreate?: string;
  release?: { when: string[]; columns: string[] };
  /**
   * The rows this table's links point at whose columns a row here keeps
   * (`lockLinked`), each resolved to the linked table and its key: a write
   * that sets such a link holds the linked row first.
   */
  links?: { via: string; table: string; key: string; columns: string[] }[];
  /**
   * This table's links a `lockLinked` names that the model can no longer
   * follow: no foreign key to one other table's one-column key, or a kept
   * column that table no longer has. The rows such a link points at cannot
   * be kept as the rule promises, so nothing new is linked through it (a
   * write setting it is refused) until the link or the rule is mended.
   */
  unresolvedLinks?: string[];
}

/**
 * Columns of this table that stay as they are while a row of another table
 * links to the row (a parent's `states.children[…].lockLinked`), resolved
 * when the model is built. The link does not lock while the linking row's
 * parent is in one of `releasedIn` — the states that release that link.
 */
export interface LinkLock {
  /** The linking table's id, and its column pointing here. */
  table: string;
  /** The linking table's own name, as a refusal names it. */
  name: string;
  via: string;
  /** This table's key the link points at. */
  key: string;
  columns: string[];
  /** The linking row's parent: its table, key, the linking row's column to it, and its state column. */
  parent: { table: string; key: string; via: string; column: string };
  releasedIn: string[];
}

/** A number or a time the rule states, or a settings table's column read at write time. */
export type CapacitySetting = { table: string; column: string };

/** `table.capacity`: how much of a slot the table's rows may take. */
export interface TableCapacityRule {
  slot: string;
  amount: string;
  perSlot: number | CapacitySetting;
  countWhere?: { column: string; values: string[] };
  slotMinutes: number | CapacitySetting;
  windowDays?: number | CapacitySetting;
  opens?: string | CapacitySetting;
  closes?: string | CapacitySetting;
  resource?: string;
  /** Hours before its time a guest may still cancel through the public API. */
  cancelHours?: number | CapacitySetting;
}

/** One stored limit with its kind filled in; every table it names is its id in the snapshot. */
export type EffectiveCapacityRule = CapacityRule & { kind: CapacityKind };

/** A weekly-hours table the booking guard reads: the weekday and `HH:MM` text times. */
export interface BookingHoursTable {
  /** The table's id in the snapshot. */
  table: string;
  weekday: string;
  opens: string;
  closes: string;
  breakStart?: string;
  breakEnd?: string;
}

/**
 * `table.leave`: this table holds leave requests. `tables` names the app's
 * leave tables by what each is for, each by its id in the snapshot; their
 * columns are fixed by `@adminium/manifest` (`leave-shape.ts`). `sampleAsOf` is
 * the day a sample person's figures are read as of.
 */
/**
 * `table.fromTemplate`: a row created with `column` filled gets one row of
 * `children` for each row of `tasks` linked to that template, with the `copy`
 * columns' values. `tasks` and `children` are ids in the snapshot; each link
 * is the one link that table has to the other.
 */
export interface TableFromTemplateRule {
  column: string;
  tasks: string;
  children: string;
  copy: string[];
}

/** `table.fromTemplate` with several lists: each as the one is, given in this order. */
export interface TableFromTemplateLists {
  lists: TableFromTemplateRule[];
}

/**
 * `table.expiryNotice`: each morning the holders of this read-logged table are
 * told how many rows' `column` falls within `days` of today, and the first date.
 */
export interface TableExpiryNoticeRule {
  column: string;
  days: number;
}

export interface TableLeaveRule {
  version: 1;
  tables: Record<LeaveTableKey, string>;
  sampleAsOf?: string;
  /** The setting that switches the absence-by-team report on; its table is an id in the snapshot. */
  absenceByTeam?: { table: string; column: string };
}

/**
 * `table.desk`: this table holds a help desk's tickets. `tables` names the
 * desk's other tables by what each is for, each by its id in the snapshot;
 * their columns are fixed by `@adminium/manifest` (`desk-shape.ts`). The kept
 * ones, and the ticket table, take a write from the desk door alone.
 */
export interface TableDeskRule {
  version: 1;
  tables: Record<DeskTableKey, string>;
  /** The app's own person columns, beside the shape's, each by its table's id (`desk/workload.ts`). */
  workload?: { table: string; column: string }[];
  /** The help centre's articles and its missed searches, each by its table's id (`desk/help.ts`). */
  help?: { articles: string; misses: string };
}

/**
 * `table.membership`: this table is an app's member table, its periods, its
 * pauses or what it is told of serious-reason cancels,
 * as its `memberships` word maps them. The columns named are written by the
 * membership door alone, and a row of either is made and removed by it; the
 * app's other columns stay its own.
 */
export interface TableMembershipRule {
  role: 'members' | 'periods' | 'pauses' | 'requests';
  columns: string[];
  /**
   * Of those, the ones a payment's own writes move (a period's state, to
   * paid or refunded, by the record and refund jobs): the payable's status.
   */
  paymentMoves?: string[];
}

/**
 * `table.special`: whose a row is, and for a table of proofs the row a file is
 * for (`table`, by its id), who gives it and while what.
 */
export interface TableSpecialRule {
  subject: string;
  proof?: { table: string; file: string; for: string; person: string[]; open: { column: string; in: string[] }; from: string; days: number };
}

/**
 * `table.formsPart` (plan 92, LA18): a forms add-on's forms table, or its
 * answers table (with the forms table's id and the link to it). A quiz among
 * its rows (`kind` quiz), or an answer to one, is reached only through an
 * app's rows that link to it (a reach's `host`), or by the Super Admin.
 */
export type TableFormsPartRule = { part: 'forms' } | { part: 'health' } | { part: 'answers'; forms: string; link: string };

/**
 * Who made a row of a forms add-on's forms table (plan 92, LA34): the column
 * its add-on stamps with the writer on create, and on nothing else (Forms'
 * `created_by_id`). A quiz no app row links yet is reached by its maker
 * through their `host` reach, so the column is the server's alone: its stamp
 * is held strict (`crud/column-rules.ts`). Null for any other table, or a
 * forms table that names no maker.
 */
export function formMakerColumn(table: Pick<EffectiveTable, 'formsPart' | 'columns'>): string | null {
  if (table.formsPart?.part !== 'forms') return null;
  const found = table.columns.find((column) => column.stamp !== undefined && column.stamp.set === 'user-id' && column.stamp.on === 'create');
  return found?.name ?? null;
}

/**
 * `table.answers`: a table of a status page's answers. The record (and its
 * lines) is written by the answer door alone; what is answered moves from an
 * `open` state to `to` through that door alone (`status/gate.ts`).
 */
export type TableAnswersRule = { part: 'record' } | { part: 'asked'; state: string; open: string[]; to: string };

/**
 * `table.quiz` (plan 92, LA5): this table is an app's attempts table, as its
 * `quiz` word names it. The columns named are made and moved by the quiz door
 * alone (`origin: 'quiz'`); staff move `state` only to `staffMoves`. The
 * app's other columns stay its own.
 */
export interface TableQuizRule {
  columns: string[];
  state: string;
  staffMoves: string[];
}

/**
 * `table.occupies`: a row takes a resource for a time (a room for an hour, a
 * crew for a day). No two counted rows of one resource overlap, unless they
 * `shared` it; with `hours`, the resource has a row for the weekday and a
 * timed row lies inside it. `hours.table` is an id in the snapshot. A `day`
 * with `until` is a span of whole days, both counted; an empty `until` has
 * no end. Two resources (a class's teacher and its room) are each judged on
 * their own, for overlap alone.
 */
export interface TableOccupiesRule {
  resource: string | [string, string];
  start?: string;
  minutes?: string;
  end?: string;
  day?: string;
  until?: string;
  countWhere?: { column: string; values: string[] };
  shared?: true;
  hours?: { table: string; resource: string; weekday: string; opens?: string; closes?: string };
}

/**
 * `table.timetable`: dated rows made from weekly slots, as the manifest
 * spells it (`packages/manifest/src/timetable.ts`), every table by its id in
 * the snapshot.
 */
export type TableTimetableRule = Timetable;

/** One table of times a person is away (`table.booking.busy`); `table` is an id in the snapshot. */
export interface BookingBusySource {
  table: string;
  resource: string;
  start: string;
  end: string;
  countWhere?: { column: string; values: string[] };
  engine?: { account: string };
}

/** `table.booking.sync`; `calendarName`'s table is an id in the snapshot. */
export interface BookingSyncRule {
  when: { column: string; values: string[] };
  calendarName: string | CapacitySetting;
  title: { service: string; person?: string };
  detail?: { default: 'first-name+initial' | 'none'; max: 'first-name+initial' | 'none' };
}

/**
 * `table.booking`: booking PEOPLE. No two counted rows of one resource may
 * overlap, inside its weekly hours and outside its closures. Every nested
 * `table` is an id in the snapshot, mapped from the app's short names at
 * install.
 */
export interface TableBookingRule {
  start: string;
  minutes: string;
  /** Minutes kept clear after the row: an int column, copied always from the kind. */
  buffer?: string;
  resource: string;
  kind: string;
  countWhere: { column: string; values: string[] };
  eligible: {
    table: string;
    resource: string;
    kind: string;
    order?: { table: string; column: string; active?: string; public?: string };
  };
  hours: {
    practice: BookingHoursTable & { open?: string };
    own?: BookingHoursTable & { resource: string; within?: 'practice' };
  };
  closures?: { table: string; from: string; to: string; resource?: string; active?: string };
  /** Tables of times a person is away. `engine`: Adminium's own rows, replaced per account. */
  busy?: BookingBusySource[];
  /** How "anyone" is given a person. Absent: the resources' order. */
  anyone?: { pick: 'order' | 'even' | { column: string }; made?: string; flag?: string };
  /** Bookings out to, and busy times in from, each person's connected calendar (`calendar-sync/`). */
  sync?: BookingSyncRule;
  grid: number | CapacitySetting;
  windowDays?: number | CapacitySetting;
  /** `guests`: the window holds guests only. Absent: everyone. */
  windowFor?: 'everyone' | 'guests';
  /** States that take no time, whose row is judged as a new booking when it moves into a counted one. */
  placedFrom?: string[];
  noticeMinutes?: number | CapacitySetting;
  cancel?: {
    hours: number | CapacitySetting;
    mode: 'refuse' | 'flag';
    flag?: string;
    when: { column: string; to: string };
  };
  /** The booking as a calendar entry (`calendar/`): its tables mapped like the rest of the rule. */
  calendar?: BookingCalendar;
}

/** `column.validation`: the checks an admin asked for, beyond the column's type. */
export interface ColumnValidation {
  format?: 'email' | 'url' | 'phone';
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  /** Numbers refused, both ends counted, and what is said then, by language. Judged where the value changes. */
  not?: { from: number; to: number; say: Record<string, string> };
}

/** `column.requiredWhen`: another column of the row, and the values of it that make this one required. */
export interface ColumnRequiredWhen {
  column: string;
  in: (string | number | boolean)[];
}

export interface EffectiveColumn extends ColumnModel {
  label?: string;
  hidden?: boolean;
  /** Resolved mask state (overrides > classifier default). */
  masked?: boolean;
  enumLabels?: Record<string, string>;
  enumTones?: Record<string, string>;
  /*
   * ─── The four column rules (plan 50 phase C) ─────────────────────────────
   *
   * Unlike every other field here, these do not change what a reader SEES —
   * they change what the write path does, on every caller. They ride the
   * effective schema because that is what `ResolvedTable` already carries into
   * `crud/write-service.ts`, so a rule reaches the CSV import and the public
   * API without either of them knowing the rule exists.
   */
  fill?: ColumnFillRule;
  options?: ColumnOptions;
  /** An admin's `column.required`. The column's own NOT NULL is separate. */
  requiredByRule?: boolean;
  /** `column.requiredWhen`: required only while another column of the row holds one of `in`. */
  requiredWhen?: ColumnRequiredWhen;
  validation?: ColumnValidation;
  /*
   * ─── Decided by Adminium ────────────────────────────────────────────────
   *
   * Filled on every write whoever writes, and never publicly writable.
   */
  copy?: ColumnCopyRule;
  /** `column.sequence`: the next number in this column's own counter. */
  sequence?: ColumnSequenceRule;
  code?: ColumnCodeRule;
  rollup?: ColumnRollupRule;
  stamp?: ColumnStampRule;
  /** `column.format`: the text of a running number, prefixed and padded. */
  format?: ColumnFormatRule;
  /** `column.formula`: worked out from the row's other columns on every write. */
  formula?: FormulaExpr;
  /** `column.perNight`: a price worked out night by night. */
  perNight?: ColumnPerNightRule;
  /**
   * `column.scale`: the places a decimal keeps — a number, or `currency`: the
   * decimals of the row's own `currency` column, else the connection's.
   */
  scale?: number | 'currency';
  /** `column.venueLocal`: a wall time with no zone is read on the venue's clock. */
  venueLocal?: boolean;
  /** `column.yesNo` applied: a yes/no the source keeps as a whole number (SQLite's 0 and 1). */
  storedAsNumber?: true;
  /**
   * SQLite only: what the app or the add-on that made this column says it
   * holds. A write is held to it as the other engines hold one to the
   * column's type; a column of the owner's own never has it.
   */
  installedAs?: 'number' | 'boolean' | 'json';
  /** `column.normalize`: text stored trimmed (`trim`), or trimmed and in lower case (`email`), or as a code (`code`). */
  normalize?: 'trim' | 'email' | 'code';
  /** `column.retryKey`: where a staff create keeps its retry key (`clientKey`), as a hash. */
  retryKey?: true;
  /**
   * `column.legalVersion`: the legal texts a row was placed under, a
   * version's id (`legal/order-version.ts`), with the columns Adminium writes
   * beside it: when a customer accepted them, and whether they were assumed.
   */
  legalVersion?: { acceptedAt?: string | undefined; assumed?: string | undefined };
  /** `column.lookup`: filled from a code a person types. */
  lookup?: ColumnLookupRule;
  /** `column.band`: filled with the band a number of the row falls in. */
  band?: ColumnBandRule;
  /** `column.linkBy`: filled with the one row whose columns match the row's own. */
  linkBy?: ColumnLinkByRule;
  /**
   * A `column.lookup` among the codes of an add-on's table, as it is stored
   * (`table` is `{addOn, table}`): carried, and acted on only once the add-on
   * is found — it then becomes `lookup`.
   */
  addOnLookup?: Omit<ColumnLookupRule, 'table'> & { table: { addOn: string; table: string } };
  /** `column.addOnLink`: a link into an add-on's table. */
  addOnLink?: ColumnAddOnLink;
  /** `column.tableRef`: the column holds a table's stored name. */
  tableRef?: true;
  /** `column.staff`: the column holds a staff member's id — the one kind a table's `belongs` reads a person from. */
  staff?: true;
  /** `column.mentions`: people are mentioned in this text; `about` is the link to the record a mention there is about. */
  mentions?: true | { about: string };
  /** `column.place`: the column holds a position on the map (`{ lat, lng, by }`), read and checked on every write. */
  place?: true;
  /** `column.area`: the column holds an area on the map (a GeoJSON polygon). */
  area?: true;
  /** `column.announce`: a change of this formula column is told after the save. */
  announce?: true;
  /** `column.ledgerOnly`: only the code of a ledger of the add-on whose table this is writes the column. */
  ledgerOnly?: true;
  /** `column.codeLast4`: the last four characters of the code in `of`. */
  codeLast4?: { of: string };
  /** `column.secondFactor`: whether the staff member in `user` has a second factor, kept by Adminium. */
  secondFactor?: { user: string };
  /** `column.plainText`: no link, no address. */
  plainText?: ColumnPlainText;
  /** `column.customerKey`: a keyed hash of the address in `of`. */
  customerKey?: { of: string };
  /** `column.bounds`: a date never later than today, never earlier than another date. */
  bounds?: { notAfter?: 'today' | EffectiveDateBound; notBefore?: 'now' | EffectiveDateBound };
  /**
   * `column.linkable`: a foreign key that names only a row meeting these
   * conditions, read on the row it names; and (`same`) whose `column` holds
   * what the written row holds in `as`: a column of its own, or
   * `<link>.<column>` of the row a link of it names.
   */
  linkable?: { where?: StateCondition[]; same?: { column: string; as: string }[] };
  /** `column.file`: the column holds files a signed-in person uploaded for it. */
  file?: EffectiveFileRule;
  /** `column.changes`: when, and by whom, the column may change (`crud/change-guards.ts`). */
  changes?: EffectiveChangeGuard[];
  /** `column.history`: the column's earlier values are kept for the audit log only (`crud/removals.ts` reads it). */
  history?: 'audit';
}

/**
 * One guard of `column.changes`, as kept: a change to one of `to` (absent:
 * any change) is made only from one of `from`, only while another column of
 * the row holds one of some values (or is empty, or not), only by the person
 * `by` names, never by one `notBy` names. A person is a staff column of the
 * row, or `<link>.<staff column>` of the row one of its links names.
 */
export interface EffectiveChangeGuard {
  to?: (string | number | boolean)[];
  from?: (string | number | boolean)[];
  while?: { column: string; in: (string | number | boolean)[] } | { column: string; isNull: boolean };
  by?: string;
  notBy?: string[];
  /** On a link to a row of the same table: no change makes a row its own ancestor. */
  notLoop?: true;
}

/**
 * `column.file`, as kept: the kinds of file the column takes (the server's
 * names for what a file's bytes are), the most bytes of each, and — for a
 * column that holds a list (a json column) — how many. One file is its id in
 * a text column; a list is a JSON array of ids.
 */
export interface EffectiveFileRule {
  accept: string[];
  maxBytes: number;
  /** Present: the column holds a list of up to this many. Absent: one file. */
  maxCount?: number;
  /**
   * What a guest may upload into the column through a public entry that lists
   * it: the upload words (`jpg`, `pdf`, `tiff`…), the most bytes of one, and
   * how many one write may name (absent: one).
   */
  upload?: { kinds: string[]; maxBytes: number; maxCount?: number };
}

export interface EffectiveTable extends Omit<TableModel, 'columns'> {
  columns: EffectiveColumn[];
  label?: string;
  labelPlural?: string;
  icon?: string;
  excluded?: boolean;
  keyField?: string;
  /**
   * The booking guard (`table.capacity`), as today's guard reads it: set only
   * when the stored value is the one slot rule a released app writes.
   */
  capacity?: TableCapacityRule;
  /**
   * Every limit the table stores, in order, each with its `kind` filled
   * (`slot` when the stored rule names none). A table whose `capacityRules`
   * holds anything `capacity` does not is guarded by rules not yet enforced.
   */
  capacityRules?: EffectiveCapacityRule[];
  /** Booking people (`table.booking`). */
  booking?: TableBookingRule;
  /** A row takes a resource for a time (`table.occupies`). */
  occupies?: TableOccupiesRule;
  /** A place booked by what a person holds, through the booking door alone (`table.book`); its tables are ids in the snapshot. */
  book?: Book;
  /** The columns of a waiting list only Adminium writes: said by the bookings' own rule (`book.list`), on the list's table. */
  bookList?: readonly string[];
  /** The lines of a sale of which some are for newcomers alone: said by the bookings' rule (`book.newcomer`), on the lines' table. */
  newcomer?: { bookings: string; rule: NonNullable<Book['newcomer']> };
  /** Dated rows made from a weekly timetable (`table.timetable`). */
  timetable?: TableTimetableRule;
  /** The table of leave requests (`table.leave`). */
  leave?: TableLeaveRule;
  /** The table of tickets (`table.desk`). */
  desk?: TableDeskRule;
  /** An app's member table or its periods (`table.membership`). */
  membership?: TableMembershipRule;
  /** A table of a status page's answers (`table.answers`). */
  answers?: TableAnswersRule;
  /** An app's attempts table (`table.quiz`). */
  quiz?: TableQuizRule;
  /** A forms add-on's forms or answers table (`table.formsPart`): a quiz among them is reached through an app's rows. */
  formsPart?: TableFormsPartRule;
  /** A row made from a template gets the template's tasks as its own rows (`table.fromTemplate`). */
  fromTemplate?: TableFromTemplateRule | TableFromTemplateLists;
  /** Its holders are told each morning how many rows run out soon (`table.expiryNotice`). */
  expiryNotice?: TableExpiryNoticeRule;
  /**
   * A document's life (`table.states`). Carried in the model the dashboard
   * reads, so a record page draws a locked row's fields read-only: a field is
   * locked when the row's `states.column` is one of `lock.when` (or a row of
   * `lockedBy` points at it in one of its states) and the field is not in
   * `lock.except`.
   */
  states?: TableStatesRule;
  /** What a row of the table hands to an add-on's ledger (`table.postings`). */
  postings?: TablePosting[];
  /** The ids of the postings an app's manifest stored (the rest are the owner's own). */
  managedPostings?: string[];
  /** Where an add-on lowers the price of this table's rows (`table.adjust`): the app's rule when it ships one, else the owner's. */
  adjust?: TableAdjust;
  /** The price rule is one an app's manifest stored (absent: the owner's own). */
  managedAdjust?: true;
  /** Whether a line's design may be ordered (`table.check`): the app's rule when it ships one, else the owner's. */
  check?: TableCheck;
  /** The postings the owner switched off (`table.switchedOff`). */
  switchedOff?: TableSwitchedOff;
  /** Rows of other tables that lock this table's rows (`lockedWhenReferencedBy`, resolved). */
  lockedBy?: LockedByReference[];
  /** The parents whose state this table's rows are tied to. */
  stateParents?: StateParent[];
  /** Columns rows of other tables keep while they link here (`lockLinked`, resolved). */
  linkLocks?: LinkLock[];
  /** The links this table's states read through, resolved; a link the snapshot cannot follow is in `unresolvedStateLinks`. */
  stateLinks?: StateLink[];
  unresolvedStateLinks?: string[];
  /** How a person belongs to a row (`table.belongs`): what a role's row limit is judged by. Absent: its rows are nobody's. */
  belongs?: BelongsWay[];
  /** Rows read by the people they belong to, and by nobody and nothing else (`table.private`). */
  private?: true;
  /** Only a role naming this table reaches it: no wildcard grant does (`table.access`). */
  access?: 'named';
  /** When, how and by whom a row was changed is read only by a role holding `history` here (`table.history`). */
  history?: 'named';
  /** Every open of a row is logged first; `subject` is the column naming whose record it is (`table.readLog`). */
  readLog?: { subject: string };
  /** What the law protects most (`table.special`): read-logged too, written by Adminium's own doors alone, and in nothing made from rows. */
  special?: TableSpecialRule;
  /** `table.removal`: a removal's reason is asked (or required), and the removed row's history kept (`crud/removals.ts`). */
  removal?: { reason?: true | 'required'; history?: true };
}

/**
 * One way a person belongs to a row, as the table stores it (`table.belongs`):
 * the staff member a column holds (with `person`, the column is a link and
 * `person` the staff column of the row it points at); a table that lists
 * people against the row (its `link` holds this row's key or its `on`
 * column, between `from` and `to` when it names them, and only while its
 * `while` column holds what it names), naming a staff member (`user`) or the
 * people of the row its own link points at (`through.via`); or whoever belongs
 * to the row a link points at (`via`). `through.table` is a table's id. A column marked
 * `identity` is who the row is about: a hand-over leaves it alone.
 */
export type BelongsWay =
  | { column: string; person?: string; set?: 'self' | 'team' | 'anyone'; identity?: true; standIn?: StandInRule }
  | { through: { table: string; link: string; on?: string; user?: string; person?: string; via?: string; from?: string; to?: string; near?: { column: string; daysBefore: number; daysAfter: number }; while?: ListingWhile } }
  | { via: string };

/** Who may put another person in a `belongs` column: holders of `roles` (by slug) listed at the row's `place`, and only a person `among.table` (an id) lists there. */
export interface StandInRule {
  roles: string[];
  place: string;
  among: { table: string; link: string; place: string };
}

/** What a listing row must hold to count: one of some values in a column of it, or that column empty (or not). */
export type ListingWhile = { column: string; in: (string | number | boolean)[] } | { column: string; isNull: boolean };

export interface EffectiveRelation extends Relation {
  label?: string;
}

export interface EffectiveModel extends Omit<DatabaseModel, 'tables' | 'relations'> {
  tables: EffectiveTable[];
  relations: EffectiveRelation[];
}

function tableId(table: TableModel): string {
  return table.id;
}

/** Locale every connection resolves L10n bundles to in v1 (always required). */
const DEFAULT_LOCALE = 'en_US';

/** Resolve one locale→string map to `locale`, falling back to en_US. */
function resolveLocalized(map: unknown, locale: string): string | null {
  if (typeof map !== 'object' || map === null || Array.isArray(map)) return null;
  const rec = map as Record<string, unknown>;
  const candidate = rec[locale] ?? rec[DEFAULT_LOCALE];
  return typeof candidate === 'string' && candidate.length > 0 ? candidate : null;
}

/**
 * Resolve a USER-authored label, which may be either shape.
 *
 * Until now a user rename was a bare string, so an operator who renamed
 * "Records" to "Patients" got one language forever — while `llm.label` rows
 * were already locale maps. That asymmetry is most of what "translations for
 * the micro-SaaS" means in practice, because data labels are the first thing
 * an operator changes.
 *
 * Both shapes are accepted permanently, not transitionally: a bare string is
 * the correct storage for a single-language workspace, and every existing row
 * is one. `''` keeps its established meaning of an explicit clear.
 */
function resolveUserLabel(value: unknown, locale: string): string | null {
  if (typeof value === 'string') return value.length > 0 ? value : null;
  return resolveLocalized(value, locale);
}

/**
 * A choice column's words for its values, in the reader's language.
 *
 * Each value's label takes either shape a user label does: a plain string (an
 * operator's, and every row an app wrote before it kept its labels in each
 * language) or a locale map, resolved like a column's name — theirs, else US
 * English. Both are read for good, so older rows need no migration. A value
 * with nothing to show for this reader is left out and reads as its raw value.
 */
export function resolveEnumLabels(labels: unknown, locale: string = DEFAULT_LOCALE): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) return out;
  for (const [value, label] of Object.entries(labels as Record<string, unknown>)) {
    const text = resolveUserLabel(label, locale);
    if (text !== null) out[value] = text;
  }
  return out;
}

/**
 * A `column.options` rule with each value's word in the reader's language.
 *
 * An inline value's label takes the same two shapes a value label does — a
 * plain string, or one per locale an app installed — and resolves the same
 * way; a value with nothing to show for this reader loses its label and reads
 * as its raw value. A named list passes through: it is resolved where the
 * reader's language is known, from the list itself.
 */
export function resolveColumnOptions(value: unknown, locale: string = DEFAULT_LOCALE): ColumnOptions {
  const options = value as { list?: unknown; values?: unknown };
  if (!Array.isArray(options.values)) return value as ColumnOptions;
  return {
    values: (options.values as (Omit<ColumnOptionItem, 'label'> & { label?: unknown })[]).map(({ label, ...item }) => {
      const text = label === undefined ? null : resolveUserLabel(label, locale);
      return text === null ? item : { ...item, label: text };
    }),
  };
}

/**
 * Effective table-label map (`tableName` → label) from active override rows.
 * Provenance user > llm > heuristic: a user `table.label` row beats an
 * accepted `llm.label` bundle for the same table REGARDLESS of created_at
 * order; within one origin, later rows win. `llm.label` values are localized
 * bundles — resolved to the connection's default locale (en_US).
 *
 * Shared by {@link applyOverrides} (the read path) and the generation
 * pipeline (`generate/run.ts` overlays it onto the parsed model so generated
 * page titles — and through `adminium_pages`, the sidebar nav — carry
 * renames).
 */
export function activeTableLabels(
  overrides: readonly SchemaOverride[],
  defaultLocale: string = DEFAULT_LOCALE,
): Map<string, string> {
  const labels = new Map<string, string>();
  const userLabeled = new Set<string>();
  for (const row of overrides) {
    if (row.status !== 'active') continue;
    const op: string = row.op;
    if (op === 'table.label') {
      // ANY active user row locks the table against llm bundles — including a
      // degenerate empty label (the write path now rejects '', but legacy rows
      // may exist). '' acts as an explicit clear so later-row-wins holds
      // verbatim without ever emitting a label the engine's min(1) forbids.
      userLabeled.add(row.tableName);
      const label = resolveUserLabel(row.value.label, defaultLocale);
      if (label !== null) {
        labels.set(row.tableName, label);
      } else {
        labels.delete(row.tableName);
      }
    } else if (op === 'llm.label' && row.columnName === null && !userLabeled.has(row.tableName)) {
      const resolved = resolveLocalized(row.value.label, defaultLocale);
      if (resolved !== null) labels.set(row.tableName, resolved);
    }
  }
  return labels;
}

/** The engine's own tag set, for the ops that store one as a free string. */
const KNOWN_SEMANTIC_TAGS: ReadonlySet<string> = new Set(SEMANTIC_TAGS);

function isSemanticTag(value: unknown): value is SemanticTag {
  return typeof value === 'string' && KNOWN_SEMANTIC_TAGS.has(value);
}

/**
 * Stamp an asserted tag onto a column's semantics, keeping everything else the
 * classifier decided (flags, format, pair).
 *
 * `confidence: 1, source: 'override'` is the assertion itself: a human said so,
 * which is as certain as a declared fact and is the precedence marker every
 * downstream reader tests. Shared by the read path below and the composition
 * overlay above it so the two can never stamp differently.
 */
function stampSemantic(existing: ColumnSemantics | null, primary: SemanticTag): ColumnSemantics {
  const base: ColumnSemantics = existing ?? {
    primary,
    flags: { secret: false, pii: null, maskedByDefault: false },
    format: null,
    pair: null,
    confidence: 1,
    source: 'override',
  };
  return { ...base, primary, confidence: 1, source: 'override' };
}

/**
 * The tag each active `column.semanticType` row asserts, keyed
 * `tableName\u0000columnName`. Later rows win, as everywhere else here.
 *
 * A tag the engine does not know is DROPPED rather than stamped: the stored
 * payload types `semanticType` as a free string (`json-payloads.ts`), so this
 * is the only place the enum is enforced, and a junk tag reaching a candidate
 * rule silently changes which pages a table can back.
 *
 * Shared by {@link applyOverrides} (the read path) and
 * {@link applyColumnSemanticOverrides} (the composition path).
 */
export function activeColumnSemantics(
  overrides: readonly SchemaOverride[],
): Map<string, SemanticTag> {
  const tags = new Map<string, SemanticTag>();
  for (const row of overrides) {
    if (row.status !== 'active') continue;
    if ((row.op as string) !== 'column.semanticType' || row.columnName === null) continue;
    if (!isSemanticTag(row.value.semanticType)) continue;
    tags.set(`${row.tableName}\u0000${row.columnName}`, row.value.semanticType);
  }
  return tags;
}

/**
 * Overlay active column-semantic overrides onto a PARSED `DatabaseModel` — the
 * composition path's counterpart to {@link applyOverrides}.
 *
 * It cannot just call `applyOverrides`: that returns an `EffectiveModel`
 * carrying display-layer fields (`label`, `hidden`, `excluded`, …) that the
 * strict engine schema rejects, and it folds in ops composition has no business
 * seeing. What composition needs is exactly one thing — the column's semantic —
 * on a model that is still a `DatabaseModel`.
 *
 * The loop was open at the same end `applyAcceptedRelations` closed for
 * relations. An operator opened Studio's Column Inspector, tagged `date` as
 * `event-timestamp`, saved — and the calendar page still refused to compose,
 * because `composeForTable` and `generate/run.ts` both re-parsed the RAW
 * snapshot. The override changed what CRUD showed and nothing about what a page
 * could be built from. Everything below the call site was already correct:
 * `toClassifiedInput` (engine `generate/archetype.ts`) prefers a stamped
 * semantic whose `source` is not `heuristic` over the recomputed one, so
 * stamping here is the entire unlock.
 *
 * A row naming a column the schema has since dropped is skipped, the same way a
 * stale relation override is — drift must not fail a run. The model is returned
 * untouched, not cloned, when no row applies.
 */
export function applyColumnSemanticOverrides(
  model: DatabaseModel,
  overrides: readonly SchemaOverride[],
): DatabaseModel {
  const tags = activeColumnSemantics(overrides);
  if (tags.size === 0) return model;

  let changed = false;
  const tables = model.tables.map((table) => {
    let touched = false;
    const columns = table.columns.map((column) => {
      const tag = tags.get(`${table.id}\u0000${column.name}`);
      if (tag === undefined) return column;
      touched = true;
      return { ...column, semantics: stampSemantic(column.semantics, tag) };
    });
    if (!touched) return table;
    changed = true;
    return { ...table, columns };
  });
  return changed ? { ...model, tables } : model;
}

/**
 * The answers a column's `column.options` list gives, keyed
 * `tableName\u0000columnName`.
 *
 * Only the INLINE variant. `{ list: '<name>' }` names a shared list that lives
 * in settings, and resolving it needs a read this pure function does not have;
 * a column pointing at one keeps whatever values the database itself declares.
 */
function activeColumnOptionValues(
  overrides: readonly SchemaOverride[],
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const row of overrides) {
    if (row.status !== 'active') continue;
    if ((row.op as string) !== 'column.options' || row.columnName === null) continue;
    const values = (row.value as unknown as ColumnOptions | undefined);
    if (values === undefined || !('values' in values)) continue;
    const list = values.values
      .map((item) => item.value)
      .filter((value) => typeof value === 'string' && value.length > 0);
    if (list.length === 0) continue;
    out.set(`${row.tableName}\u0000${row.columnName}`, list);
  }
  return out;
}

/**
 * Project an admin's `column.options` list onto the model as a real enum.
 *
 * THIS IS THE SECOND HALF OF A REPAIR NOBODY WOULD HAVE SEEN FAIL. A board's
 * requirement reaches into the enum's VALUES, not just the column's semantic —
 * a `status` of `bronze|silver|gold` has the right type, the right semantic and
 * still no board. And `addColumns` cannot carry values: `AddColumn` holds a
 * `DesiredColumn`, and only `DesiredTable` has an `enumValues` map. So a repair
 * that adds a status column has exactly one channel for the values it must
 * hold, and it is this override.
 *
 * Without this projection that channel is a dead end. The candidate rules read
 * `enumValues` from `model.enums` through `column.enumRef`
 * (`generate/archetype.ts#enumValuesFor`) and have no idea `column.options`
 * exists, so the values would be stored, shown in every form, and invisible to
 * the one question the repair was performed to change. The operator would watch
 * a schema change succeed and the board still refuse.
 *
 * A column that ALREADY carries an `enumRef` is left alone: the database's own
 * enum or CHECK is the stronger statement, and an admin's answer list is a
 * display choice layered over it rather than a replacement for it.
 */
export function applyColumnOptionValues(
  model: DatabaseModel,
  overrides: readonly SchemaOverride[],
): DatabaseModel {
  const values = activeColumnOptionValues(overrides);
  if (values.size === 0) return model;

  const enums = [...model.enums];
  let changed = false;
  const tables = model.tables.map((table) => {
    let touched = false;
    const columns = table.columns.map((column) => {
      if (column.enumRef !== null) return column;
      const list = values.get(`${table.id}\u0000${column.name}`);
      if (list === undefined) return column;
      // `${tableId}.${column}` is the id shape the adapters already mint for a
      // CHECK-derived enum, so nothing downstream has to tell the two apart.
      const id = `${table.id}.${column.name}`;
      enums.push({ id, name: column.name, values: list, source: 'check' });
      touched = true;
      return { ...column, enumRef: id };
    });
    if (!touched) return table;
    changed = true;
    return { ...table, columns };
  });
  return changed ? { ...model, tables, enums } : model;
}

/**
 * Every override op that changes WHAT A PAGE CAN BE BUILT FROM, folded onto a
 * parsed model in one call.
 *
 * The distinction this name draws is the useful one. `applyOverrides` answers
 * "what should a reader see" and folds in labels, masks and write
 * rules — none of which composition may look at, and all of which turn the
 * model into a shape the strict engine schema rejects. This answers "what can
 * this table back", and its members are exactly the ops a candidate rule reads:
 * the column's semantic, the values an enum column may hold, whether a whole
 * number is a yes/no, a place or an area, and the mark that keeps a column off
 * lists.
 *
 * Both call sites (`composeForTable` and `generate/run.ts`) take this one, so a
 * new op that changes composition is added in one place and cannot reach one
 * path while missing the other — which is the bug both halves of this function
 * exist to fix.
 */
export function applyCompositionOverrides(
  model: DatabaseModel,
  overrides: readonly SchemaOverride[],
): DatabaseModel {
  return applyHiddenColumns(applyGeoColumns(applyYesNoColumns(applyColumnOptionValues(applyColumnSemanticOverrides(model, overrides), overrides), overrides), overrides), overrides);
}

/**
 * A column called a place or an area (`column.place`, `column.area`), on the
 * model a page is composed from — the composition path's half of those two
 * cases in {@link applyOverrides}.
 *
 * A reader's model said so and the generator never heard: it parses the
 * snapshot, where the column is only JSON (TEXT on SQLite). So no map was
 * offered over a place column, and a generated list and form left the column
 * out altogether, as they leave out any JSON.
 */
export function applyGeoColumns(model: DatabaseModel, overrides: readonly SchemaOverride[]): DatabaseModel {
  const marked = new Map<string, 'place' | 'area'>();
  for (const row of overrides) {
    if (row.status !== 'active' || row.columnName === null) continue;
    const op = row.op as string;
    if (op === 'column.place') marked.set(`${row.tableName}\u0000${row.columnName}`, 'place');
    else if (op === 'column.area') marked.set(`${row.tableName}\u0000${row.columnName}`, 'area');
  }
  if (marked.size === 0) return model;

  let changed = false;
  const tables = model.tables.map((table) => {
    let touched = false;
    const columns = table.columns.map((column) => {
      const kind = marked.get(`${table.id}\u0000${column.name}`);
      if (kind === undefined) return column;
      touched = true;
      return kind === 'place' ? { ...column, place: true as const } : { ...column, area: true as const };
    });
    if (!touched) return table;
    changed = true;
    return { ...table, columns };
  });
  return changed ? { ...model, tables } : model;
}

/**
 * A column marked as kept off lists and forms (`column.hidden`), on the model a
 * page is composed from. The generator never heard of the mark, so a page whose
 * app named no columns listed them, and so did every list of related rows,
 * which borrows that page's columns.
 */
export function applyHiddenColumns(model: DatabaseModel, overrides: readonly SchemaOverride[]): DatabaseModel {
  const marked = new Map<string, boolean>();
  for (const row of overrides) {
    if (row.status !== 'active' || (row.op as string) !== 'column.hidden' || row.columnName === null) continue;
    marked.set(`${row.tableName}\u0000${row.columnName}`, row.value.hidden === true);
  }
  if (![...marked.values()].includes(true)) return model;
  return {
    ...model,
    tables: model.tables.map((table) =>
      table.columns.some((column) => marked.get(`${table.id}\u0000${column.name}`) === true)
        ? { ...table, columns: table.columns.map((column) => (marked.get(`${table.id}\u0000${column.name}`) === true ? { ...column, hidden: true } : column)) }
        : table,
    ),
  };
}

/**
 * A SQLite column marked a yes/no (`column.yesNo`), as the type a page is
 * composed from — the composition path's half of the `column.yesNo` case in
 * {@link applyOverrides}, under the same conditions.
 *
 * A reader's model called the column a yes/no and a page generated a moment
 * later stored `integer` for it, because generation parses the snapshot: the
 * form drew a number box for a column the table designer had just made as
 * "Yes / No".
 */
export function applyYesNoColumns(model: DatabaseModel, overrides: readonly SchemaOverride[]): DatabaseModel {
  if (model.dialect !== 'sqlite') return model;
  const marked = new Set<string>();
  for (const row of overrides) {
    if (row.status !== 'active' || (row.op as string) !== 'column.yesNo' || row.columnName === null) continue;
    if (row.value.yesNo === true) marked.add(`${row.tableName}\u0000${row.columnName}`);
  }
  if (marked.size === 0) return model;

  let changed = false;
  const tables = model.tables.map((table) => {
    let touched = false;
    const columns = table.columns.map((column) => {
      if (column.logicalType !== 'integer' && column.logicalType !== 'bigint') return column;
      if (!marked.has(`${table.id}\u0000${column.name}`)) return column;
      touched = true;
      return { ...column, logicalType: 'boolean' as const };
    });
    if (!touched) return table;
    changed = true;
    return { ...table, columns };
  });
  return changed ? { ...model, tables } : model;
}

/**
 * The tables' and columns' own names — renames, and the names an app installed
 * — laid onto a model a page is composed from, so its headings, titles and
 * counts read "Reservations" and "Party size", not `pos_reservations` and
 * `party_size`.
 *
 * Resolved exactly as a reader's model resolves them ({@link applyOverrides},
 * provenance user > llm), in the connection's default locale: a stored page
 * holds one language.
 */
export function withEffectiveLabels(model: DatabaseModel, overrides: readonly SchemaOverride[]): DatabaseModel {
  const effective = new Map(applyOverrides(model, overrides).tables.map((table) => [table.id, table]));
  return {
    ...model,
    tables: model.tables.map((table) => {
      const named = effective.get(tableId(table));
      if (named === undefined) return table;
      const labels = new Map(named.columns.flatMap((column) => (column.label === undefined ? [] : [[column.name, column.label] as const])));
      // A composed title names the table as a collection: its plural, where it has one.
      const title = named.labelPlural ?? named.label;
      return {
        ...table,
        ...(title === undefined ? {} : { label: title }),
        columns: table.columns.map((column) => {
          const label = labels.get(column.name);
          return label === undefined ? column : { ...column, label };
        }),
      };
    }),
  };
}

/**
 * Fold the `relation.add` / `relation.remove` ops of a set of active
 * overrides onto a relation list, in created_at order (later-row-wins, so
 * add-then-remove and remove-then-add both mean what they read like).
 *
 * An accepted relation enters at `kind: 'override'`, `confidence: 1`: a human
 * decision is as certain as a declared foreign key, and outranks the 0.8 gate
 * every downstream detector applies. A removal matches STRUCTURALLY, on
 * (fromTable, fromColumn, toTable), not by id, which is what lets it suppress
 * a `declared-fk` and an `inferred-name` alike.
 *
 * Extracted from {@link applyOverrides} because the read path was the only
 * caller: `generate/run.ts` re-parsed the raw snapshot and never saw these
 * ops, so a relation a user accepted in the Studio remap editor showed up in
 * the schema browser and then vanished from the next regeneration. Both paths
 * now fold the same ops the same way.
 */
export function applyRelationOverrides(
  relations: readonly Relation[],
  overrides: readonly SchemaOverride[],
): Relation[] {
  let result: Relation[] = [...relations];
  for (const row of overrides) {
    if (row.status !== 'active') continue;
    const value: Record<string, unknown> = row.value;
    if ((row.op as string) === 'relation.add') {
      const from = row.tableName;
      const relation: Relation = {
        id: `override:${from}.${String(value.fromColumn)}->${String(value.toTable)}`,
        kind: 'override',
        cardinality:
          value.cardinality === 'many-to-one' ? 'one-to-many' : (value.cardinality as never),
        from: { tableId: from, columns: [value.fromColumn as string] },
        to: { tableId: value.toTable as string, columns: [value.toColumn as string] },
        through: null,
        onDelete: null,
        onUpdate: null,
        selfReferential: from === value.toTable,
        confidence: 1,
        // A virtual relation is a badge Adminium owns, not a row in the
        // customer's catalog — so there is no constraint name to carry, and
        // that absence is what tells a DDL plan it cannot DROP this one
        // .
        constraintName: null,
      };
      // An accepted relation SUPERSEDES the inferred one it was accepted
      // from: rule 1 emits `inferred-name:orders(customer_id)->customers(id)`
      // for the same pair, and keeping both would leave two edges between the
      // same two tables — a duplicate FK chip on every card, and a duplicated
      // join in the generated list page.
      result = [
        ...result.filter(
          (r) =>
            r.id !== relation.id &&
            !(
              r.through === null &&
              r.from.tableId === relation.from.tableId &&
              r.from.columns.length === 1 &&
              r.from.columns[0] === relation.from.columns[0] &&
              r.to.tableId === relation.to.tableId
            ),
        ),
        relation,
      ];
    } else if ((row.op as string) === 'relation.remove') {
      result = result.filter(
        (r) =>
          !(
            r.from.tableId === row.tableName &&
            r.from.columns.includes(value.fromColumn as string) &&
            r.to.tableId === value.toTable
          ),
      );
    }
  }
  return result;
}

export interface ApplyOverridesOptions {
  /**
   * The reader's locale (`de_DE`): the one every label kept in several
   * languages resolves to — names, `llm.label` bundles and a choice column's
   * value labels, its inline `column.options` words included. Absent, en_US.
   */
  defaultLocale?: string;
  /**
   * Where a link into an add-on's table points on this database, by the
   * add-on's key, its short name for the table, and the table the link sits
   * on (`apps/add-on-tables.ts`). Absent, or answering null: the link is
   * inert — its `tableId` stays null and a lookup through it is not made.
   */
  addOnTables?:
    | (((addOn: string, ref: string, fromTableId: string | null) => { tableId: string; key: string | null } | null) & {
        /** What the columns an install made on SQLite hold, by table id and column name. */
        installed?: ReadonlyMap<string, ReadonlyMap<string, 'number' | 'boolean' | 'json'>>;
      })
    | undefined;
}

/** Every link a table's states read through: linked conditions, moments on a linked row, the rows effects move, the row a new row supersedes by. */
function stateVias(states: TableStatesRule): string[] {
  const moments = (m: Moment | undefined): string[] => (m === undefined ? [] : [m, ...(m.or ?? [])].flatMap((one) => (one.via === undefined ? [] : [one.via])));
  const conditions = (requires: { linked?: LinkedCondition[] | undefined; time?: TimeCondition | undefined } | undefined): string[] => [
    ...(requires?.linked ?? []).map((l) => l.via),
    ...moments(requires?.time?.after),
    ...moments(requires?.time?.before),
  ];
  const moves = Object.values(states.moves).flatMap((list) => list.flatMap((move) => (typeof move === 'string' ? [] : conditions(move.requires))));
  return [
    ...new Set([
      ...moves,
      ...conditions(states.create?.requires),
      ...(states.late ?? []).flatMap((late) => moments(late.moment)),
      ...(states.effects ?? []).flatMap((effect) => (isChangeEffect(effect) ? [effect.on.change] : isGiveEffect(effect) ? giveVias(effect) : [effect.via])),
      // The row the earlier rows share, held first so two new rows on it take their turns.
      ...(states.supersedes === undefined ? [] : [states.supersedes.by]),
    ]),
  ];
}

/**
 * The links a table's states read through, each followed as the write path
 * follows a link: one column to another table's one-column key. A link the
 * snapshot cannot follow (its foreign key dropped) is kept apart: a move
 * reading through it is refused, never judged on nothing.
 */
function resolveStateLinks(table: EffectiveTable, tables: ReadonlyMap<string, EffectiveTable>, relations: readonly Relation[]): void {
  const states = table.states;
  if (states === undefined) return;
  const id = tableId(table as TableModel);
  const links: StateLink[] = [];
  const unresolved: string[] = [];
  for (const via of stateVias(states)) {
    const relation = relations.find(
      (r) => r.through === null && r.from.tableId === id && r.from.columns.length === 1 && r.from.columns[0] === via && r.to.columns.length === 1,
    );
    if (relation === undefined || !tables.has(relation.to.tableId)) unresolved.push(via);
    else links.push({ via, table: relation.to.tableId, key: relation.to.columns[0] as string });
  }
  if (links.length > 0) table.stateLinks = links;
  if (unresolved.length > 0) table.unresolvedStateLinks = unresolved;
}

/**
 * Tie every table's states to the tables they reach: a table another's
 * `lockedWhenReferencedBy` names learns which rows lock it, and a child table
 * learns its parent's lock and states — so a write to one table can be
 * judged from that table alone, whichever door it comes through. A reference
 * to a table that is gone, or that keeps no states, ties nothing.
 */
function tieStates(tables: ReadonlyMap<string, EffectiveTable>, relations: readonly Relation[]): void {
  for (const table of tables.values()) {
    delete table.lockedBy;
    delete table.stateParents;
    delete table.linkLocks;
    delete table.stateLinks;
    delete table.unresolvedStateLinks;
  }
  for (const table of tables.values()) resolveStateLinks(table, tables, relations);
  for (const table of tables.values()) {
    const states = table.states;
    if (states === undefined) continue;
    const lockedBy: LockedByReference[] = [];
    for (const ref of states.lockedWhenReferencedBy ?? []) {
      const column = tables.get(ref.table)?.states?.column;
      if (column !== undefined) lockedBy.push({ table: ref.table, via: ref.via, column, in: ref.in });
    }
    if (lockedBy.length > 0) table.lockedBy = lockedBy;
  }
  for (const table of tables.values()) {
    const states = table.states;
    const key = table.primaryKey[0];
    if (states === undefined || key === undefined || table.primaryKey.length !== 1) continue;
    for (const [childId, rule] of Object.entries(states.children ?? {})) {
      const child = tables.get(childId);
      if (child === undefined || !child.columns.some((c) => c.name === rule.via)) continue;
      /*
       * The rows the child's links point at, each through a relation the
       * snapshot has (one column to one column). A link that leads nowhere
       * the model knows locks nothing: there is no row to hold.
       */
      const links: { via: string; table: string; key: string; columns: string[] }[] = [];
      const unresolved: string[] = [];
      for (const [link, columns] of Object.entries(rule.lockLinked ?? {})) {
        const relation = relations.find(
          (r) => r.through === null && r.from.tableId === childId && r.from.columns.length === 1 && r.from.columns[0] === link && r.to.columns.length === 1,
        );
        const target = relation === undefined ? undefined : tables.get(relation.to.tableId);
        /*
         * A link the model cannot follow (its foreign key dropped, its table
         * gone) or a kept column its table no longer has: the rule can no
         * longer be kept in full, and saying nothing would let a line bill a
         * row whose hours then change. Fail closed: nothing new is linked
         * through it. What can still be kept is.
         */
        if (relation === undefined || target === undefined) {
          unresolved.push(link);
          continue;
        }
        const targetKey = relation.to.columns[0] as string;
        const kept = columns.filter((name) => target.columns.some((c) => c.name === name));
        if (kept.length !== columns.length) unresolved.push(link);
        links.push({ via: link, table: relation.to.tableId, key: targetKey, columns: kept });
        (target.linkLocks ??= []).push({
          table: childId,
          name: child.name,
          via: link,
          key: targetKey,
          columns: kept,
          parent: { table: tableId(table as TableModel), key, via: rule.via, column: states.column },
          // Only a link the parent's state lets go of stops locking in that state.
          releasedIn: rule.release !== undefined && rule.release.columns.includes(link) ? rule.release.when : [],
        });
      }
      (child.stateParents ??= []).push({
        table: tableId(table as TableModel),
        name: table.name,
        key,
        via: rule.via,
        column: states.column,
        lockedIn: states.lock?.when ?? [],
        lockedBy: table.lockedBy ?? [],
        ...(rule.lock === undefined ? {} : { lock: rule.lock }),
        ...(rule.parentIn === undefined ? {} : { parentIn: rule.parentIn }),
        ...((rule.createIn ?? rule.parentIn) === undefined ? {} : { createIn: rule.createIn ?? rule.parentIn }),
        ...((rule.changeIn ?? rule.parentIn) === undefined ? {} : { changeIn: rule.changeIn ?? rule.parentIn }),
        ...(rule.clearOnCreate === undefined ? {} : { clearOnCreate: rule.clearOnCreate }),
        ...(rule.moveOnCreate === undefined ? {} : { moveOnCreate: rule.moveOnCreate }),
        ...(rule.release === undefined ? {} : { release: rule.release }),
        ...(links.length === 0 ? {} : { links }),
        ...(unresolved.length === 0 ? {} : { unresolvedLinks: unresolved }),
      });
    }
  }
}

/**
 * Which columns are secrets, once every rule is in.
 *
 * The classifier guesses a secret from a column's name (`…token…`,
 * `…password…`), and a secret is carried by no response, to anyone. A rule
 * that fills a column says nothing about who may read it: a `code` column
 * whose name reads like a secret stays one. It is shown only where somebody
 * said so, in `column.secret`:
 *
 *  - the operator (`user`), in Studio — a save that stops a column being a
 *    secret needs Super Admin (`routes/schema`). Their word wins over any
 *    other, and so does a `secret` tag they gave the column: an app never
 *    takes back what the operator hid;
 *  - an app, on a table its install created and nowhere else
 *    (`apps/manifest-rules.ts`): its own `share_token`, whose code is the
 *    link the studio sends, is shown to the staff who read the table.
 *
 * What a public caller is offered is decided apart (`public-api/endpoint.ts`,
 * `public-api/scope.ts`): a code is shown there only where an entry names it,
 * and a shared link's never.
 *
 * A column that is not a secret after all loses what the guess made of it:
 * its tag, and the mask introspection wrote for it — a mask a person or an
 * app wrote, or one for a kind of personal data, stays.
 */
function settleSecrets(
  tables: Iterable<EffectiveTable>,
  said: { operator: ReadonlyMap<EffectiveColumn, boolean>; other: ReadonlyMap<EffectiveColumn, boolean> },
  maskedForSecret: ReadonlySet<EffectiveColumn>,
): void {
  for (const table of tables) {
    for (const column of table.columns) {
      const semantics = column.semantics ?? null;
      const guessed = semantics !== null && (semantics.flags.secret || semantics.primary === 'secret');
      const tagged = semantics?.primary === 'secret' && semantics.source === 'override';
      const secret = said.operator.get(column) ?? said.other.get(column) ?? (tagged || guessed);
      if (secret) {
        if (!guessed || semantics?.flags.secret !== true) {
          column.semantics = {
            ...(semantics ?? { primary: 'secret', format: null, pair: null, confidence: 1, source: 'override' }),
            flags: { pii: semantics?.flags.pii ?? null, secret: true, maskedByDefault: true },
          };
        }
        continue;
      }
      if (semantics === null || !guessed) continue;
      column.semantics = {
        ...semantics,
        primary: semantics.primary === 'secret' ? 'plain' : semantics.primary,
        flags: { ...semantics.flags, secret: false, maskedByDefault: semantics.flags.pii !== null && semantics.flags.maskedByDefault },
      };
      if (maskedForSecret.has(column)) delete column.masked;
    }
  }
}

/**
 * The model as whatever reads rows FOR SOMEBODY OTHER than the person signed
 * in is given it — a rule, a public door, a kiosk's key, an owner's code:
 * without the private tables, and without the links that touch one. A
 * private table's rows are read by the people they belong to and by nothing
 * that acts for anyone else; taken out here, no door of that kind can name
 * one, whatever it was configured with before the table was marked. A
 * read-logged table goes too, but for the privacy action (`keepLogged`), which
 * must find a person's records and writes the log for what it hands over. A
 * special table goes for that one too: a download names what is kept there
 * and holds none of it, and an erasure takes it by its own path
 * (`special/person.ts`).
 */
export function withoutPrivateTables<M extends Pick<EffectiveModel, 'tables' | 'relations'>>(model: M, opts: { keepLogged?: boolean } = {}): M {
  const held = new Set(model.tables.filter((table) => (opts.keepLogged === true ? table.private === true || table.special !== undefined : closedToOthers(table))).map((table) => table.id));
  if (held.size === 0) return model;
  return {
    ...model,
    tables: model.tables.filter((table) => !held.has(table.id)),
    relations: model.relations.filter((relation) => !held.has(relation.from.tableId) && !held.has(relation.to.tableId) && (relation.through === null || !held.has(relation.through.tableId))),
  };
}

/**
 * A column that holds a staff member names a person, never a row of another
 * table: a link a guesser read into its name (`rep_id` → `reps`, a text
 * holding a user's id against a table's whole-number key) is no link, and
 * nothing may follow it — a message's template, a rule's `rep_id.name`, a
 * mention's record. A foreign key the database keeps, or one a person or an
 * app declared, stays as it was.
 */
function withoutGuessedStaffLinks(relations: EffectiveRelation[], tables: ReadonlyMap<string, EffectiveTable>): EffectiveRelation[] {
  const staff = (tableId: string, columns: readonly string[]): boolean => {
    const table = tables.get(tableId);
    return table !== undefined && columns.some((name) => table.columns.find((column) => column.name === name)?.staff === true);
  };
  return relations.filter((relation) => {
    if (relation.kind !== 'inferred-name' && relation.kind !== 'inferred-join-table') return true;
    if (relation.through !== null) return !staff(relation.through.tableId, [...relation.through.fromColumns, ...relation.through.toColumns]);
    return !staff(relation.from.tableId, relation.from.columns);
  });
}

/** Apply active override rows (already in created_at order) onto a snapshot model. */
export function applyOverrides(
  model: DatabaseModel,
  overrides: readonly SchemaOverride[],
  opts: ApplyOverridesOptions = {},
): EffectiveModel {
  const locale = opts.defaultLocale ?? DEFAULT_LOCALE;
  const effective = structuredClone(model) as unknown as EffectiveModel;
  // Relation add/remove resolves up-front from the ONE shared resolver
  // (`generate/run.ts` calls the same one), so `relation.label` below labels
  // the final set regardless of the order the two rows were written in.
  effective.relations = applyRelationOverrides(effective.relations, overrides);
  const tables = new Map<string, EffectiveTable>(effective.tables.map((t) => [tableId(t as TableModel), t]));
  const columnOf = (table: EffectiveTable | undefined, name: string | null): EffectiveColumn | undefined =>
    table?.columns.find((c) => c.name === name);
  // What `column.secret` says of a column — the operator's word apart from an
  // app's — and the masks introspection wrote for a secret guess alone.
  const secretSaid = { operator: new Map<EffectiveColumn, boolean>(), other: new Map<EffectiveColumn, boolean>() };
  const maskedForSecret = new Set<EffectiveColumn>();

  // Provenance user > llm for COLUMN labels too: a user `column.label` row
  // locks its column against the llm bundle regardless of created_at order.
  const userLabeledColumns = new Set<string>();
  for (const row of overrides) {
    if (row.status === 'active' && (row.op as string) === 'column.label' && row.columnName !== null) {
      userLabeledColumns.add(`${row.tableName}\u0000${row.columnName}`);
    }
  }

  for (const row of overrides) {
    if (row.status !== 'active') continue;
    const table = tables.get(row.tableName);
    const value: Record<string, unknown> = row.value;
    switch (row.op as string) {
      case 'table.label': {
        if (table === undefined) break;
        // Empty label = explicit clear (legacy rows only — the write path
        // rejects ''); mirrors activeTableLabels so both paths agree. A
        // locale map resolves for the viewer's locale.
        const label = resolveUserLabel(value.label, locale);
        if (label !== null) table.label = label;
        else delete table.label;
        const plural = resolveUserLabel(value.labelPlural, locale);
        if (plural !== null) table.labelPlural = plural;
        if (typeof value.icon === 'string') table.icon = value.icon;
        break;
      }
      case 'table.exclude': {
        if (table !== undefined) table.excluded = value.excluded === true;
        break;
      }
      case 'table.keyField': {
        if (table !== undefined) table.keyField = value.column as string;
        break;
      }
      case 'table.capacity': {
        if (table === undefined) break;
        const stored = value as unknown as CapacityRule | { rules: CapacityRule[] };
        const rules = 'rules' in stored ? stored.rules : [stored];
        table.capacityRules = rules.map((rule) => ({ ...rule, kind: rule.kind ?? 'slot' }) as EffectiveCapacityRule);
        const { kind, ...rest } = ('rules' in stored ? {} : stored) as CapacityRule;
        if ((kind === undefined || kind === 'slot') && isLegacyCapacity(rest as CapacityRule)) table.capacity = rest as unknown as TableCapacityRule;
        else delete table.capacity;
        break;
      }
      case 'table.booking': {
        if (table !== undefined) table.booking = value as unknown as TableBookingRule;
        break;
      }
      case 'table.occupies': {
        if (table !== undefined) table.occupies = value as unknown as TableOccupiesRule;
        break;
      }
      case 'table.book': {
        if (table !== undefined) table.book = value as unknown as Book;
        const list = table?.book?.list;
        const listed = list === undefined ? undefined : tables.get(list.table);
        if (list !== undefined && listed !== undefined) listed.bookList = bookListColumns(list);
        const newcomer = table?.book?.newcomer;
        const lines = newcomer === undefined ? undefined : tables.get(newcomer.table);
        if (table !== undefined && newcomer !== undefined && lines !== undefined) lines.newcomer = { bookings: table.id, rule: newcomer };
        break;
      }
      case 'table.timetable': {
        if (table !== undefined) table.timetable = value as unknown as TableTimetableRule;
        break;
      }
      case 'table.leave': {
        if (table !== undefined) table.leave = value as unknown as TableLeaveRule;
        break;
      }
      case 'table.desk': {
        if (table !== undefined) table.desk = value as unknown as TableDeskRule;
        break;
      }
      case 'table.membership': {
        if (table !== undefined) table.membership = value as unknown as TableMembershipRule;
        break;
      }
      case 'table.answers': {
        if (table !== undefined) table.answers = value as unknown as TableAnswersRule;
        break;
      }
      case 'table.quiz': {
        if (table !== undefined) table.quiz = value as unknown as TableQuizRule;
        break;
      }
      case 'table.formsPart': {
        if (table !== undefined) table.formsPart = value as unknown as TableFormsPartRule;
        break;
      }
      case 'table.expiryNotice': {
        if (table !== undefined) table.expiryNotice = value as unknown as TableExpiryNoticeRule;
        break;
      }
      case 'table.fromTemplate': {
        if (table !== undefined) table.fromTemplate = value as unknown as TableFromTemplateRule | TableFromTemplateLists;
        break;
      }
      case 'table.states': {
        if (table !== undefined) table.states = value as unknown as TableStatesRule;
        break;
      }
      case 'table.postings': {
        // A manifest's row and an owner's may both be there: the table carries every posting of both.
        const added = (value as unknown as { postings: TablePosting[] }).postings ?? [];
        if (table === undefined) break;
        // One rule a name: where an app's rule and the owner's share one (an update brought a name the owner had used), the app's
        // stands and the owner's is read as not there — two rules of one name would write the same receipt twice.
        const ids = new Set(added.map((posting) => posting.id));
        if (row.origin === 'app') {
          table.postings = [...(table.postings ?? []).filter((posting) => !ids.has(posting.id)), ...added];
          table.managedPostings = [...(table.managedPostings ?? []), ...added.map((posting) => posting.id)];
        } else {
          const managed = new Set(table.managedPostings ?? []);
          table.postings = [...(table.postings ?? []), ...added.filter((posting) => !managed.has(posting.id))];
        }
        break;
      }
      case 'table.adjust': {
        // One rule a table. Where an app's and an owner's are both stored, the app's stands: an update keeps it current.
        if (table !== undefined && (table.adjust === undefined || row.origin === 'app')) {
          table.adjust = value as unknown as TableAdjust;
          if (row.origin === 'app') table.managedAdjust = true;
        }
        break;
      }
      case 'table.check': {
        // One rule a table. Where an app's and an owner's are both stored, the app's stands.
        if (table !== undefined && (table.check === undefined || row.origin === 'app')) table.check = value as unknown as TableCheck;
        break;
      }
      case 'table.switchedOff': {
        if (table === undefined) break;
        const stored = value as unknown as TableSwitchedOff;
        table.switchedOff = { postings: [...(stored.postings ?? [])], ...(stored.adjust === true ? { adjust: true as const } : {}) };
        break;
      }
      case 'column.addOnLink': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.addOnLink = { addOn: String(value.addOn), table: String(value.table), tableId: null, key: null };
        break;
      }
      case 'column.staff': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.staff = true;
        break;
      }
      case 'column.mentions': {
        const column = columnOf(table, row.columnName);
        const said = (value as { mentions?: unknown }).mentions;
        if (column !== undefined) column.mentions = typeof said === 'object' && said !== null ? { about: String((said as { about: unknown }).about) } : true;
        break;
      }
      case 'column.place': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.place = true;
        break;
      }
      case 'column.area': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.area = true;
        break;
      }
      case 'column.linkable': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) {
          const rule = value as { where?: StateCondition[]; same?: { column: string; as: string }[] };
          column.linkable = { ...(rule.where === undefined ? {} : { where: structuredClone(rule.where) }), ...(rule.same === undefined ? {} : { same: structuredClone(rule.same) }) };
        }
        break;
      }
      case 'column.file': {
        const column = columnOf(table, row.columnName);
        const rule = value as { accept: string[]; maxBytes: number; maxCount?: number; upload?: { kinds: string[]; maxBytes: number; maxCount?: number } };
        const upload = rule.upload;
        if (column !== undefined) {
          column.file = {
            accept: [...rule.accept],
            maxBytes: rule.maxBytes,
            ...(rule.maxCount === undefined ? {} : { maxCount: rule.maxCount }),
            ...(upload === undefined ? {} : { upload: { kinds: [...upload.kinds], maxBytes: upload.maxBytes, ...(upload.maxCount === undefined ? {} : { maxCount: upload.maxCount }) } }),
          };
        }
        break;
      }
      case 'column.changes': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.changes = structuredClone((value as unknown as { guards: EffectiveChangeGuard[] }).guards);
        break;
      }
      case 'table.belongs': {
        // One rule a table. Where an app's and an owner's are both stored, the app's stands: an update keeps it current.
        if (table !== undefined && (table.belongs === undefined || row.origin === 'app')) table.belongs = structuredClone((value as unknown as { ways: BelongsWay[] }).ways);
        break;
      }
      case 'table.private': {
        if (table !== undefined) table.private = true;
        break;
      }
      case 'table.access': {
        if (table !== undefined) table.access = 'named';
        break;
      }
      case 'table.history': {
        if (table !== undefined) table.history = 'named';
        break;
      }
      case 'table.special': {
        if (table !== undefined) table.special = value as unknown as TableSpecialRule;
        break;
      }
      case 'table.readLog': {
        if (table !== undefined) table.readLog = { subject: (value as { subject: string }).subject };
        break;
      }
      case 'table.removal': {
        if (table === undefined) break;
        const rule = value as { reason?: unknown; history?: unknown };
        table.removal = {
          ...(rule.reason === true || rule.reason === 'required' ? { reason: rule.reason } : {}),
          ...(rule.history === true ? { history: true as const } : {}),
        };
        break;
      }
      case 'column.history': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined && value.history === 'audit') column.history = 'audit';
        break;
      }
      case 'column.tableRef': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.tableRef = true;
        break;
      }
      case 'column.announce': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.announce = true;
        break;
      }
      case 'column.ledgerOnly': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.ledgerOnly = true;
        break;
      }
      case 'column.codeLast4': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.codeLast4 = { of: String(value.of) };
        break;
      }
      case 'column.secondFactor': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.secondFactor = { user: String(value.user) };
        break;
      }
      case 'column.plainText': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.plainText = value.plainText as ColumnPlainText;
        break;
      }
      case 'column.customerKey': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.customerKey = { of: String(value.of) };
        break;
      }
      case 'column.normalize': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.normalize = value.normalize as 'trim' | 'email' | 'code';
        break;
      }
      case 'column.retryKey': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.retryKey = true;
        break;
      }
      case 'column.legalVersion': {
        const column = columnOf(table, row.columnName);
        const rule = (value as { legalVersion?: unknown }).legalVersion;
        if (column !== undefined) {
          const sides = typeof rule === 'object' && rule !== null ? (rule as { acceptedAt?: unknown; assumed?: unknown }) : {};
          column.legalVersion = {
            ...(typeof sides.acceptedAt === 'string' ? { acceptedAt: sides.acceptedAt } : {}),
            ...(typeof sides.assumed === 'string' ? { assumed: sides.assumed } : {}),
          };
        }
        break;
      }
      case 'column.bounds': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.bounds = value as NonNullable<EffectiveColumn['bounds']>;
        break;
      }
      case 'column.venueLocal': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.venueLocal = value.venueLocal === true;
        break;
      }
      case 'column.yesNo': {
        /*
         * SQLite keeps a yes/no as `integer`, so the snapshot calls it a
         * number: the form drew a number box and every read answered `0` or
         * `1`, which a page testing `=== true` read as "no" for ever. Only a
         * whole-number column of a SQLite source takes it — on the engines
         * that have a yes/no type the column already is one, and a number
         * column there is a number whatever a rule says.
         */
        const column = columnOf(table, row.columnName);
        if (model.dialect === 'sqlite' && column !== undefined && value.yesNo === true && (column.logicalType === 'integer' || column.logicalType === 'bigint')) {
          column.logicalType = 'boolean';
          column.storedAsNumber = true;
        }
        break;
      }
      case 'column.rollup': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.rollup = value as unknown as ColumnRollupRule;
        break;
      }
      case 'column.perNight': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.perNight = value as unknown as ColumnPerNightRule;
        break;
      }
      case 'column.stamp': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.stamp = value as unknown as ColumnStampRule;
        break;
      }
      case 'column.label': {
        const column = columnOf(table, row.columnName);
        if (column === undefined) break;
        // Same '' = explicit clear normalization as table.label, and the same
        // both-shapes resolution; the row still locks the column against llm
        // bundles via userLabeledColumns.
        const label = resolveUserLabel(value.label, locale);
        if (label !== null) column.label = label;
        else delete column.label;
        break;
      }
      case 'column.semanticType': {
        const column = columnOf(table, row.columnName);
        if (column === undefined) break;
        // The guard is new: the value was cast straight through before, so a
        // junk tag became `semantics.primary` in the reply. Both paths now
        // drop it, because only one of them could and they must agree.
        if (!isSemanticTag(value.semanticType)) break;
        column.semantics = stampSemantic(column.semantics, value.semanticType);
        // The operator tagged it a secret: that is their word, which no app's takes back.
        if (row.origin === 'user' && value.semanticType === 'secret') secretSaid.operator.set(column, true);
        break;
      }
      case 'column.enumLabels': {
        const column = columnOf(table, row.columnName);
        if (column === undefined) break;
        column.enumLabels = resolveEnumLabels(value.labels, locale);
        if (value.tones !== undefined) column.enumTones = value.tones as Record<string, string>;
        break;
      }
      case 'column.pii': {
        const column = columnOf(table, row.columnName);
        if (column === undefined) break;
        column.masked = value.masked === true;
        // Introspection masks every column its classifier guessed a secret, naming no kind of personal data.
        if (row.origin === 'auto' && value.masked === true && typeof value.kind !== 'string') maskedForSecret.add(column);
        else maskedForSecret.delete(column);
        if (column.semantics !== null && typeof value.kind === 'string') {
          column.semantics = {
            ...column.semantics,
            flags: { ...column.semantics.flags, pii: value.kind as never, maskedByDefault: value.masked === true },
          };
        } else if (column.semantics !== null && value.masked === false) {
          // Said to be no personal data (an app's `personal: false`, a Super Admin correcting the guess): the guess's
          // flags go too, so no form, list or record draws it as one ("•••") while the server sends it in clear.
          column.semantics = { ...column.semantics, flags: { ...column.semantics.flags, pii: null, maskedByDefault: false } };
        }
        break;
      }
      case 'column.hidden': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.hidden = value.hidden === true;
        break;
      }
      case 'column.secret': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) (row.origin === 'user' ? secretSaid.operator : secretSaid.other).set(column, value.secret === true);
        break;
      }
      case 'column.default': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.fill = value as unknown as ColumnFillRule;
        break;
      }
      case 'column.options': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.options = resolveColumnOptions(value, locale);
        break;
      }
      case 'column.required': {
        const column = columnOf(table, row.columnName);
        // Only `true` is storable, so the row's presence IS the rule.
        if (column !== undefined) column.requiredByRule = value.required === true;
        break;
      }
      case 'column.requiredWhen': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.requiredWhen = value as unknown as ColumnRequiredWhen;
        break;
      }
      case 'column.validation': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.validation = value as unknown as ColumnValidation;
        break;
      }
      case 'column.copy': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.copy = value as unknown as ColumnCopyRule;
        break;
      }
      case 'column.sequence': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.sequence = value as unknown as ColumnSequenceRule;
        break;
      }
      case 'column.format': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.format = value as unknown as ColumnFormatRule;
        break;
      }
      case 'column.formula': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.formula = value.formula as FormulaExpr;
        break;
      }
      case 'column.scale': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.scale = value.scale as number | 'currency';
        break;
      }
      case 'column.code': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.code = value as unknown as ColumnCodeRule;
        break;
      }
      case 'column.lookup': {
        const column = columnOf(table, row.columnName);
        if (column === undefined) break;
        // Among an add-on's codes: carried as stored, and inert until that add-on's table is found.
        if (typeof value.table === 'string') column.lookup = value as unknown as ColumnLookupRule;
        else column.addOnLookup = value as unknown as NonNullable<EffectiveColumn['addOnLookup']>;
        break;
      }
      case 'column.band': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.band = value as unknown as ColumnBandRule;
        break;
      }
      case 'column.linkBy': {
        const column = columnOf(table, row.columnName);
        if (column !== undefined) column.linkBy = value as unknown as ColumnLinkByRule;
        break;
      }
      case 'llm.label': {
        // The label bundle (origin 'llm'): `value.label` is a locale→string
        // map; table-scoped when columnName is null, column-scoped otherwise.
        // Silently skipped before M11 — the accepted rename never reached the
        // effective model. TABLE labels are folded in by the post-loop
        // `activeTableLabels` pass (single home for the user>llm precedence);
        // only the column scope is handled here.
        if (row.columnName === null) break;
        if (userLabeledColumns.has(`${row.tableName}\u0000${row.columnName}`)) break;
        const column = columnOf(table, row.columnName);
        if (column === undefined) break;
        const resolved = resolveLocalized(value.label, locale);
        if (resolved !== null) column.label = resolved;
        break;
      }
      case 'relation.label': {
        const relation = effective.relations.find(
          (r) => r.from.tableId === row.tableName && r.from.columns.includes(value.fromColumn as string),
        );
        if (relation !== undefined) relation.label = value.label as string;
        break;
      }
    }
  }

  settleSecrets(tables.values(), secretSaid, maskedForSecret);
  effective.relations = withoutGuessedStaffLinks(effective.relations, tables);
  tieStates(tables, effective.relations);

  // Table labels last, from the ONE precedence-aware resolver — a user
  // `table.label` beats an accepted `llm.label` bundle whichever came first.
  for (const [name, label] of activeTableLabels(overrides, locale)) {
    const table = tables.get(name);
    if (table !== undefined) table.label = label;
  }

  // Links into an add-on's tables: resolved where the add-on is found here, inert where it is not.
  for (const [id, kinds] of opts.addOnTables?.installed ?? []) {
    const table = effective.tables.find((candidate) => tableId(candidate as unknown as TableModel) === id);
    for (const column of (table?.columns ?? []) as EffectiveColumn[]) {
      const kind = kinds.get(column.name);
      if (kind !== undefined) column.installedAs = kind;
    }
  }
  if (opts.addOnTables !== undefined) {
    for (const table of effective.tables) {
      for (const column of table.columns as EffectiveColumn[]) {
        if (column.addOnLink === undefined && column.addOnLookup === undefined) continue;
        const from = tableId(table as unknown as TableModel);
        if (column.addOnLink !== undefined) {
          const found = opts.addOnTables(column.addOnLink.addOn, column.addOnLink.table, from);
          column.addOnLink = { ...column.addOnLink, tableId: found?.tableId ?? null, key: found?.key ?? null };
        }
        // A lookup among the add-on's rows is an ordinary lookup once its table is known: the table IT names, not the link's.
        if (column.addOnLookup !== undefined) {
          const found = opts.addOnTables(column.addOnLookup.table.addOn, column.addOnLookup.table.table, from);
          if (found !== null) column.lookup = { ...column.addOnLookup, table: found.tableId };
        }
      }
    }
  }
  return effective;
}

/**
 * Column mask/secret resolution for the serialization layer. Source of
 * truth: `column.pii` override rows; classifier `maskedByDefault` fills in
 * when no row targets the column. `secret` columns are hard-excluded and
 * not unmaskable.
 */
export interface TableColumnPolicy {
  masked: ReadonlySet<string>;
  secret: ReadonlySet<string>;
}

/**
 * Every column kept from readers under `before` — a secret, or masked
 * personal data — that is not under `after`, as `[tableId, column]`: what a
 * change of rules shows that no reader saw before. The one diff every guard
 * asks (a Studio save, an app's install, a project file applied), so each
 * refuses the same thing.
 */
export function columnsShown(model: DatabaseModel, before: readonly SchemaOverride[], after: readonly SchemaOverride[]): [string, string][] {
  const policies = (rows: readonly SchemaOverride[]) => new Map(applyOverrides(model, rows).tables.map((table) => [table.id, columnPolicyFor(table)]));
  const was = policies(before);
  const is = policies(after);
  const out: [string, string][] = [];
  for (const [tableId, policy] of was) {
    const now = is.get(tableId);
    for (const name of policy.secret) if (now?.secret.has(name) !== true) out.push([tableId, name]);
    for (const name of policy.masked) if (now?.masked.has(name) !== true && now?.secret.has(name) !== true) out.push([tableId, name]);
  }
  return out;
}

export function columnPolicyFor(table: EffectiveTable): TableColumnPolicy {
  const masked = new Set<string>();
  const secret = new Set<string>();
  for (const column of table.columns) {
    const semantics = column.semantics;
    if (semantics?.flags.secret === true || semantics?.primary === 'secret') {
      secret.add(column.name);
      continue;
    }
    const maskedByOverride = column.masked;
    const maskedByDefault = semantics?.flags.maskedByDefault === true;
    if (maskedByOverride ?? maskedByDefault) masked.add(column.name);
  }
  return { masked, secret };
}
