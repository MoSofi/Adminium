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

import { AppError } from '../errors.js';
import { getPrincipal } from '../rbac/principal.js';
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
