// SPDX-License-Identifier: MIT
/**
 * THE BOOKING GATE. On a table with a booking rule, only the booking door
 * (`book/`) puts somebody in a place: under the person's lock and the class's,
 * with what pays for it. Any other writer — a person's create or change, a
 * bulk edit, a file, a rule, a key, project code, an effect — is refused by
 * name, or the locks would protect nothing. (An undo is refused for every
 * table that keeps states.)
 *
 * What goes on without the door, judged on the row as it is HELD and as it
 * will stand once its formulas are worked out:
 *  - a move from a place to a place (paid, came, missed) and out of one;
 *  - every column that is not the door's;
 * and never a change that makes a booking which gave everything back stand
 * again: its pack use is back, its money too, so the person would come for
 * nothing. They are booked again instead.
 *
 * An app's own sample and seed rows come in as they are.
 */
import { bookDecidedColumns, bookLimit, type Book } from '@adminium/manifest';

import type { EffectiveTable } from '../connections/effective-schema.js';
import { AppError } from '../errors.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { WriteContext } from '../crud/write-context.js';
import { sameStored } from '../memberships/gate.js';

const refuse = (message: string, table: string, details: Record<string, unknown> = {}): never => {
  throw new AppError(403, 'BOOK_DOOR_ONLY', message, { table, ...details });
};

/** Whether this write is the booking door's own, or an app's sample and seed rows. */
export const throughBookDoor = (context: Pick<WriteContext, 'origin' | 'stamps' | 'book'>): boolean => context.book !== undefined || (context.origin === 'import' && context.stamps !== 'left-out');

interface Gate {
  /** Null: the waiting list of such a rule, every column of which below is Adminium's. */
  rule: Book | null;
  takes: ReadonlySet<string>;
  /** The door's own columns, with who and what is booked. */
  columns: ReadonlySet<string>;
}
const GATES = new WeakMap<EffectiveTable, Gate | null>();

function gateOf(table: ResolvedTable): Gate | null {
  const effective = table.table;
  const rule = effective?.book;
  if (effective === undefined || (rule === undefined && effective.bookList === undefined)) return null;
  let gate = GATES.get(effective);
  if (gate === undefined && rule === undefined) {
    gate = { rule: null, takes: new Set(), columns: new Set(effective.bookList) };
    GATES.set(effective, gate);
  }
  if (gate === undefined && rule !== undefined) {
    const takes = bookLimit(effective.capacityRules as unknown, rule.session.column)?.takes ?? [];
    gate = { rule, takes: new Set(takes), columns: new Set([rule.session.column, rule.person.column, ...(rule.spot === undefined ? [] : [rule.spot.column]), ...bookDecidedColumns(rule)]) };
    GATES.set(effective, gate);
  }
  return gate ?? null;
}

/** A new booking made past the door. */
export function refuseBookedCreate(table: ResolvedTable): void {
  const gate = gateOf(table);
  if (gate === null) return;
  if (gate.rule === null) refuse('Somebody is put on a waiting list through booking, which looks at who it is for and whether the class is full.', table.id);
  refuse('A place is booked through booking, which looks at who it is for and what pays for it.', table.id);
}

/** A change of a booking past the door: `stored` as held, `after` as it will stand, `changed` the columns that really differ. */
export function refuseBookedChange(table: ResolvedTable, stored: Row, after: Row, changed: readonly string[]): void {
  const gate = gateOf(table);
  if (gate === null) return;
  const kept = changed.filter((column) => gate.columns.has(column));
  if (gate.rule === null) {
    if (kept.length > 0) refuse('Adminium moves the waiting list on: who is on it, their turn and what they were offered.', table.id, { columns: kept });
    return;
  }
  if (kept.length > 0) refuse('Who is booked, where, and what pays for it is changed through booking.', table.id, { columns: kept });
  const { rule, takes } = gate;
  const state = (row: Row) => String(row[rule.state.column]);
  if (changed.includes(rule.state.column) && takes.has(state(after)) && !takes.has(state(stored))) {
    refuse('Somebody is put back in a class through booking, which looks at who it is for and what pays for it.', table.id, { columns: [rule.state.column] });
  }
  const gave = (row: Row) => rule.returned.in.some((value) => String(value) === String(row[rule.returned.column]));
  if (gave(stored) && !gave(after)) refuse('What this booking took was given back. Book them again.', table.id, { columns: [rule.returned.column], reason: 'given-back' });
}

/** The columns of other tables that Adminium keeps for a booking rule (until when somebody is stopped, how much of a pack is used, how many spots a class has), by table id. */
const KEPT = new WeakMap<object, Map<string, Set<string>>>();
function keptIn(view: SnapshotView, table: string): ReadonlySet<string> | undefined {
  const model = view.model;
  if (model === undefined || model === null) return undefined;
  let found = KEPT.get(model);
  if (found === undefined) {
    found = new Map();
    const add = (id: string | undefined, column: string | undefined) => {
      if (id === undefined || column === undefined) return;
      found!.set(id, (found!.get(id) ?? new Set()).add(column));
    };
    for (const one of model.tables ?? []) {
      const rule = one.book;
      if (rule === undefined) continue;
      const named = (column: string) => model.relations.find((r) => r.through === null && r.from.tableId === one.id && r.from.columns.length === 1 && r.from.columns[0] === column)?.to.tableId;
      add(named(rule.person.column), rule.marks?.until);
      add(named(rule.session.column), rule.spot?.usable);
      add(rule.pack?.sold?.order.table, rule.pack?.sold?.order.used);
    }
    KEPT.set(model, found);
  }
  return found.get(table);
}

/** A write of such a column by anybody else: refused, unless it sends back what the row holds. */
export async function refuseBookKept(
  target: { view: SnapshotView; table: ResolvedTable },
  context: Pick<WriteContext, 'origin' | 'stamps' | 'book'>,
  rows: readonly { values: Row; stored: () => Promise<Row | null> }[],
): Promise<void> {
  const kept = keptIn(target.view, target.table.id);
  if (kept === undefined || throughBookDoor(context)) return;
  for (const { values, stored } of rows) {
    const sent = [...kept].filter((column) => Object.prototype.hasOwnProperty.call(values, column));
    if (sent.length === 0) continue;
    const row = await stored();
    const moved = sent.filter((column) => !sameStored(values[column] ?? null, row?.[column] ?? null) && !(row === null && (values[column] === null || values[column] === 0)));
    if (moved.length > 0) refuse('Adminium keeps this from the bookings.', target.table.id, { columns: moved });
  }
}
