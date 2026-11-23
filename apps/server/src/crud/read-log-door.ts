// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE DOORS IN THE READ LOG'S WALL.
 *
 * A read-logged table reads as empty for everybody (`rowLimitFor`). A door
 * that may open it does two things, in this order: it writes who opened what
 * and AWAITS that write, then it reads through {@link throughLoggedDoor}. A
 * log that cannot be written stops the read with a 503, and no row or byte
 * leaves. The log is in the meta store and the row in the source database, so
 * no transaction covers both: writing first is what makes "every open is
 * logged" true.
 *
 * `throughLoggedDoor` names ONE table, so a lookup from a logged row into
 * another logged table stays walled. A coverage test fails if it is called
 * from any file but the three doors (`rbac/read-log-coverage.ts`).
 */
import { readLogRepo, READ_LOG_BATCH_MAX, type MetaDb, type ReadLogDoor } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { AppError } from '../errors.js';
import { getPrincipal } from '../rbac/principal.js';
import type { ResolvedTable } from './identifiers.js';
import { fetchManyByPk, pkLabel } from './records.js';
import type { RowLimitContext } from './row-limit.js';

/** The reach of a read through a logged door: this table's wall is open to it, and no other's. */
export function throughLoggedDoor<C extends RowLimitContext | null>(rows: C, tableId: string): C {
  return (rows === null ? null : { ...rows, loggedTable: tableId }) as C;
}

/** One row opened: its key, and the key of the person whose record it is. */
export interface LoggedOpen {
  connectionId: string;
  tableRef: string;
  rowKey: string;
  subjectKey: string | null;
  door: ReadLogDoor;
}

/** The answer when the log cannot be written: the read does not happen. */
export function readLogUnavailable(): AppError {
  return new AppError(503, 'READ_LOG_UNAVAILABLE', 'This record cannot be opened right now, because the read log cannot be written. Try again in a moment.');
}

type Row = Record<string, unknown>;

const keyOf = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

/** One stored row, read whole, as the open it is. */
export function openOfStoredRow(connectionId: string, table: ResolvedTable, row: Row, door: ReadLogDoor): LoggedOpen {
  const pk = Object.fromEntries(table.primaryKey.map((name) => [name, row[name]]));
  if (table.primaryKey.length === 0 || Object.values(pk).some((value) => value === null || value === undefined)) throw readLogUnavailable();
  return { connectionId, tableRef: table.id, rowKey: pkLabel(table, pk), subjectKey: keyOf(row[table.table.readLog?.subject ?? '']), door };
}

/**
 * The rows of a page as opens. A page may leave the subject column out, or
 * mask it, so whose each row is comes from the store, by key. A key the page
 * does not hold cannot be logged, so the page is not sent.
 */
export async function opensOfPage(db: Kysely<SourceDatabase>, connectionId: string, table: ResolvedTable, page: readonly Row[], door: ReadLogDoor): Promise<LoggedOpen[]> {
  if (page.length === 0) return [];
  if (table.primaryKey.length === 0) throw readLogUnavailable();
  const pks = page.map((row) => Object.fromEntries(table.primaryKey.map((name) => [name, row[name]])));
  if (pks.some((pk) => Object.values(pk).some((value) => value === null || value === undefined))) throw readLogUnavailable();
  const subject = table.table.readLog?.subject ?? '';
  const single = table.primaryKey.length === 1 ? table.primaryKey[0]! : null;
  const stored: Row[] =
    single === null
      ? await fetchManyByPk(db, table, pks)
      : ((await db
          .selectFrom(table.id as never)
          .select([db.dynamic.ref(single), db.dynamic.ref(subject)] as never)
          .where(db.dynamic.ref(single) as never, 'in', pks.map((pk) => pk[single]) as never)
          .execute()) as Row[]);
  const whose = new Map(stored.map((row) => [pkLabel(table, row), keyOf(row[subject])]));
  return pks.map((pk) => {
    const rowKey = pkLabel(table, pk);
    return { connectionId, tableRef: table.id, rowKey, subjectKey: whose.get(rowKey) ?? null, door };
  });
}

/** Write these opens as the request's caller, and await it. On any failure: 503, and the caller sends nothing. */
export async function logOpens(meta: MetaDb, request: FastifyRequest, opens: readonly LoggedOpen[]): Promise<void> {
  if (opens.length === 0) return;
  const principal = getPrincipal(request);
  if (principal === null) throw readLogUnavailable();
  const rows = opens.map((open) => ({ ...open, actorId: principal.id, actorLabel: principal.label }));
  try {
    const log = readLogRepo(meta);
    for (let at = 0; at < rows.length; at += READ_LOG_BATCH_MAX) await log.record(rows.slice(at, at + READ_LOG_BATCH_MAX));
  } catch (error) {
    request.log.error({ err: error }, 'read log write failed');
    throw readLogUnavailable();
  }
}
