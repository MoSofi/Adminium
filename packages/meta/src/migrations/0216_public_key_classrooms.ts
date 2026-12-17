// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0216 — a browser key's classrooms.
 *
 * ─── `adminium_public_keys.classrooms` ─────────────────────────────────────
 * A school's class sits behind one address: thirty students on its Wi-Fi
 * share what the limiter gives one address, and the lesson page stops for
 * all of them. The owner names the address and how many seats sit behind it;
 * that key's counts for that address scale by the seats (`public-api/
 * classrooms.ts`). JSON: a list of `{ address, seats, label }`. Null for
 * every key made before this wave, and for any key with no classroom.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const keys = metaTable('public_keys');
  if (!(await columnExists(db, c.dialect, keys, 'classrooms'))) await db.schema.alterTable(keys).addColumn('classrooms', c.json).execute();
}
