// SPDX-License-Identifier: MIT
/**
 * A write's refusal, as a caller whose role reads a table only in part may be
 * told it.
 *
 * A write judges the row whole: its limits, its balances, its states, its
 * stamps. Their refusals repeat some of what was judged — a strict row's
 * `by` and `at` and its `show` columns, a full pool's key and what is left,
 * a balance, the moment a window closes at, a parent's state. For a caller
 * who may not read the column a value comes from, that value is left out of
 * the refusal; the code, the column's name and where it happened stay, so a
 * form still knows which field to mark. Nearly everyone reads every column,
 * and is told everything as before.
 *
 * A refusal's words repeat those values too ("This row is departed: …"), so
 * a refusal that left anything out is told in fixed words of its code, which
 * name nothing of the row. And a refusal about another row — a linked row an
 * effect moves (a room a stay moves into) — is judged against that row's
 * table as the caller reads it.
 *
 * A figure can come from another row than the one written: a payment is
 * refused by its invoice's balance, a ticket by its event's size, a line by
 * its order's state. It is judged on the table and the row that hold it
 * (`refusal-table.ts`), never on a column of the same name in the table
 * written; where nobody said which row that is, a balance is left out.
 */
import { AppError } from '../../errors.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { figureSourcesOf, refusalAbout, refusalTableOf, type RefusalSource } from '../../crud/refusal-table.js';
import { strictSources } from '../../crud/state-conditions.js';
import { stringsOf } from '../../crud/read-view.js';
import type { RowLimitContext } from '../../crud/row-limit.js';
import { rowTestOf } from '../../crud/row-limit-context.js';
import { reachedKeys } from '../../crud/row-writes.js';
import type { Db } from '../../crud/capacity/count.js';

/** What a refusal may always say: where it happened and which rule, never a value of the row. */
const STRUCTURAL: ReadonlySet<string> = new Set([
  'column',
  'columns',
  'rule',
  'kind',
  'row',
  'reason',
  'relation',
  'under',
  'path',
  'child',
  'index',
  'retry',
  'requires',
  'create',
  'unresolved',
  'bound',
  'effect',
  'on',
  'table',
  'parent',
  'fields',
  'code',
  'constraint',
]);

const TIMED: ReadonlySet<string> = new Set(['STATE_MOVE_REFUSED', 'STATE_TOO_LATE', 'WRITE_WINDOW_CLOSED', 'CAPACITY_TOO_LATE']);

/** Refusals about a row's state: a lock, a delete, a move. */
const stateRefusal = (code: string): boolean => code.startsWith('STATE_') || code === 'RECORD_LOCKED' || code === 'DELETE_REFUSED' || code === 'PAYMENT_IN_FLIGHT';

/** Where a refusal happened: all that is told of one about a row the caller may not read. */
const PLACE = ['column', 'effect', 'retry', 'relation', 'row', 'under', 'id'] as const;

/** What a row's state is told by, in a state refusal's details. */
const STATE_VALUES = ['state', 'from', 'to', 'named'] as const;

/** A refusal told without its values: fixed words per code, naming nothing of the row. */
const TOLD: Readonly<Record<string, string>> = {
  BALANCE_EXCEEDED: 'That is more than the balance.',
  FOLLOW_TOO_MANY: 'Too many rows follow what is changed here for one save, so nothing was changed. Change it in smaller steps.',
  RECORD_LOCKED: 'This row cannot be changed now.',
  DELETE_REFUSED: 'This row cannot be deleted now.',
  STATE_MOVE_REFUSED: 'This move cannot be made now.',
  STATE_TOO_LATE: 'It is too late for this move.',
  STATE_DATE_PASSED: 'It is too late for this move.',
  PAYMENT_IN_FLIGHT: 'A payment for this row is on its way. Wait for it to settle.',
  STATE_UNCHANGED: 'This row holds that already.',
  WRITE_WINDOW_CLOSED: 'This change can no longer be made.',
};

function toldWithout(code: string): string {
  return TOLD[code] ?? (code.startsWith('CAPACITY_') ? 'There is no room for this now.' : 'This write was refused.');
}

/** Every column the caller's view hides, on any table: a rule may read one through a link. */
function hiddenAnywhere(view: SnapshotView): Set<string> {
  const out = new Set<string>();
  for (const model of view.model.tables) {
    const table = view.linkTable(model.id);
    for (const column of table?.columns.values() ?? []) if (column.unreadable === true) out.add(column.name);
  }
  return out;
}

/**
 * The refusal as the caller may read it: the same error when their view
 * hides nothing, else a copy whose details leave out every value read from a
 * column they may not read, and whose words then name none either. `written`
 * is the table written, as the caller's view reads it; a refusal marked as
 * about another table is judged against that one. `unseen`: the caller may
 * not read a row the refusal's figure was read from ({@link tellRefusal}).
 */
function scrubRefusal(error: AppError, view: SnapshotView, written: ResolvedTable, unseen: boolean): AppError {
  const details = error.details;
  if (typeof details !== 'object' || details === null || Array.isArray(details)) return error;
  const hidden = (at: ResolvedTable | null | undefined, column: unknown): boolean => typeof column === 'string' && at?.columns.get(column)?.unreadable === true;
  const tableNamed = (name: string): ResolvedTable | null => {
    try {
      return view.table(name);
    } catch {
      return null;
    }
  };
  // A refusal about another row (an effect's): judged as the caller reads that row's table; one it cannot resolve tells nothing.
  const about = refusalTableOf(error);
  const table = about === undefined ? written : tableNamed(about);
  if (table === null) return new AppError(error.statusCode, error.code, toldWithout(error.code), pick(details as Record<string, unknown>, PLACE));
  const out: Record<string, unknown> = { ...(details as Record<string, unknown>) };
  // A balance's column is a column of the row that keeps it: judged on that table below, never by its name on this one.
  const kept = error.code === 'BALANCE_EXCEEDED' ? figureSourcesOf(error)?.[0] : undefined;
  const keeper = kept === undefined ? null : tableNamed(kept.table);
  // A value keyed by its column (a strict row's `show`).
  if (error.code !== 'BALANCE_EXCEEDED') for (const key of Object.keys(out)) if (hidden(table, key)) delete out[key];
  // A refusal about a hidden column says which column, and nothing it holds.
  if (hidden(error.code === 'BALANCE_EXCEEDED' ? keeper : table, out['column']) || hidden(table, out['via'])) {
    for (const key of Object.keys(out)) if (!STRUCTURAL.has(key)) delete out[key];
  }
  const everywhere = hiddenAnywhere(view);
  const reads = (rule: unknown) => [...stringsOf(rule)].some((name) => everywhere.has(name));
  // When and by whom a strict row got to its state: the stamp columns it is read from.
  const states = table.table?.states;
  if (error.code === 'STATE_UNCHANGED' && states !== undefined) {
    const sources = strictSources(table, states, out['state']);
    if (sources.at === undefined || hidden(table, sources.at)) delete out['at'];
    if (sources.by === undefined || hidden(table, sources.by)) delete out['by'];
  }
  // A full pool: its key and what is left are read from the rule's columns (its dates, its link, its size).
  if (error.code.startsWith('CAPACITY_') && (unseen || reads([table.table?.capacity, table.table?.capacityRules]))) {
    delete out['pool'];
    delete out['left'];
    delete out['at'];
  }
  // The last day of a move is the date column's: a caller who may not read it is told the column, never the day.
  if (error.code === 'STATE_DATE_PASSED' && hidden(table, out['date'])) delete out['until'];
  // A moment a move or a window waits for is read from the row's (or a linked row's) columns.
  if (TIMED.has(error.code) && (unseen || reads([states, table.table?.stateParents]))) {
    delete out['at'];
    delete out['rowAt'];
  }
  // A parent's state, when the caller may not read the parent's state column.
  let parentHidden = false;
  if (typeof out['parent'] === 'string') {
    const parent = tableNamed(out['parent']);
    parentHidden = unseen || parent === null || hidden(parent, parent.table?.states?.column);
    if (parentHidden) delete out['state'];
  }
  // The row's own state (a lock, a delete, a move), when the caller may not read the state column.
  const stateHidden = stateRefusal(error.code) && out['parent'] === undefined && states !== undefined && hidden(table, states.column);
  if (stateHidden) for (const key of STATE_VALUES) delete out[key];
  // A balance: told to whoever reads the row that keeps it. One nobody said the row of is not told.
  if (error.code === 'BALANCE_EXCEEDED' && (unseen || keeper === null)) delete out['balance'];
  // What can still be given back is worked out from the order and what was paid on it. Its words are fixed, and name nothing.
  if (error.code === 'ADJUST_REFUSED' && unseen && 'max' in out) {
    delete out['max'];
    return new AppError(error.statusCode, error.code, error.message, out);
  }
  // Words that may repeat what was left out are told as fixed words of the code.
  const left = Object.keys(details as Record<string, unknown>).some((key) => !(key in out));
  if (!left && !stateHidden && !parentHidden) return error;
  const message = left || stateHidden || (parentHidden && stateRefusal(error.code)) ? toldWithout(error.code) : error.message;
  return new AppError(error.statusCode, error.code, message, out);
}

/**
 * A refusal about another row than the one written — the row an effect moves,
 * the parent a new child moves (`moveOnCreate`) — as it is told to a caller
 * whose role does not read that row's table at all: fixed words of its code,
 * and where it happened, never the row's state or what its move waits for.
 */
function scrubUnreadRefusal(error: AppError): AppError {
  const details = error.details;
  const kept = typeof details === 'object' && details !== null && !Array.isArray(details) ? pick(details as Record<string, unknown>, PLACE) : {};
  return new AppError(error.statusCode, error.code, toldWithout(error.code), kept);
}

function pick(details: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(keys.filter((key) => key in details).map((key) => [key, details[key]]));
}

/** Who a refusal is told to: how they read the connection, and which tables and rows of it. */
export interface RefusalReader {
  view: SnapshotView;
  /** Whether their role reads a table at all. */
  reads: (tableId: string) => boolean;
  /** Which rows they reach (null: every row of what they read), and where to look. */
  rows: RowLimitContext | null;
  db: Db;
}

/** Whether they read every one of these rows. A table or a row that cannot be found, or looked for, is not read. */
async function readsAll(reader: RefusalReader, sources: readonly RefusalSource[]): Promise<boolean> {
  for (const source of sources) {
    const table = reader.view.model.tables.find((one) => one.id === source.table || one.name === source.table);
    if (table === undefined || !reader.reads(table.id)) return false;
    if ((source.columns ?? []).length > 0) {
      const read = reader.view.linkTable(table.id);
      if (read === null || source.columns!.some((column) => read.columns.get(column)?.unreadable === true)) return false;
    }
    if (source.row === undefined || rowTestOf(reader.rows, table.id, 'read') === null) continue;
    const { column, value } = source.row;
    const values = Array.isArray(value) ? (value as unknown[]) : [value];
    if (values.some((one) => one === null || one === undefined)) return false;
    if (values.length === 0) continue;
    const reached = await reachedKeys(reader.rows, reader.db, table.id, column, values).catch(() => new Set<string>());
    if (reached.size < new Set(values.map(String)).size) return false;
  }
  return true;
}

/**
 * A write's refusal as this caller may be told it: what it says of a row
 * they may not read — by its table, its column or the row itself — left out,
 * and told in words that name none of it. The same error when there is
 * nothing to leave out. `written` is the table written, as their view reads it.
 */
export async function tellRefusal(error: AppError, reader: RefusalReader, written: ResolvedTable): Promise<AppError> {
  const about = refusalAbout(error);
  if (about !== undefined && !(await readsAll(reader, [about]))) return scrubUnreadRefusal(error);
  const sources = figureSourcesOf(error);
  const unseen = sources !== undefined && !(await readsAll(reader, sources));
  if (!unseen && !reader.view.readLimited) return error;
  return scrubRefusal(error, reader.view, written, unseen);
}
