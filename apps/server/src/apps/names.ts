// SPDX-License-Identifier: MIT
/** WHAT THE INSTALLED APPS AND ADD-ONS ARE CALLED, by key: a page for people says a name, never a key. */
import type { MetaDb } from '@adminium/meta';

export async function packageNames(meta: MetaDb): Promise<Record<string, string>> {
  const rows = await meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'manifest']).execute();
  const names: Record<string, string> = {};
  for (const row of rows) {
    let document: unknown;
    try {
      document = typeof row.manifest === 'string' ? JSON.parse(row.manifest) : row.manifest;
    } catch {
      continue;
    }
    const name = (document as { name?: unknown } | null)?.name;
    if (typeof name === 'string' && name !== '') names[row.manifestKey] = name;
  }
  return names;
}
