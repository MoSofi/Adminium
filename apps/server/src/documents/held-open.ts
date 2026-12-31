// SPDX-License-Identifier: MIT
/**
 * What of a locked row may still be filled in: the empty columns the original
 * of its document is held back for, as its add-on names them
 * (`DocumentOriginalKind.fill`) and as they were written down when it was
 * last tried (`render.ts`). Nobody has that document yet, and what is empty
 * says nothing: filling it in changes no word of what was issued. Once the
 * original is made, nothing of the row is open any more.
 */
import { originalDuesRepo, type MetaDb } from '@adminium/meta';

import { unfreeze } from './frozen.js';

const NONE: ReadonlySet<string> = new Set();

export async function heldOpen(meta: MetaDb, connectionId: string, table: { id: string; primaryKey: readonly string[] }, row: Readonly<Record<string, unknown>>): Promise<ReadonlySet<string>> {
  if (table.primaryKey.length === 0) return NONE;
  const pk = Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
  const held = (await originalDuesRepo(meta).ofRow(connectionId, { table: table.id, pk })).filter((due) => due.state === 'held' && due.frozen !== null);
  return new Set(held.flatMap((due) => unfreeze(due.frozen!)?.open ?? []));
}
