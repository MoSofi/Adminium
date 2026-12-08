// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Publish as template" in a site session (`designer/site/publish-template.ts`):
 *
 *   GET  /designer/sessions/:id/site/template?profile=private|catalog
 *        → {key, again, description, check}: the template's key, what Describe starts from, and the check over it
 *   POST /designer/sessions/:id/site/template/check  {profile, ...description} → the check, as described
 *   POST /designer/sessions/:id/site/template/pack   {profile, ...description} → the package (base64)
 *   POST /designer/sessions/:id/site/template/confirm {file} → 204: the person's word that they may share a picture marked Your own
 *
 * Only a site session, only while this server has sites (`siteEntries` refuses otherwise). A pack the review does
 * not pass is a 422 `TEMPLATE_CHECK` with the findings; nothing is written then.
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import type { Designer } from '../../designer/service.js';
import { checkAppTemplate, confirmPicture, packAppTemplate, TEMPLATE_CATEGORIES, templateDraft, templateKeyOf } from '../../designer/site/publish-template.js';
import { NotFoundError, ValidationFailedError } from '../../errors.js';
import { TemplateRefused } from '../../templates/pack.js';
import { APP_VERSION } from '../../version.js';
import { designerSessionParams } from './schema.js';

type App = Parameters<FastifyPluginAsyncZod>[0];

const RATE = { rateLimitBucket: 'designer' } as const;
const profile = z.enum(['private', 'catalog']);
const description = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().max(600),
    version: z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,6}$/),
    categories: z.array(z.enum(TEMPLATE_CATEGORIES)).max(TEMPLATE_CATEGORIES.length),
  })
  .strict();
const finding = z.object({ level: z.enum(['must-fix', 'should-fix', 'note']), code: z.string(), where: z.string(), words: z.string() }).passthrough();
const check = z.object({ verdict: z.enum(['pass', 'changes']), findings: z.array(finding), left: z.array(z.string()) });
const mark = z.object({
  template: z.string(),
  version: z.string(),
  name: z.string().optional(),
  description: z.string().optional(),
  categories: z.array(z.enum(TEMPLATE_CATEGORIES)).optional(),
});

export function siteTemplateRoutes(app: App, deps: { designer: Designer; root: string; guard: (request: FastifyRequest, reply: FastifyReply) => Promise<void> }): void {
  const appKeyOf = (id: string): string => deps.designer.siteEntries(id).appKey;

  app.get(
    '/designer/sessions/:id/site/template',
    { preHandler: deps.guard, config: RATE, schema: { params: designerSessionParams, querystring: z.object({ profile: profile.optional() }), response: { 200: z.object({ key: z.string(), again: mark.nullable(), description, check }) } } },
    async (request, reply) => {
      const appKey = appKeyOf(request.params.id);
      const draft = templateDraft(deps.root, appKey);
      const checked = await checkAppTemplate(deps.root, appKey, draft.description, request.query.profile ?? 'private', APP_VERSION);
      return reply.header('cache-control', 'no-store').send({ key: templateKeyOf(appKey), again: draft.again, description: draft.description, check: checked });
    },
  );

  app.post(
    '/designer/sessions/:id/site/template/check',
    { preHandler: deps.guard, config: { ...RATE, audit: auditExempt('a check reads the app’s files; nothing changes') }, schema: { params: designerSessionParams, body: description.extend({ profile }), response: { 200: check } } },
    async (request) => {
      const { profile: which, ...described } = request.body;
      return checkAppTemplate(deps.root, appKeyOf(request.params.id), described, which, APP_VERSION);
    },
  );

  app.post(
    '/designer/sessions/:id/site/template/pack',
    {
      preHandler: deps.guard,
      config: { ...RATE, audit: auditExempt('packing reads the app’s files and writes only the project’s own templates.json; the package is the person’s to save or submit') },
      schema: {
        params: designerSessionParams,
        body: description.extend({ profile }),
        response: { 200: z.object({ key: z.string(), version: z.string(), fileName: z.string(), integrity: z.string(), bytes: z.number(), tarball: z.string() }) },
      },
    },
    async (request) => {
      const { profile: which, ...described } = request.body;
      try {
        return await packAppTemplate(deps.root, appKeyOf(request.params.id), described, which, APP_VERSION);
      } catch (error) {
        if (error instanceof TemplateRefused) throw new ValidationFailedError(error.message, { reason: 'TEMPLATE_CHECK', findings: error.review.findings });
        throw error;
      }
    },
  );

  app.post(
    '/designer/sessions/:id/site/template/confirm',
    {
      preHandler: deps.guard,
      config: { ...RATE, audit: auditExempt('the person’s word on a picture of their own, kept in the project’s own template-confirmed.json; nothing leaves the project') },
      schema: { params: designerSessionParams, body: z.object({ file: z.string().min(1).max(300) }).strict() },
    },
    async (request, reply) => {
      if (!confirmPicture(deps.root, appKeyOf(request.params.id), request.body.file)) throw new NotFoundError('No such picture in this app');
      return reply.code(204).send();
    },
  );
}
