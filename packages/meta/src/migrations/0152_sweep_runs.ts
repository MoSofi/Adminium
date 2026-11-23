// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0152 — what the nightly retention sweep did: one row a run, so the
 * Record keeping page can say "ran", "didn't run last night" or "hasn't run
 * yet" from a record rather than from a log file.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('sweep_runs');
  await db.schema
    .createTable(table)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('started_at', c.ts, (col) => col.notNull())
    .addColumn('finished_at', c.ts)
    .addColumn('state', c.str(12), (col) => col.notNull())
    .addColumn('reason', c.str(40))
    .addColumn('classes', c.json, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_sweep_runs_started', table, ['started_at', 'id']);
}
