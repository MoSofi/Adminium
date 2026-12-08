// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The templates list's lookup: `GET /api/v1/templates/catalog/:key/:version`.
 *
 * What a door asks before it offers a remix ("Remix <template> by
 * <author>?"): the desktop's `adminium://` link asks it of the server that is
 * open. It reads the LIVE list every time (`templates/catalog.ts`), never the
 * kept copy, so a listing hidden or withdrawn a moment ago is no longer
 * offered; it downloads nothing.
 *
 * Absent on a server without sites. Held by `designer:use`, the permission a
 * remix needs: someone who cannot remix has nothing to ask.
 */
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { AddOnCatalogError } from '../../add-ons/catalog.js';
import { NotFoundError, ValidationFailedError } from '../../errors.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { sitesEnabled } from '../../sites/document.js';
import type { TemplateCatalog } from '../../templates/catalog.js';
import { templateLookupParams, templateLookupReply } from './schema.js';

export interface TemplatesRoutesDeps {
  templates: Pick<TemplateCatalog, 'lookupCatalogTemplate'>;
}

export function templatesRoutes(deps: TemplatesRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    app.get(
      '/templates/catalog/:key/:version',
      {
        preHandler: app.rbac.require(PERMISSIONS.designerUse),
        schema: { params: templateLookupParams, response: { 200: templateLookupReply } },
      },
      async (request) => {
        if (!sitesEnabled()) throw new NotFoundError('This server has no sites.');
        const { key, version } = request.params;
        let entry;
        try {
          entry = await deps.templates.lookupCatalogTemplate(key, version);
        } catch (error) {
          if (error instanceof AddOnCatalogError) throw new ValidationFailedError(error.message, { reason: error.reason });
          throw error;
        }
        if (entry === null) {
          throw new NotFoundError(`The templates list on adminium.dev does not offer ${key} ${version}.`, { reason: 'TEMPLATE_NOT_OFFERED' });
        }
        return {
          data: {
            key: entry.key,
            version: entry.version,
            name: entry.name,
            tagline: entry.tagline,
            author: { name: entry.author.name, ...(entry.author.page === undefined ? {} : { page: entry.author.page }) },
            page: entry.page,
          },
        };
      },
    );
  };
}
