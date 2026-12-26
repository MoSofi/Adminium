// SPDX-License-Identifier: MIT
/**
 * An effect that puts a value on the rows a move is about
 * (`states.effects`, `exchange` and `hand`): two people swap their shifts,
 * somebody takes a free one, somebody lets one go — all in the save that
 * approves the request.
 *
 * ```json
 * "effects": [
 *   { "on": { "to": "approved" }, "where": [{ "column": "kind", "eq": "swap" }],
 *     "exchange": { "column": "member_id", "while": ["assigned"],
 *       "between": [{ "via": "shift_id", "holds": "from_member" }, { "via": "other_shift_id", "holds": "to_member" }] } },
 *   { "on": { "to": "approved" }, "where": [{ "column": "kind", "eq": "take" }],
 *     "hand": { "via": "shift_id", "column": "member_id", "holds": null, "gives": "from_member",
 *       "while": ["open"], "set": { "state": "assigned" } } }
 * ]
 * ```
 *
 * - `where`: the effect is made only while the row, as the save leaves it,
 *   meets these.
 * - `exchange`: the two rows the links point at change what they hold in
 *   `column`. `hand`: the one row gets the value of this row's `gives`
 *   column, or nothing (`gives: null`), and may make one of its own listed
 *   moves with it (`set`).
 * - `holds` names the column of this row that says what the other row holds
 *   NOW (`null`: nothing). It is read again with the rows held. A row that
 *   holds something else, or is not in one of `while`, refuses the whole save
 *   (`EXCHANGE_STALE`): nobody is moved on an old screen.
 * - Whoever makes the move needs the update of every row it changes, within
 *   the rows and the columns their role gives them. Setting an effect off is
 *   no way round a limit.
 *
 * Who may ask, agree and approve is not said here: a column's own `changes`
 * say it (`change-guards.ts`).
 */
import { z } from 'zod';

import { refSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';
import { effectSetSchema, stateConditionSchema, stateName, type StateCondition } from './state-condition.js';

const onMove = z.object({ to: stateName }).strict();
const whereAll = z.array(stateConditionSchema).min(1).max(4).optional();
const whileStates = z.array(stateName).min(1).max(16).optional();
const side = z.object({ via: refSchema, holds: refSchema }).strict();

/** Two rows change what they hold in one column. */
export const exchangeEffectSchema = z
  .object({
    on: onMove,
    where: whereAll,
    exchange: z.object({ column: refSchema, between: z.tuple([side, side]), while: whileStates }).strict(),
  })
  .strict();
export type ExchangeEffect = z.infer<typeof exchangeEffectSchema>;

/** One row gets a value this row holds, or loses the one it has. */
export const handEffectSchema = z
  .object({
    on: onMove,
    where: whereAll,
    hand: z
      .object({
        via: refSchema,
        column: refSchema,
        /** This row's column that says what the other row holds now; `null`: it holds nothing. */
        holds: refSchema.nullable(),
        /** This row's column with the value the other row gets; `null`: its column is emptied. */
        gives: refSchema.nullable(),
        while: whileStates,
        set: effectSetSchema.optional(),
      })
      .strict()
      .refine((hand) => hand.holds !== hand.gives, { message: 'what the row holds and what it gets are the same, so nothing would change' }),
  })
  .strict();
export type HandEffect = z.infer<typeof handEffectSchema>;

export type GiveEffect = ExchangeEffect | HandEffect;

/** Whether an effect puts a value on the rows it is about, rather than moving a row to a state. */
export function isGiveEffect(effect: object): effect is GiveEffect {
  return 'exchange' in effect || 'hand' in effect;
}

/** One row a give effect changes: its link, what it must hold, and what it gets. A `null` name is "nothing". */
export interface GivenRow {
  via: string;
  holds: string | null;
  gives: string | null;
}

/** A give effect as both forms are run: the column, its rows, and what each needs. */
export interface Giving {
  column: string;
  rows: GivenRow[];
  while?: readonly string[] | undefined;
  set?: Readonly<Record<string, string>> | undefined;
}

/** Both forms in one shape: an exchange is two rows, each getting what the other holds. */
export function givingOf(effect: GiveEffect): Giving {
  if ('hand' in effect) {
    const { via, column, holds, gives, set } = effect.hand;
    return { column, rows: [{ via, holds, gives }], while: effect.hand.while, set };
  }
  const [one, other] = effect.exchange.between;
  return {
    column: effect.exchange.column,
    rows: [
      { via: one.via, holds: one.holds, gives: other.holds },
      { via: other.via, holds: other.holds, gives: one.holds },
    ],
    while: effect.exchange.while,
  };
}

/** The links a give effect reads its rows through. */
export function giveVias(effect: GiveEffect): string[] {
  return givingOf(effect).rows.map((row) => row.via);
}

type Path = (string | number)[];
type At = (...rest: (string | number)[]) => Path;

/** What a give effect's checks need of the states they are made in (`states.ts`). */
export interface GiveAround<C extends ColumnShape> {
  /** The table whose move sets the effect off. */
  table: string;
  index: TableIndex<C>;
  /** The table a link of this one points at, or undefined with the issue said. */
  linkTarget: (via: string, path: Path) => string | undefined;
  conditionIssues: (condition: StateCondition, path: Path) => ReferenceIssue[];
  /** The other table's states: the column, and the states its rows may be in. */
  statesOf: (table: string) => { column: string; moves: Readonly<Record<string, readonly unknown[]>> } | undefined;
  /** Whether a set of columns, or one column, is unique on a table. */
  uniqueOn: (table: string, column: string) => boolean;
  /** What is wrong with the move `set` makes of a row of `target`. */
  moveIssues: (target: string, set: Record<string, string>, here: At) => void;
  /** What is wrong with changing a row of `target` inside this write. */
  targetIssues: (target: string, path: Path, column: string, sets: readonly string[]) => void;
}

/** Two columns that hold the same kind of value: a link to the same table, or the same type. */
function alike(a: ColumnShape, b: ColumnShape): boolean {
  return a.type === b.type && a.references === b.references;
}

/** Everything wrong with one give effect. `here` says where it is. */
export function giveEffectIssues<C extends ColumnShape>(effect: GiveEffect, around: GiveAround<C>, here: At): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const { table, index } = around;
  const hand = 'hand' in effect;
  const form = hand ? 'hand' : 'exchange';
  const giving = givingOf(effect);
  /** Where a row's part is written: beside the column of a hand, or in one side of an exchange. */
  const part = (r: number, name: string): Path => (hand ? here('hand', name) : here('exchange', 'between', r, name));
  (effect.where ?? []).forEach((condition, w) => out.push(...around.conditionIssues(condition, here('where', w))));

  const targets = giving.rows.map((row, r) => around.linkTarget(row.via, part(r, 'via')));
  const target = targets[0];
  if (target === undefined || targets.some((one) => one === undefined)) return out;
  if (targets.some((one) => one !== target)) {
    out.push({ path: here('exchange', 'between'), message: `an exchange is between two rows of one table, not of "${targets.join('" and "')}"` });
    return out;
  }
  if (!hand && giving.rows[0]!.via === giving.rows[1]!.via) out.push({ path: part(1, 'via'), message: 'an exchange is between two rows, so it needs two links' });
  if (!hand && giving.rows[0]!.holds === giving.rows[1]!.holds) out.push({ path: part(1, 'holds'), message: 'both rows would hold the same, so nothing would be exchanged' });
  if (target === table) {
    out.push({ path: part(0, 'via'), message: `"${table}" rows cannot change each other as they move: the rows are of another table` });
    return out;
  }

  const states = around.statesOf(target);
  const column = index.column(target, giving.column);
  const at = here(form, 'column');
  if (column === undefined) out.push({ path: at, message: `"${target}" has no column "${giving.column}"` });
  else if (column.role === 'pk') out.push({ path: at, message: `"${target}.${giving.column}" is the key, which never changes` });
  else if (states?.column === giving.column) out.push({ path: at, message: `"${target}" moves by "${giving.column}": a state is moved with "set", never handed over` });
  else {
    if (giving.rows.some((row) => row.gives === null || row.holds === null) && column.nullable !== true) out.push({ path: at, message: `"${target}.${giving.column}" is never empty, so it cannot be emptied or found empty` });
    // Two rows are written one after the other: for a moment both would hold the first value.
    if (!hand && around.uniqueOn(target, giving.column)) out.push({ path: at, message: `"${target}.${giving.column}" is part of a unique key, which two rows cannot change between them in one save` });
    const names = new Map<string, Path>();
    giving.rows.forEach((row, r) => {
      if (row.holds !== null) names.set(row.holds, part(r, 'holds'));
      if (hand && row.gives !== null) names.set(row.gives, part(r, 'gives'));
    });
    for (const [name, path] of names) {
      const own = index.column(table, name);
      if (own === undefined) out.push({ path, message: `"${table}" has no column "${name}"` });
      else if (!alike(own, column)) out.push({ path, message: `"${table}.${name}" does not hold what "${target}.${giving.column}" holds` });
    }
  }

  if (states === undefined) {
    if (giving.while !== undefined) out.push({ path: here(form, 'while'), message: `"${target}" declares no states, so its rows are in none` });
    if (giving.set !== undefined) out.push({ path: here('hand', 'set'), message: `"${target}" declares no states, so its rows have no moves to make` });
  } else {
    const values = index.column(target, states.column)?.enum;
    (giving.while ?? []).forEach((state, s) => {
      if (values !== undefined && !values.includes(state)) out.push({ path: here(form, 'while', s), message: `"${state}" is not a value of "${target}.${states.column}"` });
    });
    if (giving.set !== undefined) around.moveIssues(target, giving.set, (...rest) => here('hand', ...rest));
  }
  around.targetIssues(target, part(0, 'via'), giving.column, Object.values(giving.set ?? {}));
  return out;
}

/**
 * A column another rule already writes is nobody's to hand over: the rule
 * would write it back. Asked once every table's decided columns are known.
 */
export function givenDecidedIssues(
  tables: readonly { ref: string; columns: readonly ColumnShape[]; states?: { effects?: readonly object[] | undefined } | undefined }[],
  decided: (table: string, column: string) => boolean,
): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  tables.forEach((table, t) => {
    (table.states?.effects ?? []).forEach((effect, e) => {
      if (!isGiveEffect(effect)) return;
      const { column, rows } = givingOf(effect);
      const target = table.columns.find((candidate) => candidate.ref === rows[0]?.via)?.references;
      if (target === undefined || !decided(target, column)) return;
      out.push({ path: ['requiredSchema', 'tables', t, 'states', 'effects', e, 'hand' in effect ? 'hand' : 'exchange', 'column'], message: `"${target}.${column}" is written by another rule already` });
    });
  });
  return out;
}
