// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A `leave-figures` binding: the Overview's leave figures, and Get started's
 * checks, answered from the leave rows of a table carrying the leave word.
 *
 * WHOLE OR REFUSED, as a team's figures are (`team-figures.ts`), decided
 * before a row is read: the reader's roles must show the request table's
 * personal columns (a leave type is personal), read the tables the figures
 * are counted from, and be held by no row limit on any leave table. Anybody
 * else is refused (`403 TEAM_FIGURE_WHOLE_ONLY`), never told the part they
 * reach under the company's heading.
 *
 * The figures are worked out once per connection, role scope, day and year,
 * under a key of their own in the widget cache, and each binding picks its
 * figure. Their tables are every leave table, so a write to any drops them.
 *
 * The figure by team is the absence-by-team report's, behind the same
 * switch: while the install has it off, the binding answers no team and is
 * refused `403 LEAVE_TEAM_REPORT_OFF` with the report's words, which the card
 * shows as they are. Its answer is kept with the switch's table among its
 * own, so turning the switch off drops it.
 *
 * One figure stands apart: the confidential count `needs-you` may carry. It
 * is the reader's own, answered only to a holder of that table's read whom no
 * row limit holds there, as a bare number. It counts rows and opens none; on a
 * read-logged table the count is written to the log as the reader's first
 * (door `count`, as the records job writes its own), and an answer carrying
 * it is never kept, so each read is logged.
 *
 * Every label the answer carries (a series, a bar, a team, a tile's column, a
 * line's kind) is a word in the reader's language, never a key: the set holds
 * none of them, so it is kept once for every language, and each answer is
 * worded as it is picked (`email:leaveFigures`).
 */
import type { Dialect } from '@adminium/engine';
import type { QueryDescriptor } from '@adminium/engine/config';
import { leaveCore as core } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { throughLoggedDoor, type LoggedOpen } from '../crud/read-log-door.js';
import type { RowLimitContext } from '../crud/row-limit.js';
import { rowTestOf } from '../crud/row-limit-context.js';
import { bindWriteValue } from '../crud/write-values.js';
import type { WriteTarget } from '../crud/write-context.js';
import { ForbiddenError, NotFoundError, ValidationFailedError } from '../errors.js';
import { TeamReportOffError, type LeaveFigureSet, type LeaveSetupFigures, type LeaveTiles, type NeedsYouLine } from '../leave/figures.js';
import type { LeaveRuntime } from '../leave/types.js';
import type { WidgetDataCache } from './cache.js';
import type { ColumnMeta } from './shapers.js';
import { expiryCountKey } from '../privacy/records-expiring.js';
import { WholeOnlyError } from './team-figures.js';

type Figure = NonNullable<QueryDescriptor['leave']>['figure'];

/** The shape each figure is answered in; `tiles` may also be one tile. */
const SHAPES: Readonly<Record<Figure, readonly QueryDescriptor['shape'][]>> = {
  tiles: ['record', 'single-metric'],
  'away-today': ['single-metric'],
  weeks: ['multi-timeseries'],
  months: ['timeseries'],
  'by-team': ['categorical'],
  closing: ['categorical'],
  'needs-you': ['record-list'],
  setup: ['record'],
};

const NOT_HERE = ['select', 'lookups', 'aggregations', 'groupBy', 'groupLabel', 'bucket', 'filters', 'window', 'orderBy', 'cursor', 'capacity', 'counts', 'people', 'daysSince', 'team', 'occupancy', 'limit'] as const;

export type ConfidentialLine = { kind: 'confidential'; count: number; within: number };

export type ShapedLeaveFigures =
  | { shape: 'single-metric'; value: number; asOf: string }
  | { shape: 'record'; row: LeaveTiles | LeaveSetupFigures; columns: ColumnMeta[]; asOf: string; year?: number }
  | { shape: 'multi-timeseries'; series: { key: 'approved' | 'waiting'; label: string; points: { t: string; v: number }[] }[]; asOf: string }
  | { shape: 'timeseries'; points: { t: string; v: number }[]; total: number; current: string | null; year: number; asOf: string }
  | { shape: 'categorical'; items: { key: string; label: string; value: number; values?: { people: number } }[]; total: number; withheld?: { key: string; label: string; people: number }[]; year: number; asOf: string; failed?: number }
  | { shape: 'record-list'; rows: (NeedsYouLine | ConfidentialLine)[]; columns: ColumnMeta[]; total: number; badge: number; asOf: string };

const reject = (message: string, details?: unknown): never => {
  throw new ValidationFailedError(message, details);
};
const number = (name: string): ColumnMeta => ({ name, logicalType: 'decimal', nullable: false, isPrimaryKey: false });

/** The closing groups, in the order the chart draws them. */
const CLOSING = ['carries', 'wouldLapse', 'noNotice', 'away'] as const;
/** Each kind of line `needs-you` holds, by the key its word is under. */
const NEEDS_YOU_KINDS: Readonly<Record<(NeedsYouLine | ConfidentialLine)['kind'], string>> = {
  contested: 'contested',
  'at-hr': 'atHr',
  notices: 'notices',
  starts: 'starts',
  'last-day': 'lastDay',
  confidential: 'confidential',
};

/** HR's own records of a sickness and a request's notes: no figure reads them. */
const UNREAD: ReadonlySet<string> = new Set(['sick', 'notes']);

/** Every table the figures are worked out from, by id: the request table, each kept table and each setup table they read. */
export function leaveFigureTables(table: ResolvedTable): string[] {
  const rule = table.table?.leave;
  return rule === undefined ? [table.id] : [...new Set([table.id, ...Object.entries(rule.tables).filter(([key]) => !UNREAD.has(key)).map(([, id]) => id)])];
}

export async function answerLeaveFigures(input: {
  descriptor: QueryDescriptor;
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  /** The company's day, on its own clock. */
  today: string;
  reach: RowLimitContext | null;
  /** The route's own answer for this table's personal columns. */
  canReadPii: boolean;
  canReadTable: (tableId: string) => Promise<boolean>;
  userId: string | null;
  runtime: LeaveRuntime | undefined;
  cache: WidgetDataCache;
  /** The key the whole set is kept under: the reader's scope and the day, without the binding. */
  setKey: string;
  /** Writes an open to the read log as the reader, and awaits it; throws when it cannot. */
  logOpen: (open: LoggedOpen) => Promise<void>;
  /** A catalogue key's words in the reader's language. */
  word: (key: string) => string;
}): Promise<{ shaped: ShapedLeaveFigures; tables: string[]; keep: boolean }> {
  const { descriptor, table, today } = input;
  const rule = table.table?.leave;
  if (rule === undefined) throw new NotFoundError('This table keeps no leave.', { table: table.id });
  const ask = descriptor.leave ?? reject('A `leave-figures` binding names its figure under `leave`.', { leave: null });
  for (const key of NOT_HERE) {
    if (descriptor[key] !== undefined) reject(`\`${key}\` has no meaning on a \`leave-figures\` binding.`, { [key]: descriptor[key] });
  }
  if (!SHAPES[ask.figure].includes(descriptor.shape)) reject(`The ${ask.figure} figure is answered as ${SHAPES[ask.figure].map((one) => `"${one}"`).join(' or ')}.`, { shape: descriptor.shape });
  if (ask.metric !== undefined && !(ask.figure === 'tiles' && descriptor.shape === 'single-metric')) reject('`metric` is the one tile a KPI shows.', { metric: ask.metric });
  if (ask.figure === 'tiles' && descriptor.shape === 'single-metric' && ask.metric === undefined) reject('Name the tile a KPI shows in `metric`.', { metric: null });
  if (ask.confidential !== undefined && ask.figure !== 'needs-you') reject('`confidential` is a line of `needs-you`.', { confidential: ask.confidential });

  // WHOLE OR REFUSED, before a row is read: the refusal says nothing else.
  if (!input.canReadPii) throw new WholeOnlyError();
  const tables = leaveFigureTables(table);
  // The tables the figures are counted from: the reader reads each, every row of it. The rest the leave word keeps for them.
  const counted = [table.id, rule.tables.leaveDays, rule.tables.lots, rule.tables.people];
  for (const id of counted) {
    if (!(await input.canReadTable(id))) throw new ForbiddenError('You do not have access to this table.', 'TABLE_FORBIDDEN', { permission: `table:${input.connectionId}:${id}:read` });
  }
  if (counted.some((id) => rowTestOf(input.reach, id, 'read') !== null)) throw new WholeOnlyError();
  const figures = input.runtime?.figures;
  if (figures === undefined) throw new NotFoundError('There is no leave here.');
  const target = { connectionId: input.connectionId, view: input.view, table, db: input.db, dialect: input.dialect } as unknown as WriteTarget;

  if (ask.figure === 'setup') {
    // Get started is HR's: the one definition of HR the leave door uses.
    if (input.userId === null || !(await figures.isHr(target, input.userId))) throw new ForbiddenError('Get started is HR\'s.', 'FORBIDDEN');
    const row = await figures.setup(target, rule, { today, reader: input.userId });
    return { shaped: { shape: 'record', row, columns: [number('people'), number('sample'), number('patterns'), number('types'), number('linked')], asOf: today }, tables, keep: true };
  }

  // One switch for the report and this figure: off, no team is answered, and the report's words say why.
  if (ask.figure === 'by-team' && !(await figures.absenceByTeamOn(target, rule))) throw new TeamReportOffError();
  const answered = ask.figure === 'by-team' && rule.absenceByTeam !== undefined ? [...tables, rule.absenceByTeam.table] : tables;

  const year = ask.year ?? core.yearOf(today);
  const key = `${input.setKey}:${String(year)}`;
  let set = input.cache.get(key) as LeaveFigureSet | undefined;
  if (set === undefined) {
    set = await figures.figureSet(target, rule, { today, year });
    input.cache.set(key, set, input.connectionId, table.id, tables);
  }
  const logged = { counted: false };
  const shaped = await shapeOf(input, ask, set, logged);
  return { shaped, tables: answered, keep: !logged.counted };
}

async function shapeOf(input: Parameters<typeof answerLeaveFigures>[0], ask: NonNullable<QueryDescriptor['leave']>, set: LeaveFigureSet, logged: { counted: boolean }): Promise<ShapedLeaveFigures> {
  const asOf = set.asOf;
  const word = (key: string): string => input.word(`email:leaveFigures.${key}`);
  const teamWord = (team: { key: string; label: string }): string => (team.key === '' ? word('teams.none') : team.label);
  switch (ask.figure) {
    case 'tiles': {
      if (input.descriptor.shape === 'single-metric') return { shape: 'single-metric', value: set.tiles[ask.metric!], asOf };
      const columns = (Object.keys(set.tiles) as (keyof LeaveTiles)[]).map((name) => ({ ...number(name), label: word(`tiles.${name}`) }));
      return { shape: 'record', row: set.tiles, columns, asOf, year: set.year };
    }
    case 'away-today':
      return { shape: 'single-metric', value: set.tiles.awayToday, asOf };
    case 'weeks':
      return {
        shape: 'multi-timeseries',
        series: (['approved', 'waiting'] as const).map((key) => ({ key, label: word(`weeks.${key}`), points: set.weeks.map((week) => ({ t: week.start, v: week[key] })) })),
        asOf,
      };
    case 'months': {
      const points = set.months.map((one) => ({ t: one.month, v: one.days }));
      const current = set.year === core.yearOf(asOf) ? `${asOf.slice(0, 7)}-01` : null;
      return { shape: 'timeseries', points, total: points.reduce((sum, one) => sum + one.v, 0), current, year: set.year, asOf };
    }
    case 'by-team': {
      const items = set.teams.shown.map((team) => ({ key: team.key, label: teamWord(team), value: team.days, values: { people: team.people } }));
      const withheld = set.teams.withheld.map((team) => ({ ...team, label: teamWord(team) }));
      return { shape: 'categorical', items, total: items.reduce((sum, one) => sum + one.value, 0), withheld, year: set.year, asOf };
    }
    case 'closing': {
      const held = set.closing;
      if (held === null) return { shape: 'categorical', items: [], total: 0, year: set.year, asOf };
      const items = CLOSING.map((key) => ({ key, label: word(`closing.${key}`), value: held[key] }));
      return { shape: 'categorical', items, total: items.reduce((sum, one) => sum + one.value, 0), year: set.year, asOf, failed: held.failed };
    }
    case 'needs-you': {
      const rows: (NeedsYouLine | ConfidentialLine)[] = [...set.needsYou];
      if (ask.confidential !== undefined) {
        const count = await confidentialCount(input, ask.confidential, logged);
        if (count !== null && count > 0) rows.push({ kind: 'confidential', count, within: ask.confidential.days });
      }
      // What can be acted on: a sample person's request never is.
      const badge = rows.filter((row) => !('sample' in row) || !row.sample).length;
      const enumLabels = Object.fromEntries(Object.entries(NEEDS_YOU_KINDS).map(([kind, key]) => [kind, word(`needsYou.${key}`)]));
      const columns: ColumnMeta[] = [{ name: 'kind', label: word('needsYou.what'), logicalType: 'varchar', nullable: false, isPrimaryKey: false, enumLabels }];
      return { shape: 'record-list', rows, columns, total: rows.length, badge, asOf };
    }
    case 'setup':
      throw new Error('answered before the set');
  }
}

/**
 * How many rows of a table fall due within the next days: a bare number, for
 * a holder of that table's read whom no row limit holds there. Null for
 * anybody else, whose answer then carries no line at all. On a read-logged
 * table the count is logged as the reader's before it is answered: a count
 * that cannot be logged is answered to nobody.
 */
async function confidentialCount(input: Parameters<typeof answerLeaveFigures>[0], ask: { table: string; column: string; days: number }, logged: { counted: boolean }): Promise<number | null> {
  let table: ResolvedTable;
  try {
    table = input.view.table(ask.table);
  } catch {
    return null;
  }
  if (!(await input.canReadTable(table.id))) return null;
  // Its wall aside (no row is opened), any other limit on the reader holds them back from a count of the whole table.
  if (rowTestOf(throughLoggedDoor(input.reach, table.id), table.id, 'read') !== null) return null;
  const column = table.columns.get(ask.column);
  if (column === undefined || (column.logicalType !== 'date' && column.logicalType !== 'timestamptz' && column.logicalType !== 'timestamp')) reject('`confidential.column` is a date column of that table.', { column: ask.column });
  const last = core.addDays(input.today, ask.days);
  const at = (day: string): unknown => bindWriteValue(column!, column!.logicalType === 'date' ? day : `${day}T00:00:00.000Z`, input.dialect);
  const found = (await input.db
    .selectFrom(table.id as never)
    .select(sql<number>`count(*)`.as('n'))
    .where(input.db.dynamic.ref(ask.column), '>=', at(input.today) as never)
    .where(input.db.dynamic.ref(ask.column), '<', at(core.addDays(last, 1)) as never)
    .executeTakeFirst()) as { n: unknown } | undefined;
  const count = Number(found?.n ?? 0);
  if (table.table?.readLog !== undefined) {
    await input.logOpen({ connectionId: input.connectionId, tableRef: table.id, rowKey: expiryCountKey(count), subjectKey: null, door: 'count' });
    logged.counted = true;
  }
  return count;
}
