// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0232 — a file AI made, and by what.
 *
 * Adminium Studio makes pictures with AI and hands them to the person who
 * asked as their own uploads. The EU AI Act (Art. 50) wants such a picture
 * marked in a way a machine reads, and the dashboard says so beside it. One
 * column on `files`, `made`: JSON, `{ by: 'ai', service, model, at, preset? }`
 * (`repos/files.ts`). The stored bytes are never marked — a picture is kept
 * cleaned as every other, so its hash stays the cleaned picture's — and the
 * mark is written into the picture as it is served (`files/made-mark.ts` in
 * the server). Null on every file there is, and on every file a person made.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const files = metaTable('files');
  if (!(await columnExists(db, c.dialect, files, 'made'))) await db.schema.alterTable(files).addColumn('made', c.json).execute();
}
