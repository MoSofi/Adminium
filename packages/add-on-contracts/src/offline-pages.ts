// SPDX-License-Identifier: MIT
/**
 * A PAGE THAT OPENS AGAIN WITHOUT A SIGNAL.
 *
 * ```json
 * "offline": { "reads": ["runs", "stops"], "hours": 36, "rows": 500 }
 * ```
 *
 * On an add-on's own page (`addOn.pages[]`), and with `routes` on an app's
 * staff side (`frontends[]`, `@adminium/manifest`). It says what a phone may
 * hold when the line is gone: the page's files, and the last answers of the
 * tables in `reads`, for the person signed in, until `hours` after each
 * answer. Everything else needs a connection.
 *
 *  - `reads`: the package's own tables, by their short names. What a page
 *    reads of any other table is never kept.
 *  - `hours`: 36 at most, counted from the server's last answer.
 *  - `rows`: 500 at most, all of the page's reads together.
 */
import { z } from 'zod';

/** The longest a row is kept after the server last answered it. */
export const OFFLINE_HOURS_MAX = 36;
/** The most rows a page keeps, all its reads together. */
export const OFFLINE_ROWS_MAX = 500;
/** The most tables a page keeps rows of. */
export const OFFLINE_READS_MAX = 12;

/** The word's own keys; a side adds `routes`. */
export const offlineShape = {
  reads: z
    .array(z.string().regex(/^[a-z][a-z0-9_]*$/, 'a table ref'))
    .min(1)
    .max(OFFLINE_READS_MAX)
    .refine((refs) => new Set(refs).size === refs.length, 'each table once'),
  hours: z.number().int().min(1).max(OFFLINE_HOURS_MAX),
  rows: z.number().int().min(1).max(OFFLINE_ROWS_MAX),
} as const;

export const offlinePageSchema = z.object(offlineShape).strict();
export type OfflinePage = z.infer<typeof offlinePageSchema>;
