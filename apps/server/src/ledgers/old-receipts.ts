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
 * in the receipt table's key.
 *
 * Three moments: an app's tables are dropped (`apps/removal.ts`); a new row
 * is made (`setAsideForNew`: it cannot have a receipt yet); and once a server
 * start, for what was dropped before this was known (`lookForOldReceipts`).
 */
import type { Dialect } from '@adminium/engine';
import { appTablesRepo, auditRepo, realTableOf, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { bindWriteValue } from '../crud/write-values.js';

type Db = Kysely<SourceDatabase>;

/** Stands between a table's name and the receipt's number; in no table's stored name. */
const MARK = '~';
/** The digits a receipt's number may take. */
const DIGITS = 20;
/** The narrowest a receipt's table column is in a published add-on, for a database that does not say. */
const NARROWEST = 96;
const STEP = 500;

const TABLES = new WeakMap<object, ResolvedTable[]>();
/** The receipt tables of a database, whether or not their add-on is here, on, or connected to the app. */
export function receiptTablesOf(view: SnapshotView): ResolvedTable[] {
  let found = TABLES.get(view.model);
  if (found === undefined) {
    found = view.model.tables
      .filter((table) => {
        const named = (name: string) => table.columns.find((column) => column.name === name);
        return named('source_table')?.tableRef === true && named('line_table')?.tableRef === true && ['source_row', 'source_line', 'posting', 'phase', 'at'].every((name) => named(name) !== undefined);
      })
      .flatMap((table) => {
        try {
          const resolved = view.table(table.id);
          return resolved.primaryKey.length === 1 ? [resolved] : [];
        } catch {
          return [];
        }
      });
    TABLES.set(view.model, found);
  }
  return found;
}

type Where = (eb: { and: (parts: unknown[]) => unknown; or: (parts: unknown[]) => unknown; (left: unknown, op: string, right: unknown): unknown }) => unknown;

/** Gives the receipts a condition picks a table's name no table has. How many. */
async function setAside(db: Db, dialect: Dialect, receipts: ResolvedTable, where: Where): Promise<number> {
  const id = sql.ref(receipts.primaryKey[0]!);
  const aside = (name: string) => {
    const width = receipts.table.columns.find((column) => column.name === name)?.maxLength ?? NARROWEST;
    const cut = sql`substr(${sql.ref(name)}, 1, ${sql.lit(width - MARK.length - DIGITS)})`;
    return dialect === 'mysql' ? sql`concat(${cut}, ${sql.lit(MARK)}, ${id})` : sql`${cut} || ${sql.lit(MARK)} || cast(${id} as ${sql.raw(dialect === 'sqlite' ? 'text' : 'varchar')})`;
  };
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

/** The receipts of tables that were dropped, by their stored names (`shop:orders`). */
export async function setAsideForDropped(db: Db, dialect: Dialect, view: SnapshotView, refs: readonly string[], before?: number): Promise<number> {
  let count = 0;
  for (const receipts of refs.length === 0 ? [] : receiptTablesOf(view)) {
    const where = namesOneOf(receipts, dialect, refs, before);
    // Asked first: an update that finds nothing still holds a stretch of the index on MySQL.
    if (await anyOf(db, receipts, where)) count += await setAside(db, dialect, receipts, where);
  }
  return count;
}

/**
 * The receipts that name rows just made, by the write that made them and
 * before anything of theirs is posted: all are of rows gone since. `before`:
 * for rows already committed, whose own receipts another save may have
 * written meanwhile.
 */
export async function setAsideForNew(db: Db, dialect: Dialect, view: SnapshotView, made: { ref: string; keys: readonly string[]; lines: boolean }, before?: number): Promise<number> {
  let count = 0;
  for (const receipts of receiptTablesOf(view)) {
    const bound = before === undefined ? undefined : bindWriteValue(receipts.columns.get('at')!, new Date(before).toISOString(), dialect);
    for (let i = 0; i < made.keys.length; i += STEP) {
      const keys = made.keys.slice(i, i + STEP);
      const where: Where = (eb) =>
        eb.and([
          eb.or([eb.and([eb(sql.ref('source_table'), '=', made.ref), eb(sql.ref('source_row'), 'in', keys)]), ...(made.lines ? [eb.and([eb(sql.ref('line_table'), '=', made.ref), eb(sql.ref('source_line'), 'in', keys)])] : [])]),
          ...(bound === undefined ? [] : [eb(sql.ref('at'), '<', bound)]),
        ]);
      if (await anyOf(db, receipts, where)) count += await setAside(db, dialect, receipts, where);
    }
  }
  return count;
}

export interface OldReceiptsDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  warn: (fields: Record<string, unknown>, message: string) => void;
}

/** An app's tables were just dropped. Never throws: the tables are gone either way, and the look at the next start finds what is left. */
export async function dropReceiptsOf(deps: OldReceiptsDeps, connectionId: string, refs: readonly string[]): Promise<void> {
  try {
    const view = await deps.viewFor(connectionId);
    if (view === null || receiptTablesOf(view).length === 0) return;
    const { db, dialect } = await deps.manager.data(connectionId);
    await setAsideForDropped(db, dialect, view, refs);
  } catch (error) {
    deps.warn({ err: error, connectionId, tables: refs }, 'the old receipts of dropped tables could not be set aside; the next start of the server does it');
  }
}

export const OLD_RECEIPTS_ACTION = 'ledger.receipts-set-aside';
const UNINSTALLED = 'app.uninstalled';
const INSTALLED = 'app.installed';

/** What an audit entry says the thing was afterwards. */
const afterOf = (changes: unknown): Record<string, unknown> | undefined => (typeof changes === 'string' ? (JSON.parse(changes) as { after?: Record<string, unknown> } | null) : (changes as { after?: Record<string, unknown> } | null))?.after;
const namesOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * What was dropped before receipts were set aside with it. Only what is known
 * for sure: the audit log says which tables an uninstall dropped, and when; a
 * receipt written before that moment is of a row that went with them.
 *
 * A later install that found the table there already says the opposite: the
 * database was put back from a copy, rows and receipts together.
 *
 * Older receipts than the app's present install, with no such entry (the log
 * is kept for a time only, or says the tables stayed), are left as they are.
 * Where nothing says the tables stayed, that is said in the server's log and
 * in the audit log, once.
 */
export async function lookForOldReceipts(deps: OldReceiptsDeps, connectionId: string): Promise<{ aside: number; unsure: string[] }> {
  const view = await deps.viewFor(connectionId);
  if (view === null || receiptTablesOf(view).length === 0) return { aside: 0, unsure: [] };
  const { db, dialect } = await deps.manager.data(connectionId);
  const records = (await Promise.all((await deps.meta.db.selectFrom('adminium_app_tables').select('connectionId').distinct().execute()).map((row) => appTablesRepo(deps.meta).forConnection(row.connectionId)))).flat().filter((record) => record.role === 'app');
  const mine = records.filter((record) => record.connectionId === connectionId);
  /** An app's entries carry no database: with its tables on two of them, they do not say which. */
  const elsewhere = new Set(records.filter((record) => record.connectionId !== connectionId).map((record) => record.appKey));

  const dropped = new Map<string, number>();
  const stayed = new Set<string>();
  const entries = await deps.meta.db.selectFrom('adminium_audit_log').select(['action', 'createdAt', 'changes']).where('action', 'in', [UNINSTALLED, INSTALLED]).orderBy('createdAt').orderBy('id').execute();
  for (const entry of entries) {
    const after = afterOf(entry.changes);
    const key = after?.['key'];
    if (typeof key !== 'string' || elsewhere.has(key)) continue;
    const names = (value: unknown): Set<unknown> => new Set(namesOf(value));
    const [gone, kept, found] = [names(after?.['dropped']), names((after?.['kept'] as { tables?: unknown } | undefined)?.tables), entry.action === INSTALLED ? names(after?.['reused']) : new Set<unknown>()];
    for (const record of mine) {
      if (record.appKey !== key) continue;
      const ref = `${key}:${record.ref}`;
      if (gone.has(realTableOf(record))) dropped.set(ref, Number(entry.createdAt));
      if (kept.has(realTableOf(record))) stayed.add(ref);
      if (!found.has(realTableOf(record)) && !found.has(record.ref)) continue;
      dropped.delete(ref);
      // An install begun again finds the tables its first try made: that says nothing.
      if (after?.['resumed'] !== true) stayed.add(ref);
    }
  }
  let aside = 0;
  for (const [ref, at] of dropped) aside += await setAsideForDropped(db, dialect, view, [ref], at);

  const installs = await deps.meta.db.selectFrom('adminium_manifests').select(['id', 'installedAt']).execute();
  const since = new Map(installs.map((install) => [install.id, Number(install.installedAt)]));
  const unsure: string[] = [];
  for (const record of mine) {
    const ref = `${record.appKey}:${record.ref}`;
    const installed = record.manifestId === null ? undefined : since.get(record.manifestId);
    if (installed === undefined || record.state !== 'created' || dropped.has(ref) || stayed.has(ref)) continue;
    for (const receipts of receiptTablesOf(view)) {
      if (!(await anyOf(db, receipts, namesOneOf(receipts, dialect, [ref], installed)))) continue;
      unsure.push(ref);
      break;
    }
  }
  const told = await deps.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', OLD_RECEIPTS_ACTION).where('connectionId', '=', connectionId).execute();
  const said = new Set(told.flatMap((entry) => namesOf(afterOf(entry.changes)?.['unsure'])));
  const fresh = unsure.filter((ref) => !said.has(ref));
  if (fresh.length > 0) deps.warn({ connectionId, tables: fresh }, 'these tables have receipts older than their app, and nothing says whether the tables are older too: left as they are');
  if (aside > 0 || fresh.length > 0) {
    await auditRepo(deps.meta).append({ actorKind: 'system', actorLabel: 'System', category: 'data', action: OLD_RECEIPTS_ACTION, connectionId, changes: { after: { setAside: aside, tables: [...dropped.keys()], unsure: fresh } } });
  }
  return { aside, unsure: fresh };
}

/** Looks at each database once for as long as this server runs; one that is away is tried again at the next turn. */
export function createOldReceiptLooks(deps: OldReceiptsDeps & { manager: Pick<ConnectionManager, 'data' | 'connections'> }) {
  const seen = new Set<string>();
  return async (): Promise<void> => {
    for (const connection of await deps.manager.connections.list()) {
      if (connection.disabled || seen.has(connection.id)) continue;
      try {
        await lookForOldReceipts(deps, connection.id);
        seen.add(connection.id);
      } catch (error) {
        deps.warn({ err: error, connectionId: connection.id }, 'old receipts could not be looked for; tried again');
      }
    }
  };
}
