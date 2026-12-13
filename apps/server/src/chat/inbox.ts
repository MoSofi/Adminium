// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A CHAT'S INBOX, READ ON THE SERVER: which conversations a filter shows, in
 * what order, a page at a time, and how many each filter holds, within the
 * rows the person's role reaches.
 *
 *  - waiting for a person: nobody has taken them, oldest waiting first (by
 *    the last "asked" or "handed over" line, else when the chat started);
 *  - mine: the ones the person holds, newest first;
 *  - all: every chat, newest first.
 *
 * A search matches the visitor's name and address only for someone who reads
 * the conversations' personal columns, and the messages' words only for
 * someone who reads the messages' personal columns: a search never tells
 * what a mask hides. The answer is the conversations' keys in order; the page
 * reads the rows through the records API, masked as every read is.
 */
import { sql, type SelectQueryBuilder, type SqlBool } from 'kysely';

import { escapeLikeBang } from '../crud/filters.js';
import type { LiveChat } from './catalog.js';

export type ChatInboxFilter = 'waiting' | 'mine' | 'all';

/** The most conversations one page of the inbox holds. */
export const CHAT_INBOX_PAGE_MAX = 100;
/** The longest search a person types. */
export const CHAT_INBOX_SEARCH_MAX = 100;

export interface ChatInboxInput {
  filter: ChatInboxFilter;
  query: string;
  /** The signed-in person: what "mine" means. */
  me: string;
  /** The person reads the conversations' personal columns (name, address). */
  personal: boolean;
  /** The person reads the messages' words. */
  bodies: boolean;
  /** The rows of the conversations the person's role reaches. */
  refine?: (<Q extends { where: (expression: never) => Q }>(query: Q) => Q) | undefined;
  page: number;
  pageSize: number;
}

export interface ChatInboxPage {
  /** The conversations' keys, in the filter's order. */
  ids: string[];
  /** How many match the filter and the search. */
  total: number;
  hasMore: boolean;
  /** How many each filter holds, before any search. */
  counts: Record<ChatInboxFilter, number>;
}

type AnyQuery = SelectQueryBuilder<Record<string, Record<string, unknown>>, string, Record<string, unknown>>;

/** One page of a chat's inbox (see the header). */
export async function readChatInbox(chat: Pick<LiveChat, 'db' | 'dialect' | 'conversations' | 'messages'>, input: ChatInboxInput): Promise<ChatInboxPage> {
  const db = chat.db;
  const { table, pk } = chat.conversations;
  const messages = chat.messages.table;
  const own = (column: string) => sql.ref(`${table.name}.${column}`);
  const typed = input.query.trim().slice(0, CHAT_INBOX_SEARCH_MAX);
  const pattern = `%${escapeLikeBang(typed)}%`;
  const matches = (column: ReturnType<typeof sql.ref>) => (chat.dialect === 'postgres' ? sql<SqlBool>`${column} ilike ${pattern} escape '!'` : sql<SqlBool>`lower(${column}) like lower(${pattern}) escape '!'`);

  const base = (): AnyQuery => {
    let query = db.selectFrom(table.id as never) as unknown as AnyQuery;
    if (input.refine !== undefined) query = input.refine(query as never) as AnyQuery;
    return query;
  };
  const filtered = (query: AnyQuery, filter: ChatInboxFilter): AnyQuery => {
    if (filter === 'waiting') return query.where(own('state') as never, '=', 'waiting' as never);
    if (filter === 'mine') return query.where(own('taken_by') as never, '=', input.me as never);
    return query;
  };
  const searched = (query: AnyQuery): AnyQuery => {
    if ([...typed].length < 2) return query;
    const ors: ReturnType<typeof sql<SqlBool>>[] = [];
    if (input.personal) for (const column of ['name', 'email']) if (table.columns.has(column)) ors.push(matches(own(column)));
    if (input.bodies) {
      ors.push(sql<SqlBool>`exists (select 1 from ${sql.table(messages.id)} where ${sql.ref(`${messages.name}.conversation_id`)} = ${own(pk)} and ${matches(sql.ref(`${messages.name}.body`))})`);
    }
    // Nothing the person may search by: nothing is found.
    if (ors.length === 0) return query.where(sql<SqlBool>`1 = 0` as never);
    return query.where(sql<SqlBool>`(${sql.join(ors, sql` or `)})` as never);
  };
  const count = async (query: AnyQuery): Promise<number> => Number(((await query.select(sql<unknown>`count(*)`.as('n') as never).executeTakeFirst()) as { n?: unknown } | undefined)?.n ?? 0);

  const counts: Record<ChatInboxFilter, number> = {
    waiting: await count(filtered(base(), 'waiting')),
    mine: await count(filtered(base(), 'mine')),
    all: await count(base()),
  };
  const matching = (): AnyQuery => searched(filtered(base(), input.filter));
  const total = [...typed].length < 2 ? counts[input.filter] : await count(matching());

  const size = Math.max(1, Math.min(CHAT_INBOX_PAGE_MAX, Math.floor(input.pageSize)));
  const offset = (Math.max(1, Math.floor(input.page)) - 1) * size;
  let ordered = matching().select(own(pk).as('key') as never);
  if (input.filter === 'waiting') {
    const since = sql`coalesce((select max(${sql.ref(`${messages.name}.sent_at`)}) from ${sql.table(messages.id)} where ${sql.ref(`${messages.name}.conversation_id`)} = ${own(pk)} and ${sql.ref(`${messages.name}.kind`)} = 'system' and ${sql.ref(`${messages.name}.event`)} in ('asked', 'handed-over')), ${own('started_at')})`;
    ordered = ordered.orderBy(since as never, 'asc').orderBy(own(pk) as never, 'asc');
  } else {
    ordered = ordered.orderBy(own('last_message_at') as never, 'desc').orderBy(own(pk) as never, 'desc');
  }
  const rows = (await ordered.limit(size + 1).offset(offset).execute()) as { key: unknown }[];
  return { ids: rows.slice(0, size).map((row) => String(row.key)), total, hasMore: rows.length > size, counts };
}
