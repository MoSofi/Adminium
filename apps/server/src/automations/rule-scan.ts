// SPDX-License-Identifier: MIT
/** WHICH ROWS A RULE ON THE CLOCK ASKS FOR, page by page: read by its tick (`schedule.ts`) and by what takes old rows as seen (`old-matches.ts`); and whether one row is still among them (`runner.ts`). */
import type { Kysely } from 'kysely';
import type { Automation, AutomationTriggerEvent, EnqueueJobInput, Job, MetaDb } from '@adminium/meta';

import { closedToOthers } from '../connections/closed-to-others.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { compileFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { FirstStarts } from './first-starts.js';
import { toRecordFilterAll } from './relative-time.js';
import { readsSettings, ruleSettingReader, withSettingAmounts } from './setting-operands.js';

export interface ScheduleScanDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  enqueue(input: EnqueueJobInput): Promise<Job>;
  now?: (() => number) | undefined;
  log?: { warn(data: unknown, message: string): void } | undefined;
  /** Rows per page; the scan reads until the cap or the end. */
  page?: number | undefined;
  cap?: number | undefined;
  /** Holds back, once, the rules that could never start before (`first-starts.ts`). */
  firstStarts?: Pick<FirstStarts, 'waits'> | undefined;
}

/** What a rule's scan asks, and where. Null for a rule that asks nothing it may read. */
export async function ruleScan(deps: Pick<ScheduleScanDeps, 'meta' | 'manager'>, rule: Automation, now: number) {
  if (rule.trigger.kind !== 'schedule' || rule.trigger.forEach === undefined || rule.trigger.connectionId === null) return null;
  const { forEach, connectionId } = rule.trigger;
  // As a rule reads: a private table is not in its view, and a rule over one starts nothing.
  const view = await loadSnapshotView(deps.meta, connectionId, { forOthers: true });
  const { db, dialect } = await deps.manager.data(connectionId);
  let table: ResolvedTable;
  try {
    table = view.table(forEach.table);
  } catch (error) {
    // Only a private table is passed over; a table that is not there at all fails the tick, as it always did.
    if (closedToOthers((await loadSnapshotView(deps.meta, connectionId)).linkTable(forEach.table)?.table)) return null;
    throw error;
  }
  // An amount a setting holds (`nudge_quiet_days`) is read once for this tick.
  const where = readsSettings(forEach.where) ? await withSettingAmounts(forEach.where, ruleSettingReader(deps.meta, db as never, view)) : forEach.where;
  return { connectionId, view, db, dialect, table, filter: toRecordFilterAll(where, { table, dialect, now }) };
}

/** Keyset page over the primary key — a scan must not depend on OFFSET. */
export async function readPage(input: {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  table: ResolvedTable;
  dialect: Parameters<typeof compileFilter>[1]['dialect'];
  filter: ReturnType<typeof toRecordFilterAll>;
  page: number;
  after: Row | null;
}): Promise<Row[]> {
  const { db, table } = input;
  let query = db.selectFrom(table.id).selectAll().limit(input.page);
  for (const column of table.primaryKey) query = query.orderBy(db.dynamic.ref(column), 'asc');
  if (input.filter !== null) {
    const filter = input.filter;
    query = query.where((eb) =>
      compileFilter(
        eb as never,
        {
          view: input.view,
          table,
          // The scan reads rows the RUN will act on, so it must see the real
          // values; masking happens where the trace is written.
          canReadPii: true,
          dynamic: db.dynamic,
          dialect: input.dialect,
        },
        filter,
      ),
    );
  }
  const after = input.after;
  if (after !== null) {
    const keys = table.primaryKey;
    // Past the last row: a later first key, or the same one and a later second, and so on.
    query = query.where((eb) => eb.or(keys.map((key, at) => eb.and([...keys.slice(0, at).map((same) => eb(db.dynamic.ref(same), '=', after[same] as never)), eb(db.dynamic.ref(key), '>', after[key] as never)]))));
  }
  return (await query.execute()) as Row[];
}

/**
 * Whether the row a tick found is still one the rule asks for, as its run
 * begins. The run is a job of its own and acts later than the tick: a second as
 * a rule, longer behind others. Whoever changed the row in between has the last
 * word, and is not overruled by a rule that looked before they did.
 *
 * The scan's own filter is asked, in the database: a condition step compares a
 * little differently (`is not` minds upper case here and not there), and a row
 * the scan finds and this refused would never be acted on. The row is read as
 * it is now, the time as it was at the tick: "within the last 15 minutes" asked
 * again a moment later would lose the rows at its edge.
 *
 * A rule that was given another table since the tick is not judged by it.
 */
export async function stillAskedFor(deps: Pick<ScheduleScanDeps, 'meta' | 'manager'>, rule: Automation, event: AutomationTriggerEvent): Promise<boolean> {
  const record = event.record;
  if (record === null || event.event !== 'schedule.tick') return true;
  const scan = await ruleScan(deps, rule, event.occurredAt);
  if (scan === null || scan.filter === null || scan.connectionId !== record.connectionId || scan.table.id !== record.table) return true;
  const { db, view, dialect, table, filter } = scan;
  let query = db.selectFrom(table.id).select(table.primaryKey.map((key) => db.dynamic.ref(key)) as never).limit(1);
  for (const key of table.primaryKey) query = query.where(db.dynamic.ref(key), '=', record.pk[key] as never);
  query = query.where((eb) => compileFilter(eb as never, { view, table, canReadPii: true, dynamic: db.dynamic, dialect }, filter));
  return (await query.executeTakeFirst()) !== undefined;
}
