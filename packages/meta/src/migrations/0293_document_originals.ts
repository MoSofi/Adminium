// SPDX-License-Identifier: MIT
/**
 * Wave 0293 — the one original of an issued row.
 *
 * Three columns on `adminium_documents`, empty for every ordinary document.
 * `original_key` is the row, the kind and what the row was issued as, by a
 * digest: UNIQUE, so two draws that run at once can never both be the
 * original (an empty one is not compared, on any engine). `original_format`
 * and `original_profile` say what kind of original it is, and stay when the
 * key is let go of (the app's tables were deleted).
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const documents = metaTable('documents');
  for (const [name, type] of [
    ['original_key', c.str(64)],
    ['original_format', c.str(40)],
    ['original_profile', c.str(80)],
  ] as const) {
    if (!(await columnExists(db, c.dialect, documents, name))) await db.schema.alterTable(documents).addColumn(name, type).execute();
  }
  await createIndexUnlessMade(db, c.dialect, 'ux_adminium_documents_original', documents, ['original_key'], { unique: true });
}
