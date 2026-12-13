// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE STATEMENTS MAIL MAKES ON A DESK'S TABLES: what a received mail is
 * matched against, and what a reply's fate writes.
 *
 * Addresses and Message-IDs are matched only by their keyed digests
 * (`keys.ts`), never as text, so no collation can make two of them one. Every
 * value is bound the engine's way. A key that is not a whole number names no
 * row of a whole-number table, rather than an error on Postgres.
 *
 * Writes run on the caller's transaction, under the ticket's lock
 * (`../locks.ts`).
 */
import { deskCore, type DeskKeptKey } from '@adminium/manifest';
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';

import type { TableDeskRule } from '../../connections/effective-schema.js';
import type { SourceDatabase } from '../../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { readInstant } from '../../crud/moments.js';
import { bindWriteValue } from '../../crud/write-values.js';

type Db = Kysely<SourceDatabase>;

/** How many merges a mail is followed through, at most: a longer chain is a loop. */
const MERGE_HOPS = 5;
/** Keys asked for at once in an `IN`. */
const KEYS_MAX = 50;

export interface DeskTicketRow {
  id: string;
  code: string | null;
  state: string;
  email: string | null;
  customerId: string | null;
  addressState: deskCore.DeskAddressState;
  mergedInto: string | null;
  epoch: number;
  assigneeId: string | null;
  teamId: string | null;
  inboxId: string | null;
  /** The personal link's code, and whether an erase stopped it for good. */
  linkCode: string | null;
  linkStopped: boolean;
  linkExpiresAt: number | null;
  /** A person marked it as spam. */
  spam: boolean;
}

export interface DeskMessageRow {
  id: string;
  ticketId: string;
  side: string;
  delivery: deskCore.DeskDelivery | null;
  messageId: string | null;
  dedupeKey: string | null;
  /** The ticket it was written on, while a merge holds it on another. */
  mergedFrom: string | null;
}

/** Where a desk's tables are: the connection, its snapshot, the word, and a database to ask. */
export interface DeskTarget {
  connectionId: string;
  view: SnapshotView;
  /** The ticket table, which carries the word. */
  tickets: ResolvedTable;
  rule: TableDeskRule;
  db: Db;
  dialect: Dialect;
}

const MESSAGE_COLUMNS = ['id', 'ticket_id', 'side', 'delivery', 'message_id', 'dedupe_key', 'merged_from'];
const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
/** A stored time as its instant, read the way the write path stores one (`crud/moments.ts`). */
const instantOf = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;
const ADDRESS_STATES = new Set<string>(deskCore.DESK_ADDRESS_STATES);
const DELIVERIES = new Set<string>(deskCore.DESK_DELIVERY_STATES);

function ticketRow(row: Row): DeskTicketRow {
  const state = String(row['address_state'] ?? '');
  return {
    id: String(row['id']),
    code: text(row['code']),
    state: String(row['state'] ?? ''),
    email: text(row['email']),
    customerId: text(row['customer_id']),
    // A ticket written before the column was filled proves nothing.
    addressState: ADDRESS_STATES.has(state) ? (state as deskCore.DeskAddressState) : 'unverified',
    mergedInto: text(row['merged_into']),
    epoch: Number(row['epoch'] ?? 0) || 0,
    assigneeId: text(row['assignee_id']),
    teamId: text(row['team_id']),
    inboxId: text(row['inbox_id']),
    linkCode: text(row['link_code']),
    linkStopped: [1, true, '1', 'true'].includes(row['link_stopped'] as never),
    linkExpiresAt: instantOf(row['link_expires_at']),
    spam: text(row['spam_at']) !== null,
  };
}

function messageRow(row: Row): DeskMessageRow {
  const delivery = String(row['delivery'] ?? '');
  return {
    id: String(row['id']),
    ticketId: String(row['ticket_id']),
    side: String(row['side'] ?? ''),
    delivery: DELIVERIES.has(delivery) ? (delivery as deskCore.DeskDelivery) : null,
    messageId: text(row['message_id']),
    dedupeKey: text(row['dedupe_key']),
    mergedFrom: text(row['merged_from']),
  };
}

export interface DeskMailRows {
  table(key: DeskKeptKey): ResolvedTable;
  ticket(id: string): Promise<DeskTicketRow | null>;
  /** The ticket a mail that names `id` lands on: followed through its merges. Null when there is none, or the chain loops. */
  landing(id: string): Promise<{ ticket: DeskTicketRow; mergedFrom: string | null } | null>;
  /** The ticket a personal link's code opens, ended or not. */
  ticketByLinkCode(code: string): Promise<DeskTicketRow | null>;
  messageById(id: string): Promise<DeskMessageRow | null>;
  /** The message a mail with this dedupe key already made. */
  messageByDedupe(key: string): Promise<DeskMessageRow | null>;
  /** The newest message stored under any of these Message-ID digests. */
  messageByKeys(keys: readonly string[]): Promise<DeskMessageRow | null>;
  /** Every message stored under these digests, newest first, at most a few. */
  messagesByKeys(keys: readonly string[]): Promise<DeskMessageRow[]>;
  /** The ticket's newest public reply by an agent. */
  latestAgentReply(ticketId: string): Promise<DeskMessageRow | null>;
  /** How many Cc's a ticket has. */
  ccCount(ticketId: string): Promise<number>;
  /** A ticket's Cc by any of an address's digests. */
  ccOf(ticketId: string, keys: readonly string[]): Promise<{ id: string; state: string } | null>;
  /** Whether an address (by its digests) is a confirmed address of a customer. */
  customerHolds(customerId: string, keys: readonly string[]): Promise<boolean>;
  /**
   * What a person said of a sender, by its address keys: `allowed` when they
   * let them always through (that wins), `spam` when mail of theirs marked as
   * spam is still held or blocked, otherwise null.
   */
  senderMark(keys: readonly string[]): Promise<'spam' | 'allowed' | null>;
  setDelivery(messageId: string, delivery: deskCore.DeskDelivery): Promise<void>;
  setAddressState(ticketId: string, state: deskCore.DeskAddressState, at: number): Promise<void>;
  setLinkExpiry(ticketId: string, expiresAt: number): Promise<void>;
  /** A new personal-link code and reply epoch; `stop` ends the personal link for good. */
  /** `keepEpoch`: the reply tokens sent before stay good (a merge, its undo). */
  rotateLinks(ticketId: string, code: string, stop: boolean, at: number, keepEpoch?: boolean): Promise<void>;
  /** A new personal-link code alone, open until `expiresAt`: the reply epoch and the confirm links stay. A stopped link stays stopped. */
  renewLink(ticketId: string, code: string, expiresAt: number): Promise<void>;
  event(input: { ticketId: string; kind: string; data: Record<string, unknown>; at: number; fromState?: string | undefined; toState?: string | undefined; by?: string | undefined }): Promise<void>;
}

export function deskMailRows(target: Pick<DeskTarget, 'view' | 'tickets' | 'rule' | 'db' | 'dialect'>): DeskMailRows {
  const { db, dialect } = target;
  const table = (key: DeskKeptKey): ResolvedTable => target.view.table(target.rule.tables[key]);
  const ref = (name: string) => db.dynamic.ref(name);
  /** A value as the column takes it; undefined when it can name no row (`x` for a whole-number key). */
  const valueFor = (of: ResolvedTable, column: string, value: unknown): unknown => {
    const found = of.columns.get(column);
    if (found === undefined || value === null || value === undefined) return value;
    if (['integer', 'bigint'].includes(found.logicalType)) return /^-?\d{1,18}$/.test(String(value)) ? Number(value) : undefined;
    if (found.textish) return String(value);
    return bindWriteValue(found, value, dialect);
  };
  const instant = (of: ResolvedTable, column: string, at: number): unknown => {
    const found = of.columns.get(column);
    return found === undefined ? new Date(at).toISOString() : bindWriteValue(found, new Date(at).toISOString(), dialect);
  };
  /** A set flag, as its column takes it: a boolean column a boolean, any other (SQLite's, an app's whole number) a 1. */
  const flagFor = (of: ResolvedTable, column: string): unknown => (dialect !== 'sqlite' && of.columns.get(column)?.logicalType === 'boolean' ? true : 1);
  const someKeys = (keys: readonly string[]): string[] => [...new Set(keys)].slice(0, KEYS_MAX);

  async function ticket(id: string): Promise<DeskTicketRow | null> {
    const pk = valueFor(target.tickets, 'id', id);
    if (pk === undefined) return null;
    const found = (await db.selectFrom(target.tickets.id as never).selectAll().where(ref('id'), '=', pk as never).limit(1).executeTakeFirst()) as Row | undefined;
    return found === undefined ? null : ticketRow(found);
  }

  async function messages(keys: readonly string[], limit: number): Promise<DeskMessageRow[]> {
    const wanted = someKeys(keys);
    if (wanted.length === 0) return [];
    const rows = (await db
      .selectFrom(table('messages').id as never)
      .select(MESSAGE_COLUMNS as never)
      .where(ref('message_id_key'), 'in', wanted as never)
      .orderBy(ref('created_at'), 'desc')
      .orderBy(ref('id'), 'desc')
      .limit(limit)
      .execute()) as Row[];
    return rows.map(messageRow);
  }

  return {
    table,
    ticket,
    async landing(id) {
      let current = await ticket(id);
      if (current === null) return null;
      const seen = new Set([current.id]);
      for (let hop = 0; current.mergedInto !== null; hop += 1) {
        if (hop >= MERGE_HOPS) return null;
        const next = await ticket(current.mergedInto);
        if (next === null || seen.has(next.id)) return null;
        seen.add(next.id);
        current = next;
      }
      return { ticket: current, mergedFrom: current.id === id ? null : id };
    },
    async ticketByLinkCode(code) {
      const found = (await db.selectFrom(target.tickets.id as never).selectAll().where(ref('link_code'), '=', code as never).limit(1).executeTakeFirst()) as Row | undefined;
      return found === undefined ? null : ticketRow(found);
    },
    async messageById(id) {
      const of = table('messages');
      const pk = valueFor(of, 'id', id);
      if (pk === undefined) return null;
      const found = (await db.selectFrom(of.id as never).select(MESSAGE_COLUMNS as never).where(ref('id'), '=', pk as never).limit(1).executeTakeFirst()) as Row | undefined;
      return found === undefined ? null : messageRow(found);
    },
    async messageByDedupe(key) {
      const of = table('messages');
      const found = (await db.selectFrom(of.id as never).select(MESSAGE_COLUMNS as never).where(ref('dedupe_key'), '=', key as never).limit(1).executeTakeFirst()) as Row | undefined;
      return found === undefined ? null : messageRow(found);
    },
    async messageByKeys(keys) {
      return (await messages(keys, 1))[0] ?? null;
    },
    messagesByKeys: (keys) => messages(keys, 10),
    async latestAgentReply(ticketId) {
      const of = table('messages');
      const id = valueFor(of, 'ticket_id', ticketId);
      if (id === undefined) return null;
      const found = (await db
        .selectFrom(of.id as never)
        .select(MESSAGE_COLUMNS as never)
        .where(ref('ticket_id'), '=', id as never)
        .where(ref('side'), '=', 'agent' as never)
        .orderBy(ref('created_at'), 'desc')
        .orderBy(ref('id'), 'desc')
        .limit(1)
        .executeTakeFirst()) as Row | undefined;
      return found === undefined ? null : messageRow(found);
    },
    async ccCount(ticketId) {
      const of = table('people');
      const id = valueFor(of, 'ticket_id', ticketId);
      if (id === undefined) return 0;
      const found = (await db.selectFrom(of.id as never).select((eb) => eb.fn.countAll().as('n')).where(ref('ticket_id'), '=', id as never).executeTakeFirst()) as Row | undefined;
      return Number(found?.['n'] ?? 0);
    },
    async ccOf(ticketId, keys) {
      const of = table('people');
      const id = valueFor(of, 'ticket_id', ticketId);
      const wanted = someKeys(keys);
      if (id === undefined || wanted.length === 0) return null;
      const found = (await db
        .selectFrom(of.id as never)
        .select(['id', 'state'] as never)
        .where(ref('ticket_id'), '=', id as never)
        .where(ref('address_key'), 'in', wanted as never)
        .limit(1)
        .executeTakeFirst()) as Row | undefined;
      return found === undefined ? null : { id: String(found['id']), state: String(found['state'] ?? 'kept') };
    },
    async customerHolds(customerId, keys) {
      const of = table('emails');
      const id = valueFor(of, 'customer_id', customerId);
      const wanted = someKeys(keys);
      if (id === undefined || wanted.length === 0) return false;
      const found = await db
        .selectFrom(of.id as never)
        .select(['id'] as never)
        .where(ref('customer_id'), '=', id as never)
        .where(ref('address_key'), 'in', wanted as never)
        .where(ref('state'), '=', 'confirmed' as never)
        .limit(1)
        .executeTakeFirst();
      return found !== undefined;
    },
    async senderMark(keys) {
      const of = table('held');
      const wanted = someKeys(keys);
      if (wanted.length === 0) return null;
      const found = (await db
        .selectFrom(of.id as never)
        .select(['state'] as never)
        .where(ref('address_key'), 'in', wanted as never)
        .where(ref('reason'), '=', 'spam' as never)
        .where(ref('state'), 'in', ['held', 'blocked', 'allowed'] as never)
        .limit(50)
        .execute()) as Row[];
      if (found.some((row) => row['state'] === 'allowed')) return 'allowed';
      return found.length > 0 ? 'spam' : null;
    },
    async setDelivery(messageId, delivery) {
      const of = table('messages');
      const id = valueFor(of, 'id', messageId);
      if (id === undefined) return;
      await db.updateTable(of.id as never).set({ delivery } as never).where(ref('id'), '=', id as never).execute();
    },
    async setAddressState(ticketId, state, at) {
      const of = target.tickets;
      const id = valueFor(of, 'id', ticketId);
      if (id === undefined) return;
      await db.updateTable(of.id as never).set({ address_state: state, updated_at: instant(of, 'updated_at', at) } as never).where(ref('id'), '=', id as never).execute();
    },
    async setLinkExpiry(ticketId, expiresAt) {
      const of = target.tickets;
      const id = valueFor(of, 'id', ticketId);
      if (id === undefined) return;
      await db.updateTable(of.id as never).set({ link_expires_at: instant(of, 'link_expires_at', expiresAt) } as never).where(ref('id'), '=', id as never).execute();
    },
    async rotateLinks(ticketId, code, stop, at, keepEpoch = false) {
      const of = target.tickets;
      const id = valueFor(of, 'id', ticketId);
      if (id === undefined) return;
      const values: Row = { link_code: code, link_expires_at: instant(of, 'link_expires_at', at), updated_at: instant(of, 'updated_at', at) };
      if (!keepEpoch) values['epoch'] = sql`coalesce(${ref('epoch')}, 0) + 1`;
      if (stop) values['link_stopped'] = flagFor(of, 'link_stopped');
      await db.updateTable(of.id as never).set(values as never).where(ref('id'), '=', id as never).execute();
    },
    async renewLink(ticketId, code, expiresAt) {
      const of = target.tickets;
      const id = valueFor(of, 'id', ticketId);
      if (id === undefined) return;
      await db.updateTable(of.id as never).set({ link_code: code, link_expires_at: instant(of, 'link_expires_at', expiresAt) } as never).where(ref('id'), '=', id as never).execute();
    },
    async event({ ticketId, kind, data, at, fromState, toState, by }) {
      const of = table('events');
      const values: Row = {
        ticket_id: valueFor(of, 'ticket_id', ticketId) ?? ticketId,
        kind,
        by_user_id: by ?? null,
        from_state: fromState ?? null,
        to_state: toState ?? null,
        data: JSON.stringify(data),
        at: instant(of, 'at', at),
      };
      await db.insertInto(of.id as never).values(values as never).execute();
    },
  };
}
