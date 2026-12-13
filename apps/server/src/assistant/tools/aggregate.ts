// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The aggregate tool: a total, a breakdown or a series, computed by the source
 * database.
 *
 * It runs the SAME compiler the dashboard's widgets run, over the same
 * descriptor shape, so a number the assistant puts in a report block is a
 * number a widget would show for the same question — and the report's *Run
 * full preview* can re-execute the stored descriptor later and get today's
 * answer.
 *
 * Reusing that compiler also inherits the two refusals that matter: the table
 * is checked against the acting person's grants before anything is opened, and
 * the compiler itself refuses a descriptor that names a masked column rather
 * than aggregating personal data behind a total.
 */

import { connectionTenantConfig, settingsRepo } from '@adminium/meta';
import { queryDescriptorSchema } from '@adminium/engine/config';

import { AppError } from '../../errors.js';
import type { Row } from '../../crud/mask.js';
import { compileWidgetQuery, resolveSource } from '../../widget-data/compiler.js';
import { refusePersonSplit } from '../../desk/workload.js';
import { rowTestOf } from '../../crud/row-limit-context.js';
import { rowsForAsker } from './row-reach.js';
import { shapeRows, toNumber } from '../../widget-data/shapers.js';
import { figureLimitOf, readFigure } from '../../widget-data/time-limit.js';
import type { AssistantTool, AssistantToolOutcome } from '../types.js';
import { ROW_LIMIT_MAX } from './rows.js';
import { dataPageOf, SCOPE_ARG, scopeArg, scopeFilter } from '../data-page.js';
import { tableLabel, viewOrError } from './schema.js';

/**
 * Worked descriptors, shown to the model beside the field list.
 *
 * The descriptor is the widgets' own, and nothing about it can be guessed:
 * `source` is an object and not the table's id, the function is `fn`, an alias
 * is an identifier and not a label. A model told only "a query descriptor"
 * found those one refusal at a time and spent a whole turn's rounds doing it.
 * The tests RUN these, so they cannot drift from what the compiler accepts.
 */
export const AGGREGATE_EXAMPLES: readonly Record<string, unknown>[] = [
  {
    shape: 'single-metric',
    source: { schema: 'main', name: 'orders' },
    aggregations: [{ fn: 'sum', column: 'amount', alias: 'total_amount' }],
  },
  {
    shape: 'categorical',
    source: { schema: 'main', name: 'orders' },
    groupBy: ['status'],
    aggregations: [{ fn: 'count', alias: 'order_count' }],
    orderBy: [{ column: 'order_count', dir: 'desc' }],
    limit: 10,
  },
];

const DESCRIPTOR_FIELDS = [
  'A query descriptor. Its fields:',
  '- `shape`: "single-metric" for one total, "categorical" for a breakdown by `groupBy`, "timeseries" for a series over `bucket`.',
  '- `source`: an OBJECT `{ "schema": …, "name": … }` — a table id `main.orders` from describe_schema is `{ "schema": "main", "name": "orders" }`. Never a string.',
  '- `aggregations`: up to 8 of `{ "fn", "column", "alias" }`. `fn` is one of count, sum, avg, min, max, median, count_distinct (min, max and median of a date column answer a date); `column` is omitted for a plain count; `alias` is required and is an identifier like `order_count` (letters, digits, underscores — no spaces).',
  '- `groupBy`: up to 2 column names. `bucket`: `{ "column", "unit" }` with unit hour, day, week, month, quarter or year.',
  '- `filters`: an ARRAY of `{ "column", "op", "value" }` (all of them must hold), with op eq, neq, gt, gte, lt, lte, in, like, is_null, not_null or between. One condition is still an array: `[{ … }]`.',
  '- `orderBy`: `{ "column", "dir" }` with dir asc or desc; `column` may be an alias. `limit`: how many groups.',
  'Examples:',
  ...AGGREGATE_EXAMPLES.map((example) => JSON.stringify(example)),
].join('\n');

export const aggregateTool: AssistantTool = {
  name: 'aggregate',
  description: `One computed answer from a table — a total, a breakdown by a column, or a series over time — using the same query descriptor the dashboard widgets use. At most ${String(ROW_LIMIT_MAX)} groups.`,
  args: {
    type: 'object',
    properties: {
      connectionId: { type: 'string' },
      descriptor: {
        type: 'object',
        description: DESCRIPTOR_FIELDS,
      },
      scope: SCOPE_ARG,
    },
    required: ['connectionId', 'descriptor'],
    additionalProperties: false,
  },
  async run(args, deps): Promise<AssistantToolOutcome> {
    const connectionId = typeof args.connectionId === 'string' ? args.connectionId : '';
    const raw = args.descriptor;
    if (connectionId === '' || typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return { error: { code: 'BAD_ARGS', message: 'aggregate needs a `connectionId` and a `descriptor` object.' } };
    }

    const found = await viewOrError(deps, connectionId);
    if ('error' in found) return { error: found.error };
    const view = found.view;

    // Parsed, never cast: a descriptor the model half-remembered is the
    // ordinary case, and the schema's own complaint is what tells it which
    // field it got wrong. The connection id is the TOOL's argument, written
    // over whatever the descriptor carried, so the two cannot disagree about
    // which database is being read.
    const parsed = queryDescriptorSchema.safeParse({ ...(raw as Record<string, unknown>), connectionId });
    if (!parsed.success) {
      return {
        error: {
          code: 'BAD_DESCRIPTOR',
          message: parsed.error.issues
            .slice(0, 6)
            .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
            .join('; '),
        },
      };
    }
    // The row cap applies to a grouped answer as much as to a list of rows.
    const descriptor = { ...parsed.data, limit: Math.min(parsed.data.limit ?? ROW_LIMIT_MAX, ROW_LIMIT_MAX) };

    let tableId: string;
    try {
      tableId = resolveSource(view, descriptor).id;
    } catch (error) {
      return { error: refusal(error, 'That descriptor does not name a table on this connection.') };
    }
    const canRead = await deps.canReadTable(connectionId);
    if (!(await canRead(tableId))) {
      return {
        error: {
          code: 'TABLE_FORBIDDEN',
          message: `You do not have read access to ${tableId}, so neither do I.`,
        },
      };
    }

    // "These rows", when the call asks for them: the page's own selection, open record or
    // filters, put in front of the descriptor's own conditions. The server applies it.
    const wanted = scopeArg(args.scope);
    if (wanted === 'invalid') return { error: { code: 'BAD_ARGS', message: '`scope` is one of "selection", "record" or "page".' } };
    let scoped = descriptor;
    if (wanted !== null) {
      const scope = scopeFilter(await dataPageOf(deps), wanted, connectionId, view.table(tableId));
      if (!scope.ok) return { error: { code: scope.code, message: scope.message } };
      if (scope.q !== undefined) {
        // A total over "what the grid shows" cannot honour a text search: answering over every
        // row would be answering another question, so it is said instead.
        return {
          error: {
            code: 'SCOPE_HAS_SEARCH',
            message: 'The page is showing a text search, which a total cannot apply. Read the rows with read_rows and scope "page" instead, or say that the figure would be over every row.',
          },
        };
      }
      if (scope.mandatory !== undefined) {
        const widened = queryDescriptorSchema.safeParse({ ...descriptor, filters: [scope.mandatory, ...(descriptor.filters ?? [])] });
        if (!widened.success) {
          return { error: { code: 'SCOPE_NOT_APPLICABLE', message: 'The page\'s filter cannot be applied to a total. Read the rows with read_rows and scope "page" instead.' } };
        }
        scoped = { ...widened.data, limit: descriptor.limit };
      }
    }

    const { db, dialect } = await deps.manager.data(connectionId);
    try {
      // A total over the rows the person reaches, as a card on their screen would be.
      const reach = await rowsForAsker(deps, connectionId, view.model);
      // Milo splits by a person only where the desk allows it, as a card would.
      await refusePersonSplit(db, view, view.table(tableId), scoped);
      const compiled = compileWidgetQuery({
        db,
        view,
        descriptor: scoped,
        personSplit: 'checked',
        ...(reach === null ? {} : { rowTestFor: (id: string) => rowTestOf(reach, id, 'read') }),
        // Always masked, like every other read that leaves the instance. The
        // compiler answers COLUMN_FORBIDDEN for a descriptor that aggregates a
        // masked column, which is the refusal this argument buys.
        canReadPii: false,
        dialect,
        timezone: (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? undefined,
      });
      // Under the same time limit as a card (`widget-data/time-limit.ts`).
      const read = await readFigure(db, await figureLimitOf(settingsRepo(deps.meta)), compiled);
      const rows = read.rows as Row[];
      const priorRows = read.priorRows as Row[] | undefined;
      const total = compiled.count === null ? undefined : toNumber(read.total);
      const shaped = shapeRows({ compiled, rows, priorRows, total, canReadPii: false, connectionId });
      return {
        result: { table: tableId, shape: compiled.shape, data: shaped, ...(wanted === null ? {} : { scope: wanted }) },
        tables: [tableLabel(found.name, tableId)],
        read: { table: tableLabel(found.name, tableId), tool: 'aggregate', ...(wanted === null ? {} : { scope: wanted }) },
      };
    } catch (error) {
      return { error: refusal(error, 'The database refused that query.') };
    }
  },
};

/** Ours is quotable; anything else could carry SQL the model never saw. */
function refusal(error: unknown, fallback: string): { code: string; message: string } {
  if (error instanceof AppError) return { code: error.code, message: error.message };
  return { code: 'QUERY_FAILED', message: fallback };
}
