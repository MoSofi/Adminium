// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A board's history of Milo's changes, and their Undo.
 *
 * - `GET /pages/:pageId/board-changes`: the board's last 10 changes, newest
 *   first, each with who asked for it and whether it can be undone now
 *   (`available`, `undone`, `later`, `changed`, `expired`), for whoever may
 *   open the board. The change card and the board's History menu read it.
 * - `POST /pages/:pageId/board-changes/:changeId/undo`: put one change back,
 *   for whoever may change the board (a board Milo made, removed by its undo,
 *   needs page management). Refused (409 `BOARD_UNDO_REFUSED`, `details.state`)
 *   with the words of why when it is not `available`.
 */
import { boardChangeSummarySchema, pagesRepo, usersRepo, type MetaDb, type Page } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { AppError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../errors.js';
import { boardHistory, boardVersion, restoreBoardVersion, undoBoardChange } from '../../pages/board-edits.js';
import { tagRoutes } from '../../security/route-audience.js';

export interface BoardChangesRoutesDeps {
  meta: MetaDb;
  now?: () => number;
  /** Called after an undo wrote a board, as the pages routes call theirs. */
  onPageChanged?: (connectionId: string | null) => void;
}

const UNDO_STATES = ['available', 'undone', 'later', 'changed', 'expired'] as const;
const MANAGE = 'system:pages:manage';

const params = z.object({ pageId: z.string().min(1).max(64) });
const undoParams = params.extend({ changeId: z.string().min(1).max(64) });

const changeView = z.object({
  id: z.string(),
  tool: z.string(),
  summary: boardChangeSummarySchema,
  userId: z.string(),
  /** Who asked for it, by name; null when they are gone. */
  userName: z.string().nullable(),
  createdAt: z.number(),
  undoneAt: z.number(),
  undo: z.enum(UNDO_STATES),
});

const historyReply = z.object({ data: z.object({ revision: z.number(), changes: z.array(changeView) }) });
const undoReply = z.object({ data: z.object({ removed: z.boolean(), revision: z.number().nullable(), changeId: z.string() }) });

function requireUserId(request: FastifyRequest): string {
  const user = (request as unknown as { user?: { id?: string } }).user;
  const id = user?.id ?? request.apiKeyPrincipal?.id ?? null;
  if (id === null) throw new UnauthorizedError();
  return id;
}

export function boardChangesRoutes(deps: BoardChangesRoutesDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const pages = pagesRepo(meta);

  async function boardPage(request: FastifyRequest, pageId: string): Promise<Page> {
    requireUserId(request);
    const page = await pages.findById(pageId);
    if (page === null || !page.isEnabled || !((await request.can(`page:${pageId}:view`)) || (await request.can(MANAGE)))) {
      throw new NotFoundError(`page ${pageId} does not exist`);
    }
    return page;
  }

  return async (app) => {
    tagRoutes(app, 'staff');
    app.get('/pages/:pageId/board-changes', { schema: { params, response: { 200: historyReply } } }, async (request) => {
      const page = await boardPage(request, request.params.pageId);
      const rows = await boardHistory(meta, page, now());
      const users = usersRepo(meta);
      const names = new Map<string, string | null>();
      for (const row of rows) {
        if (!names.has(row.change.userId)) names.set(row.change.userId, (await users.findById(row.change.userId))?.name ?? null);
      }
      return {
        data: {
          revision: page.revision,
          changes: rows.map(({ change, undo }) => ({
            id: change.id,
            tool: change.tool,
            summary: change.summary,
            userId: change.userId,
            userName: names.get(change.userId) ?? null,
            createdAt: change.createdAt,
            undoneAt: change.undoneAt,
            undo,
          })),
        },
      };
    });

    // A version as it was right after one change: shown read-only from History.
    app.get('/pages/:pageId/board-changes/:changeId/version', { schema: { params: undoParams, response: { 200: z.object({ data: z.object({ layout: z.unknown() }) }) } } }, async (request) => {
      const page = await boardPage(request, request.params.pageId);
      const version = await boardVersion(meta, page, request.params.changeId);
      if (version === null) throw new NotFoundError('This board has no such version.');
      return { data: { layout: version.body['layout'] ?? { version: 1, items: [] } } };
    });

    // "Restore": a version put back as a new change, any of the last 10.
    app.post('/pages/:pageId/board-changes/:changeId/restore', { schema: { params: undoParams, response: { 200: z.object({ data: z.object({ revision: z.number(), changeId: z.string() }) }) } } }, async (request) => {
      const userId = requireUserId(request);
      const page = await boardPage(request, request.params.pageId);
      if (!((await request.can(`page:${page.id}:edit`)) || (await request.can(MANAGE)))) {
        throw new ForbiddenError('You do not have permission to edit this page.', 'PAGE_FORBIDDEN', { pageId: page.id });
      }
      const outcome = await restoreBoardVersion(meta, { page, changeId: request.params.changeId, userId, at: now() });
      if (!outcome.ok) {
        if (outcome.code === 'not-found') throw new NotFoundError(outcome.message);
        throw new AppError(409, 'BOARD_RESTORE_REFUSED', outcome.message, { state: outcome.code });
      }
      await app.rbac.audit(request, {
        category: 'data',
        action: 'page.layout.update',
        ...(page.connectionId === null ? {} : { connectionId: page.connectionId }),
        changes: { after: { pageId: page.id, restored: request.params.changeId, changeId: outcome.change.id } },
      });
      deps.onPageChanged?.(page.connectionId);
      if (app.hasDecorator('realtime')) {
        app.realtime.publish('config-changed', 'config-changed', { connectionId: page.connectionId, configVersion: await pages.configVersion() });
      }
      return { data: { revision: outcome.page.revision, changeId: outcome.change.id } };
    });

    app.post('/pages/:pageId/board-changes/:changeId/undo', { schema: { params: undoParams, response: { 200: undoReply } } }, async (request) => {
      const userId = requireUserId(request);
      const page = await boardPage(request, request.params.pageId);
      if (!((await request.can(`page:${page.id}:edit`)) || (await request.can(MANAGE)))) {
        throw new ForbiddenError('You do not have permission to edit this page.', 'PAGE_FORBIDDEN', { pageId: page.id });
      }
      const target = (await boardHistory(meta, page, now())).find((row) => row.change.id === request.params.changeId);
      // Undoing a board Milo made removes the page: that is page management's, as deleting it by hand is.
      if (target?.change.configBefore === null && !(await request.can(MANAGE))) {
        throw new ForbiddenError('Undoing this removes the board, which needs page management.', 'FORBIDDEN', { permission: MANAGE });
      }
      const outcome = await undoBoardChange(meta, { page, changeId: request.params.changeId, userId, at: now(), audit: false });
      if (!outcome.ok) {
        if (outcome.state === 'not-found') throw new NotFoundError(outcome.message);
        throw new AppError(409, 'BOARD_UNDO_REFUSED', outcome.message, { state: outcome.state });
      }
      await app.rbac.audit(request, {
        category: outcome.removed ? 'settings' : 'data',
        action: outcome.removed ? 'page.delete' : 'page.layout.update',
        ...(page.connectionId === null ? {} : { connectionId: page.connectionId }),
        changes: { after: { pageId: page.id, undid: outcome.change.id } },
      });
      deps.onPageChanged?.(page.connectionId);
      if (app.hasDecorator('realtime')) {
        app.realtime.publish('config-changed', 'config-changed', { connectionId: page.connectionId, configVersion: await pages.configVersion() });
      }
      return { data: { removed: outcome.removed, revision: outcome.page?.revision ?? null, changeId: outcome.change.id } };
    });
  };
}
