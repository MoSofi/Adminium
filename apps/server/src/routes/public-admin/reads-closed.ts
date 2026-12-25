// SPDX-License-Identifier: MIT
/**
 * A TABLE ONLY A ROLE NAMING IT REACHES (`access: 'named'`) IS PUBLISHED ONLY
 * BY SOMEBODY WHO READS IT. Whoever makes an endpoint, a scope or a key reads
 * through it from then on, so the right to look after the public API would
 * otherwise be a way round the closed table. A table no app closed is
 * published as ever, by that right alone.
 *
 * Every table a definition or a scope reaches is written in it by name (its
 * own, a child's, the one a code unlocks by), so the whole document is asked.
 */
import type { FastifyRequest } from 'fastify';

import type { SnapshotView } from '../../data-io/snapshot-view.js';
import { ForbiddenError } from '../../errors.js';

function* wordsIn(value: unknown): Generator<string> {
  if (typeof value === 'string') yield value;
  else if (Array.isArray(value)) for (const one of value) yield* wordsIn(one);
  else if (typeof value === 'object' && value !== null) for (const one of Object.values(value)) yield* wordsIn(one);
}

export async function assertReadsClosedTables(request: FastifyRequest, connectionId: string, view: SnapshotView | null, documents: readonly unknown[]): Promise<void> {
  const closed = view?.model.tables.filter((table) => table.access === 'named') ?? [];
  if (closed.length === 0) return;
  const words = new Set(wordsIn(documents));
  for (const table of closed) {
    if (!words.has(table.id) && !words.has(table.name) && !words.has(`${table.schema}.${table.name}`)) continue;
    const permission = `table:${connectionId}:${table.id}:read`;
    if (await request.can(permission)) continue;
    throw new ForbiddenError(`Only a role that names "${table.name}" reaches it, and none of yours does: you cannot publish it.`, 'TABLE_FORBIDDEN', { permission });
  }
}
