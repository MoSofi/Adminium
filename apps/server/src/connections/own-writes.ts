// SPDX-License-Identifier: MIT
/**
 * WHERE WORK NOBODY ASKED FOR MAY WRITE.
 *
 * A save on a read-only connection is refused at its door: "Adminium never
 * writes to it". What starts by itself, when the server starts or on the
 * hour, comes through no such door and asks here first. A paused connection
 * is none of its business either.
 */
import type { MetaDb } from '@adminium/meta';

/** The ids of the connections Adminium writes to. */
export async function writableConnections(meta: MetaDb): Promise<ReadonlySet<string>> {
  const rows = await meta.db.selectFrom('adminium_connections').select(['id', 'readOnly', 'disabledAt']).orderBy('id').execute();
  return new Set(rows.filter((row) => Number(row.readOnly) === 0 && row.disabledAt === null).map((row) => row.id));
}
