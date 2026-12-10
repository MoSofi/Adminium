// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A SIGNED-IN CUSTOMER LOOKED AT (plan 89 S6, C6), as part of their data
 * (`sources.ts` finds, `export.ts` downloads, `erase.ts` erases).
 *
 * A look is kept under the customer's own row (the row their session was
 * claimed on), so it is found by the rows a search found as theirs: each of
 * their rows, in the database of the install the look was kept for. It is
 * shown with "Pages they saw" (the same kind: what they looked at); an
 * erasure deletes the looks with the rows.
 */
import { customerActivityRepo, type CustomerActivityRow, type MetaDb } from '@adminium/meta';

import type { TheirRow } from './chat-transcripts.js';
import type { FoundSource } from './types.js';

/** The installs and their databases, read once. */
async function connectionsOf(meta: MetaDb, installIds: readonly string[]): Promise<Map<string, string | null>> {
  if (installIds.length === 0) return new Map();
  const rows = await meta.db.selectFrom('adminium_manifests').select(['id', 'connectionId']).where('id', 'in', [...new Set(installIds)]).execute();
  return new Map(rows.map((row) => [row.id, row.connectionId ?? null]));
}

/** Their looks: by each of their rows, kept for an install of that row's database. At most `limit` per row. */
export async function findCustomerActivity(meta: MetaDb, theirs: readonly TheirRow[], limit = 500): Promise<CustomerActivityRow[]> {
  const repo = customerActivityRepo(meta);
  const found: CustomerActivityRow[] = [];
  for (const row of theirs) {
    const looks = await repo.list({ claimedTable: row.table, claimedRow: row.key }, { limit });
    if (looks.length === 0) continue;
    const connections = await connectionsOf(meta, looks.map((one) => one.installId));
    found.push(...looks.filter((one) => connections.get(one.installId) === row.connectionId));
  }
  return found;
}

/** Their looks, as one source beside "Pages they saw". */
export function customerActivitySources(found: readonly CustomerActivityRow[]): FoundSource[] {
  if (found.length === 0) return [];
  return [
    {
      id: 'customer-activity',
      kind: 'page-visits',
      group: 'held',
      connectionId: null,
      table: null,
      app: null,
      ref: null,
      label: null,
      keptByLaw: null,
      count: found.length,
      keys: found.map((one) => one.id),
      rows: found.map((one) => ({ kind: 'row-view', entry: one.entry, page: one.thing, install: one.installId, day: new Date(one.at).toISOString().slice(0, 10), at: new Date(one.at).toISOString() })),
    },
  ];
}

/** Deletes their looks, by each of their rows. Answers how many went. */
export async function eraseCustomerActivity(meta: MetaDb, theirs: readonly TheirRow[]): Promise<number> {
  const found = await findCustomerActivity(meta, theirs);
  if (found.length === 0) return 0;
  let gone = 0;
  const repo = customerActivityRepo(meta);
  const seen = new Set<string>();
  for (const one of found) {
    const id = JSON.stringify([one.installId, one.claimedTable, one.claimedRow]);
    if (seen.has(id)) continue;
    seen.add(id);
    gone += await repo.deleteClaimed({ installId: one.installId, claimedTable: one.claimedTable, claimedRow: one.claimedRow });
  }
  return gone;
}
