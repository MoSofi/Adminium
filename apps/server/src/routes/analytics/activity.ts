// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `GET /api/v1/analytics/activity?table=&row=[&installId=]` — what one
 * signed-in customer looked at (plan 89 S6, "Recently looked at"): the looks
 * kept for their own row, newest first, at most 500.
 *
 * A person's data: behind the privacy people grant (`system:privacy:people`,
 * held by `system:privacy:manage` too), as far as it reaches (an app's role
 * reaches its own install's customers alone); a signed-in person only, never
 * an API key. Reads no source row: the table and row named are the keys the
 * looks were kept under.
 */
import { customerActivityRepo, type MetaDb } from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { ForbiddenError, UnauthorizedError } from '../../errors.js';
import { inScope, privacyScopeOf } from '../../privacy/scope.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';

const activityQuery = z
  .object({
    table: z.string().min(1).max(128),
    row: z.string().min(1).max(128),
    installId: z.string().min(1).max(64).optional(),
  })
  .strict();

const activityReply = z.object({
  data: z.array(z.object({ installId: z.string(), entry: z.string(), thing: z.string(), at: z.number() })),
});

export function analyticsActivityRoutes(deps: { meta: MetaDb }): FastifyPluginAsyncZod {
  const { meta } = deps;
  return async (app) => {
    tagRoutes(app, 'staff');
    app.get('/analytics/activity', { preHandler: [app.requireAuth], schema: { querystring: activityQuery, response: { 200: activityReply } } }, async (request) => {
      if (request.apiKeyPrincipal != null) throw new ForbiddenError('A person’s data is asked for by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
      const userId = (request as unknown as { user?: { id?: string } }).user?.id;
      if (userId === undefined) throw new UnauthorizedError();
      const scope = await privacyScopeOf(meta, userId);
      if (scope === null) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { permission: PERMISSIONS.privacyPeople });
      const { table, row, installId } = request.query;
      const looks = await customerActivityRepo(meta).list({ claimedTable: table, claimedRow: row, installId });
      return { data: looks.filter((one) => inScope(scope.apps, one.installId)).map((one) => ({ installId: one.installId, entry: one.entry, thing: one.thing, at: one.at })) };
    });
  };
}
