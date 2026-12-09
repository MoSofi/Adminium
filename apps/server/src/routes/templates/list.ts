// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Templates: the templates list, and its switch.
 *
 *   GET /api/v1/templates/catalog?refresh=true → {data: {enabled, vetoed, fetchedAt, refusal, templates}}
 *   PUT /api/v1/templates/catalog {enabled}    → {data: {enabled, vetoed}}
 *
 * The list is the kept copy (`templates/catalog.ts`, young only) unless the
 * page asks for a fresh one (`?refresh=true`, when Studio opens it) or none is
 * kept: the Skins view's rule. A list that can't be read says why
 * (`refusal`) and keeps what was kept. The list is for showing; a remix reads
 * the live list again (`resolveCatalogTemplate`).
 *
 * While no list could be read (the list off by the environment, or
 * adminium.dev out of reach with nothing kept), the templates that came with
 * this build are listed in its place, each `bundled: true`; a remix of one
 * reads it from the bundle (`templates/catalog.ts`). With
 * `templates.catalogEnabled` off, none is listed.
 *
 * `vetoed`: the environment's network features are off, so no setting can
 * turn the list on; the page then offers no switch. The switch is the add-on
 * catalogue's twin (`PUT /add-ons/catalog`): `manifests.manage`, not
 * `settings.manage`, and an audit row.
 *
 * Both answer 404 `SITES_OFF` on a server without sites.
 */
import { auditRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { AddOnCatalogError } from '../../add-ons/catalog.js';
import { audited } from '../../audit/coverage.js';
import { NotFoundError } from '../../errors.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { sitesEnabled } from '../../sites/document.js';
import { bundleStandsIn, TEMPLATES_CATALOG_ENABLED_SETTING, type ListedTemplateEntry, type TemplateCatalog } from '../../templates/catalog.js';

export interface TemplatesListDeps {
  meta: MetaDb;
  templates: Pick<TemplateCatalog, 'isEnabled' | 'networkFeaturesAllowed' | 'fetchTemplates' | 'cachedTemplates' | 'withBundled'>;
}

const localized = z.record(z.string(), z.string());

/** One template as Studio shows it: what its card says, and nothing of its file. */
const listedTemplate = z.object({
  key: z.string(),
  version: z.string(),
  name: localized,
  tagline: localized,
  author: z.object({ name: z.string(), page: z.string().optional() }),
  languages: z.array(z.string()),
  shots: z.array(z.object({ src: z.string(), thumb: z.string().optional(), label: localized.optional() })),
  /** Its page on adminium.dev. */
  page: z.string(),
  /** Its live demo, when it has one. */
  demo: z.string().optional(),
  /** It came with this build: shown because no list could be read. */
  bundled: z.boolean(),
});

export const templatesListReply = z.object({
  data: z.object({
    enabled: z.boolean(),
    vetoed: z.boolean(),
    /** When the list shown was read from adminium.dev (ms); null when none is kept. */
    fetchedAt: z.number().nullable(),
    /** Why a fresh list couldn't be read; the kept one is shown meanwhile. */
    refusal: z.string().nullable(),
    templates: z.array(listedTemplate),
  }),
});

const switchReply = z.object({ data: z.object({ enabled: z.boolean(), vetoed: z.boolean() }) });

function listed(entry: ListedTemplateEntry): z.infer<typeof listedTemplate> {
  return {
    key: entry.key,
    version: entry.version,
    name: entry.name,
    tagline: entry.tagline,
    author: { name: entry.author.name, ...(entry.author.page === undefined ? {} : { page: entry.author.page }) },
    languages: entry.languages,
    shots: entry.shots,
    page: entry.page,
    ...(entry.demo === undefined ? {} : { demo: entry.demo }),
    bundled: entry.bundled === true,
  };
}

function sitesOn(): void {
  if (!sitesEnabled()) throw new NotFoundError('This server has no sites.', { reason: 'SITES_OFF' });
}

export function templatesListRoutes(deps: TemplatesListDeps): FastifyPluginAsyncZod {
  return async (app) => {
    app.get(
      '/templates/catalog',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        schema: { querystring: z.object({ refresh: z.enum(['true', 'false']).optional() }), response: { 200: templatesListReply } },
      },
      async (request, reply) => {
        sitesOn();
        const vetoed = !deps.templates.networkFeaturesAllowed();
        const enabled = await deps.templates.isEnabled();
        if (!enabled) {
          const bundled = await deps.templates.withBundled(null);
          return reply.header('cache-control', 'no-store').send({ data: { enabled, vetoed, fetchedAt: null, refusal: null, templates: bundled.map(listed) } });
        }
        let list = await deps.templates.cachedTemplates();
        let refusal: string | null = null;
        // Nothing stands in for a list that answered with something unreadable: only for one that didn't answer.
        let standIn = true;
        if (request.query.refresh === 'true' || list === null) {
          try {
            list = await deps.templates.fetchTemplates();
          } catch (error) {
            refusal = error instanceof AddOnCatalogError || error instanceof Error ? error.message : String(error);
            standIn = bundleStandsIn(error);
          }
        }
        const templates = list === null && !standIn ? [] : await deps.templates.withBundled(list);
        return reply.header('cache-control', 'no-store').send({
          data: { enabled, vetoed, fetchedAt: list?.fetchedAt ?? null, refusal, templates: templates.map(listed) },
        });
      },
    );

    app.put(
      '/templates/catalog',
      {
        // As the add-on catalogue's switch: whoever manages add-ons decides whether this server reads adminium.dev's lists.
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { body: z.object({ enabled: z.boolean() }).strict(), response: { 200: switchReply } },
      },
      async (request) => {
        sitesOn();
        const settings = settingsRepo(deps.meta);
        const before = (await settings.get(TEMPLATES_CATALOG_ENABLED_SETTING)) === true;
        const { enabled } = request.body;
        await settings.set(TEMPLATES_CATALOG_ENABLED_SETTING, enabled, { updatedBy: request.user?.id ?? null });
        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.email ?? 'unknown',
          category: 'add-on',
          action: 'template.catalog-toggled',
          changes: { before: { onlineEnabled: before }, after: { onlineEnabled: enabled } },
        });
        // The effective state: an environment veto outranks the stored setting.
        const allowed = deps.templates.networkFeaturesAllowed();
        return { data: { enabled: enabled && allowed, vetoed: !allowed } };
      },
    );
  };
}
