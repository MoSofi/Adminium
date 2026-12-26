// SPDX-License-Identifier: MIT
/**
 * WHAT A DESK DOES BY ITSELF TO A SAMPLE TICKET, told to the sample lists.
 *
 * Only the desk door writes a ticket and the tables its word keeps, past the
 * write service, so "Remove sample data" would take every line the desk wrote
 * on a sample ticket for a record of the owner's (a target told at risk, a
 * request closed after its days, the question a day after it was solved), and
 * keep the ticket with everything it hangs on. So whatever the desk does with
 * nobody's hand in it goes through here: what it moved of the ticket is
 * recorded again, and what it wrote under it is entered in the ticket's own
 * lists (`apps/sample-ledger.ts` `ownWrite`). A real ticket costs one look.
 *
 * What a person did, staff or customer, is never put through here: it keeps
 * the ticket.
 */
import { DESK_KEPT_KEYS, type DeskKeptKey } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';

import { hashRow, ledgersListing, listRuleMadeRow, ownWrite, safeJson, sampleKeyOf, sampleKeysOf, sampleListsNaming, samplePksOf, type OwnRows, type SampleList } from '../apps/sample-ledger.js';
import { withNamedLocks } from '../crud/capacity/locks.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { deskDoorRows, textOf, type DeskDoorPlace } from './door-rows.js';
import { ticketLock } from './locks.js';
import { eventData } from './trusted.js';

/** The kept tables whose rows are a ticket's: each names it by `ticket_id`. */
const PARTS: readonly DeskKeptKey[] = DESK_KEPT_KEYS.filter((key) => key !== 'held' && key !== 'customers' && key !== 'emails' && key !== 'mergeMoves');

const listsOf = (meta: MetaDb, place: DeskDoorPlace, ticketId: string): Promise<SampleList[]> =>
  sampleListsNaming(meta, place.db, place.connectionId, place.tickets, { [place.tickets.primaryKey[0] ?? 'id']: ticketId }).catch(() => []);

/** The ticket and every row under it. */
function rowsOf(place: DeskDoorPlace, ticketId: string, lists: readonly SampleList[], only?: Partial<Record<'tickets' | DeskKeptKey, readonly string[]>>): OwnRows[] {
  const rows = deskDoorRows(place);
  const id = keyOfTicket(place.tickets, ticketId);
  const setOf = (name: 'tickets' | DeskKeptKey) => (only === undefined ? undefined : new Set(only[name] ?? []));
  return [
    { table: place.tickets, where: { column: 'id', values: [id] }, set: setOf('tickets') },
    // Messages come before what may name one.
    ...PARTS.filter((name) => rows.has(name, 'ticket_id')).map((name): OwnRows => ({ table: rows.table(name), where: { column: 'ticket_id', values: [id] }, set: setOf(name), makes: lists })),
  ];
}

const keyOfTicket = (tickets: ResolvedTable, id: string): unknown => (['integer', 'bigint'].includes(tickets.columns.get('id')?.logicalType ?? '') && /^-?\d{1,18}$/.test(id) ? Number(id) : id);

/** One write of the desk's own to a ticket, in one transaction under the ticket's name. */
export async function byItself<T>(meta: MetaDb, place: DeskDoorPlace, ticketId: string, run: (db: DeskDoorPlace['db']) => Promise<T>): Promise<T> {
  const locked = (work: (db: DeskDoorPlace['db']) => Promise<T>) => withNamedLocks(place, [ticketLock(place.connectionId, ticketId)], work);
  const lists = await listsOf(meta, place, ticketId);
  if (lists.length === 0) return locked(run);
  return ownWrite(meta, place, rowsOf(place, ticketId, lists), (around) => locked((db) => around(db, () => run(db))));
}

/** Why the desk itself moved a ticket on, or handed it back: a customer's words and a person's have reasons of their own. */
const OWN_WHYS: ReadonlySet<unknown> = new Set(['closed-after', 'unconfirmed', 'left']);

/** Whether a line of history nobody's name is on is the desk's own doing. Any other may be a customer's. */
function ownLine(event: Row): boolean {
  if (textOf(event['by_user_id']) !== null) return false;
  const data = eventData(event['data']);
  return event['kind'] === 'clock' ? data['told'] === 'at-risk' : ['state', 'assigned'].includes(String(event['kind'])) && OWN_WHYS.has(data['why']);
}

/**
 * The desk's own lines on sample tickets that no list names: a server from
 * before {@link byItself} wrote them, or one that stopped between a line and
 * its entry. Entered before a removal looks. A line that may be somebody's
 * stays out, and keeps its ticket.
 */
export async function enterOwnLines(meta: MetaDb, at: Pick<DeskDoorPlace, 'connectionId' | 'view' | 'db' | 'dialect'>): Promise<number> {
  let entered = 0;
  for (const model of at.view.model.tables) {
    const rule = model.desk;
    if (rule === undefined) continue;
    const place: DeskDoorPlace = { ...at, tickets: at.view.table(model.id), rule };
    const rows = deskDoorRows(place);
    const tickets = [...(await samplePksOf(meta, at.db, at.connectionId, place.tickets)).values()].map((key) => key['id']);
    if (tickets.length === 0) continue;
    for (const [name, own] of [
      ['messages', (row: Row) => row['side'] === 'system'],
      ['events', ownLine],
    ] as const) {
      const table = rows.table(name);
      const listed = await sampleKeysOf(meta, at.db, at.connectionId, table);
      for (let from = 0; from < tickets.length; from += 500) {
        const found = (await at.db.selectFrom(table.id as never).selectAll().where(at.db.dynamic.ref('ticket_id'), 'in', tickets.slice(from, from + 500) as never).orderBy(at.db.dynamic.ref('id')).execute()) as Row[];
        for (const row of found) {
          if (!own(row) || listed.has(sampleKeyOf(table, row) ?? '')) continue;
          const lists = await listsOf(meta, place, String(row['ticket_id']));
          entered += await listRuleMadeRow(meta, { ...at, table }, { id: row['id'] }, lists, Date.now());
        }
      }
    }
  }
  return entered;
}

/** What handing a desk's own message to the mail queue moves: how it went (and why it was held), and the personal link the mail carries. */
const HANDED = { messages: ['delivery', 'body'], tickets: ['link_code', 'link_expires_at'] } as const;

/** A message handed over with nobody asking: its own statements, each under its own lock. */
export async function handedOver<T>(meta: MetaDb, place: DeskDoorPlace, ticketId: string, run: () => Promise<T>): Promise<T> {
  const lists = await listsOf(meta, place, ticketId);
  if (lists.length === 0) return run();
  const about = rowsOf(place, ticketId, [], HANDED).filter((rows) => (rows.set?.size ?? 0) > 0);
  return ownWrite(meta, place, about, (around) => around(place.db, run));
}

/** Whether a stored row is on a sample list with one column still as it was written down there. */
async function asSampled(meta: MetaDb, place: DeskDoorPlace, table: ResolvedTable, row: Row, column: string): Promise<boolean> {
  const now = hashRow({ [column]: row[column] }, table).colHashes[column];
  return (await ledgersListing(meta, place.db, place.connectionId, table, { id: row['id'] })).some((entry) => {
    const recorded = (safeJson(entry.colHashes) as Record<string, string> | null)?.[column];
    return recorded === undefined || recorded === now;
  });
}

/**
 * Whether a ticket's address is one the sample brought: the ticket's own, as
 * its list has it, or its customer's (a ticket split off a sample one is on no
 * list). The desk's own mail is never sent to it, as no app's outbox sends
 * about a sample row. An address that is anybody's since is written to.
 */
export async function sampleAddress(meta: MetaDb, place: DeskDoorPlace, ticket: Row): Promise<boolean> {
  if (await asSampled(meta, place, place.tickets, ticket, 'email')) return true;
  const customer = textOf(ticket['customer_id']);
  const address = textOf(ticket['email'])?.toLowerCase();
  if (customer === null || address === undefined) return false;
  const rows = deskDoorRows(place);
  const same = (row: Row | null, column: string): row is Row => row !== null && textOf(row[column])?.toLowerCase() === address;
  const known = await rows.byId('customers', customer);
  if (same(known, 'email') && (await asSampled(meta, place, rows.table('customers'), known, 'email'))) return true;
  for (const one of await rows.where('emails', { customer_id: customer })) if (same(one, 'address') && (await asSampled(meta, place, rows.table('emails'), one, 'address'))) return true;
  return false;
}
