// SPDX-License-Identifier: MIT
/**
 * WHAT GOES TO SOMEBODY ELSE'S SERVER, OR BY AN ADDRESS THAT OPENS WITHOUT A
 * SESSION, NEVER COMES FROM A SPECIAL TABLE: a film sent to a video service, a
 * title told to it, an address signed for a bucket. The row test cannot say
 * so there. Such a call names a file beside the row it is for, and the two may
 * belong to different tables; and an address, once signed, asks nobody.
 *
 * So each such call names every table something of it comes from ({@link From}:
 * the row it is for, and the row the file hangs on), just before it leaves.
 *
 * Read from the marks themselves, not from a schema kept in memory: a table
 * marked a moment ago is marked here. An error reading them is thrown on, so
 * nothing leaves by it. A name is compared as a file's own record keeps it, cut
 * at its longest: two tables alike to that length are both taken for special.
 */
import { auditEntityKeyPart, type MetaDb } from '@adminium/meta';

import { ForbiddenError } from '../errors.js';

/** A table by its id, or as a file's or a film's record keeps it; null for a file that hangs on no row. */
export interface From {
  connectionId: string | null;
  table: string | null;
}

/** Whether any of it comes from a special table, and so stays on this server. */
export async function staysHere(meta: MetaDb, from: readonly From[]): Promise<boolean> {
  for (const { connectionId, table } of from) {
    if (connectionId === null || table === null) continue;
    const marked = await meta.db.selectFrom('adminium_schema_overrides').select('tableName').where('connectionId', '=', connectionId).where('op', '=', 'table.special' as never).where('status', '=', 'active').execute();
    if (marked.some((one) => auditEntityKeyPart(one.tableName) === auditEntityKeyPart(table))) return true;
  }
  return false;
}

/** The same, refused in the words the data routes refuse a special table with: for a signed-in person's request. */
export async function refuseToSendOut(meta: MetaDb, from: readonly From[]): Promise<void> {
  if (await staysHere(meta, from)) throw new ForbiddenError('Rows of a special table and their files are sent to no other service.', 'TABLE_FORBIDDEN', { reason: 'special' });
}
