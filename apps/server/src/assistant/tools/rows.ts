// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The row tools: actual customer data, read through the same pipeline the data
 * grid uses.
 *
 * Three things are true of every read here and are not configurable.
 *
 * THE TABLE IS CHECKED FIRST. `table:<connection>:<table>:read`, for the
 * person the turn runs as, before the connection is opened at all — a
 * forbidden table is answered from the permission set and the source database
 * is never dialled.
 *
 * VALUES LEAVE MASKED, WHOEVER IS ASKING. The grid shows an email address to
 * someone allowed to see it; sending it to a third-party model is a different
 * act, and it gets the stricter answer — `canReadPii: false` on every call,
 * with no way to pass anything else. What the draft then carries is a masked
 * address the person completes in the editor, where the real value never left
 * the building. A code Adminium makes (a shared link's) is masked the same
 * way, for everyone (`viewOrError`): it opens a page to whoever holds it.
 *
 * THE COUNT IS BOUNDED. At most {@link ROW_LIMIT_MAX} rows per call, and the
 * cap is applied to what the model asked for rather than refusing the call —
 * an over-large ask is a misunderstanding, not a failure.
 *
 * These tools exist only while the workspace's row-data setting is on. With it
 * off they are not in the catalogue and the prompt says why, so the model does
 * not spend a round-trip discovering their absence.
 */

import { ASSISTANT_MAX_ROWS_PER_CALL } from '@adminium/llm';

import { AppError } from '../../errors.js';
import { measureSchema, type Measure } from '@adminium/engine/config';

import { runList } from '../../crud/list.js';
import { limitProjections, rowTestOf } from '../../crud/row-limit-context.js';
import { rowsForAsker } from './row-reach.js';
import { resolveMeasures } from '../../crud/measures.js';
import type { SnapshotView } from '../../crud/identifiers.js';
import { UNMASK_PERMISSION, type Row } from '../../crud/mask.js';
import type { AssistantTool, AssistantToolDeps, AssistantToolOutcome } from '../types.js';
import { dataPageOf, SCOPE_ARG, scopeArg, scopeFilter } from '../data-page.js';
import { tableLabel, viewOrError } from './schema.js';

/** Rows one call may return. The contract's cap, not a second opinion about it. */
export const ROW_LIMIT_MAX = ASSISTANT_MAX_ROWS_PER_CALL;

/** Longest string cell that travels whole; the rest is cut with an ellipsis. */
export const CELL_MAX = 500;

function truncateCells(rows: Row[]): Row[] {
  return rows.map((row) => {
    const out: Row = {};
    for (const [key, value] of Object.entries(row)) {
      out[key] = typeof value === 'string' && value.length > CELL_MAX ? `${value.slice(0, CELL_MAX)}…` : value;
    }
    return out;
  });
}

/** What a resolved read needs: the view it resolved against and the table's id. */
interface ReadableTarget {
  view: SnapshotView;
  tableId: string;
  /** The table as the turn's steps and sources name it. */
  label: string;
}

/**
 * Resolve a connection and table for a row read, refusing BEFORE the source
 * database is opened. Shared by `read_rows` and `sample_record`.
 */
async function resolveReadable(
  deps: AssistantToolDeps,
  connectionId: string,
  tableName: string,
): Promise<{ target: ReadableTarget } | { error: { code: string; message: string } }> {
  const found = await viewOrError(deps, connectionId);
  if ('error' in found) return { error: found.error };
  let tableId: string;
  try {
    tableId = found.view.table(tableName).id;
  } catch {
    return {
      error: {
        code: 'UNKNOWN_TABLE',
        message: `${JSON.stringify(tableName)} is not a table on this connection. Use describe_schema first.`,
      },
    };
  }
  const canRead = await deps.canReadTable(connectionId);
  if (!(await canRead(tableId))) {
    return {
      error: {
        code: 'TABLE_FORBIDDEN',
        message: `You do not have read access to ${tableId}, so neither do I. Use describe_schema to see what is readable.`,
      },
    };
  }
  return { target: { view: found.view, tableId, label: tableLabel(found.name, tableId) } };
}

/**
 * Worked filters, shown to the model beside the grammar.
 *
 * "The same one the data API takes" described nothing to a model that has
 * never seen the data API: it wrote SQL, then a shape of its own, and then
 * gave up filtering and read the table whole. The tests RUN these, so they
 * cannot drift from what the parser accepts.
 */
export const WHERE_EXAMPLES: readonly Record<string, unknown>[] = [
  { column: 'status', op: 'eq', value: 'open' },
  { column: 'customer_id', op: 'in', value: ['c1', 'c2'] },
  { and: [{ column: 'amount', op: 'gte', value: 100 }, { column: 'status', op: 'neq', value: 'cancelled' }] },
];

const WHERE_GRAMMAR = [
  'A filter, as an OBJECT — never SQL. One condition is `{ "column", "op", "value" }`; several are grouped as `{ "and": [ … ] }` or `{ "or": [ … ] }`.',
  '`op` is one of eq, neq, gt, gte, lt, lte, in, like, ilike, is_null, not_null, between. `in` takes an array, `between` a `[low, high]` pair, `like` a pattern with `%`; is_null and not_null take no `value`.',
  'Examples:',
  ...WHERE_EXAMPLES.map((example) => JSON.stringify(example)),
].join('\n');

/** Measures one call may ask for: each is a subquery a listed row. */
export const MEASURES_PER_CALL = 3;

const MEASURES_ARG = {
  type: 'array',
  maxItems: MEASURES_PER_CALL,
  description: [
    'Figures over the rows of ANOTHER table that point at each listed row, computed by the database over all of them. Each is `{ "id", "table", "fkColumn", "fn", "of"? }`:',
    '- `id`: a name for the figure (letters, digits, underscores); it becomes a key of each row, and `sort` may name it (`order_count.desc`).',
    '- `table`: the related table, e.g. "main.orders"; `fkColumn`: its column that points at the table you are listing, e.g. "customer_id".',
    '- `fn`: count, sum, avg, min or max. For anything but count, `of` says what is folded: `{ "terms": [{ "sign": "plus", "factors": ["quantity", "unit_price"] }] }` is the sum of quantity × unit_price.',
    'Example, customers by number of orders: `"measures": [{ "id": "order_count", "table": "main.orders", "fkColumn": "customer_id", "fn": "count" }], "sort": "order_count.desc"`.',
    'One hop only: the related table must point at the listed table directly.',
  ].join('\n'),
} as const;

/** `measures`, read from a tool's arguments and checked by the engine's own schema. */
function measureSpecs(value: unknown, table: { columns: ReadonlyMap<string, unknown> }): { measures: Measure[] } | { error: { code: string; message: string } } {
  if (value === undefined || value === null) return { measures: [] };
  if (!Array.isArray(value) || value.length > MEASURES_PER_CALL) {
    return { error: { code: 'BAD_ARGS', message: `\`measures\` is a list of at most ${String(MEASURES_PER_CALL)}.` } };
  }
  const measures: Measure[] = [];
  for (const entry of value) {
    const parsed = measureSchema.safeParse(entry);
    if (!parsed.success) {
      return { error: { code: 'BAD_MEASURE', message: parsed.error.issues.slice(0, 4).map((issue) => `${issue.path.join('.') || '(measure)'}: ${issue.message}`).join('; ') } };
    }
    // A figure named like a column would stand in for the column in every row.
    if (table.columns.has(parsed.data.id) || measures.some((measure) => measure.id === parsed.data.id)) {
      return { error: { code: 'BAD_MEASURE', message: `"${parsed.data.id}" is already a column or a figure of this list. Give the figure another id.` } };
    }
    measures.push(parsed.data);
  }
  return { measures };
}

/** The `where` argument, shared by the two row tools. */
const WHERE_ARG = { type: 'object', description: WHERE_GRAMMAR } as const;

/**
 * `where` as the list pipeline takes it: JSON text. The model is asked for an
 * object, since a JSON document quoted inside a JSON reply is one escaping
 * slip from unparseable; text is still taken, for a model that sends it.
 */
function whereParam(value: unknown): { where: string } | Record<string, never> {
  if (typeof value === 'string') return value === '' ? {} : { where: value };
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) return { where: JSON.stringify(value) };
  return {};
}

export const readRowsTool: AssistantTool = {
  name: 'read_rows',
  description: `Rows from one table (at most ${String(ROW_LIMIT_MAX)} per call), with the total. Columns holding personal data come back empty — they are masked before they leave the instance.`,
  args: {
    type: 'object',
    properties: {
      connectionId: { type: 'string' },
      table: { type: 'string' },
      where: WHERE_ARG,
      sort: { type: 'string', description: '`column.asc` or `column.desc`; several are comma-separated, e.g. `created_at.desc,id.asc`.' },
      columns: { type: 'array', items: { type: 'string' } },
      limit: { type: 'integer', minimum: 1, maximum: ROW_LIMIT_MAX },
      offset: { type: 'integer', minimum: 0, description: 'Rows to skip: read the next part of a list with the same call and a larger offset.' },
      scope: SCOPE_ARG,
      measures: MEASURES_ARG,
    },
    required: ['connectionId', 'table'],
    additionalProperties: false,
  },
  async run(args, deps): Promise<AssistantToolOutcome> {
    const connectionId = typeof args.connectionId === 'string' ? args.connectionId : '';
    const tableName = typeof args.table === 'string' ? args.table : '';
    if (connectionId === '' || tableName === '') {
      return { error: { code: 'BAD_ARGS', message: 'read_rows needs a `connectionId` and a `table`.' } };
    }
    const gate = await resolveReadable(deps, connectionId, tableName);
    if ('error' in gate) return { error: gate.error };
    const { view, tableId, label } = gate.target;

    const asked = typeof args.limit === 'number' && Number.isFinite(args.limit) ? Math.floor(args.limit) : ROW_LIMIT_MAX;
    const limit = Math.min(Math.max(asked, 1), ROW_LIMIT_MAX);
    const columns = Array.isArray(args.columns)
      ? args.columns.filter((name): name is string => typeof name === 'string')
      : [];

    const table = view.table(tableId);
    const offset = typeof args.offset === 'number' && Number.isFinite(args.offset) ? Math.max(Math.floor(args.offset), 0) : 0;

    // "These rows", when the call asks for them: the page's own selection, open record or
    // filters, as a predicate ANDed before anything written here. The server applies it.
    const wanted = scopeArg(args.scope);
    if (wanted === 'invalid') return { error: { code: 'BAD_ARGS', message: '`scope` is one of "selection", "record" or "page".' } };
    const scope = wanted === null ? null : scopeFilter(await dataPageOf(deps), wanted, connectionId, table);
    if (scope !== null && !scope.ok) return { error: { code: scope.code, message: scope.message } };
    const ownSort = typeof args.sort === 'string' && args.sort !== '' ? args.sort : undefined;
    const sort = ownSort ?? scope?.order;

    const { db, dialect } = await deps.manager.data(connectionId);
    try {
      // A figure over the rows that POINT AT each listed row ("orders per customer"), computed by
      // the database over every one of them, and something the list can be ordered by. Resolved
      // as the person: one over a table they may not read comes back empty and marked.
      const specs = measureSpecs(args.measures, table);
      if ('error' in specs) return { error: specs.error };
      const measures =
        specs.measures.length === 0
          ? []
          : await resolveMeasures({ view, table, specs: specs.measures, canReadPii: false, canReadTable: await deps.canReadTable(connectionId) });
      // The rows the person reaches: of the table listed, and of each table a figure is taken over.
      const rows = await rowsForAsker(deps, connectionId, view.model);
      limitProjections(rows, [], measures);
      const rowTest = rowTestOf(rows, table.id, 'read') ?? undefined;
      // WHICH rows are on the person's screen is decided as the person: their filter and their
      // search, with their own right to personal columns. What is read of those rows is not.
      const scopeAs =
        scope === null || scope === undefined
          ? null
          : { canReadPii: (await deps.can(`table:${connectionId}:${tableId}:read_pii`)) || (table.table.access !== 'named' && (await deps.can(UNMASK_PERMISSION))), search: scope.q };
      const read = (order: string | undefined) => runList({
        db,
        view,
        table,
        rowTest,
        ...(measures.length === 0 ? {} : { measures }),
        params: {
          limit,
          ...(offset > 0 ? { offset } : {}),
          count: 'exact',
          ...(columns.length > 0 ? { select: columns.join(',') } : {}),
          ...whereParam(args.where),
          ...(order === undefined ? {} : { order }),
        },
        // Counted too: what is read as a signed-in person says how much of it there is.
        ...(scope?.mandatory === undefined ? {} : { mandatory: scope.mandatory }),
        ...(scopeAs === null ? {} : { countMandatory: true, mandatoryAs: scopeAs }),
        // Always false. See this file's header.
        canReadPii: false,
        dialect,
      });
      // The grid's own order comes with "the rows on the page", and the assistant cannot always
      // use it: the grid may be sorted by a personal column, or by a figure of its own that this
      // call did not ask for. Order does not change WHICH rows those are, so it is let go, and
      // the model is not told of a sort it never wrote.
      let applied = sort;
      let listed: Awaited<ReturnType<typeof read>>;
      try {
        listed = await read(sort);
      } catch (error) {
        if (ownSort !== undefined || sort === undefined || !(error instanceof AppError)) throw error;
        applied = undefined;
        listed = await read(undefined);
      }
      const total = listed.page?.total ?? null;
      return {
        result: {
          table: tableId,
          rows: truncateCells(listed.data),
          returned: listed.data.length,
          total,
          ...(offset > 0 ? { offset } : {}),
          ...(wanted === null ? {} : { scope: wanted }),
        },
        tables: [label],
        read: { table: label, tool: 'read_rows', returned: listed.data.length, total, ...(wanted === null ? {} : { scope: wanted }), ...(applied === undefined ? {} : { sorted: true }) },
      };
    } catch (error) {
      return { error: queryFailure(error) };
    }
  },
};

export const sampleRecordTool: AssistantTool = {
  name: 'sample_record',
  description:
    'One row of a table, to build a worked example from. Personal data comes back empty, the same as read_rows.',
  args: {
    type: 'object',
    properties: {
      connectionId: { type: 'string' },
      table: { type: 'string' },
      where: { ...WHERE_ARG, description: `Pick a particular row; omit for the first one. ${WHERE_GRAMMAR}` },
    },
    required: ['connectionId', 'table'],
    additionalProperties: false,
  },
  async run(args, deps): Promise<AssistantToolOutcome> {
    const connectionId = typeof args.connectionId === 'string' ? args.connectionId : '';
    const tableName = typeof args.table === 'string' ? args.table : '';
    if (connectionId === '' || tableName === '') {
      return { error: { code: 'BAD_ARGS', message: 'sample_record needs a `connectionId` and a `table`.' } };
    }
    const gate = await resolveReadable(deps, connectionId, tableName);
    if ('error' in gate) return { error: gate.error };
    const { view, tableId, label } = gate.target;
    const table = view.table(tableId);
    const { db, dialect } = await deps.manager.data(connectionId);
    try {
      const listed = await runList({
        db,
        view,
        table,
        // A sample is a row the person could open.
        rowTest: rowTestOf(await rowsForAsker(deps, connectionId, view.model), table.id, 'read') ?? undefined,
        params: {
          limit: 1,
          count: 'none',
          ...whereParam(args.where),
        },
        canReadPii: false,
        dialect,
      });
      const row = truncateCells(listed.data)[0] ?? null;
      return {
        result: { table: tableId, record: row },
        tables: [label],
      };
    } catch (error) {
      return { error: queryFailure(error) };
    }
  },
};

/**
 * A query the source database refused.
 *
 * An {@link AppError} is one of ours — an unparseable filter, an unknown
 * column, a masked column named in a sort — and its sentence is exactly what
 * the model needs to try again. Anything else came from the driver, and its
 * text can carry SQL and schema detail the model was never shown, so it is
 * answered generically.
 */
function queryFailure(error: unknown): { code: string; message: string } {
  if (error instanceof AppError) return { code: error.code, message: error.message };
  return { code: 'QUERY_FAILED', message: 'The database refused that query.' };
}
