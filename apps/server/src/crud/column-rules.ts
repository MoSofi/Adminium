// SPDX-License-Identifier: MIT
/**
 * COLUMN RULES — what Adminium fills in, and what it refuses, on every write.
 *
 * Pure functions over the `EffectiveTable` a write target already carries
 * (`ResolvedTable.table`). Two steps, run by `crud/write-service.ts` on either
 * side of the project's before hooks:
 *
 *     caller prepares → FILL → before hooks → CHECK → statement
 *
 * so a hook sees filled values and may change them, and whatever is stored has
 * passed the check regardless of who last touched it.
 *
 * ── THE FAILURE THIS EXISTS FOR ────────────────────────────────────────────
 *
 * A table whose `created_at` is NOT NULL with no database default could not
 * take a row from the dashboard at all: the form hid the column (a classifier
 * tag, not a fact about who fills it), nothing on the server put a value
 * there, and the database's refusal arrived as HTTP 500 with no column named.
 * Three separate holes, one symptom. This module closes the middle one.
 *
 * ── WHAT IS *NOT* HERE, DELIBERATELY ───────────────────────────────────────
 *
 * There is **no server-side "required" preflight**. A NOT NULL column can be
 * filled by a trigger Adminium cannot see, so refusing an absent value here
 * would refuse writes that succeed today. The database decides; its refusal is
 * translated into a named field error by `crud/db-errors.ts`.
 *
 * What {@link checkRow} does hold are the CHEAP CERTAINTIES — a value outside
 * a database enum, a non-number in a numeric column, a non-boolean in a
 * boolean, unparseable JSON, a malformed uuid. Each of them turns a 500 into a
 * 422 naming the column, and none of them refuses a write that succeeds today,
 * because **every shape check is gated on what the target engine itself
 * enforces**: SQLite stores `'abc'` in an `integer` column and any string
 * in a `uuid` column, and a dialect-blind check would start refusing that.
 *
 * The one place a check is stricter than the engine is enum membership, which
 * reads the SNAPSHOT's values on all three. A value added to the enum since
 * the last introspection is refused until the connection is introspected
 * again — accepted because the snapshot is already the sole authority for
 * every other identifier decision on this path (allow-listing, masking), and
 * because the alternative is the 500 this phase removes.
 *
 * The other is U+0000 in text ({@link unstorableText}): Postgres refuses it
 * and MySQL and SQLite store it, so it is refused on all three, on every table
 * whether or not it has a rule. A value one engine cannot hold is not data
 * the other two should keep.
 */

import { randomUUID } from 'node:crypto';

import type { Dialect, EnumDef, LogicalType, Relation } from '@adminium/engine';
import { formulaColumns, heardColumns, isTextFormula, RECEIPT_COLUMNS, weekdaysOf, type FormulaExpr, type Moment, type StateCondition } from '@adminium/manifest';

import type {
  ColumnCodeRule,
  ColumnRequiredWhen,
  ColumnStampRule,
  ColumnValidation,
  EffectiveChangeGuard,
  EffectiveColumn,
  EffectiveDateBound,
  EffectiveTable,
  LockedByReference,
  RuleSetting,
  StateParent,
  TableStatesRule,
  TableBookingRule,
  TableLeaveRule,
  TableOccupiesRule,
  TableTimetableRule,
  TableCapacityRule,
  EffectiveCapacityRule,
  TablePosting,
} from '../connections/effective-schema.js';
import { formMakerColumn } from '../connections/effective-schema.js';
import type { LinePosting } from './ledger-points.js';
import { adjustParentsOf, compileAdjust, type AdjustParent, type CompiledAdjust } from './adjust/rule.js';
import { checkParentsOf, compileCheck, type CheckParent, type CompiledCheck } from './check/rule.js';
import { hasAddressForm } from '../security/linear-text.js';
import { holdsNul } from '../security/nul-bytes.js';
import { namesNoWhen } from './when-text.js';
import { LEAVE_DECIDED, PLAIN_TEXT_MAX } from '@adminium/manifest';
import { linkFreeText, NAME_RULE, type PlainTextRule } from '../public-api/plain-text.js';
import { codeLookupsOf, type CodeLookup } from './code-lookup.js';
import { linkBysOf, type ColumnLinkBy } from './link-by.js';
import { isNowType, renderNow } from './instants.js';
import { clockOf } from './moments.js';
import { booleanOf, sameValue } from './write-values.js';
import { literalDefault, literalDefaultsOf } from './left-out.js';
import type { ResolvedTable, SnapshotView } from './identifiers.js';
import { ownedRules, type OwnedRule } from './capacity/rules.js';
import type { Row } from './mask.js';
import type { WriteAction, WriteActor, WriteOrigin } from './write-context.js';

/** Every reason a value can be refused, on the server and in the dialog. */
export type IssueCode =
  | 'required'
  | 'not-allowed'
  | 'invalid'
  | 'format'
  | 'too-short'
  | 'too-long'
  | 'too-small'
  | 'too-large'
  | 'out-of-range'
  // A number in a range the app refuses, told in the app's own words.
  | 'refused-range'
  | 'invalid-character'
  // A code typed that finds no code the venue offers; one whose uses are all taken.
  | 'unknown'
  | 'used-up'
  // Text held to a name or a note that carries an address or too many digits; a link to a row that is not there.
  | 'plain-text'
  | 'not-found'
  // A discount code that starts as a voucher's or a card's code does.
  | 'reserved'
  // A place that is not a position, is off the map, names a town the list does not have, or is a link that says nothing until followed.
  | 'place-unreadable'
  | 'place-out-of-range'
  | 'place-unknown'
  | 'place-short-link'
  // An area that is not a closed polygon on the map, or is larger than a column keeps.
  | 'area-unreadable'
  | 'area-too-large'
  // A file column naming a file this write may not hand its record, one of a kind it does not take, one too large, or too many.
  | 'file-not-here'
  | 'file-type'
  | 'file-too-large'
  | 'too-many-files';

/** `n` carries the bound a message needs ("Use at most {n} characters"). */
export interface FieldIssue {
  code: IssueCode;
  n?: number;
  /** With `refused-range`: what the app says of it, by language; the reader's is chosen where it is shown. */
  words?: Record<string, string>;
}

/** A column that links a row to a row of an add-on's table (`addOnLink`), as its rule resolves here: inert while `tableId` is null. */
export interface SoftLink {
  column: string;
  addOn: string;
  tableId: string | null;
  key: string | null;
  /** What kind of value the add-on's key holds, where the model says: a value that could never be one is not asked of the database. */
  keyType?: string;
}

/** What `details.fields` on a 422 carries: one issue per column. */
export type FieldIssues = Record<string, FieldIssue>;

/**
 * How a column gets a value nobody typed.
 *
 * `database` and `none` write nothing and exist to be *said*: `database` means
 * "a trigger or an expression fills this, leave it alone", `none` switches an
 * implicit fill off. Both arrive from an explicit `column.default` rule
 * (phase C); phase A produces only the implicit fills below.
 */
export type FillKind = 'now' | 'uuid' | 'literal' | 'current-user' | 'database' | 'none' | 'from';

export interface ColumnFill {
  column: string;
  logicalType: LogicalType;
  kind: FillKind;
  /** `literal` only. */
  text?: string;
  /** `current-user` only. */
  userField?: 'id' | 'name';
  /** Also fills on an update (an `updated_at`). */
  onUpdate: boolean;
  /** No rule row says this — it follows from the column's own facts. */
  implicit: boolean;
}

export interface ColumnCheck {
  column: string;
  logicalType: LogicalType;
  /** On SQLite, what the app or the add-on that made the column says it holds. */
  installedAs?: 'number' | 'boolean' | 'json';
  /** Values the DATABASE fixes: a native enum, MySQL `enum()`, a parsed CHECK. */
  enumValues?: readonly string[];
  /**
   * Values an ADMIN fixed, with `column.options`. Distinct from
   * `enumValues` because the two are refused for different reasons and the
   * route refuses to set this one where the database already decides.
   *
   * A rule that names a LIST by key is resolved when the VIEW is built, not
   * here: the view's stamp carries the lists' revision, so an edited list is in
   * force on the next request and no write pays a meta-store read.
   */
  options?: readonly string[];
  /** `column.plainText`: letters, spaces and sentence punctuation, so many digits, no address of any kind. */
  plainText?: PlainTextRule;
  /** An admin's `column.required` — the one "required" the server enforces. */
  requiredByRule?: boolean;
  /** `column.requiredWhen`: required only while another column of the row holds one of `in`. */
  requiredWhen?: ColumnRequiredWhen;
  /**
   * What the database stores in `requiredWhen.column` when a create leaves it
   * out: its literal default. Absent when it has none Adminium can read.
   */
  requiredWhenDefault?: unknown;
  /**
   * Whether `requiredWhen.column` is text MySQL compares as it does: without
   * case, accents or spaces at the end. `AWAY` is `away` to its queries, so it
   * is to the rule.
   */
  requiredWhenFolds?: boolean;
  /** An admin's `column.validation`. */
  validation?: ColumnValidation;
  /** A total goes by this column (`rollup.where`, `capUnless`) and the database would keep it empty: a row with none would drop out of the total unseen. */
  neverEmpty?: true;
  /** With `neverEmpty`: a copy through a link, and nothing else fills it. A new row with an empty link is sent no value at all, and is refused too. */
  emptyWithLink?: true;
  /** Days of the week a price by the night reads (`fri,sat`): each word a day's three letters. */
  weekdays?: true;
  /** A time of day a moment reads from the row (`time: {column}`): `HH:MM`, or no moment at all. */
  clock?: true;
  /** A booking rule's weekly hours: `HH:MM`, or `24:00` for a day that runs to midnight. */
  hoursClock?: true;
}

/** `column.copy`, resolved against the snapshot: where the value comes from. */
export interface ColumnCopy {
  column: string;
  /** This table's foreign-key column. */
  via: string;
  /** The linked table and the column `via` matches. */
  toTable: string;
  toColumn: string;
  /** The linked table's column to copy. */
  from: string;
  mode: 'default' | 'always';
  /** Kept in step when the linked row's column changes (`copy.follow`). */
  follow?: true;
  /** An update that empties the link empties this column too (`copy.clearsWithLink`). */
  clearsWithLink?: true;
}

/** `column.sequence`. */
export interface ColumnSequence {
  column: string;
  logicalType: LogicalType;
  start: number;
  /** A text column of the same row written from the number when it is claimed (`RC-0042`). */
  format?: { column: string; prefix?: string; prefixSetting?: RuleSetting; pad: number };
}

/**
 * `column.sequence` with `gapless`: the next number after the largest the
 * table (or the parent row, with `scope`) holds, taken inside the write that
 * creates the row — never from the meta store's counter, which allows gaps.
 */
export interface GaplessSequence {
  column: string;
  logicalType: LogicalType;
  start: number;
  startSetting?: RuleSetting;
  scope?: string;
  /** The text column written from the number in the same statement (`INV-0042`). */
  format?: { column: string; prefix?: string; prefixSetting?: RuleSetting; pad: number };
  /**
   * The unique indexes that refuse a number twice in the series (on the
   * number, or its text; with the scope column for a per-parent series). A
   * MySQL claim inside a caller's transaction steps past a duplicate of one.
   */
  uniqueKeys: string[];
  /** The row a per-parent series' `scope` points at: held while a number in its series is taken. */
  scopeParent?: { table: string; column: string };
}

/** The places a decimal keeps: a number, or the decimals of the row's currency. */
export type Scale = number | 'currency';

/** `column.formula`: a value worked out from the other columns of the same row. */
export interface ColumnFormula {
  column: string;
  expr: FormulaExpr;
  scale: Scale;
  /** The columns it reads directly. */
  reads: string[];
  /**
   * How large a number the column holds, when the database says: the digits
   * before the point of a `numeric(p, s)`, or an integer's largest value. A
   * result past it is refused before the statement, naming what it is worked
   * out from.
   */
  limit?: { digits: number } | { max: bigint };
  /** A joined text's longest (the column's length): cut there rather than refused. */
  maxLength?: number;
  /** The column's `normalize`: the worked-out text kept that way, as a typed value is. */
  normalize?: 'trim' | 'email' | 'code';
}

/** One side of a date bound, resolved: the other date is this row's, or read through a foreign key. */
export interface DateBoundSide {
  column: string;
  /** `type`: what the linked row's column is kept as. */
  through?: { via: string; table: string; key: string; type?: LogicalType | undefined };
  /** Held only while the row, as the write leaves it, meets these. */
  when?: StateCondition[];
  /** The same day is out: always, or while the row meets these. */
  strict?: true | StateCondition[];
  /** On a date: the other date moved by so many days (an end at most a year after its start). */
  days?: number;
}

/**
 * What a bound compares a column as: a number type as numbers, a time type as
 * times of day, text by what it holds (a time of day kept as `HH:MM`, else a
 * date: SQLite may keep one as text), anything else as days.
 */
export function boundKindOf(logicalType: LogicalType): DateBound['kind'] {
  if (logicalType === 'integer' || logicalType === 'bigint' || logicalType === 'decimal' || logicalType === 'float') return 'number';
  if (logicalType === 'time') return 'time';
  if (logicalType === 'text' || logicalType === 'varchar') return 'text';
  return 'date';
}

/**
 * `column.bounds`, resolved. `kind` is what the two sides are compared as:
 * days (a date or a moment), numbers, times of day, or text read as one of
 * those by what it holds (`HH:MM`, else a date).
 */
export interface DateBound {
  column: string;
  kind: 'date' | 'number' | 'time' | 'text';
  notAfter?: 'today' | DateBoundSide;
  notBefore?: 'now' | DateBoundSide;
}

/**
 * `column.linkable`, resolved: the table the foreign key points at and its
 * key, or `unresolved` when the snapshot no longer has the link or a column
 * the conditions read (then no row can be shown to meet them, and a new link
 * is refused).
 */
export type LinkableRule =
  | { column: string; table: string; key: string; keyType?: string; where: StateCondition[]; same: LinkableSame[]; unresolved?: undefined }
  | { column: string; where: StateCondition[]; same: LinkableSame[]; unresolved: true };

/**
 * `linkable.same`, resolved: the named row's `column` holds what the written
 * row holds in `own`, or (with `far`) what the row `own` links to holds in
 * `far.column`, read through its one-column key.
 */
export interface LinkableSame {
  column: string;
  own: string;
  far?: { table: string; key: string; keyType?: string; column: string } | undefined;
  /**
   * What the database stores in `own` when a new row leaves it out: its
   * literal default, read as the write path reads one. A create judged
   * without `own` is judged as the row will be stored, not as the request
   * spelled it. Absent when the column has no literal default.
   */
  ownDefault?: unknown;
  /** Both columns hold numbers: compared as numbers, however each database writes them, every digit kept (`exact`) or as the floating-point numbers they are. */
  number?: 'exact' | 'float' | undefined;
  /** How many places the row's own column keeps of an amount: it is compared as the row will hold it. */
  places?: number | undefined;
}

/**
 * A person a guard names (`column.changes`), resolved: a staff column of the
 * row (`column`), or (with `far`) the column of the row the link `column`
 * names, read through its one-column key. `unresolved` when the snapshot no
 * longer has the column or the link: nobody can be told apart by it, so a
 * `by` holds for nobody and a `notBy` for everybody (the change is refused).
 */
export type GuardPerson =
  | { path: string; column: string; far?: { table: string; key: string; keyType?: string; column: string } | undefined; unresolved?: undefined }
  | { path: string; unresolved: true };

/** `column.changes`, resolved: the column, and each of its guards with the people they name. */
export interface ChangeGuardRule {
  column: string;
  guards: {
    to?: readonly (string | number | boolean)[];
    from?: readonly (string | number | boolean)[];
    while?: { column: string; in: readonly (string | number | boolean)[] } | { column: string; isNull: boolean };
    by?: GuardPerson;
    notBy?: readonly GuardPerson[];
    /** On a link to a row of the same table: no change makes a row its own ancestor. */
    notLoop?: true;
  }[];
}

/** `column.default { kind: 'from' }`: a create's empty value, filled from elsewhere. */
export interface ColumnDefaultFrom {
  column: string;
  from: 'connection.currency' | RuleSetting;
}

/** `column.code`. */
export interface ColumnCode {
  column: string;
  prefix: string;
  length: number;
  /** A new code written by the change that sets one of these off (`crud/code-renew.ts`). */
  renew?: ColumnCodeRule['renew'];
  /** Words a made code never starts with (see `TableRules.reservedStarts`). */
  avoid?: readonly string[];
  /** The columns that keep the last four of this code (`column.codeLast4`): written with every code made. */
  last4?: string[];
}

/** `column.stamp`: what is written, and when. */
export interface ColumnStamp extends ColumnStampRule {
  column: string;
  logicalType: LogicalType;
}

/**
 * A balance a table keeps beside its totals: `of − Σminus − total`
 * (`balance = fee − waived − paid`).
 */
export interface TableBalance {
  column: string;
  of: string;
  minus: string[];
  /** The total whose rollup declares it. */
  total: string;
  scale: Scale;
  /**
   * The totals among `total` and `minus` whose rollup says `cap`: a write
   * that moves one of them may not take this balance below zero.
   */
  cappedBy: string[];
  /**
   * A yes/no column of the same row that lifts the cap while it is on: every
   * capped total that guards this balance names it. One that does not keeps
   * the cap for all of them.
   */
  capUnless?: string;
}

/** A parent's total this table's rows feed (`column.rollup` on the parent). */
export interface RollupInto {
  /** The parent table's id, and its single-column key. */
  parent: string;
  parentKey: string;
  /** The parent's total column. */
  column: string;
  /** The child table's id: the rows added up. */
  child: string;
  /** This table's column linking to the parent. */
  via: string;
  /**
   * The index of the child table that begins with `via`, by its name, or true
   * for a link that is the table's key where the engine names no index for it.
   * Absent: finding one parent's rows reads the whole table.
   */
  viaIndex?: string | true;
  /** The column added up; empty for a count, which adds up no column. */
  sum: string;
  /** The child rows are counted instead (the stored rule's `count`). */
  count?: true;
  /**
   * Not a total at all: the value of `of` in the child row whose `by` is
   * greatest (an empty `by` is no row; equal ones go to the greater `key`,
   * the child's own). `row` is the parent's column that holds that key.
   */
  latest?: { of: string; by: string; key: string; row?: string };
  times?: string;
  /** The child's percentage column: each one's sum times it is rounded once, and those are added up. */
  percentBy?: string;
  /** Child rows whose column holds a value are left out of the total. */
  unlessSet?: string;
  /** Only child rows whose column equals the value are added up. */
  where?: { column: string; eq: string | number | boolean };
  /** Only child rows whose date `column` falls between the parent's `from` and `to` (columns of the parent), both ends counted. */
  within?: { column: string; from: string; to: string };
  /** Decimal places the total keeps. */
  scale: Scale;
  /** Every balance the parent keeps, worked out again once this total moves. */
  balances: TableBalance[];
  /**
   * The parent's formulas, in the order they are worked out: run between the
   * totals and the balances, so a balance is taken from the total a formula
   * has just worked out (`total = subtotal + tax`), never the one before.
   */
  formulas: ColumnFormula[];
  /** The parent's own `currency` column, which a `currency` scale reads. */
  currencyColumn?: string;
  /**
   * The parent's formula columns that read this total, directly or through
   * another formula — or through a band it picks (`bands`): the link, what is
   * copied through it, and the formulas over those.
   */
  derived: string[];
  /** The parent's bands whose number is this total, or a formula over it: picked again when it settles. */
  bands: ColumnBand[];
  /** Whether a balance this total is part of may not go below zero. */
  capped: boolean;
  /**
   * Every total the parent keeps (this one included), added up again before
   * a capped balance is read: what is stored may lag what the rows say.
   */
  siblings: RollupInto[];
  /**
   * The totals one table higher that add up what this one moves — its column,
   * the parent's formulas that read it, the parent's balances: a line's
   * options into the line, the line's amount into the order. A write climbs
   * them after this one settles, up to three rows high.
   */
  climbs: RollupInto[];
  /** The copies that follow a total of the parent, or what is worked out from one; absent when none does (see {@link TotalFollows}). */
  follows?: TotalFollows;
}

/**
 * COPIES THAT FOLLOW A TOTAL (an enrolment's `lessons_of`, its course's count
 * of lessons): the rows a settle of the parent brings into step, in the same
 * save. `out` are all of the parent table's that follow one of its totals, so
 * a settle that moved several brings a child row along once. What they write
 * feeds no total and no other copy (the manifest refuses it), so nothing is
 * settled after them.
 */
export interface TotalFollows {
  out: readonly FollowOut[];
  /** The tables they are in, as the connection's rules were read. */
  view: () => SnapshotView | undefined;
}

/** A `column.band` rule, compiled against the model. */
export interface ColumnBand {
  /** This table's foreign key the band fills. */
  column: string;
  /** The band table's id, and the key the link points at. */
  table: string;
  key: string;
  /** The band table's inclusive bounds; no `max`, or an empty one, is open above. */
  min: string;
  max?: string | undefined;
  /** This table's number placed among the bands. */
  value: string;
  /** Pairs of a band-table column and this row's column that must hold the same. */
  scope: readonly { column: string; equals: string }[];
  over: 'refuse' | 'empty';
  /**
   * When the band is picked: `resolve` with the copies, `formula` after the
   * row's formulas, `settle` in the row's settle (its number is a total of
   * child rows, or a formula over one).
   */
  when: 'resolve' | 'formula' | 'settle';
  /** The copies that read through the link, in the order the copies run. */
  copies: readonly ColumnCopy[];
}

/** A table's plain guard, as the write service carries it where a booking rule would be. */
export interface PlainBooking {
  plain: TableOccupiesRule;
}

export interface TableRules {
  fills: ColumnFill[];
  checks: ColumnCheck[];
  /**
   * What the table hands to an add-on's ledger, as declared — whether a rule
   * is live is asked per write, of the ledger registry. `postings`: its own
   * rules with no `via` (a row is the source). `asLine`: its own rules with
   * `via` (its rows are lines). `linePostings`: rules of other tables whose
   * lines hang under its rows (a row is their source).
   */
  postings?: TablePosting[];
  asLine?: TablePosting[];
  linePostings?: LinePosting[];
  /** The rules the owner switched off on the table: no new round; an open one is still given back. */
  switchedOff?: { postings: ReadonlySet<string>; adjust: boolean };
  /**
   * Where an add-on lowers the price of this table's rows, as declared —
   * whether the rule is live is asked per write, of the ledger registry.
   * `adjust`: this table's rows are orders. `adjustParents`: its rows are part
   * of another table's orders (a line, a typed code, money given back).
   */
  adjust?: CompiledAdjust;
  adjustParents?: AdjustParent[];
  /**
   * Whether a line's design may be ordered, as declared — whether the rule is
   * live is asked per write. `check`: this table's rows are order lines that
   * may name a design. `checkParents`: its rows are features a line pays for.
   */
  check?: CompiledCheck;
  checkParents?: CheckParent[];
  /**
   * The columns a price rule makes Adminium's own — a reduction, the links a
   * typed code fills, who gave a reduction by hand: dropped from every
   * writer's values but an import's, which brings in history as it was.
   */
  priced?: string[];
  /**
   * Of those, what Adminium attests and no file can: who gave a reduction by
   * hand, whether the customer was proved. Dropped from an import's values too.
   */
  attested?: string[];
  /** The columns Adminium decides; absent on a table with none. */
  copies?: ColumnCopy[];
  sequences?: ColumnSequence[];
  codes?: ColumnCode[];
  /** Links filled from a code a person types (`crud/code-lookup.ts`): resolved first, before the copies. */
  codeLookups?: CodeLookup[];
  /** Links filled with the band a number of the row falls in (`crud/band.ts`): only Adminium writes them. */
  bands?: ColumnBand[];
  /** Links filled with the one row whose columns match the row's own (`crud/link-by.ts`): only Adminium writes them. */
  linkBys?: ColumnLinkBy[];
  /** Values written when something happens (a check-in's time, who booked). */
  stamps?: ColumnStamp[];
  /** Parent totals kept in step when this table's rows change. */
  rollupsInto?: RollupInto[];
  /** This table's own totals, settled when one of its rows is created. */
  ownRollups?: RollupInto[];
  /** This table's balances, worked out again when their `of` or `minus` changes. */
  balances?: TableBalance[];
  /**
   * Columns only Adminium writes — totals, balances and formulas: dropped from
   * every writer's values.
   */
  readOnly?: string[];
  /** `column.customerKey`: columns that keep a keyed hash of the address in another column of the row. Adminium's alone to write. */
  customerKeys?: { column: string; of: string }[];
  /**
   * For the table an installed add-on keeps its discount codes in: the code
   * column, and the words no code there may start with — a voucher's and a
   * card's routing words, which a typed value starting so is taken for. Set by
   * the write service, which knows what is installed.
   */
  reservedStarts?: { column: string; words: readonly string[] };
  /** `column.codeLast4`: columns that keep the last four characters of the code in another column of the row. Adminium's alone to write. */
  lastFours?: { column: string; of: string }[];
  /** `column.secondFactor`: columns that say whether the staff member in `user` has a second factor. Adminium's alone to write. */
  secondFactors?: { column: string; user: string }[];
  /** `column.ledgerOnly`: columns only a ledger's own code writes, dropped from every other writer's values. */
  ledgerOnly?: string[];
  /** The columns the table's postings hear an add-on's answer in (`posting.hears`): written by the answer alone, dropped from every other writer's values. */
  heard?: string[];
  /**
   * The link of a ledger's row to the receipt of the call that made it: by it
   * an answer finds the app's row, so the ledger's own write alone gives it.
   * No person, rule or file does: whoever could point a row at another
   * receipt would write into a row that is not theirs to see.
   */
  receiptLink?: string;
  /** `column.addOnLink`: columns that link the row to a row of an add-on's table, with no foreign key behind them. */
  addOnLinks?: SoftLink[];
  /**
   * A gapless running number and the text written from it: dropped from every
   * writer's values but an import's, which brings in history and its numbers.
   */
  numbered?: string[];
  /** Formula columns, in the order they are worked out (each after what it reads). */
  formulas?: ColumnFormula[];
  /** What the database fills in where a new row leaves a column out, for a table with formulas: they read the row as it will stand. */
  literalDefaults?: Row;
  /** Every decimal with a scale rule: rounded to it on every write. */
  scales?: { column: string; scale: Scale }[];
  /** The table's own `currency` column, which a `currency` scale reads first. */
  currencyColumn?: string;
  /** Values a create fills from the connection, a settings row or an add-on's setting. */
  defaultsFrom?: ColumnDefaultFrom[];
  /** Numbers without gaps, taken inside the write. */
  gapless?: GaplessSequence[];
  /** Text stored trimmed, or trimmed and in lower case. */
  normalizes?: { column: string; how: 'trim' | 'email' | 'code' }[];
  /** Dates kept within dates: never after today, never before another date. */
  bounds?: DateBound[];
  /** Links that may name only a row meeting some conditions. */
  linkable?: LinkableRule[];
  /** When, and by whom, columns may change (`crud/change-guards.ts`). */
  changes?: ChangeGuardRule[];
  /** A document's life (`table.states`), and the rows of other tables that lock it. */
  states?: TableStatesRule;
  lockedBy?: LockedByReference[];
  /** The parents whose state this table's rows are tied to. */
  stateParents?: StateParent[];
  /** Fingerprints: stamps of `hashOf`, sealed after everything else a write does. */
  seals?: ColumnStamp[];
  /** The booking guard on this table. */
  capacity?: TableCapacityRule;
  /** Every limit on this table, of every kind (the released slot rule too). */
  capacityRules?: EffectiveCapacityRule[];
  /** Limits of other tables whose rows belong to this table's rows (an order's tickets): its changes may move them. */
  capacityOwners?: OwnedRule[];
  /** Booking people on this table: no overlap per resource. */
  booking?: TableBookingRule | PlainBooking;
  /** Its rows are made from a weekly timetable: what a save adds to one (`timetable/fill.ts`). */
  timetable?: TableTimetableRule;
  /** The table holds leave requests: what a client sends for its decided columns is dropped. */
  leave?: TableLeaveRule;
  /** Columns whose zone-less wall times are read on the venue's clock. */
  venueLocal?: string[];
  /** The column priced night by night, and where its rate and adjustments are read. */
  perNight?: ColumnPerNight;
  /** Copies in other tables' rows that follow a column of this table's rows (an extra's nights, its stay's). */
  follows?: FollowOut[];
  /** This table's columns whose change can move a column a copy follows: the column, and what works it out. */
  followReads?: string[];
}

/** Whether any column of the table is decided by Adminium (copied, numbered, coded, stamped). */
export function hasDecided(rules: TableRules | null): boolean {
  return (rules?.copies?.length ?? 0) + (rules?.sequences?.length ?? 0) + (rules?.codes?.length ?? 0) + (rules?.stamps?.length ?? 0) > 0;
}

export interface FillContext {
  dialect: Dialect;
  /** ONE instant for the whole row: a `created_at` and an `updated_at` that
   *  differ by a microsecond describe a row edited the moment it was written. */
  now: Date;
  actor: WriteActor | null;
  /**
   * Whether the role may write a column on this write. A fill of a column it
   * may not — an `updated_at` stamp on a table granted `UPDATE (body)` only — is
   * left out rather than making the database refuse the whole write.
   */
  granted?: ((column: string) => boolean) | undefined;
}

// --- deriving the rules ------------------------------------------------------

/**
 * Memoized per `ResolvedTable`, which is rebuilt whenever the snapshot or the
 * override set moves (`routes/data/index.ts` stamps the view). The memo holds
 * only what the table itself decides — an option list is a separate store and
 * resolves at check time.
 */
const CACHE = new WeakMap<ResolvedTable, TableRules | null>();

function enumValuesOf(column: EffectiveColumn, enums: readonly EnumDef[]): readonly string[] | undefined {
  if (column.enumRef === null) return undefined;
  return enums.find((e) => e.id === column.enumRef)?.values;
}

/**
 * The implicit fills of D5: nothing is stored to ask for them, and each holds
 * only when the database has no default of its own and the column is not
 * generated.
 *
 * The TYPE is checked as well as the tag. The classifier tags `created-at` by
 * NAME alone (`created`, `creation_date`, `inserted_at`), so a `varchar`
 * column that happens to be called `created` would otherwise be filled with an
 * ISO string nobody asked for.
 */
/**
 * The fill an admin asked for, if any. It wins over the implicit one whole —
 * `none` and `database` included, which is how an implicit fill is switched
 * off.
 */
function explicitFillFor(column: EffectiveColumn): ColumnFill | null {
  const rule = column.fill;
  if (rule === undefined) return null;
  return {
    column: column.name,
    logicalType: column.logicalType,
    kind: rule.kind,
    ...(rule.text === undefined ? {} : { text: rule.text }),
    ...(rule.userField === undefined ? {} : { userField: rule.userField }),
    // A fill from elsewhere is read when the create runs (`defaultsFrom`), never here.
    onUpdate: rule.onUpdate === true && rule.kind !== 'from',
    implicit: false,
  };
}

function implicitFillFor(column: EffectiveColumn, dialect: Dialect | undefined): ColumnFill | null {
  if (column.isGenerated) return null;
  const base = { column: column.name, logicalType: column.logicalType, implicit: true } as const;
  const semantic = column.semantics?.primary ?? null;
  /*
   * A MySQL `DATETIME` the database fills with `CURRENT_TIMESTAMP` — one made
   * before Adminium stopped giving it that default, or an operator's own. It
   * keeps this server's wall clock, and every Adminium session is in UTC, so
   * the database would fill UTC's: hours off wherever the server is not in
   * UTC. Adminium fills the moment itself on its own creates (and, for an
   * `updated_at`, its updates).
   *
   * SQLite is the same case by another road: `current_timestamp` there IS
   * UTC, whatever the server's zone, so a table Adminium did not make (its own
   * DDL writes `datetime('now', 'localtime')`) read a new row hours off. Only
   * where the introspector marked the default as UTC text: a column filled
   * with `unixepoch()` holds a count of seconds, and one filled with
   * `datetime('now', 'localtime')` is right already; text written into the
   * first would break it. A model read before the mark existed has none, and
   * is left as it was until the schema is read again.
   */
  const fromDatabase = column.default?.kind === 'now' ? column.default : null;
  if (fromDatabase !== null && column.logicalType === 'timestamp' && (dialect === 'mysql' || (dialect === 'sqlite' && fromDatabase.utc === true))) {
    return { ...base, kind: 'now', onUpdate: semantic === 'updated-at' };
  }
  if (column.default !== null) return null;
  if (semantic === 'created-at' && isNowType(column.logicalType)) {
    return { ...base, kind: 'now', onUpdate: false };
  }
  if (semantic === 'updated-at' && isNowType(column.logicalType)) {
    return { ...base, kind: 'now', onUpdate: true };
  }
  if (column.isPrimaryKey && column.logicalType === 'uuid') {
    return { ...base, kind: 'uuid', onUpdate: false };
  }
  return null;
}

/** The types whose shape {@link checkRow} can judge at all. */
function checkableType(logicalType: LogicalType): boolean {
  switch (logicalType) {
    case 'integer':
    case 'bigint':
    case 'decimal':
    case 'float':
    case 'boolean':
    case 'json':
    case 'uuid':
    case 'enum':
      return true;
    default:
      return false;
  }
}

/**
 * One column's `column.changes`, resolved against the snapshot: each person a
 * guard names is a column of the row, or the column of the row one of its
 * links names. A column or a link the snapshot lost fails closed.
 */
function changeGuardRuleOf(name: string, guards: readonly EffectiveChangeGuard[], columns: readonly EffectiveColumn[], target: { view: SnapshotView; table: ResolvedTable }): ChangeGuardRule {
  const person = (path: string): GuardPerson => {
    const [own, farColumn] = path.split('.') as [string, string | undefined];
    if (!columns.some((other) => other.name === own)) return { path, unresolved: true };
    if (farColumn === undefined) return { path, column: own };
    const hop = target.view?.model?.relations.find((r) => r.through === null && r.from.tableId === target.table.id && r.from.columns.length === 1 && r.from.columns[0] === own && r.to.columns.length === 1);
    const far = hop === undefined ? undefined : target.view?.model?.tables.find((table) => table.id === hop.to.tableId);
    if (hop === undefined || far === undefined || !far.columns.some((other) => other.name === farColumn)) return { path, unresolved: true };
    const keyType = far.columns.find((other) => other.name === hop.to.columns[0])?.logicalType;
    return { path, column: own, far: { table: far.id, key: hop.to.columns[0]!, ...(keyType === undefined ? {} : { keyType }), column: farColumn } };
  };
  return {
    column: name,
    guards: guards.map((guard) => ({
      ...(guard.to === undefined ? {} : { to: guard.to }),
      ...(guard.from === undefined ? {} : { from: guard.from }),
      ...(guard.while === undefined ? {} : { while: guard.while }),
      ...(guard.by === undefined ? {} : { by: person(guard.by) }),
      ...(guard.notBy === undefined ? {} : { notBy: guard.notBy.map(person) }),
      ...(guard.notLoop === true ? { notLoop: true as const } : {}),
    })),
  };
}

/** A table's link to a receipt, when its rows are written by a ledger: known by the table it points at, which has a receipt table's columns. */
function receiptLinkOf(target: { view: SnapshotView; table: ResolvedTable }): string | undefined {
  if (!target.table.columns.has('receipt_id')) return undefined;
  const link = target.view?.model?.relations.find((relation) => relation.through === null && relation.from.tableId === target.table.id && relation.from.columns.length === 1 && relation.from.columns[0] === 'receipt_id');
  const receipts = link === undefined ? undefined : target.view.model.tables.find((table) => table.id === link.to.tableId);
  return receipts !== undefined && Object.keys(RECEIPT_COLUMNS).every((name) => receipts.columns.some((column) => column.name === name)) ? 'receipt_id' : undefined;
}

/**
 * The fills and checks in force for one table, or `null` when there is nothing
 * to do — which is the common case and the reason a table with no rules pays
 * nothing.
 *
 * `target.table.table` is an `EffectiveTable` on every real path; a harness
 * that builds a `ResolvedTable` by hand may leave it empty, and an empty table
 * has no rules, which is exactly "no behaviour change".
 */
export function tableRulesFor(target: { view: SnapshotView; table: ResolvedTable }): TableRules | null {
  const cached = CACHE.get(target.table);
  if (cached !== undefined) return cached;
  // What the table hands to a ledger: its own rules, and the rules of tables whose lines hang under its rows.
  const ownPostings: TablePosting[] = target.table.table?.postings ?? [];
  const postings = ownPostings.filter((posting) => posting.via === undefined);
  const heard = heardColumns(ownPostings);
  const receiptLink = receiptLinkOf(target);
  const asLine = ownPostings.filter((posting) => posting.via !== undefined);
  const linePostings: LinePosting[] = [];
  for (const other of target.view?.model?.tables ?? []) {
    for (const posting of other.postings ?? []) {
      if (posting.via === undefined) continue;
      const link = (target.view?.model?.relations ?? []).find(
        (relation) => relation.through === null && relation.from.tableId === other.id && relation.from.columns.length === 1 && relation.from.columns[0] === posting.via && relation.to.tableId === target.table.id,
      );
      if (link !== undefined && link.to.columns.length === 1) linePostings.push({ child: other.id, via: posting.via, parentKey: link.to.columns[0]!, posting });
    }
  }
  const adjust = compileAdjust(target.table.table);
  const adjustParents = adjustParentsOf(target.view?.model, target.table.table);
  const check = compileCheck(target.table.table);
  const checkParents = checkParentsOf(target.view?.model, target.table.table);
  const priced = [...new Set([...(adjust?.decided ?? []), ...adjustParents.flatMap((parent) => parent.decided)])];
  const off = target.table.table?.switchedOff;
  const switchedOff = off === undefined ? undefined : { postings: new Set(off.postings) as ReadonlySet<string>, adjust: off.adjust === true };
  const columns: readonly EffectiveColumn[] = target.table.table?.columns ?? [];
  const enums: readonly EnumDef[] = target.view?.model?.enums ?? [];
  const fills: ColumnFill[] = [];
  const checks: ColumnCheck[] = [];
  const copies: ColumnCopy[] = [];
  const sequences: ColumnSequence[] = [];
  const codes: ColumnCode[] = [];
  const stamps: ColumnStamp[] = [];
  const venueLocal: string[] = [];
  const gapless: GaplessSequence[] = [];
  const scales: { column: string; scale: Scale }[] = [];
  const defaultsFrom: ColumnDefaultFrom[] = [];
  const seals: ColumnStamp[] = [];
  const maker = target.table.table === undefined ? null : formMakerColumn(target.table.table);
  const normalizes: { column: string; how: 'trim' | 'email' | 'code' }[] = [];
  const bounds: DateBound[] = [];
  const linkable: LinkableRule[] = [];
  const changes: ChangeGuardRule[] = [];
  const states = target.table.table?.states;
  const lockedBy = target.table.table?.lockedBy ?? [];
  const stateParents = target.table.table?.stateParents ?? [];
  for (const column of columns) {
    if (column.scale !== undefined) scales.push({ column: column.name, scale: column.scale });
    if (column.venueLocal === true) venueLocal.push(column.name);
    // A code Adminium makes (and makes again when the row changes hands) is
    // its own random value, never a writer's: a secret column keeps it — kept
    // out of every reply by the secret's own masking. A column named like a
    // secret (`link_token`) would otherwise get no code at all.
    if (column.code !== undefined) {
      codes.push({ column: column.name, prefix: column.code.prefix ?? '', length: column.code.length, ...(column.code.renew === undefined ? {} : { renew: column.code.renew }) });
    }
    if (column.changes !== undefined) changes.push(changeGuardRuleOf(column.name, column.changes, columns, target));
    // A secret column is refused by the write path long before this, and a
    // fill that named one would be a way to write it sideways.
    if (target.table.columns.get(column.name)?.secret === true) continue;
    const fill = explicitFillFor(column) ?? implicitFillFor(column, target.view?.model?.dialect);
    if (fill !== null) fills.push(fill);
    if (column.fill?.kind === 'from' && column.fill.from !== undefined) defaultsFrom.push({ column: column.name, from: column.fill.from });
    const copy = copyOf(target.table.id, column, target.view?.model?.relations);
    if (copy !== null) copies.push(copy);
    if (column.sequence?.gapless === true) {
      const format = columns.find((other) => other.format?.from === column.name);
      gapless.push({
        column: column.name,
        logicalType: column.logicalType,
        start: column.sequence.start ?? 1,
        ...(column.sequence.startSetting === undefined ? {} : { startSetting: column.sequence.startSetting }),
        ...(column.sequence.scope === undefined ? {} : { scope: column.sequence.scope }),
        uniqueKeys: seriesKeys(target.table.table, column.sequence.scope, [column.name, ...(format === undefined ? [] : [format.name])]),
        ...scopeParentOf(target, column.sequence.scope),
        ...(format?.format === undefined
          ? {}
          : {
              format: {
                column: format.name,
                ...(format.format.prefix === undefined ? {} : { prefix: format.format.prefix }),
                ...(format.format.prefixSetting === undefined ? {} : { prefixSetting: format.format.prefixSetting }),
                pad: format.format.pad ?? 0,
              },
            }),
      });
    } else if (column.sequence !== undefined) {
      // A plain running number may be written out too: the same `format`, with no promise that none is skipped.
      const format = columns.find((other) => other.format?.from === column.name);
      sequences.push({
        column: column.name,
        logicalType: column.logicalType,
        start: column.sequence.start ?? 1,
        ...(format?.format === undefined
          ? {}
          : {
              format: {
                column: format.name,
                ...(format.format.prefix === undefined ? {} : { prefix: format.format.prefix }),
                ...(format.format.prefixSetting === undefined ? {} : { prefixSetting: format.format.prefixSetting }),
                pad: format.format.pad ?? 0,
              },
            }),
      });
    }
    if (column.stamp !== undefined) {
      // A form's maker reaches it while no app row links it (LA34): never a writer's to say, nor a file's.
      const held = column.name === maker ? { strict: true as const } : {};
      const stamp = { ...column.stamp, ...held, column: column.name, logicalType: column.logicalType };
      // A fingerprint is sealed last, over the row as the whole write leaves it.
      if (typeof stamp.set === 'object' && 'hashOf' in stamp.set) seals.push(stamp);
      else stamps.push(stamp);
    }
    if (column.normalize !== undefined) normalizes.push({ column: column.name, how: column.normalize });
    if (column.bounds !== undefined) {
      const bound: DateBound = { column: column.name, kind: boundKindOf(column.logicalType) };
      /** A side through a relation the snapshot still has; one it lost bounds nothing. */
      const sideOf = (side: EffectiveDateBound): DateBoundSide | undefined => {
        const extra = {
          ...(side.when === undefined ? {} : { when: side.when }),
          ...(side.strict === undefined ? {} : { strict: side.strict }),
          ...(side.days === undefined ? {} : { days: side.days }),
        };
        if (side.via === undefined) return { column: side.column, ...extra };
        const relation = target.view?.model?.relations.find(
          (r) => r.through === null && r.from.tableId === target.table.id && r.from.columns.length === 1 && r.from.columns[0] === side.via,
        );
        if (relation === undefined) return undefined;
        const type = target.view?.model?.tables.find((one) => one.id === relation.to.tableId)?.columns.find((one) => one.name === side.column)?.logicalType;
        return { column: side.column, through: { via: side.via, table: relation.to.tableId, key: relation.to.columns[0] as string, ...(type === undefined ? {} : { type }) }, ...extra };
      };
      const after = column.bounds.notAfter;
      if (after === 'today') bound.notAfter = 'today';
      else if (after !== undefined) {
        const side = sideOf(after);
        if (side !== undefined) bound.notAfter = side;
      }
      if (column.bounds.notBefore === 'now') bound.notBefore = 'now';
      else if (column.bounds.notBefore !== undefined) {
        const side = sideOf(column.bounds.notBefore);
        if (side !== undefined) bound.notBefore = side;
      }
      if (bound.notAfter !== undefined || bound.notBefore !== undefined) bounds.push(bound);
    }
    if (column.linkable !== undefined) {
      // Through the one-column foreign key the snapshot has; a link it lost, or a column of the linked table it lost, fails closed.
      const where = column.linkable.where ?? [];
      const pairs = column.linkable.same ?? [];
      const linkOf = (name: string) =>
        target.view?.model?.relations.find((r) => r.through === null && r.from.tableId === target.table.id && r.from.columns.length === 1 && r.from.columns[0] === name && r.to.columns.length === 1);
      const relation = linkOf(column.name);
      const linked = relation === undefined ? undefined : target.view?.model?.tables.find((table) => table.id === relation.to.tableId);
      const readable = linked !== undefined && [...where.map((condition) => condition.column), ...pairs.map((pair) => pair.column)].every((name) => linked.columns.some((other) => other.name === name));
      const keyType = linked?.columns.find((other) => other.name === relation?.to.columns[0])?.logicalType;
      // The written row's side of each pair: a column of its own, or one of the row a link of it names; one it lost fails closed too.
      const same: LinkableSame[] = [];
      let sides = true;
      const asNumbers = (theirs: string, ours: LogicalType | undefined): Pick<LinkableSame, 'number'> => {
        const types = [linked?.columns.find((other) => other.name === theirs)?.logicalType, ours];
        if (!types.every((type) => type !== undefined && boundKindOf(type) === 'number')) return {};
        return { number: target.view?.model?.dialect === 'sqlite' || types.includes('float') ? 'float' : 'exact' };
      };
      // SQLite keeps an amount as it is sent; the others round it to the column's places.
      const placesOf = (ours: EffectiveColumn): Pick<LinkableSame, 'places'> =>
        ours.logicalType === 'decimal' && typeof ours.numericScale === 'number' && target.view?.model?.dialect !== 'sqlite' ? { places: ours.numericScale } : {};
      for (const pair of pairs) {
        const [own, farColumn] = pair.as.split('.') as [string, string | undefined];
        const ownColumn = columns.find((other) => other.name === own);
        const stored = literalDefault(ownColumn?.default, ownColumn?.logicalType);
        const given = stored === undefined ? {} : { ownDefault: stored };
        if (ownColumn === undefined) sides = false;
        else if (farColumn === undefined) same.push({ column: pair.column, own, ...given, ...asNumbers(pair.column, ownColumn.logicalType), ...placesOf(ownColumn) });
        else {
          const hop = linkOf(own);
          const far = hop === undefined ? undefined : target.view?.model?.tables.find((table) => table.id === hop.to.tableId);
          if (hop === undefined || far === undefined || !far.columns.some((other) => other.name === farColumn)) sides = false;
          else {
            const farKeyType = far.columns.find((other) => other.name === hop.to.columns[0])?.logicalType;
            same.push({ column: pair.column, own, far: { table: far.id, key: hop.to.columns[0]!, ...(farKeyType === undefined ? {} : { keyType: farKeyType }), column: farColumn }, ...given, ...asNumbers(pair.column, far.columns.find((other) => other.name === farColumn)?.logicalType) });
          }
        }
      }
      linkable.push(
        relation === undefined || !readable || !sides
          ? { column: column.name, where, same, unresolved: true }
          : { column: column.name, table: relation.to.tableId, key: relation.to.columns[0]!, ...(keyType === undefined ? {} : { keyType }), where, same },
      );
    }
    const values = enumValuesOf(column, enums);
    /*
     * The answers this column accepts, from the rule.
     *
     * Inline values are the rule's own; a NAMED list resolves through the view,
     * which carried the values in when it was built and whose stamp moves when a
     * list is edited. A list the view does not know — deleted since, or a
     * key that never existed — contributes NOTHING: the column goes back to
     * accepting anything, rather than refusing every write because of a list
     * somebody removed.
     */
    const options =
      column.options === undefined
        ? undefined
        : 'values' in column.options
          ? column.options.values.map((item) => item.value)
          : target.view?.optionLists?.get(column.options.list);
    const check: ColumnCheck = { column: column.name, logicalType: column.logicalType };
    if (column.installedAs !== undefined) check.installedAs = column.installedAs;
    if (values !== undefined) check.enumValues = values;
    if (options !== undefined) check.options = options;
    if (column.requiredByRule === true) check.requiredByRule = true;
    if (column.requiredWhen !== undefined) {
      check.requiredWhen = column.requiredWhen;
      const other = columns.find((candidate) => candidate.name === column.requiredWhen?.column);
      const stored = literalDefault(other?.default, other?.logicalType);
      if (stored !== undefined) check.requiredWhenDefault = stored;
      if (target.view?.model?.dialect === 'mysql' && other !== undefined && other.enumRef === null && FOLDED_TEXT.has(other.logicalType)) {
        check.requiredWhenFolds = true;
      }
    }
    if (column.validation !== undefined) check.validation = column.validation;
    // A name (`true`) or a note with bounds of its own: judged on every way of writing the row.
    if (column.plainText !== undefined) check.plainText = column.plainText === true ? NAME_RULE : { digits: column.plainText.digits ?? 0, max: column.plainText.max ?? PLAIN_TEXT_MAX };
    // A check with nothing to say is still cheap, but keeping it out is what
    // makes "this table has no rules" provable.
    if (
      values !== undefined ||
      check.plainText !== undefined ||
      options !== undefined ||
      check.requiredByRule === true ||
      check.requiredWhen !== undefined ||
      check.validation !== undefined ||
      check.installedAs !== undefined ||
      checkableType(column.logicalType)
    ) {
      checks.push(check);
    }
  }
  // A column of days a price by the night reads: judged as days, so a stored value never stops the price.
  for (const name of weekdayColumns(target)) {
    const found = checks.find((check) => check.column === name);
    if (found !== undefined) found.weekdays = true;
    else checks.push({ column: name, logicalType: target.table.columns.get(name)?.logicalType ?? 'text', weekdays: true });
  }
  // A time of day a moment reads from the row: one that does not read as `HH:MM` would silently be no moment at all.
  for (const name of clockColumns(target)) {
    const found = checks.find((check) => check.column === name);
    if (found !== undefined) found.clock = true;
    else checks.push({ column: name, logicalType: target.table.columns.get(name)?.logicalType ?? 'text', clock: true });
  }
  // The hours a booking rule reads: a typo would otherwise read as a closed day, with no word to anyone.
  for (const name of bookingHoursColumns(target)) {
    const found = checks.find((check) => check.column === name);
    if (found !== undefined) found.hoursClock = true;
    else checks.push({ column: name, logicalType: target.table.columns.get(name)?.logicalType ?? 'text', hoursClock: true });
  }
  // The totals this table's rows feed, read off the parents that name it.
  const rollupsInto: RollupInto[] = [];
  // Built once per model, so each total knows the totals above it that climb from it.
  const model = target.view?.model?.tables === undefined ? undefined : modelRollups(target.view.model as { tables: readonly EffectiveTable[] });
  if (model !== undefined && !VIEWS.has(target.view.model)) VIEWS.set(target.view.model, target.view);
  for (const totals of model?.values() ?? []) {
    rollupsInto.push(...totals.filter((rollup) => rollup.child === target.table.id));
  }
  // A column an update added, which a total goes by: refused empty here, as the database refuses it on a table made with the column.
  const goneBy = new Set([...rollupsInto.flatMap((rollup) => rollup.where?.column ?? []), ...columns.flatMap((column) => column.rollup?.capUnless?.column ?? [])]);
  for (const name of goneBy) {
    const column = columns.find((candidate) => candidate.name === name);
    if (column === undefined || !column.nullable) continue;
    const never = { neverEmpty: true as const, ...((column.default ?? null) === null && copies.some((copy) => copy.column === name) ? { emptyWithLink: true as const } : {}) };
    const found = checks.find((check) => check.column === name);
    if (found !== undefined) Object.assign(found, never);
    else checks.push({ column: name, logicalType: column.logicalType, ...never });
  }
  // This table's own totals and balances: settled when one of its rows is
  // created or its `of`/`minus` changes, and written by nothing else.
  // A hand-built target may carry an empty table: it has no totals.
  const self = target.table.table?.columns === undefined ? undefined : target.table.table;
  const ownRollups: RollupInto[] = self === undefined ? [] : (model?.get(self.id) ?? rollupsOf(self));
  const balances = self === undefined ? [] : balancesOf(self);
  const formulas = self === undefined ? [] : formulasOf(self);
  const perNight = perNightOf(target);
  const follows = followsOf(target);
  const followReads = follows.length === 0 ? [] : followReadsOf(formulas, perNight, follows);
  const customerKeys = columns.flatMap((column) => (column.customerKey === undefined ? [] : [{ column: column.name, of: column.customerKey.of }]));
  const lastFours = columns.flatMap((column) => (column.codeLast4 === undefined ? [] : [{ column: column.name, of: column.codeLast4.of }]));
  const secondFactors = columns.flatMap((column) => (column.secondFactor === undefined ? [] : [{ column: column.name, user: column.secondFactor.user }]));
  const ledgerOnly = columns.filter((column) => column.ledgerOnly === true).map((column) => column.name);
  for (const code of codes) {
    const beside = lastFours.filter((last) => last.of === code.column).map((last) => last.column);
    if (beside.length > 0) code.last4 = beside;
  }
  const keyTypeOf = (tableId: string | null, key: string | null): string | undefined =>
    tableId === null || key === null ? undefined : target.view?.model?.tables?.find((table) => table.id === tableId)?.columns.find((column) => column.name === key)?.logicalType;
  const addOnLinks: SoftLink[] = columns.flatMap((column) => {
    if (column.addOnLink === undefined) return [];
    const { addOn, tableId, key } = column.addOnLink;
    const keyType = keyTypeOf(tableId, key);
    return [{ column: column.name, addOn, tableId, key, ...(keyType === undefined ? {} : { keyType }) }];
  });
  const readOnly = [
    ...ownRollups.map((r) => r.column),
    // The key of the row a "latest" took is Adminium's, like the value beside it.
    ...ownRollups.flatMap((r) => (r.latest?.row === undefined ? [] : [r.latest.row])),
    ...balances.map((b) => b.column),
    ...formulas.map((f) => f.column),
    ...(perNight === undefined ? [] : [perNight.column]),
    // A customer's key is made from the address beside it, by Adminium: no writer's value for it is kept.
    ...customerKeys.map((key) => key.column),
    // The last four of a code are cut from the code beside them, by Adminium.
    ...lastFours.map((last) => last.column),
    // Whether a staff member has a second factor is Adminium's to say.
    ...secondFactors.map((one) => one.column),
  ];
  const numbered = gapless.flatMap((sequence) => [sequence.column, ...(sequence.format === undefined ? [] : [sequence.format.column])]);
  const currencyColumn = columns.some((column) => column.name === 'currency') ? 'currency' : undefined;
  const capacity = target.table.table?.capacity;
  const capacityRules = target.table.table?.capacityRules;
  // A hand-built target may carry no model: nothing belongs to its rows.
  const capacityOwners = target.view?.model === undefined || target.table.table === undefined ? [] : ownedRules(target.view, target.table);
  // One guard a table: the booking of people, or the plain rule (`occupies`), run by the same lock and the same steps.
  const occupies = target.table.table?.occupies;
  const booking: TableBookingRule | PlainBooking | undefined = target.table.table?.booking ?? (occupies === undefined ? undefined : { plain: occupies });
  const leave = target.table.table?.leave;
  const timetable = target.table.table?.timetable;
  const bands = self === undefined ? [] : bandsOf(self, target.view?.model);
  const linkBys = self === undefined ? [] : linkBysOf(self, target.view?.model);
  // A copy through a link another copy fills runs after that copy; one through a band, after what the band reads.
  orderCopies(copies, bands);
  const decided = copies.length + sequences.length + codes.length + stamps.length > 0;
  const codeLookups = codeLookupsOf(target.view, target.table.table);
  const rules =
    fills.length === 0 &&
    checks.length === 0 &&
    !decided &&
    rollupsInto.length === 0 &&
    ownRollups.length === 0 &&
    formulas.length === 0 &&
    scales.length === 0 &&
    defaultsFrom.length === 0 &&
    gapless.length === 0 &&
    seals.length === 0 &&
    normalizes.length === 0 &&
    codeLookups.length === 0 &&
    bands.length === 0 &&
    linkBys.length === 0 &&
    bounds.length === 0 &&
    linkable.length === 0 &&
    changes.length === 0 &&
    states === undefined &&
    stateParents.length === 0 &&
    capacity === undefined &&
    capacityRules === undefined &&
    capacityOwners.length === 0 &&
    booking === undefined &&
    leave === undefined &&
    timetable === undefined &&
    venueLocal.length === 0 &&
    perNight === undefined &&
    follows.length === 0 &&
    ownPostings.length === 0 &&
    linePostings.length === 0 &&
    adjust === undefined &&
    adjustParents.length === 0 &&
    check === undefined &&
    checkParents.length === 0 &&
    customerKeys.length === 0 &&
    lastFours.length === 0 &&
    addOnLinks.length === 0 &&
    ledgerOnly.length === 0 &&
    receiptLink === undefined
      ? null
      : {
          fills,
          checks,
          ...(postings.length === 0 ? {} : { postings }),
          ...(heard.length === 0 ? {} : { heard }),
          ...(ledgerOnly.length === 0 ? {} : { ledgerOnly }),
          ...(receiptLink === undefined ? {} : { receiptLink }),
          ...(asLine.length === 0 ? {} : { asLine }),
          ...(linePostings.length === 0 ? {} : { linePostings }),
          ...(switchedOff === undefined ? {} : { switchedOff }),
          ...(adjust === undefined ? {} : { adjust }),
          ...(adjustParents.length === 0 ? {} : { adjustParents }),
          ...(check === undefined ? {} : { check }),
          ...(checkParents.length === 0 ? {} : { checkParents }),
          ...(priced.length === 0 ? {} : { priced }),
          ...((adjust?.attested.length ?? 0) === 0 ? {} : { attested: adjust!.attested }),
          ...(decided ? { copies, sequences, codes, ...(stamps.length === 0 ? {} : { stamps }) } : {}),
          ...(rollupsInto.length === 0 ? {} : { rollupsInto }),
          ...(ownRollups.length === 0 ? {} : { ownRollups }),
          ...(readOnly.length === 0 ? {} : { readOnly }),
          ...(customerKeys.length === 0 ? {} : { customerKeys }),
          ...(lastFours.length === 0 ? {} : { lastFours }),
          ...(secondFactors.length === 0 ? {} : { secondFactors }),
          ...(addOnLinks.length === 0 ? {} : { addOnLinks }),
          ...(balances.length === 0 ? {} : { balances }),
          ...(formulas.length === 0 ? {} : { formulas, literalDefaults: literalDefaultsOf(columns) }),
          ...(scales.length === 0 ? {} : { scales }),
          ...(currencyColumn === undefined ? {} : { currencyColumn }),
          ...(defaultsFrom.length === 0 ? {} : { defaultsFrom }),
          ...(gapless.length === 0 ? {} : { gapless, numbered }),
          ...(seals.length === 0 ? {} : { seals }),
          ...(normalizes.length === 0 ? {} : { normalizes }),
          ...(codeLookups.length === 0 ? {} : { codeLookups }),
          ...(bands.length === 0 ? {} : { bands }),
          ...(linkBys.length === 0 ? {} : { linkBys }),
          ...(bounds.length === 0 ? {} : { bounds }),
          ...(linkable.length === 0 ? {} : { linkable }),
          ...(changes.length === 0 ? {} : { changes }),
          ...(states === undefined ? {} : { states, ...(lockedBy.length === 0 ? {} : { lockedBy }) }),
          ...(stateParents.length === 0 ? {} : { stateParents }),
          ...(capacity === undefined ? {} : { capacity }),
          ...(capacityRules === undefined ? {} : { capacityRules }),
          ...(capacityOwners.length === 0 ? {} : { capacityOwners }),
          ...(booking === undefined ? {} : { booking }),
          ...(leave === undefined ? {} : { leave }),
          ...(timetable === undefined ? {} : { timetable }),
          ...(venueLocal.length === 0 ? {} : { venueLocal }),
          ...(perNight === undefined ? {} : { perNight }),
          ...(follows.length === 0 ? {} : { follows, followReads }),
        };
  CACHE.set(target.table, rules);
  return rules;
}

/** The balances a table keeps, each with the capped totals that guard it. */
export function balancesOf(table: Pick<EffectiveTable, 'columns'>): TableBalance[] {
  const capped = new Set(table.columns.filter((c) => c.rollup?.cap === true).map((c) => c.name));
  return table.columns.flatMap((column) => {
    const balance = column.rollup?.balance;
    if (balance === undefined) return [];
    const minus = balance.minus ?? [];
    const cappedBy = [column.name, ...minus].filter((name) => capped.has(name));
    const lifts = new Set(cappedBy.map((name) => table.columns.find((c) => c.name === name)?.rollup?.capUnless?.column));
    const lift = lifts.size === 1 ? [...lifts][0] : undefined;
    return [
      {
        column: balance.column,
        of: balance.of,
        minus,
        total: column.name,
        scale: scaleOf(table.columns.find((c) => c.name === balance.column) ?? column),
        cappedBy,
        ...(lift === undefined ? {} : { capUnless: lift }),
      },
    ];
  });
}

/** The table and key a per-parent series' scope column points at, through a relation the snapshot has. */
function scopeParentOf(target: { view: SnapshotView; table: ResolvedTable }, scope: string | undefined): { scopeParent?: { table: string; column: string } } {
  if (scope === undefined) return {};
  const relation = target.view?.model?.relations.find(
    (r) => r.through === null && r.from.tableId === target.table.id && r.from.columns.length === 1 && r.from.columns[0] === scope,
  );
  return relation === undefined ? {} : { scopeParent: { table: relation.to.tableId, column: relation.to.columns[0] as string } };
}

/**
 * The names of the unique indexes that hold a series to one row per number:
 * over the number (or its text) alone, or with the scope column. An index
 * over other columns too would let a number repeat, so it does not count.
 */
function seriesKeys(table: EffectiveTable | undefined, scope: string | undefined, columns: readonly string[]): string[] {
  const allowed = new Set(scope === undefined ? [] : [scope]);
  const covers = (keyColumns: readonly string[]) =>
    keyColumns.every((column) => allowed.has(column) || columns.includes(column)) &&
    keyColumns.filter((column) => columns.includes(column)).length === 1;
  const names = new Set<string>();
  for (const unique of table?.uniques ?? []) if (unique.name !== null && covers(unique.columns)) names.add(unique.name);
  for (const index of table?.indexes ?? []) if (index.unique && !index.primary && covers(index.columns)) names.add(index.name);
  return [...names];
}

/**
 * The places a total or a balance keeps: its scale rule, else what the
 * database says (a table no app declared), else 2. SQLite reports no scale at
 * all, which is why an app's money columns carry the rule on every engine.
 */
function scaleOf(column: EffectiveColumn): Scale {
  return column.scale ?? column.numericScale ?? 2;
}

/** The places a formula's result is rounded to: its scale rule, else 0 for a whole number and 4 for a decimal. */
function formulaScale(column: EffectiveColumn): Scale {
  if (column.scale !== undefined) return column.scale;
  return column.logicalType === 'integer' || column.logicalType === 'bigint' ? 0 : 4;
}

/**
 * How large a number a formula column holds (see `ColumnFormula.limit`): a
 * 32-bit integer on every engine for an `integer` (SQLite would take more,
 * the other two would not), a 64-bit one for a `bigint`, and the declared
 * digits of a `numeric(p, s)`, which SQLite reports too.
 */
function limitOf(column: Pick<EffectiveColumn, 'logicalType' | 'numericPrecision' | 'numericScale'>): ColumnFormula['limit'] {
  if (column.logicalType === 'integer') return { max: 2_147_483_647n };
  if (column.logicalType === 'bigint') return { max: 9_223_372_036_854_775_807n };
  if (column.logicalType === 'decimal' && column.numericPrecision !== null && column.numericPrecision > 0) {
    return { digits: column.numericPrecision - (column.numericScale ?? 0) };
  }
  return undefined;
}

/** Whether a worked-out value fits the column's limit. */
function withinLimit(value: unknown, limit: NonNullable<ColumnFormula['limit']>): boolean {
  const text = String(value).trim().replace(/^[+-]/, '');
  if (!/^\d+(\.\d+)?$/.test(text)) return true;
  const whole = text.split('.')[0]!.replace(/^0+/, '');
  if ('digits' in limit) return whole.length <= limit.digits;
  return BigInt(whole === '' ? '0' : whole) <= limit.max;
}

/** A table's formulas, each after every formula column it reads. */
export function formulasOf(table: Pick<EffectiveTable, 'columns'>): ColumnFormula[] {
  const byName = new Map<string, EffectiveColumn>();
  for (const column of table.columns) if (column.formula !== undefined) byName.set(column.name, column);
  if (byName.size === 0) return [];
  // A cycle is refused where the rule is written; here it stops at the first repeat.
  const out: ColumnFormula[] = [];
  const seen = new Set<string>();
  const visit = (name: string): void => {
    if (seen.has(name)) return;
    seen.add(name);
    const column = byName.get(name)!;
    const reads = formulaColumns(column.formula!);
    for (const read of reads) if (byName.has(read)) visit(read);
    const limit = limitOf(column);
    const lengths = [column.maxLength, column.validation?.maxLength].filter((n): n is number => typeof n === 'number' && n > 0);
    const joined = isTextFormula(column.formula) && lengths.length > 0 ? Math.min(...lengths) : undefined;
    out.push({
      column: name,
      expr: column.formula!,
      scale: formulaScale(column),
      reads,
      ...(limit === undefined ? {} : { limit }),
      ...(joined === undefined ? {} : { maxLength: joined }),
      ...(column.normalize === undefined ? {} : { normalize: column.normalize }),
    });
  };
  for (const name of byName.keys()) visit(name);
  return out;
}

/** The formula columns that read `column`, directly or through another formula. */
/** The formulas worked out from any of `columns`, at any depth. */
function derivedFromAll(formulas: readonly ColumnFormula[], columns: readonly string[]): string[] {
  return [...new Set(columns.flatMap((column) => derivedFrom(formulas, column)))];
}

export function derivedFrom(formulas: readonly ColumnFormula[], column: string): string[] {
  const out = new Set<string>();
  // In order, so a formula is seen after every formula it reads.
  for (const formula of formulas) {
    if (formula.reads.some((read) => read === column || out.has(read))) out.add(formula.column);
  }
  return [...out];
}

/** Every table's totals, per model: built once, so a total and the totals that climb from it are the same objects. */
const ROLLUPS = new WeakMap<object, Map<string, RollupInto[]>>();

/** A view of each model whose totals were compiled: where the copies that follow a total find their tables. */
const VIEWS = new WeakMap<object, SnapshotView>();

/**
 * The totals of every table of a model, by table id, each knowing the totals
 * one table higher that add up what it moves (`RollupInto.climbs`).
 */
/**
 * The columns a stamp watches (the columns its triggers name), and a
 * working-day stamp reads besides (its `from`, its `days`). A settle that
 * moves one of them works the stamp out again (`decide.ts`
 * `stampsAfterSettle`): an enrolment's `completed_at` once its lessons are.
 */
function settleStampReads(stamp: ColumnStampRule): string[] {
  const triggers = Array.isArray(stamp.on) ? stamp.on : [stamp.on];
  const watched = triggers.flatMap((trigger) => (trigger === 'create' ? [] : 'columns' in trigger ? trigger.columns : [trigger.column]));
  if (typeof stamp.set !== 'object' || !('addWorkingDays' in stamp.set)) return watched;
  const rule = stamp.set.addWorkingDays;
  return [...(rule.from === 'now' ? [] : [rule.from]), ...(typeof rule.days === 'string' ? [rule.days] : []), ...watched];
}

function modelRollups(model: { tables: readonly EffectiveTable[]; relations?: readonly Relation[] }): Map<string, RollupInto[]> {
  const cached = ROLLUPS.get(model);
  if (cached !== undefined) return cached;
  const out = new Map<string, RollupInto[]>();
  for (const table of model.tables) {
    const totals = rollupsOf(table, model.tables, model);
    if (totals.length > 0) out.set(table.id, totals);
  }
  const all = [...out.values()].flat();
  for (const rollup of all) {
    const balanced = rollup.balances.map((balance) => balance.column);
    // A formula over a balance moves with it too (an invoice turning paid), and so climbs as the balance does.
    const moved = new Set([rollup.column, ...rollup.derived, ...balanced, ...derivedFromAll(rollup.formulas, balanced)]);
    // A stamp the settle sets off is a column it moves too: the order's newest ready-by climbs from a job's.
    const parent = model.tables.find((table) => table.id === rollup.parent);
    for (const column of parent?.columns ?? []) if (column.stamp !== undefined && settleStampReads(column.stamp).some((read) => moved.has(read))) moved.add(column.name);
    rollup.climbs = all.filter(
      (above) =>
        above !== rollup &&
        above.child === rollup.parent &&
        [above.sum, above.times, above.percentBy, above.unlessSet, above.where?.column, above.within?.column, above.latest?.of, above.latest?.by].some((column) => column !== undefined && column !== '' && moved.has(column)),
    );
  }
  for (const [parent, totals] of out) {
    const moved = new Set(totals.flatMap((rollup) => [rollup.column, ...(rollup.latest?.row === undefined ? [] : [rollup.latest.row]), ...rollup.derived]));
    const following = followsInto(model, parent).filter((follow) => moved.has(follow.from));
    if (following.length === 0) continue;
    const follows: TotalFollows = { out: following, view: () => VIEWS.get(model) };
    for (const rollup of totals) rollup.follows = follows;
  }
  ROLLUPS.set(model, out);
  return out;
}

/**
 * The index a table's rows are found by through one of its links: one that
 * begins with the link and holds every row. Its name, true where the link is
 * the table's own key and no index is listed for it (SQLite), else undefined.
 */
export function linkIndex(table: Pick<EffectiveTable, 'indexes' | 'primaryKey'>, via: string): string | true | undefined {
  const index = table.indexes.find((one) => one.columns[0] === via && one.expression === null && !one.partial && (one.method === null || one.method === 'btree'));
  return index?.name ?? (table.primaryKey[0] === via ? true : undefined);
}

/** Every link the totals of a model go over, whether an index carries it, and the totals that go over it, as `<table>.<column>`. */
export function totalLinksOf(model: { tables: readonly EffectiveTable[]; relations?: readonly Relation[] }): { table: string; column: string; indexed: boolean; totals: string[] }[] {
  const links = new Map<string, { table: string; column: string; indexed: boolean; totals: string[] }>();
  for (const rollup of [...modelRollups(model).values()].flat()) {
    const key = `${rollup.child}\u0000${rollup.via}`;
    const link = links.get(key) ?? { table: rollup.child, column: rollup.via, indexed: rollup.viaIndex !== undefined, totals: [] };
    link.totals.push(`${rollup.parent}.${rollup.column}`);
    links.set(key, link);
  }
  return [...links.values()];
}

/** A table's totals, as the writes to its child rows settle them; none for a table without a one-column key. */
function rollupsOf(parent: EffectiveTable, tables?: readonly EffectiveTable[], model?: { relations?: readonly Relation[] }): RollupInto[] {
  if (parent.primaryKey?.length !== 1) return [];
  /** A child's one-column key: what settles "the newest" between two rows of the same moment. */
  const keyOf = (child: string): string | undefined => {
    const key = tables?.find((table) => table.id === child)?.primaryKey;
    return key?.length === 1 ? key[0] : undefined;
  };
  const indexOf = (child: string, via: string): string | true | undefined => {
    const table = tables?.find((one) => one.id === child);
    return table === undefined ? undefined : linkIndex(table, via);
  };
  const balances = balancesOf(parent);
  const formulas = formulasOf(parent);
  const bands = bandsOf(parent, model).filter((band) => band.when === 'settle');
  const currencyColumn = parent.columns.some((column) => column.name === 'currency') ? 'currency' : undefined;
  const siblings: RollupInto[] = [];
  for (const column of parent.columns) {
    if (column.rollup !== undefined) {
      siblings.push(rollupOf(parent, column, column.rollup, balances, siblings, formulas, currencyColumn, keyOf(column.rollup.from), bands, indexOf(column.rollup.from, column.rollup.via)));
    }
  }
  return siblings;
}

/**
 * The balances a write to this total must keep at zero or above: those it is
 * part of that a capped total guards — as the total, as something taken off,
 * or as what the balance is worked out from (an invoice's total, lowered by
 * deleting a line after it was paid).
 */
export function guardedBy(rollup: Pick<RollupInto, 'column' | 'balances'> & { derived?: readonly string[] }): TableBalance[] {
  // Through the parent's formulas too: a line lowers the subtotal, the
  // subtotal the total a formula works out, and the balance is taken from it.
  const moves = new Set([rollup.column, ...(rollup.derived ?? [])]);
  return rollup.balances.filter(
    (balance) =>
      balance.cappedBy.length > 0 &&
      (balance.cappedBy.includes(rollup.column) || moves.has(balance.of) || balance.minus.some((column) => moves.has(column))),
  );
}

/** One of a parent's totals, as the writes to its child rows settle it. */
function rollupOf(
  parent: EffectiveTable,
  column: EffectiveColumn,
  rollup: NonNullable<EffectiveColumn['rollup']>,
  balances: TableBalance[],
  siblings: RollupInto[],
  formulas: ColumnFormula[],
  currencyColumn: string | undefined,
  childKey?: string,
  bands: readonly ColumnBand[] = [],
  viaIndex?: string | true,
): RollupInto {
  const fromTotal = derivedFrom(formulas, column.name);
  // A band whose number is this total, or a formula over it: its link, what is copied through it, and the formulas over those move too.
  const picked = bands.filter((band) => band.value === column.name || fromTotal.includes(band.value));
  const throughBands = picked.flatMap((band) => [band.column, ...band.copies.map((copy) => copy.column)]);
  const derived = [...new Set([...fromTotal, ...throughBands, ...throughBands.flatMap((moved) => derivedFrom(formulas, moved))])];
  const out: RollupInto = {
    parent: parent.id,
    parentKey: parent.primaryKey[0] as string,
    column: column.name,
    child: rollup.from,
    via: rollup.via,
    ...(viaIndex === undefined ? {} : { viaIndex }),
    sum: rollup.sum ?? '',
    ...(rollup.count === true ? { count: true as const } : {}),
    ...(rollup.latest === undefined ? {} : { latest: { of: rollup.latest.of, by: rollup.latest.by, key: childKey ?? '', ...(rollup.latest.row === undefined ? {} : { row: rollup.latest.row }) } }),
    ...(rollup.times === undefined ? {} : { times: rollup.times }),
    ...(rollup.percentBy === undefined ? {} : { percentBy: rollup.percentBy }),
    ...(rollup.unlessSet === undefined ? {} : { unlessSet: rollup.unlessSet }),
    ...(rollup.where === undefined ? {} : { where: rollup.where }),
    ...(rollup.within === undefined ? {} : { within: { column: rollup.within.column, from: rollup.within.from, to: rollup.within.to } }),
    scale: scaleOf(column),
    balances,
    capped: false,
    siblings,
    climbs: [],
    formulas,
    ...(currencyColumn === undefined ? {} : { currencyColumn }),
    derived,
    bands: picked,
  };
  out.capped = guardedBy(out).length > 0;
  return out;
}

/**
 * The values without the columns only Adminium writes: totals and balances
 * (the settle's), formulas (worked out after the hooks), and a gapless number
 * with its text (taken inside the write). A whole-row edit sends them back as
 * it read them; dropping them, rather than refusing the edit, keeps every form
 * working and the value Adminium's alone.
 *
 * An import is history, and keeps the numbers it brings: a studio moving its
 * past invoices keeps INV-0042 as INV-0042.
 */
export function withoutReadOnly(rules: TableRules | null, values: Row, origin?: WriteOrigin, stamps?: 'left-out'): Row {
  // An import brings in history: a stay's price as it was charged, not today's rates.
  const imported = origin === 'import' && rules?.perNight !== undefined ? rules.perNight.column : null;
  // Whether "anyone" picked the person is the guard's to say. Only history keeps it: an undo, or an app's sample rows (not a person's file).
  const booking = rules?.booking;
  const pickFlag = booking === undefined || 'plain' in booking ? undefined : booking.anyone?.flag;
  const history = origin === 'undo' || (origin === 'import' && stamps !== 'left-out');
  const dropped = [
    ...(rules?.readOnly ?? []).filter((column) => column !== imported),
    ...(origin === 'import' ? (rules?.attested ?? []) : [...(rules?.numbered ?? []), ...(rules?.priced ?? [])]),
    ...(pickFlag === undefined || history ? [] : [pickFlag]),
    // A request's state and count are the leave rules' to say. Only history keeps what it brings, and the leave door's own write.
    ...(rules?.leave === undefined || history || origin === 'leave' ? [] : LEAVE_DECIDED),
    // What an add-on answered is its to say, through the answer; history keeps what it brings.
    ...(history || origin === 'answer' ? [] : (rules?.heard ?? [])),
    ...(rules?.receiptLink === undefined || history || origin === 'ledger' ? [] : [rules.receiptLink]),
    // What a ledger's own code says of a row is said by that code; history keeps what it brings.
    ...(history || origin === 'ledger' ? [] : (rules?.ledgerOnly ?? [])),
  ];
  if (!dropped.some((column) => Object.prototype.hasOwnProperty.call(values, column))) return values;
  const out = { ...values };
  for (const column of dropped) delete out[column];
  return out;
}

/** Whether the table numbers its rows without gaps: undoing a create would hand its number out twice. */
export function numbersWithoutGaps(rules: TableRules | null): boolean {
  return (rules?.gapless?.length ?? 0) > 0;
}

// --- filling -----------------------------------------------------------------

function fillValue(fill: ColumnFill, ctx: FillContext): unknown {
  switch (fill.kind) {
    case 'now':
      return renderNow({ logicalType: fill.logicalType }, ctx.now);
    case 'uuid':
      return randomUUID();
    case 'literal':
      return fill.text ?? null;
    case 'current-user':
      return (fill.userField === 'name' ? ctx.actor?.label : ctx.actor?.id) ?? null;
    default:
      // `database` and `none` write nothing.
      return null;
  }
}

/**
 * The values with every absent fillable column filled in.
 *
 * A SUPPLIED VALUE ALWAYS WINS, including an explicit `null`: the fill fires
 * on an absent KEY, not on an empty one, so "clear this column" stays a thing
 * a caller can say.
 *
 * Returns the SAME OBJECT when nothing was added, so the "no rules, no change"
 * claim is provable by identity rather than by deep equality.
 */
export function fillRow(
  rules: TableRules | null,
  action: WriteAction,
  values: Row,
  ctx: FillContext,
): Row {
  if (rules === null || action === 'delete') return values;
  let out: Row | null = null;
  for (const fill of rules.fills) {
    if (fill.kind === 'database' || fill.kind === 'none') continue;
    if (action === 'update' && !fill.onUpdate) continue;
    if (Object.prototype.hasOwnProperty.call(values, fill.column)) continue;
    if (ctx.granted !== undefined && !ctx.granted(fill.column)) continue;
    const value = fillValue(fill, ctx);
    if (value === null) continue;
    out ??= { ...values };
    out[fill.column] = value;
  }
  return out ?? values;
}

// --- checking ----------------------------------------------------------------

/**
 * What each engine refuses on its own. SQLite's dynamic typing accepts almost
 * anything, so checking a shape it tolerates would refuse a write that
 * succeeds there today. The columns an app or an add-on made there are the
 * exception: {@link installedIssue}.
 */
function enforces(dialect: Dialect, what: 'number' | 'boolean' | 'json' | 'uuid'): boolean {
  if (dialect === 'sqlite') return false;
  // MySQL has no uuid type — the column is char/varchar and takes any string.
  if (what === 'uuid') return dialect === 'postgres';
  return true;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Numbers arrive as strings from a raw API caller, from an automation's
 * resolved values and from every CSV cell, and all three succeed today.
 */
function numberIssue(value: unknown): FieldIssue | null {
  if (typeof value === 'number') return Number.isFinite(value) ? null : { code: 'invalid' };
  if (typeof value === 'bigint') return null;
  if (typeof value === 'string') {
    // `trim()` and `Number()` read past a space no database does: every engine refuses it, or keeps the text.
    if (HIDDEN_CHARACTER.test(value)) return { code: 'invalid-character' };
    const trimmed = value.trim();
    if (trimmed === '') return { code: 'invalid' };
    return Number.isFinite(Number(trimmed)) ? null : { code: 'invalid' };
  }
  return { code: 'invalid' };
}

/** A space that is no ordinary one, or a mark nobody sees: what a cell copied from a sheet or a web page brings along. */
const HIDDEN_CHARACTER = /(?! )[\p{Z}\p{Cf}]/u;

/** Text SQLite's number columns turn into a number. Any other it keeps as text, `0x10` included, which `Number()` reads as 16. */
const SQLITE_NUMBER = /^[ \t\n\v\f\r]*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?[ \t\n\v\f\r]*$/i;

/** Nothing typed: ordinary spaces at most. A no-break space alone is a text. */
const EMPTY_BOX = /^[ \t\n\v\f\r]*$/;

/** A yes or a no, in any spelling {@link booleanOf} reads — and the write path stores as the answer it names. */
function booleanIssue(value: unknown): FieldIssue | null {
  return booleanOf(value) === null ? { code: 'invalid' } : null;
}

/**
 * A value for a column an app or an add-on made on SQLite: held to the type
 * its file gives it, as Postgres and MySQL hold it by themselves. A text in an
 * amount would otherwise be kept, and count as nothing in every total.
 *
 * What SQLite keeps soundly, or a form sends for "no value", goes on passing:
 * a blank text (the form's empty box on a column that takes no NULL), and
 * `true`/`false` for a whole number, which is stored as 1 or 0.
 */
function installedIssue(kind: NonNullable<ColumnCheck['installedAs']>, logicalType: LogicalType, value: unknown): FieldIssue | null {
  if (typeof value === 'string' && EMPTY_BOX.test(value)) return null;
  if (kind === 'boolean') return booleanIssue(value);
  if (kind === 'json') return jsonIssue(value);
  if (typeof value === 'boolean' && (logicalType === 'integer' || logicalType === 'bigint' || logicalType === 'boolean')) return null;
  // An int the app marks as a yes or a no takes the words of one too.
  if (logicalType === 'boolean') return booleanIssue(value);
  return numberIssue(value) ?? (typeof value === 'string' && !SQLITE_NUMBER.test(value) ? { code: 'invalid' } : null);
}

/**
 * Whether a change sends an app's own column a value its type does not take:
 * it is let through only as the row holds it already (`checkRow`), so the row
 * has to be read for it.
 */
export function sendsMisfit(rules: Pick<TableRules, 'checks'> | null, values: Row, dialect: Dialect): boolean {
  return (rules?.checks ?? []).some((check) => {
    const value = values[check.column];
    if (refusedRange(check, value) !== null) return true;
    return dialect === 'sqlite' && check.installedAs !== undefined && value !== null && value !== undefined && installedIssue(check.installedAs, check.logicalType, value) !== null;
  });
}

function jsonIssue(value: unknown): FieldIssue | null {
  if (typeof value !== 'string') return null; // an object is serialized by the driver
  try {
    JSON.parse(value);
    return null;
  } catch {
    return { code: 'invalid' };
  }
}

/**
 * Digits, spaces and the punctuation a written phone number uses — including
 * an area code in brackets at the START, "(415) 555-0132", the usual way to
 * write a North American number (it was refused there, and only there).
 */
const PHONE = /^\+?\(?[0-9][0-9\s().-]{4,}$/;

/** The longest web address a `url` column takes. */
const URL_MAX = 2_048;

/**
 * The rules an ADMIN typed. Never a classifier's guess: enforcing a
 * guessed format would start refusing imports of old data that has always been
 * in the table.
 */
function validationIssue(rules: ColumnValidation, value: unknown): FieldIssue | null {
  if (typeof value === 'string') {
    const text = value.trim();
    if (rules.minLength !== undefined && text.length < rules.minLength) {
      return { code: 'too-short', n: rules.minLength };
    }
    if (rules.maxLength !== undefined && text.length > rules.maxLength) {
      return { code: 'too-long', n: rules.maxLength };
    }
    if (text !== '' && rules.format !== undefined) {
      const ok =
        rules.format === 'email'
          ? hasAddressForm(text)
          : rules.format === 'phone'
            ? PHONE.test(text)
            : text.length <= URL_MAX && URL.canParse(text);
      if (!ok) return { code: 'format' };
    }
  }
  if (rules.min !== undefined || rules.max !== undefined) {
    const n = typeof value === 'number' ? value : Number(String(value).trim());
    if (Number.isFinite(n)) {
      if (rules.min !== undefined && n < rules.min) return { code: 'too-small', n: rules.min };
      if (rules.max !== undefined && n > rules.max) return { code: 'too-large', n: rules.max };
    }
  }
  return null;
}

/** A number in the range the app refuses (`validation.not`), with the app's words. Whether the value changed is the caller's to know. */
function refusedRange(check: ColumnCheck, value: unknown): FieldIssue | null {
  const refused = check.validation?.not;
  if (refused === undefined || blank(value)) return null;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  return Number.isFinite(n) && n >= refused.from && n <= refused.to ? { code: 'refused-range', words: refused.say } : null;
}

function issueFor(check: ColumnCheck, value: unknown, dialect: Dialect, unchanged = false): FieldIssue | null {
  if (value === null || value === undefined) return null;
  // A name or a note that may send nobody anywhere: no web or email address, no handle, only so many digits.
  if (check.plainText !== undefined && value !== '' && !linkFreeText(value, check.plainText)) return { code: 'plain-text' };
  if (check.weekdays === true && weekdaysOf(value) === null) return { code: 'format' };
  if (check.clock === true && value !== '' && clockOf(value) === null) return { code: 'format' };
  if (check.hoursClock === true && value !== '' && clockOf(value) === null && !(typeof value === 'string' && /^24:00(:00)?$/.test(value.trim()))) return { code: 'format' };
  if (check.validation !== undefined) {
    const issue = validationIssue(check.validation, value);
    if (issue !== null) return issue;
  }
  if (check.options !== undefined) {
    // An admin's list. The database knows nothing about it, so this check is
    // the only thing between a typo and a column full of near-misses.
    if (!check.options.includes(String(value))) return { code: 'not-allowed' };
  }
  if (check.enumValues !== undefined) {
    return check.enumValues.includes(String(value)) ? null : { code: 'not-allowed' };
  }
  if (dialect === 'sqlite' && check.installedAs !== undefined && !unchanged) return installedIssue(check.installedAs, check.logicalType, value);
  switch (check.logicalType) {
    case 'integer':
    case 'bigint':
    case 'decimal':
    case 'float':
      return enforces(dialect, 'number') ? numberIssue(value) : null;
    case 'boolean':
      return enforces(dialect, 'boolean') ? booleanIssue(value) : null;
    case 'json':
      return enforces(dialect, 'json') ? jsonIssue(value) : null;
    case 'uuid':
      if (!enforces(dialect, 'uuid')) return null;
      return typeof value === 'string' && !UUID.test(value) ? { code: 'invalid' } : null;
    default:
      return null;
  }
}

// --- text no engine keeps alike ----------------------------------------------

/**
 * The columns whose value holds U+0000, each refused `invalid-character`, and
 * those holding text that is no day or time where one goes (blank text, a 30
 * February, words: `namesNoWhen`), refused `invalid`; or `null` when none
 * does. With no `dialect`, only what every engine refuses is judged.
 *
 * Postgres refuses the character in any text it is sent (and its escape in a
 * `jsonb` value), while MySQL and SQLite store it — so without this one
 * engine answered 500 and the other two kept a value that no Postgres copy,
 * export or later move of the data could hold. It is refused on every engine,
 * in every column, whatever type it has and whether or not the table has a
 * rule: no column takes it on all three. Raw bytes (a `Uint8Array`) are not
 * text and are not judged.
 */
export function unstorableText(values: Row, columns?: ReadonlyMap<string, { readonly logicalType: LogicalType }>, dialect?: Dialect): FieldIssues | null {
  let issues: FieldIssues | null = null;
  for (const [column, value] of Object.entries(values)) {
    const type = columns?.get(column)?.logicalType;
    if (holdsNul(value, type === 'json')) (issues ??= {})[column] = { code: 'invalid-character' };
    // Text that is no date or time: Postgres and MySQL refuse it, and SQLite would keep it as one.
    else if (type !== undefined && WHEN_TYPES.has(type) && typeof value === 'string' && namesNoWhen(type, value, dialect)) (issues ??= {})[column] = { code: 'invalid' };
  }
  return issues;
}

/** The column types that hold a day or a time. */
const WHEN_TYPES: ReadonlySet<LogicalType> = new Set<LogicalType>(['date', 'time', 'timestamp', 'timestamptz']);

/** Whether a column holds no answer: nothing, or only spaces. */
const blank = (value: unknown): boolean => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

/** Text columns MySQL compares by their collation, which ignores case (and, by default, accents). */
const FOLDED_TEXT: ReadonlySet<LogicalType> = new Set<LogicalType>(['text', 'varchar']);

/** Whether two texts are one to a MySQL collation: no case, no accents, no spaces at the end. */
const foldedSame = (a: string, b: string): boolean => a.trimEnd().localeCompare(b.trimEnd(), 'en', { sensitivity: 'base' }) === 0;

/**
 * Whether a write changes a column: it sends it, and — when the stored row is
 * known — sends something other than what is stored. A whole-row form sends
 * every field back as it read it; one it did not change is no change.
 */
function changes(values: Row, stored: Row | null | undefined, column: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(values, column)) return false;
  if (stored === null || stored === undefined) return true;
  const [now, was] = [values[column], stored[column]];
  return !((blank(now) && blank(was)) || sameValue(now, was));
}

/** Whether a `requiredWhen` lists yes-or-no answers: its other column is read as a boolean. */
const readsBoolean = (when: ColumnRequiredWhen): boolean => when.in.some((listed) => typeof listed === 'boolean');

/**
 * The columns Adminium fills as surely as a default — nobody is asked for
 * them. A running number is claimed only after the check, so it is absent
 * there.
 */
function filledColumns(rules: TableRules): Set<string> {
  return new Set([
    ...rules.fills.filter((f) => f.kind !== 'none').map((f) => f.column),
    ...(rules.copies ?? []).map((c) => c.column),
    ...(rules.sequences ?? []).flatMap((c) => (c.format === undefined ? [c.column] : [c.column, c.format.column])),
    ...(rules.codes ?? []).map((c) => c.column),
    ...(rules.stamps ?? []).map((c) => c.column),
    ...(rules.seals ?? []).map((c) => c.column),
    ...(rules.formulas ?? []).map((c) => c.column),
    ...(rules.numbered ?? []),
  ]);
}

/**
 * The columns a NEW row must be given a value for, as far as can be told
 * before it is tried: an admin's "required", and a NOT NULL column nothing
 * fills (no default, not generated, not a key the database counts, not one of
 * Adminium's own fills). The write itself is still the judge (a trigger may
 * fill what looks empty); this is what somebody proposing a row is told
 * beforehand, so the first try is not the one that finds out.
 */
export function requiredOnCreate(target: { view: SnapshotView; table: ResolvedTable }): string[] {
  const rules = tableRulesFor(target);
  const filled = rules === null ? new Set<string>() : filledColumns(rules);
  const byRule = new Set((rules?.checks ?? []).filter((check) => check.requiredByRule === true).map((check) => check.column));
  const out: string[] = [];
  for (const column of target.table.table.columns) {
    const shown = target.table.columns.get(column.name);
    if (shown === undefined || shown.secret || shown.unreadable === true) continue;
    if (column.isGenerated || filled.has(column.name)) continue;
    if (byRule.has(column.name) || (!column.nullable && column.default === null)) out.push(column.name);
  }
  return out;
}

/**
 * The columns nobody is asked for when another column says they are needed:
 * the filled ones, but for a copy that only fills what a write leaves out.
 * With nothing to copy such a column is still empty, and a person is the one
 * to ask (an order's address is its supplier's unless one is typed).
 */
function neverAskedFor(rules: TableRules): Set<string> {
  const filled = filledColumns(rules);
  for (const copy of rules.copies ?? []) if (copy.mode === 'default' && copy.follow !== true) filled.delete(copy.column);
  // Nor a stamp: it fills a person's write before this judges it, and never a write that brings history (a won deal brought in
  // without its closed date is asked for one, not dated by the import).
  for (const stamp of rules.stamps ?? []) filled.delete(stamp.column);
  return filled;
}

/** Whether the other column's value is one the rule lists, as the database would compare it. */
export function requiredBy(check: Pick<ColumnCheck, 'requiredWhen' | 'requiredWhenFolds'>, value: unknown): boolean {
  const when = check.requiredWhen;
  if (when === undefined || blank(value)) return false;
  return when.in.some(
    (listed) => sameValue(value, listed) || (check.requiredWhenFolds === true && typeof value === 'string' && typeof listed === 'string' && foldedSame(value, listed)),
  );
}

/**
 * The issues in one row, or `null` when there are none.
 *
 * Only SUPPLIED keys are judged, on a create as much as on an update: what an
 * absent key means is the database's business (a default, a trigger, a NOT
 * NULL refusal), and pre-judging it is the preflight this module refuses to
 * have. One exception is a copy a total goes by (`emptyWithLink`). The other
 * is an admin's own "required" rule, which is asked
 * of the row as the write leaves it — `stored` is the row as it is, on an
 * update; on a create, a `requiredWhen`'s other column the write leaves out
 * is read as its database default.
 */
export function checkRow(
  rules: TableRules | null,
  action: WriteAction,
  values: Row,
  ctx: { dialect: Dialect; stored?: Row | null; /** The row before the write, where `stored` is not it: what a refused range tells a change by. */ was?: Row | null; columns?: ReadonlyMap<string, { readonly logicalType: LogicalType }> },
): FieldIssues | null {
  // Text no engine keeps alike is refused on a table with no rules too.
  let issues: FieldIssues | null = unstorableText(values, ctx.columns, ctx.dialect);
  if (rules === null) return issues;
  const add = (column: string, issue: FieldIssue): void => {
    issues ??= {};
    issues[column] ??= issue;
  };
  const filled = filledColumns(rules);
  const unasked = neverAskedFor(rules);
  for (const check of rules.checks) {
    const supplied = Object.prototype.hasOwnProperty.call(values, check.column);
    /*
     * The ONE "required" the server enforces: an admin's explicit rule.
     * A NOT NULL column is still the database's business — a trigger may fill
     * it, and refusing here would refuse writes that succeed today.
     *
     * On a create an absent key is a missing answer; on an update it means
     * "not part of this change", so only a supplied empty one is refused. A
     * column something fills is never asked for.
     */
    if (check.requiredByRule === true && !filled.has(check.column)) {
      const value = supplied ? values[check.column] : undefined;
      if (blank(value) && (action === 'create' || supplied)) add(check.column, { code: 'required' });
    }
    /*
     * Required only while another column of the row holds a listed value (an
     * away event names who is away). Judged on the row as the write leaves
     * it, whenever the write touches either column: emptying this one, or
     * moving the other to a listed value over an empty one. A change to
     * neither leaves a row as it was, and is not judged.
     */
    const when = check.requiredWhen;
    if (when !== undefined && !unasked.has(check.column)) {
      const sent = Object.prototype.hasOwnProperty.call(values, when.column);
      // A yes or a no the rule cannot read is no answer to it (SQLite keeps whatever it is given).
      if (sent && readsBoolean(when) && !blank(values[when.column]) && booleanOf(values[when.column]) === null) add(when.column, { code: 'invalid' });
      if (action === 'create' || changes(values, ctx.stored, check.column) || changes(values, ctx.stored, when.column)) {
        // A create that leaves the other column out gets the database's default there.
        const base = action === 'create' ? (sent || check.requiredWhenDefault === undefined ? {} : { [when.column]: check.requiredWhenDefault }) : (ctx.stored ?? {});
        const row = { ...base, ...values };
        if (blank(row[check.column]) && requiredBy(check, row[when.column])) add(check.column, { code: 'required' });
      }
    }
    if (check.neverEmpty === true && (supplied || (action === 'create' && check.emptyWithLink === true)) && blank(values[check.column])) {
      // One Adminium works out is mended in what it is worked out from: the empty ones are named, and for a copy the link it is read through.
      const row: Row = { ...(ctx.stored ?? {}), ...values };
      const formula = rules.formulas?.find((one) => one.column === check.column);
      const inputs = formula === undefined ? [check.column] : inputsOf(rules.formulas ?? [], formula).filter((column) => blank(row[column]));
      for (const column of inputs.length > 0 ? inputs : [check.column]) add(rules.copies?.find((copy) => copy.column === column && blank(row[copy.via]))?.via ?? column, { code: 'required' });
    }
    if (!supplied) continue;
    // A row SQLite kept with such a value from before can still be changed in its other fields: sent back as it is, to the
    // letter, it is not judged again. (`0x10` over a stored 16 is the same number and another value.)
    const unchanged = action === 'update' && check.installedAs !== undefined && values[check.column] === ctx.stored?.[check.column];
    const issue = issueFor(check, values[check.column], ctx.dialect, unchanged);
    if (issue !== null) add(check.column, issue);
    // A value the row holds from before the rule may be sent back with the rest of the form: only a new one is refused.
    else if (action === 'create' || changes(values, ctx.was ?? ctx.stored, check.column)) {
      const refused = refusedRange(check, values[check.column]);
      if (refused !== null) add(check.column, refused);
    }
  }
  /*
   * A worked-out number the column cannot hold — the hours between two
   * moments centuries apart in a `numeric(6, 2)` — is refused here, on every
   * engine, rather than by the database (Postgres names no column, MySQL the
   * formula's, which nobody can edit, and SQLite keeps it). The columns it is
   * worked out from are named: the ones this write gave, else all of them.
   */
  for (const formula of rules.formulas ?? []) {
    const value = values[formula.column];
    if (formula.limit === undefined || value === null || value === undefined || withinLimit(value, formula.limit)) continue;
    const inputs = inputsOf(rules.formulas ?? [], formula);
    const given = inputs.filter((column) => Object.prototype.hasOwnProperty.call(values, column));
    for (const column of given.length > 0 ? given : inputs) add(column, { code: 'out-of-range' });
  }
  // A price by the night the column cannot hold, or a stay too long to price: its dates are named.
  const priced = rules.perNight;
  if (priced !== undefined) {
    for (const [column, issue] of Object.entries(priceIssuesOf(values) ?? {})) add(column, issue);
    const value = values[priced.column];
    if (priced.limit !== undefined && value !== null && value !== undefined && !withinLimit(value, priced.limit)) {
      const given = [priced.from, priced.to, priced.rate.via].filter((column) => Object.prototype.hasOwnProperty.call(values, column));
      for (const column of given.length > 0 ? given : [priced.to]) add(column, { code: 'out-of-range' });
    }
  }
  return issues;
}

/** A column's `copy`, compiled: through a relation the snapshot still has; one it lost copies nothing. */
function copyOf(tableId: string, column: EffectiveColumn, relations: readonly Relation[] | undefined): ColumnCopy | null {
  if (column.copy === undefined) return null;
  const relation = relations?.find(
    (r) => r.through === null && r.from.tableId === tableId && r.from.columns.length === 1 && r.from.columns[0] === column.copy?.via,
  );
  if (relation === undefined) return null;
  return {
    column: column.name,
    via: column.copy.via,
    toTable: relation.to.tableId,
    toColumn: relation.to.columns[0] as string,
    from: column.copy.from,
    mode: column.copy.mode ?? 'default',
    ...(column.copy.follow === true ? { follow: true as const } : {}),
    ...(column.copy.clearsWithLink === true ? { clearsWithLink: true as const } : {}),
  };
}

/**
 * A table's bands (`column.band`), compiled: each through a relation the
 * snapshot still has to its band table (one it lost picks nothing), with the
 * copies that read through it, and when it is picked — with the copies, after
 * the row's formulas, or in its settle when its number is a total of child
 * rows or a formula over one.
 */
export function bandsOf(table: Pick<EffectiveTable, 'id' | 'columns'>, model: { relations?: readonly Relation[] } | undefined): ColumnBand[] {
  const ruled = table.columns.filter((column) => column.band !== undefined);
  if (ruled.length === 0 || model?.relations === undefined) return [];
  const formulas = formulasOf(table);
  const totals = table.columns.filter((column) => column.rollup !== undefined).map((column) => column.name);
  const overTotals = new Set([...totals, ...totals.flatMap((total) => derivedFrom(formulas, total))]);
  const copies = table.columns.flatMap((column) => copyOf(table.id, column, model.relations) ?? []);
  orderCopies(copies);
  const out: ColumnBand[] = [];
  for (const column of ruled) {
    const rule = column.band!;
    const relation = model.relations.find(
      (r) => r.through === null && r.from.tableId === table.id && r.from.columns.length === 1 && r.from.columns[0] === column.name && r.to.columns.length === 1,
    );
    if (relation === undefined || relation.to.tableId !== rule.table) continue;
    out.push({
      column: column.name,
      table: rule.table,
      key: relation.to.columns[0] as string,
      min: rule.min,
      ...(rule.max === undefined ? {} : { max: rule.max }),
      value: rule.value,
      scope: rule.scope ?? [],
      over: rule.over ?? 'refuse',
      when: overTotals.has(rule.value) ? 'settle' : formulas.some((formula) => formula.column === rule.value) ? 'formula' : 'resolve',
      copies: copies.filter((copy) => copy.via === column.name),
    });
  }
  return out;
}

/**
 * Puts each copy after the copies that fill its link, in place (a ticket's
 * show copied from its type, then the show's doors through it). Otherwise
 * the manifest's order. Two copies each read through the other's column (a
 * loop the validator refuses) keep the order they reached first.
 */
function orderCopies(copies: ColumnCopy[], bands: readonly Pick<ColumnBand, 'column' | 'value' | 'scope'>[] = []): void {
  /** The columns a copy's link is filled from: the link itself, or — for a band's link — the number and the scope it reads. */
  const fedBy = (via: string): string[] => {
    const band = bands.find((one) => one.column === via);
    return band === undefined ? [via] : [via, band.value, ...band.scope.map((pair) => pair.equals)];
  };
  if (!copies.some((copy) => copies.some((other) => fedBy(copy.via).includes(other.column)))) return;
  const ordered: ColumnCopy[] = [];
  const placed = new Set<ColumnCopy>();
  const place = (copy: ColumnCopy, seen: Set<ColumnCopy>) => {
    if (placed.has(copy) || seen.has(copy)) return;
    seen.add(copy);
    const feeds = fedBy(copy.via);
    for (const filler of copies) if (feeds.includes(filler.column)) place(filler, seen);
    placed.add(copy);
    ordered.push(copy);
  };
  for (const copy of copies) place(copy, new Set());
  copies.splice(0, copies.length, ...ordered);
}

// --- prices by the night, and copies that follow ------------------------------

/** `column.perNight`, resolved against the snapshot: where the night's rate and its adjustments are read. */
export interface ColumnPerNight {
  column: string;
  /** Date columns of the row: the first night, and the day after the last. */
  from: string;
  to: string;
  /** The row's foreign key, the table and key it points at, and the rate column there. */
  rate: { via: string; table: string; key: string; column: string };
  adjust?: {
    table: string;
    key: string;
    add: string;
    name: string;
    /** A foreign key of the adjustments to the rate's table; empty = every rate. */
    via?: string;
    weekdays?: string;
    from?: string;
    to?: string;
    where?: { column: string; eq: string | number | boolean };
  };
  scale: Scale;
  limit?: ColumnFormula['limit'];
  /** A part of another row's price by the night: the link to it, and that row's own rule (`perNight.of`). */
  of?: { via: string; table: string; key: string; parent: ColumnPerNight };
}

/** A copy in another table's rows that follows a column of this table (`copy.follow`). */
export interface FollowOut {
  /** The child table's id, and its key. */
  child: string;
  childKey: string[];
  /** The child's foreign key to this table, and this table's column it matches. */
  via: string;
  key: string;
  /** The child's column, and this table's column it copies. */
  column: string;
  from: string;
}

const PRICE_ISSUES = Symbol('adminium.price-issues');

/** What pricing a row by the night refused (a stay too long to price), carried with its values to CHECK. */
export function attachPriceIssues<T extends Row>(values: T, issues: FieldIssues): T {
  (values as Record<symbol, unknown>)[PRICE_ISSUES] = issues;
  return values;
}

/** {@link attachPriceIssues}'s refusal, or undefined. */
export function priceIssuesOf(values: Row): FieldIssues | undefined {
  return (values as Record<symbol, unknown>)[PRICE_ISSUES] as FieldIssues | undefined;
}

/** A one-column foreign key of `tableId` through the model's relations: the table and key it points at. */
function linkOf(view: SnapshotView | undefined, tableId: string, column: string): { table: string; key: string } | undefined {
  return linkIn(view?.model, tableId, column);
}

function linkIn(model: { relations?: readonly Relation[] } | undefined, tableId: string, column: string): { table: string; key: string } | undefined {
  const relation = model?.relations?.find(
    (r) => r.through === null && r.from.tableId === tableId && r.from.columns.length === 1 && r.from.columns[0] === column,
  );
  return relation === undefined ? undefined : { table: relation.to.tableId, key: relation.to.columns[0] as string };
}

/** This table's price by the night, resolved; undefined when it has none, or the snapshot lost a link it reads. */
function perNightOf(target: { view: SnapshotView; table: ResolvedTable }): ColumnPerNight | undefined {
  const column = (target.table.table?.columns ?? []).find((c) => c.perNight !== undefined);
  const rule = column?.perNight;
  if (column === undefined || rule === undefined) return undefined;
  const rate = linkOf(target.view, target.table.id, rule.rate.via);
  if (rate === undefined) return undefined;
  const limit = limitOf(column);
  const out: ColumnPerNight = {
    column: column.name,
    from: rule.from,
    to: rule.to,
    rate: { via: rule.rate.via, table: rate.table, key: rate.key, column: rule.rate.column },
    scale: column.scale ?? column.numericScale ?? 2,
    ...(limit === undefined ? {} : { limit }),
  };
  // A part of another row's price: that row's own rule, read through the link (never a part of a part).
  if (rule.of !== undefined) {
    const link = linkOf(target.view, target.table.id, rule.of.via);
    const whole = link === undefined ? null : target.view.linkTable(link.table);
    const parent = whole === null || whole.table?.columns.find((c) => c.name === rule.of!.column)?.perNight?.of !== undefined ? undefined : perNightOf({ view: target.view, table: whole });
    if (link !== undefined && parent !== undefined && parent.column === rule.of.column) out.of = { via: rule.of.via, table: link.table, key: link.key, parent };
  }
  const adjust = rule.adjust;
  if (adjust !== undefined) {
    const table = target.view?.model?.tables.find((t) => t.id === adjust.table);
    const key = table?.primaryKey?.[0];
    if (table === undefined || key === undefined) return undefined;
    out.adjust = {
      table: adjust.table,
      key,
      add: adjust.add,
      name: adjust.name,
      ...(adjust.match.via === undefined ? {} : { via: adjust.match.via }),
      ...(adjust.match.weekdays === undefined ? {} : { weekdays: adjust.match.weekdays }),
      ...(adjust.match.from === undefined ? {} : { from: adjust.match.from }),
      ...(adjust.match.to === undefined ? {} : { to: adjust.match.to }),
      ...(adjust.where === undefined ? {} : { where: adjust.where }),
    };
  }
  return out;
}

/** The columns of this table a price by the night reads as days of the week (a rate rule's `weekdays`). */
function weekdayColumns(target: { view: SnapshotView; table: ResolvedTable }): string[] {
  const out = new Set<string>();
  for (const table of target.view?.model?.tables ?? []) {
    for (const column of table.columns ?? []) {
      const adjust = column.perNight?.adjust;
      if (adjust?.table === target.table.id && adjust.match.weekdays !== undefined) out.add(adjust.match.weekdays);
    }
  }
  return [...out];
}

/**
 * The columns of this table a moment reads as a time of day (`time: {column}`)
 * — in any table's states (a move's window, a new row's, a late rule, a timed
 * move) or stamps, on its own row or through a link to this one.
 */
function bookingHoursColumns(target: { view: SnapshotView; table: ResolvedTable }): string[] {
  const out = new Set<string>();
  for (const table of target.view?.model?.tables ?? []) {
    const hours = table.booking?.hours;
    for (const spec of [hours?.practice, hours?.own]) {
      if (spec?.table !== target.table.id) continue;
      for (const column of [spec.opens, spec.closes, spec.breakStart, spec.breakEnd]) if (column !== undefined) out.add(column);
    }
  }
  return [...out];
}

function clockColumns(target: { view: SnapshotView; table: ResolvedTable }): string[] {
  const out = new Set<string>();
  const model = target.view?.model;
  for (const table of model?.tables ?? []) {
    const id = (table as { id?: string }).id ?? '';
    const linkTo = (via: string) => model?.relations.find((r) => r.through === null && r.from.tableId === id && r.from.columns.length === 1 && r.from.columns[0] === via)?.to.tableId;
    const moments: (Moment | undefined)[] = [];
    const states = table.states;
    for (const list of Object.values(states?.moves ?? {})) {
      for (const move of list) if (typeof move === 'object') moments.push(move.requires?.time?.after, move.requires?.time?.before);
    }
    moments.push(states?.create?.requires.time?.after, states?.create?.requires.time?.before);
    for (const late of states?.late ?? []) moments.push(late.moment);
    for (const timed of states?.timed ?? []) moments.push(timed.at);
    for (const column of table.columns ?? []) {
      const set = column.stamp?.set;
      if (typeof set !== 'object' || set === null) continue;
      if ('moment' in set) moments.push(set.moment);
      if ('deadline' in set) moments.push(set.deadline.notAfter);
      if ('addMinutes' in set) moments.push(set.addMinutes.notAfter);
    }
    for (const moment of moments) {
      for (const one of moment === undefined ? [] : [moment, ...(moment.or ?? [])]) {
        const time = one.time;
        if (typeof time !== 'object' || time === null || 'table' in time || 'edge' in time) continue;
        const on = one.via === undefined ? id : linkTo(one.via);
        if (on === target.table.id) out.add(time.column);
      }
    }
  }
  return [...out];
}

/** The copies in other tables that follow a column of this table's rows. */
function followsOf(target: { view: SnapshotView; table: ResolvedTable }): FollowOut[] {
  return followsInto(target.view?.model, target.table.id);
}

function followsInto(model: { tables?: readonly EffectiveTable[]; relations?: readonly Relation[] } | undefined, parent: string): FollowOut[] {
  const out: FollowOut[] = [];
  for (const table of model?.tables ?? []) {
    for (const column of table.columns ?? []) {
      const copy = column.copy;
      if (copy?.follow !== true) continue;
      const link = linkIn(model, table.id, copy.via);
      if (link === undefined || link.table !== parent) continue;
      out.push({ child: table.id, childKey: [...(table.primaryKey ?? [])], via: copy.via, key: link.key, column: column.name, from: copy.from });
    }
  }
  return out;
}

/** The columns whose change can move a followed column: each followed column, and what works it out (its formula's and its price's inputs). */
function followReadsOf(formulas: readonly ColumnFormula[], perNight: ColumnPerNight | undefined, follows: readonly FollowOut[]): string[] {
  const out = new Set<string>();
  const visit = (column: string): void => {
    if (out.has(column)) return;
    out.add(column);
    const formula = formulas.find((f) => f.column === column);
    for (const read of formula?.reads ?? []) visit(read);
    if (perNight?.column === column) for (const read of [perNight.from, perNight.to, perNight.rate.via]) visit(read);
  };
  for (const follow of follows) visit(follow.from);
  return [...out];
}

/**
 * The rules with every `requiredWhen` left out — what the outbox's own writes
 * to its own table are judged by. A rule that watches a column the outbox
 * writes (a note required once a message is `sent`) is refused where it is
 * made, by the manifest and by Studio; one kept from before, or written
 * around both, must not refuse the write that marks a message sent and leave
 * it stuck.
 */
export function withoutRequiredWhen(rules: TableRules | null): TableRules | null {
  if (rules === null || !rules.checks.some((check) => check.requiredWhen !== undefined)) return rules;
  return {
    ...rules,
    checks: rules.checks.map((check) => {
      if (check.requiredWhen === undefined) return check;
      const { requiredWhen: _when, requiredWhenDefault: _default, requiredWhenFolds: _folds, ...rest } = check;
      return rest;
    }),
  };
}

/** The columns a formula is worked out from, through the formulas it reads. */
function inputsOf(formulas: readonly ColumnFormula[], formula: ColumnFormula, seen = new Set<string>()): string[] {
  const out: string[] = [];
  for (const read of formula.reads) {
    const through = formulas.find((other) => other.column === read);
    if (through === undefined) {
      if (!out.includes(read)) out.push(read);
    } else if (!seen.has(read)) {
      seen.add(read);
      for (const column of inputsOf(formulas, through, seen)) if (!out.includes(column)) out.push(column);
    }
  }
  return out;
}

/**
 * What an UPDATE judged by a `requiredWhen` must still find in the row when it
 * runs: another writer may change the row between the read and the
 * statement. One writer moves an event to away, having read a person on it;
 * another empties the person, having read the event in the office. Each
 * passes on what it read, and together they leave an away event naming
 * nobody. So a write that moves the other column to a listed value over a
 * person it did not send asks that the person still be there (`filled`), and
 * one that empties the column over another column it did not send asks that
 * the other still hold none of the values (`unlisted`) — in the statement's
 * own WHERE, where the database compares them as it holds them. A row the
 * statement then misses is refused as the check would have refused it.
 */
export type RequiredGuard =
  | { column: string; kind: 'filled'; text: boolean }
  | { column: string; kind: 'unlisted'; other: string; values: readonly (string | number | boolean)[] };

const REQUIRED_GUARDS = Symbol('adminium.requiredGuards');

type Guarded = Row & { [REQUIRED_GUARDS]?: RequiredGuard[] };

/**
 * The guards an update's values need (see {@link RequiredGuard}); none on a
 * create or a delete. A column the write sends is written by it, so only one
 * it leaves out can be changed under it.
 */
export function requiredGuards(rules: TableRules | null, action: WriteAction, values: Row, stored: Row | null): RequiredGuard[] {
  if (rules === null || action !== 'update') return [];
  const unasked = neverAskedFor(rules);
  const out: RequiredGuard[] = [];
  for (const check of rules.checks) {
    const when = check.requiredWhen;
    if (when === undefined || unasked.has(check.column)) continue;
    const own = Object.prototype.hasOwnProperty.call(values, check.column);
    const other = Object.prototype.hasOwnProperty.call(values, when.column);
    if (!own && changes(values, stored, when.column) && requiredBy(check, values[when.column])) {
      out.push({ column: check.column, kind: 'filled', text: FOLDED_TEXT.has(check.logicalType) });
    } else if (!other && changes(values, stored, check.column) && blank(values[check.column])) {
      out.push({ column: check.column, kind: 'unlisted', other: when.column, values: when.in });
    }
  }
  return out;
}

/** The values with their guards attached (a copy; the symbol survives every spread on the way to the statement). */
export function attachRequiredGuards<T extends Row>(row: T, guards: readonly RequiredGuard[]): T {
  if (guards.length === 0) return row;
  const out = { ...row } as T & Guarded;
  out[REQUIRED_GUARDS] = [...guards];
  return out;
}

export function requiredGuardsOf(row: Row): RequiredGuard[] | undefined {
  return (row as Guarded)[REQUIRED_GUARDS];
}
