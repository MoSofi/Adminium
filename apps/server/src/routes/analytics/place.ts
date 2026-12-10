// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the Analytics place needs before it draws anything:
 *
 *   GET /api/v1/analytics/place
 *
 * - `zone`: the business's own time zone, the one "This month" is counted in (the first database's, else the
 *   server's), for the period menu's dates and its note.
 * - `reach`: whether visitors can reach this server, the forms door's own answer for this request; `counting`:
 *   whether anything is counted at the server or at a place, and since when plain views are. Both only for
 *   whoever may see visitors (the analytics grant) or look after privacy: a person who reads only their tables'
 *   figures is told nothing about visitors.
 *
 * Every signed-in person may ask: the place is offered to anyone who may open a board.
 */
import { oldLevelOf, settingsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { formsReach, type FormsReachFacts } from '../../forms/reach.js';
import { businessZone } from '../../notifications/notify.js';
import { REACHABILITY_STATES } from '../../payments/reachability.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import { ANALYTICS_VIEW_PERMISSION } from './visitors.js';

export interface AnalyticsPlaceDeps {
  meta: MetaDb;
  /** The forms door's facts: the answer is the door's own, as the Privacy page's card reads it. */
  reach: FormsReachFacts;
}

const placeReply = z.object({
  data: z.object({
    zone: z.string(),
    reach: z.enum(REACHABILITY_STATES).nullable(),
    counting: z.object({ on: z.boolean(), since: z.number().nullable() }).nullable(),
  }),
});

export function analyticsPlaceRoutes(deps: AnalyticsPlaceDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  return async (app) => {
    tagRoutes(app, 'staff');
    app.get('/analytics/place', { preHandler: [app.requireAuth], schema: { response: { 200: placeReply } } }, async (request) => {
      const zone = await businessZone(meta);
      const visitors = (await request.can(ANALYTICS_VIEW_PERMISSION)) || (await request.can(PERMISSIONS.privacyManage));
      if (!visitors) return { data: { zone, reach: null, counting: null } };
      const [answer, tracking] = await Promise.all([formsReach(meta, deps.reach, request), settingsRepo(meta).get('analytics.tracking')]);
      // Counting is on when anything is counted anywhere; "since" is when plain views were last turned on.
      return { data: { zone, reach: answer.state, counting: { on: oldLevelOf(tracking) !== 'off', since: tracking.signals.views.since } } };
    });
  };
}
