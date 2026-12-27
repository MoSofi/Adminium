// SPDX-License-Identifier: MIT
/**
 * "DELETE MY DETAILS", AND WHAT BECOMES OF WHAT THEY MADE: the choice a person
 * sends with the delete (`forget.choices`), carried out on the rows one link
 * says are theirs, and on their own row.
 *
 * WHAT IS WRITTEN. The columns the choice names are emptied, as the staff
 * erasure empties a column (`erase-values.ts`), the ones it sets are set, and
 * where it says so the link to the person goes too. The writes are direct: a
 * post under report is taken back though its state locks it, no move is
 * judged, no message goes and no rule of the app runs, for nobody is left to
 * be told. What those rows feed is worked out again in the same transaction,
 * as a save does: the formulas over the columns written, the copies that keep
 * in step with them, and the totals above (a post's number of comments, a
 * space's number of posts), up to three rows high.
 *
 * ALL OR NOTHING. It runs inside the transaction that empties the person's
 * own row: a table that fails leaves everything as it was and the person
 * signed in. Only somebody with more rows than one transaction should hold
 * ({@link AT_ONCE}) has them written before it, {@link BATCH} at a time; what
 * was written stays written if the delete is refused after that, and asking
 * again goes on from there.
 *
 * WHOSE ROWS. Found by the declared link holding the key of the row the
 * session signed in to, checked against the database's own foreign key, never
 * by an address or a name. A table the law keeps is never touched, whatever
 * the choice says.
 */
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ClimbStart } from '../crud/climb.js';
import { tableRulesFor, type TableRules } from '../crud/column-rules.js';
import { followChanged } from '../crud/follow.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { bindValue, chainStarts, holdChain, settleChain } from '../crud/write-service.js';
import { bindWriteValue, sameValue } from '../crud/write-values.js';
import { rowKeyOf } from '../payments/payables.js';
import type { ForgetStep } from '../public-api/scope.js';
import type { CopyRowFiles } from './erase-meta.js';
import { blankRow, notWorkedOut, pkOf, workedOut } from './erase-rows.js';
import type { ErasedRole } from './erase-values.js';

type Db = Kysely<SourceDatabase>;

/** The most rows written in the transaction that empties the person's own row. */
export const AT_ONCE = 2_000;
/** Rows written at a time before it, for somebody with more. */
export const BATCH = 500;
/** How long those batches may take before the person is asked to try again. */
export const BATCHES_FOR_MS = 20_000;

/** A row the choice wrote: as it was, and which of its columns were emptied. */
export interface ForgottenRow {
  table: ResolvedTable;
  key: string;
  before: Row;
  emptied: string[];
}

/** A choice that cannot be carried out: a table, a column or the link is not there as the app declared it. */
export class ForgetStepGone extends Error {
  override readonly name = 'ForgetStepGone';
}

interface Step extends ForgetStep {
  resolved: ResolvedTable;
  rules: TableRules | null;
  /** The column the rows are found by: the link, or the person's own key. */
  found: string;
}

/** The steps of a choice against the database as it is; `kept`: the tables the law keeps. Throws {@link ForgetStepGone}. */
function stepsOn(view: SnapshotView, person: ResolvedTable, steps: readonly ForgetStep[], kept: ReadonlySet<string>): Step[] {
  return steps.map((step) => {
    let resolved: ResolvedTable;
    try {
      resolved = view.table(step.table);
    } catch {
      throw new ForgetStepGone(`"${step.table}" is not there`);
    }
    const found = step.self === true ? person.primaryKey[0] : step.by;
    const linked =
      step.self === true
        ? resolved.id === person.id
        : view.model.relations.some((relation) => relation.through === null && relation.from.tableId === resolved.id && relation.to.tableId === person.id && relation.from.columns.length === 1 && relation.from.columns[0] === step.by);
    const named = [...(step.empty ?? []), ...Object.keys(step.set ?? {})];
    if (found === undefined || !linked || resolved.primaryKey.length !== 1 || named.some((column) => !resolved.columns.has(column) || resolved.primaryKey.includes(column)) || kept.has(resolved.id)) {
      throw new ForgetStepGone(`"${step.table}" is not as the choice names it`);
    }
    return { ...step, resolved, rules: tableRulesFor({ view, table: resolved }), found };
  });
}

const rolesIn = (table: ResolvedTable, columns: readonly string[]): Map<string, ErasedRole> => new Map(columns.map((column) => [column, table.columns.get(column)?.logicalType === 'json' ? 'json' : 'other']));
const rolesOf = (step: Step): Map<string, ErasedRole> => rolesIn(step.resolved, step.empty ?? []);

/** Whether a row still holds something in columns a choice empties: its delete was refused, or it was filled again since. */
export const stillFilled = (table: ResolvedTable, row: Row, columns: readonly string[]): boolean => Object.keys(blankRow(table, row, rolesIn(table, columns), 'sqlite', '', new Map()).values).length > 0;

/** A value a choice sets, as the column keeps it: a yes or a no where the database keeps those as a number (a bool on SQLite) is one here too. */
function storedAs(step: Step, column: string, value: string | boolean, dialect: Dialect): unknown {
  const facts = step.resolved.columns.get(column)!;
  return typeof value === 'boolean' && facts.logicalType !== 'boolean' ? (value ? 1 : 0) : bindWriteValue(facts, value, dialect);
}

/** What one row of a step becomes: the columns that differ, already as the database takes them. */
function changeOf(step: Step, row: Row, dialect: Dialect): { values: Row; emptied: string[] } {
  const { values: blanked, columns } = blankRow(step.resolved, row, rolesOf(step), dialect, '', new Map());
  // What the formulas say is worked out once every value is known (`writeSteps`).
  const values = notWorkedOut(step.resolved, blanked, rolesOf(step));
  for (const [column, value] of Object.entries(step.set ?? {})) {
    const stored = storedAs(step, column, value, dialect);
    const now = row[column];
    const same = typeof value === 'boolean' ? now !== null && now !== undefined && (now === true || now === 1 || now === '1') === value : sameValue(now, stored);
    if (!same) values[column] = stored;
  }
  if (step.unlink === true) values[step.found] = null;
  return { values, emptied: columns.filter((column) => rolesOf(step).has(column)) };
}

/** The rows of a step that may still have something to write, as a condition the database answers. */
function undone(step: Step, dialect: Dialect) {
  const open = [
    ...(step.empty ?? []).map((column) => {
      const facts = step.resolved.columns.get(column)!;
      return facts.nullable ? sql<boolean>`${sql.ref(column)} is not null` : ['text', 'varchar'].includes(facts.logicalType) ? sql<boolean>`${sql.ref(column)} <> ''` : sql<boolean>`1 = 1`;
    }),
    ...Object.entries(step.set ?? {}).map(([column, value]) => sql<boolean>`(${sql.ref(column)} is null or ${sql.ref(column)} <> ${bindValue(dialect, storedAs(step, column, value, dialect))})`),
    ...(step.unlink === true ? [sql<boolean>`1 = 1`] : []),
  ];
  return open.length === 0 ? null : sql<boolean>`(${sql.join(open, sql` or `)})`;
}

async function rowsOf(db: Db, dialect: Dialect, step: Step, personKey: unknown, limit: number | null, hold: boolean): Promise<Row[]> {
  const open = undone(step, dialect);
  if (open === null) return [];
  const pk = step.resolved.primaryKey[0]!;
  let query = db
    .selectFrom(step.resolved.id as never)
    .selectAll()
    .where(sql<boolean>`${sql.ref(step.found)} = ${personKey as never}`)
    .where(open);
  query = query.orderBy(pk as never);
  if (limit !== null) query = query.limit(limit);
  if (hold && dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
  return (await query.execute()) as Row[];
}

/** How many rows a choice has yet to write, counted no further than `most`. */
async function rowsToWrite(db: Db, dialect: Dialect, steps: readonly Step[], personKey: unknown, most: number): Promise<number> {
  let total = 0;
  for (const step of steps) {
    const open = undone(step, dialect);
    if (open === null || total >= most) continue;
    const some = (await db
      .selectFrom(step.resolved.id as never)
      .select(sql.ref(step.resolved.primaryKey[0]!).as('id') as never)
      .where(sql<boolean>`${sql.ref(step.found)} = ${personKey as never}`)
      .where(open)
      .limit(most - total)
      .execute()) as unknown[];
    total += some.length;
  }
  return total;
}

export interface ForgetChoiceInput {
  view: SnapshotView;
  dialect: Dialect;
  /** The table the person signed in to, and the key of their row in it. */
  person: ResolvedTable;
  personKey: unknown;
  steps: readonly ForgetStep[];
  /** The tables the law keeps, by id. */
  kept: ReadonlySet<string>;
  /** The connection's currency, for a total at a currency's places. */
  currency: () => Promise<string | null>;
}

/** Writes one batch of `limit` rows (all of them without one) inside the caller's transaction, and settles what they feed. */
async function writeSteps(db: Db, input: ForgetChoiceInput, steps: readonly Step[], limit: number | null): Promise<ForgottenRow[]> {
  const { dialect, view, personKey, currency } = input;
  // The rows above are held before the rows themselves, as every writer takes them.
  const above: ClimbStart[] = [];
  let room = limit;
  const plan: { step: Step; ids: number }[] = [];
  for (const step of steps) {
    if (room === 0) break;
    const rows = await rowsOf(db, dialect, step, personKey, room, false);
    if (rows.length === 0) continue;
    plan.push({ step, ids: rows.length });
    above.push(...chainStarts(step.rules, rows.map((row) => ({ record: row, before: null }))));
    if (room !== null) room -= rows.length;
  }
  if (above.length > 0) await holdChain(db, dialect, above, currency);

  const out: ForgottenRow[] = [];
  const settle: ClimbStart[] = [...above];
  const bound = (set: Row): Row => Object.fromEntries(Object.entries(set).map(([column, value]) => [column, bindValue(dialect, value)]));
  const write = async (table: ResolvedTable, pks: Row[], set: Row): Promise<void> => {
    for (const pk of pks) {
      let update = db.updateTable(table.id as never).set(bound(set) as never);
      for (const [column, value] of Object.entries(pk)) update = update.where(sql<boolean>`${sql.ref(column)} = ${value as never}`);
      await update.execute();
    }
  };
  for (const { step, ids } of plan) {
    const rows = await rowsOf(db, dialect, step, personKey, limit === null ? null : ids, true);
    for (const row of rows) {
      const { values, emptied } = changeOf(step, row, dialect);
      if (Object.keys(values).length === 0) continue;
      Object.assign(values, workedOut(step.resolved, row, values, rolesOf(step), dialect, (step.rules?.formulas ?? []).some((formula) => formula.scale === 'currency') ? await currency() : null));
      await write(step.resolved, [pkOf(step.resolved, row)], values);
      const after = { ...row, ...values };
      settle.push(...chainStarts(step.rules, [{ record: after, before: row }]));
      const followed = await followChanged({ db, dialect, view, rules: step.rules, before: row, after, currency, max: Number.POSITIVE_INFINITY, write });
      for (const moved of followed) settle.push(...chainStarts(moved.rules, moved.rows));
      out.push({ table: step.resolved, key: rowKeyOf(step.resolved, row), before: row, emptied });
    }
  }
  if (settle.length > 0) await settleChain(db, dialect, grouped(settle), currency);
  return out;
}

/** The starts of many rows as one a total: each parent is settled once however many of its rows were written. */
function grouped(starts: readonly ClimbStart[]): ClimbStart[] {
  const out = new Map<ClimbStart['rollup'], Map<string, unknown>>();
  for (const { rollup, keys } of starts) {
    const held = out.get(rollup) ?? new Map<string, unknown>();
    for (const key of keys) held.set(String(key), key);
    out.set(rollup, held);
  }
  return [...out].map(([rollup, keys]) => ({ rollup, keys: [...keys.values()] }));
}

/** The rows the next write of `limit` rows takes, as it would leave them. Nothing is written or held. */
async function rowsComing(db: Db, input: ForgetChoiceInput, steps: readonly Step[], limit: number | null): Promise<ForgottenRow[]> {
  const out: ForgottenRow[] = [];
  for (const step of steps) {
    if (limit !== null && out.length >= limit) break;
    for (const row of await rowsOf(db, input.dialect, step, input.personKey, limit === null ? null : limit - out.length, false)) out.push({ table: step.resolved, key: rowKeyOf(step.resolved, row), before: row, emptied: changeOf(step, row, input.dialect).emptied });
  }
  return out;
}

export interface ForgetChoice {
  /** Every row it would write, as it is now. Nothing is written or held. */
  rows(db: Db): Promise<ForgottenRow[]>;
  /**
   * Before the transaction: nothing for most people; for somebody with more than {@link AT_ONCE} rows, batches of
   * them, each in a transaction of its own, until few enough are left. False when time ran out first.
   * `wrote` hears of each batch once it stands: its files and what the log kept go then, for asking again finds these rows no more.
   * `coming` hears of it right before, and of the rows left for the transaction: a server stopped after the write has them written down (`let-go.ts`).
   */
  before(db: Db, wrote: (rows: readonly ForgottenRow[]) => Promise<void>, coming?: (rows: readonly ForgottenRow[]) => Promise<void>, now?: () => number): Promise<boolean>;
  /** Inside the transaction that empties the person's own row: every row that is left. */
  inside(db: Db): Promise<ForgottenRow[]>;
  /** Once the person's sessions have ended: what one of them still wrote while the delete ran, in a transaction of its own. */
  after(db: Db, wrote: (rows: readonly ForgottenRow[]) => Promise<void>, coming?: (rows: readonly ForgottenRow[]) => Promise<void>): Promise<void>;
}

/** One choice, ready to be carried out. Throws {@link ForgetStepGone} when the app's tables are not as it names them. */
export function forgetChoice(input: ForgetChoiceInput): ForgetChoice {
  const steps = stepsOn(input.view, input.person, input.steps, input.kept);
  return {
    rows: (db) => rowsComing(db, input, steps, null),
    async before(db, wrote, coming = async () => undefined, now = Date.now) {
      const until = now() + BATCHES_FOR_MS;
      while ((await rowsToWrite(db, input.dialect, steps, input.personKey, AT_ONCE + 1)) > AT_ONCE) {
        if (now() > until) return false;
        await coming(await rowsComing(db, input, steps, BATCH));
        const done = await db.transaction().execute((trx) => writeSteps(trx, input, steps, BATCH));
        await wrote(done);
        // Nothing moved though rows are left: a value the database gives back differently than it was written. The transaction below settles it.
        if (done.length === 0) break;
      }
      await coming(await rowsComing(db, input, steps, AT_ONCE));
      return true;
    },
    inside: (db) => writeSteps(db, input, steps, null),
    async after(db, wrote, coming = async () => undefined) {
      const late = await rowsComing(db, input, steps, AT_ONCE);
      if (late.length === 0) return;
      await coming(late);
      await wrote(await db.transaction().execute((trx) => writeSteps(trx, input, steps, null)));
    },
  };
}

/** The rows a choice emptied, as the file search reads them (`copyFileIds`): each with the columns that went. */
export const forgottenFiles = (connectionId: string, rows: readonly ForgottenRow[]): CopyRowFiles[] =>
  rows.filter((one) => one.emptied.length > 0).map((one) => ({ connectionId, table: one.table, key: one.key, row: one.before, columns: new Set(one.emptied) }));
