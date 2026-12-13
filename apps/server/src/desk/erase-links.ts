// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN ERASED PERSON'S TICKET LINKS END FOR GOOD. Their tickets lose their
 * address and name in the erase; the links mailed to that address must open
 * nothing after it, whoever kept the mail. So every ticket row of theirs the
 * erase wrote, and every ticket of a customer row it wrote, is given a new
 * link code and stopped (`rotateTicketLinks` with `stop`): the old code finds
 * no row, a session opened by it ends on its next request, and a confirm
 * challenge still waiting is taken back. A new link is never asked for one.
 * Each ticket's history says so (`erased`): a merge of it is never undone.
 */
import type { SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { deskDoorRows } from './door-rows.js';
import { deskReaderKey } from './mail/inbound.js';
import type { DeskLinks } from './mail/links.js';
import { deskMailRows, type DeskTarget } from './mail/rows.js';

/** One row an erase wrote: its connection, its table's id and its key as text. */
export interface ErasedRow {
  connectionId: string;
  table: string;
  key: string;
}

export interface DeskEraseLinks {
  /** Ends the links of every ticket the rows are, or belong to (a customer's). Answers how many tickets. */
  onErased(rows: readonly ErasedRow[], at: number): Promise<number>;
}

export function createDeskEraseLinks(deps: {
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  target(readerKey: string): Promise<DeskTarget | null>;
  links: Pick<DeskLinks, 'rotateTicketLinks'>;
}): DeskEraseLinks {
  return {
    async onErased(rows, at) {
      let stopped = 0;
      const connections = new Set(rows.map((row) => row.connectionId));
      for (const connectionId of connections) {
        const view = await deps.viewFor(connectionId);
        if (view === null) continue;
        const here = rows.filter((row) => row.connectionId === connectionId);
        for (const table of view.model.tables) {
          if (table.desk === undefined) continue;
          const key = deskReaderKey(connectionId, table.id);
          const target = await deps.target(key);
          if (target === null) continue;
          const tickets = new Set(here.filter((row) => row.table === target.tickets.id).map((row) => row.key));
          let customers: string | null = null;
          try {
            customers = target.view.table(target.rule.tables.customers).id;
          } catch {
            customers = null;
          }
          const ofCustomers = customers === null ? [] : here.filter((row) => row.table === customers).map((row) => row.key);
          const door = deskDoorRows(target);
          if (ofCustomers.length > 0 && target.tickets.columns.has('customer_id')) {
            for (let at0 = 0; at0 < ofCustomers.length; at0 += 500) {
              const found = (await target.db
                .selectFrom(target.tickets.id as never)
                .select('id' as never)
                .where(target.db.dynamic.ref('customer_id'), 'in', ofCustomers.slice(at0, at0 + 500).map((one) => door.bound('tickets', 'customer_id', one)) as never)
                .execute()) as Row[];
              for (const row of found) tickets.add(String(row['id']));
            }
          }
          for (const ticketId of tickets) {
            await deps.links.rotateTicketLinks({ ...target, key }, { ticketId, at, stop: true });
            await deskMailRows(target).event({ ticketId, kind: 'erased', data: {}, at });
            stopped += 1;
          }
        }
      }
      return stopped;
    },
  };
}
