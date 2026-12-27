// SPDX-License-Identifier: MIT
/**
 * THE CURRENCY A DOCUMENT IS IN, and never a guessed one.
 *
 * A record that can be paid says which currency it is paid in: a fixed one, a
 * column of its own whatever that is called, or a column of the app's
 * settings. Its invoice is in that currency, and so is the receipt of a
 * payment of it. Then the row's own `currency` column, then the connection's.
 * A connection starts with none, so a document may have none either. Then its
 * amounts are plain numbers, as the grids show them, and whoever looks after
 * the document is told why: beside it, never on the customer's paper.
 */
import { keptPaymentsRepo, payableProfilesRepo, paymentAttemptsRepo, type MetaDb, type PayableProfile } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { settingsColumn } from '../crud/settings-row.js';
import { rowKeyOf } from '../payments/payables.js';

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

/** Why a document that cannot be made without a currency is not made. */
export const NO_CURRENCY = 'NO_CURRENCY: No currency is set for this connection.';

/**
 * Draws a document. An add-on made before a document could come without a
 * currency may trip over the empty one, as `Intl` does: it is drawn again in
 * dollars, as such an add-on was always handed one, so that nobody's papers
 * stop with an update of Adminium alone. Whoever looks after the document is
 * told all the same. One that answers with a refusal is taken at its word.
 */
export async function drawnWith<Input extends { subject: { currency: string } }, Out>(render: (input: Input) => Promise<Out>, input: Input): Promise<Out> {
  try {
    return await render(input);
  } catch (cause) {
    if (input.subject.currency !== '' || !/currency/i.test(cause instanceof Error ? cause.message : String(cause))) throw cause;
    return await render({ ...input, subject: { ...input.subject, currency: 'USD' } });
  }
}

/**
 * What a provider's own refusal comes to where no currency is known: one that
 * cannot make a document without a code (an electronic invoice, which needs
 * one by law) says so in its own words.
 */
export const refusedWithout = (currency: string | null, error: string): string => (currency === null && /currency/i.test(error) ? NO_CURRENCY : error);

/**
 * The currency a record was paid in, from the payments Adminium holds of it;
 * null where there are none. One the service took in another currency than it
 * was asked for does not count: it is not the record's, and a person looks at it.
 */
export function paidCurrency(meta: MetaDb, connectionId: string) {
  return async (tableName: string, rowKey: string): Promise<string | null> => {
    for (const kind of ['profile', 'shape'] as const) {
      const ref = { kind, connectionId, tableName, rowKey };
      const taken = (await paymentAttemptsRepo(meta).forPayable(ref)).find((one) => one.mode === 'live' && one.takenCurrency !== null && one.takenCurrency === one.currency);
      const kept = taken === undefined ? (await keptPaymentsRepo(meta).forPayable(ref)).find((one) => one.mode === 'live' && !one.voided) : undefined;
      const currency = codeOf(taken?.takenCurrency ?? kept?.currency);
      if (currency !== null) return currency;
    }
    return null;
  };
}

/**
 * Whether documents of this mapping may have to print amounts without a
 * currency: the connection has none, and neither the mapping nor what is paid
 * names one. A table that has a place for it (`currency`) is not told of here:
 * its documents say it one by one.
 */
export function mayLackCurrency(input: { payables: readonly PayableProfile[]; tables: readonly (ResolvedTable | null)[]; connection: string | null; named: boolean }): boolean {
  if (input.connection !== null || input.named) return false;
  return input.tables.every((table) => {
    if (table === null) return true;
    const named = input.payables.find((one) => one.tableName === table.id)?.mapping?.currency;
    return !table.columns.has('currency') && (named === undefined || 'connection' in named) && paymentsInto(input.payables, table)?.currency == null;
  });
}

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

/** What the app's own payment rows of this record were paid in, the newest that says so; void ones don't count. */
async function writtenFor(db: Db, view: SnapshotView, payables: readonly PayableProfile[], table: ResolvedTable, row: Row): Promise<string | null> {
  const rows = payables.find((one) => one.tableName === table.id)?.mapping?.payments;
  const [key, second] = table.primaryKey;
  if (rows?.kind !== 'table' || rows.currency == null || key === undefined || second !== undefined || row[key] == null) return null;
  const kept = view.linkTable(rows.table);
  const newest = rows.date ?? kept?.primaryKey[0];
  if (kept === null || newest === undefined || !kept.columns.has(rows.currency)) return null;
  const found = (await db.selectFrom(kept.id as never).selectAll().where(rows.link as never, '=', row[key] as never).orderBy(newest as never, 'desc').limit(50).execute()) as Row[];
  for (const one of found) {
    const voided = rows.voided == null ? undefined : one[rows.voided];
    const currency = voided === true || Number(voided ?? 0) === 1 ? null : codeOf(one[rows.currency]);
    if (currency !== null) return currency;
  }
  return null;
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
  /** What a record was paid in, by its table and key. */
  paidIn?: ((table: string, rowKey: string) => Promise<string | null>) | undefined;
  /** The connection's own. */
  connection: string | null;
}): Promise<string | null> {
  const { db, view, payables, table, row, paidFor, lists } = input;
  let record: { table: ResolvedTable; row: Row } = { table, row };
  // What a payment was taken in is written beside it, where the app keeps that.
  const written = paymentsInto(payables, table)?.currency;
  const taken = written === undefined || written === null ? null : codeOf(row[written]);
  const own = taken ?? (await ofRow(db, view, payables, table, row));
  if (own !== null) return own;
  if (paidFor != null && paidFor.value !== null && paidFor.value !== undefined) {
    const found = (await db.selectFrom(paidFor.table.id as never).selectAll().where(paidFor.column as never, '=', paidFor.value as never).limit(1).executeTakeFirst()) as Row | undefined;
    const paid = found === undefined ? null : await ofRow(db, view, payables, paidFor.table, found);
    if (paid !== null) return paid;
    if (found !== undefined) record = { table: paidFor.table, row: found };
  }
  // A payment made for it says it too.
  const paid = (await input.paidIn?.(record.table.id, rowKeyOf(record.table, record.row))) ?? (await writtenFor(db, view, payables, record.table, record.row));
  if (paid !== null) return paid;
  if (lists != null) {
    const listed = await ofRow(db, view, payables, lists, null);
    if (listed !== null) return listed;
  }
  return input.connection;
}
