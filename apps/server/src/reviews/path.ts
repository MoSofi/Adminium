// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PATH OF A REVIEW WORD, FOLLOWED: from a row, its links row by row (plain
 * reads), then the last column, or the row the links reach. Taking a review,
 * publishing one and a review link all read the word's paths this way.
 */
import type { Kysely } from 'kysely';

import { relatedTarget } from '../automations/related.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';

/** One value along a path: links followed row by row (plain reads), then the last column. With `ends: 'row'`, the row the links reach. */
export async function followPath(db: Kysely<SourceDatabase>, view: SnapshotView, from: ResolvedTable, row: Row, path: readonly string[], ends: 'column' | 'row'): Promise<{ table: ResolvedTable; row: Row; value: unknown } | null> {
  let table = from;
  let at: Row = row;
  const links = ends === 'column' ? path.slice(0, -1) : path;
  for (const link of links) {
    const target = relatedTarget(view, table, link);
    const value = at[link];
    if (target === null || value === null || value === undefined || value === '') return null;
    const next = (await fetchByPk(db, target.table, { [target.key]: value })) ?? null;
    if (next === null) return null;
    table = target.table;
    at = next;
  }
  return { table, row: at, value: ends === 'column' ? at[path[path.length - 1]!] : undefined };
}
