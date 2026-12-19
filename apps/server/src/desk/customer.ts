// SPDX-License-Identifier: MIT
/**
 * THE DESK'S CUSTOMER SIDE: what a customer may read and do of their own
 * requests, through the public door (`routes/public/desk.ts`). Two people may
 * ask, and the door says which:
 *
 *   customer   signed in by the emailed link on the desk's customers table:
 *              every request of theirs that is in their requests
 *              (`portal_open`), newest first
 *   link       a request's personal link (its hidden code, emailed only to a
 *              proved address): that one request
 *
 * Every read is the server's, of the columns written here and nothing more:
 * the state the customer sees (`customer_state`: On hold reads as Open), never
 * `state`; the public thread (`side` customer or agent), never a note, a held
 * mail, a chat line or a Cc; an agent by their desk name. A request that is
 * not theirs, merged into another, or not in their requests is the one
 * answer: not there.
 *
 * What they do goes through the door, one transaction each: a reply (the
 * intake's `reply`, which may open a follow-up), "This is solved", and "Open
 * it again" within the reopen window. A request typed into the web form goes
 * to the intake's `form`: a guest's waits for its confirm press, whose link is
 * mailed by the desk's mail ({@link DeskCustomerDoor.joinConfirmMail}).
 *
 * Another service's request comes through the trusted door ({@link
 * DeskCustomerDoor.trusted}), sent by a key with the desk's `intake` right:
 * for a person it signed in (worked at once, their customer confirmed, the
 * "received" mail sent), or for a guest (exactly the web form's guest: a
 * confirm mail under the customer side's key). It answers only whether it was
 * written, whether it waits for its press, and its code once it does not.
 *
 * A form or a reply may bring files the customer sent first (`web-files.ts`):
 * named by their upload ids, written as the message's files rows, refused
 * (`files`) when one is not theirs to name. A file of the thread is found
 * for its download only through a message the thread shows.
 */
import { domainToASCII } from 'node:url';

import { LOCALES } from '@adminium/i18n';
import { DESK_CUSTOMER_STATES, DESK_TICKET_COLUMNS } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';

import { withNamedLocks } from '../crud/capacity/locks.js';
import { tableRulesFor } from '../crud/column-rules.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { AppError, ValidationFailedError } from '../errors.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { deskCustomerKeyOf } from './customer-key.js';
import { deskDoorRows, flagOf, textOf, wholeOf, type DeskDoorPlace, type DeskDoorRows } from './door-rows.js';
import type { DeskIntakeVerb, DeskTicketChange } from './intake.js';
import { ticketLock } from './locks.js';
import type { DeskLinks } from './mail/links.js';
import type { DeskTarget } from './mail/rows.js';
import { DeskMoveRefusedError, moveTicketState, solvedAtOf } from './state.js';
import { eventData, trustedDigest, trustedFactsNote, trustedRetryKey, type DeskTrustedFacts, type DeskTrustedProof } from './trusted.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The reopen window when the desk's settings row says none. */
const REOPEN_DAYS = 7;
/** At most this many requests in one list, newest first. */
export const DESK_REQUESTS_MOST = 100;
/** At most this many messages of one thread; a longer one shows its newest. */
export const DESK_THREAD_MOST = 500;
/** The languages a request may be written in, when the ticket table holds them as text. */
const LANGUAGES: readonly string[] = LOCALES.map((locale) => locale.tag);
/** The most columns of its own a web form may fill on a request. */
export const DESK_FORM_COLUMNS_MOST = 8;

/** Who asks: a customer signed in, or the holder of one request's personal link. */
export type DeskAsker = { kind: 'customer'; customerId: string } | { kind: 'link'; ticketId: string };

/** One request as its customer sees it. */
export interface DeskRequestLine {
  id: string;
  code: string | null;
  subject: string;
  /** The state the customer sees: On hold reads as Open. */
  state: string;
  topicId: string | null;
  /** The product the request is about, by its id in the app's products, when the ticket table holds one. */
  productId: string | null;
  language: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  solvedAt: string | null;
  closedAt: string | null;
  /** The code of the request this one follows up, only when that one is theirs too. */
  followsUp: string | null;
  /** Until when a reply (or "Open it again") reopens it, while it is solved. */
  reopenUntil: string | null;
  /** "This is solved" is offered: it is new, open or waiting, as the customer sees it. */
  canSolve: boolean;
  /** A reply opens a follow-up rather than joining it: it is closed, or solved past its window. */
  replyFollowsUp: boolean;
}

export interface DeskThreadFile {
  id: string;
  messageId: string | null;
  /** The stored file, downloaded through the public door's own file route. */
  fileId: string | null;
  name: string | null;
  type: string | null;
  size: number | null;
  scanned: string | null;
}

export interface DeskThreadMessage {
  id: string;
  side: 'customer' | 'agent';
  /** The agent's desk name; null for the customer's own. */
  author: string | null;
  body: string;
  at: string | null;
  files: DeskThreadFile[];
}

export interface DeskThread {
  request: DeskRequestLine;
  messages: DeskThreadMessage[];
}

/** A request typed into the web form, as the public door hands it on. */
export interface DeskFormInput {
  subject: string;
  body: string;
  name: string | null;
  /** A guest's typed address; a signed-in customer's own sign-in address is used instead. */
  email: string | null;
  topicId: string | null;
  columns: Readonly<Record<string, string | number | boolean | null>>;
  language: string | null;
  retryKey: string;
  /** The files sent with it, by the ids the desk's file route answered. */
  files?: readonly string[] | undefined;
}

/** A request another service sends through the trusted door, as the route hands it on. */
export interface DeskTrustedInput {
  /** The caller's own id for it: a repeat writes nothing more. */
  eventId: string;
  proof: DeskTrustedProof;
  email: string;
  name: string | null;
  subject: string;
  body: string;
  topicId: string | null;
  language: string | null;
  facts: DeskTrustedFacts | null;
  /** A guest's waiting request: its confirm mail sent again, by the same event. */
  resend: boolean;
}

export type DeskTrustedOutcome =
  | { ok: true; created: boolean; waitsForConfirm: boolean; code: string | null; /** For the audit alone: the route never answers it. */ ticketId: string }
  | { ok: false; reason: 'mail' | 'topic' | 'language' | 'address' | 'event' };

export type DeskFormOutcome =
  | { ok: true; code: string | null; ticketId: string; created: boolean; waitsForConfirm: boolean }
  | { ok: false; reason: 'off' | 'mail' | 'topic' | 'column' | 'language' | 'address' | 'files' };

/** The confirm mail of a guest's request: its words and sending are the desk's mail. */
export type DeskConfirmMail = (input: { target: DeskTarget & { key: string }; ticketId: string; token: string; keyId: string; at: number }) => Promise<void>;

export type DeskVerbOutcome<T> = { ok: true; value: T } | { ok: false; reason: 'gone' | 'state' | 'files' };

/** A file of the asker's request, as its row names it: the stored file, and the row it belongs to. */
export interface DeskRequestFile {
  fileId: string;
  /** The files row, by its id: the stored file is that row's own. */
  rowId: string;
  /** The desk's word on the file: `infected` is never served. */
  scanned: string | null;
}

export interface DeskCustomerDoorDeps {
  meta: MetaDb;
  intake: Pick<DeskIntakeVerb, 'form' | 'reply'>;
  links: Pick<DeskLinks, 'startConfirm' | 'rotateTicketLinks' | 'countTrusted'>;
  /** The key a trusted request's digest is made under (`trusted.ts` `trustedDigestKey`). */
  digestKey: Buffer;
  /** The key the desk's customer side is served under (`customer-key.ts`); null while it has none. */
  customerKey?: ((target: DeskTarget) => Promise<string | null>) | undefined;
  /** Whether an address is one of the desk's own: a request is never taken from it. */
  ownAddress(address: string): Promise<boolean>;
  /** Whether this desk can mail its customers now (a sender that works, and an address for its links): a guest's request needs its confirm mail. */
  mailReady(target: DeskTarget): Promise<boolean>;
  announce?: ((change: DeskTicketChange) => Promise<void>) | undefined;
  log?: { warn(fields: Record<string, unknown>, message: string): void } | undefined;
  now?: (() => number) | undefined;
}

export interface DeskCustomerDoor {
  requests(target: DeskTarget, asker: DeskAsker): Promise<DeskRequestLine[]>;
  /** One request and its public thread, by its code; null when it is not theirs to read. */
  request(target: DeskTarget, asker: DeskAsker, code: string): Promise<DeskThread | null>;
  reply(target: DeskTarget & { key: string }, asker: DeskAsker, code: string, input: { body: string; retryKey: string; files?: readonly string[] | undefined }): Promise<DeskVerbOutcome<{ code: string | null; followsUp: string | null; created: boolean }>>;
  /** One file of a public message of the asker's request, by its files row; null when it is not theirs to download. */
  file(target: DeskTarget, asker: DeskAsker, code: string, fileRowId: string): Promise<DeskRequestFile | null>;
  solve(target: DeskTarget & { key: string }, asker: DeskAsker, code: string): Promise<DeskVerbOutcome<{ state: string }>>;
  reopen(target: DeskTarget & { key: string }, asker: DeskAsker, code: string): Promise<DeskVerbOutcome<{ state: string }>>;
  /** A web form's request: a signed-in customer's (`customerId`) is worked at once; a guest's waits for its confirm press. */
  form(target: DeskTarget & { key: string }, input: DeskFormInput, who: { customerId: string | null; keyId: string }): Promise<DeskFormOutcome>;
  /** A guest's confirm mail sent again, by the form's own retry key: to the address on the request, never another. */
  confirmAgain(target: DeskTarget & { key: string }, retryKey: string, keyId: string): Promise<void>;
  /** A guest's waiting request taken back ("Wrong address?"), by the form's own retry key: closed, its confirm links ended. */
  withdraw(target: DeskTarget & { key: string }, retryKey: string): Promise<boolean>;
  /** The mail a guest's confirm link goes out in joins here; until then a guest's request is refused before it is written. */
  joinConfirmMail(send: DeskConfirmMail): void;
  /**
   * A request through the trusted door (see the header), by the key that sent
   * it. A day's number past is a {@link DeskTrustedLimitError}.
   */
  trusted(target: DeskTarget & { key: string }, input: DeskTrustedInput, who: { apiKeyId: string; label: string }): Promise<DeskTrustedOutcome>;
  /** Whether the trusted door would take each kind of request now: a signed-in person's needs the customer side's key; a guest's, its confirm mail too. */
  trustedReady(target: DeskTarget): Promise<{ signedIn: boolean; guest: boolean }>;
}

/** A message's files refused by the intake: one named is not one sent for it, or no longer waiting. */
/**
 * A typed address as one bare address, lower case, or null when it is not
 * one: a name around it (`Ana <ana@x>`), a list (`a@x, b@x`), a quoted part
 * or a comment is refused, never read for whichever address it seems to hold;
 * so is a character nobody sees. Its domain is the one the DNS spells
 * (punycode), so an address has one spelling to count and to match.
 */
export function bareAddressOf(typed: string): string | null {
  // Its compatibility form first: a full-width or styled letter is the letter it looks like.
  const folded = typed.normalize('NFKC');
  // Nothing a reader cannot see: printable ASCII and the letters, marks and digits of any script, and no other character
  // (a zero-width space, a direction mark), so one mailbox is never two addresses to a count.
  if (/[^\x20-\x7E\p{L}\p{M}\p{N}]/u.test(folded)) return null;
  const normal = normaliseAddress(folded);
  if (/[<>,;:"()[\]\\]/.test(normal)) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normal)) return null;
  // The domain as the DNS spells it: `bücher.de` and `xn--bcher-kva.de` are one domain.
  const at = normal.lastIndexOf('@');
  const domain = domainToASCII(normal.slice(at + 1));
  const bare = `${normal.slice(0, at)}@${domain}`;
  return domain === '' || bare.length > 254 ? null : bare;
}

const filesRefused = (error: unknown): boolean => error instanceof ValidationFailedError && (error.details as { reason?: unknown } | undefined)?.reason === 'DESK_FILES';

const placeOf = (target: DeskTarget, db = target.db): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db, dialect: target.dialect });

/** A stored time, as ISO text; null when empty. */
const isoOf = (value: unknown): string | null => readInstant(value)?.toISOString() ?? null;

/** A whole number, or null. */
function wholeOrNull(value: unknown): number | null {
  const number = wholeOf(value, Number.NaN);
  return Number.isFinite(number) ? number : null;
}

/** The ticket's columns a form may fill: the app's own, never one the desk keeps, decides or numbers. */
function formColumnOk(rows: DeskDoorRows, target: DeskTarget, column: string): boolean {
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(column) || column in DESK_TICKET_COLUMNS) return false;
  const resolved = target.tickets.columns.get(column);
  if (resolved === undefined || resolved.isPrimaryKey || resolved.secret === true) return false;
  const rules = tableRulesFor({ view: target.view, table: target.tickets });
  if ((rules?.codes ?? []).some((code) => code.column === column) || (rules?.sequences ?? []).some((one) => one.column === column)) return false;
  // A column Adminium works out (a formula, a number's format) is never typed by a stranger.
  const effective = target.tickets.table.columns.find((one) => one.name === column);
  if (effective === undefined || [effective.formula, effective.format, effective.stamp, effective.rollup, effective.sequence, effective.code, effective.copy, effective.perNight].some((rule) => rule !== undefined)) return false;
  return rows.has('tickets', column);
}

export function createDeskCustomerDoor(deps: DeskCustomerDoorDeps): DeskCustomerDoor {
  const now = deps.now ?? Date.now;
  let confirmMail: DeskConfirmMail | null = null;
  const customerKey = deps.customerKey ?? ((target: DeskTarget) => deskCustomerKeyOf(deps.meta, target));

  /** Where a trusted request with this retry key landed, and what was sent the first time. */
  interface TrustedLanded {
    /** The request it opened, by the first message's own record of it, wherever a merge took the message since. */
    openedId: string;
    /** That request as it stands; null when it is gone. */
    ticket: Row | null;
    /** Merged into another, or gone: its code is not this caller's to be told any more. */
    moved: boolean;
    /** The digest its first history line keeps; null once an erase emptied it, or the line is gone. */
    digest: string | null;
  }

  async function trustedLanded(rows: DeskDoorRows, retryKey: string): Promise<TrustedLanded | null> {
    const [message] = await rows.where('messages', { retry_key: retryKey }, 1);
    if (message === undefined) return null;
    // A merge moves the message and keeps where it came from (`merged_from`): the request it opened is that one.
    const openedId = textOf(message['merged_from']) ?? String(message['ticket_id']);
    const ticket = await rows.byId('tickets', openedId);
    const [created] = await rows.where('events', { ticket_id: openedId, kind: 'created' }, 1);
    const data = eventData(created?.['data']);
    const moved = ticket === null || textOf(ticket['merged_into']) !== null || String(message['ticket_id']) !== openedId;
    return { openedId, ticket, moved, digest: data['via'] === 'intake' && typeof data['digest'] === 'string' ? data['digest'] : null };
  }

  /** The answer of a trusted request, from the ticket as it stands: its code only once it no longer waits for its press, and never once it moved. */
  function trustedAnswer(landed: TrustedLanded, created: boolean): DeskTrustedOutcome {
    const { ticket } = landed;
    if (ticket === null || landed.moved) return { ok: true, created, waitsForConfirm: false, code: null, ticketId: landed.openedId };
    const waits = ticket['address_state'] === 'pending';
    return { ok: true, created, waitsForConfirm: waits, code: waits ? null : textOf(ticket['code']), ticketId: String(ticket['id']) };
  }

  async function announce(changes: readonly DeskTicketChange[]): Promise<void> {
    for (const change of changes) {
      try {
        await deps.announce?.(change);
      } catch (error) {
        deps.log?.warn({ err: error, ticket: change.after['id'] }, 'a desk ticket could not be announced');
      }
    }
  }

  const settingsOf = async (rows: DeskDoorRows): Promise<Row | null> => (await rows.where('settings', {}, 1))[0] ?? null;

  /** Whether a ticket row is one the asker reaches: in their requests, and theirs. */
  function reaches(ticket: Row, asker: DeskAsker): boolean {
    if (!flagOf(ticket['portal_open']) || textOf(ticket['merged_into']) !== null || ticket['address_state'] !== 'confirmed') return false;
    return asker.kind === 'customer' ? textOf(ticket['customer_id']) === asker.customerId : String(ticket['id']) === asker.ticketId;
  }

  /** The asker's request by its code, or null. */
  async function theirs(rows: DeskDoorRows, asker: DeskAsker, code: string): Promise<Row | null> {
    if (code.length === 0 || code.length > 64) return null;
    const [ticket] = await rows.where('tickets', { code }, 1);
    return ticket !== undefined && reaches(ticket, asker) ? ticket : null;
  }

  async function lineOf(rows: DeskDoorRows, ticket: Row, reopenDays: number, at: number): Promise<DeskRequestLine> {
    const state = String(ticket['customer_state'] ?? '');
    const solvedAt = solvedAtOf(ticket);
    const reopenUntil = ticket['state'] === 'solved' && solvedAt !== null ? solvedAt + Math.max(0, reopenDays) * DAY_MS : null;
    // The request this one follows up, named only when it is theirs too.
    let followsUp: string | null = null;
    const earlier = textOf(ticket['follow_up_of']);
    if (earlier !== null) {
      const found = await rows.byId('tickets', earlier);
      const ownerOf = textOf(ticket['customer_id']);
      if (found !== null && ownerOf !== null && textOf(found['customer_id']) === ownerOf && flagOf(found['portal_open'])) followsUp = textOf(found['code']);
    }
    return {
      id: String(ticket['id']),
      code: textOf(ticket['code']),
      subject: String(ticket['subject'] ?? ''),
      state: (DESK_CUSTOMER_STATES as readonly string[]).includes(state) ? state : 'open',
      topicId: textOf(ticket['topic_id']),
      productId: rows.has('tickets', 'product_id') ? textOf(ticket['product_id']) : null,
      language: textOf(ticket['language']),
      createdAt: isoOf(ticket['created_at']),
      updatedAt: isoOf(ticket['updated_at']),
      solvedAt: isoOf(ticket['solved_at']),
      closedAt: isoOf(ticket['closed_at']),
      followsUp,
      reopenUntil: reopenUntil === null ? null : new Date(reopenUntil).toISOString(),
      canSolve: ['new', 'open', 'waiting'].includes(state),
      replyFollowsUp: ticket['state'] === 'closed' || (reopenUntil !== null && at > reopenUntil),
    };
  }

  /** A state move the customer asks for, under the ticket's lock. */
  async function customerMove(target: DeskTarget & { key: string }, asker: DeskAsker, code: string, decide: (ticket: Row, reopenDays: number, at: number) => 'open' | 'solved' | null, why: string): Promise<DeskVerbOutcome<{ state: string }>> {
    const outside = deskDoorRows(placeOf(target));
    const found = await theirs(outside, asker, code);
    if (found === null) return { ok: false, reason: 'gone' };
    const reopenDays = wholeOf((await settingsOf(outside))?.['reopen_days'], REOPEN_DAYS);
    const id = String(found['id']);
    const changes: DeskTicketChange[] = [];
    const outcome = await withNamedLocks(target, [ticketLock(target.connectionId, id)], async (db): Promise<DeskVerbOutcome<{ state: string }>> => {
      const place = placeOf(target, db);
      const ticket = await deskDoorRows(place).byId('tickets', id);
      if (ticket === null || !reaches(ticket, asker)) return { ok: false, reason: 'gone' };
      const at = now();
      const to = decide(ticket, reopenDays, at);
      if (to === null) return { ok: false, reason: 'state' };
      try {
        const moved = await moveTicketState(place, id, to, { by: null, why, at });
        if (moved.moved) changes.push({ target, action: 'update', before: moved.before, after: moved.after, verb: 'portal' });
        return { ok: true, value: { state: String(moved.after['customer_state'] ?? to) } };
      } catch (error) {
        if (error instanceof DeskMoveRefusedError) return { ok: false, reason: 'state' };
        throw error;
      }
    });
    await announce(changes);
    return outcome;
  }

  return {
    async requests(target, asker) {
      const rows = deskDoorRows(placeOf(target));
      const reopenDays = wholeOf((await settingsOf(rows))?.['reopen_days'], REOPEN_DAYS);
      const at = now();
      if (asker.kind === 'link') {
        const ticket = await rows.byId('tickets', asker.ticketId);
        return ticket !== null && reaches(ticket, asker) ? [await lineOf(rows, ticket, reopenDays, at)] : [];
      }
      const { db } = target;
      const ref = (column: string) => db.dynamic.ref(column);
      const key = rows.bound('tickets', 'customer_id', asker.customerId);
      if (key === null || key === undefined) return [];
      const found = (await db
        .selectFrom(target.tickets.id as never)
        .selectAll()
        .where(ref('customer_id'), '=', key as never)
        .where(ref('portal_open'), '=', rows.bound('tickets', 'portal_open', true) as never)
        .where(ref('merged_into'), 'is', null)
        .orderBy(ref('updated_at'), 'desc')
        .orderBy(ref('id'), 'desc')
        .limit(DESK_REQUESTS_MOST)
        .execute()) as Row[];
      const out: DeskRequestLine[] = [];
      for (const ticket of found) if (reaches(ticket, asker)) out.push(await lineOf(rows, ticket, reopenDays, at));
      return out;
    },

    async request(target, asker, code) {
      const rows = deskDoorRows(placeOf(target));
      const ticket = await theirs(rows, asker, code);
      if (ticket === null) return null;
      const reopenDays = wholeOf((await settingsOf(rows))?.['reopen_days'], REOPEN_DAYS);
      const id = String(ticket['id']);
      const { db } = target;
      const ref = (column: string) => db.dynamic.ref(column);
      const ticketKey = rows.bound('messages', 'ticket_id', id);
      const messages = (await db
        .selectFrom(rows.table('messages').id as never)
        .select(['id', 'side', 'author_id', 'body', 'created_at'] as never)
        .where(ref('ticket_id'), '=', ticketKey as never)
        .where(ref('side'), 'in', ['customer', 'agent'] as never)
        .orderBy(ref('created_at'), 'desc')
        .orderBy(ref('id'), 'desc')
        .limit(DESK_THREAD_MOST)
        .execute()) as Row[];
      messages.reverse();
      const files = (await db
        .selectFrom(rows.table('files').id as never)
        .select(['id', 'message_id', 'file_id', 'name', 'type', 'size', 'scanned'] as never)
        .where(ref('ticket_id'), '=', rows.bound('files', 'ticket_id', id) as never)
        .orderBy(ref('id'))
        .limit(DESK_THREAD_MOST)
        .execute()) as Row[];
      const authors = new Map<string, string | null>();
      for (const message of messages) {
        const author = textOf(message['author_id']);
        if (message['side'] !== 'agent' || author === null || authors.has(author)) continue;
        authors.set(author, textOf((await rows.byId('agents', author))?.['name']));
      }
      const byMessage = new Map<string, DeskThreadFile[]>();
      for (const file of files) {
        const message = textOf(file['message_id']);
        const entry: DeskThreadFile = { id: String(file['id']), messageId: message, fileId: textOf(file['file_id']), name: textOf(file['name']), type: textOf(file['type']), size: wholeOrNull(file['size']), scanned: textOf(file['scanned']) };
        const list = byMessage.get(message ?? '') ?? [];
        list.push(entry);
        byMessage.set(message ?? '', list);
      }
      return {
        request: await lineOf(rows, ticket, reopenDays, now()),
        messages: messages.map((message) => {
          const side = message['side'] === 'agent' ? 'agent' : 'customer';
          const author = textOf(message['author_id']);
          return { id: String(message['id']), side, author: side === 'agent' && author !== null ? (authors.get(author) ?? null) : null, body: String(message['body'] ?? ''), at: isoOf(message['created_at']), files: byMessage.get(String(message['id'])) ?? [] };
        }),
      };
    },

    async reply(target, asker, code, input) {
      const outside = deskDoorRows(placeOf(target));
      const ticket = await theirs(outside, asker, code);
      if (ticket === null) return { ok: false, reason: 'gone' };
      let replied;
      try {
        replied = await deps.intake.reply(target, { ticketId: String(ticket['id']), body: input.body, retryKey: input.retryKey, files: input.files ?? [] });
      } catch (error) {
        if (filesRefused(error)) return { ok: false, reason: 'files' };
        throw error;
      }
      const followed = replied.followUpOf === null ? null : textOf((await outside.byId('tickets', replied.followUpOf))?.['code']);
      return { ok: true, value: { code: replied.code, followsUp: followed, created: replied.created } };
    },

    async file(target, asker, code, fileRowId) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(fileRowId)) return null;
      const rows = deskDoorRows(placeOf(target));
      const ticket = await theirs(rows, asker, code);
      if (ticket === null) return null;
      const file = await rows.byId('files', fileRowId);
      if (file === null || textOf(file['ticket_id']) !== String(ticket['id']) || file['scanned'] === 'infected') return null;
      // Only a file of a message the thread shows: never one of a note.
      const messageId = textOf(file['message_id']);
      const message = messageId === null ? null : await rows.byId('messages', messageId);
      if (message === null || textOf(message['ticket_id']) !== String(ticket['id']) || (message['side'] !== 'customer' && message['side'] !== 'agent')) return null;
      const fileId = textOf(file['file_id']);
      return fileId === null ? null : { fileId, rowId: String(file['id']), scanned: textOf(file['scanned']) };
    },

    solve: (target, asker, code) =>
      customerMove(target, asker, code, (ticket) => (['new', 'open', 'waiting', 'on_hold'].includes(String(ticket['state'])) ? 'solved' : null), 'customer-solved'),

    reopen: (target, asker, code) =>
      customerMove(
        target,
        asker,
        code,
        (ticket, reopenDays, at) => {
          const solvedAt = solvedAtOf(ticket);
          return ticket['state'] === 'solved' && solvedAt !== null && at <= solvedAt + Math.max(0, reopenDays) * DAY_MS ? 'open' : null;
        },
        'customer-reopened',
      ),

    async form(target, input, who) {
      const rows = deskDoorRows(placeOf(target));
      const settings = await settingsOf(rows);
      if (settings !== null && settings['web_form_on'] !== undefined && settings['web_form_on'] !== null && !flagOf(settings['web_form_on'])) return { ok: false, reason: 'off' };
      // The topic: one of the desk's, and, where the app says so, active and public.
      if (input.topicId !== null) {
        const topic = await rows.byId('topics', input.topicId);
        if (topic === null || (topic['active'] !== undefined && topic['active'] !== null && !flagOf(topic['active'])) || (topic['public'] !== undefined && topic['public'] !== null && !flagOf(topic['public']))) return { ok: false, reason: 'topic' };
      }
      const entries = Object.entries(input.columns);
      if (entries.length > DESK_FORM_COLUMNS_MOST || entries.some(([column]) => !formColumnOk(rows, target, column))) return { ok: false, reason: 'column' };
      // A closed list: the browser names a language, and decides nothing else by it.
      if (input.language !== null && !LANGUAGES.includes(input.language)) return { ok: false, reason: 'language' };
      let address: string | null;
      let customerId: string | null = who.customerId;
      let name = input.name;
      if (customerId !== null) {
        // A signed-in customer writes from their own sign-in address, whatever was typed.
        const customer = await rows.byId('customers', customerId);
        address = textOf(customer?.['email']);
        if (customer === null || address === null) customerId = null;
        name ??= textOf(customer?.['name']);
      } else address = input.email;
      const normal = address === null ? null : bareAddressOf(address);
      if (normal === null || (await deps.ownAddress(normal))) return { ok: false, reason: 'address' };
      const guest = customerId === null;
      // A guest's request is worked only once they press the link mailed to them: no mail, no request.
      if (guest && (confirmMail === null || !(await deps.mailReady(target)))) return { ok: false, reason: 'mail' };
      let made;
      try {
        made = await deps.intake.form(target, {
          subject: input.subject,
          body: input.body,
          name,
          email: normal,
          topicId: input.topicId,
          columns: Object.fromEntries(entries),
          language: input.language,
          customerId,
          retryKey: input.retryKey,
          files: input.files ?? [],
        });
      } catch (error) {
        if (error instanceof ValidationFailedError && (error.details as { reason?: unknown } | undefined)?.reason === 'DESK_FORM_OFF') return { ok: false, reason: 'off' };
        if (filesRefused(error)) return { ok: false, reason: 'files' };
        throw error;
      }
      if (guest && made.created) await sendConfirm(target, made.ticketId, who.keyId);
      return { ok: true, code: made.code, ticketId: made.ticketId, created: made.created, waitsForConfirm: guest };
    },

    async confirmAgain(target, retryKey, keyId) {
      const rows = deskDoorRows(placeOf(target));
      const [message] = await rows.where('messages', { retry_key: retryKey }, 1);
      if (message === undefined) return;
      const ticket = await rows.byId('tickets', String(message['ticket_id']));
      // Only a request still waiting on its press, and only to the address on it.
      if (ticket === null || ticket['address_state'] !== 'pending' || !['new'].includes(String(ticket['state']))) return;
      await sendConfirm(target, String(ticket['id']), keyId);
    },

    async withdraw(target, retryKey) {
      const outside = deskDoorRows(placeOf(target));
      const [message] = await outside.where('messages', { retry_key: retryKey }, 1);
      if (message === undefined) return false;
      const id = String(message['ticket_id']);
      const changes: DeskTicketChange[] = [];
      const at = now();
      const withdrawn = await withNamedLocks(target, [ticketLock(target.connectionId, id)], async (db) => {
        const place = placeOf(target, db);
        const ticket = await deskDoorRows(place).byId('tickets', id);
        if (ticket === null || ticket['address_state'] !== 'pending' || ticket['state'] !== 'new') return false;
        const moved = await moveTicketState(place, id, 'closed', { by: null, why: 'withdrawn', at });
        if (moved.moved) changes.push({ target, action: 'update', before: moved.before, after: moved.after, verb: 'portal' });
        return moved.moved;
      });
      // Its confirm links end with it: a press after "Wrong address?" proves nothing.
      if (withdrawn) await deps.links.rotateTicketLinks(target, { ticketId: id, at, stop: true });
      await announce(changes);
      return withdrawn;
    },

    joinConfirmMail(send) {
      confirmMail = send;
    },

    async trustedReady(target) {
      const keyed = (await customerKey(target)) !== null;
      return { signedIn: keyed, guest: keyed && confirmMail !== null && (await deps.mailReady(target)) };
    },

    async trusted(target, input, who) {
      const rows = deskDoorRows(placeOf(target));
      const email = bareAddressOf(input.email);
      if (email === null || (await deps.ownAddress(email))) return { ok: false, reason: 'address' };
      const name = input.name ?? null;
      const proven = input.proof === 'signed-in';
      const facts = proven ? input.facts : null;
      const retryKey = trustedRetryKey(who.apiKeyId, input.eventId);
      const digest = trustedDigest(deps.digestKey, { proof: input.proof, email, name, subject: input.subject, body: input.body, topicId: input.topicId, language: input.language, facts });
      const keyId = await customerKey(target);

      /** A repeat of an event: the first answer, when it carried the same words; a guest's confirm mail again when asked. */
      const repeated = async (landed: TrustedLanded): Promise<DeskTrustedOutcome> => {
        // A request merged away or gone is answered as written, with no code: what it carried may since be another's.
        if (landed.moved && (landed.digest === null || landed.digest === digest)) return trustedAnswer(landed, false);
        if (landed.digest !== digest) return { ok: false, reason: 'event' };
        const { ticket } = landed;
        if (input.resend && ticket !== null && ticket['address_state'] === 'pending' && ticket['state'] === 'new' && keyId !== null) await sendConfirm(target, String(ticket['id']), keyId);
        return trustedAnswer(landed, false);
      };
      const before = await trustedLanded(rows, retryKey);
      if (before !== null) return repeated(before);

      // The topic: one of the desk's, active; a trusted caller may name one the public form does not offer.
      if (input.topicId !== null) {
        const topic = await rows.byId('topics', input.topicId);
        if (topic === null || (topic['active'] !== undefined && topic['active'] !== null && !flagOf(topic['active']))) return { ok: false, reason: 'topic' };
      }
      if (input.language !== null && !LANGUAGES.includes(input.language)) return { ok: false, reason: 'language' };
      // No customer side, no confirm: a guest's request could never be worked, and a signed-in one has no page to go to.
      if (keyId === null) return { ok: false, reason: 'mail' };
      if (!proven && (confirmMail === null || !(await deps.mailReady(target)))) return { ok: false, reason: 'mail' };
      const at = now();
      const count = () => deps.links.countTrusted({ keyId, apiKeyId: who.apiKeyId, address: proven ? email : null, retryKey, at });

      const made = await deps.intake.form(target, {
        subject: input.subject,
        body: input.body,
        name,
        email,
        topicId: input.topicId,
        language: input.language,
        customerId: null,
        retryKey,
        trusted: { proven, apiKeyId: who.apiKeyId, label: who.label, proof: input.proof, digest, facts: facts === null ? null : trustedFactsNote(who.label, facts), count },
      });
      const landed = await trustedLanded(rows, retryKey);
      // Another call with the same event wrote it first: answered as a repeat is. Gone since: written, and no code.
      if (landed === null) return { ok: true, created: made.created, waitsForConfirm: false, code: null, ticketId: made.ticketId };
      if (!made.created) return repeated(landed);
      if (!proven) await sendConfirm(target, made.ticketId, keyId);
      return trustedAnswer(landed, true);
    },
  };

  async function sendConfirm(target: DeskTarget & { key: string }, ticketId: string, keyId: string): Promise<void> {
    const at = now();
    try {
      const token = await deps.links.startConfirm(target, { keyId, ticketId, at });
      if (token === null || confirmMail === null) return;
      await confirmMail({ target, ticketId, token, keyId, at });
    } catch (error) {
      // The day's number of confirm mails sent: nothing more goes, and the answer says nothing of it.
      if (error instanceof AppError && error.code === 'DESK_CONFIRM_LIMIT') return;
      // The request is in; "Send it again" asks once more.
      deps.log?.warn({ err: error, ticket: ticketId }, 'a request’s confirm link could not be sent');
    }
  }
}
