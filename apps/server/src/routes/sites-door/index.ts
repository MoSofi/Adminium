// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SITE DOOR (`/x/sites/api/<app>/…`): what a site's page reads, and
 * nothing it writes:
 *
 *   GET /x/sites/api/<app>/site                the published copy, as Publish wrote it
 *   GET /x/sites/api/<app>/rows/<entry>        the rows a `site` entry reaches, a page at a time
 *       ?where= &q= &order= &limit= &offset= &cursor=   asked only within the entry's own lists
 *
 * The rows are read through the entry compiled as the public API compiles
 * it (`sites/scope.ts`) and with the public list's own reader (`runList`):
 * its mandatory filters on the install's clock, its columns and nothing
 * else, no personal column unmasked. A setting it names must be on.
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

import { SHOPPER_OFFSET_MOST, SHOPPER_SEARCH_MIN } from '@adminium/manifest';

import type { Dialect } from '@adminium/engine';
import type { MetaDb } from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { HostedSurface } from '../../cli/surfaces-root.js';
import { collectFilterColumns, parseWhereParam, type RecordFilter } from '../../crud/filters.js';
import type { SnapshotView } from '../../crud/identifiers.js';
import { wallTimesAsInstants } from '../../crud/instants.js';
import { runList } from '../../crud/list.js';
import { ValidationFailedError } from '../../errors.js';
import { mandatoryAt } from '../../public-api/relative-filters.js';
import { shopperAsks } from '../../public-api/shopper.js';
import type { Switches } from '../../public-api/switches.js';
import type { SiteScopes } from '../../sites/scope.js';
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
  /** What each installed site app's site may read. */
  scopes: SiteScopes;
  /** A database's tables as the public API resolves them. */
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  /** A database to read from; throws when its connection is switched off. */
  data: (connectionId: string) => Promise<{ db: Parameters<typeof runList>[0]['db']; dialect: Dialect }>;
  /** The settings an entry may need on. */
  switches: Pick<Switches, 'isOn'>;
}

/** A visitor's list question the entry does not take: said without naming why. */
const REFUSED = { state: 'refused' } as const;

const rowsQuery = z.object({
  where: z.string().max(2000).optional(),
  q: z.string().max(200).optional(),
  order: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  cursor: z.string().max(500).optional(),
});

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

    app.get(
      `${SITES_API}/:app/rows/:entry`,
      {
        config: { rateLimitBucket: 'pages-door' },
        schema: { hide: true, params: z.object({ app: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/), entry: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/) }), querystring: rowsQuery },
      },
      async (request, reply) => {
        if (!(await open(request))) return unavailable(reply);
        // Only a published site's own app reads: an app with no published site has no door.
        const dir = siteAppDir(request.params.app);
        if (dir === null || (await publishedSite(dir)) === null) return unavailable(reply);
        const scope = await deps.scopes.scopeFor(request.params.app).catch(() => null);
        const opened = scope?.tables.get(request.params.entry);
        if (scope === null || scope === undefined || opened === undefined) return unavailable(reply);
        const { resource } = opened;
        const view = await deps.viewFor(scope.connectionId);
        let table;
        try {
          table = view?.table(opened.tableId);
        } catch {
          table = undefined;
        }
        if (view === null || table === undefined) return unavailable(reply);
        for (const setting of resource.requireSetting) {
          if (!(await deps.switches.isOn(scope.connectionId, setting.table, setting.column, setting.in))) return unavailable(reply);
        }

        const q = request.query;
        const shopper = resource.shopper ?? null;
        let where: string | undefined;
        if (q.where !== undefined) {
          let parsed: RecordFilter;
          try {
            parsed = parseWhereParam(q.where);
          } catch {
            return reply.status(400).send(REFUSED);
          }
          if (collectFilterColumns(parsed).some((column) => !resource.filterable.has(column)) || (shopper !== null && !shopperAsks(parsed, shopper.ops))) return reply.status(400).send(REFUSED);
          where = q.where;
        }
        if (q.q !== undefined && q.q.length > 0 && (resource.searchable.length === 0 || [...q.q.trim()].length < SHOPPER_SEARCH_MIN)) return reply.status(400).send(REFUSED);
        if (q.order !== undefined) {
          const named = q.order.split(',').map((part) => (part.split('.')[0] ?? '').trim());
          if (named.some((column) => column === '' || !resource.orderable.has(column))) return reply.status(400).send(REFUSED);
        }
        if (q.offset !== undefined && q.offset > SHOPPER_OFFSET_MOST) return reply.status(400).send(REFUSED);

        let handle;
        try {
          handle = await deps.data(scope.connectionId);
        } catch {
          return unavailable(reply);
        }
        const mandatory = mandatoryAt(resource.where, table, scope.timezone);
        if (q.offset !== undefined && q.cursor !== undefined) return reply.status(400).send(REFUSED);
        let result;
        try {
          result = await runList({
          db: handle.db,
          view,
          table,
          params: {
            ...(where === undefined ? {} : { where }),
            ...(q.q === undefined || q.q.length === 0 ? {} : { q: q.q }),
            ...(q.order !== undefined ? { order: q.order } : resource.defaultOrder === null ? {} : { order: resource.defaultOrder }),
            limit: Math.min(q.limit ?? resource.defaultLimit, resource.limit),
            // Paged by cursor (the first page an empty one) unless an offset is asked.
            ...(q.offset === undefined ? { cursor: q.cursor ?? '' } : { offset: q.offset }),
            count: 'none',
          },
          // A stranger never reads a masked column: the entry's columns are the boundary, masking the second line.
          canReadPii: false,
          dialect: handle.dialect,
          ...(mandatory === null ? {} : { mandatory }),
          exposeColumns: resource.expose,
          searchColumns: resource.searchable,
          });
        } catch (error) {
          // A cursor the server did not write, a page it cannot page by: refused, as any other question outside the lists.
          if (error instanceof ValidationFailedError) return reply.status(400).send(REFUSED);
          throw error;
        }
        const rows = result.data.map((row) => wallTimesAsInstants(row, table.columns, handle.dialect));
        return reply.send({ state: 'live', rows, next: result.cursor?.next ?? null });
      },
    );
  };
}
