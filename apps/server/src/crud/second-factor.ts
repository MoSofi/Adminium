// SPDX-License-Identifier: MIT
/**
 * WHETHER A STAFF MEMBER HAS A SECOND FACTOR (`column.secondFactor`): a yes or
 * no on a row of the app's staff table, kept by Adminium from the person its
 * `user` column names. Worked out on every write of the row that makes it or
 * names another person, and again for every such row when the person sets one
 * up or takes it off (`syncSecondFactor`). Never the kind of factor, when it
 * was set, or a recovery state: only whether there is one.
 *
 * Nobody else writes it, an import included: a value that would change what
 * Adminium keeps is refused (`ADMINIUM_DECIDES`); the value it already holds,
 * sent back by a form, is dropped as every column Adminium decides is.
 */
import type { Kysely } from 'kysely';

import { AppError } from '../errors.js';
import type { TableRules } from './column-rules.js';
import type { SnapshotView } from './identifiers.js';
import type { Row } from './mask.js';

/** Whether the staff member has a second factor: false for nobody, or a person not found. */
export type SecondFactorOf = (userId: string) => Promise<boolean>;

const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 't' || value === 'true';

/** A write that would set the column to anything but what Adminium keeps for it: refused before anything is written. */
export function refuseSecondFactorWrite(rules: Pick<TableRules, 'secondFactors'> | null, values: Row, stored: Row | null): void {
  for (const one of rules?.secondFactors ?? []) {
    if (!Object.prototype.hasOwnProperty.call(values, one.column)) continue;
    const given = values[one.column];
    // What it holds now, or (a new row) the no it starts as: sent back unchanged, it is dropped like any decided column.
    const holds = stored === null ? false : yes(stored[one.column]);
    if (given === null || given === undefined || yes(given) === holds) continue;
    throw new AppError(422, 'ADMINIUM_DECIDES', `Whether a person has a second factor is Adminium's to say: "${one.column}" is not written.`, { column: one.column });
  }
}

/** The values with each second-factor column worked out: on a create, and on a change that names another person. */
export async function withSecondFactors(rules: Pick<TableRules, 'secondFactors'> | null, action: string, values: Row, of: SecondFactorOf | undefined, spell: (column: string, on: boolean) => unknown = (_column, on) => on): Promise<Row> {
  if (action !== 'create' && action !== 'update') return values;
  const ours = (rules?.secondFactors ?? []).filter((one) => action === 'create' || Object.prototype.hasOwnProperty.call(values, one.user));
  if (ours.length === 0) return values;
  const out = { ...values };
  for (const one of ours) {
    const user = values[one.user];
    out[one.column] = spell(one.column, typeof user === 'string' && user !== '' && of !== undefined ? await of(user) : false);
  }
  return out;
}

/** Every row naming the person, on one table's column, brought into step: a second factor set up or taken off. */
export async function setSecondFactor(db: Kysely<never>, dialect: string, table: string, column: { column: string; user: string }, userId: string, on: boolean): Promise<number> {
  const result = await (db as unknown as Kysely<Record<string, Record<string, unknown>>>)
    .updateTable(table)
    // A yes/no as the engine keeps one: Postgres its own, SQLite and MySQL a 1 or a 0.
    .set({ [column.column]: dialect === 'postgres' ? on : on ? 1 : 0 } as never)
    .where((eb) => eb(eb.ref(column.user as never), '=', userId as never))
    .executeTakeFirst();
  return Number(result.numUpdatedRows ?? 0);
}

/**
 * The tables of one connection that keep a second-factor column, read from the connection's view. Only tables a
 * request can name are resolved: a system table or one hidden in Studio is not in the view's index (the engine's own
 * `<app>_sample_data` ledger is one), and resolving it throws. Each table is read on its own, so one that cannot be
 * read leaves the others in step (LA68: the whole sync stopped at the first such table, so no row ever moved).
 */
export function secondFactorTables(
  view: Pick<SnapshotView, 'model' | 'table'>,
  rulesOf: (table: ReturnType<SnapshotView['table']>) => Pick<TableRules, 'secondFactors'> | null,
  skipped: (tableId: string, error: unknown) => void = () => undefined,
): { id: string; secondFactors: { column: string; user: string }[] }[] {
  const out: { id: string; secondFactors: { column: string; user: string }[] }[] = [];
  for (const table of view.model.tables) {
    if (table.system || table.excluded === true) continue;
    if (!table.columns.some((column) => column.secondFactor !== undefined)) continue;
    try {
      const secondFactors = rulesOf(view.table(table.id))?.secondFactors ?? [];
      if (secondFactors.length > 0) out.push({ id: table.id, secondFactors });
    } catch (error) {
      skipped(table.id, error);
    }
  }
  return out;
}

/**
 * A person set up a second factor, or took it off: every row of every staff table that names them, on every
 * connection, says so now. A connection that cannot be read is passed over (told to `skipped`), never the
 * person's change, and never the other connections.
 */
export async function syncSecondFactor(
  deps: {
    connections: () => Promise<readonly string[]>;
    tables: (connectionId: string) => Promise<readonly { id: string; secondFactors: readonly { column: string; user: string }[] }[]>;
    db: (connectionId: string) => Promise<{ db: Kysely<never>; dialect: string }>;
  },
  userId: string,
  on: boolean,
  skipped: (connectionId: string, error: unknown) => void = () => undefined,
): Promise<number> {
  let written = 0;
  for (const connectionId of await deps.connections()) {
    try {
      const tables = (await deps.tables(connectionId)).filter((table) => table.secondFactors.length > 0);
      if (tables.length === 0) continue;
      const { db, dialect } = await deps.db(connectionId);
      for (const table of tables) for (const column of table.secondFactors) written += await setSecondFactor(db, dialect, table.id, column, userId, on);
    } catch (error) {
      skipped(connectionId, error);
    }
  }
  return written;
}
