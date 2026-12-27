// SPDX-License-Identifier: MIT
/**
 * THE CURRENCY A DOCUMENT IS IN, and never a guessed one.
 *
 * A record that can be paid says which currency it is paid in: a fixed one, a
 * column of its own whatever that is called, or a column of the app's
 * settings. Its invoice is in that currency, and so is the receipt of a
 * payment of it. Then the row's own `currency` column, then the connection's.
 * A connection starts with none, so a document may have none either: that is
 * said (`subject.ts` `NO_CURRENCY`), not filled in with dollars.
 */
import { payableProfilesRepo, type MetaDb, type PayableProfile } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { settingsColumn } from '../crud/settings-row.js';

type Row = Readonly<Record<string, unknown>>;
type Db = Kysely<SourceDatabase>;

const codeOf = (value: unknown): string | null => (typeof value === 'string' && /^[A-Za-z]{3}$/.test(value.trim()) ? value.trim().toUpperCase() : null);

/** The payables of a document's connection, asked once for a document. */
export const payablesOf = (meta: MetaDb, connectionId: string): Promise<PayableProfile[]> => payableProfilesRepo(meta).list(connectionId);

/** How a payable's payments land in this table, where it is one's own payments table. */
export const paymentsInto = (payables: readonly PayableProfile[], table: ResolvedTable) => {
  for (const { mapping } of payables) if (mapping?.payments.kind === 'table' && mapping.payments.table === table.id) return mapping.payments;
  return undefined;
};

/** The currency a row of `table` is paid in, as its payable says, else as its own `currency` column does; null where neither says. */
async function ofRow(db: Db, view: SnapshotView, payables: readonly PayableProfile[], table: ResolvedTable, row: Row | null): Promise<string | null> {
  const named = payables.find((one) => one.tableName === table.id)?.mapping?.currency;
  const own = row === null || !table.columns.has('currency') ? null : codeOf(row['currency']);
  if (named === undefined || 'connection' in named) return own;
  if ('fixed' in named) return named.fixed;
  if ('column' in named) return (row === null ? null : codeOf(row[named.column])) ?? own;
  const settings = view.linkTable(named.setting.table);
  return (settings?.columns.has(named.setting.column) === true ? codeOf(await settingsColumn(db, settings.id, named.setting.column)) : null) ?? own;
}

/**
 * The currency of the document of `row`, or null. `paidFor`: the link of a
 * receipt's payment to what it pays; `lists`: the table a statement adds up.
 */
export async function documentCurrency(input: {
  db: Db;
  view: SnapshotView;
  payables: readonly PayableProfile[];
  table: ResolvedTable;
  row: Row;
  paidFor?: { table: ResolvedTable; column: string; value: unknown } | null | undefined;
  lists?: ResolvedTable | null | undefined;
  /** The connection's own. */
  connection: string | null;
}): Promise<string | null> {
  const { db, view, payables, table, row, paidFor, lists } = input;
  // What a payment was taken in is written beside it, where the app keeps that.
  const written = paymentsInto(payables, table)?.currency;
  const taken = written === undefined || written === null ? null : codeOf(row[written]);
  const own = taken ?? (await ofRow(db, view, payables, table, row));
  if (own !== null) return own;
  if (paidFor != null && paidFor.value !== null && paidFor.value !== undefined) {
    const found = (await db.selectFrom(paidFor.table.id as never).selectAll().where(paidFor.column as never, '=', paidFor.value as never).limit(1).executeTakeFirst()) as Row | undefined;
    const paid = found === undefined ? null : await ofRow(db, view, payables, paidFor.table, found);
    if (paid !== null) return paid;
  }
  if (lists != null) {
    const listed = await ofRow(db, view, payables, lists, null);
    if (listed !== null) return listed;
  }
  return input.connection;
}
