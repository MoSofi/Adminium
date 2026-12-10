// SPDX-License-Identifier: AGPL-3.0-only
/**
 * VISITOR FIGURES ON A BOARD (`kind: 'visitor-figures'`): what
 * strangers saw, as a card. Answered from the meta store's visitor counts
 * (the readers `viewDaysRepo`, `viewFacetsRepo`), never compiled against a
 * source, so the compiler refuses the kind as it refuses the other four that
 * are not table reads.
 *
 * WHO: whoever holds `system:analytics:view`, as the Visitors tab. A kind
 * whose things are rows of a source table (`row-view`) is read only where the
 * reader reads that table whole ({@link visibleCounts}); anything
 * else left out of the figure, never counted in under another heading.
 *
 * WHAT (`descriptor.visitors`, checked here; a browser only passes it on):
 *
 * - `figure: 'views'` — the views over the period: `single-metric`, or
 *   `metric+delta` held against the period before or a year back;
 * - `figure: 'series'` — the views a day: `timeseries`, with `compare`;
 * - `figure: 'tops'` — one kind's most seen things: `categorical`;
 * - `figure: 'breakdown'` — one dimension's most seen values (where visitors
 *   came from): `categorical`, values seen fewer than three times unnamed;
 * - `figure: 'tiles'` — the Overview's four tiles as one card:
 *   `record` with `views` (pages and site pages), `visitors` (each day's
 *   estimate summed; null with none), `formsSent` and `productViews`, the
 *   same four as `<name>Before` over the period held against (null with no
 *   compare), and `leftOut` (1 when some product views are on rows this
 *   reader reads only some of).
 *
 * `kinds` narrows to some kinds (pages and site pages when absent, the views
 * a person means), `installId` to one install, `thing` (with one install and
 * one kind) to one thing. The period: `period` (a period of the page grammar,
 * `30d` when absent) or `param` (follow the page's period control); held
 * against `compare` or the page's `compareParam`. Days are the venue's: the
 * board's connection's zone, UTC with none.
 */
import type { QueryDescriptor } from '@adminium/engine/config';
import { FACET_DIMS, viewDaysRepo, viewFacetsRepo, viewVisitorsRepo, type FacetDim, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { ForbiddenError, ValidationFailedError } from '../errors.js';
import { ANALYTICS_TOP_DEFAULT, ANALYTICS_VIEW_PERMISSION, FACET_FEW, visibleCounts, type TableKindCheck } from '../routes/analytics/visitors.js';
import { VIEW_KINDS, type ViewKind } from '../views/counter.js';
import { compareOf, periodSpan, priorWalls, type CompareWith, type WallSpan } from './compiler.js';
import type { ColumnMeta } from './shapers.js';

const PARAM = /^[a-zA-Z][a-zA-Z0-9_.]{0,63}$/;

/** What `descriptor.visitors` holds; the descriptor's own schema describes it (`query-descriptor.ts`). */
export const visitorFiguresSchema = z
  .object({
    figure: z.enum(['views', 'series', 'tops', 'breakdown', 'tiles']),
    kinds: z.array(z.string().min(1).max(24)).min(1).max(8).optional(),
    installId: z.string().min(1).max(64).optional(),
    thing: z.string().min(1).max(64).optional(),
    /** A look at a row (`row-view`): the table its things are rows of. */
    place: z.string().min(1).max(200).optional(),
    dim: z.string().min(1).max(16).optional(),
    top: z.number().int().min(1).max(50).optional(),
    period: z.string().min(1).max(32).optional(),
    param: z.string().regex(PARAM).optional(),
    compare: z.enum(['prior', 'year']).optional(),
    compareParam: z.string().regex(PARAM).optional(),
  })
  .strict()
  .refine((ask) => ask.thing === undefined || (ask.installId !== undefined && ask.kinds?.length === 1), { message: 'a thing is one install’s, of one kind' })
  .refine((ask) => ask.figure !== 'tops' || ask.kinds?.length === 1, { message: 'a top list is of one kind' })
  .refine((ask) => (ask.figure === 'breakdown') === (ask.dim !== undefined), { message: 'a breakdown names its dimension, and only a breakdown does' })
  .refine((ask) => ask.place === undefined || ask.thing !== undefined, { message: 'a place narrows one thing' });
export type VisitorFiguresAsk = z.infer<typeof visitorFiguresSchema>;

/** The shape each figure is answered in. */
const SHAPES: Readonly<Record<VisitorFiguresAsk['figure'], readonly QueryDescriptor['shape'][]>> = {
  views: ['single-metric', 'metric+delta'],
  series: ['timeseries'],
  tops: ['categorical'],
  breakdown: ['categorical'],
  tiles: ['record'],
};

/** The views a person means by "views": pages and site pages. */
const PAGE_KINDS: readonly ViewKind[] = ['page', 'site-page'];

export type ShapedVisitorFigure =
  | { shape: 'single-metric'; value: number }
  | { shape: 'metric+delta'; value: number; prior?: number; deltaPct?: number; compareWith?: 'year' }
  | { shape: 'timeseries'; points: { t: string; v: number }[]; compare?: { t: string; v: number }[]; compareWith?: 'year' }
  | { shape: 'categorical'; items: { key: string; label: string; value: number }[]; total: number }
  | { shape: 'record'; row: Record<string, number | null>; columns: ColumnMeta[] };

function reject(message: string, details?: unknown): never {
  throw new ValidationFailedError(message, details);
}

const day = (wall: Date): string => wall.toISOString().slice(0, 10);
const dayBefore = (wall: Date): string => day(new Date(wall.getTime() - 86_400_000));
/** A span's days, both included. */
const daysOf = (start: Date, end: Date): { from: string; to: string } => ({ from: day(start), to: dayBefore(end) });

/** Read and check a binding's `visitors`; refused by name when it cannot be read. */
export function visitorFiguresOf(descriptor: QueryDescriptor): VisitorFiguresAsk {
  if ((descriptor.v ?? 1) < 2) reject('A `visitor-figures` binding is saved by a newer version (`v: 2`).', { kind: descriptor.kind });
  if (descriptor.visitors === undefined) reject('A `visitor-figures` binding says which figure in `visitors`.', { kind: descriptor.kind });
  for (const key of ['aggregations', 'groupBy', 'bucket', 'filters', 'window', 'select', 'lookups', 'orderBy'] as const) {
    if (descriptor[key] !== undefined) reject(`A visitor figure is asked in \`visitors\`, not in \`${key}\`.`, { key });
  }
  const parsed = visitorFiguresSchema.safeParse(descriptor.visitors);
  if (!parsed.success) reject(`\`visitors\` is not readable: ${parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ')}`, { visitors: descriptor.visitors });
  const ask = parsed.data;
  if (!SHAPES[ask.figure].includes(descriptor.shape)) reject(`The "${ask.figure}" visitor figure is answered as ${SHAPES[ask.figure].join(' or ')}.`, { shape: descriptor.shape });
  for (const kind of ask.kinds ?? []) {
    if (!(VIEW_KINDS as readonly string[]).includes(kind)) reject(`"${kind}" is not a kind of view this server counts.`, { kind });
  }
  if (ask.dim !== undefined && !(FACET_DIMS as readonly string[]).includes(ask.dim)) reject(`"${ask.dim}" is not a breakdown this server keeps.`, { dim: ask.dim });
  return ask;
}

export interface AnswerVisitorFiguresInput {
  descriptor: QueryDescriptor;
  params: Record<string, unknown>;
  request: FastifyRequest;
  meta: MetaDb;
  tableKindCheck: TableKindCheck;
  /** The venue's zone: the board's connection's, else UTC. */
  timezone: string;
  now: Date;
}

/** One visitor figure, for this reader. */
export async function answerVisitorFigures(input: AnswerVisitorFiguresInput): Promise<ShapedVisitorFigure> {
  const { descriptor, params, request, meta } = input;
  const ask = visitorFiguresOf(descriptor);
  if (!(await request.can(ANALYTICS_VIEW_PERMISSION))) {
    throw new ForbiddenError('You may not see who visited.', 'FORBIDDEN', { permission: ANALYTICS_VIEW_PERMISSION });
  }

  // The period: the page's control, else the binding's own (30 days by default); and what it is held against.
  const periodValue = ask.param !== undefined && params[ask.param] !== undefined && params[ask.param] !== '' ? params[ask.param] : (ask.period ?? '30d');
  const span: WallSpan = periodSpan(periodValue, input.now, input.timezone, true);
  const compareRaw = ask.compareParam !== undefined && params[ask.compareParam] !== undefined && params[ask.compareParam] !== '' ? compareOf(params[ask.compareParam]) : (ask.compare ?? 'none');
  const compare: CompareWith | null = compareRaw === 'none' ? null : compareRaw;
  const current = daysOf(span.startWall, span.endWall);
  const prior = compare === null ? null : (({ priorStart, priorEnd }) => daysOf(priorStart, priorEnd))(priorWalls(span, compare));

  const kinds: readonly ViewKind[] = ask.figure === 'tiles' ? VIEW_KINDS : ((ask.kinds as ViewKind[] | undefined) ?? PAGE_KINDS);
  const days = viewDaysRepo(meta);

  /** Each day's views of the kinds asked, over what this reader may see. */
  async function perDay(range: { from: string; to: string }, of: readonly ViewKind[]): Promise<Map<string, number>> {
    const sums = new Map<string, number>();
    const seen = await visibleCounts(meta, request, input.tableKindCheck, { ...range, installId: ask.installId });
    const allowed = seen.allowed.filter((one) => of.includes(one.kind));
    if (ask.thing !== undefined) {
      const kind = of[0]!;
      const places = allowed.filter((one) => one.installId === ask.installId && one.kind === kind && (ask.place === undefined || one.place === undefined || one.place === ask.place));
      if (places.length === 0) return sums;
      // A thing of a kind of rows: only at a place this reader reads (each allowed place), else nowhere.
      const placeList = places.some((one) => one.place === undefined) ? [ask.place] : places.map((one) => one.place);
      for (const place of placeList) {
        for (const row of await days.read({ installId: ask.installId!, kind, things: [ask.thing], ...range, ...(place === undefined ? {} : { place }) })) sums.set(row.day, (sums.get(row.day) ?? 0) + row.views);
      }
      return sums;
    }
    for (const point of await days.series({ ...range, of: allowed })) {
      if ((of as readonly string[]).includes(point.kind)) sums.set(point.day, (sums.get(point.day) ?? 0) + point.views);
    }
    return sums;
  }
  const total = (sums: Map<string, number>): number => [...sums.values()].reduce((sum, views) => sum + views, 0);
  const said = compare === 'year' ? { compareWith: 'year' as const } : {};

  switch (ask.figure) {
    case 'views': {
      const value = total(await perDay(current, kinds));
      if (descriptor.shape === 'single-metric') return { shape: 'single-metric', value };
      if (prior === null) return { shape: 'metric+delta', value };
      const before = total(await perDay(prior, kinds));
      return before === 0 ? { shape: 'metric+delta', value, prior: before, ...said } : { shape: 'metric+delta', value, prior: before, deltaPct: (value - before) / Math.abs(before), ...said };
    }
    case 'series': {
      const pointsOf = (sums: Map<string, number>, range: { from: string; to: string }) => {
        const points: { t: string; v: number }[] = [];
        // Every day of the span, a day with none at 0: a line has no gaps where nobody came.
        for (let at = Date.parse(`${range.from}T00:00:00Z`), end = Date.parse(`${range.to}T00:00:00Z`); at <= end; at += 86_400_000) {
          const key = new Date(at).toISOString().slice(0, 10);
          points.push({ t: `${key}T00:00:00.000Z`, v: sums.get(key) ?? 0 });
        }
        return points;
      };
      const points = pointsOf(await perDay(current, kinds), current);
      if (prior === null) return { shape: 'timeseries', points };
      return { shape: 'timeseries', points, compare: pointsOf(await perDay(prior, kinds), prior), ...said };
    }
    case 'tops': {
      const kind = kinds[0]!;
      const seen = await visibleCounts(meta, request, input.tableKindCheck, { ...current, installId: ask.installId, kind });
      const byPlace = seen.allowed.some((one) => one.place !== undefined);
      const rows = await days.tops({ ...current, kind, of: seen.allowed, limit: ask.top ?? ANALYTICS_TOP_DEFAULT, byPlace });
      const items = rows.map((row) => ({ key: [row.installId, row.place, row.thing].filter((part) => part !== '').join('/'), label: row.thing, value: row.views }));
      return { shape: 'categorical', items, total: total(await perDay(current, [kind])) };
    }
    case 'breakdown': {
      const dim = ask.dim as FacetDim;
      const seen = await visibleCounts(meta, request, input.tableKindCheck, { ...current, installId: ask.installId });
      const of = seen.whole.filter((one) => kinds.includes(one.kind));
      const facets = viewFacetsRepo(meta);
      const measured = (await facets.totals({ ...current, of })).find((one) => one.dim === dim)?.views ?? 0;
      const rows = await facets.tops({ ...current, dim, of, limit: ask.top ?? ANALYTICS_TOP_DEFAULT, least: FACET_FEW });
      return { shape: 'categorical', items: rows.map((row) => ({ key: row.value, label: row.value, value: row.views })), total: measured };
    }
    case 'tiles': {
      const tilesOf = async (range: { from: string; to: string }) => {
        const sums = await visibleCounts(meta, request, input.tableKindCheck, { ...range, installId: ask.installId });
        const byKind = new Map<string, number>();
        for (const point of await days.series({ ...range, of: sums.allowed })) byKind.set(point.kind, (byKind.get(point.kind) ?? 0) + point.views);
        const of = (list: readonly ViewKind[]) => list.reduce((sum, kind) => sum + (byKind.get(kind) ?? 0), 0);
        // Each day's different visitors, summed: a person back on another day counts again. Over the kinds read
        // whole, as the Visitors screen reads them; null with no day estimated, never a zero that reads as "nobody".
        const estimated = await viewVisitorsRepo(meta).days({ ...range, of: sums.whole });
        const visitors = estimated.length === 0 ? null : Math.round(estimated.reduce((sum, day) => sum + day.about, 0));
        return { views: of(PAGE_KINDS), visitors, formsSent: of(['form-sent']), productViews: of(['row-view']), leftOut: sums.left.length > 0 };
      };
      const now = await tilesOf(current);
      const before = prior === null ? null : await tilesOf(prior);
      const column = (name: string, nullable = false): ColumnMeta => ({ name, logicalType: 'integer', nullable, isPrimaryKey: false });
      const FIGURES = ['views', 'visitors', 'formsSent', 'productViews'] as const;
      return {
        shape: 'record',
        row: {
          views: now.views,
          visitors: now.visitors,
          formsSent: now.formsSent,
          productViews: now.productViews,
          // The same four over the period held against (null with nothing to compare), and whether some product
          // views were left out because this reader reads only some of their rows.
          viewsBefore: before?.views ?? null,
          visitorsBefore: before?.visitors ?? null,
          formsSentBefore: before?.formsSent ?? null,
          productViewsBefore: before?.productViews ?? null,
          leftOut: now.leftOut ? 1 : 0,
        },
        columns: [
          ...FIGURES.map((name) => column(name, name === 'visitors')),
          ...FIGURES.map((name) => column(`${name}Before`, true)),
          column('leftOut'),
        ],
      };
    }
  }
}
