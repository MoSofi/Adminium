// SPDX-License-Identifier: MIT
/**
 * Wave 0284 — who asked to be deleted while a hold stood in the way.
 *
 * `adminium_holds.forget_asked`: the people whose "delete my details" this
 * hold refused, each by their row, the day and what they answered when asked
 * what becomes of what they made (JSON, `ForgetAsk[]`). It stays when the hold
 * is lifted: from then on what they asked for is due. Keys only, never an
 * address or a name. Null for a hold nobody asked under.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const holds = metaTable('holds');
  if (!(await columnExists(db, c.dialect, holds, 'forget_asked'))) await db.schema.alterTable(holds).addColumn('forget_asked', c.text).execute();
}
