// SPDX-License-Identifier: MIT
/**
 * THE PAGES OF A PACKAGE THAT OPEN WITHOUT A SIGNAL (`offline`).
 *
 * An add-on says it on a page of its own; an app says it on its staff side,
 * with the routes it is for:
 *
 * ```json
 * "frontends": [{ "side": "staff", "kind": "spa", "offline": { "routes": ["/my-tours"], "reads": ["departures"], "hours": 36, "rows": 500 } }]
 * ```
 *
 * A route covers itself and what lies below it (`/my-tours/42`). Every other
 * route of the side needs a connection.
 *
 * What may never be on a phone is refused here: a table whose rows leave the
 * database by one logged read alone (`special`, `readLog`), and one only the
 * people its rows belong to may see (`private`).
 */
import { offlineShape, type OfflinePage } from '@adminium/add-on-contracts';
import { z } from 'zod';

import { SIDE_PATH_MESSAGE, isSidePath } from './rail.js';
import type { ReferenceIssue } from './refs.js';

export { OFFLINE_HOURS_MAX, OFFLINE_READS_MAX, OFFLINE_ROWS_MAX, offlinePageSchema, type OfflinePage } from '@adminium/add-on-contracts';

/** The most routes of a side that open without a signal. */
export const OFFLINE_ROUTES_MAX = 8;

export const offlineSideSchema = z
  .object({
    routes: z
      .array(z.string().refine(isSidePath, SIDE_PATH_MESSAGE))
      .min(1)
      .max(OFFLINE_ROUTES_MAX)
      .refine((routes) => new Set(routes).size === routes.length, 'each route once'),
    ...offlineShape,
  })
  .strict();
export type OfflineSide = z.infer<typeof offlineSideSchema>;

interface OfflineTable {
  ref: string;
  special?: unknown;
  private?: unknown;
  readLog?: unknown;
}

/** Whether a path of a side is one of the word's routes, or below one. */
export function isOfflineRoute(routes: readonly string[], path: string): boolean {
  return routes.some((route) => path === route || path.startsWith(`${route}/`));
}

function readIssues(word: OfflinePage, tables: ReadonlyMap<string, OfflineTable>, path: (string | number)[]): ReferenceIssue[] {
  return word.reads.flatMap((ref, r) => {
    const at = [...path, 'offline', 'reads', r];
    const table = tables.get(ref);
    if (table === undefined) return [{ path: at, message: `there is no table "${ref}" here: a page keeps rows of its own package's tables only` }];
    if (table.special !== undefined) return [{ path: at, message: `"${ref}" is special: its rows are read one at a time, on the record, and are never kept on a phone` }];
    if (table.private !== undefined) return [{ path: at, message: `"${ref}" is private: its rows are never kept on a phone` }];
    if (table.readLog !== undefined) return [{ path: at, message: `"${ref}" keeps a log of who read it: a copy on a phone would be read without one, so it is never kept there` }];
    return [];
  });
}

/** What is wrong with an app's `frontends[].offline`. */
export function offlineSideIssues(m: { frontends?: readonly { side: string; offline?: OfflineSide | undefined }[] | undefined; requiredSchema: { tables: readonly OfflineTable[] } }): ReferenceIssue[] {
  const tables = new Map(m.requiredSchema.tables.map((table) => [table.ref, table] as const));
  return (m.frontends ?? []).flatMap((frontend, f) => {
    if (frontend.offline === undefined) return [];
    if (frontend.side !== 'staff') return [{ path: ['frontends', f, 'offline'], message: 'only the staff side opens without a signal: what it keeps is a signed-in person\'s' }];
    return readIssues(frontend.offline, tables, ['frontends', f]);
  });
}

/** What is wrong with an add-on's `addOn.pages[].offline`. */
export function offlinePageIssues(m: { addOn: { hostApi?: number | undefined; pages?: readonly { offline?: OfflinePage | undefined }[] | undefined }; requiredSchema?: { tables: readonly OfflineTable[] } | undefined }): ReferenceIssue[] {
  const tables = new Map((m.requiredSchema?.tables ?? []).map((table) => [table.ref, table] as const));
  return (m.addOn.pages ?? []).flatMap((page, p) => {
    if (page.offline === undefined) return [];
    const path = ['addOn', 'pages', p];
    // The rows are kept by the data kit's own hook: a page built without the kit would keep nothing.
    if (m.addOn.hostApi !== 2) return [{ path: [...path, 'offline'], message: 'a page that opens without a signal keeps its rows with the data kit: the add-on declares "hostApi": 2' }];
    return readIssues(page.offline, tables, path);
  });
}
