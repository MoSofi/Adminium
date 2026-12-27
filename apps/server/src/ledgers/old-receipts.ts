// SPDX-License-Identifier: MIT
/**
 * OLD RECEIPTS SET ASIDE.
 *
 * A receipt (`crud/ledger-receipts.ts`) names a row by its table and its key,
 * and a key may be given again: an app removed with its tables and installed
 * once more counts from one, and SQLite hands out the number of the last row
 * deleted. The new row would then find its phases "done", and what it hands
 * over would be left out without a word: a sale that takes no stock.
 *
 * So the receipts of a row that is gone are set aside. They are never
 * deleted: the add-on's own rows point at them. The table they name gets the
 * receipt's own number behind it (`shop:orders~812`), which is no table's
 * name, so no row is ever taken for theirs again, and two of them never meet
 * in the receipt table's key. An add-on's own rows that name such a row (which
 * stock a product takes, which card paid an order) go with them, by the same
 * mark (`ledgers/old-links.ts`).
 *
 * Three moments: an app's tables are dropped (`apps/removal.ts`); a row is
 * made under a number the database counted (`setAsideForNew`: nothing can
 * name it yet); and once a server start, for what was dropped before this was
 * known (`lookForOldReceipts`).
 *
 * WHEN IN DOUBT IT STAYS. A link is set aside only where its row is surely
 * gone. A row that brings its key — from a file, from a copy, typed by a
 * person — is the old row come back, and keeps what names it.
 */
import type { Dialect } from '@adminium/engine';
import { appTablesRepo, auditRepo, realTableOf, type AppTableRecord, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { bindWriteValue } from '../crud/write-values.js';
import { tableIdOrNull } from '../installs/table-id.js';
import { keysOf, linksOf, linksToTables, setLinksAside } from './old-links.js';
import { asideOf, MARK, receiptTablesOf, type Where } from './set-aside.js';

type Db = Kysely<SourceDatabase>;

const STEP = 500;

/** Gives the receipts a condition picks a table's name no table has. How many. */
async function setAside(db: Db, dialect: Dialect, receipts: ResolvedTable, where: Where): Promise<number> {
  const aside = (name: string) => asideOf(dialect, receipts, name);
  const done = await db
    .updateTable(receipts.id as never)
    .set({ source_table: aside('source_table'), line_table: sql`case when ${sql.ref('line_table')} = '' then '' else ${aside('line_table')} end` } as never)
    .where(where as never)
    .executeTakeFirst();
  return Number(done.numUpdatedRows ?? 0n);
}

/** Every receipt that names one of these tables, as the source or as the line; `before`: only those written earlier. */
const namesOneOf = (receipts: ResolvedTable, dialect: Dialect, refs: readonly string[], before?: number): Where => {
  const bound = before === undefined ? undefined : bindWriteValue(receipts.columns.get('at')!, new Date(before).toISOString(), dialect);
  return (eb) => eb.and([eb.or([eb(sql.ref('source_table'), 'in', refs), eb(sql.ref('line_table'), 'in', refs)]), ...(bound === undefined ? [] : [eb(sql.ref('at'), '<', bound)])]);
};

const anyOf = async (db: Db, receipts: ResolvedTable, where: Where): Promise<boolean> => (await db.selectFrom(receipts.id as never).select(sql`1`.as('n')).where(where as never).limit(1).executeTakeFirst()) !== undefined;

/** What was set aside: receipts together, and an add-on's own rows by their table. */
export interface SetAside {
  receipts: number;
  links: Map<string, number>;
}

/** The tables apps and add-ons made here or use, an add-on's that was taken away among them: their ids. */
const keptTables = (view: SnapshotView, records: readonly AppTableRecord[]): ReadonlySet<string> =>
  new Set(records.flatMap((record) => (record.state === 'dropped' || record.state === 'pending' ? [] : (tableIdOrNull(view.model, realTableOf(record)) ?? []))));

/**
 * What names tables that were dropped, by their stored names (`shop:orders`):
 * receipts, and the add-ons' own rows, in tables of an add-on that is away
 * too (`kept`). `before`: only what is known to be older. A receipt says when
 * it was written, and so when the rows of its round were; any other row does
 * not, and is left.
 */
export async function setAsideForDropped(db: Db, dialect: Dialect, view: SnapshotView, refs: readonly string[], kept: ReadonlySet<string>, before?: number): Promise<SetAside> {
  const done: SetAside = { receipts: 0, links: new Map() };
  if (refs.length === 0) return done;
  // The rows of a round first: their age is read from its receipt.
  for (const link of linksOf(view, kept)) {
    const where = linksToTables(db, dialect, link, refs, before);
    if (where !== null && (await anyOf(db, link.table, where))) done.links.set(link.table.name, (done.links.get(link.table.name) ?? 0) + (await setLinksAside(db, dialect, link, where)));
  }
  for (const receipts of receiptTablesOf(view, kept)) {
    const where = namesOneOf(receipts, dialect, refs, before);
    // Asked first: an update that finds nothing still holds a stretch of the index on MySQL.
    if (await anyOf(db, receipts, where)) done.receipts += await setAside(db, dialect, receipts, where);
  }
  return done;
}

/** A row just made: its key as text, and whether the database counted it. */
export interface MadeKey {
  key: string;
  counted: boolean;
}

/** Whether a row's values hold its whole key: the row was given it, by its writer. */
const bringsKey = (table: ResolvedTable, values: Row): boolean => table.primaryKey.every((column) => values[column] !== undefined && values[column] !== null);
const keyText = (table: ResolvedTable, row: Row): string => table.primaryKey.map((column) => String(row[column])).join('/');

/** The keys of rows just made, from the values written and the keys read back (in any order). */
export function madeKeys(table: ResolvedTable, values: readonly Row[], stored: readonly Row[]): MadeKey[] {
  const brought = new Set(values.filter((row) => bringsKey(table, row)).map((row) => keyText(table, row)));
  const keys = stored.map((row) => keyText(table, row));
  // One read back in another spelling than it was written: which rows were counted is not known, so none is said to be.
  const unknown = keys.filter((key) => brought.has(key)).length < brought.size;
  return keys.map((key) => ({ key, counted: !unknown && !brought.has(key) }));
}

/**
 * What names rows just made, set aside by the write that made them and before
 * anything of theirs is posted or linked: all of it is of rows gone since.
 * One question for all tables that could name them, and mostly the only one.
 *
 * Receipts for every new row: one that stayed would say its phases are done.
 * Links only for a row whose number the database counted: one that brought its
 * key is the row they name. `lines`: whether a receipt may name them as a line.
 * `except`: tables that may name them already, by their ids (a sample's own rows).
 */
export async function setAsideForNew(db: Db, dialect: Dialect, view: SnapshotView, made: { ref: string; keys: readonly MadeKey[]; receipts: boolean; lines: boolean; except?: ReadonlySet<string> }): Promise<void> {
  interface Place {
    table: ResolvedTable;
    where: (keys: readonly string[]) => Where;
    aside: (where: Where) => Promise<unknown>;
  }
  const look = async (places: readonly Place[], keys: readonly string[]): Promise<void> => {
    const asked = places.filter((place) => made.except?.has(place.table.id) !== true);
    for (let i = 0; asked.length > 0 && i < keys.length; i += STEP) {
      const some = keys.slice(i, i + STEP);
      const found = (await db
        .selectNoFrom((eb) => asked.map((place, n) => eb.exists(eb.selectFrom(place.table.id as never).select(sql`1`.as('n')).where(place.where(some) as never)).as(`p${String(n)}`)))
        .executeTakeFirstOrThrow()) as Record<string, unknown>;
      for (const [n, place] of asked.entries()) if (Number(found[`p${String(n)}`]) === 1) await place.aside(place.where(some));
    }
  };
  const receipts = (made.receipts ? receiptTablesOf(view) : []).flatMap((table): Place[] => {
    const aside = (where: Where) => setAside(db, dialect, table, where);
    const named = (name: string, row: string) => (keys: readonly string[]): Where => (eb) => eb.and([eb(sql.ref(name), '=', made.ref), eb(sql.ref(row), 'in', keys)]);
    return [{ table, aside, where: named('source_table', 'source_row') }, ...(made.lines ? [{ table, aside, where: named('line_table', 'source_line') }] : [])];
  });
  const links = linksOf(view).map(
    (link): Place => ({
      table: link.table,
      where: (keys) => (eb) => eb.and([eb(sql.ref(link.names), '=', made.ref), eb(sql.ref(link.row), 'in', keys)]),
      aside: async (where) => {
        const ids = await keysOf(db, link, where);
        await setLinksAside(db, dialect, link, where);
        note({ connectionId: view.connectionId, table: link.table, column: link.names, ref: made.ref, ids });
      },
    }),
  );
  await look([...receipts, ...links], made.keys.filter((one) => one.counted).map((one) => one.key));
  await look(receipts, made.keys.filter((one) => !one.counted).map((one) => one.key));
}

export interface OldReceiptsDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  warn: (fields: Record<string, unknown>, message: string) => void;
}

export const LINKS_ASIDE_ACTION = 'ledger.links-set-aside';

/** One line for each table with rows set aside, and how many: why what an add-on knew of a row is not there any more. */
async function sayLinksAside(meta: MetaDb, connectionId: string, tables: readonly string[], links: ReadonlyMap<string, number>): Promise<void> {
  for (const [table, count] of links) if (count > 0) await auditRepo(meta).append({ actorKind: 'system', actorLabel: 'System', category: 'data', action: LINKS_ASIDE_ACTION, connectionId, changes: { after: { table, setAside: count, named: [...tables] } } });
}

interface Noted {
  connectionId: string;
  table: ResolvedTable;
  column: string;
  ref: string;
  ids: string[];
  /** Whether it was looked for once, and not all of it was there: its write had not committed, or never did. */
  asked?: true;
}
/** What new rows set aside, not said yet: noted inside their transaction, said once it is seen to have committed. */
const NOTED = new Map<string, Noted>();
const NOTED_MAX = 1_000;

function note(one: Noted): void {
  if (one.ids.length === 0) return;
  const key = JSON.stringify([one.connectionId, one.table.id, one.column, one.ref]);
  const had = NOTED.get(key);
  if (had !== undefined) for (const id of one.ids) had.ids.push(id);
  else if (NOTED.size < NOTED_MAX) NOTED.set(key, one);
}

/** Says what new rows set aside since the last turn. Only what the database shows: a save that failed set nothing aside. */
export async function saySetAside(deps: OldReceiptsDeps, connectionId: string): Promise<void> {
  const mine = [...NOTED].filter(([, one]) => one.connectionId === connectionId);
  if (mine.length === 0) return;
  const { db } = await deps.manager.data(connectionId);
  for (const [key, one] of mine) {
    NOTED.delete(key);
    const ids = [...new Set(one.ids)];
    let there = 0;
    for (let i = 0; i < ids.length; i += STEP) {
      const rows = (await db.selectFrom(one.table.id as never).select(sql.ref(one.column).as('name') as never).where(sql.ref(one.table.primaryKey[0]!), 'in', ids.slice(i, i + STEP) as never).execute()) as Row[];
      there += rows.filter((row) => String(row['name']).includes(MARK)).length;
    }
    if (there < ids.length && one.asked !== true) note({ ...one, ids, asked: true });
    else await sayLinksAside(deps.meta, connectionId, [one.ref], new Map([[one.table.name, there]]));
  }
}

/**
 * An app's tables were just dropped. Whether all that named them is set aside
 * now. Never throws: the tables are gone either way, and a later look finds
 * what is left.
 */
export async function dropReceiptsOf(deps: OldReceiptsDeps, connectionId: string, refs: readonly string[]): Promise<boolean> {
  try {
    const view = await deps.viewFor(connectionId);
    if (view === null) return false;
    const { db, dialect } = await deps.manager.data(connectionId);
    const done = await setAsideForDropped(db, dialect, view, refs, keptTables(view, await appTablesRepo(deps.meta).forConnection(connectionId)));
    await sayLinksAside(deps.meta, connectionId, refs, done.links);
    return true;
  } catch (error) {
    deps.warn({ err: error, connectionId, tables: refs }, 'the old receipts of dropped tables could not be set aside; the next start of the server does it');
    return false;
  }
}

export const OLD_RECEIPTS_ACTION = 'ledger.receipts-set-aside';
const UNINSTALLED = 'app.uninstalled';
const INSTALLED = 'app.installed';

/** What an audit entry says the thing was afterwards. */
const afterOf = (changes: unknown): Record<string, unknown> | undefined => (typeof changes === 'string' ? (JSON.parse(changes) as { after?: Record<string, unknown> } | null) : (changes as { after?: Record<string, unknown> } | null))?.after;
const namesOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** What a table's rows say of an uninstall: all made since (`since`, none at all too), some older, or nothing that could be told. */
type Rows = 'since' | 'older' | 'unknown';

/**
 * When a table's rows were made, by a column Adminium fills with the moment a
 * row is made. A row made before its table was dropped came back with a copy.
 */
async function rowsSince(db: Db, dialect: Dialect, view: SnapshotView, id: string, at: number): Promise<Rows> {
  const table = view.table(id);
  const any = async (where?: Where): Promise<boolean> => {
    const rows = db.selectFrom(table.id as never).select(sql`1`.as('n')).limit(1);
    return (await (where === undefined ? rows : rows.where(where as never)).executeTakeFirst()) !== undefined;
  };
  if (!(await any())) return 'since';
  const made = view.model.tables.find((one) => one.id === id)?.columns.find((column) => {
    if (column.logicalType !== 'timestamp' && column.logicalType !== 'timestamptz') return false;
    const { stamp } = column;
    if (stamp !== undefined) return stamp.set === 'now' && stamp.on === 'create' && stamp.notEarlier !== true;
    return column.semantics?.primary === 'created-at';
  });
  const column = made === undefined ? undefined : table.columns.get(made.name);
  if (column === undefined) return 'unknown';
  const moment = sql.ref(column.name);
  if (await any((eb) => eb(moment, '<', bindWriteValue(column, new Date(at).toISOString(), dialect)))) return 'older';
  return (await any((eb) => eb(moment, 'is', null))) ? 'unknown' : 'since';
}

/**
 * What was dropped before receipts were set aside with it. Only what is known
 * for sure: the audit log says which tables an uninstall dropped, and when; a
 * receipt written before that moment is of a row that went with them.
 *
 * An install decides it. While the app is not installed again its tables may
 * be back from a copy, rows and receipts together, and nothing new can take a
 * number there: nothing is done. An install that found the table there says it
 * is such a copy; one that made it says the old rows are gone. And what an
 * uninstall set aside itself (`setAside`) is never looked for again: names it
 * left none of can only have come back with a copy.
 *
 * Each uninstall is followed up once, and the table's record keeps that
 * (`receiptsLookedAt`): a copy may be put back at any later time, over the
 * tables of the new install, and the log would say the same as before. One put
 * back already shows in the rows: with any of the app's tables holding a row
 * older than the uninstall, all of them are left as they are, as they went
 * together and come back together. A table whose rows do not say when they
 * were made is left too, and that is said.
 *
 * Older receipts than the app's present install, with no such entry (the log
 * is kept for a time only, or says the tables stayed), are left as they are.
 * Where nothing says the tables stayed, that is said in the server's log and
 * in the audit log, once.
 */
export async function lookForOldReceipts(deps: OldReceiptsDeps, connectionId: string): Promise<{ aside: number; unsure: string[] }> {
  const view = await deps.viewFor(connectionId);
  if (view === null) return { aside: 0, unsure: [] };
  const { db, dialect } = await deps.manager.data(connectionId);
  const all = (await Promise.all((await deps.meta.db.selectFrom('adminium_app_tables').select('connectionId').distinct().execute()).map((row) => appTablesRepo(deps.meta).forConnection(row.connectionId)))).flat();
  const kept = keptTables(view, all.filter((record) => record.connectionId === connectionId));
  if (receiptTablesOf(view, kept).length === 0) return { aside: 0, unsure: [] };
  const records = all.filter((record) => record.role === 'app');
  const mine = records.filter((record) => record.connectionId === connectionId);
  /** An app's entries carry no database: with its tables on two of them, they do not say which. */
  const elsewhere = new Set(records.filter((record) => record.connectionId !== connectionId).map((record) => record.appKey));

  /** Dropped, and no install since; and those an install has made anew. */
  const waiting = new Map<string, number>();
  const dropped = new Map<string, number>();
  /** Those whose last uninstall was followed up before. */
  const looked = new Set<string>();
  const stayed = new Set<string>();
  const entries = await deps.meta.db.selectFrom('adminium_audit_log').select(['action', 'createdAt', 'changes']).where('action', 'in', [UNINSTALLED, INSTALLED]).orderBy('createdAt').orderBy('id').execute();
  for (const entry of entries) {
    const after = afterOf(entry.changes);
    const key = after?.['key'];
    if (typeof key !== 'string' || elsewhere.has(key)) continue;
    const names = (value: unknown): Set<unknown> => new Set(namesOf(value));
    const [gone, kept, found] = [names(after?.['dropped']), names((after?.['kept'] as { tables?: unknown } | undefined)?.tables), entry.action === INSTALLED ? names(after?.['reused']) : new Set<unknown>()];
    const made = entry.action === INSTALLED ? names(after?.['created']) : new Set<unknown>();
    for (const record of mine) {
      if (record.appKey !== key) continue;
      const ref = `${key}:${record.ref}`;
      if (gone.has(realTableOf(record))) {
        dropped.delete(ref);
        waiting.delete(ref);
        looked.delete(ref);
        if (after?.['setAside'] === true) continue;
        if (Number(entry.createdAt) <= Number(record.receiptsLookedAt ?? 0)) looked.add(ref);
        else waiting.set(ref, Number(entry.createdAt));
      }
      if (waiting.has(ref) && (made.has(realTableOf(record)) || made.has(record.ref))) {
        dropped.set(ref, waiting.get(ref)!);
        waiting.delete(ref);
      }
      if (kept.has(realTableOf(record))) stayed.add(ref);
      if (!found.has(realTableOf(record)) && !found.has(record.ref)) continue;
      dropped.delete(ref);
      waiting.delete(ref);
      // An install begun again finds the tables its first try made: that says nothing.
      if (after?.['resumed'] !== true) stayed.add(ref);
    }
  }
  const unsure: string[] = [];
  const named = async (ref: string, before: number): Promise<boolean> => {
    for (const receipts of receiptTablesOf(view, kept)) if (await anyOf(db, receipts, namesOneOf(receipts, dialect, [ref], before))) return true;
    return false;
  };
  const rows = new Map<AppTableRecord, Rows>();
  /** The uninstalls whose rows are back: an app, and when it left. */
  const back = new Set<string>();
  const uninstall = (record: AppTableRecord): string => `${record.appKey} ${String(dropped.get(`${record.appKey}:${record.ref}`))}`;
  for (const record of mine) {
    const at = dropped.get(`${record.appKey}:${record.ref}`);
    const id = tableIdOrNull(view.model, realTableOf(record));
    // Not read yet: decided once it is.
    if (at === undefined || id === null) continue;
    const say = await rowsSince(db, dialect, view, id, at);
    rows.set(record, say);
    if (say === 'older') back.add(uninstall(record));
  }
  let aside = 0;
  const links = new Map<string, number>();
  const cleared: string[] = [];
  for (const [record, say] of rows) {
    const ref = `${record.appKey}:${record.ref}`;
    const at = dropped.get(ref)!;
    if (back.has(uninstall(record))) continue;
    if (say === 'unknown') {
      if (await named(ref, at)) unsure.push(ref);
      continue;
    }
    cleared.push(ref);
    const done = await setAsideForDropped(db, dialect, view, [ref], kept, at);
    aside += done.receipts;
    for (const [table, count] of done.links) links.set(table, (links.get(table) ?? 0) + count);
  }
  await sayLinksAside(deps.meta, connectionId, cleared, links);

  const installs = await deps.meta.db.selectFrom('adminium_manifests').select(['id', 'installedAt']).execute();
  const since = new Map(installs.map((install) => [install.id, Number(install.installedAt)]));
  for (const record of mine) {
    const ref = `${record.appKey}:${record.ref}`;
    const installed = record.manifestId === null ? undefined : since.get(record.manifestId);
    if (installed === undefined || record.state !== 'created' || dropped.has(ref) || looked.has(ref) || stayed.has(ref)) continue;
    if (await named(ref, installed)) unsure.push(ref);
  }
  const told = await deps.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', OLD_RECEIPTS_ACTION).where('connectionId', '=', connectionId).execute();
  const said = new Set(told.flatMap((entry) => namesOf(afterOf(entry.changes)?.['unsure'])));
  const fresh = unsure.filter((ref) => !said.has(ref));
  if (fresh.length > 0) deps.warn({ connectionId, tables: fresh }, 'these tables have receipts older than their app, and nothing says whether the tables are older too: left as they are');
  if (aside > 0 || fresh.length > 0) {
    await auditRepo(deps.meta).append({ actorKind: 'system', actorLabel: 'System', category: 'data', action: OLD_RECEIPTS_ACTION, connectionId, changes: { after: { setAside: aside, tables: cleared, unsure: fresh } } });
  }
  // Last: what stopped before is followed up at the next start.
  for (const record of rows.keys()) await appTablesRepo(deps.meta).setReceiptsLooked(record.id, dropped.get(`${record.appKey}:${record.ref}`)!);
  return { aside, unsure: fresh };
}

/**
 * Looks at each database once for as long as this server runs, and again once
 * an add-on was installed or switched (`again`); one that is away is tried
 * again at the next turn. Each turn says what new rows set aside meanwhile.
 */
export function createOldReceiptLooks(deps: OldReceiptsDeps & { manager: Pick<ConnectionManager, 'data' | 'connections'> }) {
  let seen = new Set<string>();
  const turn = async (): Promise<void> => {
    const now = seen;
    for (const connection of await deps.manager.connections.list()) {
      if (connection.disabled) continue;
      try {
        await saySetAside(deps, connection.id);
        // A database Adminium doesn't write to stays as it is, until it does.
        if (now.has(connection.id) || connection.readOnly) continue;
        await lookForOldReceipts(deps, connection.id);
        now.add(connection.id);
      } catch (error) {
        deps.warn({ err: error, connectionId: connection.id }, 'old receipts could not be looked for; tried again');
      }
    }
  };
  return { turn, again: (): void => void (seen = new Set()) };
}
