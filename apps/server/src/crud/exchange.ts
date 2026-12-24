// SPDX-License-Identifier: MIT
/**
 * A MOVE THAT HANDS A VALUE OVER (`states.effects`, `exchange` and `hand`).
 *
 * A request to swap two shifts is approved, and in the same save the two
 * shifts change their people. This file says which rows such a move changes
 * and to what, judged on the rows as HELD:
 *
 *  - the rows are the ones this row's links name, each there, and two of them
 *    for an exchange;
 *  - each still holds what this row says it holds, and is in a state the
 *    effect takes. An approval made on an old screen, or the second of two
 *    approvals for one shift, finds another person there and is refused;
 *  - whoever makes the move could make each change themselves
 *    (`crud/mover.ts`): asked BEFORE what a row holds is compared, so a
 *    refusal tells nobody anything of a row out of their reach.
 *
 * The rows themselves are written by the write service, by the same steps as
 * any row an effect moves (`effectWriter`). Any refusal refuses the whole
 * save: neither the request nor a row of it changes.
 */
import { givingOf, isGiveEffect, type GiveEffect } from '@adminium/manifest';

import type { StateLink } from '../connections/effective-schema.js';
import { AppError } from '../errors.js';
import type { ResolvedTable } from './identifiers.js';
import type { Row } from './mask.js';
import { holds, stateLinkOf } from './state-conditions.js';
import { sameValue } from './write-values.js';

/** Why the rows of a give effect are not as the row that names them says. */
export type StaleReason = 'no-row' | 'same-row' | 'nobody-named' | 'same-value' | 'holds' | 'state';

/** The rows are no longer what the move was agreed on: nothing is changed. */
export class ExchangeStale extends AppError {
  override readonly name = 'ExchangeStale';
  constructor(message: string, details: { column: string; reason: StaleReason }) {
    super(409, 'EXCHANGE_STALE', message, details);
  }
}

/** Whoever makes the move may not change one of its rows. */
export class ExchangeForbidden extends AppError {
  override readonly name = 'ExchangeForbidden';
  constructor(message: string, details: { column: string; reason: 'no-update' | 'not-reached' }) {
    super(403, 'EXCHANGE_FORBIDDEN', message, details);
  }
}

/** One row a give effect changes. */
export interface GivenChange {
  link: StateLink;
  key: unknown;
  /** The row as held. */
  before: Row;
  /** What it gets. */
  values: Row;
  /** The state its own move goes to, when the effect makes one. */
  state?: string | undefined;
}

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';

/** The give effects a move of `row` (as the save leaves it) to `to` sets off. */
export function givesFor(table: ResolvedTable, row: Row, to: unknown): GiveEffect[] {
  return (table.table?.states?.effects ?? []).filter((effect): effect is GiveEffect => isGiveEffect(effect) && sameValue(effect.on.to, to) && (effect.where ?? []).every((condition) => holds(condition, row)));
}

/** Whether any move of the table hands a value over. */
export function handsOver(table: ResolvedTable): boolean {
  return (table.table?.states?.effects ?? []).some((effect) => isGiveEffect(effect));
}

/**
 * The rows one give effect changes, judged as held. `rowOf` answers the row a
 * link points at; `mayChange` refuses whoever may not make the change of it.
 */
export async function givenChanges(
  table: ResolvedTable,
  effect: GiveEffect,
  row: Row,
  rowOf: (link: StateLink, key: unknown) => Promise<Row | null> | Row | null,
  mayChange: (change: { link: StateLink; key: unknown; before: Row | null; values: Row }) => Promise<void>,
  statesColumnOf: (link: StateLink) => string | undefined,
): Promise<GivenChange[]> {
  const giving = givingOf(effect);
  const stale = (column: string, reason: StaleReason, message: string) => new ExchangeStale(`${message} Nothing was changed; look again.`, { column, reason });
  // What this row says, before any other row is looked at.
  const named = giving.rows.map((one) => {
    const link = stateLinkOf(table, one.via);
    if (link === undefined) throw new AppError(409, 'RECORD_LOCKED', `${table.name}.${one.via} no longer links another table, so what the move hands over cannot be.`, { column: one.via, unresolved: true });
    const key = row[one.via];
    if (empty(key)) throw stale(one.via, 'no-row', `This ${table.name} row names no row in ${one.via}.`);
    // A person the effect reads and the row does not name is a mistake, never "nobody": nobody is said by the effect itself (`null`).
    for (const column of [one.holds, one.gives]) if (column !== null && empty(row[column])) throw stale(column, 'nobody-named', `This ${table.name} row holds nothing in ${column}.`);
    const holding = one.holds === null ? null : row[one.holds];
    const given = one.gives === null ? null : row[one.gives];
    if (sameValue(holding, given)) throw stale(one.via, 'same-value', `Both sides of this ${table.name} row are the same.`);
    return { link, key, holding, given };
  });
  if (named.length === 2 && named[0]!.link.table === named[1]!.link.table && sameValue(named[0]!.key, named[1]!.key)) {
    throw stale(named[1]!.link.via, 'same-row', `This ${table.name} row names one row twice.`);
  }
  // Whoever makes the move, on every row, before anything of any of them is compared.
  const looked: { link: StateLink; key: unknown; holding: unknown; given: unknown; before: Row | null; values: Row }[] = [];
  for (const one of named) {
    const before = await rowOf(one.link, one.key);
    const state = Object.entries(giving.set ?? {})[0];
    const values: Row = { [giving.column]: one.given, ...(state === undefined || sameValue(before?.[state[0]], state[1]) ? {} : { [state[0]]: state[1] }) };
    await mayChange({ link: one.link, key: one.key, before, values });
    looked.push({ ...one, before, values });
  }
  return looked.map(({ link, key, holding, before, values }) => {
    if (before === null) throw stale(link.via, 'no-row', `The row ${table.name}.${link.via} names is gone.`);
    if (empty(holding) ? !empty(before[giving.column]) : !sameValue(before[giving.column], holding)) {
      throw stale(link.via, 'holds', `The row ${table.name}.${link.via} names no longer holds what this one says.`);
    }
    const column = statesColumnOf(link);
    if (giving.while !== undefined && (column === undefined || !giving.while.some((state) => sameValue(before[column], state)))) {
      throw stale(link.via, 'state', `The row ${table.name}.${link.via} names is in another state now.`);
    }
    const state = column === undefined || !Object.prototype.hasOwnProperty.call(values, column) ? undefined : String(values[column]);
    return { link, key, before, values, ...(state === undefined ? {} : { state }) };
  });
}
