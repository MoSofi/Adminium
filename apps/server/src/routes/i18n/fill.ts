// SPDX-License-Identifier: AGPL-3.0-only
/**
 * FILL WITH AI, ITS ROUTES (`translations/fill/service.ts` is the run).
 *
 *   POST /i18n/fill/estimate      what a fill would do and cost, and its checks
 *   POST /i18n/fill               start one
 *   GET  /i18n/runs               a language's runs of a package, the newest first
 *   GET  /i18n/runs/:id           one run, for its card
 *   POST /i18n/runs/:id/pause     after the batch in hand
 *   POST /i18n/runs/:id/resume    a paused run goes on (a new cap for one that stopped at it)
 *   POST /i18n/runs/:id/cancel    stops for good; its drafts stay
 *   POST /i18n/runs/:id/undo      stops it first, then takes its drafts away
 *   POST /i18n/runs/:id/suggest   "Suggest again" for one word
 *   POST /i18n/runs/:id/retry     "Try again" for the failed words
 *   GET  /i18n/ai                 the connection, the person's say, and each language's drafts switch
 *   PUT  /i18n/ai/drafts          "Show AI drafts to customers" for one language
 *   GET  /i18n/ai/limits          each role's per-run limit
 *   PUT  /i18n/ai/limits/:roleId  one role's
 *
 * Filling needs `translations.ai`. Choosing the connection, the model or a cap
 * past the person's limit needs `llm.run` besides: without it a fill runs on
 * the default connection and its cap is the limit the admin set for the
 * person's role. The drafts switch is `translations.manage`'s, the limits are
 * `roles.manage`'s. Every write is audited.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { localesRepo, permissionsRepo, readI18nVersion, rolesRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import { isBuiltinLocaleId } from '@adminium/i18n';

import { AppError, ForbiddenError, NotFoundError } from '../../errors.js';
import { bcp47 } from '../../i18n/bcp47.js';
import { instanceLanguages } from '../../i18n/instance-languages.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { storeLocaleOf } from '../../translations/folder.js';
import { DEFAULT_AI_RUN_LIMIT, type FillActor, type FillService } from '../../translations/fill/service.js';
import {
  aiDraftsBody,
  aiDraftsReply,
  aiLimitBody,
  aiLimitParams,
  aiLimitsReply,
  aiStateReply,
  fillBody,
  fillEstimateReply,
  fillResumeBody,
  fillRetryBody,
  fillRunParams,
  fillRunView,
  fillRunsQuery,
  fillRunsReply,
  fillSuggestBody,
  fillSuggestReply,
  fillUndoReply,
} from './schema.js';

export interface FillRoutesDeps {
  meta: MetaDb;
  fill: FillService;
  requireManage: (request: { can: (p: string) => Promise<boolean> }) => Promise<void>;
}

type Asker = FastifyRequest & { user?: { id: string } | null | undefined };

const AI_LIMITS = 'translations.aiRunLimits';
const FILL_GRANT = 'translations.ai';

/** The most one run of a person's may spend: the highest limit among their roles that may fill. */
export async function aiLimitOf(meta: MetaDb, userId: string | null): Promise<number> {
  if (userId === null) return DEFAULT_AI_RUN_LIMIT;
  const limits = ((await settingsRepo(meta).get(AI_LIMITS)) ?? {}) as Record<string, number>;
  const permissions = permissionsRepo(meta);
  let best: number | null = null;
  for (const role of await rolesRepo(meta).rolesForUser(userId)) {
    const grants = await permissions.listForRole(role.id);
    if (!grants.some((grant) => grant.resourceKind === 'system' && grant.resourceRef === FILL_GRANT)) continue;
    const limit = limits[role.id] ?? DEFAULT_AI_RUN_LIMIT;
    best = best === null ? limit : Math.max(best, limit);
  }
  return best ?? DEFAULT_AI_RUN_LIMIT;
}

export function fillRoutes(deps: FillRoutesDeps) {
  const { meta, fill } = deps;

  async function requireFill(request: Asker): Promise<FillActor> {
    if (!(await request.can(PERMISSIONS.translationsAi))) {
      throw new ForbiddenError('You do not have permission to fill translations with AI.', 'FORBIDDEN', { permission: PERMISSIONS.translationsAi });
    }
    const userId = request.user?.id ?? null;
    const mayChoose = await request.can(PERMISSIONS.llmRun);
    return { userId, mayChoose, limit: mayChoose ? null : await aiLimitOf(meta, userId) };
  }

  /** Every role with its limit, and whether it may fill and choose. */
  async function limitsView(limits: Record<string, number>) {
    const permissions = permissionsRepo(meta);
    const roles = [];
    for (const role of await rolesRepo(meta).list()) {
      const system = (await permissions.listForRole(role.id)).filter((grant) => grant.resourceKind === 'system').map((grant) => grant.resourceRef);
      roles.push({ id: role.id, name: role.name, slug: role.slug, tokens: limits[role.id] ?? null, fills: system.includes(FILL_GRANT), chooses: system.includes('llm.run') });
    }
    return { default: DEFAULT_AI_RUN_LIMIT, roles };
  }

  async function requireRoles(request: Asker): Promise<void> {
    if (!(await request.can(PERMISSIONS.rolesManage))) throw new ForbiddenError('You do not have permission to manage roles.', 'FORBIDDEN', { permission: PERMISSIONS.rolesManage });
  }

  return async (app: FastifyInstance): Promise<void> => {
    const api = app.withTypeProvider<ZodTypeProvider>();

    api.post('/i18n/fill/estimate', { schema: { body: fillBody, response: { 200: fillEstimateReply } } }, async (request) => {
      const actor = await requireFill(request);
      return await fill.estimate(request.body, actor);
    });

    api.post('/i18n/fill', { schema: { body: fillBody, response: { 200: fillRunView } } }, async (request) => {
      const actor = await requireFill(request);
      const run = await fill.start(request.body, actor);
      await app.rbac.audit(request, {
        category: 'settings',
        action: 'i18n.fill.start',
        changes: { after: { runId: run.id, scope: run.scope, install: run.install, locale: run.locale, model: run.model, connectionId: run.connectionId, capTokens: run.capTokens, words: run.total } },
      });
      return run;
    });

    api.get('/i18n/runs', { schema: { querystring: fillRunsQuery, response: { 200: fillRunsReply } } }, async (request) => {
      await requireFill(request);
      return { items: await fill.list(request.query) };
    });

    api.get('/i18n/runs/:id', { schema: { params: fillRunParams, response: { 200: fillRunView } } }, async (request) => {
      await requireFill(request);
      return await fill.view(request.params.id);
    });

    api.post('/i18n/runs/:id/pause', { schema: { params: fillRunParams, response: { 200: fillRunView } } }, async (request) => {
      await requireFill(request);
      const run = await fill.pause(request.params.id);
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.fill.pause', changes: { after: { runId: run.id, status: run.status } } });
      return run;
    });

    api.post('/i18n/runs/:id/resume', { schema: { params: fillRunParams, body: fillResumeBody, response: { 200: fillRunView } } }, async (request) => {
      const actor = await requireFill(request);
      const run = await fill.resume(request.params.id, actor, request.body.capTokens);
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.fill.resume', changes: { after: { runId: run.id, status: run.status, capTokens: run.capTokens } } });
      return run;
    });

    api.post('/i18n/runs/:id/cancel', { schema: { params: fillRunParams, response: { 200: fillRunView } } }, async (request) => {
      await requireFill(request);
      const run = await fill.cancel(request.params.id);
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.fill.cancel', changes: { after: { runId: run.id, status: run.status } } });
      return run;
    });

    api.post('/i18n/runs/:id/undo', { schema: { params: fillRunParams, response: { 200: fillUndoReply } } }, async (request) => {
      await requireFill(request);
      const run = await fill.undo(request.params.id, request.user?.id ?? null);
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.fill.undo', changes: { after: { runId: run.id, stoppedFirst: run.stoppedFirst, ...(run.undone ?? {}) } } });
      return run;
    });

    api.post('/i18n/runs/:id/suggest', { schema: { params: fillRunParams, body: fillSuggestBody, response: { 200: fillSuggestReply } } }, async (request) => {
      await requireFill(request);
      const { part, key, rejected, reason } = request.body;
      const suggestion = await fill.suggest(request.params.id, part, key, rejected, reason);
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.fill.suggest', changes: { after: { runId: request.params.id, part, key } } });
      return suggestion;
    });

    api.post('/i18n/runs/:id/retry', { schema: { params: fillRunParams, body: fillRetryBody, response: { 200: fillRunView } } }, async (request) => {
      await requireFill(request);
      const run = await fill.retry(request.params.id, request.body.keys);
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.fill.retry', changes: { after: { runId: run.id, keys: request.body.keys?.length ?? null } } });
      return run;
    });

    // --- the AI side of Translations: the connection, the person's say, the drafts switch -----------------

    api.get('/i18n/ai', { schema: { response: { 200: aiStateReply } } }, async (request) => {
      const mayFill = await request.can(PERMISSIONS.translationsAi);
      if (!mayFill) await deps.requireManage(request);
      const mayChoose = mayFill && (await request.can(PERMISSIONS.llmRun));
      const { connection, model, refusal } = await fill.connectionOf({});
      const hidden = await fill.hiddenDrafts();
      const rows = new Map((await localesRepo(meta).list()).map((row) => [row.locale, row]));
      const languages = (await instanceLanguages(meta)).languages.map((one) => {
        const locale = storeLocaleOf(one.tag);
        return { locale, tag: one.tag, showDrafts: rows.get(locale)?.aiDrafts ?? false, hiddenDrafts: (rows.get(locale)?.aiDrafts ?? false) ? 0 : (hidden.get(locale) ?? 0) };
      });
      return {
        connection: connection === null ? null : { id: connection.id, provider: connection.provider, model },
        noConnection: refusal,
        mayFill,
        mayChoose,
        limit: mayFill && !mayChoose ? await aiLimitOf(meta, request.user?.id ?? null) : null,
        languages,
      };
    });

    api.put('/i18n/ai/drafts', { schema: { body: aiDraftsBody, response: { 200: aiDraftsReply } } }, async (request) => {
      await deps.requireManage(request);
      const tag = bcp47(request.body.locale);
      const locale = storeLocaleOf(tag);
      if (!(await instanceLanguages(meta)).languages.some((one) => one.tag === tag)) throw new AppError(422, 'ERR_I18N_LANGUAGE', `${tag} is not a language this server offers.`);
      const done = await localesRepo(meta).setAiDrafts(locale, request.body.show, { builtin: isBuiltinLocaleId(locale), updatedBy: request.user?.id ?? null });
      if (!done) throw new NotFoundError(`${tag} is not a language this server offers.`);
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.ai-drafts', changes: { after: { locale, show: request.body.show } } });
      const version = await readI18nVersion(meta.db);
      app.realtime.publish('config-changed', 'i18n.changed', { version }, Date.now());
      return { ok: true as const, locale, show: request.body.show, hiddenDrafts: request.body.show ? 0 : ((await fill.hiddenDrafts()).get(locale) ?? 0), version };
    });

    // --- the translator's limit: what one run of a role without `llm.run` may spend -----------------------

    api.get('/i18n/ai/limits', { schema: { response: { 200: aiLimitsReply } } }, async (request) => {
      await requireRoles(request);
      return await limitsView(((await settingsRepo(meta).get(AI_LIMITS)) ?? {}) as Record<string, number>);
    });

    api.put('/i18n/ai/limits/:roleId', { schema: { params: aiLimitParams, body: aiLimitBody, response: { 200: aiLimitsReply } } }, async (request) => {
      await requireRoles(request);
      const role = await rolesRepo(meta).findById(request.params.roleId);
      if (role === null) throw new NotFoundError(`No role "${request.params.roleId}".`);
      const settings = settingsRepo(meta);
      const limits = { ...(((await settings.get(AI_LIMITS)) ?? {}) as Record<string, number>) };
      const before = limits[role.id] ?? null;
      if (request.body.tokens === null) delete limits[role.id];
      else limits[role.id] = request.body.tokens;
      // Roles that went take their limits with them.
      const known = new Set((await rolesRepo(meta).list()).map((one) => one.id));
      for (const id of Object.keys(limits)) if (!known.has(id)) delete limits[id];
      await settings.set(AI_LIMITS, limits, { updatedBy: request.user?.id ?? null });
      await app.rbac.audit(request, { category: 'settings', action: 'i18n.ai-limit', changes: { before: { roleId: role.id, tokens: before }, after: { roleId: role.id, tokens: request.body.tokens } } });
      return await limitsView(limits);
    });
  };
}
