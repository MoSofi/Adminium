// SPDX-License-Identifier: MIT
/**
 * The column rules and option lists an app's manifest asks for, written as
 * the operator's own would be — and taken back only while they are still
 * the app's.
 *
 * A rule becomes one override row, created one at a time (never the
 * replace-all save), with origin `app`. The operator always wins: a rule is
 * skipped when they already keep one for the same column, and each rule the
 * app writes is recorded on its table's record with a hash of its value. An
 * update or an uninstall touches a rule only while that hash still matches;
 * a rule the operator changed, switched off or deleted is theirs from then on
 * — and stays theirs: the record keeps it as `released`, so no later version
 * writes it back (a switched-off rule has no active row to say so, and a
 * deleted one no row at all).
 *
 * A table built on an add-on's shape carries the shape's rules the same way,
 * each recorded with the add-on it comes from (`shape`), so the column
 * inspector can say "Set by …" and ask before one is switched off.
 *
 * The rules written are the four an operator can set in the column inspector
 * — the allowed values, the labels of a database enum, required and
 * validation — and the ones Adminium decides for every write: a copied price,
 * a running number, a code, a stamp, a value worked out by a formula, a
 * prefixed number, a fill from a setting. A total over child rows joins them
 * with the write path's rollup, and a document's states with the table's
 * booking and capacity guards.
 *
 * EVERY TABLE A RULE NAMES IS STORED BY ITS REAL ID. A rule names tables at
 * any depth — a rollup's child, the settings row a number starts from, the
 * child tables a state locks, the rows a fingerprint covers — and an app with
 * prefixed tables writes them all by their short names. One mapper
 * (`realRuleValue`) rewrites each of them, so no rule ever queries a table by
 * a name that does not exist, and the live-model checks below refuse one it
 * cannot find. The app's names for its tables and columns — in every
 * language it speaks — and the column that names a row where another links to
 * it are written the same way: the operator's rename wins, and an unchanged
 * one goes with the app.
 *
 * A RULE NEVER SHOWS A SECRET OF A TABLE THE APP DID NOT MAKE. A `secret:
 * false` (or any rule that would take a column out of the secrets, or take
 * a personal column's mask off) is written only on a table this app's
 * install created; on a table it reuses — a `users` table with its
 * `api_token`, another app's table — it is skipped, with a sentence, and
 * only an operator can show the column, in Studio, as Super Admin. Judged
 * the way the Studio guards judge a save: what the whole table keeps from
 * its readers before the rule and after it. A table the app created gets
 * one more: the code its shared link opens a row with (`claim: { by:
 * 'token' }`) is shown to the staff who read the table — the desk copies the
 * link it hands over — unless the manifest says otherwise.
 *
 * An app's option list is installed once as `<appKey>-<name>`: the operator
 * may edit it like any other, so a later version never overwrites it, and a
 * list of that key made by anyone else is left alone.
 */
import { createHash } from 'node:crypto';

import { parseDatabaseModel, parseEnumCheck, type ColumnModel, type DatabaseModel } from '@adminium/engine';
import { answersPartOf, CHAT_COLUMNS, CHAT_PARTS, CHAT_SETTINGS_COLUMNS, chatOf, formsOf, membershipEngineColumns, proofPersons, quizDoorColumns, shareCodeColumns, type AppManifest, type BookingRule, type ColumnRules, type Manifest, type RequiredColumn, type Special, type States } from '@adminium/manifest';
import {
  MetaValidationError,
  appTablesRepo,
  optionListsRepo,
  overridesRepo,
  realTableOf,
  snapshotsRepo,
  validateOverrideInput,
  type AppTableRecord,
  type AppTableRule,
  type MetaDb,
  type SchemaOverride,
} from '@adminium/meta';

import { isMintedKey } from '../add-ons/install-ddl.js';
import { installedShapes } from '../documents/app-profiles.js';
import { ownsBlocks } from './owns-blocks.js';
import { asDeclared } from './never-empty.js';
import { canonicalJson } from './sample-ledger.js';
import { deskValue, fromTemplateValue, leaveValue, mapTableRefs } from './real-refs.js';
import { fromTemplateRuleIssue } from '../crud/from-template.js';
import { expiryNoticeRuleIssue } from '../privacy/records-expiring.js';
import { adjustRuleIssue, answersRuleIssue, belongsRuleIssue, checkRuleIssue, bookingRuleIssue, deskRuleIssue, leaveRuleIssue, membershipRuleIssue, occupiesRuleIssue, timetableRuleIssue, quizRuleIssue, formsPartRuleIssue, capacityRuleIssue, columnRuleIssue, keptColumnIssue, postingsRuleIssue, statesRuleIssue, bookRuleIssue } from '../connections/column-rules-validation.js';
import { applyOverrides, columnsShown } from '../connections/effective-schema.js';
import { ValidationFailedError } from '../errors.js';
import { shareCodesOn, type ShareCodes } from '../public-api/share-codes.js';
import { roleSlugFor } from './manifest-roles.js';
import { tableIdOrNull, tableOfReal } from '../installs/table-id.js';

export type RuleOp =
  | 'column.options'
  | 'column.enumLabels'
  | 'column.required'
  | 'column.requiredWhen'
  | 'column.validation'
  | 'column.copy'
  | 'column.sequence'
  | 'column.code'
  | 'column.rollup'
  | 'column.venueLocal'
  | 'column.yesNo'
  | 'column.stamp'
  | 'column.default'
  | 'column.format'
  | 'column.formula'
  | 'column.scale'
  | 'column.normalize'
  | 'column.retryKey'
  | 'column.legalVersion'
  | 'column.bounds'
  | 'column.perNight'
  | 'column.pii'
  | 'column.secret'
  | 'column.label'
  | 'column.semanticType'
  | 'column.lookup'
  | 'column.band'
  | 'column.linkBy'
  | 'column.announce'
  | 'column.tableRef'
  | 'column.addOnLink'
  | 'column.codeLast4'
  | 'column.secondFactor'
  | 'column.ledgerOnly'
  | 'column.plainText'
  | 'column.customerKey'
  | 'column.staff'
  | 'column.mentions'
  | 'column.place'
  | 'column.area'
  | 'column.linkable'
  | 'column.file'
  | 'column.changes'
  | 'column.history'
  | 'table.belongs'
  | 'table.private'
  | 'table.access'
  | 'table.history'
  | 'table.readLog'
  | 'table.special'
  | 'table.fromTemplate'
  | 'table.expiryNotice'
  | 'table.capacity'
  | 'table.booking'
  | 'table.occupies'
  | 'table.book'
  | 'table.timetable'
  | 'table.leave'
  | 'table.desk'
  | 'table.membership'
  | 'table.quiz'
  | 'table.answers'
  | 'table.formsPart'
  | 'table.states'
  | 'table.postings'
  | 'table.adjust'
  | 'table.check'
  | 'table.label'
  | 'table.keyField'
  | 'table.removal'
  | 'column.hidden'
  | 'table.exclude'
  | 'table.switchedOff'
  | 'relation.add'
  | 'relation.remove'
  | 'relation.label';

/** Ops that name things rather than rule a write: no column-rule check applies. */
const NAMING_OPS: ReadonlySet<RuleOp> = new Set([
  'column.label',
  'column.yesNo',
  'column.semanticType',
  'column.hidden',
  'table.label',
  'table.keyField',
  'table.exclude',
  'table.switchedOff',
  'relation.add',
  'relation.remove',
  'relation.label',
]);
/** Ops that belong to the table, not one of its columns. */
const TABLE_OPS: ReadonlySet<RuleOp> = new Set([
  'table.capacity',
  'table.booking',
  'table.occupies',
  'table.book',
  'table.timetable',
  'table.leave',
  'table.desk',
  'table.membership',
  'table.quiz',
  'table.answers',
  'table.formsPart',
  'table.states',
  'table.postings',
  'table.adjust',
  'table.check',
  'table.belongs',
  'table.private',
  'table.access',
  'table.history',
  'table.readLog',
  'table.special',
  'table.fromTemplate',
  'table.expiryNotice',
  'table.label',
  'table.keyField',
  'table.removal',
  'table.exclude',
  'table.switchedOff',
  'relation.add',
  'relation.remove',
  'relation.label',
]);
/**
 * Ops stored on the table (no column) that are kept one per link column: the
 * column is in the value (`fromColumn`), and a rule's target reads it there.
 */
const RELATION_OPS: ReadonlySet<string> = new Set(['relation.add', 'relation.remove', 'relation.label']);

export interface DesiredRule {
  /** Written only on a table this app created, and silently left out elsewhere (Adminium asks it, not the manifest). */
  ownTableOnly?: true;
  /** The add-on whose shape owns the rule (the table is built on it). */
  shape?: string;
  /** Table refs the rule names that this install does not have: it is skipped, by name. */
  missing?: string[];
  ref: string;
  /** The real table's id in the snapshot (`public.pos_menu_items`). */
  table: string;
  column: string;
  op: RuleOp;
  value: Record<string, unknown>;
}

export interface RuleSkip {
  table: string;
  column: string;
  op: string;
  reason: string;
}

export interface RulesResult {
  written: number;
  /** Rules the operator already keeps, or the database cannot. */
  skipped: RuleSkip[];
  /** The app's own rules a new version no longer asks for. */
  removed: number;
  /** Option lists installed now. */
  lists: string[];
}

/** One label out of a manifest's `text | {bcp47: text}`: the store keeps one. */
export function oneLabel(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null) {
    const labels = value as Record<string, string>;
    return labels['en-US'] ?? labels['en'] ?? Object.values(labels)[0];
  }
  return undefined;
}

/**
 * A manifest's `text | {bcp47: text}` as the store keeps a label: the string
 * as it is, or the map keyed the way Adminium's locales are (`en-US` →
 * `en_US`), so each reader gets their own language.
 */
export function storedLabel(value: string | Record<string, string>): string | Record<string, string> {
  if (typeof value === 'string') return value;
  return Object.fromEntries(Object.entries(value).map(([tag, text]) => [tag.replace('-', '_'), text]));
}

export function listKeyFor(appKey: string, name: string): string {
  return name.startsWith('builtin:') ? name : `${appKey}-${name}`;
}

/**
 * A stamp as it is stored. A working week or a cut-off that names one of the
 * app's own settings by key is kept as that setting of the app
 * (`{addOn: <app key>, setting}`), read where an add-on's setting is.
 */
function stampValue(appKey: string, stamp: NonNullable<ColumnRules['stamp']>): Record<string, unknown> {
  const set = stamp.set;
  if (typeof set !== 'object' || !('addWorkingDays' in set)) return { ...stamp };
  const w = set.addWorkingDays;
  const setting = (key: string) => ({ addOn: appKey, setting: key });
  return {
    ...stamp,
    set: {
      addWorkingDays: {
        ...w,
        weekdays: typeof w.weekdays === 'string' ? setting(w.weekdays) : [...w.weekdays],
        ...(w.cutoff === undefined ? {} : { cutoff: /^\d/.test(w.cutoff) ? w.cutoff : setting(w.cutoff) }),
        ...(w.closures === undefined ? {} : { closures: { ...w.closures } }),
      },
    },
  };
}

/** The override rows one column's manifest rules become. */
export function opsForRules(appKey: string, rules: ColumnRules): { op: RuleOp; value: Record<string, unknown> }[] {
  const out: { op: RuleOp; value: Record<string, unknown> }[] = [];
  if (rules.options !== undefined) {
    out.push({
      op: 'column.options',
      value:
        'list' in rules.options
          ? { list: listKeyFor(appKey, rules.options.list) }
          : {
              // Each value's word kept in every language the app gives, as a
              // choice column's value labels are: "Bar" to a German reader.
              values: rules.options.values.map((item) => ({
                value: item.value,
                ...(item.label === undefined ? {} : { label: storedLabel(item.label) }),
                ...(item.tone === undefined ? {} : { tone: item.tone }),
              })),
            },
    });
  }
  if (rules.enumLabels !== undefined) {
    // Kept in every language the app gives, as a column's name is, so a
    // status reads "Wartend" to a German reader and "Waiting" to an English one.
    const labels: Record<string, string | Record<string, string>> = {};
    for (const [value, label] of Object.entries(rules.enumLabels.labels)) labels[value] = storedLabel(label);
    out.push({
      op: 'column.enumLabels',
      value: { labels, ...(rules.enumLabels.tones === undefined ? {} : { tones: rules.enumLabels.tones }) },
    });
  }
  if (rules.required === true) out.push({ op: 'column.required', value: { required: true } });
  if (rules.requiredWhen !== undefined) out.push({ op: 'column.requiredWhen', value: { column: rules.requiredWhen.column, in: [...rules.requiredWhen.in] } });
  if (rules.validation !== undefined) out.push({ op: 'column.validation', value: { ...rules.validation } });
  if (rules.copy !== undefined) out.push({ op: 'column.copy', value: { ...rules.copy } });
  if (rules.sequence !== undefined) out.push({ op: 'column.sequence', value: { ...rules.sequence } });
  if (rules.code !== undefined) out.push({ op: 'column.code', value: { ...rules.code } });
  // `from` names the child by its short ref; the installer swaps in its real id.
  if (rules.rollup !== undefined) out.push({ op: 'column.rollup', value: { ...rules.rollup } });
  if (rules.venueLocal === true) out.push({ op: 'column.venueLocal', value: { venueLocal: true } });
  if (rules.stamp !== undefined) out.push({ op: 'column.stamp', value: stampValue(appKey, rules.stamp) });
  if (rules.default !== undefined) out.push({ op: 'column.default', value: { kind: 'from', from: rules.default.from } });
  if (rules.format !== undefined) out.push({ op: 'column.format', value: { ...rules.format } });
  if (rules.formula !== undefined) out.push({ op: 'column.formula', value: { formula: rules.formula } });
  // `adjust.table` names a table by its short ref; the installer swaps in its real id (a `table` at any depth).
  if (rules.perNight !== undefined) out.push({ op: 'column.perNight', value: { ...rules.perNight } });
  if (rules.normalize !== undefined) out.push({ op: 'column.normalize', value: { normalize: rules.normalize } });
  if (rules.retryKey === true) out.push({ op: 'column.retryKey', value: { retryKey: true } });
  if (rules.legalVersion !== undefined) out.push({ op: 'column.legalVersion', value: { legalVersion: rules.legalVersion === true ? true : { ...rules.legalVersion } } });
  if (rules.notAfter !== undefined || rules.notBefore !== undefined) {
    out.push({
      op: 'column.bounds',
      value: { ...(rules.notAfter === undefined ? {} : { notAfter: rules.notAfter }), ...(rules.notBefore === undefined ? {} : { notBefore: rules.notBefore === 'now' ? 'now' : { ...rules.notBefore } }) },
    });
  }
  if (rules.personal !== undefined) out.push({ op: 'column.pii', value: { masked: rules.personal } });
  if (rules.secret !== undefined) out.push({ op: 'column.secret', value: { secret: rules.secret } });
  // The codes table is named under `table`, so the installer swaps in its real id.
  if (rules.lookup !== undefined) out.push({ op: 'column.lookup', value: { ...rules.lookup } });
  // The band table is named under `table` too; its scope pairs name columns, which keep their names.
  if (rules.band !== undefined) out.push({ op: 'column.band', value: { ...rules.band, ...(rules.band.scope === undefined ? {} : { scope: rules.band.scope.map((pair) => ({ ...pair })) }) } });
  // The matched table is named under `table` too; the pairs name columns, which keep their names.
  if (rules.linkBy !== undefined) out.push({ op: 'column.linkBy', value: { table: rules.linkBy.table, on: rules.linkBy.on.map((pair) => ({ ...pair })) } });
  // A link into an add-on's table keeps the add-on's key and the table's short name: found when the rule is read.
  if (rules.addOnLink !== undefined) out.push({ op: 'column.addOnLink', value: { ...rules.addOnLink } });
  if (rules.tableRef === true) out.push({ op: 'column.tableRef', value: { tableRef: true } });
  if (rules.announce === true) out.push({ op: 'column.announce', value: { announce: true } });
  if (rules.ledgerOnly === true) out.push({ op: 'column.ledgerOnly', value: { ledgerOnly: true } });
  if (rules.codeLast4 !== undefined) out.push({ op: 'column.codeLast4', value: { ...rules.codeLast4 } });
  if (rules.secondFactor !== undefined) out.push({ op: 'column.secondFactor', value: { ...rules.secondFactor } });
  if (rules.plainText !== undefined) out.push({ op: 'column.plainText', value: { plainText: rules.plainText === true ? true : { ...rules.plainText } } });
  if (rules.customerKey !== undefined) out.push({ op: 'column.customerKey', value: { ...rules.customerKey } });
  if (rules.staff === true) out.push({ op: 'column.staff', value: { staff: true } });
  if (rules.mentions !== undefined) out.push({ op: 'column.mentions', value: { mentions: rules.mentions === true ? true : { about: rules.mentions.about } } });
  if (rules.place === true) out.push({ op: 'column.place', value: { place: true } });
  if (rules.area === true) out.push({ op: 'column.area', value: { area: true } });
  // The conditions, and the pairs of columns, name columns that keep their names: nothing to make real.
  if (rules.linkable !== undefined) {
    const { where, same } = rules.linkable;
    out.push({ op: 'column.linkable', value: { ...(where === undefined ? {} : { where: where.map((condition) => ({ ...condition })) }), ...(same === undefined ? {} : { same: same.map((pair) => ({ ...pair })) }) } });
  }
  // A list of files is told by how many it holds: on SQLite a json column is TEXT, so the column's type cannot say it.
  // When, and by whom, the column may change: the columns its guards name keep their names, so nothing is made real.
  if (rules.changes !== undefined) out.push({ op: 'column.changes', value: { guards: rules.changes.map((guard) => structuredClone(guard)) } });
  if (rules.file !== undefined) {
    const upload = rules.file.upload;
    out.push({
      op: 'column.file',
      value: {
        accept: [...rules.file.accept],
        maxBytes: rules.file.maxBytes,
        ...(rules.file.maxCount === undefined ? {} : { maxCount: rules.file.maxCount }),
        // What a guest may upload into it through a public entry.
        ...(upload === undefined ? {} : { upload: { kinds: [...upload.kinds], maxBytes: upload.maxBytes, ...(upload.maxCount === undefined ? {} : { maxCount: upload.maxCount }) } }),
      },
    });
  }
  if (rules.history === 'audit') out.push({ op: 'column.history', value: { history: 'audit' } });
  return out;
}

/**
 * The rules a manifest's table carries as a whole, each as the op it is
 * stored under, before its table names are made real: its limits, its
 * booking rule, its states and its postings. The one list the install writes
 * from, so a rule a table may declare is either here or never stored.
 */
/** A `special` word as it is stored: the row a proof is for by its table (made real with the rest), who gives it as a list. */
function specialValue(special: Special, columns: readonly { ref: string; references?: string | undefined }[]): Record<string, unknown> {
  const { subject, proof } = special;
  if (proof === undefined) return { subject };
  const target = columns.find((column) => column.ref === proof.for)?.references ?? '';
  return { subject, proof: { ...proof, table: target, person: [...proofPersons(proof)] } };
}

export function tableOpsFor(table: {
  capacity?: unknown;
  booking?: unknown;
  occupies?: unknown;
  book?: unknown;
  timetable?: unknown;
  leave?: object | undefined;
  desk?: object | undefined;
  states?: unknown;
  postings?: readonly object[] | undefined;
  adjust?: unknown;
  check?: unknown;
  belongs?: readonly object[] | undefined;
  private?: true | undefined;
  access?: 'named' | undefined;
  history?: 'named' | undefined;
  readLog?: { subject: string } | undefined;
  special?: Special | undefined;
  columns?: readonly { ref: string; references?: string | undefined }[] | undefined;
  fromTemplate?: object | undefined;
  expiryNotice?: { column: string; days: number } | undefined;
  removal?: object | undefined;
}): { op: 'table.capacity' | 'table.booking' | 'table.occupies' | 'table.book' | 'table.timetable' | 'table.leave' | 'table.desk' | 'table.states' | 'table.postings' | 'table.adjust' | 'table.check' | 'table.belongs' | 'table.private' | 'table.access' | 'table.history' | 'table.readLog' | 'table.special' | 'table.fromTemplate' | 'table.expiryNotice' | 'table.removal'; value: Record<string, unknown> }[] {
  const out: ReturnType<typeof tableOpsFor> = [];
  for (const [op, value] of [
    ['table.capacity', table.capacity],
    ['table.booking', table.booking],
    ['table.occupies', table.occupies],
    ['table.book', table.book],
    // Every table a timetable names sits under a key called `table`: made real with the rest.
    ['table.timetable', table.timetable],
    ['table.leave', table.leave],
    ['table.desk', table.desk],
    ['table.states', table.states],
    // The table's postings are one rule: `{postings}`, each kept as the manifest spells it.
    ['table.postings', table.postings === undefined ? undefined : { postings: table.postings.map((posting) => ({ ...posting })) }],
    ['table.adjust', table.adjust],
    // A line's design rule: its paid features' child table is named under `table`, so the installer swaps in its real id.
    ['table.check', table.check],
    // Whose a row is: the ways are one rule, `{ways}`; a listing's table is named by its short ref and made real with the rest.
    ['table.belongs', table.belongs === undefined ? undefined : { ways: table.belongs.map((way) => structuredClone(way)) }],
    ['table.private', table.private === true ? { private: true } : undefined],
    // A special table is a read-logged one with a thicker wall: both marks of that are written with its own.
    ['table.access', table.access === 'named' || table.special !== undefined ? { access: 'named' } : undefined],
    ['table.history', table.history === 'named' ? { history: 'named' } : undefined],
    ['table.readLog', table.special !== undefined ? { subject: table.special.subject } : table.readLog === undefined ? undefined : { subject: table.readLog.subject }],
    ['table.special', table.special === undefined ? undefined : specialValue(table.special, table.columns ?? [])],
    // A row made from a template: its two tables are named under `tasks` and `children`, made real with the rest.
    // Several lists are stored as `{lists}`; one stays the object a released app has always written.
    ['table.fromTemplate', Array.isArray(table.fromTemplate) ? { lists: (table.fromTemplate as readonly object[]).map((list) => ({ ...list })) } : table.fromTemplate],
    // A count of the table told to its holders each morning: names a column of its own table only.
    ['table.expiryNotice', table.expiryNotice === undefined ? undefined : { column: table.expiryNotice.column, days: table.expiryNotice.days }],
    // What a removal takes and keeps: names no table, so nothing to make real.
    ['table.removal', table.removal],
  ] as const) {
    if (value === undefined) continue;
    // Several limits are stored as `{rules}`; one stays the object a released app has always written.
    out.push({ op, value: (Array.isArray(value) ? { rules: value } : { ...(value as object) }) as Record<string, unknown> });
  }
  return out;
}

/**
 * The membership door's rule for one of the app's tables: its role and the
 * columns only the engine writes, as the top-level `memberships` word maps
 * them. Null for a table the word does not name. Column names only, so
 * nothing in it needs making real.
 */
export function membershipRuleFor(manifest: Pick<AppManifest, 'memberships'>, ref: string): { role: 'members' | 'periods' | 'pauses' | 'requests'; columns: string[]; paymentMoves?: string[] } | null {
  for (const entry of manifest.memberships ?? []) {
    const engine = membershipEngineColumns(entry);
    if (entry.members === ref) return { role: 'members', columns: [...engine.members] };
    // A period is paid and refunded through its payable: the record and refund jobs move its state.
    if (entry.periods.table === ref) return { role: 'periods', columns: [...engine.periods], paymentMoves: [entry.periods.state.column] };
    // A pause is booked by its fee's payment, through its own payable.
    if (entry.pauses?.table === ref) return { role: 'pauses', columns: [...engine.pauses], ...(entry.pauses.fee === undefined ? {} : { paymentMoves: [entry.pauses.state.column] }) };
    if (entry.requests?.table === ref) return { role: 'requests', columns: [...engine.requests] };
  }
  return null;
}

/**
 * The quiz door's rule for one of the app's tables (plan 92, LA5): the
 * columns its `quiz` word names, which the quiz door alone writes, and the
 * states staff may move an attempt to. Null for a table with no quiz word.
 */
/** Which part of a forms add-on a table of its manifest is, for the rule that holds a quiz to an app's rows (LA18); null for any other. */
export function formsPartFor(manifest: Manifest, ref: string, realId: (ref: string) => string): { part: 'forms' } | { part: 'health' } | { part: 'answers'; forms: string; link: string } | null {
  if (manifest.kind !== 'add-on') return null;
  const block = formsOf(manifest);
  if (block === null) return null;
  if (ref === block.forms) return { part: 'forms' };
  if (ref === block.health) return { part: 'health' };
  if (ref === block.answers) {
    const forms = realId(block.forms);
    return forms === '' ? null : { part: 'answers', forms, link: 'form_id' };
  }
  return null;
}

export function quizRuleFor(manifest: Pick<AppManifest, 'requiredSchema'>, ref: string): { columns: string[]; state: string; staffMoves: string[] } | null {
  const word = (manifest.requiredSchema?.tables ?? []).find((table) => table.ref === ref)?.quiz;
  if (word === undefined) return null;
  return { columns: quizDoorColumns(word), state: word.state, staffMoves: [...(word.staffMoves ?? [])] };
}

/**
 * A booking rule as it is stored: every table it names — top-level or nested
 * (who does what, the order, both hours tables, the closures, each number read
 * from the settings row) — replaced by the real table's id, so a prefixed
 * install never queries a short name. The one mapper (`real-refs.ts`).
 */
export function bookingValue(booking: BookingRule, realId: (ref: string) => string): Record<string, unknown> {
  return mapTableRefs({ ...booking } as Record<string, unknown>, realId).value;
}

/** The properties that hold a table ref in one op's value, beside `table` and a `children` object. */
function refKeysOf(op: RuleOp): readonly string[] {
  return op === 'column.rollup' ? ['from'] : [];
}

/**
 * A rule's value with every table it names — at any depth — replaced by the
 * real table's id: a rollup's child, a `{table, column}` setting (an add-on's
 * setting names no table and is left as it is), the tables a fingerprint
 * reads, and every table a document's states tie to the state. The one
 * mapper (`real-refs.ts`), and the refs it could not find.
 */
export function realRuleRefs(
  op: RuleOp,
  value: Record<string, unknown>,
  realId: (ref: string) => string,
  /** The app's key: a move kept for some of its roles names their role slugs, as the people who hold them do. */
  appKey?: string,
): { value: Record<string, unknown>; missing: string[] } {
  // An enum's words are keyed by its values, and a value may be called anything ("children", "table"): none of them is a table.
  if (NAMING_OPS.has(op) || op === 'column.enumLabels') return { value, missing: [] };
  if (op === 'table.leave') return leaveValue(value, realId);
  if (op === 'table.desk') return deskValue(value, realId);
  if (op === 'table.fromTemplate') return fromTemplateValue(value, realId);
  // What a button sets is columns and their values, never a table: it is kept out of the mapping (a column may be called "table").
  const written = op === 'table.states' && Array.isArray(value['actions']) ? (value['actions'] as Record<string, unknown>[]).map((action) => action['set']) : [];
  const bare = written.length === 0 ? value : { ...value, actions: (value['actions'] as Record<string, unknown>[]).map(({ set: _set, ...rest }) => rest) };
  const mapped = mapTableRefs(bare, realId, { refKeys: refKeysOf(op) });
  if (op === 'table.belongs' && appKey !== undefined) {
    // A stand-in's roles are named by slug, as the people who hold them do.
    const ways = (mapped.value as { ways?: Record<string, unknown>[] }).ways ?? [];
    mapped.value = {
      ...mapped.value,
      ways: ways.map((way) => {
        const standIn = way['standIn'] as { roles: string[] } | undefined;
        return standIn === undefined ? way : { ...way, standIn: { ...standIn, roles: standIn.roles.map((role) => roleSlugFor(appKey, role)) } };
      }),
    };
  }
  if (op !== 'table.states') return mapped;
  // A button's words are kept as every label is: one string, or a map keyed by locale. Its child table was mapped above.
  const actions = (mapped.value as { actions?: Record<string, unknown>[] }).actions;
  if (actions !== undefined) {
    const words = (action: Record<string, unknown>, key: string) => (action[key] === undefined ? {} : { [key]: storedLabel(action[key] as string | Record<string, string>) });
    mapped.value = {
      ...mapped.value,
      actions: actions.map((action, a) => ({ ...action, ...words(action, 'label'), ...words(action, 'confirm'), ...(written[a] === undefined ? {} : { set: written[a] }) })),
    };
  }
  if (appKey === undefined) return mapped;
  const states = mapped.value as unknown as States;
  const moves = Object.fromEntries(
    Object.entries(states.moves).map(([from, list]) => [
      from,
      list.map((move) => (typeof move === 'string' || move.roles === undefined ? move : { ...move, roles: move.roles.map((role) => roleSlugFor(appKey, role)) })),
    ]),
  );
  return { ...mapped, value: { ...states, moves } as unknown as Record<string, unknown> };
}

/** {@link realRuleRefs}, the value alone. */
export function realRuleValue(op: RuleOp, value: Record<string, unknown>, realId: (ref: string) => string, appKey?: string): Record<string, unknown> {
  return realRuleRefs(op, value, realId, appKey).value;
}

/** A rule's value, hashed the same however the store's JSON column ordered its keys. */
export function ruleHash(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value)).digest('hex');
}

const targetOf = (op: string, table: string, column: string | null) => `${op}|${table}|${column ?? ''}`;
/** A stored row's target: a link's rule by the column in its value, every other by its own column. */
const rowTarget = (o: Pick<SchemaOverride, 'op' | 'tableName' | 'columnName' | 'value'>) =>
  targetOf(o.op, o.tableName, RELATION_OPS.has(o.op) ? String(o.value['fromColumn'] ?? '') : o.columnName);

/**
 * The override a recorded rule became, if it is still the app's: found by
 * id, or — after a Studio save, which rewrites every row under a new id but
 * keeps its origin — by the same target, origin `app` and the same value.
 */
function stillOurs(rule: AppTableRule, byId: Map<string, SchemaOverride>, active: readonly SchemaOverride[]): SchemaOverride | null {
  if (rule.released === true) return null;
  const row =
    byId.get(rule.overrideId) ??
    active.find(
      (o) =>
        o.origin === 'app' &&
        rowTarget(o) === targetOf(rule.op, rule.table, rule.column) &&
        ruleHash(o.value) === rule.valueHash,
    );
  if (row === undefined) return null;
  if (row.status !== 'active' || ruleHash(row.value) !== rule.valueHash) return null;
  return row;
}

async function latestModel(meta: MetaDb, connectionId: string): Promise<DatabaseModel | null> {
  const snapshot = await snapshotsRepo(meta).latest(connectionId);
  return snapshot === null ? null : parseDatabaseModel(snapshot.schema);
}

/**
 * The columns of one table kept from readers under `before` that are not
 * under `after`: a secret no longer one, or a personal column no longer
 * masked — what the Studio save's Super Admin guards judge, for one table.
 */
export function secretsLost(model: DatabaseModel, tableId: string, before: readonly SchemaOverride[], after: readonly SchemaOverride[]): string[] {
  const one = { ...model, tables: model.tables.filter((table) => table.id === tableId) };
  return columnsShown(one, before, after).map(([, column]) => column);
}

/**
 * The columns of `table` a rule would take out of the secrets: the table's
 * secrets under the active rules, and under them with this one written (in
 * place of the automatic row it replaces).
 */
export function secretsShownBy(
  model: DatabaseModel,
  active: readonly SchemaOverride[],
  rule: { connectionId: string; table: string; column: string; op: string; value: Record<string, unknown>; held?: SchemaOverride | undefined },
): string[] {
  const at = Date.now();
  const written = {
    id: 'ovr_candidate',
    connectionId: rule.connectionId,
    op: rule.op,
    tableName: rule.table,
    columnName: rule.column,
    value: rule.value,
    origin: 'app',
    status: 'active',
    llmRunId: null,
    createdBy: null,
    createdAt: at,
    updatedAt: at,
  } as SchemaOverride;
  return secretsLost(model, rule.table, active, [...active.filter((row) => row !== rule.held), written]);
}

/**
 * The columns a door's contract names on one of an add-on's tables: what the
 * engine reads and writes there by name, and what the add-on's own pages
 * show. The name guess reads `daily_tokens` or `tokens_in` as a secret, and a
 * secret reaches no reader, so each is said not to be one, unless the add-on
 * says otherwise of its own column (`rules.secret`), or the operator does.
 *
 * Only the chat's: of the forms contract, the guess catches `token_hash`
 * alone, which is the hash of an invitation's secret code and stays one.
 */
export function doorContractColumns(manifest: Manifest, ref: string): readonly string[] {
  const chat = chatOf(manifest);
  if (chat === null) return [];
  const out = CHAT_PARTS.filter((part) => chat[part] === ref).flatMap((part) => Object.keys(CHAT_COLUMNS[part]));
  if (manifest.kind === 'add-on' && manifest.addOn.settingsTable === ref) out.push(...Object.keys(CHAT_SETTINGS_COLUMNS));
  return out;
}

/** Why a rule that would show a secret (or a masked column) of a table the app did not make is not written. */
function notOursToShow(tableName: string, columns: readonly string[]): string {
  const named = columns.map((column) => `"${tableName}.${column}"`).join(', ');
  return `It would show ${named}, which is kept from readers, on a table that was here before the app: only an operator can show it, in Admin, as Super Admin.`;
}

/**
 * What the check step says before an install: the rules of the manifest the
 * install will skip because they would show a secret (or a masked column) of
 * a table it reuses — asked of the latest snapshot and the rules as they
 * stand, as the install asks them.
 */
export async function rulesKeptBack(
  meta: MetaDb,
  manifest: Manifest,
  connectionId: string,
  reused: readonly { ref: string; tableName: string }[],
): Promise<{ table: string; column: string; message: string }[]> {
  if (!ownsBlocks(manifest) || reused.length === 0) return [];
  const model = await latestModel(meta, connectionId);
  if (model === null) return [];
  const active = (await overridesRepo(meta).listForConnection(connectionId)).filter((o) => o.status === 'active');
  const out: { table: string; column: string; message: string }[] = [];
  for (const { ref, tableName } of reused) {
    const real = tableOfReal(model, tableName);
    const table = manifest.requiredSchema?.tables.find((t) => t.ref === ref);
    if (real === undefined || table === undefined) continue;
    for (const column of table.columns) {
      if (column.rules === undefined || !real.columns.some((c) => c.name === column.ref)) continue;
      const shown = new Set<string>();
      for (const rule of opsForRules(manifest.key, column.rules)) {
        for (const name of secretsShownBy(model, active, { connectionId, table: real.id, column: column.ref, op: rule.op, value: rule.value })) shown.add(name);
      }
      if (shown.size > 0) out.push({ table: ref, column: column.ref, message: notOursToShow(real.name, [...shown]) });
    }
  }
  return out;
}

/** The kinds of moment a column's `role` says it holds, as the name guess calls them. */
const ROLE_MOMENTS = { created_at: 'created-at', updated_at: 'updated-at' } as const;
type MomentRole = keyof typeof ROLE_MOMENTS;
const isMomentRole = (role: string | undefined): role is MomentRole => role === 'created_at' || role === 'updated_at';

/**
 * A COLUMN'S ROLE STAMPS IT, WHATEVER ITS NAME.
 *
 * Without a rule, the server stamps a moment by the column's name alone
 * (`created_at`, `updated_at`: `crud/column-rules.ts`). A manifest's `role`
 * says it outright, so the role decides, and the name is the fallback for
 * columns no role speaks of:
 *
 *  - a column whose role is `created_at` is filled with the moment its row is
 *    made, and one whose role is `updated_at` with the moment of every change
 *    too, through every door (the desk, a guest's create, a change through a
 *    link) — written as the column's own fill wherever the name alone would
 *    not do it (a `saved_on`, or an `updated_at` the database gives a default,
 *    which the server leaves to the database on a change);
 *  - in a table where a role names that moment, another column the name guess
 *    reads as the same moment is not filled by Adminium (`none`): two columns
 *    are never both the row's "last changed".
 *
 * A moment is a date or a time: a role on another type stamps nothing. A
 * column whose rules fill it some other way (its own `default`, a stamp, a
 * formula, a copy) keeps them.
 */
function roleStamp(
  table: { columns: readonly { ref: string; type: string; role?: string | undefined }[] },
  column: { ref: string; type: string; role?: string | undefined; default?: unknown; rules?: ColumnRules | undefined },
  live: ColumnModel | undefined,
): { kind: 'now'; onUpdate?: true } | { kind: 'none' } | null {
  const isMoment = (type: string) => type === 'timestamptz' || type === 'date';
  if (live === undefined || !isMoment(column.type)) return null;
  const rules = column.rules;
  if (rules?.default !== undefined || rules?.stamp !== undefined || rules?.formula !== undefined || rules?.copy !== undefined) return null;
  const guessed = live.semantics?.primary ?? null;
  if (isMomentRole(column.role)) {
    const onUpdate = column.role === 'updated_at';
    // The name guess fills it already: on a create, and on a change while nothing else fills it first (the
    // database's default, or the app's `default: "now"`, which fills a create alone).
    if (guessed === ROLE_MOMENTS[column.role] && (!onUpdate || (live.default === null && column.default === undefined))) return null;
    return onUpdate ? { kind: 'now', onUpdate: true } : { kind: 'now' };
  }
  if (column.role !== undefined || column.default !== undefined) return null;
  const named = Object.entries(ROLE_MOMENTS).find(([, moment]) => moment === guessed)?.[0];
  return named !== undefined && table.columns.some((other) => other.ref !== column.ref && other.role === named && isMoment(other.type)) ? { kind: 'none' } : null;
}

/**
 * The settings columns an app takes money in (`currency: { setting }` of a payable or of its memberships' plans), as
 * `table.column`. The column's own default is the app maker's guess, and an owner who never opens that setting would be
 * paid in it while every screen shows the connection's currency. So a new settings row takes the connection's, where the
 * row that is written names none and the connection has one; the default is left for a connection without.
 */
export function paidInSettings(manifest: Pick<Manifest, 'kind'>): ReadonlySet<string> {
  if (manifest.kind !== 'app') return new Set();
  const app = manifest as AppManifest;
  const said = [...(app.payments?.payables ?? []).map((payable) => ('currency' in payable ? payable.currency : undefined)), ...(app.memberships ?? []).map((entry) => entry.plans.currency)];
  return new Set(said.flatMap((currency) => (currency !== undefined && 'setting' in currency ? [`${currency.setting.table}.${currency.setting.column}`] : [])));
}

/** Why an install leaves a people table's "existing customers" switch as it is here. */
export const EXISTING_CUSTOMERS_KEPT =
  'The source let existing customers get marketing mail without a tick. An install never switches that on: somebody who sends campaigns here does, with their own tick, in Campaigns.';

/** A table's own marks: left out of Adminium, and the postings (and price rule) it keeps switched off. */
export function markRules(
  table: { ref: string; exclude?: true | undefined; switchedOff?: { postings?: readonly string[] | undefined; adjust?: true | undefined } | undefined },
  realTable: string,
): DesiredRule[] {
  const out: DesiredRule[] = [];
  if (table.exclude === true) out.push({ ref: table.ref, table: realTable, column: '', op: 'table.exclude', value: { excluded: true } });
  const off = table.switchedOff;
  if (off !== undefined) {
    out.push({ ref: table.ref, table: realTable, column: '', op: 'table.switchedOff', value: { postings: [...(off.postings ?? [])], ...(off.adjust === true ? { adjust: true } : {}) } });
  }
  return out;
}

/**
 * A link column's own words as rules on its table, each kept by the column it
 * names: its name, that Adminium does not show it, or (no foreign key keeps
 * it) the link Adminium shows in its place, to the target's key. A target
 * that is not here, or keyed by more than one column, makes the rule name it
 * as missing, and it is skipped by name.
 */
export function relationRules(
  ref: string,
  realTable: string,
  column: string,
  relation: { label?: string | undefined; remove?: true | undefined; constraint?: false | undefined },
  references: string,
  target: { id: string; primaryKey?: readonly string[] | null | undefined } | undefined,
): DesiredRule[] {
  const out: DesiredRule[] = [];
  const key = target?.primaryKey?.length === 1 ? target.primaryKey[0] : undefined;
  const missing = target === undefined || key === undefined ? { missing: [references] } : {};
  const toTable = target?.id ?? references;
  if (relation.constraint === false) {
    out.push({ ref, table: realTable, column, op: 'relation.add', value: { fromColumn: column, toTable, toColumn: key ?? '', cardinality: 'many-to-one' }, ...missing });
  }
  if (relation.remove === true) out.push({ ref, table: realTable, column, op: 'relation.remove', value: { fromColumn: column, toTable }, ...missing });
  if (relation.label !== undefined) out.push({ ref, table: realTable, column, op: 'relation.label', value: { fromColumn: column, label: relation.label } });
  return out;
}

/**
 * Install the app's option lists, then write, replace and take back its
 * column rules against the latest snapshot. Run after the tables exist and
 * have been introspected, on install and on every update.
 */
/**
 * The fill of a key Adminium makes (`isMintedKey`: a primary key declared
 * `id` or `uuid`), or null when the database or the snapshot fills it
 * already. Nothing else fills one: the app's own screens make theirs, but a
 * row Adminium writes itself (a person's create, a payment taken online, a
 * refund, a mail in the outbox) went in with none: refused on MySQL and
 * Postgres, keyless on SQLite. Filled with a new uuid on every create that
 * sends none, the same `randomUUID()` text as a forms answer, a public
 * `$generate: "uuid"` and a sample row's key.
 */
function mintedKeyRule(ref: string, column: RequiredColumn, real: { id: string; columns: readonly ColumnModel[] }, dialect: DatabaseModel['dialect']): DesiredRule | null {
  if (!isMintedKey(column)) return null;
  const rule: DesiredRule = { ref, table: real.id, column: column.ref, op: 'column.default', value: { kind: 'uuid' } };
  // A `uuid` key: Postgres keeps its own uuid type, which the snapshot reads as one and every create fills
  // (`implicitFillFor`); SQLite keeps it as text and MySQL as char(36), which read as plain text and need the rule.
  if (column.type === 'uuid') return dialect === 'postgres' ? null : rule;
  // An `id` key is text on every engine (`varchar(36)`), so it needs the rule on all three, unless the table
  // already fills it itself: a table the install took as it found it, whose key has a default of the database's.
  const live = real.columns.find((c) => c.name === column.ref);
  return live !== undefined && live.default !== null ? null : rule;
}

export async function writeManifestRules(input: {
  meta: MetaDb;
  manifest: Manifest;
  connectionId: string;
  createdBy: string | null;
  /**
   * Stop on a rule this server judges wrong for a table the install itself
   * made (`RuleRefusedError`), instead of leaving it out and saying so only
   * in the reply. Such a rule is the manifest's own fault — nothing of the
   * operator's stands in its way — and an app installed without it runs
   * without something it says it does (a quote's approval that remembers
   * nothing). A rule left out for the operator's sake (they
   * keep their own, a table is shared, a secret is theirs to show, an add-on
   * is not here) is still only skipped.
   */
  refuse?: boolean;
}): Promise<RulesResult> {
  const { meta, connectionId } = input;
  const result: RulesResult = { written: 0, skipped: [], removed: 0, lists: [] };
  const refused: RuleSkip[] = [];
  /*
   * An add-on that does not install like an app (one released before the
   * install floor, or one with tables and nothing more) is written one kind
   * of rule only: the key Adminium makes for each of its tables. Its manifest
   * is read for its tables alone; every other block is passed over while
   * `blocks` is false.
   */
  const blocks = ownsBlocks(input.manifest);
  const manifest = input.manifest as AppManifest;
  if (!blocks && !(manifest.requiredSchema?.tables ?? []).some((table) => table.columns.some(isMintedKey))) return result;

  // ── option lists ──────────────────────────────────────────────────────
  const lists = optionListsRepo(meta);
  for (const [name, list] of Object.entries(blocks ? (manifest.optionLists ?? {}) : {})) {
    const key = listKeyFor(manifest.key, name);
    if ((await lists.findByKey(key)) !== null) continue;
    await lists.create({
      key,
      name: oneLabel(list.label) ?? name,
      origin: `app:${manifest.key}`,
      items: list.values.map((item) => {
        const label = oneLabel(item.label);
        return {
          value: item.value,
          ...(label === undefined ? {} : { label }),
          ...(item.tone === undefined ? {} : { tone: item.tone }),
          ...(item.description === undefined ? {} : { description: item.description }),
        };
      }),
    });
    result.lists.push(key);
  }

  const model = await latestModel(meta, connectionId);
  const records = (await appTablesRepo(meta).forInstall(connectionId, manifest.key)).filter(
    (record) => record.role === 'app' && (record.state === 'created' || record.state === 'adopted' || record.state === 'shared'),
  );
  if (model === null || records.length === 0) return result;

  // What the app made is judged as it says it is, also where an update could only add a column as one that may be empty.
  const judgedOn = asDeclared(
    model,
    new Map(
      records.flatMap((record) => {
        const real = record.state === 'created' ? tableOfReal(model, realTableOf(record)) : undefined;
        const declared = manifest.requiredSchema?.tables.find((table) => table.ref === record.ref)?.columns;
        return real === undefined || declared === undefined ? [] : [[real.id, declared] as const];
      }),
    ),
    (ref) => {
      const record = records.find((one) => one.ref === ref);
      return record === undefined ? undefined : tableOfReal(model, realTableOf(record))?.id;
    },
  );

  // What this version asks for, against the real tables.
  const realOf = (ref: string) => {
    const record = records.find((r) => r.ref === ref);
    return record === undefined ? undefined : tableOfReal(model, realTableOf(record));
  };
  /** An app table's short name → its id in the snapshot; '' when it is not there (the check refuses it). */
  const realId = (ref: string) => realOf(ref)?.id ?? '';
  /*
   * WHICH RULES A SHAPE OWNS. A table built on an add-on's shape spells out
   * the part's rules (the install checked they are the part's); each is
   * recorded with the add-on it comes from, so the inspector can say so.
   */
  const shapes = (manifest.requiredSchema?.tables ?? []).some((table) => table.builtOn !== undefined)
    ? (await installedShapes(meta)).byKey
    : new Map<string, never>();
  const shapeOwned = (table: (typeof manifest.requiredSchema.tables)[number], column: string, op: RuleOp): string | undefined => {
    if (table.builtOn === undefined || table.part === undefined) return undefined;
    const part = shapes.get(table.builtOn)?.parts[table.part];
    if (part === undefined) return undefined;
    const addOn = table.builtOn.split('/')[0]!;
    if (op === 'table.states') return part.states === undefined ? undefined : addOn;
    const want = part.columns.find((c) => c.ref === column);
    if (want === undefined) return undefined;
    if (op === 'column.scale') return want.scale === undefined ? undefined : addOn;
    return opsForRules(manifest.key, (want.rules ?? {}) as ColumnRules).some((rule) => rule.op === op) ? addOn : undefined;
  };
  const desired: DesiredRule[] = [];
  const paidIn = paidInSettings(manifest);
  for (const table of manifest.requiredSchema?.tables ?? []) {
    const real = realOf(table.ref);
    if (real === undefined) continue;
    if (!blocks) {
      for (const column of table.columns) {
        const made = mintedKeyRule(table.ref, column, real, model.dialect);
        if (made !== null) desired.push(made);
      }
      continue;
    }
    if (table.label !== undefined) {
      const value = {
        label: storedLabel(table.label),
        ...(table.labelPlural === undefined ? {} : { labelPlural: storedLabel(table.labelPlural) }),
      };
      desired.push({ ref: table.ref, table: real.id, column: '', op: 'table.label', value });
    }
    if (table.keyField !== undefined) {
      desired.push({ ref: table.ref, table: real.id, column: '', op: 'table.keyField', value: { column: table.keyField } });
    }
    desired.push(...markRules(table, real.id));
    if (table.existingCustomers === true) {
      // The owner's word on their own customers, with their own tick: never a file's.
      result.skipped.push({ table: real.id, column: '', op: 'table.existingCustomers', reason: EXISTING_CUSTOMERS_KEPT });
    }
    for (const column of table.columns) {
      if (column.label !== undefined) {
        desired.push({ ref: table.ref, table: real.id, column: column.ref, op: 'column.label', value: { label: storedLabel(column.label) } });
      }
      if (column.hidden !== undefined) {
        desired.push({ ref: table.ref, table: real.id, column: column.ref, op: 'column.hidden', value: { hidden: column.hidden } });
      }
      // An int the app says is a yes or a no (a bool column says so below, by its type).
      if (column.yesNo === true && column.type !== 'bool') {
        desired.push({ ref: table.ref, table: real.id, column: column.ref, op: 'column.yesNo', value: { yesNo: true } });
      }
      if (column.relation !== undefined && column.type === 'fk' && column.references !== undefined) {
        const target = realOf(column.references) ?? tableOfReal(model, column.references);
        desired.push(...relationRules(table.ref, real.id, column.ref, column.relation, column.references, target));
      }
      /*
       * A choice column that reached the database as plain text — an update
       * adds one to a table that exists as a varchar, since the schema door it
       * uses carries no value list — keeps its values as the allowed-values
       * rule, so every write is still held to them. A column the install made
       * has its CHECK, and a rule of the app's own wins. Its values' words go
       * with them, in every language the app gives.
       */
      const live = real.columns.find((c) => c.name === column.ref);
      const names = real.columns.map((c) => c.name);
      const checked =
        live !== undefined &&
        (live.logicalType === 'enum' || live.enumRef !== null || (real.checks ?? []).some((check) => parseEnumCheck(check.expression, names)?.column === column.ref));
      if (column.type === 'enum' && column.enum !== undefined && column.rules?.options === undefined && live !== undefined && !checked) {
        const labels = column.rules?.enumLabels?.labels ?? {};
        desired.push({
          ref: table.ref,
          table: real.id,
          column: column.ref,
          op: 'column.options',
          value: {
            values: column.enum.map((value) => {
              const label = labels[value];
              return { value, ...(label === undefined ? {} : { label: storedLabel(label) }) };
            }),
          },
        });
      }
      // The places a decimal keeps: SQLite stores every decimal as a REAL
      // and remembers none, so the rule carries them on every engine.
      if (column.scale !== undefined) {
        const shape = shapeOwned(table, column.ref, 'column.scale');
        desired.push({ ref: table.ref, table: real.id, column: column.ref, op: 'column.scale', value: { scale: column.scale }, ...(shape === undefined ? {} : { shape }) });
      }
      // A column the app keeps money in (`semantic`, `type` or a currency's places): money wherever Adminium draws it — a board's totals, a chart's table — whatever it is called.
      if (column.semantic === 'money' || column.type === 'money' || column.scale === 'currency') {
        desired.push({ ref: table.ref, table: real.id, column: column.ref, op: 'column.semanticType', value: { semanticType: 'money' } });
      }
      /*
       * `default: "now"` is filled by Adminium, on every create through every
       * door. On MySQL it has to be: the column is a `DATETIME`, which keeps
       * this server's wall clock, and the database — its session in UTC —
       * could only fill UTC's, so the table is made with no default there
       * (`renderDefault`). On every engine it lets what the create works out
       * read the moment: a visit's hours, counted from a start nobody typed.
       */
      const stamp = roleStamp(table, column, live);
      if (stamp !== null) {
        desired.push({ ref: table.ref, table: real.id, column: column.ref, op: 'column.default', value: stamp });
      } else if (column.default === 'now' && column.type === 'timestamptz' && column.rules?.default === undefined) {
        desired.push({ ref: table.ref, table: real.id, column: column.ref, op: 'column.default', value: { kind: 'now' } });
      } else if (paidIn.has(`${table.ref}.${column.ref}`) && column.rules?.default === undefined && column.rules?.options === undefined && column.rules?.validation === undefined) {
        // Not where the column takes some values only: the connection's may be none of them, and the row would be refused.
        desired.push({ ref: table.ref, table: real.id, column: column.ref, op: 'column.default', value: { kind: 'from', from: 'connection.currency' } });
      }
      // What the column IS, which SQLite's `integer` does not say: a yes or a no, on every engine.
      if (column.type === 'bool') {
        desired.push({ ref: table.ref, table: real.id, column: column.ref, op: 'column.yesNo', value: { yesNo: true } });
      }
      const made = mintedKeyRule(table.ref, column, real, model.dialect);
      if (made !== null) desired.push(made);
      if (column.rules === undefined) continue;
      for (const rule of opsForRules(manifest.key, column.rules)) {
        const mapped = realRuleRefs(rule.op, rule.value, realId);
        const shape = shapeOwned(table, column.ref, rule.op);
        desired.push({
          ref: table.ref,
          table: real.id,
          column: column.ref,
          op: rule.op,
          value: mapped.value,
          missing: mapped.missing,
          ...(shape === undefined ? {} : { shape }),
        });
      }
    }
    // The code a shared link opens a row with: the desk's to hand over, on a table the app made (checked below).
    for (const ref of shareCodeColumns(manifest.publicAccess ?? [], table.ref)) {
      const declared = table.columns.find((column) => column.ref === ref);
      if (declared === undefined || declared.rules?.secret !== undefined) continue;
      desired.push({ ref: table.ref, table: real.id, column: ref, op: 'column.secret', value: { secret: false }, ownTableOnly: true });
    }
    // A column a door's contract names is the engine's own to read and write: never a secret by its name alone.
    for (const ref of doorContractColumns(input.manifest, table.ref)) {
      const declared = table.columns.find((column) => column.ref === ref);
      if (declared === undefined || declared.rules?.secret !== undefined) continue;
      desired.push({ ref: table.ref, table: real.id, column: ref, op: 'column.secret', value: { secret: false }, ownTableOnly: true });
    }
    for (const { op, value: stored } of tableOpsFor(table)) {
      const mapped = realRuleRefs(op, stored, realId, manifest.key);
      const shape = shapeOwned(table, '', op);
      desired.push({ ref: table.ref, table: real.id, column: '', op, value: mapped.value, missing: mapped.missing, ...(shape === undefined ? {} : { shape }) });
    }
    // A member table and its periods, as the app's memberships map them: held to the membership door.
    const membership = membershipRuleFor(manifest, table.ref);
    if (membership !== null) desired.push({ ref: table.ref, table: real.id, column: '', op: 'table.membership', value: membership });
    // An attempts table, as the app's quiz word names it: held to the quiz door.
    const quiz = quizRuleFor(manifest, table.ref);
    if (quiz !== null) desired.push({ ref: table.ref, table: real.id, column: '', op: 'table.quiz', value: quiz });
    // What a status page's reader answers, and the record of it: held to the answer door.
    const answers = answersPartOf(manifest as never, table.ref);
    if (answers !== null) desired.push({ ref: table.ref, table: real.id, column: '', op: 'table.answers', value: answers });
    // A forms add-on's forms and answers: a quiz among them is reached only through an app's rows (plan 92, LA18).
    const formsPart = formsPartFor(manifest, table.ref, realId);
    if (formsPart !== null) desired.push({ ref: table.ref, table: real.id, column: '', op: 'table.formsPart', value: formsPart });
  }

  const overrides = overridesRepo(meta);
  const all = await overrides.listForConnection(connectionId);
  const active = all.filter((o) => o.status === 'active');
  const byId = new Map(all.map((o) => [o.id, o]));
  const knownLists = new Set((await lists.list()).map((list) => list.key));
  const wanted = new Map(desired.map((rule) => [targetOf(rule.op, rule.table, rule.column), rule]));
  /** The rules another app's records hold (a table two apps share): which app keeps each, by its row. */
  const keptByOther = new Map<string, string>();
  if (records.some((record) => record.state === 'shared') || records.some((record) => record.shape !== null)) {
    for (const other of await appTablesRepo(meta).forConnection(connectionId)) {
      if (other.appKey === manifest.key || other.state === 'dropped' || other.state === 'released') continue;
      for (const rule of other.rules) if (rule.released !== true) keptByOther.set(rule.overrideId, other.appKey);
    }
  }

  /** Targets whose rule the operator changed, switched off or removed: never written again. */
  const released = new Set<string>();
  /** The codes shared links open rows with on the connection, read when a rule needs them. */
  let codes: ShareCodes | undefined;
  /** The rules each table keeps, gathered over both passes below. */
  const keptOf = new Map<(typeof records)[number], AppTableRule[]>();
  /** The rules that land a column's value in another, checked against what is kept from readers. */
  const readsKept = (op: string): boolean => op === 'column.copy' || op === 'column.stamp' || op === 'column.formula';
  /** Place one wanted rule: written, or skipped with the reason. */
  const place = async (record: (typeof records)[number], kept: AppTableRule[], rule: DesiredRule): Promise<void> => {
    const target = targetOf(rule.op, rule.table, rule.column);
    if (!wanted.has(target)) return;
    wanted.delete(target);
    const skip = (reason: string) => result.skipped.push({ table: rule.table, column: rule.column, op: rule.op, reason });
    /** Judged wrong for the table as it is: on a table this install made, nobody's doing but the manifest's. */
    const judged = (reason: string) => {
      skip(reason);
      if (record.state === 'created') refused.push({ table: rule.table, column: rule.column, op: rule.op, reason });
    };
    // The live-model check every nested ref gets: a table this install does
    // not have is never stored, whatever op names it.
    if ((rule.missing ?? []).length > 0) {
      skip(`It names ${(rule.missing ?? []).map((ref) => `"${ref}"`).join(', ')}, which this app does not have here.`);
      return;
    }
    const held = active.find((o) => rowTarget(o) === target);
    if (released.has(target)) {
      skip(
        held !== undefined
          ? 'The operator already keeps a rule for this column.'
          : all.some((o) => o.status === 'disabled' && rowTarget(o) === target)
            ? 'The operator switched off the rule for this column.'
            : 'The operator removed the rule for this column.',
      );
      return;
    }
    if (held !== undefined && held.origin !== 'auto') {
      const keeper = keptByOther.get(held.id);
      skip(keeper === undefined ? 'The operator already keeps a rule for this column.' : `"${keeper}" already keeps this rule on the shared table.`);
      return;
    }
    // One the operator switched off is still theirs: never a second row beside it.
    if (all.some((o) => o.status === 'disabled' && o.origin !== 'auto' && rowTarget(o) === target)) {
      skip('The operator switched off the rule for this column.');
      return;
    }
    // A table the app did not make keeps its secrets: only an operator shows one.
    if (record.state !== 'created' && !NAMING_OPS.has(rule.op) && !TABLE_OPS.has(rule.op)) {
      if (rule.ownTableOnly === true) return;
      const shown = secretsShownBy(model, active, { connectionId, table: rule.table, column: rule.column, op: rule.op, value: rule.value, held });
      if (shown.length > 0) {
        skip(notOursToShow(realTableOf(record), shown));
        return;
      }
    }
    // Adminium's own guess (introspection masks a column named `phone`) is
    // not the operator's word: the app knows its own column better.
    if (held !== undefined) {
      await overrides.delete(held.id);
      active.splice(active.indexOf(held), 1);
    }
    const table = judgedOn.tables.find((t) => t.id === rule.table)!;
    // The booking guard, the names and the key field are the table's, not a column's.
    const tableLevel = TABLE_OPS.has(rule.op);
    const column: ColumnModel | undefined = table.columns.find((c) => c.name === rule.column);
    if ((!tableLevel || RELATION_OPS.has(rule.op)) && table.columns.every((c) => c.name !== rule.column)) {
      judged(`"${table.name}" has no column "${rule.column}".`);
      return;
    }
    const request = {
      connectionId,
      op: rule.op,
      tableName: rule.table,
      columnName: tableLevel ? null : rule.column,
      value: rule.value,
      origin: 'app' as const,
      createdBy: input.createdBy,
    };
    try {
      validateOverrideInput(request);
    } catch (error) {
      if (error instanceof MetaValidationError) {
        judged(error.message);
        return;
      }
      throw error;
    }
    if (rule.op === 'table.keyField' && !table.columns.some((c) => c.name === rule.value['column'])) {
      judged(`"${table.name}" has no column "${String(rule.value['column'])}".`);
      return;
    }
    if ((rule.op === 'table.readLog' || rule.op === 'table.special') && !table.columns.some((c) => c.name === rule.value['subject'])) {
      judged(`"${table.name}" has no column "${String(rule.value['subject'])}".`);
      return;
    }
    if (rule.op === 'table.private' || rule.op === 'table.access' || rule.op === 'table.history' || rule.op === 'table.readLog' || rule.op === 'table.special' || rule.op === 'table.removal') {
      // Says nothing a table could contradict: whose its rows are is `table.belongs`, written beside it.
      // A removal's rule reads the table's links when a row goes; the manifest's check has judged it.
    } else if (rule.op === 'table.expiryNotice') {
      const issue = expiryNoticeRuleIssue(rule.value, table);
      if (issue !== null) {
        judged(issue);
        return;
      }
    } else if (rule.op === 'table.fromTemplate') {
      const issue = fromTemplateRuleIssue(rule.value, table, judgedOn);
      if (issue !== null) {
        judged(issue);
        return;
      }
    } else if (rule.op === 'table.belongs') {
      const issue = belongsRuleIssue(rule.value, table, judgedOn);
      if (issue !== null) {
        judged(issue);
        return;
      }
    } else if (rule.op === 'table.capacity' || rule.op === 'table.booking' || rule.op === 'table.occupies' || rule.op === 'table.book' || rule.op === 'table.timetable' || rule.op === 'table.leave' || rule.op === 'table.desk' || rule.op === 'table.membership' || rule.op === 'table.quiz' || rule.op === 'table.answers' || rule.op === 'table.formsPart' || rule.op === 'table.states' || rule.op === 'table.postings' || rule.op === 'table.adjust' || rule.op === 'table.check') {
      const check =
        rule.op === 'table.capacity'
          ? capacityRuleIssue
          : rule.op === 'table.booking'
            ? bookingRuleIssue
            : rule.op === 'table.occupies'
              ? occupiesRuleIssue
            : rule.op === 'table.book'
              ? bookRuleIssue
            : rule.op === 'table.timetable'
              ? timetableRuleIssue
            : rule.op === 'table.leave'
              ? leaveRuleIssue
            : rule.op === 'table.desk'
              ? deskRuleIssue
            : rule.op === 'table.membership'
              ? membershipRuleIssue
            : rule.op === 'table.quiz'
              ? quizRuleIssue
            : rule.op === 'table.answers'
              ? answersRuleIssue
            : rule.op === 'table.formsPart'
              ? formsPartRuleIssue
            : rule.op === 'table.postings'
              ? postingsRuleIssue
              : rule.op === 'table.adjust'
                ? adjustRuleIssue
                : rule.op === 'table.check'
                  ? checkRuleIssue
                  : statesRuleIssue;
      const issue = check(rule.value, table, judgedOn);
      if (issue !== null) {
        judged(issue);
        return;
      }
    } else if (!NAMING_OPS.has(rule.op) && rule.op !== 'column.enumLabels' && rule.op !== 'column.pii' && rule.op !== 'column.secret' && column !== undefined) {
      const issue = columnRuleIssue(
        rule.op as Exclude<RuleOp, 'column.enumLabels' | 'column.pii' | 'column.secret' | 'column.label' | 'column.yesNo' | 'column.semanticType' | 'table.capacity' | 'table.booking' | 'table.occupies' | 'table.book' | 'table.timetable' | 'table.leave' | 'table.desk' | 'table.membership' | 'table.quiz' | 'table.answers' | 'table.formsPart' | 'table.states' | 'table.postings' | 'table.adjust' | 'table.check' | 'table.belongs' | 'table.private' | 'table.access' | 'table.history' | 'table.readLog' | 'table.special' | 'table.fromTemplate' | 'table.expiryNotice' | 'table.label' | 'table.keyField' | 'table.removal' | 'column.hidden' | 'table.exclude' | 'table.switchedOff' | 'relation.add' | 'relation.remove' | 'relation.label'>,
        rule.value,
        column,
        judgedOn,
        knownLists,
      );
      if (issue !== null) {
        judged(issue);
        return;
      }
    }
    // A copy, a stamp's copy or a formula never lands a column kept from readers in one that is not; nor a total or a last four a link's code.
    if (rule.op === 'column.copy' || rule.op === 'column.stamp' || rule.op === 'column.formula' || rule.op === 'column.rollup' || rule.op === 'column.codeLast4') {
      codes ??= await shareCodesOn(meta, connectionId, { key: manifest.key, manifest: ownsBlocks(manifest) ? manifest : null });
      const issue = keptColumnIssue(rule.op, rule.value, { table: rule.table, column: rule.column }, applyOverrides(model, active), codes);
      if (issue !== null) {
        skip(issue);
        return;
      }
    }
    const row = await overrides.create(request);
    active.push(row);
    kept.push({
      op: rule.op,
      table: rule.table,
      column: rule.column,
      valueHash: ruleHash(rule.value),
      overrideId: row.id,
      ...(rule.shape === undefined ? {} : { shape: rule.shape }),
    });
    result.written += 1;
  };
  for (const record of records) {
    const kept: AppTableRule[] = [];
    // Rules an earlier version wrote: kept, replaced, or taken back — only
    // while they are still the app's.
    for (const rule of record.rules) {
      const row = stillOurs(rule, byId, active);
      if (row === null) {
        // The operator's now, and from now on: kept as released, never written again.
        kept.push({ op: rule.op, table: rule.table, column: rule.column, valueHash: rule.valueHash, overrideId: rule.overrideId, released: true });
        released.add(targetOf(rule.op, rule.table, rule.column));
        continue;
      }
      const want = wanted.get(targetOf(rule.op, rule.table, rule.column));
      // One an app that left handed to this one (a shared table): kept, unless this version asks for another value.
      if (rule.handedFrom !== undefined && (want === undefined || ruleHash(want.value) === rule.valueHash)) {
        kept.push({ ...rule, overrideId: row.id });
        if (want !== undefined) wanted.delete(targetOf(rule.op, rule.table, rule.column));
        continue;
      }
      // One an earlier version wrote that shows a secret of a table the app did not make: taken back.
      const shows =
        record.state !== 'created' && !NAMING_OPS.has(rule.op as RuleOp) && !TABLE_OPS.has(rule.op as RuleOp) && secretsLost(model, rule.table, active.filter((o) => o !== row), active).length > 0;
      if (want !== undefined && ruleHash(want.value) === rule.valueHash && !shows) {
        kept.push({ ...rule, overrideId: row.id, ...(want.shape === undefined ? {} : { shape: want.shape }) });
        wanted.delete(targetOf(rule.op, rule.table, rule.column));
        continue;
      }
      await overrides.delete(row.id);
      if (want === undefined) result.removed += 1;
      // A changed rule is written again below, as a new one.
      const index = active.indexOf(row);
      if (index !== -1) active.splice(index, 1);
    }

    for (const rule of desired.filter((r) => r.ref === record.ref && !readsKept(r.op))) await place(record, kept, rule);
    keptOf.set(record, kept);
    // Listed now, not only after the second pass: a failure there leaves no rule of this pass that no record lists.
    await appTablesRepo(meta).setRules(record.id, kept);
  }
  // A copy, a stamp's copy and a formula are placed last, once every table's
  // own marks are in: whether a source is kept from readers, and whether the
  // column it lands in is kept the same way, is read off the rules written so
  // far. Placed in order, a formula checked before its own column's
  // `personal`, or before a later table's, was refused as showing personal data.
  for (const record of records) {
    const kept = keptOf.get(record)!;
    /*
     * One an earlier version wrote and this one keeps as it was is judged
     * again, as a fresh install judges it: the marks it was judged against may
     * be gone (this version no longer marks its column personal) or new (the
     * operator marked a source). One that would now land a column kept from
     * readers in one that is not is taken back, and said, as a fresh install
     * would skip it.
     */
    for (const rule of [...kept]) {
      if (rule.released === true || !readsKept(rule.op)) continue;
      const row = active.find((o) => o.id === rule.overrideId);
      if (row === undefined || rule.column === null) continue;
      codes ??= await shareCodesOn(meta, connectionId, { key: manifest.key, manifest: ownsBlocks(manifest) ? manifest : null });
      const issue = keptColumnIssue(rule.op, row.value, { table: rule.table, column: rule.column }, applyOverrides(model, active.filter((o) => o !== row)), codes);
      if (issue === null) continue;
      await overrides.delete(row.id);
      active.splice(active.indexOf(row), 1);
      kept.splice(kept.indexOf(rule), 1);
      result.skipped.push({ table: rule.table, column: rule.column, op: rule.op, reason: issue });
    }
    for (const rule of desired.filter((r) => r.ref === record.ref && readsKept(r.op))) await place(record, kept, rule);
    await appTablesRepo(meta).setRules(record.id, kept);
  }
  if (input.refuse === true && refused.length > 0) throw new RuleRefusedError(manifest.key, refused);
  return result;
}

/** A rule of a manifest that this server judged wrong for a table the install itself made. */
export class RuleRefusedError extends ValidationFailedError {
  constructor(key: string, rules: readonly RuleSkip[]) {
    const first = rules[0]!;
    const where = first.column === '' ? first.table : `${first.table}.${first.column}`;
    super(
      `"${key}" cannot be installed as it is written: ${rules.length === 1 ? 'a rule' : `${String(rules.length)} rules`} of its manifest cannot be kept on its own tables. ${where} (${first.op}): ${first.reason}`,
      { reason: 'RULE_REFUSED', rules: rules.map((rule) => ({ table: rule.table, column: rule.column, op: rule.op, reason: rule.reason })) },
    );
  }
}

/** What stops being guaranteed when a shape's rule is switched off — the kind of promise it keeps. */
export type ShapeGuarantee = 'numbers' | 'totals' | 'edits' | 'kept';

export function guaranteeOf(op: string): ShapeGuarantee {
  if (op === 'column.sequence' || op === 'column.format') return 'numbers';
  if (op === 'column.formula' || op === 'column.rollup' || op === 'column.scale' || op === 'column.perNight' || op === 'column.band') return 'totals';
  if (op === 'table.states') return 'edits';
  return 'kept';
}

/**
 * The rules on this connection an add-on's shape set and nobody has changed
 * since: the column inspector labels each "Set by <add-on>" and asks before
 * one is switched off. Once changed, a rule is the operator's and leaves the
 * list.
 */
export async function shapeRules(
  meta: MetaDb,
  connectionId: string,
): Promise<{ tableName: string; columnName: string | null; op: string; addOn: string; guarantee: ShapeGuarantee }[]> {
  const all = await overridesRepo(meta).listForConnection(connectionId);
  const active = all.filter((o) => o.status === 'active');
  const byId = new Map(all.map((o) => [o.id, o]));
  const out: { tableName: string; columnName: string | null; op: string; addOn: string; guarantee: ShapeGuarantee }[] = [];
  for (const record of await appTablesRepo(meta).forConnection(connectionId)) {
    for (const rule of record.rules) {
      if (rule.shape === undefined) continue;
      const row = stillOurs(rule, byId, active);
      if (row === null) continue;
      out.push({ tableName: row.tableName, columnName: row.columnName, op: row.op, addOn: rule.shape, guarantee: guaranteeOf(row.op) });
    }
  }
  return out;
}

/**
 * The app another app's record hands a shared table's rules to when it
 * leaves: the first installed of the other apps still using the table, or
 * null for a table no other app uses.
 */
async function survivorOf(meta: MetaDb, record: AppTableRecord, connectionId: string): Promise<AppTableRecord | null> {
  if (record.role !== 'app') return null;
  const live = (await appTablesRepo(meta).byTable(connectionId, realTableOf(record))).filter(
    (other) => other.appKey !== record.appKey && other.role === 'app' && (other.state === 'created' || other.state === 'adopted' || other.state === 'shared'),
  );
  return live.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))[0] ?? null;
}

/**
 * The app's rules that are still its own and would be taken back, for the
 * uninstall dialog's count: not those on a table another app goes on using,
 * which that app keeps.
 */
export async function ownRules(meta: MetaDb, records: readonly AppTableRecord[], connectionId: string): Promise<SchemaOverride[]> {
  const all = await overridesRepo(meta).listForConnection(connectionId);
  const active = all.filter((o) => o.status === 'active');
  const byId = new Map(all.map((o) => [o.id, o]));
  const out: SchemaOverride[] = [];
  for (const record of records) {
    if (record.rules.length === 0 || (await survivorOf(meta, record, connectionId)) !== null) continue;
    out.push(...record.rules.flatMap((rule) => stillOurs(rule, byId, active) ?? []));
  }
  return out;
}

/**
 * Uninstall: take back the rules the app wrote that are still as it wrote
 * them. A rule the operator changed stays, as theirs. On a table another app
 * goes on using (a shared menu), the rules are handed to that app's record
 * instead: its labels and choices stay, and are taken back when the last app
 * using the table leaves.
 */
/** The rules that say whose a table's rows are: kept on a private table that outlives its app. */
const WHOSE_ROWS_OPS: ReadonlySet<string> = new Set(['table.private', 'table.belongs', 'column.staff']);
/** Kept on every table that outlives its app: taking them off would open it to every wildcard role, show its history to every reader, and end its log. */
const STAYS_NAMED_OPS: ReadonlySet<string> = new Set(['table.access', 'table.history', 'table.readLog', 'table.special']);

export async function removeManifestRules(meta: MetaDb, records: readonly AppTableRecord[], connectionId: string): Promise<number> {
  const all = await overridesRepo(meta).listForConnection(connectionId);
  const active = all.filter((o) => o.status === 'active');
  const byId = new Map(all.map((o) => [o.id, o]));
  const overrides = overridesRepo(meta);
  const repo = appTablesRepo(meta);
  // A rule names its table by the snapshot's id (`public.x`), never by the bare name a record keeps.
  const model = records.some((record) => record.rules.length > 0) ? await latestModel(meta, connectionId) : null;
  let removed = 0;
  for (const record of records) {
    if (record.rules.length === 0) continue;
    const ours = record.rules.flatMap((rule) => {
      const row = stillOurs(rule, byId, active);
      return row === null ? [] : [{ ...rule, overrideId: row.id }];
    });
    const survivor = await survivorOf(meta, record, connectionId);
    if (survivor !== null) {
      // Read again: an earlier record of this uninstall may have handed it rules already.
      const holder = (await repo.find(connectionId, survivor.appKey, survivor.ref)) ?? survivor;
      const held = new Set(holder.rules.map((rule) => rule.overrideId));
      // Marked with the app they came from, so the survivor's own versions never take them back.
      const handed = ours.filter((rule) => !held.has(rule.overrideId)).map((rule) => ({ ...rule, handedFrom: rule.handedFrom ?? record.appKey }));
      if (handed.length > 0) await repo.setRules(holder.id, [...holder.rules, ...handed]);
    } else {
      /*
       * A table that stays behind when its app leaves stays private: its
       * mark, the ways people belong to its rows and the columns that hold
       * them are left where they are (they are nobody's rules to manage from
       * then on, and read as before). Dropped with its table, they name
       * nothing and do nothing.
       */
      const ids = new Set(ours.flatMap((rule) => byId.get(rule.overrideId)?.tableName ?? []));
      const id = model === null ? null : tableIdOrNull(model, realTableOf(record));
      if (id !== null) ids.add(id);
      const keepsPrivate = active.some((o) => o.op === 'table.private' && ids.has(o.tableName));
      const gone = ours.filter((rule) => {
        const op = byId.get(rule.overrideId)?.op ?? '';
        return !STAYS_NAMED_OPS.has(op) && !(keepsPrivate && WHOSE_ROWS_OPS.has(op));
      });
      for (const rule of gone) await overrides.delete(rule.overrideId);
      removed += gone.length;
    }
    await repo.setRules(record.id, []);
  }
  return removed;
}
