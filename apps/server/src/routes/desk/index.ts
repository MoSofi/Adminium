// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S READS: `/api/v1/desk/:connectionId/:table/…`, where `:table` is a
 * table carrying the desk word.
 *
 *   GET /queue    the open tickets this person reaches, banded and ordered
 *                 by the server's now, with each view's count
 *   GET /reports  the desk's figures over a period, for a holder of its
 *                 reports right, over the tickets they reach
 *
 * A table that is not a desk, or one this person may not read, is not there.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import type { TableDeskRule } from '../../connections/effective-schema.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { canReadPii } from '../../crud/mask.js';
import { readViewFor } from '../../crud/read-view.js';
import { rowLimitContextOf, rowTestOf } from '../../crud/row-limit-context.js';
import { readDeskQueue } from '../../desk/queue.js';
import { ForbiddenError, NotFoundError } from '../../errors.js';
import { grantKeyOn } from '../../installs/resolve.js';
import { appKeyOfTable } from '../../leave/runtime.js';
import { appDeskPermission, type DeskAction } from '../../rbac/permissions.js';
import { getPrincipal } from '../../rbac/principal.js';

export interface DeskRouteDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  now?: () => number;
}

const deskParams = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200) });

const queueQuery = z.object({
  view: z.string().min(1).max(64).regex(/^[a-z][a-z0-9_]*$/).default('all'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(300).optional(),
});

const countsReply = z.object({ all: z.number(), mine: z.number(), unassigned: z.number(), at_risk: z.number(), missed: z.number(), unconfirmed: z.number() });
const queueReply = z.object({
  data: z.object({
    now: z.string(),
    view: z.string(),
    lines: z.array(z.object({ band: z.enum(['missed', 'at_risk', 'ok', 'paused']), dueAt: z.string().nullable(), row: z.record(z.string(), z.unknown()) })),
    next: z.string().nullable(),
    counts: countsReply,
  }),
});

/** The desk a route names, for somebody signed in who may read its tickets. Anything else is not there. */
export async function deskOf(
  deps: DeskRouteDeps,
  request: FastifyRequest,
  params: z.infer<typeof deskParams>,
): Promise<{ view: SnapshotView; table: ResolvedTable; rule: TableDeskRule; userId: string }> {
  const missing = () => new NotFoundError('There is no desk here.');
  const principal = getPrincipal(request);
  if (principal?.kind !== 'user') throw new ForbiddenError('A desk is read by a signed-in person.');
  const view = await deps.viewFor(params.connectionId);
  if (view === null) throw missing();
  let table: ResolvedTable;
  try {
    table = view.table(params.table);
  } catch {
    throw missing();
  }
  const rule = table.table?.desk;
  if (rule === undefined) throw missing();
  if (!(await request.can(`table:${params.connectionId}:${table.id}:read`))) throw missing();
  return { view, table, rule, userId: principal.id };
}

/** Whether this person holds one of a desk's rights, by its install. */
export async function holdsDeskRight(meta: MetaDb, request: FastifyRequest, connectionId: string, tableId: string, action: DeskAction): Promise<boolean> {
  const appKey = await appKeyOfTable(meta, connectionId, tableId);
  if (appKey === null) return false;
  return request.can(appDeskPermission(await grantKeyOn(meta, appKey, connectionId), action));
}

export function deskRoutes(deps: DeskRouteDeps): FastifyPluginAsyncZod {
  return async (app) => {
    app.get(
      '/desk/:connectionId/:table/queue',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading a desk\'s queue: nothing changes') },
        schema: { params: deskParams, querystring: queueQuery, response: { 200: queueReply } },
      },
      async (request) => {
        const { connectionId } = request.params;
        const { view, table, rule, userId } = await deskOf(deps, request, request.params);
        // As this person reads it: a column their role does not show is not on a line.
        const shown = (await readViewFor(request, view)).table(table.id);
        const resolution = await app.rbac.resolve(request);
        const rows = await rowLimitContextOf(deps.meta, resolution, connectionId, view.model);
        const { db, dialect } = await deps.manager.data(connectionId);
        const queue = await readDeskQueue({
          db,
          dialect,
          table: shown,
          rule,
          rowTest: rowTestOf(rows, table.id, 'read'),
          unmasked: await canReadPii(request, connectionId, table.id),
          userId,
          view: request.query.view,
          limit: request.query.limit,
          cursor: request.query.cursor,
          now: deps.now?.() ?? Date.now(),
        });
        return { data: queue };
      },
    );
  };
}
