// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0183 — finding the files kept "not scanned".
 *
 * When the owner's malware scanner answers again, a sweep sends each file kept
 * "not scanned" (0182) to it once, in id order. An index on `scan` and `id`
 * lets it find them without reading every file.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_files_scan', metaTable('files'), ['scan', 'id']);
}
