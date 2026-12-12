// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0175 — filling a language's missing words with a model.
 *
 * ─── A FILL RUN IS A CHAIN OF SHORT JOBS ──────────────────────────────────
 * `adminium_translation_runs` (wave 0173) says what a run may spend and what
 * it spent. A run is worked through one batch at a time, each batch a short
 * job that queues the next; this wave adds what that needs:
 *
 * - `job_id`: the batch job at the head of the run's chain. Only that job may
 *   work on the run; an old one a pause left waiting does nothing.
 * - `detail`: the run's working state as JSON — the words still to fill, the
 *   words it wrote, the words that need a person, the term list, counters.
 *   Read and written whole by the server; never queried into.
 *
 * ─── AI DRAFTS ON CUSTOMERS' PAGES ────────────────────────────────────────
 * - `adminium_locales.ai_drafts`: a model's drafts nobody approved yet are
 *   shown to customers in this language. Off (the default): customers see
 *   only words a person wrote or approved. Staff always see the drafts. A
 *   built-in language gets a row of its own the first time it is switched,
 *   as it does for `enabled`.
 *
 * Every step asks first, so a stopped run finishes on the next.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const runs = metaTable('translation_runs');
  if (!(await columnExists(db, c.dialect, runs, 'job_id'))) {
    await db.schema.alterTable(runs).addColumn('job_id', c.id).execute();
  }
  if (!(await columnExists(db, c.dialect, runs, 'detail'))) {
    await db.schema.alterTable(runs).addColumn('detail', c.json).execute();
  }
  const locales = metaTable('locales');
  if (!(await columnExists(db, c.dialect, locales, 'ai_drafts'))) {
    await db.schema
      .alterTable(locales)
      .addColumn('ai_drafts', c.bool, (col) => col.notNull().defaultTo(c.boolDefault(false)))
      .execute();
  }
}
