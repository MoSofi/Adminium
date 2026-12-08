// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What Studio says of a site app (`GET /api/v1/sites/:app`), for someone who
 * manages apps: whether it was ever published, and what its published copy
 * opens to anyone, from the very entries the site door compiles
 * (`sites/scope.ts`):
 *
 *  - `anyone`: each table a visitor's page reads, with the columns it may
 *    show ("Anyone can see: Menu items: name, price");
 *  - `formsInto`: each table a site form writes to ("Forms go into").
 *
 * Whether visitors can reach the server is the privacy page's own check
 * (`GET /api/v1/privacy/reach`); whether the site is switched on, and its
 * address, are the app's customer side in the apps list. 404 while sites are
 * off or for an app that is not a site.
 */
import { dirname } from 'node:path';

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { HostedSurface } from '../../cli/surfaces-root.js';
import { NotFoundError } from '../../errors.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import { publishedSite, sitesEnabled } from '../../sites/document.js';
import type { SiteScopes } from '../../sites/scope.js';

export interface SitesStudioDeps {
  /** Every app side this server serves now. */
  surfaces: () => readonly HostedSurface[];
  scopes: SiteScopes;
}

export const siteStudioReply = z.object({
  /** Published at least once: its published copy is what visitors get. */
  published: z.boolean(),
  /** The published copy's revision; null while none. */
  rev: z.number().nullable(),
  /** The tables its pages read, each with the columns anyone may see, in the manifest's order. */
  anyone: z.array(z.object({ table: z.string(), columns: z.array(z.string()) })),
  /** The tables its forms write to. */
  formsInto: z.array(z.object({ table: z.string() })),
});
export type SiteStudioReply = z.infer<typeof siteStudioReply>;

export function sitesStudioRoutes(deps: SitesStudioDeps): FastifyPluginAsyncZod {
  return async (app) => {
    tagRoutes(app, 'staff');
    app.get(
      '/sites/:app',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        schema: { params: z.object({ app: z.string().min(1).max(200) }), response: { 200: siteStudioReply } },
      },
      async (request) => {
        const surface = sitesEnabled() ? deps.surfaces().find((one) => one.site === true && one.side === 'customer' && one.appKey === request.params.app) : undefined;
        if (surface === undefined) throw new NotFoundError(`"${request.params.app}" is not a site app here.`);
        const document = await publishedSite(dirname(surface.root));
        const scope = await deps.scopes.scopeFor(surface.appKey);
        return {
          published: document !== null,
          rev: document?.rev ?? null,
          anyone: scope === null ? [] : [...scope.tables.values()].map((table) => ({ table: table.entry, columns: [...table.resource.expose] })),
          formsInto: scope === null ? [] : [...scope.forms.values()].map((form) => ({ table: form.entry })),
        };
      },
    );
  };
}
