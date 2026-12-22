// SPDX-License-Identifier: MIT
/**
 * Films no row holds any more, taken off the video service.
 *
 * A film is made at the service before any row names it (`POST
 * /video/uploads`, `/video/from-file`), and a row that takes another film, or
 * is deleted, says nothing to the service. Left there, each goes on counting
 * against the school's stored hours. So the daily files sweep asks, for every
 * film: does a file column still name it?
 *
 * ── NOT AT ONCE ────────────────────────────────────────────────────────────
 * A film found in no row is only marked (`unused_since`). It goes on a later
 * pass that finds the same, once `files.unattachedHours` have gone by: the
 * hours an upload nobody saved is kept. A film put back in between is
 * unmarked. The service keeps a deleted film some days itself ("recently
 * deleted"), and a film that comes back from there starts its hours again.
 *
 * ── WHEN UNSURE, KEPT ──────────────────────────────────────────────────────
 * A database that does not answer, or was never read, keeps all its films. So
 * does a film's table that is still in the database but no longer read by
 * Adminium. The film's own column is asked even when no rule or page makes it
 * a file column now (its app was removed and its tables stayed). A record on
 * legal hold keeps its films.
 */
import type { FastifyBaseLogger } from 'fastify';
import { sql, type Kysely, type SqlBool } from 'kysely';
import { auditEntityKeyPart, holdsRepo, isRowHeld, videoRepo, type MetaDb, type VideoAsset } from '@adminium/meta';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ColumnBlockReader } from '../files/column-blocks.js';
import { fileColumnsOf, type FileColumn } from '../files/named-uploads.js';
import { VideoProviderError } from './provider.js';
import type { VideoService } from './service.js';

const HOUR_MS = 3_600_000;
const PAGE = 100;

export interface UnusedFilmsDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  blocks: ColumnBlockReader;
  video: VideoService;
  logger?: FastifyBaseLogger | undefined;
}

export interface UnusedFilmsResult {
  /** Found in no row for the first time. */
  marked: number;
  /** Taken off the service. */
  removed: number;
  /** Not asked about, or not taken off: tried again the next day. */
  failed: number;
}

/** One pass over a connection: the films its rows name, each column read once. */
function filmsNamed(deps: UnusedFilmsDeps) {
  const opened = new Map<string, Promise<(film: VideoAsset) => Promise<boolean>>>();

  const open = async (connectionId: string) => {
    const read = await fileColumnsOf(deps, connectionId);
    if (read === null) throw new Error('This database was never read.');
    const { db, dialect } = await deps.manager.data(connectionId);
    const source = db as unknown as Kysely<SourceDatabase>;
    const seen = new Set<string>();
    const ids = new Set<string>();
    const ask = async ({ table, column }: FileColumn): Promise<void> => {
      const key = JSON.stringify([table.id, column]);
      if (seen.has(key)) return;
      // As text: a file column may be json (a list of files), which has no LIKE of its own.
      const asText = dialect === 'mysql' ? sql<string>`CAST(${sql.ref(column)} AS CHAR)` : sql<string>`CAST(${sql.ref(column)} AS TEXT)`;
      const rows = await source
        .selectFrom(table.id)
        .select(asText.as('film'))
        .where(sql<SqlBool>`${asText} LIKE ${'vid%'}`)
        .execute();
      for (const row of rows as { film: unknown }[]) if (typeof row.film === 'string') ids.add(row.film.trim());
      seen.add(key);
    };
    for (const one of read.columns) await ask(one);
    let real: Set<string> | null = null;

    return async (film: VideoAsset): Promise<boolean> => {
      if (ids.has(film.id)) return true;
      const own = read.view.model.tables.find((one) => auditEntityKeyPart(one.id) === film.entityTable || one.name === film.entityTable);
      if (own === undefined) {
        // Dropped with its rows, or only no longer read by Adminium? The database says.
        real ??= new Set((await source.introspection.getTables()).map((one) => one.name.toLowerCase()));
        if (real.has(film.entityTable.slice(film.entityTable.lastIndexOf('.') + 1).toLowerCase())) throw new Error(`${film.entityTable} is not read by Adminium.`);
        return false;
      }
      const table = read.view.table(own.id);
      if (!table.columns.has(film.column)) return false;
      await ask({ table, column: film.column });
      return ids.has(film.id);
    };
  };

  return async (film: VideoAsset): Promise<boolean> => {
    if (!opened.has(film.connectionId)) opened.set(film.connectionId, open(film.connectionId));
    return (await opened.get(film.connectionId)!)(film);
  };
}

/** The daily pass: mark the films in no row, and take off the service those that stayed so. */
export async function sweepUnusedFilms(deps: UnusedFilmsDeps, input: { at: number; unattachedHours: number }): Promise<UnusedFilmsResult> {
  const repo = videoRepo(deps.meta);
  const { at } = input;
  const wait = input.unattachedHours * HOUR_MS;
  const out: UnusedFilmsResult = { marked: 0, removed: 0, failed: 0 };
  // If the holds cannot be read this throws, and nothing goes today.
  const held = await holdsRepo(deps.meta).heldKeys();
  const named = filmsNamed(deps);
  const unasked = new Set<string>();
  let afterId: string | undefined;
  for (;;) {
    const films = await repo.listKept(deps.video.provider.id, at - wait, { afterId, limit: PAGE });
    for (const film of films) {
      let used: boolean;
      try {
        used = await named(film);
      } catch (error) {
        out.failed += 1;
        // Said once a database, not once a film.
        if (!unasked.has(film.connectionId)) deps.logger?.warn({ err: error, connectionId: film.connectionId }, 'could not ask whether a row holds a film; it is kept');
        unasked.add(film.connectionId);
        continue;
      }
      if (used || isRowHeld(held, film.connectionId, film.entityTable, film.entityId)) {
        if (film.unusedSince !== null) await repo.setUnusedSince(film.id, null);
        continue;
      }
      if (film.unusedSince === null) {
        await repo.setUnusedSince(film.id, at);
        out.marked += 1;
        continue;
      }
      // An hour's grace: a daily pass a minute early is still the next day's.
      if (at - film.unusedSince < wait - HOUR_MS) continue;
      try {
        await deps.video.remove(film);
        out.removed += 1;
      } catch (error) {
        out.failed += 1;
        deps.logger?.warn({ err: error, videoId: film.id }, 'the video service did not take a film away');
        // Not there at all: the rest wait for the next day.
        if (error instanceof VideoProviderError && error.status === 503) return out;
      }
    }
    if (films.length < PAGE) return out;
    afterId = films[films.length - 1]!.id;
  }
}
