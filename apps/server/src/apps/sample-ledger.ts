// SPDX-License-Identifier: MIT
/**
 * AN APP'S LIST OF ITS SAMPLE ROWS, read and kept in step.
 *
 * "Remove sample data" (`sample-data.ts`) takes the rows on the list, and
 * tells a row a person changed by the hashes the list holds of it. Time passes
 * over a sample as over real records: a class is taught and settled, a list
 * closes, a period begins, a pay line is written. None of that is a change
 * somebody made, and none of the rows made by it is a record of theirs. So
 * every write of Adminium's own is heard here ({@link sampleWritesOf}, one
 * place, whichever job or rule wrote):
 *
 *  - a column it moved is recorded again as it now stands, unless a person had
 *    changed that column before: theirs stays theirs ({@link rehashSampleRow});
 *  - a row it made of sample rows alone is entered in the list as one more; a
 *    row that names anybody real — by a link, or only by the address or the
 *    name written in it — is real, and keeps what it names. What
 *    follows from a rehearsal's row (a strike for a rehearsed booking) is the
 *    rehearsal's, though both name the person it was rehearsed for.
 *
 * What a person rehearsing does next to the rows their rehearsal made is no
 * change of the owner's either.
 *
 * What is not heard stays as it was: the row reads as changed, or as a record
 * of the owner's, and is kept. A failure here loses nothing.
 */
import { createHash } from 'node:crypto';

import type { Dialect } from '@adminium/engine';
import { appTablesRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { isUniqueViolation } from '../crud/decided-columns.js';
import type { MovedAside } from '../crud/capacity/types.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { RECEIPT_LINK, type PostedOutcome } from '../crud/ledger-write.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import type { EffectWritten } from '../crud/states.js';
import type { WriteContext, WriteOrigin } from '../crud/write-context.js';
import { VisitorMap } from '../demo/per-visitor.js';
import { defaultSchemaOf, recordIsTable } from '../installs/table-id.js';
import { noteRehearsalRow, rehearsalNoteOf, rehearsalRowOwner, renewRehearsalRow, type RehearsalNote } from '../payments/rehearsal-state.js';
import { storedTableRef, tableRefIndex } from './table-ref.js';

/** The ledger's `table_ref` width. */
export const REF_WIDTH = 64;

/** JSON with every object's keys sorted: one spelling for one value. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (typeof value === 'bigint') return JSON.stringify(value.toString());
  return JSON.stringify(value ?? null);
}

/**
 * One value, spelled the same whatever the engine handed back: a decimal
 * without trailing zeros, a boolean as true/false, a timestamp as a UTC
 * instant, a JSON document with sorted keys.
 */
export function normaliseValue(value: unknown, logicalType: string): string | null {
  if (value === null || value === undefined) return null;
  switch (logicalType) {
    case 'integer':
    case 'bigint':
      return typeof value === 'number' ? String(Math.trunc(value)) : String(value).trim();
    case 'decimal':
    case 'float': {
      const text = typeof value === 'number' ? String(value) : String(value).trim();
      if (!/^-?\d+(\.\d+)?$/.test(text)) return text;
      const [whole, fraction = ''] = text.split('.');
      const trimmed = fraction.replace(/0+$/, '');
      return trimmed === '' ? String(BigInt(whole!)) : `${String(BigInt(whole!))}.${trimmed}`;
    }
    case 'boolean':
      return value === true || value === 1 || value === '1' || value === 't' || value === 'true' ? 'true' : 'false';
    case 'date': {
      if (value instanceof Date) return value.toISOString().slice(0, 10);
      return String(value).slice(0, 10);
    }
    case 'timestamp':
    case 'timestamptz': {
      if (value instanceof Date) return value.toISOString();
      // A zone-less spelling is the server's own wall clock, which is how the
      // write path stores a naive timestamp (`crud/write-values.ts`).
      const time = Date.parse(String(value).trim().replace(' ', 'T'));
      return Number.isNaN(time) ? String(value) : new Date(time).toISOString();
    }
    case 'json':
      return canonicalJson(typeof value === 'string' ? safeJson(value) : value);
    default:
      if (Buffer.isBuffer(value)) return value.toString('hex');
      return String(value);
  }
}

export function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

const yesNoAsStored = (column: { logicalType: string; storedAsNumber?: true }): boolean =>
  column.logicalType === 'boolean' && column.storedAsNumber === true;

/** A SQLite yes/no as its row keeps it — `1` or `0` — whichever way it was read. */
function storedYesNo(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value ? '1' : '0';
  return normaliseValue(value, 'integer');
}

const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

/**
 * A key in a ledger row's column hashes, beside the columns: the row was
 * recorded since a date reads as its `YYYY-MM-DD` day on every engine. A row
 * without it, on Postgres or MySQL, was recorded when the driver handed a
 * date back as a JavaScript date at this server's local midnight, and its
 * date columns were hashed as that instant's UTC day — the day before, east
 * of UTC. It is measured the same way, or every such row would read as
 * changed and stay when the sample is removed.
 */
export const LEDGER_DATES_AS_DAYS = '@dates-as-days';

/** The day a Postgres or MySQL date was hashed as before it read as text: the UTC day of its local midnight. */
function localMidnightDay(day: string | null): string | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '');
  if (parts === null) return day;
  const at = new Date(0);
  at.setFullYear(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  at.setHours(0, 0, 0, 0);
  return Number.isNaN(at.getTime()) ? day : at.toISOString().slice(0, 10);
}

/**
 * The row's hash and each column's, as read back — what a later change is
 * measured against. `datesAtLocalMidnight` measures a ledger row recorded
 * before dates read as days ({@link LEDGER_DATES_AS_DAYS}).
 */
export function hashRow(
  row: Row,
  table: ResolvedTable,
  datesAtLocalMidnight = false,
): { rowHash: string; colHashes: Record<string, string> } {
  const normal: Record<string, string | null> = {};
  for (const column of table.table.columns) {
    if (!(column.name in row)) continue;
    // A SQLite yes/no is hashed as the number it is stored as: the rows recorded
    // before the column was marked a yes/no hashed `1`, and must not read as changed.
    const value = yesNoAsStored(column) ? storedYesNo(row[column.name]) : normaliseValue(row[column.name], column.logicalType);
    normal[column.name] = datesAtLocalMidnight && column.logicalType === 'date' ? localMidnightDay(value) : value;
  }
  const colHashes: Record<string, string> = {};
  for (const [name, value] of Object.entries(normal)) colHashes[name] = sha256(JSON.stringify(value)).slice(0, 16);
  return { rowHash: sha256(canonicalJson(normal)), colHashes };
}

export interface LedgerRow {
  seq: number;
  table_ref: string;
  pk: string;
  label: string | null;
  row_hash: string;
  col_hashes: string;
  created_at: number | string;
}

/**
 * A row's key as one string, the same whichever ledger it was read from and
 * whichever engine handed it back (a number, a string of digits, a bigint):
 * what tells that two apps' ledgers list the same row. Null for a key that
 * does not read as one.
 */
export function keyIdOf(table: ResolvedTable, key: Row | null): string | null {
  if (key === null || table.primaryKey.length === 0) return null;
  const normal: Record<string, string | null> = {};
  for (const column of table.primaryKey) {
    if (key[column] === undefined || key[column] === null) return null;
    const logicalType = table.columns.get(column)?.logicalType ?? 'text';
    const value = normaliseValue(key[column], logicalType);
    normal[column] = logicalType === 'uuid' ? (value?.toLowerCase() ?? null) : value;
  }
  return canonicalJson(normal);
}

/** A ledger entry's key, read; null when it does not parse. */
export function entryKey(entry: LedgerRow): Row | null {
  try {
    const key: unknown = JSON.parse(entry.pk);
    return typeof key === 'object' && key !== null ? (key as Row) : null;
  } catch {
    return null;
  }
}

export function asDb(db: unknown): Kysely<SourceDatabase> {
  return db as Kysely<SourceDatabase>;
}

/**
 * Every sample list that names one stored row, across owners: the list's
 * table, the entry's place in it and what it recorded. A row is named in its
 * maker's own list by the maker's short name for the table, and in any other
 * owner's list as `<maker>:<short name>` (an app's rows for an add-on).
 */
export async function ledgersListing(
  meta: MetaDb,
  db: Kysely<SourceDatabase>,
  connectionId: string,
  table: { schema: string; name: string },
  pk: Row,
): Promise<{ ledger: string; seq: number; colHashes: string }[]> {
  const records = await appTablesRepo(meta).forConnection(connectionId);
  // Its own records only: `sales.orders`'s rows are never `public.orders`'s samples.
  const defaultSchema = await defaultSchemaOf(meta, connectionId);
  const holders = records.filter((record) => record.role === 'app' && recordIsTable(record, table, defaultSchema) && record.state !== 'dropped' && record.state !== 'pending');
  const out: { ledger: string; seq: number; colHashes: string }[] = [];
  for (const ledger of records.filter((record) => record.role === 'sample-ledger' && record.state === 'created')) {
    const refs = [...new Set(holders.map((holder) => (holder.appKey === ledger.appKey ? holder.ref : `${holder.appKey}:${holder.ref}`)))];
    if (refs.length === 0) continue;
    const found = await sql<LedgerRow>`SELECT * FROM ${sql.table(ledger.tableName)} WHERE table_ref IN (${sql.join(refs)}) AND pk = ${canonicalJson(pk)}`.execute(db).catch(() => ({ rows: [] as LedgerRow[] }));
    for (const row of found.rows) out.push({ ledger: ledger.tableName, seq: Number(row.seq), colHashes: row.col_hashes });
  }
  return out;
}

/** A sample list that names a stored row: its table, and the app or add-on whose list it is. */
export interface SampleList {
  ledger: string;
  owner: string;
}

/**
 * Every sample list that names a stored row as one of its sample rows (never
 * a row a removal kept: that one is the operator's). The key is compared as
 * one spelling, whatever the engine handed back (`keyIdOf`): a rule's run
 * holds the key as its event carried it.
 */
export async function sampleListsNaming(meta: MetaDb, db: Kysely<SourceDatabase>, connectionId: string, table: ResolvedTable, pk: Row): Promise<SampleList[]> {
  const wanted = keyIdOf(table, pk);
  if (wanted === null) return [];
  const records = await appTablesRepo(meta).forConnection(connectionId);
  const defaultSchema = await defaultSchemaOf(meta, connectionId);
  const holders = records.filter((record) => record.role === 'app' && recordIsTable(record, table, defaultSchema) && record.state !== 'dropped' && record.state !== 'pending');
  if (holders.length === 0) return [];
  const out: SampleList[] = [];
  for (const ledger of records.filter((record) => record.role === 'sample-ledger' && record.state === 'created')) {
    const refs = [...new Set(holders.map((holder) => (holder.appKey === ledger.appKey ? holder.ref : `${holder.appKey}:${holder.ref}`)))];
    const found = await sql<Pick<LedgerRow, 'pk'>>`SELECT pk FROM ${sql.table(ledger.tableName)} WHERE table_ref IN (${sql.join(refs)})`.execute(db).catch(() => ({ rows: [] as Pick<LedgerRow, 'pk'>[] }));
    if (found.rows.some((row) => keyIdOf(table, entryKey(row as LedgerRow)) === wanted)) out.push({ ledger: ledger.tableName, owner: ledger.appKey });
  }
  return out;
}

/**
 * Every sample row of one table, each key as one string ({@link sampleKeyOf}):
 * what a read of a whole table (a campaign to its people, its breakdown, the
 * first send's review) leaves out, read once rather than asked row by row.
 */
export async function sampleKeysOf(meta: MetaDb, db: Kysely<SourceDatabase>, connectionId: string, table: ResolvedTable): Promise<Set<string>> {
  return new Set((await samplePksOf(meta, db, connectionId, table)).keys());
}

/** {@link sampleKeysOf} with the keys themselves, as the lists hold them. */
export async function samplePksOf(meta: MetaDb, db: Kysely<SourceDatabase>, connectionId: string, table: ResolvedTable): Promise<Map<string, Row>> {
  const out = new Map<string, Row>();
  const records = await appTablesRepo(meta).forConnection(connectionId);
  const defaultSchema = await defaultSchemaOf(meta, connectionId);
  const holders = records.filter((record) => record.role === 'app' && recordIsTable(record, table, defaultSchema) && record.state !== 'dropped' && record.state !== 'pending');
  if (holders.length === 0) return out;
  for (const ledger of records.filter((record) => record.role === 'sample-ledger' && record.state === 'created')) {
    const refs = [...new Set(holders.map((holder) => (holder.appKey === ledger.appKey ? holder.ref : `${holder.appKey}:${holder.ref}`)))];
    const found = await sql<Pick<LedgerRow, 'pk'>>`SELECT pk FROM ${sql.table(ledger.tableName)} WHERE table_ref IN (${sql.join(refs)})`.execute(db).catch(() => ({ rows: [] as Pick<LedgerRow, 'pk'>[] }));
    for (const row of found.rows) {
      const key = entryKey(row as LedgerRow);
      const id = keyIdOf(table, key);
      if (key !== null && id !== null) out.set(id, key);
    }
  }
  return out;
}

/** A row's key as {@link sampleKeysOf} keeps it; null for a row with no whole key. */
export function sampleKeyOf(table: ResolvedTable, row: Row): string | null {
  return keyIdOf(table, row);
}

/**
 * Adminium's own writes, per connection: how many are being entered in a list
 * right now, and when the last one was. A row is in its table a moment before
 * it is in the list — longer on a busy machine — and a removal that looks in
 * between would take it for the owner's: it waits for quiet first. In a public
 * demo every copy has the same connection, so each visitor's writes are their own.
 */
const AT_WORK = new VisitorMap<string, { entering: number; last: number }>();

async function entering<T>(connectionId: string, run: () => Promise<T>): Promise<T> {
  const work = AT_WORK.get(connectionId) ?? { entering: 0, last: 0 };
  AT_WORK.set(connectionId, work);
  work.entering += 1;
  try {
    return await run();
  } finally {
    work.entering -= 1;
    work.last = Date.now();
  }
}

/** Whether Adminium wrote, or is entering, a row of its own on this connection within the last `ms`. */
export function writingWithin(connectionId: string, ms: number): boolean {
  const work = AT_WORK.get(connectionId);
  return work !== undefined && (work.entering > 0 || Date.now() - work.last < ms);
}

/**
 * A row a rule made from a sample row, entered in each list that names that
 * sample row, as a sample row of its own: "Remove sample data" then takes it
 * with the rest (the follow-up a sample job's sign-off booked), and the
 * sample row it hangs off no longer reads as one the operator's records use.
 * It is recorded as it stands now, so a change somebody makes to it later
 * keeps it like any changed sample row; a row a real person wrote under it is
 * theirs, and keeps it. A table no installed manifest holds cannot be named
 * in a list, and its row is left out.
 */
export async function listRuleMadeRow(
  meta: MetaDb,
  target: { connectionId: string; db: Kysely<SourceDatabase>; dialect: string; table: ResolvedTable },
  pk: Row,
  lists: readonly SampleList[],
  at: number,
): Promise<number> {
  return lists.length === 0 ? 0 : await entering(target.connectionId, () => enterRow(meta, target, pk, lists, at));
}

async function enterRow(meta: MetaDb, target: Parameters<typeof listRuleMadeRow>[1], pk: Row, lists: readonly SampleList[], at: number): Promise<number> {
  const db = asDb(target.db);
  const row = await fetchByPk(db, target.table, pk);
  if (row === undefined) return 0;
  const key = Object.fromEntries(target.table.primaryKey.map((column) => [column, row[column]]));
  const records = await appTablesRepo(meta).forConnection(target.connectionId);
  const defaultSchema = await defaultSchemaOf(meta, target.connectionId);
  const holders = records.filter((record) => record.role === 'app' && recordIsTable(record, target.table, defaultSchema) && record.state !== 'dropped' && record.state !== 'pending');
  const maker = holders.find((holder) => holder.owned) ?? holders[0];
  const { rowHash, colHashes } = hashRow(row, target.table);
  let listed = 0;
  for (const list of lists) {
    const own = holders.find((holder) => holder.appKey === list.owner);
    const ref = own !== undefined ? own.ref : maker === undefined ? null : `${maker.appKey}:${maker.ref}`;
    if (ref === null || ref.length > REF_WIDTH) continue;
    // Entered already (the write itself is heard, and so is the rule that asked for it).
    const there = await db.selectFrom(list.ledger as never).select('seq' as never).where('table_ref' as never, '=', ref as never).where('pk' as never, '=', canonicalJson(key) as never).limit(1).executeTakeFirst();
    if (there !== undefined) continue;
    // The next place in the list; two runs that take the same one at once: the second takes the one after.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const top = await sql<{ top: number | string | null }>`SELECT MAX(seq) AS top FROM ${sql.table(list.ledger)}`.execute(db);
      const seq = Number(top.rows[0]?.top ?? 0) + 1;
      try {
        await db
          .insertInto(list.ledger as never)
          .values({ seq, table_ref: ref, pk: canonicalJson(key), label: null, row_hash: rowHash, col_hashes: JSON.stringify({ ...colHashes, [LEDGER_DATES_AS_DAYS]: '1' }), created_at: at } as never)
          .execute();
        listed += 1;
        break;
      } catch (error) {
        if (!isUniqueViolation(error) || attempt === 4) throw error;
      }
    }
  }
  return listed;
}

/** A row another was made out of. */
export interface MadeFrom {
  table: ResolvedTable;
  pk: Row;
}

/**
 * {@link listRuleMadeRow} for a row Adminium made: it is entered, and it is
 * the rehearsal of whoever rehearsed the rows it comes of — those it links to,
 * and `from`, which it may not name — however long ago that was: a class
 * booked in a rehearsal is missed on the day it is held. Its mail then goes to
 * them, marked TEST, and to nobody the row names. Entered and noted before
 * anybody hears of the row, or its mail is sent as a real one.
 *
 * Only a sample row's note counts (a real row may have the key of one removed
 * since), so a real row's fee is never taken for a rehearsal's. A row two
 * people's rehearsals have a part in is neither's, and mails nobody.
 */
export async function listMadeRow(
  meta: MetaDb,
  target: { connectionId: string; db: Kysely<SourceDatabase>; dialect: string; view: SnapshotView; table: ResolvedTable },
  pk: Row,
  lists: readonly SampleList[],
  at: number,
  from: readonly MadeFrom[] = [],
): Promise<number> {
  const listed = await listRuleMadeRow(meta, target, pk, lists, at);
  if (listed === 0) return 0;
  const row = await fetchByPk(asDb(target.db), target.table, pk);
  const parents = new Map<string, MadeFrom>();
  const add = (parent: MadeFrom): void => void parents.set(`${parent.table.id}\u0000${canonicalJson(parent.pk)}`, parent);
  for (const parent of from) add(parent);
  for (const column of target.table.table.columns) {
    const to = row === undefined || row[column.name] == null ? null : linkOf(column);
    if (to === null) continue;
    try {
      const table = target.view.table(to.table);
      if (table.primaryKey.length === 1 && table.primaryKey[0] === to.key) add({ table, pk: { [to.key]: row![column.name] } });
    } catch {
      // A table the snapshot does not hold: it has no sample rows to be one of.
    }
  }
  const notes: { note: RehearsalNote; name: readonly [string, string] }[] = [];
  for (const { table, pk: key } of parents.values()) {
    if (table.id === target.table.id && canonicalJson(key) === canonicalJson(pk)) continue;
    const note = await rehearsalNoteOf(meta, target.connectionId, table.id, key);
    if (note === null || (await sampleListsNaming(meta, target.db, target.connectionId, table, key)).length === 0) continue;
    notes.push({ note, name: [table.id, String(key[table.primaryKey[0]!])] });
  }
  const whose = new Set(notes.map(({ note }) => note.userId));
  if (whose.size !== 1) return listed;
  // Of rows somebody typed, which may be real ones: kept with them, and gone with them (`sample-by-hand.ts`).
  const doors = notes.every(({ note }) => note.made === 'door');
  await noteRehearsalRow(meta, target.connectionId, target.table.id, pk, notes[0]!.note.userId, Date.now(), doors ? 'door' : 'staff', doors ? [] : notes.map(({ name }) => name));
  return listed;
}

/** The table and column a column's value names: a link, or one an add-on declared. */
function linkOf(column: ResolvedTable['table']['columns'][number]): { table: string; key: string } | null {
  if (column.references !== null) return { table: column.references.tableId, key: column.references.column };
  const soft = (column as { addOnLink?: { tableId?: string | null; key?: string | null } }).addOnLink;
  return typeof soft?.tableId === 'string' && typeof soft.key === 'string' ? { table: soft.tableId, key: soft.key } : null;
}

/**
 * A row that is real from now on (a turn on a waiting list, once taken in a
 * rehearsal, taken again for real): out of every list it was entered in. A
 * row the sample itself brought is named by its label, and stays on its list.
 */
export async function unlistRow(meta: MetaDb, target: { connectionId: string; db: Kysely<SourceDatabase>; table: ResolvedTable }, pk: Row): Promise<void> {
  const db = asDb(target.db);
  for (const { ledger, seq } of await ledgersListing(meta, db, target.connectionId, target.table, pk)) {
    await db.deleteFrom(ledger as never).where('seq' as never, '=', seq as never).where('label' as never, 'is', null as never).execute();
  }
}

/** Whether a table holds a ledger's receipts: a source and a line, each by the table's stored name and the row's key. */
export function isReceipts(table: ResolvedTable): boolean {
  const named = (name: string) => table.table.columns.find((column) => column.name === name);
  return named('source_table')?.tableRef === true && named('line_table')?.tableRef === true && named('source_row') !== undefined && named('source_line') !== undefined;
}

/**
 * What an add-on's ledger wrote for a row before the row was entered as
 * sample data (a rehearsal's booking, listed once its write was done): the
 * receipts that name it, and the rows written on them, entered in the same
 * lists. Left out, a receipt would read as a record that uses the row and
 * keep it. Later postings are heard as they are written ({@link sampleWritesOf}).
 */
export async function listReceiptsOf(meta: MetaDb, target: { connectionId: string; db: Kysely<SourceDatabase>; dialect: string; table: ResolvedTable }, view: SnapshotView, pk: Row, lists: readonly SampleList[], at: number): Promise<void> {
  if (target.table.primaryKey.length !== 1) return;
  const receipts = view.model.tables.flatMap((model) => {
    const table = model.system || model.excluded === true ? null : view.table(model.id);
    return table !== null && table.primaryKey.length === 1 && isReceipts(table) ? [table] : [];
  });
  if (receipts.length === 0) return;
  const stored = storedTableRef(await tableRefIndex(meta, target.connectionId, view.model), target.table.id);
  const key = String(pk[target.table.primaryKey[0]!]);
  const db = asDb(target.db);
  for (const table of receipts) {
    const receiptKey = table.primaryKey[0]!;
    const found = (await db
      .selectFrom(table.id as never)
      .select(receiptKey as never)
      .where((eb) => eb.or([eb.and([eb('source_table' as never, '=', stored as never), eb('source_row' as never, '=', key as never)]), eb.and([eb('line_table' as never, '=', stored as never), eb('source_line' as never, '=', key as never)])]))
      .orderBy(receiptKey as never)
      .execute()) as Row[];
    if (found.length === 0) continue;
    const from = [{ table: target.table, pk }];
    for (const receipt of found) await listMadeRow(meta, { ...target, view, table }, { [receiptKey]: receipt[receiptKey] }, lists, at, from);
    const ids = found.map((receipt) => receipt[receiptKey]);
    for (const model of view.model.tables) {
      const link = model.system || model.excluded === true ? undefined : model.columns.find((column) => column.name === RECEIPT_LINK && column.references?.tableId === table.id);
      if (link === undefined) continue;
      const written = view.table(model.id);
      const rows = (await db.selectFrom(written.id as never).select(written.primaryKey as never).where(link.name as never, 'in', ids as never).execute()) as Row[];
      for (const row of rows) await listMadeRow(meta, { ...target, view, table: written }, keyOf(written, row), lists, at, from);
    }
  }
}

/** A row as a write found it and as it left it. */
export interface RowImages {
  /** Null: the write read no row first (nothing on the table is worked out from it), and moved the columns it set. */
  before: Row | null;
  after: Row;
  /**
   * The columns the write itself set. A job reads its rows, then writes them one by one: what a person changed in
   * between differs from the row it read, and is theirs. Absent: the row was read as it was written (under its lock).
   */
  set?: ReadonlySet<string> | undefined;
}

/**
 * A sample row a write of Adminium's own moved (a timed move: a held sample
 * order expired; a total another owner's sample row fed) recorded again as
 * it now stands — in EVERY list that names it — so "Remove sample data" still
 * takes it for a sample row rather than a row somebody changed. A row no
 * sample brought in is left alone.
 *
 * With the write's `images`, only the columns it moved are recorded, and only
 * where the list still knew the value it moved: a column a person had changed
 * before stays changed by them. Whether the row is on a list.
 */
export async function rehashSampleRow(
  meta: MetaDb,
  target: { connectionId: string; db: Kysely<SourceDatabase>; dialect: string; table: ResolvedTable },
  pk: Row,
  images?: RowImages,
): Promise<boolean> {
  const db = asDb(target.db);
  const listed = await ledgersListing(meta, db, target.connectionId, target.table, pk);
  if (listed.length === 0) return false;
  const now = images?.after ?? (await fetchByPk(db, target.table, pk));
  if (now === undefined) return true;
  for (const entry of listed) {
    const recorded = JSON.parse(entry.colHashes) as Record<string, string>;
    const recordedAsDays = Object.prototype.hasOwnProperty.call(recorded, LEDGER_DATES_AS_DAYS);
    const read = (row: Row) => hashRow(row, target.table, target.dialect !== 'sqlite' && !recordedAsDays);
    const after = read(now);
    let hashes = after.colHashes;
    let whole = true;
    if (images !== undefined) {
      const before = images.before === null ? null : read(images.before).colHashes;
      const moved = (column: string, hash: string): boolean =>
        before === null ? images.set?.has(column) === true : images.set?.has(column) !== false && before[column] !== hash && (recorded[column] === undefined || recorded[column] === before[column]);
      hashes = { ...recorded };
      delete hashes[LEDGER_DATES_AS_DAYS];
      for (const [column, hash] of Object.entries(after.colHashes)) if (moved(column, hash)) hashes[column] = hash;
      whole = Object.entries(after.colHashes).every(([column, hash]) => hashes[column] === hash);
    }
    await db
      .updateTable(entry.ledger as never)
      // A row that still reads as changed never matches as a whole: its columns say which.
      .set({ row_hash: whole ? after.rowHash : '', col_hashes: JSON.stringify(recordedAsDays ? { ...hashes, [LEDGER_DATES_AS_DAYS]: '1' } : hashes) } as never)
      .where('seq' as never, '=', entry.seq as never)
      .execute();
  }
  return true;
}

/** Rows a write of Adminium's own may move or make that the write service never sees ({@link ownWrite}). */
export interface OwnRows {
  table: ResolvedTable;
  /** The rows looked at: those with one of these values in this column. Absent: every row of the table a sample list names. */
  where?: { column: string; values: readonly unknown[] } | undefined;
  /** The columns the write sets: only these are heard, so what a person writes at the same moment stays theirs. Absent: all of them. */
  set?: ReadonlySet<string> | undefined;
  /** The lists a row the write makes here goes on: the caller knows it hangs on their sample rows. Absent: a new row is not heard. */
  makes?: readonly SampleList[] | undefined;
}

/** What {@link ownWrite} hands its caller: put around the statements, on the handle (the transaction) that makes them. */
export type AroundOwnRows = <T>(db: unknown, work: () => Promise<T>) => Promise<T>;

/** {@link ownWrite}, for a connection its holder has bound. */
export type OwnWriter = <T>(about: readonly OwnRows[], run: (around: AroundOwnRows) => Promise<T>) => Promise<T>;

/**
 * STATEMENTS OF ADMINIUM'S OWN THAT NO SAVE CARRIES (a desk's sweep, a link a
 * retention run empties, a column an update fills): the write service never
 * sees them, so the sample lists would never hear of them, and the rows they
 * moved would read as changed by a person. Put around such statements, this
 * reads the rows before and after, on the same handle, and once `run` is done
 * records what moved ({@link rehashSampleRow}) and lists what was made.
 *
 * Only for what no person asked for of these rows. A database with no sample
 * list costs one read of Adminium's own store. Telling the lists never fails
 * the write: a row not heard is kept.
 */
export async function ownWrite<T>(
  meta: MetaDb,
  at: { connectionId: string; view: SnapshotView; db: unknown; dialect: string },
  about: readonly OwnRows[],
  run: (around: AroundOwnRows) => Promise<T>,
): Promise<T> {
  const records = about.length === 0 ? [] : await appTablesRepo(meta).forConnection(at.connectionId);
  if (!records.some((record) => record.role === 'sample-ledger' && record.state === 'created')) return run((_db, work) => work());
  const base = asDb(at.db);
  return entering(at.connectionId, async () => {
    // Read before the caller's transaction begins: on SQLite a second read inside it would wait for it for ever.
    const wanted: { rows: OwnRows; column: string | null; values: readonly unknown[]; keys: readonly Row[] }[] = [];
    for (const rows of about) {
      if (rows.table.primaryKey.length === 0) continue;
      const keys = rows.where === undefined ? [...(await samplePksOf(meta, base, at.connectionId, rows.table)).values()] : [];
      const single = rows.table.primaryKey.length === 1 ? rows.table.primaryKey[0]! : null;
      if (rows.where !== undefined) wanted.push({ rows, column: rows.where.column, values: rows.where.values, keys: [] });
      else if (single !== null) wanted.push({ rows, column: single, values: keys.map((key) => key[single]), keys: [] });
      else wanted.push({ rows, column: null, values: [], keys });
    }
    const images = async (db: Kysely<SourceDatabase>, seenBefore?: readonly Map<string, Row>[]): Promise<Map<string, Row>[]> => {
      const out: Map<string, Row>[] = [];
      for (const [index, { rows, column, values, keys }] of wanted.entries()) {
        const found = new Map<string, Row>();
        const add = (row: Row): void => {
          const id = keyIdOf(rows.table, keyOf(rows.table, row));
          if (id !== null) found.set(id, row);
        };
        if (column !== null)
          for (let from = 0; from < values.length; from += 500) {
            const page = (await db.selectFrom(rows.table.id as never).selectAll().where(sql.ref(column), 'in', values.slice(from, from + 500) as never).execute()) as Row[];
            page.forEach(add);
          }
        // The write may have moved the very column a row was found by (a link it emptied): that row again, by its key.
        const again = [...(seenBefore?.[index] ?? [])].filter(([id]) => !found.has(id)).map(([, row]) => keyOf(rows.table, row));
        for (const key of [...keys, ...again]) {
          const row = await fetchByPk(db, rows.table, key);
          if (row !== undefined) add(row);
        }
        out.push(found);
      }
      return out;
    };
    // The last go's: a transaction given up in a lock race runs again, and only what stands was moved.
    let seen: { before: Map<string, Row>[]; after: Map<string, Row>[] } | null = null as { before: Map<string, Row>[]; after: Map<string, Row>[] } | null;
    const done = await run(async (db, work) => {
      const handle = asDb(db);
      const before = await images(handle);
      const out = await work();
      seen = { before, after: await images(handle, before) };
      return out;
    });
    await (async () => {
      if (seen === null) return;
      const { before, after } = seen;
      for (const [index, { rows }] of wanted.entries()) {
        const place = { connectionId: at.connectionId, db: base, dialect: at.dialect, view: at.view, table: rows.table };
        for (const [id, row] of after[index]!) {
          const was = before[index]!.get(id);
          const pk = keyOf(rows.table, row);
          if (was === undefined) {
            if (rows.makes !== undefined && rows.makes.length > 0) await listMadeRow(meta, place, pk, rows.makes, Date.now());
            continue;
          }
          const { rowHash } = hashRow(was, rows.table);
          if (hashRow(row, rows.table).rowHash === rowHash) continue;
          if (await rehashSampleRow(meta, place, pk, { before: was, after: row, set: rows.set })) await renewRehearsalRow(meta, at.connectionId, rows.table.id, pk);
        }
      }
    })().catch(() => undefined);
    return done;
  });
}

/** What one write did, once it has committed: told by the write service (`WriteServiceOptions.samples`). */
export interface SampleWrite {
  connectionId: string;
  view: SnapshotView;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  context: Pick<WriteContext, 'origin' | 'actor' | 'rehearsedBy'>;
  created?: readonly { table: ResolvedTable; row: Row }[] | undefined;
  changed?: readonly { table: ResolvedTable; pk: Row; before: Row | null; after: Row | null; set: ReadonlySet<string> }[] | undefined;
  /** The rows of other tables the write's own moves moved. */
  effects?: readonly EffectWritten[] | undefined;
  /** Rows moved beside the write's own, in columns nobody set by hand (a time that follows a time, a kept place let go). */
  aside?: readonly MovedAside[] | undefined;
  /** What the write handed to an add-on's ledger. */
  postings?: readonly PostedOutcome[] | undefined;
}

/** The writes nobody asked for by hand: a job of Adminium's, a rule, a ledger, the membership door. */
const OWN: ReadonlySet<WriteOrigin> = new Set<WriteOrigin>(['automation', 'membership', 'ledger']);

/** Keeps the sample lists in step with Adminium's own writes; see the head of this file. */
export function sampleWritesOf(meta: MetaDb): { written(write: SampleWrite): Promise<void> } {
  return {
    async written(write) {
      // Rows brought in, a sample's own among them: whoever brings them keeps the list (`sample-data.ts`).
      if (write.context.origin === 'import') return;
      const own = OWN.has(write.context.origin);
      await (own ? entering(write.connectionId, () => heard(write, own)) : heard(write, own));
    },
  };

  async function heard(write: SampleWrite, own: boolean): Promise<void> {
    const by = write.context.rehearsedBy;
    // A rehearsal goes on with the rows it made (a class booked, then cancelled): no change of the owner's.
    const theirs: NonNullable<SampleWrite['changed']>[number][] = [];
    if (!own && by !== undefined) for (const one of write.changed ?? []) if ((await rehearsalRowOwner(meta, write.connectionId, one.table.id, one.pk)) === by) theirs.push(one);
    const changed = [
      ...(own ? (write.changed ?? []).filter((one) => one.before !== null) : []),
      // A row a move moved, or a ledger wrote, was moved by nobody's hand, whoever made the write.
      ...(write.effects ?? []).map((effect) => ({ set: undefined, table: write.view.table(effect.table), pk: effect.pk, before: effect.before as Row | null, after: effect.after })),
      ...(write.postings ?? []).flatMap((posting) => posting.written.filter((row) => row.before !== null).map((row) => ({ set: undefined, table: row.table, pk: keyOf(row.table, row.row), before: row.before, after: row.row as Row | null }))),
    ];
    // A rule's rows are entered by the row its run came from (`automations/sample-rows.ts`), a membership's by its mode.
    const created = write.context.origin === 'automation' && write.context.actor?.kind === 'system' ? (write.created ?? []) : [];
    const posted = (write.postings ?? []).filter((posting) => posting.record !== undefined && ((posting.receipts ?? []).length > 0 || posting.written.some((row) => row.before === null)));
    const aside = write.aside ?? [];
    if (aside.length === 0 && changed.length === 0 && theirs.length === 0 && created.length === 0 && posted.length === 0) return;
    const records = await appTablesRepo(meta).forConnection(write.connectionId);
    if (!records.some((record) => record.role === 'sample-ledger' && record.state === 'created')) return;
    const at = (table: ResolvedTable) => ({ connectionId: write.connectionId, db: write.db, dialect: write.dialect, view: write.view, table });
    for (const { table, pk, before, after, set } of changed) {
      if (before === null || after === null || !(await rehashSampleRow(meta, at(table), pk, { before, after, set }))) continue;
      // Moved on by Adminium, days later as it may be: what is said of it is still the rehearsal's.
      await renewRehearsalRow(meta, write.connectionId, table.id, pk);
    }
    for (const { table, pk, before } of aside) {
      const now = await fetchByPk(asDb(write.db), table, pk);
      if (now !== undefined) await rehashSampleRow(meta, at(table), pk, { before, after: now, set: new Set(Object.keys(before)) });
    }
    for (const { table, pk, before, after, set } of theirs) if (after !== null) await rehashSampleRow(meta, at(table), pk, { before, after, set });
    for (const { table, row } of created) {
      const lists = await listsOfParents(meta, write, table, row);
      if (lists.length > 0) await listMadeRow(meta, at(table), keyOf(table, row), lists, Date.now());
    }
    // What a sample row's own save handed to a ledger is the sample's: the receipt names that row and nothing else.
    for (const posting of posted) {
      const lists = await sampleListsNaming(meta, write.db, write.connectionId, posting.record!.table, posting.record!.pk);
      if (lists.length === 0) continue;
      const from = [{ table: posting.record!.table, pk: posting.record!.pk }];
      for (const { table, pk } of posting.receipts ?? []) await listMadeRow(meta, at(table), pk, lists, Date.now(), from);
      for (const { table, row, before } of posting.written) if (before === null) await listMadeRow(meta, at(table), keyOf(table, row), lists, Date.now(), from);
    }
  }
}

const keyOf = (table: ResolvedTable, row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));

/** Where a row Adminium made is, for the questions asked of it here. */
type MadeAt = Pick<SampleWrite, 'connectionId' | 'view' | 'db'>;

/**
 * The lists a row Adminium made belongs in: those of the rows it links to,
 * when everything it says is the sample's ({@link saysSample}). A row that
 * links to nothing is on none.
 */
async function listsOfParents(meta: MetaDb, write: MadeAt, table: ResolvedTable, row: Row): Promise<SampleList[]> {
  const found = await saysSample(meta, write, table, row);
  return found === null ? [] : found;
}

/**
 * Whether everything a row made by Adminium says is of the sample: the lists
 * of the rows it links to, or null when it is real. One real record among its
 * links — a member's booking of a sample class — and it is real, unless a
 * sample row it links to was listed naming that same record: the strike for a
 * rehearsed booking is the rehearsal's too, though it names who it was
 * rehearsed for. It is real as well when
 * an address, a phone number or a name written in it is not one a sample row
 * holds: a letter about a sample class to a guest known by address alone.
 * Whatever cannot be told is real, and stays. `about`: the sample row a rule
 * ran from, whose words the row may repeat.
 */
export async function saysSample(meta: MetaDb, write: MadeAt, table: ResolvedTable, row: Row, about?: Row): Promise<SampleList[] | null> {
  const out = new Map<string, SampleList>();
  const linked: Row[] = about === undefined ? [] : [about];
  const samples: { table: ResolvedTable; row: Row }[] = [];
  const real: { table: ResolvedTable; key: string; value: unknown }[] = [];
  for (const column of table.table.columns) {
    const value = row[column.name];
    if (value === null || value === undefined) continue;
    const to = linkOf(column);
    if (to === null || (to.table === table.id && table.primaryKey.length === 1 && String(row[table.primaryKey[0]!]) === String(value))) continue;
    let parent: ResolvedTable;
    try {
      parent = write.view.table(to.table);
    } catch {
      return null;
    }
    if (parent.primaryKey.length !== 1 || parent.primaryKey[0] !== to.key) return null;
    const lists = await sampleListsNaming(meta, write.db, write.connectionId, parent, { [to.key]: value });
    if (lists.length === 0) {
      real.push({ table: parent, key: to.key, value });
      continue;
    }
    for (const list of lists) out.set(list.ledger, list);
    const found = await fetchByPk(asDb(write.db), parent, { [to.key]: value });
    if (found === undefined) continue;
    linked.push(found);
    samples.push({ table: parent, row: found });
  }
  for (const one of real) {
    if (!(await listedNaming(meta, write, samples, one))) return null;
    const found = await fetchByPk(asDb(write.db), one.table, { [one.key]: one.value });
    if (found !== undefined) linked.push(found);
  }
  const said = personalWords(table, row);
  if (said.size === 0) return [...out.values()];
  const held = new Set(linked.flatMap((one) => Object.values(one).flatMap((value) => (typeof value === 'string' ? [spelled(value), ...addressesIn(value)] : []))));
  for (const word of said) if (!held.has(word) && !(await onlySampleRowsHold(meta, write, word, { table: table.id, key: sampleKeyOf(table, row) }))) return null;
  return [...out.values()];
}

/** Whether one of these sample rows was entered in its list naming a real record, and names it still: a rehearsal's row, never one somebody pointed at it since. */
async function listedNaming(meta: MetaDb, write: MadeAt, samples: readonly { table: ResolvedTable; row: Row }[], real: { table: ResolvedTable; key: string; value: unknown }): Promise<boolean> {
  for (const { table, row } of samples) {
    const naming = table.table.columns.filter((column) => column.references?.tableId === real.table.id && column.references.column === real.key && row[column.name] != null && String(row[column.name]) === String(real.value));
    if (naming.length === 0) continue;
    const { colHashes } = hashRow(row, table);
    for (const entry of await ledgersListing(meta, asDb(write.db), write.connectionId, table, keyOf(table, row))) {
      const recorded = JSON.parse(entry.colHashes) as Record<string, string>;
      if (naming.some((column) => recorded[column.name] === colHashes[column.name])) return true;
    }
  }
  return false;
}

const spelled = (value: string): string => value.trim().toLowerCase();
const addressesIn = (value: string): string[] => (value.match(/[^\s"'<>(),;:\\[\]]+@[^\s"'<>(),;:\\[\]]+\.[^\s"'<>(),;:\\[\].]+/g) ?? []).map(spelled);

/** Whether a column says who somebody is: marked or read as personal, or a name by its name (`guest_name`). */
function namesSomebody(column: ResolvedTable['table']['columns'][number]): boolean {
  const primary = column.semantics?.primary;
  return (column.semantics?.flags.pii ?? null) !== null || primary === 'email' || primary === 'phone' || primary === 'person-name' || /(^|_)name$/i.test(column.name);
}

/** What a row says of a person by itself: the words of its personal columns, and every address in any text. A copy kept in step is the linked row's word. */
function personalWords(table: ResolvedTable, row: Row): Set<string> {
  const out = new Set<string>();
  for (const column of table.table.columns) {
    const value = row[column.name];
    if (value === null || value === undefined || column.references !== null || column.copy?.mode === 'always') continue;
    const text = typeof value === 'string' ? value : typeof value === 'object' && !(value instanceof Date) && !Buffer.isBuffer(value) ? JSON.stringify(value) : null;
    if (text === null) continue;
    for (const address of addressesIn(text)) out.add(address);
    if (typeof value === 'string' && spelled(value) !== '' && namesSomebody(column)) out.add(spelled(value));
  }
  return out;
}

/** Whether a word somebody is known by is held by sample rows, and by no other row of the database but the one asked about. */
async function onlySampleRowsHold(meta: MetaDb, write: MadeAt, word: string, asked: { table: string; key: string | null }): Promise<boolean> {
  let held = false;
  for (const model of write.view.model.tables) {
    if (model.system || model.excluded === true) continue;
    const columns = model.columns.filter((column) => ['text', 'varchar'].includes(column.logicalType) && namesSomebody(column));
    if (columns.length === 0) continue;
    let table: ResolvedTable;
    try {
      table = write.view.table(model.id);
    } catch {
      continue;
    }
    if (table.primaryKey.length === 0) continue;
    const found = (await asDb(write.db)
      .selectFrom(table.id as never)
      .select(table.primaryKey as never)
      .where((eb) => eb.or(columns.map((column) => sql<boolean>`lower(${sql.ref(column.name)}) = ${word}` as never)))
      .limit(50)
      .execute()) as Row[];
    const rows = found.filter((one) => table.id !== asked.table || sampleKeyOf(table, one) !== asked.key);
    if (rows.length === 0) continue;
    const samples = await sampleKeysOf(meta, asDb(write.db), write.connectionId, table);
    if (found.length === 50 || !rows.every((one) => samples.has(sampleKeyOf(table, one) ?? ''))) return false;
    held = true;
  }
  return held;
}
