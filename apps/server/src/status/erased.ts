// SPDX-License-Identifier: MIT
/**
 * THE STATUS LINKS OF SOMEBODY WHO IS ERASED (`privacy/erase.ts`).
 *
 * The erasure empties a person's rows in place and keeps what the business
 * has to keep: the repair stays, and so would the link that was mailed about
 * it. Whoever holds that mail, or a forwarded copy, would read on. So with
 * the person go the links of their own rows, and the links of the rows a
 * page says are theirs (`person`), whoever was handed them.
 *
 * Asked by what the manifests declare, not by what is live now: a link of a
 * page that is switched off today works again when it is switched on.
 */
import { statusLinksRepo, type MetaDb, type StatusLink } from '@adminium/meta';

import type { ConnectionManager } from '../connections/manager.js';
import { referenced } from '../outbox/recipient.js';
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

export function createStatusErasure(deps: StatusPagesDeps & { meta: MetaDb; data: (connectionId: string) => ReturnType<ConnectionManager['data']> }): StatusErasure {
  const links = statusLinksRepo(deps.meta);

  async function theirs(rows: readonly ErasedRow[]): Promise<StatusLink[]> {
    const found = new Map<string, StatusLink>();
    const take = (more: readonly StatusLink[]) => more.forEach((link) => found.set(link.tokenHash, link));
    for (const connectionId of new Set(rows.map((row) => row.connectionId))) {
      const keysOf = (table: string) => [...new Set(rows.filter((row) => row.connectionId === connectionId && row.table === table).map((row) => row.key))];
      for (const { installId, page, view, table } of await declaredStatusPages(deps, connectionId)) {
        for (const keys of parts(keysOf(table.id))) take(await links.ofRows({ installId, page: page.id }, keys));
        const people = page.person === undefined ? undefined : referenced(view, table.id, page.person);
        const persons = people === undefined ? [] : keysOf(people);
        if (persons.length === 0) continue;
        const { db } = await deps.data(connectionId);
        const pk = table.primaryKey[0]!;
        for (const keys of parts(persons)) {
          // A link kept from when a row was theirs opens nothing, and still names them.
          take(await links.ofPersons({ installId, page: page.id }, keys));
          const held = (await db.selectFrom(table.id as never).select(pk as never).where(page.person as never, 'in', keys as never).execute()) as Record<string, unknown>[];
          for (const some of parts(held.map((row) => String(row[pk])))) take(await links.ofRows({ installId, page: page.id }, some));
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
