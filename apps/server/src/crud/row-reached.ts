// SPDX-License-Identifier: MIT
/**
 * One row, as the person asking reaches it: read by its key with their row
 * limits, and `undefined` for a row they do not reach, exactly as for a row
 * that is not there. A record panel's code and a carrier quote are served on
 * this one check, so neither can come to differ from the other.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { PermissionSet } from '../rbac/resolver.js';
import { factsViewFor } from '../routes/pages/column-facts.js';
import type { Row } from './mask.js';
import { fetchByPk, keyFits, parseRecordId } from './records.js';
import { rowLimitContextOf } from './row-limit-context.js';
import { fetchVisible } from './row-limit.js';

export interface RowReachDeps {
  meta: MetaDb;
  data(connectionId: string): Promise<{ db: Kysely<SourceDatabase> }>;
  resolve(request: FastifyRequest): Promise<PermissionSet>;
}

/** The row, when this person reaches it. */
export async function readReachedRow(deps: RowReachDeps, request: FastifyRequest, connectionId: string, tableId: string, row: string): Promise<Row | undefined> {
  const view = await factsViewFor(deps.meta, connectionId);
  if (view === null) return undefined;
  const table = view.table(tableId);
  const pk = parseRecordId(table, row);
  if (!keyFits(table, pk)) return undefined;
  const rows = await rowLimitContextOf(deps.meta, await deps.resolve(request), connectionId, view.model);
  const { db } = await deps.data(connectionId);
  return rows === null ? fetchByPk(db, table, pk) : fetchVisible(rows, db, table, pk, 'read');
}
