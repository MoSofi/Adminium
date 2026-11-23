// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE DOOR: `/api/v1/leave/:connectionId/…`. A person's way to their own
 * leave from the app's screens, and, as the verbs land, every move of a
 * request. Signed-in people only: a key is nobody's own leave.
 *
 *   GET /leave/:connectionId/:table/state   my figures, from the one read
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { WriteTarget } from '../../crud/write-context.js';
import type { RecordWriteService } from '../../crud/write-service.js';
import { ForbiddenError, NotFoundError } from '../../errors.js';
import { getPrincipal } from '../../rbac/principal.js';

export interface LeaveRouteDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  writes: Pick<RecordWriteService, 'leave'>;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
}

const leaveParams = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200) });

const yearFigures = z.object({
  year: z.number(),
  opened: z.boolean(),
  granted: z.number(),
  carried: z.number(),
  restored: z.number(),
  taken: z.number(),
  booked: z.number(),
  pending: z.number(),
  lapsed: z.number(),
  overdraft: z.number(),
  left: z.number(),
});

const standingReply = z.object({
  data: z.object({
    asOf: z.string(),
    types: z.array(
      z.object({
        typeId: z.string(),
        code: z.string(),
        years: z.array(yearFigures),
        lots: z.array(z.object({ tier: z.string().nullable(), from: z.string(), until: z.string().nullable(), state: z.string(), amount: z.number(), used: z.number(), left: z.number(), virtual: z.boolean() })),
      }),
    ),
  }),
});

export function leaveRoutes(deps: LeaveRouteDeps): FastifyPluginAsyncZod {
  return async (app) => {
    /** The leave table a route names, for somebody signed in who may read it. Anything else is a table that is not there. */
    async function leaveTable(request: FastifyRequest, params: z.infer<typeof leaveParams>) {
      const missing = () => new NotFoundError('There is no leave here.');
      const principal = getPrincipal(request);
      if (principal?.kind !== 'user') throw new ForbiddenError('Leave is a signed-in person\'s own.');
      const view = await deps.viewFor(params.connectionId);
      if (view === null) throw missing();
      let table: ResolvedTable;
      try {
        table = view.table(params.table);
      } catch {
        throw missing();
      }
      const rule = table.table?.leave;
      if (rule === undefined) throw missing();
      if (!(await request.can(`table:${params.connectionId}:${table.id}:read`))) throw missing();
      const runtime = deps.writes.leave;
      if (runtime === undefined) throw missing();
      const handle = await deps.manager.data(params.connectionId);
      const target = { connectionId: params.connectionId, view, table, db: handle.db, dialect: handle.dialect } as unknown as WriteTarget;
      return { rule, runtime, target, userId: principal.id };
    }

    app.get(
      '/leave/:connectionId/:table/state',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('a person reading their own leave figures: nothing changes') },
        schema: { params: leaveParams, response: { 200: standingReply } },
      },
      async (request) => {
        const { rule, runtime, target, userId } = await leaveTable(request, request.params);
        const data = await runtime.standing(target, rule, userId);
        if (data === null) throw new NotFoundError('You have no leave here.');
        return { data };
      },
    );
  };
}
