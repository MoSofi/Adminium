// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A SITE MAY READ: the tables an installed site app opens to its site
 * (its entries under the reserved key `site`, `siteEntriesOf`), each compiled
 * exactly as the public API compiles an endpoint a key is granted: the
 * entry's endpoint definition (`siteEntryDefinition`, the mapping every
 * public endpoint is made by), its scope resource (`definitionToResource`)
 * and the compiled scope (`compileScope`), on the install's own time zone.
 * The site door then reads through that resource with the public list's own
 * reader, so a site shows no column, row or order a key on the same entry
 * would not.
 *
 * Kept until something installed moves (the installs stamp), as the forms
 * door's scopes are; a read that failed is not kept.
 */
import { siteKeyReserved, SITE_KEY, validateStoredManifest, type Manifest } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, type MetaDb } from '@adminium/meta';

import { addOnInstallsStamp } from '../apps/add-on-tables.js';
import { siteEntryDefinition, type PublicAccessEntry } from '../apps/manifest-public.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { tableIdModelOf, tableOfReal, type LooseTableIdModel } from '../installs/table-id.js';
import { definitionToResource } from '../public-api/endpoint.js';
import { compileScope, type CompiledResource, type InheritedTenantConfig, type PublicScopeDocument } from '../public-api/scope.js';

/** One table a site reads: by the entry's name (its table's ref), with its real table and what it shows. */
export interface SiteTable {
  entry: string;
  tableId: string;
  resource: CompiledResource;
  /** The values of each enum column of the table, in the order the app declares them (a board's columns). */
  enums: ReadonlyMap<string, readonly string[]>;
}

/** What one installed site app's site may read. */
export interface SiteScope {
  appKey: string;
  installId: string;
  connectionId: string;
  /** The install's zone: a relative filter (`today`) is worked out on it. */
  timezone: string;
  tables: ReadonlyMap<string, SiteTable>;
}

export interface SiteScopesDeps {
  meta: MetaDb;
  /** A database's tables as its latest snapshot names them. */
  modelOf: (connectionId: string) => Promise<LooseTableIdModel | null>;
  /** A database's tables as the public API resolves them. */
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  /** The zone and currency a connection carries. */
  tenantConfigOf: (connectionId: string) => Promise<InheritedTenantConfig | undefined>;
  /** The stamp that moves whenever something installed moves; the store's own by default. */
  stamp?: () => Promise<string>;
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading a site scope never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading a site scope never reads a credential');
  },
};

/** The resource name a site entry compiles under: its table's ref, which is what a site's document names. */
function refOf(table: string): string {
  return table;
}

export function createSiteScopes(deps: SiteScopesDeps) {
  const stamp = deps.stamp ?? (() => addOnInstallsStamp(deps.meta));
  let kept: { stamp: string; scopes: Map<string, Promise<SiteScope | null>> } | null = null;

  async function build(appKey: string): Promise<SiteScope | null> {
    const rows = await manifestsRepo(deps.meta, NO_SECRETS).list();
    const row = rows.find((one) => one.row.kind === 'app' && one.row.status === 'installed' && one.row.manifestKey === appKey && one.row.connectionId !== null);
    const connectionId = row?.row.connectionId ?? null;
    if (row === undefined || connectionId === null) return null;
    const read = validateStoredManifest(row.document, { allowLocalPublisher: true });
    if (!read.ok || read.manifest.kind !== 'app') return null;
    const manifest = read.manifest as Manifest;
    const inherited = await deps.tenantConfigOf(connectionId);
    const timezone = inherited?.timezone ?? 'UTC';
    const tables = new Map<string, SiteTable>();
    const scope: SiteScope = { appKey, installId: row.row.id, connectionId, timezone, tables };
    const entries = siteKeyReserved(manifest) ? (manifest.publicAccess ?? []).filter((entry) => entry.key === SITE_KEY) : [];
    if (entries.length === 0) return scope;
    const model = await deps.modelOf(connectionId);
    const view = await deps.viewFor(connectionId);
    if (model === null || view === null) return scope;
    const snapshot = tableIdModelOf(model);
    const names = await appTablesRepo(deps.meta).realNames(connectionId, appKey);
    const found: { entry: string; tableId: string; ref: string; enums: Map<string, readonly string[]> }[] = [];
    const resources = [];
    for (const entry of entries as readonly PublicAccessEntry[]) {
      const real = names[entry.table];
      const table = real === undefined ? undefined : tableOfReal(snapshot, real);
      if (table === undefined) continue;
      let resolved: ResolvedTable;
      try {
        resolved = view.table(table.id);
      } catch {
        continue;
      }
      const ref = refOf(entry.table);
      const definition = siteEntryDefinition(manifest, entry, ref, table.id, resolved.primaryKey);
      resources.push(definitionToResource(ref, definition, ['GET'], resolved));
      const declared = manifest.requiredSchema?.tables.find((one) => one.ref === entry.table)?.columns ?? [];
      const enums = new Map(declared.flatMap((column) => (column.type === 'enum' && Array.isArray(column.enum) ? [[column.ref, [...column.enum]] as const] : [])));
      found.push({ entry: entry.table, tableId: table.id, ref, enums });
    }
    if (resources.length === 0) return scope;
    // A connection with no zone reads on UTC, as the pages do, rather than the site going dark.
    const document: PublicScopeDocument = { version: 1, side: 'customer', resources, ...(inherited?.timezone == null ? { timezone: 'UTC' } : {}) };
    const compiled = compileScope(document, (tableId) => {
      try {
        return new Set(view.table(tableId).columns.keys());
      } catch {
        return null;
      }
    }, inherited);
    for (const one of found) {
      const resource = compiled.byRef.get(one.ref);
      if (resource !== undefined) tables.set(one.entry, { entry: one.entry, tableId: one.tableId, resource, enums: one.enums });
    }
    return { ...scope, timezone: compiled.timezone };
  }

  return {
    /** What an installed site app's site may read, as it stands now; null for an app not installed here. */
    async scopeFor(appKey: string): Promise<SiteScope | null> {
      const now = await stamp();
      if (kept?.stamp !== now) kept = { stamp: now, scopes: new Map() };
      let scope = kept.scopes.get(appKey);
      if (scope === undefined) {
        scope = build(appKey);
        const holder = kept;
        holder.scopes.set(appKey, scope);
        scope.catch(() => holder.scopes.delete(appKey));
      }
      return scope;
    },
  };
}

export type SiteScopes = ReturnType<typeof createSiteScopes>;
