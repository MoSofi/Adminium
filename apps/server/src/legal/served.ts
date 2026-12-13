// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT ONE INSTALL'S CUSTOMER BUILD IS TOLD IT MAY SEND OF THE LEGAL TEXTS.
 *
 * A server serves one customer build per app key, the newest installed
 * version's, to every install of that app: on a partner server, updating
 * shop A hands shop B the new build while B's database, rules and manifest
 * are still the old ones. So a build never decides from its own version
 * whether to send a new field. It reads the install's own config — the
 * `surface-config.json` of its mount and `/public/config` of its key — and
 * sends the order's legal texts version only where that says the install
 * takes it:
 *
 * ```json
 * "legal": { "scope": "<install id>", "version": 3, "legalVersion": { "orders": "legal_version" } }
 * ```
 *
 * - `scope`: whose texts these are (the install's id); a number means
 *   nothing without it.
 * - `version`: the newest published number, null before the first.
 * - `legalVersion`: where a create sends the number it showed, by table ref
 *   in `surface-config.json` and by the key's own ref in `/public/config`.
 *   Absent: this install takes no version, so the build sends none.
 *
 * Absent altogether for an app with no legal texts kept by Adminium.
 */
import { appTablesRepo, type MetaDb } from '@adminium/meta';

import { installsOf } from '../installs/resolve.js';
import { shownSet, legalWordOf } from './store.js';

export interface ServedLegal {
  scope: string;
  version: number | null;
  legalVersion?: Record<string, string>;
}

type Doc = { requiredSchema?: { tables?: { ref?: unknown; columns?: { ref?: unknown; rules?: { legalVersion?: unknown } }[] }[] } };

/** The app's tables that keep an order's legal texts version, by table ref: the column. */
export function legalVersionTablesOf(document: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const table of (document as Doc | null)?.requiredSchema?.tables ?? []) {
    const column = (table.columns ?? []).find((one) => one.rules?.legalVersion !== undefined && one.rules.legalVersion !== null);
    if (typeof table.ref === 'string' && typeof column?.ref === 'string') out[table.ref] = column.ref;
  }
  return out;
}

/** What an install's config says of its legal texts; null for an install whose app keeps none with Adminium. */
export async function servedLegal(meta: MetaDb, installId: string | null): Promise<{ served: ServedLegal; realTables: Record<string, string> } | null> {
  if (installId === null) return null;
  const found = await installsOf(meta).findById(installId).catch(() => null);
  if (found === null || found.row.kind !== 'app' || found.row.status !== 'installed') return null;
  const takes = legalVersionTablesOf(found.document);
  if (legalWordOf(found.document) === null && Object.keys(takes).length === 0) return null;
  const shown = await shownSet(meta, found.row.id);
  const realTables = found.row.connectionId === null ? {} : await appTablesRepo(meta).realNames(found.row.connectionId, found.row.manifestKey);
  return {
    served: { scope: found.row.id, version: shown?.number ?? null, ...(Object.keys(takes).length === 0 ? {} : { legalVersion: takes }) },
    realTables,
  };
}

/**
 * The same for a key's `/public/config`: `legalVersion` by the key's own refs
 * whose table keeps the version and which may write it.
 */
export function legalForRefs(
  legal: { served: ServedLegal; realTables: Record<string, string> },
  refs: Iterable<{ ref: string; table: string; writable: ReadonlySet<string> }>,
): ServedLegal {
  const { legalVersion: _byTable, ...rest } = legal.served;
  const byReal = new Map(Object.entries(legal.served.legalVersion ?? {}).map(([ref, column]) => [legal.realTables[ref] ?? ref, column]));
  const out: Record<string, string> = {};
  for (const resource of refs) {
    const name = resource.table.slice(resource.table.lastIndexOf('.') + 1);
    const column = byReal.get(resource.table) ?? byReal.get(name);
    if (column !== undefined && resource.writable.has(column)) out[resource.ref] = column;
  }
  return { ...rest, ...(Object.keys(out).length === 0 ? {} : { legalVersion: out }) };
}

/**
 * The server's own language as a language tag (`en_US` → `en-US`): the one a
 * legal text published with no language of its own is read as. English when
 * the setting holds nothing a tag can be made of.
 */
export function serverLanguageOf(locale: unknown): string {
  if (typeof locale !== 'string' || locale.trim() === '') return 'en-US';
  try {
    return Intl.getCanonicalLocales(locale.trim().replaceAll('_', '-'))[0] ?? 'en-US';
  } catch {
    return 'en-US';
  }
}
