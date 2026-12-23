// SPDX-License-Identifier: MIT
/**
 * `.adminium/export.json`: this project folder came out of an export, with
 * the data and the key of the one it was made from. The two can then be told
 * apart by nothing else: same install, same secret, same address. An export
 * never takes this file along from the folder it is made of.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The same for as long as the folder is used, and another for each export. Null: no copy of that sort. */
export function exportedCopyOf(root: string): string | null {
  try {
    const text = readFileSync(join(root, '.adminium', 'export.json'), 'utf8');
    const { kind, exportedAt } = JSON.parse(text) as { kind?: unknown; exportedAt?: unknown };
    if (kind !== 'everything') return null;
    return createHash('sha256').update(String(exportedAt)).digest('hex').slice(0, 12);
  } catch {
    return null;
  }
}
