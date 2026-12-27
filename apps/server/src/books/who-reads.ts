// SPDX-License-Identifier: MIT
/**
 * Whether the person who asks may read these cells where they stand: the
 * table by their role, the row by their row limits, and a personal column by
 * its own right. The books are shown to a bookkeeper who reads no table, so
 * whatever is said beside them of a person is asked here first.
 *
 * IT FAILS CLOSED. A table that cannot be read right now, or whose every
 * reading is written into a log, says nothing.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';

import type { ConnectionManager } from '../connections/manager.js';
import { SnapshotView, type ResolvedTable } from '../crud/identifiers.js';
import { canReadPii } from '../crud/mask.js';
import { parseRecordId } from '../crud/records.js';
import { fetchVisible, type RowLimitContext } from '../crud/row-limit.js';
import { rowLimitContextOf } from '../crud/row-limit-context.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { SendRow } from '../outside-sends/service.js';

export type Cell = SendRow & { column: string };

export function createWhoReads(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'> }) {
  const { meta, manager } = deps;
  interface Reach {
    table: ResolvedTable;
    limits: RowLimitContext | null;
    pii: boolean;
  }

  async function reachOf(request: FastifyRequest, connectionId: string, tableName: string): Promise<Reach | null> {
    if (!(await request.can(`table:${connectionId}:${tableName}:read`))) return null;
    const view: SnapshotView = await loadSnapshotView(meta, connectionId);
    if (!view.model.tables.some((one) => one.id === tableName)) return null;
    const table = view.table(tableName);
    if (table.table.readLog !== undefined || table.primaryKey.length !== 1) return null;
    return { table, limits: await rowLimitContextOf(meta, await request.server.rbac.resolve(request), connectionId, view.model), pii: await canReadPii(request, connectionId, tableName) };
  }

  /** For one request: each table and each row is asked about once. */
  return (request: FastifyRequest): ((cells: readonly Cell[]) => Promise<boolean>) => {
    const tables = new Map<string, Promise<Reach | null>>();
    const rows = new Map<string, Promise<boolean>>();
    const once = <T>(known: Map<string, Promise<T>>, key: string, ask: () => Promise<T>, no: T): Promise<T> => {
      const found = known.get(key) ?? ask().catch(() => no);
      known.set(key, found);
      return found;
    };
    const mayRead = async ({ connectionId, tableName, rowKey, column }: Cell): Promise<boolean> => {
      const reach = await once(tables, JSON.stringify([connectionId, tableName]), () => reachOf(request, connectionId, tableName), null);
      const cell = reach?.table.columns.get(column);
      if (reach === null || cell === undefined || cell.secret || cell.unreadable === true || (cell.masked && !reach.pii)) return false;
      const { limits, table } = reach;
      if (limits === null) return true;
      return once(
        rows,
        JSON.stringify([connectionId, tableName, rowKey]),
        async () => (await fetchVisible(limits, (await manager.data(connectionId)).db, table, parseRecordId(table, rowKey), 'read')) !== undefined,
        false,
      );
    };
    return async (cells) => {
      for (const cell of cells) if (!(await mayRead(cell))) return false;
      return cells.length > 0;
    };
  };
}
export type WhoReads = ReturnType<typeof createWhoReads>;
