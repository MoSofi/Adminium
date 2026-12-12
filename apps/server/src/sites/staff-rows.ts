// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE ENTRY'S ROWS, AS ITS EDITOR SEES THEM: what the canvas draws a data
 * element with while the person works on the site.
 *
 * Read by staff, never through the site door: no visitor's gates (the site
 * need not be published or reachable, and the setting an entry waits on is
 * not asked). But only what the entry shows: its compiled scope, the same one
 * the door reads with (`sites/scope.ts`), its mandatory filters (`where`) and
 * its columns, nothing masked shown. A page of at most {@link SITE_STAFF_ROWS_MOST}.
 */
import type { Dialect } from '@adminium/engine';

import type { SnapshotView } from '../crud/identifiers.js';
import { wallTimesAsInstants } from '../crud/instants.js';
import { runList } from '../crud/list.js';
import { mandatoryAt } from '../public-api/relative-filters.js';
import type { SiteScopes } from './scope.js';

/** The most rows one read gives the canvas. */
export const SITE_STAFF_ROWS_MOST = 50;

export interface SiteStaffRowsDeps {
  scopes: SiteScopes;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  data: (connectionId: string) => Promise<{ db: Parameters<typeof runList>[0]['db']; dialect: Dialect }>;
}

/** A row as the canvas draws it: its key as text, and the entry's columns. */
export interface SiteStaffRow {
  id: string | null;
  values: Record<string, unknown>;
}

/** The rows, or why there are none: the app or its entry's table is not applied here yet. */
export type SiteStaffRows = { state: 'rows'; rows: SiteStaffRow[] } | { state: 'unapplied' };

export function createSiteStaffRows(deps: SiteStaffRowsDeps) {
  return {
    /** The first `limit` rows of the installed app's site entry `entry` (its table's ref). */
    async rowsOf(appKey: string, entry: string, limit: number): Promise<SiteStaffRows> {
      const scope = await deps.scopes.scopeFor(appKey);
      const opened = scope?.tables.get(entry);
      if (scope === null || opened === undefined) return { state: 'unapplied' };
      const view = await deps.viewFor(scope.connectionId);
      let table;
      try {
        table = view?.table(opened.tableId);
      } catch {
        table = undefined;
      }
      if (view === null || table === undefined) return { state: 'unapplied' };
      const handle = await deps.data(scope.connectionId);
      const { resource } = opened;
      const mandatory = mandatoryAt(resource.where, table, scope.timezone);
      const shown = new Set(resource.expose);
      const result = await runList({
        db: handle.db,
        view,
        table,
        params: { limit: Math.max(1, Math.min(limit, SITE_STAFF_ROWS_MOST)), count: 'none', ...(resource.defaultOrder === null ? {} : { order: resource.defaultOrder }) },
        canReadPii: false,
        dialect: handle.dialect,
        ...(mandatory === null ? {} : { mandatory }),
        // The key too, to name each row by; only the entry's own columns go back.
        exposeColumns: [...new Set([...resource.expose, ...table.primaryKey])],
        searchColumns: [],
      });
      const key = table.primaryKey.length === 1 ? table.primaryKey[0] : undefined;
      const rows = result.data.map((raw) => {
        const row = wallTimesAsInstants(raw, table.columns, handle.dialect);
        const id = key === undefined ? null : row[key];
        return {
          id: id === null || id === undefined ? null : String(id as string | number),
          values: Object.fromEntries(Object.entries(row).filter(([column]) => shown.has(column))),
        };
      });
      return { state: 'rows', rows };
    },
  };
}

export type SiteStaffRowsReader = ReturnType<typeof createSiteStaffRows>;
