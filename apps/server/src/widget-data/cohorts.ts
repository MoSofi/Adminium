// SPDX-License-Identifier: AGPL-3.0-only
/**
 * COHORTS OVER ROWS (`kind: 'cohort'`, plan 89 D1): who comes back.
 *
 * The rows of the binding's source (customers, say) are grouped by the week
 * or month of a date column of theirs (`first`); in each period after, the
 * cohort's cell is the share of them (or how many) with at least one row in a
 * return table (orders) whose link column points at them and whose date falls
 * in that period. Answered as the `matrix` the cohort chart reads:
 *
 *   rowKeys  the cohorts' first days, oldest first (`YYYY-MM-DD`);
 *   colKeys  `M0…M11` or `W0…W11`, the periods since the cohort's own;
 *   cells    a number, or `null` for a period that has not come yet;
 *   rowSizes how many rows each cohort holds.
 *
 * Two statements, the same on every engine: each cohort's size, and per
 * cohort and period the distinct rows seen back. A period is the bucket the
 * widget compiler cuts (`periodBucketExpr`, on the venue's calendar), and how
 * far apart two periods are is worked out here from the days the engine hands
 * back, so no engine's date arithmetic is asked for (the classic place the
 * three part ways). The window is the last `periods` periods, the current one
 * included; a return row before its cohort's first day is not a return.
 *
 * Who reads it: the route has checked the source's read; the return table is
 * checked here, its columns are refused by name where the reader's roles do
 * not show them, and a reader some rows are held from reads the figure over
 * the rows they reach of BOTH tables (each table's own row test, on its own
 * alias). On a SQLite source the figure is refused above 200,000 rows
 * (`capSqliteFigure`, N5); elsewhere it runs under the figure's time limit.
 */
import type { Dialect } from '@adminium/engine';
import type { QueryDescriptor } from '@adminium/engine/config';
import { sql, type Expression, type Kysely, type SqlBool } from 'kysely';
import { z } from 'zod';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedColumn, ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { RowLimitContext } from '../crud/row-limit.js';
import { rowTestOf } from '../crud/row-limit-context.js';
import { venueClock } from '../crud/venue-time.js';
import { ForbiddenError, ValidationFailedError } from '../errors.js';
import { calendarBoundValue } from './bound-values.js';
import { calendarBounds, periodBucketExpr, periodDayOf } from './compiler.js';
import type { ShapedMatrix } from './shapers.js';
import { capSqliteFigure, withFigureLimit } from './time-limit.js';

export const COHORT_PERIODS_MAX = 12;

const cohortSchema = z.strictObject({
  first: z.string().min(1),
  returns: z.strictObject({ table: z.string().min(1), link: z.string().min(1), date: z.string().min(1) }),
  unit: z.enum(['week', 'month']).default('month'),
  periods: z.number().int().min(2).max(COHORT_PERIODS_MAX).default(COHORT_PERIODS_MAX),
  value: z.enum(['percent', 'count']).default('percent'),
});
export type CohortSpec = z.infer<typeof cohortSchema>;

/** A cohort matrix, with how many rows each cohort holds. */
export interface ShapedCohort extends ShapedMatrix {
  rowSizes: number[];
}

const DATED = new Set(['date', 'timestamp', 'timestamptz']);

function reject(message: string, details?: unknown): never {
  throw new ValidationFailedError(message, details);
}

/** The binding's `cohort`, checked: the parts it may carry and how they go together. */
export function cohortOf(descriptor: QueryDescriptor): CohortSpec {
  if ((descriptor.v ?? 1) < 2) reject('A `cohort` binding is saved by a newer version (`v: 2`).', { kind: descriptor.kind });
  if (descriptor.cohort === undefined) reject('A `cohort` binding says how its cohorts are read in `cohort`.', { kind: descriptor.kind });
  if (descriptor.shape !== 'matrix') reject('Cohorts are answered as a "matrix".', { shape: descriptor.shape });
  for (const key of ['select', 'lookups', 'aggregations', 'groupBy', 'groupLabel', 'bucket', 'filters', 'window', 'orderBy', 'cursor', 'capacity', 'counts', 'team', 'visitors', 'leave', 'occupancy', 'funnel'] as const) {
    if (descriptor[key] !== undefined) reject(`\`${key}\` has no meaning on a \`cohort\` binding.`, { [key]: descriptor[key] });
  }
  const parsed = cohortSchema.safeParse(descriptor.cohort);
  if (!parsed.success) reject(`\`cohort\` is not readable: ${parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ')}`, { cohort: descriptor.cohort });
  return parsed.data;
}

function dated(view: SnapshotView, table: ResolvedTable, name: string): ResolvedColumn {
  const column = view.readableColumn(table, name, false);
  if (!DATED.has(column.logicalType)) reject(`"${name}" is not a date column of ${table.id}.`, { column: name });
  return column;
}

/** The periods' first days on the venue's calendar, oldest first: the current period and the `count − 1` before it. */
export function periodDays(unit: 'week' | 'month', count: number, now: Date, timezone: string): string[] {
  const today = new Date(`${venueClock(now, timezone).day}T00:00:00Z`);
  const current = unit === 'month' ? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)) : new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * 86_400_000);
  return Array.from({ length: count }, (_, index) => {
    const back = count - 1 - index;
    const day = unit === 'month' ? new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - back, 1)) : new Date(current.getTime() - back * 7 * 86_400_000);
    return day.toISOString().slice(0, 10);
  });
}

/** How many periods `day` comes after `from`, both first days of a period. */
export function periodsBetween(unit: 'week' | 'month', from: string, day: string): number {
  if (unit === 'month') return (Number(day.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + (Number(day.slice(5, 7)) - Number(from.slice(5, 7)));
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / (7 * 86_400_000));
}

export async function answerCohort(input: {
  descriptor: QueryDescriptor;
  connectionId: string;
  view: SnapshotView;
  /** `descriptor.source`, resolved and read-checked by the route. */
  table: ResolvedTable;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  timezone: string | undefined;
  now: Date;
  reach: RowLimitContext | null;
  canReadTable: (tableId: string) => Promise<boolean>;
  limitMs: number;
}): Promise<{ shaped: ShapedCohort; /** The tables it was read from: a write to either is a new answer. */ tables: string[] }> {
  const { descriptor, view, table, db, dialect, reach } = input;
  const spec = cohortOf(descriptor);

  const returns = view.table(spec.returns.table);
  if (!(await input.canReadTable(returns.id))) {
    throw new ForbiddenError('You do not have access to this table.', 'TABLE_FORBIDDEN', { permission: `table:${input.connectionId}:${returns.id}:read` });
  }
  const first = dated(view, table, spec.first);
  const back = dated(view, returns, spec.returns.date);
  const link = view.readableColumn(returns, spec.returns.link, false);
  // The link is a declared relation from the return table to the source, one column to one.
  const relation = view.model.relations.find(
    (one) => one.through === null && one.from.tableId === returns.id && one.to.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === link.name,
  );
  if (relation === undefined) reject(`"${spec.returns.link}" of ${returns.id} does not link to ${table.id}.`, { link: spec.returns.link });
  const key = relation.to.columns[0]!;

  const zone = input.timezone ?? 'UTC';
  const days = periodDays(spec.unit, spec.periods, input.now, zone);
  const bounds = calendarBounds(spec.periods, spec.unit, 0, input.now, zone);
  const range = { from: new Date(bounds.start.getTime() - 86_400_000), to: new Date(bounds.end.getTime() + 86_400_000) };

  const dynamic = db.dynamic;
  const cohortOfRow = periodBucketExpr(dialect, dynamic.ref(`s.${first.name}`), first, spec.unit, input.timezone, range);
  const periodOfReturn = periodBucketExpr(dialect, dynamic.ref(`r.${back.name}`), back, spec.unit, input.timezone, range);
  const sourceTest = rowTestOf(reach, table.id, 'read');
  const returnTest = rowTestOf(reach, returns.id, 'read');
  const within = (alias: string, column: ResolvedColumn): Expression<SqlBool> =>
    sql<SqlBool>`${dynamic.ref(`${alias}.${column.name}`)} >= ${calendarBoundValue(column, bounds.start, dialect, zone)} and ${dynamic.ref(`${alias}.${column.name}`)} < ${calendarBoundValue(column, bounds.end, dialect, zone)}`;

  let sizes = db.selectFrom(`${table.id} as s`).select([cohortOfRow.as('c'), sql<number>`count(*)`.as('n')]).where(within('s', first));
  if (sourceTest !== null) sizes = sizes.where(sourceTest(db, 's'));
  let seen = db
    .selectFrom(`${table.id} as s`)
    .innerJoin(`${returns.id} as r`, (join) => join.onRef(dynamic.ref(`r.${link.name}`), '=', dynamic.ref(`s.${key}`)))
    .select([cohortOfRow.as('c'), periodOfReturn.as('p'), sql<number>`count(distinct ${dynamic.ref(`s.${key}`)})`.as('n')])
    .where(within('s', first))
    .where(within('r', back));
  if (sourceTest !== null) seen = seen.where(sourceTest(db, 's'));
  if (returnTest !== null) seen = seen.where(returnTest(db, 'r'));

  await capSqliteFigure(db, [table.id, returns.id]);
  const read = await withFigureLimit(db, input.limitMs, async (run) => ({
    sizes: (await run(sizes.groupBy(sql`1`))) as Record<string, unknown>[],
    seen: (await run(seen.groupBy([sql`1`, sql`2`]))) as Record<string, unknown>[],
  }));

  const sizeOf = new Map<string, number>();
  for (const row of read.sizes) {
    const day = periodDayOf(row.c);
    if (day !== null) sizeOf.set(day, (sizeOf.get(day) ?? 0) + Number(row.n));
  }
  const seenOf = new Map<string, number>();
  for (const row of read.seen) {
    const cohort = periodDayOf(row.c);
    const period = periodDayOf(row.p);
    if (cohort === null || period === null) continue;
    const gap = periodsBetween(spec.unit, cohort, period);
    if (gap < 0) continue;
    const at = `${cohort}|${String(gap)}`;
    seenOf.set(at, (seenOf.get(at) ?? 0) + Number(row.n));
  }
  const rowSizes = days.map((day) => sizeOf.get(day) ?? 0);
  const cells = days.map((day, index) =>
    Array.from({ length: spec.periods }, (_, gap): number | null => {
      // A period that has not come yet for this cohort, or a cohort of nobody: nothing to say.
      if (gap > spec.periods - 1 - index || rowSizes[index] === 0) return null;
      const count = seenOf.get(`${day}|${String(gap)}`) ?? 0;
      return spec.value === 'count' ? count : Math.round((count / rowSizes[index]!) * 1000) / 10;
    }),
  );
  const letter = spec.unit === 'month' ? 'M' : 'W';
  return {
    shaped: { shape: 'matrix', rowKeys: days, colKeys: Array.from({ length: spec.periods }, (_, gap) => `${letter}${String(gap)}`), cells, rowSizes },
    tables: [returns.id],
  };
}
