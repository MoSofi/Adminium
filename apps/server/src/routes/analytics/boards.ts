// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's Boards: every board (a dashboard page) the person may open, and where each shows.
 *
 *   GET  /api/v1/analytics/boards                     the boards, newest change first
 *   POST /api/v1/analytics/boards                     { title, connectionId? }: a new, empty board, kept in the place
 *   PUT  /api/v1/analytics/boards/:pageId/place       { place: 'analytics' | null }: show it in the place, or in Pages
 *   POST /api/v1/analytics/boards/:pageId/figures     a figure's card ("Add to a board"), put at the bottom
 *   POST /api/v1/analytics/boards/:pageId/duplicate  { title }: a new board with the same cards, in the place
 *   POST /api/v1/analytics/figures/xlsx                a figure's table as an Excel workbook (its ⋯ › Download)
 *
 * A board shows in one place in the rail: the Analytics place (`place: 'analytics'`, out of the menu groups) or
 * Pages (its menu group). An app's board stays where its app put it. A connection's Overview, once saved, is a board
 * kept in the place too (`place: 'overview'`).
 *
 * Who: a board is listed for whoever may open it (its view grant, or page management, as the pages routes read).
 * Making and moving a board is page management, as making any page is; adding a figure to one is its edit grant (or
 * page management), as the layout route asks, and the change is kept in the board's history like Milo's.
 *
 * A figure's Excel file is written from the table the person already sees (the figure as read for them), through
 * the same workbook writer a table export uses: nothing is read here that they could not read.
 */
import { boardChangesRepo, newId, pagesRepo, usersRepo, type MetaDb, type Page } from '@adminium/meta';
import { randomBytes } from 'node:crypto';
import { queryDescriptorSchema, type PageLayout } from '@adminium/engine/config';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { XlsxSheet } from '../../export/xlsx.js';
import { boardOf, saveBoardChange } from '../../pages/board-edits.js';
import { seedPageGrants } from '../../pages/page-grants.js';
import { tagRoutes } from '../../security/route-audience.js';
import { buildUserPageEnvelope } from '../pages/envelope.js';

/** Who may make a page, and so make, save or move a board. */
export const PAGES_MANAGE = 'system:pages:manage';

export interface AnalyticsBoardsDeps {
  meta: MetaDb;
  /** After a board is made or moved: what the pages routes do after any page change. */
  onPageChanged?: ((connectionId: string | null) => void) | undefined;
}

const boardReply = z.object({
  pageId: z.string(),
  slug: z.string(),
  title: z.string(),
  connectionId: z.string().nullable(),
  /** How many figures it holds (cards bound to data). */
  figures: z.number().int(),
  createdAt: z.number(),
  updatedAt: z.number(),
  /** Who changed it last, when that is known (Milo's change, or who made it); null otherwise. */
  editedBy: z.string().nullable(),
  /** Kept in the Analytics place (`analytics`), saved as a database's Overview (`overview`), or in Pages (null). */
  place: z.enum(['analytics', 'overview']).nullable(),
  /** The app it came with (its key), or null for a board made here. */
  appKey: z.string().nullable(),
  /** May change it in the builder. */
  canEdit: z.boolean(),
  /** May move it between the place and Pages (page management, and not an app's). */
  canMove: z.boolean(),
});

const listReply = z.object({ data: z.object({ boards: z.array(boardReply), canCreate: z.boolean() }) });
const createBody = z.object({ title: z.string().trim().min(1).max(120), connectionId: z.string().min(1).max(64).nullable().optional() });
const createdReply = z.object({ data: z.object({ pageId: z.string(), slug: z.string() }) });
const placeBody = z.object({ place: z.enum(['analytics']).nullable() });
const placeReply = z.object({ data: z.object({ pageId: z.string(), place: z.enum(['analytics', 'overview']).nullable() }) });

/** A board holds at most this many cards, as Milo's tools and the builder allow. */
const BOARD_ITEMS_MAX = 60;

const figureBody = z.object({
  /** The card: a registered widget id, its size, and its config with the figure's `binding`. */
  widget: z.string().min(1).max(64),
  w: z.number().int().min(1).max(12),
  h: z.number().int().min(1).max(24),
  title: z.string().trim().min(1).max(120),
  config: z.record(z.string(), z.unknown()),
});
const figureReply = z.object({ data: z.object({ pageId: z.string(), slug: z.string(), instanceId: z.string() }) });

/** A figure's table, as the person sees it: at most 50 columns and 10,000 rows. */
const xlsxBody = z.object({
  title: z.string().trim().min(1).max(120),
  columns: z.array(z.object({ key: z.string().min(1).max(64), header: z.string().max(120), numeric: z.boolean() })).min(1).max(50),
  rows: z.array(z.record(z.string(), z.union([z.string().max(4000), z.number(), z.boolean(), z.null()]))).max(10_000),
});

const asRecord = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** The figures of a board: its cards that read data. */
export function figuresOf(page: Pick<Page, 'config'>): number {
  const layout = asRecord(asRecord(asRecord(page.config)['config'])['layout']);
  const items = Array.isArray(layout['items']) ? (layout['items'] as unknown[]) : [];
  return items.filter((item) => asRecord(asRecord(item)['config'])['binding'] !== undefined).length;
}

/** A slug of its own: `base`, then `base-2`, … as a new page's would be. */
async function freeSlug(meta: MetaDb, base: string): Promise<string> {
  const taken = new Set((await pagesRepo(meta).listAll()).map((page) => page.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

const slugOf = (title: string): string =>
  title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .slice(0, 48) || 'board';

function sessionUserId(request: FastifyRequest): string | null {
  if (request.apiKeyPrincipal !== null && request.apiKeyPrincipal !== undefined) return null;
  return (request as unknown as { user?: { id?: string } }).user?.id ?? null;
}

/**
 * Make a board (a dashboard page) kept in the Analytics place: an empty one from Boards, or a database's Overview
 * saved on its first edit. Its grants, audit line and the "config changed" every page change sends come with it.
 */
export async function createPlaceBoard(
  app: FastifyInstance,
  request: FastifyRequest,
  deps: AnalyticsBoardsDeps,
  input: { connectionId: string | null; title: string; slugBase: string; layout: PageLayout; place: 'analytics' | 'overview' },
): Promise<Page> {
  const pages = pagesRepo(deps.meta);
  const slug = await freeSlug(deps.meta, input.slugBase);
  const id = newId('page');
  // Out of the menu groups: it is opened from the Analytics place.
  const base = buildUserPageEnvelope({ id, slug, title: input.title, template: 'page-dashboard', navGroup: 'workspace', navOrder: 0, icon: 'chart-column', connectionId: input.connectionId, table: null });
  const envelope = { ...base, nav: { ...asRecord(base['nav']), hidden: true }, config: { ...asRecord(base['config']), layout: input.layout } };
  const page = await pages.create(
    { id, connectionId: input.connectionId, slug, type: 'page-dashboard', title: input.title, icon: 'chart-column', navGroup: null, navOrder: 0, config: envelope, origin: 'user', createdBy: sessionUserId(request), place: input.place },
    app.rbac.now(),
  );
  await seedPageGrants(deps.meta, page);
  await app.rbac.audit(request, {
    category: 'settings',
    action: 'page.create',
    ...(input.connectionId === null ? {} : { connectionId: input.connectionId }),
    changes: { after: { pageId: page.id, slug: page.slug, template: page.type, place: input.place } },
  });
  await configChanged(app, deps, input.connectionId);
  return page;
}

async function configChanged(app: FastifyInstance, deps: AnalyticsBoardsDeps, connectionId: string | null): Promise<void> {
  deps.onPageChanged?.(connectionId);
  if (app.hasDecorator('realtime')) app.realtime.publish('config-changed', 'config-changed', { connectionId, configVersion: await pagesRepo(deps.meta).configVersion() });
}

export function analyticsBoardsRoutes(deps: AnalyticsBoardsDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const pages = pagesRepo(meta);

  return async (app) => {
    tagRoutes(app, 'staff');

    app.get('/analytics/boards', { preHandler: [app.requireAuth], schema: { response: { 200: listReply } } }, async (request) => {
      const manage = await request.can(PAGES_MANAGE);
      const apps = new Map((await pages.navRows()).map((row) => [row.id, row.appKey ?? null]));
      const names = new Map<string, string | null>();
      const nameOf = async (userId: string | null): Promise<string | null> => {
        if (userId === null) return null;
        if (!names.has(userId)) names.set(userId, (await usersRepo(meta).findById(userId))?.name ?? null);
        return names.get(userId) ?? null;
      };
      const boards: z.infer<typeof boardReply>[] = [];
      for (const summary of await pages.listAll()) {
        if (summary.type !== 'page-dashboard' || !summary.isEnabled) continue;
        if (!manage && !(await request.can(`page:${summary.id}:view`))) continue;
        const page = await pages.findById(summary.id);
        if (page === null || !page.isEnabled) continue;
        const latest = (await boardChangesRepo(meta).list(page.id))[0];
        const appKey = apps.get(page.id) ?? null;
        boards.push({
          pageId: page.id,
          slug: page.slug,
          title: page.title,
          connectionId: page.connectionId,
          figures: figuresOf(page),
          createdAt: page.createdAt,
          updatedAt: page.updatedAt,
          editedBy: await nameOf(latest?.userId ?? page.createdBy),
          place: page.place,
          appKey,
          canEdit: manage || (await request.can(`page:${page.id}:edit`)),
          canMove: manage && appKey === null && page.origin !== 'project' && page.place !== 'overview',
        });
      }
      boards.sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title));
      return { data: { boards, canCreate: manage } };
    });

    app.post('/analytics/boards', { preHandler: [app.requireAuth], schema: { body: createBody, response: { 200: createdReply } } }, async (request) => {
      if (!(await request.can(PAGES_MANAGE))) throw new ForbiddenError('You may not make boards.', 'FORBIDDEN', { permission: PAGES_MANAGE });
      const { title } = request.body;
      const connectionId = request.body.connectionId ?? null;
      const page = await createPlaceBoard(app, request, deps, { connectionId, title, slugBase: slugOf(title), layout: { version: 1, items: [] }, place: 'analytics' });
      return { data: { pageId: page.id, slug: page.slug } };
    });

    app.post(
      '/analytics/boards/:pageId/figures',
      { preHandler: [app.requireAuth], schema: { params: z.object({ pageId: z.string().min(1).max(64) }), body: figureBody, response: { 200: figureReply } } },
      async (request) => {
        const page = await pages.findById(request.params.pageId);
        if (page === null || page.type !== 'page-dashboard') throw new NotFoundError('No such board.', { pageId: request.params.pageId });
        if (!(await request.can(PAGES_MANAGE)) && !(await request.can(`page:${page.id}:edit`))) {
          throw new ForbiddenError('You may not change this board.', 'FORBIDDEN', { permission: `page:${page.id}:edit` });
        }
        const board = boardOf(page);
        if ('refused' in board) throw new ValidationFailedError(board.refused, { pageId: page.id });
        const { widget, w, h, title } = request.body;
        const binding = queryDescriptorSchema.safeParse(request.body.config['binding']);
        if (!binding.success) throw new ValidationFailedError('This figure cannot be put on a board: what it reads does not read.', { issues: binding.error.issues.slice(0, 5) });
        if (board.layout.items.length >= BOARD_ITEMS_MAX) throw new ValidationFailedError(`"${page.title}" holds ${String(BOARD_ITEMS_MAX)} cards already.`, { pageId: page.id });
        const userId = sessionUserId(request);
        if (userId === null) throw new ForbiddenError('A board is changed by a person signed in.', 'FORBIDDEN');
        // At the bottom, across from the start.
        const y = board.layout.items.reduce((low, item) => Math.max(low, item.y + item.h), 0);
        const item = { i: `f-${randomBytes(6).toString('hex')}`, widget, x: 0, y, w, h, config: { ...request.body.config, title, binding: binding.data } };
        const layout = { ...board.layout, items: [...board.layout.items, item] };
        // Kept in the board's history beside Milo's changes, under a tool name of its own: it shows there, and can be put back.
        const saved = await saveBoardChange(meta, { board, layout, userId, tool: 'add_to_board', summary: { figures: [{ id: item.i, title }], fields: ['figure'] }, at: app.rbac.now(), audit: false });
        if (!saved.ok) throw saved.code === 'BOARD_GONE' ? new NotFoundError(saved.message, { pageId: page.id }) : new ConflictError(saved.message, 'PAGE_CHANGED', { pageId: page.id });
        await app.rbac.audit(request, {
          category: 'data',
          action: 'page.layout.update',
          ...(page.connectionId === null ? {} : { connectionId: page.connectionId }),
          changes: { after: { pageId: page.id, tool: 'add_to_board', changeId: saved.change.id } },
        });
        await configChanged(app, deps, page.connectionId);
        return { data: { pageId: page.id, slug: page.slug, instanceId: item.i } };
      },
    );

    // "Duplicate": a new board with the same cards, kept in the place, for who may make pages.
    app.post(
      '/analytics/boards/:pageId/duplicate',
      { preHandler: [app.requireAuth], schema: { params: z.object({ pageId: z.string().min(1).max(64) }), body: z.object({ title: z.string().trim().min(1).max(120) }), response: { 200: createdReply } } },
      async (request) => {
        if (!(await request.can(PAGES_MANAGE))) throw new ForbiddenError('You may not make boards.', 'FORBIDDEN', { permission: PAGES_MANAGE });
        const page = await pages.findById(request.params.pageId);
        if (page === null || page.type !== 'page-dashboard' || !page.isEnabled) throw new NotFoundError('No such board.', { pageId: request.params.pageId });
        const board = boardOf(page);
        if ('refused' in board) throw new ValidationFailedError(board.refused, { pageId: page.id });
        const { title } = request.body;
        const copy = await createPlaceBoard(app, request, deps, { connectionId: page.connectionId, title, slugBase: slugOf(title), layout: board.layout, place: 'analytics' });
        return { data: { pageId: copy.id, slug: copy.slug } };
      },
    );

    app.post('/analytics/figures/xlsx', { preHandler: [app.requireAuth], schema: { body: xlsxBody } }, async (request, reply) => {
      const { title, columns, rows } = request.body;
      const chunks: Uint8Array[] = [];
      const sheet = new XlsxSheet(async (chunk) => void chunks.push(chunk), columns, { name: title });
      await sheet.start();
      for (const row of rows) await sheet.row(row);
      await sheet.finish();
      const name = `${title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 80) || 'figure'}.xlsx`;
      return reply
        .header('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .header('content-disposition', `attachment; filename="figure.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`)
        .header('cache-control', 'no-store')
        .send(Buffer.concat(chunks));
    });

    app.put(
      '/analytics/boards/:pageId/place',
      { preHandler: [app.requireAuth], schema: { params: z.object({ pageId: z.string().min(1).max(64) }), body: placeBody, response: { 200: placeReply } } },
      async (request) => {
        if (!(await request.can(PAGES_MANAGE))) throw new ForbiddenError('You may not move boards.', 'FORBIDDEN', { permission: PAGES_MANAGE });
        const page = await pages.findById(request.params.pageId);
        if (page === null || page.type !== 'page-dashboard') throw new NotFoundError('No such board.', { pageId: request.params.pageId });
        const appKey = (await pages.navRows()).find((row) => row.id === page.id)?.appKey ?? null;
        if (appKey !== null) throw new ValidationFailedError('A board that came with an app stays where its app puts it.', { pageId: page.id, appKey });
        if (page.place === 'overview') throw new ValidationFailedError('A database’s Overview stays in the Analytics place.', { pageId: page.id });
        const place = request.body.place;
        // Back in Pages: in the workspace group, unless the board still remembers one of its own.
        const patch = place === null && page.navGroup === null ? { place, navGroup: 'workspace' } : { place };
        const moved = await pages.updateMeta(page.id, patch, { at: app.rbac.now() });
        if (moved === 'not-found' || moved === 'conflict') throw new NotFoundError('No such board.', { pageId: page.id });
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'page.update',
          ...(page.connectionId === null ? {} : { connectionId: page.connectionId }),
          changes: { before: { pageId: page.id, place: page.place }, after: { pageId: page.id, place } },
        });
        await configChanged(app, deps, page.connectionId);
        return { data: { pageId: page.id, place: moved.place } };
      },
    );
  };
}
