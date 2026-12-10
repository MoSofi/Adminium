// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's Overview: an automatic board per connection, until someone saves it.
 *
 *   GET  /api/v1/analytics/overview?connectionId=
 *   POST /api/v1/analytics/overview      { connectionId, layout }
 *
 * The GET answers, for the person asking:
 *
 * - `connections`: the databases they read at least one table of, the ones the Overview's selector offers;
 * - `saved`: the board this connection's Overview was saved as (`place: 'overview'`), when they may open it: the
 *   place shows that board instead of drawing one;
 * - else `board`: the board the generator draws from the connection's tables (the first domain's dashboard: its
 *   counts, its monthly line and its breakdown), never stored. Its figures over the table its monthly line is
 *   dated by follow the place's period and "Compare with" (`period`, `compare`); the monthly line keeps the last
 *   12 months; a figure over another table keeps what it counts. A figure over a table they may not read is left
 *   out; one over a table they read only some rows of is left out too, and `heldToRows` says so (the place says
 *   it once).
 *
 * The POST saves it: the first edit makes the Overview a board of its own, kept in the Analytics place. It needs
 * the right to make pages, as any new page does.
 */
import { generatePages, parseDatabaseModel, type DatabaseModel } from '@adminium/engine';
import { pageLayoutSchema, type PageLayout, type QueryDescriptor } from '@adminium/engine/config';
import { overridesRepo, pagesRepo, snapshotsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { applyOverrides } from '../../connections/effective-schema.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { SnapshotView, type ResolvedTable } from '../../crud/identifiers.js';
import { readViewFor } from '../../crud/read-view.js';
import { rowLimitContextOf, rowTestOf } from '../../crud/row-limit-context.js';
import { ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { generationModel } from '../../generate/run.js';
import { tagRoutes } from '../../security/route-audience.js';
import { resolveSource } from '../../widget-data/compiler.js';
import { PAGES_MANAGE, createPlaceBoard } from './boards.js';

/** The page params the place hands every board it shows. */
export const PLACE_PERIOD_PARAM = 'period';
export const PLACE_COMPARE_PARAM = 'compare';

export interface AnalyticsOverviewDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  /** After a board is saved: what the pages routes do after any page change. */
  onPageChanged?: ((connectionId: string | null) => void) | undefined;
}

const overviewQuery = z.object({ connectionId: z.string().min(1).max(64).optional() });

const overviewReply = z.object({
  data: z.object({
    connections: z.array(z.object({ id: z.string(), name: z.string(), engine: z.string() })),
    connectionId: z.string().nullable(),
    saved: z.object({ pageId: z.string(), slug: z.string(), title: z.string() }).nullable(),
    board: z.record(z.string(), z.unknown()).nullable(),
    heldToRows: z.boolean(),
    canSave: z.boolean(),
  }),
});

const saveBody = z.object({ connectionId: z.string().min(1).max(64), title: z.string().trim().min(1).max(120), layout: z.unknown() });
const saveReply = z.object({ data: z.object({ pageId: z.string(), slug: z.string() }) });

type Item = PageLayout['items'][number];

/** A figure's binding, when it is one read from the connection's tables. */
function tableBinding(item: Item): QueryDescriptor | null {
  const binding = item.config['binding'] as QueryDescriptor | undefined;
  if (typeof binding !== 'object' || binding === null) return null;
  return binding.kind === undefined || binding.kind === 'table-query' ? binding : null;
}

const sameSource = (a: QueryDescriptor['source'], b: QueryDescriptor['source']): boolean => a.name === b.name && (a.schema ?? null) === (b.schema ?? null);

/**
 * Put the figures that are left in order again: each, in the order it was drawn, at the first place of the
 * 12-column grid it fits, so a figure left out leaves no hole.
 */
export function packLayout(items: readonly Item[]): Item[] {
  const taken: boolean[][] = [];
  const free = (x: number, y: number, w: number, h: number) => {
    for (let row = y; row < y + h; row += 1) for (let col = x; col < x + w; col += 1) if (taken[row]?.[col] === true) return false;
    return true;
  };
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  return sorted.map((item) => {
    for (let y = 0; ; y += 1) {
      for (let x = 0; x + item.w <= 12; x += 1) {
        if (!free(x, y, item.w, item.h)) continue;
        for (let row = y; row < y + item.h; row += 1) {
          taken[row] ??= [];
          for (let col = x; col < x + item.w; col += 1) taken[row]![col] = true;
        }
        return { ...item, x, y };
      }
    }
  });
}

/**
 * The board as this reader may see it, its figures following the place's period. `axis` is the monthly line's
 * table and date column: the figures over that table count that period.
 */
export async function shapeForReader(
  layout: PageLayout,
  tableOf: (binding: QueryDescriptor) => ResolvedTable | null,
  reads: (table: ResolvedTable) => Promise<'whole' | 'some' | 'none'>,
): Promise<{ layout: PageLayout; heldToRows: boolean }> {
  const hero = layout.items.find((item) => item.widget === 'chart-line-area' && tableBinding(item)?.bucket !== undefined);
  const heroBinding = hero === undefined ? null : tableBinding(hero);
  const axis = heroBinding === null || heroBinding.bucket === undefined ? null : { source: heroBinding.source, column: heroBinding.bucket.column };
  let heldToRows = false;
  const kept: Item[] = [];
  for (const item of layout.items) {
    const binding = tableBinding(item);
    if (binding === null) {
      kept.push(item);
      continue;
    }
    const table = tableOf(binding);
    if (table === null) continue;
    const read = await reads(table);
    if (read === 'none') continue;
    if (read === 'some') {
      // A count over the rows they reach would read as the business's: left out, and said once.
      heldToRows = true;
      continue;
    }
    if (axis === null || !sameSource(binding.source, axis.source)) {
      kept.push(item);
      continue;
    }
    if (item === hero) {
      kept.push({ ...item, config: { ...item.config, binding: { ...binding, window: { column: axis.column, last: 12, unit: 'month' } } } });
      continue;
    }
    const { compareToPrior: _prior, compare: _compare, ...window } = binding.window ?? { column: axis.column, last: 30, unit: 'day' as const };
    const follows: QueryDescriptor = {
      ...binding,
      v: 2,
      shape: binding.shape === 'single-metric' && item.widget === 'kpi-stat-card' ? 'metric+delta' : binding.shape,
      window: { ...window, column: window.column, param: PLACE_PERIOD_PARAM, compareParam: PLACE_COMPARE_PARAM },
    } as QueryDescriptor;
    // "New orders (30d)": the period is the place's now, not thirty days.
    const title = typeof item.config['title'] === 'string' ? item.config['title'].replace(/\s*\(30d\)$/u, '') : item.config['title'];
    kept.push({ ...item, config: { ...item.config, title, binding: follows } });
  }
  return { layout: { ...layout, items: packLayout(kept) }, heldToRows };
}

export function analyticsOverviewRoutes(deps: AnalyticsOverviewDeps): FastifyPluginAsyncZod {
  const { meta, manager } = deps;
  const pages = pagesRepo(meta);

  /** The connection's tables as the generator and the figures know them, or null before its first look. */
  async function modelOf(connectionId: string): Promise<{ model: DatabaseModel; view: SnapshotView } | null> {
    const snapshot = await snapshotsRepo(meta).latest(connectionId);
    if (snapshot === null) return null;
    const connection = await manager.connections.findById(connectionId);
    const { model } = await generationModel(meta, connectionId, snapshot, connection?.settings.includedTables);
    const active = await overridesRepo(meta).listForConnection(connectionId, { status: 'active' });
    return { model, view: new SnapshotView(connectionId, applyOverrides(snapshot.schema as DatabaseModel, active)) };
  }

  /** The databases this person reads a table of. */
  async function connectionsFor(request: FastifyRequest): Promise<{ id: string; name: string; engine: string }[]> {
    const out: { id: string; name: string; engine: string }[] = [];
    for (const connection of await manager.connections.list()) {
      const snapshot = await snapshotsRepo(meta).latest(connection.id);
      if (snapshot === null) continue;
      for (const table of parseDatabaseModel(snapshot.schema).tables) {
        if (await request.can(`table:${connection.id}:${table.id}:read`)) {
          out.push({ id: connection.id, name: connection.name, engine: connection.engine });
          break;
        }
      }
    }
    return out;
  }

  /** The board a connection's Overview was saved as, if any. */
  async function savedOverview(connectionId: string) {
    return (await pages.listForConnection(connectionId)).find((page) => page.place === 'overview' && page.type === 'page-dashboard' && page.isEnabled) ?? null;
  }

  return async (app) => {
    tagRoutes(app, 'staff');

    app.get('/analytics/overview', { preHandler: [app.requireAuth], schema: { querystring: overviewQuery, response: { 200: overviewReply } } }, async (request) => {
      const connections = await connectionsFor(request);
      const connectionId = connections.find((one) => one.id === request.query.connectionId)?.id ?? connections[0]?.id ?? null;
      const canSave = await request.can(PAGES_MANAGE);
      const nothing = { connections, connectionId, saved: null, board: null, heldToRows: false, canSave };
      if (connectionId === null) return { data: nothing };

      const saved = await savedOverview(connectionId);
      if (saved !== null && ((await request.can(`page:${saved.id}:view`)) || canSave)) {
        return { data: { ...nothing, saved: { pageId: saved.id, slug: saved.slug, title: saved.title } } };
      }

      const known = await modelOf(connectionId);
      if (known === null) return { data: nothing };
      const dashboard = generatePages(known.model, { connectionId, intent: 'full-admin' }).pages.find((page) => page.template === 'page-dashboard');
      const parsed = dashboard === undefined ? null : pageLayoutSchema.safeParse((dashboard.config as { layout?: unknown }).layout);
      if (dashboard === undefined || parsed === null || !parsed.success) return { data: nothing };

      const view = await readViewFor(request, known.view);
      const rows = await rowLimitContextOf(meta, await app.rbac.resolve(request), connectionId, view.model);
      const { layout, heldToRows } = await shapeForReader(
        parsed.data,
        (binding) => {
          try {
            return resolveSource(view, binding);
          } catch {
            return null;
          }
        },
        async (table) => {
          if (!(await request.can(`table:${connectionId}:${table.id}:read`))) return 'none';
          return rowTestOf(rows, table.id, 'read') === null ? 'whole' : 'some';
        },
      );
      const board = { ...dashboard, config: { ...(dashboard.config as Record<string, unknown>), layout } };
      return { data: { ...nothing, board: board as Record<string, unknown>, heldToRows } };
    });

    app.post('/analytics/overview', { preHandler: [app.requireAuth], schema: { body: saveBody, response: { 200: saveReply } } }, async (request) => {
      if (!(await request.can(PAGES_MANAGE))) {
        throw new ForbiddenError('You may not make boards.', 'FORBIDDEN', { permission: PAGES_MANAGE });
      }
      const { connectionId, title } = request.body;
      if ((await manager.connections.findById(connectionId)) === null) throw new NotFoundError('No such database.', { connectionId });
      const layout = pageLayoutSchema.safeParse(request.body.layout);
      if (!layout.success) throw new ValidationFailedError('The board’s figures could not be read.', { issues: layout.error.issues.slice(0, 5) });
      const already = await savedOverview(connectionId);
      if (already !== null) return { data: { pageId: already.id, slug: already.slug } };

      const page = await createPlaceBoard(app, request, deps, { connectionId, title, slugBase: 'overview', layout: layout.data, place: 'overview' });
      return { data: { pageId: page.id, slug: page.slug } };
    });
  };
}
