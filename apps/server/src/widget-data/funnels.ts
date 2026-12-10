// SPDX-License-Identifier: AGPL-3.0-only
/**
 * FUNNELS OVER ROWS (`kind: 'funnel'`, plan 89 D2): how far rows get.
 *
 * Two ways a binding names its steps, both over the rows of its source:
 *
 * - **stages** — a choice column's values, in order (the column's own order
 *   when `steps` is left out: its allowed values, or its enum's). A row
 *   reached a step when its value is that step or a later one, so a deal at
 *   "won" counts at "qualified" too; a value outside the steps ("lost") is
 *   counted at no step.
 * - **dates** — 2–6 date columns, in order (signed up, activated, paid). A
 *   row reached a step when that column and every one before it are filled.
 *
 * Answered as the `categorical` the funnel chart reads: one item a step, its
 * value the rows that reached it; `total` the first step's. One statement,
 * the same on every engine (a sum of cases), over the rows this reader
 * reaches (the source's own row test), optionally of a period of the page's
 * grammar on a date column (`on`: in dates mode the first step's when left
 * out). On a SQLite source refused above 200,000 rows (N5); elsewhere under
 * the figure's time limit.
 */
import type { Dialect } from '@adminium/engine';
import type { QueryDescriptor } from '@adminium/engine/config';
import { sql, type Expression, type Kysely, type SqlBool } from 'kysely';
import { z } from 'zod';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedColumn, ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { RowLimitContext } from '../crud/row-limit.js';
import { rowTestOf } from '../crud/row-limit-context.js';
import { ValidationFailedError } from '../errors.js';
import { calendarBoundValue } from './bound-values.js';
import { choiceWordsOf } from './choice-words.js';
import { periodSpan, wallBounds } from './compiler.js';
import { capSqliteFigure, withFigureLimit } from './time-limit.js';

export const FUNNEL_STAGES_MAX = 12;
export const FUNNEL_DATES_MAX = 6;

const funnelSchema = z
  .strictObject({
    stages: z.strictObject({ column: z.string().min(1), steps: z.array(z.string().min(1)).min(2).max(FUNNEL_STAGES_MAX).optional() }).optional(),
    dates: z.array(z.string().min(1)).min(2).max(FUNNEL_DATES_MAX).optional(),
    /** The date column a period is read on; in dates mode the first step's when left out. */
    on: z.string().min(1).optional(),
    period: z.string().min(1).optional(),
    param: z.string().min(1).optional(),
  })
  .refine((funnel) => (funnel.stages === undefined) !== (funnel.dates === undefined), { message: 'names its steps by `stages` or by `dates`, one of them' })
  .refine((funnel) => funnel.period === undefined || funnel.param === undefined, { message: 'takes its period from `period` or from the page’s `param`, not both' })
  .refine((funnel) => funnel.dates === undefined || new Set(funnel.dates).size === funnel.dates.length, { message: 'names each date column once' })
  .refine((funnel) => funnel.stages?.steps === undefined || new Set(funnel.stages.steps).size === funnel.stages.steps.length, { message: 'names each step once' });
export type FunnelSpec = z.infer<typeof funnelSchema>;

export interface ShapedFunnel {
  shape: 'categorical';
  items: { key: string; label: string; value: number }[];
  total: number;
}

const DATED = new Set(['date', 'timestamp', 'timestamptz']);

function reject(message: string, details?: unknown): never {
  throw new ValidationFailedError(message, details);
}

/** The binding's `funnel`, checked: the parts it may carry and how they go together. */
export function funnelOf(descriptor: QueryDescriptor): FunnelSpec {
  if ((descriptor.v ?? 1) < 2) reject('A `funnel` binding is saved by a newer version (`v: 2`).', { kind: descriptor.kind });
  if (descriptor.funnel === undefined) reject('A `funnel` binding says what its steps are in `funnel`.', { kind: descriptor.kind });
  if (descriptor.shape !== 'categorical') reject('A funnel is answered as "categorical".', { shape: descriptor.shape });
  for (const key of ['select', 'lookups', 'aggregations', 'groupBy', 'groupLabel', 'bucket', 'filters', 'window', 'orderBy', 'cursor', 'capacity', 'counts', 'team', 'visitors', 'leave', 'occupancy', 'cohort'] as const) {
    if (descriptor[key] !== undefined) reject(`\`${key}\` has no meaning on a \`funnel\` binding.`, { [key]: descriptor[key] });
  }
  const parsed = funnelSchema.safeParse(descriptor.funnel);
  if (!parsed.success) reject(`\`funnel\` is not readable: ${parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`.trim()).join('; ')}`, { funnel: descriptor.funnel });
  return parsed.data;
}

function dated(view: SnapshotView, table: ResolvedTable, name: string): ResolvedColumn {
  const column = view.readableColumn(table, name, false);
  if (!DATED.has(column.logicalType)) reject(`"${name}" is not a date column of ${table.id}.`, { column: name });
  return column;
}

/** A choice column's values in its own order: its allowed values, else its enum's; null where it names none. */
function choicesOf(view: SnapshotView, table: ResolvedTable, column: ResolvedColumn): string[] | null {
  const own = table.table.columns.find((candidate) => candidate.name === column.name) as { options?: { values?: { value: string }[] }; enumRef?: string | null } | undefined;
  const inline = own?.options?.values?.map((item) => item.value);
  if (inline !== undefined && inline.length > 0) return inline;
  if (own?.enumRef !== null && own?.enumRef !== undefined) return view.model.enums.find((one) => one.id === own.enumRef)?.values ?? null;
  return null;
}

export async function answerFunnel(input: {
  descriptor: QueryDescriptor;
  params: Record<string, unknown>;
  view: SnapshotView;
  /** `descriptor.source`, resolved and read-checked by the route. */
  table: ResolvedTable;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  timezone: string | undefined;
  now: Date;
  reach: RowLimitContext | null;
  limitMs: number;
}): Promise<ShapedFunnel> {
  const { descriptor, view, table, db, dialect } = input;
  const spec = funnelOf(descriptor);
  const dynamic = db.dynamic;

  /** Each step: its key, its words, and the test a row passes to have reached it. */
  let steps: { key: string; label: string; reached: Expression<SqlBool> }[];
  if (spec.stages !== undefined) {
    const column = view.readableColumn(table, spec.stages.column, false);
    const own = choicesOf(view, table, column);
    const values = spec.stages.steps ?? own;
    if (values === null) reject(`"${spec.stages.column}" names no choices of its own: list the steps in \`stages.steps\`.`, { column: spec.stages.column });
    if (values.length < 2 || values.length > FUNNEL_STAGES_MAX) reject(`A funnel has 2 to ${String(FUNNEL_STAGES_MAX)} steps; "${spec.stages.column}" has ${String(values.length)}.`, { column: spec.stages.column });
    if (own !== null) {
      const unknown = values.filter((value) => !own.includes(value));
      if (unknown.length > 0) reject(`"${spec.stages.column}" has no choice ${unknown.map((value) => JSON.stringify(value)).join(', ')}.`, { steps: unknown });
    }
    const words = choiceWordsOf(table.table.columns.find((candidate) => candidate.name === column.name)).labels ?? {};
    const ref = dynamic.ref(column.name);
    steps = values.map((value, index) => ({
      key: value,
      label: words[value] ?? value,
      reached: sql<SqlBool>`${ref} in (${sql.join(values.slice(index).map((later) => sql`${later}`))})`,
    }));
  } else {
    const columns = spec.dates!.map((name) => dated(view, table, name));
    steps = columns.map((column, index) => ({
      key: column.name,
      label: table.table.columns.find((candidate) => candidate.name === column.name)?.label ?? column.name,
      reached: sql<SqlBool>`${sql.join(
        columns.slice(0, index + 1).map((earlier) => sql`${dynamic.ref(earlier.name)} is not null`),
        sql` and `,
      )}`,
    }));
  }

  // A period of the page's grammar, on the venue's calendar, read on a date column.
  const asked = spec.param === undefined ? spec.period : input.params[spec.param];
  const onName = spec.on ?? spec.dates?.[0];
  if (asked !== undefined && onName === undefined) reject('A funnel over a period says which date column it is read on in `on`.', { funnel: descriptor.funnel });
  const zone = input.timezone ?? 'UTC';
  const on = onName === undefined ? null : dated(view, table, onName);
  const bounds = asked === undefined || on === null ? null : wallBounds(periodSpan(asked, input.now, zone, true), 'prior', zone);

  let query = db.selectFrom(table.id).select(steps.map((step, index) => sql<number>`sum(case when ${step.reached} then 1 else 0 end)`.as(`s${String(index)}`)));
  if (bounds !== null && on !== null) {
    query = query.where(dynamic.ref(on.name), '>=', calendarBoundValue(on, bounds.start, dialect, zone) as never).where(dynamic.ref(on.name), '<', calendarBoundValue(on, bounds.end, dialect, zone) as never);
  }
  const test = rowTestOf(input.reach, table.id, 'read');
  if (test !== null) query = query.where(test(db, table.name));

  await capSqliteFigure(db, [table.id]);
  const [row] = (await withFigureLimit(db, input.limitMs, (run) => run(query))) as Record<string, unknown>[];
  const items = steps.map((step, index) => ({ key: step.key, label: step.label, value: Number(row?.[`s${String(index)}`] ?? 0) }));
  return { shape: 'categorical', items, total: items[0]?.value ?? 0 };
}
