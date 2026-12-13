// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S CUSTOMERS, AS ITS SCREENS LIST THEM. One page of the people who
 * wrote in, the most recent real contact first: the latest message on one of
 * their tickets that a customer or an agent wrote (a system line, a note or a
 * change of state is no contact), never when their row last changed. Somebody
 * nobody has spoken with yet comes last, by name. An erased customer is not
 * listed: their row is kept for the ticket codes, not to be found.
 *
 * `q` finds a customer by name, by any of their addresses (the main one and
 * the ones confirmed beside it) or by phone where the app keeps one: each
 * only where the reader sees it, so a search never tells what a column they
 * see masked or hidden holds. The second addresses are searched only for a
 * reader of their table, within their reach of it. `open` counts their New,
 * Open, Waiting and On hold tickets the reader reaches, never a merged one or
 * one marked as spam: an agent sees how many of theirs are waiting, not the
 * other teams'. The latest contact, likewise, is on a ticket they reach.
 */
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely, type RawBuilder } from 'kysely';

import type { TableDeskRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { maskRow, type Row } from '../crud/mask.js';
import type { RowTest } from '../crud/row-limit.js';
import { textOf, wholeOf } from './door-rows.js';

/** The states a customer still waits in. */
export const DESK_OPEN_STATES = ['new', 'open', 'waiting', 'on_hold'] as const;

export interface CustomerListPlace {
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  view: SnapshotView;
  tickets: ResolvedTable;
  rule: TableDeskRule;
  /** The reader's row test on the ticket table, for `open` and the latest contact. */
  ticketTest: RowTest | null;
  /** …and on the customers table, for who is listed. */
  customerTest: RowTest | null;
  /** Whether the reader sees the customers' personal columns unmasked. */
  unmasked: boolean;
  /** The customers table as the reader's role shows it (a column it hides is secret there); the whole table when left out. */
  shown?: ResolvedTable | undefined;
  /** The second addresses, when the reader reads their table: as their role shows it, their reach of it, and whether they see it unmasked. */
  emails?: { shown: ResolvedTable; test: RowTest | null; unmasked: boolean } | null | undefined;
}

export interface CustomerLine {
  id: string;
  name: string | null;
  address: string | null;
  lastContactAt: string | null;
  open: number;
}

export interface CustomerPage {
  total: number;
  lines: CustomerLine[];
}

const asText = (dialect: Dialect, value: RawBuilder<unknown> | ReturnType<typeof sql.ref>): RawBuilder<unknown> => (dialect === 'mysql' ? sql`cast(${value} as char)` : sql`cast(${value} as text)`);

/** An instant as each engine hands one back, as ISO text. */
function isoOf(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const at = value instanceof Date ? value.getTime() : Date.parse(typeof value === 'string' && !/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? `${value.replace(' ', 'T')}Z` : String(value));
  return Number.isFinite(at) ? new Date(at).toISOString() : null;
}

/** `%…%` with the pattern's own wildcards taken literally. */
const likeOf = (words: string): string => `%${words.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export async function readCustomerPage(place: CustomerListPlace, input: { q?: string | undefined; offset: number; limit: number }): Promise<CustomerPage> {
  const { db, dialect, view, tickets, rule } = place;
  const customers = view.table(rule.tables.customers);
  const messages = view.table(rule.tables.messages);
  const shown = place.shown ?? customers;
  const has = (table: ResolvedTable, column: string) => table.columns.has(column);
  /** A column the reader may search by: there, not hidden from them, and not masked unless they see it whole. */
  const searchable = (table: ResolvedTable, column: string, unmasked: boolean): boolean => {
    const found = table.columns.get(column);
    return found !== undefined && !found.secret && (!found.masked || unmasked);
  };

  // Who is listed: not erased, within the reader's reach of the customers table, matching the search.
  let listed = db.selectFrom(`${customers.id} as c` as never).select(['c.id', 'c.name', 'c.email', ...(has(customers, 'phone') ? ['c.phone'] : [])] as never);
  if (has(customers, 'erased_at')) listed = listed.where(sql`c.erased_at is null` as never);
  if (place.customerTest !== null) {
    await place.customerTest.prepare?.(db as never);
    listed = listed.where(place.customerTest(db as never, 'c') as never);
  }
  const words = (input.q ?? '').trim();
  if (words !== '') {
    const like = likeOf(words);
    const escape = dialect === 'mysql' ? sql`` : sql` escape '\\'`;
    const matches: RawBuilder<unknown>[] = [];
    if (searchable(shown, 'name', place.unmasked)) matches.push(sql`lower(c.name) like ${like}${escape}`);
    if (searchable(shown, 'email', place.unmasked)) matches.push(sql`lower(c.email) like ${like}${escape}`);
    if (searchable(shown, 'phone', place.unmasked)) {
      const digits = words.replace(/[\s()-]/g, '');
      if (digits !== '') matches.push(sql`replace(replace(c.phone, ' ', ''), '-', '') like ${likeOf(digits)}${escape}`);
    }
    const emails = place.emails ?? null;
    if (emails !== null && has(emails.shown, 'customer_id') && searchable(emails.shown, 'address', emails.unmasked)) {
      const same = emails.shown.columns.get('customer_id')?.logicalType === customers.columns.get('id')?.logicalType;
      const join = same ? sql`e.customer_id = c.id` : sql`${asText(dialect, sql.ref('e.customer_id'))} = ${asText(dialect, sql.ref('c.id'))}`;
      let reached = sql``;
      if (emails.test !== null) {
        await emails.test.prepare?.(db as never);
        reached = sql` and ${emails.test(db as never, 'e') as never}`;
      }
      matches.push(sql`exists (select 1 from ${sql.table(emails.shown.id)} as e where ${join} and lower(e.address) like ${like}${escape}${reached})`);
    }
    // Nothing they may search by: nobody is found by it.
    listed = listed.where(matches.length === 0 ? (sql`1 = 0` as never) : (sql`(${sql.join(matches, sql` or `)})` as never));
  }
  const found = (await listed.execute()) as Row[];
  if (found.length === 0) return { total: 0, lines: [] };

  // Each customer's latest contact, by the ticket their message is on.
  const linked = messages.columns.get('ticket_id')?.logicalType === tickets.columns.get('id')?.logicalType;
  const onTicket = linked ? sql`m.ticket_id = t.id` : sql`${asText(dialect, sql.ref('m.ticket_id'))} = ${asText(dialect, sql.ref('t.id'))}`;
  // Only on a ticket the reader reaches: when another team last spoke with them is that team's.
  let reached = sql``;
  if (place.ticketTest !== null) {
    await place.ticketTest.prepare?.(db as never);
    reached = sql` and ${place.ticketTest(db as never, 't') as never}`;
  }
  const contacts = (
    await sql<Row>`select t.customer_id as customer, max(m.created_at) as last from ${sql.table(messages.id)} as m inner join ${sql.table(tickets.id)} as t on ${onTicket} where m.side in ('customer', 'agent') and t.customer_id is not null${reached} group by t.customer_id`.execute(db)
  ).rows;
  const last = new Map(contacts.map((row) => [String(row['customer']), isoOf(row['last'])]));

  const sorted = found
    .map((row) => ({ row, at: last.get(String(row['id'])) ?? null }))
    .sort((a, b) => (a.at === null ? 1 : 0) - (b.at === null ? 1 : 0) || (b.at ?? '').localeCompare(a.at ?? '') || (textOf(a.row['name']) ?? '').localeCompare(textOf(b.row['name']) ?? '') || String(a.row['id']).localeCompare(String(b.row['id'])));
  const page = sorted.slice(input.offset, input.offset + input.limit);

  // Their open tickets the reader reaches, for this page alone.
  const open = new Map<string, number>();
  if (page.length > 0) {
    const keys = page.map(({ row }) => String(row['id']));
    let counted = db
      .selectFrom(`${tickets.id} as t` as never)
      .select([sql`t.customer_id`.as('customer'), sql`count(*)`.as('n')] as never)
      .where(sql`t.merged_into is null and t.state in (${sql.join([...DESK_OPEN_STATES])}) and ${asText(dialect, sql.ref('t.customer_id'))} in (${sql.join(keys)})` as never)
      .groupBy(sql`t.customer_id` as never);
    if (has(tickets, 'spam_at')) counted = counted.where(sql`t.spam_at is null` as never);
    if (place.ticketTest !== null) {
      await place.ticketTest.prepare?.(db as never);
      counted = counted.where(place.ticketTest(db as never, 't') as never);
    }
    for (const row of (await counted.execute()) as Row[]) open.set(String(row['customer']), wholeOf(row['n'], 0));
  }

  return {
    total: sorted.length,
    lines: page.map(({ row, at }) => {
      const read = maskRow(row, shown, place.unmasked);
      return { id: String(row['id']), name: textOf(read['name']), address: textOf(read['email']), lastContactAt: at, open: open.get(String(row['id'])) ?? 0 };
    }),
  };
}
