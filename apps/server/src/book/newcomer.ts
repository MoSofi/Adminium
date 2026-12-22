// SPDX-License-Identifier: MIT
/**
 * AN INTRO OFFER IS FOR NEWCOMERS, ONCE (`book.newcomer`). A line
 * marked as one (a pack "for your first three classes") is sold to somebody
 * who has bought nothing before and never been: no earlier line in an order
 * that counts, and no row the rule names (a booking that stood, a membership).
 *
 * Judged where the sale is written, whoever writes it: a page, the desk, an
 * import. Every sale to a person takes that person's lock — the one a booking
 * of theirs takes — so two tabs cannot both be the first, nor a booking and a
 * sale beside it. For whom it is: the line's own person, else the buyer.
 *
 * Staff may sell one all the same, with a reason kept on the line. A page
 * never can: a reason it sends is not read.
 *
 * It is sold with its order, in one save, and stays what it was: a line made
 * alone, or changed into one, is refused by name.
 */
import type { Dialect } from '@adminium/engine';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { NamedLock } from '../crud/capacity/locks.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { WriteContext } from '../crud/write-context.js';
import { sameValue } from '../crud/write-values.js';
import { ValidationFailedError } from '../errors.js';
import { conditionFilter, holdsAll, rowsOf } from '../public-api/enrol.js';

type Db = Kysely<SourceDatabase>;
type Target = { connectionId: string; view: SnapshotView; table: ResolvedTable; dialect: Dialect };

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';
const key = (value: unknown): string | null => (empty(value) ? null : String(value));

const refuse = (table: ResolvedTable, code: 'newcomers-only' | 'needs-sign-in' | 'sold-with-order', message: string): never => {
  throw new ValidationFailedError(message, { fields: { [table.table.newcomer!.rule.column]: { code } } });
};

/** Whether a row is a line sold to newcomers alone. */
export const isIntro = (table: ResolvedTable, row: Row): boolean => {
  const rule = table.table?.newcomer?.rule;
  return rule !== undefined && holdsAll(row, [{ column: rule.when.column, in: rule.when.in }]);
};

/** For whom a line is: its own person, else its order's buyer. */
const forWhom = (table: ResolvedTable, line: Row, order: Row | null): string | null => {
  const { rule } = table.table.newcomer!;
  return key(line[rule.for]) ?? key(order?.[rule.order.buyer]);
};

const lockOf = (target: Pick<Target, 'connectionId' | 'table'>, person: string): NamedLock => ({ name: `${target.connectionId}|${target.table.table.newcomer!.bookings}|book|person|${person}`, busy: 'CAPACITY_BUSY' });

/** The locks of everybody something is sold to in a save: taken with its others, in the one sorted call. */
export function saleLocks(rows: readonly { target: Pick<Target, 'connectionId' | 'table'>; row: Row; parent: Row | null }[]): NamedLock[] {
  const out = new Map<string, NamedLock>();
  for (const { target, row, parent } of rows) {
    if (target.table.table?.newcomer === undefined) continue;
    const person = forWhom(target.table, row, parent);
    if (person === null) continue;
    const lock = lockOf(target, person);
    out.set(lock.name, lock);
  }
  return [...out.values()];
}

/** Whether somebody has bought or been before: what an intro offer turns on, and what a page may say beforehand. */
export async function isNewcomer(at: { view: SnapshotView; dialect: Dialect; lines: ResolvedTable }, db: Db, person: string, sale?: { order: unknown }): Promise<boolean> {
  const { rule } = at.lines.table.newcomer!;
  const orders = at.view.table(rule.order.table);
  const orderKey = orders.primaryKey[0] ?? 'id';
  const l = (column: string) => sql.ref(`l.${column}`);
  const o = (column: string) => sql.ref(`o.${column}`);
  const rows = (
    await sql<Row>`select l.*, ${o(orderKey)} as sale_order from ${sql.table(at.lines.id)} as l inner join ${sql.table(orders.id)} as o on ${l(rule.order.column)} = ${o(orderKey)}
      where (${l(rule.for)} = ${person} or (${l(rule.for)} is null and ${o(rule.order.buyer)} = ${person})) and ${o(rule.counts.column)} in (${sql.join([...rule.counts.in])}) limit 200`.execute(db)
  ).rows;
  // Beside it in the same order an ordinary pack is no earlier one; a second intro offer is one too many.
  if (rows.some((row) => holdsAll(row, rule.lines) && (sale === undefined || String(row['sale_order']) !== String(sale.order) || isIntro(at.lines, row)))) return false;
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  for (const one of rule.before) {
    if ((await rowsOf(store, at.view.table(one.table), [{ column: one.person, op: 'eq', value: person as never }, ...(one.where ?? []).map(conditionFilter)], 1)).length > 0) return false;
  }
  return true;
}

/** A line judged as it is written with its order, under its person's lock. */
export async function judgeSale(target: Target, db: Db, line: Row, order: Row, named: { locked: boolean; context: Pick<WriteContext, 'origin' | 'stamps'>; sent: Row; parentSent: Row | null }): Promise<void> {
  const { table } = target;
  if (table.table?.newcomer === undefined || !isIntro(table, line)) return;
  // An app's own sample and seed rows say what happened.
  if (named.context.origin === 'undo' || (named.context.origin === 'import' && named.context.stamps !== 'left-out')) return;
  const { rule } = table.table.newcomer;
  if (named.context.origin !== 'public' && !empty(line[rule.reason])) return;
  const person = forWhom(table, line, order);
  // Somebody known by an address they typed is not known to be new; and nobody's lock was taken for them.
  if (person === null || (named.locked && forWhom(table, named.sent, named.parentSent) !== person)) refuse(table, 'needs-sign-in', 'An intro offer is for somebody who has signed in.');
  const orderKey = target.view.table(rule.order.table).primaryKey[0] ?? 'id';
  if (!(await isNewcomer({ view: target.view, dialect: target.dialect, lines: table }, db, person!, { order: order[orderKey] }))) refuse(table, 'newcomers-only', 'This offer is for somebody new.');
}

/** A line made without its order, or changed into an intro offer or to somebody else: refused. */
export function refuseSoldAlone(table: ResolvedTable, action: 'create' | 'update', values: Row, stored: Row | null, context: Pick<WriteContext, 'origin' | 'stamps'>): void {
  const marked = table.table?.newcomer;
  // (An undo puts back what was sold.)
  if (marked === undefined || context.origin === 'undo' || (context.origin === 'import' && context.stamps !== 'left-out')) return;
  const { rule } = marked;
  const after = { ...(stored ?? {}), ...values };
  if (!isIntro(table, after)) return;
  if (action === 'update' && [rule.when.column, rule.for, rule.order.column].every((column) => !(column in values) || sameValue(values[column] ?? null, stored?.[column] ?? null))) return;
  refuse(table, 'sold-with-order', 'An intro offer is sold with its order, in one save.');
}
