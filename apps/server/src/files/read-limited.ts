// SPDX-License-Identifier: MIT
/**
 * A file held only in a column the reader's role does not read. A file
 * attached to a record is read with the record's table; when the reader's
 * read of that table is limited to some columns (housekeeping reads a
 * stay's room, not its guest's passport scan), a file held in one of the
 * other columns — and in none they read — is not theirs either. A file the
 * record carries beside its columns (the attachments panel) stays theirs.
 */
import type { FastifyRequest } from 'fastify';
import { auditEntityKeyPart, isId, publicScopesRepo, type MetaDb, type StoredFile } from '@adminium/meta';

import type { ConnectionManager } from '../connections/manager.js';
import { labelColumnFor } from '../crud/labels.js';
import { canReadPii } from '../crud/mask.js';
import { readTableOf, readViewOf } from '../crud/read-view.js';
import { fetchByPk, parseRecordId, pkLabel } from '../crud/records.js';
import { throughLoggedDoor, type LoggedOpen } from '../crud/read-log-door.js';
import { fetchVisible, type RowAction } from '../crud/row-limit.js';
import { rowTestOf } from '../crud/row-limit-context.js';
import { reachOfRequest } from '../crud/row-reach-request.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { readLimitOf } from '../rbac/read-limits.js';
import { ruledBlock, type ColumnFile } from './column-blocks.js';
import { fileIdsIn } from './column-values.js';

/** Whether a value holds the file id: itself, or in a list or a block of them. */
function holds(value: unknown, id: string): boolean {
  if (typeof value === 'string') return value === id || value.includes(id);
  if (Array.isArray(value)) return value.some((item) => holds(item, id));
  if (typeof value === 'object' && value !== null) return JSON.stringify(value).includes(id);
  return false;
}

export function hiddenFileCheck(meta: MetaDb, manager: ConnectionManager): (request: FastifyRequest, file: StoredFile) => Promise<boolean> {
  return async (request, file) => {
    if (file.entityConnectionId === null || file.entityTable === null || file.entityId === null) return false;
    const permissions = await request.server.rbac.resolve(request);
    if (readLimitOf(permissions, file.entityConnectionId, file.entityTable) === null) return false;
    const view = readViewOf(await loadSnapshotView(meta, file.entityConnectionId), permissions);
    const table = view.linkTable(file.entityTable);
    if (table === null) return false;
    const columns = [...table.columns.values()];
    if (!columns.some((column) => column.unreadable === true)) return false;
    let pk;
    try {
      pk = parseRecordId(table, file.entityId);
    } catch {
      return false;
    }
    const { db } = await manager.data(file.entityConnectionId);
    const row = await fetchByPk(db, table, pk);
    if (row === undefined) return false;
    const hidden = columns.some((column) => column.unreadable === true && holds(row[column.name], file.id));
    const shown = columns.some((column) => column.unreadable !== true && column.secret !== true && holds(row[column.name], file.id));
    return hidden && !shown;
  };
}

/** The record a file hangs on, or is being hung on: its table by the name the file keeps, and its id as a record's address spells it. */
export interface FileRecord {
  connectionId: string;
  table: string;
  /** Null for a file uploaded for a record that is not made yet. */
  recordId: string | null;
  /** Who uploaded the file; null for one that is being uploaded now, or whose uploader is gone. */
  uploadedBy: string | null;
}

/**
 * Whether a caller reaches the record a file hangs on, when a role of theirs
 * holds them to some rows of its table (`crud/row-limit.ts`): a file is read
 * with its record, and changed with it. Asked BESIDE the table's grant, never
 * instead of it, and of everybody: having uploaded the file, or holding the
 * grant that looks after files, is no way to a row that is not theirs.
 *
 * A file uploaded for a record that is not made yet has no row to ask about:
 * it is its uploader's until the record is saved.
 *
 * True for nearly everyone at no cost: nothing limits them, and no row is read.
 */
export function fileRecordCheck(meta: MetaDb, manager: ConnectionManager): (request: FastifyRequest, record: FileRecord, action: RowAction, opts?: { logged?: boolean }) => Promise<boolean> {
  return async (request, record, action, opts) => {
    const reach = await reachOfRequest(meta, request, record.connectionId);
    if (reach === null) return true;
    // Somebody something could limit, and no schema to say which rows: none.
    if (reach === 'unreadable') return false;
    const { view } = reach;
    const table = view.linkTable(record.table);
    // Only the content route asks this, having the log to write: every other read of a logged table's file meets the wall.
    const rows = opts?.logged === true && table !== null ? throughLoggedDoor(reach.rows, table.id) : reach.rows;
    if (rowTestOf(rows, table?.id ?? record.table, action) === null) return true;
    if (table === null) return false;
    if (record.recordId === null) return record.uploadedBy !== null && record.uploadedBy === request.user?.id;
    let pk;
    try {
      pk = parseRecordId(table, record.recordId);
    } catch {
      return false;
    }
    const { db } = await manager.data(record.connectionId);
    return (await fetchVisible(rows, db, table, pk, action)) !== undefined;
  };
}

/**
 * The open a file's content would be, when its record's table is read-logged;
 * null for every other file. A schema that cannot be read answers null, and
 * the row test that follows then reaches nothing.
 */
export function loggedFileCheck(meta: MetaDb, manager: ConnectionManager): (file: StoredFile) => Promise<Omit<LoggedOpen, 'door'> | null> {
  return async (file) => {
    if (file.entityConnectionId === null || file.entityTable === null) return null;
    let table;
    try {
      table = (await loadSnapshotView(meta, file.entityConnectionId)).linkTable(file.entityTable);
    } catch {
      return null;
    }
    const subject = table?.table.readLog?.subject;
    if (table === null || table === undefined || subject === undefined) return null;
    const open = { connectionId: file.entityConnectionId, tableRef: table.id, rowKey: file.entityId ?? file.id, subjectKey: null as string | null };
    if (file.entityId === null) return open;
    const { db } = await manager.data(file.entityConnectionId);
    const row = await fetchByPk(db, table, parseRecordId(table, file.entityId));
    const value = row?.[subject];
    return { ...open, subjectKey: value === null || value === undefined ? null : String(value) };
  };
}

/**
 * Of these files, those kept with a record of a read-logged table, each as the
 * open it is: a file's name and its record's say something of that record,
 * though the record itself is gone. Told by the marks alone, so it also holds
 * where the table is gone; whose record it was, nothing says any more.
 */
export async function loggedOpensOf(meta: MetaDb, files: readonly Pick<StoredFile, 'id' | 'entityConnectionId' | 'entityTable' | 'entityId'>[], door: LoggedOpen['door']): Promise<LoggedOpen[]> {
  if (!files.some((file) => file.entityConnectionId !== null && file.entityTable !== null)) return [];
  const marks = await meta.db.selectFrom('adminium_schema_overrides').select(['connectionId', 'tableName']).where('op', '=', 'table.readLog' as never).where('status', '=', 'active').execute();
  return files.flatMap((file) => {
    // A file keeps its table by its id or by its bare name.
    const mark = marks.find((one) => one.connectionId === file.entityConnectionId && [one.tableName, one.tableName.slice(one.tableName.lastIndexOf('.') + 1)].some((name) => auditEntityKeyPart(name) === file.entityTable));
    return mark === undefined ? [] : [{ connectionId: mark.connectionId, tableRef: mark.tableName, rowKey: file.entityId ?? file.id, subjectKey: null, door }];
  });
}

/**
 * Whether a record keeps this file in a column an app's own rule makes a
 * file column (`column.file`): read in the record as it is now. Such a file
 * is the record's, and changes only with it — a signed sign-off's signature
 * is not taken off, renamed or thrown away by whoever uploaded it.
 */
export function fileHeldCheck(meta: MetaDb, manager: ConnectionManager): (file: StoredFile) => Promise<boolean> {
  return async (file) => {
    if (file.entityConnectionId === null || file.entityTable === null || file.entityId === null) return false;
    let table;
    try {
      table = (await loadSnapshotView(meta, file.entityConnectionId)).linkTable(file.entityTable);
    } catch {
      return false;
    }
    const ruled = table === null ? [] : [...table.columns.values()].filter((column) => column.file !== undefined);
    if (table === null || ruled.length === 0) return false;
    let pk;
    try {
      pk = parseRecordId(table, file.entityId);
    } catch {
      return false;
    }
    const { db } = await manager.data(file.entityConnectionId);
    const row = await fetchByPk(db, table, pk);
    return row !== undefined && ruled.some((column) => fileIdsIn(row[column.name]).includes(file.id));
  };
}

/** The block of a column an app's own rule makes a file column, read from the schema as it is now; null for any other column. */
export async function ruledFileColumn(meta: MetaDb, input: { connectionId: string; table: string; column: string }): Promise<ColumnFile | null> {
  try {
    const rule = (await loadSnapshotView(meta, input.connectionId)).linkTable(input.table)?.columns.get(input.column)?.file;
    return rule === undefined ? null : ruledBlock(rule);
  } catch {
    return null;
  }
}

/**
 * Whether a column is a picture every visitor sees: one a customer scope of
 * the connection lists under an entry's `pictures`. Such a column takes no
 * file larger than a picture served to visitors (`PICTURE_MAX_BYTES`),
 * whatever its own rule says, so a picture staff saved is one visitors see.
 * Unsure (no schema, a document that does not read) is no: the column's own
 * limits stand.
 */
export async function publicPictureColumn(meta: MetaDb, input: { connectionId: string; table: string; column: string }): Promise<boolean> {
  return listedByCustomerScope(meta, input, 'pictures');
}

/**
 * Whether a column holds product assets every visitor's browser loads: one a
 * customer scope of the connection lists under an entry's `assets`. Such a
 * column takes no file of a kind larger than that kind's public cap
 * (`PUBLIC_ASSET_MAX_BYTES`). Unsure is no, as for pictures.
 */
export async function publicAssetColumn(meta: MetaDb, input: { connectionId: string; table: string; column: string }): Promise<boolean> {
  return listedByCustomerScope(meta, input, 'assets');
}

/** Whether a customer scope of the connection lists this column under a resource's `pictures` or `assets`. */
async function listedByCustomerScope(meta: MetaDb, input: { connectionId: string; table: string; column: string }, list: 'pictures' | 'assets'): Promise<boolean> {
  try {
    const scopes = (await publicScopesRepo(meta).listByConnection(input.connectionId)).filter((scope) => scope.side === 'customer');
    if (scopes.length === 0) return false;
    const view = await loadSnapshotView(meta, input.connectionId);
    const idOf = (table: string): string => view.linkTable(table)?.id ?? table;
    const target = idOf(input.table);
    return scopes.some((scope) => {
      let resources: unknown;
      try {
        resources = (JSON.parse(scope.document) as { resources?: unknown }).resources;
      } catch {
        return false;
      }
      if (!Array.isArray(resources)) return false;
      return resources.some((resource: { table?: unknown; pictures?: unknown; assets?: unknown } | null) => {
        const listed = resource?.[list];
        return resource !== null && typeof resource.table === 'string' && Array.isArray(listed) && listed.includes(input.column) && idOf(resource.table) === target;
      });
    });
  } catch {
    return false;
  }
}

/** A table's id as the database gives it, for its id or its plain name; null for one the schema does not have. */
export async function tableIdOf(meta: MetaDb, connectionId: string, table: string): Promise<string | null> {
  try {
    return (await loadSnapshotView(meta, connectionId)).linkTable(table)?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Whether a record holds this file in a column that keeps it private: a
 * `secret` one (shown to nobody, so its file is copied by nobody), or a
 * personal one (`masked`: the person's data, read with their record, and not
 * copied into another table, where nothing would mask it). Null for a file in
 * plain columns only. Unsure (no schema, no row to read) counts as secret:
 * the copy is refused, nothing is lost.
 */
export function privateFileCheck(meta: MetaDb, manager: ConnectionManager): (file: StoredFile) => Promise<'secret' | 'personal' | null> {
  return async (file) => {
    if (file.entityConnectionId === null || file.entityTable === null || file.entityId === null) return null;
    try {
      const table = (await loadSnapshotView(meta, file.entityConnectionId)).linkTable(file.entityTable);
      if (table === null) return 'secret';
      const kept = [...table.columns.values()].filter((column) => column.masked === true || column.secret === true);
      if (kept.length === 0) return null;
      const { db } = await manager.data(file.entityConnectionId);
      const row = await fetchByPk(db, table, parseRecordId(table, file.entityId));
      if (row === undefined) return null;
      const holding = kept.filter((column) => holds(row[column.name], file.id));
      if (holding.some((column) => column.secret === true)) return 'secret';
      return holding.length > 0 ? 'personal' : null;
    } catch {
      return 'secret';
    }
  };
}

/**
 * Whether the caller's role reads this column of the table: it is in their
 * view of the table, and not a secret one. Read in the schema as it is now.
 */
export function columnReadCheck(meta: MetaDb): (request: FastifyRequest, input: { connectionId: string; table: string; column: string }) => Promise<boolean> {
  return async (request, input) => {
    let view;
    try {
      view = readViewOf(await loadSnapshotView(meta, input.connectionId), await request.server.rbac.resolve(request));
    } catch {
      return false;
    }
    const column = view.linkTable(input.table)?.columns.get(input.column);
    return column !== undefined && column.unreadable !== true && column.secret !== true;
  };
}

/**
 * What the records of one table are called, by record id, as the caller's
 * grid names them: the table's label column in their view (never a masked,
 * secret or hidden column), else the record's key. A record that is not
 * there any more is left out.
 */
export function recordLabelsOf(meta: MetaDb, manager: ConnectionManager): (request: FastifyRequest, input: { connectionId: string; table: string; recordIds: readonly string[]; labelColumn?: string | undefined }) => Promise<Map<string, string>> {
  return async (request, input) => {
    const out = new Map<string, string>();
    if (input.recordIds.length === 0) return out;
    const whole = await loadSnapshotView(meta, input.connectionId);
    const view = readViewOf(whole, await request.server.rbac.resolve(request));
    const resolved = whole.linkTable(input.table);
    if (resolved === null) return out;
    const table = readTableOf(view, resolved);
    // The column the page names its records by, when this reader sees it in clear; else the table's own label column.
    const asked = input.labelColumn === undefined ? undefined : table.columns.get(input.labelColumn);
    const askedReadable =
      asked !== undefined && asked.unreadable !== true && asked.secret !== true && (asked.masked !== true || (await canReadPii(request, input.connectionId, table.id)));
    const name = askedReadable ? asked.name : labelColumnFor(view, table);
    const labelColumn = name === null || table.columns.get(name)?.unreadable === true ? null : name;
    const { db } = await manager.data(input.connectionId);
    for (const recordId of new Set(input.recordIds)) {
      let pk;
      try {
        pk = parseRecordId(table, recordId);
      } catch {
        continue;
      }
      const row = await fetchByPk(db, table, pk);
      if (row === undefined) continue;
      const value = labelColumn === null ? null : row[labelColumn];
      // A file's id is no name for a record: the key says more.
      const named = value !== null && value !== undefined && String(value).trim() !== '' && !isId(String(value), 'file');
      out.set(recordId, named ? String(value) : pkLabel(table, pk));
    }
    return out;
  };
}
