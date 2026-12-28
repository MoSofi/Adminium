// SPDX-License-Identifier: MIT
/**
 * DECIDE — the values Adminium writes because of what a write DOES, decided
 * from the row as stored, after RESOLVE and before the hooks and CHECK.
 *
 * FILL knows the new values only; a rule that answers "what changed?" needs
 * the old ones too. So these run where the stored row is in hand, and what
 * they decide joins the write's own values: checked by CHECK, written in the
 * same statement, and reported to undo like anything the writer sent. A value
 * decided here and written later, in a statement of its own, would be left
 * out of the undo entry and put back by nobody.
 *
 * Four rules live here: stamps, the booking rule's cancellation window
 * below, a code renewed when its row changes hands (`crud/code-renew.ts`),
 * and what a timetable adds to its rows (`timetable/fill.ts`), first of all:
 * a stamp may count from a moment it works out.
 *
 * STAMPS (`column.stamp`): a value written when a row is created, when a
 * watched column changes to one of the rule's values, or when a column is
 * first filled — the time a patient checked in, who took a payment, the day
 * an invoice was issued and the day it falls due. A change is a change
 * against the STORED row, so re-sending a status the row already holds stamps
 * nothing again. A stamp wins over a value the writer sent. What it writes:
 *
 *  - `now`; `today`, the date on the venue's calendar;
 *  - `user-name` / `user-id` — never on a public write (a browser key is
 *    nobody); an automation stamps its rule's name;
 *  - `byOrigin`: one word for a public write, another for staff — or, with no
 *    staff word, whatever the staff writer chose;
 *  - `copy`: another column of the row as it stands at that moment;
 *  - `claim`: a column of the signed-in person's own row on a public write
 *    (their email, their name); on a staff write, the staff word or nothing;
 *  - `proved`: yes when the link it names holds the person this write proved
 *    — on a public write, the one the door's verified session claims; on a
 *    staff write, whoever a signed-in user named — and no for anyone else (a
 *    guest's typed address, a rule, an add-on, an API key);
 *  - `addDays`: a date so many days after another — worked out after every
 *    other stamp, so a due date follows the issue date the same write stamps;
 *  - `addWorkingDays`: a date so many working days after a moment, on the
 *    venue's clock, its closures read in the write (`crud/working-days.ts`) —
 *    worked out last of all, so it may count from a moment this write stamps.
 *
 * A fingerprint (`hashOf`) is not decided here: it is sealed after the hooks,
 * the formulas and the child rows (`crud/seal.ts`).
 *
 * The booking rule's cancellation window:
 *
 *  - a cancellation inside `cancel.hours` of the visit's (stored) start is
 *    LATE: in mode `flag` the flag column is set and the cancellation goes
 *    through, whoever writes; in mode `refuse` a guest is turned away and
 *    staff are not;
 *  - a guest may not MOVE a visit inside the window in either mode — they
 *    cancel online, and ring to move it. Staff are never refused.
 *
 * An update whose stored row is gone decides nothing here: it matches
 * nothing. Nor does a write that brings in HISTORY — sample data, an app's
 * seed rows, an undo: those rows say what happened then, and a stamp of
 * today's time or today's person over them would be false. A file a person
 * brings in is the one exception, and a narrow one: its stamps fill what a
 * line leaves out and nothing else is decided (`stampLeftOut`).
 *
 * OPT-OUT MARK (`people[].optOutMark`): the moment the app's own screen told
 * the person "you can say no to our mail" where it took their address. It is
 * a strict stamp whose own trigger never fires: the mark says something only
 * a screen knows. It is set to now by a signed-in staff member's own save
 * (`dashboard`, a user) that says the line was shown, on a create or when
 * the address changes, with an address in the row; or, on a create, to the
 * mark of the row the person is made from (a claimed enquiry's). An import,
 * a rule, an add-on, an API key, a guest and the sample loader never set it,
 * and a brought file's line that carries one is refused, as for any strict
 * stamp.
 */
import type { Kysely } from 'kysely';
import type { Dialect, Relation } from '@adminium/engine';
import type { TablePrivileges } from '@adminium/engine/adapter';

import type { StampTrigger, TableBookingRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import { ConflictError, ValidationFailedError } from '../errors.js';
import { bookingCounts } from './booking-guard.js';
import { revisionColumn, withRevision } from './booking-revision.js';
import { renewCodes } from './code-renew.js';
import { numberOf, slotInstant } from './capacity-guard.js';
import { requiredBy, type ColumnStamp, type TableRules } from './column-rules.js';
import type { ResolvedTable } from './identifiers.js';
import { instantFor, renderNow } from './instants.js';
import { lateRuleFor, lateVerdict, lateWindow, refusedBy } from './late.js';
import { dayPlus, momentOf, momentSettings, momentVias, shifted, wallOn, type MomentContext } from './moments.js';
import { StateTooLate } from './state-conditions.js';
import { clearedByUndo, emptiedByUndo, keptByUndo, undoMoveOf } from './undo-moves.js';
import { dayAtVenue } from './states.js';
import { venueClock } from './venue-time.js';
import type { RuleSettingsReader } from './rule-settings.js';
import { fillTimetableRow } from '../timetable/fill.js';
import { workingDaysValue } from './working-days.js';
import { sameValue } from './write-values.js';
import type { Row } from './mask.js';
import type { WriteAction, WriteActor, WriteOrigin } from './write-context.js';

export interface DecideContext {
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  /** The table written, so a decided value is spelled the way its column keeps one. */
  table: ResolvedTable;
  origin: WriteOrigin;
  actor: WriteActor | null;
  now: Date;
  /** The venue's time zone: where "today" is. */
  zone?: string | undefined;
  /** The signed-in person's own row, on a public write made in a session. */
  claimed?: Row | null | undefined;
  /**
   * The person a public write's door proved for THIS save (`WriteContext.adjust.proved`): a verified session
   * whose grant is the entry's own claim, by the table written, the column that names the person, and the row named.
   */
  proved?: { table: string; column: string; link: unknown } | undefined;
  /** The model's links, to follow a stamp's moment through a foreign key. */
  relations?: readonly Relation[] | undefined;
  /** What the connection's role may write: a renewed code it may not is refused by name. */
  rights?: TablePrivileges | null | undefined;
  /** The timetable's own write (`WriteContext.timetable`): it marks nothing as changed by hand. */
  timetable?: true | undefined;
  /** A file a person brings in: a stamp fills what a line leaves out (`WriteContext.stamps`). */
  stamps?: 'left-out' | undefined;
  /** The settings a rule reads (a working week, a cut-off): the app's own, by its key. */
  settings?: RuleSettingsReader | undefined;
  /**
   * The table's opt-out mark, when its app declares one (`people[].optOutMark`):
   * the column, the address column, and what the save says of the line
   * (`WriteContext.optOut`). See OPT-OUT MARK below.
   */
  optOut?: { column: string; email: string | null; shown: boolean; carried: unknown } | undefined;
}

/** Writes that put back what already happened: nothing is decided over them. */
const HISTORY: ReadonlySet<WriteOrigin> = new Set(['import', 'undo']);

/** "Yes", as a column keeps it: `true` in a boolean column, `1` in a number column a database uses for one. */
function yes(table: ResolvedTable, column: string): true | 1 {
  const type = table.columns.get(column)?.logicalType;
  return type === 'integer' || type === 'bigint' || type === 'decimal' || type === 'float' ? 1 : true;
}

const has = (values: Row, column: string) => Object.prototype.hasOwnProperty.call(values, column);

/** The booking rule that asks about a late cancellation; a plain rule (a resource and a time) has none. */
const lateRule = (rules: TableRules | null): TableBookingRule | undefined => {
  const rule = rules?.booking;
  return rule !== undefined && !('plain' in rule) && rule.cancel !== undefined ? rule : undefined;
};

/**
 * Whether a rule on this table needs the stored row before it can decide —
 * or work a formula out: a change of `qty` alone still needs the `rate`.
 */
export function needsStored(rules: TableRules | null): boolean {
  return (
    lateRule(rules) !== undefined ||
    // A timetable's row: what a person changes of it is marked, against what it held.
    rules?.timetable !== undefined ||
    // A booking's calendar revision is Adminium's alone: what a writer sends for it goes, on every change.
    revisionColumn(rules?.booking) !== undefined ||
    [...(rules?.stamps ?? []), ...(rules?.seals ?? [])].some((stamp) => stamp.on !== 'create') ||
    (rules?.formulas?.length ?? 0) > 0 ||
    // A price by the night reads the stay's other dates and its rate's link.
    rules?.perNight !== undefined ||
    // A move is judged on the row as it is, and a lock on what the write changes.
    rules?.states !== undefined ||
    (rules?.stateParents?.length ?? 0) > 0 ||
    // A value bounded by another column is judged against the row as the write leaves it (warm changed alone, against the stale held).
    (rules?.bounds ?? []).some((bound) => (bound.notBefore !== undefined && bound.notBefore !== 'now') || (bound.notAfter !== undefined && bound.notAfter !== 'today')) ||
    // A link that may name only some rows is judged when it moves: a value sent back as the row holds it is no move.
    (rules?.linkable?.length ?? 0) > 0 ||
    // A column required while another holds a value is judged on the row as the write leaves it.
    (rules?.checks ?? []).some((check) => check.requiredWhen !== undefined) ||
    // A code renewed when the row changes hands: a change is judged against what is stored.
    (rules?.codes ?? []).some((code) => code.renew !== undefined) ||
    // A column guarded on its change (`column.changes`): from what, while what, by whom, read off the row as stored.
    (rules?.changes?.length ?? 0) > 0 ||
    // A posting's point is crossed, never merely held: whether this write crosses one is read off the row as it was.
    (rules?.postings?.length ?? 0) + (rules?.asLine?.length ?? 0) + (rules?.linePostings?.length ?? 0) > 0
  );
}

/**
 * The write's values with what Adminium decides added, or the same object
 * when it decides nothing. Throws the refusal a guest is given when a change
 * is too late to make online.
 */
export async function decideRow(
  rules: TableRules | null,
  action: WriteAction,
  values: Row,
  before: Row | null,
  context: DecideContext,
): Promise<Row> {
  if (rules === null || action === 'delete') return values;
  if (HISTORY.has(context.origin)) {
    // A file says nothing about the revision: a calendar ignores a number that goes down. An undo puts back what was stored.
    const brought = context.origin === 'import' ? withRevision(rules.booking, action, values) : values;
    return context.origin === 'import' && context.stamps === 'left-out' ? stampLeftOut(rules, action, brought, before, context) : brought;
  }
  // A strict stamp is the server's: what any writer sent for it is not theirs to say, and goes (a form sends back what it read).
  const own = withRevision(rules.booking, action, withoutStrictStamps(rules, values));
  if (action === 'update' && before === null) return own;
  let out = rules.timetable === undefined ? own : await fillTimetableRow(rules.timetable, action, own, before, { db: context.db, table: context.table, relations: context.relations ?? [], zone: context.zone ?? 'UTC', now: context.now, own: context.timetable === true });
  const late = lateRule(rules);
  if (action === 'update' && late !== undefined) out = await decideLate(late, out, before!, context);
  if (action === 'update' && (rules.states?.late?.length ?? 0) > 0) out = await decideStatesLate(rules, out, before!, context);
  // A move marked undo keeps the stamps of the state it returns to, and empties those marked clearOnBack of the one it leaves.
  const undo = action === 'update' ? undoMoveOf(rules.states, before, out) : null;
  // The opt-out mark is never fired by its own trigger (see OPT-OUT MARK).
  const stamps = decidedStamps(rules, undo, context);
  const worked = await momentStamps(stamps, action, out, before, context);
  const stamped = await workingDayStamps(stamps, action, stampRow(stamps.filter((stamp) => !isWorkingDays(stamp)), action, out, before, context, worked), before, context);
  const emptied = undo === null ? [] : (rules.stamps ?? []).filter((stamp) => emptiedByUndo(stamp, rules.states!.column, undo));
  let moved = emptied.length === 0 ? stamped : { ...stamped, ...Object.fromEntries(emptied.map((stamp) => [stamp.column, null])) };
  // And the further columns the move names (`clears`): a value the writer sent for one is left for the judge to refuse.
  // (A name the table lacks, stored before it was judged, is passed over rather than sent to the database.)
  const cleared = undo === null ? [] : clearedByUndo(rules.states!, undo).filter((column) => !has(moved, column) && context.table.columns.has(column));
  if (cleared.length > 0) moved = { ...moved, ...Object.fromEntries(cleared.map((column) => [column, null])) };
  // A code renewed by this change — judged last, so a column a stamp just set (the holder copied in on accept) sets it off too — in the same statement, so the old one stops at the commit.
  return markOptOut(rules, action, await renewCodes(rules.codes, action, moved, before, context), before, context);
}

/**
 * The stamps DECIDE works out on this write: the table's own, less those an
 * undo move keeps, the opt-out mark (never fired by its own trigger), and the
 * working-day stamps that wait for the formulas (`afterFormulas`).
 */
function decidedStamps(rules: TableRules, undo: ReturnType<typeof undoMoveOf>, context: DecideContext): ColumnStamp[] {
  const kept = undo === null ? (rules.stamps ?? []) : (rules.stamps ?? []).filter((stamp) => !keptByUndo(stamp, rules.states!.column, undo));
  return kept.filter((stamp) => stamp.column !== context.optOut?.column && !afterFormulas(rules, stamp));
}

/** The columns a stamp watches (its triggers), and a working-day stamp reads besides (its `from`, its `days`). */
function stampColumns(stamp: ColumnStamp): string[] {
  const watched = triggersOf(stamp).flatMap((trigger) => (trigger === 'create' ? [] : 'columns' in trigger ? trigger.columns : [trigger.column]));
  if (!isWorkingDays(stamp)) return watched;
  const rule = (stamp.set as { addWorkingDays: { from: string; days: string | number } }).addWorkingDays;
  return [...(rule.from === 'now' ? [] : [rule.from]), ...(typeof rule.days === 'string' ? [rule.days] : []), ...watched];
}

/** The stamps of `stamps` that fire, worked out as DECIDE works them out: moments, then the rest, then working days. */
async function fireStamps(stamps: readonly ColumnStamp[], action: WriteAction, values: Row, before: Row | null, context: DecideContext): Promise<Row> {
  const worked = await momentStamps(stamps, action, values, before, context);
  return workingDayStamps(stamps, action, stampRow(stamps.filter((stamp) => !isWorkingDays(stamp)), action, values, before, context, worked), before, context);
}

/**
 * Whether a stamp waits for the row's formulas: one that fires when a formula
 * changes (a lesson's `completed_at` when its `reached` turns 1: time on it
 * past a share of its length), or a working-day stamp that counts its days
 * (or from a moment) a formula works out — a print job's ready-by, in its
 * standard or express days plus a day for each change asked. The formulas are
 * worked out after DECIDE (and after the hooks), so such a stamp is worked
 * out once they are (`stampsAfterFormulas`): decided before them, it would
 * never see the formula move, and would count from no days at all on a
 * create, and from the stored days on a change.
 */
export function afterFormulas(rules: TableRules, stamp: ColumnStamp): boolean {
  if ((rules.formulas?.length ?? 0) === 0) return false;
  const formulas = new Set(rules.formulas!.map((formula) => formula.column));
  return stampColumns(stamp).some((column) => formulas.has(column));
}

/** Whether any of a table's stamps waits for its formulas: nothing else need be done after them. */
export function hasStampsAfterFormulas(rules: TableRules | null): boolean {
  return rules !== null && (rules.stamps ?? []).some((stamp) => afterFormulas(rules, stamp));
}

/**
 * STAMPS, AFTER THE FORMULAS: the stamps that wait for the row's formulas
 * (`afterFormulas`), worked out on the row as the formulas leave it — so a
 * formula turning a value fires its stamp, a create counts the days its
 * formulas work out, and a change that moves them (a change asked adds a
 * day) counts again. The same writes
 * as DECIDE: none for an import of history or an undo, nothing for an update
 * whose stored row is gone; a file a person brings in fills only what its
 * line leaves out. The same object when nothing fires.
 */
export async function stampsAfterFormulas(rules: TableRules | null, action: WriteAction, values: Row, before: Row | null, context: DecideContext): Promise<Row> {
  if (rules === null || action === 'delete' || !hasStampsAfterFormulas(rules)) return values;
  const leftOut = context.origin === 'import' && context.stamps === 'left-out';
  if (HISTORY.has(context.origin) && !leftOut) return values;
  if (action === 'update' && before === null) return values;
  const undo = action === 'update' && !leftOut ? undoMoveOf(rules.states, before, values) : null;
  const kept = undo === null ? (rules.stamps ?? []) : (rules.stamps ?? []).filter((stamp) => !keptByUndo(stamp, rules.states!.column, undo));
  const stamps = kept.filter((stamp) => afterFormulas(rules, stamp) && stamp.column !== context.optOut?.column && (!leftOut || empty(values[stamp.column])));
  return stamps.length === 0 ? values : fireStamps(stamps, action, values, before, context);
}

/**
 * STAMPS, AFTER A SETTLE: a row's totals added up again by a write to its
 * child rows (a proof asked to change, a lesson completed) move its formulas,
 * and a stamp that watches one of them (an enrolment's `completed_at` when
 * its `complete` turns 1), or a working-day stamp that reads one, is worked
 * out again, from the row as it was and as the settle left it. Only the
 * stamps that read or watch a column the settle moved; the columns it writes,
 * or none. Nothing for a write of history or an undo.
 */
export async function stampsAfterSettle(rules: TableRules | null, before: Row, after: Row, context: DecideContext): Promise<Row> {
  if (rules === null || HISTORY.has(context.origin)) return {};
  const moved: Row = {};
  for (const [column, value] of Object.entries(after)) if (!sameValue(before[column], value)) moved[column] = value;
  if (Object.keys(moved).length === 0) return {};
  const stamps = (rules.stamps ?? []).filter((stamp) => stamp.column !== context.optOut?.column && stampColumns(stamp).some((column) => has(moved, column)));
  if (stamps.length === 0) return {};
  const stamped = await fireStamps(stamps, 'update', moved, before, context);
  const out: Row = {};
  for (const stamp of stamps) if (has(stamped, stamp.column) && !sameValue(before[stamp.column], stamped[stamp.column])) out[stamp.column] = stamped[stamp.column];
  return out;
}

/** Two addresses, the same one: trimmed and in lower case. */
const sameAddress = (a: unknown, b: unknown) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

/** The opt-out mark, set by a staff save that showed the line, or carried from the row the person is made from (see OPT-OUT MARK). */
function markOptOut(rules: TableRules, action: WriteAction, values: Row, before: Row | null, context: DecideContext): Row {
  const optOut = context.optOut;
  if (optOut === undefined || context.origin !== 'dashboard' || context.actor?.kind !== 'user') return values;
  const stamp = (rules.stamps ?? []).find((one) => one.column === optOut.column);
  if (stamp === undefined || optOut.email === null) return values;
  // A line about mailing them is said where an address is taken: a row with none is not marked.
  const address = has(values, optOut.email) ? values[optOut.email] : before?.[optOut.email];
  if (empty(address)) return values;
  const spell = (at: Date) => renderNow({ logicalType: stamp.logicalType }, at) ?? instantFor(at);
  const carried = action === 'create' ? slotInstant(optOut.carried) : null;
  if (carried !== null) return { ...values, [stamp.column]: spell(carried) };
  if (!optOut.shown) return values;
  const taken = action === 'create' || (has(values, optOut.email) && !sameAddress(before?.[optOut.email], values[optOut.email]));
  return taken ? { ...values, [stamp.column]: spell(context.now) } : values;
}


/**
 * A LINE OF A FILE SOMEBODY BRINGS IN. A new row is made now, by them; a
 * stored row the file changes is changed now, by them. So each stamp that a
 * person's save would fire is written, as that person (a `user-id` is theirs,
 * a `byOrigin` word the staff side's), into a column the line leaves out or
 * empty. A value the line carries is kept, where a person's save would lose
 * it to the stamp: the day an old enquiry really came is the file's to say,
 * and whether its bringer may say it is the create limit's to judge
 * (`rbac/update-limits.ts`). Nothing else is decided: no late flag, no code
 * made anew, no undo move.
 */
async function stampLeftOut(rules: TableRules, action: WriteAction, values: Row, before: Row | null, context: DecideContext): Promise<Row> {
  // A strict stamp is never the file's to say: a line that carries one is refused, by the column, before anything is stamped.
  const carried = (rules.stamps ?? []).find((stamp) => stamp.strict === true && !empty(values[stamp.column]) && !(before !== null && sameValue(values[stamp.column], before[stamp.column])));
  if (carried !== undefined) {
    throw new ValidationFailedError(`${carried.column} is written by Adminium, never brought in from a file.`, { fields: { [carried.column]: { code: 'not-allowed' } }, column: carried.column });
  }
  if (action === 'update' && before === null) return values;
  // What a `requiredWhen` asks of the line, judged on the line as it was sent: no stamp fills it with today (a won deal brought in without its closed date is named, never dated by the import).
  const row = { ...(before ?? {}), ...values };
  const asked = new Set(
    (rules.checks ?? [])
      .filter((check) => check.requiredWhen !== undefined && requiredBy(check, has(row, check.requiredWhen.column) ? row[check.requiredWhen.column] : action === 'create' ? check.requiredWhenDefault : undefined))
      .map((check) => check.column),
  );
  // The opt-out mark is never a file's: no line stamps it (see OPT-OUT MARK).
  const stamps = (rules.stamps ?? []).filter((stamp) => empty(values[stamp.column]) && !asked.has(stamp.column) && stamp.column !== context.optOut?.column && !afterFormulas(rules, stamp));
  if (stamps.length === 0) return values;
  const stamped = stampRow(stamps.filter((stamp) => !isWorkingDays(stamp)), action, values, before, context, await momentStamps(stamps, action, values, before, context));
  return workingDayStamps(stamps, action, stamped, before, context);
}

/** The values without what a writer sent for a strict stamp's column; the same object when none was sent. */
function withoutStrictStamps(rules: TableRules, values: Row): Row {
  const strict = (rules.stamps ?? []).filter((stamp) => stamp.strict === true && has(values, stamp.column));
  if (strict.length === 0) return values;
  const out = { ...values };
  for (const stamp of strict) delete out[stamp.column];
  return out;
}

// ─── moments, read before the write ───────────────────────────────────────

/** The rows a row's links point at, read as they are (DECIDE holds nothing), by the link column. */
async function linkedRows(vias: readonly string[], row: Row, context: DecideContext): Promise<Map<string, Row | null>> {
  const out = new Map<string, Row | null>();
  for (const via of vias) {
    const value = row[via];
    const relation = (context.relations ?? []).find(
      (r) => r.through === null && r.from.tableId === context.table.id && r.from.columns.length === 1 && r.from.columns[0] === via && r.to.columns.length === 1,
    );
    if (value === null || value === undefined || relation === undefined) {
      out.set(via, null);
      continue;
    }
    const found = (await context.db
      .selectFrom(relation.to.tableId)
      .selectAll()
      .where((eb) => eb(context.db.dynamic.ref(relation.to.columns[0]!), '=', value))
      .executeTakeFirst()) as Row | undefined;
    out.set(via, found ?? null);
  }
  return out;
}

/** A moment context over a row as DECIDE sees it: its links read as they are, its settings read once. */
async function momentsFor(row: Row, vias: readonly string[], context: DecideContext, settings = momentSettings(context.db)): Promise<MomentContext> {
  return { table: context.table, row, linked: await linkedRows(vias, row, context), zone: context.zone ?? 'UTC', settings, db: context.db };
}

/**
 * The values of the stamps worked out from a moment that fire on this write —
 * now plus minutes or hours, a deadline, a moment of the row or a linked row —
 * by column, spelled as the column keeps a time. Null when there is no moment
 * (a setting that cannot be read, an empty column): the stamp writes empty.
 */
async function momentStamps(stamps: readonly ColumnStamp[], action: WriteAction, values: Row, before: Row | null, context: DecideContext): Promise<Map<string, unknown>> {
  const out = new Map<string, unknown>();
  const firing = stamps.filter((stamp) => typeof stamp.set === 'object' && ('addMinutes' in stamp.set || 'deadline' in stamp.set || 'moment' in stamp.set) && stampFires(stamp, action, values, before));
  if (firing.length === 0) return out;
  const row = { ...(before ?? {}), ...values };
  const settings = momentSettings(context.db);
  const spell = (stamp: ColumnStamp, at: Date | null) => (at === null ? null : (renderNow({ logicalType: stamp.logicalType }, at) ?? instantFor(at)));
  for (const stamp of firing) {
    const set = stamp.set as Exclude<ColumnStamp['set'], string>;
    if ('addMinutes' in set) {
      const moments = await momentsFor(row, momentVias(set.addMinutes.notAfter), context, settings);
      const shift = set.addMinutes.minutes !== undefined ? { minutes: set.addMinutes.minutes } : { hours: set.addMinutes.hours! };
      const first = await shifted(context.now, shift, 1, moments);
      // Never later than its cap, judged as a deadline's: a cap that cannot be found caps nothing.
      const cap = set.addMinutes.notAfter === undefined ? null : await momentOf(set.addMinutes.notAfter, moments);
      const at = first === null ? cap : cap === null ? first : new Date(Math.min(first.getTime(), cap.getTime()));
      out.set(stamp.column, spell(stamp, at));
    } else if ('deadline' in set) {
      const deadline = set.deadline;
      const moments = await momentsFor(row, momentVias(deadline.notAfter), context, settings);
      const days = typeof deadline.days === 'number' ? deadline.days : Number(await settings(deadline.days));
      const time = typeof deadline.time === 'string' ? deadline.time : await settings(deadline.time);
      const first =
        Number.isFinite(days) && days >= 0 && typeof time === 'string'
          ? wallOn(dayPlus(venueClock(context.now, context.zone ?? 'UTC').day, Math.trunc(days)), time, context.zone ?? 'UTC')
          : null;
      const cap = deadline.notAfter === undefined ? null : await momentOf(deadline.notAfter, moments);
      const at = first === null ? cap : cap === null ? first : new Date(Math.min(first.getTime(), cap.getTime()));
      out.set(stamp.column, spell(stamp, at));
    } else if ('moment' in set) {
      const moments = await momentsFor(row, momentVias(set.moment), context, settings);
      out.set(stamp.column, spell(stamp, await momentOf(set.moment, moments)));
    }
  }
  return out;
}

/**
 * A table's own late moves (`states.late`): a move to `to` from one of
 * `from`, made inside `within` before the moment — read from the row AS
 * STORED and its links as they are, so a guest's later arrival typed in the
 * same change does not move the window. In mode `flag` the flag is set when
 * late and taken out of the writer's values when not (it is Adminium's); in
 * mode `refuse` a guest (or, with `refuse: everyone`, anyone) is turned away.
 * The statement judges it again under the locks (`crud/states.ts`).
 */
async function decideStatesLate(rules: TableRules, values: Row, before: Row, context: DecideContext): Promise<Row> {
  const states = rules.states!;
  if (!has(values, states.column)) return values;
  const from = before[states.column] === null || before[states.column] === undefined ? states.initial : String(before[states.column]);
  const to = values[states.column] === null || values[states.column] === undefined ? null : String(values[states.column]);
  if (to === null || to === from) return values;
  const rule = lateRuleFor(states, from, to, { ...before, ...values });
  if (rule === undefined) {
    // A flag a rule sets is Adminium's: a move its `where` leaves out is not late, whatever was sent.
    const flags = (states.late ?? []).filter((late) => late.to === to && late.flag !== undefined && has(values, late.flag));
    if (flags.length === 0) return values;
    const out = { ...values };
    for (const late of flags) delete out[late.flag!];
    return out;
  }
  const verdict = await lateVerdict(rule, await momentsFor(before, momentVias(rule.moment), context), context.now);
  if (verdict.inside && refusedBy(rule, context.origin)) {
    throw new StateTooLate('It is too late to make this change.', { column: states.column, at: verdict.at?.toISOString() ?? null });
  }
  if (rule.mode !== 'flag' || rule.flag === undefined) return values;
  if (verdict.inside) return { ...values, [rule.flag]: yes(context.table, rule.flag) };
  if (!has(values, rule.flag)) return values;
  const out = { ...values };
  delete out[rule.flag];
  return out;
}

/** Every trigger of a stamp: one, or a list of up to three. */
function triggersOf(stamp: ColumnStamp): StampTrigger[] {
  return Array.isArray(stamp.on) ? stamp.on : [stamp.on];
}

const empty = (value: unknown) => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

/** Whether this write is the moment a stamp is for. */
export function stampFires(stamp: Pick<ColumnStamp, 'on'>, action: WriteAction, values: Row, before: Row | null): boolean {
  return triggersOf(stamp as ColumnStamp).some((trigger) => {
    if (trigger === 'create') return action === 'create';
    // Whenever one of the columns changes: a create sets them all.
    if ('columns' in trigger) return action === 'create' || trigger.columns.some((column) => has(values, column) && !sameValue(before?.[column], values[column]));
    const column = trigger.column;
    if (!has(values, column)) return false;
    // First filled: empty before (or a new row), a value now.
    if ('filled' in trigger) return !empty(values[column]) && (action === 'create' || empty(before?.[column]));
    if (!trigger.values.some((value) => sameValue(value, values[column]))) return false;
    // A create whose value is already one of them (a walk-in written as checked in) stamps too.
    return action === 'create' || !sameValue(before?.[column], values[column]);
  });
}

/** A date so many days after `day` (`YYYY-MM-DD`), on the calendar. */
function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** What a stamp writes for this writer, or undefined when it writes nothing. `row` is the row as it stands now. */
function stampValue(stamp: ColumnStamp, context: DecideContext, row: Row): unknown {
  const set = stamp.set;
  const guest = context.origin === 'public';
  const who = (field: 'user-name' | 'user-id') => (field === 'user-name' ? context.actor?.label : context.actor?.id) ?? undefined;
  /** What a stamp word means: the moment, the venue's date, the person (never a guest). */
  const word = (name: StampWord): unknown => {
    // A zone-less column keeps the server's wall clock, as a fill does; a text
    // one (a time SQLite was given as text) the instant.
    if (name === 'now') return renderNow({ logicalType: stamp.logicalType }, context.now) ?? instantFor(context.now);
    if (name === 'today') return venueClock(context.now, context.zone ?? 'UTC').day;
    return guest ? undefined : who(name);
  };
  if (typeof set === 'string') return word(set);
  if ('byOrigin' in set) {
    // A side's word that is itself a stamp word means what that stamp writes; any other is written as it is.
    const said = guest ? set.byOrigin.public : set.byOrigin.staff;
    return said !== undefined && isStampWord(said) ? word(said) : said;
  }
  if ('copy' in set) return row[set.copy] ?? null;
  if ('proved' in set) return provedNow(context, set.proved, row);
  if ('claim' in set) {
    if (guest) return context.claimed?.[set.claim] ?? undefined;
    return set.staff === undefined ? undefined : who(set.staff);
  }
  if ('addDays' in set) return daysAfter(stamp, set.addDays, row, context.table, context.zone ?? 'UTC');
  // A fingerprint is sealed later, over everything the write stored.
  return undefined;
}

/**
 * Whether the link `column` names the person this write proved: on a public write, the very row the door's verified
 * session claims through this table's entry; on a staff write, a signed-in user's own save (they name the customer on
 * their word, as a price rule takes it). An empty link proves nobody; a rule, an add-on and an API key prove nobody.
 */
function provedNow(context: DecideContext, column: string, row: Row): boolean {
  const link = row[column];
  if (link === null || link === undefined || link === '') return false;
  if (context.origin === 'public') {
    const proof = context.proved;
    return proof !== undefined && proof.table === context.table.id && proof.column === column && proof.link !== null && proof.link !== undefined && String(proof.link) === String(link);
  }
  const actor = context.actor;
  return context.origin !== 'automation' && context.origin !== 'import' && actor !== null && actor.kind === 'user' && actor.id !== null;
}

type AddDays = Extract<ColumnStamp['set'], { addDays: unknown }>['addDays'];

/** Whether a stamp counts its days from a moment, whose day is the venue's to say. */
export function countsFromMoment(stamp: ColumnStamp, table: ResolvedTable): boolean {
  if (typeof stamp.set !== 'object' || !('addDays' in stamp.set)) return false;
  const type = table.columns.get(stamp.set.addDays.date)?.logicalType;
  return type === 'timestamp' || type === 'timestamptz';
}

/** What an `addDays` stamp writes on `row`: null with no date to count from, undefined with no number of days. */
function daysAfter(stamp: ColumnStamp, rule: AddDays, row: Row, table: ResolvedTable, zone: string): unknown {
  const from = dayAtVenue(table.columns.get(rule.date)?.logicalType, row[rule.date], zone);
  if (from === null) return null;
  const { days, map } = rule;
  const count = typeof days === 'number' ? days : map !== undefined ? map[String(row[days])] : Number(row[days]);
  if (count === undefined || !Number.isFinite(count)) return undefined;
  // A number of days a calendar holds: a hundred years either way, never a date past the end of time.
  if (Math.abs(count) > MAX_DAYS) {
    throw new ValidationFailedError('Some values were refused.', {
      fields: { [typeof days === 'string' ? days : stamp.column]: { code: 'out-of-range' } },
      column: typeof days === 'string' ? days : stamp.column,
    });
  }
  return addDays(from, Math.trunc(count));
}

/**
 * FOLLOWED STAMPS (`stamp.follows`): the dates a follow works out again. A
 * followed copy (`crud/follow.ts`) writes Adminium's own columns and fires no
 * stamp; an `addDays` stamp that says `follows` is the one exception: when the
 * follow rewrites the date it counts from (`moved`), it is worked out again
 * from `row` (the row as the follow leaves it; `stored`, as it was), in the
 * same write, except on a row whose `unless` column is filled (a task already
 * done keeps its dates). A yes-or-no column is filled when it says yes. Empty
 * for a table with no such stamp: without the word, a follow is unchanged.
 * `zone` is asked only for a date counted from a moment.
 */
export async function followedStamps(rules: TableRules | null, table: ResolvedTable, stored: Row, row: Row, moved: readonly string[], zone: () => Promise<string | undefined>): Promise<Row> {
  const out: Row = {};
  for (const stamp of rules?.stamps ?? []) {
    if (stamp.follows === undefined || typeof stamp.set !== 'object' || !('addDays' in stamp.set)) continue;
    if (!moved.includes(stamp.set.addDays.date)) continue;
    const unless = stamp.follows.unless;
    if (unless !== undefined && filled(table, unless, row[unless])) continue;
    const value = daysAfter(stamp, stamp.set.addDays, row, table, (countsFromMoment(stamp, table) ? await zone() : undefined) ?? 'UTC');
    if (value === undefined) continue;
    const next = laterOf(stamp, value, stored);
    if (!sameValue(stored[stamp.column], next)) out[stamp.column] = next;
  }
  return out;
}

/** A stamp a follow works out again by itself: a moment of the row's own columns, fired when a copied one changes. */
function momentOfCopies(stamp: ColumnStamp, copied: readonly string[]): boolean {
  if (typeof stamp.set !== 'object' || !('moment' in stamp.set) || momentVias(stamp.set.moment).length > 0) return false;
  return triggersOf(stamp).some((trigger) => typeof trigger === 'object' && 'columns' in trigger && trigger.columns.some((column) => copied.includes(column)));
}

/** The columns {@link followedMoments} may write when a follow rewrites `copied`. */
export function followedMomentColumns(rules: TableRules | null, copied: readonly string[]): string[] {
  return (rules?.stamps ?? []).filter((stamp) => momentOfCopies(stamp, copied)).map((stamp) => stamp.column);
}

/**
 * The moments a follow works out again (the evening before a show, when its
 * doors move to another day): a stamp counted from a column of the row and
 * from nothing else, that fires whenever that column changes. A follow is
 * such a change, and the same column gives the same moment whoever writes
 * it. Every other stamp says when something was done, and stays.
 */
export async function followedMoments(
  rules: TableRules | null,
  table: ResolvedTable,
  stored: Row,
  next: Row,
  read: Pick<MomentContext, 'db' | 'zone' | 'settings'>,
): Promise<Row> {
  const out: Row = {};
  for (const stamp of rules?.stamps ?? []) {
    if (!momentOfCopies(stamp, Object.keys(next)) || !stampFires(stamp, 'update', next, stored)) continue;
    const at = await momentOf((stamp.set as { moment: Parameters<typeof momentOf>[0] }).moment, { ...read, table, row: { ...stored, ...next }, linked: new Map() });
    out[stamp.column] = at === null ? null : (renderNow({ logicalType: stamp.logicalType }, at) ?? instantFor(at));
  }
  return out;
}

/** Whether a column holds something: a yes-or-no column only when it says yes (a stored `0` or `false` is a no). */
function filled(table: ResolvedTable, column: string, value: unknown): boolean {
  if (table.columns.get(column)?.logicalType === 'boolean') return value === true || value === 1 || value === '1' || value === 't' || value === 'true';
  return !empty(value);
}

/** The words a stamp writes by meaning rather than as text. */
type StampWord = 'now' | 'today' | 'user-name' | 'user-id';

const STAMP_WORDS: ReadonlySet<string> = new Set<StampWord>(['now', 'today', 'user-name', 'user-id']);

function isStampWord(value: string): value is StampWord {
  return STAMP_WORDS.has(value);
}

/** A hundred years of days: more is no date anyone keeps. */
const MAX_DAYS = 36_600;

/**
 * Whether a stamp writes something for this writer. It writes nothing when
 * the writer is nobody (a guest, for a person's name), when a guest's
 * session names no row (`claim`), or when staff have a word of their own to
 * say (`byOrigin` with no staff word).
 */
export function stampYields(stamp: Pick<ColumnStamp, 'set'>, origin: WriteOrigin, claimed: Row | null): boolean {
  const set = stamp.set;
  const guest = origin === 'public';
  if (typeof set === 'string') return set === 'now' || set === 'today' || !guest;
  if ('byOrigin' in set) {
    const said = guest ? set.byOrigin.public : set.byOrigin.staff;
    // A guest is nobody: their side's person word gives nothing.
    return said !== undefined && !(guest && (said === 'user-name' || said === 'user-id'));
  }
  if ('claim' in set) return guest ? claimed?.[set.claim] !== undefined && claimed?.[set.claim] !== null : set.staff !== undefined;
  return !('hashOf' in set);
}

/** Whether a stamp that fired and gave nothing leaves the writer's own value: only staff's own word (`byOrigin` with no staff word). */
function writerSays(stamp: ColumnStamp, origin: WriteOrigin): boolean {
  const set = stamp.set;
  return typeof set === 'object' && 'byOrigin' in set && set.byOrigin.staff === undefined && origin !== 'public';
}

function stampRow(stamps: readonly ColumnStamp[], action: WriteAction, values: Row, before: Row | null, context: DecideContext, worked: ReadonlyMap<string, unknown> = new Map()): Row {
  let out: Row | null = null;
  // Dates worked out from another go last: they read what the stamps before them wrote.
  const ordered = [...stamps.filter((stamp) => !isAddDays(stamp)), ...stamps.filter(isAddDays)];
  for (const stamp of ordered) {
    if (!stampFires(stamp, action, values, before)) continue;
    const value = worked.has(stamp.column) ? worked.get(stamp.column) : stampValue(stamp, context, { ...(before ?? {}), ...(out ?? values) });
    if (value === undefined) {
      // Fired, and gave nothing: what the writer sent there is not taken for it — unless it is staff's own word.
      if (has(out ?? values, stamp.column) && !writerSays(stamp, context.origin)) {
        out ??= { ...values };
        delete out[stamp.column];
      }
      continue;
    }
    out ??= { ...values };
    out[stamp.column] = laterOf(stamp, value, before);
  }
  return out ?? values;
}

/** The instant a date or a moment stands for, to compare two of them; null for none. */
function timeOf(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const at = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(at) ? at : null;
}

/**
 * A stamp kept from moving earlier (`notEarlier`): the later of what it gives
 * and what the column holds — a ready-by told to the customer never comes
 * forward. An empty column, or a value that is no date, takes what it gives.
 */
function laterOf(stamp: ColumnStamp, value: unknown, before: Row | null): unknown {
  if (stamp.notEarlier !== true || before === null) return value;
  const held = timeOf(before[stamp.column]);
  const given = timeOf(value);
  return held !== null && given !== null && held > given ? before[stamp.column] : value;
}

const isAddDays = (stamp: ColumnStamp) => typeof stamp.set === 'object' && 'addDays' in stamp.set;

const isWorkingDays = (stamp: ColumnStamp) => typeof stamp.set === 'object' && 'addWorkingDays' in stamp.set;

/**
 * The `addWorkingDays` stamps that fire on this write, worked out last, from
 * the row as the other stamps leave it: its closures and its settings read
 * on the write's own handle (a quote reads what the save reads). The same
 * object when none fires.
 */
async function workingDayStamps(stamps: readonly ColumnStamp[], action: WriteAction, values: Row, before: Row | null, context: DecideContext): Promise<Row> {
  let out: Row | null = null;
  for (const stamp of stamps) {
    if (!isWorkingDays(stamp) || !stampFires(stamp, action, values, before)) continue;
    const rule = (stamp.set as { addWorkingDays: Parameters<typeof workingDaysValue>[0] }).addWorkingDays;
    const value = await workingDaysValue(rule, stamp.column, { ...(before ?? {}), ...(out ?? values) }, {
      db: context.db,
      zone: context.zone ?? 'UTC',
      now: context.now,
      settings: context.settings,
      fromIsDate: rule.from !== 'now' && context.table.columns.get(rule.from)?.logicalType === 'date',
    });
    if (value === undefined) {
      // Fired, and gave nothing (no number of days): what the writer sent there is not taken for it.
      if (has(out ?? values, stamp.column)) {
        out ??= { ...values };
        delete out[stamp.column];
      }
      continue;
    }
    out ??= { ...values };
    out[stamp.column] = laterOf(stamp, value, before);
  }
  return out ?? values;
}

async function decideLate(rule: TableBookingRule, values: Row, before: Row, context: DecideContext): Promise<Row> {
  const cancel = rule.cancel!;
  const held = slotInstant(before[rule.start]);
  if (held === null || !bookingCounts(rule, before)) return values;
  const hours = await numberOf(context.db, cancel.hours);
  if (hours === null || lateWindow({ moment: held, withinMs: hours * 3_600_000, now: context.now }) === 'outside') return values;
  const guest = context.origin === 'public';

  // Inside the window. A guest moving it is turned away, in either mode.
  const moved = has(values, rule.start) && slotInstant(values[rule.start])?.getTime() !== held.getTime();
  // Another person at the same time is a move too: a guest may not swap who they see inside the window.
  const swapped = has(values, rule.resource) && String(values[rule.resource] ?? '') !== String(before[rule.resource] ?? '');
  if (guest && (moved || swapped)) {
    throw new ConflictError('It is too late to change this online.', 'BOOKING_TOO_LATE', { column: rule.start });
  }

  const cancelling =
    has(values, cancel.when.column) && String(values[cancel.when.column]) === cancel.when.to && String(before[cancel.when.column]) !== cancel.when.to;
  if (!cancelling) return values;
  if (cancel.mode === 'refuse') {
    if (guest) throw new ConflictError('It is too late to cancel online.', 'BOOKING_TOO_LATE', { column: cancel.when.column });
    return values;
  }
  // `flag`: through, and marked late — a cancellation logged, never charged.
  return cancel.flag === undefined ? values : { ...values, [cancel.flag]: yes(context.table, cancel.flag) };
}
