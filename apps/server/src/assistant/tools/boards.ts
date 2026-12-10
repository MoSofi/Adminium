// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Milo's board tools: the only tools that WRITE.
 *
 * `make_board`, `read_board`, `add_figure`, `set_figure`, `move_figure`,
 * `remove_figure` and `set_board_period` change a board the person asking may
 * change, as they could by hand:
 *
 * - WHO: a board's edit grant, or page management (`make_board` needs page
 *   management, as the New page screen does). A turn with no person changes
 *   nothing.
 * - WHAT: a figure Milo puts on a board is read first as the person asking
 *   (their tables, their columns, their row limits): one they may not read is
 *   refused in words, never a smaller board. A visitor figure needs the
 *   Visitors grant. A cohort (who comes back) and a funnel (how far rows get)
 *   are checked as the card reads them, the cohort's return table read-checked
 *   too, and each drawn on its own card.
 * - HOW: each change is written only if the board is still as it was read
 *   (`pages/board-edits.ts`, rev-checked), and kept in the board's history
 *   with the board as it was before, so it can be undone for a day. The
 *   change's id comes back with the result, for the card that offers Undo.
 *
 * The tools are offered only where they can do something: on a board the
 * person may change, and anywhere to a person who manages pages
 * ({@link boardToolNamesFor}).
 */
import { randomBytes } from 'node:crypto';

import { templateKind } from '@adminium/engine';
import { queryDescriptorSchema, type PageLayout, type QueryDescriptor } from '@adminium/engine/config';
import { newId, pagesRepo, type BoardChange, type BoardChangeSummary, type Page } from '@adminium/meta';

import { AppError } from '../../errors.js';
import { boardOf, recordBoardMade, saveBoardChange, type Board } from '../../pages/board-edits.js';
import { seedPageGrants } from '../../pages/page-grants.js';
import { buildUserPageEnvelope } from '../../routes/pages/envelope.js';
import { cohortOf } from '../../widget-data/cohorts.js';
import { resolveSource } from '../../widget-data/compiler.js';
import { funnelOf } from '../../widget-data/funnels.js';
import { readDescriptorAs } from '../../widget-data/read-as.js';
import { visitorFiguresOf } from '../../widget-data/visitor-figures.js';
import { dataPageOf } from '../data-page.js';
import type { AssistantBoardChange, AssistantTool, AssistantToolDeps, AssistantToolOutcome } from '../types.js';
import { viewOrError } from './schema.js';

type LayoutItem = PageLayout['items'][number];
type Failure = { error: { code: string; message: string } };

const GRID_COLUMNS = 12;
const MAX_H = 24;
/** A board holds at most this many cards (the layout's own cap). */
const BOARD_ITEMS_MAX = 60;

/** The card a figure is drawn on, by its shape, and its size (columns × half-rows) when none is asked. */
const CARD_FOR_SHAPE: Readonly<Partial<Record<QueryDescriptor['shape'], { widget: string; w: number; h: number }>>> = {
  'single-metric': { widget: 'kpi-stat-card', w: 3, h: 3 },
  'metric+delta': { widget: 'kpi-stat-card', w: 3, h: 3 },
  timeseries: { widget: 'chart-line-area', w: 8, h: 6 },
  categorical: { widget: 'chart-bar', w: 6, h: 6 },
};

/** The card a cohort or a funnel is drawn on, at the size its card asks. */
const CARD_FOR_KIND: Readonly<Record<'cohort' | 'funnel', { widget: string; w: number; h: number }>> = {
  cohort: { widget: 'chart-cohort-matrix', w: 8, h: 6 },
  funnel: { widget: 'chart-funnel', w: 4, h: 6 },
};

/** A period as `set_board_period` takes it, as the fixed window it writes. */
const PERIOD_WINDOWS: Readonly<Record<string, { last: number; unit: 'day' | 'week' | 'month'; offset?: number }>> = {
  today: { last: 1, unit: 'day' },
  yesterday: { last: 1, unit: 'day', offset: 1 },
  week: { last: 1, unit: 'week' },
  '7d': { last: 7, unit: 'day' },
  '30d': { last: 30, unit: 'day' },
  month: { last: 1, unit: 'month' },
  'last-month': { last: 1, unit: 'month', offset: 1 },
};
export const BOARD_PERIODS = Object.keys(PERIOD_WINDOWS);
const COMPARES = ['prior', 'year', 'none'] as const;

const MANAGE = 'system:pages:manage';

const fail = (code: string, message: string): Failure => ({ error: { code, message } });
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const int = (value: unknown): number | undefined => (typeof value === 'number' && Number.isInteger(value) ? value : undefined);

// --- which board, and may this person change it --------------------------------

async function mayChange(deps: AssistantToolDeps, pageId: string): Promise<boolean> {
  return (await deps.can(`page:${pageId}:edit`)) || (await deps.can(MANAGE));
}

/** The board a call is about: `board` when given, else the page the person is on. */
async function boardFor(args: Record<string, unknown>, deps: AssistantToolDeps): Promise<Board | Failure> {
  if (deps.userId === null) return fail('NO_PERSON', 'Nobody is asking, so no board is changed.');
  const named = text(args.board);
  const pageId = named !== '' ? named : (deps.host.pageId ?? '');
  if (pageId === '') return fail('NO_BOARD', 'Say which board: pass `board` (a board id from make_board), or ask on the board itself.');
  const page = await pagesRepo(deps.meta).findById(pageId);
  if (page === null || !page.isEnabled || !((await deps.can(`page:${pageId}:view`)) || (await deps.can(MANAGE)))) {
    return fail('BOARD_NOT_FOUND', `There is no board ${JSON.stringify(pageId)} you can open.`);
  }
  if (!(await mayChange(deps, pageId))) return fail('BOARD_FORBIDDEN', `You may look at "${page.title}" but not change it, so neither may I.`);
  const board = boardOf(page);
  return 'refused' in board ? fail('NOT_A_BOARD', board.refused) : board;
}

// --- what is on it ---------------------------------------------------------------

const titleOf = (item: LayoutItem): string => {
  const title = (item.config as { title?: unknown }).title;
  return typeof title === 'string' && title.trim() !== '' ? title : item.widget;
};

function periodWords(binding: QueryDescriptor): string | null {
  if (binding.kind === 'visitor-figures') {
    const visitors = binding.visitors as { period?: string; param?: string } | undefined;
    return visitors?.param !== undefined ? `follows the board's ${visitors.param} control` : (visitors?.period ?? '30d');
  }
  if (binding.kind === 'funnel') {
    const funnel = binding.funnel as { period?: string; param?: string } | undefined;
    return funnel?.param !== undefined ? `follows the board's ${funnel.param} control` : (funnel?.period ?? null);
  }
  if (binding.kind === 'cohort') {
    const cohort = binding.cohort as { unit?: string; periods?: number } | undefined;
    return `last ${String(cohort?.periods ?? 12)} ${cohort?.unit ?? 'month'} (cohorts)`;
  }
  const window = binding.window;
  if (window === undefined) return null;
  if (window.param !== undefined) return `follows the board's ${window.param} control`;
  const back = window.offset === undefined || window.offset === 0 ? '' : `, ${String(window.offset)} back`;
  return `last ${String(window.last)} ${window.unit}${window.calendar === true ? ' (calendar)' : ''}${back}`;
}

/** The board as the model is told it. */
function describe(board: Board): Record<string, unknown> {
  return {
    board: { id: board.page.id, title: board.page.title, revision: board.page.revision },
    figures: board.layout.items.map((item) => {
      const binding = queryDescriptorSchema.safeParse((item.config as { binding?: unknown }).binding);
      return {
        id: item.i,
        title: titleOf(item),
        card: item.widget,
        at: { x: item.x, y: item.y, w: item.w, h: item.h },
        ...(binding.success
          ? {
              kind: binding.data.kind,
              shape: binding.data.shape,
              ...(binding.data.kind === 'table-query' ? { connectionId: binding.data.connectionId, table: `${binding.data.source.schema ?? ''}.${binding.data.source.name}`.replace(/^\./, '') } : {}),
              period: periodWords(binding.data),
            }
          : {}),
      };
    }),
  };
}

const figureOf = (board: Board, id: string): LayoutItem | undefined => board.layout.items.find((item) => item.i === id);

/** The card under the answer: which board, what changed, and the change to undo. */
function changeCard(page: Page, change: BoardChange): AssistantBoardChange {
  return { pageId: page.id, slug: page.slug, title: page.title, changeId: change.id, tool: change.tool, summary: { figures: [...change.summary.figures], fields: [...change.summary.fields] } };
}

/** The board after a change, and the change's id for its Undo. */
function changed(board: Board, page: Page, change: BoardChange, layout: PageLayout): AssistantToolOutcome {
  return {
    boardChange: changeCard(page, change),
    result: {
      ...describe({ ...board, page, layout }),
      change: { id: change.id, tool: change.tool, summary: change.summary, undo: 'Undo is offered on the card for a day, while nobody changes the board after it.' },
    },
  };
}

async function save(deps: AssistantToolDeps, board: Board, layout: PageLayout, tool: string, summary: BoardChangeSummary): Promise<AssistantToolOutcome> {
  const saved = await saveBoardChange(deps.meta, { board, layout, userId: deps.userId as string, tool, summary, at: Date.now() });
  if (!saved.ok) return fail(saved.code, saved.message);
  deps.onBoardChanged?.(saved.page.connectionId);
  return changed(board, saved.page, saved.change, layout);
}

// --- a figure, read as the person asking -------------------------------------------

/**
 * The figure a call describes, checked and read as the person asking: the
 * card it is drawn on, or why it cannot go on a board.
 */
async function figureBinding(args: Record<string, unknown>, deps: AssistantToolDeps): Promise<{ binding: QueryDescriptor; card: { widget: string; w: number; h: number } } | Failure> {
  const raw = args.descriptor;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return fail('BAD_ARGS', 'A figure is a `descriptor` object, as `aggregate` takes it, with its `connectionId`.');
  const asked = raw as Record<string, unknown>;

  if (asked.kind === 'visitor-figures') {
    if (!(await deps.can('system:analytics:view'))) return fail('VISITORS_FORBIDDEN', 'You may not see the visitor counts, so I cannot put a visitor figure on a board for you.');
    const parsed = queryDescriptorSchema.safeParse({ ...asked, v: 2, connectionId: text(args.connectionId), source: asked.source ?? { name: '' } });
    if (!parsed.success) return fail('BAD_DESCRIPTOR', issues(parsed.error.issues));
    try {
      visitorFiguresOf(parsed.data);
    } catch (error) {
      return fail('BAD_DESCRIPTOR', error instanceof Error ? error.message : String(error));
    }
    const card = CARD_FOR_SHAPE[parsed.data.shape];
    if (card === undefined) return fail('BAD_SHAPE', 'A visitor figure on a board is a number, a series or a breakdown.');
    return { binding: parsed.data, card };
  }

  const connectionId = text(args.connectionId);
  if (connectionId === '') return fail('BAD_ARGS', 'A figure over a table needs its `connectionId`.');
  const found = await viewOrError(deps, connectionId);
  if ('error' in found) return found;
  // A cohort or a funnel keeps its kind (and is saved as `v: 2`, which both need); anything else is a table query.
  const special = asked.kind === 'cohort' || asked.kind === 'funnel' ? asked.kind : null;
  const parsed = queryDescriptorSchema.safeParse(
    special === null
      ? { ...asked, kind: 'table-query', connectionId }
      : { ...asked, v: Math.max(typeof asked.v === 'number' ? asked.v : 1, 2), shape: special === 'cohort' ? 'matrix' : 'categorical', connectionId },
  );
  if (!parsed.success) return fail('BAD_DESCRIPTOR', issues(parsed.error.issues));
  const binding = parsed.data;
  const card = special === null ? CARD_FOR_SHAPE[binding.shape] : CARD_FOR_KIND[special];
  if (card === undefined) return fail('BAD_SHAPE', 'A figure on a board is `single-metric`, `metric+delta`, `timeseries` or `categorical`, a cohort or a funnel.');
  const canRead = await deps.canReadTable(connectionId);
  let tableIds: string[];
  try {
    // The parts a cohort or a funnel carries, and how they go together, checked as its card checks them.
    if (special === 'funnel') funnelOf(binding);
    const returns = special === 'cohort' ? cohortOf(binding).returns.table : null;
    tableIds = [resolveSource(found.view, binding).id, ...(returns === null ? [] : [found.view.table(returns).id])];
  } catch (error) {
    return fail(error instanceof AppError ? error.code : 'BAD_DESCRIPTOR', error instanceof AppError ? error.message : 'That descriptor does not name a table you can read.');
  }
  for (const tableId of tableIds) {
    if (!(await canRead(tableId))) return fail('TABLE_FORBIDDEN', `You may not read ${tableId}, so I cannot put a figure of it on a board for you.`);
  }
  // Read once as the person asking, so a figure that would only ever say "failed" is refused now, in words.
  try {
    await readDescriptorAs(deps.meta, deps.manager, { userId: deps.userId, connectionId, descriptor: binding, at: new Date() });
  } catch (error) {
    return fail(error instanceof AppError ? error.code : 'QUERY_FAILED', error instanceof Error ? error.message : 'That figure could not be read.');
  }
  return { binding, card };
}

function issues(list: readonly { path: PropertyKey[]; message: string }[]): string {
  return list
    .slice(0, 6)
    .map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
    .join('; ');
}

/** A place on the grid, held to it: x + w within 12 columns. */
function placed(item: LayoutItem, args: Record<string, unknown>): LayoutItem {
  const w = Math.min(GRID_COLUMNS, Math.max(1, int(args.w) ?? item.w));
  const h = Math.min(MAX_H, Math.max(1, int(args.h) ?? item.h));
  const x = Math.min(GRID_COLUMNS - w, Math.max(0, int(args.x) ?? item.x));
  const y = Math.max(0, int(args.y) ?? item.y);
  return { ...item, x, y, w, h };
}

const bottomOf = (layout: PageLayout): number => layout.items.reduce((max, item) => Math.max(max, item.y + item.h), 0);

// --- the tools ---------------------------------------------------------------------

const BOARD_ARG = { type: 'string', description: 'The board\'s id. Leave out on the board the person is on.' };
const FIGURE_ARG = { type: 'string', description: 'The figure\'s id, from read_board.' };
const PLACE_ARGS = {
  x: { type: 'integer', minimum: 0, maximum: 11, description: 'Column, 0–11.' },
  y: { type: 'integer', minimum: 0, description: 'Row, in half-rows from the top.' },
  w: { type: 'integer', minimum: 1, maximum: 12, description: 'Width in columns (of 12).' },
  h: { type: 'integer', minimum: 1, maximum: MAX_H, description: 'Height in half-rows.' },
};
const DESCRIPTOR_ARGS = {
  connectionId: { type: 'string', description: 'The database the figure reads.' },
  descriptor: {
    type: 'object',
    description:
      'The figure, as `aggregate` takes it; shape single-metric, metric+delta (with `window`), timeseries or categorical. A visitor figure: `kind: "visitor-figures"` with `visitors`. Who comes back: `kind: "cohort"`, `source`, `cohort: { first, returns: { table, link, date }, unit, periods, value }`. How far rows get: `kind: "funnel"`, `source`, `funnel: { stages: { column, steps? } } or { dates: [...] }`, with `on` and `period` or `param`.',
  },
};

export const makeBoardTool: AssistantTool = {
  name: 'make_board',
  description: 'Make a new, empty board (a dashboard page) and return its id. Then put figures on it with add_figure and `board`.',
  args: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'The board\'s name, as the sidebar shows it.' },
      connectionId: { type: 'string', description: 'The database its figures mostly read; optional.' },
    },
    required: ['title'],
  },
  async run(args, deps) {
    if (deps.userId === null) return fail('NO_PERSON', 'Nobody is asking, so no board is made.');
    if (!(await deps.can(MANAGE))) return fail('PAGES_FORBIDDEN', 'You may not make pages, so I cannot make a board for you.');
    const title = text(args.title).slice(0, 120);
    if (title === '') return fail('BAD_ARGS', 'A board needs a `title`.');
    const connectionId = text(args.connectionId);
    if (connectionId !== '' && (await deps.manager.connections.findById(connectionId)) === null) return fail('CONNECTION_NOT_FOUND', `No connection has the id ${JSON.stringify(connectionId)}.`);

    const pages = pagesRepo(deps.meta);
    const all = await pages.listAll();
    const slug = freeSlug(title, new Set(all.map((row) => row.slug)));
    const orders = all.filter((row) => row.navGroup === 'workspace').map((row) => row.navOrder);
    const navOrder = orders.length === 0 ? 0 : Math.max(...orders) + 1;
    const id = newId('page');
    const at = Date.now();
    const envelope = buildUserPageEnvelope({ id, slug, title, template: 'page-dashboard', navGroup: 'workspace', navOrder, icon: null, connectionId: connectionId === '' ? null : connectionId, table: null });
    const page = await pages.create(
      {
        id,
        connectionId: connectionId === '' ? null : connectionId,
        slug,
        type: 'page-dashboard',
        title,
        icon: (envelope['nav'] as { icon: string }).icon,
        navGroup: 'workspace',
        navOrder,
        config: envelope,
        origin: 'user',
        createdBy: deps.userId,
      },
      at,
    );
    await seedPageGrants(deps.meta, page);
    const change = await recordBoardMade(deps.meta, { page, userId: deps.userId, summary: { figures: [], fields: ['board'] }, at });
    deps.onBoardChanged?.(page.connectionId);
    return {
      boardChange: changeCard(page, change),
      result: {
        board: { id: page.id, title: page.title, path: `/p/${page.slug}`, revision: page.revision },
        figures: [],
        change: { id: change.id, tool: change.tool, summary: change.summary, undo: 'Undo removes the board, for a day, while nobody changes it.' },
      },
    };
  },
};

/** A page address from a title: kebab-case, at most 31, made free with a number. */
export function freeSlug(title: string, taken: ReadonlySet<string>): string {
  const base =
    title
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/^[0-9-]+/, '')
      .slice(0, 27)
      .replace(/-+$/, '') || 'board';
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n += 1) {
    const slug = `${base}-${String(n)}`;
    if (!taken.has(slug)) return slug;
  }
  return `board-${randomBytes(4).toString('hex')}`;
}

export const readBoardTool: AssistantTool = {
  name: 'read_board',
  description: 'The board\'s figures: id, title, card, place on the 12-column grid, what each reads and over which period. Call it before changing a board.',
  args: { type: 'object', properties: { board: BOARD_ARG } },
  async run(args, deps) {
    const board = await boardFor(args, deps);
    if ('error' in board) return board;
    return { result: describe(board) };
  },
};

export const addFigureTool: AssistantTool = {
  name: 'add_figure',
  description: 'Put a figure on a board, read first as the person asking (refused if they may not read it). Placed at the bottom unless x/y say.',
  args: {
    type: 'object',
    properties: { board: BOARD_ARG, title: { type: 'string', description: 'The card\'s title.' }, ...DESCRIPTOR_ARGS, ...PLACE_ARGS },
    required: ['title', 'descriptor'],
  },
  async run(args, deps) {
    const board = await boardFor(args, deps);
    if ('error' in board) return board;
    const title = text(args.title).slice(0, 120);
    if (title === '') return fail('BAD_ARGS', 'A figure needs a `title`.');
    if (board.layout.items.length >= BOARD_ITEMS_MAX) return fail('BOARD_FULL', `"${board.page.title}" holds ${String(BOARD_ITEMS_MAX)} cards already.`);
    const figure = await figureBinding(args, deps);
    if ('error' in figure) return figure;
    const item = placed(
      { i: `m-${randomBytes(6).toString('hex')}`, widget: figure.card.widget, x: 0, y: bottomOf(board.layout), w: figure.card.w, h: figure.card.h, config: { title, binding: figure.binding } },
      args,
    );
    const layout = { ...board.layout, items: [...board.layout.items, item] };
    return save(deps, board, layout, 'add_figure', { figures: [{ id: item.i, title }], fields: ['figure'] });
  },
};

export const setFigureTool: AssistantTool = {
  name: 'set_figure',
  description: 'Change a figure\'s title, or what it reads (a new descriptor, read first as the person asking).',
  args: {
    type: 'object',
    properties: { board: BOARD_ARG, figure: FIGURE_ARG, title: { type: 'string', description: 'A new title.' }, ...DESCRIPTOR_ARGS },
    required: ['figure'],
  },
  async run(args, deps) {
    const board = await boardFor(args, deps);
    if ('error' in board) return board;
    const item = figureOf(board, text(args.figure));
    if (item === undefined) return fail('FIGURE_NOT_FOUND', `"${board.page.title}" has no figure ${JSON.stringify(text(args.figure))}. read_board lists them.`);
    const fields: string[] = [];
    let next: LayoutItem = item;
    const title = text(args.title).slice(0, 120);
    if (title !== '') {
      next = { ...next, config: { ...next.config, title } };
      fields.push('title');
    }
    if (args.descriptor !== undefined) {
      const figure = await figureBinding(args, deps);
      if ('error' in figure) return figure;
      // A card that draws another shape is another card; its size goes with it.
      next = figure.card.widget === item.widget ? next : { ...next, widget: figure.card.widget, w: figure.card.w, h: figure.card.h, x: Math.min(next.x, GRID_COLUMNS - figure.card.w) };
      next = { ...next, config: { ...next.config, binding: figure.binding } };
      fields.push('binding');
    }
    if (fields.length === 0) return fail('BAD_ARGS', 'Say what changes: a `title`, a `descriptor`, or both.');
    const layout = { ...board.layout, items: board.layout.items.map((other) => (other.i === item.i ? next : other)) };
    return save(deps, board, layout, 'set_figure', { figures: [{ id: item.i, title: titleOf(next) }], fields });
  },
};

export const moveFigureTool: AssistantTool = {
  name: 'move_figure',
  description: 'Move or resize a figure on the 12-column grid (x, y, w, h; any left out stay).',
  args: { type: 'object', properties: { board: BOARD_ARG, figure: FIGURE_ARG, ...PLACE_ARGS }, required: ['figure'] },
  async run(args, deps) {
    const board = await boardFor(args, deps);
    if ('error' in board) return board;
    const item = figureOf(board, text(args.figure));
    if (item === undefined) return fail('FIGURE_NOT_FOUND', `"${board.page.title}" has no figure ${JSON.stringify(text(args.figure))}. read_board lists them.`);
    const next = placed(item, args);
    const fields = [...(next.x !== item.x || next.y !== item.y ? ['position'] : []), ...(next.w !== item.w || next.h !== item.h ? ['size'] : [])];
    if (fields.length === 0) return fail('NOTHING_TO_DO', `"${titleOf(item)}" is already there.`);
    const layout = { ...board.layout, items: board.layout.items.map((other) => (other.i === item.i ? next : other)) };
    return save(deps, board, layout, 'move_figure', { figures: [{ id: item.i, title: titleOf(item) }], fields });
  },
};

export const removeFigureTool: AssistantTool = {
  name: 'remove_figure',
  description: 'Take a figure off a board.',
  args: { type: 'object', properties: { board: BOARD_ARG, figure: FIGURE_ARG }, required: ['figure'] },
  async run(args, deps) {
    const board = await boardFor(args, deps);
    if ('error' in board) return board;
    const item = figureOf(board, text(args.figure));
    if (item === undefined) return fail('FIGURE_NOT_FOUND', `"${board.page.title}" has no figure ${JSON.stringify(text(args.figure))}. read_board lists them.`);
    const layout = { ...board.layout, items: board.layout.items.filter((other) => other.i !== item.i) };
    return save(deps, board, layout, 'remove_figure', { figures: [{ id: item.i, title: titleOf(item) }], fields: ['figure'] });
  },
};

/**
 * A figure's binding over `period`, held against `compare`; null when it has no dates to hold to one. A figure drawn
 * over time with no window of its own (orders per month, all time) is dated by its bucket's column: it is held to the
 * period on that column, as a figure with a window is on its own.
 */
export function overPeriod(binding: QueryDescriptor, period: string, compare: (typeof COMPARES)[number] | undefined): QueryDescriptor | null {
  if (binding.kind === 'visitor-figures') {
    const { param: _param, compareParam: _compareParam, compare: was, ...visitors } = (binding.visitors ?? {}) as Record<string, unknown>;
    const held = compare === undefined ? was : compare === 'none' ? undefined : compare;
    return { ...binding, visitors: { ...visitors, period, ...(held === undefined ? {} : { compare: held }) } } as QueryDescriptor;
  }
  const window = binding.window ?? (binding.bucket === undefined ? undefined : { column: binding.bucket.column, last: 1, unit: 'day' as const, compareToPrior: false });
  if (window === undefined || window.ahead === true) return null;
  const span = PERIOD_WINDOWS[period]!;
  const { param: _param, compareParam: _compareParam, offset: _offset, compare: was, ...kept } = window;
  const held = compare === undefined ? (was ?? (window.compareToPrior ? 'prior' : 'none')) : compare;
  const next = {
    ...kept,
    last: span.last,
    unit: span.unit,
    calendar: true,
    ...(span.offset === undefined ? {} : { offset: span.offset }),
    compareToPrior: held !== 'none',
    ...(held === 'none' ? {} : { compare: held }),
  };
  return { ...binding, ...(held === 'year' ? { v: Math.max(binding.v ?? 1, 2) } : {}), window: next };
}

export const setBoardPeriodTool: AssistantTool = {
  name: 'set_board_period',
  description: `Show every dated figure on a board over one period (${BOARD_PERIODS.join(', ')}), held against the period before, a year back, or nothing. Figures with no dates stay as they are.`,
  args: {
    type: 'object',
    properties: {
      board: BOARD_ARG,
      period: { type: 'string', enum: BOARD_PERIODS },
      compare: { type: 'string', enum: [...COMPARES], description: 'Leave out to keep each figure\'s own.' },
    },
    required: ['period'],
  },
  async run(args, deps) {
    const board = await boardFor(args, deps);
    if ('error' in board) return board;
    const period = text(args.period);
    if (PERIOD_WINDOWS[period] === undefined) return fail('BAD_ARGS', `\`period\` is one of ${BOARD_PERIODS.join(', ')}.`);
    const compareArg = text(args.compare);
    if (compareArg !== '' && !(COMPARES as readonly string[]).includes(compareArg)) return fail('BAD_ARGS', '`compare` is "prior", "year" or "none".');
    const compare = compareArg === '' ? undefined : (compareArg as (typeof COMPARES)[number]);

    const touched: { id: string; title: string }[] = [];
    const undated: string[] = [];
    const items = board.layout.items.map((item) => {
      const binding = queryDescriptorSchema.safeParse((item.config as { binding?: unknown }).binding);
      if (!binding.success) return item;
      const next = overPeriod(binding.data, period, compare);
      const checked = next === null ? null : queryDescriptorSchema.safeParse(next);
      if (checked === null || !checked.success) {
        undated.push(titleOf(item));
        return item;
      }
      touched.push({ id: item.i, title: titleOf(item) });
      return { ...item, config: { ...item.config, binding: checked.data } };
    });
    if (touched.length === 0) return fail('NOTHING_DATED', `No figure on "${board.page.title}" is dated, so there is no period to set.`);
    const outcome = await save(deps, board, { ...board.layout, items }, 'set_board_period', { figures: touched, fields: ['period'], period, ...(compare === undefined ? {} : { compare }) });
    if (outcome.result !== undefined && undated.length > 0) (outcome.result as Record<string, unknown>).leftAsTheyAre = undated;
    return outcome;
  },
};

/** Every board tool, in the order the prompt lists them. */
export const BOARD_TOOLS: readonly AssistantTool[] = [makeBoardTool, readBoardTool, addFigureTool, setFigureTool, moveFigureTool, removeFigureTool, setBoardPeriodTool];

/**
 * The board tools this turn has: all but `make_board` on a board the person
 * may change; all of them to a person who manages pages; none otherwise.
 */
export async function boardToolNamesFor(deps: AssistantToolDeps): Promise<string[]> {
  if (deps.userId === null) return [];
  const manage = await deps.can(MANAGE);
  const page = await dataPageOf(deps);
  const onBoard = page !== null && templateKind(page.kind) === 'dashboard' && (manage || (await deps.can(`page:${page.id}:edit`)));
  if (!manage && !onBoard) return [];
  return BOARD_TOOLS.filter((tool) => manage || tool !== makeBoardTool).map((tool) => tool.name);
}

/** What the prompt says when the board tools are there. */
export const BOARD_TOOLS_NOTE = [
  'You can change boards with the board tools, as the person could by hand. Call read_board first; change one thing per call.',
  'Every figure you add is read as the person: when they may not read a table, say so ("I can\'t add Orders because you may not read it") and add nothing in its place.',
  'Each change comes back with a change id: the person can undo it for a day. Say in a sentence what you changed and where.',
  'A figure with no window has no dates and keeps all time when the board\'s period is set: when its table has a date the person would count by (an order date, an arrival), give the figure a `window` on that column.',
  'For "why did it move", read the figure\'s table with aggregate, broken down by a column, over this period and the one before, and say which part moved most.',
  'For "who comes back", add a cohort: `kind: "cohort"` on the people\'s table, `cohort.first` their first date, `cohort.returns` the table they come back in (its column that links to them, and its date), `unit` week or month, `periods` 2 to 12. For "how far do they get", add a funnel: `kind: "funnel"`, `funnel.stages.column` a choice column (its steps in order, or its own order), or `funnel.dates` 2 to 6 date columns in order.',
].join('\n');
