// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0158 — `fork` on an install: the owner's own copy of an app, or of
 * its customer screens. Null while the install follows its publisher. The
 * record lives on the row so it goes wherever the row goes (an archive, a
 * restore) and goes with it on uninstall, which is the way back.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('manifests');
  if (!(await columnExists(db, c.dialect, table, 'fork'))) {
    await db.schema.alterTable(table).addColumn('fork', c.json).execute();
  }
}
