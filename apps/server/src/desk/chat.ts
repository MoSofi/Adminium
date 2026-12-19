// SPDX-License-Identifier: MIT
/**
 * A DESK'S SIDE OF A WEBSITE CHAT: a chat made into a ticket, or added to
 * one, and the chat's lines kept on it.
 *
 *  - make: a new ticket through the desk's intake (`intake.chat`): the
 *    subject and topic the person chose, what the visitor typed as their
 *    name and address (nobody's customer, out of every portal, no clock
 *    until the address is confirmed). The chat's link and its lines are
 *    written in the ticket's own transaction: neither stays without it;
 *  - add: the chat joins an open ticket the person reaches. The ticket's
 *    customer, address and mail are left exactly as they were; only the
 *    chat's lines and a line of its history are added;
 *  - the lines: every visitor, staff and automatic line of the chat is
 *    copied, staff-only, into the desk's `chatLines` table (never a public
 *    message: no portal, mail or Cc ever reads that table), once each by the
 *    chat's own message key. Later lines follow while the chat goes on, and
 *    whatever is missing is copied again when the chat closes and before the
 *    chat's own keeping sweep removes it, so the copy outlives the chat;
 *  - the link: the ticket a chat names, followed through merges to the one
 *    that survives, or gone; and whether its address is confirmed, which
 *    decides whether the chat's replies may be mailed at all.
 *
 * The chat's own rows are written by the chat's store, never here: the
 * caller hands in what it read and a `link` to run inside the transaction.
 */
import { DESK_OPEN_STATES } from '@adminium/manifest';
import { usersRepo, type MetaDb } from '@adminium/meta';
import { sql, type SqlBool } from 'kysely';

import { escapeLikeBang } from '../crud/filters.js';
import { withNamedLocks } from '../crud/capacity/locks.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { ValidationFailedError } from '../errors.js';
import { deskDoorRows, flagOf, textOf, type DeskDoorPlace, type DeskDoorRows } from './door-rows.js';
import type { DeskChatRequest, DeskIntakeVerb, DeskTicketChange } from './intake.js';
import { ticketLock } from './locks.js';
import type { DeskTarget } from './mail/rows.js';

/** A chat's line as the chat keeps it: its own key, who wrote it, its words and when. */
export interface DeskChatLine {
  id: string;
  kind: 'visitor' | 'staff' | 'automatic' | 'system';
  body: string;
  at: number;
  /**
   * A line the chat's side writes on the ticket itself: `signed-in` marks the
   * moment a website proved the visitor signed in, so the visitor's lines
   * above it read as written before sign-in. Copied, unlike every other
   * system line.
   */
  mark?: 'signed-in' | undefined;
}

/** The chat a ticket is made from or added to, as the chat's side hands it in. */
export interface DeskChatSource {
  addOn: string;
  conversationId: string;
  /**
   * The address the visitor typed, as the chat keeps it: each copied line
   * carries it, so an erase or a download follows the visitor's words to
   * whichever ticket they were added to. Null when they typed none.
   */
  address: string | null;
  /** Its lines so far, oldest first: system lines are never copied. */
  lines: readonly DeskChatLine[];
  /**
   * Links the chat to the ticket, inside the ticket's transaction, only while
   * it links to nothing: false when a colleague linked it first (nothing is
   * then kept).
   */
  link(place: DeskDoorPlace, ticketId: string): Promise<boolean>;
}

/** A ticket as the chat names it now: there (followed to the one a merge kept), or gone. */
export type DeskChatTicket =
  | {
      state: 'here';
      ticketId: string;
      code: string | null;
      subject: string;
      ticketState: string;
      addressState: string;
      /** The ticket the chat named, when a merge moved it into this one. */
      mergedFrom: string | null;
      /** How many of this chat's lines the ticket keeps. */
      lines: number;
    }
  | { state: 'gone' };

/** A colleague linked the chat first: the caller answers with their link. */
export class DeskChatLinkedAlready extends Error {
  constructor() {
    super('This chat is linked to a row already.');
  }
}

/** A refusal of an add, by why. */
export class DeskChatRefused extends Error {
  constructor(readonly reason: 'gone' | 'not-open') {
    super(reason === 'gone' ? 'That ticket is gone.' : 'That ticket is not open.');
  }
}

/** The side a chat line is kept under: the visitor's, a person's on the staff, or the automatic answers'. */
export const chatLineSide = (kind: DeskChatLine['kind']): 'visitor' | 'agent' | 'system' => (kind === 'visitor' ? 'visitor' : kind === 'staff' ? 'agent' : 'system');

/** The chat a line is copied from: its add-on, its conversation, and the address its visitor typed. */
export interface DeskChatOf {
  addOn: string;
  conversationId: string;
  address: string | null;
}

/**
 * A copied line's own key: the chat add-on, the conversation and the chat's
 * message, so a line is kept once whatever copies it, and two chat add-ons'
 * conversations of the same number never meet.
 */
export const chatLineKey = (addOn: string, conversationId: string, messageId: string): string => `${addOn}:${conversationId}:${messageId}`;

/** The key a line was copied under before keys named the add-on: read, never written. */
const legacyLineKey = (conversationId: string, messageId: string): string => `${conversationId}:${messageId}`;

/**
 * Whether a copied line's key is one of this chat's lines (`chat`: the chat
 * as a merge's moves name it, `addOn:conversation`): the whole key, add-on
 * and conversation; a line copied before keys named the add-on by its
 * conversation alone.
 */
export function chatLineOf(key: string, chat: string): boolean {
  if (key.startsWith(`${chat}:`)) return true;
  const conversation = chat.slice(chat.indexOf(':') + 1);
  return key.split(':').length === 2 && key.startsWith(`${conversation}:`);
}

/** An address as a line keeps it: trimmed, in lower case; null when there is none. */
const addressOf = (address: string | null | undefined): string | null => {
  const trimmed = (address ?? '').trim().toLowerCase();
  return trimmed.includes('@') ? trimmed : null;
};

/** The most lines one chat keeps on a ticket: a chat's own cap is far below. */
const LINES_MAX = 5000;
/** How far a merge is followed: past this the chain is broken, and the ticket is gone. */
const MERGES_MAX = 10;

/**
 * Copies the lines this ticket does not keep yet (by their key), oldest
 * first; never a system line. Answers how many were copied.
 */
export async function copyChatLines(rows: DeskDoorRows, ticketId: string, chat: DeskChatOf, lines: readonly DeskChatLine[]): Promise<number> {
  const kept = new Set((await rows.where('chatLines', { ticket_id: ticketId }, LINES_MAX)).map((row) => String(row['chat_message_id'])));
  const address = addressOf(chat.address);
  let copied = 0;
  for (const line of lines) {
    if ((line.kind === 'system' && line.mark === undefined) || line.body === '') continue;
    const key = chatLineKey(chat.addOn, chat.conversationId, line.id);
    if (kept.has(key) || kept.has(legacyLineKey(chat.conversationId, line.id))) continue;
    await rows.insert('chatLines', { ticket_id: ticketId, chat_message_id: key, side: chatLineSide(line.kind), body: line.body, address, at: rows.instant('chatLines', 'at', line.at) });
    kept.add(key);
    copied += 1;
  }
  return copied;
}

/** How many of one chat's lines a ticket keeps. */
async function linesKept(rows: DeskDoorRows, ticketId: string, addOn: string, conversationId: string): Promise<number> {
  return (await rows.where('chatLines', { ticket_id: ticketId }, LINES_MAX)).filter((row) => chatLineOf(String(row['chat_message_id']), `${addOn}:${conversationId}`)).length;
}

/** The ticket a key names, followed through merges to the one that survived; null when it is gone. */
export async function survivingTicket(rows: DeskDoorRows, ticketId: string): Promise<{ ticket: Row; mergedFrom: string | null } | null> {
  let ticket = await rows.byId('tickets', ticketId);
  let hops = 0;
  while (ticket !== null && textOf(ticket['merged_into']) !== null && hops < MERGES_MAX) {
    ticket = await rows.byId('tickets', String(ticket['merged_into']));
    hops += 1;
  }
  if (ticket === null || textOf(ticket['merged_into']) !== null) return null;
  return { ticket, mergedFrom: hops === 0 ? null : ticketId };
}

export interface DeskChatDeps {
  intake: Pick<DeskIntakeVerb, 'chat'>;
  /** What hears each ticket changed, once it has committed. Never what fails the chat's act. */
  announce?: ((change: DeskTicketChange) => Promise<void>) | undefined;
  log?: { warn(fields: Record<string, unknown>, message: string): void } | undefined;
  now?: (() => number) | undefined;
}

const placeOf = (target: DeskTarget, db = target.db): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db, dialect: target.dialect });

export function createDeskChat(deps: DeskChatDeps) {
  const now = deps.now ?? Date.now;

  async function announce(changes: readonly DeskTicketChange[]): Promise<void> {
    if (deps.announce === undefined) return;
    for (const change of changes) {
      try {
        await deps.announce(change);
      } catch (error) {
        deps.log?.warn({ err: error, ticket: change.after['id'] }, 'a desk ticket could not be announced');
      }
    }
  }

  return {
    /** A ticket made from the chat (see the header). Throws {@link DeskChatLinkedAlready} when a colleague linked it first. */
    async make(target: DeskTarget & { key: string }, source: DeskChatSource, request: Omit<DeskChatRequest, 'chat'>): Promise<{ ticketId: string; code: string | null; lines: number }> {
      let lines = 0;
      const made = await deps.intake.chat(target, { ...request, chat: { addOn: source.addOn, conversationId: source.conversationId } }, async (place, ticket) => {
        const id = String(ticket['id']);
        if (!(await source.link(place, id))) throw new DeskChatLinkedAlready();
        lines = await copyChatLines(deskDoorRows(place), id, source, source.lines);
      });
      return { ticketId: made.ticketId, code: made.code, lines };
    },

    /**
     * The chat added to an open ticket (see the header), followed through a
     * merge to the ticket that survived. Throws {@link DeskChatRefused} when
     * it is gone or no longer open, {@link DeskChatLinkedAlready} when a
     * colleague linked the chat first. `reaches` is asked of the ticket the
     * lines land on, the one a merge kept: a person who reaches the merged
     * ticket alone adds nothing to the other; a ticket they do not reach is
     * gone to them.
     */
    async add(target: DeskTarget & { key: string }, source: DeskChatSource, ticketId: string, byUserId: string | null, reaches?: ((ticketId: string) => Promise<boolean>) | undefined): Promise<{ ticketId: string; code: string | null; lines: number }> {
      const outside = deskDoorRows(placeOf(target));
      const found = await survivingTicket(outside, ticketId);
      if (found === null) throw new DeskChatRefused('gone');
      const id = String(found.ticket['id']);
      if (reaches !== undefined && !(await reaches(id))) throw new DeskChatRefused('gone');
      const at = now();
      const changes: DeskTicketChange[] = [];
      const done = await withNamedLocks(target, [ticketLock(target.connectionId, id)], async (db) => {
        const place = placeOf(target, db);
        const rows = deskDoorRows(place);
        const before = await rows.byId('tickets', id);
        if (before === null || textOf(before['merged_into']) !== null) throw new DeskChatRefused('gone');
        if (!(DESK_OPEN_STATES as readonly string[]).includes(String(before['state']))) throw new DeskChatRefused('not-open');
        if (!(await source.link(place, id))) throw new DeskChatLinkedAlready();
        const lines = await copyChatLines(rows, id, source, source.lines);
        // Who the ticket belongs to and where its mail goes stay as they were: only its history and its lines move.
        await rows.insert('events', { ticket_id: id, kind: 'chat', by_user_id: byUserId, data: { addOn: source.addOn, conversation: source.conversationId, added: true, lines }, at: rows.instant('events', 'at', at) });
        await rows.update('tickets', id, { updated_at: rows.instant('tickets', 'updated_at', at) });
        changes.push({ target, action: 'update', before, after: (await rows.byId('tickets', id)) ?? before, verb: 'chat' });
        return { ticketId: id, code: textOf(before['code']), lines };
      });
      await announce(changes);
      return done;
    },

    /**
     * The chat's lines the ticket does not keep yet, copied (a later line, a
     * close, the sweep): followed through a merge. Answers how many; 0 when
     * the ticket is gone.
     */
    async keep(target: DeskTarget, ticketId: string, chat: DeskChatOf, lines: readonly DeskChatLine[]): Promise<number> {
      const found = await survivingTicket(deskDoorRows(placeOf(target)), ticketId);
      if (found === null) return 0;
      const id = String(found.ticket['id']);
      return withNamedLocks(target, [ticketLock(target.connectionId, id)], async (db) => copyChatLines(deskDoorRows(placeOf(target, db)), id, chat, lines));
    },

    /** The ticket a chat names, as it stands now (see {@link DeskChatTicket}). */
    async ticketOf(target: DeskTarget, ticketId: string, chat: { addOn: string; conversationId: string }): Promise<DeskChatTicket> {
      const rows = deskDoorRows(placeOf(target));
      const found = await survivingTicket(rows, ticketId);
      if (found === null) return { state: 'gone' };
      const { ticket, mergedFrom } = found;
      const id = String(ticket['id']);
      return {
        state: 'here',
        ticketId: id,
        code: textOf(ticket['code']),
        subject: textOf(ticket['subject']) ?? '',
        ticketState: String(ticket['state'] ?? ''),
        addressState: String(ticket['address_state'] ?? 'unverified'),
        mergedFrom,
        lines: await linesKept(rows, id, chat.addOn, chat.conversationId),
      };
    },

    /** Whether the ticket a chat names (or the one a merge kept) has an address nobody confirmed: its chat's replies are not mailed. */
    async unconfirmed(target: DeskTarget, ticketId: string): Promise<boolean> {
      const found = await survivingTicket(deskDoorRows(placeOf(target)), ticketId);
      // A ticket gone holds no address to protect: as a chat with no ticket.
      return found !== null && String(found.ticket['address_state'] ?? 'unverified') !== 'confirmed';
    },
  };
}

export type DeskChat = ReturnType<typeof createDeskChat>;

/** One open ticket an "Add to a ticket" search finds, as the person may read it. */
export interface DeskChatCandidate {
  ticketId: string;
  code: string | null;
  subject: string;
  /** The requester's name, and their address when the person reads personal columns. */
  name: string | null;
  email: string | null;
  /** Whether the chat's typed address is the ticket's: the same words prove nothing. */
  sameAddress: boolean;
  state: string;
  teamId: string | null;
  updatedAt: string | null;
  /** The newest public message (never a note), as its words, side and time. */
  last: { side: string; body: string; at: string | null } | null;
}

/** The longest search a person types. */
export const DESK_CHAT_SEARCH_MAX = 100;
/** The most tickets one search finds. */
const CANDIDATES_MAX = 20;
/** The longest last message a preview shows. */
const PREVIEW_MAX = 400;

const isoOf = (value: unknown): string | null => readInstant(value)?.toISOString() ?? null;

/**
 * The open tickets ("open": new, open, waiting, on hold; never merged) that
 * match what the person typed, by code, subject, the requester's name or
 * their address, within the rows `refine` lets the person change. A personal
 * column is searched and shown only when `personal` (the person reads the
 * tickets' personal columns), the last message's words only when `bodies`.
 * Nothing the chat holds seeds, filters or ranks them: under two characters,
 * nothing is found.
 */
export async function searchChatTickets(
  target: DeskTarget,
  input: { query: string; personal: boolean; bodies: boolean; chatEmail: string | null; refine?: (<Q extends { where: (expression: never) => Q }>(query: Q) => Q) | undefined },
): Promise<DeskChatCandidate[]> {
  const typed = input.query.trim().slice(0, DESK_CHAT_SEARCH_MAX);
  if ([...typed].length < 2) return [];
  const { db } = target;
  const ref = (column: string) => db.dynamic.ref(column);
  const pattern = `%${escapeLikeBang(typed)}%`;
  // Case-folded, `!`-escaped: the way the records' quick search and the help search match a word.
  const matches = (column: string) => (target.dialect === 'postgres' ? sql<SqlBool>`${sql.ref(column)} ilike ${pattern} escape '!'` : sql<SqlBool>`lower(${sql.ref(column)}) like lower(${pattern}) escape '!'`);
  const shown = (column: string): boolean => target.tickets.columns.has(column) && (input.personal || target.tickets.columns.get(column)?.masked !== true);
  const columns = ['code', 'subject', 'name', 'email'].filter(shown);
  let query = db
    .selectFrom(target.tickets.id as never)
    .selectAll()
    .where(ref('state'), 'in', [...DESK_OPEN_STATES] as never)
    .where(ref('merged_into'), 'is', null)
    .where(ref('spam_at'), 'is', null)
    .where((eb) => eb.or(columns.map((column) => matches(column) as never)));
  if (input.refine !== undefined) query = input.refine(query as never) as typeof query;
  const found = (await query.orderBy(ref('updated_at'), 'desc').orderBy(ref('id'), 'desc').limit(CANDIDATES_MAX).execute()) as Row[];
  const rows = deskDoorRows(placeOf(target));
  const normal = (address: unknown): string | null => (typeof address === 'string' && address.trim() !== '' ? address.trim().toLowerCase() : null);
  const chatAddress = normal(input.chatEmail);
  const out: DeskChatCandidate[] = [];
  for (const ticket of found) {
    const id = String(ticket['id']);
    const messages = (await rows.where('messages', { ticket_id: id }, 500)).filter((message) => message['side'] === 'customer' || message['side'] === 'agent');
    const newest = messages[messages.length - 1];
    out.push({
      ticketId: id,
      code: textOf(ticket['code']),
      subject: textOf(ticket['subject']) ?? '',
      name: shown('name') ? textOf(ticket['name']) : null,
      email: shown('email') ? textOf(ticket['email']) : null,
      sameAddress: shown('email') && chatAddress !== null && chatAddress === normal(ticket['email']),
      state: String(ticket['state'] ?? ''),
      teamId: textOf(ticket['team_id']),
      updatedAt: isoOf(ticket['updated_at']),
      last: newest === undefined ? null : { side: String(newest['side']), body: input.bodies ? (textOf(newest['body']) ?? '').slice(0, PREVIEW_MAX) : '', at: isoOf(newest['created_at']) },
    });
  }
  return out;
}

/**
 * Whether this person works at the desk now: an active agent of it whose
 * account is here (not suspended or gone), as the team's next-person pick
 * reads one. Only they make a ticket from a chat or add a chat to one; a
 * role that reads tickets and answers chats is not enough.
 */
export async function isActiveDeskAgent(target: DeskTarget, meta: MetaDb, userId: string): Promise<boolean> {
  const agents = await deskDoorRows(placeOf(target)).where('agents', { user_id: userId }, 5);
  if (!agents.some((agent) => flagOf(agent['active'] ?? true))) return false;
  const user = await usersRepo(meta).findById(userId);
  return user !== null && user.status === 'active';
}

/** The desk's topics, as the "Make a ticket" dialog offers them: active ones, in their order, none chosen. */
export async function chatTopics(target: DeskTarget): Promise<{ id: string; name: string; teamId: string | null }[]> {
  const rows = deskDoorRows(placeOf(target));
  const topics = await rows.where('topics', {}, 200);
  return topics
    .filter((topic) => topic['active'] === undefined || topic['active'] === null || [true, 1, '1', 'true', 't'].includes(topic['active'] as never))
    .sort((a, b) => Number(a['position'] ?? 0) - Number(b['position'] ?? 0))
    .map((topic) => ({ id: String(topic['id']), name: textOf(topic['name']) ?? '', teamId: textOf(topic['team_id']) }));
}

/** A subject made from the chat's first words: one line, at most 120 characters, cut on a word. */
export function chatSubjectOf(first: string | null): string {
  const line = (first ?? '').replace(/\s+/g, ' ').trim();
  if (line.length <= 120) return line;
  const cut = line.slice(0, 120);
  const space = cut.lastIndexOf(' ');
  return `${(space > 60 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** Refuses an empty subject before anything is written. */
export function assertChatSubject(subject: string): string {
  const trimmed = subject.replace(/\s+/g, ' ').trim();
  if (trimmed === '') throw new ValidationFailedError('A ticket needs a subject.', { fields: { subject: 'required' } });
  return trimmed.slice(0, 300);
}
