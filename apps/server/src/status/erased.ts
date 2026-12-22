// SPDX-License-Identifier: MIT
/**
 * THE STATUS LINKS OF SOMEBODY WHO IS ERASED (`privacy/erase.ts`), or who
 * deletes their own details at an app's public door (`routes/public`).
 *
 * Both empty a person's rows in place and keep what the business has to
 * keep: the repair stays, and so would the link that was mailed about it.
 * Whoever holds that mail, or a forwarded copy, would read on. So with the
 * person go the links of their own rows, and the links of the rows a page
 * says are theirs (`person`), whoever was handed them. A page that names
 * nobody cannot say whose a row is: there every row that links to one of
 * theirs loses its link.
 *
 * Asked by the links there are, not by what is live now: a link of a page
 * that is switched off today works again when it is switched on, and one of
 * a page an update dropped would, if a later version brings the page back.
 */
import type { Kysely } from 'kysely';

import { statusLinksRepo, type MetaDb, type StatusLink } from '@adminium/meta';

import type { SourceDatabase } from '../connections/manager.js';
import { declaredStatusPages, type StatusPagesDeps } from './pages.js';

/** A row of theirs, as the erasure found it. */
export interface ErasedRow {
  connectionId: string;
  table: string;
  key: string;
}

/** More keys than this are asked for in parts: every engine limits what one statement names. */
const AT_ONCE = 400;

const parts = <T>(all: readonly T[]): T[][] => Array.from({ length: Math.ceil(all.length / AT_ONCE) }, (_, i) => all.slice(i * AT_ONCE, (i + 1) * AT_ONCE));

export interface StatusErasure {
  /** How many links would end. */
  count(rows: readonly ErasedRow[]): Promise<number>;
  /** Ends them. How many there were. */
  end(rows: readonly ErasedRow[]): Promise<number>;
}

export function createStatusErasure(deps: StatusPagesDeps & { meta: MetaDb; data: (connectionId: string) => Promise<{ db: Kysely<SourceDatabase> }> }): StatusErasure {
  const links = statusLinksRepo(deps.meta);

  async function theirs(rows: readonly ErasedRow[]): Promise<StatusLink[]> {
    const found = new Map<string, StatusLink>();
    const take = (more: readonly StatusLink[]) => more.forEach((link) => found.set(link.tokenHash, link));
    for (const connectionId of new Set(rows.map((row) => row.connectionId))) {
      const pages = await links.pagesOn(connectionId);
      if (pages.length === 0) continue;
      const keysOf = (table: string) => [...new Set(rows.filter((row) => row.connectionId === connectionId && row.table === table).map((row) => row.key))];
      for (const table of new Set(pages.map((one) => one.tableName))) for (const keys of parts(keysOf(table))) take(await links.onRows(connectionId, table, keys));
      const view = await deps.viewFor(connectionId);
      if (view === null) continue;
      const declared = await declaredStatusPages(deps, connectionId);
      for (const { installId, page: id, tableName } of pages) {
        const page = declared.find((one) => one.installId === installId && one.page.id === id && one.table.id === tableName)?.page;
        // A page that is gone names nobody either; its links open nothing, so one too many is no loss.
        const pk = view.linkTable(tableName)?.primaryKey[0];
        for (const relation of view.model.relations) {
          const via = relation.from.columns[0];
          if (relation.through !== null || relation.from.tableId !== tableName || relation.from.columns.length !== 1 || via === undefined) continue;
          if (page?.person !== undefined && page.person !== via) continue;
          const persons = keysOf(relation.to.tableId);
          if (persons.length === 0) continue;
          // A link kept from when a row was theirs opens nothing, and still names them.
          for (const keys of parts(persons)) take(await links.ofPersons({ installId, page: id }, keys));
          if (pk === undefined) continue;
          const { db } = await deps.data(connectionId);
          for (const keys of parts(persons)) {
            const held = (await db.selectFrom(tableName as never).select(pk as never).where(via as never, 'in', keys as never).execute()) as Record<string, unknown>[];
            for (const some of parts(held.map((row) => String(row[pk])))) take(await links.ofRows({ installId, page: id }, some));
          }
        }
      }
    }
    return [...found.values()];
  }

  return {
    count: async (rows) => (await theirs(rows)).length,
    end: async (rows) => {
      let ended = 0;
      // By row, not by hash: one renewed in the moment between is theirs too.
      for (const { installId, page, rowKey } of await theirs(rows)) if (await links.end({ installId, page, rowKey })) ended += 1;
      return ended;
    },
  };
}
