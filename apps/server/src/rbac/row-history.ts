// SPDX-License-Identifier: MIT
/**
 * WHO READS WHAT HAPPENED TO A ROW (`table.history: "named"`).
 *
 * Whoever reads a row reads its history, on every table that says nothing. A
 * table with the word tells it only to somebody holding `history` on it by
 * name, for the rows the role that gives it reads (`rbac/row-limits.ts`), and
 * to the Super Admin. Asked at every door that tells when, how or by whom a
 * row was changed:
 *
 *  - a record's own history, and its removed rows' (routes/data);
 *  - the activity log (routes/audit), which shows such a table's entries only
 *    to somebody whose `history` reaches every row of it: the log cannot be
 *    cut down to some rows after the fact;
 *  - the name of who last changed a field (routes/leads);
 *  - which row set a rule off (routes/automations): somebody who looks after
 *    the rules sees that one ran, and not on what.
 *
 * The refusal is one sentence, whatever the reason and whatever the row: that
 * it was never changed is itself something its history tells.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';

import { ForbiddenError } from '../errors.js';
import { permissionSetAllows, tablesRuledBy, type PermissionSet } from './resolver.js';
import { rowReachesOf } from './row-limits.js';

export const historyPermission = (connectionId: string, tableId: string): string => `table:${connectionId}:${tableId}:history`;

export const historyRefused = (): ForbiddenError => new ForbiddenError('Your role does not read the history of this table.');

/** Whether somebody reads the history of EVERY row of a table that keeps it to who names it. */
export function readsAllHistory(set: PermissionSet, connectionId: string, table: string): boolean {
  return permissionSetAllows(set, historyPermission(connectionId, table)) && rowReachesOf(set, connectionId, table, 'history') === null;
}

/** Whether the caller may be told of a change of any row of this table: always, but where its history is kept back and theirs does not reach every row. */
export async function requestReadsHistory(meta: MetaDb, request: FastifyRequest, connectionId: string, table: string): Promise<boolean> {
  if (!(await tablesRuledBy(meta, 'table.history')).has(`${connectionId}:${table}`)) return true;
  return readsAllHistory(await request.server.rbac.resolve(request), connectionId, table);
}
