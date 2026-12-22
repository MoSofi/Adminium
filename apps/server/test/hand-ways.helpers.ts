// SPDX-License-Identifier: MIT
/** An installed app of a test says (or stops saying) which ways its business records money by hand. */
import { manifestsRepo, type MetaDb } from '@adminium/meta';

import { NO_SECRETS } from '../src/privacy/sources.js';

export async function sayHandWays(meta: MetaDb, ways: readonly string[] | null): Promise<void> {
  const row = (await meta.db.selectFrom('adminium_manifests').select(['id', 'manifest']).where('kind', '=', 'app').executeTakeFirst()) as unknown as { id: string; manifest: unknown } | undefined;
  // A world whose tables were made by hand has no app: one that says only this.
  if (row === undefined) {
    if (ways !== null) await manifestsRepo(meta, NO_SECRETS).install({ manifestKey: 'till', version: '1.0.0', kind: 'app', source: 'file', document: { name: 'Till', payments: { handWays: ways } }, scopeKey: '' });
    return;
  }
  const document = (typeof row.manifest === 'string' ? JSON.parse(row.manifest) : row.manifest) as Record<string, unknown>;
  const payments = { ...((document['payments'] as Record<string, unknown> | undefined) ?? {}) };
  if (ways === null) delete payments['handWays'];
  else payments['handWays'] = ways;
  await meta.db.updateTable('adminium_manifests').set({ manifest: JSON.stringify({ ...document, payments }) } as never).where('id', '=', row.id).execute();
}
