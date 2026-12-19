// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0233 — Adminium Studio's runs, as this server started them.
 *
 * A long Studio job (a print file, a video) is answered at once with its id
 * and polled by the person who started it, perhaps after this server was
 * restarted. One row per run: whose it is (`user_id`: a poll by anybody
 * else finds nothing), its preset and the app whose short table names it
 * uses (`app_key`), the database its files are kept for, and its state.
 * Once a poll finds it done, its results are kept here ONCE, with each
 * picture or file as the file id it was kept under (`results`, `file_ids`,
 * this server's `notes`), and every later poll answers those: no file is
 * kept twice. `claimed_at` is the poll keeping them now; a claim older than
 * a few minutes is a poll that died, and the next one takes it over.
 *
 * Rows are swept seven days after they were made (the nightly sweep); the
 * files themselves are the person's unattached uploads, swept as those are.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

/** The widest run id kept: Studio's are UUIDs. */
export const STUDIO_RUN_ID_WIDTH = 191;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const runs = metaTable('studio_runs');
  await db.schema
    .createTable(runs)
    .ifNotExists()
    .addColumn('id', c.str(STUDIO_RUN_ID_WIDTH), (col) => col.primaryKey())
    .addColumn('user_id', c.id, (col) => col.notNull())
    .addColumn('preset', c.str(200), (col) => col.notNull())
    .addColumn('app_key', c.str(191))
    .addColumn('connection_id', c.id)
    // `running` | `storing` | `done` | `failed` | `refused` | `expired`.
    .addColumn('state', c.str(16), (col) => col.notNull())
    .addColumn('results', c.json)
    .addColumn('file_ids', c.json)
    .addColumn('notes', c.json)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('claimed_at', c.ts)
    .addColumn('finished_at', c.ts)
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_studio_runs_user', runs, ['user_id']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_studio_runs_created', runs, ['created_at']);
}
