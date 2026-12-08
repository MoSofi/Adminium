// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SITE DOOR (`/x/sites/api/<app>/…`): what a site's page reads, and
 * nothing it writes. Its first answer is the site itself: the published
 * copy, as Publish wrote it (`GET /x/sites/api/<app>/site`).
 *
 * It answers only while all of these hold, and otherwise says "not
 * available", one body whatever the reason:
 * - this server has sites (`ADMINIUM_EXPERIMENTAL_SITES`) and the operator
 *   has not closed their doors (`ADMINIUM_SITES`);
 * - the app is an installed site app, and its site is published;
 * - the outside can reach this server (the forms door's own rule).
 *
 * A stranger's door: a signed-in person's session or key is let go, and the
 * `/x/` headers are the last word on every answer.
 */
import { dirname } from 'node:path';

import type { MetaDb } from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { HostedSurface } from '../../cli/surfaces-root.js';
import { strangerBusiness } from '../../forms/view.js';
import { formsReach } from '../../forms/reach.js';
import { tagRoutes } from '../../security/route-audience.js';
import { publishedSite, sitesEnabled } from '../../sites/document.js';
import { framedPageOf, xDoorHeaders } from '../x-door/headers.js';
import { X_PREFIX } from '../x-door/prefix.js';
import { strangerDoor } from '../x-door/stranger.js';

export interface SitesDoorDeps {
  meta: MetaDb;
  /** The surfaces served now: a site app's customer side among them. */
  surfaces: () => readonly HostedSurface[];
  /** `ADMINIUM_SITES`: the operator's switch for every site's door. */
  open: boolean;
  networkFeatures: boolean;
  desktop: boolean;
  trustProxy: boolean;
}

/** The site door's routes, under `/x/sites/api/`. */
export const SITES_API = `${X_PREFIX}/sites/api`;

export function sitesDoorRoutes(deps: SitesDoorDeps): FastifyPluginAsyncZod {
  /** The folder of the installed site app this key names, or null. */
  function siteAppDir(app: string): string | null {
    const surface = deps.surfaces().find((one) => one.site === true && one.side === 'customer' && one.appKey === app);
    return surface === undefined ? null : dirname(surface.root);
  }

  return async (app) => {
    tagRoutes(app, 'public');
    strangerDoor(app);
    xDoorHeaders(app, { framed: framedPageOf([]), websites: async () => [], previewing: () => false });

    async function unavailable(reply: FastifyReply): Promise<FastifyReply> {
      return reply.status(404).send({ state: 'unavailable', ...(await strangerBusiness(deps.meta)) });
    }

    async function open(request: FastifyRequest): Promise<boolean> {
      return sitesEnabled() && deps.open && (await formsReach(deps.meta, deps, request)).state === 'reachable';
    }

    app.get(
      `${SITES_API}/:app/site`,
      { config: { rateLimitBucket: 'pages-door' }, schema: { hide: true, params: z.object({ app: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/) }) } },
      async (request, reply) => {
        if (!(await open(request))) return unavailable(reply);
        const dir = siteAppDir(request.params.app);
        const document = dir === null ? null : await publishedSite(dir);
        if (document === null) return unavailable(reply);
        return reply.send({ state: 'live', document });
      },
    );
  };
}
