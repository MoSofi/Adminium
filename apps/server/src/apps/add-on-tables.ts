// SPDX-License-Identifier: MIT
/**
 * WHERE A LINK INTO AN ADD-ON'S TABLE POINTS, on one database, right now.
 *
 * A column of an app may link to a row of an add-on's table with no foreign
 * key (`addOnLink`), so the app installs whether or not the add-on is there.
 * This answers the real table behind such a link — and answers nothing when
 * the link is inert:
 *
 *  - the add-on is not installed, is still being installed or changed, or
 *    keeps its tables in another database;
 *  - the table is not one it made or took here;
 *  - the link is an APP's, and the add-on is not attached to that app, or is
 *    switched off there. A link the owner drew, or the add-on's own, asks no
 *    app's leave.
 *
 * Whose link it is is read from who made the linking table. One meta read,
 * made before any source transaction; the answer is a plain function.
 */
import type { ExpressionBuilder } from 'kysely';
import { appTablesRepo, keptRead, manifestsRepo, realTableOf, type AppTableRecord, type MetaDB, type MetaDb } from '@adminium/meta';

import { listedColumnsOf, type ListedColumns } from '../crud/adjust/listed.js';
import { realOfTable, tableIdModelOf, tableIdOrNull } from '../installs/table-id.js';

/** What an app's or an add-on's file says one of its columns holds. */
export type InstalledColumnKind = 'number' | 'boolean' | 'json';

/** The columns an install made, by table id and column name, with what each holds. */
export type InstalledColumns = ReadonlyMap<string, ReadonlyMap<string, InstalledColumnKind>>;

/** The real table an add-on link points at, and its one-column key; null while the link is inert. */
export type AddOnTables = ((
  addOn: string,
  ref: string,
  fromTableId: string | null,
) => {
  tableId: string;
  key: string | null;
  /** Set when this is the table the add-on keeps what it applied to an order in: where its rows keep each part. */
  applied?: ListedColumns;
} | null) & {
  /**
   * SQLite only: what the columns of the tables an app or an add-on made here
   * hold. SQLite takes a text where a number goes, and keeps a yes/no as a
   * number and JSON as text, so only the file that made the table says it.
   * Absent on the other engines, whose own types say it.
   */
  installed?: InstalledColumns;
};

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading add-on tables never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading add-on tables never reads a credential');
  },
};

interface ModelTable {
  id: string;
  name: string;
  schema?: string | undefined;
  primaryKey?: readonly string[] | null | undefined;
}

/**
 * A stamp that moves whenever what is installed, attached, switched or
 * recorded may have changed: an add-on arriving or going, a row's status, an
 * attachment made, removed or switched, a table record written or renamed, a
 * database read again. A view of a database is kept until its snapshot or its
 * rules move; a link into an add-on moves with these too, so whoever keeps
 * such a view reads this beside the rest.
 *
 * It is read from the store, not counted in this process: a second server
 * process, and an install done from the project folder, move it just the same.
 * One statement.
 */
export function addOnInstallsStamp(meta: MetaDb): Promise<string> {
  return keptRead(meta, STAMPED_TABLES, 'installs-stamp', async () => stampOf(await meta.db.selectNoFrom((eb) => stampParts(eb)).executeTakeFirstOrThrow()));
}

/** The tables {@link addOnInstallsStamp} is read from. */
export const STAMPED_TABLES = ['adminium_manifests', 'adminium_manifest_attachments', 'adminium_app_tables', 'adminium_schema_snapshots'] as const;

/** What the stamp is made of, for a statement that asks it with something else. */
export function stampParts(eb: ExpressionBuilder<MetaDB, never>) {
  return [
    eb.selectFrom('adminium_manifests').select((e) => e.fn.countAll<number>().as('n')).as('manifests'),
    // A sum, not the newest: a row written by a process whose clock runs behind still moves it.
    eb.selectFrom('adminium_manifests').select((e) => e.fn.sum('updatedAt').as('at')).as('manifestsAt'),
    eb.selectFrom('adminium_manifest_attachments').select((e) => e.fn.countAll<number>().as('n')).as('attachments'),
    eb.selectFrom('adminium_manifest_attachments').select((e) => e.fn.count<number>('disabledAt').as('n')).as('switchedOff'),
    eb.selectFrom('adminium_manifest_attachments').select((e) => e.fn.max('createdAt').as('at')).as('attachmentsAt'),
    eb.selectFrom('adminium_manifest_attachments').select((e) => e.fn.max('disabledAt').as('at')).as('switchedOffAt'),
    eb.selectFrom('adminium_app_tables').select((e) => e.fn.countAll<number>().as('n')).as('records'),
    eb.selectFrom('adminium_app_tables').select((e) => e.fn.sum('updatedAt').as('at')).as('recordsAt'),
    eb.selectFrom('adminium_schema_snapshots').select((e) => e.fn.countAll<number>().as('n')).as('snapshots'),
    eb.selectFrom('adminium_schema_snapshots').select((e) => e.fn.max('createdAt').as('at')).as('snapshotsAt'),
  ] as const;
}

/** The stamp out of a row that carries {@link stampParts}. */
export function stampOf(row: Record<'manifests' | 'manifestsAt' | 'attachments' | 'switchedOff' | 'attachmentsAt' | 'switchedOffAt' | 'records' | 'recordsAt' | 'snapshots' | 'snapshotsAt', unknown>): string {
  return [row.manifests, row.manifestsAt, row.attachments, row.switchedOff, row.attachmentsAt, row.switchedOffAt, row.records, row.recordsAt, row.snapshots, row.snapshotsAt].map((part) => String(part ?? '')).join(':');
}

export async function addOnTablesFor(meta: MetaDb, connectionId: string, model: { tables: readonly ModelTable[]; defaultSchema?: string | undefined; dialect?: string | undefined }): Promise<AddOnTables> {
  const manifests = await manifestsRepo(meta, NO_SECRETS).list();
  const kindOf = new Map(manifests.map((entry) => [entry.row.manifestKey, entry.row.kind]));
  const records = await appTablesRepo(meta).forConnection(connectionId);
  // A table by its id; a record finds its own through `realTableOf` (`sales.items` is not `public.items`).
  const named = tableIdModelOf(model);
  const byId = new Map(model.tables.map((table) => [table.id, table]));
  const tableOfRecord = (record: AppTableRecord): ModelTable | undefined => {
    const id = tableIdOrNull(named, realTableOf(record));
    return id === null ? undefined : byId.get(id);
  };
  /** A table id as a record names its table. */
  const realOf = new Map(named.tables.map((table) => [table.id, realOfTable(named, table)]));

  /** An installed add-on's own tables on this database, by its short name for each. */
  const own = new Map<string, Map<string, ModelTable>>();
  /** The apps each add-on is attached to and switched on for. */
  const on = new Map<string, Set<string>>();
  /** The table each add-on keeps what it applied to an order in, and where its rows keep each part. */
  const appliedIn = new Map<string, { ref: string; columns: ListedColumns }>();
  for (const entry of manifests) {
    if (entry.row.kind !== 'add-on' || entry.row.status !== 'installed' || entry.row.connectionId !== connectionId) continue;
    const key = entry.row.manifestKey;
    const tables = new Map<string, ModelTable>();
    for (const record of records) {
      if (record.appKey !== key || (record.state !== 'created' && record.state !== 'adopted')) continue;
      const table = tableOfRecord(record);
      if (table !== undefined) tables.set(record.ref, table);
    }
    own.set(key, tables);
    const kept = (entry.document as { addOn?: { adjuster?: { applied?: { table?: unknown } } } } | null)?.addOn?.adjuster?.applied;
    const columns = listedColumnsOf(kept);
    if (typeof kept?.table === 'string' && columns !== null) appliedIn.set(key, { ref: kept.table, columns });
    on.set(key, new Set(entry.attachments.filter((attachment) => attachment.disabledAt === null).map((attachment) => attachment.attachedTo)));
  }

  /** The app whose table a link sits on: the earliest record that owns it, when that is an app's. */
  const appOf = (tableId: string | null): string | null => {
    const real = tableId === null ? undefined : realOf.get(tableId);
    if (real === undefined) return null;
    const maker = records.find((record) => realTableOf(record) === real && record.owned && record.state !== 'dropped');
    return maker !== undefined && kindOf.get(maker.appKey) === 'app' ? maker.appKey : null;
  };

  const linked: AddOnTables = (addOn, ref, fromTableId) => {
    const table = own.get(addOn)?.get(ref);
    if (table === undefined) return null;
    const host = appOf(fromTableId);
    if (host !== null && on.get(addOn)?.has(host) !== true) return null;
    const key = table.primaryKey ?? [];
    const applied = appliedIn.get(addOn);
    return { tableId: table.id, key: key.length === 1 ? (key[0] as string) : null, ...(applied?.ref === ref ? { applied: applied.columns } : {}) };
  };
  if (model.dialect !== 'sqlite') return linked;

  const installed = new Map<string, Map<string, InstalledColumnKind>>();
  const documentOf = new Map(manifests.filter((entry) => entry.row.connectionId === connectionId).map((entry) => [entry.row.manifestKey, entry.document]));
  // The tables an app or an add-on made. One it found there and uses (`adopted`) is the owner's own, and so is one left
  // behind by an uninstall, unless another app goes on sharing it.
  const made = new Set(records.filter((record) => record.owned && (record.state === 'created' || record.state === 'released')).map(realTableOf));
  // The maker's file first; an app that shares the table says what the columns it brought itself hold.
  for (const state of ['created', 'shared']) {
    for (const record of records) {
      if (record.state !== state || !made.has(realTableOf(record))) continue;
      const table = tableOfRecord(record);
      const kinds = columnKinds(documentOf.get(record.appKey), record.ref);
      if (table !== undefined && kinds !== null) installed.set(table.id, new Map([...kinds, ...(installed.get(table.id) ?? [])]));
    }
  }
  return Object.assign(linked, { installed });
}

/** The columns of one table of a file that hold a number, a yes/no or JSON. */
function columnKinds(document: unknown, ref: string): Map<string, InstalledColumnKind> | null {
  const tables = (document as { requiredSchema?: { tables?: unknown } } | null | undefined)?.requiredSchema?.tables;
  const table = Array.isArray(tables) ? (tables as { ref?: unknown; columns?: unknown }[]).find((one) => one.ref === ref) : undefined;
  if (!Array.isArray(table?.columns)) return null;
  const kinds = new Map<string, InstalledColumnKind>();
  for (const column of table.columns as { ref?: unknown; type?: unknown }[]) {
    const kind = typeof column.type === 'string' ? KIND_OF_TYPE[column.type] : undefined;
    if (typeof column.ref === 'string' && kind !== undefined) kinds.set(column.ref, kind);
  }
  return kinds;
}

const KIND_OF_TYPE: Readonly<Record<string, InstalledColumnKind | undefined>> = {
  int: 'number',
  bigint: 'number',
  decimal: 'number',
  money: 'number',
  float: 'number',
  bool: 'boolean',
  json: 'json',
};
