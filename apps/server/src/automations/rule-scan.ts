// SPDX-License-Identifier: MIT
/** WHICH ROWS A RULE ON THE CLOCK ASKS FOR, page by page: read by its tick (`schedule.ts`) and by what takes old rows as seen (`old-matches.ts`). */
import type { Kysely } from 'kysely';
import type { Automation, EnqueueJobInput, Job, MetaDb } from '@adminium/meta';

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
